// v6.8.8.8 session 4, Gate X (X1 to X3): the deep brain's path is right on both brains. On Ty's Mac, after "Set a timer for 30 seconds."
// and "How long is left on my timer?", "Cancel the timer." made the private cloud set a timer and ask the time left again: session 3 gave
// the next deep turn what LocAI did as a bracketed sentence at the start of his next message, and the cloud read it as something to do.
// Real here: mac/commands.ts runMacCommands and withMacCommands (the routes they report are the records the history is built from), the
// real dispatcher for the ask-first case, hostText.ts, turn/deepHistory.ts (qwenHistory, plainDeeds, offeredNames), mac/macCommand.ts
// commandToolCall and turn/deepTools.ts macCommandOf and runDeepTool, turn/tools.ts (the lists and on_this_mac), qwenResponder.ts
// createQwenResponder over the private cloud's transport (the body it sends is captured), scripts/locai-pcc-service.mjs cleanMessages and
// fitMessages (the service's own gate), brains/paidBrain.ts claudeTurns and paidGenerate, and src/utils/anthropic.ts sendClaudeMessage
// (the exact body its sender transmits, captured as tests/support/anthropicWireCapture.ts captures it). Stubbed: the dispatch (made-up
// results), the launcher's timers answer, the fetch under the responder and the Claude sender (made-up answers), and the Mac dep of
// runDeepTool (it records what it was given). Made-up turn ids and a fixed clock (never today). No Mac, no model, no network. $0.
// Proves: X1 after a 30-second timer and a time-left that runMacCommands really ran, the short list's history is exactly her two
// on_this_mac calls with LocAI's lines as their results and the line Ty heard (no bracket, his messages his words only), the full list's
// is set_timer and time_left, a request with no tools carries one plain line in that turn's own reply, a turn recorded before X1 is the
// plain line, commandToolCall then macCommandOf gives back every kind (a shortcut only as run_shortcut, null when nothing is offered),
// the private cloud's request for "Cancel the timer." carries the two completed calls and ends with his words, the service accepts it
// and fits it without ever leaving a result without its call; the paid lane writes the calls as Claude's tool_use and tool_result blocks
// (and they reach the wire, where they were dropped before) and as the plain line for Gemini; a run's route carries steps (a declined
// ask-first is "Okay, I won't."). X2 the same command twice runs once and counts the repeat, a set and a cancel of the same timer run
// neither and LocAI says so (words first when she spoke), a set and a cancel of different timers are no conflict, a third command is
// not run. X3 on_this_mac says each of its eight kinds with its details, no sentence of the probe's samples is in it, and the short
// list still fits the private cloud's bound.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { readFileSync } from 'node:fs';
import { MAX_TOOLS_CHARS, cleanMessages, fitMessages, messageChars } from '../../scripts/locai-pcc-service.mjs';
import { MAC_COMMAND_KINDS, type MacCommand } from '../../src/utils/tai/mac/macCommand';
import { commandToolCall } from '../../src/utils/tai/mac/macCommand';
import { runMacCommands, withMacCommands, resetMacCommandsForTests, BROWSER_CAPABILITY } from '../../src/utils/tai/mac/commands';
import { hostDeed, deedLine } from '../../src/utils/tai/hostText';
import { qwenHistory, offeredNames, plainDeeds, type DeepMessage } from '../../src/utils/tai/turn/deepHistory';
import { macCommandOf, asOperation, toolArgs, runDeepTool, TIMER_CONFLICT_LINE, type DeepToolCall } from '../../src/utils/tai/turn/deepTools';
// v6.9.1 s1 (rule 19): one list for every deep brain (turn/tools.ts spineTools), so her earlier calls are written as its tools and
// actions. `short` below is the list with his screen, `full` the one without (a paid brain that may not see it). The realtime
// voices keep on_this_mac (brains/realtimeDeclarations.ts).
import { spineTools } from '../../src/utils/tai/turn/tools';
import { offeredActions } from '../../src/utils/tai/turn/spine';
import { ON_THIS_MAC_TOOL } from '../../src/utils/tai/brains/realtimeDeclarations';
import { createQwenResponder, PCC_IDENTITY, QWEN_OWNER_LABEL } from '../../src/utils/tai/qwenResponder';
import { claudeTurns, paidGenerate, paidModelOf, setPaidChoice as choosePaidModel, setPaidKeysForTests, resetPaidBrainForTests } from '../../src/utils/tai/brains/paidBrain';
import { sendClaudeMessage } from '../../src/utils/anthropic';
import { setTimersTransportForTests, resetTimersForTests } from '../../src/utils/tai/standing/timers';
import { setNativeTransportForTests } from '../../src/utils/tai/nativeClient';
import { dispatchSnapshot, setDispatchInputsForTests, resetDispatcherForTests } from '../../src/utils/tai/capabilities/dispatch';
import type { ResolverInputs } from '../../src/utils/tai/capabilities/resolve';
import { CLOUD_PREF_DEFAULTS } from '../../src/utils/tai/cloudPrefs';
import { loadShortcutPrefs, resetShortcutPrefsForTests, setCapabilityAsksFirst } from '../../src/utils/tai/shortcutPrefs';
import type { TaiTurnV1 } from '../../src/utils/tai/sessionProtocol';
import type { TaiResponder, TaiResponderContext } from '../../src/utils/tai/responder';
import { proves, provesAsync, finishEvidenceSuite } from '../support/evidence';
// v6.8.8.10 s5 (Z0.2, rule 19): the paid brain answers only while his Paid brain permission is on, so every choice here is made with it on.
import { setPaidBrainAllowed } from '../../src/utils/tai/brains/paidBrainPrefs';
const setPaidChoice: typeof choosePaidModel = c => { setPaidBrainAllowed(true); choosePaidModel(c); };

const C = { claim: undefined as never, evidence: 'production-behavior' as const };
const T0 = Date.UTC(2031, 0, 6, 9, 0, 0);   // a made-up fixed morning (never today)
const SET_LINE = 'Timer set for 30 seconds.', LEFT_LINE = '20 seconds left on the timer.';
/* v6.8.8.8 s6 (T1, rule 19): a deed's result is what LocAI did on that turn, in the past, with the line he heard (hostText.ts deedResult), no longer the bare line; written out here so the pin does not follow the function. */
const told = (done: 'Done' | 'Not done', line: string) => `${done} on that turn. LocAI told Ty then: "${line}"`;
const SET_RESULT = told('Done', SET_LINE), LEFT_RESULT = told('Done', LEFT_LINE);

