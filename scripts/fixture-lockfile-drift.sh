#!/usr/bin/env bash
set -euo pipefail
installer="$(git rev-parse --show-toplevel)/scripts/install-workspace.sh"
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
cd "$tmp"
git init -q
mkdir -p packages/demo/node_modules/generated
cd packages/demo
echo '{"lockfileVersion":3}' > package-lock.json
cp package-lock.json node_modules/generated/
git add -f .
git -c user.name=Fixture -c user.email=fixture@example.invalid commit -qm baseline

# Simulate an installer writing generated metadata and optionally fixing stale data.
cat > "$tmp/npm" <<'INSTALL'
#!/usr/bin/env bash
set -eu
[[ $1 == ci ]]
echo '{}' > node_modules/generated/package-lock.json
if [[ ${DRIFT:-0} == 1 ]]; then
  echo '{"lockfileVersion":3,"packages":{}}' > package-lock.json
fi
INSTALL
chmod +x "$tmp/npm"
export PATH="$tmp:$PATH"
bash "$installer"
if output=$(DRIFT=1 bash "$installer"); then
  echo "Expected stale metadata to fail" >&2
  exit 1
fi
grep -F 'file=packages/demo/package-lock.json::Tracked lockfile changed in workspace packages/demo' <<< "$output" >/dev/null
[[ $output != *node_modules* ]]
echo "Detected packages/demo drift and ignored generated dependencies"
