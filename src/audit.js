'use strict';

const { nextId, nowIso } = require('./store');

/**
 * Append-only audit log. Every state-changing service call records who
 * did what to which entity, so a plan manager can reconstruct history.
 * Entries are never mutated or deleted through the API.
 */
function recordAudit(store, { actorId = 'system', actorRole = 'system', action, entityType, entityId, detail = null }) {
  const entry = {
    id: nextId(store, 'aud'),
    at: nowIso(),
    actorId,
    actorRole,
    action,
    entityType,
    entityId,
    detail,
  };
  store.auditLog.push(entry);
  return entry;
}

function listAudit(store, { entityType, entityId, actorId } = {}) {
  return store.auditLog.filter(
    (e) =>
      (entityType === undefined || e.entityType === entityType) &&
      (entityId === undefined || e.entityId === entityId) &&
      (actorId === undefined || e.actorId === actorId),
  );
}

module.exports = { recordAudit, listAudit };
