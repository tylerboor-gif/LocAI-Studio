// v6.8.8.7 session 3, Gate F6 and F5 (page side): the query writer follows the depth chart, and his words as heard are never
// searched alone; the deep seat tells a closed Terminal window from a failed answer. Real writeQuery, real createDeepSeat with
// stand-in brains, real withWebLookup around a scripted launcher; made-up sentences; every clock is passed in or shortened; no
// network. $0.
// Proves: writeQuery asks the chain's writers in order and Apple's typed writer last, a failed or unusable writer hands on, a
// "no search" is final, the one bound is shared (a late writer ends the asking), `tried` says who was asked, a single writer or
// ask is asked alone; the deep seat registers its chain (the private cloud when not limited and up, then Cloud Pro when the
// standing choice and its shortcut allow it); a turn the decision marked fresh that no writer could read searches nothing and
// LocAI says COULD_NOT_LOOK_LINE (host-marked), a turn that was not fresh says nothing; a search that found nothing is told
// to the answering brain as data (searchedNow); the deep seat's `window-closed` words.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { writeQuery, setQueryWriterChain, setPaidQueryAsk, QUERY_WRITER_MS, type QueryAsk, type QueryWriterId } from '../../src/utils/tai/browser/queryWriter';
import { withWebLookup, COULD_NOT_LOOK_LINE, forgetWebDocsForTests, setWebEmbedderForTests } from '../../src/utils/tai/browser/webLookup';
import { noteSearched, lastSearchOf, searchedNothing, searchedNothingLine, resetSearchedNowForTests } from '../../src/utils/tai/browser/searchedNow';
import { qwenTurnNote } from '../../src/utils/tai/qwenResponder';
import { createDeepSeat, switchLine, askLine } from '../../src/utils/tai/brains/deepSeat';
import { setNativeTransportForTests } from '../../src/utils/tai/nativeClient';
import type { DeepFallback } from '../../src/utils/tai/brains/deepChoice';
import type { TaiResponder, TaiResponderContext } from '../../src/utils/tai/responder';
import type { TaiTurnRoute, TaiTurnV1 } from '../../src/utils/tai/sessionProtocol';
import { proves, provesAsync, finishEvidenceSuite } from '../support/evidence';

const C = { claim: undefined as never, evidence: 'production-behavior' as const };
const realSetTimeout = globalThis.setTimeout;
(globalThis as { setTimeout: unknown }).setTimeout = ((f: () => void, ms?: number, ...a: unknown[]) => realSetTimeout(f, ms === QUERY_WRITER_MS ? 5 : ms, ...a)) as typeof setTimeout;
setWebEmbedderForTests(null);

const SEARCH = (query: string) => ({ search: true, query }), NOTHING = { search: false, query: '' };
/** Scripted asks that record who was asked: `says[w]` is what writer w answers, 'fail' throws, 'hang' never answers until aborted. */
type Says = Record<string, unknown> | 'fail' | 'hang';
function asks(says: Partial<Record<QueryWriterId, Says>>) {
  const asked: QueryWriterId[] = [];
  const one = (w: QueryWriterId): QueryAsk => (_p, signal) => { asked.push(w); const s = says[w]; if (s === 'fail' || s === undefined) return Promise.reject(new Error(`${w} down`));
    if (s === 'hang') return new Promise((_res, rej) => signal.addEventListener('abort', () => rej(Object.assign(new Error('aborted'), { name: 'AbortError' }))));
    return Promise.resolve(s); };
  return { asked, asks: { apple: one('apple'), pcc: one('pcc'), 'cloud-pro': one('cloud-pro'), paid: one('paid') } as Record<QueryWriterId, QueryAsk> };
}

