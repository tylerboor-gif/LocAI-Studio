// v6.8.8.8 session 3, Gate R (R1, R2, R4), rewritten in session 7 (rule 19: the first question and each kind's own question, readingOf,
// detailQuestion and `plain` are gone; the read is the yes or no, then the tools reader). Real router/commandRead.ts (toolOutcome,
// commandOutcome, readCommand, the trial switch's reading), router/router.ts (readCommandsFirst, appleCommandAsk and
// appleCommandAskTools over a stub native transport) and the real createHybridBrain under deep brain first with a stub deep seat (the
// private cloud's stand-in, counted) and a stub Mac command runner. Made-up sentences, shortcut and browser names; an injected
// clock for the times; no model, no network, no clock of today. $0.
// Proves: R2 toolOutcome and commandOutcome read each kind as it was said: a timer's amount and unit become one length in his unit
// ("30" seconds stays 30 seconds, v6.8.8.8 s3 C1), a play he named is the play command (C2), a browser not on his Mac reads as his
// default, a shortcut not in his list is none. R4 the command read is on with the one form `simple` and his switch turns it off (Gate L); readCommandsFirst is null when off and the read's commands when on; appleCommandAsk sends the app's own text to the
// on-device `decide`; under deep brain first a turn the read named a command on runs it and the deep seat is never called (no
// private-cloud call), a turn it named none on goes to the deep seat once, a play he named goes on as the play command, and the
// route carries commandFirst with its time, the first question's time and what the read named.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { READ_KINDS, LIVE_COMMAND_READ, actQuestionLean, commandOutcome, commandReadNow, readCommand, toolOutcome,
  type CommandAsk, type CommandAskTools, type ReadChoices } from '../../src/utils/tai/router/commandRead';
import { appleCommandAsk, readCommandsFirst } from '../../src/utils/tai/router/router';
import { decisionPrompt, setArrangementForRun } from '../../src/utils/tai/router/intents';
import { createTypedRouter, type Decide, type Facts } from '../../src/utils/tai/router/router';
import { createHybridBrain } from '../../src/utils/tai/brains/hybridBrain';
import { setNativeTransportForTests } from '../../src/utils/tai/nativeClient';
import { amountOf, type MacCommand } from '../../src/utils/tai/mac/macCommand';   // v6.8.8.8 s3 (Gate C): amountOf moved here with the timer's length
import type { TaiResponder, TaiResponderContext } from '../../src/utils/tai/responder';
import { decideSchemaProblem } from '../../scripts/tai-native/apple-decide-kinds.mjs';
import { proves, provesAsync, finishEvidenceSuite } from '../support/evidence';
import { resetCommandKindsForTests } from '../../src/utils/tai/router/commandRead';
import { ALONE_COMMAND_KINDS, LIVE_COMMAND_KINDS } from '../../src/utils/tai/router/commandRead';
// v6.9.1 s1 (rule 19): no kind is read on this Mac by default now (LIVE_COMMAND_KINDS is []); the read is kept, so it is proven with the
// kinds lit, as when he puts them on this Mac (ALONE_COMMAND_KINDS is the same seven, in the same order, that were live before).
resetCommandKindsForTests(ALONE_COMMAND_KINDS);

const C = { claim: undefined as never, evidence: 'production-behavior' as const };
type Values = Record<string, unknown>;
const SHORTCUTS = ['Yurt Lights On', 'Morning Mode'], BROWSERS = ['Safari', 'Google Chrome', 'Firefox'];
const CHOICES: ReadChoices = { shortcuts: SHORTCUTS, browsers: BROWSERS };
// s6 (G4, G6): what the read checks a command against, and the kinds it may act on, given (the app's own are the Mac's and an empty list: proved in v6888-s6-gate-g.ts)
// s9 (Y3, rule 19): a play is read on this Mac only when its name is in his Music library (libraryHas), so the library is given as having it.
const GIVEN = { appFound: () => true, timersRunning: () => 1, libraryHas: () => true, kinds: () => READ_KINDS };
const FIRST = 'TaiMacCommandAct';
type Call = { name: string; arguments: Values };
/** A scripted asker: answers each question by its schema's name and logs the order, the instructions and the signal it was given. */
type Script = Record<string, Values | Error>;
function scripted(by: Script) {
  const log: Array<{ name: string; instructions: string; signal: AbortSignal | undefined }> = [];
  const ask: CommandAsk = async (instructions, schema, signal) => { log.push({ name: schema.name, instructions, signal }); const v = by[schema.name]; if (v instanceof Error) throw v; return { values: v ?? {}, ms: 3 }; };
  return { ask, log, names: () => log.map(x => x.name) };
}
/** The tools reader's calls, in the model's own order. */
const toolsOf = (calls: Call[]): CommandAskTools => async () => ({ calls, ms: 3, order: 'model' });
const clock = () => { let t = 100; return () => (t += 7); };   // a made-up clock: every reading of it moves 7 ms
const TIMER_30S: Values = { action: 'set', amount: '30', unit: 'seconds', label: '' };
const TIMER_CALL: Call = { name: 'timer', arguments: TIMER_30S }, PAUSE_CALL: Call = { name: 'media', arguments: { app: 'music', action: 'pause' } };
const PLAY_CALL: Call = { name: 'play', arguments: { app: 'music', what: 'Paper Lanterns', what_is: 'album' } };

