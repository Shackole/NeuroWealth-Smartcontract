#!/usr/bin/env bash
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
: "${STAGING_DATABASE_URL:?STAGING_DATABASE_URL is required}"
: "${STAGING_DATABASE_HOST:?STAGING_DATABASE_HOST is required}"
: "${STAGING_DATABASE_NAME:?STAGING_DATABASE_NAME is required}"

if ! python3 - "$STAGING_DATABASE_URL" "$STAGING_DATABASE_HOST" "$STAGING_DATABASE_NAME" <<'PY'
import sys
from urllib.parse import unquote, urlsplit

url, expected_host, expected_database = sys.argv[1:]
parsed = urlsplit(url)
host = (parsed.hostname or "").lower()
database = unquote(parsed.path.lstrip("/"))
if parsed.scheme not in ("postgres", "postgresql"):
    raise SystemExit("Reproducibility check requires a PostgreSQL URL")
if host not in ("localhost", "127.0.0.1", "::1"):
    raise SystemExit("Reproducibility check requires a loopback database host")
if expected_host.lower() != host or expected_database != "staging_reproducibility":
    raise SystemExit("Reproducibility check requires the dedicated ephemeral database identity")
if database != expected_database:
    raise SystemExit("Reproducibility check URL does not match the ephemeral database identity")
PY
then
  exit 1
fi

FIRST_SNAPSHOT="$(mktemp)"
SECOND_SNAPSHOT="$(mktemp)"
trap 'rm -f "$FIRST_SNAPSHOT" "$SECOND_SNAPSHOT"' EXIT

snapshot_seed() {
  "$SCRIPT_DIR/reset-staging-db.sh"
  psql "$STAGING_DATABASE_URL" -X -v ON_ERROR_STOP=1 -At <<'SQL'
SELECT jsonb_build_object(
  'counts', jsonb_build_object(
    'users', (SELECT count(*) FROM users),
    'deposits', (SELECT count(*) FROM deposits),
    'withdrawals', (SELECT count(*) FROM withdrawals),
    'rebalances', (SELECT count(*) FROM rebalances),
    'yield_snapshots', (SELECT count(*) FROM yield_snapshots),
    'earnings_history', (SELECT count(*) FROM earnings_history),
    'audit_logs', (SELECT count(*) FROM audit_logs)
  ),
  'fixtures', jsonb_build_object(
    'users', coalesce((
      SELECT jsonb_agg(jsonb_build_object(
        'id', id,
        'stellar_address', stellar_address,
        'strategy_preference', strategy_preference,
        'created_at', created_at,
        'updated_at', updated_at
      ) ORDER BY id) FROM users
    ), '[]'::jsonb),
    'yield_snapshots', coalesce((
      SELECT jsonb_agg(jsonb_build_object(
        'id', id,
        'user_id', user_id,
        'total_assets', total_assets,
        'timestamp', timestamp
      ) ORDER BY id) FROM yield_snapshots
    ), '[]'::jsonb),
    'earnings_history', coalesce((
      SELECT jsonb_agg(jsonb_build_object(
        'id', id,
        'user_id', user_id,
        'daily_earnings', daily_earnings,
        'date', date
      ) ORDER BY id) FROM earnings_history
    ), '[]'::jsonb)
  )
);
SQL
}

snapshot_seed > "$FIRST_SNAPSHOT"
snapshot_seed > "$SECOND_SNAPSHOT"

if ! cmp -s "$FIRST_SNAPSHOT" "$SECOND_SNAPSHOT"; then
  echo "Staging reset and seed produced different fixture records or row counts" >&2
  exit 1
fi

echo "Staging reset and seed are reproducible: fixture IDs, normalized records, and row counts agree across two resets."
