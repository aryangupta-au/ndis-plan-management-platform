'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const { createStore } = require('../src/store');
const { createApp } = require('../src/app');
const { seedDemoData } = require('../src/seed');

function makeApp() {
  const store = createStore();
  const app = createApp(store, { authSecret: 'api-test-secret', tokenTtlSeconds: 3600, port: 0 });
  return { store, app };
}

function registerAndLogin(app, email, role) {
  const reg = app.handle('POST', '/auth/register', {
    email, password: 'demo-password-1', role, displayName: email,
  });
  assert.equal(reg.status, 201);
  const login = app.handle('POST', '/auth/login', { email, password: 'demo-password-1' });
  assert.equal(login.status, 200);
  return { authorization: `Bearer ${login.body.data.token}` };
}

test('health and categories are public and label synthetic data', () => {
  const { app } = makeApp();
  const health = app.handle('GET', '/health');
  assert.equal(health.status, 200);
  assert.equal(health.body.syntheticDataOnly, true);
  const categories = app.handle('GET', '/categories');
  assert.equal(categories.status, 200);
  assert.match(categories.body.note, /not real NDIS/);
  assert.ok(categories.body.data.every((c) => c.code.startsWith('SYN-')));
});

test('protected routes require a valid token', () => {
  const { app } = makeApp();
  assert.equal(app.handle('GET', '/participants').status, 401);
  assert.equal(app.handle('GET', '/participants', {}, { authorization: 'Bearer junk' }).status, 401);
});

test('full journey: participant, provider, plan, claim, approve, pay, ledger', () => {
  const { app } = makeApp();
  const manager = registerAndLogin(app, 'manager@example.invalid', 'plan-manager');
  const providerAuth = registerAndLogin(app, 'provider@example.invalid', 'provider');

  const participant = app.handle('POST', '/participants', {
    fullName: 'Journey Person (fictional)', email: 'journey@example.invalid', state: 'VIC',
  }, manager);
  assert.equal(participant.status, 201);

  const provider = app.handle('POST', '/providers', {
    businessName: 'Journey Care (fictional)', categories: ['SYN-DAILY'],
  }, manager);
  assert.equal(provider.status, 201);
  const activated = app.handle('PATCH', `/providers/${provider.body.data.id}/status`, { status: 'active' }, manager);
  assert.equal(activated.body.data.status, 'active');

  const plan = app.handle('POST', '/plans', {
    participantId: participant.body.data.id, startDate: '2026-01-01', endDate: '2026-12-31',
    budgets: [{ categoryCode: 'SYN-DAILY', allocatedCents: 100000 }],
  }, manager);
  assert.equal(plan.status, 201);

  const claim = app.handle('POST', '/claims', {
    participantId: participant.body.data.id, providerId: provider.body.data.id,
    planId: plan.body.data.id, categoryCode: 'SYN-DAILY', serviceDate: '2026-03-10',
    invoiceNumber: 'SYN-INV-J1', units: 2, rateCentsPerUnit: 6500, amountCents: 13000,
  }, providerAuth);
  assert.equal(claim.status, 201);
  assert.equal(claim.body.data.status, 'pending-review');

  // Provider cannot approve their own claim.
  const forbidden = app.handle('POST', `/claims/${claim.body.data.id}/approve`, {}, providerAuth);
  assert.equal(forbidden.status, 403);

  const approved = app.handle('POST', `/claims/${claim.body.data.id}/approve`, {}, manager);
  assert.equal(approved.body.data.status, 'approved');

  const paid = app.handle('POST', `/claims/${claim.body.data.id}/pay`, { idempotencyKey: 'journey-pay-1' }, manager);
  assert.equal(paid.status, 201);
  const retry = app.handle('POST', `/claims/${claim.body.data.id}/pay`, { idempotencyKey: 'journey-pay-1' }, manager);
  assert.equal(retry.status, 200);
  assert.equal(retry.body.data.duplicate, true);

  const budget = app.handle('GET', `/plans/${plan.body.data.id}/budget`, {}, manager);
  assert.equal(budget.body.data.totalSpentCents, 13000);
  assert.equal(budget.body.data.totalRemainingCents, 87000);

  const ledger = app.handle('GET', '/ledger', {}, manager);
  assert.equal(ledger.body.reconciliation.balanced, true);

  const audit = app.handle('GET', '/audit?entityType=claim', {}, manager);
  assert.ok(audit.body.data.length >= 3);
});

test('invalid claim returns 422 with stored rejection reasons', () => {
  const { app } = makeApp();
  const manager = registerAndLogin(app, 'manager@example.invalid', 'plan-manager');
  const providerAuth = registerAndLogin(app, 'provider@example.invalid', 'provider');
  const participant = app.handle('POST', '/participants', { fullName: 'Fictional' }, manager).body.data;
  const provider = app.handle('POST', '/providers', {
    businessName: 'Fictional Care', categories: ['SYN-DAILY'],
  }, manager).body.data;
  app.handle('PATCH', `/providers/${provider.id}/status`, { status: 'active' }, manager);
  const plan = app.handle('POST', '/plans', {
    participantId: participant.id, startDate: '2026-01-01', endDate: '2026-12-31',
    budgets: [{ categoryCode: 'SYN-DAILY', allocatedCents: 1000 }],
  }, manager).body.data;

  const result = app.handle('POST', '/claims', {
    participantId: participant.id, providerId: provider.id, planId: plan.id,
    categoryCode: 'SYN-DAILY', serviceDate: '2026-03-10', invoiceNumber: 'SYN-INV-X',
    units: 2, rateCentsPerUnit: 6500, amountCents: 13000,
  }, providerAuth);
  assert.equal(result.status, 422);
  assert.equal(result.body.data.status, 'rejected');
  assert.match(result.body.data.rejectionReasons.join(' '), /insufficient budget/);
});

test('forecast endpoint requires asOfDate and returns risk flags', () => {
  const { app } = makeApp();
  const manager = registerAndLogin(app, 'manager@example.invalid', 'plan-manager');
  const participant = app.handle('POST', '/participants', { fullName: 'Fictional' }, manager).body.data;
  const plan = app.handle('POST', '/plans', {
    participantId: participant.id, startDate: '2026-01-01', endDate: '2026-12-31',
    budgets: [{ categoryCode: 'SYN-DAILY', allocatedCents: 100000 }],
  }, manager).body.data;
  assert.equal(app.handle('GET', `/plans/${plan.id}/forecast`, {}, manager).status, 400);
  const forecast = app.handle('GET', `/plans/${plan.id}/forecast?asOfDate=2026-07-01`, {}, manager);
  assert.equal(forecast.status, 200);
  assert.equal(forecast.body.data.overallRisk, 'on-track');
});

test('unknown routes and resources return 404 envelopes', () => {
  const { app } = makeApp();
  const manager = registerAndLogin(app, 'manager@example.invalid', 'plan-manager');
  const route = app.handle('GET', '/nope', {}, manager);
  assert.equal(route.status, 404);
  assert.equal(route.body.error.code, 'NOT_FOUND');
  assert.equal(app.handle('GET', '/participants/par_9999', {}, manager).status, 404);
});

test('seed data builds a coherent synthetic world', () => {
  const store = createStore();
  const seeded = seedDemoData(store);
  assert.ok(seeded.mia.id);
  assert.equal(store.ledger.length, 1);
  const paid = [...store.claims.values()].filter((c) => c.status === 'paid');
  assert.equal(paid.length, 1);
  assert.equal(paid[0].amountCents, 19500);
});
