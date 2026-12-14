// v6.8.8.2 Gate F (Ty's 11-26 pass): F1 web lookups and offers (router v7 continues_topic, the pages reused only when the
// decision says so, his yes to her offer is read by the query writer (5B R4: no offer state), her own line
// never said twice), F2 her closing words heard back, F3 looks (a device named by sound, the camera kept for the
// conversation, an empty frame taken again), F4 the deep brain named as what sat in it. Each case is built from the shape of
// the turn that failed (record fields, timings, device lists), never from Ty's words. Real modules; models, the web, the
// launcher and LocAI Senses are stand-ins or the fixture twin. $0, no network beyond loopback.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { judgeHerTurn, ECHO_TAIL_WORDS_MS, type HeardReply } from '../../src/utils/tai/appleSpeechAdapter';
import { endsHerReply, isEchoOfReply } from '../../src/utils/tai/memory/echo';
import { ROUTER_SCHEMA, ROUTER_VERSION, CONTINUES_TOPIC_FIELD, continuesTopicOf, validateTypedRoute } from '../../src/utils/tai/router/intents';
import { createTypedRouter, decisionRequest, turnFactsRequest, type Decide, type Facts } from '../../src/utils/tai/router/router';
import { createHybridBrain } from '../../src/utils/tai/brains/hybridBrain';
import { createReplyGate, nonAnswer, sameLine, CURRENT_FACTS_SENTINEL } from '../../src/utils/tai/router/conversation';
import { withWebLookup, webAnswerBefore, forgetWebDocsForTests, setWebEmbedderForTests } from '../../src/utils/tai/browser/webLookup';
import { setNativeTransportForTests, nativeConsentArm } from '../../src/utils/tai/nativeClient';
import { ttsLauncher } from '../support/v6861-tts-launcher';
import { startFixtureServer } from '../../scripts/tai-native/browser-fixtures.mjs';
import { directLook, soundKey, spellingLikeness, namedInRequest, parseLookTarget, blankCapture, rememberConversationPick, conversationPickOf, forgetConversationPicksForTests, __resetDirectLookForTests, type DirectLookDeps, type LookTargetOption } from '../../src/utils/tai/senses/lookDirect';
import { resetLookForTests, type LookCapture } from '../../src/utils/tai/senses/look';
import { newTaiSession, reduceTaiSession, routeChip, hybridModeName, hybridSeat, setHybridSeat, type TaiSessionEvent, type TaiSessionV1, type TaiTurnRoute, type TaiTurnV1 } from '../../src/utils/tai/sessionProtocol';
import { deepBrainOf, deepLabelOf, hybridLabel, reasonInBrainTerms, deepReceiptRuntime } from '../../src/utils/tai/brains/deepBrainNames';
import type { TaiResponder, TaiResponderContext } from '../../src/utils/tai/responder';
import { proves, provesAsync, finishEvidenceSuite } from '../support/evidence';
import { setArrangementForRun } from '../../src/utils/tai/router/intents';
// v6.8.8.8 s3 (A0): the private cloud is live on deep brain first with its tools, so this test (about the on-device decision and the
// split arrangement, with the deep brain's tools off) holds that arrangement, the replay's "On-device decision first".
setArrangementForRun({ arrangement: 'split', deepTools: false });

const C = { claim: 'v6882.gate_f' as never, evidence: 'production-behavior' as const };
const wait = (ms: number) => new Promise<void>(r => setTimeout(r, ms));
setWebEmbedderForTests(null);

/* ── F1.1: router v7, the decision's continues_topic ── */
proves({ ...C, id: 'v6882.f1.continues_topic_is_asked_only_with_an_exchange', sourceRef: 'router.ts decisionRequest / turnFactsRequest, intents.ts CONTINUES_TOPIC_FIELD / continuesTopicOf / validateTypedRoute' }, () => {
  assert.equal(ROUTER_VERSION, 10);   // v6.8.8.3 G4: continues_topic left the decision for the turn's facts call (version 8); 6B C1: needs_fresh_information's wording adds an explicit ask to search (9); 6C K1: the trained wording again, as a new number (10)
  const alone = decisionRequest(), withExchange = decisionRequest(undefined, undefined, null, true);
  const names = (r: { schema: { fields: readonly unknown[] } }) => r.schema.fields.map(f => (f as { name: string }).name);
  assert.ok(!names(alone).includes(CONTINUES_TOPIC_FIELD.name), 'a decision on the message alone does not ask it');
  assert.ok(!names(withExchange).includes(CONTINUES_TOPIC_FIELD.name), 'nor does a decision given the exchange (G4: the facts call asks it)');
  assert.deepEqual(names(withExchange), names(alone), 'the decision schema is the same with or without the exchange');
  assert.deepEqual(names(alone), ROUTER_SCHEMA.fields.map(f => f.name));
  assert.ok(!names(turnFactsRequest(false)).includes(CONTINUES_TOPIC_FIELD.name), 'the facts call on the message alone does not ask it');
  assert.ok(names(turnFactsRequest(true)).includes(CONTINUES_TOPIC_FIELD.name), 'the facts call given the exchange asks it');
  assert.equal(continuesTopicOf({ continues_topic: true }), true); assert.equal(continuesTopicOf({ continues_topic: false }), false);
  assert.equal(continuesTopicOf({}), undefined); assert.equal(continuesTopicOf({ continues_topic: 'yes' }), undefined, 'only a real boolean counts');
  const base = { intent: 'unknown', fast_lane_ok: false, needs_fresh_information: false, reasoning_depth: 'moderate', needs_frontier: false };
  assert.equal(validateTypedRoute({ ...base, continues_topic: true }).ok, true);
  assert.equal(validateTypedRoute({ ...base, continues_topic: 'yes' }).ok, false, 'a non-boolean is a schema fault');
  assert.equal(validateTypedRoute(base).ok, true, 'absent is fine: it is asked only with an exchange');
});

