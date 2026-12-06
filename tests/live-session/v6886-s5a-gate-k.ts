// v6.8.8.6 session 5A, Gate K (evidence), the parts that run in this process.
// K4a: the heard-word check says what it came to. Real modules: heardWord.ts (heardOutcomeOf, runHeardCheck with a scripted
//   check, a stepped clock and a held answer) and webLookup.ts (lookUp, withWebLookup's freshLookup, followUp, the explicit
//   lookup) through a scripted launcher that holds each web.search until the test releases it (the order of search and check is
//   the test's, never a timer's). The route's `heardCheck` is read: outcome, ms and used, or why the check was not asked.
// K4c: an offer made on a turn that says something of its own is about that turn. Real modules: hybridBrain.ts (askedSubject,
//   pendingOffer), router.ts (createTypedRouter on a scripted decision), webLookup.ts (the real freshLookup) with stubbed seats;
//   the Apple heard-word check is the launcher's scripted answer.
// K5: the first turn's decision carries the lessons, and Apple's session opens with the learned habits. Real modules:
//   telemetry/client.ts (readLearned, learnedRead, setLearnedForTests), router.ts createTypedRouter on its default decision
//   (the native transport and the telemetry transport are scripted), appleBrain.ts (prepare, appleLightOpened) and
//   insights/client.ts (appleLightForEvals through evalsRun).
// Made-up data only; no test reads today's date. $0, no network beyond loopback.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { heardOutcomeOf, runHeardCheck, startHeardCheck, HEARD_WORDINGS, LIVE_HEARD_WORDING, HEARD_WORD_INSTRUCTIONS, HEARD_WORD_SCHEMA, HEARD_WORD_MS, type HeardFix, type HeardCheck } from '../../src/utils/tai/browser/heardWord';
import { lookUp, withWebLookup, noteHeardNotAsked, forgetWebDocsForTests, setWebEmbedderForTests } from '../../src/utils/tai/browser/webLookup';
import { setNativeTransportForTests, nativeConsentArm } from '../../src/utils/tai/nativeClient';
import { createHybridBrain, OWN_SUBJECT_WORDS } from '../../src/utils/tai/brains/hybridBrain';
import { createTypedRouter, RULES_READ_BOUND_MS, type Decide, type Facts } from '../../src/utils/tai/router/router';
import { createAppleBrain, appleLightOpened, APPLE_IDENTITY_LINE, NO_TOOLS_NEEDED_LINE } from '../../src/utils/tai/brains/appleBrain';
import { readLearned, learnedRead, learnedNow, setLearnedForTests, setTelemetryTransportForTests } from '../../src/utils/tai/telemetry/client';
import { evalsRun } from '../../src/utils/tai/insights/client';
import { ttsLauncher } from '../support/v6861-tts-launcher';
import { startFixtureServer } from '../../scripts/tai-native/browser-fixtures.mjs';
import type { TaiResponder, TaiResponderContext } from '../../src/utils/tai/responder';
import type { TaiTurnRoute, TaiTurnV1 } from '../../src/utils/tai/sessionProtocol';
import { proves, provesAsync, finishEvidenceSuite } from '../support/evidence';

const C = { claim: undefined as never, evidence: 'production-behavior' as const };
const realSetTimeout = globalThis.setTimeout;
const settle = (ms = 60) => new Promise<void>(r => realSetTimeout(r, ms));
const until = async (f: () => boolean, label: string, ms = 4000) => { const end = Date.now() + ms; while (!f()) { if (Date.now() > end) throw new Error(`Timed out: ${label}`); await new Promise<void>(r => realSetTimeout(r, 5)); } };
setWebEmbedderForTests(null);

const SENTENCE = 'I want to bake bread this weekend. So which flowers should I buy?';
const FIX: HeardFix = { heard: 'flowers', meant: 'flours' };
const GOOD = { misheard: true, heard_word: 'flowers', fitting_word: 'flours' };

/* ── K4a: heardOutcomeOf ── */
proves({ ...C, id: 'v6886.s5a.k4a_heardOutcomeOf_names_what_an_answer_came_to', sourceRef: 'browser/heardWord.ts heardOutcomeOf' }, () => {
  assert.deepEqual(heardOutcomeOf(SENTENCE, GOOD), { fix: FIX, outcome: 'fixed' }, 'a usable answer is a fix');
  assert.deepEqual(heardOutcomeOf(SENTENCE, { misheard: false, heard_word: '', fitting_word: '' }), { fix: null, outcome: 'nothing-misheard' });
  assert.deepEqual(heardOutcomeOf(SENTENCE, { heard_word: 'flowers', fitting_word: 'flours' }), { fix: null, outcome: 'nothing-misheard' }, 'misheard absent is nothing misheard');
  assert.deepEqual(heardOutcomeOf(SENTENCE, null), { fix: null, outcome: 'nothing-misheard' }, 'no answer values at all');
  assert.deepEqual(heardOutcomeOf(SENTENCE, 'flowers'), { fix: null, outcome: 'nothing-misheard' }, 'a non-object answer');
  assert.deepEqual(heardOutcomeOf(SENTENCE, { misheard: true, heard_word: 'flowers', fitting_word: 'refrigerator' }), { fix: null, outcome: 'unusable' }, 'a word that is not a near spelling is refused');
  assert.deepEqual(heardOutcomeOf(SENTENCE, { misheard: true, heard_word: 'tulips', fitting_word: 'flours' }), { fix: null, outcome: 'unusable' }, 'a heard word that is not in the sentence is refused');
  assert.deepEqual(heardOutcomeOf(SENTENCE, { misheard: true, heard_word: 'buy', fitting_word: 'BUY' }), { fix: null, outcome: 'unusable' }, 'the same word is no fix');
});
proves({ ...C, id: 'v6886.s5a.k4b_the_heard_wordings_are_three_and_h0_is_live_and_the_hosts_prompt', sourceRef: 'browser/heardWord.ts HEARD_WORDINGS, LIVE_HEARD_WORDING, HEARD_WORD_INSTRUCTIONS' }, () => {
  assert.deepEqual(Object.keys(HEARD_WORDINGS), ['h0', 'h1', 'h2']);
  assert.equal(LIVE_HEARD_WORDING, 'h0'); assert.equal(HEARD_WORD_INSTRUCTIONS, HEARD_WORDINGS[LIVE_HEARD_WORDING], 'the host asks with the live wording');
  assert.equal(new Set(Object.values(HEARD_WORDINGS)).size, 3, 'three different wordings');
  // h0 is 4B's wording, character for character (copied from that commit: no git history is read).
  assert.equal(HEARD_WORDINGS.h0, 'You read one sentence that a speech recognizer heard. Decide whether one word in it does not fit the sentence while a word that sounds the same, or nearly the same, would fit. When every word fits, misheard is false. Do not answer the sentence.');
  for (const w of Object.values(HEARD_WORDINGS)) assert.match(w, /misheard is false/, 'each says what to answer when every word fits');
  assert.deepEqual(HEARD_WORD_SCHEMA.fields.map(f => f.name), ['misheard', 'heard_word', 'fitting_word'], 'the schema is unchanged');
});

