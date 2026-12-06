// v6.8.8.6 session 4B, Gates W and C4 (evidence).
// W: a misheard word reaches the lookup. Real modules: heardWord.ts (heardFix, applyFix, editDistance, startHeardCheck with a
// scripted check) and webLookup.ts (lookUp and withWebLookup's freshLookup) through the one dispatcher, the native transport
// replaced by a scripted launcher that holds each web.search until the test releases it (so the order of search and check is
// the test's, never a timer's). The real Apple check is not driven here (it is a probe on Ty's Mac).
// C4: she asks which memory. Real modules: usage.ts (noteUsedForNext, usedBefore, openWhich, peekWhich, takeWhich), askWhich.ts
// (whichQuestion, askWhichIfUnclear with a scripted writer and clock) and observer.ts (spied page->store calls, scripted session
// events; the spoken-turn settle is shortened as in v6886-s4-gate-d.ts). Made-up data; no test reads today's date. $0.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { heardFix, applyFix, editDistance, startHeardCheck, HEARD_WORD_MS, HEARD_WORD_SCHEMA, type HeardFix } from '../../src/utils/tai/browser/heardWord';
import { lookUp, withWebLookup, setWebEmbedderForTests } from '../../src/utils/tai/browser/webLookup';
import { setNativeTransportForTests } from '../../src/utils/tai/nativeClient';
import { noteUsedForNext, usedBefore, openWhich, peekWhich, takeWhich, resetWhichForTests, resetRecallsForTests, noteRecall, WHICH_OPEN_MS, type WhichAsk } from '../../src/utils/tai/memory/usage';
import { whichQuestion, askWhichIfUnclear } from '../../src/utils/tai/memory/askWhich';
import { withMemory } from '../../src/utils/tai/memory/withMemory';
import { createMemoryObserver, SPOKEN_TURN_SETTLE_MS } from '../../src/utils/tai/memory/observer';
import { newTaiSession, reduceTaiSession, type TaiSessionEvent, type TaiSessionV1, type TaiTurnRoute } from '../../src/utils/tai/sessionProtocol';
import type { TaiResponder, TaiResponderContext } from '../../src/utils/tai/responder';
import { proves, provesAsync, finishEvidenceSuite } from '../support/evidence';

const C = { claim: undefined as never, evidence: 'production-behavior' as const };
const realSetTimeout = globalThis.setTimeout;
(globalThis as { setTimeout: unknown }).setTimeout = ((f: () => void, ms?: number, ...a: unknown[]) => realSetTimeout(f, ms === SPOKEN_TURN_SETTLE_MS ? 5 : ms, ...a)) as typeof setTimeout;
const settle = () => new Promise<void>(r => realSetTimeout(r, 60));
const until = async (f: () => boolean, label: string, ms = 4000) => { const end = Date.now() + ms; while (!f()) { if (Date.now() > end) throw new Error(`Timed out: ${label}`); await new Promise<void>(r => realSetTimeout(r, 5)); } };
setWebEmbedderForTests(null);

const SENTENCE = 'I want to bake bread this weekend. So which flower should I buy?';
const FIX: HeardFix = { heard: 'flower', meant: 'flour' };

/* ── W: heardFix ── */
proves({ ...C, id: 'v6886.s4b.w_heardFix_accepts_a_near_whole_word_and_refuses_the_rest', sourceRef: 'browser/heardWord.ts heardFix' }, () => {
  const ok = (v: unknown, s = SENTENCE) => heardFix(s, v);
  assert.deepEqual(ok({ misheard: true, heard_word: 'flower', fitting_word: 'flour' }), FIX, 'flower to flour in the bread sentence');
  assert.deepEqual(ok({ misheard: true, heard_word: ' Flower ', fitting_word: ' flour ' }), { heard: 'Flower', meant: 'flour' }, 'trimmed; the case of the sentence match is free');
  assert.equal(ok({ misheard: false, heard_word: 'flower', fitting_word: 'flour' }), null, 'misheard false');
  assert.equal(ok({ heard_word: 'flower', fitting_word: 'flour' }), null, 'misheard absent');
  assert.equal(ok({ misheard: 'true', heard_word: 'flower', fitting_word: 'flour' }), null, 'misheard not a boolean');
  assert.equal(ok(null), null); assert.equal(ok('flower'), null); assert.equal(ok(undefined), null);
  assert.equal(ok({ misheard: true, heard_word: 'tulip', fitting_word: 'flour' }), null, 'the heard word is not in the sentence');
  assert.equal(ok({ misheard: true, heard_word: 'flower', fitting_word: 'Flower' }), null, 'the same word (case aside)');
  assert.equal(ok({ misheard: true, heard_word: 'flower', fitting_word: 'plain flour' }), null, 'a two-word fitting word');
  assert.equal(ok({ misheard: true, heard_word: 'flower', fitting_word: '' }), null, 'an empty fitting word');
  assert.equal(ok({ misheard: true, heard_word: 'flower', fitting_word: 'hammer' }), null, 'an unrelated word: edit distance too big');
  assert.equal(ok({ misheard: true, heard_word: 'bake', fitting_word: 'cooking' }), null, 'too far for a 4-letter word');
  assert.equal(ok({ misheard: true, heard_word: 'bak', fitting_word: 'bake' }, 'Please bak it.')?.meant, 'bake', 'a word of the sentence');
  assert.equal(ok({ misheard: true, heard_word: 'flow', fitting_word: 'flour' }, 'The overflow was here.'), null, 'the heard word only as part of another word');
  assert.equal(ok({ misheard: true, heard_word: 'bread', fitting_word: 'bred' }, 'The flatbread-maker is here.'), null, 'part of a hyphenated word');
  assert.equal(editDistance('flower', 'flour'), 2); assert.equal(editDistance('Flour', 'flour'), 0); assert.equal(editDistance('', 'abc'), 3);
  assert.deepEqual(HEARD_WORD_SCHEMA.fields.map(f => f.name), ['misheard', 'heard_word', 'fitting_word']);
});
proves({ ...C, id: 'v6886.s4b.w_applyFix_replaces_whole_words_everywhere_and_keeps_the_first_letter_case', sourceRef: 'browser/heardWord.ts applyFix' }, () => {
  assert.equal(applyFix('which flower should I buy', FIX), 'which flour should I buy');
  assert.equal(applyFix('Flower prices, and flower types', FIX), 'Flour prices, and flour types', 'every place; a capital stays a capital');
  assert.equal(applyFix('flowers and the flowerpot and a flower.', FIX), 'flowers and the flowerpot and a flour.', 'whole words only');
  assert.equal(applyFix('sun-flower and flower-bed', FIX), 'sun-flower and flower-bed', 'a word inside a hyphenated word is left');
  assert.equal(applyFix('nothing here', FIX), 'nothing here');
  assert.equal(applyFix('FLOWER', FIX), 'Flour', 'the first letter only');
});

