import { test } from 'node:test';
import assert from 'node:assert/strict';
import { processEventForAlerts } from './alertEngine';

test('only active rule and address pairs recover once', async t => {
    const log = t.mock.method(console, 'log', () => {});
    const observe = (address: string, amount: bigint) =>
        processEventForAlerts({ type: 'withdraw', address, amount });
    await observe('A', 10n);
    assert.equal(log.mock.callCount(), 0);
    await observe('A', 250000n);
    await observe('B', 150000n);
    await processEventForAlerts({ type: 'deposit', address: 'A', amount: 1n });
    await observe('A', 150000n);
    await observe('B', 10n);
    await observe('B', 10n);
    await observe('A', 10n);
    const recoveries = log.mock.calls.map(call => String(call.arguments[0]))
        .filter(line => line.startsWith('[RECOVERY]'));
    assert.equal(recoveries.length, 3);
    assert.match(recoveries[0], /TVL_ANOMALY.*amount=150000 address=A/);
    assert.match(recoveries[1], /LARGE_WITHDRAWAL.*address=B/);
    assert.match(recoveries[2], /LARGE_WITHDRAWAL.*address=A/);
});
