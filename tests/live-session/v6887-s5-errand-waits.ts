// v6.8.8.7 session 5, Gate F4: an errand's question waits in its conversation and takes a turn only when the turn's own reading
// says it answers it. Real errands/errand.ts over the real launcher store (scripts/tai-standing/errands.mjs on a temp dir) with
// stubbed sources and a stubbed Apple decision, the real createHybridBrain and createTypedRouter with fake Apple, fake deep seat
// and fake facts, the real deep seat and runDeepTool with fake brains, and the real replay's run with fake deps. Made-up trip,
// fixed clock (every `now` is passed in); no network, no model. $0.
// Proves: a question waiting in conversation A is not offered to the router, the deep seat or its tools in conversation B;
// a turn whose facts say answers_errand: false goes on as any turn and the question still waits; answers_errand: true runs
// revise and takes the turn (the question is then spent); a reading that cannot use the turn leaves the question waiting;
// under deep brain first the deep seat is given the question only while one waits, in the one errand tool's description (v6.9 s6:
// `answer_errand` is no longer offered beside `start_errand`; a call to it from an old record still runs); answer_errand through
// runDeepTool revises the errand, and when revise returns nothing the turn is answered by the seat; the replay's finally
// withdraws its errands and clears the question when its run throws or is stopped; the line she says after a re-read names
// each source and each finding once.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { mkdtempSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { startErrand, reviseErrand, errandQuestion, followsErrand, clearErrandQuestions, foundLine, resetErrandsForTests, errandHooks, type ErrandDeps } from '../../src/utils/tai/errands/errand';
import { newTripErrand } from '../../src/utils/tai/errands/record';
import { createErrandStore } from '../../scripts/tai-standing/errands.mjs';
import type { Errand } from '../../src/utils/tai/standing/client';
import { createHybridBrain } from '../../src/utils/tai/brains/hybridBrain';
import { createTypedRouter, type Decide, type Facts } from '../../src/utils/tai/router/router';
import { setArrangementForRun } from '../../src/utils/tai/router/intents';
import { createDeepSeat } from '../../src/utils/tai/brains/deepSeat';
import { runDeepTool, type DeepToolCall, type DeepToolDeps } from '../../src/utils/tai/turn/deepTools';
// v6.9.1 s1 (rule 19): the one list and its one rule (turn/tools.ts spineTools, spineRule); the errand tool is `errand`.
import { spineTools, errandTool, errandWaitsNote, spineRule, type TurnTool } from '../../src/utils/tai/turn/tools';
import { sentBody } from '../support/sentBody';
import { runConversationReplay } from '../../src/utils/tai/telemetry/replay';
import { REPLAY_SCRIPT } from '../../src/utils/tai/telemetry/speedScript';
import type { TaiResponder, TaiResponderContext } from '../../src/utils/tai/responder';
import type { TaiTurnV1 } from '../../src/utils/tai/sessionProtocol';
import { proves, provesAsync, finishEvidenceSuite } from '../support/evidence';
// v6.8.8.8 s3 (A0): the private cloud is live on deep brain first with its tools, so this test (about the on-device decision and the
// split arrangement, with the deep brain's tools off) holds that arrangement, the replay's "On-device decision first".
const SPLIT = { arrangement: 'split' as const, deepTools: false };
setArrangementForRun(SPLIT);

const C = { claim: undefined as never, evidence: 'production-behavior' as const };
const NOW = new Date(2026, 11, 6, 12).getTime(), T0 = 1_700_000_000_000;
const at = (y: number, m: number, d: number, h = 9) => new Date(y, m - 1, d, h).toISOString();
const TRIP = { eventId: 'ev-flight', title: 'Flight to Chicago', start: at(2026, 12, 11), end: at(2026, 12, 13, 18), allDay: false, calendar: 'Home', location: 'O Hare' };
const ctx = (conv: string, turn: string, extra: Record<string, unknown> = {}, routes: Array<Record<string, any>> = []) => ({ turnIndex: 2, sessionId: conv, currentTurnId: turn, history: [], origin: 'typed', onRoute: (r: never) => { routes.push(r); }, onText: () => {}, ...extra }) as unknown as TaiResponderContext;
const user = (id: string, text = 'x') => ({ id, role: 'user', source: 'typed', recognizedOn: 'none', text, status: 'final', startedAt: 1, updatedAt: 1, revisions: 0 }) as unknown as TaiTurnV1;

