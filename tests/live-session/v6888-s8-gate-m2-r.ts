// v6.8.8.8 session 8, Gate M2 ("Teach her") and Gate R5 (his per-kind command pills), the engines' seams. Real here:
// teacher/lesson.ts (LESSON_MAX_CASES, LESSON_TOKENS, lessonUsd, lessonLine, replayMissCases, lessonCases, historyOf, runLesson), the real
// judgeReplay over the real conversation-replay script, teacher/seat.ts, teacher/teacher.ts pccRequestFor, brains/paidBrain.ts paidGenerate
// (a stand-in Claude engine) and its paid spend rows, qwenResponder.ts createQwenResponder (the paid transport's body and the private
// cloud's), router/commandRead.ts (his pills: ALL_READ_KINDS, commandKindsNow, setCommandKind, subscribeCommandKinds,
// commandKindsRevision, commandReadNow, resetCommandKindsForTests) and components/MacReadScore.tsx readScoreLine. Stubbed: the seat's two
// responders (they record what they are handed), the paid engine, the launcher's fetch, the teacher's keep. Made-up wording, a fixed
// clock, made-up keys. No Mac, no model, no network. $0.
// Proves: lessonUsd from a rate stub (null without a price); lessonLine (no model, no cases, n cases with dollars, one case, no price);
// replayMissCases picks the last finished non-paid replay run, only the misses the private cloud answered, skips restricted and the
// records of another run; lessonCases puts the replay's first, takes the week's from the launcher, drops a duplicate, keeps ten;
// runLesson asks the paid responder with spendAs 'lesson' and its tools, never runs a tool, keeps askedFor rows with free = the case's
// own answer and the private cloud's dry request, counts a failure, stops on abort, asks at most ten, and asks nothing without a seat or
// a model; paidGenerate notes a 'lesson' spend row with conversation null when body.spendAs is 'lesson' and an 'answer' row otherwise;
// the paid transport sends spendAs 'lesson' (never the private cloud's); R5: his old switch 'off' carries over as no kind on this Mac
// and commandReadNow() null, setCommandKind persists in ALL_READ_KINDS' order and notifies, and readScoreLine's words.
import '../support/setup';
import { strict as assert } from 'node:assert';
// R5 first: the pills' store reads its kept state once, when its module starts. The old switch ('off') is kept before it starts.
localStorage.setItem('locai.tai.commandReadOnThisMac', 'off');
const cr = await import('../../src/utils/tai/router/commandRead');
const startedKinds = [...cr.commandKindsNow()], startedRead = cr.commandReadNow();
const { LESSON_MAX_CASES, LESSON_TOKENS, lessonUsd, lessonLine, replayMissCases, lessonCases, historyOf, runLesson } = await import('../../src/utils/tai/teacher/lesson');
const { setTeacherSeat, teacherSeat } = await import('../../src/utils/tai/teacher/seat');
const { REPLAY_TURNS } = await import('../../src/utils/tai/telemetry/replay');
const { REPLAY_SUITE } = await import('../../scripts/probe/probes/replay-lib.mjs');
const { paidGenerate, paidIdentity, paidSpendRows, draftFor, setPaidChoice: choosePaidModel, setPaidKeysForTests, resetPaidBrainForTests, paidModelOf, paidChoice } = await import('../../src/utils/tai/brains/paidBrain');
// v6.8.8.10 s5 (Z0.2, rule 19): the paid brain answers only while his Paid brain permission is on, so every choice here is made with it on.
const { setPaidBrainAllowed } = await import('../../src/utils/tai/brains/paidBrainPrefs');
const setPaidChoice: typeof choosePaidModel = c => { setPaidBrainAllowed(true); choosePaidModel(c); };
const { createQwenResponder, PCC_IDENTITY } = await import('../../src/utils/tai/qwenResponder');
const { readScoreLine } = await import('../../src/components/MacReadScore');
import type { TeacherRowIn } from '../../src/utils/tai/sleep/client';
import type { TaiResponder, TaiResponderContext } from '../../src/utils/tai/responder';
import type { LessonCase } from '../../src/utils/tai/teacher/lesson';
import { proves, provesAsync, finishEvidenceSuite } from '../support/evidence';

const C = { claim: undefined as never, evidence: 'production-behavior' as const };
const T0 = Date.UTC(2031, 0, 6, 9, 0, 0);   // a made-up fixed morning (never today)
const MIN = 60_000;

