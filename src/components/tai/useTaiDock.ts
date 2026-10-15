import { useLayoutEffect, type RefObject } from 'react';
import { horizon } from './horizon/horizonBus';

/** Test Lab-local destination; only measured occupied chrome contributes. */
export function taiDockLeft(viewport: number, dockWidth: number, occupiedLeft: number, occupiedRight = viewport, margin = 16): number {
  return Math.max(margin, Math.min(occupiedLeft + margin, occupiedRight - dockWidth - margin, viewport - dockWidth - margin));
}

export function useTaiDock(active: boolean, reduced: boolean, ref: RefObject<HTMLDivElement | null>): void {
  useLayoutEffect(() => {
    const dock = ref.current?.closest<HTMLElement>('.tai-dock');
    if (!active || !dock) return;
    const shell = dock.closest('.app-shell') ?? document.querySelector('.app-shell');
    const chrome = Array.from(document.querySelectorAll<HTMLElement>('.sidebar, .srail-zone .srail'));
    let animation: Animation | null = null, placed = false, ro: ResizeObserver | null = null;
    const place = () => {
      const first = dock.getBoundingClientRect();
      let left = 0, right = window.innerWidth;
      for (const el of chrome) {
        if (el.classList.contains('srail') && !el.closest('.srail-zone.pinned')) continue;
        const r = el.getBoundingClientRect();
        if (r.width < 1 || r.height < 1 || getComputedStyle(el).visibility === 'hidden' || getComputedStyle(el).display === 'none') continue;
        if (r.left <= 1) left = Math.max(left, r.right);
        else if (r.right >= window.innerWidth - 1) right = Math.min(right, r.left);
      }
      // The luminous sprite extends beyond the neural hit area. Reserve its
      // measured visual bounds too, rather than letting the ring touch chrome.
      const ring = dock.querySelector<HTMLElement>('.tai-hz-dock-ring');
      const visual = ring?.getBoundingClientRect();
      const orbWidth = ref.current!.clientWidth || first.width;
      const scale = visual && orbWidth > 0 ? Math.max(1, visual.width / orbWidth) : 1.24;
      const size = Math.max(48, Math.floor(Math.min(window.innerWidth <= 640 ? 132 : 164, Math.max(0, right - left - 32) / scale)));
      dock.style.width = `${size}px`;
      ref.current!.style.width = ref.current!.style.height = `${size}px`;
      const overLeft = Math.ceil(size * (scale - 1) / 2);
      const overRight = overLeft;
      if (ring) ro?.observe(ring);
      const x = taiDockLeft(window.innerWidth, size + overLeft + overRight, left, right) + overLeft;
      if (dock.style.left === `${x}px`) return;
      animation?.cancel();
      dock.style.right = 'auto'; dock.style.left = `${x}px`;
      const last = dock.getBoundingClientRect();
      if (placed && !reduced && dock.animate && first.left !== last.left) {
        animation = dock.animate([{ transform: `translateX(${first.left - last.left}px)` }, { transform: 'none' }], { duration: 280, easing: 'ease-out' });
        horizon.trackTransition(animation);
      }
      placed = true;
    };
    place();
    ro = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(place);
    for (const el of [...chrome, dock]) ro?.observe(el);
    const mo = typeof MutationObserver === 'undefined' ? null : new MutationObserver(place);
    if (shell) mo?.observe(shell, { attributes: true, subtree: true, attributeFilter: ['class', 'data-rail', 'data-space'] });
    const children = typeof MutationObserver === 'undefined' ? null : new MutationObserver(place);
    children?.observe(dock, { childList: true, subtree: true });
    window.addEventListener('resize', place);
    return () => { ro?.disconnect(); mo?.disconnect(); children?.disconnect(); window.removeEventListener('resize', place); animation?.cancel(); };
  }, [active, reduced, ref]);
}
