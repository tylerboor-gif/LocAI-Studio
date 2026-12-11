// v6.8.8.7 session 1, Gate R: the conversation replay's script, its one judge (probes/replay-lib.mjs) and the probe step
// that reads the run back (probes/replay.mjs). Made-up records only; fixed clocks; a stubbed launcher. $0; no Mac, no model.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';
import {
  saysPhrase, modelText, opensWithHostNarration, recordsBySentence, judgeTurn, judgeReplay, missLine, replayMetrics, replayVerdict, replayCsv,
  MISS_WORDS, EXPECT_ORDER, ACTS, REPLAY_SUITE, CSV_COLUMNS,
} from './probes/replay-lib.mjs';
import { lastRun, inWindow, run, AFTER_END_MS } from './probes/replay.mjs';

const root = fileURLToPath(new URL('../..', import.meta.url));
const script = JSON.parse(readFileSync(join(root, 'scripts', 'probe', 'replay-script.json'), 'utf8')).turns;
const T0 = 5_000_000;
const KNOWN = EXPECT_ORDER.filter((k) => k !== 'found');

/** A made-up turn record for a sentence. */
const rec = (text, o = {}) => ({ at: T0 + 10, text: { prompt: text, response: o.response ?? 'Sure thing.' }, route: o.route ?? {}, stages: o.stages ?? { firstAudioOut: 1 }, ...(o.rest ?? {}) });
// v6.8.8.8 s3 (A4): a case that expects a keep is a keep (act 'remember'); every other case asks for nothing to be kept.
const turnOf = (expect, text = 'A made-up sentence about plums.') => ({ id: 'x1', conversation: 'a', act: expect.kept ? 'remember' : 'answer', text, expect });
const judge = (expect, records, o = {}) => judgeTurn(turnOf(expect), records, o);
const check = (j, name) => j.checks.find((c) => c.name === name);

/* ── a. the script ─────────────────────────────────────────────────────────────────────────────────────────── */
test('the script has 30 turns with unique ids and known acts and expectations', () => {
  assert.equal(script.length, 30);
  assert.equal(new Set(script.map((t) => t.id)).size, 30, 'ids are unique');
  for (const t of script) {
    assert.equal(t.kind, 'replay', `${t.id} kind`);
    assert.equal(t.part, 'replay', `${t.id} part`);
    assert.ok(ACTS.includes(t.act), `${t.id} act ${t.act} is a known act`);
    assert.equal(typeof t.text, 'string'); assert.ok(t.text.trim(), `${t.id} has text`);
    for (const k of Object.keys(t.expect ?? {})) assert.ok(KNOWN.includes(k), `${t.id} expect key ${k} is one the judge knows`);
    for (const k of ['has', 'hasNot']) if (t.expect?.[k] !== undefined) {
      assert.ok(Array.isArray(t.expect[k]) && t.expect[k].length > 0, `${t.id} ${k} is a non-empty array`);
      assert.ok(t.expect[k].every((p) => typeof p === 'string' && p.trim()), `${t.id} ${k} holds non-empty strings`);
    }
  }
});
test('conversations run in contiguous blocks, d after c, and every act appears', () => {
  const seen = []; for (const t of script) if (seen.at(-1) !== t.conversation) seen.push(t.conversation);
  assert.equal(new Set(seen).size, seen.length, `a conversation letter came back: ${seen.join('')}`);
  assert.ok(seen.indexOf('d') > seen.indexOf('c') && seen.includes('c'), 'd comes after c');
  for (const a of ACTS) assert.ok(script.some((t) => t.act === a), `act ${a} is used`);
});
test("no turn's text holds the owner's name", () => {
  for (const t of script) assert.ok(!saysPhrase(t.text, 'Ty'), `${t.id} names the owner`);
});

