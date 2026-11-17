// v6.8.7.4 D4 — the jobs table in the launcher's Activity store: rows are kept, listed, and after a restart an
// unfinished job Ty asked for is offered again while TAI's own simply ends. node --test, a temp folder, no network.
import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createActivityStore, JOB_STATES } from './activity.mjs';

const job = (over = {}) => ({ id: 'job-abc12345', kind: 'web-lookup', title: 'Looking up ferry times', state: 'running', progress: 'Searching.', result: null, origin: 'conversation', heavy: true,
  createdAt: 1000, startedAt: 1100, endedAt: null, sessionId: 'tai-1', turnId: 'u1', activityIds: ['act-abcd1234', 'not-an-id'], error: null, input: 'look up ferry times', ...over });

test('a job row is kept, updated in place and listed; bad rows are refused', () => {
  const dir = mkdtempSync(join(tmpdir(), 'locai-jobs-'));
  try {
    let t = 5000; const store = createActivityStore({ dir, now: () => t });
    const a = store.jobPut(job());
    assert.deepEqual([a.state, a.heavy, a.origin, a.activityIds, a.createdAt], ['running', true, 'conversation', ['act-abcd1234'], 1000]);
    t = 6000;
    const b = store.jobPut(job({ state: 'done', result: 'The first ferry is at 7:10.', endedAt: 5900, delivered: 'board' }));
    assert.deepEqual([b.state, b.result, b.delivered, b.createdAt, b.updatedAt], ['done', 'The first ferry is at 7:10.', 'board', 1000, 6000]);
    assert.equal(store.jobList().length, 1, 'one row per job');
    assert.equal(store.jobList({ open: true }).length, 0);
    assert.deepEqual(JOB_STATES, ['queued', 'running', 'waiting-on-you', 'done', 'failed', 'cancelled']);
    for (const bad of [{ id: 'nope' }, job({ state: 'paused' }), job({ origin: 'someone' }), job({ kind: 'Bad Kind' })]) assert.throws(() => store.jobPut(bad), /job|state|origin|kind/i);
    store.close();
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test('after a restart: Ty\'s unfinished job is offered again, TAI\'s own ends; nothing is re-run', () => {
  const dir = mkdtempSync(join(tmpdir(), 'locai-jobs-'));
  try {
    const first = createActivityStore({ dir, now: () => 1000 });
    first.jobPut(job({ id: 'job-mine-0001', state: 'running' }));
    first.jobPut(job({ id: 'job-mine-0002', state: 'queued' }));
    first.jobPut(job({ id: 'job-idle-0001', kind: 'handover-note', title: 'Writing my note for next time', origin: 'heartbeat', state: 'running' }));
    first.jobPut(job({ id: 'job-done-0001', state: 'done', result: 'x', endedAt: 900 }));
    first.close();
    const again = createActivityStore({ dir, now: () => 9000 });            // the launcher started again
    const by = Object.fromEntries(again.jobList().map(j => [j.id, j]));
    assert.deepEqual([by['job-mine-0001'].state, by['job-mine-0001'].offeredAgain, by['job-mine-0001'].seen], ['waiting-on-you', true, false]);
    assert.match(by['job-mine-0001'].progress, /LocAI restarted before this finished\. Run it again\?/);
    assert.equal(by['job-mine-0002'].state, 'waiting-on-you');
    assert.deepEqual([by['job-idle-0001'].state, by['job-idle-0001'].offeredAgain], ['cancelled', false], 'TAI\'s own idle work is not offered');
    assert.equal(by['job-done-0001'].state, 'done', 'a finished job is untouched');
    assert.equal(again.jobList({ open: true }).length, 2);
    again.close();
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test('an activity entry can name its job', () => {
  const dir = mkdtempSync(join(tmpdir(), 'locai-jobs-'));
  try {
    const store = createActivityStore({ dir, now: () => 1000 });
    const e = store.append({ id: 'act-entry-0001', capabilityId: 'web.search', title: 'Searched the web', method: 'locai-browser', effect: 'read', status: 'ran', reason: 'x', why: { paraphrase: 'x', requestedBy: 'owner-intent' }, where: {}, approval: null, inputs: '', verification: {}, duplicateKey: null, undo: null, evidence: null, money: null, globalLedgerRefs: [], jobId: 'job-abc12345' });
    assert.equal(e.jobId, 'job-abc12345');
    store.close();
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test('J1: why a queued job waits is kept, so the probe reads what its card says; an unknown reason is dropped', () => {
  const dir = mkdtempSync(join(tmpdir(), 'locai-jobs-'));
  try {
    const store = createActivityStore({ dir, now: () => 5000 });
    const w = store.jobPut(job({ state: 'queued', progress: 'Waiting for “Writing my note for next time” to finish.', waitReason: 'heavy-job' }));
    assert.deepEqual([w.state, w.waitReason, w.progress], ['queued', 'heavy-job', 'Waiting for “Writing my note for next time” to finish.']);
    const r = store.jobPut(job({ state: 'running', progress: '' }));
    assert.equal('waitReason' in r, false, 'running: the reason is gone from the row');
    assert.equal('waitReason' in store.jobPut(job({ state: 'queued', waitReason: 'because' })), false);
    store.close();
  } finally { rmSync(dir, { recursive: true, force: true }); }
});