/* ── K4a: runHeardCheck ── */
await provesAsync({ ...C, id: 'v6886.s5a.k4a_runHeardCheck_each_outcome_with_its_ms', sourceRef: 'browser/heardWord.ts runHeardCheck (injectable now, ms, check)' }, async () => {
  let clock = 1000; const now = () => clock;
  // fixed: the answer takes 180 ms on the clock
  const fixed = await runHeardCheck(SENTENCE, undefined, { now, check: async () => { clock += 180; return GOOD; } });
  assert.deepEqual(fixed, { fix: FIX, outcome: 'fixed', ms: 180 });
  clock = 5000; const nothing = await runHeardCheck(SENTENCE, undefined, { now, check: async () => { clock += 95; return { misheard: false }; } });
  assert.deepEqual(nothing, { fix: null, outcome: 'nothing-misheard', ms: 95 });
  clock = 0; const unusable = await runHeardCheck(SENTENCE, undefined, { now, check: async () => { clock += 40; return { misheard: true, heard_word: 'flowers', fitting_word: 'refrigerator' }; } });
  assert.deepEqual(unusable, { fix: null, outcome: 'unusable', ms: 40 });
  clock = 0; const failed = await runHeardCheck(SENTENCE, undefined, { now, check: async () => { clock += 7; throw new Error('model down'); } });
  assert.deepEqual(failed, { fix: null, outcome: 'failed', ms: 7 }, 'a throwing check is failed, never a rejection');
  clock = 0; assert.equal((await runHeardCheck(SENTENCE, undefined, { now, check: () => Promise.reject(new Error('x')) })).outcome, 'failed');
  // late: the check answers after `ms`; the bound wins, the check is told to stop, and the answer that comes after is never used
  clock = 0; let sawAbort = false;
  const late = await runHeardCheck(SENTENCE, undefined, { now, ms: 20, check: (_s, signal) => new Promise(res => { signal.addEventListener('abort', () => { sawAbort = true; }); clock = 20; realSetTimeout(() => res(GOOD), 120); }) });
  assert.deepEqual(late, { fix: null, outcome: 'late', ms: 20 }); assert.equal(sawAbort, true, 'the late check is told to stop');
  await settle(150);
  // a check that answers at the same moment its signal is aborted by the bound is late, not fixed
  // stopped: a turn already stopped asks nothing (ms 0); a turn stopped while the check runs is stopped even when the check answers with a fix
  const pre = new AbortController(); pre.abort(); let asked = 0;
  assert.deepEqual(await runHeardCheck(SENTENCE, pre.signal, { now, check: async () => { asked++; return GOOD; } }), { fix: null, outcome: 'stopped', ms: 0 }); assert.equal(asked, 0, 'nothing was asked');
  const parent = new AbortController(); clock = 100;
  const p = runHeardCheck(SENTENCE, parent.signal, { now, ms: 5000, check: (_s, signal) => new Promise(res => { signal.addEventListener('abort', () => res(GOOD)); }) });
  clock = 130; parent.abort();
  assert.deepEqual(await p, { fix: null, outcome: 'stopped', ms: 30 }, 'the parent signal aborting is stopped, with the time it had run');
  // the ms is never negative if the clock steps back
  clock = 500; const back = await runHeardCheck(SENTENCE, undefined, { now, check: async () => { clock = 400; return GOOD; } });
  assert.equal(back.ms, 0, 'a clock that went back reads 0 ms');
  // startHeardCheck is the same check as the fix or null it was
  assert.deepEqual(await startHeardCheck(SENTENCE, undefined, { check: async () => GOOD }), FIX); assert.equal(await startHeardCheck(SENTENCE, undefined, { check: async () => ({ misheard: false }) }), null);
  assert.equal(HEARD_WORD_MS, 2500);
});

/* ── scripted launcher: the web held by the test, the Apple heard-word check answered ── */
type Held = { query: string; aborted: boolean; release: () => void; settled: boolean };
function scriptedLauncher(decide?: (args: Record<string, any>) => Record<string, unknown> | 'hang') {
  const searches: Held[] = [], heardAsks: string[] = [];
  const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
  const fetcher = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const path = String(input);
    if (path.endsWith('/tai/native/consent')) return json({ capabilities: [{ id: 'browser-read', armed: true }], log: [] });
    if (path.endsWith('/web/search')) {
      const query = String(JSON.parse(String(init?.body)).query);
      return new Promise<Response>((resolve, reject) => {
        const h: Held = { query, aborted: false, settled: false, release: () => { if (h.settled) return; h.settled = true; resolve(json({ ok: true, engine: 'fixture', query, results: [{ title: query, url: `https://example.org/${encodeURIComponent(query)}`, snippet: query }], attempts: [{ engine: 'fixture', code: 'ok', ms: 1, count: 1 }], ms: 1 })); } };
        init?.signal?.addEventListener('abort', () => { h.aborted = true; if (!h.settled) { h.settled = true; reject(Object.assign(new Error('aborted'), { name: 'AbortError' })); } });
        searches.push(h);
      });
    }
    if (path.endsWith('/web/fetch')) { const urls = JSON.parse(String(init?.body)).urls as string[]; return json({ docs: urls.map(url => ({ url, code: 'load-failed' })), ms: 1 }); }
    if (path.endsWith('/tai/native/invoke')) {
      const b = JSON.parse(String(init?.body)); if (b.module !== 'appleModel' || b.op !== 'decide' || b.args?.schema?.name !== 'HeardWord') return json({ code: 'not-scripted' }, 404);
      heardAsks.push(String(b.args.prompt)); const out = decide?.(b.args) ?? { misheard: false, heard_word: '', fitting_word: '' };
      if (out === 'hang') return new Promise<Response>((_res, rej) => init?.signal?.addEventListener('abort', () => rej(Object.assign(new Error('aborted'), { name: 'AbortError' }))));
      return new Response(JSON.stringify({ t: 'result', result: { values: out }, receipt: {} }) + '\n', { status: 200, headers: { 'Content-Type': 'application/x-ndjson' } });
    }
    return json({}, 404);
  }) as typeof fetch;
  return { searches, heardAsks, fetcher };
}
const mkCtx = (extra: Record<string, unknown> = {}) => {
  const routes: Array<Record<string, any>> = [];
  const context = { turnIndex: 1, sessionId: 'k4-web', currentTurnId: 'kt1', onText: () => undefined, onRoute: (r: Record<string, any>) => routes.push(r), ...extra } as unknown as TaiResponderContext;
  return { context, routes };
};
const noBrain = { source: 'qwen-local', label: 'q', respond: async () => 'unused' } as unknown as TaiResponder;
const checks = (routes: Array<Record<string, any>>) => routes.filter(r => r.heardCheck).map(r => r.heardCheck);
const RAW_Q = 'which flowers should I buy for bread';