/* ── W: startHeardCheck ── */
await provesAsync({ ...C, id: 'v6886.s4b.w_startHeardCheck_fix_late_failed_unusable_and_aborted', sourceRef: 'browser/heardWord.ts startHeardCheck' }, async () => {
  assert.equal(HEARD_WORD_MS, 2500);
  const good = { misheard: true, heard_word: 'flower', fitting_word: 'flour' };
  assert.deepEqual(await startHeardCheck(SENTENCE, undefined, { check: async () => good }), FIX, 'a fix is returned');
  assert.equal(await startHeardCheck(SENTENCE, undefined, { check: async () => ({ misheard: false }) }), null, 'nothing misheard');
  assert.equal(await startHeardCheck(SENTENCE, undefined, { check: async () => ({ misheard: true, heard_word: 'flower', fitting_word: 'hammer' }) }), null, 'unusable');
  assert.equal(await startHeardCheck(SENTENCE, undefined, { check: async () => { throw new Error('model down'); } }), null, 'a throwing check is null, never a rejection');
  assert.equal(await startHeardCheck(SENTENCE, undefined, { check: () => Promise.reject(new Error('x')) }), null);
  // late: the check answers after ms; the bound wins and the check's own signal is aborted
  let sawAbort = false;
  const late = await startHeardCheck(SENTENCE, undefined, { ms: 20, check: (_s, signal) => new Promise(res => { signal.addEventListener('abort', () => { sawAbort = true; }); realSetTimeout(() => res(good), 120); }) });
  assert.equal(late, null, 'a check slower than ms is null'); assert.equal(sawAbort, true, 'and it is told to stop');
  // a late answer after the bound is never used
  await new Promise<void>(r => realSetTimeout(r, 150));
  // parent abort
  const parent = new AbortController(); let inner: AbortSignal | undefined;
  const p = startHeardCheck(SENTENCE, parent.signal, { ms: 5000, check: (_s, signal) => new Promise(res => { inner = signal; signal.addEventListener('abort', () => res(good)); }) });
  parent.abort();
  assert.equal(await p, null, 'the parent signal aborting gives null even when the check answers with a fix'); assert.equal(inner?.aborted, true);
});

