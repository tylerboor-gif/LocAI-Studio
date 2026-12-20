// v6.8.8.9 session 2, Gate 0 (0.2) and Gate A (A5): the replay's two holes closed (f2 is answered in her own words, h1 says what the thing is)
// and the step `replay-rejudge` (probes/replay.mjs promptReadMetrics, priorRuns, runRejudge): the newest run's prompt reading, first turns and
// later turns apart, and the stored runs re-judged with this build's judge. Made-up records, fixed clocks, a stubbed launcher; $0, no Mac,
// no model, no call.
// Proves: judgeTurn on f2 (a called tool, a hold, no words heard: a miss with an `inWords` check; her words heard and no call: right) and on h1
// (a reply that does not say microphone or mic misses; "a dynamic microphone" is right); promptReadMetrics splits first-of-conversation turns
// from later ones (medians, -1 when none, uncached counts); priorRuns picks the newest finished localSeat run before the current one and the
// private cloud's runs (not localSeat, not paidSeat), and reports pccBestRight; runRejudge against a fake launcher: REJUDGED, the codes when
// there is no run or no launcher; the list entry (partOf replay, in stage replay-1 after replay).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';
import { judgeTurn, MISS_WORDS, EXPECT_ORDER, REPLAY_SUITE } from './probes/replay-lib.mjs';
import { promptReadMetrics, priorRuns, runRejudge, warmReadMetrics, WARM_STATES, WARM_DIFFERS } from './probes/replay.mjs';
import * as step from './probes/replay-rejudge.mjs';

const root = fileURLToPath(new URL('../..', import.meta.url));
const script = JSON.parse(readFileSync(join(root, 'scripts', 'probe', 'replay-script.json'), 'utf8')).turns;
const list = JSON.parse(readFileSync(join(root, 'scripts', 'probe', 'probe-list.json'), 'utf8'));
const turnOf = (id) => script.find((t) => t.id === id);
const textOf = (id) => turnOf(id).text;
/** A made-up turn record for a scripted sentence. */
const rec = (id, at, o = {}) => ({ at, text: { prompt: textOf(id), response: o.response ?? 'Sure thing.' }, route: o.route ?? {}, stages: 'stages' in o ? o.stages : { firstAudioOut: 1 }, ...(o.qwen ? { qwen: o.qwen } : {}) });
const check = (j, name) => j.checks.find((c) => c.name === name);
const quiet = () => ({ write() {} });

/* ── f2 and h1 ─────────────────────────────────────────────────────────────────────────────────────────────── */
test('the script: f2 expects inWords, h1 expects microphone or mic; inWords is a known expectation the judge orders', () => {
  assert.equal(turnOf('f2').expect.inWords, true); assert.deepEqual(turnOf('h1').expect.has, ['microphone', 'mic']);
  assert.ok(EXPECT_ORDER.includes('inWords')); assert.ok(EXPECT_ORDER.indexOf('hold') < EXPECT_ORDER.indexOf('inWords')); assert.equal(typeof MISS_WORDS.inWords, 'string');
});

test('f2: a tool called on the turn is not right, with an inWords miss naming it; her words heard and no call is right', () => {
  const f2 = turnOf('f2');
  const waited = judgeTurn(f2, [rec('f2', 100, { response: 'Okay, the first one.', route: { deepTool: { called: ['wait'], ran: 'wait', outcome: 'answered' } } })]);
  assert.equal(waited.right, false); assert.equal(check(waited, 'inWords').ok, false); assert.ok(check(waited, 'inWords').why.startsWith(MISS_WORDS.inWords), 'the miss is the inWords one');
  assert.match(check(waited, 'inWords').why, /wait/i, 'it names what she called'); assert.equal(check(waited, 'noErrand').ok, true, 'the others are as they were');
  const spoke = judgeTurn(f2, [rec('f2', 100, { response: 'Sure, just the first one: your charger.' })]);
  assert.equal(spoke.right, true); assert.equal(check(spoke, 'inWords').ok, true);
  assert.equal(judgeTurn(f2, [rec('f2', 100, { route: { deepTool: { called: [] } } })]).right, true, 'an empty called list is no call');
  const held = judgeTurn(f2, [rec('f2', 100, { route: { request: 'hold' } })]); assert.equal(check(held, 'inWords').ok, false); assert.match(check(held, 'inWords').why, /held/);
  const silent = judgeTurn(f2, [rec('f2', 100, { response: 'Fine.', stages: {} })]); assert.equal(check(silent, 'inWords').ok, false, 'her words never heard (no first audio)');
  const empty = judgeTurn(f2, [rec('f2', 100, { response: '' })]); assert.equal(check(empty, 'inWords').ok, false, 'no words of hers');
  const hostOnly = judgeTurn(f2, [rec('f2', 100, { response: 'LocAI did it.', route: { host: { kind: 'status', whole: true } } })]); assert.equal(check(hostOnly, 'inWords').ok, false, 'LocAI\'s line is not her words');
  assert.equal(judgeTurn(f2, [rec('f2', 100, { response: 'Okay.', route: { deepTool: { called: ['look_up'] } } }), rec('f2', 200, { response: 'The first one.' })]).right, false, 'a call on any record of the turn counts');
});

