// v6.8.8.7 session 4, Gate H5: the on-device command read. Real router/commandRead.ts, router/router.ts createTypedRouter with
// stand-in decide / facts / command asks, and the real createHybridBrain with a stand-in Apple, a stand-in deep seat and a
// stand-in Mac command runner (what runs it is tests/live-session/v6887-s4-hands.ts). Made-up sentences and shortcut names; no
// clock; no model; no network. $0.
// Proves: commandOf reads each kind and refuses details it cannot use (an app with no name, a media action that is not one, a
// shortcut that is not in his list); commandFields names the shortcut choice only when he has shortcuts; the read is off until
// Ty's run and on under his trial switch (own-call); the router asks the read's own call beside the decision only when it is
// on, passes the fields to the facts call under turn-facts and asks no call of its own, never asks on a turn LocAI's rules
// settle or when Apple is down, and a failed read is no command; the hybrid runs a decision's command through the runner,
// says LocAI's line, and asks neither the light seat nor the deep seat; a turn LocAI Voice did not settle does not run it.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { COMMAND_READ_ARRANGEMENTS, COMMAND_KINDS, LIVE_COMMAND_READ, COMMAND_CALL_INSTRUCTIONS, commandFields, commandOf, commandReadNow, commandSchema } from '../../src/utils/tai/router/commandRead';
import { createTypedRouter, turnFactsRequest, type CommandAsk, type Decide, type Facts } from '../../src/utils/tai/router/router';
import { setDeepTrial, turnFactsSchema } from '../../src/utils/tai/router/intents';
import { createHybridBrain } from '../../src/utils/tai/brains/hybridBrain';
import type { MacCommand } from '../../src/utils/tai/mac/macCommand';
import type { TaiResponder, TaiResponderContext } from '../../src/utils/tai/responder';
import { macCommandOf, runDeepTool, type DeepToolCall } from '../../src/utils/tai/turn/deepTools';
import { createDeepSeat } from '../../src/utils/tai/brains/deepSeat';
import { TURN_TOOLS, turnToolsNow } from '../../src/utils/tai/turn/tools';
import { proves, provesAsync, finishEvidenceSuite } from '../support/evidence';

const C = { claim: undefined as never, evidence: 'production-behavior' as const };
type Values = Record<string, unknown>;
const NAMES = ['Yurt Lights On', 'Morning Mode'];

proves({ ...C, id: 'v6887.s4.h5.commandOf_reads_each_kind_and_refuses_what_the_host_cannot_use', sourceRef: 'router/commandRead.ts commandOf' }, () => {
  assert.deepEqual(commandOf({ command: 'open_app', app_name: 'Music' }), { kind: 'open_app', name: 'Music' });
  assert.deepEqual(commandOf({ command: 'open_app', app_name: '  Logic   Pro.app ' }), { kind: 'open_app', name: 'Logic Pro' }, 'the name is cleaned');
  for (const bad of ['', '   ', undefined, null, 7, '/Applications/Music', 'x'.repeat(81)]) assert.equal(commandOf({ command: 'open_app', app_name: bad }), null, `open_app with ${JSON.stringify(bad)} is no command`);
  assert.deepEqual(commandOf({ command: 'media', media_app: 'spotify', media_action: 'next' }), { kind: 'media', app: 'spotify', action: 'next' });
  assert.deepEqual(commandOf({ command: 'media', media_app: 'none', media_action: 'pause' }), { kind: 'media', app: 'music', action: 'pause' }, 'no app named: Music');
  assert.deepEqual(commandOf({ command: 'media', media_action: 'play' }), { kind: 'media', app: 'music', action: 'play' });
  for (const action of ['none', 'stop', 'eject', '', undefined, 3]) assert.equal(commandOf({ command: 'media', media_app: 'music', media_action: action }), null, `media action ${JSON.stringify(action)} is no command`);
  assert.deepEqual(commandOf({ command: 'shortcut', shortcut: 'Morning Mode' }, NAMES), { kind: 'shortcut', name: 'Morning Mode' });
  assert.equal(commandOf({ command: 'shortcut', shortcut: 'Rm Everything' }, NAMES), null, 'a shortcut that is not in his list is no command');
  assert.equal(commandOf({ command: 'shortcut', shortcut: 'Morning Mode' }), null, 'with no list, none');
  assert.equal(commandOf({ command: 'shortcut', shortcut: 'morning mode' }, NAMES), null, 'the exact name only');
  assert.equal(commandOf({ command: 'shortcut', shortcut: 'none' }, NAMES), null);
  for (const v of [{ command: 'none' }, { command: 'quit_app', app_name: 'Music' }, { command: 'set_timer', minutes: 0 }, { command: 'set_timer', minutes: 'soon' }, { command: 'set_timer', minutes: 2000 }, { app_name: 'Music' }, {}, null, undefined, 'open_app', 7, []]) assert.equal(commandOf(v, NAMES), null, `${JSON.stringify(v)} is none`);
});

