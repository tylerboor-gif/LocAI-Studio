// v6.8.7.3 Desk Lab rework (D11, D12) — the desk as one of TAI's senses, off the Mac: DeskSense publishes a small fact
// only while the Desk Lab runs and Ty's switch is on, with what he indicated in the last five seconds; LocAI's own
// pre-screen turns a demonstrative about what is indicated into a look at that object ("what time is it" never looks);
// "call this the capo" names it; DeskLooks takes one picture (the object's at-rest picture, or the work area with its
// numbers drawn), arms it for exactly that turn on the production look state machine with a note about the numbers,
// flashes and writes TAI Activity; refuses with nothing fetched or held when it may not look; hands a copy over into a
// conversation or answers once in text; and reads TAI's answer into a name suggestion (never over Ty's own name) or a
// highlight by number (an unknown number outlines nothing). DeskWatch publishes the desk and what is indicated.
// $0, no model, no camera, no network.
import '../support/setup';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { fixtureCutoutPng } from '../../scripts/tai-native/fixture-senses.mjs';
import { DeskSense, INDICATED_MS, deskPreScreen, deskFactLine, setDeskSeeAllowed, deskSeeAllowed, type DeskFact, type DeskLooker } from '../../src/utils/tai/senses/deskSense';
import { DeskLooks, numberInAnswer, nameInAnswer, SWITCH_OFF_LINE, NO_VISION_LINE, NO_PICTURE_LINE, WHAT_IS_THIS, APPLE_LOOKED, APPLE_PICTURE_TOO_BIG, type DeskLookDeps, type PictureSide } from '../../src/utils/tai/senses/deskLook';
import { plainPictureError } from '../../src/utils/tai/bench/applePicture';
import { DeskWatch } from '../../src/utils/tai/senses/deskWatch';
import { ReplicaStage } from '../../src/utils/tai/senses/replicaStage';
import { confirmLook, finishLook, lookInstruction, lookProgress, lookState, resetLookForTests, takeLook, type LookCapture } from '../../src/utils/tai/senses/look';
import { pngDataUri, type LiftBox, type LiftResult } from '../../src/utils/tai/senses/objectLift';
import { setNativeTransportForTests } from '../../src/utils/tai/nativeClient';
import type { DeskObject } from '../../src/utils/tai/senses/deskObjects';
import type { DeskCorners, DeskEventInfo, DeskObjectInfo, DeskStatus } from '../../src/utils/tai/senses/deskProtocol';
import type { DeskFrame } from '../../src/utils/tai/senses/deskLab';
import type { ActivityEntryInput } from '../../src/utils/tai/activity/client';
import { proves, provesAsync, finishEvidenceSuite } from '../support/evidence';

const C = { claim: undefined as never, evidence: 'production-behavior' as const };
const tick = (ms = 2) => new Promise(r => setTimeout(r, ms));
const launcherCalls: string[] = [];
setNativeTransportForTests((async (url: RequestInfo | URL) => { launcherCalls.push(new URL(String(url), 'http://x').pathname); return Response.json({ ok: true }); }) as typeof fetch);

let made = 0;
/** One picture as LocAI Senses hands it back: real PNG bytes named by their own hash. */
function picture(): { side: PictureSide; lift: LiftResult } {
  const png = new Uint8Array(fixtureCutoutPng(48, 32, ++made)), sha256 = createHash('sha256').update(png).digest('hex'), dataUri = pngDataUri(png);
  return { side: { sha256, dataUri, width: 48, height: 32, bytes: png.length },
    lift: { found: true, png, dataUri, sha256, width: 48, height: 32, bytes: png.length, box: { x: 0, y: 0, w: 1, h: 1 }, analyzeMs: 3, stillWidth: 1920, stillHeight: 1080, hands: 0, stillMs: 0, totalMs: 4, warm: false, camera: 'desk-memory' } };
}
function obj(number: number, o: Partial<DeskObject> = {}): DeskObject {
  const box = o.box ?? { x: 0.1 * number, y: 0.5, w: 0.08, h: 0.06 };
  return { number, pictureId: 500 + number, picture: true, outline: [[box.x, box.y], [box.x + box.w, box.y], [box.x + box.w, box.y + box.h], [box.x, box.y + box.h]], box, state: 'resting',
    signals: { region: true, instance: true, movement: true }, agreement: 1, instanceScore: 0.9, share: 0.01, dashed: false, name: null, bornAt: 1, awayAt: null, ...o };
}

