/** v6.8.6 Gate A/D — the owner's approvals for shortcuts in the "TAI" Shortcuts folder, kept locally (names and choices
 *  only, never shortcut contents or output). Every shortcut starts unapproved. Approvals are keyed by exact name, so a
 *  renamed shortcut is a new, unapproved one. Storage failures degrade to "nothing approved", never throw.
 *  The run path (senses/shortcuts.ts `runShortcut`) reads these at the moment of execution: hiding a control is not
 *  the enforcement. */
import { taiPrefGet, taiPrefSet, subscribeTaiPrefs } from './prefsStore';
export type ShortcutApproval = 'ask' | 'free';
/** v6.8.6.6 Gate 4b: `id` is macOS's stable identifier for the shortcut (when the listing gave one). A different id under the
 *  same name is a different shortcut: its approval is cleared (`replacedAt`). macOS gives LocAI no fingerprint of a
 *  shortcut's definition, so an edit can't be detected.
 *  v6.8.8.7 s5 (F8, Ty 12-08): "Run freely" is offered again as his standing consent for one shortcut, knowing that: the
 *  card says in one line that LocAI cannot see edits. It is bounded by the effect on its tool card: a shortcut that only
 *  looks something up or creates something runs at his word without a question; one that sends, deletes or spends (or has
 *  no card) still asks every time. The consent is the one he gives from this build on (`freelyAt`), bound to the macOS
 *  identity the shortcut had then (`freelyId`): an older "Run freely" reads as approved, and a changed identity loses it. */
export const SHORTCUT_CHANGE_DETECTABLE = false;
export interface KnownShortcut { name: string; approval: ShortcutApproval | null; firstSeenAt: number; lastSeenAt: number; missing: boolean; id?: string; replacedAt?: number;
  /** v6.8.6.2 — the owner's on/off switch for this shortcut as a TAI capability (absent = on). */
  enabled?: boolean;
  /** v6.8.8.7 s5 (F8): when he chose "Run freely" (this build on), and the macOS identity it had then. */
  freelyAt?: number; freelyId?: string | null;
  /** v6.8.6.2 Gate C — the tool card: the owner's three answers (and optional description / verify-with). Absent on
   *  shortcuts approved before v6.8.6.2: their effect is unknown, treated as send (asks every time). */
  card?: ShortcutToolCard }
/** v6.8.6.2 Gate C — what a shortcut takes in, gives back and does to the world, in the owner's words. Never read from
 *  the shortcut itself (its contents are never read). */
export interface ShortcutToolCard {
  input: 'none' | 'text' | 'file' | 'other'; inputFileType?: string;
  output: 'text' | 'file' | 'nothing' | 'not-sure';
  effect: 'read' | 'create' | 'send' | 'delete' | 'spend';
  /** One line, used as the model-facing tool description (≤ 200 characters). */
  description?: string;
  /** Another approved read shortcut that checks this one's result, and the simple expectation it must meet. */
  verifyWith?: { shortcut: string; expect: 'contains-input' | 'equals-input' | 'non-empty' };
  at: number;
}
const CARD_INPUTS = ['none', 'text', 'file', 'other'], CARD_OUTPUTS = ['text', 'file', 'nothing', 'not-sure'], CARD_EFFECTS = ['read', 'create', 'send', 'delete', 'spend'];
export function validToolCard(c: unknown): c is ShortcutToolCard {
  const k = c as ShortcutToolCard;
  return !!k && CARD_INPUTS.includes(k.input) && CARD_OUTPUTS.includes(k.output) && CARD_EFFECTS.includes(k.effect) && Number.isFinite(k.at)
    && (k.description === undefined || (typeof k.description === 'string' && k.description.length <= 200))
    && (k.inputFileType === undefined || (typeof k.inputFileType === 'string' && k.inputFileType.length <= 40))
    && (k.verifyWith === undefined || (typeof k.verifyWith?.shortcut === 'string' && ['contains-input', 'equals-input', 'non-empty'].includes(k.verifyWith.expect)));
}
export interface ShortcutPrefsDoc { version: 1; shortcuts: KnownShortcut[]; listedAt: number | null; folderMissing: boolean | null;
  /** v6.8.6.2 Gate A — the capability switches (§4.2.1), kept with TAI's existing action approvals (additive; no new
   *  store). `letTaiDecide` (default on) lets the Apple model call read capabilities itself; `capabilitiesOff` lists the
   *  code-declared capability ids the owner switched off. A shortcut's own switch is `enabled` on its row. */
  letTaiDecide?: boolean; capabilitiesOff?: string[];
  /** v6.8.8.3 corrective G2: reads Ty set to "Asks first": TIA's model may not call them on her own (stricter only). */
  capabilitiesAsk?: string[];
  /** v6.8.8.7 s4 (H): abilities that act (open an app, the media controls) Ty set to "On her own". */
  capabilitiesFree?: string[];
  /** v6.8.7.5 Gate 8 — capabilities that are off until the owner turns them on (the Hub): the ids switched ON. */
  capabilitiesOn?: string[];
  /** v6.8.6.2 Gate E — capabilities whose verified outcomes the owner does not want remembered. */
  verifiedMemoryOff?: string[];
  /** v6.8.6.2 Gate S R1 (NOTES-01) — whether each reserved shortcut (TAI Save to Notes, TAI Read Note, TAI Cloud, TAI
   *  ChatGPT) was in the TAI folder at the last listing. Absent: not checked yet (shown as such, never as installed). */
  reservedPresent?: Record<string, boolean> }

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
/** A row as stored: an invalid card is dropped (the shortcut falls back to "no card"), never trusted. */
const tidyRow = (k: KnownShortcut): KnownShortcut => (k.card !== undefined && !validToolCard(k.card) ? (({ card: _c, ...rest }) => rest)(k) : k);

