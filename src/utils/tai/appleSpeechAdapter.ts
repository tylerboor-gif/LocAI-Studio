/**
 * v6.8.3 Gate B — APPLE LOCAL SPEECH ADAPTER.
 *
 *   TAI Session Controller ⇄ this adapter ⇄ /launcher/tai/speech/* ⇄ TaiSpeechHelper (SpeechAnalyzer + AVSpeechSynthesizer)
 *
 * Media stays on this Mac: recognition and speech are macOS frameworks in a supervised helper; no audio
 * leaves the machine and nothing is stored. Replies come from an injected TaiResponder (a disclosed fixture
 * by default) — never from Laya and never from a paid service unless the owner explicitly selects one.
 * A failure here never falls back to Grok.
 */
import { clipSpanMs, noteTurnHeard, noteWordsConfidence } from './heard';   // v6.8.8.9 s8 (Gate A); s10 (Z7)
import { beginTurnTimings, markTurn, noteTurnAck, noteTurnAckFact, noteTurnAckState, noteTurnCutOff, noteTurnFinish, noteTurnWait, noteUnheardCause, noteVoiceStart, noteVoiceRoute, timedWait } from './telemetry/turnTimings';
import { noteNativeHop, startLagMeter, widenResourceTimings } from './telemetry/pageLoad';
import { hasWords } from '../../../scripts/tai-native/has-words.mjs';   // v6.9 s6 (B3)
import { taiJobs } from './jobs/client';
import type { UnheardReason } from './telemetry/types';
import { beginTurnFloor, endTurnFloor } from './floor/turnFloor';
import { ACK_DEADLINE_MS, ALL_ACK_LINES, noteAckSpoken, scheduleAcknowledgment, type AckChoice, type AckHandle } from './floor/acknowledgment';
import { ackPrepareBatches, createAckVoiceBank } from './floor/ackVoice';
import { holdOpen } from '../launcherPool';
import { COMPLETE_REQUEST_SILENCE_MS, DEFAULT_CLOSE_DELAYS, closesEarly, earlyCloseEnabled, finishSilenceMs, wordsBeyond, containedInAnswered, keepLostBeginning, repeatsTail, withoutFirstWords, type CloseDelays } from './floor/finishRule';
import { beginEarly, discardEarly, earlyKey } from './floor/earlyStart';
import { noteOwnerActivity } from '../knowing/workPriority';
import { bindSignalToTurn } from './origin/turnOrigin';
import { ambientCapture, disarmAmbient, noteAmbientEngagement, noteAmbientEnded } from './ambient/ambient';
import type { TaiSpeechPlayback } from './sessionProtocol';
import type { TaiTurnOrigin } from './senses/lookDirect';
import type { TaiAudioFormat, TaiSessionMode } from './sessionProtocol';
import type { TaiAdapterConnectContext, TaiVoice, TaiVoiceAdapter } from './voiceAdapter';
import { createFixtureResponder, type TaiResponder } from './responder';
import { SpeechSegments, type FirstCut } from './speechSegments';

/** Smart Turn's complete-probability at or above which LocAI Voice closes the turn (BargeIn.swift smartTurnComplete). */
export const SMART_TURN_COMPLETE = 0.5;
/** v6.8.8.6 session 4B (Gate L): from LocAI Voice's `final` event's `smartTurn` facts, whether Smart Turn scored this close
 *  as not finished (true), as finished (false), or did not score it (null: off, unavailable, timed out, not asked). Pure. */
export function smartCloseUnfinished(v: unknown): boolean | null {
  const o = v && typeof v === 'object' ? v as Record<string, unknown> : null;
  if (!o || o.scored !== true || typeof o.score !== 'number' || !Number.isFinite(o.score)) return null;
  return o.score < SMART_TURN_COMPLETE;
}

/** v6.8.7.4 (C2, the close): a streamed reply's first piece may end at its first natural break once it has this many
 *  characters, so the voice starts without waiting for a whole long first sentence. */
export const FIRST_BREAK_MIN_CHARS = 24;
import { loadInterruptionPolicy, type LocalInterruptionPolicy } from './interruptionPolicy';
import type { TaiInterruptionMark, TaiVoiceTiming, TaiVoiceUnsure } from './sessionProtocol';
import { ON_HIS_PHONE, SPEECH_EVENTS_LOST, quietEndLine, replyTurnIdOf, turnsBefore, voiceSilenceOf } from './sessionProtocol';
export { ON_HIS_PHONE };
import { voiceExitLine, voiceExitOf } from './voiceStartFailure';   // v6.8.8.9 s5 (0.1)
import { lookState } from './senses/look';
import { replaySilent, REPLAY_SILENT } from './telemetry/replayGate';
import { answeredOnPhone } from './origin/turnOrigin';
import { micStartFields, noteMicCapture, noteMicFallback, noteMicStreaming, type MicCapture } from './micPrefs';
import { attachScribeTransport, noteScribeEvent } from './scribe/scribeSession';
import { loadTtsPrefs, noteTtsFallback, voiceMenu, appleRateFor, isGeneratedVoice, isPocketVoice, engineOfVoice, usableVoiceId } from './ttsPrefs';
import { ensureVoiceWarm, noteVoiceDiagnostic } from './voiceReadiness';
import { speakable, heardAsWritten, type Speakable } from './speakable';
import { tapSpeechEvent, releaseSpeechStreamHold } from './speechTap';
import { ECHO_MIN_WORDS, ECHO_SIMILARITY, allWordsHers, echoMeasure, endsHerReply, herLead, isEchoOfReply, isTornEchoOfReply, letterEchoMeasure } from './memory/echo';
import { queueDecisionRecord } from './telemetry/client';
import { shortcutsForTools } from './ownerShortcuts';
import { shortcutFilterCounts } from './senses/shortcuts';
import { musicTopNames } from './mac/musicLibrary';
import { macPrefsAttached } from './prefsStore';
/** v6.8.8.8 s8 (Gate V5): the words LocAI Voice's recognizer should expect: his approved shortcuts' names and, s9 (Y5) when
 *  his pill "Use my Music library's names" is on and LocAI Senses read it, his library's top names (mac/musicLibrary.ts);
 *  `loaded` (Y4): whether his Mac-side preferences had loaded when his shortcuts were read (the receipt tells "none
 *  approved" from "read too early"). */
export function vocabularyNow(read: () => ReadonlyArray<{ name: string }> = shortcutsForTools, music: () => { playlists: string[]; artists: string[]; albums: string[] } = musicTopNames, loaded: () => boolean = macPrefsAttached,
  filters: () => Record<string, number> = shortcutFilterCounts):
  { shortcuts: string[]; playlists: string[]; artists: string[]; albums: string[]; loaded: boolean; leftOut?: Record<string, number> } {
  let names: string[] = []; try { names = read().map(s => s.name).filter(n => typeof n === 'string' && n.trim()).slice(0, 30); } catch { names = []; }
  let top = { playlists: [] as string[], artists: [] as string[], albums: [] as string[] }; try { top = music(); } catch { /* none */ }
  // s9A (E4): how many of his shortcuts each filter left out (counts only; the receipt's turn-start reads them).
  let leftOut: Record<string, number> | null = null; try { leftOut = filters(); } catch { leftOut = null; }
  return { shortcuts: names, playlists: top.playlists.slice(0, 20), artists: top.artists.slice(0, 40), albums: top.albums.slice(0, 20), loaded: loaded(), ...(leftOut ? { leftOut } : {}) };
}

/** v6.8.8.4 A2 — LocAI Voice alone decides when a turn has closed. Ty's sessions tai-mx2bqb69 and tai-mx2bw3w7 (11-29):
 *  both first sentences were answered while he was still speaking, because this page answered a turn LocAI Voice had
 *  closed on provisional words after its own 1,400 ms bound (PROVISIONAL_SETTLE_CAP_MS, removed), while LocAI Voice still
 *  held the turn open. LocAI Voice now settles such a turn itself (BargeIn.swift settleWhenQuiet: 1,400 ms of quiet input,
 *  at most its 4 s late window). This page waits for it. Its own timer is only a guard for a helper that has stopped
 *  answering: it restarts at every event LocAI Voice sends for the turn (a word, a reopen, a close) and fires only after
 *  this long with nothing at all; a turn answered by it is unsettled (`turnSettled: false`: no host action, no
 *  acknowledgment before the decision). */
export const HELPER_SILENT_GUARD_MS = 6000;
/** v6.8.8.4 A3 — the one rule for speech after she starts, for a revision of the same turn and a new turn alike: until her
 *  reply to his turn has been audible this long (or, with nothing of it heard, within LocAI Voice's late window
 *  LATE_JOIN_MS of its end), more words from him extend that turn: her reply stops and the whole sentence is answered once.
 *  After it, his words are a turn of their own (a barge-in) that says which turn it continues. Replaces the four
 *  late-revision outcomes, the spoken-reply condition on a join (plainAnswers) and the G3 join after the browser's bound. */
export const CONTINUATION_MS = 1500;
/** v6.8.8 Gate A item 7 (A): how soon after her reply stops playing a turn may BEGIN and still be judged as that reply
 *  heard back (echo cancellation off). Judged on when the turn's first words reached LocAI (its first partial, held or
 *  not), never on its close: a long echo closes late. Ty's check: her reply came back as his turn 1.6 s after it ended;
 *  the recognizer's words for audio that played with her reply arrive after that audio by its own latency, which grows
 *  when the Mac is busy (a model answering). 3 s is the observed 1.6 s with that much again in hand. A genuine turn in
 *  the window is never dropped for being quick: only a turn the shared matcher (memory/echo.ts isEchoOfReply) calls her
 *  words in her order, at least six of them, is. */
export const ECHO_TAIL_MS = 3000;
/* v6.8.8 Gate A2 item 6 — judged by when the SOUND happened, not when its text arrived. Cause (Ty's conversation
   tai-mws71spg-aqgq49, echo cancellation off): three pieces of her replies got through as his turns after LocAI Voice's
   in-speech judge had caught 28. u7, 13 of 15 words hers, began reaching LocAI 3,387 ms after her playback ended (past
   ECHO_TAIL_MS) although its audio (22,860–30,795 ms from mic start) began while she was still playing: the recognizer
   delivered it late. u3 ("Octopuses have 3 hearts.", 4 words) was under ECHO_MIN_WORDS. u9 ran from her words into Ty's
   real question in one final.

   THE CLOCK. A final carries `audioMs` [start, end]: the recognizer's range, in ms of the audio LocAI Voice fed its
   analyzer since the microphone started (BargeIn.swift closeTurn, VoiceModule.swift audioRangeSeconds). Her playback is
   put on the same clock, in this order:
   1. `micAudioMs` on LocAI Voice's ttsStarted / ttsEnded, when it reports it: the analyzer's own audio clock at that
      moment (exact; not sent by LocAI Voice yet, see the gate report).
   2. Otherwise LocAI Voice's own event clock: every helper event carries `at` (VoiceModule.swift emit: its Date, in ms),
      and its micStarted is emitted right after the engine started, when the analyzer's audio clock is at 0. Her playback
      in audio ms is ttsStarted.at − micStarted.at and ttsEnded.at − micStarted.at. Both are LocAI Voice's stamps, so the
      page's own delivery delay never enters. The error is bounded by VOICE_CLOCK_ERROR_MS (below). After `inputRecovered`
      (the input graph reopened; the analyzer's audio clock paused while the wall clock ran) this mapping is no longer
      known and is not used until the next micStarted.
   3. Without either (an older LocAI Voice, the fixture twin, a final without `audioMs`), the turn is judged as Gate A
      judged it: on when its first words reached the page (ECHO_TAIL_MS), long turns only, never trimmed. */
/** v6.8.8 Gate A2 item 6: the bound on mapping her playback onto the audio clock through LocAI Voice's event clock. Made
 *  of: the analyzer's audio 0 against micStarted's stamp (the first tap buffer, 4,096 frames requested ≈ 93 ms at 44.1 kHz,
 *  carries the first samples; the stamp follows engine.start()), and ttsStarted/ttsEnded against the sound itself (the
 *  synthesizer's delegate callbacks against built-in output latency, tens of ms). 150 ms covers both with room; a Bluetooth
 *  output adds its own latency and is not covered. */
export const VOICE_CLOCK_ERROR_MS = 150;
/** v6.8.8 Gate A2 item 6: a SHORT turn (under ECHO_MIN_WORDS) is her echo only when every word is hers in order AND its
 *  audio overlaps her playback by more than this. Derived from the numbers: Ty's genuine u14 overlapped her r5 playback by
 *  about 170 ms (he began as she finished); read through the clock's error that is at most 170 + 150 = 320 ms. Her echo u3
 *  lay in her playback: her 4-word reply plays for about 1.5 s and its echo is the same sound, so its overlap is at least
 *  about 1,000 ms, read at least 1,000 − 150 = 850 ms. 500 sits between the two (180 ms above the genuine reading, 350
 *  below the echo's). Limit: a one-word echo (under about 650 ms of sound) is not caught by this rule; LocAI Voice's
 *  in-speech judge is the protection there. A short answer said after she stops overlaps by 0 and is never dropped. */
export const ECHO_SHORT_OVERLAP_MS = 500;
/** v6.8.8 Gate A2 item 6: while the sound clock is known, how long after her reply ends partials that so far are her words
 *  are held back (not shown, not started on early). Partials carry no audio range, the final does and decides; the text of
 *  an echo can reach LocAI later than ECHO_TAIL_MS (u7: 3,387 ms). Holding only delays showing words that are hers so far;
 *  a turn of Ty's held this way is shown at its close, as every turn is. Twice the tail. */
export const ECHO_HOLD_MS = 2 * ECHO_TAIL_MS;
/** v6.8.8.2 Gate F (F2, Ty's "here." heard as his turn on 11-25/26). Cause: a one-word tail of her reply is under
 *  ECHO_MIN_WORDS, so only the short rule could catch it, and that rule asks its sound to overlap her playback by more than
 *  ECHO_SHORT_OVERLAP_MS (500 ms): a single word lasts less (the limit this file already named). A short turn whose words
 *  are exactly the words her reply ENDED with (memory/echo.ts endsHerReply), and whose sound began inside her playback or
 *  at most this long after it ended on the audio clock, is that tail (rule `tail-words`). 600 ms: the clock's own error
 *  (VOICE_CLOCK_ERROR_MS, 150) plus a room's reverberation and the speaker's output latency, which are a few hundred ms;
 *  Ty's own reply begins after he has heard her stop, and has to be her closing words exactly to be caught at all. */
export const ECHO_TAIL_WORDS_MS = 600;
/** Her reply as it played: what was heard of it, when it ended (null while it plays), and whether LocAI Voice took
 *  speech over it as Ty talking over her (a confirmed barge-in). */
export interface HeardReply { responseId: string; text: string; endedAt: number | null; bargedIn: boolean;
  /** While it plays: the reply's words as written so far (what she is saying; heard text lags a sentence spoken whole). */
  saying?: string;
  /** v6.8.8 Gate A2 item 6: her sound on the audio clock (ms since mic start; see THE CLOCK above). */
  sound?: HerSound }
/** The first sentence's start, the latest sentence's end, whether a sentence is playing now, which clock (`audio`: LocAI
 *  Voice's micAudioMs; `voice`: its event clock), and `lost` when a stamp was missing or the clock changed under it. */
export interface HerSound { start: number | null; end: number | null; playing: boolean; clock: 'audio' | 'voice'; lost?: boolean }
/** Numbers only (no words): why a turn was dropped as her reply heard back. A2-6 adds, when the sound clock judged it: how
 *  much of the turn's audio lay in her playback (`overlapMs`), where its audio began against her playback's end
 *  (`soundAfterEndMs`, negative: while she played; absent while she was still playing), and the heard turn's number
 *  tokens set aside (`numbers`, memory/echo.ts). */
export interface EchoDrop { msAfterPlaybackEnd: number; beganDuringPlayback: boolean; similarity: number; userWords: number; replyWords: number; shared: number;
  overlapMs?: number; soundAfterEndMs?: number; numbers?: number;
  /** v6.8.8 close (F11), rule `sound-letters`: the heard letters, the share of their three-letter pieces along her letters
   *  (hundredths), and the heard words that were torn pieces of hers (memory/echo.ts letterEchoMeasure). */
  letters?: number; letterSimilarity?: number; fragments?: number }
/** v6.8.8 Gate A2 item 6, numbers only: a turn that began with her words and went on with his; her words were removed. */
export interface EchoTrim { msAfterPlaybackEnd: number; beganDuringPlayback: boolean; removedWords: number; keptWords: number; shared: number; replyWords: number;
  overlapMs?: number; soundAfterEndMs?: number }
/** How it was judged (codes): `tail` (Gate A: its words reached LocAI within ECHO_TAIL_MS), `sound` (its audio in her
 *  playback: begun there, or overlapping it by more than ECHO_SHORT_OVERLAP_MS), `short-sound` (short, all hers, its audio
 *  begun in her playback and overlapping it by more than ECHO_SHORT_OVERLAP_MS), `sound-letters` (v6.8.8 close, F11: her
 *  reply torn by the recognizer, memory/echo.ts isTornEchoOfReply, its audio overlapping her playback by more than
 *  ECHO_SHORT_OVERLAP_MS); and the clock: `audio`, `voice` or `page` (THE CLOCK above). */
export type EchoRule = 'tail' | 'sound' | 'short-sound' | 'sound-letters' | /** v6.8.8.2 F1: six or more words, all hers in her order, sound overlapping */ 'sound-tail'
  | /** v6.8.8.2 Gate F (F2): a few words that are exactly her reply's closing words, their sound begun in her playback or just after it */ 'tail-words'
  | /** a trim of her short lead whose audio began at her playback's start (A5's drop under this name moved to LocAI Voice, A6) */ 'playback-start';
export type EchoClock = 'audio' | 'voice' | 'page';
export type EchoJudgement =
  | { kind: 'drop'; d: EchoDrop; rule: EchoRule; clock: EchoClock }
  | { kind: 'trim'; kept: string; d: EchoTrim; rule: EchoRule; clock: EchoClock };
/** Her sound as a span on the audio clock (end Infinity while a sentence plays), or null when it is not known. */
function soundSpan(heard: HeardReply | null): { start: number; end: number; clock: 'audio' | 'voice' } | null {
  const s = heard?.sound;
  if (!s || s.lost || s.start == null || (!s.playing && s.end == null)) return null;
  return { start: s.start, end: s.playing ? Infinity : s.end!, clock: s.clock };
}
/** The words a turn is compared with: what was heard of her reply; while it still plays, what she is saying if that is more. */
function echoReference(heard: HeardReply | null): string {
  if (!heard) return '';
  return heard.endedAt == null && (heard.saying?.length ?? 0) > heard.text.length ? heard.saying! : heard.text;
}
/** v6.8.8 Gate A item 7 (A), reworked in Gate A2 item 6: is this turn her reply heard back (drop), her words in front of
 *  his (trim to his part), or his (null)? `beganAt`/`at` are page times (its first words, now); `audio` is the final's
 *  range on the audio clock. With the sound known (her playback and the turn's audio on one clock):
 *  - its window is its SOUND: its range began inside her playback (± VOICE_CLOCK_ERROR_MS) or overlaps it by more than
 *    ECHO_SHORT_OVERLAP_MS, however late its text arrived; a turn whose range lies after hers ended is his, however soon
 *    its text arrived;
 *  - long turns: isEchoOfReply (memory/echo.ts) → drop;
 *  - short turns: every word hers in order, its range begun in her playback and an overlap over ECHO_SHORT_OVERLAP_MS → drop;
 *  - her reply torn by the recognizer (memory/echo.ts isTornEchoOfReply) and an overlap over ECHO_SHORT_OVERLAP_MS → drop;
 *  - her words in front, then his (memory/echo.ts herLead; a short lead also needs its range begun in her playback and
 *    that overlap) → trim.
 *  v6.8.8 close (F11). Cause (Ty's run c, tai-mwtcq341-9oqqji, echo cancellation off): her r1 came back as u5, 17 of its
 *  20 words hers in order (isEchoOfReply true), as one final whose audio range was 7,800–30,795 ms against her playback
 *  at about 18,740–27,467 on LocAI Voice's clock: all of her playback lay inside its range (overlap 8,727 ms). It was kept
 *  because the window asked only where the range BEGAN (7,800, before her playback began). The recognizer's range is the
 *  audio its result covers (VoiceModule.swift audioRangeSeconds, SpeechTranscriber result.range): it runs from where its
 *  previous result ended, so it carries the silence before the words (run a's "." covered 21,300–38,494). Its start is not
 *  where the sound began. The overlap with her playback is what the range can say; it is now enough for the rules whose
 *  words already say "hers" strongly (the long rule, the torn rule, a long lead). The short rule (a few whole words of
 *  hers, as "yes" can be) still needs its range begun in her playback too.
 *  Without it, Gate A's rule: began (first words reached the page) within ECHO_TAIL_MS of her end or while she played,
 *  long turns only, never trimmed. Either way a turn that began while she played and that LocAI Voice took as Ty talking
 *  over her (a confirmed barge-in) is his, whatever its words. Pure (tested). */