/* ── a context that records what LocAI says and routes; a stub dispatch with made-up results ── */
const ctx = (sessionId = 's-x') => { const routes: Array<Record<string, any>> = [], said: string[] = []; const c = { turnIndex: 1, currentTurnId: 't-x', sessionId, onRoute: (r: Record<string, any>) => { routes.push(r); }, onText: (t: string) => { said.push(t); } } as unknown as TaiResponderContext; return { c, routes, said }; };
const stub = (value: unknown) => { const seen: Array<{ id: string; args: Record<string, unknown> }> = []; const dispatch = (async (req: { id: string; args: Record<string, unknown> }) => { seen.push({ id: req.id, args: req.args }); return { status: 'ran', result: { value } }; }) as never; return { dispatch, seen }; };
const noSnapshot = (async () => ({ entries: [] })) as never;
const TIMER = (amount: number, unit: 'seconds' | 'minutes' | 'hours', label: string | null = null): MacCommand => ({ kind: 'set_timer', ms: amount * { seconds: 1000, minutes: 60_000, hours: 3_600_000 }[unit], amount, unit, label });
const user = (id: string, text: string) => ({ id, role: 'user', source: 'typed', recognizedOn: 'none', status: 'final', revisions: 0, startedAt: 1, updatedAt: 1, text }) as unknown as TaiTurnV1;
const turn = (id: string, text: string, route: Record<string, unknown>) => ({ id, role: 'assistant', responseId: `r-${id}`, source: 'qwen-local', generatedText: text, heardText: '', status: 'final', delivery: 'heard', route, startedAt: 1, updatedAt: 1 }) as unknown as TaiTurnV1;

/* the launcher's timers answer: one timer, 30 seconds from T0; the clock is 10 seconds in */
setTimersTransportForTests((async (url: string) => String(url).endsWith('/standing/timers') ? new Response(JSON.stringify({ timers: [{ id: 'tm-1', label: '', setAt: T0, endsAt: T0 + 30_000 }] })) : new Response('{}', { status: 404 })) as typeof fetch);
setNativeTransportForTests((async () => new Response('{}', { status: 404 })) as typeof fetch);

/* the two turns, from what runMacCommands really reported */
const ran = async (cmd: MacCommand, value: unknown) => { const { c, routes, said } = ctx(), { dispatch } = stub(value);
  const line = await runMacCommands([cmd], c, 'owner-intent', { dispatch, snapshot: noSnapshot, now: () => T0 + 10_000 }); return { line, route: routes[0]!, said }; };
const setRan = await ran(TIMER(30, 'seconds'), { timer: { setAt: T0, endsAt: T0 + 30_000 } });
const leftRan = await ran({ kind: 'time_left' }, {});
const HISTORY = [user('u-set', 'Set a timer for 30 seconds.'), turn('a-set', setRan.line, setRan.route), user('u-left', 'How long is left on my timer?'), turn('a-left', leftRan.line, leftRan.route)];
const LIST = { short: spineTools(), full: spineTools({ screen: false }) };
const SHORT = offeredNames(LIST.short), FULL = offeredNames(LIST.full);
const ON_THIS_MAC_KINDS = ['open_app', 'media', 'set_timer', 'cancel_timer', 'time_left', 'browser', 'add_event', 'add_reminder'] as const;
const SET_ARGS = { action: 'set_timer', amount: 30, unit: 'seconds' }, LEFT_ARGS = { action: 'time_left' };
const OWN_WORDS = ['Set a timer for 30 seconds.', 'How long is left on my timer?'];
const noNote = (ms: readonly DeepMessage[]) => ms.every(m => !m.content.includes('[LocAI') && !m.content.includes('did this on that turn') && !m.content.includes('not TIA'));

/* what the two turns should come to, under a list that writes a call with `name` and the given arguments */
const callMsg = (turnId: string, name: string, args: Record<string, unknown>) => ({ role: 'assistant', content: '', tool_calls: [{ id: `deed_${turnId}_0`, type: 'function', function: { name, arguments: JSON.stringify(args) } }] });
const expected = (setName: string, setArgs: Record<string, unknown>, leftName: string, leftArgs: Record<string, unknown>) => [
  { role: 'user', content: 'Set a timer for 30 seconds.' }, callMsg('a-set', setName, setArgs), { role: 'tool', tool_call_id: 'deed_a-set_0', content: SET_RESULT }, { role: 'assistant', content: SET_LINE },
  { role: 'user', content: 'How long is left on my timer?' }, callMsg('a-left', leftName, leftArgs), { role: 'tool', tool_call_id: 'deed_a-left_0', content: LEFT_RESULT }, { role: 'assistant', content: LEFT_LINE },
];

/** v6.8.8.9 s6 (H6): each step also carries its time (ms), a number and not a promise. */
const noMs = (steps: Array<Record<string, unknown>>) => steps.map(({ ms: _ms, ...rest }) => rest);
/* ── records: runMacCommands says each step with its details and its line ── */
proves({ ...C, id: 'v6888.s4.x1.the_routes_runMacCommands_reports_carry_each_step_with_its_command_its_line_and_its_outcome', sourceRef: 'mac/commands.ts say (macCommand.steps)' }, () => {
  assert.equal(setRan.line, SET_LINE); assert.equal(leftRan.line, LEFT_LINE, 'the time left, from the launcher\'s timer and the clock');
  assert.deepEqual(noMs(setRan.route.macCommand.steps), [{ cmd: TIMER(30, 'seconds'), line: SET_LINE, outcome: 'done' }]);
  assert.deepEqual(noMs(leftRan.route.macCommand.steps), [{ cmd: { kind: 'time_left' }, line: LEFT_LINE, outcome: 'done' }]);
  assert.equal(setRan.route.macCommand.kind, 'set_timer'); assert.equal(setRan.route.macCommand.outcome, 'done'); assert.deepEqual(setRan.said, [SET_LINE]);
  assert.equal(hostDeed(turn('a-set', setRan.line, setRan.route)), SET_LINE, 'the record shows LocAI did it');
});

await provesAsync({ ...C, id: 'v6888.s4.x1.two_commands_in_one_turn_are_two_steps_each_with_its_own_line_and_a_declined_ask_first_says_okay_i_wont', sourceRef: 'mac/commands.ts runMacCommands, withMacCommands (steps)' }, async () => {
  const { c, routes } = ctx(), { dispatch } = stub({ opened: true });
  const both = await runMacCommands([{ kind: 'open_app', name: 'Notes' }, TIMER(30, 'seconds')], c, 'conductor', { dispatch, snapshot: noSnapshot });
  const steps = routes[0]!.macCommand.steps as Array<{ cmd: MacCommand; line: string; outcome: string }>;
  assert.equal(steps.length, 2); assert.deepEqual(steps.map(s => s.cmd.kind), ['open_app', 'set_timer']); assert.ok(steps.every(s => s.line.length > 0 && s.outcome === 'done'));
  assert.equal(steps.map(s => s.line).join(' '), both, 'each step\'s line is the part of the line she said');
  // an Asks-first command asks, and his "no" is recorded as that command, declined, with her exact line
  const mod = (id: string, operations: string[]) => ({ id, version: '1', operations, readiness: 'ready', readinessReason: '', permission: 'not-required' });
  const inputs = (): ResolverInputs => ({ asOf: T0, native: { apps: { senses: { state: 'ready', modules: [mod('apps', ['open', 'find', 'openURL', 'browsers'])] } } } as never, consent: { capabilities: [] } as never, shortcuts: loadShortcutPrefs(), cloud: { ...CLOUD_PREF_DEFAULTS }, reserved: {}, navigator: true });
  resetDispatcherForTests(); resetShortcutPrefsForTests(); resetMacCommandsForTests(); setDispatchInputsForTests(inputs);
  try {
    setCapabilityAsksFirst(BROWSER_CAPABILITY, true); resetDispatcherForTests(); setDispatchInputsForTests(inputs);
    assert.equal((await dispatchSnapshot(BROWSER_CAPABILITY)).entries.find(e => e.id === BROWSER_CAPABILITY)!.approval.policy, 'ask');
    const cmd: MacCommand = { kind: 'browser', browser: null, action: 'search', target: 'projectors', engine: null };
    const asked = ctx('s-ask'), q = await runMacCommands([cmd], asked.c, 'owner-intent');
    assert.match(q, /Say yes, or no\.$/); assert.deepEqual(noMs(asked.routes[0]!.macCommand.steps), [{ cmd, line: q, outcome: 'asked' }]);
    const no = ctx('s-ask'), brain = { respond: async () => 'brain said this' } as unknown as TaiResponder;
    assert.equal(await withMacCommands(brain).respond('no', no.c), 'Okay, I won\'t.');
    assert.deepEqual(noMs(no.routes[0]!.macCommand.steps), [{ cmd, line: 'Okay, I won\'t.', outcome: 'declined' }], 'a declined step has her line, not an empty one');
    assert.equal(no.routes[0]!.macCommand.outcome, 'declined');
    const h = qwenHistory([user('u1', 'Search for projectors'), turn('a1', 'Okay, I won\'t.', no.routes[0]!)], undefined, null, SHORT).messages;
    assert.equal(h.find(m => m.role === 'tool')?.content, told('Not done', 'Okay, I won\'t.'), 'and that is the result the next deep turn is given');
  } finally { resetDispatcherForTests(); setDispatchInputsForTests(null); resetShortcutPrefsForTests(); resetMacCommandsForTests(); }
});

