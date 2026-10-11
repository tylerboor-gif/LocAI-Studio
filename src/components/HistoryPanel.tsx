import React, { useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import type { HistoryEntry } from '../types';
import { formatCost } from '../utils/costs';

interface HistoryPanelProps {
  history: HistoryEntry[];
  panelTitle: string;
  onRemove: (id: string) => void;
  onClear: () => void;
  onRedo: (entry: HistoryEntry) => void;
  /** v4.3.9 — loads the PROMPT TEXT ONLY into the current page's composer.
   *  Distinct from onRedo, which restores the whole recipe: source images,
   *  model, size, seed. Two controls sat next to each other doing the same job;
   *  the small one now does the lighter thing its size implies. */
  onUsePrompt?: (entry: HistoryEntry) => void;
  onContinue: (entry: HistoryEntry) => void;
  onThumbnailCaptured: (id: string, thumbJpeg: string, fullFrameJpeg: string) => void;
  // Send generated output to any tab
  onSendToI2V?: (dataUri: string) => void;
  onSendPrompt?: (prompt: string) => void;
  onSendToI2I?: (dataUri: string) => void;
  onSendToMulti?: (dataUri: string, slot?: number) => void;
  onSendToR2V?: (dataUri: string, slot?: number) => void;
  // Loads a full-resolution image (from IndexedDB or memory) on demand.
  loadFull?: (entry: HistoryEntry, kind: 'output' | 'input') => Promise<string>;
  /** v4.3.1 rail mode: a short recap of this tab's last few generations, shown
   *  inside the settings rail. Actions are trimmed to redo and open-in-gallery
   *  because five entries with the full send-to set is unreadable at 288px. */
  compact?: boolean;
  onOpenInGallery?: (entry: HistoryEntry) => void;
}

function proxiedVideoUrl(url: string): string {
  if (!url) return url;
  return url.startsWith('https://vidgen.x.ai')
    ? url.replace('https://vidgen.x.ai', '/xai-cdn')
    : url;
}

function timeAgo(ts: number): string {
  const diff = (Date.now() - ts) / 1000;
  if (diff < 60) return 'just now';
  if (diff < 3600) return `${Math.floor(diff / 60)}m ago`;
  if (diff < 86400) return `${Math.floor(diff / 3600)}h ago`;
  return `${Math.floor(diff / 86400)}d ago`;
}

function VideoThumb({ entry, onClick, onCaptured, loadFull }: {
  entry: HistoryEntry;
  onClick: () => void;
  onCaptured: (thumbJpeg: string, fullFrameJpeg: string) => void;
  loadFull?: (entry: HistoryEntry, kind: 'output' | 'input') => Promise<string>;
}) {
  const captured = useRef(false);
  // Resolve a durable playback source: prefer the locally persisted Blob in
  // IndexedDB (survives the ~30min CDN URL expiry), fall back to the remote URL.
  const [src, setSrc] = useState<string>(entry.outputUrl ? proxiedVideoUrl(entry.outputUrl) : '');
  React.useEffect(() => {
    let cancelled = false;
    let objectUrl = '';
    if (loadFull) {
      loadFull(entry, 'output').then(full => {
        if (cancelled || !full) return;
        if (full.startsWith('blob:')) { objectUrl = full; setSrc(full); }
        else if (full.startsWith('http')) setSrc(proxiedVideoUrl(full));
      }).catch(() => { /* keep remote */ });
    }
    return () => { cancelled = true; if (objectUrl) URL.revokeObjectURL(objectUrl); };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [entry.id]);

  function captureFrame(v: HTMLVideoElement, maxWidth: number, quality: number): string {
    const canvas = document.createElement('canvas');
    const scale = Math.min(1, maxWidth / v.videoWidth);
    canvas.width  = Math.round(v.videoWidth  * scale);
    canvas.height = Math.round(v.videoHeight * scale);
    const ctx = canvas.getContext('2d');
    if (!ctx) return '';
    ctx.drawImage(v, 0, 0, canvas.width, canvas.height);
    return canvas.toDataURL('image/jpeg', quality);
  }

  function handleEnded(e: React.SyntheticEvent<HTMLVideoElement>) {
    const v = e.currentTarget;
    v.pause();
    if (v.duration > 0) v.currentTime = v.duration - 0.01;
    if (!captured.current) {
      captured.current = true;
      try {
        const thumb = captureFrame(v, 160, 0.75);
        const full  = captureFrame(v, 640, 0.8);
        if (thumb.length > 500) onCaptured(thumb, full);
      } catch { /* CORS — ignore */ }
    }
  }

  const hasCapturedThumb = entry.thumbnailUrl &&
    entry.thumbnailUrl !== entry.inputImageUrl &&
    entry.thumbnailUrl.startsWith('data:image/jpeg');

  if (hasCapturedThumb) {
    return (
      <img className="history-thumb" src={entry.thumbnailUrl}
        alt={entry.prompt} style={{ cursor: 'pointer' }} onClick={onClick} />
    );
  }

  if (src) {
    return (
      <div style={{ position: 'relative', cursor: 'pointer' }} onClick={onClick}>
        <video
          className="history-thumb"
          src={src}
          muted playsInline
          preload="none"
          ref={el => {
            // Only load + play the clip once it scrolls into view. Autoplaying every
            // off-screen video (to grab a thumbnail) was the main memory/CPU sink with
            // many entries. IntersectionObserver defers work until the thumb is visible;
            // once a frame is captured it falls back to the <img> branch above.
            if (!el) return;
            if ((el as HTMLVideoElement & { _io?: IntersectionObserver })._io) return;
            const io = new IntersectionObserver(entries => {
              for (const e of entries) {
                if (e.isIntersecting) {
                  el.preload = 'metadata';
                  el.play().catch(() => { /* autoplay may be blocked; fine */ });
                } else {
                  el.pause();
                }
              }
            }, { rootMargin: '100px' });
            io.observe(el);
            (el as HTMLVideoElement & { _io?: IntersectionObserver })._io = io;
          }}
          style={{ objectFit: 'cover', display: 'block' }}
          onEnded={handleEnded}
        />
        <div style={{
          position: 'absolute', bottom: 2, right: 2,
          background: 'rgba(0,0,0,0.65)', borderRadius: 3,
          padding: '1px 4px', fontSize: 9, color: '#fff', pointerEvents: 'none',
        }}>▶ {entry.duration}s</div>
      </div>
    );
  }

  return (
    <div className="history-thumb"
      style={{ background: 'var(--bg3)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 18, cursor: 'pointer' }}
      onClick={onClick}>
      {entry.inputImageUrl
        ? <img src={entry.inputImageUrl} style={{ width: '100%', height: '100%', objectFit: 'cover', borderRadius: 6 }} alt="" />
        : '▶'}
    </div>
  );
}

// Small icon button for send-to actions
function MiniBtn({ label, onClick, title }: { label: string; onClick: () => void; title: string }) {
  return (
    <button
      className="btn btn-ghost"
      onClick={onClick}
      title={title}
      style={{ fontSize: 10, padding: '2px 6px', flex: 1 }}
    >{label}</button>
  );
}


// ── Lightbox modal ───────────────────────────────────────────────────────────
function Lightbox({ entry, onClose, loadFull }: {
  entry: HistoryEntry;
  onClose: () => void;
  loadFull?: (entry: HistoryEntry, kind: 'output' | 'input') => Promise<string>;
}) {
  const isVideo = entry.mode === 'image-to-video' || entry.mode === 'text-to-video' || entry.mode === 'video-edit' || entry.mode === 'video-extend' || entry.mode === 'reference-to-video';
  // Start with whatever preview is in memory, then upgrade from IDB: full-res for
  // images, a locally persisted Blob (object URL) for videos whose CDN URL expired.
  const [src, setSrc] = useState<string>(
    isVideo ? (entry.outputUrl ? proxiedVideoUrl(entry.outputUrl) : '') : (entry.outputUrl || entry.thumbnailUrl || entry.inputImageUrl || '')
  );

  React.useEffect(() => {
    let cancelled = false;
    let objectUrl = '';
    if (loadFull) {
      loadFull(entry, 'output').then(full => {
        if (cancelled || !full) return;
        const resolved = full.startsWith('http') ? proxiedVideoUrl(full) : full;
        if (resolved.startsWith('blob:')) objectUrl = resolved;
        setSrc(resolved);
      }).catch(() => { /* keep whatever we have */ });
    }
    return () => {
      cancelled = true;
      if (objectUrl) setTimeout(() => URL.revokeObjectURL(objectUrl), 500);
    };
  }, [entry, loadFull]);

  return (
    <div
      onClick={onClose}
      style={{
        position: 'fixed', inset: 0, zIndex: 200,
        background: 'rgba(0,0,0,0.85)',
        display: 'flex', alignItems: 'center', justifyContent: 'center',
        backdropFilter: 'blur(4px)',
        padding: 24,
      }}
    >
      <div style={{ position: 'relative', maxWidth: '90vw', maxHeight: '90vh' }}>
        {isVideo && src ? (
          <video
            src={src}
            controls autoPlay
            onClick={e => e.stopPropagation()}
            style={{ maxWidth: '85vw', maxHeight: '85vh', borderRadius: 8, display: 'block', background: '#000' }}
          />
        ) : src ? (
          <img
            src={src}
            alt={entry.prompt}
            style={{ maxWidth: '85vw', maxHeight: '85vh', borderRadius: 8, display: 'block', objectFit: 'contain' }}
          />
        ) : (
          <div style={{ color: '#fff', padding: 40 }}>No preview available — video URL may have expired</div>
        )}
        <div style={{ marginTop: 10, color: 'rgba(255,255,255,0.7)', fontSize: 12, textAlign: 'center' }}>
          {entry.prompt || '(no prompt)'} · Click anywhere to close
        </div>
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
  );
}

export function HistoryPanel({
  history, panelTitle, onRemove, onClear, onRedo, onUsePrompt, onContinue,
  onThumbnailCaptured, onSendToI2V, onSendToI2I, onSendToMulti, onSendToR2V, onSendPrompt, loadFull,
  compact, onOpenInGallery,
}: HistoryPanelProps) {
  const [lightboxEntry, setLightboxEntry] = useState<HistoryEntry | null>(null);

  // Send-to buttons need the full-resolution output. After IDB offload it's not in
  // memory, so load it on click, then hand it to the destination tab.
  const sendFull = (entry: HistoryEntry, fn?: (dataUri: string) => void) => async () => {
    if (!fn) return;
    const full = loadFull ? await loadFull(entry, 'output') : entry.outputUrl;
    if (full) fn(full);
  };

  return (
    <div className={compact ? 'rail-history' : 'right-panel scrollbar-thin'}>
      {/* The lightbox is portalled to the body in compact mode: the rail is
          itself a floating overlay, so a lightbox rendered inside it would open
          BEHIND its own parent and be clipped by the 288px column. */}
      {lightboxEntry && (compact
        ? createPortal(
            <Lightbox entry={lightboxEntry} onClose={() => setLightboxEntry(null)} loadFull={loadFull} />,
            document.body)
        : <Lightbox entry={lightboxEntry} onClose={() => setLightboxEntry(null)} loadFull={loadFull} />)}
      {!compact && (
        <div className="panel-header">
          <span>{panelTitle}</span>
          {history.length > 0 && (
            <button className="btn btn-ghost btn-icon" onClick={onClear} title="Clear">✕</button>
          )}
        </div>
      )}

      <div className={compact ? 'rail-history-body' : 'panel-body scrollbar-thin'}>
        {history.length === 0 ? (
          compact ? (
            <p className="rail-history-empty">Nothing generated on this tab yet.</p>
          ) : (
            <div className="empty-state">
              <div className="empty-icon">🎞</div>
              <div>No generations yet.</div>
            </div>
          )
        ) : (
          history.slice(0, compact ? 5 : 10).map(entry => {
            const isVideo = entry.mode === 'image-to-video' ||
                            entry.mode === 'text-to-video' ||
                            entry.mode === 'video-edit' ||
                            entry.mode === 'video-extend' ||
                            entry.mode === 'reference-to-video';
            // After IDB offload the full image lives in IndexedDB; the small
            // thumbnail is what we display. Treat "has some image" via thumbnail.
            const displaySrc = entry.thumbnailUrl || entry.outputUrl || entry.inputImageUrl || '';
            const hasOutput = !isVideo && !!displaySrc;

            return (
              <div key={entry.id} className="history-item">
                {/* Thumbnail */}
                {isVideo ? (
                  <VideoThumb
                    entry={entry.mode === 'reference-to-video' && !entry.lastFrameUrl
                      ? { ...entry, thumbnailUrl: '' } // heal pass: old r2v rows carry the SOURCE thumb; blanking it re-triggers capture, and onCaptured sets lastFrameUrl so this runs once
                      : entry}
                    onClick={() => setLightboxEntry(entry)}
                    onCaptured={(t, f) => onThumbnailCaptured(entry.id, t, f)}
                    loadFull={loadFull}
                  />
                ) : (
                  <img className="history-thumb"
                    src={displaySrc}
                    alt={entry.prompt}
                    loading="lazy"
                    decoding="async"
                    style={{ cursor: 'pointer' }}
                    onClick={() => setLightboxEntry(entry)} />
                )}

                {/* Info */}
                <div className="history-info">
                  <div className="history-prompt" title={entry.prompt}>{entry.prompt || '(no prompt)'}</div>
                  <div className="history-meta">
                    <span className={`history-badge ${isVideo ? 'vid' : 'img'}`}>
                      {entry.mode === 'image-to-video' && `▶ ${entry.duration}s`}
                      {entry.mode === 'video-edit' && '✎ edit'}
                      {entry.mode === 'video-extend' && '↗ continue'}
                      {entry.mode === 'image-to-image' && '◼ i2i'}
                      {entry.mode === 'multi-image-edit' && '◼◼ multi'}
                      {entry.mode === 'text-to-image' && '✦ t2i'}
                    </span>
                    <span>{timeAgo(entry.timestamp)}</span>
                    <span>{formatCost(entry.estimatedCost)}</span>
                  </div>

                  {/* ↺ Redo — restores original inputs to the generation pane */}
                  <div style={{ display: 'flex', gap: 3, rowGap: 3, flexWrap: 'wrap', marginTop: 4 }}>
                    <button
                      className="btn btn-ghost btn-icon"
                      style={{ fontSize: 10, padding: '2px 7px', flex: 1 }}
                      onClick={() => onRedo(entry)}
                      title="Re-run: restore this prompt and source image to the generation pane"
                    >↺ Redo</button>

                    {/* Continue the archived video through the dedicated endpoint. */}
                    {isVideo && (
                      <button
                        className="btn btn-ghost btn-icon"
                        style={{ fontSize: 10, padding: '2px 7px', flex: 1 }}
                        onClick={() => onContinue(entry)}
                        title="Continue this archived clip through xAI’s extension endpoint">
                        ↗ Continue
                      </button>
                    )}
                  </div>

                  {/* Send output to other tabs — for image entries */}
                  {!isVideo && hasOutput && (onSendToI2V || onSendToI2I || onSendToMulti) && (
                    <div style={{ display: 'flex', gap: 3, rowGap: 3, flexWrap: 'wrap', marginTop: 3 }}>
                      {onSendToI2V && (
                        <MiniBtn label="▶ i2v" onClick={sendFull(entry, onSendToI2V)} title="Animate in Image → Video" />
                      )}
                      {onSendToI2I && (
                        <MiniBtn label="✦ i2i" onClick={sendFull(entry, onSendToI2I)} title="Edit output in Image → Image" />
                      )}
                      {onSendToMulti && entry.mode !== 'multi-image-edit' && (
                        <>
                          <MiniBtn label="◼¹" onClick={sendFull(entry, u => onSendToMulti(u, 0))} title="Send to Multi source 1" />
                          <MiniBtn label="◼²" onClick={sendFull(entry, u => onSendToMulti(u, 1))} title="Send to Multi source 2" />
                        </>
                      )}
                      {onSendToR2V && entry.mode !== 'reference-to-video' && (
                        <>
                          <MiniBtn label="◼▶¹" onClick={sendFull(entry, u => onSendToR2V(u, 0))} title="Send to Reference → Video slot 1" />
                          <MiniBtn label="◼▶²" onClick={sendFull(entry, u => onSendToR2V(u, 1))} title="Send to Reference → Video slot 2" />
                        </>
                      )}
                    </div>
                  )}

                  {/* Send video last frame to image tabs */}
                  {isVideo && (entry.lastFrameUrl || entry.thumbnailUrl) && (onSendToI2I || onSendToMulti) && (
                    <div style={{ display: 'flex', gap: 3, rowGap: 3, flexWrap: 'wrap', marginTop: 3 }}>
                      {onSendToI2I && (
                        <MiniBtn
                          label="✦ i2i"
                          onClick={() => onSendToI2I(entry.lastFrameUrl || entry.thumbnailUrl || '')}
                          title="Edit last frame in Image → Image"
                        />
                      )}
                      {onSendToMulti && (
                        <>
                          <MiniBtn
                            label="◼¹"
                            onClick={() => onSendToMulti(entry.lastFrameUrl || entry.thumbnailUrl || '', 0)}
                            title="Send last frame to Multi source 1"
                          />
                          <MiniBtn
                            label="◼²"
                            onClick={() => onSendToMulti(entry.lastFrameUrl || entry.thumbnailUrl || '', 1)}
                            title="Send last frame to Multi source 2"
                          />
                        </>
                      )}
                      {onSendToR2V && (
                        <>
                          <MiniBtn label="◼▶¹" onClick={() => onSendToR2V(entry.lastFrameUrl || entry.thumbnailUrl || '', 0)} title="Send last frame to Reference → Video slot 1" />
                          <MiniBtn label="◼▶²" onClick={() => onSendToR2V(entry.lastFrameUrl || entry.thumbnailUrl || '', 1)} title="Send last frame to Reference → Video slot 2" />
                        </>
                      )}
                    </div>
                  )}
                </div>

                {/* Prompt send / Remove */}
                <div className="history-actions">
                  {compact && (
                    <>
                      {onUsePrompt && (
                        <button className="btn btn-ghost btn-icon"
                          onClick={() => onUsePrompt(entry)}
                          disabled={!entry.prompt}
                          title="Use this prompt — puts the text in the box and leaves your current
settings and sources alone">↑</button>
                      )}
                      {onOpenInGallery && (
                        <button className="btn btn-ghost btn-icon"
                          onClick={() => onOpenInGallery(entry)}
                          title="Open this entry in the Gallery">▦</button>
                      )}
                    </>
                  )}
                  {!compact && onSendPrompt && entry.prompt && (
                    <button className="btn btn-ghost btn-icon"
                      onClick={() => onSendPrompt(entry.prompt)}
                      title="Send this prompt to the active generation pane"
                      style={{ fontSize: 12 }}>↑</button>
                  )}
                  {!compact && (
                    <button className="btn btn-ghost btn-icon"
                      onClick={() => onRemove(entry.id)} title="Remove">✕</button>
                  )}
                </div>
              </div>
            );
          })
        )}
      {!compact && history.length > 10 && (
          <div style={{ fontSize: 10, color: 'var(--text-dimmer)', textAlign: 'center', padding: '6px 0' }}>
            Showing 10 of {history.length} · older generations live in the 🖼️ Gallery
          </div>
        )}
      {compact && history.length > 5 && (
          <p className="rail-history-more">
            5 of {history.length} on this tab · the rest are in the Gallery
          </p>
        )}
      </div>
    </div>
  );
}
