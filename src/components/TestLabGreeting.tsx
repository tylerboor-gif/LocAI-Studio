import { useEffect, useState } from 'react';
import { EYEBROW_LINES, greetingFor, localDateKey } from '../utils/welcomeLines';

export const TEST_LAB_GREETING_MS = 7000;

/** Lives inside the one visible header publication. Timers never rerender or remount TAI. */
export function TestLabGreeting() {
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
  return <div className="test-lab-greeting" data-test-lab-greeting aria-live="off">
    <span className="test-lab-hello">{clock.index === 0 ? greetingFor(clock.date) : EYEBROW_LINES[clock.index - 1]}</span>
    <time dateTime={localDateKey(clock.date)}>{clock.date.toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric' })}</time>
  </div>;
}