/* ── X1: the history ── */
proves({ ...C, id: 'v6888.s4.x1.with_the_short_list_offered_the_history_is_her_two_on_this_mac_calls_with_their_results_and_his_messages_are_his_words', sourceRef: 'turn/deepHistory.ts qwenHistory (offered), hostText.ts deedCalls' }, () => {
  const h = qwenHistory(HISTORY, undefined, null, SHORT);
  assert.deepEqual(h.messages, expected('reminders_timers', SET_ARGS, 'reminders_timers', LEFT_ARGS));
  assert.deepEqual(h.messages.filter(m => m.role === 'user').map(m => m.content), OWN_WORDS, 'his messages are his words only'); assert.ok(noNote(h.messages), 'no bracket, no note'); assert.equal(h.trailingNote, null);
  assert.equal(h.ids.length, h.messages.length); assert.deepEqual([...new Set(h.ids)], ['u-set', 'a-set', 'u-left', 'a-left']);
  const calls = h.messages.flatMap(m => m.role === 'assistant' && m.tool_calls ? m.tool_calls : []);
  assert.deepEqual(calls.map(c => JSON.parse(c.function.arguments)), [SET_ARGS, LEFT_ARGS]); assert.ok(calls.every(c => c.function.name === 'reminders_timers' && c.type === 'function'));
  const sameAgain = qwenHistory(HISTORY, undefined, null, SHORT); assert.deepEqual(sameAgain.messages, h.messages, 'the same history every time (the prefix cache)');
});

proves({ ...C, id: 'v6888.s4.x1.with_the_full_list_offered_the_same_calls_are_set_timer_and_time_left', sourceRef: 'turn/deepHistory.ts qwenHistory; mac/macCommand.ts commandToolCall (own tools)' }, () => {
  const h = qwenHistory(HISTORY, undefined, null, FULL);
  assert.deepEqual(h.messages, expected('reminders_timers', SET_ARGS, 'reminders_timers', LEFT_ARGS)); assert.ok(noNote(h.messages));
  assert.deepEqual(h.messages.flatMap(m => m.role === 'assistant' && m.tool_calls ? m.tool_calls.map(c => c.function.name) : []), ['reminders_timers', 'reminders_timers']);
});

proves({ ...C, id: 'v6888.s4.x1.with_no_tools_each_deed_is_one_plain_line_in_that_turns_own_reply_and_nothing_is_added_to_his_messages', sourceRef: 'turn/deepHistory.ts qwenHistory (offered null); hostText.ts deedLine' }, () => {
  const h = qwenHistory(HISTORY, undefined, null, null);
  assert.deepEqual(h.messages, [{ role: 'user', content: OWN_WORDS[0] }, { role: 'assistant', content: deedLine(SET_LINE) }, { role: 'user', content: OWN_WORDS[1] }, { role: 'assistant', content: deedLine(LEFT_LINE) }]);
  assert.ok(noNote(h.messages)); assert.ok(h.messages.every(m => !('tool_calls' in m && m.tool_calls) && m.role !== 'tool')); assert.equal(h.trailingNote, null);
  assert.deepEqual(qwenHistory(HISTORY, undefined, null).messages, h.messages, 'no argument is no tools');
  // a list that does not offer the command's tool is the plain line too
  assert.deepEqual(qwenHistory(HISTORY, undefined, null, new Set(['web', 'memory'])).messages, h.messages);
  // her words first when she spoke too
  const her = turn('a-both', `${SET_LINE} Good luck with the pasta.`, { ...setRan.route, answeredBy: 'qwen', host: { kind: 'status', leadChars: SET_LINE.length } });
  assert.deepEqual(qwenHistory([user('u1', 'Set a timer and wish me luck'), her, user('u2', 'Thanks')], undefined, null, null).messages.map(m => m.content), ['Set a timer and wish me luck', `Good luck with the pasta.\n\n${deedLine(SET_LINE)}`, 'Thanks']);
});

proves({ ...C, id: 'v6888.s4.x1.a_turn_recorded_before_x1_has_no_steps_and_is_the_plain_line_even_with_tools', sourceRef: 'hostText.ts deedCalls (a macCommand without steps)' }, () => {
  const { steps: _steps, ...old } = setRan.route.macCommand as Record<string, unknown>; void _steps;
  const before = turn('a-old', SET_LINE, { ...setRan.route, macCommand: old });
  for (const offered of [SHORT, FULL]) assert.deepEqual(qwenHistory([user('u1', OWN_WORDS[0]!), before, user('u2', 'Thanks')], undefined, null, offered).messages, [{ role: 'user', content: OWN_WORDS[0] }, { role: 'assistant', content: deedLine(SET_LINE) }, { role: 'user', content: 'Thanks' }]);
  // a keep and an errand are written as the tools that ask for them when those are offered, and plain when they are not
  const keep = turn('a-keep', 'Got it, I\'ll remember that.', { answeredBy: 'none', host: { kind: 'status', whole: true }, kept: { outcome: 'kept' } });
  const k = qwenHistory([user('u1', 'Remember my locker is 14'), keep, user('u2', 'Thanks')], undefined, null, SHORT).messages;
  assert.deepEqual(k.map(m => m.role), ['user', 'assistant', 'tool', 'assistant', 'user']); assert.deepEqual(JSON.parse((k[1] as { tool_calls: Array<{ function: { arguments: string } }> }).tool_calls[0]!.function.arguments), { action: 'remember', fact: 'Remember my locker is 14' }); assert.equal((k[1] as { tool_calls: Array<{ function: { name: string } }> }).tool_calls[0]!.function.name, 'memory');
  assert.deepEqual(qwenHistory([user('u1', 'Remember my locker is 14'), keep, user('u2', 'Thanks')], undefined, null, new Set(['web'])).messages.map(m => m.role), ['user', 'assistant', 'user'], 'memory not offered: the plain line');
});

