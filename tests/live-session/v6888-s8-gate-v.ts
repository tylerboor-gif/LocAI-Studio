// v6.8.8.8 session 8, Gate V (speed and hearing; Track 2), the page side and LocAI Voice's source.
// V2 the command read's yes or no begins on a partial that stopped changing (router/router.ts registerEarlyCommandGate,
//   earlyCommandGate, withEarlyGate, readCommandsFirst over floor/earlyStart.ts): only the yes or no runs early, the reader's
//   tools run on the final words, a revised partial aborts the early question, and the early answer is adopted only for the
//   same question about the same words; the hybrid brain registers it (and unregisters it at close) and records firstEarly.
// V3 where a turn's time goes (telemetry/turnRecorder.ts turnBreakdown, through createTurnRecorder).
// V1, V5, V6 LocAI Voice's Swift, read (the container has no Swift; the simulation rows are in v6888-s8-gate-v-voice.ts and
//   tests/support/voice-input/scenarios.swift V1, run by v686-mic.ts): listening on the event (listeningWaitMs), the words to
//   expect (SpeechVocabulary.swift, Senses/MusicLibrary.swift, their flags), the stale echo turn, startInHerSound and herCheck.
// Made-up sentences, names and times only; never today's date. No Mac, no model, no network. $0.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { readFileSync } from 'node:fs';
import { proves, provesAsync, finishEvidenceSuite } from '../support/evidence';
import { registerEarlyCommandGate, earlyCommandGate, withEarlyGate, readCommandsFirst, createTypedRouter, EARLY_COMMAND_GATE, type CommandReadDeps, type Decide, type Facts } from '../../src/utils/tai/router/router';
import { READ_KINDS, actQuestionLean, type CommandAsk, type CommandAskTools } from '../../src/utils/tai/router/commandRead';
import { beginEarly, takeEarly, earlyBegun, resetEarlyStartForTests, earlyStats } from '../../src/utils/tai/floor/earlyStart';
import { createHybridBrain } from '../../src/utils/tai/brains/hybridBrain';
import { createTurnRecorder, turnBreakdown, TURN_BREAKDOWN_WAITS } from '../../src/utils/tai/telemetry/turnRecorder';
import { beginTurnTimings, markTurn, resetTurnTimingsForTests } from '../../src/utils/tai/telemetry/turnTimings';
import { newTaiSession, reduceTaiSession, type TaiSessionEvent, type TaiSessionMode } from '../../src/utils/tai/sessionProtocol';
import type { TaiTurnRecord } from '../../src/utils/tai/telemetry/types';
import type { TaiResponder, TaiResponderContext } from '../../src/utils/tai/responder';
import type { MacCommand } from '../../src/utils/tai/mac/macCommand';
import { ALONE_COMMAND_KINDS, resetCommandKindsForTests } from '../../src/utils/tai/router/commandRead';
// v6.9.1 s1 (rule 19): no kind is read on this Mac by default now (LIVE_COMMAND_KINDS is []); the read is kept, so it is proven with the
// kinds lit, as when he puts them on this Mac (ALONE_COMMAND_KINDS is the same seven, in the same order, that were live before).
resetCommandKindsForTests(ALONE_COMMAND_KINDS);

const C = { claim: undefined as never, evidence: 'production-behavior' as const };
const tick = (ms = 5) => new Promise<void>(r => setTimeout(r, ms));

/* ── V2: the read's yes or no on a partial ── */
interface Asked { said: string; instructions: string; signal?: AbortSignal }
function rig(o: { shortcuts?: string[]; readOn?: boolean } = {}) {
  const asked: Asked[] = [], tools: string[] = [];
  const deps: CommandReadDeps = {
    commandRead: () => (o.readOn === false ? null : 'simple' as const),
    ask: (said: string) => (async (instructions, _schema, signal) => { asked.push({ said, instructions, signal }); await tick(2); return { values: { act: true }, ms: 4, prewarmed: true }; }) as CommandAsk,
    askTools: (said: string) => (async () => { tools.push(said); return { calls: [{ name: 'media', arguments: { app: 'music', action: 'pause' } }], ms: 1, order: 'model' as const }; }) as CommandAskTools,
    kinds: () => READ_KINDS, prewarm: () => undefined, shortcutNames: () => o.shortcuts ?? [], browserNames: () => ['Safari'], appFound: () => true, timersRunning: () => 1,
  };
  return { asked, tools, deps };
}

