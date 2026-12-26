/**
 * RPC endpoint recovery policy (Issue #999).
 *
 * Extracted from `rpcClient.ts` so the sustained-recovery rules can be unit
 * tested deterministically without constructing Soroban RPC servers or
 * touching wall-clock time.
 *
 * Rules:
 *  - `failureThreshold` failures inside `failureWindowMs` open the circuit.
 *  - The circuit stays open for `resetIntervalMs`, then goes `half-open` and
 *    allows probes again.
 *  - A half-open endpoint only returns to `closed` (full traffic) after
 *    `recoverySuccessThreshold` **consecutive** successful probes. One
 *    transient success therefore cannot pull a flapping primary back into
 *    rotation early.
 *  - Any failed probe resets the consecutive-success counter and re-opens the
 *    circuit with a fresh reset interval, so provider churn is bounded.
 *
 * The recovery threshold is configurable through `RPC_RECOVERY_SUCCESS_THRESHOLD`
 * (default 2), parsed by `parseRecoverySuccessThreshold`.
 */

export type RecoveryCircuitState = 'closed' | 'open' | 'half-open';

/** Consecutive successful half-open probes required before traffic returns. */
export const DEFAULT_RECOVERY_SUCCESS_THRESHOLD = 2;
/** Failures inside the window that open the circuit. */
export const DEFAULT_FAILURE_THRESHOLD = 3;
/** Sliding window (ms) in which failures are counted. */
export const DEFAULT_FAILURE_WINDOW_MS = 60_000;
/** Time (ms) an open circuit waits before permitting a probe. */
export const DEFAULT_RESET_INTERVAL_MS = 30_000;

export interface EndpointRecoveryConfig {
  /** Failures inside the window that open the circuit. Default 3. */
  failureThreshold?: number;
  /** Window (ms) in which failures are counted. Default 60s. */
  failureWindowMs?: number;
  /** Open-circuit hold time (ms) before a probe is permitted. Default 30s. */
  resetIntervalMs?: number;
  /**
   * Consecutive successful probes required to close a half-open circuit.
   * Default 2. Must be >= 1.
   */
  recoverySuccessThreshold?: number;
}

export interface EndpointRecoverySnapshot {
  state: RecoveryCircuitState;
  /** Failures still inside the sliding window. */
  recentFailures: number;
  /** Consecutive successful probes accumulated during recovery. */
  consecutiveSuccesses: number;
  /** Configured threshold the streak must reach before closing. */
  recoverySuccessThreshold: number;
}

/** Outcome of recording a probe result, for logging at the call site. */
export interface ProbeOutcome {
  state: RecoveryCircuitState;
  /** True when this probe completed recovery and closed the circuit. */
  recovered: boolean;
  /** True when this probe re-opened (or kept open) the circuit. */
  opened: boolean;
}

function positive(value: number | undefined, fallback: number): number {
  const n = value ?? fallback;
  return Number.isFinite(n) && n >= 1 ? Math.floor(n) : fallback;
}

/**
 * Parses `RPC_RECOVERY_SUCCESS_THRESHOLD`. Returns the configured integer
 * when it is >= 1, and `null` when unset or invalid (callers fall back to the
 * default and warn on invalid values).
 */
export function parseRecoverySuccessThreshold(
  raw: string | undefined,
): number | null {
  if (raw == null || raw.trim() === '') return null;
  const parsed = Number.parseInt(raw, 10);
  if (!Number.isFinite(parsed) || parsed < 1 || String(parsed) !== raw.trim()) {
    return null;
  }
  return parsed;
}

/** Pure, clock-driven recovery tracker for a single RPC endpoint. */
export class EndpointRecoveryTracker {
  readonly failureThreshold: number;
  readonly failureWindowMs: number;
  readonly resetIntervalMs: number;
  readonly recoverySuccessThreshold: number;

  private failureTimes: number[] = [];
  private consecutiveSuccesses = 0;
  private state: RecoveryCircuitState = 'closed';
  private openedAt: number | null = null;

  constructor(
    config: EndpointRecoveryConfig = {},
    private readonly now: () => number = Date.now,
  ) {
    this.failureThreshold = positive(config.failureThreshold, DEFAULT_FAILURE_THRESHOLD);
    this.failureWindowMs = positive(config.failureWindowMs, DEFAULT_FAILURE_WINDOW_MS);
    this.resetIntervalMs = positive(config.resetIntervalMs, DEFAULT_RESET_INTERVAL_MS);
    this.recoverySuccessThreshold = positive(
      config.recoverySuccessThreshold,
      DEFAULT_RECOVERY_SUCCESS_THRESHOLD,
    );
  }

  /** Current circuit state for health endpoints. */
  getState(): RecoveryCircuitState {
    return this.state;
  }

  /** Read-only view of internal counters for health endpoints. */
  snapshot(): EndpointRecoverySnapshot {
    this.pruneOldFailures();
    return {
      state: this.state,
      recentFailures: this.failureTimes.length,
      consecutiveSuccesses: this.consecutiveSuccesses,
      recoverySuccessThreshold: this.recoverySuccessThreshold,
    };
  }

  /**
   * Whether the endpoint may receive a call right now. An open circuit becomes
   * half-open (probe-permitting) only after the reset interval elapses.
   */
  isAvailable(at: number = this.now()): boolean {
    this.pruneOldFailures();
    if (this.state === 'closed') return true;
    if (this.state === 'open') {
      const elapsed = at - (this.openedAt ?? 0);
      if (elapsed >= this.resetIntervalMs) {
        this.state = 'half-open';
        this.consecutiveSuccesses = 0;
        return true;
      }
      return false;
    }
    // half-open: allow probes until the sustained-recovery streak completes.
    return true;
  }

  /**
   * Records a successful probe. The circuit only closes once the endpoint has
   * sustained `recoverySuccessThreshold` consecutive successes.
   */
  recordSuccess(at: number = this.now()): ProbeOutcome {
    this.failureTimes = [];
    if (this.state === 'half-open') {
      this.consecutiveSuccesses += 1;
      if (this.consecutiveSuccesses >= this.recoverySuccessThreshold) {
        this.state = 'closed';
        this.openedAt = null;
        this.consecutiveSuccesses = 0;
        return { state: 'closed', recovered: true, opened: false };
      }
      return { state: 'half-open', recovered: false, opened: false };
    }
    this.consecutiveSuccesses = 0;
    return { state: this.state, recovered: false, opened: false };
  }

  /**
   * Records a failed probe. Consecutive successes are reset so recovery must
   * start over, and the reset interval restarts from this failure.
   */
  recordFailure(at: number = this.now()): ProbeOutcome {
    this.consecutiveSuccesses = 0;
    this.failureTimes.push(at);
    this.pruneOldFailures();

    const wasClosed = this.state === 'closed';
    if (this.failureTimes.length >= this.failureThreshold || !wasClosed) {
      this.state = 'open';
      this.openedAt = at;
      return { state: 'open', recovered: false, opened: true };
    }
    return { state: this.state, recovered: false, opened: false };
  }

  private pruneOldFailures(at: number = this.now()): void {
    const cutoff = at - this.failureWindowMs;
    if (this.failureTimes.length > 0) {
      this.failureTimes = this.failureTimes.filter((t) => t >= cutoff);
    }
  }
}