/* ── W: lookUp's order of search and check ── */
type Held = { query: string; signal: AbortSignal | undefined; aborted: boolean; release: () => void; settled: boolean };
function scriptedLauncher(decide?: (args: Record<string, any>) => Record<string, unknown> | 'hang') {
  const searches: Held[] = [], fetched: string[][] = [], heardAsks: string[] = [];
  const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
  const fetcher = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const path = String(input);
    if (path.endsWith('/tai/native/consent')) return json({ capabilities: [{ id: 'browser-read', armed: true }], log: [] });
    if (path.endsWith('/web/search')) {
      const query = String(JSON.parse(String(init?.body)).query);
      return new Promise<Response>((resolve, reject) => {
        const h: Held = { query, signal: init?.signal ?? undefined, aborted: false, settled: false, release: () => { if (h.settled) return; h.settled = true; resolve(json({ ok: true, engine: 'fixture', query, results: [{ title: query, url: `https://example.org/${encodeURIComponent(query)}`, snippet: query }], attempts: [{ engine: 'fixture', code: 'ok', ms: 1, count: 1 }], ms: 1 })); } };
        init?.signal?.addEventListener('abort', () => { h.aborted = true; if (!h.settled) { h.settled = true; reject(Object.assign(new Error('aborted'), { name: 'AbortError' })); } });
        searches.push(h);
      });
    }
    if (path.endsWith('/web/fetch')) { const urls = JSON.parse(String(init?.body)).urls as string[]; fetched.push(urls); return json({ docs: urls.map(url => ({ url, code: 'load-failed' })), ms: 1 }); }
    if (path.endsWith('/tai/native/invoke')) {
      const b = JSON.parse(String(init?.body)); if (b.module !== 'appleModel' || b.op !== 'decide' || b.args?.schema?.name !== 'HeardWord') return json({ code: 'not-scripted' }, 404);
      heardAsks.push(String(b.args.prompt)); const out = decide?.(b.args) ?? { misheard: false, heard_word: '', fitting_word: '' };
      if (out === 'hang') return new Promise<Response>((_res, rej) => init?.signal?.addEventListener('abort', () => rej(Object.assign(new Error('aborted'), { name: 'AbortError' }))));
      return new Response(JSON.stringify({ t: 'result', result: { values: out }, receipt: {} }) + '\n', { status: 200, headers: { 'Content-Type': 'application/x-ndjson' } });
    }
    return json({}, 404);
  }) as typeof fetch;
  return { searches, fetched, heardAsks, fetcher };
}
const mkCtx = (extra: Record<string, unknown> = {}) => {
  const routes: Array<Record<string, any>> = [];
  const context = { turnIndex: 1, sessionId: 'wc-web', currentTurnId: 'wt1', onText: () => undefined, onRoute: (r: Record<string, any>) => routes.push(r), ...extra } as unknown as TaiResponderContext;
  return { context, routes };
};
const noBrain = { source: 'qwen-local', label: 'q', respond: async () => 'unused' } as unknown as TaiResponder;
const lookups = (routes: Array<Record<string, any>>) => routes.filter(r => r.lookup).map(r => r.lookup);
const RAW_Q = 'which flower should I buy for bread';

await provesAsync({ ...C, id: 'v6886.s4b.w_lookup_no_fix_one_search_with_the_raw_query_and_never_waits_on_the_check', sourceRef: 'webLookup.ts lookUpTaskInner (heard never resolves)' }, async () => {
  const L = scriptedLauncher(); setNativeTransportForTests(L.fetcher);
  try {
    const m = mkCtx(); let checkSettled = false;
    const heard = new Promise<HeardFix | null>(() => { /* never resolves */ }); void heard.then(() => { checkSettled = true; });
    const run = lookUp(noBrain, SENTENCE, RAW_Q, m.context, { heard });
    await until(() => L.searches.length === 1, 'the raw search started at once');
    assert.equal(L.searches[0].query, RAW_Q); assert.equal(L.searches[0].aborted, false);
    L.searches[0].release();
    const r = await run;   // resolves although the check never does
    assert.equal(checkSettled, false); assert.equal(L.searches.length, 1, 'exactly one search'); assert.equal(L.searches[0].aborted, false, 'the search was not stopped');
    assert.equal(r.outcome, 'nothing-found', 'the scripted pages do not load, so nothing more ran'); assert.equal(L.fetched.length, 1);
    assert.match(L.fetched[0][0], /which%20flower/, 'the pages read were the raw search\'s');
    assert.deepEqual(lookups(m.routes), [], 'no lookup record with a heard word');
    // a check that answers null in time changes nothing either
    const m2 = mkCtx(); const run2 = lookUp(noBrain, SENTENCE, RAW_Q, m2.context, { heard: Promise.resolve(null) });
    await until(() => L.searches.length === 2, 'second lookup searched'); await settle();
    assert.equal(L.searches.length, 2, 'a null check starts no second search'); L.searches[1].release(); await run2;
  } finally { setNativeTransportForTests(null); }
});
await provesAsync({ ...C, id: 'v6886.s4b.w_lookup_a_fix_before_the_search_returns_stops_it_and_searches_again', sourceRef: 'webLookup.ts lookUpTaskInner (fix wins the race)' }, async () => {
  const L = scriptedLauncher(); setNativeTransportForTests(L.fetcher);
  try {
    const m = mkCtx(); let fixNow!: (f: HeardFix | null) => void;
    const heard = new Promise<HeardFix | null>(r => { fixNow = r; });
    const run = lookUp(noBrain, SENTENCE, RAW_Q, m.context, { heard });
    await until(() => L.searches.length === 1, 'the raw search started');
    assert.equal(L.searches[0].aborted, false); assert.equal(L.searches[0].query, RAW_Q);
    fixNow(FIX);
    await until(() => L.searches.length === 2, 'the second search started');
    assert.equal(L.searches[0].aborted, true, 'the first search\'s signal was aborted');
    assert.equal(L.searches[1].query, 'which flour should I buy for bread', 'the second search has flour');
    assert.equal(L.searches[1].aborted, false);
    L.searches[1].release(); const r = await run;
    assert.equal(r.outcome, 'nothing-found'); assert.match(L.fetched[0][0], /which%20flour/, 'the pages read came from the fixed search');
    assert.deepEqual(lookups(m.routes), [{ query: 'which flour should I buy for bread', source: 'turn', followUp: false, heard: { heard: 'flower', meant: 'flour', asHeard: RAW_Q } }], 'the route records both words');
  } finally { setNativeTransportForTests(null); }
});
await provesAsync({ ...C, id: 'v6886.s4b.w_lookup_a_fix_after_the_raw_search_returned_is_not_used', sourceRef: 'webLookup.ts lookUpTaskInner (search wins the race)' }, async () => {
  const L = scriptedLauncher(); setNativeTransportForTests(L.fetcher);
  try {
    const m = mkCtx(); let fixNow!: (f: HeardFix | null) => void;
    const heard = new Promise<HeardFix | null>(r => { fixNow = r; });
    const run = lookUp(noBrain, SENTENCE, RAW_Q, m.context, { heard });
    await until(() => L.searches.length === 1, 'the raw search started');
    L.searches[0].release();
    await until(() => L.fetched.length === 1, 'the raw results were read');
    fixNow(FIX);   // too late
    const r = await run; await settle();
    assert.equal(L.searches.length, 1, 'one search only'); assert.equal(L.searches[0].aborted, false);
    assert.match(L.fetched[0][0], /which%20flower/, 'the raw results were used'); assert.equal(r.outcome, 'nothing-found');
    assert.deepEqual(lookups(m.routes), [], 'no heard record');
  } finally { setNativeTransportForTests(null); }
});

