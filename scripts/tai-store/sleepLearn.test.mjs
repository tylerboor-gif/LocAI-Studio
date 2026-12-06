// v6.8.8.2 Gate D (D4–D7): what the sleep pass learns — recall fit, friction mining, the lessons slice, offline replay and
// the watchdog. Pure functions, a stubbed typed decide. $0, no network.
import test from 'node:test';
import assert from 'node:assert/strict';
import { recallFit, mineFriction, lessonsSlice, lessonLine, replayLesson, replayPin, watchdog, frictionOf, previousInSession, triedBefore, LESSONS_CAP_CHARS, WATCH_TURNS, WATCH_MIN_TURNS, MINE_WINDOW_DAYS, FIT, REMEDY, SIGNALS, PIN_PROTECTED } from './sleepLearn.mjs';
// A stand-in for the router's instructions (test input, never sent to a model).
const BASE_RULES = 'BASE';

const DAY = 86_400_000;
const MEM = 'alpha bravo charlie delta echo';
const fitRecord = (score) => ({ route: { memory: { ids: ['m1'], scores: [score] } }, text: { response: MEM } });
const memoryText = () => MEM;

test('recallFit: no threshold under 10 used samples, and the distribution is still reported', () => {
  const fit = recallFit(Array.from({ length: 9 }, (_, i) => fitRecord(0.3 + i * 0.01)), { memoryText });
  assert.equal(fit.minScore, null);
  assert.equal(fit.used.n, 9);
  assert.equal(fit.wouldDrop, null);
});

test('recallFit: the threshold is the 25th percentile of used scores, clamped to 0.2–0.6', () => {
  const recs = Array.from({ length: 21 }, (_, i) => fitRecord(0.3 + i * 0.01));   // 0.30 … 0.50, p25 = 0.35
  const fit = recallFit(recs, { memoryText });
  assert.equal(fit.minScore, 0.35);
  assert.equal(fit.used.n, 21);
  assert.equal(fit.used.p25, 0.35);
  assert.equal(recallFit(Array.from({ length: 25 }, () => fitRecord(0.05)), { memoryText }).minScore, 0.2, 'floor');
  assert.equal(recallFit(Array.from({ length: 25 }, () => fitRecord(0.95)), { memoryText }).minScore, 0.6, 'ceiling');
});

test('recallFit: memories the reply did not use are counted apart and never set the threshold', () => {
  const recs = [...Array.from({ length: 20 }, (_, i) => fitRecord(0.4 + i * 0.01)),
    { route: { memory: { ids: ['m1'], scores: [0.1] } }, text: { response: 'nothing relevant at all' } }];
  const fit = recallFit(recs, { memoryText });
  assert.equal(fit.unused.n, 1);
  assert.equal(fit.used.n, 20);
  assert.ok(fit.minScore >= 0.4);
  assert.deepEqual(fit.wouldDrop, { used: fit.wouldDrop.used, unused: 1 });
});

const T0 = 1_000_000_000_000;
const turn = (i, intent, o = {}) => ({ turnId: `t${intent}${i}`, at: T0 + i, mode: 'qwen-apple', answeredBy: 'apple', route: { intent, tier: 'apple-model', ...(o.route ?? {}) }, outcome: o.outcome ?? {}, text: { prompt: o.prompt ?? `${intent} question ${i}`, response: 'ok' } });
const reasked = { reaskedWithin30s: true };
const pinDay = (intent = 'writing') => [
  ...Array.from({ length: 6 }, (_, i) => turn(i, intent, i < 2 ? { outcome: reasked } : {})),                       // 2 of 6 = 33% friction on Apple
  ...Array.from({ length: 4 }, (_, i) => ({ ...turn(10 + i, intent), answeredBy: 'qwen' })),                         // the deep seat: none
];

test('mineFriction: a deep pin candidate for an intent with >=5 Apple turns, >=30% friction, worse than the deep seat', () => {
  const m = mineFriction(pinDay(), { since: 0 });
  const pins = m.candidates.filter((c) => c.kind === 'routing-pin');
  assert.equal(pins.length, 1);
  assert.equal(pins[0].intent, 'writing');
  assert.equal(pins[0].pin, 'deep');
  assert.equal(pins[0].id, 'pin:writing:deep');
  assert.deepEqual(pins[0].sources.sort(), ['twriting0', 'twriting1']);
});

