// ── realtimePrefs.ts (v6.8.8.10 session 3, Gates A3, B1, C1) — his standing switches for the realtime cloud voices ──
// [Ty, 12-20: "move the legacy per-session egress walls into standing Controls".] Three switches, all off until he turns them
// on, kept locally (choices only, never content), under Abilities › Controls:
//  · voices: Gemini Live (Free and Paid) and Grok Realtime may connect when he starts one: his voice goes to Google or xAI,
//    under the profile's terms shown on its card, for at most the session limit he picks in the side rail; a Paid session's
//    token bill is Unknown until Google reports usage and is metered on the top-bar chip against his alert target (Advisory,
//    never a ceiling). Before this, each session needed its own approval box ticked.
//  · tools: her safe tools may be offered to Gemini Live 1 and Grok Realtime (brains/realtimeTools.ts); what a tool reads goes
//    to that provider with the turn.
//  · camera: Gemini Live 1 may be sent one camera snapshot when he asks (senses/lookDirect.ts), never a stream.
// Zero-egress overrides all three (host.ts refuses a cloud voice; the Zero-egress master turns them off and restores them).
// Unreadable or damaged: all off until he saves a choice (fail closed, as cloudPrefs.ts).
import { taiPrefGet, taiPrefSet } from './prefsStore';
import { loadCloudPrefs } from './cloudPrefs';
import { REALTIME_TOOL_NAMES } from '../../../scripts/tai-native/realtime-tools.mjs';

export interface RealtimePrefs { voices: boolean; tools: boolean; camera: boolean }
export const REALTIME_PREF_DEFAULTS: Readonly<RealtimePrefs> = Object.freeze({ voices: false, tools: false, camera: false });
export const REALTIME_PREFS_KEY = 'locai:tai:realtime:v1';
const FIELDS: readonly (keyof RealtimePrefs)[] = ['voices', 'tools', 'camera'];
const listeners = new Set<() => void>();
let revision = 0;

/** His saved switches (absent, damaged or unreadable: all off). Pure over storage. */
export function loadRealtimePrefs(): RealtimePrefs {
  try {
    const raw = taiPrefGet(REALTIME_PREFS_KEY);
    if (raw == null) return { ...REALTIME_PREF_DEFAULTS };
    const o = JSON.parse(raw) as Record<string, unknown>;
    if (!o || typeof o !== 'object' || Array.isArray(o)) return { ...REALTIME_PREF_DEFAULTS };
    return Object.fromEntries(FIELDS.map(k => [k, o[k] === true])) as unknown as RealtimePrefs;
  } catch { return { ...REALTIME_PREF_DEFAULTS }; }
}
export function saveRealtimePrefs(change: Partial<RealtimePrefs>): RealtimePrefs {
  const next = { ...loadRealtimePrefs(), ...Object.fromEntries(Object.entries(change).filter(([k, v]) => (FIELDS as readonly string[]).includes(k) && typeof v === 'boolean')) } as RealtimePrefs;
  try { taiPrefSet(REALTIME_PREFS_KEY, JSON.stringify(next)); } catch { /* storage refused: the next read says all off */ }
  revision++; for (const f of [...listeners]) f();
  return next;
}
export const subscribeRealtimePrefs = (f: () => void) => { listeners.add(f); return () => { listeners.delete(f); }; };
export const realtimePrefsRevision = () => revision;
/** Each switch as it applies now: on, and Zero-egress off. */
export const realtimeVoicesAllowed = (): boolean => loadRealtimePrefs().voices && !loadCloudPrefs().zeroEgress;
export const realtimeToolsAllowed = (): boolean => realtimeVoicesAllowed() && loadRealtimePrefs().tools;
export const liveCameraAllowed = (): boolean => realtimeVoicesAllowed() && loadRealtimePrefs().camera;
/** Why a realtime cloud voice may not connect now, in his words, or null. */
export function realtimeVoicesBlockedReason(): string | null {
  if (loadCloudPrefs().zeroEgress) return 'Zero-egress is on, so nothing leaves this Mac: a cloud voice does not connect.';
  if (!loadRealtimePrefs().voices) return 'Turn on Realtime cloud voices under Abilities › Controls to start a Gemini Live or Grok session.';
  return null;
}
/** v6.8.8.10 s3 (Gate B): the tool names a realtime session's consent carries, as his switches say now (the adapter declares
 *  no more than these). `camera`: whether the provider can be sent a snapshot (Gemini Live 1 only). */
export function realtimeConsentTools(o: { camera: boolean }): string[] {
  if (!realtimeVoicesAllowed()) return [];
  const p = loadRealtimePrefs();
  return [...(p.tools ? REALTIME_TOOL_NAMES.filter(n => n !== 'look_camera') : []), ...(p.camera && o.camera ? ['look_camera'] : [])];
}
