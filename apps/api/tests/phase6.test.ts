import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { createApp } from '../src/app';

let server: http.Server;
let baseUrl: string;

async function loginAs(phone: string) {
  await fetch(`${baseUrl}/api/auth/request-otp`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ phone }),
  });
  const res = await fetch(`${baseUrl}/api/auth/verify-otp`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ phone, otp: '123456' }),
  });
  return (await res.json()) as {
    token: string;
    user: {
      flatMappings: Array<{
        flat: { societyId: string };
      }>;
    };
  };
}

test.before(async () => {
  const app = createApp();
  server = app.listen(0);
  await new Promise<void>((resolve) => server.once('listening', resolve));
  const addr = server.address();
  if (!addr || typeof addr === 'string') {
    throw new Error('Failed to bind test server');
  }
  baseUrl = `http://127.0.0.1:${addr.port}`;
});

test.after(async () => {
  await new Promise<void>((resolve, reject) =>
    server.close((err) => (err ? reject(err) : resolve())),
  );
});

test('Admin accounting: vendor, expense, summary, defaulters & audit CSV', async () => {
  const admin = await loginAs('9825000001');
  const societyId = admin.user.flatMappings[0].flat.societyId;
  const headers = {
    'Content-Type': 'application/json',
    Authorization: `Bearer ${admin.token}`,
  };

  const vendorRes = await fetch(
    `${baseUrl}/api/accounting/societies/${societyId}/vendors`,
    {
      method: 'POST',
      headers,
      body: JSON.stringify({
        name: 'Shreeji Lift Maintenance',
        category: 'Elevator AMC',
        phone: '9825011223',
      }),
    },
  );
  assert.equal(vendorRes.status, 201);
  const { vendor } = (await vendorRes.json()) as { vendor: { id: string } };

  const expenseRes = await fetch(
    `${baseUrl}/api/accounting/societies/${societyId}/expenses`,
    {
      method: 'POST',
      headers,
      body: JSON.stringify({
        vendorId: vendor.id,
        category: 'Elevator AMC',
        title: 'Quarterly Lift Servicing',
        amountPaise: 450000,
        refNumber: 'EXP-1001',
      }),
    },
  );
  assert.equal(expenseRes.status, 201);

  const summaryRes = await fetch(
    `${baseUrl}/api/accounting/societies/${societyId}/summary`,
    { headers: { Authorization: `Bearer ${admin.token}` } },
  );
  assert.equal(summaryRes.status, 200);
  const summary = (await summaryRes.json()) as {
    totalExpensesPaise: number;
    defaulters: Array<{ flatNumber: string; duePaise: number }>;
  };
  assert.ok(summary.totalExpensesPaise >= 450000);
  assert.ok(Array.isArray(summary.defaulters));

  const csvRes = await fetch(
    `${baseUrl}/api/accounting/societies/${societyId}/export/csv`,
    { headers: { Authorization: `Bearer ${admin.token}` } },
  );
  assert.equal(csvRes.status, 200);
  const csvText = await csvRes.text();
  assert.ok(csvText.includes('Type,Date,Party/Flat'));
  assert.ok(csvText.includes('EXPENSE'));
});
