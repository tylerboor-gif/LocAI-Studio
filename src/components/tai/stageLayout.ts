// ── tai/stageLayout.ts (v6.8.8.6 session 4B, small items) — the stage transcript keeps clear of the composer, and follows ─
// Cause 1 (Ty's screenshot, 12-06: her web answer ran on under the composer, "They list roses…" cut off): the transcript
// (.tai-streamer) is placed at a fixed 32 px above the stage's bottom (58-v6832.css), and the stage reserves a fixed
// 150 px for the composer (71-v6852-void.css). The composer is not a fixed height: it grows with typed lines, the preview,
// approvals and the vision card beside it, and on a wide window it sits low over the stage. Nothing measured it, so the
// transcript's last lines could sit under it. Now the stage measures where the composer's top is and the transcript's
// bottom stays at least COMPOSER_GAP_PX above it (the `--taui-composer-clear` the stylesheet reads), whatever its height.
// Cause 2 (it sometimes stopped scrolling to the newest line): v6.8.4 (62-v684-tai-context.css) made the transcript a
// scroll box that starts at the top (it was a clipped box that kept its newest line at the bottom), and nothing scrolled
// it when a line was added or a reply grew. Now it follows the newest line while he is at (or near) the bottom, and leaves
// it where he put it once he scrolls up to read; reaching the bottom again resumes following.
// v6.9 session 7 (B3). Cause 3 (Ty's laptop, both sidebars open): her orb is always as large as the stage allows and stands in its middle, and the transcript was 560 px of its left corner, whatever
// was left beside her: on a narrow stage her sphere and its bars stood behind his words. The stage is planned whole now (`stagePlan`): where there is room beside her the transcript takes
// that room and no more; where there is not, it has the full width under her, and she is as large as what is left over it.
import { useLayoutEffect, useRef, type RefObject } from 'react';

export const COMPOSER_GAP_PX = 12;
export const NEAR_BOTTOM_PX = 24;
type Box = { top: number; bottom: number };
/** How far above the stage's bottom the transcript must end so it stays COMPOSER_GAP_PX above the composer's top. Zero
 *  when the composer is below the stage. Pure. */
export function composerClearance(stage: Box, composer: Box, gap = COMPOSER_GAP_PX): number {
  return composer.top < stage.bottom ? Math.ceil(stage.bottom - composer.top + gap) : 0;
}
/** Whether a scroll box shows its last line (within NEAR_BOTTOM_PX). Pure. */
export function nearBottom(el: { scrollTop: number; scrollHeight: number; clientHeight: number }, slack = NEAR_BOTTOM_PX): boolean {
  return el.scrollHeight - el.scrollTop - el.clientHeight <= slack;
}

/** Keeps `--taui-composer-clear` on the stage in step with the composer (resizes of either, and of the window). */
export function useComposerClearance(stage: RefObject<HTMLElement | null>, composer: RefObject<HTMLElement | null>): void {
  useLayoutEffect(() => {
    const st = stage.current, cv = composer.current;
    if (!st || !cv) return;
    const place = () => st.style.setProperty('--taui-composer-clear', `${composerClearance(st.getBoundingClientRect(), cv.getBoundingClientRect())}px`);
    place();
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(place) : null;
    ro?.observe(st); ro?.observe(cv);
    window.addEventListener('resize', place);
    return () => { ro?.disconnect(); window.removeEventListener('resize', place); };
  }, [stage, composer]);
}

/** Half of what she takes up, ring and glow, of the shorter side of her frame (horizonBus.ts GEOMETRY: 0.38 × 1.22, and her breath). */
export const ORB_HALF = 0.49;
/** Between her and the transcript. */
export const DOCK_GAP_PX = 14;
/** The least width beside her that a line of his can be read in. */
export const BESIDE_MIN_PX = 260;
const EDGE_PX = 12, BOTTOM_PX = 32, FRAME_MIN_PX = 180, FLOW_MIN_PX = 240, CARD_MIN_PX = 120, /** what the stage keeps for the composer (71-v6852-void.css) */ STAGE_PAD_PX = 150;
const between = (lo: number, v: number, hi: number) => Math.max(lo, Math.min(hi, v));
export interface StagePlan { at: 'beside' | 'below'; left: number; width: number; height: number; /** her frame's height, where the transcript stands under her; null: as it is */ frame: number | null; /** room kept under her frame, on a page that scrolls */ pad: number | null; /** the width beside her, for what floats over the transcript (a browser task's view) */ card: number }
/** Where her words stand on a stage of this size, so that they and she never share a pixel. `frame`: the height her frame has with nothing under it. `clear`: what the composer covers of the
 *  stage's bottom. `flows`: the stage is as tall as what is in it (a small window, where the page scrolls): what the transcript needs is taken from her first, so the composer stays where it was. Pure. */
