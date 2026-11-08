// ── ambient/backgroundRetired.ts (v6.8.6.5 Gate 1b) — the one-time notice that Background presence was removed ──
// Background presence's saved state was the launcher's `.locai/tai/background/state.json` (authority) and a browser hint
// `locai.tai.alwaysOn`. Either one saying "on" shows the notice once. The launcher route only reads the old file; it never
// writes or deletes it, and nothing here creates a trigger.
type Fetch = typeof fetch;
let fetchImpl: Fetch = (...a) => fetch(...a);
export function setBackgroundRetiredTransportForTests(f: Fetch | null): void { fetchImpl = f ?? ((...a) => fetch(...a)); }

export const BACKGROUND_PRESENCE_RETIRED_NOTICE = 'Background presence was replaced by calendar triggers. Create one under What TAI can do › Automations (for example, 10 minutes before each event).';
const LEGACY_HINT = 'locai.tai.alwaysOn';
/** 'shown' once dismissed; 'off' once the launcher said it was never on (no read again). */
const RESOLVED = 'locai.tai.backgroundPresenceRetired';
const get = (k: string) => { try { return localStorage.getItem(k); } catch { return null; } };
const set = (k: string, v: string | null) => { try { if (v === null) localStorage.removeItem(k); else localStorage.setItem(k, v); } catch { /* a convenience only */ } };

/** Whether to show the notice: the owner had Background presence on, and has not dismissed the notice yet. */
export async function backgroundPresenceWasOn(): Promise<boolean> {
  if (get(RESOLVED)) return false;
  if (get(LEGACY_HINT) === '1') return true;
  try {
    const r = await fetchImpl('/launcher/tai/retired/background-presence', { headers: { 'X-LocAI-Client': 'locai-app' } });
    if (!r.ok) return false;   // an older launcher, or none: say nothing rather than guess
    const body = await r.json().catch(() => ({})) as { wasOn?: unknown };
    if (body.wasOn === true) return true;
    if (body.wasOn === false) set(RESOLVED, 'off');
    return false;
  } catch { return false; }
}
export function dismissBackgroundPresenceNotice(): void { set(RESOLVED, 'shown'); set(LEGACY_HINT, null); }
