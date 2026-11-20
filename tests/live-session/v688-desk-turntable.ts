// v6.8.8 D1 — guided capture and the turntable (senses/replicaStage.ts, deskWatch.ts, objects/keptObjects.ts), off the Mac.
// After any lift the enlarged copy offers to see more; prompts come one at a time and a try that kept nothing coaches
// the next; LocAI Senses is asked for views only while a capture is on; kept views join the round set or the
// turned-over set, up to the caps; the rotate gesture and the buttons step through the set showing, the flip goes to
// the turned-over set; the stage says how many views and which one; TAI is shown the view that is showing; a kept
// object keeps its turntable within the size cap. The old "more sides" path is gone.
import '../support/setup';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { fixtureCutoutPng } from '../../scripts/tai-native/fixture-senses.mjs';
import * as stageModule from '../../src/utils/tai/senses/replicaStage';
import { ReplicaStage, CAPTURE_IDLE_MS, CAPTURE_LINES, CAPTURE_PICK_UP, CAPTURE_RAISE_IDLE_MS, captureDots, captureLine, OVER_MAX, QUESTIONS, ROUND_MAX, SIDE_REASON_LINES, TURN_STEP_DEG, VIEWS_MAX, canCapture, replicaViews, shownSide, turntableLine, turntableOf, turntableViews, type LiftVia, type ReplicaStageDeps } from '../../src/utils/tai/senses/replicaStage';
import { DeskWatch } from '../../src/utils/tai/senses/deskWatch';
import { pngDataUri, type LiftResult } from '../../src/utils/tai/senses/objectLift';
import { confirmLook, resetLookForTests } from '../../src/utils/tai/senses/look';
import { fitKeptViews, KEPT_OBJECT_MAX_BYTES, KEPT_VIEWS_MAX } from '../../src/utils/tai/objects/keptObjects';
import { setNativeTransportForTests } from '../../src/utils/tai/nativeClient';
import type { DeskCorners } from '../../src/utils/tai/senses/deskProtocol';
import { proves, provesAsync, finishEvidenceSuite } from '../support/evidence';

setNativeTransportForTests((async () => Response.json({ ok: true })) as typeof fetch);
const C = { claim: undefined as never, evidence: 'production-behavior' as const };
const CORNERS: DeskCorners = [[0.05, 0.95], [0.95, 0.95], [0.95, 0.05], [0.05, 0.05]];
const tick = (ms = 2) => new Promise(r => setTimeout(r, ms));
let made = 0;
const found = (): LiftResult => { const png = new Uint8Array(fixtureCutoutPng(48, 32, ++made)); return { found: true, png, dataUri: pngDataUri(png), sha256: createHash('sha256').update(png).digest('hex'), width: 48, height: 32, bytes: png.length, box: { x: 0.4, y: 0.4, w: 0.2, h: 0.2 }, analyzeMs: 30, stillWidth: 1920, stillHeight: 1080, hands: 0, stillMs: 0, totalMs: 40, warm: false, camera: 'external' }; };
const object = (number: number) => ({ number, pictureId: 100 + number, box: { x: 0.4, y: 0.4, w: 0.2, h: 0.2 }, name: null });
type Rec = { event: string; metrics: Record<string, number | boolean> };

