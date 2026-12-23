// ── insights/labNav.ts (v6.8.7.2 D1; v6.8.8.11 session 5, Gate C4) — which view Check-up shows, remembered per browser ──
//
// Two lenses: "TIA's models" (TIA › Check-up) and "Governor" (the Decision Lab). Check-up has three views (Ty, 12-22, locked; it
// had six tabs): Scoreboard (how her brains do), System & Spend (how this Mac and the money do) and Lab (the tools behind them, one
// area at a time). Every older name still resolves: a deep link, a saved view and a caller that asks for "skills" all land where
// that work lives now (`LEGACY_TABS`).
export type Lens = 'tai' | 'governor';
export type TaiTab = 'scoreboard' | 'health' | 'lab';
export type LabArea = 'workbench' | 'routing' | 'turns' | 'acceptance' | 'stalls' | 'memory';
/** The six tabs Check-up had until v6.8.8.11. */
export type LegacyTab = 'overview' | 'skills' | 'routing' | 'turns' | 'workbench';
export const TAI_TABS: ReadonlyArray<{ id: TaiTab; label: string }> = [{ id: 'scoreboard', label: 'Scoreboard' }, { id: 'health', label: 'System & Spend' }, { id: 'lab', label: 'Lab' }];
export const LAB_AREAS: ReadonlyArray<{ id: LabArea; label: string }> = [
  { id: 'workbench', label: 'Workbench' }, { id: 'routing', label: 'Routing' }, { id: 'turns', label: 'Turns' }, { id: 'acceptance', label: 'Mac acceptance' }, { id: 'stalls', label: 'Stalls' }, { id: 'memory', label: 'Memory tuning' },
];
export const LENSES: ReadonlyArray<{ id: Lens; label: string }> = [{ id: 'tai', label: "TIA's models" }, { id: 'governor', label: 'Governor' }];
export const LEGACY_TABS: Readonly<Record<LegacyTab, { tab: TaiTab; area?: LabArea }>> = Object.freeze({
  overview: { tab: 'scoreboard' }, skills: { tab: 'scoreboard' }, routing: { tab: 'lab', area: 'routing' }, turns: { tab: 'lab', area: 'turns' }, workbench: { tab: 'lab', area: 'workbench' },
});

const KEY = 'locai:decision-lab:view:v1';
export interface LabView { lens: Lens; tab: TaiTab; /** the Lab's area (only with tab `lab`) */ area?: LabArea; governorTab?: string; model?: string; prompt?: string }
const isTab = (t: unknown): t is TaiTab => TAI_TABS.some(x => x.id === t);
const isArea = (t: unknown): t is LabArea => LAB_AREAS.some(x => x.id === t);
/** Any tab name, of today or of before, to its view and area; an unknown one is the Scoreboard. Pure. */
export function placeOfTab(tab: unknown, area?: unknown): { tab: TaiTab; area?: LabArea } {
  if (isTab(tab)) return tab === 'lab' ? { tab, area: isArea(area) ? area : 'workbench' } : { tab };
  return typeof tab === 'string' && Object.prototype.hasOwnProperty.call(LEGACY_TABS, tab) ? { ...LEGACY_TABS[tab as LegacyTab] } : { tab: 'scoreboard' };
}

export function loadLabView(): LabView {
  try {
    const v = JSON.parse(globalThis.localStorage?.getItem(KEY) ?? 'null');
    if (v && (v.lens === 'tai' || v.lens === 'governor')) return { lens: v.lens, ...placeOfTab(v.tab, v.area), ...(typeof v.governorTab === 'string' ? { governorTab: v.governorTab } : {}) };
  } catch { /* first visit or storage blocked */ }
  return { lens: 'tai', tab: 'scoreboard' };
}
export function saveLabView(v: LabView): void {
  try { globalThis.localStorage?.setItem(KEY, JSON.stringify({ lens: v.lens, tab: v.tab, ...(v.area ? { area: v.area } : {}), ...(v.governorTab ? { governorTab: v.governorTab } : {}) })); } catch { /* a convenience only */ }
}

/** Old names → new homes. Unknown names give null. */
export function resolveLabLink(id: string | null | undefined): LabView | null {
  if (!id) return null;
  const k = id.toLowerCase();
  if (k === 'tai-diagnostics' || k === 'diagnostics' || k === 'health') return { lens: 'tai', tab: 'health' };
  if (k === 'apple probe' || k === 'apple-probe' || k === 'benchmarks') return { lens: 'tai', tab: 'lab', area: 'workbench' };
  if (isArea(k)) return { lens: 'tai', tab: 'lab', area: k };
  if (isTab(k) || k in LEGACY_TABS) return { lens: 'tai', ...placeOfTab(k) };
  if (k === 'governor') return { lens: 'governor', tab: 'scoreboard' };
  return null;
}

let pending: LabView | null = null;
const listeners = new Set<() => void>();
/** Ask Check-up (or the Decision Lab) to open a view, with optional context, e.g. a Workbench prompt. A view may be named as it was
 *  before v6.8.8.11. */
export function requestLabView(link: string | (Omit<LabView, 'tab'> & { tab: TaiTab | LegacyTab })): void {
  const v = typeof link === 'string' ? resolveLabLink(link) : { ...link, ...placeOfTab(link.tab, link.area) };
  if (!v) return;
  pending = v; saveLabView(v);
  for (const l of listeners) l();
}
/** v6.8.8.3 Gate B: "TIA's models" is TIA › Check-up; the Decision Lab keeps the Governor. Which page a view opens. */
export const labPageFor = (v: Pick<LabView, 'lens'> | null | undefined): 'tia-checkup' | 'hub-decision-lab' => (v?.lens === 'governor' ? 'hub-decision-lab' : 'tia-checkup');
/** The view a request is waiting to open, without taking it (App reads it to choose the page). */
export const peekPendingLabView = (): LabView | null => pending;
export function takePendingLabView(): LabView | null { const p = pending; pending = null; return p; }
export function subscribeLabView(fn: () => void): () => void { listeners.add(fn); return () => { listeners.delete(fn); }; }
