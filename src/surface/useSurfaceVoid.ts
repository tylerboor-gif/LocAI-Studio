/* ── useSurfaceVoid (v6.8.5.2 Gate E) ────────────────────────────────────────────────────────────────
 *
 * Reports one element's viewport rounded rectangle to the Surface Field while `active`, so the honeycomb bends around it
 * (voidField.ts). Measurement happens on real layout change only: the element's ResizeObserver (open, close, dock, a
 * multiline draft that grows the box), its entrance animation ending, window resize and scroll, and a host's explicit SURFACE_LAYOUT_EVENT
 * when it repositions the opening. A typed character that does not change the box does
 * not reach the field. Returns what the field can do for it: 'live' deformation, or 'static' (reduced motion, Canvas2D,
 * GPU busy, no field), so the element can say which it is (data-void-deform) and never claim deformation it lacks.
 */
import { useEffect, useRef, useSyncExternalStore, type RefObject } from 'react';
import { claimVoid, releaseVoid, subscribeVoid, voidRenderMode, type VoidRenderMode } from './voidField';

/** A host that MOVES a void without resizing it (the dock placing the Mini) says so with this window event. */
export const SURFACE_LAYOUT_EVENT = 'locai:surface-layout';

export function useSurfaceVoid(ref: RefObject<HTMLElement | null>, active: boolean): VoidRenderMode {
  const owner = useRef<symbol>(Symbol('surface-void'));
  const mode = useSyncExternalStore(subscribeVoid, voidRenderMode, () => 'static' as const);
  useEffect(() => {
    const el = ref.current, me = owner.current;
    if (!active || !el || typeof window === 'undefined') { releaseVoid(me); return; }
    let raf = 0;
    const measure = () => {
      raf = 0;
      if (!el.isConnected) { releaseVoid(me); return; }
      const b = el.getBoundingClientRect();
      const style = typeof getComputedStyle === 'function' ? getComputedStyle(el) : null;
      const r = parseFloat(style?.borderTopLeftRadius ?? '') || 0;
      const hidden = b.width < 1 || b.height < 1 || style?.visibility === 'hidden' || style?.display === 'none';
      // Size from the layout box, centre from the painted box: the entrance animation's centred scale changes neither,
      // so the field gets the opening's final geometry from the first frame instead of a shrunken one.
      const w = el.offsetWidth || b.width, h = el.offsetHeight || b.height, cx = b.left + b.width / 2, cy = b.top + b.height / 2;
      if (hidden) releaseVoid(me); else claimVoid(me, { x: cx - w / 2, y: cy - h / 2, w, h, r });
    };
    const schedule = () => { if (!raf) raf = requestAnimationFrame(measure); };
    // The opening's own entrance animation (a transform) and a docked dialog's placement move the box without resizing
    // it, which ResizeObserver never reports: the final geometry is taken when the element's own animation ends.
    const settled = (e: Event) => { if (e.target === el) schedule(); };
    measure();
    const ro = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(schedule);
    ro?.observe(el);
    el.addEventListener('animationend', settled); el.addEventListener('transitionend', settled);
    window.addEventListener('resize', schedule);
    window.addEventListener('scroll', schedule, true);
    window.addEventListener(SURFACE_LAYOUT_EVENT, schedule);
    return () => {
      window.removeEventListener(SURFACE_LAYOUT_EVENT, schedule);
      if (raf) cancelAnimationFrame(raf);
      el.removeEventListener('animationend', settled); el.removeEventListener('transitionend', settled);
      ro?.disconnect(); window.removeEventListener('resize', schedule); window.removeEventListener('scroll', schedule, true);
      releaseVoid(me);
    };
  }, [ref, active]);
  return mode;
}