proves({ ...C, evidence: 'source-static', id: 'v6882.f1.the_routing_set_carries_the_same_exchange_field_the_router_asks', sourceRef: 'scripts/tai-native/evals/datasets/routing-accuracy.json exchangeField ↔ intents.ts CONTINUES_TOPIC_FIELD' }, () => {
  const set = JSON.parse(readFileSync('scripts/tai-native/evals/datasets/routing-accuracy.json', 'utf8')) as { exchangeField?: unknown };
  assert.deepEqual(set.exchangeField, JSON.parse(JSON.stringify(CONTINUES_TOPIC_FIELD)), 'the measured set asks what the router asks');
});

const BASE = { intent: 'unknown', fast_lane_ok: false, needs_fresh_information: false, reasoning_depth: 'moderate', needs_frontier: false };
await provesAsync({ ...C, id: 'v6882.f1.the_decision_record_carries_continues_topic_only_with_an_exchange', sourceRef: 'router.ts createTypedRouter → decide(…, exchange) → decision.continuesTopic' }, async () => {
  const seen: Array<unknown> = [];
  const decide: Decide = async (_p, _s, _d, _h, exchange) => { seen.push(exchange ?? null); return { values: { ...BASE }, ms: 3 } as never; };
  const facts: Facts = async (_p, _s, exchange) => ({ values: { request: 'none', ...(exchange ? { continues_topic: true } : {}) }, ms: 2 });
  const route = createTypedRouter({ decide, facts, rules: async () => ({ rules: [] }) as never, record: () => {} });
  const ctx = { turnIndex: 1 } as TaiResponderContext;
  const alone = await route('Explain how a compressor shapes a vocal take', ctx, { appleReady: true });
  assert.equal(alone.continuesTopic, undefined, 'no exchange given: the field was not asked, so not recorded');
  const joined = await route('Explain how a compressor shapes a vocal take', ctx, { appleReady: true, exchange: { said: 'earlier question', reply: 'earlier reply' } });
  assert.equal(joined.continuesTopic, true); assert.equal(joined.tier, 'apple-model');
  assert.equal(seen.length, 2);
});

/* ── the hybrid on a scripted decision (the shape of p1b's rig): offers, his yes, hand-ups, a repeated line ── */
type Vals = typeof BASE & { continues_topic?: boolean };
const FRESH: Vals = { ...BASE, intent: 'news', needs_fresh_information: true, reasoning_depth: 'light' };
const LIGHT: Vals = { ...BASE, intent: 'quick-fact', fast_lane_ok: true, reasoning_depth: 'light' };
const AUTO = () => ({ preference: 'automatic', windowBasis: 'runtime-reported' }) as never;
interface Rig { decide?: (text: string, exchange: unknown) => Vals; lookup?: (d: Record<string, unknown>, text: string) => string | null; apple?: (t: string, n: number) => string; qwen?: (t: string, n: number) => string }
function rig(o: Rig = {}) {
  const lookups: Array<Record<string, unknown>> = [], asked = { apple: [] as string[], qwen: [] as string[] }, exchanges: unknown[] = [];
  // v6.8.8.3 G4: continues_topic (and request) come from the turn's facts call, not the decision; the scripted values split here.
  const decide: Decide = async (prompt, _s, _d, _h, exchange) => { exchanges.push(exchange ?? null); const { continues_topic: _c, request: _r, ...v } = (o.decide?.(prompt, exchange ?? null) ?? BASE) as Record<string, unknown>; return { values: v, ms: 4 } as never; };
  const facts: Facts = async (prompt, _s, exchange) => { const v = (o.decide?.(prompt, exchange ?? null) ?? BASE) as Record<string, unknown>; return { values: { request: v.request ?? 'none', ...(exchange && v.continues_topic !== undefined ? { continues_topic: v.continues_topic } : {}) }, ms: 3 }; };
  const apple = { prepare: async () => {}, prewarm: async () => {}, close: async () => {}, offeredToolNames: () => [], summarize: async () => ({ summary: '', ms: 0 }), lastReplyRef: () => null, discardReply: () => {},
    respond: async (t: string, c: TaiResponderContext) => { asked.apple.push(t); const a = o.apple ? o.apple(t, asked.apple.length) : 'Apple answered it.'; c.onText?.(a); return a; } };
  const qwen = { source: 'qwen-local', label: 'q', streaming: true, model: { requested: 'q', resolved: 'q' }, prepare: async () => {},
    respond: async (t: string, c: TaiResponderContext) => { asked.qwen.push(t); const a = o.qwen ? o.qwen(t, asked.qwen.length) : 'Qwen answered it.'; c.onText?.(a); return a; } };
  const brain = createHybridBrain({ qwen: qwen as never, apple: apple as never, route: createTypedRouter({ decide, facts, rules: async () => ({ rules: [] }) as never, record: () => {} }),
    hub: null, localBrain: AUTO, qwenHeadStart: () => false, assists: false, decisionHoldMs: 0, lateDecisionCapMs: 0 });
  const history: TaiTurnV1[] = []; let n = 0;
  const ask = async (text: string) => {
    const id = `u${++n}`, routes: Array<Record<string, unknown>> = [], heard: string[] = [];
    const freshLookup = async (d: Record<string, unknown>, report?: (x: string) => void) => { lookups.push(d); const r = o.lookup ? o.lookup(d, text) : null; if (r != null) heard.push(r); report?.(r != null ? 'answered' : 'no-report'); return r; };
    const out = await brain.respond(text, { turnIndex: n, history: [...history], currentTurnId: id, sessionId: 's', onRoute: (r: never) => { routes.push(r); }, onText: (d: string) => { heard.push(d); }, freshLookup } as never);
    history.push({ id, role: 'user', source: 'typed', recognizedOn: 'none', text, status: 'final', startedAt: n * 1000, updatedAt: n * 1000, revisions: 0 } as TaiTurnV1,
      { id: `a${n}`, role: 'assistant', generatedText: out, heardText: out, delivery: 'heard', route: Object.assign({}, ...routes) } as never);   // v6.8.8.7 s4 (P10): her turn's route is kept, as the real one is; the writer reads his next turn after her offer (route.webWanted)
    return { out, route: Object.assign({}, ...routes) as Record<string, any> };
  };
  return { ask, lookups, asked, exchanges, ready: () => brain.prepare!(new AbortController().signal) };
}
const SUBJECT = 'Which team won the most recent Super Bowl and what was the score?';
const OFFER = 'I can not check live results from here. Do you want me to look it up on the web?';
const PAGES = 'The pages say it ended 31 to 20 [W1].';
/** Turn 1: a fresh question whose lookup gave nothing (web pages off) and whose reply asks him. */
const offered = (extra: Rig = {}) => rig({ decide: (t, ex) => (t === SUBJECT ? FRESH : { ...BASE, ...(ex ? { continues_topic: true } : {}) }), lookup: (d, t) => (d.fromExchange && t !== 'No, never mind.' ? PAGES : null), qwen: t => (t === SUBJECT ? OFFER : 'Qwen answered it.'), apple: t => (t === SUBJECT ? OFFER : 'Apple answered it.'), ...extra });

