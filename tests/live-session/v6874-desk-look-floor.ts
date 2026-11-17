// v6.8.7.4 D1.1 (nothing slow before TAI's first sound) — the desk look off the Mac, on the production look state
// machine with a fake clock and stand-ins for LocAI Senses, the launcher's slot and TAI Activity: the model's vision
// readiness is checked when the Desk Lab starts and kept (a look reads it, and refuses truthfully when it is known not
// to see); the picture can be taken as Ty asks (`prepare`) and is used by the look, dropped when unused, and never
// taken with Ty's switch off; the Activity write finishes behind the armed look; every wait is bounded and ends in a
// true refusal (a late hold is let go, a late confirmation arms nothing); Stop ends a look; and a look marks the turn
// as "looking" for the acknowledgment. $0, no model, no camera, no network.
import '../support/setup';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { fixtureCutoutPng } from '../../scripts/tai-native/fixture-senses.mjs';
import { DeskSense } from '../../src/utils/tai/senses/deskSense';
import { DeskLooks, SLOW_HOLD, SLOW_PICTURE, STOPPED_LINE, VisionReadiness, deskVisionReady, type DeskLookDeps, type LookLimits } from '../../src/utils/tai/senses/deskLook';
import { confirmLook, lookState, resetLookForTests, type LookCapture } from '../../src/utils/tai/senses/look';
import { pngDataUri, type LiftResult } from '../../src/utils/tai/senses/objectLift';
import { setNativeTransportForTests } from '../../src/utils/tai/nativeClient';
import { beginTurnFloor, resetTurnFloorForTests, turnFloor } from '../../src/utils/tai/floor/turnFloor';
import type { DeskObject } from '../../src/utils/tai/senses/deskObjects';
import type { ActivityEntryInput } from '../../src/utils/tai/activity/client';
import { provesAsync, finishEvidenceSuite } from '../support/evidence';

const C = { claim: undefined as never, evidence: 'production-behavior' as const };
const sleep = (ms = 2) => new Promise(r => setTimeout(r, ms));
const never = <T>() => new Promise<T>(() => undefined);
const launcherCalls: string[] = [];
setNativeTransportForTests((async (url: RequestInfo | URL) => { launcherCalls.push(new URL(String(url), 'http://x').pathname); return Response.json({ ok: true }); }) as typeof fetch);

let made = 0;
function lift(): LiftResult {
  const png = new Uint8Array(fixtureCutoutPng(48, 32, ++made)), sha256 = createHash('sha256').update(png).digest('hex');
  return { found: true, png, dataUri: pngDataUri(png), sha256, width: 48, height: 32, bytes: png.length, box: { x: 0, y: 0, w: 1, h: 1 }, analyzeMs: 3, stillWidth: 1920, stillHeight: 1080, hands: 0, stillMs: 0, totalMs: 4, warm: false, camera: 'desk-memory' };
}
function obj(number: number): DeskObject {
  const box = { x: 0.1 * number, y: 0.5, w: 0.08, h: 0.06 };
  return { number, pictureId: 500 + number, picture: true, outline: [[box.x, box.y], [box.x + box.w, box.y], [box.x + box.w, box.y + box.h], [box.x, box.y + box.h]], box, state: 'resting',
    signals: { region: true, instance: true, movement: true }, agreement: 1, instanceScore: 0.9, share: 0.01, dashed: false, name: null, bornAt: 1, awayAt: null };
}
const FAST: Partial<LookLimits> = { picture: 40, pictureRead: 40, vision: 40, hold: 40, confirm: 40, prepared: 5000, visionTick: 10, visionRetry: 50, visionRecheck: 100_000, visionTrustNo: 30 };