/** A real errand store behind stubbed sources; the errand read of one answer is the `answer` it is given. */
function world(answer: () => Record<string, unknown> | null = () => null) {
  const store = createErrandStore({ dir: mkdtempSync(join(tmpdir(), 'locai-errand-waits-')), now: () => T0 });
  const calls = { decide: 0, closes: [] as string[] };
  const deps: ErrandDeps = {
    now: () => NOW, sources: async () => ({ calendar: true, mail: false, spotlight: false, shelf: [] }),
    calendar: async () => [TRIP] as never, mail: async () => [] as never, shelf: async () => [] as never, spotlight: async () => [] as never,
    decide: async (_p, _i, schema) => { calls.decide++; return schema.name === 'TaiErrandReply' ? answer() : { goal: 'Find my Chicago trip', needs_trip: true, place: 'Chicago' }; },
    list: async () => ({ errands: store.list() as never }),
    save: (async (e: Errand, base?: number) => { const r = store.save({ errand: e, ...(base != null ? { baseRev: base } : {}) }); if (!r.ok) throw Object.assign(new Error(r.error), { code: `http-${r.code}` }); return { ok: true, errand: r.errand }; }) as never,
    close: (async (id: string, outcome: string, by: string) => { calls.closes.push(id); const r = store.close(id, outcome, by); if (!r.ok) throw Object.assign(new Error(r.error), { code: `http-${r.code}` }); return { ok: true, errand: r.errand }; }) as never,
  };
  return { store, deps, calls };
}
const BASE = { intent: 'quick-fact', fast_lane_ok: true, needs_fresh_information: false, reasoning_depth: 'light', needs_frontier: false };
const CONFIRM = { about_errand: true, answer: 'confirm', destination: '', leaves: '', returns: '' };

/** The hybrid brain over real errand functions (the hooks the page uses, with this world's deps) and a fake deep seat. */
function brain(w: ReturnType<typeof world>, facts: Record<string, unknown>) {
  const seen = { apple: 0, qwen: 0, decide: 0, extras: [] as Array<readonly unknown[]>, qwenCtx: [] as TaiResponderContext[], revise: [] as string[] };
  const decide: Decide = (async () => { seen.decide++; return { values: BASE, ms: 1 }; }) as unknown as Decide;
  const factsAsk: Facts = (async (_p: string, _s?: AbortSignal, _e?: unknown, extra: readonly unknown[] = []) => { seen.extras.push(extra); return { values: { request: 'none', ...facts }, ms: 1 }; }) as Facts;
  const apple = { prepare: async () => {}, prewarm: async () => {}, close: async () => {}, offeredToolNames: () => [], summarize: async () => ({ summary: '', ms: 0 }), lastReplyRef: () => ({ id: 'r' }), discardReply: () => {},
    respond: async (_t: string, c: TaiResponderContext) => { seen.apple++; c.onText?.('Apple answers.'); return 'Apple answers.'; } };
  const qwen = { source: 'qwen-local', label: 'q', streaming: true, model: { requested: 'q', resolved: 'q' }, prepare: async () => {},
    respond: async (_t: string, c: TaiResponderContext) => { seen.qwen++; seen.qwenCtx.push(c); c.onText?.('Deep answers.'); return 'Deep answers.'; } };
  const errand = { follows: (c: TaiResponderContext) => followsErrand(c, NOW), question: (c: TaiResponderContext) => errandQuestion(c, NOW),
    revise: async (t: string, c: TaiResponderContext) => { seen.revise.push(t); return reviseErrand(t, c, w.deps); }, start: async () => null };
  const hybrid = createHybridBrain({ qwen: qwen as never, apple: apple as never, route: createTypedRouter({ decide, facts: factsAsk, rules: async () => ({ rules: [] }) as never, record: () => {} }), hub: null,
    localBrain: (() => ({ preference: 'automatic', windowBasis: 'runtime-reported' })) as never, qwenHeadStart: () => false, assists: false, decisionHoldMs: 0, lateDecisionCapMs: 0, errand, deepFirstReady: async () => true } as never);
  let n = 0;
  return { seen, ready: () => hybrid.prepare!(new AbortController().signal),
    ask: async (conv: string, text: string, history: TaiTurnV1[] = []) => { n++; const routes: Array<Record<string, any>> = [];
      const out = await (hybrid as unknown as TaiResponder).respond(text, ctx(conv, `u-${n}`, { history }, routes)); return { out, routes }; } };
}
const ASKED_ON = 'a-1';
async function waiting(w: ReturnType<typeof world>, conv = 'conv-A') { resetErrandsForTests(); await startErrand('Find my Chicago trip', ctx(conv, ASKED_ON), w.deps); }
const asks = (e: readonly unknown[]) => e.find((f: any) => f.name === 'answers_errand') as { kind: string; description: string } | undefined;