/* v6.8.8.6 session 5B (R4): her offer is no longer state the brain keeps (pendingOffer, the offered subject, offerAccepted are retired).
   His turn after a reply of hers that asked him something goes to the query writer with that exchange (`freshLookup({ fromExchange })`);
   the stub lookup here plays the writer's verdict: it answers his yes, and returns nothing for his no (the writer said no-search). */
await provesAsync({ ...C, id: 'v6882.f1.a_reply_that_asks_is_answered_by_an_exchange_search_on_his_yes_never_a_kept_offer', sourceRef: 'hybridBrain.ts respond (answersHer → freshLookup({ fromExchange }))' }, async () => {
  const r = offered(); await r.ready();
  const first = await r.ask(SUBJECT);
  assert.equal(first.route.offer, undefined, 'no offer is kept on the route any more: her reply is read as it is, on his next turn');
  assert.equal(r.lookups.filter(d => d.fromExchange).length, 0, 'the first turn is no exchange turn');
  const yes = await r.ask('Sure.');
  const fromExchange = r.lookups.filter(d => d.fromExchange);
  assert.equal(fromExchange.length, 1, 'his yes to a reply that asked him ran one exchange search (the writer reads her offer there, not the brain)');
  assert.equal(yes.out, PAGES, 'the search answered his yes'); assert.equal(yes.route.offerAccepted, undefined, 'no offerAccepted record: the route says how the query was written instead');
  assert.equal(r.lookups.length, 2, 'the first turn’s own fresh lookup and the exchange search, no third (webAsked: not asked again this turn)');
  assert.deepEqual(r.exchanges.at(-1), { said: SUBJECT, reply: OFFER }, 'the decision was given her question to read his reply against');
});
await provesAsync({ ...C, id: 'v6882.f1.his_no_is_answered_as_before_and_a_later_sure_after_a_plain_reply_asks_nothing', sourceRef: 'hybridBrain.ts respond (exchange search: writer says no-search → answered as before; endsAsking of her last reply)' }, async () => {
  // His no: the exchange search is asked (the writer reads it), says no-search, and the turn is answered by a seat as any turn.
  const no = offered({ decide: (t, ex) => (t === SUBJECT ? FRESH : { ...BASE, ...(ex ? { continues_topic: false } : {}) }) }); await no.ready();
  await no.ask(SUBJECT); const declined = await no.ask('No, never mind.');
  assert.equal(no.lookups.filter(d => d.fromExchange).length, 1, 'the writer was asked once on his no'); assert.notEqual(declined.out, PAGES, 'a no is not answered with pages');
  assert.ok(declined.out === 'Qwen answered it.' || declined.out === 'Apple answered it.', 'a seat answered it as any turn');
  // A turn in between: her reply to it did not ask him anything, so a later "Sure." is no answer to her and starts no exchange search.
  const late = offered(); await late.ready();
  await late.ask(SUBJECT); await late.ask('Tell me about the weather in March'); const before = late.lookups.filter(d => d.fromExchange).length;
  const sure = await late.ask('Sure.');
  assert.equal(late.lookups.filter(d => d.fromExchange).length, before, 'her last reply asked nothing and followed no search: no exchange search on "Sure."');
  assert.notEqual(sure.out, PAGES);
});
await provesAsync({ ...C, id: 'v6882.f1.the_deep_seats_own_offer_is_answered_on_his_yes_even_when_the_decision_said_not_fresh', sourceRef: 'hybridBrain.ts respond (exchange search before resume and before F4); qwenHandedUp refused for decidedNotFresh' }, async () => {
  const handUp = (extra: Rig = {}) => offered({ decide: (t, ex) => (t === SUBJECT ? FRESH : { ...BASE, ...(ex ? { continues_topic: false } : {}) }),
    qwen: t => (t === SUBJECT ? OFFER : CURRENT_FACTS_SENTINEL), ...extra });
  const r = handUp(); await r.ready();
  await r.ask(SUBJECT); const yes = await r.ask('Yes please.');
  const lk = r.lookups.filter(d => d.fromExchange);
  assert.equal(lk.length, 1, 'his yes to the deep seat’s own offer was searched, whatever the decision’s not-fresh call said'); assert.equal(yes.out, PAGES);
  assert.equal(yes.route.deepDeclined, undefined); assert.deepEqual(r.asked.qwen, [SUBJECT], 'the deep seat was not asked again on his yes: the search answered it');
  // The refusal still holds for a turn that is a complete request of its own: a hand-up on it, decided not fresh, looks nothing up.
  const own = handUp(); await own.ready();
  const t = await own.ask('Explain how a transformer steps down mains voltage.');
  assert.equal(own.lookups.length, 0, 'F4 is unchanged for a complete request'); assert.equal(t.route.deepDeclined?.why, 'hand-up-refused');
});
await provesAsync({ ...C, id: 'v6882.f1.her_light_lane_repeating_her_last_line_is_caught_and_the_deep_seat_answers', sourceRef: 'hybridBrain.ts appleAnswer → createReplyGate({ previousLine }) → escalate; route.nonAnswer repeat' }, async () => {
  const LINE = 'Compressors reduce the gap between loud and quiet parts of a signal.';
  const r = rig({ decide: () => LIGHT, apple: () => LINE, qwen: () => 'A fuller answer from the deep seat.' }); await r.ready();
  const one = await r.ask('What does a compressor do?'); assert.equal(one.out, LINE, 'said once');
  const two = await r.ask('And what does a limiter do?');
  assert.equal(two.out, 'A fuller answer from the deep seat.', 'the same line again is never her answer'); assert.deepEqual(two.route.nonAnswer, { by: 'apple', kind: 'repeat' });
  assert.equal(r.asked.qwen.length, 1);
});

