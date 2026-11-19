// v6.8.8 Gate S — stage hub-save (`hub-save-run`) against a stand-in launcher serving the row the Hub's job store wrote
// (src/utils/hubSaveStats.ts hubSaveRow): one instruction with the full path to a free action, one y, owner time first,
// numbers and flags only, the freezes passed on; a row from before the question, or another commit's, never counts.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as part from './probes/hub-save.mjs';
import { sanitizeResult } from './receipt.mjs';
import { loadProbeList, KIT_ROOT } from './kit.mjs';

const identity = { commit: 'a'.repeat(40), tree: 'b'.repeat(40) };
const ROW = { format: 1, jobsStored: 212, storedChars: 48_000_000, saves: 9, savesNothingToWrite: 0, savesFailed: 0, savesOver50Ms: 9,
  savedCharsLast: 48_000_000, savedCharsWorst: 48_000_000, recordsLast: 1, recordsWorst: 1, recordsDeleted: 0,
  serializeLastMs: 2100, serializeWorstMs: 4400, serializeMedianMs: 2200, serializeTotalMs: 21000, queueLastMs: 90, queueWorstMs: 120, queueMedianMs: 95,
  writeLastMs: 900, writeWorstMs: 1300, writeMedianMs: 950, writeTotalMs: 9000, saveWorstMs: 4500,
  loadFormat: 1, loadJobs: 212, loadChars: 48_000_000, loadReadMs: 700, loadDecodeMs: 1500,
  moved: false, movedJobs: 0, movedChars: 0, moveSerializeMs: 0, moveWriteMs: 0, moveVerifyMs: 0, moveMerged: false, longTasks: 14, longTaskWorstMs: 4473 };
const FREEZES = { source: 'LOAF_SCRIPTS', entryTypes: ['longtask', 'long-animation-frame'], worst: [{ ms: 4473, frames: 1, scripts: [{ file: 'hub.ts', fn: 'hubSaveJobsAfterChange', invoker: 'user-callback', ms: 4400 }] }] };

function standIn(rows, o = {}) {
  return async (url) => {
    if (o.down) throw Object.assign(new Error('refused'), { cause: { code: 'ECONNREFUSED' } });
    const u = new URL(url);
    if (u.pathname === '/tai/telemetry/retention') return Response.json({ days: 30 });
    if (u.pathname === '/tai/telemetry/bench') {
      const suite = u.searchParams.get('suite');
      return Response.json({ runs: [
        ...(suite === 'hub-save' ? rows : []).map(r => ({ suiteId: suite, source: { ...identity, dirty: false }, runId: 'r', at: r.at, event: suite, metrics: r.metrics, ...(r.freezes ? { freezes: r.freezes } : {}) })),
        { suiteId: suite, source: { commit: 'c'.repeat(40), tree: identity.tree, dirty: false }, runId: 'old', at: Date.now() + 5000, event: suite, metrics: { ...ROW, jobsStored: 999 } },   // another commit never counts
      ] });
    }
    return Response.json({ error: 'unknown' }, { status: 404 });
  };
}
const ctx = (fetchImpl, answers = ['y'], extra = {}) => {
  const asked = [], said = [];
  return { asked, said, c: { identity, platform: 'darwin', fetchImpl, sleep: async () => {}, everyMs: 0, waitMs: 0, out: { write: t => said.push(t) }, ask: async q => { asked.push(q); return answers.shift() ?? ''; }, ...extra } };
};
const numbersAndFlags = m => Object.values(m).every(v => typeof v === 'number' || typeof v === 'boolean');

