'use strict';

/**
 * HTTP routing layer, deliberately transport-thin: `handle()` takes a
 * method/path/body/headers and returns { status, body }, so the full API
 * is testable without opening a socket. server.js adapts node:http to it.
 */
const { AppError, unauthorized, notFound } = require('./errors');
const { loadConfig } = require('./config');
const { SUPPORT_CATEGORIES } = require('./categories');
const auth = require('./auth');
const { requirePermission } = require('./rbac');
const participants = require('./participants');
const providers = require('./providers');
const plans = require('./plans');
const bookings = require('./bookings');
const claims = require('./claims');
const payments = require('./payments');
const { forecastPlan } = require('./forecasting');
const documents = require('./documents');
const { listAudit } = require('./audit');
const notifications = require('./notifications');

function createApp(store, config = loadConfig()) {
  function actorFrom(headers) {
    const header = headers.authorization || headers.Authorization;
    if (!header || !header.startsWith('Bearer ')) throw unauthorized();
    return auth.verifyToken(header.slice('Bearer '.length), config.authSecret);
  }

  function route(method, segments, query, body, headers) {
    const [resource, id, action] = segments;

    if (method === 'GET' && resource === 'health') {
      return { status: 200, body: { ok: true, service: 'ndis-plan-management-platform', demo: true, syntheticDataOnly: true } };
    }
    if (method === 'GET' && resource === 'categories') {
      return { status: 200, body: { data: SUPPORT_CATEGORIES, note: 'Synthetic demo categories — not real NDIS categories or prices.' } };
    }
    if (method === 'POST' && resource === 'auth' && id === 'register') {
      return { status: 201, body: { data: auth.registerUser(store, body) } };
    }
    if (method === 'POST' && resource === 'auth' && id === 'login') {
      return { status: 200, body: { data: auth.login(store, body, config.authSecret, config.tokenTtlSeconds) } };
    }

    const actor = actorFrom(headers);

    if (resource === 'participants') {
      if (method === 'POST' && !id) {
        requirePermission(actor, 'participant:write');
        return { status: 201, body: { data: participants.createParticipant(store, actor, body) } };
      }
      if (method === 'GET' && !id) {
        requirePermission(actor, 'participant:read');
        return { status: 200, body: { data: participants.listParticipants(store, query) } };
      }
      if (method === 'GET' && id && !action) {
        requirePermission(actor, 'participant:read');
        return { status: 200, body: { data: participants.getParticipant(store, id) } };
      }
      if (method === 'PATCH' && id && action === 'status') {
        requirePermission(actor, 'participant:write');
        return { status: 200, body: { data: participants.updateParticipantStatus(store, actor, id, body.status) } };
      }
      if (method === 'GET' && id && action === 'documents') {
        requirePermission(actor, 'participant:read');
        return { status: 200, body: { data: documents.documentChecklist(store, id) } };
      }
    }

    if (resource === 'providers') {
      if (method === 'POST' && !id) {
        requirePermission(actor, 'provider:write');
        return { status: 201, body: { data: providers.createProvider(store, actor, body) } };
      }
      if (method === 'GET' && !id) {
        return { status: 200, body: { data: providers.listProviders(store, query) } };
      }
      if (method === 'PATCH' && id && action === 'status') {
        requirePermission(actor, 'provider:write');
        return { status: 200, body: { data: providers.setProviderStatus(store, actor, id, body.status) } };
      }
    }

    if (resource === 'plans') {
      if (method === 'POST' && !id) {
        requirePermission(actor, 'plan:write');
        return { status: 201, body: { data: plans.createPlan(store, actor, body) } };
      }
      if (method === 'GET' && !id) {
        requirePermission(actor, 'plan:read');
        return { status: 200, body: { data: plans.listPlans(store, query) } };
      }
      if (method === 'GET' && id && action === 'budget') {
        requirePermission(actor, 'budget:read');
        return { status: 200, body: { data: plans.budgetSummary(store, id) } };
      }
      if (method === 'GET' && id && action === 'forecast') {
        requirePermission(actor, 'forecast:read');
        return { status: 200, body: { data: forecastPlan(store, id, query.asOfDate) } };
      }
      if (method === 'POST' && id && action === 'budgets') {
        requirePermission(actor, 'plan:write');
        return { status: 200, body: { data: plans.addBudgetLine(store, actor, id, body) } };
      }
    }

    if (resource === 'bookings') {
      if (method === 'POST' && !id) {
        requirePermission(actor, 'booking:write');
        return { status: 201, body: { data: bookings.createBooking(store, actor, body) } };
      }
      if (method === 'GET' && !id) {
        requirePermission(actor, 'booking:read');
        return { status: 200, body: { data: bookings.listBookings(store, query) } };
      }
      if (method === 'PATCH' && id && action === 'status') {
        requirePermission(actor, 'booking:write');
        return { status: 200, body: { data: bookings.setBookingStatus(store, actor, id, body.status) } };
      }
    }

    if (resource === 'claims') {
      if (method === 'POST' && !id) {
        requirePermission(actor, 'claim:submit');
        const claim = claims.submitClaim(store, actor, body);
        return { status: claim.status === 'rejected' ? 422 : 201, body: { data: claim } };
      }
      if (method === 'GET' && !id) {
        requirePermission(actor, 'claim:read');
        return { status: 200, body: { data: claims.listClaims(store, query) } };
      }
      if (method === 'POST' && id && action === 'approve') {
        requirePermission(actor, 'claim:approve');
        return { status: 200, body: { data: claims.approveClaim(store, actor, id) } };
      }
      if (method === 'POST' && id && action === 'reject') {
        requirePermission(actor, 'claim:approve');
        return { status: 200, body: { data: claims.rejectClaim(store, actor, id, body.reason) } };
      }
      if (method === 'POST' && id && action === 'pay') {
        requirePermission(actor, 'payment:write');
        const result = payments.payClaim(store, actor, id, body);
        return { status: result.duplicate ? 200 : 201, body: { data: result } };
      }
    }

    if (resource === 'ledger' && method === 'GET' && !id) {
      requirePermission(actor, 'payment:read');
      return { status: 200, body: { data: payments.listLedger(store, query), reconciliation: payments.reconcile(store) } };
    }

    if (resource === 'documents') {
      if (method === 'POST' && !id) {
        requirePermission(actor, 'document:upload');
        return { status: 201, body: { data: documents.addDocument(store, actor, body) } };
      }
      if (method === 'PATCH' && id && action === 'status') {
        requirePermission(actor, 'document:verify');
        return { status: 200, body: { data: documents.setDocumentStatus(store, actor, id, body.status) } };
      }
    }

    if (resource === 'notifications') {
      if (method === 'GET' && !id) {
        requirePermission(actor, 'notification:read');
        return { status: 200, body: { data: notifications.listNotifications(store, query.recipientId || actor.id, { unreadOnly: query.unreadOnly === 'true' }) } };
      }
      if (method === 'POST' && id && action === 'read') {
        requirePermission(actor, 'notification:read');
        return { status: 200, body: { data: notifications.markRead(store, id) } };
      }
    }

    if (resource === 'audit' && method === 'GET') {
      requirePermission(actor, 'audit:read');
      return { status: 200, body: { data: listAudit(store, query) } };
    }

    throw notFound('route');
  }

  function handle(method, rawPath, body = {}, headers = {}) {
    try {
      const url = new URL(rawPath, 'http://localhost');
      const segments = url.pathname.split('/').filter(Boolean).map(decodeURIComponent);
      const query = Object.fromEntries(url.searchParams.entries());
      return route(method.toUpperCase(), segments, query, body || {}, headers);
    } catch (error) {
      if (error instanceof AppError) {
        return { status: error.status, body: { error: { code: error.code, message: error.message } } };
      }
      return { status: 500, body: { error: { code: 'INTERNAL', message: 'Internal server error' } } };
    }
  }

  return { handle };
}

module.exports = { createApp };
