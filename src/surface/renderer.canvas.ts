/* ── Canvas2D field renderer (v5.0) ───────────────────────────────────────────
 *
 * Tiers B (Lit) and C (Calm). The same visual language, coarser: a real hex
 * lattice and a cursor pool, without the Living tier's per-pixel animation.
 * Lit's composer void caches a bounded patch of displaced lattice paths on
 * layout changes; the rest stays an inexpensive tiled fill.
 *
 * WHAT MAKES THIS CHEAP. The lattice is stroked ONCE into an offscreen canvas
 * and reused as a `createPattern` fill. Per frame the work is a `fillRect` of
 * that pattern plus one radial gradient — two composited operations regardless
 * of how many hexagons are on screen. The naive version strokes ~1,100 paths
 * every frame, costs 3–6ms on an M-series Mac and considerably more on anything
 * older, which is precisely the machine this tier exists to serve.
 *
 * TIER C DRAWS ONCE AND STOPS. Under `prefers-reduced-motion` there is no
 * cursor pool and no redraw at all: the lattice is painted a single time and
 * left alone. Not a slower animation — no animation. A reduced-motion setting
 * is a request to stop moving, not to move gently.
 */

import { pointer } from './pointerBus';
import { createProbe, readPalette, mixPalette, type FieldPalette, type RGB } from './palette';
import { type FieldRenderer, normaliseSpeed } from './renderer';
import { currentOrbVoid, currentVoid, subscribeVoid, setVoidRenderMode } from './voidField';
import { buildVoidLattice, voidDistance, voidLineIntensity, cellRelativeVoid } from './voidLattice';

const SQRT3 = 1.7320508075688772;

const css = (c: RGB, a: number) =>
  `rgba(${Math.round(c[0] * 255)},${Math.round(c[1] * 255)},${Math.round(c[2] * 255)},${a})`;

/**
 * Stroke one tileable block of hexagons.
 *
 * A pointy-top hex lattice tiles on a rectangle of `w = √3·r` by `h = 3·r`,
 * holding two offset rows. Getting these two numbers even slightly wrong
 * produces a pattern with a visible seam every tile — the kind of artefact that
 * looks like a rendering bug rather than a design, so the arithmetic is spelled
 * out rather than tuned by eye.
 */
function buildTile(r: number, dpr: number, ink: RGB, alpha: number): HTMLCanvasElement {
  const w = SQRT3 * r;
  const h = 3 * r;
  const tile = document.createElement('canvas');
  tile.width = Math.max(1, Math.round(w * dpr));
  tile.height = Math.max(1, Math.round(h * dpr));
  const g = tile.getContext('2d');
  if (!g) return tile;

  // Exact CSS period despite rounded backing dimensions; local paths must meet this same lattice without a seam.
  g.scale(tile.width / w, tile.height / h);
  g.strokeStyle = css(ink, alpha);
  g.lineWidth = 1.1;
  g.lineJoin = 'round';

  const hex = (cx: number, cy: number) => {
    g.beginPath();
    for (let i = 0; i < 6; i++) {
      // Pointy-top: first vertex straight up, then every 60°.
      const a = (Math.PI / 180) * (60 * i - 90);
      const x = cx + r * Math.cos(a);
      const y = cy + r * Math.sin(a);
      if (i === 0) g.moveTo(x, y); else g.lineTo(x, y);
    }
    g.closePath();
    g.stroke();
  };

  // Nine centres: the two in-tile rows plus their wrap-around neighbours, so
  // strokes that cross the tile edge appear on both sides and the seam closes.
  for (const [cx, cy] of [
    [w / 2, r], [w / 2, r + h], [w / 2, r - h],
    [0, 2.5 * r], [w, 2.5 * r],
    [0, 2.5 * r - h], [w, 2.5 * r - h],
    [0, 2.5 * r + h], [w, 2.5 * r + h],
  ]) hex(cx, cy);

  return tile;
}

