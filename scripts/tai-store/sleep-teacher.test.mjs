// v6.8.8.8 session 8, Gate M (the teacher): the pure helpers (sleepTeacher.mjs) and a whole pass through createSleepService
// with a stub private cloud. Made-up data, temp folders, fixed dates, no model, no network. $0.
import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createMemoryStore } from './memory.mjs';
import { createSleepService } from './sleep.mjs';
import { HABIT_FENCE, HABIT_MIN_CONVERSATIONS } from './sleepHabits.mjs';
import { PCC_NIGHT_MS } from './sleepDream.mjs';
import { teacherRow, paidTurnQualifies, teacherPairs, lastUserText, toolDirection, DIFF_SCHEMA, REF_JUDGE_SCHEMA, referenceLabel, withHabit, referenceDreamTest,
  teacherBudget, TEACHER_FREE_PER_NIGHT, TEACHER_CANDIDATE_CALLS, TEACHER_CALLS_PER_NIGHT, TEACHER_ROW_MAX_BYTES } from './sleepTeacher.mjs';

const DAY = 86_400_000, HOUR = 3_600_000;
const NOW = new Date(2031, 0, 6, 14).getTime();   // a fixed quiet-time afternoon (outside the overnight window)
const BASE = 'ROUTER-BASE';
const SYS = 'system';   // (a variable, so the instruction registry's source scan does not take this test for model-facing product text)
const tmp = (p) => mkdtempSync(join(tmpdir(), p));

/* ── M1: the paid turn that qualifies ─────────────────────────────────────────────────────────────────────────── */
const paid = (over = {}) => ({ turnId: 'p1', sessionId: 's1', askedTurnId: 'u1', at: NOW - DAY, route: { intent: 'writing', deepBrain: 'paid', paidModel: 'gpt-made-up-1', ...(over.route ?? {}) },
  text: { prompt: 'write me a note', response: 'Here is a note.' }, ...Object.fromEntries(Object.entries(over).filter(([k]) => k !== 'route')) });

test('M1: a paid turn with a model, text and a day-old time qualifies', () => {
  assert.equal(paidTurnQualifies(paid(), { now: NOW }), true);
  assert.equal(paidTurnQualifies(paid({ at: NOW - 6.9 * DAY }), { now: NOW }), true);
});
test('M1: each of not paid, no model, replay, restricted, withheld, a Mac command, no text and older than 7 days stops it', () => {
  const no = (r) => assert.equal(paidTurnQualifies(r, { now: NOW }), false);
  no(paid({ route: { deepBrain: 'qwen' } }));
  no(paid({ route: { paidModel: '' } }));
  no(paid({ route: { paidModel: undefined } }));
  no(paid({ replay: true }));
  no(paid({ restricted: ['mail'] }));
  no(paid({ route: { paidWithheld: true } }));
  no(paid({ route: { paidSent: { withheld: ['secret'] } } }));
  no(paid({ route: { macCommand: true } }));
  no(paid({ text: { prompt: '   ', response: 'x' } }));
  no(paid({ text: { prompt: 'x', response: '' } }));
  no(paid({ text: undefined }));
  no(paid({ at: NOW - 8 * DAY }));
  no(null);
  assert.equal(paidTurnQualifies(paid({ restricted: [] }), { now: NOW }), true, 'an empty restricted list is no restriction');
});

/* ── rows ─────────────────────────────────────────────────────────────────────────────────────────────────────── */
const req = (asked = 'write me a note', tools) => ({ messages: [{ role: SYS, content: 'Persona line.' }, { role: 'user', content: `Context: made up.\n\n${asked}` }], ...(tools ? { tools } : {}) });
const body = (over = {}) => ({ askedTurnId: 'u1', sessionId: 's1', at: NOW - DAY, intent: 'writing', model: 'gpt-made-up-1', reference: { text: 'Short.', tool: null }, request: req(), ...over });

test('teacherRow keeps a whole row, and refuses one without askedTurnId, messages, or a reference', () => {
  const row = teacherRow(body({ request: req('x', [{ name: 'search' }]) }), NOW);
  assert.equal(row.askedTurnId, 'u1'); assert.equal(row.model, 'gpt-made-up-1'); assert.equal(row.keptAt, NOW); assert.equal(row.askedFor, false);
  assert.deepEqual(row.request.tools, [{ name: 'search' }]);
  assert.equal(teacherRow(body({ askedTurnId: '' }), NOW), null);
  assert.equal(teacherRow(body({ askedTurnId: undefined }), NOW), null);
  assert.equal(teacherRow(body({ request: { messages: [] } }), NOW), null);
  assert.equal(teacherRow(body({ request: null }), NOW), null);
  assert.equal(teacherRow(body({ reference: { text: '  ', tool: '' } }), NOW), null);
  assert.equal(teacherRow(body({ reference: undefined }), NOW), null);
  assert.ok(teacherRow(body({ reference: { text: '', tool: 'search' } }), NOW), 'a first tool alone is a reference');
  assert.equal(teacherRow(null, NOW), null);
});
test('teacherRow refuses a row over the byte cap and keeps a lesson\'s own free answer only when askedFor', () => {
  assert.equal(teacherRow(body({ request: { messages: [{ role: 'user', content: 'x'.repeat(TEACHER_ROW_MAX_BYTES + 10) }] } }), NOW), null);
  const lesson = teacherRow(body({ askedFor: true, free: { text: 'long', tool: 'a' }, costUsd: 0.01 }), NOW);
  assert.equal(lesson.askedFor, true); assert.equal(lesson.free.text, 'long'); assert.equal(lesson.free.tool, 'a'); assert.equal(lesson.costUsd, 0.01);
  assert.equal(teacherRow(body({ free: { text: 'long' } }), NOW).free, undefined, 'not a lesson: no free answer is taken from the page');
});

