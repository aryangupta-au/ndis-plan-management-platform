# Domain rules (demo)

> All categories, rates, people and businesses in this project are
> **synthetic and fictional**. These rules model the *shape* of plan
> management for a portfolio demo; they are not real NDIS categories,
> price limits, GST rules or claiming requirements, and must not be used
> for real claims.

## Actors and permissions

| Role | Can |
| --- | --- |
| `participant` | Read own plan/budget/bookings, upload documents, read notifications |
| `provider` | Manage bookings, submit and read claims, read notifications |
| `plan-manager` | Onboard participants/providers, manage plans, approve claims, pay, verify documents, read forecasts and audit log |
| `admin` | Everything |

## Claim validation (in order)

1. Service date inside the plan period.
2. Plan has a budget line for the claimed synthetic category.
3. Provider is active and offers that category.
4. `units × rateCentsPerUnit` equals `amountCents` exactly.
5. Enough budget remains: allocated − (approved + paid claims) ≥ amount.
6. Not a duplicate: same provider invoice number, or same provider +
   participant + date + category + amount as a live claim.

Failures produce a stored `rejected` claim with reasons (HTTP 422).
Approval re-checks the budget, because other claims may have been
approved since submission.

## Payments

- Only `approved` claims can be paid.
- Payment writes one append-only ledger entry and flips the claim to
  `paid`. An idempotency key makes retries return the original entry;
  paying a paid claim under a new key is a conflict.
- `GET /ledger` includes reconciliation: ledger total vs paid-claims
  total must balance.

## GST handling (demo simplification)

Each synthetic category has a `gstApplies` flag. When set, the GST
component of a GST-inclusive amount is `amount / 11`, rounded to whole
cents, and claims store ex-GST + GST splits that sum to the amount.
Real GST treatment depends on the actual support and current rules and
is out of scope here.

## Forecasting

Linear burn rate: `spent / elapsed plan days`, projected to plan end.
Risk flags: `on-track`, `watch` (projected remaining under 10% of
allocation), `overspend-risk` (projection exceeds allocation),
`exhausted` (nothing remaining). It is an early-warning estimate, not a
guarantee.

## Bookings and documents

- A provider cannot hold two `scheduled` bookings at the same date/time.
- Completed bookings cannot change status.
- Document checklist tracks five metadata-only document types per
  participant with a verified-completeness percentage. No files are
  stored, and no real identity documents belong in this demo.