/** DeskLooks over the production look state machine; LocAI Senses, the launcher's slot and TAI Activity are stand-ins that record. */
function looks(o: { objects?: DeskObject[]; allowed?: boolean; live?: boolean; cantSee?: string | null; activityFails?: boolean; noPicture?: boolean; deskPicture?: number | null;
  ready?: () => Promise<unknown>; apple?: DeskLookDeps['apple']; appleImage?: DeskLookDeps['appleImage']; suggest?: DeskLookDeps['suggest']; highlight?: DeskLookDeps['highlight']; objectsFn?: () => readonly DeskObject[] } = {}) {
  resetLookForTests(); launcherCalls.length = 0;
  const calls = { lift: [] as number[], hold: [] as string[], deskPicture: [] as Array<Array<[number, number, number]>>, activity: [] as ActivityEntryInput[], said: [] as string[], apple: [] as Array<{ prompt: string; mime: string }>,
    bubble: [] as Array<string | null>, flash: 0, suggest: [] as Array<[number, string]>, highlight: [] as Array<[number, string | null]>, records: [] as Array<{ event: string; metrics: Record<string, unknown> }>, confirm: [] as Array<{ question?: string; note?: string }>, discard: [] as string[], order: [] as string[] };
  const objects = o.objects ?? [obj(1), obj(2), obj(3)];
  const state = { allowed: o.allowed ?? true };
  let refs = 0;
  const deps: DeskLookDeps = {
    objects: o.objectsFn ?? (() => objects), indicatedHow: () => 'pointing',
    suggest: o.suggest ?? ((n, name) => { calls.suggest.push([n, name]); }),
    highlight: o.highlight ?? ((n, label) => { calls.highlight.push([n, label]); return objects.some(x => x.number === n && x.state === 'resting'); }),
    conversation: () => ({ live: o.live ?? false, cantSee: o.cantSee ?? null }),
    say: async text => { calls.said.push(text); },
    // v6.8.8 D2: with no conversation, Apple's on-device model looks (bench/applePicture.ts askApplePicture stand-in)
    apple: o.apple ?? (async (prompt, image) => { calls.apple.push({ prompt, mime: image.mime }); return { ok: true as const, text: 'This is a Sharpie marker. It writes on almost anything.', ms: 900, ttftMs: 300, wallMs: 950 }; }),
    ...(o.appleImage ? { appleImage: o.appleImage } : {}),
    bubble: text => { calls.bubble.push(text); }, flash: () => { calls.flash++; },
    record: (event, metrics) => { calls.records.push({ event, metrics: metrics as unknown as Record<string, unknown> }); },
    allowed: () => state.allowed, now: () => 1_000,
    lift: async id => { calls.lift.push(id); await tick(); return o.noPicture ? { found: false, reason: 'no-picture', stillWidth: 0, stillHeight: 0, hands: 0, stillMs: 0, totalMs: 1, warm: false, camera: '' } : picture().lift; },
    deskPicture: async tags => { calls.deskPicture.push(tags); return o.deskPicture === undefined ? 800001 : o.deskPicture; },
    ...(o.ready ? { ready: async () => { calls.order.push('ready'); return o.ready!(); } } : {}),
    hold: async side => { calls.order.push('hold'); calls.hold.push(side.sha256); return { imageRef: `img-${++refs}`, expiresAt: Date.now() + 120_000, sha256: side.sha256, preview: side.dataUri, source: 'camera', width: side.width, height: side.height, bytes: side.bytes, captureMs: null, meanLuminance: null, luminanceSpread: null, kept: false, fixture: true } satisfies LookCapture; },
    confirm: opts => { calls.confirm.push({ question: opts?.question, note: opts?.note }); return confirmLook(opts, async () => ({ ok: true, confirmed: true })); },
    discard: async ref => { calls.discard.push(ref); return { ok: true as const, discarded: true }; },
    activity: async entry => { calls.activity.push(entry); if (o.activityFails) throw new Error('the ledger is unavailable'); return entry as never; },
  };
  const L = new DeskLooks(deps);
  /** The conversation's own turn takes the armed look exactly as the Qwen responder does, and TAI answers. */
  const answer = (text: string, said: string) => { const look = takeLook(text); assert.ok(look, `a look is armed for “${text}”`); lookProgress('examining', look.operationId); finishLook('answered', { source: 'camera', outcome: 'answered', discarded: true } as never, null, { answer: said, operationId: look.operationId }); return look; };
  const of = (event: string) => calls.records.filter(r => r.event === event).map(r => r.metrics);
  return { L, calls, state, answer, of, objects };
}

/* ── DeskSense: the fact ── */
proves({ ...C, id: 'v6873.desk_sense.fact_only_while_live_and_allowed_and_indicated_expires', sourceRef: 'DeskSense.setLive / setObjects / indicate / fact (INDICATED_MS) and the owner’s switch' }, () => {
  let clock = 1_000, allowed = true;
  const s = new DeskSense(() => clock, () => allowed);
  assert.equal(s.fact(), null, 'the Desk Lab is off: no fact');
  s.indicate(1, 'pointing');
  s.setLive(true, null, null);
  s.setObjects([{ number: 1, name: null }, { number: 2, name: 'capo' }]);
  assert.deepEqual(s.fact(), { live: true, objects: [{ number: 1, name: null }, { number: 2, name: 'capo' }], indicated: null }, 'an indication from before the run does not count');
  s.indicate(2, 'holding');
  assert.deepEqual(s.fact()!.indicated, { number: 2, how: 'holding', name: 'capo' });
  clock += INDICATED_MS; assert.equal(s.fact()!.indicated?.number, 2, 'still indicated at five seconds');
  clock += 1; assert.equal(s.fact()!.indicated, null, 'forgotten after five seconds'); assert.equal(s.fact()!.objects.length, 2);
  s.indicate(1, 'selected');
  allowed = false; assert.equal(s.fact(), null, 'Ty’s switch off: no fact at all'); assert.equal(s.running, true);
  allowed = true; assert.equal(s.fact()!.indicated?.number, 1);
  s.setObjects([{ number: 2, name: 'capo' }]); assert.equal(s.fact()!.indicated, null, 'an object that left the desk is no longer indicated');
  s.indicate(7, 'pointing'); assert.equal(s.fact()!.indicated, null, 'a number not on the desk is never indicated');
  const fact = s.fact()!; fact.objects[0]!.name = 'changed'; assert.equal(s.fact()!.objects[0]!.name, 'capo', 'the fact is a copy');
  s.indicate(2, 'grabbed');
  s.setLive(false);
  assert.equal(s.fact(), null); assert.equal(s.running, false);
  s.setLive(true, null, null);
  assert.deepEqual(s.fact(), { live: true, objects: [], indicated: null }, 'Stop forgot the objects and the indication');
});

