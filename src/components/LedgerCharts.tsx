// ── LedgerCharts.tsx (v6.6.6.6 Gate G2/G3) — VIEWS, NOT A SECOND AUTHORITY ────
//
// Every chart here is handed the SAME rows its table renders (already filtered
// and sorted by the page). It computes nothing of its own beyond pixel
// positions: no aggregation, no re-pricing, no re-scoring. Missing values are
// Unknown and are LISTED as not plotted, never drawn at zero.
//
// Creative models are charted only in their own units (per image by
// resolution, per second of video by resolution) — never on a text-token axis.

import { useMemo } from 'react';
import type { LeaderboardRow } from '../utils/recommendations';
import type { PublishedPriceRow, CreativePrice } from '../utils/pricingProvenance';
import { PROVIDER_TINT } from '../providerTints';

// ── G2 — Leaderboard scatter ─────────────────────────────────────────────────

export type LeaderboardAxes = 'confidence-performance' | 'cost-pass' | 'cost-firstpass' | 'latency-accepted';
export const LEADERBOARD_AXES: Record<LeaderboardAxes, { label: string; x: string; y: string; pick: (r: LeaderboardRow) => [number | null, number | null]; xFmt: (v: number) => string }> = {
  'confidence-performance': { label: 'Sample strength vs performance', x: 'confidence', y: 'performance', pick: r => [r.tasks ? r.confidence : null, r.performance], xFmt: v => v.toFixed(2) },
  'cost-pass': { label: 'Cost / task vs verifier pass rate', x: '$ per task', y: 'verifier pass', pick: r => [r.tasks && !r.unpricedCalls ? r.totalSpendUsd / r.tasks : null, r.verifierPassRate], xFmt: v => `$${v.toFixed(3)}` },
  'cost-firstpass': { label: 'Cost / success vs first pass', x: '$ per success', y: 'first pass', pick: r => [r.costPerSuccessUsd, r.firstPassRate], xFmt: v => `$${v.toFixed(3)}` },
  'latency-accepted': { label: 'Time / success vs accepted outcome', x: 's per success', y: 'accepted', pick: r => [r.timePerSuccessMs == null ? null : r.timePerSuccessMs / 1000, r.userAcceptanceRate], xFmt: v => `${Math.round(v)}s` },
};

/** Small bounded displacement keeps coincident marks separately selectable.
 * The exact values remain in each mark's accessible label and tooltip. */
export function scatterPositions(points: Array<{ x: number; y: number; radius: number }>, width: number, height: number, pad: number) {
  const placed: Array<{ x: number; y: number; radius: number }> = [];
  for (const p of points) {
    const offsets = [0, -17, 17, -34, 34, -51, 51];
    const candidates = offsets.flatMap(dy => offsets.map(dx => ({ x: Math.max(pad, Math.min(width - pad, p.x + dx)), y: Math.max(pad, Math.min(height - pad, p.y + dy)), radius: p.radius })));
    placed.push(candidates.find(c => placed.every(q => Math.hypot(c.x - q.x, c.y - q.y) >= c.radius + q.radius + 2)) ?? candidates[0]);
  }
  return placed;
}

/* ── v6.6.6.8 LB-01 — owner-adjustable evidence-map size ─────────────────────
   A UI preference only (localStorage), never model evidence or Project data.
   Changing it changes the plot's viewBox/CSS height — never rows, filters or
   selection. Expanded grows the PAGE (normal scroll), it never traps scroll. */
export type LeaderboardSize = 'compact' | 'standard' | 'expanded';
export const LEADERBOARD_SIZES: Record<LeaderboardSize, { label: string; plotH: number }> = {
  compact: { label: 'Compact', plotH: 240 },
  standard: { label: 'Standard', plotH: 350 },
  expanded: { label: 'Expanded', plotH: 520 },
};
const SIZE_KEY = 'locai:ui:leaderboard-size';
/** Pure read (no notify, no write). */
export function readLeaderboardSize(): LeaderboardSize {
  try { const v = localStorage.getItem(SIZE_KEY); return v === 'compact' || v === 'expanded' || v === 'standard' ? v : 'standard'; } catch { return 'standard'; }
}
/** Written only from the owner's change event. */
export function saveLeaderboardSize(v: LeaderboardSize): void { try { localStorage.setItem(SIZE_KEY, v); } catch { /* preference only */ } }