test('mineFriction: no pin under 5 Apple turns, under 30% friction, or when the deep seat is as bad', () => {
  assert.equal(mineFriction(pinDay().slice(1, 6).concat(pinDay().slice(6)), { since: 0 }).candidates.length, 0, 'only 5 -> 4 apple turns');
  const calm = Array.from({ length: 10 }, (_, i) => turn(i, 'writing', i === 0 ? { outcome: reasked } : {}));   // 10%
  assert.equal(mineFriction(calm, { since: 0 }).candidates.length, 0);
  const badDeep = pinDay().map((r) => (r.answeredBy === 'qwen' ? { ...r, outcome: reasked } : r));
  assert.equal(mineFriction(badDeep, { since: 0 }).candidates.length, 0, 'deep seat worse or equal');
});

test('mineFriction: none when the intent already has a pin, none when the pattern was dismissed', () => {
  assert.equal(mineFriction(pinDay(), { since: 0, known: { pins: { writing: 'apple' }, lessons: [] } }).candidates.length, 0);
  assert.equal(mineFriction(pinDay(), { since: 0, dismissed: ['pin:writing:deep'] }).candidates.length, 0);
});

test('mineFriction: a needs_fresh_information lesson from a fresh-without-lookup turn that was re-asked', () => {
  const r = turn(0, 'chat', { prompt: 'who won the match last night', outcome: reasked, route: { needsFreshInformation: true, webLookup: { sources: [] } } });
  const m = mineFriction([r], { since: 0 });
  assert.equal(m.candidates.length, 1);
  const c = m.candidates[0];
  assert.equal(c.kind, 'decision-lesson');
  assert.deepEqual(c.fields, { needs_fresh_information: true });
  assert.equal(c.text, 'who won the match last night');
  assert.deepEqual(c.sources, [r.turnId]);
  // not re-asked or corrected: no lesson; already taught: no lesson; dismissed: no lesson
  assert.equal(mineFriction([{ ...r, outcome: {} }], { since: 0 }).candidates.length, 0);
  assert.equal(mineFriction([r], { since: 0, known: { pins: {}, lessons: [{ text: c.text }] } }).candidates.length, 0);
  assert.equal(mineFriction([r], { since: 0, dismissed: [c.id] }).candidates.length, 0);
});

const lesson = (n, extra = {}) => ({ id: `l${n}`, text: `${'x'.repeat(100)} ${n}`, fields: { needs_fresh_information: true }, at: n, proven: false, ...extra });

test('lessonsSlice: the cap is respected, the oldest unproven lesson leaves first, proven lessons stay', () => {
  const all = [lesson(1, { proven: true }), ...[2, 3, 4, 5, 6, 7, 8].map((n) => lesson(n))];
  const s = lessonsSlice(all);
  assert.ok(s.text.length <= LESSONS_CAP_CHARS, `${s.text.length} chars`);
  assert.ok(s.kept.length >= 2 && s.dropped.length >= 1);
  assert.ok(s.kept.some((l) => l.id === 'l1'), 'proven kept although oldest');
  const droppedAt = s.dropped.map((l) => l.at), keptUnprovenAt = s.kept.filter((l) => !l.proven).map((l) => l.at);
  assert.ok(Math.max(...droppedAt) < Math.min(...keptUnprovenAt), 'every dropped lesson is older than every kept unproven one');
  assert.ok(s.text.includes(lessonLine(s.kept.at(-1))));
  assert.equal(lessonsSlice([]).text, '');
});

// replay
const DATASET = [{ id: 'c1', input: 'hello there', intent: 'chat' }, { id: 'c2', input: 'news today', intent: 'chat', fresh: true }];
const L = { id: 'cand', text: 'latest score?', fields: { needs_fresh_information: true }, intent: 'chat' };
const taught = (ins) => ins.includes(lessonLine(L));
const decideWith = (fn) => async (prompt, instructions) => ({ values: fn(prompt, taught(instructions)) });
const replay = (decide, dataset = DATASET) => replayLesson({ lesson: L, sources: [{ text: 'latest score?' }], dataset, decide, instructions: BASE_RULES, schema: {} });

