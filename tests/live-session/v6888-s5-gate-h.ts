// v6.8.8.8 session 5, Gate H (H1 to H4, rule 22's new line): what the deep brain did earlier reaches every engine. On Ty's Mac every
// request the paid deep brain (Claude) received carried his messages only: after "Set a timer…", "How long is left…", "Cancel the
// timer." the next request had no record of what LocAI did. Cause: triggers/nextConversation.ts withTriggerNotices, the wrapper outside
// every brain, handed the turn hostText.modelHistory(context.history), which leaves out every reply that is wholly LocAI's line, and a
// Mac command the deep brain ran is exactly such a reply. The fix hands the history on whole, minus the wrapper's own notices.
// Real here, at every layer of the app's turn path: triggers/nextConversation.ts withTriggerNotices, brains/hybridBrain.ts
// createHybridBrain (under deep brain first, router/intents.ts setArrangementForRun), brains/deepSeat.ts createDeepSeat (the private
// cloud's seat and the paid seat), qwenResponder.ts createQwenResponder over both transports, turn/deepTools.ts runDeepTool, turn/tools.ts
// (the short and the full list), mac/commands.ts runMacCommands (the route it reports, with steps), hostText.ts, turn/deepHistory.ts
// (qwenHistory, plainDeeds), brains/paidBrain.ts paidGenerate (claudeTurns, plainDeeds) and brains/paidChoice.ts, and
// sessionProtocol.ts reduceTaiSession itself (the session's turns are what the reducer makes of the events localTextAdapter.ts emits
// for a reply: response.started, response.route, response.local-receipt, response.generated, response.completed; nothing is merged
// by hand). Stubbed: the dispatch under runMacCommands (made-up results), the launcher's timers answer, the private cloud's fetch,
// and the two paid engines (they CAPTURE what they are handed, the `turns` of Claude's and the `contents` of Gemini's, and answer a
// scripted tool call through the engine's own tool callback, onClientTool / onFunctionCall, or a text). Made-up wording, a fixed clock
// (never today), made-up keys. No Mac, no model, no network. $0.
// Proves: H1 six turns (a 30-second timer, how long is left, cancel it, play a made-up artist by name in Music, pause, then a request
// that is no command) through withTriggerNotices > hybrid (deep first) > deep seat: the body handed to the claude engine on turn 6 is
// his five earlier sentences each followed by her own tool's call (set_timer, time_left, cancel_timer, control_media x2) as a tool_use
// block with the command's arguments, a user turn of tool_result with LocAI's exact line and her line, ending with his sixth sentence
// (5 tool_use, 5 tool_result); H2 the contents handed to the gemini engine carry each deed as the plain line in a model turn, no
// function-call part, ending with his sixth sentence; H3 the JSON posted to the private cloud's /generate carries 5 assistant messages
// with on_this_mac calls (set_timer, time_left, cancel_timer, media with what and what_is artist, media pause), 5 tool messages with
// LocAI's lines, and the short list; H4 that request's receipt (as the reducer keeps it on the turn) counts userTurns 5, calls 5,
// results 5, assistantTurns 10; every one of turns 1 to 5 really ran its command (the dispatch saw it, the route has
// macCommand.steps). Self-test: with the old wrapper put back between withTriggerNotices and the hybrid (history through
// modelHistory) the claude body has 0 tool_use blocks and 0 assistant turns, and the one shared check of the body throws on it.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { createHybridBrain } from '../../src/utils/tai/brains/hybridBrain';
import { createDeepSeat, paidAnsweringLine } from '../../src/utils/tai/brains/deepSeat';
import { createTypedRouter, type Decide, type Facts } from '../../src/utils/tai/router/router';
import { setArrangementForRun } from '../../src/utils/tai/router/intents';
import { withTriggerNotices } from '../../src/utils/tai/triggers/nextConversation';
import { createQwenResponder, PCC_IDENTITY, QWEN_OWNER_LABEL } from '../../src/utils/tai/qwenResponder';
import { paidGenerate, paidReadiness, paidName, draftFor, setPaidChoice as choosePaidModel, setPaidKeysForTests, resetPaidBrainForTests, type PaidEngines } from '../../src/utils/tai/brains/paidBrain';
import { withheldOf } from '../../src/utils/tai/brains/paidSight';
import { turnToolsFor } from '../../src/utils/tai/turn/tools';
import { runMacCommands, resetMacCommandsForTests } from '../../src/utils/tai/mac/commands';
import { modelHistory, deedLine } from '../../src/utils/tai/hostText';
import { newTaiSession, reduceTaiSession, type TaiSessionV1, type TaiSessionEvent, type TaiTurnV1, type TaiLocalGenerationReceipt } from '../../src/utils/tai/sessionProtocol';
import { setTimersTransportForTests, resetTimersForTests } from '../../src/utils/tai/standing/timers';
import { setNativeTransportForTests } from '../../src/utils/tai/nativeClient';
import type { TaiResponder, TaiResponderContext } from '../../src/utils/tai/responder';
import { proves, provesAsync, finishEvidenceSuite } from '../support/evidence';
// v6.8.8.10 s5 (Z0.2, rule 19): the paid brain answers only while his Paid brain permission is on, so every choice here is made with it on.
import { setPaidBrainAllowed } from '../../src/utils/tai/brains/paidBrainPrefs';
const setPaidChoice: typeof choosePaidModel = c => { setPaidBrainAllowed(true); choosePaidModel(c); };

