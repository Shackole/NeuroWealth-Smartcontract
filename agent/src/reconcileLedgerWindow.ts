export interface ReconciliationRead {
  address: string;
  dbShares: bigint;
  onchainShares: bigint;
  ledger: number;
}

export interface ReconciliationAssessment {
  ledger: number;
  inconclusive: boolean;
  mismatches: Array<ReconciliationRead & { asset: string; delta: bigint }>;
}

/** Ignore the whole pass when its related chain reads span too many ledgers. */
export function assessReconciliationReads(
  reads: readonly ReconciliationRead[],
  boundaryLedgers: readonly number[],
  maxLedgerDrift = 1,
): ReconciliationAssessment {
  const ledgers = [...boundaryLedgers, ...reads.map((read) => read.ledger)];
  if (ledgers.length === 0 || ledgers.some((ledger) => !Number.isSafeInteger(ledger) || ledger < 0)) {
    return { ledger: 0, inconclusive: true, mismatches: [] };
  }
  const earliestLedger = Math.min(...ledgers);
  const latestLedger = Math.max(...ledgers);
  if (latestLedger - earliestLedger > maxLedgerDrift) {
    return { ledger: latestLedger, inconclusive: true, mismatches: [] };
  }
  return {
    ledger: latestLedger,
    inconclusive: false,
    mismatches: reads
      .filter((read) => read.dbShares !== read.onchainShares)
      .map((read) => ({
        ...read,
        asset: 'USDC',
        delta: read.dbShares - read.onchainShares,
      })),
  };
}
