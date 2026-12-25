# Architecture

![Architecture](../assets/architecture.svg)

## Layers

| Layer | Location | Responsibility |
| --- | --- | --- |
| Frontend | `frontend/src/` | React + TypeScript UI: dashboard, budget chart, participant list, claim form, typed API client |
| HTTP routing | `src/app.js`, `src/server.js` | Transport-thin router (`handle(method, path, body, headers)`) plus a `node:http` adapter |
| Domain services | `src/*.js` | Business rules: participants, providers, plans/budgets, bookings, claims, payments, forecasting, documents |
| Cross-cutting | `src/auth.js`, `src/rbac.js`, `src/audit.js`, `src/notifications.js`, `src/money.js`, `src/validation.js` | Auth, permissions, audit trail, notifications, integer-cent money, input validation |
| Data | `src/store.js`, `db/` | In-memory store for the demo/tests; PostgreSQL schema, migrations and synthetic seed mirroring the same entities |

## Design decisions

- **Standard library only for the API.** No runtime dependencies means the
  demo runs anywhere Node 18+ runs, and the interesting logic (auth,
  routing, validation) is visible rather than hidden behind a framework.
- **Money is integer AUD cents everywhere.** Dollars exist only at display
  edges (`formatAud` / `parseAudToCents`). This avoids float drift and
  matches the `BIGINT` cent columns in PostgreSQL.
- **Budgets are derived, not counters.** Spent/remaining per category is
  computed from approved + paid claims, so figures always reconcile with
  claim history and the payments ledger.
- **Rejected claims are kept.** A claim that fails validation is stored
  with human-readable reasons, mirroring an audit trail of declined
  invoices instead of silently dropping them.
- **Append-only ledger and audit log.** Payments and audit entries are
  never mutated; idempotency keys make payment retries safe.
- **Router is testable without sockets.** Tests drive `app.handle`
  directly; the HTTP server is a thin adapter over the same function.

## What a production version would add

Managed identity provider with refresh-token rotation, a real database
repository behind the service layer, file storage for documents with
virus scanning, email/SMS notification delivery, rate limiting, and
integration with official claiming channels — plus privacy, security and
accessibility reviews appropriate for disability-sector data. This demo
deliberately contains none of that and holds no real data.