/* ── R2: toolOutcome reads each tool as it was said, and commandOutcome gives the command or none ── */
proves({ ...C, id: 'v6888.s3.r2.toolOutcome_reads_each_tool_as_it_was_said_and_commandOutcome_gives_the_command_or_none', sourceRef: 'router/commandRead.ts toolOutcome, commandOutcome, amountOf' }, () => {
  const reading = (name: string, v: unknown, choices = CHOICES) => toolOutcome(name, v, choices).reading;
  const cmd = (name: string, v: unknown, choices = CHOICES) => { const r = reading(name, v, choices); return r ? commandOutcome(r, 'A made-up sentence.').command : null; };
  // timer: the amount (a string) and the unit he said become one length (ms, with the amount and unit)
  assert.deepEqual(reading('timer', { action: 'set', amount: '30', unit: 'seconds', label: '' }), { kind: 'timer', action: 'set', amount: 30, unit: 'seconds', label: null }); assert.deepEqual(cmd('timer', TIMER_30S), { kind: 'set_timer', ms: 30_000, amount: 30, unit: 'seconds', label: null }, 'v6.8.8.8 s3 (C1): 30 seconds is 30 seconds (one length in ms, with the unit he said), never 30 minutes');
  assert.deepEqual(cmd('timer', { action: 'set', amount: '90', unit: 'seconds' }), { kind: 'set_timer', ms: 90_000, amount: 90, unit: 'seconds', label: null }); assert.deepEqual(cmd('timer', { action: 'set', amount: '1.5', unit: 'minutes' }), { kind: 'set_timer', ms: 90_000, amount: 1.5, unit: 'minutes', label: null }); assert.deepEqual(cmd('timer', { action: 'set', amount: '3', unit: 'hours', label: 'laundry' }), { kind: 'set_timer', ms: 10_800_000, amount: 3, unit: 'hours', label: 'laundry' });
  assert.deepEqual(cmd('timer', { action: 'set', amount: '10', unit: 'sometimes' }), { kind: 'set_timer', ms: 600_000, amount: 10, unit: 'minutes', label: null }, 'a unit that is none of the three: minutes'); assert.deepEqual(cmd('timer', { action: 'set', amount: '5' }), { kind: 'set_timer', ms: 300_000, amount: 5, unit: 'minutes', label: null });
  assert.deepEqual(cmd('timer', { action: 'cancel', amount: '5', unit: 'minutes', label: 'tea timer' }), { kind: 'cancel_timer', label: 'tea' }, 'a cancel takes no length, and the word "timer" is not the label'); assert.deepEqual(cmd('timer', { action: 'time_left', amount: '9' }), { kind: 'time_left' });
  assert.equal((reading('timer', { action: 'cancel', amount: '5' }) as { amount: number | null }).amount, null, 'an amount is read only for a set'); assert.equal(reading('timer', { action: 'stop' }), null);
  for (const [said, want] of [['30', 30], ['1.5', 1.5], ['.5', 0.5], [' 12 minutes', 12], [7, 7]] as const) assert.equal(amountOf(said), want, String(said)); for (const said of ['', 'soon', '-3', '0', null, undefined, 'minutes 3', NaN]) assert.equal(amountOf(said), null, String(said));
  // media: a plain press is a command; a play he named is read (what, what it is) and is the `play` command (v6.8.8.8 s3 C2)
  assert.deepEqual(cmd('media', { app: 'music', action: 'pause' }), { kind: 'media', app: 'music', action: 'pause' }); assert.deepEqual(cmd('media', { app: 'spotify', action: 'play' }), { kind: 'media', app: 'spotify', action: 'play' });
  const named = reading('play', { app: 'music', what: 'Juniper Vale', what_is: 'artist' }); assert.deepEqual(named, { kind: 'play', app: 'music', what: 'Juniper Vale', whatIs: 'artist' }); assert.deepEqual(commandOutcome(named!, 'Play something by Juniper Vale.').command, { kind: 'play', app: 'music', what: 'Juniper Vale', whatIs: 'artist' }, 'v6.8.8.8 s3 (C2): a named play is the play command'); assert.equal((reading('play', { app: 'tv', what: 'A Made-Up Show', what_is: 'unsure' }) as { app: string }).app, 'music', 'TV is not offered for a named play: an app that is not one of the two reads as Music');
  assert.deepEqual(reading('play', { app: 'music', what: 'Harbor Lights', what_is: 'none' }), { kind: 'play', app: 'music', what: 'Harbor Lights', whatIs: 'unsure' }, 'a name with no kind is unsure'); assert.equal((reading('play', { app: 'music', what: 'x', what_is: 'podcast' }) as { whatIs: string }).whatIs, 'unsure'); assert.equal(reading('play', { app: 'music', what_is: 'song' }), null, 'a named play with no name is no reading');
  assert.deepEqual(reading('play', { what: 'Harbor Lights', what_is: 'song' }), { kind: 'play', app: 'music', what: 'Harbor Lights', whatIs: 'song' }, 'A4: the app left out is Music');
  assert.deepEqual(reading('media', { app: 'music', action: 'pause', what: 'Harbor Lights', what_is: 'song' }), { kind: 'media', app: 'music', action: 'pause' }, 'a control carries no name, whatever came back'); assert.deepEqual(reading('media', { action: 'next' }), { kind: 'media', app: 'music', action: 'next' }, 'no app: Music');
  // browser: his default or an installed one; a browser not on his Mac reads as his default
  const page = (v: Values, choices = CHOICES) => reading('open', { which: 'page', ...v }, choices), search = (v: Values, choices = CHOICES) => reading('open', { which: 'search', ...v }, choices);
  assert.deepEqual(page({ browser: 'Firefox', target: ' apple.com ', engine: '' }), { kind: 'browser', browser: 'Firefox', action: 'open', target: 'apple.com', engine: null });
  assert.equal((search({ browser: 'Netscape', target: 'desk lamps', engine: '' }) as { browser: string | null }).browser, null, 'a browser not in the choices reads default'); assert.equal((search({ browser: 'default', target: 'desk lamps' }) as { browser: string | null }).browser, null); assert.equal((search({ browser: 'Safari', target: 'desk lamps' }, { shortcuts: [], browsers: [] }) as { browser: string | null }).browser, null, 'no browsers known: default');
  assert.equal((search({ browser: 'default', target: 'desk lamps', engine: 'DuckDuckGo' }) as { engine: string | null }).engine, 'DuckDuckGo', 'the engine he named'); assert.equal(page({ browser: 'default', target: '' }), null, 'no address or words: no reading'); assert.equal(reading('open', { which: 'visit', target: 'x.com' }), null);
  assert.deepEqual(commandOutcome(page({ browser: 'default', target: 'apple.com' })!, 'x').command, { kind: 'browser', browser: null, action: 'open', target: 'apple.com', engine: null }, 'v6.8.8.8 s3 (C3): a page or a search is the browser command');
  // shortcut: one of his approved, exact
  assert.deepEqual(cmd('shortcut', { shortcut: 'Morning Mode' }), { kind: 'shortcut', name: 'Morning Mode' }); assert.equal(cmd('shortcut', { shortcut: 'Evening Mode' }), null, 'a shortcut not in his list is none'); assert.equal(cmd('shortcut', { shortcut: 'Morning Mode' }, { shortcuts: [], browsers: [] }), null);
  // an app, an event, a reminder
  assert.deepEqual(cmd('open', { which: 'app', target: ' Maps.app ' }), { kind: 'open_app', name: 'Maps' }); assert.deepEqual(reading('add', { what: 'event' }), { kind: 'calendar_event' }); assert.deepEqual(reading('add', { what: 'reminder' }), { kind: 'reminder' });
  const TODAY = new Date(2030, 0, 9, 9, 0), EVENT = 'Add Dentist on Friday at 3 PM', REMIND = 'Remind me to call the venue tomorrow at 3 PM'; // s10 (A2): the draft is read against a fixed today
  assert.deepEqual(commandOutcome({ kind: 'calendar_event' }, EVENT, TODAY).command, { kind: 'add_event', said: EVENT }, 'v6.8.8.8 s3 (C5): an event is a command with his words; the exact draft reads the day and time'); assert.deepEqual(commandOutcome({ kind: 'reminder' }, REMIND, TODAY).command, { kind: 'add_reminder', said: REMIND }); assert.equal(commandOutcome({ kind: 'reminder' }, '  ', TODAY).command, null, 'no words, no draft');
});

