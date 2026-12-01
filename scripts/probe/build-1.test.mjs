// v6.8.8.4 session 5 — probe stage `build-1`, the repository job's path below the page. Pure classifier tests with synthetic
// rows ($0, no GitHub, no dialog): every code is reachable, the first failure wins in order, the CI step's codes, and the list
// entry. The end-to-end run against the publisher stand-in is tests/work-queue/v6884-session5-build-1.ts.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as build1 from './probes/build-1.mjs';
import { build1Verdict, ciCode, BUILD_1_CODES, REHEARSAL_DIR, BUILD_1_WAIT_MS } from './probes/build-1.mjs';
import { loadProbeList, probeListProblems, KIT_ROOT } from './kit.mjs';

const ok = { staged: true, copyMatchesCommit: true, originIsLocai: true, detached: false, branchOnGithub: true, localAhead: false, githubHasMore: false, jobBranchExists: false,
  granted: true, changeWritten: true, ciCode: null, draftOpened: true, readbackDraft: true, readbackHead: true, readbackCommit: true, readbackTarget: true };
const v = m => { const r = build1Verdict({ ...ok, ...m }); return [r.status, r.code]; };

test('build1Verdict: a clean row passes with REACHED_THE_DRAFT', () => {
  assert.deepEqual(v({}), ['pass', 'REACHED_THE_DRAFT']);
});

test('build1Verdict: PROBE_ERROR is reachable and wins over every other failure', () => {
  assert.deepEqual(v({ probeError: true }), ['fail', 'PROBE_ERROR']);
  const all = { staged: false, copyMatchesCommit: false, originIsLocai: false, detached: true, notConnected: true, branchOnGithub: false, localAhead: true, githubHasMore: true,
    jobBranchExists: true, granted: false, grantDeclined: true, changeWritten: false, ciCode: 'CI_RED', draftOpened: false, draftDeclined: true, readbackDraft: false };
  assert.equal(build1Verdict({ ...ok, ...all, probeError: true }).code, 'PROBE_ERROR');
  for (const p of Object.entries(all)) assert.equal(build1Verdict({ ...ok, [p[0]]: p[1], probeError: true }).code, 'PROBE_ERROR', p[0]);
  assert.ok(BUILD_1_CODES.includes('PROBE_ERROR'));
});

test('build1Verdict: every failing code, in order', () => {
  assert.deepEqual(v({ staged: false }), ['fail', 'STAGE_FAILED']);
  assert.deepEqual(v({ staged: undefined }), ['fail', 'STAGE_FAILED']);
  assert.deepEqual(v({ copyMatchesCommit: false }), ['fail', 'STAGED_COPY_NOT_THE_COMMIT']);
  assert.deepEqual(v({ originIsLocai: false }), ['fail', 'ORIGIN_NOT_LOCAI']);
  assert.deepEqual(v({ detached: true }), ['fail', 'DETACHED_HEAD']);
  assert.deepEqual(v({ notConnected: true }), ['not-run', 'NOT_CONNECTED']);
  assert.deepEqual(v({ branchOnGithub: false }), ['fail', 'BRANCH_NOT_ON_GITHUB']);
  assert.deepEqual(v({ localAhead: true }), ['fail', 'LOCAL_AHEAD_OF_GITHUB']);
  assert.deepEqual(v({ githubHasMore: true }), ['fail', 'GITHUB_HAS_MORE']);
  assert.deepEqual(v({ jobBranchExists: true }), ['fail', 'JOB_BRANCH_EXISTS']);
  assert.deepEqual(v({ granted: false, grantDeclined: true }), ['fail', 'GRANT_DECLINED']);
  assert.deepEqual(v({ granted: false }), ['fail', 'GRANT_REFUSED']);
  assert.deepEqual(v({ changeWritten: false }), ['fail', 'CHANGE_REFUSED']);
  assert.deepEqual(v({ ciCode: 'CI_RED' }), ['fail', 'CI_RED']);
  assert.deepEqual(v({ ciCode: 'NOT_CONNECTED' }), ['not-run', 'NOT_CONNECTED'], 'a CI read that is not connected is not-run');
  assert.deepEqual(v({ draftOpened: false, draftDeclined: true }), ['fail', 'DRAFT_DECLINED']);
  assert.deepEqual(v({ draftOpened: false }), ['fail', 'DRAFT_REFUSED']);
  for (const k of ['readbackDraft', 'readbackHead', 'readbackCommit', 'readbackTarget']) assert.deepEqual(v({ [k]: false }), ['fail', 'DRAFT_READBACK_MISMATCH'], k);
  assert.deepEqual(v({ readbackDraft: undefined }), ['fail', 'DRAFT_READBACK_MISMATCH']);
});

