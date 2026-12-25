'use strict';

const { requireString, requireEmail, requireEnum, optionalString } = require('./validation');
const { notFound, conflict } = require('./errors');
const { nextId, nowIso } = require('./store');
const { recordAudit } = require('./audit');

/**
 * Participants. All records in this demo are fictional: the synthetic
 * reference (e.g. SYN-P-0001) is deliberately not a real NDIS number
 * format, and seed names are invented.
 */
const PARTICIPANT_STATUSES = ['active', 'on-hold', 'exited'];

function createParticipant(store, actor, input = {}) {
  const fullName = requireString(input.fullName, 'fullName');
  const email = input.email ? requireEmail(input.email) : null;
  const status = input.status ? requireEnum(input.status, 'status', PARTICIPANT_STATUSES) : 'active';
  for (const p of store.participants.values()) {
    if (email && p.email === email) throw conflict('a participant with this email already exists');
  }
  const participant = {
    id: nextId(store, 'par'),
    syntheticRef: `SYN-P-${String(store.participants.size + 1).padStart(4, '0')}`,
    fullName,
    email,
    phone: optionalString(input.phone, 'phone', { max: 30 }),
    suburb: optionalString(input.suburb, 'suburb', { max: 80 }),
    state: input.state ? requireEnum(input.state, 'state', ['NSW', 'VIC', 'QLD', 'SA', 'WA', 'TAS', 'ACT', 'NT']) : null,
    status,
    notes: optionalString(input.notes, 'notes'),
    createdAt: nowIso(),
    updatedAt: nowIso(),
  };
  store.participants.set(participant.id, participant);
  recordAudit(store, { actorId: actor.id, actorRole: actor.role, action: 'participant.create', entityType: 'participant', entityId: participant.id });
  return participant;
}

function getParticipant(store, id) {
  const participant = store.participants.get(id);
  if (!participant) throw notFound('participant');
  return participant;
}

function listParticipants(store, { status, search } = {}) {
  return [...store.participants.values()].filter(
    (p) =>
      (status === undefined || p.status === status) &&
      (search === undefined || p.fullName.toLowerCase().includes(String(search).toLowerCase())),
  );
}

function updateParticipantStatus(store, actor, id, status) {
  const participant = getParticipant(store, id);
  participant.status = requireEnum(status, 'status', PARTICIPANT_STATUSES);
  participant.updatedAt = nowIso();
  recordAudit(store, { actorId: actor.id, actorRole: actor.role, action: 'participant.status', entityType: 'participant', entityId: id, detail: status });
  return participant;
}

module.exports = { PARTICIPANT_STATUSES, createParticipant, getParticipant, listParticipants, updateParticipantStatus };
