import { useLayoutEffect, type RefObject } from 'react';
import { horizon, GEOMETRY, subscribeHorizon } from './horizon/horizonBus';

/** Dock destination; only measured occupied chrome contributes (every route; v6.8.5.3 Gate A). */
export function taiDockLeft(viewport: number, dockWidth: number, occupiedLeft: number, occupiedRight = viewport, margin = 16): number {
  return Math.max(margin, Math.min(occupiedLeft + margin, occupiedRight - dockWidth - margin, viewport - dockWidth - margin));
}
type Rect = { left: number; top: number; right: number; bottom: number };
/** Whole visual footprint, including glow. Bottom/left first preserves the accepted dock's direction. */
export function taiDockRegion(width: number, height: number, size: { width: number; height: number }, occupied: Rect[], margin = 16): { left: number; top: number } | null {
  const maxX = width - size.width - margin, maxY = height - size.height - margin;
  if (maxX < margin || maxY < margin) return null;
  const xs = [margin, maxX], ys = [maxY, margin];
  for (const r of occupied) { xs.push(r.right + margin, r.left - size.width - margin); ys.push(r.top - size.height - margin, r.bottom + margin); }
  for (const top of [...new Set(ys)].sort((a,b)=>b-a)) for (const left of [...new Set(xs)].sort((a,b)=>a-b)) {
    if (left < margin || left > maxX || top < margin || top > maxY) continue;
    if (occupied.every(r => left + size.width + margin <= r.left || left >= r.right + margin || top + size.height + margin <= r.top || top >= r.bottom + margin)) return { left, top };
  }
  return null;
}
const PANES = '.sidebar, .srail-zone .srail, .preview-zone, .hub-worker-inspector, .hub-stage, .taui-rail-context, [role="dialog"], [role="alertdialog"], [aria-modal="true"], .locai-popover';
/** v6.8.5.3 Gate A — fired by the persistent TAI host after the app shell commits a route. The Mini stays where it is
 *  through the change and re-measures once the destination's real layout has settled; it never assumes a layout. */
export const TAI_ROUTE_EVENT = 'locai:route-committed';

export function useTaiDock(active: boolean, reduced: boolean, ref: RefObject<HTMLDivElement | null>): void {
  useLayoutEffect(() => {
    const orb = ref.current, dock = orb?.closest<HTMLElement>('.tai-dock');
    if (!active || !dock || !orb) return;
    let animation: Animation | null = null, placed = false, scheduled: number | null = null;
    const observed = new Set<HTMLElement>();
    const queue = () => { if (scheduled == null) scheduled = requestAnimationFrame(() => { scheduled = null; place(); }); };
    const ro = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(queue);
    const place = () => {
      const panes = Array.from(document.querySelectorAll<HTMLElement>(PANES)).filter(el => !dock.contains(el) && !el.contains(dock));
      for (const el of observed) if (!panes.includes(el)) { ro?.unobserve(el); observed.delete(el); }
      const occupied = panes.flatMap(el => {
        if (!observed.has(el)) { ro?.observe(el); observed.add(el); }
        const r = el.getBoundingClientRect(), style = getComputedStyle(el);
        return r.width > 0 && r.height > 0 && style.visibility !== 'hidden' && style.display !== 'none' ? [r] : [];
      });
      const first = dock.getBoundingClientRect();
      // Match dockRing.ts (2.4 × compact shell radius × horizon scale), independent of FLIP transforms.
      const scale = Math.max(1, 2.4 * 0.42 * GEOMETRY.horizonToShell * horizon.state.settings.size), preferred = window.innerWidth <= 640 ? 132 : 164;
      let region: ReturnType<typeof taiDockRegion> = null, size = preferred;
      const actions = dock.querySelector<HTMLElement>('.tai-dock-actions');
      const oldWidth = dock.style.width, oldOrbWidth = orb.style.width, oldOrbHeight = orb.style.height;
      for (const candidate of [preferred, 96, 64, 48]) {
        size = candidate;
        dock.style.width = `${size}px`; orb.style.width = orb.style.height = `${size}px`;
        const actionsHeight = (actions?.offsetHeight ?? 28) + 8;
        region = taiDockRegion(window.innerWidth, window.innerHeight, { width: Math.max(size * scale, actions?.offsetWidth ?? 0), height: size * scale + actionsHeight }, occupied);
        if (region) break;
      }
      dock.dataset.taiDockPlacement = region ? 'clear' : 'no-safe-region';
      // A viewport-covering modal has no valid region. Keep the last placement rather than inventing a new overlay.
      if (!region) { dock.style.width = oldWidth; orb.style.width = oldOrbWidth; orb.style.height = oldOrbHeight; return; }
      const overhang = size * (scale - 1) / 2;
      animation?.cancel();
      dock.style.width = `${size}px`; orb.style.width = orb.style.height = `${size}px`;
      const left = `${region.left + overhang}px`, top = `${region.top + overhang}px`;
      if (dock.style.left === left && dock.style.top === top) return;
      dock.style.right = dock.style.bottom = 'auto'; dock.style.left = left; dock.style.top = top;
      const last = dock.getBoundingClientRect();
      if (placed && !reduced && dock.animate && (first.left !== last.left || first.top !== last.top)) {
        animation = dock.animate([{ transform: `translate(${first.left-last.left}px, ${first.top-last.top}px)` }, { transform: 'none' }], { duration: 280, easing: 'ease-out' });
        horizon.trackTransition(animation);
      }
      placed = true;
    };
    place();
    let ringSize = horizon.state.settings.size;
    const unsubscribe = subscribeHorizon(() => { if (ringSize !== horizon.state.settings.size) { ringSize = horizon.state.settings.size; queue(); } });
    const mo = typeof MutationObserver === 'undefined' ? null : new MutationObserver(records => {
      if (records.some(r => !dock.contains(r.target) && (r.type === 'attributes' ? r.target instanceof Element && r.target.matches(`${PANES}, .srail-zone, .app-shell`) : [...r.addedNodes, ...r.removedNodes].some(n => n instanceof Element && (n.matches(PANES) || n.querySelector(PANES)))))) queue();
    });
    mo?.observe(document.body, { attributes: true, childList: true, subtree: true, attributeFilter: ['class', 'hidden', 'open', 'style', 'data-rail', 'data-space'] });
    // Overlay rails move by CSS transform without resizing. Re-measure their final footprint.
    const transition = (e: TransitionEvent) => { if (e.target instanceof Element && e.target.matches(PANES)) queue(); };
    document.addEventListener('transitionend', transition);
    window.addEventListener('resize', queue);
    // A route commit: wait one frame for the destination to lay out, then measure on the next (bounded, one move).
    let settle: number | null = null;
    const routed = () => { if (settle != null) cancelAnimationFrame(settle); settle = requestAnimationFrame(() => { settle = null; queue(); }); };
    window.addEventListener(TAI_ROUTE_EVENT, routed);
    return () => { window.removeEventListener(TAI_ROUTE_EVENT, routed); if (settle != null) cancelAnimationFrame(settle); unsubscribe(); ro?.disconnect(); mo?.disconnect(); window.removeEventListener('resize', queue); document.removeEventListener('transitionend', transition); if (scheduled != null) cancelAnimationFrame(scheduled); animation?.cancel(); };
  }, [active, reduced, ref]);
}
