// v6.8.7.3 D7 — the pickup-b replicator probes (the iPhone as close-up camera, a lift, the six gestures, the look only on
// expand) against a stand-in launcher serving the Desk Lab's own records: the codes they report, that a step which was
// not done is NOT RUN and never PASS, and that their receipts carry numbers, flags and codes only (house rule 1).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { run as lift } from './probes/pickup-replica-lift.mjs';
import { run as gesturesProbe } from './probes/pickup-replica-gestures.mjs';
import { run as look } from './probes/pickup-replica-look.mjs';
import { run as closeUp } from './probes/pickup-replica-closeup.mjs';
import { classifyLift, classifyGestures, classifyLook, classifyCloseUp, GESTURES } from './probes/pickup-replica-lib.mjs';
import { sanitizeResult } from './receipt.mjs';
import { loadProbeList, KIT_ROOT } from './kit.mjs';

const identity = { commit: 'a'.repeat(40), tree: 'b'.repeat(40) };
let clock = 0;
const row = (event, metrics, runId = 'run-1') => ({ event, runId, at: ++clock, metrics });
const liftRow = (o = {}, runId) => row('replica-lift', { found: true, fellBack: false, lifted: true, paired: false, enlarged: false, closeUpChosen: false, iphone: false, warm: false, stillMs: 140, analyzeMs: 310, totalMs: 460, gestureToReplicaMs: 520, stillWidth: 1920, stillHeight: 1080, cutoutWidth: 640, cutoutHeight: 480, cutoutBytes: 180000, hands: 1, ...o }, runId);
const missRow = (o = {}, runId) => liftRow({ found: false, lifted: false, analyzeMs: -1, cutoutWidth: -1, cutoutHeight: -1, cutoutBytes: -1, ...o }, runId);
const gesture = k => row('replica-gesture', Object.fromEntries(GESTURES.map(g => [g, g === k])));
const lookRow = (o = {}) => row('replica-look', { sent: true, unavailable: false, expanded: true, first: true, asked: true, ...o });
const second = (o = {}, runId) => row('gesture-sample', { summary: true, fps: 15, delayMs: 60, visionMs: 9, cpuPercent: 22, hands: 1, analysisRate: 15, videoFps: 30, pageVideoLive: true, sensesTracking: true, previewFallback: false, ...o }, runId);
/** A launcher holding the records the Desk Lab wrote while Ty did what the probe asked. */
function standIn(rows, o = {}) {
  return async (url) => {
    if (o.down) throw Object.assign(new Error('refused'), { cause: { code: 'ECONNREFUSED' } });
    const path = new URL(url).pathname, now = Date.now();
    if (path === '/tai/native/status') return Response.json({ state: 'ready' });
    if (path === '/tai/insights/health') return o.thermal ? Response.json({ thermalState: o.thermal }) : Response.json({ error: 'no' }, { status: 503 });
    if (path === '/tai/telemetry/bench') return Response.json({ runs: [
      ...rows.map((r, i) => ({ suiteId: 'hands-workspace', source: { ...identity, dirty: false }, runId: r.runId, at: now - (rows.length - i), event: r.event, metrics: r.metrics })),
      { suiteId: 'hands-workspace', source: { commit: 'c'.repeat(40), tree: identity.tree, dirty: false }, runId: 'old', at: now, event: 'replica-look', metrics: { sent: true, expanded: false } },   // another commit's record never counts
    ] });
    return Response.json({ error: 'unknown' }, { status: 404 });
  };
}
const ctx = (fetchImpl, answers = ['y', 'y']) => ({ identity, platform: 'darwin', fetchImpl, settleMs: 0, now: () => Date.now() - 1000, ask: async () => answers.shift() ?? '' });

test('replica probes: not running, no owner, skipped and nothing done are NOT RUN, never PASS', async () => {
  for (const run of [lift, gesturesProbe, look, closeUp]) {
    assert.equal((await run({ identity, fetchImpl: standIn([], { down: true }), ask: async () => 'y' })).code, 'LOCAI_NOT_RUNNING');
    assert.equal((await run({ identity, fetchImpl: standIn([]), ask: null })).code, 'OWNER_CHECK_NEEDED');
    assert.equal((await run(ctx(standIn([]), ['s']))).code, 'OWNER_SKIPPED');
    const nothing = await run(ctx(standIn([])));
    assert.equal(nothing.status, 'not-run', 'Ty said yes but the Desk Lab recorded nothing: not run');
  }
});