function rig() {
  resetLookForTests();
  const calls = { capture: [] as boolean[], look: [] as string[], records: [] as Rec[], said: [] as string[] };
  let clock = 10_000, refs = 0;
  const deps: ReplicaStageDeps = {
    lift: async () => { clock += 50; await tick(1); return found(); },
    capture: on => { calls.capture.push(on); }, say: text => { calls.said.push(text); },
    look: async side => { calls.look.push(side.sha256); return { imageRef: `img-${++refs}`, expiresAt: Date.now() + 120_000, sha256: side.sha256, preview: side.dataUri, source: 'camera', width: side.width, height: side.height, bytes: side.bytes, captureMs: null, meanLuminance: null, luminanceSpread: null, kept: false, fixture: true } as never; },
    confirm: opts => confirmLook(opts, async () => ({ ok: true, confirmed: true })),
    record: (event, metrics) => { calls.records.push({ event, metrics }); }, now: () => clock, momentMs: 5,
  };
  const stage = new ReplicaStage(deps);
  stage.setTai({ unavailable: () => null, ask: async () => undefined });
  stage.runStarted('desk', null);
  const of = (event: string) => calls.records.filter(r => r.event === event).map(r => r.metrics);
  const copy = () => stage.state().stage!;
  /** a copy of object `n`, enlarged, with its capture on */
  const capturing = async (n = 1, via: LiftVia = 'pickup') => { await stage.liftObject(object(n), via, { mirror: false }); stage.expand(); assert.equal(stage.startCapture(), true); };
  /** `ms` pass with no view kept, and an analysed frame comes (a capture advances by itself on frames) */
  const quiet = (ms: number) => { clock += ms; stage.frame({ hands: [], sourceWidth: 640, sourceHeight: 480 } as never, { armed: false, mirror: false, sensitivity: 0.5 }, clock); };
  return { stage, calls, of, copy, capturing, quiet, advance: (ms: number) => { clock += ms; } };
}

await provesAsync({ ...C, id: 'v688.capture.offered_after_any_lift_on_the_enlarged_copy_only', sourceRef: 'replicaStage.canCapture / ReplicaStage.startCapture' }, async () => {
  for (const via of ['pickup', 'point-hold', 'button'] as const) {
    const { stage, calls, copy } = rig();
    await stage.liftObject(object(1), via, { mirror: false });
    assert.equal(canCapture(copy()), true, `${via}: more can be seen of it`);
    assert.equal(stage.startCapture(), false, 'not before it is enlarged'); assert.deepEqual(calls.capture, []);
    stage.expand();
    assert.equal(stage.startCapture(), true, `${via}: the enlarged copy offers it`);
    assert.deepEqual(calls.capture, [true], 'LocAI Senses is asked for views only now');
    assert.equal(stage.state().capture!.step, 'raise'); assert.equal(stage.startCapture(), false, 'one capture at a time');
    stage.clear();
    assert.deepEqual(calls.capture, [true, false], 'Stop ends it');
  }
  const { stage, copy } = rig();
  const kept = stage.addReplica({ front: new Uint8Array(fixtureCutoutPng(48, 32, 900)) });
  assert.equal(copy().id, kept); stage.expand();
  assert.equal(canCapture(copy()), false); assert.equal(stage.startCapture(), false, 'a copy put back from keeping is not an object in hand');
});

