// ── desklab/DeskStage.tsx (v6.8.7.3 D6) — the Desk Lab's picture: live video with the hand skeleton drawn over it ──
// Renders once per mount. The session (senses/deskSession.ts) attaches the <video> to the browser's camera stream (or
// hides it and paints Senses' preview on the canvas in the fallback) and draws the skeleton with requestAnimationFrame;
// nothing here re-renders per frame. Mirroring flips only the picture layer.
// Seam (D7): `children` mount in an unflipped layer over the picture (`data-desk-overlay`), the same size as the stage, so
// a later overlay (a replica, a scan line) sits on the stage without touching the video or the skeleton.
import { useLayoutEffect, useRef, type ReactNode } from 'react';
import type { DeskSession } from '../../utils/tai/senses/deskSession';

export function DeskStage({ session, mirror, label, children }: { session: DeskSession; mirror: boolean; label: string; children?: ReactNode }) {
  const stage = useRef<HTMLDivElement | null>(null), video = useRef<HTMLVideoElement | null>(null), canvas = useRef<HTMLCanvasElement | null>(null);
  useLayoutEffect(() => {
    const el = stage.current;
    session.attachStage({ stage: el, video: video.current, canvas: canvas.current });
    return () => session.detachStage(el);
  }, [session]);
  return <div ref={stage} className="desk-lab-stage" data-desk-stage>
    <div className="desk-lab-picture" data-desk-mirror={mirror ? 'on' : 'off'} style={mirror ? { transform: 'scaleX(-1)' } : undefined}>
      <video ref={video} className="desk-lab-video" muted playsInline autoPlay aria-hidden="true" data-desk-video />
      <canvas ref={canvas} className="desk-lab-canvas" data-desk-canvas aria-label={label} />
    </div>
    <div className="desk-lab-overlay" data-desk-overlay>{children}</div>
  </div>;
}
