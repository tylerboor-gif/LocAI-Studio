// v6.8.8.9 session 1, Gate E (E1, E2): the on-device command read is bounded (COMMAND_READ_BOUND_MS), open and respond together.
// E1  askToolsBy: open's deadline is what is left of the bound, respond's too; a respond that never ends returns at the bound with
//     the calls received by then and `bound: true`, without waiting for the toolResult answers or the close.
// E2  with no call received at the bound it throws code 'read-bound'; readCommand turns that into no command with trace.bound;
//     readCommandsFirst returns readBound true; the route record (commandFirst.readBound) carries it; a normal read has no such key.
// Real modules: router/commandRead.ts askToolsBy, readCommand; router/router.ts readCommandsFirst; brains/hybridBrain.ts (route record).
// Stubbed: Apple's model (a scripted ToolRouteInvoke). A controllable made-up clock is injected so the race timer is short; one case
// uses the real clock and waits the real bound (about 6 s). No Mac, no model, no network. $0.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { COMMAND_READ_BOUND_MS, READ_BOUND_CODE, READ_KINDS, askToolsBy, commandTools, readCommand, type CommandAsk, type CommandAskTools, type ToolRouteInvoke } from '../../src/utils/tai/router/commandRead';
import { createTypedRouter, readCommandsFirst, type Decide, type Facts } from '../../src/utils/tai/router/router';
import { createHybridBrain } from '../../src/utils/tai/brains/hybridBrain';
import type { MacCommand } from '../../src/utils/tai/mac/macCommand';
import type { TaiResponder, TaiResponderContext } from '../../src/utils/tai/responder';
import { proves, provesAsync, finishEvidenceSuite } from '../support/evidence';
import { ALONE_COMMAND_KINDS, resetCommandKindsForTests } from '../../src/utils/tai/router/commandRead';
// v6.9.1 s1 (rule 19): no kind is read on this Mac by default now (LIVE_COMMAND_KINDS is []); the read is kept, so it is proven with the
// kinds lit, as when he puts them on this Mac (ALONE_COMMAND_KINDS is the same seven, in the same order, that were live before).
resetCommandKindsForTests(ALONE_COMMAND_KINDS);

const C = { claim: undefined as never, evidence: 'production-behavior' as const };
type Op = 'open' | 'respond' | 'toolResult' | 'close';
const TOOLS = commandTools({ shortcuts: [], browsers: ['Safari'] });
const toolCall = (name: string, args: unknown, callId = `call-${name}`) => ({ type: 'toolCall', name, callId, arguments: args });
const NEVER = new Promise<never>(() => {});
const PAUSE = toolCall('media', { app: 'music', action: 'pause' });

/** A scripted Apple model. `openCostMs` moves the injected clock when open runs (a slow open); respond streams its chunks and then
 *  hangs (`hang`) or answers; close can hang too. */
function rig(o: { chunks?: unknown[]; hang?: boolean; openCostMs?: number; hangClose?: boolean; hangToolResult?: boolean } = {}) {
  let t = 0; const log: Array<{ op: Op; deadlineMs: number }> = [];
  const invoke: ToolRouteInvoke = async (op, _args, opts) => {
    log.push({ op, deadlineMs: opts.deadlineMs });
    if (op === 'open') { t += o.openCostMs ?? 0; return {}; }
    if (op === 'respond') { for (const c of o.chunks ?? []) opts.onChunk?.(c); if (o.hang) await NEVER; return { text: 'done' }; }
    if (op === 'toolResult') { if (o.hangToolResult) await NEVER; return {}; }
    if (o.hangClose) await NEVER; return {};
  };
  return { invoke, log, now: () => t, of: (op: Op) => log.filter(l => l.op === op) };
}
const ACT_YES: CommandAsk = async () => ({ values: { act: true }, ms: 1 });
// v6.9.1 s1 (rule 19): "Pause the music." alone is a reflex now (router/tier0Reflex.ts), done with no read, so the sentence is a longer one.
const SAID = 'Pause the music in the kitchen.';