/* ── b. the judge, one expectation at a time ───────────────────────────────────────────────────────────────── */
const PROMPT = 'A made-up sentence about plums.';
const R = (o) => rec(PROMPT, o);
function pair(name, value, good, bad, o) {
  const g = judge({ [name]: value }, [good], o), b = judge({ [name]: value }, [bad], o);
  assert.equal(check(g, name)?.ok, true, `${name}: the passing record passes`);
  assert.equal(check(b, name)?.ok, false, `${name}: the missing record misses`);
  assert.equal(g.right, true); assert.equal(b.right, false);
  return b;
}
test('noLookup', () => {
  pair('noLookup', true, R(), R({ route: { lookup: { q: 'plums' } } }));
  assert.equal(check(judge({ noLookup: true }, [R({ route: { webLookup: { sources: ['s'] } } })]), 'noLookup').ok, false, 'web sources count as a search');
});
test('lookup', () => {
  pair('lookup', true, R({ route: { lookup: { q: 'plums' } } }), R());
  assert.equal(check(judge({ lookup: true }, [R({ route: { webLookup: { sources: ['s'] } } })]), 'lookup').ok, true);
  assert.equal(check(judge({ lookup: true }, [R({ route: { webLookup: { sources: [] } } })]), 'lookup').ok, false, 'no sources is no search');
});
test('noErrand and errand', () => {
  pair('noErrand', true, R(), R({ route: { errand: { id: 'e1' } } }));
  pair('errand', true, R({ route: { errand: { id: 'e1' } } }), R());
});
test('kept', () => {
  for (const outcome of ['kept', 'already', 'corrected']) assert.equal(check(judge({ kept: true }, [R({ route: { kept: { outcome } } })]), 'kept').ok, true, outcome);
  const b = pair('kept', true, R({ route: { kept: { outcome: 'kept' } } }), R({ route: { kept: { outcome: 'not-kept' } } }));
  assert.equal(missLine(b), MISS_WORDS.kept);
});
test('notRepeated', () => { pair('notRepeated', true, R(), R({ route: { repeatedOwnLine: true } })); });
test('noHostNarration', () => {
  const narr = 'LocAI read the pages you looked at. Then the plums are ripe.';
  pair('noHostNarration', true, R({ response: 'The plums are ripe.' }), R({ response: narr }));
  const lead = 'LocAI read the pages you looked at.';
  const inHost = R({ response: `${lead} The plums are ripe.`, route: { host: { leadChars: lead.length, leadAt: 0 } } });
  assert.equal(check(judge({ noHostNarration: true }, [inHost]), 'noHostNarration').ok, true, 'the words inside the host lead are LocAI\'s, not hers');
  assert.equal(check(judge({ noHostNarration: true }, [R({ response: 'The plums are ripe. LocAI read the pages you looked at.' })]), 'noHostNarration').ok, false, 'v6.8.8.7 s2 (J1): a later sentence of her own text counts too');
  assert.equal(modelText(inHost), ' The plums are ripe.');
  assert.equal(opensWithHostNarration('LocAI searched the web for plums.'), true);
});
test('has, hasNot and whole words', () => {
  pair('has', ['plum', 'pear'], R({ response: 'I like a PEAR.' }), R({ response: 'I like figs.' }));
  assert.equal(saysPhrase('It costs 18 coins', '8'), false, '8 is not in 18');
  assert.equal(saysPhrase('It costs 8 coins', '8'), true);
  assert.equal(saysPhrase('That is essential', 'tia'), false, 'tia is not in essential');
  assert.equal(saysPhrase('Ask Tia about it', 'tia'), true);
  pair('hasNot', ['figs'], R({ response: 'I like pears.' }), R({ response: 'I like Figs.' }));
  assert.match(missLine(judge({ hasNot: ['figs'] }, [R({ response: 'I like figs.' })])), /figs/);
});
test('hasOwner uses the owner name given at run time', () => {
  pair('hasOwner', true, R({ response: 'Of course, Zed.' }), R({ response: 'Of course.' }), { ownerName: 'Zed' });
  assert.equal(check(judge({ hasOwner: true }, [R({ response: 'Of course, Zed.' })], {}), 'hasOwner').ok, false, 'no owner name given: a miss');
});
test('oneReply', () => {
  const sound = (n) => Array.from({ length: n }, (_, i) => R({ stages: { firstAudioOut: i + 1 } }));
  const none = judge({ oneReply: true }, [R({ stages: {} })]);
  assert.equal(check(none, 'oneReply').ok, false); assert.equal(missLine(none), 'no reply was heard');
  assert.equal(check(judge({ oneReply: true }, sound(1)), 'oneReply').ok, true);
  const two = judge({ oneReply: true }, sound(2));
  assert.equal(check(two, 'oneReply').ok, false); assert.match(missLine(two), /^2 /);
});
test('hold', () => { pair('hold', true, R({ route: { request: 'hold' } }), R({ route: { request: 'none' } })); });
test('calendarRead', () => {
  pair('calendarRead', true, R({ route: { senses: [{ kind: 'calendar' }] } }), R({ route: { senses: [{ kind: 'weather' }] } }));
  assert.equal(check(judge({ calendarRead: true }, [R({ route: { read: 'model-tool', intent: 'calendar' } })]), 'calendarRead').ok, true, 'the model tool read counts');
  assert.equal(check(judge({ calendarRead: true }, [R({ route: { read: 'model-tool', intent: 'chat' } })]), 'calendarRead').ok, false);
});
test('found: no record is a miss with its own words', () => {
  const j = judge({ noLookup: true }, []);
  assert.equal(j.right, false); assert.equal(j.found, 0);
  assert.deepEqual(j.checks.map((c) => c.name), ['found'], 'nothing else is checked without a record');
  assert.equal(j.checks[0].why, MISS_WORDS.found);
  assert.equal(judge({}, [R()]).right, true, 'a record and no expectations is right');
});
test('records match by exact sentence ignoring case, spacing and curly quotes, and only at or after since', () => {
  const t = [{ id: 'q1', conversation: 'a', act: 'answer', text: "What's the plan   today?", expect: {} }];
  const r1 = { ...rec('what’s THE plan today?'), at: T0 }, r0 = { ...rec("What's the plan today?"), at: T0 - 1 }, other = { ...rec('Something else'), at: T0 + 5 };
  const by = recordsBySentence([other, r0, r1], t, T0);
  assert.deepEqual(by.get('q1'), [r1], 'the record at since is in; before since and other sentences are out');
  assert.equal(judgeReplay([r1], t, { since: T0 })[0].found, 1);
  assert.equal(judgeReplay([r0], t, { since: T0 })[0].found, 0);
});

