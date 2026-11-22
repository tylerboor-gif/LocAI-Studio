// ── senses/deskObjects.ts (v6.8.7.3 Desk Lab rework, D3–D5) — the desk learns what you handle, and how you select it ──
//
// Pure pieces, no DOM and no clock of their own (every call takes the time), so tests drive them exactly.
//  • DeskInventory: at most 12 objects for one run, forgotten when it ends. An object is born from a settle event of
//    desk memory (deskProtocol.ts) or from Ty pointing at something that never moved. It gets a NUMBER the moment it is
//    outlined; no model is involved. Three signals say how sure the outline is: the changed region, Apple's foreground
//    instance agreeing with it, and movement (it was seen to leave or shift). With fewer than two the outline is drawn
//    dashed; it can still be selected. Taken away, an object is "away"; set down again it comes back under the same
//    number when its size matches.
//  • DeskSelector: two ways to select, both on the desk, neither needing TIA.
//      Point   index finger out, the others curled; the object at or just beyond the fingertip, held POINT_MS.
//              Keep pointing LIFT_HOLD_MS more and a copy lifts (for things that can't be picked up).
//      Grab    an open hand that closes with its grip over a known object. That is what picking something up looks like.
//    Nothing here reads the hand's apparent size. A pointing or closing hand may drop out for up to GRACE_MS.
import type { TrackedHand } from './deskLab';
import type { LiftBox } from './objectLift';
import type { DeskEventInfo, DeskObjectInfo } from './deskProtocol';
import { handShape } from './handShape';

export const MAX_OBJECTS = 12;
export const POINT_MS = 400, LIFT_HOLD_MS = 1000, GRACE_MS = 250, GRAB_WINDOW_MS = 1500, PICKUP_WINDOW_MS = 2500, UNKNOWN_POINT_MS = 600, UNKNOWN_POINT_COOLDOWN_MS = 2500;
/** How far past its outline an object still counts as "at" a point (share of the picture). */
export const REACH = 0.02;

export interface DeskObject {
  number: number;
  /** the id LocAI Senses knows its newest at-rest picture by (a settle event's or a pointed object's), or null */
  pictureId: number | null; picture: boolean;
  outline: Array<[number, number]>; box: LiftBox;
  state: 'resting' | 'away';
  signals: { region: boolean; instance: boolean; movement: boolean };
  /** how many of the three signals agree, as a share: 0.33, 0.67 or 1 */
  agreement: number; instanceScore: number;
  /** its outline's share of the work area */
  share: number; dashed: boolean;
  name: string | null; bornAt: number; awayAt: number | null;
  /** v6.8.8 D2: it lies across the edge of the work area: its outline is the part inside, always drawn dashed, and
   *  Apple's instance outline (which may run past the edge) does not replace it */
  edge?: boolean;
}
export type InventoryChange = { what: 'appeared' | 'removed' | 'moved' | 'returned' | 'pointed' | 'refined' | 'ignored'; object: DeskObject | null };

const area = (b: LiftBox) => Math.max(0, b.w) * Math.max(0, b.h);
function overlap(a: LiftBox, b: LiftBox): number {
  const w = Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x), h = Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y);
  return w > 0 && h > 0 ? w * h : 0;
}
function insideOutline(outline: ReadonlyArray<readonly [number, number]>, x: number, y: number): boolean {
  let inside = false;
  for (let i = 0, j = outline.length - 1; i < outline.length; j = i++) {
    const a = outline[i]!, b = outline[j]!;
    if ((a[1] > y) !== (b[1] > y) && x < (b[0] - a[0]) * (y - a[1]) / (b[1] - a[1]) + a[0]) inside = !inside;
  }
  return inside;
}
const score = (s: DeskObject['signals']) => Math.round(((+s.region) + (+s.instance) + (+s.movement)) / 3 * 100) / 100;

