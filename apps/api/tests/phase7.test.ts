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

test('Homes property posting, rent estimate & Home Services booking with coupon', async () => {
  const resident = await loginAs('9825000202');
  const societyId = resident.user.flatMappings[0].flat.societyId;
  const headers = {
    'Content-Type': 'application/json',
    Authorization: `Bearer ${resident.token}`,
  };

  const propRes = await fetch(`${baseUrl}/api/marketplace/properties`, {
    method: 'POST',
    headers,
    body: JSON.stringify({
      societyId,
      flatId: resident.activeFlatId,
      propertyCategory: 'RESIDENTIAL',
      intent: 'SALE',
      bhk: '2 BHK',
      buildingType: 'Apartment',
      city: 'Ahmedabad',
      pricePaise: 550000000,
      description: '2BHK 111 sq. yards semi furnished flat, garden facing.',
      contactPhone: '9825000202',
    }),
  });
  assert.equal(propRes.status, 201);

  const rentRes = await fetch(
    `${baseUrl}/api/marketplace/rent-estimate?bhk=2%20BHK&areaSqFt=1110&city=Ahmedabad`,
    { headers: { Authorization: `Bearer ${resident.token}` } },
  );
  assert.equal(rentRes.status, 200);
  const rentBody = (await rentRes.json()) as { minRentPaise: number };
  assert.ok(rentBody.minRentPaise > 0);

  const servicesRes = await fetch(`${baseUrl}/api/marketplace/services`, {
    headers: { Authorization: `Bearer ${resident.token}` },
  });
  assert.equal(servicesRes.status, 200);
  const { services } = (await servicesRes.json()) as {
    services: Array<{ id: string; basePricePaise: number }>;
  };
  assert.ok(services.length >= 6);

  const targetService = services[0];
  const bookingRes = await fetch(`${baseUrl}/api/marketplace/bookings`, {
    method: 'POST',
    headers,
    body: JSON.stringify({
      categoryId: targetService.id,
      flatNumber: 'J-202',
      scheduledDate: '2027-01-22T00:00:00.000Z',
      timeSlot: '10:00 AM - 12:00 PM',
      couponCode: 'NEWCLEAN10',
    }),
  });
  assert.equal(bookingRes.status, 201);
  const { booking } = (await bookingRes.json()) as {
    booking: { finalPaise: number };
  };
  assert.equal(
    booking.finalPaise,
    Math.round(targetService.basePricePaise * 0.9),
  );
});