export function stagePlan(o: { width: number; height: number; frame: number; clear: number; view: number; flows?: boolean }): StagePlan {
  const room = (frame: number) => Math.floor(o.width / 2 - ORB_HALF * Math.min(o.width, frame) - DOCK_GAP_PX - EDGE_PX), beside = room(o.frame), bottom = Math.max(BOTTOM_PX, o.clear);
  if (beside >= BESIDE_MIN_PX) return { at: 'beside', left: EDGE_PX, width: Math.min(560, beside), height: Math.round(Math.min(between(120, o.view * 0.22, 220), o.height * 0.55)), frame: null, pad: null, card: beside };
  const width = Math.round(Math.min(720, o.width - EDGE_PX * 2)), left = Math.round((o.width - width) / 2);
  if (o.flows) {
    const height = Math.round(between(96, o.view * 0.2, 180)), pad = Math.ceil(bottom + height + DOCK_GAP_PX), frame = Math.round(Math.max(Math.min(o.frame, FLOW_MIN_PX), o.frame - Math.max(0, pad - STAGE_PAD_PX)));
    return { at: 'below', left, width, height, frame, pad, card: Math.max(CARD_MIN_PX, room(frame)) };
  }
  const free = o.height - bottom, height = Math.round(Math.max(64, Math.min(between(96, free * 0.27, 200), free - FRAME_MIN_PX - DOCK_GAP_PX)));
  const frame = Math.max(120, Math.floor(free - height - DOCK_GAP_PX));
  return { at: 'below', left, width, height, frame, pad: null, card: Math.max(CARD_MIN_PX, room(frame)) };
}
/** A small window, where the stage is as tall as what is in it (58-v6832.css, Gate D). */
const FLOWS = '(max-width: 1180px), (max-height: 639px)';
/** Keeps the stage's plan in step with its size, the composer's, the window's and the transcript's first line. Nothing said yet: she has the stage to herself. */
export function useStagePlan(stage: RefObject<HTMLElement | null>, composer: RefObject<HTMLElement | null>): void {
  useLayoutEffect(() => {
    const st = stage.current, cv = composer.current; if (!st || !cv) return;
    const vars = ['--taui-dock-left', '--taui-dock-w', '--taui-dock-h', '--taui-orb-h', '--taui-dock-pad', '--taui-card-w'], lines = st.querySelector('.tai-streamer'), off = () => { delete st.dataset.transcript; for (const v of vars) st.style.removeProperty(v); };
    const place = () => {
      const flows = globalThis.matchMedia?.(FLOWS)?.matches === true; if (flows) off();   // the stage is as tall as what is in it: everything is measured as it is with nothing taken or added, or each line would add to the last
      const box = st.getBoundingClientRect(); if (box.width < 2 || box.height < 2) return;
      if (!lines?.childElementCount) { off(); return; }
      const frame = st.querySelector<HTMLElement>('.tai-stage-frame'), own = flows ? frame?.offsetHeight ?? box.height : st.clientHeight - (parseFloat(getComputedStyle(st).paddingBottom) || 0);
      const p = stagePlan({ width: box.width, height: box.height, frame: own, clear: composerClearance(box, cv.getBoundingClientRect()), view: window.innerHeight, flows });
      st.dataset.transcript = p.at;
      const say = (k: string, v: number | null) => { if (v === null) st.style.removeProperty(k); else st.style.setProperty(k, `${v}px`); };
      say('--taui-dock-left', p.left); say('--taui-dock-w', p.width); say('--taui-dock-h', p.height); say('--taui-orb-h', p.frame); say('--taui-dock-pad', p.pad); say('--taui-card-w', p.card);
    };
    place();
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(place) : null;
    ro?.observe(st); ro?.observe(cv); window.addEventListener('resize', place);
    const mo = lines && typeof MutationObserver !== 'undefined' ? new MutationObserver(place) : null;   // the first line said, and a conversation cleared
    if (lines) mo?.observe(lines, { childList: true });
    return () => { ro?.disconnect(); mo?.disconnect(); window.removeEventListener('resize', place); };
  }, [stage, composer]);
}