export class DeskInventory {
  private list: DeskObject[] = [];
  private next = 1;
  objects(): readonly DeskObject[] { return this.list; }
  get(number: number): DeskObject | null { return this.list.find(o => o.number === number) ?? null; }
  clear() { this.list = []; this.next = 1; }
  private touch(o: DeskObject) { o.agreement = score(o.signals); o.dashed = o.agreement < 0.6 || o.edge === true; this.list = [...this.list]; }
  /** Room for one more: the oldest object that is away goes first; with twelve at rest nothing is added. */
  private room(): boolean {
    if (this.list.length < MAX_OBJECTS) return true;
    const gone = this.list.filter(o => o.state === 'away').sort((a, b) => (a.awayAt ?? 0) - (b.awayAt ?? 0))[0];
    if (!gone) return false;
    this.list = this.list.filter(o => o !== gone);
    return true;
  }
  private born(e: { id: number; box: LiftBox; outline: Array<[number, number]>; share: number; edge?: boolean }, now: number, signals: DeskObject['signals'], state: DeskObject['state']): DeskObject | null {
    if (!this.room()) return null;
    const o: DeskObject = { ...(e.edge ? { edge: true } : {}), number: this.next++, pictureId: e.id, picture: false, outline: e.outline, box: e.box, state, signals, agreement: 0, instanceScore: 0, share: e.share, dashed: true, name: null, bornAt: now, awayAt: state === 'away' ? now : null };
    this.list.push(o); this.touch(o);
    return o;
  }
  /** A settle event from desk memory. */
  event(e: DeskEventInfo, now: number): InventoryChange {
    const resting = this.list.filter(o => o.state === 'resting');
    // the object whose spot this is: most of it lies inside the changed region, or most of the region inside it
    const here = resting.map(o => ({ o, share: overlap(o.box, e.box) / Math.max(1e-9, Math.min(area(o.box), area(e.box))) })).filter(x => x.share >= 0.5).sort((a, b) => b.share - a.share)[0]?.o ?? null;
    if (e.kind === 'removed') {
      if (here) { here.state = 'away'; here.awayAt = now; here.signals.movement = true; this.touch(here); return { what: 'removed', object: here }; }
      // something that was there before the desk was learned was taken away: its picture comes from the calm desk
      const taken = this.born(e, now, { region: true, instance: false, movement: true }, 'away');
      return { what: taken ? 'removed' : 'ignored', object: taken };
    }
    if (here) {   // it shifted or turned where it lay
      here.outline = e.outline; here.box = e.box; here.share = e.share; here.pictureId = e.id; here.picture = false; here.signals.movement = true; here.signals.region = true; here.edge = e.edge === true; this.touch(here);
      return { what: 'moved', object: here };
    }
    // set down again? the most recently taken object of about this size comes back under its number
    const back = this.list.filter(o => o.state === 'away' && sameSize(o.box, e.box)).sort((a, b) => (b.awayAt ?? 0) - (a.awayAt ?? 0))[0];
    if (back) {
      back.state = 'resting'; back.awayAt = null; back.outline = e.outline; back.box = e.box; back.share = e.share; back.pictureId = e.id; back.picture = false; back.signals.region = true; back.signals.movement = true; back.edge = e.edge === true; this.touch(back);
      return { what: 'returned', object: back };
    }
    const o = this.born(e, now, { region: true, instance: false, movement: false }, 'resting');
    return { what: o ? 'appeared' : 'ignored', object: o };
  }
  /** Apple's foreground mask has looked at an event's part of the picture. */
  refine(info: DeskObjectInfo): InventoryChange {
    const o = this.list.find(x => x.pictureId === info.id);
    if (!o) return { what: 'ignored', object: null };
    o.picture = info.picture === true; o.instanceScore = info.score;
    o.signals.instance = info.found && info.fromInstance;
    if (info.found && info.fromInstance && info.outline && info.outline.length >= 3 && info.box && o.state === 'resting' && !o.edge) { o.outline = info.outline; o.box = info.box; }
    this.touch(o);
    return { what: 'refined', object: o };
  }
  /** Ty pointed at something desk memory never saw move, and LocAI Senses found an instance under the pointer. */
  pointed(info: DeskObjectInfo, now: number): InventoryChange {
    if (!info.found || !info.box || !info.outline || info.outline.length < 3) return { what: 'ignored', object: null };
    const known = this.list.find(o => o.state === 'resting' && overlap(o.box, info.box!) / Math.max(1e-9, Math.min(area(o.box), area(info.box!))) >= 0.5);
    if (known) return { what: 'pointed', object: known };
    const o = this.born({ id: info.id, box: info.box, outline: info.outline, share: 0 }, now, { region: false, instance: true, movement: false }, 'resting');
    if (o) { o.picture = info.picture === true; this.touch(o); }
    return { what: o ? 'pointed' : 'ignored', object: o };
  }
  setName(number: number, name: string | null) { const o = this.get(number); if (o) { o.name = name; this.touch(o); } }
  /** The resting object at a point of the picture (inside its outline, or within REACH of its box). The smallest wins. */
  at(x: number, y: number, reach = REACH): DeskObject | null {
    const hit = this.list.filter(o => o.state === 'resting' && (insideOutline(o.outline, x, y) || (x >= o.box.x - reach && x <= o.box.x + o.box.w + reach && y >= o.box.y - reach && y <= o.box.y + o.box.h + reach)));
    return hit.sort((a, b) => area(a.box) - area(b.box))[0] ?? null;
  }
}
/** About the same size, whichever way it lies: area within a third, and its longer side within a third. */
export function sameSize(a: LiftBox, b: LiftBox, aspect = 16 / 9): boolean {
  const dims = (q: LiftBox) => { const w = q.w * aspect, h = q.h; return { area: w * h, long: Math.max(w, h) }; };
  const p = dims(a), q = dims(b), within = (m: number, n: number, t: number) => m > 0 && n > 0 && Math.max(m, n) / Math.min(m, n) <= t;
  return within(p.area, q.area, 1.6) && within(p.long, q.long, 1.45);
}