await provesAsync({ ...C, id: 'v6888.s8.v2.only_the_yes_or_no_runs_on_a_partial_a_revised_partial_aborts_it_and_the_final_adopts_it_for_the_same_words', sourceRef: 'router/router.ts registerEarlyCommandGate, readNow (takeEarly), withEarlyGate; floor/earlyStart.ts beginEarly (a changed partial drops what was begun)' }, async () => {
  resetEarlyStartForTests();
  const r = rig(), un = registerEarlyCommandGate(() => true, r.deps);
  try {
    beginEarly('Pause the'); await tick(1);
    beginEarly('Pause the music'); await tick(10);
    assert.equal(r.asked.length, 2, 'one yes or no per partial that stopped changing');
    assert.equal(r.asked[0].signal?.aborted, true, 'the partial that then changed: its question is cancelled');
    assert.equal(r.asked[1].signal?.aborted, false, 'the partial still standing: not cancelled');
    assert.equal(r.asked[1].instructions, actQuestionLean([]).instructions, 'the lean yes or no, as the read asks it');
    assert.deepEqual(r.tools, [], 'the reader with the command tools never runs on a partial');
    const read = await readCommandsFirst('Pause the music.', undefined, r.deps);   // the final: the same words and a full stop
    assert.equal(read?.firstEarly, true, 'the early yes or no is adopted');
    assert.equal(r.asked.length, 2, 'and not asked again');
    assert.deepEqual(r.tools, ['Pause the music.'], 'the tools run on the final words, once');
    assert.equal(read?.commands[0]?.kind, 'media', 'the command is in hand');
    assert.equal(earlyStats.used, 1);
  } finally { un(); resetEarlyStartForTests(); }
});

await provesAsync({ ...C, id: 'v6888.s8.v2.a_final_with_other_words_or_another_question_asks_afresh_and_a_read_that_is_off_begins_nothing', sourceRef: 'router/router.ts earlyCommandGate (commandRead null), withEarlyGate (question compared), readNow (takeEarly by earlyKey)' }, async () => {
  resetEarlyStartForTests();
  // other words at the close: the early work is dropped (its signal aborted) and the read asks on the final words
  const a = rig(), unA = registerEarlyCommandGate(() => true, a.deps);
  beginEarly('Pause the music'); await tick(10);
  const other = await readCommandsFirst('Pause the music in the kitchen.', undefined, a.deps);
  assert.equal(other?.firstEarly, undefined, 'not early: nothing said'); assert.equal(a.asked.length, 2, 'asked again on the final words'); assert.equal(a.asked[0].signal?.aborted, true, 'the early question was dropped');
  assert.equal(a.asked[1].said, 'Pause the music in the kitchen.'); unA(); resetEarlyStartForTests();
  // the same words, but his shortcuts changed in between: another question, so it is asked again
  const b = rig({ shortcuts: ['Morning Lights'] }), unB = registerEarlyCommandGate(() => true, b.deps);
  beginEarly('Pause the music'); await tick(10);
  const changed = await readCommandsFirst('Pause the music', undefined, { ...b.deps, shortcutNames: () => ['Morning Lights', 'Evening Lights'] });
  assert.equal(changed?.firstEarly, undefined, 'a different question is not answered by the early one'); assert.equal(b.asked.length, 2);
  unB(); resetEarlyStartForTests();
  // the read off, or a turn that would not be read first: nothing is asked early
  const c = rig({ readOn: false }); const unC = registerEarlyCommandGate(() => true, c.deps);
  beginEarly('Pause the music'); await tick(10); assert.equal(c.asked.length, 0, 'the read is off: no question');
  assert.equal(await earlyCommandGate('Pause the music', new AbortController().signal, c.deps), null); unC(); resetEarlyStartForTests();
  const d = rig(); const unD = registerEarlyCommandGate(() => false, d.deps);
  beginEarly('Pause the music'); await tick(10); assert.equal(d.asked.length, 0, 'not a turn read first: no question');
  assert.equal(await takeEarly(EARLY_COMMAND_GATE, 'Pause the music'), null, 'its early result is nothing'); unD(); resetEarlyStartForTests();
});

