import React, { useRef, useEffect, useState, useCallback } from 'react';

// ── Mask canvas (v4.3.8) ─────────────────────────────────────────────────────
// White = change, black = leave. Preview is accent-tinted.
//
// v4.7 — THE EXPORT IS NOT PURE BLACK AND WHITE, and this header used to claim
// it was. Strokes are antialiased, so `exportMask` produces grey pixels along
// every boundary. That is deliberate — a feathered edge is what an inpaint
// boundary wants — but the comment asserted an invariant the code breaks, and
// the difference is not cosmetic: a backend thresholding at `> 0` treats those
// grey pixels as CHANGE, one thresholding at `> 127` treats them as LEAVE. Two
// different masks from one export.
//
// The contract, stated once so both stories agree: BLACK is leave, WHITE is
// change, and the GREY BAND between them is an intentional feather roughly one
// brush-edge wide. Backends that want a hard mask should threshold at 127.
// v4.3.7: paint layer is the ONLY hit target; brush ring measures the visible
// surface (never a display:none canvas); size-preview overlay listens here too.
//
// v4.3.8 — WHY THE PAINT WAS INVISIBLE. The strokes canvas used to be filled
// with OPAQUE black as its background, and the preview was built with
// `source-in`. `source-in` keys off ALPHA, not luminance — so with an opaque
// destination the accent fill was kept across the ENTIRE surface and the
// preview was a uniform wash before the user touched it. Strokes landed
// correctly and changed nothing on screen.
//
// The two jobs are now separated. `maskRef` holds strokes on a TRANSPARENT
// background (erase = destination-out), which is what makes `source-in` mean
// what it says. The pure black-and-white export the backends require is
// composited on demand in `exportMask()` and never lives on the paint layer.

interface Props {
  src: string;
  brush: number;
  onMaskChange: (dataUri: string | '') => void;
  erasing?: boolean;
  clearSignal?: number;
}