await provesAsync({ ...C, id: 'v6887.s5.f4.a_question_waiting_in_one_conversation_is_not_offered_or_taken_in_another', sourceRef: 'errands/errand.ts errandQuestion, followsErrand (sessionId); brains/hybridBrain.ts errandQ → router state' }, async () => {
  const w = world(() => CONFIRM); await waiting(w);
  const line = errandQuestion(ctx('conv-A', 'a-2'), NOW); assert.match(line!, /Chicago/, 'conversation A sees her question');
  assert.equal(errandQuestion(ctx('conv-B', 'b-1'), NOW), null, 'conversation B does not'); assert.equal(followsErrand(ctx('conv-B', 'b-1'), NOW), false);
  assert.equal(errandQuestion(ctx('conv-A', ASKED_ON), NOW), null, 'nor the turn she asked it on');
  const r = brain(w, { answers_errand: true }); await r.ready();
  const b = await r.ask('conv-B', 'Actually Saturday'); assert.equal(b.out, 'Apple answers.', 'in B the turn goes on as any turn, even when the facts (wrongly) say true');
  assert.equal(asks(r.seen.extras[0]!), undefined, 'the facts call in B has no answers_errand field'); assert.deepEqual(r.seen.revise, [], 'revise is never called for B');
  assert.equal((w.store.list()[0] as Errand).state, 'asking', 'the errand is untouched');
  const a = await r.ask('conv-A', 'Actually Saturday'); assert.equal(a.out.startsWith('Got it'), true, 'in A the same words take the turn');
  const f = asks(r.seen.extras[1]!)!; assert.ok(f && f.kind === 'boolean' && f.description.includes('Chicago'), 'the facts call in A carried the field, with her question as data');
  assert.deepEqual(r.seen.revise, ['Actually Saturday']);
});