test('M2 budget: 10 calls a night are 3 free answers plus one habit\'s 7 (a draft and 2 x 3 dream calls)', () => {
  assert.equal(TEACHER_FREE_PER_NIGHT, 3); assert.equal(TEACHER_CANDIDATE_CALLS, 7); assert.equal(TEACHER_CALLS_PER_NIGHT, 10);
  assert.equal(TEACHER_CALLS_PER_NIGHT, TEACHER_FREE_PER_NIGHT + TEACHER_CANDIDATE_CALLS);
  assert.deepEqual(teacherBudget(0), { left: 10, candidateFits: true });
  assert.deepEqual(teacherBudget(3), { left: 7, candidateFits: true });
  assert.deepEqual(teacherBudget(4), { left: 6, candidateFits: false });
  assert.deepEqual(teacherBudget(99), { left: 0, candidateFits: false });
});

test('lastUserText takes his own words after the labelled blocks', () => {
  assert.equal(lastUserText(req('what is on my list')), 'what is on my list');
  assert.equal(lastUserText({ messages: [{ role: 'user', content: 'plain' }, { role: 'assistant', content: 'x' }] }), 'plain');
  assert.equal(lastUserText(null), '');
});

/* ── pairs ────────────────────────────────────────────────────────────────────────────────────────────────────── */
test('teacherPairs joins a row to his paid turn by askedTurnId, takes askedFor rows on their own, and drops rows outside the window', () => {
  const recs = [paid(), paid({ turnId: 'p2', askedTurnId: 'u2', sessionId: 's2', route: { deepBrain: 'qwen' } }), paid({ turnId: 'p3', askedTurnId: 'u3', sessionId: 's3', replay: true })];
  const rows = [teacherRow(body(), NOW), teacherRow(body({ askedTurnId: 'u2', sessionId: 's2' }), NOW), teacherRow(body({ askedTurnId: 'u3', sessionId: 's3' }), NOW),
    teacherRow(body({ askedTurnId: 'u4', sessionId: 's4', askedFor: true, free: { text: 'long', tool: null } }), NOW),
    teacherRow(body({ askedTurnId: 'u5', sessionId: 's5', at: NOW - 9 * DAY, askedFor: true, free: { text: 'x', tool: null } }), NOW),
    teacherRow(body({ askedTurnId: 'u6', sessionId: 's6' }), NOW)];
  const pairs = teacherPairs(recs, rows, { now: NOW });
  assert.deepEqual(pairs.map((p) => p.askedTurnId).sort(), ['u1', 'u4'], 'u2 (not paid), u3 (replay), u5 (old) and u6 (no turn) are out');
  const p1 = pairs.find((p) => p.askedTurnId === 'u1'), p4 = pairs.find((p) => p.askedTurnId === 'u4');
  assert.equal(p1.turnId, 'p1'); assert.equal(p1.model, 'gpt-made-up-1'); assert.equal(p1.seat, 'deep'); assert.equal(p1.asked, 'write me a note'); assert.equal(p1.askedFor, undefined);
  assert.equal(p4.askedFor, true); assert.equal(p4.free.text, 'long');
  assert.equal(teacherPairs(null, null, { now: NOW }).length, 0);
});
test('teacherPairs is newest first', () => {
  const recs = [paid({ at: NOW - 3 * DAY }), paid({ turnId: 'p2', askedTurnId: 'u2', at: NOW - 1 * DAY })];
  const rows = [teacherRow(body({ at: NOW - 3 * DAY }), NOW), teacherRow(body({ askedTurnId: 'u2', at: NOW - DAY }), NOW)];
  assert.deepEqual(teacherPairs(recs, rows, { now: NOW }).map((p) => p.askedTurnId), ['u2', 'u1']);
});

