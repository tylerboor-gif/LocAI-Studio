import { useLayoutEffect, type RefObject } from 'react';
import { horizon, subscribeHorizon } from './horizon/horizonBus';
import { claimOrbVoid, releaseOrbVoid } from '../../surface/voidField';
import { deskPresence, deskPresenceStage, DESK_TAI_ORB } from '../../utils/tai/senses/deskPresence';
import { dockStands } from './stageLayout';
import { noteDockPlacement, type DockTrigger } from './dockStats';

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
/* ── v6.8.5.3 Gate P review (placement v2) — TIA respects composers first, then the least crowded spot ─────────────
 * HARD obstacles are never overlapped by the orb + photon ring: rails, sidebars, dialogs, popovers, the Hub inspector,
 * every composer ([data-tai-avoid]) and, as a guard for future composers, the container of ANY visible text-entry control
 * plus toolbars and the top bar. SOFT obstacles (messages, cards, tables, images, text blocks, [data-tai-soft]) are a
 * penalty, not an exclusion. Among hard-free candidates the lowest score wins (soft overlap + distance from the last
 * position, a hysteresis term, + a small edge/corner bias). Size reacts to the space but never diminishes her: 164 → 144 →
 * 128 px (owner, Gate P sign-off); a slightly smaller orb beats covering content. The owner can also MOVE her (Move →
 * preview sphere → warp); a placed spot is kept until a hard obstacle (a composer) claims it.
 * Gathered on layout settle and after scrolling stops, never per frame or keystroke.
 */
const PANES = '.sidebar, .srail-zone .srail, .preview-zone, .hub-worker-inspector, .hub-stage, .taui-rail-context, [role="dialog"], [role="alertdialog"], [aria-modal="true"], .locai-popover';
/* v6.8.6.4 Gate 5: on workspace pages the Mini orb never covers a control (owner, 11-06 screenshots: Restore/Move/Close
 * sat on top of Native capabilities' switches). The shared blocks' control areas are hard obstacles; prose stays soft.
 * v6.8.8.11 s5: Check-up's controls and a page's readouts too: she sat on a check's own button and on the numbers a page opens with.
 * (Gate C1 also held a page kept to a reading width as hard while a free column stood beside it; Gate Z.0 gave the pages the whole
 * canvas, so there is no such column and no such rule.) */
const PAGE_CONTROLS = ':is(.tai-workspace-content, .ins-lens, [data-desk-lab], [data-hands-window-inspection]) :is(.ui-stat-strip, .ui-setting-control, .ui-surface-actions, .ui-button-row, [role="switch"], [role="radiogroup"], .ui-select, .ui-field, input, button)';
/* v6.8.8.13 s5 (C4, Ty's smoke). Cause: a page's head and its tool lines run the whole width of the page with their words at one end and
 * their buttons at the other, and each counted as one block, so the 1,200 px of nothing between them was a wall and she was pushed down onto
 * the page. These strips are measured by what they show (`shownIn`): every word, tab, button and picture in one is hard, its blank is not.
 * (Their direct children are full-width rows too, so naming the children instead would have built the same wall.) */
export const HEAD_STRIP = '.studio-pagehead, .tai-workspace-tools';
/* v6.8.8.14 s2 (Gate 0.3, Ty's 12-25 screenshot): she parked on a conversation's title and on "Review only" beside it. Cause: the reader's head is a surface's
 * own and its first line is prose, so both counted as content she may lie on. What says which conversation this is, and what closes or exports it, is
 * hard; the conversation under it stays content. */
const READER = '.tai-history-reader', READER_HEAD = `${READER} .ui-surface-head, ${READER} .tai-history-review > .tai-fine, ${READER} .tai-review-actions`;
export const TAI_HARD = `${PANES}, ${READER_HEAD}, [data-tai-avoid], [data-tai-terms-cards], [role="toolbar"], .topbar, ${HEAD_STRIP}, .floating-command-bar, ${PAGE_CONTROLS}`;
const ENTRY = 'textarea, input:not([type]), input[type="text"], input[type="search"], input[type="url"], input[type="email"], input[type="number"], [contenteditable=""], [contenteditable="true"]';
const ENTRY_CONTAINER = '[data-tai-avoid], .chat-composer-shell, .chat-composer-pill, .floating-command-bar, form, [role="search"], [role="toolbar"]';
/* v6.8.8.11 Gate Z.0: her pages fill the canvas. A row of a source is content to her too: she lay across the rows of Permissions & Sources
 * (their words are not paragraphs, so they counted for nothing). A glass surface itself (PANES_SOFT) weighs a little: the open canvas
 * first, then the blank part of a surface, then the least crowded spot. */
const PANE_WEIGHT = 0.3, PANES_SOFT = '.ui-surface';
const SOFT = '[data-tai-soft], img, video, canvas, table, pre, p, li, h1, h2, h3, h4, dt, dd, .tai-source, .ui-list-row, [class*="card"], [class*="bubble"], [class*="message"]';
const SOFT_CAP = 400;
/** The dock's own layer: above page content, below composers, rails, popovers and dialogs (see 51-v681-tai.css). */
export const TAI_DOCK_SIZES = [164, 144, 128] as const;
/** Orb + photon ring. The wider glow may pass beneath composers and rails: they paint above the dock. */
export const TAI_RING_SCALE = 1.1;
/** A relocation must beat the current spot by this share of its own footprint area (no wandering, no oscillation). */
const HYSTERESIS = 0.25;
/** How finely the open canvas is looked over for a clear spot, px. */
const OPEN_STEP = 40;

