// v6.8.8.8 session 2, Gate P (P1, P2, P3, P5): the deep brain's named tool lists, on_this_mac, the replay's third pill and the
// allowance it reports. Real turn/tools.ts (turnToolsFor, turnToolsNow, DEEP_TOOL_LISTS, TOOL_ACT), router/intents.ts
// (LIVE_DEEP_TOOL_LIST, deepToolList, setArrangementForRun), brains/deepSeat.ts over stub brains, turn/deepTools.ts (macCommandOf,
// runDeepTool with a stub Mac runner), scripts/tai-native/turn-done.mjs doneOnRoute, telemetry/replay.ts (arrangements, run line, row,
// runConversationReplay with stub deps) and scripts/probe/probes/replay-lib.mjs (the allowance). Made-up sentences and records, fixed
// clocks; no network, no model. $0.
// Rewritten in v6.8.8.8 s3 (A0, rule 19): the private cloud went live on the short list and deep brain first, the third pill became
// "On-device decision first", and "As she is" is the live settings; each proof below keeps its purpose and pins the new truth.
// Proves: P1 the live setting is short for the private cloud and full for the paid model, `turnToolsNow()` is the full list, the short list's seven names in order,
// shortcuts ride on both (a waiting errand changes neither list: its question rides in the turn's note, v6.9 s7), deepToolList follows the run and returns to live, the deep seat asks its tool list
// with 'pcc' on a private-cloud turn and 'paid' on a paid turn, both lists fit the private cloud's bound with 20 shortcuts and an
// errand question in the note. P2 on_this_mac's kinds read as the six's own commands, an unknown or missing kind reads as none, no command
// behaves differently by which list named it (same commands, same line, same route but the tool names), an unreadable call is
// answered as any turn, doneOnRoute and TOOL_ACT treat it as a command. P3 the pills offered per seat, the arrangement a run truly
// uses, its settings, line and row; a run holds its list while it runs and clears it after. P5 the allowance's counts, the
// last run with the on-device decision first, its words, and runConversationReplay's allowance (null with a paid model in the seat).
import '../support/setup';
import { strict as assert } from 'node:assert';
import { MAX_TOOLS, MAX_TOOLS_CHARS } from '../../scripts/locai-pcc-service.mjs';
import { DEEP_TOOL_LISTS, turnToolsFor, turnToolsNow, TOOL_ACT, ON_THIS_MAC_TOOL, ON_THIS_MAC_KINDS, TURN_TOOLS, errandWaitsNote, toolRuleFor } from '../../src/utils/tai/turn/tools';
import { sentBody } from '../support/sentBody';
import { LIVE_DEEP_TOOL_LIST, deepToolList, setArrangementForRun, LIVE_TURN_ARRANGEMENT, LIVE_DEEP_TOOLS } from '../../src/utils/tai/router/intents';
import { createDeepSeat } from '../../src/utils/tai/brains/deepSeat';
import { macCommandOf, runDeepTool, type DeepToolCall } from '../../src/utils/tai/turn/deepTools';
import type { MacCommand } from '../../src/utils/tai/mac/macCommand';
import { doneOnRoute } from '../../scripts/tai-native/turn-done.mjs';
import { REPLAY_ARRANGEMENTS, REPLAY_TURNS, replayArrangementsFor, offeredArrangement, runSettings, replayRunLine, replayCalls, replayRow, replaySeat, runConversationReplay, type ReplayDeps } from '../../src/utils/tai/telemetry/replay';
import { pccCallsOn, appleAnsweredAlone, asIsRunBefore, allowanceOf, allowanceLine, REPLAY_SUITE, type ReplayRecord, type ReplayTurn } from '../../scripts/probe/probes/replay-lib.mjs';
import { setPaidChoice, resetPaidChoiceForTests } from '../../src/utils/tai/brains/paidChoice';
import type { TaiResponder, TaiResponderContext } from '../../src/utils/tai/responder';
import { proves, provesAsync, finishEvidenceSuite } from '../support/evidence';

const C = { claim: undefined as never, evidence: 'production-behavior' as const };
const names = (l: ReadonlyArray<{ function: { name: string } }>) => l.map(t => t.function.name);
const FIVE = ['look_up', 'read_calendar', 'remember', 'start_errand', 'wait'];
const SHORT = [...FIVE, 'calculate', 'on_this_mac'];
const FULL = [...FIVE, 'calculate', 'open_app', 'control_media', 'open_in_browser', 'add_event', 'add_reminder', 'set_timer', 'cancel_timer', 'time_left', 'read_window', 'type_in_app', 'press_in_app'];   // s10 H1: press_in_app joins; v6.8.8.8 s3 Gate C: the browser, an event and a reminder join