proves({ ...C, id: 'v6888.s4.x1.trimming_drops_a_whole_turn_never_a_result_without_its_call_or_a_call_without_his_message', sourceRef: 'turn/deepHistory.ts qwenHistory (dropOldest), QWEN_HISTORY_BUDGET_CHARS' }, () => {
  const big = 'A made-up filler sentence that goes on for a while. '.repeat(40);
  const turns: TaiTurnV1[] = [];
  for (let i = 0; i < 30; i++) { turns.push(user(`u${i}`, `${big}${i}`)); turns.push(turn(`a${i}`, setRan.line, setRan.route)); }
  const h = qwenHistory(turns, undefined, null, SHORT);
  assert.ok(h.dropped > 0, 'the history was over its budget'); assert.equal(h.messages[0]!.role, 'user', 'it begins with one of his messages');
  const open = new Set<string>();
  for (const m of h.messages) {
    if (m.role === 'assistant' && m.tool_calls) { open.clear(); m.tool_calls.forEach(c => open.add(c.id)); } else if (m.role === 'tool') assert.ok(open.has(m.tool_call_id), 'a result always follows its call'); else open.clear();
  }
  for (let i = 0; i < h.messages.length; i++) if (h.messages[i]!.role === 'assistant') assert.ok(i > 0 && h.messages.slice(0, i).some(m => m.role === 'user'), 'her reply is never first');
});

/* ── commandToolCall, the inverse of macCommandOf ── */
proves({ ...C, id: 'v6888.s4.x1.commandToolCall_then_macCommandOf_gives_back_the_same_command_for_every_kind_under_both_lists', sourceRef: 'mac/macCommand.ts commandToolCall; turn/deepTools.ts macCommandOf' }, () => {
  const SAID = 'Put dinner with Sam on the calendar for Friday at 7pm', SAID2 = 'Remind me to stretch in one minute';
  const cmds: MacCommand[] = [{ kind: 'open_app', name: 'Notes' }, { kind: 'media', app: 'music', action: 'play' }, { kind: 'media', app: 'spotify', action: 'next' }, { kind: 'media', app: 'tv', action: 'pause' },
    { kind: 'play', app: 'music', what: 'Made-Up Band', whatIs: 'unsure' }, { kind: 'shortcut', name: 'Yurt Lights On', input: null }, TIMER(30, 'seconds'), TIMER(2, 'hours', 'tea'), { kind: 'cancel_timer', label: null }, { kind: 'cancel_timer', label: 'tea' }, { kind: 'time_left' },
    { kind: 'browser', browser: null, action: 'open', target: 'example.com', engine: null }, { kind: 'browser', browser: 'Safari', action: 'search', target: 'projectors', engine: 'Bing' }, { kind: 'add_event', said: SAID }, { kind: 'add_reminder', said: SAID2 },
    { kind: 'read_window', app: null }, { kind: 'read_window', app: 'Notes' }, { kind: 'type_text', app: null, text: 'A made-up line.' }, { kind: 'type_text', app: 'TextEdit', text: 'Another made-up line.' },
    { kind: 'press', app: null, control: 'Save' }, { kind: 'press', app: 'Notes', control: 'File › New Note' }];   // s9 (H1, H2), s10 (H1)
  assert.deepEqual([...new Set(cmds.map(c => c.kind))].sort(), [...MAC_COMMAND_KINDS].sort(), 'every kind is tried');
  const withShortcut = [{ name: 'Yurt Lights On' }];
  const offers = { short: offeredNames(spineTools({ shortcuts: withShortcut })), full: offeredNames(spineTools({ shortcuts: withShortcut, screen: false })) };
  const back = (call: { name: string; args: Record<string, unknown> }, said = '') => { const c = asOperation({ id: 'c', name: call.name, arguments: JSON.stringify(call.args) }); return macCommandOf(c.name, toolArgs(c.arguments), said); };
  const TOOL_OF = { open_app: 'mac_hands', media: 'mac_hands', play: 'mac_hands', shortcut: 'mac_hands', set_timer: 'reminders_timers', cancel_timer: 'reminders_timers', time_left: 'reminders_timers', browser: 'mac_hands', add_event: 'calendar', add_reminder: 'reminders_timers', read_window: 'mac_hands', type_text: 'mac_hands', press: 'mac_hands' } as const;
  for (const list of ['short', 'full'] as const) for (const cmd of cmds) {
    const said = cmd.kind === 'add_event' ? SAID : cmd.kind === 'add_reminder' ? SAID2 : '';
    const call = commandToolCall(cmd, offers[list]!);
    // v6.9.1 s1 (rule 19): `full` is a brain that may not see his screen (screen: false): it is never shown a window read of its own, only the plain line
    if (list === 'full' && cmd.kind === 'read_window') { assert.equal(call, null, 'an action this brain is not offered is not written as its call'); continue; }
    assert.ok(call, `${list}: ${cmd.kind} can be written`);
    assert.equal(call!.name, TOOL_OF[cmd.kind], `${list}: ${cmd.kind} is written as the tool that list offers`);
    assert.deepEqual(back(call!, said), cmd, `${list}: ${cmd.kind} comes back the same`);
    assert.ok(offers[list]!.has(call!.name), 'and it is a tool the request carries');
    // JSON survives the request: the arguments are plain data
    assert.deepEqual(JSON.parse(JSON.stringify(call!.args)), call!.args);
  }
  // nothing offered: null
  for (const cmd of cmds) { assert.equal(commandToolCall(cmd, new Set()), null, cmd.kind); assert.equal(commandToolCall(cmd, new Set(['web', 'memory', 'errand'])), null, cmd.kind); }
  // v6.9.1 s1: with no approved shortcut offered, an earlier shortcut is not written as a call she could make again
  assert.equal(commandToolCall({ kind: 'shortcut', name: 'Yurt Lights On', input: null }, offeredNames(spineTools())!), null, 'a shortcut with none offered');
  // v6.8.8.8 s5 (H7): a named play keeps its type, by the one list's tool and by the realtime voices' on_this_mac
  const song: MacCommand = { kind: 'play', app: 'music', what: 'Made-Up Song', whatIs: 'song' };
  assert.deepEqual(back(commandToolCall(song, SHORT!)!), song);
  assert.deepEqual(macCommandOf('on_this_mac', { kind: 'media', app: 'music', action: 'play', what: 'Made-Up Song', what_is: 'song' }), song);
  // the kinds on_this_mac can write are the kinds it is asked for
  for (const k of ON_THIS_MAC_KINDS) assert.ok(cmds.some(c => (c.kind === 'play' ? 'media' : c.kind) === k), `${k} is covered`);
});