await provesAsync({ ...C, id: 'v6887.s3.f6.the_chain_is_asked_in_order_and_apple_last_a_failed_or_unusable_writer_hands_on', sourceRef: 'browser/queryWriter.ts writeQuery (chain, asks, tried)' }, async () => {
  const chain = ['pcc', 'cloud-pro'] as const;
  let w = asks({ pcc: SEARCH('private cloud query') });
  let got = await writeQuery('Which flour?', {}, { chain, asks: w.asks });
  assert.deepEqual([got.outcome, got.query, got.by, got.tried], ['search', 'private cloud query', 'pcc', ['pcc']]); assert.deepEqual(w.asked, ['pcc'], 'the first that answers is the only one asked');
  w = asks({ 'cloud-pro': SEARCH('cloud pro query') });
  got = await writeQuery('Which flour?', {}, { chain, asks: w.asks });
  assert.deepEqual([got.outcome, got.by, got.tried], ['search', 'cloud-pro', ['pcc', 'cloud-pro']], 'the private cloud failed: Cloud Pro was asked next');
  w = asks({ pcc: { search: true, query: '' }, 'cloud-pro': 'fail', apple: SEARCH('apple query') });
  got = await writeQuery('Which flour?', {}, { chain, asks: w.asks });
  assert.deepEqual(w.asked, ['pcc', 'cloud-pro', 'apple'], 'an unusable answer and a failure each hand on, and Apple is asked last');
  assert.deepEqual([got.by, got.query, got.tried], ['apple', 'apple query', ['pcc', 'cloud-pro', 'apple']]);
  w = asks({ pcc: 'fail', 'cloud-pro': 'fail', apple: 'fail' });
  got = await writeQuery('Which flour?', {}, { chain, asks: w.asks });
  assert.deepEqual([got.outcome, got.query, got.by, got.tried], ['failed', null, 'apple', ['pcc', 'cloud-pro', 'apple']], 'none could write it');
  w = asks({ pcc: NOTHING, apple: SEARCH('never asked') });
  got = await writeQuery('Thanks.', {}, { chain, asks: w.asks });
  assert.deepEqual([got.outcome, got.by], ['no-search', 'pcc']); assert.deepEqual(w.asked, ['pcc'], 'a writer that says no search is final: nobody is asked to overrule it');
  w = asks({ apple: SEARCH('apple query') });
  got = await writeQuery('Which flour?', {}, { chain: ['apple', 'pcc'], asks: w.asks });
  assert.deepEqual(w.asked, ['pcc', 'apple'], 'Apple in the chain is moved to the end, and asked once');
  w = asks({ apple: SEARCH('apple query') });
  got = await writeQuery('Which flour?', {}, { chain: [], asks: w.asks });
  assert.deepEqual([w.asked, got.by], [['apple'], 'apple'], 'an empty chain asks Apple');
});

await provesAsync({ ...C, id: 'v6887.s3.f6.one_writer_alone_the_paid_brain_and_the_shared_bound', sourceRef: 'browser/queryWriter.ts writeQuery (writer, ask, paid, boundMs)' }, async () => {
  let w = asks({ pcc: SEARCH('x'), apple: SEARCH('apple alone') });
  let got = await writeQuery('Which flour?', {}, { writer: 'apple', asks: w.asks });
  assert.deepEqual([w.asked, got.by, got.tried], [['apple'], 'apple', ['apple']], 'a restricted conversation asks Apple alone');
  w = asks({ pcc: SEARCH('x') });
  got = await writeQuery('Which flour?', {}, { ask: w.asks.pcc });
  assert.deepEqual([w.asked, got.tried], [['pcc'], ['pcc']], 'a caller\'s own ask with no chain is asked alone');
  // the paid brain: asked when chosen, handed on from when none is
  w = asks({ apple: SEARCH('apple query') });
  setPaidQueryAsk(null);
  const { QUERY_ASKS } = await import('../../src/utils/tai/browser/queryWriter');
  await assert.rejects(QUERY_ASKS.paid('p', new AbortController().signal), /no paid brain/);
  got = await writeQuery('Which flour?', {}, { chain: ['paid'], asks: { apple: w.asks.apple } });
  assert.deepEqual([got.by, got.tried], ['apple', ['paid', 'apple']], 'no paid brain chosen: handed on');
  const heard: Array<string | undefined> = [];
  setPaidQueryAsk(async (_p, _s, conversation) => { heard.push(conversation); return SEARCH('paid query'); });
  try { got = await writeQuery('Which flour?', {}, { chain: ['paid'], conversation: 'sess-1' }); assert.deepEqual([got.by, got.query, heard], ['paid', 'paid query', ['sess-1']], 'the paid brain\'s ask gets the conversation'); } finally { setPaidQueryAsk(null); }
  // one bound for the whole chain: a late writer ends the asking
  w = asks({ pcc: 'hang', 'cloud-pro': SEARCH('too late'), apple: SEARCH('too late') });
  got = await writeQuery('Which flour?', {}, { chain: ['pcc', 'cloud-pro'], asks: w.asks, boundMs: 20 });
  assert.deepEqual([got.outcome, got.query, got.tried, w.asked], ['late', null, ['pcc'], ['pcc']], 'the bound is spent: the later writers are not asked');
  const stop = new AbortController(); stop.abort();
  w = asks({ pcc: SEARCH('x') });
  got = await writeQuery('Which flour?', {}, { chain: ['pcc'], asks: w.asks, signal: stop.signal });
  assert.notEqual(got.outcome, 'search', 'an aborted turn writes nothing');
});

