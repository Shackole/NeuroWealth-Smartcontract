import { describe, it } from 'node:test';
import assert from 'node:assert';
import { assessReconciliationReads } from './reconcileLedgerWindow';

describe('ledger-consistent reconciliation comparisons (Issue #1005)', () => {
  it('marks moving-ledger reads inconclusive instead of reporting a transient mismatch', () => {
    const assessment = assessReconciliationReads([
      { address: 'G_MOVING', dbShares: 100n, onchainShares: 90n, ledger: 500 },
      { address: 'G_STABLE', dbShares: 50n, onchainShares: 50n, ledger: 503 },
    ], [500, 503], 1);

    assert.strictEqual(assessment.inconclusive, true);
    assert.deepStrictEqual(assessment.mismatches, []);
  });

  it('reports a stable mismatch with its ledger provenance', () => {
    const assessment = assessReconciliationReads([
      { address: 'G_MISMATCH', dbShares: 100n, onchainShares: 90n, ledger: 700 },
      { address: 'G_MATCH', dbShares: 50n, onchainShares: 50n, ledger: 701 },
    ], [700, 701], 1);

    assert.strictEqual(assessment.inconclusive, false);
    assert.strictEqual(assessment.mismatches.length, 1);
    assert.strictEqual(assessment.mismatches[0].address, 'G_MISMATCH');
    assert.strictEqual(assessment.mismatches[0].ledger, 700);
    assert.strictEqual(assessment.mismatches[0].delta, 10n);
  });
});
