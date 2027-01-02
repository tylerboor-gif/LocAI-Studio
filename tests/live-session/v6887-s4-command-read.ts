// v6.8.8.7 session 4, Gate H5 (rewritten in v6.8.8.8 session 3, Gate R, rule 19): the on-device command read. Real
// router/commandRead.ts (the yes or no, then the tools reader; s7 (rule 19): the first questions and readingOf are gone; the forms are in v6888-s4-gate-r.ts), router/router.ts createTypedRouter with
// stand-in decide / facts / command asks, and the real createHybridBrain with a stand-in Apple, a stand-in deep seat and a
// stand-in Mac command runner (what runs it is tests/live-session/v6887-s4-hands.ts). Made-up sentences and shortcut names; no
// clock; no model; no network. $0.
// Proves: toolOutcome and commandOfReading read each kind and refuse details they cannot use (an app with no name, a media action
// that is not one, a shortcut that is not in his list); the read is off until he puts a kind on this Mac, and then is the one form
// `simple` (v6.9.1 s1 Gate C); the router asks the read's questions
// beside the decision only when it is on, never when a turn LocAI's rules settle or when Apple is down, and a failed read is
// no command; the hybrid runs a decision's command through the runner, says LocAI's line, and asks neither the light seat nor
// the deep seat; a turn LocAI Voice did not settle does not run it.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { COMMAND_READ_CANDIDATES, READ_KINDS, READ_MEDIA_ACTIONS, LIVE_COMMAND_READ, LIVE_COMMAND_KINDS, actQuestionLean, commandTools, toolOutcome, commandOfReading, commandReadNow, type CommandAsk, type CommandAskTools, type CommandReadArrangement } from '../../src/utils/tai/router/commandRead';
import { createTypedRouter, type Decide, type Facts } from '../../src/utils/tai/router/router';
import { turnFactsSchema } from '../../src/utils/tai/router/intents';
import { createHybridBrain } from '../../src/utils/tai/brains/hybridBrain';
import type { MacCommand } from '../../src/utils/tai/mac/macCommand';
import type { TaiResponder, TaiResponderContext } from '../../src/utils/tai/responder';
import { macCommandOf, runDeepTool, type DeepToolCall } from '../../src/utils/tai/turn/deepTools';
import { createDeepSeat } from '../../src/utils/tai/brains/deepSeat';
// v6.9.1 s1 (rule 19): a deep brain's tools are the one list (turn/tools.ts spineTools).
import { spineTools, type TurnTool } from '../../src/utils/tai/turn/tools';
import { offeredActions } from '../../src/utils/tai/turn/spine';
import { proves, provesAsync, finishEvidenceSuite } from '../support/evidence';
import { resetCommandKindsForTests } from '../../src/utils/tai/router/commandRead';

const C = { claim: undefined as never, evidence: 'production-behavior' as const };
type Values = Record<string, unknown>;
const NAMES = ['Yurt Lights On', 'Morning Mode'];
const CHOICES = { shortcuts: NAMES, browsers: ['Safari'] };
/** What a reading becomes, by way of the kind's own answer (readingOf) and then the command LocAI runs (commandOfReading). */
/** s7: the kind's own answer is the tool's call (open for an app, media, shortcut, timer). */
const readingOf = (kind: 'open_app' | 'media' | 'shortcut' | 'timer', v: unknown, choices = CHOICES) => { const o = (v && typeof v === 'object' && !Array.isArray(v) ? v : {}) as Values; return toolOutcome(kind === 'open_app' ? 'open' : kind, kind === 'open_app' ? { which: 'app', target: o.name } : v, choices).reading; };
const cmdOf = (kind: Parameters<typeof readingOf>[0], v: unknown, choices = CHOICES) => { const r = readingOf(kind, v, choices); return r ? commandOfReading(r, 'A made-up sentence.') : null; };

