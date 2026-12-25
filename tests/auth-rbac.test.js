'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const { createStore } = require('../src/store');
const { registerUser, login, verifyToken } = require('../src/auth');
const { can, requirePermission } = require('../src/rbac');

const SECRET = 'test-secret';

test('register + login round-trip issues a verifiable token', () => {
  const store = createStore();
  const user = registerUser(store, {
    email: 'Manager@Example.invalid', password: 'demo-password-1',
    role: 'plan-manager', displayName: 'Demo Manager',
  });
  assert.equal(user.email, 'manager@example.invalid');
  assert.equal(user.passwordHash, undefined);
  const { token } = login(store, { email: 'manager@example.invalid', password: 'demo-password-1' }, SECRET, 3600);
  const actor = verifyToken(token, SECRET);
  assert.equal(actor.id, user.id);
  assert.equal(actor.role, 'plan-manager');
});

test('login rejects wrong password and unknown email identically', () => {
  const store = createStore();
  registerUser(store, { email: 'a@example.invalid', password: 'demo-password-1', role: 'provider' });
  assert.throws(
    () => login(store, { email: 'a@example.invalid', password: 'wrong-password' }, SECRET),
    /Invalid email or password/,
  );
  assert.throws(
    () => login(store, { email: 'nobody@example.invalid', password: 'demo-password-1' }, SECRET),
    /Invalid email or password/,
  );
});

test('duplicate email registration conflicts', () => {
  const store = createStore();
  registerUser(store, { email: 'a@example.invalid', password: 'demo-password-1', role: 'provider' });
  assert.throws(
    () => registerUser(store, { email: 'a@example.invalid', password: 'demo-password-2', role: 'admin' }),
    (err) => err.status === 409,
  );
});

test('short passwords and unknown roles are rejected', () => {
  const store = createStore();
  assert.throws(
    () => registerUser(store, { email: 'a@example.invalid', password: 'short', role: 'provider' }),
    (err) => err.status === 400,
  );
  assert.throws(
    () => registerUser(store, { email: 'a@example.invalid', password: 'demo-password-1', role: 'superuser' }),
    (err) => err.status === 400,
  );
});

test('tampered and expired tokens are rejected', () => {
  const store = createStore();
  registerUser(store, { email: 'a@example.invalid', password: 'demo-password-1', role: 'admin' });
  const { token } = login(store, { email: 'a@example.invalid', password: 'demo-password-1' }, SECRET, 60);
  const [body, sig] = token.split('.');
  const forgedBody = Buffer.from(JSON.stringify({ sub: 'x', role: 'admin', exp: 9999999999 })).toString('base64url');
  assert.throws(() => verifyToken(`${forgedBody}.${sig}`, SECRET), /signature/);
  assert.throws(() => verifyToken(token, 'other-secret'), /signature/);
  const future = Math.floor(Date.now() / 1000) + 3600;
  assert.throws(() => verifyToken(token, SECRET, future), /expired/);
  assert.ok(body.length > 0);
});

test('RBAC grants match the role model', () => {
  assert.equal(can('provider', 'claim:submit'), true);
  assert.equal(can('provider', 'claim:approve'), false);
  assert.equal(can('provider', 'payment:write'), false);
  assert.equal(can('participant', 'budget:read'), true);
  assert.equal(can('participant', 'participant:write'), false);
  assert.equal(can('plan-manager', 'payment:write'), true);
  assert.equal(can('admin', 'anything:at-all'), true);
  assert.equal(can('unknown-role', 'plan:read'), false);
});

test('requirePermission throws 403 for insufficient roles', () => {
  assert.throws(
    () => requirePermission({ id: 'u1', role: 'provider' }, 'claim:approve'),
    (err) => err.status === 403 && err.code === 'FORBIDDEN',
  );
  assert.doesNotThrow(() => requirePermission({ id: 'u2', role: 'plan-manager' }, 'claim:approve'));
});
