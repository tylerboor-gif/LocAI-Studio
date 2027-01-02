// ── src/utils/tai/localModels.ts (v6.8.8.9 session 1, Gate A) — the local models LocAI can seat, as the page reads them ──
// The one profile file (scripts/local-models.json) is read by the Qwen worker, the launcher's service and here; there is
// no second copy. The page accepts a worker's identity only when it equals a profile: its id, runtime, runtime version and
// context, with a config hash of the worker's form (the SHA-256 of the model folder's config.json).
import localModels from '../../../scripts/local-models.json';
import { taiPrefGet, taiPrefSet } from './prefsStore';

export type LocalModelProfile = {
  key: string; id: string; label: string; /** v6.8.8.9 s5 (0.3): the short name the seat shows and says ("Qwen", "Gemma") */ name?: string; modelFolder: string; python: string; runtime: string; runtimeVersion: string;
  config: Record<string, string | number | boolean>; contextTokens: number | null; maxOutputTokens: number | null; thinking: boolean;
  pictures: boolean; memoryGb: number | null; /** v6.8.8.9 s5 (0.6): the prefix cache's ceiling in GiB (mlx-vlm's unit). */ prefixCacheMaxGiB?: number; sampling: { temperature: number; topP: number; /** v6.8.8.9 s6 (0b.2): null (or absent): no top_k is sent */ topK?: number | null }; toolParser: string; /** v6.9.1 s1 (0.3): what one picture costs the model (the worker reads it): Qwen3-VL's arithmetic, or the most soft tokens its processor gives a picture. */ imageTokens?: 'qwen3-vl' | number;
  /** v6.8.8.9 s6 (0b.3): the settings `replay-qwen-sampling` measures for this profile, in order. */ measure?: { sampling: Array<{ temperature: number; topP: number; topK: number | null }> };
  /** v6.8.8.9 s4 (G1): null where the model's own config does not state it (the worker reads the context from config.json
   *  within LocAI's ceiling; the output limit is the ceiling). */
  /** v6.8.8.9 s4 (S3): the local model's accent in the selector and the side rail (brainAccent.ts). */ tint: string;
};
export type LocalModelIdentity = { id: string; runtime: string; runtimeVersion: string; configSha256: string; fixture: boolean; contextTokens: number; profile?: string };

export const LOCAL_MODEL_PROFILES: readonly LocalModelProfile[] = Object.freeze(localModels.profiles as LocalModelProfile[]);
export const DEFAULT_LOCAL_MODEL: LocalModelProfile = LOCAL_MODEL_PROFILES.find(p => p.key === localModels.default) ?? LOCAL_MODEL_PROFILES[0];
/** v6.8.8.9 s4 (G1): LocAI's ceilings for a profile that leaves its context or output limit empty. */
export const LOCAL_CEILINGS: Readonly<{ contextTokens: number; maxOutputTokens: number }> = Object.freeze({ contextTokens: 16384, maxOutputTokens: 768, ...((localModels as { ceilings?: { contextTokens: number; maxOutputTokens: number } }).ceilings ?? {}) });
export const contextOf = (p: LocalModelProfile): number => p.contextTokens ?? LOCAL_CEILINGS.contextTokens;
export const outputLimitOf = (p: LocalModelProfile): number => p.maxOutputTokens ?? LOCAL_CEILINGS.maxOutputTokens;
export const localModelOf = (key: string | null | undefined): LocalModelProfile | null => LOCAL_MODEL_PROFILES.find(p => p.key === key) ?? null;

/* v6.8.8.9 s4 (Gate G2). Cause: the Deep brain setting held one local value, `qwen`, so his choice could not pick a model.
   The setting (DEEP_BRAIN_KEY) now names a local profile by its key; his stored `qwen` reads as Qwen's profile. While Apple's
   cloud holds the seat, the last local model he chose is kept (LOCAL_MODEL_KEY) for any turn a model on this Mac answers. */