proves({ ...C, id: 'v6887.s4.h5.toolOutcome_and_commandOfReading_read_each_kind_and_refuse_what_the_host_cannot_use', sourceRef: 'router/commandRead.ts toolOutcome, commandOfReading' }, () => {
  assert.deepEqual(cmdOf('open_app', { name: 'Music' }), { kind: 'open_app', name: 'Music' });
  assert.deepEqual(cmdOf('open_app', { name: '  Logic   Pro.app ' }), { kind: 'open_app', name: 'Logic Pro' }, 'the name is cleaned');
  for (const bad of ['', '   ', undefined, null, 7, '/Applications/Music', 'x'.repeat(81)]) assert.equal(cmdOf('open_app', { name: bad }), null, `open_app with ${JSON.stringify(bad)} is no command`);
  assert.deepEqual(cmdOf('media', { app: 'spotify', action: 'next', what: '', what_is: 'none' }), { kind: 'media', app: 'spotify', action: 'next' });
  assert.deepEqual(cmdOf('media', { app: 'none', action: 'pause' }), { kind: 'media', app: 'music', action: 'pause' }, 'no app named: Music');
  assert.deepEqual(cmdOf('media', { action: 'play' }), { kind: 'media', app: 'music', action: 'play' });
  for (const action of ['none', 'stop', 'eject', '', undefined, 3]) assert.equal(cmdOf('media', { app: 'music', action }), null, `media action ${JSON.stringify(action)} is no command`);
  assert.deepEqual(cmdOf('shortcut', { shortcut: 'Morning Mode' }), { kind: 'shortcut', name: 'Morning Mode' });
  assert.equal(cmdOf('shortcut', { shortcut: 'Rm Everything' }), null, 'a shortcut that is not in his list is no command');
  assert.equal(cmdOf('shortcut', { shortcut: 'Morning Mode' }, { shortcuts: [], browsers: [] }), null, 'with no list, none');
  assert.equal(cmdOf('shortcut', { shortcut: 'morning mode' }), null, 'the exact name only'); assert.equal(cmdOf('shortcut', { shortcut: 'none' }), null);
  assert.deepEqual(cmdOf('timer', { action: 'set', amount: '10', unit: 'minutes', label: '' }), { kind: 'set_timer', ms: 600_000, amount: 10, unit: 'minutes', label: null });
  for (const amount of ['0', 'soon', '', undefined, '100000']) assert.equal(cmdOf('timer', { action: 'set', amount, unit: 'minutes' }), null, `a timer of ${JSON.stringify(amount)} is no command`);
  assert.equal(readingOf('timer', { action: 'pause' }, CHOICES), null, 'a timer action that is not one is no reading');
  for (const v of [{}, null, undefined, 'open_app', 7, []]) { assert.equal(readingOf('open_app', v, CHOICES), null, `${JSON.stringify(v)} is none`); assert.equal(readingOf('media', v, CHOICES), null); }
});

proves({ ...C, id: 'v6887.s4.h5.the_questions_and_the_kinds_are_what_is_built_so_far', sourceRef: 'router/commandRead.ts actQuestionLean, commandTools, READ_KINDS, COMMAND_READ_CANDIDATES' }, () => {
  assert.deepEqual([...COMMAND_READ_CANDIDATES], ['simple'], 'one form (v6.8.8.8 s7B Gate L)'); assert.deepEqual([...READ_KINDS], ['open_app', 'media', 'play', 'timer', 'shortcut', 'browser', 'calendar_event', 'reminder']);
  assert.equal(actQuestionLean(NAMES).schema.name, 'TaiMacCommandAct');
  const sm = commandTools(CHOICES).find(t => t.name === 'media')!.fields;
  assert.deepEqual(sm.find(f => f.name === 'app')!.choices, ['music', 'tv', 'spotify']); assert.deepEqual(sm.find(f => f.name === 'action')!.choices, [...READ_MEDIA_ACTIONS], 'she can press four things (and resume, which runs as play) and quit nothing'); assert.deepEqual(READ_MEDIA_ACTIONS.filter(a => a !== 'resume'), ['play', 'pause', 'next', 'previous']);
  assert.deepEqual(commandTools(CHOICES).find(t => t.name === 'shortcut')!.fields[0]!.choices, NAMES, 'his exact names'); assert.ok(!commandTools({ shortcuts: [] }).some(t => t.name === 'shortcut'), 'no shortcuts: no tool');
  // the read's questions are never added to the turn facts: they stay as they were
  assert.ok(!turnFactsSchema(false).fields.some(f => ['first', 'then', 'command', 'act'].includes(f.name)), 'the turn facts carry no command field');
});