/* ── P1 ── */
proves({ ...C, id: 'v6888.s2.p1.the_live_list_is_short_for_the_private_cloud_full_for_the_paid_model_and_turnToolsNow_is_the_full_list', sourceRef: 'router/intents.ts LIVE_DEEP_TOOL_LIST; turn/tools.ts DEEP_TOOL_LISTS, turnToolsFor, turnToolsNow' }, () => {
  assert.deepEqual(LIVE_DEEP_TOOL_LIST, { pcc: 'short', paid: 'full', local: 'short' }, 'v6.8.8.9 s1 (rule 19): plus the local seat; v6.8.8.8 s3 (A0): the private cloud is handed the short list live, the paid model keeps the full one');
  assert.deepEqual([...DEEP_TOOL_LISTS], ['full', 'short']);
  assert.deepEqual(turnToolsNow(), turnToolsFor('full')); assert.deepEqual(names(turnToolsFor('full')), FULL); assert.equal(turnToolsFor('full').length, 17, 'v6.8.8.8 s3 Gate C: 14 (was 11); s9 Gates H1, H2: 16 with read_window and type_in_app; s10 H1: 17 with press_in_app');
  const o = { shortcuts: [{ name: 'Morning', approval: 'free' as const }] };
  assert.deepEqual(turnToolsNow(o), turnToolsFor('full', o), 'with inputs too');
  assert.deepEqual(deepToolList('pcc'), 'short'); assert.equal(deepToolList('paid'), 'full');
});

await provesAsync({ ...C, id: 'v6888.s2.p1.the_short_list_is_the_five_calculate_and_on_this_mac_and_shortcuts_ride_on_both_and_a_waiting_errand_adds_no_tool', sourceRef: 'turn/tools.ts turnToolsFor, errandWaitsNote; qwenResponder.ts qwenTurnNote' }, async () => {
  assert.deepEqual(names(turnToolsFor('short')), ['look_up', 'read_calendar', 'remember', 'start_errand', 'wait', 'calculate', 'on_this_mac']); assert.equal(turnToolsFor('short').length, 7);
  assert.equal(turnToolsFor('short')[6], ON_THIS_MAC_TOOL);
  for (const list of DEEP_TOOL_LISTS) {
    const core = names(turnToolsFor(list));
    assert.deepEqual(names(turnToolsFor(list, { shortcuts: [{ name: 'Morning Mode', approval: 'ask' }] })), [...core, 'run_shortcut'], `${list}: his shortcut after the core`);
    // v6.9 s7 (A1): one errand tool, the same object whatever waits; the question rides in the turn's note, never in the list.
    const tools = turnToolsFor(list), question = 'Which day do you leave?';
    assert.equal(tools.find(t => t.function.name === 'start_errand'), TURN_TOOLS.find(t => t.function.name === 'start_errand'), `${list}: the list's own tool`);
    const sent = (c: Record<string, unknown>) => sentBody({ turnTools: { tools, rule: toolRuleFor('W0', tools), onCall: () => {} }, ...c });
    const waits = await sent({ errandQuestion: question }), idle = await sent({});
    assert.deepEqual(waits.tools, idle.tools, `${list}: the same tools whether one waits or not`); assert.deepEqual(waits.tools, tools);
    assert.ok(String(waits.messages.at(-1)!.content).includes(errandWaitsNote({ question })), `${list}: the question is in the turn's note`);
    assert.ok(!JSON.stringify([waits.tools, waits.messages.slice(0, -1)]).includes(question), `${list}: and nowhere before it`);
    assert.deepEqual(names(turnToolsFor(list, { shortcuts: [] })), core, `${list}: none`);
  }
  assert.deepEqual(names(turnToolsFor('nope' as never)), FULL, 'a list that does not exist is the full list');
  assert.equal(ON_THIS_MAC_TOOL.function.name, 'on_this_mac'); assert.deepEqual([...ON_THIS_MAC_KINDS], ['open_app', 'media', 'set_timer', 'cancel_timer', 'time_left', 'browser', 'add_event', 'add_reminder']);
  assert.deepEqual(Object.keys(ON_THIS_MAC_TOOL.function.parameters.properties), ['kind', 'name', 'app', 'text', 'control', 'action', 'what', 'what_is', 'amount', 'unit', 'target', 'browser', 'engine', 'label', 'title', 'day', 'time'], 'v6.8.8.9 s6 E1: the event or reminder fields (title, day, time); v6.8.8.8 s3 Gate C: an amount and a unit (no minutes), what to play and what it is (H7), the browser fields; s10 H1: control, for press');
});

proves({ ...C, id: 'v6888.s2.p1.both_lists_fit_the_private_clouds_bound_with_twenty_shortcuts', sourceRef: 'turn/tools.ts turnToolsFor; scripts/locai-pcc-service.mjs MAX_TOOLS, MAX_TOOLS_CHARS' }, () => {
  const shortcuts = Array.from({ length: 20 }, (_, i) => ({ name: `Made Up Shortcut Number ${i + 1}`, approval: (i % 2 ? 'ask' : 'free') as 'ask' | 'free' }));
  for (const list of DEEP_TOOL_LISTS) {
    const tools = turnToolsFor(list, { shortcuts });
    assert.ok(tools.length <= MAX_TOOLS, `${list}: ${tools.length} tools of at most ${MAX_TOOLS}`);
    assert.ok(JSON.stringify(tools).length <= MAX_TOOLS_CHARS, `${list}: ${JSON.stringify(tools).length} characters of at most ${MAX_TOOLS_CHARS}, or the launcher drops every tool`);
  }
  assert.ok(turnToolsFor('short').length < turnToolsFor('full').length);
});

