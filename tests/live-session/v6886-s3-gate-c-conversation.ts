// v6.8.8.6 session 3, Gate C — conversation and voice (C2–C9; C1's launcher half is scripts/smart-turn.test.mjs, its turn-1
// counts are scripts/probe/turn-1.test.mjs, and its Swift half is compiled by the CI Mac). Real modules: resumeReply, the
// reducer, the hybrid brain (decision, models and Apple stand-ins), the deep seat (brains stand-ins), the lookup bridge with a
// scripted clock, withHandsTaskContext, webAnswerBefore (pages read through the fixture web), and the Apple speech adapter
// against a scripted LocAI Voice. Every time is a scripted offset; nothing reads today's date. Sentences are made up. $0.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { heardUpTo, sentenceStart, unheardRest } from '../../src/utils/tai/resumeReply';
import { REQUESTS, REQUEST_FIELD } from '../../src/utils/tai/router/intents';
import { newTaiSession, reduceTaiSession, type TaiSessionEvent, type TaiTurnRoute, type TaiTurnV1 } from '../../src/utils/tai/sessionProtocol';
import { createHybridBrain, type RouteDecision } from '../../src/utils/tai/brains/hybridBrain';
import type { TurnRouter } from '../../src/utils/tai/router/router';
import { startLookupBridge, LOOKUP_BRIDGE_MS } from '../../src/utils/tai/floor/lookupBridge';
import { createDeepSeat, lastDeepNow, subscribeDeepNow } from '../../src/utils/tai/brains/deepSeat';
import { DUMMY_PARKING, HandsPilot } from '../../src/utils/tai/hands/pilot';
import { withHandsTaskContext } from '../../src/utils/tai/hands/taskContext';
import { withWebLookup, webAnswerBefore, forgetWebDocsForTests, setWebEmbedderForTests } from '../../src/utils/tai/browser/webLookup';
import { setNativeTransportForTests, nativeConsentArm } from '../../src/utils/tai/nativeClient';
import { ttsLauncher } from '../support/v6861-tts-launcher';
import { startFixtureServer } from '../../scripts/tai-native/browser-fixtures.mjs';
import { createAppleSpeechAdapter, type HelperEvent, type SpeechBridge } from '../../src/utils/tai/appleSpeechAdapter';
import { TaiSessionController } from '../../src/utils/tai/sessionController';
import { voiceDiagnostics, resetVoiceReadinessForTests } from '../../src/utils/tai/voiceReadiness';
import type { TaiResponder, TaiResponderContext } from '../../src/utils/tai/responder';
import { proves, provesAsync, finishEvidenceSuite } from '../support/evidence';

const C = { claim: undefined as never, evidence: 'production-behavior' as const };
const realSetTimeout = globalThis.setTimeout;
const sleep = (ms: number) => new Promise<void>(r => realSetTimeout(r, ms));
const until = async (f: () => boolean, label: string, ms = 4000) => { const end = Date.now() + ms; while (!f()) { if (Date.now() > end) throw new Error(`Timed out: ${label}`); await sleep(5); } };
setWebEmbedderForTests(null);

/* ── C4: heardUpTo / sentenceStart / unheardRest ── */
const GEN = 'The river is long. It starts in the hills! Does it end at the sea? Yes it does.';
const asst = (o: Record<string, unknown>) => ({ id: 'a', role: 'assistant', responseId: 'r1', generatedText: GEN, heardText: '', delivery: 'interrupted', ...o }) as unknown as TaiTurnV1;
proves({ ...C, id: 'v6886.s3c.c4_heard_up_to_and_the_start_of_the_cut_sentence', sourceRef: 'resumeReply.ts heardUpTo / sentenceStart' }, () => {
  assert.equal(heardUpTo('abcdef', 'abcxyz'), 3); assert.equal(heardUpTo('abc', ''), 0); assert.equal(heardUpTo('abc', 'abcdef'), 3);
  const cut = GEN.indexOf('hills') + 2;                  // cut inside the second sentence
  assert.equal(sentenceStart(GEN, cut), GEN.indexOf('It starts'), 'back to the start of the sentence he was cut off in');
  assert.equal(sentenceStart(GEN, 3), 0, 'inside the first sentence: the start');
  assert.equal(sentenceStart(GEN, 0), 0);
  assert.equal(sentenceStart('One.\nTwo and more', 10), 5, 'a line break starts a sentence');
  assert.equal(sentenceStart(GEN, GEN.length + 50), GEN.indexOf('Yes it does'), 'past the end is the last sentence');
});
proves({ ...C, id: 'v6886.s3c.c4_the_unheard_rest_of_the_last_interrupted_reply', sourceRef: 'resumeReply.ts unheardRest' }, () => {
  const heard = GEN.slice(0, GEN.indexOf('hills') + 2);
  const rest = unheardRest([asst({ heardText: heard, route: { answeredBy: 'apple', intent: 'web' } })])!;
  assert.equal(rest.responseId, 'r1'); assert.equal(rest.fromChar, GEN.indexOf('It starts'));
  assert.equal(rest.text, 'It starts in the hills! Does it end at the sea? Yes it does.', 'whole sentences, from the cut one');
  assert.equal(rest.route?.intent, 'web', "that reply's route is carried");
  assert.equal(unheardRest([asst({ heardText: '' })])!.text, GEN, 'nothing heard: all of it');
  assert.equal(unheardRest([asst({ heardText: GEN, delivery: 'cancelled' })]), null, 'he heard all of it');
  assert.equal(unheardRest([asst({ heardText: heard, delivery: 'heard' })]), null, 'a finished reply is not resumed');
  assert.equal(unheardRest([asst({ heardText: heard, delivery: 'cancelled' })])!.fromChar, GEN.indexOf('It starts'), 'cancelled counts as cut off');
  assert.equal(unheardRest([asst({ heardText: heard }), asst({ responseId: 'r2', generatedText: 'Fine.', heardText: 'Fine.', delivery: 'heard' })]), null, 'a later reply finished: the conversation moved on');
  assert.equal(unheardRest([asst({ heardText: heard }), asst({ responseId: 'r2', generatedText: '', delivery: 'generated' })])!.responseId, 'r1', 'the reply in progress has no text and is passed over');
  assert.equal(unheardRest([]), null); assert.equal(unheardRest(undefined), null);
  assert.equal(unheardRest([{ id: 'u', role: 'user', text: 'hello' } as unknown as TaiTurnV1]), null);
});

