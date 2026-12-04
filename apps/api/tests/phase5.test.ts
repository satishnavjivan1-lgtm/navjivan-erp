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

test('Forum post, poll voting, like, comment, helpdesk ticket, amenity & docs flow', async () => {
  const resident = await loginAs('9825000202');
  const admin = await loginAs('9825000001');
  const societyId = resident.user.flatMappings[0].flat.societyId;

  // Create Poll post
  const postRes = await fetch(`${baseUrl}/api/community/posts`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${resident.token}`,
    },
    body: JSON.stringify({
      societyId,
      flatId: resident.activeFlatId,
      category: 'POLL',
      content: 'Should we schedule AGM on Sunday 10 AM?',
      pollOptions: ['Yes, Sunday 10 AM', 'Saturday Evening'],
    }),
  });
  assert.equal(postRes.status, 201);
  const { post } = (await postRes.json()) as {
    post: { id: string; pollOptions: Array<{ id: string }> };
  };
  assert.equal(post.pollOptions.length, 2);

  // Vote on poll + like + comment
  const voteRes = await fetch(
    `${baseUrl}/api/community/polls/${post.pollOptions[0].id}/vote`,
    { method: 'POST', headers: { Authorization: `Bearer ${resident.token}` } },
  );
  assert.equal(voteRes.status, 200);

  const likeRes = await fetch(
    `${baseUrl}/api/community/posts/${post.id}/like`,
    { method: 'POST', headers: { Authorization: `Bearer ${resident.token}` } },
  );
  assert.equal(likeRes.status, 200);

  const commentRes = await fetch(
    `${baseUrl}/api/community/posts/${post.id}/comments`,
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${resident.token}`,
      },
      body: JSON.stringify({ content: 'Sunday morning works best!' }),
    },
  );
  assert.equal(commentRes.status, 201);

  // Helpdesk ticket raise + admin resolve
  const ticketRes = await fetch(`${baseUrl}/api/community/tickets`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${resident.token}`,
    },
    body: JSON.stringify({
      flatId: resident.activeFlatId,
      category: 'Plumbing',
      title: 'Lobby tap leakage',
      description: 'Water dripping near J wing ground floor lobby',
      priority: 'HIGH',
    }),
  });
  assert.equal(ticketRes.status, 201);
  const { ticket } = (await ticketRes.json()) as { ticket: { id: string } };

  const resolveTicketRes = await fetch(
    `${baseUrl}/api/community/tickets/${ticket.id}`,
    {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${admin.token}`,
      },
      body: JSON.stringify({
        status: 'RESOLVED',
        resolutionNote: 'Washer replaced by plumber',
      }),
    },
  );
  assert.equal(resolveTicketRes.status, 200);

  // Amenity creation & booking
  const amenityRes = await fetch(`${baseUrl}/api/community/amenities`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${admin.token}`,
    },
    body: JSON.stringify({
      societyId,
      name: 'Navjivan Clubhouse',
      feePaise: 50000,
    }),
  });
  assert.equal(amenityRes.status, 201);
  const { amenity } = (await amenityRes.json()) as { amenity: { id: string } };

  const bookRes = await fetch(
    `${baseUrl}/api/community/amenities/${amenity.id}/book`,
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${resident.token}`,
      },
      body: JSON.stringify({
        flatId: resident.activeFlatId,
        bookingDate: '2027-01-20T00:00:00.000Z',
        timeSlot: '18:00 - 20:00',
      }),
    },
  );
  assert.equal(bookRes.status, 201);

  // Document upload
  const docRes = await fetch(`${baseUrl}/api/community/documents`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${admin.token}`,
    },
    body: JSON.stringify({
      societyId,
      title: 'Navjivan Society Bye-Laws',
      category: 'BYE_LAWS',
      fileUrl: 'https://navjivan-erp.local/bye-laws.pdf',
    }),
  });
  assert.equal(docRes.status, 201);
});