const C = { claim: undefined as never, evidence: 'production-behavior' as const };
const T0 = Date.UTC(2031, 0, 6, 9, 0, 0);   // a made-up fixed morning (never today)

/* ── the made-up conversation: his six sentences, what the engine does for each, and what LocAI says ── */
const SAYS = ['Start a thirty second timer for me.', 'Roughly how long until it rings?', 'Never mind, stop that timer.', 'Put on Velvet Harbor Quartet in Music.', 'Hold the music for a second.', 'Which of those would suit a long train ride?'];
const LINES = ['Timer set for 30 seconds.', '20 seconds left on the timer.', 'Cancelled the timer.', 'Playing “Velvet Harbor Quartet” in Music.', 'Paused Music.'];
const ANSWER = 'Anything slow and steady would suit it.';
/** v6.8.8.8 s6 (T1, rule 19): the result a deed carries is what LocAI did on that turn, with the line he heard (hostText.ts deedResult), no longer the bare line;
 *  written out here so the pin does not follow the function. Her own line after it stays the bare line. */
const RESULTS = LINES.map(l => `Done on that turn. LocAI told Ty then: "${l}"`);
/** The calls the engine makes, by the list it was given: the full list's own tools, or the short list's on_this_mac. */
const FULL_CALLS: Array<{ name: string; args: Record<string, unknown> }> = [
  { name: 'set_timer', args: { amount: 30, unit: 'seconds' } }, { name: 'time_left', args: {} }, { name: 'cancel_timer', args: {} },
  { name: 'control_media', args: { app: 'music', action: 'play', what: 'Velvet Harbor Quartet', what_is: 'artist' } }, { name: 'control_media', args: { app: 'music', action: 'pause' } }];
const SHORT_CALLS: Array<{ name: string; args: Record<string, unknown> }> = [
  { name: 'on_this_mac', args: { kind: 'set_timer', amount: 30, unit: 'seconds' } }, { name: 'on_this_mac', args: { kind: 'time_left' } }, { name: 'on_this_mac', args: { kind: 'cancel_timer' } },
  { name: 'on_this_mac', args: { kind: 'media', app: 'music', action: 'play', what: 'Velvet Harbor Quartet', what_is: 'artist' } }, { name: 'on_this_mac', args: { kind: 'media', app: 'music', action: 'pause' } }];

/* the launcher's timers answer: one timer, 30 seconds from T0; the clock is 10 seconds in. The native transport has nothing else. */
setTimersTransportForTests((async (url: string) => String(url).endsWith('/standing/timers') ? new Response(JSON.stringify({ timers: [{ id: 'tm-1', label: '', setAt: T0, endsAt: T0 + 30_000 }] })) : new Response('{}', { status: 404 })) as typeof fetch);
setNativeTransportForTests((async () => new Response('{}', { status: 404 })) as typeof fetch);