proves({ ...C, id: 'v6887.s4.h5.the_fields_and_the_kinds_are_what_is_built_so_far', sourceRef: 'router/commandRead.ts commandFields, commandSchema, COMMAND_KINDS, COMMAND_READ_ARRANGEMENTS' }, () => {
  assert.deepEqual([...COMMAND_READ_ARRANGEMENTS], ['own-call', 'turn-facts']); assert.deepEqual([...COMMAND_KINDS], ['none', 'open_app', 'media', 'shortcut', 'set_timer', 'cancel_timer', 'time_left'], 'the timer\'s three kinds are named by the read (Gate C5)');
  const none = commandFields(), some = commandFields(NAMES);
  // v6.8.8.7 s5 (F6): the second command's own fields follow (then_*), within Senses' sixteen with the turn facts.
  assert.deepEqual(none.map(f => f.name), ['command', 'app_name', 'media_app', 'media_action', 'minutes', 'timer_label', 'then_command', 'then_app_name', 'then_media_action', 'then_minutes'], 'no shortcuts: no shortcut field'); assert.deepEqual(some.map(f => f.name), ['command', 'app_name', 'media_app', 'media_action', 'minutes', 'timer_label', 'shortcut', 'then_command', 'then_app_name', 'then_media_action', 'then_minutes', 'then_shortcut']);
  assert.equal((none.find(f => f.name === 'minutes') as { kind: string }).kind, 'string', 'minutes is asked as a string (Senses takes no number field; F2)'); assert.equal((none.find(f => f.name === 'then_minutes') as { kind: string }).kind, 'string');
  assert.deepEqual((none[0] as { choices: string[] }).choices, ['none', 'open_app', 'media', 'set_timer', 'cancel_timer', 'time_left'], 'no shortcut choice without a shortcut'); assert.deepEqual((some[0] as { choices: string[] }).choices, ['none', 'open_app', 'media', 'shortcut', 'set_timer', 'cancel_timer', 'time_left']);
  assert.deepEqual((some[6] as { choices: string[] }).choices, ['none', ...NAMES], 'his exact names, and none');
  assert.deepEqual((some[2] as { choices: string[] }).choices, ['none', 'music', 'tv', 'spotify']); assert.deepEqual((some[3] as { choices: string[] }).choices, ['none', 'play', 'pause', 'next', 'previous'], 'she can press four things and quit nothing');
  assert.equal(commandSchema(NAMES).name, 'TaiMacCommand'); assert.deepEqual(commandSchema(NAMES).fields, some); assert.ok(COMMAND_CALL_INSTRUCTIONS.length < 200, 'one short instruction');
  assert.match(String((none[0] as { description: string }).description), /A question about apps, music, timers or shortcuts, something he mentions in passing, or a request for anything else is none/, 'what must not act is said in the field');
  // it is added to the turn facts' fields for the second candidate, never replacing one
  const base = turnFactsSchema(false).fields.map(f => f.name), added = turnFactsRequest(false, null, some).schema.fields.map(f => (f as { name: string }).name);
  assert.deepEqual(added, [...base, ...some.map(f => f.name)]); assert.deepEqual(turnFactsRequest(false, null).schema.fields.map(f => (f as { name: string }).name), base, 'no extra: the facts as before');
});