export interface DockPlanInput {
  width: number; height: number; hard: Rect[]; soft: Rect[]; /** glass surfaces: standing on a blank part of one costs a little (absent: none) */ panes?: Rect[]; /** try spots all over the page, not only its corners and edges */ everywhere?: boolean;
  /** Footprint for an orb of `size`: the ring square plus anything stacked under it (status, actions). */
  footprint: (size: number) => { width: number; height: number };
  last?: { left: number; top: number; size: number } | null; margin?: number;
}
export interface DockPlan { left: number; top: number; size: number; soft: number; score: number; clean: boolean }
/** v6.8.8 D2 (cause J): how much of the footprint (l, t, w, h) soft content covers, each pixel counted once. SOFT matches
 *  nested elements (a card, its paragraphs, its list items), so summing their areas counted one piece of content several
 *  times. The union of the rectangles clipped to the footprint, by vertical strips. */
export function softArea(soft: readonly Rect[], l: number, t: number, w: number, h: number): number {
  const rs: Array<[number, number, number, number]> = [];
  for (const r of soft) { const a = Math.max(r.left, l), b = Math.max(r.top, t), c = Math.min(r.right, l + w), d = Math.min(r.bottom, t + h); if (c > a && d > b) rs.push([a, b, c, d]); }
  if (rs.length <= 1) return rs.length ? (rs[0]![2] - rs[0]![0]) * (rs[0]![3] - rs[0]![1]) : 0;
  const xs = [...new Set(rs.flatMap(r => [r[0], r[2]]))].sort((p, q) => p - q);
  let total = 0;
  for (let i = 0; i + 1 < xs.length; i++) {
    const x0 = xs[i]!, x1 = xs[i + 1]!, spans = rs.filter(r => r[0] <= x0 && r[2] >= x1).map(r => [r[1], r[3]] as const).sort((p, q) => p[0] - q[0]);
    let covered = 0, from = -Infinity, to = -Infinity;
    for (const [a, b] of spans) { if (a > to) { if (to > from) covered += to - from; from = a; to = b; } else if (b > to) to = b; }
    if (to > from) covered += to - from;
    total += (x1 - x0) * covered;
  }
  return total;
}
/** v6.8.8 D2: is `last` still a safe spot: inside the viewport (with the margin) and clear of every hard obstacle? The
 *  same test taiDockPlan's hysteresis uses. */
export function taiDockSpotSafe(width: number, height: number, hard: readonly Rect[], footprint: (size: number) => { width: number; height: number }, last: { left: number; top: number; size: number }, margin = 16): boolean {
  const f = footprint(last.size);
  return last.left >= margin && last.top >= margin && last.left + f.width <= width - margin && last.top + f.height <= height - margin && !hard.some(r => hits(r, last.left, last.top, f.width, f.height, margin));
}
const hits = (r: Rect, l: number, t: number, w: number, h: number, m: number) => !(l + w + m <= r.left || l >= r.right + m || t + h + m <= r.top || t >= r.bottom + m);
/** The least crowded hard-free placement (pure; see the block comment above). Null: no safe region at any size. */
export function taiDockPlan({ width, height, hard, soft, panes = [], everywhere = false, footprint, last = null, margin = 16 }: DockPlanInput): DockPlan | null {
  const best: DockPlan[] = [];
  /** What a spot covers: every pixel of content, and a little for the surface under it. */
  const covers = (l: number, t: number, w: number, h: number) => softArea(soft, l, t, w, h) + (panes.length ? PANE_WEIGHT * softArea(panes, l, t, w, h) : 0);
  // Candidates per size: corners, edge midpoints, positions derived from every hard edge, the last spot, and every spot a
  // larger orb could use (a smaller orb fits wherever a larger one did, so shrinking never loses a clean candidate).
  const feasible: Array<[number, number]> = [];
  for (const size of TAI_DOCK_SIZES) {
    const f = footprint(size), maxX = width - f.width - margin, maxY = height - f.height - margin;
    if (maxX < margin || maxY < margin) continue;
    const xs = new Set([margin, Math.round(maxX), Math.round((margin + maxX) / 2)]), ys = new Set([Math.round(maxY), margin, Math.round((margin + maxY) / 2)]);
    for (const r of hard) { xs.add(Math.round(r.right + margin)); xs.add(Math.round(r.left - f.width - margin)); ys.add(Math.round(r.top - f.height - margin)); ys.add(Math.round(r.bottom + margin)); }
    if (last) { xs.add(Math.round(last.left)); ys.add(Math.round(last.top)); }
    if (everywhere) { for (let x = margin; x <= maxX; x += OPEN_STEP) xs.add(x); for (let y = margin; y <= maxY; y += OPEN_STEP) ys.add(y); }
    const points: Array<[number, number]> = [...feasible];
    for (const top of ys) for (const left of xs) points.push([left, top]);
    let pick: DockPlan | null = null;
    for (const [left, top] of points) {
      if (left < margin || left > maxX || top < margin || top > maxY) continue;
      if (hard.some(r => hits(r, left, top, f.width, f.height, margin))) continue;
      feasible.push([left, top]);
      const overlap = covers(left, top, f.width, f.height);
      const dist = last ? Math.hypot(left - last.left, top - last.top) : 0;
      // Small placement bias: corners first, then along a viewport edge; the open middle of a workspace last.
      // Walls are the viewport edges and the hard obstacles' edges (a spot beside a rail or under a composer is a "corner").
      let dx = Math.min(left - margin, maxX - left), dy = Math.min(top - margin, maxY - top);
      for (const r of hard) {
        if (r.top < top + f.height + margin * 2 && r.bottom > top - margin * 2) dx = Math.min(dx, Math.abs(left - r.right - margin), Math.abs(r.left - f.width - margin - left));
        if (r.left < left + f.width + margin * 2 && r.right > left - margin * 2) dy = Math.min(dy, Math.abs(top - r.bottom - margin), Math.abs(r.top - f.height - margin - top));
      }
      const corner = f.width * f.height * (dx < 2 && dy < 2 ? 0 : 0.02 + 0.1 * Math.min(1, Math.min(dx, dy) / 200));
      const score = overlap + 0.5 * dist * size + corner;
      if (!pick || score < pick.score || (score === pick.score && top > pick.top)) pick = { left, top, size, soft: overlap, score, clean: overlap === 0 };
    }
    if (pick) best.push(pick);
    if (pick?.clean) break;                                   // largest size that covers nothing wins
  }
  /* v6.8.8.11 Gate Z.0: the candidates above come from corners and hard edges, so on a page that fills the canvas the clear canvas between
     two cards was never tried and she lay across one. When none of them is clear, the page is looked over in steps, the largest size
     first, for the clear spot nearest to where she is: the open canvas, else the blank part of a surface. */
  if (best.length && !best.some(p => p.clean)) search: for (const area of panes.length ? [covers, (l: number, t: number, w: number, h: number) => softArea(soft, l, t, w, h)] : [covers]) for (const size of TAI_DOCK_SIZES) {
    const f = footprint(size), maxX = width - f.width - margin, maxY = height - f.height - margin, from = last ?? best[best.length - 1]!;
    let near: DockPlan | null = null;
    for (let top = margin; top <= maxY; top += OPEN_STEP) for (let left = margin; left <= maxX; left += OPEN_STEP) {
      const d = Math.hypot(left - from.left, top - from.top);
      if ((near && d >= near.score) || hard.some(r => hits(r, left, top, f.width, f.height, margin)) || area(left, top, f.width, f.height) > 0) continue;
      near = { left: Math.round(left), top: Math.round(top), size, soft: 0, score: d, clean: true };
    }
    if (near) { best.push(near); break search; }
  }
  if (!best.length) return null;
  // Clean at the largest size; else the least crowded spot at the smallest size she is allowed (128 px).
  const choice = best.find(p => p.clean) ?? best[best.length - 1];
  // Hysteresis: stay where we are while it is still hard-free and the new spot is not clearly better.
  if (last) {
    const f = footprint(last.size);
    if (taiDockSpotSafe(width, height, hard, footprint, last, margin)) {
      const overlap = covers(last.left, last.top, f.width, f.height);
      if (overlap - choice.soft <= HYSTERESIS * f.width * f.height && last.size >= choice.size) return { left: last.left, top: last.top, size: last.size, soft: overlap, score: overlap, clean: overlap === 0 };
    }
  }
  return choice;
}