test('hub-save passes on a row written after the question: one instruction with the full path, one y, numbers only, freezes passed on', async () => {
  const { c, asked, said } = ctx(standIn([{ at: Date.now() + 1000, metrics: ROW, freezes: FREEZES }]));
  const r = await part.run(c);
  assert.deepEqual([r.status, r.code], ['pass', 'SAVES_MEASURED_ONE_BLOCK']);
  assert.equal(asked.length, 1, 'one instruction, one y');
  assert.match(asked[0], /Hub › Mission Control › job list › Recent › ⌫ \(Archive\)/, 'the full path to the free action');
  assert.match(said[0], /Expected owner time: about 2 minutes\. No spend/, 'owner time and no spend stated first');
  assert.ok(numbersAndFlags(r.metrics), 'numbers and flags only');
  assert.equal(r.metrics.jobsStored, 212, "this commit's row, not another commit's");
  assert.deepEqual([r.metrics.storedChars, r.metrics.saves, r.metrics.serializeWorstMs, r.metrics.writeWorstMs, r.metrics.longTaskWorstMs], [48_000_000, 9, 4400, 1300, 4473]);
  assert.deepEqual(r.freezes, FREEZES, 'what was running in the longest freezes is passed on');
  const kept = sanitizeResult('hub-save-run', r, { allowFreezes: true });
  assert.deepEqual(kept.metrics, r.metrics, 'nothing is dropped by the receipt');
  assert.deepEqual(kept.freezes.worst[0].scripts[0].fn, 'hubSaveJobsAfterChange');
  assert.doesNotMatch(part.ASK, /\b(Go|Run|Ask|Send)\b/, 'the action is free: nothing that calls a model');
});

test('hub-save reports one record per job after the move', async () => {
  const { c } = ctx(standIn([{ at: Date.now() + 1000, metrics: { ...ROW, format: 2, recordsLast: 1, savedCharsLast: 220_000, moved: true, movedJobs: 212, movedChars: 48_000_000, moveSerializeMs: 2300 } }]));
  const r = await part.run(c);
  assert.deepEqual([r.status, r.code], ['pass', 'SAVES_MEASURED_ONE_RECORD_PER_JOB']);
  assert.deepEqual([r.metrics.moved, r.metrics.movedJobs, r.metrics.moveSerializeMs], [true, 212, 2300], 'the old whole-block serialise sits beside the new save');
});

test('hub-save: no save after the question is a failure with a code; a failed save too; skips and a closed LocAI are not run', async () => {
  const before = await part.run(ctx(standIn([{ at: Date.now() - 60_000, metrics: ROW }])).c);
  assert.deepEqual([before.status, before.code], ['fail', 'NO_SAVE_AFTER_YOUR_ACTION'], 'a row from before the question does not count');
  const none = await part.run(ctx(standIn([])).c);
  assert.deepEqual([none.status, none.code], ['fail', 'NO_SAVE_AFTER_YOUR_ACTION']);
  const failed = await part.run(ctx(standIn([{ at: Date.now() + 1000, metrics: { ...ROW, savesFailed: 1 } }])).c);
  assert.deepEqual([failed.status, failed.code], ['fail', 'SAVE_FAILED']);
  const skipped = await part.run(ctx(standIn([]), ['s']).c);
  assert.deepEqual([skipped.status, skipped.code], ['not-run', 'OWNER_SKIPPED']);
  const down = await part.run(ctx(standIn([], { down: true })).c);
  assert.deepEqual([down.status, down.code], ['not-run', 'LOCAI_NOT_RUNNING']);
  const nobody = await part.run(ctx(standIn([]), [], { ask: undefined }).c);
  assert.deepEqual([nobody.status, nobody.code], ['not-run', 'OWNER_CHECK_NEEDED']);
});

test('the probe list has stage hub-save with one part, marked for freezes', () => {
  const { list } = loadProbeList(KIT_ROOT);
  assert.deepEqual(list.stages['hub-save'], ['kit-self-check', 'locai-launcher', 'hub-save-run']);
  assert.equal(list.probes['hub-save-run'].freezes, true);
  assert.equal(list.probes['hub-save-run'].module, 'scripts/probe/probes/hub-save.mjs');
});