/* ── the deep seat registers the chain ── */
const stand = (name: string, available = true): TaiResponder => ({ source: 'qwen-local', label: name, streaming: true, model: { requested: name, resolved: name },
  async availability() { return available ? { available: true } : { available: false, reason: 'not set up' }; }, async prepare() {}, async close() {}, async respond(_t, c) { c.onText?.(`${name} says hi`); return `${name} says hi`; } } as TaiResponder);
function chartOf(o: { fallback?: DeepFallback; limit?: number | null; cloudAllowed?: boolean; setting?: 'pcc' | 'qwen'; proAvailable?: boolean; pccAvailable?: boolean } = {}) {
  createDeepSeat({ pcc: stand('pcc', o.pccAvailable ?? true), qwen: stand('qwen'), cloudPro: stand('pro', o.proAvailable ?? true), apple: stand('apple'), setting: () => o.setting ?? 'pcc', fallback: () => o.fallback ?? 'cloud-pro-ask',
    limit: async () => o.limit ?? null, cloudAllowed: () => o.cloudAllowed ?? true, offer: () => undefined } as never);
  const w = asks({}); return writeQuery('x', {}, { asks: w.asks }).then(() => w.asked);
}
await provesAsync({ ...C, id: 'v6887.s3.f6.the_deep_seat_registers_the_chart_as_the_writers_chain', sourceRef: 'brains/deepSeat.ts setQueryWriterChain' }, async () => {
  try {
    assert.deepEqual(await chartOf(), ['pcc', 'cloud-pro', 'apple'], 'the private cloud, then Cloud Pro, then Apple');
    assert.deepEqual(await chartOf({ fallback: 'ask' }), ['pcc', 'apple'], '"Ask me" never asks Cloud Pro');
    assert.deepEqual(await chartOf({ limit: Date.now() + 60_000 }), ['cloud-pro', 'apple'], 'a limited private cloud is not asked');
    assert.deepEqual(await chartOf({ proAvailable: false }), ['pcc', 'apple'], 'Cloud Pro not set up is not asked');
    assert.deepEqual(await chartOf({ pccAvailable: false }), ['cloud-pro', 'apple'], 'a private cloud that is down is not asked');
    assert.deepEqual(await chartOf({ cloudAllowed: false }), ['apple'], 'zero egress: Apple on device only');
    assert.deepEqual(await chartOf({ setting: 'qwen' }), ['apple'], 'Qwen in the seat: Apple writes the search');
  } finally { setQueryWriterChain(null); }
});

