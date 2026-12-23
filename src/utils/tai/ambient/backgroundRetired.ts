// ── ambient/backgroundRetired.ts (v6.8.6.5 Gate 1b) — the one-time notice that Background presence was removed ──
// Background presence's saved state was the launcher's `.locai/tai/background/state.json` (authority) and a browser hint
// `locai.tai.alwaysOn` (set whenever the switch was on in that browser). The notice shows when EITHER says it was on, so it
// reaches every browser that opens LocAI, not only the one where the switch was last used; each browser shows it until
// that browser dismisses it. The launcher is asked once, read only, when the notice mounts; if it cannot answer, the
// browser hint decides. Nothing here creates a trigger or writes to the launcher.
import { taiPrefGet, taiPrefSet } from '../prefsStore';
type Fetch = typeof fetch;
let fetchImpl: Fetch = (...a) => fetch(...a);
export function setBackgroundRetiredTransportForTests(f: Fetch | null): void { fetchImpl = f ?? ((...a) => fetch(...a)); }

export const BACKGROUND_PRESENCE_RETIRED_NOTICE = 'Background presence was replaced by calendar triggers. Create one under Abilities › Automations & Retention (for example, 10 minutes before each event).';
const LEGACY_HINT = 'locai.tai.alwaysOn';
/** 'shown' once dismissed; 'off' once the launcher said it was never on (no read again). */
const RESOLVED = 'locai.tai.backgroundPresenceRetired';
const get = (k: string) => { try { return taiPrefGet(k); } catch { return null; } };
const set = (k: string, v: string | null) => { try { if (v === null) taiPrefSet(k, null); else taiPrefSet(k, v); } catch { /* a convenience only */ } };

/** Whether to show the notice: Background presence had been on (this browser's hint, or the launcher's saved state) and this
 *  browser has not dismissed it. One read-only launcher call, skipped once dismissed. */
export async function backgroundPresenceWasOn(): Promise<boolean> {
  if (get(RESOLVED)) return false;
  if (get(LEGACY_HINT) === '1') return true;
  return (await launcherSaysBackgroundPresenceWasOn()) === true;
}
/** The launcher's saved state, read-only. `null` when the launcher can't say. */
export async function launcherSaysBackgroundPresenceWasOn(): Promise<boolean | null> {
  try {
    const r = await fetchImpl('/launcher/tai/retired/background-presence', { headers: { 'X-LocAI-Client': 'locai-app' } });
    if (!r.ok) return null;
    const body = await r.json().catch(() => ({})) as { wasOn?: unknown };
    return typeof body.wasOn === 'boolean' ? body.wasOn : null;
  } catch { return null; }
}
export function dismissBackgroundPresenceNotice(): void { set(RESOLVED, 'shown'); set(LEGACY_HINT, null); }