/* ── N1: the dollars and the line ── */
proves({ ...C, id: 'v6888.s8.m2.lessonUsd_is_the_cases_times_the_token_estimate_at_the_models_rate_and_null_without_a_price', sourceRef: 'teacher/lesson.ts lessonUsd, LESSON_TOKENS, LESSON_MAX_CASES' }, () => {
  assert.equal(LESSON_MAX_CASES, 10); assert.deepEqual({ ...LESSON_TOKENS }, { input: 8000, output: 800 });
  const seen: Array<[string, string]> = [];
  const rate = (p: 'gemini' | 'anthropic', id: string): [number, number] | null => { seen.push([p, id]); return id === 'priced' ? [3, 15] : null; };   // dollars per million tokens, in and out
  const one = lessonUsd({ provider: 'anthropic', id: 'priced' }, 1, rate);
  assert.ok(Math.abs(one! - (8000 * 3 + 800 * 15) / 1_000_000) < 1e-12, 'one case: 8000 in at $3 and 800 out at $15 per million'); assert.ok(Math.abs(one! - 0.036) < 1e-12);
  assert.ok(Math.abs(lessonUsd({ provider: 'gemini', id: 'priced' }, 10, rate)! - 0.36) < 1e-12, 'ten cases'); assert.equal(lessonUsd({ provider: 'gemini', id: 'priced' }, 0, rate), 0);
  assert.equal(lessonUsd({ provider: 'anthropic', id: 'unpriced' }, 3, rate), null, 'no price record: unknown, never zero');
  assert.deepEqual(seen[0], ['anthropic', 'priced'], 'the rate is asked by provider and model id');
});
proves({ ...C, id: 'v6888.s8.m2.lessonLine_says_what_is_missing_or_how_many_cases_which_model_and_about_how_many_dollars', sourceRef: 'teacher/lesson.ts lessonLine' }, () => {
  assert.equal(lessonLine({ cases: 4, model: null, usd: 0.1 }), 'Choose a paid model on the “Apple + Paid Cloud” card to teach her.', 'no model, whatever the cases');
  assert.match(lessonLine({ cases: 0, model: 'Made Up Model', usd: 0 }), /^Nothing to teach right now: her private cloud has no missed replay sentence and nothing you re-asked or corrected this week\.$/);
  assert.equal(lessonLine({ cases: 3, model: 'Made Up Model', usd: 0.108 }), '3 cases, answered by Made Up Model, about $0.11. She uses the lesson at her next sleep pass.');
  assert.equal(lessonLine({ cases: 1, model: 'Made Up Model', usd: 0.036 }), '1 case, answered by Made Up Model, about $0.04. She uses the lesson at her next sleep pass.', 'one case: singular');
  assert.match(lessonLine({ cases: 1, model: 'Made Up Model', usd: 0.0036 }), /about \$0\.0036\./, 'under a cent: four places');
  assert.match(lessonLine({ cases: 2, model: 'Made Up Model', usd: null }), /about an unknown amount \(no price record\)\./);
});

/* ── N2: the replay's misses ── */
const run = (startedAt: number, o: Record<string, unknown> = {}) => ({ suiteId: REPLAY_SUITE, event: 'replay-run', state: 'finished', metrics: { startedAt, endedAt: startedAt + 10 * MIN, ...(o.metrics as object ?? {}) }, ...Object.fromEntries(Object.entries(o).filter(([k]) => k !== 'metrics')) });
const turnOf = (id: string) => REPLAY_TURNS.find(t => t.id === id)!;
const rec = (id: string, at: number, o: Record<string, unknown> = {}) => ({ at, sessionId: `sess-${turnOf(id).conversation}`, askedTurnId: `asked-${id}-${at}`, text: { prompt: turnOf(id).text, response: 'Made-up reply.' }, route: { intent: 'chat', deepBrain: 'pcc' }, ...o }) as never;
const GOOD = { text: { prompt: '', response: 'I am TIA, made up.' }, stages: { firstAudioOut: 1 } };   // says TIA and was heard once
const START = T0 + 5 * 60 * MIN;