/* ── the deep seat says its window is closed ── */
const ctx = (routes: Array<Record<string, unknown>>, said: string[]): TaiResponderContext => ({ onRoute: r => routes.push(r as Record<string, unknown>), onText: t => said.push(t) } as TaiResponderContext);
const windowClosed = (): Error => Object.assign(new Error("Model 'pcc' is unavailable: Private Cloud Compute is not available in this context."), { code: 'not-in-this-context' });
await provesAsync({ ...C, id: 'v6887.s3.f5.a_closed_terminal_window_is_said_as_that_and_cloud_pro_answers', sourceRef: 'brains/deepSeat.ts cannot (window-closed), respond catch ← qwenResponder error code' }, async () => {
  assert.equal(switchLine('cloud-pro', 'window-closed' as never, null), "Apple's private cloud needs its own Terminal window, which isn't open; LocAI is reopening it, so Cloud Pro is answering.");
  assert.match(askLine('window-closed' as never, null, { cloudProTried: true, retry: true }), /needs its own Terminal window, which isn't open; LocAI is reopening it/);
  const pcc = { ...stand('pcc'), async respond() { throw windowClosed(); } } as TaiResponder, calls: string[] = [];
  const pro = { ...stand('pro'), async respond(_t: string, c: TaiResponderContext) { calls.push('pro'); c.onText?.('pro says hi'); return 'pro says hi'; } } as TaiResponder;
  const seat = createDeepSeat({ pcc, qwen: stand('qwen'), cloudPro: pro, apple: stand('apple'), setting: () => 'pcc', fallback: () => 'cloud-pro-ask', limit: async () => null, cloudAllowed: () => true, offer: () => undefined } as never);
  try {
    const routes: Array<Record<string, unknown>> = [], said: string[] = [];
    const out = await seat.respond('Why is my mix muddy?', ctx(routes, said));
    assert.match(out, /^Apple's private cloud needs its own Terminal window, which isn't open; LocAI is reopening it, so Cloud Pro is answering\. pro says hi$/);
    assert.ok(routes.some(r => r.deepBrain === 'cloud-pro' && r.deepWhy === 'window-closed'), 'the route says why, never "pcc-error"');
    assert.ok(!routes.some(r => r.deepWhy === 'pcc-error'));
    // an ordinary failure is still an ordinary failure
    const plain = createDeepSeat({ pcc: { ...stand('pcc'), async respond() { throw new Error('http-500'); } } as TaiResponder, qwen: stand('qwen'), cloudPro: pro, apple: stand('apple'), setting: () => 'pcc', fallback: () => 'cloud-pro-ask', limit: async () => null, cloudAllowed: () => true, offer: () => undefined } as never);
    const r2: Array<Record<string, unknown>> = []; await plain.respond('Why?', ctx(r2, []));
    assert.ok(r2.some(r => r.deepWhy === 'pcc-error'));
  } finally { setQueryWriterChain(null); }
});

/* ── webLookup: no writer, no search ── */
const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status, headers: { 'Content-Type': 'application/json' } });
/** A launcher whose every writer fails, and whose web search finds nothing, counting what was searched. */
function emptyWorld(opt: { found?: boolean } = {}) {
  const searches: string[] = [];
  const fetcher = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const path = String(input);
    if (path.endsWith('/tai/native/consent')) return json({ capabilities: [{ id: 'browser-read', armed: true }], log: [] });
    if (path.endsWith('/web/search')) { searches.push(String(JSON.parse(String(init?.body)).query)); return json({ ok: true, engine: 'fixture', query: 'q', results: opt.found ? [{ title: 'A page', url: 'https://example.org/a', snippet: 's' }] : [], attempts: [], ms: 1 }); }
    if (path.endsWith('/web/fetch')) return json({ docs: [], ms: 1 });
    if (path.endsWith('/tai/pcc/chat')) return json({ code: 'unavailable' }, 503);
    if (path.endsWith('/tai/native/invoke')) return json({ code: 'model-unavailable' }, 503);
    return json({}, 404);
  }) as typeof fetch;
  return { searches, fetcher };
}
async function freshTurn(w: ReturnType<typeof emptyWorld>, text: string, decision: Record<string, unknown>, history: TaiTurnV1[] = []) {
  forgetWebDocsForTests(); setNativeTransportForTests(w.fetcher);
  const realFetch = globalThis.fetch; globalThis.fetch = w.fetcher;
  try {
    const seen: TaiResponderContext[] = [], routes: TaiTurnRoute[] = [], said: string[] = [], reports: string[] = [];
    const brain = { source: 'qwen-local', label: 'q', respond: async (_t: string, c: TaiResponderContext) => { seen.push(c); return 'model'; } } as unknown as TaiResponder;
    await withWebLookup(brain).respond(text, { turnIndex: 1, sessionId: 'f6', history, currentTurnId: 'cur', onText: (t: string) => said.push(t), onRoute: (r: TaiTurnRoute) => routes.push(r) } as TaiResponderContext);
    const out = await seen.at(-1)!.freshLookup!(decision as never, (x: string) => reports.push(x));
    return { out, routes, said, reports, route: Object.assign({}, ...routes) as Record<string, any> };
  } finally { setNativeTransportForTests(null); globalThis.fetch = realFetch; }
}
await provesAsync({ ...C, id: 'v6887.s3.f6.no_writer_searches_nothing_and_a_fresh_turn_says_it_could_not_look', sourceRef: 'webLookup.ts freshLookup (COULD_NOT_LOOK_LINE)' }, async () => {
  assert.equal(COULD_NOT_LOOK_LINE, "I couldn't look that up just now.");
  const w = emptyWorld();
  const fresh = await freshTurn(w, 'Yes, please look that up for me', { needsFreshInformation: true });
  assert.deepEqual(w.searches, [], 'his sentence as heard is never searched');
  assert.equal(fresh.out, COULD_NOT_LOOK_LINE); assert.ok(fresh.said.includes(COULD_NOT_LOOK_LINE), 'and she says it'); assert.deepEqual(fresh.reports, ['no-query']);
  assert.deepEqual(fresh.route.host, { kind: 'status', whole: true }, 'LocAI\'s own line, host-marked and whole');
  assert.equal(fresh.route.query.used, 'none'); assert.ok(['late', 'failed', 'unusable'].includes(fresh.route.query.outcome)); assert.ok(Array.isArray(fresh.route.query.tried) && fresh.route.query.tried.includes('apple'), 'the route says who was asked, Apple last');
  const notFresh = await freshTurn(w, 'Yes, please look that up for me', { needsFreshInformation: false });
  assert.equal(notFresh.out, null, 'a turn that was not fresh gets no line'); assert.deepEqual(w.searches, []);
});

