'use strict';

const { requireIsoDate, requireString } = require('./validation');
const { badRequest, notFound } = require('./errors');
const { nextId, nowIso } = require('./store');
const { isKnownCategory, getCategory } = require('./categories');
const { getParticipant } = require('./participants');
const { getProvider } = require('./providers');
const { getPlan, committedCents } = require('./plans');
const { lineTotalCents, splitGst } = require('./money');
const { recordAudit } = require('./audit');
const { notify } = require('./notifications');

/**
 * Invoices / claims and their validation.
 *
 * A claim is checked against the plan before a plan manager ever sees it:
 *  1. service date falls inside the plan period
 *  2. the plan actually has a budget for the claimed category
 *  3. the provider offers that category and is active
 *  4. units x rate equals the claimed amount (no arithmetic surprises)
 *  5. enough budget remains in the category (approved + paid committed)
 *  6. it is not a duplicate of an earlier live claim (same provider,
 *     participant, date, category and amount, or same invoice number)
 *
 * Claims failing checks are stored as `rejected` with human-readable
 * reasons rather than thrown away, mirroring how a real plan manager
 * keeps an audit trail of declined invoices. Structurally invalid input
 * (missing fields, bad dates) is a 400 instead.
 *
 * These are demo rules over synthetic categories — not real NDIS
 * claiming rules.
 */
const CLAIM_STATUSES = ['pending-review', 'approved', 'rejected', 'paid'];

function validateClaim(store, candidate) {
  const reasons = [];
  const { plan, provider, categoryCode, serviceDate, units, rateCentsPerUnit, amountCents, invoiceNumber } = candidate;

  if (serviceDate < plan.startDate || serviceDate > plan.endDate) {
    reasons.push(`service date ${serviceDate} is outside the plan period ${plan.startDate} to ${plan.endDate}`);
  }
  const budgetLine = plan.budgets.find((b) => b.categoryCode === categoryCode);
  if (!budgetLine) {
    reasons.push(`plan has no budget for category ${categoryCode}`);
  }
  if (provider.status !== 'active') reasons.push('provider is not active');
  if (!provider.categories.includes(categoryCode)) {
    reasons.push('provider does not offer this category');
  }
  const expectedCents = lineTotalCents(units, rateCentsPerUnit);
  if (expectedCents !== amountCents) {
    reasons.push(`amount ${amountCents}c does not equal units x rate (${expectedCents}c)`);
  }
  if (budgetLine) {
    const remaining = budgetLine.allocatedCents - committedCents(store, plan.id, categoryCode);
    if (amountCents > remaining) {
      reasons.push(`insufficient budget: ${remaining}c remains in ${categoryCode}, claim is ${amountCents}c`);
    }
  }
  for (const other of store.claims.values()) {
    if (other.status === 'rejected') continue;
    const sameInvoice = invoiceNumber && other.providerId === provider.id && other.invoiceNumber === invoiceNumber;
    const sameService =
      other.providerId === provider.id &&
      other.participantId === candidate.participantId &&
      other.serviceDate === serviceDate &&
      other.categoryCode === categoryCode &&
      other.amountCents === amountCents;
    if (sameInvoice || sameService) {
      reasons.push(`possible duplicate of claim ${other.id}`);
      break;
    }
  }
  return reasons;
}

