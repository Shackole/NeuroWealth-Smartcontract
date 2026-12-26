# feat(agent): require sustained health before returning traffic to a recovered RPC endpoint (#999)

Closes #999

## Summary

A flapping primary RPC endpoint previously returned to full traffic after a single successful probe: `recordSuccess()` in `agent/src/rpcClient.ts` closed the circuit immediately, so one good request interleaved with failures caused repeated primary/fallback provider churn. This PR moves the circuit-recovery rules into a pure, clock-driven policy module (`agent/src/rpcRecovery.ts`) and enforces sustained health:

- The circuit still opens after 3 failures within 60 s and still permits a probe after 30 s.
- A half-open endpoint returns to `closed` (full traffic) only after **`RPC_RECOVERY_SUCCESS_THRESHOLD` consecutive successful probes** (default 2, configurable via the new environment variable; integers >= 1, invalid values fall back to the default with a warning).
- Any failed probe **resets the consecutive-success streak** and re-opens the circuit with a fresh 30 s hold time, so recovery restarts from zero after every flap.
- `getRpcCircuitStatus()` now also exposes `consecutiveSuccesses` and the configured `recoverySuccessThreshold` for health endpoints.

`agent/src/failover.ts` was reviewed first per the issue scope. Its promotion path is lease-staleness based (no probe-success counter exists there), so it needs no behavioral change; its module header now cross-references the endpoint-level recovery policy.

## Affected Files

| File | Scope & Impact |
|---|---|
| `agent/src/rpcRecovery.ts` | New pure recovery policy: `EndpointRecoveryTracker`, thresholds, strict env parsing for `RPC_RECOVERY_SUCCESS_THRESHOLD`. |
| `agent/src/rpcClient.ts` | Circuit state delegated to `EndpointRecoveryTracker`; sustained-recovery gating, threshold env wiring, logging, and expanded circuit status snapshot. |
| `agent/src/rpcRecovery.test.ts` | Focused deterministic agent test (hand-driven clock, no RPC servers/network). |
| `agent/src/failover.ts` | Documentation cross-reference only; no behavior change. |
| `agent/README.md` | Key-modules entry for the resilient RPC client and the documented recovery threshold. |
| `docs/ENVIRONMENT_VARIABLES.md` | New `RPC_RECOVERY_SUCCESS_THRESHOLD` row (default `2`). |
| `docs/INCIDENT_RUNBOOK.md` | RPC incident step now documents the sustained-recovery requirement before resuming work. |
| `CHANGELOG.md` | `[Unreleased]` → `Changed` entry referencing Issue #999. |

## Acceptance Criteria & Evidence

### 1. One transient success cannot trigger early return
- **Evidence:** `rpcRecovery.test.ts`, case
  `one transient success cannot return traffic to a recovered endpoint early`.
  The fixture trips the circuit (3 failures), advances the deterministic clock
  by exactly 30 000 ms to reach `half-open`, records a single success, and
  asserts the state remains `half-open` with `consecutiveSuccesses === 1` and
  `recovered === false`.

### 2. A stable primary becomes eligible at the documented threshold
- **Evidence:** case `a stable primary becomes eligible at the documented threshold`.
  After the same half-open transition, the second consecutive success asserts
  `recovered === true`, state `closed`, `recentFailures === 0`, and the
  endpoint is available again. The companion case
  `honors a configurable recovery success threshold` drives the same flow with
  threshold 3 and verifies closure happens at the configured value, not at 2.

### 3. Failed probes reset consecutive successes
- **Evidence:** case `a failed probe resets consecutive successes and restarts the reset interval`.
  A one-success streak followed by a failed probe asserts `opened === true`,
  `consecutiveSuccesses === 0`, state `open`, and that the probe hold time
  restarts from the failed probe (unavailable at +29 999 ms, available at
  +30 000 ms), after which recovery again requires the full streak.

## Test command and result

Focused suite (deterministic fixtures: injected clock, in-memory tracker; no
network, no Stellar SDK server construction):

```bash
cd agent && node --test --import ts-node/register/transpile-only src/rpcRecovery.test.ts
```

Full agent runner (discovers and schedules the new suite automatically):

```bash
cd agent && npm test
```

**Result:** per the issue instructions, no tests were executed in this working
session; the suites above are provided ready to run and are wired into the
agent test discovery (`scripts/run-tests.cjs` picks up `src/rpcRecovery.test.ts`
as a `node:test` suite because it uses `node:test`/`node:assert` only). Both
commands must be executed in CI / review verification before merge; the
expected outcome is all six cases in `rpcRecovery.test.ts` passing alongside
the existing agent suites, with no behavior change for closed circuits.