/* ── directions and labels ────────────────────────────────────────────────────────────────────────────────────── */
test('toolDirection: agree is null, paid used a tool and free did not is tools-first, the other way answer-first, two different tools differ', () => {
  assert.equal(toolDirection(null, null), null);
  assert.equal(toolDirection('search', 'search'), null);
  assert.equal(toolDirection('search', null), 'tools-first');
  assert.equal(toolDirection('search', ''), 'tools-first');
  assert.equal(toolDirection(null, 'search'), 'answer-first');
  assert.equal(toolDirection('search', 'calendar'), 'differs');
});
test('referenceLabel: tool-order keys by direction, style keys by category (verbosity per intent), content, none and "other" give null', () => {
  const p = { intent: 'writing' };
  assert.equal(referenceLabel(p, { toolDir: 'tools-first' }).key, 'habit|tool-order|tools-first|*|deep|reference');
  assert.equal(referenceLabel(p, { toolDir: 'answer-first' }).category, 'tool-order');
  assert.equal(referenceLabel(p, { toolDir: 'differs' }), null);
  assert.equal(referenceLabel(p, { toolDir: 'differs', values: { differs: 'style', category: 'verbosity', direction: 'shorter' } }), null, 'two tools called is content, whatever Apple says');
  const v = referenceLabel(p, { values: { differs: 'style', category: 'verbosity', direction: 'shorter' } });
  assert.equal(v.key, 'habit|verbosity|shorter|writing|deep|reference'); assert.equal(v.intent, 'writing'); assert.equal(v.source, 'reference');
  assert.equal(referenceLabel({}, { values: { differs: 'style', category: 'verbosity', direction: 'shorter' } }).intent, 'unknown');
  const f = referenceLabel(p, { values: { differs: 'style', category: 'formatting', direction: 'plainer' } });
  assert.equal(f.key, 'habit|formatting|plainer|*|deep|reference'); assert.equal(f.intent, null);
  assert.equal(referenceLabel(p, { values: { differs: 'style', category: 'proactive-style', direction: 'offer-less' } }).key, 'habit|proactive-style|offer-less|*|deep|reference');
  assert.equal(referenceLabel(p, { values: { differs: 'content', category: 'none', direction: 'other' } }), null);
  assert.equal(referenceLabel(p, { values: { differs: 'none', category: 'none', direction: 'other' } }), null);
  assert.equal(referenceLabel(p, { values: { differs: 'style', category: 'verbosity', direction: 'other' } }), null);
  assert.equal(referenceLabel(p, { values: { differs: 'style', category: 'none', direction: 'shorter' } }), null);
  assert.equal(referenceLabel(p, { values: { differs: 'style', category: 'tool-order', direction: 'shorter' } }), null, 'tool-order is never a words category');
  assert.equal(referenceLabel(p, {}), null);
  assert.ok(!DIFF_SCHEMA.fields[1].choices.includes('tool-order'));
});

/* ── withHabit ────────────────────────────────────────────────────────────────────────────────────────────────── */
test('withHabit inserts under an existing fence, or appends a fence, or makes a system message; the original is untouched', () => {
  const r1 = { messages: [{ role: SYS, content: `Persona.\n\n${HABIT_FENCE}\n- old line` }, { role: 'user', content: 'hi' }] };
  const a = withHabit(r1, 'Keep it short.');
  assert.equal(a.messages[0].content, `Persona.\n\n${HABIT_FENCE}\n- Keep it short.\n- old line`);
  assert.equal(r1.messages[0].content, `Persona.\n\n${HABIT_FENCE}\n- old line`, 'not changed in place');
  const b = withHabit({ messages: [{ role: SYS, content: 'Persona.' }, { role: 'user', content: 'hi' }], tools: [{ name: 't' }] }, 'Keep it short.');
  assert.equal(b.messages[0].content, `Persona.\n\n${HABIT_FENCE}\n- Keep it short.`); assert.deepEqual(b.tools, [{ name: 't' }]);
  const c = withHabit({ messages: [{ role: 'user', content: 'hi' }] }, 'Keep it short.');
  assert.equal(c.messages[0].role, 'system'); assert.ok(c.messages[0].content.includes('- Keep it short.')); assert.equal(c.messages.length, 2);
});