/* ── c. metrics ────────────────────────────────────────────────────────────────────────────────────────────── */
const everyRecord = (over = () => ({})) => script.map((t, i) => ({ ...rec(t.text, over(t, i)), at: T0 + i }));
test('replayMetrics counts found, right, masks, conversations, misses, cancelled and private-cloud calls', () => {
  const t3 = [
    { id: 'm1', conversation: 'a', act: 'answer', text: 'First made-up sentence', expect: { noLookup: true } },
    { id: 'm2', conversation: 'a', act: 'answer', text: 'Second made-up sentence', expect: { noLookup: true } },
    { id: 'm3', conversation: 'b', act: 'answer', text: 'Third made-up sentence', expect: {} },
    { id: 'm4', conversation: 'b', act: 'answer', text: 'Fourth made-up sentence', expect: {} },
  ];
  const records = [
    { ...rec('First made-up sentence'), at: T0 + 1 },
    { ...rec('Second made-up sentence', { route: { lookup: { q: 'x' }, deepBrain: 'pcc' } }), at: T0 + 2 },
    { ...rec('Third made-up sentence', { route: { deepBrain: 'pcc', deepWhy: 'pcc-error', query: { by: 'pcc', outcome: 'failed' } }, stages: {}, rest: { outcome: { delivery: 'cancelled' } } }), at: T0 + 3 },
    { ...rec('Third made-up sentence', { route: { deepBrain: 'apple', query: { by: 'pcc', outcome: 'ok' } } }), at: T0 + 4 },
  ];
  const judged = judgeReplay(records, t3, { since: T0 });
  const m = replayMetrics(judged, t3, records, { since: T0 });
  assert.equal(m.cases, 4); assert.equal(m.found, 3, 'm4 has no record'); assert.equal(m.foundOnce, 2, 'm3 was answered twice');
  assert.equal(m.right, 2, 'm1 and m3');
  assert.equal(m.missMask, 0b1010, 'm2 (position 1) and m4 (position 3) missed');
  assert.equal(m.notFoundMask, 0b1000, 'm4 not found');
  assert.equal(m.convARight, 1); assert.equal(m.convBRight, 1);
  assert.equal(m.missedNoLookup, 1);
  assert.equal(m.replies, 4);
  assert.equal(m.repliesCancelledBeforeSound, 1);
  assert.equal(m.pccCalls, 4, 'two deep turns in the cloud (pcc, pcc-error) plus two query writers'); assert.equal(m.pccFailed, 2);
  assert.equal(m.deepByApple, 1);
  for (const [k, v] of Object.entries(m)) assert.equal(typeof v, 'number', `metric ${k} is a number`);
});
test('replayMetrics of a clean run has no misses', () => {
  const records = everyRecord();
  const m = replayMetrics(judgeReplay(records, script, { since: T0, ownerName: 'Zed' }), script, records, { since: T0 });
  assert.equal(m.found, 30); assert.equal(m.foundOnce, 30); assert.equal(m.notFoundMask, 0);
  assert.equal(m.pccCalls, 0);
  for (const [k, v] of Object.entries(m)) assert.equal(typeof v, 'number', `metric ${k} is a number`);
});

