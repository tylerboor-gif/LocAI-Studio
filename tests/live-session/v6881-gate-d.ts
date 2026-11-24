// v6.8.8.1 Gate D (Orient): a 3D copy's orientation (yaw, pitch, roll), the tickers' geometry and pointing, and the synthetic scan.
//   D1 syntheticPly (the measuring file the 3D layer can draw): its header reads as a scan to the objects store
//   D2 one orientation state, clamped in one function: yaw and pitch within ±SHARP_TILT_DEG, roll wrapped and free; a hand's
//      one-hand twist is yaw, two hands' turn is roll; at the limit a turn stops; no flip on a 3D copy; photo copies as before;
//      nothing resets it (shelf, enlarge, Normal size, a second copy)
//   D3 the tickers: where they sit (outside the copy's reach ring, inside the stage), pointing at one engages, slides, clamps and
//      releases it; a pointing hand on a ticker never starts a grab
// Real modules; LocAI Senses and the launcher are stand-ins. $0, no network. WebGL is not exercised (the 3D layer needs a GPU).
import '../support/setup';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fixtureCutoutPng } from '../../scripts/tai-native/fixture-senses.mjs';
import { plyHeader } from '../../scripts/tai-store/objects.mjs';
import { ReplicaStage, replicaWidth, type Replica, type ReplicaStageDeps } from '../../src/utils/tai/senses/replicaStage';
import { HOVER_MS } from '../../src/utils/tai/senses/replicaGestures';
import { PointZones, handsOffControls } from '../../src/utils/tai/senses/pointZones';
import { SHARP_TILT_DEG, type ScanOutcome } from '../../src/utils/tai/senses/deskScan';
import { clampOrientation, wrapDeg, degreesAt, positionOf, liveRange, hashMarks, wheelDegrees, degreesWords, TICKER_SPAN, ZERO } from '../../src/utils/tai/senses/shapeOrientation';
import { syntheticPly, MEASURE_GAUSSIANS } from '../../src/utils/tai/senses/shapeView';
import { tickerLayout } from '../../src/components/desklab/ShapeTickers';
import { pngDataUri, type LiftResult } from '../../src/utils/tai/senses/objectLift';
import type { TrackedHand } from '../../src/utils/tai/senses/deskLab';
import { proves, provesAsync, finishEvidenceSuite } from '../support/evidence';

const C = { claim: 'v6881.gate_d' as never, evidence: 'production-behavior' as const };
const A = 16 / 9;
const near = (a: number, b: number, tol: number, why: string) => assert.ok(Math.abs(a - b) <= tol, `${why}: ${a} vs ${b}`);

/* ── the rig: a stage on stand-ins; a 3D copy is a lifted copy whose scan came back ── */
let made = 0, clock = 10_000, seq = 0;
const found = (): LiftResult => { const png = new Uint8Array(fixtureCutoutPng(48, 32, ++made)); return { found: true, png, dataUri: pngDataUri(png), sha256: createHash('sha256').update(png).digest('hex'), width: 48, height: 32, bytes: png.length, box: { x: 0.4, y: 0.4, w: 0.2, h: 0.2 }, analyzeMs: 1, stillWidth: 1920, stillHeight: 1080, hands: 0, stillMs: 0, totalMs: 1, warm: false, camera: 'desk-memory' }; };
const liftable = (number: number) => ({ number, pictureId: 100 + number, box: { x: 0.4, y: 0.4, w: 0.2, h: 0.2 }, name: null as string | null });
const okScan = (): ScanOutcome => ({ ok: true, file: `scan-${String(made).padStart(16, '0')}.ply`, bytes: 2_000_000, gaussians: 5000, wallMs: 10, compiledNow: false, scannedAt: 1_700_000_000_000 });
type Rec = { event: string; metrics: Record<string, number | boolean> };
function rig() {
  const records: Rec[] = [];
  const deps: ReplicaStageDeps = { lift: async () => found(), now: () => clock, momentMs: 2, scan: async () => okScan(), scanStatus: async () => ({ installed: true, compiled: true, running: false, message: null }), record: (event, metrics) => { records.push({ event, metrics: metrics as never }); } };
  const stage = new ReplicaStage(deps);
  stage.runStarted('desk', null);
  const feed = (hands: TrackedHand[], dt = 50) => { clock += dt; stage.frame({ seq: ++seq, hands, receivedAt: clock }, { armed: true, mirror: false, sensitivity: 0.5 }, clock); };
  const hold = (make: (i: number, n: number) => TrackedHand[], ms: number) => { const n = Math.max(1, Math.round(ms / 50)); for (let i = 1; i <= n; i++) feed(make(i, n)); };
  return { stage, records, feed, hold };
}
/** A copy on the stage with its scan made. */
async function threeD(stage: ReplicaStage, n = 1) {
  assert.equal(await stage.liftObject(liftable(n), 'button', { mirror: false }), 'lifted');
  assert.equal(await stage.scan(), 'ready');
  return stage.state().stage!;
}
const orient = (r: Replica | null | undefined) => (r?.shape?.phase === 'ready' ? r.shape.orientation : null);
const cur = (stage: ReplicaStage) => orient(stage.state().stage)!;

