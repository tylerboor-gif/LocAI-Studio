// v6.8.7.3 Desk Lab rework (D2–D5, D7) — DeskWatch, what the Desk Lab knows about the desk during one run, with a real
// ReplicaStage whose lift is a stand-in for LocAI Senses: without a marked work area nothing is selected and the page
// says to mark the corners; desk memory's events number the objects; a copy lifts when the selected object leaves its
// spot, when any object leaves in a closed hand, when Ty keeps pointing, or with the Lift button — and not when an
// object simply goes; with a copy on the stage nothing is selected until "Select another"; Stop forgets the desk; the
// records (numbers and flags) are the ones the desk-1 probes read.
import '../support/setup';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { fixtureCutoutPng } from '../../scripts/tai-native/fixture-senses.mjs';
import { DeskWatch, NEEDS_CORNERS, RELEARNING } from '../../src/utils/tai/senses/deskWatch';
import { ReplicaStage } from '../../src/utils/tai/senses/replicaStage';
import { pngDataUri, type LiftBox, type LiftResult } from '../../src/utils/tai/senses/objectLift';
import type { DeskCorners, DeskEventInfo, DeskObjectInfo, DeskStatus } from '../../src/utils/tai/senses/deskProtocol';
import type { DeskFrame, TrackedHand } from '../../src/utils/tai/senses/deskLab';
import { provesAsync, finishEvidenceSuite } from '../support/evidence';

const C = { claim: undefined as never, evidence: 'production-behavior' as const };
const tick = (ms = 5) => new Promise(r => setTimeout(r, ms));
const CORNERS: DeskCorners = [[0.05, 0.95], [0.95, 0.95], [0.95, 0.05], [0.05, 0.05]];
/** A synthetic hand with its palm centre at (x, y), fingers up the picture (as in v6873-replica-gestures.ts). Pointing,
 *  its index tip is at (x − 0.0525, y − 0.25). */
function hand(shape: 'open' | 'fist' | 'point', x = 0.5, y = 0.5): TrackedHand {
  const at = (dx: number, dy: number): [number, number, number] => [x + dx, y + dy + 0.12, 0.95];
  const joints: TrackedHand['joints'] = { wrist: at(0, 0) };
  (['index', 'middle', 'ring', 'little'] as const).forEach((f, i) => {
    const px = (i - 1.5) * 0.035, up = shape === 'open' || (shape === 'point' && f === 'index');
    joints[`${f}MCP`] = at(px, -0.15); joints[`${f}PIP`] = at(px, up ? -0.24 : -0.16); joints[`${f}DIP`] = at(px, up ? -0.31 : -0.11); joints[`${f}Tip`] = at(px, up ? -0.37 : -0.08);
  });
  joints.thumbCMC = at(-0.05, -0.05); joints.thumbMP = at(-0.09, -0.1); joints.thumbIP = at(-0.12, -0.14); joints.thumbTip = at(-0.15, -0.18);
  return { chirality: 'right', confidence: 0.95, joints };
}
/** The hand whose index fingertip rests on (x, y). */
const pointingAt = (x: number, y: number) => hand('point', x + 0.0525, y + 0.25);
const square = (b: LiftBox): Array<[number, number]> => [[b.x, b.y], [b.x + b.w, b.y], [b.x + b.w, b.y + b.h], [b.x, b.y + b.h]];
const mid = (b: LiftBox) => ({ x: b.x + b.w / 2, y: b.y + b.h / 2 });
let ids = 0;
const ev = (kind: DeskEventInfo['kind'], box: LiftBox, id = ++ids): DeskEventInfo => ({ id, kind, box, outline: square(box), share: 0.01, cells: 4, live: 1, ref: 1 });
const picture = (id: number): DeskObjectInfo => ({ id, found: true, fromInstance: true, instances: 2, inside: 0.9, cover: 0.85, score: 0.85, picture: true });
const B = { pen: { x: 0.2, y: 0.6, w: 0.08, h: 0.06 }, box: { x: 0.5, y: 0.6, w: 0.08, h: 0.06 }, mug: { x: 0.62, y: 0.25, w: 0.08, h: 0.08 }, card: { x: 0.3, y: 0.2, w: 0.08, h: 0.08 }, coin: { x: 0.8, y: 0.7, w: 0.05, h: 0.05 } };
let made = 0;
/** One `desk-side` row: a view found and added unless said otherwise, no reason, ratio -1. */
const sideRow = (o: Record<string, unknown>) => ({ number: 0, added: false, sides: 0, found: true, noForeground: false, onlyHand: false, tooSmall: false, tooBig: false, sliver: false, noMask: false, mostlyHand: false, blurry: false, sameView: false, over: false, sharp: -1, handShare: -1, difference: -1, palms: -1, behind: -1, ratio: -1, held: false, following: false, hands: -1,
  /* v6.8.8 D2: what was new at the hand (none of these tries carries a comparison) */ nothingNew: false, newPicture: false, newTrusted: false, newGuard: -1, newUsed: 0, newShareMin: -1, newRefused: 0, newFallback: false, ...o });