export function MaskCanvas({ src, brush, onMaskChange, erasing = false, clearSignal = 0 }: Props) {
  const maskRef = useRef<HTMLCanvasElement | null>(null);
  const previewRef = useRef<HTMLCanvasElement | null>(null);
  const surfaceRef = useRef<HTMLDivElement | null>(null);
  const [dims, setDims] = useState<{ w: number; h: number } | null>(null);
  const drawing = useRef(false);
  const last = useRef<{ x: number; y: number } | null>(null);
  const dirtyRef = useRef(false);
  const [dirty, setDirty] = useState(false);
  const ringRef = useRef<HTMLDivElement | null>(null);
  const [hovering, setHovering] = useState(false);
  // v4.3.8: the target output size, live while the user is dragging a slider.
  // Was a boolean flash that ignored the event payload entirely and animated a
  // full-canvas wash for 720ms — which is why it read as "not dynamic".
  const [sizeHint, setSizeHint] = useState<{ w: number; h: number } | null>(null);
  const sizeTimer = useRef<number | undefined>(undefined);
  const dimsKey = useRef('');

  const moveRing = useCallback((e: React.PointerEvent) => {
    const ring = ringRef.current;
    const surface = surfaceRef.current;
    const mask = maskRef.current;
    if (!ring || !surface || !mask || !mask.width) return;
    const r = surface.getBoundingClientRect();
    const css = brush * (r.width / mask.width);
    ring.style.width = `${css}px`;
    ring.style.height = `${css}px`;
    ring.style.left = `${e.clientX - r.left}px`;
    ring.style.top = `${e.clientY - r.top}px`;
  }, [brush]);

  /** Compose the B/W mask the backend expects: black field, white strokes.
   *  Built on demand so the paint layer can stay alpha-keyed for the preview. */
  const exportMask = useCallback((): string => {
    const mask = maskRef.current;
    if (!mask || !mask.width) return '';
    const out = document.createElement('canvas');
    out.width = mask.width;
    out.height = mask.height;
    const ctx = out.getContext('2d');
    if (!ctx) return '';
    ctx.fillStyle = '#000';
    ctx.fillRect(0, 0, out.width, out.height);
    // Strokes are white with soft antialiased edges; drawing them over black
    // keeps that edge, which is what a feathered inpaint boundary wants.
    ctx.drawImage(mask, 0, 0);
    return out.toDataURL('image/png');
  }, []);

  const paintPreview = useCallback(() => {
    const mask = maskRef.current;
    const prev = previewRef.current;
    if (!mask || !prev || !mask.width) return;
    if (prev.width !== mask.width || prev.height !== mask.height) {
      prev.width = mask.width;
      prev.height = mask.height;
    }
    const ctx = prev.getContext('2d');
    if (!ctx) return;
    ctx.clearRect(0, 0, prev.width, prev.height);
    ctx.drawImage(mask, 0, 0);
    ctx.globalCompositeOperation = 'source-in';
    const accent = getComputedStyle(document.documentElement).getPropertyValue('--accent').trim() || '#6d28d9';
    ctx.fillStyle = accent;
    ctx.fillRect(0, 0, prev.width, prev.height);
    ctx.globalCompositeOperation = 'source-over';
  }, []);

  const emit = useCallback(() => {
    if (!maskRef.current) return;
    paintPreview();
    onMaskChange(dirtyRef.current ? exportMask() : '');
  }, [onMaskChange, paintPreview, exportMask]);

  // Load source dimensions once per image size
  useEffect(() => {
    const img = new Image();
    img.onload = () => {
      const key = `${img.naturalWidth}x${img.naturalHeight}`;
      if (dimsKey.current === key) return;
      dimsKey.current = key;
      const d = { w: img.naturalWidth, h: img.naturalHeight };
      setDims(d);
      window.dispatchEvent(new CustomEvent('locai-source-dims', { detail: d }));
    };
    img.src = src;
  }, [src]);

  // Size mask canvas when dims change (true size change only)
  useEffect(() => {
    if (!dims || !maskRef.current) return;
    const c = maskRef.current;
    if (c.width === dims.w && c.height === dims.h) return;
    c.width = dims.w;
    c.height = dims.h;
    // Resizing already clears to transparent; no fill. The black field belongs
    // to the export, not to the layer the preview reads.
    dirtyRef.current = false;
    setDirty(false);
    onMaskChange('');
    paintPreview();
  }, [dims, onMaskChange, paintPreview]);

  // Explicit clear
  useEffect(() => {
    if (!maskRef.current || !dims) return;
    const c = maskRef.current;
    const ctx = c.getContext('2d');
    if (ctx) ctx.clearRect(0, 0, c.width, c.height);
    dirtyRef.current = false;
    setDirty(false);
    onMaskChange('');
    paintPreview();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [clearSignal]);

  // Size overlay from settings sliders / Match source. The rect tracks every
  // event, so dragging a slider animates it continuously; it fades out only
  // once the events stop.
  useEffect(() => {
    const on = (e: Event) => {
      const d = (e as CustomEvent<{ w?: number; h?: number }>).detail;
      if (!d || !d.w || !d.h) return;
      setSizeHint({ w: d.w, h: d.h });
      window.clearTimeout(sizeTimer.current);
      sizeTimer.current = window.setTimeout(() => setSizeHint(null), 1100);
    };
    window.addEventListener('locai-size-preview', on);
    return () => {
      window.removeEventListener('locai-size-preview', on);
      window.clearTimeout(sizeTimer.current);
    };
  }, []);

  function pointerToMask(e: React.PointerEvent): { x: number; y: number } | null {
    const mask = maskRef.current;
    const surface = surfaceRef.current;
    if (!mask || !surface || !mask.width) return null;
    const r = surface.getBoundingClientRect();
    if (!r.width || !r.height) return null;
    return {
      x: ((e.clientX - r.left) / r.width) * mask.width,
      y: ((e.clientY - r.top) / r.height) * mask.height,
    };
  }

  function stroke(from: { x: number; y: number } | null, to: { x: number; y: number }) {
    const mask = maskRef.current;
    const surface = surfaceRef.current;
    if (!mask || !surface) return;
    const ctx = mask.getContext('2d');
    if (!ctx) return;
    const r = surface.getBoundingClientRect();
    const scale = mask.width / (r.width || 1);
    // Erasing removes coverage rather than painting black over it — on a
    // transparent layer those are different operations and only one of them
    // leaves the preview honest.
    ctx.globalCompositeOperation = erasing ? 'destination-out' : 'source-over';
    ctx.strokeStyle = '#fff';
    ctx.fillStyle = '#fff';
    ctx.lineWidth = brush * scale;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    if (from) {
      ctx.beginPath();
      ctx.moveTo(from.x, from.y);
      ctx.lineTo(to.x, to.y);
      ctx.stroke();
    } else {
      ctx.beginPath();
      ctx.arc(to.x, to.y, (brush * scale) / 2, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalCompositeOperation = 'source-over';
    paintPreview();
  }

  return (
    <div
      ref={surfaceRef}
      style={{ position: 'relative', borderRadius: 12, overflow: 'hidden', background: 'var(--bg3)', touchAction: 'none' }}
    >
      <img src={src} alt="Inpaint source" style={{ width: '100%', display: 'block', pointerEvents: 'none', userSelect: 'none' }} draggable={false} />

      {/* Export mask — never displayed, never used for hit testing */}
      <canvas ref={maskRef} style={{ display: 'none' }} />

      {/* Visible accent paint layer — sole pointer target */}
      <canvas
        ref={previewRef}
        onPointerDown={e => {
          if (e.button !== 0) return;
          e.preventDefault();
          e.currentTarget.setPointerCapture(e.pointerId);
          drawing.current = true;
          const pt = pointerToMask(e);
          if (!pt) return;
          stroke(null, pt);
          last.current = pt;
          dirtyRef.current = true;
          setDirty(true);
        }}
        onPointerMove={e => {
          moveRing(e);
          if (!drawing.current) return;
          if ((e.buttons & 1) === 0) {
            drawing.current = false;
            last.current = null;
            emit();
            return;
          }
          const pt = pointerToMask(e);
          if (!pt) return;
          stroke(last.current, pt);
          last.current = pt;
        }}
        onPointerEnter={e => { setHovering(true); moveRing(e); }}
        onPointerUp={() => { drawing.current = false; last.current = null; emit(); }}
        onPointerCancel={() => { drawing.current = false; last.current = null; emit(); }}
        onPointerLeave={() => {
          setHovering(false);
          if (drawing.current) {
            drawing.current = false;
            last.current = null;
            emit();
          }
        }}
        style={{
          position: 'absolute',
          inset: 0,
          width: '100%',
          height: '100%',
          cursor: 'none',
          // v4.3.8: normal blend. `multiply` was compensating for a preview
          // that was solid accent; with a correct alpha mask the tint reads on
          // both dark and light sources without darkening the whole image.
          opacity: 0.55,
          zIndex: 2,
          touchAction: 'none',
        }}
      />

      {/* Live output-size rect. Contained inside the source box so the shape
          shown is the real aspect ratio of what will be generated, and the
          label states the numbers rather than implying them. */}
      {sizeHint && dims && (() => {
        const k = Math.min(dims.w / sizeHint.w, dims.h / sizeHint.h);
        const pw = Math.max(4, Math.min(100, ((sizeHint.w * k) / dims.w) * 100));
        const ph = Math.max(4, Math.min(100, ((sizeHint.h * k) / dims.h) * 100));
        return (
          <div className="use-size-rect" aria-hidden style={{ width: `${pw}%`, height: `${ph}%` }}>
            <span className="use-size-rect-label">{sizeHint.w} × {sizeHint.h}</span>
          </div>
        );
      })()}

      <div
        ref={ringRef}
        className={`mask-brush ${hovering ? 'on' : ''} ${erasing ? 'erasing' : ''}`}
        aria-hidden
        style={{ zIndex: 5 }}
      />

      {!dirty && (
        <div style={{
          position: 'absolute', left: '50%', bottom: 10, transform: 'translateX(-50%)',
          fontSize: 11, color: '#fff', background: 'rgba(0,0,0,0.6)', borderRadius: 999, padding: '4px 12px',
          pointerEvents: 'none', zIndex: 3,
        }}>Click and drag to paint the area to change</div>
      )}
    </div>
  );
}