/* ── C4: the request enum ── */
proves({ ...C, id: 'v6886.s3c.c4_requests_enum_has_resume_and_the_decision_field_describes_it', sourceRef: 'router/intents.ts REQUESTS, REQUEST_FIELD' }, () => {
  assert.deepEqual([...REQUESTS], ['none', 'hold', 'deeper', 'qwen', 'waiting', 'save', 'resume']);
  assert.deepEqual([...(REQUEST_FIELD.choices as readonly string[])], [...REQUESTS], 'the schema offers exactly the enum');
  assert.match(REQUEST_FIELD.description, /resume: /);
});

/* ── C4: the hybrid brain says the unheard rest ── */
const appleSeen: TaiResponderContext[] = [];
const apple = (say = 'Apple answered.') => ({ prepare: async () => {}, prewarm: async () => {}, close: async () => {}, offeredToolNames: () => [] as string[], summarize: async () => ({ summary: '', ms: 0 }), lastReplyRef: () => null, discardReply: () => {},
  respond: async (_t: string, c: TaiResponderContext) => { appleSeen.push(c); c.onText?.(say); return say; } });
const deepModel = { source: 'qwen-local', label: 'q', streaming: true, model: { requested: 'q', resolved: 'q' }, prepare: async () => {}, respond: async (_t: string, c: TaiResponderContext) => { c.onText?.('Deep answer.'); return 'Deep answer.'; } };
const hybridWith = (route: TurnRouter) => createHybridBrain({ qwen: deepModel as never, apple: apple() as never, route, hub: null, localBrain: (() => ({ preference: 'automatic', windowBasis: 'runtime-reported' })) as never, qwenHeadStart: () => false, assists: false });
const decision = (extra: Partial<RouteDecision>): RouteDecision => ({ decisionId: 'd1', answer: 'apple', tier: 'apple-model', reason: 'test', intent: 'small-talk', ...extra } as RouteDecision);
async function ask(brain: TaiResponder, text: string, extra: Record<string, unknown> = {}) {
  appleSeen.length = 0;
  await brain.prepare!(new AbortController().signal);
  const routes: TaiTurnRoute[] = [], texts: string[] = [];
  const out = await brain.respond(text, { turnIndex: 2, history: [], currentTurnId: 'u2', sessionId: 's', onRoute: (r: TaiTurnRoute) => routes.push(r), onText: (t: string) => texts.push(t), ...extra } as never);
  return { out, texts, route: Object.assign({}, ...routes) as Record<string, any> };
}
await provesAsync({ ...C, id: 'v6886.s3c.c4_resume_says_the_unheard_rest_with_the_old_replys_route', sourceRef: 'hybridBrain.ts request resume (apple-model tier) + resumeReply.unheardRest' }, async () => {
  const heard = GEN.slice(0, GEN.indexOf('hills') + 2);
  const history = [asst({ heardText: heard, route: { answeredBy: 'apple', intent: 'web', webLookup: { query: 'river' } } })];
  const r = await ask(hybridWith(async () => decision({ request: 'resume' })), 'Carry on.', { history });
  assert.equal(r.out, 'It starts in the hills! Does it end at the sea? Yes it does.'); assert.deepEqual(r.texts, [r.out]);
  assert.equal(r.route.request, 'resume'); assert.deepEqual(r.route.resumed, { responseId: 'r1', fromChar: GEN.indexOf('It starts') });
  assert.equal(r.route.answeredBy, 'none'); assert.equal(r.route.intent, 'web', 'a follow-up about those pages is still a web follow-up');
  assert.deepEqual(r.route.webLookup, { query: 'river' });
  // (Apple's speculative answer starts alongside the decision and is dropped; none of its text reached the reply, above.)
  // Not on a turn LocAI Voice did not settle.
  const unsettled = await ask(hybridWith(async () => decision({ request: 'resume' })), 'Carry on.', { history, turnSettled: false });
  assert.notEqual(unsettled.out, 'It starts in the hills! Does it end at the sea? Yes it does.');
  assert.equal(unsettled.route.resumed, undefined);
});
await provesAsync({ ...C, id: 'v6886.s3c.c4_nothing_to_resume_is_said_in_the_route_and_answered_as_any_turn', sourceRef: 'hybridBrain.ts request resume with no interrupted reply → onRoute resumeNothing' }, async () => {
  const done = [asst({ heardText: GEN, delivery: 'heard' })];
  const r = await ask(hybridWith(async () => decision({ request: 'resume' })), 'Carry on.', { history: done });
  assert.equal(r.route.resumeNothing, true); assert.equal(r.route.resumed, undefined);
  assert.equal(r.out, 'Apple answered.', 'the turn is answered as any turn');
  const none = await ask(hybridWith(async () => decision({ request: 'resume' })), 'Carry on.');
  assert.equal(none.route.resumeNothing, true);
});

