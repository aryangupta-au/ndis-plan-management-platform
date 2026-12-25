'use strict';

const { requireIsoDate, requireArray, requireNonNegativeInt, daysBetween } = require('./validation');
const { badRequest, notFound, conflict } = require('./errors');
const { nextId, nowIso } = require('./store');
const { isKnownCategory, getCategory } = require('./categories');
const { getParticipant } = require('./participants');
const { recordAudit } = require('./audit');

/**
 * Plans and category budgets.
 *
 * A plan belongs to one participant, runs between two dates, and holds a
 * budget line per synthetic support category. Spent/remaining figures are
 * derived from approved or paid claims (see claims.js), never stored as a
 * mutable counter, so the numbers always reconcile with claim history.
 */

function validateBudgetLine(line) {
  if (!line || typeof line !== 'object') throw badRequest('budget line must be an object');
  if (!isKnownCategory(line.categoryCode)) {
    throw badRequest(`unknown synthetic category: ${line.categoryCode}`);
  }
  return {
    categoryCode: line.categoryCode,
    allocatedCents: requireNonNegativeInt(line.allocatedCents, 'allocatedCents'),
  };
}

function createPlan(store, actor, input = {}) {
  const participant = getParticipant(store, input.participantId);
  const startDate = requireIsoDate(input.startDate, 'startDate');
  const endDate = requireIsoDate(input.endDate, 'endDate');
  if (daysBetween(startDate, endDate) <= 0) throw badRequest('endDate must be after startDate');

  const budgets = requireArray(input.budgets, 'budgets', { min: 1 }).map(validateBudgetLine);
  const seen = new Set();
  for (const line of budgets) {
    if (seen.has(line.categoryCode)) throw badRequest(`duplicate budget category: ${line.categoryCode}`);
    seen.add(line.categoryCode);
  }
  // One active plan per participant at a time in this demo.
  for (const plan of store.plans.values()) {
    if (plan.participantId === participant.id && plan.status === 'active') {
      const overlaps = startDate <= plan.endDate && endDate >= plan.startDate;
      if (overlaps) throw conflict('participant already has an overlapping active plan');
    }
  }

  const plan = {
    id: nextId(store, 'pln'),
    participantId: participant.id,
    startDate,
    endDate,
    status: 'active',
    budgets,
    createdAt: nowIso(),
    updatedAt: nowIso(),
  };
  store.plans.set(plan.id, plan);
  recordAudit(store, { actorId: actor.id, actorRole: actor.role, action: 'plan.create', entityType: 'plan', entityId: plan.id });
  return plan;
}

function getPlan(store, id) {
  const plan = store.plans.get(id);
  if (!plan) throw notFound('plan');
  return plan;
}

function listPlans(store, { participantId, status } = {}) {
  return [...store.plans.values()].filter(
    (p) =>
      (participantId === undefined || p.participantId === participantId) &&
      (status === undefined || p.status === status),
  );
}

function addBudgetLine(store, actor, planId, line) {
  const plan = getPlan(store, planId);
  const clean = validateBudgetLine(line);
  if (plan.budgets.some((b) => b.categoryCode === clean.categoryCode)) {
    throw conflict(`budget already exists for ${clean.categoryCode}`);
  }
  plan.budgets.push(clean);
  plan.updatedAt = nowIso();
  recordAudit(store, { actorId: actor.id, actorRole: actor.role, action: 'plan.budget.add', entityType: 'plan', entityId: planId, detail: clean.categoryCode });
  return plan;
}

function adjustBudget(store, actor, planId, categoryCode, allocatedCents) {
  const plan = getPlan(store, planId);
  const line = plan.budgets.find((b) => b.categoryCode === categoryCode);
  if (!line) throw notFound('budget line');
  line.allocatedCents = requireNonNegativeInt(allocatedCents, 'allocatedCents');
  plan.updatedAt = nowIso();
  recordAudit(store, { actorId: actor.id, actorRole: actor.role, action: 'plan.budget.adjust', entityType: 'plan', entityId: planId, detail: categoryCode });
  return plan;
}

/** Cents committed against a category: approved + paid claims only. */
function committedCents(store, planId, categoryCode) {
  let total = 0;
  for (const claim of store.claims.values()) {
    if (claim.planId === planId && claim.categoryCode === categoryCode &&
        (claim.status === 'approved' || claim.status === 'paid')) {
      total += claim.amountCents;
    }
  }
  return total;
}

/** Budget position per category, with category metadata for display. */
function budgetSummary(store, planId) {
  const plan = getPlan(store, planId);
  const lines = plan.budgets.map((line) => {
    const spentCents = committedCents(store, planId, line.categoryCode);
    const remainingCents = line.allocatedCents - spentCents;
    return {
      categoryCode: line.categoryCode,
      categoryName: getCategory(line.categoryCode).name,
      allocatedCents: line.allocatedCents,
      spentCents,
      remainingCents,
      percentUsed: line.allocatedCents === 0 ? 0 : Math.round((spentCents / line.allocatedCents) * 1000) / 10,
    };
  });
  return {
    planId: plan.id,
    participantId: plan.participantId,
    startDate: plan.startDate,
    endDate: plan.endDate,
    totalAllocatedCents: lines.reduce((s, l) => s + l.allocatedCents, 0),
    totalSpentCents: lines.reduce((s, l) => s + l.spentCents, 0),
    totalRemainingCents: lines.reduce((s, l) => s + l.remainingCents, 0),
    lines,
  };
}

module.exports = {
  createPlan, getPlan, listPlans, addBudgetLine, adjustBudget,
  committedCents, budgetSummary,
};