/* ── K4a: lookUp puts the check's outcome on the route ── */
await provesAsync({ ...C, id: 'v6886.s5a.k4a_lookup_route_says_fixed_and_used_when_the_fix_replaced_the_search', sourceRef: 'webLookup.ts lookUpTaskInner heardCheck {outcome, ms, used}' }, async () => {
  const L = scriptedLauncher(); setNativeTransportForTests(L.fetcher);
  try {
    const m = mkCtx(); let answer!: (c: HeardCheck) => void;
    const heard = new Promise<HeardCheck>(r => { answer = r; });
    const run = lookUp(noBrain, SENTENCE, RAW_Q, m.context, { heard, source: 'offer' });
    await until(() => L.searches.length === 1, 'the raw search started');
    answer({ fix: FIX, outcome: 'fixed', ms: 321 });
    await until(() => L.searches.length === 2, 'the fixed search started');
    assert.equal(L.searches[0].aborted, true); L.searches[1].release(); await run; await settle();
    assert.deepEqual(checks(m.routes), [{ outcome: 'fixed', ms: 321, used: true }], 'the fix replaced the search');
    const lookup = m.routes.find(r => r.lookup)?.lookup;
    assert.equal(lookup.source, 'offer', 'the route keeps the source the lookup came from (an offer is not recorded as a turn)'); assert.deepEqual(lookup.heard, { heard: 'flowers', meant: 'flours', asHeard: RAW_Q });
  } finally { setNativeTransportForTests(null); }
});
await provesAsync({ ...C, id: 'v6886.s5a.k4a_lookup_route_a_fix_after_the_search_returned_is_fixed_but_not_used', sourceRef: 'webLookup.ts lookUpTaskInner (search wins the race)' }, async () => {
  const L = scriptedLauncher(); setNativeTransportForTests(L.fetcher);
  try {
    const m = mkCtx(); let answer!: (c: HeardCheck) => void;
    const heard = new Promise<HeardCheck>(r => { answer = r; });
    const run = lookUp(noBrain, SENTENCE, RAW_Q, m.context, { heard });
    await until(() => L.searches.length === 1, 'the raw search started'); L.searches[0].release(); await run;
    assert.deepEqual(checks(m.routes), [], 'nothing recorded while the check has not answered');
    answer({ fix: FIX, outcome: 'fixed', ms: 2600 }); await settle();
    assert.deepEqual(checks(m.routes), [{ outcome: 'fixed', ms: 2600, used: false }], 'it came after the search had returned: fixed, not used');
    assert.equal(L.searches.length, 1, 'no second search'); assert.equal(m.routes.find(r => r.lookup?.heard), undefined, 'no heard word on the lookup');
  } finally { setNativeTransportForTests(null); }
});
await provesAsync({ ...C, id: 'v6886.s5a.k4a_lookup_route_every_other_outcome_with_its_ms_and_not_used', sourceRef: 'webLookup.ts lookUpTaskInner (asHeardCheck; a rejected check is failed)' }, async () => {
  const L = scriptedLauncher(); setNativeTransportForTests(L.fetcher);
  try {
    let n = 0;
    for (const [outcome, ms] of [['nothing-misheard', 140], ['unusable', 90], ['late', 2500], ['failed', 12], ['stopped', 0]] as const) {
      const m = mkCtx({ currentTurnId: `kt-${outcome}` }), before = L.searches.length;
      const run = lookUp(noBrain, SENTENCE, RAW_Q, m.context, { heard: Promise.resolve({ fix: null, outcome, ms }) });
      await until(() => L.searches.length === before + 1, `${outcome}: searched`); L.searches[before].release(); await run; await settle(20); n++;
      assert.deepEqual(checks(m.routes), [{ outcome, ms, used: false }], outcome); assert.equal(L.searches.length, before + 1, `${outcome}: one search`);
    }
    assert.equal(n, 5);
    // an older caller's answer: a bare fix is fixed with no ms, a bare null is nothing misheard
    const bare = mkCtx(), before = L.searches.length;
    const run = lookUp(noBrain, SENTENCE, RAW_Q, bare.context, { heard: Promise.resolve(null) });
    await until(() => L.searches.length === before + 1, 'bare null: searched'); L.searches[before].release(); await run; await settle(20);
    assert.deepEqual(checks(bare.routes), [{ outcome: 'nothing-misheard', ms: 0, used: false }]);
    // a check that rejects is failed, and the search still goes on
    const bad = mkCtx(), b2 = L.searches.length;
    const run2 = lookUp(noBrain, SENTENCE, RAW_Q, bad.context, { heard: Promise.reject(new Error('boom')) });
    await until(() => L.searches.length === b2 + 1, 'rejected: searched'); L.searches[b2].release(); await run2; await settle(20);
    assert.deepEqual(checks(bad.routes), [{ outcome: 'failed', ms: 0, used: false }]);
    // a check that never answers records nothing and never holds the lookup
    const hung = mkCtx(), b3 = L.searches.length;
    const run3 = lookUp(noBrain, SENTENCE, RAW_Q, hung.context, { heard: new Promise<HeardCheck>(() => undefined) });
    await until(() => L.searches.length === b3 + 1, 'hung: searched'); L.searches[b3].release(); await run3;
    assert.deepEqual(checks(hung.routes), [], 'no outcome is invented for a check that never answered');
    // no check at all (a lookup that does not ask one): nothing recorded by lookUp itself
    const none = mkCtx(), b4 = L.searches.length;
    const run4 = lookUp(noBrain, SENTENCE, RAW_Q, none.context); await until(() => L.searches.length === b4 + 1, 'none: searched'); L.searches[b4].release(); await run4;
    assert.deepEqual(checks(none.routes), []);
  } finally { setNativeTransportForTests(null); }
});
proves({ ...C, id: 'v6886.s5a.k4a_noteHeardNotAsked_records_why', sourceRef: 'webLookup.ts noteHeardNotAsked' }, () => {
  for (const why of ['typed', 'explicit', 'earlier-turn', 'follow-up'] as const) {
    const m = mkCtx(); noteHeardNotAsked(m.context as never, why);
    assert.deepEqual(m.routes, [{ heardCheck: { outcome: 'not-asked', why } }], why);
  }
  assert.doesNotThrow(() => noteHeardNotAsked({} as never, 'typed'), 'a turn with no route sink is fine');
});

