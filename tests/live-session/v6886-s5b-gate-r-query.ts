// v6.8.8.6 session 5B, Gate R item R4 (evidence): one way to decide what to search for.
// Real modules: browser/queryWriter.ts (the pure parts; writeQuery with a scripted ask, a stepped clock and an abort), webLookup.ts
// (searchExchangeOf; the real freshLookup and the explicit "search for X" path through withWebLookup), hybridBrain.ts (the exchange
// search before the `resume` request is read, "try again" after a search) around the real withWebLookup with stubbed seats and a
// scripted decision, qwenResponder.ts qwenTurnNote with router/conversation.ts NO_LATER_LINE. The query writer is Apple's typed call
// (schema TaiSearchQuery), answered by a scripted launcher; the web is the same launcher (every search answered at once, no page loads).
// The real Apple writer and the private cloud one are measured by route-1 on Ty's Mac, not here. Made-up data only; no test reads
// today's date; the writer's bound is shortened by the test (the setTimeout shim below), never waited on. $0, no network.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { existsSync, readFileSync } from 'node:fs';
import { QUERY_WRITERS, LIVE_QUERY_WRITER, QUERY_WRITER_MS, QUERY_INSTRUCTIONS, QUERY_SCHEMA, QUERY_PCC_FORMAT, QUERY_ASKS, queryPrompt, writtenOf, pccLineValues, writeQuery, type QueryAsk, type SearchExchange } from '../../src/utils/tai/browser/queryWriter';
import { withWebLookup, searchExchangeOf, setWebEmbedderForTests, forgetWebDocsForTests } from '../../src/utils/tai/browser/webLookup';
import { setNativeTransportForTests } from '../../src/utils/tai/nativeClient';
import { createHybridBrain } from '../../src/utils/tai/brains/hybridBrain';
import { createTypedRouter, type Decide, type Facts } from '../../src/utils/tai/router/router';
import { NO_LATER_LINE, QWEN_CURRENT_FACTS_LINE } from '../../src/utils/tai/router/conversation';
import { qwenTurnNote } from '../../src/utils/tai/qwenResponder';
import type { TaiResponder, TaiResponderContext } from '../../src/utils/tai/responder';
import type { TaiTurnRoute, TaiTurnV1 } from '../../src/utils/tai/sessionProtocol';
import { proves, provesAsync, finishEvidenceSuite } from '../support/evidence';

const C = { claim: undefined as never, evidence: 'production-behavior' as const };
const realSetTimeout = globalThis.setTimeout;
// The writer's bound (QUERY_WRITER_MS, 2500) is shortened to a few ms wherever the real freshLookup runs it; its value is asserted below.
(globalThis as { setTimeout: unknown }).setTimeout = ((f: () => void, ms?: number, ...a: unknown[]) => realSetTimeout(f, ms === QUERY_WRITER_MS ? 5 : ms, ...a)) as typeof setTimeout;
const settle = (ms = 30) => new Promise<void>(r => realSetTimeout(r, ms));
setWebEmbedderForTests(null);

const aborted = (): AbortSignal => AbortSignal.abort();

/* ── queryWriter.ts: the pure parts ── */
proves({ ...C, id: 'v6886.s5b.r4_the_writers_the_live_one_and_the_bound', sourceRef: 'browser/queryWriter.ts QUERY_WRITERS, LIVE_QUERY_WRITER, QUERY_WRITER_MS, QUERY_ASKS' }, () => {
  assert.deepEqual([...QUERY_WRITERS], ['apple', 'pcc'], 'two candidates, the ones route-1 measures');
  assert.ok(QUERY_WRITERS.includes(LIVE_QUERY_WRITER), 'the live writer is one of the candidates'); assert.equal(LIVE_QUERY_WRITER, 'apple');
  assert.equal(QUERY_WRITER_MS, 2500, 'a late writer means his words as heard after 2.5 s');
  assert.deepEqual(Object.keys(QUERY_ASKS).sort(), ['apple', 'pcc'], 'each candidate has its ask');
  assert.deepEqual(QUERY_SCHEMA.fields.map(f => f.name), ['search', 'query']); assert.equal(QUERY_SCHEMA.name, 'TaiSearchQuery');
  assert.match(QUERY_PCC_FORMAT, /SEARCH:/); assert.match(QUERY_PCC_FORMAT, /NO SEARCH/);
  assert.match(QUERY_INSTRUCTIONS, /yes to her offer/, 'the writer is told what a yes to her offer means'); assert.match(QUERY_INSTRUCTIONS, /try again|trying again|ask(ing)? her to try again/i, 'and what asking her to try again means');
});
proves({ ...C, id: 'v6886.s5b.r4_queryPrompt_is_the_exchange_then_his_message', sourceRef: 'browser/queryWriter.ts queryPrompt' }, () => {
  const ex: SearchExchange = { hisLast: 'Which flour do bakers use?', herLast: 'Bread flour, mostly. Want me to look up which brands they like?', lastSearch: { query: 'flour brands bakers', found: false } };
  const p = queryPrompt('Sure, go ahead.', ex);
  assert.ok(p.indexOf('Which flour do bakers use?') < p.indexOf('Want me to look up which brands they like?'), 'his turn before, then her reply');
  assert.ok(p.indexOf('Want me to look up') < p.indexOf('flour brands bakers'), 'then her last search');
  assert.match(p, /found nothing she could use/, 'a search that found nothing says so'); assert.ok(p.endsWith("Ty's message now: Sure, go ahead."), 'his message last');
  assert.match(queryPrompt('x', { lastSearch: { query: 'q', found: true } }), /it found an answer/, 'a search that found something says so');
  assert.equal(queryPrompt('Look up tide tables'), "Ty's message now: Look up tide tables", 'no exchange: his message alone');
  assert.equal(queryPrompt('Look up tide tables', { lastSearch: null }), "Ty's message now: Look up tide tables", 'a null last search adds nothing');
  const long = queryPrompt('m'.repeat(900), { hisLast: 'h'.repeat(900), herLast: 'r'.repeat(900), lastSearch: { query: 'q'.repeat(900), found: true } });
  assert.ok(!long.includes('h'.repeat(401)) && !long.includes('r'.repeat(601)) && !long.includes('q'.repeat(201)) && !long.includes('m'.repeat(601)), 'each part is cut to its bound');
});
proves({ ...C, id: 'v6886.s5b.r4_writtenOf_reads_the_values_the_host_trusts', sourceRef: 'browser/queryWriter.ts writtenOf' }, () => {
  assert.deepEqual(writtenOf({ search: true, query: 'best bread flour brands' }), { search: true, query: 'best bread flour brands' });
  assert.deepEqual(writtenOf({ search: false, query: 'ignored' }), { search: false }, 'no search: the query is ignored');
  assert.deepEqual(writtenOf({ search: true, query: '“bread   flour\nbrands”' }), { search: true, query: 'bread flour brands' }, 'quotes taken off, white space folded');
  assert.deepEqual(writtenOf({ search: true, query: '  bread flour  ' }), { search: true, query: 'bread flour' }, 'outer white space is trimmed');
  for (const bad of [null, undefined, 'search', 7, {}, { query: 'x y' }, { search: 'yes', query: 'x y' }, { search: true }, { search: true, query: '' }, { search: true, query: 'a' }, { search: true, query: 5 }, { search: true, query: 'x'.repeat(201) }])
    assert.equal(writtenOf(bad), null, `${JSON.stringify(bad)?.slice(0, 40)} is unusable`);
  assert.deepEqual(writtenOf({ search: true, query: 'x'.repeat(200) }), { search: true, query: 'x'.repeat(200) }, '200 characters is the limit and is kept');
});
proves({ ...C, id: 'v6886.s5b.r4_pccLineValues_reads_the_private_clouds_one_line', sourceRef: 'browser/queryWriter.ts pccLineValues' }, () => {
  assert.deepEqual(pccLineValues('SEARCH: tide table for the harbour'), { search: true, query: 'tide table for the harbour' });
  assert.deepEqual(pccLineValues('search:tide table'), { search: true, query: 'tide table' }, 'case and the space after the colon do not matter');
  assert.deepEqual(pccLineValues('NO SEARCH'), { search: false }); assert.deepEqual(pccLineValues('no search.'), { search: false });
  assert.deepEqual(pccLineValues('\n\n  SEARCH: first line wins\nNO SEARCH'), { search: true, query: 'first line wins' }, 'the first non-empty line is read');
  for (const bad of ['', '   ', 'Sure, I will search for that', 'SEARCH:', 'SEARCH:   ', null as unknown as string, undefined as unknown as string]) assert.equal(pccLineValues(bad), null, `${JSON.stringify(bad)} is unusable`);
  assert.deepEqual(writtenOf(pccLineValues('SEARCH: tide table')), { search: true, query: 'tide table' });
});

