// v6.8.8.8 session 8, Gate M (the teacher), the page's side, proved at the engines' seams after the app's real turn path.
// Real here: brains/deepSeat.ts createDeepSeat askPaid (calls `d.teacher` once after a paid answer, in the background), teacher/teacher.ts
// keepTeacherAsk (mayTeach, pccRequestFor), qwenResponder.ts createQwenResponder over both transports (the private cloud's fetch to
// /launcher/tai/pcc/generate, and the paid transport through brains/paidBrain.ts paidGenerate to its engine), the dry `requestOnly` seam,
// persona/qwenPrompt.ts (the habits layer), telemetry/client.ts learnedNow, and components/TaiDelivery.tsx changePitch.
// Stubbed: the private cloud's launcher fetch (it CAPTURES the body), the paid claude engine (it CAPTURES what it is handed), the tool's
// run (runTool), the teacher's keep (rows are collected, not posted). Made-up wording, a fixed clock, made-up keys. No Mac, no model,
// no network. $0.
// Proves: M5 with learned habits {deep: 'D-line', pcc: 'D-line + REF-line'} the private cloud's real /generate body carries REF-line and
// the paid engine's system prompt carries D-line and never REF-line; the dry request hands the same messages the real send carries
// (the time line aside), makes no fetch call at all, and leaves the next real request exactly as it would have been; keepTeacherAsk keeps
// nothing for a replay, a Mac tool call, a host read or a turn with nothing to say, and a row otherwise (askedTurnId = the turn, the
// reference tool the first call, request.tools the private cloud's tools); the deep seat calls d.teacher once after a paid answer,
// with the paid model's name, and not at all when it is absent; changePitch names the model and says only her private cloud uses it.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { createDeepSeat } from '../../src/utils/tai/brains/deepSeat';
import { createQwenResponder, PCC_IDENTITY } from '../../src/utils/tai/qwenResponder';
import { paidGenerate, paidReadiness, paidName, draftFor, setPaidChoice as choosePaidModel, setPaidKeysForTests, resetPaidBrainForTests, type PaidEngines } from '../../src/utils/tai/brains/paidBrain';
import { withheldOf } from '../../src/utils/tai/brains/paidSight';
// v6.9.1 s1 (rule 19): the full and short lists are gone; every deep brain is offered the one list (spineTools), and calls by its names.
import { spineTools } from '../../src/utils/tai/turn/tools';
import { setArrangementForRun } from '../../src/utils/tai/router/intents';
import { setLearnedForTests } from '../../src/utils/tai/telemetry/client';
import { keepTeacherAsk, mayTeach, isMacToolCall, type TeacherInput } from '../../src/utils/tai/teacher/teacher';
import { changePitch } from '../../src/components/TaiDelivery';
import { newTaiSession, reduceTaiSession, type TaiSessionEvent, type TaiTurnV1 } from '../../src/utils/tai/sessionProtocol';
import type { TaiResponder, TaiResponderContext } from '../../src/utils/tai/responder';
import type { SleepChange } from '../../src/utils/tai/sleep/client';
import { proves, provesAsync, finishEvidenceSuite } from '../support/evidence';
// v6.8.8.10 s5 (Z0.2, rule 19): the paid brain answers only while his Paid brain permission is on, so every choice here is made with it on.
import { setPaidBrainAllowed } from '../../src/utils/tai/brains/paidBrainPrefs';
const setPaidChoice: typeof choosePaidModel = c => { setPaidBrainAllowed(true); choosePaidModel(c); };

const C = { claim: undefined as never, evidence: 'production-behavior' as const };
const T0 = Date.UTC(2031, 0, 6, 9, 0, 0);   // a made-up fixed morning (never today)
const HABITS = { rev: 1, deep: '- D-line', apple: '', pcc: '- D-line\n- REF-line' };
const MODEL = 'made-up paid model';
const ASKED = 'Which is bigger, 17 times 23 or 400?';
const ANSWER = 'Seventeen times twenty-three is bigger than four hundred.';
setLearnedForTests({ lessons: null, fit: null, habits: HABITS });

