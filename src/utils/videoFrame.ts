// ── Reliable video frame capture (v3.0) ──────────────────────────────────────
// Modeled on the sidebar's VideoThumb, which has always worked, because it
// captures from a video element that is MOUNTED IN THE DOM and has actually
// decoded frames. The previous page-side implementation used a DETACHED element
// with preload='metadata' and waited for 'loadeddata' — an event Safari never
// fires for detached elements, so every capture silently timed out and Gallery
// cards fell back to the source image.
//
// Three defenses, in order: buffer the bytes locally (a blob: URL is same-origin
// and cannot taint the canvas), attach the element to the document, and try BOTH
// the seek path and a brief play() — playing forces a decode when seeking is
// ignored. A last-ditch draw runs on timeout rather than returning nothing.

export async function captureVideoFrame(
  url: string,
  maxWidth = 480,
  quality = 0.8,
): Promise<string> {
  // Route the expiring CDN host through our same-origin proxy — a raw
  // cross-origin fetch/playback is what tainted the canvas before.
  const proxied = url.startsWith('https://vidgen.x.ai')
    ? url.replace('https://vidgen.x.ai', '/xai-cdn')
    : url;

  let objectUrl = '';
  try {
    const res = await fetch(proxied);
    if (res.ok) objectUrl = URL.createObjectURL(await res.blob());
  } catch { /* fall back to streaming the URL directly */ }
  const src = objectUrl || proxied;

  const v = document.createElement('video');
  v.muted = true;
  v.defaultMuted = true;
  v.playsInline = true;
  v.preload = 'auto';
  v.crossOrigin = 'anonymous';
  Object.assign(v.style, {
    position: 'fixed', left: '-10000px', top: '0',
    width: '2px', height: '2px', opacity: '0', pointerEvents: 'none',
  });
  document.body.appendChild(v);

  const cleanup = () => {
    try { v.pause(); } catch { /* already paused */ }
    v.removeAttribute('src');
    try { v.load(); } catch { /* detaching */ }
    v.remove();
    if (objectUrl) URL.revokeObjectURL(objectUrl);
  };

  const draw = (): string => {
    if (!v.videoWidth || !v.videoHeight) return '';
    try {
      const canvas = document.createElement('canvas');
      const scale = Math.min(1, maxWidth / v.videoWidth);
      canvas.width = Math.round(v.videoWidth * scale);
      canvas.height = Math.round(v.videoHeight * scale);
      const ctx = canvas.getContext('2d');
      if (!ctx) return '';
      ctx.drawImage(v, 0, 0, canvas.width, canvas.height);
      const out = canvas.toDataURL('image/jpeg', quality);
      return out.length > 500 ? out : ''; // guard against an all-black 1st frame
    } catch { return ''; } // tainted canvas
  };

  return new Promise<string>(resolve => {
    let settled = false;
    const finish = (val: string) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      cleanup();
      resolve(val);
    };
    const timer = setTimeout(() => finish(draw()), 12000);
    const tryCapture = () => { const out = draw(); if (out) finish(out); };

    v.addEventListener('seeked', tryCapture);
    v.addEventListener('loadeddata', () => {
      // Nudge off frame zero — many encoders open on a black frame.
      try { v.currentTime = Math.min(0.1, (v.duration || 1) / 20); }
      catch { tryCapture(); }
    });
    v.addEventListener('canplay', () => {
      void v.play()
        .then(() => setTimeout(() => { try { v.pause(); } catch { /* fine */ } tryCapture(); }, 220))
        .catch(() => tryCapture());
    });
    v.addEventListener('error', () => finish(''));

    v.src = src;
    try { v.load(); } catch { /* some browsers autoload */ }
  });
}

