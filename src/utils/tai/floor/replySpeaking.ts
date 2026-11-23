// ── floor/replySpeaking.ts (v6.8.7.4 D1.7) — is TIA's reply speaking? (a newer turn then waits instead of stopping it) ──
//
// A newer typed turn or a Desk Lab event no longer cuts off a reply that has played its first sound: the session
// controller keeps it waiting until the reply finishes. Code that notes why a reply was stopped (turnTimings
// noteUnheardCause) must then note nothing, or a reply that finished normally would be recorded with that cause.
// The host registers how to read the live session; senses code with no session at hand asks here.
import { noteUnheardCause } from '../telemetry/turnTimings';
import type { TaiSessionV1 } from '../sessionProtocol';

/** The active reply has played its first sound and is still going (thinking is not speaking). */
export function replySpeaking(s: Pick<TaiSessionV1, 'activeResponseId' | 'turns'>): boolean {
  if (!s.activeResponseId) return false;
  const a = s.turns.find(t => t.role === 'assistant' && t.responseId === s.activeResponseId);
  return !!a && a.role === 'assistant' && (a.delivery === 'playing' || a.playbackStartedAt != null);
}
let probe: (() => boolean) | null = null;
/** The host says how to read the live session. Returns the unregister function. */
export function setReplySpeakingProbe(fn: () => boolean): () => void { probe = fn; return () => { if (probe === fn) probe = null; }; }
export const replyIsSpeaking = (): boolean => { try { return probe?.() ?? false; } catch { return false; } };
/** Note a newer turn's or the Desk Lab's stop cause only when it will stop something (no reply speaking). */
export function noteReplacingCause(reason: 'replaced' | 'desk-event' | 'new-look'): void { if (!replyIsSpeaking()) noteUnheardCause(reason); }
