// What the Gallery was given and what the owner took out of it (v6.8.8.13 session 2, Gate C1).
//
// The browser also keeps the Recent list (`grok_studio_history`), the only history LocAI had before the Gallery. Every
// start used to file each of its entries the Gallery lacked, so an entry deleted or wiped from the Gallery came straight
// back from that list. One small record in the Gallery's own store now answers both questions:
//   legacyFiled  the old list has been filed. Written in the SAME transaction as the records it files, so an
//                interrupted filing leaves nothing behind and runs again whole, and two tabs cannot both do it.
//   removed      what was deleted last. A filing that was still on its way when the owner deleted the item stops there.
// It lives beside the records on purpose: if the browser ever drops the Gallery's store, this goes with it, and the list
// is filed again instead of being taken for done.

import { idbAtomicUpdate, notifyArchiveChanged, type IdbValue } from './idb';

export const HISTORY_KEY = 'grok_studio_history';
export const GALLERY_FILING_KEY = 'gallery-filing';
/** Told to LocAI's other tabs through the browser's `storage` event; set and cleared in one go, so it is never kept. */
const REMOVED_SIGNAL = 'locai-gallery-removed';
/** Once the old list is filed, only a filing already on its way can ask about a deleted id, so the latest are enough. */
const KEEP_REMOVED = 500;

/** Everything the Gallery stores for one item. */
const ITEM_PREFIXES = ['meta:', 'thumb:', 'prev:', 'prev-in:', 'out:', 'in:', 'audio:', 'emb:', 'star:', 'doc:'] as const;
/** Everything Wipe removes: every item, and the collections they were filed in. */
const GALLERY_PREFIXES: readonly string[] = [...ITEM_PREFIXES, 'coll:'];

interface FilingState { legacyFiled: boolean; removed: string[] }
type Values = Record<string, IdbValue | undefined>;

function readFiling(raw: IdbValue | undefined | ''): FilingState {
  try {
    const s = typeof raw === 'string' && raw ? JSON.parse(raw) as Partial<FilingState> : {};
    return { legacyFiled: s.legacyFiled === true, removed: Array.isArray(s.removed) ? s.removed.filter(id => typeof id === 'string') : [] };
  } catch { return { legacyFiled: false, removed: [] }; }
}
const written = (s: FilingState): string => JSON.stringify({ ...s, removed: s.legacyFiled ? s.removed.slice(-KEEP_REMOVED) : s.removed });
const withRemoved = (s: FilingState, ids: readonly string[]): string[] => [...s.removed.filter(id => !ids.includes(id)), ...new Set(ids)];

export interface GalleryRow { id: string; meta: string; thumb?: string }
const rowWrites = (r: GalleryRow): Record<string, string> => ({ [`meta:${r.id}`]: r.meta, ...(r.thumb ? { [`thumb:${r.id}`]: r.thumb } : {}) });

/** Ids this tab is filing now (saving a clip can take a while). A wipe covers them too. */
const onTheirWay = new Set<string>();

/** An item is being added on purpose. If the same id was deleted before (a reference sheet built again), that no longer counts. */
export async function beginFiling(id: string): Promise<void> {
  onTheirWay.add(id);
  await idbAtomicUpdate([GALLERY_FILING_KEY], (values): Record<string, string> => {
    const s = readFiling(values[GALLERY_FILING_KEY]);
    return s.removed.includes(id) ? { [GALLERY_FILING_KEY]: written({ ...s, removed: s.removed.filter(x => x !== id) }) } : {};
  });
}

/** Files one new item. False: the owner deleted it while it was being saved. Rejects when nothing was written. */
export async function fileRecord(row: GalleryRow): Promise<boolean> {
  let filed = false;
  await idbAtomicUpdate([GALLERY_FILING_KEY, `meta:${row.id}`], (values): Record<string, string> => {
    filed = !readFiling(values[GALLERY_FILING_KEY]).removed.includes(row.id);
    return filed ? rowWrites(row) : {};
  });
  onTheirWay.delete(row.id);
  return filed;
}

/** Files what the Recent list still owes the Gallery: the old list once, and any newer entry whose filing was cut short
 *  (`pending`). Records that exist are left as they are. Returns the ids the owner had deleted, for the list to drop.
 *  Rejects when nothing was written: the list then stays as it is, and the next start tries again. */