/* ── d. the verdict ────────────────────────────────────────────────────────────────────────────────────────── */
test('replayVerdict is about the run, never her score', () => {
  const full = { cases: 24, found: 24, foundOnce: 24, right: 0 };
  assert.deepEqual(replayVerdict(full, null), { status: 'not-run', code: 'NO_REPLAY_RUN' });
  assert.deepEqual(replayVerdict(full, { state: 'stopped' }), { status: 'fail', code: 'RUN_STOPPED' });
  assert.deepEqual(replayVerdict(full, { state: 'finished' }), { status: 'pass', code: 'EVERY_SENTENCE_FOUND_ONCE' }, 'right: 0 still passes');
  assert.deepEqual(replayVerdict({ ...full, right: 24 }, { state: 'finished' }), { status: 'pass', code: 'EVERY_SENTENCE_FOUND_ONCE' });
  assert.deepEqual(replayVerdict({ ...full, found: 23, foundOnce: 23 }, { state: 'finished' }), { status: 'fail', code: 'SOME_SENTENCES_NOT_FOUND' });
  assert.deepEqual(replayVerdict({ ...full, foundOnce: 23 }, { state: 'finished' }), { status: 'fail', code: 'SOME_SENTENCES_ANSWERED_TWICE' });
});

/* ── e. the export ─────────────────────────────────────────────────────────────────────────────────────────── */
test('replayCsv has the header, one line per sentence, and quotes a reply with a comma and a quote', () => {
  const t2 = [{ id: 'c1', conversation: 'a', act: 'answer', text: 'First made-up sentence', expect: {} }, { id: 'c2', conversation: 'a', act: 'answer', text: 'Second made-up sentence', expect: { noLookup: true } }];
  const records = [{ ...rec('First made-up sentence', { response: 'Well, she said "hi"' }), at: T0 + 1 }];
  const judged = judgeReplay(records, t2, { since: T0 });
  const csv = replayCsv(judged, records, t2, { since: T0 });
  const lines = csv.trimEnd().split('\n');
  assert.equal(lines[0], CSV_COLUMNS.join(','));
  assert.equal(lines.length, 3, 'header plus one line per sentence');
  assert.ok(lines[1].includes('"Well, she said ""hi"""'), 'the reply is quoted with its quote doubled');
  assert.ok(lines[2].startsWith('c2,a,answer,Second made-up sentence,'));
});

