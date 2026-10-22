/* ── SurfaceField (v5.0) ──────────────────────────────────────────────────────
 *
 * The one canvas, for the whole app.
 *
 * WHY ONE AND NOT ONE PER PANE. Tiles are free in a shader; rendering contexts
 * are not. A full-bleed fixed canvas draws the entire field — sidebar, topbar,
 * every provider pane, and the gaps between them — as a single continuous
 * lattice. Panes become translucent windows onto it. That is what makes it
 * seamless: there is nothing to seam, because there is one surface. It is also
 * how the honeycomb finally reaches the provider panes rather than only the
 * outer fringes, without adding a single new mount: the field was always under
 * the pane, the pane simply has to let it through (see 11-glass.css).
 *
 * MOUNTED LAST, `z-index: -1`, both inherited from C11a.3 and both load-bearing.
 * See the header of 10-surface.css for what each one prevents — briefly:
 * lifting shell children to a positive z-index re-homes every fixed overlay in
 * the app, and mounting anywhere but last shifts the `nth-child` selectors that
 * style the sidebar and place the rail.
 *
 * IT MUST NEVER THROW. Every page in this app is keep-alive: one ReferenceError
 * in any render path takes the whole application down the moment Welcome
 * unmounts. So renderer construction is wrapped, a failed tier demotes rather
 * than propagating, and every exit is a quieter surface — never a broken one.
 */

import { useEffect, useRef, useState } from 'react';
import { createWebglRenderer } from './renderer.webgl';
import { createCanvasRenderer } from './renderer.canvas';
import { type FieldRenderer, effectiveDpr } from './renderer';
import { getTier, subscribeTier, feedFrameCost, setUserTier, type Tier } from './tier';
import { clearImpulses } from './impulses';
import { setVoidRenderMode, currentVoid, subscribeVoid, voidRenderMode } from './voidField';
import { cellRelativeVoid, voidHandoffMasks } from './voidLattice';

