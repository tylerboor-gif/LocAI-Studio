// v6.8.8.8 session 9, Gate Y (tests/ side): Ty's second spoken run, 12-12.
// Y1a  whoReadLabel lives in brains/deepBrainNames.ts (which imports nothing) and conversationBrains.ts re-exports it.
// Y2   a timer set on this Mac needs its unit in his words (router/commandRead.ts groundCheck, readCommand).
// Y3   a play in Music is of something in his Music library (commandCheck facts.library, ReadChoices.libraryHas, readKindsNow
//      with setLibraryReady, mac/musicLibrary.ts: off at first, its line, readMusicLibrary, musicLibraryHas, musicTopNames).
// Y4   his shortcuts are read again once his Mac-side preferences attach (shortcutPrefs.ts), and vocabularyNow's shape and limits.
// Y6   the early yes or no is in hand at the close (floor/earlyStart.ts sameTurnWords, takeEarlyOf; router/router.ts
//      withEarlyGate; telemetry/turnRecorder.ts turnBreakdown; brains/hybridBrain.ts: no early routing decision under deep-first).
// Real modules. Stubbed: the asks and the reader's tools (stand-ins for Apple's model), the native transport (never answers), and
// for his Music library the stand-in Senses' media twin (scripts/tai-native/fixture-senses.mjs, rule 22: it holds the library, its
// key and its refusal; this file holds none). Made-up sentences, names and times, never today's date. No Mac, no model, no network. $0.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { readFileSync } from 'node:fs';
import { createSensesTwins } from '../../scripts/tai-native/fixture-senses.mjs';
import { whoReadLabel } from '../../src/utils/tai/brains/deepBrainNames';
import { whoReadLabel as whoReadViaConversation } from '../../src/utils/tai/conversationBrains';
import { commandCheck, groundCheck, readCommand, readKindsNow, setLibraryReady, resetCommandKindsForTests, READ_KINDS, type CommandAsk, type CommandAskTools, type CommandFacts, type ReadChoices } from '../../src/utils/tai/router/commandRead';
import { createTypedRouter, earlyCommandGate, withEarlyGate, EARLY_COMMAND_GATE, type Decide, type Facts, type CommandReadDeps } from '../../src/utils/tai/router/router';
import type { MacCommand } from '../../src/utils/tai/mac/macCommand';
import { musicLibraryOn, musicLibraryHas, musicLibraryLine, musicLibraryReady, musicLibraryState, musicTopNames, readMusicLibrary, resetMusicLibraryForTests, setMusicLibraryOn, musicLibraryReady as libraryReadyNow } from '../../src/utils/tai/mac/musicLibrary';
import { nativeInvoke, setNativeTransportForTests } from '../../src/utils/tai/nativeClient';
import { attachMacPrefs, detachMacPrefsForTests, taiPrefSet } from '../../src/utils/tai/prefsStore';
import { loadShortcutPrefs, resetShortcutPrefsForTests } from '../../src/utils/tai/shortcutPrefs';
import { vocabularyNow } from '../../src/utils/tai/appleSpeechAdapter';
import { beginEarly, earlyBegun, earlyKey, registerEarlyWork, resetEarlyStartForTests, sameTurnWords, takeEarly, takeEarlyOf } from '../../src/utils/tai/floor/earlyStart';
import { actQuestionLean } from '../../src/utils/tai/router/commandRead';
import { turnBreakdown } from '../../src/utils/tai/telemetry/turnRecorder';
import { createHybridBrain } from '../../src/utils/tai/brains/hybridBrain';
import type { TaiResponder, TaiResponderContext } from '../../src/utils/tai/responder';
import { proves, provesAsync, finishEvidenceSuite } from '../support/evidence';
import { ALONE_COMMAND_KINDS } from '../../src/utils/tai/router/commandRead';
// v6.9.1 s1 (rule 19): no kind is read on this Mac by default now (LIVE_COMMAND_KINDS is []); the read is kept, so it is proven with the
// kinds lit, as when he puts them on this Mac (ALONE_COMMAND_KINDS is the same seven, in the same order, that were live before).
resetCommandKindsForTests(ALONE_COMMAND_KINDS);

const C = { claim: undefined as never, evidence: 'production-behavior' as const };
const tick = (ms = 5) => new Promise<void>(r => setTimeout(r, ms));
const timer = (amount: number, unit: 'minutes' | 'hours', label: string | null = null): MacCommand => ({ kind: 'set_timer', ms: amount * (unit === 'hours' ? 3_600_000 : 60_000), amount, unit, label });
const play = (what: string, app: 'music' | 'spotify' = 'music'): MacCommand => ({ kind: 'play', app, what, whatIs: 'unsure' });
const yes: CommandAsk = async () => ({ values: { act: true }, ms: 1 });
const toolsOf = (calls: Array<{ name: string; arguments: Record<string, unknown> }>): CommandAskTools => (async () => ({ calls, ms: 2, order: 'model' as const })) as CommandAskTools;

