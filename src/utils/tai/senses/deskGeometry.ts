// ── senses/deskGeometry.ts (v6.8.7.3 Desk Lab rework, D1) — the marked work area of the desk ──
//
// Ty clicks the four corners of his work area on the preview, in this order: nearest his left hand, nearest his right
// hand, far right, far left. From them: is a point of the picture on the work area, where is it in desk coordinates
// (u across from his left, v from the near edge to the far edge, both 0–1), and which way on the picture is "away from
// you" and sideways. Pictures are shown as the camera sees them; nothing is flattened.
// The corners are kept per camera with TAI's preferences on the Mac (prefsStore). The same arithmetic runs in LocAI
// Senses (Senses/DeskMemory.swift deskHomography) and its twin (scripts/tai-native/desk-memory.mjs).
import { taiPrefGet, taiPrefSet } from '../prefsStore';
import type { DeskCorners } from './deskProtocol';

export const CORNER_ASKS = ['the corner nearest your left hand', 'the corner nearest your right hand', 'the far right corner', 'the far left corner'] as const;
type M = number[];
/** Desk coordinates → picture points (3×3, row-major). Null when the four points are no proper quad. */
export function deskHomography(c: ReadonlyArray<readonly [number, number]>): M | null {
  if (c.length !== 4) return null;
  const [p0, p1, p2, p3] = c as [readonly [number, number], readonly [number, number], readonly [number, number], readonly [number, number]];
  const dx1 = p1[0] - p2[0], dx2 = p3[0] - p2[0], sx = p0[0] - p1[0] + p2[0] - p3[0];
  const dy1 = p1[1] - p2[1], dy2 = p3[1] - p2[1], sy = p0[1] - p1[1] + p2[1] - p3[1];
  const den = dx1 * dy2 - dx2 * dy1;
  if (!(Math.abs(den) > 1e-12)) return null;
  const g = (sx * dy2 - dx2 * sy) / den, h = (dx1 * sy - sx * dy1) / den;
  const m = [p1[0] - p0[0] + g * p1[0], p3[0] - p0[0] + h * p3[0], p0[0], p1[1] - p0[1] + g * p1[1], p3[1] - p0[1] + h * p3[1], p0[1], g, h, 1];
  return m.every(Number.isFinite) ? m : null;
}
export function invert3(m: M): M | null {
  const [a, b, c, d, e, f, g, h, i] = m as [number, number, number, number, number, number, number, number, number];
  const A = e * i - f * h, B = -(d * i - f * g), C = d * h - e * g, det = a * A + b * B + c * C;
  if (!(Math.abs(det) > 1e-12)) return null;
  return [A / det, -(b * i - c * h) / det, (b * f - c * e) / det, B / det, (a * i - c * g) / det, -(a * f - c * d) / det, C / det, -(a * h - b * g) / det, (a * e - b * d) / det];
}
const apply = (m: M, x: number, y: number): [number, number] => { const w = m[6]! * x + m[7]! * y + m[8]!; return [(m[0]! * x + m[1]! * y + m[2]!) / w, (m[3]! * x + m[4]! * y + m[5]!) / w]; };

/** Four clicked points make a usable work area: a proper, convex quad that covers at least 4% of the picture. */
export function validCorners(c: ReadonlyArray<readonly [number, number]>): c is DeskCorners {
  if (c.length !== 4 || !c.every(p => p.length === 2 && p.every(Number.isFinite))) return false;
  let sign = 0;
  for (let k = 0; k < 4; k++) {
    const a = c[k]!, b = c[(k + 1) % 4]!, d = c[(k + 2) % 4]!, cross = (b[0] - a[0]) * (d[1] - b[1]) - (b[1] - a[1]) * (d[0] - b[0]);
    if (Math.abs(cross) < 1e-6) return false;
    if (sign && Math.sign(cross) !== sign) return false;
    sign = Math.sign(cross);
  }
  return cornersArea(c) >= 0.04 && !!deskHomography(c);
}
export function cornersArea(c: ReadonlyArray<readonly [number, number]>): number { let s = 0; for (let k = 0; k < c.length; k++) { const a = c[k]!, b = c[(k + 1) % c.length]!; s += a[0] * b[1] - b[0] * a[1]; } return Math.abs(s) / 2; }

export class DeskArea {
  private m: M; private inv: M;
  constructor(readonly corners: DeskCorners) {
    const m = deskHomography(corners), inv = m && invert3(m);
    if (!m || !inv) throw new Error('The work area needs four corners that make a shape.');
    this.m = m; this.inv = inv;
  }
  /** A point of the picture (0–1) in desk coordinates. */
  toDesk(x: number, y: number): [number, number] { return apply(this.inv, x, y); }
  toPicture(u: number, v: number): [number, number] { return apply(this.m, u, v); }
  contains(x: number, y: number, slack = 0): boolean { const [u, v] = this.toDesk(x, y); return u >= -slack && u <= 1 + slack && v >= -slack && v <= 1 + slack; }
  /** The share of the picture the work area covers. */
  get share(): number { return cornersArea(this.corners); }
  /** Which way on the picture is "away from you" (near edge → far edge), as a unit vector in units of the picture's
   *  width and height; `mirror` flips it sideways, as the preview does. */
  away(mirror = false): { x: number; y: number } {
    const a = this.toPicture(0.5, 0.35), b = this.toPicture(0.5, 0.65), dx = (b[0] - a[0]) * (mirror ? -1 : 1), dy = b[1] - a[1], n = Math.hypot(dx, dy) || 1;
    return { x: dx / n, y: dy / n };
  }
}

/* ── kept per camera, with TAI's preferences on the Mac ── */
const KEY = 'locai.tai.deskLab.workArea.v1';
type Saved = Record<string, DeskCorners>;
function all(): Saved { try { const v = JSON.parse(taiPrefGet(KEY) ?? '{}'); return v && typeof v === 'object' ? v as Saved : {}; } catch { return {}; } }
export function savedCorners(cameraId: string): DeskCorners | null { const c = all()[cameraId]; return c && validCorners(c) ? c : null; }
/** Save (or, with null, forget) the work area for one camera. True when it was stored. */
export function saveCorners(cameraId: string, corners: DeskCorners | null): boolean {
  if (!cameraId || (corners && !validCorners(corners))) return false;
  const next = all();
  if (corners) next[cameraId] = corners.map(p => [Math.round(p[0] * 10000) / 10000, Math.round(p[1] * 10000) / 10000]) as DeskCorners; else delete next[cameraId];
  try { taiPrefSet(KEY, Object.keys(next).length ? JSON.stringify(next) : null); } catch { return false; }
  return corners ? savedCorners(cameraId) !== null : true;
}