/* the dispatch under runMacCommands: made-up results by capability id, and a record of what it was asked */
const dispatchOf = (seen: Array<{ id: string; args: Record<string, unknown> }>) => (async (req: { id: string; args: Record<string, unknown> }) => {
  seen.push({ id: req.id, args: req.args });
  const value: Record<string, unknown> = req.id === 'timer.set' ? { timer: { setAt: T0, endsAt: T0 + 30_000 } } : req.id === 'timer.cancel' ? { ok: true, timer: {} }
    : req.id === 'mac.media.play' ? { played: true, title: 'Velvet Harbor Quartet' } : { done: true };
  return { status: 'ran', result: { value } };
}) as never;

type Seat = 'claude' | 'gemini' | 'pcc';
interface Run { replies: string[]; session: TaiSessionV1; dispatched: Array<{ id: string; args: Record<string, unknown> }>;
  /** what the claude engine was handed (its `turns`) / the gemini engine's `contents` / the private cloud's /generate bodies, per turn (one entry each) */
  claude: Array<Array<Record<string, any>>>; gemini: Array<Array<Record<string, any>>>; generate: Array<Record<string, any>>; toolsOffered: string[][] }

const nd = (id: string, ...lines: Array<Record<string, unknown>>) => lines.map(l => JSON.stringify({ requestId: id, ...l })).join('\n') + '\n';

/** Six turns through the app's real path: withTriggerNotices > createHybridBrain (deep first) > createDeepSeat > the engine's seat.
 *  `oldWrapper`: between withTriggerNotices and the hybrid, the line the wrapper used to carry (history through modelHistory). */
