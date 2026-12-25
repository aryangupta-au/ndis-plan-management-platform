'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const { createStore } = require('../src/store');
const participants = require('../src/participants');
const providers = require('../src/providers');
const { manager } = require('./helpers');

test('participant creation assigns a synthetic reference', () => {
  const store = createStore();
  const p = participants.createParticipant(store, manager, {
    fullName: 'Fictional Person', email: 'fp@example.invalid', state: 'VIC',
  });
  assert.equal(p.syntheticRef, 'SYN-P-0001');
  assert.equal(p.status, 'active');
});

test('duplicate participant email conflicts', () => {
  const store = createStore();
  participants.createParticipant(store, manager, { fullName: 'One', email: 'dup@example.invalid' });
  assert.throws(
    () => participants.createParticipant(store, manager, { fullName: 'Two', email: 'dup@example.invalid' }),
    (err) => err.status === 409,
  );
});

test('invalid state and missing name are rejected', () => {
  const store = createStore();
  assert.throws(
    () => participants.createParticipant(store, manager, { fullName: 'X', state: 'XX' }),
    (err) => err.status === 400,
  );
  assert.throws(
    () => participants.createParticipant(store, manager, {}),
    (err) => err.status === 400,
  );
});

test('participant list filters by status and search; status updates stick', () => {
  const store = createStore();
  const a = participants.createParticipant(store, manager, { fullName: 'Alpha Fictional' });
  participants.createParticipant(store, manager, { fullName: 'Beta Fictional' });
  participants.updateParticipantStatus(store, manager, a.id, 'on-hold');
  assert.equal(participants.listParticipants(store, { status: 'on-hold' }).length, 1);
  assert.equal(participants.listParticipants(store, { search: 'beta' }).length, 1);
  assert.throws(() => participants.getParticipant(store, 'par_9999'), (err) => err.status === 404);
});

test('provider creation validates categories and dedupes them', () => {
  const store = createStore();
  const provider = providers.createProvider(store, manager, {
    businessName: 'Fictional Care', categories: ['SYN-DAILY', 'SYN-DAILY'],
  });
  assert.deepEqual(provider.categories, ['SYN-DAILY']);
  assert.equal(provider.status, 'pending-verification');
  assert.throws(
    () => providers.createProvider(store, manager, { businessName: 'Other', categories: ['REAL-CODE'] }),
    /unknown synthetic category/,
  );
});

test('duplicate provider name conflicts; status lifecycle works', () => {
  const store = createStore();
  const provider = providers.createProvider(store, manager, {
    businessName: 'Fictional Care', categories: ['SYN-HOME'],
  });
  assert.throws(
    () => providers.createProvider(store, manager, { businessName: 'fictional care', categories: ['SYN-HOME'] }),
    (err) => err.status === 409,
  );
  providers.setProviderStatus(store, manager, provider.id, 'active');
  assert.equal(providers.listProviders(store, { status: 'active', category: 'SYN-HOME' }).length, 1);
  providers.setProviderStatus(store, manager, provider.id, 'suspended');
  assert.equal(providers.getProvider(store, provider.id).status, 'suspended');
});
