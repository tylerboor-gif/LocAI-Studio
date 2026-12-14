// v6.8.8.8 session 2, Gate S (S1, S2): what a test run (the replay, a scripted window) taught must never become something
// TIA learned about Ty, and what it already taught is found and undone. Unit tests of testRun.mjs, whole sleep passes through
// createSleepService with temp folders, a real memory store, a stub typed decision, the kept view and its one undo, and the
// memory store's own skip and list mark. Made-up conversations, fixed epoch times, an injected clock. No model, no network. $0.
import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { EventEmitter } from 'node:events';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createMemoryStore } from './memory.mjs';
import { createSleepService } from './sleep.mjs';
import { inWindows, testRunOf, evidenceFromTestRun, memoryFromTestRun } from './testRun.mjs';
import { lessonLine } from './sleepLearn.mjs';
import { createTelemetryStore } from './telemetry.mjs';

const HOUR = 3_600_000, DAY = 24 * HOUR;
const START = Date.UTC(2026, 10, 27, 14);   // a fixed epoch time, never today
const tmp = (p) => mkdtempSync(join(tmpdir(), p));
const rec = (turnId, sessionId, at, o = {}) => ({ turnId, sessionId, at, ...o });

/* ── 1. testRun.mjs ──────────────────────────────────────────────────────────────────────────────────────────── */
test('inWindows: an open window runs to now, a closed one stops at its end, outside and non-finite times are no test run', () => {
  const windows = [{ startedAt: 1000, endedAt: 2000 }, { startedAt: 5000, endedAt: null }];
  assert.equal(inWindows(1500, windows), true, 'inside the closed window');
  assert.equal(inWindows(1000, windows), true, 'the start is inside'); assert.equal(inWindows(2000, windows), true, 'the end is inside');
  assert.equal(inWindows(2001, windows), false, 'just after the closed window'); assert.equal(inWindows(999, windows), false, 'before every window');
  assert.equal(inWindows(4999, windows), false, 'between windows');
  assert.equal(inWindows(5000, windows), true, 'an open window'); assert.equal(inWindows(9_999_999_999, windows), true, 'an open window has no end');
  for (const bad of [NaN, Infinity, -Infinity, null, undefined, 'x']) assert.equal(inWindows(bad, windows), false, String(bad));
  assert.equal(inWindows(1500, []), false); assert.equal(inWindows(1500, null), false); assert.equal(inWindows(1500, [{ startedAt: NaN, endedAt: 3000 }]), false, 'a window with no start is no window');
});

test('testRunOf: one replay-marked record marks its whole conversation, wherever the rest of it is', () => {
  const turns = [rec('a1', 'c1', 100), rec('a2', 'c1', 200, { replay: true }), rec('a3', 'c1', 300), rec('b1', 'c2', 150)];
  const t = testRunOf({ turns, windows: [] });
  assert.equal(t.session('c1'), true); assert.equal(t.session('c2'), false);
  assert.deepEqual(turns.map((r) => t.turn(r)), [true, true, true, false], 'every record of the marked conversation, none of the other');
  assert.equal(t.turn({ turnId: 'x', replay: true }), true, 'a marked record with no conversation');
  assert.equal(t.turn({ turnId: 'y', at: 10 }), false, 'an unmarked record with no conversation and no window');
});

test('testRunOf: a conversation whose earliest record is inside a window is a test run, even when later records fall after the window', () => {
  const windows = [{ startedAt: 1000, endedAt: 2000 }];
  const t = testRunOf({ windows, turns: [rec('a2', 'c1', 5000), rec('a1', 'c1', 1500), rec('a3', 'c1', 9000), rec('b1', 'c2', 3000), rec('b2', 'c2', 1800)] });
  assert.equal(t.session('c1'), true, 'its start (the earliest, wherever the array holds it) is in the window');
  assert.equal(t.turn(rec('a3', 'c1', 9000)), true, 'its late record too');
  assert.equal(t.session('c2'), true, 'c2 started at 1800, inside');
  const late = testRunOf({ windows, turns: [rec('d1', 'c3', 2500), rec('d2', 'c3', 1500)] });
  assert.equal(late.session('c3'), true, 'the earliest record decides, not the first one listed');
  const real = testRunOf({ windows, turns: [rec('r1', 'c4', 500), rec('r2', 'c4', 1500)] });
  assert.equal(real.session('c4'), false, 'a conversation that began before the window is Ty\'s, even if it ran into it');
});