proves({ ...C, id: 'v6873.desk_sense.switch_defaults_on_and_is_one_pref', sourceRef: 'deskSense.deskSeeAllowed / setDeskSeeAllowed (locai:tai:desk-see:v1)' }, () => {
  assert.equal(deskSeeAllowed(), true, 'on by default');
  setDeskSeeAllowed(false); assert.equal(deskSeeAllowed(), false);
  setDeskSeeAllowed(true); assert.equal(deskSeeAllowed(), true);
});

proves({ ...C, id: 'v6873.desk_sense.pre_screen_is_a_demonstrative_with_something_indicated', sourceRef: 'deskSense.deskPreScreen' }, () => {
  const ind: DeskFact = { live: true, objects: [{ number: 1, name: null }, { number: 2, name: null }], indicated: { number: 2, how: 'pointing', name: null } };
  const none: DeskFact = { ...ind, indicated: null };
  for (const t of ['What is this?', "what's this object", 'Read that', 'What are these?', 'is that a capo', 'Tell me about those']) assert.equal(deskPreScreen(t, ind), 'object', t);
  for (const t of ['What time is it?', 'Is it going to rain?', 'Where do I start?', 'thistle and thatch', 'Play some music']) assert.equal(deskPreScreen(t, ind), 'none', t);
  assert.equal(deskPreScreen('What is this?', none), 'none', 'nothing indicated: no look by the pre-screen');
  assert.equal(deskPreScreen('What is this?', null), 'none', 'no fact: no look');
  const line = deskFactLine(ind);
  assert.match(line, /Numbered objects on the desk: 1, 2\./); assert.match(line, /is pointing at object 2\./);
  assert.match(deskFactLine({ live: true, objects: [{ number: 3, name: 'capo' }], indicated: null }), /3 \(capo\)\. The owner is not pointing at or holding any of them\./);
});

proves({ ...C, id: 'v6873.desk_sense.call_this_the_capo_names_what_is_indicated', sourceRef: 'DeskSense.nameRequest → namer(number, name)' }, () => {
  const clock = 10, named: Array<[number, string]> = [];
  const s = new DeskSense(() => clock, () => true);
  s.setLive(true, null, (n, name) => named.push([n, name]));
  s.setObjects([{ number: 1, name: null }, { number: 4, name: null }]);
  assert.equal(s.nameRequest('call this the capo'), null, 'nothing indicated: not a naming');
  s.indicate(4, 'pointing');
  assert.equal(s.nameRequest('Call this the capo'), 'Okay. Number 4 is “capo”.');
  assert.equal(s.nameRequest('please name it my lucky pen.'), 'Okay. Number 4 is “lucky pen”.');
  assert.equal(s.nameRequest('Name that one Bob!'), 'Okay. Number 4 is “Bob”.');
  for (const t of ['What do you call this?', 'call me later', "Let's call it a day and go home now please because it is late"]) assert.equal(s.nameRequest(t), null, t);
  assert.deepEqual(named, [[4, 'capo'], [4, 'lucky pen'], [4, 'Bob']]);
  s.setLive(true, null, null); s.indicate(4, 'pointing');
  assert.equal(s.nameRequest('call this the capo'), null, 'no namer: LocAI does not claim to have named it');
});

await provesAsync({ ...C, id: 'v6873.desk_sense.look_goes_to_the_looker_with_the_indicated_object', sourceRef: 'DeskSense.look → DeskLooker(kind, text, by, number)' }, async () => {
  const clock = 10, asked: Array<Parameters<DeskLooker>> = [];
  const s = new DeskSense(() => clock, () => true);
  assert.equal(await s.look('object', 'what is this', 'demonstrative'), false, 'not live: no looker call');
  s.setLive(true, async (...a) => { asked.push(a); return true; }, null);
  s.setObjects([{ number: 1, name: null }, { number: 3, name: null }]); s.indicate(3, 'selected');
  assert.equal(await s.look('object', 'what is this', 'demonstrative'), true);
  assert.equal(await s.look('desk', 'where do I start', 'router'), true);
  assert.deepEqual(asked, [['object', 'what is this', 'demonstrative', 3], ['desk', 'where do I start', 'router', undefined]], 'an object look names the object Ty indicated');
  s.setLive(true, async () => { throw new Error('boom'); }, null);
  assert.equal(await s.look('desk', 'x', 'router'), false, 'a failing looker is no look, not an error');
});

