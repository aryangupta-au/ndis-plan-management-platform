# NDIS Plan Management Platform

![NDIS Plan Management Platform](assets/banner.svg)

A full-stack portfolio project modelling the core workflows of disability
plan management in Australia: participant onboarding, plan budgets by
support category, provider management, service bookings, invoice/claim
validation, an append-only payments ledger, budget burn-rate forecasting,
document checklists, notifications, role-based access control and an
audit log.

> **Synthetic data only — not for real claims.** Every participant,
> provider, support category, rate and amount in this project is
> fictional and invented for demonstration. The categories (for example
> `SYN-DAILY`) and rates are **not** real NDIS support categories, price
> limits, GST rules or claiming requirements. Nothing here connects to
> any government system, and no real money moves. Never enter real
> participant or provider data into this demo.

![Dashboard mockup with fictional data](assets/dashboard-mockup.svg)

## Features

- **Participants** — onboarding with synthetic references (deliberately
  not real NDIS number formats), status lifecycle, search/filter.
- **Plans & budgets** — plan periods with a budget line per synthetic
  category; spent/remaining derived from approved + paid claims so
  figures always reconcile.
- **Providers** — category offerings, verification lifecycle
  (`pending-verification` → `active` → `suspended`).
- **Service bookings** — scheduling with double-booking protection,
  cost estimation, completion/cancellation/no-show states.
- **Invoices & claim validation** — every claim is checked before review:
  service date inside the plan period, budget exists for the category,
  provider active and offering the category, `units × rate = amount`,
  sufficient remaining budget, and duplicate detection (same invoice
  number, or same provider/participant/date/category/amount). Failures
  are stored as rejected claims with human-readable reasons.
- **Payments ledger** — append-only, idempotency-key protected (retries
  never double-pay), with reconciliation totals against paid claims.
- **Budget forecasting** — linear burn rate per category with projected
  plan-end position, days-until-exhausted and risk flags
  (`on-track` / `watch` / `overspend-risk` / `exhausted`), labelled as an
  early-warning estimate, not a guarantee.
- **Document checklist** — five metadata-only document types per
  participant with verified-completeness percentage.
- **Auth & RBAC** — scrypt password hashing, HMAC-signed expiring bearer
  tokens, and four roles (`participant`, `provider`, `plan-manager`,
  `admin`) with per-route permission checks.
- **Audit log & notifications** — append-only audit trail of
  state-changing actions; in-app notifications for bookings, claim
  outcomes and payments.
- **Money done properly** — integer AUD cents everywhere (API, domain,
  PostgreSQL `BIGINT` columns); dollars only at display edges. GST is
  modelled with an explicit per-category `gstApplies` flag and
  ex-GST/GST splits that sum to the claim amount (a demo simplification,
  not real GST rules).

## Architecture

![Architecture diagram](assets/architecture.svg)

| Layer | Technology | Location |
| --- | --- | --- |
| Frontend | React 18 + TypeScript (Vite) | `frontend/src/` |
| API | Node.js standard library only — no runtime dependencies | `src/` |
| Database design | PostgreSQL schema, migrations, indexes, synthetic seed | `db/` |
| API contract | OpenAPI 3.0 | `openapi.yaml` |
| Containers | Docker + docker-compose (API + PostgreSQL) | `Dockerfile`, `docker-compose.yml` |
| CI | GitHub Actions: tests (Node 18/20/22), frontend typecheck, schema load | `.github/workflows/ci.yml` |
| Tests | `node:test` + `node:assert` | `tests/` |

The router (`src/app.js`) is transport-thin — `handle(method, path, body,
headers)` returns `{ status, body }` — so the full API is tested without
opening sockets; `src/server.js` adapts `node:http` to it. Domain rules
live in focused modules (`claims.js`, `payments.js`, `forecasting.js`,
…) behind a small store interface, with the PostgreSQL schema mirroring
the same entities for a real persistence layer. More detail in
[`docs/architecture.md`](docs/architecture.md),
[`docs/domain-rules.md`](docs/domain-rules.md),
[`docs/api.md`](docs/api.md) and [`docs/security.md`](docs/security.md).

## Tech stack

- **Backend:** Node.js (≥18), CommonJS, standard library only
  (`node:http`, `node:crypto`, `node:test`)
- **Frontend:** TypeScript, React, Vite, accessible components
  (progress bars with ARIA values, labelled forms, status regions)
- **Database:** PostgreSQL 16 schema with constraints, partial indexes
  for duplicate-claim and double-booking checks, append-only ledger
- **DevOps:** Docker, docker-compose with health checks, GitHub Actions

## Setup

### API only (no dependencies to install)