/** The least width a booking's card can be read and answered in. */
const STACK_MIN_PX = 320;
/** The page between the side list and the rail, where they stand on it and not over it: what floats beside her belongs there. */
export function paneEdges(vw: number): { lo: number; hi: number } {
  const list = document.querySelector<HTMLElement>('.app-shell > .sidebar'), a = list && getComputedStyle(list).visibility !== 'hidden' ? list.getBoundingClientRect() : null, b = document.querySelector<HTMLElement>('.srail-zone .srail')?.getBoundingClientRect();
  return { lo: a && a.width > 0 && a.right > 0 && a.right < vw / 2 ? a.right : 0, hi: b && b.width > 0 && b.left > vw / 2 && b.left < vw ? b.left : vw };
}
export interface MiniStackPlace { left: number; top: number; width: number; side: 'left' | 'right' | 'above' | 'below'; /** the most it may be tall there */ maxH: number }
/** Where Mini TIA's stack (her composer, a card that waits) opens: beside her where there is room, else over or under her, inside the window and never on her or her buttons. v6.9 s7 (B1). Cause
 *  (Ty's Activity page): a booking's card is taller than what was left above or below her, and the stack was pushed back into the window over her own controls. Its height gives way now.
 *  `roof`: the top bar's lower edge; `lo`, `hi`: the page between the side list and a pinned rail; the stack stands on none of them. With no side wide enough and no room over or under her for
 *  all of it, a narrower one beside her. Pure. */
export function miniStackPlace(o: { dock: { left: number; top: number; right: number; bottom: number }; vw: number; vh: number; h: number; roof?: number; lo?: number; hi?: number; width?: number; m?: number; gap?: number }): MiniStackPlace {
  const { dock: d, vw, vh, h } = o, m = o.m ?? 16, gap = o.gap ?? 14, roof = Math.max(m, (o.roof ?? 0) + 8), paned = (o.hi ?? vw) - (o.lo ?? 0) - m * 2 >= STACK_MIN_PX, lo = (paned ? o.lo ?? 0 : 0) + m, hi = (paned ? o.hi ?? vw : vw) - m, width = Math.min(o.width ?? 440, hi - lo);
  const tall = vh - m - roof, over = d.top - gap - roof, under = vh - m - d.bottom - gap, left = between(lo, (d.left + d.right) / 2 - width / 2, Math.max(lo, hi - width)), toLeft = d.left - gap - lo, toRight = hi - d.right - gap;
  const level = (at: number) => between(roof, at, Math.max(roof, vh - Math.min(h, tall) - m));
  const beside = (side: 'left' | 'right', w: number): MiniStackPlace => ({ left: side === 'left' ? d.left - gap - w : d.right + gap, top: level(d.bottom - Math.min(h, tall)), width: w, side, maxH: tall });
  if (toLeft >= width) return beside('left', width);
  if (toRight >= width) return beside('right', width);
  if (over < h && under < h && Math.max(toLeft, toRight) >= STACK_MIN_PX) return toLeft >= toRight ? beside('left', Math.floor(toLeft)) : beside('right', Math.floor(toRight));
  if (over >= h || over >= under) { const maxH = Math.max(120, over); return { left, top: Math.max(roof, d.top - gap - Math.min(h, maxH)), width, side: 'above', maxH }; }
  return { left, top: d.bottom + gap, width, side: 'below', maxH: Math.max(120, under) };
}

/** Where the dock stands, or is going: while she glides to another spot her box on screen is still on the way, and what opens beside her belongs at the end of it. */
export function dockStands(dock: HTMLElement): { left: number; top: number; right: number; bottom: number } {
  const left = dock.offsetLeft, top = dock.offsetTop, w = dock.offsetWidth, h = dock.offsetHeight;
  return w > 0 && h > 0 && getComputedStyle(dock).position === 'fixed' ? { left, top, right: left + w, bottom: top + h } : dock.getBoundingClientRect();
}

/** Follows the newest line of a scroll box while he is at its bottom. `key` changes whenever a line is added or grows.
 *  Spread the result on the box: `<ol {...follow}>` (its ref and its scroll handler). */
export function useStickToBottom<T extends HTMLElement>(key: unknown): { ref: RefObject<T | null>; onScroll: () => void } {
  const ref = useRef<T | null>(null), follow = useRef(true);
  useLayoutEffect(() => { const el = ref.current; if (el && follow.current) el.scrollTop = el.scrollHeight; }, [key]);
  // v6.9 s7: the box takes another size (a sidebar opens, the composer grows): the newest line stays in it
  useLayoutEffect(() => {
    const el = ref.current; if (!el || typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(() => { if (follow.current) el.scrollTop = el.scrollHeight; });
    ro.observe(el); return () => ro.disconnect();
  }, []);
  return { ref, onScroll: () => { const el = ref.current; if (el) follow.current = nearBottom(el); } };
}
