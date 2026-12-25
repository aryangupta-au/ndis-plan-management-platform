'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const { submitClaim, approveClaim, rejectClaim, listClaims } = require('../src/claims');
const { makeWorld, claimInput } = require('./helpers');

test('a valid claim is accepted for review with GST split applied', () => {
  const w = makeWorld();
  const claim = submitClaim(w.store, w.providerActor, claimInput(w));
  assert.equal(claim.status, 'pending-review');
  assert.deepEqual(claim.rejectionReasons, []);
  assert.equal(claim.gstCents, 0); // SYN-DAILY has gstApplies: false
  assert.equal(claim.exGstCents, 13000);
});

test('GST-applicable category splits ex-GST and GST that sum to amount', () => {
  const w = makeWorld();
  const claim = submitClaim(w.store, w.providerActor, claimInput(w, {
    categoryCode: 'SYN-TRANSPORT', invoiceNumber: 'SYN-INV-T1',
    units: 2, rateCentsPerUnit: 4500, amountCents: 9000,
  }));
  assert.equal(claim.status, 'pending-review');
  assert.equal(claim.gstCents, 818); // 9000 / 11 rounded
  assert.equal(claim.exGstCents + claim.gstCents, 9000);
});

test('service date outside the plan period is rejected with a reason', () => {
  const w = makeWorld();
  const claim = submitClaim(w.store, w.providerActor, claimInput(w, { serviceDate: '2027-02-01' }));
  assert.equal(claim.status, 'rejected');
  assert.match(claim.rejectionReasons.join(' '), /outside the plan period/);
});

test('claim exceeding remaining category budget is rejected', () => {
  const w = makeWorld();
  const claim = submitClaim(w.store, w.providerActor, claimInput(w, {
    units: 20, rateCentsPerUnit: 6500, amountCents: 130000, // budget is 100000
  }));
  assert.equal(claim.status, 'rejected');
  assert.match(claim.rejectionReasons.join(' '), /insufficient budget/);
});

test('amount that does not equal units x rate is rejected', () => {
  const w = makeWorld();
  const claim = submitClaim(w.store, w.providerActor, claimInput(w, { amountCents: 12000 }));
  assert.equal(claim.status, 'rejected');
  assert.match(claim.rejectionReasons.join(' '), /does not equal units x rate/);
});

test('duplicate invoice number from same provider is detected', () => {
  const w = makeWorld();
  submitClaim(w.store, w.providerActor, claimInput(w));
  const dup = submitClaim(w.store, w.providerActor, claimInput(w, { serviceDate: '2026-03-11' }));
  assert.equal(dup.status, 'rejected');
  assert.match(dup.rejectionReasons.join(' '), /duplicate/);
});

test('duplicate service (same date/category/amount) is detected', () => {
  const w = makeWorld();
  submitClaim(w.store, w.providerActor, claimInput(w));
  const dup = submitClaim(w.store, w.providerActor, claimInput(w, { invoiceNumber: 'SYN-INV-2' }));
  assert.equal(dup.status, 'rejected');
  assert.match(dup.rejectionReasons.join(' '), /duplicate/);
});

test('category with no plan budget is rejected', () => {
  const w = makeWorld();
  const claim = submitClaim(w.store, w.providerActor, claimInput(w, {
    categoryCode: 'SYN-HOME', invoiceNumber: 'SYN-INV-H1',
    units: 1, rateCentsPerUnit: 5200, amountCents: 5200,
  }));
  assert.equal(claim.status, 'rejected');
  assert.match(claim.rejectionReasons.join(' '), /no budget|does not offer/);
});

test('approve then re-approve fails; reject requires pending state', () => {
  const w = makeWorld();
  const a = submitClaim(w.store, w.providerActor, claimInput(w));
  approveClaim(w.store, w.manager, a.id);
  assert.equal(a.status, 'approved');
  assert.throws(() => approveClaim(w.store, w.manager, a.id), /not pending-review/);

  const b = submitClaim(w.store, w.providerActor, claimInput(w, {
    invoiceNumber: 'SYN-INV-9', serviceDate: '2026-04-01',
  }));
  rejectClaim(w.store, w.manager, b.id, 'Missing service notes (demo)');
  assert.equal(b.status, 'rejected');
  assert.deepEqual(b.rejectionReasons, ['Missing service notes (demo)']);
  assert.equal(listClaims(w.store, { status: 'rejected' }).length, 1);
});

test('approval re-checks budget consumed by later approvals', () => {
  const w = makeWorld();
  // Two pending claims of 60000 each; budget is 100000, so only one fits.
  const first = submitClaim(w.store, w.providerActor, claimInput(w, {
    invoiceNumber: 'SYN-INV-A', units: 10, rateCentsPerUnit: 6000, amountCents: 60000,
  }));
  const second = submitClaim(w.store, w.providerActor, claimInput(w, {
    invoiceNumber: 'SYN-INV-B', serviceDate: '2026-03-12',
    units: 10, rateCentsPerUnit: 6000, amountCents: 60000,
  }));
  assert.equal(first.status, 'pending-review');
  assert.equal(second.status, 'pending-review');
  approveClaim(w.store, w.manager, first.id);
  const result = approveClaim(w.store, w.manager, second.id);
  assert.equal(result.status, 'rejected');
  assert.match(result.rejectionReasons.join(' '), /insufficient budget at approval/);
});

test('structurally invalid claim input is a 400, not a stored rejection', () => {
  const w = makeWorld();
  assert.throws(
    () => submitClaim(w.store, w.providerActor, claimInput(w, { amountCents: -5 })),
    (err) => err.status === 400,
  );
  assert.throws(
    () => submitClaim(w.store, w.providerActor, claimInput(w, { serviceDate: '10/03/2026' })),
    (err) => err.status === 400,
  );
  assert.equal(w.store.claims.size, 0);
});