export async function fileRecentList(entries: ReadonlyArray<{ id: string; pending: boolean; row: () => GalleryRow }>): Promise<Set<string>> {
  const deleted = new Set<string>();
  await idbAtomicUpdate([GALLERY_FILING_KEY, ...entries.map(e => `meta:${e.id}`)], (values): Record<string, string> => {
    const s = readFiling(values[GALLERY_FILING_KEY]), removed = new Set(s.removed), writes: Record<string, string> = {};
    for (const e of entries) {
      if (values[`meta:${e.id}`]) continue;
      if (removed.has(e.id)) deleted.add(e.id);
      else if (e.pending || !s.legacyFiled) Object.assign(writes, rowWrites(e.row()));
    }
    if (!s.legacyFiled) writes[GALLERY_FILING_KEY] = written({ ...s, legacyFiled: true });
    return writes;
  });
  return deleted;
}

/** A restored backup can bring back a Recent list whose entries this Gallery never had: the next start files those, and
 *  still none that were deleted here. (What the backup holds as Gallery records is restored directly, deleted or not.) */
export const filingAfterRestoredList = (raw: IdbValue | ''): string => written({ ...readFiling(raw), legacyFiled: false });

// ── Taking items out ────────────────────────────────────────────────────────────────────────────────────────────────

export type GalleryRemoval = { all: true } | { ids: string[] };
type RemovalListener = (r: GalleryRemoval) => void;
const listeners = new Set<RemovalListener>();

/** Hears every delete and wipe, in this tab and in LocAI's other tabs. */
export function subscribeGalleryRemovals(fn: RemovalListener): () => void {
  const fromOtherTab = (e: StorageEvent) => {
    if (e.key !== REMOVED_SIGNAL || !e.newValue) return;
    try { fn(JSON.parse(e.newValue) as GalleryRemoval); notifyArchiveChanged(); } catch { /* not a signal we wrote */ }
  };
  listeners.add(fn);
  window.addEventListener('storage', fromOtherTab);
  return () => { listeners.delete(fn); window.removeEventListener('storage', fromOtherTab); };
}

export const isRemoved = (r: GalleryRemoval, id: string): boolean => 'all' in r || r.ids.includes(id);

function storedList(): Array<{ id?: string }> {
  try { const list: unknown = JSON.parse(localStorage.getItem(HISTORY_KEY) || '[]'); return Array.isArray(list) ? list : []; }
  catch { return []; }
}

/** After the store has let go of the items: the saved list, this tab's pages, then the other tabs. */
function announce(r: GalleryRemoval): void {
  try {
    const list = storedList(), kept = list.filter(e => !isRemoved(r, String(e?.id)));
    if (kept.length !== list.length) localStorage.setItem(HISTORY_KEY, JSON.stringify(kept));
  } catch { /* the store remembers the removal, so the next start drops them from the list */ }
  for (const fn of [...listeners]) { try { fn(r); } catch { /* one bad listener must not stop the others */ } }
  try { localStorage.setItem(REMOVED_SIGNAL, JSON.stringify(r)); localStorage.removeItem(REMOVED_SIGNAL); }
  catch { /* the other tabs find out when they next start */ }
}

/** Deletes items for good: everything stored for them, and their place in the Recent list. All or nothing; rejects when
 *  the store could not delete them, and then nothing has changed. */
export async function removeGalleryItems(ids: readonly string[]): Promise<void> {
  if (!ids.length) return;
  await idbAtomicUpdate([GALLERY_FILING_KEY, ...ids.map(id => `meta:${id}`)], (values: Values): Record<string, string | null> => {
    const s = readFiling(values[GALLERY_FILING_KEY]);
    const writes: Record<string, string | null> = { [GALLERY_FILING_KEY]: written({ ...s, removed: withRemoved(s, ids) }) };
    for (const id of ids) for (const p of ITEM_PREFIXES) writes[`${p}${id}`] = null;
    return writes;
  }, ids.flatMap(id => [`in:${id}:`, `prev-in:${id}:`]));   // an item made from several pictures keeps one per source
  announce({ ids: [...ids] });
}

/** Empties the Gallery and the Recent list. There is no old list left to file after this. Same guarantees as a delete. */
export async function wipeGallery(): Promise<void> {
  const listed = [...storedList().flatMap(e => typeof e?.id === 'string' ? [e.id] : []), ...onTheirWay];
  await idbAtomicUpdate([GALLERY_FILING_KEY], values => {
    const s = readFiling(values[GALLERY_FILING_KEY]);
    return { [GALLERY_FILING_KEY]: written({ legacyFiled: true, removed: withRemoved(s, listed) }) };
  }, GALLERY_PREFIXES);
  announce({ all: true });
}
