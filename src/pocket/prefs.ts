// ── pocket/prefs.ts (v6.8.8.14 session 1) — what only this phone is set to: her look here. Nothing of the Mac's is kept. ──
export interface PocketPrefs { sky: 'auto' | 'night' | 'day'; calm: boolean; /** v6.8.8.14 s2: the composer's drops of water */ bloops: boolean; /** his ceiling for one make or ask: dollars; null: he turned it off; undefined: LocAI's own start */ hardStop?: number | null; /** v6.8.8.14 s3 (Gate B): he turned notices on here, so the Mac is kept in step (notices.ts) */ notices?: boolean }
const KEY = 'tia-pocket:look:v1';
export const PREFS: PocketPrefs = { sky: 'auto', calm: false, bloops: true };
export function loadPrefs(): PocketPrefs { try { const v = JSON.parse(localStorage.getItem(KEY) ?? '{}') as Partial<PocketPrefs>; return { sky: v.sky === 'night' || v.sky === 'day' ? v.sky : 'auto', calm: v.calm === true, bloops: v.bloops !== false, ...(v.hardStop === null || (typeof v.hardStop === 'number' && v.hardStop > 0) ? { hardStop: v.hardStop } : {}), ...(v.notices === true ? { notices: true } : {}) }; } catch { return PREFS; } }
export function savePrefs(p: PocketPrefs): void { try { localStorage.setItem(KEY, JSON.stringify(p)); } catch { /* for this visit only */ } }
/** Everything this app put in the browser's small store. */
export function wipePrefs(): void { try { for (const k of Object.keys(localStorage)) if (k.startsWith('tia-pocket:')) localStorage.removeItem(k); } catch { /* there was none */ } }

/** Is this the app he opened from his Home Screen? iOS keeps Safari's storage apart from it, so a key made in Safari would be another phone's. */
export function whereAmI(w: { navigator: { standalone?: boolean; userAgent: string; platform?: string; maxTouchPoints?: number }; matchMedia?: (q: string) => { matches: boolean } }): { standalone: boolean; ios: boolean } {
  const n = w.navigator, ios = /iPhone|iPad|iPod/.test(n.userAgent) || (/Macintosh/.test(n.userAgent) && (n.maxTouchPoints ?? 0) > 1);
  return { standalone: n.standalone === true || w.matchMedia?.('(display-mode: standalone)').matches === true, ios };
}