/* ── R4: his switch, readCommandsFirst, and the hybrid brain under deep brain first ── */
proves({ ...C, id: 'v6888.s3.r4.the_read_is_simple_with_his_switch_on_and_off_with_it_off', sourceRef: 'router/commandRead.ts LIVE_COMMAND_READ, commandReadNow; router/commandRead.ts commandKindsNow, resetCommandKindsForTests (his pills, s8 R5)' }, () => {
  try {
    resetCommandKindsForTests(ALONE_COMMAND_KINDS); assert.equal(LIVE_COMMAND_READ, 'simple'); assert.equal(commandReadNow(), 'simple', 'with his kinds lit: read with simple');
    resetCommandKindsForTests(LIVE_COMMAND_KINDS); assert.equal(commandReadNow(), null, 'v6.9.1 s1: by default no kind is on this Mac, so nothing is read');
    resetCommandKindsForTests([]); assert.equal(commandReadNow(), null, 'switch off: not read');
    resetCommandKindsForTests(ALONE_COMMAND_KINDS); assert.equal(commandReadNow(), 'simple');
  } finally { resetCommandKindsForTests(ALONE_COMMAND_KINDS); }
});

proves({ ...C, id: 'v6888.s3.r4.a_replay_holding_its_arrangement_does_not_change_whether_the_read_is_on', sourceRef: 'router/commandRead.ts commandReadNow; router/intents.ts arrangementHeld, setArrangementForRun' }, () => {
  try {
    resetCommandKindsForTests(ALONE_COMMAND_KINDS); assert.equal(commandReadNow(), 'simple');
    setArrangementForRun({ arrangement: 'deep-first', deepTools: true, toolList: 'short' }); assert.equal(commandReadNow(), 'simple', 'the read is his switch alone; a replay holds the deep brain\'s arrangement, not this');
    resetCommandKindsForTests([]); assert.equal(commandReadNow(), null, 'and his switch still turns it off while a replay runs');
    setArrangementForRun(null); assert.equal(commandReadNow(), null);
  } finally { setArrangementForRun(null); resetCommandKindsForTests(ALONE_COMMAND_KINDS); }
});