test('build1Verdict: the first failure is the one named, down the whole order', () => {
  const order = [
    ['PROBE_ERROR', { probeError: true }], ['STAGE_FAILED', { staged: false }], ['STAGED_COPY_NOT_THE_COMMIT', { copyMatchesCommit: false }], ['ORIGIN_NOT_LOCAI', { originIsLocai: false }],
    ['DETACHED_HEAD', { detached: true }], ['NOT_CONNECTED', { notConnected: true }], ['BRANCH_NOT_ON_GITHUB', { branchOnGithub: false }],
    ['LOCAL_AHEAD_OF_GITHUB', { localAhead: true }], ['GITHUB_HAS_MORE', { githubHasMore: true }], ['JOB_BRANCH_EXISTS', { jobBranchExists: true }],
    ['GRANT_DECLINED', { granted: false, grantDeclined: true }], ['CHANGE_REFUSED', { changeWritten: false }], ['CI_RED', { ciCode: 'CI_RED' }],
    ['DRAFT_DECLINED', { draftOpened: false, draftDeclined: true }], ['DRAFT_READBACK_MISMATCH', { readbackHead: false }],
  ];
  for (let i = 0; i < order.length; i++) {
    const rest = Object.assign({}, ...order.slice(i).map(([, p]) => p));
    assert.equal(build1Verdict({ ...ok, ...rest }).code, order[i][0], 'with every later failure also present');
  }
  assert.equal(build1Verdict({ ...ok, granted: false }).code, 'GRANT_REFUSED');
  assert.equal(build1Verdict({ ...ok, granted: false, changeWritten: false, ciCode: 'CI_RED' }).code, 'GRANT_REFUSED', 'a refused grant is named before the change');
  assert.equal(build1Verdict({ ...ok, draftOpened: false, readbackDraft: false }).code, 'DRAFT_REFUSED');
});

test('ciCode: the CI step names push, read access, connection, evidence and each run state', () => {
  assert.equal(ciCode(undefined, 'none'), 'CI_READ_FAILED');
  assert.equal(ciCode({ passed: false, target: 'ci:push', inconclusive: 'unavailable' }, 'none'), 'PUSH_FAILED');
  assert.equal(ciCode({ passed: false, target: 'ci:abc', fault: 'forbidden' }, 'none'), 'ACTIONS_NOT_READABLE');
  assert.equal(ciCode({ passed: false, target: 'ci:abc', fault: 'private' }, 'none'), 'ACTIONS_NOT_READABLE');
  assert.equal(ciCode({ passed: false, target: 'ci:abc', fault: 'auth' }, 'none'), 'NOT_CONNECTED');
  assert.equal(ciCode({ passed: false, target: 'ci:abc', fault: 'not_connected' }, 'none'), 'NOT_CONNECTED');
  assert.equal(ciCode({ passed: false, target: 'ci:abc', fault: 'offline' }, 'none'), 'CI_READ_FAILED');
  assert.equal(ciCode({ passed: false, target: 'ci:abc', fault: 'rate_limited' }, 'green'), 'CI_READ_FAILED', 'any other fault is a failed read, whatever the last verdict');
  assert.equal(ciCode({ passed: true, target: 'ci:abc' }, 'green'), null);
  assert.equal(ciCode({ passed: false, target: 'ci:abc' }, 'red'), 'CI_RED');
  assert.equal(ciCode({ passed: false, target: 'ci:abc' }, 'evidence-missing'), 'CI_EVIDENCE_MISSING');
  assert.equal(ciCode({ passed: false, target: 'ci:abc' }, 'cancelled'), 'CI_CANCELLED');
  assert.equal(ciCode({ passed: false, target: 'ci:abc' }, 'running'), 'CI_STILL_RUNNING');
  assert.equal(ciCode({ passed: false, target: 'ci:abc' }, 'none'), 'NO_CI_RUN');
  assert.equal(ciCode({ passed: true, target: 'ci:abc' }, 'red'), 'CI_RED', 'a verdict that is not green is never a pass');
  assert.equal(ciCode({ passed: false, target: 'ci:abc' }, 'green'), 'CI_READ_FAILED', 'green without passed is unexplained, not a pass');
  assert.equal(ciCode({ passed: false, target: 'ci:abc' }, 'something-new'), 'CI_READ_FAILED');
});

