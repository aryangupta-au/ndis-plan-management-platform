'use strict';

const crypto = require('node:crypto');
const { requireEmail, requireString, requireEnum } = require('./validation');
const { badRequest, unauthorized, conflict, notFound } = require('./errors');
const { nextId, nowIso } = require('./store');
const { ROLES } = require('./rbac');
const { recordAudit } = require('./audit');

/**
 * Authentication using only the Node standard library:
 *  - passwords hashed with scrypt and a per-user random salt
 *  - bearer tokens are HMAC-SHA256 signed, expiring payloads
 * A production system would typically use a managed identity provider
 * and refresh-token rotation; the shape here keeps the demo dependency
 * free while demonstrating the core mechanics safely.
 */

function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(password, salt, 64).toString('hex');
  return { salt, hash };
}

function verifyPassword(password, salt, expectedHash) {
  const actual = crypto.scryptSync(password, salt, 64);
  const expected = Buffer.from(expectedHash, 'hex');
  return actual.length === expected.length && crypto.timingSafeEqual(actual, expected);
}

function registerUser(store, { email, password, role, displayName }) {
  const cleanEmail = requireEmail(email);
  requireString(password, 'password', { min: 8, max: 200 });
  requireEnum(role, 'role', ROLES);
  for (const user of store.users.values()) {
    if (user.email === cleanEmail) throw conflict('email already registered');
  }
  const { salt, hash } = hashPassword(password);
  const user = {
    id: nextId(store, 'usr'),
    email: cleanEmail,
    displayName: requireString(displayName || cleanEmail, 'displayName'),
    role,
    passwordSalt: salt,
    passwordHash: hash,
    createdAt: nowIso(),
  };
  store.users.set(user.id, user);
  recordAudit(store, { actorId: user.id, actorRole: role, action: 'user.register', entityType: 'user', entityId: user.id });
  return publicUser(user);
}

function publicUser(user) {
  const { passwordSalt, passwordHash, ...safe } = user;
  return safe;
}

function signToken(user, secret, ttlSeconds = 3600, nowSeconds = Math.floor(Date.now() / 1000)) {
  const payload = { sub: user.id, role: user.role, email: user.email, iat: nowSeconds, exp: nowSeconds + ttlSeconds };
  const body = Buffer.from(JSON.stringify(payload)).toString('base64url');
  const signature = crypto.createHmac('sha256', secret).update(body).digest('base64url');
  return `${body}.${signature}`;
}

function login(store, { email, password }, secret, ttlSeconds) {
  const cleanEmail = requireEmail(email);
  const user = [...store.users.values()].find((u) => u.email === cleanEmail);
  // Same error for unknown email and wrong password: no account enumeration.
  if (!user || typeof password !== 'string' || !verifyPassword(password, user.passwordSalt, user.passwordHash)) {
    throw unauthorized('Invalid email or password');
  }
  return { token: signToken(user, secret, ttlSeconds), user: publicUser(user) };
}

function verifyToken(token, secret, nowSeconds = Math.floor(Date.now() / 1000)) {
  if (typeof token !== 'string' || !token.includes('.')) throw unauthorized('Malformed token');
  const [body, signature] = token.split('.');
  const expected = crypto.createHmac('sha256', secret).update(body).digest('base64url');
  const a = Buffer.from(signature || '');
  const b = Buffer.from(expected);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) throw unauthorized('Invalid token signature');
  let payload;
  try {
    payload = JSON.parse(Buffer.from(body, 'base64url').toString('utf8'));
  } catch {
    throw unauthorized('Malformed token payload');
  }
  if (!payload.exp || payload.exp < nowSeconds) throw unauthorized('Token expired');
  return { id: payload.sub, role: payload.role, email: payload.email };
}

function getUser(store, id) {
  const user = store.users.get(id);
  if (!user) throw notFound('user');
  return publicUser(user);
}

module.exports = { registerUser, login, verifyToken, signToken, getUser, publicUser };