const found = (): LiftResult => { const png = new Uint8Array(fixtureCutoutPng(48, 32, ++made)); return { found: true, png, dataUri: pngDataUri(png), sha256: createHash('sha256').update(png).digest('hex'), width: 48, height: 32, bytes: png.length, box: { x: 0.4, y: 0.4, w: 0.2, h: 0.2 }, analyzeMs: 30, stillWidth: 1920, stillHeight: 1080, hands: 0, stillMs: 0, totalMs: 40, warm: false, camera: 'external' }; };

/** DeskWatch over a real ReplicaStage. `frame` delivers one analysed frame (33 ms after the last). */
function rig() {
  const records: Array<{ event: string; metrics: Record<string, unknown> }> = [], lifts: number[] = [], points: Array<[number, number]> = [];
  let clock = 50_000, seq = 0;
  const stage = new ReplicaStage({ lift: async id => { lifts.push(id); await tick(1); return found(); }, record: (event, metrics) => records.push({ event, metrics }), now: () => clock, momentMs: 5 });
  const watch = new DeskWatch({ stage, record: (event, metrics) => records.push({ event, metrics: metrics as unknown as Record<string, unknown> }), now: () => clock,
    pointAt: async (x, y) => { points.push([x, y]); return { id: 100001, found: false, fromInstance: false, instances: 0, inside: 0, cover: 0, score: 0, picture: false, reason: 'nothing-there' }; } });
  stage.runStarted('desk', null);
  const frame = (hands: TrackedHand[] = [], desk?: Partial<DeskStatus> | null, dt = 33) => {
    clock += dt;
    const f: DeskFrame = { seq: ++seq, w: 1920, h: 1080, sourceWidth: 1920, sourceHeight: 1080, hands, analyzeMs: 10, captureToSendMs: 20, cpuPercent: 15, sentAt: clock - 5, receivedAt: clock, rateFps: 30,
      ...(desk === null ? {} : { desk: { state: 'watching', noise: 0.01, changed: 0, recalibrate: false, relearned: false, events: [], ...desk }, deskMs: 2 }) };
    watch.frame(f, { armed: true, mirror: false, sensitivity: 0.5 }, clock);
  };
  const hold = (make: () => TrackedHand[], ms: number) => { const end = clock + ms; while (clock + 33 <= end) frame(make()); };
  const of = (event: string) => records.filter(r => r.event === event).map(r => r.metrics);
  /** Objects set down: one frame with their events, then Apple's mask on each (a picture at rest). */
  const setDown = (...boxes: LiftBox[]) => { const es = boxes.map(b => ev('appeared', b)); frame([], { events: es }); for (const e of es) watch.deskObject(picture(e.id)); return es.map(e => watch.state().objects.find(o => o.pictureId === e.id)!.number); };
  const removed = (box: LiftBox, hands: TrackedHand[] = []) => frame(hands, { events: [ev('removed', box)] });
  return { stage, watch, records, lifts, points, frame, hold, of, setDown, removed, now: () => clock };
}

await provesAsync({ ...C, id: 'v6873.desk.watch_needs_the_corners', sourceRef: 'DeskWatch.start(null) → flow calibrate, NEEDS_CORNERS; selecting needs a marked work area' }, async () => {
  const { watch, frame, points, records } = rig();
  watch.start(null);
  assert.equal(watch.flow(), 'calibrate'); assert.equal(watch.state().line, NEEDS_CORNERS); assert.equal(watch.state().memory, 'off');
  for (let i = 0; i < 60; i++) frame([pointingAt(0.4, 0.5)], null);   // without a work area LocAI Senses sends no desk
  assert.equal(watch.state().selected, null); assert.equal(watch.state().ring, null); assert.deepEqual(points, [], 'pointing asks nothing'); assert.equal(records.length, 0, 'and records nothing');
  watch.setCorners(CORNERS, true, false);
  assert.equal(watch.flow(), 'watching'); assert.equal(watch.state().line, null); assert.equal(watch.state().memory, 'learning');
  assert.deepEqual(records.map(r => r.event), ['desk-calibrated']); assert.equal(records[0]!.metrics.saved, true);
  assert.ok(Math.abs((records[0]!.metrics.areaShare as number) - 0.81) < 0.001);
});