/* ── referenceDreamTest ───────────────────────────────────────────────────────────────────────────────────────── */
const src = (id, session, tool = null) => ({ askedTurnId: id, sessionId: session, asked: `q ${id}`, reference: { text: 'Short.', tool }, request: req(`q ${id}`) });
const HABIT = 'Keep answers to two sentences.';
const has = (r) => r.messages[0].content.includes(HABIT);
test('referenceDreamTest tool-order: LocAI compares the first tool each called against the reference; the judge is never called', async () => {
  let judged = 0;
  const sources = [src('a', 's1', 'search'), src('b', 's2', 'search'), src('c', 's3', 'search')];
  const answer = async (r) => ({ text: 'x', tool: has(r) ? 'search' : null });
  const t = await referenceDreamTest({ habit: HABIT, category: 'tool-order', sources, answer, judge: async () => { judged++; return 'a'; } });
  assert.deepEqual([t.keep, t.pairs, t.withWins, t.withoutWins, t.conversations], [true, 3, 3, 0, 3]); assert.equal(judged, 0);
  const worse = await referenceDreamTest({ habit: HABIT, category: 'tool-order', sources, answer: async (r) => ({ text: 'x', tool: has(r) ? null : 'search' }), judge: async () => 'a' });
  assert.equal(worse.keep, false); assert.equal(worse.withoutWins, 3);
});
test('referenceDreamTest words: "with" is A on even sources and B on odd ones, kept only with more than half the wins and none for "without"', async () => {
  const prompts = [];
  const sources = [src('a', 's1'), src('b', 's2'), src('c', 's3')];
  const answer = async (r) => ({ text: has(r) ? 'WITH answer' : 'WITHOUT answer' });
  // a judge that always says the side holding the "with" answer is nearer
  const judge = async (p) => { prompts.push(p); return /Answer A: WITH answer/.test(p) ? 'a' : 'b'; };
  const t = await referenceDreamTest({ habit: HABIT, category: 'verbosity', sources, answer, judge });
  assert.deepEqual([t.keep, t.pairs, t.withWins, t.withoutWins], [true, 3, 3, 0]);
  assert.match(prompts[0], /Answer A: WITH answer/); assert.match(prompts[1], /Answer B: WITH answer/); assert.match(prompts[2], /Answer A: WITH answer/);
  // always "a": with wins on even sources only (0 and 2), loses on source 1: not kept (a "without" win)
  const alwaysA = await referenceDreamTest({ habit: HABIT, category: 'verbosity', sources, answer, judge: async () => 'a' });
  assert.deepEqual([alwaysA.keep, alwaysA.withWins, alwaysA.withoutWins], [false, 2, 1]);
  const same = await referenceDreamTest({ habit: HABIT, category: 'verbosity', sources, answer, judge: async () => 'same' });
  assert.deepEqual([same.keep, same.withWins, same.withoutWins, same.pairs], [false, 0, 0, 3]);
});
test('referenceDreamTest: zero "without" wins is required, two conversations are the least, and a null answer or judgement is skipped', async () => {
  const answer = async (r) => ({ text: has(r) ? 'W' : 'WO' });
  const withNearer = async (p) => (/Answer A: W\n/.test(p) ? 'a' : 'b');
  // one conversation only
  const one = await referenceDreamTest({ habit: HABIT, category: 'verbosity', sources: [src('a', 's1'), src('b', 's1')], answer, judge: withNearer });
  assert.equal(one.conversations, 1); assert.ok(HABIT_MIN_CONVERSATIONS >= 2); assert.equal(one.keep, false);
  // two conversations, third answer null (skipped): still kept
  let n = 0;
  const flaky = async (r) => (++n > 4 ? null : answer(r));
  const skipped = await referenceDreamTest({ habit: HABIT, category: 'verbosity', sources: [src('a', 's1'), src('b', 's2'), src('c', 's3')], answer: flaky, judge: withNearer });
  assert.deepEqual([skipped.keep, skipped.pairs, skipped.conversations], [true, 2, 2]);
  // a null judgement is skipped too
  const nulls = await referenceDreamTest({ habit: HABIT, category: 'verbosity', sources: [src('a', 's1'), src('b', 's2')], answer, judge: async () => null });
  assert.deepEqual([nulls.keep, nulls.pairs], [false, 0]);
  // an empty text is skipped for words
  const empty = await referenceDreamTest({ habit: HABIT, category: 'verbosity', sources: [src('a', 's1'), src('b', 's2')], answer: async () => ({ text: '  ' }), judge: withNearer });
  assert.equal(empty.pairs, 0);
});

