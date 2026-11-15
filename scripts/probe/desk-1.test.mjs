// v6.8.7.3 — the desk-1 Desk Lab probes against a stand-in launcher serving the Desk Lab's own rows (DeskRecords in
// deskProtocol.ts): each classifier's pass, fail and not-run cases, each probe's run, receipts of numbers/flags/codes only.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as L from './probes/desk-lib.mjs';
import { run as calibration } from './probes/desk-calibration.mjs';
import { run as referenceNoise } from './probes/desk-reference-noise.mjs';
import { run as objects } from './probes/desk-objects.mjs';
import { run as select } from './probes/desk-select.mjs';
import { run as pickup } from './probes/desk-pickup.mjs';
import { run as handling } from './probes/desk-handling.mjs';
import { run as holdRates } from './probes/desk-hold-rates.mjs';
import { run as speed } from './probes/desk-speed.mjs';
import { run as replay } from './probes/desk-replay.mjs';
import { sanitizeResult } from './receipt.mjs';
import { loadProbeList, KIT_ROOT } from './kit.mjs';

const identity = { commit: 'a'.repeat(40), tree: 'b'.repeat(40) };
let clock = 0;
const row = (event, metrics, runId = 'run-1') => ({ event, runId, at: ++clock, metrics });
const sample = (o = {}) => row('desk-sample', { watching: true, learning: false, relearning: false, noise: 0.01, changed: 0, objects: 0, deskMs: 12, rateFps: 15, hands: 0, replay: false, ...o });
const obj = (o = {}) => row('desk-object', { number: 1, appeared: true, removed: false, pointed: false, returned: false, moved: false, refined: false, agreement: 0.8, instanceScore: 0.9, outlineShare: 0.1, fromInstance: true, dashed: false, picture: false, ...o });
const sel = (o = {}) => row('desk-select', { number: 1, byPoint: true, byGrab: false, byTag: false, holdMs: 800, agreement: 0.8, ...o });
const lift = (o = {}) => row('desk-lift', { number: 1, byPickup: true, byPointHold: false, byButton: false, found: true, ms: 400, cutoutWidth: 300, cutoutHeight: 200, cutoutBytes: 50000, ...o });
const FLAGS = ['grab', 'grabPinch', 'grabFist', 'move', 'turn', 'twoHand', 'resize', 'enlarged', 'drop', 'dock', 'shovePush', 'shoveSwipe', 'hover', 'flip', 'fromShelf', 'twoHandsInView'];
const gest = k => row('replica-gesture', Object.fromEntries(FLAGS.map(f => [f, f === k])));
const hold = (o = {}) => row('desk-hold', { pinch: true, fist: false, held: 20, missed: 5, ms: 900, ...o });
const sec = (o = {}) => row('gesture-sample', { summary: true, fps: 28, delayMs: 50, cpuPercent: 20, hands: 1, analysisRate: 30, videoFps: 30, sensesTracking: true, ...o });

function standIn(rows, o = {}) {
  return async (url) => {
    if (o.down) throw Object.assign(new Error('refused'), { cause: { code: 'ECONNREFUSED' } });
    const path = new URL(url).pathname, now = Date.now();
    if (path === '/tai/native/status') return Response.json({ state: 'ready' });
    if (path === '/tai/telemetry/bench') return Response.json({ runs: [
      ...rows.map((r, i) => ({ suiteId: 'hands-workspace', source: { ...identity, dirty: false }, runId: r.runId, at: now - (rows.length - i), event: r.event, metrics: r.metrics })),
      { suiteId: 'hands-workspace', source: { commit: 'c'.repeat(40), tree: identity.tree, dirty: false }, runId: 'old', at: now, event: 'desk-calibrated', metrics: { saved: true, areaShare: 0.5, recalibrated: false } },   // another commit's row never counts
    ] });
    return Response.json({ error: 'unknown' }, { status: 404 });
  };
}
const ctx = (fetchImpl, answers = ['y', 'y']) => ({ identity, platform: 'darwin', fetchImpl, settleMs: 0, now: () => Date.now() - 1000, ask: async () => answers.shift() ?? '' });
const probes = { calibration, referenceNoise, objects, select, pickup, handling, holdRates, speed, replay };

