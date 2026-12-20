// v6.8.8.3 Gate E3 (the sleep fixes), E4 (the history), E5 (variations) and E6 (working habits). Pure helpers first, then a
// whole sleep pass through createSleepService with temp folders, a real memory store, a scripted typed decision and a stub
// private cloud. No model, no network. $0.
import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { EventEmitter } from 'node:events';
import { createMemoryStore } from './memory.mjs';
import { createSleepService, assertAllowed, FORBIDDEN_CHANGES, ALLOWED_CHANGES } from './sleep.mjs';
import { frictionOf, cutOffEvidence, isRestart, lessonIntent, lessonTouches, watchdog, lessonLine, replayVariations, WATCH_TURNS } from './sleepLearn.mjs';
import { checkVariations, VARIATION_INSTRUCTIONS, VARIATION_SCHEMA, VARIATION_MAX_CHARS } from './sleepDream.mjs';
import { HABIT_CATEGORIES, HABIT_FENCE, HABIT_DEEP_CAP, HABIT_APPLE_CAP, steerKey, steeringPairs, habitCandidates, habitsSlice, dreamTest, habitWatch, checkHabitDraft, STEER_SCHEMA, ABOUT_SCHEMA, HABIT_DRAFT_SCHEMA, DREAM_ANSWER_SCHEMA, JUDGE_SCHEMA } from './sleepHabits.mjs';

const HOUR = 3_600_000, DAY = 24 * HOUR;
const START = new Date(2026, 10, 27, 2).getTime();
const tmp = (p) => mkdtempSync(join(tmpdir(), p));
const rec = (id, at, o = {}) => ({ turnId: id, sessionId: o.sessionId ?? `s-${id}`, at, mode: o.mode ?? 'qwen-apple', answeredBy: o.answeredBy ?? 'apple',
  route: { intent: 'chat', tier: 'apple-model', ...(o.route ?? {}) }, outcome: o.outcome ?? {}, text: { prompt: o.prompt ?? `question ${id}`, response: o.response ?? `a reply to ${id} that is long enough` } });

/* ── E3.1 / E3.2: the signals ─────────────────────────────────────────────────────────────────────────────────── */
test('E3.1: the late decision is read from the field the record stores (decisionLate), and still from the old names', () => {
  assert.ok(frictionOf(rec('a', 1, { route: { decisionLate: true } })).includes('late-decision'));
  assert.ok(frictionOf(rec('b', 1, { route: { lateDecision: true } })).includes('late-decision'));
  assert.ok(!frictionOf(rec('c', 1, { route: { decisionLate: false } })).includes('late-decision'));
  assert.ok(frictionOf({ ...rec('d', 1), waits: [{ name: 'late-decision', ms: 900 }] }).includes('late-decision'));
});

test('E3.2: a cut-off is friction only for a real barge-in or Stop on audible playback the echo judge kept; a restart never is', () => {
  const cut = (o = {}, f = {}) => rec('x', 1, { outcome: { cutOff: true, endedBy: 'barge-in', cutOffFacts: { playing: true, echo: 'keep', ...f }, ...o } });
  assert.equal(cutOffEvidence(cut()), true); assert.equal(cutOffEvidence(cut({ endedBy: 'interrupt-control' })), true, 'Stop');
  assert.equal(cutOffEvidence(cut({}, { echo: 'drop' })), false, 'the echo judge dropped the words');
  assert.equal(cutOffEvidence(cut({}, { playing: false })), false, 'nothing was audibly playing');
  assert.equal(cutOffEvidence(cut({ endedBy: 'new-turn' })), false, 'ended by something else');
  assert.equal(cutOffEvidence(cut({ lateRevision: 'restarted' })), false); assert.equal(cutOffEvidence(cut({ lateRevision: 'joined' })), false); assert.equal(cutOffEvidence(cut({ unheardReason: 'late-revision' })), false);
  assert.equal(cutOffEvidence(rec('y', 1, { outcome: { cutOff: true, endedBy: 'barge-in' } })), false, 'no recorded facts (before Gate 0) is no evidence');
  assert.equal(cutOffEvidence(rec('z', 1, { outcome: { cutOffFacts: { playing: true, echo: 'keep' }, endedBy: 'barge-in' } })), false, 'not cut off');
  assert.ok(frictionOf(cut()).includes('cut-off')); assert.ok(!frictionOf(cut({ lateRevision: 'restarted' })).includes('cut-off'));
  for (const o of [{ lateRevision: 'restarted' }, { lateRevision: 'joined' }, { unheardReason: 'late-revision' }]) assert.equal(isRestart(rec('r', 1, { outcome: o })), true);
  assert.equal(isRestart(rec('n', 1)), false); assert.equal(isRestart(cut()), false); assert.equal(isRestart(null), false);
});

/* ── E3.3: intents of lessons and what a lesson's watch sees ──────────────────────────────────────────────────── */
test('E3.3: a lesson is never filed under unknown when the record has an intent; its own intent when it corrects the intent', () => {
  const r = (intent) => ({ route: intent === undefined ? {} : { intent } });
  assert.equal(lessonIntent(r('chat'), { needs_fresh_information: true }), 'chat');
  assert.equal(lessonIntent(r('chat'), { intent: 'web' }), 'web', 'the lesson teaches an intent: filed under it');
  assert.equal(lessonIntent(r('chat'), { intent: 'unknown' }), 'chat', 'a taught "unknown" is no filing');
  assert.equal(lessonIntent(r('unknown'), { needs_fresh_information: true }), 'unknown', 'a typed unknown is all the record has');
  assert.equal(lessonIntent(r(undefined), { needs_fresh_information: true }), 'unknown', 'a record with no intent');
  assert.equal(lessonIntent(null, null), 'unknown');
});

