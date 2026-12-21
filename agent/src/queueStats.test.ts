import { describe, it } from 'node:test';
import assert from 'node:assert';
import { readQueueStats } from './queueStats';

function makeQueues(timestamps: number[]) {
  let requestedTypes: string[] = [];
  const queue = {
    getWaitingCount: async () => timestamps.length,
    getActiveCount: async () => 0,
    getCompletedCount: async () => 2,
    getFailedCount: async () => 0,
    getDelayedCount: async () => 0,
    isPaused: async () => false,
    getJobs: async (types: string[]) => {
      requestedTypes = types;
      return timestamps.map((timestamp) => ({ timestamp }));
    },
    getWaiting: async () => [],
    getActive: async () => [],
  };
  const deadLetterQueue = {
    getWaitingCount: async () => 0,
    getFailedCount: async () => 0,
  };
  return { queue, deadLetterQueue, getRequestedTypes: () => requestedTypes };
}

describe('oldest waiting job age (Issue #1006)', () => {
  it('reports zero seconds when there are no waiting jobs', async () => {
    const fixture = makeQueues([]);
    const stats = await readQueueStats(fixture.queue, fixture.deadLetterQueue, () => 10_000);

    assert.strictEqual(stats.oldestPendingAgeSeconds, 0);
    assert.deepStrictEqual(fixture.getRequestedTypes(), ['waiting']);
  });

  it('keeps the oldest age when a newer waiting job arrives', async () => {
    const now = 1_000_000;
    const oldArrival = now - 125_000;
    const first = makeQueues([oldArrival]);
    const withNewArrival = makeQueues([oldArrival, now - 2_000]);

    const firstStats = await readQueueStats(first.queue, first.deadLetterQueue, () => now);
    const laterStats = await readQueueStats(
      withNewArrival.queue,
      withNewArrival.deadLetterQueue,
      () => now,
    );

    assert.strictEqual(firstStats.oldestPendingAgeSeconds, 125);
    assert.strictEqual(laterStats.oldestPendingAgeSeconds, 125);
  });
});