// v6.9.1 s1 (rule 19, Gate C): LIVE_COMMAND_KINDS is empty, so the read is off by default; his pills still turn it on.
proves({ ...C, id: 'v6887.s4.h5.the_read_is_on_by_default_with_simple_and_his_switch_turns_it_off', sourceRef: 'router/commandRead.ts commandReadNow, LIVE_COMMAND_READ; router/commandRead.ts commandKindsNow, resetCommandKindsForTests (his pills, s8 R5) (v6.9.1 s1 Gate C)' }, () => {
  try {
    resetCommandKindsForTests();
    assert.equal(LIVE_COMMAND_READ, 'simple', 'the one form is still simple'); assert.deepEqual([...LIVE_COMMAND_KINDS], [], 'no kind is on this Mac by default'); assert.equal(commandReadNow(), null, 'so nothing is read by default');
    resetCommandKindsForTests(['timer', 'browser', 'open_app', 'media']); assert.equal(commandReadNow(), 'simple', 'on with the kinds he puts on this Mac');
    resetCommandKindsForTests([]); assert.equal(commandReadNow(), null, 'off with his switch');
  } finally { resetCommandKindsForTests(); }
  assert.equal(commandReadNow(), null, 'and back to the default');
});

/* ── the router ── */
const BASE = { intent: 'quick-fact', fast_lane_ok: true, needs_fresh_information: false, reasoning_depth: 'light', needs_frontier: false };
const CTX = { turnIndex: 1, currentTurnId: 'r1' } as unknown as TaiResponderContext;
/** What the read is shown (the first question's answer, and each kind's own by its schema's name) and what it asked, in order. */
type Script = { act?: boolean; calls?: Array<{ name: string; arguments: Values }>; fail?: Error };
const OPEN_MUSIC: Script = { calls: [{ name: 'open', arguments: { which: 'app', target: 'Music', browser: 'default' } }] };
const steps = () => { let t = 0; return () => (t += 7); };   // a made-up clock: every reading moves 7 ms; a question takes two (its start and its end), so a read of two questions is 28 ms
function rig(o: { way: CommandReadArrangement | null; script?: Script; names?: string[] } = { way: null }) {
  const calls = { decide: 0, facts: 0, asked: [] as string[] }, records: Array<Record<string, any>> = [], extras: Array<readonly unknown[]> = [], said: string[] = [];
  const decide: Decide = (async () => { calls.decide++; return { values: BASE, ms: 3 }; }) as Decide;
  const facts: Facts = (async (_p: string, _s?: AbortSignal, _e?: unknown, extra: readonly unknown[] = []) => { calls.facts++; extras.push(extra); return { values: { request: 'none' }, ms: 2 }; }) as Facts;
  const sc = o.script ?? { act: false };
  const ask = (said_: string): CommandAsk => async (_i, schema) => { said.push(said_); calls.asked.push(schema.name); if (sc.fail) throw sc.fail; return { values: schema.name === 'TaiMacCommandAct' ? { act: sc.act ?? true } : { first: 'none', then: 'none' }, ms: 1 }; };
  const askTools = (): CommandAskTools => async () => ({ calls: sc.calls ?? [], ms: 1, order: 'model' });
  const route = createTypedRouter({ decide, facts, command: { commandRead: () => o.way, ask, askTools, kinds: () => READ_KINDS, prewarm: () => undefined, shortcutNames: () => o.names ?? NAMES, appFound: () => true, timersRunning: () => 1, now: steps() }, rules: async () => ({ rules: [] }) as never, record: d => { records.push(d); } });
  return { calls, records, extras, said, ask: (text = 'Open Music.', state: Record<string, unknown> = {}) => route(text, CTX, { appleReady: true, ...state } as never) };
}

