// ── Gallery index & row model (v4.9) ────────────────────────────────────────
//
// The Gallery stopped being a list you page through and became a library you
// navigate. That needs three things the old `PAGE_SIZE` grid never had:
//
//   1. The WHOLE filtered set in memory, so counts are real and jumping to a
//      date or an id does not depend on how far you have scrolled.
//   2. A row model — the set laid out as day sections and rows of cells, each
//      with a measured y offset — so we can render only the rows near the
//      viewport and still scroll a correct total height.
//   3. Positions by id and by day, so "open this entry from Welcome" and
//      "jump to March" are index lookups rather than DOM searches.
//
// Everything here is pure. No React, no IndexedDB, no DOM. That is deliberate:
// this is the piece that has to be obviously correct, because a virtualised
// list that is subtly wrong shows blank space and is miserable to debug.

export interface IndexRecord {
  id: string;
  mode: string;
  prompt?: string;
  model?: string;
  provider?: string;
  timestamp: number;
  displayTimestamp?: number;
  collections?: string[];
  starred?: boolean;
  gridId?: string;
  [k: string]: unknown;
}

/** Additive display override; never changes source generation/request provenance. */
export function galleryDisplayTimestamp(r:{timestamp:number;displayTimestamp?:number}):number {
 return typeof r.displayTimestamp==='number'&&Number.isFinite(r.displayTimestamp)&&r.displayTimestamp>1e12?r.displayTimestamp:r.timestamp;
}

export interface GalleryFilters {
  mode: string;          // 'all' | GenerationMode
  provider: string;      // 'all' | provider id
  collection: string;    // 'all' | collection id
  starredOnly: boolean;
  search: string;
  gridId?: string | null; // a grid view overrides everything else
  semanticOrder?: Map<string, number> | null;
  sortDir: 'newest' | 'oldest';
}

export const EMPTY_FILTERS: GalleryFilters = {
  mode: 'all', provider: 'all', collection: 'all',
  starredOnly: false, search: '', gridId: null, semanticOrder: null, sortDir: 'newest',
};