/** v6.8.8 D2 (cause J): a placement after the first. Once placed she moves again only when a hard obstacle claims her spot,
 *  the spot leaves the viewport, the route changes (or she comes back from the Desk Lab), or Ty moves her (`redecide`);
 *  otherwise she stays exactly as she is, same spot and size (`kept`), whatever the soft overlap does. When she does
 *  re-decide, the spot is taiDockPlan's choice (unchanged), except that she never changes size while staying where she is. */
export function taiDockReplace(o: DockPlanInput & { redecide: boolean }): { plan: DockPlan | null; kept: boolean } {
  const { last } = o;
  if (last && !o.redecide && taiDockSpotSafe(o.width, o.height, o.hard, o.footprint, last, o.margin)) {
    const f = o.footprint(last.size), soft = softArea(o.soft, last.left, last.top, f.width, f.height);
    return { plan: { left: last.left, top: last.top, size: last.size, soft, score: soft, clean: soft === 0 }, kept: true };
  }
  const plan = taiDockPlan(o);
  return { plan: plan && last && plan.left === last.left && plan.top === last.top && plan.size !== last.size ? { ...plan, size: last.size } : plan, kept: false };
}
/** v6.8.8 D2: the placement warp's keyframes from where she was (`first`) to where she is (`next`): a translation, and when
 *  her size changed a scale from the top left corner as well, so the size changes with the move. Unchanged (translation
 *  only) when the size stays, as for the owner's Move. */
export function taiDockWarpFrames(first: { left: number; top: number; width: number }, next: { left: number; top: number; width: number }): Keyframe[] {
  const k = next.width > 0 && first.width > 0 && Math.abs(first.width - next.width) > 0.5 ? first.width / next.width : 1;
  return k === 1 ? [{ transform: `translate(${first.left - next.left}px, ${first.top - next.top}px)` }, { transform: 'none' }]
    : [{ transform: `translate(${first.left - next.left}px, ${first.top - next.top}px) scale(${k})`, transformOrigin: '0 0' }, { transform: 'none', transformOrigin: '0 0' }];
}

