import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { EYEBROW_LINES, greetingFor, localDateKey } from '../utils/welcomeLines';

export const TEST_LAB_GREETING_MS = 15000;
/** Her readout's five figures, in one line (103-v69-stage.css gives each its width). */
const READOUT_PX = 370;

/** Lives inside the one visible header publication. Timers never rerender or remount TAI. */
export function TestLabGreeting({ anchored = false }: { anchored?: boolean }) {
  const host = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const node = host.current, row = node?.closest<HTMLElement>('.studio-pagehead-row');
    const nav = row?.querySelector<HTMLElement>('[data-page-header-nav="test-lab"]');
    const anchor = document.querySelector<HTMLElement>('[data-tai-stage-anchor]');
    const seat = row?.querySelector<HTMLElement>('[data-stage-readout-seat]');   // v6.9 s7 (B4): her readout, at the row's right end
    if (!node || !row || !nav || !anchor) return;
    const lead = [nav, ...row.querySelectorAll<HTMLElement>('.studio-pagetitle, .focus-stage-pill')];
    const place = () => {
      const bounds = row.getBoundingClientRect(), stage = anchor.getBoundingClientRect();
      if (bounds.width <= 0 || stage.width <= 0) return;
      const center = stage.left + stage.width / 2;
      const gap = parseFloat(getComputedStyle(row).columnGap) || 0;
      // what stands at the row's left: its title, Focus stage, the page's pills (whichever of them are shown)
      const leading = Math.max(bounds.left, ...lead.map(el => el.getBoundingClientRect()).filter(r => r.width > 0).map(r => r.right + gap));
      // No room for her five figures beside what stands at the left: the Visuals handle stands there alone.
      if (seat) row.dataset.readoutShort = String(leading + READOUT_PX > bounds.right);
      const readout = seat?.getBoundingClientRect();
      const trailing = readout && readout.width > 0 ? readout.left - gap : bounds.right;
      // Over the stage's middle where that leaves it room; else in the middle of what the row has free; else on a line of its own.
      const centred = 2 * Math.min(center - leading, trailing - center), free = trailing - leading, between = centred < 160 && free >= 160 && readout != null && readout.width > 0;
      const wrap = !between && centred < 160, middle = between ? (leading + trailing) / 2 : center;
      const width = Math.max(0, Math.min(600, wrap ? 2 * Math.min(center - bounds.left, bounds.right - center) : between ? free : centred));
      node.dataset.stageAligned = "true";
      row.dataset.testLabHeaderWrap = String(wrap);
      node.style.setProperty('--test-lab-greeting-width', `${width}px`);
      node.style.setProperty('--test-lab-greeting-start', `${middle - bounds.left - width / 2}px`);
      // Wrapped headers can spend their existing row gap on the second line, keeping the stage/composer origin steady.
      const rowStyle = getComputedStyle(row);
      const singleLine = parseFloat(rowStyle.lineHeight) * parseFloat(getComputedStyle(node).fontSize) / parseFloat(rowStyle.fontSize);
      const extraLine = Math.max(0, node.getBoundingClientRect().height - (singleLine || 0));
      row.style.setProperty('--test-lab-header-row-gap', `${Math.max(0, gap - extraLine)}px`);
    };
    place();
    const observer = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(place);
    observer?.observe(row); for (const el of lead) observer?.observe(el); observer?.observe(anchor); if (seat) observer?.observe(seat);
    window.addEventListener('resize', place);
    return () => { observer?.disconnect(); window.removeEventListener('resize', place); row.style.removeProperty('--test-lab-header-row-gap'); delete row.dataset.testLabHeaderWrap; delete row.dataset.readoutShort; delete node.dataset.stageAligned; };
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
