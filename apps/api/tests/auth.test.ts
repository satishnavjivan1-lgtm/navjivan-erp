import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { createApp } from '../src/app';

let server: http.Server;
let baseUrl: string;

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

test('GET /health returns connected database status', async () => {
  const res = await fetch(`${baseUrl}/health`);
  assert.equal(res.status, 200);
  const body = (await res.json()) as { status: string; database: string };
  assert.equal(body.status, 'ok');
  assert.equal(body.database, 'connected');
});

test('OTP login, profile fetch, flat summary, and flat switching flow', async () => {
  const otpRes = await fetch(`${baseUrl}/api/auth/request-otp`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ phone: '9825000202' }),
  });
  assert.equal(otpRes.status, 200);
  const otpBody = (await otpRes.json()) as { devOtp: string };
  assert.equal(otpBody.devOtp, '123456');

  const verifyRes = await fetch(`${baseUrl}/api/auth/verify-otp`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ phone: '9825000202', otp: otpBody.devOtp }),
  });
  assert.equal(verifyRes.status, 200);
  const authBody = (await verifyRes.json()) as {
    token: string;
    activeFlatId: string;
    user: {
      name: string;
      flatMappings: Array<{ flatId: string; flat: { flatNumber: string } }>;
    };
  };
  assert.ok(authBody.token);
  assert.equal(authBody.user.name, 'Kirit Panchal');
  assert.ok(authBody.user.flatMappings.length >= 2);

  const summaryRes = await fetch(
    `${baseUrl}/api/flats/${authBody.activeFlatId}/summary`,
    {
      headers: { Authorization: `Bearer ${authBody.token}` },
    },
  );
  assert.equal(summaryRes.status, 200);
  const summary = (await summaryRes.json()) as {
    flat: { flatNumber: string };
    totalDuePaise: number;
  };
  assert.equal(summary.flat.flatNumber, 'J-202');
  assert.equal(summary.totalDuePaise, 295000);

  const secondFlat = authBody.user.flatMappings.find(
    (m) => m.flat.flatNumber === 'O-302',
  );
  assert.ok(secondFlat);

  const switchRes = await fetch(`${baseUrl}/api/auth/switch-flat`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${authBody.token}`,
    },
    body: JSON.stringify({ flatId: secondFlat.flatId }),
  });
  assert.equal(switchRes.status, 200);
  const switched = (await switchRes.json()) as { activeFlatId: string };
  assert.equal(switched.activeFlatId, secondFlat.flatId);
});