proves({ ...C, id: 'v6888.s2.p1.deepToolList_follows_the_run_and_returns_to_live_after_null', sourceRef: 'router/intents.ts deepToolList, setArrangementForRun' }, () => {
  try {
    assert.equal(deepToolList('pcc'), 'short');
    setArrangementForRun({ arrangement: 'deep-first', deepTools: true, toolList: 'full' });
    assert.equal(deepToolList('pcc'), 'full'); assert.equal(deepToolList('paid'), 'full', 'a run holds its list whoever sits in the seat');
    setArrangementForRun({ arrangement: 'deep-first', deepTools: true, toolList: 'short' });
    assert.equal(deepToolList('pcc'), 'short'); assert.equal(deepToolList('paid'), 'short', 'and the short one for the paid model too');
    setArrangementForRun({ arrangement: 'deep-first', deepTools: true });
    assert.equal(deepToolList('pcc'), 'short', 'a run that names no list: the live one'); assert.equal(deepToolList('paid'), 'full');
    setArrangementForRun({ arrangement: 'split', deepTools: true, toolList: 'short' }); assert.equal(deepToolList('paid'), 'short');
  } finally { setArrangementForRun(null); }
  assert.equal(deepToolList('pcc'), 'short'); assert.equal(deepToolList('paid'), 'full', 'back to the live setting after null');
  assert.deepEqual(LIVE_DEEP_TOOLS, { pcc: true, paid: true, local: false }); assert.deepEqual(LIVE_TURN_ARRANGEMENT, { pcc: 'deep-first', paid: 'deep-first', local: 'split' });   // v6.8.8.9 s1 (rule 19): plus the local seat
});

await provesAsync({ ...C, id: 'v6888.s2.p1.the_deep_seat_asks_for_its_tool_list_with_pcc_on_a_private_cloud_turn_and_paid_on_a_paid_turn', sourceRef: 'brains/deepSeat.ts askPaid, respond (toolList(context, brain))' }, async () => {
  const asked: Array<[string | undefined, string | undefined]> = []; let paidChosen = false;
  const other = (name: string): TaiResponder => ({ source: 'qwen-local', label: name, streaming: true, model: { requested: name, resolved: name }, async availability() { return { available: true }; }, async prepare() {}, async close() {}, async respond() { throw new Error(`${name} must not be asked`); } });
  const answering = (name: string): TaiResponder => ({ ...other(name), async respond(_t: string, c: TaiResponderContext) { c.onText?.('Words.'); return 'Words.'; } });
  const seat = createDeepSeat({ pcc: answering('pcc'), qwen: other('qwen'), cloudPro: other('pro'), apple: other('apple'), paid: answering('paid'),
    paidState: () => ({ chosen: paidChosen, name: 'Made Up Model', ready: true, withheld: null }), setting: () => 'pcc', preference: () => 'automatic', fallback: () => 'cloud-pro-ask', limit: async () => null, cloudAllowed: () => true,
    tools: () => true, toolList: (c?: TaiResponderContext, brain?: string) => { asked.push([c?.errandQuestion, brain]); return []; }, runTool: (async () => 'Tool reply.') as never } as never);
  await seat.prepare!(new AbortController().signal);
  const ask = (extra: Record<string, unknown> = {}) => seat.respond('Why is my mix muddy?', { turnIndex: 1, sessionId: 'p1', onRoute: () => {}, onText: () => {}, signal: new AbortController().signal, ...extra } as unknown as TaiResponderContext);
  await ask({ errandQuestion: 'Which day?' });
  assert.deepEqual(asked, [['Which day?', 'pcc']], 'a private-cloud turn: its context, and "pcc"');
  paidChosen = true; await ask();
  assert.deepEqual(asked.map(x => x[1]), ['pcc', 'paid'], 'a paid turn: "paid"');
});