const nd = (id: string, ...lines: Array<Record<string, unknown>>) => lines.map(l => JSON.stringify({ requestId: id, ...l })).join('\n') + '\n';
/** the private cloud's launcher: /status ready; /generate captures the body and answers a text. Counts every fetch. */
function pccLauncher() {
  const seen = { fetches: 0, generate: [] as Array<Record<string, any>> };
  const fetchImpl = (async (url: string, init?: RequestInit) => {
    seen.fetches++;
    if (String(url).endsWith('/status')) return new Response(JSON.stringify({ state: 'ready', pccCheck: { available: true } }));
    const body = JSON.parse(String(init?.body)); seen.generate.push(body);
    return new Response(nd(body.requestId, { type: 'started', identity: PCC_IDENTITY }, { type: 'text', text: 'Made-up private cloud answer.' }, { type: 'completed' }), { status: 200 });
  }) as typeof fetch;
  return { seen, responder: createQwenResponder({ transport: 'pcc', fetchImpl, pollMs: 1 } as never) as unknown as TaiResponder };
}
const userTurns = (text: string, sessionId = 's-m') => {
  let s = newTaiSession({ sessionId, mode: 'qwen-text', at: T0 });
  const fold = (e: Omit<TaiSessionEvent, 'epoch'>) => { s = reduceTaiSession(s, { ...e, epoch: s.epoch } as TaiSessionEvent); };
  fold({ type: 'session.connected', at: T0 }); fold({ type: 'user.typed', at: T0 + 1000, turnId: 'u1', text });
  return s.turns as TaiTurnV1[];
};
const ctxFor = (over: Partial<TaiResponderContext> = {}): TaiResponderContext => ({ turnIndex: 1, origin: 'typed', currentTurnId: 'u1', sessionId: 's-m', history: userTurns(ASKED), signal: new AbortController().signal, ...over } as TaiResponderContext);
/** the time line is built from the clock's minute: leave it out of a comparison */
const norm = (v: unknown) => JSON.stringify(v).replace(/Right now it is .*?Mac clock\./g, 'NOW.');
const sysOf = (messages: ReadonlyArray<any>) => String(messages.find(m => m.role === 'system')?.content ?? '');

/* ── M5: one way only ── */
await provesAsync({ ...C, id: 'v6888.s8.m5.the_private_clouds_real_generate_body_carries_the_reference_habit', sourceRef: 'qwenResponder.ts (pccHabits = learnedNow().habits.pcc); qwenPrompt.ts qwenSystemLayers' }, async () => {
  const { seen, responder } = pccLauncher();
  await responder.prepare!(new AbortController().signal);
  await responder.respond(ASKED, ctxFor());
  assert.equal(seen.generate.length, 1);
  const sys = sysOf(seen.generate[0]!.messages);
  assert.ok(sys.includes('D-line') && sys.includes('REF-line'), 'her private cloud reads the deep line and the reference line');
  assert.equal(sys.split('REF-line').length - 1, 1, 'once');
});