export function loadShortcutPrefs(): ShortcutPrefsDoc {
  if (memory) return memory;
  try {
    const v = JSON.parse(taiPrefGet(KEY) ?? 'null');
    memory = v && v.version === 1 && Array.isArray(v.shortcuts)
      ? { version: 1, shortcuts: v.shortcuts.filter(valid).map(tidyRow).slice(0, MAX), listedAt: Number.isFinite(v.listedAt) ? v.listedAt : null, folderMissing: typeof v.folderMissing === 'boolean' ? v.folderMissing : null,
          ...(typeof v.letTaiDecide === 'boolean' ? { letTaiDecide: v.letTaiDecide } : {}),
          ...(Array.isArray(v.capabilitiesOn) ? { capabilitiesOn: v.capabilitiesOn.filter((x: unknown) => typeof x === 'string' && x.length <= 200).slice(0, 200) } : {}),
          ...(Array.isArray(v.capabilitiesOff) ? { capabilitiesOff: v.capabilitiesOff.filter((x: unknown) => typeof x === 'string' && x.length <= 200).slice(0, 200) } : {}),
          ...(Array.isArray(v.capabilitiesAsk) ? { capabilitiesAsk: v.capabilitiesAsk.filter((x: unknown) => typeof x === 'string' && x.length <= 200).slice(0, 200) } : {}),
          ...(Array.isArray(v.capabilitiesFree) ? { capabilitiesFree: v.capabilitiesFree.filter((x: unknown) => typeof x === 'string' && x.length <= 200).slice(0, 200) } : {}),
          ...(v.reservedPresent && typeof v.reservedPresent === 'object' ? { reservedPresent: Object.fromEntries(Object.entries(v.reservedPresent as Record<string, unknown>).filter(([k, x]) => k.length <= 100 && typeof x === 'boolean').slice(0, 10)) as Record<string, boolean> } : {}),
          ...(Array.isArray(v.verifiedMemoryOff) ? { verifiedMemoryOff: v.verifiedMemoryOff.filter((x: unknown) => typeof x === 'string' && x.length <= 200).slice(0, 200) } : {}) }
      : empty();
  } catch { memory = empty(); }
  return memory;
}
function save(doc: ShortcutPrefsDoc) {
  memory = doc; revision++;
  try { taiPrefSet(KEY, JSON.stringify(doc)); } catch { /* private mode: kept in memory */ }
  for (const f of listeners) f();
}
export const subscribeShortcutPrefs = (f: () => void) => { listeners.add(f); return () => { listeners.delete(f); }; };
/* v6.8.8.8 s9 (Y4). Cause: the words to expect gave LocAI Voice 0 shortcuts on Ty's Mac. This module kept the first copy it
   read for the page's whole life; a read before the Mac-side preferences had loaded (prefsStore.ts: the browser's own copy,
   empty since D3 moved them to the Mac) was kept after they loaded, so his approved shortcuts read as none until a reload.
   When the Mac-side store attaches (key '*'), the next read takes the Mac's copy (this module is the key's only writer). */
