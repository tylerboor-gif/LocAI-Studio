/** v6.8.5.1 #57 — the owner's saved look for TAI.
 *  The launcher's versioned file (`.locai/tai/preferences/appearance.json`) is the saved copy; "Save appearance" writes
 *  it and is reported as failed if the launcher does not answer. This browser keeps a copy of the last file it saw, so
 *  TAI comes back with the saved look on launch without contacting anything while Test Lab renders. TAI Tuning →
 *  Appearance reads the file itself and refreshes that copy (for example after site data was cleared or the port
 *  changed). Validation of values happens in the launcher and again in the companion before anything is applied. */
import { taiPrefGet, taiPrefSet } from './prefsStore';
import { launcherGet, launcherPost } from './nativeClient';

export const APPEARANCE_SCHEMA = 'locai-tai-appearance/1';
const CACHE_KEY = 'locai.tai.appearance.v1';
export interface SavedAppearanceDoc {
  schema: typeof APPEARANCE_SCHEMA;
  source: 'none' | 'saved' | 'unreadable';
  savedAt?: number | null; appVersion?: string | null;
  /** Already filtered by the launcher; the companion clamps again before applying. */
  appearance?: Record<string, unknown>;
  dropped?: string[]; hasPrevious: boolean; note?: string;
}

export const readSavedAppearance = () => launcherGet<SavedAppearanceDoc>('/tai/preferences/appearance');
export const saveAppearance = (appearance: Record<string, unknown>, appVersion: string) => launcherPost<SavedAppearanceDoc>('/tai/preferences/appearance', { action: 'save', appearance, appVersion });
export const restorePreviousAppearance = () => launcherPost<SavedAppearanceDoc>('/tai/preferences/appearance', { action: 'restore-previous' });

/** The last saved file this browser saw, or null. Never throws (private windows and blocked storage read as none). */
export function cachedAppearance(): SavedAppearanceDoc | null {
  try {
    const raw = taiPrefGet(CACHE_KEY); if (!raw) return null;
    const doc = JSON.parse(raw) as SavedAppearanceDoc;
    return doc?.schema === APPEARANCE_SCHEMA && doc.source === 'saved' && doc.appearance && typeof doc.appearance === 'object' ? doc : null;
  } catch { return null; }
}
/** Mirrors a saved file into this browser; a missing or unreadable file leaves the copy alone. */
export function cacheAppearance(doc: SavedAppearanceDoc): void {
  if (doc.source !== 'saved' || !doc.appearance) return;
  try { taiPrefSet(CACHE_KEY, JSON.stringify({ schema: doc.schema, source: doc.source, savedAt: doc.savedAt ?? null, appVersion: doc.appVersion ?? null, appearance: doc.appearance, hasPrevious: doc.hasPrevious })); } catch { /* the file remains the saved copy */ }
}
