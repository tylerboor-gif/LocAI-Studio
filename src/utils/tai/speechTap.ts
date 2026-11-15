// ── speechTap.ts (v6.8.7.3 D4) — LocAI Voice's events for speech that is not a conversation's own reply ─────────────────
// The launcher serves LocAI Voice's event stream to ONE listener. A live conversation owns it; a spoken automation ("Say")
// with no conversation open borrows it for one sentence. So the automation can follow its own sentence either way:
//   · a conversation is listening: its adapter passes every event here (tapSpeechEvent), and the automation reads them;
//   · nobody is listening: the automation opens the stream itself and marks it as a short, releasable hold. If a
//     conversation starts meanwhile, the hold is released at once and the conversation takes the stream over, so a
//     reminder never stops TAI from hearing the owner.
export interface SpeechTapEvent { type: string; [k: string]: unknown }
const taps = new Set<(e: SpeechTapEvent) => void>();
export function onSpeechEvent(f: (e: SpeechTapEvent) => void): () => void { taps.add(f); return () => { taps.delete(f); }; }
export function tapSpeechEvent(e: SpeechTapEvent): void { for (const f of [...taps]) { try { f(e); } catch { /* a listener's fault stays its own */ } } }

let transient: (() => void) | null = null;
/** A short-lived listener holds the stream; `release` closes it. Returns the function that ends the hold. */
export function holdSpeechStream(release: () => void): () => void {
  transient = release;
  return () => { if (transient === release) transient = null; };
}
/** A conversation needs the stream: release a short-lived hold. True when one was released (take the stream over). */
export function releaseSpeechStreamHold(): boolean {
  const r = transient; transient = null;
  if (!r) return false;
  try { r(); } catch { /* already closed */ }
  return true;
}
