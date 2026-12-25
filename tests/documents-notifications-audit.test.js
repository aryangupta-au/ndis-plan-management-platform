'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const documents = require('../src/documents');
const notifications = require('../src/notifications');
const { listAudit } = require('../src/audit');
const { submitClaim, approveClaim } = require('../src/claims');
const { makeWorld, claimInput } = require('./helpers');

test('document checklist starts empty and tracks completeness', () => {
  const w = makeWorld();
  let checklist = documents.documentChecklist(w.store, w.participant.id);
  assert.equal(checklist.completenessPercent, 0);
  assert.equal(checklist.complete, false);
  assert.equal(checklist.items.length, 5);

  const doc = documents.addDocument(w.store, w.manager, {
    participantId: w.participant.id, type: 'service-agreement', fileName: 'synthetic-agreement.pdf',
  });
  checklist = documents.documentChecklist(w.store, w.participant.id);
  assert.equal(checklist.items.find((i) => i.type === 'service-agreement').status, 'received');
  assert.equal(checklist.completenessPercent, 0); // received is not verified

  documents.setDocumentStatus(w.store, w.manager, doc.id, 'verified');
  checklist = documents.documentChecklist(w.store, w.participant.id);
  assert.equal(checklist.completenessPercent, 20);
  assert.equal(checklist.verifiedCount, 1);
});

test('duplicate live document type conflicts; unknown type rejected', () => {
  const w = makeWorld();
  documents.addDocument(w.store, w.manager, {
    participantId: w.participant.id, type: 'plan-copy', fileName: 'plan.pdf',
  });
  assert.throws(
    () => documents.addDocument(w.store, w.manager, {
      participantId: w.participant.id, type: 'plan-copy', fileName: 'plan2.pdf',
    }),
    (err) => err.status === 409,
  );
  assert.throws(
    () => documents.addDocument(w.store, w.manager, {
      participantId: w.participant.id, type: 'passport', fileName: 'p.pdf',
    }),
    (err) => err.status === 400,
  );
});

test('notifications are created on claim approval and can be marked read', () => {
  const w = makeWorld();
  const claim = submitClaim(w.store, w.providerActor, claimInput(w));
  approveClaim(w.store, w.manager, claim.id);
  const unread = notifications.listNotifications(w.store, w.provider.id, { unreadOnly: true });
  assert.equal(unread.length, 1);
  assert.equal(unread[0].type, 'claim.approved');
  notifications.markRead(w.store, unread[0].id);
  assert.equal(notifications.listNotifications(w.store, w.provider.id, { unreadOnly: true }).length, 0);
  assert.throws(() => notifications.markRead(w.store, 'ntf_9999'), (err) => err.status === 404);
});

test('rejected claim notifies the provider with reasons', () => {
  const w = makeWorld();
  submitClaim(w.store, w.providerActor, claimInput(w, { serviceDate: '2027-03-01' }));
  const notes = notifications.listNotifications(w.store, w.provider.id);
  assert.equal(notes.length, 1);
  assert.match(notes[0].body, /outside the plan period/);
});

test('audit log records the full claim lifecycle in order', () => {
  const w = makeWorld();
  const claim = submitClaim(w.store, w.providerActor, claimInput(w));
  approveClaim(w.store, w.manager, claim.id);
  const entries = listAudit(w.store, { entityType: 'claim', entityId: claim.id });
  assert.deepEqual(entries.map((e) => e.action), ['claim.submit', 'claim.approve']);
  assert.equal(entries[0].actorRole, 'provider');
  assert.equal(entries[1].actorRole, 'plan-manager');
  assert.ok(listAudit(w.store, { entityType: 'participant' }).length >= 1);
});