proves({ ...C, id: 'v6887.s4.h5.the_read_is_off_by_default_and_his_trial_switch_does_not_turn_it_on', sourceRef: 'router/commandRead.ts commandReadNow (LIVE_COMMAND_READ only; v6.8.8.7 s5 F13 retired TRIAL_COMMAND_READ)' }, () => {
  setDeepTrial(false);
  assert.equal(LIVE_COMMAND_READ, null, 'nothing is live until Ty\'s run names a winner'); assert.equal(commandReadNow(), null, 'off by default');
  setDeepTrial(true); assert.equal(commandReadNow(), null, 'F13: his trial switch no longer turns it on'); setDeepTrial(false); assert.equal(commandReadNow(), null, 'and off without it');
});

/* ── the router ── */
const BASE = { intent: 'quick-fact', fast_lane_ok: true, needs_fresh_information: false, reasoning_depth: 'light', needs_frontier: false };
const CTX = { turnIndex: 1, currentTurnId: 'r1' } as unknown as TaiResponderContext;
function rig(o: { way: 'own-call' | 'turn-facts' | null; command?: Values | Error; facts?: Values; names?: string[] } = { way: null }) {
  const calls = { decide: 0, facts: 0, command: 0 }, records: Array<Record<string, any>> = [], extras: Array<readonly unknown[]> = [], asked: Array<[string, readonly string[]]> = [];
  const decide: Decide = (async () => { calls.decide++; return { values: BASE, ms: 3 }; }) as Decide;
  const facts: Facts = (async (_p: string, _s?: AbortSignal, _e?: unknown, extra: readonly unknown[] = []) => { calls.facts++; extras.push(extra); return { values: { request: 'none', ...(o.facts ?? {}) }, ms: 2 }; }) as Facts;
  const command: CommandAsk = async (prompt, _signal, shortcuts) => { calls.command++; asked.push([prompt, shortcuts]); if (o.command instanceof Error) throw o.command; return { values: (o.command ?? { command: 'none' }) as Values, ms: 7 }; };
  const route = createTypedRouter({ decide, facts, command, commandRead: () => o.way, shortcutNames: () => o.names ?? NAMES, rules: async () => ({ rules: [] }) as never, record: d => { records.push(d); } });
  return { calls, records, extras, asked, ask: (text = 'Open Music.', state: Record<string, unknown> = {}) => route(text, CTX, { appleReady: true, ...state } as never) };
}

await provesAsync({ ...C, id: 'v6887.s4.h5.the_router_asks_the_own_call_only_when_it_is_on_and_reads_its_command', sourceRef: 'router/router.ts createTypedRouter (commandRead own-call; commandOf; RouteDecision.command)' }, async () => {
  const off = rig({ way: null, command: { command: 'open_app', app_name: 'Music' } }), a = await off.ask();
  assert.equal(off.calls.command, 0, 'off: the call is not asked'); assert.equal(a.command, undefined); assert.equal(a.commandRead, undefined); assert.equal(off.calls.decide, 1); assert.equal(off.calls.facts, 1); assert.deepEqual(off.extras, [[]], 'the facts as before');
  assert.equal('command' in off.records.at(-1)!.typed, false, 'the record carries nothing about it');
  const on = rig({ way: 'own-call', command: { command: 'open_app', app_name: 'Music' } }), b = await on.ask();
  assert.equal(on.calls.command, 1, 'the call is asked, once'); assert.deepEqual(on.asked, [['Open Music.', NAMES]], 'with his words and his shortcuts\' names'); assert.deepEqual(b.command, { kind: 'open_app', name: 'Music' }); assert.equal(b.commandRead, 'own-call'); assert.equal(b.tier, 'apple-model');
  assert.deepEqual(on.extras, [[]], 'own-call adds nothing to the facts call'); assert.equal(on.records.at(-1)!.typed.command, 'open_app'); assert.equal(on.records.at(-1)!.typed.commandRead, 'own-call'); assert.equal(on.records.at(-1)!.timings.commandMs, 7, 'the record carries how long it took (a number)');
  const none = rig({ way: 'own-call', command: { command: 'none' } }), n = await none.ask('Do you like Music?'); assert.equal(n.command, undefined, 'none is no command'); assert.equal(none.records.at(-1)!.typed.command, 'none'); assert.equal(none.calls.command, 1);
  const bad = rig({ way: 'own-call', command: { command: 'media', media_action: 'stop' } }), x = await bad.ask(); assert.equal(x.command, undefined, 'details the host cannot use: no command');
  const unlisted = rig({ way: 'own-call', command: { command: 'shortcut', shortcut: 'Rm Everything' } }), u = await unlisted.ask(); assert.equal(u.command, undefined, 'a shortcut not in his list is no command');
  const failed = rig({ way: 'own-call', command: new Error('read failed') }), f = await failed.ask(); assert.equal(f.command, undefined, 'a failed read is no command'); assert.equal(f.tier, 'apple-model', 'the decision itself stands'); assert.equal(f.schemaValid, true);
  // the three calls start before any answers: the read adds no wait of its own
  const order: string[] = []; let open: () => void = () => {}; const gate = new Promise<void>(r => { open = r; });
  const route = createTypedRouter({ decide: (async () => { order.push('decide'); await gate; return { values: BASE, ms: 1 }; }) as Decide, facts: (async () => { order.push('facts'); await gate; return { values: { request: 'none' }, ms: 1 }; }) as Facts,
    command: async () => { order.push('command'); await gate; return { values: { command: 'media', media_action: 'pause' }, ms: 1 }; }, commandRead: () => 'own-call', shortcutNames: () => [], rules: async () => ({ rules: [] }) as never, record: () => {} });
  const pending = route('Pause the music.', CTX, { appleReady: true } as never); await new Promise(r => setTimeout(r, 20)); assert.deepEqual(order.slice().sort(), ['command', 'decide', 'facts'], 'all three are in flight at once'); open();
  assert.deepEqual((await pending).command, { kind: 'media', app: 'music', action: 'pause' });
});