/* ── P2 ── */
const call = (name: string, args: Record<string, unknown> | string = {}): DeepToolCall => ({ id: `c-${name}`, name, arguments: typeof args === 'string' ? args : JSON.stringify(args) });
const PAIRS: Array<[string, Record<string, unknown>, string, Record<string, unknown>]> = [
  ['open_app', { kind: 'open_app', name: 'Calculator' }, 'open_app', { name: 'Calculator' }],
  ['media', { kind: 'media', app: 'Spotify', action: 'NEXT' }, 'control_media', { app: 'Spotify', action: 'NEXT' }],
  ['media tv', { kind: 'media', app: 'tv', action: 'pause' }, 'control_media', { app: 'tv', action: 'pause' }],
  ['media play named', { kind: 'media', app: 'music', action: 'play', what: 'Made-Up Band', what_is: 'artist' }, 'control_media', { app: 'music', action: 'play', what: 'Made-Up Band', what_is: 'artist' }],
  ['set_timer', { kind: 'set_timer', amount: 12, unit: 'minutes', label: 'tea' }, 'set_timer', { amount: 12, unit: 'minutes', label: 'tea' }],
  ['set_timer no label', { kind: 'set_timer', amount: 30, unit: 'seconds' }, 'set_timer', { amount: 30, unit: 'seconds' }],
  ['browser', { kind: 'browser', action: 'search', target: 'projectors', browser: 'Safari', engine: 'Bing' }, 'open_in_browser', { action: 'search', target: 'projectors', browser: 'Safari', engine: 'Bing' }],
  ['add_event', { kind: 'add_event' }, 'add_event', {}],
  ['add_reminder', { kind: 'add_reminder' }, 'add_reminder', {}],
  ['cancel_timer', { kind: 'cancel_timer', label: 'tea' }, 'cancel_timer', { label: 'tea' }],
  ['cancel_timer bare', { kind: 'cancel_timer' }, 'cancel_timer', {}],
  ['time_left', { kind: 'time_left' }, 'time_left', {}],
  ['kind in capitals', { kind: ' Time_Left ' }, 'time_left', {}],
];
proves({ ...C, id: 'v6888.s2.p2.on_this_mac_reads_as_the_sixs_own_command_for_each_kind_and_an_unknown_kind_reads_as_none', sourceRef: 'turn/deepTools.ts macCommandOf (on_this_mac)' }, () => {
  for (const [what, a, name, b] of PAIRS) { const got = macCommandOf('on_this_mac', a, 'His sentence here.'); assert.ok(got, what); assert.deepEqual(got, macCommandOf(name, b, 'His sentence here.'), `${what}: the same command as ${name}`); }
  assert.deepEqual(macCommandOf('on_this_mac', { kind: 'media', app: 'music', action: 'play' }), { kind: 'media', app: 'music', action: 'play' });
  for (const bad of [{}, { kind: '' }, { kind: 'reboot' }, { kind: 'quit_app', name: 'Finder' }, { kind: 'run_shortcut', name: 'X' }, { kind: 'control_media', app: 'music', action: 'play' }, { kind: 7 }, { name: 'Calculator' }, { kind: 'open_app' }, { kind: 'media', app: 'finder', action: 'play' }, { kind: 'media', app: 'music', action: 'stop' }, { kind: 'set_timer' }, { kind: 'set_timer', amount: 0, unit: 'minutes' }, { kind: 'set_timer', minutes: 5 }, { kind: 'browser', action: 'open' }, { kind: 'browser', action: 'delete', target: 'x' }])
    assert.equal(macCommandOf('on_this_mac', bad), null, JSON.stringify(bad));
  for (const k of ON_THIS_MAC_KINDS) assert.ok(PAIRS.some(p => p[1].kind === k), `${k} is covered`);
});

function rig() {
  const routes: Array<Record<string, any>> = [], said: string[] = [], seatCtx: TaiResponderContext[] = [], ran: Array<[readonly MacCommand[], string]> = [];
  const seat = { source: 'qwen-local', label: 'seat', streaming: true, model: { requested: 's', resolved: 's' }, respond: async (_t: string, c: TaiResponderContext) => { seatCtx.push(c); return 'seat says'; } } as unknown as TaiResponder;
  const context = { sessionId: 's-1', currentTurnId: 't-1', onRoute: (r: Record<string, any>) => routes.push(r), onText: (t: string) => said.push(t), turnTools: { tools: [], rule: 'R', onCall: () => {} } } as unknown as TaiResponderContext;
  const mac = (async (cmds: readonly MacCommand[], _c: TaiResponderContext, by: string) => { ran.push([cmds, by]); return `Ran ${cmds.map(c => c.kind).join(' then ')}.`; }) as never;
  return { routes, said, seatCtx, ran, run: (calls: DeepToolCall[], words = '') => runDeepTool({ text: 'His sentence here.', words, calls, context, seat, deps: { mac } }) };
}
await provesAsync({ ...C, id: 'v6888.s2.p2.no_command_behaves_differently_by_which_list_named_it', sourceRef: 'turn/deepTools.ts runDeepTool (open_app ... on_this_mac), macCommandOf' }, async () => {
  for (const [what, a, name, b] of PAIRS) {
    for (const words of ['', 'Sure.']) {
      const one = rig(), two = rig();
      const lineA = await one.run([call('on_this_mac', a)], words), lineB = await two.run([call(name, b)], words);
      assert.equal(lineA, lineB, `${what}: the same returned line (${JSON.stringify(words)})`);
      assert.deepEqual(one.ran, two.ran, `${what}: the same commands, the same way (by conductor)`); assert.equal(one.ran.length, 1); assert.equal(one.ran[0]![1], 'conductor');
      assert.equal(one.seatCtx.length, two.seatCtx.length);
      const strip = (rs: Array<Record<string, any>>) => rs.map(r => { const { deepTool, ...rest } = r; return { ...rest, deepTool: deepTool ? { ...deepTool, called: undefined, ran: undefined } : undefined }; });
      assert.deepEqual(strip(one.routes), strip(two.routes), `${what}: the same route but for the tool names`);
      assert.deepEqual([one.routes[0]!.deepTool.called, one.routes[0]!.deepTool.ran], [['on_this_mac'], 'on_this_mac']); assert.deepEqual([two.routes[0]!.deepTool.called, two.routes[0]!.deepTool.ran], [[name], name]);
      assert.deepEqual(one.said, two.said);
    }
  }
  // two of them in one turn, in the order called, as the six do
  const two = rig(); await two.run([call('on_this_mac', { kind: 'open_app', name: 'Music' }), call('on_this_mac', { kind: 'media', app: 'music', action: 'play' })]);
  assert.deepEqual(two.ran[0]![0], [{ kind: 'open_app', name: 'Music' }, { kind: 'media', app: 'music', action: 'play' }]); assert.deepEqual(two.routes[0]!.deepTool, { called: ['on_this_mac', 'on_this_mac'], ran: 'on_this_mac', also: 'on_this_mac' });
  // a call LocAI cannot read is answered as any turn: the seat is asked again, nothing runs
  for (const bad of [{ kind: 'reboot' }, {}, { kind: 'media', app: 'music', action: 'stop' }]) {
    const r = rig(); assert.equal(await r.run([call('on_this_mac', bad)]), 'seat says', JSON.stringify(bad)); assert.deepEqual(r.ran, []); assert.equal(r.seatCtx.length, 1, 'the seat was asked again');
    assert.equal(r.seatCtx[0]!.turnTools, undefined, 'without tools');
    const w = rig(); assert.equal(await w.run([call('on_this_mac', bad)], 'Which one?'), 'Which one?', 'her words stand'); assert.deepEqual(w.ran, []);
  }
  const broken = rig(); assert.equal(await broken.run([call('on_this_mac', '{broken')]), 'seat says'); assert.deepEqual(broken.ran, []);
});