/* ── W: which turns start the check (withWebLookup → freshLookup → lookUp, the Apple check answered by the scripted launcher) ── */
async function freshTurn(L: ReturnType<typeof scriptedLauncher>, extra: Record<string, unknown>, text = SENTENCE) {
  const m = mkCtx({ sessionId: 'wc-fresh', ...extra }); const before = L.searches.length;
  const brain = { source: 'qwen-local', label: 'q', respond: async (_t: string, c: TaiResponderContext) => { await c.freshLookup?.({ needsFreshInformation: true } as never, () => undefined); return 'done'; } } as unknown as TaiResponder;
  const run = withWebLookup(brain).respond(text, m.context);
  await until(() => L.searches.length > before, 'a search started');
  return { m, run, first: L.searches[before], at: before };
}
await provesAsync({ ...C, id: 'v6886.s4b.w_a_spoken_turn_starts_the_check_and_a_fix_reaches_the_second_search', sourceRef: 'webLookup.ts withWebLookup freshLookup → startHeardCheck → lookUp({heard})' }, async () => {
  const L = scriptedLauncher(() => ({ misheard: true, heard_word: 'flower', fitting_word: 'flour' })); setNativeTransportForTests(L.fetcher);
  try {
    const t = await freshTurn(L, { origin: 'active-speech' });
    await until(() => L.searches.length === t.at + 2, 'the fixed search started');
    assert.equal(L.heardAsks.length, 1, 'the check was asked once'); assert.match(L.heardAsks[0], /which flower should I buy/);
    assert.equal(L.searches[t.at].aborted, true, 'the raw search was stopped'); assert.match(L.searches[t.at + 1].query, /flour/); assert.doesNotMatch(L.searches[t.at + 1].query, /flower/);
    L.searches[t.at + 1].release(); await t.run;
    const lk = lookups(t.m.routes); assert.equal(lk.length, 2, 'the first lookup record (as heard) and the fixed one');
    assert.equal(lk[0].heard, undefined); assert.match(lk[0].query, /flower/);
    assert.equal(lk[1].source, 'turn'); assert.equal(lk[1].followUp, false); assert.equal(lk[1].heard.heard, 'flower'); assert.equal(lk[1].heard.meant, 'flour'); assert.equal(lk[1].heard.asHeard, lk[0].query);
    // the same checked turn when the check answers "nothing misheard": no second search
    const L2 = scriptedLauncher(); setNativeTransportForTests(L2.fetcher);
    const u = await freshTurn(L2, { origin: 'ambient-wake' }); await until(() => L2.heardAsks.length === 1, 'asked');
    await settle(); assert.equal(L2.searches.length, 1); L2.searches[0].release(); await u.run;
  } finally { setNativeTransportForTests(null); }
});
await provesAsync({ ...C, id: 'v6886.s4b.w_a_typed_turn_never_starts_the_check', sourceRef: 'webLookup.ts withWebLookup freshLookup (origin typed or absent)' }, async () => {
  const L = scriptedLauncher(() => ({ misheard: true, heard_word: 'flower', fitting_word: 'flour' })); setNativeTransportForTests(L.fetcher);
  try {
    for (const extra of [{ origin: 'typed' }, {}]) {
      const t = await freshTurn(L, extra); await settle();
      assert.equal(L.heardAsks.length, 0, `no check (${JSON.stringify(extra)})`); assert.equal(L.searches.length, t.at + 1, 'one search, as typed');
      assert.match(t.first.query, /flower/); t.first.release(); await t.run; assert.deepEqual(lookups(t.m.routes).filter(l => l.heard), []);
    }
  } finally { setNativeTransportForTests(null); }
});
await provesAsync({ ...C, id: 'v6886.s4b.w_a_check_that_never_answers_leaves_the_raw_search_untouched', sourceRef: 'webLookup.ts freshLookup with a hung Apple check' }, async () => {
  const L = scriptedLauncher(() => 'hang'); setNativeTransportForTests(L.fetcher);
  try {
    const t = await freshTurn(L, { origin: 'active-speech' }); await until(() => L.heardAsks.length === 1, 'asked');
    t.first.release(); await t.run;   // the lookup finishes without the check
    assert.equal(L.searches.length, t.at + 1); assert.equal(t.first.aborted, false);
  } finally { setNativeTransportForTests(null); }
});

