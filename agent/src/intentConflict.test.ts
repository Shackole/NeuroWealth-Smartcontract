// Focused validation from repository root: cd agent && npx tsx --test src/intentConflict.test.ts
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { buildConfirmation, parseIntent, parseIntentWithRegex } from './intentParser';

test('conflicting actions cannot reach confirmation, but a single follow-up can', async () => {
  const details = { asset: 'XLM', destination: 'fixture', network: 'testnet' };
  for (const message of ['Deposit 25 and withdraw 10', 'withdraw all, then DEPOSIT 100']) {
    for (const intent of [await parseIntent('fixture', message), parseIntentWithRegex(message)]) {
      assert.equal(intent.action, 'clarify');
      assert.ok(intent.clarifyingQuestion);
      assert.equal(intent.amount, undefined);
      assert.equal(buildConfirmation(intent, details, 1000), null);
    }
  }
  const next = buildConfirmation(parseIntentWithRegex('withdraw 10'), details, 2000);
  assert.equal(next?.action, 'withdraw');
  assert.equal(next?.amount, 10);
});