/* ── C3: the reducer records why a reply was silent ── */
proves({ ...C, id: 'v6886.s3c.c3_response_text_only_sets_route_silent_when_the_turn_has_a_route', sourceRef: 'sessionProtocol.ts response.text-only → route.silent' }, () => {
  const ev = (s: ReturnType<typeof newTaiSession>, e: Record<string, unknown>) => ({ epoch: s.epoch, at: 1, ...e }) as TaiSessionEvent;
  const run = (route: boolean, reason: string) => {
    let s = newTaiSession({ sessionId: 's', mode: 'apple-local', at: 0 });
    s = reduceTaiSession(s, ev(s, { type: 'response.started', responseId: 'r1', source: 'apple-local' }));
    if (route) s = reduceTaiSession(s, ev(s, { type: 'response.route', responseId: 'r1', route: { answeredBy: 'apple', tier: 'rules', reason: 'fixture' } }));
    s = reduceTaiSession(s, ev(s, { type: 'response.text-only', responseId: 'r1', reason }));
    return s.turns.find(t => t.role === 'assistant') as unknown as { delivery: string; textOnlyReason: string; route?: TaiTurnRoute };
  };
  for (const why of ['only-an-address', 'empty-reply', 'no-audio', 'voice-not-ready']) {
    const t = run(true, why); assert.equal(t.delivery, 'text-only'); assert.equal(t.textOnlyReason, why); assert.equal(t.route?.silent, why, `silent: ${why}`); assert.equal(t.route?.answeredBy, 'apple', 'the rest of the route is kept');
  }
  const bare = run(false, 'empty-reply'); assert.equal(bare.textOnlyReason, 'empty-reply'); assert.equal(bare.route, undefined, 'no route, no invented one');
  assert.equal(run(true, 'x'.repeat(200)).route?.silent?.length, 80, 'bounded like textOnlyReason');
});

/* ── C5: the lookup line, with a scripted clock ── */
proves({ ...C, id: 'v6886.s3c.c5_the_line_is_written_at_once_and_said_when_due_and_written', sourceRef: 'floor/lookupBridge.ts startLookupBridge' }, () => {
  assert.equal(LOOKUP_BRIDGE_MS, 2000);
  const mk = (ctx: Partial<TaiResponderContext> = {}) => {
    const said: string[] = [], routes: Array<Record<string, any>> = [], timers: Array<{ f: () => void; ms: number }> = [], written: Array<{ q: string; signal: AbortSignal; resolve: (l: string) => void }> = [];
    const context = { origin: 'active-speech', onText: (d: string) => said.push(d), onRoute: (r: Record<string, any>) => routes.push(r), ...ctx } as TaiResponderContext;
    const b = startLookupBridge(context, 'Who built the old bridge?', { write: (q, signal) => new Promise<string>(resolve => written.push({ q, signal, resolve })), setTimer: (f, ms) => { timers.push({ f, ms }); return timers.length; }, clearTimer: () => {} });
    return { b, said, routes, timers, written };
  };
  // Written first, then due: said at the timer.
  const a = mk();
  assert.equal(a.written.length, 1, 'the writer started with the lookup'); assert.equal(a.written[0]!.q, 'Who built the old bridge?'); assert.equal(a.timers[0]!.ms, 2000);
  return Promise.resolve().then(async () => {
    a.written[0]!.resolve('Looking that up now.'); await sleep(2);
    assert.deepEqual(a.said, [], 'written but not yet due: not said');
    a.timers[0]!.f(); assert.deepEqual(a.said, ['Looking that up now. ']);
    assert.ok(a.routes.some(r => r.lookupBridge === true && r.host?.kind === 'status' && r.host.leadChars === a.said[0]!.length), 'one line, hers, marked as host text');
    assert.equal(a.b.settle(), 'Looking that up now. ');
    // Due first, then written: said as soon as it is written, once.
    const b = mk(); b.timers[0]!.f(); assert.deepEqual(b.said, [], 'due but not written: nothing yet');
    b.written[0]!.resolve('One moment.'); await sleep(2); assert.deepEqual(b.said, ['One moment. ']);
    b.timers[0]!.f(); assert.equal(b.said.length, 1, 'never twice');
    // The answer's words came first: not said, and the writer is stopped.
    const c = mk(); c.timers[0]!.f(); assert.equal(c.b.settle(), ''); assert.equal(c.written[0]!.signal.aborted, true); c.written[0]!.resolve('Late.'); await sleep(2); assert.deepEqual(c.said, []);
    // A turn LocAI Voice did not settle (turnSettled false): `open` needs turnSettled !== false: no writer, no timer.
    const d = mk({ turnSettled: false } as Partial<TaiResponderContext>); assert.equal(d.written.length, 0); assert.equal(d.timers.length, 0); assert.equal(d.b.settle(), '');
    const e = mk({ turnSettled: true } as Partial<TaiResponderContext>); assert.equal(e.written.length, 1, 'a settled turn is written');
    const f = mk({ origin: undefined } as Partial<TaiResponderContext>); assert.equal(f.written.length, 0, 'a typed turn gets nothing'); // no origin, not a spoken reply
    // A failed writer says nothing and does not throw.
    const g = (() => { const timers: Array<() => void> = [], said: string[] = []; const br = startLookupBridge({ origin: 'active-speech', onText: (t: string) => said.push(t) } as never, 'q', { write: async () => { throw new Error('model down'); }, setTimer: f2 => { timers.push(f2); return 1; }, clearTimer: () => {} }); return { br, timers, said }; })();
    await sleep(2); g.timers[0]!(); assert.deepEqual(g.said, []);
  });
});

