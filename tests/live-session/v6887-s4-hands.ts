// v6.8.8.7 session 4, Gate H (H1 to H4): her hands on the Mac. Real mac/commands.ts (runMacCommand, withMacCommands, the two
// executors), the real governed dispatcher and its resolver (the "Asks first" / "On her own" pill is shortcutPrefs), the real
// consent ledger (temp folder) and the Senses fixture twins for apps, media and calendar, joined by a stand-in launcher
// transport. Made-up app names and shortcut names; the twin's clock is passed in; nothing reads today's date. No Mac, no
// model, no network. $0.
// Proves: H1/H2 two declared abilities (create, ask by default, bound to the apps and media modules) whose pill follows his
// choice; Asks first asks in one line, runs nothing, and his next yes runs exactly that command once (a second yes, another
// answer, a lapse or a no run nothing); On her own runs at once; Activity (the dispatcher's log) and the route record say what
// happened and who read it; a refused or denied run is said, never claimed; she never quits (the ledger refuses it);
// H3 his shortcuts are one action of mac_hands with their names (v6.9.1 s1), only the approved ones in the folder, and a named one asks
// first every time through the existing Ask-first path; the tool list stays inside the launcher's bound; H4 the ledger always
// adds his left-out calendars to a read, `calendars` needs no consent, and the twin never returns a left-out calendar's events.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { mkdtempSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { createConsentLedger, capabilityFor } from '../../scripts/tai-native/consent.mjs';
import { createSensesTwins, FIXTURE_CALENDARS, FIXTURE_APPS } from '../../scripts/tai-native/fixture-senses.mjs';
import { MAX_TOOLS, MAX_TOOLS_CHARS } from '../../scripts/locai-pcc-service.mjs';
import { runMacCommand, withMacCommands, pendingMacCommand, resetMacCommandsForTests, commandCall, doneLine, APP_OPEN_CAPABILITY, MEDIA_CAPABILITY, type MacCommand } from '../../src/utils/tai/mac/commands';
import { cleanAppName } from '../../src/utils/tai/mac/macCommand';
import { setNativeTransportForTests } from '../../src/utils/tai/nativeClient';
import { dispatchCapability, dispatchSnapshot, dispatchLog, setDispatchInputsForTests, resetDispatcherForTests, confirmCapabilityRun, onCapabilityPhase2, type Phase2Record } from '../../src/utils/tai/capabilities/dispatch';
import { DECLARED_CAPABILITIES } from '../../src/utils/tai/capabilities/declared';
import type { ResolverInputs } from '../../src/utils/tai/capabilities/resolve';
import { CLOUD_PREF_DEFAULTS } from '../../src/utils/tai/cloudPrefs';
import { loadShortcutPrefs, recordShortcutListing, resetShortcutPrefsForTests, setCapabilityAsksFirst, setShortcutApproval, setShortcutSwitch, setShortcutToolCard, capabilityAsksFirst, capabilityOnHerOwn } from '../../src/utils/tai/shortcutPrefs';
import { shortcutsForTools } from '../../src/utils/tai/senses/shortcuts';
import { askShortcutRun, pendingShortcutQuestion, resetOwnerShortcutsForTests } from '../../src/utils/tai/ownerShortcuts';
// v6.9.1 s1 (rule 19): her Mac commands and his shortcuts are actions of the one list's tools (turn/tools.ts spineTools).
import { TOOL_ACT, spineTools, type TurnTool } from '../../src/utils/tai/turn/tools';
import { offeredActions, operationOf } from '../../src/utils/tai/turn/spine';
import type { TaiResponder, TaiResponderContext } from '../../src/utils/tai/responder';
import { proves, provesAsync, finishEvidenceSuite } from '../support/evidence';

const C = { claim: undefined as never, evidence: 'production-behavior' as const };
const T0 = Date.UTC(2031, 0, 6, 9, 0, 0);   // a made-up fixed morning for the twins (never today)