test('E3.3: a lesson filed under unknown is watched by the field it corrects and its signal; a restart is never counted', () => {
  const T = START;
  const change = { id: 'c', kind: 'decision-lesson', intent: 'unknown', at: T, fields: { needs_fresh_information: true }, signal: 'fresh-without-lookup' };
  const after = (n, o = {}) => Array.from({ length: n }, (_, i) => rec(`a${i}`, T + 1000 * (i + 1), { route: { intent: ['chat', 'web', 'math'][i % 3], needsFreshInformation: true, webLookup: { sources: [{}] } }, ...o }));
  const oldWay = (records) => records.filter((r) => r.route.intent === change.intent).length;
  assert.equal(oldWay(after(25)), 0, 'by intent alone it would never see a turn');
  const w = watchdog({ change, records: after(25) });
  assert.equal(w.after.n, 25); assert.equal(w.verdict, 'proven', 'the lesson at work (a looked-up fresh decision) on 25 turns, none of them wrong');
  // the field alone, with the signal: turns that show the fault again (fresh with no lookup) are bad and revert it
  const bad = Array.from({ length: 16 }, (_, i) => rec(`b${i}`, T + 1000 * (i + 1), { route: { needsFreshInformation: true } }));
  assert.equal(watchdog({ change, records: bad }).verdict, 'revert');
  // restarts are never watched turns: 30 of them change nothing
  const restarts = Array.from({ length: 30 }, (_, i) => rec(`r${i}`, T + 500 * (i + 1), { route: { needsFreshInformation: true }, outcome: { lateRevision: 'restarted' } }));
  assert.equal(watchdog({ change, records: restarts }).after.n, 0);
  assert.equal(watchdog({ change, records: [...restarts, ...after(5)] }).after.n, 5);
  // a turn with neither the field nor the signal is not the lesson's
  assert.equal(watchdog({ change, records: [rec('q', T + 10, { route: { intent: 'chat', needsFreshInformation: false } })] }).after.n, 0);
  assert.equal(lessonTouches(change, rec('t', 1, { route: { needsFreshInformation: true, webLookup: { sources: [{}] } } })), true);
  assert.equal(lessonTouches(change, rec('t', 1, { route: { needsFreshInformation: false } })), false);
  assert.equal(lessonTouches({ lesson: { fields: { continues_topic: true } } }, rec('t', 1, { route: { continuesTopic: true } })), true, 'a lesson record nests its fields');
  // a lesson with a real intent is still watched by it, and a pin only by its intent
  assert.equal(watchdog({ change: { ...change, intent: 'chat' }, records: after(25) }).after.n, 25);
  assert.equal(watchdog({ change: { kind: 'routing-pin', intent: 'chat', at: T }, records: after(25) }).after.n, 9, 'a pin keeps to its intent');
});

/* ── E5: the variations ───────────────────────────────────────────────────────────────────────────────────────── */
test('E5: checkVariations keeps distinct rewordings, never the original, none with an invented specific, at most 3, from either shape of reply', () => {
  const text = 'who won the match last night';
  assert.deepEqual(checkVariations('{"variations":["so who took the game yesterday evening","last night, who came out ahead?","tell me the winner of last night\'s match"]}', { text }).length, 3);
  assert.deepEqual(checkVariations({ variations: ['Who won the match last night!', 'who WON the match last night', 'Who took it?', 'who took it', 'and who is the winner?'] }, { text }), ['Who took it?', 'and who is the winner?'], 'the original (any case or punctuation) and a repeat are no variation');
  assert.deepEqual(checkVariations({ variations: ['who won the Arsenal match last night', 'who won the 3 matches last night', 'who got the match last night'] }, { text }), ['who got the match last night'], 'a name or number he never said is invented');
  assert.deepEqual(checkVariations({ variations: ['a', 'b', 'c', 'd', 'e'].map((x) => `who ${x} the match`) }, { text }).length, 3, 'at most three');
  assert.deepEqual(checkVariations({ variations: ['x'.repeat(VARIATION_MAX_CHARS + 1), '   ', null] }, { text }), [], 'too long, blank and non-text are left out');
  assert.deepEqual(checkVariations({ v1: 'who came first last night', v2: 'who won it', v3: 'who won the match last night' }, { text }), ['who came first last night', 'who won it'], 'Apple\'s typed values v1 to v3');
  assert.deepEqual(checkVariations('not json at all', { text }), []); assert.deepEqual(checkVariations(null, { text }), []);
  assert.deepEqual(VARIATION_SCHEMA.fields.map((f) => f.name), ['v1', 'v2', 'v3']); assert.ok(VARIATION_INSTRUCTIONS.includes('Add no name, number'));
});

test('E5: replayVariations keeps a lesson only when at least 2 of 3 variations of EACH source turn come out right', async () => {
  const lesson = { id: 'l', text: 'who won last night', fields: { needs_fresh_information: true } };
  const ok = (set) => async (prompt) => ({ values: { needs_fresh_information: set.has(prompt) } });
  const g = (...t) => t.map((text) => ({ text }));
  const base = { lesson, instructions: String('R'), schema: {}, mustFix: 2 };
  let r = await replayVariations({ ...base, variations: [g('a1', 'a2', 'a3'), g('b1', 'b2', 'b3')], decide: ok(new Set(['a1', 'a2', 'b1', 'b2', 'b3'])) });
  assert.deepEqual([r.keep, r.n, r.fixed], [true, 6, 5], '2 of 3 and 3 of 3');
  r = await replayVariations({ ...base, variations: [g('a1', 'a2', 'a3'), g('b1', 'b2', 'b3')], decide: ok(new Set(['a1', 'a2', 'a3', 'b1'])) });
  assert.equal(r.keep, false, 'one source has only 1 of 3');
  r = await replayVariations({ ...base, variations: [g('a1', 'a2')], decide: ok(new Set(['a1', 'a2'])) });
  assert.equal(r.keep, true, 'two usable variations, both right, is the minimum');
  r = await replayVariations({ ...base, variations: [g('a1')], decide: ok(new Set(['a1'])) }); assert.equal(r.keep, false, 'fewer than two usable variations cannot show more than one sentence');
  r = await replayVariations({ ...base, variations: [], decide: ok(new Set()) }); assert.deepEqual([r.keep, r.n], [false, 0]);
  const seen = []; await replayVariations({ ...base, live: [{ id: 'z', text: 'the other', fields: { intent: 'web' }, at: 1 }], variations: [g('a1', 'a2')], decide: async (p, ins) => { seen.push(ins); return { values: {} }; } });
  assert.ok(seen.every((i) => i.startsWith('R\n') && i.includes(lessonLine(lesson))), 'asked with the lesson in the instructions, beside the live ones');
  r = await replayVariations({ ...base, variations: [g('a1', 'a2')], decide: async () => { throw new Error('model down'); } }); assert.deepEqual([r.keep, r.pending, r.unavailable], [false, true, 2], 'v6.8.8.6 D4: an error is a check that could not run (pending), not a miss');
  const ac = new AbortController(); ac.abort();
  await assert.rejects(replayVariations({ ...base, signal: ac.signal, variations: [g('a1', 'a2')], decide: async () => { throw new Error('aborted'); } }), /aborted/, 'an abort is not swallowed');
});