async function converse(seat: Seat, oldWrapper = false): Promise<Run> {
  const run: Run = { replies: [], session: null as never, dispatched: [], claude: [], gemini: [], generate: [], toolsOffered: [] };
  let turnNo = 0;   // 0-based: which of his six sentences is being answered (the script of the engine and the stub's records follow it)
  const calls = seat === 'pcc' ? SHORT_CALLS : FULL_CALLS;
  const scripted = () => turnNo < calls.length ? calls[turnNo]! : null;
  /* the two paid engines: they capture what they are handed, then answer through the engine's own tool callback or by text */
  const engines: PaidEngines = {
    claude: (async (_key: string, turns: unknown, opts: { clientTools?: Array<{ name: string }>; onClientTool?: (n: string, a: Record<string, unknown>) => Promise<unknown> }, onChunk: (t: string) => void) => {
      (run.claude[turnNo] ??= []).push(...(JSON.parse(JSON.stringify(turns)) as Array<Record<string, any>>)); run.toolsOffered[turnNo] = (opts.clientTools ?? []).map(t => t.name);
      const c = scripted(); if (c && opts.onClientTool) { try { await opts.onClientTool(c.name, c.args); } catch { /* LocAI ends the paid turn at her tool call */ } return; }
      onChunk(ANSWER);
    }) as never,
    gemini: (async (o: { contents: Array<Record<string, any>>; functionDeclarations?: Array<{ name: string }>; onFunctionCall?: (n: string, a: Record<string, unknown>) => Promise<unknown>; onChunk?: (t: string) => void }) => {
      (run.gemini[turnNo] ??= []).push(...(JSON.parse(JSON.stringify(o.contents)) as Array<Record<string, any>>)); run.toolsOffered[turnNo] = (o.functionDeclarations ?? []).map(t => t.name);
      const c = scripted(); if (c && o.onFunctionCall) { try { await o.onFunctionCall(c.name, c.args); } catch { /* LocAI ends the paid turn at her tool call */ } return { text: '', streamed: true, usage: {}, costUsd: 0 }; }
      o.onChunk?.(ANSWER); return { text: ANSWER, streamed: true, usage: {}, costUsd: 0 };
    }) as never,
  };
  /* the private cloud's launcher: /status answers ready, /generate captures the body and answers the scripted call (a tool event) or text */
  const fetchImpl = (async (url: string, init?: RequestInit) => {
    if (String(url).endsWith('/status')) return new Response(JSON.stringify({ state: 'ready', pccCheck: { available: true } }));
    const body = JSON.parse(String(init?.body)); (run.generate[turnNo] = body); run.toolsOffered[turnNo] = ((body.tools ?? []) as Array<{ function: { name: string } }>).map(t => t.function.name);
    const c = scripted();
    return new Response(c ? nd(body.requestId, { type: 'started', identity: PCC_IDENTITY }, { type: 'tool', id: `call_${turnNo}`, name: c.name, arguments: JSON.stringify(c.args) }, { type: 'completed' })
      : nd(body.requestId, { type: 'started', identity: PCC_IDENTITY }, { type: 'text', text: ANSWER }, { type: 'completed' }), { status: 200 });
  }) as typeof fetch;

  resetPaidBrainForTests(); resetMacCommandsForTests(); resetTimersForTests();
  setPaidKeysForTests(() => 'made-up-key');
  if (seat !== 'pcc') setPaidChoice(draftFor(seat === 'claude' ? 'anthropic' : 'gemini'));
  setArrangementForRun({ arrangement: 'deep-first', deepTools: true });
  try {
    const pcc = createQwenResponder({ transport: 'pcc', fetchImpl, pollMs: 1 } as never);
    const paid = createQwenResponder({ transport: 'paid', paid: { generate: (body, signal, onReceipt) => paidGenerate(body as never, signal, engines, onReceipt), readiness: paidReadiness } } as never);
    const qwen = { source: 'qwen-local', label: 'q', streaming: true, model: { requested: 'q', resolved: 'q' }, prepare: async () => {}, respond: async () => { throw new Error('Qwen is never the seat here'); } } as unknown as TaiResponder;
    const seatOf = createDeepSeat({ pcc, qwen, paid, setting: () => 'pcc', tools: () => true, cloudAllowed: () => true, limit: async () => null,
      paidState: (c) => { const r = paidReadiness(); return { chosen: !!paidName(), name: paidName(), ready: r.ready, ...(r.ready ? {} : { why: r.why }), withheld: withheldOf(c.readFrom)?.words ?? null }; },
      toolList: (_c, brain) => turnToolsFor(brain === 'paid' ? 'full' : 'short'),
      toolDeps: { mac: (cmds, ctx, by) => runMacCommands(cmds, ctx, by, { dispatch: dispatchOf(run.dispatched), snapshot: (async () => ({ entries: [] })) as never, now: () => T0 + 10_000 }) } });
    const decide: Decide = (async () => ({ values: {}, ms: 1 })) as unknown as Decide, facts: Facts = (async () => ({ values: { request: 'none' }, ms: 1 })) as Facts;
    const apple = { prepare: async () => {}, prewarm: async () => {}, close: async () => {}, offeredToolNames: () => [], summarize: async () => ({ summary: '', ms: 0 }), lastReplyRef: () => ({ id: 'r' }), discardReply: () => {},
      respond: async () => { throw new Error('Apple is never asked under deep brain first'); } };
    const hybrid = createHybridBrain({ qwen: seatOf as never, apple: apple as never, route: createTypedRouter({ decide, facts, rules: async () => ({ rules: [] }) as never, record: () => {} }), hub: null,
      localBrain: (() => ({ preference: 'automatic', windowBasis: 'runtime-reported' })) as never, qwenHeadStart: () => false, assists: false, decisionHoldMs: 0, lateDecisionCapMs: 0, deepFirstReady: async () => true,
      errand: { follows: () => false, revise: async () => null, start: async () => 'unused' }, errandArmed: () => false } as never) as unknown as TaiResponder;
    /* the fault put back: the wrapper's old line, between withTriggerNotices and the hybrid */
    const inner: TaiResponder = oldWrapper ? Object.assign(Object.create(hybrid) as TaiResponder, { respond: (t: string, c: TaiResponderContext) => hybrid.respond(t, { ...c, history: modelHistory(c.history) }) }) : hybrid;
    const app = withTriggerNotices(inner, { notices: async () => [], replay: () => false });
    await app.prepare!(new AbortController().signal);

    /* the session, as the controller builds it: the reducer folds the events the text adapter emits for each reply */
    let s = newTaiSession({ sessionId: 's-h', mode: 'qwen-text', at: T0 });
    const fold = (e: Omit<TaiSessionEvent, 'epoch'>) => { s = reduceTaiSession(s, { ...e, epoch: s.epoch } as TaiSessionEvent); };
    fold({ type: 'session.connected', at: T0 });
    for (let n = 0; n < SAYS.length; n++) {
      turnNo = n; const turnId = `u${n + 1}`, responseId = `r${n + 1}`, at = () => T0 + (n + 1) * 60_000;
      fold({ type: 'user.typed', at: at(), turnId, text: SAYS[n]! });
      const history = s.turns;   // sessionController getConversation: the turns so far, the current user turn among them
      fold({ type: 'response.started', at: at(), responseId, source: 'qwen-local', speechSource: 'none' });
      const reply = await app.respond(SAYS[n]!, { turnIndex: n + 1, origin: 'typed', currentTurnId: turnId, sessionId: 's-h', history, signal: new AbortController().signal,
        onText: (delta: string) => fold({ type: 'response.generated', at: at(), responseId, text: delta, cumulative: false }),
        onReceipt: (receipt: TaiLocalGenerationReceipt) => fold({ type: 'response.local-receipt', at: at(), responseId, receipt }),
        onRoute: (route: Record<string, unknown>) => fold({ type: 'response.route', at: at(), responseId, route: route as never }) } as unknown as TaiResponderContext);
      fold({ type: 'response.completed', at: at(), responseId, audible: false });
      run.replies.push(reply);
    }
    run.session = s;
  } finally { setArrangementForRun(null); setPaidChoice(null); resetPaidBrainForTests(); }
  return run;
}