proves({ ...C, id: 'v6888.s8.m2.replayMissCases_takes_the_last_finished_non_paid_run_and_only_misses_the_private_cloud_answered', sourceRef: 'teacher/lesson.ts replayMissCases; judgeReplay' }, () => {
  assert.equal(turnOf('a1').text, 'Who are you?'); assert.deepEqual(turnOf('a1').expect.has, ['TIA']);
  const runs = [run(START - 3 * 60 * MIN), run(START), run(START + 3 * 60 * MIN, { metrics: { paidSeat: 1 } }), run(START + 4 * 60 * MIN, { state: 'running' }), { ...run(START + 5 * 60 * MIN), suiteId: 'other-suite' }];
  const records = [
    // an older run's miss: never read
    rec('a1', START - 3 * 60 * MIN + MIN, { askedTurnId: 'old-a1' }),
    // this run: a1 misses (no "TIA") and the private cloud answered; one earlier exchange in its conversation
    rec('a2', START + 1 * MIN, { sessionId: 'sess-a', route: { intent: 'chat', deepBrain: 'qwen' }, text: { prompt: turnOf('a2').text, response: 'Earlier reply.' } }),
    rec('a1', START + 2 * MIN, { sessionId: 'sess-a', route: { intent: 'identity', deepBrain: 'pcc', deepTool: { called: ['look_up', 'calculate'] } } }),
    // a5 is right ("TIA", heard once)
    rec('a5', START + 3 * MIN, { ...GOOD, text: { prompt: turnOf('a5').text, response: 'I am TIA, made up.' } }),
    // a3 misses (it searched) but the deep brain was not the private cloud
    rec('a3', START + 4 * MIN, { route: { intent: 'chat', deepBrain: 'qwen', lookup: { source: 'turn' } } }),
    // a4 misses (repeated) and the private cloud answered, but a restricted source was read
    rec('a4', START + 5 * MIN, { restricted: ['mail'], route: { intent: 'chat', deepBrain: 'pcc', repeatedOwnLine: true } }),
  ];
  const cases = replayMissCases(runs as never, records);
  assert.deepEqual(cases.map(c => c.askedTurnId), [`asked-a1-${START + 2 * MIN}`], 'one case: a1');
  const c = cases[0]!;
  assert.equal(c.from, 'replay'); assert.equal(c.prompt, 'Who are you?'); assert.equal(c.response, 'Made-up reply.'); assert.equal(c.tool, 'look_up', 'its first tool'); assert.equal(c.intent, 'identity'); assert.equal(c.sessionId, 'sess-a'); assert.equal(c.at, START + 2 * MIN);
  assert.deepEqual(c.history, [{ prompt: 'Who am I?', response: 'Earlier reply.' }], 'the exchange before it in its conversation');
  assert.deepEqual(replayMissCases([], records), [], 'no run: nothing'); assert.deepEqual(replayMissCases(runs.slice(2) as never, records), [], 'a paid-seat run, a running one and another suite are not "the last finished private-cloud run"');
  // the run's window ends a minute after it ended: a record after it is not this run's
  const late = replayMissCases([run(START)] as never, [rec('a1', START + 10 * MIN + 61_000)]); assert.deepEqual(late, []);
  const edge = replayMissCases([run(START)] as never, [rec('a1', START + 10 * MIN + 59_000)]); assert.equal(edge.length, 1, 'inside the minute of grace');
});
proves({ ...C, id: 'v6888.s8.m2.replayMissCases_gives_a_case_without_an_asked_id_one_from_the_run_and_skips_an_empty_answer', sourceRef: 'teacher/lesson.ts replayMissCases (askedTurnId fallback)' }, () => {
  const noId = rec('a1', START + MIN); delete (noId as { askedTurnId?: string }).askedTurnId;
  const [c] = replayMissCases([run(START)] as never, [noId]);
  assert.equal(c!.askedTurnId, `replay-${START}-a1`); assert.equal(c!.tool, null); assert.deepEqual(c!.history, []);
  assert.deepEqual(replayMissCases([run(START)] as never, [rec('a1', START + MIN, { text: { prompt: turnOf('a1').text, response: '   ' } })]), [], 'nothing answered, nothing to teach');
  assert.deepEqual(replayMissCases([run(START)] as never, [rec('a1', START + MIN, { restricted: [] })]).length, 1, 'an empty restricted list is no restriction');
});

/* ── N2: both kinds ── */
const weekCase = (id: string, o: Partial<LessonCase> = {}) => ({ askedTurnId: id, sessionId: 'sw', at: T0, intent: 'chat', prompt: `week ask ${id}`, response: 'Her answer.', tool: null, history: [], ...o });
await provesAsync({ ...C, id: 'v6888.s8.m2.lessonCases_puts_the_replay_first_adds_the_weeks_drops_a_duplicate_and_keeps_ten', sourceRef: 'teacher/lesson.ts lessonCases' }, async () => {
  const fetched: Array<{ url: string; headers: unknown }> = [];
  const mkFetch = (cases: unknown[], ok = true) => (async (url: string, init?: RequestInit) => { fetched.push({ url: String(url), headers: init?.headers }); return { ok, json: async () => ({ cases }) } as Response; }) as unknown as typeof fetch;
  const runs = async () => ({ runs: [run(START)] as never }), turns = async () => ({ turns: [rec('a1', START + MIN, { askedTurnId: 'r1' })] as never });
  const both = await lessonCases({ fetch: mkFetch([weekCase('w1'), weekCase('r1', { prompt: 'a duplicate of the replay one' }), weekCase('w2')]), runs, turns });
  assert.deepEqual(both.map(c => [c.askedTurnId, c.from]), [['r1', 'replay'], ['w1', 'week'], ['w2', 'week']], 'the replay first, the week after, a duplicate id once');
  assert.equal(fetched[0]!.url, '/launcher/tai/sleep/teacher-cases?limit=10&brain=pcc', 'with no seat registered: the private cloud\'s cases'); assert.deepEqual(fetched[0]!.headers, { 'X-LocAI-Client': 'locai-app' });
  const many = await lessonCases({ fetch: mkFetch(Array.from({ length: 14 }, (_, i) => weekCase(`w${i}`))), runs, turns });
  assert.equal(many.length, LESSON_MAX_CASES); assert.equal(many[0]!.from, 'replay'); assert.equal(many[1]!.askedTurnId, 'w0');
  // a launcher that fails, a refusal and a failing history are each only an empty part
  const down = (async () => { throw new Error('offline'); }) as unknown as typeof fetch;
  assert.deepEqual((await lessonCases({ fetch: down, runs, turns })).map(c => c.askedTurnId), ['r1']);
  assert.deepEqual(await lessonCases({ fetch: mkFetch([weekCase('w1')], false), runs: async () => { throw new Error('x'); }, turns: async () => { throw new Error('y'); } }), []);
});