/* ── F1.5: the gate and nonAnswer ── */
proves({ ...C, id: 'v6882.f1.a_reply_word_for_word_her_previous_line_is_a_repeat_and_never_emitted', sourceRef: 'router/conversation.ts nonAnswer / createReplyGate previousLine, sameLine' }, () => {
  const PREV = 'The right switch gives a presence boost for brighter mid-range, while the left cuts bass hum.';
  assert.equal(nonAnswer('How do the switches work?', PREV, { previousLine: PREV })?.kind, 'repeat');
  assert.equal(nonAnswer('How do the switches work?', PREV.toUpperCase().replace(/\.$/, ''), { previousLine: PREV })?.kind, 'repeat', 'case and the closing stop do not make it a new line');
  assert.equal(nonAnswer('How do the switches work?', PREV), null, 'no previous line: unchanged');
  assert.equal(nonAnswer('How do the switches work?', `${PREV} The wide response keeps it natural.`, { previousLine: PREV }), null, 'the same start that goes on is a new answer');
  assert.equal(sameLine('Hello there.', 'hello there'), true); assert.equal(sameLine('', ''), false);
  const run = (parts: string[], previousLine?: string) => {
    const out: string[] = []; const g = createReplyGate({ question: 'How do the switches work?', ...(previousLine ? { previousLine } : {}), emit: d => out.push(d) });
    for (const p of parts) g.push(p); const caught = g.end(parts.join(''));
    return { out: out.join(''), caught, released: g.released };
  };
  const same = run(PREV.match(/.{1,7}/gs)!, PREV);
  assert.equal(same.caught?.kind, 'repeat'); assert.equal(same.out, '', 'nothing of a repeated line reaches the screen or the voice');
  const goes = run(`${PREV} The wide response keeps it natural and clear.`.match(/.{1,7}/gs)!, PREV);
  assert.equal(goes.caught, null); assert.equal(goes.out, `${PREV} The wide response keeps it natural and clear.`, 'a reply that starts the same and continues is released whole');
  const plain = run(['The switches change the tone. ', 'Try both.']);
  assert.equal(plain.caught, null); assert.equal(plain.out, 'The switches change the tone. Try both.', 'no previous line: behaviour unchanged');
});