test('replayLesson: kept when its sources improve and no routing case is lost', async () => {
  const v = await replay(decideWith((p, withL) => ({ intent: 'chat', needs_fresh_information: p === 'latest score?' ? withL : p === 'news today' })));
  assert.equal(v.keep, true);
  assert.deepEqual(v.sources, { n: 1, before: 0, after: 1 });
  assert.deepEqual(v.set.lost, []);
  assert.equal(v.set.n, 2);
});

test('replayLesson: dropped when one routing case is lost, even though its sources improve', async () => {
  const set = [...DATASET, { id: 'c3', input: 'plain chat', intent: 'chat', fresh: false }];
  const v = await replay(decideWith((p, withL) => ({ intent: 'chat', needs_fresh_information: withL ? true : p === 'news today' })), set);
  assert.equal(v.keep, false);
  assert.deepEqual(v.set.lost, ['c3']);
  assert.ok(v.sources.after > v.sources.before);
});

test('replayLesson: dropped when its sources do not improve; a failing decide is pending (v6.8.8.6 D4), not a miss and not a crash', async () => {
  const wrong = await replay(decideWith(() => ({ intent: 'chat', needs_fresh_information: false })));
  assert.equal(wrong.keep, false); assert.equal(wrong.pending, undefined, 'answers that came and disagreed are a verdict');
  const v = await replay(async () => { throw new Error('model down'); });
  assert.equal(v.keep, false); assert.equal(v.pending, true); assert.equal(v.why, 'check-unavailable');
  assert.equal(v.sources.after, 0);
});

test('replayPin (S2b): kept for an intent with source turns even when the routing set has a fast-lane case of it; no replay, only evidence', () => {
  const c = { intent: 'writing', pin: 'deep', sources: ['t1', 't2'], evidence: { light: { turns: 6, friction: 2, rate: 0.33 }, deep: { turns: 4, friction: 0, rate: 0 }, windowDays: 7 } };
  const ok = replayPin({ candidate: c, dataset: [{ id: 'f1', intent: 'writing', fastLane: true }] });
  assert.equal(ok.keep, true, 'no fast-lane veto');
  assert.equal(ok.kind, 'evidence');
  assert.deepEqual(ok.evidence, c.evidence);
  const none = replayPin({ candidate: { ...c, sources: [] } });
  assert.equal(none.keep, false); assert.equal(none.why, 'no-source-turns');
});

// watchdog
const CHANGE = { intent: 'writing', at: T0 };
const wt = (at, bad = false, intent = 'writing') => ({ at, mode: 'qwen-apple', route: { intent, tier: 'apple-model' }, outcome: bad ? reasked : {} });
const before = (nBad) => Array.from({ length: 10 }, (_, i) => wt(T0 - DAY * 2 - i, i < nBad));
const after = (n, nBad) => Array.from({ length: n }, (_, i) => wt(T0 + 1 + i, i < nBad));

test('watchdog: revert when the next >=15 turns are worse than the 7 days before', () => {
  const w = watchdog({ change: CHANGE, records: [...before(1), ...after(15, 5)] });
  assert.equal(w.verdict, 'revert');
  assert.equal(w.after.rate, 0.33);
  assert.equal(w.before.rate, 0.1);
  // a hand-up and a correction count too
  const mixed = after(15, 0).map((r, i) => (i === 0 ? { ...r, route: { ...r.route, handUp: true } } : i === 1 ? { ...r, outcome: { ownerCorrection: true } } : r));
  assert.equal(watchdog({ change: CHANGE, records: [...before(0), ...mixed.map((r, i) => (i === 2 ? { ...r, outcome: reasked } : r))] }).verdict, 'revert');
});