/* ── a stand-in launcher: what /tai/native/invoke does, minus the supervisor (the module twins answer) ── */
let twins: Record<string, { invoke(c: { op: string; args: Record<string, unknown>; finish(v: unknown): void; fail(code: string, msg: string, cls: string): void }): void }> & { apps: { opened: string[] }; media: { pressed: Array<{ app: string; action: string }> } };
let nativeCalls: Array<{ module: string; op: string; args: Record<string, unknown> }> = [];
const rig = (behave: string[] = []) => {
  twins = createSensesTwins({ behave: new Set(behave), now: () => T0 }) as never;
  nativeCalls = [];
  setNativeTransportForTests((async (url: string, init?: RequestInit) => {
    const path = String(url).replace(/^\/launcher/, ''), body = init?.body ? JSON.parse(String(init.body)) : {};
    if (path !== '/tai/native/invoke') return new Response('{}', { status: 404 });
    nativeCalls.push({ module: body.module, op: body.op, args: body.args });
    const frame = await new Promise<Record<string, unknown>>(resolve => (twins as Record<string, any>)[body.module].invoke({ op: body.op, args: body.args ?? {},
      finish: (result: unknown) => resolve({ t: 'result', result, receipt: { callId: 'c-1', ms: 1 } }), fail: (code: string, message: string, cls: string) => resolve({ t: 'error', code: cls ?? code, message }) }));
    return new Response(`${JSON.stringify(frame)}\n`);
  }) as typeof fetch);
};
const mod = (id: string, extra: Record<string, unknown> = {}) => ({ id, version: '1', operations: [] as string[], readiness: 'ready', readinessReason: '', permission: 'not-required', ...extra });
const inputs = (): ResolverInputs => ({ asOf: T0, native: { apps: { senses: { state: 'ready', modules: [mod('apps', { operations: ['open', 'find'] }), mod('media', { operations: ['control'] }), mod('shortcuts', { operations: ['list', 'run'] })] } } } as never,
  consent: { capabilities: [] } as never, shortcuts: loadShortcutPrefs(), cloud: { ...CLOUD_PREF_DEFAULTS }, reserved: { 'TAI Save to Notes': true, 'TAI Read Note': true, 'TAI Cloud': true, 'TAI ChatGPT': true }, navigator: true });
const fresh = (behave: string[] = []) => { resetDispatcherForTests(); resetShortcutPrefsForTests(); resetMacCommandsForTests(); resetOwnerShortcutsForTests(); setDispatchInputsForTests(inputs); rig(behave); };
const ctx = (sessionId = 's-1') => { const routes: Array<Record<string, any>> = [], said: string[] = []; const c = { turnIndex: 1, currentTurnId: 't-1', sessionId, onRoute: (r: Record<string, any>) => { routes.push(r); }, onText: (t: string) => { said.push(t); } } as unknown as TaiResponderContext; return { c, routes, said }; };
/** v6.8.8.8 s3 (C4, rule 19): both abilities now run On her own unless he set the pill; the tests of what "Asks first" does set it. */
const asking = () => { setCapabilityAsksFirst(APP_OPEN_CAPABILITY, true); setCapabilityAsksFirst(MEDIA_CAPABILITY, true); resetDispatcherForTests(); setDispatchInputsForTests(inputs); };
const OPEN_MUSIC: MacCommand = { kind: 'open_app', name: 'Music' }, PAUSE_MUSIC: MacCommand = { kind: 'media', app: 'music', action: 'pause' };

/* ── H1 / H2: the two abilities ── */
fresh();
await provesAsync({ ...C, id: 'v6887.s4.h12.two_declared_abilities_run_on_her_own_by_default_and_follow_his_pill', sourceRef: 'capabilities/declared.ts mac.app.open, mac.media.control; resolve.ts ownerCreateChoice; shortcutPrefs.ts setCapabilityAsksFirst' }, async () => {
  for (const [id, module, op] of [[APP_OPEN_CAPABILITY, 'apps', 'open'], [MEDIA_CAPABILITY, 'media', 'control']] as const) {
    const d = DECLARED_CAPABILITIES.find(x => x.id === id)!; assert.ok(d, `${id} is declared`);
    assert.equal(d.effect, 'create'); assert.equal(d.defaultChoice, 'free', 'v6.8.8.8 s3 (C4, Ty 12-09): On her own by default (was ask)'); assert.equal(d.binding.module, module); assert.equal(d.binding.op, op); assert.equal(d.binding.app, 'senses'); assert.equal(d.modelCallable, false, 'a model never calls it by itself: LocAI runs it');
    assert.equal(d.egress, null, 'nothing leaves the Mac'); assert.equal(d.residency, 'this-mac');
    const policyOf = async () => (await dispatchSnapshot(id)).entries.find(e => e.id === id)!;
    let e = await policyOf(); assert.equal(e.readiness, 'ready'); assert.equal(e.enabled, true); assert.equal(e.approval.policy, 'free', 'runs when he asks until he chooses');
    setCapabilityAsksFirst(id, true); resetDispatcherForTests(); setDispatchInputsForTests(inputs);
    assert.equal(capabilityAsksFirst(id), true); assert.equal(capabilityOnHerOwn(id), false); assert.equal((await policyOf()).approval.policy, 'ask', 'Asks first once he sets it');
    assert.ok(!(loadShortcutPrefs().capabilitiesFree ?? []).includes(id), 'the two lists never both name it');
    setCapabilityAsksFirst(id, false); resetDispatcherForTests(); setDispatchInputsForTests(inputs);
    assert.equal(capabilityOnHerOwn(id), true); assert.equal((await policyOf()).approval.policy, 'free', 'and back to On her own');
  }
  // the pill of one never moves the other
  setCapabilityAsksFirst(APP_OPEN_CAPABILITY, true); resetDispatcherForTests(); setDispatchInputsForTests(inputs);
  assert.equal((await dispatchSnapshot(MEDIA_CAPABILITY)).entries.find(e => e.id === MEDIA_CAPABILITY)!.approval.policy, 'free');
});

