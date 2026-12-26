// ── pocket/screenFit.ts (v6.8.8.14 Z.1) — how high the screen really is ──
//
// Cause of the dark strip under her and the empty room under Now's buttons on Ty's iPhone 16 Pro Max: an app opened from the Home Screen draws from the very top, behind the
// status bar, but iOS can still count that bar out of the page's height. His phone checks said 440 by 894 on a screen of 440 by 956: 62 points short, which is its status bar,
// and `100%` and `100dvh` are the 894. The page then ends above the bottom edge, and its bare ground shows below. So the height is taken from the screen itself in that one
// case: on iOS, from the Home Screen, upright, and short by no more than the phone's own safe areas. Everywhere else it stays 100dvh.
export interface ScreenFacts { standalone: boolean; ios: boolean; /** the page */ width: number; height: number; /** the screen */ screenWidth: number; screenHeight: number; /** its safe areas, top and bottom together, and the top one */ safe: number; safeTop: number }
/** The height to use, in points; null: what the page says is right; undefined: it cannot be told now (the keyboard is up), so nothing changes. Pure. */
export function fullHeight(f: ScreenFacts): number | null | undefined {
  if (!f.standalone || !f.ios || !f.safeTop || f.width !== f.screenWidth) return null;
  const short = f.screenHeight - f.height; return short <= 0 ? null : short <= f.safe + 1 ? f.screenHeight : undefined;
}
/** Keeps `--full` (pocket.css) true. */
export function fitScreen(where: { standalone: boolean; ios: boolean }): void {
  if (!where.standalone || !where.ios) return;
  const probe = document.createElement('div'); probe.style.cssText = 'position:absolute;visibility:hidden;pointer-events:none;width:0;height:0;padding:env(safe-area-inset-top) 0 env(safe-area-inset-bottom)'; document.body.append(probe);
  const fit = () => {
    const s = getComputedStyle(probe), safeTop = Number.parseFloat(s.paddingTop) || 0, h = fullHeight({ ...where, width: window.innerWidth, height: window.innerHeight, screenWidth: screen.width, screenHeight: screen.height, safeTop, safe: safeTop + (Number.parseFloat(s.paddingBottom) || 0) });
    if (h === null) document.documentElement.style.removeProperty('--full'); else if (h) document.documentElement.style.setProperty('--full', `${h}px`);
  };
  // The page is higher than what iOS counts, so a field that gets the focus, or `scrollIntoView`, could push all of it up by as much. It never moves; the keyboard's own
  // pan (`offsetTop`) is left alone, and --kb goes with that.
  const v = window.visualViewport, hold = () => { if (v && v.pageTop - v.offsetTop > .5) window.scrollTo(0, 0); }; window.addEventListener('scroll', hold); v?.addEventListener('scroll', hold);
  fit(); for (const on of ['resize', 'orientationchange', 'pageshow']) window.addEventListener(on, fit);
}