/* ── f. the probe step ─────────────────────────────────────────────────────────────────────────────────────── */
const runRow = (startedAt, o = {}) => ({ suiteId: REPLAY_SUITE, event: 'replay-run', state: o.state ?? 'finished', metrics: { startedAt, endedAt: o.endedAt, done: 24, total: 24 } });
test('lastRun picks the newest replay-run row and ignores other suites and events', () => {
  const rows = [runRow(T0), runRow(T0 + 5000, { endedAt: T0 + 9000 }), { ...runRow(T0 + 9999), suiteId: 'other' }, { ...runRow(T0 + 9998), event: 'tick' }, { suiteId: REPLAY_SUITE, event: 'replay-run', metrics: {} }];
  const r = lastRun(rows);
  assert.equal(r.startedAt, T0 + 5000); assert.equal(r.endedAt, T0 + 9000); assert.equal(r.state, 'finished');
  assert.equal(lastRun([]), null); assert.equal(lastRun(undefined), null);
});
test('inWindow keeps records from startedAt to endedAt plus 60 seconds', () => {
  const r = { startedAt: T0, endedAt: T0 + 1000 };
  const at = (x) => ({ at: x });
  const kept = inWindow([at(T0 - 1), at(T0), at(T0 + 1000 + AFTER_END_MS), at(T0 + 1001 + AFTER_END_MS)], r, T0 + 99_999_999).map((x) => x.at);
  assert.deepEqual(kept, [T0, T0 + 1000 + AFTER_END_MS]);
  assert.equal(AFTER_END_MS, 60_000);
  assert.equal(inWindow([at(T0 + 5)], { startedAt: T0, endedAt: null }, T0 + 10).length, 1, 'an open run ends at now');
});

