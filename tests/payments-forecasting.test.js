'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const { submitClaim, approveClaim } = require('../src/claims');
const { payClaim, listLedger, reconcile } = require('../src/payments');
const { forecastPlan } = require('../src/forecasting');
const { makeWorld, claimInput } = require('./helpers');

function approvedClaim(w, overrides = {}) {
  const claim = submitClaim(w.store, w.providerActor, claimInput(w, overrides));
  approveClaim(w.store, w.manager, claim.id);
  return claim;
}

test('paying an approved claim writes a ledger entry and marks it paid', () => {
  const w = makeWorld();
  const claim = approvedClaim(w);
  const { entry, duplicate } = payClaim(w.store, w.manager, claim.id, { idempotencyKey: 'pay-1' });
  assert.equal(duplicate, false);
  assert.equal(entry.amountCents, 13000);
  assert.equal(claim.status, 'paid');
  assert.equal(listLedger(w.store, { providerId: w.provider.id }).length, 1);
});

test('idempotent retry returns the original entry without double-paying', () => {
  const w = makeWorld();
  const claim = approvedClaim(w);
  const first = payClaim(w.store, w.manager, claim.id, { idempotencyKey: 'pay-1' });
  const retry = payClaim(w.store, w.manager, claim.id, { idempotencyKey: 'pay-1' });
  assert.equal(retry.duplicate, true);
  assert.equal(retry.entry.id, first.entry.id);
  assert.equal(w.store.ledger.length, 1);
});

test('paying a paid claim under a new key conflicts', () => {
  const w = makeWorld();
  const claim = approvedClaim(w);
  payClaim(w.store, w.manager, claim.id, { idempotencyKey: 'pay-1' });
  assert.throws(
    () => payClaim(w.store, w.manager, claim.id, { idempotencyKey: 'pay-2' }),
    (err) => err.status === 409,
  );
});

test('pending or rejected claims cannot be paid; key is required', () => {
  const w = makeWorld();
  const pending = submitClaim(w.store, w.providerActor, claimInput(w));
  assert.throws(
    () => payClaim(w.store, w.manager, pending.id, { idempotencyKey: 'pay-x' }),
    /only approved claims/,
  );
  const claim = approvedClaim(w, { invoiceNumber: 'SYN-INV-77', serviceDate: '2026-05-01' });
  assert.throws(() => payClaim(w.store, w.manager, claim.id, {}), /idempotencyKey is required/);
});

test('reconciliation balances ledger against paid claims', () => {
  const w = makeWorld();
  const a = approvedClaim(w);
  const b = approvedClaim(w, { invoiceNumber: 'SYN-INV-78', serviceDate: '2026-05-02' });
  payClaim(w.store, w.manager, a.id, { idempotencyKey: 'pay-a' });
  let result = reconcile(w.store);
  assert.equal(result.balanced, true);
  assert.equal(result.ledgerTotalCents, 13000);
  payClaim(w.store, w.manager, b.id, { idempotencyKey: 'pay-b' });
  result = reconcile(w.store);
  assert.equal(result.balanced, true);
  assert.equal(result.ledgerEntries, 2);
  assert.equal(result.ledgerTotalCents, 26000);
});

test('forecast flags overspend risk from burn rate', () => {
  const w = makeWorld();
  // Spend 50000 of the 100000 SYN-DAILY budget in the first ~90 days:
  // linear projection roughly doubles it by plan end -> overspend risk.
  approvedClaim(w, { units: 10, rateCentsPerUnit: 5000, amountCents: 50000 });
  const forecast = forecastPlan(w.store, w.plan.id, '2026-04-01');
  const daily = forecast.lines.find((l) => l.categoryCode === 'SYN-DAILY');
  assert.ok(daily.dailyBurnCents > 0);
  assert.ok(daily.projectedSpendCents > 100000);
  assert.equal(daily.risk, 'overspend-risk');
  assert.equal(forecast.overallRisk, 'overspend-risk');
  assert.ok(daily.daysUntilExhausted !== null && daily.daysUntilExhausted < forecast.remainingDays);
});

test('forecast with no spend is on track with zero burn', () => {
  const w = makeWorld();
  const forecast = forecastPlan(w.store, w.plan.id, '2026-07-01');
  assert.equal(forecast.overallRisk, 'on-track');
  for (const line of forecast.lines) {
    assert.equal(line.dailyBurnCents, 0);
    assert.equal(line.daysUntilExhausted, null);
    assert.equal(line.projectedRemainingCents, line.allocatedCents);
  }
  assert.match(forecast.model, /not a guarantee/);
});
