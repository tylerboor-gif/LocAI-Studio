// v6.8.8.9 session 8, Gate T (the teacher for the brain on this Mac), the launcher's side: the example row's shape, the favorites' trim and
// removal, the counted differences, and whole passes through createSleepService with a stand-in `local` model and a stand-in private
// cloud that counts its calls. Made-up data, temp folders, a fixed clock, no model, no network. $0.
import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Readable } from 'node:stream';
import { createMemoryStore } from './memory.mjs';
import { createSleepService } from './sleep.mjs';
import { HABIT_CATEGORIES, HABIT_DIRECTIONS } from './sleepHabits.mjs';
import { teacherRow, teacherPairs, referenceLabel, countedDifference, sentenceCount, handsBack, examplesKept, examplesCount, exampleKey, EXAMPLE_SCHEMA, EXAMPLE_BY,
  TEACHER_STUDENTS, TEACHER_ROWS_KEPT, LOCAL_TEACHER_PER_NIGHT, EXAMPLES_MAX_BYTES, DIFF_CATEGORIES, DIFF_SCHEMA, REF_JUDGE_SCHEMA } from './sleepTeacher.mjs';

const HOUR = 3_600_000, DAY = 24 * HOUR;
const NOW = new Date(2031, 0, 6, 14).getTime();   // a fixed quiet-time afternoon
const SYS = 'system';
const tmp = (p) => mkdtempSync(join(tmpdir(), p));
const req = (asked = 'write me a note', tools) => ({ messages: [{ role: SYS, content: 'Persona line.' }, { role: 'user', content: `Context: made up.\n\n${asked}` }], ...(tools ? { tools } : {}) });
const body = (over = {}) => ({ askedTurnId: 'u1', sessionId: 's1', at: NOW - DAY, intent: 'writing', model: 'gpt-made-up-1', reference: { text: 'Short.', tool: null }, request: req(), ...over });

/* ── 7: the example row's shape ──────────────────────────────────────────────────────────────────────────────── */
test('T7: an example row is schema locai-tai-example/1 with student, by, favorite, request {messages, tools}, reference {text, tool} and the conversation', () => {
  assert.equal(EXAMPLE_SCHEMA, 'locai-tai-example/1'); assert.deepEqual([...TEACHER_STUDENTS], ['pcc', 'local']);
  assert.deepEqual([...EXAMPLE_BY], ['paid', 'pcc', 'realtime', 'favorite', 'lesson']);
  const row = teacherRow(body({ student: 'local', by: 'realtime', favorite: true, request: req('x', [{ name: 'search' }]), reference: { text: 'Hi.', tool: 'search' } }), NOW);
  assert.equal(row.schema, EXAMPLE_SCHEMA); assert.equal(row.student, 'local'); assert.equal(row.by, 'realtime'); assert.equal(row.favorite, true);
  assert.deepEqual(row.request, { messages: req('x').messages, tools: [{ name: 'search' }] });
  assert.deepEqual(row.reference, { text: 'Hi.', tool: 'search' }); assert.equal(row.sessionId, 's1'); assert.equal(row.askedTurnId, 'u1');
  const plain = teacherRow(body(), NOW);
  assert.equal(plain.student, 'pcc', 'the default student is the private cloud'); assert.equal(plain.by, 'paid'); assert.equal(plain.favorite, false);
  assert.equal(teacherRow(body({ student: 'x', by: 'x' }), NOW).student, 'pcc'); assert.equal(teacherRow(body({ by: 'nonsense' }), NOW).by, 'paid');
  assert.equal(teacherRow(body({ askedFor: true }), NOW).by, 'lesson', 'a lesson with no `by` is a lesson\'s');
  assert.equal(teacherRow(body({ restricted: true }), NOW), null, 'a restricted source is refused');
  assert.ok(teacherRow(body({ restricted: false }), NOW));
});