/* ── C6/C7/C8: the deep seat (v6.8.8.7 s2 Gate D rewrote these: Apple on device no longer takes deep turns; Cloud Pro, Qwen or her question do) ── */
function brains(o: { pcc?: boolean | string; pro?: boolean | string; qwen?: boolean | string } = {}) {
  const calls: string[] = [];
  const avail = (v: boolean | string | undefined) => v === undefined || v === true ? { available: true, state: 'ready' as const } : v === false ? { available: false, state: 'unavailable' as const, reason: 'not ready' } : { available: false, state: 'unavailable' as const, reason: v };
  const responder = (name: 'pcc' | 'qwen' | 'pro', key: 'pcc' | 'qwen' | 'pro' = name): TaiResponder => ({ source: 'qwen-local', label: name, streaming: true, model: { requested: name, resolved: name },
    async prepare() { calls.push(`${name}:prepare`); }, async close() { calls.push(`${name}:close`); },
    async availability() { return avail(o[key]); },
    async respond(_t, c) { calls.push(`${name}:respond`); c.onText?.(`${name} says hi`); return `${name} says hi`; } });
  return { calls, pcc: responder('pcc'), qwen: responder('qwen'), cloudPro: responder('pro') };
}
const UNTIL_C = new Date(2027, 0, 11, 15, 30).getTime();   // a fixed made-up clock
await provesAsync({ ...C, id: 'v6886.s3c.c6_availability_reports_what_is_true_and_the_card_can_say_who_answers', sourceRef: 'brains/deepSeat.ts availability, lastDeepNow, subscribeDeepNow' }, async () => {
  const seat = (b: ReturnType<typeof brains>, extra: Record<string, unknown> = {}) => createDeepSeat({ pcc: b.pcc, qwen: b.qwen, cloudPro: b.cloudPro, setting: () => 'pcc', fallback: () => 'cloud-pro-ask', ...extra });
  let notified = 0; const off = subscribeDeepNow(() => { notified++; });
  // The private cloud, when it is ready.
  let a = await seat(brains()).availability!();
  assert.deepEqual([a.available, a.state], [true, 'ready']); assert.equal(lastDeepNow()!.brain, 'pcc'); assert.equal(lastDeepNow()!.reason, null); assert.ok(notified >= 1, 'a reader is told');
  // The cloud not ready: Cloud Pro, with the reason.
  a = await seat(brains({ pcc: 'The private cloud is not reachable.' })).availability!();
  assert.equal(a.available, true); assert.equal(lastDeepNow()!.brain, 'cloud-pro'); assert.equal(lastDeepNow()!.reason, 'The private cloud is not reachable.');
  // At its limit in LocAI's account: Cloud Pro, and the private cloud is not even asked.
  a = await seat(brains({ pcc: false }), { limit: async () => UNTIL_C }).availability!();
  assert.equal(lastDeepNow()!.brain, 'cloud-pro'); assert.match(lastDeepNow()!.reason!, /at its limit until about/);
  // The cloud not allowed (zero egress): neither the private cloud nor Cloud Pro is asked; she asks him.
  a = await seat(brains(), { cloudAllowed: () => false }).availability!();
  assert.equal(a.available, true); assert.equal(lastDeepNow()!.brain, null); assert.match(lastDeepNow()!.reason!, /Nothing may leave this Mac/); assert.match(lastDeepNow()!.reason!, /She will ask you who answers/);
  // "Cloud Pro, then Qwen" with Cloud Pro not set up: Qwen is the fallback.
  a = await seat(brains({ pcc: false, pro: 'Cloud Pro is not set up.' }), { fallback: () => 'cloud-pro-qwen' }).availability!();
  assert.equal(a.available, true); assert.equal(lastDeepNow()!.brain, 'qwen');
  // "Ask me": Cloud Pro is not consulted, and she can still answer every turn by asking (it used to say "no deep brain is ready").
  a = await seat(brains({ pcc: false }), { fallback: () => 'ask' }).availability!();
  assert.equal(a.available, true); assert.equal(lastDeepNow()!.brain, null); assert.match(lastDeepNow()!.reason!, /She will ask you who answers/);
  // Nothing ready with the default choice: she asks him, and the card says so.
  a = await seat(brains({ pcc: false, pro: 'Cloud Pro is not set up.' })).availability!();
  assert.equal(a.available, true); assert.equal(lastDeepNow()!.brain, null); assert.match(lastDeepNow()!.reason!, /She will ask you who answers/);
  // A check that throws is a "not ready", never a throw.
  const boom = brains(); boom.pcc.availability = async () => { throw new Error('fm serve is gone'); };
  a = await seat(boom).availability!(); assert.equal(a.available, true); assert.equal(lastDeepNow()!.brain, 'cloud-pro'); assert.match(lastDeepNow()!.reason!, /fm serve is gone/);
  // Qwen in the seat by setting: his own availability.
  a = await createDeepSeat({ ...brains({ qwen: 'The model is not installed.' }), setting: () => 'qwen' }).availability!();
  assert.equal(a.available, false); assert.equal(a.reason, 'The model is not installed.'); assert.equal(lastDeepNow()!.brain, null);
  a = await createDeepSeat({ ...brains(), setting: () => 'qwen' }).availability!(); assert.equal(a.available, true); assert.equal(lastDeepNow()!.brain, 'qwen');
  off();
});
await provesAsync({ ...C, id: 'v6886.s3c.c7_ask_qwen_does_not_wait_for_the_limit_read_or_the_private_cloud', sourceRef: 'brains/deepSeat.ts respond: early chooseDeep before limit() / ensurePcc' }, async () => {
  const b = brains(); let limitReads = 0;
  const seat = createDeepSeat({ pcc: b.pcc, qwen: b.qwen, cloudPro: b.cloudPro, setting: () => 'pcc', limit: async () => { limitReads++; return null; } });
  const routes: Array<Record<string, any>> = [];
  const out = await seat.respond('Ask Qwen why the sky is blue.', { onRoute: r => routes.push(r as Record<string, any>), onText: () => {} } as never);
  assert.ok(out.endsWith('qwen says hi'));
  assert.equal(limitReads, 0, 'OLD: the account was read first'); assert.ok(!b.calls.includes('pcc:prepare'), 'OLD: the private cloud was started first');
  assert.ok(routes.some(r => r.deepBrain === 'qwen' && r.deepWhy === 'asked-qwen'));
  // The typed decision naming Qwen, and his pick, are the same.
  await seat.respond('Anything.', { routeRequest: 'qwen', onRoute: () => {}, onText: () => {} } as never); assert.equal(limitReads, 0); assert.ok(!b.calls.includes('pcc:prepare'));
  await seat.respond('Anything.', { deepPick: 'qwen', onRoute: () => {}, onText: () => {} } as never); assert.equal(limitReads, 0); assert.ok(!b.calls.includes('pcc:prepare'));
  // A turn that may use the cloud still reads the account and starts it.
  const ok = await seat.respond('Why is my mix muddy?', { onRoute: () => {}, onText: () => {} } as never);
  assert.ok(ok.endsWith('pcc says hi')); assert.equal(limitReads, 1); assert.ok(b.calls.includes('pcc:prepare'));
});
await provesAsync({ ...C, id: 'v6886.s3c.c8_a_limited_private_cloud_does_not_wait_for_the_private_cloud_to_start', sourceRef: 'brains/deepSeat.ts respond: pccReady skips ensurePcc while limited' }, async () => {
  const b = brains(), routes: Array<Record<string, any>> = [];
  const seat = createDeepSeat({ pcc: b.pcc, qwen: b.qwen, cloudPro: b.cloudPro, setting: () => 'pcc', fallback: () => 'cloud-pro-ask', limit: async () => UNTIL_C });
  const out = await seat.respond('Why is my mix muddy?', { onRoute: r => routes.push(r as Record<string, any>), onText: () => {} } as never);
  assert.ok(out.endsWith('pro says hi'), 'Cloud Pro answers while the private cloud is limited');
  assert.ok(!b.calls.includes('pcc:prepare') && !b.calls.includes('pcc:respond'), 'the private cloud was not started');
  assert.ok(routes.some(r => r.deepBrain === 'cloud-pro' && r.deepWhy === 'limited'), 'the route says why');
  const b2 = brains(); const seat2 = createDeepSeat({ pcc: b2.pcc, qwen: b2.qwen, cloudPro: b2.cloudPro, setting: () => 'pcc', limit: async () => null });
  await seat2.respond('Why is my mix muddy?', { onRoute: () => {}, onText: () => {} } as never); assert.ok(b2.calls.includes('pcc:prepare'), 'not limited: the cloud is started as before');
});

