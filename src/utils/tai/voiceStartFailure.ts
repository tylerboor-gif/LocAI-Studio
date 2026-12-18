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
import type { TaiSessionEvent, TaiSessionV1, TaiVoiceExit } from './sessionProtocol';

/* v6.8.8.9 s5 (0.1). Cause (12-17: the session ended with "The speech helper exited", and the record could not say whether
   macOS ended LocAI Voice for memory or it crashed): the launcher now sends how it ended (TaiVoiceExit) and the Mac's memory
   then. The line he sees says which. Pure. */
const gbFree = (mb: number) => `${(Math.max(0, mb) / 1024).toFixed(1)} GB free`;
export function voiceExitLine(x: TaiVoiceExit | null | undefined): string {
  if (!x) return 'LocAI Voice stopped unexpectedly (code unknown)';
  /* v6.8.8.9 s6 (0.6): the pressure is said as macOS read it, never as a cause; `memory` only when macOS's own report names
     LocAI Voice. */
  const tight = x.memoryLow ? ` (memory pressure was ${x.pressure}${x.availableMb >= 0 ? `, ${gbFree(x.availableMb)}` : ''})` : '';
  if (x.cause === 'memory') return `LocAI Voice was stopped by macOS for memory${x.availableMb >= 0 ? ` (${gbFree(x.availableMb)})` : ''}`;
  if (x.cause === 'stuck') return `LocAI Voice was busy for ${x.mainLagMs != null ? `${Math.round(x.mainLagMs / 1000)} s` : 'too long'} without a break, so LocAI ended it${tight}`;
  if (x.cause === 'heartbeat') return `LocAI Voice stopped answering, so LocAI ended it${tight}`;
  if (x.cause === 'locai') return 'LocAI Voice was stopped by LocAI';
  const code = x.code ?? x.signal;
  return `LocAI Voice stopped unexpectedly (code ${code ?? 'unknown'})${tight}`;
}
/** A launcher event's exit, checked field by field (anything else is null). */
export function voiceExitOf(v: unknown): TaiVoiceExit | null {
  if (!v || typeof v !== 'object') return null;
  const o = v as Record<string, unknown>, int = (n: unknown) => (Number.isInteger(n) ? n as number : null);
  const cause = (['memory', 'crash', 'heartbeat', 'stuck', 'locai', 'unknown'] as const).find(c => c === o.cause) ?? 'unknown';
  return { cause, code: int(o.code), signal: int(o.signal), availableMb: Number.isFinite(o.availableMb) ? Math.round(o.availableMb as number) : -1, pressure: typeof o.pressure === 'string' ? o.pressure.slice(0, 20) : 'unknown', memoryLow: o.memoryLow === true,
    ...(o.jetsam === true ? { jetsam: true } : {}), ...(Number.isFinite(o.uptimeMs) ? { uptimeMs: Math.round(o.uptimeMs as number) } : {}), ...(Number.isFinite(o.mainLagMs) ? { mainLagMs: Math.round(o.mainLagMs as number) } : {}) };
}
const exitEvidence = (x: TaiVoiceExit | null | undefined) => x ? { exitCause: x.cause, exitCode: x.code, exitSignal: x.signal, availableMb: x.availableMb, pressure: x.pressure, memoryLow: x.memoryLow, jetsam: x.jetsam === true } : {};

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
      route: capture?.route ?? null, inputReason: capture?.reason ?? null, echoRequested: capture?.voiceProcessing.requested ?? null, echoEnabled: capture?.voiceProcessing.enabled ?? null, echoNotEnabledReason: capture?.voiceProcessing.notEnabledReason ?? null,
      ...exitEvidence(s.error?.exit) },
  };
}

/** v6.8.8.9 s5 (0.1c): the Activity row for LocAI Voice lost mid-conversation: the line, how it ended, the restart. */
export function voiceLostEntry(s: TaiSessionV1): ActivityEntryInput | null {
  const v = s.voiceLost;
  if (!v || v.restart === 'starting') return null;
  return {
    id: `${idFor(s).replace('act-voice-start-', 'act-voice-lost-')}-${v.at}`.slice(0, 96), createdAt: v.at, capabilityId: 'voice.helper.exit', title: v.restart === 'ready' ? 'LocAI Voice stopped, and was started again' : 'LocAI Voice stopped', method: VOICE_START_METHOD, effect: 'read', status: v.restart === 'ready' ? 'ran' : 'failed',
    reason: oneLine(v.line),
    why: { turnId: null, sessionId: s.sessionId, paraphrase: 'Your voice conversation was open.', requestedBy: 'owner-intent', origin: 'local' },
    where: { app: null, shortcut: null, module: null }, approval: null, inputs: 'no microphone report',
    verification: { spec: null, channel: null }, duplicateKey: null, undo: null, money: null, globalLedgerRefs: [],
    evidence: { mode: s.mode, restart: v.restart, ...exitEvidence(v.exit) },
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
  if (e.type === 'voice.lost') { const entry = voiceLostEntry(s); if (entry && !recorded.has(entry.id)) { recorded.add(entry.id); void (append ?? (x => activityAppend(x, AbortSignal.timeout(3000))))(entry).catch(() => undefined); } }
}
/** Tests only. */
export function __resetVoiceStartFailureForTests(): void { recorded.clear(); }