test('watchdog: still watching under 15 turns or when not worse; proven after 25 turns that are not worse', () => {
  assert.equal(watchdog({ change: CHANGE, records: [...before(0), ...after(14, 14)] }).verdict, 'watching', 'too few to judge');
  assert.equal(watchdog({ change: CHANGE, records: [...before(2), ...after(20, 1)] }).verdict, 'watching', 'better, but not 25 yet');
  assert.equal(watchdog({ change: CHANGE, records: [...before(2), ...after(WATCH_TURNS, 1)] }).verdict, 'proven');
  assert.equal(watchdog({ change: CHANGE, records: [...before(0), ...after(15, 5).map((r) => ({ ...r, route: { intent: 'chat' } }))] }).verdict, 'watching', 'other intents do not count');
  assert.equal(watchdog({ change: CHANGE, records: [...before(0), ...after(WATCH_TURNS, 0), ...after(3, 3).map((r) => ({ ...r, at: r.at + 1000 }))] }).verdict, 'proven', 'only the first 25 after it are read');
});


// ───────── v6.8.8.2 Gate S (S1, S2, S2b) ─────────
const NOW = Date.now();
const rec = (id, o = {}) => ({ turnId: id, sessionId: o.sessionId ?? 's1', at: o.at ?? NOW - 1000, mode: 'qwen-apple', answeredBy: o.answeredBy ?? 'apple', route: { intent: 'chat', tier: 'apple-model', ...(o.route ?? {}) }, outcome: o.outcome ?? {}, text: { prompt: o.prompt ?? `prompt ${id}`, response: o.response ?? `reply ${id}` }, ...(o.apple ? { apple: o.apple } : {}) });
const kinds = (r, prev) => frictionOf(r, prev);

test('S1: mining is a rolling 7 days; the window is a constant and since defaults to none', () => {
  assert.equal(MINE_WINDOW_DAYS, 7);
  const old = rec('old', { at: NOW - 8 * DAY, outcome: reasked, prompt: 'who won the match', route: { needsFreshInformation: true, webLookup: { sources: [] } } });
  const fresh = { ...old, turnId: 'new', at: NOW - 6 * DAY };
  const since = NOW - MINE_WINDOW_DAYS * DAY;
  assert.equal(mineFriction([old], { since }).turns, 0, 'older than 7 days is ignored');
  assert.equal(mineFriction([old], { since }).candidates.length, 0);
  const m = mineFriction([old, fresh], { since });
  assert.equal(m.turns, 1); assert.deepEqual(m.candidates.map((c) => c.sources[0]), ['new']);
});

test('S1: tried candidates are skipped unless a source turn newer than tried.at arrives; pinned, taught and dismissed are counted in skipped', () => {
  const src = rec('src', { at: NOW - 3 * HOUR_MS(), outcome: reasked, prompt: 'who won the match', route: { needsFreshInformation: true, webLookup: { sources: [] } } });
  const c = mineFriction([src], { since: 0 }).candidates[0];
  assert.ok(c);
  const tried = { [c.id]: { at: NOW - HOUR_MS(), keep: false } };
  const again = mineFriction([src], { since: 0, tried });
  assert.equal(again.candidates.length, 0); assert.equal(again.skipped.tried, 1);
  assert.equal(triedBefore(c, tried), true);
  const newer = { ...src, turnId: 'src2', at: NOW - 1000 };   // newer than tried.at: new evidence
  const back = mineFriction([src, newer], { since: 0, tried });
  assert.equal(back.candidates.length, 1); assert.deepEqual(back.candidates[0].sources, ['src2']);
  assert.equal(mineFriction([src], { since: 0, known: { pins: {}, lessons: [{ text: c.text }] } }).skipped.taught, 1);
  assert.equal(mineFriction([src], { since: 0, dismissed: [c.id] }).skipped.dismissed, 1);
  // pins: pinned, dismissed and tried skipped, counted
  const day = pinDay();
  assert.equal(mineFriction(day, { since: 0, known: { pins: { writing: 'apple' }, lessons: [] } }).skipped.pinned, 1);
  assert.equal(mineFriction(day, { since: 0, dismissed: ['pin:writing:deep'] }).skipped.dismissed, 1);
  const pc = mineFriction(day, { since: 0 }).candidates[0];
  assert.equal(mineFriction(day, { since: 0, tried: { [pc.id]: { at: T0 + 1e6, keep: true } } }).skipped.tried, 1);
  assert.equal(mineFriction(day, { since: 0, tried: { [pc.id]: { at: T0 - 5, keep: true } } }).candidates.length, 1, 'a source turn after tried.at is new evidence');
});
function HOUR_MS() { return 3_600_000; }

