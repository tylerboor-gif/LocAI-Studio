// ── ambient/ambient.ts (v6.8.5 M9) — ambient listening, armed by the owner each time ──
// Arming records LocAI's "ambient-listening" consent (default 30 minutes, never past the end of the day) and tells
// the speech adapter to start its capture in ambient mode: LocAI Voice then passes on only words addressed to TAI
// ("Hey TAI…"); everything else is dropped inside LocAI Voice as it ends, never sent, stored or recorded.
// Disarming is automatic too: Test Lab hidden, LocAI closing, the timeout, the end of the day (the launcher stops the
// capture when the consent ends), or the owner's Disarm.
import { nativeConsentArm, nativeConsentDisarm } from '../nativeClient';
import { PERSONA_RECORD } from '../personaRecord';
import { taiPrefGet, taiPrefSet } from '../prefsStore';

/** v6.8.8 Gate T: the default wake phrases come from the persona record ("Hey TIA" replaces "Hey TAI" after Ty's wake test). */
export const DEFAULT_WAKE_PHRASES: readonly string[] = PERSONA_RECORD.wakePhrases;
export const DEFAULT_AMBIENT_MINUTES = 30;
export type AmbientEndReason = 'owner' | 'test-lab-hidden' | 'timeout' | 'end-of-day' | 'launcher-closed' | 'session-ended' | 'disarmed';
export interface AmbientState { armed: boolean; engaged?: boolean; wakePhrases: string[]; until: number | null; endedBy: AmbientEndReason | null;
  /** v6.8.8 Gate T (item 3): armed as the owner's wake test: LocAI Voice only counts wakes and misses; nothing is answered. */
  wakeTest?: boolean }

/* v6.8.8 Gate T (item 3): the wake phrases and the time are saved. Cause: TaiAlwaysOnPanel held them in component state, so
   every open of the page started again from the defaults. Stored with TAI's other preferences on the Mac (choices only). */
const SETUP_KEY = 'locai:tai:ambient:wake-setup:v1';
export interface WakeSetup { phrases: string; minutes: number }
export function loadWakeSetup(): WakeSetup {
  const d: WakeSetup = { phrases: DEFAULT_WAKE_PHRASES.join(', '), minutes: DEFAULT_AMBIENT_MINUTES };
  try {
    const v = JSON.parse(taiPrefGet(SETUP_KEY) ?? 'null') as Partial<WakeSetup> | null;
    if (!v || typeof v !== 'object') return d;
    if (typeof v.phrases === 'string' && v.phrases.trim() === PERSONA_RECORD.formerWakePhrases.join(', ')) v.phrases = d.phrases;   // item 10: the old defaults, saved, are the new ones
    return { phrases: typeof v.phrases === 'string' && v.phrases.trim() && v.phrases.length <= 220 ? v.phrases : d.phrases,
      minutes: Number.isInteger(v.minutes) && (v.minutes as number) >= 1 && (v.minutes as number) <= 240 ? v.minutes as number : d.minutes };
  } catch { return d; }
}
export function saveWakeSetup(s: WakeSetup): void { try { taiPrefSet(SETUP_KEY, JSON.stringify({ phrases: s.phrases.slice(0, 220), minutes: s.minutes })); } catch { /* this page only */ } }

let state: AmbientState = { armed: false, wakePhrases: [...DEFAULT_WAKE_PHRASES], until: null, endedBy: null };
const listeners = new Set<() => void>();
const publish = (next: AmbientState) => { state = next; listeners.forEach(fn => fn()); };
export const getAmbient = () => state;
export const subscribeAmbient = (fn: () => void) => { listeners.add(fn); return () => { listeners.delete(fn); }; };

/** What the speech adapter's next capture should ask LocAI Voice for, if ambient is armed. */
export function ambientCapture(now = Date.now()): { wakePhrases: string[]; maxSeconds: number; wakeTest?: true } | null {
  if (!state.armed || state.until == null || state.until <= now) return null;
  return { wakePhrases: state.wakePhrases, maxSeconds: Math.max(10, Math.min(1800, Math.ceil((state.until - now) / 1000))), ...(state.wakeTest ? { wakeTest: true as const } : {}) };
}

/* v6.8.8 Gate T (item 10): the "Also answer to Hey Ty" opt-in is retired. It existed because Apple's recognizer wrote "TAI"
   as Ty's name (v6.8.5 Gate D); Ty's wake test showed "TIA" is never written that way, so the switch would only wake her on
   his own name. */
/** The phrases sent when arming: the owner's list; "Ty" alone is dropped. */
export function armedPhrases(list: string): string[] {
  const out = list.split(',').map(p => p.trim()).filter(p => p && p.toLowerCase().replace(/[^a-z0-9' ]/g, '').trim() !== 'ty');
  return out;
}

export async function armAmbient(opts: { wakePhrases?: string[]; minutes?: number; wakeTest?: boolean } = {}): Promise<AmbientState> {
  const wakePhrases = (opts.wakePhrases ?? [...DEFAULT_WAKE_PHRASES]).map(w => w.trim()).filter(w => w && w.length <= 40).slice(0, 5);
  const r = await nativeConsentArm('ambient-listening', { minutes: opts.minutes ?? DEFAULT_AMBIENT_MINUTES });
  publish({ armed: true, wakePhrases: wakePhrases.length ? wakePhrases : [...DEFAULT_WAKE_PHRASES], until: r.expiresAt, endedBy: null, ...(opts.wakeTest ? { wakeTest: true } : {}) });
  return state;
}

/** Ends ambient listening locally and in LocAI's consent ledger (which stops LocAI Voice's capture). Idempotent. */
export async function disarmAmbient(reason: AmbientEndReason): Promise<void> {
  const was = state.armed;
  publish({ ...state, armed: false, engaged: false, wakeTest: false, until: null, endedBy: was ? reason : state.endedBy });
  if (was) await nativeConsentDisarm('ambient-listening').catch(() => undefined);
}

/** The launcher ended it (timeout, end of day): record why, without asking it again. */
export function noteAmbientEnded(reason: AmbientEndReason): void {
  if (state.armed) publish({ ...state, armed: false, engaged: false, wakeTest: false, until: null, endedBy: reason });
}
export function resetAmbientForTests(): void { publish({ armed: false, wakePhrases: [...DEFAULT_WAKE_PHRASES], until: null, endedBy: null }); }

/** Native recognition/playback state only; this store never grants capture or opens a session. */
export function noteAmbientEngagement(engaged: boolean): void {
  if (state.armed && state.engaged !== engaged) publish({ ...state, engaged });
}