/* ── the service ──────────────────────────────────────────────────────────────────────────────────────────────── */
const LONG = 'Here is a long answer with several sentences, an offer to do more, and a closing line that goes on and on.';
const SHORT_PAID = 'Short.';
/** One service in a temp dir: four paid turns in four conversations, each with a teacher row, and stub engines. */
function world({ category = 'verbosity', n = 4, tools = null, paidTool = null, extraRecords = [], about = null } = {}) {
  let t = NOW;
  const now = () => t;
  const store = createMemoryStore({ dir: tmp('teach-mem-'), now });
  const dir = tmp('teach-dir-');
  const calls = [], seen = { decide: [], about: 0 };
  const habitText = 'Keep answers short, two sentences at most, no offers.';
  const turnsList = [];
  for (let i = 1; i <= n; i++) turnsList.push({ turnId: `p${i}`, sessionId: `s${i}`, askedTurnId: `u${i}`, at: NOW - (6 - i) * HOUR - HOUR, mode: 'qwen-apple', answeredBy: 'deep',
    route: { intent: 'writing', tier: 'deep-model', deepBrain: 'paid', paidModel: 'gpt-made-up-1' }, outcome: {}, text: { prompt: `write note ${i}`, response: SHORT_PAID } });
  turnsList.push(...extraRecords);
  const pcc = { ready: () => true, plan: async () => ({ allowed: true }),
    chat: async ({ messages, tools: offered, onTool }) => {
      const sys = messages.find((m) => m.role === SYS)?.content ?? '';
      const user = messages.filter((m) => m.role === 'user').at(-1)?.content ?? '';
      calls.push({ sys, user, tools: offered ?? null });
      if (user.includes('Reply as {"habit"')) return { text: JSON.stringify({ habit: habitText }), receipt: { ok: true, totalMs: 5 } };
      const shaped = sys.includes(habitText);
      if (offered?.length && category === 'tool-order' && shaped) onTool?.(offered[0].name);
      return { text: category === 'tool-order' ? 'Some answer.' : shaped ? SHORT_PAID : LONG, receipt: { ok: true, totalMs: 5 } };
    } };
  const decide = async (prompt, instructions, schema) => {
    seen.decide.push(schema?.name);
    if (schema?.name === DIFF_SCHEMA.name) return { values: { differs: 'style', category: 'verbosity', direction: 'shorter' } };
    if (schema?.name === 'HabitAbout') { seen.about++; return { values: { about: about ?? category } }; }
    if (schema?.name === REF_JUDGE_SCHEMA.name) return { values: { nearer: new RegExp(`Answer A: ${SHORT_PAID}`).test(prompt) ? 'a' : 'b' } };
    if (schema?.name === 'Steering') return { values: { steers: false, category: 'none', direction: 'other' } };
    return { values: { intent: 'writing', needs_fresh_information: false } };
  };
  const svc = createSleepService({ dir, memory: () => store, turns: () => turnsList, decide, now, autoTick: false, pcc,
    conversationLive: () => false, critical: () => false, idleWork: () => true,
    routingSet: () => ({ samples: [{ id: 'r1', input: 'hello', intent: 'chat' }], router: { instructions: BASE, schema: {} } }),
    rules: () => ({ rules: [] }), setPin: () => {} });
  const post = async (b, route = 'teacher') => {
    let out = null;
    await svc.handle(new URL(`http://127.0.0.1/tai/sleep/${route}`), fakeReq(b), (code, o) => { out = { ...o, code }; });
    return out;
  };
  const rowBody = (i) => ({ askedTurnId: `u${i}`, sessionId: `s${i}`, at: NOW - (6 - i) * HOUR - HOUR, intent: 'writing', model: 'gpt-made-up-1', reference: { text: SHORT_PAID, tool: paidTool }, request: req(`write note ${i}`, tools) });
  return { svc, dir, calls, seen, post, rowBody, habitText, turns: turnsList, advance: (ms) => { t += ms; }, pccCalls: () => svc.diagnosticsRows().journal.filter((r) => r.type === 'pcc') };
}
import { Readable } from 'node:stream';
function fakeReq(b) {
  const r = Readable.from([Buffer.from(JSON.stringify(b))]);
  r.method = 'POST'; r.headers = { host: '127.0.0.1:5173', 'x-locai-client': 'locai-app', 'content-type': 'application/json', 'content-length': String(Buffer.byteLength(JSON.stringify(b))) };
  r.socket = { remoteAddress: '127.0.0.1' };
  return r;
}

test('service: a posted row is kept (or refused), and the dry-run report counts the teacher\'s rows and calls', async () => {
  const w = world();
  const ok = await w.post(w.rowBody(1));
  if (ok.code !== 200) assert.fail(`the teacher route refused a good row: ${JSON.stringify(ok)} (guardRequest may need other headers)`);
  assert.equal(ok.ok, true);
  const bad = await w.post({ askedTurnId: 'u9' });
  assert.equal(bad.code, 400);
  const dry = await w.svc.dryRun();
  assert.deepEqual([dry.privateCloud.teacher.perNight, dry.privateCloud.teacher.used, dry.privateCloud.teacher.rows], [10, 0, 1]);
});

