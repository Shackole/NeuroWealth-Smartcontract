// Focused validation from repository root: cd agent && npx tsx --test src/metricsCollection.test.ts
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { test } from 'node:test';
import { MetricsEngine, type MetricsSnapshot } from './metrics';
import { createMetricsApp } from './metricsApi';

test('snapshot HTTP reads retain collection time until the cache is refreshed', async () => {
  let now = Date.UTC(2026, 0, 1);
  const engine = new MetricsEngine({}, () => now);
  engine.recordTvl(250, 0.07);
  const collect = engine.getSnapshot.bind(engine);
  let cached = collect();
  engine.getSnapshot = () => cached;
  const server = createMetricsApp(engine).listen(0, '127.0.0.1');
  try {
    await once(server, 'listening');
    const address = server.address();
    assert.ok(address && typeof address === 'object');
    const read = async () => {
      const response = await fetch(`http://127.0.0.1:${address.port}/api/metrics/snapshot`);
      return response.json() as Promise<MetricsSnapshot>;
    };
    const first = await read();
    assert.equal(first.collectedAt, '2026-01-01T00:00:00.000Z');
    now += 1000;
    assert.equal((await read()).collectedAt, first.collectedAt);
    cached = collect();
    const next = await read();
    assert.equal(next.collectedAt, '2026-01-01T00:00:01.000Z');
    assert.equal(next.generatedAt, now);
    assert.equal(next.tvl, 250);
    assert.equal(next.currentApy, 0.07);
  } finally {
    server.close();
  }
});
