// v6.8.8.8 session 3, Gate C (C1 to C6): what she can do, added. Real mac/macCommand.ts (timerLength, lengthWords, playWhat),
// mac/commands.ts (browserTarget, commandCall, doneLine, runMacCommands, the two new executors through the real governed
// dispatcher and its resolver), router/commandRead.ts (toolOutcome, commandOfReading), turn/deepTools.ts (macCommandOf),
// turn/tools.ts (the one list), capabilities/declared.ts, senses/calendarIntent.ts and senses/reminderCreate.ts (the wrappers and
// addEventFromWords / addReminderFromWords), hostText.ts (hostDeed, deedLine) and qwenResponder.ts (qwenHistory), over a stub
// dispatch (made-up results), a stub launcher transport (made-up Music and browser answers) and stub drafts. Made-up titles,
// artists and addresses; a fixed clock for the drafts (never today). No Mac, no model, no network. $0.
// Proves: C1 a timer is 5 seconds to 24 hours (4 s and 25 h refused), and "30 seconds" from the read, from set_timer and from
// on_this_mac is the same command, run as seconds 30 and said "Timer set for 30 seconds." (hours said back in hours); C2 a named
// play from the read, from control_media(what) and from on_this_mac is the same `play` command, "Playing" is said only when
// Music says it plays (else it says it could not start it and opened the search), TV named is no command, and the executor
// refuses bad arguments before anything reaches the Mac; C3 browserTarget (Google by default, a named engine, an engine LocAI
// does not hold says so, an address with or without its scheme, never a script, file or data address, no spaces), the call
// carries the browser he named, her line names the browser Senses reports, a refused address sends nothing; C4 the four everyday
// abilities run "On her own" unless he set the pill himself (then they ask), an event and a reminder keep theirs, and the page
// says so in one line (mounted in v6888-s3-gate-c-everyday.tsx); C5 add_event and add_reminder from the deep brain's tools,
// on_this_mac and the read all reach addEventFromWords / addReminderFromWords with his words, done only when it was made, and
// the word rules still answer an add (with "add it again" one per conversation whichever path asked); C6 after LocAI's line about
// what it did on a turn, a request with no tools is given that line as one plain past-tense line in that turn's own reply (rewritten in
// v6.8.8.8 s4 Gate X, rule 19: the bracketed note at the start of his next message is gone, and a request with tools is proved in
// v6888-s4-gate-x.ts), a line that only narrates is not, her own words are unchanged, and the paid lane's withheld turns carry nothing; the turn-done types file names every export.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { readFileSync } from 'node:fs';
import { timerLength, lengthWords, playWhat, amountOf, TIMER_MIN_MS, TIMER_MAX_MS, type MacCommand } from '../../src/utils/tai/mac/macCommand';
import { browserTarget, commandCall, doneLine, runMacCommands, resetMacCommandsForTests, MEDIA_PLAY_CAPABILITY, BROWSER_CAPABILITY, APP_OPEN_CAPABILITY, MEDIA_CAPABILITY, TIMER_SET_CAPABILITY, SEARCH_ENGINES } from '../../src/utils/tai/mac/commands';
import { commandOfReading, commandTools, toolOutcome, type CommandReading, type ReadChoices } from '../../src/utils/tai/router/commandRead';
import { macCommandOf, MAC_COMMAND_TOOLS } from '../../src/utils/tai/turn/deepTools';
// v6.9.1 s1 (rule 19): her Mac commands, timers, events and reminders are actions of the one list's tools; the realtime voices keep on_this_mac.
import { spineTools, TOOL_ACT } from '../../src/utils/tai/turn/tools';
import { offeredActions, offersOperation } from '../../src/utils/tai/turn/spine';
import { ON_THIS_MAC_TOOL } from '../../src/utils/tai/brains/realtimeDeclarations';
import { DECLARED_CAPABILITIES } from '../../src/utils/tai/capabilities/declared';
import { dispatchSnapshot, dispatchCapability, setDispatchInputsForTests, resetDispatcherForTests } from '../../src/utils/tai/capabilities/dispatch';
import type { ResolverInputs } from '../../src/utils/tai/capabilities/resolve';
import { CLOUD_PREF_DEFAULTS } from '../../src/utils/tai/cloudPrefs';
import { loadShortcutPrefs, resetShortcutPrefsForTests, setCapabilityAsksFirst } from '../../src/utils/tai/shortcutPrefs';
import { setNativeTransportForTests } from '../../src/utils/tai/nativeClient';
import { addEventFromWords, resetCalendarRequestsForTests, withCalendarRequests } from '../../src/utils/tai/senses/calendarIntent';
import { addReminderFromWords } from '../../src/utils/tai/senses/reminderCreate';
import { hostDeed, deedLine, hostPart } from '../../src/utils/tai/hostText';
import { qwenHistory, interruptedNote } from '../../src/utils/tai/qwenResponder';
import { cloudSafeHistory } from '../../src/utils/tai/sourcePolicy';
import { PERSONA_RECORD } from '../../src/utils/tai/personaRecord';
import type { TaiTurnV1 } from '../../src/utils/tai/sessionProtocol';
import type { TaiResponder, TaiResponderContext } from '../../src/utils/tai/responder';
import { createSensesTwins, FIXTURE_BROWSERS, FIXTURE_LIBRARY } from '../../scripts/tai-native/fixture-senses.mjs';
import { MEDIA_PLAYING_WAIT } from '../../scripts/tai-native/media-limits.mjs';
import { proves, provesAsync, finishEvidenceSuite } from '../support/evidence';

/** v6.8.8.8 s7 (rule 19): the read's own readings are the tools' calls now (the kind questions and readingOf are gone). */
const readingOf = (kind: 'timer' | 'play' | 'media' | 'browser' | 'calendar_event' | 'reminder', v: Record<string, unknown>, choices: ReadChoices = {}): CommandReading | null =>
  kind === 'calendar_event' ? { kind } : kind === 'reminder' ? { kind } : toolOutcome(kind === 'browser' ? 'open' : kind, kind === 'browser' ? { which: v.action === 'open' ? 'page' : 'search', ...v } : v, choices).reading;
const C = { claim: undefined as never, evidence: 'production-behavior' as const };
const T0 = Date.UTC(2031, 0, 6, 9, 0, 0);   // a made-up fixed morning (never today)
const NOW = new Date(2031, 0, 6, 9, 0, 0);

/* ── a context that records what LocAI says and routes ── */
const ctx = (sessionId = 's-1') => { const routes: Array<Record<string, any>> = [], said: string[] = []; const c = { turnIndex: 1, currentTurnId: 't-1', sessionId, onRoute: (r: Record<string, any>) => { routes.push(r); }, onText: (t: string) => { said.push(t); } } as unknown as TaiResponderContext; return { c, routes, said }; };
/** A stub dispatch: records each request and answers with the given value as a run. */
const stub = (value: unknown) => { const seen: Array<{ id: string; args: Record<string, unknown> }> = []; const dispatch = (async (req: { id: string; args: Record<string, unknown> }) => { seen.push({ id: req.id, args: req.args }); return { status: 'ran', result: { value } }; }) as never; return { dispatch, seen }; };
const noSnapshot = (async () => ({ entries: [] })) as never;
const TIMER = (amount: number, unit: 'seconds' | 'minutes' | 'hours', label: string | null = null): MacCommand => ({ kind: 'set_timer', ms: amount * { seconds: 1000, minutes: 60_000, hours: 3_600_000 }[unit], amount, unit, label });
const timerValue = (label?: string) => ({ timer: { setAt: T0, endsAt: T0 + 30_000, ...(label ? { label } : {}) } });

/* ── C1: a timer of any length he says ── */
const toolOf = (name: string) => spineTools().find(t => t.function.name === name)!;
const propsOf = (name: string) => toolOf(name).function.parameters.properties as Record<string, unknown>;

