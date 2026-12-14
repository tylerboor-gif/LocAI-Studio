// v6.8.8.2 after Gate B (Ty, 11-25 rulings and his tai-mwwhxzon-sfv0w7 / tai-mwwi9i49-i8zmd0 / tai-mwwidp2i-yyrqc2 runs):
// F1 echo (her clipped tail, a torn reply with numbers), F2 (a lost beginning put back, a late result already answered),
// router v5 (`request`), the hold, F3 (the pointing ask asks the routing decision first), F4 (no lookup for a turn the typed
// decision called not fresh), F5 (the lookup bridge line), F6 (reminder quotes, one holiday not two), B6 (a picture goes to
// Apple on device when the private cloud does not take pictures), B9 (the Apple Cloud shortcut answers no turn) and B10
// (what she says she is). Real modules; models, the launcher and the native layer are stand-ins. $0, no network.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { createHash } from 'node:crypto';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { readFileSync } from 'node:fs';
import { judgeHerTurn, type HeardReply } from '../../src/utils/tai/appleSpeechAdapter';
import { isTornEchoOfReply } from '../../src/utils/tai/memory/echo';
import { keepLostBeginning, containedInAnswered } from '../../src/utils/tai/floor/finishRule';
import { ROUTER_VERSION, ROUTER_SCHEMA, ROUTER_INSTRUCTIONS, REQUEST_FIELD, REQUESTS, validateTypedRoute, turnFactsSchema } from '../../src/utils/tai/router/intents';
import { createTypedRouter, sharedTurnRouter, type Decide, type Facts, type TurnRouter } from '../../src/utils/tai/router/router';
import { createHybridBrain, type RouteDecision } from '../../src/utils/tai/brains/hybridBrain';
import { withPointingAsk, POINTING_ASK_LINE, resetPointingAskForTests, pointsOutside } from '../../src/utils/tai/senses/pointingAsk';
import { WEB_INSTRUCTION } from '../../src/utils/tai/browser/webLookup';
import { bridgeLine, startLookupBridge } from '../../src/utils/tai/floor/lookupBridge';
import { createTriggers } from '../../scripts/tai-store/triggers.mjs';
import { setTriggersTransportForTests, triggersView, saveTrigger, enableTrigger, triggerNotices, type TaiTrigger } from '../../src/utils/tai/triggers/client';
import { mergeSameOccasion } from '../../src/utils/tai/senses/calendar';
import { createQwenResponder, deepSeatCheckupTurn, QWEN_OWNER_LABEL } from '../../src/utils/tai/qwenResponder';
import { showCapture, confirmLook, resetLookForTests, setLookPhase, requestLook, type LookCapture } from '../../src/utils/tai/senses/look';
import { withCloudLanes } from '../../src/utils/tai/brains/cloudLane';
import { CLOUD_PREF_DEFAULTS, type CloudPrefs } from '../../src/utils/tai/cloudPrefs';
import { ShortcutRunError, LANE_SHORTCUTS, type ShortcutRunResult } from '../../src/utils/tai/senses/shortcuts';
import { TAI_PERSONA, brainFacts } from '../../src/utils/tai/persona';
import { PCC_DEEP_MANIFEST, BRAIN_MANIFESTS } from '../../src/utils/tai/brains/manifests';
import type { TaiResponder, TaiResponderContext } from '../../src/utils/tai/responder';
import type { TaiTurnV1, TaiTurnRoute } from '../../src/utils/tai/sessionProtocol';
import { proves, provesAsync, finishEvidenceSuite } from '../support/evidence';
import { setArrangementForRun } from '../../src/utils/tai/router/intents';
// v6.8.8.8 s3 (A0): the private cloud is live on deep brain first with its tools, so this test (about the on-device decision and the
// split arrangement, with the deep brain's tools off) holds that arrangement, the replay's "On-device decision first".
setArrangementForRun({ arrangement: 'split', deepTools: false });

const C = { claim: 'v6882.after_b' as never, evidence: 'production-behavior' as const };
const wait = (ms: number) => new Promise<void>(r => setTimeout(r, ms));

