-- Only ordinary and partitioned tables qualify. Never query a missing relation.
WITH required(name) AS (
  VALUES ('users'), ('transactions'), ('rebalances'), ('apy_snapshots'), ('audit_logs')
)
SELECT 'SELECT json_build_object(' ||
  string_agg(format('%L, %s', name,
    CASE WHEN c.oid IS NULL THEN 'NULL'
         ELSE format('(SELECT count(*) FROM public.%I)', name) END), ', ' ORDER BY name)
  || ')'
FROM required
LEFT JOIN pg_class c ON c.relname = name
  AND c.relnamespace = 'public'::regnamespace AND c.relkind IN ('r', 'p')
\gexec
