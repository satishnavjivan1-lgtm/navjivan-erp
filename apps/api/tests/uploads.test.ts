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

test('Authenticated user can upload a PNG receipt and fetch it via /uploads', async () => {
  await fetch(`${baseUrl}/api/auth/request-otp`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ phone: '9825000202' }),
  });
  const loginRes = await fetch(`${baseUrl}/api/auth/verify-otp`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ phone: '9825000202', otp: '123456' }),
  });
  const { token } = (await loginRes.json()) as { token: string };

  // 1x1 transparent PNG in base64
  const samplePngBase64 =
    'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+ip1sAAAAASUVORK5CYII=';

  const uploadRes = await fetch(`${baseUrl}/api/uploads`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({
      fileName: 'upi-receipt.png',
      mimeType: 'image/png',
      dataBase64: samplePngBase64,
    }),
  });
  assert.equal(uploadRes.status, 201);
  const uploaded = (await uploadRes.json()) as {
    url: string;
    path: string;
    sizeBytes: number;
  };
  assert.ok(uploaded.path.startsWith('/uploads/'));
  assert.ok(uploaded.sizeBytes > 0);

  const fileRes = await fetch(`${baseUrl}${uploaded.path}`);
  assert.equal(fileRes.status, 200);
});