/* ── reading TAI's answer ── */
proves({ ...C, id: 'v6873.desk_sense.number_and_name_in_answers', sourceRef: 'deskLook.numberInAnswer / nameInAnswer' }, () => {
  assert.equal(numberInAnswer('Start with number 3, the base plate.'), 3);
  assert.equal(numberInAnswer('I would pick up object 12 first.'), 12);
  assert.equal(numberInAnswer('Begin with #2.'), 2);
  assert.equal(numberInAnswer('There are 3 screws and a plate.'), null);
  assert.equal(numberInAnswer('Start with the base plate on the left.'), null);
  assert.equal(nameInAnswer('This is a Sharpie marker. It writes on almost anything.'), 'Sharpie marker');
  assert.equal(nameInAnswer('It looks like a guitar capo with a spring clamp.'), 'guitar capo');
  assert.equal(nameInAnswer("You're holding a red coffee mug."), 'red coffee mug');
  assert.equal(nameInAnswer('Object 3 is a stapler, by the look of it.'), 'stapler');
  assert.equal(nameInAnswer("I'm not sure."), null);
  assert.equal(nameInAnswer('Hard to say from this picture.'), null);
  assert.equal(nameInAnswer('This is a very long and rambling description of a thing on the desk.'), null);
});

/* ── DeskLooks: one look ── */
await provesAsync({ ...C, id: 'v6873.desk_sense.object_look_arms_its_at_rest_picture_for_that_turn', sourceRef: 'DeskLooks.take(object) → liftKnownObject(pictureId) → liftLook → requestLook/showCapture/confirmLook({question, note}) → flash, activityAppend, desk-look' }, async () => {
  const R = looks();
  assert.equal(await R.L.take('object', 'What is this?', 'demonstrative', { number: 2 }), true);
  await R.L.settled();   // v6.8.7.4 D1.1: the Activity write (and the row that reports it) finishes behind the armed look
  assert.deepEqual(R.calls.lift, [502], 'the object’s own at-rest picture'); assert.equal(R.calls.deskPicture.length, 0); assert.equal(R.calls.hold.length, 1);
  const armed = lookState().armed!;
  assert.equal(lookState().phase, 'armed'); assert.equal(armed.question, 'What is this?', 'armed for exactly that turn'); assert.equal(armed.subject, undefined);
  assert.match(armed.note!, /object number 2/); assert.match(armed.note!, /pointing at/);
  assert.ok(lookInstruction(armed).includes(armed.note!), 'the note reaches the model’s instruction');
  assert.equal(R.calls.flash, 1);
  assert.equal(R.calls.activity.length, 1); const a = R.calls.activity[0]!;
  assert.equal(a.capabilityId, 'sense.desk.look'); assert.equal(a.effect, 'read'); assert.equal(a.evidence!.sha256, R.calls.hold[0]); assert.equal(a.evidence!.onDevice, true);
  assert.deepEqual(R.of('desk-look'), [{ object: true, desk: false, number: 2, objects: 1, byDemonstrative: true, byRouter: false, byHandOver: false, byButton: false, attached: true, flashed: true, activity: true, conversation: false, refused: false, noVision: false, noPicture: false, ms: 0, /* v6.8.8 D2: which model looked */ apple: false, qwen: true, answerMs: -1 }]);
  assert.equal(R.L.whyNot, null, 'a look that was taken leaves no reason behind');
  assert.deepEqual(launcherCalls, [], 'nothing else went to the launcher');
});

await provesAsync({ ...C, id: 'v6873.desk_sense.desk_look_draws_the_numbers_and_says_so', sourceRef: 'DeskLooks.take(desk) → deskLookPicture(tags of resting objects) → liftKnownObject(id) → confirmLook note lists the numbers; subject desk' }, async () => {
  const R = looks({ objects: [obj(1, { name: 'capo' }), obj(2), obj(3, { state: 'away' }), obj(4)] });
  assert.equal(await R.L.take('desk', 'Where do I start?', 'router'), true);
  await R.L.settled();
  assert.equal(R.calls.deskPicture.length, 1);
  const tags = R.calls.deskPicture[0]!;
  assert.deepEqual(tags.map(t => t[0]), [1, 2, 4], 'only objects resting on the desk are numbered');
  for (const [n, x, y] of tags) { const o = R.objects.find(b => b.number === n)!; assert.ok(Math.abs(x - (o.box.x + o.box.w / 2)) < 1e-9 && y === o.box.y, 'each number is drawn at the top of its outline'); }
  assert.deepEqual(R.calls.lift, [800001], 'then that picture is lifted like an object’s');
  const armed = lookState().armed!;
  assert.equal(armed.subject, 'desk'); assert.equal(armed.question, 'Where do I start?');
  assert.match(armed.note!, /Numbers on the desk now: 1 \(capo\), 2, 4\./); assert.match(armed.note!, /call it by its number, like "number 2"/);
  assert.match(lookInstruction(armed), /For a desk:/);
  const row = R.of('desk-look')[0]!;
  assert.deepEqual([row.desk, row.number, row.objects, row.byRouter, row.attached], [true, -1, 3, true, true]);
  assert.match(String(R.calls.activity[0]!.inputs), /the work area, 3 numbered/);
});