/* ── N3: run a lesson ── */
const SPENT = { tool: 'never-run' };
function stubSeat(o: { noCall?: (n: number) => boolean; onPaid?: (text: string, c: TaiResponderContext, n: number) => string | Promise<string>; pccRequest?: (n: number) => { messages: unknown[]; tools?: unknown[] } | null } = {}) {
  const seen = { paid: [] as Array<{ text: string; ctx: TaiResponderContext }>, pcc: [] as Array<{ text: string; ctx: TaiResponderContext }>, toolsFor: [] as string[], ran: 0 };
  const paidTools = [{ type: 'function', function: { name: 'look_up' }, run: () => { seen.ran++; return SPENT; } }], pccTools = [{ type: 'function', function: { name: 'look_up' } }, { type: 'function', function: { name: 'wait' } }];
  const paid = { source: 'paid', label: 'p', streaming: true, model: { requested: 'p', resolved: 'p' }, prepare: async () => {},
    respond: async (text: string, c: TaiResponderContext) => { seen.paid.push({ text, ctx: c }); const a = await (o.onPaid ?? (() => 'Paid answer.'))(text, c, seen.paid.length); if (!o.noCall?.(seen.paid.length)) { c.turnTools?.onCall({ id: 'k1', name: 'look_up', arguments: '{}' }); c.turnTools?.onCall({ id: 'k2', name: 'wait', arguments: '{}' }); } return a; } } as unknown as TaiResponder;
  const pcc = { source: 'pcc', label: 'c', streaming: true, model: { requested: 'c', resolved: 'c' }, prepare: async () => {},
    respond: async (text: string, c: TaiResponderContext) => { seen.pcc.push({ text, ctx: c }); const r = o.pccRequest ? o.pccRequest(seen.pcc.length) : { messages: [{ role: 'user', content: text }], ...(c.turnTools?.tools?.length ? { tools: [...c.turnTools.tools] } : {}) }; if (r) c.requestOnly?.(r); return ''; } } as unknown as TaiResponder;
  return { seen, seat: { paid, pcc, toolsFor: (_c: TaiResponderContext, brain: 'pcc' | 'paid') => { seen.toolsFor.push(brain); return brain === 'paid' ? paidTools : pccTools; } }, paidTools, pccTools };
}
const lesson = (n: number): LessonCase[] => Array.from({ length: n }, (_, i) => ({ askedTurnId: `u${i}`, sessionId: `s${i}`, at: T0 + i, intent: 'writing', prompt: `Lesson ask ${i}`, response: `Her own answer ${i}`, tool: i === 0 ? 'look_up' : null,
  history: i === 0 ? [{ prompt: 'before ask', response: 'before answer' }] : [], from: 'week' as const }));
const keeper = () => { const rows: TeacherRowIn[] = []; return { rows, keep: async (r: TeacherRowIn) => { rows.push(r); return { ok: true }; } }; };
const pickModel = () => { resetPaidBrainForTests(); setPaidKeysForTests(() => 'made-up-key'); setPaidChoice(draftFor('anthropic')); return paidModelOf(paidChoice()!.model)!; };