await provesAsync({ ...C, id: 'v6887.s4.h5.the_router_asks_the_read_only_when_it_is_on_and_reads_its_command', sourceRef: 'router/router.ts createTypedRouter (commandRead; readCommand; RouteDecision.command)' }, async () => {
  const off = rig({ way: null, script: OPEN_MUSIC }), a = await off.ask();
  assert.deepEqual(off.calls.asked, [], 'off: nothing is asked'); assert.equal(a.command, undefined); assert.equal(a.commandRead, undefined); assert.equal(off.calls.decide, 1); assert.equal(off.calls.facts, 1); assert.deepEqual(off.extras, [[]], 'the facts as before');
  assert.equal('command' in off.records.at(-1)!.typed, false, 'the record carries nothing about it');
  const on = rig({ way: 'simple', script: OPEN_MUSIC }), b = await on.ask();
  assert.deepEqual(on.calls.asked, ['TaiMacCommandAct'], 'the yes or no (the reader is a tools session, not a question)'); assert.ok(on.said.every(x => x === 'Open Music.'), 'with his words'); assert.deepEqual(b.command, { kind: 'open_app', name: 'Music' }); assert.equal(b.commandRead, 'simple'); assert.equal(b.tier, 'apple-model');
  assert.deepEqual(on.extras, [[]], 'the read adds nothing to the facts call'); assert.equal(on.records.at(-1)!.typed.command, 'open_app'); assert.equal(on.records.at(-1)!.typed.commandRead, 'simple'); assert.equal(on.records.at(-1)!.timings.commandMs, 21, 'the record carries how long the whole read took (a number)');
  const none = rig({ way: 'simple', script: { act: false } }), n = await none.ask('Do you like Music?'); assert.equal(n.command, undefined, 'none is no command'); assert.equal(none.records.at(-1)!.typed.command, 'none'); assert.deepEqual(none.calls.asked, ['TaiMacCommandAct'], 'one question for a turn that is not a command'); assert.equal(none.records.at(-1)!.typed.commandRead, 'simple');
  const bad = rig({ way: 'simple', script: { calls: [{ name: 'media', arguments: { app: 'music', action: 'stop' } }] } }), x = await bad.ask(); assert.equal(x.command, undefined, 'details the host cannot use: no command');
  const unlisted = rig({ way: 'simple', script: { calls: [{ name: 'shortcut', arguments: { shortcut: 'Rm Everything' } }] } }), u = await unlisted.ask(); assert.equal(u.command, undefined, 'a shortcut not in his list is no command');
  const failed = rig({ way: 'simple', script: { fail: new Error('read failed') } }), f = await failed.ask(); assert.equal(f.command, undefined, 'a failed read is no command'); assert.equal(f.tier, 'apple-model', 'the decision itself stands'); assert.equal(f.schemaValid, true);
  // the questions start before the decision answers: the read adds no wait of its own to it
  const order: string[] = []; let open: () => void = () => {}; const gate = new Promise<void>(r => { open = r; });
  const route = createTypedRouter({ decide: (async () => { order.push('decide'); await gate; return { values: BASE, ms: 1 }; }) as Decide, facts: (async () => { order.push('facts'); await gate; return { values: { request: 'none' }, ms: 1 }; }) as Facts,
    command: { commandRead: () => 'simple', ask: () => (async (_i, schema) => { order.push(schema.name); await gate; return { values: { act: true }, ms: 1 }; }) as CommandAsk, askTools: () => (async () => ({ calls: [{ name: 'media', arguments: { app: 'music', action: 'pause' } }], ms: 1, order: 'model' as const })) as CommandAskTools, kinds: () => READ_KINDS, prewarm: () => undefined, shortcutNames: () => [] }, rules: async () => ({ rules: [] }) as never, record: () => {} });
  const pending = route('Pause the music.', CTX, { appleReady: true } as never); await new Promise(r => setTimeout(r, 20)); assert.deepEqual(order.slice().sort(), ['TaiMacCommandAct', 'decide', 'facts'], 'the decision, the facts and the yes or no are in flight at once'); open();
  assert.deepEqual((await pending).command, { kind: 'media', app: 'music', action: 'pause' });
});

await provesAsync({ ...C, id: 'v6887.s4.h5.no_read_where_the_typed_decision_is_not', sourceRef: 'router/router.ts createTypedRouter (the typed path only)' }, async () => {
  const explicit = rig({ way: 'simple', script: OPEN_MUSIC }), q = await explicit.ask('Ask Qwen about the trip'); assert.equal(q.tier, 'rules'); assert.deepEqual(explicit.calls.asked, [], 'his explicit command to the router is LocAI\'s rule, not a read'); assert.equal(q.command, undefined);
  const down = rig({ way: 'simple', script: OPEN_MUSIC }), d = await down.ask('Open Music.', { appleReady: false }); assert.equal(d.tier, 'keyword-fallback'); assert.deepEqual(down.calls.asked, [], 'no Apple, no read'); assert.equal(d.command, undefined);
});

