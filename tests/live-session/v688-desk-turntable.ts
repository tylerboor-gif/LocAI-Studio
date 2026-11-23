// v6.8.8 D1R — capture from the hand and the turntable (senses/replicaStage.ts, deskWatch.ts, objects/keptObjects.ts), off the Mac.
// A capture starts with one control, with nothing selected, lifted or enlarged, and is tied to no desk object: its tries
// are counted by its own id. Prompts come one at a time and a try that kept nothing coaches the next. It ends when the
// hand holds nothing three tries in a row, when no hand is in the picture, when the sets are full or when no new view
// comes; then its copy is made from the views (the first is the front) and put on the stage with its turntable. Discard
// ends a capture keeping nothing, or lets the copy on the stage go. The arrow keys go through every view; the rotate
// gesture steps the set showing, the flip goes to the turned-over set; TAI is shown the view that is showing; a kept
// object keeps its turntable within the size cap. The old routes (pick-up start, "See more of it") are gone.
import '../support/setup';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { fixtureCutoutPng } from '../../scripts/tai-native/fixture-senses.mjs';
import * as stageModule from '../../src/utils/tai/senses/replicaStage';
import { ReplicaStage, CAPTURE_DISCARDED, CAPTURE_GONE_MS, CAPTURE_HOLD_UP, CAPTURE_IDLE_MS, CAPTURE_LINES, CAPTURE_RAISE_IDLE_MS, CAPTURE_RELEASED_TRIES, SHELF_MAX, captureDots, captureLine, captureNewest, noCopyLine, OVER_MAX, QUESTIONS, ROUND_MAX, SIDE_REASON_LINES, TURN_STEP_DEG, VIEWS_MAX, replicaViews, shownSide, turntableLine, turntableOf, turntableViews, type CaptureTry, type HeldStatus, type ReplicaStageDeps } from '../../src/utils/tai/senses/replicaStage';
import { DeskWatch } from '../../src/utils/tai/senses/deskWatch';
import { pngDataUri, type LiftResult } from '../../src/utils/tai/senses/objectLift';
import { confirmLook, resetLookForTests } from '../../src/utils/tai/senses/look';
import { fitKeptViews, KEPT_OBJECT_MAX_BYTES, KEPT_VIEWS_MAX } from '../../src/utils/tai/objects/keptObjects';
import { setNativeTransportForTests } from '../../src/utils/tai/nativeClient';
import type { DeskSideReason } from '../../src/utils/tai/senses/deskProtocol';
import { proves, provesAsync, finishEvidenceSuite } from '../support/evidence';

setNativeTransportForTests((async () => Response.json({ ok: true })) as typeof fetch);
const C = { claim: undefined as never, evidence: 'production-behavior' as const };
const tick = (ms = 2) => new Promise(r => setTimeout(r, ms));
let made = 0;
const found = (): LiftResult => { const png = new Uint8Array(fixtureCutoutPng(48, 32, ++made)); return { found: true, png, dataUri: pngDataUri(png), sha256: createHash('sha256').update(png).digest('hex'), width: 48, height: 32, bytes: png.length, box: { x: 0.4, y: 0.4, w: 0.2, h: 0.2 }, analyzeMs: 30, stillWidth: 1920, stillHeight: 1080, hands: 0, stillMs: 0, totalMs: 40, warm: false, camera: 'external' }; };
const object = (number: number) => ({ number, pictureId: 100 + number, box: { x: 0.4, y: 0.4, w: 0.2, h: 0.2 }, name: null });
const HAND = { chirality: 'right', confidence: 0.9, joints: { wrist: [0.5, 0.6, 0.9], middleMCP: [0.5, 0.45, 0.9] } };
type Rec = { event: string; metrics: Record<string, number | boolean> };