proves({ ...C, id: 'v6888.s2.p2.on_this_mac_is_a_command_for_the_act_map_and_for_what_was_done', sourceRef: 'turn/tools.ts TOOL_ACT; scripts/tai-native/turn-done.mjs doneOnRoute' }, () => {
  assert.equal(TOOL_ACT.on_this_mac, 'command');
  for (const t of ['control_media', 'on_this_mac']) assert.equal(doneOnRoute({ deepTool: { called: [t], ran: t } }), null, `${t}: the call alone is not something done`);
  assert.equal(doneOnRoute({ deepTool: { called: ['on_this_mac'], ran: 'on_this_mac' }, macCommand: { kind: 'media', outcome: 'done' } }), 'mac-command', 'done once its own field says so');
  assert.equal(doneOnRoute({ deepTool: { called: ['on_this_mac'], ran: 'on_this_mac' }, macCommand: { kind: 'media', outcome: 'asked' } }), null, 'asked first is nothing done');
  assert.equal(doneOnRoute({ deepTool: { called: ['on_this_mac'], ran: 'on_this_mac' } }), doneOnRoute({ deepTool: { called: ['control_media'], ran: 'control_media' } }));
});

/* ── P3 ── */
const PCC = { brain: 'pcc' as const }, PAID = { brain: 'paid' as const };
proves({ ...C, id: 'v6888.s2.p3.the_pills_offered_per_seat_the_arrangement_a_run_truly_uses_and_its_settings', sourceRef: 'telemetry/replay.ts REPLAY_ARRANGEMENTS, replayArrangementsFor, offeredArrangement, runSettings' }, () => {
  assert.deepEqual(replayArrangementsFor(PCC).map(x => x.id), ['as-is', 'deep-first', 'on-device-first']);
  assert.deepEqual(replayArrangementsFor(PAID).map(x => x.id), ['as-is', 'deep-first']);
  assert.deepEqual(replayArrangementsFor(PAID).map(x => x.label), ['As she is', 'Deep brain first, with tools'], 'the two old pills, unchanged');
  assert.equal(replayArrangementsFor(PCC)[2]!.label, 'On-device decision first'); assert.deepEqual(REPLAY_ARRANGEMENTS.find(x => x.id === 'on-device-first')!.only, ['pcc']);   // v6.8.8.9 s1 (rule 19): `only` is an array of seats
  assert.equal(offeredArrangement('on-device-first', PAID), 'as-is', 'not offered to a paid model: "As she is"'); assert.equal(offeredArrangement('on-device-first', PCC), 'on-device-first');
  for (const a of ['as-is', 'deep-first'] as const) for (const s of [PCC, PAID]) assert.equal(offeredArrangement(a, s), a);
  assert.deepEqual(runSettings('on-device-first', 'pcc'), { arrangement: 'split', deepTools: false, toolList: 'short' });
  assert.deepEqual(runSettings('deep-first', 'pcc'), { arrangement: 'deep-first', deepTools: true, toolList: 'full' });
  assert.deepEqual(runSettings('deep-first', 'paid'), { arrangement: 'deep-first', deepTools: true, toolList: 'full' });
  assert.deepEqual(runSettings('as-is', 'pcc'), { arrangement: LIVE_TURN_ARRANGEMENT.pcc, deepTools: LIVE_DEEP_TOOLS.pcc, toolList: LIVE_DEEP_TOOL_LIST.pcc });
  assert.deepEqual(runSettings('as-is', 'pcc'), { arrangement: 'deep-first', deepTools: true, toolList: 'short' }, 'A0: "As she is" on the private cloud is deep brain first with the short list');
  assert.deepEqual(runSettings('as-is', 'paid'), { arrangement: LIVE_TURN_ARRANGEMENT.paid, deepTools: LIVE_DEEP_TOOLS.paid, toolList: LIVE_DEEP_TOOL_LIST.paid });
});

