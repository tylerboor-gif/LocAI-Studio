// ── overlayRoot.ts (v6.6.3.1 Gate E / §14.3) — ONE global overlay root ──────
// A `position: fixed` element inside a transformed ancestor (a tab that bounces
// while a job waits on you, a card that lifts) is positioned against that
// ancestor, not the viewport. Every viewport overlay (sheets, toasts; later chat creation,
// conversation switchers, folder authorization, permission prompts) renders
// into this root via a portal, outside any app transform.
export const OVERLAY_ROOT_ID = 'locai-overlay-root';

export function overlayRoot(): HTMLElement | null {
  if (typeof document === 'undefined') return null;
  let el = document.getElementById(OVERLAY_ROOT_ID);
  if (!el) {
    el = document.createElement('div');
    el.id = OVERLAY_ROOT_ID;
    el.setAttribute('data-locai-overlay-root', '');
    document.body.appendChild(el);
  }
  return el;
}