function rig() {
  resetLookForTests();
  const calls = { capture: [] as boolean[], look: [] as string[], records: [] as Rec[], said: [] as string[], lifted: [] as number[] };
  let clock = 10_000, refs = 0, sense = 300000, side = 200000;
  const deps: ReplicaStageDeps = {
    lift: async id => { calls.lifted.push(id); clock += 50; await tick(1); return found(); },
    // LocAI Senses answers a start with its own id for the capture
    capture: async on => { calls.capture.push(on); return on ? { object: ++sense } : { object: 0 }; }, say: text => { calls.said.push(text); },
    look: async side => { calls.look.push(side.sha256); return { imageRef: `img-${++refs}`, expiresAt: Date.now() + 120_000, sha256: side.sha256, preview: side.dataUri, source: 'camera', width: side.width, height: side.height, bytes: side.bytes, captureMs: null, meanLuminance: null, luminanceSpread: null, kept: false, fixture: true } as never; },
    confirm: opts => confirmLook(opts, async () => ({ ok: true, confirmed: true })),
    record: (event, metrics) => { calls.records.push({ event, metrics }); }, now: () => clock, momentMs: 5,
  };
  const stage = new ReplicaStage(deps);
  stage.setTai({ unavailable: () => null, ask: async () => undefined });
  stage.runStarted('desk', null);
  const of = (event: string) => calls.records.filter(r => r.event === event).map(r => r.metrics);
  const copy = () => stage.state().stage!, cap = () => stage.state().capture!;
  /** an analysed frame `ms` later (a capture advances by itself on frames), with `hands` hands in view and what LocAI Senses says */
  const frame = (ms: number, hands = 1, held?: HeldStatus) => { clock += ms; stage.frame({ hands: Array.from({ length: hands }, () => HAND), sourceWidth: 640, sourceHeight: 480, ...(held ? { held } : {}) } as never, { armed: false, mirror: false, sensitivity: 0.5 }, clock); };
  /** a capture is on and LocAI Senses' id for it is known */
  const start = async () => { assert.equal(stage.startCapture(), true); await tick(); return sense; };
  /** LocAI Senses kept a view / a try kept nothing (the hand held something unless told otherwise) */
  const view = (o: Partial<CaptureTry> = {}) => stage.addView({ object: sense, side: ++side, found: true, held: true, following: true, ...o });
  const miss = (reason: DeskSideReason, o: Partial<CaptureTry> = {}) => stage.viewMissed({ object: sense, side: ++side, found: false, reason, held: true, following: true, ...o });
  /** a finished capture with `round` round views and `over` turned-over ones (its copy is on the stage) */
  const captured = async (round: number, over = 0) => {
    await start(); await view();
    for (let k = 0; k < round; k++) await view();
    if (over) { frame(CAPTURE_IDLE_MS); for (let k = 0; k < over; k++) await view(); }
    if (stage.state().capture) { frame(CAPTURE_IDLE_MS); if (stage.state().capture) frame(CAPTURE_IDLE_MS); }
    assert.equal(stage.state().capture, null);
  };
  return { stage, calls, of, copy, cap, frame, start, view, miss, captured, id: () => sense };
}

await provesAsync({ ...C, id: 'v688.capture.starts_from_the_hand_with_nothing_selected_lifted_or_enlarged', sourceRef: 'ReplicaStage.startCapture / runStarted (live) / clear' }, async () => {
  const idle = new ReplicaStage({ record: () => {} });
  assert.deepEqual([idle.state().live, idle.startCapture()], [false, false], 'no camera running: nothing to capture');
  idle.runStarted('desk', null, 'on-demand', false);
  assert.deepEqual([idle.state().live, idle.startCapture()], [false, false], 'a replayed clip has no camera either');
  const { stage, calls, cap } = rig();
  assert.deepEqual([stage.state().live, stage.state().stage, stage.state().expanded], [true, null, false], 'the camera runs; nothing is selected, lifted or enlarged');
  assert.equal(stage.startCapture('button'), true);
  assert.deepEqual(calls.capture, [true], 'LocAI Senses is asked for a capture from the hand');
  assert.deepEqual([cap().number, cap().step, cap().by, cap().front, cap().following], [1, 'raise', 'button', null, false]);
  assert.equal(captureLine(cap()), CAPTURE_HOLD_UP); assert.equal(CAPTURE_HOLD_UP, 'Hold it up to the camera.');
  assert.deepEqual(calls.said, [CAPTURE_HOLD_UP], 'the prompt is handed over to be spoken, once');
  assert.equal(stage.state().stage, null, 'no copy exists while it is captured');
  assert.equal(stage.startCapture(), false, 'one capture at a time');
  stage.clear();
  assert.deepEqual([calls.capture, stage.state().capture, stage.state().stage], [[true, false], null, null], 'Stop ends it and keeps nothing');
  // the C key is the same start; an enlarged copy on the stage is shrunk out of the way and otherwise left alone
  const b = rig();
  await b.stage.liftObject(object(7), 'point-hold', { mirror: false }); b.stage.expand();
  assert.equal(b.stage.startCapture('key'), true);
  assert.deepEqual([b.cap().by, b.stage.state().expanded, b.copy().objectNumber, b.copy().sides.length], ['key', false, 7, 0]);
});

