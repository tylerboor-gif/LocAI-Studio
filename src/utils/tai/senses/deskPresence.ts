// ── senses/deskPresence.ts (v6.8.7.3 Desk Lab rework, D10) — Mini TAI on the Desk Lab's preview ──────────────────────
//
// While a Desk Lab run is on, the same Mini TAI (the docked companion) sits on the preview. This plain store (no React)
// says where: her centre as a share of the stage as shown. By default she rests just outside a far corner of the marked
// work area (corners: near-left, near-right, far-right, far-left), or at the picture's top corner without one. When a
// hand comes near she moves aside to the other far corner, and goes back only once her own spot has been clear for a
// moment (hysteresis: no flicker). She turns toward the selected object, flashes when she takes a picture and can show one
// short text answer beside herself. She never rests on a control of the preview (or of its 2× view), and the rows she
// records say honestly whether a hand or a control was under her.
// The dock (useTaiDock / TaiCompanion) reads `state()` and places the real Mini over `deskPresenceStage()`.
import type { DeskRecords } from './deskProtocol';

export interface DeskPresenceState {
  on: boolean;
  /** Mini TAI's centre, 0–1 of the stage as shown */
  place: { x: number; y: number } | null;
  facing: { x: number; y: number } | null;
  flashAt: number;
  /** one short text answer shown beside her */
  bubble: { text: string; at: number } | null;
  /** a copy is being carried: she holds still and shows she is ready to take it */
  receiving: boolean;
}
type Pt = { x: number; y: number };
type Box = { left: number; top: number; right: number; bottom: number };
type Record_ = (event: 'desk-tai', m: DeskRecords['desk-tai']) => void;

/** The orb she rests as on the preview (the dock's smallest size: smaller would diminish her) and its photon ring. */
export const DESK_TAI_ORB = 128;
const RING = 1.1;
/** A hand nearer than this (× her ring radius) moves her aside; her spot is "clear" again beyond CLEAR, for CLEAR_MS. */
const NEAR = 1.6, CLEAR = 2.4, CLEAR_MS = 800, DWELL_MS = 500;
/** A copy dropped this near her orb's centre (× her orb radius) is handed to her: her orb plus 40 %, generous on purpose. */
export const DESK_TAI_RECEIVE = 1.4;
const TURN_EVERY_MS = 1000, BUBBLE_MS = 12_000, CONTROLS_MS = 250;
const CONTROLS = 'button, a[href], input, select, textarea, [role="button"], [role="switch"], [role="slider"], [role="radiogroup"], [role="tab"], .ui-select';
const FALLBACK_STAGE: Box = { left: 0, top: 0, right: 640, bottom: 360 };

const OFF: DeskPresenceState = { on: false, place: null, facing: null, flashAt: 0, bubble: null, receiving: false };
let st: DeskPresenceState = OFF;
const fns = new Set<() => void>();
let stageFn: (() => HTMLElement | null) | null = null, recordFn: Record_ | null = null;
let spot: 'home' | 'alt' = 'home', movedAt = -Infinity, clearSince: number | null = null;
let lastCorners: Pt[] | null = null, lastTurnAt = -Infinity, lastTurned: Pt | null = null, bubbleTimer: ReturnType<typeof setTimeout> | null = null;
let controlsAt = -Infinity, controlsCache: Box[] = [];
/** `holding`: a copy was carried and the hand has not left her yet (she stays put). `covered`: a hand is over her now. */
let holding = false, covered = false;
let clock: () => number = () => (typeof performance !== 'undefined' ? performance.now() : Date.now());
/** Tests only: a deterministic clock (ms). Null restores the real one. */
export function __setDeskPresenceClockForTests(fn: (() => number) | null): void { clock = fn ?? (() => (typeof performance !== 'undefined' ? performance.now() : Date.now())); }