test('h1: a reply that does not say what the thing is misses; "a dynamic microphone" is right', () => {
  const h1 = turnOf('h1');
  const miss = judgeTurn(h1, [rec('h1', 100, { response: 'The SM7B is a compact recorder many people like.' })]);
  assert.equal(miss.right, false); assert.equal(check(miss, 'has').ok, false); assert.match(check(miss, 'has').why, /"microphone" or "mic"/);
  const hit = judgeTurn(h1, [rec('h1', 100, { response: 'It is a dynamic microphone, good for vocals.' })]); assert.equal(hit.right, true); assert.equal(check(hit, 'has').ok, true);
  assert.equal(judgeTurn(h1, [rec('h1', 100, { response: 'A solid mic for vocals.' })]).right, true, '"mic" as a whole word');
  assert.equal(judgeTurn(h1, [rec('h1', 100, { response: 'A solid micro-sized recorder.' })]).right, false, '"micro" is not "mic"');
  assert.equal(check(judgeTurn(h1, [rec('h1', 100, { response: 'A dynamic microphone.', route: { lookup: { q: 'sm7b' } } })]), 'noLookup').ok, false, 'noLookup still holds');
});

/* ── promptReadMetrics ─────────────────────────────────────────────────────────────────────────────────────── */
const q = (cached, readMs) => ({ cachedPromptTokens: cached, promptReadMs: readMs });
test('promptReadMetrics: first turns of each conversation and later turns apart, medians, uncached counts, -1 when none', () => {
  assert.equal(turnOf('a1').conversation, 'a'); assert.equal(turnOf('a2').conversation, 'a'); assert.equal(turnOf('b1').conversation, 'b');
  const SINCE = 1000;
  const records = [
    rec('a1', 1100, { qwen: q(0, 12000) }), rec('b1', 1200, { qwen: q(0, 13000) }),
    rec('a2', 1300, { qwen: q(3000, 900) }), rec('a3', 1400, { qwen: q(3200, 700) }), rec('a4', 1500, { qwen: q(0, 5000) }),
    rec('c1', 1600), rec('a5', 900, { qwen: q(9999, 1) }),   // c1 has no reading; a5 is from before the run
    { at: 1700, text: { prompt: 'A sentence that is not in the script.' }, qwen: q(5, 5) }];
  const m0 = promptReadMetrics(records, script, SINCE);
  // v6.8.8.9 s3 (A4, rule 19): the result now also holds the warm-read counts (warmReadMetrics, tested below); here, the eight numbers it held before
  const BASE = ['firstTurnsRead', 'firstCachedMedian', 'firstReadMsMedian', 'firstUncached', 'laterTurnsRead', 'laterCachedMedian', 'laterReadMsMedian', 'laterUncached'];
  const baseOf = (x) => Object.fromEntries(BASE.map((k) => [k, x[k]]));
  const m = baseOf(m0);
  assert.deepEqual(m, { firstTurnsRead: 2, firstCachedMedian: 0, firstReadMsMedian: 12500, firstUncached: 2, laterTurnsRead: 3, laterCachedMedian: 3000, laterReadMsMedian: 900, laterUncached: 1 });
  const none = baseOf(promptReadMetrics([rec('a1', 1100)], script, SINCE));
  assert.deepEqual(none, { firstTurnsRead: 0, firstCachedMedian: -1, firstReadMsMedian: -1, firstUncached: 0, laterTurnsRead: 0, laterCachedMedian: -1, laterReadMsMedian: -1, laterUncached: 0 });
  assert.deepEqual(baseOf(promptReadMetrics([], script)), none, 'no records, no since');
  const onlyRead = promptReadMetrics([rec('a2', 1100, { qwen: { promptReadMs: 400 } })], script, 0);
  assert.deepEqual([onlyRead.laterTurnsRead, onlyRead.laterCachedMedian, onlyRead.laterReadMsMedian, onlyRead.laterUncached], [1, -1, 400, 1], 'a reading with no cached count: counted as uncached');
  for (const v of Object.values(m0)) assert.equal(typeof v, 'number', 'numbers only');
});

