// v6.8.8.8 session 7, Gate O (O1): two commands in his order. Real router/commandRead.ts (inModelOrder, askToolsBy, readCommand's order
// step, wordPlace, orderLine), router/router.ts (readCommandsFirst, createTypedRouter), the real createHybridBrain with stand-in seats and
// Mac runner, and the fixture broker over its real socket (behave apple-tool-calls-reversed delivers a two-call batch second first;
// apple-no-tool-order sends toolCallOrder null). Made-up sentences, apps and timers; a made-up clock; no model, no network. $0.
// Proves: inModelOrder puts the calls in the order of LocAI Senses' record (name and canonical arguments, whatever the key order or
// whether the arguments came as JSON text) and is null on any mismatch, a length difference or a record that is not a list; askToolsBy
// against the broker returns the calls in the model's order with order 'model' even when they arrive reversed, and with no record
// order null with the calls as they arrived; with no order, readCommand orders two commands by where each one's own words first come
// in his sentence ('words'), and when it cannot tell it does NEITHER (no command, tried = orderLine, trace.order 'unknown', why
// 'order: could not tell his order'); a turn so read goes on to the deep brain with that tried line and runs no Mac command, on the
// deep-first path and on the typed router's paths; the commandFirst record carries why and order.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { createNativeSupervisor } from '../../scripts/tai-native/supervisor.mjs';
import { inModelOrder, askToolsBy, commandTools, orderLine, readCommand, wordPlace, READ_KINDS, type CommandAsk, type CommandAskTools, type CommandToolCall } from '../../src/utils/tai/router/commandRead';
import { createTypedRouter, readCommandsFirst, type Decide, type Facts } from '../../src/utils/tai/router/router';
import { setArrangementForRun } from '../../src/utils/tai/router/intents';
import { createHybridBrain } from '../../src/utils/tai/brains/hybridBrain';
import type { MacCommand } from '../../src/utils/tai/mac/macCommand';
import type { TaiResponder, TaiResponderContext } from '../../src/utils/tai/responder';
import { proves, provesAsync, finishEvidenceSuite } from '../support/evidence';

const C = { claim: undefined as never, evidence: 'production-behavior' as const };
type Values = Record<string, unknown>;
type Call = { name: string; arguments: Values };
const clock = () => { let t = 1000; return () => (t += 7); };
const CANCEL: Call = { name: 'timer', arguments: { action: 'cancel', unit: 'minutes' } }, PAUSE: Call = { name: 'media', arguments: { action: 'pause', app: 'music' } };
const appOf = (target: string): Call => ({ name: 'open', arguments: { which: 'app', target, browser: 'default' } });
const callOf = (c: Call, i = 0): CommandToolCall => ({ name: c.name, arguments: c.arguments, raw: c.arguments, atMs: i, afterAnswer: false });