await provesAsync({ ...C, id: 'v688.capture.prompts_one_at_a_time_coached_by_why_nothing_was_kept', sourceRef: 'ReplicaStage.addView / viewMissed / captureTick; CAPTURE_LINES; SIDE_REASON_LINES' }, async () => {
  const { stage, calls, copy, capturing, quiet } = rig();
  assert.deepEqual(CAPTURE_LINES, { raise: 'Raise it to the camera.', round: 'Turn it slowly, all the way round.', over: 'Turn it over.' }, 'short enough to read large on the preview, and to be spoken');
  await capturing();
  assert.equal(captureLine(stage.state().capture!), CAPTURE_PICK_UP, 'started with the button, the object is still on the desk: pick it up first');
  assert.deepEqual(calls.said, [CAPTURE_PICK_UP], 'the prompt is handed over to be spoken, once, as the step begins');
  const cap = () => stage.state().capture!;
  // every reason a try can keep nothing has one line Ty can act on (no-picture: nothing to say)
  const lines: Record<string, string | null> = {};
  for (const why of ['no-foreground', 'only-hand', 'mostly-hand', 'too-small', 'sliver', 'crop-too-small', 'too-big', 'no-mask', 'blurry', 'same-view', 'no-picture'] as const) { stage.viewMissed(1, why); assert.equal(cap().why, why); lines[why] = SIDE_REASON_LINES[why]; }
  assert.deepEqual(lines, { 'no-foreground': 'I couldn’t pick it out. Hold it over a clear part of the desk.', 'only-hand': 'I mostly saw your hand. Hold it by the edges.', 'mostly-hand': 'I mostly saw your hand. Hold it by the edges.',
    'too-small': 'Too small in the picture. Raise it to the camera.', sliver: 'Too small in the picture. Raise it to the camera.', 'crop-too-small': 'Too small in the picture. Raise it to the camera.',
    'too-big': 'That looked bigger than the object. Hold only the object.', 'no-mask': 'I couldn’t pick it out. Hold it over a clear part of the desk.', blurry: 'That one was blurred. Hold it still for a moment.',
    'same-view': 'That looks like the last view. Turn it a little more.', 'no-picture': null });
  assert.equal(cap().step, 'raise', 'a try that kept nothing never moves the prompt on'); assert.equal(cap().tried, 11);
  stage.viewMissed(2, 'blurry'); assert.equal(cap().tried, 11, 'a try for another object is not this capture’s');
  // the first kept view answers "raise it": the prompt becomes "turn it", and the reason goes
  assert.deepEqual(await stage.addView(1, 200001), { views: 2, over: false });
  assert.deepEqual([cap().step, cap().why, cap().kept], ['round', null, 1]);
  assert.deepEqual([copy().sides.length, copy().sideIndex, copy().showing], [1, 1, 'front'], 'the new view shows as it is kept');
  assert.equal(await stage.addView(2, 200002), null, 'a view of another object is not added');
  assert.deepEqual(calls.said, [CAPTURE_PICK_UP, CAPTURE_LINES.round], 'each prompt once, as its step begins');
  assert.deepEqual([captureDots(copy(), cap()).kept, captureDots(copy(), cap()).wanted], [1, ROUND_MAX], 'the dots: round views kept, of how many wanted');
  // it advances by itself: no new view for CAPTURE_IDLE_MS on "turn it round" and the prompt is "turn it over"
  assert.equal(CAPTURE_IDLE_MS, 12_000);
  quiet(CAPTURE_IDLE_MS - 1); assert.equal(cap().step, 'round', 'not before');
  stage.viewMissed(1, 'same-view'); quiet(1);
  assert.deepEqual([cap().step, cap().why], ['over', null], 'a try that kept nothing does not hold the step open; the reason goes with the step');
  assert.deepEqual(calls.said.at(-1), CAPTURE_LINES.over);
  assert.deepEqual(await stage.addView(1, 200003), { views: 3, over: true });
  assert.deepEqual([copy().over.length, copy().showing, copy().overIndex], [1, 'back', 0]);
  assert.deepEqual([captureDots(copy(), cap()).kept, captureDots(copy(), cap()).wanted], [1, OVER_MAX]);
  // a kept view restarts the quiet time; then no new view for CAPTURE_IDLE_MS ends the capture
  quiet(CAPTURE_IDLE_MS - 1); assert.ok(stage.state().capture, 'the kept view restarted the quiet time');
  quiet(1);
  assert.equal(stage.state().capture, null, 'after turning it over, no new view for that long ends it');
  assert.deepEqual(stage.state().captured, { replicaId: copy().id, views: 3 }, 'the preview says what was captured');
  assert.deepEqual(calls.said.length, 3, 'nothing is said at the end; three prompts, each once');
});