/** DeskLooks with a fake clock; every outside step is a stand-in that records, and can be slowed or made to fail. */
function rig(o: { ready?: () => Promise<unknown>; lift?: (id: number) => Promise<LiftResult>; hold?: DeskLookDeps['hold']; confirmBind?: () => Promise<{ ok: true; confirmed: true }>; activity?: (e: ActivityEntryInput) => Promise<unknown>; deskPicture?: () => Promise<number | null>; live?: () => boolean } = {}) {
  resetLookForTests(); launcherCalls.length = 0;
  const clock = { t: 1_000 }, state = { allowed: true };
  const calls = { ready: 0, lift: [] as number[], deskPicture: 0, hold: [] as string[], discard: [] as string[], activity: [] as ActivityEntryInput[], records: [] as Array<Record<string, unknown>>, flash: 0 };
  let refs = 0;
  const L = new DeskLooks({
    objects: () => [obj(1), obj(2)], indicatedHow: () => 'pointing', suggest: () => undefined, highlight: () => true,
    conversation: () => ({ live: o.live ? o.live() : true, cantSee: null }), say: async () => undefined, oneShot: async () => '', bubble: () => undefined, flash: () => { calls.flash++; },
    record: (event, m) => { if (event === 'desk-look') calls.records.push(m as unknown as Record<string, unknown>); },
    allowed: () => state.allowed, now: () => clock.t, limits: FAST,
    ready: async () => { calls.ready++; return (o.ready ?? (async () => undefined))(); },
    lift: async id => { calls.lift.push(id); return (o.lift ?? (async () => lift()))(id); },
    deskPicture: async () => { calls.deskPicture++; return (o.deskPicture ?? (async () => 900001))(); },
    hold: o.hold ? async side => { calls.hold.push(side.sha256); return o.hold!(side); } : async side => { calls.hold.push(side.sha256); return { imageRef: `img-${++refs}`, expiresAt: Date.now() + 120_000, sha256: side.sha256, preview: side.dataUri, source: 'camera', width: side.width, height: side.height, bytes: side.bytes, captureMs: null, meanLuminance: null, luminanceSpread: null, kept: false, fixture: true } satisfies LookCapture; },
    confirm: opts => confirmLook(opts, o.confirmBind ?? (async () => ({ ok: true, confirmed: true }))),
    discard: async ref => { calls.discard.push(ref); return { ok: true as const, discarded: true }; },
    activity: async e => { calls.activity.push(e); return (o.activity ?? (async () => e))(e) as never; },
  });
  const sense = new DeskSense(() => clock.t, () => state.allowed);
  return { L, sense, calls, clock, state };
}
const capture = (sha256: string): LookCapture => ({ imageRef: 'img-late', expiresAt: Date.now() + 120_000, sha256, preview: '', source: 'camera', width: 1, height: 1, bytes: 1, captureMs: null, meanLuminance: null, luminanceSpread: null, kept: false, fixture: true });

await provesAsync({ ...C, id: 'v6874.desk_look.vision_ready_is_checked_at_warm_up_and_kept', sourceRef: 'DeskSense.setLive → looker.warm → VisionReadiness.refresh; DeskLooks.take reads the kept answer (no check at look time)' }, async () => {
  const R = rig();
  R.sense.setLive(true, R.L.looker); R.sense.setObjects([{ number: 1, name: null }, { number: 2, name: null }]);
  await sleep(5);
  assert.equal(R.calls.ready, 1, 'checked once, when the Desk Lab started'); assert.equal(R.L.vision.answer.ok, true);
  assert.equal(await R.sense.look('desk', 'Where do I start?', 'router'), true);
  assert.equal(await R.sense.look('desk', 'And then?', 'router'), true);
  assert.equal(R.calls.ready, 1, 'two looks, no further check'); assert.equal(lookState().phase, 'armed');
  R.sense.setLive(false);
  const before = R.calls.ready; await sleep(30); assert.equal(R.calls.ready, before, 'the run ended: no more checks');
});

await provesAsync({ ...C, id: 'v6874.desk_look.known_unavailable_refuses_truthfully_and_is_refreshed', sourceRef: 'DeskLooks.take: kept "not ready" → refusal in TAI’s words, nothing taken; DeskLooks.freshen re-checks when the conversation changes' }, async () => {
  let ok = false, live = false;
  const R = rig({ ready: async () => { if (!ok) throw new Error('Start a local Qwen voice session first. Nothing was captured.'); }, live: () => live });
  R.L.warm(); await sleep(5);
  assert.equal(R.L.vision.answer.ok, false);
  assert.equal(await R.L.take('object', 'What is this?', 'demonstrative', { number: 1 }), false);
  assert.equal(R.L.whyNot, 'I couldn’t look: Start a local Qwen voice session first.');
  assert.deepEqual([R.calls.lift, R.calls.hold], [[], []], 'known not to see: no picture taken, nothing held');
  assert.deepEqual([R.calls.records[0]!.refused, R.calls.records[0]!.noVision], [true, true]);
  // A conversation starts: the next tick asks again, and the answer it keeps is ready.
  ok = true; live = true; await sleep(40);
  assert.equal(R.L.vision.answer.ok, true, 'refreshed in the background when the conversation started');
  const n = R.calls.ready;
  assert.equal(await R.L.take('object', 'What is this?', 'demonstrative', { number: 1 }), true);
  assert.equal(R.calls.ready, n, 'the look read the kept answer');
  R.L.dispose();
});

