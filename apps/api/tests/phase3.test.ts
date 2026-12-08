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
    defaultSociety?: { id: string; name: string } | null;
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

test('Gate pre-approve pass, guard PIN verify, walk-in approval & checkout', async () => {
  const resident = await loginAs('9825000202');
  const guard = await loginAs('9825000999');
  const societyId = resident.user.flatMappings[0].flat.societyId;
  assert.equal(guard.defaultSociety?.id, societyId);

  const corsRes = await fetch(`${baseUrl}/api/auth/request-otp`, {
    method: 'OPTIONS',
    headers: {
      Origin: 'https://web-navjivan2.vercel.app',
      'Access-Control-Request-Method': 'POST',
    },
  });
  assert.equal(
    corsRes.headers.get('access-control-allow-origin'),
    'https://web-navjivan2.vercel.app',
  );

  const createPassRes = await fetch(`${baseUrl}/api/gate/passes`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${resident.token}`,
    },
    body: JSON.stringify({
      flatId: resident.activeFlatId,
      visitorName: 'Rohan Guest',
      visitorType: 'GUEST',
      frequency: 'ONCE',
    }),
  });
  assert.equal(createPassRes.status, 201);
  const { pass } = (await createPassRes.json()) as {
    pass: { id: string; pinCode: string; status: string };
  };
  assert.equal(pass.pinCode.length, 6);

  const verifyPassRes = await fetch(`${baseUrl}/api/gate/guard/verify-pass`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${guard.token}`,
    },
    body: JSON.stringify({ societyId, pinOrToken: pass.pinCode }),
  });
  assert.equal(verifyPassRes.status, 201);
  const verifyBody = (await verifyPassRes.json()) as {
    pass: { status: string };
    visitorLog: { status: string };
  };
  assert.equal(verifyBody.pass.status, 'USED');
  assert.equal(verifyBody.visitorLog.status, 'CHECKED_IN');

  const walkInVisitorName = `Amazon Delivery ${Date.now()}`;
  const walkInRes = await fetch(`${baseUrl}/api/gate/guard/walk-in`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${guard.token}`,
    },
    body: JSON.stringify({
      societyId,
      flatId: resident.activeFlatId,
      visitorName: walkInVisitorName,
      visitorType: 'DELIVERY',
    }),
  });
  assert.equal(walkInRes.status, 201);
  const walkInBody = (await walkInRes.json()) as {
    visitorLog: { id: string; status: string };
  };
  assert.equal(walkInBody.visitorLog.status, 'PENDING_APPROVAL');

  // Rapid duplicate ring within 15s must deduplicate to same visitorLog id
  const dupRingRes = await fetch(`${baseUrl}/api/gate/guard/walk-in`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${guard.token}`,
    },
    body: JSON.stringify({
      societyId,
      flatId: resident.activeFlatId,
      visitorName: walkInVisitorName,
      visitorType: 'DELIVERY',
    }),
  });
  const dupRingBody = (await dupRingRes.json()) as {
    visitorLog: { id: string };
    deduplicated?: boolean;
  };
  assert.equal(dupRingBody.visitorLog.id, walkInBody.visitorLog.id);
  assert.equal(dupRingBody.deduplicated, true);

  const ringsRes = await fetch(`${baseUrl}/api/gate/my-pending-rings`, {
    headers: { Authorization: `Bearer ${resident.token}` },
  });
  assert.equal(ringsRes.status, 200);
  const ringsBody = (await ringsRes.json()) as {
    rings: Array<{ id: string; flat: { flatNumber: string } }>;
  };
  assert.ok(ringsBody.rings.some((r) => r.id === walkInBody.visitorLog.id));

  const approveRes = await fetch(
    `${baseUrl}/api/gate/visitors/${walkInBody.visitorLog.id}/decision`,
    {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${resident.token}`,
      },
      body: JSON.stringify({ decision: 'APPROVED' }),
    },
  );
  assert.equal(approveRes.status, 200);
  const approvedBody = (await approveRes.json()) as {
    visitorLog: { status: string };
  };
  assert.equal(approvedBody.visitorLog.status, 'CHECKED_IN');

  const checkoutRes = await fetch(
    `${baseUrl}/api/gate/visitors/${walkInBody.visitorLog.id}/checkout`,
    {
      method: 'PATCH',
      headers: { Authorization: `Bearer ${guard.token}` },
    },
  );
  assert.equal(checkoutRes.status, 200);
});

test('Daily help attendance toggle & SOS alert lifecycle', async () => {
  const resident = await loginAs('9825000202');
  const guard = await loginAs('9825000999');
  const societyId = resident.user.flatMappings[0].flat.societyId;

  const listRes = await fetch(
    `${baseUrl}/api/daily-help?societyId=${societyId}`,
    {
      headers: { Authorization: `Bearer ${resident.token}` },
    },
  );
  assert.equal(listRes.status, 200);
  const listBody = (await listRes.json()) as {
    dailyHelp: Array<{ id: string; isInside: boolean }>;
  };
  assert.ok(listBody.dailyHelp.length >= 1);

  const initialInside = listBody.dailyHelp[0].isInside;
  const staffId = listBody.dailyHelp[0].id;
  const toggle1Res = await fetch(
    `${baseUrl}/api/daily-help/${staffId}/toggle-attendance`,
    {
      method: 'POST',
      headers: { Authorization: `Bearer ${guard.token}` },
    },
  );
  assert.equal(toggle1Res.status, 200);
  const toggled1 = (await toggle1Res.json()) as {
    dailyHelp: { isInside: boolean };
  };
  assert.equal(toggled1.dailyHelp.isInside, !initialInside);

  const toggle2Res = await fetch(
    `${baseUrl}/api/daily-help/${staffId}/toggle-attendance`,
    {
      method: 'POST',
      headers: { Authorization: `Bearer ${guard.token}` },
    },
  );
  assert.equal(toggle2Res.status, 200);
  const toggled2 = (await toggle2Res.json()) as {
    dailyHelp: { isInside: boolean };
  };
  assert.equal(toggled2.dailyHelp.isInside, initialInside);

  const sosRes = await fetch(`${baseUrl}/api/gate/sos`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${resident.token}`,
    },
    body: JSON.stringify({
      societyId,
      flatId: resident.activeFlatId,
      alertType: 'MEDICAL',
      message: 'Need medical assistance at A-101',
    }),
  });
  assert.equal(sosRes.status, 201);
  const sosBody = (await sosRes.json()) as {
    alert: { id: string; status: string };
  };
  assert.equal(sosBody.alert.status, 'ACTIVE');

  const resolveRes = await fetch(
    `${baseUrl}/api/gate/sos/${sosBody.alert.id}/resolve`,
    {
      method: 'PATCH',
      headers: { Authorization: `Bearer ${guard.token}` },
    },
  );
  assert.equal(resolveRes.status, 200);
});