/* ── F1: her reply heard back (Ty's tai-mwwhxzon-sfv0w7 u6, tai-mwwi9i49-i8zmd0 u3) ── */
const R3 = 'Pushing the right switch up gives a presence boost for brighter mid-range and vocal clarity, while the left switch down cuts bass hum [W1]. The wide-range response also keeps the sound natural and clear [W2].';
const heardR3 = (over: Partial<HeardReply> = {}): HeardReply => ({ responseId: 'r3', text: R3, endedAt: 100_000, bargedIn: false, sound: { start: 80_000, end: 100_000, playing: false, clock: 'audio' }, ...over });
proves({ ...C, id: 'v6882.f1.her_clipped_tail_heard_back_is_dropped_when_its_sound_overlaps_hers', sourceRef: 'appleSpeechAdapter.ts judgeHerTurn (rule sound-tail)' }, () => {
  const TAIL = 'response also keeps the sound natural and clear.';
  const j = judgeHerTurn(TAIL, 98_000, heardR3(), 101_000, [97_000, 101_000]);
  assert.equal(j?.kind, 'drop'); assert.equal(j?.rule, 'sound-tail');
  assert.ok((j as { d: { overlapMs?: number } }).d.overlapMs! > 500, 'the audio overlapped her playback by more than half a second');
  // The same words with his audio entirely after her playback are his.
  assert.equal(judgeHerTurn(TAIL, 105_000, heardR3(), 107_000, [105_000, 107_000]), null);
  // A genuine turn is never dropped, even while her sound plays.
  const g = judgeHerTurn('Does it need a lot of gain?', 98_000, heardR3(), 101_000, [97_000, 101_000]);
  assert.notEqual(g?.kind, 'drop'); assert.equal(judgeHerTurn('Does it need a lot of gain?', 105_000, heardR3(), 107_000, [105_000, 107_000]), null);
  // The overlap is required: a tail whose audio only touches her playback is not dropped by this rule.
  assert.notEqual(judgeHerTurn(TAIL, 99_900, heardR3(), 101_000, [99_800, 100_200])?.rule, 'sound-tail');
});
proves({ ...C, id: 'v6882.f1.a_torn_reply_with_numbers_is_still_hers', sourceRef: 'memory/echo.ts letterEchoMeasure / isTornEchoOfReply' }, () => {
  const reply = 'They play the Denver Broncos on Friday, November 27 at 3:00 PM ET. It’s on Prime Video.';
  const heard = 'Den Friday November 27 3000 p.  Vide';
  assert.equal(isTornEchoOfReply(heard, reply), true);
  assert.equal(isTornEchoOfReply('Who do they play after that?', reply), false, 'a question of his is not hers');
  const j = judgeHerTurn(heard, 98_000, { responseId: 'r', text: reply, endedAt: 100_000, bargedIn: false, sound: { start: 90_000, end: 100_000, playing: false, clock: 'audio' } }, 101_000, [96_000, 100_500]);
  assert.equal(j?.kind, 'drop');
});

/* ── F2: a lost beginning is put back; words already answered make no new turn ── */
proves({ ...C, id: 'v6882.f2.a_final_that_lost_its_first_words_gets_them_back', sourceRef: 'floor/finishRule.ts keepLostBeginning' }, () => {
  assert.equal(keepLostBeginning('Does it need a lot of gain?', 'lot of gain.'), 'Does it need a lot of gain.');
  assert.equal(keepLostBeginning('Give me a sec', 'me a second.'), 'Give me a second.');
  assert.equal(keepLostBeginning('Does it need a lot of gain?', 'Does it need a lot of gain.'), null, 'a final that matches from the start is left alone');
  assert.equal(keepLostBeginning('Does it need', 'Does it need a lot of gain?'), null, 'a final that is not shorter is left alone');
  assert.equal(keepLostBeginning('Does it need a lot of gain?', 'What is the weather'), null, 'an unrelated final is left alone');
});
proves({ ...C, id: 'v6882.f2.words_already_in_the_answered_turn_are_no_turn_of_their_own', sourceRef: 'floor/finishRule.ts containedInAnswered' }, () => {
  assert.equal(containedInAnswered('sure SM7B for recording vocals?', 'What do you think about the sure SM7B for recording vocals?'), true);
  assert.equal(containedInAnswered('and the SM7B for recording vocals?', 'What do you think about the sure SM7B for recording vocals?'), false, 'a new word is a new turn');
  assert.equal(containedInAnswered('vocals recording', 'What do you think about recording vocals?'), false, 'order matters');
});

