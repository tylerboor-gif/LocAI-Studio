// v6.8.8.8 session 6, Gate T (T1 to T3; T2's launcher stand-in and T4 are in the script tests and the mounted test beside it).
// T1 (rule 22's line: prove at the engine's seam). Cause, at the request (Ty's conversation of 12-11 on the private cloud): the same named
// play asked twice; the second time no tool was called and she said the first turn's "Playing … in Music." word for word. The body the
// engine was handed for the second request held, for the first: his sentence, her call, its result (LocAI's line, in the present tense),
// that same line as her reply, and then his same sentence again; and nothing in the instructions said a request made again is a new one.
// Fixed at the request (hostText.ts deedResult: the result is what LocAI did on that turn, in the past, with the line he heard;
// turn/tools.ts TURN_TOOLS_RULE: a request made again is new) and held whatever a model does (capabilities/actionTruth.ts
// deedSentencesOf, DEED_NOT_REPEATED, the route's repeatedDeed).
// Real here, at every layer of the app's turn path: capabilities/actionTruth.ts withActionTruth (outermost, as host.ts has it) >
// triggers/nextConversation.ts withTriggerNotices > brains/hybridBrain.ts createHybridBrain (deep brain first) > brains/deepSeat.ts
// createDeepSeat > qwenResponder.ts createQwenResponder (transports pcc and paid) > turn/deepTools.ts runDeepTool > mac/commands.ts
// runMacCommands (the route it reports, with steps) > hostText.ts, turn/deepHistory.ts, brains/paidBrain.ts paidGenerate and
// sessionProtocol.ts reduceTaiSession (the session's turns are what the reducer makes of the events). Stubbed: the dispatch under
// runMacCommands (a made-up result), the private cloud's fetch, and the paid engine for Claude (it CAPTURES what it is handed and
// answers a scripted tool call through its tool callback, or a text). Made-up wording and album, a fixed clock (never today). No Mac,
// no model, no network. $0.
// Proves: T1a on the second turn the body the engine was handed (the private cloud's short list; Claude) carries the first turn's
// result as "Done on that turn. LocAI told Ty then: "<line>"", still followed by her line, ending with his sentence, and the
// instructions carry TURN_TOOLS_RULE's new sentence; T1b when the engine answers with the first turn's line alone and no call, what is
// said is DEED_NOT_REPEATED, the route has repeatedDeed, and nothing ran twice; T1c when the engine calls the play tool again, LocAI
// runs it again and the line stands; T1d the fault put back: with the guard bypassed or the records it reads empty, the line is said as
// done and the shared assertion throws; with the old result (the bare line) the body assertion throws. Unit: deedSentencesOf, sameLine,
// deedResult. T2 (mac/commands.ts doneLine, notStarted, runMacCommands, MediaModule.swift's script) and T3 (macCommand.ts
// withEngineFromWords, browserOfName, wholeBrowserCommands; deepTools.runDeepTool; commandRead.readCommand) follow.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { readFileSync } from 'node:fs';
import { createHybridBrain } from '../../src/utils/tai/brains/hybridBrain';
import { createDeepSeat } from '../../src/utils/tai/brains/deepSeat';
import { createTypedRouter, type Decide, type Facts } from '../../src/utils/tai/router/router';
import { setArrangementForRun } from '../../src/utils/tai/router/intents';
import { withTriggerNotices } from '../../src/utils/tai/triggers/nextConversation';
import { withActionTruth, deedSentencesOf, sameLine, DEED_NOT_REPEATED } from '../../src/utils/tai/capabilities/actionTruth';
import { createQwenResponder, PCC_IDENTITY } from '../../src/utils/tai/qwenResponder';
import { paidGenerate, paidReadiness, paidName, draftFor, setPaidChoice as choosePaidModel, setPaidKeysForTests, resetPaidBrainForTests, type PaidEngines } from '../../src/utils/tai/brains/paidBrain';
import { withheldOf } from '../../src/utils/tai/brains/paidSight';
import { turnToolsFor, TURN_TOOLS_RULE } from '../../src/utils/tai/turn/tools';
import { runMacCommands, resetMacCommandsForTests, doneLine, notStarted, type MacCommand } from '../../src/utils/tai/mac/commands';
import { SEARCH_ENGINES as ENGINES_FROM_COMMANDS } from '../../src/utils/tai/mac/commands';
import { SEARCH_ENGINES, engineKey, withEngineFromWords, browserOfName, wholeBrowserCommands } from '../../src/utils/tai/mac/macCommand';
import { deedResult } from '../../src/utils/tai/hostText';
import { newTaiSession, reduceTaiSession, type TaiSessionV1, type TaiSessionEvent, type TaiTurnV1, type TaiLocalGenerationReceipt } from '../../src/utils/tai/sessionProtocol';
import { runDeepTool, type DeepToolCall } from '../../src/utils/tai/turn/deepTools';
import { readCommand, type ReadOptions } from '../../src/utils/tai/router/commandRead';
import { setTimersTransportForTests, resetTimersForTests } from '../../src/utils/tai/standing/timers';
import { setNativeTransportForTests } from '../../src/utils/tai/nativeClient';
import type { TaiResponder, TaiResponderContext } from '../../src/utils/tai/responder';
import { proves, provesAsync, finishEvidenceSuite } from '../support/evidence';
// v6.8.8.10 s5 (Z0.2, rule 19): the paid brain answers only while his Paid brain permission is on, so every choice here is made with it on.
import { setPaidBrainAllowed } from '../../src/utils/tai/brains/paidBrainPrefs';
const setPaidChoice: typeof choosePaidModel = c => { setPaidBrainAllowed(true); choosePaidModel(c); };

const C = { claim: undefined as never, evidence: 'production-behavior' as const };
const T0 = Date.UTC(2031, 0, 6, 9, 0, 0);   // a made-up fixed morning (never today)