/* ── 5: the counted differences ──────────────────────────────────────────────────────────────────────────────── */
test('T4: sentenceCount and handsBack are counted, not read from a word list', () => {
  assert.equal(sentenceCount(''), 0); assert.equal(sentenceCount('One.'), 1); assert.equal(sentenceCount('One. Two! Three?'), 3); assert.equal(sentenceCount('  One.   Two.  '), 2);
  assert.equal(sentenceCount('... --'), 0, 'no letters, no sentence');
  assert.equal(handsBack('Shall I go on?'), true); assert.equal(handsBack('Shall I go on? '), true); assert.equal(handsBack('He said "really?"'), true); assert.equal(handsBack('Done.'), false);
  assert.equal(handsBack('Why? Because.'), false, 'only the last sentence counts');
});
test('T4: countedDifference: hand-back when only one ends on a question, else verbosity when the sentences differ by 2 and by half, else null', () => {
  assert.deepEqual(countedDifference('Here you go.', 'Here you go. Want more?'), { category: 'hand-back', direction: 'ask-back' });
  assert.deepEqual(countedDifference('Here you go. Want more?', 'Here you go.'), { category: 'hand-back', direction: 'no-ask-back' });
  assert.equal(countedDifference('One. Two?', 'Three. Four?'), null, 'both hand back, same length');
  assert.deepEqual(countedDifference('A. B. C. D. E.', 'A.'), { category: 'verbosity', direction: 'shorter', counted: true }, 'the reference is shorter');
  assert.deepEqual(countedDifference('A.', 'A. B. C. D.'), { category: 'verbosity', direction: 'longer', counted: true });
  assert.equal(countedDifference('A. B.', 'A.'), null, 'one apart is not enough');
  assert.equal(countedDifference('A. B. C. D. E. F.', 'A. B. C. D.'), null, 'two apart but less than half of six... is two of six');
  assert.equal(countedDifference('', 'A.'), null); assert.equal(countedDifference('A.', '  '), null); assert.equal(countedDifference(null, null), null);
  assert.ok(HABIT_CATEGORIES.includes('hand-back')); assert.ok(HABIT_DIRECTIONS.includes('ask-back') && HABIT_DIRECTIONS.includes('no-ask-back'));
  assert.ok(!DIFF_CATEGORIES.includes('hand-back') && !DIFF_CATEGORIES.includes('tool-order'), 'Apple is never asked to judge a counted category');
});
test('T4: referenceLabel with counted keys by category, direction and intent, and the local student\'s key ends |local', () => {
  const p = { intent: 'writing' }, loc = { intent: 'writing', student: 'local' };
  const hb = referenceLabel(p, { counted: { category: 'hand-back', direction: 'ask-back' } });
  assert.equal(hb.key, 'habit|hand-back|ask-back|*|deep|reference'); assert.equal(hb.intent, null); assert.equal(hb.counted, true); assert.equal(hb.source, 'reference');
  const vb = referenceLabel(p, { counted: { category: 'verbosity', direction: 'shorter', counted: true } });
  assert.equal(vb.key, 'habit|verbosity|shorter|writing|deep|reference'); assert.equal(vb.intent, 'writing');
  assert.equal(referenceLabel({}, { counted: { category: 'verbosity', direction: 'shorter' } }).intent, 'unknown');
  assert.equal(referenceLabel(loc, { counted: { category: 'hand-back', direction: 'no-ask-back' } }).key, 'habit|hand-back|no-ask-back|*|deep|reference|local');
  assert.equal(referenceLabel(loc, { toolDir: 'tools-first' }).key, 'habit|tool-order|tools-first|*|deep|reference|local');
  assert.equal(referenceLabel(loc, { values: { differs: 'style', category: 'formatting', direction: 'plainer' } }).key, 'habit|formatting|plainer|*|deep|reference|local');
  assert.ok(!referenceLabel(p, { toolDir: 'tools-first' }).key.endsWith('|local'), 'the private cloud\'s keys are as before');
  assert.equal(referenceLabel(p, { counted: { category: 'hand-back', direction: 'sideways' } }), null, 'a direction not in the list is nothing');
  assert.equal(referenceLabel(p, { toolDir: 'differs', counted: { category: 'hand-back', direction: 'ask-back' } }), null, 'two different tools stay content');
});