await provesAsync({ ...C, id: 'v688.capture.has_its_own_identity_no_desk_object_number_decides_a_view', sourceRef: 'ReplicaStage.captureFor / addView / viewMissed (cause A: the number comparison is gone)' }, async () => {
  // Checkpoint D1: 42 views reached no capture because the view's object number (a "removed" event) was not the enlarged
  // copy's (from pointing). Now a copy of desk object 7 is on the stage and the capture counts every try LocAI Senses
  // makes for it, by the capture's own id.
  const { stage, cap, copy, start, view, miss, id } = rig();
  await stage.liftObject(object(7), 'point-hold', { mirror: false });
  const sense = await start();
  assert.ok(sense > 300000 && cap().sense === sense, 'the id LocAI Senses gave this capture');
  assert.deepEqual(await view(), { views: 1, over: false, number: 1 });
  assert.equal(miss('blurry'), 1);
  assert.deepEqual([cap().tried, cap().kept, copy().objectNumber, copy().sides.length], [2, 1, 7, 0], 'both tries counted; the lifted copy keeps its one picture');
  assert.equal(await view({ object: sense - 1 }), null, 'a try under another id is not this capture’s');
  assert.equal(miss('blurry', { object: 7 }), null); assert.equal(cap().tried, 2);
  // a late try of a capture that has ended is never counted for the next one, even before LocAI Senses' answer is in
  stage.discard();
  assert.equal(stage.startCapture(), true);
  assert.equal(cap().sense, null, 'the answer is not in yet');
  assert.equal(await view({ object: sense }), null, 'the ended capture’s try');
  assert.deepEqual(await view({ object: sense + 1 }), { views: 1, over: false, number: 2 }, 'the new capture’s own try, taken as its own');
  assert.equal(cap().sense, sense + 1); void id;
});

await provesAsync({ ...C, id: 'v688.capture.prompts_one_at_a_time_coached_by_why_nothing_was_kept', sourceRef: 'ReplicaStage.addView / viewMissed / captureTick; CAPTURE_LINES; SIDE_REASON_LINES' }, async () => {
  const { stage, calls, cap, copy, frame, start, view, miss, id } = rig();
  assert.deepEqual(CAPTURE_LINES, { raise: 'Raise it to the camera.', round: 'Turn it slowly, all the way round.', over: 'Turn it over.' }, 'short enough to read large on the preview, and to be spoken');
  await start();
  // until a hand is seen to hold something: "Hold it up to the camera."; once LocAI Senses follows one: "Raise it"
  miss('only-hand', { held: false, following: false });
  assert.deepEqual([captureLine(cap()), cap().following], [CAPTURE_HOLD_UP, false]);
  frame(100, 1, { object: id(), following: true, lost: 0, views: 0 });
  assert.deepEqual([captureLine(cap()), cap().following], [CAPTURE_LINES.raise, true]);
  // every reason a try can keep nothing has one line Ty can act on (no-picture: nothing to say)
  const lines: Record<string, string | null> = {};
  for (const why of ['no-foreground', 'only-hand', 'mostly-hand', 'too-small', 'sliver', 'crop-too-small', 'too-big', 'no-mask', 'blurry', 'same-view', 'no-picture'] as const) { miss(why); assert.equal(cap().why, why); lines[why] = SIDE_REASON_LINES[why]; }
  assert.deepEqual(lines, { 'no-foreground': 'I couldn’t pick it out. Hold it over a clear part of the desk.', 'only-hand': 'I mostly saw your hand. Hold it by the edges.', 'mostly-hand': 'I mostly saw your hand. Hold it by the edges.',
    'too-small': 'Too small in the picture. Raise it to the camera.', sliver: 'Too small in the picture. Raise it to the camera.', 'crop-too-small': 'Too small in the picture. Raise it to the camera.',
    'too-big': 'That looked bigger than the object. Hold only the object.', 'no-mask': 'I couldn’t pick it out. Hold it over a clear part of the desk.', blurry: 'That one was blurred. Hold it still for a moment.',
    'same-view': 'That looks like the last view. Turn it a little more.', 'no-picture': null });
  assert.deepEqual([cap().step, cap().tried, captureNewest(cap())], ['raise', 12, null], 'a try that kept nothing never moves the prompt on');
  // the first kept view is the front and answers "raise it": the prompt becomes "turn it", and the reason goes
  assert.deepEqual(await view(), { views: 1, over: false, number: 1 });
  assert.deepEqual([cap().step, cap().why, cap().kept, !!cap().front, cap().sides.length], ['round', null, 1, true, 0]);
  assert.equal(captureNewest(cap()), cap().front, 'the view kept last is what the preview shows small');
  assert.deepEqual(calls.said, [CAPTURE_HOLD_UP, CAPTURE_LINES.round], 'each prompt once, as its step begins');
  assert.deepEqual(await view(), { views: 2, over: false, number: 1 });
  assert.deepEqual([captureDots(cap()), captureNewest(cap()) === cap().sides[0]], [{ kept: 1, wanted: ROUND_MAX }, true], 'the dots: round views kept, of how many wanted');
  // it advances by itself: no new view for CAPTURE_IDLE_MS on "turn it round" and the prompt is "turn it over"
  assert.equal(CAPTURE_IDLE_MS, 12_000);
  frame(CAPTURE_IDLE_MS - 1); assert.equal(cap().step, 'round', 'not before');
  miss('same-view'); frame(1);
  assert.deepEqual([cap().step, cap().why], ['over', null], 'a try that kept nothing does not hold the step open; the reason goes with the step');
  assert.deepEqual(calls.said.at(-1), CAPTURE_LINES.over);
  assert.deepEqual(await view(), { views: 3, over: true, number: 1 });
  assert.deepEqual(captureDots(cap()), { kept: 1, wanted: OVER_MAX });
  assert.equal(stage.state().stage, null, 'still no copy: it is made when the capture ends');
  // a kept view restarts the quiet time; then no new view for CAPTURE_IDLE_MS ends the capture, and the copy is made
  frame(CAPTURE_IDLE_MS - 1); assert.ok(stage.state().capture, 'the kept view restarted the quiet time');
  frame(1);
  assert.equal(stage.state().capture, null, 'after turning it over, no new view for that long ends it');
  assert.deepEqual([copy().origin, copy().sides.length, copy().over.length, copy().objectNumber, copy().captureNumber, copy().showing, turntableOf(copy()).index], ['capture', 1, 1, null, 1, 'front', 1], 'the copy is made from the views, the first as its front');
  assert.deepEqual(stage.state().captured, { replicaId: copy().id, views: 3 }, 'the preview says what was captured');
  assert.deepEqual(calls.said.length, 3, 'nothing is said at the end; three prompts, each once');
});