export function judgeHerTurn(text: string, beganAt: number, heard: HeardReply | null, at: number, audio?: readonly [number, number]): EchoJudgement | null {
  const ref = echoReference(heard);
  if (!heard || !ref) return null;
  const ms = beganAt - (heard.endedAt ?? at), pageDuring = heard.endedAt == null || ms < 0;
  const span = audio ? soundSpan(heard) : null;
  const sound = span && audio ? { overlap: Math.max(0, Math.min(audio[1], span.end) - Math.max(audio[0], span.start)), afterEnd: audio[0] - span.end,
    began: audio[0] >= span.start - VOICE_CLOCK_ERROR_MS && audio[0] <= span.end + VOICE_CLOCK_ERROR_MS } : null;
  const over = !!sound && sound.overlap > ECHO_SHORT_OVERLAP_MS, inHer = !!sound && (sound.began || over);   // F11: began, or overlaps
  const during = sound ? inHer : pageDuring;
  if (during && heard.bargedIn) return null;
  const clock: EchoClock = span && sound ? span.clock : 'page';
  const base = { msAfterPlaybackEnd: Math.round(ms), beganDuringPlayback: during,
    ...(sound ? { overlapMs: Math.round(sound.overlap), ...(Number.isFinite(sound.afterEnd) ? { soundAfterEndMs: Math.round(sound.afterEnd) } : {}) } : {}) };
  const m = echoMeasure(text, ref);
  const measured = { similarity: Math.round(m.similarity * 100) / 100, userWords: m.userWords, replyWords: m.replyWords, shared: m.shared, ...(m.numbers ? { numbers: m.numbers } : {}) };
  if ((sound ? inHer : ms <= ECHO_TAIL_MS) && isEchoOfReply(text, ref)) return { kind: 'drop', d: { ...base, ...measured }, rule: sound ? 'sound' : 'tail', clock };
  // v6.8.8.2 Gate F (F2): her closing words, heard back as their own short turn (ECHO_TAIL_WORDS_MS). v6.8.8.3 corrective G1:
  // a short turn, so the short rule's test (above): its range BEGAN in her playback or just after her end. Overlap alone
  // (inHer) is not enough: a range that began before her carries his own words ("add it to your notes" after she asked).
  if (sound && heard.endedAt != null && (sound.began || (sound.afterEnd >= -VOICE_CLOCK_ERROR_MS && sound.afterEnd <= ECHO_TAIL_WORDS_MS)) && endsHerReply(text, ref)) return { kind: 'drop', d: { ...base, ...measured }, rule: 'tail-words', clock };
  if (!sound || !inHer) return null;
  /* v6.8.8.2 F1 (Ty's tai-mwwhxzon-sfv0w7 u6, "response also keeps the sound natural and clear."). Cause: eight words, every
     one hers in her order (similarity 1.0), the clipped tail of a 33-word reply, its audio overlapping her playback. The long
     rule (isEchoOfReply) also asks that the shared words be half her reply or twelve words, which a clipped tail is not;
     the short rule is only for turns under six words. A turn of at least ECHO_MIN_WORDS words that are ALL hers, in her
     order, whose sound overlapped her playback by more than ECHO_SHORT_OVERLAP_MS, is her reply heard back (rule
     `sound-tail`): matched against her own last reply's words, never a word list. */
  if (m.userWords >= ECHO_MIN_WORDS && over && allWordsHers(text, ref)) return { kind: 'drop', d: { ...base, ...measured }, rule: 'sound-tail', clock };
  if (m.userWords < ECHO_MIN_WORDS && sound.began && over && allWordsHers(text, ref)) return { kind: 'drop', d: { ...base, ...measured }, rule: 'short-sound', clock };
  if (over && isTornEchoOfReply(text, ref)) {   // v6.8.8 close (F11): her reply torn by the recognizer
    const l = letterEchoMeasure(text, ref);
    return { kind: 'drop', d: { ...base, ...measured, letters: l.letters, letterSimilarity: Math.round(l.similarity * 100) / 100, fragments: l.fragments }, rule: 'sound-letters', clock };
  }
  const lead = herLead(text, ref);
  if (lead && (!lead.short || sound.began)) return { kind: 'trim', kept: lead.kept, d: { ...base, removedWords: lead.removedWords, keptWords: lead.keptWords, shared: lead.shared, replyWords: m.replyWords }, rule: lead.short && !(sound.began && over) ? 'playback-start' : lead.short ? 'short-sound' : 'sound', clock };
  /* v6.8.8.4 A6: A5's `playback-start` rule (audio that began inside her playback is hers, whatever its words) is retired
     here. The question "did this audio come from her?" is asked once, in LocAI Voice (BargeIn.swift `fromHer`), on the
     recognizer's own clock against her measured sound, with the live voice measured in the turn; a turn it judges hers
     never reaches this page (Checkpoint 2: A5's rule let apple-u9 through on a range that ended 259 ms inside her end). */
  return null;
}
/** v6.8.8 Gate A item 7 (A): the turn is her reply heard back, with the numbers that say so; otherwise null (a trim is not a
 *  drop). Pure (tested). */
export function echoOfHerReply(text: string, beganAt: number, heard: HeardReply | null, at: number, audio?: readonly [number, number]): EchoDrop | null {
  const j = judgeHerTurn(text, beganAt, heard, at, audio);
  return j?.kind === 'drop' ? j.d : null;
}
/* v6.8.8 close (F13). Cause (Ty's run a, tai-mwtclhl7-yr9bzc): LocAI Voice's final for u5 was "." (one character; its
   audio range 21,300–38,494, 17 s of the recognizer's output with no word in it). onFinal made every first final a turn:
   the echo judge found no words to judge (it judges words, so it kept it), and nothing else asked whether the turn held
   any; it was shown, routed, and Apple answered it ("Octopuses are fascinating creatures with incredible adaptations!").
   A result with no letter or digit in any script (Unicode letters and numbers) is not something Ty said: it is dropped
   before it is shown, routed or answered (a partial is not shown either), and recorded by code with numbers only. A later
   result for the same audio that has words is judged afresh as a first result. Typed turns do not come this way (the
   session controller's typed path, sendText). */
/** v6.8.8 close (F13): does this text hold a word (a letter or a digit in any script)? One answer for everyone who hears him (v6.9 s6, B3). */
export { hasWords };
/** Counts only: finals with no words dropped since LocAI started (F13). */
export const wordlessFinalStats = { dropped: 0 };
/** v6.8.8.4 A5: the voice layer's marks that say a turn may not be Ty's at all: such a turn is never answered. The other
 *  marks (closed while the input was voiced, words over audio already answered, suppressed words the one rule joined)
 *  say a turn's words may be incomplete or re-reported, not that they are hers: memory skips them, the reply path does not. */
export const UNSURE_NOT_ANSWERED: ReadonlySet<TaiVoiceUnsure> = new Set<TaiVoiceUnsure>(['held-during-playback']);
/** v6.8.8.6 session 5B R1: a live conversation ends only after this long with no speech from him and no reply from her
 *  (LocAI Voice re-arms it on his words and on her reply). Not a clock from the start. Session 6B (C5): the default; Ty
 *  sets the length in TIA › Voice (ttsPrefs quietMinutes: 1, 2, 5, 10 or 30 minutes), read once when a session connects,
 *  so a session already listening keeps the length it started with. */
export const LISTEN_IDLE_SECONDS = 300;
/** C5: the quiet stretch for a session starting now, in seconds (Ty's setting; `opts` wins in tests). */
export const quietSecondsNow = (): number => loadTtsPrefs().quietMinutes * 60;
/** v6.8.8.6 session 5B R3a: LocAI Voice's K3 field on a final, read from its own fields only. Present: LocAI Voice judged
 *  the turn his after her playback ended, so the page does not hold it as words over her playback. */
export function keptAfterHerPlayback(v: unknown): { droppedWords: number; voicedAfterMs: number } | null {
  if (!v || typeof v !== 'object') return null;
  const o = v as Record<string, unknown>;
  const n = (x: unknown) => (typeof x === 'number' && Number.isFinite(x) && x >= 0 ? x : null);
  const dropped = n(o.droppedWords), voiced = n(o.voicedAfterMs);
  return dropped == null || voiced == null ? null : { droppedWords: dropped, voicedAfterMs: voiced };
}
/** Counts only (A5): turns not answered because the voice layer was unsure they were his. */
export const unsureWithheldStats = { withheld: 0 };
/** Counts only: turns dropped as her reply heard back since LocAI started (`shown`: dropped after it was on screen). */
export const echoDropStats = { dropped: 0, shown: 0, /** A2-6: turns whose leading words were hers */ trimmed: 0 };
const SETTLED_BY = new Set(['final', 'window', 'next-turn', 'stopped', 'silence']);
/** v6.8.7.4 D1.4: a partial transcript unchanged this long starts the turn's read-only work early (floor/earlyStart.ts). */
export const EARLY_START_STABLE_MS = 300;
/** v6.8.7.4 D1.2: the longest the answer waits for an acknowledgment whose end LocAI Voice never reports. */
const ACK_PLAY_GUARD_MS = 6000;
/** Checkpoint A (C2): a reply that was cancelled gets this long to finish tidying before the next one starts anyway.
 *  (Ty's desk session: the next reply waited 12.8 s for a cancelled one that was stuck opening Apple's session.) */
export const REPLY_RELEASE_MS = 250;
/** Checkpoint A (C1/C7): a reply that starts after the acknowledgment's deadline (Ty's 2.2 s close) says no line for this long,
 *  so the line says what the turn is really doing (a look says a looking line). */
export const ACK_SETTLE_MS = 150;
/** Checkpoint A (C2): after the recogniser revises a turn it had closed, LocAI waits for the words to stop changing before
 *  answering again: the short silence when they now make a complete request, otherwise this. One reply per settled
 *  sentence, not one per revision ("What", "Whats", "What's this?" started and cancelled three). */
export const REVISION_SETTLE_MS = 700;
/** v6.8.8.2 R6: LocAI Voice's own late-final window (lateFinalWindowMs, 4,000). v6.8.8.4 A3: with nothing of her answer
 *  heard (a hold, an empty or cut reply), his next words continue his turn this long after it was answered. */
export const LATE_JOIN_MS = 4000;

export interface HelperEvent { type: string; [k: string]: unknown }
export interface SpeechBridge {
  get(path: string): Promise<{ ok: boolean; status: number; body: Record<string, unknown> }>;
  post(path: string, body?: unknown): Promise<{ ok: boolean; status: number; body: Record<string, unknown> }>;
  /** Streams helper events until the stream ends or the signal aborts. */
  events(onEvent: (e: HelperEvent) => void, signal: AbortSignal): Promise<void>;
  /** Installed Apple voices as one request and one response. Never opens or replaces the event stream, so a voice menu
   *  can be opened while a live session is listening. Bridges without it fall back to the event stream. */
  voices?(): Promise<Array<{ id: string; label: string; [k: string]: unknown }>>;
}

/** Production bridge: loopback launcher with the LocAI client header (required by the launcher guard). */
/** v6.8.6.6 final corrective: is this speech event this session's own for the reply `replyId`? Not when it was replayed from the launcher's buffer
 *  when the stream connected, and not when it names another reply. Attribution of a fallback (and the voice the app shows) follows this alone. */
export function fallbackIsCurrent(e: object, replyId: string): boolean {
  const ev = e as { replayed?: unknown; replyId?: unknown };
  if (ev.replayed === true) return false;
  return typeof ev.replyId !== 'string' || !ev.replyId || ev.replyId === replyId;
}
export function launcherSpeechBridge(fetchImpl: typeof fetch = (...a) => fetch(...a)): SpeechBridge {
  const headers = { 'X-LocAI-Client': 'locai-app' };
  const call = async (path: string, init: RequestInit) => {
    const r = await fetchImpl(`/launcher${path}`, { ...init, headers: { ...headers, ...(init.body ? { 'Content-Type': 'application/json' } : {}) } });
    return { ok: r.ok, status: r.status, body: (await r.json().catch(() => ({}))) as Record<string, unknown> };
  };
  return {
    get: (path) => call(path, {}),
    post: (path, body) => call(path, { method: 'POST', body: JSON.stringify(body ?? {}) }),
    async voices() {
      const r = await call('/tai/speech/voices', {});
      if (!r.ok) throw new Error(String(r.body.error ?? `Voice list unavailable (HTTP ${r.status})`));
      return r.body.voices as Array<{ id: string; label: string }>;
    },
    async events(onEvent, signal) {
      let r = await fetchImpl('/launcher/tai/speech/events', { headers, signal });
      // v6.8.7.3 D4: a spoken automation borrowing the stream for one sentence gives it up to a conversation at once.
      if (r.status === 409 && releaseSpeechStreamHold()) r = await fetchImpl('/launcher/tai/speech/events?takeover=1', { headers, signal });
      if (r.status === 409) throw new Error('Another LocAI view is already listening to the speech helper. Close it, or restart the session there.');
      if (!r.ok || !r.body) throw new Error(`Speech event stream unavailable (HTTP ${r.status})`);
      const reader = r.body.getReader(), dec = new TextDecoder();
      let buf = '';
      const release = holdOpen('events');   // R4: this stream holds one of the page's connections for the whole conversation
      try {
        for (;;) {
          const { value, done } = await reader.read();
          if (done) return;
          buf += dec.decode(value, { stream: true });
          let i;
          while ((i = buf.indexOf('\n')) >= 0) { const line = buf.slice(0, i); buf = buf.slice(i + 1); if (line.trim()) { try { onEvent(JSON.parse(line)); } catch { /* malformed line ignored */ } } }
        }
      } finally { release(); }
    },
  };
}

/** v6.8.6.3 Gate A (§3.2b): how TAI's chosen voice speaks a sentence (never switching voices inside a reply). Shared by
 *  a conversation's replies and a spoken automation (v6.8.7.3 D4), so both speak in TAI's current voice. */
export function speechVoiceFields(voiceId: string | null, generated: boolean): Record<string, unknown> {
  const tts = loadTtsPrefs(), rate = appleRateFor(tts.speed);
  // v6.8.8.9 s5 (0.1e): her voice is never stood in for by an Apple voice: a sentence it cannot say in time is held (text).
  if (generated) return { voiceId, firstAudioMs: tts.firstAudioMs, idleUnloadMin: tts.idleUnloadMin, keepWarm: tts.keepReady, whenNotReady: 'wait', waitMs: tts.warmWaitMs,
    ...(tts.speed !== 1 ? { speed: tts.speed } : {}), ...(rate != null ? { rate } : {}), ...(tts.fallbackAppleVoice ? { fallbackVoiceId: tts.fallbackAppleVoice } : {}) };
  return { ...(voiceId && !isGeneratedVoice(voiceId) ? { voiceId } : tts.fallbackAppleVoice && isGeneratedVoice(voiceId) ? { voiceId: tts.fallbackAppleVoice } : {}), ...(rate != null ? { rate } : {}) };
}

const READY_TIMEOUT_MS = 8000;
/** v6.8.8.9 s4 (0.2): a spoken start whose helper missed "ready" twice. */
export const VOICE_SLOW_START_LINE = `My voice was slow to start: LocAI Voice did not say it was ready within ${READY_TIMEOUT_MS / 1000} s, nor on a second try. Typing to me still works.`;
const BUILD_TIMEOUT_MS = 240_000;