async function paidTurn(extra: Partial<Parameters<typeof createDeepSeat>[0]> = {}, scripted: { name: string; args: Record<string, unknown> } | null = null) {
  const claude = { system: [] as string[], turns: [] as unknown[] };
  const engines: PaidEngines = { claude: (async (_key: string, turns: unknown, opts: { systemPrompt?: string; onClientTool?: (n: string, a: Record<string, unknown>) => Promise<unknown> }, onChunk: (t: string) => void) => {
    claude.system.push(String(opts.systemPrompt ?? '')); claude.turns.push(JSON.parse(JSON.stringify(turns)));
    if (scripted && opts.onClientTool) { try { await opts.onClientTool(scripted.name, scripted.args); } catch { /* LocAI ends the paid turn at her tool call */ } return; }
    onChunk(ANSWER);
  }) as never };
  const launcher = pccLauncher();
  resetPaidBrainForTests(); setPaidKeysForTests(() => 'made-up-key'); setPaidChoice(draftFor('anthropic')); setArrangementForRun({ arrangement: 'deep-first', deepTools: true });
  try {
    const paid = createQwenResponder({ transport: 'paid', paid: { generate: (body, signal, onReceipt) => paidGenerate(body as never, signal, engines, onReceipt), readiness: paidReadiness } } as never) as unknown as TaiResponder;
    const qwen = { source: 'qwen-local', label: 'q', streaming: true, model: { requested: 'q', resolved: 'q' }, prepare: async () => {}, respond: async () => { throw new Error('Qwen is never the seat here'); } } as unknown as TaiResponder;
    const seat = createDeepSeat({ pcc: launcher.responder, qwen, paid, setting: () => 'pcc', tools: () => true, cloudAllowed: () => true, limit: async () => null,
      paidState: (c) => { const r = paidReadiness(); return { chosen: !!paidName(), name: paidName(), ready: r.ready, ...(r.ready ? {} : { why: r.why }), withheld: withheldOf(c.readFrom)?.words ?? null }; },
      toolList: () => spineTools(), runTool: (async () => 'It is four hundred and ninety-one.') as never, ...extra });
    await seat.prepare!(new AbortController().signal);
    const reply = await seat.respond(ASKED, ctxFor());
    return { claude, launcher, reply };
  } finally { setArrangementForRun(null); setPaidChoice(null); resetPaidBrainForTests(); }
}

await provesAsync({ ...C, id: 'v6888.s8.m5.the_paid_engines_system_prompt_carries_the_deep_line_and_never_the_reference_line', sourceRef: 'qwenResponder.ts (paid and Cloud Pro read habits.deep); sleep.mjs routerExtras' }, async () => {
  const r = await paidTurn();
  assert.equal(r.claude.system.length, 1);
  assert.ok(r.claude.system[0]!.includes('D-line'), 'the paid brain still has the deep line');
  assert.ok(!r.claude.system[0]!.includes('REF-line'), 'and never a line learned from a paid model\'s own answers');
  assert.ok(!JSON.stringify(r.claude.turns).includes('REF-line'));
  assert.ok(r.reply.endsWith(ANSWER)); assert.ok(r.reply.startsWith('Claude'), 'the paid brain said it was answering');
  assert.equal(r.launcher.seen.generate.length, 0, 'the private cloud was not asked: the paid brain answered');
});

/* ── the dry request ── */
await provesAsync({ ...C, id: 'v6888.s8.dry.requestOnly_hands_the_messages_the_real_send_carries_makes_no_fetch_and_leaves_the_next_real_request_as_it_was', sourceRef: 'qwenResponder.ts requestOnly; responder.ts' }, async () => {
  const tools = spineTools();
  const turnTools = { tools, rule: 'RULE', onCall: () => undefined };
  // a: a responder that is only ever asked for real
  const a = pccLauncher(); await a.responder.prepare!(new AbortController().signal); await a.responder.respond(ASKED, ctxFor({ turnTools } as never));
  // b: the same responder asked dry first, nothing sent, then the same real turn
  const b = pccLauncher(); await b.responder.prepare!(new AbortController().signal);
  const before = b.seen.fetches;
  let handed: { messages: readonly unknown[]; tools?: readonly unknown[] } | null = null;
  const out = await b.responder.respond(ASKED, ctxFor({ turnTools, requestOnly: (r) => { handed = r; } } as never));
  assert.equal(out, '', 'nothing is answered');
  assert.equal(b.seen.fetches, before, 'not one fetch for a dry request');
  assert.equal(b.seen.generate.length, 0);
  assert.ok(handed, 'the seam handed a request');
  assert.deepEqual((handed as any).tools, tools, 'the tools the real send would carry');
  await b.responder.respond(ASKED, ctxFor({ turnTools } as never));
  assert.equal(b.seen.generate.length, 1);
  const real = b.seen.generate[0]!;
  assert.equal(norm((handed as any).messages), norm(real.messages), 'the same messages the real send carries');
  assert.equal(norm(real.messages), norm(a.seen.generate[0]!.messages), 'the dry request changed nothing of the next real one');
  assert.equal(norm(real.tools), norm(a.seen.generate[0]!.tools));
  assert.equal(real.keep, a.seen.generate[0]!.keep);
  assert.ok(sysOf((handed as any).messages).includes('REF-line'), 'the dry request is the private cloud\'s own prompt, reference line included');
});