/* ── F1.1 at the web: the pages are reused only when the decision says so ── */
await provesAsync({ ...C, id: 'v6882.f1.pages_are_reused_only_when_the_decision_calls_for_them', sourceRef: 'webLookup.ts webAnswerBefore, withWebLookup → context.webFollowUp, followUp; freshLookup route.lookup' }, async () => {
  const fixtures = await startFixtureServer();
  const L = await ttsLauncher('all-downloaded', { LOCAI_BROWSER_FIXTURES: '1', LOCAI_WEB_FIXTURE_ENGINES: fixtures.engineBase });
  // v6.8.8.7 s3 F6: his words as heard are never searched; the stand-in model writes the search (his words, the question mark off).
  const writes = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const body = init?.body && /\/tai\/native\/invoke$/.test(String(input)) ? JSON.parse(String(init.body)) : null;
    if (body?.op === 'decide' && body.args?.schema?.name === 'TaiSearchQuery') { const said = /ty's message now:\s*([\s\S]*)$/i.exec(String(body.args.prompt))?.[1]?.trim() ?? ''; return new Response(`${JSON.stringify({ t: 'result', result: { values: { search: true, query: said.replace(/[?!.\s]+$/, '') }, ms: 5 } })}\n`); }
    return L.fetcher(input, init);
  }) as typeof fetch;
  setNativeTransportForTests(writes); forgetWebDocsForTests();
  const calls: Array<{ text: string; c: TaiResponderContext }> = []; let continues = false;
  const brain = { source: 'qwen-local', label: 'q', respond: async (text: string, c: TaiResponderContext) => {
    calls.push({ text, c });
    if (continues && c.webFollowUp && !c.hostData) { const f = await c.webFollowUp(); if (f != null) return f; }
    return c.hostData ? 'From the pages [W1].' : 'model'; } } as unknown as TaiResponder;
  const web = withWebLookup(brain);
  const routes: TaiTurnRoute[] = [];
  const ctx = (history: TaiTurnV1[] = [], extra: Partial<TaiResponderContext> = {}) => ({ turnIndex: 1, sessionId: 'f1', history, onText: () => {}, onRoute: (r: TaiTurnRoute) => routes.push(r), ...extra } as TaiResponderContext);
  try {
    await nativeConsentArm('browser-read', { standing: true });
    const webReply = { id: 'a1', role: 'assistant', route: { answeredBy: 'qwen', intent: 'web' } } as unknown as TaiTurnV1;
    assert.equal(webAnswerBefore({ history: [webReply], sessionId: 'f1' }), false, 'no pages held yet');
    // 6B C1: no lead-word rule; the decision's needs-fresh field starts the lookup (the writer is unreachable here: his words as heard)
    await web.respond('lumen bridge', ctx()); await calls.at(-1)!.c.freshLookup!({ needsFreshInformation: true } as never);
    assert.equal(webAnswerBefore({ history: [webReply], sessionId: 'f1' }), true, 'pages held and her last turn came from them');
    assert.equal(webAnswerBefore({ history: [{ ...webReply, route: { answeredBy: 'qwen', intent: 'chat' } } as never], sessionId: 'f1' }), false, 'her last turn was not a web answer');
    assert.equal(webAnswerBefore({ history: [webReply], sessionId: 'another' }), false, 'another conversation holds no pages');
    // The brain's decision said not this topic: webFollowUp is offered but never called, so the old pages answer nothing.
    const hitsBefore = fixtures.hits.length; continues = false;
    assert.equal(await web.respond('how long is the bridge?', ctx([webReply])), 'model', 'not answered from the pages read for another question');
    assert.equal(typeof calls.at(-1)!.c.webFollowUp, 'function', 'it is offered right after a web answer');
    assert.equal(calls.at(-1)!.c.hostData, undefined);
    assert.equal(fixtures.hits.length, hitsBefore, 'nothing was fetched either');
    // Not right after a web answer: not offered at all.
    await web.respond('how long is the bridge?', ctx([])); assert.equal(calls.at(-1)!.c.webFollowUp, undefined);
    // The decision said it continues: the pages are re-ranked for it.
    continues = true;
    assert.match(await web.respond('how long is the bridge?', ctx([webReply])), /^From the pages/);
    assert.ok(routes.some(r => r.lookup?.followUp === true), 'the route says the pages were reused');
  } finally { setNativeTransportForTests(null); await L.close(); await fixtures.close(); }
});
await provesAsync({ ...C, id: 'v6882.f1.the_lookup_query_is_what_the_writer_wrote_never_his_yes', sourceRef: 'webLookup.ts withWebLookup freshLookup → queryWriter.writeQuery, route.lookup {query, source}' }, async () => {
  forgetWebDocsForTests();
  const seen: TaiResponderContext[] = [];
  const brain = { source: 'qwen-local', label: 'q', respond: async (_t: string, c: TaiResponderContext) => { seen.push(c); return 'model'; } } as unknown as TaiResponder;
  const web = withWebLookup(brain);
  const earlier = { id: 'u0', role: 'user', text: SUBJECT, status: 'final' } as unknown as TaiTurnV1, reply = { id: 'a0', role: 'assistant', generatedText: OFFER, heardText: OFFER, delivery: 'heard' } as unknown as TaiTurnV1;
  const shown: string[] = [];
  // The query writer is the private cloud (live since 6B C1): scripted from the message it is shown (the real writer is a probe on Ty's Mac).
  const realFetch = globalThis.fetch;
  const scripted = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const json = (b: unknown) => new Response(JSON.stringify(b), { status: 200, headers: { 'Content-Type': 'application/json' } });
    if (!String(input).endsWith('/tai/pcc/chat')) return json({ capabilities: [], log: [] });
    const prompt = String(JSON.parse(String(init?.body)).messages.at(-1).content); shown.push(prompt);
    const line = prompt.includes('It was a close game.') ? 'NO SEARCH' : prompt.endsWith('Sure.') ? 'YES: Super Bowl latest result and score' : prompt.endsWith('today?') ? 'SEARCH: weather in Pittsburgh today' : 'NO SEARCH';
    return new Response(`${JSON.stringify({ type: 'text', text: line })}\n${JSON.stringify({ type: 'done' })}\n`, { status: 200, headers: { 'Content-Type': 'application/x-ndjson' } });
  }) as typeof fetch;
  setNativeTransportForTests(scripted); globalThis.fetch = scripted;
  try {
    const run = async (text: string, decision: Record<string, unknown>, history: TaiTurnV1[]) => {
      const routes: TaiTurnRoute[] = [];
      await web.respond(text, { turnIndex: 2, sessionId: 'q', history, currentTurnId: 'u1', onText: () => {}, onRoute: (r: TaiTurnRoute) => routes.push(r) } as TaiResponderContext);
      await seen.at(-1)!.freshLookup!(decision as never);
      return routes.find(r => r.lookup)?.lookup;
    };
    const viaExchange = await run('Sure.', { fromExchange: true, herAsked: true }, [earlier, reply]);
    assert.equal(viaExchange?.source, 'written'); assert.match(viaExchange!.query, /Super Bowl/); assert.ok(!/^sure$/i.test(viaExchange!.query), 'never his yes');
    assert.ok(shown[0].includes(SUBJECT) && shown[0].includes(OFFER), 'the writer was shown his question and her offer');
    const own = await run('What is the weather in Pittsburgh today?', { needsFreshInformation: true }, [earlier, reply]);
    assert.equal(own?.source, 'written'); assert.match(own!.query, /weather in Pittsburgh/);
    // v6.8.8.4 A5, kept: a turn that is not a request and answers nothing she offered is not looked up as his earlier question (the writer says no search).
    const notAsked = await run('Sure.', { needsFreshInformation: true }, [earlier, { ...reply, generatedText: 'It was a close game.', heardText: 'It was a close game.' } as unknown as TaiTurnV1]);
    assert.equal(notAsked, undefined, 'her plain reply asked him nothing: the writer says no search, so nothing is looked up as his earlier question');
  } finally { setNativeTransportForTests(null); globalThis.fetch = realFetch; }
});