/** A synthetic hand with its palm centre at (x, y), fingers up the picture (as in v6873-replica-stage.ts). */
function hand(shape: 'open' | 'pinch' | 'fist', x = 0.5, y = 0.5, o: { deg?: number } = {}): TrackedHand {
  const a = (o.deg ?? 0) * Math.PI / 180;
  const at = (dx: number, dy: number): [number, number, number] => { const hx = dx * A, hy = dy + 0.12; return [x + (hx * Math.cos(a) - hy * Math.sin(a)) / A, y + hx * Math.sin(a) + hy * Math.cos(a), 0.95]; };
  const joints: TrackedHand['joints'] = { wrist: at(0, 0) };
  (['index', 'middle', 'ring', 'little'] as const).forEach((f, i) => {
    const px = (i - 1.5) * 0.035, up = shape === 'open' || (shape === 'pinch' && f === 'index');
    joints[`${f}MCP`] = at(px, -0.15); joints[`${f}PIP`] = at(px, up ? -0.24 : -0.16); joints[`${f}DIP`] = at(px, up ? -0.31 : -0.11); joints[`${f}Tip`] = at(px, up ? -0.37 : -0.08);
  });
  joints.thumbCMC = at(-0.05, -0.05); joints.thumbMP = at(-0.09, -0.1); joints.thumbIP = at(-0.12, -0.14); joints.thumbTip = shape === 'pinch' ? at(-0.0625, -0.36) : at(-0.15, -0.18);
  return { chirality: 'right', confidence: 0.95, joints };
}
const tipOf = (h: TrackedHand) => { const t = h.joints.indexTip; return t ? { x: t[0], y: t[1] } : null; };
/** A hand of `shape` whose index fingertip is at (tx, ty). */
function handWithTip(shape: 'open' | 'pinch' | 'fist', tx: number, ty: number): TrackedHand {
  const h0 = hand(shape, 0.5, 0.5), t = tipOf(h0)!;
  return hand(shape, 0.5 + tx - t.x, 0.5 + ty - t.y);
}
const centre = (r: { x: number; y: number; w: number; h: number }) => ({ x: r.x + r.w / 2, y: r.y + r.h / 2 });

/* ══ D2: the clamp and the wrap ══ */
proves({ ...C, id: 'v6881.d2.yaw_and_pitch_clamp_at_the_sharp_limit_and_roll_wraps_and_is_free', sourceRef: 'shapeOrientation.ts clampOrientation, wrapDeg' }, () => {
  assert.equal(SHARP_TILT_DEG, 45);
  assert.deepEqual(clampOrientation({ yaw: 10, pitch: -20, roll: 30 }), { yaw: 10, pitch: -20, roll: 30 }, 'inside the range nothing changes');
  assert.deepEqual(clampOrientation({ yaw: 90, pitch: -90, roll: 0 }), { yaw: 45, pitch: -45, roll: 0 });
  assert.deepEqual(clampOrientation({ yaw: -1000, pitch: 45.01, roll: 0 }), { yaw: -45, pitch: 45, roll: 0 });
  assert.deepEqual(clampOrientation({ yaw: 44.96, pitch: 0, roll: 0 }).yaw, 45, 'rounded to a tenth of a degree');
  assert.equal(clampOrientation({ yaw: 12.34, pitch: 0, roll: 0 }).yaw, 12.3);
  // roll is not limited, it wraps into (−180, 180]
  for (const [roll, want] of [[0, 0], [90, 90], [180, 180], [-180, 180], [181, -179], [-181, 179], [360, 0], [540, 180], [725, 5], [-725, -5]] as const) assert.equal(clampOrientation({ yaw: 0, pitch: 0, roll }).roll, want, `roll ${roll}`);
  assert.equal(wrapDeg(180), 180); assert.equal(wrapDeg(-180), 180); assert.equal(wrapDeg(270), -90);
  // junk becomes zero, never NaN
  assert.deepEqual(clampOrientation({ yaw: NaN, pitch: Infinity, roll: NaN }), { yaw: 0, pitch: 0, roll: 0 });
  // a smaller limit narrows it
  assert.deepEqual(clampOrientation({ yaw: 30, pitch: -30, roll: 200 }, 20), { yaw: 20, pitch: -20, roll: -160 });
  assert.deepEqual({ ...ZERO }, { yaw: 0, pitch: 0, roll: 0 });
  // the ticker's maths: a bar's position is a linear map of ±TICKER_SPAN
  assert.equal(TICKER_SPAN, 180);
  assert.equal(degreesAt(0), -180); assert.equal(degreesAt(0.5), 0); assert.equal(degreesAt(1), 180); assert.equal(degreesAt(7), 180, 'past the bar is its end');
  near(positionOf(degreesAt(0.3)), 0.3, 0.002, 'position and degrees are inverses'); assert.equal(positionOf(0), 0.5);
  const [lo, hi] = liveRange(); near(lo, positionOf(-45), 1e-9, 'live range low'); near(hi, positionOf(45), 1e-9, 'live range high'); assert.ok(lo < 0.5 && hi > 0.5);
  const marks = hashMarks(); assert.ok(marks.some(m => m.live) && marks.some(m => !m.live), 'live and greyed marks');
  assert.ok(marks.every(m => m.live === (Math.abs(m.deg) <= 45)), 'a mark is live exactly inside the limit');
  assert.equal(wheelDegrees(0.5, 0.5, 0.5, 0.1), 0, 'the top of the wheel is 0'); assert.equal(wheelDegrees(0.5, 0.5, 0.9, 0.5), 90, 'the right is 90 (clockwise)'); assert.equal(wheelDegrees(0.5, 0.5, 0.1, 0.5), -90);
  assert.equal(degreesWords(-12.4), '−12°'); assert.equal(degreesWords(7), '7°');
});

