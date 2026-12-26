import { scValToNative, xdr } from '@stellar/stellar-sdk';

export type VaultEventType = 'deposit' | 'withdraw';

export interface RpcVaultEvent {
  id?: unknown;
  ledger?: unknown;
  topic?: unknown;
}

/**
 * Thrown when a restored checkpoint ledger exceeds the latest ledger reported
 * by the connected RPC endpoint. This is a recoverable condition: the endpoint
 * simply hasn't caught up yet. Polling should pause and retry; persisted state
 * must not be rewound.
 */
export class CheckpointAheadError extends Error {
  readonly checkpoint: number;
  readonly latestLedger: number;

  constructor(checkpoint: number, latestLedger: number) {
    super(
      `Checkpoint ledger ${checkpoint} is ahead of the connected endpoint's latest ledger ${latestLedger}. ` +
        'Polling will resume once the endpoint catches up.',
    );
    this.name = 'CheckpointAheadError';
    this.checkpoint = checkpoint;
    this.latestLedger = latestLedger;
  }
}

/**
 * Returns true when a resolved start ledger is strictly ahead of what the
 * connected endpoint reports as its latest ledger. Requesting events in that
 * range would produce an invalid range error; the caller should skip the poll
 * cycle without touching persisted state.
 */
export function checkpointExceedsLedger(startLedger: number, latestLedger: number): boolean {
  return Number.isSafeInteger(startLedger) &&
    Number.isSafeInteger(latestLedger) &&
    startLedger > latestLedger;
}

export function chooseStartLedger(latestLedger: number, checkpoint?: number | null): number {
  return Number.isSafeInteger(checkpoint) && Number(checkpoint) > 0
    ? Number(checkpoint)
    : latestLedger;
}

export function eventRequestPosition(startLedger: number, cursor: string | null, limit: number) {
  return {
    ...(cursor ? {} : { startLedger }),
    pagination: { limit, ...(cursor ? { cursor } : {}) },
  };
}

export function parseVaultEvent(event: RpcVaultEvent): { eventType: VaultEventType; id: string; ledger: number } | null {
  if (typeof event.id !== 'string' || !event.id || !Number.isSafeInteger(event.ledger) || Number(event.ledger) < 1) return null;
  if (!Array.isArray(event.topic)) return null;
  let eventType: VaultEventType | null = null;
  try {
    const topics = event.topic.map((topic) => {
      if (typeof topic !== 'string') return topic.toString();
      try {
        return String(scValToNative(xdr.ScVal.fromXDR(topic, 'base64')));
      } catch {
        return topic;
      }
    });
    if (topics.some((topic) => topic.includes('deposit'))) eventType = 'deposit';
    else if (topics.some((topic) => topic.includes('withdraw'))) eventType = 'withdraw';
  } catch {
    return null;
  }
  return eventType ? { eventType, id: event.id, ledger: Number(event.ledger) } : null;
}

export function nextLedgerAfterWindow(startLedger: number, events: RpcVaultEvent[], latestLedger?: number): number {
  const eventLedger = events.reduce((latest, event) =>
    Number.isSafeInteger(event.ledger) ? Math.max(latest, Number(event.ledger)) : latest, startLedger - 1);
  const observedThrough = Number.isSafeInteger(latestLedger) && Number(latestLedger) >= startLedger
    ? Number(latestLedger)
    : eventLedger;
  return Math.max(startLedger, observedThrough + 1);
}

export function isHistoricalRangeUnavailable(error: unknown): boolean {
  const message = error instanceof Error ? error.message : String(error);
  return /history.{0,30}(expired|unavailable|not found)|oldest ledger|start ledger.{0,30}(older|expired|available)|ledger.{0,20}(too old|expired)/i.test(message);
}