await provesAsync({ ...C, id: 'v6888.s3.r4.readCommandsFirst_is_null_when_off_and_returns_the_reads_commands_when_on', sourceRef: 'router/router.ts readCommandsFirst (commandReadNow; {commands, ms, firstMs, way, first})' }, async () => {
  const dep = (by: Script, calls: Call[], log?: string[]) => ({ ask: (said: string) => { log?.push(`said:${said}`); const s = scripted(by); return (async (i, sc, sg) => { log?.push(sc.name); return s.ask(i, sc, sg); }) as CommandAsk; }, askTools: () => toolsOf(calls), shortcutNames: () => SHORTCUTS, browserNames: () => BROWSERS, ...GIVEN, now: clock() });
  const asked: string[] = [], timerAnswers: Script = { [FIRST]: { act: true } };
  try {
    resetCommandKindsForTests([]);
    assert.equal(await readCommandsFirst('A made-up request for a timer of 30 seconds.', undefined, dep(timerAnswers, [TIMER_CALL], asked)), null, 'off (his switch): null'); assert.deepEqual(asked, [], 'and nothing is asked');
    resetCommandKindsForTests(ALONE_COMMAND_KINDS);
    const on = await readCommandsFirst('A made-up request for a timer of 30 seconds.', undefined, dep(timerAnswers, [TIMER_CALL], asked));
    assert.deepEqual(on, { commands: [{ kind: 'set_timer', ms: 30_000, amount: 30, unit: 'seconds', label: null }], ms: 21, firstMs: 14, way: 'simple', first: 'timer', tried: null, named: ['timer'], heldBack: false, why: null, order: null, firstPrewarmed: null, earlyMiss: 'none-begun', then: 'none' });   // s9 (Y6, rule 19): a read with no early yes or no begun says so assert.deepEqual(asked, ['said:A made-up request for a timer of 30 seconds.', FIRST], 'his words, then the yes or no (the reader is a tools session)');
    const none = await readCommandsFirst('A made-up remark.', undefined, dep({ [FIRST]: { act: false } }, [])); assert.deepEqual(none, { commands: [], ms: 21, firstMs: 14, way: 'simple', first: 'none', tried: null, named: [], heldBack: false, why: 'act false', order: null, firstPrewarmed: null, earlyMiss: 'none-begun', then: 'none' }, 'a turn that is not a command: no command, and why');
    const named = await readCommandsFirst('A made-up named play of Paper Lanterns.', undefined, dep({ [FIRST]: { act: true } }, [PLAY_CALL])); assert.deepEqual(named?.commands, [{ kind: 'play', app: 'music', what: 'Paper Lanterns', whatIs: 'album' }], 'v6.8.8.8 s3 (C2), s6 (D7): a named play is the play command, from the play tool'); assert.equal(named?.first, 'play');
  } finally { resetCommandKindsForTests(ALONE_COMMAND_KINDS); }
  const viaDep = await readCommandsFirst('A made-up request to open Maps.', undefined, { ...dep({ [FIRST]: { act: true } }, [{ name: 'open', arguments: { which: 'app', target: 'Maps', browser: 'default' } }]), commandRead: () => 'simple' }); assert.equal(viaDep?.way, 'simple'); assert.deepEqual(viaDep?.commands, [{ kind: 'open_app', name: 'Maps' }]);
});