/** v6.8.8.13 s3 (Gate A2): why a reply TIA Home made was not spoken: it was typed to her with no LocAI window open. */
export const HOME_TEXT_ONLY = 'home-text-only';
export function createAppleSpeechAdapter(opts: { /** v6.8.8.13 s3: her replies are shown and never spoken, and LocAI Voice is not started (TIA Home) */ textOnly?: boolean; interruptionPolicy?: () => LocalInterruptionPolicy; bridge?: SpeechBridge; responder?: TaiResponder; mode?: Extract<TaiSessionMode, 'apple-local' | 'qwen-local' | 'apple-intelligence' | 'qwen-apple' | 'macgpt'>; allowFixtureSpeech?: boolean; locale?: string; maxCaptureSeconds?: number; /** R1: the quiet stretch that ends listening (s) */ idleSeconds?: number; now?: () => number; buildPollMs?: number; speechTimeoutMs?: number;
  /** v6.8.8 Gate A item 7 (A): where an echo-dropped record goes (default: the decision records). */ recordDecision?: (d: Record<string, unknown>) => void } = {}): TaiVoiceAdapter & { readonly helperRuntime: string | null; setInterruptionPolicy(): Promise<void> } {
  const bridge = opts.bridge ?? launcherSpeechBridge();
  const responder = opts.responder ?? createFixtureResponder();
  const now = opts.now ?? (() => Date.now());
  const buildPollMs = opts.buildPollMs ?? 1500;
  let ctx: TaiAdapterConnectContext | null = null, stream: AbortController | null = null, voiceId: string | null = null;
  let replies = 0, activeUtterance: string | null = null, runtime: string | null = null, sessionTag = Math.random().toString(36).slice(2, 8);
  let transcriberReady = false, captureAmbient = false, lostInput: string | null = null;   // v6.8.5.3 Gate B: the current capture runs in ambient mode
  /* v6.8.6.1 Gate B: while this session lends LocAI Voice's microphone to scribe mode, capture events belong to the scribe
     session (scribeSession.ts), not to this conversation. `liveCapturing` tracks this session's own capture. */
  let scribeCapture = false, liveCapturing = false, hostLines = 0, detachScribe: (() => void) | null = null;
  let idleInUse = opts.idleSeconds ?? LISTEN_IDLE_SECONDS;   // C5: fixed for the session when it connects
  /* v6.8.8.6 session 6B (C6): when the session was asked for (wall-clock ms on this Mac; LocAI Voice times its start from
     it), and whether this capture's LocAI Voice announced captureSettled (micStarted.settles): then "listening" (mic.started)
     waits for it, so the stage never invites words a capture restart could still lose. */
  let sessionAskedAt: number | null = null, awaitingSettle = false;
  let helperSkipped = false;   // v6.8.8.9 s4 (0.2): this session is a silent replay's and never started LocAI Voice's helper
  /* v6.8.8.9 s5 (0.1c). Cause (12-17: LocAI Voice died 11 s into Gemma's first reply; the session stopped, "Adapter
     connection ended", and the reply's unsaid part was lost to him): a helper that ends mid-conversation no longer ends it.
     `voiceDown` makes every sentence text only (shown, as a held sentence is); the reply in flight ends as text, whole; the
     helper is started again once (`voiceRestarted`), and capture resumes if it was on. `connectedNow`: the start is over
     (an exit before it is the start's failure, with the same line). */
  let voiceDown = false, voiceRestarted = false, connectedNow = false, captureWanted = false;
  /* v6.8.8.9 s7 (V3). Cause (tai-mxtevrk6-nh34xu, 12-18: after LocAI Voice was restarted his sentences overwrote earlier ones):
     each helper numbers his turns from 1 (`apple-u<n>`), so a restarted helper's first turn reused an id this conversation
     already held and was absorbed as a late revision of that turn, unanswered. The page hands the helper the next number at
     every capture start (`turnFrom`); a helper numbers on from it and never back. */
  let turnsNumbered = 0;
  const noteTurnNumber = (id: unknown) => { const m = /^apple-u(\d+)$/.exec(typeof id === 'string' ? id : ''); if (m) turnsNumbered = Math.max(turnsNumbered, Number(m[1])); };
  const VOICE_LOST = 'voice-lost';
  /** v6.8.8.9 s6 (0.4): her one line when her voice is back after a sentence of his was lost with LocAI Voice. */
  const VOICE_LOST_TURN_LINE = 'Sorry, I lost what you just said. Please say it again.';
  const shownOnly = () => opts.textOnly === true || replaySilent(), shownWhy = () => (opts.textOnly ? HOME_TEXT_ONLY : REPLAY_SILENT);
  const textOnly = (j?: Reply) => shownOnly() || voiceDown || answeredOnPhone(j?.turnId);
  type Reply = { id: string; abort: AbortController; context: TaiAdapterConnectContext; heard: string; heardMs: number; started: boolean; sequence: number; error?: unknown;
    /** v6.8.6.1 Gate F: the reply's sentences in order (for the one-sentence lookahead of a Qwen3-TTS voice). */
    texts?: string[]; prefetched?: Set<number>; basis?: 'proportional-estimate' | 'synthesizer-reported-range';
    /** v6.8.5.3 Gate E reissue: the owner turn this reply answers, and the look operation in force when it began. */
    turnId?: string; lookOp?: number; settled?: Promise<void>;
    /** v6.8.6.3 Gate A (§3.2b/§3.5): playback timing from the helper's own events, and a hold (voice not ready). */
    startedAt?: number; firstAudioAt?: number; lastEndAt?: number; gaps?: number[]; played?: number; held?: string; heldSentences?: number; warming?: boolean;
    /** v6.8.8.6 s3 (C3): a sentence of it was only a web address, shown and not spoken */ addressOnly?: boolean;
    /** v6.8.6.3 Gate S round 2 (CORR-01): a terminal event (heard, text-only, cancelled or error) was emitted for this reply. */
    terminal?: boolean;
    deliveries?: Array<{ text: string; delivered: (basis: 'spoken' | 'text-shown') => void; done: boolean }>;
    /** v6.8.6.3 Stage 2 checkpoint V: the Apple voice took this reply (owner's "Use the Apple voice while warming up"), when
     *  and why; and whether any of it was heard in the chosen Qwen voice. The selected voice is not what spoke. */
    appleFallback?: { reason: string; atMs: number | null }; qwenHeard?: boolean; /** v6.8.6.4: which engine LocAI Voice said produced the generated audio. */ generatedBy?: 'pocket' | 'qwen';
    /** Stage 3 U.1: an Apple voice LocAI Voice reported speaking a sentence of this reply (its label), fallback or not. */
    appleHeard?: string;
    /** v6.8.7.3 D5: a reply spoken as one utterance (Apple, not streaming): its words as said, to map heard text back. */
    spoken?: Speakable;
    /** v6.8.7.4 D1.2: the acknowledgment planned for this reply, when Ty's turn ended, and the line while it plays (the
     *  answer's first sound queues behind it). */
    ack?: AckHandle; endedAt?: number; ackPlaying?: Promise<void>;
    /** Checkpoint A (C6): when the model's first words arrived, and whether it has finished writing. */
    firstTextAt?: number; textDone?: boolean; voiceAskedAt?: number;
    /** v6.8.8.3 G3 (a): when this reply was first audible, on either speech path (a streamed reply's segments, or one
     *  utterance); the join window after a capped turn runs from it. */
    audibleAt?: number;
    /** C2 (the close): how the streamed reply's first piece was cut (a natural break, a sentence end, the size bound). */
    firstCut?: () => FirstCut | null;
    /** v6.8.8.9 s5 (0.1c): LocAI Voice ended while this reply was being said; it ends as text, whole. */
    voiceLost?: boolean };
  let reply: Reply | null = null;
  let wakeAcknowledgment: Promise<boolean> | null = null;
  let acknowledgedEpoch: number | null = null;
  const speech = new Map<string, { reply: Reply; finish: (event: HelperEvent) => void; cancel: () => void; spoken: Speakable; /** 0.1c */ drop?: () => void }>();
  /** v6.8.5.3 Gate E reissue: one record per spoken turn. A turn is replied to ONCE, when settled; a later final for the
   *  same id (same audio, more words) revises it instead of opening a second request. */
  type SpokenTurn = { text: string; responded: boolean; origin: TaiTurnOrigin; closedAt: number; cap: ReturnType<typeof setTimeout> | null; revisions: number;
    /** v6.8.8.8 s8 (Gate V6.3): LocAI Voice said whether this turn's first sound began inside her own (absent: it did not
     *  say). False: what he said starts after her sound, so her words at its front are his (a re-ask), never trimmed. */
    startInHerSound?: boolean;
    /** v6.8.7.4 D1.3: LocAI closed it on a complete request, before LocAI Voice did. */
    early?: boolean;
    /** Round 3 (K1): how many times later words of this turn became a turn of their own, and where its audio ended
     *  (LocAI Voice's range, when it reports one): a revision whose audio ends there re-reports the same speech. */
    splits?: number; audioEnd?: number;
    /** v6.8.8 Gate A2 item 6: where its audio began (LocAI Voice's range), so a turn settled later is judged by its sound. */
    audioStart?: number;
    /** v6.8.8 Gate A2 item 6: it began with her reply's words, which were removed (the reply they were judged against);
     *  every later result for the same audio is cut the same way. */
    cut?: { reply: string };
    /** v6.8.8 U2 (item 1): these words continue the turn TAI had begun answering; the brain judges the joined sentence. */
    continues?: { turnId: string; joined: string };
    /** v6.8.8 Gate A item 7 (A): dropped as her reply heard back (the reply's words it was judged against; never sent). */
    echo?: { reply: string };
    /** v6.8.8 Gate A item 7 (B): the words LocAI Voice has reported for this turn since it reopened it (its partials). */
    heardSince?: string;
    /** v6.8.8 close (F10): closed on provisional words: how many provisional closes and reopens LocAI Voice sent for it, and
     *  when its latest close reached LocAI (the settle record says which of them the wait came from). */
    settle?: { closes: number; reopens: number; lastCloseAt: number };
    /** v6.8.8.4 A2: false when the page's helper-silent guard answered it (LocAI Voice never settled it): no host action
     *  and no acknowledgment before the decision. `cap` is that guard's timer. */
    settledByVoice?: boolean;
    /** v6.8.8.4 A3: when her reply to it first sounded; when a reply to it ended with nothing heard; when LocAI Voice last
     *  reopened it (his continuation began); when the decision read it as a hold (she keeps listening). */
    audibleAt?: number; quietSince?: number; reopenedAt?: number; heldAt?: number;
    /** v6.8.8.4 A3: when her answer to it finished sounding (her whole reply heard). */
    spokenEndAt?: number;
    /** v6.8.8.6 session 4B (Gate L): Smart Turn scored its latest close as not finished (LocAI Voice's `final` smartTurn:
     *  scored, score under SMART_TURN_COMPLETE). Such a turn gets no hold line: he may well go on. */
    closeUnfinished?: boolean;
    /** v6.8.8.4 B1: the voice layer was unsure of it (memory never learns from it). */
    unsure?: TaiVoiceUnsure };
  const finals = new Map<string, SpokenTurn>();
  /** v6.8.8.3 G3 (a): the latest words of a turn LocAI Voice heard over her reply and held (it may drop the turn at its close). */
  const heldText = new Map<string, string>();
  /** v6.8.8.4 A5: turns whose held words LocAI Voice then confirmed as an interruption of hers (its `bargeIn`): his. */
  const heldConfirmed = new Set<string>();
  /* v6.8.8 Gate A item 7 (A): her reply as it played (from the playback events this adapter emits), when each spoken turn's
     first words reached LocAI, and the turns whose words stopped looking like her reply (their partials are shown). */
  let heardReply: HeardReply | null = null;
  /* v6.8.8.2 R3 (Ty's tai-mwwohvkt u4 "Steel", u5 "mention Th name"; tai-mwwo0h1x u3, u10). Cause: each was her reply heard
     back, its audio inside that reply's playback, but its final reached LocAI after her NEXT reply had started playing;
     `heardReply` had already been replaced by the new reply, so the turn was compared with words it never contained and
     kept as Ty's (and answered, cutting her off). Her last replies stay here, with their sound, so a turn is judged
     against every recent reply whose playback (plus its tail) its audio overlaps, however late its text arrives. */
  let pastHeard: HeardReply[] = [];
  const PAST_HEARD_KEEP = 2;
  const heardById = (id: string | null | undefined): HeardReply | null => (!id ? null : heardReply?.responseId === id ? heardReply : pastHeard.find(h => h.responseId === id) ?? null);
  /** The current reply first, then the earlier ones (newest first). */
  const heardCandidates = (): HeardReply[] => [...(heardReply ? [heardReply] : []), ...pastHeard];
  /** v6.8.8.2 R3: judge a turn against her current reply and her recent ones; a drop on any wins, then a trim. The reply it
   *  matched is returned for the echo's reference. */
  function judgeHer(text: string, beganAt: number, at: number, audio?: readonly [number, number]): { judged: EchoJudgement | null; heard: HeardReply | null } {
    let trim: { judged: EchoJudgement; heard: HeardReply } | null = null;
    for (const h of heardCandidates()) {
      // An earlier reply is judged only by sound (its audio overlapping that reply's playback) or within its page tail.
      const j = judgeHerTurn(text, beganAt, h, at, audio);
      if (j?.kind === 'drop') return { judged: j, heard: h };
      if (j?.kind === 'trim' && !trim) trim = { judged: j, heard: h };
    }
    return trim ?? { judged: null, heard: heardReply };
  }
  const firstWordsAt = new Map<string, number>();
  const echoReleased = new Set<string>();
  /* v6.8.8 Gate A2 item 6: LocAI Voice's own stamp (`at`) of the live microphone's start: the audio clock's 0 on its event
     clock (THE CLOCK, top of this file). Null when unknown: no stamp, a replayed event, the microphone stopped, or the input
     graph reopened (the audio clock paused while the event clock ran). */
  let micAnchor: number | null = null;
  /** Where on the audio clock this helper event happened: LocAI Voice's micAudioMs when it sends one, else its stamp from
   *  the microphone's start; null when neither is known. */
  function voiceAudioMs(e: HelperEvent): { ms: number; clock: 'audio' | 'voice' } | null {
    if (e.replayed === true) return null;
    if (typeof e.micAudioMs === 'number' && Number.isFinite(e.micAudioMs)) return { ms: e.micAudioMs, clock: 'audio' };
    if (micAnchor != null && typeof e.at === 'number' && Number.isFinite(e.at)) return { ms: e.at - micAnchor, clock: 'voice' };
    return null;
  }
  /** v6.8.8 Gate A2 item 6: one of her reply's sentences started or ended sounding (LocAI Voice's ttsStarted/ttsEnded). */
  function noteSound(replyId: string | null, e: HelperEvent, edge: 'start' | 'end') {
    const h = heardById(replyId);   // R3: a reply that is no longer the current one still gets its end
    if (!h) return;
    const p = voiceAudioMs(e), s = h.sound ??= { start: null, end: null, playing: false, clock: p?.clock ?? 'voice' };
    if (!p) { s.lost = true; return; }
    if (p.clock === 'voice') s.clock = 'voice';   // a span is only as exact as its weaker stamp
    if (edge === 'start') { s.start ??= p.ms; s.playing = true; } else { s.end = p.ms; s.playing = false; }
  }
  /** The microphone's clock changed (a new start, a stop, a reopened input): her sound so far is not on the next one. */
  function micClockChanged(anchor: number | null) { micAnchor = anchor; for (const h of heardCandidates()) if (h.sound) h.sound.lost = true; }
  const bounded = (s: { size: number; keys(): IterableIterator<string>; delete(k: string): boolean }) => { if (s.size > 50) s.delete(s.keys().next().value!); };
  /** v6.8.8.4 A3: the decision read his turn as a hold (he had not finished): she says nothing and keeps listening, and
   *  no acknowledgment plays; his next words join the turn (`continuesTurn`). From the route's typed fields only. */
  function noteHold(turnId: string, j: Reply, route: import('./sessionProtocol').TaiTurnRoute) {
    if (route.request !== 'hold' || route.answeredBy !== 'none') return;
    const t = finals.get(turnId);
    if (t) t.heldAt = now();
    j.ack?.cancel();
  }
  const cancelledWaiters = new Set<() => void>();
  /* v6.8.7.4 D1.2: the acknowledgment lines in TAI's current voice (prepared at connect), and the lines playing now. */
  const ackBank = createAckVoiceBank();
  const acks = new Map<string, { turnId: string; choice: AckChoice; finish: () => void; started: boolean }>();
  /* Checkpoint A (C7): owner turns that already had their acknowledgment (a restarted reply to the same turn gets none),
     and (C2) the restart waiting for a revised sentence to stop changing. */
  const ackSaid = new Set<string>();
  let revising: { id: string; timer: ReturnType<typeof setTimeout> } | null = null;
  const clearRevising = () => { if (revising) { clearTimeout(revising.timer); revising = null; } };
  /* v6.8.7.4 D1.3/D1.4: when each spoken turn's words last changed (its end of speech), the turn still open (its words, the
     early-start and complete-request timers), and the close delays Ty tuned in LocAI Voice (the most LocAI may wait). */
  const lastPartialAt = new Map<string, number>();
  let open: { id: string; text: string; stable: ReturnType<typeof setTimeout> | null; close: ReturnType<typeof setTimeout> | null } | null = null;
  let tunedClose: CloseDelays = { ...DEFAULT_CLOSE_DELAYS };
  const clearOpen = () => { if (open) { if (open.stable) clearTimeout(open.stable); if (open.close) clearTimeout(open.close); open = null; } };
  const noteTuned = (v: Record<string, unknown>) => {
    const p = v.partialTurnDelayMs, f = v.finalTurnDelayMs;
    tunedClose = { partialTurnDelayMs: typeof p === 'number' && p > 0 ? p : tunedClose.partialTurnDelayMs, finalTurnDelayMs: typeof f === 'number' && f > 0 ? f : tunedClose.finalTurnDelayMs };
  };
  const waiters = new Map<string, Array<(e: HelperEvent) => void>>();
  const waitFor = (type: string, ms: number) => new Promise<HelperEvent>((resolve, reject) => {
    const signal = ctx?.signal;
    const cleanup = () => { clearTimeout(t); signal?.removeEventListener('abort', cancel); cancelledWaiters.delete(cancel); waiters.set(type, (waiters.get(type) ?? []).filter(x => x !== receive)); };
    const cancel = () => { cleanup(); reject(new DOMException('Speech setup cancelled', 'AbortError')); };
    const receive = (e: HelperEvent) => { cleanup(); resolve(e); };
    const t = setTimeout(() => { cleanup(); reject(new Error(`Speech helper did not answer (${type}) within ${ms / 1000} s`)); }, ms);
    cancelledWaiters.add(cancel); signal?.addEventListener('abort', cancel, { once: true });
    waiters.set(type, [...(waiters.get(type) ?? []), receive]);
    if (signal?.aborted) cancel();
  });
  const emit: TaiAdapterConnectContext['sink']['emit'] = (e) => { if (ctx && !ctx.signal.aborted) { notePlayback(e); ctx.sink.emit(e); } };
  /** v6.8.8 Gate A item 7 (A): what of her newest reply was heard, and when it stopped playing. */
  let written: { responseId: string; text: string } | null = null;   // the newest reply's words as written so far
  function notePlayback(e: Parameters<TaiAdapterConnectContext['sink']['emit']>[0]) {
    if (e.type === 'response.generated') {
      if (written?.responseId !== e.responseId) written = { responseId: e.responseId, text: '' };
      written.text = e.cumulative ? e.text : written.text + e.text;
      if (heardReply?.responseId === e.responseId) heardReply.saying = written.text;
    }
    else if (e.type === 'playback.started') { if (heardReply?.responseId !== e.responseId) {
      // R3: the reply that was playing is kept with its sound for a turn whose words arrive late.
      if (heardReply && (heardReply.text || heardReply.saying || heardReply.sound)) { heardReply.endedAt ??= e.at; pastHeard = [heardReply, ...pastHeard.filter(h => h.responseId !== heardReply!.responseId)].slice(0, PAST_HEARD_KEEP); }
      heardReply = { responseId: e.responseId, text: '', endedAt: null, bargedIn: false, ...(written?.responseId === e.responseId ? { saying: written.text } : {}) }; } }
    else if ((e.type === 'playback.progress' || e.type === 'playback.ended') && heardById(e.responseId)) {
      const h = heardById(e.responseId)!;
      if (e.heardText.length >= h.text.length || h === heardReply) h.text = e.heardText;
      if (e.type === 'playback.ended') h.endedAt = e.at;
    }
  }
  const command = async (body: Record<string, unknown>) => {
    const asked = Date.now();
    const r = await bridge.post('/tai/speech/command', body);
    // Corrective round 3 (K4): LocAI Voice's operations are timed like LocAI Senses' (page, launcher, app, main-thread wait).
    if (r.ok && r.body?.receipt && typeof r.body.receipt === 'object') noteNativeHop(Date.now() - asked, r.body.receipt as { ms?: number; roundTripMs?: number; queuedMs?: number }, Date.now(), `voice.${String(body.cmd).slice(0, 40)}`);
    if (!r.ok) throw new Error(String(r.body.error ?? `Speech helper refused ${String(body.cmd)} (HTTP ${r.status})`));
  };

  /** Round 3 (K1): LocAI Voice takes LocAI's turn boundaries (it says so in `ready`). Where a turn ends is decided in
   *  LocAI Voice's VoiceTurnEngine (`closeTurn` on Ty's tuned silence; `absorbLateResult` for later words). LocAI tells it
   *  when TAI's reply to a turn first sounds ('answered') and when LocAI closed a turn itself ('closed'): from then on,
   *  words that extend that turn open a new one there. An older LocAI Voice gets nothing it would refuse. */
  let turnBoundaries = false;
  const boundariesSent = new Set<string>();
  const sendTurnBoundary = (turnId: string, why: 'answered' | 'closed') => {
    const key = `${why}:${turnId}`;
    if (!turnBoundaries || boundariesSent.has(key)) return;
    boundariesSent.add(key); if (boundariesSent.size > 200) boundariesSent.delete(boundariesSent.values().next().value!);
    void command({ cmd: 'turnBoundary', turnId, why }).catch(() => undefined);
  };
  const current = (j: Reply) => reply === j && ctx === j.context && !j.abort.signal.aborted && !j.context.signal.aborted;
  /** v6.8.6.3 Gate S round 2 (CORR-01): exactly one terminal event for a reply whose sentences have all finished. A reply
   *  that played ends with playback.ended (what was heard); a reply that never produced audio (every sentence held: TAI's
   *  Qwen voice was not ready, or synthesis failed in wait mode) ends as text only, with no invented heard audio. Before
   *  this, the silent reply had no terminal event at all and stayed active (owner smoke A2.3). */
  function reportDelivery(j: Reply, basis: 'spoken' | 'text-shown') {
    const compact = (s: string) => s.toLowerCase().replace(/\s+/g, '');
    for (const d of j.deliveries ?? []) if (!d.done && (basis === 'text-shown' || compact(j.heard).includes(compact(d.text)))) {
      d.done = true; d.delivered(basis);
    }
  }
  /** C2: the acknowledgment of a reply that has not sounded yet is withdrawn (his words came first). */
  const quietAck = (why: string) => { const j = reply; if (j && current(j) && !j.started && !j.terminal && (j.ack?.state === 'waiting' || j.ack?.state === 'postponed')) { j.ack!.cancel(); noteVoiceDiagnostic({ at: now(), kind: 'held', voiceId, responseId: j.id, reason: `ack-withdrawn:${why}` }); } };
  const silentCause = (j: Reply) => j.held ?? (j.addressOnly ? 'only-an-address' : !(j.texts ?? []).some(x => x.trim()) && !j.spoken?.text.trim() ? 'empty-reply' : 'no-audio');
  function finishReply(j: Reply) {
    if (!current(j) || j.terminal) return;
    j.terminal = true;
    // v6.8.8.4 A3: her answer to his turn has finished sounding: words he says from now answer her, they do not continue it.
    { const t = j.turnId ? finals.get(j.turnId) : undefined; if (t && j.started) t.spokenEndAt = now(); }
    const heardAll = j.started && !j.voiceLost;   // 0.1c: a reply whose voice was lost is shown whole
    reportDelivery(j, heardAll ? 'spoken' : 'text-shown');
    if (heardAll) emit({ type: 'playback.ended', at: now(), responseId: j.id, heardText: j.heard, heardMs: j.heardMs, completed: true, basis: j.basis ?? 'synthesizer-reported-range' });
    /* v6.8.8.6 session 3 (C3): a reply that made no sound says why, on its turn's route (the reducer). The causes: the
       voice layer held it (j.held: her voice failed or was not ready, or the reply was silenced); it was only a web address
       (shown, never spoken: D5); the model's text was empty; otherwise no audio came for it. */
    else emit({ type: 'response.text-only', at: now(), responseId: j.id, reason: silentCause(j) });
    noteVoiceDiagnostic({ at: now(), kind: 'reply-ended', voiceId, responseId: j.id, reason: heardAll ? 'heard' : `text-only:${silentCause(j)}`, ...(j.startedAt != null ? { ms: now() - j.startedAt } : {}) });
  }
  /** v6.8.5.2 Gate D — tell LocAI Voice the owner's interruption policy and record what it confirmed. A build without the
   *  verb (or the legacy helper, which answers without forwarding) is `unavailable`: it behaves as Immediate cutoff. */
  async function applyInterruptionPolicy() {
    const policy = (opts.interruptionPolicy ?? loadInterruptionPolicy)();
    const r = await bridge.post('/tai/speech/command', { cmd: 'interruptionPolicy', policy }).catch(() => null);
    emit({ type: 'voice.policy', at: now(), policy: r?.ok && r.body?.forwarded !== false ? policy : 'unavailable' });
  }
  const markReply = (kind: TaiInterruptionMark['kind'], extra: { ms?: number; cause?: string } = {}) => {
    if (reply && current(reply)) emit({ type: 'interruption.mark', at: now(), responseId: reply.id, mark: { kind, at: now(), attribution: 'unknown', ...extra } });
  };
  /** v6.8.6.1 Gate F — a Qwen3-TTS voice synthesizes ahead while this sentence plays. v6.8.6.3 Gate A (§3.2b): two
   *  sentences ahead (the worker generates one at a time, so a short sentence followed by a long one no longer leaves a
   *  gap while the long one is still being made). The launcher keeps at most four jobs. */
  const PREFETCH_AHEAD = 2;
  function prefetchNext(j: Reply, seq: number) {
    // Gate S round 3 (VOICE-01): a held sentence no longer silences the reply, so its later sentences are still prefetched.
    if (!isGeneratedVoice(voiceId) || !j.texts || !current(j) || j.appleFallback) return;   // checkpoint V: Apple took the reply
    j.prefetched ??= new Set();
    for (let k = seq; k < seq + PREFETCH_AHEAD; k++) {
      const next = j.texts[k];   // sentence k+1 (texts are 0-based)
      if (!next || j.prefetched.has(k + 1)) continue;
      j.prefetched.add(k + 1);
      // Gate T corrective: the sentence is made ahead from the words that will be spoken (speakable), so the launcher
      // reuses it (it matches by text). Before, a sentence with a source label or her name was made twice.
      const ahead = speakable(next).text;
      if (!ahead.trim() || ahead.length > 400) continue;
      void command({ cmd: 'ttsPrefetch', utteranceId: `${j.id}-s${k + 1}`, text: ahead, voiceId, replyId: j.id }).catch(() => undefined);
    }
  }
  /** v6.8.6.3 Gate A (§3.2b): how TAI's chosen voice speaks this sentence: never switching voices inside a reply. */
  function voiceFields(generated: boolean) { return speechVoiceFields(voiceId, generated); }
  const playbackBasis = (e: HelperEvent) => e.basis === 'proportional-estimate' ? 'proportional-estimate' as const : 'synthesizer-reported-range' as const;
  /** v6.8.7.4 D1.2: the answer's first sound is due: no acknowledgment from now on, and one already playing finishes first
   *  (the answer waits at most the rest of that line; Stop or talking over it stops both). */
  async function answerSoundDue(j: Reply) {
    j.ack?.answerSoundRequested();
    if (j.ackPlaying) { const t0 = now(); await j.ackPlaying; noteVoiceStart(j.turnId, { behindAckMs: now() - t0 }); }
  }
  /** v6.8.7.4 D1.2: say the acknowledgment line in TAI's voice as part of this reply (LocAI Voice keys talking over it and
   *  Stop to the reply). It is not the answer: no reply text, no heard text, no history, and not `firstAudioOut`. */
  function playAck(j: Reply, turnId: string, choice: AckChoice) {
    if (!current(j) || j.started) return;
    const utteranceId = `${j.id}-ack`;
    let done: () => void = () => {};
    j.ackPlaying = new Promise<void>(r => { done = r; });
    const finish = () => { if (!acks.delete(utteranceId)) return; clearTimeout(guard); j.abort.signal.removeEventListener('abort', finish); done(); };
    const guard = setTimeout(finish, ACK_PLAY_GUARD_MS);
    acks.set(utteranceId, { turnId, choice, finish, started: false });
    j.abort.signal.addEventListener('abort', finish, { once: true });
    // Checkpoint A (C7): the record is written when the line is asked for (`heard` follows LocAI Voice's own report), and
    // this owner turn has had its line: a restarted reply to the same turn says none.
    ackSaid.add(turnId); if (ackSaid.size > 60) ackSaid.delete(ackSaid.values().next().value!);
    noteTurnAck(turnId, { doing: choice.doing, line: choice.line, heard: false });
    // A Pocket voice replays the line's kept audio (the launcher refuses a line it does not hold: then nothing is said).
    const speed = loadTtsPrefs().speed;
    void bridge.post('/tai/speech/command', ackBank.kept ? { cmd: 'ackSpeak', utteranceId, text: choice.text, replyId: j.id, voiceId, ...(speed !== 1 ? { speed } : {}) }
      : { cmd: 'speak', utteranceId, text: choice.text, replyId: j.id, ...voiceFields(false) }).then(r => {
        if (!r.ok) { finish(); return; }
        if (r.body.repeat === true) noteTurnAckFact(turnId, { repeat: true });   // the launcher's own count: same line as the one before
      }).catch(finish);
  }
  /** v6.8.7.4 D1.2: warm-up, in the background: a Pocket voice's lines are synthesised once by the launcher and kept;
   *  each becomes ready here when the launcher holds its audio (now, or later by `ackReady`). Never on a turn's path. */
  function prepareAckLines(c: TaiAdapterConnectContext) {
    const v = voiceId, lines = ackBank.prepare(v);
    if (!lines.length) return;
    // v6.8.8.10 s2 (0.2): in batches the launcher accepts (ack-limits.mjs), core lines first (ackWarmOrder); a refused
    // batch is named on the turn record (`not-ready/0 refused 422`) instead of being dropped without a word.
    for (const batch of ackPrepareBatches(lines)) void bridge.post('/tai/speech/command', { cmd: 'ackPrepare', voiceId: v, lines: batch }).then(r => {
      if (ctx !== c) return;
      if (!r.ok) { ackBank.refused(v, String(r.status)); return; }
      if (Array.isArray(r.body.ready)) for (const l of r.body.ready) ackBank.markReady(v, String(l));
    }).catch(() => { if (ctx === c) ackBank.refused(v, 'unreachable'); });
  }
  /** v6.8.8.9 s3 (0.2): a sentence of a silent conversation replay is shown, not spoken; the reply ends as text only with
   *  reason REPLAY_SILENT (finishReply), and LocAI Voice is told the reply ended, as for a reply that is only an address. */
  async function silentSentence(j: Reply, final: boolean) {
    j.held ??= answeredOnPhone(j.turnId) ? ON_HIS_PHONE : voiceDown ? VOICE_LOST : shownWhy(); j.heldSentences = (j.heldSentences ?? 0) + 1;
    if (voiceDown && j.started) j.voiceLost = true;
    if (final && !helperSkipped && !voiceDown) await command({ cmd: 'replyEnd', replyId: j.id }).catch(() => undefined);
  }
  /* v6.8.8.9 s8 (0.6). Cause to find (Ty's 12-18 conversation tai-mxtnhkst-yg6gjc: r1's text whole at 6.8 s and its sound at
     13.3 s; r2 3.8 s and 6.9 s; r5 4.6 s and 7.7 s): the reply's record said when the voice was asked and heard, not where the
     time between went. Each spoken reply's `voiceStart` carries five stamps, ms since the reply began: her first sentence
     whole, her text whole, speech asked, the first audio received from the launcher, playback started. */
  const stamp = (j: Reply, key: 'firstSentenceWholeMs' | 'textWholeMs' | 'speechAskedMs' | 'audioReceivedMs' | 'playbackStartedMs', at = now()) => { if (j.startedAt != null) noteVoiceStart(j.turnId, { [key]: at - j.startedAt }); };
  async function speakSegment(j: Reply, text: string, final = false) {
    if (!current(j)) return;
    stamp(j, 'firstSentenceWholeMs');   // s8 (0.6): kept once (noteVoiceStart keeps a fact's first value)
    if (textOnly(j)) { await silentSentence(j, final); return; }   // 0.2; s5 0.1c: LocAI Voice is down
    if (j.ack) { await answerSoundDue(j); if (!current(j)) return; }
    // v6.8.7.3 D5: TAI never speaks a web address. LocAI Voice gets the cleaned words; what was heard maps back to the
    // sentence as written, so the transcript and "what you heard" keep the model's text. A sentence with nothing left to
    // say (an address on its own) is reached, not spoken.
    const spoken = speakable(text);
    if (!spoken.text.trim()) {
      if (text.trim()) j.addressOnly = true;
      if (ctx === j.context) { j.heard += text; emit({ type: 'playback.progress', at: now(), responseId: j.id, heardText: j.heard, heardMs: j.heardMs, basis: j.basis ?? 'synthesizer-reported-range' }); }
      if (final) await command({ cmd: 'replyEnd', replyId: j.id }).catch(() => undefined);
      return;
    }
    const utteranceId = `${j.id}-s${++j.sequence}`;
    const seq = j.sequence;
    activeUtterance = utteranceId;
    await new Promise<void>((resolve, reject) => {
      // Keep the mapping briefly after abort so a genuine native cancellation receipt is retained.
      const aborted = () => reject(new DOMException('Speech cancelled', 'AbortError'));
      const timer = setTimeout(() => { cleanup(); reject(new Error('Native speech did not finish within its deadline.')); }, opts.speechTimeoutMs ?? 90_000);
      const cleanup = () => { clearTimeout(timer); j.abort.signal.removeEventListener('abort', aborted); speech.delete(utteranceId); };
      const finish = (e: HelperEvent) => {
        cleanup();
        if (e.completed === true && e.held !== true) { j.lastEndAt = now(); j.played = (j.played ?? 0) + 1; }
        if (ctx === j.context) {
          j.heard += heardAsWritten(spoken, String(e.heardText ?? '')); j.heardMs += Number(e.heardMs ?? 0);
          if (e.completed === true) reportDelivery(j, 'spoken');
          if (e.basis === 'proportional-estimate') j.basis = 'proportional-estimate';
          if (e.completed === true && current(j)) emit({ type: 'playback.progress', at: now(), responseId: j.id, heardText: j.heard, heardMs: j.heardMs, basis: j.basis ?? 'synthesizer-reported-range' });
          else if (j.started) emit({ type: 'playback.ended', at: now(), responseId: j.id, heardText: j.heard, heardMs: j.heardMs, completed: false, basis: j.basis ?? 'synthesizer-reported-range', ...(typeof e.stopLatencyMs === 'number' ? { stopLatencyMs: e.stopLatencyMs } : {}) });
        }
        if (e.completed === true) resolve(); else reject(new DOMException('Speech interrupted', 'AbortError'));
      };
      speech.set(utteranceId, { reply: j, finish, spoken, cancel: () => { cleanup(); reject(new DOMException('Speech disposed', 'AbortError')); },
        // 0.1c: LocAI Voice ended under this sentence: it is shown, not spoken, and the reply goes on as text
        drop: () => { cleanup(); j.held ??= VOICE_LOST; j.heldSentences = (j.heldSentences ?? 0) + 1; if (j.started) j.voiceLost = true; if (activeUtterance === utteranceId) activeUtterance = null; resolve(); } });
      j.abort.signal.addEventListener('abort', aborted, { once: true });
      // v6.8.5 Gate B: LocAI Voice keys barge-in to the reply, not the sentence (replyId; final marks the last sentence).
      // v6.8.6.1 Gate F: a Qwen3-TTS voice is synthesized by the launcher and played by LocAI Voice (same playback facts);
      // the owner's fallback Apple voice speaks the sentence if Qwen3-TTS is not ready, too slow to start, or fails.
      const generated = isGeneratedVoice(voiceId) && spoken.text.length <= 400;
      markTurn(j.turnId, 'voiceRequest');   // v6.8.7.4 D0: the first request to the voice for this reply
      if (j.voiceAskedAt == null) {   // Checkpoint A (C6): the first sentence's request, and what was true when it was made
        j.voiceAskedAt = now(); stamp(j, 'speechAskedMs', j.voiceAskedAt);   // s8 (0.6)
        noteVoiceStart(j.turnId, { ...(j.firstTextAt != null ? { wordsToRequestMs: j.voiceAskedAt - j.firstTextAt } : {}), firstSentenceChars: spoken.text.length, brainStillWriting: !j.textDone, engine: generated ? engineOfVoice(voiceId) : 'apple', ...(j.firstCut?.() ? { firstCut: j.firstCut()! } : {}) });
      }
      void command({ cmd: generated ? 'speakGenerated' : 'speak', utteranceId, text: spoken.text, replyId: j.id, ...(captureAmbient ? { ambientTurnId: j.turnId } : {}), ...(final ? { final: true } : {}),
        ...voiceFields(generated) }).catch(err => { cleanup(); reject(err); });
      if (generated) prefetchNext(j, seq);
    });
  }

  /** v6.8.6.1 Gate B — one short host line (scribe confirmation, status, recap): built-in speech, never a model
   *  response. Waits for any reply in progress so lines never talk over TAI. */
  async function sayHostLine(c: TaiAdapterConnectContext, text: string) {
    const prior = reply; if (prior?.settled) await prior.settled;
    if (ctx !== c || c.signal.aborted) return;
    const j: Reply = { id: `apple-host${++hostLines}`, abort: new AbortController(), context: c, heard: '', heardMs: 0, started: false, sequence: 0 };
    const abort = () => j.abort.abort(); c.signal.addEventListener('abort', abort, { once: true });
    reply = j;
    emit({ type: 'response.started', at: now(), responseId: j.id, source: 'local-echo', model: { requested: 'Built-in TAI line', resolved: 'local-host-line' } });
    emit({ type: 'response.generated', at: now(), responseId: j.id, text, cumulative: true });
    emit({ type: 'response.completed', at: now(), responseId: j.id, audible: true });
    try {
      await speakSegment(j, text, true);
      if (current(j)) emit({ type: 'playback.ended', at: now(), responseId: j.id, heardText: j.heard, heardMs: j.heardMs, completed: true, basis: j.basis ?? 'synthesizer-reported-range' });
    } catch { /* an interrupted host line is simply not finished */ }
    finally { c.signal.removeEventListener('abort', abort); if (reply === j) reply = null; }
  }
  /** v6.8.6.1 Gate B — this session lends LocAI Voice's microphone to scribe mode (one capture at a time). */
  function scribeTransport(c: TaiAdapterConnectContext) {
    const quiet = async () => { await new Promise(r => setTimeout(r, 60)); const j = reply; if (j?.settled) await j.settled; for (let i = 0; i < 400 && (speech.size > 0 || activeUtterance); i++) await new Promise(r => setTimeout(r, 50)); };
    return attachScribeTransport({
      kind: 'voice-session',
      command: (body) => bridge.post('/tai/speech/command', body),
      say: (text) => sayHostLine(c, text),
      whenQuiet: quiet,
      async beforeScribe() {
        if (ctx !== c || c.signal.aborted) throw new Error('The voice session ended.');
        scribeCapture = true;
        if (liveCapturing) { const stopped = waitFor('micStopped', 5000); await command({ cmd: 'stop' }); await stopped; }
        emit({ type: 'mic.stopped', at: now(), reason: 'switch' });   // the microphone stays with LocAI Voice (scribe mode)
      },
      async afterScribe() {
        scribeCapture = false;
        if (ctx === c && !c.signal.aborted) await adapter.startCapture();   // TAI listens again
      },
    });
  }

  /** Built-in local speech, not a model response. Native engagement is the only trigger. */
  async function acknowledgeWake(c: TaiAdapterConnectContext): Promise<boolean> {
    const j: Reply = { id: `apple-wake${++replies}`, abort: new AbortController(), context: c, heard: '', heardMs: 0, started: false, sequence: 0 };
    const abort = () => j.abort.abort(); c.signal.addEventListener('abort', abort, { once: true });
    reply = j;
    emit({ type: 'response.started', at: now(), responseId: j.id, source: 'local-echo', model: { requested: 'Built-in wake acknowledgement', resolved: 'local-wake-acknowledgement' } });
    emit({ type: 'response.generated', at: now(), responseId: j.id, text: "What's up?", cumulative: true });
    emit({ type: 'response.completed', at: now(), responseId: j.id, audible: true });
    try {
      await speakSegment(j, "What's up?", true);
      if (!current(j)) return false;
      emit({ type: 'playback.ended', at: now(), responseId: j.id, heardText: j.heard, heardMs: j.heardMs, completed: true, basis: j.basis ?? 'synthesizer-reported-range' });
      return true;
    } catch (err) {
      if (ctx === c && !c.signal.aborted) {
        await command({ cmd: 'stop' }).catch(() => undefined);
        emit({ type: 'error', at: now(), reason: `Wake acknowledgement: ${String((err as Error)?.message ?? err)}`, retryable: true });
      }
      return false;
    } finally {
      c.signal.removeEventListener('abort', abort);
      if (reply === j) reply = null;
    }
  }

  /** Stage 3 U.1: what actually spoke this reply, from what LocAI Voice reported per sentence: never "none" when audio
   *  played. `apple-unannounced`: an Apple voice spoke a reply set to Qwen with no fallback event (a defect, shown as
   *  such); `unknown`: audio played but its voice was not reported. */
  function spokenByOf(j: Reply): NonNullable<TaiSpeechPlayback['spokenBy']> {
    if (!isGeneratedVoice(voiceId)) return j.played ? 'apple' : 'none';
    if (j.appleFallback) return 'apple-fallback';
    if (j.qwenHeard && j.appleHeard) return 'mixed';
    if (j.qwenHeard) return j.generatedBy ?? (isPocketVoice(voiceId) ? 'unknown' : 'qwen');   // v6.8.6.4: the engine LocAI Voice reported, never the one requested
    if (j.appleHeard) return 'apple-unannounced';
    return j.played ? 'unknown' : 'none';
  }
  /** v6.8.8.4 A3: what the brain is told about the turn it answers: which turn these words continue (a barge-in after her
   *  reply was audible), whether LocAI Voice settled it (host actions wait for a settled turn), and that it resumes a hold. */
  type TurnFacts = { continues?: { turnId: string; joined: string }; turnSettled?: boolean; resumedHold?: boolean; closeUnfinished?: boolean };
  const factsOf = (t: SpokenTurn): TurnFacts => ({ ...(t.continues ? { continues: t.continues } : {}), turnSettled: t.settledByVoice !== false, ...(t.closeUnfinished ? { closeUnfinished: true } : {}) });
  async function speakReply(userText: string, turnId: string, origin: TaiTurnOrigin, endedAt: number = now(), cause: UnheardReason = 'replaced', facts: TurnFacts = {}) {
    const waitingContext = ctx;
    // v6.8.7.4 D0: both waits are named in the turn record (telemetry/turnTimings.ts); a newer turn replacing a reply says so.
    if (wakeAcknowledgment && !await timedWait(turnId, 'wake-acknowledgment', wakeAcknowledgment, { beforeReply: true })) return;
    if (!ctx || ctx !== waitingContext || ctx.signal.aborted) return;
    // Checkpoint A (C2): a cancelled reply releases the next one at once. The interruption still reaches LocAI Voice first
    // (so a late Stop cannot cut the new reply), timed by itself; then the old reply gets REPLY_RELEASE_MS to tidy up.
    // Whatever it still does afterwards is no longer TAI's reply (`current(j)`), so nothing of it is shown, spoken or kept.
    if (reply) {
      const prior = reply;
      if (!prior.abort.signal.aborted && !prior.terminal) { noteUnheardCause(cause); await timedWait(turnId, 'previous-reply-interrupt', interruptReply(prior.id), { beforeReply: true }); }
      let t: ReturnType<typeof setTimeout> | undefined;
      await timedWait(turnId, 'previous-reply-settle', Promise.race([prior.settled ?? Promise.resolve(), new Promise<void>(r => { t = setTimeout(r, REPLY_RELEASE_MS); })]), { beforeReply: true });
      clearTimeout(t);
      if (!ctx || ctx !== waitingContext || ctx.signal.aborted) return;
      if (reply === prior) reply = null;
    }
    const c = ctx, turnIndex = ++replies;
    let done: () => void = () => {};
    // Stage 3 U.1: reply ids are unique per session. They restarted at apple-r1 in every new session, and the launcher's
    // per-reply voice state (Apple took this reply, heard in Qwen, ended) outlived the session, so a new session's reply
    // could inherit an old reply's "Apple" decision: spoken in the fallback voice with no Qwen job, receipt or fallback event.
    const j: Reply = { id: `apple-r${turnIndex}-${sessionTag}`, abort: new AbortController(), context: c, heard: '', heardMs: 0, started: false, sequence: 0, turnId, lookOp: lookState().operationId,
      settled: new Promise<void>(r => { done = r; }), startedAt: now(), endedAt };
    if (isGeneratedVoice(voiceId)) void ensureVoiceWarm(voiceId);   // reloads after an idle unload while the model thinks
    reply = j;
    taiJobs.turnBegan(j.id);   // v6.8.7.4 D4: a turn comes first, to the end of its speech: idle heavy work waits
    try { await answer(j, c, userText, turnId, origin, turnIndex, facts); } finally {
      taiJobs.turnEnded(j.id);
      // v6.8.6.3 Gate A (§3.2b/§3.5): how this reply's speech played (smoke sections A3/A4 read it from the turn).
      if (ctx === c && (j.played || j.held)) {
        const gaps = j.gaps ?? [];
        emit({ type: 'response.speech-playback', at: now(), responseId: j.id, playback: { sentences: j.played ?? 0, gapsMs: gaps, ...(gaps.length ? { maxGapMs: Math.max(...gaps) } : {}),
          ...(j.firstAudioAt != null && j.startedAt != null ? { firstAudioMs: j.firstAudioAt - j.startedAt } : {}), ...(j.held ? { held: j.held, heldSentences: j.heldSentences ?? 1 } : {}),
          engine: engineOfVoice(voiceId), selectedEngine: engineOfVoice(voiceId),
          spokenBy: spokenByOf(j), ...(j.appleHeard ? { spokenVoice: j.appleHeard } : j.qwenHeard ? { spokenVoice: j.generatedBy === 'pocket' ? `Kyutai Pocket TTS · ${String(voiceId).slice(7)}` : 'Qwen3-TTS' } : {}),
          ...(j.appleFallback ? { appleFallback: j.appleFallback } : {}), speed: loadTtsPrefs().speed } });
      }
      // v6.8.6.3 Gate S round 2 (CORR-01): a finished reply is no longer TAI's current reply, so the next turn never
      // "interrupts" it (a stale interrupt reached LocAI Voice and marked a shown text-only reply cancelled). A reply still
      // spoken natively as one utterance (the Apple non-streaming path) is released by its own ttsEnded instead.
      if (reply === j && (j.terminal || j.abort.signal.aborted)) reply = null;
      // v6.8.8.4 A3: how this reply ended for the one rule. Nothing sounded and nothing was said (a hold, an empty or cut
      // reply): his next words may still continue his turn, for LocAI Voice's late window from now. A reply shown as text
      // without sound was said: it counts as heard in full.
      { const t = finals.get(turnId);
        if (t && t.audibleAt == null && reply !== j) {
          const said = (j.texts ?? []).some(x => x.trim()) || !!j.spoken?.text.trim() || !!j.addressOnly;   // C3: an address shown counts as said
          if (said) t.audibleAt = now() - CONTINUATION_MS; else t.quietSince = now();
        } }
      // Checkpoint A (C7): how the acknowledgment plan ended, on the record of the reply that is still this turn's.
      const mine = !reply || reply === j || reply.turnId !== turnId;
      // R6: a line that was due and not said records how many of the lines were held in this voice at that moment's end.
      if (mine) noteTurnAckState(turnId, j.ack ? (j.ack.state === 'not-ready' ? `not-ready/${ALL_ACK_LINES.filter(l => ackBank.ready(l)).length}${ackBank.refusal ? ` refused ${ackBank.refusal}` : ''}` : j.ack.state) : 'said-already');
      j.ack?.cancel();
      if (mine) endTurnFloor(turnId);   // v6.8.7.4 D1.2: the reply ended; a restarted reply to the same turn keeps its own floor
      done();
    }
  }
  async function answer(j: Reply, c: TaiAdapterConnectContext, userText: string, turnId: string, origin: TaiTurnOrigin, turnIndex: number, facts: TurnFacts = {}) {
    const continues = facts.continues;
    // The route as the session's reducer merges it: a hold is `request: 'hold'` and `answeredBy: 'none'`, which the brain
    // reports in two updates (the decision's facts, then who answered).
    let routeSoFar = {} as import('./sessionProtocol').TaiTurnRoute;
    const abort = () => j.abort.abort(); c.signal.addEventListener('abort', abort, { once: true });
    beginTurnTimings(turnId);   // v6.8.7.4 D0
    // v6.8.7.4 D1.2: what the turn is doing starts unknown; the acknowledgment is planned from when Ty's turn ended.
    beginTurnFloor(turnId);
    // Checkpoint A (C7): one acknowledgment per owner turn. A reply restarted for the same turn (a revised sentence) says none.
    // The line is chosen from what the turn is doing, so the turn gets a moment (ACK_SETTLE_MS) to say so before any line.
    // v6.8.8.4 A3: no acknowledgment before the decision on a turn LocAI Voice did not settle (it may not be finished).
    if (!ackSaid.has(turnId) && facts.turnSettled !== false && !shownOnly() /* 0.2: a silent replay says no line */ && !answeredOnPhone(turnId)) j.ack = scheduleAcknowledgment({ turnId, endedAt: Math.max(j.endedAt ?? now(), now() - ACK_DEADLINE_MS + ACK_SETTLE_MS), ready: line => ackBank.ready(line), speak: choice => playAck(j, turnId, choice),
      clock: { now, set: (fn, ms) => setTimeout(fn, ms), clear: id => clearTimeout(id as ReturnType<typeof setTimeout>) } });
    j.abort.signal.addEventListener('abort', () => j.ack?.cancel(), { once: true });   // Stop, talking over, a newer turn
    emit({ type: 'response.started', at: now(), responseId: j.id, source: responder.source, model: responder.model, ...(opts.mode === 'apple-intelligence' || opts.mode === 'qwen-apple' || opts.mode === 'macgpt' ? { speechSource: 'apple-native' as const } : {}) });
    const buffer = new SpeechSegments(isGeneratedVoice(voiceId) ? 400 : 1800, { firstBreakMinChars: FIRST_BREAK_MIN_CHARS });
    j.firstCut = () => buffer.firstCut;
    let queued: Promise<void> = Promise.resolve();
    j.texts = [];
    const enqueue = (segments: string[], last = false) => {
      segments.forEach((segment, i) => {
        j.texts!.push(segment);
        if (j.sequence > 0 && j.sequence === j.texts!.length - 1) prefetchNext(j, j.sequence);   // the sentence playing now is the one before this
        queued = queued.then(() => speakSegment(j, segment, last && i === segments.length - 1)).catch(err => { j.error ??= err; j.abort.abort(); });
      });
    };
    try {
      bindSignalToTurn(j.abort.signal, turnId);   // v6.8.6.3 Stage 3 F0.2: this reply's signal belongs to this turn's origin
      const text = await responder.respond(userText, { turnIndex, origin, spokenReply: true /* Gate A (item 8): this adapter speaks every reply, typed turns too */, signal: j.abort.signal, currentTurnId: turnId, replyTurnId: replyTurnIdOf(j.id), sessionId: c.sessionId, ...(continues ? { continues } : {}), ...(facts.turnSettled !== undefined ? { turnSettled: facts.turnSettled } : {}), ...(facts.closeUnfinished ? { closeUnfinished: true } : {}), ...(facts.resumedHold ? { resumedHold: true } : {}), onDelivery: (text, delivered) => { (j.deliveries ??= []).push({ text, delivered, done: false }); }, history: turnsBefore(c.getConversation?.(), replyTurnIdOf(j.id)), behaviorText: (c.getBehavior?.() ?? c.behavior)?.text,
        ...(responder.streaming ? { onText: (delta: string) => { if (!current(j)) return; j.firstTextAt ??= now(); emit({ type: 'response.generated', at: now(), responseId: j.id, text: delta, cumulative: false }); enqueue(buffer.push(delta)); } } : {}),
        onThought: (delta: string) => { if (current(j) && delta) emit({ type: 'response.thought', at: now(), responseId: j.id, text: delta }); },   // v6.8.8.10 s1 (A3): shown, never spoken (not enqueued)
        onReceipt: receipt => { if (current(j)) emit({ type: 'response.local-receipt', at: now(), responseId: j.id, receipt }); },
        onEvidence: (receipts, recommendation) => { if (current(j)) emit({ type: 'response.evidence', at: now(), responseId: j.id, receipts, recommendation }); },
        onRoute: route => { if (current(j)) { routeSoFar = { ...routeSoFar, ...route }; noteHold(turnId, j, routeSoFar); emit({ type: 'response.route', at: now(), responseId: j.id, route }); } },
      });
      j.textDone = true; j.firstTextAt ??= now(); stamp(j, 'textWholeMs');   // s8 (0.6)
      if (!current(j)) return;
      if (!responder.streaming) {
        emit({ type: 'response.generated', at: now(), responseId: j.id, text, cumulative: true });
        emit({ type: 'response.completed', at: now(), responseId: j.id, audible: true });
        if (captureAmbient && !isGeneratedVoice(voiceId)) {
          await speakSegment(j, text, true);
          if (current(j)) {
            await command({ cmd: 'replyEnd', replyId: j.id, ambientTurnId: j.turnId });
            finishReply(j);
          }
          return;
        }
        if (isGeneratedVoice(voiceId)) {   // v6.8.6.1: generated speech is one sentence per call (≤ 400 characters)
          const parts = new SpeechSegments(400); enqueue([...parts.push(text), ...parts.finish()], true);
          await queued; if (j.error) throw j.error;
          if (current(j)) await command({ cmd: 'replyEnd', replyId: j.id, ...(captureAmbient ? { ambientTurnId: j.turnId } : {}) });
          finishReply(j);
          return;
        }
        activeUtterance = j.id;
        j.spoken = speakable(text);
        /* v6.8.8.6 session 3 (C3): a reply that is nothing but an address is shown, not spoken, and its route records why
           (only-an-address). Before, she said "The link is on screen.", a line of LocAI's that was not always true (Ty). */
        if (!j.spoken.text.trim()) {
          j.addressOnly = !!text.trim();
          if (ctx === j.context) { j.heard = text; emit({ type: 'playback.progress', at: now(), responseId: j.id, heardText: j.heard, heardMs: 0, basis: j.basis ?? 'synthesizer-reported-range' }); }
          activeUtterance = null;
          await command({ cmd: 'replyEnd', replyId: j.id }).catch(() => undefined);
          finishReply(j);
          return;
        }
        if (textOnly(j)) { activeUtterance = null; await silentSentence(j, true); finishReply(j); return; }   // 0.2; s5 0.1c
        await answerSoundDue(j); if (!current(j)) return;   // v6.8.7.4 D1.2
        markTurn(j.turnId, 'voiceRequest');
        await command({ cmd: 'speak', utteranceId: j.id, text: j.spoken.text, replyId: j.id, final: true, ...voiceFields(false) });
        return;
      }
      const tail = buffer.finish();
      enqueue(tail, true);
      emit({ type: 'response.completed', at: now(), responseId: j.id, audible: true });
      await queued;
      if (j.error) throw j.error;
      if (current(j) && (captureAmbient || !tail.length)) await command({ cmd: 'replyEnd', replyId: j.id, ...(captureAmbient && j.started ? { ambientTurnId: j.turnId } : {}) }); // after every native segment actually finished
      finishReply(j);
    } catch (err) {
      const failure = j.error ?? err;
      const cancelled = j.abort.signal.aborted && !j.error || (failure as Error)?.name === 'AbortError';
      j.abort.abort();
      if (ctx === c && !c.signal.aborted && reply === j && !j.terminal) {
        j.terminal = true;
        await command({ cmd: 'interrupt', cause: 'error' }).catch(() => undefined);
        if (!cancelled) {
          await command({ cmd: 'stop' }).catch(() => undefined);
          emit({ type: 'error', at: now(), reason: String((failure as Error)?.message ?? failure), retryable: true });
        } else emit({ type: 'response.cancelled', at: now(), responseId: j.id, remote: false });
      }
    } finally { c.signal.removeEventListener('abort', abort); }
  }

  async function interruptReply(responseId: string | null) {
    const j = reply;
    if (j && responseId && responseId !== j.id) return; // a delayed stop for an old reply must not cancel the new one
    j?.abort.abort(); if (j) j.terminal = true;
    const id = responseId ?? j?.id ?? activeUtterance;
    await command({ cmd: 'interrupt', cause: 'stop-control' }).catch(() => undefined);
    if (id) emit({ type: 'response.cancelled', at: now(), responseId: id, remote: false });
  }

  /** v6.8.5.3 Gate E reissue — LocAI Voice's `final`: `provisional` (closed on volatile words; wait for it to settle),
   *  a settling repeat (`provisional: false`, same id), or a revision of the same audio (same id, more words). */
  function onFinal(e: HelperEvent, at: number) {
    const id = String(e.turnId), provisional = e.provisional === true;
    let text = String(e.text);
    const t = e.timing && typeof e.timing === 'object' ? e.timing as Record<string, unknown> : {};
    const num = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v : undefined);
    const closedOn = t.closedOn === 'provisional' || t.closedOn === 'final' || t.closedOn === 'settled' ? t.closedOn : undefined;
    const audio = Array.isArray(e.audioMs) && e.audioMs.length === 2 && e.audioMs.every(x => typeof x === 'number') ? e.audioMs as [number, number] : undefined;
    if (!provisional) noteTurnHeard(id, clipSpanMs(audio, voiceAudioMs(e)?.ms));   // v6.8.8.9 s8 (A4): its words' least confidence; s10 (Z7): the clip from his first word's start to the turn's close, on LocAI Voice's audio clock
    const timing: TaiVoiceTiming | undefined = closedOn ? { closedOn, partialTurnDelayMs: num(t.partialTurnDelayMs), finalTurnDelayMs: num(t.finalTurnDelayMs), appliedRevision: num(t.appliedRevision), pending: t.pending === true,
      ...(typeof e.settledBy === 'string' && SETTLED_BY.has(e.settledBy) ? { settledBy: e.settledBy as TaiVoiceTiming['settledBy'] } : {}), ...(audio ? { audioMs: audio } : {}),
      ...(keptAfterHerPlayback(e.afterHerPlayback) ? { afterHerPlayback: keptAfterHerPlayback(e.afterHerPlayback)! } : {}) } : undefined;
    let turn = finals.get(id), changed = false;
    if (open?.id === id) clearOpen();   // LocAI Voice closed the turn itself
    if (t.partialTurnDelayMs != null || t.finalTurnDelayMs != null) noteTuned(t);
    // v6.8.8 close (F13): a result with no words is never a turn: dropped before it is shown, routed or answered. One that
    // revises a turn with words leaves his words as they were (its settling still counts).
    let wordless = false;
    if (!hasWords(text)) {
      if (!turn || turn.echo) { dropWordless(id, text, at, provisional, audio); return; }
      text = turn.text; wordless = true;
    }
    // v6.8.8 Gate A item 7 (A): a turn dropped as her reply heard back takes later results for the same audio silently while
    // they are still her words. Words that are not make it a turn of Ty's after all, judged afresh as a first result.
    // (Gate A2 item 6: a short echo, dropped by its sound, is absorbed while every word is still hers.)
    if (turn?.echo) {
      if (isEchoOfReply(text, turn.echo.reply) || allWordsHers(text, turn.echo.reply) || isTornEchoOfReply(text, turn.echo.reply)) return;   // F11: torn too
      finals.delete(id); turn = undefined;
    }
    // v6.8.8 Gate A2 item 6: a turn that began with her words keeps only his part in every later result for its audio.
    if (turn?.cut && !wordless) text = herLead(text, turn.cut.reply)?.kept ?? text;
    // v6.8.8.2 F2: a final shorter than its partial that dropped the partial's first words keeps them (finishRule.ts).
    /* v6.8.8.2 Gate F (F2, Ty's "Want me to search the web for? Yes, please"). Cause: the partial ran from her playback's
       tail into his answer, the final kept only his "Yes, please.", and this repair put the partial's front words back: her
       words. It ran before the echo judge, which then judged the glued text by the final's own audio range (after her
       playback) and kept it whole. Words that are her recent replies' words in her order are never put back: her lead
       is taken off the partial first (memory/echo.ts herLead), and a partial made only of her words gives nothing back. */
    { const seen = partialFacts.get(id)?.text, raw = turn?.text ?? seen ?? '';
      const before = turn ? raw : notHers(raw);
      const fixed = !wordless && before ? keepLostBeginning(before, text) : null;
      if (fixed) { text = fixed; if (timing) timing.keptBeginning = true; } }
    const answeredText = turn?.text ?? '';   // K1: what TAI was answering before this result
    const created = !turn;
    if (!turn) {
      // v6.8.8 Gate A item 7 (A): her reply heard back is dropped here: before it is shown, routed or answered, and before
      // anything else happens for it (no acknowledgment, no reply cancelled or restarted, nothing learned). Recorded as numbers.
      // Gate A2 item 6: judged by the final's audio range against her playback when both are known; her words in front of
      // his are removed here, before his part is shown, routed or answered.
      const { judged, heard: matched } = judgeHer(text, firstWordsAt.get(id) ?? at, at, audio);   // R3: every recent reply
      if (judged?.kind === 'drop') { dropEcho(id, text, at, judged, provisional ? 'provisional' : 'final', false, undefined, matched); return; }
      let cut: SpokenTurn['cut'];
      /* v6.8.8.8 s8 (Gate V6.3). Cause (Ty's first spoken run, 12-12, u12: LocAI Voice closed 70 characters, the transcript
         had 50, "Add CTA luncheon to " gone): his re-ask began with her last reply's words, and this trim took them as her
         echo though his sound began after hers had ended. A trim now needs LocAI Voice's word that the turn began in her sound. */
      if (judged?.kind === 'trim' && e.startInHerSound !== false) { cut = { reply: echoReference(matched) }; noteTrim(id, at, judged, provisional ? 'provisional' : 'final'); text = judged.kept; }
      // v6.8.7.4 D1.3: LocAI Voice's own close (Ty's delay), recorded as the rule that closed the turn.
      const closeMs = timing ? (timing.closedOn === 'final' ? timing.finalTurnDelayMs : timing.partialTurnDelayMs) : undefined;
      const seen = partialFacts.get(id);
      if (closeMs != null) noteTurnFinish(id, { rule: 'default', silenceMs: closeMs, early: { partials: seen?.partials ?? 0, held: seen?.held ?? 0, qualified: !!seen?.text && closesEarly(seen.text), finalQualified: closesEarly(text),
        sinceChangeMs: seen?.changedAt != null ? Math.max(0, at - seen.changedAt) : null, ...(captureAmbient ? { ambient: true as const } : {}) } });
      // v6.8.5.3 Gate B: the transport sets the origin — a turn heard while ambient listening was armed is ambient.
      // v6.8.8.4 B1: what the voice layer was unsure of, from its own fields: closed while the input was still voiced,
      // heard as speech over her playback, or audio that starts inside the turn before it (a re-report).
      const before = [...finals.values()].at(-1), unsure: TaiVoiceUnsure | undefined = e.closedWhileVoiced === true ? 'closed-while-voiced'
        // A5: words held over her playback are in doubt until LocAI Voice confirms them as an interruption of hers, or
        // (session 5B R3a) keeps the turn as his after her playback ended (K3's `afterHerPlayback`): then it is his and answered.
        : (partialFacts.get(id)?.voiceHeld ?? 0) > 0 && !heldConfirmed.has(id) && !keptAfterHerPlayback(e.afterHerPlayback) ? 'held-during-playback'
        // (Audio alone is not enough: continuous capture reports cumulative ranges, so a new question also starts inside.)
        : audio && before?.audioEnd != null && audio[0] < before.audioEnd - 50 && repeatsTail(before.text, text) > 0 ? 'overlapping-audio' : undefined;
      if (unsure && timing) timing.unsure = unsure;
      turn = { text, responded: false, origin: captureAmbient ? (e.engagedFollowUp === true ? 'ambient-follow-up' : 'ambient-wake') : 'active-speech', closedAt: at, cap: null, revisions: 0, ...(unsure ? { unsure } : {}), ...(audio ? { audioStart: audio[0], audioEnd: audio[1] } : {}), ...(cut ? { cut } : {}), ...(provisional ? { settle: { closes: 1, reopens: 0, lastCloseAt: at } } : {}),
        ...(typeof e.startInHerSound === 'boolean' ? { startInHerSound: e.startInHerSound } : {}) };   // V6.3
      finals.set(id, turn); if (finals.size > 200) { const first = finals.keys().next().value!; const old = finals.get(first); if (old?.cap) clearTimeout(old.cap); finals.delete(first); }
      emit({ type: 'user.final', at, turnId: id, text, source: 'apple-transcribed', origin: turn.origin, ...(captureAmbient && e.ambient === true ? { nativeAmbientAuthorized: true } : {}), ...(timing ? { voiceTiming: timing } : {}) });
    } else if (turn.early && earlyKey(text) === earlyKey(turn.text)) {
      // v6.8.7.4 D1.3: LocAI closed this turn on a complete request; LocAI Voice closing it on the same words changes nothing.
    } else if (text !== turn.text) {
      turn.text = text; turn.revisions++; changed = true;
      if (!turn.responded) emit({ type: 'user.final', at, turnId: id, text, source: 'apple-transcribed', revision: true, voiceTiming: { ...(timing ?? { closedOn: 'final' }), revisions: turn.revisions } });
    } else if (timing?.settledBy) emit({ type: 'user.final', at, turnId: id, text, source: 'apple-transcribed', revision: true, voiceTiming: { ...timing, settleWaitMs: Math.max(0, at - turn.closedAt) } });
    const t0 = turn;
    { const st = smartCloseUnfinished(e.smartTurn); if (st != null) t0.closeUnfinished = st; }   // Gate L: this close's Smart Turn verdict (the latest close wins)
    if (!t0.responded) {
      if (provisional) {
        // Closed on provisional words: the same audio may still grow. Reply once it settles, never twice. (Gate A item 7 B:
        // a further provisional close of the same turn starts the browser's bound again.)
        if (!created) { t0.settle ??= { closes: 0, reopens: 0, lastCloseAt: at }; t0.settle.closes++; t0.settle.lastCloseAt = at; }   // F10
        armHelperGuard(id, t0);
        return;
      }
      if (t0.settle) noteSettle(id, t0, timing?.settledBy ?? `closed-${timing?.closedOn ?? 'final'}`, at);   // F10: what the wait was
      // v6.8.8.4 A3: a provisional close LocAI Voice settled only because his next turn began was never a finished turn
      // (Ty's tai-mx2bqb69: that fragment got "Here's what's waiting"): no host action, no acknowledgment before the decision.
      if (timing?.settledBy === 'next-turn') t0.settledByVoice = false;
      respond(id, t0); return;
    }
    if (!changed) return;
    const j = reply && reply.turnId === id ? reply : null;
    /* v6.8.8.3 Gate 0 (G0.3): what the cut-off was, for g0-cutoffs: the echo judge's verdict on the late words against her
       recent replies, whether her playback was running, whether the reply to this turn had begun, and her reply's length
       then. Judged and recorded only; nothing here changes the turn. */
    { const late = wordsBeyond(answeredText, text) || text, judged = judgeHer(late, at, at, audio).judged;
      noteTurnCutOff(id, { echo: judged?.kind ?? 'none', playing: heardReply?.sound?.playing === true, replyStarted: !!j && !!j.started,
        replyChars: (heardReply?.saying ?? heardReply?.text ?? '').length }); }
    /* v6.8.8.4 A3 — one rule (CONTINUATION_MS; `continuesTurn`). Ty's tai-mx2bw3w7 (11-29): the rest of his sentence came
       back as a revision of the same turn and was refused the join because her first reply was a host line, not a spoken
       model reply; it became a turn of its own. Now: until her reply has been audible CONTINUATION_MS, his further words
       extend the turn whatever she was doing (her reply stops; the whole sentence is answered once). After that they are a
       turn of their own that says which turn it continues. A picture already captured for the turn is not taken again (a
       second capture would be a second grant): the words are kept on the turn and its answer stands. Words already in the
       answered turn are absorbed. */
    const lookRan = !!j && lookState().operationId !== j.lookOp;
    const captured = lookRan && !['idle', 'failed', 'refused', 'clarifying'].includes(lookState().phase);
    const sameAudio = !!audio && turn.audioEnd != null && audio[1] <= turn.audioEnd + 50;
    if (audio && !sameAudio) turn.audioEnd = Math.max(turn.audioEnd ?? 0, audio[1]);
    let extra = '', outcome: TaiVoiceTiming['lateRevision'];
    if (captured) outcome = 'kept-look-in-progress';
    else if (continuesTurn(id, turn, turn.reopenedAt ?? at)) outcome = 'joined';
    else {
      extra = sameAudio ? '' : wordsBeyond(answeredText, text);
      outcome = !extra || containedInAnswered(extra, answeredText) ? 'absorbed' : 'new-turn';
    }
    const resumedHold = outcome === 'joined' && turn.heldAt != null;
    emit({ type: 'user.final', at, turnId: id, text: outcome === 'new-turn' ? answeredText : text, source: 'apple-transcribed', revision: true, voiceTiming: { ...(timing ?? { closedOn: 'final' }), revisions: turn.revisions, lateRevision: outcome } });
    if (outcome === 'joined') {
      if (j && !j.abort.signal.aborted) { noteUnheardCause('late-revision'); void interruptReply(j.id); }
      turn.text = text; turn.audibleAt = undefined; turn.quietSince = undefined; turn.heldAt = undefined;
      restartAfterRevision(id, turn, at, resumedHold);
    } else if (outcome === 'new-turn') {
      turn.text = text;   // a further revision is measured from everything said so far
      const n = turn.splits = (turn.splits ?? 0) + 1, newId = `${id}-l${n}`;
      // B1: these words came over audio already answered (a re-report): memory does not learn from them.
      const next: SpokenTurn = { text: extra, responded: false, origin: turn.origin, closedAt: at, cap: null, revisions: 0, continues: { turnId: id, joined: text }, unsure: 'overlapping-audio' };
      finals.set(newId, next);
      lastPartialAt.set(newId, lastPartialAt.get(id) ?? at);
      emit({ type: 'user.final', at, turnId: newId, text: extra, source: 'apple-transcribed', origin: turn.origin, voiceTiming: { closedOn: 'final', unsure: 'overlapping-audio' } });
      respond(newId, next);
    } else if (outcome === 'absorbed') turn.text = answeredText;
  }
  /** v6.8.8.4 A3 — the one rule: do words of his that began at `began` extend turn `id`? Yes until her reply to it has been
   *  audible CONTINUATION_MS; while it is still being worked out and nothing of it has sounded; and, when nothing of it
   *  was heard (a hold, an empty or cut reply), within LATE_JOIN_MS of when that reply ended. Never a turn dropped as her echo. */
  function continuesTurn(id: string, turn: SpokenTurn, began: number): boolean {
    if (turn.echo || !turn.responded) return false;
    // Wake-word turns are each addressed to her on their own: ambient listening never joins one to the one before.
    if (turn.origin !== 'active-speech') return false;
    /* v6.8.8.6 session 4 (S2): a held turn now gets her short "I'm waiting" line. His next words still continue it: while
       the line plays, and within LATE_JOIN_MS of its end, as a silent hold did. */
    if (turn.heldAt != null && turn.audibleAt != null) return turn.spokenEndAt == null || began - turn.spokenEndAt <= LATE_JOIN_MS;
    if (turn.audibleAt != null) {
      // Her reply already finished (a short question of hers, "Which camera?"): his next words answer it.
      if (turn.spokenEndAt != null && began >= turn.spokenEndAt) return false;
      return began < turn.audibleAt + CONTINUATION_MS;
    }
    // Her reply to it is still being worked out or voiced, and nothing of it has sounded yet.
    const working = !!reply && reply.turnId === id && !reply.terminal && !reply.abort.signal.aborted;
    if (working) return true;
    return began - (turn.quietSince ?? turn.closedAt) <= LATE_JOIN_MS;
  }
  /** v6.8.8.4 A3: a new turn of his (`fromId`, words `more`) that the one rule says continues the turn before it: her reply
   *  to that turn stops, the words join it, the later turn is withdrawn, and the whole sentence is answered once. `how`:
   *  a new turn LocAI Voice closed, or words it heard over her reply and suppressed (B1: memory does not learn from those). */
  function joinToAnswered(fromId: string, more: string, began: number, at: number, how: 'new-turn' | 'suppressed'): boolean {
    let prev: [string, SpokenTurn] | undefined;
    for (const entry of finals) { if (entry[0] === fromId) break; prev = entry; }
    if (!prev || !hasWords(more)) return false;
    const [pid, p] = prev;
    if (!continuesTurn(pid, p, began)) return false;
    const { judged } = judgeHer(more, began, at);
    if (judged?.kind === 'drop') return false;   // her reply heard back is never his continuation
    const kept = judged?.kind === 'trim' ? judged.kept : more;
    // The words of his turn the recognizer re-reported in front of the new ones are not said twice ("Oh is Oh is…").
    const overlap = repeatsTail(p.text, kept), words = overlap ? withoutFirstWords(kept, overlap) : kept;
    const j = reply && reply.turnId === pid ? reply : null;
    finals.delete(fromId);
    if (open?.id === fromId) clearOpen();
    emit({ type: 'user.joined', at, turnId: fromId, into: pid });
    if (!hasWords(words) || containedInAnswered(words, p.text)) return true;   // nothing new: absorbed, the answer stands
    const resumedHold = p.heldAt != null, sinceAudibleMs = p.audibleAt != null ? Math.round(began - p.audibleAt) : null;
    p.text = `${p.text.trimEnd()} ${words.trim()}`; p.revisions++;
    if (how === 'suppressed') p.unsure = 'suppressed-words';
    p.audibleAt = undefined; p.quietSince = undefined; p.heldAt = undefined;
    emit({ type: 'user.final', at, turnId: pid, text: p.text, source: 'apple-transcribed', revision: true, voiceTiming: { closedOn: 'settled', revisions: p.revisions, lateRevision: 'joined', ...(p.unsure ? { unsure: p.unsure } : {}) } });
    if (j && !j.abort.signal.aborted) { noteUnheardCause('late-revision'); void interruptReply(j.id); }
    restartAfterRevision(pid, p, at, resumedHold);
    try {
      const sessionId = ctx?.sessionId;
      (opts.recordDecision ?? queueDecisionRecord)({ id: `join-${sessionId ?? 'none'}-${pid}-${fromId}`, kind: 'joined-continuation', at, ...(sessionId ? { sessionId } : {}), turnId: pid, from: fromId, how,
        ...(resumedHold ? { resumedHold: true } : {}), ...(sinceAudibleMs != null ? { sinceAudibleMs } : {}), chars: words.length, trimmed: judged?.kind === 'trim' });
    } catch { /* a record never breaks a turn */ }
    return true;
  }
  /** Checkpoint A (C2): the recogniser revised a turn TAI had begun answering and nothing of the answer was heard. The
   *  reply to the old words stops now; the reply to the new words starts once they have stopped changing (the short
   *  silence when they make a complete request, REVISION_SETTLE_MS otherwise). A further revision only moves that
   *  moment: one restart, however many revisions. */
  function restartAfterRevision(id: string, turn: SpokenTurn, at: number, resumedHold = false) {
    const j = reply;
    if (j && j.turnId === id && !j.started && !j.abort.signal.aborted) { noteUnheardCause('late-revision'); void interruptReply(j.id); }
    clearRevising();
    const startedAt = at, wait = closesEarly(turn.text) ? Math.min(COMPLETE_REQUEST_SILENCE_MS, REVISION_SETTLE_MS) : REVISION_SETTLE_MS;
    const r = revising = { id, timer: setTimeout(() => {
      if (revising !== r) return;
      revising = null;
      if (!ctx || ctx.signal.aborted) return;
      noteTurnWait(id, 'revision-settle', now() - startedAt, { beforeReply: true });
      void speakReply(turn.text, id, turn.origin, lastPartialAt.get(id) ?? startedAt, 'late-revision', { ...factsOf(turn), ...(resumedHold ? { resumedHold: true } : {}) });
    }, wait) };
  }
  /* v6.8.8 close (F10). Ty's run b (tai-mwsls4u3-syrr7i) and run c (tai-mwtcq341-9oqqji): the first spoken turn waited
     5,465 and 5,497 ms (voiceTiming closedOn "settled", settledBy "final", settleWaitMs) before it was answered. The wait
     is measured on this page from the turn's FIRST close (`closedAt`), which was a provisional close: LocAI Voice closed it
     after partialCloseMs (1,600) with no new result while the recognizer's words were still volatile (BargeIn.swift
     closeTurn), and held it until the recognizer's own final for that audio arrived (absorbLateResult → settleClosed
     "final"). This page adds nothing after that settling final: respond() runs in the same event, and its own bound
     (PROVISIONAL_SETTLE_CAP_MS, 6,000 from the latest word, reopen or close) did not fire (settledBy would read
     "browser-cap"). LocAI Voice's window is lateFinalWindowMs (4,000) from its LATEST close, so a settle by "final" at
     about 5.5 s means that window was started again: the turn was reopened (`turnReopened`) and closed on provisional
     words once more (a reopen at once after the first close, then 1,600 + 4,000 = 5,600 at most; both waits sit just
     under it). Bounded: by LocAI Voice's 4 s after its latest close, and by this page's 6 s after the latest word, reopen
     or close; each reopen needs new recognizer output for that audio. Which step held it is not in the export; this
     record names it (numbers and codes): how many closes and reopens the turn had, and the wait since the latest close
     and since its latest word. */
  function noteSettle(id: string, t: SpokenTurn, settledBy: string, at: number) {
    const s = t.settle; if (!s) return;
    t.settle = undefined;   // one record per settled turn
    const sessionId = ctx?.sessionId, word = lastPartialAt.get(id);
    try {
      (opts.recordDecision ?? queueDecisionRecord)({ id: `settle-${sessionId ?? 'none'}-${id}`, kind: 'provisional-settle', at, ...(sessionId ? { sessionId } : {}), turnId: id, settledBy: settledBy.slice(0, 24),
        settleWaitMs: Math.max(0, Math.round(at - t.closedAt)), closes: s.closes, reopens: s.reopens, sinceLastCloseMs: Math.max(0, Math.round(at - s.lastCloseAt)),
        ...(word != null ? { sinceLastWordMs: Math.max(0, Math.round(at - word)) } : {}), revisions: t.revisions });
    } catch { /* a record never breaks a turn */ }
  }
  /** v6.8.8 close (F13): a final with no words. Recorded once per turn id, by code, with numbers only (its characters, how
   *  it closed, the length of its audio range). Nothing is shown, routed, answered, cancelled or restarted for it. */
  const wordlessRecorded = new Set<string>();
  function dropWordless(id: string, text: string, at: number, provisional: boolean, audio?: readonly [number, number]) {
    if (wordlessRecorded.has(id)) return;
    wordlessRecorded.add(id); bounded(wordlessRecorded);
    wordlessFinalStats.dropped++;
    const sessionId = ctx?.sessionId;
    try {
      (opts.recordDecision ?? queueDecisionRecord)({ id: `wordless-${sessionId ?? 'none'}-${id}`, kind: 'turn-without-words', code: 'no-letters-or-digits', at, ...(sessionId ? { sessionId } : {}), turnId: id,
        chars: text.length, closedOn: provisional ? 'provisional' : 'final', ...(audio ? { audioMs: Math.max(0, Math.round(audio[1] - audio[0])) } : {}) });
    } catch { /* a record never breaks a turn */ }
  }
  /** v6.8.8.4 A2: the page's guard on a turn LocAI Voice closed on provisional words and has not settled. Restarted by
   *  every event LocAI Voice sends for the turn (its first close, a further provisional close, a reopen, a new word); it
   *  fires only after HELPER_SILENT_GUARD_MS with nothing at all from LocAI Voice, and the turn it answers is unsettled. */
  function armHelperGuard(id: string, t: SpokenTurn) {
    if (t.responded) return;
    if (t.cap) clearTimeout(t.cap);
    t.cap = setTimeout(() => {
      t.cap = null;
      if (t.responded || finals.get(id) !== t) return;
      if (t.heardSince && t.heardSince !== t.text) { t.text = t.heardSince; t.revisions++; }   // answered with what it has heard
      t.settledByVoice = false;
      // settleWaitMs: the real wait from the turn's first close (the record's `provisional-settle`), not the guard.
      emit({ type: 'user.final', at: now(), turnId: id, text: t.text, source: 'apple-transcribed', revision: true, voiceTiming: { closedOn: 'settled', settledBy: 'helper-silent', settleWaitMs: Math.max(0, now() - t.closedAt), revisions: t.revisions } });
      noteSettle(id, t, 'helper-silent', now());   // F10
      respond(id, t);
    }, HELPER_SILENT_GUARD_MS);
  }
  /** v6.8.8.2 Gate F (F2): a partial's words with any lead of her recent replies taken off (her words in her order at its
   *  front), or nothing when every word is hers. Only for putting lost words back; the echo judge still decides the turn. */
  function notHers(partial: string): string {
    let t = partial;
    for (const h of heardCandidates()) {
      const ref = echoReference(h);
      if (!ref || !t) continue;
      if (allWordsHers(t, ref)) return '';
      const lead = herLead(t, ref);
      if (lead) t = lead.kept;
    }
    return t;
  }
  /** v6.8.8 Gate A item 7 (A): drop a turn as her reply heard back. Nothing is answered, spoken, cancelled or restarted for
   *  it; the turn is kept (marked) only so later results for the same audio are absorbed. The record is numbers and codes. */
  function dropEcho(id: string, text: string, at: number, j: Extract<EchoJudgement, { kind: 'drop' }>, closedOn: 'provisional' | 'final' | 'complete-request' | 'settled', shown: boolean, turn?: SpokenTurn, matched: HeardReply | null = heardReply) {
    const echo = { reply: echoReference(matched) };
    if (turn) { if (turn.cap) { clearTimeout(turn.cap); turn.cap = null; } turn.responded = true; turn.echo = echo; }
    else {
      finals.set(id, { text, responded: true, origin: captureAmbient ? 'ambient-wake' : 'active-speech', closedAt: at, cap: null, revisions: 0, echo });
      if (finals.size > 200) { const first = finals.keys().next().value!; const old = finals.get(first); if (old?.cap) clearTimeout(old.cap); finals.delete(first); }
    }
    if (open?.id === id) clearOpen();
    shown ||= (partialFacts.get(id)?.partials ?? 0) > 0;   // Gate A2 item 6: its words were on screen as a partial
    /* v6.8.8.2 Gate F (F2, partials of her own line in Mini's bubble as Ty's words). Cause: a partial that was shown stayed
       on screen when its turn was later dropped as her echo (this only recorded `shown`); Mini's bubble and the stage read
       every user turn, partials included. The shown partial is now withdrawn. */
    if (shown) emit({ type: 'user.partial-withdrawn', at, turnId: id });
    echoDropStats.dropped++; if (shown) echoDropStats.shown++;
    const began = firstWordsAt.get(id), sessionId = ctx?.sessionId;
    try {
      (opts.recordDecision ?? queueDecisionRecord)({ id: `echo-${sessionId ?? 'none'}-${id}`, kind: 'echo-dropped', at, ...(sessionId ? { sessionId } : {}), turnId: id, ...j.d, rule: j.rule, clock: j.clock, closedOn,
        ...(began != null ? { msToClose: Math.max(0, Math.round(at - began)) } : {}), shown });
    } catch { /* a record never breaks a turn */ }
  }
  /** v6.8.8.4 A5: a turn the voice layer was unsure was his is not answered: closed for good (later results for its audio
   *  are absorbed while they are her words, as an echo's are), and recorded with numbers and its code only. */
  function withholdUnsure(id: string, turn: SpokenTurn) {
    const at = now();
    if (turn.cap) { clearTimeout(turn.cap); turn.cap = null; }
    turn.responded = true; turn.echo = { reply: echoReference(heardReply) };
    if (open?.id === id) clearOpen();
    unsureWithheldStats.withheld++;
    const sessionId = ctx?.sessionId;
    try {
      (opts.recordDecision ?? queueDecisionRecord)({ id: `unsure-${sessionId ?? 'none'}-${id}`, kind: 'unsure-not-answered', at, ...(sessionId ? { sessionId } : {}), turnId: id, unsure: turn.unsure, chars: turn.text.length });
    } catch { /* a record never breaks a turn */ }
  }
  /** v6.8.8 Gate A2 item 6: a turn that began with her reply's words keeps his part only. Recorded as numbers and codes:
   *  how many words were removed and kept (`echo-trimmed`); `shown` when her words had been on screen before the cut. */
  function noteTrim(id: string, at: number, j: Extract<EchoJudgement, { kind: 'trim' }>, closedOn: 'provisional' | 'final' | 'settled') {
    echoDropStats.trimmed++;
    const began = firstWordsAt.get(id), sessionId = ctx?.sessionId, shown = (partialFacts.get(id)?.partials ?? 0) > 0 || closedOn === 'settled';
    try {
      (opts.recordDecision ?? queueDecisionRecord)({ id: `echo-trim-${sessionId ?? 'none'}-${id}`, kind: 'echo-trimmed', at, ...(sessionId ? { sessionId } : {}), turnId: id, ...j.d, rule: j.rule, clock: j.clock, closedOn,
        ...(began != null ? { msToClose: Math.max(0, Math.round(at - began)) } : {}), shown });
    } catch { /* a record never breaks a turn */ }
  }
  function respond(id: string, turn: SpokenTurn) {
    if (turn.responded) return;
    // v6.8.8 Gate A item 7 (A): words that settled into her reply heard back (its first close did not show it) are not answered.
    // Gate A2 item 6: judged by the turn's sound when it is known; her words in front of his are removed (a turn already cut
    // was judged at its close).
    if (!turn.cut) {
      const { judged, heard: matched } = judgeHer(turn.text, firstWordsAt.get(id) ?? turn.closedAt, now(), turn.audioStart != null && turn.audioEnd != null ? [turn.audioStart, turn.audioEnd] : undefined);
      if (judged?.kind === 'drop') { dropEcho(id, turn.text, now(), judged, 'settled', true, turn, matched); return; }
      if (judged?.kind === 'trim' && turn.startInHerSound !== false) {   // V6.3: only a turn that began in her sound
        turn.cut = { reply: echoReference(matched) }; turn.text = judged.kept; turn.revisions++; noteTrim(id, now(), judged, 'settled');
        emit({ type: 'user.final', at: now(), turnId: id, text: turn.text, source: 'apple-transcribed', revision: true, voiceTiming: { closedOn: 'settled', revisions: turn.revisions } });
      }
    }
    /* v6.8.8.4 A5 (Ty's probe run, apple-u11). Cause: a one-character turn whose words LocAI Voice had held as speech over
       her playback (`unsure: "held-during-playback"`) was routed and answered; Gate B kept it out of memory, the reply path
       never read the same mark. A turn the voice layer is unsure was his (its words were held over her playback and no
       interruption was confirmed) is never answered, nor joined to the turn before. It stays on the record, with the mark. */
    if (UNSURE_NOT_ANSWERED.has(turn.unsure!)) { withholdUnsure(id, turn); return; }
    // v6.8.8.4 A3: a new turn of his while her answer to the turn before has not been audible CONTINUATION_MS (or, heard
    // not at all, within the late window) is the rest of that sentence: joined to it and answered once.
    if (!turn.early && !turn.continues && turn.origin === 'active-speech' && joinToAnswered(id, turn.text, firstWordsAt.get(id) ?? turn.closedAt, now(), 'new-turn')) { if (turn.cap) { clearTimeout(turn.cap); turn.cap = null; } return; }
    if (revising && revising.id !== id) clearRevising();   // a new turn: the old turn's pending restart is dropped
    turn.responded = true; if (turn.cap) { clearTimeout(turn.cap); turn.cap = null; }
    void speakReply(turn.text, id, turn.origin, lastPartialAt.get(id) ?? turn.closedAt, 'replaced', factsOf(turn));
  }
  /** v6.8.7.4 D1.3/D1.4: Ty's words so far, as LocAI Voice reports them. Unchanged for 300 ms: the turn's read-only work
   *  starts early (nothing is spoken or done on a partial). A complete request: LocAI closes the turn after a short
   *  silence (never longer than Ty's own delays). Anything else waits for LocAI Voice's own close, as before. */
  /** R7: what the short-silence close saw of each turn (counts and times only), for the record of a turn it did not close. */
  /* `held`: partials not shown (LocAI Voice held them over her playback, or this page held them as echo-like);
     v6.8.8.4 A5 `voiceHeld`: only those LocAI Voice held. The unsure mark reads `voiceHeld`: this page's own echo hold
     (words that so far match her reply, echoLike) also catches his genuine "Friday morning works", and is not the voice
     layer saying it was speech over her playback. */
  const partialFacts = new Map<string, { partials: number; held: number; voiceHeld: number; text: string; changedAt: number | null }>();
  function notePartialSeen(id: string, text: string | null, at: number, byVoice = false) {
    let f = partialFacts.get(id);
    if (!f) { f = { partials: 0, held: 0, voiceHeld: 0, text: '', changedAt: null }; partialFacts.set(id, f); if (partialFacts.size > 50) partialFacts.delete(partialFacts.keys().next().value!); }
    if (text == null) { f.held++; if (byVoice) f.voiceHeld++; return; }
    f.partials++; if (text !== f.text) { f.text = text; f.changedAt = at; }
  }
  /** v6.8.8 Gate A item 7 (A): inside the echo window, are this turn's words so far her reply's words in her order (the
   *  shared measure's similarity, any length)? Then they are held back: an echo is dropped at its close and must not stay
   *  on screen as a half-heard turn of Ty's. The first partial that is not ends it for the turn (shown from then on); a
   *  genuine short answer held this way is shown at its close, as every turn is. */
  function echoLike(id: string, text: string, at: number): boolean {
    if (finals.get(id)?.echo) return true;
    if (echoReleased.has(id)) return false;
    // Gate A2 item 6: partials carry no audio range; while her sound is known the final judges by it, and its text can
    // arrive after ECHO_TAIL_MS, so her words so far are held for ECHO_HOLD_MS. The first partials of an echo are a few
    // words and one misheard word is half of two ("two pumped" for her "two pump"): with the sound known, one word not hers
    // is allowed while some of hers are there (the final decides by its sound; a word of Ty's alone is never held).
    // v6.8.8.2 R3: her recent replies too, not only the one playing now (an echo of the last one can still be arriving).
    const began = firstWordsAt.get(id) ?? at;
    for (const h of heardCandidates()) {
      const ref = echoReference(h), sound = !!soundSpan(h);
      const ms = began - (h.endedAt ?? at), during = h.endedAt == null || ms < 0;
      const hold = !!ref && !(during && h.bargedIn) && ms <= (sound ? ECHO_HOLD_MS : ECHO_TAIL_MS);
      const m = hold ? echoMeasure(text, ref) : null;
      if (m && m.userWords > 0 && (m.similarity >= ECHO_SIMILARITY || (sound && m.shared > 0 && m.userWords - m.shared <= 1))) return true;
    }
    echoReleased.add(id); bounded(echoReleased);
    return false;
  }
  function onPartial(id: string, text: string, at: number) {
    notePartialSeen(id, text, at);
    lastPartialAt.set(id, at); if (lastPartialAt.size > 50) lastPartialAt.delete(lastPartialAt.keys().next().value!);
    if (finals.get(id)?.responded) { clearOpen(); return; }   // words of a turn already answered: LocAI Voice's final decides
    if (open?.id === id && open.text === text) return;        // unchanged: the timers keep running
    clearOpen();
    const o: NonNullable<typeof open> = open = { id, text, stable: null, close: null };
    o.stable = setTimeout(() => { if (open === o) { o.stable = null; beginEarly(text); } }, EARLY_START_STABLE_MS);
    const silence = captureAmbient || !earlyCloseEnabled() ? null : finishSilenceMs(text, tunedClose);   // ambient listening keeps LocAI Voice's own rules; round 3 (K1): off unless switched on
    if (silence != null) o.close = setTimeout(() => { if (open === o) { o.close = null; closeOnCompleteRequest(id, text, silence); } }, silence);
  }
  function closeOnCompleteRequest(id: string, text: string, silenceMs: number) {
    clearOpen();
    if (finals.has(id) || !ctx || ctx.signal.aborted) return;
    // v6.8.8 Gate A2 item 6: with her sound known, words of hers in front are judged on LocAI Voice's own close (its final
    // carries the audio range); this early close would answer them with her words in front.
    // v6.8.8.2 R3: and words that are all one of her recent replies' (when its sound is known) wait for that close too:
    // the audio range, not when the words arrived, says whether they are hers.
    for (const h of heardCandidates()) { const ref = echoReference(h); if (ref && soundSpan(h) && (herLead(text, ref) || (h !== heardReply && allWordsHers(text, ref)))) return; }
    const { judged, heard: matched } = judgeHer(text, firstWordsAt.get(id) ?? now(), now());   // v6.8.8 Gate A item 7 (A); no audio range here
    if (judged?.kind === 'drop') { dropEcho(id, text, now(), judged, 'complete-request', false, undefined, matched); return; }
    const turn: SpokenTurn = { text, responded: false, origin: 'active-speech', closedAt: now(), cap: null, revisions: 0, early: true };
    finals.set(id, turn); if (finals.size > 200) { const first = finals.keys().next().value!; const old = finals.get(first); if (old?.cap) clearTimeout(old.cap); finals.delete(first); }
    noteTurnFinish(id, { rule: 'complete-request', silenceMs });
    sendTurnBoundary(id, 'closed');   // K1: LocAI Voice closes it too and starts a new turn
    emit({ type: 'user.final', at: now(), turnId: id, text, source: 'apple-transcribed', origin: turn.origin });
    respond(id, turn);
  }

  function onHelper(e: HelperEvent) {
    if (ctx?.signal.aborted) return;
    // v6.8.8.1 B8: the wake test is removed; a result from a LocAI Voice built before it is dropped here, unseen.
    if (e.type === 'ambientWakeTest') return;
    tapSpeechEvent(e);   // v6.8.7.3 D4: a spoken automation follows its own sentence on this conversation's stream
    noteTurnNumber((e as { turnId?: unknown }).turnId);   // s7 (V3)
    for (const w of waiters.get(e.type) ?? []) w(e);
    waiters.delete(e.type);
    const at = now();
    if (e.type === 'micStarted' || e.type === 'micStreaming') liveCapturing = !scribeCapture;
    if (e.type === 'micStopped') liveCapturing = false;
    // v6.8.6.1: scribe events, and capture events while the microphone is lent to scribe mode, go to the scribe session.
    if (String(e.type).startsWith('scribe')) { noteScribeEvent(e); return; }
    if (scribeCapture && (e.type === 'micStarted' || e.type === 'micStopped' || e.type === 'micStreaming' || e.type === 'error' || e.type === 'inputFallback' || e.type === 'permission')) {
      if (e.type === 'micStarted' || e.type === 'error') noteScribeEvent(e);
      if (e.type === 'micStarted' && e.input && typeof e.input === 'object') { const i = e.input as Record<string, unknown>; noteMicCapture({ at, requested: typeof i.requested === 'string' ? i.requested : null, uid: typeof i.uid === 'string' ? i.uid : null, name: typeof i.name === 'string' ? i.name : null, reason: String(i.reason ?? ''), ...(typeof i.route === 'string' ? { route: i.route } : {}), streaming: false, voiceProcessing: { requested: false, enabled: false } }); }
      if (e.type === 'inputFallback' && typeof e.requested === 'string' && e.requested) noteMicFallback(e.requested, String(e.reason ?? 'not-available'));
      if (e.type === 'micStreaming') noteMicStreaming();
      return;
    }
    switch (e.type) {
      case 'ready': runtime = e.fixture ? 'fixture' : 'apple-speech'; transcriberReady = e.transcriberAvailable === true; turnBoundaries = e.turnBoundary === 1; if (e.tuning && typeof e.tuning === 'object') noteTuned(e.tuning as Record<string, unknown>); break;   // v6.9 s6 (B1): his delays, from the first moment
      case 'permission': emit({ type: 'permission.result', at, microphone: e.microphone === 'granted' ? 'granted' : e.microphone === 'requested' ? 'requested' : 'denied' }); break;
      case 'micStarted':
        // v6.8.6 Gate E: what LocAI Voice actually captured from (and whether echo cancellation could be combined with it).
        if (e.input && typeof e.input === 'object') { const i = e.input as Record<string, unknown>, v = (e.voiceProcessing ?? {}) as MicCapture['voiceProcessing'];
          noteMicCapture({ at, requested: typeof i.requested === 'string' ? i.requested : null, uid: typeof i.uid === 'string' ? i.uid : null, name: typeof i.name === 'string' ? i.name : null, reason: String(i.reason ?? ''), ...(typeof i.route === 'string' ? { route: i.route } : {}), streaming: false, voiceProcessing: { requested: v.requested === true, enabled: v.enabled === true, ...(typeof v.notEnabledReason === 'string' ? { notEnabledReason: v.notEnabledReason.slice(0, 80) } : {}) /* Gate A2 (A2-5): why echo cancellation was asked for and is not on, as LocAI Voice's code */, ...(v.error ? { error: String(v.error) } : {}) } }); }
        micClockChanged(typeof e.at === 'number' && Number.isFinite(e.at) && e.replayed !== true ? e.at : null);   // Gate A2 item 6: the audio clock's 0
        awaitingSettle = e.settles === true;   // C6: a LocAI Voice that says when capture is settled; "listening" waits for it
        if (!awaitingSettle) emit({ type: 'mic.started', at });
        break;
      case 'captureSettled': if (awaitingSettle) { awaitingSettle = false; emit({ type: 'mic.started', at }); } break;   // C6
      // v6.8.6 Gate E: the owner's chosen microphone was not there at start, or went away mid-session: TAI falls back to the
      // system default once, records it, and keeps listening (never a silent substitution).
      case 'inputFallback': if (typeof e.requested === 'string' && e.requested) noteMicFallback(e.requested, String(e.reason ?? 'not-available')); break;
      case 'inputLost': if (typeof e.uid === 'string') lostInput = e.uid; break;
      case 'micStreaming': noteMicStreaming(); break;   // v6.8.6 round 5: audio really reached the recognizer
      case 'inputRecovered': micClockChanged(null); break;   // Gate A2 item 6: the audio clock paused while the input reopened
      case 'micStopped':
        micClockChanged(null); awaitingSettle = false;
        noteAmbientEngagement(false);
        if (e.reason === 'device-lost' && lostInput && ctx && !ctx.signal.aborted) {
          const from = lostInput; lostInput = null; noteMicFallback(from, 'disconnected');
          emit({ type: 'mic.stopped', at, reason: 'switch' });
          void adapter.startCapture().catch(err => emit({ type: 'error', at: now(), reason: `Microphone fallback: ${String((err as Error)?.message ?? err)}`, retryable: true }));
          break;
        }
        // v6.8.8.6 session 5B R1: LocAI Voice ended listening after the quiet stretch (no words from him, no reply from her).
        // She says so in a few words first; the session controller then ends the conversation (and keeps its record whole).
        if (e.reason === 'idle' && ctx && !ctx.signal.aborted) {
          const c = ctx, idleSec = typeof e.idleSec === 'number' && Number.isFinite(e.idleSec) ? e.idleSec : idleInUse;
          void sayHostLine(c, quietEndLine(idleSec)).catch(() => undefined).then(() => emit({ type: 'mic.stopped', at: now(), reason: 'idle', idleSec }));
          break;
        }
        emit({ type: 'mic.stopped', at, reason: e.reason === 'device-lost' ? 'device-lost' : e.reason === 'timeout' ? 'timeout' : e.reason === 'error' ? 'error' : e.reason === 'idle' ? 'idle' : 'stop' }); break;
      // Provisional recognition is not confirmed barge-in. Partial events still
      // present the transcript; only the helper's energy/echo-qualified signal cancels.
      /* v6.8.8.6 session 3 (C2): Ty speaking again before her reply made any sound: its acknowledgment is not said (it
         would sound during his words; the C2 map's path 8: `acksOnReopenedTurns`). The reply itself is left to the one rule
         (a join, or a new turn), which decides once his words close. */
      case 'speechStarted': noteOwnerActivity(); quietAck('speech'); void responder.prewarm?.().catch(() => undefined); break;   // v6.8.6.6 Gate 1e: background work yields while Ty speaks // v6.8.5: warm Apple's model while the owner is still speaking
      case 'bargeIn':
        // A5: LocAI Voice confirmed speech over her as Ty interrupting: the words it was holding are his.
        for (const held of heldText.keys()) if (!finals.has(held)) { heldConfirmed.add(held); if (heldConfirmed.size > 50) heldConfirmed.delete(heldConfirmed.values().next().value!); }
        if (!reply || !current(reply) || reply.terminal || (typeof e.replyId === 'string' && e.replyId && e.replyId !== reply.id)) break;
        if (e.cause === 'yield-expired') markReply('hard-stop', { cause: 'yield-expired' });
        if (heardReply?.responseId === reply.id) heardReply.bargedIn = true;   // Gate A item 7 (A): speech over her is Ty's
        emit({ type: 'user.speech-started', at }); break; // the controller decides interruption
      // v6.8.5.2 Gate D: LocAI Voice yielded to speech it could not attribute (conversational policy). Receipts only;
      // nothing here stops, resumes or sends: LocAI Voice holds and resumes the sentence itself.
      case 'interruptionCandidate': if (!e.replyId || e.replyId === reply?.id) markReply('candidate'); break;
      case 'yield': if (!e.replyId || e.replyId === reply?.id) markReply('soft-pause'); break;
      case 'interruptionDecision': if (e.replyId === reply?.id) markReply('decision', { cause: String(e.decision ?? 'unknown').slice(0, 60), ...(typeof e.energyAgeMs === 'number' && e.energyAgeMs >= 0 ? { ms: e.energyAgeMs } : {}) }); break;
      case 'yieldEnded': {
        if (e.replyId && e.replyId !== reply?.id) break;
        const outcome = String(e.outcome ?? ''), ms = Number(e.heldMs);
        const kind = outcome === 'resumed' ? 'resumed' : outcome === 'barge-in' ? 'new-turn' : outcome === 'reply-ended' ? 'reply-ended' : outcome === 'stopped' ? 'stopped' : null;   // expired: the hard-stop mark comes with its bargeIn
        if (kind) markReply(kind, Number.isFinite(ms) ? { ms } : {});
        break;
      }
      // v6.8.5 voice closure: words heard while TAI talks that are not (yet) an authorized interruption are `held` by
      // LocAI Voice. They are not shown as something the owner said; if the interruption is confirmed, LocAI Voice sends
      // them again unheld, and if it never is, the turn is dropped there and nothing of it reached the conversation.
      case 'partial': {
        const id = String(e.turnId), text = String(e.text);
        if (!hasWords(text)) break;   // v6.8.8 close (F13): no words: nothing to show, hold or start on
        if (!firstWordsAt.has(id)) { firstWordsAt.set(id, at); bounded(firstWordsAt); }   // Gate A item 7 (A): when the turn began
        const pending = finals.get(id);
        if (pending?.cap && !pending.responded && e.held !== true) { pending.heardSince = pending.cut ? herLead(text, pending.cut.reply)?.kept ?? text : text; armHelperGuard(id, pending); }   // still hearing it (A2-6: his part only)
        // v6.8.8.4 A6: `from` = LocAI Voice holds it as her audio (fromHer): not speech over her, never his continuation.
        if (e.held === true && e.from) { notePartialSeen(id, null, at, false); break; }
        if (e.held === true) { notePartialSeen(id, null, at, true); heldText.set(id, text); if (heldText.size > 50) heldText.delete(heldText.keys().next().value!); break; }
        noteOwnerActivity();
        // Gate A item 7 (A): words that so far are her reply heard back are not shown (or started on early) until they stop being.
        if (echoLike(id, text, at)) { notePartialSeen(id, null, at); lastPartialAt.set(id, at); bounded(lastPartialAt); break; }
        emit({ type: 'user.partial', at, turnId: id, text, source: 'apple-transcribed', cumulative: true }); onPartial(id, text, at); break;
      }
      // Gate A item 7 (B): LocAI Voice reopened a turn it had closed on provisional words (the recognizer re-reported its
      // audio with more words); it settles it again itself, so the browser's bound starts again.
      case 'turnReopened': { const id = String(e.turnId), t = finals.get(id); if (t) t.reopenedAt = at; if (reply?.turnId === id) quietAck('reopened'); if (t?.cap && !t.responded) { if (t.settle) t.settle.reopens++; armHelperGuard(id, t); } break; }   // F10: counted; A3: when his continuation began
      // v6.8.7.4 D1.4: LocAI Voice dropped a turn heard over TAI that was never an interruption: nothing begun on it is kept.
      // v6.8.8.4 A6: LocAI Voice judged the turn's audio hers (fromHer): nothing of it was shown or begun as his.
      case 'echoSuppressed': if (e.reason === 'her-sound' || e.reason === 'her-words' || e.reason === 'her-audio-again') {
        if (open?.id === e.turnId) clearOpen(); discardEarly(); heldText.delete(String(e.turnId));
      } else if (e.reason === 'playback-turn-without-confirmed-interruption') {
        if (open?.id === e.turnId) clearOpen(); discardEarly();
        // v6.8.8.4 A3: words of his LocAI Voice heard over her reply and dropped may be the rest of his sentence: the one
        // rule decides (by when they began against when her reply became audible), and the echo judge keeps hers out.
        const id = String(e.turnId), words = heldText.get(id); heldText.delete(id);
        if (words) joinToAnswered(id, words, firstWordsAt.get(id) ?? at, at, 'suppressed');
      } break;
      // Checkpoint A (C6): the launcher's own numbers for a generated sentence (how long it queued for the voice worker, how
      // long until the audio was ready, whether Qwen was still writing). Kept for the reply's first sentence only.
      case 'ttsTiming': {
        const segment = speech.get(String(e.utteranceId));
        if (segment && segment.reply.firstAudioAt == null) { stamp(segment.reply, 'audioReceivedMs');   // s8 (0.6): the launcher's word that the first audio is ready
          const n = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) && v >= 0 ? v : undefined);
          noteVoiceStart(segment.reply.turnId, { queueWaitMs: n(e.queueWaitMs), synthFirstAudioMs: n(e.audioReadyMs), ...(typeof e.qwenWriting === 'boolean' ? { qwenWritingAtSynth: e.qwenWriting } : {}), ...(e.prefetched === true ? { prefetched: true } : {}) }); }
        break;
      }
      case 'wordsConfidence': if (typeof e.confidence === 'number') noteWordsConfidence(e.confidence); break;   // v6.8.8.9 s8 (A4)
      case 'ackReady': if (typeof e.text === 'string') ackBank.markReady(typeof e.voiceId === 'string' ? e.voiceId : null, e.text); break;   // v6.8.7.4 D1.2
      case 'tuningApplied': if (e.values && typeof e.values === 'object') noteTuned(e.values as Record<string, unknown>); break;   // v6.8.7.4 D1.3: Ty's delays
      case 'final': onFinal(e, at); break;
      case 'ttsStarted': {
        const ack = acks.get(String(e.utteranceId));
        if (ack) {   // v6.8.7.4 D1.2: the acknowledgment's first sound, never the answer's
          if (!ack.started) { ack.started = true; markTurn(ack.turnId, 'ackOut'); noteTurnAck(ack.turnId, { doing: ack.choice.doing, line: ack.choice.line, heard: true }); noteAckSpoken(ack.choice.text); }
          break;
        }
        if(typeof e.voiceId==='string')emit({type:'voice.resolved',at,requestedId:voiceId,resolvedId:e.voiceId||null,label:typeof e.voiceLabel==='string'?e.voiceLabel:null});
        const segment = speech.get(String(e.utteranceId));
        // G3 (a): a reply spoken as one utterance has no segment; its first sound still marks when it became audible.
        if (!segment && reply && current(reply) && !reply.terminal) { reply.audibleAt ??= now(); const ft = reply.turnId ? finals.get(reply.turnId) : undefined; if (ft) ft.audibleAt ??= reply.audibleAt; }
        if (segment) {   // v6.8.6.3: first audio and the silence since the previous sentence ended
          const r = segment.reply, t = now();
          r.audibleAt ??= t;
          { const ft = r.turnId ? finals.get(r.turnId) : undefined; if (ft && current(r)) ft.audibleAt ??= r.audibleAt; }   // A3: the one rule's clock
          if (r.firstAudioAt == null && r.voiceAskedAt != null) noteVoiceStart(r.turnId, { requestToSoundMs: t - r.voiceAskedAt });   // Checkpoint A (C6)
          if (r.firstAudioAt == null) stamp(r, 'playbackStartedMs', t);   // s8 (0.6)
          if (typeof e.playbackRoute === 'string') noteVoiceRoute(r.turnId, e.playbackRoute, typeof e.routeRefused === 'string' ? e.routeRefused : null);   // v6.8.8.2 R3
          r.firstAudioAt ??= t;
          if (e.generated === true) { r.qwenHeard = true; r.generatedBy = e.voiceId === 'pocket-tts' ? 'pocket' : 'qwen'; }   // checkpoint V: LocAI Voice reports generated audio itself (v6.8.6.4: and which engine made it)
          else if (typeof e.voiceId === 'string' && e.voiceId && e.voiceId !== 'qwen3-tts') r.appleHeard ??= (typeof e.voiceLabel === 'string' && e.voiceLabel ? e.voiceLabel : e.voiceId).slice(0, 60);
          if (r.lastEndAt != null) (r.gaps ??= []).push(Math.max(0, t - r.lastEndAt));
          if (r.warming) { r.warming = false; emit({ type: 'voice.warming', at, warming: false }); }
        }
        if (segment && current(segment.reply) && !segment.reply.started) { segment.reply.started = true; if (segment.reply.turnId) sendTurnBoundary(segment.reply.turnId, 'answered'); emit({ type: 'playback.started', at, responseId: segment.reply.id }); }
        else if (!segment && reply && reply.id === e.utteranceId && current(reply)) { reply.started = true; if (reply.turnId) sendTurnBoundary(reply.turnId, 'answered'); emit({ type: 'playback.started', at, responseId: String(e.utteranceId) }); }
        noteSound(segment ? segment.reply.id : reply && reply.id === e.utteranceId ? reply.id : null, e, 'start');   // Gate A2 item 6
        break;
      }
      case 'ttsProgress': {
        if (acks.has(String(e.utteranceId))) break;   // the acknowledgment is not part of what TAI answered
        const segment = speech.get(String(e.utteranceId));
        if (segment && ctx === segment.reply.context) emit({ type: 'playback.progress', at, responseId: segment.reply.id, heardText: segment.reply.heard + heardAsWritten(segment.spoken, String(e.heardText ?? '')), heardMs: segment.reply.heardMs + Number(e.heardMs ?? 0), basis: playbackBasis(e) });
        else if (!segment && reply && reply.id === e.utteranceId) emit({ type: 'playback.progress', at, responseId: String(e.utteranceId), heardText: reply.spoken ? heardAsWritten(reply.spoken, String(e.heardText ?? '')) : String(e.heardText ?? ''), heardMs: Number(e.heardMs ?? 0), basis: playbackBasis(e) });
        break;
      }
      case 'ttsEnded': {
        const ack = acks.get(String(e.utteranceId));
        if (ack) { ack.finish(); break; }   // v6.8.7.4 D1.2: the answer, queued behind the line, may speak now
        if (activeUtterance === e.utteranceId) activeUtterance = null;
        const segment = speech.get(String(e.utteranceId));
        noteSound(segment ? segment.reply.id : reply && reply.id === e.utteranceId ? reply.id : null, e, 'end');   // Gate A2 item 6
        if (segment) segment.finish(e);
        else if (reply && reply.id === e.utteranceId) { reply.heard = reply.spoken ? heardAsWritten(reply.spoken, String(e.heardText ?? '')) : String(e.heardText ?? ''); if (e.completed === true) reportDelivery(reply, 'spoken'); emit({ type: 'playback.ended', at, responseId: String(e.utteranceId), heardText: reply.heard, heardMs: Number(e.heardMs ?? 0), completed: e.completed === true, basis: playbackBasis(e), ...(typeof e.stopLatencyMs === 'number' ? { stopLatencyMs: e.stopLatencyMs } : {}) }); }
        if (!segment && reply && reply.id === e.utteranceId) reply = null;
        break;
      }
      case 'deviceChanged': break; // followed by micStopped(device-lost)
      // v6.8.6.3 Gate A (§3.2b): the reply's first sentence waits for TAI's chosen voice to finish loading ("TAI's voice is
      // warming up"); then it either speaks in that voice or the reply stays silent with its text shown (held).
      case 'ttsWarming': {
        const segment = speech.get(String(e.utteranceId));
        if (segment) segment.reply.warming = true;
        noteVoiceDiagnostic({ at, kind: 'warming', voiceId, ...(segment ? { responseId: segment.reply.id } : {}), ...(typeof e.waitMs === 'number' ? { ms: e.waitMs } : {}) });
        emit({ type: 'voice.warming', at, warming: true });
        break;
      }
      case 'ttsHeld': {
        if (acks.has(String(e.utteranceId))) break;
        const segment = speech.get(String(e.utteranceId));
        const why = String(e.reason ?? 'not-ready');
        if (segment) { segment.reply.held ??= why; segment.reply.heldSentences = (segment.reply.heldSentences ?? 0) + 1; segment.reply.warming = false; }
        if (why !== 'reply-silent') noteVoiceDiagnostic({ at, kind: why === 'failed-mid-sentence' || /fail|error/.test(why) ? 'synthesis-failed' : 'held', voiceId, ...(segment ? { responseId: segment.reply.id } : {}), reason: why, ...(typeof e.detail === 'string' ? { detail: e.detail } : {}) });
        if (why !== 'reply-silent') emit({ type: 'voice.warming', at, warming: false, held: why });   // later sentences of a held reply add nothing
        break;
      }
      // v6.8.6.1 Gate F: a Qwen3-TTS sentence was spoken by the fallback Apple voice (or stopped mid-sentence), with why.
      case 'ttsFallback': {
        if (acks.has(String(e.utteranceId))) break;
        const segment = speech.get(String(e.utteranceId));
        // v6.8.6.6 final corrective: a fallback belongs to THIS session's reply only when it names an utterance this reply spoke, its reply id
        // (when it has one) matches, and it is not a buffered event replayed when the helper stream connected. Anything else is history: recorded
        // as such, never attributed to the current reply and never changing which voice the app shows as active.
        const mine = !!segment && fallbackIsCurrent(e, segment.reply.id);
        if (mine && !segment.reply.appleFallback) segment.reply.appleFallback = { reason: String(e.reason ?? 'unknown').slice(0, 60), atMs: typeof e.atMs === 'number' ? Math.round(e.atMs) : null };
        noteVoiceDiagnostic({ at, kind: 'fallback', voiceId, ...(mine ? { responseId: segment.reply.id } : { historical: true }), reason: String(e.reason ?? 'unknown'), ...(typeof e.atMs === 'number' ? { ms: Math.round(e.atMs) } : {}), ...(typeof e.detail === 'string' ? { detail: e.detail } : {}) });
        noteTtsFallback({ at, utteranceId: String(e.utteranceId ?? ''), voiceId: String(e.voiceId ?? ''), reason: String(e.reason ?? 'unknown'), fallbackVoiceId: typeof e.fallbackVoiceId === 'string' ? e.fallbackVoiceId : null, ...(typeof e.replyId === 'string' && e.replyId ? { replyId: e.replyId.slice(0, 80) } : {}), ...(mine ? {} : { historical: true }), ...(e.partial === true ? { partial: true } : {}) });
        if (mine) emit({ type: 'voice.resolved', at, requestedId: voiceId, resolvedId: typeof e.fallbackVoiceId === 'string' ? e.fallbackVoiceId : null, label: `Apple (fallback: ${String(e.reason ?? 'unknown')})` });
        break;
      }
      case 'error': reply?.abort.abort(); emit({ type: 'error', at, reason: `Speech helper: ${String(e.message ?? e.code)}`, retryable: e.code !== 'transcriber-unavailable' && e.code !== 'locale-not-installed' }); break;
      /* v6.8.8.9 s6 (0.7): an exit LocAI asked for (it stopped the helper) is not a lost voice. */
      case 'helperSilence': { const x = voiceSilenceOf(e.silence); if (x) emit({ type: 'voice.silence', at: now(), silence: x }); break; }   // s7 (V2)
      case 'helperExited': { const x = voiceExitOf(e.exit); if (x?.cause !== 'locai') void onVoiceLost(x); break; }   // v6.8.8.9 s5 (0.1, 0.1c)
      case 'ambientEngagement':
        if (ctx && captureAmbient) {
          noteAmbientEngagement(e.engaged === true);
          if (e.engaged === true && e.reason === 'wake' && typeof e.epoch === 'number' && Number.isInteger(e.epoch) && e.epoch > 0 && (acknowledgedEpoch === null || e.epoch > acknowledgedEpoch) && ambientCapture()) {
            acknowledgedEpoch = e.epoch;
            const pending = acknowledgeWake(ctx);
            wakeAcknowledgment = pending;
            void pending.finally(() => { if (wakeAcknowledgment === pending) wakeAcknowledgment = null; });
          }
        }
        break;
      case 'ambientEndRequested': if (e.stopCapture === true) void disarmAmbient('owner'); break;
      case 'ambientDisarmed': noteAmbientEnded(e.reason === 'end-of-day' ? 'end-of-day' : e.reason === 'timeout' ? 'timeout' : e.reason === 'launcher-closed' ? 'launcher-closed' : 'disarmed'); break;
      default: break; // echoSuppressed, interruptAck, voices, ambientWake, ambientArmed: informational
    }
  }

  /** v6.8.8.9 s5 (0.1, 0.1c): LocAI Voice ended. Before the start was over it is the start's failure, said why; after it the
   *  conversation stays open: the reply in flight ends as text, typing works, and the helper is started again once. */
  async function onVoiceLost(exit: ReturnType<typeof voiceExitOf>) {
    const c = ctx;
    if (!c || c.signal.aborted || helperSkipped) return;
    const line = voiceExitLine(exit);
    if (!connectedNow) { reply?.abort.abort(); emit({ type: 'error', at: now(), reason: line, retryable: true, hint: 'Typing to her still works.', code: 'VOICE_EXITED', ...(exit ? { exit } : {}) }); return; }
    voiceDown = true;
    const whole = !!reply && activeUtterance === reply.id;   // a reply spoken as one utterance (see below)
    stream?.abort(); stream = null; activeUtterance = null; liveCapturing = false;
    for (const pending of [...speech.values()]) pending.drop?.();
    /* A reply spoken as one utterance (a responder that does not stream) has no sentence in `speech` to drop: it ends here,
       as text, whole (its ttsEnded will not come). */
    { const j = reply; if (whole && j && current(j) && !j.terminal) { j.held ??= VOICE_LOST; if (j.started) j.voiceLost = true; finishReply(j); if (reply === j) reply = null; } }
    for (const cancel of [...cancelledWaiters]) cancel();
    /* v6.8.8.9 s6 (0.4). Cause (tai-mxt56ag4-re0ofa: LocAI Voice ended 3.5 s after he began to speak, and his sentence then
       hung for 80 s): the turn he was speaking stayed open, waiting for a close from a helper that was gone. It is closed at
       once: words shown but never closed leave the screen, and a turn closed on provisional words waiting to settle is not
       answered on half a sentence. When her voice is back she says one line, so he knows to say it again. */
    const lostTurn = closeOpenTurns();
    if (voiceRestarted) { emit({ type: 'voice.lost', at: now(), line: `${line}. Typing to her still works.`, exit, restart: 'failed' }); return; }
    voiceRestarted = true;
    emit({ type: 'voice.lost', at: now(), line: `${line}. Starting it again.`, exit, restart: 'starting' });
    try {
      await ensureHelper();
      if (ctx !== c || c.signal.aborted) return;
      voiceDown = false;
      emit({ type: 'voice.lost', at: now(), line: `${line}. It was started again.`, exit, restart: 'ready' });
      if (lostTurn) await sayHostLine(c, VOICE_LOST_TURN_LINE).catch(() => undefined);   // 0.4: before the microphone opens again
      if (captureWanted) await adapter.startCapture();
    } catch {
      if (ctx === c && !c.signal.aborted) emit({ type: 'voice.lost', at: now(), line: `${line}, and did not start again. Typing to her still works.`, exit, restart: 'failed' });
    }
  }

  /** 0.4: close every turn of his that LocAI Voice had not closed when it ended. True when there was one. */
  function closeOpenTurns(): boolean {
    let closed = false;
    const o = open; clearOpen();
    for (const [id, t] of finals) if (!t.responded) { if (t.cap) { clearTimeout(t.cap); t.cap = null; } t.responded = true; closed = true; emit({ type: 'user.partial-withdrawn', at: now(), turnId: id }); }
    for (const id of new Set([...firstWordsAt.keys(), ...(o ? [o.id] : [])])) if (!finals.has(id)) { finals.set(id, { text: '', responded: true, origin: 'active-speech', closedAt: now(), cap: null, revisions: 0 }); closed = true; emit({ type: 'user.partial-withdrawn', at: now(), turnId: id }); }
    return closed;
  }
  async function ensureHelper(requireTranscriber = true): Promise<{ ms: number; tries: 1 | 2 } | null> {
    if (stream) { if (requireTranscriber && !transcriberReady) throw new Error('SpeechTranscriber is not available on this Mac'); return null; }
    let launched = await bridge.post('/tai/speech/launch');
    /* First run after install or a source change: the launcher builds and caches the helper once (~1 min). */
    for (let waited = 0; launched.ok && launched.body.building === true; waited += 1500) {
      if (ctx?.signal.aborted) throw new DOMException('Speech setup cancelled', 'AbortError');
      if (waited > BUILD_TIMEOUT_MS) throw new Error('Building the speech helper took longer than 4 minutes.');
      await new Promise((r) => setTimeout(r, buildPollMs));
      const st = await bridge.get('/tai/speech/status');
      if (st.body.building) continue;
      if (!st.body.built) throw new Error(`${String(st.body.lastError ?? 'Speech helper build failed')}${Array.isArray(st.body.buildLog) && st.body.buildLog.length ? ` — ${String(st.body.buildLog.slice(-3).join(' | '))}` : ''}`);
      launched = await bridge.post('/tai/speech/launch');
    }
    if (!launched.ok) throw new Error(String(launched.body.error ?? `Speech helper could not start (HTTP ${launched.status})`));
    stream = new AbortController();
    const s = stream;
    void bridge.events(e => { if (stream === s && !s.signal.aborted) onHelper(e); }, s.signal).catch((err) => { if (!s.signal.aborted) emit({ type: 'error', at: now(), reason: `Speech events lost: ${String(err?.message ?? err)}`, retryable: true, code: SPEECH_EVENTS_LOST }); });
    /* v6.8.8.9 s4 (0.2). Cause (Ty's replay of 12-14: "Speech helper did not answer (ready) within 8 s" on its second
       conversation; under memory pressure one start took 15.3 s, others 2.3 to 3.2 s): a start that misses "ready" is asked
       once more (hello again, the same bound) before it fails, and the failure says her voice was slow to start. */
    const t0 = Date.now();
    let r: HelperEvent, tries: 1 | 2 = 1;
    try { [r] = await Promise.all([waitFor('ready', READY_TIMEOUT_MS), command({ cmd: 'hello' })]); }
    catch (e) {
      if (!(e instanceof Error) || (e as Error).name === 'AbortError' || !/did not answer \(ready\)/.test(e.message)) throw e;
      tries = 2;
      try { [r] = await Promise.all([waitFor('ready', READY_TIMEOUT_MS), command({ cmd: 'hello' })]); }
      catch (e2) {
        if (e2 instanceof Error && e2.name !== 'AbortError' && /did not answer \(ready\)/.test(e2.message)) throw Object.assign(new Error(VOICE_SLOW_START_LINE), { code: 'VOICE_SLOW_START' });
        throw e2;
      }
    }
    if (requireTranscriber && r.transcriberAvailable !== true) throw new Error('SpeechTranscriber is not available on this Mac');
    return { ms: Date.now() - t0, tries };
  }

  const adapter: TaiVoiceAdapter & { readonly helperRuntime: string | null; setInterruptionPolicy(): Promise<void> } = {
    mode: opts.mode ?? 'apple-local',
    label: responder.source === 'qwen-local' ? 'Local Qwen intelligence + Apple voice' : responder.source === 'apple-intelligence' ? "Apple Intelligence · Apple's on-device model + Apple voice" : responder.source === 'qwen-apple' ? 'Qwen + Apple Intelligence + Apple voice' : responder.source === 'macgpt' ? 'MacGPT (ChatGPT via Apple Intelligence) + Apple voice' : 'Local Apple voice (fixture responder)',
    capabilities: { capture: true, playback: true, responder: responder.source, remoteCancel: false, serverTruncate: 'unsupported', voiceSelection: true, onDevice: true, bargeIn: 'natural' },
    disclosure: {
      egress: 'none',
      // v6.8.6: audio never leaves the Mac in any local mode; a turn's TEXT may (MacGPT always; Apple Cloud when it escalates).
      billing: opts.mode === 'macgpt' ? 'No paid provider. $0 to LocAI · daily limit applies.' : opts.mode && opts.mode !== 'apple-local' ? 'No paid provider request. $0 (Apple Cloud: $0 to LocAI · daily limit applies).' : 'No provider request. $0.',
      privacy: `macOS recognizes and speaks on this Mac; audio never leaves it and is not stored.${opts.mode === 'macgpt' ? ' Each turn’s text goes to OpenAI via Apple’s ChatGPT integration (memory and what TIA has seen only if you allow it).' : opts.mode && opts.mode !== 'apple-local' ? ' A deep question, or one you ask TIA to think harder about, may go as text to Apple Private Cloud Compute when Apple Cloud is on.' : ''} Headphones make talking over TIA reliable; without them TIA rejects obvious echo and Stop always works.`,
      ratePerMinuteUsd: null, rateSource: null, rateAsOf: null,
    },
    get helperRuntime() { return runtime; },
    async availability() {
      if (responder.availability) { const local = await responder.availability(); if (!local.available) return local; }
      /* v6.8.3.1 A-03 — readiness from the real launcher + helper; a network failure is never "unsupported". */
      const r = await bridge.get('/tai/speech/status').catch(() => null);
      if (!r || r.status === 502 || r.status === 503 || r.status === 504 || r.status === 0)
        return { available: false, state: 'launcher-offline' as const, reason: 'The LocAI launcher is not reachable. Restart LocAI (npm run dev); nothing else was changed.' };
      if (!r.ok) return { available: false, state: 'unavailable' as const, reason: String(r.body.error ?? `Speech status HTTP ${r.status}`) };
      const b = r.body;
      if (b.state === 'running' || b.built) return responder.availability ? responder.availability() : { available: true, state: 'ready' as const };
      if (b.building) return { available: true, state: 'building' as const, reason: 'Building the speech helper once (about a minute).' };
      if (String(b.buildHint ?? '').includes('only on macOS')) return { available: false, state: 'unavailable' as const, reason: String(b.buildHint) };
      if (b.freshness === 'missing' || b.freshness === 'stale' || b.freshness === 'unstamped') return { available: true, state: 'build-required' as const, reason: String(b.buildHint ?? 'Starting builds the helper once.') };
      return { available: false, state: 'helper-unavailable' as const, reason: String(b.lastError ?? b.buildHint ?? 'Speech helper unavailable') };
    },
    async voices() {
      // Discovery never subscribes to the speech events: the launcher keeps one subscriber and the live session owns it.
      let rosterRaw: unknown;
      if (bridge.voices) rosterRaw = await bridge.voices();
      else { await ensureHelper(false); const got = waitFor('voices', READY_TIMEOUT_MS); const [received] = await Promise.all([got, command({ cmd: 'voices' })]); rosterRaw = received.voices; }
      if (!Array.isArray(rosterRaw) || !(rosterRaw as Array<{ id?: unknown; label?: unknown }>).every(v => typeof v?.id === 'string' && typeof v?.label === 'string')) throw new Error('Speech helper returned an invalid installed-voice roster. Retry discovery.');
      const apple = (rosterRaw as TaiVoice[]).map(v => ({ ...v, engine: 'apple' as const }));
      // v6.8.6.4 Gate 6: installed Kyutai Pocket TTS voices (from the owner's manifest) lead the menu.
      const pk = await bridge.get('/tai/pocket/voices').catch(() => null);
      const pocket: TaiVoice[] = pk?.ok && Array.isArray(pk.body.voices) ? (pk.body.voices as Array<{ id: string; name: string; installed: boolean; nonCommercial?: boolean; source?: string }>).filter(v => v.installed)
        .map(v => ({ id: v.id, label: v.name, engine: 'pocket' as const, quality: v.nonCommercial ? 'non-commercial' : 'pocket', ...(v.source ? { locale: v.source } : {}) })) : [];
      return voiceMenu(apple, pocket);   // v6.8.6.6 Gate 5d: Qwen3-TTS removed
    },
    async connect(c) {
      sessionAskedAt = Date.now();   // C6: the start's timing runs from here
      ctx = c; voiceId = usableVoiceId(c.voiceId); sessionTag = Math.random().toString(36).slice(2, 8); for (const f of finals.values()) if (f.cap) clearTimeout(f.cap); finals.clear();
      heardReply = null; pastHeard = []; firstWordsAt.clear(); echoReleased.clear(); micAnchor = null; wordlessRecorded.clear();   // v6.8.8 Gate A item 7 (A); A2-6; F13
      clearOpen(); clearRevising(); ackSaid.clear(); startLagMeter(); widenResourceTimings(); lastPartialAt.clear(); partialFacts.clear(); ackBank.drop();   // v6.8.7.4 D1.2: the lines are prepared afresh for this voice below
      /* v6.8.8.9 s4 (0.2): a silent conversation replay needs neither LocAI Voice's helper nor the microphone (nothing is
         spoken or heard; its typed turns start with no capture). Its turns and records are as before. */
      helperSkipped = shownOnly(); voiceDown = false; voiceRestarted = false; connectedNow = false; captureWanted = false; turnsNumbered = 0;
      if (!helperSkipped && isGeneratedVoice(voiceId)) void ensureVoiceWarm(voiceId);   // v6.8.6.3 Gate A: load TAI's voice before his first reply
      await responder.prepare?.(c.signal);
      if (c.signal.aborted) throw new DOMException('Local session setup cancelled', 'AbortError');
      { const ls = responder.localStart?.(); if (ls) emit({ type: 'local.start', at: now(), profile: ls.profile, room: ls.room, note: ls.note }); }   // s6 (0.6)
      if (helperSkipped) {
        idleInUse = opts.idleSeconds ?? quietSecondsNow();
        emit({ type: 'session.connected', at: now(), outputFormat: { channels: 1, sampleRateHz: 0, encoding: 'system' }, model: responder.model, voiceStart: { skipped: shownWhy() } });
        return;
      }
      const voiceStart = await ensureHelper();
      if(voiceId&&!isGeneratedVoice(voiceId)){   // a Qwen3-TTS or Pocket voice is checked when it speaks (and falls back to Apple, said)
        const got=waitFor('voices',READY_TIMEOUT_MS);const [roster]=await Promise.all([got,command({cmd:'voices'})]);
        if(!Array.isArray(roster.voices)||!roster.voices.some((v:TaiVoice)=>v.id===voiceId))throw new Error('Selected Apple voice is not installed. Choose an available voice and restart; no default was substituted.');
      }
      if (opts.mode && opts.mode !== 'apple-local' && runtime !== 'apple-speech' && !opts.allowFixtureSpeech)
        throw new Error('This local option requires the native Apple speech helper (LocAI Voice). Simulated audio cannot be presented as a genuine local session.');
      const fmt: TaiAudioFormat = { channels: 1, sampleRateHz: 16000, encoding: 'system' };
      idleInUse = opts.idleSeconds ?? quietSecondsNow();   // C5: the length in use for this session, from Ty's setting now
      detachScribe?.(); detachScribe = scribeTransport(c);
      prepareAckLines(c);
      emit({ type: 'session.connected', at: now(), inputFormat: fmt, outputFormat: { channels: 1, sampleRateHz: 0, encoding: 'system' }, model: responder.model, ...(voiceStart ? { voiceStart } : {}) });
      connectedNow = true;
    },
    async startCapture() {
      if (ctx?.signal.aborted) return;
      if (helperSkipped) return;   // 0.2: a silent replay's session never starts the microphone
      captureWanted = true;
      if (voiceDown) return;   // 0.1c: capture resumes when LocAI Voice is back
      const ambient = ambientCapture(); captureAmbient = !!ambient; acknowledgedEpoch = null; awaitingSettle = false;   // v6.8.5 M9: armed by the owner → LocAI Voice passes on only addressed words
      // mode: a label the launcher keeps beside LocAI Voice's barge-in counts (Gate C); never forwarded to LocAI Voice.
      // R1: maxSeconds now bounds only ambient listening; a live conversation ends after idleSeconds with nothing said.
      const askedAt = sessionAskedAt ?? Date.now(); sessionAskedAt = null;   // C6: the first capture times from connect, a later one from here
      await command({ cmd: 'start', locale: opts.locale ?? 'en-US', maxSeconds: ambient?.maxSeconds ?? opts.maxCaptureSeconds ?? 300, ...(ambient ? { ambient: { wakePhrases: ambient.wakePhrases } } : { idleSeconds: idleInUse }), ...(opts.mode ? { mode: opts.mode } : {}),
        askedAt, ...micStartFields(), vocabulary: vocabularyNow(), turnFrom: turnsNumbered + 1 });   // s7 (V3)   // v6.8.6 Gate E: the owner's microphone and echo-cancellation test, read at each mic start
      await applyInterruptionPolicy();
    },
    /** v6.8.5.2 Gate D — send the owner's choice again (it applies from LocAI Voice's next decision). */
    async setInterruptionPolicy() { await applyInterruptionPolicy(); },
    async stopCapture() { captureWanted = false; if (voiceDown) return; await command({ cmd: 'stop' }); },
    async sendText(turnId, text) { clearRevising(); await speakReply(text, turnId, 'typed', now()); },   // a typed turn ends when it is sent
    // v6.8.7.4 D1.4: Stop (or anything that interrupts) throws away what was begun early on a half-finished sentence.
    interrupt: (responseId) => { clearOpen(); clearRevising(); discardEarly(); return interruptReply(responseId); },
    async stop() {
      clearOpen(); clearRevising(); discardEarly();
      reply?.abort.abort();
      if (!helperSkipped && !voiceDown) {   // 0.2: a silent replay's session never started the helper (0.1c: nor is a lost one asked)
        await command({ cmd: 'stop' }).catch(() => undefined);
        await bridge.post('/tai/speech/stop').catch(() => undefined);
      }
      stream?.abort(); stream = null;
      await responder.close?.();
    },
    dispose() { clearOpen(); clearRevising(); discardEarly(); ackBank.drop(); detachScribe?.(); detachScribe = null; scribeCapture = false; noteAmbientEngagement(false); reply?.abort.abort(); stream?.abort(); stream = null; ctx = null; for (const pending of speech.values()) pending.cancel(); for (const cancel of cancelledWaiters) cancel(); waiters.clear(); },
  };
  return adapter;
}