function submitClaim(store, actor, input = {}) {
  const participant = getParticipant(store, input.participantId);
  const provider = getProvider(store, input.providerId);
  const plan = getPlan(store, input.planId);
  if (plan.participantId !== participant.id) throw badRequest('plan does not belong to participant');
  if (!isKnownCategory(input.categoryCode)) throw badRequest(`unknown synthetic category: ${input.categoryCode}`);
  const serviceDate = requireIsoDate(input.serviceDate, 'serviceDate');
  const invoiceNumber = requireString(input.invoiceNumber, 'invoiceNumber', { max: 60 });
  const units = input.units;
  if (!(typeof units === 'number' && units > 0)) throw badRequest('units must be a positive number');
  if (!Number.isInteger(input.rateCentsPerUnit) || input.rateCentsPerUnit <= 0) {
    throw badRequest('rateCentsPerUnit must be a positive integer (cents)');
  }
  if (!Number.isInteger(input.amountCents) || input.amountCents <= 0) {
    throw badRequest('amountCents must be a positive integer (cents)');
  }

  const candidate = {
    participantId: participant.id, providerId: provider.id, plan, provider,
    categoryCode: input.categoryCode, serviceDate, units,
    rateCentsPerUnit: input.rateCentsPerUnit, amountCents: input.amountCents, invoiceNumber,
  };
  const rejectionReasons = validateClaim(store, candidate);
  const category = getCategory(input.categoryCode);
  const gst = splitGst(input.amountCents, category.gstApplies);

  const claim = {
    id: nextId(store, 'clm'),
    participantId: participant.id,
    providerId: provider.id,
    planId: plan.id,
    bookingId: input.bookingId || null,
    categoryCode: input.categoryCode,
    serviceDate,
    invoiceNumber,
    units,
    rateCentsPerUnit: input.rateCentsPerUnit,
    amountCents: input.amountCents,
    exGstCents: gst.exGstCents,
    gstCents: gst.gstCents,
    status: rejectionReasons.length ? 'rejected' : 'pending-review',
    rejectionReasons,
    submittedBy: actor.id,
    reviewedBy: null,
    createdAt: nowIso(),
    updatedAt: nowIso(),
  };
  store.claims.set(claim.id, claim);
  recordAudit(store, {
    actorId: actor.id, actorRole: actor.role, action: 'claim.submit',
    entityType: 'claim', entityId: claim.id, detail: claim.status,
  });
  if (claim.status === 'rejected') {
    notify(store, {
      recipientId: provider.id, type: 'claim.rejected',
      title: 'Invoice could not be accepted',
      body: `Invoice ${invoiceNumber}: ${rejectionReasons.join('; ')}`,
    });
  }
  return claim;
}

function getClaim(store, id) {
  const claim = store.claims.get(id);
  if (!claim) throw notFound('claim');
  return claim;
}

function listClaims(store, { participantId, providerId, planId, status } = {}) {
  return [...store.claims.values()].filter(
    (c) =>
      (participantId === undefined || c.participantId === participantId) &&
      (providerId === undefined || c.providerId === providerId) &&
      (planId === undefined || c.planId === planId) &&
      (status === undefined || c.status === status),
  );
}

/**
 * Approve a pending claim. Budget is re-checked at approval time because
 * other claims may have been approved since submission.
 */
function approveClaim(store, actor, id) {
  const claim = getClaim(store, id);
  if (claim.status !== 'pending-review') throw badRequest(`claim is ${claim.status}, not pending-review`);
  const plan = getPlan(store, claim.planId);
  const line = plan.budgets.find((b) => b.categoryCode === claim.categoryCode);
  const remaining = line ? line.allocatedCents - committedCents(store, plan.id, claim.categoryCode) : 0;
  if (claim.amountCents > remaining) {
    claim.status = 'rejected';
    claim.rejectionReasons = [`insufficient budget at approval: ${remaining}c remains in ${claim.categoryCode}`];
    claim.reviewedBy = actor.id;
    claim.updatedAt = nowIso();
    recordAudit(store, { actorId: actor.id, actorRole: actor.role, action: 'claim.reject', entityType: 'claim', entityId: id, detail: 'budget' });
    return claim;
  }
  claim.status = 'approved';
  claim.reviewedBy = actor.id;
  claim.updatedAt = nowIso();
  recordAudit(store, { actorId: actor.id, actorRole: actor.role, action: 'claim.approve', entityType: 'claim', entityId: id });
  notify(store, {
    recipientId: claim.providerId, type: 'claim.approved',
    title: 'Invoice approved', body: `Invoice ${claim.invoiceNumber} was approved for payment.`,
  });
  return claim;
}

function rejectClaim(store, actor, id, reason) {
  const claim = getClaim(store, id);
  if (claim.status !== 'pending-review') throw badRequest(`claim is ${claim.status}, not pending-review`);
  claim.status = 'rejected';
  claim.rejectionReasons = [requireString(reason, 'reason')];
  claim.reviewedBy = actor.id;
  claim.updatedAt = nowIso();
  recordAudit(store, { actorId: actor.id, actorRole: actor.role, action: 'claim.reject', entityType: 'claim', entityId: id, detail: reason });
  notify(store, {
    recipientId: claim.providerId, type: 'claim.rejected',
    title: 'Invoice rejected', body: `Invoice ${claim.invoiceNumber}: ${reason}`,
  });
  return claim;
}

module.exports = { CLAIM_STATUSES, submitClaim, getClaim, listClaims, approveClaim, rejectClaim, validateClaim };
