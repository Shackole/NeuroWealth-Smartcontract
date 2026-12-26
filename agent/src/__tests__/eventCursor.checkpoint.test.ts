/**
 * Focused tests for the future-checkpoint guard (issue #994).
 *
 * Verifies that a restored checkpoint ledger that exceeds the connected
 * endpoint's latest ledger is detected before any event range request is
 * issued, and that polling resumes transparently once the endpoint catches up.
 *
 * All fixtures are deterministic — no live network or storage required.
 */

import assert from 'node:assert/strict';
import { mock, test } from 'node:test';
import Module from 'node:module';

import {
  CheckpointAheadError,
  checkpointExceedsLedger,
} from '../eventCursor';

// ── Pure unit tests for eventCursor helpers ──────────────────────────────────

test('checkpointExceedsLedger returns true when checkpoint is strictly ahead', () => {
  assert.equal(checkpointExceedsLedger(1001, 1000), true);
  assert.equal(checkpointExceedsLedger(500, 499), true);
});

test('checkpointExceedsLedger returns false when checkpoint is at or behind the latest ledger', () => {
  assert.equal(checkpointExceedsLedger(1000, 1000), false); // equal — safe to request
  assert.equal(checkpointExceedsLedger(999, 1000), false);  // behind — normal case
  assert.equal(checkpointExceedsLedger(1, 1000), false);
});

test('checkpointExceedsLedger returns false for non-integer inputs', () => {
  assert.equal(checkpointExceedsLedger(NaN, 1000), false);
  assert.equal(checkpointExceedsLedger(1001, NaN), false);
  assert.equal(checkpointExceedsLedger(Infinity, 1000), false);
});

test('CheckpointAheadError carries checkpoint and latestLedger fields', () => {
  const err = new CheckpointAheadError(1050, 1000);
  assert.equal(err.name, 'CheckpointAheadError');
  assert.equal(err.checkpoint, 1050);
  assert.equal(err.latestLedger, 1000);
  assert.ok(err instanceof Error);
  assert.ok(err.message.includes('1050'));
  assert.ok(err.message.includes('1000'));
});

// ── Integration: eventListener skips the poll cycle without rewinding state ──

test('poll skips getEvents and preserves checkpoint when endpoint is behind', async () => {
  const previousVault = process.env.VAULT_CONTRACT_ID;
  const previousDatabase = process.env.DATABASE_URL;
  process.env.VAULT_CONTRACT_ID = 'fixture-vault-994';
  delete process.env.DATABASE_URL; // ensure no DB side-effects

  // Checkpoint is ledger 1050; endpoint reports latest = 1000.
  const CHECKPOINT = 1049; // startLedger will be checkpointLedger + 1 = 1050
  const LATEST_AT_STARTUP = 1000;
  const LATEST_AFTER_CATCHUP = 1050;

  const rpc = {
    getLatestLedger: mock.fn<() => Promise<unknown>>(),
    getEvents: mock.fn<() => Promise<unknown>>(),
  };

  const warnings: Array<{ checkpoint: number; latestLedger: number }> = [];
  const fakeLogger = {
    info() {},
    warn(_fields: { checkpoint?: number; latestLedger?: number }, _msg?: string) {
      if (typeof _fields?.checkpoint === 'number') {
        warnings.push({ checkpoint: _fields.checkpoint, latestLedger: _fields.latestLedger as number });
      }
    },
    error() {},
    debug() {},
  };

  const dependencies: Record<string, unknown> = {
    './db': { pool: { query: async () => ({}) } },
    './yieldComparison': { evaluateYield: async () => ({ shouldRebalance: false }) },
    './alertEngine': { processEventForAlerts: async () => {} },
    './logger': fakeLogger,
    './retry': { withRetry: (op: () => Promise<unknown>) => op() },
    './rpcClient': {
      getRpcServer: () => rpc,
      rpcCall: (op: (s: typeof rpc) => unknown) => op(rpc),
    },
    './healthState': {
      setListenerHealth: () => {},
      getListenerHealth: () => ({ transport: 'ok', processing: 'ok' }),
    },
    './operationalMetrics': {
      observeEventLedger: () => {},
      recordEventCheckpoint: () => {},
      recordEventProcessingFailure: () => {},
    },
  };

  const loader = Module as unknown as {
    _load(request: string, parent: NodeModule, isMain: boolean): unknown;
  };
  const originalLoad = loader._load;
  const listenerPath = require.resolve('../eventListener');

  const stub = mock.method(loader, '_load', function (
    request: string,
    parent: NodeModule,
    isMain: boolean,
  ) {
    return parent?.filename === listenerPath && Object.hasOwn(dependencies, request)
      ? dependencies[request]
      : originalLoad.call(this, request, parent, isMain);
  });

  // We need a fresh require each test so the module closure resets.
  // Bust the require cache for the listener module.
  delete require.cache[listenerPath];
  const { startEventListener, stopEventListener } = require('../eventListener');
  stub.mock.restore();

  let poll!: () => Promise<void>;
  const intervalStub = mock.method(globalThis, 'setInterval', (cb: () => Promise<void>) => {
    poll = cb;
    return -1 as unknown as NodeJS.Timeout;
  });

  try {
    // initialize(): endpoint reports latest = 1000, checkpoint = 1049 → startLedger = 1050
    rpc.getLatestLedger.mock.mockImplementation(async () => ({ sequence: LATEST_AT_STARTUP }));
    await startEventListener(CHECKPOINT);

    // ── Cycle 1: endpoint still at 1000, checkpoint 1050 is ahead ──────────
    rpc.getLatestLedger.mock.mockImplementation(async () => ({ sequence: LATEST_AT_STARTUP }));
    await poll();

    // getEvents must NOT have been called — no invalid range request
    assert.equal(rpc.getEvents.mock.calls.length, 0, 'getEvents must not be called when checkpoint is ahead');

    // A warning with the checkpoint and latestLedger fields must have been emitted
    assert.equal(warnings.length, 1, 'exactly one checkpoint-ahead warning should be logged');
    assert.equal(warnings[0].checkpoint, 1050);
    assert.equal(warnings[0].latestLedger, LATEST_AT_STARTUP);

    // ── Cycle 2: endpoint catches up to 1050, polling resumes ───────────────
    rpc.getLatestLedger.mock.mockImplementation(async () => ({ sequence: LATEST_AFTER_CATCHUP }));
    rpc.getEvents.mock.mockImplementation(async () => ({
      latestLedger: LATEST_AFTER_CATCHUP,
      events: [],
    }));

    await poll();

    assert.equal(rpc.getEvents.mock.calls.length, 1, 'getEvents should be called once after endpoint catches up');
    // No additional checkpoint-ahead warnings after recovery
    assert.equal(warnings.length, 1, 'no further warnings after endpoint catches up');
  } finally {
    stopEventListener();
    intervalStub.mock.restore();
    delete require.cache[listenerPath];

    if (previousVault === undefined) delete process.env.VAULT_CONTRACT_ID;
    else process.env.VAULT_CONTRACT_ID = previousVault;
    if (previousDatabase === undefined) delete process.env.DATABASE_URL;
    else process.env.DATABASE_URL = previousDatabase;
  }
});