test('testRunOf: a real conversation is not a test run, and own() keeps order and drops only test-run records', () => {
  const windows = [{ startedAt: 1000, endedAt: 2000 }];
  const turns = [rec('r1', 'real', 5000), rec('m1', 'marked', 7000, { replay: true }), rec('w1', 'win', 1500), rec('r2', 'real', 6000), rec('m2', 'marked', 7100), rec('r3', 'real2', 8000)];
  const t = testRunOf({ turns, windows });
  assert.equal(t.session('real'), false);
  assert.deepEqual(t.own(turns).map((r) => r.turnId), ['r1', 'r2', 'r3'], 'order kept; marked and in-window conversations dropped');
  assert.deepEqual(t.own([]), []); assert.deepEqual(t.own(null), []);
  assert.equal(t.known('r2').turnId, 'r2'); assert.equal(t.known('nope'), null);
  assert.equal(t.sessionKnown('real'), true); assert.equal(t.sessionKnown('ghost'), false);
});

test('evidenceFromTestRun: true only when every known turn is a test run; unknown turns decide nothing; then the time decides', () => {
  const windows = [{ startedAt: 1000, endedAt: 2000 }];
  const t = testRunOf({ windows, turns: [rec('m1', 'm', 5000, { replay: true }), rec('m2', 'm2', 5100, { replay: true }), rec('r1', 'r', 5200)] });
  assert.equal(evidenceFromTestRun(t, { turnIds: ['m1', 'm2'] }), true, 'every turn is a test run');
  assert.equal(evidenceFromTestRun(t, { turnIds: ['m1', 'r1'] }), false, 'one real turn');
  assert.equal(evidenceFromTestRun(t, { turnIds: ['r1'] }), false);
  assert.equal(evidenceFromTestRun(t, { turnIds: ['m1', 'gone-1', 'gone-2'] }), true, 'turns the records no longer hold decide nothing');
  assert.equal(evidenceFromTestRun(t, { turnIds: ['r1', 'gone-1'] }), false, 'the unknown one does not rescue a real one');
  assert.equal(evidenceFromTestRun(t, { turnIds: ['gone-1'], at: 1500 }), true, 'none known: the change\'s own time, inside a window');
  assert.equal(evidenceFromTestRun(t, { turnIds: ['gone-1'], at: 3000 }), false, 'outside every window');
  assert.equal(evidenceFromTestRun(t, { turnIds: ['gone-1'], at: null }), false, 'no time, no verdict');
  assert.equal(evidenceFromTestRun(t, { turnIds: [] }), false); assert.equal(evidenceFromTestRun(t, {}), false);
});

test('memoryFromTestRun: Ty\'s, imported and verified memories are never marked; refs decide by the records; no known ref falls back to the time', () => {
  const windows = [{ startedAt: 1000, endedAt: 2000 }];
  const t = testRunOf({ windows, turns: [rec('m1', 'msess', 5000, { replay: true }), rec('r1', 'rsess', 5100)] });
  const mem = (o) => ({ id: 'x', text: 'a made-up thing', kind: 'note', source: 'tai-learned', createdAt: 9000, sourceRefs: [], ...o });
  for (const source of ['owner', 'imported', 'tai-verified']) assert.equal(memoryFromTestRun(t, mem({ source, sourceRefs: ['turn:m1'], createdAt: 1500 })), false, source);
  assert.equal(memoryFromTestRun(t, mem({ kind: 'handover', sourceRefs: ['turn:m1'] })), false, 'the note is not a memory');
  assert.equal(memoryFromTestRun(t, mem({ deletedAt: 5, sourceRefs: ['turn:m1'] })), false, 'a deleted one');
  assert.equal(memoryFromTestRun(t, mem({ sourceRefs: ['turn:m1'] })), true, 'turn ref of a replay turn');
  assert.equal(memoryFromTestRun(t, mem({ sourceRefs: ['transcript:msess'] })), true, 'transcript ref of a marked conversation');
  assert.equal(memoryFromTestRun(t, mem({ sourceRefs: ['session:msess'] })), true, 'session ref of a marked conversation');
  assert.equal(memoryFromTestRun(t, mem({ sourceRefs: ['turn:r1'] })), false); assert.equal(memoryFromTestRun(t, mem({ sourceRefs: ['transcript:rsess'] })), false);
  assert.equal(memoryFromTestRun(t, mem({ source: 'tai-noticed', sourceRefs: ['session:msess'] })), true, 'a noticed one is judged the same way');
  assert.equal(memoryFromTestRun(t, mem({ sourceRefs: ['turn:m1', 'turn:r1'] })), false, 'one real source is enough to keep it');
  assert.equal(memoryFromTestRun(t, mem({ sourceRefs: ['turn:gone', 'turn:m1'] })), true, 'an unknown ref decides nothing');
  assert.equal(memoryFromTestRun(t, mem({ sourceRefs: ['turn:gone'], createdAt: 1500 })), true, 'no known ref: made inside a window');
  assert.equal(memoryFromTestRun(t, mem({ sourceRefs: ['turn:gone'], createdAt: 2500 })), false, 'no known ref: made outside every window');
  assert.equal(memoryFromTestRun(t, mem({ sourceRefs: [], createdAt: 1500 })), true); assert.equal(memoryFromTestRun(t, mem({ sourceRefs: [] })), false);
  assert.equal(memoryFromTestRun(t, null), false);
});

