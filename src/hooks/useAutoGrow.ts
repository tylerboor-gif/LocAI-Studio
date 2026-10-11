import { useEffect, type RefObject } from 'react';

// ── useAutoGrow (v4.8) ───────────────────────────────────────────────────────
// A textarea that grows with its content, to a ceiling, then scrolls.
//
// This existed three times before this hook: FloatingCommandBar (v3.x, the
// original), Chat (v4.6.1), and nowhere at all in the Roundtable, Projects or
// Compare composers despite being asked for globally. A behaviour copied twice
// and missed three times is a hook, not a snippet.
//
// THE ORDER MATTERS: height must be reset to 'auto' BEFORE reading
// scrollHeight. Skip that and scrollHeight reports the current height, so the
// box grows and never shrinks — the bug every hand-rolled copy of this starts
// with.
export function useAutoGrow(
  ref: RefObject<HTMLTextAreaElement | null>,
  value: string,
  max = 190,
) {
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.min(max, el.scrollHeight)}px`;
    // Depends on `value` rather than an input handler so a programmatic set —
    // an injected prompt, a loaded saved prompt, a restored draft — sizes too.
  }, [ref, value, max]);
}