await provesAsync({ ...C, id: 'v688.capture.ends_when_the_hand_holds_nothing_the_sets_are_full_or_no_view_comes', sourceRef: 'ReplicaStage.viewMissed (released) / captureTick (hand-gone, idle) / addView (full) → endCapture → desk-capture' }, async () => {
  assert.deepEqual([CAPTURE_RELEASED_TRIES, CAPTURE_GONE_MS, CAPTURE_RAISE_IDLE_MS], [3, 6000, 30_000]);
  // released: after a kept view, three tries in a row in which no hand held anything (he set it down or opened his hand)
  const a = rig(); await a.start();
  for (let k = 0; k < 4; k++) a.miss('only-hand', { held: false, following: false });
  assert.ok(a.stage.state().capture, 'before any view is kept an empty hand ends nothing');
  await a.view();
  a.miss('only-hand', { held: false }); a.miss('no-foreground', { held: false }); a.miss('blurry'); assert.ok(a.stage.state().capture, 'a try in which something was held starts the count again');
  a.miss('only-hand', { held: false }); a.miss('only-hand', { held: false }); assert.ok(a.stage.state().capture);
  a.miss('only-hand', { held: false });
  assert.deepEqual([a.stage.state().capture, a.copy().origin, a.calls.capture], [null, 'capture', [true, false]], 'the third ends it; the copy is made');
  assert.deepEqual([a.of('desk-capture')[0]!.released, a.of('desk-capture')[0]!.notHeld, a.of('desk-capture')[0]!.kept, a.of('desk-capture')[0]!.copy], [true, 9, 1, true]);
  // hand-gone: after a kept view, no hand in the picture at all for CAPTURE_GONE_MS
  const b = rig(); await b.start();
  b.frame(CAPTURE_GONE_MS, 0); b.frame(CAPTURE_GONE_MS, 0); assert.ok(b.stage.state().capture, 'not before a view is kept');
  b.frame(100, 1); await b.view();
  b.frame(100, 0); b.frame(CAPTURE_GONE_MS - 200, 0); b.frame(100, 1); b.frame(CAPTURE_GONE_MS - 100, 1); assert.ok(b.stage.state().capture, 'a hand came back in time, and stays in view');
  b.frame(100, 0); b.frame(CAPTURE_GONE_MS, 0);
  assert.deepEqual([b.stage.state().capture, b.of('desk-capture')[0]!.handGone, b.copy().origin], [null, true, 'capture']);
  // idle on "raise it": nothing kept, so no copy, and the preview says why in one line
  const c = rig(); await c.start();
  c.miss('too-big', { held: false, following: false });
  c.frame(CAPTURE_RAISE_IDLE_MS - 1); assert.ok(c.stage.state().capture);
  c.frame(1);
  assert.deepEqual([c.stage.state().capture, c.stage.state().stage, c.stage.state().captured, c.of('desk-capture')[0]!.idle, c.of('desk-capture')[0]!.copy], [null, null, null, true, false]);
  assert.equal(c.stage.state().note, 'No copy was made: I never saw anything in your hand.');
  assert.equal(noCopyLine({ followed: true, missed: { blurry: 3, 'too-big': 1 } }), 'No copy was made: no view was kept. That one was blurred. Hold it still for a moment.');
  assert.equal(c.stage.startCapture(), true); assert.equal(c.stage.state().note, null, 'the line goes when the next capture starts');
});

