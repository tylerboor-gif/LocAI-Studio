// ── telemetry/appleActivity.ts (v6.8.5 M4) — "Is Apple Intelligence helping Qwen right now?" ──
// Six states, from real events only: Unavailable (with reason) · Idle (this mode does not use it) · Ready (warm) ·
// Routing (deciding this turn) · Answering (fast lane) · Assisting (preparing context for Qwen).
import type { TaiSessionMode } from '../sessionProtocol';

export type AppleActivityState = 'unavailable' | 'idle' | 'ready' | 'routing' | 'answering' | 'assisting';
export interface AppleActivity { state: AppleActivityState; reason: string; since: number }

const USES_APPLE: ReadonlySet<TaiSessionMode> = new Set(['apple-intelligence', 'qwen-apple']);
let current: AppleActivity = { state: 'idle', reason: 'The selected option does not use Apple Intelligence.', since: Date.now() };
const listeners = new Set<() => void>();
function set(state: AppleActivityState, reason: string): void {
  if (current.state === state && current.reason === reason) return;
  current = { state, reason, since: Date.now() };
  for (const fn of [...listeners]) { try { fn(); } catch { /* listener */ } }
}
export const getAppleActivity = () => current;
export const subscribeAppleActivity = (fn: () => void) => { listeners.add(fn); return () => { listeners.delete(fn); }; };

export const appleActivity = {
  mode(mode: TaiSessionMode | null, live: boolean): void {
    if (!mode || !USES_APPLE.has(mode)) set('idle', 'The selected option does not use Apple Intelligence.');
    else if (!live) set('idle', 'No session is running.');
  },
  ready(): void { set('ready', "Apple's model is warm."); },
  unavailable(reason: string): void { set('unavailable', reason); },
  routing(): void { set('routing', 'Deciding who answers this turn.'); },
  answering(): void { set('answering', 'Answering directly (fast lane).'); },
  assisting(kind: string): void { set('assisting', `Preparing context for the deep brain (${kind}).`); },
  settle(): void { if (current.state === 'routing' || current.state === 'answering' || current.state === 'assisting') set('ready', "Apple's model is warm."); },
  resetForTests(): void { current = { state: 'idle', reason: 'The selected option does not use Apple Intelligence.', since: Date.now() }; },
};