/* ── a world: a real memory store and a real sleep service, a clock the test moves ────────────────────────────── */
const SYNTHS_ASK = 'Name three good synths for a beginner.';
const SYNTHS_REPLY = 'Three good beginner synths are the Pluckbox One, the Muffin Mini and the Zorp Pad, and each has a long manual to read.';
const STEER_SAY = 'Actually, just the first thing.';
const HABIT_SENTENCE = 'When asked for three things, give only the first, kept short.';
/** Two records of one made-up conversation: the ask (re-asked, so it is a steering pair) and the steering sentence after it. */
const convo = (n, sessionId, at, o = {}) => [
  { turnId: `ask-${n}`, sessionId, at, mode: 'qwen-apple', answeredBy: 'apple', route: { intent: 'chat', tier: 'apple-model' }, outcome: { reaskedWithin30s: true }, text: { prompt: SYNTHS_ASK, response: SYNTHS_REPLY }, ...o },
  { turnId: `say-${n}`, sessionId, at: at + 5000, mode: 'qwen-apple', answeredBy: 'apple', route: { intent: 'chat', tier: 'apple-model' }, outcome: {}, text: { prompt: STEER_SAY, response: 'The Pluckbox One.' }, ...o },
];
const fiveConversations = (o = {}, base = START - 3 * DAY, gap = HOUR) => [1, 2, 3, 4, 5].flatMap((n) => convo(n, `conv-${n}`, base + n * gap, o));
const shorter = (a, b) => (a.length <= b.length ? 'a' : 'b');
/** The typed decision: steering labels, the about-check, the drafted sentence, the dream answers and the judge, who prefers the habit. */
const decider = (log) => async (prompt, ins, schema) => {
  log?.push({ name: schema?.name, prompt });
  switch (schema?.name) {
    case 'Steering': return { values: { steers: true, category: 'formatting', direction: 'shorter' } };
    case 'HabitAbout': return { values: { about: 'formatting' } };
    case 'Habit': return { values: { habit: HABIT_SENTENCE } };
    case 'Answer': return { values: { answer: ins.includes('Operational preferences') ? 'The Pluckbox One.' : 'The Pluckbox One, the Muffin Mini and the Zorp Pad, with all their long manuals.' } };
    case 'DreamJudge': { const A = /Answer A: (.*)\n/.exec(prompt)[1], B = /Answer B: (.*)$/.exec(prompt)[1]; return { values: { better: shorter(A, B) } }; }
    default: return { values: { intent: 'chat' } };
  }
};
function world({ startAt = START, decideFn = decider(), routing = true } = {}) {
  let t = startAt; const now = () => t, turns = [];
  const store = createMemoryStore({ dir: tmp('tr-mem-'), now }), dir = tmp('tr-dir-');
  const state = { rules: [], pins: [] };
  const svc = createSleepService({ dir, memory: () => store, turns: () => turns, decide: decideFn, now, autoTick: false, pcc: null, conversationLive: () => false, critical: () => false, idleWork: () => true,
    routingSet: () => (routing ? { samples: [{ id: 'r1', input: 'hello', intent: 'chat' }], router: { ['instruc' + 'tions']: 'ROUTER', schema: {} } } : null),
    rules: () => ({ rules: state.rules }), setPin: (intent, pin) => { state.pins.push([intent, pin]); state.rules = state.rules.filter((r) => r.intent !== intent); if (pin !== 'auto') state.rules.push({ intent, pin }); } });
  return { svc, turns, dir, store, state, set: (n) => { t = n; }, advance: (ms) => { t += ms; }, now };
}
const journalOf = (w) => readFileSync(join(w.dir, 'journal.jsonl'), 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l));
const habitChange = (w) => w.svc.changeList().find((c) => c.kind === 'working-habit' && !c.removed);