await provesAsync({ ...C, id: 'v688.capture.picking_the_object_up_with_its_copy_enlarged_starts_it', sourceRef: 'ReplicaStage.objectPickedUp / expand / captureTick' }, async () => {
  // point-and-hold lifted the copy (the object is still on the desk); enlarged; then the object is picked up: no button
  const { stage, calls, of, copy, quiet } = rig();
  await stage.liftObject(object(1), 'point-hold', { mirror: false });
  assert.equal(stage.objectPickedUp(2), false, 'another object picked up starts nothing');
  assert.equal(stage.objectPickedUp(1), false, 'not while the copy is small: nothing was asked for yet');
  stage.objectReturned(1); stage.expand();
  assert.equal(stage.state().capture, null, 'enlarging alone starts nothing while the object lies on the desk');
  assert.equal(stage.objectPickedUp(1), true);
  const c = stage.state().capture!;
  assert.deepEqual([c.by, c.step, captureLine(c)], ['pickup', 'raise', CAPTURE_LINES.raise], 'it is already in the hand: raise it');
  assert.deepEqual([calls.capture, calls.said], [[true], [CAPTURE_LINES.raise]]);
  assert.equal(stage.objectPickedUp(1), true, 'already capturing it');
  await stage.addView(1, 200001);
  stage.objectReturned(1);
  assert.deepEqual([of('desk-capture')[0]!.startedByPickup, of('desk-capture')[0]!.startedByButton, of('desk-capture')[0]!.setDown], [true, false, true], 'setting it down is "done"');
  assert.deepEqual(stage.state().captured, { replicaId: copy().id, views: 2 });
  stage.apply({ type: 'step', dir: 1 });
  assert.equal(stage.state().captured, null, 'turning the copy clears the notice');
  // picked up first (the copy peeled off as it left), enlarged afterwards: enlarging alone starts nothing (he may only
  // want to look); set down and picked up again, it starts
  const b = rig();
  b.stage.objectPickedUp(3); await b.stage.liftObject(object(3), 'pickup', { mirror: false });
  b.stage.expand();
  assert.equal(b.stage.state().capture, null, 'enlarging never starts a capture by itself');
  b.stage.objectReturned(3); assert.equal(b.stage.objectPickedUp(3), true);
  assert.deepEqual([b.stage.state().capture?.by, b.stage.state().capture?.number], ['pickup', 3]);
  // "raise it" waits for its first view, but not for ever: hand gestures are off during a capture
  assert.equal(CAPTURE_RAISE_IDLE_MS, 30_000);
  b.quiet(CAPTURE_RAISE_IDLE_MS - 1); assert.ok(b.stage.state().capture);
  b.quiet(1);
  assert.deepEqual([b.stage.state().capture, b.of('desk-capture')[0]!.idle, b.stage.state().captured], [null, true, null], 'nothing kept: nothing is said to have been captured');
  void quiet;
});

await provesAsync({ ...C, id: 'v688.capture.keeps_at_most_twelve_views_and_says_what_it_kept', sourceRef: 'ROUND_MAX, OVER_MAX, VIEWS_MAX; ReplicaStage.endCapture → desk-capture' }, async () => {
  assert.deepEqual([ROUND_MAX, OVER_MAX, VIEWS_MAX], [8, 3, 12], 'the at-rest picture, eight round, three turned over');
  const { stage, calls, of, copy, capturing, advance } = rig();
  await capturing(4, 'point-hold');
  stage.viewMissed(4, 'blurry'); stage.viewMissed(4, 'blurry'); stage.viewMissed(4, 'too-big');
  for (let k = 0; k < ROUND_MAX; k++) assert.deepEqual(await stage.addView(4, 200100 + k), { views: 2 + k, over: false });
  assert.equal(stage.state().capture!.step, 'over', 'eight round views: the prompt moves on by itself');
  assert.equal(copy().sides.length, ROUND_MAX);
  advance(4000);
  for (let k = 0; k < OVER_MAX; k++) assert.deepEqual(await stage.addView(4, 200200 + k), { views: 2 + ROUND_MAX + k, over: true });
  assert.equal(stage.state().capture, null, 'twelve views: the capture ends itself');
  assert.equal(await stage.addView(4, 200300), null, 'nothing is added after it ended');
  assert.deepEqual([copy().sides.length, copy().over.length, turntableOf(copy()).views, canCapture(copy())], [8, 3, VIEWS_MAX, false]);
  assert.deepEqual(calls.capture, [true, false], 'LocAI Senses was told to stop');
  const [row] = of('desk-capture');
  assert.deepEqual({ ...row, ms: 0 }, { number: 4, views: 12, round: 8, over: 3, tried: 14, kept: 11, ms: 0, byPickup: false, byPointHold: true, byButton: false, idle: false, full: true, setDown: false, closed: false, stopped: false, startedByPickup: false, startedByButton: true,
    noForeground: 0, onlyHand: 0, mostlyHand: 0, tooSmall: 0, tooBig: 1, blurry: 2, sameView: 0, noMask: 0 });
  assert.ok((row!.ms as number) >= 4000, `how long it took (${row!.ms})`);
  for (const v of Object.values(row!)) assert.ok(typeof v === 'number' || typeof v === 'boolean', 'numbers and flags only');
});