await provesAsync({ ...C, id: 'v6888.s3.r4.appleCommandAsk_sends_the_apps_own_text_and_schema_to_the_on_device_decide', sourceRef: 'router/router.ts appleCommandAsk (nativeInvoke senses appleModel decide; decisionPrompt)' }, async () => {
  const seen: Array<{ module: string; op: string; args: Record<string, any>; deadlineMs?: number }> = [];
  setNativeTransportForTests((async (url: string, init?: RequestInit) => {
    const path = String(url).replace(/^\/launcher/, ''), body = init?.body ? JSON.parse(String(init.body)) : {};
    if (path !== '/tai/native/invoke') return new Response('{}', { status: 404 });
    seen.push({ module: body.module, op: body.op, args: body.args, deadlineMs: body.deadlineMs });
    return new Response(`${JSON.stringify({ t: 'result', result: { values: { act: true }, ms: 4 }, receipt: { callId: 'c-1', ms: 1 } })}\n`);
  }) as typeof fetch);
  try {
    const said = 'A made-up request to open Maps.', ask = appleCommandAsk(said), q = actQuestionLean(SHORTCUTS);
    const r = await ask(q.instructions, q.schema as never); assert.deepEqual(r, { values: { act: true }, ms: 4 });
    assert.equal(seen.length, 1); assert.equal(seen[0]!.module, 'appleModel'); assert.equal(seen[0]!.op, 'decide'); assert.equal(seen[0]!.args.prompt, decisionPrompt(said, null), 'the prompt is his words, as the decision reads them'); assert.equal(seen[0]!.args.instructions, q.instructions, 'the instruction is the app\'s own'); assert.equal(seen[0]!.args.temperature, 0); assert.equal(seen[0]!.args.schema.name, FIRST); assert.equal(decideSchemaProblem(seen[0]!.args.schema), null); assert.equal(seen[0]!.deadlineMs, 8000);
    const whole = await readCommand(said, { candidate: 'simple', ask: appleCommandAsk(said), askTools: toolsOf([{ name: 'open', arguments: { which: 'app', target: 'Maps', browser: 'default' } }]), choices: CHOICES }); assert.deepEqual(whole.commands, [{ kind: 'open_app', name: 'Maps' }]); assert.deepEqual(seen.slice(1).map(x => x.args.schema.name), [FIRST]);
  } finally { setNativeTransportForTests(null); }
});

