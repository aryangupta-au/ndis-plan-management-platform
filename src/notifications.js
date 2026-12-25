'use strict';

const { nextId, nowIso } = require('./store');
const { notFound } = require('./errors');

/** In-app notifications (email/SMS delivery is out of scope for the demo). */
function notify(store, { recipientId, type, title, body }) {
  const notification = {
    id: nextId(store, 'ntf'),
    recipientId,
    type,
    title,
    body,
    read: false,
    createdAt: nowIso(),
  };
  store.notifications.set(notification.id, notification);
  return notification;
}

function listNotifications(store, recipientId, { unreadOnly = false } = {}) {
  return [...store.notifications.values()]
    .filter((n) => n.recipientId === recipientId && (!unreadOnly || !n.read))
    .sort((a, b) => a.createdAt.localeCompare(b.createdAt));
}

function markRead(store, id) {
  const notification = store.notifications.get(id);
  if (!notification) throw notFound('notification');
  notification.read = true;
  return notification;
}

module.exports = { notify, listNotifications, markRead };