await provesAsync({ ...C, id: 'v688.capture.keeps_at_most_twelve_views_and_says_what_it_kept', sourceRef: 'ROUND_MAX, OVER_MAX, VIEWS_MAX; ReplicaStage.endCapture → desk-capture' }, async () => {
  assert.deepEqual([ROUND_MAX, OVER_MAX, VIEWS_MAX], [8, 3, 12], 'the front, eight round, three turned over');
  const { stage, calls, of, copy, cap, frame, start, view, miss, id } = rig();
  frame(10, 2);
  await start();
  miss('blurry'); miss('blurry'); miss('too-big', { held: false, following: false });
  frame(4000, 2, { object: id(), following: true, lost: 0, views: 0 });
  assert.deepEqual(await view(), { views: 1, over: false, number: 1 });
  for (let k = 0; k < ROUND_MAX; k++) assert.deepEqual(await view(), { views: 2 + k, over: false, number: 1 });
  assert.equal(cap().step, 'over', 'eight round views: the prompt moves on by itself');
  for (let k = 0; k < OVER_MAX; k++) assert.deepEqual(await view(), { views: 2 + ROUND_MAX + k, over: true, number: 1 });
  assert.equal(stage.state().capture, null, 'twelve views: the capture ends itself');
  assert.equal(await view(), null, 'nothing is added after it ended');
  assert.deepEqual([copy().sides.length, copy().over.length, turntableOf(copy()).views], [8, 3, VIEWS_MAX]);
  assert.deepEqual(calls.capture, [true, false], 'LocAI Senses was told to stop');
  const [row] = of('desk-capture');
  assert.deepEqual({ ...row, ms: 0 }, { number: 1, views: 12, round: 8, over: 3, tried: 15, kept: 12, ms: 0, copy: true, byButton: true, byKey: false, idle: false, full: true, released: false, handGone: false, discarded: false, stopped: false,
    handsAtStart: 2, followed: true, lost: 0, notHeld: 1, noForeground: 0, onlyHand: 0, mostlyHand: 0, tooSmall: 0, tooBig: 1, blurry: 2, sameView: 0, noMask: 0, /* v6.8.8 D2 */ nothingNew: 0 });
  assert.ok((row!.ms as number) >= 4000, `how long it took (${row!.ms})`);
  for (const v of Object.values(row!)) assert.ok(typeof v === 'number' || typeof v === 'boolean', 'numbers and flags only');
});

await provesAsync({ ...C, id: 'v688.capture.followed_hand_that_leaves_is_said_and_counted', sourceRef: 'ReplicaStage.captureTick(held) → CaptureState.handLost / lost' }, async () => {
  const { stage, of, cap, frame, start, view, id } = rig();
  await start(); await view();
  frame(100, 1, { object: id(), following: true, lost: 0, views: 1 }); assert.equal(cap().handLost, false);
  frame(1100, 1, { object: id(), following: false, lost: 1, views: 1 });
  assert.deepEqual([cap().handLost, cap().lost, cap().following], [true, 1, false], 'the followed hand left the picture: the preview says so (another hand in view is not taken for it)');
  frame(100, 1, { object: id() - 1, following: true, lost: 0, views: 0 }); assert.equal(cap().handLost, true, 'a status of another capture changes nothing');
  frame(500, 1, { object: id(), following: true, lost: 1, views: 1 });
  assert.deepEqual([cap().handLost, cap().following], [false, true], 'picked up again when it returns');
  stage.discard();
  assert.deepEqual([of('desk-capture')[0]!.lost, of('desk-capture')[0]!.discarded], [1, true]);
});

await provesAsync({ ...C, id: 'v688.capture.discard_keeps_nothing_and_lets_the_copy_on_the_stage_go', sourceRef: 'ReplicaStage.discard → endCapture(discarded) | dismiss' }, async () => {
  const { stage, calls, of, copy, start, view, captured } = rig();
  assert.equal(stage.discard(), false, 'nothing to discard');
  await start(); await view(); await view();
  assert.equal(stage.discard(), true);
  assert.deepEqual([stage.state().capture, stage.state().stage, stage.state().note, calls.capture], [null, null, CAPTURE_DISCARDED, [true, false]], 'a capture in progress ends and keeps nothing, views or not');
  assert.deepEqual([of('desk-capture')[0]!.discarded, of('desk-capture')[0]!.copy, of('desk-capture')[0]!.kept], [true, false, 2]);
  await captured(2);
  const id = copy().id;
  assert.equal(stage.discard(), true); assert.deepEqual([stage.state().stage, stage.state().captured], [null, null], 'the copy on the stage: the same as "Let it go"');
  // a capture in progress is discarded before a copy on the stage is touched
  await stage.liftObject(object(3), 'button', { mirror: false }); await start();
  stage.discard(); assert.deepEqual([stage.state().capture, copy().objectNumber], [null, 3]);
  stage.discard(); assert.equal(stage.state().stage, null); void id;
});