test('lift: still taken, object found, cut-out size and time from gesture to copy', async () => {
  const r = await lift(ctx(standIn([missRow(), liftRow(), liftRow({ gestureToReplicaMs: 600, stillMs: 160 })]), ['y', 'y']));
  assert.equal(r.status, 'pass'); assert.equal(r.code, 'LIFTED');
  assert.deepEqual([r.metrics.lifts, r.metrics.found, r.metrics.stillTaken, r.metrics.cutoutWidth, r.metrics.cutoutHeight, r.metrics.cutoutBytes], [3, 2, true, 640, 480, 180000]);
  assert.equal(r.metrics.gestureToReplicaMs, 560); assert.equal(r.metrics.stillMs, 150); assert.equal(r.metrics.ownerSawCopy, true);
  assert.equal(classifyLift([missRow(), missRow()]).code, 'NOTHING_FOUND_IN_HAND');
  assert.equal(classifyLift([missRow({ stillWidth: 0, stillHeight: 0 })]).code, 'NO_STILL_TAKEN');
  assert.equal(classifyLift([liftRow()], false).code, 'OWNER_SAW_NO_COPY');
  // Owner Checkpoint B's receipt: a "cut-out" as large as the still is the whole desk, not an object. Never a pass.
  const whole = classifyLift([liftRow({ stillWidth: 1920, stillHeight: 1080, cutoutWidth: 1920, cutoutHeight: 1038 })], true);
  assert.deepEqual([whole.status, whole.code, whole.metrics.cutoutIsWholePicture], ['fail', 'CUTOUT_IS_THE_WHOLE_PICTURE', true]);
  const how = classifyLift([liftRow({ raised: true }), liftRow({ framed: true }), missRow({ noClearObject: true }), row('replica-spot', { found: true, framed: false, ms: 300 })], true).metrics;
  assert.deepEqual([how.raised, how.framed, how.noClearObject, how.borders, how.bordersFound], [1, 1, 1, 1, 1]);
  assert.equal(classifyLift([missRow({ enlarged: true })]).status, 'fail', 'an Expand that only enlarged a copy is not a lift');
  assert.equal(classifyLift([]).code, 'NO_LIFT_RECORDED');
});

test('gestures: all six recognised, or the missing ones named', async () => {
  const all = await gesturesProbe(ctx(standIn(GESTURES.flatMap(g => [gesture(g), gesture(g)]))));
  assert.equal(all.status, 'pass'); assert.equal(all.code, 'ALL_SIX_RECOGNISED'); assert.equal(all.metrics.rotate, 2);
  const some = classifyGestures([gesture('move'), gesture('loupe'), gesture('dock')]);
  assert.equal(some.status, 'fail'); assert.equal(some.code, 'GESTURE_NOT_RECOGNISED');
  assert.deepEqual([some.metrics.missingRotate, some.metrics.missingDismiss, some.metrics.missingFlip, some.metrics.missingMove], [true, true, true, undefined]);
  assert.equal(classifyGestures([liftRow()]).code, 'NO_GESTURE_RECORDED');
});

test('look: only on expand; a look without it fails; no conversation that can see is NOT RUN', async () => {
  const good = await look(ctx(standIn([liftRow(), gesture('move'), gesture('rotate'), missRow({ enlarged: true }), lookRow(), lookRow({ first: false, asked: false })])));
  assert.equal(good.status, 'pass'); assert.equal(good.code, 'LOOK_ONLY_ON_EXPAND');
  assert.deepEqual([good.metrics.lifts, good.metrics.handled, good.metrics.looks, good.metrics.looksWhileExpanded, good.metrics.looksNotExpanded], [1, 2, 2, 2, 0]);
  assert.ok(good.metrics.msFromLiftToFirstLook > 0);
  const bad = classifyLook([liftRow(), lookRow({ expanded: false }), lookRow()]);
  assert.equal(bad.status, 'fail'); assert.equal(bad.code, 'LOOK_WITHOUT_EXPAND'); assert.equal(bad.metrics.looksNotExpanded, 1);
  assert.equal(classifyLook([liftRow(), gesture('move')]).code, 'NO_LOOK_RECORDED');
  assert.equal(classifyLook([liftRow(), lookRow({ sent: false, unavailable: true })]).code, 'TAI_COULD_NOT_LOOK');
  assert.equal(classifyLook([lookRow()]).code, 'NO_LIFT_RECORDED');
  for (const r of [classifyLook([liftRow(), gesture('move')]), classifyLook([liftRow(), lookRow({ sent: false, unavailable: true })])]) assert.equal(r.status, 'not-run');
});

