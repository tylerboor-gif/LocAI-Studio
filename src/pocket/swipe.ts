// ── pocket/swipe.ts (v6.8.8.14 session 3, Gate 0.1) — a swipe back to her from Generate and Interact ──
//
// On Now a swipe to the right opens Generate and one to the left Interact; the same movement the other way brings him back. What a finger moves sideways itself keeps its
// movement: a slider, the thumb of a choice, a row that scrolls sideways, the Gallery's open picture.
const KEEPS = 'input[type=range],.seg,[role=slider],.gbig,.spine,[data-pager]';
export const SWIPE = Object.freeze({ far: 80, straight: 60, withinMs: 900 });
/** Is this movement free to be a swipe? No, when something between here and the screen moves sideways by itself. */
export function free(from: Element | null, root: Element): boolean {
  for (let e = from; e && e !== root; e = e.parentElement) {
    if (e.matches(KEEPS)) return false;
    if (e.scrollWidth > e.clientWidth + 1 && /auto|scroll/.test(getComputedStyle(e).overflowX)) return false;
  }
  return true;
}
/** `to`: the way that leads back. One finger; a second one ends it. */
export function onSwipe(root: HTMLElement, to: 'left' | 'right', back: () => void): () => void {
  let at: { id: number; x: number; y: number; t: number } | null = null;
  const down = (e: PointerEvent) => { at = at || !e.isPrimary || !free(e.target as Element, root) ? null : { id: e.pointerId, x: e.clientX, y: e.clientY, t: e.timeStamp }; };
  const up = (e: PointerEvent) => {
    const a = at; if (!a || e.pointerId !== a.id) return; at = null;
    const dx = (e.clientX - a.x) * (to === 'left' ? -1 : 1); if (dx < SWIPE.far || Math.abs(e.clientY - a.y) > SWIPE.straight || e.timeStamp - a.t > SWIPE.withinMs) return;
    // What he let go over is not pressed by it.
    const eat = (c: Event) => { c.stopPropagation(); c.preventDefault(); }; addEventListener('click', eat, { capture: true, once: true }); setTimeout(() => removeEventListener('click', eat, true), 60);
    back();
  };
  const cancel = () => { at = null; };
  root.addEventListener('pointerdown', down); addEventListener('pointerup', up); addEventListener('pointercancel', cancel);
  return () => { root.removeEventListener('pointerdown', down); removeEventListener('pointerup', up); removeEventListener('pointercancel', cancel); };
}