/* ── router v5: the `request` field ── */
proves({ ...C, id: 'v6882.router5.the_decision_carries_request_after_about_ty', sourceRef: 'router/intents.ts ROUTER_SCHEMA / turnFactsSchema / validateTypedRoute' }, () => {
  assert.equal(ROUTER_VERSION, 10);   // 6C K1: trained again, a new number; 6B C1: needs_fresh_information adds an explicit ask to search; v6.8.8.2 E3: the request field gained `save`; v6.8.8.3 G4: it moved to the turn's facts call
  const names = ROUTER_SCHEMA.fields.map(f => f.name);
  assert.ok(!names.includes('request'), 'G4: the routing decision no longer carries request');
  assert.deepEqual(turnFactsSchema(false).fields.map(f => (f as { name: string }).name), ['request'], 'the facts call asks it (5B R5: no act_for_me field; the act arrangement is off until route-1 picks one)');
  assert.deepEqual([...REQUEST_FIELD.choices], [...REQUESTS]);
  assert.ok(REQUESTS.includes('hold' as never) && REQUESTS.includes('deeper' as never) && REQUESTS.includes('qwen' as never) && REQUESTS.includes('none' as never));
  const ok = { intent: 'unknown', fast_lane_ok: false, needs_fresh_information: false, reasoning_depth: 'light', needs_frontier: false };
  assert.equal(validateTypedRoute({ ...ok, request: 'deeper' }).ok, true);
  assert.equal(validateTypedRoute(ok).ok, true, 'a decision without it is still valid');
  const bad = validateTypedRoute({ ...ok, request: 'sing' });
  assert.equal(bad.ok, false); assert.match(JSON.stringify((bad as { problems: string[] }).problems), /request/);
  // The check-up's two routing datasets carry version 5 and exactly this schema.
  for (const n of ['routing-accuracy', 'typed-output']) {
    const d = JSON.parse(readFileSync(`scripts/tai-native/evals/datasets/${n}.json`, 'utf8')) as { router: { version: number; schema: unknown; instructions: string } };
    assert.equal(d.router.version, ROUTER_VERSION, n); assert.deepEqual(d.router.schema, JSON.parse(JSON.stringify(ROUTER_SCHEMA)), n);
    assert.equal(d.router.instructions, ROUTER_INSTRUCTIONS, n);
  }
});
const BASE = { intent: 'small-talk', fast_lane_ok: true, needs_fresh_information: false, reasoning_depth: 'light', needs_frontier: false };
// v6.8.8.3 G4: `request` is the turn's facts call's value, not the decision's.
const typedRoute = (values: Record<string, unknown>) => createTypedRouter({ decide: (async () => ({ values: { ...BASE }, ms: 3 })) as Decide, facts: (async () => ({ values: { ...values }, ms: 2 })) as Facts, rules: async () => ({ rules: [] }) as never, record: () => {} });
await provesAsync({ ...C, id: 'v6882.router5.deeper_or_qwen_sends_the_turn_to_the_deep_seat_even_in_the_fast_lane', sourceRef: 'router/router.ts createTypedRouter (facts request deeper | qwen)' }, async () => {
  const st = { appleReady: true };
  const fast = await typedRoute({ request: 'none' })('How was your weekend, did you get any rest at all', { turnIndex: 1 }, st);
  assert.equal(fast.answer, 'apple', 'a fast-lane small-talk turn stays with Apple'); assert.equal(fast.request, 'none');
  for (const request of ['deeper', 'qwen']) {
    const d = await typedRoute({ request })('How was your weekend, did you get any rest at all', { turnIndex: 1 }, st);
    assert.equal(d.answer, 'qwen', request); assert.equal(d.request, request); assert.equal(d.tier, 'apple-model');
  }
  assert.equal((await typedRoute({})('How was your weekend, did you get any rest at all', { turnIndex: 1 }, st)).answer, 'apple', 'no request at all is as before');
});

/* ── hybrid stand-ins ── */
const apple = (say = 'Apple answered.') => ({ prepare: async () => {}, prewarm: async () => {}, close: async () => {}, offeredToolNames: () => [] as string[], summarize: async () => ({ summary: '', ms: 0 }), lastReplyRef: () => null, discardReply: () => {},
  respond: async (_t: string, c: TaiResponderContext) => { c.onText?.(say); return say; } });
function deepSeat(seen: TaiResponderContext[]) {
  return { source: 'qwen-local', label: 'q', streaming: true, model: { requested: 'q', resolved: 'q' }, prepare: async () => {},
    respond: async (_t: string, c: TaiResponderContext) => { seen.push(c); c.onText?.('Deep answer.'); return 'Deep answer.'; } };
}
const hybridWith = (route: TurnRouter, seen: TaiResponderContext[], appleSay?: string) => createHybridBrain({ qwen: deepSeat(seen) as never, apple: apple(appleSay) as never, route, hub: null,
  localBrain: (() => ({ preference: 'automatic', windowBasis: 'runtime-reported' })) as never, qwenHeadStart: () => false, assists: false });
const decision = (extra: Partial<RouteDecision>): RouteDecision => ({ decisionId: 'd1', answer: 'apple', tier: 'apple-model', reason: 'test', intent: 'small-talk', ...extra } as RouteDecision);
async function ask(brain: TaiResponder, text: string, extra: Partial<TaiResponderContext> = {}) {
  await brain.prepare!(new AbortController().signal);
  const routes: TaiTurnRoute[] = [];
  const out = await brain.respond(text, { turnIndex: 1, history: [], currentTurnId: 'u1', sessionId: 's', onRoute: (r: TaiTurnRoute) => routes.push(r), onText: () => {}, ...extra } as never);
  return { out, route: Object.assign({}, ...routes) as Record<string, unknown> };
}
await provesAsync({ ...C, id: 'v6882.hold.a_hold_gets_no_answer', sourceRef: 'hybridBrain.ts request hold → settle(none)' }, async () => {
  const seen: TaiResponderContext[] = [];
  const held = await ask(hybridWith(async () => decision({ request: 'hold' }), seen), 'Give me a second.');
  assert.equal(held.out, ''); assert.equal(held.route.answeredBy, 'none'); assert.equal(seen.length, 0, 'the deep seat was not asked');
  const normal = await ask(hybridWith(async () => decision({ request: 'none' }), seen), 'Hello there.');
  assert.equal(normal.out, 'Apple answered.');
  // Only Apple's own typed decision holds a turn: a rules decision with the same request answers.
  const rules = await ask(hybridWith(async () => decision({ request: 'hold', tier: 'rules' }), seen), 'Give me a second.');
  assert.notEqual(rules.out, '');
});

