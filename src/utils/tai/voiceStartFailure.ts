// ── voiceStartFailure.ts (v6.8.8 Gate A2, A2-5) — a voice start that could not start says why ──
//
// On 11-22 Mini TIA's mic showed a start and went back to resting every time, while a typed start worked. The typed start
// runs the same controller.start, connect and responder with capture off, so the failure was at the microphone; the
// controller dispatched its error with a reason, but Mini TIA showed only a muted settle and TIA Activity had nothing.
// Mini TIA's one line is a pure read of the session in TaiCompanion (micStartLine); this module writes the Activity row,
// from the host's controller observer (components/tai stays free of ledger imports). Only the error's own message
// (bounded, one line) and numbers or codes: never a word Ty said.
import { activityAppend, type ActivityEntryInput } from './activity/client';
import { errorCode } from './floor/conversationStart';
import { loadMicPrefs } from './micPrefs';
import type { TaiSessionEvent, TaiSessionV1 } from './sessionProtocol';

export const START_LINE_MAX = 160;
/** One short line: whitespace collapsed, bounded with an ellipsis. */
export function oneLine(text: string, max = START_LINE_MAX): string {
  const t = text.replace(/\s+/g, ' ').trim();
  return t.length > max ? `${t.slice(0, max - 1).trimEnd()}…` : t;
}

const ENDED = ['idle', 'stopped', 'error'];
/** The voice session ended before its microphone ever started, and the controller said why (its `error` dispatch). */
export function voiceStartFailure(s: TaiSessionV1): { reason: string; at: number } | null {
  if (s.mode === 'text' || s.mode === 'fixture' || !s.error || s.microphoneStartedAt != null || !ENDED.includes(s.state)) return null;
  return { reason: oneLine(s.error.reason), at: s.error.at };
}

export const VOICE_START_CAPABILITY = 'voice.mic.start', VOICE_START_METHOD = 'locai-voice';
const idFor = (s: TaiSessionV1) => `act-voice-start-${s.sessionId.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 56) || 'session'}`;

/** The Activity row for a start that could not start: the short reason line, and codes and numbers only. */
export function voiceStartFailureEntry(s: TaiSessionV1, f: { reason: string; at: number }): ActivityEntryInput {
  const cap = loadMicPrefs().lastCapture, capture = cap && cap.at >= s.startedAt ? cap : null;
  return {
    id: idFor(s), createdAt: f.at, capabilityId: VOICE_START_CAPABILITY, title: 'The microphone didn’t start', method: VOICE_START_METHOD, effect: 'read', status: 'failed',
    reason: f.reason,
    why: { turnId: null, sessionId: s.sessionId, paraphrase: 'You started a voice conversation.', requestedBy: 'owner-intent', origin: 'local' },
    where: { app: null, shortcut: null, module: null },
    approval: null,
    inputs: capture ? `microphone route ${capture.route ?? 'unknown'} · echo cancellation ${capture.voiceProcessing.enabled ? 'on' : capture.voiceProcessing.requested ? 'asked, not on' : 'off'}` : 'no microphone report',
    verification: { spec: null, channel: null }, duplicateKey: null, undo: null, money: null, globalLedgerRefs: [],
    evidence: { mode: s.mode, errorCode: errorCode(s.error?.reason), retryable: s.error?.retryable ?? null, msToError: Math.max(0, Math.round(f.at - s.startedAt)), connected: s.connectedAt != null, micStarted: false,
      route: capture?.route ?? null, inputReason: capture?.reason ?? null, echoRequested: capture?.voiceProcessing.requested ?? null, echoEnabled: capture?.voiceProcessing.enabled ?? null, echoNotEnabledReason: capture?.voiceProcessing.notEnabledReason ?? null },
  };
}

const recorded = new Set<string>();
/** Record a start failure in TIA Activity once per session. Never throws; false when there was nothing to record or the
 *  ledger refused it. */
export async function recordVoiceStartFailure(s: TaiSessionV1, append: (e: ActivityEntryInput) => Promise<unknown> = e => activityAppend(e, AbortSignal.timeout(3000))): Promise<boolean> {
  const f = voiceStartFailure(s);
  if (!f) return false;
  const entry = voiceStartFailureEntry(s, f);
  if (recorded.has(entry.id)) return false;
  recorded.add(entry.id);
  try { await append(entry); return true; } catch { return false; }
}
/** The host's controller observer: a session that errored or stopped is checked once for a start failure. */
export function observeVoiceStartFailure(e: TaiSessionEvent, s: TaiSessionV1, append?: (e: ActivityEntryInput) => Promise<unknown>): void {
  if (e.type === 'error' || e.type === 'session.stopped') void recordVoiceStartFailure(s, append);
}
/** Tests only. */
export function __resetVoiceStartFailureForTests(): void { recorded.clear(); }
