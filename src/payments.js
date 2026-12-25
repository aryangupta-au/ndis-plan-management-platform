'use strict';

const { badRequest, notFound, conflict } = require('./errors');
const { nextId, nowIso } = require('./store');
const { getClaim } = require('./claims');
const { recordAudit } = require('./audit');
const { notify } = require('./notifications');
const { sumCents } = require('./money');

/**
 * Payments ledger.
 *
 * The ledger is append-only: paying an approved claim writes one entry
 * and flips the claim to `paid`. An idempotency key makes retries safe —
 * the same key returns the original entry instead of paying twice, and
 * a claim that is already paid cannot be paid again under a new key.
 * No real money moves; this models the bookkeeping only.
 */
function payClaim(store, actor, claimId, { idempotencyKey, method = 'bank-transfer' } = {}) {
  if (!idempotencyKey || typeof idempotencyKey !== 'string') {
    throw badRequest('idempotencyKey is required');
  }
  const existing = store.ledger.find((e) => e.idempotencyKey === idempotencyKey);
  if (existing) {
    if (existing.claimId !== claimId) throw conflict('idempotencyKey already used for another claim');
    return { entry: existing, duplicate: true };
  }
  const claim = getClaim(store, claimId);
  if (claim.status === 'paid') throw conflict('claim has already been paid');
  if (claim.status !== 'approved') throw badRequest(`only approved claims can be paid (claim is ${claim.status})`);

  const entry = {
    id: nextId(store, 'led'),
    claimId: claim.id,
    participantId: claim.participantId,
    providerId: claim.providerId,
    planId: claim.planId,
    categoryCode: claim.categoryCode,
    amountCents: claim.amountCents,
    gstCents: claim.gstCents,
    method,
    idempotencyKey,
    paidBy: actor.id,
    paidAt: nowIso(),
  };
  store.ledger.push(entry);
  claim.status = 'paid';
  claim.updatedAt = nowIso();
  recordAudit(store, { actorId: actor.id, actorRole: actor.role, action: 'payment.create', entityType: 'claim', entityId: claim.id, detail: entry.id });
  notify(store, {
    recipientId: claim.providerId, type: 'payment.sent',
    title: 'Payment sent (demo ledger)', body: `Invoice ${claim.invoiceNumber} marked paid in the demo ledger.`,
  });
  return { entry, duplicate: false };
}

function listLedger(store, { providerId, participantId, planId } = {}) {
  return store.ledger.filter(
    (e) =>
      (providerId === undefined || e.providerId === providerId) &&
      (participantId === undefined || e.participantId === participantId) &&
      (planId === undefined || e.planId === planId),
  );
}

/** Totals that must reconcile: ledger sum vs paid-claims sum. */
function reconcile(store) {
  const ledgerTotalCents = sumCents(store.ledger.map((e) => e.amountCents));
  const paidClaims = [...store.claims.values()].filter((c) => c.status === 'paid');
  const paidClaimsTotalCents = sumCents(paidClaims.map((c) => c.amountCents));
  return {
    ledgerEntries: store.ledger.length,
    paidClaims: paidClaims.length,
    ledgerTotalCents,
    paidClaimsTotalCents,
    balanced: ledgerTotalCents === paidClaimsTotalCents && store.ledger.length === paidClaims.length,
  };
}

function getLedgerEntry(store, id) {
  const entry = store.ledger.find((e) => e.id === id);
  if (!entry) throw notFound('ledger entry');
  return entry;
}

module.exports = { payClaim, listLedger, reconcile, getLedgerEntry };
