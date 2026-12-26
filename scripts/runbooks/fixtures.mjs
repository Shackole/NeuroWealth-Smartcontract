import assert from 'node:assert/strict';
import {mkdtempSync, rmSync, writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {check} from './check.mjs';

const root = mkdtempSync(join(tmpdir(), 'runbooks-'));
try {
  writeFileSync(join(root, 'guide.md'), [
    '## 1. `RPC` down?', '## Retry', '## Retry', '~~~', '# Removed', '~~~'
  ].join('\n'));
  assert.deepEqual(check(root, `
groups:
  - name: examples
    rules:
      - {alert: RPC, annotations: {runbook: "guide.md#1-rpc-down"}}
      - {alert: Retry, annotations: {runbook: "guide.md#retry-1"}}
      - {alert: External, annotations: {runbook_url: "https://example.invalid/#offline"}}
      - {alert: Stale, annotations: {runbook: "guide.md#removed"}}
      - {alert: Lost, annotations: {runbook: "deleted.md"}}
`), ['Stale: guide.md#removed (missing section)', 'Lost: deleted.md (missing file)']);
} finally {
  rmSync(root, {recursive:true});
}
