\echo Checking 20260926000000 strategy backfill and retained data for :fixture
SELECT count(*) = 1 AS preserved
FROM public.users u
JOIN public.legacy_positions p ON p.user_id = u.id
WHERE u.id = '33333333-3333-4333-8333-333333333333'
  AND u.strategy = :'preference'::"Strategy"
  AND u.encrypted_secret IS NULL
  AND p.total_assets = :'assets'::numeric
  AND EXISTS (
    SELECT 1 FROM public.audit_logs
    WHERE id = '44444444-4444-4444-8444-444444444444'
      AND action = 'DELETE' AND record_id IS NULL AND details IS NULL
  )
\gset
\if :preserved
  \echo PASS :fixture expected strategy :preference assets :assets and NULL secret and audit fields
\else
  \echo FAIL migration 20260926000000 fixture :fixture expected strategy :preference assets :assets and NULL secret and audit fields
  DO $$ BEGIN RAISE EXCEPTION 'Legacy row mismatch'; END $$;
\endif