proves({ ...C, id: 'v6888.s7.o1.inModelOrder_matches_by_name_and_canonical_arguments_and_is_null_on_any_mismatch', sourceRef: 'router/commandRead.ts inModelOrder, canon' }, () => {
  const a = callOf(CANCEL), b = callOf(PAUSE), names = (r: CommandToolCall[] | null) => r?.map(c => c.name) ?? null;
  assert.deepEqual(names(inModelOrder([b, a], [{ name: 'timer', arguments: CANCEL.arguments }, { name: 'media', arguments: PAUSE.arguments }])), ['timer', 'media'], 'arrived second first, the record says timer then media');
  assert.deepEqual(names(inModelOrder([a, b], [{ name: 'media', arguments: PAUSE.arguments }, { name: 'timer', arguments: CANCEL.arguments }])), ['media', 'timer'], 'the record rules, whatever arrived');
  assert.deepEqual(names(inModelOrder([a, b], [{ name: 'timer', arguments: CANCEL.arguments }, { name: 'media', arguments: PAUSE.arguments }])), ['timer', 'media'], 'already in order');
  assert.deepEqual(names(inModelOrder([b, a], [{ name: 'timer', arguments: { unit: 'minutes', action: 'cancel' } }, { name: 'media', arguments: { app: 'music', action: 'pause' } }])), ['timer', 'media'], 'the key order of the arguments does not matter');
  assert.deepEqual(names(inModelOrder([b, a], [{ name: 'timer', arguments: JSON.stringify(CANCEL.arguments) }, { name: 'media', arguments: JSON.stringify(PAUSE.arguments) }])), ['timer', 'media'], 'arguments as JSON text');
  const same = [callOf(appOf('Notes')), callOf(appOf('Maps'))]; assert.deepEqual(inModelOrder([same[1]!, same[0]!], [{ name: 'open', arguments: appOf('Notes').arguments }, { name: 'open', arguments: appOf('Maps').arguments }])?.map(c => c.arguments.target), ['Notes', 'Maps'], 'two calls of one tool are told apart by their arguments');
  const dup = [callOf(appOf('Notes')), callOf(appOf('Notes'))]; assert.equal(inModelOrder(dup, [{ name: 'open', arguments: appOf('Notes').arguments }, { name: 'open', arguments: appOf('Notes').arguments }])?.length, 2, 'the same call twice is matched once each');
  // null on every mismatch
  assert.equal(inModelOrder([a, b], [{ name: 'timer', arguments: CANCEL.arguments }]), null, 'a record with fewer calls'); assert.equal(inModelOrder([a], [{ name: 'timer', arguments: CANCEL.arguments }, { name: 'media', arguments: PAUSE.arguments }]), null, 'a record with more');
  assert.equal(inModelOrder([a, b], [{ name: 'timer', arguments: CANCEL.arguments }, { name: 'media', arguments: { action: 'play', app: 'music' } }]), null, 'a call whose arguments differ');
  assert.equal(inModelOrder([a, b], [{ name: 'timer', arguments: CANCEL.arguments }, { name: 'play', arguments: PAUSE.arguments }]), null, 'a call whose name differs'); assert.equal(inModelOrder([a, a], [{ name: 'timer', arguments: CANCEL.arguments }, { name: 'media', arguments: PAUSE.arguments }]), null, 'one record entry matches no call');
  assert.equal(inModelOrder([a, b], [{ name: 'timer', arguments: '{not json' }, { name: 'media', arguments: PAUSE.arguments }]), null, 'arguments text that is not JSON');
  for (const bad of [null, undefined, 'x', 7, {}, []]) assert.equal(inModelOrder([a, b], bad), null, `a record of ${JSON.stringify(bad)}`); assert.equal(inModelOrder([], []), null, 'no calls');
  assert.deepEqual(inModelOrder([a, b], [null, 4] as never), null, 'entries that are not calls');
});