/* ══ D2: the stage's one way to change it ══ */
await provesAsync({ ...C, id: 'v6881.d2.a_3d_copy_starts_at_zero_and_setorientation_is_the_one_clamped_way_it_changes', sourceRef: 'ReplicaStage.setOrientation: partial | fn → clampOrientation; null for a copy with no 3D shape' }, async () => {
  const { stage, records } = rig();
  await stage.liftObject(liftable(1), 'button', { mirror: false });
  const photoId = stage.state().stage!.id;
  assert.equal(stage.setOrientation(photoId, { yaw: 10 }), null, 'a photo copy has no orientation to set'); assert.equal(stage.state().stage!.shape, undefined);
  assert.equal(stage.setOrientation('replica-nope', { yaw: 10 }), null);
  await stage.scan();
  const id = stage.state().stage!.id; assert.deepEqual(cur(stage), { yaw: 0, pitch: 0, roll: 0 }, 'a new 3D copy faces front');
  assert.deepEqual(stage.setOrientation(id, { yaw: 20 }, 'ticker'), { yaw: 20, pitch: 0, roll: 0 }); assert.deepEqual(cur(stage), { yaw: 20, pitch: 0, roll: 0 });
  assert.deepEqual(stage.setOrientation(id, { pitch: -30 }), { yaw: 20, pitch: -30, roll: 0 }, 'a partial change leaves the others');
  assert.deepEqual(stage.setOrientation(id, o => ({ ...o, roll: o.roll + 190 }), 'key'), { yaw: 20, pitch: -30, roll: -170 }, 'a function reads the live value; roll wrapped');
  assert.deepEqual(stage.setOrientation(id, { yaw: 500, pitch: 500 }), { yaw: 45, pitch: 45, roll: -170 }, 'clamped');
  assert.deepEqual(stage.setOrientation(id, { yaw: -500, pitch: -500 }), { yaw: -45, pitch: -45, roll: -170 });
  assert.deepEqual(cur(stage), { yaw: -45, pitch: -45, roll: -170 }, 'the state holds the clamped value');
  // setting the same value again changes nothing and writes no new state
  const before = stage.state(); stage.setOrientation(id, { yaw: -45 }); assert.equal(stage.state(), before, 'no change, no notice');
  // the state carries numbers only; one record per copy and kind of input
  const rows = records.filter(r => r.event === 'desk-orient');
  assert.deepEqual(rows.map(r => [r.metrics.byTicker, r.metrics.byKey]).sort(), [[false, true], [true, false]], 'one row for the ticker, one for the key');
  assert.ok(rows.every(r => Object.values(r.metrics).every(v => typeof v === 'number' || typeof v === 'boolean')));
  // a copy kept with its 3D copy (put back) starts at zero, too
  const k = new ReplicaStage({ lift: async () => found() }); k.runStarted('desk', null);
  const kid = k.addReplica({ front: new Uint8Array(fixtureCutoutPng(48, 32, 5)), name: 'kept', shape: { kept: 'obj-0123456789abcdef', bytes: 100, gaussians: 10, scannedAt: 1 } })!;
  assert.deepEqual(orient(k.state().stage), { yaw: 0, pitch: 0, roll: 0 }); assert.deepEqual(k.setOrientation(kid, { yaw: 99 }), { yaw: 45, pitch: 0, roll: 0 });
});

await provesAsync({ ...C, id: 'v6881.d2.one_hand_turn_is_yaw_two_hands_turn_roll_and_at_the_limit_a_hand_turn_stops', sourceRef: 'ReplicaStage.apply rotate on a 3D copy: yaw / twoHands → roll via setOrientation(by hand); the photo’s rotation untouched' }, async () => {
  const { stage } = rig(); await threeD(stage);
  stage.apply({ type: 'rotate', degrees: 10 }, 'gesture'); assert.deepEqual(cur(stage), { yaw: 10, pitch: 0, roll: 0 });
  stage.apply({ type: 'rotate', degrees: -25 }, 'gesture'); assert.deepEqual(cur(stage), { yaw: -15, pitch: 0, roll: 0 });
  assert.equal(stage.state().stage!.rotation, 0, 'the picture itself did not turn in its plane');
  // the limit: it stops, it does not wrap round to the other side
  stage.apply({ type: 'rotate', degrees: 40 }); assert.equal(cur(stage).yaw, 25);
  stage.apply({ type: 'rotate', degrees: 40 }); assert.equal(cur(stage).yaw, 45, 'stopped at the limit');
  stage.apply({ type: 'rotate', degrees: 90 }); assert.equal(cur(stage).yaw, 45, 'a further turn the same way stays at the limit (no wrap to −45)');
  stage.apply({ type: 'rotate', degrees: 355 }); assert.equal(cur(stage).yaw, 45);
  stage.apply({ type: 'rotate', degrees: -10 }); assert.equal(cur(stage).yaw, 35, 'turning back leaves it at once');
  stage.apply({ type: 'rotate', degrees: -200 }); assert.equal(cur(stage).yaw, -45, 'the other limit'); stage.apply({ type: 'rotate', degrees: -5 }); assert.equal(cur(stage).yaw, -45);
  // two hands: roll, free and wrapped; yaw and pitch stay where they were
  stage.apply({ type: 'rotate', degrees: 30, twoHands: true }); assert.deepEqual(cur(stage), { yaw: -45, pitch: 0, roll: 30 });
  stage.apply({ type: 'rotate', degrees: 170, twoHands: true }); assert.equal(cur(stage).roll, -160, 'roll goes through 180 and wraps');
  stage.apply({ type: 'rotate', degrees: -20, twoHands: true }); assert.equal(cur(stage).roll, 180, 'and on round'); stage.apply({ type: 'rotate', degrees: 1, twoHands: true }); assert.equal(cur(stage).roll, -179);
  assert.equal(cur(stage).pitch, 0, 'no hand turn ever sets pitch (only a ticker does)'); assert.equal(cur(stage).yaw, -45);
  assert.equal(stage.state().stage!.rotation, 0);
});

await provesAsync({ ...C, id: 'v6881.d2.flip_does_nothing_on_a_3d_copy', sourceRef: 'ReplicaStage.apply flip on a ready shape: no mirror, no face change' }, async () => {
  const { stage, records } = rig(); await threeD(stage);
  stage.setOrientation(stage.state().stage!.id, { yaw: 12, pitch: 3, roll: 4 });
  const before = stage.state().stage!;
  stage.apply({ type: 'flip' }); stage.apply({ type: 'flip' }, 'gesture');
  const after = stage.state().stage!;
  assert.equal(after.mirrored, before.mirrored); assert.equal(after.showing, before.showing); assert.deepEqual(orient(after), { yaw: 12, pitch: 3, roll: 4 });
  assert.equal(after, before, 'not even a new state');
  assert.equal(records.filter(r => r.event === 'replica-gesture' && r.metrics.flip === true).length, 0);
});

