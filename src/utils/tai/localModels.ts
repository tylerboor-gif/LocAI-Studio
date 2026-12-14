// ── src/utils/tai/localModels.ts (v6.8.8.9 session 1, Gate A) — the local models LocAI can seat, as the page reads them ──
// The one profile file (scripts/local-models.json) is read by the Qwen worker, the launcher's service and here; there is
// no second copy. The page accepts a worker's identity only when it equals a profile: its id, runtime, runtime version and
// context, with a config hash of the worker's form (the SHA-256 of the model folder's config.json).
import localModels from '../../../scripts/local-models.json';

export type LocalModelProfile = {
  key: string; id: string; label: string; modelFolder: string; python: string; runtime: string; runtimeVersion: string;
  config: Record<string, string | number | boolean>; contextTokens: number; maxOutputTokens: number; thinking: boolean;
  pictures: boolean; memoryGb: number; sampling: { temperature: number; topP: number }; toolParser: string;
};
export type LocalModelIdentity = { id: string; runtime: string; runtimeVersion: string; configSha256: string; fixture: boolean; contextTokens: number; profile?: string };

export const LOCAL_MODEL_PROFILES: readonly LocalModelProfile[] = Object.freeze(localModels.profiles as LocalModelProfile[]);
export const DEFAULT_LOCAL_MODEL: LocalModelProfile = LOCAL_MODEL_PROFILES.find(p => p.key === localModels.default) ?? LOCAL_MODEL_PROFILES[0];

/** The profile a worker identity equals (id, runtime, version and context), with a config hash of today's form and not a
 *  fixture; null for anything else. */
export function profileOfIdentity(value: unknown, profiles: readonly LocalModelProfile[] = LOCAL_MODEL_PROFILES): LocalModelProfile | null {
  if (!value || typeof value !== 'object') return null;
  const i = value as Partial<LocalModelIdentity>;
  if (i.fixture !== false || typeof i.configSha256 !== 'string' || !/^[a-f0-9]{64}$/.test(i.configSha256)) return null;
  return profiles.find(p => i.id === p.id && i.runtime === p.runtime && i.runtimeVersion === p.runtimeVersion && i.contextTokens === p.contextTokens) ?? null;
}