/* ── writeQuery: each outcome, with a stepped clock ── */
await provesAsync({ ...C, id: 'v6886.s5b.r4_writeQuery_search_no_search_failed_and_unusable_with_their_ms', sourceRef: 'browser/queryWriter.ts writeQuery (ask, now)' }, async () => {
  let clock = 1000; const now = () => clock;
  const shown: string[] = [];
  const ask = (reply: unknown | (() => never)): QueryAsk => async (prompt) => { shown.push(prompt); clock += 180; if (typeof reply === 'function') (reply as () => never)(); return reply; };
  const ex: SearchExchange = { herLast: 'Want me to look that up?' };
  const found = await writeQuery('Sure.', ex, { ask: ask({ search: true, query: 'bread flour brands' }), now });
  assert.deepEqual(found, { outcome: 'search', query: 'bread flour brands', ms: 180, by: 'apple' }, 'a search: the written query, the ms the ask took, the default writer');
  assert.deepEqual(shown, [queryPrompt('Sure.', ex)], 'the ask was given the prompt from his message and the exchange');
  clock = 5000; assert.deepEqual(await writeQuery('Thanks.', {}, { ask: ask({ search: false, query: '' }), now, writer: 'pcc' }), { outcome: 'no-search', query: null, ms: 180, by: 'pcc' }, 'no search, by the writer named');
  clock = 5000; const failed = await writeQuery('x', {}, { ask: ask(() => { throw new Error('model down'); }), now });
  assert.deepEqual(failed, { outcome: 'failed', query: null, ms: 180, by: 'apple' }, 'a throwing ask is failed, never thrown');
  clock = 0; assert.equal((await writeQuery('x', {}, { ask: () => Promise.reject(new Error('refused')), now })).outcome, 'failed', 'a rejecting ask is failed');
  for (const bad of [null, { search: true, query: '' }, { search: 'maybe' }, 'SEARCH: flour']) { clock = 0; const r = await writeQuery('x', {}, { ask: ask(bad), now }); assert.deepEqual([r.outcome, r.query], ['unusable', null], `${JSON.stringify(bad)} is unusable`); assert.equal(r.ms, 180); }
  clock = 900; const back = await writeQuery('x', {}, { ask: async () => { clock = 400; return { search: false }; }, now });
  assert.equal(back.ms, 0, 'a clock that went back reports 0 ms, never a negative one');
});
await provesAsync({ ...C, id: 'v6886.s5b.r4_writeQuery_late_at_the_bound_stops_the_ask', sourceRef: 'browser/queryWriter.ts writeQuery (boundMs, abort of the ask)' }, async () => {
  let inner: AbortSignal | undefined, sawAbort = false; let clock = 0; const now = () => clock;
  const hung: QueryAsk = (_p, signal) => new Promise(res => { inner = signal; signal.addEventListener('abort', () => { sawAbort = true; res({ search: true, query: 'too late to matter' }); }); });
  const late = await writeQuery('x', {}, { ask: hung, boundMs: 20, now: () => (clock += 25) });
  assert.equal(late.outcome, 'late', 'an ask that answers only after the bound is late, even when its abort made it answer'); assert.equal(late.query, null, 'a late answer is never used');
  assert.equal(sawAbort, true, 'the ask was told to stop at the bound'); assert.equal(inner?.aborted, true);
  assert.equal(late.ms, 25, 'the ms are the clock between start and the end'); void now;
  // An ask that answers in time is not late even with a bound set
  const quick = await writeQuery('x', {}, { ask: async () => ({ search: true, query: 'in time here' }), boundMs: 500 });
  assert.equal(quick.outcome, 'search'); assert.equal(quick.query, 'in time here');
});
await provesAsync({ ...C, id: 'v6886.s5b.r4_writeQuery_an_aborted_signal_stops_the_ask_and_never_throws', sourceRef: 'browser/queryWriter.ts writeQuery (deps.signal)' }, async () => {
  // aborted before the call: the ask is handed an aborted signal
  let seen: AbortSignal | undefined;
  const r1 = await writeQuery('x', {}, { signal: aborted(), ask: (_p, s) => { seen = s; return new Promise((_res, rej) => { if (s.aborted) rej(new Error('aborted')); }); } });
  assert.equal(seen?.aborted, true, 'the ask saw an aborted signal at once'); assert.equal(r1.outcome, 'failed', 'a stopped ask is failed, and the caller reads its own signal');
  // aborted while the ask runs
  const parent = new AbortController(); let inner: AbortSignal | undefined;
  const p = writeQuery('x', {}, { signal: parent.signal, boundMs: 5000, ask: (_pr, s) => new Promise((_res, rej) => { inner = s; s.addEventListener('abort', () => rej(new Error('aborted'))); }) });
  await settle(5); assert.equal(inner?.aborted, false, 'running'); parent.abort();
  const r2 = await p; assert.equal(inner?.aborted, true, 'the parent signal reached the ask'); assert.equal(r2.outcome, 'failed'); assert.equal(r2.query, null);
});