/* ── F3: the pointing ask asks the routing decision before it asks Ty ── */
await provesAsync({ ...C, id: 'v6882.f3.a_calendar_question_with_this_in_it_is_answered_not_asked_about', sourceRef: 'senses/pointingAsk.ts withPointingAsk deps.decide' }, async () => {
  const Q = "What's on my calendar this week?";
  assert.equal(pointsOutside(Q), true, 'the rule alone would have asked');
  const run = async (d: { tier?: string; intent?: string } | null, throws = false) => {
    resetPointingAskForTests(); resetLookForTests();
    const heard: string[] = []; let decided = 0;
    const inner = { source: 'qwen-apple', label: 'x', respond: async (t: string) => { heard.push(t); return `model: ${t}`; } } as unknown as TaiResponder;
    const r = withPointingAsk(inner, { desk: { fact: () => null }, reader: { about: async () => false, refersTo: async () => 'nothing' }, decide: async () => { decided++; if (throws) throw new Error('decision unavailable'); return d; } });
    const out = await r.respond(Q, { turnIndex: 1, currentTurnId: 't1', sessionId: 'p1', origin: 'active-speech', onRoute: () => {} } as never);
    return { out, heard, decided };
  };
  const answered = await run({ tier: 'apple-model', intent: 'calendar' });
  assert.equal(answered.out, `model: ${Q}`); assert.equal(answered.decided, 1); assert.deepEqual(answered.heard, [Q]);
  const unknown = await run({ tier: 'apple-model', intent: 'unknown' });
  assert.equal(unknown.out, POINTING_ASK_LINE); assert.equal(unknown.heard.length, 0);
  assert.equal((await run({ tier: 'rules', intent: 'calendar' })).out, POINTING_ASK_LINE, 'only Apple’s own typed decision counts');
  assert.equal((await run(null)).out, POINTING_ASK_LINE, 'no decision: the clarifying question as before');
  assert.equal((await run(null, true)).out, POINTING_ASK_LINE, 'a decision that failed: as before');
});
await provesAsync({ ...C, id: 'v6882.f3.one_routing_decision_per_turn_is_shared', sourceRef: 'router/router.ts sharedTurnRouter' }, async () => {
  let calls = 0;
  const inner: TurnRouter = async () => { calls++; return decision({}); };
  const shared = sharedTurnRouter(inner);
  const st = { appleReady: true };
  const a = await shared('What is that?', { turnIndex: 1, currentTurnId: 't1' }, st), b = await shared('What is that?', { turnIndex: 1, currentTurnId: 't1' }, st);
  assert.equal(calls, 1); assert.equal(a, b);
  await shared('What is that?', { turnIndex: 2, currentTurnId: 't2' }, st); assert.equal(calls, 2, 'another turn is its own decision');
  await shared('What is this?', { turnIndex: 1, currentTurnId: 't1' }, st); assert.equal(calls, 3, 'other words are their own decision');
  await shared('What is that?', { turnIndex: 1, currentTurnId: 't1' }, { appleReady: false }); assert.equal(calls, 4, 'other state is its own decision');
  await shared('x', { turnIndex: 1 }, st); await shared('x', { turnIndex: 1 }, st); assert.equal(calls, 6, 'a turn with no id is never shared');
});

