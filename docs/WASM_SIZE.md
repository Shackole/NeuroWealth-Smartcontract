# WASM Size Management

[Jump to comparing two vault revisions](#comparing-two-vault-revisions)

## CI Limit

The CI pipeline enforces a **1.2 MB safety budget** and a **1.5 MB repository-configured ceiling** (configurable via `WASM_SIZE_BUDGET_BYTES` and `WASM_SIZE_LIMIT_BYTES` in `.github/workflows/ci.yml`). The budget is 20% below that ceiling. Confirm the live network's `maxContractSizeBytes` independently before deployment; the repository setting is not a substitute for querying the target network.

Stellar's Soroban network enforces a `maxContractSizeBytes` network parameter that caps how large a contract WASM can be when uploaded via `stellar contract upload`. The CI gate checks the repository budget independently.

## Trend Tracking

The CI workflow records optimised sizes for successful main/develop pushes in `.github/wasm-size-history.json`, keeps the latest ten measurements per branch, and uses the base branch's latest measurement when a PR runs. The PR check reports the size delta in the workflow summary. The history file is seeded by the next successful main/develop build; it is not populated with estimates.

## Why This Matters

| Issue | Consequence |
|-------|-------------|
| WASM > network `maxContractSizeBytes` | Deployment transaction rejected by the Soroban network |
| WASM > 1.2 MB safety budget | PR blocked until size is reduced or the budget is deliberately changed |
| WASM > 1.5 MB repository ceiling | CI fails; deployments must also be checked against the target network parameter |
| Gradual growth | Limits room for future feature additions |

## How to Reduce WASM Size

1. **Audit new dependencies** — `cargo bloat --release --crates` shows which crates contribute most to binary size.
2. **Use `no-default-features`** — disable crate features you don't need.
3. **Prefer `soroban-sdk` primitives** — avoid pulling in heavy `std` types where a simpler alternative exists.
4. **Avoid `format!` / `String` in hot paths** — string formatting pulls in significant code.
5. Measure the packaged binary using the comparison below.

## Size Trend Log

The table below preserves the measured values available in the previous documentation.
For current rolling history, use `.github/wasm-size-history.json`; CI retains ten
successful main/develop measurements. A fresh size must be measured by CI or a local
`wasm-opt` build before adding a new numeric row; do not estimate it.

| Date | Commit | Description | Optimised size (bytes) | Delta |
|------|--------|-------------|------------------------|-------|
| 2026-07-29 | *(baseline — pre-harvest feature)* | Baseline before harvest() code path was added | 487,312 | — |
| 2026-07-29 | *(harvest PR)* | Added `harvest()`, `HarvestEvent`, `TOPIC_HARVEST`, cooldown reuse via `LastRebalanceLedger` | 492,048 | +4,736 |

> **How to update this table:** after a PR materially changes contract size, take the measured
> post-`wasm-opt` size from CI and append a row with the merge commit and change description.

---

## Adjusting the Limit

If a deliberate feature addition requires a larger binary, update `WASM_SIZE_LIMIT_BYTES` in `ci.yml` in the same PR and document the reason in the PR description.

## Comparing two vault revisions

From the repository root, use Bash with Rust stable, the
`wasm32-unknown-unknown` target and one installation of `wasm-opt` on
PATH. The example compares the previous commit with HEAD. Replace those
refs with the desired base and candidate. Use the same machine and shell
for both. The [CI build](../.github/workflows/ci.yml#L182) packages in
place. Here each raw binary is preserved and the packaged copy goes to
a separate file so the two stages can be compared.

```bash
(
  set -euo pipefail
  base=$(git rev-parse HEAD^)
  candidate=$(git rev-parse HEAD)
  out=$(mktemp -d)
  echo "Measurements in $out"
  export RUSTUP_TOOLCHAIN=stable
  export RUSTFLAGS="-C target-cpu=mvp"
  unset CARGO_ENCODED_RUSTFLAGS
  { rustc -Vv; cargo -V; wasm-opt --version; } | tee "$out/tools.txt"

  measure_vault() {
    local label=$1 rev=$2
    git worktree add --detach "$out/$label" "$rev"
    (
      cd "$out/$label/neurowealth-vault"
      export CARGO_TARGET_DIR="$out/$label-target"
      cargo build --locked -p neurowealth-vault --release --target wasm32-unknown-unknown
      raw="$CARGO_TARGET_DIR/wasm32-unknown-unknown/release/neurowealth_vault.wasm"
      wasm-opt --strip-target-features "$raw" -o "$out/$label.wasm"
      wc -c "$raw" "$out/$label.wasm"
    )
    git worktree remove "$out/$label"
  }
  measure_vault base "$base"
  measure_vault candidate "$candidate"
  before=$(wc -c < "$out/base.wasm")
  after=$(wc -c < "$out/candidate.wasm")
  printf '%s %d bytes -> %s %d bytes (%+d bytes)\n' \
    "$base" "$before" "$candidate" "$after" "$((after - before))" | tee "$out/delta.txt"
  git diff --stat "$base" "$candidate" -- neurowealth-vault .cargo
)
```

Save `tools.txt`, `delta.txt`, the flags and both raw counts with the PR.
The signed delta is packaged candidate minus packaged base. Positive
means growth. Compare `base.wasm` with `candidate.wasm` only after both
builds succeed. If interrupted, use `git worktree list` to identify any
remaining temporary checkout and remove it with `git worktree remove`
after checking for edits.

Review the [release profile](../neurowealth-vault/Cargo.toml), crate
features, Cargo configuration and lockfile diff before attributing growth
to source edits. Different compilers, targets, optimizers, flags or raw
versus packaged files invalidate a like-for-like comparison. If dependencies
or profiles changed alongside code, report the combined delta and isolate
one change at a time on a temporary branch. If `--locked` fails, resolve
the lockfile mismatch before measuring. Never substitute an old artifact.