await provesAsync({ ...C, id: 'v6887.s4.h5.turn_facts_passes_the_fields_to_the_facts_call_and_asks_no_call_of_its_own', sourceRef: 'router/router.ts createTypedRouter (commandRead turn-facts → facts extra, commandOf(facts values))' }, async () => {
  const r = rig({ way: 'turn-facts', facts: { command: 'shortcut', shortcut: 'Morning Mode' } }), d = await r.ask('Run Morning Mode.');
  assert.equal(r.calls.command, 0, 'no call of its own'); assert.equal(r.calls.facts, 1); assert.deepEqual(r.extras, [commandFields(NAMES)], 'the facts call carries the fields, with his names');
  assert.deepEqual(d.command, { kind: 'shortcut', name: 'Morning Mode' }); assert.equal(d.commandRead, 'turn-facts'); assert.equal(r.records.at(-1)!.typed.commandRead, 'turn-facts'); assert.equal(r.records.at(-1)!.timings.commandMs, undefined, 'only the own call has a time of its own');
  const none = rig({ way: 'turn-facts', facts: { command: 'none' } }), n = await none.ask('Tell me about Morning Mode.'); assert.equal(n.command, undefined);
  const bare = rig({ way: 'turn-facts', names: [] }); await bare.ask(); assert.deepEqual(bare.extras[0]!.map(f => (f as { name: string }).name), ['command', 'app_name', 'media_app', 'media_action', 'minutes', 'timer_label', 'then_command', 'then_app_name', 'then_media_action', 'then_minutes'], 'no shortcuts: no shortcut field');
  const own = rig({ way: 'own-call', facts: { command: 'open_app', app_name: 'Music' } }), o = await own.ask(); assert.equal(o.command, undefined, 'under own-call the facts\' fields are not read');
});

await provesAsync({ ...C, id: 'v6887.s4.h5.no_read_where_the_typed_decision_is_not', sourceRef: 'router/router.ts createTypedRouter (the typed path only)' }, async () => {
  const explicit = rig({ way: 'own-call', command: { command: 'open_app', app_name: 'Music' } }), q = await explicit.ask('Ask Qwen about the trip'); assert.equal(q.tier, 'rules'); assert.equal(explicit.calls.command, 0, 'his explicit command to the router is LocAI\'s rule, not a read'); assert.equal(q.command, undefined);
  const down = rig({ way: 'own-call', command: { command: 'open_app', app_name: 'Music' } }), d = await down.ask('Open Music.', { appleReady: false }); assert.equal(d.tier, 'keyword-fallback'); assert.equal(down.calls.command, 0, 'no Apple, no read'); assert.equal(d.command, undefined);
});

