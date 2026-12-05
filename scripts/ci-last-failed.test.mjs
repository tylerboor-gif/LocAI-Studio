// v6.8.8.6 Gate 0 (item 1): which finished run, and which failed test files, the next lane carries.   node --test scripts/ci-last-failed.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { FINISHED, pickFinishedRun, failedFilesOf, greenCandidates, coversBranch } from './ci-last-failed.mjs';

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

test('greenCandidates: completed successes only, not the current run, newest first, at most max (default 5)', () => {
  const r = (id, at, status = 'completed', conclusion = 'success') => ({ id, created_at: at, status, conclusion });
  const runs = [r(1, '2026-12-01'), r(2, '2026-12-05'), r(3, '2026-12-04', 'completed', 'failure'), r(4, '2026-12-03', 'queued', null), r(5, '2026-12-02', 'completed', 'cancelled'), r(6, '2026-12-06'), r(7, '2026-11-30'), r(8, '2026-11-29'), r(9, '2026-11-28'), r(10, '2026-11-27')];
  assert.deepEqual(greenCandidates(runs, 6).map(x => x.id), [2, 1, 7, 8, 9], 'the current run is skipped and five are kept');
  assert.deepEqual(greenCandidates(runs, '2').map(x => x.id).slice(0, 2), [6, 1], 'a string current id matches');
  assert.deepEqual(greenCandidates(runs, null, 2).map(x => x.id), [6, 2]);
  assert.deepEqual(greenCandidates(runs, null, 20).map(x => x.id), [6, 2, 1, 7, 8, 9, 10]);
  assert.deepEqual(greenCandidates([r(3, 'a', 'completed', 'failure'), r(4, 'b', 'queued', null)], null), []);
  assert.deepEqual(greenCandidates([], 1), []);
  assert.deepEqual(greenCandidates(undefined, 1), []);
});

test('coversBranch: only an explicit covers: true counts', () => {
  assert.equal(coversBranch({ covers: true }), true);
  assert.equal(coversBranch({ covers: false }), false);
  for (const v of [{}, { covers: 'true' }, { covers: 1 }, null, undefined]) assert.equal(coversBranch(v), false, JSON.stringify(v));
});
