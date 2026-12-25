'use strict';

/**
 * Synthetic support categories for this portfolio demo.
 *
 * These names, codes and indicative rates are invented for demonstration.
 * They are NOT real NDIS support categories, price limits or claiming
 * rules, and must not be used for real claims. A production system would
 * load the current official catalogue from a governed source instead of
 * hard-coding it.
 */
const SUPPORT_CATEGORIES = [
  { code: 'SYN-DAILY', name: 'Synthetic Daily Living Support', unit: 'hour', gstApplies: false, indicativeRateCents: 6500 },
  { code: 'SYN-COMMUNITY', name: 'Synthetic Community Access', unit: 'hour', gstApplies: false, indicativeRateCents: 5800 },
  { code: 'SYN-THERAPY', name: 'Synthetic Therapy Session', unit: 'session', gstApplies: false, indicativeRateCents: 18000 },
  { code: 'SYN-TRANSPORT', name: 'Synthetic Transport', unit: 'trip', gstApplies: true, indicativeRateCents: 4500 },
  { code: 'SYN-EQUIPMENT', name: 'Synthetic Equipment Item', unit: 'item', gstApplies: true, indicativeRateCents: 25000 },
  { code: 'SYN-HOME', name: 'Synthetic Home Support', unit: 'hour', gstApplies: true, indicativeRateCents: 5200 },
];

const byCode = new Map(SUPPORT_CATEGORIES.map((c) => [c.code, c]));

function getCategory(code) {
  return byCode.get(code) || null;
}

function isKnownCategory(code) {
  return byCode.has(code);
}

module.exports = { SUPPORT_CATEGORIES, getCategory, isKnownCategory };