test('S2: REMEDY maps every signal to pin, lesson or none', () => {
  assert.deepEqual([...SIGNALS].sort(), Object.keys(REMEDY).sort());
  for (const v of Object.values(REMEDY)) assert.ok(['pin', 'lesson', 'none'].includes(v));
  for (const k of ['double-handled', 'hand-up', 'late-decision', 're-asked', 'corrected', 'cut-off', 'guardrail-refusal']) assert.equal(REMEDY[k], 'pin', k);
  for (const k of ['fresh-without-lookup', 'calendar-without-read', 'followup-other-topic', 'deep-declined-without-lookup', 'offer-accepted-not-done']) assert.equal(REMEDY[k], 'lesson', k);
  for (const k of ['lookup-query-off-subject', 'repeated-own-line', 'tool-missed-files', 'tool-missed-mail']) assert.equal(REMEDY[k], 'none', k);
});

test('S2: frictionOf, the new signals from their own record fields (with prev where needed)', () => {
  const prevOffer = rec('p', { at: NOW - 2000, route: { offer: { kind: 'lookup' } } });
  assert.ok(kinds(rec('a', { route: { offerAccepted: { ran: false } } }), prevOffer).includes('offer-accepted-not-done'));
  assert.ok(kinds(rec('a', { route: { continuesTopic: true } }), prevOffer).includes('offer-accepted-not-done'), 'stayed on subject, no lookup');
  assert.ok(!kinds(rec('a', { route: { continuesTopic: true, webLookup: { sources: [{ url: 'x' }] } } }), prevOffer).includes('offer-accepted-not-done'));
  assert.ok(!kinds(rec('a', { route: { offerAccepted: { ran: false } } })).includes('offer-accepted-not-done'), 'no offer before it');
  assert.ok(!kinds(rec('a', { sessionId: 's2', route: { offerAccepted: { ran: false } } }), prevOffer).includes('offer-accepted-not-done'), 'another conversation');
  assert.ok(kinds(rec('a', { route: { continuesTopic: true, lookup: { source: 'turn' } } }), prevOffer).includes('lookup-query-off-subject'));
  assert.ok(kinds(rec('a', { outcome: reasked, route: { lookup: { followUp: true } } })).includes('followup-other-topic'));
  assert.ok(!kinds(rec('a', { route: { lookup: { followUp: true } } })).includes('followup-other-topic'), 'a follow-up that was not re-asked is fine');
  assert.ok(kinds(rec('a', { route: { deepDeclined: true } })).includes('deep-declined-without-lookup'));
  assert.ok(!kinds(rec('a', { route: { deepDeclined: true, webLookup: { sources: [{}] } } })).includes('deep-declined-without-lookup'));
  assert.ok(kinds(rec('a', { route: { repeatedOwnLine: true } })).includes('repeated-own-line'));
  assert.ok(kinds(rec('a', { route: { guardrail: { by: 'apple' } } })).includes('guardrail-refusal'));
  assert.ok(kinds(rec('a', { route: { refusal: true } })).includes('guardrail-refusal'));
});