/* ── searchExchangeOf ── */
const user = (id: string, text: string): TaiTurnV1 => ({ id, role: 'user', source: 'typed', recognizedOn: 'none', text, status: 'final', startedAt: 1, updatedAt: 1, revisions: 0 } as unknown as TaiTurnV1);
const her = (id: string, text: string, route?: Record<string, unknown>, extra: Record<string, unknown> = {}): TaiTurnV1 => ({ id, role: 'assistant', generatedText: text, heardText: text, delivery: 'heard', ...(route ? { route } : {}), ...extra } as unknown as TaiTurnV1);
const SRC = [{ labels: ['W1'], site: 'example.org', title: 'A page', url: 'https://example.org/a' }];
proves({ ...C, id: 'v6886.s5b.r4_searchExchangeOf_his_turn_before_her_reply_and_the_last_search', sourceRef: 'webLookup.ts searchExchangeOf' }, () => {
  const h = [user('u1', 'Tell me about tide tables'), her('a1', 'They list the times of high and low water.'), user('u2', 'Look up the harbour tide table'), her('a2', 'Here is what I found. Want the weekly one?', { intent: 'web', lookup: { query: 'harbour tide table', source: 'written', followUp: false }, webLookup: { sources: SRC } }), user('u3', 'Sure.')];
  const ex = searchExchangeOf(h, 'u3');
  assert.deepEqual(ex, { hisLast: 'Look up the harbour tide table', herLast: 'Here is what I found. Want the weekly one?', lastSearch: { query: 'harbour tide table', found: true } }, 'his turn before this one, her reply to it, and the search with sources');
  assert.deepEqual(searchExchangeOf([], 'u1'), { lastSearch: null }, 'no history: nothing but a null search');
  assert.deepEqual(searchExchangeOf(undefined, 'u1'), { lastSearch: null }, 'no history array at all');
  assert.deepEqual(searchExchangeOf([user('u1', 'Hello there')], 'u9'), { lastSearch: null }, 'no reply of hers yet: no exchange');
  assert.deepEqual(searchExchangeOf(h, undefined), ex, 'with no current id the unanswered last message of his is not an exchange: his turn is the one her last reply answered');
});
proves({ ...C, id: 'v6886.s5b.r4_searchExchangeOf_found_means_the_web_answered_with_sources', sourceRef: 'webLookup.ts searchExchangeOf (found)' }, () => {
  const lk = { query: 'ferry times', source: 'written', followUp: false };
  const foundOf = (route: Record<string, unknown>) => searchExchangeOf([user('u1', 'ferry times?'), her('a1', 'x', route), user('u2', 'again')], 'u2').lastSearch;
  assert.deepEqual(foundOf({ intent: 'web', lookup: lk, webLookup: { sources: SRC } }), { query: 'ferry times', found: true });
  assert.deepEqual(foundOf({ intent: 'web', lookup: lk }), { query: 'ferry times', found: false }, 'a web reply with no sources found nothing she could use');
  assert.deepEqual(foundOf({ intent: 'web', lookup: lk, webLookup: { sources: [] } }), { query: 'ferry times', found: false }, 'an empty source list is not found');
  assert.deepEqual(foundOf({ lookup: lk, webLookup: { sources: SRC } }), { query: 'ferry times', found: false }, 'sources without the web intent do not count');
  assert.deepEqual(foundOf({ intent: 'web', webLookup: { sources: SRC } }), null, 'no lookup record: no search');
  assert.deepEqual(foundOf({ intent: 'web', lookup: { query: 'ferry times', source: 'turn', followUp: true }, webLookup: { sources: SRC } }), null, 'a follow-up over pages already read is not a search');
});
proves({ ...C, id: 'v6886.s5b.r4_searchExchangeOf_looks_back_three_replies_and_skips_follow_ups', sourceRef: 'webLookup.ts searchExchangeOf (the last three replies)' }, () => {
  const searched = her('a1', 'Found it.', { intent: 'web', lookup: { query: 'old search words', source: 'written', followUp: false }, webLookup: { sources: SRC } });
  const plain = (n: number) => [user(`u${n}`, `chat ${n}`), her(`a${n}`, `plain reply ${n}`)];
  const three = [user('u1', 'search it'), searched, ...plain(2), ...plain(3), user('u4', 'now')];   // the search is the third reply back
  assert.equal(searchExchangeOf(three, 'u4').lastSearch?.query, 'old search words', 'three replies back is still read');
  const four = [user('u1', 'search it'), searched, ...plain(2), ...plain(3), ...plain(4), user('u5', 'now')];
  assert.equal(searchExchangeOf(four, 'u5').lastSearch, null, 'four replies back is too old');
  const follow = her('a2', 'From the pages.', { intent: 'web', lookup: { query: 'old search words', source: 'turn', followUp: true } });
  assert.equal(searchExchangeOf([user('u1', 'search it'), searched, user('u2', 'and the second one?'), follow, user('u3', 'now')], 'u3').lastSearch?.query, 'old search words', 'a follow-up reply is skipped for the search it followed');
  const newer = her('a3', 'Nothing found.', { lookup: { query: 'new search words', source: 'written', followUp: false } });
  assert.deepEqual(searchExchangeOf([user('u1', 'search it'), searched, user('u2', 'try another'), newer, user('u3', 'now')], 'u3').lastSearch, { query: 'new search words', found: false }, 'the newest search wins');
});
proves({ ...C, id: 'v6886.s5b.r4_searchExchangeOf_reads_what_he_heard_and_leaves_the_current_turn_out', sourceRef: 'webLookup.ts searchExchangeOf (deliveredText, currentTurnId)' }, () => {
  const cut = her('a1', 'A long answer that was cut', undefined, { delivery: 'interrupted', heardText: 'A long answer' });
  const ex = searchExchangeOf([user('u1', 'Tell me a long one'), cut, user('u2', 'Okay')], 'u2');
  assert.equal(ex.herLast, 'A long answer [interrupted]', 'a reply he heard only part of is read as he heard it');
  const withCurrent = searchExchangeOf([user('u1', 'Tell me'), her('a1', 'Sure thing.'), user('u2', 'Now this'), her('a2', 'In progress')], 'a2');
  assert.equal(withCurrent.herLast, 'Sure thing.', 'the turn being answered is not part of the exchange before it');
  assert.equal(searchExchangeOf([user('u1', 'Tell me'), her('a1', '   '), user('u2', 'x')], 'u2').herLast, undefined, 'a reply with no words is not her last');
});