await provesAsync({ ...C, id: 'v6873.desk.watch_numbers_objects_and_lifts_what_is_picked_up', sourceRef: 'DeskWatch.frame (desk events) → DeskInventory → desk-object; deskObject → refined; the selected object removed → liftObject pickup; selectAnother docks it' }, async () => {
  const R = rig(), { watch, stage } = R;
  watch.start(CORNERS);
  const [pen, box, mug, card, coin] = R.setDown(B.pen, B.box, B.mug, B.card, B.coin);
  assert.deepEqual([pen, box, mug, card, coin], [1, 2, 3, 4, 5]); assert.equal(watch.state().memory, 'watching');
  const objs = R.of('desk-object');
  assert.deepEqual(objs.filter(m => m.appeared).map(m => m.number), [1, 2, 3, 4, 5]);
  assert.deepEqual(objs.filter(m => m.refined).map(m => [m.number, m.fromInstance, m.dashed, m.picture]), [1, 2, 3, 4, 5].map(n => [n, true, false, true]));
  // Selected by its tag, then picked up: the object leaves its spot and its copy peels off.
  watch.selectByTag(pen); assert.equal(watch.flow(), 'selected'); assert.deepEqual(R.of('desk-select').at(-1), { number: 1, byPoint: false, byGrab: false, byTag: true, holdMs: 0, agreement: 0.67, pictureId: 1 });
  R.removed(B.pen); await tick(20);
  assert.equal(watch.flow(), 'copy'); assert.equal(watch.state().selected, null); assert.equal(stage.state().stage!.objectNumber, 1);
  assert.deepEqual(R.lifts, [R.watch.state().objects.find(o => o.number === 1)!.pictureId]);
  assert.deepEqual([R.of('desk-lift').at(-1)!.number, R.of('desk-lift').at(-1)!.byPickup, R.of('desk-lift').at(-1)!.found], [1, true, true]);
  assert.equal(watch.state().objects.find(o => o.number === 1)!.state, 'away');
  watch.selectAnother(); assert.equal(watch.flow(), 'watching'); assert.equal(stage.state().stage, null); assert.equal(stage.state().shelf.length, 1, 'the copy went to the shelf');
  // An object that simply goes (no selection, no closed hand over it): no copy.
  R.removed(B.coin); await tick(20);
  assert.equal(R.lifts.length, 1); assert.equal(watch.flow(), 'watching'); assert.equal(watch.state().objects.find(o => o.number === coin)!.state, 'away');
  // Taken in a closed hand: a fist was over it just before it left.
  R.hold(() => [hand('fist', mid(B.box).x, mid(B.box).y)], 300);
  assert.equal(watch.state().selected, null, 'a hand that arrives closed does not select');
  R.removed(B.box, [hand('fist', mid(B.box).x, mid(B.box).y - 0.1)]); await tick(20);
  assert.equal(R.lifts.length, 2); assert.equal(stage.state().stage!.objectNumber, box); assert.equal(watch.flow(), 'copy');
  assert.equal(R.of('desk-select').at(-1)!.byGrab, true); assert.equal(R.of('desk-lift').at(-1)!.byPickup, true);
  // With a copy on the stage, pointing selects nothing.
  R.hold(() => [pointingAt(mid(B.card).x, mid(B.card).y)], 2000);
  assert.equal(watch.state().selected, null); assert.equal(watch.state().ring, null); assert.equal(R.lifts.length, 2);
  watch.selectByTag(card); assert.equal(watch.state().selected, null, 'nor does a tag');
  watch.selectAnother(); assert.equal(watch.flow(), 'watching'); assert.equal(stage.state().shelf.length, 2);
});