await provesAsync({ ...C, id: 'v6887.s5.f4.answers_errand_false_goes_on_and_the_question_still_waits_true_takes_the_turn', sourceRef: 'brains/hybridBrain.ts decision.answersErrand → errands.revise; router/router.ts answers_errand' }, async () => {
  const w = world(() => CONFIRM); await waiting(w); const rev0 = (w.store.list()[0] as Errand).rev;
  const no = brain(w, { answers_errand: false }); await no.ready();
  const t = await no.ask('conv-A', 'What is the weather like?'); assert.equal(t.out, 'Apple answers.'); assert.deepEqual(no.seen.revise, [], 'the facts said it does not answer: revise is not asked');
  assert.ok(asks(no.seen.extras[0]!), 'the field was asked'); assert.match(errandQuestion(ctx('conv-A', 'a-9'), NOW)!, /Chicago/, 'the question still waits'); assert.equal((w.store.list()[0] as Errand).rev, rev0, 'nothing was saved');
  const absent = brain(w, {}); await absent.ready(); assert.equal((await absent.ask('conv-A', 'What is the weather like?')).out, 'Apple answers.', 'no answers_errand value at all is not an answer');
  assert.ok(errandQuestion(ctx('conv-A', 'a-9'), NOW), 'still waiting');
  // a facts value that is not exactly true is not an answer either
  for (const odd of ['true', 1, 'yes']) { const r = brain(w, { answers_errand: odd }); await r.ready(); assert.equal((await r.ask('conv-A', 'What is the weather like?')).out, 'Apple answers.', `${JSON.stringify(odd)} is not true`); }
  const yes = brain(w, { answers_errand: true }); await yes.ready();
  const done = await yes.ask('conv-A', 'Yes, that is right.'); assert.match(done.out, /^Got it: Chicago/, 'revise ran and its line took the turn'); assert.ok(!done.out.includes('Apple answers'), 'Apple\'s head start is dropped: its words are not the reply');
  assert.equal(errandQuestion(ctx('conv-A', 'a-10'), NOW), null, 'the question is spent once it is answered'); assert.equal((w.store.list()[0] as Errand).state, 'ready');
  assert.ok(done.routes.some(x => x.errand?.state === 'ready'), 'the route records the errand');
});

await provesAsync({ ...C, id: 'v6887.s5.f4.a_reading_that_cannot_use_the_turn_leaves_the_question_waiting', sourceRef: 'errands/errand.ts reviseErrand, reviseBooking (null keeps the question)' }, async () => {
  for (const unusable of [null, { about_errand: false, answer: 'confirm' }, { about_errand: true, answer: 'none' }, { about_errand: true, answer: 'bogus' }]) {
    const w = world(() => unusable as never); await waiting(w); const rev0 = (w.store.list()[0] as Errand).rev;
    const r = brain(w, { answers_errand: true }); await r.ready();
    assert.equal((await r.ask('conv-A', 'Hmm, maybe.')).out, 'Apple answers.', `${JSON.stringify(unusable)}: the turn goes on`);
    assert.equal(r.seen.revise.length, 1, 'revise was asked once'); assert.match(errandQuestion(ctx('conv-A', 'a-9'), NOW)!, /Chicago/, 'the question keeps waiting'); assert.equal((w.store.list()[0] as Errand).rev, rev0);
  }
  // the day he gave cannot be read: she asks again, and that new question waits
  const w = world(() => ({ about_errand: true, answer: 'change', destination: '', leaves: 'whenever works', returns: '' })); await waiting(w);
  const line = await reviseErrand('whenever works', ctx('conv-A', 'a-2'), w.deps); assert.match(line!, /^Which day is that\?/); assert.match(errandQuestion(ctx('conv-A', 'a-3'), NOW)!, /^Which day is that\?/, 'her new question waits for the next turn');
  assert.equal(errandQuestion(ctx('conv-B', 'b-3'), NOW), null, 'and only in this conversation');
});

