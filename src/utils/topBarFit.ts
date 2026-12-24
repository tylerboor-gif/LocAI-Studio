// ── topBarFit.ts — what the top bar gives up, in order, when it does not all fit ──
//
// The bar is one row in normal layout: the tabs, then the New models and Ticket pills with Quick Ask, then the spend and backup
// controls. Nothing in it is ever drawn over anything else. How much fits depends on the window AND on what is in the bar now (the
// provider's name, a waiting job, eight seats' spend), so it is measured, not guessed from the window's width: each step below is
// tried in turn and the first that fits is kept. What each step hides or tightens is CSS (`data-tight` in 03-studio-chrome.css).
// Quick Ask narrows by itself before any step is taken.

/** In order. The words go first (each control keeps its hover text), then the search field becomes its button, and only then do the
 *  tabs give up any room. The last step lets the row of tabs scroll: a window too narrow for all of them. */
export const TOP_BAR_STEPS = ['notes', 'labels', 'search', 'tabs', 'marks', 'scroll'] as const;

/** Does everything in the row end inside the bar? */
function fits(bar: HTMLElement): boolean {
  const last = bar.lastElementChild;
  if (!last) return true;
  const inner = bar.getBoundingClientRect().right - (parseFloat(getComputedStyle(bar).paddingRight) || 0);
  return last.getBoundingClientRect().right <= inner + 0.5;
}

/** Keeps the fewest steps that make the row fit; returns how many. */
export function fitTopBar(bar: HTMLElement): number {
  for (let n = 0; ; n++) {
    bar.dataset.tight = TOP_BAR_STEPS.slice(0, n).join(' ');
    if (n === TOP_BAR_STEPS.length || fits(bar)) return n;
  }
}

/** Fits the bar now, and again whenever the window or anything in the bar changes size. */
export function watchTopBar(bar: HTMLElement): () => void {
  fitTopBar(bar);
  if (typeof ResizeObserver === 'undefined') return () => undefined;
  const seen = new ResizeObserver(() => { fitTopBar(bar); });
  seen.observe(bar);
  for (const group of Array.from(bar.children)) { seen.observe(group); for (const el of Array.from(group.children)) seen.observe(el); }
  return () => seen.disconnect();
}