fresh();
await provesAsync({ ...C, id: 'v6887.s4.h1.asks_first_asks_in_one_line_runs_nothing_and_his_yes_runs_exactly_that_once', sourceRef: 'mac/commands.ts runMacCommand (pending ask), withMacCommands (confirmsRun) → dispatchCapability → LocAI Senses apps.open' }, async () => {
  asking();
  const log: Phase2Record[] = []; const off = onCapabilityPhase2(r => { log.push(r); });
  const a = ctx(), line = await runMacCommand(OPEN_MUSIC, a.c, 'owner-intent');
  assert.equal(line, 'Open Music? Say yes, or no.'); assert.deepEqual(a.said, [line], 'LocAI says it, once');
  assert.deepEqual(twins.apps.opened, [], 'nothing opened yet'); assert.equal(nativeCalls.length, 0, 'the Mac was not called'); assert.equal(dispatchLog().length, 0, 'nothing was dispatched');
  assert.deepEqual(pendingMacCommand('s-1'), OPEN_MUSIC); assert.equal(pendingMacCommand('another-session'), null, 'the ask is bound to its conversation');
  assert.deepEqual(a.routes.map(r => bare(r.macCommand)), [{ kind: 'open_app', outcome: 'asked', by: 'command-read' }], 'the route record says it asked'); assert.deepEqual(((a.routes[0]!.macCommand as any).steps as any[]).map(s => [s.cmd.kind, s.outcome]), [["open_app", "asked"]]); assert.equal(a.routes[0]!.answeredBy, 'none'); assert.deepEqual(a.routes[0]!.host, { kind: 'status', whole: true });
  // his yes
  const inner: string[] = []; const responder = { respond: async (t: string) => { inner.push(t); return 'inner'; } } as unknown as TaiResponder, wrapped = withMacCommands(responder);
  const b = ctx(); const out = await wrapped.respond('Yes please', b.c);
  assert.equal(out, 'Music is open.'); assert.deepEqual(inner, [], 'his yes was LocAI\'s to read, not the model\'s'); assert.deepEqual(twins.apps.opened, ['Music'], 'opened exactly once');
  assert.deepEqual(nativeCalls.map(c => [c.module, c.op, c.args]), [['apps', 'open', { name: 'Music' }]]);
  assert.deepEqual(b.routes.map(r => bare(r.macCommand)), [{ kind: 'open_app', outcome: 'done', by: 'command-read' }]); assert.deepEqual(b.said, ['Music is open.']);
  assert.equal(pendingMacCommand('s-1'), null, 'the question is spent');
  const logged = dispatchLog().filter(e => e.id === APP_OPEN_CAPABILITY); assert.equal(logged.length, 1, 'Activity has the one run'); assert.equal(logged[0]!.status, 'ran'); assert.equal(logged[0]!.requestedBy, 'owner-intent');
  await new Promise(r => setTimeout(r, 20)); assert.equal(log.filter(r => r.capability.id === APP_OPEN_CAPABILITY && r.status === 'ran').length, 1, 'phase 2 (Activity) saw one run');
  // a second yes runs nothing: it goes on to the model
  const c = ctx(); assert.equal(await wrapped.respond('yes', c.c), 'inner'); assert.deepEqual(twins.apps.opened, ['Music'], 'not opened twice'); assert.deepEqual(inner, ['yes']);
  off();
});

fresh();
await provesAsync({ ...C, id: 'v6887.s4.h1.no_declines_anything_else_goes_on_and_a_lapsed_ask_runs_nothing', sourceRef: 'mac/commands.ts withMacCommands (declinesRun, expiresAt)' }, async () => {
  asking();
  const inner: string[] = []; const responder = { respond: async (t: string) => { inner.push(t); return 'inner'; } } as unknown as TaiResponder, wrapped = withMacCommands(responder);
  await runMacCommand(PAUSE_MUSIC, ctx().c); assert.deepEqual(pendingMacCommand('s-1'), PAUSE_MUSIC);
  const no = ctx(); assert.equal(await wrapped.respond('No thanks', no.c), 'Okay, I won\'t.'); assert.deepEqual(twins.media.pressed, []); assert.deepEqual(no.routes.map(r => bare(r.macCommand)), [{ kind: 'media', outcome: 'declined', by: 'command-read' }]);
  assert.equal(dispatchLog().length, 0, 'a no dispatches nothing'); assert.deepEqual(inner, []);
  // anything else goes on to the model, and the ask is gone with it
  await runMacCommand(PAUSE_MUSIC, ctx().c);
  assert.equal(await wrapped.respond('What time is it in Lisbon?', ctx().c), 'inner'); assert.deepEqual(inner, ['What time is it in Lisbon?']); assert.equal(pendingMacCommand('s-1'), null, 'another sentence ends the question');
  assert.equal(await wrapped.respond('yes', ctx().c), 'inner'); assert.deepEqual(twins.media.pressed, [], 'a yes after that runs nothing');
  // a lapse: two minutes pass, then a yes
  let now = 1_000_000; const lapsing = withMacCommands(responder, { now: () => now });
  await runMacCommand(PAUSE_MUSIC, ctx('s-2').c, 'owner-intent', { now: () => now });
  now += 121_000; assert.equal(pendingMacCommand('s-2', now), null);
  assert.equal(await lapsing.respond('yes', ctx('s-2').c), 'inner'); assert.deepEqual(twins.media.pressed, [], 'a late yes runs nothing');
});

