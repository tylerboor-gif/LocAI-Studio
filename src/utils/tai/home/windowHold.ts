// ── home/windowHold.ts (v6.8.8.13 session 3, Gate A2) — this LocAI window has TIA ──
//
// TIA has one mind: in an open LocAI window, or in TIA Home when none is open (scripts/tai-home/service.mjs decides). main.tsx claims her
// before anything of the page is drawn, and the launcher answers once TIA Home has ended, so the two never run together. While the page
// is open it says so every HOLD_EVERY_MS and whenever it comes back into view; as it closes it lets go, and TIA Home starts a little later.
// A launcher that does not answer, or is older, keeps no window from working: she runs here, as she always has.
const HEADERS = { 'X-LocAI-Client': 'locai-app', 'Content-Type': 'application/json' };
export const HOLD_EVERY_MS = 20_000;
/** Longer than the launcher ever takes to end TIA Home (END_WITHIN_MS there), so an answer is waited for, not guessed. */
export const CLAIM_WITHIN_MS = 10_000;
export interface HomeStatus { mode: 'auto' | 'off'; startsHere: boolean; holder: 'window' | 'home' | 'none'; windows: number;
  home: { state: string; pid: number | null; startsInMs?: number | null; awake?: boolean; bootMs?: number; memoryMb?: number }; last: { at: number; code: string; why: string } | null }

/** This window's name. One that let go is done with its name (a claim still on its way would count after it), so a page the browser brings
 *  back from its cache takes a new one. */
const newId = () => `window-${(globalThis.crypto?.randomUUID?.() ?? Math.random().toString(36).slice(2).padEnd(12, '0')).slice(0, 48)}`;
let id = newId();
let held = false, timer: ReturnType<typeof setInterval> | null = null;
const post = (op: string, body: unknown, init: RequestInit = {}) => fetch(`/launcher/tai/home/${op}`, { method: 'POST', headers: HEADERS, body: JSON.stringify(body), ...init });

async function claim(withinMs: number): Promise<boolean> {
  try { const r = await post('claim', { id }, { signal: AbortSignal.timeout(withinMs) }); return r.ok && (await r.json() as { granted?: boolean }).granted === true; }
  catch { return false; }
}
/** Claims her for this window and keeps the claim while the page is open. Resolves once TIA Home has ended (or the launcher says nothing). */
export async function holdTia(o: { withinMs?: number; everyMs?: number } = {}): Promise<boolean> {
  if (!timer) {
    // Before the first claim is answered: a page closed or reloaded meanwhile must let go too, or its claim would stand for minutes.
    const again = () => { void claim(CLAIM_WITHIN_MS).then(ok => { held = ok; }); };
    timer = setInterval(again, o.everyMs ?? HOLD_EVERY_MS);
    globalThis.addEventListener?.('pagehide', () => { held = false; void post('release', { id }, { keepalive: true }).catch(() => undefined); });
    globalThis.addEventListener?.('pageshow', e => { if ((e as PageTransitionEvent).persisted) { id = newId(); again(); } });   // back from the browser's cache
    if (typeof document !== 'undefined') { document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') again(); }); document.addEventListener('resume', again); }
  }
  held = await claim(o.withinMs ?? CLAIM_WITHIN_MS);
  return held;
}
export const windowHoldsTia = (): boolean => held;
export async function homeStatus(): Promise<HomeStatus | null> { try { const r = await fetch('/launcher/tai/home/status', { headers: HEADERS }); return r.ok ? await r.json() as HomeStatus : null; } catch { return null; } }
export async function setHomeMode(mode: 'auto' | 'off'): Promise<HomeStatus | null> { try { const r = await post('mode', { mode }); return r.ok ? await r.json() as HomeStatus : null; } catch { return null; } }
