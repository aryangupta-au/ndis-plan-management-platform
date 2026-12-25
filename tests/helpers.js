'use strict';

const { createStore } = require('../src/store');
const { createParticipant } = require('../src/participants');
const { createProvider, setProviderStatus } = require('../src/providers');
const { createPlan } = require('../src/plans');

const manager = { id: 'usr_manager', role: 'plan-manager' };
const admin = { id: 'usr_admin', role: 'admin' };

/** A small synthetic world: one participant, one active provider, one plan. */
function makeWorld() {
  const store = createStore();
  const participant = createParticipant(store, manager, {
    fullName: 'Test Person (fictional)',
    email: 'test.person@example.invalid',
    suburb: 'Fitzroy',
    state: 'VIC',
  });
  const provider = createProvider(store, manager, {
    businessName: 'Test Care Co (fictional)',
    email: 'hello@test-care.example.invalid',
    categories: ['SYN-DAILY', 'SYN-TRANSPORT'],
  });
  setProviderStatus(store, manager, provider.id, 'active');
  const plan = createPlan(store, manager, {
    participantId: participant.id,
    startDate: '2026-01-01',
    endDate: '2026-12-31',
    budgets: [
      { categoryCode: 'SYN-DAILY', allocatedCents: 100000 },
      { categoryCode: 'SYN-TRANSPORT', allocatedCents: 20000 },
    ],
  });
  const providerActor = { id: provider.id, role: 'provider' };
  return { store, participant, provider, plan, manager, admin, providerActor };
}

function claimInput(world, overrides = {}) {
  return {
    participantId: world.participant.id,
    providerId: world.provider.id,
    planId: world.plan.id,
    categoryCode: 'SYN-DAILY',
    serviceDate: '2026-03-10',
    invoiceNumber: 'SYN-INV-1',
    units: 2,
    rateCentsPerUnit: 6500,
    amountCents: 13000,
    ...overrides,
  };
}

module.exports = { makeWorld, claimInput, manager, admin };
