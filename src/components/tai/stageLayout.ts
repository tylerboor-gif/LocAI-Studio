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

/** Follows the newest line of a scroll box while he is at its bottom. `key` changes whenever a line is added or grows.
 *  Spread the result on the box: `<ol {...follow}>` (its ref and its scroll handler). */
export function useStickToBottom<T extends HTMLElement>(key: unknown): { ref: RefObject<T | null>; onScroll: () => void } {
  const ref = useRef<T | null>(null), follow = useRef(true);
  useLayoutEffect(() => { const el = ref.current; if (el && follow.current) el.scrollTop = el.scrollHeight; }, [key]);
  return { ref, onScroll: () => { const el = ref.current; if (el) follow.current = nearBottom(el); } };
}