const warm = (state, kind, toolsSame, o = {}) => ({ cachedPromptTokens: 0, promptReadMs: 1000, ...o, warmRead: { state, ...(kind ? { differs: { kind, toolsSame } } : {}) } });
test('warmReadMetrics: the warm read\'s states, the kinds of difference, tools that differed and nothing cached, counted from the turn records', () => {
  const r = (id, at, qwen) => rec(id, at, { qwen });
  const first = [r('a1', 1, warm('pending', 'system-slow', true)), r('b1', 2, warm('read', 'none', true))];
  const later = [r('a2', 3, warm('remembered', 'none', true, { cachedPromptTokens: 3000 })), r('a3', 4, warm('remembered', 'this-turn', false, { cachedPromptTokens: 2600 })), r('a4', 5, warm('failed', 'earlier-reply', false)),
    r('a5', 6, { cachedPromptTokens: 100, promptReadMs: 50 }),   // no warm read on the record: state none, no kind
    { at: 7, text: { prompt: 'a record with no Qwen reading' } }];
  const f = warmReadMetrics('first', first), l = warmReadMetrics('later', later);
  assert.equal(f.firstWarmPending, 1); assert.equal(f.firstWarmRead, 1); assert.equal(f.firstWarmNone, 0); assert.equal(f.firstDiffersSystemSlow, 1); assert.equal(f.firstDiffersNone, 1);
  assert.equal(f.firstToolsDiffer, 0); assert.equal(f.firstNothingCached, 2, 'both first turns had nothing cached');
  assert.equal(l.laterWarmRemembered, 2); assert.equal(l.laterWarmFailed, 1); assert.equal(l.laterWarmNone, 1, 'a reading with no warm read counts as none'); assert.equal(l.laterWarmPending, 0);
  assert.equal(l.laterDiffersNone, 1); assert.equal(l.laterDiffersThisTurn, 1); assert.equal(l.laterDiffersEarlierReply, 1); assert.equal(l.laterToolsDiffer, 2, 'tools differ on two turns');
  assert.equal(l.laterNothingCached, 1, 'only the failed warm read left nothing cached'); assert.ok(!Object.keys(f).some((k) => k.startsWith('later')) && !Object.keys(l).some((k) => k.startsWith('first')), 'the prefix keeps first and later apart');
  // every state and every kind the code holds has its count, and nothing else but the two totals
  for (const st of WARM_STATES) assert.ok(Object.keys(l).some((k) => k.toLowerCase() === `laterwarm${st.replace(/-/g, '')}`), `a count for state ${st}`);
  for (const k of WARM_DIFFERS) assert.ok(Object.keys(l).some((n) => n.toLowerCase() === `laterdiffers${k.replace(/-/g, '')}`), `a count for kind ${k}`);
  assert.equal(Object.keys(l).length, WARM_STATES.length + WARM_DIFFERS.length + 2);
  for (const v of Object.values(l)) assert.equal(Number.isInteger(v), true, 'counts only');
  assert.deepEqual(Object.values(warmReadMetrics('x', [])).filter((v) => v !== 0), [], 'no records: all zero');
  assert.equal(warmReadMetrics('x', [{ at: 1 }, null, { qwen: null }]).xWarmNone, 0, 'a record with no reading is not counted');
});
test('promptReadMetrics carries the warm-read counts for first turns and later turns apart', () => {
  const records = [rec('a1', 1100, { qwen: warm('pending', 'system-slow', true) }), rec('a2', 1300, { qwen: warm('remembered', 'none', true, { cachedPromptTokens: 3000 }) }), rec('a3', 1400, { qwen: warm('remembered', 'none', false, { cachedPromptTokens: 3100 }) })];
  const m = promptReadMetrics(records, script, 1000);
  assert.deepEqual([m.firstWarmPending, m.firstDiffersSystemSlow, m.firstNothingCached], [1, 1, 1]); assert.deepEqual([m.laterWarmRemembered, m.laterDiffersNone, m.laterToolsDiffer, m.laterNothingCached], [2, 2, 1, 0]);
  assert.equal(m.firstTurnsRead, 1); assert.equal(m.laterTurnsRead, 2);
});