test('service: a pass asks at most 3 free answers (tools offered), journals every call as teacher-…, keeps a reference habit for the private cloud only, waits when the night is spent, and Undo removes it', async () => {
  const w = world({ tools: [{ name: 'search', parameters: {} }] });
  for (let i = 1; i <= 4; i++) assert.equal((await w.post(w.rowBody(i))).code, 200);
  const r = await w.svc.run({ scheduled: false });
  assert.equal(r.finished, true);
  const pcc = w.pccCalls();
  const teacherCalls = pcc.filter((c) => String(c.what).startsWith('teacher-'));
  assert.equal(pcc.length, teacherCalls.length, 'every private-cloud call in this pass is the teacher\'s, journalled teacher-…');
  assert.ok(teacherCalls.length <= TEACHER_CALLS_PER_NIGHT, `${teacherCalls.length} teacher calls`);
  const free = teacherCalls.filter((c) => c.what === 'teacher-free');
  assert.equal(free.length, TEACHER_FREE_PER_NIGHT, 'four turns, three free answers');
  const freeSent = w.calls.slice(0, 3);
  for (const c of freeSent) assert.deepEqual(c.tools, [{ name: 'search', parameters: {} }], 'the stored tools were offered');
  assert.deepEqual(teacherCalls.map((c) => c.what).filter((x) => x !== 'teacher-free' && x !== 'teacher-dream'), ['teacher-habit']);
  assert.equal(teacherCalls.filter((c) => c.what === 'teacher-dream').length, 6);
  assert.equal(teacherCalls.length, 10);
  // the habit
  const habits = w.svc.habits().habits;
  assert.equal(habits.length, 1);
  assert.equal(habits[0].source, 'reference'); assert.equal(habits[0].model, 'gpt-made-up-1'); assert.equal(habits[0].seat, 'deep'); assert.equal(habits[0].text, w.habitText);
  const extras = w.svc.routerExtras().habits;
  assert.ok(!extras.deep.includes(w.habitText), 'the paid brain\'s layer never carries it');
  assert.ok(extras.pcc.includes(w.habitText), 'the private cloud\'s does');
  const kept = w.svc.changeList({ limit: 10 }).find((c) => c.kind === 'working-habit');
  assert.equal(kept.evidence.source, 'reference'); assert.equal(kept.evidence.model, 'gpt-made-up-1');
  // the same night, the budget is spent: another pass asks nothing more
  await w.svc.run({ scheduled: false });
  assert.equal(w.pccCalls().length, 10, 'no further call the same night');
  assert.equal((await w.svc.dryRun()).privateCloud.teacher.used, 10);
  // Undo takes it out of both
  const u = w.svc.undo(kept.id);
  assert.equal(u.ok, true);
  assert.equal(w.svc.habits().habits.length, 0);
  assert.ok(!w.svc.routerExtras().habits.pcc.includes(w.habitText));
});

test('service: a candidate whose whole test no longer fits the night waits (teacher-budget) and makes no teacher call', async () => {
  const w = world({ about: 'tone' });   // the draft is refused by the about-check: 3 free + 1 draft = 4 calls spent, the key tried
  for (let i = 1; i <= 4; i++) await w.post(w.rowBody(i));
  await w.svc.run({ scheduled: false });
  assert.equal(w.pccCalls().length, 4);
  assert.equal(w.svc.habits().habits.length, 0);
  // new evidence arrives (one of Ty's lessons carries its own free answer), so the key is tried again: 6 calls are left, 7 are needed
  w.advance(2 * HOUR);
  const at = NOW + HOUR;
  assert.equal((await w.post({ ...w.rowBody(9), at, askedFor: true, free: { text: LONG, tool: null } })).code, 200);
  await w.svc.run({ scheduled: false });
  assert.equal(w.pccCalls().length, 4, 'no teacher call the same night');
  const waits = w.svc.diagnosticsRows().journal.filter((x) => x.type === 'dream' && x.what === 'teacher' && x.verdict === 'waiting' && x.why === 'teacher-budget');
  assert.equal(waits.length, 1);
  assert.equal(w.svc.habits().habits.length, 0);
  // a day later the window has moved on: the night's count is back to nothing
  w.advance(PCC_NIGHT_MS + HOUR);
  assert.equal((await w.svc.dryRun()).privateCloud.teacher.used, 0);
});

test('service: tool-order is learned with LocAI comparing the tools (Apple\'s difference judge is never asked)', async () => {
  const w = world({ category: 'tool-order', tools: [{ name: 'search', parameters: {} }], paidTool: 'search' });
  for (let i = 1; i <= 4; i++) await w.post(w.rowBody(i));
  await w.svc.run({ scheduled: false });
  assert.ok(!w.seen.decide.includes(DIFF_SCHEMA.name), 'tools are compared by LocAI');
  assert.ok(!w.seen.decide.includes(REF_JUDGE_SCHEMA.name), 'and so is the proof');
  const h = w.svc.habits().habits;
  assert.equal(h.length, 1); assert.equal(h[0].category, 'tool-order'); assert.equal(h[0].direction, 'tools-first'); assert.equal(h[0].source, 'reference');
});

test('service: a test run\'s records (replay: true) never teach', async () => {
  const w = world({ n: 0 });
  for (let i = 1; i <= 4; i++) w.turns.push({ turnId: `p${i}`, sessionId: `r${i}`, askedTurnId: `u${i}`, at: NOW - (6 - i) * HOUR - HOUR, replay: true, mode: 'qwen-apple', answeredBy: 'deep',
    route: { intent: 'writing', tier: 'deep-model', deepBrain: 'paid', paidModel: 'gpt-made-up-1' }, outcome: {}, text: { prompt: `write note ${i}`, response: SHORT_PAID } });
  for (let i = 1; i <= 4; i++) await w.post({ ...w.rowBody(i), sessionId: `r${i}` });
  await w.svc.run({ scheduled: false });
  assert.equal(w.calls.length, 0, 'not one private-cloud call');
  assert.equal(w.svc.habits().habits.length, 0);
});