/* ── askToolsBy against the broker over its real socket ── */
const marker = (s: string, ...calls: Call[]) => `${s} ${calls.map(c => `TOOLCALL:${c.name}${JSON.stringify(c.arguments)}`).join(' ')}`;
async function viaBroker(behave: string[], calls: Call[], sentence = 'A made-up sentence.') {
  const sup = createNativeSupervisor({ selfRoot: process.cwd(), mode: 'fixture', ...(behave.length ? { fixtureArgs: ['--behave', behave.join(',')] } : {}), backoff: { initialMs: 50, maxMs: 200, resetAfterMs: 60000, maxRestarts: 3, windowMs: 60000 }, helloTimeoutMs: 4000, log: () => {} });
  await sup.ensure('senses');
  const arrival: string[] = [], invoke = (op: 'open' | 'respond' | 'toolResult' | 'close', args: Record<string, unknown>, o: { deadlineMs: number; onChunk?: (c: unknown) => void }) => sup.invoke('senses', 'appleModel', op, args, { deadlineMs: o.deadlineMs, ...(op === 'respond' ? { onChunk: (c: unknown) => { if ((c as { type?: string })?.type === 'toolCall') arrival.push((c as { name: string }).name); o.onChunk?.(c); } } : {}) }).then((r: { result?: Record<string, unknown> }) => r.result ?? {});
  const prompt = marker(sentence, ...calls), tools = commandTools({ shortcuts: [], browsers: ['Safari'] });
  try { const asked = await askToolsBy(prompt, invoke as never)('Read it.', tools); return { asked, arrival, prompt, invoke, tools }; } finally { await sup.shutdown(); }
}
await provesAsync({ ...C, id: 'v6888.s7.o1.askToolsBy_over_the_broker_returns_the_calls_in_the_models_order_and_says_so_or_says_none', sourceRef: 'router/commandRead.ts askToolsBy (toolCallOrder → inModelOrder → order); fixture-broker.mjs appleModel respond (apple-tool-calls-reversed, apple-no-tool-order)' }, async () => {
  const plain = await viaBroker([], [CANCEL, PAUSE]); assert.deepEqual(plain.arrival, ['timer', 'media']); assert.deepEqual(plain.asked.calls.map(c => c.name), ['timer', 'media']); assert.equal(plain.asked.order, 'model', 'the broker\'s record: order model');
  const rev = await viaBroker(['apple-tool-calls-reversed'], [CANCEL, PAUSE]);
  assert.deepEqual(rev.arrival, ['media', 'timer'], 'the second call arrived first'); assert.deepEqual(rev.asked.calls.map(c => c.name), ['timer', 'media'], 'put back in the model\'s order'); assert.equal(rev.asked.order, 'model');
  assert.deepEqual(rev.asked.calls.map(c => c.arguments), [CANCEL.arguments, PAUSE.arguments], 'with their own arguments');
  const none = await viaBroker(['apple-tool-calls-reversed', 'apple-no-tool-order'], [CANCEL, PAUSE]);
  assert.deepEqual(none.asked.calls.map(c => c.name), ['media', 'timer'], 'no record: as they arrived'); assert.equal(none.asked.order, null, 'and it says it could not tell');
  const one = await viaBroker(['apple-tool-calls-reversed'], [CANCEL]); assert.deepEqual(one.asked.calls.map(c => c.name), ['timer']); assert.equal(one.asked.order, null, 'one call has no order to tell');
  const noCall = await viaBroker([], []); assert.deepEqual(noCall.asked.calls, []); assert.equal(noCall.asked.order, null);
});

/* ── readCommand's order step ── */
const yes: CommandAsk = async () => ({ values: { act: true }, ms: 1 });
const readBy = (said: string, calls: Call[], order: 'model' | null, choices = { shortcuts: [] as string[], browsers: ['Safari'] }) => readCommand(said, { candidate: 'simple', ask: yes, askTools: (async () => ({ calls, ms: 3, order })) as CommandAskTools, choices, now: clock() });
const UNKNOWN_WHY = 'order: could not tell his order';