proves({ ...C, id: 'v6888.s3.c1.a_timer_is_5_seconds_to_24_hours_in_his_unit', sourceRef: 'mac/macCommand.ts timerLength, lengthWords' }, () => {
  assert.equal(TIMER_MIN_MS, 5000); assert.equal(TIMER_MAX_MS, 24 * 3_600_000);
  assert.equal(timerLength(4, 'seconds'), null, '4 seconds is too short'); assert.equal(timerLength(0, 'minutes'), null); assert.equal(timerLength(-3, 'minutes'), null);
  assert.deepEqual(timerLength(5, 'seconds'), { ms: 5000, amount: 5, unit: 'seconds' }, '5 seconds is the shortest');
  assert.deepEqual(timerLength(24, 'hours'), { ms: 86_400_000, amount: 24, unit: 'hours' }, '24 hours is the longest');
  assert.equal(timerLength(25, 'hours'), null, '25 hours is too long'); assert.equal(timerLength(1441, 'minutes'), null); assert.equal(timerLength(86_401, 'seconds'), null);
  assert.deepEqual(timerLength('30', 'seconds'), { ms: 30_000, amount: 30, unit: 'seconds' }, 'the read gives the amount as a string'); assert.deepEqual(timerLength('1.5', 'hours'), { ms: 5_400_000, amount: 1.5, unit: 'hours' });
  assert.deepEqual(timerLength(2, 'fortnights'), { ms: 120_000, amount: 2, unit: 'minutes' }, 'a unit LocAI does not hold reads as minutes'); assert.deepEqual(timerLength(2, undefined), { ms: 120_000, amount: 2, unit: 'minutes' });
  assert.equal(timerLength('soon', 'minutes'), null); assert.equal(timerLength(null, 'minutes'), null); assert.equal(amountOf('2 hours'), 2);
  assert.equal(lengthWords(30, 'seconds'), '30 seconds'); assert.equal(lengthWords(1, 'minutes'), '1 minute'); assert.equal(lengthWords(1, 'hours'), '1 hour'); assert.equal(lengthWords(1.5, 'hours'), '1.5 hours'); assert.equal(lengthWords(2, 'minutes'), '2 minutes');
});

await provesAsync({ ...C, id: 'v6888.s3.c1.thirty_seconds_is_one_command_whichever_way_it_is_asked_and_her_line_says_it_in_seconds', sourceRef: 'router/commandRead.ts commandOfReading; turn/deepTools.ts macCommandOf (set_timer, on_this_mac); mac/commands.ts runMacCommands, timer.set executor args' }, async () => {
  const fromRead = commandOfReading(readingOf('timer', { action: 'set', amount: '30', unit: 'seconds', label: '' })!);
  const fromTool = macCommandOf('set_timer', { amount: 30, unit: 'seconds' }), fromOnThisMac = macCommandOf('on_this_mac', { kind: 'set_timer', amount: 30, unit: 'seconds' });
  const want: MacCommand = { kind: 'set_timer', ms: 30_000, amount: 30, unit: 'seconds', label: null };
  assert.deepEqual(fromRead, want); assert.deepEqual(fromTool, want, 'the set_timer tool'); assert.deepEqual(fromOnThisMac, want, 'on_this_mac');
  assert.equal(macCommandOf('set_timer', { amount: 4, unit: 'seconds' }), null, 'too short: no command'); assert.equal(macCommandOf('set_timer', { amount: 25, unit: 'hours' }), null);
  assert.equal(commandOfReading(readingOf('timer', { action: 'set', amount: '25', unit: 'hours', label: '' })!), null);
  const { dispatch, seen } = stub(timerValue()), { c, routes, said } = ctx();
  const line = await runMacCommands([fromRead!], c, 'owner-intent', { dispatch, snapshot: noSnapshot });
  assert.equal(line, 'Timer set for 30 seconds.'); assert.deepEqual(said, ['Timer set for 30 seconds.']);
  assert.deepEqual(seen, [{ id: TIMER_SET_CAPABILITY, args: { seconds: 30 } }], 'the executor is given seconds 30 (no minutes)');
  assert.equal(routes[0]!.macCommand.kind, 'set_timer'); assert.equal(routes[0]!.macCommand.outcome, 'done');
  // the same through the deep brain's tool, said the same way
  const a = stub(timerValue()); assert.equal(await runMacCommands([fromTool!], ctx().c, 'conductor', { dispatch: a.dispatch, snapshot: noSnapshot }), 'Timer set for 30 seconds.'); assert.deepEqual(a.seen[0]!.args, { seconds: 30 });
  // hours, minutes and a label are said back in the unit he used
  const h = stub(timerValue()); assert.equal(await runMacCommands([TIMER(2, 'hours')], ctx().c, 'owner-intent', { dispatch: h.dispatch, snapshot: noSnapshot }), 'Timer set for 2 hours.'); assert.deepEqual(h.seen[0]!.args, { seconds: 7200 });
  const h1 = stub(timerValue()); assert.equal(await runMacCommands([TIMER(1, 'hours')], ctx().c, 'owner-intent', { dispatch: h1.dispatch, snapshot: noSnapshot }), 'Timer set for 1 hour.');
  const m = stub(timerValue('tea')); assert.equal(await runMacCommands([TIMER(90, 'seconds', 'tea')], ctx().c, 'owner-intent', { dispatch: m.dispatch, snapshot: noSnapshot }), 'Tea timer set for 90 seconds.'); assert.deepEqual(m.seen[0]!.args, { seconds: 90, label: 'tea' });
  assert.equal(commandCall(TIMER(1.5, 'hours')).asked, 'Set a timer for 1.5 hours?', 'the question is in his unit too'); assert.equal(commandCall(TIMER(1.5, 'hours')).args.seconds, 5400);
  // the tool lists name amount and unit, never minutes
  const ts = propsOf('reminders_timers'); assert.ok('amount' in ts && 'unit' in ts && 'label' in ts); assert.ok(!('minutes' in ts), 'reminders_timers takes amount and unit, not minutes');
  const om = (ON_THIS_MAC_TOOL.function.parameters as { properties: Record<string, unknown> }).properties; assert.ok('amount' in om && 'unit' in om); assert.ok(!('minutes' in om), 'on_this_mac no longer takes minutes');
});

/* ── C2: play something he names ── */
await provesAsync({ ...C, id: 'v6888.s3.c2.a_named_play_is_one_play_command_from_the_read_control_media_and_on_this_mac_and_tv_is_not_offered', sourceRef: 'router/commandRead.ts commandOfReading; turn/deepTools.ts macCommandOf (control_media what, on_this_mac media)' }, async () => {
  const want: MacCommand = { kind: 'play', app: 'music', what: 'Made-Up Band', whatIs: 'artist' };
  const fromRead = commandOfReading(readingOf('play', { app: 'music', what: 'Made-Up Band', what_is: 'artist' })!);   // v6.8.8.8 s6 (D7): a named play is the play kind's reading
  const fromTool = macCommandOf('control_media', { app: 'music', action: 'play', what: 'Made-Up Band', what_is: 'artist' }), fromOnThisMac = macCommandOf('on_this_mac', { kind: 'media', app: 'music', action: 'play', what: 'Made-Up Band', what_is: 'artist' });
  assert.deepEqual(fromRead, want); assert.deepEqual(fromTool, want, 'control_media'); assert.deepEqual(fromOnThisMac, want, 'on_this_mac');
  assert.deepEqual(macCommandOf('control_media', { app: 'spotify', action: 'play', what: 'A Made-Up Song' }), { kind: 'play', app: 'spotify', what: 'A Made-Up Song', whatIs: 'unsure' }, 'what he named is unsure when the kind is not said');
  // TV is not offered for a named play: no command, from any of the three
  assert.deepEqual(commandTools({}).find(t => t.name === 'play')!.fields.find(f => f.name === 'app')!.choices, ['music', 'spotify'], 'the read: the play tool offers no TV (v6.8.8.8 s6, D7: its app is Music or Spotify, so a TV named has no answer to give)'); assert.equal(macCommandOf('control_media', { app: 'tv', action: 'play', what: 'A Made-Up Show' }), null);
  assert.equal(macCommandOf('on_this_mac', { kind: 'media', app: 'tv', action: 'play', what: 'A Made-Up Show' }), null);
  // a plain play, or a pause with words left in it, is still the plain command
  assert.deepEqual(macCommandOf('control_media', { app: 'music', action: 'play' }), { kind: 'media', app: 'music', action: 'play' }); assert.deepEqual(macCommandOf('control_media', { app: 'music', action: 'play', what: '  ' }), { kind: 'media', app: 'music', action: 'play' });
  assert.deepEqual(macCommandOf('control_media', { app: 'music', action: 'pause', what: 'Made-Up Band' }), { kind: 'media', app: 'music', action: 'pause' }, 'only a play carries what he named');
  assert.equal(playWhat('  Two\nLines \u0007 here  '), 'Two Lines here'); assert.equal(playWhat('x'.repeat(300))!.length, 120); assert.equal(playWhat('   '), null); assert.equal(playWhat(7), null);
  const cc = toolOf('mac_hands').function.parameters as { properties: Record<string, unknown>; required: readonly string[] }; assert.ok('what' in cc.properties && 'what_is' in cc.properties); assert.ok(!cc.required.includes('what'), 'what is optional');
});