/* ── C4: whichQuestion ── */
proves({ ...C, id: 'v6886.s4b.c4_whichQuestion_one_short_question_never_about_him', sourceRef: 'memory/askWhich.ts whichQuestion' }, () => {
  assert.equal(whichQuestion('Is it the Mac or the monitors?'), 'Is it the Mac or the monitors?');
  assert.equal(whichQuestion('  "Which one, the Mac or the monitors?"  '), 'Which one, the Mac or the monitors?', 'quotes are taken off');
  assert.equal(whichQuestion('**Which** one, the _Mac_ or the `monitors`?'), 'Which one, the Mac or the monitors?', 'markup is taken off');
  assert.equal(whichQuestion('The Mac or the monitors? Tell me soon.'), 'The Mac or the monitors?', 'only the first question');
  assert.equal(whichQuestion('The Mac or the monitors'), null, 'no question mark');
  assert.equal(whichQuestion(''), null); assert.equal(whichQuestion('?'), null); assert.equal(whichQuestion('So?'), null, 'too short to be a question');
  assert.equal(whichQuestion(`Is it ${'the very long thing '.repeat(10)}?`), null, 'over 140 characters');
  assert.equal(whichQuestion(`Is it ${'a'.repeat(120)}?`) !== null, true, 'a question of 128 characters is kept');
  assert.equal(whichQuestion('Does he mean the Mac or the monitors?'), null, 'third person: he');
  assert.equal(whichQuestion('Is it about his Mac or his monitors?'), null, 'third person: his');
  assert.equal(whichQuestion('Do you mean the Mac or the monitors?'), 'Do you mean the Mac or the monitors?', 'you is fine');
});

/* ── C4: usage.ts state ── */
proves({ ...C, id: 'v6886.s4b.c4_usage_state_used_before_and_the_open_question_lapses', sourceRef: 'memory/usage.ts noteUsedForNext / usedBefore / openWhich / peekWhich / takeWhich' }, () => {
  resetWhichForTests();
  const items = [{ id: 'n1', text: 'The owner works on a 16 GB Mac.' }, { id: 'n2', text: 'The owner mixes on Genelec monitors.' }];
  assert.equal(usedBefore('s'), null); assert.equal(usedBefore(undefined), null);
  noteUsedForNext('s', { turnId: 't1', items }); assert.deepEqual(usedBefore('s'), { turnId: 't1', items });
  noteUsedForNext(undefined, { turnId: 'x', items }); assert.equal(usedBefore(undefined), null);
  noteUsedForNext('s', { turnId: 't1', items: [] }); assert.equal(usedBefore('s'), null, 'an empty set clears');
  noteUsedForNext('s', { turnId: 't1', items }); noteUsedForNext('s', null); assert.equal(usedBefore('s'), null, 'null clears');
  const w: WhichAsk = { items, replacement: 'it is a Mac Studio', usedOn: 't1', askedOn: 't2', at: 1000 };
  assert.equal(peekWhich('s', 1000), null); openWhich('s', w);
  assert.deepEqual(peekWhich('s', 1000), w); assert.deepEqual(peekWhich('s', 1000 + WHICH_OPEN_MS), w, 'open at exactly the limit');
  assert.equal(WHICH_OPEN_MS, 180_000); assert.equal(peekWhich('s', 1000 + WHICH_OPEN_MS + 1), null, 'lapsed one ms after'); assert.equal(peekWhich('s', 1000), null, 'a lapsed question is gone');
  openWhich('s', w); assert.equal(takeWhich('s', 1000 + WHICH_OPEN_MS + 1), null, 'a lapsed one is not taken');
  openWhich('s', w); assert.deepEqual(takeWhich('s', 5000), w); assert.equal(takeWhich('s', 5000), null, 'taken once');
  openWhich('s', w); assert.equal(peekWhich('other', 1000), null, 'per conversation');
  resetWhichForTests(); assert.equal(peekWhich('s', 1000), null);
});