/* ── the launcher: the writer's typed call and the web, scripted ── */
type WriterSays = Record<string, unknown> | 'fail' | 'hang';
function world(writer: (prompt: string) => WriterSays) {
  const searches: string[] = [], prompts: string[] = [];
  const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
  const fetcher = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const path = String(input);
    if (path.endsWith('/tai/native/consent')) return json({ capabilities: [{ id: 'browser-read', armed: true }], log: [] });
    if (path.endsWith('/web/search')) { const query = String(JSON.parse(String(init?.body)).query); searches.push(query); return json({ ok: true, engine: 'fixture', query, results: [{ title: query, url: `https://example.org/${encodeURIComponent(query)}`, snippet: query }], attempts: [{ engine: 'fixture', code: 'ok', ms: 1, count: 1 }], ms: 1 }); }
    if (path.endsWith('/web/fetch')) { const urls = JSON.parse(String(init?.body)).urls as string[]; return json({ docs: urls.map(url => ({ url, code: 'load-failed' })), ms: 1 }); }
    if (path.endsWith('/tai/native/invoke')) {
      const b = JSON.parse(String(init?.body));
      if (b.module !== 'appleModel' || b.op !== 'decide' || b.args?.schema?.name !== 'TaiSearchQuery') return json({ code: 'not-scripted' }, 404);
      prompts.push(String(b.args.prompt)); const says = writer(String(b.args.prompt));
      if (says === 'fail') return json({ code: 'model-unavailable' }, 503);
      if (says === 'hang') return new Promise<Response>((_res, rej) => init?.signal?.addEventListener('abort', () => rej(Object.assign(new Error('aborted'), { name: 'AbortError' }))));
      return new Response(JSON.stringify({ t: 'result', result: { values: says }, receipt: {} }) + '\n', { status: 200, headers: { 'Content-Type': 'application/x-ndjson' } });
    }
    return json({}, 404);
  }) as typeof fetch;
  return { searches, prompts, fetcher };
}
const SEARCH = (query: string) => ({ search: true, query }), NOTHING = { search: false, query: '' };

/** A web-lookup wrapper over a brain that only keeps the context it was given: `freshLookup` is then called as the hybrid would. */
function lookupRig(w: ReturnType<typeof world>, history: TaiTurnV1[] = []) {
  forgetWebDocsForTests(); setNativeTransportForTests(w.fetcher);
  const seen: TaiResponderContext[] = [];
  const brain = { source: 'qwen-local', label: 'q', respond: async (_t: string, c: TaiResponderContext) => { seen.push(c); return 'model'; } } as unknown as TaiResponder;
  const web = withWebLookup(brain);
  let n = 0;
  const fresh = async (text: string, decision: Record<string, unknown>, o: { signal?: AbortSignal } = {}) => {
    const routes: TaiTurnRoute[] = [], reports: string[] = []; const before = w.searches.length;
    await web.respond(text, { turnIndex: ++n, sessionId: `r4-${n}`, history, currentTurnId: 'cur', onText: () => {}, onRoute: (r: TaiTurnRoute) => routes.push(r), ...(o.signal ? { signal: o.signal } : {}) } as TaiResponderContext);
    const out = await seen.at(-1)!.freshLookup!(decision as never, (x: string) => reports.push(x));
    const route = Object.assign({}, ...routes) as Record<string, any>;
    return { out, reports, route, searched: w.searches.slice(before), lookups: routes.filter(r => r.lookup).map(r => r.lookup) };
  };
  return { fresh, web, seen, done: () => setNativeTransportForTests(null) };
}
const OFFER_HISTORY = [user('u1', 'Which flour do bakers use for bread?'), her('a1', 'Mostly bread flour. Want me to look up which brands bakers like best?')];

