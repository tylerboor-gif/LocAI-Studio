// ── components/WidgetBoard.tsx (v5.2.7) ──────────────────────────────────────
//
// Ty: "the layout clutter is truly stressing me out. Would it be possible to
// have the panes behave as moveable widgets? Sort of like rearranging your
// phone's Home Screen. Bonus points if we can resize… testing this in the
// accounts tab will lay really good groundwork for building a more interactive
// space when we design the Hub."
//
// That last sentence is why this is a shared component rather than a bit of
// Account page code. A pane you can move, size and have remembered is exactly
// the primitive a Hub roster needs, and building it twice is how the two end up
// disagreeing.
//
// ⚠️ A GRID, NOT FREE POSITIONING. Free-floating boxes demo beautifully and
// become unusable the moment the window changes width: absolute coordinates
// captured at 1600px put half your panes off-screen at 1200px, and nothing in
// the layout can reflow because nothing knows what "next to" means. Every widget
// here occupies whole columns of a 12-column grid and a whole number of row
// units, so a narrower window re-flows instead of clipping, and a phone gets one
// column without anyone writing a phone layout.
//
// The layout is DATA — an order and a span per widget id — so it persists, it
// can be reset, and the Hub can later hand it a different set of ids without
// this file knowing anything about accounts.

import { useCallback, useEffect, useRef, useState } from 'react';
import { AccountSurface } from './AccountSurface';

export interface WidgetDef {
  /** Stable across renders and versions: the persisted layout is keyed by it. */
  id: string;
  /** Shown on the drag handle. */
  title: string;
  /** Columns out of 12 when nothing has been saved. */
  defaultSpan?: number;
  node: React.ReactNode;
}

export interface WidgetLayout {
  /** Widget ids, in the order they appear. */
  order: string[];
  /** Columns out of 12, per id. */
  spans: Record<string, number>;
}

/**
 * ⚠️ v5.2.7.1 — THE COLUMN COUNT FOLLOWS THE WINDOW.
 *
 * Ty: everything justified right with unusable space on the left, and no more
 * than two widgets per row when smaller ones would have fitted. Both come from
 * the same thing — a FIXED twelve columns with spans authored for a wide
 * window. A pane declared at 6 is half the grid at any width, so at 1900px the
 * board could only ever be two-up.
 *
 * The grid now has 12 columns above 1500px, 8 between 1100 and 1500, and 1
 * below. Spans stay PROPORTIONS and are scaled into whatever the current grid
 * is, so the "next to" problem never appears: nothing stores a position, only a
 * relative width, and a narrower grid re-flows rather than clipping. That is
 * exactly the property that made a grid the right call, and it survives.
 *
 * `MIN_SPAN` is a quarter of the grid rather than a fixed 3, so the smallest
 * pane is a quarter at any width instead of a third at one and an eighth at
 * another.
 */
const BASE_COLS = 12;

function colsForWidth(w: number): number {
  if (w < 1100) return 1;
  if (w < 1500) return 8;
  return 12;
}

/** A span authored against the 12-column base, scaled into the live grid. */
function scaleSpan(span: number, cols: number): number {
  if (cols === 1) return 1;
  const scaled = Math.round((span / BASE_COLS) * cols);
  return Math.max(Math.ceil(cols / 4), Math.min(cols, scaled));
}

function loadLayout(key: string): WidgetLayout | null {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return null;
    const v = JSON.parse(raw) as WidgetLayout;
    if (!Array.isArray(v.order) || typeof v.spans !== 'object') return null;
    return v;
  } catch {
    return null;
  }
}

/**
 * Merges a saved layout with the widgets that actually exist NOW.
 *
 * ⚠️ This is the part that matters for longevity. A saved layout is a snapshot
 * of a build that has since changed: panes get added, removed and renamed. If
 * the saved order were treated as authoritative, a new pane would be invisible
 * until the user reset their layout — which is exactly the class of bug this
 * project keeps finding, where the stored value silently outranks the truth.
 * So: saved order first, for the ids that still exist; then anything new,
 * appended in its declared position; and unknown ids dropped.
 */
export function reconcileWidgetLayout(defs: WidgetDef[], saved: WidgetLayout | null): WidgetLayout {
  const live = new Set(defs.map(d => d.id));
  const order = [...new Set((Array.isArray(saved?.order)?saved.order:[]).filter(id => live.has(id)))];
  for (const d of defs) if (!order.includes(d.id)) order.push(d.id);
  const spans: Record<string, number> = {};
  for (const d of defs) {
    const s = saved?.spans?.[d.id];
    spans[d.id] = typeof s === 'number' && Number.isFinite(s) && s >= 2 && s <= BASE_COLS
      ? s
      : (d.defaultSpan ?? BASE_COLS);
  }
  return { order, spans };
}