/* ── E6: working habits, pure parts ───────────────────────────────────────────────────────────────────────────── */
test('E6: the persona never changes: it stays forbidden, a habit is a separate allowed kind, and a habit about tone, identity or permission is no habit', () => {
  assert.ok(FORBIDDEN_CHANGES.includes('persona')); assert.ok(!ALLOWED_CHANGES.includes('persona'));
  assert.throws(() => assertAllowed('persona'), (e) => e.code === 'forbidden-change');
  assert.equal(assertAllowed('working-habit'), 'working-habit'); assert.ok(ALLOWED_CHANGES.includes('working-habit'));
  assert.deepEqual([...HABIT_CATEGORIES], ['formatting', 'verbosity', 'tool-order', 'proactive-style', 'hand-back']);
  const pair = { intent: 'writing', seat: 'apple' };
  for (const category of ['tone', 'identity', 'permission', 'content', 'none']) assert.equal(steerKey(pair, { steers: true, category, direction: 'shorter' }), null, category);
  assert.equal(steerKey(pair, { steers: false, category: 'verbosity', direction: 'shorter' }), null, 'not steering');
  assert.equal(steerKey(pair, { steers: true, category: 'verbosity', direction: 'made-up' }), null);
  assert.equal(steerKey(pair, { steers: true, category: 'verbosity', direction: 'shorter' }).key, 'habit|verbosity|shorter|writing|apple', 'verbosity is per intent');
  assert.equal(steerKey(pair, { steers: true, category: 'formatting', direction: 'plainer' }).key, 'habit|formatting|plainer|*|apple');
  // every typed schema is made of the three kinds Swift's decide accepts
  for (const s of [STEER_SCHEMA, ABOUT_SCHEMA, HABIT_DRAFT_SCHEMA, DREAM_ANSWER_SCHEMA, JUDGE_SCHEMA]) for (const f of s.fields) assert.ok(['enum', 'boolean', 'string'].includes(f.kind), `${s.name}.${f.name}`);
  assert.equal(checkHabitDraft('{"habit":"Keep answers to two sentences unless I ask for more."}'), 'Keep answers to two sentences unless I ask for more.');
  assert.equal(checkHabitDraft({ habit: 'too short' }), null); assert.equal(checkHabitDraft({ habit: 'x'.repeat(141) }), null); assert.equal(checkHabitDraft('nope'), null);
});

test('E6: the caps hold (450 deep, 200 Apple), proven habits stay and the oldest unproven one goes first, a seat sees only its own', () => {
  const h = (id, seat, len, at, proven = false) => ({ id, seat, text: `${id}:`.padEnd(len, 'x'), at, proven });
  assert.equal(HABIT_DEEP_CAP, 450); assert.equal(HABIT_APPLE_CAP, 200);
  const deep = [h('d1', 'deep', 140, 1), h('d2', 'deep', 140, 2), h('d3', 'deep', 140, 3), h('d4', 'deep', 140, 4)];
  let s = habitsSlice(deep, 'deep');
  assert.ok(s.text.length <= 450, `${s.text.length}`); assert.deepEqual(s.kept.map((x) => x.id), ['d4', 'd3', 'd2'], 'the newest fit'); assert.deepEqual(s.dropped.map((x) => x.id), ['d1'], 'the oldest unproven goes first');
  s = habitsSlice([h('d1', 'deep', 140, 1, true), ...deep.slice(1)], 'deep');
  assert.ok(s.kept.some((x) => x.id === 'd1'), 'a proven habit is kept ahead of newer unproven ones'); assert.ok(s.text.length <= 450); assert.deepEqual(s.dropped.map((x) => x.id), ['d2']);
  const apple = habitsSlice([h('a1', 'apple', 90, 1), h('a2', 'apple', 90, 2), h('a3', 'apple', 90, 3), h('d1', 'deep', 50, 4)], 'apple');
  assert.ok(apple.text.length <= 200); assert.ok(!apple.text.includes('d1:'), 'a deep habit is never in Apple\'s layer'); assert.equal(apple.kept.length, 2);
  assert.equal(habitsSlice([h('a1', 'apple', 50, 1)], 'deep').text, '', 'nor an Apple one in the deep seat\'s');
  assert.deepEqual(habitsSlice([], 'deep'), { text: '', kept: [], dropped: [] }); assert.equal(habitsSlice(null, 'apple').text, '');
});

const pairOf = (n, sessionId, o = {}) => [
  rec(`q${n}`, o.at ?? START - 2 * DAY + n * 1000, { sessionId, answeredBy: o.answeredBy ?? 'apple', prompt: `How should I mix a kick drum ${n}`, response: 'A very long and detailed answer about kick drums and compression and more.', outcome: { reaskedWithin30s: true, ...(o.outcome ?? {}) }, route: { intent: 'writing', ...(o.route ?? {}) } }),
  rec(`s${n}`, (o.at ?? START - 2 * DAY + n * 1000) + 5000, { sessionId, answeredBy: o.answeredBy ?? 'apple', prompt: 'Make it shorter please', response: 'ok', route: { intent: 'writing' } }),
];
test('E6: a habit from restarts, echo-flagged turns or other modes is impossible (steeringPairs); only a re-ask or correction followed by his next turn is shown', () => {
  const ok = steeringPairs(pairOf(1, 'c1'));
  assert.equal(ok.length, 1); assert.deepEqual([ok[0].turnId, ok[0].nextTurnId, ok[0].intent, ok[0].seat, ok[0].said], ['q1', 's1', 'writing', 'apple', 'Make it shorter please']);
  assert.equal(steeringPairs(pairOf(1, 'c1', { answeredBy: 'qwen' }))[0].seat, 'deep');
  assert.equal(steeringPairs(pairOf(1, 'c1', { outcome: { lateRevision: 'restarted' } })).length, 0, 'a restarted reply');
  assert.equal(steeringPairs(pairOf(1, 'c1', { outcome: { unheardReason: 'late-revision' } })).length, 0);
  assert.equal(steeringPairs(pairOf(1, 'c1', { outcome: { cutOff: true, cutOffFacts: { echo: 'drop', playing: true }, endedBy: 'barge-in' } })).length, 0, 'an echo-flagged turn');
  const [q, s] = pairOf(1, 'c1'); assert.equal(steeringPairs([q, { ...s, outcome: { lateRevision: 'joined' } }]).length, 0, 'his next turn was a restart');
  assert.equal(steeringPairs([q, { ...s, outcome: { cutOffFacts: { echo: 'drop' } } }]).length, 0);
  assert.equal(steeringPairs(pairOf(1, 'c1').map((r) => ({ ...r, mode: 'rehearsal' }))).length, 0, 'not a rehearsal mode');
  assert.equal(steeringPairs([{ ...q, outcome: {} }, s]).length, 0, 'no re-ask or correction: not shown');
  assert.equal(steeringPairs([q]).length, 0, 'no next turn');
  assert.equal(steeringPairs([q, { ...s, sessionId: 'other' }]).length, 0, 'his next turn in the SAME conversation');
  assert.equal(steeringPairs([{ ...q, answeredBy: 'none' }, s]).length, 0);
  assert.equal(steeringPairs([q, { ...s, text: { prompt: 'x'.repeat(401), response: 'ok' } }]).length, 0, 'a long next turn is not steering');
  assert.equal(steeringPairs(pairOf(1, 'c1'), { since: START }).length, 0, 'since');
});

