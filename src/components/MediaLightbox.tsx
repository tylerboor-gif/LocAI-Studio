import React from 'react';
import { createPortal } from 'react-dom';

// Shared fullscreen lightbox for result panes. Click anywhere closes it
// (video controls are exempt so play/pause/scrub still work).
interface Props {
  src: string;
  isVideo?: boolean;
  caption?: string;
  onClose: () => void;
}

export function MediaLightbox({ src, isVideo, caption, onClose }: Props) {
  React.useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  /* ⚠️ v5.1.4 — PORTALED, and the reason is the truth zone.
   *
   * `position: fixed` escapes scrolling but NOT a stacking context, and
   * `ResultPanel` wraps its body in `.truth-zone`, which carries
   * `isolation: isolate` — a stacking context by definition. Rendered inside
   * it, this overlay could not rise above `.app-shell`'s children, so the
   * sidebar (z-index 1) painted straight through a z-index of 300.
   *
   * That is exactly why it only misbehaved from the RESULT pane: the Gallery's
   * lightbox opens outside any truth zone, so the same component looked fine
   * there and broken here.
   *
   * `document.body` is the house pattern for anything that must escape its
   * parent's box — the same fix the filter menus took in v4.9.2. The isolation
   * on the truth zone is correct and stays; overlays simply must not be born
   * inside one. */
  return createPortal((
    <div
      onClick={onClose}
      style={{
        position: 'fixed', inset: 0, zIndex: 300,
        background: 'rgba(0,0,0,0.88)',
        display: 'flex', alignItems: 'center', justifyContent: 'center',
        backdropFilter: 'blur(4px)', padding: 24, cursor: 'zoom-out',
      }}
    >
      {/* TRUTH ZONE (C13) — the biggest, most scrutinised view of a result
          anywhere in the app. Nothing decorative may reach these pixels. */}
      <div className="truth-zone" style={{ position: 'relative', maxWidth: '92vw', maxHeight: '92vh', background: 'transparent' }}>
        {isVideo ? (
          <video
            src={src} controls autoPlay
            onClick={e => e.stopPropagation()}
            style={{ maxWidth: '88vw', maxHeight: '85vh', borderRadius: 10, display: 'block', background: '#000' }}
          />
        ) : (
          <img
            src={src} alt={caption || 'result'}
            style={{ maxWidth: '88vw', maxHeight: '85vh', borderRadius: 10, display: 'block', objectFit: 'contain' }}
          />
        )}
        {caption && (
          <div style={{ marginTop: 10, color: 'rgba(255,255,255,0.7)', fontSize: 12, textAlign: 'center' }}>
            {caption} · Click anywhere to close
          </div>
        )}
        <button
          onClick={onClose}
          style={{
            position: 'absolute', top: -12, right: -12,
            background: 'rgba(255,255,255,0.15)', border: 'none', borderRadius: '50%',
            width: 28, height: 28, cursor: 'pointer', color: '#fff', fontSize: 14,
            display: 'flex', alignItems: 'center', justifyContent: 'center',
          }}
        >✕</button>
      </div>
    </div>
  ), document.body);
}

