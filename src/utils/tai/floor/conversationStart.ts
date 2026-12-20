// ── floor/conversationStart.ts (v6.8.7.4 D1.9) — conversations that drop out at the start, measured ──
//
// Measurement only: there is no evidence of the cause yet, and house rule 15 forbids a blind fix. Each conversation
// leaves at most two decision records (telemetry/client.ts `queueDecisionRecord`): `answered` with the time to TIA's
// first sound, when it made one, and `ended-before-reply` when it ended within 20 s without any. Counts, times and codes
// only: no transcript text, and the error is a code, never its message.
import type { TaiSessionV1 } from '../sessionProtocol';

export const EARLY_DROP_WINDOW_MS = 20_000;

/** A short code for why the conversation ended (the controller's own reason, e.g. "stopped by owner" → stopped-by-owner). */
export const endCode = (reason: string): string => reason.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40) || 'unknown';
/** The error's class, from LocAI's own messages; anything else is `other`. Never the message itself. */
export function errorCode(reason: string | undefined): string | null {
  if (!reason) return null;
  const r = reason.toLowerCase();
  if (/launcher is not reachable|launcher-offline/.test(r)) return 'launcher-offline';
  if (/speechtranscriber is not available|transcriber-unavailable/.test(r)) return 'transcriber-unavailable';
  if (/locale-not-installed/.test(r)) return 'locale-not-installed';
  if (/microphone disconnected|device-lost/.test(r)) return 'mic-device-lost';
  if (/microphone fallback/.test(r)) return 'mic-fallback-failed';
  if (/microphone|permission/.test(r)) return 'mic-permission';
  if (/speech helper exited|^locai voice (was stopped|stopped)/.test(r)) return 'helper-exited';   // v6.8.8.9 s5 (0.1): the exit's own line
  if (/speech events lost|event stream unavailable/.test(r)) return 'events-lost';
  if (/did not answer \(ready\)|helper could not start|building the speech helper/.test(r)) return 'helper-start';
  if (/already listening to the speech helper/.test(r)) return 'stream-taken';
  if (/^speech helper:/.test(r)) return 'helper-error';
  if (/wake acknowledgement/.test(r)) return 'wake-acknowledgement';
  if (/voice is not installed/.test(r)) return 'voice-missing';
  if (/audio ownership/.test(r)) return 'audio-ownership';
  return 'other';
}

/** The record for this conversation now. With `firstSoundAt` and no `endedAt`: the `answered` record. With `endedAt`: the
 *  `ended-before-reply` record when it ended within 20 s with no sound; otherwise null (nothing to record). */
export function conversationStartRecord(s: TaiSessionV1, o: { firstSoundAt: number | null; endedAt?: number; endedBy?: string }): Record<string, unknown> | null {
  // Checkpoint A (onit-a: 0 starts recorded although two conversations started): the store refuses a decision record with
  // no `id` (scripts/tai-store/telemetry.mjs putDecisions), and one refused record failed its whole batch. One id per
  // conversation and outcome, so a repeat replaces itself.
  const base = { kind: 'conversation-start', at: s.startedAt, sessionId: s.sessionId, mode: s.mode };
  if (o.endedAt == null) return o.firstSoundAt != null ? { ...base, id: `start-${s.sessionId}-answered`, outcome: 'answered', firstSoundMs: Math.max(0, Math.round(o.firstSoundAt - s.startedAt)) } : null;
  const msToEnd = Math.max(0, Math.round(o.endedAt - s.startedAt));
  if (o.firstSoundAt != null || msToEnd > EARLY_DROP_WINDOW_MS) return null;
  const code = errorCode(s.error?.reason);
  return { ...base, id: `start-${s.sessionId}-ended`, outcome: 'ended-before-reply', endedBy: endCode(o.endedBy ?? 'unknown'), msToEnd,
    turns: s.turns.filter(t => t.role === 'user' && t.status === 'final').length, micStarted: s.microphoneStartedAt != null, ...(code ? { errorCode: code } : {}) };
}