export function WidgetBoard({ storageKey, widgets }: {
  /** Per space, so xAI's arrangement is not GPT's. */
  storageKey: string;
  widgets: WidgetDef[];
}) {
  const [layout, setLayout] = useState<WidgetLayout>(() => reconcileWidgetLayout(widgets, loadLayout(storageKey)));
  const [editing, setEditing] = useState(false);
  const [dragId, setDragId] = useState<string | null>(null);
  const dragOver = useRef<string | null>(null);
  const gridRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const grid = gridRef.current; if (!grid) return;
    const measure = (el: Element) => {
      const item = el.parentElement; if (!item) return;
      const rows = Math.ceil((el.getBoundingClientRect().height + 12) / 16);
      item.style.gridRowEnd = 'span ' + Math.max(1, rows);
    };
    const observer = new ResizeObserver(entries => { for (const e of entries) measure(e.target); });
    grid.querySelectorAll('.wb-measure').forEach(el => { measure(el); observer.observe(el); });
    return () => observer.disconnect();
  }, [widgets.map(w => w.id).join('|'), editing]);

  // Re-reconcile when the set of widgets changes — see the note on `reconcile`.
  const ids = widgets.map(w => w.id).join('|');
  useEffect(() => { setLayout(reconcileWidgetLayout(widgets, loadLayout(storageKey))); }, [storageKey]);
  useEffect(() => {
    setLayout(prev => reconcileWidgetLayout(widgets, prev));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ids]);

  const persist = useCallback((next: WidgetLayout) => {
    setLayout(next);
    try { localStorage.setItem(storageKey, JSON.stringify(next)); } catch { /* private mode */ }
  }, [storageKey]);

  function move(from: string, to: string) {
    if (from === to) return;
    const order = [...layout.order];
    const i = order.indexOf(from);
    const j = order.indexOf(to);
    if (i < 0 || j < 0) return;
    order.splice(i, 1);
    order.splice(j, 0, from);
    persist({ ...layout, order });
  }

  function resize(id: string, delta: number) {
    // Stored against the 12-column base whatever the window is doing, so an
    // arrangement made on a laptop still means the same thing on a monitor.
    const span = Math.max(3, Math.min(BASE_COLS, (layout.spans[id] ?? BASE_COLS) + delta));
    persist({ ...layout, spans: { ...layout.spans, [id]: span } });
  }

  /* The live column count. Re-read on resize rather than through a media query,
     because the SPANS have to be scaled in JS — CSS can change the grid but it
     cannot rescale a per-widget span that is stored as data. */
  const [cols, setCols] = useState(() => colsForWidth(window.innerWidth));
  useEffect(() => {
    const onResize = () => setCols(colsForWidth(window.innerWidth));
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  const byId = new Map(widgets.map(w => [w.id, w]));

  return (
    <div className="wb-board account-widget-board">
      <div className="wb-bar">
        {/* v5.2.7.1 — a real button. As a ghost it read as a caption and Ty
            asked for it to stand out; it is the only route to the layout. */}
        <button
          className={`btn ${editing ? 'btn-primary' : 'btn-secondary'} wb-arrange`}
          onClick={() => setEditing(e => !e)}
          aria-pressed={editing}
        >{editing ? '✓ Done arranging' : '⠿ Arrange panes'}</button>
        {editing && (
          <>
            <span className="wb-hint">
              Drag a pane by its title to reorder. Use ← → to make it narrower or wider.
              Your arrangement is remembered per space.
            </span>
            <button
              className="btn btn-ghost"
              onClick={() => {
                try { localStorage.removeItem(storageKey); } catch { /* private mode */ }
                setLayout(reconcileWidgetLayout(widgets, null));
              }}
            >Reset</button>
          </>
        )}
      </div>

      <div ref={gridRef} className="wb-grid" style={{ gridAutoRows: 4, gap: 12, alignItems: 'start', gridAutoFlow: 'dense', gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))` }}>
        {layout.order.map(id => {
          const w = byId.get(id);
          if (!w) return null;
          const span = scaleSpan(layout.spans[id] ?? BASE_COLS, cols);
          return (
            <section
              key={id}
              data-widget-id={id}
              className={`wb-item${dragId === id ? ' wb-dragging' : ''}`}
              style={{ gridColumn: `span ${span}` }}
              onDragOver={e => {
                if (!editing || !dragId) return;
                e.preventDefault();
                dragOver.current = id;
              }}
              onDrop={e => {
                if (!editing || !dragId) return;
                e.preventDefault();
                move(dragId, id);
                setDragId(null);
              }}
            >
              <AccountSurface as="div" className="wb-measure" style={{display:'flow-root'}}>
              {editing && (
                <div
                  className="wb-handle"
                  draggable
                  onDragStart={() => setDragId(id)}
                  onDragEnd={() => setDragId(null)}
                  /* Keyboard parity is not a nicety here: a drag handle with no
                     keyboard path is a control that does not exist for anyone
                     using one, and this is the ONLY way to reach the layout. */
                  tabIndex={0}
                  role="button"
                  aria-label={`${w.title}. Arrow keys resize, or drag to reorder.`}
                  onKeyDown={e => {
                    if (e.key === 'ArrowLeft') { e.preventDefault(); resize(id, -1); }
                    if (e.key === 'ArrowRight') { e.preventDefault(); resize(id, 1); }
                    if (e.key === 'ArrowUp') {
                      e.preventDefault();
                      const i = layout.order.indexOf(id);
                      if (i > 0) move(id, layout.order[i - 1]);
                    }
                    if (e.key === 'ArrowDown') {
                      e.preventDefault();
                      const i = layout.order.indexOf(id);
                      if (i < layout.order.length - 1) move(id, layout.order[i + 1]);
                    }
                  }}
                >
                  <span className="wb-grip" aria-hidden>⠿</span>
                  <span className="wb-title">{w.title}</span>
                  <span className="wb-size">
                    <button type="button" className="wb-size-btn" aria-label="Narrower" onClick={() => resize(id, -1)}>←</button>
                    <span>{Math.round(((layout.spans[id] ?? BASE_COLS) / BASE_COLS) * 100)}%</span>
                    <button type="button" className="wb-size-btn" aria-label="Wider" onClick={() => resize(id, 1)}>→</button>
                  </span>
                </div>
              )}
              {w.node}
              </AccountSurface>
            </section>
          );
        })}
      </div>
    </div>
  );
}