proves({ ...C, id: 'v6888.s8.v2.withEarlyGate_answers_only_the_first_question_and_only_when_it_is_the_same_question', sourceRef: 'router/router.ts withEarlyGate' }, () => {
  // pure enough to read: the wrapper is returned unchanged when nothing was begun
  const ask: CommandAsk = async () => ({ values: { act: false } });
  assert.equal(withEarlyGate(ask, null), ask, 'nothing begun: the read asks as before');
});
await provesAsync({ ...C, id: 'v6888.s8.v2.withEarlyGate_a_failed_early_question_is_asked_again_and_a_second_question_always_goes_to_the_model', sourceRef: 'router/router.ts withEarlyGate' }, async () => {
  const q = actQuestionLean([]), calls: string[] = [];
  const ask: CommandAsk = async (instructions) => { calls.push(instructions); return { values: { act: false }, ms: 9 }; };
  const failed = withEarlyGate(ask, Promise.reject(new Error('cancelled')));
  assert.deepEqual((await failed(q.instructions, q.schema)).values, { act: false }); assert.equal(calls.length, 1, 'a failed early question is asked now');
  const used = { early: false }, good = withEarlyGate(ask, Promise.resolve({ question: `${q.instructions}\n${JSON.stringify(q.schema)}`, answer: { values: { act: true }, ms: 3 } }), used);
  assert.deepEqual((await good(q.instructions, q.schema)).values, { act: true }); assert.equal(used.early, true); assert.equal(calls.length, 1, 'the early answer, not the model');
  await good(q.instructions, q.schema); assert.equal(calls.length, 2, 'a second question goes to the model');
});

