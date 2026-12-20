// v6.8.8.7 session 5, Gates F6 and F7: up to two Mac commands in one message, in his order, and the command read first under
// deep brain first. The real mac/commands.ts (runMacCommands, withMacCommands), the real governed dispatcher and consent ledger
// with the Senses fixture twins (apps, media) behind a stand-in launcher transport, the real router/commandRead.ts and
// router.ts (readCommand, createTypedRouter, readCommandsFirst), the real createHybridBrain with fake Apple and fake deep seat,
// and the real runDeepTool with fake deps. Made-up app and shortcut names; nothing reads today's date; no Mac, no model, no
// network. $0.
// Proves: two commands run in order and say one marked line (one onText); a first that asks first holds the second and his yes
// runs it then the second (his no records the second as not run); a first that fails stops the second, recorded as not run;
// never more than three (s10 H1: it was two); readCommand reads a pair from the tools reader's two calls (in the model's order, s7) and the router and the hybrid brain carry it
// (opts.macCommand takes the list); the deep brain's two Mac calls run in order, a non-Mac call after them is recorded not run,
// and a first call that is not a Mac command runs alone; under deep brain first with the read on, a command turn runs the
// command and the deep brain is never asked, a turn that is not one reaches the deep brain only after the read ended (one
// after the other), the route says commandFirst, and with the read off nothing is read first.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { createSensesTwins } from '../../scripts/tai-native/fixture-senses.mjs';
import { runMacCommands, runMacCommand, withMacCommands, pendingMacCommand, resetMacCommandsForTests, APP_OPEN_CAPABILITY, MEDIA_CAPABILITY, type MacCommand } from '../../src/utils/tai/mac/commands';
import { setNativeTransportForTests } from '../../src/utils/tai/nativeClient';
import { dispatchSnapshot, setDispatchInputsForTests, resetDispatcherForTests } from '../../src/utils/tai/capabilities/dispatch';
import type { ResolverInputs } from '../../src/utils/tai/capabilities/resolve';
import { CLOUD_PREF_DEFAULTS } from '../../src/utils/tai/cloudPrefs';
import { loadShortcutPrefs, resetShortcutPrefsForTests, setCapabilityAsksFirst } from '../../src/utils/tai/shortcutPrefs';
import { resetOwnerShortcutsForTests } from '../../src/utils/tai/ownerShortcuts';
import { readCommand, READ_KINDS, type CommandAsk, type CommandAskTools } from '../../src/utils/tai/router/commandRead';
import { createTypedRouter, readCommandsFirst, type Decide, type Facts } from '../../src/utils/tai/router/router';
import { setArrangementForRun } from '../../src/utils/tai/router/intents';
import { createHybridBrain } from '../../src/utils/tai/brains/hybridBrain';
import { runDeepTool, MAC_COMMAND_TOOLS, type DeepToolCall, type DeepToolDeps } from '../../src/utils/tai/turn/deepTools';
import type { TaiResponder, TaiResponderContext } from '../../src/utils/tai/responder';
import { proves, provesAsync, finishEvidenceSuite } from '../support/evidence';
import { resetCommandKindsForTests } from '../../src/utils/tai/router/commandRead';

const C = { claim: undefined as never, evidence: 'production-behavior' as const };
const T0 = Date.UTC(2031, 0, 6, 9, 0, 0);   // a made-up fixed morning for the twins (never today)
const NAMES = ['Yurt Lights On', 'Morning Mode'];
const OPEN_MUSIC: MacCommand = { kind: 'open_app', name: 'Music' }, PAUSE_MUSIC: MacCommand = { kind: 'media', app: 'music', action: 'pause' }, PLAY_SPOTIFY: MacCommand = { kind: 'media', app: 'spotify', action: 'play' };

/* ── the dispatcher rig (as v6887-s4-hands.ts) ── */
let twins: Record<string, any>;
let nativeCalls: Array<{ module: string; op: string; args: Record<string, unknown> }> = [];
const rig = () => {
  twins = createSensesTwins({ behave: new Set<string>(), now: () => T0 }) as never; nativeCalls = [];
  setNativeTransportForTests((async (url: string, init?: RequestInit) => {
    const path = String(url).replace(/^\/launcher/, ''), body = init?.body ? JSON.parse(String(init.body)) : {};
    if (path !== '/tai/native/invoke') return new Response('{}', { status: 404 });
    nativeCalls.push({ module: body.module, op: body.op, args: body.args });
    const frame = await new Promise<Record<string, unknown>>(resolve => twins[body.module].invoke({ op: body.op, args: body.args ?? {},
      finish: (result: unknown) => resolve({ t: 'result', result, receipt: { callId: 'c-1', ms: 1 } }), fail: (code: string, message: string, cls: string) => resolve({ t: 'error', code: cls ?? code, message }) }));
    return new Response(`${JSON.stringify(frame)}\n`);
  }) as typeof fetch);
};
const mod = (id: string, extra: Record<string, unknown> = {}) => ({ id, version: '1', operations: [] as string[], readiness: 'ready', readinessReason: '', permission: 'not-required', ...extra });
const inputs = (): ResolverInputs => ({ asOf: T0, native: { apps: { senses: { state: 'ready', modules: [mod('apps', { operations: ['open', 'find'] }), mod('media', { operations: ['control'] }), mod('shortcuts', { operations: ['list', 'run'] })] } } } as never,
  consent: { capabilities: [] } as never, shortcuts: loadShortcutPrefs(), cloud: { ...CLOUD_PREF_DEFAULTS }, reserved: { 'TAI Save to Notes': true, 'TAI Read Note': true, 'TAI Cloud': true, 'TAI ChatGPT': true }, navigator: true });