await provesAsync({ ...C, id: 'v6881.d2.a_photo_copy_still_turns_in_its_plane_steps_the_turntable_and_flips', sourceRef: 'ReplicaStage.apply rotate / flip with no shape: rotation, turntable steps, mirror (v6873 / v688 behaviour)' }, async () => {
  const { stage } = rig();
  await stage.liftObject(liftable(1), 'button', { mirror: false });
  stage.apply({ type: 'rotate', degrees: 30, twoHands: true }); assert.equal(stage.state().stage!.rotation, 30, 'even a two-hand turn of a photo copy turns it in its plane');
  stage.apply({ type: 'rotate', degrees: 12 }); assert.equal(stage.state().stage!.rotation, 42); assert.equal(stage.state().stage!.shape, undefined);
  assert.equal(stage.state().stage!.mirrored, false); stage.apply({ type: 'flip' }); assert.equal(stage.state().stage!.mirrored, true, 'the flip still shows the mirror image');
  // a copy with several views: turning steps through them
  const s2 = rig().stage; s2.runStarted('desk', null);
  const png = (n: number) => new Uint8Array(fixtureCutoutPng(48, 32, n));
  s2.addReplica({ front: png(1), views: [{ png: png(2), over: false }, { png: png(3), over: false }, { png: png(4), over: true }], name: 'turntable' });
  const r0 = s2.state().stage!; assert.ok(r0.sides.length >= 2);
  s2.apply({ type: 'rotate', degrees: 400 });
  const r1 = s2.state().stage!; assert.notEqual(r1.sideIndex, r0.sideIndex, 'a big turn stepped to another view'); assert.equal(r1.rotation, 0, 'and did not rotate the picture');
  const was = s2.state().stage!.showing; s2.apply({ type: 'flip' }); assert.notEqual(s2.state().stage!.showing, was, 'the turned-over set shows');
});

/* ══ D2: hands, through the stage's own frame ══ */
await provesAsync({ ...C, id: 'v6881.d2.a_grab_and_twist_turns_yaw_and_a_two_hand_turn_turns_roll', sourceRef: 'ReplicaStage.frame → tracker rotate / rotate{twoHands} → apply → setOrientation(by hand)' }, async () => {
  const { stage, hold, records } = rig(); await threeD(stage);
  hold(() => [hand('open', 0.5, 0.5)], 200); hold(() => [hand('fist', 0.5, 0.5)], 200);
  assert.equal(stage.state().mode, 'grabbed');
  hold((i, n) => [hand('fist', 0.5, 0.5, { deg: 30 * i / n })], 600);
  near(cur(stage).yaw, 30, 2, 'a 30° wrist twist is about 30° of yaw'); assert.equal(cur(stage).roll, 0); assert.equal(cur(stage).pitch, 0);
  assert.equal(stage.state().stage!.rotation, 0, 'the picture did not turn in its plane');
  // keep twisting past the limit: it stops at 45, never wraps
  hold((i, n) => [hand('fist', 0.5, 0.5, { deg: 30 + 60 * i / n })], 800);
  assert.equal(cur(stage).yaw, 45, 'stopped at the limit'); hold(() => [hand('fist', 0.5, 0.5, { deg: 90 })], 300); assert.equal(cur(stage).yaw, 45);
  hold((i, n) => [hand('fist', 0.5, 0.5, { deg: 90 - 20 * i / n })], 400); assert.ok(cur(stage).yaw < 45 && cur(stage).yaw > 20, `twisting back moves it off the limit (${cur(stage).yaw})`);
  hold(() => [hand('open', 0.5, 0.5, { deg: 70 })], 300);
  assert.ok(records.some(r => r.event === 'desk-orient' && r.metrics.byHand === true), 'a record says a hand turned it');
  // two hands, closed on it, turn the line between them: roll
  const s2 = rig(); await threeD(s2.stage);
  const pair = (shape: 'open' | 'fist', deg: number) => { const a = deg * Math.PI / 180, half = 0.15; return [hand(shape, 0.5 - half * Math.cos(a) / A, 0.5 - half * Math.sin(a)), hand(shape, 0.5 + half * Math.cos(a) / A, 0.5 + half * Math.sin(a))]; };
  s2.hold(() => pair('open', 0), 200); s2.hold(() => pair('fist', 0), 200); assert.equal(s2.stage.state().mode, 'turning');
  s2.hold((i, n) => pair('fist', 30 * i / n), 600);
  near(cur(s2.stage).roll, 30, 2, 'a 30° turn of both hands is about 30° of roll'); assert.equal(cur(s2.stage).yaw, 0, 'not yaw'); assert.equal(s2.stage.state().stage!.rotation, 0);
  s2.hold((i, n) => pair('fist', 30 + 200 * i / n), 1000);
  assert.ok(Math.abs(cur(s2.stage).roll) <= 180, 'roll stays wrapped'); near(cur(s2.stage).roll, wrapDeg(230), 4, 'roll is free: it went on past 180 and round');
});