await provesAsync({ ...C, id: 'v6888.s8.m2.runLesson_asks_the_paid_responder_as_a_lesson_with_its_tools_runs_no_tool_and_keeps_an_asked_for_row_with_the_private_clouds_dry_request', sourceRef: 'teacher/lesson.ts runLesson; teacher/teacher.ts pccRequestFor; responder.ts spendAs' }, async () => {
  const model = pickModel(); const k = keeper(), s = stubSeat(), progress: number[] = [];
  const p = await runLesson(lesson(2), { seat: s.seat, keep: k.keep, now: () => T0, onProgress: x => progress.push(x.done) });
  assert.deepEqual(p, { done: 2, total: 2, kept: 2, failed: 0 }); assert.deepEqual(progress, [1, 2], 'progress after each case');
  const first = s.seen.paid[0]!;
  assert.equal(first.text, 'Lesson ask 0'); assert.equal(first.ctx.spendAs, 'lesson', 'asked as a lesson: its cost is a lesson row'); assert.equal(first.ctx.currentTurnId, 'lesson-u0'); assert.equal(first.ctx.origin, 'typed'); assert.equal(first.ctx.turnIndex, 1);
  assert.deepEqual(first.ctx.history.map(t => (t as { role: string }).role), ['user', 'assistant'], 'his history before the case, as turns'); assert.equal((first.ctx.history[0] as { text?: string }).text, 'before ask'); assert.equal((first.ctx.history[1] as { generatedText?: string }).generatedText, 'before answer');
  assert.equal(first.ctx.turnTools?.tools, s.paidTools, 'the tools the paid brain would be offered'); assert.ok(first.ctx.turnTools?.rule.length, 'with the one rule beside them');
  assert.equal(s.seen.ran, 0, 'no tool is ever run (the stand-in tool\'s own run is never called; the seat has no runner)');
  assert.deepEqual(s.seen.toolsFor.slice(0, 2), ['paid', 'pcc'], 'each brain\'s own list');
  const row = k.rows[0]!;
  assert.equal(row.askedFor, true); assert.equal(row.askedTurnId, 'u0'); assert.equal(row.sessionId, 's0'); assert.equal(row.at, T0); assert.equal(row.intent, 'writing'); assert.equal(row.model, model.label);
  assert.deepEqual(row.reference, { text: 'Paid answer.', tool: 'web' }, 'its answer and the first tool it called'); assert.deepEqual(row.free, { text: 'Her own answer 0', tool: 'web' }, 'the free answer is the private cloud\'s own, then');
  assert.deepEqual(row.request, { messages: [{ role: 'user', content: 'Lesson ask 0' }], tools: s.pccTools }, 'the private cloud\'s request, from its own dry run');
  const dry = s.seen.pcc[0]!; assert.equal(typeof dry.ctx.requestOnly, 'function'); assert.equal(dry.ctx.spendAs, 'lesson'); assert.equal(dry.ctx.turnTools?.tools, s.pccTools);
  assert.equal(k.rows[1]!.free!.tool, null); assert.equal(k.rows[1]!.sessionId, 's1');
  resetPaidBrainForTests();
});
await provesAsync({ ...C, id: 'v6888.s8.m2.runLesson_counts_what_could_not_be_asked_and_a_tool_only_answer_is_kept', sourceRef: 'teacher/lesson.ts runLesson (failed)' }, async () => {
  pickModel();
  // a case whose private-cloud request cannot be built, one whose paid answer throws, one with nothing at all, and one that only called a tool
  const k = keeper();
  const s = stubSeat({ noCall: n => n === 3, onPaid: (_t, _c, n) => { if (n === 2) throw new Error('paid refused'); return n === 3 ? '' : n === 4 ? '   ' : 'Paid answer.'; }, pccRequest: n => (n === 1 ? null : { messages: [{ role: 'user', content: 'x' }] }) });
  const p = await runLesson(lesson(5), { seat: s.seat, keep: k.keep, now: () => T0 });
  assert.deepEqual(p, { done: 5, total: 5, kept: 2, failed: 3 }, 'no request, a throw and an answer with no words and no tool: asked and not kept; the tool-only answers: kept');
  assert.deepEqual(k.rows.map(r => r.askedTurnId), ['u3', 'u4']); assert.equal(k.rows[0]!.reference.text.trim(), '', 'a tool-only answer has no words but its first tool'); assert.equal(k.rows[0]!.reference.tool, 'web');   // v6.9.1 s1 (rule 19): the reference's tool is named as the student calls it
  // a keep that fails is a failed case, not a stop
  const bad = await runLesson(lesson(2), { seat: stubSeat().seat, keep: async () => { throw new Error('launcher down'); }, now: () => T0 });
  assert.deepEqual(bad, { done: 2, total: 2, kept: 0, failed: 2 });
  resetPaidBrainForTests();
});
await provesAsync({ ...C, id: 'v6888.s8.m2.runLesson_stops_on_abort_before_the_next_case_and_keeps_nothing_of_the_one_stopped', sourceRef: 'teacher/lesson.ts runLesson (signal)' }, async () => {
  pickModel();
  // aborted before the first case
  const pre = new AbortController(); pre.abort(); const k0 = keeper(), s0 = stubSeat();
  assert.deepEqual(await runLesson(lesson(3), { seat: s0.seat, keep: k0.keep, signal: pre.signal }), { done: 0, total: 3, kept: 0, failed: 0 }); assert.equal(s0.seen.paid.length, 0, 'not one paid call'); assert.deepEqual(k0.rows, []);
  // stopped while the third is being asked: two kept, the third not
  const ctl = new AbortController(), k = keeper(), s = stubSeat({ onPaid: (_t, _c, n) => { if (n === 3) ctl.abort(); return 'Paid answer.'; } });
  const p = await runLesson(lesson(6), { seat: s.seat, keep: k.keep, signal: ctl.signal, now: () => T0 });
  assert.deepEqual(p, { done: 2, total: 6, kept: 2, failed: 0 }); assert.equal(s.seen.paid.length, 3, 'the third was asked, never the fourth'); assert.deepEqual(k.rows.map(r => r.askedTurnId), ['u0', 'u1']);
  assert.equal(s.seen.paid[0]!.ctx.signal, ctl.signal, 'the lesson\'s signal goes to the paid call');
  // stopped from the progress callback after the first: the next is never asked
  const ctl2 = new AbortController(), k2 = keeper(), s2 = stubSeat();
  const p2 = await runLesson(lesson(4), { seat: s2.seat, keep: k2.keep, signal: ctl2.signal, onProgress: x => { if (x.done === 1) ctl2.abort(); } });
  assert.deepEqual([p2.done, p2.kept], [1, 1]); assert.equal(s2.seen.paid.length, 1);
  // a throw that is the abort ends it and is not a failure
  const ctl3 = new AbortController(), s3 = stubSeat({ onPaid: () => { ctl3.abort(); throw Object.assign(new Error('aborted'), { name: 'AbortError' }); } });
  assert.deepEqual(await runLesson(lesson(3), { seat: s3.seat, keep: keeper().keep, signal: ctl3.signal }), { done: 0, total: 3, kept: 0, failed: 0 });
  resetPaidBrainForTests();
});
await provesAsync({ ...C, id: 'v6888.s8.m2.runLesson_asks_at_most_ten_and_nothing_without_a_seat_or_a_chosen_paid_model', sourceRef: 'teacher/lesson.ts runLesson (LESSON_MAX_CASES, seat, model)' }, async () => {
  pickModel(); const k = keeper(), s = stubSeat();
  assert.deepEqual(await runLesson(lesson(14), { seat: s.seat, keep: k.keep, now: () => T0 }), { done: 10, total: 10, kept: 10, failed: 0 }); assert.equal(s.seen.paid.length, 10); assert.equal(k.rows.length, 10);
  const none = keeper(); assert.deepEqual(await runLesson(lesson(3), { seat: null, keep: none.keep }), { done: 0, total: 3, kept: 0, failed: 0 }); assert.deepEqual(none.rows, []);
  assert.equal(teacherSeat(), null, 'the page registers its seat; none is registered here'); setTeacherSeat(s.seat as never); const viaPage = keeper();
  assert.equal((await runLesson(lesson(1), { keep: viaPage.keep, now: () => T0 })).kept, 1, 'the registered seat is the default'); setTeacherSeat(null); assert.equal(teacherSeat(), null);
  resetPaidBrainForTests();   // no model chosen now
  const noModel = stubSeat(); assert.deepEqual(await runLesson(lesson(2), { seat: noModel.seat, keep: keeper().keep }), { done: 0, total: 2, kept: 0, failed: 0 }); assert.equal(noModel.seen.paid.length, 0, 'no paid call without a chosen model');
  assert.deepEqual(historyOf({ ...lesson(1)[0]!, history: [] }), []);
});