/* ── freshLookup ── */
await provesAsync({ ...C, id: 'v6886.s5b.r4_freshLookup_is_asked_only_for_a_fresh_turn_or_an_exchange_turn', sourceRef: 'webLookup.ts freshLookup (needsFreshInformation || fromExchange)' }, async () => {
  const w = world(() => SEARCH('never asked')), r = lookupRig(w, OFFER_HISTORY);
  try {
    const none = await r.fresh('Sure.', {});
    assert.equal(none.out, null); assert.deepEqual(none.reports, [], 'neither fresh nor an exchange turn: nothing reported'); assert.equal(w.prompts.length, 0, 'the writer was not asked'); assert.deepEqual(none.searched, []);
    const notFresh = await r.fresh('Sure.', { needsFreshInformation: false, handUp: undefined });
    assert.equal(notFresh.out, null); assert.equal(w.prompts.length, 0, 'a decision that says not fresh asks no writer');
  } finally { r.done(); }
});
await provesAsync({ ...C, id: 'v6886.s5b.r4_freshLookup_a_written_query_is_the_one_searched_and_the_route_says_so', sourceRef: 'webLookup.ts freshLookup (outcome search → route lookup.source written, query.used written)' }, async () => {
  const w = world(() => SEARCH('best bread flour brands bakers')), r = lookupRig(w, OFFER_HISTORY);
  try {
    const t = await r.fresh('Sure, go ahead.', { fromExchange: true });
    assert.deepEqual(t.searched, ['best bread flour brands bakers'], 'the search was the writer\'s query, never "sure go ahead"');
    assert.equal(t.lookups.length, 1); assert.deepEqual([t.lookups[0].query, t.lookups[0].source, t.lookups[0].followUp], ['best bread flour brands bakers', 'written', false]);
    assert.deepEqual(Object.keys(t.route.query).sort(), ['by', 'ms', 'outcome', 'used']); assert.deepEqual([t.route.query.by, t.route.query.outcome, t.route.query.used], ['apple', 'search', 'written']); assert.ok(Number.isFinite(t.route.query.ms) && t.route.query.ms >= 0);
    assert.ok(w.prompts[0].includes('Which flour do bakers use for bread?') && w.prompts[0].includes('Want me to look up which brands bakers like best?') && w.prompts[0].endsWith("Ty's message now: Sure, go ahead."), 'the writer read his turn before, her offer and his yes');
    const fresh = await r.fresh('which flour should I buy', { needsFreshInformation: true });
    assert.deepEqual(fresh.searched, ['best bread flour brands bakers'], 'a fresh turn is written the same way'); assert.equal(fresh.lookups[0].source, 'written');
  } finally { r.done(); }
});
await provesAsync({ ...C, id: 'v6886.s5b.r4_freshLookup_no_search_on_a_fresh_turn_or_hand_up_searches_his_words_and_on_an_exchange_turn_nothing', sourceRef: 'webLookup.ts freshLookup (no-search: fresh or hand-up → as-heard; fromExchange → report no-query, used none)' }, async () => {
  const w = world(() => NOTHING), r = lookupRig(w, OFFER_HISTORY);
  try {
    for (const decision of [{ needsFreshInformation: true }, { needsFreshInformation: true, handUp: 'qwen' }]) {
      const t = await r.fresh('No thanks, that is fine.', decision);
      assert.equal(t.searched.length, 1, `${JSON.stringify(decision)}: his words as heard are searched`); assert.ok(t.searched[0].startsWith('No thanks, that is fine'), `searched: ${t.searched[0]}`);
      assert.deepEqual([t.route.query.outcome, t.route.query.used], ['no-search', 'as-heard']); assert.equal(t.lookups[0].source, 'as-heard');
    }
    const ex = await r.fresh('No thanks, that is fine.', { fromExchange: true });
    assert.equal(ex.out, null, 'an exchange turn is answered as before'); assert.deepEqual(ex.reports, ['no-query']); assert.deepEqual(ex.searched, [], 'nothing searched, not even his words');
    assert.deepEqual([ex.route.query.outcome, ex.route.query.used], ['no-search', 'none']); assert.equal(ex.lookups.length, 0, 'no lookup record');
  } finally { r.done(); }
});
await provesAsync({ ...C, id: 'v6886.s5b.r4_freshLookup_late_failed_unusable_search_his_words_on_a_fresh_turn_or_hand_up', sourceRef: 'webLookup.ts freshLookup (late / failed / unusable → as-heard)' }, async () => {
  const cases: Array<[string, (p: string) => WriterSays, string]> = [['late', () => 'hang', 'late'], ['failed', () => 'fail', 'failed'], ['unusable', () => ({ search: true, query: '' }), 'unusable']];
  for (const [label, writer, outcome] of cases) {
    const w = world(writer), r = lookupRig(w, []);
    try {
      const fresh = await r.fresh('Which flour is best for sourdough bread?', { needsFreshInformation: true });
      assert.deepEqual(fresh.searched, ['Which flour is best for sourdough bread'], `${label}: his words as heard (the question mark off), on a fresh turn`);
      assert.deepEqual([fresh.lookups[0].source, fresh.route.query.outcome, fresh.route.query.used], ['as-heard', outcome, 'as-heard']);
      const handUp = await r.fresh('Which flour is best for rye bread?', { needsFreshInformation: true, handUp: 'apple' });
      assert.deepEqual(handUp.searched, ['Which flour is best for rye bread'], `${label}: his words as heard on a hand-up`); assert.equal(handUp.lookups[0].source, 'as-heard');
    } finally { r.done(); }
  }
});
await provesAsync({ ...C, id: 'v6886.s5b.r4_freshLookup_an_exchange_turn_with_no_usable_query_searches_nothing', sourceRef: 'webLookup.ts freshLookup (fromExchange, late/failed/unusable → report no-query, used none)' }, async () => {
  for (const [label, writer] of [['late', () => 'hang'], ['failed', () => 'fail'], ['unusable', () => ({ search: true, query: 'x' })]] as Array<[string, (p: string) => WriterSays]>) {
    const w = world(writer), r = lookupRig(w, OFFER_HISTORY);
    try {
      const t = await r.fresh('Sure, go ahead.', { fromExchange: true });
      assert.deepEqual(t.searched, [], `${label}: his yes is never searched as it stands`); assert.deepEqual(t.reports, ['no-query']); assert.equal(t.out, null);
      assert.equal(t.route.query.used, 'none'); assert.equal(t.lookups.length, 0);
    } finally { r.done(); }
  }
});
await provesAsync({ ...C, id: 'v6886.s5b.r4_freshLookup_a_stopped_turn_searches_nothing', sourceRef: 'webLookup.ts freshLookup (context.signal aborted → stopped)' }, async () => {
  const w = world(() => SEARCH('would have been searched')), r = lookupRig(w, OFFER_HISTORY);
  try {
    const stop = new AbortController(); stop.abort();
    const t = await r.fresh('Sure, go ahead.', { fromExchange: true }, { signal: stop.signal });
    assert.deepEqual(t.searched, [], 'no search on an aborted turn'); assert.deepEqual(t.reports, ['stopped']); assert.equal(t.out, null);
  } finally { r.done(); }
});
await provesAsync({ ...C, id: 'v6886.s5b.r4_an_explicit_search_for_x_goes_through_the_writer_and_falls_back_to_his_words', sourceRef: 'webLookup.ts withWebLookup explicit path (writeQuery, fallback explicit)' }, async () => {
  const ask = async (writer: (p: string) => WriterSays, text: string) => {
    const w = world(writer), r = lookupRig(w, []), routes: TaiTurnRoute[] = [];
    try { await r.web.respond(text, { turnIndex: 1, sessionId: 'r4-explicit', history: [], currentTurnId: 'cur', onText: () => {}, onRoute: (x: TaiTurnRoute) => routes.push(x) } as TaiResponderContext); return { w, route: Object.assign({}, ...routes) as Record<string, any> }; }
    finally { r.done(); }
  };
  const written = await ask(() => SEARCH('lumen bridge flowers growing'), 'search the web for lumen bridge flours');
  assert.deepEqual(written.w.searches, ['lumen bridge flowers growing'], 'the writer\'s query replaces the words heard');
  assert.equal(written.route.lookup.source, 'written'); assert.equal(written.route.query.used, 'written'); assert.ok(written.w.prompts[0].endsWith("Ty's message now: search the web for lumen bridge flours"), 'the writer read his whole message');
  for (const [label, writer] of [['failed', () => 'fail'], ['late', () => 'hang'], ['no-search', () => NOTHING]] as Array<[string, (p: string) => WriterSays]>) {
    const t = await ask(writer, 'search the web for lumen bridge flowers');
    assert.deepEqual(t.w.searches, ['lumen bridge flowers'], `${label}: the words after his lead-in, as heard`); assert.equal(t.route.lookup.source, 'as-heard'); assert.equal(t.route.query.used, 'as-heard');
  }
});