/* ── F4: the typed decision's fresh-information call decides whether the deep seat is offered the hand-up ── */
await provesAsync({ ...C, id: 'v6882.f4.not_fresh_means_no_hand_up_offered', sourceRef: 'hybridBrain.ts qwenExit (never: 6B C1, a hand-up starts no search), decidedNotFresh' }, async () => {
  const run = async (extra: Partial<RouteDecision>) => {
    const seen: TaiResponderContext[] = []; let lookups = 0;
    await ask(hybridWith(async () => decision({ answer: 'qwen', intent: 'unknown', ...extra }), seen), 'What do you think about the SM7B for recording vocals?', { freshLookup: async () => { lookups++; return null; } } as never);
    return { exit: seen.at(-1)?.currentFactsExit === true, noLater: seen.at(-1)?.noLaterLine === true, lookups };
  };
  assert.deepEqual(await run({ needsFreshInformation: false }), { exit: false, noLater: true, lookups: 0 }, 'Apple’s decision said not fresh: no hand-up line, no lookup');
  // 6B C1: whether to look has two sources (the decision’s fresh field, his yes to her offer); a hand-up is neither, so the deep seat is offered no hand-up line on any turn
  const open = await run({});
  assert.deepEqual(open, { exit: false, noLater: true, lookups: 0 }, 'a decision that did not say: still no hand-up line (it would start nothing), and no lookup');
  const rules = await run({ tier: 'rules', needsFreshInformation: false });
  assert.deepEqual(rules, { exit: false, noLater: true, lookups: 0 }, 'a rules-tier turn is offered none either');
  const fresh = await run({ needsFreshInformation: true });
  assert.equal(fresh.lookups, 1, 'a fresh decision runs the lookup'); assert.equal(fresh.exit, false, 'and the deep seat is not offered the hand-up even then');
});
proves({ ...C, id: 'v6882.f4.the_web_answer_is_to_the_question_asked', sourceRef: 'browser/webLookup.ts WEB_INSTRUCTION' }, () => {
  assert.match(WEB_INSTRUCTION, /question as he asked it/);
  assert.match(WEB_INSTRUCTION, /never answer a different question/i);
  assert.match(WEB_INSTRUCTION, /\[W1\]/, 'it still asks for markers');
});

/* ── F5: one line from Apple while a lookup runs ── */
proves({ ...C, id: 'v6882.f5.the_bridge_line_is_one_short_sentence', sourceRef: 'floor/lookupBridge.ts bridgeLine' }, () => {
  assert.equal(bridgeLine('  “Checking when the Broncos play next.”  '), 'Checking when the Broncos play next.');
  assert.equal(bridgeLine('Checking the schedule. Then I will read the pages and tell you everything I find.'), 'Checking the schedule.');
  const long = bridgeLine(`Checking ${'the very long schedule of every team '.repeat(8)}now.`)!;
  assert.ok(long.length <= 121, `${long.length} chars`); assert.match(long, /[.!?…]$/);
  assert.equal(bridgeLine('Looking at the **Broncos** schedule'), 'Looking at the Broncos schedule.', 'no markup; ends as a sentence');
  assert.equal(bridgeLine('  '), null); assert.equal(bridgeLine('ok'), null);
});
await provesAsync({ ...C, id: 'v6882.f5.the_line_is_said_on_a_spoken_turn_only_and_only_if_nothing_came_first', sourceRef: 'floor/lookupBridge.ts startLookupBridge' }, async () => {
  const rig = (ctx: Partial<TaiResponderContext>) => {
    const said: string[] = [], routes: Array<Record<string, any>> = [], timers: Array<() => void> = [], cleared: unknown[] = [], written: string[] = [];
    const context = { onText: (d: string) => said.push(d), onRoute: (r: Record<string, any>) => routes.push(r), ...ctx } as TaiResponderContext;
    const b = startLookupBridge(context, 'When do the Broncos play?', { write: async q => { written.push(q); return 'Checking the Broncos schedule.'; },
      setTimer: fn => { timers.push(fn); return timers.length; }, clearTimer: t => cleared.push(t) });
    return { b, said, routes, timers, cleared, written };
  };
  // A spoken turn (v6.8.8.6 s3 C5): the line is WRITTEN at once; it is said when the timer has fired and the text is written.
  const s = rig({ origin: 'active-speech' });
  assert.equal(s.timers.length, 1); assert.deepEqual(s.written, ['When do the Broncos play?'], 'the writer started with the lookup, not at the timer'); await wait(5);
  assert.deepEqual(s.said, [], 'written but not due: not said yet');
  s.timers[0]!(); await wait(5);
  assert.deepEqual(s.said, ['Checking the Broncos schedule. ']);
  assert.ok(s.routes.some(r => r.host?.kind === 'status' && r.host.leadChars === s.said[0]!.length), 'her own words, host-marked');
  assert.equal(s.b.settle(), 'Checking the Broncos schedule. ', 'settle reports what was said');
  // The answer's first words came before the timer: nothing is said.
  const q = rig({ origin: 'active-speech' });
  assert.equal(q.b.settle(), ''); assert.equal(q.cleared.length, 1, 'the timer was cleared');
  q.timers[0]?.(); await wait(5); assert.deepEqual(q.said, []);
  // The line is written but the answer comes first: dropped.
  const late = rig({ origin: 'active-speech' }); late.timers[0]!(); late.b.settle(); await wait(5); assert.deepEqual(late.said, []);
  // A typed turn gets nothing.
  const t = rig({ origin: 'typed' }); assert.equal(t.timers.length, 0); assert.equal(t.b.settle(), ''); assert.deepEqual(t.said, []);
  const noText = rig({ origin: 'active-speech', onText: undefined }); assert.equal(noText.timers.length, 0);
});