const SIDEBAR = '.sidebar';
const SIDEBAR_ITEMS = 'button, a[href], [role="button"], [role="tab"], [role="link"], input, select, label, h1, h2, h3, h4, h5, h6, p, [class*="label"], [class*="title"]';
/** The bottom of the sidebar's real content (+12 px), or its full height when its content scrolls. */
function sidebarContentBottom(el: HTMLElement, r: DOMRect): number {
  if (el.scrollHeight > el.clientHeight + 1) return r.bottom;
  let bottom = r.top;
  for (const item of el.querySelectorAll(SIDEBAR_ITEMS)) { const b = visible(item); if (b && b.bottom > bottom) bottom = b.bottom; }
  return Math.min(r.bottom, bottom + 12);
}
const visible = (el: Element) => { const r = el.getBoundingClientRect(); if (r.width < 1 || r.height < 1) return null; const s = typeof getComputedStyle === 'function' ? getComputedStyle(el) : null; return s?.visibility === 'hidden' || s?.display === 'none' || (el as HTMLElement).closest?.('[hidden]') ? null : r; };
const rectOf = (r: DOMRect | Rect, pad = 0): Rect => ({ left: r.left - pad, top: r.top - pad, right: r.right + pad, bottom: r.bottom + pad });
/* v6.8.8.6 session 2 (Gate H, Ty 12-05: opening Mini TIA's ideas or changes list made her jump around until it closed).
   Cause: her drawer (TaiDelivery.tsx, role="dialog") matched PANES' [role="dialog"], so the dock counted it as a hard
   obstacle; the drawer is placed from her orb every frame, so she moved, it followed, and she moved again. Her drawer and
   her node buttons are hers (MINE), never an obstacle, and while her drawer is open she holds her spot (`drawerHolds`):
   only Ty's own Move or the Desk Lab moves her then. The drawer picks its side (TaiDelivery miniDrawer).
   v6.9 s7 (B1): a booking's card is never covered. In her own stack it is hers (the stack is placed round her); the stage's
   popover of it is not, though it is drawn with the drawer's look: she stands clear of it. */
export const TAI_MINE = '.tai-whisper, .tai-horizon-canvas, [data-tai-move], .tai-drawer:not(.tai-terms-popover), [data-tai-drawer], [data-tai-open-node]';
/** Is Mini TIA's own drawer open? Then she holds where she is. */
export const drawerHolds = (doc: Document): boolean => !!doc.querySelector('[data-tai-drawer][data-anchor="mini"]');
/* v6.8.8.11 Gate Z.0, v6.8.8.13 s5 (C4): on a page full of controls (Abilities at 1440) there can be no clear spot at all, and she kept the last
 * page's, on top of two switches. Then she may stand closer to things (4 px instead of 16); and when a small window is all controls, she takes
 * the spot that covers least of them, never a composer, a rail, a dialog or what a page's head shows (`walls`). */
/** What she stands clear of: everything; the same, closer; or as few controls as she can. */
type DockRule = 'all' | 'close' | 'least';
/** What in a head strip is hard as a box; everything else in one counts by its words. */
const STRIP_BOXES = 'button, a[href], input, select, textarea, [role="button"], [role="tablist"], [role="toolbar"], [role="switch"], img, svg, canvas, video, progress, meter';
/** Where an element's words really are (a heading's box runs to the end of its line's room). */
function wordsOf(el: Element): Rect | null {
  const box = visible(el);
  if (typeof document.createRange === 'function' && (box || (typeof getComputedStyle === 'function' && getComputedStyle(el).display === 'contents'))) {
    const range = document.createRange(); range.selectNodeContents(el);
    const r = typeof range.getBoundingClientRect === 'function' ? range.getBoundingClientRect() : null;
    if (r && r.width > 0) return rectOf(r);
  }
  return box ? rectOf(box) : null;
}
/** What a head strip shows, piece by piece: its controls and pictures by their boxes, its words where they are. An empty spacer is nothing. */
export function shownIn(strip: Element): Rect[] {
  const out: Rect[] = [];
  const visit = (el: Element) => {
    if (el.matches(STRIP_BOXES)) { const r = visible(el); if (r) out.push(rectOf(r)); return; }
    if ([...el.childNodes].some(n => n.nodeType === 3 && !!n.textContent?.trim())) { const w = wordsOf(el); if (w) out.push(w); }
    for (const c of el.children) visit(c);
  };
  visit(strip);
  return out;
}
/** Hard and soft obstacles in the current layout (the dock, its own whisper composer, her drawer and nodes excluded). */
export function gatherDockObstacles(doc: Document, dock: Element): { hard: Rect[]; ownerHard: Rect[]; walls: Rect[]; controls: Rect[]; soft: Rect[]; panes: Rect[]; hardEls: HTMLElement[] } {
  const mine = (el: Element) => dock.contains(el) || el.contains(dock) || !!el.closest(TAI_MINE);
  const hardEls = new Set<HTMLElement>();
  for (const el of doc.querySelectorAll<HTMLElement>(TAI_HARD)) if (!mine(el)) hardEls.add(el);
  for (const el of doc.querySelectorAll<HTMLElement>(ENTRY)) {
    if (mine(el) || (el as HTMLInputElement).type === 'hidden') continue;
    hardEls.add(el);                                        // the control itself, always
    const box = el.closest<HTMLElement>(ENTRY_CONTAINER); if (box) hardEls.add(box);   // and its composer, when recognisable
  }
  // `ownerHard` is what an owner-chosen spot (Move) must clear. v6.8.5.3 D2 (owner): there the left navigation sidebar is
  // hard only down to its last tab, so the owner may rest the Mini in the empty space at its bottom (never over a tab; a
  // scrolled sidebar stays hard). Automatic placement keeps the whole sidebar hard and prefers the open field.
  const hard: Rect[] = [], ownerHard: Rect[] = [], walls: Rect[] = [], controls: Rect[] = [];
  for (const el of hardEls) {
    // C4: a strip by what it shows (Test Bench's own has no height of its own, only its tabs)
    if (el.matches(HEAD_STRIP)) { const shown = shownIn(el); hard.push(...shown); walls.push(...shown); ownerHard.push(...shown); continue; }
    const r = visible(el); if (!r) continue;
    const rect = rectOf(r, el.matches(ENTRY_CONTAINER) || el.matches(ENTRY) ? 4 : 0);
    hard.push(rect);
    (el.matches(PAGE_CONTROLS) && !el.matches(`${PANES}, [data-tai-avoid]`) ? controls : walls).push(rect);
    ownerHard.push(el.matches(SIDEBAR) ? { ...rect, bottom: sidebarContentBottom(el, r) } : rect);
  }
  const soft: Rect[] = [];
  const root = doc.querySelector('.main-content') ?? doc.body;
  for (const el of root.querySelectorAll(SOFT)) {
    if (soft.length >= SOFT_CAP) break;
    if (mine(el) || hardEls.has(el as HTMLElement) || el.closest(HEAD_STRIP)) continue;   // C4: a strip's words are hard already, where they are
    const r = visible(el); if (r && r.width * r.height < 0.5 * window.innerWidth * window.innerHeight) soft.push(rectOf(r));
  }
  const panes: Rect[] = [];
  for (const el of root.querySelectorAll(PANES_SOFT)) { if (panes.length >= SOFT_CAP) break; if (mine(el)) continue; const r = visible(el); if (r) panes.push(rectOf(r)); }
  return { hard, ownerHard, walls, controls, soft, panes, hardEls: [...hardEls] };
}
/** v6.8.5.3 Gate A — fired by the persistent TAI host after the app shell commits a route. The Mini stays where it is
 *  through the change and re-measures once the destination's real layout has settled; it never assumes a layout. */