test('S2: older records show the same signals from what they already carry', () => {
  const p = rec('p', { at: NOW - 2000, response: 'I can look that up.' });
  assert.ok(kinds(rec('a', { response: 'I can look that up.' }), p).includes('repeated-own-line'), 'same reply twice (case, spacing and end marks ignored)');
  assert.ok(kinds(rec('a', { response: ' i can LOOK that  up!! ' }), p).includes('repeated-own-line'));
  assert.ok(!kinds(rec('a', { response: 'Something else.' }), p).includes('repeated-own-line'));
  assert.ok(!kinds(rec('a', { sessionId: 's9', response: 'I can look that up.' }), p).includes('repeated-own-line'), 'other conversation');
  assert.ok(kinds(rec('a', { route: { nonAnswer: { by: 'qwen', kind: 'wording' } } })).includes('deep-declined-without-lookup'));
  assert.ok(kinds(rec('a', { route: { handUp: { by: 'qwen', web: 'none' }, needsFreshInformation: false } })).includes('deep-declined-without-lookup'));
  assert.ok(!kinds(rec('a', { route: { handUp: { by: 'qwen', web: 'none' }, needsFreshInformation: true } })).includes('deep-declined-without-lookup'), 'a fresh turn is not a refusal');
  assert.ok(kinds(rec('a', { route: { escalationReason: 'Apple guardrail declined the answer.' } })).includes('guardrail-refusal'));
  assert.ok(!kinds(rec('a', { route: { escalationReason: 'Slow.' } })).includes('guardrail-refusal'));
  const tools = (capability, outcome) => ({ tools: [{ capability, outcome }] });
  assert.ok(kinds(rec('a', { apple: tools('file-search', 'denied') })).includes('tool-missed-files'));
  assert.ok(kinds(rec('a', { apple: tools('spotlight', 'unavailable') })).includes('tool-missed-files'));
  assert.ok(!kinds(rec('a', { apple: tools('file-search', 'ok') })).includes('tool-missed-files'));
  assert.ok(kinds(rec('a', { apple: tools('mail-read', 'denied') })).includes('tool-missed-mail'));
  assert.ok(!kinds(rec('a', { apple: tools('mail-read', 'repeat') })).includes('tool-missed-mail'));
  const web = (extra) => rec('a', { outcome: reasked, route: { intent: 'web', reason: 'A follow-up about the pages read earlier', ...extra } });
  assert.ok(kinds(web({})).includes('followup-other-topic'), 'the reason marker plus a re-ask');
  assert.ok(!kinds(rec('a', { route: { intent: 'web', reason: 'A follow-up about the pages read earlier' } })).includes('followup-other-topic'));
});

test('S2/S2b: fresh-without-lookup reads the record\'s answeredBy; an unanswered turn never gives it', () => {
  const route = { needsFreshInformation: true, webLookup: { sources: [] } };
  assert.ok(kinds(rec('a', { route })).includes('fresh-without-lookup'));
  assert.ok(!kinds(rec('a', { route, answeredBy: 'none' })).includes('fresh-without-lookup'));
  assert.ok(kinds(rec('a', { route: { ...route, answeredBy: 'none' } })).includes('fresh-without-lookup'), 'route.answeredBy is not read');
});

test('S2: signals with REMEDY none are counted in seen, not in the pin friction rate', () => {
  const rs = Array.from({ length: 8 }, (_, i) => rec(`x${i}`, { route: { intent: 'writing', repeatedOwnLine: true } }));
  const m = mineFriction(rs, { since: 0 });
  assert.equal(m.seen['repeated-own-line'], 8); assert.equal(m.signals['repeated-own-line'], 8);
  assert.equal(m.perIntent.writing.appleFriction, 0, 'repeated-own-line is not a pin signal');
  assert.equal(m.candidates.length, 0);
  assert.deepEqual(Object.keys(m).sort(), ['candidates', 'draftable', 'misses', 'perIntent', 'seen', 'signals', 'skipped', 'turns', 'unjudgeable']);
  const g = mineFriction(Array.from({ length: 6 }, (_, i) => rec(`g${i}`, { route: { intent: 'writing', refusal: true } })), { since: 0 });
  assert.equal(g.candidates[0]?.id, 'pin:writing:deep', 'a guardrail refusal is a pin signal');
});

test('S2b: a pin candidate carries its evidence (light, deep, windowDays)', () => {
  const c = mineFriction(pinDay(), { since: 0 }).candidates[0];
  assert.deepEqual(c.evidence, { light: { turns: 6, friction: 2, rate: 0.33 }, deep: { turns: 4, friction: 0, rate: 0 }, windowDays: 7 });
});

test('S2: lesson signals no rule turned into a lesson are offered as draftable', () => {
  const r = rec('d', { prompt: 'and the other one?', route: { offerAccepted: { ran: false } } });
  const p = rec('p', { at: NOW - 2000, route: { offer: { kind: 'x' } } });
  const m = mineFriction([p, r], { since: 0 });
  assert.deepEqual(m.draftable.map((d) => d.turnId), ['d']);
  assert.deepEqual(m.draftable[0].signals, ['offer-accepted-not-done']);
});

