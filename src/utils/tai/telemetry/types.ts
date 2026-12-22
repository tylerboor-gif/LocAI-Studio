// ── telemetry/types.ts (v6.8.5 M4) — one measured record per TAI turn, every mode ──
import type { TaiSessionMode, TaiTurnRoute } from '../sessionProtocol';

export interface EnvironmentFingerprint {
  schema: 'locai-env-fingerprint/1';
  macOS: { version: string; build: string };
  appleIntelligence: { state: string; modelReadiness: string };
  hardware: { model: string; memoryBytes: number | null };
  locai: { version: string; commit: string };
  broker: { voiceBuild: string; sensesBuild: string; swift: string; sdk: string };
  qwen: { modelId: string; quantization: string };
  runtime: { thermalState: string; lowPowerMode: boolean | null };
}

/** v6.8.7.4 D0: why a reply was not heard. `unknown` is an honest answer: the reply was stopped and nothing said why.
 *  v6.8.7.4 D1.7: `replaced-before-sound`: a newer turn replaced it before its first sound (dropped silently, nothing of it
 *  spoken), counted apart from `replaced` (a reply cut off mid-speech). `late-revision`: Ty's transcript was revised after
 *  the turn closed and the reply was restarted with the full words. `new-look`: a newer look (requestLook) stopped a reply that was
 *  still working on the previous look. */
export type UnheardReason = 'script-ended' | 'owner-stop' | 'talked-over' | 'replaced' | 'replaced-before-sound' | 'late-revision' | 'new-look' | 'desk-event' | 'error' | 'conversation-ended' | 'unknown';
/** v6.8.7.4 D0: one named wait in a turn. `before-reply`: after the transcript, before the reply began; `before-routing`:
 *  before LocAI decided who answers (or, with no routing, before the model was asked); `after-routing`: after that. */
export interface TurnWait { name: string; ms: number; phase: 'before-reply' | 'before-routing' | 'after-routing' }
/** v6.8.8.8 s8 (Gate V3): the four waits of one turn (TaiTurnRecord.breakdown). */
export type TurnBreakdownWait = 'lastWordToCloseMs' | 'closeToFirstTextMs' | 'firstTextToPieceMs' | 'pieceToSoundMs';
export type TurnBreakdown = Partial<Record<TurnBreakdownWait, number>> & { first?: 'text' | 'command'; commandEarly?: true; largest?: TurnBreakdownWait;
  /** v6.8.8.8 s9 (Y6): a turn the command read asked about: whether its yes or no was in hand when his turn closed, and what the
   *  turn waited on it after the close (0 in hand; the early answer's remainder; or the whole question asked after the close) */ readInHand?: boolean; readWaitMs?: number };