/* ── the hybrid brain, around the real withWebLookup ── */
const BASE = { intent: 'unknown', fast_lane_ok: false, needs_fresh_information: false, reasoning_depth: 'moderate', needs_frontier: false };
type Vals = typeof BASE & { continues_topic?: boolean; request?: string };
const FRESH: Vals = { ...BASE, intent: 'news', needs_fresh_information: true, reasoning_depth: 'light' };
const LIGHT: Vals = { ...BASE, intent: 'quick-fact', fast_lane_ok: true, reasoning_depth: 'light' };
const AUTO = () => ({ preference: 'automatic', windowBasis: 'runtime-reported' }) as never;
interface Seat { respond?: (t: string) => string }
function hybridRig(o: { writer: (prompt: string) => WriterSays; decide: (text: string, exchange: unknown) => Vals; reply: (text: string, seat: 'apple' | 'qwen') => string; noLookup?: boolean }) {
  const w = world(o.writer); setNativeTransportForTests(w.fetcher); forgetWebDocsForTests();
  const asked: Array<{ seat: 'apple' | 'qwen'; text: string; ctx: TaiResponderContext }> = [];
  const decide: Decide = async (prompt, _s, _d, _h, exchange) => { const { continues_topic: _c, request: _r, ...v } = o.decide(prompt, exchange ?? null) as Record<string, unknown>; return { values: v, ms: 4 } as never; };
  const facts: Facts = async (prompt, _s, exchange) => { const v = o.decide(prompt, exchange ?? null) as Vals; return { values: { request: v.request ?? 'none', ...(exchange && v.continues_topic !== undefined ? { continues_topic: v.continues_topic } : {}) }, ms: 3 }; };
  const seat = (name: 'apple' | 'qwen') => async (t: string, c: TaiResponderContext) => { asked.push({ seat: name, text: t, ctx: c }); const a = o.reply(t, name); c.onText?.(a); return a; };
  const apple = { prepare: async () => {}, prewarm: async () => {}, close: async () => {}, offeredToolNames: () => [], summarize: async () => ({ summary: '', ms: 0 }), lastReplyRef: () => null, discardReply: () => {}, respond: seat('apple') };
  const qwen = { source: 'qwen-local', label: 'q', streaming: true, model: { requested: 'q', resolved: 'q' }, prepare: async () => {}, respond: seat('qwen') };
  const hybrid = createHybridBrain({ qwen: qwen as never, apple: apple as never, route: createTypedRouter({ decide, facts, rules: async () => ({ rules: [] }) as never, record: () => {} }),
    hub: null, localBrain: AUTO, qwenHeadStart: () => false, assists: false, decisionHoldMs: 0, lateDecisionCapMs: 0, errand: null, errandArmed: () => false, aboutHim: async () => null });
  const responder = o.noLookup ? (hybrid as unknown as TaiResponder) : withWebLookup(hybrid as unknown as TaiResponder);
  const history: TaiTurnV1[] = []; let n = 0;
  const ask = async (text: string) => {
    const id = `u${++n}`, routes: Array<Record<string, any>> = [], before = w.searches.length, askedBefore = asked.length;
    const out = await responder.respond(text, { turnIndex: n, history: [...history], currentTurnId: id, sessionId: 'r4-hybrid', origin: 'active-speech', onRoute: (r: never) => { routes.push(r); }, onText: () => {} } as never);
    const route = Object.assign({}, ...routes) as Record<string, any>;
    history.push({ id, role: 'user', source: 'typed', recognizedOn: 'none', text, status: 'final', startedAt: n * 1000, updatedAt: n * 1000, revisions: 0 } as TaiTurnV1, { id: `a${n}`, role: 'assistant', generatedText: out, heardText: out, delivery: 'heard', route } as never);
    await settle(10);
    return { out, route, searched: w.searches.slice(before), seats: asked.slice(askedBefore) };
  };
  return { ask, w, asked, ready: () => hybrid.prepare!(new AbortController().signal), done: () => setNativeTransportForTests(null) };
}
const BREAD_Q = 'I want to bake bread this weekend. Which flour should I use?';
const OFFER = 'Bread flour is the usual pick for a chewy loaf. Want me to look up which brands bakers like best?';
const GO = 'Sure, go ahead.';
const bakers = (prompt: string): WriterSays => (prompt.endsWith(`Ty's message now: ${GO}`) && prompt.includes('Want me to look up which brands') ? SEARCH('flour brands bakers like best') : NOTHING);