export function LeaderboardScatter({ rows, axes, selected, onSelect, size = 'standard' }: { rows: LeaderboardRow[]; axes: LeaderboardAxes; selected?: string; onSelect: (key: string | undefined) => void; size?: LeaderboardSize }) {
  const a = LEADERBOARD_AXES[axes];
  const { pts, missing, xMax } = useMemo(() => {
    const pts: Array<{ r: LeaderboardRow; x: number; y: number }> = [];
    const missing: LeaderboardRow[] = [];
    for (const r of rows) { const [x, y] = a.pick(r); if (x == null || y == null) missing.push(r); else pts.push({ r, x, y }); }
    return { pts, missing, xMax: Math.max(1e-9, ...pts.map(p => p.x)) };
  }, [rows, a]);
  const W = 640, H = LEADERBOARD_SIZES[size].plotH, P = 30;
  const sx = (x: number) => P + (x / xMax) * (W - P * 2), sy = (y: number) => H - P - y * (H - P * 2);
  const placed = scatterPositions(pts.map(p => ({ x: sx(p.x), y: sy(p.y), radius: 4 + Math.min(5, Math.sqrt(p.r.tasks)) })), W, H, P);
  return (
    <figure className="ledger-chart" data-ledger-chart="leaderboard" data-axes={axes}>
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={a.label} className="ledger-chart-svg" data-chart-size={size} style={{ height: `${H}px` }}>
        <line x1={P} y1={H - P} x2={W - P} y2={H - P} className="lc-axis" /><line x1={P} y1={P} x2={P} y2={H - P} className="lc-axis" />
        <text x={W - P} y={H - 8} textAnchor="end" className="lc-label">{a.x} →</text>
        <text x={8} y={P - 10} className="lc-label">↑ {a.y}</text>
        <text x={P} y={H - P + 14} className="lc-tick">0</text><text x={W - P} y={H - P + 14} textAnchor="end" className="lc-tick">{a.xFmt(xMax)}</text>
        <text x={P - 6} y={P + 4} textAnchor="end" className="lc-tick">1</text>
        {pts.map((p, i) => (
          <g key={p.r.key} data-chart-point={p.r.key} className={`lc-point ${selected === p.r.key ? 'is-selected' : ''} is-${p.r.strength} ${p.r.eligibility?.eligible===false?'lb-ineligible':''}`}
            onClick={() => onSelect(selected === p.r.key ? undefined : p.r.key)}
            onKeyDown={e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onSelect(selected === p.r.key ? undefined : p.r.key); } }}
            role="button" tabIndex={0} aria-label={`${p.r.model}: ${a.x} ${a.xFmt(p.x)}, ${a.y} ${Math.round(p.y * 100)} percent, ${p.r.tasks} observed tasks`}>
            <circle cx={placed[i].x} cy={placed[i].y} r={placed[i].radius} fill={PROVIDER_TINT[p.r.provider as keyof typeof PROVIDER_TINT] ?? 'var(--accent)'} />
            {selected === p.r.key && <text x={placed[i].x} y={Math.max(P + 15, placed[i].y - 12)} textAnchor={placed[i].x > W / 2 ? 'end' : 'start'} className="lc-selected-label">{p.r.model.length > 26 ? `${p.r.model.slice(0, 23)}…` : p.r.model}</text>}
            <title>{`${p.r.model} · ${a.x} ${a.xFmt(p.x)} · ${a.y} ${Math.round(p.y * 100)}% · ${p.r.tasks} tasks`}</title>
          </g>
        ))}
      </svg>
      <div className="lc-legend" aria-label="Plotted models">
        {pts.map(p => <button key={p.r.key} type="button" className={selected === p.r.key ? 'is-selected' : ''} onClick={() => onSelect(selected === p.r.key ? undefined : p.r.key)} title={`${p.r.model} · ${p.r.tasks} observed tasks`}>
          <i aria-hidden style={{ background: PROVIDER_TINT[p.r.provider as keyof typeof PROVIDER_TINT] ?? 'var(--accent)' }} /><span>{p.r.model}</span><small>{p.r.tasks} tasks</small>
        </button>)}
      </div>
      <figcaption className="hub-fine">
        {a.label}. Same rows as the table below. Dot size = observed tasks. Depth in the spatial view = task volume (log) for sample strength, confidence for the cost/time lenses.{missing.length ? <> Not plotted (Unknown on an axis): <span data-chart-missing>{missing.map(r => r.model).join(', ')}</span>.</> : null}
      </figcaption>
    </figure>
  );
}