/* ── the hybrid brain ── */
async function hybrid(o: { script?: Script; way?: CommandReadArrangement | null; mac?: (c: readonly MacCommand[]) => Promise<string> } = {}) {
  const seen = { apple: 0, qwen: 0, discarded: 0, mac: [] as MacCommand[], batches: [] as MacCommand[][], by: [] as string[] }, routes: Array<Record<string, unknown>> = [], said: string[] = [], events: Array<Record<string, any>> = [];
  const decide: Decide = (async () => ({ values: BASE, ms: 1 })) as Decide, facts: Facts = (async () => ({ values: { request: 'none' }, ms: 1 })) as Facts;
  const apple = { prepare: async () => {}, prewarm: async () => {}, close: async () => {}, offeredToolNames: () => [], summarize: async () => ({ summary: '', ms: 0 }), lastReplyRef: () => ({ id: 'r' }), discardReply: () => { seen.discarded++; },
    respond: async (_t: string, c: TaiResponderContext) => { seen.apple++; c.onText?.('Apple answers.'); return 'Apple answers.'; } };
  const qwen = { source: 'qwen-local', label: 'q', streaming: true, model: { requested: 'q', resolved: 'q' }, prepare: async () => {}, respond: async (_t: string, c: TaiResponderContext) => { seen.qwen++; c.onText?.('Qwen answers.'); return 'Qwen answers.'; } };
  const brain = createHybridBrain({ qwen: qwen as never, apple: apple as never, route: createTypedRouter({ decide, facts, command: { commandRead: () => o.way === undefined ? 'simple' : o.way, ask: () => (async (_i, schema) => ({ values: schema.name === 'TaiMacCommandAct' ? { act: (o.script ?? { act: false }).act ?? true } : {}, ms: 1 })) as CommandAsk, askTools: () => (async () => ({ calls: (o.script ?? {}).calls ?? [], ms: 1, order: 'model' as const })) as CommandAskTools, kinds: () => READ_KINDS, prewarm: () => undefined, shortcutNames: () => NAMES, appFound: () => true, timersRunning: () => 1 }, rules: async () => ({ rules: [] }) as never, record: () => {} }), hub: null,
    localBrain: (() => ({ preference: 'automatic', windowBasis: 'runtime-reported' })) as never, qwenHeadStart: () => false, assists: false, decisionHoldMs: 0, lateDecisionCapMs: 0,
    macCommand: (async (cmds: readonly MacCommand[], c: TaiResponderContext) => { seen.mac.push(...cmds); seen.batches.push([...cmds]); seen.by.push('owner-intent'); const line = o.mac ? await o.mac(cmds) : `Done: ${cmds.map(x => x.kind).join(' then ')}.`; c.onText?.(line); return { said: line, tried: null }; }) as never } as never);
  (brain as unknown as { onEvent?: (e: Record<string, any>) => void }).onEvent = (e) => { events.push(e); };
  await (brain as unknown as { prepare(s: AbortSignal): Promise<void> }).prepare(new AbortController().signal);
  let n = 0;
  const turn = async (text: string, extra: Record<string, unknown> = {}) => { n++; routes.length = 0; said.length = 0; const out = await (brain as unknown as TaiResponder).respond(text, { turnIndex: n, history: [], currentTurnId: `t-${n}`, sessionId: 'cmd', origin: 'typed', onRoute: (r: Record<string, unknown>) => { routes.push(r); }, onText: (t: string) => { said.push(t); }, ...extra } as unknown as TaiResponderContext); return { out, routes: [...routes], said: [...said] }; };
  return { seen, turn, events };
}

await provesAsync({ ...C, id: 'v6887.s4.h5.the_hybrid_runs_a_decisions_command_and_asks_no_deep_seat', sourceRef: 'hybridBrain.ts respond (decision.command → opts.macCommand ?? runMacCommand, settle none)' }, async () => {
  const h = await hybrid({ script: { calls: [{ name: 'media', arguments: { app: 'tv', action: 'pause' } }] } });
  const t = await h.turn('Pause the TV.');
  assert.deepEqual(h.seen.batches, [[{ kind: 'media', app: 'tv', action: 'pause' }]], 'the runner got exactly the command (v6.8.8.7 s5 F6: as a list of one)'); assert.deepEqual(h.seen.by, ['owner-intent'], 'read on this Mac');
  assert.equal(t.out, 'Done: media.', 'LocAI\'s line is the turn\'s answer'); assert.deepEqual(t.said, ['Done: media.']); assert.equal(h.seen.qwen, 0, 'the deep seat is not asked'); await new Promise(r => setTimeout(r, 20)); assert.equal(h.seen.discarded, h.seen.apple, 'what Apple began beside the decision (a head start) is dropped and taken out of its session'); assert.ok(!t.said.some(x => /Apple answers/.test(x)), 'none of it was said');
  assert.ok(h.events.some(e => e.type === 'routed' && e.decision.command?.kind === 'media'), 'the route is announced with the command'); assert.ok(h.events.some(e => e.type === 'answered' && e.by === 'none'), 'answered by LocAI (none), not a model');
  // no command: the ordinary path (the light seat answers a light fact)
  const plain = await hybrid({ script: { act: false } }), p = await plain.turn('What is the tallest tree?');
  assert.deepEqual(plain.seen.mac, []); assert.equal(p.out, 'Apple answers.'); assert.equal(plain.seen.apple, 1);
  // the read off: nothing is asked, and the turn goes its way
  const off = await hybrid({ way: null, script: OPEN_MUSIC }), q = await off.turn('Open Music.'); assert.deepEqual(off.seen.mac, [], 'off: nothing runs'); assert.equal(q.out, 'Apple answers.');
  // a turn LocAI Voice did not settle: his next words join it, so nothing runs yet
  const unsettled = await hybrid({ script: OPEN_MUSIC }), u = await unsettled.turn('Open Music.', { turnSettled: false }); assert.deepEqual(unsettled.seen.mac, [], 'an unsettled turn runs no command'); assert.ok(u.out.length > 0);
});