/* ── through the real responder: the private cloud's request for "Cancel the timer." ── */
const nd = (id: string, ...lines: Array<Record<string, unknown>>) => lines.map(l => JSON.stringify({ requestId: id, ...l })).join('\n') + '\n';
async function pccAsk(text: string, history: readonly TaiTurnV1[], tools: readonly unknown[] | null) {
  const bodies: Array<Record<string, any>> = [];
  const fetchImpl = (async (url: string, init?: RequestInit) => {
    if (String(url).endsWith('/status')) return new Response(JSON.stringify({ state: 'ready', pccCheck: { available: true } }));
    const body = JSON.parse(String(init?.body)); bodies.push(body);
    return new Response(nd(body.requestId, { type: 'started', identity: PCC_IDENTITY }, { type: 'text', text: 'Done.' }, { type: 'completed' }), { status: 200 });
  }) as typeof fetch;
  const r = createQwenResponder({ fetchImpl, transport: 'pcc', pollMs: 1 } as never);
  await r.prepare!(new AbortController().signal);
  const context = { onText: () => {}, history, currentTurnId: 't-cur', ...(tools ? { turnTools: { tools, rule: 'THE RULE LINE', onCall: () => {} } } : {}) } as unknown as TaiResponderContext;
  const out = await r.respond(text, context);
  return { body: bodies.at(-1)!, out };
}
const SEND = [...HISTORY, user('t-cur', 'Cancel the timer.')];
await provesAsync({ ...C, id: 'v6888.s4.x1.the_private_clouds_request_for_cancel_the_timer_carries_the_two_completed_calls_and_ends_with_his_words_and_the_service_takes_it', sourceRef: 'qwenResponder.ts transport pcc (qwenHistory with offeredNames(turnTools)); scripts/locai-pcc-service.mjs cleanMessages, fitMessages' }, async () => {
  const { body, out } = await pccAsk('Cancel the timer.', SEND, LIST.short);
  assert.equal(out, 'Done.'); assert.equal(body.tools.length, LIST.short.length, 'the one list went with it');
  assert.ok(offeredActions(body.tools, 'reminders_timers').includes('cancel_timer'));
  const ms = body.messages as DeepMessage[];
  assert.equal(ms[0]!.role, 'system'); assert.deepEqual(ms.slice(1, -1), qwenHistory(HISTORY, undefined, null, SHORT).messages, 'the two completed calls with their results, exactly');
  assert.deepEqual(ms.slice(1, -1).filter(m => m.role === 'tool').map(m => m.content), [SET_RESULT, LEFT_RESULT]);
  const last = ms.at(-1)!; assert.equal(last.role, 'user'); assert.ok(last.content.endsWith(`${QWEN_OWNER_LABEL}Cancel the timer.`), 'ends with his words, unchanged'); assert.ok(noNote(ms), 'no note before it, anywhere');
  assert.ok(!last.content.includes(SET_LINE) && !last.content.includes(LEFT_LINE), 'what LocAI said is not repeated in his message');
  // the service's own gate: the request is accepted as sent
  const clean = cleanMessages(ms); assert.ok(clean, 'cleanMessages accepts it'); assert.equal(clean!.messages.length, ms.length);
  assert.deepEqual(clean!.messages.filter((m: DeepMessage) => m.role === 'tool').map((m: DeepMessage) => m.content), [SET_RESULT, LEFT_RESULT]);
  const fitted = fitMessages(clean!.messages); assert.ok(fitted); assert.equal(fitted!.dropped, 0, 'and fits whole');
  // with a small budget it drops whole turns from the front: a result never stands without its call
  const size = (m: readonly DeepMessage[]) => m.reduce((n, x) => n + messageChars(x), 0), whole = size(clean!.messages);
  for (let budget = whole; budget >= 0; budget -= 17) {
    const f = fitMessages(clean!.messages, budget); if (!f) continue;
    const open = new Set<string>();
    for (const m of f.messages as DeepMessage[]) { if (m.role === 'assistant' && m.tool_calls) { open.clear(); m.tool_calls.forEach(c => open.add(c.id)); } else if (m.role === 'tool') assert.ok(open.has(m.tool_call_id), `budget ${budget}: a result has its call`); else if (m.role !== 'system') open.clear(); }
    const body0 = (f.messages as DeepMessage[]).find(m => m.role !== 'system'); assert.equal(body0?.role, 'user', `budget ${budget}: the history begins with his message`);
    assert.ok(cleanMessages(f.messages), `budget ${budget}: and the service still accepts what is left`);
  }
  assert.ok(fitMessages(clean!.messages, 200)?.dropped === undefined || fitMessages(clean!.messages, 200)!.messages.length < ms.length);
});

await provesAsync({ ...C, id: 'v6888.s4.x1.the_responders_request_with_the_full_list_or_with_no_tools_is_written_for_what_it_carries', sourceRef: 'qwenResponder.ts transport pcc (offeredNames(turnTools?.tools))' }, async () => {
  const full = await pccAsk('Cancel the timer.', SEND, LIST.full); const f = full.body.messages as DeepMessage[];
  assert.deepEqual(f.flatMap(m => m.role === 'assistant' && m.tool_calls ? m.tool_calls.map(c => c.function.name) : []), ['reminders_timers', 'reminders_timers']); assert.ok(noNote(f));
  const none = await pccAsk('Cancel the timer.', SEND, null); const n = none.body.messages as DeepMessage[];
  assert.equal(none.body.tools, undefined); assert.ok(n.every(m => m.role !== 'tool' && !('tool_calls' in m && m.tool_calls)), 'no call where no tool is carried');
  assert.deepEqual(n.slice(1, -1), qwenHistory(HISTORY, undefined, null, null).messages); assert.ok(noNote(n));
  assert.ok(n.at(-1)!.content.endsWith('Cancel the timer.') && !n.at(-1)!.content.includes('LocAI told'), 'his message carries no note');
  for (const m of n.slice(1, -1).filter(x => x.role === 'assistant')) assert.ok(m.content.startsWith('On that turn LocAI told '), 'the plain line is in the assistant turn');
});

/* ── the paid lane ── */
const HIST = qwenHistory(HISTORY, undefined, null, SHORT).messages, PAID_IN: DeepMessage[] = [...HIST, { role: 'user', content: 'Cancel the timer.' }];
proves({ ...C, id: 'v6888.s4.x1.claudeTurns_writes_her_calls_as_tool_use_blocks_their_results_as_a_user_turn_of_tool_result_blocks_then_her_line_then_his_words', sourceRef: 'brains/paidBrain.ts claudeTurns' }, () => {
  const t = claudeTurns([{ role: 'system', content: 'You are TIA.' }, ...PAID_IN]);
  assert.equal(t.length, 9, 'the system message is taken apart; two user turns of results are one each');
  assert.deepEqual(t, [
    { role: 'user', content: OWN_WORDS[0] },
    { role: 'assistant', content: [{ type: 'tool_use', id: 'deed_a-set_0', name: 'reminders_timers', input: SET_ARGS }] },
    { role: 'user', content: [{ type: 'tool_result', tool_use_id: 'deed_a-set_0', content: SET_RESULT }] },
    { role: 'assistant', content: SET_LINE },
    { role: 'user', content: OWN_WORDS[1] },
    { role: 'assistant', content: [{ type: 'tool_use', id: 'deed_a-left_0', name: 'reminders_timers', input: LEFT_ARGS }] },
    { role: 'user', content: [{ type: 'tool_result', tool_use_id: 'deed_a-left_0', content: LEFT_RESULT }] },
    { role: 'assistant', content: LEFT_LINE },
    { role: 'user', content: 'Cancel the timer.' },
  ]);
  // her words before a call stay as a text block; two calls' results share one user turn
  const two = claudeTurns([{ role: 'user', content: 'Two things' }, { role: 'assistant', content: 'On it.', tool_calls: [{ id: 'k1', type: 'function', function: { name: 'open_app', arguments: '{"name":"Notes"}' } }, { id: 'k2', type: 'function', function: { name: 'time_left', arguments: '{broken' } }] },
    { role: 'tool', tool_call_id: 'k1', content: 'Opened Notes.' }, { role: 'tool', tool_call_id: 'k2', content: 'No timer is running.' }, { role: 'assistant', content: 'Done.' }]);
  assert.deepEqual(two[1], { role: 'assistant', content: [{ type: 'text', text: 'On it.' }, { type: 'tool_use', id: 'k1', name: 'open_app', input: { name: 'Notes' } }, { type: 'tool_use', id: 'k2', name: 'time_left', input: {} }] }, 'an unreadable argument string is an empty input');
  assert.deepEqual(two[2], { role: 'user', content: [{ type: 'tool_result', tool_use_id: 'k1', content: 'Opened Notes.' }, { type: 'tool_result', tool_use_id: 'k2', content: 'No timer is running.' }] });
});