await provesAsync({ ...C, id: 'v6887.s5.f4.under_deep_brain_first_the_question_is_given_in_the_turns_note_only_while_one_waits', sourceRef: 'brains/hybridBrain.ts deep-first (context.errandQuestion), brains/deepSeat.ts defaultTools, turn/tools.ts errandTool, errandWaitsNote; qwenResponder.ts qwenTurnNote' }, async () => {
  try {
    setArrangementForRun({ arrangement: 'deep-first', deepTools: true });
    const w = world(() => CONFIRM); await waiting(w);
    const r = brain(w, {}); await r.ready();
    await r.ask('conv-A', 'Why is my mix muddy in the low mids?'); await r.ask('conv-B', 'Why is my mix muddy in the low mids?');
    assert.equal(r.seen.decide, 0, 'the router was never asked'); assert.match(String((r.seen.qwenCtx[0] as { errandQuestion?: string }).errandQuestion), /Chicago/, 'conversation A: the deep seat is given the question');
    assert.equal((r.seen.qwenCtx[1] as { errandQuestion?: string }).errandQuestion, undefined, 'conversation B: nothing');
    // the seat's tool list, the default one and the host's
    const seatTools = (c: Record<string, unknown>, toolList?: (c?: TaiResponderContext) => TurnTool[]) => {
      const got: TurnTool[][] = [];
      const pcc = { source: 'qwen-local', label: 'pcc', streaming: true, model: { requested: 'p', resolved: 'p' }, prepare: async () => {}, availability: async () => ({ available: true }), close: async () => {},
        respond: async (_t: string, x: TaiResponderContext) => { got.push([...(x.turnTools?.tools ?? [])] as TurnTool[]); return 'ok'; } } as unknown as TaiResponder;
      const other = { source: 'qwen-local', label: 'o', streaming: true, model: { requested: 'o', resolved: 'o' }, prepare: async () => {}, respond: async () => 'other' } as unknown as TaiResponder;
      const seat = createDeepSeat({ pcc, qwen: other, apple: other, setting: () => 'pcc', fallback: () => 'ask', limit: async () => null, cloudAllowed: () => true, offer: () => {}, tools: () => true, runTool: (async () => 'x') as never, ...(toolList ? { toolList } : {}) } as never);
      return seat.respond('Why is my mix muddy?', { onText: () => {}, onRoute: () => {}, signal: new AbortController().signal, ...c } as unknown as TaiResponderContext).then(() => got[0]!);
    };
    const ONE_LIST = spineTools().map(t => t.function.name);   // v6.9.1 s1 (rule 19): the one list, as a brain is given it by default
    // v6.9 s7 (A1): the tool list is the very same whether one waits or not; the question rides only in the turn's note.
    const Q = 'Which day do you leave?';
    const names = (l: TurnTool[]) => l.map(t => t.function.name);
    const idle = await seatTools({}), busy = await seatTools({ errandQuestion: Q });
    assert.deepEqual(names(idle), ONE_LIST, 'no question: the one list'); assert.deepEqual(busy, idle, 'a question waits: the same list, byte for byte');
    const host = () => spineTools();
    assert.deepEqual(await seatTools({ errandQuestion: Q }, host), await seatTools({}, host));
    const rule = spineRule(), sent = (c: Record<string, unknown>) => sentBody({ turnTools: { tools: idle, rule, onCall: () => {} }, ...c });
    const with_ = await sent({ errandQuestion: Q }), without = await sent({});
    assert.deepEqual(with_.tools, without.tools, 'the request offers the same tools');
    assert.ok(String(with_.messages.at(-1)!.content).includes(errandWaitsNote({ question: Q })), 'the question is in the turn\'s note');
    assert.ok(!JSON.stringify([with_.tools, with_.messages.slice(0, -1)]).includes(Q), 'and nowhere before it');
    assert.ok(!JSON.stringify(without).includes(Q)); assert.ok(!names(busy).includes('answer_errand'));
    const plain = spineTools().find(t => t.function.name === 'errand'); assert.equal(errandTool(), plain); assert.equal(busy.find(t => t.function.name === 'errand'), plain);
  } finally { setArrangementForRun(SPLIT); }
});