/* ── N3: the paid spend row ── */
await provesAsync({ ...C, id: 'v6888.s8.m2.paidGenerate_notes_a_lesson_spend_row_with_no_conversation_when_spendAs_is_lesson_and_an_answer_row_otherwise', sourceRef: 'brains/paidBrain.ts paidGenerate (noteSpend what, conversation); brains/paidSpend.ts PaidSpendRow.what' }, async () => {
  const model = pickModel(); localStorage.removeItem('locai:tai:paid-spend:v1');
  const engines = { claude: (async (_k: string, _t: unknown, _o: unknown, onChunk: (t: string) => void, _x: unknown, onUsage: (u: unknown) => void) => { onChunk('Made-up.'); onUsage({ inputTokens: 200, outputTokens: 60, cost: 0.0345 }); }) as never };
  const drain = async (res: Response) => { await res.text(); };
  const msgs = [{ role: 'system', content: 'Persona.' }, { role: 'user', content: 'A made-up question.' }] as never;
  await drain(await paidGenerate({ requestId: 'q1', messages: msgs, conversation: 'conv-1', spendAs: 'lesson' }, undefined, engines));
  await drain(await paidGenerate({ requestId: 'q2', messages: msgs, conversation: 'conv-1' }, undefined, engines));
  const rows = paidSpendRows(); assert.equal(rows.length, 2);
  assert.deepEqual([rows[0]!.what, rows[0]!.conversation, rows[0]!.model, rows[0]!.usd], ['lesson', null, model.id, 0.0345], 'a lesson: its own row, no conversation');
  assert.deepEqual([rows[1]!.what, rows[1]!.conversation], ['answer', 'conv-1'], 'a live answer: as before');
  resetPaidBrainForTests();
});
await provesAsync({ ...C, id: 'v6888.s8.m2.the_paid_transport_sends_spendAs_lesson_for_a_lesson_and_the_private_cloud_never_does', sourceRef: 'qwenResponder.ts body (paid && context.spendAs === lesson)' }, async () => {
  pickModel();
  const bodies: Array<Record<string, unknown>> = [];
  const paid = createQwenResponder({ transport: 'paid', paid: { generate: async (body: Record<string, unknown>) => { bodies.push(body); return new Response(`${JSON.stringify({ requestId: body.requestId, type: 'started', identity: paidIdentity(paidModelOf(paidChoice()!.model)!) })}\n${JSON.stringify({ requestId: body.requestId, type: 'text', text: 'Made-up.' })}\n${JSON.stringify({ requestId: body.requestId, type: 'completed' })}\n`, { status: 200 }); }, readiness: () => ({ ready: true, model: paidModelOf(paidChoice()!.model)! }) } } as never) as unknown as TaiResponder;
  const ctx = (o: Partial<TaiResponderContext> = {}) => ({ turnIndex: 1, origin: 'typed', currentTurnId: 'u1', sessionId: 's-lesson', history: [], signal: new AbortController().signal, ...o }) as TaiResponderContext;
  await paid.prepare?.(new AbortController().signal);
  await paid.respond('A made-up question.', ctx({ spendAs: 'lesson' })); await paid.respond('A made-up question.', ctx());
  assert.equal(bodies[0]!.spendAs, 'lesson'); assert.ok(!('spendAs' in bodies[1]!), 'an ordinary paid turn sends none');
  // the private cloud's launcher body never carries it, even when a context says so
  const sent: Array<Record<string, any>> = [];
  const nd = (id: string, ...lines: Array<Record<string, unknown>>) => lines.map(l => JSON.stringify({ requestId: id, ...l })).join('\n') + '\n';
  const fetchImpl = (async (url: string, init?: RequestInit) => { if (String(url).endsWith('/status')) return new Response(JSON.stringify({ state: 'ready', pccCheck: { available: true } })); const b = JSON.parse(String(init?.body)); sent.push(b);
    return new Response(nd(b.requestId, { type: 'started', identity: PCC_IDENTITY }, { type: 'text', text: 'Made-up.' }, { type: 'completed' }), { status: 200 }); }) as typeof fetch;
  const pcc = createQwenResponder({ transport: 'pcc', fetchImpl, pollMs: 1 } as never) as unknown as TaiResponder;
  await pcc.prepare?.(new AbortController().signal); await pcc.respond('A made-up question.', ctx({ spendAs: 'lesson' }));
  assert.equal(sent.length, 1); assert.ok(!('spendAs' in sent[0]!), 'the private cloud has no spend row to tag'); assert.equal(sent[0]!.conversation, 's-lesson', 'its own conversation tag is as before');
  resetPaidBrainForTests();
});

