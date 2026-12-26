\echo Seeding legacy fixture :fixture
INSERT INTO public.users (id, stellar_address, strategy_preference)
VALUES ('33333333-3333-4333-8333-333333333333', 'GSYNTHETIC', :'preference');

INSERT INTO public.legacy_positions (user_id, total_assets)
VALUES ('33333333-3333-4333-8333-333333333333', :'assets');

INSERT INTO public.audit_logs (id, table_name, action, record_id, details)
VALUES ('44444444-4444-4444-8444-444444444444', 'legacy_positions', 'DELETE', NULL, NULL);
