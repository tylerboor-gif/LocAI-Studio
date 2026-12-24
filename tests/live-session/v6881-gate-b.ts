// v6.8.8.1 Gate B (TypeScript): the cloud lanes' conversation lines (B2), a promised action nothing backs (B5), a late
// about-Ty decision (B6), and Qwen's model-facts run (B7). Real modules; the models, the web and the launcher are
// stand-ins. $0, no network.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { buildCloudPrompt } from '../../src/utils/tai/brains/cloudPrompt';
import { withActionTruth, NOTHING_DONE } from '../../src/utils/tai/capabilities/actionTruth';
import { promisesAction } from '../../src/utils/tai/capabilities/actionState';
import { dispatchCapability, dispatchLog, resetDispatcherForTests, registerCapabilityExecutor } from '../../src/utils/tai/capabilities/dispatch';
import { createHybridBrain } from '../../src/utils/tai/brains/hybridBrain';
import { createTypedRouter, type Decide } from '../../src/utils/tai/router/router';
import { modelNamedIn as detectedModelIn } from '../../src/utils/modelNames';
import { withWebLookup } from '../../src/utils/tai/browser/webLookup';
import { recordRawCatalog, pendingDiscoveries, __resetDiscoveriesForTests } from '../../src/utils/modelDiscovery';
import { setNativeTransportForTests, nativeConsentArm } from '../../src/utils/tai/nativeClient';
import { ttsLauncher } from '../support/v6861-tts-launcher';
import { startFixtureServer } from '../../scripts/tai-native/browser-fixtures.mjs';
import type { TaiResponder, TaiResponderContext } from '../../src/utils/tai/responder';
import type { TaiTurnV1, TaiTurnRoute } from '../../src/utils/tai/sessionProtocol';
import { proves, provesAsync, finishEvidenceSuite } from '../support/evidence';

const C = { claim: 'v6881.gate_b' as never, evidence: 'production-behavior' as const };

/* ── B2: the cloud lanes' conversation lines ── */
const at = 1_700_000_000_000;
const user = (id: string, text: string): TaiTurnV1 => ({ id, role: 'user', source: 'typed', recognizedOn: 'none', text, status: 'final', startedAt: at, updatedAt: at, revisions: 0 });
const assistant = (id: string, text: string): TaiTurnV1 => ({ id, role: 'assistant', responseId: id, source: 'qwen-apple', generatedText: text, heardText: text, heardMs: 0, delivery: 'heard', startedAt: at, updatedAt: at } as TaiTurnV1);
proves({ ...C, id: 'v6881.b2.cloud_conversation_lines_say_who_said_what', sourceRef: 'brains/cloudPrompt.ts buildCloudPrompt (line)' }, () => {
  const p = buildCloudPrompt({ lane: 'apple-cloud', persona: 'PERSONA', turn: 'NOW-TURN', history: [user('u1', 'Is the kick too loud?'), assistant('a1', 'Pull it down two dB.')], memory: null });
  const lines = p.text.split('\n');
  assert.ok(lines.includes('Ty said: Is the kick too loud?'), 'his line');
  assert.ok(lines.includes('You replied: Pull it down two dB.'), 'her line');
  assert.ok(!lines.some(l => /^(?:Ty|TIA):/.test(l)), 'no script-style speaker line to carry on');
});

/* ── B5 (redone, Ty 11-24): a promised action nothing started is recorded; her words are never rewritten ── */
const stub = (reply: string, stream: boolean) => ({ source: 'qwen-local', label: 'q',
  respond: async (_t: string, c: TaiResponderContext) => { if (stream && c.onText) for (const piece of reply.match(/.{1,7}/g) ?? []) c.onText(piece); return reply; } }) as unknown as TaiResponder;
