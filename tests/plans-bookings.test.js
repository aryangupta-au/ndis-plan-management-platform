'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const plans = require('../src/plans');
const bookings = require('../src/bookings');
const { submitClaim, approveClaim } = require('../src/claims');
const { makeWorld, claimInput } = require('./helpers');

test('plan creation rejects end before start and duplicate categories', () => {
  const w = makeWorld();
  assert.throws(
    () => plans.createPlan(w.store, w.manager, {
      participantId: w.participant.id, startDate: '2027-06-01', endDate: '2027-01-01',
      budgets: [{ categoryCode: 'SYN-HOME', allocatedCents: 1000 }],
    }),
    /endDate must be after startDate/,
  );
  assert.throws(
    () => plans.createPlan(w.store, w.manager, {
      participantId: w.participant.id, startDate: '2028-01-01', endDate: '2028-12-31',
      budgets: [
        { categoryCode: 'SYN-HOME', allocatedCents: 1000 },
        { categoryCode: 'SYN-HOME', allocatedCents: 2000 },
      ],
    }),
    /duplicate budget category/,
  );
});

test('overlapping active plan for same participant conflicts', () => {
  const w = makeWorld();
  assert.throws(
    () => plans.createPlan(w.store, w.manager, {
      participantId: w.participant.id, startDate: '2026-06-01', endDate: '2027-05-31',
      budgets: [{ categoryCode: 'SYN-HOME', allocatedCents: 1000 }],
    }),
    (err) => err.status === 409,
  );
});

test('budget summary derives spent/remaining from approved claims only', () => {
  const w = makeWorld();
  const pending = submitClaim(w.store, w.providerActor, claimInput(w));
  let summary = plans.budgetSummary(w.store, w.plan.id);
  assert.equal(summary.totalSpentCents, 0); // pending does not commit budget
  approveClaim(w.store, w.manager, pending.id);
  summary = plans.budgetSummary(w.store, w.plan.id);
  const daily = summary.lines.find((l) => l.categoryCode === 'SYN-DAILY');
  assert.equal(daily.spentCents, 13000);
  assert.equal(daily.remainingCents, 87000);
  assert.equal(daily.percentUsed, 13);
  assert.equal(summary.totalAllocatedCents, 120000);
  assert.equal(summary.totalRemainingCents, 107000);
});

test('addBudgetLine and adjustBudget update the plan', () => {
  const w = makeWorld();
  plans.addBudgetLine(w.store, w.manager, w.plan.id, { categoryCode: 'SYN-HOME', allocatedCents: 5000 });
  assert.throws(
    () => plans.addBudgetLine(w.store, w.manager, w.plan.id, { categoryCode: 'SYN-HOME', allocatedCents: 1 }),
    (err) => err.status === 409,
  );
  plans.adjustBudget(w.store, w.manager, w.plan.id, 'SYN-HOME', 7500);
  const summary = plans.budgetSummary(w.store, w.plan.id);
  assert.equal(summary.lines.find((l) => l.categoryCode === 'SYN-HOME').allocatedCents, 7500);
});

test('booking creation estimates cost and notifies the participant', () => {
  const w = makeWorld();
  const booking = bookings.createBooking(w.store, w.manager, {
    participantId: w.participant.id, providerId: w.provider.id,
    categoryCode: 'SYN-DAILY', serviceDate: '2026-03-10', startTime: '09:00',
    units: 2.5, rateCentsPerUnit: 6500,
  });
  assert.equal(booking.estimatedCents, 16250);
  assert.equal(booking.status, 'scheduled');
  const notes = [...w.store.notifications.values()];
  assert.equal(notes.length, 1);
  assert.equal(notes[0].recipientId, w.participant.id);
});

test('double-booking the same provider slot conflicts', () => {
  const w = makeWorld();
  const input = {
    participantId: w.participant.id, providerId: w.provider.id,
    categoryCode: 'SYN-DAILY', serviceDate: '2026-03-10', startTime: '09:00',
    units: 1, rateCentsPerUnit: 6500,
  };
  bookings.createBooking(w.store, w.manager, input);
  assert.throws(() => bookings.createBooking(w.store, w.manager, input), (err) => err.status === 409);
  // A different time is fine.
  assert.ok(bookings.createBooking(w.store, w.manager, { ...input, startTime: '11:00' }).id);
});

test('booking rejects inactive providers and unoffered categories', () => {
  const w = makeWorld();
  assert.throws(
    () => bookings.createBooking(w.store, w.manager, {
      participantId: w.participant.id, providerId: w.provider.id,
      categoryCode: 'SYN-THERAPY', serviceDate: '2026-03-10',
      units: 1, rateCentsPerUnit: 18000,
    }),
    /does not offer/,
  );
  w.provider.status = 'suspended';
  assert.throws(
    () => bookings.createBooking(w.store, w.manager, {
      participantId: w.participant.id, providerId: w.provider.id,
      categoryCode: 'SYN-DAILY', serviceDate: '2026-03-11',
      units: 1, rateCentsPerUnit: 6500,
    }),
    /not active/,
  );
});

test('completed bookings cannot change status', () => {
  const w = makeWorld();
  const booking = bookings.createBooking(w.store, w.manager, {
    participantId: w.participant.id, providerId: w.provider.id,
    categoryCode: 'SYN-DAILY', serviceDate: '2026-03-10',
    units: 1, rateCentsPerUnit: 6500,
  });
  bookings.setBookingStatus(w.store, w.manager, booking.id, 'completed');
  assert.throws(
    () => bookings.setBookingStatus(w.store, w.manager, booking.id, 'cancelled'),
    /completed booking cannot change/,
  );
  assert.equal(bookings.listBookings(w.store, { status: 'completed' }).length, 1);
});
