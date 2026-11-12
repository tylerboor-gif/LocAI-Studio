/**
 * v6.8.5.3 Gate E reissue (Package C) — the Universal Composer's empty-state action is the session's own Start.
 *
 * TAI's conversation parts own session authority: the selected transport, readiness, the paid/Google consent and the
 * canonical `onStart` → TaiSessionController path. They PUBLISH that state and their own `start`/`stop` here; the
 * composer only displays it in its one primary slot (microphone) and invokes exactly those functions. Nothing here can
 * start a session by itself, choose a transport, approve spend or open a microphone.
 */
import type { TaiSessionMode } from './sessionProtocol';

export interface TaiStartActionState {
  /** A transport other than Notes is selected and no session is live: there is something to start. */
  startable: boolean;
  /** The selected transport speaks (Apple / Grok / Gemini voice); a text-only transport is never shown as a microphone. */
  voice: boolean;
  /** Start would proceed now (readiness and any required approval are in place). */
  canStart: boolean;
  /** Why Start cannot proceed yet (readiness, approval, busy) — shown instead of starting. */
  blocker: string;
  /** The approval Start needs is in the session rail (paid or Google consent). */
  needsApproval: boolean;
  /** A session (other than Notes) is live: the slot offers Stop, never a second Start. */
  live: boolean;
  liveMode: TaiSessionMode | null;
  busy: boolean;
  label: string;
  /** v6.8.7.1.3 (Ty): a live local session started by typing, microphone off, that can listen: the empty composer's
   *  primary slot offers the microphone ("Talk instead") in the same session. */
  voiceOff?: boolean;
}
const IDLE: TaiStartActionState = { startable: false, voice: false, canStart: false, blocker: '', needsApproval: false, live: false, liveMode: null, busy: false, label: '', voiceOff: false };
let state: TaiStartActionState = IDLE;
let actions: { start: () => void; stop: () => void; voice?: () => void } | null = null;
let composers = 0;
const listeners = new Set<() => void>();
const notify = () => { for (const f of listeners) f(); };

export const taiStartAction = () => state;
export const subscribeTaiStartAction = (f: () => void) => { listeners.add(f); return () => { listeners.delete(f); }; };
/** The conversation parts publish their state (only when a field changed) and their own start/stop. */
export function publishTaiStartAction(next: TaiStartActionState, own: { start: () => void; stop: () => void; voice?: () => void } | null) {
  actions = own;
  if ((Object.keys(next) as Array<keyof TaiStartActionState>).some(k => next[k] !== state[k])) { state = next; notify(); }
}
export function clearTaiStartAction() { actions = null; if (state !== IDLE) { state = IDLE; notify(); } }
/** The composer's microphone: the conversation's own Start (which re-checks readiness and consent itself). */
export function requestTaiStart(): { started: boolean; blocker: string } {
  if (state.live || !state.startable) return { started: false, blocker: state.live ? 'A session is already live.' : '' };
  if (!state.canStart || !actions) return { started: false, blocker: state.blocker || 'Start is not available yet.' };
  actions.start(); return { started: true, blocker: '' };
}
export function requestTaiStop() { if (state.live) actions?.stop(); }
/** v6.8.7.1.3: the composer's microphone during a typed session: the conversation's own switch to voice (same session). */
export function requestTaiVoice(): boolean { if (!state.live || !state.voiceOff || !actions?.voice) return false; actions.voice(); return true; }
/** Whether a Universal Composer is mounted (the rail keeps its own Start only when none is). */
export const composerMountedCount = () => composers;
export function noteComposerMounted(): () => void { composers++; notify(); return () => { composers--; notify(); }; }