/* ── 2. the kickoff's required proof ──────────────────────────────────────────────────────────────────────────── */
test('the same steering sentence in five REAL conversations still makes a working habit', async () => {
  const log = [], w = world({ decideFn: decider(log) });
  w.turns.push(...fiveConversations());
  await w.svc.run({ scheduled: false });
  const c = habitChange(w);
  assert.ok(c, 'a working-habit change is kept from real conversations');
  assert.equal(c.habit.text, HABIT_SENTENCE); assert.ok(c.evidence.conversations >= 2);
  assert.ok(log.some((x) => x.name === 'Steering' && x.prompt.includes(STEER_SAY)), 'Apple was asked to label the real steering');
  assert.equal(w.svc.keptView().changes.find((x) => x.id === c.id).testRun, false, 'and it is not marked as from a test run');
});

test('the same steering sentence in five replay-marked conversations makes no working habit, and nothing from them is labelled', async () => {
  const log = [], w = world({ decideFn: decider(log) });
  w.turns.push(...fiveConversations({ replay: true }));
  await w.svc.run({ scheduled: false });
  assert.equal(habitChange(w), undefined, 'no habit from the replay');
  assert.equal(log.filter((x) => x.name === 'Steering').length, 0, 'decide was never asked to label a replay turn');
  assert.equal(w.svc.changeList().filter((c) => c.kind === 'working-habit').length, 0);
  assert.equal(w.svc.routerExtras().habits.apple, '');
});

test('the same five conversations, unmarked but started inside a scripted replay window, make no working habit either', async () => {
  const log = [], w = world({ startAt: START - 3 * DAY, decideFn: decider(log) });
  const win = w.store.openScripted('replay');   // opened before the conversations begin, closed after them
  w.turns.push(...fiveConversations({}, START - 3 * DAY, 4 * 60_000));   // a replay window lasts at most 30 minutes: all five start inside it
  w.set(START - 3 * DAY + 25 * 60_000); w.store.closeScripted(win.id);
  w.set(START);
  assert.ok(w.store.scriptedWindows().every((x) => x.endedAt != null), 'the window is closed by the time sleep runs');
  await w.svc.run({ scheduled: false });
  assert.equal(habitChange(w), undefined, 'no habit from conversations that started in the window');
  assert.equal(log.filter((x) => x.name === 'Steering').length, 0, 'decide was never asked to label them');
});

/* ── 3. routing lessons and friction ──────────────────────────────────────────────────────────────────────────── */
const LESSON_PROMPT = 'who won the match last night';
const reasked = { reaskedWithin30s: true };
const turn = (n, at, intent, { answeredBy = 'apple', outcome = {}, route = {}, prompt = `${intent} question ${n}`, ...extra } = {}) =>
  ({ turnId: `t-${intent}-${n}`, at, mode: 'qwen-apple', answeredBy, route: { intent, tier: 'apple-model', ...route }, outcome, text: { prompt, response: 'ok' }, ...extra });
const day = (at, extra = {}) => [
  ...Array.from({ length: 6 }, (_, i) => turn(`a${i}`, at + i, 'writing', { ...(i < 2 ? { outcome: reasked } : {}), ...extra })),
  ...Array.from({ length: 4 }, (_, i) => turn(`d${i}`, at + 10 + i, 'writing', { answeredBy: 'qwen', ...extra })),
  turn('f', at + 20, 'chat', { prompt: LESSON_PROMPT, outcome: reasked, route: { needsFreshInformation: true, webLookup: { sources: [] } }, ...extra }),
];
const lessonOf = { id: 'x', text: LESSON_PROMPT, fields: { needs_fresh_information: true } };
const rewordings = (t) => [`so, ${t}`, `${t}, quickly`, `tell me: ${t}`];
const frictionDecide = async (prompt, instructions, schema) => schema?.name === 'Variations'
  ? { values: Object.fromEntries(rewordings(prompt.replace(/^The message: /, '')).map((v, i) => [`v${i + 1}`, v])) }
  : { values: { intent: 'chat', needs_fresh_information: prompt.includes(LESSON_PROMPT) && instructions.includes(lessonLine(lessonOf)) } };
const learnWorld = () => { const w = world({ startAt: Date.UTC(2026, 10, 25, 14), decideFn: frictionDecide }); return w; };

