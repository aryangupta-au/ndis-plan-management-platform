'use strict';

/**
 * Money handling.
 *
 * All amounts are integer AUD cents. Floating-point dollars are never used
 * for storage or arithmetic, which avoids binary rounding drift. Conversion
 * to/from display strings happens only at the edges.
 *
 * GST note: whether GST applies to a support depends on the real-world
 * rules for that support. This demo does not encode real NDIS GST rules;
 * each synthetic category carries an explicit `gstApplies` flag and the
 * helpers below simply apply the standard 10% rate when that flag is set.
 */

const GST_RATE = 0.1;

function assertCents(value, field = 'amountCents') {
  if (!Number.isInteger(value)) {
    throw new TypeError(`${field} must be an integer number of cents`);
  }
  return value;
}

/** Parse a decimal AUD string like "123.45" into integer cents, exactly. */
function parseAudToCents(text) {
  if (typeof text !== 'string') throw new TypeError('amount must be a string');
  const match = /^(-?)(\d+)(?:\.(\d{1,2}))?$/.exec(text.trim());
  if (!match) throw new TypeError(`invalid AUD amount: ${text}`);
  const sign = match[1] === '-' ? -1 : 1;
  const dollars = Number(match[2]);
  const cents = Number((match[3] || '').padEnd(2, '0') || '0');
  return sign * (dollars * 100 + cents);
}

/** Format integer cents as e.g. "A$1,234.56" (negative: "-A$12.00"). */
function formatAud(cents) {
  assertCents(cents);
  const sign = cents < 0 ? '-' : '';
  const abs = Math.abs(cents);
  const dollars = Math.floor(abs / 100).toLocaleString('en-AU');
  const remainder = String(abs % 100).padStart(2, '0');
  return `${sign}A$${dollars}.${remainder}`;
}

/** Line total for a quantity of units at a per-unit rate, in cents. */
function lineTotalCents(units, rateCentsPerUnit) {
  if (!(typeof units === 'number' && Number.isFinite(units) && units > 0)) {
    throw new TypeError('units must be a positive number');
  }
  assertCents(rateCentsPerUnit, 'rateCentsPerUnit');
  // Units may be fractional (e.g. 1.5 hours); round half-up to whole cents.
  return Math.round(units * rateCentsPerUnit);
}

/** GST component of a GST-inclusive amount (10% => amount / 11). */
function gstComponentCents(inclusiveCents) {
  assertCents(inclusiveCents, 'inclusiveCents');
  return Math.round(inclusiveCents / 11);
}

/** Split an amount into ex-GST and GST parts according to the flag. */
function splitGst(amountCents, gstApplies) {
  assertCents(amountCents);
  if (!gstApplies) return { exGstCents: amountCents, gstCents: 0, incGstCents: amountCents };
  const gstCents = gstComponentCents(amountCents);
  return { exGstCents: amountCents - gstCents, gstCents, incGstCents: amountCents };
}

const sumCents = (values) => values.reduce((total, v) => total + assertCents(v), 0);

module.exports = {
  GST_RATE,
  assertCents,
  parseAudToCents,
  formatAud,
  lineTotalCents,
  gstComponentCents,
  splitGst,
  sumCents,
};
