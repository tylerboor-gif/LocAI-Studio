// v6.8.8.2 Gate D (D4–D7): what the sleep pass learns — recall fit, friction mining, the lessons slice, offline replay and
// the watchdog. Pure functions, a stubbed typed decide. $0, no network.
import test from 'node:test';
import assert from 'node:assert/strict';
import { recallFit, mineFriction, lessonsSlice, lessonLine, replayLesson, replayPin, watchdog, LESSONS_CAP_CHARS, WATCH_TURNS } from './sleepLearn.mjs';
// A stand-in for the router's instructions (test input, never sent to a model).
const BASE_RULES = 'BASE';

const DAY = 86_400_000;
const MEM = 'alpha bravo charlie delta echo';
const fitRecord = (score) => ({ route: { memory: { ids: ['m1'], scores: [score] } }, text: { response: MEM } });
const memoryText = () => MEM;

test('recallFit: no threshold under 20 used samples, and the distribution is still reported', () => {
  const fit = recallFit(Array.from({ length: 19 }, (_, i) => fitRecord(0.3 + i * 0.01)), { memoryText });
  assert.equal(fit.minScore, null);
  assert.equal(fit.used.n, 19);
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

test('replayLesson: dropped when its sources do not improve; a failing decide counts as a miss, not a crash', async () => {
  assert.equal((await replay(decideWith(() => ({ intent: 'chat', needs_fresh_information: false })))).keep, false);
  const v = await replay(async () => { throw new Error('model down'); });
  assert.equal(v.keep, false);
  assert.equal(v.sources.after, 0);
});

test('replayPin: dropped when the routing set has a fast-lane case of that intent; kept otherwise', () => {
  const c = { intent: 'writing', pin: 'deep', sources: ['t1', 't2'] };
  const bad = replayPin({ candidate: c, dataset: [{ id: 'f1', intent: 'writing', fastLane: true }, { id: 'o', intent: 'chat', fastLane: true }] });
  assert.equal(bad.keep, false);
  assert.deepEqual(bad.set.lost, ['f1']);
  const ok = replayPin({ candidate: c, dataset: [{ id: 'o', intent: 'chat', fastLane: true }, { id: 'w', intent: 'writing' }] });
  assert.equal(ok.keep, true);
  assert.equal(replayPin({ candidate: { ...c, sources: [] }, dataset: [] }).keep, false, 'no source turns, nothing improves');
});

// watchdog
const CHANGE = { intent: 'writing', at: T0 };
const wt = (at, bad = false, intent = 'writing') => ({ at, mode: 'qwen-apple', route: { intent, tier: 'apple-model' }, outcome: bad ? reasked : {} });
const before = (nBad) => Array.from({ length: 10 }, (_, i) => wt(T0 - DAY * 2 - i, i < nBad));
const after = (n, nBad) => Array.from({ length: n }, (_, i) => wt(T0 + 1 + i, i < nBad));

test('watchdog: revert when the next >=10 turns are worse than the 7 days before', () => {
  const w = watchdog({ change: CHANGE, records: [...before(1), ...after(10, 3)] });
  assert.equal(w.verdict, 'revert');
  assert.equal(w.after.rate, 0.3);
  assert.equal(w.before.rate, 0.1);
  // a hand-up and a correction count too
  const mixed = after(10, 0).map((r, i) => (i === 0 ? { ...r, route: { ...r.route, handUp: true } } : i === 1 ? { ...r, outcome: { ownerCorrection: true } } : r));
  assert.equal(watchdog({ change: CHANGE, records: [...before(0), ...mixed] }).verdict, 'revert');
});

test('watchdog: still watching under 10 turns or when not worse; proven after 50 turns that are not worse', () => {
  assert.equal(watchdog({ change: CHANGE, records: [...before(0), ...after(9, 9)] }).verdict, 'watching', 'too few to judge');
  assert.equal(watchdog({ change: CHANGE, records: [...before(2), ...after(20, 1)] }).verdict, 'watching', 'better, but not 50 yet');
  assert.equal(watchdog({ change: CHANGE, records: [...before(2), ...after(WATCH_TURNS, 1)] }).verdict, 'proven');
  assert.equal(watchdog({ change: CHANGE, records: [...before(0), ...after(10, 3).map((r) => ({ ...r, route: { intent: 'chat' } }))] }).verdict, 'watching', 'other intents do not count');
  assert.equal(watchdog({ change: CHANGE, records: [...before(0), ...after(60, 0), ...after(3, 3).map((r) => ({ ...r, at: r.at + 1000 }))] }).verdict, 'proven', 'only the first 50 after it are read');
});