/* ── the deep brain's tools: the same commands, run in the same place ── */
const call = (name: string, args: Record<string, unknown> = {}): DeepToolCall => ({ name, arguments: JSON.stringify(args) } as DeepToolCall);
proves({ ...C, id: 'v6887.s4.h.macCommandOf_reads_a_tool_call_and_refuses_what_it_cannot', sourceRef: 'turn/deepTools.ts macCommandOf' }, () => {
  assert.deepEqual(macCommandOf('open_app', { name: ' Logic Pro.app ' }), { kind: 'open_app', name: 'Logic Pro' }); assert.equal(macCommandOf('open_app', {}), null); assert.equal(macCommandOf('open_app', { name: '/Applications/Music' }), null);
  assert.deepEqual(macCommandOf('control_media', { app: 'Spotify', action: 'NEXT' }), { kind: 'media', app: 'spotify', action: 'next' }, 'case does not matter');
  for (const bad of [{ app: 'finder', action: 'play' }, { app: 'music', action: 'stop' }, { app: 'music' }, {}]) assert.equal(macCommandOf('control_media', bad), null, JSON.stringify(bad));
  assert.deepEqual(macCommandOf('run_shortcut', { name: 'Morning Mode', input: 'go' }), { kind: 'shortcut', name: 'Morning Mode', input: 'go' }); assert.deepEqual(macCommandOf('run_shortcut', { name: 'Morning Mode' }), { kind: 'shortcut', name: 'Morning Mode', input: null });
  assert.equal(macCommandOf('run_shortcut', {}), null); assert.equal(macCommandOf('quit_app', { name: 'Music' }), null, 'there is no quit tool'); assert.equal(macCommandOf('look_up', { query: 'x' }), null);
});