/** The hybrid brain under deep brain first with a stub deep seat (the private cloud, counted) and a stub Mac command runner. */
const BASE = { intent: 'quick-fact', fast_lane_ok: true, needs_fresh_information: false, reasoning_depth: 'light', needs_frontier: false };
function deepFirstRig(first?: (text: string, signal: AbortSignal | undefined) => Promise<Awaited<ReturnType<typeof readCommandsFirst>>>) {
  const order: string[] = [], batches: MacCommand[][] = [], privateCloud = { calls: 0 };
  const apple = { prepare: async () => {}, prewarm: async () => {}, close: async () => {}, offeredToolNames: () => [], summarize: async () => ({ summary: '', ms: 0 }), lastReplyRef: () => ({ id: 'r' }), discardReply: () => {}, respond: async (_t: string, c: TaiResponderContext) => { order.push('apple'); c.onText?.('Apple answers.'); return 'Apple answers.'; } };
  const deepSeat = { source: 'qwen-local', label: 'private cloud', streaming: true, model: { requested: 'q', resolved: 'q' }, prepare: async () => {}, respond: async (_t: string, c: TaiResponderContext) => { privateCloud.calls++; order.push('deep'); c.onText?.('Deep answers.'); return 'Deep answers.'; } };
  const brain = createHybridBrain({ qwen: deepSeat as never, apple: apple as never, route: createTypedRouter({ decide: (async () => ({ values: BASE, ms: 1 })) as unknown as Decide, facts: (async () => ({ values: { request: 'none' }, ms: 1 })) as Facts, rules: async () => ({ rules: [] }) as never, record: () => {} }), hub: null,
    localBrain: (() => ({ preference: 'automatic', windowBasis: 'runtime-reported' })) as never, qwenHeadStart: () => false, assists: false, decisionHoldMs: 0, lateDecisionCapMs: 0, deepFirstReady: async () => true,
    ...(first ? { commandFirst: (async (text: string, signal: AbortSignal | undefined) => { order.push('read-start'); try { return await first(text, signal); } finally { order.push('read-end'); } }) as never } : {}),
    macCommand: (async (cmds: readonly MacCommand[], c: TaiResponderContext) => { order.push(`mac:${cmds.map(x => x.kind).join('+')}:owner-intent`); batches.push([...cmds]); const line = `Ran ${cmds.map(x => x.kind).join(' then ')}.`; c.onText?.(line); return { said: line, tried: null }; }) as never } as never);
  let n = 0;
  return { order, batches, privateCloud, ready: () => (brain as unknown as { prepare(s: AbortSignal): Promise<void> }).prepare(new AbortController().signal),
    turn: async (text: string, extra: Record<string, unknown> = {}) => { n++; const routes: Array<Record<string, any>> = []; const out = await (brain as unknown as TaiResponder).respond(text, { turnIndex: n, history: [], currentTurnId: `t-${n}`, sessionId: 'gate-r', origin: 'typed', onRoute: (r: Record<string, any>) => { routes.push(r); }, onText: () => {}, ...extra } as unknown as TaiResponderContext); return { out, routes }; } };
}
/** The read's record as the turn ends with it: the last commandFirst the turn reported (s6 G6: the route is told once when the read ends and again when no deep brain was asked). */
const cfOf = (routes: Array<Record<string, any>>) => routes.filter(r => r.commandFirst).at(-1)!.commandFirst;
const through = (by: Script, calls: Call[] = []) => (text: string, signal: AbortSignal | undefined) => readCommandsFirst(text, signal, { commandRead: () => 'simple', ask: () => scripted(by).ask, askTools: () => toolsOf(calls), shortcutNames: () => SHORTCUTS, browserNames: () => BROWSERS, ...GIVEN, now: clock() });

await provesAsync({ ...C, id: 'v6888.s3.r4.under_deep_first_a_command_the_read_named_is_run_by_locai_and_no_private_cloud_call_is_made', sourceRef: 'brains/hybridBrain.ts deep-first branch (opts.commandFirst → macCommand); router/router.ts readCommandsFirst' }, async () => {
  try {
    setArrangementForRun({ arrangement: 'deep-first', deepTools: true });
    const h = deepFirstRig(through({ [FIRST]: { act: true } }, [TIMER_CALL])); await h.ready();
    const t = await h.turn('A made-up request for a timer of 30 seconds.');
    assert.equal(t.out, 'Ran set_timer.'); assert.deepEqual(h.batches, [[{ kind: 'set_timer', ms: 30_000, amount: 30, unit: 'seconds', label: null }]], 'the macCommand stub ran the command');
    assert.deepEqual(h.order, ['read-start', 'read-end', 'mac:set_timer:owner-intent'], 'the read, then the command; nothing else'); assert.equal(h.privateCloud.calls, 0, 'no private-cloud call on a turn the read ran'); assert.ok(!h.order.includes('deep') && !h.order.includes('apple'));
    const cf = cfOf(t.routes); assert.deepEqual(cf, { way: 'simple', ms: 21, firstMs: 14, first: 'timer', command: 'set_timer', named: ['timer'], deepAsked: false, earlyMiss: 'none-begun' }, 'the route carries the read, its time, the first question\'s time, what it named, and that no deep brain was asked');
    assert.ok(t.routes.some(r => r.turnArrangement === 'deep-first' && /no deep brain was asked/.test(r.reason)), 'and says no deep brain was asked');
    // a pair is run in his order, still no private-cloud call
    const p = deepFirstRig(through({ [FIRST]: { act: true } }, [PAUSE_CALL, TIMER_CALL])); await p.ready(); const pt = await p.turn('A made-up pair, with a timer of 30 seconds.');
    assert.deepEqual(p.batches, [[{ kind: 'media', app: 'music', action: 'pause' }, { kind: 'set_timer', ms: 30_000, amount: 30, unit: 'seconds', label: null }]]); assert.equal(p.privateCloud.calls, 0); assert.equal(cfOf(pt.routes).command, 'media'); assert.equal(cfOf(pt.routes).firstMs, 14);
  } finally { setArrangementForRun(null); }
});