/* ── C4: askWhichIfUnclear ── */
const MAC = { id: 'n1', text: 'The owner works on a 16 GB Mac.' }, MONITORS = { id: 'n2', text: 'The owner mixes on Genelec monitors.' };
function whichCtx(over: Record<string, unknown> = {}) {
  const said: string[] = [], routes: Array<Record<string, any>> = [];
  const context = { turnIndex: 2, sessionId: 'c4-s', currentTurnId: 'T2', onText: (t: string) => said.push(t), onRoute: (r: Record<string, any>) => routes.push(r), ...over } as unknown as TaiResponderContext;
  return { context, said, routes };
}
const writer = (reply: string | null, log: unknown[][] = []) => async (said: string, items: ReadonlyArray<{ text: string }>) => { log.push([said, items.map(i => i.text)]); return reply; };
await provesAsync({ ...C, id: 'v6886.s4b.c4_ambiguous_correction_after_two_used_memories_asks_which', sourceRef: 'memory/askWhich.ts askWhichIfUnclear' }, async () => {
  resetWhichForTests(); noteUsedForNext('c4-s', { turnId: 'T1', items: [MAC, MONITORS] });
  const log: unknown[][] = [], m = whichCtx();
  const q = await askWhichIfUnclear("No, it's an old thing", m.context, { write: writer('Is it the Mac or the monitors?', log), now: () => 777 });
  assert.equal(q, 'Is it the Mac or the monitors?'); assert.deepEqual(m.said, [q], 'said through onText');
  assert.deepEqual(log, [["No, it's an old thing", [MAC.text, MONITORS.text]]], 'the writer got his words and both memories');
  assert.deepEqual(peekWhich('c4-s', 777), { items: [MAC, MONITORS], replacement: "it's an old thing", usedOn: 'T1', askedOn: 'T2', at: 777 }, 'the question is open with its replacement');
  assert.deepEqual(m.routes.map(r => ({ answeredBy: r.answeredBy, tier: r.tier, memory: r.memory })), [{ answeredBy: 'none', tier: 'rules', memory: { askedWhich: 2 } }]);
  // a plain "forget" (no replacement) opens with replacement null
  resetWhichForTests(); noteUsedForNext('c4-s', { turnId: 'T1', items: [MAC, MONITORS] });
  assert.equal(await askWhichIfUnclear("That's wrong.", whichCtx().context, { write: writer('Which one, the Mac or the monitors?'), now: () => 5 }), 'Which one, the Mac or the monitors?');
  assert.equal(peekWhich('c4-s', 5)?.replacement, null);
});
await provesAsync({ ...C, id: 'v6886.s4b.c4_it_stays_silent_when_the_words_single_one_out_or_nothing_to_ask', sourceRef: 'memory/askWhich.ts askWhichIfUnclear (null cases)' }, async () => {
  const run = async (text: string, used: { turnId: string; items: typeof MAC[] } | null, over: Record<string, unknown> = {}) => {
    resetWhichForTests(); noteUsedForNext('c4-s', used); const log: unknown[][] = [], m = whichCtx(over);
    const q = await askWhichIfUnclear(text, m.context, { write: writer('Is it the Mac or the monitors?', log), now: () => 1 });
    return { q, log, m, open: peekWhich('c4-s', 1) };
  };
  const two = { turnId: 'T1', items: [MAC, MONITORS] };
  for (const [label, r] of [
    ['a correction that singles one out', await run("No, it's a 32 GB Mac", two)],
    ['no correction', await run('How big should the buffer be?', two)],
    ['one used memory', await run("That's wrong.", { turnId: 'T1', items: [MAC] })],
    ['nothing used', await run("That's wrong.", null)],
    ['no session id', await run("That's wrong.", two, { sessionId: undefined })],
    ['no turn id', await run("That's wrong.", two, { currentTurnId: undefined })],
  ] as const) {
    assert.equal(r.q, null, label); assert.equal(r.log.length, 0, `${label}: the writer is not asked`); assert.deepEqual(r.m.said, [], label); assert.deepEqual(r.m.routes, [], label); assert.equal(r.open, null, `${label}: nothing opened`);
  }
});
await provesAsync({ ...C, id: 'v6886.s4b.c4_a_question_not_written_in_time_or_not_usable_is_not_said_and_nothing_opens', sourceRef: 'memory/askWhich.ts askWhichIfUnclear (writer failures)' }, async () => {
  const attempt = async (write: (...a: any[]) => Promise<string | null>, over: Record<string, unknown> = {}, writeMs?: number) => {
    resetWhichForTests(); noteUsedForNext('c4-s', { turnId: 'T1', items: [MAC, MONITORS] }); const m = whichCtx(over);
    const q = await askWhichIfUnclear("That's wrong.", m.context, { write, now: () => 1, ...(writeMs ? { writeMs } : {}) });
    return { q, m, open: peekWhich('c4-s', 1) };
  };
  let stopped = false;
  const slow = await attempt((_s: string, _i: unknown, signal: AbortSignal) => new Promise(res => { signal.addEventListener('abort', () => { stopped = true; }); realSetTimeout(() => res('Is it the Mac or the monitors?'), 150); }), {}, 20);
  const bad = [['too slow', slow], ['a statement', await attempt(writer('It is the Mac.'))], ['third person', await attempt(writer('Does he mean the Mac or the monitors?'))],
    ['null', await attempt(writer(null))], ['throws', await attempt(async () => { throw new Error('model down'); })], ['empty', await attempt(writer(''))],
    ['aborted turn', await attempt(writer('Is it the Mac or the monitors?'), { signal: AbortSignal.abort() })]] as const;
  for (const [label, r] of bad) { assert.equal(r.q, null, label); assert.deepEqual(r.m.said, [], `${label}: nothing said`); assert.deepEqual(r.m.routes, [], `${label}: no route`); assert.equal(r.open, null, `${label}: nothing opened`); }
  assert.equal(stopped, true, 'a slow writer is told to stop');
});
await provesAsync({ ...C, id: 'v6886.s4b.c4_withMemory_returns_the_question_as_the_turns_reply', sourceRef: 'memory/withMemory.ts → askWhichIfUnclear (Apple writer through the native client, scripted)' }, async () => {
  resetWhichForTests(); resetRecallsForTests(); noteUsedForNext('wm-s', { turnId: 'T1', items: [MAC, MONITORS] });
  const json = (body: unknown) => new Response(JSON.stringify(body) + '\n', { status: 200, headers: { 'Content-Type': 'application/x-ndjson' } });
  const ops: string[] = [];
  setNativeTransportForTests((async (input: RequestInfo | URL, init?: RequestInit) => {
    if (!String(input).endsWith('/tai/native/invoke')) return new Response('{}', { status: 404, headers: { 'Content-Type': 'application/json' } });
    const b = JSON.parse(String(init?.body)); ops.push(`${b.module}.${b.op}`);
    return json({ t: 'result', result: b.op === 'respond' ? { text: 'Is it the Mac or the monitors?' } : {}, receipt: {} });
  }) as typeof fetch);
  try {
    let inner = 0; const responder = { source: 'qwen-local', label: 'q', respond: async () => { inner++; return 'inner'; } } as unknown as TaiResponder;
    const m = whichCtx({ sessionId: 'wm-s', currentTurnId: 'T2' });
    const out = await withMemory(responder, { search: (async () => ({ hits: [], episodes: [] })) as never }).respond("That's wrong.", m.context);
    assert.equal(out, 'Is it the Mac or the monitors?'); assert.equal(inner, 0, 'the inner responder was not asked'); assert.deepEqual(m.said, [out]);
    assert.ok(ops.includes('appleModel.open') && ops.includes('appleModel.respond'));
    assert.equal(peekWhich('wm-s', Number.MIN_SAFE_INTEGER)?.askedOn, 'T2', 'the question is open');
    // lookFirst turns are left to the desk
    resetWhichForTests(); noteUsedForNext('wm-s', { turnId: 'T1', items: [MAC, MONITORS] });
    await withMemory(responder, { search: (async () => ({ hits: [], episodes: [] })) as never }).respond("That's wrong.", whichCtx({ sessionId: 'wm-s', currentTurnId: 'T3', lookFirst: true }).context);
    assert.equal(inner, 1); assert.equal(peekWhich('wm-s', Number.MIN_SAFE_INTEGER), null);
  } finally { setNativeTransportForTests(null); resetWhichForTests(); }
});