await provesAsync({ ...C, id: 'v6888.s7.o1.with_no_record_two_commands_are_ordered_by_where_their_words_come_and_when_that_cannot_be_told_neither_is_done', sourceRef: 'router/commandRead.ts settle (order model | words | unknown), wordPlace, orderLine' }, async () => {
  // the model's record rules: both, as called
  const model = await readBy('Cancel it and pause the music.', [CANCEL, PAUSE], 'model'); assert.deepEqual(model.commands.map(c => c.kind), ['cancel_timer', 'media']); assert.equal(model.trace.order, 'model'); assert.equal(model.tried, null);
  // no record, both with words in his sentence: by his words, whatever order they arrived
  const words = await readBy('Open Notes, then open Maps.', [appOf('Maps'), appOf('Notes')], null); assert.deepEqual(words.commands, [{ kind: 'open_app', name: 'Notes' }, { kind: 'open_app', name: 'Maps' }], 'put in the order he said them'); assert.equal(words.trace.order, 'words'); assert.equal(words.tried, null); assert.deepEqual(words.readings.map(r => (r as { name: string }).name), ['Notes', 'Maps'], 'the readings too');
  const inOrder = await readBy('Open Notes, then open Maps.', [appOf('Notes'), appOf('Maps')], null); assert.deepEqual(inOrder.commands.map(c => (c as { name: string }).name), ['Notes', 'Maps']); assert.equal(inOrder.trace.order, 'words');
  assert.equal(wordPlace(appOf('Notes') && { kind: 'open_app', name: 'Notes' }, 'Open Notes, then open Maps.'), 1); assert.equal(wordPlace({ kind: 'open_app', name: 'Maps' }, 'Open Notes, then open Maps.'), 4); assert.equal(wordPlace({ kind: 'media', app: 'music', action: 'pause' }, 'Pause it.'), null, 'a command with none of his words'); assert.equal(wordPlace({ kind: 'media', app: 'spotify', action: 'pause' }, 'Pause spotify.'), 1);
  // no record and a command with no words of its own: neither is done, and the line says so
  for (const [calls, said] of [[[CANCEL, PAUSE], 'Cancel it and pause the music.'], [[appOf('Notes'), PAUSE], 'Open Notes and pause.']] as Array<[Call[], string]>) {
    const r = await readBy(said, calls, null);
    assert.deepEqual(r.commands, [], 'neither is done'); assert.equal(r.trace.order, 'unknown'); assert.equal(r.trace.why, UNKNOWN_WHY); assert.deepEqual(r.readings.length, 2, 'what it read is kept'); assert.equal(r.then, calls[1]!.name, 'what it named is kept');
  }
  // s10Z (F5f): the same call twice is one call, so it is one command and has no order to tell
  const dup = await readBy('Open Notes and Notes.', [appOf('Notes'), appOf('Notes')], null); assert.equal(dup.commands.length, 1); assert.equal(dup.trace.order, undefined, 'one command, no order');
  const r = await readBy('Cancel it and pause the music.', [CANCEL, PAUSE], null); assert.equal(r.tried, orderLine('timer', 'media')); assert.match(String(r.tried), /could not tell his order, so it did neither\. Nothing was done for either\./); assert.match(String(r.tried), /Do both in his order with your tools if he asked for them; otherwise answer him\./);
  // one command: no order to tell
  const single = await readBy('Open Notes.', [appOf('Notes')], null); assert.equal(single.commands.length, 1); assert.equal(single.trace.order, undefined, 'absent for one command');
  // a check that fails comes first, and its line is the one told
  const nope = await readBy('Open Notes and pause.', [appOf('Zorblax'), PAUSE], null); assert.deepEqual(nope.commands, []); assert.match(String(nope.trace.why), /^check: "zorblax" is not a word he said$/);
});

