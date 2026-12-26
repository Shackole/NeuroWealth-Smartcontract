#!/usr/bin/env bash
# Keep the exporting transaction open until the child pg_dump exits.
set -euo pipefail
export BACKUP_PATH="$(realpath "$1")"
rm -f "$BACKUP_PATH.complete"
cd "$(dirname "$0")"
psql "$DATABASE_URL" -XqAtw -v ON_ERROR_STOP=1 > "$BACKUP_PATH.counts.json" <<'SQL'
BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY;
SELECT pg_export_snapshot() AS snapshot \gset
\setenv DUMP_SNAPSHOT :snapshot
\i critical-counts.sql
\! pg_dump --no-password --format=custom --compress=9 --snapshot="$DUMP_SNAPSHOT" --file="$BACKUP_PATH" "$DATABASE_URL" && touch "$BACKUP_PATH.complete"
COMMIT;
SQL
# psql can exit successfully after a failed shell command.
test -f "$BACKUP_PATH.complete"
rm "$BACKUP_PATH.complete"
