// v6.8.8.6 Gate 0 (item 1): which finished run, and which failed test files, the next lane carries.   node --test scripts/ci-last-failed.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { FINISHED, pickFinishedRun, failedFilesOf, baseCandidates, baseOf, coversBranch } from './ci-last-failed.mjs';

const run = (id, created_at, status, conclusion) => ({ id, created_at, status, conclusion });

test('FINISHED is success, failure and timed_out', () => {
  assert.deepEqual([...FINISHED].sort(), ['failure', 'success', 'timed_out']);
});

test('pickFinishedRun skips the current run, cancelled, skipped and in-progress runs, and picks the newest finished', () => {
  const runs = [
    run(5, '2026-12-04T05:00:00Z', 'in_progress', null),
    run(4, '2026-12-04T04:00:00Z', 'completed', 'cancelled'),
    run(3, '2026-12-04T03:00:00Z', 'completed', 'skipped'),
    run(9, '2026-12-04T02:30:00Z', 'completed', 'failure'),
    run(2, '2026-12-04T02:00:00Z', 'completed', 'success'),
    run(1, '2026-12-04T01:00:00Z', 'completed', 'timed_out'),
  ];
  assert.equal(pickFinishedRun(runs, 9).id, 2, 'the current run id is skipped');
  assert.equal(pickFinishedRun(runs, '7').id, 9, 'newest by created_at among finished');
  assert.equal(pickFinishedRun([runs[4], runs[5]], null).id, 2);
  assert.equal(pickFinishedRun([run(1, 'x', 'completed', 'timed_out')], null).id, 1);
});

test('pickFinishedRun is null when none finished', () => {
  assert.equal(pickFinishedRun([], 1), null);
  assert.equal(pickFinishedRun(undefined, 1), null);
  assert.equal(pickFinishedRun([run(1, 'a', 'completed', 'cancelled'), run(2, 'b', 'queued', null), run(3, 'c', 'completed', 'success')], 3), null);
});

test('failedFilesOf: union of the lane list and the receipt fail details, fail results only, tests only, sorted, once each', () => {
  const failedList = { files: ['tests/b/two.ts', 'tests/a/one.tsx', 'src/not-a-test.ts', 'scripts/x.test.mjs', 'tests/a/one.tsx'] };
  const receipt = { results: [
    { id: 'ci', status: 'fail', detail: { fail1: 'tests/a/one.tsx', fail2: 'tests/c/three.ts', fail3: 'src/utils/x.ts', fail1Msg: 'tests/z/ignored.ts', verdict: 'tests/y/ignored.ts' } },
    { id: 'other', status: 'pass', detail: { fail1: 'tests/p/passing-step.ts' } },
    { id: 'nr', status: 'notrun', detail: { fail1: 'tests/q/notrun.ts' } },
    { id: 'nodetail', status: 'fail' },
  ] };
  assert.deepEqual(failedFilesOf({ failedList, receipt }), ['scripts/x.test.mjs', 'tests/a/one.tsx', 'tests/b/two.ts', 'tests/c/three.ts']);
  assert.deepEqual(failedFilesOf({ receipt }), ['tests/a/one.tsx', 'tests/c/three.ts']);
  assert.deepEqual(failedFilesOf({ failedList: { files: ['tests/b/two.ts'] } }), ['tests/b/two.ts']);
});

test('failedFilesOf: empty inputs give []', () => {
  assert.deepEqual(failedFilesOf(), []);
  assert.deepEqual(failedFilesOf({ failedList: null, receipt: null }), []);
  assert.deepEqual(failedFilesOf({ failedList: { files: [] }, receipt: { results: [] } }), []);
});

test('baseCandidates: finished runs (success, failure, timed_out), not the current run, newest first, at most max (default 5)', () => {
  const r = (id, at, status = 'completed', conclusion = 'success') => ({ id, created_at: at, status, conclusion });
  const runs = [r(1, '2026-12-01'), r(2, '2026-12-05'), r(3, '2026-12-04', 'completed', 'failure'), r(4, '2026-12-03', 'queued', null), r(5, '2026-12-02', 'completed', 'cancelled'), r(6, '2026-12-06'), r(7, '2026-11-30', 'completed', 'timed_out'), r(8, '2026-11-29'), r(9, '2026-11-28', 'completed', 'skipped'), r(10, '2026-11-27')];
  assert.deepEqual(baseCandidates(runs, 6).map(x => x.id), [2, 3, 1, 7, 8], 'the current run is skipped, failure and timed_out count, cancelled, skipped and queued do not, and five are kept');
  assert.deepEqual(baseCandidates(runs, '2').map(x => x.id).slice(0, 2), [6, 3], 'a string current id matches');
  assert.deepEqual(baseCandidates(runs, null, 2).map(x => x.id), [6, 2], 'max limits the count');
  assert.deepEqual(baseCandidates(runs, null, 20).map(x => x.id), [6, 2, 3, 1, 7, 8, 10], 'every finished run, newest first, none that is cancelled, skipped or unfinished');
  assert.deepEqual(baseCandidates([r(3, 'a', 'completed', 'cancelled'), r(4, 'b', 'queued', null), r(5, 'c', 'in_progress', null)], null), [], 'nothing finished gives none');
  assert.deepEqual(baseCandidates([r(3, 'a', 'completed', 'failure')], null).map(x => x.id), [3], 'a red run alone is a candidate (it was not, as a green-only list)');
  assert.deepEqual(baseCandidates([], 1), []);
  assert.deepEqual(baseCandidates(undefined, 1), []);
});

