/** Lit's bounded positional counterpart to field.glsl.ts's void sample warp. Pure geometry; no renderer or timer. */
import type { VoidGeometry } from './voidField';

export interface LatticeVoid { geom: VoidGeometry; band: number; push: number }
export type LatticePoint = readonly [number, number];
const SQRT3 = Math.sqrt(3);

export function voidDistance(x: number, y: number, g: VoidGeometry): number {
  const qx = Math.abs(x - g.x - g.w / 2) - (g.w / 2 - g.r);
  const qy = Math.abs(y - g.y - g.h / 2) - (g.h / 2 - g.r);
  return Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) + Math.min(Math.max(qx, qy), 0) - g.r;
}

/** Cached edge lighting: neutral lattice catches light just outside the lip, then disappears into the aperture.
 * Outside the local band it is exactly the ordinary Lit opacity. No extra lattice, animation or pixel readback. */
export function voidLineIntensity(distance: number, band: number): number {
  if (band <= 0 || distance >= band) return 0.34;
  if (distance <= 0) return 0;
  const enter = Math.min(1, distance / Math.min(3, band)), fade = enter * enter * (3 - 2 * enter);
  const t = distance / band, shoulder = 1 - t * t * (3 - 2 * t);
  return (0.34 + 0.62 * shoulder * shoulder) * fade;
}

/** Keep the pinch within the first row even if the owner's surface-cell setting changes. */
export function cellRelativeVoid(v: LatticeVoid, cell: number): LatticeVoid {
  const band = Math.min(v.band, Math.max(1, cell * 0.65));
  return { geom: v.geom, band, push: Math.min(v.push, band * 0.73) };
}

/** Composer-only handoff between the two EXISTING fields. SVGs are alpha masks, never a drawn lattice/canvas.
 * The horizon stays unchanged outside the cell-relative band; the Surface Field owns the nearest bent row. */
export function voidHandoffMasks(v: LatticeVoid, width: number, height: number): { surface: string; horizon: string } {
  const {geom:g,band} = v, x=g.x-band, y=g.y-band, w=g.w+2*band, h=g.h+2*band, r=g.r+band;
  const rect=`<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}"`;
  const svg=(body:string)=>`url("data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">${body}</svg>`)}")`;
  const hole=`M${x+r} ${y}H${x+w-r}A${r} ${r} 0 0 1 ${x+w} ${y+r}V${y+h-r}A${r} ${r} 0 0 1 ${x+w-r} ${y+h}H${x+r}A${r} ${r} 0 0 1 ${x} ${y+h-r}V${y+r}A${r} ${r} 0 0 1 ${x+r} ${y}Z`;
  return {surface:svg(`${rect} fill="white"/>`),horizon:svg(`<path fill="white" fill-rule="evenodd" d="M0 0H${width}V${height}H0Z${hole}"/>`)};
}

export function displaceLatticePoint(x: number, y: number, v: LatticeVoid): LatticePoint {
  if (v.band <= 0 || v.push <= 0) return [x, y];
  const d = voidDistance(x, y, v.geom);
  if (d >= v.band) return [x, y];
  const t = Math.max(0, d / v.band), smooth = 1 - t * t * (3 - 2 * t);
  const amount = v.push * smooth * smooth;
  const dx = x - v.geom.x - v.geom.w / 2, dy = y - v.geom.y - v.geom.h / 2;
  const radius = Math.max(v.geom.r, v.band / 2);
  const qx = Math.abs(dx) - Math.max(v.geom.w / 2 - radius, 0);
  const qy = Math.abs(dy) - Math.max(v.geom.h / 2 - radius, 0);
  const len = Math.hypot(qx, qy);
  const nx = qx > 0 && qy > 0 ? qx / len : qx > qy ? 1 : 0;
  const ny = qx > 0 && qy > 0 ? qy / len : qx > qy ? 0 : 1;
  // A shader samples OUTWARD; drawing lattice positions moves them INWARD, towards the opening.
  return [x - (dx < 0 ? -nx : nx) * amount, y - (dy < 0 ? -ny : ny) * amount];
}

/** Only the local band is rebuilt. The ordinary tiled lattice is still used everywhere outside these bounds. */
export function buildVoidLattice(v: LatticeVoid, cell: number, width: number, height: number) {
  if (![cell, width, height].every(Number.isFinite) || cell < 12 || width <= 0 || height <= 0 || v.band <= 0 || v.push <= 0) return null;
  const r = cell / SQRT3, row = r * 1.5;
  const left = Math.max(0, Math.floor(v.geom.x - v.band)), top = Math.max(0, Math.floor(v.geom.y - v.band));
  const right = Math.min(width, Math.ceil(v.geom.x + v.geom.w + v.band)), bottom = Math.min(height, Math.ceil(v.geom.y + v.geom.h + v.band));
  if (right <= left || bottom <= top) return null;
  const j0 = Math.floor((top - 2 * r) / row), j1 = Math.ceil((bottom + r) / row);
  const i0 = Math.floor(left / cell) - 2, i1 = Math.ceil(right / cell) + 2;
  // Fail quiet on pathological sizes instead of allocating an unbounded path cache.
  if ((j1 - j0 + 1) * (i1 - i0 + 1) > 4096) return null;
  const hexagons: LatticePoint[][] = [], steps = Math.ceil(r / 4);
  for (let j = j0; j <= j1; j++) {
    const cy = r + j * row, offset = j % 2 === 0 ? cell / 2 : 0;
    for (let i = i0; i <= i1; i++) {
      const cx = i * cell + offset;
      if (voidDistance(cx, cy, v.geom) < -2 * r) continue; // hidden under the opaque opening
      const points: LatticePoint[] = [];
      for (let edge = 0; edge < 6; edge++) {
        const a = (edge * 60 - 90) * Math.PI / 180, b = a + Math.PI / 3;
        const ax = cx + r * Math.cos(a), ay = cy + r * Math.sin(a), bx = cx + r * Math.cos(b), by = cy + r * Math.sin(b);
        for (let s = 0; s < steps; s++) points.push(displaceLatticePoint(ax + (bx - ax) * s / steps, ay + (by - ay) * s / steps, v));
      }
      hexagons.push(points);
    }
  }
  return { bounds: { x: left, y: top, w: right - left, h: bottom - top }, hexagons };
}