/* ── selecting ── */
export type SelectEvent =
  | { type: 'select'; number: number; by: 'point' | 'grab'; holdMs: number }
  /** kept pointing at the selected object: lift a copy of it */
  | { type: 'lift'; number: number; by: 'point-hold' }
  /** pointing steadily at a spot with no known object: ask LocAI Senses what is there (frame coordinates) */
  | { type: 'point-at'; x: number; y: number; avoid: [number, number] | null };
export interface SelectReading {
  events: SelectEvent[];
  /** what a pointing finger rests on now, and how far the hold has got (0–1); `lift` once it is the selected object */
  ring: { number: number; progress: number; lift: boolean } | null;
  /** a closed hand is over this object now (for "it left in a closed hand") */
  closedOver: number | null;
}
interface PointState { number: number; since: number; seen: number; selected: boolean; lifted: boolean }
export class DeskSelector {
  private point: PointState | null = null;
  private unknown: { x: number; y: number; since: number; seen: number; asked: boolean } | null = null;
  private lastAsk = -Infinity;
  private openOver = new Map<number, number>();    // object number → when an open hand was last over it
  private closedOverAt = new Map<number, number>();
  private grabbed = new Map<number, number>();     // object number → when it was last selected by a closing hand (no repeat while the hand stays closed)
  reset() { this.point = null; this.unknown = null; this.openOver.clear(); this.closedOverAt.clear(); this.grabbed.clear(); }
  /** Was a closed hand over this object within the last PICKUP_WINDOW_MS? */
  closedRecently(number: number, now: number): boolean { return now - (this.closedOverAt.get(number) ?? -Infinity) <= PICKUP_WINDOW_MS; }