await provesAsync({ ...C, id: 'v6873.desk.watch_point_hold_and_button_lift', sourceRef: 'DeskWatch.frame → DeskSelector point (ring) → select → lift point-hold; liftSelected → button' }, async () => {
  const R = rig(), { watch, stage } = R;
  watch.start(CORNERS);
  const [, , mug, card] = R.setDown(B.pen, B.box, B.mug, B.card);
  const at = mid(B.mug);
  R.hold(() => [pointingAt(at.x, at.y)], 200);
  assert.deepEqual(watch.state().ring && [watch.state().ring!.number, watch.state().ring!.lift, watch.state().ring!.durationMs], [mug, false, 400], 'a ring fills on its outline');
  R.hold(() => [pointingAt(at.x, at.y)], 300);
  assert.equal(watch.state().selected, mug); assert.equal(watch.flow(), 'selected'); assert.equal(R.of('desk-select').at(-1)!.byPoint, true);
  assert.equal(watch.state().ring!.lift, true, 'then it fills to lift'); assert.equal(R.lifts.length, 0);
  R.hold(() => [pointingAt(at.x, at.y)], 1100); await tick(20);
  assert.equal(R.lifts.length, 1); assert.equal(watch.flow(), 'copy'); assert.equal(stage.state().stage!.objectNumber, mug);
  assert.deepEqual([R.of('desk-lift').at(-1)!.byPointHold, R.of('desk-lift').at(-1)!.byPickup, R.of('desk-lift').at(-1)!.byButton], [true, false, false]);
  watch.selectAnother();
  watch.selectByTag(card); watch.liftSelected(false); await tick(20);
  assert.equal(stage.state().stage!.objectNumber, card); assert.equal(R.of('desk-lift').at(-1)!.byButton, true); assert.equal(watch.state().selected, null);
  // Desk memory relearning is said in one line.
  R.frame([], { state: 'relearning' });
  assert.equal(watch.state().line, RELEARNING); assert.equal(watch.state().memory, 'relearning');
  R.frame([], { state: 'watching' }); assert.equal(watch.state().line, null);
  // Stop forgets the desk.
  watch.stop();
  assert.deepEqual(watch.state().objects, []); assert.equal(watch.state().selected, null); assert.equal(watch.state().corners, null); assert.equal(watch.flow(), 'calibrate');
  const n = R.records.length; R.frame([], { events: [ev('appeared', B.coin)] }); assert.equal(R.records.length, n, 'after Stop frames are ignored');
});

await provesAsync({ ...C, id: 'v6873.desk.watch_samples_once_a_second_and_replay_counts', sourceRef: 'DeskWatch.frame → desk-sample once a second; start(corners, replay) → stop → desk-replay {frames, events, objects, selections}' }, async () => {
  const R = rig(), { watch } = R;
  watch.start(CORNERS);
  R.hold(() => [], 3000);
  const samples = R.of('desk-sample');
  assert.equal(samples.length, 3, `${samples.length} samples in 3 s`);
  assert.deepEqual(samples[0], { watching: true, learning: false, relearning: false, noise: 0.01, changed: 0, objects: 0, deskMs: 2, rateFps: 30, hands: 0, replay: false });
  watch.stop(); assert.equal(R.of('desk-replay').length, 0, 'a live run records no replay');
  const P = rig();
  P.watch.start(CORNERS, true);
  const [pen] = P.setDown(B.pen, B.box);
  P.hold(() => [], 200);
  P.watch.selectByTag(pen);
  P.watch.stop();
  const [replay] = P.of('desk-replay');
  assert.deepEqual(replay, { frames: 1 + 6, events: 2, objects: 2, selections: 1, noise: 0.01, relearns: 0 });
});