/** Local-day key, `YYYY-MM-DD`. Local, not UTC: the user's "yesterday" is theirs. */
export function dayKey(ts: number): string {
  if (!ts) return '';
  const d = new Date(ts);
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

export function dayLabel(key: string): string {
  const [y, m, d] = key.split('-').map(Number);
  if (!y) return 'Undated';
  const today = dayKey(Date.now());
  if (key === today) return 'Today';
  const yest = dayKey(Date.now() - 86400000);
  if (key === yest) return 'Yesterday';
  return `${MONTHS[m - 1]} ${d}, ${y}`;
}

export function monthKey(key: string): string { return key.slice(0, 7); }
export function monthLabel(mk: string): string {
  const [y, m] = mk.split('-').map(Number);
  return y ? `${MONTHS[m - 1]} ${y}` : '—';
}

// ── filtering ───────────────────────────────────────────────────────────────

/**
 * One record against one filter set.
 *
 * `except` lets the count pass ask "how many would match if this facet were
 * cleared?" — which is the only way a facet count can be useful. A Provider
 * count computed with the Provider filter still applied would read 0 for every
 * option you have not selected, which is worse than no count at all.
 */
export function matches(r: IndexRecord, f: GalleryFilters, except?: keyof GalleryFilters): boolean {
  if (f.gridId) return r.gridId === f.gridId;
  if (except !== 'mode' && f.mode !== 'all' && r.mode !== f.mode) return false;
  if (except !== 'provider' && f.provider !== 'all' && (r.provider ?? 'xai') !== f.provider) return false;
  if (except !== 'collection' && f.collection !== 'all'
      && !(r.collections ?? []).includes(f.collection)) return false;
  if (except !== 'starredOnly' && f.starredOnly && !r.starred) return false;
  if (f.semanticOrder) return f.semanticOrder.has(r.id);
  if (except !== 'search' && f.search) {
    const q = f.search.toLowerCase();
    const hay = `${r.prompt ?? ''} ${r.model ?? ''} ${r.provider ?? ''}`.toLowerCase();
    if (!hay.includes(q)) return false;
  }
  return true;
}

export function applyFilters(all: IndexRecord[], f: GalleryFilters): IndexRecord[] {
  const out = all.filter(r => matches(r, f));
  out.sort((a, b) => {
    // Grid cells were generated in grid order; oldest-first restores the layout
    // the Seed Lab showed. Newest-first mirrors it, which is worse than useless.
    if (f.gridId) return (a.timestamp ?? 0) - (b.timestamp ?? 0);
    if (f.semanticOrder) return (f.semanticOrder.get(b.id) ?? 0) - (f.semanticOrder.get(a.id) ?? 0);
    return f.sortDir === 'newest'
      ? (galleryDisplayTimestamp(b) ?? 0) - (galleryDisplayTimestamp(a) ?? 0)
      : (galleryDisplayTimestamp(a) ?? 0) - (galleryDisplayTimestamp(b) ?? 0);
  });
  return out;
}

export interface FacetCounts {
  total: number;
  mode: Record<string, number>;
  provider: Record<string, number>;
  collection: Record<string, number>;
  month: Record<string, number>;
  starred: number;
}

/** One pass per facet, each ignoring its own filter. ~7 passes over 4k records. */
export function facetCounts(all: IndexRecord[], f: GalleryFilters): FacetCounts {
  const c: FacetCounts = { total: 0, mode: {}, provider: {}, collection: {}, month: {}, starred: 0 };
  const bump = (o: Record<string, number>, k: string) => { o[k] = (o[k] ?? 0) + 1; };
  for (const r of all) {
    if (matches(r, f)) c.total++;
    if (matches(r, f, 'mode')) bump(c.mode, r.mode);
    if (matches(r, f, 'provider')) bump(c.provider, r.provider ?? 'xai');
    if (matches(r, f, 'collection')) for (const id of r.collections ?? []) bump(c.collection, id);
    if (matches(r, f, 'starredOnly')) { bump(c.month, monthKey(dayKey(galleryDisplayTimestamp(r)))); if (r.starred) c.starred++; }
  }
  return c;
}

// ── row model ───────────────────────────────────────────────────────────────

export interface RowHeader { type: 'header'; dayKey: string; label: string; count: number; y: number; h: number }
export interface RowCells { type: 'cells'; dayKey: string; from: number; to: number; y: number; h: number }
export type Row = RowHeader | RowCells;

export interface RowModel {
  rows: Row[];
  /** Total scrollable height in px. */
  height: number;
  /** id → index in the filtered list. */
  indexById: Map<string, number>;
  /** index in the filtered list → row index. */
  rowOfIndex: Int32Array;
  /** dayKey → row index of its header, in display order. */
  rowOfDay: Map<string, number>;
  /** Day keys in display order, with their volume — the spine reads this. */
  days: Array<{ key: string; count: number; y: number }>;
  columns: number;
}

export interface LayoutOpts {
  /** Usable width for the grid, px. */
  width: number;
  /** Target cell edge from the density slider, px. */
  cell: number;
  gap?: number;
  headerH?: number;
  /** Space above each day header except the first. */
  sectionGap?: number;
}

export function columnsFor(width: number, cell: number, gap: number): number {
  // `auto-fill minmax(cell, 1fr)` in CSS terms, computed so we can predict the
  // row count. Never fewer than one, or a narrow window divides by zero.
  return Math.max(1, Math.floor((width + gap) / (cell + gap)));
}

/**
 * Lay the filtered list out as day sections. Cells are square, so a row's
 * height is derivable and nothing has to be measured in the DOM — which is what
 * lets us jump to an arbitrary index without rendering everything before it.
 */
export function buildRowModel(list: IndexRecord[], o: LayoutOpts): RowModel {
  const gap = o.gap ?? 11;
  const headerH = o.headerH ?? 34;
  const sectionGap = o.sectionGap ?? 14;
  const columns = columnsFor(o.width, o.cell, gap);
  const cellH = Math.floor((o.width - gap * (columns - 1)) / columns) + gap;

  const rows: Row[] = [];
  const indexById = new Map<string, number>();
  const rowOfIndex = new Int32Array(list.length);
  const rowOfDay = new Map<string, number>();
  const days: Array<{ key: string; count: number; y: number }> = [];

  let y = 0, i = 0;
  while (i < list.length) {
    const key = dayKey(galleryDisplayTimestamp(list[i]));
    let j = i;
    while (j < list.length && dayKey(galleryDisplayTimestamp(list[j])) === key) j++;
    const count = j - i;

    if (rows.length) y += sectionGap;
    rowOfDay.set(key, rows.length);
    days.push({ key, count, y });
    rows.push({ type: 'header', dayKey: key, label: dayLabel(key), count, y, h: headerH });
    y += headerH;

    for (let k = i; k < j; k += columns) {
      const to = Math.min(j, k + columns);
      for (let n = k; n < to; n++) { indexById.set(list[n].id, n); rowOfIndex[n] = rows.length; }
      rows.push({ type: 'cells', dayKey: key, from: k, to, y, h: cellH });
      y += cellH;
    }
    i = j;
  }
  return { rows, height: y, indexById, rowOfIndex, rowOfDay, days, columns };
}

/**
 * v6.8.8.10 s5 (Gate B): the Randomize view's layout: no day sections. Entries new since the shuffle (`pinned`, at the head
 * of the list) sit under their own header at the top, then the shuffled wall under one header; with nothing new, the wall
 * alone with no header. The spine reads no days from it. Pure.
 */
export function buildFlatRowModel(list: IndexRecord[], o: LayoutOpts, pinned = 0): RowModel {
  const gap = o.gap ?? 11, headerH = o.headerH ?? 34, sectionGap = o.sectionGap ?? 14;
  const columns = columnsFor(o.width, o.cell, gap);
  const cellH = Math.floor((o.width - gap * (columns - 1)) / columns) + gap;
  const rows: Row[] = [], indexById = new Map<string, number>(), rowOfIndex = new Int32Array(list.length), rowOfDay = new Map<string, number>();
  let y = 0;
  const section = (key: string, label: string | null, from: number, to: number) => {
    if (to <= from) return;
    if (label) { if (rows.length) y += sectionGap; rows.push({ type: 'header', dayKey: key, label, count: to - from, y, h: headerH }); y += headerH; }
    for (let k = from; k < to; k += columns) {
      const end = Math.min(to, k + columns);
      for (let n = k; n < end; n++) { indexById.set(list[n].id, n); rowOfIndex[n] = rows.length; }
      rows.push({ type: 'cells', dayKey: key, from: k, to: end, y, h: cellH });
      y += cellH;
    }
  };
  const p = Math.max(0, Math.min(pinned, list.length));
  section('new', p ? 'New since your shuffle' : null, 0, p);
  section('shuffled', p ? 'Shuffled' : null, p, list.length);
  return { rows, height: y, indexById, rowOfIndex, rowOfDay, days: [], columns };
}

/**
 * Which rows to render for a scroll position. `overscan` rows above and below
 * keep the edges from flickering during a fast flick; binary search keeps the
 * lookup O(log n) so this can run on every scroll frame without allocating.
 */
export function visibleRange(m: RowModel, scrollTop: number, viewportH: number, overscan = 4):
  { start: number; end: number } {
  const rows = m.rows;
  if (!rows.length) return { start: 0, end: 0 };
  let lo = 0, hi = rows.length - 1, first = 0;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    if (rows[mid].y + rows[mid].h < scrollTop) lo = mid + 1;
    else { first = mid; hi = mid - 1; }
  }
  let last = first;
  const bottom = scrollTop + viewportH;
  while (last < rows.length && rows[last].y < bottom) last++;
  return { start: Math.max(0, first - overscan), end: Math.min(rows.length, last + overscan) };
}

