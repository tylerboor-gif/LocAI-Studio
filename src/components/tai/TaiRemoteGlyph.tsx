// ── TaiRemoteGlyph.tsx — TAI's mobile indicator (v6.8.6.4 Gate 5; replaces the v6.8.6.3 U.4 phone glyph, #96) ─────────
// A signal-bars mark, four ascending bars like a phone's reception indicator, made of the photon ring's own light and
// palette so it reads as part of TAI. Centred at 12 o'clock on the photon ring, sitting just outside the ring line so the
// microphone's privacy dot at 12 o'clock stays visible. Sized to be seen at a glance on the full orb; smaller but legible
// on the Mini orb.
//   · a phone's request arriving, or TIA thinking about it → the bars light up in sequence;
//   · TIA answering (her reply has started) → the bars hold steady;
//   · the reply is done → the mark fades out.
// Honest: driven only by real remote events (remotePresence.ts, set by the remote relay for a paired device), never
// guessed from the UI. The bars are a shape, not a measurement: no network strength is claimed. Reduced motion: a static
// lit mark. Accessible name: "Answering your phone". Both themes: the bars are light on a soft halo of the ring colour.
import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { createPortal } from 'react-dom';
import { remotePresence, subscribeRemotePresence } from '../../utils/tai/remote/remotePresence';
import { horizonRingGeometry } from './horizon/horizonBus';
import { TAI_BASE_COLOR } from './taiModel';

/** How far outside the ring line the mark's centre sits, as a share of the ring radius (clear of the 12 o'clock mic dot). */
export const SIGNAL_BARS_OUTSET = 0.11;
const FADE_MS = 700;
const ring = `rgb(${TAI_BASE_COLOR.map(c => Math.round(c * 255)).join(' ')})`;

/** What the mark shows: `arriving` (sequence), `answering` (steady), `fading` (the reply is done), or nothing. */
export type SignalBarsPhase = 'arriving' | 'answering' | 'fading' | null;
export function signalBarsPhase(presence: 'idle' | 'waiting' | 'responding', answering: boolean, wasShown: boolean): SignalBarsPhase {
  if (presence === 'idle') return wasShown ? 'fading' : null;
  return presence === 'responding' && answering ? 'answering' : 'arriving';
}

export function TaiRemoteGlyph({ answering = false }: { /** TIA's reply to the phone has started (text or speech). */ answering?: boolean }) {
  const p = useSyncExternalStore(subscribeRemotePresence, remotePresence, remotePresence);
  const el = useRef<HTMLDivElement | null>(null);
  const [fading, setFading] = useState(false);
  const phase = fading && p.phase === 'idle' ? 'fading' : signalBarsPhase(p.phase, answering, false);
  // The fade starts when a shown mark's request ends: decided in the presence callback, not in render or an effect body.
  useEffect(() => {
    let was = remotePresence().phase, t: ReturnType<typeof setTimeout> | undefined;
    const off = subscribeRemotePresence(() => {
      const now = remotePresence().phase;
      if (was !== 'idle' && now === 'idle') { setFading(true); clearTimeout(t); t = setTimeout(() => setFading(false), FADE_MS); }
      else if (now !== 'idle') { clearTimeout(t); setFading(false); }
      was = now;
    });
    return () => { off(); clearTimeout(t); };
  }, []);
  useEffect(() => {
    if (!phase) return;
    let raf = 0;
    const place = () => {
      const g = horizonRingGeometry(), n = el.current;
      if (n) {
        if (g) { n.style.left = `${g.cx}px`; n.style.top = `${g.cy - g.rh * (1 + SIGNAL_BARS_OUTSET)}px`; n.dataset.anchor = 'ring'; }
        else {
          const orb = document.querySelector<HTMLElement>('[data-tai-dock] .tai-dock-orb, [data-tai-dock] .tai-summon, .tai-stage');
          const r = orb?.getBoundingClientRect();
          if (r && r.width > 0) { const radius = Math.min(r.width, r.height) * 0.5; n.style.left = `${r.left + r.width / 2}px`; n.style.top = `${r.top + r.height / 2 - radius * (1 + SIGNAL_BARS_OUTSET)}px`; n.dataset.anchor = 'orb'; }
          else { n.style.left = ''; n.style.top = ''; n.dataset.anchor = 'stage'; }
        }
      }
      raf = requestAnimationFrame(place);
    };
    place();
    return () => cancelAnimationFrame(raf);
  }, [phase]);
  if (!phase || typeof document === 'undefined') return null;
  const label = 'Answering your phone';
  return createPortal(
    <div ref={el} className="tai-signal-bars" data-tai-remote-glyph={p.phase === 'idle' ? 'idle' : p.phase} data-signal-phase={phase} role="status" aria-label={label} title={p.device ? `${label} (${p.device})` : label} style={{ ['--tai-ring' as string]: ring }}>
      <svg viewBox="0 0 28 22" aria-hidden="true">
        {[0, 1, 2, 3].map(i => <rect key={i} className="tai-signal-bar" style={{ ['--i' as string]: i }} x={2 + i * 6.6} y={16 - i * 4.4} width="4.4" height={4 + i * 4.4} rx="2.2" />)}
      </svg>
    </div>, document.body);
}
