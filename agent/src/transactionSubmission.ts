import { performance } from 'node:perf_hooks';
import { Histogram } from 'prom-client';
import { agentMetricsRegistry } from './prometheusMetrics';

const broadcastAcknowledgementDuration = new Histogram({
  name: 'stellar_transaction_broadcast_acknowledgement_duration_seconds',
  help: 'Time spent waiting for an RPC acknowledgement after transaction broadcast',
  buckets: [0.05, 0.1, 0.25, 0.5, 1, 2, 5, 10],
  registers: [agentMetricsRegistry],
});

const settlementDuration = new Histogram({
  name: 'stellar_transaction_settlement_duration_seconds',
  help: 'Time from RPC acknowledgement until on-chain settlement',
  labelNames: ['outcome'] as const,
  buckets: [0.1, 0.25, 0.5, 1, 2, 5, 10, 30, 60],
  registers: [agentMetricsRegistry],
});

export type SettlementOutcome = 'settled' | 'failed' | 'unknown';

/** Measures the broadcast RPC phase and settlement phase from the acknowledgement boundary. */
export async function measureSubmissionLifecycle<T>(
  broadcast: () => Promise<T>,
  settle: (acknowledgement: T) => Promise<SettlementOutcome>,
  now: () => number = () => performance.now(),
): Promise<{ acknowledgement: T; settlement: SettlementOutcome }> {
  const broadcastStarted = now();
  let acknowledgement: T;
  try {
    acknowledgement = await broadcast();
  } finally {
    broadcastAcknowledgementDuration.observe((now() - broadcastStarted) / 1_000);
  }

  const settlementStarted = now();
  let settlement: SettlementOutcome = 'unknown';
  try {
    settlement = await settle(acknowledgement);
    return { acknowledgement, settlement };
  } finally {
    settlementDuration.observe({ outcome: settlement }, (now() - settlementStarted) / 1_000);
  }
}

export class SubmissionOutcomeUnknownError extends Error {
  constructor(public readonly txHash: string) {
    super(`Submission outcome for ${txHash} is unknown; refusing to submit a replacement transaction`);
    this.name = 'SubmissionOutcomeUnknownError';
  }
}

export function isSequenceMismatch(error: unknown): boolean {
  const message = error instanceof Error ? error.message : String(error);
  return /tx_bad_seq|bad_seq|sequence/i.test(message);
}

export function shouldRetrySequenceMismatch(error: unknown, attempt: number, maxAttempts: number): boolean {
  return isSequenceMismatch(error) && attempt < maxAttempts - 1;
}

/** Resolve a timeout by transaction hash; never build a replacement if acceptance is uncertain. */
export async function submitExactlyOnceOnTimeout<T>(
  submit: () => Promise<T>,
  lookupAccepted: () => Promise<T | null>,
  isTimeout: (error: unknown) => boolean,
  txHash: string,
): Promise<T> {
  try {
    return await submit();
  } catch (error) {
    if (!isTimeout(error)) throw error;
    try {
      const accepted = await lookupAccepted();
      if (accepted !== null) return accepted;
    } catch {
      // A lookup failure also leaves the submission outcome ambiguous.
    }
    throw new SubmissionOutcomeUnknownError(txHash);
  }
}

/** Route a signed transaction's status reads through configured RPC failover. */
export function createSubmissionStatusLookup<T>(
  read: (hash: string, onFallback: () => void) => Promise<T>,
  recordSwitch: () => void,
): (hash: string) => Promise<T> {
  let trackedHash: string | undefined;
  let switched = false;

  return (hash) => {
    if (hash !== trackedHash) {
      trackedHash = hash;
      switched = false;
    }
    return read(hash, () => {
      if (hash === trackedHash && !switched) {
        switched = true;
        recordSwitch();
      }
    });
  };
}