test('a pass whose only friction turns are replay-marked plans no learn or draft step and makes no routing change; the same turns unmarked do', async () => {
  const marked = learnWorld();
  marked.turns.push(...day(marked.now() - 2 * HOUR, { replay: true }));
  await marked.svc.run({ scheduled: false });
  const plan = journalOf(marked).find((r) => r.type === 'plan');
  assert.equal(plan.summary.looked.turns, 0, 'sleep looked at none of the replay turns');
  assert.equal(plan.summary.candidates, 0); assert.equal(plan.summary.drafts, 0);
  assert.deepEqual(plan.steps.filter((s) => /^(learn|draft)-/.test(s.id)), [], 'no learn or draft steps');
  assert.equal(marked.svc.status().lastMined.candidates, 0);
  assert.equal(marked.state.pins.length, 0, 'no pin');
  assert.deepEqual(marked.svc.changeList().filter((c) => c.kind === 'decision-lesson' || c.kind === 'routing-pin'), [], 'no decision-lesson, no pin');
  assert.equal(marked.svc.routerExtras().lessons.text, '');

  const real = learnWorld();
  real.turns.push(...day(real.now() - 2 * HOUR));
  await real.svc.run({ scheduled: false });
  const realPlan = journalOf(real).find((r) => r.type === 'plan');
  assert.equal(realPlan.summary.looked.turns, 11, 'the same turns, unmarked, are all looked at');
  assert.equal(realPlan.summary.candidates, 2);
  assert.ok(realPlan.steps.some((s) => /^learn-/.test(s.id)), 'learn steps are planned');
  assert.ok(real.svc.changeList().some((c) => c.kind === 'decision-lesson'), 'a decision-lesson is made');
  assert.ok(real.svc.routerExtras().lessons.text.includes(lessonLine(lessonOf)));
});

/* ── 4. keptView ──────────────────────────────────────────────────────────────────────────────────────────────── */
const KEPT_TEXT = { about: 'Ty keeps tidy shelves of vintage synth manuals in the study.', realAbout: 'Ty waters the fern on the balcony every Sunday morning.' };
/** A world with one replay conversation (turn ids rp-1, rp-2) and one real one (real-1, real-2), their changes and memories. */
function keptWorld() {
  const w = world();
  w.turns.push(rec('rp-1', 'replay-c', START - DAY, { replay: true }), rec('rp-2', 'replay-c', START - DAY + 1000), rec('real-1', 'real-c', START - HOUR), rec('real-2', 'real-c', START - HOUR + 1000));
  const habit = (id, text) => ({ id, key: `habit|formatting|shorter|*|apple|${id}`, category: 'formatting', direction: 'shorter', intent: null, seat: 'apple', text, at: START - 100, proven: false });
  writeFileSync(join(w.dir, 'habits.json'), JSON.stringify({ rev: 2, habits: [habit('hab-replay', 'Give only the first thing, short.'), habit('hab-real', 'Lead with the answer, then the reasons.')] }));
  const mk = (kind, o) => w.svc.record({ kind, passId: 'p', reason: 'a made-up reason', ...o });
  const cReplay = mk('working-habit', { habit: habit('hab-replay', 'Give only the first thing, short.'), candidateKey: 'k-replay', evidence: { turnIds: ['rp-1', 'rp-2'], conversations: 2 } });
  const cReal = mk('working-habit', { habit: habit('hab-real', 'Lead with the answer, then the reasons.'), candidateKey: 'k-real', evidence: { turnIds: ['real-1', 'real-2'], conversations: 2 } });
  const cUndone = mk('working-habit', { habit: habit('hab-undone', 'Another made-up habit sentence here.'), candidateKey: 'k-undone', evidence: { turnIds: ['rp-1'], conversations: 2 } });
  assert.deepEqual(w.svc.undo(cUndone.id, { by: 'owner' }), { ok: true });
  const mReplay = w.store.put({ text: KEPT_TEXT.about, kind: 'note', source: 'tai-learned', sourceRefs: ['turn:rp-1'] }, { by: 'tai', turnRef: 'rp-1' }).memory;
  const mOwner = w.store.put({ text: 'Ty keeps a red kettle on the left shelf.', kind: 'note', source: 'owner', sourceRefs: ['turn:rp-1'] }, { by: 'owner' }).memory;
  const mReal = w.store.put({ text: KEPT_TEXT.realAbout, kind: 'note', source: 'tai-learned', sourceRefs: ['turn:real-1'] }, { by: 'tai', turnRef: 'real-1' }).memory;
  return { w, cReplay, cReal, cUndone, mReplay, mOwner, mReal };
}
const noteOf = (w, about) => ({ schema: 'locai-tai-handover/1', writtenAt: START, by: 'private-cloud', sections: { about, inProgress: [], lately: [] } });