await provesAsync({ ...C, id: 'v6874.desk_look.stale_not_ready_is_asked_again_bounded', sourceRef: 'DeskLooks.take: a "not ready" older than visionTrustNo is checked again (vision-readiness, bounded by LOOK_LIMITS.vision)' }, async () => {
  let ok = false;
  const R = rig({ ready: async () => { if (!ok) throw new Error('not yet'); } });
  await R.L.vision.refresh(); assert.equal(R.L.vision.answer.ok, false);
  ok = true; R.clock.t += 100;
  assert.equal(await R.L.take('object', 'What is this?', 'demonstrative', { number: 2 }), true, 'asked again and it sees now');
  const S = rig({ ready: () => never() });
  const t = Date.now();
  assert.equal(await S.L.take('object', 'What is this?', 'demonstrative', { number: 2 }), false);
  assert.ok(Date.now() - t < 1000, 'a check that never answers costs at most its limit');
  assert.match(S.L.whyNot!, /still getting ready/); assert.deepEqual(S.calls.hold, []);
});

await provesAsync({ ...C, id: 'v6874.desk_look.activity_is_written_behind_the_armed_look', sourceRef: 'DeskLooks.take: toActivity started, not awaited; the desk-look row (activity true/false) written when it answers; failure never fails the look' }, async () => {
  let release!: () => void;
  const gate = new Promise<void>(r => { release = r; });
  const R = rig({ activity: async e => { await gate; return e; } });
  assert.equal(await R.L.take('object', 'What is this?', 'demonstrative', { number: 2 }), true, 'armed while Activity is still writing');
  assert.equal(lookState().phase, 'armed'); assert.equal(R.calls.flash, 1);
  assert.equal(R.calls.activity.length, 1, 'the write started'); assert.equal(R.calls.records.length, 0, 'the row waits for its answer');
  release(); await R.L.settled();
  assert.deepEqual([R.calls.records[0]!.attached, R.calls.records[0]!.activity], [true, true], 'not lost');
  assert.equal(R.calls.activity[0]!.capabilityId, 'sense.desk.look');
  const F = rig({ activity: async () => { throw new Error('the ledger is unavailable'); } });
  assert.equal(await F.L.take('object', 'What is this?', 'demonstrative', { number: 2 }), true);
  await F.L.settled();
  assert.deepEqual([F.calls.records[0]!.attached, F.calls.records[0]!.activity, F.calls.records[0]!.refused], [true, false, false], 'a failed write is visible and fails nothing');
});

await provesAsync({ ...C, id: 'v6874.desk_look.prepared_picture_is_used_by_the_look', sourceRef: 'DeskSense.prepare → DeskLooks.prepare (object indicated / whole desk) → take uses the held picture (look-prepared); no second capture' }, async () => {
  const R = rig();
  R.sense.setLive(true, R.L.looker); R.sense.setObjects([{ number: 1, name: null }, { number: 2, name: null }]); R.sense.indicate(2, 'pointing');
  R.sense.prepare();
  await sleep(2);
  assert.deepEqual(R.calls.lift, [502], 'the indicated object’s picture, taken as Ty asked');
  assert.deepEqual([R.calls.hold, R.calls.activity, R.calls.records, R.calls.flash], [[], [], [], 0], 'preparing is not a look: nothing held, written, recorded or flashed');
  assert.equal(lookState().phase, 'idle');
  assert.equal(await R.sense.look('object', 'What is this?', 'demonstrative'), true);
  assert.deepEqual(R.calls.lift, [502], 'the look used it: no second capture'); assert.equal(R.calls.hold.length, 1);
  // Nothing indicated: the whole desk.
  const D = rig();
  D.sense.setLive(true, D.L.looker); D.sense.setObjects([{ number: 1, name: null }, { number: 2, name: null }]);
  D.sense.prepare();
  await sleep(2);
  assert.deepEqual([D.calls.deskPicture, D.calls.lift], [1, [900001]]);
  assert.equal(await D.sense.look('desk', 'Where do I start?', 'router'), true);
  assert.deepEqual([D.calls.deskPicture, D.calls.lift.length], [1, 1], 'one desk picture for the turn');
  R.sense.setLive(false); D.sense.setLive(false);
});

