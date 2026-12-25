-- 002_indexes.sql — indexes for the hot query paths:
-- budget commitment lookups, duplicate-claim checks, ledger reporting,
-- audit filtering and unread-notification counts.

CREATE INDEX idx_claims_plan_category_status
  ON claims (plan_id, category_code, status);

CREATE INDEX idx_claims_duplicate_check
  ON claims (provider_id, participant_id, service_date, category_code, amount_cents)
  WHERE status <> 'rejected';

CREATE UNIQUE INDEX idx_claims_provider_invoice_live
  ON claims (provider_id, invoice_number)
  WHERE status <> 'rejected';

CREATE INDEX idx_bookings_provider_slot
  ON bookings (provider_id, service_date, start_time)
  WHERE status = 'scheduled';

CREATE INDEX idx_plans_participant_status ON plans (participant_id, status);
CREATE INDEX idx_ledger_provider ON ledger_entries (provider_id, paid_at);
CREATE INDEX idx_ledger_plan ON ledger_entries (plan_id, category_code);
CREATE INDEX idx_documents_participant ON documents (participant_id, type);
CREATE INDEX idx_notifications_recipient_unread
  ON notifications (recipient_id) WHERE read = FALSE;
CREATE INDEX idx_audit_entity ON audit_log (entity_type, entity_id, at);
CREATE INDEX idx_audit_actor ON audit_log (actor_id, at);