/* ── the made-up conversation: the same sentence twice ── */
const SAYS = 'Put on the album Glass Lanterns in Music.';
const PLAY_LINE = 'Playing “Glass Lanterns” in Music.';
const PLAY_RESULT = `Done on that turn. LocAI told Ty then: "${PLAY_LINE}"`;   // written out, so the pin does not follow deedResult
const NEW_SENTENCE = 'When he asks again for something done earlier in this conversation, it is a new request: call its tool again, because what was done before does not do it now.';
const FULL_PLAY = { name: 'control_media', args: { app: 'music', action: 'play', what: 'Glass Lanterns', what_is: 'album' } };
const SHORT_PLAY = { name: 'on_this_mac', args: { kind: 'media', app: 'music', action: 'play', what: 'Glass Lanterns', what_is: 'album' } };

setTimersTransportForTests((async () => new Response('{}', { status: 404 })) as typeof fetch);
setNativeTransportForTests((async () => new Response('{}', { status: 404 })) as typeof fetch);

const dispatchOf = (seen: Array<{ id: string; args: Record<string, unknown> }>) => (async (req: { id: string; args: Record<string, unknown> }) => {
  seen.push({ id: req.id, args: req.args });
  return { status: 'ran', result: { value: req.id === 'mac.media.play' ? { played: true, title: 'Glass Lanterns' } : { done: true } } };
}) as never;

type Seat = 'claude' | 'pcc';
/** `second`: what the engine does on the second turn: answers with the first turn's line alone and no call ('line'), or calls the play tool again ('again').
 *  `guard`: 'real' (withActionTruth outermost, as host.ts has it), 'bypassed' (not there), 'empty' (the real one, reading history whose records are gone:
 *  deedSentencesOf returns the empty set; the layers below still get the whole history). */
interface Opts { second: 'line' | 'again'; guard?: 'real' | 'bypassed' | 'empty' }
interface Run { replies: string[]; session: TaiSessionV1; dispatched: Array<{ id: string; args: Record<string, unknown> }>; claude: Array<Array<Record<string, any>>>; generate: Array<Record<string, any>> }
const nd = (id: string, ...lines: Array<Record<string, unknown>>) => lines.map(l => JSON.stringify({ requestId: id, ...l })).join('\n') + '\n';

