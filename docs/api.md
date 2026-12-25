# API guide

Full contract: [`openapi.yaml`](../openapi.yaml). Base URL for local runs:
`http://localhost:3000`. All money fields are integer AUD cents.

## Quick start

```bash
npm start          # seeds synthetic demo data, listens on :3000
curl http://localhost:3000/health
curl http://localhost:3000/categories
```

## Auth flow

```bash
# Register a plan manager (demo only — roles are self-selected here;
# a real system would provision accounts through an identity provider)
curl -X POST http://localhost:3000/auth/register \
  -H 'content-type: application/json' \
  -d '{"email":"manager@example.invalid","password":"demo-password-1","role":"plan-manager","displayName":"Demo Manager"}'

curl -X POST http://localhost:3000/auth/login \
  -H 'content-type: application/json' \
  -d '{"email":"manager@example.invalid","password":"demo-password-1"}'
# -> { "data": { "token": "...", "user": { ... } } }
```

Send the token as `Authorization: Bearer <token>` on every other route.

## Example journey

1. `POST /participants` — create a fictional participant.
2. `POST /providers`, then `PATCH /providers/:id/status` → `active`.
3. `POST /plans` — plan dates plus category budgets in cents.
4. `POST /bookings` — schedule a service (double-booking → 409).
5. `POST /claims` as a provider — 201 if accepted for review, 422 with
   `rejectionReasons` if validation fails.
6. `POST /claims/:id/approve` as a plan manager (budget re-checked).
7. `POST /claims/:id/pay` with an `idempotencyKey` — writes the ledger
   entry; repeating the same key returns the original entry.
8. `GET /plans/:id/budget` and `GET /plans/:id/forecast?asOfDate=YYYY-MM-DD`.
9. `GET /ledger` for reconciliation, `GET /audit` for the audit trail.

## Errors

Errors use a consistent envelope:

```json
{ "error": { "code": "FORBIDDEN", "message": "Role provider cannot perform claim:approve" } }
```

| Status | Meaning |
| --- | --- |
| 400 | Structurally invalid input |
| 401 | Missing/invalid/expired token, or bad login |
| 403 | Authenticated but role lacks the permission |
| 404 | Resource or route not found |
| 409 | Conflict (duplicate email, overlapping plan, double-booking, already paid) |
| 422 | Claim stored as rejected with validation reasons |