await provesAsync({ ...C, id: 'v688.capture.its_copy_goes_on_the_stage_and_behaves_like_any_copy', sourceRef: 'ReplicaStage.endCapture → Replica {origin: capture} → dock / expandedReplica / ask' }, async () => {
  const { stage, calls, copy, captured, start } = rig();
  await stage.liftObject(object(5), 'pickup', { mirror: false });
  const lifted = copy().id;
  await captured(2, 1);
  assert.deepEqual([copy().origin, stage.state().shelf.map(r => r.id)], ['capture', [lifted]], 'the copy that was on the stage moves to the shelf');
  assert.deepEqual(stage.expandedReplica()!.views.map(v => v.over), [false, false, true], 'kept with all its views');
  assert.equal(stage.expandedReplica()!.front, copy().front.png);
  stage.expand(); await stage.ask(QUESTIONS.what);
  assert.deepEqual(calls.look, [copy().front.sha256], 'TAI can look at it (the view showing)');
  stage.dock(); assert.deepEqual([stage.state().stage, stage.state().shelf.length], [null, 2], 'it can be put on the shelf');
  // the stage and the shelf both full: a capture does not start, and the preview says why
  await captured(0); await stage.liftObject(object(6), 'button', { mirror: false });
  assert.equal(stage.state().shelf.length, SHELF_MAX);
  assert.equal(stage.startCapture(), false); assert.match(stage.state().note!, /shelf is full/i);
  stage.discard(); assert.equal(await start() > 0, true, 'with room again it starts');
});

await provesAsync({ ...C, id: 'v688.capture.desk_watch_records_each_try_without_a_work_area_or_a_desk_event', sourceRef: 'DeskWatch.deskSide → ReplicaStage.addView / viewMissed → desk-side' }, async () => {
  const rows: Rec[] = [];
  let at = 0;
  const stage = new ReplicaStage({ lift: async () => found(), record: () => {}, now: () => at, momentMs: 5 });
  const quiet = (ms: number) => { at += ms; stage.frame({ hands: [HAND], sourceWidth: 640, sourceHeight: 480 } as never, { armed: false, mirror: false, sensitivity: 0.5 }, at); };
  const watch = new DeskWatch({ stage, record: (event, metrics) => rows.push({ event, metrics: metrics as unknown as Record<string, number | boolean> }) });
  stage.runStarted('desk', null); watch.start(null);   // no work area marked: no desk memory, no desk events at all
  const side = () => rows.filter(r => r.event === 'desk-side').map(r => r.metrics);
  const S = 300001;
  // no capture on: a try is nobody's (LocAI Senses only tries during a capture; this is the guard)
  await watch.deskSide({ object: S, side: 200001, n: 0, found: false, reason: 'blurry' });
  assert.equal(side().length, 0);
  assert.equal(stage.startCapture(), true);
  await watch.deskSide({ object: S, side: 200002, n: 0, found: false, held: true, following: true, hands: 2, reason: 'blurry', sharp: 0.9, handShare: 0.31, difference: -1, palms: 2.5, behind: 0.1 });
  assert.equal(stage.state().capture!.why, 'blurry');
  await watch.deskSide({ object: S, side: 200003, n: 1, found: true, held: true, following: true, hands: 2, sharp: 6.25, handShare: 0.3, difference: -1 });
  await watch.deskSide({ object: S, side: 200004, n: 2, found: true, held: true, following: true, hands: 1, sharp: 6, handShare: 0.3, difference: 0.2 });
  await watch.deskSide({ object: S, side: 200005, n: 2, found: false, held: true, following: true, hands: 1, reason: 'same-view', sharp: 6, handShare: 0.3, difference: 0.021 });
  await watch.deskSide({ object: S, side: 200006, n: 2, found: false, held: false, following: true, hands: 1, reason: 'mostly-hand', handShare: 0.92 });
  quiet(CAPTURE_IDLE_MS);   // no new round view for that long: "turn it over"
  await watch.deskSide({ object: S, side: 200007, n: 3, found: true, held: true, following: true, hands: 1, sharp: 5, handShare: 0.2, difference: 0.3 });
  const c = stage.state().capture!;
  assert.deepEqual([!!c.front, c.sides.length, c.over.length, c.sense], [true, 1, 1, S]);
  assert.deepEqual(side().map(r => [r.number, r.added, r.sides, r.found, r.blurry, r.sameView, r.mostlyHand, r.over, r.sharp, r.handShare, r.difference, r.ratio, r.held, r.following, r.hands]), [
    [1, false, 0, false, true, false, false, false, 0.9, 0.31, -1, -1, true, true, 2], [1, true, 1, true, false, false, false, false, 6.25, 0.3, -1, -1, true, true, 2], [1, true, 2, true, false, false, false, false, 6, 0.3, 0.2, -1, true, true, 1],
    [1, false, 2, false, false, true, false, false, 6, 0.3, 0.021, -1, true, true, 1], [1, false, 2, false, false, false, true, false, -1, 0.92, -1, -1, false, true, 1], [1, true, 3, true, false, false, false, true, 5, 0.2, 0.3, -1, true, true, 1]],
    'one row a try, under the capture’s number: kept or why not, and the numbers the gates read');
  for (const r of side()) for (const v of Object.values(r)) assert.ok(typeof v === 'number' || typeof v === 'boolean', 'numbers and flags only');
  await watch.deskSide({ object: S + 1, side: 200008, n: 0, found: true }); await watch.deskSide({ object: 3, side: 200009, n: 0, found: true });
  assert.equal(side().length, 6, 'a try under another capture’s id, or a desk object’s, is nobody’s: no row');
  watch.stop(); stage.clear();
});

