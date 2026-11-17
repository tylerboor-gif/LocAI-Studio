// v6.8.7.4 corrective round 2 (Q5): a saved probe result that was never posted is never replaced.
import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { keepUnposted, outboxPath, readOutbox, writeOutbox } from './kit.mjs';

test('an unposted result is moved beside the new one; a posted one is simply replaced', () => {
  const root = mkdtempSync(join(tmpdir(), 'locai-unposted-'));
  try {
    const path = outboxPath(root, 'a'.repeat(40), 'onit-a-checkup');
    assert.equal(keepUnposted(path), null, 'nothing saved yet');
    writeOutbox(path, { state: 'pending', receipt: { n: 1 } });
    const first = keepUnposted(path);
    assert.ok(first?.endsWith('.unposted-1.json') && existsSync(first) && !existsSync(path));
    assert.equal(readOutbox(first).receipt.n, 1, 'the earlier result is intact');
    writeOutbox(path, { state: 'blocked-privacy', receipt: { n: 2 } });
    const second = keepUnposted(path);
    assert.ok(second?.endsWith('.unposted-2.json'), 'each unposted result keeps its own file');
    writeOutbox(path, { state: 'posted', receipt: { n: 3 } });
    assert.equal(keepUnposted(path), null, 'a posted result is on GitHub already');
    assert.equal(readOutbox(path).receipt.n, 3);
  } finally { rmSync(root, { recursive: true, force: true }); }
});
