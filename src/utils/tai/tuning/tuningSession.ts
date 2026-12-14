/**
 * v6.8.5 voice closure — TAI Tuning's browser-side session state, owned by Test Lab (one per Test Lab mount, like the
 * TAI controller), so switching TAI Companion ↔ TAI Tuning keeps unsaved slider changes, owner answers and evidence.
 *
 *   draft     unsaved values the owner is trying (never sent until Apply; never saved until Save calibration)
 *   answers   the owner's yes / no / not tested for the closure acceptance, kept until exported
 *   evidence  counts from the ONE TAI session controller's own events: interruptions that reached it, the ones it acted
 *             on, and the audible stops reported back (scalars only; no words)
 *
 * Nothing here talks to the launcher; the workspace reads and changes LocAI Voice through nativeClient.
 */
import type { TaiSessionEvent, TaiSessionV1 } from '../sessionProtocol';
import type { VoiceLevels, VoiceTuningState, RetainedVoiceStats, NativeStatus } from '../nativeClient';
import type { VoiceTuningValues } from './voiceTuning';

export type OwnerAnswer = 'yes' | 'no' | 'not-tested';
export const CLOSURE_QUESTIONS: ReadonlyArray<{ id: string; text: string }> = [
  { id: 'bargein.apple-intelligence', text: 'Apple Intelligence · on-device: talking over TIA stopped her audibly.' },
  { id: 'bargein.qwen-local', text: 'Qwen + Apple voice (control): talking over TIA stopped her audibly.' },
  { id: 'bargein.qwen-apple', text: 'Qwen + Apple Intelligence: talking over TIA stopped her audibly.' },
  { id: 'no-self-interrupt', text: 'TIA never interrupted herself while you stayed silent.' },
  { id: 'live-apply', text: 'Apply and Revert took effect during a session with no reload, no restart and no microphone reconnection.' },
  { id: 'navigation', text: 'TIA Companion ↔ TIA Tuning kept the same session, transcript, TIA and visual settings.' },
  { id: 'persistence', text: 'A saved calibration came back after restarting LocAI.' },
];

export interface TuningEvidence {
  /** Owner speech LocAI Voice authorized as an interruption, as it reached the session controller. */
  speechStarted: number;
  /** Interruptions the controller acted on (cause user-speech). */
  interruptions: number;
  /** Replies that ended because the owner spoke (the transcript's "interrupted when you spoke"). */
  repliesStoppedBySpeech: number;
  /** Audible-stop latencies reported for those replies, in ms buckets. */
  stopLatencyMs: Record<string, number>;
  since: number;
}

const latencyBucket = (ms: number) => (ms < 100 ? '0-100' : ms < 300 ? '100-300' : ms < 600 ? '300-600' : ms < 1000 ? '600-1000' : '1000+');

export function createTuningSession(now: () => number = () => Date.now()) {
  let draft: VoiceTuningValues | null = null;
  let answers: Record<string, OwnerAnswer> = {};
  let evidence: TuningEvidence = { speechStarted: 0, interruptions: 0, repliesStoppedBySpeech: 0, stopLatencyMs: {}, since: now() };
  let version = 0;
  const listeners = new Set<() => void>();
  const changed = () => { version++; for (const l of listeners) l(); };
  let lastInterruptAt = -Infinity;
  return {
    subscribe(l: () => void) { listeners.add(l); return () => { listeners.delete(l); }; },
    version: () => version,
    draft: () => draft,
    setDraft(v: VoiceTuningValues | null) { draft = v ? { ...v } : null; changed(); },
    answers: () => answers,
    setAnswer(id: string, a: OwnerAnswer) { answers = { ...answers, [id]: a }; changed(); },
    evidence: () => evidence,
    /** Fed by Test Lab's controller observer: the same events the transcript and telemetry see. */
    observe(e: TaiSessionEvent, _s: TaiSessionV1) {
      if (e.type === 'user.speech-started') { evidence = { ...evidence, speechStarted: evidence.speechStarted + 1 }; changed(); }
      else if (e.type === 'interruption.detected' && e.cause === 'user-speech') { lastInterruptAt = e.at; evidence = { ...evidence, interruptions: evidence.interruptions + 1 }; changed(); }
      else if (e.type === 'playback.ended' && e.completed === false && e.at - lastInterruptAt < 5000) {
        lastInterruptAt = -Infinity;
        const ms = typeof (e as { stopLatencyMs?: number }).stopLatencyMs === 'number' ? (e as { stopLatencyMs: number }).stopLatencyMs : null;
        evidence = { ...evidence, repliesStoppedBySpeech: evidence.repliesStoppedBySpeech + 1, ...(ms != null ? { stopLatencyMs: { ...evidence.stopLatencyMs, [latencyBucket(ms)]: (evidence.stopLatencyMs[latencyBucket(ms)] ?? 0) + 1 } } : {}) };
        changed();
      }
    },
  };
}
export type TuningSession = ReturnType<typeof createTuningSession>;

