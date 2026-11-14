// ── senses/replicaShelf.ts (Desk Lab rework D6) — where the shelf of docked copies sits on the stage ──
// One geometry for both the drawing (ReplicaLayer places the shelf and each slot from it) and the hand test
// (ReplicaGestureTracker reads which slot a hand is over), so the two can never disagree. Shares of the stage as shown
// (0–1 of its width and height; the overlay is never mirrored): a column at the right edge, SHELF_ROWS slots from the top.
export const SHELF_ROWS = 3;
export const SHELF = { left: 0.85, right: 0.99, top: 0.015, bottom: 0.985, gap: 0.015 } as const;
export interface ShelfBox { x: number; y: number; w: number; h: number }

/** The column the shelf occupies. */
export function shelfBox(): ShelfBox { return { x: SHELF.left, y: SHELF.top, w: SHELF.right - SHELF.left, h: SHELF.bottom - SHELF.top }; }
/** Slot `i` (0 = top), whether or not something is in it. */
export function shelfSlot(i: number): ShelfBox {
  const h = (SHELF.bottom - SHELF.top - SHELF.gap * (SHELF_ROWS - 1)) / SHELF_ROWS;
  return { x: SHELF.left, y: SHELF.top + i * (h + SHELF.gap), w: SHELF.right - SHELF.left, h };
}
/** Which of the first `count` slots holds (x, y), or null. `margin` widens each slot (a hand is not a mouse pointer). */
export function shelfItemAt(x: number, y: number, count: number, margin = 0): number | null {
  if (!Number.isFinite(x) || !Number.isFinite(y)) return null;
  for (let i = 0; i < Math.min(count, SHELF_ROWS); i++) {
    const b = shelfSlot(i);
    if (x >= b.x - margin && x <= b.x + b.w + margin && y >= b.y - margin && y <= b.y + b.h + margin) return i;
  }
  return null;
}
/** Is (x, y) over the shelf's column at all (with a margin)? */
export function overShelf(x: number, y: number, margin = 0): boolean {
  return x >= SHELF.left - margin && x <= SHELF.right + margin && y >= SHELF.top - margin && y <= SHELF.bottom + margin;
}