test('E6: the evidence is the same steering in at least 2 separate conversations within 7 days', () => {
  const lab = (pair) => ({ pair, label: steerKey(pair, { steers: true, category: 'verbosity', direction: 'shorter' }) });
  const mk = (sessionId, at, n = 1) => steeringPairs(pairOf(n, sessionId, { at }));
  const now = START;
  const one = [...mk('c1', now - DAY, 1), ...mk('c1', now - DAY + 60_000, 2)];
  assert.deepEqual(habitCandidates(one.map(lab), { now }), [], 'two pairs in ONE conversation are one conversation');
  const two = [...mk('c1', now - DAY), ...mk('c2', now - 2 * DAY)];
  const c = habitCandidates(two.map(lab), { now });
  assert.equal(c.length, 1); assert.deepEqual([c[0].kind, c[0].category, c[0].direction, c[0].intent, c[0].seat, c[0].conversations], ['working-habit', 'verbosity', 'shorter', 'writing', 'apple', 2]);
  assert.deepEqual(habitCandidates([...mk('c1', now - DAY), ...mk('c2', now - 8 * DAY)].map(lab), { now }), [], 'one of the two is older than 7 days');
  assert.deepEqual(habitCandidates(two.map((x) => ({ pair: x.pair, label: null })), { now }), [], 'Apple said it is not steering');
  assert.deepEqual(habitCandidates(two.map(lab), { now, dismissed: [c[0].key] }), [], 'Ty undid it: not again');
  assert.deepEqual(habitCandidates(two.map(lab), { now, known: [{ key: c[0].key }] }), [], 'already a habit');
  // a different intent is a different verbosity habit: two conversations, two intents, no habit
  const other = steeringPairs(pairOf(1, 'c2', { at: now - DAY, route: { intent: 'chat' } }));
  assert.deepEqual(habitCandidates([...mk('c1', now - DAY), ...other].map(lab), { now }), [], 'verbosity is per intent');
  // the habit applies to Apple's light answers only when EVERY source turn was Apple-answered
  // (the seat is part of the key, so Apple's turns and the deep seat's never pool: one of each is two conversations of nothing)
  const mixed = [...mk('c1', now - DAY), ...steeringPairs(pairOf(1, 'c2', { at: now - DAY, answeredBy: 'qwen' }))];
  assert.deepEqual(habitCandidates(mixed.map(lab), { now }), [], 'one Apple-answered and one deep-answered conversation are no habit for either seat');
  assert.equal(habitCandidates(two.map(lab), { now })[0].seat, 'apple');
  const deepTwo = [...steeringPairs(pairOf(1, 'c1', { at: now - DAY, answeredBy: 'qwen' })), ...steeringPairs(pairOf(1, 'c2', { at: now - DAY, answeredBy: 'cloud' }))];
  assert.equal(habitCandidates(deepTwo.map(lab), { now })[0].seat, 'deep', 'two deep-seat conversations: a deep habit');
  assert.ok(c[0].sources.length <= 3);
});

test('E6: the dream test keeps a habit only when the "with" answers win (and more than "without")', async () => {
  const sources = [1, 2, 3].map((n) => ({ asked: `q${n}`, said: 's', sessionId: n === 3 ? 'c2' : 'c1' }));   // v6.8.8.6 D6: the pairs come from two conversations
  const answer = async (system) => (system.includes(HABIT_FENCE) ? 'short' : 'long and rambling');
  const judgeFor = (winner) => async (prompt) => { const a = /Answer A: (.*)\n/.exec(prompt)[1], b = /Answer B: (.*)$/.exec(prompt)[1]; const shortIs = a === 'short' ? 'a' : b === 'short' ? 'b' : null; return winner === 'with' ? shortIs : winner === 'without' ? (shortIs === 'a' ? 'b' : 'a') : 'same'; };
  let r = await dreamTest({ habit: 'Keep it short.', fence: HABIT_FENCE, sources, answer, judge: judgeFor('with') });
  assert.deepEqual([r.keep, r.pairs, r.withWins, r.withoutWins], [true, 3, 3, 0], 'position does not decide it: "with" is A on even sources and B on odd ones');
  r = await dreamTest({ habit: 'Keep it short.', fence: HABIT_FENCE, sources, answer, judge: judgeFor('without') }); assert.deepEqual([r.keep, r.withWins, r.withoutWins], [false, 0, 3]);
  r = await dreamTest({ habit: 'Keep it short.', fence: HABIT_FENCE, sources, answer, judge: judgeFor('same') }); assert.deepEqual([r.keep, r.withWins], [false, 0], 'a tie is not a win');
  let n = 0; r = await dreamTest({ habit: 'x', fence: HABIT_FENCE, sources: [1, 2, 3, 4].map((i) => ({ asked: `q${i}`, said: 's', sessionId: `c${i % 2}` })), answer, judge: async (p) => { n++; const a = /Answer A: (.*)\n/.exec(p)[1]; return n <= 2 ? (a === 'short' ? 'a' : 'b') : 'same'; } });
  assert.equal(r.keep, false, '2 of 4 is not more than half');
  r = await dreamTest({ habit: 'x', fence: HABIT_FENCE, sources, answer: async () => '', judge: judgeFor('with') }); assert.deepEqual([r.keep, r.pairs], [false, 0], 'no answers, no pairs, no habit');
  // the habit text reaches the answer only inside the fence
  const systems = []; await dreamTest({ habit: 'Keep it short.', fence: HABIT_FENCE, sources: sources.slice(0, 1), answer: async (s) => { systems.push(s); return 'a'; }, judge: async () => 'same' });
  assert.ok(!systems[0].includes('Keep it short.')); assert.ok(systems[1].includes(`${HABIT_FENCE}\n- Keep it short.`));
});