test('service: a row for a turn that is not his paid turn (qwen answered, or Mac command) is never asked', async () => {
  const w = world({ n: 0, extraRecords: [
    { turnId: 'p1', sessionId: 's1', askedTurnId: 'u1', at: NOW - 3 * HOUR, route: { intent: 'writing', deepBrain: 'qwen' }, text: { prompt: 'a', response: 'b' } },
    { turnId: 'p2', sessionId: 's2', askedTurnId: 'u2', at: NOW - 3 * HOUR, route: { intent: 'writing', deepBrain: 'paid', paidModel: 'm', macCommand: true }, text: { prompt: 'a', response: 'b' } }] });
  await w.post(w.rowBody(1)); await w.post(w.rowBody(2));
  await w.svc.run({ scheduled: false });
  assert.equal(w.calls.length, 0);
});

/* ── GET /tai/sleep/teacher-cases (Gate M2, N2) ── */
const pccTurn = (id, over = {}) => ({ turnId: `p-${id}`, sessionId: over.sessionId ?? `s-${id}`, askedTurnId: `u-${id}`, at: NOW - 3 * HOUR, mode: 'qwen-apple', answeredBy: 'qwen',
  route: { intent: 'writing', tier: 'deep-model', deepBrain: 'pcc', ...(over.route ?? {}) }, outcome: { reaskedWithin30s: true, ...(over.outcome ?? {}) }, text: { prompt: `ask ${id}`, response: `answer ${id}` },
  ...Object.fromEntries(Object.entries(over).filter(([k]) => !['route', 'outcome', 'sessionId'].includes(k))) });
async function getCases(svc, query = '') {
  let out = null;
  const r = Readable.from([]); r.method = 'GET'; r.headers = { host: '127.0.0.1:5173', 'x-locai-client': 'locai-app' }; r.socket = { remoteAddress: '127.0.0.1' };
  await svc.handle(new URL(`http://127.0.0.1/tai/sleep/teacher-cases${query}`), r, (code, o) => { out = { ...o, code }; });
  return out;
}
test('GET teacher-cases: a re-asked or corrected private-cloud turn is listed with its words, answer, first tool and the exchanges before it', async () => {
  const before = (i, at, over = {}) => ({ turnId: `b${i}`, sessionId: 'sa', askedTurnId: `ub${i}`, at, mode: 'qwen-apple', answeredBy: 'qwen', route: { intent: 'chat', deepBrain: 'pcc' }, outcome: {}, text: { prompt: `earlier ask ${i}`, response: `earlier answer ${i}` }, ...over });
  const w = world({ n: 0, extraRecords: [
    before(1, NOW - 6 * HOUR), before(2, NOW - 5 * HOUR), before(3, NOW - 4 * HOUR, { restricted: ['mail'] }),   // a restricted exchange never travels
    pccTurn('re', { sessionId: 'sa', route: { deepTool: { called: ['search', 'other'] } } }),
    pccTurn('fix', { at: NOW - 2 * HOUR, outcome: { reaskedWithin30s: false, ownerCorrection: true } })] });
  const r = await getCases(w.svc);
  assert.equal(r.code, 200);
  assert.deepEqual(r.cases.map((c) => c.askedTurnId), ['u-fix', 'u-re'], 'newest first');
  const fix = r.cases[0], re = r.cases[1];
  assert.equal(fix.why, 'corrected'); assert.equal(re.why, 're-asked');
  assert.equal(re.prompt, 'ask re'); assert.equal(re.response, 'answer re'); assert.equal(re.tool, 'search'); assert.equal(re.intent, 'writing'); assert.equal(re.sessionId, 'sa'); assert.equal(re.at, NOW - 3 * HOUR);
  assert.deepEqual(re.history, [{ prompt: 'earlier ask 1', response: 'earlier answer 1' }, { prompt: 'earlier ask 2', response: 'earlier answer 2' }], 'oldest first, the restricted one left out');
  assert.equal(fix.tool, null); assert.deepEqual(fix.history, []);
  assert.deepEqual((await getCases(w.svc, '?limit=1')).cases.map((c) => c.askedTurnId), ['u-fix'], 'the limit is honoured');
});
test('GET teacher-cases: a restricted, replay, Mac command, already-taught, not-private-cloud, no-friction or old turn is not listed', async () => {
  const w = world({ n: 0, extraRecords: [
    pccTurn('ok'),
    pccTurn('restricted', { restricted: ['calendar'] }),
    pccTurn('replay', { replay: true }),
    pccTurn('mac', { route: { macCommand: { by: 'deep-brain', outcome: 'done', steps: [] } } }),
    pccTurn('taught'),
    pccTurn('paid', { route: { deepBrain: 'paid', paidModel: 'gpt-made-up-1' } }),
    pccTurn('calm', { outcome: { reaskedWithin30s: false } }),
    pccTurn('old', { at: NOW - 8 * DAY }),
    pccTurn('empty', { text: { prompt: 'ask empty', response: '  ' } }),
    { ...pccTurn('noid'), askedTurnId: undefined }] });
  // one lesson already taught: the page posted it as asked-for, with its free answer
  const taught = await w.post({ askedTurnId: 'u-taught', sessionId: 's-taught', at: NOW - 3 * HOUR, intent: 'writing', model: 'gpt-made-up-1', reference: { text: 'Short.', tool: null }, request: req('ask taught'), askedFor: true, free: { text: 'Long.', tool: null } });
  assert.equal(taught.code, 200);
  const r = await getCases(w.svc);
  assert.equal(r.code, 200);
  assert.deepEqual(r.cases.map((c) => c.askedTurnId), ['u-ok']);
});
test('GET teacher-cases: a row posted without askedFor does not count as taught', async () => {
  const w = world({ n: 0, extraRecords: [pccTurn('a')] });
  assert.equal((await w.post({ askedTurnId: 'u-a', sessionId: 's-a', at: NOW - 3 * HOUR, intent: 'writing', model: 'gpt-made-up-1', reference: { text: 'Short.', tool: null }, request: req('ask a') })).code, 200);
  assert.deepEqual((await getCases(w.svc)).cases.map((c) => c.askedTurnId), ['u-a']);
});

