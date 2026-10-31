/** v6.8.6 Gate A/D — the owner's approvals for shortcuts in the "TAI" Shortcuts folder, kept locally (names and choices
 *  only, never shortcut contents or output). Every shortcut starts unapproved. Approvals are keyed by exact name, so a
 *  renamed shortcut is a new, unapproved one. Storage failures degrade to "nothing approved", never throw.
 *  The run path (senses/shortcuts.ts `runShortcut`) reads these at the moment of execution: hiding a control is not
 *  the enforcement. */
export type ShortcutApproval = 'ask' | 'free';
export interface KnownShortcut { name: string; approval: ShortcutApproval | null; firstSeenAt: number; lastSeenAt: number; missing: boolean;
  /** v6.8.6.2 — the owner's on/off switch for this shortcut as a TAI capability (absent = on). */
  enabled?: boolean }
export interface ShortcutPrefsDoc { version: 1; shortcuts: KnownShortcut[]; listedAt: number | null; folderMissing: boolean | null;
  /** v6.8.6.2 Gate A — the capability switches (§4.2.1), kept with TAI's existing action approvals (additive; no new
   *  store). `letTaiDecide` (default on) lets the Apple model call read capabilities itself; `capabilitiesOff` lists the
   *  code-declared capability ids the owner switched off. A shortcut's own switch is `enabled` on its row. */
  letTaiDecide?: boolean; capabilitiesOff?: string[] }

const KEY = 'locai:tai:shortcuts:v1';
const MAX = 200;
const listeners = new Set<() => void>();
let memory: ShortcutPrefsDoc | null = null;
let revision = 0;

const empty = (): ShortcutPrefsDoc => ({ version: 1, shortcuts: [], listedAt: null, folderMissing: null });
const valid = (s: unknown): s is KnownShortcut => {
  const k = s as KnownShortcut;
  return !!k && typeof k.name === 'string' && k.name.length >= 1 && k.name.length <= 255 && (k.approval === null || k.approval === 'ask' || k.approval === 'free')
    && Number.isFinite(k.firstSeenAt) && Number.isFinite(k.lastSeenAt) && typeof k.missing === 'boolean';
};

export function loadShortcutPrefs(): ShortcutPrefsDoc {
  if (memory) return memory;
  try {
    const v = JSON.parse(globalThis.localStorage?.getItem(KEY) ?? 'null');
    memory = v && v.version === 1 && Array.isArray(v.shortcuts)
      ? { version: 1, shortcuts: v.shortcuts.filter(valid).slice(0, MAX), listedAt: Number.isFinite(v.listedAt) ? v.listedAt : null, folderMissing: typeof v.folderMissing === 'boolean' ? v.folderMissing : null,
          ...(typeof v.letTaiDecide === 'boolean' ? { letTaiDecide: v.letTaiDecide } : {}),
          ...(Array.isArray(v.capabilitiesOff) ? { capabilitiesOff: v.capabilitiesOff.filter((x: unknown) => typeof x === 'string' && x.length <= 200).slice(0, 200) } : {}) }
      : empty();
  } catch { memory = empty(); }
  return memory;
}
function save(doc: ShortcutPrefsDoc) {
  memory = doc; revision++;
  try { globalThis.localStorage?.setItem(KEY, JSON.stringify(doc)); } catch { /* private mode: kept in memory */ }
  for (const f of listeners) f();
}
export const subscribeShortcutPrefs = (f: () => void) => { listeners.add(f); return () => { listeners.delete(f); }; };
export const shortcutPrefsRevision = () => revision;
/** Tests only. */
export function resetShortcutPrefsForTests() { memory = null; revision++; try { globalThis.localStorage?.removeItem(KEY); } catch { /* none */ } }

/** The owner's approval for this exact name, or null (unapproved, unknown or missing from the folder). */
export function shortcutApproval(name: string): ShortcutApproval | null {
  const k = loadShortcutPrefs().shortcuts.find(s => s.name === name);
  return k && !k.missing ? k.approval : null;
}

/** Record a folder listing: new names are discovered unapproved; names no longer listed are Missing (kept until the
 *  owner removes them or they return). Lane shortcuts are excluded by the caller. */
export function recordShortcutListing(names: readonly string[], folderMissing: boolean, at = Date.now()): ShortcutPrefsDoc {
  const doc = loadShortcutPrefs(), seen = new Set(names);
  const kept = doc.shortcuts.map(s => seen.has(s.name) ? { ...s, missing: false, lastSeenAt: at } : { ...s, missing: true });
  const fresh = names.filter(n => !doc.shortcuts.some(s => s.name === n)).map(name => ({ name, approval: null, firstSeenAt: at, lastSeenAt: at, missing: false }));
  const next: ShortcutPrefsDoc = { ...doc, version: 1, shortcuts: [...kept, ...fresh].slice(0, MAX), listedAt: at, folderMissing };
  save(next);
  return next;
}

export function setShortcutApproval(name: string, approval: ShortcutApproval | null): void {
  const doc = loadShortcutPrefs();
  if (!doc.shortcuts.some(s => s.name === name)) return;
  save({ ...doc, shortcuts: doc.shortcuts.map(s => s.name === name ? { ...s, approval } : s) });
}
export function removeShortcut(name: string): void {
  const doc = loadShortcutPrefs();
  save({ ...doc, shortcuts: doc.shortcuts.filter(s => s.name !== name) });
}

/* ── v6.8.6.2 Gate A — capability switches ── */
/** "Let TAI decide" (default on): the Apple model may call read capabilities itself. Off: its tool list is empty. */
export const letTaiDecide = () => loadShortcutPrefs().letTaiDecide !== false;
export function setLetTaiDecide(on: boolean): void { save({ ...loadShortcutPrefs(), letTaiDecide: on }); }
/** A code-declared capability's switch (absent from the off list = on). */
export const capabilitySwitchOn = (id: string) => !(loadShortcutPrefs().capabilitiesOff ?? []).includes(id);
export function setCapabilitySwitch(id: string, on: boolean): void {
  const doc = loadShortcutPrefs(), off = new Set(doc.capabilitiesOff ?? []);
  if (on) off.delete(id); else off.add(id);
  save({ ...doc, capabilitiesOff: [...off].slice(0, 200) });
}
/** A shortcut's own switch (absent = on). */
export const shortcutSwitchOn = (name: string) => loadShortcutPrefs().shortcuts.find(s => s.name === name)?.enabled !== false;
export function setShortcutSwitch(name: string, on: boolean): void {
  const doc = loadShortcutPrefs();
  if (!doc.shortcuts.some(s => s.name === name)) return;
  save({ ...doc, shortcuts: doc.shortcuts.map(s => s.name === name ? { ...s, enabled: on } : s) });
}