await provesAsync({ ...C, id: 'v6888.s7.o1.through_the_broker_a_reversed_pair_with_no_record_is_put_in_his_order_by_his_words', sourceRef: 'router/commandRead.ts askToolsBy → readCommand (words); fixture-broker.mjs (apple-tool-calls-reversed, apple-no-tool-order)' }, async () => {
  const run = async (behave: string[], sentence: string, calls: Call[]) => {
    const sup = createNativeSupervisor({ selfRoot: process.cwd(), mode: 'fixture', ...(behave.length ? { fixtureArgs: ['--behave', behave.join(',')] } : {}), backoff: { initialMs: 50, maxMs: 200, resetAfterMs: 60000, maxRestarts: 3, windowMs: 60000 }, helloTimeoutMs: 4000, log: () => {} });
    await sup.ensure('senses');
    const invoke = (op: string, args: Record<string, unknown>, o: { deadlineMs: number; onChunk?: (c: unknown) => void }) => sup.invoke('senses', 'appleModel', op, args, { deadlineMs: o.deadlineMs, ...(op === 'respond' ? { onChunk: o.onChunk } : {}) }).then((r: { result?: Record<string, unknown> }) => r.result ?? {});
    try { return await readCommand(sentence, { candidate: 'simple', ask: yes, askTools: askToolsBy(marker(sentence, ...calls), invoke as never), choices: { shortcuts: [], browsers: ['Safari'] }, now: clock() }); } finally { await sup.shutdown(); }
  };
  const sentence = 'Open Notes, then open Maps.', calls = [appOf('Notes'), appOf('Maps')];
  const withRecord = await run(['apple-tool-calls-reversed'], sentence, calls); assert.deepEqual(withRecord.commands.map(c => (c as { name: string }).name), ['Notes', 'Maps']); assert.equal(withRecord.trace.order, 'model'); assert.deepEqual(withRecord.trace.calls!.map(c => c.arguments.target), ['Notes', 'Maps'], 'the calls come back in his order');
  const noRecord = await run(['apple-tool-calls-reversed', 'apple-no-tool-order'], sentence, calls); assert.deepEqual(noRecord.trace.calls!.map(c => c.arguments.target), ['Maps', 'Notes'], 'they arrived reversed'); assert.deepEqual(noRecord.commands.map(c => (c as { name: string }).name), ['Notes', 'Maps'], 'his words put them right'); assert.equal(noRecord.trace.order, 'words');
  const blind = await run(['apple-tool-calls-reversed', 'apple-no-tool-order'], 'Cancel it and pause the music.', [CANCEL, PAUSE]); assert.deepEqual(blind.commands, [], 'no record and no words: neither'); assert.equal(blind.trace.order, 'unknown'); assert.equal(blind.tried, orderLine('media', 'timer'), 'named in the order they arrived');
});

/* ── the turn: the deep brain is asked with the line, and no Mac command runs ── */
const BASE = { intent: 'quick-fact', fast_lane_ok: true, needs_fresh_information: false, reasoning_depth: 'light', needs_frontier: false };
const NOTES_MAPS = 'Open Notes, then open Maps.', NO_WORDS = 'Cancel it and pause the music.';
function readDeps(calls: Call[], order: 'model' | null) { return { commandRead: () => 'simple' as const, ask: () => yes, askTools: () => (async () => ({ calls, ms: 3, order })) as CommandAskTools, kinds: () => READ_KINDS, shortcutNames: () => [] as string[], browserNames: () => ['Safari'], appFound: () => true, timersRunning: () => 1, now: clock() }; }
function rig(o: { calls: Call[]; order: 'model' | null; deepFirst: boolean; decide?: Values }) {
  const order: string[] = [], batches: MacCommand[][] = [], deepCtx: TaiResponderContext[] = [];
  const apple = { prepare: async () => {}, prewarm: async () => {}, close: async () => {}, offeredToolNames: () => [], summarize: async () => ({ summary: '', ms: 0 }), lastReplyRef: () => ({ id: 'r' }), discardReply: () => {}, respond: async (_t: string, c: TaiResponderContext) => { order.push('apple'); c.onText?.('Apple answers.'); return 'Apple answers.'; } };
  const deep = { source: 'qwen-local', label: 'deep', streaming: true, model: { requested: 'q', resolved: 'q' }, prepare: async () => {}, respond: async (_t: string, c: TaiResponderContext) => { order.push('deep'); deepCtx.push(c); c.onText?.('Deep answers.'); return 'Deep answers.'; } };
  const brain = createHybridBrain({ qwen: deep as never, apple: apple as never, hub: null, localBrain: (() => ({ preference: 'automatic', windowBasis: 'runtime-reported' })) as never, qwenHeadStart: () => false, assists: false, decisionHoldMs: 0, lateDecisionCapMs: 0,
    route: createTypedRouter({ decide: (async () => ({ values: o.decide ?? BASE, ms: 1 })) as unknown as Decide, facts: (async () => ({ values: { request: 'none' }, ms: 1 })) as Facts, rules: async () => ({ rules: [] }) as never, record: () => {}, ...(o.deepFirst ? {} : { command: readDeps(o.calls, o.order) }) }),
    ...(o.deepFirst ? { deepFirstReady: async () => true, commandFirst: ((text: string, signal: AbortSignal | undefined) => { order.push('read'); return readCommandsFirst(text, signal, readDeps(o.calls, o.order)); }) as never } : {}),
    macCommand: (async (cmds: readonly MacCommand[], c: TaiResponderContext) => { order.push(`mac:${cmds.map(x => x.kind).join('+')}`); batches.push([...cmds]); const line = `Ran ${cmds.map(x => x.kind).join(' then ')}.`; c.onText?.(line); return { said: line, tried: null }; }) as never } as never);
  let n = 0;
  return { order, batches, deepCtx, ready: () => (brain as unknown as { prepare(s: AbortSignal): Promise<void> }).prepare(new AbortController().signal),
    turn: async (text: string) => { n++; const routes: Array<Record<string, any>> = []; const out = await (brain as unknown as TaiResponder).respond(text, { turnIndex: n, history: [], currentTurnId: `t-${n}`, sessionId: 'gate-o', origin: 'typed', onRoute: (r: Record<string, any>) => { routes.push(r); }, onText: () => {} } as unknown as TaiResponderContext); return { out, routes, last: routes.filter(r => r.commandFirst).at(-1)?.commandFirst }; } };
}