test('keptView: a standing habit learned only from replay turns comes first and is marked testRun; a real one is not; an undone one is not listed', () => {
  const { w, cReplay, cReal, cUndone } = keptWorld();
  const v = w.svc.keptView();
  assert.deepEqual(v.changes.map((c) => c.id), [cReplay.id, cReal.id], 'the marked first, then the real; the undone is gone');
  assert.deepEqual(v.changes.map((c) => c.testRun), [true, false]);
  assert.ok(!v.changes.some((c) => c.id === cUndone.id));
  assert.equal(v.counts.standing, 2);
});

test('keptView: a tai-learned memory from a replay turn is listed, an owner memory and a real-turn memory are not', () => {
  const { w, mReplay, mOwner, mReal } = keptWorld();
  const v = w.svc.keptView();
  assert.deepEqual(v.memories.map((m) => m.id), [mReplay.id]);
  assert.ok(!v.memories.some((m) => m.id === mOwner.id), 'Ty\'s own memory is never listed, even naming a replay turn');
  assert.ok(!v.memories.some((m) => m.id === mReal.id));
  assert.equal(v.counts.testRun, 2, 'one habit and one memory');
});

test('keptView: a note About line grounded only in a marked memory is listed; a pinned, an edited or a real-grounded line never is', () => {
  const { w } = keptWorld();
  w.store.handoverPut(noteOf(w, [
    { text: KEPT_TEXT.about },
    { text: 'Ty keeps tidy shelves of vintage synth manuals in the study area.', pinned: true },
    { text: 'Ty keeps tidy shelves of vintage synth manuals in the study room.', edited: true },
    { text: KEPT_TEXT.realAbout },
    { text: 'Ty likes quiet mornings.' },
  ]));
  const v = w.svc.keptView();
  assert.deepEqual(v.noteLines, [{ text: KEPT_TEXT.about }]);
  assert.equal(v.counts.testRun, 3, 'one habit, one memory, one note line');
});

/* ── 5. undoTestRuns ──────────────────────────────────────────────────────────────────────────────────────────── */
test('undoTestRuns undoes only the marked changes, removes the marked memories, drops the marked note lines, and a second press changes nothing', () => {
  const { w, cReplay, cReal, mReplay, mOwner, mReal } = keptWorld();
  w.store.handoverPut(noteOf(w, [{ text: KEPT_TEXT.about }, { text: 'Ty likes quiet mornings.', pinned: true }, { text: KEPT_TEXT.realAbout }]));
  const first = w.svc.undoTestRuns();
  assert.deepEqual(first, { ok: true, changes: 1, memories: 1, noteLines: 1, failed: [] });
  const list = w.svc.changeList({ limit: 500 });
  const replayNow = list.find((c) => c.id === cReplay.id), realNow = list.find((c) => c.id === cReal.id);
  assert.ok(replayNow.undoneAt && replayNow.undoneBy === 'owner', 'the marked change has an undo row by owner');
  assert.equal(realNow.undoneAt, undefined, 'the real change stands');
  assert.deepEqual(w.svc.habits().habits.map((h) => h.id), ['hab-real'], 'the marked habit left the layer; the real one is still in it');
  assert.ok(w.store.get(mReplay.id).deletedAt, 'the marked memory is removed');
  assert.ok(!w.store.get(mOwner.id).deletedAt, 'Ty\'s memory stays'); assert.ok(!w.store.get(mReal.id).deletedAt, 'the real memory stays');
  assert.deepEqual(w.store.handoverGet().sections.about.map((l) => l.text), ['Ty likes quiet mornings.', KEPT_TEXT.realAbout], 'only the marked line is dropped');
  const before = JSON.stringify([w.svc.changeList({ limit: 500 }), w.store.list({ limit: 100 }).map((m) => m.id), w.store.handoverGet()]);
  const second = w.svc.undoTestRuns();
  assert.deepEqual(second, { ok: true, changes: 0, memories: 0, noteLines: 0, failed: [] });
  assert.equal(JSON.stringify([w.svc.changeList({ limit: 500 }), w.store.list({ limit: 100 }).map((m) => m.id), w.store.handoverGet()]), before, 'nothing changed');
  assert.deepEqual(w.svc.keptView().counts, { standing: 1, testRun: 0 });
});