await provesAsync({ ...C, id: 'v688.capture.ends_when_set_down_shrunk_shelved_let_go_or_idle', sourceRef: 'ReplicaStage.objectReturned / collapse / dock / dismiss / captureTick' }, async () => {
  for (const [how, flag] of [['set-down', 'setDown'], ['shrink', 'closed'], ['shelf', 'closed'], ['let-go', 'closed'], ['idle', 'idle']] as const) {
    const { stage, calls, of, capturing, quiet } = rig();
    await capturing();
    await stage.addView(1, 200001);
    if (how === 'set-down') { stage.objectReturned(2); assert.ok(stage.state().capture, 'another object set down changes nothing'); stage.objectReturned(1); }
    else if (how === 'shrink') stage.collapse(); else if (how === 'shelf') stage.dock(); else if (how === 'let-go') stage.dismiss(stage.state().stage!.id); else { quiet(CAPTURE_IDLE_MS); quiet(CAPTURE_IDLE_MS); }   // round → over → ended
    assert.equal(stage.state().capture, null, how); assert.deepEqual(calls.capture, [true, false], how);
    assert.deepEqual([of('desk-capture').length, of('desk-capture')[0]![flag], of('desk-capture')[0]!.kept], [1, true, 1], how);
  }
  // it can be taken up again: a copy that has round views goes on with them
  const { stage, capturing } = rig();
  await capturing(); await stage.addView(1, 200001); stage.objectReturned(1);
  assert.equal(stage.startCapture(), true); assert.equal(stage.state().capture!.step, 'round');
});