// ── G3 — Published Pricing comparison (text-token rows only) ────────────────

export type PriceBasis = 'input' | 'output' | 'cached';
const BASIS: Record<PriceBasis, (r: PublishedPriceRow) => number | undefined> = { input: r => r.inputPerM, output: r => r.outputPerM, cached: r => r.cachedInputPerM };

export function PriceCompareChart({ rows, basis }: { rows: PublishedPriceRow[]; basis: PriceBasis }) {
  const text = rows.filter(r => r.unit === 'text-tokens');
  const known = text.map(r => ({ r, v: BASIS[basis](r) })).filter((x): x is { r: PublishedPriceRow; v: number } => x.v !== undefined);
  const unknown = text.filter(r => BASIS[basis](r) === undefined);
  const max = Math.max(1e-9, ...known.map(k => k.v));
  const bar = ({ r, v }: { r: PublishedPriceRow; v: number }) => <div key={`${r.provider}:${r.model}`} className={`lc-bar-row is-${r.status}`} data-chart-bar={`${r.provider}:${r.model}`}>
    <span className="lc-bar-name hub-ell" title={r.model}>{r.model}</span>
    <span className="lc-bar-track"><span className="lc-bar" style={{ width: `${Math.max(1, (v / max) * 100)}%` }} /></span>
    <span className="lc-bar-val">${v < 1 ? v.toFixed(3) : v.toFixed(2)}</span>
  </div>;
  return (
    <figure className="ledger-chart" data-ledger-chart="pricing" data-basis={basis}>
      <div className="lc-bars">{known.slice(0, 12).map(bar)}</div>
      {known.length > 12 && <details className="lc-more"><summary>Show {known.length - 12} more models in this comparison</summary><div className="lc-bars">{known.slice(12).map(bar)}</div></details>}
      <figcaption className="hub-fine">USD per 1M {basis === 'cached' ? 'cached input' : basis} tokens, same filtered rows as the table.{unknown.length ? <> Unknown (not drawn as $0): <span data-chart-missing>{unknown.map(r => r.model).join(', ')}</span>.</> : null}</figcaption>
    </figure>
  );
}

/** Creative models, each in its OWN unit. Never mixed with text-token bars. */
export function CreativeUnitCharts({ items }: { items: Array<{ model: string; price: CreativePrice }> }) {
  const groups = (['per image', 'per second of video', 'per video'] as const).map(unit => ({ unit, list: items.filter(i => i.price.status === 'exact' && i.price.unit === unit) })).filter(g => g.list.length);
  if (!groups.length) return null;
  return (
    <div className="lc-creative" data-ledger-chart="creative">
      {groups.map(g => {
        const max = Math.max(1e-9, ...g.list.flatMap(i => i.price.points.map(p => p.usd)));
        return (
          <figure key={g.unit} className="ledger-chart" data-creative-unit={g.unit}>
            <div className="lc-bars">
              {g.list.flatMap(i => i.price.points.map(p => (
                <div key={`${i.model}:${p.label}`} className="lc-bar-row" data-chart-bar={`${i.model}:${p.label}`}>
                  <span className="lc-bar-name hub-ell" title={i.model}>{i.model} · {p.label === 'any' ? 'any size' : p.label}</span>
                  <span className="lc-bar-track"><span className="lc-bar" style={{ width: `${Math.max(1, (p.usd / max) * 100)}%` }} /></span>
                  <span className="lc-bar-val">${p.usd}</span>
                </div>
              )))}
            </div>
            <figcaption className="hub-fine">USD {g.unit}, by resolution — compared only with other models billed {g.unit}.</figcaption>
          </figure>
        );
      })}
    </div>
  );
}