await provesAsync({ ...C, id: 'v6888.s8.dry.a_dry_request_after_a_conversation_does_not_move_the_history_floor_of_the_next_real_turn', sourceRef: 'qwenResponder.ts (historyFloor, lastHandover, warm-up untouched when dry)' }, async () => {
  // two turns of history; the dry request is made for a different, later turn than the real one next to it
  const history = (n: number) => { let s = newTaiSession({ sessionId: 's-m', mode: 'qwen-text', at: T0 }); const fold = (e: Omit<TaiSessionEvent, 'epoch'>) => { s = reduceTaiSession(s, { ...e, epoch: s.epoch } as TaiSessionEvent); }; fold({ type: 'session.connected', at: T0 });
    for (let i = 1; i <= n; i++) { fold({ type: 'user.typed', at: T0 + i * 1000, turnId: `u${i}`, text: `made-up sentence ${i}` }); fold({ type: 'response.started', at: T0 + i * 1000 + 1, responseId: `r${i}`, source: 'qwen-local', speechSource: 'none' }); fold({ type: 'response.generated', at: T0 + i * 1000 + 2, responseId: `r${i}`, text: `made-up reply ${i}`, cumulative: false }); fold({ type: 'response.completed', at: T0 + i * 1000 + 3, responseId: `r${i}`, audible: false }); }
    fold({ type: 'user.typed', at: T0 + 99_000, turnId: `u${n + 1}`, text: 'the last sentence' }); return s.turns as TaiTurnV1[]; };
  const run = async (withDry: boolean) => {
    const l = pccLauncher(); await l.responder.prepare!(new AbortController().signal);
    await l.responder.respond('made-up sentence 1', ctxFor({ history: history(1), currentTurnId: 'u2' }));
    if (withDry) await l.responder.respond('the last sentence', ctxFor({ history: history(4), currentTurnId: 'u5', requestOnly: () => undefined } as never));
    await l.responder.respond('the last sentence', ctxFor({ history: history(2), currentTurnId: 'u3' }));
    return l.seen.generate.map(g => norm(g.messages));
  };
  assert.deepEqual(await run(true), await run(false));
});

/* ── keepTeacherAsk and mayTeach ── */
const input = (over: Partial<TeacherInput> & { context?: Partial<TaiResponderContext> } = {}, pcc?: TaiResponder): TeacherInput => ({ text: ASKED, context: ctxFor(over.context), model: MODEL, answer: ANSWER, calls: [], pcc: pcc ?? pccLauncher().responder,
  pccTools: spineTools(), toolRule: 'RULE', ...over, ...(over.context ? { context: ctxFor(over.context) } : {}) } as TeacherInput);

proves({ ...C, id: 'v6888.s8.m1.mayTeach_is_false_for_a_replay_a_mac_tool_call_a_host_read_and_nothing_to_say_and_true_otherwise', sourceRef: 'teacher/teacher.ts mayTeach, isMacToolCall' }, () => {
  const may = (o: Parameters<typeof input>[0] = {}, replay = false) => mayTeach(input(o), replay);
  assert.equal(may(), true);
  assert.equal(may({}, true), false, 'a replay');
  for (const name of ['set_timer', 'cancel_timer', 'time_left', 'control_media', 'open_app', 'open_in_browser', 'add_event', 'add_reminder', 'on_this_mac']) assert.equal(isMacToolCall(name), true, name);
  for (const name of ['look_up', 'read_calendar', 'remember', 'calculate', 'wait', null, undefined]) assert.equal(isMacToolCall(name as never), false, String(name));
  assert.equal(may({ calls: [{ name: 'set_timer' }] }), false, 'a Mac tool call');
  assert.equal(may({ calls: [{ name: 'look_up' }, { name: 'open_app' }] }), false, 'any Mac tool call in the turn');
  assert.equal(may({ calls: [{ name: 'look_up' }] }), true, 'a lookup is not a Mac command');
  assert.equal(may({ context: { hostRead: { text: 'x' } as never } }), false, 'a host read');
  assert.equal(may({ context: { hostData: { text: 'x' } as never } }), false, 'host data');
  assert.equal(may({ context: { currentTurnId: undefined } }), false, 'no turn id');
  assert.equal(may({ answer: '  ', calls: [] }), false, 'nothing to say');
  assert.equal(may({ answer: '', calls: [{ name: 'calculate' }] }), true, 'a call alone is something');
});