/* ── K4a/K4c: which lookups ask the check, through the real freshLookup ── */
/** A turn whose brain calls freshLookup with `decision` (the way hybridBrain does); starts the turn and waits for its search. */
async function freshTurn(L: ReturnType<typeof scriptedLauncher>, decision: Record<string, unknown>, extra: Record<string, unknown>, text = SENTENCE) {
  const m = mkCtx({ sessionId: 'k4-fresh', ...extra }); const before = L.searches.length;
  const brain = { source: 'qwen-local', label: 'q', respond: async (_t: string, c: TaiResponderContext) => { await c.freshLookup?.({ needsFreshInformation: true, ...decision } as never, () => undefined); return 'done'; } } as unknown as TaiResponder;
  const run = withWebLookup(brain).respond(text, m.context);
  await until(() => L.searches.length > before, 'a search started');
  return { m, run, first: L.searches[before], at: before };
}
await provesAsync({ ...C, id: 'v6886.s5a.k4a_a_spoken_turn_records_the_check_and_a_typed_turn_says_why_not', sourceRef: 'webLookup.ts freshLookup → runHeardCheck / noteHeardNotAsked' }, async () => {
  const L = scriptedLauncher(() => GOOD); setNativeTransportForTests(L.fetcher);
  try {
    // spoken, his own words: the check ran, its fix replaced the search
    const t = await freshTurn(L, {}, { origin: 'active-speech' });
    await until(() => L.searches.length === t.at + 2, 'the fixed search started');
    assert.equal(L.heardAsks.length, 1); L.searches[t.at + 1].release(); await t.run; await settle(20);
    const c = checks(t.m.routes); assert.equal(c.length, 1); assert.equal(c[0].outcome, 'fixed'); assert.equal(c[0].used, true); assert.ok(Number.isFinite(c[0].ms) && c[0].ms >= 0, 'ms is a number');
    assert.equal(c[0].why, undefined);
    // typed: not asked, and the route says so
    const asked = L.heardAsks.length;
    const ty = await freshTurn(L, {}, { origin: 'typed' }); await settle(20);
    assert.equal(L.heardAsks.length, asked, 'no check on a typed turn'); ty.first.release(); await ty.run;
    assert.deepEqual(checks(ty.m.routes), [{ outcome: 'not-asked', why: 'typed' }]);
    // no origin at all is a typed turn too
    const none = await freshTurn(L, {}, {}); none.first.release(); await none.run; assert.deepEqual(checks(none.m.routes), [{ outcome: 'not-asked', why: 'typed' }]);
    // a spoken turn that is answered from his earlier question (a hand-up on "Go ahead."): not asked, 'earlier-turn'
    const earlier = { id: 'u0', role: 'user', text: 'How long is the lumen bridge?', status: 'final' } as unknown as TaiTurnV1;
    const offerReply = { id: 'a0', role: 'assistant', generatedText: 'I can look that up if you want.', heardText: 'I can look that up if you want.', delivery: 'heard' } as unknown as TaiTurnV1;
    const e = await freshTurn(L, { handUp: 'qwen' }, { origin: 'active-speech', history: [earlier, offerReply] }, 'Go ahead.');
    assert.equal(L.heardAsks.length, asked, 'no check on his earlier question asked again'); assert.match(e.first.query, /lumen bridge/i); e.first.release(); await e.run;
    assert.deepEqual(checks(e.m.routes), [{ outcome: 'not-asked', why: 'earlier-turn' }]);
    assert.equal(e.m.routes.find(r => r.lookup)?.lookup.source, 'earlier-turn');
  } finally { setNativeTransportForTests(null); }
});
await provesAsync({ ...C, id: 'v6886.s5a.k4c_an_accepted_offers_lookup_on_a_spoken_turn_runs_the_check_on_the_offered_subject', sourceRef: 'webLookup.ts freshLookup (source offer on a spoken turn → runHeardCheck(question), lookUp source offer)' }, async () => {
  const L = scriptedLauncher(() => GOOD); setNativeTransportForTests(L.fetcher);
  try {
    const subject = 'I am looking for baking flowers, like F-L-O-U-R-S.';
    const t = await freshTurn(L, { offered: { subject, seat: 'deep' } }, { origin: 'active-speech' }, 'Go ahead.');
    await until(() => L.heardAsks.length === 1, 'the check was asked'); assert.equal(L.heardAsks[0], subject, 'the check reads the offered subject, never his yes');
    await until(() => L.searches.length === t.at + 2, 'the fixed search started'); assert.match(L.searches[t.at + 1].query, /flours/);
    L.searches[t.at + 1].release(); await t.run; await settle(20);
    assert.deepEqual(checks(t.m.routes).map(c => [c.outcome, c.used]), [['fixed', true]]);
    const lk = t.m.routes.filter(r => r.lookup).map(r => r.lookup); assert.equal(lk.length, 2); assert.ok(lk.every(l => l.source === 'offer'), 'both records say offer');
    assert.equal(lk[1].heard.heard, 'flowers');
    // the same offer accepted by a typed turn: no check
    const asked = L.heardAsks.length;
    const ty = await freshTurn(L, { offered: { subject, seat: 'deep' } }, { origin: 'typed' }, 'Go ahead.'); await settle(20);
    assert.equal(L.heardAsks.length, asked); ty.first.release(); await ty.run; assert.deepEqual(checks(ty.m.routes), [{ outcome: 'not-asked', why: 'typed' }]);
  } finally { setNativeTransportForTests(null); }
});
await provesAsync({ ...C, id: 'v6886.s5a.k4a_an_explicit_search_and_a_follow_up_over_pages_already_read_say_why_no_check', sourceRef: 'webLookup.ts withWebLookup (explicit), followUp → noteHeardNotAsked' }, async () => {
  const fixtures = await startFixtureServer();
  const L = await ttsLauncher('all-downloaded', { LOCAI_BROWSER_FIXTURES: '1', LOCAI_WEB_FIXTURE_ENGINES: fixtures.engineBase });
  setNativeTransportForTests(L.fetcher); forgetWebDocsForTests();
  try {
    await nativeConsentArm('browser-read', { standing: true });
    const seen: TaiResponderContext[] = [];
    const brain = { source: 'qwen-local', label: 'q', respond: async (_t: string, c: TaiResponderContext) => { seen.push(c); return c.hostData ? 'From the pages [W1].' : 'model'; } } as unknown as TaiResponder;
    const web = withWebLookup(brain), routes: Array<Record<string, any>> = [];
    const ctx = (history: TaiTurnV1[] = []) => ({ turnIndex: 1, sessionId: 'k4-explicit', history, currentTurnId: 'ux', origin: 'active-speech', onText: () => {}, onRoute: (r: Record<string, any>) => routes.push(r) }) as unknown as TaiResponderContext;
    await web.respond('search the web for lumen bridge flowers', ctx());
    assert.deepEqual(checks(routes), [{ outcome: 'not-asked', why: 'explicit' }], 'he named the query himself, spoken or not');
    assert.equal(routes.find(r => r.lookup)?.lookup.source, 'turn');
    routes.length = 0;
    const webReply = { id: 'a1', role: 'assistant', route: { answeredBy: 'qwen', intent: 'web' } } as unknown as TaiTurnV1;
    await web.respond('how long is the bridge?', ctx([webReply]));
    const f = await seen.at(-1)!.webFollowUp!();
    assert.equal(typeof f, 'string', 'the pages answered the follow-up'); assert.ok(routes.some(r => r.lookup?.followUp === true));
    assert.deepEqual(checks(routes), [{ outcome: 'not-asked', why: 'follow-up' }], 'no new search, so no check');
  } finally { setNativeTransportForTests(null); await L.close(); await fixtures.close(); }
});

