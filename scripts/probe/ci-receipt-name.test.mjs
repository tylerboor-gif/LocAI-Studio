// v6.8.8.9 session 10: sandbox-ci finds the receipt the kit wrote. Cause (runs 50549466179 and 50551641992): session 9 gave each run
// its own receipt file (kit.mjs outboxPath: <commit>-<stage>-<stamp>.json) while the workflow still looked for <commit>-<stage>.json,
// so a VALID receipt with 0 fail read as "No receipt was produced" and the run went red. The workflow's own lookup lines are run
// here in bash against files named by the kit's own outboxPath. No network, no Mac. $0.
import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, readFileSync, writeFileSync, utimesSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { spawnSync } from 'node:child_process';
import { outboxPath } from './kit.mjs';

const REPO = join(dirname(new URL(import.meta.url).pathname), '..', '..');
const workflow = readFileSync(join(REPO, '.github/workflows/sandbox-ci.yml'), 'utf8');
const lookup = workflow.split('\n').filter((l) => /^\s*(box=|\[ -n "\$box" \] \|\| box=)/.test(l)).map((l) => l.trim()).join('\n');
const find = (root, sha, stage) => spawnSync('bash', ['-c', `cd "${root}"; sha=${sha}; stage=${stage}; ${lookup}; echo "$box"`], { encoding: 'utf8' }).stdout.trim();

test('the workflow takes the newest stamped receipt for its commit and stage, else the older unstamped name', () => {
  assert.equal(lookup.split('\n').length, 2, `the workflow's two lookup lines: ${lookup}`);
  const root = mkdtempSync(join(tmpdir(), 'locai-ci-receipt-'));
  try {
    const sha = 'a'.repeat(40), other = 'b'.repeat(40);
    mkdirSync(join(root, '.locai', 'probe', 'outbox'), { recursive: true });
    assert.equal(find(root, sha, 'sandbox-ci'), `.locai/probe/outbox/${sha}-sandbox-ci.json`, 'none written: the older name (and then "No receipt was produced")');
    const older = outboxPath(root, sha, 'sandbox-ci', '2026-12-19T22:00:00.000Z'), newer = outboxPath(root, sha, 'sandbox-ci', '2026-12-19T23:00:00.000Z');
    for (const [f, t] of [[older, 1_000], [newer, 2_000], [outboxPath(root, other, 'sandbox-ci', '2026-12-19T23:30:00.000Z'), 3_000], [outboxPath(root, sha, 'sandbox-focus', '2026-12-19T23:30:00.000Z'), 3_000]]) { writeFileSync(f, '{}'); utimesSync(f, t, t); }
    assert.notEqual(newer, older); assert.match(newer, /-sandbox-ci-\d/, 'the kit stamps its receipts');
    assert.equal(join(root, find(root, sha, 'sandbox-ci')), newer, 'this commit and stage, the newest; never another commit or stage');
    assert.equal(join(root, find(root, sha, 'sandbox-focus')), outboxPath(root, sha, 'sandbox-focus', '2026-12-19T23:30:00.000Z'));
  } finally { rmSync(root, { recursive: true, force: true }); }
});