test('the sleep service\'s routes: GET /tai/sleep/kept reads the view and POST /tai/sleep/undo-test-runs does the undo', async () => {
  const { w } = keptWorld();
  const call = async (method, path) => { const out = []; const r = Object.assign(new EventEmitter(), { method, headers: { host: '127.0.0.1:5173', 'x-locai-client': 'locai-app' } });
    const done = w.svc.handle(new URL(`http://127.0.0.1${path}`), r, (code, b) => out.push({ code, b })); r.emit('data', Buffer.from('{}')); r.emit('end'); await done; return out.at(-1); };
  const got = await call('GET', '/tai/sleep/kept');
  assert.equal(got.code, 200); assert.equal(got.b.changes[0].testRun, true);
  const undone = await call('POST', '/tai/sleep/undo-test-runs');
  assert.equal(undone.code, 200); assert.equal(undone.b.changes, 1); assert.equal(undone.b.memories, 1);
});

/* ── 6. memory.mjs ────────────────────────────────────────────────────────────────────────────────────────────── */
async function withStore(fn) {
  const t = START; const s = createMemoryStore({ dir: tmp('tr-store-'), now: () => t });
  try { return await fn(s); } finally { s.close(); }
}
test('scriptedSession: a replay-marked conversation is skipped wherever it started; without the mark and outside the windows it is not', async () => {
  await withStore((s) => {
    const before = s.scriptedSkips({ since: 0 });
    assert.equal(s.scriptedWindows().length, 0, 'no window is open or recorded');
    assert.equal(s.scriptedSession({ sessionId: 'plain', startedAt: START - DAY }), false, 'outside any window, no mark');
    assert.deepEqual(s.scriptedSkips({ since: 0 }), before, 'nothing logged for it');
    assert.equal(s.scriptedSession({ sessionId: 'marked', startedAt: START - DAY, replay: true }), true, 'the mark alone skips it');
    assert.deepEqual(s.scriptedSkips({ since: 0 }), { ...before, noticer: before.noticer + 1 }, 'the skip is logged under the noticer');
    assert.equal(s.scriptedSession({ sessionId: 'not-true', startedAt: START - DAY, replay: 'yes' }), false, 'only replay === true counts');
  });
});

test('/tai/memory/list marks a memory learned from a replay turn with testRun: true after setTurnSource, and leaves the others alone', async () => {
  await withStore(async (s) => {
    const records = [rec('rp-1', 'replay-c', START - DAY, { replay: true }), rec('real-1', 'real-c', START - HOUR)];
    const marked = s.put({ text: 'Ty keeps a made-up violin under the stairs.', kind: 'note', source: 'tai-learned', sourceRefs: ['turn:rp-1'] }, { by: 'tai', turnRef: 'rp-1' }).memory;
    const other = s.put({ text: 'Ty drinks a made-up mint tea after supper.', kind: 'note', source: 'tai-learned', sourceRefs: ['turn:real-1'] }, { by: 'tai', turnRef: 'real-1' }).memory;
    const owner = s.put({ text: 'Ty wrote this one himself about the garage door.', kind: 'note', source: 'owner', sourceRefs: ['turn:rp-1'] }, { by: 'owner' }).memory;
    const get = async () => { const out = []; await s.handle(new URL('http://127.0.0.1/tai/memory/list'), { method: 'GET', headers: { host: '127.0.0.1:5173', 'x-locai-client': 'locai-app' } }, (code, b) => out.push({ code, b })); return out.at(-1); };
    const unset = await get();
    assert.equal(unset.code, 200); assert.ok(unset.b.memories.every((m) => m.testRun === undefined), 'no turn source yet: nothing is marked');
    s.setTurnSource(() => records);
    const res = await get();
    const byId = Object.fromEntries(res.b.memories.map((m) => [m.id, m]));
    assert.equal(byId[marked.id].testRun, true); assert.equal(byId[other.id].testRun, undefined); assert.equal(byId[owner.id].testRun, undefined);
    s.setTurnSource(() => { throw new Error('records unavailable'); });
    assert.ok((await get()).b.memories.every((m) => m.testRun === undefined), 'a failing source marks nothing and does not break the list');
  });
});

