// v6.8.8.4 Gate C (C3) — probe stage `build-0`, the free rehearsal of the Hub's repository job on Ty's own folder, against a
// scratch git repository that is DIRTY (an uncommitted edit, an untracked file, an ignored file) and a stand-in GitHub that can
// only answer GETs. Verdict codes, the pure helpers, the read-only guard, the old-copy-differs finding, numbers and booleans
// only, and the list entry. (The kit's DIRTY_TREE allowance is tested in probe.test.mjs.)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, rmSync, writeFileSync, readdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import * as build0 from './probes/build-0.mjs';
import { build0Verdict, compareFiles, readOnly, BUILD_0_CODES, run } from './probes/build-0.mjs';
import { sanitizeResult } from './receipt.mjs';
import { loadProbeList, probeListProblems, KIT_ROOT } from './kit.mjs';
import { GitHubFault, REPOSITORY } from '../github/service.mjs';

const ORIGIN = 'https://github.com/' + REPOSITORY + '.git';
function dirtyRepo({ origin = ORIGIN, detach = false, commits = 1 } = {}) {
  const dir = mkdtempSync(join(tmpdir(), 'locai-build0-test-'));
  const git = (...a) => { const r = spawnSync('git', ['-c', 'core.hooksPath=/dev/null', ...a], { cwd: dir, encoding: 'utf8' }); assert.equal(r.status, 0, r.stderr); return r.stdout.trim(); };
  git('init', '-q', '-b', 'main'); git('config', 'user.email', 't@localhost'); git('config', 'user.name', 'T'); git('config', 'commit.gpgsign', 'false');
  writeFileSync(join(dir, 'package.json'), JSON.stringify({ name: 'x', version: '1.0.0' }));
  mkdirSync(join(dir, 'src')); writeFileSync(join(dir, 'src/a.js'), 'export const a = 1;\n'); writeFileSync(join(dir, '.gitignore'), '*.log\n');
  git('add', '-A'); git('commit', '-q', '-m', 'one');
  const first = git('rev-parse', 'HEAD');
  for (let i = 1; i < commits; i++) { writeFileSync(join(dir, 'src/a.js'), `export const a = ${i + 1};\n`); git('commit', '-q', '-am', 'more'); }
  if (origin) git('remote', 'add', 'origin', origin);
  if (detach) git('checkout', '-q', '--detach');
  const head = git('rev-parse', 'HEAD');
  // Dirty AFTER the commit: the folder Ty works in.
  writeFileSync(join(dir, 'src/a.js'), 'export const a = "edited, not committed";\n'); writeFileSync(join(dir, 'scratch.txt'), 'untracked'); writeFileSync(join(dir, 'debug.log'), 'ignored');
  return { dir, git, head, first, status: () => git('status', '--porcelain', '--ignored'), cleanup: () => rmSync(dir, { recursive: true, force: true }) };
}
/** A GitHub that answers only GETs: the branch tip, and whether the job branch exists. */
function standIn(r, { tip = r.head, branchGone = false, jobBranch = null, fail = null } = {}) {
  const seen = [];
  const service = {
    request: async (method, path) => {
      seen.push(method + ' ' + path);
      if (method !== 'GET') throw new Error('stand-in GitHub was asked to write: ' + method + ' ' + path);
      if (fail) throw fail;
      if (/^\/git\/ref\/heads\/locai\/job-/.test(path)) { if (jobBranch) return { object: { sha: jobBranch } }; throw new GitHubFault('private', 404); }
      if (/^\/git\/ref\/heads\//.test(path)) { if (branchGone) throw new GitHubFault('private', 404); return { object: { sha: tip } }; }
      throw new Error('unexpected ' + path);
    },
    pages: async () => [], detail: async () => { throw new Error('no issue'); },
  };
  return { service, seen };
}
const numbersAndFlags = m => Object.values(m).every(v => typeof v === 'number' || typeof v === 'boolean');

test('build0Verdict: every code, first failure first', () => {
  const ok = { staged: true, copyMatchesCommit: true, canaryInsideAllowed: true, canaryOutsideRefused: true, originIsLocai: true, detached: false, branchOnGithub: true, localAhead: false, githubHasMore: false, jobBranchExists: false, reachedGrantDialog: true };
  const v = m => { const r = build0Verdict({ ...ok, ...m }); return [r.status, r.code]; };
  assert.deepEqual(v({}), ['pass', 'REACHED_THE_GRANT_DIALOG']);
  assert.deepEqual(v({ staged: false }), ['fail', 'STAGE_FAILED']);
  assert.deepEqual(v({ copyMatchesCommit: false }), ['fail', 'STAGED_COPY_NOT_THE_COMMIT']);
  assert.deepEqual(v({ canaryInsideAllowed: false }), ['fail', 'PATH_OUTSIDE_ALLOWED']);
  assert.deepEqual(v({ canaryOutsideRefused: false }), ['fail', 'PATH_OUTSIDE_ALLOWED']);
  assert.deepEqual(v({ originIsLocai: false }), ['fail', 'ORIGIN_NOT_LOCAI']);
  assert.deepEqual(v({ detached: true }), ['fail', 'DETACHED_HEAD']);
  assert.deepEqual(v({ notConnected: true }), ['not-run', 'NOT_CONNECTED']);
  assert.deepEqual(v({ branchOnGithub: false }), ['fail', 'BRANCH_NOT_ON_GITHUB']);
  assert.deepEqual(v({ localAhead: true }), ['fail', 'LOCAL_AHEAD_OF_GITHUB']);
  assert.deepEqual(v({ githubHasMore: true }), ['fail', 'GITHUB_HAS_MORE']);
  assert.deepEqual(v({ jobBranchExists: true }), ['fail', 'JOB_BRANCH_EXISTS']);
  assert.deepEqual(v({ reachedGrantDialog: false }), ['fail', 'GRANT_NOT_REACHED']);
  assert.deepEqual(v({ staged: false, copyMatchesCommit: false, detached: true }), ['fail', 'STAGE_FAILED'], 'the first failure is the one named');
  for (const code of ['REACHED_THE_GRANT_DIALOG', 'STAGE_FAILED', 'STAGED_COPY_NOT_THE_COMMIT', 'PATH_OUTSIDE_ALLOWED', 'BRANCH_NOT_ON_GITHUB', 'LOCAL_AHEAD_OF_GITHUB', 'DETACHED_HEAD', 'ORIGIN_NOT_LOCAI', 'JOB_BRANCH_EXISTS', 'NOT_CONNECTED']) assert.ok(BUILD_0_CODES.includes(code), code);
  assert.ok(BUILD_0_CODES.every(c => /^[A-Z0-9_]{1,64}$/.test(c)), 'every code passes the receipt\'s code pattern');
});

test('compareFiles counts extra, changed and missing files', () => {
  const h = x => ({ hash: x });
  assert.deepEqual(compareFiles({ a: h(1), b: h(2) }, { a: h(1), b: h(2) }), { extra: 0, changed: 0, missing: 0, matches: true });
  assert.deepEqual(compareFiles({ a: h(1), b: h(9), x: h(3), y: h(4) }, { a: h(1), b: h(2), z: h(5) }), { extra: 2, changed: 1, missing: 1, matches: false });
  assert.equal(compareFiles({}, {}).matches, true);
  assert.equal(compareFiles({}, { a: h(1) }).missing, 1);
});

test('readOnly lets GETs through and refuses every write before it is sent', async () => {
  const sent = [];
  const svc = readOnly({ request: async (m, p) => { sent.push(m + ' ' + p); return { ok: true }; }, pages: async () => [], detail: async () => ({}) });
  assert.deepEqual(await svc.request('GET', '/git/ref/heads/x'), { ok: true });
  for (const m of ['POST', 'PATCH', 'PUT', 'DELETE']) await assert.rejects(() => svc.request(m, '/git/refs'), e => e.code === 'invalid');
  assert.deepEqual(sent, ['GET /git/ref/heads/x'], 'no write reached the underlying service');
});

test('run on a dirty folder reaches the grant dialog, saves no grant, and names the old copy as different', async () => {
  const leftover = () => readdirSync(tmpdir()).filter(n => n.startsWith('locai-build-0-')).length;
  const r = dirtyRepo(); const before = r.status(), temps = leftover();
  try {
    const { service, seen } = standIn(r);
    const result = await run({ root: r.dir, githubService: service });
    assert.deepEqual([result.status, result.code], ['pass', 'REACHED_THE_GRANT_DIALOG'], JSON.stringify(result.metrics));
    const m = result.metrics;
    assert.equal(m.reachedGrantDialog, true); assert.equal(m.grantSaved, false, 'the stand-in stops the grant at its dialog: nothing is saved');
    assert.equal(m.copyMatchesCommit, true, 'the job\'s copy is the commit');
    assert.equal(m.oldCopyMatchesCommit, false, 'the old folder copy is not the commit: the cause of attempt 3');
    assert.ok(m.oldCopyExtraFiles >= 1 && m.oldCopyChangedFiles >= 1, `extra ${m.oldCopyExtraFiles}, changed ${m.oldCopyChangedFiles}`);
    assert.equal(m.oldCopyMissingFiles, 0);
    assert.deepEqual([m.uncommittedFiles, m.untrackedFiles, m.ignoredFiles], [1, 1, 1], 'the dirty counts are reported');
    assert.equal(m.copiedNotTracked, 0); assert.equal(m.trackedNotCopied, 0); assert.equal(m.trackedFiles, 3);
    assert.equal(m.copyRecordsCommit, true); assert.equal(m.canaryInsideAllowed, true); assert.equal(m.canaryOutsideRefused, true);
    assert.equal(m.originIsLocai, true); assert.equal(m.detached, false); assert.equal(m.branchOnGithub, true); assert.equal(m.localAhead, false); assert.equal(m.githubHasMore, false); assert.equal(m.jobBranchExists, false);
    // Counts, true/false only: no path, branch name or SHA.
    assert.ok(numbersAndFlags(m), JSON.stringify(m));
    const flat = JSON.stringify(result);
    for (const leak of ['scratch.txt', 'debug.log', 'a.js', r.head, r.dir]) assert.ok(!flat.includes(leak), leak);
    assert.ok(Object.keys(m).length <= 64);
    const clean = sanitizeResult('build-0', result);
    assert.deepEqual(clean.metrics, m, 'the receipt keeps every metric');
    assert.deepEqual([clean.status, clean.code], ['pass', 'REACHED_THE_GRANT_DIALOG']);
    assert.ok(seen.every(s => s.startsWith('GET ')), 'GETs only: ' + seen.join(', '));
    assert.ok(seen.some(s => /\/git\/ref\/heads\/main$/.test(s)) && seen.some(s => /\/git\/ref\/heads\/locai\/job-/.test(s)), 'it read the branch and the job branch');
    // The folder is untouched, and nothing it made is left in the temp folder.
    assert.equal(r.status(), before, 'the folder is exactly as it was');
    assert.equal(leftover(), temps, 'its temporary folders are removed');
  } finally { r.cleanup(); }
});

test('run names the branch relation: not on GitHub, local ahead, GitHub has more, a job branch that exists', async () => {
  const code = async (r, opts, ctxExtra = {}) => (await run({ root: r.dir, githubService: standIn(r, opts).service, ...ctxExtra })).code;
  let r = dirtyRepo({ commits: 2 });
  try {
    assert.equal(await code(r, { branchGone: true }), 'BRANCH_NOT_ON_GITHUB');
    assert.equal(await code(r, { tip: r.first }), 'LOCAL_AHEAD_OF_GITHUB', 'GitHub is an ancestor of HEAD');
    assert.equal(await code(r, { tip: 'f'.repeat(40) }), 'GITHUB_HAS_MORE', 'a tip this folder does not have');
    assert.equal(await code(r, { jobBranch: r.head }), 'JOB_BRANCH_EXISTS');
    assert.equal(await code(r, { fail: new GitHubFault('not_connected', 401) }), 'NOT_CONNECTED');
    assert.equal(await code(r, { fail: new GitHubFault('offline', 503) }), 'NOT_CONNECTED', 'GitHub unreachable is not a verdict about the folder');
  } finally { r.cleanup(); }
  r = dirtyRepo({ origin: 'https://github.com/someone/else.git' });
  try { assert.equal(await code(r), 'ORIGIN_NOT_LOCAI'); } finally { r.cleanup(); }
  r = dirtyRepo({ detach: true });
  try { assert.equal(await code(r), 'DETACHED_HEAD'); } finally { r.cleanup(); }
});

test('run on a folder that is not a git checkout fails to stage with a code, never throws', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'locai-build0-nogit-'));
  try {
    writeFileSync(join(dir, 'package.json'), '{"name":"x","version":"1.0.0"}');
    const result = await run({ root: dir, githubService: standIn({ head: 'a'.repeat(40) }).service });
    assert.deepEqual([result.status, result.code], ['fail', 'STAGE_FAILED']);
    assert.ok(numbersAndFlags(result.metrics));
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test('build-0 is a listed probe, in its own stage, with a declared dirty-folder allowance', () => {
  const { list } = loadProbeList(KIT_ROOT);
  assert.deepEqual(probeListProblems(list), []);
  assert.deepEqual(list.stages['build-0'], ['kit-self-check', 'build-0']);
  const def = list.probes['build-0'];
  assert.deepEqual([def.kind, def.module, def.platform], ['module', 'scripts/probe/probes/build-0.mjs', 'any']);
  assert.ok(def.timeoutSec >= 120 && def.timeoutSec <= 900);
  assert.deepEqual(list.stageAllowances, { 'build-0': ['DIRTY_TREE'], 'build-1': ['DIRTY_TREE'] }, 'the only stages excused from a clean folder');
  assert.equal(typeof build0.run, 'function');
});
