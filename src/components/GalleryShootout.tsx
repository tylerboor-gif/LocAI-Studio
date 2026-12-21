// ── GalleryShootout.tsx (v6.8.8.10 session 5, Gate B5; Ty 12-21, locked) — Welcome's hover shootout on Gallery's cards ──
// [Ty, 12-21: "bring Welcome's metadata shootout to Gallery cards".] The same intent gate as WelcomeLauncher.tsx's archive
// cards: it opens 140 ms after the pointer rests on a card (at once on keyboard focus) and closes 200 ms after the pointer
// leaves the card and the panel; a thin wire with a glowing node runs from the card's edge (right, or left when the right
// has no room in the window) to a frosted card with the entry's prompt, model, mode, space and date, and Open and Redo. It
// is placed on document.body and reuses Welcome's own `wl-ex-*` look. It goes the moment the wall scrolls, a card is
// clicked or dragged, or the detail view or the lightbox opens, so it never stands in the way of selecting or dragging.
import { useCallback, useEffect, useRef, useState, type FocusEvent, type MouseEvent as ReactMouseEvent } from 'react';
import { createPortal } from 'react-dom';

export const SHOOT_OPEN_MS = 140, SHOOT_CLOSE_MS = 200, SHOOT_PANEL_W = 296, SHOOT_GAP = 26;
export interface ShootFacts { id: string; prompt?: string; model?: string; mode?: string; space?: string; created?: number }
type Box = { left: number; top: number; right: number; bottom: number; width: number; height: number };
/** Which side of the card the panel opens on, and where (Welcome's rule). Pure. */
export function shootPlace(rect: Box, view: { width: number; height: number }, w = SHOOT_PANEL_W, gap = SHOOT_GAP): { side: 'left' | 'right'; x: number; y: number } {
  const side: 'left' | 'right' = rect.right + gap + w < view.width - 12 ? 'right' : 'left';
  const x = side === 'right' ? rect.right + gap : Math.max(12, rect.left - gap - w);
  const y = Math.max(12, Math.min(view.height - 12 - 250, rect.top + rect.height / 2 - 110));
  return { side, x, y };
}

export function useCardShootout({ onOpen, onRedo }: { onOpen: (id: string) => void; onRedo: (id: string) => void }) {
  const [shown, setShown] = useState<{ facts: ShootFacts; rect: Box } | null>(null);
  const openT = useRef<number | undefined>(undefined), closeT = useRef<number | undefined>(undefined);
  const clear = () => { window.clearTimeout(openT.current); window.clearTimeout(closeT.current); };
  const close = useCallback(() => { window.clearTimeout(openT.current); window.clearTimeout(closeT.current); setShown(null); }, []);
  const openNow = (facts: ShootFacts, el: HTMLElement) => { clear(); const r = el.getBoundingClientRect(); setShown({ facts, rect: { left: r.left, top: r.top, right: r.right, bottom: r.bottom, width: r.width, height: r.height } }); };
  const scheduleClose = () => { window.clearTimeout(openT.current); window.clearTimeout(closeT.current); closeT.current = window.setTimeout(() => setShown(null), SHOOT_CLOSE_MS); };
  useEffect(() => () => clear(), []);
  /** Spread on a card: its hover and focus open the shootout; leaving closes it after the grace. */
  const bind = (facts: ShootFacts) => ({
    onMouseEnter: (e: ReactMouseEvent<HTMLElement>) => { const el = e.currentTarget; clear(); openT.current = window.setTimeout(() => openNow(facts, el), SHOOT_OPEN_MS); },
    onMouseLeave: () => scheduleClose(),
    onFocus: (e: FocusEvent<HTMLElement>) => { if (e.target === e.currentTarget) openNow(facts, e.currentTarget); },
    onBlur: () => scheduleClose(),
  });
  let node = null;
  if (shown && typeof document !== 'undefined') {
    const { facts: f, rect } = shown, p = shootPlace(rect, { width: window.innerWidth, height: window.innerHeight });
    const span = Math.max(22, p.side === 'right' ? p.x - rect.right : rect.left - (p.x + SHOOT_PANEL_W));
    const when = f.created ? new Date(f.created).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' }) : '';
    const rows = [f.model ? ['Model', f.model] : null, f.mode ? ['Mode', f.mode.replace(/-/g, ' ')] : null, f.space ? ['Space', f.space] : null, when ? ['Created', when] : null].filter((x): x is string[] => !!x);
    node = createPortal(
      <div className="wl-ex-layer gal-shoot" data-gal-shootout={f.id} data-side={p.side}>
        <svg className="wl-ex-wire" aria-hidden="true" style={{ left: Math.min(rect.right, p.x + (p.side === 'left' ? SHOOT_PANEL_W : 0)), top: rect.top, width: span + 2, height: rect.height }}>
          <path d={p.side === 'right' ? `M2,${rect.height / 2} H${span}` : `M${span},${rect.height / 2} H2`} className="wl-ex-wire-path" />
          <circle cx={p.side === 'right' ? 2 : span} cy={rect.height / 2} r="2.5" className="wl-ex-wire-node" />
        </svg>
        <div className={`wl-ex-panel ${p.side}`} role="dialog" aria-label="Entry details" style={{ left: p.x, top: p.y, width: SHOOT_PANEL_W }} onMouseEnter={() => clear()} onMouseLeave={scheduleClose}>
          <div className="wl-ex-rows">
            <div className="wl-ex-row" style={{ ['--i' as string]: 0 }}><span className="wl-ex-dt">Prompt</span><span className="wl-ex-dd wl-ex-prompt">{f.prompt || '(no prompt)'}</span></div>
            {rows.map(([k, v], i) => <div key={k} className="wl-ex-row" style={{ ['--i' as string]: i + 1 }}><span className="wl-ex-dt">{k}</span><span className="wl-ex-dd">{v}</span></div>)}
          </div>
          <div className="wl-ex-actions">
            <button type="button" className="wl-ex-cta ghost" data-gal-shoot-open onClick={e => { e.stopPropagation(); close(); onOpen(f.id); }}>Open</button>
            <button type="button" className="wl-ex-cta" data-gal-shoot-redo onClick={e => { e.stopPropagation(); close(); onRedo(f.id); }}><span aria-hidden>↻</span> Redo</button>
          </div>
        </div>
      </div>, document.body);
  }
  return { bind, close, node, openId: shown?.facts.id ?? null };
}