/* ── the hybrid brain ── */
async function hybrid(o: { command?: Values; way?: 'own-call' | 'turn-facts' | null; mac?: (c: readonly MacCommand[]) => Promise<string> } = {}) {
  const seen = { apple: 0, qwen: 0, discarded: 0, mac: [] as MacCommand[], batches: [] as MacCommand[][], by: [] as string[] }, routes: Array<Record<string, unknown>> = [], said: string[] = [], events: Array<Record<string, any>> = [];
  const decide: Decide = (async () => ({ values: BASE, ms: 1 })) as Decide, facts: Facts = (async () => ({ values: { request: 'none' }, ms: 1 })) as Facts;
  const apple = { prepare: async () => {}, prewarm: async () => {}, close: async () => {}, offeredToolNames: () => [], summarize: async () => ({ summary: '', ms: 0 }), lastReplyRef: () => ({ id: 'r' }), discardReply: () => { seen.discarded++; },
    respond: async (_t: string, c: TaiResponderContext) => { seen.apple++; c.onText?.('Apple answers.'); return 'Apple answers.'; } };
  const qwen = { source: 'qwen-local', label: 'q', streaming: true, model: { requested: 'q', resolved: 'q' }, prepare: async () => {}, respond: async (_t: string, c: TaiResponderContext) => { seen.qwen++; c.onText?.('Qwen answers.'); return 'Qwen answers.'; } };
  const brain = createHybridBrain({ qwen: qwen as never, apple: apple as never, route: createTypedRouter({ decide, facts, command: async () => ({ values: o.command ?? { command: 'none' }, ms: 1 }), commandRead: () => o.way === undefined ? 'own-call' : o.way, shortcutNames: () => NAMES, rules: async () => ({ rules: [] }) as never, record: () => {} }), hub: null,
    localBrain: (() => ({ preference: 'automatic', windowBasis: 'runtime-reported' })) as never, qwenHeadStart: () => false, assists: false, decisionHoldMs: 0, lateDecisionCapMs: 0,
    macCommand: (async (cmds: readonly MacCommand[], c: TaiResponderContext, by: 'owner-intent') => { seen.mac.push(...cmds); seen.batches.push([...cmds]); seen.by.push(by); const line = o.mac ? await o.mac(cmds) : `Done: ${cmds.map(x => x.kind).join(' then ')}.`; c.onText?.(line); return line; }) as never } as never);
  (brain as unknown as { onEvent?: (e: Record<string, any>) => void }).onEvent = (e) => { events.push(e); };
  await (brain as unknown as { prepare(s: AbortSignal): Promise<void> }).prepare(new AbortController().signal);
  let n = 0;
  const turn = async (text: string, extra: Record<string, unknown> = {}) => { n++; routes.length = 0; said.length = 0; const out = await (brain as unknown as TaiResponder).respond(text, { turnIndex: n, history: [], currentTurnId: `t-${n}`, sessionId: 'cmd', origin: 'typed', onRoute: (r: Record<string, unknown>) => { routes.push(r); }, onText: (t: string) => { said.push(t); }, ...extra } as unknown as TaiResponderContext); return { out, routes: [...routes], said: [...said] }; };
  return { seen, turn, events };
}