/* ══ D2: nothing resets it ══ */
await provesAsync({ ...C, id: 'v6881.d2.orientation_survives_the_shelf_enlarge_shrink_normal_size_and_a_second_copy', sourceRef: 'ReplicaStage dock / undock / expand / collapse / resetSize / liftObject / rescan keep shape.orientation; each copy has its own' }, async () => {
  const { stage } = rig(); const first = await threeD(stage);
  const SET = { yaw: 22.5, pitch: -17, roll: 133 };
  stage.setOrientation(first.id, SET);
  stage.expand(); assert.equal(stage.state().expanded, true); assert.deepEqual(cur(stage), SET, 'enlarged');
  stage.collapse(); assert.deepEqual(cur(stage), SET, 'shrunk');
  stage.apply({ type: 'scale', factor: 1.3 }); stage.apply({ type: 'rotate', degrees: 5, twoHands: true }); const rolled = { ...SET, roll: 138 }; assert.deepEqual(cur(stage), rolled);
  stage.resetSize(); assert.equal(stage.state().stage!.scale, 1); assert.deepEqual(cur(stage), rolled, '“Normal size” puts back the size and does not reset the way it faces');
  stage.apply({ type: 'scale', factor: 2 }); assert.equal(stage.state().expanded, true); stage.resetSize(); assert.deepEqual(cur(stage), rolled, 'Normal size from enlarged');
  stage.apply({ type: 'scale', factor: 2 }); stage.dock(); assert.equal(stage.state().stage, null); assert.deepEqual(orient(stage.state().shelf[0]), rolled, 'docked from enlarged');
  stage.undock(first.id); assert.deepEqual(cur(stage), rolled, 'dock and undock');
  stage.undock('replica-nope');
  // a second copy comes (the first goes to the shelf, still facing as it did), the second has its own, and goes
  stage.dock();
  assert.equal(await stage.liftObject(liftable(2), 'button', { mirror: false }), 'lifted');
  assert.equal(stage.state().stage!.shape, undefined, 'the new copy is a photo'); assert.deepEqual(orient(stage.state().shelf[0]), rolled, 'on the shelf it keeps its way');
  assert.equal(await stage.scan(), 'ready'); const second = stage.state().stage!; assert.deepEqual(orient(second), { yaw: 0, pitch: 0, roll: 0 }, 'a new 3D copy starts at zero, not the other’s values');
  stage.setOrientation(second.id, { yaw: -40 }); assert.deepEqual(orient(stage.state().shelf.find(r => r.id === first.id)), rolled, 'turning the second leaves the first');
  assert.deepEqual(stage.setOrientation(first.id, { pitch: 10 }), { ...rolled, pitch: 10 }, 'a shelved 3D copy can be set by id');
  stage.setOrientation(first.id, { pitch: rolled.pitch });
  stage.dismiss(second.id); assert.equal(stage.state().stage, null);
  stage.undock(first.id); assert.deepEqual(cur(stage), rolled, 'the first is as it was when the second has gone');
  // a rescan of the same copy keeps the way it faces (the new file is drawn the way the old one was)
  assert.equal(await stage.scan(), 'ready'); assert.deepEqual(cur(stage), rolled, 'rescanned');
  // putting a different copy on the stage and bringing it back, with the hands at rest, changes nothing either
  stage.dock(); stage.undock(first.id); assert.deepEqual(cur(stage), rolled);
});

/* ══ D3: where the tickers sit ══ */
proves({ ...C, id: 'v6881.d3.the_yaw_and_pitch_bars_sit_outside_the_copys_reach_ring_and_inside_the_stage', sourceRef: 'ShapeTickers.tickerLayout (yaw, pitch) vs replicaStage.frame reach ring r = max(0.14, replicaWidth × 0.75), plain fractions, [0,1]' }, () => {
  const xs = [0.06, 0.12, 0.3, 0.5, 0.7, 0.88, 0.94], ys = [0.08, 0.15, 0.4, 0.5, 0.6, 0.85, 0.93];
  let cases = 0, checked = 0;
  for (const aspect of [16 / 9, 4 / 3, 1]) for (const scale of [0.6, 1, 1.4]) for (const x of xs) for (const y of ys) {
    for (const expanded of [false, true]) {
      if (expanded && (x !== 0.5 || y !== 0.5) && !(x === 0.06 && y === 0.08)) continue;   // an enlarged copy is at the middle whatever x, y say
      const rep = { x, y, scale }, L = tickerLayout(rep, expanded, aspect), cx = expanded ? 0.5 : x, cy = expanded ? 0.5 : y;
      const r = Math.max(0.14, replicaWidth(rep as Replica, expanded) * 0.75);
      cases++;
      for (const [name, b] of Object.entries(L)) {
        if (name === 'roll') continue;   // the roll wheel has its own test below
        const where = `${name} for (${x},${y}) scale ${scale}${expanded ? ' enlarged' : ''} aspect ${aspect.toFixed(2)}: ${JSON.stringify(b)}`;
        assert.ok(b.x >= 0 - 1e-9 && b.y >= 0 - 1e-9 && b.x + b.w <= 1 + 1e-9 && b.y + b.h <= 1 + 1e-9, `inside the stage — ${where}`);
        assert.ok(b.w > 0 && b.h > 0, `has a size — ${where}`);
        const dx = Math.max(b.x - cx, 0, cx - (b.x + b.w)), dy = Math.max(b.y - cy, 0, cy - (b.y + b.h)), d = Math.hypot(dx, dy);
        assert.ok(d >= r - 1e-9, `outside the reach ring (distance ${d.toFixed(3)} < ${r.toFixed(3)}) — ${where}`); checked++;
      }
    }
  }
  assert.ok(cases > 100 && checked === cases * 2, `${cases} copies, the yaw and pitch bars each`);
  // the bars do not sit on one another
  const L = tickerLayout({ x: 0.5, y: 0.5, scale: 1 }, false), hit = (a: { x: number; y: number; w: number; h: number }, b: typeof a) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
  assert.ok(!hit(L.yaw, L.pitch) && !hit(L.yaw, L.roll) && !hit(L.pitch, L.roll), 'three separate bars at the middle');
  // they move with the copy, and go to the other side near an edge
  const lo = tickerLayout({ x: 0.5, y: 0.2, scale: 1 }, false), hi = tickerLayout({ x: 0.5, y: 0.9, scale: 1 }, false);
  assert.ok(lo.yaw.y > 0.2, 'the yaw bar is under the copy'); assert.ok(hi.yaw.y + hi.yaw.h < 0.9, 'near the bottom it moves above it');
  const left = tickerLayout({ x: 0.2, y: 0.5, scale: 1 }, false), right = tickerLayout({ x: 0.9, y: 0.5, scale: 1 }, false);
  assert.ok(left.pitch.x > 0.2, 'the pitch bar is at the copy’s right'); assert.ok(right.pitch.x + right.pitch.w < 0.9, 'near the right edge it moves to the left of it');
  assert.ok(tickerLayout({ x: 0.2, y: 0.5, scale: 1 }, false).yaw.x < tickerLayout({ x: 0.8, y: 0.5, scale: 1 }, false).yaw.x, 'the bars follow the copy');
});