await provesAsync({ ...C, id: 'v6888.s3.r4.under_deep_first_a_turn_the_read_named_none_on_goes_to_the_deep_seat_once_after_the_first_question', sourceRef: 'brains/hybridBrain.ts deep-first branch (command-first none → qwen.respond once)' }, async () => {
  try {
    setArrangementForRun({ arrangement: 'deep-first', deepTools: true });
    const s = scripted({ [FIRST]: { act: false } });
    const h = deepFirstRig((text, signal) => readCommandsFirst(text, signal, { commandRead: () => 'simple', ask: () => s.ask, askTools: () => toolsOf([]), shortcutNames: () => SHORTCUTS, browserNames: () => BROWSERS, ...GIVEN, now: clock() })); await h.ready();
    const t = await h.turn('Why is a made-up mix muddy in the low mids?');
    assert.equal(t.out, 'Deep answers.'); assert.deepEqual(h.order, ['read-start', 'read-end', 'deep'], 'the deep seat only after the read ended'); assert.equal(h.privateCloud.calls, 1, 'the deep seat is asked once'); assert.deepEqual(h.batches, [], 'no command ran'); assert.deepEqual(s.names(), [FIRST], 'a turn that is not a command paid one question');
    assert.deepEqual(cfOf(t.routes), { way: 'simple', ms: 21, firstMs: 14, first: 'none', command: 'none', named: [], why: 'act false', deepAsked: true, earlyMiss: 'none-begun' }, 'the read is recorded, naming none, with the first question\'s time');
    // v6.8.8.8 s3 (C2): a play he named is the play command: LocAI runs it and the deep seat is never called. A TV named has none: the deep seat answers once
    const n = deepFirstRig(through({ [FIRST]: { act: true } }, [PLAY_CALL])); await n.ready(); const nt = await n.turn('A made-up named play of Paper Lanterns.');
    assert.equal(nt.out, 'Ran play.'); assert.equal(n.privateCloud.calls, 0); assert.deepEqual(n.batches, [[{ kind: 'play', app: 'music', what: 'Paper Lanterns', whatIs: 'album' }]]); assert.deepEqual(cfOf(nt.routes), { way: 'simple', ms: 21, firstMs: 14, first: 'play', command: 'play', named: ['play'], deepAsked: false, earlyMiss: 'none-begun' }, 'it named a play, and LocAI ran the play');
    const tv = deepFirstRig(through({ [FIRST]: { act: true } }, [{ name: 'play', arguments: { app: 'music', what: '', what_is: 'unsure' } }])); await tv.ready(); const tvt = await tv.turn('A made-up named show.');
    assert.equal(tvt.out, 'Deep answers.'); assert.equal(tv.privateCloud.calls, 1); assert.deepEqual(tv.batches, []); assert.deepEqual(cfOf(tvt.routes), { way: 'simple', ms: 21, firstMs: 14, first: 'play', command: 'none', named: [], why: 'a call was not read', deepAsked: true, earlyMiss: 'none-begun' }, 'it named a play with no name to play, and ran none (v6.8.8.8 s6, D7: TV is not offered for a named play, so the case that was a TV named is a play with no name)');
    // a read that fails goes on to the deep seat with no mark
    const f = deepFirstRig(async () => null); await f.ready(); const ft = await f.turn('A made-up question.'); assert.equal(ft.out, 'Deep answers.'); assert.equal(f.privateCloud.calls, 1); assert.ok(!ft.routes.some(r => r.commandFirst));
  } finally { setArrangementForRun(null); }
});

