#!/usr/bin/env bash
set -euo pipefail

: "${DEPLOYMENT_BASE_URL:?DEPLOYMENT_BASE_URL is required}"
: "${ROLLOUT_STARTED_AT_MS:?ROLLOUT_STARTED_AT_MS is required}"
: "${GITHUB_OUTPUT:?GITHUB_OUTPUT is required}"

if [[ "$DEPLOYMENT_BASE_URL" != https://* ]]; then
  echo "Readiness check requires an HTTPS deployment URL" >&2
  exit 1
fi
if [[ ! "$ROLLOUT_STARTED_AT_MS" =~ ^[0-9]+$ ]]; then
  echo "ROLLOUT_STARTED_AT_MS must be an epoch timestamp in milliseconds" >&2
  exit 1
fi

MAX_RETRIES="${MAX_RETRIES:-30}"
RETRY_DELAY="${RETRY_DELAY:-10}"
if [[ ! "$MAX_RETRIES" =~ ^[1-9][0-9]*$ || ! "$RETRY_DELAY" =~ ^(0|[1-9][0-9]*)$ ]]; then
  echo "MAX_RETRIES must be positive and RETRY_DELAY must be a non-negative integer" >&2
  exit 1
fi

READY_URL="${DEPLOYMENT_BASE_URL%/}/health/ready"
LAST_STATUS="000"

elapsed_seconds() {
  local elapsed_ms
  elapsed_ms="$(($(date +%s%3N) - ROLLOUT_STARTED_AT_MS))"
  printf '%d.%03d' "$((elapsed_ms / 1000))" "$((elapsed_ms % 1000))"
}

for ((attempt = 1; attempt <= MAX_RETRIES; attempt++)); do
  LAST_STATUS="$(curl --silent --show-error --connect-timeout 5 --max-time 10 \
    --output /dev/null --write-out '%{http_code}' "$READY_URL" 2>/dev/null || true)"

  if [[ "$LAST_STATUS" == "200" ]]; then
    ELAPSED="$(elapsed_seconds)"
    {
      echo "readiness_outcome=success"
      echo "last_status_code=$LAST_STATUS"
      echo "elapsed_seconds=$ELAPSED"
    } >> "$GITHUB_OUTPUT"
    {
      echo "## Staging agent readiness"
      echo
      echo "- Outcome: ready"
      echo "- Elapsed from rollout start: ${ELAPSED}s"
      echo "- First successful readiness status: HTTP ${LAST_STATUS}"
    } >> "${GITHUB_STEP_SUMMARY:-/dev/null}"
    echo "Staging agent became ready after ${ELAPSED}s (HTTP ${LAST_STATUS})."
    exit 0
  fi

  echo "Readiness attempt ${attempt}/${MAX_RETRIES}: HTTP ${LAST_STATUS}"
  if (( attempt < MAX_RETRIES )); then sleep "$RETRY_DELAY"; fi
done

ELAPSED="$(elapsed_seconds)"
{
  echo "readiness_outcome=timeout"
  echo "last_status_code=$LAST_STATUS"
  echo "elapsed_seconds=$ELAPSED"
} >> "$GITHUB_OUTPUT"
{
  echo "## Staging agent readiness"
  echo
  echo "- Outcome: timeout"
  echo "- Elapsed from rollout start: ${ELAPSED}s"
  echo "- Last readiness status: HTTP ${LAST_STATUS}"
} >> "${GITHUB_STEP_SUMMARY:-/dev/null}"
echo "::error::Staging agent readiness timed out after ${ELAPSED}s; last HTTP status was ${LAST_STATUS}."
exit 1