const run = async (r: TaiResponder, text: string, extra: Partial<TaiResponderContext> = {}) => {
  const shown: string[] = [], routes: Array<{ reason?: string; answeredBy?: string; promiseNotStarted?: string }> = [];
  const out = await withActionTruth(r).respond(text, { turnIndex: 1, sessionId: 's', currentTurnId: 'turn-b5', onText: (t: string) => shown.push(t), onRoute: (x: never) => routes.push(x), ...extra } as TaiResponderContext);
  return { out, shown: shown.join(''), routes };
};
const PROMISE = 'Sure thing—I\'ll be right back!';
const RECORD = "Promised 'be right back'; nothing started on this turn.";
// v6.8.8.6 session 5B R4: the query writer decides whether and what to search; the stand-in model answers it here.
const writerSearchesHisWords = (inner: typeof fetch): typeof fetch => (async (input: RequestInfo | URL, init?: RequestInit) => {
  const body = init?.body && /\/tai\/native\/invoke$/.test(String(input)) ? JSON.parse(String(init.body)) : null;
  if (body?.op === 'decide' && body.args?.schema?.name === 'TaiSearchQuery') {
    const said = /ty's message now:\s*([\s\S]*)$/i.exec(String(body.args.prompt))?.[1]?.trim() ?? '';
    return new Response(`${JSON.stringify({ t: 'result', result: { values: { search: true, query: said.replace(/[?!.\s]+$/, '') }, ms: 5 } })}\n`);
  }
  return inner(input, init);
}) as typeof fetch;

await provesAsync({ ...C, id: 'v6881.b5.a_promise_with_nothing_started_is_unchanged_and_recorded', sourceRef: 'capabilities/actionTruth.ts withActionTruth guard (promisesAction, startedOnTurn)' }, async () => {
  resetDispatcherForTests();
  for (const stream of [false, true]) {
    const r = await run(stub(PROMISE, stream), 'Give me a second.');
    assert.equal(r.out, PROMISE, `returned text unchanged (streaming=${stream})`);
    if (stream) assert.equal(r.shown, PROMISE, 'shown text unchanged');
    const rec = r.routes.filter(x => x.promiseNotStarted);
    assert.equal(rec.length, 1, `one record (streaming=${stream})`);
    assert.equal(rec[0].promiseNotStarted, RECORD);
    assert.equal(rec[0].answeredBy, undefined, 'the record does not relabel who answered');
    assert.ok(!r.routes.some(x => /replaced/i.test(x.reason ?? '')), 'nothing says it was replaced');
  }
});
await provesAsync({ ...C, id: 'v6881.b5.a_promise_on_a_turn_where_a_capability_ran_is_not_recorded', sourceRef: 'actionTruth.ts startedOnTurn ← dispatch.ts dispatchLog' }, async () => {
  resetDispatcherForTests();
  const d = await dispatchCapability({ id: 'mic.choose', requestedBy: 'owner-intent', turnId: 'turn-b5', exec: async () => ({ value: 'ok' }) });
  assert.equal(d.status, 'ran'); assert.ok(dispatchLog().some(e => e.turnId === 'turn-b5' && e.status === 'ran'));
  for (const stream of [false, true]) {
    const r = await run(stub(PROMISE, stream), 'Give me a second.');
    assert.equal(r.out, PROMISE, `kept as is (streaming=${stream})`);
    if (stream) assert.equal(r.shown, PROMISE);
    assert.ok(!r.routes.some(x => x.promiseNotStarted), 'no record when something started');
  }
  const other = await run(stub(PROMISE, false), 'Give me a second.', { currentTurnId: 'another-turn' });
  assert.equal(other.out, PROMISE, 'another turn: still unchanged');
  assert.ok(other.routes.some(x => x.promiseNotStarted === RECORD), 'a run on another turn does not back this one: recorded');
  resetDispatcherForTests();
});
await provesAsync({ ...C, id: 'v6881.b5.a_reply_with_no_promise_writes_no_record', sourceRef: 'actionTruth.ts withActionTruth guard' }, async () => {
  resetDispatcherForTests();
  const r = await run(stub('Take your time.', true), 'Give me a second.');
  assert.equal(r.out, 'Take your time.'); assert.equal(r.routes.length, 0);
});
proves({ ...C, id: 'v6881.b5.promisesAction_ordinary_phrases_and_real_promises', sourceRef: 'capabilities/actionState.ts promisesAction' }, () => {
  for (const s of ['Let me put it this way.', "I'll go with the Ludwig.", 'Let me know if that helps.', "I'll save you the trouble."]) assert.equal(promisesAction(s), null, s);
  assert.equal(promisesAction("I'll be right back!"), 'be right back');
  assert.equal(promisesAction('Let me go and check your calendar.'), 'check');
  assert.equal(promisesAction("I'm going to send that now."), 'send');
});
await provesAsync({ ...C, id: 'v6881.b5.an_existing_claim_is_still_replaced_as_before', sourceRef: 'actionTruth.ts withActionTruth guard (claimsAction)' }, async () => {
  resetDispatcherForTests();
  const r = await run(stub("I've added it to your calendar.", false), 'Put lunch on my calendar.');
  assert.equal(r.out, NOTHING_DONE);
  assert.ok(r.routes.some(x => /Action claim replaced/.test(x.reason ?? '')));
});

