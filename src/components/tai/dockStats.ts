// ── tai/dockStats.ts (v6.8.8 D2) — Mini TAI's placements, counted (numbers only) ──
// Ty: the Mini stutters when she cannot find a safe landing spot. Which trigger re-ran her placement is not proven, so
// first count it (the planner's cause J). useTaiDock notes every placement here; the persistent host (TaiAppHost, outside
// components/tai: this module imports nothing and writes nothing) takes them every few seconds and writes one `tai-dock`
// row the probe stage desk-3, part dock, reads. No page content, no position, no name: what triggered it, how it ended,
// whether she moved or changed size, and the time it took.
export type DockTrigger = 'first' | 'scroll' | 'resize' | 'route' | 'mutation' | 'observer' | 'transition' | 'horizon' | 'owner' | 'desk';
export type DockResult = 'clear' | 'least-crowded' | 'no-safe-region' | 'owner';
export const DOCK_TRIGGERS: readonly DockTrigger[] = ['first', 'scroll', 'resize', 'route', 'mutation', 'observer', 'transition', 'horizon', 'owner', 'desk'];
/** One placement. `kept`: nothing had claimed her spot, so she stayed without re-deciding (D2). */
export interface DockPlacement { at: number; triggers: DockTrigger[]; result: DockResult; moved: boolean; sizeChanged: boolean; kept: boolean; costMs: number }
const MAX = 4000;
let pending: DockPlacement[] = [];
export function noteDockPlacement(p: DockPlacement): void { pending.push(p); if (pending.length > MAX) pending.splice(0, pending.length - MAX); }
/** The placements since the last take (and forget them). */
export function takeDockPlacements(): DockPlacement[] { const out = pending; pending = []; return out; }
const cap = (s: string) => s.replace(/(^|-)([a-z])/g, (_, __, c: string) => c.toUpperCase());
/** The row for a batch: counts per trigger and result, moved, size changed, kept, idle (neither moved nor resized),
 *  the most placements and idle placements in any one second, and the cost in ms (median, max, total). */
export function dockSummary(ps: readonly DockPlacement[]): Record<string, number> {
  const out: Record<string, number> = { placements: ps.length };
  for (const t of DOCK_TRIGGERS) out[`trig${cap(t)}`] = ps.filter(p => p.triggers.includes(t)).length;
  for (const r of ['clear', 'least-crowded', 'no-safe-region', 'owner'] as const) out[`res${cap(r)}`] = ps.filter(p => p.result === r).length;
  out.moved = ps.filter(p => p.moved).length; out.sizeChanged = ps.filter(p => p.sizeChanged).length; out.kept = ps.filter(p => p.kept).length;
  // moves no route, arrival, owner's Move or return from the Desk Lab asked for (a hard obstacle claimed her spot, or the viewport shrank)
  out.movedUnasked = ps.filter(p => p.moved && !p.triggers.some(t => t === 'route' || t === 'first' || t === 'owner' || t === 'desk')).length;
  const idle = ps.filter(p => !p.moved && !p.sizeChanged);
  out.idle = idle.length;
  const perSecond = (xs: readonly DockPlacement[]) => { let best = 0; for (let i = 0, j = 0; i < xs.length; i++) { while (xs[i]!.at - xs[j]!.at >= 1000) j++; best = Math.max(best, i - j + 1); } return best; };
  out.maxPerSecond = perSecond(ps); out.maxIdlePerSecond = perSecond(idle);
  const costs = ps.map(p => p.costMs).sort((a, b) => a - b);
  out.costMsMedian = costs.length ? Math.round(costs[Math.floor((costs.length - 1) / 2)]! * 100) / 100 : -1;
  out.costMsMax = costs.length ? Math.round(costs[costs.length - 1]! * 100) / 100 : -1;
  out.costMsTotal = Math.round(costs.reduce((a, b) => a + b, 0) * 100) / 100;
  out.windowMs = ps.length ? Math.round(ps[ps.length - 1]!.at - ps[0]!.at) : 0;
  return out;
}