proves({ ...C, id: 'v6889.s1.e1.the_command_read_bound_is_6000_ms_and_its_code_is_read_bound', sourceRef: 'router/commandRead.ts COMMAND_READ_BOUND_MS, READ_BOUND_CODE' }, () => {
  assert.equal(COMMAND_READ_BOUND_MS, 6000); assert.equal(READ_BOUND_CODE, 'read-bound');
});

await provesAsync({ ...C, id: 'v6889.s1.e1.a_normal_fast_read_is_unchanged_has_no_bound_key_and_closes_its_session', sourceRef: 'router/commandRead.ts askToolsBy' }, async () => {
  const s = rig({ chunks: [PAUSE] });
  const r = await askToolsBy(SAID, s.invoke, { now: s.now, id: () => 's' })('i', TOOLS);
  assert.ok(!('bound' in r), 'no bound key on a read that ended in time'); assert.deepEqual(r.calls.map(c => c.name), ['media']); assert.equal(r.reply, 'done');
  assert.deepEqual(s.log.map(l => l.op), ['open', 'respond', 'toolResult', 'close'], 'the session is closed, after its answers');
  assert.equal(s.of('open')[0]!.deadlineMs, 6000, 'open: the bound is the lesser of 15000 and what is left'); assert.equal(s.of('respond')[0]!.deadlineMs, 6000, 'respond: the lesser of 20000 and what is left');
  const none = await askToolsBy(SAID, rig().invoke, { now: () => 0, id: () => 's' })('i', TOOLS); assert.ok(!('bound' in none)); assert.deepEqual(none.calls, [], 'a read that ended in time with no call is not a bound');
});

await provesAsync({ ...C, id: 'v6889.s1.e1.a_slow_open_eats_into_the_same_bound_open_and_respond_deadlines_are_what_is_left', sourceRef: 'router/commandRead.ts askToolsBy (left)' }, async () => {
  const s = rig({ chunks: [PAUSE], openCostMs: 4500 });
  const r = await askToolsBy(SAID, s.invoke, { now: s.now, id: () => 's' })('i', TOOLS);
  assert.equal(s.of('open')[0]!.deadlineMs, 6000, 'open was given the whole bound'); assert.equal(s.of('respond')[0]!.deadlineMs, 1500, 'respond is given what the slow open left');
  assert.ok(!('bound' in r), 'it still ended in time');
  // a slow open that used the whole bound: respond has 1 ms at least, never zero or negative
  const gone = rig({ chunks: [PAUSE], openCostMs: 7000, hang: true }); const g = await askToolsBy(SAID, gone.invoke, { now: gone.now, id: () => 's' })('i', TOOLS);
  assert.equal(gone.of('respond')[0]!.deadlineMs, 1); assert.equal(g.bound, true); assert.deepEqual(g.calls.map(c => c.name), ['media']);
});

await provesAsync({ ...C, id: 'v6889.s1.e1.a_respond_that_never_ends_returns_at_the_bound_with_the_calls_received_and_bound_true_without_waiting_for_the_answers_or_the_close', sourceRef: 'router/commandRead.ts askToolsBy (race, bound)' }, async () => {
  // the injected clock says 5,990 ms are spent by the time respond begins: the race timer is about 10 ms
  const s = rig({ chunks: [PAUSE, toolCall('timer', { action: 'set', amount: '30', unit: 'seconds' })], hang: true, openCostMs: 5990, hangClose: true, hangToolResult: true });
  const r = await askToolsBy(SAID, s.invoke, { now: s.now, id: () => 's' })('i', TOOLS);
  assert.equal(r.bound, true); assert.deepEqual(r.calls.map(c => c.name), ['media', 'timer'], 'the calls received before the bound'); assert.equal(r.reply, null);
  assert.equal(s.of('respond')[0]!.deadlineMs, 10); assert.ok(s.of('close').length === 1, 'the session is still closed (not waited for)'); assert.equal(s.of('toolResult').length, 2, 'each call was still answered, not waited for');
});