/* ── F2: her closing words heard back ── */
const CLOSING = 'Pushing the right switch up gives a presence boost, while the left switch down cuts the bass hum right here in the room.';
const hear = (over: Partial<HeardReply> = {}): HeardReply => ({ responseId: 'r', text: CLOSING, endedAt: 100_000, bargedIn: false, sound: { start: 80_000, end: 100_000, playing: false, clock: 'audio' }, ...over });
proves({ ...C, id: 'v6882.f2.endsHerReply_is_her_closing_words_exactly_and_short', sourceRef: 'memory/echo.ts endsHerReply' }, () => {
  assert.equal(endsHerReply('in the room.', CLOSING), true); assert.equal(endsHerReply('Room', CLOSING), true, 'case and stops do not matter');
  assert.equal(endsHerReply('right here in the room', CLOSING), true);
  assert.equal(endsHerReply('the bass hum', CLOSING), false, 'words from the middle are not her ending');
  assert.equal(endsHerReply('in the kitchen', CLOSING), false); assert.equal(endsHerReply('', CLOSING), false); assert.equal(endsHerReply('in the room', null), false);
  assert.equal(endsHerReply('cuts the bass hum right here in the room', CLOSING), false, 'a long turn is judged by the other rules, not this one');
});
proves({ ...C, id: 'v6882.f2.her_closing_words_just_after_her_sound_ended_are_dropped_and_later_or_other_words_are_his', sourceRef: 'appleSpeechAdapter.ts judgeHerTurn rule tail-words, ECHO_TAIL_WORDS_MS' }, () => {
  const TAIL = 'here in the room.';
  assert.equal(ECHO_TAIL_WORDS_MS, 600);
  // Her sound ended at 100 000 ms on the audio clock; his audio began 200 ms after, a few words long.
  const j = judgeHerTurn(TAIL, 100_200, hear(), 101_000, [100_200, 100_900]);
  assert.equal(j?.kind, 'drop'); assert.equal(j?.rule, 'tail-words');
  // Inside her playback too.
  assert.equal(judgeHerTurn(TAIL, 99_500, hear(), 101_000, [99_500, 100_400])?.rule, 'tail-words');
  // The same words two seconds later are his.
  assert.equal(judgeHerTurn(TAIL, 102_000, hear(), 103_000, [102_000, 102_800]), null, 'the same words 2 s after her end are his');
  // Words that are not her closing words are his, right after her end too.
  assert.equal(judgeHerTurn('Does it need gain?', 100_200, hear(), 101_000, [100_200, 100_900]), null);
  // Her reply still playing (no end yet) is the older rules' business, not this one's.
  assert.notEqual(judgeHerTurn(TAIL, 100_200, hear({ endedAt: null, sound: { start: 80_000, end: Infinity, playing: true, clock: 'audio' } }), 101_000, [100_200, 100_900])?.rule, 'tail-words');
  // Without the sound clock the rule does not apply (words alone never decide).
  assert.notEqual(judgeHerTurn(TAIL, 100_200, hear({ sound: undefined }), 101_000)?.rule, 'tail-words');
  void isEchoOfReply;
});
proves({ ...C, id: 'v6882.f2.a_withdrawn_partial_leaves_the_screen_and_a_final_stays', sourceRef: 'sessionProtocol.ts reduceTaiSession user.partial-withdrawn' }, () => {
  const ev = (s: TaiSessionV1, e: Record<string, unknown>) => ({ epoch: s.epoch, at: 1, ...e }) as TaiSessionEvent;
  let s = newTaiSession({ sessionId: 's', mode: 'apple-local', at: 0 });
  s = reduceTaiSession(s, ev(s, { type: 'user.partial', turnId: 'u1', text: 'in the room', source: 'apple-transcribed', cumulative: true }));
  assert.equal(s.turns.length, 1);
  s = reduceTaiSession(s, ev(s, { type: 'user.partial-withdrawn', turnId: 'u1' }));
  assert.equal(s.turns.length, 0, 'the echo’s partial is no turn of his'); assert.notEqual(s.state, 'transcribing');
  assert.equal(reduceTaiSession(s, ev(s, { type: 'user.partial-withdrawn', turnId: 'nobody' })), s, 'an unknown turn is a no-op');
  s = reduceTaiSession(s, ev(s, { type: 'user.partial', turnId: 'u2', text: 'open the hub', source: 'apple-transcribed', cumulative: true }));
  s = reduceTaiSession(s, ev(s, { type: 'user.final', turnId: 'u2', text: 'Open the hub.', source: 'apple-transcribed' }));
  const after = reduceTaiSession(s, ev(s, { type: 'user.partial-withdrawn', turnId: 'u2' }));
  assert.equal(after, s, 'a final is never withdrawn'); assert.equal(after.turns.length, 1);
});

