// ── galleryShuffle.ts (v6.8.8.10 session 5, Gate B; Ty 12-21, locked) — Gallery's Timeline and Randomize views ──
// [Ty, 12-21: "a Randomize button that reshuffles on every click, a toggle between Timeline and Randomize; new entries made
// while Randomize is on sit pinned at the top until he presses Randomize again; the view and its order are the same when he
// comes back."] One view state for the app (module state, kept in localStorage so a page change or a restart lands on the
// same view and order). The order is the archive's ids as they were shuffled; an id that is not in it is new since that
// shuffle and is shown first, newest first. Ids only; nothing is sent anywhere.
import { galleryDisplayTimestamp } from './galleryIndex';

export type GalleryView = 'timeline' | 'randomize';
export interface GalleryViewState { view: GalleryView; /** the shuffle's seed (a new one per press) */ seed: number; /** ids in shuffled order, as they were at the shuffle */ order: string[] }
export const GALLERY_VIEW_KEY = 'locai:gallery:view:v1';
const EMPTY: GalleryViewState = { view: 'timeline', seed: 0, order: [] };

/** A small seeded generator (mulberry32): the same seed gives the same shuffle. Pure. */
export function seeded(seed: number): () => number {
  let a = seed >>> 0;
  return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
/** The ids in a shuffled order for a seed (Fisher–Yates). Pure. */
export function shuffleIds(ids: readonly string[], seed: number): string[] {
  const out = [...ids], r = seeded(seed);
  for (let i = out.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [out[i], out[j]] = [out[j]!, out[i]!]; }
  return out;
}
/** A list as Randomize shows it: entries new since the shuffle first (newest first), then the rest in the shuffle's order.
 *  Entries the list does not hold (filtered out, deleted) are skipped. Pure. */
export function randomized<T extends { id: string; timestamp: number; displayTimestamp?: number }>(list: readonly T[], order: readonly string[]): { list: T[]; pinned: number } {
  const at = new Map(order.map((id, i) => [id, i] as const));
  const fresh = list.filter(r => !at.has(r.id)).sort((a, b) => (galleryDisplayTimestamp(b) ?? 0) - (galleryDisplayTimestamp(a) ?? 0));
  const known = list.filter(r => at.has(r.id)).sort((a, b) => at.get(a.id)! - at.get(b.id)!);
  return { list: [...fresh, ...known], pinned: fresh.length };
}

type Store = Pick<Storage, 'getItem' | 'setItem'> | null;
const storage = (): Store => { try { return typeof localStorage === 'undefined' ? null : localStorage; } catch { return null; } };
function read(store: Store): GalleryViewState {
  try {
    const raw = store?.getItem(GALLERY_VIEW_KEY); if (!raw) return EMPTY;
    const v = JSON.parse(raw) as Partial<GalleryViewState>;
    return { view: v.view === 'randomize' ? 'randomize' : 'timeline', seed: Number.isFinite(v.seed) ? Number(v.seed) : 0, order: Array.isArray(v.order) ? v.order.filter((x): x is string => typeof x === 'string') : [] };
  } catch { return EMPTY; }
}
let state: GalleryViewState | null = null, rev = 0;
const listeners = new Set<() => void>();
const set = (next: GalleryViewState, store: Store = storage()) => { state = next; try { store?.setItem(GALLERY_VIEW_KEY, JSON.stringify(next)); } catch { /* quota: this run keeps it */ } rev++; for (const f of [...listeners]) { try { f(); } catch { /* one reader never stops the rest */ } } };
export const galleryView = (): GalleryViewState => (state ??= read(storage()));
export const galleryViewRevision = () => rev;
export const subscribeGalleryView = (f: () => void) => { listeners.add(f); return () => { listeners.delete(f); }; };
/** The Randomize button: a fresh shuffle of every id the archive holds now (new entries fold in), and the Randomize view. */
export function reshuffleGallery(ids: readonly string[], o: { seed?: number; store?: Store } = {}): GalleryViewState {
  const seed = o.seed ?? Math.floor(Math.random() * 2 ** 31);
  const next: GalleryViewState = { view: 'randomize', seed, order: shuffleIds(ids, seed) };
  set(next, o.store === undefined ? storage() : o.store);
  return next;
}
/** The toggle: Randomize on keeps the last shuffle (or makes the first); off goes back to the timeline (the shuffle is kept). */
export function setGalleryView(view: GalleryView, ids: readonly string[], o: { seed?: number; store?: Store } = {}): GalleryViewState {
  const cur = galleryView();
  if (view === 'randomize' && !cur.order.length) return reshuffleGallery(ids, o);
  const next = { ...cur, view };
  set(next, o.store === undefined ? storage() : o.store);
  return next;
}
/** Tests only. */
export function resetGalleryViewForTests(store: Store = null): void { state = read(store); rev++; }
