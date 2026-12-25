'use strict';

/**
 * In-memory data store used by the demo API and the test suite.
 *
 * The PostgreSQL schema in db/ mirrors these entities for a real
 * deployment; the service layer only depends on this small interface
 * (Maps plus id counters), so swapping in a database repository does
 * not change business rules.
 */
function createStore() {
  return {
    users: new Map(),
    participants: new Map(),
    plans: new Map(),
    providers: new Map(),
    bookings: new Map(),
    claims: new Map(),
    ledger: [], // append-only payment entries
    documents: new Map(),
    notifications: new Map(),
    auditLog: [], // append-only
    counters: Object.create(null),
  };
}

/** Deterministic, human-readable ids, e.g. nextId(store, 'par') -> 'par_0001'. */
function nextId(store, prefix) {
  store.counters[prefix] = (store.counters[prefix] || 0) + 1;
  return `${prefix}_${String(store.counters[prefix]).padStart(4, '0')}`;
}

const nowIso = () => new Date().toISOString();

module.exports = { createStore, nextId, nowIso };