/* ── 6: a star keeps a row through the trim ───────────────────────────────────────────────────────────────────── */
test('T5: examplesKept keeps every favorite beyond the row cap and the byte cap, and the newest others up to them', () => {
  const rows = [];   // newest first
  for (let i = 0; i < TEACHER_ROWS_KEPT + 10; i++) rows.push(teacherRow(body({ askedTurnId: `u${i}`, at: NOW - i * 1000, ...(i === TEACHER_ROWS_KEPT + 5 ? { favorite: true, by: 'favorite' } : {}) }), NOW));
  const keep = examplesKept(rows);
  assert.equal(keep.size, TEACHER_ROWS_KEPT + 1, 'the cap plus the one favorite');
  assert.ok(keep.has(exampleKey(rows[TEACHER_ROWS_KEPT + 5])), 'the old favorite stays');
  assert.ok(keep.has(exampleKey(rows[0]))); assert.ok(!keep.has(exampleKey(rows[TEACHER_ROWS_KEPT + 4])), 'an old plain row goes');
  const size = JSON.stringify(rows[0]).length;
  const byBytes = examplesKept(rows, { maxBytes: size * 3.5 });
  assert.equal([...byBytes].filter((k) => !k.endsWith(`u${TEACHER_ROWS_KEPT + 5}`)).length, 3, 'bytes bound the plain rows');
  assert.ok(byBytes.has(exampleKey(rows[TEACHER_ROWS_KEPT + 5])), 'a favorite is not counted against the bytes');
  assert.ok(EXAMPLES_MAX_BYTES > 0);
  assert.notEqual(exampleKey({ askedTurnId: 'u1', student: 'local' }), exampleKey({ askedTurnId: 'u1' }), 'one example per turn and student');
  assert.deepEqual(examplesCount([{ student: 'local', by: 'realtime' }, { student: 'local', favorite: true, by: 'favorite' }, { student: 'pcc', by: 'pcc' }], 'local'),
    { total: 2, paid: 0, pcc: 0, realtime: 1, favorite: 1, lesson: 0 });
});
test('T5: teacherPairs takes a realtime, private-cloud or favorite row as its own evidence (no paid turn needed), favorites first', () => {
  const rows = [teacherRow(body({ askedTurnId: 'a', at: NOW - HOUR, by: 'realtime' }), NOW), teacherRow(body({ askedTurnId: 'b', at: NOW - 2 * HOUR, by: 'favorite', favorite: true }), NOW),
    teacherRow(body({ askedTurnId: 'c', at: NOW - HOUR, by: 'paid' }), NOW)];
  const pairs = teacherPairs([], rows, { now: NOW });
  assert.deepEqual(pairs.map((p) => p.askedTurnId), ['b', 'a'], 'a paid row with no paid turn is out; the favorite is first though older');
  assert.equal(pairs[1].by, 'realtime'); assert.equal(pairs[0].favorite, true); assert.equal(pairs[0].student, 'pcc');
});

/* ── the service ───────────────────────────────────────────────────────────────────────────────────────────── */
const LONG = 'Here is a long answer with several sentences, an offer to do more, and a closing line that goes on and on.';
const SHORT = 'Short.';
const HABIT_TEXT = 'Keep answers short, two sentences at most, no offers.';
function fakeReq(b) {
  const r = Readable.from([Buffer.from(JSON.stringify(b))]);
  r.method = 'POST'; r.headers = { host: '127.0.0.1:5173', 'x-locai-client': 'locai-app', 'content-type': 'application/json', 'content-length': String(Buffer.byteLength(JSON.stringify(b))) };
  r.socket = { remoteAddress: '127.0.0.1' };
  return r;
}
/** a service with a stand-in private cloud (counts chat calls) and a stand-in local model (counts asks, load and unload). */
function world({ n = 4, loaded = true, wireLocal = true, live = false } = {}) {
  let t = NOW; const now = () => t;
  const store = createMemoryStore({ dir: tmp('tl-mem-'), now });
  const state = { chat: 0, asks: [], loads: 0, unloads: 0, loaded, live, systems: [] };
  const turnsList = [];
  for (let i = 1; i <= n; i++) turnsList.push({ turnId: `p${i}`, sessionId: `s${i}`, askedTurnId: `u${i}`, at: NOW - HOUR - i * 600_000, mode: 'qwen-apple', answeredBy: 'deep',
    route: { intent: 'writing', tier: 'deep-model', deepBrain: 'paid', paidModel: 'gpt-made-up-1' }, outcome: {}, text: { prompt: `write note ${i}`, response: SHORT } });
  const pcc = { ready: () => true, plan: async () => ({ allowed: true }), chat: async () => { state.chat++; return { text: 'private cloud', receipt: { ok: true, totalMs: 5 } }; } };
  const local = { key: () => 'qwen3.5-4b', label: () => 'Qwen 3.5 4B (made up)', loaded: () => state.loaded,
    load: async () => { state.loads++; state.loaded = true; }, unload: async () => { state.unloads++; state.loaded = false; },
    ask: async ({ messages }) => { const sys = messages.find((m) => m.role === SYS)?.content ?? ''; state.asks.push(sys); return { text: sys.includes(HABIT_TEXT) ? SHORT : LONG, tool: null }; } };
  const decide = async (prompt, instructions, schema) => {
    if (schema?.name === DIFF_SCHEMA.name) return { values: { differs: 'style', category: 'verbosity', direction: 'shorter' } };
    if (schema?.name === 'HabitAbout') return { values: { about: 'verbosity' } };
    if (schema?.name === 'Habit') return { values: { habit: HABIT_TEXT } };
    if (schema?.name === REF_JUDGE_SCHEMA.name) return { values: { nearer: new RegExp(`Answer A: ${SHORT}`).test(prompt) ? 'a' : 'b' } };
    if (schema?.name === 'Steering') return { values: { steers: false, category: 'none', direction: 'other' } };
    return { values: { intent: 'writing', needs_fresh_information: false } };
  };
  const svc = createSleepService({ dir: tmp('tl-dir-'), memory: () => store, turns: () => turnsList, decide, now, autoTick: false, pcc, ...(wireLocal ? { local } : {}),
    conversationLive: () => state.live, critical: () => false, idleWork: () => true,
    routingSet: () => ({ samples: [{ id: 'r1', input: 'hello', intent: 'chat' }], router: { instructions: 'ROUTER-BASE', schema: {} } }), rules: () => ({ rules: [] }), setPin: () => {} });
  const post = async (b, route = 'teacher') => { let out = null; await svc.handle(new URL(`http://127.0.0.1/tai/sleep/${route}`), fakeReq(b), (code, o) => { out = { ...o, code }; }); return out; };
  const row = (i, over = {}) => ({ askedTurnId: `u${i}`, sessionId: `s${i}`, at: NOW - HOUR - i * 600_000, intent: 'writing', model: 'gpt-made-up-1', student: 'local', by: 'paid', reference: { text: SHORT, tool: null }, request: req(`write note ${i}`), ...over });
  return { svc, state, post, row, advance: (ms) => { t += ms; }, journal: () => svc.diagnosticsRows().journal };
}
const steps = (svc) => svc.diagnosticsRows().journal.filter((r) => r.type === 'local-ask');