await provesAsync({ ...C, id: 'v6887.s3.f6.a_lookup_that_found_nothing_is_noted_for_the_answering_brain', sourceRef: 'webLookup.ts withWebLookup (noteSearched on nothing-found)' }, async () => {
  resetSearchedNowForTests();
  const searches: string[] = [];
  const fetcher = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const path = String(input);
    if (path.endsWith('/tai/native/consent')) return json({ capabilities: [{ id: 'browser-read', armed: true }], log: [] });
    if (path.endsWith('/web/search')) { searches.push(String(JSON.parse(String(init?.body)).query)); return json({ ok: true, engine: 'fixture', query: 'q', results: [], attempts: [], ms: 1 }); }
    if (path.endsWith('/tai/pcc/chat')) return new Response(`${JSON.stringify({ type: 'text', text: 'SEARCH: lumen bridge flowers' })}\n${JSON.stringify({ type: 'done' })}\n`, { status: 200, headers: { 'Content-Type': 'application/x-ndjson' } });
    return json({}, 404);
  }) as typeof fetch;
  const out = await freshTurn({ searches, fetcher }, 'Are there flowers on the lumen bridge?', { needsFreshInformation: true });
  assert.deepEqual(searches, ['lumen bridge flowers'], 'the writer\'s words were searched');
  assert.deepEqual(searchedNothing('cur', []), { query: 'lumen bridge flowers', found: false }, 'a search that found nothing is noted under this turn');
  assert.ok(out.out === null || typeof out.out === 'string');
  resetSearchedNowForTests();
});

/* ── searchedNow ── */
const her = (id: string, route?: unknown): TaiTurnV1 => ({ id, role: 'assistant', text: 'ok', route } as unknown as TaiTurnV1);
const hisTurn = (id: string): TaiTurnV1 => ({ id, role: 'user', text: 'hi' } as unknown as TaiTurnV1);
proves({ ...C, id: 'v6887.s3.f6.a_search_that_found_nothing_is_told_as_data_this_turn_or_in_her_last_three_replies', sourceRef: 'browser/searchedNow.ts + qwenResponder.ts qwenTurnNote(searched)' }, () => {
  resetSearchedNowForTests();
  assert.equal(searchedNothing('t1', []), null, 'nothing searched, nothing said');
  noteSearched('t1', { query: 'lumen bridge flowers', found: false });
  assert.deepEqual(searchedNothing('t1', []), { query: 'lumen bridge flowers', found: false }, 'this turn\'s search that found nothing');
  assert.equal(searchedNothing('t2', []), null, 'another turn is not told');
  noteSearched('t3', { query: 'a found one', found: true }); assert.equal(searchedNothing('t3', []), null, 'a search that found pages is not "nothing found"');
  noteSearched(undefined, { query: 'x', found: false });
  const history = [hisTurn('u1'), her('a1', { lookup: { query: 'old words', source: 'written', followUp: false }, intent: 'unknown' }), hisTurn('u2'), her('a2'), hisTurn('u3'), her('a3'), hisTurn('u4')];
  assert.deepEqual(lastSearchOf(history, 'u4'), { query: 'old words', found: false }); assert.deepEqual(searchedNothing('t9', history), { query: 'old words', found: false }, 'three replies back is still told');
  const older = [...history.slice(0, 6), hisTurn('u4'), her('a4'), hisTurn('u5')];
  assert.equal(searchedNothing('t9', older), null, 'four replies back is not');
  const found = [hisTurn('u1'), her('a1', { intent: 'web', lookup: { query: 'good', source: 'written', followUp: false }, webLookup: { sources: [{}] } }), hisTurn('u2')];
  assert.equal(searchedNothing('t9', found), null, 'a search that found pages is not told as nothing');
  const line = searchedNothingLine({ query: 'lumen bridge flowers', found: false });
  assert.match(line, /^LocAI searched the web just now for "lumen bridge flowers" and found nothing she could use there\./); assert.match(line, /offering to make it again would repeat it/);
  const note = qwenTurnNote({ now: 'It is a made-up time.', searched: line });
  assert.ok(note.includes(line), 'the turn note carries it'); assert.ok(!qwenTurnNote({ now: 'It is a made-up time.' }).includes('searched the web'), 'and only when it was given');
  resetSearchedNowForTests();
});

(globalThis as { setTimeout: unknown }).setTimeout = realSetTimeout;
finishEvidenceSuite('v6887-s3-writer-chain');
