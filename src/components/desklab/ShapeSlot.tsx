// ── desklab/ShapeSlot.tsx (v6.8.8.1 re-check, Ty item 6) — the 3D copy, loaded on demand behind its own boundary ──
// Ty (11-24): pulled without `npm install`, LocAI failed at load ("Failed to resolve import @sparkjsdev/spark"): Vite
// resolves even a dynamic import() when it transforms the importing file, and ShapeLayer → shapeView sat in the Desk
// Lab's static imports, so one missing package took down the app's root. Now:
//   - ShapeLayer (with THREE and Spark behind it) is loaded only when a 3D copy is drawn (React.lazy), so the Desk Lab
//     and TIA's page never import it at start-up;
//   - the dev server resolves a missing optional package to a module that throws when loaded
//     (scripts/optional-packages-plugin.mjs), so the failure happens where the copy is drawn, not when a file is served;
//   - this boundary catches anything the 3D layer throws while rendering or loading, renders nothing, and reports it:
//     the photo copy stays and its line says why. Nothing outside the 3D copy is touched.
import { Component, lazy, Suspense, type ReactNode } from 'react';
import type { ShapeCanvasProps } from './ShapeLayer';
import { shapeFailedLine } from './shapeReadout';

const ShapeCanvas = lazy(() => import('./ShapeLayer').then(m => ({ default: m.ShapeCanvas })));

export class ShapeBoundary extends Component<{ onFailed: (why: string) => void; children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  componentDidCatch(e: unknown) {
    console.warn('[Desk Lab] the 3D copy could not be drawn:', String((e as Error)?.message ?? e));
    try { this.props.onFailed(shapeFailedLine(e)); } catch { /* reporting never throws again */ }
  }
  render() { return this.state.failed ? null : this.props.children; }
}

/** The 3D copy in its copy's box, or nothing (the photo stays) if it can't be loaded or drawn. Keyed by file upstream. */
export function ShapeSlot(props: ShapeCanvasProps) {
  return <ShapeBoundary onFailed={why => props.onShown(false, why)}><Suspense fallback={null}><ShapeCanvas {...props} /></Suspense></ShapeBoundary>;
}