/* ── Y1a: who read a turn ── */
proves({ ...C, id: 'v6888.s9.y1a.whoReadLabel_says_the_on_device_read_and_that_LocAI_did_it_and_nothing_for_any_other_turn', sourceRef: 'brains/deepBrainNames.ts whoReadLabel' }, () => {
  assert.equal(whoReadLabel({ answeredBy: 'none', route: { macCommand: { by: 'command-read' } } }), 'Apple on device read it; LocAI did it');
  assert.equal(whoReadLabel({ route: { answeredBy: 'none', macCommand: { by: 'command-read' } } }), 'Apple on device read it; LocAI did it', 'answeredBy on the route says the same');
  assert.equal(whoReadLabel({ answeredBy: 'none', route: { deepBrain: 'pcc', macCommand: { by: 'deep-brain' } } }), 'Private cloud read it; LocAI did it', 'a deep brain read it: named');
  assert.equal(whoReadLabel({ answeredBy: 'qwen', route: { macCommand: { by: 'command-read' } } }), null, 'a turn a brain answered');
  assert.equal(whoReadLabel({ answeredBy: 'apple' }), null); assert.equal(whoReadLabel({ answeredBy: 'none', route: null }), null, 'nothing recorded says who');
  assert.equal(whoReadLabel({}), null);
});
proves({ ...C, evidence: 'source-static', id: 'v6888.s9.y1a.conversationBrains_re_exports_the_same_function_and_deepBrainNames_imports_only_the_profile_list', sourceRef: 'conversationBrains.ts (export { whoReadLabel }), brains/deepBrainNames.ts (no import)' }, () => {
  assert.equal(whoReadViaConversation, whoReadLabel, 'one function, two doors');
  const src = readFileSync('src/utils/tai/brains/deepBrainNames.ts', 'utf8');
  // v6.8.8.9 s5 (0.3): the brain's name reads the seated local model's name, so the one import is the profile list (data: a JSON file and pure reads)
  assert.deepEqual([...src.matchAll(/^\s*import\s[^;]*from\s+['"]([^'"]+)['"]/gm)].map(m => m[1]), ['../localModels'], 'deepBrainNames.ts imports only the local model profile list');
  assert.ok(!/\brequire\(/.test(src) && !/\bimport\(/.test(src), 'and nothing dynamic');
});

/* ── Y2: a timer's unit is his word ── */
proves({ ...C, id: 'v6888.s9.y2.groundCheck_a_timers_unit_must_be_a_word_he_said_singular_or_plural_and_a_cancel_is_unchanged', sourceRef: 'router/commandRead.ts groundCheck (set_timer, cancel_timer)' }, () => {
  assert.equal(groundCheck(timer(2, 'hours'), 'Set a timer for 2 hours.'), null, 'hours said');
  assert.equal(groundCheck(timer(1, 'hours'), 'Set a timer for an hour.'), null, 'hour said: the plural is tolerated');
  assert.equal(groundCheck(timer(5, 'minutes'), 'Set a timer for five minutes.'), null);
  const bins = groundCheck(timer(8, 'hours'), 'Remind me to take the bins out tomorrow at 8 PM');
  assert.ok(bins && /hours/.test(bins), `"8 hours" from a reminder's clock time is refused and names the unit: ${bins}`);
  assert.equal(bins, 'the timer\'s unit "hours" is not a word he said');
  const two = groundCheck(timer(120, 'minutes'), 'Set a timer for 2 hours.');
  assert.ok(two && /minutes/.test(two), `"120 minutes" read from "2 hours" is refused and names the unit: ${two}`);
  assert.equal(groundCheck({ kind: 'cancel_timer', label: null }, 'Cancel the timer.'), null, 'cancel_timer: unchanged, no unit');
  assert.equal(groundCheck({ kind: 'cancel_timer', label: 'bread' }, 'Cancel the timer.'), '"bread" is not a word he said', 'a label he never said: unchanged');
  assert.equal(groundCheck({ kind: 'cancel_timer', label: null }, 'Anything at all.'), null);
  assert.equal(groundCheck(timer(5, 'minutes', 'bread'), 'Set a timer for five minutes.'), '"bread" is not a word he said', 'a label is checked before the unit, as before');
});
await provesAsync({ ...C, id: 'v6888.s9.y2.through_readCommand_a_timer_with_a_unit_he_did_not_say_gives_no_command_and_a_check_why', sourceRef: 'router/commandRead.ts readCommand → settle (groundCheck → check: …)' }, async () => {
  const call = (amount: string, unit: string) => [{ name: 'timer', arguments: { action: 'set', amount, unit } }];
  const read = (said: string, calls: Array<{ name: string; arguments: Record<string, unknown> }>) => readCommand(said, { candidate: 'simple', ask: yes, askTools: toolsOf(calls), choices: {} });
  // s9A (C5): a sentence with a clock time is read again without the timer tool (gate C proves it); this one has none, so the check's why stays
  const bins = await read('Remind me to take the bins out tomorrow morning', call('8', 'hours'));
  assert.deepEqual(bins.commands, [], 'no command'); assert.ok(bins.trace.why?.startsWith('check:'), `why: ${bins.trace.why}`); assert.match(String(bins.trace.why), /hours/);
  assert.match(String(bins.tried), /did not do it: the timer's unit "hours" is not a word he said/, 'and what was tried goes to the deep brain');
  const two = await read('Set a timer for 2 hours.', call('120', 'minutes'));
  assert.deepEqual(two.commands, [{ kind: 'set_timer', ms: 7_200_000, amount: 2, unit: 'hours', label: null }], 's10Z (F5b): 120 minutes with "2 hours" in his sentence is set in his unit'); assert.equal(two.trace.why, null); assert.deepEqual(two.trace.timerUnit, { read: '120 minutes', set: '2 hours' });
  const nine = await read('Set a timer for 9 hours.', call('120', 'minutes'));   // 2 is not in his sentence: still refused
  assert.deepEqual(nine.commands, []); assert.ok(nine.trace.why?.startsWith('check:'), String(nine.trace.why));
  const ok = await read('Set a timer for 8 hours.', call('8', 'hours'));
  assert.deepEqual(ok.commands.map(c => c.kind), ['set_timer']); assert.equal(ok.trace.why, null); assert.equal((ok.commands[0] as { unit: string }).unit, 'hours');
  const cancel = await readCommand('Cancel the timer.', { candidate: 'simple', ask: yes, askTools: toolsOf([{ name: 'timer', arguments: { action: 'cancel' } }]), choices: { timersRunning: () => 1 } });
  assert.deepEqual(cancel.commands.map(c => c.kind), ['cancel_timer'], 'a cancel is read as before');
});

/* ── Y3: a play is of something in his library ── */
proves({ ...C, id: 'v6888.s9.y3.commandCheck_a_music_play_is_refused_when_its_name_is_not_in_his_library_or_it_was_not_read_and_passes_when_it_is', sourceRef: 'router/commandRead.ts commandCheck (facts.library)' }, () => {
  const lib = (v: boolean | null): CommandFacts => ({ library: new Map([['short trip', v]]) });
  const no = commandCheck(play('short trip'), lib(false)); assert.ok(no && /not in his Music library/.test(no), String(no));
  const unread = commandCheck(play('short trip'), lib(null)); assert.ok(unread && /was not read/.test(unread), String(unread));
  assert.equal(commandCheck(play('short trip'), lib(true)), null, 'in his library: passes');
  assert.equal(commandCheck(play('short trip'), {}), null, 'no library fact asked: untouched');
  assert.equal(commandCheck(play('short trip', 'spotify'), lib(false)), null, 'a play in Spotify is not held to his Music library');
  assert.equal(commandCheck({ kind: 'media', app: 'music', action: 'pause' }, lib(false)), null, 'a media control is untouched');
  assert.equal(commandCheck({ kind: 'open_app', name: 'Notes' }, lib(false)), null, 'another kind is untouched'); assert.equal(commandCheck(timer(5, 'minutes'), lib(false)), null);
});
await provesAsync({ ...C, id: 'v6888.s9.y3.through_readCommand_a_play_of_a_name_not_in_his_library_is_no_command_and_one_in_it_is', sourceRef: 'router/commandRead.ts readCommand → commandFacts (choices.libraryHas) → settle' }, async () => {
  const said = 'I am planning a short trip to the coast, what should I pack first?';
  const call = [{ name: 'play', arguments: { what: 'short trip', what_is: 'unsure' } }];
  const read = (libraryHas: ReadChoices['libraryHas'], text = said) => readCommand(text, { candidate: 'simple', ask: yes, askTools: toolsOf(call), choices: libraryHas ? { libraryHas } : {} });
  const asked: string[] = [];
  const notHis = await read(name => { asked.push(name); return false; });
  assert.deepEqual(notHis.commands, [], 'no command'); assert.equal(notHis.trace.why, 'check: "short trip" is not in his Music library'); assert.deepEqual(asked, ['short trip'], 'asked once, of the name the reader gave');
  const unread = await read(() => null); assert.deepEqual(unread.commands, []); assert.equal(unread.trace.why, 'check: his Music library was not read');
  const boom = await read(() => { throw new Error('senses down'); }); assert.deepEqual(boom.commands, [], 'a library that cannot be asked is not read as his');
  const his = await read(async () => true, 'Play short trip.'); assert.deepEqual(his.commands, [{ kind: 'play', app: 'music', what: 'short trip', whatIs: 'unsure' }]); assert.equal(his.trace.why, null);
  const spotify = await readCommand('Play short trip on Spotify.', { candidate: 'simple', ask: yes, askTools: toolsOf([{ name: 'play', arguments: { what: 'short trip', what_is: 'unsure', app: 'spotify' } }]), choices: { libraryHas: () => false } });
  assert.deepEqual(spotify.commands.map(c => c.kind), ['play'], 'Spotify is never asked of his Music library');
});
proves({ ...C, id: 'v6888.s9.y3.readKindsNow_drops_play_while_his_library_is_not_read_and_keeps_it_when_it_is', sourceRef: 'router/commandRead.ts readKindsNow, setLibraryReady' }, () => {
  resetCommandKindsForTests(ALONE_COMMAND_KINDS);
  try {
    setLibraryReady(() => false); assert.ok(!readKindsNow().includes('play'), 'no library read: no play'); assert.ok(readKindsNow().includes('timer'), 'the other kinds stay');
    setLibraryReady(() => true); assert.ok(readKindsNow().includes('play'), 'library read: play kept');
    assert.ok(READ_KINDS.includes('play'));
  } finally { setLibraryReady(libraryReadyNow); resetCommandKindsForTests(ALONE_COMMAND_KINDS); }   // the router registers musicLibraryReady at its load
});

/* the page's own Music library state, through injected invokes and the stand-in Senses' media twin */
const LIB_KEY = 'locai:tai:music-library:v1';
const pillOn = (on: boolean) => { taiPrefSet(LIB_KEY, JSON.stringify({ version: 1, on })); resetMusicLibraryForTests(null); };
const twinInvoke = (...behave: string[]): { invoke: typeof nativeInvoke; calls: Array<{ op: string; args: Record<string, unknown> }> } => {
  const media = createSensesTwins({ behave: new Set(behave), now: () => Date.UTC(2031, 0, 6, 9) }).media, calls: Array<{ op: string; args: Record<string, unknown> }> = [];
  const invoke = (async (_app: string, _module: string, op: string, args: Record<string, unknown> = {}) => {
    calls.push({ op, args });
    return new Promise((resolve, reject) => media.invoke({ op, args, finish: (v: unknown) => resolve({ result: v, receipt: {} }), fail: (code: string, message: string) => reject(Object.assign(new Error(message), { code })) }));
  }) as unknown as typeof nativeInvoke;
  return { invoke, calls };
};
proves({ ...C, id: 'v6888.s9.y3.musicLibrary_is_off_by_default_nothing_is_asked_and_a_name_is_not_read_as_his', sourceRef: 'mac/musicLibrary.ts musicLibraryOn, musicLibraryHas, musicLibraryReady, musicTopNames' }, () => {
  taiPrefSet(LIB_KEY, null); resetMusicLibraryForTests(null);
  assert.equal(musicLibraryOn(), false); assert.equal(musicLibraryReady(), false); assert.equal(musicLibraryState(), null);
  assert.deepEqual(musicTopNames(), { playlists: [], artists: [], albums: [] });
});
await provesAsync({ ...C, id: 'v6888.s9.y3.musicLibraryHas_with_the_pill_off_is_null_and_never_calls_the_invoke', sourceRef: 'mac/musicLibrary.ts musicLibraryHas' }, async () => {
  taiPrefSet(LIB_KEY, null); resetMusicLibraryForTests(null);
  let called = 0; const spy = (async () => { called++; return { result: { readable: true, has: true }, receipt: {} }; }) as unknown as typeof nativeInvoke;
  assert.equal(await musicLibraryHas('Paper Lanterns', spy), null); assert.equal(called, 0, 'the pill is off: LocAI Senses is not asked');
  assert.equal(await readMusicLibrary(spy), null, 'and the library is not read'); assert.equal(called, 0);
  pillOn(true);
  try {
    assert.equal(await musicLibraryHas('   ', spy), null, 'a blank name is never his'); assert.equal(called, 0);
    assert.equal(await musicLibraryHas('Paper Lanterns', spy), true); assert.equal(called, 1);
    const no = (async () => ({ result: { readable: true, has: false }, receipt: {} })) as unknown as typeof nativeInvoke, unreadable = (async () => ({ result: { readable: false, has: true }, receipt: {} })) as unknown as typeof nativeInvoke, down = (async () => { throw new Error('down'); }) as unknown as typeof nativeInvoke;
    assert.equal(await musicLibraryHas('short trip', no), false); assert.equal(await musicLibraryHas('short trip', unreadable), null, 'macOS refused: not read'); assert.equal(await musicLibraryHas('short trip', down), null, 'LocAI Senses did not answer: not read');
  } finally { pillOn(false); taiPrefSet(LIB_KEY, null); }
});
proves({ ...C, id: 'v6888.s9.y3.musicLibraryLine_off_unreadable_and_readable_and_it_never_holds_a_name', sourceRef: 'mac/musicLibrary.ts musicLibraryLine' }, () => {
  const top = { playlists: ['Morning Drive'], artists: ['The Quiet Harbors'], albums: ['Low Tide'] };
  const off = musicLibraryLine(false, null); assert.match(off, /Off: nothing is read/);
  assert.match(musicLibraryLine(true, null), /Reading your library/);
  const refused = musicLibraryLine(true, { readable: false, names: 0, error: 'library-unreadable', top: { playlists: [], artists: [], albums: [] } });
  assert.match(refused, /System Settings › Privacy & Security › Media & Apple Music › LocAI Senses/); assert.match(refused, /Nothing was read/);
  assert.match(musicLibraryLine(true, { readable: false, names: 0, error: 'not-compiled', top: { playlists: [], artists: [], albums: [] } }), /cannot read your library/);
  assert.match(musicLibraryLine(true, { readable: false, names: 0, error: 'unreachable', top: { playlists: [], artists: [], albums: [] } }), /did not answer/);
  const ok = musicLibraryLine(true, { readable: true, names: 3, error: null, top });
  assert.match(ok, /\b3 names read on this Mac; none leave it/);
  for (const line of [off, refused, ok]) for (const name of [...top.playlists, ...top.artists, ...top.albums, 'Paper Lanterns']) assert.ok(!line.includes(name), `the line holds no name: ${name}`);
});
await provesAsync({ ...C, id: 'v6888.s9.y3.readMusicLibrary_sets_the_state_from_the_invoke_and_musicTopNames_follows_the_pill_and_the_read', sourceRef: 'mac/musicLibrary.ts readMusicLibrary, musicLibraryReady, musicTopNames, setMusicLibraryOn' }, async () => {
  const top = { playlists: ['Morning Drive'], artists: ['The Quiet Harbors'], albums: ['Low Tide'] };
  const seen: Array<{ app: string; module: string; op: string; args: unknown }> = [];
  const invoke = (async (app: string, module: string, op: string, args: unknown) => { seen.push({ app, module, op, args }); return { result: { readable: true, names: 3, top }, receipt: {} }; }) as unknown as typeof nativeInvoke;
  pillOn(true);
  try {
    assert.equal(musicLibraryReady(), false, 'on but not read yet'); assert.deepEqual(musicTopNames(), { playlists: [], artists: [], albums: [] });
    const s = await readMusicLibrary(invoke);
    assert.deepEqual(seen, [{ app: 'senses', module: 'media', op: 'library', args: { top: true } }], 'LocAI Senses is asked for the counts and the top names');
    assert.deepEqual([s?.readable, s?.names, s?.error], [true, 3, null]); assert.equal(musicLibraryReady(), true); assert.deepEqual(musicLibraryState()?.top, top);
    assert.deepEqual(musicTopNames(), top, 'the top names, while the pill is on and the library read');
    const refusedRead = await readMusicLibrary((async () => ({ result: { readable: false, names: 9, error: 'library-unreadable', top }, receipt: {} })) as unknown as typeof nativeInvoke);
    assert.deepEqual([refusedRead?.readable, refusedRead?.error], [false, 'library-unreadable']); assert.equal(musicLibraryReady(), false, 'refused: a play is not read on this Mac'); assert.deepEqual(musicTopNames(), { playlists: [], artists: [], albums: [] }, 'and no name is kept');
    const unreachable = await readMusicLibrary((async () => { throw new Error('down'); }) as unknown as typeof nativeInvoke); assert.equal(unreachable?.error, 'unreachable');
    await readMusicLibrary(invoke); assert.equal(musicLibraryReady(), true);
    taiPrefSet(LIB_KEY, JSON.stringify({ version: 1, on: false }));   // his pill off: what was read is not given out
    assert.equal(musicLibraryReady(), false); assert.deepEqual(musicTopNames(), { playlists: [], artists: [], albums: [] }); assert.equal(musicLibraryState(), null);
  } finally { pillOn(false); taiPrefSet(LIB_KEY, null); }
});
await provesAsync({ ...C, id: 'v6888.s9.y3.the_pill_on_asks_LocAI_Senses_once_and_off_drops_what_was_read', sourceRef: 'mac/musicLibrary.ts setMusicLibraryOn (nativeInvoke senses media library {top:true}); nativeClient.ts setNativeTransportForTests' }, async () => {
  const bodies: Array<Record<string, unknown>> = [];
  setNativeTransportForTests((async (_url: string, init?: { body?: string }) => { try { bodies.push(JSON.parse(String(init?.body ?? '{}'))); } catch { /* none */ } return new Response('{}', { status: 503 }); }) as never);
  taiPrefSet(LIB_KEY, null); resetMusicLibraryForTests(null);
  try {
    setMusicLibraryOn(true); assert.equal(musicLibraryOn(), true);
    const s = await readMusicLibrary();   // the one read already under way
    assert.deepEqual(bodies.map(b => [b.app, b.module, b.op, b.args]), [['senses', 'media', 'library', { top: true }]], 'one read, of the counts and top names');
    assert.equal(s?.error, 'unreachable', 'the launcher did not answer: nothing read'); assert.equal(musicLibraryReady(), false); assert.match(musicLibraryLine(true, musicLibraryState()), /did not answer/);
    setMusicLibraryOn(false); assert.equal(musicLibraryOn(), false); assert.equal(musicLibraryState(), null);
  } finally { setNativeTransportForTests(null); taiPrefSet(LIB_KEY, null); resetMusicLibraryForTests(null); }
});
await provesAsync({ ...C, id: 'v6888.s9.y3.through_the_stand_in_senses_the_library_counts_answers_has_and_a_refusal_reads_as_unreadable', sourceRef: 'scripts/tai-native/fixture-senses.mjs media twin op library (has, top, behave music-library-refused); mac/musicLibrary.ts' }, async () => {
  pillOn(true);
  try {
    const ok = twinInvoke(); const s = await readMusicLibrary(ok.invoke);
    assert.equal(s?.readable, true); assert.ok((s?.names ?? 0) > 0, 'the stand-in counts its library'); assert.ok(s!.top.artists.length > 0);
    assert.equal(await musicLibraryHas('the quiet harbors', ok.invoke), true, 'a name of his library, by the one key'); assert.equal(await musicLibraryHas('short trip', ok.invoke), false);
    assert.deepEqual(ok.calls.map(c => Object.keys(c.args)), [['top'], ['has'], ['has']]);
    resetMusicLibraryForTests(null);
    const refused = twinInvoke('music-library-refused'); const r = await readMusicLibrary(refused.invoke);
    assert.deepEqual([r?.readable, r?.error], [false, 'library-unreadable']); assert.equal(musicLibraryReady(), false); assert.match(musicLibraryLine(true, r!), /System Settings › Privacy & Security › Media & Apple Music › LocAI Senses/);
    assert.equal(await musicLibraryHas('the quiet harbors', refused.invoke), null, 'refused: not read as his');
  } finally { pillOn(false); taiPrefSet(LIB_KEY, null); }
});

/* ── Y4: his shortcuts after his preferences load; the words to expect ── */
const SHORTCUTS_KEY = 'locai:tai:shortcuts:v1';
proves({ ...C, id: 'v6888.s9.y4.shortcutPrefs_read_again_when_the_mac_side_preferences_attach', sourceRef: 'shortcutPrefs.ts loadShortcutPrefs, subscribeTaiPrefs (key *); prefsStore.ts attachMacPrefs' }, () => {
  detachMacPrefsForTests(); resetShortcutPrefsForTests();
  try {
    assert.deepEqual(loadShortcutPrefs().shortcuts, [], 'the browser copy is empty: nothing approved yet');
    const doc = { version: 1, shortcuts: [{ name: 'Morning brief', approval: 'ask', firstSeenAt: 1_000, lastSeenAt: 2_000, missing: false }], listedAt: 2_000, folderMissing: false };
    attachMacPrefs({ [SHORTCUTS_KEY]: JSON.stringify(doc) }, () => {});
    const after = loadShortcutPrefs();
    assert.deepEqual(after.shortcuts.map(s => [s.name, s.approval]), [['Morning brief', 'ask']], 'the next read is the Mac\'s copy, not the first one kept');
    assert.equal(after.listedAt, 2_000);
  } finally { detachMacPrefsForTests(); resetShortcutPrefsForTests(); }
});
proves({ ...C, id: 'v6888.s9.y4.vocabularyNow_returns_shortcuts_playlists_artists_albums_and_loaded_with_the_limits_30_20_40_20', sourceRef: 'appleSpeechAdapter.ts vocabularyNow' }, () => {
  const n = (p: string, k: number) => Array.from({ length: k }, (_, i) => `${p} ${i}`);
  const v = vocabularyNow(() => n('Shortcut', 45).map(name => ({ name })), () => ({ playlists: n('Playlist', 30), artists: n('Artist', 60), albums: n('Album', 30) }), () => true);
  assert.deepEqual(Object.keys(v).sort(), ['albums', 'artists', 'leftOut', 'loaded', 'playlists', 'shortcuts']);   // s9A (E4): leftOut, the filters' counts
  assert.deepEqual([v.shortcuts.length, v.playlists.length, v.artists.length, v.albums.length, v.loaded], [30, 20, 40, 20, true]);
  assert.deepEqual([v.shortcuts[29], v.playlists[19], v.artists[39], v.albums[19]], ['Shortcut 29', 'Playlist 19', 'Artist 39', 'Album 19']);
  const few = vocabularyNow(() => [{ name: 'Lights out' }], () => ({ playlists: ['Morning Drive'], artists: [], albums: ['Low Tide'] }), () => false);
  const { leftOut, ...rest } = few;   // s9A (E4): leftOut is the filters' counts (shortcutFilterCounts); its own proof is in v6888-s9a-gate-e.ts
  assert.deepEqual(rest, { shortcuts: ['Lights out'], playlists: ['Morning Drive'], artists: [], albums: ['Low Tide'], loaded: false });
  assert.ok(leftOut && Object.values(leftOut).every(Number.isInteger), 'whole numbers only');
});

/* ── Y6: the early yes or no ── */
const PARTIAL = 'remind me to take the trash out tomorrow at 8 pm';
proves({ ...C, id: 'v6888.s9.y6.sameTurnWords_a_re_formed_final_is_the_same_turn_another_turns_words_or_a_far_shorter_partial_are_not', sourceRef: 'floor/earlyStart.ts sameTurnWords, earlyKey' }, () => {
  assert.equal(sameTurnWords(earlyKey(PARTIAL), earlyKey('remind me to take the trash out tomorrow at 8 p m')), true, '"8 pm" re-formed as "8 p m"');
  assert.equal(sameTurnWords(earlyKey(PARTIAL), earlyKey(PARTIAL)), true);
  assert.equal(sameTurnWords(earlyKey(PARTIAL), earlyKey('what is the weather like in lisbon today')), false, 'a previous turn\'s words');
  assert.equal(sameTurnWords(earlyKey('remind me to'), earlyKey('remind me to take the trash out tomorrow at 8 pm please')), false, 'a partial far shorter than the final');
  assert.equal(sameTurnWords(earlyKey('go'), earlyKey('go go go go go go go go go go')), false, 'every word of the final is in the partial, but the partial is a tenth of it');
  assert.equal(sameTurnWords('', earlyKey(PARTIAL)), false); assert.equal(sameTurnWords(earlyKey(PARTIAL), ''), false);
});
await provesAsync({ ...C, id: 'v6888.s9.y6.takeEarlyOf_with_a_mismatched_final_aborts_only_that_works_signal_and_the_other_is_still_takeable', sourceRef: 'floor/earlyStart.ts takeEarlyOf (per-work signals)' }, async () => {
  resetEarlyStartForTests();
  const signals: Record<string, AbortSignal> = {};
  const un = ['alpha', 'beta'].map(name => registerEarlyWork(name, async (_text, signal) => { signals[name] = signal; return name; }));
  try {
    beginEarly(PARTIAL); await tick(1);
    assert.equal(takeEarlyOf('alpha', 'what is the weather like in lisbon today'), null, 'other words: nothing for that work');
    assert.equal(signals.alpha!.aborted, true, 'its own work was cancelled'); assert.equal(signals.beta!.aborted, false, 'the other work was not');
    const beta = takeEarlyOf<string>('beta', PARTIAL.replace(/ pm$/, ' PM.'));
    assert.ok(beta, 'the other work is still takeable by the matching text'); assert.equal(await beta!.result, 'beta'); assert.equal(signals.beta!.aborted, false, 'a taken work keeps its signal');
    assert.equal(takeEarlyOf('beta', PARTIAL), null, 'and it is taken once');
  } finally { for (const f of un) f(); resetEarlyStartForTests(); }
});
await provesAsync({ ...C, id: 'v6888.s9.y6.takeEarlyOf_sameTurn_adopts_a_re_formed_final_and_says_inHand_only_when_the_work_had_settled', sourceRef: 'floor/earlyStart.ts takeEarlyOf ({ sameTurn }, EarlyTaken.inHand)' }, async () => {
  const refinal = 'remind me to take the trash out tomorrow at 8 p m';
  resetEarlyStartForTests();
  let release: (v: string) => void = () => {};
  const un = [registerEarlyWork<string>('quick', async () => 'quick-answer'), registerEarlyWork<string>('slow', () => new Promise<string>(r => { release = r; }))];
  try {
    beginEarly(PARTIAL); await tick(1);   // the quick work has settled; the slow one has not
    const quick = takeEarlyOf<string>('quick', refinal, { sameTurn: true });
    assert.ok(quick, 'the re-formed final adopts the early work'); assert.equal(quick!.inHand, true, 'it had settled before it was taken'); assert.equal(await quick!.result, 'quick-answer');
    const slow = takeEarlyOf<string>('slow', refinal, { sameTurn: true });
    assert.ok(slow, 'adopted'); assert.equal(slow!.inHand, false, 'still running when taken'); release('slow-answer'); assert.equal(await slow!.result, 'slow-answer');
    // without sameTurn the same re-formed final is other words: nothing is adopted
    resetEarlyStartForTests();
    const un2 = registerEarlyWork<string>('plain', async () => 'x');
    try { beginEarly(PARTIAL); await tick(1); assert.equal(takeEarlyOf('plain', refinal), null, 'without sameTurn a re-formed final is other words'); } finally { un2(); }
  } finally { for (const f of un) f(); resetEarlyStartForTests(); }
});
await provesAsync({ ...C, id: 'v6888.s9.y6.withEarlyGate_says_early_inHand_and_waitMs_and_other_question_when_the_early_answer_was_another_question', sourceRef: 'router/router.ts withEarlyGate (EarlyUse), earlyCommandGate' }, async () => {
  const q = actQuestionLean([]);
  const deps: CommandReadDeps = { commandRead: () => 'simple', ask: () => (async () => ({ values: { act: true }, ms: 3 })) as CommandAsk, shortcutNames: () => [] };
  const gate = await earlyCommandGate('pause the music', new AbortController().signal, deps); assert.ok(gate, 'the early yes or no, with the question it was asked');
  const modelCalls: string[] = []; const model: CommandAsk = async (i) => { modelCalls.push(i); return { values: { act: false }, ms: 9 }; };
  // in hand: used at once, no wait
  const inHand = { early: false } as import('../../src/utils/tai/router/router').EarlyUse;
  const a = await withEarlyGate(model, { result: Promise.resolve(gate), inHand: true }, inHand, () => 0)(q.instructions, q.schema);
  assert.deepEqual(a.values, { act: true }); assert.deepEqual([inHand.early, inHand.inHand, inHand.waitMs, inHand.miss], [true, true, 0, undefined]); assert.equal(modelCalls.length, 0);
  // not yet settled: used after a wait the turn spent on it
  let t = 1_000; const slow = { early: false } as import('../../src/utils/tai/router/router').EarlyUse;
  await withEarlyGate(model, { result: Promise.resolve(gate), inHand: false }, slow, () => (t += 40))(q.instructions, q.schema);
  assert.deepEqual([slow.early, slow.inHand, slow.waitMs], [true, false, 40], 'what the turn waited for it after the close');
  // another question: not used, asked of the model, and it says why
  const other = { early: false } as import('../../src/utils/tai/router/router').EarlyUse;
  const b = await withEarlyGate(model, { result: Promise.resolve({ question: 'another question\n{}', answer: { values: { act: true }, ms: 1 } }), inHand: true }, other, () => 0)(q.instructions, q.schema);
  assert.deepEqual(b.values, { act: false }, 'asked afresh'); assert.deepEqual([other.early, other.miss], [false, 'other-question']); assert.equal(modelCalls.length, 1);
  // a failed early question
  const failed = { early: false } as import('../../src/utils/tai/router/router').EarlyUse;
  await withEarlyGate(model, { result: Promise.reject(new Error('cancelled')), inHand: false }, failed, () => 0)(q.instructions, q.schema); assert.equal(failed.miss, 'failed');
});
proves({ ...C, id: 'v6888.s9.y6.turnBreakdown_says_whether_the_read_was_in_hand_and_what_it_waited_for', sourceRef: 'telemetry/turnRecorder.ts turnBreakdown (readInHand, readWaitMs)' }, () => {
  const st = { speechEnd: 10_000, transcriptFinal: 10_700, brainFirstToken: 12_150, voiceRequest: 12_400, firstAudioOut: 13_100 };
  const early = turnBreakdown(st, { commandFirst: { way: 'simple', ms: 400, firstMs: 300, command: 'media', deepAsked: false, firstEarly: true, earlyInHand: true, earlyWaitMs: 0 } } as never)!;
  assert.equal(early.readInHand, true); assert.equal(early.readWaitMs, 0); assert.equal(early.commandEarly, true);
  const late = turnBreakdown(st, { commandFirst: { way: 'simple', ms: 900, firstMs: 700, command: 'media', deepAsked: false } } as never)!;
  assert.equal(late.readInHand, false); assert.equal(late.readWaitMs, 700, 'not early: the first question\'s whole time');
  const waited = turnBreakdown(st, { commandFirst: { way: 'simple', ms: 900, firstMs: 700, command: 'none', deepAsked: true, firstEarly: true, earlyInHand: false, earlyWaitMs: 120 } } as never)!;
  assert.equal(waited.readInHand, false); assert.equal(waited.readWaitMs, 120, 'early but not finished at the close: what it waited');
  for (const route of [undefined, null, {}] as const) { const none = turnBreakdown(st, route as never)!; assert.ok(!('readInHand' in none) && !('readWaitMs' in none), 'no commandFirst: neither field'); }
});

/* ── Y6 (hybridBrain): under deep-first with the command read on, an early partial begins the command gate and not the decision ── */
/* The smallest seam that is the real brain: createHybridBrain with a counting typed decision and a launcher transport that records
   what the on-device model is asked and answers nothing. beginEarly(text) is what the voice path calls on a stable partial. */
await provesAsync({ ...C, id: 'v6888.s9.y6.under_deep_first_with_the_read_on_beginEarly_starts_the_command_gate_and_the_routing_decision_resolves_null_unasked', sourceRef: 'brains/hybridBrain.ts earlyGateWhen, registerEarlyWork routing-decision; router/router.ts registerEarlyCommandGate' }, async () => {
  const { setArrangementForRun } = await import('../../src/utils/tai/router/intents');
  const asked: string[] = [];
  setNativeTransportForTests((async (_url: string, init?: { body?: string }) => { asked.push(String(init?.body ?? '')); return new Response('{}', { status: 503 }); }) as never);
  const build = () => {
    let decisions = 0;
    const apple = { prepare: async () => {}, prewarm: async () => {}, close: async () => {}, offeredToolNames: () => [], summarize: async () => ({ summary: '', ms: 0 }), lastReplyRef: () => ({ id: 'r' }), discardReply: () => {}, respond: async () => 'Apple answers.' };
    const deep = { source: 'qwen-local', label: 'deep', streaming: true, model: { requested: 'q', resolved: 'q' }, prepare: async () => {}, respond: async (_t: string, c: TaiResponderContext) => { c.onText?.('Deep answers.'); return 'Deep answers.'; } };
    const brain = createHybridBrain({ qwen: deep as never, apple: apple as never, hub: null, localBrain: (() => ({ preference: 'automatic', windowBasis: 'runtime-reported' })) as never, qwenHeadStart: () => false, assists: false, decisionHoldMs: 0, lateDecisionCapMs: 0,
      route: createTypedRouter({ decide: (async () => { decisions++; return { values: { intent: 'quick-fact', fast_lane_ok: true, needs_fresh_information: false, reasoning_depth: 'light', needs_frontier: false }, ms: 1 }; }) as unknown as Decide, facts: (async () => ({ values: { request: 'none' }, ms: 1 })) as Facts, rules: async () => ({ rules: [] }) as never, record: () => {} }),
      deepFirstReady: async () => true } as never) as unknown as TaiResponder & { prepare(s: AbortSignal): Promise<void>; close(): Promise<void> };
    return { brain, decisions: () => decisions };
  };
  const TEXT = 'Remind me to take the trash out tomorrow at eight pm';
  try {
    resetEarlyStartForTests(); resetCommandKindsForTests(ALONE_COMMAND_KINDS);
    setArrangementForRun({ arrangement: 'deep-first', deepTools: true });
    const on = build(); await on.brain.prepare(new AbortController().signal);
    beginEarly(TEXT); await tick(20);
    assert.equal(earlyBegun(EARLY_COMMAND_GATE), true, 'the command gate was begun on the partial');
    const decides = () => asked.filter(b => (JSON.parse(b) as { op?: string }).op === 'decide');   // a prewarm of the same question is not a question asked
    assert.equal(decides().filter(b => b.includes('TaiMacCommandAct')).length, 1, 'the on-device model was asked the yes or no, once');
    const decision = takeEarly('routing-decision', TEXT); assert.ok(decision, 'the routing decision work was begun');
    assert.equal(await decision!, null, 'and resolves null'); assert.equal(on.decisions(), 0, 'the decision was never asked of the on-device model'); assert.deepEqual(decides().filter(b => !b.includes('TaiMacCommandAct')), [], 'no other decision was asked of it');
    await on.brain.close();
    // the read off (v6.9.1 s1, rule 19: the default): a turn that goes straight to her asks the on-device model nothing early, neither the yes or no nor the decision she never uses
    resetEarlyStartForTests(); asked.length = 0; resetCommandKindsForTests([]);
    const off = build(); await off.brain.prepare(new AbortController().signal);
    beginEarly(TEXT); await tick(20);
    assert.equal(earlyBegun(EARLY_COMMAND_GATE), true, 'registered'); assert.equal(decides().length, 0, 'the read is off: no yes or no');
    assert.equal(off.decisions(), 0, 'and no early routing decision');
    await off.brain.close();
    // the control: under the older arrangement the same words do wait on the decision, so it is begun early: the 0 above is the rule's, not the brain's habit
    resetEarlyStartForTests(); setArrangementForRun({ arrangement: 'split', deepTools: false });
    const split = build(); await split.brain.prepare(new AbortController().signal); beginEarly(TEXT); await tick(20);
    assert.equal(split.decisions(), 1, 'asked early where a turn waits on it');
    await split.brain.close();
  } finally { setArrangementForRun(null as never); setNativeTransportForTests(null); resetCommandKindsForTests(ALONE_COMMAND_KINDS); resetEarlyStartForTests(); }
});

finishEvidenceSuite('v6.8.8.8 session 9 Gate Y (tests/ side): whoReadLabel in deepBrainNames (Y1a), a timer\'s unit is his word (Y2), a play is of his Music library (Y3), his shortcuts after his preferences load and the words to expect (Y4), the early yes or no in hand at the close (Y6)');