proves({ ...C, id: 'v6881.d3.the_roll_wheel_sits_outside_the_copys_reach_ring_and_inside_the_stage_near_every_edge', sourceRef: 'ShapeTickers.tickerLayout (roll) vs replicaStage.frame reach ring; copy positions the stage allows (0.04–0.96)' }, () => {
  const bad: string[] = [];
  for (const aspect of [16 / 9, 4 / 3]) for (const scale of [0.6, 1, 1.4]) for (const x of [0.04, 0.1, 0.2, 0.35, 0.5, 0.65, 0.8, 0.9, 0.96]) for (const y of [0.04, 0.1, 0.2, 0.35, 0.5, 0.65, 0.8, 0.9, 0.96]) {
    const rep = { x, y, scale }, b = tickerLayout(rep, false, aspect).roll, r = Math.max(0.14, replicaWidth(rep as Replica, false) * 0.75);
    assert.ok(b.x >= 0 && b.y >= 0 && b.x + b.w <= 1 + 1e-9 && b.y + b.h <= 1 + 1e-9, `inside the stage at (${x},${y})`);
    const dx = Math.max(b.x - x, 0, x - (b.x + b.w)), dy = Math.max(b.y - y, 0, y - (b.y + b.h)), d = Math.hypot(dx, dy);
    if (d < r - 1e-9) bad.push(`(${x},${y}) scale ${scale} aspect ${aspect.toFixed(2)}: ${d.toFixed(3)} < ${r.toFixed(3)}`);
  }
  assert.equal(bad.length, 0, `${bad.length} copy positions put the roll wheel inside the reach ring (a reach there starts a grab), e.g. ${bad.slice(0, 4).join('; ')}`);
});

proves({ ...C, id: 'v6881.d3.the_roll_wheel_is_a_square_with_the_yaw_bars_target_area', sourceRef: 'ShapeTickers.tickerLayout (roll vs yaw) at 16:9, a centred copy: area in height² units, and square on screen' }, () => {
  const L = tickerLayout({ x: 0.5, y: 0.5, scale: 1 }, false, A);
  const wheel = L.roll.w * A * L.roll.h, bar = L.yaw.w * A * L.yaw.h;
  assert.ok(Math.abs(wheel - bar) <= bar * 0.02, `the wheel's area (${wheel.toFixed(5)}) is the yaw bar's (${bar.toFixed(5)}) within 2%`);
  near(L.roll.w * A, L.roll.h, 1e-9, 'square on screen: width in pixels equals height in pixels');
});

proves({ ...C, id: 'v6881.d3.the_roll_wheel_never_touches_the_yaw_or_pitch_bar_and_stays_in_the_stage_at_every_copy_position', sourceRef: 'ShapeTickers.tickerLayout (roll) vs (yaw, pitch): copy x, y 0.04–0.96 step 0.04, scales 0.6 / 1 / 1.4, not enlarged and enlarged, 16:9 and 4:3' }, () => {
  const hit = (a: { x: number; y: number; w: number; h: number }, b: typeof a) => a.x < b.x + b.w - 1e-9 && b.x < a.x + a.w - 1e-9 && a.y < b.y + b.h - 1e-9 && b.y < a.y + a.h - 1e-9;
  const bad: string[] = []; let cases = 0;
  for (const aspect of [16 / 9, 4 / 3]) for (const scale of [0.6, 1, 1.4]) for (const expanded of [false, true]) for (let i = 1; i <= 24; i++) for (let j = 1; j <= 24; j++) {
    const x = Math.round(i * 4) / 100, y = Math.round(j * 4) / 100, L = tickerLayout({ x, y, scale }, expanded, aspect), b = L.roll, tag = `(${x},${y}) scale ${scale}${expanded ? ' enlarged' : ''} aspect ${aspect.toFixed(2)}`;
    cases++;
    if (b.x < 0.01 - 1e-9 || b.y < 0.01 - 1e-9 || b.x + b.w > 0.99 + 1e-9 || b.y + b.h > 0.99 + 1e-9) bad.push(`outside the stage ${tag}`);
    if (hit(b, L.yaw)) bad.push(`on the yaw bar ${tag}`);
    if (hit(b, L.pitch)) bad.push(`on the pitch bar ${tag}`);
  }
  assert.ok(cases === 24 * 24 * 12, `${cases} cases`);
  assert.equal(bad.length, 0, `${bad.length} of ${cases}: ${bad.slice(0, 5).join('; ')}`);
});