/* ── F3: looks ── */
const OPTIONS: LookTargetOption[] = [
  { id: 'cam-typhone', label: 'tyPhone Camera', kind: 'continuity' },
  { id: 'cam-built-in', label: 'FaceTime HD Camera', kind: 'built-in' },
  { id: 'cam-emeet', label: 'EMEET SmartCam C960', kind: 'external' },
];
proves({ ...C, id: 'v6882.f3.a_device_is_named_by_how_it_sounds_or_is_spelt', sourceRef: 'lookDirect.ts soundKey, spellingLikeness, namedBySound → namedInRequest / parseLookTarget' }, () => {
  assert.equal(soundKey('thaiphone'), soundKey('typhone')); assert.notEqual(soundKey('webcam'), soundKey('typhone'));
  assert.ok(spellingLikeness('typhone', 'tyfone') >= 0.7); assert.equal(spellingLikeness('', 'x'), 0);
  assert.equal(namedInRequest('Now what am I holding? Use the Thai phone camera', OPTIONS), 0, 'the heard "Thai phone" names the tyPhone');
  assert.equal(namedInRequest('Use the Thaiphone camera please', OPTIONS), 0);
  assert.equal(namedInRequest('What am I holding?', OPTIONS), null, 'no device named: none picked');
  assert.equal(parseLookTarget('the thai phone one', OPTIONS), 0);
  // Two devices share the tyPhone word: the heard name must not pick the built-in; it picks one of them or none.
  const both: LookTargetOption[] = [{ id: 'cam-typhone', label: 'tyPhone Camera', kind: 'continuity' }, { id: 'cam-desk', label: 'Desk View (tyPhone)', kind: 'desk-view' }, { id: 'cam-built-in', label: 'FaceTime HD Camera', kind: 'built-in' }];
  const pick = namedInRequest('Use the Thai phone camera', both);
  assert.ok(pick === null || pick === 0 || pick === 1, 'never the built-in camera'); assert.notEqual(pick, 2);
});
proves({ ...C, id: 'v6882.f3.an_empty_or_dark_frame_is_blank_and_a_normal_one_is_not', sourceRef: 'lookDirect.ts blankCapture' }, () => {
  assert.equal(blankCapture({ luminanceSpread: 2, meanLuminance: 90 }), true, 'almost no spread');
  assert.equal(blankCapture({ luminanceSpread: 40, meanLuminance: 3 }), true, 'all dark');
  assert.equal(blankCapture({ luminanceSpread: 40, meanLuminance: 90, geometry: { contentX0: 10, contentY0: 10, contentX1: 10, contentY1: 50 } as never }), true, 'a content box with no area');
  assert.equal(blankCapture({ luminanceSpread: 40, meanLuminance: 90 }), false);
  assert.equal(blankCapture({}), false, 'unknown measures are not empty');
});
proves({ ...C, id: 'v6882.f3.the_camera_he_chose_is_kept_for_that_conversation_and_source_only', sourceRef: 'lookDirect.ts rememberConversationPick / conversationPickOf' }, () => {
  forgetConversationPicksForTests();
  rememberConversationPick('s1', 'camera', { id: 'cam-typhone', label: 'tyPhone Camera' });
  assert.deepEqual(conversationPickOf('s1', 'camera'), { source: 'camera', id: 'cam-typhone', label: 'tyPhone Camera' });
  assert.equal(conversationPickOf('s2', 'camera'), null, 'a new conversation starts without it'); assert.equal(conversationPickOf('s1', 'screen'), null, 'per source');
  assert.equal(conversationPickOf(undefined, 'camera'), null);
  rememberConversationPick('s1', 'camera', { id: 'cam-emeet', label: 'EMEET' }); assert.equal(conversationPickOf('s1', 'camera')?.id, 'cam-emeet', 'naming another replaces it');
  forgetConversationPicksForTests();
});
const PNG = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';
await provesAsync({ ...C, id: 'v6882.f3.a_blank_first_frame_is_taken_again_warmed_and_two_blanks_show_nothing', sourceRef: 'lookDirect.ts directLook → blankCapture → deps.capture({ warm: true })' }, async () => {
  const frame = (blank: boolean): LookCapture => ({ imageRef: `img-00000000000000000${blank ? 1 : 2}`, expiresAt: Date.now() + 60_000, sha256: createHash('sha256').update(Buffer.from(PNG, 'base64')).digest('hex'), preview: `data:image/png;base64,${PNG}`, source: 'camera', width: 1, height: 1, bytes: 68, captureMs: 5,
    meanLuminance: blank ? 1 : 90, luminanceSpread: blank ? 0.5 : 40, kept: false, fixture: true } as LookCapture);
  const run = async (frames: boolean[]) => {
    resetLookForTests(); __resetDirectLookForTests(); forgetConversationPicksForTests();
    const asks: Array<{ warm?: boolean }> = [], bound: string[] = [];
    const deps: DirectLookDeps = { cameras: async () => [{ id: 'cam-1', label: 'FaceTime HD Camera', kind: 'built-in' }], displays: async () => [], ready: async () => undefined,
      capture: async o => { asks.push({ warm: o.warm }); const f = frames[Math.min(asks.length - 1, frames.length - 1)]!; return frame(f); },
      bind: async ref => { bound.push(ref); return { ok: true, confirmed: true }; } };
    const r = await directLook({ source: 'camera', question: 'What am I holding?', origin: 'typed', heard: 'What am I holding?', deps, sessionId: 'sf3', brain: 'apple' });
    return { r, asks, bound };
  };
  const warmed = await run([true, false]);
  assert.equal(warmed.asks.length, 2); assert.notEqual(warmed.asks[0]!.warm, true, 'the first capture is not warmed'); assert.equal(warmed.asks[1]!.warm, true, 'the second is');
  assert.equal(warmed.r.kind, 'look', 'the frame with content is the one used'); assert.equal(warmed.bound.length, 1);
  const fine = await run([false]);
  assert.equal(fine.asks.length, 1, 'a normal frame is taken once'); assert.equal(fine.r.kind, 'look');
  const dark = await run([true, true]);
  assert.equal(dark.asks.length, 2, 'taken again once, not forever'); assert.equal(dark.r.kind, 'reply', 'she says so'); assert.equal(dark.bound.length, 0, 'nothing is shown or sent');
  assert.match(dark.r.kind === 'reply' ? dark.r.text : '', /dark|empty/i);
});

