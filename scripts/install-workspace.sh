#!/usr/bin/env bash
set -euo pipefail

workspace=$(git rev-parse --show-prefix)
if ! npm ci; then
  echo "::error file=${workspace}package-lock.json::Clean install failed in ${workspace:-.}. Check package.json and the committed lockfile."
  exit 1
fi

# Compare against HEAD so staged changes and deletions also count.
cd "$(git rev-parse --show-toplevel)"
changed=$(git diff --name-only HEAD -- ':(glob)**/package-lock.json' \
  ':(exclude,glob)**/node_modules/**')
if [[ -n "$changed" ]]; then
  while IFS= read -r lock; do
    echo "::error file=$lock::Tracked lockfile changed in workspace $(dirname "$lock") after npm ci in ${workspace:-.}"
  done <<< "$changed"
  exit 1
fi