/**
 * The one exportable calibration and acceptance report: enough scalars to diagnose a remaining failure without audio
 * or words. It never claims a pass: the owner's answers are recorded as given, and anything unanswered is "not tested".
 */
export function buildCalibrationReport(o: {
  at: number; locaiVersion: string; session: Pick<TaiSessionV1, 'mode' | 'state'>; tuning: VoiceTuningState | null; levels: VoiceLevels | null;
  retained: RetainedVoiceStats | null; native: NativeStatus | null; evidence: TuningEvidence; answers: Record<string, OwnerAnswer>;
  /** v6.8.8.9 s1 Gate V (V2): the Pocket worker's length guard, from the launcher's Pocket status (absent: not read) */
  pocket?: { lengthGuard?: { since?: number; sentences?: number; guarded?: number } | null } | null;
}) {
  const voice = o.native?.apps.voice;
  return {
    schema: 'locai-tai-voice-calibration-report/1',
    generatedAt: new Date(o.at).toISOString(),
    locaiVersion: o.locaiVersion,
    fingerprint: { macOS: voice?.hello?.os ?? null, voiceBuild: voice?.hello?.build ?? null, nativeMode: o.native?.mode ?? null, speechPath: o.tuning?.path ?? o.levels?.path ?? null },
    session: { mode: o.session.mode, state: o.session.state },
    calibration: o.tuning ? {
      source: o.tuning.source ?? null, active: o.tuning.active ?? null, activeHash: o.tuning.activeHash ?? null, activeIsSaved: o.tuning.activeIsSaved ?? null, activeIsDefault: o.tuning.activeIsDefault ?? null,
      saved: o.tuning.saved ? { source: o.tuning.saved.source, savedAt: o.tuning.saved.savedAt, hash: o.tuning.saved.hash } : null,
      voiceUses: o.tuning.native ? { effective: o.tuning.native.effective, appliedRevision: o.tuning.native.appliedRevision, pending: o.tuning.native.pending ?? null } : null,
    } : null,
    levels: o.levels ? Object.fromEntries(Object.entries(o.levels).filter(([k]) => k !== 'basis' && k !== 'note')) : null,
    voiceCounts: o.retained ? { since: o.retained.since, bargeIn: o.retained.bargeIn, byMode: o.retained.bargeInByMode ?? {} } : null,
    // V2: sentences the Pocket worker spoke since LocAI started, and how many its length guard cut (a sentence past 2 s + characters / 11 per second).
    pocketWorker: o.pocket?.lengthGuard ? { since: o.pocket.lengthGuard.since ?? null, sentences: o.pocket.lengthGuard.sentences ?? 0, lengthGuarded: o.pocket.lengthGuard.guarded ?? 0 } : null,
    sessionEvidence: o.evidence,
    ownerAnswers: Object.fromEntries(CLOSURE_QUESTIONS.map(q => [q.id, o.answers[q.id] ?? 'not-tested'])),
    basis: 'Scalars only: levels in thousandths of full scale, counts and settings. No audio, no words, nothing sent anywhere. Owner answers are recorded as given; this report is not a qualification.',
  };
}