/* ── F6: reminder quotes, one holiday not two ── */
const MON = new Date(2026, 10, 2, 14, 0).getTime();
let clock = MON;
const dir = mkdtempSync(join(tmpdir(), 'locai-after-b-'));
const store = createTriggers({ dir, now: () => clock, autoTick: false });
setTriggersTransportForTests((async (input: RequestInfo | URL, init?: RequestInit) => {
  const u = new URL(String(input).replace('/launcher', 'http://launcher.invalid'));
  let code = 0, body: unknown = null;
  await store.handleLocal(u, { method: init?.method ?? 'GET' } as never, (c: number, b: unknown) => { code = c; body = b; }, async () => ({ body: init?.body ? JSON.parse(String(init.body)) : {} }));
  return new Response(JSON.stringify(body), { status: code || 404 });
}) as typeof fetch);
await provesAsync({ ...C, id: 'v6882.f6.a_held_reminder_has_single_curly_quotes_whatever_the_text_carries', sourceRef: 'scripts/tai-store/triggers.mjs keepSayForNext (unquote)' }, async () => {
  const texts: Array<[string, string]> = [['Stretch your legs', 'Stretch your legs'], ['"Stretch your legs"', 'Stretch your legs'], ['“Stretch your legs”', 'Stretch your legs'], ["'Stretch your legs'", 'Stretch your legs'], ['“"Stretch your legs"”', 'Stretch your legs'], ['He said "go" and left', 'He said "go" and left']];
  for (const [text, inner] of texts) {
    const name = `Quiet ${text}`;
    const v = await saveTrigger({ name, kind: 'schedule', schedule: { time: '23:00', days: [0, 1, 2, 3, 4, 5, 6] }, quietHours: { start: '22:00', end: '07:00' }, action: { kind: 'say', text }, delivery: { mac: false, remote: false, nextConversation: true } } as never);
    const t = v.triggers.find((x: TaiTrigger) => x.name === name)!; await enableTrigger(t.id, true);
    clock = new Date(2026, 10, 2, 23, 0, 30).getTime(); await triggersView();
    const n = (await triggerNotices('next')).filter(x => x.triggerId === t.id);
    assert.equal(n.length, 1, text); assert.ok(n[0]!.text.endsWith(`: “${inner}”`), `${text} → ${n[0]!.text}`);
    assert.ok(!/[“”]["“”'‘’]|["“”'‘’][“”]/.test(n[0]!.text.slice(n[0]!.text.indexOf(':'))) || inner.includes('"'), 'no doubled quote marks');
    await enableTrigger(t.id, false); clock = MON;
  }
});
proves({ ...C, id: 'v6882.f6.one_holiday_on_two_calendars_is_one_occasion', sourceRef: 'senses/calendar.ts mergeSameOccasion' }, () => {
  const day = new Date(2026, 10, 26, 0, 0).getTime(), end = day + 86_400_000;
  const ev = (title: string, calendar: string, o: Record<string, unknown> = {}) => ({ title, calendar, start: day, end, allDay: true, ...o });
  const merged = mergeSameOccasion([ev('Thanksgiving', 'Holidays'), ev('Thanksgiving Day', 'US Holidays'), ev('Dentist', 'Home')]);
  assert.deepEqual(merged.map(e => e.title), ['Thanksgiving Day', 'Dentist'], 'the longer title, once, in its place');
  const timed = mergeSameOccasion([ev('Thanksgiving', 'Holidays', { allDay: false, start: day + 3_600_000, end: day + 7_200_000 }), ev('Thanksgiving Day', 'US Holidays', { allDay: false, start: day + 3_600_000, end: day + 7_200_000 })]);
  assert.equal(timed.length, 2, 'timed events are never merged');
  assert.equal(mergeSameOccasion([ev('Thanksgiving', 'Holidays'), ev('Thanksgiving Day', 'Holidays')]).length, 2, 'the same calendar is never merged');
  assert.equal(mergeSameOccasion([ev('Thanksgiving', 'A'), ev('Thanksgiving', 'B', { start: day + 86_400_000, end: end + 86_400_000 })]).length, 2, 'another day is another occasion');
  assert.equal(mergeSameOccasion([ev('Team lunch', 'A'), ev('Team dinner', 'B')]).length, 2, 'different occasions stay');
});

/* ── B6: a picture, with Apple's private cloud not taking pictures ── */
await provesAsync({ ...C, id: 'v6882.b6.a_picture_goes_to_apple_on_device_when_the_private_cloud_takes_none', sourceRef: "qwenResponder.ts transport 'pcc' → answerPictureOnDevice" }, async () => {
  resetLookForTests();
  const urls: string[] = [];
  const fetchImpl = (async (url: string) => {
    urls.push(String(url));
    if (String(url).endsWith('/status')) return new Response(JSON.stringify({ state: 'ready', pccCheck: { available: true }, image: 'ignored' }));
    return new Response('{}', { status: 200 });
  }) as typeof fetch;
  const PNG = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';
  const bytes = Buffer.from(PNG, 'base64'), sha = createHash('sha256').update(bytes).digest('hex');
  const capture: LookCapture = { imageRef: 'img-1', expiresAt: Date.now() + 120_000, sha256: sha, preview: `data:image/png;base64,${PNG}`, source: 'camera', width: 1, height: 1, bytes: bytes.length, captureMs: null, meanLuminance: null, luminanceSpread: null, kept: false, fixture: true };
  const op = requestLook('camera', null); setLookPhase('capturing', { source: 'camera' }, op); showCapture(capture, { operationId: op });
  await confirmLook({}, async () => ({ ok: true, confirmed: true }) as never);
  const asked: Array<{ prompt: string; image: unknown }> = [], fitted: string[] = [];
  const pcc = createQwenResponder({ fetchImpl, transport: 'pcc', pollMs: 1, pictureToCloud: () => true,
    fitPicture: async uri => { fitted.push(uri); return { image: { base64: PNG, mime: 'image/png' as const } }; },
    applePicture: async (prompt, image) => { asked.push({ prompt, image }); return { ok: true, text: 'A small white square.', ms: 5, ttftMs: 2, wallMs: 5 }; } });
  await pcc.prepare!(new AbortController().signal);
  const routes: Array<Record<string, any>> = [], said: string[] = [];
  const out = await pcc.respond('What is this?', { turnIndex: 1, currentTurnId: 'u1', sessionId: 's', origin: 'active-speech', onRoute: (r: any) => routes.push(r), onText: (d: string) => said.push(d) } as never);
  assert.equal(out, 'A small white square.'); assert.deepEqual(said, ['A small white square.']);
  assert.equal(fitted.length, 1); assert.equal(fitted[0], capture.preview, 'the picture Ty confirmed is the one Apple gets');
  assert.equal(asked.length, 1); assert.match(asked[0]!.prompt, /What is this\?/);
  const route = Object.assign({}, ...routes);
  assert.equal(route.pictureBy, 'apple-on-device'); assert.equal(route.deepBrain, 'apple');
  assert.ok(!urls.some(u => u.endsWith('/tai/pcc/generate')), 'nothing was posted to the private cloud');
  // A picture too large for Apple is said plainly, with no answer made up.
  resetLookForTests();
  const op2 = requestLook('camera', null); setLookPhase('capturing', { source: 'camera' }, op2); showCapture({ ...capture, imageRef: 'img-2' }, { operationId: op2 });
  await confirmLook({}, async () => ({ ok: true, confirmed: true }) as never);
  const big = createQwenResponder({ fetchImpl, transport: 'pcc', pollMs: 1, pictureToCloud: () => true, fitPicture: async () => null, applePicture: async () => { throw new Error('must not be asked'); } });
  await big.prepare!(new AbortController().signal);
  assert.match(await big.respond('What is this?', { turnIndex: 1, currentTurnId: 'u2', sessionId: 's', onRoute: () => {}, onText: () => {} } as never), /too large/);
});

/* ── B9: the Apple Cloud shortcut answers no turn ── */
const runs: string[] = [];
let prefs: CloudPrefs = { ...CLOUD_PREF_DEFAULTS };
const fakeRun = (async (name: string) => { runs.push(name); return { name, outcome: 'ok', text: 'From the cloud.', exitCode: 0, ms: 5, outputBytes: 15, outputKind: 'text', stderr: '', heartbeats: 0, killed: false } as ShortcutRunResult; }) as never;
const fakeList = (async () => ({ names: [LANE_SHORTCUTS['apple-cloud'], LANE_SHORTCUTS.macgpt], folderMissing: false, ms: 1 })) as never;
const laneDeps = (extra: Record<string, unknown> = {}) => ({ run: fakeRun, list: fakeList, prefs: () => prefs, readinessTtlMs: 0, bridgeDelayMs: 10_000, ...extra });
const local = (answers: string[]): TaiResponder => ({ source: 'qwen-local', label: 'q', streaming: true, respond: async (t, c) => { answers.push(t); c.onText?.('Local.'); return 'Local.'; } });
await provesAsync({ ...C, id: 'v6882.b9.the_apple_cloud_shortcut_never_runs_when_retired', sourceRef: 'brains/cloudLane.ts withCloudLanes deps.retireAppleCloud' }, async () => {
  const turn = async (brain: TaiResponder, text: string) => { const routes: TaiTurnRoute[] = []; const out = await brain.respond(text, { turnIndex: 1, onRoute: r => routes.push(r), onText: () => {} }); return { out, route: Object.assign({}, ...routes) as Record<string, unknown> }; };
  // Without the flag: the explicit phrase still runs the lane (the lane's mechanics are unchanged).
  runs.length = 0; let answers: string[] = [];
  let r = await turn(withCloudLanes(local(answers), laneDeps()), 'think harder about EQ');
  assert.deepEqual(runs, ['TAI Cloud']); assert.equal(r.out, 'From the cloud.');
  // With it: explicit, no shortcut; the local brain answers.
  runs.length = 0; answers = [];
  r = await turn(withCloudLanes(local(answers), laneDeps({ retireAppleCloud: true })), 'think harder about EQ');
  assert.deepEqual(runs, []); assert.equal(r.out, 'Local.'); assert.deepEqual(answers, ['think harder about EQ'], 'the words go to the brain as they are');
  assert.equal(r.route.answeredBy, 'none'); assert.match(String(r.route.reason), /no longer answers turns/);
  // Automatic escalation from a deep typed decision: also no shortcut.
  runs.length = 0; const seen: TaiResponderContext[] = [];
  const hy = createHybridBrain({ qwen: deepSeat(seen) as never, apple: apple() as never, route: async () => decision({ answer: 'qwen', intent: 'technical', reasoningDepth: 'deep', fastLaneOk: false, needsFreshInformation: false, needsFrontier: false }), hub: null,
    localBrain: (() => ({ preference: 'automatic', windowBasis: 'runtime-reported' })) as never, qwenHeadStart: () => false, assists: false });
  await hy.prepare!(new AbortController().signal);
  r = await turn(withCloudLanes(hy, laneDeps({ retireAppleCloud: true })), 'Why does parallel compression sound louder?');
  assert.deepEqual(runs, []); assert.equal(r.out, 'Deep answer.');
  runs.length = 0; const hy2 = createHybridBrain({ qwen: deepSeat([]) as never, apple: apple() as never, route: async () => decision({ answer: 'qwen', intent: 'technical', reasoningDepth: 'deep', fastLaneOk: false, needsFreshInformation: false, needsFrontier: false }), hub: null,
    localBrain: (() => ({ preference: 'automatic', windowBasis: 'runtime-reported' })) as never, qwenHeadStart: () => false, assists: false });
  await hy2.prepare!(new AbortController().signal);
  await turn(withCloudLanes(hy2, laneDeps()), 'Why does parallel compression sound louder?');
  assert.deepEqual(runs, ['TAI Cloud'], 'without the flag the automatic lane still runs, so the flag is what stopped it');
  // MacGPT's explicit lane still runs.
  runs.length = 0; answers = [];
  r = await turn(withCloudLanes(local(answers), laneDeps({ retireAppleCloud: true })), 'Ask ChatGPT about my master bus');
  assert.deepEqual(runs, [LANE_SHORTCUTS.macgpt]); assert.equal(r.out, 'From the cloud.');
});
proves({ ...C, id: 'v6882.b9.every_conversation_mode_retires_it', sourceRef: 'host.ts withCloudLanes call sites' }, () => {
  const src = readFileSync('src/utils/tai/host.ts', 'utf8');
  const calls = src.match(/withCloudLanes\((?:[^()]|\([^()]*(?:\([^()]*\)[^()]*)*\))*\)/g) ?? [];
  assert.ok(calls.length >= 5, `${calls.length} calls found`);
  for (const c of calls) assert.match(c, /retireAppleCloud: true/, c.slice(0, 90));
});

/* ── B10: what she says she is ── */
proves({ ...C, id: 'v6882.b10.she_is_his_assistant_not_a_voice_in_locai_and_the_deep_seat_says_fm_serve', sourceRef: 'persona.ts TAI_PERSONA.identity / brainFacts; qwenResponder.ts deepSeatCheckupTurn' }, () => {
  assert.ok(!/voice in LocAI/i.test(TAI_PERSONA.identity), TAI_PERSONA.identity);
  const pcc = brainFacts({ ...PCC_DEEP_MANIFEST, version: 'fm-serve' }).join(' ');
  assert.match(pcc, /fm serve/); assert.doesNotMatch(pcc, /TAI Cloud shortcut|shortcut/i);
  const lane = brainFacts(BRAIN_MANIFESTS['apple-cloud']).join(' ');
  assert.match(lane, /TAI Cloud shortcut/, 'the shortcut lane still says its own transport'); assert.doesNotMatch(lane, /fm serve/);
  const t = deepSeatCheckupTurn();
  assert.match(t.system, /fm serve/); assert.ok(t.prefix.endsWith(QWEN_OWNER_LABEL), 'its prefix ends where Ty’s words go');
  assert.ok(!/voice in LocAI/i.test(t.system));
});

finishEvidenceSuite('v6.8.8.2 after Gate B: echo, lost beginnings, router v5, the hold, the pointing ask, no lookup for a not-fresh turn, the bridge line, reminders and holidays, a picture on Apple on device, the retired shortcut, what she says she is');
