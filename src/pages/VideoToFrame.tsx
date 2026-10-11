import React, { useState, useRef, useEffect } from 'react';
import type { HistoryEntry } from '../types';
import { SourcePanel } from '../components/SourcePanel';
import { ResultPanel } from '../components/ResultPanel';

interface Props {
  onSendToI2V?: (dataUri: string) => void;
  onSendToI2I?: (dataUri: string) => void;
  onSendToMulti?: (dataUri: string, slot?: number) => void;
  onSendToR2V?: (dataUri: string, slot?: number) => void;
  onGenerated?: (entry: HistoryEntry) => void;
  injectedFrame?: string;
  onFrameConsumed?: () => void;
  injectedVideoUrl?: string;
  onVideoConsumed?: () => void;
}

export function VideoToFramePage({
  onSendToI2V, onSendToI2I, onSendToMulti, onSendToR2V,
  onGenerated, injectedFrame, onFrameConsumed, injectedVideoUrl, onVideoConsumed,
}: Props) {
  const [videoSrc, setVideoSrc] = useState<string>('');
  const [videoName, setVideoName] = useState<string>('');
  const [frame, setFrame] = useState<string>('');
  const [frameLabel, setFrameLabel] = useState<string>('');
  const [status, setStatus] = useState<string>('');
  const videoRef = useRef<HTMLVideoElement>(null);
  const capturedRef = useRef(false);
  const consumedFrameRef = useRef<string>('');
  const addedToHistoryRef = useRef<string>('');
  const consumedVideoRef = useRef<string>('');

  useEffect(() => {
    if (!injectedVideoUrl) return;
    if (consumedVideoRef.current === injectedVideoUrl) return;
    consumedVideoRef.current = injectedVideoUrl;
    setVideoSrc(injectedVideoUrl);
    setVideoName('Injected video');
    setFrame(''); setFrameLabel('');
    setStatus('Video loaded — seeking to last frame…');
    capturedRef.current = false;
    addedToHistoryRef.current = '';
    onVideoConsumed?.();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [injectedVideoUrl]);

  useEffect(() => {
    if (!injectedFrame) { consumedFrameRef.current = ''; return; } // reset so the SAME image can be re-injected later (gallery redo, repeat send-to)
    if (consumedFrameRef.current === injectedFrame) return;
    consumedFrameRef.current = injectedFrame;
    setFrame(injectedFrame);
    setFrameLabel('Last frame from history');
    setStatus('Last frame loaded — choose an action, or drop a video to capture a different frame');
    setVideoSrc('');
    onFrameConsumed?.();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [injectedFrame]);

  function addFrameToHistory(jpeg: string, label: string) {
    if (addedToHistoryRef.current === jpeg) return;
    addedToHistoryRef.current = jpeg;
    onGenerated?.({
      id: crypto.randomUUID(), mode: 'video-capture', prompt: label,
      inputImageUrl: '', outputUrl: jpeg, thumbnailUrl: jpeg,
      timestamp: Date.now(), estimatedCost: 0,
    });
  }

  function captureCanvas(v: HTMLVideoElement): string {
    const canvas = document.createElement('canvas');
    canvas.width = v.videoWidth; canvas.height = v.videoHeight;
    const ctx = canvas.getContext('2d');
    if (!ctx) return '';
    ctx.drawImage(v, 0, 0);
    return canvas.toDataURL('image/jpeg', 0.92);
  }

  function loadVideo(file: File) {
    if (!file.type.startsWith('video/')) { setStatus('Please drop a video file (.mp4, .mov, etc.)'); return; }
    if (videoSrc.startsWith('blob:')) URL.revokeObjectURL(videoSrc);
    const url = URL.createObjectURL(file);
    setVideoSrc(url); setVideoName(file.name);
    setFrame(''); setFrameLabel('');
    setStatus('Video loaded — seeking to last frame...');
    capturedRef.current = false; addedToHistoryRef.current = '';
  }

  function doCapture(v: HTMLVideoElement, label: string) {
    if (capturedRef.current) return;
    capturedRef.current = true;
    try {
      const jpeg = captureCanvas(v);
      if (jpeg.length > 500) {
        setFrame(jpeg); setFrameLabel(label);
        setStatus(`Frame captured from "${videoName}" — choose an action below`);
        addFrameToHistory(jpeg, `Frame from "${videoName}"`);
      } else { setStatus('Frame capture returned blank — try seeking manually'); capturedRef.current = false; }
    } catch (err) { setStatus('Capture failed: ' + String(err)); capturedRef.current = false; }
  }

  function handleSeekToEnd() {
    const v = videoRef.current;
    if (!v || !v.duration) return;
    capturedRef.current = false;
    v.currentTime = Math.max(0, v.duration - 0.05);
    const onSeeked = () => { v.removeEventListener('seeked', onSeeked); doCapture(v, 'Last frame'); };
    v.addEventListener('seeked', onSeeked);
  }
  function handleManualCapture() {
    const v = videoRef.current;
    if (!v) return;
    capturedRef.current = false; v.pause();
    doCapture(v, 'Manual capture');
  }
  function handleEnded(e: React.SyntheticEvent<HTMLVideoElement>) { doCapture(e.currentTarget, 'Last frame'); }

  function sendTo(dest: 'i2v' | 'i2i' | 'multi' | 'r2v', slot?: number) {
    if (!frame) return;
    if (addedToHistoryRef.current !== frame) addFrameToHistory(frame, frameLabel || 'Captured frame');
    if (dest === 'i2v') onSendToI2V?.(frame);
    if (dest === 'i2i') onSendToI2I?.(frame);
    if (dest === 'multi') onSendToMulti?.(frame, slot);
    if (dest === 'r2v') onSendToR2V?.(frame, slot);
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 14, minHeight: '100%' }}>
      {/* Header */}
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 12, color: 'var(--text-dimmer)', padding: '0 4px' }}>
        <span style={{ fontSize: 14 }}>▶◼</span>
        <span>Capture Frame</span>
      </div>

      {/* Source: drop zone when empty, VISIBLE scrubbable video when loaded.
          The user-visible <video> IS the ref-controlled element capture reads from —
          so "Capture current frame" grabs exactly the frame on screen. (Previously the
          visible preview and the capture element were two different videos, so manual
          capture pulled a frame the user couldn't see or scrub.) */}
      {!videoSrc ? (
        <SourcePanel
          label="Video"
          previewType="video"
          accept="video/*"
          onFile={loadVideo}
          height={300}
          placeholder="Drop any video to extract a frame"
        />
      ) : (
        <div style={{
          background: 'var(--bg2)', borderRadius: 18, overflow: 'hidden',
          boxShadow: '0 1px 3px rgba(0,0,0,0.04), 0 4px 20px rgba(0,0,0,0.06)',
        }}>
          <div style={{
            padding: '10px 14px', display: 'flex', alignItems: 'center',
            justifyContent: 'space-between', borderBottom: '0.5px solid var(--border)', gap: 10,
          }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, minWidth: 0 }}>
              <span style={{ fontSize: 10, color: 'var(--text-dimmer)', textTransform: 'uppercase', letterSpacing: '0.05em', fontWeight: 500 }}>Video</span>
              <span style={{ fontSize: 11, color: 'var(--text-dimmer)' }}>·</span>
              <span style={{ fontSize: 11, color: 'var(--text-dim)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{videoName}</span>
            </div>
            <button
              type="button"
              onClick={() => { setVideoSrc(''); setVideoName(''); setStatus(''); }}
              title="Clear"
              style={{ background: 'transparent', border: 'none', cursor: 'pointer', color: 'var(--text-dimmer)', fontSize: 14, padding: '3px 7px', borderRadius: 6, lineHeight: 1 }}
            >✕</button>
          </div>
          <video
            ref={videoRef}
            src={videoSrc}
            controls
            muted
            playsInline
            style={{ display: 'block', width: '100%', maxHeight: 320, background: '#000' }}
            onEnded={handleEnded}
            onLoadedMetadata={() => setTimeout(() => handleSeekToEnd(), 150)}
          />
        </div>
      )}

      {/* Seek / capture controls — operate on the visible video above */}
      {videoSrc && (
        <div style={{ display: 'flex', gap: 8 }}>
          <button className="btn btn-ghost" style={{ flex: 1, fontSize: 12 }} onClick={handleSeekToEnd}>⏭ Jump to last frame</button>
          <button className="btn btn-ghost" style={{ flex: 1, fontSize: 12 }} onClick={handleManualCapture}>📷 Capture current frame</button>
        </div>
      )}

      {/* Status */}
      {status && (
        <div style={{
          fontSize: 12, color: 'var(--text-dim)',
          padding: '8px 12px', background: 'var(--bg3)', borderRadius: 10,
        }}>{status}</div>
      )}

      {/* Captured frame result */}
      <ResultPanel
    /* v5.0.6 — content-shaped, extrapolated from the v5.0.4 pilot on
       Image -> Image and Multi-Image Edit. An empty result pane is a container
       for absence: it should say what to do and get out of the way. The filled
       state is untouched and still governed by `minHeight`. */
    emptyHeight={132}
        hasResults={!!frame}
        label={frame ? `${frameLabel || 'Captured frame'} · added to history` : 'Captured frame'}
        emptyIcon="▶◼"
        emptyTitle="Your captured frame will appear here"
        emptyHint="Drop a video above, then jump to a frame"
        actions={frame ? <a href={frame} download="captured-frame.jpg" style={actionBtnStyle}>↓</a> : null}
        minHeight={240}
      >
        {frame && (
          <div>
            <img src={frame} alt="captured frame" style={{ display: 'block', width: '100%', maxHeight: '55vh', objectFit: 'contain', background: '#000' }} />
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 8, padding: 12, borderTop: '0.5px solid var(--border)' }}>
              <button className="btn btn-primary" onClick={() => sendTo('i2v')} title="Animate in Image → Video">▶ Animate</button>
              <button className="btn btn-ghost" onClick={() => sendTo('i2i')} title="Edit in Image → Image">✦ Edit</button>
              <button className="btn btn-ghost" onClick={() => sendTo('multi', 0)} title="Send to Multi source 1">◼◼ Multi 1</button>
              <button className="btn btn-ghost" onClick={() => sendTo('multi', 1)} title="Send to Multi source 2">◼◼ Multi 2</button>
              <button className="btn btn-ghost" onClick={() => sendTo('r2v', 0)} title="Send to Reference → Video slot 1">◼▶ Ref 1</button>
              <button className="btn btn-ghost" onClick={() => sendTo('r2v', 1)} title="Send to Reference → Video slot 2">◼▶ Ref 2</button>
            </div>
          </div>
        )}
      </ResultPanel>
    </div>
  );
}

const actionBtnStyle: React.CSSProperties = {
  background: 'var(--bg3)', border: 'none', cursor: 'pointer',
  color: 'var(--text-dim)', fontSize: 11, fontWeight: 500,
  padding: '4px 10px', borderRadius: 999, whiteSpace: 'nowrap',
  fontFamily: 'var(--font-sans)', textDecoration: 'none',
  display: 'inline-flex', alignItems: 'center',
};