fresh();
await provesAsync({ ...C, id: 'v6887.s4.h2.on_her_own_runs_at_once_and_says_what_happened_in_locai_words', sourceRef: 'mac/commands.ts runMacCommand → dispatchCapability (free) → LocAI Senses media.control; doneLine' }, async () => {
  setCapabilityAsksFirst(MEDIA_CAPABILITY, false); setCapabilityAsksFirst(APP_OPEN_CAPABILITY, false); resetDispatcherForTests(); setDispatchInputsForTests(inputs);
  const a = ctx(), line = await runMacCommand(PAUSE_MUSIC, a.c, 'owner-intent');
  assert.equal(line, 'Paused Music.'); assert.deepEqual(twins.media.pressed, [{ app: 'music', action: 'pause' }], 'pressed once'); assert.deepEqual(a.said, ['Paused Music.']); assert.equal(pendingMacCommand('s-1'), null, 'nothing to answer');
  assert.deepEqual(a.routes.map(r => bare(r.macCommand)), [{ kind: 'media', outcome: 'done', by: 'command-read' }]); assert.match(String(a.routes[0]!.reason), /A Mac command \(media\), read on this Mac/);
  assert.deepEqual(dispatchLog().map(e => [e.id, e.status, e.requestedBy]), [[MEDIA_CAPABILITY, 'ran', 'owner-intent']]);
  // each of the four presses, and the other two apps
  for (const [cmd, said] of [[{ kind: 'media', app: 'tv', action: 'play' }, 'Playing in TV.'], [{ kind: 'media', app: 'spotify', action: 'next' }, 'Next one in Spotify.'], [{ kind: 'media', app: 'music', action: 'previous' }, 'Back one in Music.']] as Array<[MacCommand, string]>) assert.equal(await runMacCommand(cmd, ctx().c), said);
  assert.deepEqual(twins.media.pressed.slice(1), [{ app: 'tv', action: 'play' }, { app: 'spotify', action: 'next' }, { app: 'music', action: 'previous' }]);
  // an app by its name; a name that is not unique is asked about, never guessed; one that is not there is said
  assert.equal(await runMacCommand({ kind: 'open_app', name: 'logic pro' }, ctx().c), 'Logic Pro is open.'); assert.deepEqual(twins.apps.opened, ['Logic Pro']);
  const which = await runMacCommand({ kind: 'open_app', name: 'S' }, ctx().c); assert.match(which, /^Which one: /); assert.match(which, /Safari/); assert.equal(twins.apps.opened.length, 1, 'ambiguous opens nothing');
  const none = ctx(); const missing = await runMacCommand({ kind: 'open_app', name: 'Zither Studio' }, none.c); assert.match(missing, /^Open Zither Studio didn't happen: /); assert.equal(none.routes[0]!.macCommand.outcome, 'failed'); assert.equal(twins.apps.opened.length, 1);
});

fresh(['media-denied']);
await provesAsync({ ...C, id: 'v6887.s4.h2.a_refused_or_denied_run_is_said_and_never_claimed', sourceRef: 'mac/commands.ts runMacCommand (run.status !== ran); confirmation bound to exact arguments' }, async () => {
  setCapabilityAsksFirst(MEDIA_CAPABILITY, false); resetDispatcherForTests(); setDispatchInputsForTests(inputs);
  const d = ctx(), line = await runMacCommand(PAUSE_MUSIC, d.c);
  assert.match(line, /^Pause in Music didn't happen: macOS has not allowed LocAI Senses to control music/); assert.doesNotMatch(line, /Paused/); assert.deepEqual(twins.media.pressed, []); assert.equal(d.routes[0]!.macCommand.outcome, 'failed');
  // the capability switched off: refused before it reaches the Mac
  fresh(); const { setCapabilitySwitch } = await import('../../src/utils/tai/shortcutPrefs'); setCapabilitySwitch(APP_OPEN_CAPABILITY, false); setCapabilityAsksFirst(APP_OPEN_CAPABILITY, false); resetDispatcherForTests(); setDispatchInputsForTests(inputs);
  const off = ctx(), said = await runMacCommand(OPEN_MUSIC, off.c); assert.match(said, /didn't happen: .*switched off/); assert.equal(nativeCalls.length, 0); assert.equal(off.routes[0]!.macCommand.outcome, 'refused');
  // a confirmation given for one command cannot run another
  fresh(); asking(); const stolen = confirmCapabilityRun(APP_OPEN_CAPABILITY, { name: 'Music' });
  const other = ctx(), r = await runMacCommand({ kind: 'open_app', name: 'Notes' }, other.c, 'owner-intent', {}, stolen);
  assert.deepEqual(twins.apps.opened, [], 'the token is bound to the exact arguments it was given for'); assert.doesNotMatch(r, /is open/); assert.notEqual(other.routes[0]!.macCommand.outcome, 'done');
  // a stopped turn throws, it does not say
  fresh(); setCapabilityAsksFirst(APP_OPEN_CAPABILITY, false); resetDispatcherForTests(); setDispatchInputsForTests(inputs);
  const stop = new AbortController(), s = ctx(); (s.c as { signal?: AbortSignal }).signal = stop.signal; stop.abort();
  await assert.rejects(runMacCommand(OPEN_MUSIC, s.c), /Stopped/); assert.deepEqual(s.said, [], 'a stopped turn says nothing');
});

fresh();
await provesAsync({ ...C, id: 'v6887.s4.h12.she_opens_and_presses_only_the_ledger_refuses_the_rest', sourceRef: 'consent.mjs capabilityFor (apps, media); fixture-senses.mjs apps and media twins' }, async () => {
  for (const op of ['open', 'find', 'openURL', 'browsers']) assert.equal(capabilityFor('apps', op), null, `apps ${op} needs nothing from the ledger (the pill is the choice)`);
  for (const op of ['quit', 'hide', 'close', 'terminate', 'kill']) assert.match(String((capabilityFor('apps', op) as { refuse: string }).refuse), /no governed operation/, `apps ${op} is refused`);
  for (const op of ['control', 'play']) assert.equal(capabilityFor('media', op), null, `media ${op} needs nothing from the ledger`); for (const op of ['volume', 'eject', 'script', 'run']) assert.ok((capabilityFor('media', op) as { refuse: string }).refuse, `media ${op} is refused`);
  const twinRefuses = (module: 'apps' | 'media', call: { op: string; args: Record<string, unknown> }) => new Promise<string>(resolve => (twins[module] as never as { invoke(c: unknown): void }).invoke({ ...call, finish: () => resolve('ran'), fail: (code: string) => resolve(code) }));
  const r = await Promise.all([twinRefuses('apps', { op: 'quit', args: { name: 'Music' } }), twinRefuses('apps', { op: 'open', args: { name: '../../System/Applications/Music' } }), twinRefuses('media', { op: 'control', args: { app: 'music', action: 'stop' } }), twinRefuses('media', { op: 'control', args: { app: 'finder', action: 'play' } })]);
  assert.deepEqual(r, ['unknown-op', 'invalid', 'invalid', 'invalid'], 'the twin has its own refusal for quit (an operation the module lacks, never finished; the ledger refuses it at the launcher), and for no path, no other app, no other action');
});
proves({ ...C, id: 'v6887.s4.h12.names_are_cleaned_and_each_command_has_its_own_question_and_line', sourceRef: 'mac/macCommand.ts cleanAppName; mac/commands.ts commandCall, doneLine' }, () => {
  assert.equal(cleanAppName('  Logic   Pro.app '), 'Logic Pro'); assert.equal(cleanAppName('Music'), 'Music'); assert.equal(cleanAppName(''), null); assert.equal(cleanAppName(null), null); assert.equal(cleanAppName(7), null);
  assert.equal(cleanAppName('/Applications/Music'), null, 'no path'); assert.equal(cleanAppName('a\\b'), null); assert.equal(cleanAppName('x'.repeat(81)), null, 'at most 80 characters'); assert.equal(cleanAppName('x'.repeat(80))!.length, 80);
  assert.deepEqual(commandCall(OPEN_MUSIC), { id: APP_OPEN_CAPABILITY, args: { name: 'Music' }, asked: 'Open Music?', what: 'Open Music' });
  assert.deepEqual([commandCall({ kind: 'media', app: 'tv', action: 'next' }).asked, commandCall({ kind: 'media', app: 'spotify', action: 'previous' }).asked, commandCall({ kind: 'media', app: 'music', action: 'play' }).asked], ['Skip to the next one in TV?', 'Go back to the previous one in Spotify?', 'Play in Music?']);
  assert.equal(doneLine(OPEN_MUSIC, null), 'Music is open.'); assert.equal(doneLine(OPEN_MUSIC, { app: 'Music Box' }), 'Music Box is open.');
  assert.equal(doneLine(OPEN_MUSIC, { ambiguous: true, names: ['A', 'B', 'C', 'D', 'E'] }), 'Which one: A, or B, or C, or D?', 'at most four are offered');
});

/* ── H3: his shortcuts as a tool, and every run asked ── */
fresh();
const ONE = ['web', 'calendar', 'reminders_timers', 'mac_hands', 'memory', 'errand', 'wait'];
const macOf = (list: TurnTool[]) => list.find(t => t.function.name === 'mac_hands')!;
const shortcutEnum = (list: TurnTool[]): string[] => [...((macOf(list).function.parameters.properties as Record<string, { enum?: readonly string[] }>).shortcut?.enum ?? [])];
await provesAsync({ ...C, id: 'v6887.s4.h3.shortcuts_for_tools_are_his_approved_present_switched_on_non_file_ones_and_the_tool_names_them_with_his_choice', sourceRef: 'senses/shortcuts.ts shortcutsForTools; turn/tools.ts spineTools, TOOL_ACT' }, async () => {
  assert.ok(!offeredActions(spineTools({ shortcuts: [] }), 'mac_hands').includes('shortcut'), 'no shortcut, no shortcut action');
  assert.deepEqual(spineTools().map(t => t.function.name), ONE, 'without shortcuts: the one list');
  assert.deepEqual([...offeredActions(spineTools(), 'mac_hands')], ['open_app', 'media', 'browser', 'read_window', 'type_text', 'press'], 'her Mac commands, reading a window, typing and pressing');
  assert.deepEqual([...offeredActions(spineTools(), 'reminders_timers')], ['set_timer', 'cancel_timer', 'time_left', 'add_reminder']);
  recordShortcutListing(['Yurt Lights On', 'Yurt Lights Off', 'Untrusted One', 'Takes A File', 'Switched Off', 'TAI Cloud', 'Went Missing'], false, 1);
  for (const n of ['Yurt Lights On', 'Takes A File', 'Switched Off', 'TAI Cloud', 'Went Missing']) setShortcutApproval(n, 'free'); setShortcutApproval('Yurt Lights Off', 'ask');
  setShortcutToolCard('Takes A File', { input: 'file', output: 'nothing', effect: 'read', at: 1 }); setShortcutSwitch('Switched Off', false);
  // Rewritten in v6.8.8.7 s5 (F8, rule 19): his "Run freely" shows as free only for a shortcut whose tool card says it looks up or creates; one with no card asks (it was listed as he chose it).
  setShortcutToolCard('Yurt Lights On', { input: 'none', output: 'nothing', effect: 'create' });
  recordShortcutListing(['Yurt Lights On', 'Yurt Lights Off', 'Untrusted One', 'Takes A File', 'Switched Off', 'TAI Cloud'], false, 2);   // Went Missing is no longer in the folder
  assert.deepEqual(shortcutsForTools(), [{ name: 'Yurt Lights On', approval: 'free' }, { name: 'Yurt Lights Off', approval: 'ask' }], 'approved, present, on, not file input, not one of her lanes; with his choice');
  setShortcutToolCard('Yurt Lights On', null); assert.deepEqual(shortcutsForTools().map(x => [x.name, x.approval]), [['Yurt Lights On', 'ask'], ['Yurt Lights Off', 'ask']], 'his "Run freely" with no tool card is listed as ask first (it still asks every time)'); setShortcutToolCard('Yurt Lights On', { input: 'none', output: 'nothing', effect: 'send' }); assert.equal(shortcutsForTools()[0]!.approval, 'ask', 'a card that sends asks too'); setShortcutToolCard('Yurt Lights On', { input: 'none', output: 'nothing', effect: 'create' });
  // v6.9.1 s1 (rule 19): the one list names the shortcuts; which of them ask first is not written for the model (LocAI still asks: the test below).
  const list = spineTools({ shortcuts: shortcutsForTools() });
  assert.deepEqual(shortcutEnum(list), ['Yurt Lights On', 'Yurt Lights Off'], 'exactly the offered ones, by their exact names');
  assert.match(macOf(list).function.description, /shortcut: run one of his approved shortcuts when what he asks for is what it does|shortcut: run one of .+ approved shortcuts/);
  assert.deepEqual([...macOf(list).function.parameters.required], ['action']);
  for (const hidden of ['Untrusted One', 'Takes A File', 'Switched Off', 'TAI Cloud', 'Went Missing']) assert.ok(!JSON.stringify(list).includes(hidden), `${hidden} is not offered`);
  assert.deepEqual(list.map(t => t.function.name), ONE); assert.ok(offeredActions(list, 'mac_hands').includes('shortcut'));
  assert.equal(operationOf('mac_hands', { action: 'shortcut', shortcut: 'Yurt Lights On' }).operation, 'run_shortcut');
  for (const t of ['open_app', 'control_media', 'run_shortcut']) assert.equal(TOOL_ACT[t], 'command', `${t} is a command, not an answer`);
  assert.match(macOf(list).function.description, /never to quit or close one/, 'the tool says she never quits');
});

await provesAsync({ ...C, id: 'v6887.s4.h3.twenty_shortcuts_keep_the_tool_list_inside_the_launchers_bound', sourceRef: 'turn/tools.ts spineTools (20 shortcuts named); scripts/locai-pcc-service.mjs MAX_TOOLS, MAX_TOOLS_CHARS' }, async () => {
  assert.equal(MAX_TOOLS, 26, 'v6.8.8.11 s4 Gate C: recall_past joins the longest list there is (was 24, 19, 18, 16, 13)'); assert.equal(MAX_TOOLS_CHARS, 16384);
  const many = Array.from({ length: 30 }, (_, i) => ({ name: `Scene ${String(i).padStart(2, '0')}` }));
  const list = spineTools({ shortcuts: many }), json = JSON.stringify(list);
  assert.deepEqual(list.map(t => t.function.name), ONE, 'one list, however many shortcuts'); assert.ok(list.length <= MAX_TOOLS, 'no more tools than the launcher passes on'); assert.ok(json.length <= MAX_TOOLS_CHARS, `${json.length} characters, under ${MAX_TOOLS_CHARS}, or the launcher drops every tool`);
  const names = shortcutEnum(list); assert.ok(names.includes('Scene 19'), 'twenty are named'); assert.ok(!names.includes('Scene 20'), 'the twenty-first is not');
  // 255 characters is the longest name his shortcut list keeps (shortcutPrefs.ts); everything else switched on beside them.
  const wide = spineTools({ shortcuts: Array.from({ length: 20 }, (_, i) => ({ name: `${'W'.repeat(253)}${String(i).padStart(2, '0')}` })), vision: true, desktop: ['finder', 'browser_tab', 'clipboard'], document: true, code: true, webErrands: true });
  assert.ok(JSON.stringify(wide).length <= MAX_TOOLS_CHARS, `even twenty of the longest names fit (${JSON.stringify(wide).length})`);
});

fresh();
await provesAsync({ ...C, id: 'v6887.s4.h3.a_named_shortcut_asks_first_through_the_existing_path_even_when_he_runs_it_freely', sourceRef: 'ownerShortcuts.ts askShortcutRun (pendingAsk); mac/commands.ts runMacCommand kind shortcut' }, async () => {
  recordShortcutListing(['Yurt Lights On', 'Morning Mode'], false, 1); setShortcutApproval('Yurt Lights On', 'free'); setShortcutApproval('Morning Mode', 'ask');
  const a = ctx(); const line = askShortcutRun('yurt lights on', 'dim to half', a.c);
  assert.equal(line, 'Run Yurt Lights On with “dim to half”? Say yes, or tap Run.', 'the exact name, the exact input'); assert.equal(pendingShortcutQuestion('s-1'), 'Yurt Lights On', 'the existing Ask-first question is set');
  assert.equal(askShortcutRun('Morning Mode', null, ctx('s-2').c), 'Run Morning Mode with no input? Say yes, or tap Run.'); assert.equal(pendingShortcutQuestion('s-2'), 'Morning Mode');
  const none = askShortcutRun('Rm -rf', null, ctx('s-3').c); assert.match(none, /^I don’t have an approved shortcut called Rm -rf\.$/); assert.equal(pendingShortcutQuestion('s-3'), null, 'an unknown name sets no question');
  // through the one place: she asks, LocAI says it, nothing ran
  const b = ctx('s-4'); const said = await runMacCommand({ kind: 'shortcut', name: 'Morning Mode', input: 'go' }, b.c, 'conductor');
  assert.equal(said, 'Run Morning Mode with “go”? Say yes, or tap Run.'); assert.equal(pendingShortcutQuestion('s-4'), 'Morning Mode'); assert.equal(nativeCalls.length, 0, 'nothing ran');
  assert.deepEqual(b.routes.map(r => bare(r.macCommand)), [{ kind: 'shortcut', outcome: 'asked', by: 'deep-brain' }], 'the route says the deep brain\'s tool named it'); assert.match(String(b.routes[0]!.reason), /the deep brain's tool/);
  assert.equal(dispatchLog().length, 0, 'the dispatcher ran nothing: the existing path runs it on his yes');
});

/* ── H4: the calendars he leaves out ── */
const dispatchRead = (ledger: ReturnType<typeof createConsentLedger>, op: string, args: Record<string, unknown>) => new Promise<{ ok: boolean; events?: Array<{ title: string; calendar: string }>; calendars?: Array<{ id: string; name: string; account: string }>; error?: string; code?: string; sent: Record<string, unknown> }>(resolve => {
  const a = ledger.authorize('calendar', op, args, null, {});
  if (!a.ok) return resolve({ ok: false, error: a.error, code: a.code, sent: {} });
  a.consume();
  (twins.calendar as never as { invoke(c: unknown): void }).invoke({ op, args: a.args, finish: (v: Record<string, never>) => resolve({ ok: true, ...(v as object), sent: a.args }), fail: (code: string, msg: string) => resolve({ ok: false, error: msg, code, sent: a.args }) });
});
await provesAsync({ ...C, id: 'v6887.s4.h4.the_ledger_always_adds_his_left_out_calendars_and_the_twin_never_returns_their_events', sourceRef: 'consent.mjs calendar-read excludes, authorize (excludeLists); fixture-senses.mjs calendar twin (calendars, upcoming excludeLists)' }, async () => {
  fresh(); const ledger = createConsentLedger({ selfRoot: mkdtempSync(join(tmpdir(), 'locai-hands-')), write: false });
  const range = { start: new Date(T0).toISOString(), end: new Date(T0 + 30 * 86400000).toISOString(), limit: 20 };
  assert.equal((await dispatchRead(ledger, 'requestAccess', {})).ok, true, 'macOS access (the twin\'s) is a separate thing from his consent');
  assert.equal((await dispatchRead(ledger, 'upcoming', range)).ok, false, 'not switched on: refused');
  // `calendars` (names, no event) needs no consent, and the twin answers with id, name and account
  const names = await dispatchRead(ledger, 'calendars', {}); assert.equal(names.ok, true, 'names only: no consent'); assert.deepEqual(names.calendars!.map(c => [c.id, c.name, c.account]), FIXTURE_CALENDARS.map(c => [...c]));
  ledger.arm('calendar-read', { standing: true });
  const all = await dispatchRead(ledger, 'upcoming', range); assert.deepEqual(all.sent.excludeLists, [], 'nothing left out: nothing added'); assert.deepEqual(all.events!.map(e => e.calendar).sort(), ['Home', 'Studio', 'Studio', 'Travel'], 'all calendars are read by default');
  ledger.arm('calendar-read', { standing: true, exclude: ['cal-travel', 'cal-home'] });
  assert.deepEqual(ledger.state().find((x: { id: string }) => x.id === 'calendar-read').exclude, ['cal-travel', 'cal-home'], 'the ledger holds what he left out');
  const some = await dispatchRead(ledger, 'upcoming', range); assert.deepEqual(some.sent.excludeLists, ['cal-travel', 'cal-home'], 'the ledger adds them to the read'); assert.deepEqual(some.events!.map(e => e.calendar), ['Studio', 'Studio'], 'a left-out calendar\'s events never come back');
  // a caller cannot read around it: asking for less excluded changes nothing, asking for more adds
  const sneaky = await dispatchRead(ledger, 'upcoming', { ...range, excludeLists: [] }); assert.deepEqual(sneaky.sent.excludeLists, ['cal-travel', 'cal-home']); assert.ok(sneaky.events!.every(e => e.calendar === 'Studio'));
  const more = await dispatchRead(ledger, 'upcoming', { ...range, excludeLists: ['cal-studio'] }); assert.deepEqual([...(more.sent.excludeLists as string[])].sort(), ['cal-home', 'cal-studio', 'cal-travel']); assert.deepEqual(more.events, [], 'every calendar left out: nothing is read');
  // the plain (no range) read follows the same rule
  const plain = await dispatchRead(ledger, 'upcoming', { days: 14 }); assert.ok(plain.events!.every(e => e.calendar === 'Studio'));
  // turning it off reads nothing again
  ledger.disarm('calendar-read'); assert.equal((await dispatchRead(ledger, 'upcoming', range)).ok, false);
  // the fixture's calendars are the made-up three
  assert.deepEqual(FIXTURE_CALENDARS.map(c => c[1]), ['Studio', 'Home', 'Travel']); assert.ok(FIXTURE_APPS.includes('Music'));
});

finishEvidenceSuite('v6.8.8.7 s4 Gate H: her hands on the Mac (open an app, the media controls), his shortcuts as a tool, and the calendars he leaves out');

// v6.8.8.8 s4 (X1): the turn record now also carries `steps`; these older proofs compare the fields they always did.
function bare(m: unknown) { const { steps: _steps, ms: _ms, ...rest } = m as Record<string, unknown>; return rest; }   // v6.8.8.9 s6 (H6): the turn's time (ms) is a number, not a promise
