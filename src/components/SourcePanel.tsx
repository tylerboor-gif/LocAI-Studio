import React, { useState, useRef, type ReactNode } from 'react';
import { useId } from 'react';

interface Props {
  /** Label shown in the panel header, e.g. "Source" or "Reference 1" */
  label: string;
  /** Optional filename or description shown next to label */
  meta?: string;
  /** Preview: image data URI, video URL, or null for empty */
  previewUrl?: string;
  /** Preview type — image (default), video */
  previewType?: 'image' | 'video';
  /** Called when user drops or picks a file */
  onFile: (file: File) => void;
  /** Called when user drops a data URI (from send-to buttons) */
  onDataUri?: (dataUri: string) => void;
  /** Called when user clicks the X to clear */
  onClear?: () => void;
  /** Height of the preview area — defaults to 260px, use larger for prominent sources */
  height?: number;
  /** v4.3.1 click-to-size: offer the dropped image's own dimensions as the
   *  render size. Local backends care about this in a way cloud ones do not —
   *  a mismatched size on Forge or unComfy is a stretched or cropped result,
   *  not a resize. */
  onUseSize?: (w: number, h: number) => void;
  /** When set and a preview is loaded, the pane's height follows the media's aspect ratio (capped) instead of the fixed height */
  autoHeight?: boolean;
  /** Extra icons/actions in header (e.g. drag handle for multi-image reordering) */
  headerExtras?: ReactNode;
  /** Accept string for file input, defaults to image/* */
  accept?: string;
  /** Placeholder text when empty */
  placeholder?: string;
  /**
   * v5.0.4 — a file drag is in flight somewhere in the window.
   *
   * The panel collapses when empty (see `emptyHeight`), which makes a smaller
   * drop target — and a smaller drop target means arranging desktop windows to
   * hit it. This is the other half of that trade: while a drag is live the
   * panel grows back to full size and goes dashed, so you get a large target
   * exactly when you need one and a compact one the rest of the time.
   *
   * Owned by the page, not by this component: `useSourceDrop` watches the
   * window once and every slot on the page reacts to the same signal, rather
   * than each panel starting its own listener.
   */
  dragActive?: boolean;
  /**
   * Height when empty and no drag is in flight. Defaults to `height` so every
   * existing caller is unchanged; the piloted tabs pass something compact.
   */
  emptyHeight?: number;
}

/**
 * SourcePanel — the "source image/video" display for Direction 3 / Variation B.
 *
 * Full width, prominent height. Header row with label, meta, actions.
 * Empty state is a drop zone that fills the panel.
 * Preview state shows the image/video at full size with object-fit: contain.
 */