await provesAsync({ ...C, id: 'v6888.s4.x1.the_production_claude_sender_puts_the_tool_use_and_tool_result_blocks_on_the_wire', sourceRef: 'src/utils/anthropic.ts sendClaudeMessage (converter); tests/support/anthropicWireCapture.ts' }, async () => {
  const sse = (events: Array<Record<string, unknown>>) => events.map(e => `event: ${e.type}\ndata: ${JSON.stringify(e)}\n\n`).join('');
  const reply = sse([{ type: 'message_start', message: { usage: { input_tokens: 40 } } }, { type: 'content_block_start', index: 0, content_block: { type: 'text', text: '' } }, { type: 'content_block_delta', index: 0, delta: { type: 'text_delta', text: 'Done.' } }, { type: 'content_block_stop', index: 0 }, { type: 'message_delta', delta: { stop_reason: 'end_turn' }, usage: { output_tokens: 3 } }, { type: 'message_stop' }]);
  const bodies: Array<Record<string, any>> = [], original = globalThis.fetch;
  globalThis.fetch = (async (_u: RequestInfo | URL, init?: RequestInit) => { bodies.push(JSON.parse(String(init?.body))); return new Response(reply, { headers: { 'content-type': 'text/event-stream' } }); }) as typeof fetch;
  try {
    await sendClaudeMessage('made-up-claude-key', claudeTurns(PAID_IN) as never, { model: 'claude-sonnet-5-5', systemPrompt: 'You are TIA.', maxTokens: 400, temperature: 1, trace: { surface: 'wire-capture', kind: 'initial' } } as never, () => {}, () => {}, () => {});
  } finally { globalThis.fetch = original; }
  assert.equal(bodies.length, 1); const wire = bodies[0]!.messages as Array<{ role: string; content: unknown }>;
  const blocks = (r: string, type: string) => wire.filter(m => m.role === r && Array.isArray(m.content)).flatMap(m => (m.content as Array<Record<string, unknown>>).filter(b => b.type === type));
  assert.deepEqual(blocks('assistant', 'tool_use').map(b => [b.id, b.name, b.input]), [['deed_a-set_0', 'reminders_timers', SET_ARGS], ['deed_a-left_0', 'reminders_timers', LEFT_ARGS]], 'her calls are on the wire (they were dropped before)');
  assert.deepEqual(blocks('user', 'tool_result').map(b => [b.tool_use_id, b.content]), [['deed_a-set_0', SET_RESULT], ['deed_a-left_0', LEFT_RESULT]], 'and their results');
  assert.equal(wire.length, 9); assert.equal(wire.at(-1)!.role, 'user'); assert.ok(JSON.stringify(wire.at(-1)).includes('Cancel the timer.'));
  assert.ok(!JSON.stringify(wire).includes('[LocAI') && !JSON.stringify(wire).includes('did this on that turn'));
  // each result follows the call it answers, directly
  wire.forEach((m, i) => { if (Array.isArray(m.content) && (m.content as Array<{ type: string }>)[0]?.type === 'tool_use') { const next = wire[i + 1]!; assert.equal(next.role, 'user'); assert.equal((next.content as Array<{ tool_use_id: string }>)[0]!.tool_use_id, ((m.content as Array<{ id: string }>)[0]!).id); } });
});

proves({ ...C, id: 'v6888.s4.x1.plainDeeds_gives_gemini_no_tool_messages_and_the_plain_line_in_the_assistant_turn', sourceRef: 'turn/deepHistory.ts plainDeeds' }, () => {
  const p = plainDeeds(PAID_IN);
  assert.deepEqual(p, [{ role: 'user', content: OWN_WORDS[0] }, { role: 'assistant', content: deedLine(SET_LINE) }, { role: 'user', content: OWN_WORDS[1] }, { role: 'assistant', content: deedLine(LEFT_LINE) }, { role: 'user', content: 'Cancel the timer.' }]);
  assert.ok(p.every(m => m.role !== 'tool' && !('tool_calls' in m && m.tool_calls))); assert.ok(noNote(p));
  assert.deepEqual(p, qwenHistory(HISTORY, undefined, null, null).messages.concat({ role: 'user', content: 'Cancel the timer.' }), 'the same as the history written for a request with no tools');
  assert.deepEqual(plainDeeds([{ role: 'user', content: 'Hi' }, { role: 'assistant', content: 'Hello.' }]), [{ role: 'user', content: 'Hi' }, { role: 'assistant', content: 'Hello.' }], 'a history with no calls is as it was');
});

await provesAsync({ ...C, id: 'v6888.s4.x1.paidGenerate_hands_claude_the_blocks_and_gemini_the_plain_line', sourceRef: 'brains/paidBrain.ts paidGenerate (claudeTurns for Claude, plainDeeds for Gemini)' }, async () => {
  setPaidKeysForTests(p => (p === 'gemini' ? 'made-up-gemini-key' : 'made-up-claude-key'));
  try {
    const req = { requestId: 'req-x', messages: [{ role: 'system', content: 'You are TIA.' }, ...PAID_IN] };
    const geminiSeen: Array<Record<string, any>> = [], claudeSeen: Array<{ messages: any[] }> = [];
    const gemini = (async (a: Record<string, any>) => { geminiSeen.push(a); a.onChunk?.('Done.'); return { text: 'Done.', streamed: true, usage: { inputTokens: 10, outputTokens: 2 }, costUsd: 0.001 }; }) as never;
    const claude = (async (_k: string, messages: any[], _o: unknown, onChunk: (t: string) => void, _t: unknown, onUsage: (u: unknown) => void) => { claudeSeen.push({ messages }); onChunk('Done.'); onUsage({ inputTokens: 10, outputTokens: 2, cost: 0.001 }); }) as never;
    const h = paidModelOf('gemini-4-hydrogen')!; setPaidChoice({ model: h.id, level: h.defaultLevel, maxOutput: 2048 });
    assert.equal((await paidGenerate(req, undefined, { gemini })).status, 200);
    const parts = (geminiSeen[0]!.contents as Array<{ role: string; parts: Array<Record<string, unknown>> }>);
    assert.deepEqual(parts.map(c => [c.role, c.parts.length, Object.keys(c.parts[0]!)[0]]), [['user', 1, 'text'], ['model', 1, 'text'], ['user', 1, 'text'], ['model', 1, 'text'], ['user', 1, 'text']], 'Gemini: text only, no calls or results');
    assert.equal(parts[1]!.parts[0]!.text, deedLine(SET_LINE)); assert.equal(parts[3]!.parts[0]!.text, deedLine(LEFT_LINE));
    const s = paidModelOf('claude-sonnet-5-5')!; setPaidChoice({ model: s.id, level: s.defaultLevel, maxOutput: 2048 });
    assert.equal((await paidGenerate(req, undefined, { claude })).status, 200);
    assert.deepEqual(claudeSeen[0]!.messages, claudeTurns(PAID_IN), 'Claude: its own blocks');
    assert.equal(claudeSeen[0]!.messages.filter(m => Array.isArray(m.content) && m.content[0]?.type === 'tool_use').length, 2);
  } finally { resetPaidBrainForTests(); }
});