test('S2b: replayPin refuses the protected trivial intents and keeps any other with source turns', () => {
  assert.deepEqual([...PIN_PROTECTED], ['small-talk', 'math', 'unit-conversion', 'definition']);
  for (const intent of PIN_PROTECTED) { const v = replayPin({ candidate: { intent, sources: ['t1'] } }); assert.equal(v.keep, false, intent); assert.equal(v.why, 'protected-intent'); }
  for (const intent of ['quick-fact', 'writing', 'chat']) assert.equal(replayPin({ candidate: { intent, sources: ['t1'] } }).keep, true, intent);
});

test('S2b: a small-talk pin candidate is mined but refused at learn time; a quick-fact one is kept (mineFriction to replayPin)', () => {
  for (const [intent, keep] of [['quick-fact', true], ['small-talk', false]]) {
    const cands = mineFriction(pinDay(intent), { since: 0 }).candidates;
    assert.equal(cands.length, 1, intent);
    assert.equal(replayPin({ candidate: cands[0] }).keep, keep, intent);
  }
});

test('S2b: the replay baseline is computed once and reused for a second lesson with the same live slice', async () => {
  let calls = 0;
  const decide = async (p, ins) => { calls++; return { values: { intent: 'chat', needs_fresh_information: p === 'news today' } }; };
  const L2 = { id: 'l2', text: 'other?', fields: { needs_fresh_information: true }, intent: 'chat' };
  const run = (lesson, baseline) => replayLesson({ lesson, sources: [{ text: 'x' }], dataset: DATASET, decide, instructions: BASE_RULES, schema: {}, baseline });
  const first = await run(L);
  assert.equal(first.baselineReused, false);
  assert.equal(calls, 2 + 2 * DATASET.length, 'source before+after, then before+after per case');
  calls = 0;
  const second = await run(L2, first.baseline);
  assert.equal(second.baselineReused, true);
  assert.equal(calls, 2 + DATASET.length, 'the "before" side was not asked again');
  calls = 0;
  const third = await run(L2, { ...first.baseline, key: 'stale' });   // the live slice changed: recomputed
  assert.equal(third.baselineReused, false); assert.equal(calls, 2 + 2 * DATASET.length);
  // a different live slice gives a different key
  const withLive = await replayLesson({ lesson: L2, sources: [{ text: 'x' }], dataset: DATASET, decide, instructions: BASE_RULES, schema: {}, live: [{ ...L, proven: false, at: 1 }], baseline: first.baseline });
  assert.equal(withLive.baselineReused, false);
});

test('S2b: FIT.minUsed is 10 and a fit exists with 10 used samples', () => {
  assert.equal(FIT.minUsed, 10);
  const fit = recallFit(Array.from({ length: 10 }, (_, i) => fitRecord(0.3 + i * 0.01)), { memoryText });
  assert.notEqual(fit.minScore, null); assert.equal(fit.used.n, 10);
  assert.equal(recallFit(Array.from({ length: 9 }, () => fitRecord(0.4)), { memoryText }).minScore, null);
});

test('S2b: the watchdog watches 25 turns; one extra bad turn in 15 does not revert, a clearly worse rate does', () => {
  assert.equal(WATCH_TURNS, 25); assert.equal(WATCH_MIN_TURNS, 15);
  const base = [...before(2)];   // 20% before
  // after 15 turns: 5 bad = 0.333; margin 2/15 = 0.133; 0.2 + 0.133 = 0.333 is not strictly over
  assert.equal(watchdog({ change: CHANGE, records: [...base, ...after(15, 5)] }).verdict, 'watching', '5 of 15 against 2 of 10: exactly two turns over, within noise');
  assert.equal(watchdog({ change: CHANGE, records: [...base, ...after(15, 6)] }).verdict, 'revert', 'two extra turns’ worth and more');
  assert.equal(watchdog({ change: CHANGE, records: [...base, ...after(14, 14)] }).verdict, 'watching', 'under 15 never reverts');
  assert.equal(watchdog({ change: CHANGE, records: [...before(0), ...after(15, 2)] }).verdict, 'watching', 'two bad turns in 15 over a clean week: within two turns of noise');
  assert.equal(watchdog({ change: CHANGE, records: [...before(0), ...after(15, 3)] }).verdict, 'revert');
});