/* ── B6: a decision that missed the hold, and then said the turn is about Ty ── */
type Values = { intent: string; fast_lane_ok: boolean; needs_fresh_information: boolean; reasoning_depth: string; needs_frontier: boolean; about_ty?: boolean };
const BASE: Values = { intent: 'memory', fast_lane_ok: false, needs_fresh_information: false, reasoning_depth: 'light', needs_frontier: false };
const wait = (ms: number) => new Promise<void>(r => setTimeout(r, ms));
function rig(o: { values: Values; apple: (n: number) => string; decideMs: number; holdMs: number; appleMs: number }) {
  const decide: Decide = async () => { await wait(o.decideMs); return { values: { ...o.values }, ms: o.decideMs } as never; };
  const asked = { apple: [] as Array<{ ctx: TaiResponderContext }>, qwen: [] as Array<{ ctx: TaiResponderContext }> };
  let lastRef: { sessionId: string; key: string } | null = null;
  const apple = { prepare: async () => {}, prewarm: async () => {}, close: async () => {}, offeredToolNames: () => [] as string[], summarize: async () => ({ summary: '', ms: 0 }),
    lastReplyRef: () => lastRef, discardReply: () => {},
    respond: async (_t: string, c: TaiResponderContext) => { asked.apple.push({ ctx: c }); const n = asked.apple.length; await wait(o.appleMs); const a = o.apple(n); c.onText?.(a); lastRef = { sessionId: 's', key: a }; return a; } };
  const qwen = { source: 'qwen-local', label: 'q', streaming: true, model: { requested: 'q', resolved: 'q' }, prepare: async () => {},
    respond: async (_t: string, c: TaiResponderContext) => { asked.qwen.push({ ctx: c }); const a = 'Qwen answered it.'; c.onText?.(a); return a; } };
  const brain = createHybridBrain({ qwen: qwen as never, apple: apple as never, route: createTypedRouter({ decide, rules: async () => ({ rules: [] }) as never, record: () => {} }),
    hub: null, localBrain: (() => ({ preference: 'automatic', windowBasis: 'runtime-reported' })) as never, qwenHeadStart: () => false, assists: false, decisionHoldMs: o.holdMs, lateDecisionCapMs: o.holdMs });   // v6.8.8.2 C1: no second wait here; v6882-gate-c covers it
  const ask = async (text: string) => { const routes: Array<Record<string, any>> = [];
    const out = await brain.respond(text, { turnIndex: 1, history: [], currentTurnId: 'u1', sessionId: 's', onRoute: (r: never) => routes.push(r), onText: () => {} } as never);
    await wait(o.decideMs + 20);   // let the decision settle before the next rig
    return { out, routes, route: Object.assign({}, ...routes) as Record<string, any> }; };
  return { ask, asked, ready: () => brain.prepare!(new AbortController().signal) };
}
const DESK = 'What am I building above my desk?';
const T = { decideMs: 50, holdMs: 10, appleMs: 150 };
await provesAsync({ ...C, id: 'v6881.b6.a_late_about_ty_decision_asks_apple_again_with_the_line', sourceRef: 'hybridBrain.respond lateDecision (v6.8.8.1 B6)' }, async () => {
  for (const [kind, first] of [['hand-up sentinel', 'PASS_TO_QWEN']] as const) {
    const SECOND = "I don't know what you're building yet. Tell me?";
    const r = rig({ ...T, values: { ...BASE, about_ty: true }, apple: n => n === 1 ? first : SECOND }); await r.ready();
    const a = await r.ask(DESK);
    assert.equal(r.asked.apple.length, 2, `Apple asked again (${kind})`);
    assert.equal(r.asked.apple[1]!.ctx.aboutTy, true, 'with the about-Ty line');
    assert.equal(r.asked.apple[0]!.ctx.aboutTy, undefined, 'the first, speculative ask had none');
    assert.equal(a.out, SECOND); assert.equal(a.route.answeredBy, 'apple'); assert.equal(r.asked.qwen.length, 0);
    assert.ok(a.routes.some(x => /came late and said the question is about Ty/.test(String(x.reason ?? ''))), 'the route says the decision came late and was about Ty');
  }
});
await provesAsync({ ...C, id: 'v6881.b6.a_late_decision_not_about_ty_escalates_as_before', sourceRef: 'hybridBrain.respond lateDecision: aboutTy false → the non-answer path' }, async () => {
  const r = rig({ ...T, values: { ...BASE, about_ty: false }, apple: () => 'PASS_TO_QWEN' }); await r.ready();
  const a = await r.ask(DESK);
  assert.equal(a.out, 'Qwen answered it.'); assert.equal(r.asked.qwen.length, 1); assert.equal(r.asked.apple.length, 1, 'Apple was not asked again');
  assert.ok(!a.routes.some(x => /came late and said the question is about Ty/.test(String(x.reason ?? ''))));
  // The same when the decision says about Ty but also needs fresh information.
  const f = rig({ ...T, values: { ...BASE, about_ty: true, needs_fresh_information: true }, apple: () => 'PASS_TO_QWEN' }); await f.ready();
  const fa = await f.ask(DESK);
  assert.equal(f.asked.apple.length, 1); assert.ok(!fa.routes.some(x => /came late and said the question is about Ty/.test(String(x.reason ?? ''))));
});
await provesAsync({ ...C, id: 'v6881.b6.a_proper_first_answer_stands_and_apple_is_not_asked_again', sourceRef: 'hybridBrain.respond lateDecision: only after a caught reply' }, async () => {
  const r = rig({ ...T, values: { ...BASE, about_ty: true }, apple: () => 'Apple answered it.' }); await r.ready();
  const a = await r.ask(DESK);
  assert.equal(a.out, 'Apple answered it.'); assert.equal(r.asked.apple.length, 1); assert.equal(a.route.answeredBy, 'apple'); assert.equal(r.asked.qwen.length, 0);
  assert.ok(!a.routes.some(x => /came late and said the question is about Ty/.test(String(x.reason ?? ''))));
});