/* ── F4: the deep brain named as what sat in it ── */
proves({ ...C, id: 'v6882.f4.the_chip_names_the_deep_brain_and_an_old_record_names_none', sourceRef: 'sessionProtocol.ts routeChip → deepLabelOf; deepBrainNames.ts' }, () => {
  const pcc = routeChip({ answeredBy: 'qwen', tier: 'rules', deepBrain: 'pcc' } as TaiTurnRoute);
  assert.match(pcc, /Private cloud/); assert.doesNotMatch(pcc, /Qwen/);
  const viaApple = routeChip({ answeredBy: 'qwen', tier: 'apple-model', routeMs: 400, deepBrain: 'pcc' } as TaiTurnRoute);
  assert.match(viaApple, /Private cloud/); assert.doesNotMatch(viaApple, /Qwen/);
  assert.match(routeChip({ answeredBy: 'apple-then-qwen', tier: 'apple-model', deepBrain: 'pcc' } as TaiTurnRoute), /Apple declined.*Private cloud/);
  assert.match(routeChip({ answeredBy: 'qwen', tier: 'rules', deepBrain: 'apple' } as TaiTurnRoute), /Apple on device/);
  // v6.8.8.4 B3: a record with no seat recorded (before the private cloud held it, or a turn that ended before the seat reported) names no brain
  const none = routeChip({ answeredBy: 'qwen', tier: 'rules' } as TaiTurnRoute);
  assert.match(none, /the deep brain/); assert.doesNotMatch(none, /Qwen|Private cloud|Apple on device/, 'no seat recorded: no brain is named');
  assert.match(routeChip({ answeredBy: 'qwen', tier: 'rules', deepBrain: 'qwen' } as TaiTurnRoute), /Qwen/);
  assert.equal(deepBrainOf({}), null, 'nothing recorded: no brain, never a default'); assert.equal(deepBrainOf({ deepBrain: 'bogus' }), null); assert.equal(deepBrainOf(null), null);
  assert.equal(deepBrainOf({ deepBrain: 'bogus' }, 'pcc'), 'pcc', 'the setting stands in for a turn still deciding'); assert.equal(deepLabelOf({ deepBrain: 'pcc' }), 'Private cloud');
  assert.equal(deepLabelOf({}), null); assert.equal(deepLabelOf({ deepBrain: 'bogus' }), null); assert.equal(deepLabelOf({ deepBrain: 'qwen' }), 'Qwen');
});
proves({ ...C, id: 'v6882.f4.reasons_receipts_and_the_hybrid_name_follow_the_brain', sourceRef: 'deepBrainNames.ts reasonInBrainTerms / deepReceiptRuntime / hybridLabel; sessionProtocol response.route merge; hybridModeName' }, () => {
  assert.equal(reasonInBrainTerms('Qwen answers from them.', { deepBrain: 'pcc' }), "Apple's private cloud answers from them.");
  assert.equal(reasonInBrainTerms('Apple declined, so Qwen answered.', { deepBrain: 'pcc' }), "Apple declined, so Apple's private cloud answered.");
  assert.equal(reasonInBrainTerms('Qwen answers from them.', { deepBrain: 'qwen' }), 'Qwen answers from them.'); assert.equal(reasonInBrainTerms('Qwen answers.', {}), 'Qwen answers.');
  const pcc = deepReceiptRuntime(true), qwen = deepReceiptRuntime(false);
  assert.equal(pcc.prefix, 'pcc'); assert.equal(pcc.runtime, 'fm-serve'); assert.notEqual(qwen.runtime, 'fm-serve'); assert.equal(qwen.prefix, 'qwen');
  assert.notEqual(hybridLabel('pcc'), hybridLabel('qwen')); assert.doesNotMatch(hybridLabel('pcc'), /Qwen/); assert.match(hybridLabel('qwen'), /Qwen/);
  // The reducer rewrites a turn's reason when its route says the private cloud answered.
  const ev = (s: TaiSessionV1, e: Record<string, unknown>) => ({ epoch: s.epoch, at: 1, ...e }) as TaiSessionEvent;
  let s = newTaiSession({ sessionId: 's', mode: 'qwen-apple', at: 0 });
  s = reduceTaiSession(s, ev(s, { type: 'response.started', responseId: 'r1', source: 'qwen-local' }));
  s = reduceTaiSession(s, ev(s, { type: 'response.route', responseId: 'r1', route: { answeredBy: 'qwen', tier: 'apple-model', deepBrain: 'pcc', reason: 'Qwen answers from the pages.' } }));
  const a = s.turns.find(t => t.role === 'assistant') as { route?: { reason?: string } } | undefined;
  assert.doesNotMatch(a?.route?.reason ?? '', /Qwen/); assert.match(a?.route?.reason ?? '', /private cloud/i);
  const was = hybridSeat(); setHybridSeat(() => 'pcc'); assert.equal(hybridModeName(), hybridLabel('pcc')); setHybridSeat(() => was);
});

void wait;
finishEvidenceSuite('v6.8.8.2 Gate F: router v7 and the offer (F1), her closing words heard back (F2), looks (F3) and the deep brain named as what sat in it (F4): all production assertions passed');