await provesAsync({ ...C, id: 'v6888.s8.v2.the_hybrid_brain_registers_the_early_gate_at_prepare_only_without_its_own_read_unregisters_it_at_close_and_records_firstEarly', sourceRef: 'brains/hybridBrain.ts registerEarlyCommandGate (opts.commandFirst), close, the commandFirst record (firstEarly)' }, async () => {
  const apple = { prepare: async () => {}, prewarm: async () => {}, close: async () => {}, offeredToolNames: () => [], summarize: async () => ({ summary: '', ms: 0 }), lastReplyRef: () => ({ id: 'r' }), discardReply: () => {}, respond: async () => 'Apple answers.' };
  const deep = { source: 'qwen-local', label: 'deep', streaming: true, model: { requested: 'q', resolved: 'q' }, prepare: async () => {}, respond: async (_t: string, c: TaiResponderContext) => { c.onText?.('Deep answers.'); return 'Deep answers.'; } };
  const base = { qwen: deep as never, apple: apple as never, hub: null, localBrain: (() => ({ preference: 'automatic', windowBasis: 'runtime-reported' })) as never, qwenHeadStart: () => false, assists: false, decisionHoldMs: 0, lateDecisionCapMs: 0,
    route: createTypedRouter({ decide: (async () => ({ values: { intent: 'quick-fact', fast_lane_ok: true, needs_fresh_information: false, reasoning_depth: 'light', needs_frontier: false }, ms: 1 })) as unknown as Decide, facts: (async () => ({ values: { request: 'none' }, ms: 1 })) as Facts, rules: async () => ({ rules: [] }) as never, record: () => {} }),
    deepFirstReady: async () => true, prewarmCommandRead: () => undefined };
  // without its own read: nothing is registered when it is built (s9A C4); prepare registers the gate; close unregisters it
  resetEarlyStartForTests();
  const plain = createHybridBrain(base as never) as unknown as TaiResponder & { prepare(s: AbortSignal): Promise<void>; close(): Promise<void> };
  beginEarly('Pause the music'); assert.equal(earlyStats.begun, 0, 'built and never prepared: nothing is registered, nothing is begun'); assert.equal(earlyBegun(EARLY_COMMAND_GATE), false);
  await plain.prepare(new AbortController().signal);
  beginEarly('Pause the music in the kitchen'); assert.equal(earlyStats.begun, 1, 'prepared: something was begun');
  assert.equal(earlyBegun(EARLY_COMMAND_GATE), true, 'prepared: the command gate is registered and begun');
  await plain.close(); beginEarly('Pause the music in the hall'); assert.equal(earlyStats.begun, 1, 'after close nothing is registered: nothing more is begun');
  // with its own read (opts.commandFirst): nothing is registered here, and the record says whether the yes or no was the early one
  resetEarlyStartForTests();
  const r = rig();
  const { setArrangementForRun } = await import('../../src/utils/tai/router/intents');
  try {
    setArrangementForRun({ arrangement: 'deep-first', deepTools: true });
    for (const early of [true, false]) {
      const brain = createHybridBrain({ ...base, commandFirst: ((text: string, signal: AbortSignal | undefined) => readCommandsFirst(text, signal, { ...r.deps, early: early ? Promise.resolve({ question: `${actQuestionLean([]).instructions}\n${JSON.stringify(actQuestionLean([]).schema)}`, answer: { values: { act: true }, ms: 2 } }) : null })) as never,
        macCommand: (async (_c: readonly MacCommand[], c: TaiResponderContext) => { c.onText?.('Paused.'); return { said: 'Paused.', tried: null }; }) as never } as never) as unknown as TaiResponder & { prepare(s: AbortSignal): Promise<void> };
      beginEarly('Pause the music'); assert.equal(await takeEarly(EARLY_COMMAND_GATE, 'Pause the music'), null, 'a brain with its own read begins no early yes or no');
      await brain.prepare(new AbortController().signal);
      const routes: Array<Record<string, any>> = [];
      await brain.respond('Pause the music in the kitchen.',   // v6.9.1 s1 (rule 19): "Pause the music." alone is a reflex now (router/tier0Reflex.ts), done with no read
         { turnIndex: 1, history: [], currentTurnId: 't1', sessionId: 'v2', origin: 'typed', onRoute: (x: Record<string, any>) => { routes.push(x); }, onText: () => {} } as unknown as TaiResponderContext);
      const cf = routes.find(x => x.commandFirst)?.commandFirst;
      assert.ok(cf, 'the read is recorded'); assert.equal(cf.deepAsked, false, 'a command ran: no deep brain');
      if (early) assert.equal(cf.firstEarly, true, 'the early yes or no is on the record'); else assert.ok(!('firstEarly' in cf), 'not early: nothing recorded');
    }
  } finally { setArrangementForRun(null as never); resetEarlyStartForTests(); }
});

/* ── V3: where a turn's time goes ── */
proves({ ...C, id: 'v6888.s8.v3.turnBreakdown_four_waits_in_order_the_largest_named_absent_when_a_moment_is_missing_or_out_of_order', sourceRef: 'telemetry/turnRecorder.ts turnBreakdown, TURN_BREAKDOWN_WAITS' }, () => {
  assert.deepEqual([...TURN_BREAKDOWN_WAITS], ['lastWordToCloseMs', 'closeToFirstTextMs', 'firstTextToPieceMs', 'pieceToSoundMs']);
  const st = { speechEnd: 10_000, transcriptFinal: 10_700, brainFirstToken: 12_150, voiceRequest: 12_400, firstAudioOut: 13_100 };
  assert.deepEqual(turnBreakdown(st), { lastWordToCloseMs: 700, closeToFirstTextMs: 1450, firstTextToPieceMs: 250, pieceToSoundMs: 700, largest: 'closeToFirstTextMs', first: 'text' });
  assert.deepEqual(turnBreakdown({ ...st, voiceRequest: undefined }), { lastWordToCloseMs: 700, closeToFirstTextMs: 1450, largest: 'closeToFirstTextMs', first: 'text' }, 'a missing moment drops the two waits beside it');
  assert.equal(turnBreakdown({ ...st, brainFirstToken: 9_000 }).closeToFirstTextMs, undefined, 'out of order: absent, never negative');
  assert.equal(turnBreakdown({ turnStart: 1, turnEnd: 2 }), null, 'a typed turn with no moments: none');
  const cmd = turnBreakdown(st, { commandFirst: { way: 'simple', ms: 400, command: 'media', deepAsked: false, firstEarly: true } } as never)!;
  assert.equal(cmd.first, 'command'); assert.equal(cmd.commandEarly, true);
  assert.equal(turnBreakdown(st, { commandFirst: { way: 'simple', ms: 400, command: 'none', deepAsked: true } } as never)!.first, 'text', 'the read named nothing: the deep brain\'s text');
  assert.equal(turnBreakdown({ ...st, speechEnd: 10_700.4, transcriptFinal: 10_700.4 })!.lastWordToCloseMs, 0, 'whole milliseconds');
});