/** `onHerOwn`: the capabilities whose pill is On her own; every other asks first (v6.8.8.8 s3 C4, rule 19: the default is now On her own, so these tests set Asks first for the others). */
const fresh = (onHerOwn: string[] = []) => { resetDispatcherForTests(); resetShortcutPrefsForTests(); resetMacCommandsForTests(); resetOwnerShortcutsForTests(); for (const id of [APP_OPEN_CAPABILITY, MEDIA_CAPABILITY]) setCapabilityAsksFirst(id, !onHerOwn.includes(id)); setDispatchInputsForTests(inputs); rig(); };
const ctx = (sessionId = 's-1') => { const routes: Array<Record<string, any>> = [], said: string[] = []; const c = { turnIndex: 1, currentTurnId: 't-1', sessionId, onRoute: (r: Record<string, any>) => { routes.push(r); }, onText: (t: string) => { said.push(t); } } as unknown as TaiResponderContext; return { c, routes, said }; };
const wrapped = () => { const inner: string[] = []; return { inner, w: withMacCommands({ respond: async (t: string) => { inner.push(t); return 'inner'; } } as unknown as TaiResponder) }; };

fresh([APP_OPEN_CAPABILITY, MEDIA_CAPABILITY]);
await provesAsync({ ...C, id: 'v6887.s5.f6.two_commands_run_in_order_and_say_one_marked_line', sourceRef: 'mac/commands.ts runMacCommands (steps, say), runMacCommand as a wrapper' }, async () => {
  const a = ctx(), line = await runMacCommands([OPEN_MUSIC, PLAY_SPOTIFY], a.c, 'owner-intent');
  assert.deepEqual(nativeCalls.map(c => [c.module, c.op]), [['apps', 'open'], ['media', 'control']], 'in his order, each through the dispatcher');
  assert.deepEqual(nativeCalls.map(c => c.args), [{ name: 'Music' }, { app: 'spotify', action: 'play' }]);
  assert.equal(line, 'Music is open. Playing in Spotify.'); assert.deepEqual(a.said, [line], 'one line said, once (one onText)');
  assert.equal(a.routes.length, 1, 'one marked route record'); assert.deepEqual((a.routes[0]!.macCommand as any).steps.map((s: any) => [s.cmd.kind, s.outcome]), [["open_app", "done"], ["media", "done"]], "each step is kept with its outcome"); assert.deepEqual(bare(a.routes[0]!.macCommand), { kind: 'open_app', outcome: 'done', by: 'command-read', then: { kind: 'media', outcome: 'done' } }); assert.equal(a.routes[0]!.answeredBy, 'none'); assert.deepEqual(a.routes[0]!.host, { kind: 'status', whole: true });
  assert.match(a.routes[0]!.reason, /^2 Mac commands \(open_app, then media\)/, 'the reason counts and names both (s10 H1: it said "Two Mac commands"; a chain can be three)');
  assert.equal(pendingMacCommand('s-1'), null, 'nothing waits');
  // by the deep brain's tool: the same line, marked as its tool
  const b = ctx(); await runMacCommands([PAUSE_MUSIC, OPEN_MUSIC], b.c, 'conductor'); assert.equal(b.routes[0]!.macCommand.by, 'deep-brain'); assert.deepEqual(nativeCalls.slice(2).map(c => c.module), ['media', 'apps']);
  // one command through the wrapper is as before: no then, no notRun
  const c = ctx(); assert.equal(await runMacCommand(OPEN_MUSIC, c.c), 'Music is open.'); assert.deepEqual(bare(c.routes[0]!.macCommand), { kind: 'open_app', outcome: 'done', by: 'command-read' }); assert.match(c.routes[0]!.reason, /^A Mac command \(open_app\)/);
  // s10 (H1): never more than three (it was two): a fourth is never run
  const before = nativeCalls.length, d = ctx(); await runMacCommands([OPEN_MUSIC, PAUSE_MUSIC, PLAY_SPOTIFY, { kind: 'open_app', name: 'Notes' }], d.c); assert.equal(nativeCalls.length - before, 3, 'a fourth is never run'); assert.equal(d.routes[0]!.macCommand.then.kind, 'media'); assert.match(d.routes[0]!.reason, /^3 Mac commands \(open_app, then media, then media\)/);
  const none = ctx(); assert.equal(await runMacCommands([], none.c).catch(() => 'threw'), 'threw', 'no command is not a run (the caller never gives none)');
});