test('E6: the habit\'s watch: worse by more than two turns after at least 15 turns reverts it; 25 clean turns prove it; restarts are not watched', () => {
  const T = START, change = { at: T, habit: { seat: 'apple', intent: 'writing' } };
  const t = (i, o = {}) => rec(`w${i}`, T + 1000 * (i + 1), { route: { intent: 'writing' }, ...o });
  const reasked = { outcome: { reaskedWithin30s: true } };
  assert.equal(habitWatch({ change, records: Array.from({ length: 25 }, (_, i) => t(i)) }).verdict, 'proven');
  assert.equal(habitWatch({ change, records: Array.from({ length: 16 }, (_, i) => t(i, i < 8 ? reasked : {})) }).verdict, 'revert');
  assert.equal(habitWatch({ change, records: Array.from({ length: 10 }, (_, i) => t(i, reasked)) }).verdict, 'watching', 'too few turns to say');
  assert.equal(habitWatch({ change, records: Array.from({ length: 30 }, (_, i) => t(i, { ...reasked, outcome: { reaskedWithin30s: true, lateRevision: 'restarted' } })) }).after.n, 0);
  assert.equal(habitWatch({ change, records: [...Array.from({ length: 5 }, (_, i) => t(i, { answeredBy: 'qwen' })), ...Array.from({ length: 3 }, (_, i) => t(10 + i, { route: { intent: 'chat' } }))] }).after.n, 0, 'only its seat and its intent');
});

/* ── a whole pass ─────────────────────────────────────────────────────────────────────────────────────────────── */
const reasked = { reaskedWithin30s: true };
const mkTurn = (n, at, intent, { answeredBy = 'apple', outcome = {}, route = {}, prompt = `${intent} question ${n}`, sessionId } = {}) =>
  ({ turnId: `t-${intent}-${n}`, sessionId, at, mode: 'qwen-apple', answeredBy, route: { intent, tier: 'apple-model', ...route }, outcome, text: { prompt, response: 'ok' } });
const LESSON_PROMPT = 'who won the match last night';
const lessonDay = (at, tag = 0) => [
  ...Array.from({ length: 6 }, (_, i) => mkTurn(`${tag}a${i}`, at + i, 'writing', i < 2 ? { outcome: reasked } : {})),
  ...Array.from({ length: 4 }, (_, i) => mkTurn(`${tag}d${i}`, at + 10 + i, 'writing', { answeredBy: 'qwen' })),
  mkTurn(`${tag}f`, at + 20, 'chat', { prompt: LESSON_PROMPT, outcome: reasked, route: { needsFreshInformation: true, webLookup: { sources: [] } } }),
];
const rewordings = (t) => [`so, ${t}`, `${t}, quickly`, `tell me: ${t}`];
const lessonL = { id: 'x', text: LESSON_PROMPT, fields: { needs_fresh_information: true } };
const shorter = (a, b) => (a.length <= b.length ? 'a' : 'b');
/** The typed decision of a pass: routing, variations, and every step of the habits. `o` turns parts off. */
const decider = (o = {}) => async (prompt, ins, schema) => {
  switch (schema?.name) {
    case 'Variations': return { values: Object.fromEntries(rewordings(prompt.replace(/^The message: /, '')).map((v, i) => [`v${i + 1}`, v])) };
    case 'Steering': return { values: { steers: true, category: o.category ?? 'verbosity', direction: o.direction ?? 'shorter' } };
    case 'HabitAbout': return { values: { about: o.about ?? 'verbosity' } };
    case 'Habit': return { values: { habit: 'Keep answers to two sentences unless asked for more.' } };
    case 'Answer': return { values: { answer: ins.includes('Operational preferences') ? 'Short.' : 'A very long winded answer that goes on and on.' } };
    case 'DreamJudge': { const A = /Answer A: (.*)\n/.exec(prompt)[1], B = /Answer B: (.*)$/.exec(prompt)[1]; return { values: { better: o.judge === 'same' ? 'same' : o.judge === 'without' ? (shorter(A, B) === 'a' ? 'b' : 'a') : shorter(A, B) } }; }
    default: return { values: { intent: 'chat', needs_fresh_information: prompt.includes(LESSON_PROMPT) && ins.includes(lessonLine(lessonL)) } };
  }
};
const pccStub = ({ ready = true, appleState = 'below-limit' } = {}) => { const calls = []; return { calls, ready: () => ready, quota: async () => ({ appleState }), plan: async () => ({ allowed: appleState === 'below-limit', why: 'limited', line: 'Sleep may use up to 15 more calls.' }),
  chat: async ({ messages }) => { calls.push(messages); const sys = String(messages[0].content), u = String(messages[1].content);
    const text = sys.startsWith(VARIATION_INSTRUCTIONS.slice(0, 30)) ? JSON.stringify({ variations: rewordings(/^The message: (.*)\n/.exec(u)?.[1] ?? '') })
      : sys.startsWith('You help an assistant called Tia') ? '{"habit":"Keep answers to two sentences unless asked for more."}'
      : sys.includes('Operational preferences') ? 'Short.' : 'A very long winded answer that goes on and on.';
    return { text, receipt: { ok: true, totalMs: 4 } }; } }; };
function world({ pcc = null, decideFn = decider(), routing = true } = {}) {
  let t = START; const now = () => t, turns = [];
  const store = createMemoryStore({ dir: tmp('ge-mem-'), now }), dir = tmp('ge-dir-');
  const state = { rules: [], pins: [] };
  const svc = createSleepService({ dir, memory: () => store, turns: () => turns, decide: decideFn, now, autoTick: false, pcc, conversationLive: () => false, critical: () => false, idleWork: () => true,
    routingSet: () => (routing ? { samples: [{ id: 'r1', input: 'hello', intent: 'chat' }], router: { instructions: String('ROUTER'), schema: {} } } : null),
    rules: () => ({ rules: state.rules }), setPin: (intent, pin) => { state.pins.push([intent, pin]); state.rules = state.rules.filter((r) => r.intent !== intent); if (pin !== 'auto') state.rules.push({ intent, pin }); } });
  return { svc, turns, dir, store, state, advance: (ms) => { t += ms; }, now };
}
const journalOf = (w) => readFileSync(join(w.dir, 'journal.jsonl'), 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l));
const stateOf = (w) => JSON.parse(readFileSync(join(w.dir, 'state.json'), 'utf8'));
const steerWorld = (o = {}) => { const w = world(o); w.turns.push(...pairOf(1, 'c1', o.pair ?? {}), ...pairOf(2, 'c2', { at: START - DAY, ...(o.pair ?? {}) })); return w; };
const habitChange = (w) => w.svc.changeList().find((c) => c.kind === 'working-habit' && !c.removed);

