// ── prefsStore.ts (v6.8.7.3 D3) — the one place TAI's preferences are read and written ──
// TAI's `locai:tai:*` preferences live on the Mac (the launcher's store under .locai/tai/), not in the browser, so
// clearing site data loses no setting. Reads are synchronous from a copy held in memory; a write updates the copy and
// is sent to the Mac. Until the Mac-side copy has loaded (or when no launcher answers), the browser's own copy is read,
// which the one-time import leaves untouched as a fallback. Choices only: never content.
import { CLOUD_PREFS_KEY } from '../../../scripts/zero-egress.mjs';
type Backing = { get(key: string): string | null; set(key: string, value: string | null): void };

const browser: Backing = {
  // Storage errors are not swallowed here: each preference module decides what an unreadable store means (the cloud
  // settings fail closed on one).
  get(key) { return globalThis.localStorage?.getItem(key) ?? null; },
  set(key, value) { if (value == null) globalThis.localStorage?.removeItem(key); else globalThis.localStorage?.setItem(key, value); },
};
let mac: Map<string, string> | null = null;
let push: ((key: string, value: string | null) => void) | null = null;
const listeners = new Set<(key: string, elsewhere?: boolean) => void>();

/* v6.8.8.13 s1 (Gate 0.3): the one preference both copies hold, Zero-egress's record. Cause: when the launcher does not answer
   at the start, the page runs on the browser's copy, which stopped being written after the import, so a Zero-egress he
   turned on since then read as off; and a choice the Mac did not take (the launcher away) was lost. So the browser's copy
   follows each change; a change the Mac has not taken is marked, and wins at the next start (macStore.ts); and another
   LocAI window hears of it (a `storage` event). */
const inBothCopies = (key: string) => key === CLOUD_PREFS_KEY;
const NOT_ON_MAC = 'locai:pref-not-on-mac:v1';
function toBrowser(key: string, value: string | null): void {
  browser.set(key, value);
  browser.set(NOT_ON_MAC, JSON.stringify({ [key]: value }));
}
/** What the Mac has not taken yet, by key (null: removed). */
export function prefsNotOnMac(): Record<string, string | null> {
  try { const v = JSON.parse(browser.get(NOT_ON_MAC) ?? '{}') as Record<string, unknown>; return Object.fromEntries(Object.entries(v ?? {}).filter(([k, x]) => inBothCopies(k) && (x === null || typeof x === 'string'))) as Record<string, string | null>; }
  catch { return {}; }
}
/** The Mac took this value: no longer marked, unless he changed it again meanwhile. True when it is settled. */
export function prefOnMac(key: string, value: string | null): boolean {
  const waiting = prefsNotOnMac();
  if (key in waiting && waiting[key] !== value) return false;
  try { browser.set(NOT_ON_MAC, null); } catch { /* sent again at the next start, to the same value */ }
  return true;
}
globalThis.addEventListener?.('storage', (e: Event) => {
  const { key, newValue } = e as StorageEvent;
  if (!key || !inBothCopies(key)) return;
  if (mac) { if (newValue == null) mac.delete(key); else mac.set(key, newValue); }
  for (const f of listeners) f(key, true);
});

/** Read one preference. The Mac-side copy once loaded; before that, the browser's copy. */
export function taiPrefGet(key: string): string | null {
  if (mac) return mac.has(key) ? mac.get(key)! : null;
  return browser.get(key);
}
/** Write one preference (null removes it). Goes to the Mac when its store is attached; otherwise to the browser. */
export function taiPrefSet(key: string, value: string | null): void {
  if (mac) {
    if (value == null) mac.delete(key); else mac.set(key, value);
    if (inBothCopies(key)) { try { toBrowser(key, value); } catch { /* the Mac's copy is the one read */ } }
    push?.(key, value);
  } else if (inBothCopies(key)) toBrowser(key, value);
  else browser.set(key, value);
  for (const f of listeners) f(key);
}
/** `elsewhere`: changed in another LocAI window, not here. */
export const subscribeTaiPrefs = (f: (key: string, elsewhere?: boolean) => void) => { listeners.add(f); return () => { listeners.delete(f); }; };

/** Attach the Mac-side store: `values` is everything it holds; `write` sends one change to it. From here on the
 *  browser's copy is neither read nor written (but for Zero-egress's record, above, which follows the Mac's). */
export function attachMacPrefs(values: Record<string, string>, write: (key: string, value: string | null) => void): void {
  mac = new Map(Object.entries(values)); push = write;
  try { browser.set(CLOUD_PREFS_KEY, values[CLOUD_PREFS_KEY] ?? null); } catch { /* the Mac's copy is the one read */ }
  for (const f of listeners) f('*');
}
export const macPrefsAttached = () => mac != null;
/** v6.8.8.13 s3 (Gate A1): the Mac's copy changed somewhere else (a LocAI window, while TIA Home runs): this copy follows, and its
 *  readers hear of it as of a change made in another window. Nothing is sent back. */
export function taiPrefChangedElsewhere(key: string, value: string | null): void {
  if (!mac || (mac.get(key) ?? null) === value) return;
  if (value == null) mac.delete(key); else mac.set(key, value);
  for (const f of listeners) f(key, true);
}
/** His choices that the page read from localStorage itself until v6.8.8.13 s3 (Deep brain, the local model, its tools and hearing,
 *  which Mac commands are read here). They are preferences like the rest; macStore.ts brings the browser's copy over once. */
export const LATE_CHOICE = /^(?:locai:tai:(?:deep-brain|local-model|qwen-tools|local-tools:[\w.-]+|local-listens:[\w.-]+):v1|locai\.tai\.commandRead(?:Kinds(?:\.v2)?|OnThisMac))$/;   // v6.9.1 s1: and its new key
/** Every `locai:tai:*` and `locai.tai.*` preference the browser holds (for the one-time import). */
export function browserTaiPrefs(): Record<string, string> {
  const out: Record<string, string> = {};
  try {
    const ls = globalThis.localStorage;
    for (let i = 0; i < (ls?.length ?? 0); i++) { const k = ls!.key(i); if (k && /^locai(?:[:.]tai[:.]|:test-lab:tai:)/.test(k)) { const v = ls!.getItem(k); if (v != null) out[k] = v; } }
  } catch { /* unreadable storage imports nothing */ }
  return out;
}
export function detachMacPrefsForTests(): void { mac = null; push = null; }
