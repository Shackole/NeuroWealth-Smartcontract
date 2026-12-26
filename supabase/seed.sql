-- Safe, non-production fixtures for the staging Supabase project.
-- The weekly reset script truncates tables before applying this file.

INSERT INTO users (id, stellar_address, strategy_preference, created_at, updated_at)
VALUES (
  '00000000-0000-0000-0000-000000000001',
  'GAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAWHF',
  'balanced',
  TIMESTAMPTZ '2026-01-01 00:00:00+00',
  TIMESTAMPTZ '2026-01-01 00:00:00+00'
)
ON CONFLICT (id) DO UPDATE
SET stellar_address = EXCLUDED.stellar_address,
    strategy_preference = EXCLUDED.strategy_preference,
    created_at = EXCLUDED.created_at,
    updated_at = EXCLUDED.updated_at;

INSERT INTO yield_snapshots (id, user_id, total_assets, timestamp)
VALUES (
  '00000000-0000-0000-0000-000000000002',
  '00000000-0000-0000-0000-000000000001',
  1000,
  TIMESTAMPTZ '2026-01-01 00:00:00+00'
);

INSERT INTO earnings_history (id, user_id, daily_earnings, date)
VALUES (
  '00000000-0000-0000-0000-000000000003',
  '00000000-0000-0000-0000-000000000001',
  0,
  DATE '2026-01-01'
)
ON CONFLICT (user_id, date) DO UPDATE
SET id = EXCLUDED.id,
    daily_earnings = EXCLUDED.daily_earnings;