await provesAsync({ ...C, id: 'v6887.s5.f4.runDeepTool_answer_errand_revises_the_errand_and_falls_back_to_the_seat_when_it_cannot', sourceRef: 'turn/deepTools.ts runDeepTool case answer_errand (deps.reviseErrand)' }, async () => {
  const seatCtx: TaiResponderContext[] = [], said: string[] = [], routes: Array<Record<string, any>> = [], revised: string[] = [];
  const seat = { source: 'qwen-local', label: 'seat', streaming: true, model: { requested: 's', resolved: 's' }, respond: async (_t: string, c: TaiResponderContext) => { seatCtx.push(c); return 'The seat answers.'; } } as unknown as TaiResponder;
  const context = { sessionId: 'conv-A', currentTurnId: 'a-2', onRoute: (r: Record<string, any>) => routes.push(r), onText: (t: string) => said.push(t) } as unknown as TaiResponderContext;
  const call: DeepToolCall = { id: 'c1', name: 'answer_errand', arguments: '{}' };
  const run = (revise: DeepToolDeps['reviseErrand'], words = '') => runDeepTool({ text: 'Saturday.', words, calls: [call], context, seat, deps: { reviseErrand: async (t, c) => { revised.push(t); return revise!(t, c); } } });
  assert.equal(await run(async () => 'Got it: Chicago.'), 'Got it: Chicago.', 'the errand\'s line is the reply'); assert.deepEqual(revised, ['Saturday.']); assert.deepEqual(said, ['Got it: Chicago.'], 'and it is said'); assert.equal(seatCtx.length, 0, 'the seat is not asked');
  assert.ok(routes.some(r => r.deepTool?.ran === 'answer_errand'), 'the route records the tool');
  assert.equal(await run(async () => 'Got it: Chicago.', 'Sure.'), 'Sure. Got it: Chicago.', 'her words come first');
  seatCtx.length = 0; assert.equal(await run(async () => null), 'The seat answers.', 'revise returned nothing: the turn is answered as any turn by the seat'); assert.equal(seatCtx.length, 1); assert.equal(seatCtx[0]!.turnTools, undefined, 'without tools');
  assert.equal(await run(async () => null, 'Her own words.'), 'Her own words.', 'with her words, those'); assert.equal(seatCtx.length, 1, 'no second seat call');
  seatCtx.length = 0; assert.equal(await run(async () => { throw new Error('store down'); }), 'The seat answers.', 'a throwing revise is nothing'); assert.equal(seatCtx.length, 1);
  // through the real errand hooks: a waiting question is revised, with none the seat answers
  const w = world(() => CONFIRM); await waiting(w);
  const real = await runDeepTool({ text: 'Yes.', words: '', calls: [call], context: ctx('conv-A', 'a-2'), seat, deps: { reviseErrand: (t, c) => reviseErrand(t, c, w.deps) } }); assert.match(real, /^Got it: Chicago/);
  resetErrandsForTests(); assert.equal(await runDeepTool({ text: 'Yes.', words: '', calls: [call], context: ctx('conv-A', 'a-3'), seat, deps: { reviseErrand: (t, c) => errandHooks.revise(t, c) } }).catch(() => 'threw'), 'The seat answers.', 'nothing waits: the page\'s revise has nothing to read');
});