test('desk-1 probes: not running, no owner, skipped and nothing recorded are NOT RUN, never PASS', async () => {
  for (const [name, run] of Object.entries(probes)) {
    assert.equal((await run({ identity, fetchImpl: standIn([], { down: true }), ask: async () => 'y' })).code, 'LOCAI_NOT_RUNNING', name);
    assert.equal((await run({ identity, fetchImpl: standIn([]), ask: null })).code, 'OWNER_CHECK_NEEDED', name);
    assert.equal((await run(ctx(standIn([]), ['s']))).code, 'OWNER_SKIPPED', name);
    assert.equal((await run(ctx(standIn([])))).status, 'not-run', name);
  }
});

test('calibration', async () => {
  const r = await calibration(ctx(standIn([row('desk-calibrated', { saved: false, areaShare: 0, recalibrated: false }), row('desk-calibrated', { saved: true, areaShare: 0.62, recalibrated: true })])));
  assert.deepEqual([r.status, r.code, r.metrics], ['pass', 'CALIBRATION_SAVED', { saved: true, areaShare: 0.62, recalibrated: true }]);
  assert.equal(L.classifyCalibration([row('desk-calibrated', { saved: false, areaShare: 0, recalibrated: false })]).code, 'CALIBRATION_NOT_SAVED');
  assert.equal(L.classifyCalibration([]).code, 'NO_CALIBRATION_RECORDED');
});

test('reference noise: a measurement; too few quiet seconds is not run; never watching fails', async () => {
  const quiet = n => Array.from({ length: n }, (_, i) => sample({ noise: 0.01 * (i + 1) }));
  const r = await referenceNoise(ctx(standIn([...quiet(9), sample({ hands: 1, noise: 0.9 }), row('desk-relearn', { suggestedRecalibrate: true, byButton: false })])));
  assert.deepEqual([r.status, r.code, r.metrics.seconds, r.metrics.referenceNoise, r.metrics.referenceNoiseMax, r.metrics.relearns, r.metrics.suggestedRecalibrate], ['pass', 'MEASURED', 9, 0.05, 0.09, 1, true]);
  assert.equal(L.classifyReferenceNoise(quiet(7)).code, 'TOO_FEW_QUIET_SECONDS');
  assert.equal(L.classifyReferenceNoise([]).code, 'TOO_FEW_QUIET_SECONDS');
  assert.deepEqual(L.classifyReferenceNoise([sample({ watching: false }), sample({ watching: false })]).code, 'DESK_NEVER_WATCHING');
});

test('objects: the last row per number carries the final agreement', async () => {
  const rows = [obj({ number: 1, agreement: 0.5 }), obj({ number: 2, dashed: true }), obj({ number: 3, picture: true }), obj({ number: 1, appeared: false, refined: true, agreement: 0.95 }), sample({ objects: 3 })];
  const r = await objects(ctx(standIn(rows)));
  assert.deepEqual([r.status, r.code, r.metrics.appeared, r.metrics.objects, r.metrics.agreement1, r.metrics.dashed2, r.metrics.picture3, r.metrics.dashed1], ['pass', 'THREE_OUTLINED', 3, 3, 0.95, true, true, false]);
  const two = L.classifyObjects([obj({ number: 1 }), obj({ number: 2 })]);
  assert.deepEqual([two.status, two.code, two.metrics.appeared, two.metrics.agreement3], ['fail', 'FEWER_THAN_THREE', 2, -1]);
  assert.equal(L.classifyObjects([sample()]).code, 'NO_OBJECT_RECORDED');
});