/* ══ D3: pointing at a ticker ══ */
await provesAsync({ ...C, id: 'v6881.d3.pointing_at_a_ticker_engages_slides_clamps_through_setorientation_and_release_keeps_the_value', sourceRef: 'PointZones slide zones at tickerLayout rects (ids ticker-yaw, ticker-pitch, ticker-roll, holdMs HOVER_MS) → setOrientation' }, async () => {
  const { stage } = rig(); const rep = await threeD(stage), id = rep.id;
  const L = tickerLayout(rep, false), z = new PointZones(), log: string[] = [];
  z.setZone('ticker-yaw', { rect: L.yaw, kind: 'slide', axis: 'x', holdMs: HOVER_MS, onEngage: () => log.push('yaw on'), onRelease: () => log.push('yaw off'), onSlide: t => stage.setOrientation(id, { yaw: degreesAt(t) }) });
  z.setZone('ticker-pitch', { rect: L.pitch, kind: 'slide', axis: 'y', holdMs: HOVER_MS, onEngage: () => log.push('pitch on'), onRelease: () => log.push('pitch off'), onSlide: t => stage.setOrientation(id, { pitch: -degreesAt(t) }) });
  z.setZone('ticker-roll', { rect: L.roll, kind: 'slide', holdMs: HOVER_MS, onEngage: () => log.push('roll on'), onRelease: () => log.push('roll off'), onPoint: (u, v) => stage.setOrientation(id, { roll: wheelDegrees(0.5, 0.5, u, v) }) });
  const yawAt = (t: number) => ({ x: L.yaw.x + L.yaw.w * t, y: L.yaw.y + L.yaw.h / 2 });
  // resting on it is not enough; after HOVER_MS it engages
  let now = 0;
  z.frame([yawAt(0.5)], now); now += HOVER_MS - 1; z.frame([yawAt(0.5)], now); assert.deepEqual(log, [], 'not yet'); assert.deepEqual(cur(stage), { yaw: 0, pitch: 0, roll: 0 }, 'a finger resting on it changes nothing');
  now += 1; z.frame([yawAt(0.5)], now); assert.deepEqual(log, ['yaw on']); assert.equal(z.state().active?.id, 'ticker-yaw'); assert.equal(z.state().active?.engaged, true);
  // slide: the tip's place on the bar is the angle
  const t30 = positionOf(30); now += 50; z.frame([yawAt(t30)], now); near(cur(stage).yaw, 30, 0.2, 'slid to 30°');
  now += 50; z.frame([yawAt(positionOf(-20))], now); near(cur(stage).yaw, -20, 0.2, 'and to −20°');
  // past the live range of the bar (the greyed part): clamped to ±45 through setOrientation
  now += 50; z.frame([yawAt(1)], now); assert.equal(cur(stage).yaw, 45, 'the far end is 180° on the bar and 45° on the copy'); assert.equal(cur(stage).pitch, 0);
  now += 50; z.frame([yawAt(positionOf(100))], now); assert.equal(cur(stage).yaw, 45, 'in the greyed part: still the limit');
  now += 50; z.frame([yawAt(0)], now); assert.equal(cur(stage).yaw, -45);
  // let go: the value stays
  now += 50; z.frame([{ x: 0.5, y: 0.02 }], now); assert.deepEqual(log, ['yaw on', 'yaw off']); assert.equal(z.state().active, null);
  now += 500; z.frame([], now); assert.equal(cur(stage).yaw, -45, 'releasing keeps what it was set to'); assert.equal(cur(stage).pitch, 0);
  // pitch: top of its bar is up (+)
  const pitchAt = (t: number) => ({ x: L.pitch.x + L.pitch.w / 2, y: L.pitch.y + L.pitch.h * t });
  now += 10; z.frame([pitchAt(0.5)], now); now += HOVER_MS; z.frame([pitchAt(0.5)], now); assert.equal(z.state().active?.id, 'ticker-pitch'); assert.equal(z.state().active?.engaged, true);
  now += 50; z.frame([pitchAt(1 - positionOf(20))], now); near(cur(stage).pitch, 20, 0.2, 'up is plus'); now += 50; z.frame([pitchAt(1 - positionOf(-30))], now); near(cur(stage).pitch, -30, 0.2);
  now += 50; z.frame([pitchAt(0)], now); assert.equal(cur(stage).pitch, 45, 'clamped at the top'); now += 50; z.frame([pitchAt(1)], now); assert.equal(cur(stage).pitch, -45);
  assert.equal(cur(stage).yaw, -45, 'the yaw is as it was left');
  now += 50; z.frame([], now); assert.equal(z.state().active, null, 'a hand that stops pointing lets go at once'); assert.equal(cur(stage).pitch, -45);
  // roll: the wheel reads the angle of the tip around its centre; it is free all round
  const c = centre(L.roll), onWheel = (u: number, v: number) => ({ x: L.roll.x + L.roll.w * u, y: L.roll.y + L.roll.h * v });
  now += 10; z.frame([c], now); now += HOVER_MS; z.frame([c], now); assert.equal(z.state().active?.id, 'ticker-roll'); assert.equal(z.state().active?.engaged, true);
  now += 50; z.frame([onWheel(0.9, 0.5)], now); assert.equal(cur(stage).roll, 90); now += 50; z.frame([onWheel(0.5, 0.9)], now); assert.equal(Math.abs(cur(stage).roll), 180); now += 50; z.frame([onWheel(0.1, 0.5)], now); assert.equal(cur(stage).roll, -90);
  now += 50; z.frame([], now); assert.equal(cur(stage).roll, -90, 'kept');
  assert.deepEqual(log.filter(l => l.startsWith('roll')), ['roll on', 'roll off']);
  // one hand on a ticker works that ticker; the other hand elsewhere is not claimed
  assert.deepEqual([...z.frame([{ x: 0.01, y: 0.99 }, yawAt(0.5)], now + 100)], [1]);
});