/* ── K4c: the hybrid brain, his statement and her offer ── */
const BASE = { intent: 'unknown', fast_lane_ok: false, needs_fresh_information: false, reasoning_depth: 'moderate', needs_frontier: false };
type Vals = typeof BASE & { continues_topic?: boolean };
const FRESH: Vals = { ...BASE, intent: 'news', needs_fresh_information: true, reasoning_depth: 'light' };
const LIGHT: Vals = { ...BASE, intent: 'quick-fact', fast_lane_ok: true, reasoning_depth: 'light' };
const AUTO = () => ({ preference: 'automatic', windowBasis: 'runtime-reported' }) as never;
const BREAD = 'I want to bake bread this weekend. So which flowers should I buy?';
const FLOUR = 'I\'m looking for baking flowers, like F-L-O-U-R-S.';
const ASKS = 'Do you want me to search the web for baking flowers?';
/** A rig that runs a turn through the real withWebLookup around the real hybrid brain, on a scripted decision, stubbed seats and the scripted launcher. */
function rig(o: { decide: (text: string, exchange: unknown) => Vals; reply: (text: string) => string; heard?: (args: Record<string, any>) => Record<string, unknown> | 'hang' }) {
  const L = scriptedLauncher(o.heard); setNativeTransportForTests(L.fetcher);
  const decide: Decide = async (prompt, _s, _d, _h, exchange) => { const { continues_topic: _c, request: _r, ...v } = o.decide(prompt, exchange ?? null) as Record<string, unknown>; return { values: v, ms: 4 } as never; };
  const facts: Facts = async (prompt, _s, exchange) => { const v = o.decide(prompt, exchange ?? null) as Record<string, unknown>; return { values: { request: 'none', ...(exchange && v.continues_topic !== undefined ? { continues_topic: v.continues_topic } : {}) }, ms: 3 }; };
  const seat = { respond: async (t: string, c: TaiResponderContext) => { const a = o.reply(t); c.onText?.(a); return a; } };
  const apple = { prepare: async () => {}, prewarm: async () => {}, close: async () => {}, offeredToolNames: () => [], summarize: async () => ({ summary: '', ms: 0 }), lastReplyRef: () => null, discardReply: () => {}, ...seat };
  const qwen = { source: 'qwen-local', label: 'q', streaming: true, model: { requested: 'q', resolved: 'q' }, prepare: async () => {}, ...seat };
  const hybrid = createHybridBrain({ qwen: qwen as never, apple: apple as never, route: createTypedRouter({ decide, facts, rules: async () => ({ rules: [] }) as never, record: () => {} }),
    hub: null, localBrain: AUTO, qwenHeadStart: () => false, assists: false, decisionHoldMs: 0, lateDecisionCapMs: 0 });
  const web = withWebLookup(hybrid as unknown as TaiResponder);
  const history: TaiTurnV1[] = []; let n = 0;
  /** `release`: lets a search the turn starts finish. */
  const ask = async (text: string, origin: string | undefined = 'active-speech', release = false) => {
    const id = `u${++n}`, routes: Array<Record<string, any>> = [], before = L.searches.length;
    const run = web.respond(text, { turnIndex: n, history: [...history], currentTurnId: id, sessionId: 'k4c', ...(origin ? { origin } : {}), onRoute: (r: never) => { routes.push(r); }, onText: () => {} } as never);
    if (release) { await until(() => L.searches.length > before, 'the turn searched'); for (const s of L.searches.slice(before)) s.release(); }
    const out = await run;
    history.push({ id, role: 'user', source: 'typed', recognizedOn: 'none', text, status: 'final', startedAt: n * 1000, updatedAt: n * 1000, revisions: 0 } as TaiTurnV1,
      { id: `a${n}`, role: 'assistant', generatedText: out, heardText: out, delivery: 'heard' } as never);
    await settle(20);
    return { out, routes, route: Object.assign({}, ...routes) as Record<string, any> };
  };
  return { ask, L, ready: () => hybrid.prepare!(new AbortController().signal), done: () => setNativeTransportForTests(null) };
}
await provesAsync({ ...C, id: 'v6886.s5a.k4c_his_flour_sentence_not_the_flowers_one_is_what_go_ahead_searches_and_the_check_runs_on_it', sourceRef: 'hybridBrain.ts askedSubject (ownSubject), settle → pendingOffer; webLookup.ts freshLookup (source offer → runHeardCheck)' }, async () => {
  assert.equal(OWN_SUBJECT_WORDS, 5);
  const r = rig({
    decide: (t, ex) => (t === FLOUR ? FRESH : t === BREAD ? LIGHT : { ...BASE, ...(ex ? { continues_topic: true } : {}) }),
    reply: t => (t === FLOUR ? ASKS : 'You could buy a bag of plain wheat flours at the market.'),
    heard: () => ({ misheard: false, heard_word: '', fitting_word: '' }),
  });
  try {
    await r.ready();
    const first = await r.ask(BREAD); assert.equal(first.route.offer, undefined, 'the bread question was answered, no offer');
    const second = await r.ask(FLOUR);   // a statement of his own: not a request by its form; she offers, no lookup runs
    assert.equal(r.L.searches.length, 0, 'no lookup ran on the flour sentence'); assert.equal(second.out, ASKS);
    assert.equal(second.route.offer?.subject, FLOUR, 'the offer she made on it is about that sentence, not about the flowers question before it');
    assert.notEqual(second.route.offer?.subject, BREAD);
    const go = r.ask('Go ahead.', 'active-speech', true); const third = await go;
    assert.equal(third.route.offerAccepted?.ran, true, 'his yes accepted her offer and the lookup ran');
    assert.equal(r.L.searches.length, 1, 'one search'); assert.match(r.L.searches[0].query, /baking flowers/i, 'the search is the flour sentence'); assert.doesNotMatch(r.L.searches[0].query, /bread|weekend/i, 'not the sentence before it');
    assert.deepEqual(r.L.heardAsks, [FLOUR], 'the heard-word check ran, on the flour sentence');
    assert.equal(third.routes.find(x => x.lookup)?.lookup.source, 'offer');
    const hc = third.routes.find(x => x.heardCheck)?.heardCheck; assert.equal(hc?.outcome, 'nothing-misheard'); assert.equal(hc?.used, false); assert.ok(Number.isFinite(hc?.ms));
  } finally { r.done(); }
});
await provesAsync({ ...C, id: 'v6886.s5a.k4c_a_short_reply_still_takes_his_last_request_from_history_and_five_words_are_their_own_subject', sourceRef: 'hybridBrain.ts askedSubject (history for a turn under OWN_SUBJECT_WORDS)' }, async () => {
  const QUESTION = 'Which flowers grow well in the shade?';
  /** A new conversation: his question (answered), then `text` (a turn the decision wants fresh information for, no lookup answers it, her reply asks). */
  const offerAfter = async (text: string) => {
    const r = rig({ decide: t => (t === QUESTION ? LIGHT : FRESH), reply: t => (t === QUESTION ? 'Ferns and hostas do well.' : ASKS) });
    try { await r.ready(); await r.ask(QUESTION); const t = await r.ask(text); assert.equal(r.L.searches.length, 0, `"${text}" ran no lookup`); return t.route.offer?.subject as string | undefined; } finally { r.done(); }
  };
  assert.equal(await offerAfter('Sure.'), QUESTION, 'a one-word reply is not a subject of its own: his last request in history is');
  assert.equal(await offerAfter('Do that one then.'), QUESTION, 'four words still read the history');
  assert.equal(await offerAfter('That is the one then.'), 'That is the one then.', 'five words are the subject of the offer made on them');
});

