// v6.8.8.5 session 2 (Gate 0): the focus run. Fixtures only; no date, no network.
//   node --test scripts/probe/ci-focus.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { focusFiles, run } from './probes/ci-focus.mjs';
import { buildReceipt, renderComment } from './receipt.mjs';

const REPO = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const list = JSON.parse(readFileSync(join(REPO, 'scripts/probe/probe-list.json'), 'utf8'));
const workflow = readFileSync(join(REPO, '.github/workflows/sandbox-ci.yml'), 'utf8');

function fixtureRoot() {
  const root = mkdtempSync(join(tmpdir(), 'locai-focus-'));
  for (const f of ['tests/a/one.ts', 'tests/b/two.tsx', 'scripts/x/y.test.mjs', 'src/App.tsx', 'package.json']) {
    mkdirSync(join(root, dirname(f)), { recursive: true }); writeFileSync(join(root, f), '');
  }
  return root;
}

test('focusFiles: accepts existing test paths split by spaces, commas and new lines, once each, without ./', () => {
  const root = fixtureRoot();
  try {
    const r = focusFiles('tests/a/one.ts, ./tests/b/two.tsx\nscripts/x/y.test.mjs  tests/a/one.ts', root);
    assert.deepEqual(r.files, ['tests/a/one.ts', 'tests/b/two.tsx', 'scripts/x/y.test.mjs'], 'files should be deduped, ./ stripped, in order');
    assert.deepEqual(r.rejected, []);
  } finally { rmSync(root, { recursive: true, force: true }); }
});

test('focusFiles: rejects .., non-test paths and missing files, each with a reason', () => {
  const root = fixtureRoot();
  try {
    const r = focusFiles('../tests/a/one.ts tests/../package.json src/App.tsx package.json tests/missing.ts tests/a/one.ts', root);
    assert.deepEqual(r.files, ['tests/a/one.ts']);
    const byFile = Object.fromEntries(r.rejected.map(x => [x.file, x.why]));
    for (const f of ['../tests/a/one.ts', 'tests/../package.json', 'src/App.tsx', 'package.json']) assert.ok(byFile[f], `${f} should be rejected with a reason`);
    assert.match(byFile['tests/missing.ts'], /does not exist/);
    assert.ok(r.rejected.every(x => x.why), 'every rejection carries a reason');
    assert.deepEqual(focusFiles(undefined, root), { files: [], rejected: [] });
  } finally { rmSync(root, { recursive: true, force: true }); }
});

test('run: no focus files fails NO_FOCUS_FILES and the detail says FOCUS RUN', async () => {
  const saved = process.env.LOCAI_FOCUS_FILES; process.env.LOCAI_FOCUS_FILES = '';
  try {
    const r = await run({ root: REPO });
    assert.equal(r.status, 'fail'); assert.equal(r.code, 'NO_FOCUS_FILES');
    assert.match(r.detail.focus, /FOCUS RUN/);
  } finally { if (saved === undefined) delete process.env.LOCAI_FOCUS_FILES; else process.env.LOCAI_FOCUS_FILES = saved; }
});

test('run: only rejected files fails FOCUS_FILES_REJECTED and names them', async () => {
  const saved = process.env.LOCAI_FOCUS_FILES; process.env.LOCAI_FOCUS_FILES = 'src/App.tsx';
  try {
    const r = await run({ root: REPO });
    assert.equal(r.code, 'FOCUS_FILES_REJECTED'); assert.match(r.detail.rejected1, /src\/App\.tsx/);
  } finally { if (saved === undefined) delete process.env.LOCAI_FOCUS_FILES; else process.env.LOCAI_FOCUS_FILES = saved; }
});

test('probe list: sandbox-focus is exactly kit-self-check, ci-typecheck, ci-focus; ci-focus has detail; sandbox-ci lacks ci-focus', () => {
  assert.deepEqual(list.stages['sandbox-focus'], ['kit-self-check', 'ci-typecheck', 'ci-focus']);
  assert.equal(list.probes['ci-focus'].detail, true, 'ci-focus needs detail:true so a failure posts its detail');
  assert.ok(!list.stages['sandbox-ci'].includes('ci-focus'), 'a full sandbox-ci run must never include the focus probe');
});

const identity = { commit: 'a'.repeat(40), tree: 'b'.repeat(40), dirty: false, expectedCommit: 'a'.repeat(40) };
const mac = { macos: '27.2.1', build: '26B131', chip: 'Apple M2 Pro', locaiVersion: '6.8.8', platform: 'darwin' };
const receiptFor = stage => buildReceipt({ identity, stage, probeListSha256: 'c'.repeat(64), mac, results: [{ id: 'ci-typecheck', status: 'pass', code: 'OK' }], startedAt: '2026-11-12T10:00:00.000Z', finishedAt: '2026-11-12T10:05:00.000Z', detailFor: () => true });

test('renderComment: a sandbox-focus receipt says FOCUS RUN, a sandbox-ci receipt does not', () => {
  const focus = renderComment(receiptFor('sandbox-focus'));
  assert.match(focus, /\*\*FOCUS RUN\*\*/, 'a sandbox-focus receipt must carry the FOCUS RUN line');
  assert.ok(!/FOCUS RUN/.test(renderComment(receiptFor('sandbox-ci'))), 'a sandbox-ci receipt must not say FOCUS RUN');
});

test('workflow: last-green lookup reads push runs only; the stage is sandbox-focus only when LOCAI_FOCUS_FILES is set', () => {
  // v6.8.8.6 session 1 close: the run lookup moved from the workflow into scripts/ci-last-failed.mjs (one list, green and failed).
  const lookup = readFileSync(join(REPO, 'scripts/ci-last-failed.mjs'), 'utf8');
  const url = lookup.split('\n').find(l => l.includes('/actions/workflows/sandbox-ci.yml/runs?'));
  assert.ok(url, 'the run-list fetch URL is in scripts/ci-last-failed.mjs');
  assert.ok(!workflow.includes('/actions/workflows/sandbox-ci.yml/runs?'), 'the workflow no longer fetches the run list itself');
  assert.match(url, /[?&]event=push[&`]/, 'the last-green lookup must ask for event=push');
  assert.match(workflow, /LOCAI_FOCUS_FILES: \$\{\{ github\.event_name == 'workflow_dispatch' && inputs\.focus \|\| '' \}\}/);
  assert.match(workflow, /stage=sandbox-ci\n\s+if \[ -n "\$LOCAI_FOCUS_FILES" \]; then\n\s+stage=sandbox-focus/, 'the stage switches to sandbox-focus only inside the LOCAI_FOCUS_FILES check');
  assert.match(workflow, /--stage "\$stage"/);
  assert.match(workflow, /workflow_dispatch:\n\s+inputs:\n\s+focus:/);
});
