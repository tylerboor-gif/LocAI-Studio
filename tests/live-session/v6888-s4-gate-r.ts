// v6.8.8.8 session 4, Gate R (R2, R4, rule 22): the on-device command read, four ways behind one interface, and a command that finds no
// match goes on to the deep brain. Real router/commandRead.ts (readCommand for plain, fewer, tools and gated (s5 Gate F, rule 19: `three` is gone and its yes or no lives on in gated); commandTools, KIND_COVERS,
// triedLine, readingOf), router/router.ts (readCommandsFirst, createTypedRouter), mac/commands.ts runReadCommands through the real
// dispatcher and the REAL launcher (createTaiServices over a local http server, as v6888-s4-gate-w.ts does) to the fixture broker's
// stand-in Senses, the real createHybridBrain with stand-in seats, scripts/tai-native/apple-tool-limits.mjs and AppleToolCalls.swift
// (read as text). Stubbed: only the read's own answers (a scripted `ask` by schema name and a scripted `askTools`), the owner's answers
// and the seats. Made-up sentences, shortcut and browser names; a made-up clock; no model, no network beyond loopback. $0.
// Proves: R2 each of the four candidates reads the same made-up intents (an app, a pause, a named play, a 30-second timer, a cancel,
// time left, a page, a search in a named browser, an event, a reminder, a shortcut, two in his order, two of one kind, a sentence that is
// no command) to the same CommandRead commands, a sentence that is no command costs plain and fewer one question, gated one question
// (act false, no tools session) and tools no call; fewer's `open` reads an app, a page or a search; tools ignore unknown tool names and a third call, take
// shortcut only with shortcuts and read arguments by readingOf, and need askTools; every `decide` schema any candidate sends passes
// decideSchemaProblem and the tool declarations pass appleToolDeclsProblem with and without shortcuts and with many browsers;
// KIND_COVERS covers every name a candidate can answer with; the read stays off. Rule 22: the tool limits equal AppleToolCalls.swift's
// and its field kinds, appleTools.ts reads the same object, and the stand-in refuses with Swift's words what Swift refuses (a number
// field, an enum without choices, nine fields, a 201-character description, nine tools) and opens what commandTools builds. R4 an
// app or browser the Mac does not have is no match: nothing is said and `tried` is plain words; what ran before it is said; a refusal
// that is not a lack of a match is said and has no `tried`; the hybrid brain (deep-first and split) sends such a turn to the deep seat
// once with context.tried, after anything LocAI said, and a read that named something it could not make a command of does the same,
// and a read that named nothing gives the deep seat no `tried`.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { createServer } from 'node:http';
import { readFileSync, mkdtempSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { createTaiServices } from '../../scripts/locai-tai-services.mjs';
import { createActivityStore } from '../../scripts/tai-store/activity.mjs';
import { decideSchemaProblem } from '../../scripts/tai-native/apple-decide-kinds.mjs';
import { APPLE_TOOL_LIMITS, APPLE_TOOL_FIELD_KINDS, appleToolDeclsProblem } from '../../scripts/tai-native/apple-tool-limits.mjs';
import { APPLE_TOOL_LIMITS as APP_LIMITS } from '../../src/utils/tai/capabilities/appleTools';
import { COMMAND_READ_CANDIDATES, COMMAND_READ_KINDS, READ_KINDS, FEWER_KINDS, KIND_COVERS, LIVE_COMMAND_READ, TRIAL_COMMAND_READ, commandReadNow, commandTools, openReading, readCommand, readingOf, triedLine,
  type CommandAsk, type CommandAskTools, type CommandRead, type ReadChoices } from '../../src/utils/tai/router/commandRead';
import { readCommandsFirst, createTypedRouter, type Decide, type Facts } from '../../src/utils/tai/router/router';
import { setArrangementForRun, setDeepTrial } from '../../src/utils/tai/router/intents';
import { createHybridBrain } from '../../src/utils/tai/brains/hybridBrain';
import { qwenTurnNote } from '../../src/utils/tai/qwenResponder';
import { PERSONA_RECORD } from '../../src/utils/tai/personaRecord';
import type { MacCommand } from '../../src/utils/tai/mac/macCommand';
import { runReadCommands, resetMacCommandsForTests } from '../../src/utils/tai/mac/commands';
import { setNativeTransportForTests, nativeInvoke, nativeCapabilities, NativeCallError } from '../../src/utils/tai/nativeClient';
import { setTimersTransportForTests } from '../../src/utils/tai/standing/timers';
import { setDispatchInputsForTests, resetDispatcherForTests } from '../../src/utils/tai/capabilities/dispatch';
import { installCapabilityPhase2 } from '../../src/utils/tai/capabilities/phase2';
import { resetVerificationForTests } from '../../src/utils/tai/capabilities/verify';
import { resetActionStatesForTests } from '../../src/utils/tai/capabilities/actionState';
import { resetActionRecordsForTests } from '../../src/utils/tai/capabilities/actionRecords';
import { registerActionClaimTransport } from '../../src/utils/tai/capabilities/actionClaims';
import { resetPendingActivityForTests } from '../../src/utils/tai/capabilities/pendingActivity';
import type { ResolverInputs } from '../../src/utils/tai/capabilities/resolve';
import { CLOUD_PREF_DEFAULTS } from '../../src/utils/tai/cloudPrefs';
import { loadShortcutPrefs, resetShortcutPrefsForTests } from '../../src/utils/tai/shortcutPrefs';
import { resetOwnerShortcutsForTests } from '../../src/utils/tai/ownerShortcuts';
import { resetCalendarRequestsForTests } from '../../src/utils/tai/senses/calendarIntent';
import type { TaiResponder, TaiResponderContext } from '../../src/utils/tai/responder';
import { proves, provesAsync, finishEvidenceSuite } from '../support/evidence';

const C = { claim: undefined as never, evidence: 'production-behavior' as const };
type Values = Record<string, unknown>;
type Candidate = (typeof COMMAND_READ_CANDIDATES)[number];
const CANDIDATES = [...COMMAND_READ_CANDIDATES] as Candidate[];
const NOW = new Date(2031, 0, 6, 9, 0, 0);   // a made-up fixed Monday morning (never today)
const SHORTCUTS = ['Yurt Lights On', 'Morning Mode'], BROWSERS = ['Safari', 'Chrome', 'Firefox'];
const CHOICES: ReadChoices = { shortcuts: SHORTCUTS, browsers: BROWSERS };
const HIM = PERSONA_RECORD.boss.name;
const clock = () => { let t = 1000; return () => (t += 7); };   // a made-up clock: every reading of it moves 7 ms

/* ── R2: the same made-up intents, answered in each candidate's own words ── */
type Want = { kind: 'open_app' | 'media' | 'play' | 'timer' | 'shortcut' | 'browser' | 'calendar_event' | 'reminder'; v?: Values };
interface Intent { id: string; said: string; wants: Want[]; commands: MacCommand[] }
const INTENTS: Intent[] = [
  { id: 'open an app', said: 'A made-up request to open Notes.', wants: [{ kind: 'open_app', v: { name: 'Notes' } }], commands: [{ kind: 'open_app', name: 'Notes' }] },
  { id: 'a pause', said: 'A made-up request to pause.', wants: [{ kind: 'media', v: { action: 'pause', app: 'music' } }], commands: [{ kind: 'media', app: 'music', action: 'pause' }] },
  { id: 'a named play', said: 'A made-up request to play an album.', wants: [{ kind: 'play', v: { what: 'Paper Lanterns', what_is: 'album', app: 'music' } }], commands: [{ kind: 'play', app: 'music', what: 'Paper Lanterns', whatIs: 'album' }] },
  { id: 'a 30-second timer', said: 'A made-up request for a timer.', wants: [{ kind: 'timer', v: { action: 'set', amount: '30', unit: 'seconds' } }], commands: [{ kind: 'set_timer', ms: 30_000, amount: 30, unit: 'seconds', label: null }] },
  { id: 'a cancel', said: 'A made-up request to cancel the timer.', wants: [{ kind: 'timer', v: { action: 'cancel', unit: 'minutes' } }], commands: [{ kind: 'cancel_timer', label: null }] },
  { id: 'time left', said: 'A made-up question of how long is left.', wants: [{ kind: 'timer', v: { action: 'time_left', unit: 'minutes' } }], commands: [{ kind: 'time_left' }] },
  { id: 'a page', said: 'A made-up request to open a page.', wants: [{ kind: 'browser', v: { action: 'open', target: 'example.com', browser: 'default' } }], commands: [{ kind: 'browser', browser: null, action: 'open', target: 'example.com', engine: null }] },
  { id: 'a search in a named browser', said: 'A made-up request to search in Chrome.', wants: [{ kind: 'browser', v: { action: 'search', target: 'desk lamps', browser: 'Chrome' } }], commands: [{ kind: 'browser', browser: 'Chrome', action: 'search', target: 'desk lamps', engine: null }] },
  { id: 'an event', said: 'A made-up request to add dinner to the calendar.', wants: [{ kind: 'calendar_event' }], commands: [{ kind: 'add_event', said: 'A made-up request to add dinner to the calendar.' }] },
  { id: 'a reminder', said: 'A made-up request to be reminded.', wants: [{ kind: 'reminder' }], commands: [{ kind: 'add_reminder', said: 'A made-up request to be reminded.' }] },
  { id: 'a shortcut', said: 'A made-up request to run Morning Mode.', wants: [{ kind: 'shortcut', v: { shortcut: 'Morning Mode' } }], commands: [{ kind: 'shortcut', name: 'Morning Mode' }] },
  { id: 'two in his order', said: 'A made-up request to open Spotify then play.', wants: [{ kind: 'open_app', v: { name: 'Spotify' } }, { kind: 'media', v: { action: 'play', app: 'spotify' } }],
    commands: [{ kind: 'open_app', name: 'Spotify' }, { kind: 'media', app: 'spotify', action: 'play' }] },
  { id: 'two of one kind', said: 'A made-up request to open Maps and Photos.', wants: [{ kind: 'open_app', v: { name: 'Maps' } }, { kind: 'open_app', v: { name: 'Photos' } }], commands: [{ kind: 'open_app', name: 'Maps' }, { kind: 'open_app', name: 'Photos' }] },
  { id: 'not a command', said: 'A made-up remark about the weather.', wants: [], commands: [] },
];
const SCHEMA_KIND: Record<string, Want['kind'] | 'open'> = { TaiAppCommand: 'open_app', TaiMediaCommand: 'media', TaiPlayCommand: 'play', TaiTimerCommand: 'timer', TaiShortcutCommand: 'shortcut', TaiBrowserCommand: 'browser', TaiOpenCommand: 'open' };
const TOOL_OF: Record<Want['kind'], string> = { open_app: 'open', media: 'media', play: 'play', timer: 'timer', shortcut: 'shortcut', browser: 'open', calendar_event: 'add', reminder: 'add' };   // s5 F6: five tools; s6 D7: six (a control and a named play are two)
/** What a candidate names a kind (fewer: opening an app, a page or a search is `open`; tools: the tool's name). */
const nameOf = (cand: Candidate, w: Want) => (cand === 'fewer' && (w.kind === 'open_app' || w.kind === 'browser') ? 'open' : cand === 'tools' || cand === 'gated' || cand === 'agreed' ? TOOL_OF[w.kind] : w.kind);
const openValues = (w: Want): Values => (w.kind === 'open_app' ? { which: 'app', target: w.v!.name, browser: 'default' } : { which: w.v!.action === 'open' ? 'page' : 'search', target: w.v!.target, browser: w.v!.browser, ...(w.v!.engine ? { engine: w.v!.engine } : {}) });
/** A tool call's arguments for a want (open: an app, a page or a search; add: an event or a reminder; the rest: the kind's own fields). */
const toolArgs = (w: Want): Values => (w.kind === 'open_app' || w.kind === 'browser' ? openValues(w) : w.kind === 'calendar_event' ? { what: 'event' } : w.kind === 'reminder' ? { what: 'reminder' } : (w.v ?? {}));
/** The scripted asker for one intent and one candidate, answering by the question's schema name (what a perfect read answers); logs every question. */
function scriptedAsk(cand: Candidate, it: Intent) {
  const log: Array<{ name: string; instructions: string; schema: { name: string; fields: readonly unknown[] } }> = [];
  const names = it.wants.map(w => nameOf(cand, w)), same = names.length === 2 && names[0] === names[1];
  const ask: CommandAsk = async (instructions, schema) => {
    log.push({ name: schema.name, instructions, schema });
    if (schema.name === 'TaiMacCommandAct') return { values: { act: it.wants.length > 0 }, ms: 3 };
    if (schema.name === 'TaiMacCommandTalk') return { values: { talk: it.wants.length === 0 }, ms: 3 };   // s6 G3: agreed's second opinion
    if (schema.name === 'TaiMacCommandKind') return { values: { first: names[0] ?? 'none', then: names[1] ?? 'none' }, ms: 3 };
    const kind = SCHEMA_KIND[schema.name], second = /answer about the second one/.test(instructions);
    const w = same ? it.wants[second ? 1 : 0] : it.wants.find(x => (cand === 'fewer' && kind === 'open' ? nameOf(cand, x) === 'open' : x.kind === kind));
    return { values: w ? (kind === 'open' ? openValues(w) : (w.v ?? {})) : {}, ms: 3 };
  };
  return { ask, log, names: () => log.map(x => x.name) };
}
/** The scripted tool route for one intent: the calls Apple's on-device model would make (a tool's arguments are its kind's own fields). */
function scriptedTools(it: Intent, o: { extra?: Array<{ name: string; arguments: Values }>; only?: Array<{ name: string; arguments: Values }> } = {}) {
  const seen: Array<{ instructions: string; tools: Array<{ name: string }>; required: boolean | undefined }> = [];
  const calls = o.only ?? [...(o.extra ?? []), ...it.wants.map(w => ({ name: TOOL_OF[w.kind], arguments: toolArgs(w) }))];
  const askTools: CommandAskTools = async (instructions, tools, _signal, opts) => { seen.push({ instructions, tools: [...tools], required: opts?.required }); return { calls, ms: 9, toolMode: opts?.required ? 'required' : 'not-asked' }; };
  return { askTools, seen };
}
const readWith = async (cand: Candidate, it: Intent, choices: ReadChoices = CHOICES) => {
  const s = scriptedAsk(cand, it), t = scriptedTools(it);
  const r = await readCommand(it.said, { candidate: cand, ask: s.ask, askTools: t.askTools, choices, now: clock() });
  return { r, s, t };
};

await provesAsync({ ...C, id: 'v6888.s4.r2.every_candidate_reads_the_same_intents_to_the_same_commands_in_his_order', sourceRef: 'router/commandRead.ts readCommand (plain, fewer, tools, gated) → CommandRead.commands' }, async () => {
  assert.deepEqual(CANDIDATES, ['plain', 'fewer', 'tools', 'gated', 'agreed'], 'five candidates (s6 G3: agreed); examples and three are gone (rule 19)');
  for (const cand of CANDIDATES) for (const it of INTENTS) {
    const { r } = await readWith(cand, it), tag = `${cand} / ${it.id}`;
    assert.deepEqual(r.commands, it.commands, `${tag}: the commands, in his order`); assert.equal(r.readings.length, it.commands.length, `${tag}: a reading for each`); assert.equal(r.tried, null, `${tag}: nothing named that could not be made`);
    const names = it.wants.map(w => nameOf(cand, w)); assert.equal(r.first, names[0] ?? 'none', `${tag}: what it named first, in the candidate's own words`); assert.equal(r.then, names[1] ?? 'none', `${tag}: and then`);
    assert.ok(Number.isFinite(r.firstMs) && Number.isFinite(r.ms) && r.ms >= r.firstMs, `${tag}: the times are numbers`);
  }
  // the sentence that is no command: plain and fewer ask one question (first none), gated one question (act false) and tools call nothing
  const stay = INTENTS.at(-1)!, asked = async (c: Candidate) => { const x = await readWith(c, stay); return { n: x.s.names(), tools: x.t.seen.length, r: x.r }; };
  const p = await asked('plain'), f = await asked('fewer'), th = await asked('gated'), tl = await asked('tools');
  assert.deepEqual([p.n, p.r.first], [['TaiMacCommandKind'], 'none'], 'plain: first none after one question'); assert.deepEqual([f.n, f.r.first], [['TaiMacCommandKind'], 'none'], 'fewer: first none after one question');
  assert.deepEqual([th.n, th.tools], [['TaiMacCommandAct'], 0], 'gated: act false, ONE question only and no tools session'); assert.equal(th.r.first, 'none'); assert.deepEqual(th.r.commands, []);
  assert.deepEqual([tl.n, tl.tools, tl.r.first, tl.r.commands], [[], 1, 'none', []], 'tools: one tool session, no call, no command');
  const ag = await asked('agreed'); assert.deepEqual([ag.n, ag.tools], [['TaiMacCommandAct', 'TaiMacCommandTalk'], 0], 'agreed (s6 G3): both yes-or-no questions, and no tools session'); assert.equal(ag.r.first, 'none'); assert.deepEqual(ag.r.commands, []);
  for (const x of [p, f, th, ag]) assert.equal(x.r.ms, x.r.firstMs, 'a sentence that is no command pays for its first question only'); assert.ok(tl.r.ms >= tl.r.firstMs && tl.r.ms - tl.r.firstMs <= 7, 'tools: its one session (the made-up clock moves 7 ms for each of its two readings)');
  // the questions each candidate asks for a command: plain two, gated the yes or no and then one tools session, fewer two (an app, a page or a search: first, then `open`), tools one session
  const open = INTENTS[0]!;
  assert.deepEqual((await readWith('plain', open)).s.names(), ['TaiMacCommandKind', 'TaiAppCommand']); { const g = await readWith('gated', open); assert.deepEqual([g.s.names(), g.t.seen.length, g.t.seen[0]!.required], [['TaiMacCommandAct'], 1, true], 'gated: the yes or no, then a tools session that must call'); const ag = await readWith('agreed', open); assert.deepEqual([ag.s.names(), ag.t.seen.length, ag.t.seen[0]!.required], [['TaiMacCommandAct', 'TaiMacCommandTalk'], 1, true], 'agreed: both yes-or-no questions, then a tools session that must call'); }
  assert.deepEqual((await readWith('fewer', open)).s.names(), ['TaiMacCommandKind', 'TaiOpenCommand']); const tw = await readWith('tools', open); assert.deepEqual([tw.s.names(), tw.t.seen.length], [[], 1]);
  assert.deepEqual((await readWith('plain', INTENTS.find(i => i.id === 'an event')!)).s.names(), ['TaiMacCommandKind'], 'an event has no question of its own'); assert.equal(tw.t.seen[0]!.required, undefined, 'tools: the session may call none (not the required mode)');
  assert.deepEqual((await readWith('plain', INTENTS.find(i => i.id === 'two of one kind')!)).s.names(), ['TaiMacCommandKind', 'TaiAppCommand', 'TaiAppCommand'], 'two of one kind: the first question, then each');
  const pair = await readWith('plain', INTENTS.find(i => i.id === 'two of one kind')!); assert.match(pair.s.log[1]!.instructions, /answer about the first one\./); assert.match(pair.s.log[2]!.instructions, /answer about the second one\./);
  // the instructions the tools session is opened with name no worked example and the tools offered are the app's
  assert.match(tw.t.seen[0]!.instructions, /call the tool for it/); assert.deepEqual(tw.t.seen[0]!.tools.map(x => x.name), commandTools(CHOICES).map(x => x.name));
});

await provesAsync({ ...C, id: 'v6888.s4.r2.fewers_open_reads_an_app_a_page_or_a_search_and_a_choice_it_cannot_use_is_no_command', sourceRef: 'router/commandRead.ts openQuestion, openReading, readCommand (fewer)' }, async () => {
  const via = (values: Values) => openReading(values, CHOICES);
  assert.deepEqual(via({ which: 'app', target: 'Notes', browser: 'default', engine: '' }), { kind: 'open_app', name: 'Notes' }, 'app → open_app');
  assert.deepEqual(via({ which: 'page', target: 'example.com', browser: 'default', engine: '' }), { kind: 'browser', browser: null, action: 'open', target: 'example.com', engine: null }, 'page → browser open');
  assert.deepEqual(via({ which: 'search', target: 'desk lamps', browser: 'Chrome', engine: 'DuckDuckGo' }), { kind: 'browser', browser: 'Chrome', action: 'search', target: 'desk lamps', engine: 'DuckDuckGo' }, 'search → browser search, in the browser and engine he named');
  assert.equal((via({ which: 'search', target: 'desk lamps', browser: 'Netscape', engine: '' }) as { browser: string | null }).browser, null, 'a browser not on his Mac reads as his default');
  for (const bad of [{ which: 'quit', target: 'Notes' }, { which: 'none' }, {}, null, undefined, { which: 'app', target: '  ' }, { which: 'page', target: '' }]) assert.equal(via(bad as never), null, `${JSON.stringify(bad)} is no reading`);
  // through the whole read: an app, a page and a search each give their command, the pair of an app then a search in his order
  const it = (wants: Want[], commands: MacCommand[]): Intent => ({ id: 'x', said: 'A made-up sentence.', wants, commands });
  const page = it([{ kind: 'browser', v: { action: 'open', target: 'example.com', browser: 'default' } }], [{ kind: 'browser', browser: null, action: 'open', target: 'example.com', engine: null }]);
  const search = it([{ kind: 'browser', v: { action: 'search', target: 'desk lamps', browser: 'Chrome' } }], [{ kind: 'browser', browser: 'Chrome', action: 'search', target: 'desk lamps', engine: null }]);
  const mixed = it([{ kind: 'open_app', v: { name: 'Notes' } }, search.wants[0]!], [{ kind: 'open_app', name: 'Notes' }, search.commands[0]!]);
  for (const x of [page, search, mixed]) { const { r, s } = await readWith('fewer', x); assert.deepEqual(r.commands, x.commands); assert.ok(s.names().every(n => n === 'TaiMacCommandKind' || n === 'TaiOpenCommand')); }
  assert.deepEqual((await readWith('fewer', mixed)).r.first, 'open'); assert.deepEqual((await readWith('fewer', mixed)).r.then, 'open', 'an app then a search: open, then open');
  // fewer's first question never names a kind it does not have, and `shortcut` only with shortcuts
  const odd = async (first: unknown, choices: ReadChoices = CHOICES) => readCommand('A made-up sentence.', { candidate: 'fewer', choices, now: clock(), ask: async (_i, schema) => ({ values: schema.name === 'TaiMacCommandKind' ? { first, then: 'none' } : { which: 'app', target: 'Notes' }, ms: 1 }) });
  assert.equal((await odd('open_app')).first, 'none', 'open_app is not one of fewer\'s kinds'); assert.equal((await odd('browser')).first, 'none'); assert.equal((await odd('shortcut', { browsers: BROWSERS })).first, 'none', 'a shortcut he cannot use is none'); assert.equal((await odd('open')).first, 'open');
});

await provesAsync({ ...C, id: 'v6888.s4.r2.the_tools_candidate_ignores_unknown_tools_and_a_third_call_takes_shortcut_only_with_shortcuts_reads_arguments_by_readingOf_and_needs_askTools', sourceRef: 'router/commandRead.ts readCommand (tools), TOOL_KIND, readingOf' }, async () => {
  const it = INTENTS[3]!, run = async (calls: Array<{ name: string; arguments: Values }>, choices: ReadChoices = CHOICES) => readCommand('A made-up sentence.', { candidate: 'tools', ask: async () => { throw new Error('tools ask no decide'); }, askTools: async () => ({ calls, ms: 5 }), choices, now: clock() });
  const t30 = { name: 'timer', arguments: { action: 'set', amount: '30', unit: 'seconds' } }, open = { name: 'open', arguments: { which: 'app', target: 'Notes', browser: 'default' } }, pause = { name: 'media', arguments: { action: 'pause', app: 'music' } };
  assert.deepEqual((await run([t30])).commands, it.commands, 'a timer call, its arguments read by readingOf');
  const a = await run([{ name: 'quit_app', arguments: { name: 'Music' } }, { name: 'rm_everything', arguments: {} }, { name: 'open_app', arguments: { name: 'Notes' } }, { name: 'browser', arguments: {} }, { name: 'add_event', arguments: {} }, open]); assert.deepEqual(a.commands, [{ kind: 'open_app', name: 'Notes' }], 'tools it was not given (quit_app, and the six tools gone in s5: open_app, browser, add_event) are ignored'); assert.equal(a.first, 'open');
  const only = await run([{ name: 'quit_app', arguments: {} }]); assert.deepEqual([only.commands, only.first, only.tried], [[], 'none', null], 'only unknown tools: no call');
  const proto = await run([{ name: 'toString', arguments: {} }, { name: 'constructor', arguments: {} }, { name: '__proto__', arguments: {} }]); assert.deepEqual([proto.commands, proto.first], [[], 'none'], 'a tool name that is an object\'s own property is not a tool');
  const third = await run([open, pause, t30]); assert.deepEqual(third.commands, [{ kind: 'open_app', name: 'Notes' }, { kind: 'media', app: 'music', action: 'pause' }], 'a third call is ignored'); assert.deepEqual([third.first, third.then], ['open', 'media']);
  const sc = { name: 'shortcut', arguments: { shortcut: 'Morning Mode' } };
  assert.deepEqual((await run([sc])).commands, [{ kind: 'shortcut', name: 'Morning Mode' }], 'shortcut with his shortcuts'); assert.deepEqual((await run([sc], { browsers: BROWSERS })).commands, [], 'shortcut only with shortcuts');
  const withoutSc = await run([sc, open], { browsers: BROWSERS }); assert.deepEqual(withoutSc.commands, [{ kind: 'open_app', name: 'Notes' }], 'an ignored shortcut call leaves the next one');
  assert.deepEqual((await run([{ name: 'shortcut', arguments: { shortcut: 'Rm Everything' } }])).commands, [], 'a shortcut not in his list is no command');
  assert.deepEqual((await run([{ name: 'add', arguments: { what: 'event' } }])).commands, [{ kind: 'add_event', said: 'A made-up sentence.' }], 'an event: `add` with what event; the draft reads his words');
  assert.deepEqual((await run([{ name: 'add', arguments: { what: 'reminder' } }])).commands, [{ kind: 'add_reminder', said: 'A made-up sentence.' }]);
  for (const w of [{ what: 'meeting' }, {}, { what: 'none' }]) { const x = await run([{ name: 'add', arguments: w }]); assert.deepEqual([x.commands, x.first], [[], 'add'], `add with ${JSON.stringify(w)} is named and cannot be made`); assert.match(String(x.tried), /an event or a reminder to add/); }
  assert.deepEqual((await run([{ name: 'open', arguments: { which: 'search', target: 'desk lamps', browser: 'Chrome' } }])).commands, search('Chrome'), 'a search in a browser is one `open` call'); function search(b: string): MacCommand[] { return [{ kind: 'browser', browser: b, action: 'search', target: 'desk lamps', engine: null }]; }
  const bad = await run([{ name: 'timer', arguments: { action: 'set', amount: 'soon', unit: 'minutes' } }]); assert.deepEqual(bad.commands, [], 'arguments readingOf cannot use: no command'); assert.equal(bad.first, 'timer', 'it still named it'); assert.ok(bad.tried, 'and says what it tried');
  assert.deepEqual((await run([{ name: 'timer', arguments: undefined as never }])).commands, [], 'a call with no arguments is read as none'); assert.deepEqual((await run([{ name: 'open', arguments: { which: 'app', target: '/Applications/Music' } }])).commands, []);
  await assert.rejects(() => readCommand('A made-up sentence.', { candidate: 'tools', ask: async () => ({ values: {} }), choices: CHOICES }), /askTools/, 'tools without askTools throws');
  await assert.rejects(() => readCommand('A made-up sentence.', { candidate: 'tools', ask: async () => ({ values: {} }), askTools: async () => { throw new Error('the tools session failed'); }, choices: CHOICES }), /the tools session failed/, 'a failed session reaches the caller');
  for (const cand of ['plain', 'fewer'] as const) { const s = scriptedAsk(cand, it); const r = await readCommand(it.said, { candidate: cand, ask: s.ask, choices: CHOICES, now: clock() }); assert.deepEqual(r.commands, it.commands, `${cand} needs no askTools`); }
});

await provesAsync({ ...C, id: 'v6888.s4.r2.a_command_named_but_not_made_gives_tried_in_plain_words_and_a_stay_or_a_made_command_gives_none', sourceRef: 'router/commandRead.ts triedLine, settle (CommandRead.tried); router/router.ts readCommandsFirst' }, async () => {
  const unreadable: Intent = { id: 'a timer of no length', said: 'A made-up timer with no length.', wants: [{ kind: 'timer', v: { action: 'set', amount: 'soon', unit: 'minutes', label: '' } }], commands: [] };
  for (const cand of CANDIDATES) {
    const { r } = await readWith(cand, unreadable); assert.deepEqual(r.commands, [], `${cand}: no command`); assert.equal(r.first, nameOf(cand, unreadable.wants[0]!), `${cand}: it named a timer`);
    assert.match(String(r.tried), /a timer/, `${cand}: tried names what was named`); assert.match(String(r.tried), new RegExp(`read ${HIM}'s message`)); assert.match(String(r.tried), /Nothing was done for it\./); assert.match(String(r.tried), /Do what he asked with your tools if you can/);
    const stay = await readWith(cand, INTENTS.at(-1)!); assert.equal(stay.r.tried, null, `${cand}: a sentence that is no command names nothing`); const ok = await readWith(cand, INTENTS[0]!); assert.equal(ok.r.tried, null, `${cand}: a command made has none`);
  }
  const noName: Intent = { id: 'an app with no name', said: 'x', wants: [{ kind: 'open_app', v: { name: '  ' } }], commands: [] }; assert.match(String((await readWith('plain', noName)).r.tried), /opening an app/);
  const twoOfTwo: Intent = { id: 'one of two cannot be read', said: 'x', wants: [{ kind: 'open_app', v: { name: 'Notes' } }, { kind: 'timer', v: { action: 'set', amount: '', unit: 'minutes' } }], commands: [] };
  const pair = (await readWith('plain', twoOfTwo)).r; assert.deepEqual(pair.commands, [], 'a pair is all of what he named or none'); assert.match(String(pair.tried), /a timer/); assert.doesNotMatch(String(pair.tried), /opening an app/, 'only what could not be made is named');
  assert.equal(triedLine(['timer'], [null], 'x')?.includes('a timer'), true); assert.equal(triedLine(['open_app'], [{ kind: 'open_app', name: 'Notes' }], 'x'), null, 'everything made: none'); assert.equal(triedLine([], [], 'x'), null, 'nothing named: none');
  assert.match(String(triedLine(['open'], [null], 'x')), /opening an app, a page or a search/, 'fewer\'s own word'); assert.match(String(triedLine(['calendar_event'], [null], '')), /an event to add/, 'an event with no words has no command'); assert.match(String(triedLine(['add'], [null], '')), /an event or a reminder to add/, 'the add tool\'s own words'); assert.match(String(triedLine(['mystery'], [null], 'x')), /a Mac command/);
  // through the router's own readCommandsFirst: the read's `tried` is carried (null for a stay)
  const dep = (it: Intent) => ({ commandRead: () => 'plain' as const, ask: () => scriptedAsk('plain', it).ask, shortcutNames: () => SHORTCUTS, browserNames: () => BROWSERS, appFound: () => true, timersRunning: () => 1, kinds: () => READ_KINDS, now: clock() });   // s6: G4's facts and G6's kinds are given
  const viaRouter = await readCommandsFirst(unreadable.said, undefined, dep(unreadable)); assert.deepEqual(viaRouter?.commands, []); assert.match(String(viaRouter?.tried), /a timer/); assert.equal(viaRouter?.way, 'plain');
  const viaStay = await readCommandsFirst('x', undefined, dep(INTENTS.at(-1)!)); assert.equal(viaStay?.tried, null); const viaOk = await readCommandsFirst('x', undefined, dep(INTENTS[0]!)); assert.deepEqual([viaOk?.tried, viaOk?.commands.length], [null, 1]);
});

await provesAsync({ ...C, id: 'v6888.s4.r2.every_decide_schema_a_candidate_sends_passes_decideSchemaProblem_and_every_tool_declaration_passes_appleToolDeclsProblem', sourceRef: 'router/commandRead.ts (every question), commandTools; apple-decide-kinds.mjs decideSchemaProblem; apple-tool-limits.mjs appleToolDeclsProblem' }, async () => {
  {
    const MANY = Array.from({ length: 40 }, (_, i) => `Browser ${i + 1}`), variants: Array<[string, ReadChoices]> = [['shortcuts and browsers', CHOICES], ['no shortcuts', { browsers: BROWSERS }], ['neither', {}], ['many browsers', { shortcuts: SHORTCUTS, browsers: MANY }]];
    let seen = 0; const names = new Set<string>();
    for (const [label, choices] of variants) for (const cand of CANDIDATES.filter(c => c !== 'tools')) for (const it of INTENTS.filter(i => label !== 'no shortcuts' && label !== 'neither' || i.id !== 'a shortcut')) {
      const s = scriptedAsk(cand, it), t = scriptedTools(it); await readCommand(it.said, { candidate: cand, ask: s.ask, askTools: t.askTools, choices, now: clock() });
      for (const q of s.log) { seen++; names.add(q.name); assert.equal(decideSchemaProblem(q.schema), null, `${cand} / ${it.id} / ${label}: ${q.name}: ${decideSchemaProblem(q.schema)}`); assert.ok(q.schema.fields.length <= 4, `${q.name}: at most four fields`); }
    }
    assert.ok(seen > 200); for (const n of ['TaiMacCommandKind', 'TaiMacCommandAct', 'TaiOpenCommand', 'TaiAppCommand', 'TaiMediaCommand', 'TaiPlayCommand', 'TaiTimerCommand', 'TaiShortcutCommand', 'TaiBrowserCommand']) assert.ok(names.has(n), `${n} was sent and checked`);
    for (const [label, choices] of variants) {
      const tools = commandTools(choices); assert.equal(appleToolDeclsProblem(tools), null, `commandTools (${label}): ${appleToolDeclsProblem(tools)}`);
      assert.equal(tools.length, (choices.shortcuts ?? []).length ? 6 : 5, `${label}: six tools (D7), five without his shortcuts`); assert.ok(tools.length <= APPLE_TOOL_LIMITS.maxTools); assert.equal(tools.some(t => t.name === 'shortcut'), (choices.shortcuts ?? []).length > 0);
      for (const t of tools) { assert.ok(t.description.length >= 1 && t.description.length <= APPLE_TOOL_LIMITS.maxDescriptionChars, t.name); assert.ok(t.fields.length <= APPLE_TOOL_LIMITS.maxFields); for (const f of t.fields) { assert.ok(APPLE_TOOL_FIELD_KINDS.includes(f.kind), `${t.name}.${f.name}: ${f.kind}`); assert.ok(f.description.length <= 200); if (f.kind === 'enum') assert.ok(f.choices!.length > 0); } }
      assert.deepEqual(tools.find(t => t.name === 'open')!.fields.find(f => f.name === 'browser')!.choices, ['default', ...(choices.browsers ?? [])], 'his browsers, however many');
    }
    assert.deepEqual(commandTools(CHOICES).map(t => t.name), ['open', 'media', 'play', 'timer', 'shortcut', 'add']);
    assert.deepEqual(commandTools(CHOICES).find(t => t.name === 'add')!.fields.map(f => [f.name, f.kind, f.choices]), [['what', 'enum', ['event', 'reminder']]], 'an event or a reminder: one enum argument');
  }
});

proves({ ...C, id: 'v6888.s4.r2.KIND_COVERS_covers_every_name_a_candidate_can_answer_with_and_the_read_stays_off', sourceRef: 'router/commandRead.ts KIND_COVERS, COMMAND_READ_KINDS, FEWER_KINDS, commandTools; LIVE_COMMAND_READ, TRIAL_COMMAND_READ, commandReadNow' }, () => {
  const sample = new Set(COMMAND_READ_KINDS.filter(k => k !== 'none'));
  const answers = [...COMMAND_READ_KINDS.filter(k => k !== 'none'), ...FEWER_KINDS.filter(k => k !== 'none'), ...commandTools(CHOICES).map(t => t.name)];
  for (const n of answers) { assert.ok(n in KIND_COVERS, `${n} is covered`); assert.ok(KIND_COVERS[n]!.length >= 1 && KIND_COVERS[n]!.every(k => sample.has(k)), `${n} covers kinds of the samples`); }
  assert.ok(!('none' in KIND_COVERS), 'none covers no kind'); assert.deepEqual([...KIND_COVERS.open!], ['open_app', 'browser'], 'open covers opening an app and a page or a search'); assert.deepEqual([...KIND_COVERS.add!], ['calendar_event', 'reminder'], 'add covers an event and a reminder'); assert.ok(!('add_event' in KIND_COVERS) && !('add_reminder' in KIND_COVERS), 'the two single tools are gone');
  for (const k of sample) assert.deepEqual([...KIND_COVERS[k]!], [k], `${k} covers itself`);
  // every kind of sample is covered by at least one name of every candidate
  const covered = (names: string[]) => new Set(names.flatMap(n => [...(KIND_COVERS[n] ?? [])]));
  for (const [cand, names] of [['plain', [...sample]], ['fewer', FEWER_KINDS.filter(k => k !== 'none')], ['tools', commandTools(CHOICES).map(t => t.name)], ['gated', commandTools(CHOICES).map(t => t.name)]] as Array<[string, string[]]>) assert.deepEqual([...covered(names)].sort(), [...sample].sort(), `${cand}: every kind of sample is reachable`);
  // the read stays off: nothing is live; his trial switch reads with plain; no trial, no read
  setDeepTrial(false); assert.equal(LIVE_COMMAND_READ, null); assert.equal(TRIAL_COMMAND_READ, 'plain'); assert.equal(commandReadNow(), null, 'off without the trial switch');
  setDeepTrial(true); try { assert.equal(commandReadNow(), 'plain'); } finally { setDeepTrial(false); } assert.equal(commandReadNow(), null);
});

await provesAsync({ ...C, id: 'v6888.s4.r2.readCommandsFirst_is_null_while_the_read_is_off', sourceRef: 'router/router.ts readCommandsFirst (commandReadNow)' }, async () => {
  setDeepTrial(false); assert.equal(await readCommandsFirst('A made-up sentence.', undefined, {}), null, 'off: not asked, nothing sent');
});

/* ── Rule 22: the tools route's limits, from one file ── */
const swiftSrc = readFileSync('scripts/tai-native/Senses/AppleToolCalls.swift', 'utf8');
proves({ ...C, id: 'v6888.s4.r2.the_tool_limits_equal_AppleToolCalls_swift_and_the_app_reads_the_same_object', sourceRef: 'scripts/tai-native/Senses/AppleToolCalls.swift AppleToolLimits, appleToolDecls ↔ apple-tool-limits.mjs ↔ capabilities/appleTools.ts' }, () => {
  const enumAt = swiftSrc.indexOf('enum AppleToolLimits'); assert.ok(enumAt >= 0, 'the Swift limits are there');
  const block = swiftSrc.slice(enumAt, swiftSrc.indexOf('}', enumAt));
  const limits = Object.fromEntries([...block.matchAll(/static let (\w+)\s*=\s*([\d_]+)/g)].map(m => [m[1]!, Number(m[2]!.replace(/_/g, ''))]));
  assert.deepEqual(limits, { ...APPLE_TOOL_LIMITS }, 'every limit Swift has equals the shared file\'s (and the shared file has no other)');
  const decls = swiftSrc.slice(swiftSrc.indexOf('func appleToolDecls'), swiftSrc.indexOf('func appleToolNameOK'));
  const kinds = /\[((?:\s*"[a-z]+"\s*,?)+)\]\.contains\(k\)/.exec(decls)?.[1]; assert.ok(kinds, 'the Swift guard lists the argument kinds');
  assert.deepEqual([...kinds!.matchAll(/"([a-z]+)"/g)].map(m => m[1]), [...APPLE_TOOL_FIELD_KINDS], 'Swift accepts exactly the shared list\'s kinds'); assert.deepEqual([...APPLE_TOOL_FIELD_KINDS], ['string', 'enum', 'boolean'], 'no number');
  for (const words of ['Every tool needs a unique snake_case name.', 'a description of 1–', 'at most', 'every argument needs a name and kind.', 'needs choices.', 'At most', 'tools must be a list.']) assert.ok(decls.includes(words), `Swift says "${words}"`);
  assert.equal(APP_LIMITS, APPLE_TOOL_LIMITS, 'appleTools.ts re-exports the same object, not a copy');
  assert.ok(Object.isFrozen(APPLE_TOOL_LIMITS)); assert.equal(APPLE_TOOL_LIMITS.maxFields, 8); assert.equal(APPLE_TOOL_LIMITS.maxTools, 8);
  // the shared check, in Swift's words
  const t = (fields: unknown[], over: Record<string, unknown> = {}) => ({ name: 'a_tool', description: 'Does a made-up thing.', fields, ...over });
  assert.equal(appleToolDeclsProblem(null), null); assert.equal(appleToolDeclsProblem([t([{ name: 'x', kind: 'string' }, { name: 'y', kind: 'boolean' }, { name: 'z', kind: 'enum', choices: ['a'] }])]), null);
  assert.equal(appleToolDeclsProblem('no'), 'tools must be a list.'); assert.equal(appleToolDeclsProblem([t([{ name: 'x', kind: 'number' }])]), 'Tool a_tool: every argument needs a name and kind.');
  assert.equal(appleToolDeclsProblem([t([{ name: 'x', kind: 'enum' }])]), 'Tool a_tool: enum argument x needs choices.'); assert.equal(appleToolDeclsProblem([t([{ name: 'X', kind: 'string' }])]), 'Tool a_tool: every argument needs a name and kind.', 'a field name is snake_case too');
  assert.equal(appleToolDeclsProblem([t(Array.from({ length: 9 }, (_, i) => ({ name: `f${i}`, kind: 'string' })))]), 'Tool a_tool: at most 8 arguments.'); assert.equal(appleToolDeclsProblem([t(Array.from({ length: 8 }, (_, i) => ({ name: `f${i}`, kind: 'string' })))]), null, 'eight is allowed');
  assert.equal(appleToolDeclsProblem([t([], { description: 'x'.repeat(201) })]), 'Tool a_tool: a description of 1–200 characters.'); assert.equal(appleToolDeclsProblem([t([], { description: 'x'.repeat(200) })]), null); assert.equal(appleToolDeclsProblem([t([], { description: '' })]), 'Tool a_tool: a description of 1–200 characters.');
  assert.equal(appleToolDeclsProblem(Array.from({ length: 9 }, (_, i) => t([], { name: `tool_${i}` }))), 'At most 8 tools.'); assert.equal(appleToolDeclsProblem([t([]), t([])]), 'Every tool needs a unique snake_case name.', 'a name twice'); assert.equal(appleToolDeclsProblem([t([], { name: 'Bad Name' })]), 'Every tool needs a unique snake_case name.');
});

/* ── the REAL launcher with the fixture broker (as v6888-s4-gate-w.ts realLauncher) ── */
async function realLauncher(behave = '') {
  const env: Record<string, string> = { LOCAI_TAI_NATIVE_FIXTURE: '1', ...(behave ? { LOCAI_TAI_NATIVE_FIXTURE_BEHAVE: behave } : {}) };
  const tai = createTaiServices({ selfRoot: process.cwd(), envValue: (k: string) => env[k], platform: 'linux' });
  const server = createServer(async (req, res) => { const url = new URL(req.url || '/', 'http://127.0.0.1'); const json = (c: number, b: unknown) => { if (!res.headersSent) res.writeHead(c, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(b)); }; if (!(await tai.handle(url, req, json, res))) json(404, {}); });
  server.keepAliveTimeout = 0; await new Promise<void>(r => server.listen(0, '127.0.0.1', () => r()));
  const port = (server.address() as { port: number }).port, log: string[] = [];
  const direct = (path: string, init?: RequestInit) => fetch(`http://127.0.0.1:${port}${path}`, init);
  setNativeTransportForTests((async (input: string, init?: RequestInit) => {
    const path = String(input).replace(/^\/launcher/, '');
    if (path === '/tai/native/invoke' && init?.body) { const b = JSON.parse(String(init.body)) as { module: string; op: string }; log.push(`${b.module}.${b.op}`); }
    return direct(path, init);
  }) as typeof fetch);
  setTimersTransportForTests(((input: string, init?: RequestInit) => direct(String(input).replace(/^\/launcher/, ''), init)) as typeof fetch);
  return { log, close: async () => { setNativeTransportForTests(null); setTimersTransportForTests(null); await tai.native.shutdown(); await new Promise<void>(r => server.close(() => r())); } };
}

const L = await realLauncher('media-denied');
try {
  const caps = await nativeCapabilities(true);

  /* ── Rule 22: the stand-in refuses with Swift's words what Swift refuses, and opens what commandTools builds ── */
  await provesAsync({ ...C, id: 'v6888.s4.r2.the_stand_in_refuses_with_swifts_words_what_swift_refuses_and_opens_what_commandTools_builds', sourceRef: 'fixture-broker.mjs appleModel open (toolDecls → appleToolDeclsProblem) through the real launcher /tai/native/invoke' }, async () => {
    const open = (tools: unknown, id: string) => nativeInvoke<{ opened: boolean; tools: string[] }>('senses', 'appleModel', 'open', { sessionId: id, instructions: 'Read a made-up sentence.', tools, toolDeadlineMs: 3000 });
    const refused = async (tools: unknown, id: string, words: string) => { await assert.rejects(open(tools, id), (e: unknown) => e instanceof NativeCallError && e.code === 'invalid' && e.message === words, `${id}: refused as invalid with ${words}`); };
    const one = (fields: unknown[], over: Record<string, unknown> = {}) => [{ name: 'a_tool', description: 'Does a made-up thing.', fields, ...over }];
    await refused(one([{ name: 'n', kind: 'number', description: 'A number.' }]), 'r22-number', 'Tool a_tool: every argument needs a name and kind.');
    await refused(one([{ name: 'e', kind: 'enum', description: 'An enum.' }]), 'r22-enum', 'Tool a_tool: enum argument e needs choices.');
    await refused(one([{ name: 'e', kind: 'enum', description: 'An enum.', choices: [] }]), 'r22-enum-empty', 'Tool a_tool: enum argument e needs choices.');
    await refused(one(Array.from({ length: 9 }, (_, i) => ({ name: `f${i}`, kind: 'string', description: 'x' }))), 'r22-nine-fields', 'Tool a_tool: at most 8 arguments.');
    await refused(one([], { description: 'x'.repeat(201) }), 'r22-long', 'Tool a_tool: a description of 1–200 characters.');
    await refused(Array.from({ length: 9 }, (_, i) => ({ name: `tool_${i}`, description: 'A made-up tool.', fields: [] })), 'r22-nine-tools', 'At most 8 tools.');
    await refused([{ name: 'Bad Name', description: 'A made-up tool.', fields: [] }], 'r22-name', 'Every tool needs a unique snake_case name.');
    // what the app builds is opened: with and without shortcuts, with many browsers
    for (const [label, choices] of [['shortcuts', CHOICES], ['none', {}], ['many browsers', { shortcuts: SHORTCUTS, browsers: Array.from({ length: 40 }, (_, i) => `Browser ${i + 1}`) }]] as Array<[string, ReadChoices]>) {
      const tools = commandTools(choices), o = await open(tools, `r22-ok-${label.replace(/ /g, '-')}`); assert.equal(o.result.opened, true, label); assert.deepEqual(o.result.tools, tools.map(t => t.name), `${label}: the stand-in took every tool`);
      await nativeInvoke('senses', 'appleModel', 'close', { sessionId: `r22-ok-${label.replace(/ /g, '-')}` });
    }
    const eight = Array.from({ length: 8 }, (_, i) => ({ name: `tool_${i}`, description: 'A made-up tool.', fields: [] })); const o8 = await open(eight, 'r22-eight'); assert.equal(o8.result.opened, true, 'eight tools are allowed'); await nativeInvoke('senses', 'appleModel', 'close', { sessionId: 'r22-eight' });
  });

  /* ── R4: runReadCommands through the real dispatcher and the real launcher ── */
  const activity = createActivityStore({ dir: mkdtempSync(join(tmpdir(), 'locai-gater-act-')) });
  let phase2Off: (() => void) | null = null;
  const inputs = (): ResolverInputs => ({ asOf: NOW.getTime(), native: caps as never, consent: { capabilities: [] as never[] }, shortcuts: loadShortcutPrefs(), cloud: { ...CLOUD_PREF_DEFAULTS }, reserved: {}, navigator: true });
  const fresh = () => { phase2Off?.(); registerActionClaimTransport(null); resetDispatcherForTests(); resetVerificationForTests();
    phase2Off = installCapabilityPhase2({ append: async e => activity.append(e), event: async (id, k, d) => activity.event(id, k, d), duplicate: async (c, k, w) => activity.duplicate(c, k, w), remember: async () => null, sleep: async () => {} });
    resetShortcutPrefsForTests(); resetActionRecordsForTests(); resetPendingActivityForTests(); resetActionStatesForTests(); resetMacCommandsForTests(); resetOwnerShortcutsForTests(); resetCalendarRequestsForTests(); setDispatchInputsForTests(inputs); L.log.length = 0; };
  const ctx = (turn: string) => { const routes: Array<Record<string, any>> = [], said: string[] = []; const c = { turnIndex: 1, currentTurnId: turn, sessionId: 's-r', onRoute: (r: Record<string, any>) => { routes.push(r); }, onText: (t: string) => { said.push(t); } } as unknown as TaiResponderContext; return { c, routes, said }; };
  const natives = () => L.log.filter(x => !x.startsWith('notify.') && !x.startsWith('appleModel.'));
  const readRun = async (cmds: MacCommand[], turn: string) => { const d = ctx(turn), out = await runReadCommands(cmds, d.c); return { ...out, said_: d.said, routes: d.routes }; };

  fresh();
  await provesAsync({ ...C, id: 'v6888.s4.r4.an_app_the_mac_does_not_have_is_no_match_nothing_is_said_and_tried_says_what_was_tried', sourceRef: 'mac/commands.ts runReadCommands, step (not-found → no-match) → dispatcher → /tai/native/invoke → apps.open (stand-in: not-found)' }, async () => {
    const r = await readRun([{ kind: 'open_app', name: 'Chrome and Google Projectors' }], 'r4-miss');
    assert.deepEqual(natives(), ['apps.open'], 'it reached the stand-in once'); assert.equal(r.said_.length, 0, 'onText was not called'); assert.equal(r.said, '', 'nothing said');
    assert.match(String(r.tried), /Chrome and Google Projectors/, 'tried says what was tried'); assert.match(String(r.tried), new RegExp(`${HIM} asked and could not`)); assert.match(String(r.tried), /Nothing was done for it\./); assert.match(String(r.tried), /Do what he asked with your tools if you can/);
    assert.ok(!r.said_.some(t => /didn't happen/.test(t)), 'no "didn\'t happen" line is said');
    // a browser the Mac does not have is the same
    fresh(); const b = await readRun([{ kind: 'browser', browser: 'Netscape', action: 'search', target: 'desk lamps', engine: null }], 'r4-browser');
    assert.equal(b.said_.length, 0); assert.equal(b.said, ''); assert.match(String(b.tried), /Netscape is not a browser on this Mac/); assert.deepEqual(natives(), ['apps.openURL']);
  });

  fresh();
  await provesAsync({ ...C, id: 'v6888.s4.r4.what_ran_before_a_miss_is_said_and_then_tried_follows', sourceRef: 'mac/commands.ts runReadCommands (done steps said; the miss is not)' }, async () => {
    const r = await readRun([{ kind: 'open_app', name: 'Notes' }, { kind: 'open_app', name: 'Nope App' }], 'r4-pair');
    assert.equal(r.said, 'Notes is open.', '"Notes is open." is said'); assert.deepEqual(r.said_, ['Notes is open.'], 'once, through onText'); assert.match(String(r.tried), /Nope App/); assert.doesNotMatch(String(r.tried), /Notes is open/, 'what was done is not in tried');
    assert.deepEqual(natives(), ['apps.open', 'apps.open'], 'both were tried');
    // the other order: the first misses, so the second is not run and tried says so
    fresh(); const m = await readRun([{ kind: 'open_app', name: 'Nope App' }, { kind: 'open_app', name: 'Notes' }], 'r4-pair-miss-first');
    assert.deepEqual([m.said, m.said_.length], ['', 0], 'nothing said'); assert.match(String(m.tried), /The next thing he asked was not done either\./); assert.deepEqual(natives(), ['apps.open'], 'the second never reached the Mac');
    // a lone miss that the first command did say: both made are said as ever
    fresh(); const ok = await readRun([{ kind: 'open_app', name: 'Notes' }, { kind: 'open_app', name: 'Music' }], 'r4-pair-ok'); assert.equal(ok.tried, null, 'no match, no tried'); assert.equal(ok.said, 'Notes is open. Music is open.'); assert.deepEqual(ok.said_, ['Notes is open. Music is open.']);
  });

  fresh();
  await provesAsync({ ...C, id: 'v6888.s4.r4.a_refusal_that_is_not_a_lack_of_a_match_is_said_by_locai_and_has_no_tried', sourceRef: 'mac/commands.ts runReadCommands (only not-found is no-match); stand-in media-denied; apps.openURL invalid' }, async () => {
    const denied = await readRun([{ kind: 'media', app: 'music', action: 'pause' }], 'r4-denied');
    assert.equal(denied.tried, null, 'a refusal is not a lack of a match'); assert.match(denied.said, /didn't happen/, 'LocAI says it'); assert.match(denied.said, /macOS has not allowed LocAI Senses to control music/); assert.deepEqual(denied.said_, [denied.said], 'said once'); assert.notEqual(denied.routes.at(-1)?.macCommand?.outcome, 'no-match');
    fresh(); const addr = await readRun([{ kind: 'browser', browser: null, action: 'open', target: 'ftp://files.example.com', engine: null }], 'r4-address');
    assert.equal(addr.tried, null, 'a refused address is no lack of a match either'); assert.ok(addr.said.length > 0, 'LocAI says what she did not do'); assert.deepEqual(addr.said_, [addr.said]);
    fresh(); const done = await readRun([{ kind: 'open_app', name: 'Music' }], 'r4-done'); assert.deepEqual([done.said, done.tried], ['Music is open.', null], 'a command that ran is said as runMacCommands says it');
  });
} finally { setDispatchInputsForTests(null); resetDispatcherForTests(); await L.close(); }

/* ── R4: the hybrid brain sends a command with no match to the deep seat ── */
const BASE = { intent: 'quick-fact', fast_lane_ok: true, needs_fresh_information: false, reasoning_depth: 'light', needs_frontier: false };
type Rig = ReturnType<typeof rigOf>;
interface Read { commands: MacCommand[]; ms: number; way: Candidate; firstMs: number; first: string; tried: string | null }
function rigOf(o: { first?: (text: string) => Promise<Read | null>; mac?: (cmds: readonly MacCommand[], c: TaiResponderContext) => Promise<{ said: string; tried: string | null }>; script?: Record<string, Values>; decide?: Values; commandRead?: boolean } = {}) {
  const order: string[] = [], batches: MacCommand[][] = [], qwenCtx: TaiResponderContext[] = [], appleCtx: TaiResponderContext[] = [];
  const decide: Decide = (async () => ({ values: o.decide ?? BASE, ms: 1 })) as unknown as Decide, facts: Facts = (async () => ({ values: { request: 'none' }, ms: 1 })) as Facts;
  const apple = { prepare: async () => {}, prewarm: async () => {}, close: async () => {}, offeredToolNames: () => [], summarize: async () => ({ summary: '', ms: 0 }), lastReplyRef: () => ({ id: 'r' }), discardReply: () => {}, respond: async (_t: string, c: TaiResponderContext) => { order.push('apple'); appleCtx.push(c); c.onText?.('Apple answers.'); return 'Apple answers.'; } };
  const qwen = { source: 'qwen-local', label: 'q', streaming: true, model: { requested: 'q', resolved: 'q' }, prepare: async () => {}, respond: async (_t: string, c: TaiResponderContext) => { order.push('deep'); qwenCtx.push(c); c.onText?.('Deep answers.'); return 'Deep answers.'; } };
  const script = o.script;
  const route = createTypedRouter({ decide, facts, rules: async () => ({ rules: [] }) as never, record: () => {}, ...(script ? { command: { commandRead: () => 'plain' as const, ask: () => (async (_i: string, schema: { name: string }) => ({ values: script[schema.name] ?? { first: 'none', then: 'none' }, ms: 1 })) as CommandAsk, shortcutNames: () => [] as string[], appFound: () => true, timersRunning: () => 1, now: clock() } } : {}) });
  const brain = createHybridBrain({ qwen: qwen as never, apple: apple as never, route, hub: null, localBrain: (() => ({ preference: 'automatic', windowBasis: 'runtime-reported' })) as never, qwenHeadStart: () => false, assists: false, decisionHoldMs: 0, lateDecisionCapMs: 0, ...(o.first ? { deepFirstReady: async () => true } : {}),
    ...(o.first ? { commandFirst: (async (text: string) => { order.push('read'); return o.first!(text); }) as never } : {}),
    macCommand: (async (cmds: readonly MacCommand[], c: TaiResponderContext) => { order.push(`mac:${cmds.map(x => x.kind).join('+')}`); batches.push([...cmds]); const r = o.mac ? await o.mac(cmds, c) : { said: `Ran ${cmds.map(x => x.kind).join(' then ')}.`, tried: null }; if (r.said) c.onText?.(r.said); return r; }) as never } as never);
  let n = 0;
  return { order, batches, qwenCtx, appleCtx, ready: () => (brain as unknown as { prepare(s: AbortSignal): Promise<void> }).prepare(new AbortController().signal),
    turn: async (text: string, extra: Record<string, unknown> = {}) => { n++; const routes: Array<Record<string, any>> = [], said: string[] = []; const out = await (brain as unknown as TaiResponder).respond(text, { turnIndex: n, history: [], currentTurnId: `t-${n}`, sessionId: 'gate-r4', origin: 'typed', onRoute: (r: Record<string, any>) => { routes.push(r); }, onText: (t: string) => { said.push(t); }, ...extra } as unknown as TaiResponderContext); return { out, routes, said }; } };
}
const read = (o: Partial<Read>): Read => ({ commands: [], ms: 12, way: 'plain', firstMs: 5, first: 'none', tried: null, ...o });
const TRIED = 'A made-up line of what was tried and could not be done.', READ_TRIED = 'A made-up line of what the read named and could not make.';

await provesAsync({ ...C, id: 'v6888.s4.r4.under_deep_first_a_command_with_no_match_goes_to_the_deep_seat_once_with_tried_after_anything_said', sourceRef: 'brains/hybridBrain.ts deep-first branch (opts.macCommand → { said, tried }; qwen.respond with context.tried)' }, async () => {
  try {
    setArrangementForRun({ arrangement: 'deep-first', deepTools: true });
    // a command that ran: LocAI says it and no deep seat is asked, as before
    const ran = rigOf({ first: async () => read({ commands: [{ kind: 'open_app', name: 'Notes' }], first: 'open_app' }) }); await ran.ready(); const rt = await ran.turn('A made-up request to open Notes.');
    assert.equal(rt.out, 'Ran open_app.'); assert.deepEqual(ran.order, ['read', 'mac:open_app'], 'no deep seat'); assert.equal(ran.qwenCtx.length, 0);
    assert.ok(rt.routes.some(r => r.turnArrangement === 'deep-first' && /no deep brain was asked/.test(r.reason)), 'and the route says no deep brain was asked');
    // a command the run found no match for, nothing said before it: the deep seat is asked once, told what was tried; its answer is the reply
    const miss = rigOf({ first: async () => read({ commands: [{ kind: 'open_app', name: 'Nope App' }], first: 'open_app' }), mac: async () => ({ said: '', tried: TRIED }) }); await miss.ready(); const mt = await miss.turn('A made-up request to open Nope App.');
    assert.equal(mt.out, 'Deep answers.'); assert.deepEqual(miss.order, ['read', 'mac:open_app', 'deep'], 'the read, the run, then the deep seat once'); assert.equal(miss.qwenCtx.length, 1); assert.equal(miss.qwenCtx[0]!.tried, TRIED, 'context.tried is what was tried');
    assert.equal(miss.qwenCtx[0]!.deepFirst, true); assert.ok(!mt.routes.some(r => /no deep brain was asked/.test(String(r.reason ?? ''))), 'the route does not claim no deep brain was asked'); assert.ok(mt.routes.some(r => r.answeredBy === 'qwen' && /could not do \(no match\)/.test(String(r.reason))), 'it says the deep brain answers, told what was tried');
    assert.equal(mt.routes.find(r => r.commandFirst)?.commandFirst.command, 'open_app', 'the read is still recorded');
    // a pair whose first was done: what LocAI said comes first, then the deep seat's answer
    const pair = rigOf({ first: async () => read({ commands: [{ kind: 'open_app', name: 'Notes' }, { kind: 'open_app', name: 'Nope App' }], first: 'open_app' }), mac: async () => ({ said: 'Notes is open.', tried: TRIED }) }); await pair.ready(); const pt = await pair.turn('A made-up request to open Notes and Nope App.');
    assert.equal(pt.out, 'Notes is open. Deep answers.', 'after anything LocAI said'); assert.deepEqual(pair.order, ['read', 'mac:open_app+open_app', 'deep']); assert.deepEqual(pt.said, ['Notes is open.', 'Deep answers.'], 'said in that order'); assert.equal(pair.qwenCtx[0]!.tried, TRIED);
    // a read that named a timer whose length it could not read: no command, tried set by the read: the deep seat gets it and no command runs
    const timer = rigOf({ first: async () => read({ commands: [], first: 'timer', tried: READ_TRIED }) }); await timer.ready(); const tt = await timer.turn('A made-up timer with no length.');
    assert.equal(tt.out, 'Deep answers.'); assert.deepEqual(timer.order, ['read', 'deep'], 'no command ran'); assert.equal(timer.qwenCtx.length, 1); assert.equal(timer.qwenCtx[0]!.tried, READ_TRIED); assert.deepEqual(timer.batches, []);
    // a read that named nothing: the deep seat gets no `tried`
    const none = rigOf({ first: async () => read({ commands: [], first: 'none', tried: null }) }); await none.ready(); const nt = await none.turn('A made-up question about the weather.');
    assert.equal(nt.out, 'Deep answers.'); assert.deepEqual(none.order, ['read', 'deep']); assert.equal(none.qwenCtx[0]!.tried, undefined, 'nothing named: no tried'); assert.ok(!('tried' in none.qwenCtx[0]!), 'not even an empty one');
    // a read that failed (null): the deep seat, no tried
    const failed = rigOf({ first: async () => null }); await failed.ready(); await failed.turn('A made-up question.'); assert.equal(failed.qwenCtx[0]!.tried, undefined);
    // a command that ran after the read has no `tried` on its context either
    assert.equal(ran.qwenCtx.length, 0);
  } finally { setArrangementForRun(null); }
});

await provesAsync({ ...C, id: 'v6888.s4.r4.on_the_split_path_a_command_with_no_match_goes_to_the_deep_seat_with_tried_and_commandTried_reaches_whoever_answers', sourceRef: 'brains/hybridBrain.ts decision.command → opts.macCommand → qwen.respond (tried); decision.commandTried → context.tried; router/router.ts commandTried' }, async () => {
  const open = (name: string) => ({ TaiMacCommandKind: { first: 'open_app', then: 'none' }, TaiAppCommand: { name } });
  // a command with no match: the deep seat is asked with tried; the light seat is not
  const miss = rigOf({ script: open('Nope App'), mac: async () => ({ said: '', tried: TRIED }) }); await miss.ready(); const mt = await miss.turn('A made-up request to open Nope App.');
  assert.equal(mt.out, 'Deep answers.'); assert.deepEqual(miss.batches, [[{ kind: 'open_app', name: 'Nope App' }]], 'the runner got the command'); assert.equal(miss.qwenCtx.length, 1, 'the deep seat once'); assert.equal(miss.qwenCtx[0]!.tried, TRIED);
  assert.ok(mt.routes.some(r => r.answeredBy === 'qwen' && /could not do \(no match\)/.test(String(r.reason))));
  // a pair: the first was done and said, then the deep seat's answer
  const pairScript = { TaiMacCommandKind: { first: 'open_app', then: 'open_app' }, TaiAppCommand: { name: 'Notes' } };
  const pair = rigOf({ script: pairScript, mac: async () => ({ said: 'Notes is open.', tried: TRIED }) }); await pair.ready(); const pt = await pair.turn('A made-up request to open Notes and another.');
  assert.equal(pt.out, 'Notes is open. Deep answers.', 'after anything said'); assert.deepEqual(pt.said, ['Notes is open.', 'Deep answers.']); assert.equal(pair.qwenCtx[0]!.tried, TRIED);
  // a command that ran: as before, no seat asked
  const ran = rigOf({ script: open('Notes') }); await ran.ready(); const rt = await ran.turn('A made-up request to open Notes.'); assert.equal(rt.out, 'Ran open_app.'); assert.equal(ran.qwenCtx.length, 0, 'no deep seat');
  // decision.commandTried: a timer whose length cannot be read is no command; the deep seat that answers is told what the read tried
  const timerScript = { TaiMacCommandKind: { first: 'timer', then: 'none' }, TaiTimerCommand: { action: 'set', amount: 'soon', unit: 'minutes', label: '' } };
  const light = rigOf({ script: timerScript }); await light.ready(); const lt = await light.turn('A made-up timer with no length.');
  assert.equal(lt.out, 'Apple answers.'); assert.deepEqual(light.batches, [], 'no command ran'); // (a light answer Apple began beside the decision, before it was read, is adopted as it was begun: its context never carried `tried`)
  const deep = rigOf({ script: timerScript, decide: { ...BASE, needs_fresh_information: true } }); await deep.ready(); const dt = await deep.turn('A made-up timer with no length, needing a look-up.');
  assert.equal(dt.out, 'Deep answers.'); assert.match(String(deep.qwenCtx[0]!.tried), /a timer/, 'the deep seat is told too'); assert.deepEqual(deep.batches, []);
  // a read that named nothing: nobody is told
  const stay = rigOf({ script: { TaiMacCommandKind: { first: 'none', then: 'none' } } }); await stay.ready(); await stay.turn('A made-up remark.'); assert.ok(stay.appleCtx.length >= 1 && stay.appleCtx.every(c => c.tried === undefined && !('tried' in c)), 'nobody is told');
  // the router carries it on the decision
  const routeOf = createTypedRouter({ decide: (async () => ({ values: BASE, ms: 1 })) as unknown as Decide, facts: (async () => ({ values: { request: 'none' }, ms: 1 })) as Facts, rules: async () => ({ rules: [] }) as never, record: () => {},
    command: { commandRead: () => 'plain', ask: () => (async (_i: string, schema: { name: string }) => ({ values: (timerScript as Record<string, Values>)[schema.name] ?? {}, ms: 1 })) as CommandAsk, shortcutNames: () => [], now: clock() } });
  const d = await routeOf('A made-up timer with no length.', { turnIndex: 1, currentTurnId: 'r1' } as never, { appleReady: true } as never); assert.equal(d.command, undefined); assert.match(String(d.commandTried), /a timer/, 'RouteDecision.commandTried'); const none = createTypedRouter({ decide: (async () => ({ values: BASE, ms: 1 })) as unknown as Decide, facts: (async () => ({ values: { request: 'none' }, ms: 1 })) as Facts, rules: async () => ({ rules: [] }) as never, record: () => {} });
  assert.equal((await none('A made-up remark.', { turnIndex: 1, currentTurnId: 'r2' } as never, { appleReady: true } as never)).commandTried, undefined, 'no read, no commandTried');
});

proves({ ...C, id: 'v6888.s4.r4.qwenTurnNote_includes_what_was_tried', sourceRef: 'qwenResponder.ts qwenTurnNote (tried)' }, () => {
  const note = qwenTurnNote({ now: 'x', tried: TRIED }); assert.ok(note.includes(TRIED), 'the note carries what was tried'); assert.ok(note.indexOf('x') < note.indexOf(TRIED), 'after the time');
  assert.ok(!qwenTurnNote({ now: 'x' }).includes(TRIED), 'and not when nothing was tried'); assert.ok(!qwenTurnNote({ now: 'x', tried: '' }).includes('undefined'));
});

/* ── the types file for apple-tool-limits.mjs names every export (the last CI lane escalated UNCOVERED on it) ── */
proves({ claim: undefined as never, evidence: 'source-static', id: 'v6888.s4.r.apple_tool_limits_declaration_names_every_export', sourceRef: 'scripts/tai-native/apple-tool-limits.d.mts against apple-tool-limits.mjs' }, () => {
  const js = readFileSync('scripts/tai-native/apple-tool-limits.mjs', 'utf8'), d = readFileSync('scripts/tai-native/apple-tool-limits.d.mts', 'utf8');
  const exported = [...js.matchAll(/^export (?:async )?(?:function\*?|const|let|class) (\w+)/gm)].map(m => m[1]!);
  assert.ok(exported.length >= 4, 'the module has exports');
  const named = new Set([...d.matchAll(/export (?:declare )?(?:function|const|interface|type) (\w+)/g)].map(m => m[1]));
  assert.deepEqual(exported.filter(k => !named.has(k)), [], 'scripts/tai-native/apple-tool-limits.d.mts declares every export of scripts/tai-native/apple-tool-limits.mjs');
});

finishEvidenceSuite('v6.8.8.8 session 4 Gate R: the on-device command read four ways (plain, fewer, tools, gated), the tools route\'s limits from one file, and a command with no match goes on to the deep brain');