/* ── C9: a web read is never given the Hands projection ── */
await provesAsync({ ...C, id: 'v6886.s3c.c9_a_web_read_is_never_marked_hands_and_other_turns_still_are', sourceRef: 'hands/taskContext.ts withHandsTaskContext (web-passage hostData)' }, async () => {
  const NOW = Date.UTC(2027, 0, 11, 12, 0, 0);
  let saved: string | undefined;
  const p = new HandsPilot({ read: async () => saved, write: async v => { saved = v; }, now: () => NOW, execute: async () => ({ id: 'FAKE', terms: {} }) as never, observeOutcome: async () => null });
  try {
    await p.open(); await p.startSimulation('standard', true); await p.inspect('payment', DUMMY_PARKING);
    const question = 'What are 3 items I should pack first for the trip?';
    const web = { turnIndex: 1, onRoute: () => {}, hostData: { text: '[W1] a page about packing', items: [{ id: 'W1 https://example.test/a', kind: 'web-passage', revision: 'r', span: { unit: 'chars', start: 0, end: 20 }, chars: 20, extent: 'partial' }] } } as unknown as TaiResponderContext;
    assert.equal(await withHandsTaskContext(question, web, 'qwen'), web, 'with web passages: the very same context, nothing added');
    assert.equal(await withHandsTaskContext(question, web, 'apple'), web);
    const routes: Array<Record<string, any>> = [];
    const plain = await withHandsTaskContext(question, { turnIndex: 1, onRoute: r => routes.push(r as Record<string, any>) } as TaiResponderContext, 'qwen');
    assert.notEqual(plain.hostData, undefined, 'the same question without web passages still gets the projection');
    assert.ok(plain.hostData!.items.some(i => i.kind === 'hands-task'));
    plain.onRoute?.({ answeredBy: 'qwen', reason: 'fixture' } as never); assert.ok(routes[0]!.restrictedSources.includes('hands'), 'and the reply is marked Hands');
    const mixed = await withHandsTaskContext(question, { ...web, hostData: { text: 'x', items: [{ id: 'n', kind: 'note', revision: '1', chars: 1, extent: 'whole' }, ...web.hostData!.items] } } as never, 'qwen');
    assert.equal(mixed.hostData!.items.some(i => i.kind === 'hands-task'), false, 'one web passage among the items is enough');
  } finally { p.dispose(); }
});