await provesAsync({ ...C, id: 'v6889.s1.e1.with_the_real_clock_a_read_whose_respond_hangs_returns_within_about_6_5_seconds_though_close_and_answers_hang', sourceRef: 'router/commandRead.ts askToolsBy (real setTimeout race)' }, async () => {
  const s = rig({ chunks: [PAUSE], hang: true, hangClose: true, hangToolResult: true }); const t0 = Date.now();
  const r = await askToolsBy(SAID, s.invoke, { id: () => 's' })('i', TOOLS); const took = Date.now() - t0;
  assert.equal(r.bound, true); assert.deepEqual(r.calls.map(c => c.name), ['media']);
  assert.ok(took >= 5900 && took < 6500, `returned at the bound, ${took} ms`); assert.ok(r.ms! >= 5900 && r.ms! < 6500, `its own ms ${r.ms}`);
});

await provesAsync({ ...C, id: 'v6889.s1.e2.no_call_by_the_bound_throws_read_bound_and_readCommand_gives_no_command_with_trace_bound', sourceRef: 'router/commandRead.ts askToolsBy, readCommand readWith' }, async () => {
  const s = rig({ hang: true, openCostMs: 5990 });
  await assert.rejects(askToolsBy(SAID, s.invoke, { now: s.now, id: () => 's' })('i', TOOLS), (e: unknown) => (e as { code?: string }).code === 'read-bound');
  assert.equal(s.of('close').length, 1, 'closed all the same');
  const w = rig({ hang: true, openCostMs: 5990 });
  const read = await readCommand(SAID, { candidate: 'simple', ask: ACT_YES, askTools: askToolsBy(SAID, w.invoke, { now: w.now, id: () => 's' }), choices: {}, now: w.now });
  assert.deepEqual(read.commands, [], 'no command'); assert.equal(read.trace?.bound, true, 'the trace says the read reached its bound');
  // a read that ended in time with no call is not marked
  const q = rig(); const quiet = await readCommand(SAID, { candidate: 'simple', ask: ACT_YES, askTools: askToolsBy(SAID, q.invoke, { now: q.now, id: () => 's' }), choices: {}, now: q.now });
  assert.ok(!quiet.trace?.bound, 'not bound'); assert.deepEqual(quiet.commands, []);
  // an error that is not the bound still throws as before
  await assert.rejects(readCommand(SAID, { candidate: 'simple', ask: ACT_YES, askTools: (async () => { throw Object.assign(new Error('x'), { code: 'other' }); }) as unknown as CommandAskTools, choices: {}, now: w.now }), /x/);
});

const readDeps = (askTools: CommandAskTools) => ({ commandRead: () => 'simple' as const, ask: () => ACT_YES, askTools: () => askTools, kinds: () => READ_KINDS, prewarm: () => undefined, shortcutNames: () => [] as string[], browserNames: () => ['Safari'], appFound: () => true, timersRunning: () => 1 });
const boundTools = (calls: unknown[] = []): CommandAskTools => (async () => { const s = rig({ chunks: calls, hang: true, openCostMs: 5990 }); return askToolsBy(SAID, s.invoke, { now: s.now, id: () => 's' })('i', TOOLS); }) as CommandAskTools;
const fastTools: CommandAskTools = (async () => ({ calls: [{ name: 'media', arguments: { app: 'music', action: 'pause' } }], ms: 1, order: 'model' as const })) as unknown as CommandAskTools;