proves({ ...C, id: 'v6888.s2.p3.the_run_line_names_the_arrangement_and_every_sentence_and_the_row_says_what_ran', sourceRef: 'telemetry/replay.ts replayRunLine, replayCalls, replayRow' }, () => {
  const seat = { brain: 'pcc' as const, name: "Apple's private cloud", model: null, usdEach: null };
  const line = replayRunLine('on-device-first', seat);
  assert.ok(line.startsWith("This run: Apple's private cloud · On-device decision first"), line);
  assert.equal(line, `This run: Apple's private cloud · On-device decision first · silent · about ${replayCalls('on-device-first', seat)} private-cloud calls`); assert.equal(replayCalls('on-device-first', seat), Math.round(REPLAY_TURNS.length * 0.85), 'the older arrangement: Apple answers some sentences alone');
  assert.equal(replayRunLine('as-is', seat), `This run: Apple's private cloud · As she is · silent · about ${REPLAY_TURNS.length} private-cloud calls`, 'As she is: deep brain first asks every sentence');
  const paid = { brain: 'paid' as const, name: 'Made Up Model', model: 'x', usdEach: 0.01 };
  assert.equal(replayRunLine('on-device-first', paid), replayRunLine('as-is', paid), 'a paid model\'s line for a pill it is not offered is "As she is"');
  const p = { state: 'finished' as const, done: 3, total: 3 };
  // the private cloud in the seat (no paid choice here): the row holds the marks of the settings the run held
  assert.deepEqual(replayRow(1, p, 2, 'as-is').metrics, { startedAt: 1, endedAt: 2, done: 3, total: 3, deepFirst: 1, shortList: 1 });
  assert.deepEqual(replayRow(1, p, 2, 'on-device-first').metrics, { startedAt: 1, endedAt: 2, done: 3, total: 3, onDeviceFirst: 1 });
  assert.deepEqual(replayRow(1, p, 2, 'deep-first').metrics, { startedAt: 1, endedAt: 2, done: 3, total: 3, deepFirst: 1 });
  assert.deepEqual(replayRow(1, p, null).metrics, { startedAt: 1, done: 3, total: 3 });
});

/* ── a run, with stub deps ── */
const SINCE = 1_000_000;
const turnText = (t: ReplayTurn) => t.text;
const script = REPLAY_TURNS as unknown as readonly ReplayTurn[];
const record = (t: ReplayTurn, at: number, route: Record<string, unknown>, answeredBy?: string): ReplayRecord => ({ at, text: { prompt: turnText(t), response: 'Sure thing.' }, route, stages: { firstAudioOut: 1 }, ...(answeredBy ? { answeredBy } : {}) } as unknown as ReplayRecord);
const newRun = (): ReplayRecord[] => script.map((t, i) => record(t, SINCE + i, { deepBrain: 'pcc' }));
const refRun = (R0: number): ReplayRecord[] => script.map((t, i) => (i < 3 ? record(t, R0 + i, { answeredBy: 'apple' }, 'apple') : record(t, R0 + i, { deepBrain: 'pcc' })));
/** A finished run's row (v6.8.8.8 s3: the reference is a run with the on-device decision first, which carries no deepFirst mark). */
const asIsRow = (startedAt: number, o: Record<string, unknown> = {}) => ({ suiteId: REPLAY_SUITE, event: 'replay-run', state: 'finished', metrics: { startedAt, endedAt: startedAt + 50_000, done: 30, total: 30, ...o } });
function deps(over: Partial<ReplayDeps> & { seen?: Array<string | undefined> } = {}): ReplayDeps {
  const { seen, ...rest } = over;
  return { now: () => SINCE, putRow: async () => undefined, flush: async () => undefined, turns: async () => ({ turns: [] }), runs: async () => ({ runs: [] }), closeErrand: async () => undefined, memories: async () => [], removeMemory: async () => true, ownerName: 'Madeup Person',
    run: (async () => { seen?.push(deepToolList('pcc')); return { state: 'finished', done: REPLAY_TURNS.length, total: REPLAY_TURNS.length }; }) as never, ...rest };
}
await provesAsync({ ...C, id: 'v6888.s2.p3.a_run_holds_its_list_while_it_runs_and_clears_it_after', sourceRef: 'telemetry/replay.ts runConversationReplay (runSettings), router/intents.ts deepToolList' }, async () => {
  resetPaidChoiceForTests();
  try {
    for (const [arrangement, want, mark] of [['as-is', 'short', 'shortList'], ['deep-first', 'full', undefined], ['on-device-first', 'short', undefined]] as const) {
      const seen: Array<string | undefined> = [], rows: Array<Record<string, any>> = [];
      await runConversationReplay({ arrangement, deps: deps({ seen, putRow: async (r) => { rows.push(r); } }) });
      assert.deepEqual(seen, [want], `${arrangement}: the list during the run`); assert.equal(deepToolList('pcc'), 'short', `${arrangement}: back to the live list after`);
      assert.equal(rows.at(-1)!.metrics.shortList, mark ? 1 : undefined, `${arrangement}: the row's mark`);
      assert.equal(rows.at(-1)!.metrics.onDeviceFirst, arrangement === 'on-device-first' ? 1 : undefined, `${arrangement}: the older arrangement's mark`);
    }
    // a run that throws leaves the live list too
    const seen: Array<string | undefined> = [];
    await assert.rejects(runConversationReplay({ arrangement: 'deep-first', deps: deps({ seen, run: (async () => { seen.push(deepToolList('pcc')); throw new Error('the run failed'); }) as never }) }), /the run failed/);
    assert.deepEqual(seen, ['full']); assert.equal(deepToolList('pcc'), 'short');
    // with a paid model in the seat the pill it is not offered is "As she is": the paid model's own list
    setPaidChoice({ model: 'claude-sonnet-5-5', level: 'low', maxOutput: 2048 });
    const p: Array<string | undefined> = []; const r = await runConversationReplay({ arrangement: 'on-device-first', deps: deps({ seen: p }) });
    assert.deepEqual(p, ['full'], 'not offered to a paid model: its live list'); assert.match(r.runLine, /As she is/); assert.equal(r.runSeat.brain, 'paid');
  } finally { setArrangementForRun(null); resetPaidChoiceForTests(); }
});