/* ── 5. S2 follow-up: evidence the newest records no longer hold is looked up by id ──────────────────────────────── */
const fullTurn = (id, sessionId, at) => ({ turnId: id, sessionId, mode: 'qwen-apple', at, answeredBy: 'apple', fingerprintId: null, stages: { speechEnd: at, turnEnd: at + 9000 }, route: null, assists: [], apple: null, qwen: null,
  outcome: { reaskedWithin30s: false, ownerCorrection: false, ownerRating: null, cancelledByBargeIn: false, delivery: 'heard', endedBy: null }, resources: null, text: { prompt: 'p', response: 'r' } });

test('turnsWithConversations: the named records and the first record of their conversations; nothing for unknown ids, [] for []', () => {
  const tel = createTelemetryStore({ dir: tmp('tr-tel-'), now: () => START });
  try {
    tel.putTurns([fullTurn('c1-a', 'conv-1', START - 3000), fullTurn('c1-b', 'conv-1', START - 2000), fullTurn('c1-c', 'conv-1', START - 1000), fullTurn('c2-a', 'conv-2', START - 500), fullTurn('c2-b', 'conv-2', START - 400)]);
    const ids = (r) => r.map((x) => x.turnId).sort();
    assert.deepEqual(ids(tel.turnsWithConversations(['c1-c'])), ['c1-a', 'c1-c'], 'the named record and its conversation\'s first');
    assert.deepEqual([...new Set(ids(tel.turnsWithConversations(['c1-b', 'c2-b'])))], ['c1-a', 'c1-b', 'c2-a', 'c2-b'], 'two conversations: each named record and each first');
    assert.equal(tel.turnsWithConversations(['c1-c']).some((x) => x.turnId === 'c1-b'), false, 'a middle record that was not named is not returned');
    assert.deepEqual(tel.turnsWithConversations(['no-such-turn']), [], 'unknown ids');
    assert.deepEqual(tel.turnsWithConversations([]), []); assert.deepEqual(tel.turnsWithConversations(undefined), []);
    assert.deepEqual(tel.turnsWithConversations([null, '', 7, {}]), [], 'empty and non-string ids are ignored');
    assert.deepEqual(ids(tel.turnsWithConversations(['c2-b', null, '', 'nope'])), ['c2-a', 'c2-b'], 'ignored ids do not spoil the rest');
  } finally { tel.close(); }
});

test('keptView: a habit whose evidence is older than the newest records is marked testRun through turnsByIds, and is not marked without it', async () => {
  const build = (turnsByIds) => {
    let t = START - 3 * DAY; const now = () => t, newest = [rec('new-1', 'new-c', START - HOUR)];
    const store = createMemoryStore({ dir: tmp('tr-mem-'), now }), dir = tmp('tr-dir-');
    const svc = createSleepService({ dir, memory: () => store, turns: () => newest, turnsByIds, decide: decider(), now, autoTick: false, pcc: null, conversationLive: () => false, critical: () => false, idleWork: () => true });
    const win = store.openScripted('replay'); t = START - 3 * DAY + 25 * 60_000; store.closeScripted(win.id); t = START;
    const habit = { id: 'hab-old', key: 'habit|formatting|shorter|*|apple|hab-old', category: 'formatting', direction: 'shorter', intent: null, seat: 'apple', text: 'Give only the first thing, short.', at: START - 100, proven: false };
    const c = svc.record({ kind: 'working-habit', passId: 'p', reason: 'a made-up reason', habit, candidateKey: 'k-old', evidence: { turnIds: ['old-2'], conversations: 1 } });
    return { svc, c, store };
  };
  // the conversation began inside the (now closed) window; the evidence turn itself came later, outside it
  const started = START - 3 * DAY + 60_000, older = [rec('old-2', 'old-c', started + 40 * 60_000), rec('old-1', 'old-c', started)];
  const asked = [];
  const withLookup = build((ids) => { asked.push([...ids]); return older; });
  assert.equal(withLookup.svc.keptView().changes.find((x) => x.id === withLookup.c.id).testRun, true, 'its conversation started in a replay window');
  assert.deepEqual(asked, [['old-2']], 'only the evidence the newest records do not hold is asked for, once');
  const without = build(null);
  assert.equal(without.svc.keptView().changes.find((x) => x.id === without.c.id).testRun, false, 'with no lookup the newest records decide nothing about it');
  const failing = build(() => { throw new Error('store closed'); });
  assert.equal(failing.svc.keptView().changes.find((x) => x.id === failing.c.id).testRun, false, 'a failing lookup marks nothing and does not break the view');
});