await provesAsync({ ...C, id: 'v6888.s7.o1.readCommandsFirst_with_the_order_unknown_returns_no_commands_and_the_tried_line_and_the_deep_first_turn_asks_the_deep_brain_with_it', sourceRef: 'router/router.ts readCommandsFirst (why, order); brains/hybridBrain.ts deep-first branch (first.tried → context.tried; commandFirst record)' }, async () => {
  const read = await readCommandsFirst(NO_WORDS, undefined, readDeps([CANCEL, PAUSE], null)); assert.deepEqual(read?.commands, []); assert.equal(read?.tried, orderLine('timer', 'media')); assert.equal(read?.order, 'unknown'); assert.equal(read?.why, UNKNOWN_WHY); assert.equal(read?.heldBack, false, 'not a held-back kind: nothing was allowed to run, and nothing was held back');
  const model = await readCommandsFirst(NO_WORDS, undefined, readDeps([CANCEL, PAUSE], 'model')); assert.deepEqual([model?.commands.length, model?.order, model?.why, model?.tried], [2, 'model', null, null]);
  const words = await readCommandsFirst(NOTES_MAPS, undefined, readDeps([appOf('Maps'), appOf('Notes')], null)); assert.deepEqual([words?.commands.map(c => (c as { name: string }).name), words?.order], [['Notes', 'Maps'], 'words']);
  try {
    setArrangementForRun({ arrangement: 'deep-first', deepTools: true });
    // unknown: no Mac command runs; the deep brain is asked once, told what was tried; the record says why and the order
    const u = rig({ calls: [CANCEL, PAUSE], order: null, deepFirst: true }); await u.ready(); const ut = await u.turn(NO_WORDS);
    assert.equal(ut.out, 'Deep answers.'); assert.deepEqual(u.order, ['read', 'deep'], 'the read, then the deep seat once; no command'); assert.deepEqual(u.batches, [], 'no Mac command ran'); assert.equal(u.deepCtx.length, 1); assert.equal(u.deepCtx[0]!.tried, orderLine('timer', 'media'), 'told what was tried');
    assert.equal(ut.last.why, UNKNOWN_WHY); assert.equal(ut.last.order, 'unknown'); assert.equal(ut.last.deepAsked, true); assert.equal(ut.last.command, 'none'); assert.equal(ut.last.way, 'simple'); assert.ok(!('heldBack' in ut.last));
    // the model's record: both run, no deep brain, the record says how they were ordered and no why
    const m = rig({ calls: [CANCEL, PAUSE], order: 'model', deepFirst: true }); await m.ready(); const mt = await m.turn(NO_WORDS);
    assert.equal(mt.out, 'Ran cancel_timer then media.'); assert.deepEqual(m.order, ['read', 'mac:cancel_timer+media']); assert.equal(m.deepCtx.length, 0); assert.equal(mt.last.order, 'model'); assert.ok(!('why' in mt.last), 'nothing to explain'); assert.equal(mt.last.deepAsked, false); assert.equal(mt.last.command, 'cancel_timer');
    // his words: both run, in his order
    const w = rig({ calls: [appOf('Maps'), appOf('Notes')], order: null, deepFirst: true }); await w.ready(); const wt = await w.turn(NOTES_MAPS);
    assert.deepEqual(w.batches, [[{ kind: 'open_app', name: 'Notes' }, { kind: 'open_app', name: 'Maps' }]], 'in the order he said them'); assert.equal(wt.last.order, 'words'); assert.equal(w.deepCtx.length, 0);
    // a stay says why too
    const s = rig({ calls: [], order: null, deepFirst: true }); await s.ready(); s.order.length = 0; const st = await s.turn('A made-up remark.'); assert.equal(st.last.deepAsked, true);
  } finally { setArrangementForRun(null); }
});