/* ── P5 ── */
proves({ ...C, id: 'v6888.s2.p5.pccCallsOn_and_appleAnsweredAlone_count_calls_and_say_who_answered', sourceRef: 'replay-lib.mjs pccCallsOn, appleAnsweredAlone' }, () => {
  const r = (route: Record<string, unknown>, answeredBy?: string) => ({ route, ...(answeredBy ? { answeredBy } : {}) }) as unknown as ReplayRecord;
  assert.equal(pccCallsOn([r({ deepBrain: 'pcc' })]), 1); assert.equal(pccCallsOn([r({ deepWhy: 'pcc-error' })]), 1, 'a call that failed is a call');
  assert.equal(pccCallsOn([r({ deepBrain: 'pcc', query: { by: 'pcc' } })]), 2, 'and a query the private cloud wrote'); assert.equal(pccCallsOn([r({ query: { by: 'apple' } })]), 0);
  assert.equal(pccCallsOn([r({ deepBrain: 'pcc' }), r({ deepBrain: 'pcc' }), r({ deepBrain: 'qwen' })]), 2, 'across the records of a sentence');
  assert.equal(pccCallsOn([]), 0); assert.equal(pccCallsOn(undefined), 0); assert.equal(pccCallsOn([r({})]), 0);
  assert.equal(appleAnsweredAlone([r({ answeredBy: 'apple' })]), true); assert.equal(appleAnsweredAlone([r({}, 'apple')]), true, 'the record\'s own answeredBy too');
  assert.equal(appleAnsweredAlone([r({ answeredBy: 'apple', deepBrain: 'pcc' })]), false, 'a call was made'); assert.equal(appleAnsweredAlone([r({ answeredBy: 'qwen' })]), false);
  assert.equal(appleAnsweredAlone([]), false, 'no record: nobody answered'); assert.equal(appleAnsweredAlone(undefined), false);
});

proves({ ...C, id: 'v6888.s2.p5.asIsRunBefore_takes_the_newest_finished_on_device_first_run_before_the_time_and_skips_the_rest', sourceRef: 'replay-lib.mjs asIsRunBefore' }, () => {
  const T = 5_000_000;
  const rows = [asIsRow(T - 300), asIsRow(T - 200, { endedAt: undefined }), asIsRow(T - 100, { deepFirst: 1 }), asIsRow(T - 90, { paidSeat: 1 }), { ...asIsRow(T - 80), state: 'stopped' }, { ...asIsRow(T - 70), state: 'running' }, asIsRow(T + 50), asIsRow(T), { ...asIsRow(T - 60), suiteId: 'other' }, { ...asIsRow(T - 50), event: 'tick' }, { suiteId: REPLAY_SUITE, event: 'replay-run', state: 'finished', metrics: {} }];
  assert.deepEqual(asIsRunBefore(rows, T), { startedAt: T - 200, endedAt: null }, 'the newest before T: not deep first, not a paid seat, finished, this suite, started before T (T itself and later are out); no end is null');
  assert.deepEqual(asIsRunBefore([asIsRow(T - 300)], T), { startedAt: T - 300, endedAt: T - 300 + 50_000 });
  assert.equal(asIsRunBefore([asIsRow(T - 100, { deepFirst: 1 }), asIsRow(T - 90, { paidSeat: 1 }), { ...asIsRow(T - 80), state: 'stopped' }], T), null);
  assert.equal(asIsRunBefore([], T), null); assert.equal(asIsRunBefore(undefined, T), null); assert.equal(asIsRunBefore('x', T), null);
});

