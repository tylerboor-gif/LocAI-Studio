// ── prefsStore.ts (v6.8.7.3 D3) — the one place TAI's preferences are read and written ──
// TAI's `locai:tai:*` preferences live on the Mac (the launcher's store under .locai/tai/), not in the browser, so
// clearing site data loses no setting. Reads are synchronous from a copy held in memory; a write updates the copy and
// is sent to the Mac. Until the Mac-side copy has loaded (or when no launcher answers), the browser's own copy is read,
// which the one-time import leaves untouched as a fallback. Choices only: never content.
type Backing = { get(key: string): string | null; set(key: string, value: string | null): void };

const browser: Backing = {
  // Storage errors are not swallowed here: each preference module decides what an unreadable store means (the cloud
  // settings fail closed on one).
  get(key) { return globalThis.localStorage?.getItem(key) ?? null; },
  set(key, value) { if (value == null) globalThis.localStorage?.removeItem(key); else globalThis.localStorage?.setItem(key, value); },
};
let mac: Map<string, string> | null = null;
let push: ((key: string, value: string | null) => void) | null = null;
const listeners = new Set<(key: string) => void>();

/** Read one preference. The Mac-side copy once loaded; before that, the browser's copy. */
export function taiPrefGet(key: string): string | null {
  if (mac) return mac.has(key) ? mac.get(key)! : null;
  return browser.get(key);
}
/** Write one preference (null removes it). Goes to the Mac when its store is attached; otherwise to the browser. */
export function taiPrefSet(key: string, value: string | null): void {
  if (mac) { if (value == null) mac.delete(key); else mac.set(key, value); push?.(key, value); }
  else browser.set(key, value);
  for (const f of listeners) f(key);
}
export const subscribeTaiPrefs = (f: (key: string) => void) => { listeners.add(f); return () => { listeners.delete(f); }; };

/** Attach the Mac-side store: `values` is everything it holds; `write` sends one change to it. From here on the
 *  browser's copy is neither read nor written. */
export function attachMacPrefs(values: Record<string, string>, write: (key: string, value: string | null) => void): void {
  mac = new Map(Object.entries(values)); push = write;
  for (const f of listeners) f('*');
}
export const macPrefsAttached = () => mac != null;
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