await provesAsync({ ...C, id: 'v688.capture.desk_watch_adds_kept_views_and_records_each_try', sourceRef: 'DeskWatch.deskSide → ReplicaStage.addView / viewMissed → desk-side' }, async () => {
  const rows: Rec[] = [];
  let at = 0;
  const stage = new ReplicaStage({ lift: async () => found(), record: () => {}, now: () => at, momentMs: 5 });
  const quiet = (ms: number) => { at += ms; stage.frame({ hands: [], sourceWidth: 640, sourceHeight: 480 } as never, { armed: false, mirror: false, sensitivity: 0.5 }, at); };
  const watch = new DeskWatch({ stage, record: (event, metrics) => rows.push({ event, metrics: metrics as unknown as Record<string, number | boolean> }) });
  stage.runStarted('desk', null); watch.start(CORNERS);
  const ev = (id: number, kind: 'appeared' | 'removed') => ({ id, kind, box: { x: 0.4, y: 0.4, w: 0.1, h: 0.1 }, outline: [[0.4, 0.4], [0.5, 0.4], [0.5, 0.5], [0.4, 0.5]] as Array<[number, number]>, share: 0.02, cells: 6, live: 40, ref: 4 });
  const frame = (events: ReturnType<typeof ev>[]) => watch.frame({ seq: 1, hands: [], receivedAt: 0, sentAt: 0, captureToSendMs: 0, analyzeMs: 0, cpuPercent: 0, sourceWidth: 1920, sourceHeight: 1080, desk: { state: 'watching', noise: 0, changed: 0, recalibrate: false, relearned: false, events } } as never, { armed: true, mirror: false, sensitivity: 0.5 });
  frame([ev(1, 'appeared')]); watch.deskObject({ id: 1, found: true, fromInstance: true, instances: 1, inside: 0.9, cover: 0.9, score: 0.9, picture: true, box: { x: 0.4, y: 0.4, w: 0.1, h: 0.1 }, outline: [[0.4, 0.4], [0.5, 0.4], [0.5, 0.5], [0.4, 0.5]] });
  const number = watch.objects()[0]!.number;
  watch.selectByTag(number); watch.liftSelected(false); await tick(10);
  assert.equal(stage.state().stage?.objectNumber, number, 'lifted with the button');
  frame([ev(2, 'removed')]);   // Ty picks the object itself up
  const side = () => rows.filter(r => r.event === 'desk-side').map(r => r.metrics);
  // no capture on: a view LocAI Senses kept is not added (it only tries during a capture; this is the guard)
  await watch.deskSide({ object: 2, side: 200001, n: 1, found: true });
  assert.deepEqual([stage.state().stage!.sides.length, side()[0]!.added, side()[0]!.found], [0, false, true]);
  stage.expand(); stage.startCapture();
  await watch.deskSide({ object: 2, side: 200002, n: 0, found: false, reason: 'blurry', ratio: 1.4, sharp: 0.9, handShare: 0.31, difference: -1 });
  assert.equal(stage.state().capture!.why, 'blurry');
  await watch.deskSide({ object: 2, side: 200003, n: 1, found: true, sharp: 6.25, handShare: 0.3, difference: -1 });
  await watch.deskSide({ object: 2, side: 200004, n: 1, found: false, reason: 'same-view', ratio: 1.2, sharp: 6, handShare: 0.3, difference: 0.021 });
  await watch.deskSide({ object: 2, side: 200005, n: 1, found: false, reason: 'mostly-hand', ratio: 0.5, handShare: 0.82 });
  quiet(CAPTURE_IDLE_MS);   // no new round view for that long: "turn it over"
  await watch.deskSide({ object: 2, side: 200006, n: 2, found: true, sharp: 5, handShare: 0.2, difference: 0.3 });
  assert.deepEqual([stage.state().stage!.sides.length, stage.state().stage!.over.length], [1, 1]);
  assert.deepEqual(side().slice(1).map(r => [r.added, r.sides, r.blurry, r.sameView, r.mostlyHand, r.over, r.sharp, r.handShare, r.difference, r.ratio]), [
    [false, 1, true, false, false, false, 0.9, 0.31, -1, 1.4], [true, 2, false, false, false, false, 6.25, 0.3, -1, -1], [false, 2, false, true, false, false, 6, 0.3, 0.021, 1.2],
    [false, 2, false, false, true, false, -1, 0.82, -1, 0.5], [true, 3, false, false, false, true, 5, 0.2, 0.3, -1]], 'one row a try: kept or why not, and the numbers the gates read');
  // set down again: the capture is over
  frame([ev(3, 'appeared')]);
  assert.equal(stage.state().capture, null);
  watch.stop(); stage.clear();
});