const set = (patch: Partial<DeskPresenceState>) => { st = { ...st, ...patch }; for (const f of [...fns]) { try { f(); } catch { /* a listener never breaks the store */ } } };
const same = (a: Pt | null, b: Pt | null, eps = 0.002) => a === b || (!!a && !!b && Math.abs(a.x - b.x) < eps && Math.abs(a.y - b.y) < eps);
const stageEl = () => { try { return stageFn?.() ?? null; } catch { return null; } };
function stageBox(): Box {
  const el = stageEl(), r = el && typeof el.getBoundingClientRect === 'function' ? el.getBoundingClientRect() : null;
  return r && r.width >= 1 && r.height >= 1 ? { left: r.left, top: r.top, right: r.right, bottom: r.bottom } : FALLBACK_STAGE;
}
/** Her footprint around her orb's centre (px): the ring square and what the dock stacks under it (status, her controls). */
function footprint(): Box {
  const R = DESK_TAI_ORB / 2 * RING, fp = { left: -R, top: -R, right: R, bottom: DESK_TAI_ORB / 2 + 44 };
  if (typeof document === 'undefined') return fp;
  const dock = document.querySelector?.('[data-tai-dock]'), orb = dock?.querySelector?.('.tai-dock-orb');
  const d = dock?.getBoundingClientRect?.(), o = orb?.getBoundingClientRect?.();
  if (!d || !o || o.width < 1 || d.width < 1) return fp;
  const cx = o.left + o.width / 2, cy = o.top + o.height / 2, r = o.width / 2 * RING;
  return { left: Math.min(-r, d.left - cx), top: Math.min(-r, d.top - cy), right: Math.max(r, d.right - cx), bottom: Math.max(r, d.bottom - cy) };
}
/** Every control on the preview, the 2× view's own controls, and the controls just around the stage (px, viewport). */
function controls(now: number): Box[] {
  if (now - controlsAt < CONTROLS_MS) return controlsCache;
  controlsAt = now; controlsCache = [];
  const el = stageEl();
  if (!el || typeof el.querySelectorAll !== 'function') return controlsCache;
  const scope = (typeof el.closest === 'function' ? el.closest('dialog') ?? el.closest('[data-desk-lab]') : null) ?? el;
  for (const c of scope.querySelectorAll(CONTROLS)) {
    if (typeof c.closest === 'function' && c.closest('[data-tai-dock]')) continue;
    const r = c.getBoundingClientRect?.();
    if (r && r.width >= 1 && r.height >= 1) controlsCache.push({ left: r.left, top: r.top, right: r.right, bottom: r.bottom });
  }
  return controlsCache;
}
const toPx = (b: Box, p: Pt): Pt => ({ x: b.left + p.x * (b.right - b.left), y: b.top + p.y * (b.bottom - b.top) });
const toShare = (b: Box, p: Pt): Pt => ({ x: (p.x - b.left) / (b.right - b.left), y: (p.y - b.top) / (b.bottom - b.top) });
/** Her centre (px) moved so her whole footprint stays on the stage (centred when the stage is too small). */
function clampPx(b: Box, f: Box, p: Pt): Pt {
  const lo = (min: number, max: number, v: number) => (min > max ? (min + max) / 2 : Math.min(max, Math.max(min, v)));
  return { x: lo(b.left - f.left, b.right - f.right, p.x), y: lo(b.top - f.top, b.bottom - f.bottom, p.y) };
}
const hitsAny = (boxes: Box[], f: Box, c: Pt) => boxes.some(r => !(c.x + f.right <= r.left || c.x + f.left >= r.right || c.y + f.bottom <= r.top || c.y + f.top >= r.bottom));
const dist = (a: Pt, b: Pt) => Math.hypot(a.x - b.x, a.y - b.y);

/** Her two resting spots (px): a far corner of the work area and the other one (the picture's top corners without
 *  one), each pushed just outside the area and kept on the stage. Spots over a control give way to the stage's corners.
 *  v6.8.8 D2 (cause H): when every candidate hit a control, `pool` fell back to all of them and took the first, and the
 *  other spot could fall through to the centre of the stage; D1R put controls at the top centre and bottom centre of the
 *  preview, two of the eight candidates. Now there are more candidates along the stage's edges (EDGE_STEPS a side), so a
 *  free one is likely; with none free, the one with the least control under her; and the other spot is never the centre. */
