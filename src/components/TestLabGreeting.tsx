import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { EYEBROW_LINES, greetingFor, localDateKey } from '../utils/welcomeLines';

export const TEST_LAB_GREETING_MS = 15000;

/** Lives inside the one visible header publication. Timers never rerender or remount TAI. */
export function TestLabGreeting({ anchored = false }: { anchored?: boolean }) {
  const host = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const node = host.current, row = node?.closest<HTMLElement>('.studio-pagehead-row');
    const nav = row?.querySelector<HTMLElement>('[data-page-header-nav="test-lab"]');
    const anchor = document.querySelector<HTMLElement>('[data-tai-stage-anchor]');
    if (!node || !row || !nav || !anchor) return;
    const place = () => {
      const bounds = row.getBoundingClientRect(), stage = anchor.getBoundingClientRect();
      if (bounds.width <= 0 || stage.width <= 0) return;
      const center = stage.left + stage.width / 2;
      const gap = parseFloat(getComputedStyle(row).columnGap) || 0;
      const leading = nav.getBoundingClientRect().right + gap;
      const available = 2 * Math.min(center - leading, bounds.right - center);
      const wrap = available < 160;
      const width = Math.max(0, Math.min(600, wrap ? 2 * Math.min(center - bounds.left, bounds.right - center) : available));
      node.dataset.stageAligned = "true";
      row.dataset.testLabHeaderWrap = String(wrap);
      node.style.setProperty('--test-lab-greeting-width', `${width}px`);
      node.style.setProperty('--test-lab-greeting-start', `${center - bounds.left - width / 2}px`);
      // Wrapped headers can spend their existing row gap on the second line, keeping the stage/composer origin steady.
      const rowStyle = getComputedStyle(row);
      const singleLine = parseFloat(rowStyle.lineHeight) * parseFloat(getComputedStyle(node).fontSize) / parseFloat(rowStyle.fontSize);
      const extraLine = Math.max(0, node.getBoundingClientRect().height - (singleLine || 0));
      row.style.setProperty('--test-lab-header-row-gap', `${Math.max(0, gap - extraLine)}px`);
    };
    place();
    const observer = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(place);
    observer?.observe(row); observer?.observe(nav); observer?.observe(anchor);
    window.addEventListener('resize', place);
    return () => { observer?.disconnect(); window.removeEventListener('resize', place); row.style.removeProperty('--test-lab-header-row-gap'); delete row.dataset.testLabHeaderWrap; delete node.dataset.stageAligned; };
  }, [anchored]);
  const [clock, setClock] = useState(() => ({ date: new Date(), index: 0 }));
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    let index = 0, nextRotation = 0;
    const cancel = () => { clearTimeout(timer); timer = undefined; };
    const tick = () => {
      const date = new Date(), now = date.getTime();
      if (now >= nextRotation) { index = (index + 1) % (EYEBROW_LINES.length + 1); nextRotation = now + TEST_LAB_GREETING_MS; }
      setClock({ date, index });
      // One bounded timer covers both phrase cadence and minute/daypart/midnight rollover.
      timer = setTimeout(tick, Math.min(nextRotation - now, 60000 - now % 60000));
    };
    const visible = () => {
      cancel();
      if (document.visibilityState === 'hidden') return;
      index = 0; nextRotation = Date.now() + TEST_LAB_GREETING_MS;
      setClock({ date: new Date(), index });
      timer = setTimeout(tick, Math.min(TEST_LAB_GREETING_MS, 60000 - Date.now() % 60000));
    };
    visible();
    document.addEventListener('visibilitychange', visible);
    return () => { cancel(); document.removeEventListener('visibilitychange', visible); };
  }, []);
  return <div ref={host} className="test-lab-greeting" data-test-lab-greeting aria-live="off">
    <span className="test-lab-hello">{clock.index === 0 ? greetingFor(clock.date) : EYEBROW_LINES[clock.index - 1]}</span>
    <time dateTime={localDateKey(clock.date)}>{clock.date.toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric' })}</time>
  </div>;
}