/* ── R5: his pills ── */
proves({ ...C, id: 'v6888.s8.r5.his_old_switch_off_carries_over_as_every_kind_on_the_deep_brain_and_the_read_is_not_asked', sourceRef: 'router/commandRead.ts storedKinds (OLD_SWITCH_KEY), commandReadNow' }, () => {
  assert.deepEqual(startedKinds, [], 'the old switch kept as "off" at start: no kind on this Mac'); assert.equal(startedRead, null, 'commandReadNow() is null with no kind on');
  assert.equal(cr.commandKindsNow().length, 0); assert.equal(cr.commandReadNow(), null);
});
proves({ ...C, id: 'v6888.s8.r5.the_default_is_the_six_live_kinds_and_any_kind_on_reads_with_simple', sourceRef: 'router/commandRead.ts LIVE_COMMAND_KINDS, ALL_READ_KINDS, resetCommandKindsForTests, commandReadNow' }, () => {
  try {
    // v6.9.1 s1 (rule 19, Gate C): the default is no kind on this Mac, so the on-device read is off until he turns a kind on.
    cr.resetCommandKindsForTests(); assert.deepEqual([...cr.commandKindsNow()], [...cr.LIVE_COMMAND_KINDS], 'the default: the kinds Ty ruled live'); assert.deepEqual([...cr.LIVE_COMMAND_KINDS], [], 'none'); assert.equal(cr.commandReadNow(), null);
    assert.deepEqual([...cr.ALL_READ_KINDS], ['open_app', 'media', 'play', 'timer', 'shortcut', 'browser', 'calendar_event', 'reminder'], 'a pill for each of the eight kinds'); assert.equal(cr.ALL_READ_KINDS.length, 8);
    assert.ok(Object.isFrozen(cr.ALL_READ_KINDS)); assert.deepEqual(cr.ALL_READ_KINDS.filter(k => !cr.LIVE_COMMAND_KINDS.includes(k)), [...cr.ALL_READ_KINDS], 'every kind starts on the deep brain (v6.9.1 s1)');
    cr.resetCommandKindsForTests(['media']); assert.equal(cr.commandReadNow(), 'simple', 'one kind on is enough'); cr.resetCommandKindsForTests([]); assert.equal(cr.commandReadNow(), null);
    const r = cr.commandKindsRevision(); cr.resetCommandKindsForTests(); assert.ok(cr.commandKindsRevision() > r, 'a reset is a new revision');
  } finally { cr.resetCommandKindsForTests(); }
});
proves({ ...C, id: 'v6888.s8.r5.setCommandKind_keeps_the_pill_on_this_mac_in_the_kinds_order_and_tells_its_listeners', sourceRef: 'router/commandRead.ts setCommandKind, subscribeCommandKinds, commandKindsRevision' }, () => {
  const KEY = 'locai.tai.commandReadKinds.v2';   // v6.9.1 s1 (rule 19): the old key is not read
  const heard: number[] = [], off = cr.subscribeCommandKinds(() => heard.push(cr.commandKindsRevision()));
  try {
    cr.resetCommandKindsForTests([]); localStorage.removeItem(KEY); heard.length = 0;
    cr.setCommandKind('timer', true); cr.setCommandKind('open_app', true); cr.setCommandKind('media', true);
    assert.deepEqual([...cr.commandKindsNow()], ['open_app', 'media', 'timer'], 'always in the eight kinds\' own order, whatever the order he pressed'); assert.deepEqual(JSON.parse(localStorage.getItem(KEY)!), ['open_app', 'media', 'timer'], 'kept on this Mac');
    assert.equal(heard.length, 3, 'one notice for each press'); assert.ok(heard[1]! > heard[0]! && heard[2]! > heard[1]!, 'each a new revision'); assert.equal(cr.commandReadNow(), 'simple');
    cr.setCommandKind('timer', false); assert.deepEqual([...cr.commandKindsNow()], ['open_app', 'media']); assert.deepEqual(JSON.parse(localStorage.getItem(KEY)!), ['open_app', 'media']);
    cr.setCommandKind('media', true); assert.deepEqual([...cr.commandKindsNow()], ['open_app', 'media'], 'on again is still on, once');
    cr.setCommandKind('nonsense' as never, true); assert.deepEqual([...cr.commandKindsNow()], ['open_app', 'media'], 'a kind that is not one is ignored'); assert.equal(heard.length, 5, 'and it notifies nobody');
    cr.setCommandKind('open_app', false); cr.setCommandKind('media', false); assert.equal(cr.commandReadNow(), null, 'every pill on the deep brain: not read'); assert.deepEqual(JSON.parse(localStorage.getItem(KEY)!), []);
    const n = heard.length; off(); cr.setCommandKind('play', true); assert.equal(heard.length, n, 'a listener that left is not told');
    // a listener that throws never breaks the pill
    const bad = cr.subscribeCommandKinds(() => { throw new Error('bad listener'); }); cr.setCommandKind('play', false); assert.ok(!cr.commandKindsNow().includes('play')); bad();
  } finally { off(); cr.resetCommandKindsForTests(); localStorage.removeItem(KEY); }
});

