import assert from 'node:assert/strict';
import { BackgroundWork } from './backgroundWork';

async function testStopsNewJobsAndDrainsInFlightWork(): Promise<void> {
  const work = new BackgroundWork();
  let finish!: () => void;
  let started = false;
  const task = work.run('slow_job',
    () =>
      new Promise<void>((resolve) => {
        started = true;
        finish = resolve;
      }),
  );

  await Promise.resolve();
  assert.equal(started, true);

  const drain = work.drain(1000);
  assert.equal(work.run('late_job', async () => undefined), null);

  finish();
  assert.deepEqual(await drain, { drained: true, unfinishedCount: 0, unfinishedByType: {} });
  await task;
}

async function testReportsDeadlineWhenWorkDoesNotFinish(): Promise<void> {
  const work = new BackgroundWork();
  work.run('network_poll', () => new Promise<void>(() => undefined));
  work.run('network_poll', async () => undefined);
  work.run('metrics_flush', () => new Promise<void>(() => undefined));

  const summary = await work.drain(10);
  assert.deepEqual(summary, {
    drained: false,
    unfinishedCount: 2,
    unfinishedByType: { network_poll: 1, metrics_flush: 1 },
  });
  assert.equal(work.run('late_job', async () => undefined), null);
}

void (async () => {
  await testStopsNewJobsAndDrainsInFlightWork();
  await testReportsDeadlineWhenWorkDoesNotFinish();
  console.log('backgroundWork tests passed');
})().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