await provesAsync({ ...C, id: 'v6888.s3.r4.with_his_switch_on_the_default_read_asks_apple_on_this_mac_and_with_it_off_the_deep_seat_gets_the_turn_at_once', sourceRef: 'brains/hybridBrain.ts default opts.commandFirst = readCommandsFirst; router/router.ts appleCommandAsk; router/commandRead.ts commandReadNow' }, async () => {
  const asked: Array<{ name: string; prompt: string }> = [], heard: { name: string; args: Values } = { name: 'timer', args: TIMER_30S };
  setNativeTransportForTests((async (url: string, init?: RequestInit) => {
    const path = String(url).replace(/^\/launcher/, ''), body = init?.body ? JSON.parse(String(init.body)) : {};
    if (path !== '/tai/native/invoke') return new Response('{}', { status: 404 });
    const frame = (x: unknown) => `${JSON.stringify(x)}\n`;
    if (body.module === 'appleModel' && body.op === 'respond') return new Response(frame({ t: 'stream', seq: 1, chunk: { type: 'toolCall', name: heard.name, callId: 'k-1', arguments: heard.args } }) + frame({ t: 'result', result: { text: 'done' }, receipt: { callId: 'c-1', ms: 1 } }));
    if (body.op !== 'decide') return new Response(frame({ t: 'result', result: {}, receipt: { callId: 'c-1', ms: 1 } }));
    asked.push({ name: body.args.schema.name, prompt: body.args.prompt }); const text = String(body.args.prompt);
    const values = body.args.schema.name === FIRST ? { act: /timer|music/.test(text) } : {};
    return new Response(frame({ t: 'result', result: { values, ms: 4 }, receipt: { callId: 'c-1', ms: 1 } }));
  }) as typeof fetch);
  try {
    setArrangementForRun({ arrangement: 'deep-first', deepTools: true });
    resetCommandKindsForTests([]); const off = deepFirstRig(); await off.ready(); const o = await off.turn('A made-up request for a timer of 30 seconds.');
    assert.equal(o.out, 'Deep answers.'); assert.deepEqual(off.order, ['deep'], 'switch off: no read; the deep seat gets the turn at once'); assert.deepEqual(asked, [], 'nothing asked on this Mac'); assert.ok(!o.routes.some(r => r.commandFirst));
    resetCommandKindsForTests(ALONE_COMMAND_KINDS);
    // a timer is a live kind: LocAI runs it, the deep seat is never asked
    const on = deepFirstRig(); await on.ready(); const t = await on.turn('A made-up request for a timer of 30 seconds.');
    assert.notEqual(t.out, 'Deep answers.'); assert.equal(on.batches.length, 1, 'the timer ran'); assert.equal(on.privateCloud.calls, 0, 'switch on, a live kind: no deep seat call'); assert.deepEqual(asked.map(x => x.name), [FIRST], 'the yes or no to Apple on this Mac (the reader is a tools session)');
    const cf = cfOf(t.routes); assert.equal(cf.way, 'simple'); assert.equal(cf.first, 'timer'); assert.equal(cf.command, 'set_timer'); assert.deepEqual(cf.named, ['timer']); assert.equal(cf.deepAsked, false); assert.ok(Number.isFinite(cf.ms) && Number.isFinite(cf.firstMs) && cf.firstMs >= 0 && cf.ms >= cf.firstMs, 'the times are numbers');
    // a media command is not a live kind: held back, the turn goes on to the deep seat
    asked.length = 0; heard.name = 'media'; heard.args = { app: 'music', action: 'pause' };
    // v6.8.8.9 s6 R8: media is a live kind now: the pause runs on this Mac and the deep seat is never asked (the held-back path is covered by the shortcut cases of v6888-s7b-gate-l)
    const m = deepFirstRig(); await m.ready(); const mt = await m.turn('A made-up request to pause the music.');
    assert.notEqual(mt.out, 'Deep answers.'); assert.deepEqual(m.batches, [[{ kind: 'media', app: 'music', action: 'pause' }]], 'the pause ran'); assert.equal(m.privateCloud.calls, 0, 'no deep seat call'); const mcf = cfOf(mt.routes); assert.notEqual(mcf.heldBack, true); assert.equal(mcf.command, 'media'); assert.equal(mcf.deepAsked, false);
    asked.length = 0; const other = deepFirstRig(); await other.ready(); const ot = await other.turn('A made-up question about gardens.');
    assert.equal(ot.out, 'Deep answers.'); assert.equal(other.privateCloud.calls, 1); assert.deepEqual(asked.map(x => x.name), [FIRST], 'a turn that is not a command asks one question (the yes or no)');
  } finally { setArrangementForRun(null); resetCommandKindsForTests(ALONE_COMMAND_KINDS); setNativeTransportForTests(null); }
});

finishEvidenceSuite('v6.8.8.8 s3 Gate R (rewritten s7): how the command read is read, and how the turn goes (R2, R4)');