/* ── X2: the same command twice is one, a set and a cancel of one timer are neither ── */
const call = (name: string, args: Record<string, unknown> | string = {}): DeepToolCall => ({ id: `c-${name}-${Math.random().toString(36).slice(2, 6)}`, name, arguments: typeof args === 'string' ? args : JSON.stringify(args) });
const onMac = (args: Record<string, unknown>) => call('on_this_mac', args);
function deepRig() {
  const routes: Array<Record<string, any>> = [], said: string[] = [], seatCtx: TaiResponderContext[] = [], given: Array<[readonly MacCommand[], string]> = [];
  const seat = { source: 'qwen-local', label: 'seat', streaming: true, model: { requested: 's', resolved: 's' }, respond: async (_t: string, c: TaiResponderContext) => { seatCtx.push(c); return 'seat says'; } } as unknown as TaiResponder;
  const context = { sessionId: 's-1', currentTurnId: 't-1', onRoute: (r: Record<string, any>) => routes.push(r), onText: (t: string) => said.push(t), turnTools: { tools: [], rule: 'R', onCall: () => {} } } as unknown as TaiResponderContext;
  const mac = (async (cmds: readonly MacCommand[], _c: TaiResponderContext, by: string) => { given.push([cmds, by]); return `Ran ${cmds.map(c => c.kind).join(' then ')}.`; }) as never;
  return { routes, said, seatCtx, given, run: (calls: DeepToolCall[], words = '') => runDeepTool({ text: 'His sentence here.', words, calls, context, seat, deps: { mac } }) };
}
const SET30 = { kind: 'set_timer', amount: 30, unit: 'seconds' };
const deepToolOf = (r: ReturnType<typeof deepRig>) => r.routes.find(x => x.deepTool)!.deepTool;
await provesAsync({ ...C, id: 'v6888.s4.x2.two_calls_for_the_same_command_run_it_once_and_the_route_counts_the_repeat', sourceRef: 'turn/deepTools.ts runDeepTool (sameCommand)' }, async () => {
  const r = deepRig(), line = await r.run([onMac(SET30), onMac(SET30)]);
  assert.equal(line, 'Ran set_timer.'); assert.equal(r.given.length, 1, 'the Mac dep is asked once'); assert.deepEqual(r.given[0]![0], [TIMER(30, 'seconds')], 'with one command'); assert.equal(r.given[0]![1], 'conductor');
  assert.deepEqual(deepToolOf(r), { called: ['on_this_mac', 'on_this_mac'], ran: 'on_this_mac', repeated: 1 }, 'repeated 1, and the repeat is not listed in notRun');
  // the same command by the six's own tool and by on_this_mac is the same command
  const m = deepRig(); await m.run([call('set_timer', { amount: 30, unit: 'seconds' }), onMac(SET30), onMac({ ...SET30, label: '' })]);
  assert.equal(m.given.length, 1); assert.deepEqual(m.given[0]![0], [TIMER(30, 'seconds')]); assert.equal(deepToolOf(m).repeated, 2); assert.equal(deepToolOf(m).notRun, undefined);
  // v6.9.1 s1: and by the one list's reminders_timers
  const t = deepRig(); await t.run([call('reminders_timers', { action: 'set_timer', amount: 30, unit: 'seconds' }), onMac(SET30)]); assert.equal(t.given[0]![0].length, 1); assert.equal(deepToolOf(t).repeated, 1);
  // a different length is a different command
  const d = deepRig(); await d.run([onMac(SET30), onMac({ kind: 'set_timer', amount: 45, unit: 'seconds' })]);
  assert.deepEqual(d.given[0]![0].map(c => (c as { amount: number }).amount), [30, 45]); assert.equal(deepToolOf(d).repeated, undefined); assert.equal(deepToolOf(d).also, 'on_this_mac');
  // a repeated time-left or cancel is one too
  for (const a of [{ kind: 'time_left' }, { kind: 'cancel_timer' }, { kind: 'open_app', name: 'Notes' }]) { const x = deepRig(); await x.run([onMac(a), onMac(a)]); assert.equal(x.given[0]![0].length, 1, JSON.stringify(a)); assert.equal(deepToolOf(x).repeated, 1); }
});

await provesAsync({ ...C, id: 'v6888.s4.x2.a_set_and_a_cancel_of_the_same_timer_run_neither_and_locai_says_so_in_its_own_marked_line', sourceRef: 'turn/deepTools.ts runDeepTool (timerConflict, TIMER_CONFLICT_LINE)' }, async () => {
  const r = deepRig(), line = await r.run([onMac(SET30), onMac({ kind: 'cancel_timer' })]);
  assert.equal(r.given.length, 0, 'the Mac dep is never called'); assert.equal(line, TIMER_CONFLICT_LINE); assert.deepEqual(r.said, [TIMER_CONFLICT_LINE]);
  assert.equal(deepToolOf(r).conflict, 'set-and-cancel-timer'); assert.equal(deepToolOf(r).ran, null); assert.equal(r.seatCtx.length, 0, 'the seat is not asked again');
  assert.deepEqual(r.routes.find(x => x.host)!.host, { kind: 'status', whole: true }, 'the whole reply is LocAI\'s'); assert.equal(r.routes.find(x => x.host)!.answeredBy, 'none');
  // with her words first: her words, then LocAI's line, marked as the tail
  const w = deepRig(), withWords = await w.run([call('set_timer', { amount: 30, unit: 'seconds' }), call('cancel_timer')], 'Sure.');
  assert.equal(withWords, `Sure. ${TIMER_CONFLICT_LINE}`); assert.equal(w.given.length, 0); assert.deepEqual(w.said, [` ${TIMER_CONFLICT_LINE}`], 'only LocAI\'s part is said after her words');
  assert.deepEqual(w.routes.find(x => x.host)!.host, { kind: 'status', tailChars: TIMER_CONFLICT_LINE.length + 1 }); assert.equal(deepToolOf(w).conflict, 'set-and-cancel-timer');
  const one = deepRig(); assert.equal(await one.run([call('reminders_timers', { action: 'set_timer', amount: 30, unit: 'seconds' }), call('reminders_timers', { action: 'cancel_timer' })]), TIMER_CONFLICT_LINE, 'by the one list\'s tool too'); assert.equal(one.given.length, 0);
  // in either order, and the cancel names the same label
  const rev = deepRig(); assert.equal(await rev.run([onMac({ kind: 'cancel_timer', label: 'Tea' }), onMac({ kind: 'set_timer', amount: 3, unit: 'minutes', label: 'tea' })]), TIMER_CONFLICT_LINE); assert.equal(rev.given.length, 0);
  // a third command alongside does not rescue the pair
  const three = deepRig(); assert.equal(await three.run([onMac(SET30), onMac({ kind: 'open_app', name: 'Notes' }), onMac({ kind: 'cancel_timer' })]), TIMER_CONFLICT_LINE); assert.equal(three.given.length, 0);
});