proves({ ...C, id: 'v6888.s3.c2.she_says_playing_only_when_music_says_it_plays', sourceRef: 'mac/commands.ts doneLine, commandCall (play)' }, () => {
  const music: MacCommand = { kind: 'play', app: 'music', what: 'Made-Up Song', whatIs: 'song' };
  assert.equal(doneLine(music as never, { played: true, title: 'Made-Up Song (Live)', artist: 'Made-Up Band' }), 'Playing “Made-Up Song (Live)” by Made-Up Band in Music.', 'played: its title and artist as Music reports them');
  assert.equal(doneLine(music as never, { played: true }), 'Playing “Made-Up Song” in Music.');
  const searched = doneLine(music as never, { played: false, searched: true });
  assert.equal(searched, 'I couldn\'t start “Made-Up Song” myself, so I opened Music\'s search for it.'); assert.doesNotMatch(searched, /Playing/);
  const neither = doneLine(music as never, { played: false }); assert.equal(neither, 'I couldn\'t start “Made-Up Song” in Music.'); assert.doesNotMatch(neither, /Playing/); assert.doesNotMatch(doneLine(music as never, null), /Playing/, 'no answer at all: never "Playing"');
  const spot: MacCommand = { kind: 'play', app: 'spotify', what: 'Made-Up Album', whatIs: 'album' };
  assert.equal(doneLine(spot as never, { played: false, searched: true }), 'I couldn\'t start “Made-Up Album” myself, so I opened Spotify\'s search for it.'); assert.doesNotMatch(doneLine(spot as never, { played: false, searched: true }), /Playing/);
  const c = commandCall(music as never); assert.equal(c.id, MEDIA_PLAY_CAPABILITY); assert.deepEqual(c.args, { app: 'music', what: 'Made-Up Song', kind: 'song' }); assert.equal(c.asked, 'Play “Made-Up Song” in Music?');
});

/* ── a stand-in launcher and the real dispatcher, for the two new executors ── */
const mod = (id: string, extra: Record<string, unknown> = {}) => ({ id, version: '1', operations: [] as string[], readiness: 'ready', readinessReason: '', permission: 'not-required', ...extra });
const inputs = (): ResolverInputs => ({ asOf: T0, native: { apps: { senses: { state: 'ready', modules: [mod('apps', { operations: ['open', 'find', 'openURL', 'browsers'] }), mod('media', { operations: ['control', 'play'] }), mod('shortcuts', { operations: ['list', 'run'] })] } } } as never,
  consent: { capabilities: [] } as never, shortcuts: loadShortcutPrefs(), cloud: { ...CLOUD_PREF_DEFAULTS }, reserved: { 'TAI Save to Notes': true, 'TAI Read Note': true, 'TAI Cloud': true, 'TAI ChatGPT': true }, navigator: true });
let native: Array<{ module: string; op: string; args: Record<string, unknown> }> = [], answers: Record<string, Record<string, unknown>> = {};
const rig = () => {
  resetDispatcherForTests(); resetShortcutPrefsForTests(); resetMacCommandsForTests(); setDispatchInputsForTests(inputs); native = []; answers = {};
  setNativeTransportForTests((async (url: string, init?: RequestInit) => {
    const path = String(url).replace(/^\/launcher/, ''), body = init?.body ? JSON.parse(String(init.body)) : {};
    if (path !== '/tai/native/invoke') return new Response('{}', { status: 404 });
    native.push({ module: body.module, op: body.op, args: body.args });
    return new Response(`${JSON.stringify({ t: 'result', result: answers[`${body.module}.${body.op}`] ?? {}, receipt: { callId: 'c-1', ms: 1 } })}\n`);
  }) as typeof fetch);
};
const run = (id: string, args: Record<string, unknown>) => dispatchCapability({ id, args, requestedBy: 'owner-intent', turnId: 't-x', sessionId: 's-x', why: 'a test' });