  /** `selected`: the object selected now (or null). `area`: is a picture point on the work area (null: not calibrated). */
  update(hands: readonly TrackedHand[], inv: DeskInventory, o: { selected: number | null; sensitivity: number; aspect?: number; onArea?: ((x: number, y: number) => boolean) | null }, now: number): SelectReading {
    const events: SelectEvent[] = [];
    let pointing: { number: number } | null = null, spot: { x: number; y: number; avoid: [number, number] | null } | null = null, closedOver: number | null = null;
    for (const h of hands) {
      const s = handShape(h, o.sensitivity, o.aspect);
      if (!s) continue;
      if (s.kind === 'point' && s.tip) {
        // at or just beyond the fingertip, along the finger
        const k = h.joints.indexMCP, dx = k ? s.tip.x - k[0] : 0, dy = k ? s.tip.y - k[1] : 0;
        const hit = [0, 0.35, 0.7, 1.1].map(t => inv.at(s.tip!.x + dx * t, s.tip!.y + dy * t)).find(Boolean);
        if (hit) pointing = { number: hit.number };
        else spot = { x: s.tip.x + dx * 0.5, y: s.tip.y + dy * 0.5, avoid: h.joints.wrist ? [h.joints.wrist[0], h.joints.wrist[1]] : null };
      } else if (s.open) {
        const under = inv.at(s.palm.x, s.palm.y, REACH * 2) ?? inv.at(s.grip.x, s.grip.y, REACH * 2);
        if (under) this.openOver.set(under.number, now);
      } else if (s.closed) {
        const under = inv.at(s.grip.x, s.grip.y, REACH * 2) ?? inv.at(s.palm.x, s.palm.y, REACH * 2);
        if (under) {
          closedOver = under.number; this.closedOverAt.set(under.number, now);
          const opened = this.openOver.get(under.number) ?? -Infinity, last = this.grabbed.get(under.number) ?? -Infinity;
          if (now - opened <= GRAB_WINDOW_MS && opened > last && o.selected !== under.number) { this.grabbed.set(under.number, now); events.push({ type: 'select', number: under.number, by: 'grab', holdMs: Math.round(now - opened) }); }
          else if (opened > last) this.grabbed.set(under.number, now);
        }
      }
    }
    // pointing at a known object
    let ring: SelectReading['ring'] = null;
    if (pointing) {
      const p = this.point && this.point.number === pointing.number && now - this.point.seen <= GRACE_MS ? this.point : (this.point = { number: pointing.number, since: now, seen: now, selected: o.selected === pointing.number, lifted: false });
      p.seen = now;
      const held = now - p.since;
      if (!p.selected) {
        if (held >= POINT_MS) { p.selected = true; p.since = now; if (o.selected !== p.number) events.push({ type: 'select', number: p.number, by: 'point', holdMs: Math.round(held) }); }
        ring = { number: p.number, progress: Math.min(1, held / POINT_MS), lift: false };
      } else if (!p.lifted) {
        if (held >= LIFT_HOLD_MS) { p.lifted = true; events.push({ type: 'lift', number: p.number, by: 'point-hold' }); }
        ring = { number: p.number, progress: Math.min(1, held / LIFT_HOLD_MS), lift: true };
      }
    } else if (this.point) {
      if (now - this.point.seen > GRACE_MS) this.point = null;
      else if (!this.point.lifted) ring = { number: this.point.number, progress: Math.min(1, (now - this.point.since) / (this.point.selected ? LIFT_HOLD_MS : POINT_MS)), lift: this.point.selected };
    }
    // pointing at a place with no known object, steadily: ask what is there (once per spot)
    if (spot && !pointing && (!o.onArea || o.onArea(spot.x, spot.y))) {
      const u = this.unknown && Math.hypot(spot.x - this.unknown.x, spot.y - this.unknown.y) <= 0.03 ? this.unknown : (this.unknown = { x: spot.x, y: spot.y, since: now, seen: now, asked: false });
      u.seen = now;
      if (!u.asked && now - u.since >= UNKNOWN_POINT_MS && now - this.lastAsk >= UNKNOWN_POINT_COOLDOWN_MS) { u.asked = true; this.lastAsk = now; events.push({ type: 'point-at', x: u.x, y: u.y, avoid: spot.avoid }); }
    } else if (this.unknown && now - this.unknown.seen > GRACE_MS) this.unknown = null;
    for (const [n, t] of this.openOver) if (now - t > GRAB_WINDOW_MS * 2) this.openOver.delete(n);
    return { events, ring, closedOver };
  }
}