await provesAsync({ ...C, id: 'v6889.s1.e2.readCommandsFirst_returns_readBound_true_when_the_read_reached_its_bound_and_not_otherwise', sourceRef: 'router/router.ts readCommandsFirst' }, async () => {
  const hit = await readCommandsFirst(SAID, undefined, readDeps(boundTools()));
  assert.equal(hit?.readBound, true); assert.deepEqual(hit?.commands, []);
  const withCall = await readCommandsFirst(SAID, undefined, readDeps(boundTools([PAUSE])));
  assert.equal(withCall?.readBound, true, 'the bound with a call received: the call is read and the bound still recorded'); assert.deepEqual(withCall?.commands.map(c => c.kind), ['media']);
  const fine = await readCommandsFirst(SAID, undefined, readDeps(fastTools)); assert.ok(fine && !('readBound' in fine), 'no readBound key on a normal read'); assert.deepEqual(fine.commands.map(c => c.kind), ['media']);
});

await provesAsync({ ...C, id: 'v6889.s1.e2.the_route_record_carries_commandFirst_readBound_only_when_the_read_reached_its_bound', sourceRef: 'brains/hybridBrain.ts commandFirst record; sessionProtocol.ts' }, async () => {
  const build = (askTools: CommandAskTools) => {
    const apple = { prepare: async () => {}, prewarm: async () => {}, close: async () => {}, offeredToolNames: () => [], summarize: async () => ({ summary: '', ms: 0 }), lastReplyRef: () => ({ id: 'r' }), discardReply: () => {}, respond: async () => 'Apple answers.' };
    const deep = { source: 'qwen-local', label: 'deep', streaming: true, model: { requested: 'q', resolved: 'q' }, prepare: async () => {}, respond: async (_t: string, c: TaiResponderContext) => { c.onText?.('Deep answers.'); return 'Deep answers.'; } };
    const brain = createHybridBrain({ qwen: deep as never, apple: apple as never, hub: null, localBrain: (() => ({ preference: 'automatic', windowBasis: 'runtime-reported' })) as never, qwenHeadStart: () => false, assists: false, decisionHoldMs: 0, lateDecisionCapMs: 0,
      route: createTypedRouter({ decide: (async () => ({ values: { intent: 'quick-fact', fast_lane_ok: true, needs_fresh_information: false, reasoning_depth: 'light', needs_frontier: false }, ms: 1 })) as unknown as Decide, facts: (async () => ({ values: { request: 'none' }, ms: 1 })) as Facts, rules: async () => ({ rules: [] }) as never, record: () => {} }),
      deepFirstReady: async () => true, commandFirst: ((text: string, signal: AbortSignal | undefined) => readCommandsFirst(text, signal, readDeps(askTools))) as never,
      macCommand: (async (_c: readonly MacCommand[], c: TaiResponderContext) => { c.onText?.('Ran.'); return { said: 'Ran.', tried: null }; }) as never } as never);
    return brain as unknown as TaiResponder & { prepare(s: AbortSignal): Promise<void> };
  };
  const { setArrangementForRun } = await import('../../src/utils/tai/router/intents');
  const routeOf = async (askTools: CommandAskTools) => {
    const brain = build(askTools); await brain.prepare(new AbortController().signal); const routes: Array<Record<string, any>> = [];
    await brain.respond(SAID, { turnIndex: 1, history: [], currentTurnId: 't1', sessionId: 'e2', origin: 'typed', onRoute: (r: Record<string, any>) => { routes.push(r); }, onText: () => {} } as unknown as TaiResponderContext);
    return routes.find(r => r.commandFirst)!.commandFirst as Record<string, unknown>;
  };
  try {
    setArrangementForRun({ arrangement: 'deep-first', deepTools: true });
    assert.equal((await routeOf(boundTools()))['readBound'], true, 'the bound with no call: recorded');
    assert.ok(!('readBound' in (await routeOf(fastTools))), 'a normal read: no key');
  } finally { setArrangementForRun(null as never); }
});

finishEvidenceSuite('v6.8.8.9 session 1 Gate E (tests/ side): the command read is bounded at 6,000 ms, open and respond together; no call at the bound gives no command and says so (trace.bound, readBound on the route)');
