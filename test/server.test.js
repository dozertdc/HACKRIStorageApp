import test from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';
import { app, db } from '../server.js';

test('health endpoint responds', async () => {
  const response = await request(app).get('/api/health');
  assert.equal(response.status, 200);
  assert.equal(response.body.ok, true);
});

test('listings can be searched', async () => {
  const response = await request(app).get('/api/listings?q=Kingston');
  assert.equal(response.status, 200);
  assert.ok(response.body.length > 0);
});

test('registration and login return a session', async () => {
  const email = `test-${Date.now()}@example.com`;
  const registered = await request(app).post('/api/auth/register').send({ email, password: 'securepass123' });
  assert.equal(registered.status, 201);
  assert.equal(registered.body.verificationRequired, true);

  const blocked = await request(app).post('/api/auth/login').send({ email, password: 'securepass123' });
  assert.equal(blocked.status, 403);

  const verificationToken = db.prepare('SELECT verification_token FROM users WHERE email = ?').get(email).verification_token;
  const verified = await request(app).post('/api/auth/verify-email').send({ token: verificationToken });
  assert.equal(verified.status, 200);
  assert.ok(verified.body.token);

  const loggedIn = await request(app).post('/api/auth/login').send({ email, password: 'securepass123' });
  assert.equal(loggedIn.status, 200);
  assert.ok(loggedIn.body.token);
});

test('password reset rejects invalid and accepts a valid reset token', async () => {
  const email = `reset-${Date.now()}@example.com`;
  await request(app).post('/api/auth/register').send({ email, password: 'oldpassword123' });
  await request(app).post('/api/auth/forgot-password').send({ email });
  const resetToken = db.prepare('SELECT reset_token FROM users WHERE email = ?').get(email).reset_token;
  assert.ok(resetToken);

  const reset = await request(app).post('/api/auth/reset-password').send({ token: resetToken, password: 'newpassword123' });
  assert.equal(reset.status, 200);

  const invalid = await request(app).post('/api/auth/reset-password').send({ token: 'invalid', password: 'newpassword123' });
  assert.equal(invalid.status, 400);
});

test('listing rejects invalid image data', async () => {
  const email = `image-${Date.now()}@example.com`;
  const registration = await request(app).post('/api/auth/register').send({ email, password: 'securepass123' });
  assert.equal(registration.status, 201);
  const verificationToken = db.prepare('SELECT verification_token FROM users WHERE email = ?').get(email).verification_token;
  const verification = await request(app).post('/api/auth/verify-email').send({ token: verificationToken });
  const response = await request(app).post('/api/listings')
    .set({ Authorization: `Bearer ${verification.body.token}` })
    .send({
      name: 'Image test',
      university: 'Brown University',
      type: 'Garage',
      climate: 'Indoor',
      price: 50,
      imageBase64: 'data:image/png;base64,aGVsbG8=',
    });
  assert.equal(response.status, 400);
});

test('overlapping bookings are rejected', async () => {
  const email = `conflict-${Date.now()}@example.com`;
  const registration = await request(app).post('/api/auth/register').send({ email, password: 'securepass123' });
  assert.equal(registration.status, 201);
  const verificationToken = db.prepare('SELECT verification_token FROM users WHERE email = ?').get(email).verification_token;
  const verification = await request(app).post('/api/auth/verify-email').send({ token: verificationToken });
  const headers = { Authorization: `Bearer ${verification.body.token}` };

  const listing = await request(app).post('/api/listings').set(headers).send({
    name: 'Conflict test space',
    university: 'Brown University',
    type: 'Garage',
    climate: 'Indoor',
    price: 50,
  });
  const first = await request(app).post('/api/bookings').set(headers).send({
    listingId: listing.body.id,
    moveIn: '2027-01-01',
    months: 3,
  });
  assert.equal(first.status, 201);

  const overlap = await request(app).post('/api/bookings').set(headers).send({
    listingId: listing.body.id,
    moveIn: '2027-02-15',
    months: 1,
  });
  assert.equal(overlap.status, 409);

  const adjacent = await request(app).post('/api/bookings').set(headers).send({
    listingId: listing.body.id,
    moveIn: '2027-04-01',
    months: 1,
  });
  assert.equal(adjacent.status, 201);
});

test('booking supports demo payment and host confirmation', async () => {
  const email = `host-${Date.now()}@example.com`;
  const registration = await request(app).post('/api/auth/register').send({ email, password: 'securepass123' });
  assert.equal(registration.status, 201);
  const verificationToken = db.prepare('SELECT verification_token FROM users WHERE email = ?').get(email).verification_token;
  const verification = await request(app).post('/api/auth/verify-email').send({ token: verificationToken });
  const token = verification.body.token;
  const headers = { Authorization: `Bearer ${token}` };

  const listing = await request(app).post('/api/listings').set(headers).send({
    name: 'Test Storage in Providence',
    university: 'Brown University',
    type: 'Garage',
    climate: 'Indoor',
    price: 60,
  });
  assert.equal(listing.status, 201);

  const booking = await request(app).post('/api/bookings').set(headers).send({
    listingId: listing.body.id,
    moveIn: '2027-01-15',
    months: 3,
  });
  assert.equal(booking.status, 201);

  const intent = await request(app).post(`/api/bookings/${booking.body.id}/payment-intent`).set(headers);
  assert.equal(intent.status, 200);
  assert.equal(intent.body.provider, 'demo');

  const paid = await request(app).post(`/api/bookings/${booking.body.id}/confirm-payment`).set(headers);
  assert.equal(paid.status, 200);
  assert.equal(paid.body.paymentStatus, 'paid');

  const confirmed = await request(app).post(`/api/bookings/${booking.body.id}/confirm`).set(headers);
  assert.equal(confirmed.status, 200);
  assert.equal(confirmed.body.status, 'confirmed');
});