test('baseOf: the 12-12 pair, a red run whose lane covered the branch is a base and carries its failed file; the fix plans from it', () => {
  const red = { id: 48997211178, head_sha: '4cfb62c3' + '0'.repeat(32), status: 'completed', conclusion: 'failure', created_at: '2026-12-12T10:00:00Z' };
  const fix = { id: 48997999999, head_sha: 'aa852729' + '0'.repeat(32), status: 'completed', conclusion: 'success', created_at: '2026-12-12T11:00:00Z' };
  const keptRed = { failedList: { covers: true, files: ['tests/live-session/some-made-up.ts'] } };
  const b = baseOf(red, keptRed);
  assert.equal(b.base, true, 'a red run whose quick lane completed and covered the branch is a base');
  assert.deepEqual(b.carry, ['tests/live-session/some-made-up.ts'], 'its failed file runs again');
  assert.equal(b.why, null, 'a base has no reason against it');
  // The fix commit's run: the newest candidate before it is the red run, and it is picked as the base.
  const candidates = baseCandidates([fix, red], fix.id);
  assert.deepEqual(candidates.map(x => x.id), [red.id], 'the red run is a candidate for the fix commit');
  assert.equal(candidates[0].head_sha, red.head_sha, 'the fix would plan from 4cfb62c3');
  assert.equal(baseOf(candidates[0], keptRed).base, true, 'and that candidate is accepted as the base');
});

test('baseOf: a green run that covered the branch is a base and carries nothing', () => {
  const b = baseOf({ id: 1, conclusion: 'success' }, { failedList: { covers: true, files: ['tests/a/stale.ts'] } });
  assert.equal(b.base, true, 'covered the branch');
  assert.deepEqual(b.carry, [], 'a green run has nothing to run again, even if a stale list were kept');
});

test('baseOf: a timed_out run that covered the branch is a base and carries its failed files, receipt included', () => {
  const kept = { failedList: { covers: true, files: ['tests/b/two.ts'] }, receipt: { results: [{ id: 'ci', status: 'fail', detail: { fail1: 'tests/a/one.tsx' } }] } };
  const b = baseOf({ id: 2, conclusion: 'timed_out' }, kept);
  assert.equal(b.base, true, 'covered the branch');
  assert.deepEqual(b.carry, ['tests/a/one.tsx', 'tests/b/two.ts'], 'not green, so both the lane list and the receipt failures are carried');
});

test('baseOf: a lane that covered only its own push is not a base', () => {
  for (const run of [{ conclusion: 'success' }, { conclusion: 'failure' }]) {
    const b = baseOf(run, { failedList: { covers: false, files: ['tests/a/one.ts'] } });
    assert.equal(b.base, false, `${run.conclusion}: covers false means the lane did not cover the branch`);
    assert.equal(b.why, 'its lane covered only its own push');
    assert.deepEqual(b.carry, [], 'a non-base carries nothing');
  }
});

test('baseOf: no failed list means the quick lane did not complete', () => {
  for (const kept of [{}, { receipt: { results: [] } }, { failedList: null }]) {
    const b = baseOf({ conclusion: 'failure' }, kept);
    assert.equal(b.base, false, 'without the lane\'s list there is no proof it covered the branch');
    assert.equal(b.why, 'its quick lane did not complete');
    assert.deepEqual(b.carry, []);
  }
});

test('baseOf: kept.why passes through, and a missing kept says it could not be read', () => {
  const b = baseOf({ conclusion: 'success' }, { why: 'its artifact expired', failedList: { covers: true } });
  assert.equal(b.base, false, 'a reason against it wins over a covering list');
  assert.equal(b.why, 'its artifact expired', 'the reason is passed through unchanged');
  assert.deepEqual(b.carry, []);
  const m = baseOf({ conclusion: 'success' }, undefined);
  assert.equal(m.base, false, 'nothing kept, nothing to trust');
  assert.equal(m.why, 'its kept files could not be read');
});

test('coversBranch: only an explicit covers: true counts', () => {
  assert.equal(coversBranch({ covers: true }), true);
  assert.equal(coversBranch({ covers: false }), false);
  for (const v of [{}, { covers: 'true' }, { covers: 1 }, null, undefined]) assert.equal(coversBranch(v), false, JSON.stringify(v));
});