/* ── v6.8.8.8 session 9 (Y8): every pass's teacher step journals one teacher-sum row (counts and codes, never words) ── */
const sums = (w) => w.svc.diagnosticsRows().journal.filter((x) => x.type === 'teacher-sum');
const SUM_KEYS = ['qualified', 'free', 'diffs', 'candidates', 'kept', 'why', 'lessonWaiting'];
const sumOf = (row) => Object.fromEntries(SUM_KEYS.map((k) => [k, row[k]]));
test('Y8 a pass that learns a habit journals teacher-sum: qualified, free, diffs by kind, candidates, kept 1, no why; history().passes carries it as `teacher`', async () => {
  const w = world();
  for (let i = 1; i <= 4; i++) await w.post(w.rowBody(i));
  await w.svc.run({ scheduled: false });
  const rows = sums(w); assert.equal(rows.length, 1);
  const s = sumOf(rows[0]);
  assert.equal(s.qualified, 4); assert.equal(s.free, 3, 'three free answers a night'); assert.equal(s.candidates, 1); assert.equal(s.kept, 1); assert.equal(s.why, null); assert.equal(s.lessonWaiting, false);
  assert.deepEqual(Object.keys(s.diffs), ['verbosity']); assert.ok(s.diffs.verbosity >= 2, `verbosity differences: ${s.diffs.verbosity}`);
  for (const k of ['passId', 'at', 'stepId']) assert.ok(k in rows[0], k);
  assert.ok(!JSON.stringify(rows[0]).includes(LONG) && !JSON.stringify(rows[0]).includes('write note'), 'no words in the row');
  assert.deepEqual(w.svc.history().passes[0].teacher, s, 'history carries the same numbers');
});
test('Y8 no paid turn in hand: teacher-sum says why = no-paid-turns, with zero counts', async () => {
  const w = world({ n: 0 });
  await w.svc.run({ scheduled: false });
  const rows = sums(w); assert.equal(rows.length, 1, 'a step that did nothing still says so');
  assert.deepEqual(sumOf(rows[0]), { qualified: 0, free: 0, diffs: {}, candidates: 0, kept: 0, why: 'no-paid-turns', lessonWaiting: false });
});
test('Y8 a candidate that was not kept: why is the code of the refusal (never its words), kept 0', async () => {
  const w = world({ about: 'tone' });   // the draft is refused by the about-check
  for (let i = 1; i <= 4; i++) await w.post(w.rowBody(i));
  await w.svc.run({ scheduled: false });
  const s = sumOf(sums(w)[0]);
  assert.equal(s.qualified, 4); assert.equal(s.candidates, 1); assert.equal(s.kept, 0);
  assert.match(s.why, /^[A-Za-z][A-Za-z0-9_-]{0,39}$/, `a code: ${s.why}`); assert.notEqual(s.why, null);
});
test('Y8 qualified turns but fewer than the least conversations: no candidate, why no-candidate', async () => {
  const w = world({ n: 1 });
  await w.post(w.rowBody(1));
  await w.svc.run({ scheduled: false });
  const s = sumOf(sums(w)[0]);
  assert.equal(s.qualified, 1); assert.equal(s.candidates, 0); assert.equal(s.kept, 0);
  assert.equal(s.why, 'no-candidate');
});
test('Y8 lessonWaiting is true while one of his lessons\' rows has no label yet, and false without one', async () => {
  const w = world({ n: 0 });
  assert.equal((await w.post({ ...w.rowBody(9), at: NOW - 3 * HOUR, askedFor: true, free: { text: LONG, tool: null } })).code, 200);
  await w.svc.run({ scheduled: false });
  assert.equal(sums(w)[0].lessonWaiting, true);
  const none = world({ n: 0 });
  await none.svc.run({ scheduled: false });
  assert.equal(sums(none)[0].lessonWaiting, false);
});