/* ── C4: webAnswerBefore passes over the reply in progress and a hold ── */
await provesAsync({ ...C, id: 'v6886.s3c.c4_web_answer_before_skips_the_reply_in_progress_and_a_hold', sourceRef: 'browser/webLookup.ts webAnswerBefore' }, async () => {
  const fixtures = await startFixtureServer();
  const L = await ttsLauncher('all-downloaded', { LOCAI_BROWSER_FIXTURES: '1', LOCAI_WEB_FIXTURE_ENGINES: fixtures.engineBase });
  // v6.8.8.7 s3 F6: his words as heard are never searched; the stand-in model writes the search (his words, the question mark off).
  const writes = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const body = init?.body && /\/tai\/native\/invoke$/.test(String(input)) ? JSON.parse(String(init.body)) : null;
    if (body?.op === 'decide' && body.args?.schema?.name === 'TaiSearchQuery') { const said = /ty's message now:\s*([\s\S]*)$/i.exec(String(body.args.prompt))?.[1]?.trim() ?? ''; return new Response(`${JSON.stringify({ t: 'result', result: { values: { search: true, query: said.replace(/[?!.\s]+$/, '') }, ms: 5 } })}\n`); }
    return L.fetcher(input, init);
  }) as typeof fetch;
  setNativeTransportForTests(writes); forgetWebDocsForTests();
  let lastCtx: TaiResponderContext | null = null;
  const brain = { source: 'qwen-local', label: 'q', respond: async (_t: string, c: TaiResponderContext) => { lastCtx = c; return c.hostData ? 'From the pages [W1].' : 'model'; } } as unknown as TaiResponder;
  const web = withWebLookup(brain);
  const T = (o: Record<string, unknown>) => ({ ...o }) as unknown as TaiTurnV1;
  const webReply = T({ id: 'a1', role: 'assistant', generatedText: 'From the pages.', route: { answeredBy: 'qwen', intent: 'web' } });
  const inProgress = T({ id: 'a2', role: 'assistant', generatedText: '' });
  const user = (id: string) => T({ id, role: 'user', text: 'a question' });
  try {
    await nativeConsentArm('browser-read', { standing: true });
    assert.equal(webAnswerBefore({ history: [user('u1'), webReply, user('u2'), inProgress], sessionId: 'c4' }), false, 'no pages held yet');
    await web.respond('lumen bridge', { turnIndex: 1, sessionId: 'c4', history: [], onText: () => {}, onRoute: () => {} } as never);
    await (lastCtx as TaiResponderContext | null)!.freshLookup!({ needsFreshInformation: true } as never);   // 6B C1: the decision's fresh field starts the lookup
    assert.equal(webAnswerBefore({ history: [user('u1'), webReply, user('u2'), inProgress], sessionId: 'c4' }), true, 'pages held; the reply in progress (no text, no route) is passed over');
    assert.equal(webAnswerBefore({ history: [webReply], sessionId: 'c4' }), true, 'as before');
    const hold = T({ id: 'a3', role: 'assistant', generatedText: '', route: { answeredBy: 'none', request: 'hold' } });
    assert.equal(webAnswerBefore({ history: [user('u1'), webReply, user('u2'), hold, user('u3'), inProgress], sessionId: 'c4' }), true, 'a hold ("go on") is not a reply to a question: passed over');
    const chat = T({ id: 'a4', role: 'assistant', generatedText: 'Hello.', route: { answeredBy: 'qwen', intent: 'chat' } });
    assert.equal(webAnswerBefore({ history: [user('u1'), webReply, user('u2'), chat, user('u3'), inProgress], sessionId: 'c4' }), false, 'her last real reply was not a web answer');
    assert.equal(webAnswerBefore({ history: [user('u1'), inProgress], sessionId: 'c4' }), false, 'nothing but the reply in progress');
  } finally { setNativeTransportForTests(null); forgetWebDocsForTests(); await L.close(); await fixtures.close(); }
});