await provesAsync({ ...C, id: 'v6873.desk_sense.refused_looks_fetch_and_hold_nothing', sourceRef: 'DeskLooks.take: switch off / no picture / conversation model cannot see → refused, no lift, no hold, nothing armed' }, async () => {
  const off = looks({ allowed: false });
  assert.equal(await off.L.take('object', 'What is this?', 'demonstrative', { number: 1 }), false);
  assert.deepEqual([off.calls.lift, off.calls.hold, off.calls.deskPicture.length, off.calls.flash, off.calls.activity.length], [[], [], 0, 0, 0], 'switch off: nothing fetched or held');
  assert.equal(lookState().phase, 'idle'); assert.equal(off.of('desk-look')[0]!.refused, true);
  const noPic = looks({ objects: [obj(1, { picture: false, pictureId: null })] });
  assert.equal(await noPic.L.take('object', 'What is this?', 'demonstrative', { number: 1 }), false);
  assert.deepEqual([noPic.calls.lift, noPic.calls.hold], [[], []], 'no at-rest picture yet: nothing lifted');
  assert.equal(noPic.of('desk-look')[0]!.refused, true);
  const missing = looks({ noPicture: true });
  assert.equal(await missing.L.take('object', 'What is this?', 'demonstrative', { number: 1 }), false);
  assert.deepEqual(missing.calls.hold, [], 'LocAI Senses found no picture: nothing held'); assert.equal(lookState().phase, 'idle');
  const noDesk = looks({ deskPicture: null });
  assert.equal(await noDesk.L.take('desk', 'Where do I start?', 'router'), false);
  assert.deepEqual([noDesk.calls.lift, noDesk.calls.hold], [[], []]);
  const blind = looks({ live: true, cantSee: 'Choose a Qwen option and TAI can look.' });
  assert.equal(await blind.L.take('object', 'What is this?', 'demonstrative', { number: 1 }), false);
  assert.deepEqual([blind.calls.lift, blind.calls.hold, blind.calls.flash], [[], [], 0], 'the conversation’s model cannot see: nothing fetched');
  assert.deepEqual([blind.of('desk-look')[0]!.refused, blind.of('desk-look')[0]!.conversation], [true, true]);
  assert.equal(lookState().armed, null);
});

await provesAsync({ ...C, id: 'v6873.desk_sense.refusal_says_why_and_the_vision_check_runs_before_the_picture_is_held', sourceRef: 'DeskLooks.take: deps.ready awaited before hold; whyNot (TAI’s words) + noVision/noPicture; DeskSense.refusal() only while live' }, async () => {
  const ok = looks({ ready: async () => undefined });
  assert.equal(await ok.L.take('object', 'What is this?', 'demonstrative', { number: 1 }), true);
  assert.deepEqual(ok.calls.order, ['ready', 'hold'], 'the vision check is awaited before the picture is held'); assert.equal(ok.L.whyNot, null);
  const bad = looks({ ready: async () => { throw new Error('Run the vision readiness check first; nothing was captured.'); } });
  assert.equal(await bad.L.take('object', 'What is this?', 'demonstrative', { number: 1 }), false);
  assert.deepEqual(bad.calls.hold, [], 'nothing held'); assert.equal(lookState().armed, null);
  const row = bad.of('desk-look')[0]!; assert.deepEqual([row.refused, row.noVision, row.noPicture], [true, true, false]);
  assert.ok(bad.L.whyNot!.startsWith('I couldn’t look:')); assert.ok(bad.L.whyNot!.includes('Run the vision readiness check first')); assert.ok(!/nothing was captured/i.test(bad.L.whyNot!), bad.L.whyNot!);
  const nop = looks({ noPicture: true });
  assert.equal(await nop.L.take('object', 'What is this?', 'demonstrative', { number: 1 }), false);
  assert.equal(nop.of('desk-look')[0]!.noPicture, true); assert.equal(nop.L.whyNot, NO_PICTURE_LINE);
  const off = looks({ allowed: false });
  assert.equal(await off.L.take('desk', 'Where do I start?', 'router'), false); assert.equal(off.L.whyNot, SWITCH_OFF_LINE);
  off.state.allowed = true; assert.equal(await off.L.take('desk', 'Where do I start?', 'router'), true); assert.equal(off.L.whyNot, null, 'cleared by a successful look');
  // DeskSense.refusal() hands the looker's sentence on only while the Desk Lab runs.
  const s = new DeskSense(() => 1, () => true);
  assert.equal(s.refusal(), null);
  s.setLive(true, null, null, () => 'I couldn’t look: no.'); assert.equal(s.refusal(), 'I couldn’t look: no.');
  s.setLive(true, null, null, () => null); assert.equal(s.refusal(), null);
  s.setLive(true, null, null, () => { throw new Error('x'); }); assert.equal(s.refusal(), null, 'a failing reader is no sentence');
  s.setLive(true, null, null, () => 'again'); s.setLive(false); assert.equal(s.refusal(), null, 'not live: no sentence');
});

await provesAsync({ ...C, id: 'v6873.desk_sense.activity_failure_still_attaches', sourceRef: 'DeskLooks.toActivity throws → the look stays armed, desk-look activity:false' }, async () => {
  const R = looks({ activityFails: true });
  assert.equal(await R.L.take('object', 'What is this?', 'demonstrative', { number: 3 }), true);
  assert.equal(lookState().phase, 'armed'); assert.equal(R.calls.flash, 1);
  await R.L.settled();
  const row = R.of('desk-look')[0]!; assert.deepEqual([row.attached, row.activity, row.refused], [true, false, false]);
});

