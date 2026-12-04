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
      id: string;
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

test('Admin CRUD: Wings, Flats, Residents, Contacts (PATCH & DELETE)', async () => {
  const uid = Date.now().toString().slice(-4);
  const admin = await loginAs('9825000001');
  const societyId = admin.user.flatMappings[0].flat.societyId;
  const headers = {
    'Content-Type': 'application/json',
    Authorization: `Bearer ${admin.token}`,
  };

  // Wing Create -> Patch -> Create Flat -> Patch Flat -> Delete Flat -> Delete Wing
  const wingRes = await fetch(`${baseUrl}/api/admin/societies/${societyId}/wings`, {
    method: 'POST',
    headers,
    body: JSON.stringify({ name: `W${uid}` }),
  });
  assert.equal(wingRes.status, 201);
  const { wing } = (await wingRes.json()) as { wing: { id: string; name: string } };

  const renamedWing = `R${uid}`;
  const wingPatch = await fetch(`${baseUrl}/api/admin/wings/${wing.id}`, {
    method: 'PATCH',
    headers,
    body: JSON.stringify({ name: renamedWing }),
  });
  assert.equal(wingPatch.status, 200);
  const wingPatchBody = (await wingPatch.json()) as { wing: { name: string } };
  assert.equal(wingPatchBody.wing.name, renamedWing);

  const flatRes = await fetch(`${baseUrl}/api/admin/societies/${societyId}/flats`, {
    method: 'POST',
    headers,
    body: JSON.stringify({
      wingId: wing.id,
      flatNumber: `${renamedWing}-101`,
      floor: 1,
      areaSqFt: 1110,
      unitType: '2 BHK',
    }),
  });
  assert.equal(flatRes.status, 201);
  const { flat } = (await flatRes.json()) as { flat: { id: string } };

  const flatPatch = await fetch(`${baseUrl}/api/admin/flats/${flat.id}`, {
    method: 'PATCH',
    headers,
    body: JSON.stringify({ flatNumber: `${renamedWing}-102`, floor: 2, unitType: '3 BHK' }),
  });
  assert.equal(flatPatch.status, 200);

  // Resident Onboard -> Patch -> Delete
  const resCreate = await fetch(`${baseUrl}/api/admin/societies/${societyId}/residents`, {
    method: 'POST',
    headers,
    body: JSON.stringify({
      name: 'Temp Resident',
      phone: `982510${uid}`,
      flatId: flat.id,
      residentType: 'TENANT',
    }),
  });
  assert.equal(resCreate.status, 201);
  const { resident } = (await resCreate.json()) as { resident: { id: string } };

  const resPatch = await fetch(`${baseUrl}/api/admin/residents/${resident.id}`, {
    method: 'PATCH',
    headers,
    body: JSON.stringify({
      name: 'Updated Resident',
      residentType: 'OWNER',
      committeeRole: 'MEMBER',
    }),
  });
  assert.equal(resPatch.status, 200);
  const resPatchBody = (await resPatch.json()) as {
    resident: { user: { name: string }; residentType: string; committeeRole: string };
  };
  assert.equal(resPatchBody.resident.user.name, 'Updated Resident');
  assert.equal(resPatchBody.resident.residentType, 'OWNER');

  const resDel = await fetch(`${baseUrl}/api/admin/residents/${resident.id}`, {
    method: 'DELETE',
    headers,
  });
  assert.equal(resDel.status, 200);

  // Deleting wing while flat still exists should fail cleanly with 400
  const blockedWingDel = await fetch(`${baseUrl}/api/admin/wings/${wing.id}`, {
    method: 'DELETE',
    headers,
  });
  assert.equal(blockedWingDel.status, 400);

  const flatDel = await fetch(`${baseUrl}/api/admin/flats/${flat.id}`, {
    method: 'DELETE',
    headers,
  });
  assert.equal(flatDel.status, 200);

  const wingDel = await fetch(`${baseUrl}/api/admin/wings/${wing.id}`, {
    method: 'DELETE',
    headers,
  });
  assert.equal(wingDel.status, 200);

  // Contacts Create -> Patch -> Delete
  const cCreate = await fetch(`${baseUrl}/api/admin/societies/${societyId}/contacts`, {
    method: 'POST',
    headers,
    body: JSON.stringify({
      category: 'HOUSEKEEPING',
      name: 'Test Plumber',
      phone: '9825011122',
      roleTitle: 'Plumber',
    }),
  });
  assert.equal(cCreate.status, 201);
  const { contact } = (await cCreate.json()) as { contact: { id: string } };

  const cPatch = await fetch(`${baseUrl}/api/admin/contacts/${contact.id}`, {
    method: 'PATCH',
    headers,
    body: JSON.stringify({ name: 'Senior Plumber', category: 'MAINTENANCE' }),
  });
  assert.equal(cPatch.status, 200);

  const cDel = await fetch(`${baseUrl}/api/admin/contacts/${contact.id}`, {
    method: 'DELETE',
    headers,
  });
  assert.equal(cDel.status, 200);
});