export function createCanvasRenderer(
  canvas: HTMLCanvasElement,
  shell: HTMLElement,
  opts: { animated: boolean },
): FieldRenderer | null {
  const ctx = canvas.getContext('2d', { alpha: true });
  if (!ctx) return null;

  const probe = createProbe(shell);
  let palette: FieldPalette = readPalette(shell, probe);

  let cssW = 0, cssH = 0, dpr = 1;
  let pattern: CanvasPattern | null = null;
  let destroyed = false;
  let paintedOnce = false;
  /** v5.2.7 — the stepped palette fade's timer. Cleared on destroy so a fade in
   *  flight cannot paint into a torn-down canvas. */
  let fadeTimer = 0;
  let lastX = -1, lastY = -1;
  let geometryDirty = true;
  // The composer's opening and (v6.8.5.3 D2) the Mini orb's: one bounded cached patch each.
  let patches: Array<{ canvas: HTMLCanvasElement; bounds: { x: number; y: number; w: number; h: number }; aperture: NonNullable<ReturnType<typeof currentVoid>> }> = [];
  const offVoid = subscribeVoid(() => { geometryDirty = true; paintedOnce = false; });

  function rebuildVoid() {
    geometryDirty = false; patches = [];
    if (!opts.animated) return; // Calm/GPU-busy retains a static carved opening.
    const claim = currentVoid();
    const v = claim ? cellRelativeVoid(claim, palette.cell) : null;
    const orbClaim = currentOrbVoid();
    for (const aperture of [v, orbClaim && cellRelativeVoid(orbClaim, palette.cell)]) if (aperture) buildPatch(aperture);
    setVoidRenderMode(!v || v.push === 0 || v.band === 0 || patches.length ? 'geometry' : 'static');
    // A capability notification is not a geometry change.
    geometryDirty = false;
  }
  function buildPatch(v: NonNullable<ReturnType<typeof currentVoid>>) {
    const lattice = buildVoidLattice(v, palette.cell, cssW, cssH);
    if (lattice && lattice.bounds.w * lattice.bounds.h * dpr * dpr <= 2_000_000) {
      // Bounded local bitmap, never another full-screen renderer. Stroke geometry only on a real layout/palette change.
      const local = document.createElement('canvas'), b = lattice.bounds;
      local.width = Math.ceil(b.w * dpr); local.height = Math.ceil(b.h * dpr);
      const g = local.getContext('2d');
      if (g) {
        g.scale(local.width / b.w, local.height / b.h); g.translate(-b.x, -b.y);
        g.lineWidth = 1.1; g.lineJoin = 'round';
        for (const points of lattice.hexagons) {
          // At most seventeen opacity groups per hex, only when the local cache changes. Keep shared edges in separate
          // hex strokes as in buildTile; ordinary opacity outside the shoulder meets the original tile unchanged.
          const groups = new Map<number, Array<readonly [typeof points[number], typeof points[number]]>>();
          for (let i = 0; i < points.length; i++) {
            const a = points[i], b = points[(i + 1) % points.length];
            const intensity = voidLineIntensity(voidDistance((a[0]+b[0])/2, (a[1]+b[1])/2, v.geom), v.band);
            const bucket = intensity === 0.34 ? -1 : Math.round(intensity * 16);
            if (!bucket) continue;
            const group = groups.get(bucket) ?? []; group.push([a,b]); groups.set(bucket,group);
          }
          for (const [bucket, segments] of groups) {
            const intensity = bucket===-1 ? 0.34 : bucket/16;
            // A neutral cool reflection catches the actual bent edges. It is not a second drawn lattice or provider tint.
            const light = Math.max(0, (intensity-0.34)/0.66) * 0.8;
            const ink = palette.ink.map((c,i) => c + ([0.78,0.85,0.96][i]-c)*light) as RGB;
            g.strokeStyle = css(ink, Math.min(1, 0.85 * palette.strength * palette.strength * intensity));
            g.lineWidth = 1.1 + light * 0.5;
            g.shadowColor = 'rgba(201,220,251,0.65)'; g.shadowBlur = light * 2 * dpr;
            g.beginPath(); for (const [a,b] of segments) { g.moveTo(a[0],a[1]); g.lineTo(b[0],b[1]); } g.stroke();
          }
        }
        patches.push({ canvas: local, bounds: b, aperture: v });
      }
    }
  }

  function rebuildPattern() {
    // The shader's `u_cell` is the lattice spacing; a hexagon's circumradius is
    // that over √3. Deriving it keeps the two renderers visually identical
    // rather than approximately similar.
    const r = palette.cell / SQRT3;
    const tile = buildTile(r, dpr, palette.ink, Math.min(1, palette.strength * 0.85));
    pattern = ctx!.createPattern(tile, 'repeat');
    // The tile is drawn at device resolution, so the pattern must be scaled
    // back down or the lattice renders at 1/dpr of its intended size.
    pattern?.setTransform?.(new DOMMatrix([palette.cell / tile.width, 0, 0, (3 * r) / tile.height, 0, 0]));
    geometryDirty = true;
  }

  return {
    kind: 'canvas' as const,
    resize(w, h, d) {
      cssW = w; cssH = h; dpr = d;
      const bw = Math.max(1, Math.round(w * d));
      const bh = Math.max(1, Math.round(h * d));
      if (canvas.width !== bw || canvas.height !== bh) {
        canvas.width = bw;
        canvas.height = bh;
      }
      ctx.setTransform(d, 0, 0, d, 0, 0);
      rebuildPattern();
      paintedOnce = false;
    },

    /* v5.2.7 — the 2D fallback fades in STEPS, not per frame.
       Its palette change rebuilds a canvas pattern, which is far too expensive
       to do sixty times a second — the reason this renderer exists at all is
       that the machine could not afford the WebGL one. Six steps over the same
       420ms reads as a fade rather than a blink while costing six pattern
       rebuilds instead of twenty-five. */
    repalette() {
      const from = palette;
      const to = readPalette(shell, probe);
      if (fadeTimer) { window.clearInterval(fadeTimer); fadeTimer = 0; }
      let step = 0;
      const STEPS = 6;
      fadeTimer = window.setInterval(() => {
        step += 1;
        const t = step / STEPS;
        palette = mixPalette(from, to, 0.5 - Math.cos(Math.PI * t) / 2);
        rebuildPattern();
        paintedOnce = false;
        if (step >= STEPS) {
          window.clearInterval(fadeTimer);
          fadeTimer = 0;
          palette = to;
          rebuildPattern();
          paintedOnce = false;
        }
      }, 420 / STEPS);
    },

    frame(_now) {
      if (destroyed || !pattern) return 0;

      const active = opts.animated && pointer.inside && !pointer.reduced;

      // Calm: one paint, ever. Lit: repaint only when the pointer has actually
      // moved a pixel, so a still cursor costs nothing here either.
      if (paintedOnce && !active) return 0;
      if (paintedOnce && active && pointer.x === lastX && pointer.y === lastY) return 0;

      const t0 = performance.now();
      if (geometryDirty) rebuildVoid();
      ctx.clearRect(0, 0, cssW, cssH);

      ctx.globalAlpha = 0.34 * palette.strength;
      ctx.fillStyle = pattern;
      if (patches.length) {
        // Replace only the rounded, cell-relative strips. Every pixel beyond them uses the unchanged original pattern,
        // including the corners of each cache rectangle; no rectangular patch of re-rasterized ordinary hexagons.
        const outline = (p: typeof patches[number]) => { const { geom: g, band } = p.aperture; ctx.roundRect(g.x-band, g.y-band, g.w+band*2, g.h+band*2, g.r+band); };
        ctx.save(); ctx.beginPath(); ctx.rect(0, 0, cssW, cssH); for (const p of patches) outline(p); ctx.clip('evenodd');
        ctx.fillRect(0, 0, cssW, cssH); ctx.restore();
        for (const p of patches) {
          const b = p.bounds;
          ctx.save(); ctx.beginPath(); outline(p); ctx.clip();
          ctx.globalAlpha = 1; // The cache includes ordinary opacity, the reflected shoulder and edge extinction.
          ctx.drawImage(p.canvas, 0, 0, p.canvas.width, p.canvas.height, b.x, b.y, b.w, b.h);
          ctx.restore();
        }
      } else ctx.fillRect(0, 0, cssW, cssH);
      ctx.globalAlpha = 1;

      if (active) {
        const radius = 240 + normaliseSpeed(pointer.speed) * 230;
        const grad = ctx.createRadialGradient(
          pointer.x, pointer.y, 0,
          pointer.x, pointer.y, radius,
        );
        grad.addColorStop(0, css(palette.t1, 0.30 * palette.strength));
        grad.addColorStop(0.55, css(palette.t2, 0.12 * palette.strength));
        grad.addColorStop(1, css(palette.t2, 0));

        // Clip the pool to the lattice so the light lands ON the hexagons
        // rather than as a soft blob over them — 'source-in' against the
        // pattern already drawn is what keeps the two tiers looking related.
        ctx.globalCompositeOperation = 'source-atop';
        ctx.fillStyle = grad;
        ctx.fillRect(0, 0, cssW, cssH);
        ctx.globalCompositeOperation = 'source-over';

        lastX = pointer.x; lastY = pointer.y;
      }

      paintedOnce = true;
      return performance.now() - t0;
    },

    destroy() {
      if (destroyed) return;
      destroyed = true;
      // A fade in flight would otherwise keep painting into a torn-down canvas.
      if (fadeTimer) { window.clearInterval(fadeTimer); fadeTimer = 0; }
      probe.remove();
      offVoid(); patches = [];
      pattern = null;
    },
  };
}
