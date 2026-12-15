// ── src/utils/tai/localModels.ts (v6.8.8.9 session 1, Gate A) — the local models LocAI can seat, as the page reads them ──
// The one profile file (scripts/local-models.json) is read by the Qwen worker, the launcher's service and here; there is
// no second copy. The page accepts a worker's identity only when it equals a profile: its id, runtime, runtime version and
// context, with a config hash of the worker's form (the SHA-256 of the model folder's config.json).
import localModels from '../../../scripts/local-models.json';

export type LocalModelProfile = {
  key: string; id: string; label: string; modelFolder: string; python: string; runtime: string; runtimeVersion: string;
  config: Record<string, string | number | boolean>; contextTokens: number | null; maxOutputTokens: number | null; thinking: boolean;
  pictures: boolean; memoryGb: number | null; sampling: { temperature: number; topP: number }; toolParser: string;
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
const store = (): Storage | null => { try { return globalThis.localStorage ?? null; } catch { return null; } };
/** A stored Deep brain value as a local profile's key, or null when it names none. Pure. */
export const localKeyOfStored = (v: string | null | undefined): string | null => (v === LEGACY_LOCAL_VALUE ? (localModelOf(LEGACY_LOCAL_KEY) ? LEGACY_LOCAL_KEY : DEFAULT_LOCAL_MODEL.key) : localModelOf(v) ? v! : null);
/** The local model his setting names now (else the last he chose, else the default). */
export function localModelKeyNow(): string {
  let v: string | null = null, last: string | null = null;
  try { v = store()?.getItem(DEEP_BRAIN_KEY) ?? null; last = store()?.getItem(LOCAL_MODEL_KEY) ?? null; } catch { /* the default */ }
  return localKeyOfStored(v) ?? localKeyOfStored(last) ?? DEFAULT_LOCAL_MODEL.key;
}
/** The profile of the local model in (or for) the seat. */
export const seatedLocalModel = (): LocalModelProfile => localModelOf(localModelKeyNow()) ?? DEFAULT_LOCAL_MODEL;
/** Remember his local choice (deepSeat.ts saveDeepBrain writes the setting itself). */
export function rememberLocalModel(key: string): void { try { if (localModelOf(key)) store()?.setItem(LOCAL_MODEL_KEY, key); } catch { /* the earlier one stands */ } }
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