await provesAsync({ ...C, id: 'v6888.s8.v3.the_turn_record_carries_the_breakdown_from_the_session_and_the_voice_request', sourceRef: 'telemetry/turnRecorder.ts finalize (record.breakdown); turnTimings.ts markTurn voiceRequest' }, async () => {
  resetTurnTimingsForTests();
  const records: TaiTurnRecord[] = [];
  const recorder = createTurnRecorder({ queue: r => { const i = records.findIndex(x => x.turnId === r.turnId); if (i >= 0) records[i] = r; else records.push(r); }, fingerprintId: () => 'fp', now: () => 0 });
  let s = newTaiSession({ sessionId: 's-v3', mode: 'qwen-apple' as TaiSessionMode, at: 0 });
  const feed = (at: number, e: Record<string, unknown>) => { const ev = { epoch: s.epoch, at, ...e } as TaiSessionEvent; s = reduceTaiSession(s, ev); recorder.observe(ev, s); };
  feed(100, { type: 'session.connected' });
  feed(1_000, { type: 'user.partial', turnId: 'u1', text: 'pause the', source: 'apple-transcribed', cumulative: true });
  feed(1_200, { type: 'user.partial', turnId: 'u1', text: 'pause the music', source: 'apple-transcribed', cumulative: true });
  feed(1_800, { type: 'user.final', turnId: 'u1', text: 'pause the music', source: 'apple-transcribed' });
  beginTurnTimings('u1');
  feed(1_850, { type: 'response.started', responseId: 'r1', source: 'qwen-apple' });
  feed(2_000, { type: 'response.route', responseId: 'r1', route: { tier: 'apple-model', routeMs: 400, commandFirst: { way: 'simple', ms: 400, command: 'media', deepAsked: false, firstEarly: true } } });
  feed(2_300, { type: 'response.generated', responseId: 'r1', text: 'Paused.', cumulative: false });
  markTurn('u1', 'voiceRequest', 2_450);
  feed(2_500, { type: 'response.completed', responseId: 'r1', audible: true });
  feed(3_050, { type: 'playback.started', responseId: 'r1' });
  feed(3_600, { type: 'playback.ended', responseId: 'r1', heardText: 'Paused.', heardMs: 500, completed: true });
  const r = records.find(x => x.turnId === 'r1');
  assert.ok(r, 'the turn was recorded');
  assert.deepEqual(r!.breakdown, { lastWordToCloseMs: 600, closeToFirstTextMs: 500, firstTextToPieceMs: 150, pieceToSoundMs: 600, largest: 'lastWordToCloseMs', first: 'command', commandEarly: true, readInHand: false });   // s9 (Y6, rule 19): the record also says the early read was not in hand (the route names no earlyInHand)
  assert.equal(r!.askedTurnId, 'u1', 'Gate X/M fields kept beside it');
  resetTurnTimingsForTests();
});

