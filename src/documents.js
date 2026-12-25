'use strict';

const { requireString, requireEnum } = require('./validation');
const { badRequest, notFound, conflict } = require('./errors');
const { nextId, nowIso } = require('./store');
const { getParticipant } = require('./participants');
const { recordAudit } = require('./audit');

/**
 * Document checklist per participant. Only metadata is stored (name,
 * type, status) — file upload/storage is out of scope for the demo,
 * and no real identity documents should ever be put into it.
 */
const REQUIRED_DOCUMENT_TYPES = [
  'service-agreement',
  'plan-copy',
  'consent-form',
  'bank-details-form',
  'identity-check',
];
const DOCUMENT_STATUSES = ['pending', 'received', 'verified', 'rejected'];

function addDocument(store, actor, input = {}) {
  const participant = getParticipant(store, input.participantId);
  const type = requireEnum(input.type, 'type', REQUIRED_DOCUMENT_TYPES);
  const fileName = requireString(input.fileName, 'fileName', { max: 160 });
  const existing = [...store.documents.values()].find(
    (d) => d.participantId === participant.id && d.type === type && d.status !== 'rejected',
  );
  if (existing) throw conflict(`a ${type} document already exists for this participant`);
  const document = {
    id: nextId(store, 'doc'),
    participantId: participant.id,
    type,
    fileName,
    status: 'received',
    uploadedBy: actor.id,
    verifiedBy: null,
    createdAt: nowIso(),
    updatedAt: nowIso(),
  };
  store.documents.set(document.id, document);
  recordAudit(store, { actorId: actor.id, actorRole: actor.role, action: 'document.add', entityType: 'document', entityId: document.id, detail: type });
  return document;
}

function setDocumentStatus(store, actor, id, status) {
  const document = store.documents.get(id);
  if (!document) throw notFound('document');
  requireEnum(status, 'status', DOCUMENT_STATUSES);
  if (status === 'verified' && document.status !== 'received') {
    throw badRequest('only a received document can be verified');
  }
  document.status = status;
  document.verifiedBy = status === 'verified' ? actor.id : document.verifiedBy;
  document.updatedAt = nowIso();
  recordAudit(store, { actorId: actor.id, actorRole: actor.role, action: 'document.status', entityType: 'document', entityId: id, detail: status });
  return document;
}

/** Checklist view: every required type, present or missing, plus %. */
function documentChecklist(store, participantId) {
  getParticipant(store, participantId);
  const docs = [...store.documents.values()].filter((d) => d.participantId === participantId);
  const items = REQUIRED_DOCUMENT_TYPES.map((type) => {
    const doc = docs.find((d) => d.type === type && d.status !== 'rejected');
    return { type, status: doc ? doc.status : 'missing', documentId: doc ? doc.id : null };
  });
  const verified = items.filter((i) => i.status === 'verified').length;
  return {
    participantId,
    items,
    verifiedCount: verified,
    requiredCount: REQUIRED_DOCUMENT_TYPES.length,
    completenessPercent: Math.round((verified / REQUIRED_DOCUMENT_TYPES.length) * 100),
    complete: verified === REQUIRED_DOCUMENT_TYPES.length,
  };
}

module.exports = { REQUIRED_DOCUMENT_TYPES, DOCUMENT_STATUSES, addDocument, setDocumentStatus, documentChecklist };