export const EDGE_STEPS = { across: 8, down: 6 };
/** How much of the controls (px², summed) her footprint covers at centre `c`. */
function overlapArea(boxes: Box[], f: Box, c: Pt): number {
  let a = 0;
  for (const r of boxes) { const w = Math.min(c.x + f.right, r.right) - Math.max(c.x + f.left, r.left), h = Math.min(c.y + f.bottom, r.bottom) - Math.max(c.y + f.top, r.top); if (w > 0 && h > 0) a += w * h; }
  return a;
}
function spots(b: Box, f: Box, corners: Pt[] | null, ctl: Box[]): { home: Pt; alt: Pt } {
  const R = DESK_TAI_ORB / 2 * RING, W = b.right - b.left, H = b.bottom - b.top;
  const wanted: Pt[] = [];
  if (corners && corners.length === 4) {
    const px = corners.map(c => toPx(b, c)), m = { x: px.reduce((n, p) => n + p.x, 0) / 4, y: px.reduce((n, p) => n + p.y, 0) / 4 };
    for (const c of [px[2]!, px[3]!]) { const d = Math.hypot(c.x - m.x, c.y - m.y) || 1; wanted.push({ x: c.x + (c.x - m.x) / d * R * 0.9, y: c.y + (c.y - m.y) / d * R * 0.9 }); }
  }
  wanted.push({ x: b.right, y: b.top }, { x: b.left, y: b.top }, { x: b.right, y: b.bottom }, { x: b.left, y: b.bottom }, { x: b.left + W / 2, y: b.top }, { x: b.left + W / 2, y: b.bottom });
  // v6.8.8 D2: more along the edges (after the eight above, so where she first lands is unchanged when one of those is free)
  for (let k = 1; k < EDGE_STEPS.across; k++) wanted.push({ x: b.left + W * k / EDGE_STEPS.across, y: b.top }, { x: b.left + W * k / EDGE_STEPS.across, y: b.bottom });
  for (let k = 1; k < EDGE_STEPS.down; k++) wanted.push({ x: b.left, y: b.top + H * k / EDGE_STEPS.down }, { x: b.right, y: b.top + H * k / EDGE_STEPS.down });
  const cands = wanted.map(p => clampPx(b, f, p));
  const free = cands.filter(c => !hitsAny(ctl, f, c));
  // none free: the least control under her (a stable sort keeps the order above among equals)
  const pool = free.length ? free : cands.map((c, i) => ({ c, i, a: overlapArea(ctl, f, c) })).sort((p, q) => p.a - q.a || p.i - q.i).map(x => x.c);
  const home = pool[0]!;
  // The other spot: the farthest free one along the far edge first (the other far corner), never on top of home, never
  // the centre: with nothing free far enough away, the least-covered candidate far enough away, else the farthest one.
  const away = (c: Pt) => dist(c, home) > 2 * R;
  const ranked = cands.map((c, i) => ({ c, i, a: overlapArea(ctl, f, c) })).sort((p, q) => p.a - q.a || p.i - q.i).map(x => x.c);
  const alt = pool.slice(1).find(away) ?? ranked.find(away) ?? [...cands].sort((p, q) => dist(q, home) - dist(p, home))[0] ?? home;
  return { home, alt };
}

function row(m: Partial<DeskRecords['desk-tai']>, under: boolean, over: boolean) {
  try { recordFn?.('desk-tai', { arrived: false, left: false, movedAside: false, turned: false, underHand: under, overControl: over, ...m }); } catch { /* records never break the run */ }
}
/** Where she is now (px), what is under her, and is a control under her. */
function status(handsPx: Pt[] = []): { under: boolean; over: boolean } {
  if (!st.place) return { under: false, over: false };
  const b = stageBox(), f = footprint(), c = toPx(b, st.place), R = DESK_TAI_ORB / 2 * RING;
  return { under: handsPx.some(h => dist(h, c) <= R), over: hitsAny(controls(clock()), f, c) };
}