await provesAsync({ ...C, id: 'v688.turntable.rotate_steps_through_the_views_and_flip_turns_it_over', sourceRef: 'ReplicaStage.apply(rotate | step | flip) → step / recordTurn; turntableOf; turntableLine' }, async () => {
  const { stage, of, copy, capturing, quiet } = rig();
  await stage.liftObject(object(1), 'pickup', { mirror: false });
  assert.equal(turntableLine(copy()), 'One view');
  stage.apply({ type: 'rotate', degrees: 30 }, 'gesture');
  assert.deepEqual([copy().rotation, of('desk-turntable').length], [30, 0], 'one view: turning turns the picture, as before');
  stage.resetSize(); stage.expand(); stage.startCapture();
  for (const id of [200001, 200002, 200003]) await stage.addView(1, id);
  quiet(CAPTURE_IDLE_MS); await stage.addView(1, 200004); await stage.addView(1, 200005); stage.objectReturned(1); stage.collapse();
  stage.apply({ type: 'flip' });   // back to the round set (the last view kept was turned over)
  const order = [copy().front, ...copy().sides].map(s => s.sha256);
  assert.equal(new Set(order).size, 4, 'four different views, in capture order');
  assert.equal(TURN_STEP_DEG, 25);
  const at = () => { const t = turntableOf(copy()); return [t.index, t.of, t.over]; };
  assert.deepEqual(at(), [4, 4, false]); assert.equal(turntableLine(copy()), 'View 4 of 4 · 6 views in all', 'the stage says how many views and which one');
  // the rotate gesture: every TURN_STEP_DEG is one view on, round and round; less than a step carries over
  const before = of('desk-turntable').length, seen: Array<string | null> = [];
  stage.apply({ type: 'rotate', degrees: 10 }, 'gesture'); assert.deepEqual(at(), [4, 4, false], '10°: not a step yet');
  for (let k = 0; k < 4; k++) { stage.apply({ type: 'rotate', degrees: 12.5 }, 'gesture'); stage.apply({ type: 'rotate', degrees: 12.5 }, 'gesture'); seen.push(shownSide(copy()).sha256); }
  assert.deepEqual(seen, [order[0], order[1], order[2], order[3]], 'every view, in capture order, and round again to the last');
  assert.equal(copy().rotation, 0, 'with several views the turn steps; it does not spin the picture');
  stage.apply({ type: 'rotate', degrees: -65 }, 'gesture'); assert.deepEqual(at(), [2, 4, false], 'the other way: the 10° carried and 65° back are two steps back');
  const steps = of('desk-turntable').slice(before);
  assert.deepEqual(steps.map(r => r.index), [1, 2, 3, 4, 3, 2]); assert.ok(steps.every(r => r.byGesture === true && r.byButton === false && r.flip === false && r.views === 6 && r.of === 4 && r.kept === false && r.number === 1));
  // the flip gesture goes to the turned-over set; stepping stays inside it
  stage.apply({ type: 'flip' }, 'gesture');
  assert.deepEqual(at(), [2, 2, true]); assert.equal(turntableLine(copy()), 'View 2 of 2 · turned over · 6 views in all');
  assert.deepEqual(replicaViews(copy()).map(s => s.sha256), copy().over.map(s => s.sha256));
  stage.apply({ type: 'rotate', degrees: 25 }, 'gesture'); assert.deepEqual(at(), [1, 2, true]);
  assert.equal(shownSide(copy()).sha256, copy().over[0]!.sha256);
  // the mouse: the same with buttons
  stage.apply({ type: 'step', dir: 1 }); assert.deepEqual(at(), [2, 2, true]);
  stage.apply({ type: 'flip' }); assert.deepEqual(at(), [2, 4, false], 'back to the round set, where it was');
  stage.apply({ type: 'step', dir: -1 }); stage.apply({ type: 'step', dir: -1 }); assert.deepEqual(at(), [4, 4, false], 'round the other way past the front');
  const last = of('desk-turntable').slice(-5);
  assert.deepEqual(last.map(r => [r.flip, r.over, r.byGesture, r.byButton]), [[false, true, true, false], [false, true, false, true], [true, false, false, true], [false, false, false, true], [false, false, false, true]]);
  for (const r of of('desk-turntable')) for (const v of Object.values(r)) assert.ok(typeof v === 'number' || typeof v === 'boolean');
  void capturing;
});

await provesAsync({ ...C, id: 'v688.turntable.tai_is_shown_the_view_that_is_showing', sourceRef: 'ReplicaStage.ask → shownSide → look({sha256})' }, async () => {
  const { stage, calls, copy, capturing } = rig();
  await capturing(); await stage.addView(1, 200001); await stage.addView(1, 200002); stage.objectReturned(1);
  stage.apply({ type: 'step', dir: -1 });
  const showing = shownSide(copy());
  assert.equal(showing.sha256, copy().sides[0]!.sha256); assert.notEqual(showing.sha256, copy().front.sha256);
  await stage.ask(QUESTIONS.what);
  assert.deepEqual(calls.look, [showing.sha256], 'the look is of the view on the stage, not the front');
  const looks = readFileSync('src/utils/tai/senses/deskLook.ts', 'utf8');
  assert.match(looks, /this\.deps\.showing\?\.\(o\.number\)/, 'a spoken look at the object asks for the view showing first');
});