fresh();
await provesAsync({ ...C, id: 'v6887.s5.f6.a_first_that_asks_first_holds_the_second_and_his_yes_runs_it_then_the_second', sourceRef: 'mac/commands.ts runMacCommands (pending with rest), withMacCommands (confirmsRun → [ask.cmd, ...ask.rest])' }, async () => {
  setCapabilityAsksFirst(MEDIA_CAPABILITY, false); resetDispatcherForTests(); setDispatchInputsForTests(inputs);   // the open asks first; the media is On her own
  const a = ctx(), line = await runMacCommands([OPEN_MUSIC, PAUSE_MUSIC], a.c);
  assert.equal(line, 'Open Music? Say yes, or no.', 'only the first is asked: one question'); assert.equal(nativeCalls.length, 0, 'nothing ran: not the second either');
  assert.deepEqual(pendingMacCommand('s-1'), OPEN_MUSIC); assert.deepEqual(bare(a.routes[0]!.macCommand), { kind: 'open_app', outcome: 'asked', by: 'command-read' }, 'the route says it asked; the second is not recorded as run');
  const { inner, w } = wrapped(), b = ctx(), out = await w.respond('Yes please', b.c);
  assert.equal(out, 'Music is open. Paused Music.', 'his yes ran the first, then the second'); assert.deepEqual(inner, [], 'his yes was LocAI\'s to read');
  assert.deepEqual(nativeCalls.map(c => [c.module, c.op]), [['apps', 'open'], ['media', 'control']]); assert.deepEqual(bare(b.routes[0]!.macCommand), { kind: 'open_app', outcome: 'done', by: 'command-read', then: { kind: 'media', outcome: 'done' } }); assert.deepEqual(b.said, [out]);
  assert.equal(pendingMacCommand('s-1'), null, 'spent'); assert.equal(await w.respond('yes', ctx().c), 'inner', 'a second yes runs nothing'); assert.equal(nativeCalls.length, 2);
  // the second asks too: each by its own pill again, so the second is asked after the first ran
  fresh(); const c = ctx(); await runMacCommands([OPEN_MUSIC, PAUSE_MUSIC], c.c); const y = wrapped(), d = ctx();
  const line2 = await y.w.respond('yes', d.c); assert.equal(line2, 'Music is open. Pause in Music? Say yes, or no.', 'the first ran; the second asks by its own pill'); assert.deepEqual(nativeCalls.map(x => x.module), ['apps']); assert.deepEqual(pendingMacCommand('s-1'), PAUSE_MUSIC);
  assert.deepEqual(bare(d.routes[0]!.macCommand), { kind: 'open_app', outcome: 'done', by: 'command-read', then: { kind: 'media', outcome: 'asked' } });
  const e = ctx(); assert.equal(await y.w.respond('yes', e.c), 'Paused Music.'); assert.deepEqual(nativeCalls.map(x => x.module), ['apps', 'media']);
  // his no: nothing runs, and the second is recorded as not run
  fresh(); setCapabilityAsksFirst(MEDIA_CAPABILITY, false); resetDispatcherForTests(); setDispatchInputsForTests(inputs); await runMacCommands([OPEN_MUSIC, PAUSE_MUSIC], ctx().c);
  const f = ctx(), no = await wrapped().w.respond('No thanks', f.c); assert.equal(no, 'Okay, I won\'t.'); assert.equal(nativeCalls.length, 0); assert.deepEqual(bare(f.routes[0]!.macCommand), { kind: 'open_app', outcome: 'declined', by: 'command-read', notRun: 'media' });
  // anything else drops the question and runs nothing
  fresh(); await runMacCommands([OPEN_MUSIC, PAUSE_MUSIC], ctx().c); const g = wrapped(); assert.equal(await g.w.respond('What time is it in Lisbon?', ctx().c), 'inner'); assert.equal(nativeCalls.length, 0); assert.equal(pendingMacCommand('s-1'), null);
});

