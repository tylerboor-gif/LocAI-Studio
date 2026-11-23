// ── remote/remotePresence.ts (v6.8.6.3 Stage 3 U.4) — is a paired device talking to TIA right now? ─────────────────────
// Set ONLY by the remote relay from real remote events (a remote turn received, its approval asked on the phone, the turn
// answered), never guessed from the UI route. `waiting`: the phone's turn is with TIA but TIA is waiting (queued behind the
// session, or an approval is open on the phone). `responding`: TIA is working on the phone's turn. `idle`: no remote turn.
// No device id here: the owner's own device label only. Plain module state.
export type RemotePhase = 'idle' | 'waiting' | 'responding';
export interface RemotePresence { phase: RemotePhase; device: string | null; since: number | null }
let state: RemotePresence = { phase: 'idle', device: null, since: null };
const listeners = new Set<() => void>();
export const remotePresence = (): RemotePresence => state;
export const subscribeRemotePresence = (l: () => void) => { listeners.add(l); return () => { listeners.delete(l); }; };
export function setRemotePresence(phase: RemotePhase, device: string | null = null): void {
  if (state.phase === phase && state.device === (phase === 'idle' ? null : device)) return;
  state = phase === 'idle' ? { phase, device: null, since: null } : { phase, device, since: state.phase === 'idle' ? Date.now() : state.since };
  for (const l of [...listeners]) { try { l(); } catch { /* never stops others */ } }
}
