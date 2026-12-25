-- PostgreSQL schema for the plan management demo.
-- Mirrors the in-memory store in src/store.js. All money columns are
-- integer AUD cents (BIGINT) — never floating point.
-- Synthetic demo only: categories/rates are invented, not real NDIS data.

CREATE EXTENSION IF NOT EXISTS pgcrypto;
CREATE EXTENSION IF NOT EXISTS citext;

CREATE TABLE users (
  id            TEXT PRIMARY KEY,
  email         CITEXT NOT NULL UNIQUE,
  display_name  TEXT NOT NULL,
  role          TEXT NOT NULL CHECK (role IN ('participant','provider','plan-manager','admin')),
  password_salt TEXT NOT NULL,
  password_hash TEXT NOT NULL,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE participants (
  id            TEXT PRIMARY KEY,
  synthetic_ref TEXT NOT NULL UNIQUE,
  full_name     TEXT NOT NULL,
  email         CITEXT UNIQUE,
  phone         TEXT,
  suburb        TEXT,
  state         TEXT CHECK (state IN ('NSW','VIC','QLD','SA','WA','TAS','ACT','NT')),
  status        TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active','on-hold','exited')),
  notes         TEXT,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE providers (
  id            TEXT PRIMARY KEY,
  synthetic_ref TEXT NOT NULL UNIQUE,
  business_name TEXT NOT NULL,
  contact_name  TEXT,
  email         CITEXT,
  phone         TEXT,
  status        TEXT NOT NULL DEFAULT 'pending-verification'
                CHECK (status IN ('pending-verification','active','suspended')),
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE support_categories (
  code             TEXT PRIMARY KEY,
  name             TEXT NOT NULL,
  unit             TEXT NOT NULL,
  gst_applies      BOOLEAN NOT NULL DEFAULT FALSE,
  indicative_rate_cents BIGINT NOT NULL CHECK (indicative_rate_cents >= 0)
);

CREATE TABLE provider_categories (
  provider_id   TEXT NOT NULL REFERENCES providers(id) ON DELETE CASCADE,
  category_code TEXT NOT NULL REFERENCES support_categories(code),
  PRIMARY KEY (provider_id, category_code)
);

CREATE TABLE plans (
  id             TEXT PRIMARY KEY,
  participant_id TEXT NOT NULL REFERENCES participants(id),
  start_date     DATE NOT NULL,
  end_date       DATE NOT NULL CHECK (end_date > start_date),
  status         TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active','closed')),
  created_at     TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at     TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE plan_budgets (
  plan_id         TEXT NOT NULL REFERENCES plans(id) ON DELETE CASCADE,
  category_code   TEXT NOT NULL REFERENCES support_categories(code),
  allocated_cents BIGINT NOT NULL CHECK (allocated_cents >= 0),
  PRIMARY KEY (plan_id, category_code)
);

CREATE TABLE bookings (
  id                  TEXT PRIMARY KEY,
  participant_id      TEXT NOT NULL REFERENCES participants(id),
  provider_id         TEXT NOT NULL REFERENCES providers(id),
  category_code       TEXT NOT NULL REFERENCES support_categories(code),
  service_date        DATE NOT NULL,
  start_time          TIME NOT NULL,
  units               NUMERIC(8,2) NOT NULL CHECK (units > 0),
  rate_cents_per_unit BIGINT NOT NULL CHECK (rate_cents_per_unit > 0),
  estimated_cents     BIGINT NOT NULL CHECK (estimated_cents > 0),
  status              TEXT NOT NULL DEFAULT 'scheduled'
                      CHECK (status IN ('scheduled','completed','cancelled','no-show')),
  notes               TEXT,
  created_at          TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at          TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE claims (
  id                  TEXT PRIMARY KEY,
  participant_id      TEXT NOT NULL REFERENCES participants(id),
  provider_id         TEXT NOT NULL REFERENCES providers(id),
  plan_id             TEXT NOT NULL REFERENCES plans(id),
  booking_id          TEXT REFERENCES bookings(id),
  category_code       TEXT NOT NULL REFERENCES support_categories(code),
  service_date        DATE NOT NULL,
  invoice_number      TEXT NOT NULL,
  units               NUMERIC(8,2) NOT NULL CHECK (units > 0),
  rate_cents_per_unit BIGINT NOT NULL CHECK (rate_cents_per_unit > 0),
  amount_cents        BIGINT NOT NULL CHECK (amount_cents > 0),
  ex_gst_cents        BIGINT NOT NULL CHECK (ex_gst_cents >= 0),
  gst_cents           BIGINT NOT NULL CHECK (gst_cents >= 0),
  status              TEXT NOT NULL DEFAULT 'pending-review'
                      CHECK (status IN ('pending-review','approved','rejected','paid')),
  rejection_reasons   TEXT[] NOT NULL DEFAULT '{}',
  submitted_by        TEXT NOT NULL,
  reviewed_by         TEXT,
  created_at          TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at          TIMESTAMPTZ NOT NULL DEFAULT now(),
  CHECK (ex_gst_cents + gst_cents = amount_cents)
);

-- Append-only payments ledger; idempotency key prevents double payment.
CREATE TABLE ledger_entries (
  id              TEXT PRIMARY KEY,
  claim_id        TEXT NOT NULL UNIQUE REFERENCES claims(id),
  participant_id  TEXT NOT NULL REFERENCES participants(id),
  provider_id     TEXT NOT NULL REFERENCES providers(id),
  plan_id         TEXT NOT NULL REFERENCES plans(id),
  category_code   TEXT NOT NULL REFERENCES support_categories(code),
  amount_cents    BIGINT NOT NULL CHECK (amount_cents > 0),
  gst_cents       BIGINT NOT NULL CHECK (gst_cents >= 0),
  method          TEXT NOT NULL DEFAULT 'bank-transfer',
  idempotency_key TEXT NOT NULL UNIQUE,
  paid_by         TEXT NOT NULL,
  paid_at         TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE documents (
  id             TEXT PRIMARY KEY,
  participant_id TEXT NOT NULL REFERENCES participants(id),
  type           TEXT NOT NULL CHECK (type IN
                   ('service-agreement','plan-copy','consent-form','bank-details-form','identity-check')),
  file_name      TEXT NOT NULL,
  status         TEXT NOT NULL DEFAULT 'received'
                 CHECK (status IN ('pending','received','verified','rejected')),
  uploaded_by    TEXT NOT NULL,
  verified_by    TEXT,
  created_at     TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at     TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE notifications (
  id           TEXT PRIMARY KEY,
  recipient_id TEXT NOT NULL,
  type         TEXT NOT NULL,
  title        TEXT NOT NULL,
  body         TEXT NOT NULL,
  read         BOOLEAN NOT NULL DEFAULT FALSE,
  created_at   TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE audit_log (
  id          TEXT PRIMARY KEY,
  at          TIMESTAMPTZ NOT NULL DEFAULT now(),
  actor_id    TEXT NOT NULL,
  actor_role  TEXT NOT NULL,
  action      TEXT NOT NULL,
  entity_type TEXT NOT NULL,
  entity_id   TEXT NOT NULL,
  detail      TEXT
);