await provesAsync({ ...C, id: 'v6887.s4.h5.the_hybrid_runs_a_decisions_command_and_asks_no_deep_seat', sourceRef: 'hybridBrain.ts respond (decision.command → opts.macCommand ?? runMacCommand, settle none)' }, async () => {
  const h = await hybrid({ command: { command: 'media', media_app: 'tv', media_action: 'pause' } });
  const t = await h.turn('Pause the TV.');
  assert.deepEqual(h.seen.batches, [[{ kind: 'media', app: 'tv', action: 'pause' }]], 'the runner got exactly the command (v6.8.8.7 s5 F6: as a list of one)'); assert.deepEqual(h.seen.by, ['owner-intent'], 'read on this Mac');
  assert.equal(t.out, 'Done: media.', 'LocAI\'s line is the turn\'s answer'); assert.deepEqual(t.said, ['Done: media.']); assert.equal(h.seen.qwen, 0, 'the deep seat is not asked'); await new Promise(r => setTimeout(r, 20)); assert.equal(h.seen.discarded, h.seen.apple, 'what Apple began beside the decision (a head start) is dropped and taken out of its session'); assert.ok(!t.said.some(x => /Apple answers/.test(x)), 'none of it was said');
  assert.ok(h.events.some(e => e.type === 'routed' && e.decision.command?.kind === 'media'), 'the route is announced with the command'); assert.ok(h.events.some(e => e.type === 'answered' && e.by === 'none'), 'answered by LocAI (none), not a model');
  // no command: the ordinary path (the light seat answers a light fact)
  const plain = await hybrid({ command: { command: 'none' } }), p = await plain.turn('What is the tallest tree?');
  assert.deepEqual(plain.seen.mac, []); assert.equal(p.out, 'Apple answers.'); assert.equal(plain.seen.apple, 1);
  // the read off: even a command-shaped answer is not asked for, and the turn goes its way
  const off = await hybrid({ way: null, command: { command: 'open_app', app_name: 'Music' } }), q = await off.turn('Open Music.'); assert.deepEqual(off.seen.mac, [], 'off: nothing runs'); assert.equal(q.out, 'Apple answers.');
  // a turn LocAI Voice did not settle: his next words join it, so nothing runs yet
  const unsettled = await hybrid({ command: { command: 'open_app', app_name: 'Music' } }), u = await unsettled.turn('Open Music.', { turnSettled: false }); assert.deepEqual(unsettled.seen.mac, [], 'an unsettled turn runs no command'); assert.ok(u.out.length > 0);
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
  ran.length = 0; assert.equal(await run([call('open_app', {})], 'Which app?'), 'Which app?'); assert.equal(await run([call('control_media', { app: 'music', action: 'stop' })]), 'seat says'); assert.deepEqual(ran, [], 'nothing ran');
});

await provesAsync({ ...C, id: 'v6887.s4.h.the_deep_seat_gives_the_private_cloud_the_tools_of_the_turn', sourceRef: 'brains/deepSeat.ts respond (toolList default TURN_TOOLS); host.ts turnToolsNow' }, async () => {
  const seen: string[][] = [];
  const pcc = { source: 'qwen-local', label: 'pcc', streaming: true, model: { requested: 'p', resolved: 'p' }, prepare: async () => {}, availability: async () => ({ available: true }), close: async () => {},
    respond: async (_t: string, c: TaiResponderContext) => { seen.push((c.turnTools?.tools ?? []).map(x => (x as { function: { name: string } }).function.name)); return 'ok'; } } as unknown as TaiResponder;
  const other = { source: 'qwen-local', label: 'o', streaming: true, model: { requested: 'o', resolved: 'o' }, prepare: async () => {}, respond: async () => 'other' } as unknown as TaiResponder;
  const build = (toolList?: () => ReturnType<typeof turnToolsNow>) => createDeepSeat({ pcc, qwen: other, apple: other, setting: () => 'pcc', fallback: () => 'ask', limit: async () => null, cloudAllowed: () => true, offer: () => {}, tools: () => true, runTool: (async () => 'x') as never, ...(toolList ? { toolList } : {}) } as never);
  const ask = (seat: ReturnType<typeof build>) => seat.respond('Why is my mix muddy?', { onText: () => {}, onRoute: () => {}, signal: new AbortController().signal } as unknown as TaiResponderContext);
  await ask(build()); assert.deepEqual(seen[0], [...TURN_TOOLS.map(t => t.function.name), 'calculate'], 'no list given: the five and calculate (v6.8.8.8 s1 D3)');
  await ask(build(() => turnToolsNow({ shortcuts: [{ name: 'Morning Mode', approval: 'ask' }] }))); assert.deepEqual(seen[1], ['look_up', 'read_calendar', 'remember', 'start_errand', 'wait', 'calculate', 'open_app', 'control_media', 'set_timer', 'cancel_timer', 'time_left', 'run_shortcut'], 'the five, calculate, her Mac commands, the timer\'s three, his shortcuts');
  await ask(build(() => turnToolsNow())); assert.deepEqual(seen[2]!.slice(6), ['open_app', 'control_media', 'set_timer', 'cancel_timer', 'time_left'], 'no shortcuts: no shortcut tool');
});

finishEvidenceSuite('v6.8.8.7 s4 Gate H5: the on-device command read (commandOf, the router\'s asks, the hybrid running it)');