export const TAI_ROUTE_EVENT = 'locai:route-committed';
/** After a route change: how long the page must be quiet before Mini TIA looks once more at where she stands, and how long she waits for it. */
export const TAI_PAGE_QUIET_MS = 1000, TAI_PAGE_FILL_MAX_MS = 5000;

/** v6.8.5.3 Gate P sign-off — the owner's Move control. `hard()` is what the preview sphere may not land on; `placeAt`
 *  warps the Mini (the minimize/restore FLIP warp) so her orb centres on the chosen point. False: not a valid spot. */
export interface TaiDockMover { orbSize(): number; canPlace(cx: number, cy: number): boolean; placeAt(cx: number, cy: number): boolean }
/** The placement warp: the same 560 ms curve as TaiCompanion's minimize/restore FLIP, carried by the horizon. */
export const TAI_MOVE_WARP = { duration: 560, easing: 'cubic-bezier(.2,.8,.2,1)' } as const;
/** A spot the owner chose, kept across routes until a hard obstacle claims it (module state: the dock is one per app). */
let ownerSpot: { left: number; top: number; size: number } | null = null;
export function __resetTaiDockForTests(): void { ownerSpot = null; }

/** `dockEl`: the Mini's orb element as rendered now. A new one (the dock rendered into the Desk Lab's 2× view or back out,
 *  or rewrapped when a conversation appears) re-runs the placement on the new dock instead of the detached old one. */
