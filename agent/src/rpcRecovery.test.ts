/**
 * Focused tests for sustained RPC endpoint recovery (Issue #999).
 *
 * Fixtures are fully deterministic: a hand-driven clock and the pure
 * `EndpointRecoveryTracker` from `rpcRecovery.ts`. No Soroban RPC server is
 * constructed and no network or wall-clock time is involved, so the suite is
 * safe to run alongside the agent's Node test runner.
 */

import { describe, it, beforeEach } from 'node:test';
import assert from 'node:assert';
import {
  EndpointRecoveryTracker,
  parseRecoverySuccessThreshold,
  DEFAULT_RECOVERY_SUCCESS_THRESHOLD,
} from './rpcRecovery';

interface Fixture {
  clock: { t: number };
}

/** Deterministic clock: tests advance time explicitly. */
function makeFixture(): Fixture {
  return { clock: { t: 1_700_000_000_000 } };
}

function makeTracker(
  fixture: Fixture,
  recoverySuccessThreshold?: number,
): EndpointRecoveryTracker {
  return new EndpointRecoveryTracker(
    {
      failureThreshold: 3,
      failureWindowMs: 60_000,
      resetIntervalMs: 30_000,
      ...(recoverySuccessThreshold ? { recoverySuccessThreshold } : {}),
    },
    () => fixture.clock.t,
  );
}

describe('RPC endpoint sustained recovery (Issue #999)', () => {
  let fixture: Fixture;

  beforeEach(() => {
    fixture = makeFixture();
  });

  it('opens the circuit after the documented failure threshold in the window', () => {
    const tracker = makeTracker(fixture);
    assert.strictEqual(tracker.getState(), 'closed');
    assert.strictEqual(tracker.isAvailable(), true);

    tracker.recordFailure();
    tracker.recordFailure();
    assert.strictEqual(tracker.getState(), 'closed');

    tracker.recordFailure();
    assert.strictEqual(tracker.getState(), 'open');
    assert.strictEqual(tracker.isAvailable(), false);
  });

  it('one transient success cannot return traffic to a recovered endpoint early', () => {
    const tracker = makeTracker(fixture);
    for (let i = 0; i < 3; i += 1) tracker.recordFailure();
    assert.strictEqual(tracker.getState(), 'open');

    // Reset interval elapses -> the circuit permits a single probe.
    fixture.clock.t += 30_000;
    assert.strictEqual(tracker.isAvailable(), true);
    assert.strictEqual(tracker.getState(), 'half-open');

    // A lone successful probe must NOT close the circuit.
    const outcome = tracker.recordSuccess();
    assert.strictEqual(outcome.recovered, false);
    assert.strictEqual(tracker.getState(), 'half-open');

    const snap = tracker.snapshot();
    assert.strictEqual(snap.state, 'half-open');
    assert.strictEqual(snap.consecutiveSuccesses, 1);
    assert.strictEqual(snap.recoverySuccessThreshold, DEFAULT_RECOVERY_SUCCESS_THRESHOLD);
  });

  it('a stable primary becomes eligible at the documented threshold', () => {
    const tracker = makeTracker(fixture);
    for (let i = 0; i < 3; i += 1) tracker.recordFailure();
    fixture.clock.t += 30_000;
    assert.strictEqual(tracker.isAvailable(), true);

    const first = tracker.recordSuccess();
    assert.strictEqual(first.recovered, false);
    assert.strictEqual(tracker.getState(), 'half-open');

    // Second consecutive success reaches the default threshold of 2.
    const second = tracker.recordSuccess();
    assert.strictEqual(second.recovered, true);
    assert.strictEqual(second.state, 'closed');
    assert.strictEqual(tracker.getState(), 'closed');
    assert.strictEqual(tracker.isAvailable(), true);

    const snap = tracker.snapshot();
    assert.strictEqual(snap.state, 'closed');
    assert.strictEqual(snap.recentFailures, 0);
    assert.strictEqual(snap.consecutiveSuccesses, 0);
  });

  it('a failed probe resets consecutive successes and restarts the reset interval', () => {
    const tracker = makeTracker(fixture);
    for (let i = 0; i < 3; i += 1) tracker.recordFailure();
    fixture.clock.t += 30_000;
    assert.strictEqual(tracker.isAvailable(), true);

    tracker.recordSuccess(); // streak = 1
    assert.strictEqual(tracker.snapshot().consecutiveSuccesses, 1);

    // The next probe fails: the streak is reset and the circuit re-opens.
    fixture.clock.t += 5_000;
    const outcome = tracker.recordFailure();
    assert.strictEqual(outcome.opened, true);
    assert.strictEqual(tracker.getState(), 'open');
    assert.strictEqual(tracker.snapshot().consecutiveSuccesses, 0);

    // The reset interval restarts from the failed probe, not from the old opening.
    fixture.clock.t += 29_999;
    assert.strictEqual(tracker.isAvailable(), false);
    fixture.clock.t += 1;
    assert.strictEqual(tracker.isAvailable(), true);
    assert.strictEqual(tracker.getState(), 'half-open');

    // Recovery must start over: one success is still not enough.
    tracker.recordSuccess();
    assert.strictEqual(tracker.getState(), 'half-open');
    tracker.recordSuccess();
    assert.strictEqual(tracker.getState(), 'closed');
  });

  it('honors a configurable recovery success threshold', () => {
    const tracker = makeTracker(fixture, 3);
    assert.strictEqual(tracker.snapshot().recoverySuccessThreshold, 3);

    for (let i = 0; i < 3; i += 1) tracker.recordFailure();
    fixture.clock.t += 30_000;
    assert.strictEqual(tracker.isAvailable(), true);

    tracker.recordSuccess();
    tracker.recordSuccess();
    assert.strictEqual(tracker.getState(), 'half-open'); // threshold is 3, not 2

    const outcome = tracker.recordSuccess();
    assert.strictEqual(outcome.recovered, true);
    assert.strictEqual(tracker.getState(), 'closed');
  });

  it('parses RPC_RECOVERY_SUCCESS_THRESHOLD strictly', () => {
    assert.strictEqual(parseRecoverySuccessThreshold(undefined), null);
    assert.strictEqual(parseRecoverySuccessThreshold(''), null);
    assert.strictEqual(parseRecoverySuccessThreshold('  '), null);
    assert.strictEqual(parseRecoverySuccessThreshold('0'), null);
    assert.strictEqual(parseRecoverySuccessThreshold('-1'), null);
    assert.strictEqual(parseRecoverySuccessThreshold('2.5'), null);
    assert.strictEqual(parseRecoverySuccessThreshold('two'), null);
    assert.strictEqual(parseRecoverySuccessThreshold('2'), 2);
    assert.strictEqual(parseRecoverySuccessThreshold(' 5 '), 5);
  });
});
