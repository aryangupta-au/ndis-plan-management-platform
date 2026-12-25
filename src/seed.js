'use strict';

/**
 * Synthetic seed data. Every person, business, rate and amount below is
 * fictional and invented for this portfolio demo. Nothing here is a real
 * participant, provider, NDIS price or claim.
 */
const { createParticipant } = require('./participants');
const { createProvider, setProviderStatus } = require('./providers');
const { createPlan } = require('./plans');
const { createBooking, setBookingStatus } = require('./bookings');
const { submitClaim, approveClaim } = require('./claims');
const { payClaim } = require('./payments');
const { addDocument, setDocumentStatus } = require('./documents');

function seedDemoData(store) {
  const manager = { id: 'usr_seed_manager', role: 'plan-manager' };

  const mia = createParticipant(store, manager, {
    fullName: 'Mia Example (fictional)', email: 'mia.example@example.invalid',
    suburb: 'Fitzroy', state: 'VIC',
  });
  const liam = createParticipant(store, manager, {
    fullName: 'Liam Sample (fictional)', email: 'liam.sample@example.invalid',
    suburb: 'Parramatta', state: 'NSW',
  });

  const careCo = createProvider(store, manager, {
    businessName: 'Harbour Care Collective (fictional)',
    email: 'hello@harbour-care.example.invalid',
    categories: ['SYN-DAILY', 'SYN-COMMUNITY', 'SYN-HOME'],
  });
  setProviderStatus(store, manager, careCo.id, 'active');
  const therapyCo = createProvider(store, manager, {
    businessName: 'Northside Therapy Studio (fictional)',
    email: 'bookings@northside-therapy.example.invalid',
    categories: ['SYN-THERAPY', 'SYN-TRANSPORT'],
  });
  setProviderStatus(store, manager, therapyCo.id, 'active');

  const miaPlan = createPlan(store, manager, {
    participantId: mia.id, startDate: '2026-01-01', endDate: '2026-12-31',
    budgets: [
      { categoryCode: 'SYN-DAILY', allocatedCents: 2400000 },
      { categoryCode: 'SYN-THERAPY', allocatedCents: 900000 },
      { categoryCode: 'SYN-TRANSPORT', allocatedCents: 300000 },
    ],
  });
  const liamPlan = createPlan(store, manager, {
    participantId: liam.id, startDate: '2026-02-01', endDate: '2027-01-31',
    budgets: [
      { categoryCode: 'SYN-COMMUNITY', allocatedCents: 1500000 },
      { categoryCode: 'SYN-HOME', allocatedCents: 800000 },
    ],
  });

  const booking = createBooking(store, manager, {
    participantId: mia.id, providerId: careCo.id, categoryCode: 'SYN-DAILY',
    serviceDate: '2026-03-10', startTime: '09:00', units: 3, rateCentsPerUnit: 6500,
  });
  setBookingStatus(store, manager, booking.id, 'completed');

  const claim = submitClaim(store, { id: careCo.id, role: 'provider' }, {
    participantId: mia.id, providerId: careCo.id, planId: miaPlan.id, bookingId: booking.id,
    categoryCode: 'SYN-DAILY', serviceDate: '2026-03-10',
    invoiceNumber: 'SYN-INV-1001', units: 3, rateCentsPerUnit: 6500, amountCents: 19500,
  });
  approveClaim(store, manager, claim.id);
  payClaim(store, manager, claim.id, { idempotencyKey: 'seed-pay-1001' });

  const doc = addDocument(store, manager, {
    participantId: mia.id, type: 'service-agreement', fileName: 'synthetic-service-agreement.pdf',
  });
  setDocumentStatus(store, manager, doc.id, 'verified');

  return { mia, liam, careCo, therapyCo, miaPlan, liamPlan };
}

module.exports = { seedDemoData };