```bash
npm start        # seeds synthetic demo data, listens on http://localhost:3000
curl http://localhost:3000/health
curl http://localhost:3000/categories
```

### With Docker (API + PostgreSQL)

```bash
docker compose up --build
```

PostgreSQL initialises from `db/schema.sql` and the synthetic
`db/seed.sql`. Compose credentials are throwaway local-demo values.

### Frontend

```bash
cd frontend
npm install
npm run dev      # Vite dev server; paste a demo token from POST /auth/login
```

### Configuration

Copy `.env.example` to `.env` for local runs (`PORT`, `AUTH_SECRET`,
`DATABASE_URL`). Never commit a real `.env`; the default auth secret is
for local portfolio use only.

## API overview

Full contract in [`openapi.yaml`](openapi.yaml); worked examples in
[`docs/api.md`](docs/api.md).

| Area | Endpoints |
| --- | --- |
| Auth | `POST /auth/register`, `POST /auth/login` |
| Participants | `POST/GET /participants`, `GET /participants/:id`, `PATCH /participants/:id/status`, `GET /participants/:id/documents` |
| Providers | `POST/GET /providers`, `PATCH /providers/:id/status` |
| Plans | `POST/GET /plans`, `GET /plans/:id/budget`, `GET /plans/:id/forecast?asOfDate=`, `POST /plans/:id/budgets` |
| Bookings | `POST/GET /bookings`, `PATCH /bookings/:id/status` |
| Claims | `POST/GET /claims` (422 = stored rejection with reasons), `POST /claims/:id/approve`, `POST /claims/:id/reject`, `POST /claims/:id/pay` |
| Ledger | `GET /ledger` (with reconciliation) |
| Documents | `POST /documents`, `PATCH /documents/:id/status` |
| Notifications | `GET /notifications`, `POST /notifications/:id/read` |
| Audit | `GET /audit` |
| Public | `GET /health`, `GET /categories` |

Errors use a consistent envelope:
`{ "error": { "code": "FORBIDDEN", "message": "..." } }`.

## Testing

```bash
npm test         # node --test — 57 tests, no dependencies
npm run check    # module load smoke check
```

The suite covers money arithmetic and GST splits, auth (hashing, token
tampering/expiry, no account enumeration), RBAC, participant/provider
lifecycles, plan overlap and derived budgets, booking conflicts, every
claim-validation rule (plan dates, budget, duplicates, arithmetic,
approval-time budget re-check), ledger idempotency and reconciliation,
forecast risk flags, document checklists, notifications, audit ordering,
and a full API journey from registration to a reconciled ledger.

## Project structure

```text
src/            API: router, server, domain services, auth, RBAC, money
frontend/src/   React + TypeScript UI and typed API client
db/             PostgreSQL schema, migrations, synthetic seed
docs/           Architecture, domain rules, API guide, security notes
assets/         Original SVG banner, architecture diagram, dashboard mockup
tests/          node:test suite (57 tests)
openapi.yaml    OpenAPI 3.0 contract
Dockerfile / docker-compose.yml / .github/workflows/ci.yml
```

## Honest limits

- The API serves from an **in-memory store** with synthetic seed data;
  the PostgreSQL schema is provided and CI-verified, but the API does
  not yet query it. Data resets on restart.
- Registration lets demo users self-select a role; a real system needs
  governed provisioning, an identity provider, MFA and token revocation.
- No file storage (document metadata only), no email/SMS delivery, no
  rate limiting or TLS — see [`docs/security.md`](docs/security.md).
- Forecasting is a simple linear model: an early-warning signal, not a
  prediction.
- This is a portfolio demo of software engineering patterns. It is not
  affiliated with the NDIA, contains no real NDIS data or rules, and
  must not be used for real claims or real participant information.

## What I learned

- Modelling money as integer cents end-to-end (API, domain, SQL) removes
  a whole class of rounding bugs, and deriving budget positions from
  claim history instead of mutable counters keeps every figure
  reconcilable.
- Claim validation is where the domain complexity lives: ordering the
  checks, storing rejections with reasons, and re-checking budget at
  approval time (not just submission) were the decisions that made the
  workflow feel like a real plan-management system.
- Idempotency keys and append-only ledgers are small mechanisms with
  outsized value — payment retries become safe by construction.
- Building auth from the standard library (scrypt, timing-safe compares,
  HMAC tokens) clarified what frameworks and identity providers actually
  do for you, and where their absence must be documented honestly.
- Designing the PostgreSQL schema alongside the in-memory store —
  constraints, partial unique indexes for duplicates, cent columns —
  kept the demo honest about what production persistence requires.

## Author

Aryan Gupta — portfolio project. Australian English throughout.
Licensed under the [MIT License](LICENSE).