proves({ ...C, id: 'v6888.s2.p5.allowanceOf_counts_the_calls_and_those_on_sentences_apple_answered_alone_and_allowanceLine_says_both_forms', sourceRef: 'replay-lib.mjs allowanceOf, allowanceLine' }, () => {
  const R0 = 100_000, now = newRun(), ref = refRun(R0);
  assert.deepEqual(allowanceOf(now, script, SINCE), { calls: script.length, appleAloneCalls: null, appleAloneSentences: null, refStartedAt: null }, 'no reference run');
  assert.deepEqual(allowanceOf(now, script, SINCE, { records: ref, since: R0 }), { calls: script.length, appleAloneCalls: 3, appleAloneSentences: 3, refStartedAt: R0 }, 'three sentences Apple answered alone before; each one call now');
  // a query the private cloud wrote on one of them counts as a second call on it
  const two = newRun(); two[0] = record(script[0]!, SINCE, { deepBrain: 'pcc', query: { by: 'pcc' } });
  assert.deepEqual(allowanceOf(two, script, SINCE, { records: ref, since: R0 }), { calls: script.length + 1, appleAloneCalls: 4, appleAloneSentences: 3, refStartedAt: R0 });
  // no call now on a sentence Apple answered alone before: not counted
  const fewer = newRun(); fewer[1] = record(script[1]!, SINCE + 1, { answeredBy: 'apple' }, 'apple');
  assert.deepEqual(allowanceOf(fewer, script, SINCE, { records: ref, since: R0 }), { calls: script.length - 1, appleAloneCalls: 2, appleAloneSentences: 2, refStartedAt: R0 });
  assert.equal(allowanceOf([], script, SINCE).calls, 0);
  const alone = allowanceLine({ calls: 24, appleAloneCalls: 9, appleAloneSentences: 7, refStartedAt: R0 });
  assert.match(alone, /^This run made 24 private-cloud calls\./); assert.match(alone, /9 of them were on 7 sentences Apple on this Mac answered alone, with no call, in your last run with the on-device decision first\.$/);
  assert.match(allowanceLine({ calls: 1, appleAloneCalls: 1, appleAloneSentences: 1, refStartedAt: R0 }), /^This run made 1 private-cloud call\. 1 of them was on 1 sentence Apple/);
  const none = allowanceLine({ calls: 30, appleAloneCalls: null, appleAloneSentences: null, refStartedAt: null });
  assert.match(none, /^This run made 30 private-cloud calls\. No finished run on the private cloud with the on-device decision first is in LocAI's records to compare with\.$/);
});

await provesAsync({ ...C, id: 'v6888.s2.p5.runConversationReplay_returns_its_allowance_from_its_turns_and_runs_and_none_with_a_paid_model', sourceRef: 'telemetry/replay.ts runConversationReplay (allowance)' }, async () => {
  resetPaidChoiceForTests();
  const R0 = 100_000, turns = async () => ({ turns: [...refRun(R0), ...newRun()] }), runs = async () => ({ runs: [asIsRow(R0), asIsRow(SINCE - 10, { deepFirst: 1 }), asIsRow(SINCE + 5)] });
  try {
    const res = await runConversationReplay({ arrangement: 'as-is', deps: deps({ turns, runs }) });
    assert.deepEqual(res.allowance, { calls: script.length, appleAloneCalls: 3, appleAloneSentences: 3, refStartedAt: R0 }, 'the reference is the as-is run before it, with its own records');
    assert.equal(res.records.length, script.length, 'only this run\'s records');
    assert.match(allowanceLine(res.allowance!), /^This run made 30 private-cloud calls\. 3 of them were on 3 sentences/);
    // no earlier on-device-first run: the run's calls and nothing to compare
    const noRef = await runConversationReplay({ arrangement: 'deep-first', deps: deps({ turns: async () => ({ turns: newRun() }), runs: async () => ({ runs: [] }) }) });
    assert.deepEqual(noRef.allowance, { calls: script.length, appleAloneCalls: null, appleAloneSentences: null, refStartedAt: null });
    // a reference whose records are no longer held compares with nothing
    const gone = await runConversationReplay({ deps: deps({ turns: async () => ({ turns: newRun() }), runs }) }); assert.equal(gone.allowance!.appleAloneCalls, null);
    // the runs list failing does not break the run
    const broke = await runConversationReplay({ deps: deps({ turns, runs: async () => { throw new Error('no store'); } }) }); assert.equal(broke.allowance!.appleAloneCalls, null); assert.equal(broke.allowance!.calls, script.length);
    // a paid model in the seat: no allowance (it spends dollars, not the private cloud's calls)
    setPaidChoice({ model: 'claude-sonnet-5-5', level: 'low', maxOutput: 2048 });
    assert.equal(replaySeat().brain, 'paid');
    const paid = await runConversationReplay({ arrangement: 'deep-first', deps: deps({ turns, runs }) });
    assert.equal(paid.allowance, null); assert.equal(paid.runSeat.brain, 'paid');
  } finally { setArrangementForRun(null); resetPaidChoiceForTests(); }
});

finishEvidenceSuite('v6888-s2-short-list');