test('close-up camera: standby cost, the webcam with and without it, time to a still per camera', async () => {
  const plain = [...Array.from({ length: 10 }, () => second({}, 'plain')), liftRow({ stillMs: 150 }, 'plain')];
  const warm = [row('replica-standby', { warm: true, onDemand: false, standbyMs: 900 }, 'warm'), ...Array.from({ length: 10 }, () => second({ cpuPercent: 27, fps: 14.5 }, 'warm')),
    liftRow({ iphone: true, warm: true, closeUpChosen: true, stillMs: 45, stillWidth: 4032, stillHeight: 3024 }, 'warm'), liftRow({ iphone: true, warm: true, closeUpChosen: true, stillMs: 55 }, 'warm')];
  const r = await closeUp(ctx(standIn([...plain, ...warm], { thermal: 'nominal' })));
  assert.equal(r.status, 'pass'); assert.equal(r.code, 'MEASURED');
  assert.deepEqual([r.metrics.standbyWarm, r.metrics.standbyMs, r.metrics.cpuWithStandby, r.metrics.cpuWithout, r.metrics.analysisFpsWithStandby, r.metrics.analysisFpsWithout, r.metrics.stillMsIphone, r.metrics.stillMsWebcam, r.metrics.thermalNominal],
    [true, 900, 27, 22, 14.5, 15, 50, 150, true]);
  const slow = warm.map(x => x.event === 'gesture-sample' ? { ...x, metrics: { ...x.metrics, fps: 9 } } : x);
  assert.equal(classifyCloseUp([...plain, ...slow]).code, 'STANDBY_DISTURBS_WEBCAM');
  assert.equal(classifyCloseUp(slow).code, 'STANDBY_DISTURBS_WEBCAM', 'with no baseline run, against the 15 a second it aims for');
  const hot = warm.map(x => x.event === 'gesture-sample' ? { ...x, metrics: { ...x.metrics, cpuPercent: 60 } } : x);
  assert.equal(classifyCloseUp([...plain, ...hot]).code, 'STANDBY_COSTLY');
  assert.equal(classifyCloseUp([...plain, ...warm], false).code, 'STANDBY_WARMS_THE_MAC');
  assert.equal(classifyCloseUp(warm).code, 'MEASURED_NO_BASELINE');
  assert.equal(classifyCloseUp(warm.filter(x => x.event !== 'replica-lift')).code, 'NO_IPHONE_STILL');
  // No iPhone run at all, or one where the iPhone never became ready: not run, never a pass.
  for (const [rows, code] of [[plain, 'NO_IPHONE_RUN'], [[row('replica-standby', { warm: false, onDemand: false, standbyMs: -1 }, 'x'), ...plain], 'IPHONE_NOT_WARM'], [warm.slice(0, 3), 'STANDBY_RUN_TOO_SHORT']]) {
    const x = classifyCloseUp(rows); assert.equal(x.code, code); assert.equal(x.status, 'not-run');
  }
});

test('replica probes: receipts carry numbers, flags and codes only; listed in pickup-b after the Desk Lab steps', async () => {
  const results = { 'pickup-replica-lift': classifyLift([liftRow()], true), 'pickup-replica-gestures': classifyGestures([gesture('move')]), 'pickup-replica-look': classifyLook([liftRow(), lookRow()]),
    'pickup-replica-closeup': classifyCloseUp([row('replica-standby', { warm: true, onDemand: false, standbyMs: 800 }, 'w'), ...Array.from({ length: 6 }, () => second({}, 'w')), liftRow({ iphone: true }, 'w')], true) };
  for (const [id, r] of Object.entries(results)) {
    const clean = sanitizeResult(id, { ...r, durationMs: 1 });
    assert.deepEqual(clean.metrics, r.metrics, `${id}: nothing dropped, every metric is a number or a flag`);
    assert.ok(Object.values(clean.metrics).every(v => typeof v === 'number' || typeof v === 'boolean')); assert.equal(clean.code, r.code);
  }
  const { list } = loadProbeList(KIT_ROOT), stage = list.stages['pickup-b'], at = stage.indexOf('pickup-replica-closeup');
  assert.deepEqual(stage.slice(at, at + 4), ['pickup-replica-closeup', 'pickup-replica-lift', 'pickup-replica-gestures', 'pickup-replica-look']);
  assert.equal(stage[at - 1], 'pickup-desk-performance');
  for (const id of Object.keys(results)) { assert.equal(list.probes[id].platform, 'darwin'); assert.equal(list.probes[id].kind, 'module'); }
  for (const id of list.stages['pickup-a']) assert.ok(stage.includes(id), `pickup-b still holds ${id}`);
});
