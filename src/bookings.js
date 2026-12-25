'use strict';

const { requireIsoDate, requireString, requireEnum, optionalString } = require('./validation');
const { badRequest, notFound, conflict } = require('./errors');
const { nextId, nowIso } = require('./store');
const { isKnownCategory } = require('./categories');
const { getParticipant } = require('./participants');
const { getProvider } = require('./providers');
const { lineTotalCents } = require('./money');
const { recordAudit } = require('./audit');
const { notify } = require('./notifications');

/** Service bookings between a participant and a provider. */
const BOOKING_STATUSES = ['scheduled', 'completed', 'cancelled', 'no-show'];

function createBooking(store, actor, input = {}) {
  const participant = getParticipant(store, input.participantId);
  const provider = getProvider(store, input.providerId);
  if (provider.status !== 'active') throw badRequest('provider is not active');
  if (!isKnownCategory(input.categoryCode)) throw badRequest(`unknown synthetic category: ${input.categoryCode}`);
  if (!provider.categories.includes(input.categoryCode)) {
    throw badRequest('provider does not offer this category');
  }
  const serviceDate = requireIsoDate(input.serviceDate, 'serviceDate');
  const startTime = requireString(input.startTime || '09:00', 'startTime', { max: 5 });
  if (!/^\d{2}:\d{2}$/.test(startTime)) throw badRequest('startTime must be HH:MM');
  const units = input.units;
  if (!(typeof units === 'number' && units > 0)) throw badRequest('units must be a positive number');
  const rateCentsPerUnit = input.rateCentsPerUnit;
  if (!Number.isInteger(rateCentsPerUnit) || rateCentsPerUnit <= 0) {
    throw badRequest('rateCentsPerUnit must be a positive integer (cents)');
  }
  // A provider cannot be double-booked at the same date/time.
  for (const b of store.bookings.values()) {
    if (b.providerId === provider.id && b.serviceDate === serviceDate &&
        b.startTime === startTime && b.status === 'scheduled') {
      throw conflict('provider already has a booking at that date and time');
    }
  }
  const booking = {
    id: nextId(store, 'bok'),
    participantId: participant.id,
    providerId: provider.id,
    categoryCode: input.categoryCode,
    serviceDate,
    startTime,
    units,
    rateCentsPerUnit,
    estimatedCents: lineTotalCents(units, rateCentsPerUnit),
    status: 'scheduled',
    notes: optionalString(input.notes, 'notes'),
    createdAt: nowIso(),
    updatedAt: nowIso(),
  };
  store.bookings.set(booking.id, booking);
  recordAudit(store, { actorId: actor.id, actorRole: actor.role, action: 'booking.create', entityType: 'booking', entityId: booking.id });
  notify(store, {
    recipientId: participant.id,
    type: 'booking.scheduled',
    title: 'Service booking scheduled',
    body: `${provider.businessName} on ${serviceDate} at ${startTime} (synthetic demo data).`,
  });
  return booking;
}

function getBooking(store, id) {
  const booking = store.bookings.get(id);
  if (!booking) throw notFound('booking');
  return booking;
}

function listBookings(store, { participantId, providerId, status } = {}) {
  return [...store.bookings.values()].filter(
    (b) =>
      (participantId === undefined || b.participantId === participantId) &&
      (providerId === undefined || b.providerId === providerId) &&
      (status === undefined || b.status === status),
  );
}

function setBookingStatus(store, actor, id, status) {
  const booking = getBooking(store, id);
  requireEnum(status, 'status', BOOKING_STATUSES);
  if (booking.status === 'completed' && status !== 'completed') {
    throw badRequest('a completed booking cannot change status');
  }
  booking.status = status;
  booking.updatedAt = nowIso();
  recordAudit(store, { actorId: actor.id, actorRole: actor.role, action: 'booking.status', entityType: 'booking', entityId: id, detail: status });
  return booking;
}

module.exports = { BOOKING_STATUSES, createBooking, getBooking, listBookings, setBookingStatus };
