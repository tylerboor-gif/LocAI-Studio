/** v6.8.6.1 Gate B/D — the owner's minutes settings (TAI settings › Listening & minutes). Kept locally like voicePrefs;
 *  storage failures degrade to the defaults and never throw. */
import { DEFAULT_TRANSCRIPT_RETENTION_DAYS, TRANSCRIPT_RETENTION_DAYS, type TranscriptRetentionDays } from '../library/taiLibrary';

const KEY = 'locai:tai:minutes:v1';
export interface MinutesPrefs {
  /** The LocAI Project new minutes are saved to (created if missing). */
  project: string;
  /** "Keep raw meeting transcripts for" (days; 0 = forever). Only raw transcripts in TAI's storage expire. */
  transcriptRetentionDays: TranscriptRetentionDays;
  /** "Polish minutes with Apple Cloud" — offered only when the Apple Cloud lane works from LocAI Senses. */
  polishWithAppleCloud: boolean;
  /** "Also send new minutes to Apple Notes automatically" (needs the owner's "TAI Save to Notes" shortcut). */
  autoSendToNotes: boolean;
  /** Rolling summary interval in minutes of transcript. */
  rollingIntervalMin: number;
  /** Maximum scribing duration in hours (default 3, at most 4). */
  maxHours: number;
}
export const MINUTES_DEFAULTS: Readonly<MinutesPrefs> = Object.freeze({ project: 'Meetings', transcriptRetentionDays: DEFAULT_TRANSCRIPT_RETENTION_DAYS, polishWithAppleCloud: true, autoSendToNotes: false, rollingIntervalMin: 5, maxHours: 3 });
export const ROLLING_INTERVAL_CHOICES = [1, 2, 5, 10] as const;
export const MAX_HOURS_CHOICES = [1, 2, 3, 4] as const;

const listeners = new Set<() => void>();
let cache: MinutesPrefs | null = null;
function normalize(v: Partial<MinutesPrefs>): MinutesPrefs {
  const d = MINUTES_DEFAULTS;
  return {
    project: typeof v.project === 'string' && v.project.trim() && v.project.length <= 80 ? v.project.trim() : d.project,
    transcriptRetentionDays: (TRANSCRIPT_RETENTION_DAYS as readonly number[]).includes(v.transcriptRetentionDays as number) ? v.transcriptRetentionDays as TranscriptRetentionDays : d.transcriptRetentionDays,
    polishWithAppleCloud: typeof v.polishWithAppleCloud === 'boolean' ? v.polishWithAppleCloud : d.polishWithAppleCloud,
    autoSendToNotes: v.autoSendToNotes === true,
    rollingIntervalMin: (ROLLING_INTERVAL_CHOICES as readonly number[]).includes(v.rollingIntervalMin as number) ? v.rollingIntervalMin as number : d.rollingIntervalMin,
    maxHours: (MAX_HOURS_CHOICES as readonly number[]).includes(v.maxHours as number) ? v.maxHours as number : d.maxHours,
  };
}
export function loadMinutesPrefs(): MinutesPrefs {
  if (cache) return cache;
  let v: Partial<MinutesPrefs> = {};
  try { const raw = JSON.parse(globalThis.localStorage?.getItem(KEY) ?? '{}'); if (raw && typeof raw === 'object') v = raw; } catch { v = {}; }
  return (cache = normalize(v));
}
export function saveMinutesPrefs(patch: Partial<MinutesPrefs>): MinutesPrefs {
  cache = normalize({ ...loadMinutesPrefs(), ...patch });
  try { globalThis.localStorage?.setItem(KEY, JSON.stringify(cache)); } catch { /* private mode: kept for this page */ }
  for (const f of listeners) f();
  return cache;
}
export const subscribeMinutesPrefs = (f: () => void) => { listeners.add(f); return () => { listeners.delete(f); }; };
export function resetMinutesPrefsForTests() { cache = null; try { globalThis.localStorage?.removeItem(KEY); } catch { /* none */ } }
/** Human text for the retention setting ("30 days", "Forever"). */
export const retentionLabel = (days: number) => (days > 0 ? `${days} days` : 'Forever');
