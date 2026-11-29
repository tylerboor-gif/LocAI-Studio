// ── insights/labNav.ts (v6.8.7.2 D1) — which lens and tab the Decision Lab shows, remembered per browser ──
//
// Two lenses: "TAI's models" (default) and "Governor". (New-model intake lives in the Hub's Squad page.) Deep links from
// older places resolve to their new homes: the retired TAI Diagnostics view opens Health; the Governor's former Routing
// and Apple probe tabs open Routing and the Workbench.
export type Lens = 'tai' | 'governor';
export type TaiTab = 'overview' | 'health' | 'skills' | 'routing' | 'turns' | 'workbench';
export const TAI_TABS: ReadonlyArray<{ id: TaiTab; label: string }> = [
  { id: 'overview', label: 'Overview' }, { id: 'health', label: 'Health' }, { id: 'skills', label: 'Skills' },
  { id: 'routing', label: 'Routing' }, { id: 'turns', label: 'Turns' }, { id: 'workbench', label: 'Workbench' },
];
export const LENSES: ReadonlyArray<{ id: Lens; label: string }> = [{ id: 'tai', label: "TIA's models" }, { id: 'governor', label: 'Governor' }];

const KEY = 'locai:decision-lab:view:v1';
export interface LabView { lens: Lens; tab: TaiTab; governorTab?: string; model?: string; prompt?: string }
const DEFAULT: LabView = { lens: 'tai', tab: 'overview' };
const isTab = (t: unknown): t is TaiTab => TAI_TABS.some(x => x.id === t);

export function loadLabView(): LabView {
  try {
    const v = JSON.parse(globalThis.localStorage?.getItem(KEY) ?? 'null');
    if (v && (v.lens === 'tai' || v.lens === 'governor')) return { lens: v.lens, tab: isTab(v.tab) ? v.tab : 'overview', ...(typeof v.governorTab === 'string' ? { governorTab: v.governorTab } : {}) };
  } catch { /* first visit or storage blocked */ }
  return { ...DEFAULT };
}
export function saveLabView(v: LabView): void {
  try { globalThis.localStorage?.setItem(KEY, JSON.stringify({ lens: v.lens, tab: v.tab, ...(v.governorTab ? { governorTab: v.governorTab } : {}) })); } catch { /* a convenience only */ }
}

/** Old names → new homes. Unknown names give null. */
export function resolveLabLink(id: string | null | undefined): LabView | null {
  if (!id) return null;
  const k = id.toLowerCase();
  if (k === 'tai-diagnostics' || k === 'diagnostics' || k === 'health') return { lens: 'tai', tab: 'health' };
  if (k === 'routing') return { lens: 'tai', tab: 'routing' };
  if (k === 'apple probe' || k === 'apple-probe' || k === 'benchmarks' || k === 'workbench') return { lens: 'tai', tab: 'workbench' };
  if (isTab(k)) return { lens: 'tai', tab: k };
  if (k === 'governor') return { lens: 'governor', tab: 'overview' };
  return null;
}

let pending: LabView | null = null;
const listeners = new Set<() => void>();
/** Ask the Decision Lab to open a lens/tab (with optional context, e.g. a Workbench prompt). */
export function requestLabView(link: string | LabView): void {
  const v = typeof link === 'string' ? resolveLabLink(link) : link;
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