test('T1: 20 local rows: the night asks the local model at most 12 times, makes no private-cloud call, and a model already loaded is left loaded', async () => {
  const w = world({ n: 20, loaded: true });
  for (let i = 1; i <= 20; i++) assert.equal((await w.post(w.row(i))).code, 200);
  const r = await w.svc.run({ scheduled: false });
  assert.equal(r.finished, true);
  assert.ok(w.state.asks.length > 0, 'the local model was asked');
  assert.ok(w.state.asks.length <= LOCAL_TEACHER_PER_NIGHT, `${w.state.asks.length} local asks`);
  assert.equal(LOCAL_TEACHER_PER_NIGHT, 12);
  assert.equal(steps(w.svc).length, w.state.asks.length, 'every ask is journaled local-ask');
  assert.equal(w.state.chat, 0, 'not one private-cloud chat call from the teacher-local step');
  assert.equal(w.journal().filter((x) => x.type === 'pcc').length, 0);
  assert.equal(w.state.loads, 0); assert.equal(w.state.unloads, 0); assert.equal(w.state.loaded, true, 'already loaded: left loaded');
  // the same night, the budget is spent
  const before = w.state.asks.length;
  await w.svc.run({ scheduled: false });
  assert.ok(w.state.asks.length <= LOCAL_TEACHER_PER_NIGHT && w.state.asks.length >= before);
  assert.equal(w.state.chat, 0);
  assert.ok(w.journal().filter((x) => x.type === 'teacher-sum' && x.student === 'local').length >= 1, 'a teacher-sum for the local student');
  const sum = w.journal().filter((x) => x.type === 'teacher-sum' && x.student === 'local')[0];
  assert.equal(sum.qualified, 20);
});
test('T1: a model not loaded is loaded for the pass and unloaded after; a load that fails asks nothing', async () => {
  const w = world({ n: 4, loaded: false });
  for (let i = 1; i <= 4; i++) await w.post(w.row(i));
  await w.svc.run({ scheduled: false });
  assert.equal(w.state.loads, 1); assert.equal(w.state.unloads, 1); assert.equal(w.state.loaded, false, 'put back as it was found');
  assert.ok(w.state.asks.length > 0); assert.equal(w.state.chat, 0);
  // a model that cannot load: wire a second service whose load throws
  let asked = 0;
  const store = createMemoryStore({ dir: tmp('tl-mem2-'), now: () => NOW });
  const svc = createSleepService({ dir: tmp('tl-dir2-'), memory: () => store, now: () => NOW, autoTick: false, decide: async () => ({ values: {} }),
    turns: () => [{ turnId: 'p1', sessionId: 's1', askedTurnId: 'u1', at: NOW - 2 * HOUR, mode: 'qwen-apple', route: { intent: 'writing', deepBrain: 'paid', paidModel: 'm' }, outcome: {}, text: { prompt: 'q', response: SHORT } }],
    local: { key: () => 'k', label: () => 'l', loaded: () => false, load: async () => { throw new Error('no worker'); }, unload: async () => {}, ask: async () => { asked++; return { text: 'x', tool: null }; } },
    conversationLive: () => false, critical: () => false, idleWork: () => true, rules: () => ({ rules: [] }), setPin: () => {},
    routingSet: () => ({ samples: [{ id: 'r1', input: 'hello', intent: 'chat' }], router: { instructions: 'B', schema: {} } }) });
  let out = null; await svc.handle(new URL('http://127.0.0.1/tai/sleep/teacher'), fakeReq(body({ student: 'local', askedTurnId: 'u1', sessionId: 's1' })), (c, o) => { out = c; });
  assert.equal(out, 200);
  await svc.run({ scheduled: false });
  assert.equal(asked, 0, 'a model that would not load is never asked');
});
test('T1: with a conversation live, the local model is not asked', async () => {
  const w = world({ n: 4, loaded: true, live: true });
  for (let i = 1; i <= 4; i++) await w.post(w.row(i));
  await w.svc.run({ scheduled: false });
  assert.equal(w.state.asks.length, 0); assert.equal(w.state.chat, 0);
});
test('T1: no local wired: no teacher-local step and no local ask; a local row is not the private cloud\'s evidence', async () => {
  const w = world({ n: 4, wireLocal: false });
  for (let i = 1; i <= 4; i++) await w.post(w.row(i));
  await w.svc.run({ scheduled: false });
  assert.equal(w.state.asks.length, 0); assert.equal(w.state.chat, 0, 'the private cloud\'s own teacher step never takes the local student\'s rows');
});