await provesAsync({ ...C, id: 'v6887.s4.h.a_deep_tool_call_runs_through_the_one_runner_and_says_locais_line', sourceRef: 'turn/deepTools.ts runDeepTool (open_app, control_media, run_shortcut → runMacCommand by conductor)' }, async () => {
  const ran: Array<[MacCommand, string]> = [], routes: Array<Record<string, any>> = [], seatSaid: string[] = [];
  const seat = { respond: async (t: string) => { seatSaid.push(t); return 'seat says'; } } as unknown as TaiResponder;
  const context = { sessionId: 's-1', currentTurnId: 't-1', onRoute: (r: Record<string, any>) => routes.push(r), onText: () => {} } as unknown as TaiResponderContext;
  const mac = (async (cmds: readonly MacCommand[], _c: TaiResponderContext, by: string) => { for (const cmd of cmds) ran.push([cmd, by]); return `Ran ${cmds.map(c => c.kind).join(' then ')}.`; }) as never;   // v6.8.8.7 s5 (F6): the runner takes a list
  const run = (calls: DeepToolCall[], words = '') => runDeepTool({ text: 'His sentence.', words, calls, context, seat, deps: { mac } });
  assert.equal(await run([call('open_app', { name: 'Music' })]), 'Ran open_app.', 'LocAI\'s line is the answer'); assert.deepEqual(ran, [[{ kind: 'open_app', name: 'Music' }, 'conductor']], 'run once, asked for by the deep brain');
  assert.equal(await run([call('control_media', { app: 'tv', action: 'pause' })], 'Sure.'), 'Sure. Ran media.', 'her words first, then LocAI\'s line'); assert.equal(await run([call('run_shortcut', { name: 'Morning Mode' })]), 'Ran shortcut.');
  assert.deepEqual(ran.map(([c]) => c.kind), ['open_app', 'media', 'shortcut']); assert.deepEqual(seatSaid, [], 'the seat is not asked again');
  assert.deepEqual(routes.map(r => r.deepTool?.ran).filter(Boolean), ['open_app', 'control_media', 'run_shortcut'], 'the route says which tool ran');
  // a call LocAI cannot read is no command: her words, or the seat answers as any turn
  ran.length = 0;
  // v6.9.1 s1: the same commands by the one list's tool run through the same runner.
  assert.equal(await run([call('mac_hands', { action: 'open_app', app: 'Music' })]), 'Ran open_app.'); assert.equal(await run([call('mac_hands', { action: 'media', media_action: 'pause', app: 'tv' })]), 'Ran media.');
  assert.deepEqual(ran.map(([c]) => c), [{ kind: 'open_app', name: 'Music' }, { kind: 'media', app: 'tv', action: 'pause' }]);
  ran.length = 0; assert.equal(await run([call('open_app', {})], 'Which app?'), 'Which app?'); assert.equal(await run([call('control_media', { app: 'music', action: 'stop' })]), 'seat says'); assert.deepEqual(ran, [], 'nothing ran');
});

await provesAsync({ ...C, id: 'v6887.s4.h.the_deep_seat_gives_the_private_cloud_the_tools_of_the_turn', sourceRef: 'brains/deepSeat.ts respond (toolList default spineTools); host.ts spineTools' }, async () => {
  const seen: string[][] = [];
  const pcc = { source: 'qwen-local', label: 'pcc', streaming: true, model: { requested: 'p', resolved: 'p' }, prepare: async () => {}, availability: async () => ({ available: true }), close: async () => {},
    respond: async (_t: string, c: TaiResponderContext) => { seen.push((c.turnTools?.tools ?? []).map(x => (x as { function: { name: string } }).function.name)); return 'ok'; } } as unknown as TaiResponder;
  const other = { source: 'qwen-local', label: 'o', streaming: true, model: { requested: 'o', resolved: 'o' }, prepare: async () => {}, respond: async () => 'other' } as unknown as TaiResponder;
  const build = (toolList?: () => TurnTool[]) => createDeepSeat({ pcc, qwen: other, apple: other, setting: () => 'pcc', fallback: () => 'ask', limit: async () => null, cloudAllowed: () => true, offer: () => {}, tools: () => true, runTool: (async () => 'x') as never, ...(toolList ? { toolList } : {}) } as never);
  const ask = (seat: ReturnType<typeof build>) => seat.respond('Why is my mix muddy?', { onText: () => {}, onRoute: () => {}, signal: new AbortController().signal } as unknown as TaiResponderContext);
  const ONE = ['web', 'calendar', 'reminders_timers', 'mac_hands', 'memory', 'errand', 'wait'];
  await ask(build()); assert.deepEqual(seen[0], ONE, 'no list given: the one list (v6.9.1 s1)');
  const withShortcut = spineTools({ shortcuts: [{ name: 'Morning Mode' }] }), without = spineTools();
  await ask(build(() => withShortcut)); assert.deepEqual(seen[1], ONE);
  assert.deepEqual([...offeredActions(withShortcut, 'web')], ['search', 'calculate']);
  assert.deepEqual([...offeredActions(withShortcut, 'mac_hands')], ['open_app', 'media', 'browser', 'read_window', 'type_text', 'press', 'shortcut'], 'her Mac commands and his shortcuts');
  assert.deepEqual([...offeredActions(withShortcut, 'reminders_timers')], ['set_timer', 'cancel_timer', 'time_left', 'add_reminder'], 'the timer\'s three and a reminder');
  assert.deepEqual([...offeredActions(withShortcut, 'calendar')], ['read', 'add_event']);
  assert.ok(!offeredActions(without, 'mac_hands').includes('shortcut'), 'no shortcuts: no shortcut action');
});

finishEvidenceSuite('v6.8.8.7 s4 Gate H5: the on-device command read (toolOutcome, commandOfReading, the router\'s asks, the hybrid running it)');
