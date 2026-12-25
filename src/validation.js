'use strict';

const { badRequest } = require('./errors');

function requireString(value, field, { min = 1, max = 200 } = {}) {
  if (typeof value !== 'string' || value.trim().length < min) {
    throw badRequest(`${field} is required`);
  }
  if (value.trim().length > max) throw badRequest(`${field} is too long`);
  return value.trim();
}

function optionalString(value, field, { max = 500 } = {}) {
  if (value === undefined || value === null || value === '') return null;
  if (typeof value !== 'string') throw badRequest(`${field} must be a string`);
  if (value.length > max) throw badRequest(`${field} is too long`);
  return value.trim();
}

function requireEmail(value, field = 'email') {
  const email = requireString(value, field, { max: 254 }).toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw badRequest(`${field} is invalid`);
  return email;
}

/** Validate an ISO calendar date (YYYY-MM-DD) and return it unchanged. */
function requireIsoDate(value, field) {
  const text = requireString(value, field, { max: 10 });
  if (!/^\d{4}-\d{2}-\d{2}$/.test(text)) throw badRequest(`${field} must be YYYY-MM-DD`);
  const date = new Date(`${text}T00:00:00Z`);
  if (Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== text) {
    throw badRequest(`${field} is not a real calendar date`);
  }
  return text;
}

function requirePositiveInt(value, field) {
  if (!Number.isInteger(value) || value <= 0) {
    throw badRequest(`${field} must be a positive integer`);
  }
  return value;
}

function requireNonNegativeInt(value, field) {
  if (!Number.isInteger(value) || value < 0) {
    throw badRequest(`${field} must be a non-negative integer`);
  }
  return value;
}

function requireEnum(value, field, allowed) {
  if (!allowed.includes(value)) {
    throw badRequest(`${field} must be one of: ${allowed.join(', ')}`);
  }
  return value;
}

function requireArray(value, field, { min = 0 } = {}) {
  if (!Array.isArray(value) || value.length < min) {
    throw badRequest(`${field} must be an array with at least ${min} item(s)`);
  }
  return value;
}

/** Whole days between two ISO dates (b - a). */
function daysBetween(a, b) {
  const ms = Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`);
  return Math.round(ms / 86400000);
}

module.exports = {
  requireString,
  optionalString,
  requireEmail,
  requireIsoDate,
  requirePositiveInt,
  requireNonNegativeInt,
  requireEnum,
  requireArray,
  daysBetween,
};
