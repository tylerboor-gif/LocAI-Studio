// ── senses/pointZones.ts (v6.8.8.1 Gates C and D) — controls on the Desk Lab preview that a pointing finger works ──
//
// A zone is a rectangle on the stage as shown (0–1 of its width and height). The Desk Lab measures each control it draws
// on the preview (the Scan chip on a selected object's tag; the tickers of a 3D copy) and registers it here; every
// analysed frame it hands over the tips of the fingers that point (handShape `point`), already in stage coordinates.
//   hold   point at it and hold still for `holdMs`: `onHold` fires once (the ring fills meanwhile, as Lift's does). The
//          finger must leave before it can fire again.
//   slide  a fingertip that rests on it for `holdMs` engages it (it highlights); while engaged, the fingertip's place
//          along the bar (`axis`) is handed to `onSlide` (0–1, clamped); changing hand shape (no pointing tip) or leaving
//          the bar's zone releases it, and the value stays where it was.
// A finger that is on a zone is claimed: the Desk Lab leaves that hand out of the desk's selecting and the copy's
// grabbing for that frame, so reaching for a control never selects, lifts or grabs anything.
// It notifies only when the active zone or its engagement changes, never per frame.

export interface StageRect { x: number; y: number; w: number; h: number }
export interface PointZone {
  rect: StageRect; kind: 'hold' | 'slide'; holdMs: number;
  /** slide: the bar runs along x (left to right) or y (top to bottom) */
  axis?: 'x' | 'y';
  onHold?: () => void; onSlide?: (t: number) => void; onEngage?: () => void; onRelease?: () => void;
  /** slide: the fingertip itself while engaged, as 0–1 of the zone's own width and height (a wheel reads its angle) */
  onPoint?: (u: number, v: number) => void;
}
export interface PointZonesState { active: { id: string; kind: 'hold' | 'slide'; since: number; holdMs: number; engaged: boolean } | null }
/** How far outside its rectangle an engaged slide still holds (stage fraction), and how long a lost tip is forgiven. */
export const SLIDE_MARGIN = 0.03, POINT_GRACE_MS = 250;

const inside = (r: StageRect, p: { x: number; y: number }, m = 0) => p.x >= r.x - m && p.x <= r.x + r.w + m && p.y >= r.y - m && p.y <= r.y + r.h + m;
export const along = (r: StageRect, p: { x: number; y: number }, axis: 'x' | 'y') => Math.max(0, Math.min(1, axis === 'x' ? (p.x - r.x) / Math.max(1e-6, r.w) : (p.y - r.y) / Math.max(1e-6, r.h)));

export class PointZones {
  private zones = new Map<string, PointZone>();
  private st: PointZonesState = { active: null };
  private fired = false;
  private seen = 0;
  private fns = new Set<() => void>();
  subscribe = (fn: () => void) => { this.fns.add(fn); return () => { this.fns.delete(fn); }; };
  state = () => this.st;
  private set(active: PointZonesState['active']) { this.st = { active }; for (const f of [...this.fns]) f(); }
  /** Register, move or (null) remove a zone. Removing the active one releases it. */
  setZone(id: string, z: PointZone | null) {
    if (z) { this.zones.set(id, z); return; }
    this.zones.delete(id);
    if (this.st.active?.id === id) this.release();
  }
  has(id: string) { return this.zones.has(id); }
  clear() { this.zones.clear(); if (this.st.active) this.release(); }
  private release() {
    const a = this.st.active, z = a ? this.zones.get(a.id) : null;
    if (a?.engaged) { try { z?.onRelease?.(); } catch { /* a control never breaks the frame */ } }
    this.fired = false; this.set(null);
  }
  /** One analysed frame: the pointing fingertips, in stage coordinates (index = the hand's place in the frame's list).
   *  Returns the hands whose tip is on a zone (claimed for this frame). */
  frame(tips: ReadonlyArray<{ x: number; y: number } | null>, now: number): Set<number> {
    const claimed = new Set<number>();
    const a = this.st.active, cur = a ? this.zones.get(a.id) : null;
    // an engaged slide keeps the finger that drives it, with a small margin
    if (a && cur) {
      const m = a.engaged && cur.kind === 'slide' ? SLIDE_MARGIN : 0;
      const i = tips.findIndex(t => !!t && inside(cur.rect, t, m));
      if (i >= 0) {
        claimed.add(i); this.seen = now;
        const t = tips[i]!;
        if (cur.kind === 'hold' && !this.fired && now - a.since >= cur.holdMs) { this.fired = true; try { cur.onHold?.(); } catch { /* never breaks the frame */ } }
        if (cur.kind === 'slide') {
          if (!a.engaged && now - a.since >= cur.holdMs) { this.set({ ...a, engaged: true }); try { cur.onEngage?.(); } catch { /* */ } }
          if (this.st.active?.engaged) {
            try { cur.onSlide?.(along(cur.rect, t, cur.axis ?? 'x')); } catch { /* */ }
            try { cur.onPoint?.(along(cur.rect, t, 'x'), along(cur.rect, t, 'y')); } catch { /* */ }
          }
        }
        return claimed;
      }
      // the finger left (or stopped pointing): an engaged slide lets go at once; a hold forgives a short gap
      if (a.engaged || now - this.seen > POINT_GRACE_MS) this.release();
      else return claimed;
    } else if (a) this.release();
    for (const [id, z] of this.zones) {
      const i = tips.findIndex(t => !!t && inside(z.rect, t));
      if (i < 0) continue;
      claimed.add(i); this.seen = now; this.fired = false;
      this.set({ id, kind: z.kind, since: now, holdMs: z.holdMs, engaged: false });
      break;
    }
    return claimed;
  }
}

/** One frame's hands with any hand whose pointing fingertip is on a control left out (it works that control instead).
 *  `tipOf`: the hand's pointing fingertip in stage coordinates, or null when the hand is not pointing. The Desk Lab
 *  feeds what this returns to the desk's selecting and the copy's grabbing. */
export function handsOffControls<H>(zones: PointZones, hands: readonly H[], tipOf: (h: H) => { x: number; y: number } | null, now: number): H[] {
  const claimed = zones.frame(hands.map(tipOf), now);
  return claimed.size ? hands.filter((_, i) => !claimed.has(i)) : [...hands];
}