await provesAsync({ ...C, id: 'v6888.s8.m2.keepTeacherAsk_keeps_nothing_for_a_replay_or_a_mac_command_and_a_row_otherwise', sourceRef: 'teacher/teacher.ts keepTeacherAsk, pccRequestFor' }, async () => {
  const kept: unknown[] = [];
  const deps = { keep: async (r: unknown) => { kept.push(r); }, now: () => T0, replay: () => false };
  assert.equal(await keepTeacherAsk(input(), { ...deps, replay: () => true }), null); assert.equal(kept.length, 0, 'a replay');
  assert.equal(await keepTeacherAsk(input({ calls: [{ name: 'set_timer' }] }), deps), null); assert.equal(kept.length, 0, 'a Mac tool call');
  assert.equal(await keepTeacherAsk(input({ context: { hostRead: { text: 'x' } as never } }), deps), null); assert.equal(kept.length, 0, 'a host read');
  const pccTools = spineTools();
  const row = await keepTeacherAsk(input({ calls: [{ name: 'calculate' }, { name: 'look_up' }] }), deps);
  assert.ok(row); assert.equal(kept.length, 1);
  assert.equal(row!.askedTurnId, 'u1', 'the turn it answered (context.currentTurnId)');
  assert.equal(row!.sessionId, 's-m'); assert.equal(row!.at, T0); assert.equal(row!.model, MODEL);
  assert.deepEqual(row!.reference, { text: ANSWER, tool: 'web' }, 'the first tool called');   // v6.9.1 s1 (rule 19): by the name the student calls it (calculate is web)
  assert.deepEqual(row!.request.tools, pccTools, 'the private cloud\'s tools as given');
  assert.ok(sysOf(row!.request.messages as never).includes('REF-line'), 'the request is the private cloud\'s own');
  assert.equal(String((row!.request.messages as any[]).at(-1).content).endsWith(ASKED), true, 'it ends with his words');
  const none = await keepTeacherAsk(input({ pccTools: null }), deps);
  assert.equal(none!.request.tools, undefined, 'no tools given, none kept');
  assert.equal(none!.reference.tool, null);
  assert.equal(await keepTeacherAsk(input({}, { source: 'x', label: 'x', streaming: false, model: { requested: 'x', resolved: 'x' }, respond: async () => { throw new Error('down'); } } as unknown as TaiResponder), deps), null, 'a failure keeps nothing and never throws');
});

