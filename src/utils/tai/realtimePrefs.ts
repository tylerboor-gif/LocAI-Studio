// ── realtimePrefs.ts (v6.8.8.10 session 3, Gates A3 and B1; session 4 Gate 0.5) — his standing switches for cloud voices ──
// [Ty, 12-20: "move the legacy per-session egress walls into standing Controls"; and, his 12-20 ruling for session 4: no
// model names on a switch, and no second camera switch.] Two switches, both off until he turns them on, kept locally
// (choices only, never content), under Abilities › Overview › Spending money and Zero-egress, named for what they allow and
// never for a model, so a realtime adapter added later inherits them without a new row:
//  · voices ("Cloud voice sessions"): a realtime cloud voice (today Gemini Live, Free and Paid, Grok Realtime and GPT Live) may
//    connect when he starts one: his voice goes to its provider under the terms shown on its card, for at most the session
//    limit he picks in the side rail; a Paid session's token bill is Unknown until the provider reports usage and is metered
//    on the top-bar chip against his alert target (Advisory, never a ceiling).
//  · tools ("Tools in cloud voice sessions"): her safe tools may be offered to a realtime voice whose model takes tools
//    (brains/realtimeTools.ts); what a tool reads goes to that provider with the turn, each private source only as the
//    paid brain may see it (What they may see).
// A picture is not a third switch: any cloud brain that takes pictures (the paid brain, a realtime voice whose model takes
// images) reads ONE policy, cloudLookAllowed(): her camera ability on (Camera and screen › Your screen and cameras) and
// What they may see › pictures and looks on. A realtime voice asks for one through its tools, so it needs that switch too.
// Zero-egress overrides all of it (host.ts refuses a cloud voice; the Zero-egress master turns them off and restores them).
// Unreadable or damaged: all off until he saves a choice (fail closed, as cloudPrefs.ts). A "camera" field saved by
// session 3 is ignored.
import { taiPrefGet, taiPrefSet } from './prefsStore';
import { cloudBlockedReason, loadCloudPrefs } from './cloudPrefs';
import { paidMaySee } from './brains/paidSight';
import { capabilityOptedIn, capabilitySwitchOn } from './shortcutPrefs';
import { browserUseAllowed } from './browser/browserUsePrefs';
import { REALTIME_TOOL_NAMES } from '../../../scripts/tai-native/realtime-tools.mjs';

export interface RealtimePrefs { voices: boolean; tools: boolean }
export const REALTIME_PREF_DEFAULTS: Readonly<RealtimePrefs> = Object.freeze({ voices: false, tools: false });
export const REALTIME_PREFS_KEY = 'locai:tai:realtime:v1';
const FIELDS: readonly (keyof RealtimePrefs)[] = ['voices', 'tools'];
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
/** The one picture policy for every cloud brain that takes pictures (s4 Gate 0.5): her camera ability on and What they may
 *  see › pictures and looks on (Zero-egress clears that switch: paidSight.ts setZeroEgress). Pure over storage. */
export const cloudLookAllowed = (): boolean => !loadCloudPrefs().zeroEgress && capabilitySwitchOn('sense.look') && paidMaySee('look');
/** A realtime voice's camera look: one of her tools there, so tools on as well as the one picture policy. */
export const realtimeLookAllowed = (): boolean => realtimeToolsAllowed() && cloudLookAllowed();
/** Why a realtime cloud voice may not connect now, in his words, or null. */
export function realtimeVoicesBlockedReason(): string | null {
  const why = cloudBlockedReason();
  if (why) return `${why.replace(/\.$/, '')}: a cloud voice does not connect.`;
  if (!loadRealtimePrefs().voices) return 'Turn on Cloud voice sessions under Abilities › Overview › Spending money to start this cloud voice session.';
  return null;
}
/** v6.8.8.10 s3 (Gate B), s4 (0.5): the tool names a realtime session's consent carries, as his switches say now (the adapter
 *  declares no more than these). `vision`: whether the profile's models can be sent a picture (a model that takes none is
 *  never offered look_camera, whatever the switches). */
export function realtimeConsentTools(o: { vision: boolean }): string[] {
  if (!realtimeToolsAllowed()) return [];
  return REALTIME_TOOL_NAMES.filter(n => (n !== 'look_camera' || (o.vision && cloudLookAllowed())) && (n !== 'web_errand' || browserUseAllowed())
    && (n !== 'locai_code' || (capabilityOptedIn('locai.code.read') && paidMaySee('locaiCode'))));   // v6.8.8.13 s5 (Gate A)   // s4 (B4)
}