await provesAsync({ ...C, id: 'v6888.s4.x2.a_set_and_a_cancel_of_different_timers_are_no_conflict_and_a_fourth_command_is_not_run', sourceRef: 'turn/deepTools.ts runDeepTool (timerConflict, up to three commands)' }, async () => {
  const r = deepRig(), line = await r.run([onMac({ kind: 'set_timer', amount: 10, unit: 'minutes', label: 'tea' }), onMac({ kind: 'cancel_timer', label: 'pasta' })]);
  assert.equal(line, 'Ran set_timer then cancel_timer.'); assert.deepEqual(r.given[0]![0].map(c => c.kind), ['set_timer', 'cancel_timer']); assert.equal(deepToolOf(r).conflict, undefined); assert.equal(deepToolOf(r).ran, 'on_this_mac'); assert.equal(deepToolOf(r).also, 'on_this_mac');
  // a cancel with no label and a set that has none is a conflict; a set with a label and a cancel with none is one too (the cancel could be that timer)
  const bare = deepRig(); assert.equal(await bare.run([onMac({ kind: 'set_timer', amount: 10, unit: 'minutes', label: 'tea' }), onMac({ kind: 'cancel_timer' })]), TIMER_CONFLICT_LINE);
  // three different commands plus a fourth: the fourth is not run and is listed
  const three = deepRig(), l3 = await three.run([onMac({ kind: 'open_app', name: 'Notes' }), onMac(SET30), onMac({ kind: 'time_left' }), onMac({ kind: 'cancel_timer', label: 'tea' })]);
  assert.equal(l3, 'Ran open_app then set_timer then time_left.'); assert.deepEqual(three.given[0]![0].map(c => c.kind), ['open_app', 'set_timer', 'time_left']); assert.deepEqual(deepToolOf(three).notRun, ['on_this_mac']); assert.equal(deepToolOf(three).repeated, undefined);
  // a repeat beside three different commands: the repeat is counted, not listed; the fourth different one is listed
  const rep = deepRig(); await rep.run([onMac({ kind: 'open_app', name: 'Notes' }), onMac({ kind: 'open_app', name: 'Notes' }), onMac(SET30), onMac({ kind: 'time_left' }), onMac({ kind: 'cancel_timer', label: 'tea' })]);
  assert.deepEqual(rep.given[0]![0].map(c => c.kind), ['open_app', 'set_timer', 'time_left']); assert.equal(deepToolOf(rep).repeated, 1); assert.deepEqual(deepToolOf(rep).notRun, ['on_this_mac'], 'only the cancel_timer');
});

/* ── X3: on_this_mac says each kind plainly; the short list still fits ── */
const readJson = (p: string) => JSON.parse(readFileSync(p, 'utf8')) as Record<string, any>;
proves({ ...C, id: 'v6888.s4.x3.on_this_macs_description_says_each_of_the_eight_kinds_with_its_details', sourceRef: 'brains/realtimeDeclarations.ts ON_THIS_MAC_TOOL' }, () => {
  const text = ON_THIS_MAC_TOOL.function.description, lines = text.split('\n');
  assert.equal(ON_THIS_MAC_KINDS.length, 8);
  const DETAIL: Record<string, string[]> = { open_app: ['app', 'name'], media: ['play', 'pause', 'next', 'previous', 'what'], set_timer: ['new timer', 'amount', 'unit'], cancel_timer: ['stop', 'label'], time_left: ['how long is left'], browser: ['action', 'target', 'open', 'search'], add_event: ['calendar'], add_reminder: ['reminder'] };
  for (const kind of ON_THIS_MAC_KINDS) {
    const own = lines.filter(l => l.startsWith(`${kind}:`)); assert.equal(own.length, 1, `${kind} has one line`);
    for (const w of DETAIL[kind]!) assert.ok(own[0]!.toLowerCase().includes(w), `${kind}'s line says "${w}"`);
  }
  assert.ok(lines.find(l => l.startsWith('set_timer:'))!.toLowerCase().includes('new'), 'a set is a new timer'); assert.ok(!/\bset\b|\bstart\b|\bnew\b/i.test(lines.find(l => l.startsWith('cancel_timer:'))!), 'a cancel is not worded as a set');
  assert.ok(!/\bset\b|\bstart\b|\bnew\b|\bcancel\b/i.test(lines.find(l => l.startsWith('time_left:'))!), 'the time left is not worded as a set or a cancel');
  const props = (ON_THIS_MAC_TOOL.function.parameters as { properties: Record<string, unknown> }).properties;
  for (const f of ['amount', 'unit', 'label', 'target', 'browser', 'engine', 'what', 'action', 'app', 'name']) assert.ok(f in props, `${f} is a field`);
});

proves({ ...C, id: 'v6888.s4.x3.the_short_list_with_on_this_macs_new_wording_still_fits_the_private_clouds_bound', sourceRef: 'turn/tools.ts spineTools; scripts/locai-pcc-service.mjs MAX_TOOLS_CHARS' }, () => {
  assert.ok(JSON.stringify(LIST.short).length <= MAX_TOOLS_CHARS, `${JSON.stringify(LIST.short).length} of ${MAX_TOOLS_CHARS}`);
  assert.ok(JSON.stringify(LIST.full).length <= MAX_TOOLS_CHARS, 'and the list without his screen too');
  const twenty = Array.from({ length: 20 }, (_, i) => ({ name: `Made-Up Shortcut ${i + 1}` }));
  assert.ok(JSON.stringify(spineTools({ shortcuts: twenty })).length <= MAX_TOOLS_CHARS, 'with twenty shortcuts');
});

proves({ claim: undefined as never, evidence: 'source-static', id: 'v6888.s4.x3.no_sentence_of_the_probes_samples_or_the_replay_is_in_the_tool', sourceRef: 'brains/realtimeDeclarations.ts ON_THIS_MAC_TOOL; turn/tools.ts spineTools; scripts/probe/command-samples.json, replay-script.json' }, () => {
  const all = JSON.stringify([ON_THIS_MAC_TOOL, ...spineTools()]).toLowerCase(), norm = (s: string) => s.toLowerCase().replace(/\s+/g, ' ').trim();
  const samples = readJson('scripts/probe/command-samples.json'), replay = readJson('scripts/probe/replay-script.json');
  const sentences = [...samples.commands.map((c: { text: string }) => c.text), ...samples.stays.map((c: { text: string }) => c.text), ...samples.pairs.map((c: { text: string }) => c.text), ...replay.turns.map((t: { text: string }) => t.text)].map(norm).filter(Boolean);
  assert.ok(sentences.length > 30, 'the samples were read');
  assert.deepEqual(sentences.filter(s => all.includes(s)), [], 'no sentence of the samples or the replay is in the tool');
});

finishEvidenceSuite('v6.8.8.8 session 4 Gate X — the deep brain\'s path is right on both brains (what LocAI did is her earlier call with its result, never a note in his message; the same command twice is one; a set and a cancel of one timer are neither)');
resetTimersForTests(); setTimersTransportForTests(null); setNativeTransportForTests(null);