test('every code in BUILD_1_CODES is reachable, and nothing outside it is produced', () => {
  const seen = new Set();
  const take = r => { seen.add(r.code); return r; };
  const rows = [{ probeError: true }, { staged: false }, { copyMatchesCommit: false }, { originIsLocai: false }, { detached: true }, { notConnected: true }, { branchOnGithub: false }, { localAhead: true },
    { githubHasMore: true }, { jobBranchExists: true }, { granted: false, grantDeclined: true }, { granted: false }, { changeWritten: false }, { draftOpened: false, draftDeclined: true },
    { draftOpened: false }, { readbackCommit: false }, {}];
  for (const p of rows) take(build1Verdict({ ...ok, ...p }));
  const cis = [[undefined, 'none'], [{ passed: false, target: 'ci:push' }, 'none'], [{ passed: false, fault: 'forbidden' }, 'none'], [{ passed: false, fault: 'auth' }, 'none'], [{ passed: false, fault: 'x' }, 'none'],
    [{ passed: false }, 'red'], [{ passed: false }, 'evidence-missing'], [{ passed: false }, 'cancelled'], [{ passed: false }, 'running'], [{ passed: false }, 'none']];
  for (const [ci, verdict] of cis) { const c = ciCode(ci, verdict); assert.ok(c); take(build1Verdict({ ...ok, ciCode: c })); }
  for (const code of BUILD_1_CODES) assert.ok(seen.has(code), 'unreachable: ' + code);
  for (const code of seen) assert.ok(BUILD_1_CODES.includes(code), 'undeclared: ' + code);
  assert.ok(BUILD_1_CODES.every(c => /^[A-Z0-9_]{1,64}$/.test(c)), 'every code passes the receipt\'s code pattern');
  assert.equal(new Set(BUILD_1_CODES).size, BUILD_1_CODES.length);
  assert.ok(Object.isFrozen(BUILD_1_CODES));
  assert.equal(build1Verdict(ok).status, 'pass');
});

test('constants: the rehearsal folder is under the build contract, the wait covers a 30 minute VM run', () => {
  assert.equal(REHEARSAL_DIR, 'docs/build-contract/v6.8.8.4/rehearsal/');
  assert.ok(BUILD_1_WAIT_MS >= 30 * 60_000);
});

test('build-1 is a listed probe, in its own stage, a darwin module with a declared dirty-folder allowance', () => {
  const { list } = loadProbeList(KIT_ROOT);
  assert.deepEqual(probeListProblems(list), []);
  assert.deepEqual(list.stages['build-1'], ['kit-self-check', 'build-1']);
  const def = list.probes['build-1'];
  assert.deepEqual([def.kind, def.module, def.platform], ['module', 'scripts/probe/probes/build-1.mjs', 'darwin']);
  assert.ok(def.timeoutSec * 1000 > BUILD_1_WAIT_MS, 'the probe timeout outlasts the CI wait');
  assert.deepEqual(list.stageAllowances['build-1'], ['DIRTY_TREE']);
  assert.equal(typeof build1.run, 'function');
});