test('Daily Help, Community (Posts, Tickets, Amenities, Documents), Accounting & Marketplace CRUD', async () => {
  const admin = await loginAs('9825000001');
  const societyId = admin.user.flatMappings[0].flat.societyId;
  const headers = {
    'Content-Type': 'application/json',
    Authorization: `Bearer ${admin.token}`,
  };

  // Daily Help
  const dhCreate = await fetch(`${baseUrl}/api/daily-help`, {
    method: 'POST',
    headers,
    body: JSON.stringify({
      societyId,
      name: 'Temp Cook',
      phone: '9825044556',
      category: 'COOK',
      experienceYears: 4,
    }),
  });
  assert.equal(dhCreate.status, 201);
  const { dailyHelp } = (await dhCreate.json()) as { dailyHelp: { id: string } };
  assert.equal(
    (
      await fetch(`${baseUrl}/api/daily-help/${dailyHelp.id}`, {
        method: 'PATCH',
        headers,
        body: JSON.stringify({ name: 'Master Cook', experienceYears: 6 }),
      })
    ).status,
    200,
  );
  assert.equal(
    (
      await fetch(`${baseUrl}/api/daily-help/${dailyHelp.id}`, {
        method: 'DELETE',
        headers,
      })
    ).status,
    200,
  );

  // Forum Post
  const pCreate = await fetch(`${baseUrl}/api/community/posts`, {
    method: 'POST',
    headers,
    body: JSON.stringify({
      societyId,
      flatId: admin.activeFlatId,
      category: 'FORUM',
      content: 'Initial forum message',
    }),
  });
  assert.equal(pCreate.status, 201);
  const { post } = (await pCreate.json()) as { post: { id: string } };
  assert.equal(
    (
      await fetch(`${baseUrl}/api/community/posts/${post.id}`, {
        method: 'PATCH',
        headers,
        body: JSON.stringify({ content: 'Updated forum message' }),
      })
    ).status,
    200,
  );
  assert.equal(
    (
      await fetch(`${baseUrl}/api/community/posts/${post.id}`, {
        method: 'DELETE',
        headers,
      })
    ).status,
    200,
  );

  // Helpdesk Ticket
  const tCreate = await fetch(`${baseUrl}/api/community/tickets`, {
    method: 'POST',
    headers,
    body: JSON.stringify({
      flatId: admin.activeFlatId,
      category: 'Plumbing',
      title: 'Pipe leak',
      description: 'Water dripping under sink',
      priority: 'HIGH',
    }),
  });
  assert.equal(tCreate.status, 201);
  const { ticket } = (await tCreate.json()) as { ticket: { id: string } };
  assert.equal(
    (
      await fetch(`${baseUrl}/api/community/tickets/${ticket.id}`, {
        method: 'PATCH',
        headers,
        body: JSON.stringify({ title: 'Fixed Pipe Leak', status: 'RESOLVED' }),
      })
    ).status,
    200,
  );
  assert.equal(
    (
      await fetch(`${baseUrl}/api/community/tickets/${ticket.id}`, {
        method: 'DELETE',
        headers,
      })
    ).status,
    200,
  );

  // Amenity
  const aCreate = await fetch(`${baseUrl}/api/community/amenities`, {
    method: 'POST',
    headers,
    body: JSON.stringify({ societyId, name: 'Test Gym', feePaise: 10000 }),
  });
  assert.equal(aCreate.status, 201);
  const { amenity } = (await aCreate.json()) as { amenity: { id: string } };
  assert.equal(
    (
      await fetch(`${baseUrl}/api/community/amenities/${amenity.id}`, {
        method: 'PATCH',
        headers,
        body: JSON.stringify({ name: 'Navjivan Fitness Gym', maxCapacity: 25 }),
      })
    ).status,
    200,
  );
  assert.equal(
    (
      await fetch(`${baseUrl}/api/community/amenities/${amenity.id}`, {
        method: 'DELETE',
        headers,
      })
    ).status,
    200,
  );

  // Document
  const dCreate = await fetch(`${baseUrl}/api/community/documents`, {
    method: 'POST',
    headers,
    body: JSON.stringify({
      societyId,
      title: 'Test Circular',
      category: 'CIRCULAR',
      fileUrl: 'https://example.com/doc.pdf',
    }),
  });
  assert.equal(dCreate.status, 201);
  const { document } = (await dCreate.json()) as { document: { id: string } };
  assert.equal(
    (
      await fetch(`${baseUrl}/api/community/documents/${document.id}`, {
        method: 'PATCH',
        headers,
        body: JSON.stringify({ title: 'Updated Circular' }),
      })
    ).status,
    200,
  );
  assert.equal(
    (
      await fetch(`${baseUrl}/api/community/documents/${document.id}`, {
        method: 'DELETE',
        headers,
      })
    ).status,
    200,
  );

  // Accounting Vendor & Expense
  const vCreate = await fetch(`${baseUrl}/api/accounting/societies/${societyId}/vendors`, {
    method: 'POST',
    headers,
    body: JSON.stringify({ name: 'Solar Care', category: 'Solar', phone: '9825077889' }),
  });
  assert.equal(vCreate.status, 201);
  const { vendor } = (await vCreate.json()) as { vendor: { id: string } };

  const eCreate = await fetch(`${baseUrl}/api/accounting/societies/${societyId}/expenses`, {
    method: 'POST',
    headers,
    body: JSON.stringify({
      vendorId: vendor.id,
      category: 'Solar',
      title: 'Panel wash',
      amountPaise: 50000,
    }),
  });
  assert.equal(eCreate.status, 201);
  const { expense } = (await eCreate.json()) as { expense: { id: string } };
  assert.equal(
    (
      await fetch(`${baseUrl}/api/accounting/expenses/${expense.id}`, {
        method: 'PATCH',
        headers,
        body: JSON.stringify({ title: 'Deep Panel Wash', amountPaise: 75000 }),
      })
    ).status,
    200,
  );
  assert.equal(
    (
      await fetch(`${baseUrl}/api/accounting/expenses/${expense.id}`, {
        method: 'DELETE',
        headers,
      })
    ).status,
    200,
  );
  assert.equal(
    (
      await fetch(`${baseUrl}/api/accounting/vendors/${vendor.id}`, {
        method: 'PATCH',
        headers,
        body: JSON.stringify({ name: 'Solar Care Pro' }),
      })
    ).status,
    200,
  );
  assert.equal(
    (
      await fetch(`${baseUrl}/api/accounting/vendors/${vendor.id}`, {
        method: 'DELETE',
        headers,
      })
    ).status,
    200,
  );

  // Marketplace Property & Booking
  const propCreate = await fetch(`${baseUrl}/api/marketplace/properties`, {
    method: 'POST',
    headers,
    body: JSON.stringify({
      societyId,
      flatId: admin.activeFlatId,
      propertyCategory: 'RESIDENTIAL',
      intent: 'RENT',
      bhk: '2 BHK',
      city: 'Ahmedabad',
      pricePaise: 2000000,
      description: 'Test rental property listing',
      contactPhone: '9825000001',
    }),
  });
  assert.equal(propCreate.status, 201);
  const { listing } = (await propCreate.json()) as { listing: { id: string } };
  assert.equal(
    (
      await fetch(`${baseUrl}/api/marketplace/properties/${listing.id}`, {
        method: 'PATCH',
        headers,
        body: JSON.stringify({ pricePaise: 2200000, description: 'Updated rental property' }),
      })
    ).status,
    200,
  );
  assert.equal(
    (
      await fetch(`${baseUrl}/api/marketplace/properties/${listing.id}`, {
        method: 'DELETE',
        headers,
      })
    ).status,
    200,
  );

  const svcList = (await (
    await fetch(`${baseUrl}/api/marketplace/services`, { headers })
  ).json()) as { services: Array<{ id: string }> };
  const bookCreate = await fetch(`${baseUrl}/api/marketplace/bookings`, {
    method: 'POST',
    headers,
    body: JSON.stringify({
      categoryId: svcList.services[0].id,
      flatNumber: 'A-101',
      scheduledDate: '2027-02-01T00:00:00.000Z',
      timeSlot: '10:00 AM - 12:00 PM',
    }),
  });
  assert.equal(bookCreate.status, 201);
  const { booking } = (await bookCreate.json()) as { booking: { id: string } };
  assert.equal(
    (
      await fetch(`${baseUrl}/api/marketplace/bookings/${booking.id}`, {
        method: 'DELETE',
        headers,
      })
    ).status,
    200,
  );
});