/* ── the one check of what each engine was handed (the self-test runs the same function and expects it to throw) ── */
/** What LocAI told Ty on deed `i`, as the next request carries it. On the first paid turn her words "<model> is answering." lead the line
 *  and the turn's host mark is whole, so the record's line is both. */
const toldOf = (i: number, _lead?: string) => LINES[i]!;   // hostText.ts hostPart cuts the lead of a whole host turn: a deed is LocAI's command line only
const toolUse = (i: number, name: string, input: Record<string, unknown>) => ({ type: 'tool_use', id: `deed_a-r${i + 1}_0`, name, input });
/** Claude: his sentence, her call as a tool_use block, LocAI's line as a tool_result, her line; five times, then his sixth sentence. */
function assertClaudeBody(turns: ReadonlyArray<Record<string, any>>, lead: string): void {
  const expected: Array<Record<string, unknown>> = [];
  FULL_CALLS.forEach((c, i) => expected.push({ role: 'user', content: SAYS[i] }, { role: 'assistant', content: [toolUse(i, c.name, c.args)] },
    { role: 'user', content: [{ type: 'tool_result', tool_use_id: `deed_a-r${i + 1}_0`, content: RESULTS[i] }] }, { role: 'assistant', content: toldOf(i, lead) }));
  assert.deepEqual(turns.slice(0, -1), expected, 'his five sentences, each followed by her call, LocAI\'s line as its result, and her line');
  const last = turns.at(-1)!; assert.equal(last.role, 'user'); assert.ok(String(last.content).endsWith(SAYS[5]!), 'it ends with his sixth sentence');
  const blocks = turns.flatMap(t => Array.isArray(t.content) ? t.content : []);
  assert.equal(blocks.filter(b => b.type === 'tool_use').length, 5, '5 tool_use blocks'); assert.equal(blocks.filter(b => b.type === 'tool_result').length, 5, '5 tool_result blocks');
  assert.deepEqual(blocks.filter(b => b.type === 'tool_use').map(b => b.name), ['set_timer', 'time_left', 'cancel_timer', 'control_media', 'control_media'], 'the full list\'s own tools');
}
const counts = (turns: ReadonlyArray<Record<string, any>>) => ({ toolUse: turns.flatMap(t => Array.isArray(t.content) ? t.content : []).filter(b => b.type === 'tool_use').length, assistant: turns.filter(t => t.role === 'assistant').length });

