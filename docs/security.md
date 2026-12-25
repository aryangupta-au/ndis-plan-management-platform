# Security notes

This is a portfolio demo with synthetic data only. The notes below
describe what is implemented and, just as importantly, what is not.

## Implemented

- **Password hashing:** scrypt with a per-user random salt; verification
  uses `crypto.timingSafeEqual`.
- **Tokens:** HMAC-SHA256 signed, expiring bearer tokens; signature
  comparison is timing-safe. Login errors do not reveal whether an
  email exists.
- **RBAC:** every route checks a named permission against the caller's
  role (`src/rbac.js`); participants/providers cannot approve or pay
  claims.
- **Audit log:** state-changing actions record actor, action and entity
  in an append-only log.
- **Input validation:** typed validators for strings, emails, ISO dates,
  enums and integer cents; unknown synthetic categories are rejected.
- **No secrets in the repo:** configuration comes from environment
  variables; `.env.example` contains placeholders only, and the Docker
  Compose credentials are throwaway local-demo values.
- **Container:** the API image runs as the unprivileged `node` user.

## Deliberately not implemented (production gaps)

- Self-selected roles at registration (demo convenience) — a real
  system needs governed account provisioning and identity verification.
- No refresh tokens, token revocation, MFA or password reset.
- No rate limiting, CORS policy, TLS termination or security headers —
  those belong at a reverse proxy / platform layer.
- In-memory store: data resets on restart and does not scale beyond one
  process. The PostgreSQL schema is provided for the real persistence
  layer, but the API does not yet query it.
- Document metadata only: no file upload, storage, scanning or access
  control for real documents.
- No privacy impact assessment, data-retention policy or accessibility
  audit — all essential before handling real participant data.

Never put real participant, provider or payment data into this demo.
