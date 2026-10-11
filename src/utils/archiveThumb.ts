// ── Archive thumbnail hydration (v4.3) ───────────────────────────────────────
// Media is NOT stored on a history entry. The entry carries an id; the pixels
// live in IndexedDB under prev:/thumb:/out: keys. Anything that renders an
// archive image has to walk that tier chain.
//
// The Welcome strip shipped in v4.2.1 doing `<img src={entry.thumbnailUrl}>`,
// which is empty for anything loaded from the archive rather than generated in
// this session — hence a grid of blank cards. The Gallery had done this
// correctly for six versions, fifty lines away.
//
// So this is that logic, extracted once and shared, rather than a third variant
// of it. The standing lesson applies: when something does not render, go read
// the code that already renders it.

import { useEffect, useRef, useState } from 'react';
import { idbGet, idbPut } from './idb';

const VIDEO_MODES = [
  'image-to-video', 'text-to-video', 'video-edit', 'video-extend', 'reference-to-video',
];

/** A data URI or object URL is usable; anything else (empty, a bare key) is not. */
function usable(v?: string): string {
  return v && (v.startsWith('data:') || v.startsWith('blob:') || v.startsWith('http')) ? v : '';
}

/** Grab a still from a video blob so clips get a poster instead of a blank card. */
function captureFrame(url: string): Promise<string> {
  return new Promise(resolve => {
    const v = document.createElement('video');
    let settled = false;
    const done = (out: string) => { if (!settled) { settled = true; resolve(out); } };
    v.muted = true; v.playsInline = true; v.preload = 'metadata'; v.src = url;
    v.onloadeddata = () => {
      try {
        const c = document.createElement('canvas');
        c.width = v.videoWidth || 320; c.height = v.videoHeight || 180;
        c.getContext('2d')?.drawImage(v, 0, 0, c.width, c.height);
        done(c.toDataURL('image/jpeg', 0.7));
      } catch { done(''); }
    };
    v.onerror = () => done('');
    window.setTimeout(() => done(''), 4000);   // never hang a card on a bad file
  });
}

/**
 * Resolves the best available still for an archive entry.
 *
 * Tier order: whatever the entry already carries → 640px preview → thumbnail →
 * heal from the full output (video frame capture for clips, the image itself
 * otherwise, writing the healed thumbnail back so it is paid for once).
 */
export function useArchiveThumb(
  id: string,
  mode: string | undefined,
  seed?: string,
): string {
  const [src, setSrc] = useState(() => usable(seed));
  const alive = useRef(true);

  useEffect(() => { setSrc(usable(seed)); }, [seed]);

  useEffect(() => {
    alive.current = true;
    if (usable(seed)) return () => { alive.current = false; };
    void (async () => {
      const set = (v: string) => { if (alive.current && v) setSrc(v); };
      const prev = await idbGet(`prev:${id}`);
      if (typeof prev === 'string' && prev) return set(prev);
      const thumb = await idbGet(`thumb:${id}`);
      if (typeof thumb === 'string' && thumb) return set(thumb);

      const out = await idbGet(`out:${id}`);
      if (!out) return;
      if (VIDEO_MODES.includes(String(mode))) {
        const url = typeof out === 'string' ? out : URL.createObjectURL(out as Blob);
        try {
          const frame = await captureFrame(url);
          if (frame) { set(frame); void idbPut(`thumb:${id}`, frame); }
        } finally {
          if (typeof out !== 'string') URL.revokeObjectURL(url);
        }
      } else if (typeof out === 'string') {
        set(out);
      }
    })();
    return () => { alive.current = false; };
  }, [id, mode, seed]);

  return src;
}