/* ── K5: the learned copy is read before the first decision and before Apple's session opens ── */
const LESSONS_TEXT = 'Lessons from your own turns: a question about a tide table is a web lookup.';
const rulesBody = (extra: Record<string, unknown> = {}) => ({ thresholds: { minSamples: 5, demoteRate: 0.3, windowTurns: 50 }, rules: [], changes: [], lessons: { rev: 3, text: LESSONS_TEXT }, fit: { minScore: null }, habits: { rev: 2, deep: '', apple: 'Keep light answers to one short sentence.' }, ...extra });
/** The telemetry launcher with the first rules read held by the test (`reads[0].release()` answers it; later reads answer at once); `count` counts the reads. */
function rulesLauncher(mode: 'at-once' | 'held' | 'failing' = 'held') {
  const reads: Array<{ release: () => void }> = []; let count = 0;
  const f = (async (input: RequestInfo | URL) => {
    if (!String(input).includes('/telemetry/rules')) return new Response('{}', { status: 200, headers: { 'Content-Type': 'application/json' } });
    count++;
    if (mode === 'failing') return new Response(JSON.stringify({ error: 'down' }), { status: 500, headers: { 'Content-Type': 'application/json' } });
    if (mode === 'at-once' || count > 1) return new Response(JSON.stringify(rulesBody()), { status: 200, headers: { 'Content-Type': 'application/json' } });   // 'held' holds the first read only
    return new Promise<Response>(res => reads.push({ release: () => res(new Response(JSON.stringify(rulesBody()), { status: 200, headers: { 'Content-Type': 'application/json' } })) }));
  }) as typeof fetch;
  return { f, reads, count: () => count };
}
const NO_LESSONS = { lessons: null, fit: null, habits: null };
proves({ ...C, id: 'v6886.s5a.k5_setLearnedForTests_sets_the_copy_and_whether_it_was_read', sourceRef: 'telemetry/client.ts setLearnedForTests, learnedRead, learnedNow' }, () => {
  setLearnedForTests(NO_LESSONS, false); assert.equal(learnedRead(), false, 'a fresh page has read nothing');
  setLearnedForTests({ lessons: { rev: 1, text: 'x' }, fit: null, habits: null }); assert.equal(learnedRead(), true, 'by default a test copy counts as read'); assert.equal(learnedNow().lessons?.text, 'x');
  setLearnedForTests(NO_LESSONS, false);
});
await provesAsync({ ...C, id: 'v6886.s5a.k5_readLearned_awaits_the_first_read_bounded_and_is_immediate_once_read', sourceRef: 'telemetry/client.ts readLearned(boundMs, read), routingRulesForRouter' }, async () => {
  try {
    // an injected read that finishes in time: the copy is read (the injected read sets nothing itself, so the flag stays down)
    setLearnedForTests(NO_LESSONS, false);
    const L = rulesLauncher('held'); setTelemetryTransportForTests(L.f);
    const p = readLearned(2000); await until(() => L.reads.length === 1, 'the rules read started');
    assert.equal(learnedRead(), false, 'not read until the launcher answers'); L.reads[0].release();
    assert.equal(await p, true, 'read within the bound'); assert.equal(learnedRead(), true); assert.equal(learnedNow().lessons?.text, LESSONS_TEXT); assert.equal(learnedNow().habits?.apple, 'Keep light answers to one short sentence.');
    // once read: immediate, no second read
    const t0 = Date.now(); assert.equal(await readLearned(5000), true); assert.ok(Date.now() - t0 < 100, 'immediate once read'); assert.equal(L.count(), 1, 'no second read');
    // a read slower than the bound: the bound ends the wait, the answer is false, nothing throws, the copy stays empty
    setLearnedForTests(NO_LESSONS, false); const S = rulesLauncher('held'); setTelemetryTransportForTests(S.f);
    const slow = await readLearned(30); assert.equal(slow, false, 'bounded: the read was not finished'); assert.equal(learnedNow().lessons, null);
    S.reads[0].release(); await settle(30); assert.equal(learnedRead(), true, 'the read that was still in flight lands later and the copy fills');
    // a failing read: false, no throw, the copy stays empty
    setLearnedForTests(NO_LESSONS, false); const F = rulesLauncher('failing'); setTelemetryTransportForTests(F.f);
    assert.equal(await readLearned(500), false); assert.equal(learnedRead(), false); assert.equal(learnedNow().lessons, null);
    // an injected read function is the one used
    let called = 0; assert.equal(await readLearned(50, async () => { called++; }), false, 'an injected read that sets nothing leaves the flag down'); assert.equal(called, 1);
    assert.equal(await readLearned(50, () => { throw new Error('sync throw'); }).catch(() => 'threw'), 'threw', 'a read that throws before it returns a promise is the caller\'s fault');
  } finally { setTelemetryTransportForTests(null); setLearnedForTests(NO_LESSONS, false); }
});