/* ── C2/C3: the Apple speech adapter against a scripted LocAI Voice ── */
let push: (e: HelperEvent) => void = () => {};
const commands: Array<Record<string, unknown>> = [];
const playing = new Set<string>();
let speakMode: 'normal' | 'held' | 'silent' = 'normal';
const bridge: SpeechBridge = {
  get: async () => ({ ok: true, status: 200, body: { running: true, ready: true } }),
  post: async (path, body) => {
    const b = (body ?? {}) as Record<string, unknown>;
    if (path === '/tai/speech/command') {
      commands.push({ ...b });
      if (b.cmd === 'hello') realSetTimeout(() => push({ type: 'ready', transcriberAvailable: true, fixture: true, turnBoundary: 1 }), 1);
      if (b.cmd === 'start') realSetTimeout(() => push({ type: 'micStarted' }), 1);
      if (b.cmd === 'speak' || b.cmd === 'ackSpeak') {
        const id = String(b.utteranceId), isAck = id.endsWith('-ack');
        if (!isAck && speakMode === 'held') realSetTimeout(() => { push({ type: 'ttsHeld', utteranceId: id, reason: 'voice-not-ready' }); push({ type: 'ttsEnded', utteranceId: id, completed: true, heardText: '', heardMs: 0 }); }, 1);
        else if (!isAck && speakMode === 'silent') realSetTimeout(() => push({ type: 'ttsEnded', utteranceId: id, completed: true, heardText: '', heardMs: 0 }), 1);
        else { playing.add(id); realSetTimeout(() => push({ type: 'ttsStarted', utteranceId: id }), 1);
          realSetTimeout(() => { if (playing.delete(id)) push({ type: 'ttsEnded', utteranceId: id, completed: true, heardText: String(b.text), heardMs: 5 }); }, isAck ? 120 : 60); }
      }
      if (b.cmd === 'interrupt') for (const id of [...playing]) { playing.delete(id); push({ type: 'ttsEnded', utteranceId: id, completed: false, heardText: '', heardMs: 0 }); }
    }
    return { ok: true, status: 200, body: { ok: true, running: true } };
  },
  events: async (onEvent, signal) => { push = onEvent; await new Promise<void>(r => signal.addEventListener('abort', () => r(), { once: true })); },
};
const REPLY = 'Sure, I can look into that for you and tell you what I find.';
let behave: (text: string, ctx: TaiResponderContext) => Promise<string> | string = (_t, ctx) => { ctx.onText?.(REPLY); return REPLY; };
let askedN = 0;
const responder: TaiResponder = { source: 'fixture', label: 'scripted', streaming: true, async respond(text, ctx) { askedN++; return behave(text, ctx); } };
const events: TaiSessionEvent[] = [];
const timing = (closedOn: 'final' | 'provisional') => ({ closedOn, partialTurnDelayMs: 2200, finalTurnDelayMs: 1400, appliedRevision: 1, pending: false });
async function session() {
  commands.length = 0; events.length = 0; playing.clear(); askedN = 0; speakMode = 'normal'; resetVoiceReadinessForTests();
  const c = new TaiSessionController({ adapters: { 'apple-local': () => createAppleSpeechAdapter({ bridge, responder, now: () => Date.now(), speechTimeoutMs: 3000 }) }, observe: e => events.push(e) } as never);
  await c.start('apple-local'); await sleep(10);
  return c;
}
const finalEv = (id: string, text: string, provisional = false): HelperEvent => ({ type: 'final', turnId: id, text, provisional, timing: timing(provisional ? 'provisional' : 'final') });
const speakCmds = () => commands.filter(x => x.cmd === 'speak' || x.cmd === 'ackSpeak');
const acks = () => speakCmds().filter(x => String(x.utteranceId).endsWith('-ack'));
const bodySpeaks = () => speakCmds().filter(x => !String(x.utteranceId).endsWith('-ack'));
const lastReply = (c: TaiSessionController) => c.getSnapshot().turns.filter(t => t.role === 'assistant').at(-1) as unknown as { delivery: string; textOnlyReason?: string; generatedText: string; route?: TaiTurnRoute };
const textOnly = () => events.filter(e => e.type === 'response.text-only') as unknown as Array<{ reason: string }>;
const withdrawn = () => voiceDiagnostics(0).filter(d => typeof d.reason === 'string' && d.reason.startsWith('ack-withdrawn:')).map(d => d.reason);
const SENTENCE = 'could you look over the garden plan and tell me if it still makes sense';
const slow = (ms: number): typeof behave => async (_t, ctx) => { await sleep(ms); ctx.onText?.(REPLY); return REPLY; };