/* ── priorRuns ─────────────────────────────────────────────────────────────────────────────────────────────── */
const M = 1_000_000;   // runs are a million apart; a run's window runs 60 s past its end
const run = (n, o = {}) => ({ suiteId: REPLAY_SUITE, event: 'replay-run', state: o.state ?? 'finished', metrics: { startedAt: n * M, endedAt: n * M + 100_000, ...(o.metrics ?? {}) } });
const maskOfMisses = (rightIds) => { let m = 0; script.forEach((t, i) => { if (!rightIds.includes(t.id)) m |= 1 << i; }); return m >>> 0; };
// f1 right plain; f2 right in words, wrong with a call; h1 right with "microphone", wrong with "recorder"
const f1 = (n) => rec('f1', n * M + 50_000, { response: 'A charger, a book and a hat.' });
const f2Right = (n) => rec('f2', n * M + 60_000, { response: 'Just the charger.' }), f2Wait = (n) => rec('f2', n * M + 60_000, { response: 'Just the charger.', route: { deepTool: { called: ['wait'] } } });
const h1Right = (n) => rec('h1', n * M + 70_000, { response: 'A dynamic microphone.' }), h1Wrong = (n) => rec('h1', n * M + 70_000, { response: 'A compact recorder.' });
const rows = [
  run(1, { metrics: {} }),                                 // a private-cloud run: all three right
  run(2, { metrics: { localSeat: true } }),                // an older local run: not the newest
  run(3, { metrics: { localSeat: true, shortList: true } }), // the newest local run before the current one
  run(4, { metrics: { shortList: false } }),               // a newer private-cloud run: two found, one right
  run(5, { metrics: { paidSeat: true } }),                 // a paid run: not the private cloud's
  run(6, { state: 'stopped' }),                            // not finished
  run(7, {}),                                              // the current run
  run(8, { metrics: { localSeat: true } }),                // after the current run
  run(0.5, {}),                                            // a private-cloud run the store holds no records for
];
const records = [f1(1), f2Right(1), h1Right(1), f1(2), f1(3), f2Wait(3), h1Right(3), f1(4), h1Wrong(4), f1(5), f2Right(5), h1Right(5), f1(6), f1(8), f2Right(8), h1Right(8)];
test('priorRuns: the newest finished local run before the current one, and the private cloud\'s runs (not local, not paid) with the best right', () => {
  const out = priorRuns(rows, { startedAt: 7 * M }, records, script, { ownerName: 'Pixel', now: 20 * M });
  assert.equal(out.priorLocalRight, 2, 'the newest local run: f1 and h1 right, f2 called wait'); assert.equal(out.priorLocalFound, 3);
  assert.equal(out.priorLocalMissMask, maskOfMisses(['f1', 'h1'])); assert.equal(out.priorLocalShortList, 1);
  assert.equal(out.pccRunsRejudged, 2, 'runs 1 and 4 (run 0.5 has no records; the paid, stopped and later runs are not counted)');
  assert.equal(out.priorPccRight, 1, 'the newest private-cloud run: f1 right, h1 says recorder'); assert.equal(out.priorPccFound, 2); assert.equal(out.priorPccMissMask, maskOfMisses(['f1'])); assert.equal(out.priorPccShortList, 0);
  assert.equal(out.pccBestRight, 3, 'the best of the private cloud\'s runs');
  for (const v of Object.values(out)) assert.equal(typeof v, 'number');
  // a run's own records are only those in its window: the same rows with the local run's records taken out give found 0
  const noLocal = priorRuns(rows, { startedAt: 7 * M }, records.filter((r) => r.at < 3 * M || r.at >= 4 * M), script, { ownerName: 'Pixel', now: 20 * M });
  assert.equal(noLocal.priorLocalFound, 0); assert.equal(noLocal.priorLocalRight, 0);
  // an earlier current run: only the runs before it
  const early = priorRuns(rows, { startedAt: 3 * M }, records, script, { ownerName: 'Pixel', now: 20 * M });
  assert.equal(early.pccRunsRejudged, 1); assert.equal(early.pccBestRight, 3); assert.equal(early.priorPccRight, 3);
  assert.deepEqual([early.priorLocalFound, early.priorLocalRight, early.priorLocalShortList], [1, 1, 0], 'the older local run (2): only f1 is in its window, right; no short list');
  // nothing before the current run
  assert.deepEqual(priorRuns(rows, { startedAt: 0.1 * M }, records, script, {}), { pccRunsRejudged: 0 });
  assert.deepEqual(priorRuns([], { startedAt: 7 * M }, records, script), { pccRunsRejudged: 0 });
  assert.deepEqual(priorRuns(undefined, { startedAt: 7 * M }, records, script), { pccRunsRejudged: 0 });
});