await provesAsync({ ...C, id: 'v6874.desk_look.prepared_picture_respects_the_switch_and_is_dropped_unused', sourceRef: 'DeskSense.prepare: switch off / Desk Lab off → no capture; DeskLooks.preparedFor: older than LOOK_LIMITS.prepared, another look, or Stop → not used' }, async () => {
  const R = rig();
  R.sense.setLive(true, R.L.looker); R.sense.setObjects([{ number: 1, name: null }, { number: 2, name: null }]); R.sense.indicate(1, 'selected');
  R.state.allowed = false; R.sense.prepare(); await sleep(2);
  assert.deepEqual([R.calls.lift, R.calls.deskPicture], [[], 0], 'switch off: nothing captured');
  R.state.allowed = true; R.sense.prepare(); await sleep(2);
  assert.deepEqual(R.calls.lift, [501]);
  R.clock.t += 6000; R.sense.indicate(1, 'selected');   // past LOOK_LIMITS.prepared (still pointing)
  assert.equal(await R.sense.look('object', 'What is this?', 'demonstrative'), true);
  assert.deepEqual(R.calls.lift, [501, 501], 'too old: the look took its own');
  // A picture prepared for the desk is not used for an object look, and the Desk Lab stopping drops it.
  R.sense.setObjects([{ number: 1, name: null }, { number: 2, name: null }]); R.sense.indicate(1, 'selected');
  R.sense.prepare('desk'); await sleep(2); assert.equal(R.calls.deskPicture, 1);
  assert.equal(await R.sense.look('object', 'What is this?', 'demonstrative'), true);
  assert.deepEqual(R.calls.lift.slice(-1), [501], 'an object look takes the object’s picture');
  R.sense.prepare('desk'); await sleep(2);
  assert.equal(R.calls.deskPicture, 1, 'one picture at most: the one still held is kept, not taken again');
  R.sense.setLive(false);
  const off = new DeskSense(() => R.clock.t, () => true); off.prepare(); await sleep(2);
  assert.equal(R.calls.deskPicture, 1, 'Desk Lab off: nothing captured');
  assert.equal(R.calls.activity.length, 2, 'only the two looks that happened were written to Activity');
});

await provesAsync({ ...C, id: 'v6874.desk_look.every_wait_is_bounded_and_refused_truthfully', sourceRef: 'DeskLooks.take: boundedWait on desk-picture / desk-picture-read / look-hold / look-confirm → TAI’s sentence; a late hold is discarded; a late confirmation arms nothing' }, async () => {
  const slowPic = rig({ deskPicture: () => never() });
  let t = Date.now();
  assert.equal(await slowPic.L.take('desk', 'Where do I start?', 'router'), false);
  assert.ok(Date.now() - t < 1000); assert.equal(slowPic.L.whyNot, `I couldn’t look: ${SLOW_PICTURE}`); assert.equal(slowPic.calls.records[0]!.refused, true);
  const slowRead = rig({ lift: () => never() });
  assert.equal(await slowRead.L.take('object', 'What is this?', 'demonstrative', { number: 1 }), false);
  assert.equal(slowRead.L.whyNot, `I couldn’t look: ${SLOW_PICTURE}`);
  // The slot answers after TAI gave up: that picture is let go, never left for the model.
  let late!: (c: LookCapture) => void;
  const slowHold = rig({ hold: side => new Promise<LookCapture>(r => { late = () => r(capture(side.sha256)); }) });
  t = Date.now();
  assert.equal(await slowHold.L.take('object', 'What is this?', 'demonstrative', { number: 1 }), false);
  assert.ok(Date.now() - t < 1000); assert.equal(slowHold.L.whyNot, `I couldn’t look: ${SLOW_HOLD}`);
  late(capture('x')); await sleep(5);
  assert.deepEqual(slowHold.calls.discard, ['img-late']); assert.equal(lookState().armed, null);
  // The launcher's confirmation comes too late: refused, and the look it would have armed is not armed.
  const slowConfirm = rig({ confirmBind: async () => { await sleep(120); return { ok: true, confirmed: true }; } });
  assert.equal(await slowConfirm.L.take('object', 'What is this?', 'demonstrative', { number: 1 }), false);
  assert.equal(slowConfirm.L.whyNot, `I couldn’t look: ${SLOW_HOLD}`);
  await sleep(150);
  assert.equal(lookState().armed, null, 'the late confirmation armed nothing'); assert.notEqual(lookState().phase, 'armed');
  assert.ok(slowConfirm.calls.discard.includes('img-1'), 'and its picture was let go');
  assert.deepEqual([slowPic, slowRead, slowHold, slowConfirm].map(r => r.calls.activity.length), [0, 0, 0, 0], 'no refused look is written to Activity');
});