/* ── B7: Qwen's turn that names a detected model starts the facts run ── */
const ASTRA = { provider: 'openai', model: 'gpt-9.9-astra-fixture', firstSeenAt: 1, facts: { displayName: 'GPT-9.9 Astra Fixture', observedAvailability: 'listed' as const, fetchedAt: 1 } };
const SOL = { provider: 'openai', model: 'gpt-9.9-sol-fixture', firstSeenAt: 1 };
const SHORT = { provider: 'openai', model: 'a-b', firstSeenAt: 1, facts: { displayName: 'ab', observedAvailability: 'listed' as const, fetchedAt: 1 } };
proves({ ...C, id: 'v6881.b7.detectedModelIn_names_exactly_one_detected_model', sourceRef: 'modelNames.ts modelNamedIn' }, () => {
  const list = [ASTRA, SOL] as never[];
  assert.equal(detectedModelIn("Can you look up GPT-9.9 Astra Fixture's facts?", list)?.model, 'gpt-9.9-astra-fixture', 'by display name');
  assert.equal(detectedModelIn('look up gpt-9.9-sol-fixture please', list)?.model, 'gpt-9.9-sol-fixture', 'by id');
  assert.equal(detectedModelIn('compare gpt-9.9-sol-fixture with GPT-9.9 Astra Fixture', list), null, 'two named');
  assert.equal(detectedModelIn('what is the weather', list), null, 'none named');
  assert.equal(detectedModelIn('is ab or a-b any good', [SHORT] as never[]), null, 'a name under 4 characters once squashed is never matched');
});
await provesAsync({ ...C, id: 'v6881.b7.a_named_detected_model_starts_the_facts_run_not_a_web_search', sourceRef: 'browser/webLookup.ts withWebLookup freshLookup → dispatchCapability(prepare.model-packet)' }, async () => {
  const fixtures = await startFixtureServer();
  const L = await ttsLauncher('all-downloaded', { LOCAI_BROWSER_FIXTURES: '1', LOCAI_WEB_FIXTURE_ENGINES: fixtures.engineBase });
  setNativeTransportForTests(writerSearchesHisWords(L.fetcher)); // v6.8.8.6 session 5B R4: the query writer decides whether and what to search; the stand-in model answers it here.
  resetDispatcherForTests(); __resetDiscoveriesForTests();
  recordRawCatalog('openai', [{ id: 'gpt-9.9-astra-fixture', displayName: 'GPT-9.9 Astra Fixture' }]);
  assert.ok(pendingDiscoveries().some(d => d.model === 'gpt-9.9-astra-fixture'), 'the Hub detected it');
  const packetCalls: Array<Record<string, unknown>> = [];
  registerCapabilityExecutor('prepare.model-packet', async (args) => { packetCalls.push({ ...args }); return { value: 'I started looking up GPT-9.9 Astra Fixture\'s facts.' }; });
  const inner = { source: 'qwen-local', label: 'q', respond: async (_t: string, c: TaiResponderContext) => {
    const reports: string[] = [];
    const r = await c.freshLookup?.({ needsFreshInformation: true } as never, (s: string) => { reports.push(s); });
    return `${r ?? 'NO-LOOKUP'}|${reports.join(',')}`; } } as unknown as TaiResponder;
  const ask = async (text: string) => { const routes: Array<{ reason?: string }> = [], shown: string[] = [];
    const out = await withWebLookup(inner).respond(text, { turnIndex: 1, sessionId: 's-b7', currentTurnId: 'b7', onText: (t: string) => shown.push(t), onRoute: (r: TaiTurnRoute) => routes.push(r) } as TaiResponderContext); return { out, routes, shown: shown.join('') }; };
  try {
    await nativeConsentArm('browser-read', { standing: true });
    const named = await ask("What are the facts on GPT-9.9 Astra Fixture?");
    assert.deepEqual(packetCalls, [{ model: 'gpt-9.9-astra-fixture' }], 'the facts run was dispatched with that model');
    assert.equal(named.out, "I started looking up GPT-9.9 Astra Fixture's facts.|answered", 'its line is the reply and the report is answered');
    assert.equal(named.shown, "I started looking up GPT-9.9 Astra Fixture's facts.");
    assert.ok(named.routes.some(x => /GPT-9.9 Astra Fixture|gpt-9.9-astra-fixture/.test(x.reason ?? '') && /facts run/.test(x.reason ?? '')));
    assert.equal(fixtures.hits.length, 0, 'no web search was made');
    // Ty's own words (an explicit "look up …") start it too; 6B C1: the lead-word branch is gone, so the decision's fresh field takes it through freshLookup like the first.
    const explicit = await ask("Can you look up GPT-9.9 Astra Fixture's facts?");
    assert.deepEqual(packetCalls, [{ model: 'gpt-9.9-astra-fixture' }, { model: 'gpt-9.9-astra-fixture' }], 'an explicit lookup naming it starts the same run');
    assert.equal(explicit.out, "I started looking up GPT-9.9 Astra Fixture's facts.|answered", 'its line is the reply; the inner model was not asked');
    assert.equal(fixtures.hits.length, 0, 'still no web search');
    // No detected model named: the ordinary fresh lookup runs as before.
    const plain = await ask('What happened with the lumen bridge this week?');
    assert.equal(packetCalls.length, 2, 'no further facts run');
    assert.ok(fixtures.hits.includes('/engine-duckduckgo.html'), 'the web search ran');
    assert.ok(plain.routes.some(x => /Looked up on the web|web lookup/.test(x.reason ?? '')) || plain.out.length > 0);
  } finally { setNativeTransportForTests(null); resetDispatcherForTests(); __resetDiscoveriesForTests(); await L.close(); await fixtures.close(); }
});

finishEvidenceSuite('v6.8.8.1 Gate B (TypeScript) — cloud lines, promised actions, a late about-Ty decision, Qwen\'s model-facts run · stand-in models, launcher and web');