/** The default router (its own decision and facts over the scripted native transport) on a text no light rule recognizes. */
const TURN1 = 'Could you walk me through how glaciers carve a valley over thousands of years?';
function nativeDecisions() {
  const decisions: Array<{ instructions: string; schema: string }> = [];
  const f = (async (input: RequestInfo | URL, init?: RequestInit) => {
    if (!String(input).endsWith('/tai/native/invoke')) return new Response('{}', { status: 404, headers: { 'Content-Type': 'application/json' } });
    const b = JSON.parse(String(init?.body)); if (b.op !== 'decide') return new Response('{}', { status: 404 });
    const schema = String(b.args.schema.name); const values = schema === 'TaiTurnFacts' ? { request: 'none' } : { intent: 'unknown', fast_lane_ok: false, needs_fresh_information: false, reasoning_depth: 'moderate', needs_frontier: false, about_ty: false };
    if (schema !== 'TaiTurnFacts') decisions.push({ instructions: String(b.args.instructions), schema });
    return new Response(JSON.stringify({ t: 'result', result: { values, ms: 5 }, receipt: {} }) + '\n', { status: 200, headers: { 'Content-Type': 'application/x-ndjson' } });
  }) as typeof fetch;
  return { decisions, f };
}
const ctxFor = (id: string) => ({ turnIndex: 1, sessionId: 'k5', currentTurnId: id, history: [], onText: () => undefined, onRoute: () => undefined }) as unknown as TaiResponderContext;
await provesAsync({ ...C, id: 'v6886.s5a.k5_the_first_decision_of_a_page_carries_the_lessons_when_the_rules_read_lands_in_time', sourceRef: 'router.ts createTypedRouter (awaits the bounded first rules read before decide), telemetry/client.ts learnedRead' }, async () => {
  const N = nativeDecisions(); setNativeTransportForTests(N.f);
  try {
    assert.ok(RULES_READ_BOUND_MS >= 200, 'the bound leaves room for a read that takes 120 ms');
    // turn 1 of a page: nothing read yet, the read answers 120 ms later (inside the bound)
    setLearnedForTests(NO_LESSONS, false);
    const L = rulesLauncher('held'); setTelemetryTransportForTests(L.f);
    const route = createTypedRouter({ record: () => undefined });
    const run = route(TURN1, ctxFor('t1'), { appleReady: true });
    await until(() => L.reads.length >= 1, 'the rules read started');
    assert.equal(N.decisions.length, 0, 'the decision waits for the first read (it did not run on the empty copy)');
    await settle(120); L.reads[0].release();
    const d1 = await run;
    assert.equal(N.decisions.length, 1, 'one decision'); assert.ok(N.decisions[0].instructions.includes(LESSONS_TEXT), 'the first decision\'s instructions carry the lessons');
    assert.equal(d1.tier, 'apple-model', 'a model decision, not a light rule');
    // turn 2 asks again with the copy already read: no wait on a read, the lessons are there
    const before = Date.now(); const route2 = await route(TURN1 + ' Please.', ctxFor('t2'), { appleReady: true });
    assert.equal(N.decisions.length, 2); assert.ok(N.decisions[1].instructions.includes(LESSONS_TEXT)); assert.ok(Date.now() - before < RULES_READ_BOUND_MS, 'turn 2 did not wait on a read'); assert.equal(route2.tier, 'apple-model');
  } finally { setNativeTransportForTests(null); setTelemetryTransportForTests(null); setLearnedForTests(NO_LESSONS, false); }
});
await provesAsync({ ...C, id: 'v6886.s5a.k5_a_rules_read_slower_than_the_bound_does_not_hold_the_first_decision_and_a_failing_read_does_not_stop_it', sourceRef: 'router.ts RULES_READ_BOUND_MS, readLearned never throws' }, async () => {
  const N = nativeDecisions(); setNativeTransportForTests(N.f);
  try {
    setLearnedForTests(NO_LESSONS, false);
    const S = rulesLauncher('held'); setTelemetryTransportForTests(S.f);
    const route = createTypedRouter({ record: () => undefined });
    const late = realSetTimeout(() => S.reads[0]?.release(), RULES_READ_BOUND_MS + 400);   // the stuck read lands after the bound (a live timer keeps the test's loop open; the router's own bound timer is not)
    const t0 = Date.now(); const d = await route(TURN1, ctxFor('s1'), { appleReady: true }); const took = Date.now() - t0;
    assert.equal(d.tier, 'apple-model'); assert.equal(N.decisions.length, 1);
    assert.ok(took >= RULES_READ_BOUND_MS - 50, `the decision waited for the bound (${took} ms), not for the stuck read`); assert.ok(took < RULES_READ_BOUND_MS + 1500, `and not much longer (${took} ms)`);
    assert.ok(!N.decisions[0].instructions.includes(LESSONS_TEXT), 'the read had not landed: the decision runs without lessons rather than hold the turn');
    await until(() => learnedRead(), 'the late read landed', 3000); clearTimeout(late); assert.ok(learnedNow().lessons?.text === LESSONS_TEXT, 'it fills the copy for the turns after');
    // a failing read: the decision still runs, once
    setLearnedForTests(NO_LESSONS, false); const F = rulesLauncher('failing'); setTelemetryTransportForTests(F.f); N.decisions.length = 0;
    const route2 = createTypedRouter({ record: () => undefined });
    const d2 = await route2(TURN1, ctxFor('s2'), { appleReady: true }); assert.equal(d2.tier, 'apple-model'); assert.equal(N.decisions.length, 1, 'one decision');
  } finally { setNativeTransportForTests(null); setTelemetryTransportForTests(null); setLearnedForTests(NO_LESSONS, false); }
});