export interface TaiTurnRecord {
  /** v6.8.8.9 s5 (0.4): the local model (profile key) that answered, when the local seat did. A record without one that a
   *  local model answered is Qwen's (only Qwen existed). */
  localModel?: string;
  schema: 'locai-tai-turn/1';
  turnId: string;            // the assistant response id
  sessionId: string;
  /** v6.8.8.8 s2 (S1): a turn of the conversation replay (its session's mark). Sleep and every other learner skip it
   *  (scripts/tai-store/testRun.mjs). */
  replay?: true;
  /** v6.8.8.8 s8 (Gate M): the id of Ty's turn this reply answered (the page's `currentTurnId`), so what was kept beside it
   *  on the Mac (the teacher's request, sleepTeacher.mjs) finds its record. */
  askedTurnId?: string;
  /** v6.8.8.8 s8 (Gate M1): the private sources this reply derives from, by kind only (never their text); absent: none. */
  restricted?: string[];
  mode: TaiSessionMode;
  at: number;
  fingerprintId: string | null;
  /** Epoch-ms stage timestamps; any missing stage is absent (never filled in). */
  stages: { speechEnd?: number; transcriptFinal?: number; routeStart?: number; routeEnd?: number; brainFirstToken?: number; firstAudioOut?: number; turnEnd?: number; turnStart?: number;
    /** v6.8.7.4 D0: the first acknowledgment sound; a look's picture captured; the answering brain's request sent (and
     *  each brain's own, when both were asked); the first request to the voice. `firstAudioOut` is the voice's first sound. */
    ackOut?: number; pictureCaptured?: number; brainRequestStart?: number; appleRequestStart?: number; qwenRequestStart?: number; voiceRequest?: number };
  /** v6.8.7.4 D0: every wait the turn pipeline named, in the order they finished. Absent on records made before it. */
  waits?: TurnWait[];
  /** v6.8.7.4 D1.2: the acknowledgment that played before the answer: the table row (what the turn was doing) and which line.
   *  Checkpoint A (C7): `heard` is LocAI Voice's own report that the line's sound started; a line asked for and never
   *  reported stays on the record with `heard: false`. `repeat`: the launcher played the same line as the one before. */
  ack?: { doing: string; line: number; heard?: boolean; repeat?: boolean };
  /** Checkpoint A (C7): how the acknowledgment plan for this reply ended when no line was asked for: `answered` (the answer's
   *  sound came first), `not-ready` (no line's audio was held in TIA's voice), `said-already` (this owner turn already had
   *  its line), `cancelled`, `waiting`/`postponed` (the reply ended before the deadline). */
  ackState?: string;
  /** Checkpoint A (C1/C3/C4): where launcher calls spent their time during this turn (telemetry/pageLoad.ts). Numbers only. */
  load?: { calls: number; pageWorstMs?: number; launcherWorstMs?: number; nativeWorstMs?: number; lagWorstMs?: number; fetches?: number; stalledWorstMs?: number; firstByteWorstMs?: number; openWorst?: number; openKinds?: Record<string, number>; slowOp?: string; stalledNativeMs?: number; stalledStoreMs?: number; stalledModelMs?: number;
    /** Corrective round 3 (K4): the slowest call's wait for the app's main thread, and the turn's calls by name. */
    slowQueuedMs?: number; ops?: Array<{ op: string; pageMs: number; launcherMs?: number; nativeMs?: number; queuedMs?: number }> };
  /** Checkpoint A (C6): the voice's start for this reply, in parts (ms). `wordsToRequest`: Qwen's or Apple's first words
   *  to the first request to the voice (the first sentence being written); `behindAck`: of that, spent waiting for the
   *  acknowledgment line to finish; `requestToSound`: the voice's own start; `firstSentenceChars`: the first sentence's
   *  length; `brainStillWriting`: the model was still writing when the voice was asked; `engine`: who synthesised. */
  voiceStart?: { wordsToRequestMs?: number; behindAckMs?: number; requestToSoundMs?: number; firstSentenceChars?: number; brainStillWriting?: boolean; engine?: string; queueWaitMs?: number; synthFirstAudioMs?: number; qwenWritingAtSynth?: boolean; prefetched?: boolean;
    /** v6.8.7.4 C2 (the close): how the first piece was cut: at a natural break, a sentence end, the size bound, or the end. */
    firstCut?: 'sentence' | 'break' | 'size' | 'end' };
  /** v6.8.8.2 R3: where this reply's sentences played: LocAI Voice's listening engine (the echo canceller's reference) or
   *  its separate engine, a count each, and the last refusal code (voice-processing-off, listening-engine-stopped). */
  playback?: { listening: number; separate: number; refused?: string };
  /** v6.8.8.8 s8 (Gate V3): where this turn's time went, as four waits in order (ms, from the stages above; a wait whose two
   *  moments are not both on record is absent): his last words reaching the page (`speechEnd`) to the turn's close
   *  (`transcriptFinal`); the close to the brain's first text, or the line of the Mac command the read ran (`brainFirstToken`);
   *  that first text to the first piece cut for speech (`voiceRequest`); that piece to her first sound (`firstAudioOut`).
   *  `first`: 'command' when the read on this Mac ran a command and no deep brain was asked; `commandEarly`: the read's yes
   *  or no was the one begun on his partial words (V2); `largest`: the name of the longest wait. */
  breakdown?: TurnBreakdown;
  /** v6.8.7.4 D1.3: which rule closed Ty's spoken turn, after how much silence (ms). Absent for typed turns. */
  finish?: { rule: 'complete-request' | 'default'; silenceMs: number; early?: { partials: number; held: number; qualified: boolean; finalQualified: boolean; sinceChangeMs: number | null; ambient?: true } };
  route: (Omit<TaiTurnRoute, 'apple' | 'answeredBy'>) | null;
  answeredBy: TaiTurnRoute['answeredBy'];
  assists: Array<{ kind: 'compaction' | 'entities' | 'recall'; ms: number; charsSaved: number; estQwenTokensSaved: number; estimate: true }>;
  apple: (NonNullable<TaiTurnRoute['apple']> & { estimateBasis: string }) | null;
  qwen: { ttftMs: number | null; tokensPerSecond: number | null; promptTokens: number | null; outputTokens: number | null; contextTokens: number | null;
    /** v6.8.7.4 D0: how long Qwen took to read its prompt, and how many prompt tokens came from the prefix cache. */
    promptReadMs?: number | null; cachedPromptTokens?: number | null;
    /** v6.8.7.4 D2: characters in the system message's fixed and slow layers, and in the final user message. */
    promptLayers?: { fixedChars: number; slowChars: number; turnChars: number };
    /** Checkpoint A (C5): the warm read before this request (sessionProtocol.ts `warmRead`). */
    warmRead?: { state: string; history?: boolean; code?: string; /** v6.8.8.9 s9 (0.2) */ why?: string; ms?: number; boundaryTokens?: number; agoMs?: number; differs?: { kind: string; message: number; offset: number; noteInWarm?: boolean; noteInRequest?: boolean } } } | null;
  outcome: { reaskedWithin30s: boolean; ownerCorrection: boolean; ownerCorrectionBasis?: 'phrase-heuristic'; ownerRating: number | null; cancelledByBargeIn: boolean; delivery: string; endedBy: string | null;
    /** v6.8.7.4 D0: set only when the reply ended interrupted or cancelled. */
    unheardReason?: UnheardReason;
    /** v6.8.7.4 D1.3: Ty's turn was closed and then reopened by a late transcript revision (a cut-off). */
    cutOff?: true;
    /** v6.8.8.3 Gate 0 (G0.3): at the cut-off, the echo judge's verdict on the late words, whether her playback ran, whether
     *  the reply had begun, her reply's length (characters). */
    cutOffFacts?: { echo: 'drop' | 'trim' | 'none'; playing: boolean; replyStarted: boolean; replyChars: number };
    /** Corrective round 3 (K1): what became of a late revision of Ty's turn (restarted, kept, or its new words a new turn). */
    lateRevision?: string };
  resources: { app: 'voice' | 'senses'; residentBytes: number; memoryPressure: string; thermalState: string } | null;
  /** v6.8.7.4 D3: on a conversation's first turn record: whether it carried on the last conversation (within four hours of its
   *  end) or started fresh, the gap, how many earlier turns came along, and the handover note it started with. */
  continuity?: { thread: 'continued' | 'fresh'; gapMinutes?: number; carriedTurns?: number; noteChars?: number; noteBy?: string; noteAgeMinutes?: number; /** v6.8.8.11 s4 (B2): the Briefing Card's size */ cardChars?: number };
  /** v6.8.7.4 D3: how memory was searched for this turn: with the conversation's topic line, or skipped for a pointing sentence with no topic. */
  recallQuery?: { topic: boolean; skippedPointing: boolean };
  /** Full prompt and response text, kept locally only (owner decision D22). */
  text: { prompt: string; response: string };
}