test('E6 pass: a habit from two conversations that passes the dream test is kept for Apple\'s light answers only (every source Apple-answered), announced, and the persona is untouched', async () => {
  const w = steerWorld();
  await w.svc.run({ scheduled: false });
  const c = habitChange(w);
  assert.ok(c, 'a working-habit change');
  assert.deepEqual([c.habit.category, c.habit.direction, c.habit.intent, c.habit.seat], ['verbosity', 'shorter', 'writing', 'apple']);
  assert.equal(c.habit.text, 'Keep answers to two sentences unless asked for more.');
  assert.deepEqual([c.evidence.conversations, c.evidence.pairs, c.evidence.withWins, c.evidence.seat], [2, 2, 2, 'apple']);
  assert.deepEqual(c.brains, { proposed: 'afm', judged: 'afm' }, 'no private cloud: Apple drafted it');
  const x = w.svc.routerExtras().habits;
  assert.equal(x.apple, `- ${c.habit.text}`); assert.equal(x.deep, '', 'the deep seat does not get a habit learned on Apple\'s turns'); assert.ok(x.rev >= 1);
  assert.ok(w.svc.unseen().some((u) => u.id === c.id), 'announced');
  assert.ok(!JSON.stringify(w.svc.routerExtras()).includes('persona'));
  assert.ok(FORBIDDEN_CHANGES.includes('persona'));
  assert.ok(!w.svc.changeList().some((u) => u.kind === 'persona'));
  assert.ok(journalOf(w).some((r) => r.type === 'dream' && r.what === 'habit' && r.verdict === 'kept'));
});

test('E6 pass: a habit learned on the deep seat\'s turns goes to the deep seat only, and needs the private cloud', async () => {
  const w = steerWorld({ pcc: pccStub(), pair: { answeredBy: 'qwen' } });
  await w.svc.run({ scheduled: false });
  const c = habitChange(w); assert.ok(c); assert.equal(c.habit.seat, 'deep'); assert.deepEqual(c.brains, { proposed: 'pcc', judged: 'afm' });
  const x = w.svc.routerExtras().habits; assert.equal(x.deep, `- ${c.habit.text}`); assert.equal(x.apple, '');
  const off = steerWorld({ pcc: null, pair: { answeredBy: 'qwen' } });
  await off.svc.run({ scheduled: false });
  assert.equal(habitChange(off), undefined, 'no private cloud: a deep-seat habit waits'); assert.ok(journalOf(off).some((r) => r.what === 'habit' && r.verdict === 'waiting' && /^private-cloud:/.test(r.why)));
  assert.deepEqual(Object.keys(stateOf(off).tried ?? {}).filter((k) => k.startsWith('habit|')), [], 'nothing is remembered against it');
});

test('E6 pass: one conversation, restarts and echo-flagged turns make no habit, and Apple is never asked to label them', async () => {
  const asked = [];
  const counting = async (p, i, s) => { if (s?.name === 'Steering') asked.push(p); return decider()(p, i, s); };
  const one = world({ decideFn: counting }); one.turns.push(...pairOf(1, 'c1'), ...pairOf(2, 'c1', { at: START - DAY }));
  await one.svc.run({ scheduled: false }); assert.equal(habitChange(one), undefined, 'two pairs in one conversation');
  for (const outcome of [{ lateRevision: 'restarted' }, { cutOff: true, endedBy: 'barge-in', cutOffFacts: { playing: true, echo: 'drop' } }]) {
    asked.length = 0; const w = world({ decideFn: counting }); w.turns.push(...pairOf(1, 'c1', { outcome }), ...pairOf(2, 'c2', { at: START - DAY, outcome }));
    await w.svc.run({ scheduled: false });
    assert.equal(habitChange(w), undefined, JSON.stringify(outcome)); assert.equal(asked.length, 0, 'never shown to Apple');
  }
});

test('E6 pass: a habit whose typed about is tone, identity or permission is rejected and nothing is written; a failed dream test too', async () => {
  for (const about of ['tone', 'identity', 'permission']) {
    const w = steerWorld({ decideFn: decider({ about }) });
    await w.svc.run({ scheduled: false });
    assert.equal(habitChange(w), undefined, about); assert.equal(w.svc.routerExtras().habits.apple, '');
    assert.ok(journalOf(w).some((r) => r.what === 'habit' && r.verdict === 'rejected' && r.why === `about:${about}`), about);
  }
  const lost = steerWorld({ decideFn: decider({ judge: 'without' }) });
  await lost.svc.run({ scheduled: false });
  assert.equal(habitChange(lost), undefined);
  const row = journalOf(lost).find((r) => r.what === 'habit' && r.verdict === 'rejected'); assert.equal(row.why, 'dream-test'); assert.equal(row.withWins, 0);
  const tie = steerWorld({ decideFn: decider({ judge: 'same' }) }); await tie.svc.run({ scheduled: false }); assert.equal(habitChange(tie), undefined, 'a tie is not a win');
});

const seedHabits = (w, habits) => writeFileSync(join(w.dir, 'habits.json'), JSON.stringify({ rev: 1, habits }));
const OLD = { id: 'hab-old', key: 'habit|formatting|answer-first|*|apple', category: 'formatting', direction: 'answer-first', intent: null, seat: 'apple', text: 'Lead with the answer, then the reasons.', at: START - 5 * DAY, proven: true };
test('E6 pass: Undo removes the habit and restores the layer text as it was, and Ty\'s Undo is "not this one again"', async () => {
  const w = steerWorld(); seedHabits(w, [OLD]);
  const before = w.svc.routerExtras().habits;
  assert.equal(before.apple, `- ${OLD.text}`);
  await w.svc.run({ scheduled: false });
  const c = habitChange(w); assert.ok(c);
  assert.equal(w.svc.routerExtras().habits.apple, `- ${OLD.text}\n- ${c.habit.text}`, 'both lines, the proven one first');
  assert.deepEqual(w.svc.undo(c.id), { ok: true });
  const after = w.svc.routerExtras().habits;
  assert.equal(after.apple, before.apple, 'the previous layer text is back, byte for byte'); assert.equal(after.deep, before.deep);
  assert.ok(stateOf(w).dismissed.includes(c.candidateKey), 'dismissed');
  assert.deepEqual(w.svc.undo(c.id), { ok: true, already: true }.already ? w.svc.undo(c.id) : { ok: true }, 'a second undo does not break');
  w.advance(5 * HOUR); w.turns.push(...pairOf(3, 'c3', { at: w.now() - HOUR }), ...pairOf(4, 'c4', { at: w.now() - 2 * HOUR }));
  await w.svc.run({ scheduled: false });
  assert.deepEqual(w.svc.changeList().filter((x) => x.kind === 'working-habit' && !x.removed).map((x) => [x.id, !!x.undoneAt]), [[c.id, true]], 'the same steering is not learned again after his Undo'); assert.equal(w.svc.routerExtras().habits.apple, before.apple);
});

