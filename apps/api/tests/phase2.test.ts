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

test('Resident can fetch society overview, committee, contacts, and directory', async () => {
  const auth = await loginAs('9825000202');
  const societyId = auth.user.flatMappings[0].flat.societyId;
  const headers = { Authorization: `Bearer ${auth.token}` };

  const overviewRes = await fetch(
    `${baseUrl}/api/societies/${societyId}/overview?flatId=${auth.activeFlatId}`,
    { headers },
  );
  assert.equal(overviewRes.status, 200);
  const overview = (await overviewRes.json()) as {
    society: { name: string };
    dueSummary: { totalDuePaise: number };
  };
  assert.equal(overview.society.name, 'Navjivan Flats');
  assert.equal(overview.dueSummary.totalDuePaise, 295000);

  const committeeRes = await fetch(
    `${baseUrl}/api/societies/${societyId}/committee`,
    { headers },
  );
  assert.equal(committeeRes.status, 200);
  const committeeBody = (await committeeRes.json()) as {
    committee: Array<{ name: string; committeeRole: string }>;
  };
  assert.ok(committeeBody.committee.length >= 2);
  assert.ok(
    committeeBody.committee.some((m) => m.committeeRole === 'CHAIRMAN'),
  );

  const contactsRes = await fetch(
    `${baseUrl}/api/societies/${societyId}/contacts?category=HOUSEKEEPING`,
    { headers },
  );
  assert.equal(contactsRes.status, 200);
  const contactsBody = (await contactsRes.json()) as {
    contacts: Array<{ category: string; name: string }>;
  };
  assert.ok(contactsBody.contacts.length >= 3);
  assert.ok(
    contactsBody.contacts.every((c) => c.category === 'HOUSEKEEPING'),
  );

  const dirRes = await fetch(
    `${baseUrl}/api/societies/${societyId}/directory?search=J-202`,
    { headers },
  );
  assert.equal(dirRes.status, 200);
  const dirBody = (await dirRes.json()) as {
    flats: Array<{ flatNumber: string }>;
  };
  assert.equal(dirBody.flats[0].flatNumber, 'J-202');
});

test('Admin routes block regular residents and allow committee admins', async () => {
  const residentAuth = await loginAs('9825000202');
  const societyId = residentAuth.user.flatMappings[0].flat.societyId;

  const forbiddenRes = await fetch(
    `${baseUrl}/api/admin/societies/${societyId}/wings`,
    {
      headers: { Authorization: `Bearer ${residentAuth.token}` },
    },
  );
  assert.equal(forbiddenRes.status, 403);

  const adminAuth = await loginAs('9825000001');
  const wingsRes = await fetch(
    `${baseUrl}/api/admin/societies/${societyId}/wings`,
    {
      headers: { Authorization: `Bearer ${adminAuth.token}` },
    },
  );
  assert.equal(wingsRes.status, 200);
  const wingsBody = (await wingsRes.json()) as {
    wings: Array<{ name: string }>;
  };
  assert.ok(wingsBody.wings.some((w) => w.name === 'J'));
});
