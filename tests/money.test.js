'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const {
  parseAudToCents, formatAud, lineTotalCents, gstComponentCents, splitGst, sumCents,
} = require('../src/money');

test('parseAudToCents parses whole dollars and cents exactly', () => {
  assert.equal(parseAudToCents('123.45'), 12345);
  assert.equal(parseAudToCents('100'), 10000);
  assert.equal(parseAudToCents('0.5'), 50);
  assert.equal(parseAudToCents('-12.00'), -1200);
});

test('parseAudToCents rejects malformed amounts', () => {
  assert.throws(() => parseAudToCents('12.345'), TypeError);
  assert.throws(() => parseAudToCents('abc'), TypeError);
  assert.throws(() => parseAudToCents(12.5), TypeError);
});

test('formatAud formats cents with grouping and sign', () => {
  assert.equal(formatAud(123456), 'A$1,234.56');
  assert.equal(formatAud(0), 'A$0.00');
  assert.equal(formatAud(-1200), '-A$12.00');
  assert.equal(formatAud(5), 'A$0.05');
});

test('lineTotalCents handles fractional units with half-up rounding', () => {
  assert.equal(lineTotalCents(3, 6500), 19500);
  assert.equal(lineTotalCents(1.5, 6501), 9752); // 9751.5 rounds up
  assert.throws(() => lineTotalCents(0, 6500), TypeError);
  assert.throws(() => lineTotalCents(1, 65.5), TypeError);
});

test('GST helpers split inclusive amounts at 10%', () => {
  assert.equal(gstComponentCents(11000), 1000);
  assert.deepEqual(splitGst(11000, true), { exGstCents: 10000, gstCents: 1000, incGstCents: 11000 });
  assert.deepEqual(splitGst(11000, false), { exGstCents: 11000, gstCents: 0, incGstCents: 11000 });
});

test('sumCents adds integer cents and rejects floats', () => {
  assert.equal(sumCents([100, 250, 50]), 400);
  assert.equal(sumCents([]), 0);
  assert.throws(() => sumCents([1.5]), TypeError);
});