await provesAsync({ ...C, id: 'v6886.s5b.r4_sure_go_ahead_after_her_offer_searches_what_she_offered_even_read_as_resume', sourceRef: 'hybridBrain.ts exchange search before resume (answersHer → freshLookup({ fromExchange })), webLookup.ts freshLookup' }, async () => {
  // Ty's tai-mxc8s1ad: the decision reads his yes as request `resume` with nothing unheard; no offer was ever recorded for the deep seat's own question.
  const r = hybridRig({ writer: bakers, decide: (t, ex) => (t === BREAD_Q ? LIGHT : { ...BASE, request: 'resume', ...(ex ? { continues_topic: true } : {}) }), reply: t => (t === BREAD_Q ? OFFER : 'Happy to help with the loaf.') });
  try {
    await r.ready();
    const first = await r.ask(BREAD_Q); assert.equal(first.out, OFFER); assert.deepEqual(first.searched, [], 'the question was answered, no search');
    const yes = await r.ask(GO);
    assert.deepEqual(yes.searched, ['flour brands bakers like best'], 'his yes searched what she offered (the writer\'s query), not nothing and not "sure go ahead"');
    assert.deepEqual([yes.route.lookup?.query, yes.route.lookup?.source], ['flour brands bakers like best', 'written']); assert.deepEqual([yes.route.query?.outcome, yes.route.query?.used], ['search', 'written']);
    assert.equal(r.w.prompts.length, 1, 'the writer was asked once on this turn: the later fresh and hand-up lookups were not asked again (webAsked)');
    assert.equal(yes.route.offerAccepted, undefined, 'no offer record any more'); assert.equal(yes.route.offer, undefined);
    assert.ok(yes.seats.every(s => s.text === GO) || yes.seats.length === 0, 'if a seat answered after the pages gave nothing, it was given his own words');
  } finally { r.done(); }
});
await provesAsync({ ...C, id: 'v6886.s5b.r4_a_no_to_her_offer_asks_the_writer_once_says_no_search_and_is_answered_as_before', sourceRef: 'hybridBrain.ts exchange search (no-search → continues as any turn, webAsked)' }, async () => {
  const NO = 'No thanks, that is enough.';
  const r = hybridRig({ writer: bakers, decide: (t, ex) => (t === BREAD_Q ? LIGHT : { ...LIGHT, ...(ex ? { continues_topic: false } : {}) }), reply: t => (t === BREAD_Q ? OFFER : 'Alright, enjoy the baking.') });
  try {
    await r.ready(); await r.ask(BREAD_Q);
    const no = await r.ask(NO);
    assert.equal(r.w.prompts.length, 1, 'the writer read his no with her offer'); assert.ok(r.w.prompts[0].includes('Want me to look up which brands') && r.w.prompts[0].endsWith(`Ty's message now: ${NO}`));
    assert.deepEqual(no.searched, [], 'nothing was searched'); assert.equal(no.out, 'Alright, enjoy the baking.', 'a seat answered it as any turn'); assert.equal(no.seats.length, 1);
    assert.deepEqual([no.route.query?.outcome, no.route.query?.used], ['no-search', 'none']);
  } finally { r.done(); }
});
await provesAsync({ ...C, id: 'v6886.s5b.r4_a_turn_after_a_plain_reply_asks_the_writer_nothing', sourceRef: 'hybridBrain.ts exchange search is only after a reply that asked him or after a search' }, async () => {
  const r = hybridRig({ writer: () => SEARCH('must never be asked'), decide: () => LIGHT, reply: () => 'A plain statement, nothing asked.' });
  try {
    await r.ready(); await r.ask('Tell me something about bread.');
    const t = await r.ask('Okay, thanks.');
    assert.equal(r.w.prompts.length, 0, 'no question of hers and no search before: the writer is not asked'); assert.deepEqual(t.searched, []); assert.equal(t.out, 'A plain statement, nothing asked.');
  } finally { r.done(); }
});
await provesAsync({ ...C, id: 'v6886.s5b.r4_try_again_after_a_failed_search_asks_the_writer_with_last_search_found_false', sourceRef: 'hybridBrain.ts afterSearch → freshLookup({ fromExchange }); webLookup.ts searchExchangeOf lastSearch' }, async () => {
  const BRIDGE = 'Look up the opening hours of the Lumen Bridge.', AGAIN = "That didn't work. Can you try again?";
  const writer = (p: string): WriterSays => (p.endsWith(`Ty's message now: ${BRIDGE}`) ? SEARCH('lumen bridge opening hours')
    : p.endsWith(`Ty's message now: ${AGAIN}`) && p.includes('"lumen bridge opening hours"') && p.includes('found nothing she could use') ? SEARCH('lumen bridge visiting times schedule') : NOTHING);
  const r = hybridRig({ writer, decide: t => (t === BRIDGE ? FRESH : { ...BASE, intent: 'unknown' }), reply: t => (t === BRIDGE ? 'I could not find anything on that.' : 'I will try to help.') });
  try {
    await r.ready();
    const first = await r.ask(BRIDGE);
    assert.deepEqual(first.searched, ['lumen bridge opening hours'], 'the first turn searched what the writer wrote'); assert.equal(first.route.webLookup, undefined, 'the pages gave no sources: it found nothing');
    const again = await r.ask(AGAIN);
    assert.equal(r.w.prompts.length, 2); assert.match(r.w.prompts[1], /Her last web search: "lumen bridge opening hours" \(it found nothing she could use\)/, 'the writer was told the last search and that it found nothing');
    assert.ok(r.w.prompts[1].includes(BRIDGE) && r.w.prompts[1].includes('none of the pages would load'), `with his request and her reply (the host's own line when no page loaded): ${r.w.prompts[1]}`);
    assert.deepEqual(again.searched, ['lumen bridge visiting times schedule'], 'the retry searched the same subject worded better, not "That didn\'t work"');
    assert.ok(!again.searched.some(q => /didn.t work/i.test(q)));
  } finally { r.done(); }
});
await provesAsync({ ...C, id: 'v6886.s5b.r4_a_seat_not_offered_the_hand_up_carries_noLaterLine_and_one_offered_it_does_not', sourceRef: 'hybridBrain.ts askQwen (noLaterLine) / qwenExit (currentFactsExit)' }, async () => {
  const DEEP: Vals = { ...BASE, intent: 'reasoning', reasoning_depth: 'deep' };
  // No lookup to offer (no web wrapper): the deep seat is not offered the hand-up and is told nothing runs after its reply
  const none = hybridRig({ writer: () => NOTHING, decide: () => DEEP, reply: () => 'A considered answer.', noLookup: true });
  try {
    await none.ready(); const t = await none.ask('Explain how a sourdough starter works, step by step.');
    const q = t.seats.filter(s => s.seat === 'qwen'); assert.equal(q.length, 1, 'the deep seat answered');
    assert.equal(q[0].ctx.noLaterLine, true, 'not offered the hand-up: told nothing runs after'); assert.equal(q[0].ctx.currentFactsExit, undefined, 'and not given the hand-up line');
  } finally { none.done(); }
  // A lookup is available and the decision wants fresh facts: the deep seat is offered the hand-up and is not told that
  const offered = hybridRig({ writer: () => NOTHING, decide: () => ({ ...DEEP, needs_fresh_information: false, intent: 'reasoning' }), reply: () => 'A considered answer.' });
  try {
    await offered.ready(); const t = await offered.ask('Explain how a sourdough starter works, step by step.');
    const q = t.seats.filter(s => s.seat === 'qwen'); assert.equal(q.length, 1);
    assert.equal(q[0].ctx.currentFactsExit === true || q[0].ctx.noLaterLine === true, true, 'one of the two lines is on the deep seat\'s context');
    assert.equal(q[0].ctx.currentFactsExit === true && q[0].ctx.noLaterLine === true, false, 'never both');
  } finally { offered.done(); }
});