test('select', async () => {
  const r = await select(ctx(standIn([sel({ number: 1, holdMs: 700 }), sel({ number: 2, holdMs: 900 }), sel({ number: 3 }), sel({ number: 3, byPoint: false, byGrab: true })])));
  assert.deepEqual([r.code, r.metrics.byPoint, r.metrics.byGrab, r.metrics.byTag, r.metrics.medianHoldMs], ['SELECTED_BY_POINT_AND_GRAB', 3, 1, 0, 800]);
  assert.equal(L.classifySelect([sel({ number: 1 }), sel({ number: 2 }), sel({ number: 3 })]).code, 'SELECTED_BY_POINT');
  assert.equal(L.classifySelect([sel({ number: 1 }), sel({ number: 1 }), sel({ number: 2 })]).code, 'POINT_SELECTED_FEWER');
  assert.equal(L.classifySelect([]).code, 'NO_SELECTION_RECORDED');
});

test('pickup: needs a found pickup lift and the owner seeing a copy stay behind', async () => {
  const r = await pickup(ctx(standIn([lift({ byPickup: false, byButton: true }), lift(), lift({ ms: 600 })]), ['y', 'y']));
  assert.deepEqual([r.status, r.code, r.metrics.lifts, r.metrics.byPickup, r.metrics.byButton, r.metrics.pickupMs, r.metrics.cutoutWidth, r.metrics.ownerSawCopy], ['pass', 'PEELED_ON_PICKUP', 3, 2, 1, 500, 300, true]);
  assert.equal((await pickup(ctx(standIn([lift()]), ['y', 'n']))).code, 'OWNER_SAW_NO_COPY');
  assert.equal(L.classifyPickup([lift({ byPickup: false, byPointHold: true })], true).code, 'NO_PICKUP_LIFT');
  assert.equal(L.classifyPickup([lift({ found: false })], true).code, 'NO_PICKUP_LIFT');
  assert.equal(L.classifyPickup([], true).code, 'NO_LIFT_RECORDED');
});

test('handling: all six, or the missing ones named', async () => {
  const all = await handling(ctx(standIn(['grab', 'move', 'turn', 'twoHand', 'resize', 'shovePush', 'dock', 'drop', 'hover'].map(gest))));
  assert.deepEqual([all.status, all.code, all.metrics.shove, all.metrics.shoveSwipe], ['pass', 'ALL_HANDLED', 1, 0]);
  assert.equal(L.classifyHandling(['grab', 'move', 'turn', 'twoHand', 'dock', 'shoveSwipe'].map(gest)).code, 'ALL_HANDLED');
  const some = L.classifyHandling([gest('grab'), gest('move')]);
  assert.equal(some.code, 'HANDLING_NOT_RECOGNISED');
  assert.deepEqual([some.metrics.missingTurn, some.metrics.missingTwoHand, some.metrics.missingShove, some.metrics.missingDock, some.metrics.missingGrab], [true, true, true, true, undefined]);
  assert.equal(L.classifyHandling([]).code, 'NO_GESTURE_RECORDED');
  // The wrist-roll flip and a grab off the shelf are counted, never required.
  const flipped = L.classifyHandling(['grab', 'move', 'turn', 'twoHand', 'dock', 'shovePush', 'flip', 'flip', 'fromShelf'].map(gest));
  assert.deepEqual([flipped.code, flipped.metrics.flip, flipped.metrics.fromShelf, flipped.metrics.missingFlip], ['ALL_HANDLED', 2, 1, undefined]);
  assert.equal(all.metrics.flip, 0);
});

test('hold rates', async () => {
  const r = await holdRates(ctx(standIn([hold(), hold({ held: 30, missed: 5 }), hold({ pinch: false, fist: true, held: 40, missed: 10 })])));
  assert.deepEqual([r.status, r.code, r.metrics.pinchGrabs, r.metrics.fistGrabs, r.metrics.pinchHoldRate, r.metrics.fistHoldRate, r.metrics.pinchFrames, r.metrics.fistFrames], ['pass', 'MEASURED_BOTH', 2, 1, 0.8333, 0.8, 60, 50]);
  assert.equal(L.classifyHoldRates([hold({ held: 20, missed: 4 })]).code, 'MEASURED_PINCH_ONLY');
  assert.equal(L.classifyHoldRates([hold({ pinch: false, fist: true })]).code, 'MEASURED_FIST_ONLY');
  const few = L.classifyHoldRates([hold({ held: 3, missed: 1 })]);
  assert.deepEqual([few.status, few.metrics.fistHoldRate], ['not-run', -1]);
  assert.equal(L.classifyHoldRates([]).code, 'NO_HOLD_RECORDED');
});