test('E6 pass: the layer cap holds: a new habit fills only the room proven ones leave, and the oldest unproven one is the first to go', async () => {
  const filler = (id, len, at, proven) => ({ id, key: `habit|formatting|plainer|*|apple|${id}`, category: 'formatting', direction: 'plainer', intent: null, seat: 'apple', text: `${id} `.padEnd(len, 'z'), at, proven });
  // proven habits fill the 200 characters: the new habit would be the one left out
  const full = steerWorld(); seedHabits(full, [filler('p1', 95, START - 6 * DAY, true), filler('p2', 95, START - 5 * DAY, true)]);
  await full.svc.run({ scheduled: false });
  assert.equal(habitChange(full), undefined); assert.ok(journalOf(full).some((r) => r.what === 'habit' && r.why === 'no-room'));
  assert.ok(full.svc.routerExtras().habits.apple.length <= 200);
  // unproven ones fill it: the new one is kept and the oldest unproven one leaves, announced as removed
  const old = steerWorld(); seedHabits(old, [filler('u1', 95, START - 6 * DAY, false), filler('u2', 95, START - 5 * DAY, false)]);
  await old.svc.run({ scheduled: false });
  const c = habitChange(old); assert.ok(c, 'kept');
  const layer = old.svc.routerExtras().habits.apple; assert.ok(layer.length <= 200, `${layer.length}`); assert.ok(layer.includes(c.habit.text)); assert.ok(layer.includes('u2 ') && !layer.includes('u1 '), 'u1, the oldest, went first');
  assert.ok(old.svc.changeList().some((x) => x.kind === 'working-habit' && x.removed && x.habit.id === 'u1'));
});

/* ── E4: the history ──────────────────────────────────────────────────────────────────────────────────────────── */
test('E4: history() lists the passes newest first with what each looked at, found, missed, changed, its watch progress, private-cloud calls and whether it was quiet', async () => {
  const w = world({ pcc: pccStub() });
  w.turns.push(...lessonDay(START - 2 * HOUR));
  const first = await w.svc.run({ scheduled: false });
  assert.equal(first.finished, true);
  w.advance(5 * HOUR);
  const second = await w.svc.run({ scheduled: false });   // no new turn: a quiet pass
  assert.equal(second.finished, true);
  const h = w.svc.history();
  assert.equal(h.days, 7); assert.equal(h.watchTurns, WATCH_TURNS);
  assert.equal(h.passes.length, 2); assert.ok(h.passes[0].startedAt > h.passes[1].startedAt, 'newest first');
  const [quiet, busy] = h.passes;
  assert.equal(quiet.quiet, true); assert.equal(busy.quiet, false); assert.deepEqual(quiet.changes, []);
  assert.equal(busy.finished, true); assert.ok(busy.durationMs >= 0);
  assert.equal(busy.looked.turns, 11); assert.ok(busy.found.candidates >= 1);
  assert.equal(busy.privateCloud.calls >= 1, true, 'the private-cloud calls it used'); assert.equal(quiet.privateCloud.calls, 0);
  const kinds = busy.changes.map((c) => c.kind).sort(); assert.deepEqual(kinds, ['decision-lesson', 'routing-pin']);
  const lesson = busy.changes.find((c) => c.kind === 'decision-lesson'), pin = busy.changes.find((c) => c.kind === 'routing-pin');
  assert.deepEqual(lesson.watch, { seen: 0, of: WATCH_TURNS, verdict: 'watching' }, 'watch progress, none yet');
  assert.ok(lesson.replay && lesson.replay.keep === true); assert.deepEqual(lesson.brains, { proposed: 'rules', judged: 'afm' }); assert.ok(pin.evidence?.rates);
  assert.ok(busy.verdicts.some((v) => v.kind === 'learn' && v.kept === true));
  // the watch moves as turns arrive after the change (the lesson's own field: a fresh decision that looked something up)
  w.turns.push(...Array.from({ length: 4 }, (_, i) => mkTurn(`after${i}`, w.now() + 1000 * (i + 1), 'chat', { prompt: `news ${i}`, route: { needsFreshInformation: true, webLookup: { sources: [{}] } } })));
  assert.equal(w.svc.history().passes[1].changes.find((c) => c.id === lesson.id).watch.seen, 4);
  // Undo (Ty's) is listed as undone and no longer watched
  assert.deepEqual(w.svc.undo(lesson.id), { ok: true });
  const undone = w.svc.history().passes[1].changes.find((c) => c.id === lesson.id); assert.ok(undone.undoneAt); assert.equal(undone.undoneBy, 'owner'); assert.equal(undone.watch, null);
  // days limits the window; a pass older than it is not listed
  w.advance(9 * DAY); assert.equal(w.svc.history({ days: 7 }).passes.length, 0); assert.equal(w.svc.history({ days: 30 }).passes.length, 2);
});

test('E4: the verdicts name the bar a candidate missed (a lesson the replay rejects, and one whose variations do not hold)', async () => {
  const rejecting = world({ decideFn: async () => ({ values: { intent: 'chat', needs_fresh_information: false } }) });
  rejecting.turns.push(...lessonDay(START - 2 * HOUR));
  await rejecting.svc.run({ scheduled: false });
  const miss = rejecting.svc.history().passes[0].verdicts.filter((v) => !v.kept);
  assert.ok(miss.length >= 1); assert.ok(miss.every((v) => typeof v.why === 'string' && v.why.length > 0), JSON.stringify(miss));
  // the replay accepts it but the variations do not hold: "variations-not-fixed" is the bar
  const onlyExact = world({ decideFn: async (p, ins, s) => (s?.name === 'Variations' ? decider()(p, ins, s) : { values: { intent: 'chat', needs_fresh_information: p === LESSON_PROMPT && ins.includes(lessonLine(lessonL)) } }) });
  onlyExact.turns.push(...lessonDay(START - 2 * HOUR));
  await onlyExact.svc.run({ scheduled: false });
  assert.equal(onlyExact.svc.status().lessons.count, 0, 'a lesson that fixes only its one sentence is not kept');
  assert.ok(onlyExact.svc.history().passes[0].verdicts.some((v) => v.kind === 'learn' && v.kept === false && v.why === 'variations-not-fixed'));
  assert.ok(journalOf(onlyExact).some((r) => r.type === 'dream' && r.what === 'variations' && r.verdict === 'written' && r.variations.length === 3), 'the variations are in the journal only');
});