test('T2: a habit proven on the local student reaches only habits.local; the private cloud\'s and the paid brain\'s slices never carry it', async () => {
  const w = world({ n: 4, loaded: true });
  for (let i = 1; i <= 4; i++) await w.post(w.row(i));
  await w.svc.run({ scheduled: false });
  const habits = w.svc.habits().habits;
  assert.equal(habits.length, 1, JSON.stringify(w.journal().filter((x) => x.type === 'dream')));
  assert.equal(habits[0].student, 'local'); assert.equal(habits[0].source, 'reference'); assert.ok(habits[0].key.endsWith('|local'));
  const h = w.svc.routerExtras().habits;
  assert.ok(h.local.includes(HABIT_TEXT), 'the local seat carries it');
  assert.ok(!h.pcc.includes(HABIT_TEXT), 'the private cloud does not'); assert.ok(!h.deep.includes(HABIT_TEXT), 'the paid brain does not');
  assert.equal(w.state.chat, 0, 'drafted by Apple on this Mac, proven by the local model: no private-cloud call');
  assert.ok(w.state.asks.length <= LOCAL_TEACHER_PER_NIGHT);
  // status names the student's line
  const st = (await w.svc.status()).students ?? w.svc.status().students;
  const loc = st.find((s) => s.student === 'local');
  assert.equal(loc.key, 'qwen3.5-4b'); assert.equal(loc.habitsProven, 1); assert.equal(loc.examples.total, 4); assert.equal(loc.examples.paid, 4);
  assert.equal(st.find((s) => s.student === 'pcc').habitsProven, 0);
});