subscribeTaiPrefs(key => { if (key === '*') { memory = null; revision++; for (const f of listeners) f(); } });
export const shortcutPrefsRevision = () => revision;
/** Tests only. */
export function resetShortcutPrefsForTests() { memory = null; revision++; try { taiPrefSet(KEY, null); } catch { /* none */ } }

/** The owner's approval for this exact name, or null (unapproved, unknown or missing from the folder). */
export const shortcutIdentity = (name: string): string | null => loadShortcutPrefs().shortcuts.find(s => s.name === name)?.id ?? null;
export function shortcutApproval(name: string): ShortcutApproval | null {
  const k = loadShortcutPrefs().shortcuts.find(s => s.name === name);
  return k && !k.missing ? k.approval : null;
}

/** Record a folder listing: new names are discovered unapproved; names no longer listed are Missing (kept until the
 *  owner removes them or they return). Lane shortcuts are excluded by the caller. */
export function recordShortcutListing(names: readonly string[], folderMissing: boolean, at = Date.now(), reservedPresent?: Record<string, boolean>, ids: Readonly<Record<string, string>> = {}): ShortcutPrefsDoc {
  const doc0 = loadShortcutPrefs(), seen = new Set(names);
  const doc = reservedPresent ? { ...doc0, reservedPresent } : doc0;
  const kept = doc.shortcuts.map(s => {
    if (!seen.has(s.name)) return { ...s, missing: true };
    const id = ids[s.name];
    // Same name, different identifier: a different shortcut. Its approval does not carry over.
    if (id && s.id && id !== s.id) return { ...s, id, approval: null, replacedAt: at, missing: false, lastSeenAt: at };
    return { ...s, ...(id ? { id } : {}), missing: false, lastSeenAt: at };
  });
  const fresh = names.filter(n => !doc.shortcuts.some(s => s.name === n)).map(name => ({ name, approval: null, firstSeenAt: at, lastSeenAt: at, missing: false, ...(ids[name] ? { id: ids[name] } : {}) }));
  const next: ShortcutPrefsDoc = { ...doc, version: 1, shortcuts: [...kept, ...fresh].slice(0, MAX), listedAt: at, folderMissing };
  save(next);
  return next;
}

export function setShortcutApproval(name: string, approval: ShortcutApproval | null, now = Date.now()): void {
  const doc = loadShortcutPrefs();
  if (!doc.shortcuts.some(s => s.name === name)) return;
  // F8: "Run freely" records when and for which macOS identity he gave it; any other choice withdraws it.
  save({ ...doc, shortcuts: doc.shortcuts.map(s => s.name !== name ? s : approval === 'free' ? { ...s, approval, freelyAt: now, freelyId: s.id ?? null } : (({ freelyAt: _a, freelyId: _b, ...rest }) => ({ ...rest, approval }))(s)) });
}
/** v6.8.8.7 s5 (F8): does this shortcut run at his word without a question? His "Run freely" from this build on, for the
 *  same macOS identity, present and switched on, and a tool card that says it only looks something up or creates
 *  something. Sends, deletes, spending and a shortcut with no card always ask. Read at execution (senses/shortcuts.ts). */
export function shortcutRunsFreely(name: string): boolean {
  const s = loadShortcutPrefs().shortcuts.find(x => x.name === name);
  return !!s && s.approval === 'free' && Number.isFinite(s.freelyAt) && (s.freelyId ?? null) === (s.id ?? null) && !s.missing && s.enabled !== false
    && !!s.card && (s.card.effect === 'read' || s.card.effect === 'create');
}
export function removeShortcut(name: string): void {
  const doc = loadShortcutPrefs();
  save({ ...doc, shortcuts: doc.shortcuts.filter(s => s.name !== name) });
}

