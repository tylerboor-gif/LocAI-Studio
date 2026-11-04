// ── TaiRemoteGlyph.tsx (v6.8.6.3 Stage 3 U.4) — "your phone is talking to TAI", ON the photon ring at 12 o'clock ─────────
// A small signal-bar glyph integrated with the ring, just clockwise of the 12 o'clock microphone dot (never over it, so
// the microphone's privacy indication stays clear). Driven only by real remote events (remotePresence.ts):
//   waiting → steady; responding → a restrained pulse (none under Reduce Motion); idle → not rendered.
// The bars are a shape, not a measurement: no network strength or quality is claimed. When the horizon is not drawn in
// full (Mini, no WebGL), the glyph sits at the top centre of TAI's stage instead.
import { useEffect, useRef, useSyncExternalStore } from 'react';
import { createPortal } from 'react-dom';
import { remotePresence, subscribeRemotePresence } from '../../utils/tai/remote/remotePresence';
import { horizonRingGeometry } from './horizon/horizonBus';

const ANGLE = (14 * Math.PI) / 180;   // clockwise of 12 o'clock, clear of the microphone dot
export function TaiRemoteGlyph() {
  const p = useSyncExternalStore(subscribeRemotePresence, remotePresence, remotePresence);
  const el = useRef<HTMLDivElement | null>(null);
  useEffect(() => {
    if (p.phase === 'idle') return;
    let raf = 0;
    const place = () => {
      const g = horizonRingGeometry(), n = el.current;
      if (n) {
        if (g) { n.style.left = `${g.cx + g.rh * Math.sin(ANGLE)}px`; n.style.top = `${g.cy - g.rh * Math.cos(ANGLE)}px`; n.dataset.anchor = 'ring'; }
        else { n.style.left = ''; n.style.top = ''; n.dataset.anchor = 'stage'; }
      }
      raf = requestAnimationFrame(place);
    };
    place();
    return () => cancelAnimationFrame(raf);
  }, [p.phase]);
  if (p.phase === 'idle' || typeof document === 'undefined') return null;
  const label = p.phase === 'waiting' ? `${p.device ?? 'Your phone'} is talking to TAI · waiting` : `${p.device ?? 'Your phone'} is talking to TAI · TAI is answering`;
  return createPortal(<div ref={el} className="tai-remote-glyph" data-tai-remote-glyph={p.phase} role="status" aria-label={label} title={label}>
    <svg viewBox="0 0 14 12" width="14" height="12" aria-hidden="true"><rect x="0.5" y="7.5" width="3" height="4" rx="0.8" /><rect x="5.5" y="4.5" width="3" height="7" rx="0.8" /><rect x="10.5" y="1" width="3" height="10.5" rx="0.8" /></svg>
  </div>, document.body);
}