await provesAsync({ ...C, id: 'v6886.s3c.c2_an_acknowledgment_not_yet_sounded_is_withdrawn_when_he_speaks_again', sourceRef: 'appleSpeechAdapter.ts quietAck on speechStarted' }, async () => {
  // Control: nothing interrupts, the acknowledgment is said at its deadline, before the slow answer.
  let c = await session(); behave = slow(1800);
  push(finalEv('apple-u1', SENTENCE)); await until(() => lastReply(c)?.delivery === 'heard', 'answered', 6000);
  assert.equal(acks().length, 1, 'control: the acknowledgment is spoken'); assert.deepEqual(withdrawn(), []); await c.stop();
  // He speaks again after the close and before the deadline: the line is withdrawn.
  c = await session(); behave = slow(1800);
  push(finalEv('apple-u1', SENTENCE)); await until(() => askedN === 1, 'asked');
  push({ type: 'speechStarted' });
  await until(() => lastReply(c)?.delivery === 'heard' || lastReply(c)?.delivery === 'cancelled', 'ended', 6000);
  assert.equal(acks().length, 0, 'OLD: the acknowledgment sounded over his words'); assert.deepEqual(withdrawn(), ['ack-withdrawn:speech']);
  await c.stop();
});
await provesAsync({ ...C, id: 'v6886.s3c.c2_an_acknowledgment_is_withdrawn_when_the_replys_own_turn_reopens_and_not_another', sourceRef: 'appleSpeechAdapter.ts quietAck on turnReopened of the reply turn' }, async () => {
  let c = await session(); behave = slow(1800);
  push(finalEv('apple-u1', SENTENCE)); await until(() => askedN === 1, 'asked');
  push({ type: 'turnReopened', turnId: 'apple-u9' }); await sleep(20); assert.deepEqual(withdrawn(), [], 'another turn reopening leaves her line alone');
  push({ type: 'turnReopened', turnId: 'apple-u1' });
  assert.deepEqual(withdrawn(), ['ack-withdrawn:reopened']);
  await until(() => !!lastReply(c) && ['heard', 'cancelled'].includes(lastReply(c)!.delivery), 'ended', 6000);
  assert.equal(acks().length, 0, 'no acknowledgment for a reply whose turn reopened'); await c.stop();
  // A reply that has already sounded is not touched (nothing to withdraw).
  c = await session(); behave = async (_t, ctx) => { ctx.onText?.(REPLY); await sleep(400); return REPLY; };
  push(finalEv('apple-u1', SENTENCE)); await until(() => bodySpeaks().length >= 1, 'spoken');
  push({ type: 'speechStarted' }); assert.deepEqual(withdrawn(), [], 'once her reply sounded there is no pending line to withdraw'); await c.stop();
});
await provesAsync({ ...C, id: 'v6886.s3c.c3_a_reply_that_is_only_an_address_is_shown_not_spoken_and_says_why', sourceRef: 'appleSpeechAdapter.ts only-an-address (replaces "The link is on screen.")' }, async () => {
  const c = await session(); const URL_ONLY = 'https://example.test/guides/garden-plan/2027';
  behave = async (_t, ctx) => { ctx.onRoute?.({ answeredBy: 'qwen', tier: 'rules', reason: 'fixture' } as TaiTurnRoute); ctx.onText?.(URL_ONLY); return URL_ONLY; };
  push(finalEv('apple-u1', SENTENCE)); await until(() => lastReply(c)?.delivery === 'text-only', 'ended text-only', 6000);
  assert.deepEqual(bodySpeaks(), [], 'nothing was sent to be spoken'); assert.ok(!commands.some(x => /link is on screen/i.test(String(x.text ?? ''))), 'the old pointer line is gone');
  const r = lastReply(c);
  assert.equal(r.textOnlyReason, 'only-an-address'); assert.equal(r.route?.silent, 'only-an-address'); assert.equal(r.generatedText.trim(), URL_ONLY, 'the address is shown');
  assert.deepEqual(textOnly().map(e => e.reason), ['only-an-address']);
  assert.ok(voiceDiagnostics(0).some(d => d.kind === 'reply-ended' && d.reason === 'text-only:only-an-address'));
  await c.stop();
});
await provesAsync({ ...C, id: 'v6886.s3c.c3_an_empty_reply_a_held_reply_and_a_silent_reply_each_record_their_cause', sourceRef: 'appleSpeechAdapter.ts silentCause (j.held, empty-reply, no-audio)' }, async () => {
  const cases: Array<[string, typeof behave, typeof speakMode, string]> = [
    ['empty', async (_t, ctx) => { ctx.onRoute?.({ answeredBy: 'qwen', tier: 'rules', reason: 'fixture' } as TaiTurnRoute); return ''; }, 'normal', 'empty-reply'],
    ['held by the voice layer', async (_t, ctx) => { ctx.onRoute?.({ answeredBy: 'qwen', tier: 'rules', reason: 'fixture' } as TaiTurnRoute); ctx.onText?.(REPLY); return REPLY; }, 'held', 'voice-not-ready'],
    ['no audio came', async (_t, ctx) => { ctx.onRoute?.({ answeredBy: 'qwen', tier: 'rules', reason: 'fixture' } as TaiTurnRoute); ctx.onText?.(REPLY); return REPLY; }, 'silent', 'no-audio'],
  ];
  for (const [label, fn, mode, want] of cases) {
    const c = await session(); behave = fn; speakMode = mode;
    push(finalEv('apple-u1', SENTENCE)); await until(() => lastReply(c)?.delivery === 'text-only', `${label}: ended text-only`, 6000);
    assert.equal(lastReply(c).textOnlyReason, want, label); assert.equal(lastReply(c).route?.silent, want, `${label}: on the route`); assert.deepEqual(textOnly().map(e => e.reason), [want], label);
    await c.stop();
  }
});

finishEvidenceSuite('v6.8.8.6 session 3 Gate C — conversation and voice: resume, silent endings, the lookup line, the deep seat, a web read is not Hands');
