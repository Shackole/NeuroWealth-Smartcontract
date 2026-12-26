#!/usr/bin/env bash
set -euo pipefail
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
export FIXTURE_STORE="$tmp" BACKUP_S3_BUCKET=fixture BACKUP_MIN_PERCENT=50
export DATABASE_URL=fixture BACKUP_ENCRYPTION_KEY=synthetic
export PATH="$tmp:$PATH"
cat > "$tmp/pg_dump" <<'DUMP'
#!/usr/bin/env bash
file="${!#}"
head -c "$FIXTURE_BYTES" /dev/zero > "${file#--file=}"
DUMP
cat > "$tmp/aws" <<'AWS'
#!/usr/bin/env bash
set -eu
case "$2" in
  head-object) echo AES256 ;;
  get-bucket-lifecycle-configuration) echo '[{"Expiration":30}]' ;;
  cp)
    source="${@: -2:1}"
    destination="${!#}"
    case "$destination" in
      *.dump.enc) cp "$source" "$FIXTURE_STORE/artifact" ;;
      *health.json) cp "$source" "$FIXTURE_STORE/beacon" ;;
      *) cp "$FIXTURE_STORE/beacon" "$destination" ;;
    esac ;;
  *) exit 1 ;;
esac
AWS
chmod +x "$tmp/pg_dump" "$tmp/aws"
for size in 1000 1100 900 10; do
  rm -f "$tmp/artifact"
  FIXTURE_BYTES=$size bash scripts/backup/backup-db.sh > "$tmp/log"
  [[ -s "$tmp/artifact" ]]
  if [[ $size == 10 ]]; then
    grep -F '::warning::Small backup retained. Compressed backup 10 bytes. Median 1000 bytes' "$tmp/log"
  else
    grep -F 'Insufficient history' "$tmp/log"
  fi
done