/* ── C4: the observer ── */
type Call = [string, ...unknown[]];
function observerRig(sessionId: string, startedAt: number) {
  const calls: Call[] = [];
  const obs = createMemoryObserver({ learn: (async (id: string, text: string) => { calls.push(['learn', id, text]); return null; }) as never,
    used: (async (ids: string[], o: unknown) => { calls.push(['used', ids, o]); return []; }) as never,
    correct: (async (...a: unknown[]) => { calls.push(['correct', ...a]); return { corrected: true }; }) as never,
    ended: (async () => ({ queued: 0 })) as never, active: (async () => ({})) as never, handover: async () => null });
  let s: TaiSessionV1 = newTaiSession({ sessionId, mode: 'qwen-apple', at: startedAt });
  const send = (e: Record<string, unknown>) => { const ev = { epoch: s.epoch, at: startedAt + 1, ...e } as TaiSessionEvent; s = reduceTaiSession(s, ev); obs.observe(ev, s); };
  const reply = (id: string, text: string) => { send({ type: 'response.started', responseId: id, source: 'qwen-apple' }); send({ type: 'response.generated', responseId: id, text, cumulative: true }); send({ type: 'response.completed', responseId: id, audible: false }); };
  const said = (turnId: string, text: string) => send({ type: 'user.final', turnId, text, source: 'apple-transcribed' });
  send({ type: 'session.requested', mode: 'qwen-apple', egress: 'none' }); send({ type: 'session.connected' });
  return { calls, send, reply, said, started: () => s.startedAt, of: (k: string) => calls.filter(c => c[0] === k) };
}
const R1 = 'On the Genelec monitors and the 16 GB Mac, 256 is fine.';
const MAC_ITEM = { id: 'n1', text: 'The owner works on a 16 GB Mac.', tier: 'noticed' as const }, MON_ITEM = { id: 'n2', text: 'The owner mixes on Genelec monitors.', tier: 'noticed' as const };
async function twoUsed(sessionId: string, at: number) {
  resetWhichForTests(); resetRecallsForTests();
  const r = observerRig(sessionId, at);
  r.send({ type: 'user.typed', turnId: 'T1', text: 'How big a buffer on my setup?' }); await settle();
  noteRecall('T1', [MAC_ITEM, MON_ITEM]); r.reply('R1', R1); await settle();
  return r;
}
const OPEN = Number.MAX_SAFE_INTEGER;   // an `at` far ahead: the question is never lapsed by the real clock
await provesAsync({ ...C, id: 'v6886.s4b.c4_a_spoken_correction_still_finds_the_memory_when_her_reply_completes_first', sourceRef: 'observer.ts pendingByReply / takePending (the 6 s settle)' }, async () => {
  const r = await twoUsed('c4-o1', 1000);
  r.said('T2', "No, it's a 32 GB Mac");                 // spoken: read after SPOKEN_TURN_SETTLE_MS
  r.reply('R2', 'Got it, thirty-two it is.');           // her reply completes first, with nothing recalled for T2
  await settle();
  assert.deepEqual(r.of('correct'), [['correct', 'n1', "it's a 32 GB Mac", 'T1', r.started(), { sessionId: 'c4-o1', heardOn: 'T2' }]], 'the Mac memory is corrected on the turn it was used');
  assert.equal(r.of('used').length, 0, 'a correction is not a reinforcement');
  resetWhichForTests(); resetRecallsForTests();
});
await provesAsync({ ...C, id: 'v6886.s4b.c4_after_she_asks_which_his_answer_lands_the_correction', sourceRef: 'observer.ts which flow: peekWhich / takeWhich → correct(target.id, replacement, usedOn)' }, async () => {
  const r = await twoUsed('c4-o2', 2000);
  r.said('T2', "No, it's an old thing");
  openWhich('c4-o2', { items: [{ id: 'n1', text: MAC_ITEM.text }, { id: 'n2', text: MON_ITEM.text }], replacement: "it's an old thing", usedOn: 'T1', askedOn: 'T2', at: OPEN });
  r.reply('R2', 'Is it the Mac or the monitors?'); await settle();
  assert.deepEqual(r.of('correct'), [], 'no "unclear" record for the turn she asked on');
  assert.equal(r.of('learn').filter(c => /old thing/.test(String(c[2]))).length, 0, 'and it is not learned');
  r.said('T3', 'The monitors, the Genelec ones.'); await settle();
  assert.deepEqual(r.of('correct'), [['correct', 'n2', "it's an old thing", 'T1', r.started(), { sessionId: 'c4-o2', heardOn: 'T3' }]], 'the monitors memory gets the replacement, credited to the turn it was used on');
  assert.equal(r.of('learn').filter(c => /Genelec/.test(String(c[2]))).length, 0, 'his answer is not learned');
  assert.equal(r.of('used').length, 0); assert.equal(peekWhich('c4-o2', 0), null, 'the question is closed');
  // the next turn is ordinary again
  r.said('T4', 'Thanks.'); await settle(); assert.equal(r.of('correct').length, 1, 'nothing more is corrected');
  resetWhichForTests(); resetRecallsForTests();
});
await provesAsync({ ...C, id: 'v6886.s4b.c4_an_answer_that_names_neither_is_recorded_unclear_with_both_ids', sourceRef: 'observer.ts which flow (no memory singled out)' }, async () => {
  const r = await twoUsed('c4-o3', 3000);
  r.said('T2', "That's wrong.");
  openWhich('c4-o3', { items: [{ id: 'n1', text: MAC_ITEM.text }, { id: 'n2', text: MON_ITEM.text }], replacement: null, usedOn: 'T1', askedOn: 'T2', at: OPEN });
  r.reply('R2', 'Which one, the Mac or the monitors?'); await settle();
  r.said('T3', 'Neither, never mind that.'); await settle();
  assert.deepEqual(r.of('correct'), [['correct', null, null, 'T1', r.started(), { sessionId: 'c4-o3', heardOn: 'T3', unclear: ['n1', 'n2'] }]], 'recorded as not sure which, on T3');
  assert.equal(peekWhich('c4-o3', 0), null, 'the question is closed');
  resetWhichForTests(); resetRecallsForTests();
});
await provesAsync({ ...C, id: 'v6886.s4b.c4_a_lapsed_question_leaves_his_next_turn_an_ordinary_turn', sourceRef: 'observer.ts peekWhich lapse (WHICH_OPEN_MS)' }, async () => {
  const r = await twoUsed('c4-o4', 4000);
  r.said('T2', "That's wrong.");
  openWhich('c4-o4', { items: [{ id: 'n1', text: MAC_ITEM.text }, { id: 'n2', text: MON_ITEM.text }], replacement: null, usedOn: 'T1', askedOn: 'T2', at: 0 });   // asked at the epoch: long lapsed by any real clock
  r.reply('R2', 'Which one, the Mac or the monitors?'); await settle();
  r.said('T3', 'I always mix on the Genelec monitors at night.'); await settle();
  assert.deepEqual(r.of('correct').map(c => (c[5] as { heardOn: string }).heardOn), ['T2'], 'only T2 (the lapsed question counts as not asked, so it is "not sure which" as in session 4); his T3 corrected nothing');
  assert.equal(r.of('learn').filter(c => /Genelec/.test(String(c[2]))).length, 1, 'T3 is learned like any turn of his');
  resetWhichForTests(); resetRecallsForTests();
});

finishEvidenceSuite('v6.8.8.6 session 4B Gates W and C4 — a misheard word reaches the lookup (check beside the search, raw query when late), she asks which memory (question, open state, his answer lands it, lapse), a spoken correction finds its memory');