test('speed', async () => {
  const good = Array.from({ length: 8 }, () => sec());
  const r = await speed(ctx(standIn([...good, sec({ hands: 0 }), sample({ deskMs: 10 }), sample({ deskMs: 14 })])));
  assert.deepEqual([r.status, r.code, r.metrics.seconds, r.metrics.secondsAt30, r.metrics.analysisFpsMoving, r.metrics.deskMs, r.metrics.delayMs], ['pass', 'MEASURED_30', 8, 8, 28, 12, 50]);
  const slow = L.classifySpeed(Array.from({ length: 12 }, () => sec({ analysisRate: 15, fps: 15 })));
  assert.deepEqual([slow.status, slow.code, slow.metrics.analysisFpsMoving], ['fail', 'NOT_30_WHILE_MOVING', -1]);
  assert.equal(L.classifySpeed(good.slice(0, 4)).code, 'TOO_FEW_SECONDS');
  assert.equal(L.classifySpeed([]).code, 'TOO_FEW_SECONDS');
});

test('replay', async () => {
  const r = await replay(ctx(standIn([row('desk-debug', { snapshot: false, clip: true, saved: true, frames: 150, bytes: 90000 }), row('desk-replay', { frames: 150, events: 4, objects: 1, selections: 0, noise: 0.01, relearns: 0 })])));
  assert.deepEqual([r.status, r.code, r.metrics.clipSaved, r.metrics.clipFrames, r.metrics.replayFrames, r.metrics.replayObjects], ['pass', 'REPLAYED', true, 150, 150, 1]);
  assert.equal(L.classifyReplay([row('desk-replay', { frames: 0, events: 0, objects: 0, selections: 0, noise: 0, relearns: 0 })]).code, 'REPLAY_EMPTY');
  assert.equal(L.classifyReplay([row('desk-debug', { snapshot: false, clip: true, saved: true, frames: 10, bytes: 10 })]).code, 'NO_REPLAY_RECORDED');
  assert.equal(L.classifyReplay([]).code, 'NO_CLIP_RECORDED');
});

test('desk-1 receipts carry numbers, flags and codes only; stage order', async () => {
  const rows = [row('desk-calibrated', { saved: true, areaShare: 0.6, recalibrated: false }), sample(), obj(), sel(), lift(), gest('grab'), hold(), sec(), row('desk-replay', { frames: 5, events: 1, objects: 0, selections: 0, noise: 0, relearns: 0 })];
  for (const [name, run] of Object.entries(probes)) {
    const r = await run(ctx(standIn(rows), ['y', 'y']));
    const clean = sanitizeResult(name, { ...r, durationMs: 1 });
    assert.deepEqual([clean.status, clean.code, Object.keys(clean.metrics)], [r.status, r.code, Object.keys(r.metrics)], `${name}: nothing dropped by the sanitizer`);
    for (const [k, v] of Object.entries(r.metrics ?? {})) { assert.match(k, /^[a-z][a-zA-Z0-9_]{0,47}$/, name); assert.ok(typeof v === 'number' || typeof v === 'boolean', `${name}.${k}`); }
  }
  const { list } = loadProbeList(KIT_ROOT), s = list.stages['desk-1'];
  assert.deepEqual(s, ['kit-self-check', 'locai-launcher', 'native-apps-build', 'desk-calibration', 'desk-reference-noise', 'desk-objects', 'desk-select', 'desk-pickup', 'desk-handling', 'desk-hold-rates', 'desk-speed', 'desk-replay']);
  for (const id of s.slice(3)) assert.equal(list.probes[id].platform, 'darwin');
});