/**
 * Scroll offset that puts a given entry near the top third of the viewport —
 * the position that reads as "here it is" rather than "it is under your chin".
 * Returns null when the entry is not in the current filtered set, so the caller
 * can clear filters and say so instead of scrolling to nothing.
 */
export function offsetForId(m: RowModel, id: string, viewportH: number): number | null {
  const idx = m.indexById.get(id);
  if (idx === undefined) return null;
  const row = m.rows[m.rowOfIndex[idx]];
  if (!row) return null;
  return Math.max(0, row.y - viewportH / 3);
}

/** Scroll offset for a day, placing its header just under the sticky bar. */
export function offsetForDay(m: RowModel, key: string, stickyH = 0): number | null {
  const r = m.rowOfDay.get(key);
  if (r === undefined) return null;
  return Math.max(0, m.rows[r].y - stickyH);
}

/** The day nearest a scroll position — what the spine highlights. */
export function dayAtOffset(m: RowModel, scrollTop: number): string | null {
  let out: string | null = null;
  for (const d of m.days) { if (d.y <= scrollTop + 8) out = d.key; else break; }
  return out ?? (m.days[0]?.key ?? null);
}

/**
 * Month buckets for the spine, each with the volume of its busiest day so bar
 * lengths are comparable across months rather than each month self-normalising.
 */
export function spineModel(m: RowModel): Array<{
  month: string; label: string; y: number;
  days: Array<{ key: string; count: number; y: number; weight: number }>;
}> {
  const peak = m.days.reduce((a, d) => Math.max(a, d.count), 1);
  const out: Array<{ month: string; label: string; y: number; days: Array<{ key: string; count: number; y: number; weight: number }> }> = [];
  for (const d of m.days) {
    const mk = monthKey(d.key);
    let bucket = out[out.length - 1];
    if (!bucket || bucket.month !== mk) {
      bucket = { month: mk, label: monthLabel(mk), y: d.y, days: [] };
      out.push(bucket);
    }
    bucket.days.push({ ...d, weight: Math.min(1, d.count / peak) });
  }
  return out;
}