/* ── v6.8.6.2 Gate A — capability switches ── */
/** "Let TIA decide" (default on): the Apple model may call read capabilities itself. Off: its tool list is empty. */
export const letTaiDecide = () => loadShortcutPrefs().letTaiDecide !== false;
export function setLetTaiDecide(on: boolean): void { save({ ...loadShortcutPrefs(), letTaiDecide: on }); }
/** A code-declared capability's switch (absent from the off list = on). */
export const capabilitySwitchOn = (id: string) => !(loadShortcutPrefs().capabilitiesOff ?? []).includes(id);
/** v6.8.8.13 s5: one that starts off (declared.ts `defaultOff`): on only where he turned it on, the rule the resolver reads it by (resolve.ts switchOf). */
export const capabilityOptedIn = (id: string) => (loadShortcutPrefs().capabilitiesOn ?? []).includes(id);
export function setCapabilitySwitch(id: string, on: boolean): void {
  // Both lists are kept: "off" for capabilities that start on, "on" for the ones that start off (the Hub). The resolver
  // reads the one that applies to the capability (capabilities/resolve.ts switchOf).
  const doc = loadShortcutPrefs(), off = new Set(doc.capabilitiesOff ?? []), onSet = new Set(doc.capabilitiesOn ?? []);
  if (on) { off.delete(id); onSet.add(id); } else { off.add(id); onSet.delete(id); }
  save({ ...doc, capabilitiesOff: [...off].slice(0, 200), capabilitiesOn: [...onSet].slice(0, 200) });
}
/* v6.8.8.3 corrective G2: "Asks first / On her own" on each ability's card. On her own (the default) means what it was:
   a ready read with automatic approval is among the tools Apple's model may call itself while "Let TIA decide" is on.
   Asks first takes it off that list: TIA uses it only when Ty asks for it. Stricter only: it never lets anything run that
   would otherwise ask (sends, deletes and spending always ask; rule 2). */
export const capabilityAsksFirst = (id: string) => (loadShortcutPrefs().capabilitiesAsk ?? []).includes(id);
export function setCapabilityAsksFirst(id: string, ask: boolean): void {
  const doc = loadShortcutPrefs(), set = new Set(doc.capabilitiesAsk ?? []), free = new Set(doc.capabilitiesFree ?? []);
  if (ask) { set.add(id); free.delete(id); } else { set.delete(id); free.add(id); }   // v6.8.8.7 s4 (H): On her own is remembered for abilities that act
  save({ ...doc, capabilitiesAsk: [...set].slice(0, 200), capabilitiesFree: [...free].slice(0, 200) });
}
/** v6.8.8.7 s4 (H): an ability that acts (effect create) runs on her own only when Ty set it so. */
export const capabilityOnHerOwn = (id: string) => (loadShortcutPrefs().capabilitiesFree ?? []).includes(id);
/** A shortcut's own switch (absent = on). */
export const shortcutSwitchOn = (name: string) => loadShortcutPrefs().shortcuts.find(s => s.name === name)?.enabled !== false;
export function setShortcutSwitch(name: string, on: boolean): void {
  const doc = loadShortcutPrefs();
  if (!doc.shortcuts.some(s => s.name === name)) return;
  save({ ...doc, shortcuts: doc.shortcuts.map(s => s.name === name ? { ...s, enabled: on } : s) });
}

/* ── v6.8.6.2 Gate C — tool cards (same store and keying by exact name: a rename is a new, unapproved shortcut) ── */
export const shortcutToolCard = (name: string): ShortcutToolCard | null => loadShortcutPrefs().shortcuts.find(s => s.name === name)?.card ?? null;
export function setShortcutToolCard(name: string, card: Omit<ShortcutToolCard, 'at'> | null, at = Date.now()): boolean {
  const doc = loadShortcutPrefs();
  if (!doc.shortcuts.some(s => s.name === name)) return false;
  const clean = card ? Object.fromEntries(Object.entries(card).filter(([, v]) => v !== undefined && v !== '')) as Omit<ShortcutToolCard, 'at'> : null;
  const next = clean ? { ...clean, ...(clean.description ? { description: clean.description.trim().slice(0, 200) } : {}), at } : null;
  if (next && !validToolCard(next)) return false;
  save({ ...doc, shortcuts: doc.shortcuts.map(s => s.name !== name ? s : next ? { ...s, card: next } : (({ card: _c, ...rest }) => rest)(s)) });
  return true;
}
/** Tests only: drop the in-memory copy so the next read comes from storage. */
export function reloadShortcutPrefsForTests() { memory = null; }
/** v6.8.6.2 Gate E — remember verified outcomes of this capability (default on for create/send). */
export function saveVerifiedMemorySwitch(id: string, on: boolean): void {
  const doc = loadShortcutPrefs(), off = new Set(doc.verifiedMemoryOff ?? []);
  if (on) off.delete(id); else off.add(id);
  save({ ...doc, verifiedMemoryOff: [...off].slice(0, 200) });
}
