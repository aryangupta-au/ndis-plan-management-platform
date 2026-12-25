-- Synthetic seed data — every person, business, category and rate is
-- fictional and invented for this portfolio demo. Not real NDIS data,
-- prices or claims. Safe to load into a throwaway demo database only.

INSERT INTO support_categories (code, name, unit, gst_applies, indicative_rate_cents) VALUES
  ('SYN-DAILY',     'Synthetic Daily Living Support', 'hour',    FALSE, 6500),
  ('SYN-COMMUNITY', 'Synthetic Community Access',     'hour',    FALSE, 5800),
  ('SYN-THERAPY',   'Synthetic Therapy Session',      'session', FALSE, 18000),
  ('SYN-TRANSPORT', 'Synthetic Transport',            'trip',    TRUE,  4500),
  ('SYN-EQUIPMENT', 'Synthetic Equipment Item',       'item',    TRUE,  25000),
  ('SYN-HOME',      'Synthetic Home Support',         'hour',    TRUE,  5200)
ON CONFLICT (code) DO NOTHING;

INSERT INTO participants (id, synthetic_ref, full_name, email, suburb, state) VALUES
  ('par_0001', 'SYN-P-0001', 'Mia Example (fictional)',  'mia.example@example.invalid',  'Fitzroy',    'VIC'),
  ('par_0002', 'SYN-P-0002', 'Liam Sample (fictional)',  'liam.sample@example.invalid',  'Parramatta', 'NSW')
ON CONFLICT (id) DO NOTHING;

INSERT INTO providers (id, synthetic_ref, business_name, email, status) VALUES
  ('pro_0001', 'SYN-PR-0001', 'Harbour Care Collective (fictional)',   'hello@harbour-care.example.invalid',        'active'),
  ('pro_0002', 'SYN-PR-0002', 'Northside Therapy Studio (fictional)',  'bookings@northside-therapy.example.invalid', 'active')
ON CONFLICT (id) DO NOTHING;

INSERT INTO provider_categories (provider_id, category_code) VALUES
  ('pro_0001', 'SYN-DAILY'), ('pro_0001', 'SYN-COMMUNITY'), ('pro_0001', 'SYN-HOME'),
  ('pro_0002', 'SYN-THERAPY'), ('pro_0002', 'SYN-TRANSPORT')
ON CONFLICT DO NOTHING;

INSERT INTO plans (id, participant_id, start_date, end_date) VALUES
  ('pln_0001', 'par_0001', '2026-01-01', '2026-12-31'),
  ('pln_0002', 'par_0002', '2026-02-01', '2027-01-31')
ON CONFLICT (id) DO NOTHING;

INSERT INTO plan_budgets (plan_id, category_code, allocated_cents) VALUES
  ('pln_0001', 'SYN-DAILY',     2400000),
  ('pln_0001', 'SYN-THERAPY',    900000),
  ('pln_0001', 'SYN-TRANSPORT',  300000),
  ('pln_0002', 'SYN-COMMUNITY', 1500000),
  ('pln_0002', 'SYN-HOME',       800000)
ON CONFLICT DO NOTHING;
