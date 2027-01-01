// ── tai/StageReadoutDrawer.tsx (v6.8.8.10 session 5, Gate A; Ty 12-21, locked) — the stage's readout and its Visuals drawer ──
// [Ty, 12-21: the fixed left "TIA Companion" pane is gone; TIA and the composer are centred on the stage. The upper-right
// readout (QUALITY · FRAME RATE · ENERGY · FOCUS · BLOOM) stays; hovering it shows a pull handle, "Visuals"; a click slides
// the graphics panel out as a floating drawer anchored to the readout, pinned, never moving the orb or the stage. Unpinned,
// moving the mouse off the readout and the drawer closes it; Escape closes it.] The drawer is a fixed layer placed on the
// app shell (a glass surface's backdrop filter would trap it), measured from the readout and kept beside it on resize.
// v6.9 session 7 (B4; Ty): the readout sits in the page's header row (`seat`, TestLabShell), the same figures, handle and
// drawer; without a header row (standalone) it stays over the stage. The handle hangs under the readout, so the row keeps
// its height; with no figures to show (she is docked or asleep) the handle itself is what sits there.
import { useCallback, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { onShell } from '../ui';

/** How long the mouse may be off the readout and the drawer before an unpinned drawer closes (the Welcome shootout's grace). */
export const DRAWER_CLOSE_GRACE_MS = 200;
type Place = { top: number; right: number; maxH: number };
/** Where the drawer sits under the readout's box: its right edge on the readout's, its top just below, within the window. Pure. */
export function drawerPlace(readout: { top: number; bottom: number; right: number }, view: { width: number; height: number }, gap = 8): Place {
  const n = (v: number, d: number) => (Number.isFinite(v) ? v : d);   // a window with no size (a test DOM) places it at the corner
  const top = Math.round(Math.max(8, n(readout.bottom, 0) + gap)), right = Math.round(Math.max(8, n(view.width, 0) - n(readout.right, 0)));
  return { top, right, maxH: Math.max(200, Math.round(n(view.height, 0) - top - 12)) };
}

export function StageReadoutDrawer({ hud, children, title = 'Visuals', seat = null }: { hud: ReactNode; children: ReactNode; title?: string; seat?: HTMLElement | null }) {
  const [open, setOpen] = useState(false), [pinned, setPinned] = useState(true), [place, setPlace] = useState<Place | null>(null);
  const dock = useRef<HTMLDivElement | null>(null), drawer = useRef<HTMLDivElement | null>(null), handle = useRef<HTMLButtonElement | null>(null);
  const leaveTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const cancelLeave = () => { if (leaveTimer.current) { clearTimeout(leaveTimer.current); leaveTimer.current = null; } };
  const close = useCallback((focus = false) => { cancelLeave(); setOpen(false); if (focus) handle.current?.focus(); }, []);
  const toggle = () => { cancelLeave(); if (open) { close(); return; } setPinned(true); setOpen(true); };
  // unpinned: leaving both the readout and the drawer closes it after a short grace; coming back cancels
  const onLeave = () => { if (!open || pinned) return; cancelLeave(); leaveTimer.current = setTimeout(() => { leaveTimer.current = null; setOpen(false); }, DRAWER_CLOSE_GRACE_MS); };
  useEffect(() => () => cancelLeave(), []);
  useEffect(() => {
    if (!open) return;
    // a popover or a list opened from inside the drawer takes its own Escape first
    const onKey = (e: KeyboardEvent) => { if (e.key !== 'Escape') return; const t = e.target as HTMLElement | null; if (t?.closest?.('.ui-popover, [role="listbox"]')) return; e.stopPropagation(); close(true); };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [open, close]);
  useLayoutEffect(() => {
    if (!open) { setPlace(null); return; }
    const measure = () => { const r = dock.current?.getBoundingClientRect(), h = handle.current?.getBoundingClientRect(); if (!r) return; const next = drawerPlace({ top: r.top, right: r.right, bottom: Math.max(r.bottom, h?.bottom ?? r.bottom) }, { width: window.innerWidth, height: window.innerHeight });
      setPlace(p => (p && p.top === next.top && p.right === next.right && p.maxH === next.maxH ? p : next)); };
    measure();
    const ro = typeof ResizeObserver !== 'undefined' && dock.current ? new ResizeObserver(measure) : null;
    if (ro && dock.current) ro.observe(dock.current);
    window.addEventListener('resize', measure); window.addEventListener('scroll', measure, true);
    return () => { ro?.disconnect(); window.removeEventListener('resize', measure); window.removeEventListener('scroll', measure, true); };
  }, [open, seat]);
  const layer = open ? (
    <div ref={drawer} className="taui-drawer" role="dialog" aria-modal="false" aria-label={`${title} drawer`} data-taui-drawer={pinned ? 'pinned' : 'unpinned'}
      style={place ? { top: place.top, right: place.right, maxHeight: place.maxH } : { visibility: 'hidden' }} onMouseEnter={cancelLeave} onMouseLeave={onLeave}>
      <header className="taui-drawer-head">
        <h3>{title}</h3>
        <button type="button" className={`ui-detail-pill taui-drawer-pin${pinned ? ' is-on' : ''}`} aria-pressed={pinned} data-taui-drawer-pin={pinned ? 'pinned' : 'unpinned'}
          title={pinned ? 'Unpin: the drawer closes when the mouse leaves it and the readout' : 'Pin: the drawer stays open'} onClick={() => setPinned(p => !p)}>{pinned ? 'Pinned' : 'Unpinned'}</button>
      </header>
      <div className="taui-drawer-body">{children}</div>
    </div>
  ) : null;
  const readout = (
    <div ref={dock} className="taui-readout-dock" data-taui-readout-dock={open ? 'open' : 'closed'} data-figures={hud ? 'on' : 'off'} onMouseEnter={cancelLeave} onMouseLeave={onLeave}>
      {hud}
      <button ref={handle} type="button" className="taui-drawer-handle" aria-haspopup="dialog" aria-expanded={open} data-taui-drawer-handle onClick={toggle}>{title} <span aria-hidden="true">{open ? '▴' : '▾'}</span></button>
      {layer && onShell(layer)}
    </div>
  );
  const slot = <div className="taui-hud-slot" data-taui-hud={seat ? 'header' : 'stage'}>{readout}</div>;
  return seat ? createPortal(slot, seat) : slot;
}