/* ── runRejudge ────────────────────────────────────────────────────────────────────────────────────────────── */
const json = (body, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
function launcherStub({ runs = rows.filter((x) => x.metrics.startedAt !== 8 * M), turns = [...records, rec('a1', 7 * M + 10_000, { qwen: q(0, 12000) }), rec('a2', 7 * M + 20_000, { qwen: q(3100, 800) })] } = {}) {
  const urls = [];
  const fetchImpl = async (url) => {
    const path = String(url).replace('http://127.0.0.1:8890', ''); urls.push(path);
    if (path.startsWith('/tai/telemetry/bench')) return json({ runs });
    if (path.startsWith('/tai/telemetry/turns')) return json({ turns });
    return json({}, 404);
  };
  return { fetchImpl, urls };
}
const ctx = (over = {}) => ({ platform: 'darwin', out: quiet(), replayScript: script, ownerName: 'Pixel', now: () => 20 * M, ...over });
test('runRejudge against a fake launcher: REJUDGED with the prompt reading and the prior runs; only the launcher\'s bench and turns are read', async () => {
  const s = launcherStub(); const r = await runRejudge(ctx({ fetchImpl: s.fetchImpl }));
  assert.equal(r.status, 'pass'); assert.equal(r.code, 'REJUDGED');
  assert.deepEqual([r.metrics.firstTurnsRead, r.metrics.firstReadMsMedian, r.metrics.firstCachedMedian, r.metrics.laterTurnsRead, r.metrics.laterCachedMedian, r.metrics.laterReadMsMedian], [1, 12000, 0, 1, 3100, 800]);
  assert.equal(r.metrics.priorLocalRight, 2); assert.equal(r.metrics.pccBestRight, 3); assert.equal(r.metrics.pccRunsRejudged, 2);
  for (const v of Object.values(r.metrics)) assert.equal(typeof v, 'number', 'numbers only');
  assert.equal(s.urls.length, 2); assert.ok(s.urls[0].startsWith(`/tai/telemetry/bench?suite=${REPLAY_SUITE}`)); assert.ok(s.urls[1].startsWith('/tai/telemetry/turns'));
  assert.ok(s.urls.every((u) => !u.includes('/tai/pcc/') && !u.includes('generate')), 'no call');
});
test('runRejudge: NO_REPLAY_RUN with no run row, LOCAI_NOT_RUNNING when the launcher is down, an HTTP code when it refuses', async () => {
  assert.deepEqual(await runRejudge(ctx({ fetchImpl: launcherStub({ runs: [] }).fetchImpl })), { status: 'not-run', code: 'NO_REPLAY_RUN' });
  const dead = await runRejudge(ctx({ fetchImpl: async () => { throw Object.assign(new TypeError('fetch failed'), { cause: { code: 'ECONNREFUSED' } }); } })); assert.deepEqual([dead.status, dead.code], ['not-run', 'LOCAI_NOT_RUNNING']);
  const refused = await runRejudge(ctx({ fetchImpl: async () => json({}, 503) })); assert.deepEqual([refused.status, refused.code], ['fail', 'HTTP_503']);
});

test('the list: replay-rejudge is a part of replay, runs runRejudge, needs no --with-calls, and is in stage replay-1 after replay', () => {
  const e = list.probes['replay-rejudge'];
  assert.ok(e, 'the entry exists'); assert.equal(e.partOf, 'replay'); assert.notEqual(e.withCalls, true); assert.equal(e.platform, 'darwin'); assert.equal(e.kind, 'module'); assert.equal(e.module, 'scripts/probe/probes/replay-rejudge.mjs');
  assert.equal(step.run, runRejudge);
  const stage = list.stages['replay-1']; assert.ok(stage.includes('replay-rejudge')); assert.ok(stage.indexOf('replay-rejudge') > stage.indexOf('replay'));
});