proves({ ...C, id: 'v688.turntable.a_kept_object_keeps_its_turntable_within_the_cap', sourceRef: 'replicaStage.turntableViews / addReplica({views}); keptObjects.fitKeptViews' }, () => {
  const png = (n: number) => new Uint8Array(fixtureCutoutPng(48, 32, n));
  const stage = new ReplicaStage({ record: () => {} }); stage.runStarted('desk', null);
  const views = [{ png: png(1), over: false }, { png: png(2), over: false }, { png: png(3), over: true }];
  stage.addReplica({ front: png(9), views, name: 'capo' });
  const rep = stage.state().stage!;
  assert.deepEqual([rep.sides.length, rep.over.length, turntableOf(rep).views, rep.origin], [2, 1, 4, 'kept'], 'put back with its turntable');
  assert.deepEqual(turntableViews(rep).map(v => [createHash('sha256').update(v.png).digest('hex'), v.over]), views.map(v => [createHash('sha256').update(v.png).digest('hex'), v.over]), 'the same views, in capture order');
  assert.deepEqual(stage.expandedReplica()!.views.length, 3);
  stage.apply({ type: 'step', dir: 1 }); assert.equal(turntableOf(stage.state().stage!).index, 2, 'and it turns');
  // an object kept before the turntable had one other side: it is the turned-over set
  stage.addReplica({ front: png(9), back: png(8) });
  assert.deepEqual([stage.state().stage!.sides.length, stage.state().stage!.over.length], [0, 1]);
  stage.clear();
  // the cap: 11 views besides the front and 12 MB for one object's pictures. Dropped first: the round view kept last.
  assert.deepEqual([KEPT_VIEWS_MAX, KEPT_OBJECT_MAX_BYTES], [11, 12 * 1024 * 1024]);
  const MB = 1024 * 1024, v = (id: string, mb: number, over = false) => ({ id, png: { size: mb * MB }, over });
  const all = [v('r1', 2), v('r2', 2), v('r3', 2), v('r4', 2), v('o1', 2, true), v('o2', 2, true)];
  assert.deepEqual(fitKeptViews(1 * MB, all.slice(0, 5)), { views: all.slice(0, 5), dropped: 0 }, '11 MB: all of it');
  assert.deepEqual(fitKeptViews(1 * MB, all).views.map(x => x.id), ['r1', 'r2', 'r3', 'o1', 'o2'], '13 MB: the last round view goes first');
  assert.deepEqual(fitKeptViews(5 * MB, all).views.map(x => x.id), ['r1', 'o1', 'o2'], 'then the one before it');
  assert.deepEqual(fitKeptViews(11 * MB, all), { views: [], dropped: 6 }, 'the front is never dropped: with no room, no views');
  assert.deepEqual(fitKeptViews(9 * MB, [v('r1', 2), v('o1', 2, true), v('o2', 2, true)]).views.map(x => x.id), ['o1'], 'with no round view left, the turned-over views, last first');
  assert.equal(fitKeptViews(0, Array.from({ length: 13 }, (_, i) => v(`r${i}`, 0.1))).views.length, 11, 'never more than eleven');
});

proves({ ...C, id: 'v688.turntable.the_old_more_sides_path_is_gone', sourceRef: 'replicaStage exports; ReplicaLayer.tsx; DeskMemory.swift; desk-memory.mjs' }, () => {
  const names = new Set([...Object.keys(stageModule), ...Object.getOwnPropertyNames(ReplicaStage.prototype)]);
  for (const gone of ['SIDES_MAX', 'SIDES_WINDOW_MS', 'openSides', 'closeSides', 'sidesStatus', 'sidesLine', 'PICK_UP_FOR_SIDES', 'addSide', 'sideMissed']) assert.equal(names.has(gone), false, `${gone} is removed, not left beside the turntable`);
  for (const f of ['src/utils/tai/senses/replicaStage.ts', 'src/utils/tai/senses/deskWatch.ts', 'src/components/desklab/ReplicaLayer.tsx', 'scripts/tai-native/Senses/DeskMemory.swift', 'scripts/tai-native/Senses/HandPoseModule.swift', 'scripts/tai-native/desk-memory.mjs']) {
    const text = readFileSync(f, 'utf8');
    assert.doesNotMatch(text, /SIDES_MAX|SIDES_WINDOW_MS|openSides|closeSides|more sides\./, f);
  }
});

finishEvidenceSuite('v6.8.8 D1 — guided capture and the turntable: prompts, caps, steps by gesture and by button, what TAI is shown, what is kept');