// v6.8.8 D1R: capture is from the hand. No desk event starts, ends or names it, and no desk object's number decides
// whether a view counts (tests/live-session/v688-desk-turntable.ts has the stage's side).
await provesAsync({ ...C, id: 'v6873.desk.watch_desk_events_neither_start_nor_end_a_capture_and_name_none_of_its_views', sourceRef: 'DeskWatch.frame (removed / appeared: no capture start or end) / deskSide → ReplicaStage.captureOf (the capture’s own id) → addView (liftKnownObject {object: side}); desk-side rows' }, async () => {
  const R = rig(), { watch, stage } = R;
  watch.start(CORNERS);
  const [pen, coin] = R.setDown(B.pen, B.coin);
  // The pen is picked up (selected, then it leaves): its copy lifts, as before. That starts no capture, enlarged or not.
  watch.selectByTag(pen);
  const penGone = ev('removed', B.pen); R.frame([], { events: [penGone] }); await tick(20);
  assert.deepEqual([stage.state().stage!.objectNumber, stage.state().stage!.sides.length, stage.state().capture], [pen, 0, null]);
  stage.expand(); R.frame([], { events: [ev('appeared', B.pen)] }); R.frame([], { events: [ev('removed', B.pen)] }); await tick(20);
  assert.equal(stage.state().capture, null, 'set down and picked up again with its copy enlarged: still no capture (the pick-up start is gone)');
  // Ty starts one from the hand. While it is on, another object leaves the desk (Checkpoint D1: his other hand moved the
  // mouse) and something is set down: the capture is neither handed over nor ended, and no second copy lifts.
  assert.equal(stage.startCapture(), true);
  const S = 300001, lifted = R.lifts.length;
  R.hold(() => [hand('fist', mid(B.coin).x, mid(B.coin).y)], 300);
  R.frame([hand('fist', mid(B.coin).x, mid(B.coin).y - 0.1)], { events: [ev('removed', B.coin)] }); await tick(20);
  R.frame([], { events: [ev('appeared', B.coin)] }); await tick(20);
  assert.deepEqual([stage.state().capture?.number, stage.state().stage!.objectNumber, stage.state().shelf.length], [1, pen, 0]);
  // A view LocAI Senses kept for the capture counts, fetched through the lift by its side id. No number is compared.
  await watch.deskSide({ object: S, side: 200001, n: 1, found: true, held: true, following: true, hands: 2, width: 48, height: 32, bytes: 100 });
  assert.equal(R.lifts.at(-1), 200001); assert.deepEqual([stage.state().capture!.kept, stage.state().stage!.sides.length], [1, 0], 'the lifted copy keeps its one picture');
  // A try under a desk object's id (what a "removed" event carries) is nobody's: neither fetched nor counted.
  await watch.deskSide({ object: penGone.id, side: 200002, n: 1, found: true, width: 48, height: 32, bytes: 100 });
  assert.deepEqual([R.lifts.length, stage.state().capture!.kept], [lifted + 1, 1]);
  // A try that kept nothing adds nothing (and fetches nothing); its reason coaches the next try.
  await watch.deskSide({ object: S, side: 200003, n: 1, found: false, held: false, following: true, hands: 1, width: 0, height: 0, bytes: 0, reason: 'only-hand', ratio: -1 });
  assert.equal(R.lifts.length, lifted + 1); assert.equal(stage.state().capture!.why, 'only-hand');
  assert.deepEqual(R.of('desk-side'), [sideRow({ number: 1, added: true, sides: 1, held: true, following: true, hands: 2 }), sideRow({ number: 1, added: false, sides: 1, found: false, onlyHand: true, following: true, hands: 1 })]);
  void coin;
  // Stop: the capture and its views go; a late try is nobody's.
  const rows = R.of('desk-side').length;
  watch.stop(); stage.clear();
  await watch.deskSide({ object: S, side: 200010, n: 1, found: true });
  assert.equal(R.of('desk-side').length, rows); assert.deepEqual([stage.state().stage, stage.state().capture], [null, null]);
});

await provesAsync({ ...C, id: 'v6873.desk.watch_view_tries_say_why_one_flag_a_reason', sourceRef: 'DeskWatch.deskSide: reason → desk-side flags, ReplicaStage.viewMissed (capture.why); a capture from the hand has no size at rest, so ratio is always -1' }, async () => {
  const R = rig(), { watch, stage } = R;
  watch.start(null);   // no work area: a capture needs none
  assert.equal(stage.startCapture(), true);
  const S = 300001;
  const reasons = ['no-foreground', 'only-hand', 'too-small', 'too-big', 'sliver', 'no-mask', 'crop-too-small', 'no-picture', 'mostly-hand', 'blurry', 'same-view'] as const;
  for (const [k, reason] of reasons.entries()) {
    await watch.deskSide({ object: S, side: 200100 + k, n: 0, found: false, width: 0, height: 0, bytes: 0, reason, ratio: 0.4 });
    assert.equal(stage.state().capture!.why, reason);
  }
  const row = (o: Record<string, unknown>) => sideRow({ number: 1, found: false, ...o });
  assert.deepEqual(R.of('desk-side'), [row({ noForeground: true }), row({ onlyHand: true }), row({ tooSmall: true }), row({ tooBig: true }), row({ sliver: true }), row({ noMask: true }), row({ tooSmall: true }), row({}),
    row({ mostlyHand: true }), row({ blurry: true }), row({ sameView: true })], 'one flag per reason (a crop too small is too small; no picture sets none); no ratio: there is no size at rest');
  // A LocAI Senses that sends neither a reason nor whether anything was held: no flag.
  await watch.deskSide({ object: S, side: 200200, n: 0, found: false });
  assert.deepEqual(R.of('desk-side').at(-1), row({}));
});

finishEvidenceSuite('v6.8.7.3 Desk Lab rework — DeskWatch: the run’s desk, selecting, and when a copy lifts');