await provesAsync({ ...C, id: 'v6888.s3.c2.the_play_executor_sends_music_its_words_and_refuses_bad_arguments_before_the_mac', sourceRef: 'mac/commands.ts mac.media.play executor (Senses media op play); runMacCommands' }, async () => {
  rig(); answers['media.play'] = { played: true, title: 'Made-Up Song', artist: 'Made-Up Band' };
  const { c, routes } = ctx();
  const line = await runMacCommands([{ kind: 'play', app: 'music', what: 'Made-Up Song', whatIs: 'song' }], c, 'owner-intent');
  assert.equal(line, 'Playing “Made-Up Song” by Made-Up Band in Music.'); assert.deepEqual(native, [{ module: 'media', op: 'play', args: { app: 'music', what: 'Made-Up Song', kind: 'song' } }], 'one call, the exact words');
  assert.equal(routes[0]!.macCommand.outcome, 'done');
  rig(); answers['media.play'] = { played: false, searched: true };
  const s = await runMacCommands([{ kind: 'play', app: 'music', what: 'Not In Library', whatIs: 'album' }], ctx().c, 'owner-intent');
  assert.match(s, /^I couldn't start “Not In Library” myself, so I opened Music's search for it\.$/); assert.doesNotMatch(s, /Playing/);
  for (const bad of [{ app: 'tv', what: 'x', kind: 'song' }, { app: 'music', what: '', kind: 'song' }, { app: 'music', what: 'x', kind: 'podcast' }, { app: 'music', kind: 'song' }, {}]) {
    rig(); const r = await run(MEDIA_PLAY_CAPABILITY, bad); assert.notEqual(r.status, 'ran', JSON.stringify(bad)); assert.deepEqual(native, [], `${JSON.stringify(bad)}: nothing reached the Mac`);
  }
  // the executor itself: a bad play that gets through the form is thrown, not sent
  rig(); const direct = await runMacCommands([{ kind: 'play', app: 'tv' as never, what: 'x', whatIs: 'song' }], ctx().c, 'owner-intent'); assert.match(direct, /didn't happen/); assert.deepEqual(native, []);
});

/* ── C3: a page or a search in his browser ── */
proves({ ...C, id: 'v6888.s3.c3.browserTarget_builds_http_and_https_addresses_and_searches_and_refuses_the_rest', sourceRef: 'mac/commands.ts browserTarget, SEARCH_ENGINES' }, () => {
  const search = (target: string, engine: string | null = null) => browserTarget({ kind: 'browser', browser: null, action: 'search', target, engine });
  const open = (target: string) => browserTarget({ kind: 'browser', browser: null, action: 'open', target, engine: null });
  assert.deepEqual(search('projectors'), { url: 'https://www.google.com/search?q=projectors', what: 'Google for “projectors”', note: null }, 'Google by default');
  assert.deepEqual(search('cheap projectors & screens'), { url: 'https://www.google.com/search?q=cheap%20projectors%20%26%20screens', what: 'Google for “cheap projectors & screens”', note: null }, 'the words are encoded');
  assert.deepEqual(search('projectors', 'DuckDuckGo'), { url: 'https://duckduckgo.com/?q=projectors', what: 'DuckDuckGo for “projectors”', note: null }, 'a named engine LocAI holds');
  assert.equal((search('projectors', 'Duck Duck Go') as { url: string }).url, 'https://duckduckgo.com/?q=projectors', 'spaces and case in the name do not matter'); assert.equal((search('x', 'Bing Search') as { url: string }).url, 'https://www.bing.com/search?q=x');
  // v6.8.8.8 s10Z (F5g): an engine she holds no address for is refused, with the engines she can search; it no longer goes to Google.
  const refusedEngine = search('projectors', 'Frobnitz'); assert.ok('refused' in refusedEngine, 'an engine she does not hold is refused, not sent to Google'); assert.match((refusedEngine as { refused: string }).refused, /^I don't have an address for searching Frobnitz; I can search Google, Bing, DuckDuckGo/);
  assert.equal((search('projectors', '  ') as { note: string | null }).note, null, 'no engine named is no note');
  for (const e of Object.values(SEARCH_ENGINES)) assert.match(e.url, /^https:\/\//, `${e.name} is https`);
  // v6.8.8.8 s7B (F2a): YouTube is an engine, so "go to YouTube and play <song>" can search it.
  assert.deepEqual(SEARCH_ENGINES.youtube, { name: 'YouTube', url: 'https://www.youtube.com/results?search_query=' });
  assert.deepEqual(search('some song', 'YouTube'), { url: 'https://www.youtube.com/results?search_query=some%20song', what: 'YouTube for “some song”', note: null }, 'the runner builds the YouTube results address');
  assert.deepEqual(open('example.com'), { url: 'https://example.com/', what: 'example.com', note: null }, 'no scheme: https'); assert.deepEqual(open('http://example.com/a/b?x=1'), { url: 'http://example.com/a/b?x=1', what: 'example.com/a/b', note: null }, 'http stays http');
  assert.equal((open('https://www.example.com/path') as { what: string }).what, 'example.com/path'); assert.equal((open('//example.com') as { url: string }).url, 'https://example.com/');
  for (const bad of ['javascript:alert(1)', 'JavaScript:alert(1)', 'file:///etc/hosts', 'data:text/html,hi', 'ftp://example.com', 'user:pw@example.com', 'my cat photos', 'notahost', 'https://user:pw@example.com/', '', '   ']) assert.ok('refused' in open(bad), `refused: ${bad}`);
  assert.match((open('file:///etc/hosts') as { refused: string }).refused, /http or https/); assert.match((open('javascript:alert(1)') as { refused: string }).refused, /never a file or script/);
  assert.ok('refused' in search('   '), 'nothing to search for is refused');
});

proves({ ...C, id: 'v6888.s3.c3.the_call_carries_the_browser_he_named_and_her_line_names_the_one_senses_reports', sourceRef: 'mac/commands.ts commandCall, doneLine (browser); router/commandRead.ts; turn/deepTools.ts macCommandOf (open_in_browser, on_this_mac)' }, () => {
  const named: MacCommand = { kind: 'browser', browser: 'Google Chrome', action: 'search', target: 'projectors', engine: null };
  const fromRead = commandOfReading(readingOf('browser', { browser: 'Google Chrome', action: 'search', target: 'projectors', engine: 'none' }, { browsers: ['Safari', 'Google Chrome'] })!);
  const fromTool = macCommandOf('open_in_browser', { action: 'search', target: 'projectors', browser: 'Google Chrome' }), fromOnThisMac = macCommandOf('on_this_mac', { kind: 'browser', action: 'search', target: 'projectors', browser: 'Google Chrome' });
  assert.equal(fromRead?.kind, 'browser'); assert.deepEqual(fromTool, named); assert.deepEqual(fromOnThisMac, named, 'the tool and on_this_mac read it the same way');
  assert.equal(macCommandOf('open_in_browser', { action: 'delete', target: 'x' }), null); assert.equal(macCommandOf('open_in_browser', { action: 'open', target: '' }), null);
  const call = commandCall(named as never);
  assert.equal(call.id, BROWSER_CAPABILITY); assert.deepEqual(call.args, { url: 'https://www.google.com/search?q=projectors', browser: 'Google Chrome' }); assert.equal(call.asked, 'Search Google for “projectors” in Google Chrome?');
  const plain = commandCall({ kind: 'browser', browser: null, action: 'open', target: 'example.com', engine: null } as never); assert.deepEqual(plain.args, { url: 'https://example.com/' }, 'no browser named: none sent (his default)'); assert.equal(plain.asked, 'Open example.com in your browser?');
  assert.equal(doneLine(named as never, { opened: true, browser: 'Google Chrome' }), 'Searched Google for “projectors” in Google Chrome.');
  assert.equal(doneLine({ kind: 'browser', browser: null, action: 'open', target: 'example.com', engine: null } as never, { opened: true, browser: 'Safari' }), 'Opened example.com in Safari.', 'the browser Senses reports, when he named none');
  assert.equal(doneLine({ kind: 'browser', browser: null, action: 'open', target: 'example.com', engine: null } as never, { opened: true }), 'Opened example.com in your browser.');
  assert.match(doneLine({ kind: 'browser', browser: null, action: 'search', target: 'projectors', engine: 'Frobnitz' } as never, { opened: true, browser: 'Safari' }), /^I don't have an address for searching Frobnitz; I can search Google, Bing/, 'an engine she does not hold: no Google search is claimed (s10Z F5g)');
});

await provesAsync({ ...C, id: 'v6888.s3.c3.a_refused_address_sends_nothing_and_an_allowed_one_reaches_senses_open_url', sourceRef: 'mac/commands.ts step (refused), browser executor (Senses apps op openURL)' }, async () => {
  const { dispatch, seen } = stub({ opened: true });
  const { c, routes } = ctx();
  const line = await runMacCommands([{ kind: 'browser', browser: null, action: 'open', target: 'javascript:alert(1)', engine: null }], c, 'conductor', { dispatch, snapshot: noSnapshot });
  assert.match(line, /didn't happen: /); assert.match(line, /never a file or script address/); assert.deepEqual(seen, [], 'the dispatcher is never called'); assert.equal(routes[0]!.macCommand.outcome, 'refused');
  assert.doesNotMatch(line, /^Opened|Searched/);
  // a refused first command stops a second
  const two = stub({ opened: true }), r2 = ctx();
  await runMacCommands([{ kind: 'browser', browser: null, action: 'open', target: 'file:///etc/hosts', engine: null }, { kind: 'open_app', name: 'Notes' }], r2.c, 'owner-intent', { dispatch: two.dispatch, snapshot: noSnapshot }); assert.deepEqual(two.seen, []); assert.equal(r2.routes[0]!.macCommand.notRun, 'open_app');
  // through the real dispatcher and a stand-in launcher
  rig(); answers['apps.openURL'] = { opened: true, browser: 'Safari' };
  const ok = await runMacCommands([{ kind: 'browser', browser: null, action: 'open', target: 'example.com', engine: null }], ctx().c, 'owner-intent');
  assert.equal(ok, 'Opened example.com in Safari.'); assert.deepEqual(native, [{ module: 'apps', op: 'openURL', args: { url: 'https://example.com/' } }]);
  for (const url of ['file:///etc/hosts', 'javascript:alert(1)', 'example.com', '']) { rig(); const r = await run(BROWSER_CAPABILITY, { url }); assert.notEqual(r.status, 'ran', url); assert.deepEqual(native, [], `${url}: nothing reached the Mac`); }
});

/* ── C2, C3 against the Senses twin: the real executors, the real dispatcher, the twin's answers (fixture-senses.mjs) ── */
type Twin = { invoke(c: { op: string; args: Record<string, unknown>; finish(v: unknown): void; fail(code: string, msg: string, cls: string): void }): void };
let twins: Record<string, Twin> & { apps: { browsed: Array<{ url: string; browser: string }> }; media: { played: Array<{ app: string; what: string; kind: string; played: boolean }> } };
const twinRig = () => {
  rig(); twins = createSensesTwins({ now: () => T0 }) as never;
  setNativeTransportForTests((async (url: string, init?: RequestInit) => {
    const path = String(url).replace(/^\/launcher/, ''), body = init?.body ? JSON.parse(String(init.body)) : {};
    if (path !== '/tai/native/invoke') return new Response('{}', { status: 404 });
    native.push({ module: body.module, op: body.op, args: body.args });
    const frame = await new Promise<Record<string, unknown>>(resolve => twins[body.module]!.invoke({ op: body.op, args: body.args ?? {},
      finish: (result: unknown) => resolve({ t: 'result', result, receipt: { callId: 'c-1', ms: 1 } }), fail: (code: string, message: string, cls: string) => resolve({ t: 'error', code: cls ?? code, message }) }));
    return new Response(`${JSON.stringify(frame)}\n`);
  }) as typeof fetch);
};
const twinSays = (module: 'apps' | 'media', op: string, args: Record<string, unknown>) => new Promise<{ ok: boolean; code?: string; value?: unknown }>(resolve => twins[module]!.invoke({ op, args, finish: (value: unknown) => resolve({ ok: true, value }), fail: (code: string) => resolve({ ok: false, code }) }));
const openIn = (target: string, browser: string | null) => runMacCommands([{ kind: 'browser', browser, action: 'open', target, engine: null }], ctx().c, 'owner-intent');
const playIn = (app: 'music' | 'spotify', what: string) => runMacCommands([{ kind: 'play', app, what, whatIs: 'song' }], ctx().c, 'owner-intent');

await provesAsync({ ...C, id: 'v6888.s3.c3.against_the_twin_a_script_or_file_is_refused_chrome_opens_google_chrome_and_an_unknown_browser_did_not_happen', sourceRef: 'mac/commands.ts mac.browser.open executor; fixture-senses.mjs apps twin (openURL, browsers)' }, async () => {
  twinRig();
  assert.deepEqual(FIXTURE_BROWSERS, ['Safari', 'Google Chrome', 'Firefox']);
  for (const bad of ['javascript:alert(1)', 'file:///etc/hosts']) { twinRig(); const l = await openIn(bad, null); assert.match(l, /didn't happen: /, bad); assert.deepEqual(native, [], `${bad}: nothing reached the twin`); assert.deepEqual(twins.apps.browsed, []); }
  // the twin itself refuses what the Swift module refuses
  for (const url of ['javascript:alert(1)', 'file:///etc/hosts', 'ftp://example.com', 'https://u:p@example.com/', '']) { twinRig(); const r = await twinSays('apps', 'openURL', { url }); assert.deepEqual([r.ok, r.code], [false, 'invalid'], url); assert.deepEqual(twins.apps.browsed, []); }
  twinRig(); assert.equal(await openIn('example.com', null), 'Opened example.com in Safari.', 'no browser named: the first, Safari'); assert.deepEqual(twins.apps.browsed, [{ url: 'https://example.com/', browser: 'Safari' }]);
  twinRig(); const chrome = await openIn('example.com', 'Chrome');
  assert.equal(chrome, 'Opened example.com in Google Chrome.', '"Chrome" is Google Chrome'); assert.deepEqual(twins.apps.browsed, [{ url: 'https://example.com/', browser: 'Google Chrome' }]); assert.deepEqual(native, [{ module: 'apps', op: 'openURL', args: { url: 'https://example.com/', browser: 'Chrome' } }]);
  twinRig(); const fox = await openIn('example.com', 'fire'); assert.equal(fox, 'Opened example.com in Firefox.', 'a unique start'); assert.deepEqual(twins.apps.browsed.map(b => b.browser), ['Firefox']);
  twinRig(); const nope = await openIn('example.com', 'Netscape');
  assert.match(nope, /didn't happen/, 'she says it did not happen'); assert.match(nope, /Netscape/); assert.doesNotMatch(nope, /^Opened|^Searched/); assert.deepEqual(twins.apps.browsed, [], 'the twin opened nothing');
  twinRig(); const direct = await twinSays('apps', 'openURL', { url: 'https://example.com/', browser: 'Netscape' }); assert.deepEqual([direct.ok, direct.code], [false, 'not-found']);
  twinRig(); assert.deepEqual((await twinSays('apps', 'browsers', {})).value, { browsers: FIXTURE_BROWSERS.map(n => ({ name: n, path: `/Applications/${n}.app` })), default: 'Safari', fixture: true });
});

await provesAsync({ ...C, id: 'v6888.s3.c2.against_the_twin_a_library_hit_says_playing_and_a_miss_or_spotify_says_she_opened_the_search', sourceRef: 'mac/commands.ts mac.media.play executor, doneLine; fixture-senses.mjs media twin (play, FIXTURE_LIBRARY)' }, async () => {
  assert.deepEqual(FIXTURE_LIBRARY.map(t => t.title), ['Paper Lanterns']);
  twinRig(); const hit = await playIn('music', 'Paper Lanterns');
  assert.equal(hit, 'Playing “Paper Lanterns” by The Quiet Harbors in Music.'); assert.deepEqual(twins.media.played, [{ app: 'music', what: 'Paper Lanterns', kind: 'song', played: true, playingWaitSeconds: MEDIA_PLAYING_WAIT.usualSeconds, playSent: 1 }]);
  twinRig(); const miss = await playIn('music', 'Not In The Library');
  assert.equal(miss, 'I couldn\'t start “Not In The Library” myself, so I opened Music\'s search for it.'); assert.doesNotMatch(miss, /Playing/); assert.equal(twins.media.played[0]!.played, false);
  twinRig(); const spot = await playIn('spotify', 'Paper Lanterns');
  assert.equal(spot, 'I couldn\'t start “Paper Lanterns” myself, so I opened Spotify\'s search for it.', 'Spotify always searches, even for a title Music holds'); assert.doesNotMatch(spot, /Playing/); assert.equal(twins.media.played[0]!.played, false);
  for (const bad of [{ app: 'tv', what: 'x', kind: 'song' }, { app: 'music', what: '', kind: 'song' }, { app: 'music', what: 'x'.repeat(121), kind: 'song' }, { app: 'music', what: 'x', kind: 'podcast' }]) { twinRig(); const r = await twinSays('media', 'play', bad); assert.deepEqual([r.ok, r.code], [false, 'invalid'], JSON.stringify(bad)); assert.deepEqual(twins.media.played, []); }
});

/* ── C4: everyday commands run when he asks ── */
await provesAsync({ ...C, id: 'v6888.s3.c4.the_four_everyday_abilities_run_on_her_own_by_default_and_ask_first_when_he_set_it', sourceRef: 'capabilities/declared.ts defaultChoice; resolve.ts ownerCreateChoice; shortcutPrefs.ts setCapabilityAsksFirst' }, async () => {
  const four = [APP_OPEN_CAPABILITY, MEDIA_CAPABILITY, MEDIA_PLAY_CAPABILITY, BROWSER_CAPABILITY];
  const policyOf = async (id: string) => (await dispatchSnapshot(id)).entries.find(e => e.id === id)!;
  rig();
  for (const id of four) {
    const d = DECLARED_CAPABILITIES.find(x => x.id === id)!; assert.ok(d, `${id} is declared`); assert.equal(d.defaultChoice, 'free', `${id} is On her own by default`); assert.equal(d.egress === null, id !== 'mac.browser.open', 'v6.8.8.13 s1: a page or a search goes out from his browser'); assert.equal(d.residency, 'this-mac'); assert.equal(d.modelCallable, false);
    const e = await policyOf(id); assert.equal(e.readiness, 'ready', id); assert.equal(e.approval.policy, 'free', `${id}: runs when he asks`);
  }
  assert.equal(DECLARED_CAPABILITIES.find(x => x.id === MEDIA_PLAY_CAPABILITY)!.binding.op, 'play'); assert.equal(DECLARED_CAPABILITIES.find(x => x.id === BROWSER_CAPABILITY)!.binding.op, 'openURL'); assert.equal(DECLARED_CAPABILITIES.find(x => x.id === BROWSER_CAPABILITY)!.binding.module, 'apps');
  // a pill he set stands: Asks first for each, one at a time
  for (const id of four) {
    rig(); setCapabilityAsksFirst(id, true); resetDispatcherForTests(); setDispatchInputsForTests(inputs);
    assert.equal((await policyOf(id)).approval.policy, 'ask', `${id}: Asks first once he set it`);
    for (const other of four.filter(o => o !== id)) assert.equal((await policyOf(other)).approval.policy, 'free', `${other}: not moved by ${id}'s pill`);
  }
  // the timer, the event and the reminder are not moved by this
  for (const id of ['sense.calendar.create', 'sense.reminders.create']) { const d = DECLARED_CAPABILITIES.find(x => x.id === id)!; assert.ok(d, id); assert.notEqual(d.defaultChoice, 'free', `${id} keeps its pill (its own review card)`); }
  // an Asks-first browser command asks in one line and sends nothing; his yes is the existing path (v6887 s5)
  rig(); setCapabilityAsksFirst(BROWSER_CAPABILITY, true); resetDispatcherForTests(); setDispatchInputsForTests(inputs);
  const asked = await runMacCommands([{ kind: 'browser', browser: null, action: 'search', target: 'projectors', engine: null }], ctx().c, 'owner-intent');
  assert.equal(asked, 'Search Google for “projectors” in your browser? Say yes, or no.'); assert.deepEqual(native, [], 'nothing opened yet');
});

proves({ ...C, id: 'v6888.s3.c4.the_two_new_cards_and_the_timer_field_are_declared', sourceRef: 'capabilities/declared.ts mac.media.play, mac.browser.open, timer.set' }, () => {
  for (const id of [MEDIA_PLAY_CAPABILITY, BROWSER_CAPABILITY]) { const d = DECLARED_CAPABILITIES.find(x => x.id === id)!; assert.ok(d.title && d.description, `${id} has a title and a description`); assert.equal(d.effect, 'create'); assert.equal(d.provenance.declaredBy, 'code'); }
  const timer = DECLARED_CAPABILITIES.find(x => x.id === TIMER_SET_CAPABILITY)!; assert.deepEqual(timer.inputs.fields.map(f => f.name), ['seconds', 'label'], 'timer.set takes seconds (no minutes)');
});

/* ── C5: an event or a reminder is a command like the others ── */
await provesAsync({ ...C, id: 'v6888.s3.c5.add_event_and_add_reminder_reach_the_exact_drafts_with_his_words_from_the_tool_on_this_mac_and_the_read', sourceRef: 'turn/deepTools.ts macCommandOf; router/commandRead.ts commandOfReading; mac/commands.ts step → addEventFromWords / addReminderFromWords' }, async () => {
  const SAID = 'Add Dentist on Friday at 3 PM', REMIND = 'Remind me to call the venue tomorrow at 3 PM', TODAY = new Date(2030, 0, 9, 9, 0); // s10 (A2): a fixed today; the reader needs a whole draft
  assert.deepEqual(macCommandOf('add_event', {}, SAID), { kind: 'add_event', said: SAID }, 'the tool takes no arguments: his words'); assert.deepEqual(macCommandOf('on_this_mac', { kind: 'add_event' }, SAID), { kind: 'add_event', said: SAID });
  assert.deepEqual(macCommandOf('add_reminder', {}, REMIND), { kind: 'add_reminder', said: REMIND }); assert.deepEqual(macCommandOf('on_this_mac', { kind: 'add_reminder' }, REMIND), { kind: 'add_reminder', said: REMIND });
  assert.equal(macCommandOf('add_event', {}, ''), null, 'no words, no draft'); assert.equal(macCommandOf('add_reminder', {}, '   '), null);
  assert.deepEqual(commandOfReading(readingOf('calendar_event', {})!, `  ${SAID}  `, TODAY), { kind: 'add_event', said: SAID }, 'the read: his words, trimmed'); assert.deepEqual(commandOfReading(readingOf('reminder', {})!, REMIND, TODAY), { kind: 'add_reminder', said: REMIND });
  assert.equal(commandOfReading(readingOf('calendar_event', {})!, '', TODAY), null); assert.equal(commandOfReading(readingOf('reminder', {})!, '   ', TODAY), null);
  assert.equal(commandOfReading(readingOf('calendar_event', {})!, `${SAID} ${'x'.repeat(900)}`, TODAY)!.kind, 'add_event'); assert.equal((commandOfReading(readingOf('reminder', {})!, `${REMIND} ${'y'.repeat(900)}`, TODAY) as { said: string }).said.length, 500, 'bounded');
  for (const name of ['open_in_browser', 'add_event', 'add_reminder']) { assert.ok(MAC_COMMAND_TOOLS.has(name), `${name} is a Mac command tool`); assert.equal(TOOL_ACT[name], 'command'); }
  const kinds = (ON_THIS_MAC_TOOL.function.parameters.properties as Record<string, { description: string }>).kind!.description;
  for (const k of ['browser', 'add_event', 'add_reminder']) assert.ok(kinds.includes(k), `on_this_mac has ${k}`);
  assert.deepEqual(['open_in_browser', 'add_event', 'add_reminder'].filter(n => !offersOperation(spineTools(), n)), [], 'the three are in the one list');
  assert.ok(offeredActions(spineTools(), 'mac_hands').includes('browser') && offeredActions(spineTools(), 'calendar').includes('add_event') && offeredActions(spineTools(), 'reminders_timers').includes('add_reminder'));
  { const p = toolOf('calendar').function.parameters as { properties: Record<string, unknown>; required: readonly string[] }; for (const f of ['title', 'day', 'time']) assert.ok(f in p.properties, `add_event has ${f}`); assert.deepEqual([...p.required], ['action'], 'and none of the three is required'); }

  // the runner: his words go to the stub, done only when it was made
  const events: string[] = [], reminders: string[] = [];
  const addEvent = (async (said: string) => { events.push(said); return { text: 'Added “Dinner with Sam”: Friday.', reason: 'x', made: true }; }) as never, addReminder = (async (said: string) => { reminders.push(said); return { text: 'Made “Stretch” in Reminders.', reason: 'x', made: true }; }) as never;
  const a = ctx(), line = await runMacCommands([macCommandOf('add_event', {}, SAID)!], a.c, 'conductor', { addEvent, addReminder, snapshot: noSnapshot });
  assert.equal(line, 'Added “Dinner with Sam”: Friday.'); assert.deepEqual(events, [SAID]); assert.equal(a.routes[0]!.macCommand.kind, 'add_event'); assert.equal(a.routes[0]!.macCommand.outcome, 'done'); assert.equal(a.routes[0]!.macCommand.by, 'deep-brain');
  const b = ctx(), l2 = await runMacCommands([commandOfReading(readingOf('reminder', {})!, REMIND, TODAY)!], b.c, 'owner-intent', { addEvent, addReminder }); assert.equal(l2, 'Made “Stretch” in Reminders.'); assert.deepEqual(reminders, [REMIND]); assert.equal(b.routes[0]!.macCommand.outcome, 'done'); assert.equal(b.routes[0]!.macCommand.by, 'command-read');
  // not made: said as it is, never done, and a second command is not run
  const no = (async () => ({ text: 'Okay, I didn’t add “Dinner with Sam”. Nothing was written to your calendar.', reason: 'x', made: false })) as never;
  const c = ctx(), l3 = await runMacCommands([{ kind: 'add_event', said: SAID }, { kind: 'open_app', name: 'Notes' }], c.c, 'owner-intent', { addEvent: no, addReminder });
  assert.equal(l3, 'Okay, I didn’t add “Dinner with Sam”. Nothing was written to your calendar.'); assert.notEqual(c.routes[0]!.macCommand.outcome, 'done', 'a declined or unclear add is not done'); assert.equal(c.routes[0]!.macCommand.outcome, 'not-done'); assert.equal(c.routes[0]!.macCommand.notRun, 'open_app');
  // two: an add then another command, in his order, when it was made
  const d = ctx(), l4 = await runMacCommands([{ kind: 'add_reminder', said: REMIND }, TIMER(30, 'seconds')], d.c, 'owner-intent', { addEvent, addReminder, ...stub(timerValue()), snapshot: noSnapshot });
  assert.equal(l4, 'Made “Stretch” in Reminders. Timer set for 30 seconds.'); assert.equal(d.routes[0]!.macCommand.then.kind, 'set_timer');
});

await provesAsync({ ...C, id: 'v6888.s3.c5.the_drafts_make_an_event_and_a_reminder_and_add_it_again_is_one_per_conversation_whichever_path_asked', sourceRef: 'senses/calendarIntent.ts addEventFromWords, withCalendarRequests; senses/reminderCreate.ts addReminderFromWords' }, async () => {
  const brain = { respond: async (t: string) => `brain: ${t}` } as unknown as TaiResponder;
  const WORDS = 'Schedule a meeting with Sam tomorrow at 3pm';
  const declined = (async () => ({ status: 'declined' })) as never;
  const ran = (value: unknown) => (async () => ({ status: 'ran', result: { value } })) as never;
  // events: the exact draft, then his review; made only when written
  let r = await addEventFromWords(WORDS, ctx().c, { now: () => NOW, dispatch: declined, verifyWaitMs: 10 });
  assert.equal(r.made, false); assert.match(r.text, /^Okay, I didn’t add “Meeting with Sam”/); assert.match(r.reason, /declined/);
  r = await addEventFromWords(WORDS, ctx().c, { now: () => NOW, dispatch: ran({ created: true, calendar: 'Home' }), verifyWaitMs: 10 });
  assert.equal(r.made, true); assert.match(r.text, /^Added “Meeting with Sam” in Home: /);
  r = await addEventFromWords(WORDS, ctx().c, { now: () => NOW, dispatch: ran({ created: false }), verifyWaitMs: 10 }); assert.equal(r.made, false, 'a write the calendar did not confirm is not made'); assert.match(r.text, /didn’t confirm/);
  r = await addEventFromWords('Add something to my calendar', ctx().c, { now: () => NOW, dispatch: ran({ created: true }) }); assert.equal(r.made, false, 'an unclear draft asks what it needs'); assert.ok(r.text.length > 0);
  // v6.8.8.8 s7B (Gate L, L1c): the wrapper no longer answers the word rule: an add sentence goes on to the brain (the read and the add_event tool reach addEventFromWords)
  const w = ctx(), said = await withCalendarRequests(brain, { now: () => NOW, verifyWaitMs: 10, dispatch: ran({ created: true, calendar: 'Home' }) }).respond(WORDS, w.c);
  assert.equal(said, `brain: ${WORDS}`, 'no word rule takes an add sentence'); assert.deepEqual(w.routes, [], 'the wrapper wrote no route of its own');
  assert.equal(await withCalendarRequests(brain, { now: () => NOW }).respond('what is two plus two', ctx().c), 'brain: what is two plus two', 'a sentence that is no add goes on');
  // "add it again" is held for the conversation, whichever path asked first (the map is one, not per wrapper)
  resetCalendarRequestsForTests();
  const dup = (async () => ({ status: 'duplicate', duplicate: { title: 'Meeting with Sam', at: T0 } })) as never;
  const first = await addEventFromWords(WORDS, ctx('s-dup').c, { now: () => NOW, dispatch: dup }); assert.equal(first.made, false); assert.match(first.text, /^I didn’t add it again/);
  const again = ctx('s-dup'), twice = await withCalendarRequests(brain, { now: () => NOW, verifyWaitMs: 10, dispatch: ran({ created: true, calendar: 'Home' }) }).respond('add it again', again.c);
  assert.match(twice, /^Added “Meeting with Sam”/, 'a wrapper made later takes up the one the tool path left'); assert.equal(await withCalendarRequests(brain, { now: () => NOW }).respond('add it again', ctx('s-dup').c), 'brain: add it again', 'and it is single-use');
  assert.equal(await withCalendarRequests(brain, { now: () => NOW }).respond('add it again', ctx('s-other').c), 'brain: add it again', 'another conversation has none');
  resetCalendarRequestsForTests();
  // reminders
  const REM = 'Remind me to stretch in one minute';
  let q = await addReminderFromWords(REM, ctx().c, { now: () => NOW, dispatch: declined }); assert.equal(q.made, false); assert.match(q.text, /^Okay, I didn’t make “Stretch”/);
  q = await addReminderFromWords(REM, ctx().c, { now: () => NOW, dispatch: ran({ created: true, title: 'Stretch', list: 'Reminders', due: new Date(2031, 0, 6, 9, 1).toISOString(), allDay: false }), verifyWaitMs: 10 });
  assert.equal(q.made, true); assert.match(q.text, /^Made “Stretch” in Reminders, due /);
  q = await addReminderFromWords(REM, ctx().c, { now: () => NOW, dispatch: ran({ created: false }) }); assert.equal(q.made, false);
});

/* ── C6: what LocAI did is part of what a deep brain is sent next ── */
const user = (id: string, text: string, extra: Record<string, unknown> = {}) => ({ id, role: 'user', source: 'typed', recognizedOn: 'none', status: 'final', revisions: 0, startedAt: 1, updatedAt: 1, text, ...extra }) as unknown as TaiTurnV1;
const turn = (id: string, text: string, route: Record<string, unknown>, extra: Record<string, unknown> = {}) => ({ id, role: 'assistant', responseId: `r-${id}`, source: 'qwen-local', generatedText: text, heardText: '', status: 'final', delivery: 'heard', route, startedAt: 1, updatedAt: 1, ...extra }) as unknown as TaiTurnV1;
const DEED = turn('a1', 'Timer set for 30 seconds.', { answeredBy: 'none', host: { kind: 'status', whole: true }, macCommand: { kind: 'set_timer', outcome: 'done', by: 'command-read' } });
const sent = (turns: TaiTurnV1[], currentTurnId?: string) => qwenHistory(turns, currentTurnId, null);

proves({ ...C, id: 'v6888.s3.c6.hostDeed_reads_what_LocAI_did_from_the_turns_record_not_its_words', sourceRef: 'hostText.ts hostDeed, deedLine, hostPart' }, () => {
  const host = { kind: 'status', whole: true };
  for (const outcome of ['done', 'asked', 'declined', 'refused', 'failed', 'not-done']) assert.equal(hostDeed(turn('a', 'Some made-up line.', { host, macCommand: { kind: 'open_app', outcome, by: 'deep-brain' } })), 'Some made-up line.', `a Mac command (${outcome})`);
  for (const outcome of ['kept', 'corrected', 'already', 'not-kept']) assert.equal(hostDeed(turn('a', 'A keep line.', { host, kept: { outcome } })), 'A keep line.', `a keep (${outcome})`);
  for (const outcome of ['removed', 'failed', 'late']) assert.equal(hostDeed(turn('a', 'A keep line.', { host, kept: { outcome } })), null, `a keep that is ${outcome} is not carried`);
  assert.equal(hostDeed(turn('a', 'An errand line.', { host, errand: { id: 'e1', state: 'asking' } })), 'An errand line.', 'an errand started');
  assert.equal(hostDeed(turn('a', 'Checking the schedule…', { host })), null, 'a line that only narrates has no record of a deed'); assert.equal(hostDeed(turn('a', 'Her own answer.', { answeredBy: 'qwen', macCommand: { kind: 'open_app', outcome: 'done' } })), null, 'a turn with no host line has none to carry');
  assert.equal(hostDeed(user('u', 'Set a timer')), null, 'a user turn'); assert.equal(hostDeed(turn('a', '   ', { host, macCommand: { kind: 'time_left', outcome: 'done' } })), null, 'an empty line');
  const lead = turn('a', 'Reminder made. Then her answer follows here.', { host: { kind: 'status', leadChars: 14 }, macCommand: { kind: 'add_reminder', outcome: 'done' } }); assert.equal(hostDeed(lead), 'Reminder made.', 'only LocAI\'s part of the text'); assert.equal(hostPart('Her words. LocAI line.', { kind: 'status', tailChars: 11 }), 'LocAI line.');
  assert.equal(hostDeed(turn('a', `  ${'word '.repeat(200)}`, { host, macCommand: { kind: 'open_app', outcome: 'done' } }))!.length, 300, 'bounded to 300 characters');
  assert.equal(deedLine('Timer set for 30 seconds.'), `On that turn LocAI told ${PERSONA_RECORD.boss.name}: "Timer set for 30 seconds."`);
});

proves({ ...C, id: 'v6888.s3.c6.a_request_with_no_tools_is_given_the_deed_as_one_plain_line_in_that_turns_own_reply_and_a_narration_is_not_carried', sourceRef: 'qwenResponder.ts qwenHistory → turn/deepHistory.ts historyMessages → hostText.ts hostDeed, deedLine' }, () => {
  const line = deedLine('Timer set for 30 seconds.');
  const h = sent([user('u1', 'Set a timer for 30 seconds'), DEED, user('u2', 'How long is left?')], 'cur');
  assert.deepEqual(h.messages, [{ role: 'user', content: 'Set a timer for 30 seconds' }, { role: 'assistant', content: line }, { role: 'user', content: 'How long is left?' }], 'one plain line in that turn\'s own reply; his message is his words only');
  assert.ok(h.messages.every(m => !m.content.includes('[LocAI') && !m.content.includes('did this on that turn')), 'never bracketed'); assert.deepEqual(h.ids, ['u1', 'a1', 'u2']);
  assert.equal(sent([user('u1', 'Set a timer for 30 seconds'), DEED]).trailingNote, null, 'nothing is held for his next message'); assert.deepEqual(sent([user('u1', 'Set a timer for 30 seconds'), DEED]).messages.at(-1), { role: 'assistant', content: line });
  // a narration with no deed record is still held back from every model
  const narr = turn('a1', 'Checking the schedule…', { answeredBy: 'none', host: { kind: 'status', whole: true } });
  const n = sent([user('u1', 'What is on my schedule?'), narr, user('u2', 'ok?')]);
  assert.deepEqual(n.messages, [{ role: 'user', content: 'What is on my schedule?' }, { role: 'user', content: 'ok?' }]); assert.equal(n.trailingNote, null); assert.ok(!JSON.stringify(n).includes('Checking the schedule'));
  // her own words are as they were: answered turns come through as hers, with no note
  const hers = turn('a1', 'Lima.', { answeredBy: 'qwen' }), plain = sent([user('u1', 'Capital of Peru?'), hers, user('u2', 'Thanks')]);
  assert.deepEqual(plain.messages, [{ role: 'user', content: 'Capital of Peru?' }, { role: 'assistant', content: 'Lima.' }, { role: 'user', content: 'Thanks' }]); assert.equal(plain.trailingNote, null);
  // a deed turn that also carried her words after LocAI's line: her words first, then the plain line, in her turn's own reply
  const both = turn('a1', 'Timer set for 30 seconds. Good luck with the pasta.', { answeredBy: 'qwen', host: { kind: 'status', leadChars: 25 }, macCommand: { kind: 'set_timer', outcome: 'done', by: 'deep-brain' } });
  const b = sent([user('u1', 'Set a timer and wish me luck'), both, user('u2', 'Thanks')]);
  assert.deepEqual(b.messages, [{ role: 'user', content: 'Set a timer and wish me luck' }, { role: 'assistant', content: `Good luck with the pasta.\n\n${line}` }, { role: 'user', content: 'Thanks' }], 'her words, then LocAI\'s line; his next message is untouched');
  // a cut-short reply keeps its interrupted note (about her reply, so it stays at the start of his next message); the deed is in her turn
  const cut = turn('a1', 'Timer set for 30 seconds. Good luck with the pasta and the rest of it.', { answeredBy: 'qwen', host: { kind: 'status', leadChars: 25 }, macCommand: { kind: 'set_timer', outcome: 'done' } }, { delivery: 'interrupted', heardText: 'Timer set for 30 seconds. Good luck' });
  const ct = sent([user('u1', 'Set a timer'), cut, user('u2', 'Thanks')]).messages; assert.equal(ct.at(-1)!.content, `${interruptedNote('Good luck')}\n\nThanks`, 'the interrupted note is unchanged and carries no deed'); assert.ok(ct[1]!.content.endsWith(line), 'the deed is in the assistant turn');
  // the current turn's own record is not read back to it
  assert.deepEqual(sent([user('u1', 'Set a timer'), DEED], 'a1').messages, [{ role: 'user', content: 'Set a timer' }]); assert.equal(sent([user('u1', 'Set a timer'), DEED], 'a1').trailingNote, null);
  // two deeds in a row each sit in their own turn
  const D2 = turn('a2', 'Opened Notes.', { answeredBy: 'none', host: { kind: 'status', whole: true }, macCommand: { kind: 'open_app', outcome: 'done' } });
  const two = sent([user('u1', 'Timer'), DEED, user('u2', 'Open Notes'), D2, user('u3', 'Thanks')]).messages;
  assert.deepEqual(two.map(m => m.content), ['Timer', line, 'Open Notes', deedLine('Opened Notes.'), 'Thanks']);
});

proves({ ...C, id: 'v6888.s3.c6.the_paid_lane_gives_no_deed_for_a_turn_it_withheld', sourceRef: 'sourcePolicy.ts cloudSafeHistory ({ paid: true }) runs before qwenResponder.ts qwenHistory (the paid branch)' }, () => {
  const marked = turn('a1', 'Added “Dentist” in Home.', { answeredBy: 'none', host: { kind: 'status', whole: true }, macCommand: { kind: 'add_event', outcome: 'done' } }, { paidSources: ['calendar'] });
  const turns = [user('u1', 'Add the dentist to my calendar'), marked, user('u2', 'Thanks')];
  const off = cloudSafeHistory(turns, {}, { paid: true });
  assert.deepEqual(off.withheld.map(w => w.id), ['a1'], 'the paid lane withholds the turn that read his calendar');
  const h = sent(off.history); assert.ok(!JSON.stringify(h).includes('Dentist'), 'nothing of that turn, and no deed, is carried'); assert.equal(h.trailingNote, null); assert.ok(!h.messages.some(m => m.content.includes('LocAI told')));
  const on = sent(cloudSafeHistory(turns, { calendar: true }, { paid: true }).history); assert.ok(on.messages.some(m => m.role === 'assistant' && m.content.includes(deedLine('Added “Dentist” in Home.'))), 'with calendar allowed, the deed goes');
  const unmarked = sent(cloudSafeHistory([user('u1', 'Set a timer'), DEED, user('u2', 'Thanks')], {}, { paid: true }).history); assert.ok(unmarked.messages.some(m => m.role === 'assistant' && m.content.includes(deedLine('Timer set for 30 seconds.'))), 'a timer reads no source, so it is carried');
});

/* ── the types file for turn-done.mjs names every export (the last CI lane escalated UNCOVERED on it) ── */
proves({ claim: undefined as never, evidence: 'source-static', id: 'v6888.s3.c.turn_done_declaration_names_every_export', sourceRef: 'scripts/tai-native/turn-done.d.mts against turn-done.mjs' }, () => {
  const js = readFileSync('scripts/tai-native/turn-done.mjs', 'utf8'), d = readFileSync('scripts/tai-native/turn-done.d.mts', 'utf8');
  const exported = [...js.matchAll(/^export (?:async )?(?:function\*?|const|let|class) (\w+)/gm)].map(m => m[1]!);
  assert.ok(exported.length >= 3, 'the module has exports');
  const named = new Set([...d.matchAll(/export (?:declare )?(?:function|const|interface|type) (\w+)/g)].map(m => m[1]));
  assert.deepEqual(exported.filter(k => !named.has(k)), [], 'scripts/tai-native/turn-done.d.mts declares every export of scripts/tai-native/turn-done.mjs');
});

finishEvidenceSuite('v6.8.8.8 session 3 Gate C — a timer of any length, play something he names, a page or a search, everyday commands on her own, an event or a reminder as a command, what LocAI did is one plain line for a request with no tools');