async function converse(seat: Seat, o: Opts): Promise<Run> {
  const run: Run = { replies: [], session: null as never, dispatched: [], claude: [], generate: [] };
  let turnNo = 0;
  const call = () => (seat === 'pcc' ? SHORT_PLAY : FULL_PLAY);
  const scripted = () => (turnNo === 0 || o.second === 'again' ? call() : null);
  const engines: PaidEngines = {
    claude: (async (_key: string, turns: unknown, opts: { onClientTool?: (n: string, a: Record<string, unknown>) => Promise<unknown> }, onChunk: (t: string) => void) => {
      (run.claude[turnNo] ??= []).push(...(JSON.parse(JSON.stringify(turns)) as Array<Record<string, any>>)); 
      const c = scripted(); if (c && opts.onClientTool) { try { await opts.onClientTool(c.name, c.args); } catch { /* LocAI ends the paid turn at her tool call */ } return; }
      onChunk(PLAY_LINE);   // the first turn's line alone, no call
    }) as never,
  };
  const fetchImpl = (async (url: string, init?: RequestInit) => {
    if (String(url).endsWith('/status')) return new Response(JSON.stringify({ state: 'ready', pccCheck: { available: true } }));
    const body = JSON.parse(String(init?.body)); run.generate[turnNo] = body;
    const c = scripted();
    return new Response(c ? nd(body.requestId, { type: 'started', identity: PCC_IDENTITY }, { type: 'tool', id: `call_${turnNo}`, name: c.name, arguments: JSON.stringify(c.args) }, { type: 'completed' })
      : nd(body.requestId, { type: 'started', identity: PCC_IDENTITY }, { type: 'text', text: PLAY_LINE }, { type: 'completed' }), { status: 200 });
  }) as typeof fetch;

  resetPaidBrainForTests(); resetMacCommandsForTests(); resetTimersForTests();
  setPaidKeysForTests(() => 'made-up-key');
  if (seat === 'claude') setPaidChoice(draftFor('anthropic'));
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
    const notices = withTriggerNotices(hybrid, { notices: async () => [], replay: () => false });
    /* 'empty': the guard reads a history with no records (the real deedSentencesOf then returns the empty set); the layers below are handed the whole one */
    let whole: TaiResponderContext['history'] = [];
    const restore: TaiResponder = Object.assign(Object.create(notices) as TaiResponder, { respond: (t: string, c: TaiResponderContext) => notices.respond(t, { ...c, history: whole }) });
    const bare = (h: TaiResponderContext['history']) => (h ?? []).map(t => (t.role === 'assistant' ? { ...t, route: { ...(t.route ?? {}), macCommand: undefined } } : t)) as TaiResponderContext['history'];
    const guarded = o.guard === 'empty' ? withActionTruth(restore) : withActionTruth(notices);
    const app: TaiResponder = o.guard === 'bypassed' ? notices
      : o.guard === 'empty' ? Object.assign(Object.create(guarded) as TaiResponder, { respond: (t: string, c: TaiResponderContext) => { whole = c.history; return guarded.respond(t, { ...c, history: bare(c.history) }); } }) : guarded;
    await app.prepare!(new AbortController().signal);

    let s = newTaiSession({ sessionId: 's-t', mode: 'qwen-text', at: T0 });
    const fold = (e: Omit<TaiSessionEvent, 'epoch'>) => { s = reduceTaiSession(s, { ...e, epoch: s.epoch } as TaiSessionEvent); };
    fold({ type: 'session.connected', at: T0 });
    for (let n = 0; n < 2; n++) {
      turnNo = n; const turnId = `u${n + 1}`, responseId = `r${n + 1}`, at = () => T0 + (n + 1) * 60_000;
      fold({ type: 'user.typed', at: at(), turnId, text: SAYS });
      const history = s.turns;
      fold({ type: 'response.started', at: at(), responseId, source: 'qwen-local', speechSource: 'none' });
      const reply = await app.respond(SAYS, { turnIndex: n + 1, origin: 'typed', currentTurnId: turnId, sessionId: 's-t', history, signal: new AbortController().signal,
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
const assistants = (r: Run) => r.session.turns.filter((t): t is Extract<TaiTurnV1, { role: 'assistant' }> => t.role === 'assistant');
const routeOf = (t: TaiTurnV1) => ((t as { route?: Record<string, any> }).route ?? {}) as Record<string, any>;

/* ── the shared checks (the self-test runs the same functions and expects them to throw) ── */
/** (a) the body of the second request, by seat: his sentence, her call, its result as what LocAI did, her line, his sentence again; and the rule's new sentence. */
function assertBody(seat: Seat, r: Run): void {
  if (seat === 'claude') {
    const turns = r.claude[1]!;
    assert.deepEqual(turns.slice(0, -1), [{ role: 'user', content: SAYS }, { role: 'assistant', content: [{ type: 'tool_use', id: 'deed_a-r1_0', name: 'control_media', input: FULL_PLAY.args }] },
      { role: 'user', content: [{ type: 'tool_result', tool_use_id: 'deed_a-r1_0', content: PLAY_RESULT }] }, { role: 'assistant', content: PLAY_LINE }], 'the first turn: his sentence, her call, what LocAI did, and her line');
    const last = turns.at(-1)!; assert.equal(last.role, 'user'); assert.ok(String(last.content).endsWith(SAYS), 'it ends with his sentence again');
    assert.ok(String(last.content).includes(NEW_SENTENCE), 'and the rule beside it says a request made again is a new one (the turn\'s tools rule rides in the last message, qwenResponder.ts blocks)');
  } else {
    const ms = r.generate[1]!.messages as Array<Record<string, any>>;
    assert.equal(ms[0]!.role, 'system');
    assert.deepEqual(ms.slice(1, -1), [{ role: 'user', content: SAYS }, { role: 'assistant', content: '', tool_calls: [{ id: 'deed_a-r1_0', type: 'function', function: { name: 'on_this_mac', arguments: JSON.stringify(SHORT_PLAY.args) } }] },
      { role: 'tool', tool_call_id: 'deed_a-r1_0', content: PLAY_RESULT }, { role: 'assistant', content: PLAY_LINE }], 'the first turn: his sentence, her call, what LocAI did, and her line');
    const last = ms.at(-1)!; assert.equal(last.role, 'user'); assert.ok(String(last.content).endsWith(SAYS), 'it ends with his sentence again');
    assert.ok(String(last.content).includes(NEW_SENTENCE), 'and the rule beside it says a request made again is a new one (the turn\'s tools rule rides in the last message, qwenResponder.ts blocks)');
  }
}
/** (b) the guard: what was said on the second turn is DEED_NOT_REPEATED, never the line; the route says so; nothing ran twice. */
function assertNotRepeated(r: Run): void {
  const second = assistants(r)[1]!;
  assert.ok(r.replies[1]!.endsWith(DEED_NOT_REPEATED), `what is said ends with the correction (said: ${r.replies[1]})`); assert.ok(!r.replies[1]!.includes(PLAY_LINE), 'and the line is not said');
  assert.ok(second.generatedText.endsWith(DEED_NOT_REPEATED) && !second.generatedText.includes(PLAY_LINE), 'the turn in the session says the same');
  assert.equal(routeOf(second).repeatedDeed, PLAY_LINE, 'the turn\'s route records the sentence');
  assert.equal(r.dispatched.filter(d => d.id === 'mac.media.play').length, 1, 'the play ran once, on the first turn');
}

const claudeAgain = await converse('claude', { second: 'again' });
const pccAgain = await converse('pcc', { second: 'again' });
const claudeLine = await converse('claude', { second: 'line' });
const pccLine = await converse('pcc', { second: 'line' });

/* ── the first turn really ran ── */
proves({ ...C, id: 'v6888.s6.t1.the_first_turn_really_ran_the_play_and_said_LocAIs_line_on_both_seats', sourceRef: 'turn/deepTools.ts runDeepTool; mac/commands.ts runMacCommands (macCommand.steps)' }, () => {
  for (const [name, r] of [['claude', claudeLine], ['pcc', pccLine]] as const) {
    assert.deepEqual(r.dispatched.map(d => d.id), ['mac.media.play'], `${name}: the dispatch saw the play once`);
    assert.deepEqual(r.dispatched[0]!.args, { app: 'music', what: 'Glass Lanterns', kind: 'album' });
    const a = assistants(r)[0]!; const steps = routeOf(a).macCommand?.steps;
    assert.equal(steps?.length, 1); assert.equal(steps[0].line, PLAY_LINE); assert.equal(steps[0].outcome, 'done'); assert.ok(a.generatedText.endsWith(PLAY_LINE));
  }
});

/* ── T1a ── */
proves({ ...C, id: 'v6888.s6.t1a.the_second_request_carries_the_first_result_as_what_LocAI_did_then_still_followed_by_her_line_and_the_rule_says_a_request_made_again_is_new_claude_and_the_private_clouds_short_list', sourceRef: 'hostText.ts deedResult, deedCalls; brains/paidBrain.ts claudeTurns; qwenResponder.ts pcc history; turn/tools.ts TURN_TOOLS_RULE' }, () => {
  assertBody('claude', claudeLine); assertBody('pcc', pccLine); assertBody('claude', claudeAgain); assertBody('pcc', pccAgain);
  assert.ok(TURN_TOOLS_RULE.includes(NEW_SENTENCE), 'the rule itself');
  assert.ok(!JSON.stringify(pccLine.generate[1]).includes('projectors'), 'no sentence of his own conversation in what a model reads');
});

/* ── T1b ── */
proves({ ...C, id: 'v6888.s6.t1b.when_the_engine_answers_the_second_request_with_the_first_turns_line_alone_and_no_call_what_is_said_is_the_correction_and_the_route_has_repeatedDeed_claude_and_the_private_cloud', sourceRef: 'capabilities/actionTruth.ts withActionTruth (deedSentencesOf, DEED_NOT_REPEATED); sessionProtocol.ts repeatedDeed' }, () => {
  assertNotRepeated(claudeLine); assertNotRepeated(pccLine);
  assert.equal(pccLine.replies[1], DEED_NOT_REPEATED, 'the private cloud: exactly the correction');
  for (const r of [claudeLine, pccLine]) assert.equal(assistants(r)[0]!.generatedText.endsWith(PLAY_LINE), true, 'the first turn\'s own line stands');
});

/* ── T1c ── */
proves({ ...C, id: 'v6888.s6.t1c.when_LocAI_ran_the_command_again_on_that_turn_the_line_stands_and_nothing_is_corrected', sourceRef: 'capabilities/actionTruth.ts withActionTruth (didSomething); turn/deepTools.ts runDeepTool' }, () => {
  for (const [name, r] of [['claude', claudeAgain], ['pcc', pccAgain]] as const) {
    assert.deepEqual(r.dispatched.map(d => d.id), ['mac.media.play', 'mac.media.play'], `${name}: the play ran on both turns`);
    const second = assistants(r)[1]!;
    assert.ok(r.replies[1]!.endsWith(PLAY_LINE), `${name}: the line is said (${r.replies[1]})`); assert.ok(!r.replies[1]!.includes(DEED_NOT_REPEATED));
    assert.equal(routeOf(second).repeatedDeed, undefined, `${name}: no repeatedDeed on the route`); assert.equal(routeOf(second).macCommand?.steps?.[0]?.outcome, 'done');
  }
});

/* ── T1d: the fault put back ── */
await provesAsync({ ...C, id: 'v6888.s6.t1d.with_the_guard_bypassed_or_deedSentencesOf_empty_the_line_is_said_as_done_and_the_shared_assertion_throws', sourceRef: 'capabilities/actionTruth.ts withActionTruth (the real one reading history without records; the chain without it)' }, async () => {
  for (const seat of ['claude', 'pcc'] as const) for (const guard of ['bypassed', 'empty'] as const) {
    const faulty = await converse(seat, { second: 'line', guard });
    assert.ok(faulty.replies[1]!.endsWith(PLAY_LINE), `${seat}/${guard}: the fault is visible: the line is said as done on a turn where nothing ran`);
    assert.equal(faulty.dispatched.filter(d => d.id === 'mac.media.play').length, 1, `${seat}/${guard}: and nothing ran on that turn`);
    assert.throws(() => assertNotRepeated(faulty), /correction|Expected|ok/, `${seat}/${guard}: the check the main proof uses fails on it`);
  }
  assert.doesNotThrow(() => assertNotRepeated(claudeLine)); assert.doesNotThrow(() => assertNotRepeated(pccLine));
  // with `empty`, the real withActionTruth is in the chain and the only difference is the set it reads: it IS empty there
  assert.equal(deedSentencesOf([{ role: 'assistant', generatedText: PLAY_LINE, route: {} } as never]).size, 0);
});
proves({ ...C, id: 'v6888.s6.t1d.with_the_old_result_the_bare_line_the_body_assertion_throws', sourceRef: 'hostText.ts deedResult (no seam puts the old function back without editing the source: the body is the captured one with each result written as the bare line)' }, () => {
  const oldClaude = JSON.parse(JSON.stringify(claudeLine)) as Run; oldClaude.claude[1] = JSON.parse(JSON.stringify(claudeLine.claude[1]).split(JSON.stringify(PLAY_RESULT)).join(JSON.stringify(PLAY_LINE)));
  const oldPcc = JSON.parse(JSON.stringify(pccLine)) as Run; oldPcc.generate[1] = JSON.parse(JSON.stringify(pccLine.generate[1]).split(JSON.stringify(PLAY_RESULT)).join(JSON.stringify(PLAY_LINE)));
  assert.notDeepEqual(oldClaude.claude[1], claudeLine.claude[1]); assert.notDeepEqual(oldPcc.generate[1], pccLine.generate[1]);
  assert.throws(() => assertBody('claude', oldClaude), /his sentence, her call|deepEqual|Expected/); assert.throws(() => assertBody('pcc', oldPcc), /his sentence, her call|deepEqual|Expected/);
  const noRule = JSON.parse(JSON.stringify(claudeLine)) as Run; noRule.claude[1]!.at(-1)!.content = String(noRule.claude[1]!.at(-1)!.content).replace(NEW_SENTENCE, '');
  assert.throws(() => assertBody('claude', noRule), /new one/, 'and without the rule\'s new sentence it throws too');
});

/* ── unit: deedSentencesOf, sameLine, deedResult ── */
const asst = (line: string | null, extra: Record<string, unknown> = {}): TaiTurnV1 => ({ role: 'assistant', turnId: 'x', generatedText: 'spoken words that are not a deed', route: line === null ? { ...extra } : { macCommand: { kind: 'play', outcome: 'done', steps: [{ cmd: {}, line, outcome: 'done' }] }, ...extra } } as unknown as TaiTurnV1);
proves({ ...C, id: 'v6888.s6.t1.deedSentencesOf_reads_the_records_sentence_by_sentence_normalized_and_only_from_assistant_turns_with_a_macCommand', sourceRef: 'capabilities/actionTruth.ts deedSentencesOf, sameLine' }, () => {
  assert.deepEqual([...deedSentencesOf([asst('Music found “Slow Tide” by Ana, but it didn\'t start playing. Music lists it as “ineligible”; playing it in Music itself shows what it needs.')])],
    ['music found slow tide by ana, but it didnt start playing.', 'music lists it as ineligible; playing it in music itself shows what it needs.'], 'one entry a sentence, normalized');
  assert.deepEqual([...deedSentencesOf([asst('Timer set for 30 seconds.'), asst('Paused Music.')])], ['timer set for 30 seconds.', 'paused music.'], 'from every turn that has one');
  assert.equal(deedSentencesOf([asst('Ok.')]).size, 0, 'a piece under 6 characters is not kept');
  assert.equal(deedSentencesOf([{ role: 'user', turnId: 'u', text: 'Timer set for 30 seconds.', route: { macCommand: { steps: [{ line: 'Timer set for 30 seconds.' }] } } } as never]).size, 0, 'a user turn is ignored');
  assert.equal(deedSentencesOf([{ role: 'assistant', generatedText: 'Timer set for 30 seconds.', route: { answeredBy: 'qwen' } } as never, asst(null)]).size, 0, 'her words never count, only the records: a turn with no macCommand adds nothing');
  assert.equal(deedSentencesOf(undefined).size, 0); assert.equal(deedSentencesOf([]).size, 0);
  assert.equal(deedSentencesOf([{ role: 'assistant', route: { macCommand: { steps: [{ line: 7 }, null] } } } as never]).size, 0, 'a step with no line is skipped');
});
proves({ ...C, id: 'v6888.s6.t1.sameLine_ignores_case_spaces_and_quote_marks_and_nothing_else', sourceRef: 'capabilities/actionTruth.ts sameLine' }, () => {
  assert.equal(sameLine('  Playing  “Glass Lanterns”   in Music. '), sameLine('playing "glass lanterns" in music.'));
  assert.equal(sameLine('Playing ‘Glass Lanterns’ in Music.'), sameLine('Playing Glass Lanterns in Music.'));
  assert.notEqual(sameLine('Playing “Glass Lanterns” in Music.'), sameLine('Playing “Glass Lanterns” in Spotify.'));
  assert.notEqual(sameLine('Paused Music.'), sameLine('Paused Music'), 'the closing stop is part of it');
});
proves({ ...C, id: 'v6888.s6.t1.deedResult_says_done_or_not_done_on_that_turn_with_the_line_he_heard', sourceRef: 'hostText.ts deedResult' }, () => {
  assert.equal(deedResult('Paused Music.', 'done'), 'Done on that turn. LocAI told Ty then: "Paused Music."');
  for (const o of ['not-done', 'declined', 'asked', 'failed', '']) assert.equal(deedResult('Music didn\'t start playing.', o), 'Not done on that turn. LocAI told Ty then: "Music didn\'t start playing."', `outcome ${JSON.stringify(o)}`);
});

/* ── T2: what Music did, in words (mac/commands.ts doneLine, notStarted, runMacCommands) ── */
const PLAY: MacCommand = { kind: 'play', app: 'music', what: 'Glass Lanterns', whatIs: 'album' };
proves({ ...C, id: 'v6888.s6.t2.a_named_play_says_playing_only_when_played_and_says_what_Music_did_otherwise', sourceRef: 'mac/commands.ts doneLine, PLAYABLE_STATUS' }, () => {
  assert.equal(doneLine(PLAY, { played: true, title: 'Glass Lanterns', artist: 'The Made-Up Quartet' }), 'Playing “Glass Lanterns” by The Made-Up Quartet in Music.');
  assert.equal(doneLine(PLAY, { played: false, found: true, title: 'Glass Lanterns', artist: 'The Made-Up Quartet', state: 'stopped' }), 'Music found “Glass Lanterns” by The Made-Up Quartet, but it didn\'t start playing.');
  assert.equal(doneLine(PLAY, { played: false, found: true, title: 'Glass Lanterns', state: 'stopped' }), 'Music found “Glass Lanterns”, but it didn\'t start playing.', 'no artist, no "by"');
  const why = ' Music lists it as “ineligible”; playing it in Music itself shows what it needs.';
  assert.equal(doneLine(PLAY, { played: false, found: true, title: 'Glass Lanterns', artist: 'The Made-Up Quartet', cloudStatus: 'ineligible' }), `Music found “Glass Lanterns” by The Made-Up Quartet, but it didn't start playing.${why}`);
  assert.equal(doneLine(PLAY, { played: false, found: true, title: 'Glass Lanterns', cloudStatus: ' Ineligible ' }), `Music found “Glass Lanterns”, but it didn't start playing.${why}`, 'read as Music wrote it, trimmed and in lower case');
  for (const ok of ['purchased', 'matched', 'uploaded', 'subscription', 'duplicate', 'unknown', '']) assert.equal(doneLine(PLAY, { played: false, found: true, title: 'Glass Lanterns', cloudStatus: ok }), 'Music found “Glass Lanterns”, but it didn\'t start playing.', `"${ok}" is one of Music's own words for a track it can play: no reason sentence`);
  assert.equal(doneLine(PLAY, { played: false, searched: true }), 'I couldn\'t start “Glass Lanterns” myself, so I opened Music\'s search for it.', 'searched: the old line');
  assert.equal(doneLine(PLAY, { played: false }), 'I couldn\'t start “Glass Lanterns” in Music.');
  assert.equal(doneLine({ kind: 'media', app: 'music', action: 'play' }, { done: false, state: 'stopped' }), 'Music didn\'t start playing.');
  assert.equal(doneLine({ kind: 'media', app: 'music', action: 'play' }, { done: true, state: 'playing' }), 'Playing in Music.');
  assert.equal(doneLine({ kind: 'media', app: 'music', action: 'pause' }, { done: false }), 'Paused Music.', 'only a play press says it did not start');
});
proves({ ...C, id: 'v6888.s6.t2.notStarted_is_true_for_a_named_play_not_played_and_a_play_press_left_not_playing_and_for_nothing_else', sourceRef: 'mac/commands.ts notStarted' }, () => {
  assert.equal(notStarted(PLAY, { played: true }), false); assert.equal(notStarted(PLAY, { played: false, found: true }), true); assert.equal(notStarted(PLAY, { played: false, searched: true }), true); assert.equal(notStarted(PLAY, null), true);
  assert.equal(notStarted({ kind: 'media', app: 'music', action: 'play' }, { done: false }), true); assert.equal(notStarted({ kind: 'media', app: 'music', action: 'play' }, { done: true }), false);
  assert.equal(notStarted({ kind: 'media', app: 'music', action: 'play' }, null), false, 'no answer about the state: as before');
  assert.equal(notStarted({ kind: 'media', app: 'music', action: 'pause' }, { done: false }), false); assert.equal(notStarted({ kind: 'time_left' }, null), false);
});
await provesAsync({ ...C, id: 'v6888.s6.t2.a_play_that_did_not_start_is_not_done_and_a_second_command_after_it_is_not_run', sourceRef: 'mac/commands.ts runMacCommands step (notStarted → not-done), the loop that stops after a step that is not done' }, async () => {
  const ctx = () => { const routes: Array<Record<string, any>> = []; return { routes, c: { currentTurnId: 'tt', sessionId: 's', signal: new AbortController().signal, onRoute: (r: Record<string, any>) => routes.push(r) } as unknown as TaiResponderContext }; };
  for (const [name, first, value, line] of [
    ['found, not started', PLAY, { played: false, found: true, title: 'Glass Lanterns', cloudStatus: 'ineligible' }, 'Music found “Glass Lanterns”, but it didn\'t start playing. Music lists it as “ineligible”; playing it in Music itself shows what it needs.'],
    ['searched', PLAY, { played: false, searched: true }, 'I couldn\'t start “Glass Lanterns” myself, so I opened Music\'s search for it.'],
    ['a play press', { kind: 'media', app: 'music', action: 'play' } as MacCommand, { done: false, state: 'stopped' }, 'Music didn\'t start playing.'],
  ] as const) {
    resetMacCommandsForTests(); const seen: string[] = [], { routes, c } = ctx();
    const said = await runMacCommands([first, { kind: 'time_left' }], c, 'owner-intent', { dispatch: (async (req: { id: string }) => { seen.push(req.id); return { status: 'ran', result: { value } }; }) as never, snapshot: (async () => ({ entries: [] })) as never, now: () => T0 });
    assert.equal(said, line, name); assert.equal(seen.length, 1, `${name}: the second command was not run`);
    const steps = routes.find(r => r.macCommand)?.macCommand.steps; assert.equal(steps.length, 1); assert.equal(steps[0].outcome, 'not-done', `${name}: the step is not done`);
    assert.equal(routes.find(r => r.macCommand)?.macCommand.outcome, 'not-done');
  }
  resetMacCommandsForTests(); const seen: string[] = [], { routes, c } = ctx();
  await runMacCommands([PLAY, { kind: 'media', app: 'music', action: 'pause' }], c, 'owner-intent', { dispatch: (async (req: { id: string }) => { seen.push(req.id); return { status: 'ran', result: { value: req.id === 'mac.media.play' ? { played: true, title: 'Glass Lanterns' } : { done: true } } }; }) as never, snapshot: (async () => ({ entries: [] })) as never, now: () => T0 });
  assert.deepEqual(seen, ['mac.media.play', 'mac.media.control'], 'a play that played lets the second command run'); assert.deepEqual(routes.find(r => r.macCommand)?.macCommand.steps.map((s: { outcome: string }) => s.outcome), ['done', 'done']);
});
proves({ ...C, id: 'v6888.s6.t2.MediaModule_swift_play_reads_player_state_the_current_tracks_persistent_id_and_cloud_status_and_control_waits_for_playing_only_for_play', sourceRef: 'Senses MediaModule.swift (read as text: Swift does not compile here)' }, () => {
  const src = readFileSync('scripts/tai-native/Senses/MediaModule.swift', 'utf8');
  const play = /func musicPlayScript[\s\S]*?\n\}\n/.exec(src)?.[0] ?? '', wait = /func playingWait\(seconds: Int\) -> String \{ "([^"\n]*)" \}/.exec(src)?.[1] ?? '', ctl = /func mediaControlScript[\s\S]*?\n\}\n/.exec(src)?.[0] ?? '';
  assert.ok(play && wait && ctl, 'the three pieces are found');
  // v6.8.8.9 s6 (M1): the wait is built from its seconds (5 reads a second, 0.2 s apart): 3 s usually (15 reads), longer when this play started the app (media-limits.mjs MEDIA_PLAYING_WAIT, held equal in media-limits.test.mjs)
  assert.match(wait, /repeat \\\(max\(1, seconds \* 5\)\) times[\s\S]*if player state is playing then exit repeat[\s\S]*delay 0\.2/, 'it waits for the player to be playing, a read every 0.2 s');
  assert.match(src, /let PLAYING_WAIT = playingWait\(seconds: MEDIA_PLAYING_WAIT_USUAL_SECONDS\)/, 'a plain control waits the usual three seconds'); assert.match(src, /let MEDIA_PLAYING_WAIT_USUAL_SECONDS = 3\b/);
  assert.match(play, /PLAYING_WAIT/, 'the named play waits for it'); assert.match(play, /player state as text/, 'then reads the player state');
  assert.match(play, /persistent ID of current track\) is \(persistent ID of want\)/, 'and whether the current track is the one it asked for');
  assert.match(play, /current playlist\) is \(name of want\)/, 'or the current playlist, for a playlist'); assert.match(play, /cloud status of want/, 'and the track\'s cloud status');
  assert.ok(!/func mediaScript\b/.test(src), 'the old single script is gone'); assert.match(ctl, /if action != "play" \{ return boundedScript\(app: name, seconds: seconds, body: verb\) \}/, 'any other control is one line with no wait (X1: bounded, the verb alone as the body)');
  assert.match(ctl, /play\\n  \\\(PLAYING_WAIT\)\\n  return \(player state as text\)/, 'a play press waits for playing and returns the state');
});