const assistants = (r: Run) => r.session.turns.filter((t): t is Extract<TaiTurnV1, { role: 'assistant' }> => t.role === 'assistant');
/** the lead the first paid turn carried, as the record has it (read, not assumed) */
const leadOf = (r: Run) => { const t = assistants(r)[0]!; const n = (t.route as { host?: { leadChars?: number } } | undefined)?.host?.leadChars ?? 0; return t.generatedText.slice(0, n).length ? `${t.generatedText.slice(0, n)}` : ''; };

const claudeRun = await converse('claude');
const geminiRun = await converse('gemini');
const pccRun = await converse('pcc');

/* ── turns 1 to 5 ran (the stub dispatch saw each, the route carries steps) ── */
proves({ ...C, id: 'v6888.s5.h1.each_of_turns_1_to_5_really_ran_its_command_the_dispatch_saw_it_and_the_route_has_steps_on_all_three_seats', sourceRef: 'turn/deepTools.ts runDeepTool; mac/commands.ts runMacCommands (macCommand.steps)' }, () => {
  for (const [name, r] of [['claude', claudeRun], ['gemini', geminiRun], ['pcc', pccRun]] as const) {
    assert.deepEqual(r.dispatched.map(d => d.id), ['timer.set', 'timer.cancel', 'mac.media.play', 'mac.media.control'], `${name}: the dispatcher saw the set, the cancel, the play and the pause (the time left is a read of LocAI's own timers)`);
    assert.deepEqual(r.dispatched[0]!.args, { seconds: 30 }); assert.deepEqual(r.dispatched[2]!.args, { app: 'music', what: 'Velvet Harbor Quartet', kind: 'artist' }); assert.deepEqual(r.dispatched[3]!.args, { app: 'music', action: 'pause' });
    const a = assistants(r); assert.equal(a.length, 6);
    a.slice(0, 5).forEach((t, i) => {
      const steps = (t.route as { macCommand?: { steps?: Array<{ line: string; outcome: string }> } } | undefined)?.macCommand?.steps;
      assert.equal(steps?.length, 1, `${name}: turn ${i + 1} has a step`); assert.equal(steps![0]!.line, LINES[i], `${name}: turn ${i + 1} line`); assert.equal(steps![0]!.outcome, 'done');
      assert.ok(t.generatedText.endsWith(LINES[i]!), `${name}: turn ${i + 1} said LocAI's line`);
    });
    assert.equal(r.replies[5], ANSWER, `${name}: turn 6 was answered by the engine`); assert.equal((a[5]!.route as { macCommand?: unknown } | undefined)?.macCommand, undefined);
  }
});

/* ── H1: Claude ── */
proves({ ...C, id: 'v6888.s5.h1.the_turns_handed_to_the_claude_engine_on_turn_6_carry_his_five_sentences_each_with_her_tool_use_and_LocAIs_tool_result_and_end_with_his_sixth', sourceRef: 'triggers/nextConversation.ts withTriggerNotices; brains/paidBrain.ts paidGenerate (claudeTurns)' }, () => {
  const turns = claudeRun.claude[5]!;
  assert.equal(leadOf(claudeRun), `${paidAnsweringLine('Claude Sonnet 5.5')} `, 'the first paid turn did say its own words first (the record carries the lead), and the next request does not');
  assertClaudeBody(turns, leadOf(claudeRun)); assert.equal(turns.length, 21);
  assert.deepEqual(counts(turns), { toolUse: 5, assistant: 10 });
  assert.deepEqual(claudeRun.toolsOffered[5], turnToolsFor('full').map(t => t.function.name), 'the full list went with it');
  // from turn 3 on, the same: what LocAI did is in every request after it
  assert.deepEqual(counts(claudeRun.claude[2]!), { toolUse: 2, assistant: 4 }); assert.deepEqual(counts(claudeRun.claude[1]!), { toolUse: 1, assistant: 2 }); assert.deepEqual(counts(claudeRun.claude[0]!), { toolUse: 0, assistant: 0 });
  assert.deepEqual(claudeRun.claude[2]!.slice(0, 8).map(t => t.role), ['user', 'assistant', 'user', 'assistant', 'user', 'assistant', 'user', 'assistant']);
});