test('T5: teacher-forget removes one example (only the named student\'s), teacher-forget-conversation removes a conversation\'s, a favorite survives the trim', async () => {
  const w = world({ n: 0 });
  assert.equal((await w.post(w.row(1))).code, 200);
  assert.equal((await w.post(w.row(1, { student: 'pcc' }))).code, 200);
  assert.equal((await w.post(w.row(2, { by: 'favorite', favorite: true, sessionId: 'sx' }))).code, 200);
  assert.equal((await w.post(w.row(3, { sessionId: 'sx' }))).code, 200);
  const count = () => w.svc.diagnosticsRows().teacherRows?.length;
  const dry = async () => (await w.svc.dryRun()).privateCloud.teacher.rows;
  assert.equal(await dry(), 4, 'one per turn and student: u1 twice (pcc and local)');
  const f1 = await w.post({ askedTurnId: 'u1', student: 'local' }, 'teacher-forget');
  assert.deepEqual([f1.ok, f1.removed], [true, 1]); assert.equal(await dry(), 3, 'the private cloud\'s u1 stays');
  const f2 = await w.post({ askedTurnId: 'u1' }, 'teacher-forget'); assert.equal(f2.removed, 1, 'no student named: whichever is left');
  assert.equal((await w.post({ askedTurnId: 'nope' }, 'teacher-forget')).removed, 0);
  assert.equal((await w.post({ askedTurnId: '' }, 'teacher-forget')).removed, 0);
  const f3 = await w.post({ sessionId: 'sx' }, 'teacher-forget-conversation');
  assert.deepEqual([f3.ok, f3.removed], [true, 2]); assert.equal(await dry(), 0);
  assert.equal((await w.post({ sessionId: '' }, 'teacher-forget-conversation')).removed, 0);
  void count;
});
test('T5: past the row cap the oldest plain rows go and a starred one stays through the trim, until it is forgotten', async () => {
  const w = world({ n: 0 });
  await w.post(w.row(0, { by: 'favorite', favorite: true, at: NOW - 10 * DAY / 2, askedTurnId: 'fav' }));
  for (let i = 1; i <= TEACHER_ROWS_KEPT + 5; i++) await w.post(w.row(i));
  const rows = async () => (await w.svc.dryRun()).privateCloud.teacher.rows;
  assert.equal(await rows(), TEACHER_ROWS_KEPT + 1, 'the cap plus the favorite');
  assert.equal((await w.post({ askedTurnId: 'fav', student: 'local' }, 'teacher-forget')).removed, 1);
  assert.equal(await rows(), TEACHER_ROWS_KEPT);
});
test('T7: a restricted body is refused by the route', async () => {
  const w = world({ n: 0 });
  assert.equal((await w.post(w.row(1, { restricted: true }))).code, 400);
  assert.equal((await w.post(w.row(1))).code, 200);
});

test('T6: teacher-cases for brain=qwen lists the local seat\'s turns and not the private cloud\'s (and the default stays the private cloud\'s)', async () => {
  const w = world({ n: 0 });
  // a re-asked pair in a conversation, each answered by a different seat
  const mk = (id, brain, at, prompt) => ({ turnId: `p-${id}`, sessionId: `c-${id}`, askedTurnId: `u-${id}`, at, mode: 'qwen-apple', answeredBy: 'qwen', route: { intent: 'writing', deepBrain: brain }, outcome: { reaskedWithin30s: true }, text: { prompt, response: 'An answer.' } });
  const turns = [];
  for (const [id, brain] of [['q', 'qwen'], ['c', 'pcc']]) { turns.push(mk(id, brain, NOW - 3 * HOUR, `first ${id}`)); turns.push({ ...mk(`${id}2`, brain, NOW - 2 * HOUR, `first ${id}`), sessionId: `c-${id}`, askedTurnId: `u-${id}2` }); }
  const store = createMemoryStore({ dir: tmp('tc-mem-'), now: () => NOW });
  const svc = createSleepService({ dir: tmp('tc-dir-'), memory: () => store, turns: () => turns, now: () => NOW, autoTick: false, decide: async () => ({ values: {} }),
    conversationLive: () => false, critical: () => false, idleWork: () => true, rules: () => ({ rules: [] }), setPin: () => {}, routingSet: () => ({ samples: [{ id: 'r1', input: 'hello', intent: 'chat' }], router: { instructions: 'B', schema: {} } }) });
  const get = async (q) => { let out = null; await svc.handle(new URL(`http://127.0.0.1/tai/sleep/teacher-cases${q}`), Object.assign(Readable.from([]), { method: 'GET', headers: { host: '127.0.0.1:5173', 'x-locai-client': 'locai-app' }, socket: { remoteAddress: '127.0.0.1' } }), (c, o) => { out = o; }); return out; };
  const ids = (o) => (o.cases ?? []).map((c) => c.askedTurnId);
  const q = await get('?brain=qwen'), p = await get(''), p2 = await get('?brain=other');
  for (const id of ids(q)) assert.ok(id.startsWith('u-q'), `qwen list has ${id}`);
  for (const id of ids(p)) assert.ok(id.startsWith('u-c'), `default list has ${id}`);
  for (const id of ids(p2)) assert.ok(id.startsWith('u-c'), `unknown brain falls back to the private cloud: ${id}`);
  assert.ok(ids(q).length + ids(p).length > 0, `some case was listed: ${JSON.stringify([q, p])}`);
});
