'use strict';

const { requireIsoDate, daysBetween } = require('./validation');
const { getPlan, budgetSummary } = require('./plans');

/**
 * Budget forecasting / burn rate.
 *
 * For each category: how fast money is being committed per elapsed day,
 * what the plan-end position looks like if that pace continues, and how
 * many days until the category runs out. This is a simple linear model —
 * useful as an early-warning signal, not a prediction guarantee — and
 * the API labels it as such.
 */
function forecastPlan(store, planId, asOfDate) {
  const plan = getPlan(store, planId);
  const asOf = requireIsoDate(asOfDate, 'asOfDate');
  const totalDays = Math.max(1, daysBetween(plan.startDate, plan.endDate));
  const elapsedDays = Math.min(totalDays, Math.max(0, daysBetween(plan.startDate, asOf)));
  const remainingDays = Math.max(0, daysBetween(asOf, plan.endDate));
  const summary = budgetSummary(store, planId);

  const lines = summary.lines.map((line) => {
    const dailyBurnCents = elapsedDays === 0 ? 0 : line.spentCents / elapsedDays;
    const projectedSpendCents = Math.round(line.spentCents + dailyBurnCents * remainingDays);
    const projectedRemainingCents = line.allocatedCents - projectedSpendCents;
    const daysUntilExhausted =
      dailyBurnCents > 0 ? Math.floor(line.remainingCents / dailyBurnCents) : null;
    let risk = 'on-track';
    if (line.remainingCents <= 0) risk = 'exhausted';
    else if (projectedRemainingCents < 0) risk = 'overspend-risk';
    else if (line.allocatedCents > 0 && projectedRemainingCents < line.allocatedCents * 0.1) {
      risk = 'watch';
    }
    return {
      categoryCode: line.categoryCode,
      allocatedCents: line.allocatedCents,
      spentCents: line.spentCents,
      remainingCents: line.remainingCents,
      dailyBurnCents: Math.round(dailyBurnCents),
      projectedSpendCents,
      projectedRemainingCents,
      daysUntilExhausted,
      risk,
    };
  });

  return {
    planId: plan.id,
    asOfDate: asOf,
    planStartDate: plan.startDate,
    planEndDate: plan.endDate,
    totalDays,
    elapsedDays,
    remainingDays,
    model: 'linear burn rate over elapsed plan days (early-warning estimate, not a guarantee)',
    lines,
    overallRisk: lines.some((l) => l.risk === 'exhausted' || l.risk === 'overspend-risk')
      ? 'overspend-risk'
      : lines.some((l) => l.risk === 'watch')
        ? 'watch'
        : 'on-track',
  };
}

module.exports = { forecastPlan };