await provesAsync({ ...C, id: 'v688.turntable.keys_go_through_every_view_rotate_steps_a_set_and_flip_turns_it_over', sourceRef: 'ReplicaStage.apply(rotate | step | flip) → step / recordTurn; turntableOf; turntableLine' }, async () => {
  const { stage, of, copy, captured } = rig();
  await stage.liftObject(object(1), 'pickup', { mirror: false });
  assert.equal(turntableLine(copy()), 'One view');
  stage.apply({ type: 'rotate', degrees: 30 }, 'gesture');
  assert.deepEqual([copy().rotation, of('desk-turntable').length], [30, 0], 'one view: turning turns the picture, as before');
  stage.apply({ type: 'step', dir: 1 }); assert.equal(of('desk-turntable').length, 0, 'a copy lifted by pointing keeps its one picture: nothing to step');
  stage.discard();
  await captured(3, 2);   // the front, three round, two turned over
  const order = [copy().front, ...copy().sides].map(s => s.sha256), every = [...order, ...copy().over.map(s => s.sha256)];
  assert.equal(new Set(every).size, 6, 'six different views, in capture order');
  assert.equal(TURN_STEP_DEG, 25);
  const at = () => { const t = turntableOf(copy()); return [t.index, t.of, t.over]; };
  assert.deepEqual(at(), [1, 4, false]); assert.equal(turntableLine(copy()), 'View 1 of 4 · 6 views in all', 'the stage says how many views and which one');
  // the arrow keys and the previous / next buttons: every view in turn, the round set and then the turned-over set
  const keyed: Array<string | null> = [];
  for (let k = 0; k < 6; k++) { stage.apply({ type: 'step', dir: 1 }); keyed.push(shownSide(copy()).sha256); }
  assert.deepEqual(keyed, [...every.slice(1), every[0]], 'all six, in capture order, and round to the front again');
  assert.equal(stage.state().captured, null, 'turning the copy clears the "Captured" notice');
  stage.apply({ type: 'step', dir: -1 }); assert.deepEqual(at(), [2, 2, true], 'back past the front: the last turned-over view');
  stage.apply({ type: 'step', dir: 1 }); assert.deepEqual(at(), [1, 4, false]);
  const keys = of('desk-turntable');
  assert.deepEqual(keys.map(r => [r.index, r.of, r.over, r.flip]), [[2, 4, false, false], [3, 4, false, false], [4, 4, false, false], [1, 2, true, true], [2, 2, true, false], [1, 4, false, true], [2, 2, true, true], [1, 4, false, true]]);
  assert.ok(keys.every(r => r.byButton === true && r.byGesture === false && r.views === 6 && r.kept === false && r.captured === true && r.number === 1), 'each step is recorded under the capture’s number');
  // the rotate gesture: every TURN_STEP_DEG is one view on, round and round the set showing; less than a step carries over
  const before = of('desk-turntable').length, seen: Array<string | null> = [];
  stage.apply({ type: 'rotate', degrees: 10 }, 'gesture'); assert.deepEqual(at(), [1, 4, false], '10°: not a step yet');
  for (let k = 0; k < 4; k++) { stage.apply({ type: 'rotate', degrees: 12.5 }, 'gesture'); stage.apply({ type: 'rotate', degrees: 12.5 }, 'gesture'); seen.push(shownSide(copy()).sha256); }
  assert.deepEqual(seen, [order[1], order[2], order[3], order[0]], 'every view of the round set, in capture order, and round again to the front');
  assert.equal(copy().rotation, 0, 'with several views the turn steps; it does not spin the picture');
  stage.apply({ type: 'rotate', degrees: -65 }, 'gesture'); assert.deepEqual(at(), [3, 4, false], 'the other way: the 10° carried and 65° back are two steps back');
  const steps = of('desk-turntable').slice(before);
  assert.deepEqual(steps.map(r => r.index), [2, 3, 4, 1, 4, 3]); assert.ok(steps.every(r => r.byGesture === true && r.byButton === false && r.flip === false && r.views === 6 && r.of === 4));
  // the flip gesture goes to the turned-over set; the rotate gesture stays inside it
  stage.apply({ type: 'flip' }, 'gesture');
  assert.deepEqual(at(), [2, 2, true]); assert.equal(turntableLine(copy()), 'View 2 of 2 · turned over · 6 views in all');
  assert.deepEqual(replicaViews(copy()).map(s => s.sha256), copy().over.map(s => s.sha256));
  stage.apply({ type: 'rotate', degrees: 25 }, 'gesture'); assert.deepEqual(at(), [1, 2, true]);
  stage.apply({ type: 'rotate', degrees: 25 }, 'gesture'); assert.deepEqual(at(), [2, 2, true], 'round the turned-over set, not out of it');
  stage.apply({ type: 'flip' }); assert.deepEqual(at(), [3, 4, false], 'Turn back: the round set, where it was');
  for (const r of of('desk-turntable')) for (const v of Object.values(r)) assert.ok(typeof v === 'number' || typeof v === 'boolean');
});

