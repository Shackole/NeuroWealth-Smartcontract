#!/usr/bin/env bash
# Read-only post-deploy checks. This script never submits transactions or mutates data.
set -euo pipefail

: "${DEPLOYMENT_BASE_URL:?DEPLOYMENT_BASE_URL is required}"
: "${EXPECTED_REVISION:?EXPECTED_REVISION is required}"

if [[ "${DEPLOYMENT_BASE_URL}" != https://* ]]; then
  echo "Smoke check failed for revision ${EXPECTED_REVISION}: deployment URL must use HTTPS" >&2
  exit 1
fi

MAX_RETRIES="${MAX_RETRIES:-10}"
RETRY_DELAY="${RETRY_DELAY:-15}"
HEALTH_URL="${DEPLOYMENT_BASE_URL%/}/health"
READY_URL="${DEPLOYMENT_BASE_URL%/}/health/ready"
LAST_ERROR="no response received"
LAST_OBSERVED_REVISION="unknown"
LAST_OBSERVED_READY_REVISION="unknown"

if [[ ! "$MAX_RETRIES" =~ ^[1-9][0-9]*$ || ! "$RETRY_DELAY" =~ ^(0|[1-9][0-9]*)$ ]]; then
  echo "MAX_RETRIES must be positive and RETRY_DELAY must be a non-negative integer" >&2
  exit 1
fi

for ((attempt = 1; attempt <= MAX_RETRIES; attempt++)); do
  READY_RESPONSE="$(curl --silent --show-error --connect-timeout 5 --max-time 10 --write-out $'\n%{http_code}' "$READY_URL" 2>/dev/null || true)"
  HEALTH_RESPONSE="$(curl --silent --show-error --connect-timeout 5 --max-time 10 --write-out $'\n%{http_code}' "$HEALTH_URL" 2>/dev/null || true)"
  READY_STATUS="${READY_RESPONSE##*$'\n'}"
  HEALTH_STATUS="${HEALTH_RESPONSE##*$'\n'}"
  READY_BODY="${READY_RESPONSE%$'\n'*}"
  HEALTH_BODY="${HEALTH_RESPONSE%$'\n'*}"

  LAST_OBSERVED_REVISION="$(python3 - "$HEALTH_BODY" <<'PY'
import json, sys
try:
    revision = json.loads(sys.argv[1]).get("revision")
except (json.JSONDecodeError, AttributeError):
    revision = None
print(revision if isinstance(revision, str) and revision else "unknown")
PY
)"
  LAST_OBSERVED_READY_REVISION="$(python3 - "$READY_BODY" <<'PY'
import json, sys
try:
    revision = json.loads(sys.argv[1]).get("revision")
except (json.JSONDecodeError, AttributeError):
    revision = None
print(revision if isinstance(revision, str) and revision else "unknown")
PY
)"

  if [[ "$READY_STATUS" == "200" && "$HEALTH_STATUS" == "200" ]] && python3 - "$READY_BODY" "$HEALTH_BODY" "$EXPECTED_REVISION" <<'PY'
import json, sys
try:
    ready, health = (json.loads(value) for value in sys.argv[1:3])
    expected_revision = sys.argv[3]
    ready_checks = ready.get("checks", {})
    health_checks = health.get("checks", {})
    queue_depth = health.get("rebalance", {}).get("queue_depth")
    observed_health_revision = health.get("revision")
    observed_ready_revision = ready.get("revision")
    if observed_health_revision != expected_revision or observed_ready_revision != expected_revision:
        print(
            f"revision mismatch: expected {expected_revision}, observed "
            f"health={observed_health_revision or 'unknown'}, "
            f"readiness={observed_ready_revision or 'unknown'}",
            file=sys.stderr,
        )
        raise SystemExit(1)
    valid_queue = isinstance(queue_depth, int) and not isinstance(queue_depth, bool) and queue_depth >= 0
    good = (
        ready.get("ready") is True
        and ready_checks.get("database") == "ok"
        and ready_checks.get("stellar_rpc") == "ok"
        and health.get("status") == "ok"
        and health_checks.get("database") == "ok"
        and health_checks.get("stellar_rpc") == "ok"
        and health_checks.get("redis") in ("ok", "not_configured")
        and valid_queue
    )
    if not good:
        print("readiness/dependency/queue checks did not report healthy", file=sys.stderr)
        raise SystemExit(1)
except (json.JSONDecodeError, AttributeError, TypeError) as error:
    print(f"invalid health response: {error}", file=sys.stderr)
    raise SystemExit(1)
PY
  then
    echo "Deployment smoke checks passed for revision ${EXPECTED_REVISION} (database, Stellar RPC, Redis status, and queue depth)."
    echo "healthy=true" >> "${GITHUB_OUTPUT:-/dev/null}"
    exit 0
  else
    VALIDATION_OUTPUT="$(python3 - "$READY_STATUS" "$HEALTH_STATUS" "$READY_BODY" "$HEALTH_BODY" "$EXPECTED_REVISION" <<'PY'
import json, sys
ready_status, health_status, ready_body, health_body, expected_revision = sys.argv[1:]
if ready_status != "200" or health_status != "200":
    print(f"health endpoint status codes: readiness={ready_status}, health={health_status}")
else:
    try:
        ready, health = json.loads(ready_body), json.loads(health_body)
    except json.JSONDecodeError:
        print("health endpoint returned invalid JSON")
    else:
        if not isinstance(ready, dict) or not isinstance(health, dict):
            print("health endpoint returned an unexpected response")
        else:
            health_revision = health.get("revision")
            ready_revision = ready.get("revision")
            if health_revision != expected_revision or ready_revision != expected_revision:
                print(
                    f"revision mismatch: expected {expected_revision}, "
                    f"observed health={health_revision or 'unknown'}, "
                    f"readiness={ready_revision or 'unknown'}"
                )
            else:
                print("readiness or dependency checks reported unhealthy")
PY
)"
    LAST_ERROR="$VALIDATION_OUTPUT"
    echo "Smoke check attempt ${attempt}/${MAX_RETRIES} failed: ${LAST_ERROR}"
  fi

  if (( attempt < MAX_RETRIES )); then sleep "$RETRY_DELAY"; fi
done

echo "Deployment smoke checks failed: expected revision ${EXPECTED_REVISION}, observed health revision ${LAST_OBSERVED_REVISION}, readiness revision ${LAST_OBSERVED_READY_REVISION}; ${LAST_ERROR}" >&2
echo "healthy=false" >> "${GITHUB_OUTPUT:-/dev/null}"
exit 1
