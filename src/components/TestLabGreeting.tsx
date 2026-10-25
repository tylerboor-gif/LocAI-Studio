import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { EYEBROW_LINES, greetingFor, localDateKey } from '../utils/welcomeLines';

export const TEST_LAB_GREETING_MS = 15000;

/** Lives inside the one visible header publication. Timers never rerender or remount TAI. */
export function TestLabGreeting() {
  const host = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const node = host.current, row = node?.closest<HTMLElement>('.studio-pagehead-row');
    const nav = row?.querySelector<HTMLElement>('[data-page-header-nav="test-lab"]');
    const title = row?.querySelector<HTMLElement>('.studio-pagetitle');
    if (!node || !row || !nav) return;
    const place = () => {
      const bounds = row.getBoundingClientRect(), left = nav.getBoundingClientRect();
      if (bounds.width <= 0) return;
      // Reserve the actual title + tab width on BOTH sides, so the readout centres on the entire row.
      const available = bounds.width - 2 * (left.right - bounds.left + 12);
      const wrap = available < 160;
      const width = `${Math.max(160, Math.min(600, wrap ? bounds.width : available))}px`;
      if (row.dataset.testLabHeaderWrap !== String(wrap)) row.dataset.testLabHeaderWrap = String(wrap);
      if (node.style.getPropertyValue('--test-lab-greeting-width') !== width) node.style.setProperty('--test-lab-greeting-width', width);
    };
    place();
    const observer = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(place);
    observer?.observe(row); observer?.observe(nav); if (title) observer?.observe(title);
    window.addEventListener('resize', place);
    return () => { observer?.disconnect(); window.removeEventListener('resize', place); delete row.dataset.testLabHeaderWrap; };
  }, []);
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