export function SourcePanel({
  label, meta, previewUrl, previewType = 'image',
  onFile, onDataUri, onClear,
  height = 260, autoHeight = false, headerExtras, onUseSize,
  accept = 'image/*',
  placeholder = 'Drop an image, or click to browse',
  dragActive = false, emptyHeight,
}: Props) {
  const [dragOver, setDragOver] = useState(false);
  /** Natural pixel size of the loaded preview, for click-to-size. */
  const [natural, setNatural] = useState<{ w: number; h: number } | null>(null);
  /** Flashes the accent overlay so the size change is visible, not silent. */
  const [sizeFlash, setSizeFlash] = useState(false);
  // v4.7 — this listener is REMOVED, not fixed.
  //
  // It was the exact anti-pattern MaskCanvas's v4.3.8 header calls out by name:
  // ignore the event's {w,h}, flash a full-panel wash on a fixed timer. The fix
  // landed in one listener and not the other. But both components mount on the
  // inpaint page, and MaskCanvas already draws a real proportional rect there —
  // so a second, worse indicator for the same event is not something to repair.
  // One event, one responder. Found by Kimi.

  const inputRef = useRef<HTMLInputElement>(null);
  // v4.7 — was regenerated with Math.random() on every render, so any external
  // <label htmlFor> would break the moment the component re-rendered. useId is
  // stable across renders and unique across instances.
  const inputId = `source-panel-${useId().replace(/:/g, '')}`;

  function handleDrop(e: React.DragEvent) {
    e.preventDefault();
    // v4.7 — the outer wrapper AND the inner body both bind this handler, so a
    // drop on the body bubbled and ran it twice: two FileReader loads, two
    // onFile / onDataUri calls, two state transitions for one gesture. Whether
    // that was visible depended entirely on the parent happening to be
    // idempotent, which is not a property anything guaranteed. Stopping
    // propagation here fixes it at the source and keeps the outer binding,
    // which is what makes the ENTIRE pane a drop target. Found by Kimi.
    e.stopPropagation();
    setDragOver(false);
    // Prefer data URI (from send-to buttons) if present
    const uri = e.dataTransfer.getData('text/plain');
    if (uri && uri.startsWith('data:') && onDataUri) {
      onDataUri(uri);
      return;
    }
    const file = e.dataTransfer.files[0];
    if (file) onFile(file);
  }

  return (
    <div
      // v2.7: the ENTIRE pane (header included) accepts drops — no more aiming
      // for the inner zone while the file hovers over dead card padding.
      onDragOver={e => { e.preventDefault(); setDragOver(true); }}
      onDragLeave={e => { if (e.currentTarget === e.target || !e.currentTarget.contains(e.relatedTarget as Node)) setDragOver(false); }}
      onDrop={handleDrop}
      className="pane-glass"
      style={{
      // v5.0 — GLASS. Background, edge and lift all come from `.pane-glass`
      // in styles/11-glass.css, which is also where the legibility floor that
      // replaced C11a.7's opacity ceiling is enforced. They used to be
      // duplicated into this style object because no stylesheet selector could
      // reach an inline-styled component; the class fixes that at the root, so
      // tuning the glass is now one token in one file rather than an edit here
      // and an identical edit in the other panel.
      borderRadius: 18,
      overflow: 'hidden',
    }}>
      {/* Header row */}
      <div style={{
        padding: '10px 14px',
        display: 'flex', alignItems: 'center', justifyContent: 'space-between',
        borderBottom: '0.5px solid var(--border)',
        gap: 10,
      }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, minWidth: 0 }}>
          <span style={{
            fontSize: 10, color: 'var(--text-dimmer)',
            textTransform: 'uppercase', letterSpacing: '0.05em',
            fontWeight: 500,
          }}>{label}</span>
          {meta && (
            <>
              <span style={{ fontSize: 11, color: 'var(--text-dimmer)' }}>·</span>
              <span style={{
                fontSize: 11, color: 'var(--text-dim)',
                overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap',
              }}>{meta}</span>
            </>
          )}
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 4, flexShrink: 0 }}>
          {headerExtras}
          {previewUrl && (
            <>
              <button
                type="button"
                onClick={() => inputRef.current?.click()}
                title="Replace"
                style={{
                  background: 'transparent', border: 'none', cursor: 'pointer',
                  color: 'var(--text-dimmer)', fontSize: 12, padding: '3px 7px',
                  borderRadius: 6, lineHeight: 1,
                }}
              >↻</button>
              {onClear && (
                <button
                  type="button"
                  onClick={onClear}
                  title="Clear"
                  style={{
                    background: 'transparent', border: 'none', cursor: 'pointer',
                    color: 'var(--text-dimmer)', fontSize: 14, padding: '3px 7px',
                    borderRadius: 6, lineHeight: 1,
                  }}
                >✕</button>
              )}
            </>
          )}
        </div>
      </div>

      {/* Body: preview or drop zone */}
      <div
        onDragOver={e => { e.preventDefault(); setDragOver(true); }}
        onDragLeave={() => setDragOver(false)}
        onDrop={handleDrop}
        onClick={() => !previewUrl && inputRef.current?.click()}
        style={{
          /* v5.0.4 — CONTENT-SHAPED WHEN EMPTY.
             An empty pane is a container for absence: it should say what to do
             and then get out of the way, not hold 260px of nothing. `emptyHeight`
             collapses it; it grows back to full size the instant a file drag
             enters the window, so the drop target is large exactly when it is
             needed and compact the rest of the time.
             A loaded pane still follows its media's aspect via `autoHeight`,
             unchanged — that behaviour predates this and is the same idea. */
          height: previewUrl
            ? (autoHeight ? 'auto' : height)
            : (dragActive ? height : (emptyHeight ?? height)),
          minHeight: autoHeight && previewUrl ? 90 : undefined,
          display: 'flex', alignItems: 'center', justifyContent: 'center',
          background: dragOver || dragActive ? 'var(--accent-bg)' : 'transparent',
          cursor: previewUrl ? 'default' : 'pointer',
          transition: 'height 200ms cubic-bezier(0.16,1,0.3,1), background 0.15s',
          position: 'relative',
        }}
      >
        <input
          ref={inputRef}
          id={inputId}
          type="file"
          accept={accept}
          onChange={e => { const f = e.target.files?.[0]; if (f) onFile(f); e.target.value = ''; }}
          style={{ display: 'none' }}
        />
        {previewUrl ? (
          previewType === 'video' ? (
            <video
              src={previewUrl}
              controls
              muted
              style={{
                maxWidth: '100%', maxHeight: '100%',
                objectFit: 'contain', display: 'block',
              }}
            />
          ) : (
            <>
            {onUseSize && natural && (
              <button
                className={`use-size-btn ${sizeFlash ? 'flash' : ''}`}
                onClick={e => {
                  e.stopPropagation();
                  onUseSize(natural.w, natural.h);
                  setSizeFlash(true);
                  window.setTimeout(() => setSizeFlash(false), 620);
                }}
                title="Set the render size to match this image"
              >
                ⤢ Use {natural.w}×{natural.h}
              </button>
            )}
            {sizeFlash && <span className="use-size-overlay" aria-hidden />}
            <img
              src={previewUrl}
              alt={label}
              onLoad={e => {
                const el = e.currentTarget;
                const d = { w: el.naturalWidth, h: el.naturalHeight };
                setNatural(d);
                window.dispatchEvent(new CustomEvent('locai-source-dims', { detail: d }));
              }}
              style={autoHeight ? {
                width: '100%', height: 'auto', maxHeight: 340,
                objectFit: 'contain', display: 'block',
              } : {
                maxWidth: '100%', maxHeight: '100%',
                objectFit: 'contain', display: 'block',
              }}
            />
            </>
          )
        ) : (
          <div style={{ textAlign: 'center', color: 'var(--text-dimmer)', padding: 20 }}>
            <div style={{ fontSize: 28, marginBottom: 6, opacity: 0.5 }}>
              {accept.startsWith('video') ? '▶' : '＋'}
            </div>
            <div style={{ fontSize: 12, marginBottom: 2 }}>{placeholder}</div>
            <div style={{ fontSize: 10, opacity: 0.7 }}>Drop image · Paste URL · Browse</div>
          </div>
        )}
      </div>
    </div>
  );
}