await provesAsync({ ...C, id: 'v6881.d3.a_pointing_hand_on_a_ticker_never_starts_a_grab_and_the_zone_claims_it', sourceRef: 'pointZones.handsOffControls(zones, hands, tipOf) → what the Desk Lab feeds stage.frame; a hand on a zone is left out' }, async () => {
  // the control: the same hand on a zone that overlaps the copy’s reach, with and without handsOffControls
  const probe = { x: 0.35, y: 0.4, w: 0.2, h: 0.2 };   // a control that overlaps the copy: a pinch closes with the fingertips on the copy, the palm below
  const closing = (shape: 'open' | 'pinch') => hand(shape, 0.5, 0.75);
  { const t = tipOf(closing('pinch'))!; assert.ok(t.x > probe.x && t.x < probe.x + probe.w && t.y > probe.y && t.y < probe.y + probe.h, 'test set-up: the pointing tip is in the zone'); }
  const run = async (filtered: boolean) => {
    const { stage, feed } = rig(); await threeD(stage);
    const z = new PointZones(); z.setZone('probe', { rect: probe, kind: 'slide', axis: 'x', holdMs: HOVER_MS });
    let claimedFrames = 0; const modes = new Set<string>();
    const go = (hands: TrackedHand[]) => { if (filtered) { const left = handsOffControls(z, hands, tipOf, clock); if (left.length < hands.length) claimedFrames++; feed(left); } else feed(hands); modes.add(stage.state().mode); };
    for (let i = 0; i < 4; i++) go([closing('open')]);
    for (let i = 0; i < 6; i++) go([closing('pinch')]);
    return { modes, claimedFrames, mode: stage.state().mode, zone: z.state().active };
  };
  const bare = await run(false);
  assert.equal(bare.mode, 'grabbed', 'set-up check: without handsOffControls this very hand grabs the copy'); 
  const off = await run(true);
  assert.ok(!off.modes.has('grabbed'), `a hand on a control never grabs (modes ${[...off.modes].join(', ')})`); assert.ok(off.claimedFrames >= 8, 'the zone claimed it every frame'); assert.equal(off.zone?.id, 'probe');
  // the real ticker rects: a pinch on each of the three, from open, never grabs; a hand off the controls still grabs
  const { stage, feed } = rig(); const rep = await threeD(stage), L = tickerLayout(rep, false), z = new PointZones();
  for (const [k, kind] of [['yaw', 'x'], ['pitch', 'y'], ['roll', 'x']] as const) z.setZone(`ticker-${k}`, { rect: L[k], kind: 'slide', axis: kind, holdMs: HOVER_MS });
  const modes = new Set<string>(); let claims = 0;
  for (const k of ['yaw', 'pitch', 'roll'] as const) {
    const c = centre(L[k]);
    for (const shape of ['open', 'open', 'open', 'pinch', 'pinch', 'pinch', 'pinch', 'pinch', 'pinch'] as const) { const hs = [handWithTip(shape, c.x, c.y)]; const left = handsOffControls(z, hs, tipOf, clock); if (left.length === 0) claims++; feed(left); modes.add(stage.state().mode); }
    assert.equal(z.state().active?.id, `ticker-${k}`, `${k}: the zone has the finger`);
    feed([]); clock += 400; z.frame([], clock);
  }
  assert.ok(!modes.has('grabbed'), `no grab from a ticker (modes ${[...modes].join(', ')})`); assert.ok(claims >= 27, 'every frame, the zone had the hand');
  // not pointing at a control: the hand passes through whole and grabs as before
  const z2 = new PointZones(); z2.setZone('ticker-yaw', { rect: L.yaw, kind: 'slide', axis: 'x', holdMs: HOVER_MS });
  const away = [hand('open', 0.5, 0.5)]; assert.deepEqual(handsOffControls(z2, away, tipOf, clock + 1_000), away, 'a hand not on a control is passed on whole');
  assert.deepEqual(handsOffControls(z2, [] as TrackedHand[], tipOf, clock + 1_100), []); assert.deepEqual(handsOffControls(z2, [hand('open')], () => null, clock + 1_200).length, 1, 'a hand with no pointing tip is not a pointer');
  const two = [hand('open', 0.2, 0.9), handWithTip('open', centre(L.yaw).x, centre(L.yaw).y)];
  const rest = handsOffControls(z2, two, tipOf, clock + 1_300); assert.deepEqual(rest, [two[0]], 'of two hands, only the one on the control is left out');
});

/* ══ D1: the measuring scan ══ */
proves({ ...C, id: 'v6881.d1.synthetic_ply_has_a_header_the_stores_scan_check_accepts_and_the_size_it_says', sourceRef: 'shapeView.ts syntheticPly(n) vs objects.mjs plyHeader (vertex count > 0, binary_little_endian 1.0)' }, () => {
  const dir = mkdtempSync(join(tmpdir(), 'locai-d1-'));
  try {
    assert.equal(MEASURE_GAUSSIANS, 700_000);
    for (const n of [1, 7, 1000, 5000]) {
      const buf = syntheticPly(n), p = join(dir, `s${n}.ply`); writeFileSync(p, new Uint8Array(buf));
      const h = plyHeader(p); assert.ok(h, `n=${n}: the header reads as a scan`); assert.equal(h!.vertices, n, `n=${n}: the vertex count`);
      const tail = 16 * 4 + 9 * 4 + 2 * 4 + 2 * 4 + 2 * 4 + 1 + 3;
      assert.equal(buf.byteLength, h!.headerBytes + n * 56 + tail, `n=${n}: header + 14 floats a Gaussian + the small tail`);
      assert.equal(new TextDecoder().decode(new Uint8Array(buf, 0, 4)), 'ply\n');
      // the first Gaussian is readable at the header's end: 14 little-endian floats, a finite position and a plausible scale
      const v = new DataView(buf, h!.headerBytes, 56); for (let i = 0; i < 14; i++) assert.ok(Number.isFinite(v.getFloat32(i * 4, true)), `float ${i}`);
    }
    // the same seed makes the same file; another makes another
    const a = new Uint8Array(syntheticPly(50, 3)), b = new Uint8Array(syntheticPly(50, 3)), c = new Uint8Array(syntheticPly(50, 4));
    assert.ok(Buffer.from(a).equals(Buffer.from(b)), 'repeatable'); assert.ok(!Buffer.from(a).equals(Buffer.from(c)), 'seeded');
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

finishEvidenceSuite('v6.8.8.1 Gate D: orientation');
