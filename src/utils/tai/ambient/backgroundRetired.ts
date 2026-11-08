// ── ambient/backgroundRetired.ts (v6.8.6.5 Gate 1b) — the one-time notice that Background presence was removed ──
// Background presence's saved state was the launcher's `.locai/tai/background/state.json` (authority) and a browser hint
// `locai.tai.alwaysOn` (set whenever the switch was on in this browser). Rendering never reads the launcher (Test Lab makes
// no launcher call on render), so the notice follows the browser hint; `launcherSaysBackgroundPresenceWasOn` reads the old
// file through a read-only route on demand (the knowing-a probe uses it). Nothing here creates a trigger.
type Fetch = typeof fetch;
let fetchImpl: Fetch = (...a) => fetch(...a);
export function setBackgroundRetiredTransportForTests(f: Fetch | null): void { fetchImpl = f ?? ((...a) => fetch(...a)); }

export const BACKGROUND_PRESENCE_RETIRED_NOTICE = 'Background presence was replaced by calendar triggers. Create one under What TAI can do › Automations (for example, 10 minutes before each event).';
const LEGACY_HINT = 'locai.tai.alwaysOn';
/** 'shown' once dismissed; 'off' once the launcher said it was never on (no read again). */
const RESOLVED = 'locai.tai.backgroundPresenceRetired';
const get = (k: string) => { try { return localStorage.getItem(k); } catch { return null; } };
const set = (k: string, v: string | null) => { try { if (v === null) localStorage.removeItem(k); else localStorage.setItem(k, v); } catch { /* a convenience only */ } };

/** Whether to show the notice: the owner had Background presence on in this browser and has not dismissed it. No network. */
export async function backgroundPresenceWasOn(): Promise<boolean> {
  if (get(RESOLVED)) return false;
  return get(LEGACY_HINT) === '1';
}
/** On demand only (never on render): the launcher's saved state, read-only. `null` when the launcher can't say. */
export async function launcherSaysBackgroundPresenceWasOn(): Promise<boolean | null> {
  try {
    const r = await fetchImpl('/launcher/tai/retired/background-presence', { headers: { 'X-LocAI-Client': 'locai-app' } });
    if (!r.ok) return null;
    const body = await r.json().catch(() => ({})) as { wasOn?: unknown };
    return typeof body.wasOn === 'boolean' ? body.wasOn : null;
  } catch { return null; }
}
export function dismissBackgroundPresenceNotice(): void { set(RESOLVED, 'shown'); set(LEGACY_HINT, null); }