await provesAsync({ ...C, id: 'v6887.s5.f4.the_replays_finally_withdraws_its_errands_and_clears_the_question_even_when_the_run_throws', sourceRef: 'telemetry/replay.ts runConversationReplay finally (closeErrand, clearErrandQuestions)' }, async () => {
  const SINCE = 1_000_000, errandTurn = REPLAY_SCRIPT.find(t => /errand|book|trip/i.test(t.text)) ?? REPLAY_SCRIPT[0]!;
  const rec = (at: number, id: string) => ({ at, text: { prompt: errandTurn.text, response: 'Okay.' }, stages: {}, route: { errand: { id } } }) as never;
  for (const how of ['throws', 'stopped', 'finished'] as const) {
    const w = world(); await waiting(w); assert.ok(errandQuestion(ctx('conv-A', 'a-2'), NOW), `${how}: the premise: a question waits`);
    const closed: string[] = [], log: string[] = [];
    const deps = { now: () => SINCE, putRow: async () => undefined, flush: async () => { log.push('flush'); }, turns: async () => ({ turns: [rec(SINCE + 5, 'err-r1'), rec(SINCE + 6, 'err-r1'), rec(SINCE - 5, 'err-old')] }), closeErrand: async (id: string) => { closed.push(id); }, memories: async () => [], removeMemory: async () => true, ownerName: 'Madeup Person',
      run: (async () => { log.push('run'); if (how === 'throws') throw new Error('the run broke'); return { state: how, done: 3, total: 28 }; }) as never };
    const result = await runConversationReplay({ deps }).then(r => ({ r }), e => ({ e: String(e.message) }));
    if (how === 'throws') assert.equal((result as { e: string }).e, 'the run broke', 'the failure still reaches its caller'); else assert.equal((result as { r: { progress: { state: string } } }).r.progress.state, how);
    assert.deepEqual(closed, ['err-r1'], `${how}: the replay's own errand is withdrawn once, in the finally`); assert.deepEqual(log, ['run', 'flush'], `${how}: the telemetry was flushed after the run, before the errands were read`);
    assert.equal(errandQuestion(ctx('conv-A', 'a-3'), NOW), null, `${how}: no errand question waits for his next turn`);
  }
});

proves({ ...C, id: 'v6887.s5.f4.foundLine_says_each_source_and_each_finding_once', sourceRef: 'errands/errand.ts foundLine' }, () => {
  const base = newTripErrand({ goal: 'Find my Chicago trip', place: 'Chicago', now: NOW, id: 'errand-test0001' });
  const ev = (id: string, source: 'calendar' | 'mail', title: string) => ({ id, source, title, when: 'Fri, Dec 11', detail: '', at: NOW });
  const e: Errand = { ...base, evidence: [ev('e1', 'calendar', 'Flight to Chicago'), ev('e1', 'calendar', 'Flight to Chicago'), ev('e2', 'mail', 'Hotel in Chicago'), ev('e2', 'mail', 'Hotel in Chicago')],
    tried: [{ what: 'Mail', source: 'mail', outcome: 'not-approved' }, { what: 'Mail', source: 'mail', outcome: 'not-approved' }, { what: 'your files', source: 'spotlight', outcome: 'not-approved' }, { what: 'your files', source: 'spotlight', outcome: 'not-approved' }] as never };
  const line = foundLine(e), times = (s: string) => line.split(s).length - 1;
  assert.equal(times('Flight to Chicago'), 1, 'the calendar finding once'); assert.equal(times('Hotel in Chicago'), 1, 'the Mail finding once (the two rows are two findings, not four)');
  assert.equal(times("I didn't look in"), 1); assert.match(line, /I didn't look in Mail or your files, because those are off\./, 'each source left off is said once');
  const none: Errand = { ...base, evidence: [], tried: e.tried };
  assert.match(foundLine(none), /I didn't look in Mail or your files, because those are off\./, 'with no finding too'); assert.equal(foundLine(none).split('Mail').length - 1, 1);
  const one: Errand = { ...base, evidence: [], tried: [{ what: 'Mail', source: 'mail', outcome: 'not-approved' }, { what: 'Mail', source: 'mail', outcome: 'not-approved' }] as never };
  assert.match(foundLine(one), /I didn't look in Mail, because that is off\./, 'one source twice reads as one source (that is, not those are)');
  // different findings are all kept (up to the two she names)
  const two: Errand = { ...base, evidence: [ev('a', 'calendar', 'Flight out'), ev('a', 'calendar', 'Flight out'), ev('b', 'calendar', 'Flight back')], tried: [] };
  assert.equal(foundLine(two).split('Flight').length - 1, 2, 'two findings, each once: the second is not crowded out by the repeat'); assert.match(foundLine(two), /Flight out.*Flight back/);
});

finishEvidenceSuite('v6887-s5-errand-waits');
