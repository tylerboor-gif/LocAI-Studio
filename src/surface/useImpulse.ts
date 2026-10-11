/* ── useImpulse (v5.0) ────────────────────────────────────────────────────────
 *
 * Lets a component ripple the surface from its own geometry.
 *
 * The pointer bus already ripples every raw click at the point of contact. This
 * hook is for the cases where the ripple should originate somewhere the cursor
 * is not: the centre of a nav item rather than the pixel you clicked, a Generate
 * button announcing that work finished, a route change radiating from the item
 * that caused it.
 *
 * WHAT IT DELIBERATELY IS NOT. It returns a plain function and holds no state,
 * so calling it never schedules a render. `useCallback` with an empty dependency
 * list is correct here rather than lazy: `emitImpulse` and the ref object are
 * both stable for the life of the component, so the identity never needs to
 * change and a consumer can safely put it in its own dependency arrays.
 */

import { useCallback, useRef } from 'react';
import { emitImpulse, IMPULSE_NAV, IMPULSE_EVENT, IMPULSE_CLICK } from './impulses';

type Kind = 'click' | 'nav' | 'event';

const KIND_ID: Record<Kind, number> = {
  click: IMPULSE_CLICK,
  nav: IMPULSE_NAV,
  event: IMPULSE_EVENT,
};

/**
 * Returns `[ref, ripple]`. Attach `ref` to the element the ripple should come
 * from, then call `ripple()` whenever it should be felt.
 *
 * If the ref is not attached — or the element is display:none, which on the
 * keep-alive pages is most of the app most of the time — `getBoundingClientRect`
 * returns an all-zero rect. That would ripple from the top-left corner of the
 * screen, which looks like a bug rather than a decoration, so a zero-area rect
 * emits nothing at all. A missing measurement produces a visible absence, never
 * a plausible wrong value (ARCHITECTURE, "AND THE FALLBACK IS THE REAL BUG").
 */
export function useImpulse<T extends HTMLElement = HTMLElement>(
  kind: Kind = 'click',
  strength = 1,
): [React.RefObject<T | null>, () => void] {
  const ref = useRef<T | null>(null);
  const ripple = useCallback(() => {
    const el = ref.current;
    if (!el) return;
    const r = el.getBoundingClientRect();
    if (r.width === 0 && r.height === 0) return;
    emitImpulse(r.left + r.width / 2, r.top + r.height / 2, strength, KIND_ID[kind]);
  }, [kind, strength]);
  return [ref, ripple];
}

/** Ripple from an arbitrary point. For callers with coordinates but no element. */
export function rippleAt(x: number, y: number, kind: Kind = 'click', strength = 1): void {
  emitImpulse(x, y, strength, KIND_ID[kind]);
}

/** Ripple from an event's target rect — the common case for a click handler. */
export function rippleFromEvent(e: { currentTarget: Element }, kind: Kind = 'nav', strength = 1): void {
  const r = e.currentTarget.getBoundingClientRect();
  if (r.width === 0 && r.height === 0) return;
  emitImpulse(r.left + r.width / 2, r.top + r.height / 2, strength, KIND_ID[kind]);
}
