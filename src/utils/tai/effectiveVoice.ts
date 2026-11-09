// ── effectiveVoice.ts (v6.8.6.5 Checkpoint B fix) — the ONE place TAI's voice is decided ─────────────────────────────
//
// Before: keep-ready and readiness read the saved choice (`voiceIds[mode]`). On a fresh start nothing is saved: the default
// (Paul) was applied only after the voice list loaded, and that list loaded only when the dropdown opened (or when LocAI
// Voice was running). So Pocket was never prepared, the composer said "Voice unavailable", and the first reply fell to Apple.
//
// Now: saved choice → else the Pocket manifest's default voice → else the first installed Pocket voice. Keep-ready, readiness,
// the composer, session start and speech all read this. Pocket's own roster (the launcher reads the owner's manifest) is
// loaded at startup and does not wait for LocAI Voice, so it is known before anything needs it.
import { usableVoiceId } from './ttsPrefs';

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

/** Where the effective voice came from. `system-default`: the owner chose "System default" after TAI's default had been applied (respected);
 *  `none`: no voice could be resolved (no saved choice and Pocket's roster is unknown or has nothing installed). */
export type VoiceSource = 'saved' | 'manifest-default' | 'first-installed' | 'system-default' | 'none';

/** The voice TAI uses for a mode, and why. `systemDefaultChosen`: the owner picked "System default" after the default had been applied. */
export function resolveEffectiveVoiceDetailed(o: { saved?: string | null; systemDefaultChosen?: boolean; roster?: PocketRoster | null }): { voiceId: string | null; source: VoiceSource } {
  // v6.8.6.6 Gate 5d: a saved Qwen3-TTS voice (removed) is no saved choice: the manifest default speaks.
  const saved = o.saved ? usableVoiceId(o.saved) : null;
  if (saved) return { voiceId: saved, source: 'saved' };
  if (o.systemDefaultChosen) return { voiceId: null, source: 'system-default' };
  const installed = (o.roster?.voices ?? []).filter(v => v.installed);
  const def = o.roster?.defaultVoice;
  if (def && installed.some(v => v.id === def)) return { voiceId: def, source: 'manifest-default' };
  return installed[0] ? { voiceId: installed[0].id, source: 'first-installed' } : { voiceId: null, source: 'none' };
}
export const resolveEffectiveVoice = (o: Parameters<typeof resolveEffectiveVoiceDetailed>[0]): string | null => resolveEffectiveVoiceDetailed(o).voiceId;

/** The composer's voice list: the full discovery when it has arrived, else (or when it failed, e.g. LocAI Voice not running yet)
 *  Pocket's own installed voices, so an installed voice never reads as unavailable. */
export function composerVoices<T extends { id: string; label: string; engine?: 'apple' | 'qwen' | 'pocket'; quality?: string; locale?: string }>(full: T[] | undefined, roster: PocketRoster | null | undefined): T[] | undefined {
  if (full) return full;
  const pocket = (roster?.voices ?? []).filter(v => v.installed);
  return pocket.length ? pocket.map(v => ({ id: v.id, label: v.label, engine: 'pocket' as const, quality: v.nonCommercial ? 'non-commercial' : 'pocket', ...(v.source ? { locale: v.source } : {}) }) as unknown as T) : undefined;
}