await provesAsync({ ...C, id: 'v6888.s7.o1.on_the_typed_routers_paths_an_unknown_order_is_no_command_and_the_deep_brain_is_told', sourceRef: 'router/router.ts createTypedRouter (readKinds → command, commandTried); brains/hybridBrain.ts decision.commandTried → context.tried' }, async () => {
  const route = createTypedRouter({ decide: (async () => ({ values: BASE, ms: 1 })) as unknown as Decide, facts: (async () => ({ values: { request: 'none' }, ms: 1 })) as Facts, command: readDeps([CANCEL, PAUSE], null), rules: async () => ({ rules: [] }) as never, record: () => {} });
  const d = await route(NO_WORDS, { turnIndex: 1, currentTurnId: 'r1' } as never, { appleReady: true } as never); assert.equal(d.command, undefined, 'no command'); assert.equal(d.commandThen, undefined); assert.equal(d.commandTried, orderLine('timer', 'media'), 'the line rides the decision');
  const ok = createTypedRouter({ decide: (async () => ({ values: BASE, ms: 1 })) as unknown as Decide, facts: (async () => ({ values: { request: 'none' }, ms: 1 })) as Facts, command: readDeps([appOf('Maps'), appOf('Notes')], null), rules: async () => ({ rules: [] }) as never, record: () => {} });
  const od = await ok(NOTES_MAPS, { turnIndex: 1, currentTurnId: 'r2' } as never, { appleReady: true } as never); assert.deepEqual([od.command, od.commandThen], [{ kind: 'open_app', name: 'Notes' }, { kind: 'open_app', name: 'Maps' }], 'by his words, on this path too'); assert.equal(od.commandTried, undefined);
  // the hybrid, split path: the deep seat that answers is told, and nothing ran
  const deep = rig({ calls: [CANCEL, PAUSE], order: null, deepFirst: false, decide: { ...BASE, needs_fresh_information: true } }); await deep.ready(); const dt = await deep.turn(NO_WORDS);
  assert.equal(dt.out, 'Deep answers.'); assert.deepEqual(deep.batches, [], 'no Mac command ran'); assert.equal(deep.deepCtx[0]!.tried, orderLine('timer', 'media'), 'the deep seat is told');
  const run = rig({ calls: [appOf('Maps'), appOf('Notes')], order: null, deepFirst: false }); await run.ready(); const rt = await run.turn(NOTES_MAPS); assert.equal(rt.out, 'Ran open_app then open_app.'); assert.deepEqual(run.batches[0]!.map(c => (c as { name: string }).name), ['Notes', 'Maps']); assert.equal(run.deepCtx.length, 0);
});

finishEvidenceSuite('v6.8.8.8 session 7 Gate O — two commands in his order: the model\'s own record, else his words, else neither (and the deep brain is told); the record says why and how');
