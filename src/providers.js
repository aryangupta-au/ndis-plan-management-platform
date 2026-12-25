'use strict';

const { requireString, requireEmail, requireEnum, requireArray, optionalString } = require('./validation');
const { badRequest, notFound, conflict } = require('./errors');
const { nextId, nowIso } = require('./store');
const { isKnownCategory } = require('./categories');
const { recordAudit } = require('./audit');

/** Service providers (fictional businesses in the seed data). */
const PROVIDER_STATUSES = ['pending-verification', 'active', 'suspended'];

function createProvider(store, actor, input = {}) {
  const businessName = requireString(input.businessName, 'businessName');
  const categories = requireArray(input.categories, 'categories', { min: 1 });
  for (const code of categories) {
    if (!isKnownCategory(code)) throw badRequest(`unknown synthetic category: ${code}`);
  }
  const email = input.email ? requireEmail(input.email) : null;
  for (const p of store.providers.values()) {
    if (p.businessName.toLowerCase() === businessName.toLowerCase()) {
      throw conflict('a provider with this business name already exists');
    }
  }
  const provider = {
    id: nextId(store, 'pro'),
    syntheticRef: `SYN-PR-${String(store.providers.size + 1).padStart(4, '0')}`,
    businessName,
    contactName: optionalString(input.contactName, 'contactName'),
    email,
    phone: optionalString(input.phone, 'phone', { max: 30 }),
    categories: [...new Set(categories)],
    status: input.status ? requireEnum(input.status, 'status', PROVIDER_STATUSES) : 'pending-verification',
    createdAt: nowIso(),
    updatedAt: nowIso(),
  };
  store.providers.set(provider.id, provider);
  recordAudit(store, { actorId: actor.id, actorRole: actor.role, action: 'provider.create', entityType: 'provider', entityId: provider.id });
  return provider;
}

function getProvider(store, id) {
  const provider = store.providers.get(id);
  if (!provider) throw notFound('provider');
  return provider;
}

function listProviders(store, { status, category } = {}) {
  return [...store.providers.values()].filter(
    (p) =>
      (status === undefined || p.status === status) &&
      (category === undefined || p.categories.includes(category)),
  );
}

function setProviderStatus(store, actor, id, status) {
  const provider = getProvider(store, id);
  provider.status = requireEnum(status, 'status', PROVIDER_STATUSES);
  provider.updatedAt = nowIso();
  recordAudit(store, { actorId: actor.id, actorRole: actor.role, action: 'provider.status', entityType: 'provider', entityId: id, detail: status });
  return provider;
}

module.exports = { PROVIDER_STATUSES, createProvider, getProvider, listProviders, setProviderStatus };