/* ── R3: the Health line ── */
const week = (byKind: Record<string, Partial<Record<'right' | 'wrong' | 'falseStarts' | 'missed', number>>>, none = { n: 0, falseStarts: 0 }, sentences = 0) => ({ sentences, none, byKind: Object.fromEntries(Object.entries(byKind).map(([k, v]) => [k, { right: 0, wrong: 0, falseStarts: 0, missed: 0, ...v }])), refusals: {}, stray: 0 });
proves({ ...C, id: 'v6888.s8.r3.readScoreLine_says_the_weeks_numbers_per_kind_and_which_kinds_are_on_this_mac', sourceRef: 'components/MacReadScore.tsx readScoreLine' }, () => {
  assert.equal(readScoreLine(null, []), 'Mac commands read on this Mac: none of your sentences scored this week yet. Every kind goes to the deep brain.');
  assert.equal(readScoreLine(week({}), ['timer']), 'Mac commands read on this Mac: none of your sentences scored this week yet. On this Mac: Timers.', 'a week of zero sentences');
  const w = week({ timer: { right: 9, wrong: 1 }, play: { right: 3, falseStarts: 2 }, media: { missed: 1 }, open_app: {} }, { n: 14, falseStarts: 2 }, 30);
  assert.equal(readScoreLine(w, ['timer', 'play']),
    'Mac commands read on this Mac, on 30 of your sentences this week: Timers 9 right, 1 wrong; Play something you name 3 right, 2 false starts; Play, pause or skip 0 right, 1 missed; 14 that must not act, 2 acted on. On this Mac: Timers, Play something you name.');
  assert.match(readScoreLine(week({ timer: { right: 1, falseStarts: 1 } }, { n: 1, falseStarts: 1 }, 2), []), /Timers 1 right, 1 false start; 1 that must not act, 1 acted on\. Every kind goes to the deep brain\.$/, 'one false start: singular');
  assert.match(readScoreLine(week({}, { n: 5, falseStarts: 0 }, 5), ['media', 'shortcut']), /: no command; 5 that must not act, 0 acted on\. On this Mac: Play, pause or skip, Your shortcuts\.$/, 'sentences that all must not act: no command');
  assert.ok(!/zephyr/.test(readScoreLine(w, ['timer'])), 'numbers and kinds only');
});

finishEvidenceSuite('v6.8.8.8 session 8 Gate M2 and R (tests/ side): lessonUsd, lessonLine, replayMissCases, lessonCases, runLesson, the lesson spend row and the paid transport\'s spendAs, his per-kind command pills and the Health line');