/* ── qwenTurnNote: the line ── */
proves({ ...C, id: 'v6886.s5b.r4_qwenTurnNote_carries_NO_LATER_LINE_only_when_no_later_and_no_current_facts', sourceRef: 'qwenResponder.ts qwenTurnNote (noLater, currentFacts); router/conversation.ts NO_LATER_LINE' }, () => {
  const note = (p: Record<string, unknown>) => qwenTurnNote({ now: 'It is a made-up moment.', ...p } as never);
  assert.ok(note({ noLater: true }).includes(NO_LATER_LINE), 'a turn not offered the hand-up is told nothing runs after its reply');
  assert.ok(!note({}).includes(NO_LATER_LINE), 'no flag, no line'); assert.ok(!note({ noLater: false }).includes(NO_LATER_LINE));
  const both = note({ noLater: true, currentFacts: true });
  assert.ok(both.includes(QWEN_CURRENT_FACTS_LINE) && !both.includes(NO_LATER_LINE), 'a turn that may hand up gets the hand-up line and never this one (they contradict)');
  assert.ok(note({ currentFacts: true }).includes(QWEN_CURRENT_FACTS_LINE) && !note({ currentFacts: true }).includes(NO_LATER_LINE));
  assert.match(NO_LATER_LINE, /cannot search the web/); assert.match(NO_LATER_LINE, /never say you will look something up/, 'the line says what not to promise');
  assert.notEqual(NO_LATER_LINE, QWEN_CURRENT_FACTS_LINE);
});

/* ── the retired code is gone ── */
proves({ ...C, evidence: 'source-static', id: 'v6886.s5b.r4_the_heard_word_check_and_the_offer_state_no_longer_exist', sourceRef: 'browser/heardWord.ts deleted; webLookup.ts and hybridBrain.ts no longer carry it' }, () => {
  assert.equal(existsSync('src/utils/tai/browser/heardWord.ts'), false, 'heardWord.ts is deleted');
  assert.equal(existsSync('src/utils/tai/browser/queryWriter.ts'), true, 'queryWriter.ts replaces it');
  const code = (f: string) => readFileSync(f, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');   // comments say what was retired; only code is read
  const web = code('src/utils/tai/browser/webLookup.ts'), hybrid = code('src/utils/tai/brains/hybridBrain.ts');
  for (const gone of ['heardWord', 'runHeardCheck', 'noteHeardNotAsked', 'handUpQuestion', 'HAND_UP_LOOK_BACK_TURNS']) assert.ok(!new RegExp(`\\b${gone}\\b`).test(web), `webLookup.ts code no longer has ${gone}`);
  for (const gone of ['OWN_SUBJECT_WORDS', 'pendingOffer', 'offerOpen', 'yesShaped', 'askedSubject', 'offerAccepted']) assert.ok(!new RegExp(`\\b${gone}\\b`).test(hybrid), `hybridBrain.ts code no longer has ${gone}`);
});

finishEvidenceSuite('v6.8.8.6 session 5B Gate R4 — one query writer: its pure parts and outcomes, the exchange it reads, freshLookup\'s paths, his yes after her offer and "try again" searched, a no answered as before, the deep seat told nothing runs after its reply');