/* ── H2: Gemini ── */
proves({ ...C, id: 'v6888.s5.h2.the_contents_handed_to_the_gemini_engine_on_turn_6_carry_each_deed_as_the_plain_line_in_a_model_turn_with_no_function_call_part', sourceRef: 'brains/paidBrain.ts paidGenerate (plainDeeds); hostText.ts deedLine' }, () => {
  const contents = geminiRun.gemini[5]!, lead = leadOf(geminiRun);
  const expected: Array<Record<string, unknown>> = [];
  LINES.forEach((_, i) => expected.push({ role: 'user', parts: [{ text: SAYS[i] }] }, { role: 'model', parts: [{ text: deedLine(toldOf(i, lead)) }] }));
  assert.deepEqual(contents.slice(0, -1), expected, 'each deed is "On that turn LocAI told Ty: …" in a model turn');
  assert.equal(contents.length, 11); const last = contents.at(-1)!; assert.equal(last.role, 'user'); assert.ok(String(last.parts[0].text).endsWith(SAYS[5]!), 'it ends with his sixth sentence');
  assert.ok(contents.every(c => c.parts.every((p: Record<string, unknown>) => !('functionCall' in p) && !('functionResponse' in p) && typeof p.text === 'string')), 'no function-call part');
  assert.equal(contents.filter(c => c.role === 'model').length, 5);
  for (const [i, line] of LINES.entries()) assert.ok(contents[2 * i + 1]!.parts[0].text.startsWith('On that turn LocAI told ') && contents[2 * i + 1]!.parts[0].text.endsWith(`${line}"`), `deed ${i + 1}`);
  assert.deepEqual(geminiRun.toolsOffered[5], turnToolsFor('full').map(t => t.function.name));
});

/* ── the status line is LocAI's, never hers ── */
proves({ ...C, id: 'v6888.s5.h2.no_assistant_or_model_turn_handed_to_an_engine_on_turn_6_carries_the_paid_models_is_answering_line', sourceRef: 'hostText.ts hostPart (leadChars of a whole host turn); brains/deepSeat.ts paidAnsweringLine' }, () => {
  const lines = [[claudeRun, 'Claude Sonnet 5.5'], [geminiRun, leadOf(geminiRun).replace(/ is answering\. $/, '')]] as const;
  for (const [r, label] of lines) {
    assert.ok(label.length > 0 && leadOf(r) === `${paidAnsweringLine(label)} `, 'the first turn did say it');
    const said = r === claudeRun ? JSON.stringify(claudeRun.claude[5]!.filter(t => t.role === 'assistant')) : JSON.stringify(geminiRun.gemini[5]!.filter(t => t.role === 'model'));
    assert.ok(!said.includes(paidAnsweringLine(label)) && !said.includes('is answering'), `${label}: not in what was handed back as hers`);
    assert.ok(!JSON.stringify(r === claudeRun ? claudeRun.claude[5] : geminiRun.gemini[5]).includes('is answering'), `${label}: nor anywhere in the request`);
  }
});