/* ── handing a copy over ── */
await provesAsync({ ...C, id: 'v6873.desk_sense.hand_over_with_a_conversation_answers_aloud', sourceRef: 'DeskLooks.handOver (conversation live) → take(side) → say(text); no one-shot, no bubble' }, async () => {
  const R = looks({ live: true });
  const { side } = picture();
  await R.L.handOver({ objectNumber: 2, side }, 'hand-over');
  assert.deepEqual(R.calls.said, [WHAT_IS_THIS]); assert.deepEqual(R.calls.apple, [], 'v6.8.8 D2: with a conversation open the look goes to Qwen, as before'); assert.deepEqual(R.calls.bubble, []);
  assert.deepEqual(R.calls.hold, [side.sha256], 'the side of the copy that was showing'); assert.deepEqual(R.calls.lift, [], 'not lifted again');
  assert.equal(lookState().armed?.question, WHAT_IS_THIS);
  const row = R.of('desk-look')[0]!; assert.deepEqual([row.byHandOver, row.conversation, row.attached, row.number], [true, true, true, 2]);
  // His answer in the conversation names it: a suggestion.
  R.answer(WHAT_IS_THIS, 'This is a guitar capo. It clamps across the strings.');
  assert.deepEqual(R.calls.suggest, [[2, 'guitar capo']]);
});

// v6.8.8 D2 (Ty, 2026-11-20, replacing "load Qwen"; cause I): with no conversation open, Apple's on-device model looks.
// Before, the look was refused (the model that sees, Qwen, is not ready without a conversation) and the one answer went to Qwen.
await provesAsync({ ...C, id: 'v6873.desk_sense.hand_over_without_a_conversation_answers_once_in_text', sourceRef: "DeskLooks.handOver (no conversation) → appleLook → askApplePicture (LocAI Senses appleModel.respondImage) → bubble said as Apple's → read → suggestion; no say, no Qwen slot, no session" }, async () => {
  const R = looks({ live: false, ready: async () => { throw new Error('Qwen is not loaded'); } });
  await R.L.handOver({ objectNumber: 1, side: picture().side }, 'hand-over');
  assert.equal(R.calls.apple.length, 1, "Apple's helper was asked once"); assert.match(R.calls.apple[0]!.prompt, /What is this\?$/); assert.equal(R.calls.apple[0]!.mime, 'image/png');
  assert.deepEqual([R.calls.hold, R.calls.said, R.calls.order.filter(x => x === 'ready')], [[], [], []], "Qwen's slot is not used, no conversation is started or spoken into, and Qwen's readiness never blocked it");
  assert.deepEqual(R.calls.bubble, ['Looking…', `${APPLE_LOOKED} This is a Sharpie marker. It writes on almost anything.`], "the one answer beside him, said as Apple's");
  assert.deepEqual(R.calls.suggest, [[1, 'Sharpie marker']]); assert.equal(R.of('desk-name').length, 1);
  assert.equal(R.calls.flash, 1, 'it flashes as a look does');
  assert.equal(R.calls.activity.length, 1, 'the same Activity row a Qwen look leaves');
  assert.deepEqual([R.calls.activity[0]!.capabilityId, (R.calls.activity[0]!.evidence as Record<string, unknown>).model, (R.calls.activity[0]!.evidence as Record<string, unknown>).onDevice], ['sense.desk.look', 'apple', true]);
  assert.ok(!JSON.stringify(R.calls.activity[0]).includes('base64') && !JSON.stringify(R.calls.activity[0]).includes('data:image'), 'the picture itself is not stored');
  const row = R.of('desk-look')[0]!;
  assert.deepEqual([row.apple, row.qwen, row.attached, row.flashed, row.activity, row.refused, row.conversation, row.byHandOver], [true, false, true, true, true, false, false, true], 'the desk-look row says Apple answered');
  assert.ok(typeof row.answerMs === 'number' && (row.answerMs as number) >= 0, 'and the time to the answer');
  // the copy's ask button, no conversation: the same
  const B = looks({ live: false });
  await B.L.handOver({ objectNumber: 2, side: picture().side }, 'button', 'Read the label on this object.');
  assert.deepEqual([B.calls.apple.length, B.of('desk-look')[0]!.byButton, B.of('desk-look')[0]!.apple], [1, true, true]);
});
await provesAsync({ ...C, id: 'v688.d2.apple_refusals_each_say_their_own_plain_line_never_qwen', sourceRef: 'DeskLooks.appleLook: askApplePicture failure → its plainPictureError line; picture that cannot fit → its line; no fall back to Qwen' }, async () => {
  for (const code of ['unavailable', 'guardrail-refusal', 'unknown-op', 'launcher-offline', 'busy']) {
    const F = looks({ live: false, apple: async () => ({ ok: false as const, code, message: plainPictureError(code) }) });
    await F.L.handOver({ objectNumber: 1, side: picture().side }, 'hand-over');
    assert.deepEqual(F.calls.bubble, ['Looking…', plainPictureError(code)], `${code}: its own plain line`);
    assert.notEqual(F.calls.bubble[1], NO_VISION_LINE, `${code}: not "the model that sees isn't ready"`);
    assert.deepEqual([F.calls.hold, F.calls.said, F.calls.suggest], [[], [], []], `${code}: Qwen is not loaded, nothing is suggested`);
    const row = F.of('desk-look')[0]!; assert.deepEqual([row.apple, row.refused], [true, true]);
  }
  const big = looks({ live: false, appleImage: async () => null });
  await big.L.handOver({ objectNumber: 1, side: picture().side }, 'hand-over');
  assert.deepEqual([big.calls.bubble, big.calls.apple.length, big.calls.hold], [['Looking…', APPLE_PICTURE_TOO_BIG], 0, []]);
});