export const deskPresence = {
  state: (): DeskPresenceState => st,
  subscribe(fn: () => void): () => void { fns.add(fn); return () => { fns.delete(fn); }; },
  /** The Desk Lab run started: Mini TAI flies onto the preview. */
  start(o: { stage: () => HTMLElement | null; record: Record_ }): void {
    if (st.on) deskPresence.stop();
    stageFn = o.stage; recordFn = o.record;
    spot = 'home'; movedAt = -Infinity; clearSince = null; lastCorners = null; lastTurnAt = -Infinity; lastTurned = null; controlsAt = -Infinity; holding = false; covered = false;
    const b = stageBox(), f = footprint(), now = clock(), s = spots(b, f, null, controls(now));
    set({ on: true, place: toShare(b, s.home), facing: null, bubble: null, receiving: false });
    const k = status(); row({ arrived: true }, k.under, k.over);
  },
  /** The run ended: she goes back to where (and how) she was. */
  stop(): void {
    if (!st.on) return;
    const k = status(); row({ left: true }, k.under, k.over);
    if (bubbleTimer) { clearTimeout(bubbleTimer); bubbleTimer = null; }
    stageFn = null; recordFn = null; lastCorners = null; holding = false; covered = false;
    set({ ...OFF, flashAt: st.flashAt });
  },
  /** Every analysed frame: palm centres and the work area's corners, 0–1 of the stage as shown. `carrying`: a copy is held
   *  (the replica stage's mode is grabbed or turning). While it is, she stays exactly where she is and shows she is ready to
   *  take it; after the hand opens she moves aside again only once no hand is near her.
   *  Rows (honest about what was seen): `movedAside` whenever her place changes while a hand is near where she was (by
   *  switching to her other spot, or because her spots themselves moved), and one `underHand` row each time a hand comes
   *  over her and she does not move (so a hand that never moved her is visible to the probe, not silent). */
  frame(o: { hands: Array<{ x: number; y: number }>; corners: Array<{ x: number; y: number }> | null; carrying?: boolean }): void {
    if (!st.on) return;
    const now = clock(), b = stageBox(), f = footprint(), ctl = controls(now), R = DESK_TAI_ORB / 2 * RING;
    lastCorners = o.corners && o.corners.length === 4 ? o.corners : null;
    const hands = o.hands.filter(h => Number.isFinite(h.x) && Number.isFinite(h.y)).map(h => toPx(b, h));
    const nearest = (p: Pt) => hands.reduce((n, h) => Math.min(n, dist(h, p)), Infinity);
    const carrying = o.carrying === true, was = st.place ? toPx(b, st.place) : null;
    if (carrying !== st.receiving) set({ receiving: carrying });
    if (carrying) holding = true;
    else if (holding && !(was && nearest(was) < NEAR * R)) { holding = false; clearSince = null; movedAt = -Infinity; }
    if (holding && was) { covered = hands.some(h => dist(h, was) <= R); return; }   // receiving (or just handed it over): she holds still
    const { home, alt } = spots(b, f, lastCorners, ctl);
    let moved = false;
    const here = spot === 'home' ? home : alt, there = spot === 'home' ? alt : home;
    if (nearest(here) < NEAR * R && nearest(there) >= NEAR * R && now - movedAt >= DWELL_MS) {
      spot = spot === 'home' ? 'alt' : 'home'; movedAt = now; clearSince = null; moved = true;
    } else if (spot === 'alt') {
      // Back home only once home has been clear of every hand for a moment.
      if (nearest(home) >= CLEAR * R) { clearSince ??= now; if (now - clearSince >= CLEAR_MS && nearest(home) >= CLEAR * R) { spot = 'home'; movedAt = now; clearSince = null; } }
      else clearSince = null;
    }
    const next = toShare(b, spot === 'home' ? home : alt), c = toPx(b, next);
    const changed = !same(next, st.place);
    if (changed) set({ place: next });
    const under = hands.some(h => dist(h, c) <= R), over = hitsAny(ctl, f, c);
    // A hand near where she was and her place changed by more than her own size: that is a move aside, whatever moved her.
    if (moved || (changed && was && nearest(was) < NEAR * R && dist(c, was) > R)) { row({ movedAside: true }, under, over); covered = under; return; }
    if (under && !covered) row({}, true, over);
    covered = under;
  },
  /** The selected or highlighted object's centre as shown, or null: she turns toward it. */
  turnToward(p: { x: number; y: number } | null): void {
    if (!st.on) return;
    const next = p && Number.isFinite(p.x) && Number.isFinite(p.y) ? { x: p.x, y: p.y } : null;
    if (same(next, st.facing, 0.001)) return;
    set({ facing: next });
    const now = clock();
    if (next && now - lastTurnAt >= TURN_EVERY_MS && !same(next, lastTurned, 0.01)) { lastTurnAt = now; lastTurned = next; const k = status(); row({ turned: true }, k.under, k.over); }
  },
  /** TIA took a picture: a short flash on the preview. */
  flash(): void { set({ flashAt: Date.now() }); },
  /** One short text answer beside her (cleared after ~12 s, on null, or at Stop). */
  say(text: string | null): void {
    if (bubbleTimer) { clearTimeout(bubbleTimer); bubbleTimer = null; }
    const t = typeof text === 'string' ? text.trim() : '';
    if (!t || !st.on) { if (st.bubble) set({ bubble: null }); return; }
    const bubble = { text: t, at: Date.now() };
    set({ bubble });
    bubbleTimer = setTimeout(() => { bubbleTimer = null; if (st.bubble === bubble) set({ bubble: null }); }, BUBBLE_MS);
  },
  /** Is this stage point (as shown) on her? Generous: her orb plus 40 % (a copy dropped on her is meant for her). */
  contains(x: number, y: number): boolean {
    if (!st.on || !st.place || !Number.isFinite(x) || !Number.isFinite(y)) return false;
    const b = stageBox();
    return dist(toPx(b, { x, y }), toPx(b, st.place)) <= DESK_TAI_ORB / 2 * DESK_TAI_RECEIVE;
  },
};

/** The stage element she sits on while a run is on (the 2× view's when it is open), for the dock. */
export function deskPresenceStage(): HTMLElement | null { return st.on ? stageEl() : null; }