/* ── K5: Apple's session opens with the learned habits; the check-up asks under what a light turn runs under ── */
const posted: Array<Record<string, any>> = [];
async function evalsPosted(): Promise<string | undefined> {
  const realFetch = globalThis.fetch; posted.length = 0;
  globalThis.fetch = (async (_u: unknown, init?: { body?: string }) => { posted.push(JSON.parse(init?.body ?? '{}')); return new Response(JSON.stringify({ runId: 'r' }), { headers: { 'content-type': 'application/json' } }); }) as never;
  try { await evalsRun({ skillIds: ['carries-conversation'], subjects: ['apple'], size: 'quick' }); } finally { globalThis.fetch = realFetch; }
  return posted[0]?.appleLightInstructions;
}
const HABIT = 'Keep light answers to one short sentence.';
await provesAsync({ ...C, id: 'v6886.s5a.k5_before_any_session_the_checkup_asks_under_the_light_persona_with_the_learned_habits', sourceRef: 'insights/client.ts appleLightForEvals (readLearned, appleLightOpened null)' }, async () => {
  try {
    assert.equal(appleLightOpened(), null, 'the premise: no Apple session has opened in this page');
    setLearnedForTests(NO_LESSONS, false);
    const L = rulesLauncher('held'); setTelemetryTransportForTests(L.f);
    const p = evalsPosted(); await until(() => L.reads.length >= 1, 'the check-up read the learned copy'); L.reads[0].release();
    const light = await p;
    assert.ok(light, 'the run carries light instructions'); assert.ok(light!.includes(HABIT), 'the learned habit is in what the check-up asks under');
    assert.ok(light!.endsWith(`${APPLE_IDENTITY_LINE}\n\n${NO_TOOLS_NEEDED_LINE}`), 'and it still closes on the identity line and the no-tools sentence');
  } finally { setTelemetryTransportForTests(null); setLearnedForTests(NO_LESSONS, false); }
});

type Sent = Array<{ op: string; args: Record<string, any> }>;
const appleStandIn = (sent: Sent) => (async (_app: string, _module: string, op: string, args: Record<string, any>) => {
  sent.push({ op, args });
  if (op === 'availability') return { result: { state: 'available', detail: '', osBuild: 'test' }, receipt: {} };
  if (op === 'open') return { result: { guardrails: 'default', workingProfile: 'turn-profiles', profiles: 'native', turnLine: true }, receipt: {} };
  if (op === 'countTokens') return { result: { counts: (args.texts as string[]).map(t => Math.ceil(t.length / 4)) }, receipt: {} };
  return { result: {}, receipt: {} };
}) as never;
await provesAsync({ ...C, id: 'v6886.s5a.k5_apples_session_opens_with_the_learned_habits_and_prepare_never_waits_past_the_bound', sourceRef: 'appleBrain.ts prepare (readLearned(800) beside the note), appleLightOpened' }, async () => {
  try {
    // the rules read lands 100 ms into prepare: the session opens with the habits, so the light profile carries them from its first turn
    setLearnedForTests(NO_LESSONS, false);
    const L = rulesLauncher('held'); setTelemetryTransportForTests(L.f);
    const sent: Sent = [], brain = createAppleBrain({ invoke: appleStandIn(sent), tools: true, sessionPrefix: 'k5', loadNote: async () => undefined });
    const prep = brain.prepare!(new AbortController().signal); await until(() => L.reads.length === 1, 'prepare read the learned copy');
    assert.equal(sent.filter(s => s.op === 'open').length, 0, 'the session is not opened before the read is in'); await settle(100); L.reads[0].release(); await prep;
    const opens = sent.filter(s => s.op === 'open'); assert.ok(opens.length >= 1);
    const withLight = opens.find(o => o.args.lightInstructions); assert.ok(withLight, 'the tool session opened with the light profile');
    assert.ok(String(withLight!.args.lightInstructions).includes(HABIT), 'the light instructions carry the learned habit from the first open');
    assert.equal(appleLightOpened(), withLight!.args.lightInstructions, 'the brain keeps what its session opened with, for the check-up');
    assert.equal(opens.filter(o => o.args.lightInstructions).length, 1, 'opened once, not reopened when the habits arrived'); await brain.close?.();
    // read already done: prepare adds no second read
    const sent2: Sent = [], b2 = createAppleBrain({ invoke: appleStandIn(sent2), tools: true, sessionPrefix: 'k5b', loadNote: async () => undefined });
    await b2.prepare!(new AbortController().signal); assert.equal(L.count(), 1, 'a copy already read is not read again'); await b2.close?.();
    // a read that never lands: prepare still finishes inside its bound (800 ms) and the session opens without habits
    setLearnedForTests(NO_LESSONS, false); const S = rulesLauncher('held'); setTelemetryTransportForTests(S.f);
    const sent3: Sent = [], b3 = createAppleBrain({ invoke: appleStandIn(sent3), tools: true, sessionPrefix: 'k5c', loadNote: async () => undefined });
    const t0 = Date.now(); await b3.prepare!(new AbortController().signal); const took = Date.now() - t0;
    assert.ok(took < 800 + 2500, `prepare did not wait on a stuck read (${took} ms)`); assert.ok(sent3.some(s => s.op === 'open'), 'the session opened without habits');
    assert.ok(!String(sent3.find(s => s.op === 'open' && s.args.lightInstructions)?.args.lightInstructions ?? '').includes(HABIT), 'no habit was invented'); await b3.close?.();
  } finally { setTelemetryTransportForTests(null); setLearnedForTests(NO_LESSONS, false); }
});
await provesAsync({ ...C, id: 'v6886.s5a.k5_after_a_session_opened_the_checkup_asks_under_exactly_what_it_opened_with', sourceRef: 'insights/client.ts appleLightForEvals → appleLightOpened()' }, async () => {
  try {
    assert.ok(appleLightOpened(), 'the premise: the test above opened a session with light instructions');
    setLearnedForTests(NO_LESSONS);   // the copy says nothing now; the opened text is what counts
    assert.equal(await evalsPosted(), appleLightOpened(), 'the check-up carries what the last session really opened with');
  } finally { setLearnedForTests(NO_LESSONS, false); }
});

finishEvidenceSuite('v6.8.8.6 session 5A Gate K: the heard-word check says what it came to (K4a), an offer is about the turn it was made on (K4c), the first decision carries the lessons and Apple opens with the learned habits (K5): all production assertions passed');