export function useTaiDock(active: boolean, reduced: boolean, ref: RefObject<HTMLDivElement | null>, mover?: { current: TaiDockMover | null }, dockEl?: HTMLElement | null): void {
  useLayoutEffect(() => {
    const orb = ref.current, dock = orb?.closest<HTMLElement>('.tai-dock');
    if (!active || !dock || !orb) return;
    let animation: Animation | null = null, placed = false, scheduled: number | null = null;
    let last: { left: number; top: number; size: number } | null = null, moving = false;
    let rule: DockRule = 'all';
    let lastHard: Rect[] = [], lastFootprint: (size: number) => { width: number; height: number } = size => ({ width: size, height: size });
    const observed = new Set<HTMLElement>();
    // v6.8.8 D2: what asked for each placement (counted in dockStats.ts; the dock's data attributes show the last)
    const pendingTriggers = new Set<DockTrigger>(); let placements = 0;
    const queue = (why: DockTrigger = 'observer') => { pendingTriggers.add(why); if (scheduled == null) scheduled = requestAnimationFrame(() => { scheduled = null; place(); }); };
    /* v6.8.5.3 D2 (owner) — the honeycomb around the resting Mini falls inward into her photon ring, exactly as it falls
       into a composer (the Surface Field's second void, voidField.ts `orb`). Claimed where she settles: after a placement
       warp lands, never mid-flight; released when she leaves the dock. */
    const voidOwner = Symbol('tai-mini-orb');
    const claimOrb = () => {
      const r = orb.getBoundingClientRect(); if (r.width < 1) { releaseOrbVoid(voidOwner); return; }
      const R = r.width / 2 * TAI_RING_SCALE * Math.max(1, horizon.state.settings.size), cx = r.left + r.width / 2, cy = r.top + r.height / 2;
      claimOrbVoid(voidOwner, { x: cx - R, y: cy - R, w: 2 * R, h: 2 * R, r: R });
    };
    const ro = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(() => queue('observer'));
    // A floating Mini is outside the workbench's scroll ancestry. Wheel input
    // over its orb should still scroll the Test Lab pane underneath, not die at body.
    const wheel = (e: WheelEvent) => {
      if (e.ctrlKey || (e.target instanceof Element && e.target.closest('.tai-whisper'))) return;
      const pane = document.querySelector<HTMLElement>('.test-lab [data-tl-scroll]');
      if (!pane) return;
      const r = pane.getBoundingClientRect();
      if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) return;
      const unit = e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? pane.clientHeight : 1, before = pane.scrollTop;
      pane.scrollTop += e.deltaY * unit;
      if (pane.scrollTop !== before) { e.preventDefault(); e.stopPropagation(); }
    };
    dock.addEventListener('wheel', wheel, { passive: false });
    /* v6.8.7.3 D10 — while a Desk Lab run is on she sits on its preview (deskPresence.ts says where, as a share of the
       stage as shown) and follows it through scrolling, resizing and the 2× view. Arriving, moving aside and leaving use
       the owner's move warp; following the stage does not animate. Off: the normal placement below, unchanged. */
    let onDesk = false, deskPlaceShown: unknown = null, follow: number | null = null;
    const deskPlace = (): boolean => {
      const s = deskPresence.state();
      if (!s.on) return false;
      const stage = deskPresenceStage(), r = stage?.getBoundingClientRect();
      if (!s.place || !r || r.width < 1 || r.height < 1) return true;   // the stage is changing: she holds still
      const size = DESK_TAI_ORB, first = dock.getBoundingClientRect();
      const left = r.left + s.place.x * r.width - size / 2, top = r.top + s.place.y * r.height - size / 2;
      dock.dataset.taiDockPlacement = 'desk'; dock.dataset.taiDockSize = String(size);
      const near = (a: string, b: number) => Math.abs(parseFloat(a) - b) < 0.5;
      if (near(dock.style.left, left) && near(dock.style.top, top) && near(dock.style.width, size)) { onDesk = true; deskPlaceShown = s.place; return true; }
      const warp = !onDesk || deskPlaceShown !== s.place;
      onDesk = true; deskPlaceShown = s.place;
      if (warp || animation?.playState !== 'running') { animation?.cancel(); animation = null; }
      dock.style.width = `${size}px`; orb.style.width = orb.style.height = `${size}px`;
      dock.style.right = dock.style.bottom = 'auto'; dock.style.left = `${left}px`; dock.style.top = `${top}px`;
      releaseOrbVoid(voidOwner);
      const next = dock.getBoundingClientRect();
      if (warp && placed && !reduced && dock.animate && (first.left !== next.left || first.top !== next.top)) {
        animation = dock.animate([{ transform: `translate(${first.left - next.left}px, ${first.top - next.top}px)` }, { transform: 'none' }], TAI_MOVE_WARP);
        dock.dataset.taiDockAnimation = 'desk-warp';
        horizon.trackTransition(animation);
      }
      placed = true;
      return true;
    };
    const followStage = () => { follow = null; if (!deskPresence.state().on) return; deskPlace(); follow = requestAnimationFrame(followStage); };
    const deskChanged = () => {
      if (deskPresence.state().on) { deskPlace(); if (follow == null) follow = requestAnimationFrame(followStage); return; }
      if (follow != null) { cancelAnimationFrame(follow); follow = null; }
      if (onDesk) { onDesk = false; deskPlaceShown = null; moving = true; pendingTriggers.add('desk'); place(); moving = false; }   // back where she was
    };
    const unsubscribeDesk = deskPresence.subscribe(deskChanged);
    const place = () => {
      if (deskPlace()) return;
      const t0 = performance.now();
      const triggers: DockTrigger[] = pendingTriggers.size ? [...pendingTriggers] : [placed ? 'observer' : 'first']; pendingTriggers.clear();
      // Gate H (12-05): her drawer is open: she holds her spot (Ty's own Move still moves her). Its closing re-measures.
      if (placed && last && !triggers.includes('owner') && drawerHolds(document)) { dock.dataset.taiDockHeld = 'drawer'; return; }
      delete dock.dataset.taiDockHeld;
      const { hard, ownerHard, walls, controls, soft, panes, hardEls } = gatherDockObstacles(document, dock);
      // A composer that grows (multi-line draft) resizes: observed, so TIA moves only if it now overlaps her.
      for (const el of observed) if (!hardEls.includes(el)) { ro?.unobserve(el); observed.delete(el); }
      for (const el of hardEls) if (!observed.has(el)) { ro?.observe(el); observed.add(el); }
      const first = dock.getBoundingClientRect();
      const ring = TAI_RING_SCALE * Math.max(1, horizon.state.settings.size);
      const oldWidth = dock.style.width, oldOrbWidth = orb.style.width, oldOrbHeight = orb.style.height;
      const below = Math.max(36, dock.offsetHeight - orb.offsetHeight);   // status + actions stacked under the orb
      const footprint = (size: number) => ({ width: Math.max(size * ring, Math.min(260, dock.querySelector<HTMLElement>('.tai-dock-actions')?.offsetWidth ?? 0)), height: size * ring + below });
      // The owner's chosen spot wins while it is still inside the viewport and clear of every hard obstacle.
      const own = ownerSpot && ((f: { width: number; height: number }) => ownerSpot!.left >= 0 && ownerSpot!.top >= 0 && ownerSpot!.left + f.width <= window.innerWidth && ownerSpot!.top + f.height <= window.innerHeight
        && !ownerHard.some(r => !(ownerSpot!.left + f.width <= r.left || ownerSpot!.left >= r.right || ownerSpot!.top + f.height <= r.top || ownerSpot!.top >= r.bottom)))(footprint(ownerSpot.size));
      if (ownerSpot && !own) ownerSpot = null;
      // Hands must keep its observed target visible. Reuse the existing measured
      // sidebar clearance (only empty space below actual controls) when needed.
      const inspection = document.querySelector('[data-hands-window-inspection]');
      const inspectionRect = inspection ? visible(inspection) : null;
      const handsSurfaceVisible = !!inspectionRect && inspectionRect.top < window.innerHeight && inspectionRect.bottom > 0;
      const placementHard = dock.querySelector('[data-tai-hands-state]') || handsSurfaceVisible ? ownerHard : hard;
      /* v6.8.8 D2 (cause J): once placed, she moves again only when a hard obstacle claims her spot, the spot leaves the
         viewport, the route changes (or she comes back from the Desk Lab), or Ty moves her. A change in soft overlap alone
         (a scroll, content arriving) never moves her: until then she stays exactly as she is, at the same size, without
         re-deciding. Where she first lands, and where she goes when something does claim her spot, is taiDockPlan's
         choice, unchanged. */
      const redecide = !last || moving || triggers.some(t => t === 'route' || t === 'first' || t === 'desk' || t === 'owner');
      const ask = (by: DockRule, again: boolean) => taiDockReplace({ width: window.innerWidth, height: window.innerHeight, footprint, last: by === 'least' && again ? null : last, redecide: again, margin: by === 'close' || by === 'least' ? 4 : 16,
        ...(by === 'least' ? { hard: walls, soft: controls, panes: soft, everywhere: true } : { hard: placementHard, soft, panes }) });
      const choose = () => {
        const held = redecide ? null : ask(rule, false); if (held?.kept) return held;      // her spot stands by the rule it was chosen by
        const first = ask('all', redecide); if (first.plan) { rule = 'all'; return first; }
        for (const by of ['close', 'least'] as const) { const got = ask(by, true); if (got.plan) { rule = by; return got; } }
        return first;                                                                      // a dialog over everything: she stays
      };
      const next = own && ownerSpot ? null : choose();
      const keep = !!next?.kept, plan = own && ownerSpot ? { ...ownerSpot, soft: 0, score: 0, clean: true } : next!.plan;
      const costMs = performance.now() - t0, result = !plan ? 'no-safe-region' : own ? 'owner' : plan.clean ? 'clear' : 'least-crowded';
      dock.dataset.taiDockCostMs = costMs.toFixed(2);
      dock.dataset.taiDockPlacement = result;
      dock.dataset.taiDockTrigger = triggers.join(' '); dock.dataset.taiDockKept = String(keep); dock.dataset.taiDockPlacements = String(++placements);
      const noted = (moved: boolean, sizeChanged: boolean) => { dock.dataset.taiDockMoved = String(moved); dock.dataset.taiDockSizeChanged = String(sizeChanged); noteDockPlacement({ at: performance.now(), triggers, result, moved, sizeChanged, kept: keep, costMs }); };
      lastHard = ownerHard; lastFootprint = footprint;
      // No hard-free region (a viewport-covering modal): keep the last placement; composers and dialogs paint above.
      if (!plan) { dock.style.width = oldWidth; orb.style.width = oldOrbWidth; orb.style.height = oldOrbHeight; noted(false, false); return; }
      last = { left: plan.left, top: plan.top, size: plan.size };
      const size = plan.size, f = footprint(size), overhang = (f.width - size) / 2;
      dock.style.width = `${size}px`; orb.style.width = orb.style.height = `${size}px`;
      dock.dataset.taiDockSize = String(size);
      const left = `${plan.left + overhang}px`, top = `${plan.top + (size * ring - size) / 2}px`;
      // CSSOM serializes e.g. 30.200000000000003px as 30.2px. Compare numeric
      // geometry, otherwise a no-op observer cancels an actual owner's warp.
      const samePixel = (a: string, b: number) => Math.abs(parseFloat(a) - b) < 0.01;
      if (samePixel(dock.style.left, parseFloat(left)) && samePixel(dock.style.top, parseFloat(top)) && samePixel(oldWidth, size)) { dock.dataset.taiDockAnimation = animation?.playState ?? 'rest'; placed = true; noted(false, false); if (!animation || animation.playState !== 'running') claimOrb(); return; }
      noted(!(samePixel(dock.style.left, parseFloat(left)) && samePixel(dock.style.top, parseFloat(top))), !samePixel(oldWidth, size));
      if (animation?.playState === 'running') dock.dataset.taiDockAnimation = 'retargeted';
      animation?.cancel();
      dock.style.right = dock.style.bottom = 'auto'; dock.style.left = left; dock.style.top = top;
      const after = dock.getBoundingClientRect();
      if (placed && !reduced && dock.animate && (first.left !== after.left || first.top !== after.top)) {
        const warp = moving ? TAI_MOVE_WARP : { duration: 280, easing: 'ease-out' };
        // v6.8.8 D2: a move that changes her size changes it with the move, not as a jump before it (taiDockWarpFrames)
        animation = dock.animate(taiDockWarpFrames(first, after), warp);
        dock.dataset.taiDockAnimation = moving ? 'owner-warp' : 'layout-move';
        horizon.trackTransition(animation);
        releaseOrbVoid(voidOwner);
        const landing = animation; landing.addEventListener('finish', () => { if (animation === landing) { dock.dataset.taiDockAnimation = 'finished'; claimOrb(); } }, { once: true });
      } else claimOrb();
      placed = true;
    };
    place();
    // v6.9 s7 (B1): what stands under her grows (a line she says, a hidden booking's pill). Nothing re-measured her own box, so near the window's foot her buttons went out of it. Only then does she move for it.
    const grown = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(() => { const b = dockStands(dock); if (b.bottom > window.innerHeight || b.right > window.innerWidth) queue('observer'); });
    grown?.observe(dock);
    if (deskPresence.state().on) deskChanged();
    const spotFor = (cx: number, cy: number) => {
      const size = last?.size ?? TAI_DOCK_SIZES[0], f = lastFootprint(size), ringPx = size * TAI_RING_SCALE * Math.max(1, horizon.state.settings.size);
      const left = Math.round(cx - f.width / 2), top = Math.round(cy - ringPx / 2);
      const ok = left >= 0 && top >= 0 && left + f.width <= window.innerWidth && top + f.height <= window.innerHeight
        && !lastHard.some(r => !(left + f.width <= r.left || left >= r.right || top + f.height <= r.top || top >= r.bottom));
      return ok ? { left, top, size } : null;
    };
    if (mover) mover.current = {
      orbSize: () => (last?.size ?? TAI_DOCK_SIZES[0]) * TAI_RING_SCALE * Math.max(1, horizon.state.settings.size),
      canPlace: (cx, cy) => !!spotFor(cx, cy),
      placeAt: (cx, cy) => {
        const spot = spotFor(cx, cy); if (!spot) return false;
        ownerSpot = spot; moving = true; pendingTriggers.add('owner'); place(); moving = false;
        return true;
      },
    };
    let ringSize = horizon.state.settings.size;
    const unsubscribe = subscribeHorizon(() => { if (ringSize !== horizon.state.settings.size) { ringSize = horizon.state.settings.size; queue('horizon'); } });
    let filled: ReturnType<typeof setTimeout> | null = null, fillUntil = 0;
    const whenQuiet = () => { if (filled) clearTimeout(filled); filled = setTimeout(lookAgain, TAI_PAGE_QUIET_MS); };
    const lookAgain = () => {
      filled = null; if (!last || ownerSpot) return;
      const g = gatherDockObstacles(document, dock);
      const f = lastFootprint(last.size);   // her glow, her status and her buttons too
      if (softArea([...g.soft, ...g.panes], last.left, last.top, f.width, f.height) > 0) { fillUntil = 0; queue('route'); }   // one more move, no second
    };
    const mo = typeof MutationObserver === 'undefined' ? null : new MutationObserver(records => {
      if (performance.now() < fillUntil && records.some(r => r.type === 'childList' && !dock.contains(r.target))) whenQuiet();
      // C4: something arrived in, or left, a head strip she may be standing in, or its words changed (another chat's title): measured again (she stays
      // unless it claims her spot)
      if (records.some(r => (r.type === 'childList' && r.target instanceof Element && !!r.target.closest(HEAD_STRIP)) || (r.type === 'characterData' && !!r.target.parentElement?.closest(HEAD_STRIP)))) { queue('mutation'); return; }
      if (records.some(r => !dock.contains(r.target) && (r.type === 'attributes' ? r.target instanceof Element && r.target.matches(`${TAI_HARD}, .srail-zone, .app-shell`) : [...r.addedNodes, ...r.removedNodes].some(n => n instanceof Element && (n.matches(`${TAI_HARD}, ${ENTRY}`) || n.querySelector(`${TAI_HARD}, ${ENTRY}`)))))) queue('mutation');
    });
    mo?.observe(document.body, { attributes: true, childList: true, characterData: true, subtree: true, attributeFilter: ['class', 'hidden', 'open', 'style', 'data-rail', 'data-space'] });
    // Overlay rails move by CSS transform without resizing. Re-measure their final footprint.
    const transition = (e: TransitionEvent) => { if (e.target instanceof Element && e.target.matches(TAI_HARD)) queue('transition'); };
    document.addEventListener('transitionend', transition);
    const resized = () => queue('resize');
    window.addEventListener('resize', resized);
    // Desk Lab scrolls inside its workbench. Controls move without resizing;
    // refresh their final rectangles once scrolling settles, not on every tick.
    let scrollSettle: ReturnType<typeof setTimeout> | null = null;
    const scrolled = () => { if (scrollSettle) clearTimeout(scrollSettle); scrollSettle = setTimeout(() => { scrollSettle = null; queue('scroll'); }, 120); };
    document.addEventListener('scroll', scrolled, true);
    // A route commit: wait one frame for the destination to lay out, then measure on the next (bounded, one move).
    let settle: number | null = null;
    /* v6.8.8.11 Gate Z.0: a page reads what it shows after it opens, so the spot chosen at the commit was often chosen on an empty page.
       Once, when the page has gone quiet, she looks again, and only if she stands on something: a clear spot is never left. */
    const routed = () => {
      if (settle != null) cancelAnimationFrame(settle); settle = requestAnimationFrame(() => { settle = null; queue('route'); });
      fillUntil = performance.now() + TAI_PAGE_FILL_MAX_MS; whenQuiet();
    };
    window.addEventListener(TAI_ROUTE_EVENT, routed);
    return () => { grown?.disconnect(); unsubscribeDesk(); if (follow != null) cancelAnimationFrame(follow); dock.removeEventListener('wheel', wheel); releaseOrbVoid(voidOwner); if (mover) mover.current = null; window.removeEventListener(TAI_ROUTE_EVENT, routed); if (settle != null) cancelAnimationFrame(settle); if (filled) clearTimeout(filled); unsubscribe(); ro?.disconnect(); mo?.disconnect(); window.removeEventListener('resize', resized); document.removeEventListener('scroll', scrolled, true); if (scrollSettle) clearTimeout(scrollSettle); document.removeEventListener('transitionend', transition); if (scheduled != null) cancelAnimationFrame(scheduled); animation?.cancel(); };
  }, [active, reduced, ref, dockEl]);
}
