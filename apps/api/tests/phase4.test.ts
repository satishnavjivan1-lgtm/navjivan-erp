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
    activeFlatId: string;
    user: {
      flatMappings: Array<{
        flatId: string;
        flat: { societyId: string; flatNumber: string };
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

test('Resident dues, ledger, proof submission, admin review & bulk invoice flow', async () => {
  const resident = await loginAs('9825000202');
  const admin = await loginAs('9825000001');
  const societyId = resident.user.flatMappings[0].flat.societyId;

  const duesRes = await fetch(
    `${baseUrl}/api/payments/dues?flatId=${resident.activeFlatId}`,
    {
      headers: { Authorization: `Bearer ${resident.token}` },
    },
  );
  assert.equal(duesRes.status, 200);
  const duesBody = (await duesRes.json()) as {
    totalDuePaise: number;
    invoices: Array<{ id: string; title: string }>;
  };
  assert.ok(duesBody.totalDuePaise >= 295000);
  assert.ok(duesBody.invoices.length >= 2);

  const ledgerRes = await fetch(
    `${baseUrl}/api/payments/ledger?flatId=${resident.activeFlatId}`,
    {
      headers: { Authorization: `Bearer ${resident.token}` },
    },
  );
  assert.equal(ledgerRes.status, 200);
  const ledgerBody = (await ledgerRes.json()) as {
    entries: Array<{ entryType: string }>;
  };
  assert.ok(ledgerBody.entries.some((e) => e.entryType === 'SOLAR_CREDIT'));

  // Bulk generate a new bill via Admin
  const bulkRes = await fetch(
    `${baseUrl}/api/admin/societies/${societyId}/invoices/bulk-generate`,
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${admin.token}`,
      },
      body: JSON.stringify({
        title: 'January 27 Maintenance',
        billingPeriod: 'Jan 2027',
        dueDate: '2027-01-15T00:00:00.000Z',
        baseAmountPaise: 150000,
        solarCreditPaise: 50000,
      }),
    },
  );
  assert.equal(bulkRes.status, 201);

  const updatedDuesRes = await fetch(
    `${baseUrl}/api/payments/dues?flatId=${resident.activeFlatId}`,
    {
      headers: { Authorization: `Bearer ${resident.token}` },
    },
  );
  const updatedDues = (await updatedDuesRes.json()) as {
    invoices: Array<{ id: string; title: string; remainingPaise: number }>;
  };
  const janInvoice = updatedDues.invoices.find((i) =>
    i.title.includes('January 27'),
  );
  assert.ok(janInvoice);

  // Submit offline payment proof & approve via Admin
  const proofRes = await fetch(`${baseUrl}/api/payments/proof`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${resident.token}`,
    },
    body: JSON.stringify({
      flatId: resident.activeFlatId,
      invoiceIds: [janInvoice.id],
      amountPaise: janInvoice.remainingPaise,
      paymentMode: 'UPI',
      referenceNumber: `UTR${Date.now()}`,
      proofUrl: 'https://example.com/receipt.jpg',
    }),
  });
  assert.equal(proofRes.status, 201);
  const { proof } = (await proofRes.json()) as { proof: { id: string } };

  const reviewRes = await fetch(
    `${baseUrl}/api/admin/payment-proofs/${proof.id}/review`,
    {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${admin.token}`,
      },
      body: JSON.stringify({
        decision: 'APPROVED',
        reviewNotes: 'Verified in society bank statement',
      }),
    },
  );
  assert.equal(reviewRes.status, 200);
  const reviewed = (await reviewRes.json()) as {
    proof: { status: string };
  };
  assert.equal(reviewed.proof.status, 'APPROVED');
});
