import assert from 'node:assert/strict';
import { test } from 'node:test';
import { agentMetricsRegistry } from './prometheusMetrics';
import { recordSubmissionProviderSwitch } from './submissionMetrics';
import { createSubmissionStatusLookup, isSequenceMismatch, measureSubmissionLifecycle, shouldRetrySequenceMismatch, SubmissionOutcomeUnknownError, submitExactlyOnceOnTimeout } from './transactionSubmission';

test('sequence mismatches retry within the configured bound', () => {
  const mismatch = new Error('tx_bad_seq: sequence number is too low');
  assert.equal(isSequenceMismatch(mismatch), true);
  assert.equal(shouldRetrySequenceMismatch(mismatch, 0, 3), true);
  assert.equal(shouldRetrySequenceMismatch(mismatch, 2, 3), false);
  assert.equal(shouldRetrySequenceMismatch(new Error('gateway timeout'), 0, 3), false);
});

test('settlement delay is isolated from acknowledgement timing and timeout is not successful settlement', async () => {
  let clock = 0;
  const now = () => clock;
  const before = await agentMetricsRegistry.metrics();
  const histogram = (name: string, metrics: string) => {
    const line = metrics.split('\n').find((sample) => sample.startsWith(`${name}_sum`));
    return Number(line?.split(' ').at(-1) ?? 0);
  };
  const ackBefore = histogram('stellar_transaction_broadcast_acknowledgement_duration_seconds', before);
  const settleBefore = histogram('stellar_transaction_settlement_duration_seconds', before);

  const result = await measureSubmissionLifecycle(
    async () => { clock += 125; return { hash: 'fixture-hash' }; },
    async () => { clock += 2_000; return 'settled'; },
    now,
  );
  assert.deepEqual(result, { acknowledgement: { hash: 'fixture-hash' }, settlement: 'settled' });

  await assert.rejects(measureSubmissionLifecycle(
    async () => { clock += 100; return { hash: 'timeout-hash' }; },
    async () => { clock += 3_000; throw new Error('confirmation timeout'); },
    now,
  ), /confirmation timeout/);

  const metrics = await agentMetricsRegistry.metrics();
  assert.equal(histogram('stellar_transaction_broadcast_acknowledgement_duration_seconds', metrics) - ackBefore, 0.225);
  assert.equal(histogram('stellar_transaction_settlement_duration_seconds', metrics) - settleBefore, 5);
  assert.match(metrics, /stellar_transaction_settlement_duration_seconds_count\{outcome="settled"\} 1/);
  assert.match(metrics, /stellar_transaction_settlement_duration_seconds_count\{outcome="unknown"\} 1/);
});

test('returns the accepted transaction found after a gateway timeout without resubmitting', async () => {
  let submissions = 0;
  const result = await submitExactlyOnceOnTimeout(
    async () => { submissions += 1; throw new Error('504 gateway timeout'); },
    async () => ({ txHash: 'accepted-hash', ledger: 42 }),
    (error) => String(error).includes('timeout'),
    'accepted-hash',
  );
  assert.equal(submissions, 1);
  assert.deepEqual(result, { txHash: 'accepted-hash', ledger: 42 });
});

test('stops for operator reconciliation when a timed-out submission cannot be found', async () => {
  let submissions = 0;
  await assert.rejects(submitExactlyOnceOnTimeout(
    async () => { submissions += 1; throw new Error('ETIMEDOUT'); },
    async () => null,
    (error) => String(error).includes('ETIMEDOUT'),
    'unknown-hash',
  ), SubmissionOutcomeUnknownError);
  assert.equal(submissions, 1);
});

test('records one bounded provider switch for a submission and none for a primary-only success', async () => {
  const metric = 'stellar_submission_provider_switches_total';
  const lookup = createSubmissionStatusLookup(async (hash, onFallback) => {
    if (hash === 'fallback-hash') onFallback();
    return { hash, status: 'SUCCESS' };
  }, recordSubmissionProviderSwitch);

  assert.deepEqual(await lookup('primary-hash'), { hash: 'primary-hash', status: 'SUCCESS' });
  assert.ok(!(await agentMetricsRegistry.metrics()).includes(`${metric}{`));

  assert.deepEqual(await lookup('fallback-hash'), { hash: 'fallback-hash', status: 'SUCCESS' });
  await lookup('fallback-hash');
  const samples = (await agentMetricsRegistry.metrics()).split('\n').filter((line) => line.startsWith(`${metric}{`));
  assert.deepEqual(samples, [`${metric}{from_provider="primary",to_provider="fallback"} 1`]);
});