/* ── V1, V5, V6: LocAI Voice's Swift, read ── */
const voice = (f: string) => readFileSync(`scripts/tai-native/Voice/${f}`, 'utf8');
const count = (src: string, needle: string) => src.split(needle).length - 1;
proves({ ...C, evidence: 'source-static', id: 'v6888.s8.v1.listening_waits_on_the_event_the_settle_wait_and_its_window_unchanged', sourceRef: 'InputChoice.swift listeningWaitMs, captureSettleWaitMs, INPUT_SETTLE_MS, CaptureDiag (restartsAfterListening, listeningAtFirstAudio); VoiceModule.swift armSettled, configChangesNow' }, () => {
  const ic = voice('InputChoice.swift'), vm = voice('VoiceModule.swift');
  assert.match(ic, /let INPUT_SETTLE_MS = 4000\n/, 'the settle window is unchanged');
  assert.match(ic, /func captureSettleWaitMs\(msSinceStart: Int, restartsSoFar: Int\) -> Int \{\s*restartsSoFar >= 3 \? 0 : max\(0, INPUT_SETTLE_MS \+ 1 - msSinceStart\)\s*\}/, 'the settle wait is unchanged');
  assert.match(ic, /func listeningWaitMs\(msSinceStart: Int, restartsSoFar: Int, configChanges: Int\) -> Int \{\s*configChanges == 0 \? 0 : captureSettleWaitMs\(msSinceStart: msSinceStart, restartsSoFar: restartsSoFar\)\s*\}/, 'at once with no configuration change, else the settle wait');
  assert.match(ic, /if msSinceStart <= INPUT_SETTLE_MS && restartsSoFar < 3 \{ return "restart" \}/, 'the restart rule is unchanged');
  const arm = vm.slice(vm.indexOf('func armSettled() {'), vm.indexOf('private var captureEpoch = 0'));
  assert.equal(count(arm, 'listeningWaitMs('), 2, 'armSettled asks the event-led wait, when armed and when it fires'); assert.equal(count(arm, 'captureSettleWaitMs('), 0);
  assert.match(vm, /emit\("micStreaming", \["route": routeNow\]\); self\?\.armSettled\(\)/, 'still armed only when the first audio reaches the recognizer');
  assert.match(ic, /if settledMs != nil \{ restartsAfterListening \+= 1 \}/, 'a restart after "listening" is counted');
  assert.match(ic, /"restartsAfterListening": restartsAfterListening, "listeningAtFirstAudio":/, 'and reported in the capture timing');
});
// s9 (Y3, Y5; rule 19): LocAI Voice no longer reads the Music library. The file moved to Senses/MusicLibrary.swift (LocAI Senses
// is the one app macOS asks), its usage string to Senses/Info.plist, and the page passes the top names with the start.
const senses = (f: string) => readFileSync(`scripts/tai-native/Senses/${f}`, 'utf8');
proves({ ...C, evidence: 'source-static', id: 'v6888.s8.v5.the_words_to_expect_from_this_mac_behind_their_own_flags_music_names_come_from_the_page_and_only_counts_are_reported', sourceRef: 'SpeechVocabulary.swift, Senses/MusicLibrary.swift, VoiceModule.swift start (vocabulary) and giveVocabulary, Senses/Info.plist, build.mjs SPEECH_VOCABULARY_SOURCES' }, () => {
  const sv = voice('SpeechVocabulary.swift'), ml = senses('MusicLibrary.swift'), vm = voice('VoiceModule.swift'), plist = senses('Info.plist');
  const inFlag = (src: string, flag: string, needle: string) => { const a = src.indexOf(`#if ${flag}`), i = src.indexOf(needle); assert.ok(a >= 0 && i > a, `${needle} is behind ${flag}`); };
  inFlag(sv, 'LOCAI_SPEECH_VOCABULARY', 'AnalysisContext()'); inFlag(sv, 'LOCAI_SPEECH_VOCABULARY', 'setContext(context)');
  assert.match(ml, /#if LOCAI_MUSIC_LIBRARY\nimport iTunesLibrary\n#endif/, 'the framework is imported only when its file typechecked');
  inFlag(ml, 'LOCAI_MUSIC_LIBRARY', 'ITLibrary(apiVersion:');
  assert.ok(!/NSAppleScript|osascript|Music\.app"|tell application/.test(ml), 'the library is never read through Music.app or AppleScript');
  assert.throws(() => voice('MusicLibraryNames.swift'), /ENOENT/, 'LocAI Voice holds no Music library reader any more');
  assert.ok(!/iTunesLibrary|ITLibrary|cachedMusicLibraryNames/.test(vm + sv), 'and names nothing of it');
  assert.match(vm, /playlists: ask\.playlists, artists: ask\.artists, albums: ask\.albums/, 'his Music names are the ones the page sent with the start');
  assert.match(vm, /Task\.detached\(priority: \.utility\)/, 'off the capture\'s path'); assert.match(vm, /if !scribeMode \{ giveVocabulary\(to: a, epoch: epoch\) \}/, 'given to each live capture\'s analyzer');
  assert.match(vm, /let vocabulary = VocabularyAsk\.from\(cmd\["vocabulary"\]\)/);
  const facts = vm.slice(vm.indexOf('func giveVocabulary('), vm.indexOf('var captureDeadline: DispatchWorkItem?'));
  assert.ok(!/v\.names\]|"names": v\.names[^.]/.test(facts), 'the names themselves are never reported'); assert.match(facts, /"names": v\.names\.count/, 'only how many');
  assert.match(plist, /<key>NSAppleMusicUsageDescription<\/key><string>Only after you turn on "Use my Music library's names" in LocAI/, 'the usage string macOS shows, now LocAI Senses\'');
  assert.ok(!/NSAppleMusicUsageDescription/.test(voice('Info.plist')), 'LocAI Voice asks macOS for no Music access');
  assert.match(sv, /static let shortcuts = 30, apps = 60, playlists = 20, artists = 40, albums = 20, total = 150, chars = 60/);
});
proves({ ...C, evidence: 'source-static', id: 'v6888.s8.v6.the_stale_echo_turn_ends_on_audio_after_her_sound_and_the_close_names_startInHerSound_and_herCheck', sourceRef: 'BargeIn.swift echoTurnStale (in result), startInHerSound (the final), herCheck (the close note); the echo branch and every tuning unchanged' }, () => {
  const b = voice('BargeIn.swift');
  assert.match(b, /static func echoTurnStale\(duringPlayback: Bool, heardHis: Bool, playbackNow: Bool, resultStart: Double\?, herEnd: Double\?\) -> Bool \{\s*guard duringPlayback, !heardHis, !playbackNow, let s = resultStart, let end = herEnd else \{ return false \}\s*return s > end \+ herSoundTailMs \/ 1000\s*\}/);
  const res = b.slice(b.indexOf('    func result(text: String, isFinal: Bool'), b.indexOf('    /// The close timer: recognizer inactivity.'));
  assert.ok(res.indexOf('echoTurnStale(') > res.indexOf('absorbLateResult(') && res.indexOf('echoTurnStale(') < res.indexOf('let text = withoutCarried(text)'), 'asked before the result is read into the turn');
  assert.match(res, /if echo \{\n\s*bump\("echoSuppressed"\)\n\s*note\("suppressed", \["turnId": turnId, "reason": "echo", "chars": heard\.count\]\)\n\s*emit\("echoSuppressed", \["turnId": turnId, "chars": heard\.count\]\)\n\s*return\n\s*\}/, 'the echo branch itself is unchanged');
  assert.match(b, /static let herSoundTailMs: Double = 100\n/); assert.match(b, /var partialCloseMs = 1600 /); assert.match(b, /var finalCloseMs = 900 /);
  assert.match(b, /fields\["startInHerSound"\] = herStart/); assert.match(b, /closeNote\["herCheck"\] = checked; closeNote\["startInHerSound"\] = herStart/);
});

finishEvidenceSuite('v6.8.8.8 session 8 Gate V (page and source): the read\'s yes or no on a partial (V2), where a turn\'s time goes (V3), LocAI Voice\'s listening, words to expect and stale echo turn, read (V1, V5, V6)');