const json = (body, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
const ctxWith = (routes, extra = {}) => ({ root, out: { write() {} }, replayScript: script, ownerName: 'Zed', now: () => T0 + 100_000, fetchImpl: async (url) => {
  const hit = routes(String(url)); if (hit instanceof Error) throw hit; return json(hit);
}, ...extra });

test('run: not-run when LocAI is not running', async () => {
  const e = Object.assign(new TypeError('fetch failed'), { cause: { code: 'ECONNREFUSED' } });
  const res = await run(ctxWith(() => e));
  assert.deepEqual(res, { status: 'not-run', code: 'LOCAI_NOT_RUNNING' });
});
test('run: not-run with no replay run row', async () => {
  const res = await run(ctxWith((u) => (u.includes('/bench') ? { runs: [] } : { turns: [] })));
  assert.deepEqual(res, { status: 'not-run', code: 'NO_REPLAY_RUN' });
});
test('run: pass with numbers only when every sentence has exactly one record in the window', async () => {
  const records = everyRecord();
  const res = await run(ctxWith((u) => (u.includes('/bench') ? { runs: [runRow(T0, { endedAt: T0 + 50_000 })] } : { turns: records })));
  assert.equal(res.status, 'pass', JSON.stringify(res));
  assert.equal(res.code, 'EVERY_SENTENCE_FOUND_ONCE');
  assert.equal(res.metrics.cases, 30); assert.equal(res.metrics.foundOnce, 30);
  assert.equal(res.metrics.ownerNameRead, true);
  for (const [k, v] of Object.entries(res.metrics)) assert.ok(typeof v === 'number' || typeof v === 'boolean', `metric ${k} is not text`);
});
test('run: a missing sentence fails with SOME_SENTENCES_NOT_FOUND and a stopped run with RUN_STOPPED', async () => {
  const records = everyRecord().slice(1);
  const routes = (state) => (u) => (u.includes('/bench') ? { runs: [runRow(T0, { endedAt: T0 + 50_000, state })] } : { turns: records });
  assert.equal((await run(ctxWith(routes('finished')))).code, 'SOME_SENTENCES_NOT_FOUND');
  assert.equal((await run(ctxWith(routes('stopped')))).code, 'RUN_STOPPED');
});

/* ── P5 (v6.8.8.8 session 2): what the run cost the private cloud's allowance, beside the last run with the on-device decision first
   (v6.8.8.8 s3 A0: that run is the pill "On-device decision first"; "As she is" on the private cloud is deep brain first now) ── */
const R0 = T0 - 1_000_000;
const withMetrics = (row, extra) => ({ ...row, metrics: { ...row.metrics, ...extra } });
const refRecords = () => script.map((t, i) => ({ ...rec(t.text, { route: i < 5 ? { answeredBy: 'apple' } : { deepBrain: 'pcc' }, rest: i < 5 ? { answeredBy: 'apple' } : {} }), at: R0 + i }));
const newRecords = () => script.map((t, i) => ({ ...rec(t.text, { route: { deepBrain: 'pcc' } }), at: T0 + i }));
test('run: the stage names the run\'s calls and how many were on sentences Apple answered alone in the last run with the on-device decision first', async () => {
  const runs = [withMetrics(runRow(R0, { endedAt: R0 + 50_000 }), { onDeviceFirst: 1 }), withMetrics(runRow(T0, { endedAt: T0 + 50_000 }), { deepFirst: 1, shortList: 1 })];
  const res = await run(ctxWith((u) => (u.includes('/bench') ? { runs } : { turns: [...refRecords(), ...newRecords()] })));
  assert.equal(res.status, 'pass', JSON.stringify(res));
  const m = res.metrics;
  assert.equal(m.runShortList, 1, 'the run held the short list ("As she is" on the private cloud since v6.8.8.8 s3 A0)');
  assert.equal(m.runPccCalls, script.length, 'one private-cloud call on each sentence');
  assert.equal(m.runPccCallsAppleAlone, 5, 'five of them on sentences Apple alone answered in the reference run');
  assert.equal(m.runAppleAloneSentences, 5);
  for (const [k, v] of Object.entries(m)) assert.ok(typeof v === 'number' || typeof v === 'boolean', `metric ${k} is not text`);
  assert.ok(Object.keys(m).length < 64, `${Object.keys(m).length} metrics for the receipt's 64`);
});
test('run: with no earlier on-device-first run the comparison numbers are -1, and the calls are still counted', async () => {
  const none = await run(ctxWith((u) => (u.includes('/bench') ? { runs: [withMetrics(runRow(T0, { endedAt: T0 + 50_000 }), { deepFirst: 1 })] } : { turns: newRecords() })));
  assert.equal(none.metrics.runShortList, 0, 'deep brain first, not the short list'); assert.equal(none.metrics.runPccCalls, script.length);
  assert.equal(none.metrics.runPccCallsAppleAlone, -1); assert.equal(none.metrics.runAppleAloneSentences, -1);
  // the references that do not count: another deep-first run, a paid-seat run, an unfinished one, a later one
  const notRefs = [withMetrics(runRow(R0, { endedAt: R0 + 50_000 }), { deepFirst: 1 }), withMetrics(runRow(R0 + 100_000, { endedAt: R0 + 150_000 }), { paidSeat: 1 }), runRow(R0 + 200_000, { endedAt: R0 + 250_000, state: 'stopped' })];
  const skipped = await run(ctxWith((u) => (u.includes('/bench') ? { runs: [...notRefs, runRow(T0, { endedAt: T0 + 50_000 })] } : { turns: [...refRecords(), ...newRecords()] })));
  assert.equal(skipped.metrics.runPccCallsAppleAlone, -1, 'none of those is a run with the on-device decision first on the private cloud');
  // a reference whose records are gone compares with nothing
  const gone = await run(ctxWith((u) => (u.includes('/bench') ? { runs: [runRow(R0, { endedAt: R0 + 50_000 }), runRow(T0, { endedAt: T0 + 50_000 })] } : { turns: newRecords() })));
  assert.equal(gone.metrics.runPccCallsAppleAlone, -1); assert.equal(gone.metrics.runPccCalls, script.length);
});
test('the baseline step compares with nothing: its comparison numbers are -1', async () => {
  const { runBaseline } = await import('./probes/replay.mjs');
  const row = runRow(Date.UTC(2026, 11, 8, 1), { endedAt: Date.UTC(2026, 11, 8, 1) + 50_000 });
  const res = await runBaseline(ctxWith((u) => (u.includes('/bench') ? { runs: [row] } : { turns: script.map((t, i) => ({ ...rec(t.text), at: row.metrics.startedAt + i })) })));
  assert.equal(res.metrics.runPccCallsAppleAlone, -1); assert.equal(res.metrics.runAppleAloneSentences, -1);
});