export const DEEP_BRAIN_KEY = 'locai:tai:deep-brain:v1';
export const LOCAL_MODEL_KEY = 'locai:tai:local-model:v1';
/** The value stored before profiles had keys. */
export const LEGACY_LOCAL_VALUE = 'qwen';
export const LEGACY_LOCAL_KEY = 'qwen3.5-4b';
// v6.8.8.13 s3 (Gate A1): through prefsStore.ts, so TIA Home reads the choice he made in a window (localStorage was the browser's alone).
/** A stored Deep brain value as a local profile's key, or null when it names none. Pure. */
export const localKeyOfStored = (v: string | null | undefined): string | null => (v === LEGACY_LOCAL_VALUE ? (localModelOf(LEGACY_LOCAL_KEY) ? LEGACY_LOCAL_KEY : DEFAULT_LOCAL_MODEL.key) : localModelOf(v) ? v! : null);
/** The local model his setting names now (else the last he chose, else the default). */
export function localModelKeyNow(): string {
  let v: string | null = null, last: string | null = null;
  try { v = taiPrefGet(DEEP_BRAIN_KEY); last = taiPrefGet(LOCAL_MODEL_KEY); } catch { /* the default */ }
  return localKeyOfStored(v) ?? localKeyOfStored(last) ?? DEFAULT_LOCAL_MODEL.key;
}
/** The profile of the local model in (or for) the seat. */
export const seatedLocalModel = (): LocalModelProfile => localModelOf(localModelKeyNow()) ?? DEFAULT_LOCAL_MODEL;
/** v6.8.8.9 s5 (0.3): the short name of a profile (its `name`, else its label). */
export const nameOf = (p: LocalModelProfile): string => p.name || p.label;
/** The seat's short name now: the local model in (or for) the seat. */
export const seatedName = (): string => nameOf(seatedLocalModel());
/** A stored turn's local model by its key (a record with none is Qwen's: only Qwen existed). */
export const localNameOfKey = (key: string | null | undefined): string => { const p = localModelOf(key) ?? (key == null || key === LEGACY_LOCAL_VALUE ? localModelOf(LEGACY_LOCAL_KEY) : null); return p ? nameOf(p) : String(key); };
/** Remember his local choice (deepSeat.ts saveDeepBrain writes the setting itself). */
export function rememberLocalModel(key: string): void { try { if (localModelOf(key)) taiPrefSet(LOCAL_MODEL_KEY, key); } catch { /* the earlier one stands */ } }
/** A stored turn's model name for a local model: its profile's label (a turn stored as `qwen` reads as Qwen's). Pure. */
export const localLabelOf = (idOrKey: string | null | undefined): string | null => {
  const p = LOCAL_MODEL_PROFILES.find(x => x.id === idOrKey || x.key === idOrKey) ?? (idOrKey === LEGACY_LOCAL_VALUE ? localModelOf(LEGACY_LOCAL_KEY) : null);
  return p?.label ?? null;
};

/** The profile a worker identity equals (id, runtime, version and context), with a config hash of today's form and not a
 *  fixture; null for anything else. */
export function profileOfIdentity(value: unknown, profiles: readonly LocalModelProfile[] = LOCAL_MODEL_PROFILES): LocalModelProfile | null {
  if (!value || typeof value !== 'object') return null;
  const i = value as Partial<LocalModelIdentity>;
  if (i.fixture !== false || typeof i.configSha256 !== 'string' || !/^[a-f0-9]{64}$/.test(i.configSha256)) return null;
  // G1: a profile that leaves its context empty accepts the context the worker read from the model's config (within the ceiling).
  return profiles.find(p => i.id === p.id && i.runtime === p.runtime && i.runtimeVersion === p.runtimeVersion
    && (p.contextTokens != null ? i.contextTokens === p.contextTokens : Number.isInteger(i.contextTokens) && i.contextTokens! > 0 && i.contextTokens! <= LOCAL_CEILINGS.contextTokens)) ?? null;
}