await provesAsync({ ...C, id: 'v688.turntable.tai_is_shown_the_view_that_is_showing', sourceRef: 'ReplicaStage.ask → shownSide → look({sha256})' }, async () => {
  const { stage, calls, copy, captured } = rig();
  await captured(2);
  stage.apply({ type: 'step', dir: 1 });
  const showing = shownSide(copy());
  assert.equal(showing.sha256, copy().sides[0]!.sha256); assert.notEqual(showing.sha256, copy().front.sha256);
  stage.expand(); await stage.ask(QUESTIONS.what);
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

proves({ ...C, id: 'v688.capture.the_old_routes_are_gone', sourceRef: 'replicaStage exports; deskWatch.ts; ReplicaLayer.tsx; DeskMemory.swift; HandPoseModule.swift; desk-memory.mjs' }, () => {
  const names = new Set([...Object.keys(stageModule), ...Object.getOwnPropertyNames(ReplicaStage.prototype)]);
  // D5 "more sides", then the D1 routes: a capture started by picking the object up, tied to the enlarged copy's number
  for (const gone of ['SIDES_MAX', 'SIDES_WINDOW_MS', 'openSides', 'closeSides', 'sidesStatus', 'sidesLine', 'PICK_UP_FOR_SIDES', 'addSide', 'sideMissed',
    'canCapture', 'CAPTURE_PICK_UP', 'objectPickedUp', 'objectReturned', 'viewsOf']) assert.equal(names.has(gone), false, `${gone} is removed, not left beside the new route`);
  const read = (f: string) => readFileSync(f, 'utf8');
  for (const f of ['src/utils/tai/senses/replicaStage.ts', 'src/utils/tai/senses/deskWatch.ts', 'src/components/desklab/ReplicaLayer.tsx', 'scripts/tai-native/Senses/DeskMemory.swift', 'scripts/tai-native/Senses/HandPoseModule.swift', 'scripts/tai-native/desk-memory.mjs'])
    assert.doesNotMatch(read(f), /SIDES_MAX|SIDES_WINDOW_MS|openSides|closeSides|more sides\.|objectPickedUp|class DeskSides|deskSidesLines/, f);
  assert.doesNotMatch(read('src/utils/tai/senses/deskWatch.ts'), /pickups/, 'no map from a "removed" event to an object number names a capture');
  assert.doesNotMatch(read('src/components/desklab/ReplicaLayer.tsx'), /See more of it/, 'the button and its panel text are gone');
  // LocAI Senses: no desk event, relearn or new work area makes, replaces or ends the tracker of a capture from the hand
  const senses = read('scripts/tai-native/Senses/HandPoseModule.swift');
  assert.deepEqual([...senses.matchAll(/self\.held = (?!nil)[^\n;}]+/g)].map(m => m[0].trim()), ['self.held = DeskHeld(object: self.heldId, tMs: Date().timeIntervalSince1970 * 1000)'], 'made in one place: the capture command');
  assert.doesNotMatch(senses, /kind == "removed"[^\n]*\n[^\n]*Desk(Held|Sides)\(/);
  assert.match(senses, /if w > 0, h > 0, let info = heldFrame\(/, 'and it runs outside desk memory, with or without a marked work area');
});

finishEvidenceSuite('v6.8.8 D1R — capture from the hand and the turntable: own identity, prompts, ends, discard, the copy from the views, steps by key and by gesture, what TAI is shown, what is kept');