await provesAsync({ ...C, id: 'v6873.desk_sense.hand_over_refused_paths', sourceRef: 'DeskLooks.handOver: switch off → SWITCH_OFF_LINE; kept copy (no sha256) → its line; cannot see → the reason' }, async () => {
  const off = looks({ allowed: false, live: true });
  await off.L.handOver({ objectNumber: 1, side: picture().side }, 'hand-over');
  assert.deepEqual(off.calls.bubble, [SWITCH_OFF_LINE]); assert.deepEqual([off.calls.hold, off.calls.said], [[], []]); assert.equal(off.of('desk-look')[0]!.refused, true);
  const kept = looks();
  await kept.L.handOver({ objectNumber: 1, side: { ...picture().side, sha256: null } }, 'button');
  assert.match(String(kept.calls.bubble[0]), /kept objects/); assert.deepEqual(kept.calls.hold, []);
  const blind = looks({ live: true, cantSee: 'Choose a Qwen option and TAI can look.' });
  await blind.L.handOver({ objectNumber: 1, side: picture().side }, 'button');
  assert.deepEqual(blind.calls.bubble, ['Choose a Qwen option and TAI can look.']); assert.deepEqual([blind.calls.hold, blind.calls.said], [[], []]);
});

/* ── DeskWatch and the answers ── */
const CORNERS: DeskCorners = [[0.05, 0.95], [0.95, 0.95], [0.95, 0.05], [0.05, 0.05]];
let ids = 0;
const square = (b: LiftBox): Array<[number, number]> => [[b.x, b.y], [b.x + b.w, b.y], [b.x + b.w, b.y + b.h], [b.x, b.y + b.h]];
const ev = (kind: DeskEventInfo['kind'], box: LiftBox, id = ++ids): DeskEventInfo => ({ id, kind, box, outline: square(box), share: 0.01, cells: 4, live: 1, ref: 1 });
const atRest = (id: number): DeskObjectInfo => ({ id, found: true, fromInstance: true, instances: 2, inside: 0.9, cover: 0.85, score: 0.85, picture: true });
/** A DeskWatch over a real ReplicaStage, publishing to `sense`. */
function desk(sense: { setObjects: DeskSense['setObjects']; indicate: DeskSense['indicate'] }) {
  let clock = 50_000, seq = 0;
  const records: Array<{ event: string; metrics: Record<string, unknown> }> = [];
  const stage = new ReplicaStage({ lift: async () => picture().lift, record: () => undefined, now: () => clock, momentMs: 5 });
  const watch = new DeskWatch({ stage, sense, now: () => clock, record: (event, metrics) => records.push({ event, metrics: metrics as unknown as Record<string, unknown> }),
    pointAt: async () => ({ id: 1, found: false, fromInstance: false, instances: 0, inside: 0, cover: 0, score: 0, picture: false, reason: 'nothing-there' }) });
  stage.runStarted('desk', null);
  const frame = (d: Partial<DeskStatus> = {}, dt = 33) => {
    clock += dt;
    const f: DeskFrame = { seq: ++seq, w: 1920, h: 1080, sourceWidth: 1920, sourceHeight: 1080, hands: [], analyzeMs: 10, captureToSendMs: 20, cpuPercent: 15, sentAt: clock - 5, receivedAt: clock, rateFps: 30,
      desk: { state: 'watching', noise: 0.01, changed: 0, recalibrate: false, relearned: false, events: [], ...d }, deskMs: 2 };
    watch.frame(f, { armed: true, mirror: false, sensitivity: 0.5 }, clock);
  };
  const setDown = (...boxes: LiftBox[]) => { const es = boxes.map(b => ev('appeared', b)); frame({ events: es }); for (const e of es) watch.deskObject(atRest(e.id)); return es.map(e => watch.state().objects.find(o => o.pictureId === e.id)!.number); };
  const of = (event: string) => records.filter(r => r.event === event).map(r => r.metrics);
  return { watch, stage, frame, setDown, of, advance: (ms: number) => { clock += ms; }, now: () => clock };
}
const BOX = { pen: { x: 0.2, y: 0.6, w: 0.08, h: 0.06 }, box: { x: 0.5, y: 0.6, w: 0.08, h: 0.06 }, mug: { x: 0.62, y: 0.25, w: 0.08, h: 0.08 } };

await provesAsync({ ...C, id: 'v6873.desk_sense.desk_watch_publishes_objects_and_what_is_indicated', sourceRef: 'DeskWatch.set(objects) → sense.setObjects; DeskWatch.frame (selected) → sense.indicate; Stop → setLive(false) forgets' }, async () => {
  let clock = 0;
  const sense = new DeskSense(() => clock, () => true);
  const D = desk(sense);
  sense.setLive(true, null, null);
  D.watch.start(CORNERS);
  const [pen, box] = D.setDown(BOX.pen, BOX.box);
  assert.deepEqual(sense.fact()!.objects, [{ number: pen, name: null }, { number: box, name: null }], 'the numbered objects reach the sense');
  assert.equal(sense.fact()!.indicated, null);
  D.watch.selectByTag(box!); D.frame();
  assert.deepEqual(sense.fact()!.indicated, { number: box, how: 'selected', name: null }, 'the selected object is indicated');
  D.watch.setName(box!, 'tape measure');
  assert.deepEqual(sense.fact()!.indicated, { number: box, how: 'selected', name: 'tape measure' }, 'with Ty’s name for it');
  clock += INDICATED_MS + 1; assert.equal(sense.fact()!.indicated, null, 'five seconds without a frame: no longer indicated');
  D.frame(); assert.equal(sense.fact()!.indicated?.number, box, 'still selected on the next frame: indicated again');
  assert.deepEqual(D.of('desk-name'), [{ number: box, suggested: false, accepted: false, byOwner: true }]);
  D.watch.stop(); sense.setLive(false);
  assert.equal(sense.fact(), null);
});