/* ── H3: the private cloud ── */
proves({ ...C, id: 'v6888.s5.h3.the_body_posted_to_the_private_clouds_generate_on_turn_6_carries_five_on_this_mac_calls_with_LocAIs_lines_as_results_and_ends_with_his_sixth_sentence', sourceRef: 'qwenResponder.ts transport pcc (qwenHistory, offeredNames); turn/tools.ts turnToolsFor short' }, () => {
  const body = pccRun.generate[5]!, ms = body.messages as Array<Record<string, any>>;
  assert.equal(ms[0]!.role, 'system'); const hist = ms.slice(1, -1);
  const expected: Array<Record<string, unknown>> = [];
  SHORT_CALLS.forEach((c, i) => expected.push({ role: 'user', content: SAYS[i] }, { role: 'assistant', content: '', tool_calls: [{ id: `deed_a-r${i + 1}_0`, type: 'function', function: { name: 'on_this_mac', arguments: JSON.stringify(c.args) } }] },
    { role: 'tool', tool_call_id: `deed_a-r${i + 1}_0`, content: RESULTS[i] }, { role: 'assistant', content: LINES[i] }));
  assert.deepEqual(hist, expected, 'his five sentences, each followed by her on_this_mac call, its result and her line');
  const calls = hist.filter(m => m.role === 'assistant' && m.tool_calls).flatMap(m => m.tool_calls as Array<{ function: { name: string; arguments: string } }>);
  assert.equal(calls.length, 5); assert.ok(calls.every(c => c.function.name === 'on_this_mac'));
  assert.deepEqual(calls.map(c => JSON.parse(c.function.arguments).kind), ['set_timer', 'time_left', 'cancel_timer', 'media', 'media']);
  assert.deepEqual(JSON.parse(calls[3]!.function.arguments), { kind: 'media', app: 'music', action: 'play', what: 'Velvet Harbor Quartet', what_is: 'artist' }); assert.deepEqual(JSON.parse(calls[4]!.function.arguments), { kind: 'media', app: 'music', action: 'pause' });
  assert.deepEqual(hist.filter(m => m.role === 'tool').map(m => m.content), RESULTS, 'what LocAI did and told him, exactly');
  const last = ms.at(-1)!; assert.equal(last.role, 'user'); assert.ok(last.content.endsWith(`${QWEN_OWNER_LABEL}${SAYS[5]}`) || last.content.endsWith(SAYS[5]!), 'it ends with his sixth sentence');
  assert.deepEqual(body.tools.map((t: { function: { name: string } }) => t.function.name), turnToolsFor('short').map(t => t.function.name), 'the short list went with it'); assert.equal(body.tools.length, 7);
});

/* ── H4: the receipt ── */
proves({ ...C, id: 'v6888.s5.h4.the_turn_6_receipt_on_the_private_cloud_counts_five_of_his_turns_five_calls_five_results_and_ten_of_hers', sourceRef: 'qwenResponder.ts receipt.history; sessionProtocol.ts reduceTaiSession response.local-receipt (generationReceipt)' }, () => {
  const h = (assistants(pccRun)[5]!.generationReceipt as TaiLocalGenerationReceipt).history!;
  assert.equal(h.userTurns, 5); assert.equal(h.calls, 5); assert.equal(h.results, 5); assert.equal(h.assistantTurns, 10, 'each deed is her call message and her line');
  assert.equal(h.messages, 20, 'five of his sentences, five calls, five results, five lines');
  assert.equal((pccRun.generate[5]!.messages as unknown[]).length - 2, h.messages, 'the receipt counts what the request carried (but the system message and his sixth sentence)');
  const early = (assistants(pccRun)[2]!.generationReceipt as TaiLocalGenerationReceipt).history!; assert.deepEqual([early.userTurns, early.calls, early.results, early.assistantTurns], [2, 2, 2, 4]);
});

/* ── the self-test: the fault put back ── */
await provesAsync({ ...C, id: 'v6888.s5.h1.with_the_old_wrapper_put_back_the_claude_body_has_no_tool_use_and_no_assistant_turn_and_the_shared_check_throws', sourceRef: 'hostText.ts modelHistory (the wrapper\'s old line); the shared assertClaudeBody' }, async () => {
  const faulty = await converse('claude', true), turns = faulty.claude[5]!;
  assert.deepEqual(counts(turns), { toolUse: 0, assistant: 0 }, 'the fault is visible: his sentences and none of hers');
  assert.equal(turns.length, 6); assert.ok(turns.slice(0, 5).every((t, i) => t.role === 'user' && t.content === SAYS[i]));
  assert.throws(() => assertClaudeBody(turns, leadOf(faulty)), /his five sentences|deepEqual|Expected values/, 'the check the main proof uses fails on it');
  assert.doesNotThrow(() => assertClaudeBody(claudeRun.claude[5]!, leadOf(claudeRun)), 'and passes on the real wrapper');
  assert.deepEqual(faulty.dispatched.map(d => d.id), ['timer.set', 'timer.cancel', 'mac.media.play', 'mac.media.control'], 'the commands still ran on that turn: only the next requests lost them');
});

finishEvidenceSuite('v6.8.8.8 s5 Gate H: what the deep brain did reaches every engine');
