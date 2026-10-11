// ── Overlay.tsx (v6.6.3.1) — portal into the global overlay root ────────────
import { createPortal } from 'react-dom';
import type { ReactNode } from 'react';
import { overlayRoot } from '../utils/overlayRoot';

/** Render children as a viewport overlay (never inside a transformed ancestor). */
export function Overlay({ children }: { children: ReactNode }) {
  const root = overlayRoot();
  // Server/static rendering (tests) has no document: render in place.
  return root ? createPortal(children, root) : <>{children}</>;
}
