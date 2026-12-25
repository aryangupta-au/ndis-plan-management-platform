'use strict';

const { forbidden } = require('./errors');

/**
 * Role-based access control.
 *
 * Roles mirror the actors in plan management:
 *  - participant: views own plan/budgets, receives notifications
 *  - provider: manages own bookings, submits invoices/claims
 *  - plan-manager: onboards participants/providers, approves claims, pays
 *  - admin: everything, including audit log and user management
 */
const ROLE_PERMISSIONS = {
  participant: ['plan:read', 'budget:read', 'booking:read', 'document:upload', 'notification:read'],
  provider: ['booking:read', 'booking:write', 'claim:submit', 'claim:read', 'notification:read'],
  'plan-manager': [
    'participant:write', 'participant:read', 'plan:write', 'plan:read', 'budget:read',
    'provider:write', 'provider:read', 'booking:read', 'booking:write',
    'claim:read', 'claim:approve', 'payment:write', 'payment:read',
    'document:verify', 'forecast:read', 'notification:read', 'audit:read',
  ],
  admin: ['*'],
};

const ROLES = Object.keys(ROLE_PERMISSIONS);

function can(role, permission) {
  const granted = ROLE_PERMISSIONS[role];
  if (!granted) return false;
  return granted.includes('*') || granted.includes(permission);
}

function requirePermission(actor, permission) {
  if (!actor || !can(actor.role, permission)) {
    throw forbidden(`Role ${actor ? actor.role : 'anonymous'} cannot perform ${permission}`);
  }
}

module.exports = { ROLE_PERMISSIONS, ROLES, can, requirePermission };