await provesAsync({ ...C, id: 'v6874.desk_look.stop_ends_a_look', sourceRef: 'DeskSense.look(…, signal) → DeskLooks.take: abort → STOPPED_LINE, nothing held or armed' }, async () => {
  const R = rig({ lift: () => never() });
  R.sense.setLive(true, R.L.looker); R.sense.setObjects([{ number: 1, name: null }]); R.sense.indicate(1, 'pointing');
  const ac = new AbortController();
  const looking = R.sense.look('object', 'What is this?', 'demonstrative', undefined, ac.signal);
  await sleep(2); ac.abort();
  assert.equal(await looking, false); assert.equal(R.L.whyNot, STOPPED_LINE);
  assert.deepEqual([R.calls.hold, R.calls.activity], [[], []]); assert.equal(lookState().armed, null);
  const pre = new AbortController(); pre.abort();
  assert.equal(await R.L.take('object', 'What is this?', 'demonstrative', { number: 1, signal: pre.signal }), false, 'already stopped: no look');
  R.sense.setLive(false);
});

await provesAsync({ ...C, id: 'v6874.desk_look.a_look_marks_the_turn_looking', sourceRef: 'DeskSense.look → noteTurnDoing(undefined, looking) (floor/turnFloor.ts)' }, async () => {
  resetTurnFloorForTests(); beginTurnFloor('turn-1');
  const R = rig();
  assert.equal(await R.sense.look('desk', 'x', 'router'), false); assert.equal(turnFloor('turn-1')!.doing, 'thinking', 'no Desk Lab: no look, nothing marked');
  R.sense.setLive(true, R.L.looker);
  await R.sense.look('desk', 'Where do I start?', 'router');
  assert.equal(turnFloor('turn-1')!.doing, 'looking');
  R.sense.setLive(false); resetTurnFloorForTests();
});

await provesAsync({ ...C, id: 'v6874.desk_look.vision_readiness_keeps_one_answer', sourceRef: 'VisionReadiness.refresh (one at a time, never rejects) / forget; deskVisionReady (kept answer, else one bounded check)' }, async () => {
  let n = 0, fail = false;
  const v = new VisionReadiness(async () => { n++; await sleep(2); if (fail) throw new Error('Qwen did not pass vision readiness. Nothing was captured; inspect readiness before retrying.'); });
  assert.equal(v.answer.ok, null);
  await Promise.all([v.refresh(), v.refresh(), v.refresh()]); assert.equal(n, 1, 'one check at a time'); assert.equal(v.answer.ok, true);
  await deskVisionReady(v); assert.equal(n, 1, 'ready is kept');
  fail = true; v.forget(); assert.equal(v.answer.ok, null);
  await assert.rejects(deskVisionReady(v), /Qwen did not pass vision readiness/); assert.equal(v.answer.ok, false); assert.equal(v.answer.why, 'Qwen did not pass vision readiness.');
  const sync = new VisionReadiness(() => { throw new Error('boom'); });
  await sync.refresh(); assert.equal(sync.answer.checking, false, 'a check that throws at once still finishes'); assert.equal(sync.answer.ok, false);
  await assert.rejects(deskVisionReady(new VisionReadiness(() => never()), 20), /still getting ready/);
});

finishEvidenceSuite('v6.8.7.4 D1.1 — the desk look on the floor: readiness at warm-up, the picture as Ty asks, Activity behind the look, bounded waits, Stop');