/* ── T3: one browser command (mac/macCommand.ts) ── */
const BROWSERS = ['Safari', 'Google Chrome', 'Firefox'];
const search = (target: string, extra: Partial<Extract<MacCommand, { kind: 'browser' }>> = {}): MacCommand => ({ kind: 'browser', browser: null, action: 'search', target, engine: null, ...extra });
proves({ ...C, id: 'v6888.s6.t3.SEARCH_ENGINES_is_one_list_in_macCommand_and_still_re_exported_from_mac_commands', sourceRef: 'mac/macCommand.ts SEARCH_ENGINES, engineKey; mac/commands.ts re-export' }, () => {
  assert.equal(ENGINES_FROM_COMMANDS, SEARCH_ENGINES); assert.equal(SEARCH_ENGINES.brave!.name, 'Brave Search'); assert.equal(SEARCH_ENGINES.duckduckgo!.name, 'DuckDuckGo');
  assert.equal(engineKey('Brave Search'), 'brave'); assert.equal(engineKey('Duck Duck Go'), 'duckduckgo'); assert.equal(engineKey('duckduckgo'), 'duckduckgo'); assert.equal(engineKey('Google'), 'google');
});
proves({ ...C, id: 'v6888.s6.t3.withEngineFromWords_takes_an_engine_named_first_in_the_words_and_leaves_everything_else_alone', sourceRef: 'mac/macCommand.ts withEngineFromWords' }, () => {
  assert.deepEqual(withEngineFromWords(search('google garden trellis kits')), search('garden trellis kits', { engine: 'Google' }));
  assert.deepEqual(withEngineFromWords(search('Bing  tide tables')), search('tide tables', { engine: 'Bing' }), 'case and spacing');
  assert.deepEqual(withEngineFromWords(search('Brave Search tide tables')), search('tide tables', { engine: 'Brave Search' }), 'two words');
  assert.deepEqual(withEngineFromWords(search('Brave tide tables')), search('tide tables', { engine: 'Brave Search' }), 'one word');
  assert.deepEqual(withEngineFromWords(search('Duck Duck Go tide tables')), search('tide tables', { engine: 'DuckDuckGo' }), 'three words');
  assert.deepEqual(withEngineFromWords(search('duckduckgo tide tables')), search('tide tables', { engine: 'DuckDuckGo' }));
  assert.deepEqual(withEngineFromWords(search('google')), search('google'), 'never empties the target');
  assert.equal(withEngineFromWords(search('Brave Search')).target.length > 0, true, 'never empties the target, even when the words are only an engine\'s name');
  assert.deepEqual(withEngineFromWords(search('tide tables google')), search('tide tables google'), 'the name must come first');
  assert.deepEqual(withEngineFromWords(search('google tide tables', { engine: 'Bing' })), search('google tide tables', { engine: 'Bing' }), 'a search with an engine already is left');
  const page = { kind: 'browser', browser: null, action: 'open', target: 'google tide tables', engine: null } as MacCommand; assert.deepEqual(withEngineFromWords(page), page, 'a page is left');
  for (const other of [{ kind: 'open_app', name: 'Google' }, { kind: 'time_left' }, { kind: 'shortcut', name: 'google tide' }] as MacCommand[]) assert.deepEqual(withEngineFromWords(other), other, `${other.kind} is left`);
});
proves({ ...C, id: 'v6888.s6.t3.browserOfName_is_the_one_browser_all_of_whose_name_words_include_the_names_words', sourceRef: 'mac/macCommand.ts browserOfName' }, () => {
  assert.equal(browserOfName('Chrome', BROWSERS), 'Google Chrome'); assert.equal(browserOfName('google chrome', BROWSERS), 'Google Chrome'); assert.equal(browserOfName('Safari', BROWSERS), 'Safari'); assert.equal(browserOfName('Firefox.app', BROWSERS), 'Firefox');
  assert.equal(browserOfName('Notes', BROWSERS), null, 'none'); assert.equal(browserOfName('', BROWSERS), null);
  assert.equal(browserOfName('Chrome', ['Google Chrome', 'Google Chrome Canary']), null, 'several: null'); assert.equal(browserOfName('Google', ['Google Chrome', 'Firefox']), 'Google Chrome');
  assert.equal(browserOfName('Chrome', []), null);
});
proves({ ...C, id: 'v6888.s6.t3.wholeBrowserCommands_joins_opening_a_browser_and_a_search_in_one_browser_command_and_leaves_everything_else', sourceRef: 'mac/macCommand.ts wholeBrowserCommands' }, () => {
  const joined = (browser: string, target: string, engine: string | null) => ({ kind: 'browser', browser, action: 'search', target, engine } as MacCommand);
  // the private cloud's shape: open the browser as an app, then a search whose words begin with the engine
  assert.deepEqual(wholeBrowserCommands([{ kind: 'open_app', name: 'Chrome' }, search('google garden trellis kits')], BROWSERS), { cmds: [joined('Google Chrome', 'garden trellis kits', 'Google')], joined: 0 });
  // the one browser call with the engine in the words and no engine
  assert.deepEqual(wholeBrowserCommands([search('google garden trellis kits', { browser: 'Google Chrome' })], BROWSERS), { cmds: [joined('Google Chrome', 'garden trellis kits', 'Google')], joined: null });
  // order search-then-open also joins; its place is the browser command's
  assert.deepEqual(wholeBrowserCommands([search('bing tide tables'), { kind: 'open_app', name: 'Firefox' }], BROWSERS), { cmds: [joined('Firefox', 'tide tables', 'Bing')], joined: 1 });
  // a page joins too
  assert.deepEqual(wholeBrowserCommands([{ kind: 'open_app', name: 'Safari' }, { kind: 'browser', browser: null, action: 'open', target: 'example.org', engine: null }], BROWSERS).cmds, [{ kind: 'browser', browser: 'Safari', action: 'open', target: 'example.org', engine: null }]);
  // the browser the search names is the same one, by another form of its name: joined
  assert.equal(wholeBrowserCommands([{ kind: 'open_app', name: 'Chrome' }, search('tide tables', { browser: 'Google Chrome' })], BROWSERS).joined, 0);
  // a browser command naming another browser: not joined, both stay as they were
  const other = [{ kind: 'open_app', name: 'Chrome' } as MacCommand, search('tide tables', { browser: 'Firefox' })];
  assert.deepEqual(wholeBrowserCommands(other, BROWSERS), { cmds: other, joined: null });
  // opening an app that is not a browser: not joined
  const notes = [{ kind: 'open_app', name: 'Notes' } as MacCommand, search('tide tables')];
  assert.deepEqual(wholeBrowserCommands(notes, BROWSERS), { cmds: notes, joined: null });
  // an engine is still taken from the words when nothing joins
  assert.deepEqual(wholeBrowserCommands([search('google tide tables')], BROWSERS), { cmds: [joined(null as never, 'tide tables', 'Google')], joined: null });
  // no browser on the Mac to match: left
  assert.equal(wholeBrowserCommands([{ kind: 'open_app', name: 'Chrome' }, search('tide tables')], []).joined, null);
  // an app that is a browser with no page or search after it: left as an app
  const alone = [{ kind: 'open_app', name: 'Chrome' } as MacCommand]; assert.deepEqual(wholeBrowserCommands(alone, BROWSERS), { cmds: alone, joined: null });
});
await provesAsync({ ...C, id: 'v6888.s6.t3.the_private_clouds_two_on_this_mac_calls_run_as_one_browser_command_with_that_browser_and_the_engine', sourceRef: 'turn/deepTools.ts runDeepTool (deps.browsers; route deepTool.joined, notRun)' }, async () => {
  const routes: Array<Record<string, any>> = [], ran: MacCommand[][] = [];
  const seat = { source: 'qwen-local', label: 'seat', streaming: true, model: { requested: 's', resolved: 's' }, respond: async () => 'seat says' } as unknown as TaiResponder;
  const context = { onText: () => {}, onRoute: (r: Record<string, any>) => routes.push(r), currentTurnId: 't-b', sessionId: 's', signal: new AbortController().signal } as unknown as TaiResponderContext;
  const calls: DeepToolCall[] = [{ id: 'c1', name: 'on_this_mac', arguments: JSON.stringify({ kind: 'open_app', name: 'Chrome' }) },
    { id: 'c2', name: 'on_this_mac', arguments: JSON.stringify({ kind: 'browser', action: 'search', target: 'google garden trellis kits' }) }];
  const r = await runDeepTool({ text: 'Open Chrome and google garden trellis kits.', words: '', calls, context, seat, deps: { browsers: () => BROWSERS, mac: (async (cmds: MacCommand[]) => { ran.push(cmds); return 'Searched garden trellis kits in Google Chrome.'; }) as never } });
  assert.equal(ran.length, 1); assert.deepEqual(ran[0], [{ kind: 'browser', browser: 'Google Chrome', action: 'search', target: 'garden trellis kits', engine: 'Google' }], 'one browser command, that browser, that engine, the words without the engine\'s name');
  const tool = routes.find(x => x.deepTool)!.deepTool; assert.equal(tool.joined, 'on_this_mac'); assert.equal(tool.notRun, undefined, 'the joined call is not listed as not run'); assert.deepEqual(tool.called, ['on_this_mac', 'on_this_mac']);
  assert.ok(r, 'it answered');
  // the same shape as the one call: engine in the words, none given
  routes.length = 0; ran.length = 0;
  await runDeepTool({ text: 'Google garden trellis kits in Chrome.', words: '', calls: [{ id: 'c3', name: 'on_this_mac', arguments: JSON.stringify({ kind: 'browser', browser: 'Chrome', action: 'search', target: 'google garden trellis kits' }) }], context, seat, deps: { browsers: () => BROWSERS, mac: (async (cmds: MacCommand[]) => { ran.push(cmds); return 'ok.'; }) as never } });
  assert.deepEqual(ran[0], [{ kind: 'browser', browser: 'Chrome', action: 'search', target: 'garden trellis kits', engine: 'Google' }]); assert.equal(routes.find(x => x.deepTool)!.deepTool.joined, undefined);
});
await provesAsync({ ...C, id: 'v6888.s6.t3.the_on_device_read_of_open_a_browser_and_search_in_it_is_one_command_first_open_then_none_with_joined_in_the_trace', sourceRef: 'router/commandRead.ts readCommand (simple) settle → wholeBrowserCommands' }, async () => {
  const askTools = (async () => ({ calls: [{ name: 'open', arguments: { which: 'app', target: 'Chrome' } }, { name: 'open', arguments: { which: 'search', target: 'Google garden trellis kits', browser: 'default' } }], ms: 5, toolMode: 'required' })) as never;
  let t = 100;
  const read = await readCommand('Open Chrome and google garden trellis kits.', { candidate: 'simple', ask: (async () => ({ values: { act: true }, ms: 1 })) as never, askTools, choices: { browsers: BROWSERS, shortcuts: [] }, now: () => (t += 5) } as ReadOptions);
  assert.equal(read.commands.length, 1); assert.deepEqual(read.commands[0], { kind: 'browser', browser: 'Google Chrome', action: 'search', target: 'garden trellis kits', engine: 'Google' });
  assert.equal(read.readings.length, 1); assert.equal(read.readings[0]!.kind, 'browser'); assert.equal(read.first, 'open'); assert.equal(read.then, 'open', 'what it called, in its own words: both were calls to open'); assert.equal(read.trace.joined, 'open', 'the opening it took in is named in the trace');
  assert.equal(read.trace.named.length, 2, 'what came is kept in the trace as it came');
});

finishEvidenceSuite('v6.8.8.8 s6 Gate T: what she says she did is true');
