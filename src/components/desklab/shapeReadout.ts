// ── desklab/shapeReadout.ts (v6.8.8.1 Gate D; split out at the re-check) — the 3D copy's line, with no 3D code in it ──
// The readout under a 3D copy (numbers only) and the words when it can't be drawn. Kept apart from ShapeLayer so the
// Desk Lab can show them without loading the 3D renderer: ShapeLayer (THREE and Spark) is loaded only when a 3D copy
// is drawn (ShapeSlot), so a missing or broken package can only ever blank the 3D copy.

/** Gaussians drawn, frames a second, the hand tracker's rate. */
export interface ShapeReadout { gaussians: number; fps: number; trackerFps: number; measure: boolean }
let readout: ShapeReadout | null = null;
const readers = new Set<() => void>();
export const shapeReadout = () => readout;
export function subscribeShapeReadout(fn: () => void) { readers.add(fn); return () => { readers.delete(fn); }; }
export function setShapeReadout(r: ShapeReadout | null) { readout = r; for (const f of [...readers]) f(); }

export const SHAPE_DRAW_FAILED = 'The 3D copy couldn’t be drawn here, so the photo copy stays.';
export const SHAPE_PACKAGE_MISSING = 'The 3D copy can’t be drawn: a package it needs isn’t installed. Quit LocAI, run npm install in the LocAI folder, and start it again. The photo copy stays.';
/** The line for why a 3D copy wasn't drawn. A package that isn't installed says what to do (scripts/optional-packages-plugin.mjs). */
export function shapeFailedLine(e: unknown): string {
  const m = String((e as Error)?.message ?? e ?? '');
  return /is not installed|Failed to fetch dynamically imported module|Failed to resolve import/i.test(m) ? SHAPE_PACKAGE_MISSING : SHAPE_DRAW_FAILED;
}