/* v6.8.8.9 s5 (0.2). Cause (12-17: two starts were "The microphone didn't start" and nothing said why): the launcher held the
   reason and cleared it at the next stop, the worker's own text was dropped, and only a readiness line under "Qwen" showed it.
   The launcher now keeps the last failed start per profile; this is its one line, used by the conversation, the Deep brain
   selector (under that model's choice, until she next starts), the Diagnostics card and the export. Pure. */
export type LocalFailedStart = { profile: string; label?: string; code: string; step: string; message: string; secondsIn?: number; at?: number; lines?: string[]; room?: Record<string, unknown> };
const STEP_WORDS: Record<string, string> = { check: 'checking her files', start: 'starting her process', load: 'loading', 'self-check': 'her first check', probes: 'checking what she supports' };
export function localFailureLine(f: Pick<LocalFailedStart, 'profile' | 'label' | 'step' | 'message' | 'secondsIn' | 'code'>): string {
  const label = f.label || localModelOf(f.profile)?.label || f.profile || 'The local model';
  const when = `${STEP_WORDS[f.step] ?? f.step}${Number.isFinite(f.secondsIn) && (f.secondsIn as number) > 0 ? `, ${f.secondsIn} s in` : ''}`;
  return `${label} did not start (${when}): ${String(f.message ?? '').replace(/\s+/g, ' ').trim().slice(0, 220) || 'no reason was given'}`;
}
/** A launcher status's failed start for a profile, checked field by field (else null). */
export function failedStartOf(status: unknown, key: string): LocalFailedStart | null {
  const v = (status as { failedStarts?: Record<string, unknown> } | null)?.failedStarts?.[key] as Record<string, unknown> | undefined;
  if (!v || typeof v.code !== 'string' || typeof v.step !== 'string') return null;
  return { profile: key, label: typeof v.label === 'string' ? v.label : undefined, code: v.code, step: v.step, message: typeof v.message === 'string' ? v.message : '', ...(Number.isFinite(v.secondsIn) ? { secondsIn: v.secondsIn as number } : {}), ...(Number.isFinite(v.at) ? { at: v.at as number } : {}),
    lines: Array.isArray(v.lines) ? (v.lines as unknown[]).filter((l): l is string => typeof l === 'string').slice(-20) : [], ...(v.room && typeof v.room === 'object' ? { room: v.room as Record<string, unknown> } : {}) };
}
/* The last start's line per profile, as this page saw it (a failure, or the room it needed), for the selector and the
   conversation's first line. Kept in memory: the launcher's status is the record. */
const startLines = new Map<string, { line: string; failed: boolean; at: number }>();
const startListeners = new Set<() => void>();
let startRevision = 0;
export function noteLocalStart(key: string, v: { line: string; failed: boolean } | null): void {
  if (v) startLines.set(key, { ...v, at: Date.now() }); else startLines.delete(key);
  startRevision++; for (const f of [...startListeners]) f();
}
export const localStartLineOf = (key: string): { line: string; failed: boolean; at: number } | null => startLines.get(key) ?? null;
export const subscribeLocalStart = (f: () => void) => { startListeners.add(f); return () => { startListeners.delete(f); }; };
export const localStartRevision = () => startRevision;

/** v6.8.8.9 s5 (0.4): the local model a turn record belongs to (as the launcher's store reads it: scripts/tai-store/
 *  telemetry.mjs localKeyOf): its `localModel`; a local-seat turn with no key is Qwen's; null for any other turn. Pure. */
export function localKeyOfRecord(r: { localModel?: unknown; answeredBy?: unknown; mode?: unknown; qwen?: unknown; route?: { deepBrain?: unknown } | null }): string | null {
  if (typeof r.localModel === 'string' && /^[a-z0-9][a-z0-9._-]{0,40}$/.test(r.localModel)) return r.localModel;   // as the store reads it
  const local = r.answeredBy === 'qwen' || r.answeredBy === 'apple-then-qwen', db = r.route?.deepBrain;
  return local && (db == null || db === 'qwen') && r.mode !== 'apple-intelligence' && r.qwen ? LEGACY_LOCAL_KEY : null;
}