/* ── the deep seat ── */
await provesAsync({ ...C, id: 'v6888.s8.m2.the_deep_seat_calls_the_teacher_once_after_a_paid_answer_with_its_model_and_not_at_all_without_one', sourceRef: 'brains/deepSeat.ts askPaid (d.teacher)' }, async () => {
  const kept: Array<any> = [], pending: Array<Promise<unknown>> = [], seen: TeacherInput[] = [];
  const teacher = (i: TeacherInput) => { seen.push(i); const p = keepTeacherAsk(i, { keep: async r => { kept.push(r); }, now: () => T0, replay: () => false }); pending.push(p); return p; };
  const r = await paidTurn({ teacher }, { name: 'web', args: { action: 'calculate', expression: '17*23' } });
  await Promise.all(pending);
  assert.equal(r.reply.endsWith('It is four hundred and ninety-one.'), true, 'the turn went on to run her tool as before');
  assert.equal(seen.length, 1, 'once');
  assert.equal(seen[0]!.text, ASKED); assert.equal(seen[0]!.context.currentTurnId, 'u1'); assert.ok(seen[0]!.model && r.reply.startsWith(`${seen[0]!.model} is answering`), 'the model is the paid brain\'s own name'); assert.equal(kept[0]?.model, seen[0]!.model);
  assert.deepEqual(seen[0]!.calls.map(c => c.name), ['web'], 'the paid brain\'s calls, in its order');
  assert.deepEqual(seen[0]!.pccTools, spineTools(), 'the private cloud\'s list, not the paid brain\'s');
  assert.equal(kept.length, 1);
  assert.equal(kept[0].askedTurnId, 'u1'); assert.equal(kept[0].reference.tool, 'web'); assert.deepEqual(kept[0].request.tools, spineTools());
  assert.equal(r.launcher.seen.generate.length, 0, 'the row cost the private cloud no request');
  // no teacher wired: nothing kept, the turn is the same
  const bare = await paidTurn({}, null);
  assert.ok(bare.reply.endsWith(ANSWER));
});
await provesAsync({ ...C, id: 'v6888.s8.m2.a_failing_teacher_never_changes_his_turn', sourceRef: 'brains/deepSeat.ts askPaid (void d.teacher(...).catch)' }, async () => {
  let calls = 0;
  const r = await paidTurn({ teacher: async () => { calls++; throw new Error('boom'); } });
  assert.equal(calls, 1); assert.ok(r.reply.endsWith(ANSWER));
});

/* ── the pill ── */
proves({ ...C, id: 'v6888.s8.m6.the_pill_names_the_model_and_says_only_her_private_cloud_uses_the_habit', sourceRef: 'TaiDelivery.tsx changePitch (working-habit, evidence.source reference)' }, () => {
  const habit = { id: 'hab-1', text: 'Keep answers to two sentences.', seat: 'deep', source: 'reference', model: 'made-up paid model' };
  const base = { id: 'c1', at: 1, passId: 'p', stepId: 's', step: 'teacher', kind: 'working-habit', habit, text: habit.text, reason: 'x',
    evidence: { source: 'reference', model: 'made-up paid model', turnIds: ['a', 'b', 'c'], conversations: 3, pairs: 3, withWins: 3, withoutWins: 0, seat: 'deep' } } as unknown as SleepChange;
  const p = changePitch(base);
  assert.equal(p.pitch, 'TIA\'s private cloud picked up a working habit by comparing its answers with made-up paid model\'s: “Keep answers to two sentences.”.');
  assert.match(p.why, /on 3 of your turns, in 3 conversations/); assert.match(p.why, /nearer made-up paid model's 3 of 3 times, and never further/);
  assert.match(p.why, /Only her private cloud uses it; the paid model is never sent it\. Undo takes it out\./);
  assert.match(changePitch({ ...base, evidence: { ...(base.evidence as object), askedFor: 2 } } as unknown as SleepChange).why, /\(2 from a lesson you started\)/);
  assert.match(changePitch({ ...base, evidence: { source: 'reference', turnIds: ['a'], conversations: 1, pairs: 1, withWins: 1 } } as unknown as SleepChange).pitch, /comparing its answers with the paid model's/, 'no model recorded: the paid model');
  assert.match(changePitch({ ...base, evidence: { source: 'reference', turnIds: ['a'] } } as unknown as SleepChange).why, /on 1 of your turn,/, 'one turn is singular');
  // a habit from Ty's steering reads as before, and the watchdog's undo wording is kept
  assert.match(changePitch({ ...base, evidence: { turnIds: ['a'], conversations: 2, pairs: 3, withWins: 3, seat: 'deep' }, reason: 'Ty steered.' } as unknown as SleepChange).pitch, /^TIA picked up a working habit:/);
  assert.match(changePitch({ ...base, undoneBy: 'watchdog', undoneAt: 2 } as unknown as SleepChange).pitch, /^TIA dropped a working habit/);
});

finishEvidenceSuite('v6.8.8.8 s8 Gate M: the teacher, at the engines\' seams');