fresh([APP_OPEN_CAPABILITY, MEDIA_CAPABILITY]);
await provesAsync({ ...C, id: 'v6887.s5.f6.a_first_that_fails_stops_the_second_and_it_is_recorded_not_run', sourceRef: 'mac/commands.ts runMacCommands (outcome not done → notRun)' }, async () => {
  const dispatch = (async (req: { id: string }) => req.id === APP_OPEN_CAPABILITY ? { status: 'failed', reason: 'Music cannot be found', error: new Error('Music cannot be found') } : { status: 'ran', result: { value: {} } }) as never;
  const a = ctx(), line = await runMacCommands([OPEN_MUSIC, PAUSE_MUSIC], a.c, 'owner-intent', { dispatch });
  assert.equal(line, 'Open Music didn\'t happen: Music cannot be found.', 'only the first\'s line'); assert.deepEqual(a.said, [line]);
  assert.deepEqual(bare(a.routes[0]!.macCommand), { kind: 'open_app', outcome: 'failed', by: 'command-read', notRun: 'media' }, 'the second is recorded as not run'); assert.match(a.routes[0]!.reason, /The next one \(media\) was not run\./);
  assert.equal(nativeCalls.length, 0, 'the second never reached the Mac');
  for (const status of ['refused', 'declined']) { const r = ctx(); const dd = (async () => ({ status, reason: `it was ${status}.` })) as never; await runMacCommands([OPEN_MUSIC, PAUSE_MUSIC], r.c, 'owner-intent', { dispatch: dd }); assert.deepEqual(bare(r.routes[0]!.macCommand), { kind: 'open_app', outcome: status, by: 'command-read', notRun: 'media' }, `${status}: the second is not run`); }
  // a second that fails is said after the first, both recorded
  const calls: string[] = []; const second = (async (req: { id: string }) => { calls.push(req.id); return req.id === MEDIA_CAPABILITY ? { status: 'failed', reason: 'no player', error: new Error('no player') } : { status: 'ran', result: { value: {} } }; }) as never;
  const b = ctx(), l2 = await runMacCommands([OPEN_MUSIC, PAUSE_MUSIC], b.c, 'owner-intent', { dispatch: second }); assert.deepEqual(calls, [APP_OPEN_CAPABILITY, MEDIA_CAPABILITY]); assert.match(l2, /^Music is open\. Pause in Music didn't happen: no player\.$/); assert.deepEqual(bare(b.routes[0]!.macCommand), { kind: 'open_app', outcome: 'done', by: 'command-read', then: { kind: 'media', outcome: 'failed' } });
  // a shortcut first asks its own question: the rest is not run
  const asked: string[] = []; const sc = ctx(), shortcutLine = await runMacCommands([{ kind: 'shortcut', name: 'Morning Mode' }, OPEN_MUSIC], sc.c, 'owner-intent', { askShortcut: (async (name: string) => { asked.push(name); return { line: 'Run Morning Mode with no input? Say yes, or tap Run.', ran: false }; }) as never });
  assert.equal(shortcutLine, 'Run Morning Mode with no input? Say yes, or tap Run.'); assert.deepEqual(asked, ['Morning Mode']); assert.deepEqual(bare(sc.routes[0]!.macCommand), { kind: 'shortcut', outcome: 'asked', by: 'command-read', notRun: 'open_app' }); assert.equal(pendingMacCommand('s-1'), null, 'a shortcut\'s question is its own (never this one)'); assert.equal(nativeCalls.length, 0);
});

/* ── the read: readCommand's pair, the router, the hybrid brain (v6.8.8.8 s3 Gate R: two small questions, not one call) ── */
/** s7 (rule 19): the read is the yes or no, then the tools reader. A scripted asker answers the yes or no (`log` records the order asked); the reader calls the tools given, in the model's own order. */
type Call = { name: string; arguments: Record<string, unknown> };
const yesOrNo = (act: boolean | Error, log: string[] = []): CommandAsk => async (_i, schema) => { log.push(schema.name); if (act instanceof Error) throw act; return { values: { act }, ms: 3 }; };
const reader = (calls: Call[]): CommandAskTools => async () => ({ calls, ms: 4, order: 'model' });
const SAID = 'Open Spotify, Safari, Calendar and Notes, play, pause, run Yurt Lights On, and set a timer for Music, in minutes.';   // s9 (Y2, rule 19): a timer's unit ("minutes") must be a word he said
const open = (target: string): Call => ({ name: 'open', arguments: { which: 'app', target, browser: 'default' } });
const SPOTIFY_THEN_PLAY: Call[] = [open('Notes'), { name: 'media', arguments: { app: 'music', action: 'play' } }];   // v6.8.8.9 s6 R4: opening Spotify and then playing in Spotify is one command now; this pair is a different app's open then Music's play
await provesAsync({ ...C, id: 'v6887.s5.f6.readCommand_reads_a_pair_in_his_order_and_leaves_the_turn_alone_when_one_of_two_cannot_be_read', sourceRef: 'router/commandRead.ts readCommand (two calls, in the model\'s order; all of what he named or none)' }, async () => {
  const go = async (calls: Call[], choices = { shortcuts: NAMES, browsers: [] as string[] }, act: boolean = true) => { const log: string[] = []; const r = await readCommand(SAID, { candidate: 'simple', ask: yesOrNo(act, log), askTools: reader(calls), choices }); return { r, log }; };
  const a = await go(SPOTIFY_THEN_PLAY);
  assert.deepEqual(a.r.commands, [{ kind: 'open_app', name: 'Notes' }, { kind: 'media', app: 'music', action: 'play' }]); assert.deepEqual(a.log, ['TaiMacCommandAct'], 'one question, then the reader\'s two calls, in his order');
  const b = await go([open('Safari'), { name: 'timer', arguments: { action: 'set', amount: '5', unit: 'minutes', label: '' } }]);
  assert.deepEqual(b.r.commands, [{ kind: 'open_app', name: 'Safari' }, { kind: 'set_timer', ms: 300_000, amount: 5, unit: 'minutes', label: null }], 'a timer\'s amount as the read\'s own string');
  const c = await go([{ name: 'media', arguments: { app: 'music', action: 'pause' } }, { name: 'timer', arguments: { action: 'set', amount: '20', unit: 'minutes', label: '' } }]);
  assert.deepEqual(c.r.commands, [{ kind: 'media', app: 'music', action: 'pause' }, { kind: 'set_timer', ms: 1_200_000, amount: 20, unit: 'minutes', label: null }]);
  const d = await go([{ name: 'shortcut', arguments: { shortcut: 'Yurt Lights On' } }, open('Calendar')]);
  assert.deepEqual(d.r.commands, [{ kind: 'shortcut', name: 'Yurt Lights On' }, { kind: 'open_app', name: 'Calendar' }]);
  const e = await go([open('Notes'), open('Notes')]);
  assert.deepEqual(e.r.commands, [{ kind: 'open_app', name: 'Notes' }], 'the same call twice is one call (s10Z F5f)');
  const e2 = await go([open('Notes'), open('Calendar')]);
  assert.deepEqual(e2.r.commands, [{ kind: 'open_app', name: 'Notes' }, { kind: 'open_app', name: 'Calendar' }], 'the same kind twice, with different names: both');
  // what is not a pair
  const one = await go([open('Music')]); assert.deepEqual(one.r.commands, [{ kind: 'open_app', name: 'Music' }]); assert.equal(one.log.length, 1);
  const badSecond = await go([open('Music'), { name: 'media', arguments: { app: 'music', action: 'stop' } }]); assert.deepEqual(badSecond.r.commands, [], 'a second the host cannot use: all of what he named or none, the turn goes on');
  const unlisted = await go([open('Music'), { name: 'shortcut', arguments: { shortcut: 'Rm Everything' } }]); assert.deepEqual(unlisted.r.commands, []);
  const nothing = await go([open('Music'), { name: 'media', arguments: { app: 'music', action: 'play' } }], undefined, false); assert.deepEqual(nothing.r.commands, [], 'a no, no pair'); assert.equal(nothing.log.length, 1, 'one question only');
  const emptyFirst = await go([open(''), { name: 'media', arguments: { app: 'music', action: 'play' } }]); assert.deepEqual(emptyFirst.r.commands, [], 'a first the host cannot use: none');
});

const BASE = { intent: 'quick-fact', fast_lane_ok: true, needs_fresh_information: false, reasoning_depth: 'light', needs_frontier: false };
await provesAsync({ ...C, id: 'v6887.s5.f6.the_router_carries_the_pair_as_command_and_commandThen_and_the_hybrid_runs_both_in_one_call', sourceRef: 'router/router.ts createTypedRouter (readCommand → command, commandThen); brains/hybridBrain.ts decision.command → opts.macCommand([command, commandThen])' }, async () => {
  const records: Array<Record<string, any>> = [];
  const route = createTypedRouter({ decide: (async () => ({ values: BASE, ms: 1 })) as Decide, facts: (async () => ({ values: { request: 'none' }, ms: 1 })) as Facts, command: { commandRead: () => 'simple', ask: () => yesOrNo(true), askTools: () => reader(SPOTIFY_THEN_PLAY), kinds: () => READ_KINDS, appFound: () => true, shortcutNames: () => NAMES }, rules: async () => ({ rules: [] }) as never, record: d => { records.push(d); } });
  const d = await route('Open Notes, then press play.', { turnIndex: 1, currentTurnId: 'r1' } as never, { appleReady: true } as never);
  assert.deepEqual(d.command, { kind: 'open_app', name: 'Notes' }); assert.deepEqual(d.commandThen, { kind: 'media', app: 'music', action: 'play' }, 'the second, in his order'); assert.equal(d.commandRead, 'simple');
  const one = createTypedRouter({ decide: (async () => ({ values: BASE, ms: 1 })) as Decide, facts: (async () => ({ values: { request: 'none' }, ms: 1 })) as Facts, command: { commandRead: () => 'simple', ask: () => yesOrNo(true), askTools: () => reader([open('Music')]), kinds: () => READ_KINDS, appFound: () => true, shortcutNames: () => [] }, rules: async () => ({ rules: [] }) as never, record: () => {} });
  const o = await one('Open Music.', { turnIndex: 1, currentTurnId: 'r2' } as never, { appleReady: true } as never); assert.equal(o.commandThen, undefined, 'one command: no second');
  // the hybrid brain: one runner call with both, one line, no seat asked
  const seen = { qwen: 0, batches: [] as MacCommand[][] }, said: string[] = [];
  const apple = { prepare: async () => {}, prewarm: async () => {}, close: async () => {}, offeredToolNames: () => [], summarize: async () => ({ summary: '', ms: 0 }), lastReplyRef: () => ({ id: 'r' }), discardReply: () => {}, respond: async (_t: string, c: TaiResponderContext) => { c.onText?.('Apple answers.'); return 'Apple answers.'; } };
  const qwen = { source: 'qwen-local', label: 'q', streaming: true, model: { requested: 'q', resolved: 'q' }, prepare: async () => {}, respond: async () => { seen.qwen++; return 'Qwen answers.'; } };
  const brain = createHybridBrain({ qwen: qwen as never, apple: apple as never, route: createTypedRouter({ decide: (async () => ({ values: BASE, ms: 1 })) as Decide, facts: (async () => ({ values: { request: 'none' }, ms: 1 })) as Facts, command: { commandRead: () => 'simple', ask: () => yesOrNo(true), askTools: () => reader(SPOTIFY_THEN_PLAY), kinds: () => READ_KINDS, appFound: () => true, shortcutNames: () => NAMES }, rules: async () => ({ rules: [] }) as never, record: () => {} }), hub: null,
    localBrain: (() => ({ preference: 'automatic', windowBasis: 'runtime-reported' })) as never, qwenHeadStart: () => false, assists: false, decisionHoldMs: 0, lateDecisionCapMs: 0,
    macCommand: (async (cmds: readonly MacCommand[], c: TaiResponderContext) => { seen.batches.push([...cmds]); const line = 'Spotify is open. Playing in Spotify.'; c.onText?.(line); return { said: line, tried: null }; }) as never } as never);
  await (brain as unknown as { prepare(s: AbortSignal): Promise<void> }).prepare(new AbortController().signal);
  const out = await (brain as unknown as TaiResponder).respond('Open Notes, then press play.', { turnIndex: 1, history: [], currentTurnId: 't-1', sessionId: 'two', origin: 'typed', onRoute: () => {}, onText: (t: string) => { said.push(t); } } as unknown as TaiResponderContext);
  assert.deepEqual(seen.batches, [[{ kind: 'open_app', name: 'Notes' }, { kind: 'media', app: 'music', action: 'play' }]], 'one call to the runner, with both, in order'); assert.equal(out, 'Spotify is open. Playing in Spotify.'); assert.equal(seen.qwen, 0, 'no deep seat'); assert.deepEqual(said, [out], 'one line said');
});

/* ── the deep brain's tools ── */
await provesAsync({ ...C, id: 'v6887.s5.f6.the_deep_brain_calls_two_mac_commands_and_both_run_a_non_mac_call_after_them_is_recorded_not_run', sourceRef: 'turn/deepTools.ts runDeepTool (macRun, deepTool.also, deepTool.notRun), MAC_COMMAND_TOOLS' }, async () => {
  const batches: MacCommand[][] = [], routes: Array<Record<string, any>> = [], seatSaid: string[] = [], lookups: string[] = [];
  const seat = { respond: async (t: string) => { seatSaid.push(t); return 'seat says'; } } as unknown as TaiResponder;
  const context = { sessionId: 's-1', currentTurnId: 't-1', onRoute: (r: Record<string, any>) => routes.push(r), onText: () => {} } as unknown as TaiResponderContext;
  const deps: DeepToolDeps = { mac: (async (cmds: readonly MacCommand[]) => { batches.push([...cmds]); return `Ran ${cmds.map(c => c.kind).join(' then ')}.`; }) as never, lookUp: (async (_s: unknown, _t: string, q: string) => { lookups.push(q); return { answered: true, text: 'From the pages.', outcome: 'answered' }; }) as never };
  const call = (name: string, args: Record<string, unknown> = {}): DeepToolCall => ({ id: `c-${name}`, name, arguments: JSON.stringify(args) });
  let from = 0;   // the first deepTool record of the last run (a look-up adds an outcome record after it)
  const run = (calls: DeepToolCall[], words = '') => { from = routes.length; return runDeepTool({ text: 'His sentence.', words, calls, context, seat, deps }); };
  const lastTool = () => routes.slice(from).find(r => r.deepTool)!.deepTool;
  assert.deepEqual([...MAC_COMMAND_TOOLS].sort(), ['add_event', 'add_reminder', 'cancel_timer', 'control_media', 'on_this_mac', 'open_app', 'open_in_browser', 'press_in_app', 'run_shortcut', 'set_timer', 'time_left', 'type_in_app']);   // v6.8.8.8 s2 (P2): on_this_mac is a Mac command tool too; s3 (C3, C5): the browser, an event and a reminder
  assert.equal(await run([call('open_app', { name: 'Spotify' }), call('control_media', { app: 'spotify', action: 'play' })]), 'Ran open_app then media.', 'open_app and control_media: both run, in the order called');
  assert.deepEqual(batches.at(-1), [{ kind: 'open_app', name: 'Spotify' }, { kind: 'media', app: 'spotify', action: 'play' }]); assert.deepEqual(lastTool(), { called: ['open_app', 'control_media'], ran: 'open_app', also: 'control_media' }, 'the route says the second ran too');
  assert.equal(await run([call('control_media', { app: 'tv', action: 'pause' }), call('open_app', { name: 'Notes' })], 'Sure.'), 'Sure. Ran media then open_app.', 'her words first, then the one line'); assert.deepEqual(batches.at(-1)!.map(c => c.kind), ['media', 'open_app'], 'the order called, not the order of the tools');
  // open_app + look_up: the look-up is not run, and recorded
  const n = batches.length; assert.equal(await run([call('open_app', { name: 'Music' }), call('look_up', { query: 'tea' })]), 'Ran open_app.'); assert.equal(batches.length, n + 1); assert.deepEqual(batches.at(-1), [{ kind: 'open_app', name: 'Music' }]); assert.deepEqual(lookups, [], 'look_up did not run');
  assert.deepEqual(lastTool(), { called: ['open_app', 'look_up'], ran: 'open_app', notRun: ['look_up'], notRunWhy: [{ name: 'look_up', why: 'only one kind of tool runs on a turn, and open_app came first' }] }, 'recorded as not run');
  // a first call that is not a Mac command runs alone: the Mac call after it is not run
  assert.equal(await run([call('look_up', { query: 'tea' }), call('open_app', { name: 'Music' })]), 'From the pages.'); assert.deepEqual(lookups, ['tea']); assert.equal(batches.length, n + 1, 'no command ran'); assert.deepEqual(lastTool(), { called: ['look_up', 'open_app'], ran: 'look_up', notRun: ['open_app'], notRunWhy: [{ name: 'open_app', why: 'only one kind of tool runs on a turn, and look_up came first' }] });   // v6.8.8.9 s6 (H3): each call left out says why
  // s10 (H1): four Mac calls: three run (it was two), the fourth recorded
  assert.equal(await run([call('open_app', { name: 'A' }), call('open_app', { name: 'B' }), call('set_timer', { amount: 5, unit: 'minutes' }), call('time_left')]), 'Ran open_app then open_app then set_timer.'); assert.deepEqual(lastTool(), { called: ['open_app', 'open_app', 'set_timer', 'time_left'], ran: 'open_app', also: 'open_app', notRun: ['time_left'], notRunWhy: [{ name: 'time_left', why: 'more than 3 Mac commands on one turn' }] }, 'the fourth is recorded as not run (the record names the first and the second; the macCommand route holds all three steps)');
  // a Mac call the host cannot read is skipped, not run, and the next readable one runs with the first
  assert.equal(await run([call('open_app', { name: 'Music' }), call('control_media', { app: 'music', action: 'stop' }), call('time_left')]), 'Ran open_app then time_left.', 'an unreadable second is left out'); assert.deepEqual(batches.at(-1)!.map(c => c.kind), ['open_app', 'time_left']);
  // none readable: answered as any turn
  assert.equal(await run([call('open_app', {})]), 'seat says', 'a call LocAI cannot read: the seat answers'); assert.deepEqual(seatSaid, ['His sentence.']);
  // a single Mac call is as before
  assert.equal(await run([call('set_timer', { amount: 10, unit: 'minutes', label: 'tea' })]), 'Ran set_timer.'); assert.deepEqual(lastTool(), { called: ['set_timer'], ran: 'set_timer' }, 'no also, no notRun for a lone call');
});

/* ── F7: the command read first under deep brain first ── */
function deepFirstRig(o: { first: (text: string) => Promise<{ commands: MacCommand[]; ms: number; way: 'simple'; firstMs: number; first: string; tried?: string | null } | null> | undefined }) {
  const order: string[] = [], batches: MacCommand[][] = [], qwenCtx: TaiResponderContext[] = [];
  const decide: Decide = (async () => { order.push('router-decide'); return { values: BASE, ms: 1 }; }) as unknown as Decide, facts: Facts = (async () => { order.push('router-facts'); return { values: { request: 'none' }, ms: 1 }; }) as Facts;
  const apple = { prepare: async () => {}, prewarm: async () => {}, close: async () => {}, offeredToolNames: () => [], summarize: async () => ({ summary: '', ms: 0 }), lastReplyRef: () => ({ id: 'r' }), discardReply: () => {}, respond: async (_t: string, c: TaiResponderContext) => { order.push('apple'); c.onText?.('Apple answers.'); return 'Apple answers.'; } };
  const qwen = { source: 'qwen-local', label: 'q', streaming: true, model: { requested: 'q', resolved: 'q' }, prepare: async () => {}, respond: async (_t: string, c: TaiResponderContext) => { order.push('deep'); qwenCtx.push(c); c.onText?.('Deep answers.'); return 'Deep answers.'; } };
  const brain = createHybridBrain({ qwen: qwen as never, apple: apple as never, route: createTypedRouter({ decide, facts, rules: async () => ({ rules: [] }) as never, record: () => {} }), hub: null, localBrain: (() => ({ preference: 'automatic', windowBasis: 'runtime-reported' })) as never, qwenHeadStart: () => false, assists: false, decisionHoldMs: 0, lateDecisionCapMs: 0,
    deepFirstReady: async () => true, ...(o.first ? { commandFirst: (async (text: string) => { order.push('read-start'); const r = await o.first(text); order.push('read-end'); return r; }) as never } : {}),
    macCommand: (async (cmds: readonly MacCommand[], c: TaiResponderContext) => { order.push(`mac:${cmds.map(x => x.kind).join('+')}:owner-intent`); batches.push([...cmds]); const line = `Ran ${cmds.map(x => x.kind).join(' then ')}.`; c.onText?.(line); return { said: line, tried: null }; }) as never } as never);
  let n = 0;
  return { order, batches, qwenCtx, ready: () => (brain as unknown as { prepare(s: AbortSignal): Promise<void> }).prepare(new AbortController().signal),
    turn: async (text: string, extra: Record<string, unknown> = {}) => { n++; const routes: Array<Record<string, any>> = []; const out = await (brain as unknown as TaiResponder).respond(text, { turnIndex: n, history: [], currentTurnId: `t-${n}`, sessionId: 'deep-first', origin: 'typed', onRoute: (r: Record<string, any>) => { routes.push(r); }, onText: () => {}, ...extra } as unknown as TaiResponderContext); return { out, routes }; } };
}
await provesAsync({ ...C, id: 'v6887.s5.f7.under_deep_first_a_command_turn_runs_the_command_and_the_deep_brain_is_never_asked', sourceRef: 'brains/hybridBrain.ts deep-first branch (opts.commandFirst → macCommand)' }, async () => {
  try {
    setArrangementForRun({ arrangement: 'deep-first', deepTools: true });
    const h = deepFirstRig({ first: async () => ({ commands: [{ kind: 'open_app', name: 'Music' }, PAUSE_MUSIC], ms: 12, firstMs: 5, first: 'open_app', way: 'simple', tried: null, named: ['open_app', 'media'], heldBack: false }) }); await h.ready();
    const t = await h.turn('Open Music and pause it.');
    assert.equal(t.out, 'Ran open_app then media.'); assert.deepEqual(h.order, ['read-start', 'read-end', 'mac:open_app+media:owner-intent'], 'the read, then the command; no router, no Apple, no deep brain'); assert.deepEqual(h.batches, [[{ kind: 'open_app', name: 'Music' }, PAUSE_MUSIC]]);
    const cf = t.routes.filter(r => r.commandFirst).at(-1)!.commandFirst; assert.deepEqual(cf, { way: 'simple', ms: 12, firstMs: 5, first: 'open_app', command: 'open_app', named: ['open_app', 'media'], deepAsked: false }, 'the route says the read went first, the first question\'s own time, what it named, and that no deep brain was asked (s6 G6; the last record of the turn)');
    assert.ok(t.routes.some(r => r.turnArrangement === 'deep-first' && r.tier === 'apple-model' && /no deep brain was asked/.test(r.reason)), 'the route says deep-first and that no deep brain was asked'); assert.ok(!t.routes.some(r => r.answeredBy === 'qwen'));
    // a turn LocAI Voice did not settle is not read first (his next words join it): it goes to the deep brain
    const u = deepFirstRig({ first: async () => { throw new Error('not asked'); } }); await u.ready(); const ut = await u.turn('Open Music.', { turnSettled: false }); assert.equal(ut.out, 'Deep answers.'); assert.deepEqual(u.order, ['deep']); assert.ok(!ut.routes.some(r => r.commandFirst));
  } finally { setArrangementForRun(null); }
});

await provesAsync({ ...C, id: 'v6887.s5.f7.a_turn_that_is_not_a_command_reaches_the_deep_brain_only_after_the_read_finished', sourceRef: 'brains/hybridBrain.ts deep-first branch (timedWait command-first, then qwen.respond)' }, async () => {
  try {
    setArrangementForRun({ arrangement: 'deep-first', deepTools: true });
    let open: () => void = () => {}; const gate = new Promise<void>(r => { open = r; });
    const h = deepFirstRig({ first: async () => { await gate; return { commands: [], ms: 40, firstMs: 40, first: 'none', way: 'fewer', tried: null, named: [], heldBack: false }; } }); await h.ready();
    const pending = h.turn('Why is my mix muddy in the low mids?'); await new Promise(r => setTimeout(r, 25));
    assert.deepEqual(h.order, ['read-start'], 'while the read is out the deep brain has not been asked: one after the other, never both'); open();
    const t = await pending; assert.deepEqual(h.order, ['read-start', 'read-end', 'deep'], 'the deep brain after the read ended'); assert.equal(t.out, 'Deep answers.'); assert.deepEqual(h.batches, [], 'no command ran'); assert.ok(!h.order.some(x => x.startsWith('router')), 'the router was never asked either');
    assert.deepEqual(t.routes.filter(r => r.commandFirst).at(-1)!.commandFirst, { way: 'fewer', ms: 40, firstMs: 40, first: 'none', command: 'none', named: [], deepAsked: true }, 'the read is recorded, naming none, and a deep brain was asked'); assert.equal((h.qwenCtx[0] as { deepFirst?: boolean }).deepFirst, true);
    // a read that fails or answers nothing (null) goes on to the deep brain, with no mark
    const fail = deepFirstRig({ first: async () => null }); await fail.ready(); const ft = await fail.turn('Why is my mix muddy?'); assert.deepEqual(fail.order, ['read-start', 'read-end', 'deep']); assert.ok(!ft.routes.some(r => r.commandFirst), 'nothing to record');
    const boom = deepFirstRig({ first: async () => { throw new Error('read failed'); } }); await boom.ready(); const bt = await boom.turn('Why is my mix muddy?'); assert.equal(bt.out, 'Deep answers.', 'a failed read is not a failed turn'); assert.deepEqual(boom.order, ['read-start', 'deep']);
    // a stopped turn: the read's cancel is the turn's
    const stop = new AbortController(); const stopped = deepFirstRig({ first: async () => { stop.abort(); throw Object.assign(new Error('Cancelled'), { name: 'AbortError' }); } }); await stopped.ready();
    await assert.rejects(() => stopped.turn('Why is my mix muddy?', { signal: stop.signal }), /Cancelled/); assert.ok(!stopped.order.includes('deep'), 'a stopped turn never reaches the deep brain');
  } finally { setArrangementForRun(null); }
});

await provesAsync({ ...C, id: 'v6887.s5.f7.with_the_read_off_nothing_is_read_first_and_readCommandsFirst_reads_by_the_form_in_use', sourceRef: 'router/router.ts readCommandsFirst (commandReadNow null → null; the two questions; failure → null; cancel throws); brains/hybridBrain.ts default opts.commandFirst' }, async () => {
  // off with his switch (v6.8.8.8 s7B Gate L; it is on by default): the default read asks nothing, so the deep brain gets the turn at once
  try {
    setArrangementForRun({ arrangement: 'deep-first', deepTools: true }); resetCommandKindsForTests([]);
    const h = deepFirstRig({ first: undefined as never }); await h.ready(); const t = await h.turn('Open Music.');
    assert.equal(t.out, 'Deep answers.'); assert.deepEqual(h.order, ['deep'], 'read off: no read, no command, the deep brain'); assert.ok(!t.routes.some(r => r.commandFirst));
  } finally { setArrangementForRun(null); resetCommandKindsForTests(); }
  const asked: string[] = [], dep = { now: (() => { let t = 1000; return () => (t += 7); })(), shortcutNames: () => NAMES, browserNames: () => ['Safari'], appFound: () => true, timersRunning: () => 1, kinds: () => READ_KINDS };   // s6: G4's facts and G6's kinds are given
  assert.equal(await readCommandsFirst('Open Music.', undefined, { ...dep, commandRead: () => null, ask: () => (async (_i, sc) => { asked.push(sc.name); return { values: {} }; }) as CommandAsk, askTools: () => reader([]) }), null, 'off: null, nothing asked'); assert.deepEqual(asked, []);
  const own = await readCommandsFirst('Open Notes, then press play.', undefined, { ...dep, commandRead: () => 'simple', ask: (said) => { asked.push(`said:${said}`); return yesOrNo(true, asked); }, askTools: () => reader(SPOTIFY_THEN_PLAY) });
  assert.deepEqual(own!.commands, [{ kind: 'open_app', name: 'Notes' }, { kind: 'media', app: 'music', action: 'play' }]); assert.equal(own!.way, 'simple'); assert.equal(own!.first, 'open'); assert.ok(own!.firstMs > 0 && own!.ms >= own!.firstMs, 'the first question\'s time and the whole read\'s'); assert.deepEqual(asked, ['said:Open Notes, then press play.', 'TaiMacCommandAct'], 'his words, then the yes or no (the reader is a tools session)');
  asked.length = 0; const viaNone = await readCommandsFirst('Hello.', undefined, { ...dep, commandRead: () => 'simple', ask: () => yesOrNo(false, asked), askTools: () => reader([]) });
  assert.deepEqual(viaNone!.commands, []); assert.equal(viaNone!.way, 'simple'); assert.equal(viaNone!.first, 'none'); assert.deepEqual(asked, ['TaiMacCommandAct'], 'a turn that is not a command pays for one question');
  assert.equal(await readCommandsFirst('x', undefined, { ...dep, commandRead: () => 'simple', ask: () => yesOrNo(new Error('read failed')), askTools: () => reader([]) }), null, 'a failed read is null: the turn goes on');
  const stop = new AbortController(); stop.abort();
  await assert.rejects(() => readCommandsFirst('x', stop.signal, { ...dep, commandRead: () => 'simple', ask: () => yesOrNo(new Error('whatever')), askTools: () => reader([]) }), /whatever/, 'a stopped turn\'s error is the turn\'s');
  await assert.rejects(() => readCommandsFirst('x', undefined, { ...dep, commandRead: () => 'simple', ask: () => yesOrNo(Object.assign(new Error('Cancelled'), { code: 'cancelled' })), askTools: () => reader([]) }), /Cancelled/);
});

finishEvidenceSuite('v6887-s5-two-commands');

// v6.8.8.8 s4 (X1): the turn record now also carries `steps`; these older proofs compare the fields they always did.
function bare(m: unknown) { const { steps: _steps, ms: _ms, ...rest } = m as Record<string, unknown>; return rest; }   // v6.8.8.9 s6 (H6): the turn's time (ms) is a number, not a promise