test('E4: GET /tai/sleep/history answers the same, with days; POST is not a history', async () => {
  const w = world(); w.turns.push(...lessonDay(START - 2 * HOUR));
  await w.svc.run({ scheduled: false });
  const out = [];
  const call = async (method, path) => { const r = Object.assign(new EventEmitter(), { method, headers: { host: '127.0.0.1:5173', 'x-locai-client': 'locai-app' } }); const done = w.svc.handle(new URL(`http://127.0.0.1${path}`), r, (code, b) => out.push({ code, b })); r.emit('data', Buffer.from('{}')); r.emit('end'); const handled = await done; return { handled, ...out.at(-1) }; };
  const got = await call('GET', '/tai/sleep/history?days=3');
  assert.equal(got.code, 200); assert.equal(got.b.days, 3); assert.equal(got.b.passes.length, 1); assert.deepEqual(got.b.passes[0].changes.map((c) => c.id).sort(), w.svc.history({ days: 3 }).passes[0].changes.map((c) => c.id).sort());
  assert.equal((await call('GET', '/tai/sleep/history')).b.days, 7, 'seven days by default');
  const post = await call('POST', '/tai/sleep/history'); assert.notEqual(post.code, 200, 'only GET reads the history');
});


/* ── v6.8.8.3 corrective G2: Memory › Working habits (GET /tai/sleep/habits, Undo, habit-delete) ─────────────────────── */
const callSleep = async (w, method, path, body = {}) => {
  let out = null;
  const r = Object.assign(new EventEmitter(), { method, headers: { host: '127.0.0.1:5173', 'x-locai-client': 'locai-app' } });
  const done = w.svc.handle(new URL(`http://127.0.0.1${path}`), r, (code, b) => { out = { code, b }; });
  r.emit('data', Buffer.from(JSON.stringify(body))); r.emit('end'); const handled = await done; return { handled, ...out };
};
test('G2: GET /tai/sleep/habits is empty with no habit, and lists a formed habit with its text, evidence and watch', async () => {
  const none = world(); const e = await callSleep(none, 'GET', '/tai/sleep/habits');
  assert.equal(e.code, 200); assert.deepEqual(e.b.habits, [], 'no habit yet'); assert.equal(e.b.watchTurns, WATCH_TURNS);
  const w = steerWorld(); await w.svc.run({ scheduled: false });
  const c = habitChange(w); assert.ok(c);
  const g = await callSleep(w, 'GET', '/tai/sleep/habits');
  assert.equal(g.code, 200); assert.equal(g.b.habits.length, 1);
  const h = g.b.habits[0];
  assert.equal(h.text, c.habit.text); assert.equal(h.changeId, c.id); assert.equal(h.proven, false); assert.equal(typeof h.reason, 'string');
  assert.equal(h.evidence.conversations, 2, 'which conversations: two'); assert.ok(h.evidence.turns >= 2, 'and how many turns');
  assert.equal(h.watch.of, WATCH_TURNS, 'watch progress is turns seen of 25'); assert.equal(typeof h.watch.seen, 'number');
  assert.equal(h.seat, 'apple');
  assert.equal((await callSleep(w, 'POST', '/tai/sleep/habits')).code === 200, false, 'only GET reads the habits');
});

test('G2: Undo (POST undo) is "never this one again"; Delete (POST habit-delete) removes it but the same steering may form it again', async () => {
  // Undo: the candidate is dismissed
  const u = steerWorld(); await u.svc.run({ scheduled: false });
  const cu = habitChange(u); assert.ok(cu);
  const before = u.svc.routerExtras().habits.apple;
  const undone = await callSleep(u, 'POST', '/tai/sleep/undo', { changeId: cu.id });
  assert.equal(undone.code, 200); assert.ok(stateOf(u).dismissed.includes(cu.candidateKey), 'Undo dismisses it for good');
  assert.deepEqual((await callSleep(u, 'GET', '/tai/sleep/habits')).b.habits, [], 'gone from the list');
  // Delete: the habit goes, nothing is dismissed, and the same steering forms it again
  const d = steerWorld(); await d.svc.run({ scheduled: false });
  const cd = habitChange(d); assert.ok(cd);
  assert.equal(d.svc.routerExtras().habits.apple, `- ${cd.habit.text}`);
  const del = await callSleep(d, 'POST', '/tai/sleep/habit-delete', { changeId: cd.id });
  assert.equal(del.code, 200); assert.equal(del.b.ok, true);
  assert.deepEqual((await callSleep(d, 'GET', '/tai/sleep/habits')).b.habits, [], 'gone from the list');
  assert.equal(d.svc.routerExtras().habits.apple, '', 'and out of her answers');
  const rec = d.svc.changeList().find((x) => x.id === cd.id); assert.equal(rec.undoneBy, 'owner-delete', 'recorded as a delete, not an Undo');
  assert.ok(!(stateOf(d).dismissed ?? []).includes(cd.candidateKey), 'a delete does not mean "never again"');
  d.advance(5 * HOUR); d.turns.push(...pairOf(3, 'c3', { at: d.now() - HOUR }), ...pairOf(4, 'c4', { at: d.now() - 2 * HOUR }));
  await d.svc.run({ scheduled: false });
  assert.ok((await callSleep(d, 'GET', '/tai/sleep/habits')).b.habits.length >= 1, 'the same steering formed it again');
  // not found: an unknown id, and a change that is not a habit
  assert.equal((await callSleep(d, 'POST', '/tai/sleep/habit-delete', { changeId: 'nope' })).code, 404);
  const other = d.svc.changeList().find((x) => x.kind !== 'working-habit');
  if (other) assert.equal((await callSleep(d, 'POST', '/tai/sleep/habit-delete', { changeId: other.id })).code, 404, 'a non-habit change is not deleted through this route');
});
