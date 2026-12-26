import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  decodeQueueCursor,
  filterQueueJobsByTime,
  paginateQueueJobs,
  parseQueueTimeRange,
} from './queuePagination';

test('continues across equal timestamps despite inserts ahead of the cursor', () => {
  const original = [
    { id: '8', timestamp: 100 },
    { id: '9', timestamp: 100 },
    { id: '7', timestamp: 99 },
    { id: '10', timestamp: 100 },
  ];
  const first = paginateQueueJobs(original, 2);
  assert.deepEqual(first.jobs.map(({ id }) => id), ['10', '9']);
  assert.ok(first.nextCursor);

  const second = paginateQueueJobs(
    [...original, { id: '11', timestamp: 100 }, { id: '12', timestamp: 101 }],
    2,
    decodeQueueCursor(first.nextCursor),
  );
  assert.deepEqual(second.jobs.map(({ id }) => id), ['8', '7']);
  assert.equal(second.nextCursor, null);
});

test('adjacent creation-time windows are inclusive-start and exclusive-end', () => {
  const jobs = [
    { id: 'before', timestamp: 99 },
    { id: 'boundary', timestamp: 100 },
    { id: 'inside', timestamp: 150 },
    { id: 'next-window', timestamp: 200 },
  ];
  const firstRange = parseQueueTimeRange('100', '200');
  const secondRange = parseQueueTimeRange('200', '300');
  assert.ok(firstRange);
  assert.ok(secondRange);

  const first = paginateQueueJobs(filterQueueJobsByTime(jobs, firstRange), 10);
  const second = paginateQueueJobs(filterQueueJobsByTime(jobs, secondRange), 10);
  assert.deepEqual(first.jobs.map(({ id }) => id), ['inside', 'boundary']);
  assert.deepEqual(second.jobs.map(({ id }) => id), ['next-window']);
  assert.equal(first.jobs.some((job) => second.jobs.some((other) => other.id === job.id)), false);
});

test('rejects malformed, unsafe, equal, or reversed time bounds', () => {
  assert.equal(parseQueueTimeRange('not-a-time', undefined), null);
  assert.equal(parseQueueTimeRange('9007199254740992', undefined), null);
  assert.equal(parseQueueTimeRange('200', '200'), null);
  assert.equal(parseQueueTimeRange('201', '200'), null);
  assert.deepEqual(parseQueueTimeRange(undefined, '200'), { endTime: 200 });
});