await provesAsync({ ...C, id: 'v6873.desk_sense.answer_suggests_a_name_never_over_the_owners', sourceRef: 'DeskLooks (subscribeLook answered) → nameInAnswer → DeskWatch.suggest; acceptSuggestion → desk-name accepted; owner-named objects get no suggestion' }, async () => {
  const D = desk({ setObjects: () => undefined, indicate: () => undefined });
  D.watch.start(CORNERS);
  const [pen, box] = D.setDown(BOX.pen, BOX.box);
  const R = looks({ objectsFn: () => D.watch.objects(), suggest: (n, name) => D.watch.suggest(n, name), highlight: (n, l) => D.watch.highlight(n, l) });
  assert.equal(await R.L.take('object', 'What is this?', 'demonstrative', { number: pen }), true);
  R.answer('What is this?', 'This is a Sharpie marker. It is uncapped.');
  assert.deepEqual(D.watch.state().suggestions, { [pen!]: 'Sharpie marker' }, 'shown as a suggestion');
  assert.equal(D.watch.objects().find(o => o.number === pen)!.name, null, 'not a name until Ty accepts it');
  assert.deepEqual(R.of('desk-name'), [{ number: pen, suggested: true, accepted: false, byOwner: false }]);
  D.watch.acceptSuggestion(pen!);
  assert.equal(D.watch.objects().find(o => o.number === pen)!.name, 'Sharpie marker'); assert.deepEqual(D.watch.state().suggestions, {});
  assert.deepEqual(D.of('desk-name'), [{ number: pen, suggested: true, accepted: true, byOwner: false }]);
  // Ty named the box himself: TAI's look never replaces or shadows that, and no suggestion is recorded.
  D.watch.setName(box!, 'tape measure');
  assert.equal(await R.L.take('object', 'What is that?', 'demonstrative', { number: box }), true);
  R.answer('What is that?', 'This is a roll of duct tape.');
  assert.deepEqual(D.watch.state().suggestions, {}); assert.equal(D.watch.objects().find(o => o.number === box)!.name, 'tape measure');
  assert.equal(R.of('desk-name').length, 1, 'no suggestion row for an object Ty already named');
  // An answer that is not sure suggests nothing.
  D.watch.setName(pen!, null);
  assert.equal(await R.L.take('object', 'What is this thing?', 'demonstrative', { number: pen }), true);
  R.answer('What is this thing?', "I'm not sure. It is too blurry.");
  assert.deepEqual(D.watch.state().suggestions, {});
});

await provesAsync({ ...C, id: 'v6873.desk_sense.answer_by_number_highlights_known_numbers_only', sourceRef: 'DeskLooks (desk look answered) → numberInAnswer → highlight → DeskWatch.highlight (resting number) + desk-highlight; expires after HIGHLIGHT_MS' }, async () => {
  const D = desk({ setObjects: () => undefined, indicate: () => undefined });
  D.watch.start(CORNERS);
  const [, box] = D.setDown(BOX.pen, BOX.box, BOX.mug);
  const R = looks({ objectsFn: () => D.watch.objects(), suggest: (n, name) => D.watch.suggest(n, name), highlight: (n, l) => D.watch.highlight(n, l) });
  assert.equal(await R.L.take('desk', 'Where do I start?', 'router'), true);
  R.answer('Where do I start?', `Start with number ${box}, the base. Then attach the others.`);
  assert.deepEqual(D.watch.state().highlight && { number: D.watch.state().highlight!.number, label: D.watch.state().highlight!.label }, { number: box, label: null });
  assert.deepEqual(R.of('desk-highlight'), [{ number: box, known: true, labelled: false }]);
  assert.deepEqual(D.watch.state().suggestions, {}, 'a desk look names nothing');
  D.advance(8001); D.frame();
  assert.equal(D.watch.state().highlight, null, 'the outline lets go after a while');
  // A number that is not on the desk outlines nothing.
  assert.equal(await R.L.take('desk', 'Which one is the lid?', 'router'), true);
  R.answer('Which one is the lid?', 'The lid is number 9.');
  assert.equal(D.watch.state().highlight, null); assert.deepEqual(R.of('desk-highlight').at(-1), { number: 9, known: false, labelled: false });
  // Highlighting directly (the `desk.highlight` capability) with a label.
  assert.equal(R.L.highlight(box!, 'start here'), true); assert.equal(D.watch.state().highlight!.label, 'start here');
  D.watch.stop(); assert.equal(R.L.highlight(box!, null), false, 'no run: nothing to outline');
});

finishEvidenceSuite('v6.8.7.3 Desk Lab rework — the desk as a sense: the fact, the pre-screen, names, one look, handing over, and reading the answer');
