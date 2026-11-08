// ── effectiveVoice.ts (v6.8.6.5 Checkpoint B fix) — the ONE place TAI's voice is decided ─────────────────────────────
//
// Before: keep-ready and readiness read the saved choice (`voiceIds[mode]`). On a fresh start nothing is saved: the default
// (Paul) was applied only after the voice list loaded, and that list loaded only when the dropdown opened (or when LocAI
// Voice was running). So Pocket was never prepared, the composer said "Voice unavailable", and the first reply fell to Apple.
//
// Now: saved choice → else the Pocket manifest's default voice → else the first installed Pocket voice. Keep-ready, readiness,
// the composer, session start and speech all read this. Pocket's own roster (the launcher reads the owner's manifest) is
// loaded at startup and does not wait for LocAI Voice, so it is known before anything needs it.
import { usableVoiceId, isQwenVoice, qwenRetired } from './ttsPrefs';

export interface PocketRosterVoice { id: string; label: string; installed: boolean; nonCommercial?: boolean; source?: string }
export interface PocketRoster { defaultVoice: string | null; voices: PocketRosterVoice[] }

/** Read Pocket's roster from the launcher. null when Pocket is not set up or the launcher does not answer. Never throws. */
export async function fetchPocketRoster(fetchImpl: typeof fetch = (...a) => fetch(...a)): Promise<PocketRoster | null> {
  try {
    const r = await fetchImpl('/launcher/tai/pocket/voices', { headers: { 'X-LocAI-Client': 'locai-app' } });
    if (!r.ok) return null;
    const b = await r.json() as { ok?: boolean; defaultVoice?: unknown; voices?: Array<{ id?: unknown; name?: unknown; installed?: unknown; nonCommercial?: unknown; source?: unknown }> };
    if (b.ok === false || !Array.isArray(b.voices)) return null;
    const voices = b.voices.filter(v => typeof v?.id === 'string').map(v => ({ id: v.id as string, label: typeof v.name === 'string' ? v.name : String(v.id), installed: v.installed === true,
      ...(v.nonCommercial === true ? { nonCommercial: true } : {}), ...(typeof v.source === 'string' ? { source: v.source } : {}) }));
    return { defaultVoice: typeof b.defaultVoice === 'string' ? b.defaultVoice : null, voices };
  } catch { return null; }
}

/** The voice TAI uses for a mode. `systemDefaultChosen`: the owner picked "System default" after the default had been applied. */
export function resolveEffectiveVoice(o: { saved?: string | null; systemDefaultChosen?: boolean; roster?: PocketRoster | null }): string | null {
  const saved = o.saved ? String(usableVoiceId(o.saved)) : null;
  if (saved && !(qwenRetired() && isQwenVoice(saved))) return saved;
  if (o.systemDefaultChosen) return null;
  const installed = (o.roster?.voices ?? []).filter(v => v.installed);
  const def = o.roster?.defaultVoice;
  if (def && installed.some(v => v.id === def)) return def;
  return installed[0]?.id ?? null;
}

/** The composer's voice list: the full discovery when it has arrived, else (or when it failed, e.g. LocAI Voice not running yet)
 *  Pocket's own installed voices, so an installed voice never reads as unavailable. */
export function composerVoices<T extends { id: string; label: string; engine?: 'apple' | 'qwen' | 'pocket'; quality?: string; locale?: string }>(full: T[] | undefined, roster: PocketRoster | null | undefined): T[] | undefined {
  if (full) return full;
  const pocket = (roster?.voices ?? []).filter(v => v.installed);
  return pocket.length ? pocket.map(v => ({ id: v.id, label: v.label, engine: 'pocket' as const, quality: v.nonCommercial ? 'non-commercial' : 'pocket', ...(v.source ? { locale: v.source } : {}) }) as unknown as T) : undefined;
}
