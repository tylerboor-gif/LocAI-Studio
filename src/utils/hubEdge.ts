// ── utils/hubEdge.ts (v6.8.7.5 Gate 0, F1) ─────────────────────────────────────────────────────────────────────────────
// The Hub's bottom edge, measured on the real page. While the Hub is open the page writes one numbers-and-flags row to
// LocAI's local telemetry store (suite `hub-edge`) whenever the measurement changes; the probe stage `hub-0` reads it
// back for this exact commit (scripts/probe/probes/hub-edge.mjs). Pixels and true/false only: no job names, no text.

import { putBenchRun } from './tai/telemetry/client';

export const HUB_EDGE_SUITE = 'hub-edge';
export const HUB_EDGE_EVENT = 'hub-edge';
/** One pixel of rounding is allowed between an element's bottom and the window's. */
export const HUB_EDGE_TOLERANCE_PX = 1;

export interface HubEdgeRow {
  windowHeight: number;
  /** Bottom of the Hub's page mount (`[data-page-mount]` holding the Hub), -1 when absent. */
  mountBottom: number;
  /** Bottom of the Hub workspace itself (`[data-workspace-root="hub"]`). */
  hubBottom: number;
  /** Bottom of the Board's card (`.hub-board`), -1 when no job's Board is shown. */
  boardBottom: number;
  /** Bottom of the jobs column (`.hub-jobs`). */
  jobsBottom: number;
  /** Window height minus each bottom; 0 means it reaches the window's edge. -1 when the element is absent. */
  hubGap: number;
  boardGap: number;
  jobsGap: number;
  hasBoard: boolean;
  /** The Hub and the jobs column reach the window's bottom edge (within one pixel). */
  reachesEdge: boolean;
}

const bottom = (el: Element | null | undefined): number => (el ? Math.round(el.getBoundingClientRect().bottom) : -1);
const gap = (h: number, b: number): number => (b < 0 ? -1 : Math.max(0, h - b));

/** Measure the Hub's bottom edge in `doc`. Null when the Hub is not on the page. */
export function measureHubEdge(doc: Document = document, windowHeight = typeof innerHeight === 'number' ? innerHeight : 0): HubEdgeRow | null {
  const hub = doc.querySelector('[data-workspace-root="hub"]');
  if (!hub) return null;
  const h = Math.round(windowHeight);
  const mountBottom = bottom(hub.closest('[data-page-mount]'));
  const hubBottom = bottom(hub);
  const boardBottom = bottom(hub.querySelector('.hub-board'));
  const jobsBottom = bottom(hub.querySelector('.hub-jobs'));
  const hubGap = gap(h, hubBottom), boardGap = gap(h, boardBottom), jobsGap = gap(h, jobsBottom);
  return {
    windowHeight: h, mountBottom, hubBottom, boardBottom, jobsBottom, hubGap, boardGap, jobsGap,
    hasBoard: boardBottom >= 0,
    reachesEdge: hubGap >= 0 && hubGap <= HUB_EDGE_TOLERANCE_PX && jobsGap >= 0 && jobsGap <= HUB_EDGE_TOLERANCE_PX,
  };
}

const sameRow = (a: HubEdgeRow | null, b: HubEdgeRow) => !!a && (Object.keys(b) as Array<keyof HubEdgeRow>).every(k => a[k] === b[k]);

/**
 * While the Hub is shown, measure every `everyMs` and store a row when the measurement changes (a new job, a tab, a
 * window resize). Returns the stop function. `store` is replaceable for tests.
 */
export function watchHubEdge(opts: { everyMs?: number; doc?: Document; store?: (run: Record<string, unknown>) => Promise<unknown> } = {}): () => void {
  if (typeof window === 'undefined') return () => undefined;
  const store = opts.store ?? putBenchRun;
  const runId = `hub-edge-${Date.now().toString(36)}`;
  let last: HubEdgeRow | null = null;
  const tick = () => {
    const row = measureHubEdge(opts.doc ?? document);
    if (!row || sameRow(last, row)) return;
    last = row;
    const source = typeof __LOCAI_SOURCE__ === 'undefined' ? { commit: 'unknown', tree: 'unknown', dirty: true } : __LOCAI_SOURCE__;
    void Promise.resolve(store({ id: `${runId}-${Date.now()}`, kind: 'probe', suiteId: HUB_EDGE_SUITE, at: Date.now(), event: HUB_EDGE_EVENT, runId, source, metrics: row })).catch(() => null);
  };
  const first = setTimeout(tick, 1_000);
  const timer = setInterval(tick, opts.everyMs ?? 2_000);
  return () => { clearTimeout(first); clearInterval(timer); };
}