export function SurfaceField() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [tier, setTier] = useState<Tier>(getTier);

  // Re-run the whole effect when the tier changes: a tier IS a renderer, so
  // swapping one means tearing down the context and building the other. Doing
  // it inside the effect keeps every resource on one lifecycle and makes leaks
  // structurally hard rather than a thing to remember.
  useEffect(() => subscribeTier(() => setTier(getTier())), []);

  // The composer's own tiny strip must survive the Horizon's broad mask. Geometry/capability changes only;
  // never a per-frame or pointer-driven mask. Both existing renderers keep their lifecycle and authority.
  useEffect(() => {
    const sync = () => {
      const root=document.documentElement, claim=currentVoid();
      if (!claim || voidRenderMode()==='static') {
        root.style.removeProperty('--tai-composer-surface-mask'); root.style.removeProperty('--tai-composer-horizon-mask'); return;
      }
      const shell=canvasRef.current?.parentElement;
      const cell=shell ? parseFloat(getComputedStyle(shell).getPropertyValue('--sf-cell')) || 34 : 34;
      const masks=voidHandoffMasks(cellRelativeVoid(claim,cell),window.innerWidth,window.innerHeight);
      root.style.setProperty('--tai-composer-surface-mask',masks.surface);
      root.style.setProperty('--tai-composer-horizon-mask',masks.horizon);
    };
    const off=subscribeVoid(sync); sync(); window.addEventListener('resize',sync);
    return () => { off(); window.removeEventListener('resize',sync);
      document.documentElement.style.removeProperty('--tai-composer-surface-mask'); document.documentElement.style.removeProperty('--tai-composer-horizon-mask'); };
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const shell = canvas.parentElement;
    if (!shell) return;

    if (tier === 'calm' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) {
      // Nothing at all under reduced motion. Not a slower field — no field.
      canvas.removeAttribute('data-ready');
      setVoidRenderMode('static');
      return;
    }

    let renderer: FieldRenderer | null;
    let raf = 0;
    let stopped = false;

    /**
     * Demote on failure. Called when WebGL cannot be created, when the shader
     * will not compile, or when the context is lost mid-session — the last of
     * which is expected on Safari under GPU pressure from a local generation,
     * not exceptional.
     */
    const demote = () => {
      if (stopped) return;
      clearImpulses();
      setUserTier(tier === 'living' ? 'lit' : 'calm');
    };

    try {
      if (tier === 'living') {
        renderer = createWebglRenderer(canvas, shell, demote);
        if (!renderer) {
          // No context and no shader means this browser cannot do Tier A at
          // all. Fall through to Canvas2D immediately rather than leaving the
          // canvas blank for a frame and demoting on the next tick.
          renderer = createCanvasRenderer(canvas, shell, { animated: true });
        }
      } else {
        renderer = createCanvasRenderer(canvas, shell, { animated: tier === 'lit' });
      }
    } catch (err) {
      console.warn('[surface] renderer construction failed; the field stands down', err);
      renderer = null;
    }
    if (!renderer) {
      canvas.removeAttribute('data-ready');
      return;
    }

    const r = renderer;
    // Living warps samples in its existing shader; Lit caches local Canvas2D paths. Calm remains static.
    setVoidRenderMode(tier === 'living' && renderer.kind === 'webgl' ? 'live' : tier !== 'calm' ? 'geometry' : 'static');

    const sync = () => {
      const w = window.innerWidth;
      const h = window.innerHeight;
      r.resize(w, h, effectiveDpr());
    };
    sync();

    /* Space and theme changes repaint the palette, and neither is a per-frame
     * concern: `readPalette` calls `getComputedStyle`, which forces a style
     * flush — the one thing a render loop must never do sixty times a second.
     * So it happens on the events that can actually change a colour, and not
     * otherwise. */
    const spaceObserver = new MutationObserver(() => r.repalette());
    spaceObserver.observe(shell, { attributes: true, attributeFilter: ['data-space', 'data-welcome', 'data-wl-hover'] });

    let themeMq: MediaQueryList | null = null;
    const onTheme = () => r.repalette();
    try {
      themeMq = window.matchMedia('(prefers-color-scheme: dark)');
      themeMq.addEventListener('change', onTheme);
    } catch { /* older Safari; the palette simply stays until a resize */ }

    window.addEventListener('resize', sync);

    let ready = false;
    /* v6.0 — no frames while the tab is hidden or another window covers it.
       Chrome throttles rAF in background tabs but still schedules it; the
       cheapest frame is the one not requested. Resumes on visibilitychange. */
    let hidden = document.hidden;
    const onVis = () => {
      hidden = document.hidden;
      if (!hidden && !stopped) { cancelAnimationFrame(raf); raf = requestAnimationFrame(loop); }
    };
    document.addEventListener('visibilitychange', onVis);
    const loop = (now: number) => {
      if (stopped) return;
      if (hidden) return;   // onVis restarts the loop
      const cost = r.frame(now);
      // A frame we skipped is not a frame that was cheap. Feeding a zero would
      // drag the p95 down with samples that measured nothing, and an idle app
      // would slowly convince the watchdog that a struggling machine is fine.
      if (cost > 0) {
        feedFrameCost(cost);
        if (!ready) {
          ready = true;
          canvas.setAttribute('data-ready', '1');
        }
      }
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);

    return () => {
      stopped = true;
      cancelAnimationFrame(raf);
      document.removeEventListener('visibilitychange', onVis);
      window.removeEventListener('resize', sync);
      spaceObserver.disconnect();
      themeMq?.removeEventListener('change', onTheme);
      r.destroy();
      setVoidRenderMode('static');
      canvas.removeAttribute('data-ready');
    };
  }, [tier]);

  // A canvas holds one kind of context for life: once Canvas2D has drawn on it, getContext('webgl2') returns null. The tier
  // starts at 'calm' and App's initTier() runs after this child's first effect, so without a fresh element per renderer
  // kind the living tier silently fell back to Canvas2D (v6.8.5.2 Gate E: the void needs the real WebGL field).
  return <canvas key={tier === 'living' ? 'webgl' : 'canvas2d'} ref={canvasRef} className="surface-field" aria-hidden="true" />;
}
