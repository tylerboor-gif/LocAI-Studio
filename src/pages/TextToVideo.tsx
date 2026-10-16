import {creativeMeta,type CreativeSpendCallback} from '../utils/creativeSpend';
import React, { useState, useRef, useEffect } from 'react';
import type { GenerationMode, HistoryEntry } from '../types';
import type { VideoResolution } from '../utils/api';
import { VIDEO_MODELS } from '../types';
import { XAI_VIDEO_LITE } from '../data/xaiVideoContracts';
import { estimateCost, getEstimatedWait, formatCost } from '../utils/costs';
import { generateTextToVideo, extendVideo } from '../utils/api';
import { LoadingOverlay } from '../components/LoadingOverlay';
import { GenerationShell } from '../components/GenerationShell';
import { ResultPanel } from '../components/ResultPanel';
import { MediaLightbox } from '../components/MediaLightbox';
import { FloatingCommandBar } from '../components/FloatingCommandBar';
import { TipsPanel } from '../components/TipsPanel';
import { DurationControl } from '../components/DurationControl';
import { Chip, DropdownChip , aspectGraphic } from '../components/Chip';
import { captureVideoFrame } from '../utils/videoFrame';
import { VoiceSlot } from '../components/VoiceSlot';

function proxiedVideoUrl(url: string): string {
  if (!url) return url;
  if (url.startsWith('https://vidgen.x.ai')) return url.replace('https://vidgen.x.ai', '/xai-cdn');
  return url;
}

interface Props {
  apiKey: string;
  onGenerated: (entry: HistoryEntry) => void;
  onSavePrompt: (text: string, mode: GenerationMode) => void;
  injectedPrompt: string;
  onPromptConsumed: () => void;
  onSpend?: CreativeSpendCallback;
  enqueueGeneration?: (job: { mode: string; label: string; run: () => Promise<void> }) => void;
  queueCounts?: Record<string, number>;
  onThumbnailCaptured?: (entryId: string, thumbJpeg: string, fullFrameJpeg: string) => void;
  onSendToCapture?: (videoUrl: string) => void;
}

type VideoResolutionType = '480p' | '720p' | '1080p';

const ASPECT_OPTIONS = [
  { value: '16:9', label: '16:9' }, { value: '9:16', label: '9:16' },
  { value: '1:1', label: '1:1' }, { value: '4:3', label: '4:3' },
  { value: '3:4', label: '3:4' }, { value: '21:9', label: '21:9' },
];

export function TextToVideoPage({
  apiKey, onGenerated, onSavePrompt,
  injectedPrompt, onPromptConsumed,
  onSpend, enqueueGeneration, queueCounts, onThumbnailCaptured, onSendToCapture,
}: Props) {
  const [prompt, setPrompt] = useState('');
  const [duration, setDuration] = useState(6);
  const [resolution, setResolution] = useState<VideoResolutionType>('480p');
  const [aspectRatio, setAspectRatio] = useState('16:9');
  const [model, setModel] = useState('grok-imagine-video-1.5');
  const isLite = model === XAI_VIDEO_LITE.model;
  // v4.10 D19 — optional, xAI-space only, default none. With none selected
  // generateTextToVideo omits reference_audios from the body entirely (D11) —
  // verified via mocked-fetch in Phase 8a that the pre-v4.10 request body is
  // reproduced byte-for-byte when this stays empty.
  const [voiceIds, setVoiceIds] = useState<string[]>([]);
  // Cleared on a switch AWAY from 1.5 so the chip's displayed count never
  // shows selections that would silently not be sent (the api.ts call above
  // already guards this at the wire level; this keeps the UI honest too).
  React.useEffect(() => {
    if (model !== 'grok-imagine-video-1.5' && voiceIds.length) setVoiceIds([]);
    if (model === XAI_VIDEO_LITE.model) setShowExtend(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [model]);
  const [result, setResult] = useState<string>('');
  const [loading, setLoading] = useState(false);
  const [loadingMessage, setLoadingMessage] = useState('Starting...');
  const [loadingProgress, setLoadingProgress] = useState(-1);
  const [msgKey, setMsgKey] = useState(0);
  const [error, setError] = useState('');
  const [lightboxUrl, setLightboxUrl] = useState<string>('');
  const [showExtend, setShowExtend] = useState(false);
  const [extendPrompt, setExtendPrompt] = useState('');
  const [extendDuration, setExtendDuration] = useState(6);
  const [extendLoading, setExtendLoading] = useState(false);
  const [extendError, setExtendError] = useState('');
  const [extendResult, setExtendResult] = useState('');
  const resultUrlRef = useRef<string>('');
  const abortRef = useRef<AbortController | null>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const entryIdRef = useRef<string>('');
  const frameCapturedRef = useRef<boolean>(false);
  const mode: GenerationMode = 'text-to-video';
  const cost = estimateCost(mode, duration, resolution, 1, model);

  useEffect(() => {
    if (injectedPrompt) { setPrompt(injectedPrompt); onPromptConsumed(); }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [injectedPrompt]);

  function handleCancel() { abortRef.current?.abort(); }

  // v2.0: submissions enter the global generation queue (FIFO, one at a time).
  // The page's loading/result UI activates when this job reaches the front.
  function handleSubmit() {
    const label = (prompt || '').trim().slice(0, 60) || 'text-to-video';
    if (enqueueGeneration) enqueueGeneration({ mode: 'text-to-video', label, run: runGeneration });
    else void runGeneration();
  }

  async function runGeneration() {
    if (!prompt.trim()) return;
    setError(''); setLoading(true);
    setLoadingMessage('Starting...'); setLoadingProgress(-1);
    abortRef.current = new AbortController();
    frameCapturedRef.current = false;
    try {
      let billedCost = (cost.low + cost.high) / 2;
      const outputUrl = await generateTextToVideo(
        apiKey, prompt.trim(), duration, resolution as VideoResolution, aspectRatio, model,
        (msg, pct) => { setLoadingMessage(msg); if (pct !== undefined) setLoadingProgress(pct); setMsgKey(k => k + 1); },
        abortRef.current.signal,
        // v4.10 — omitted from the wire body when empty (D11); see api.ts.
        model === 'grok-imagine-video-1.5' ? voiceIds : undefined,
        receipt => {
          const usd = receipt.usd ?? (receipt.confidence === 'estimated' ? receipt.estimatedUsd : undefined);
          if (usd != null && Number.isFinite(usd)) billedCost = usd; onSpend?.(usd ?? 0,creativeMeta(model,'text-to-video',receipt,'video'));
        },
      );
      setResult(outputUrl);
      resultUrlRef.current = outputUrl;
      setShowExtend(false); setExtendResult('');
      // Video is auto-downloaded centrally inside pollVideoJob (api.ts) — no duplicate here.
      const entryId = crypto.randomUUID();
      entryIdRef.current = entryId;
      onGenerated({
        id: entryId, mode, prompt,
        inputImageUrl: '', outputUrl, thumbnailUrl: await captureVideoFrame(outputUrl, 480, 0.8).catch(() => ''),
        duration, resolution, model,
        voiceIds: model === 'grok-imagine-video-1.5' && voiceIds.length ? voiceIds : undefined,
        timestamp: Date.now(), estimatedCost: billedCost,
      });
    } catch (e) {
      if (e instanceof DOMException && e.name === 'AbortError') setError('Generation cancelled.');
      else setError(e instanceof Error ? e.message : 'Something went wrong');
      if (!(e instanceof DOMException && e.name === 'AbortError')) throw e; // let the queue chip flash red
    } finally { setLoading(false); abortRef.current = null; }
  }

  async function handleExtendSubmit() {
    if (!resultUrlRef.current) return;
    setExtendError(''); setExtendLoading(true);
    try {
      let billedCost = extendDuration * 0.08;
      const extUrl = await extendVideo(
        apiKey, extendPrompt.trim() || 'continue the motion naturally',
        resultUrlRef.current, extendDuration,
        (msg, pct) => { setLoadingMessage(msg); if (pct !== undefined) setLoadingProgress(pct); setMsgKey(k => k + 1); },
        abortRef.current?.signal,
        receipt => {
          const usd = receipt.usd ?? (receipt.confidence === 'estimated' ? receipt.estimatedUsd : undefined);
          if (usd != null && Number.isFinite(usd)) billedCost = usd; onSpend?.(usd ?? 0,creativeMeta(model,'text-to-video',receipt,'video'));
        },
      );
      setExtendResult(extUrl);
      onGenerated({
        id: crypto.randomUUID(), mode: 'video-extend' as GenerationMode,
        prompt: extendPrompt.trim() || 'continue the motion naturally',
        inputImageUrl: '', inputVideoUrl: resultUrlRef.current,
        outputUrl: extUrl, thumbnailUrl: await captureVideoFrame(extUrl, 480, 0.8).catch(() => ''),
        duration: extendDuration, resolution, model: 'grok-imagine-video',
        timestamp: Date.now(), estimatedCost: billedCost,
        videoComposition: 'continue', videoContinuationOf: entryIdRef.current || undefined,
      });
      setShowExtend(false);
    } catch (e) {
      setExtendError(e instanceof Error ? e.message : 'Continuation failed');
    } finally { setExtendLoading(false); }
  }

  // Capture the last frame as a thumbnail for the history entry.
  function captureHandlers() {
    return {
      ref: videoRef,
      onLoadedData: (e: React.SyntheticEvent<HTMLVideoElement>) => {
        const v = e.currentTarget;
        if (frameCapturedRef.current) return;
        const doCapture = () => {
          if (frameCapturedRef.current) return;
          try {
            const thumbCanvas = document.createElement('canvas');
            const ts = Math.min(1, 320 / v.videoWidth);
            thumbCanvas.width = Math.round(v.videoWidth * ts);
            thumbCanvas.height = Math.round(v.videoHeight * ts);
            const tctx = thumbCanvas.getContext('2d');
            const fullCanvas = document.createElement('canvas');
            const fs = Math.min(1, 640 / v.videoWidth);
            fullCanvas.width = Math.round(v.videoWidth * fs);
            fullCanvas.height = Math.round(v.videoHeight * fs);
            const fctx = fullCanvas.getContext('2d');
            if (tctx && fctx) {
              tctx.drawImage(v, 0, 0, thumbCanvas.width, thumbCanvas.height);
              fctx.drawImage(v, 0, 0, fullCanvas.width, fullCanvas.height);
              const thumb = thumbCanvas.toDataURL('image/jpeg', 0.75);
              const full = fullCanvas.toDataURL('image/jpeg', 0.8);
              if (thumb.length > 500 && entryIdRef.current) {
                frameCapturedRef.current = true;
                onThumbnailCaptured?.(entryIdRef.current, thumb, full);
                v.currentTime = 0;
              }
            }
          } catch { /* CORS taint */ }
        };
        const onSeeked = () => { doCapture(); v.removeEventListener('seeked', onSeeked); };
        v.addEventListener('seeked', onSeeked);
        try { v.currentTime = Math.max(0, (v.duration || 1) - 0.1); } catch { doCapture(); }
      },
      onEnded: (e: React.SyntheticEvent<HTMLVideoElement>) => { e.currentTarget.pause(); },
    };
  }

  const selectedModel = VIDEO_MODELS.find(m => m.id === model);

  const resultActions = result ? (
    <>
      {!isLite && (<button onClick={() => { setShowExtend(s => !s); setExtendError(''); }} title="Continue through the dedicated extension endpoint"
        style={actionBtnStyle}>↗ Continue</button>)}
      <button onClick={() => setLightboxUrl(proxiedVideoUrl(result))} title="View fullscreen" style={actionBtnStyle}>⛶</button>
      <a href={result} download={`grok-video-${Date.now()}.mp4`} style={actionBtnStyle}>↓</a>
      {onSendToCapture && resultUrlRef.current && (
        <button onClick={() => onSendToCapture(proxiedVideoUrl(resultUrlRef.current))}
          title="Open in Capture to scrub any frame" style={actionBtnStyle}>▶◼ Capture</button>
      )}
      {lightboxUrl && <MediaLightbox src={lightboxUrl} isVideo caption={prompt} onClose={() => setLightboxUrl('')} />}
    </>
  ) : null;

  const resultPanel = (
    <ResultPanel
    /* v5.0.6 — content-shaped, extrapolated from the v5.0.4 pilot on
       Image -> Image and Multi-Image Edit. An empty result pane is a container
       for absence: it should say what to do and get out of the way. The filled
       state is untouched and still governed by `minHeight`. */
    emptyHeight={132}
      loading={loading}
      hasResults={!!result}
      label={result ? `Result · ${duration}s ${resolution} · ${selectedModel?.label ?? model}` : 'Result'}
      emptyIcon="▶"
      emptyTitle="Your video will appear here"
      emptyHint="Describe a scene below and generate — no source image needed"
      actions={resultActions}
      minHeight={280}
    >
      {result && (
        <div>
          <video
            src={proxiedVideoUrl(result)}
            controls autoPlay draggable
            onDragStart={e => { e.dataTransfer.setData('text/plain', result); e.dataTransfer.effectAllowed = 'copy'; }}
            style={{ display: 'block', width: '100%', maxHeight: '65vh', background: '#000' }}
            {...captureHandlers()}
          />
          <div style={{ padding: '10px 16px', fontSize: 11, color: 'var(--text-dimmer)' }}>
            The clip is archived locally. Continue can reuse the archived bytes after the provider URL expires.
            {(model === 'grok-imagine-video-1.5' || isLite) && ' · 🔊 Native audio included.'}
          </div>

          {showExtend && !isLite && (
            <div style={{ padding: 16, borderTop: '0.5px solid var(--border)', background: 'var(--bg)' }}>
              <div style={{ fontSize: 11, fontWeight: 600, marginBottom: 8 }}>Continue this video</div>
              {extendError && <div className="error-banner" style={{ marginBottom: 8 }}>⚠ {extendError}</div>}
              {extendResult && (
                <div style={{ marginBottom: 12 }}>
                  <video src={proxiedVideoUrl(extendResult)} controls autoPlay style={{ width: '100%', borderRadius: 12, background: '#000' }} />
                  <div style={{ fontSize: 11, color: 'var(--text-dimmer)', marginTop: 4 }}>Continued clip archived and saved.</div>
                </div>
              )}
              <textarea value={extendPrompt} onChange={e => setExtendPrompt(e.target.value)}
                placeholder="What happens next (optional)" rows={2} style={{ marginBottom: 10 }} />
              <div style={{ fontSize: 11, color: 'var(--text-dimmer)', marginBottom: 6 }}>Added duration · {extendDuration}s</div>
              <input type="range" min={2} max={10} value={extendDuration}
                onChange={e => setExtendDuration(Number(e.target.value))} style={{ marginBottom: 10, width: '100%' }} />
              <div style={{ fontSize: 11, color: 'var(--text-dimmer)', marginBottom: 10 }}>
                💡 Requires grok-imagine-video (not 1.5). Est. {formatCost(extendDuration * 0.08)}.
              </div>
              <button className="btn btn-primary" style={{ width: '100%' }} disabled={extendLoading} onClick={handleExtendSubmit}>
                {extendLoading ? 'Continuing…' : '↗ Continue Video'}
              </button>
            </div>
          )}
        </div>
      )}
    </ResultPanel>
  );

  const chips = (
    <>
      <DropdownChip
        label={selectedModel?.label ?? 'Model'} icon="▶" title="v1.5 includes native audio. The classic model powers the dedicated Continue endpoint."
        value={model} onChange={setModel}
        options={VIDEO_MODELS.map(m => ({ value: m.id, label: m.label, sublabel: m.description }))}
      />
      {isLite && <Chip small title={XAI_VIDEO_LITE.note}>Lite · basic only · 1–15s · no reference controls</Chip>}
      {model === 'grok-imagine-video-1.5' && (
        <VoiceSlot apiKey={apiKey} selectedIds={voiceIds} onChange={setVoiceIds} onSpend={onSpend} />
      )}
      <DurationControl value={duration} onChange={setDuration} min={1} max={15} />
      {!isLite && (
      <DropdownChip
        label={ASPECT_OPTIONS.find(a => a.value === aspectRatio)?.label ?? aspectRatio} title="Aspect ratio of the output video. Default is 16:9."
        value={aspectRatio} onChange={setAspectRatio} options={ASPECT_OPTIONS.map(o => ({ ...o, graphic: aspectGraphic(o.value) }))}
        icon={aspectGraphic(aspectRatio)}
      />
      )}
      <DropdownChip
        label={resolution} title="1K is faster and smaller; higher is sharper but costs more per second."
        value={resolution} onChange={v => setResolution(v as VideoResolutionType)}
        options={[
          { value: '480p', label: '480p' },
          { value: '720p', label: '720p' },
          { value: '1080p', label: isLite ? '1080p · upscaled from 720p' : '1080p' },
        ]}
      />
      {error && <Chip small>⚠ {error.length > 40 ? error.slice(0, 40) + '…' : error}</Chip>}
    </>
  );

  return (
    <GenerationShell
      loading={loading && (
        <LoadingOverlay
          key={msgKey}
          message={loadingMessage}
          progress={loadingProgress}
          estimatedWait={getEstimatedWait(mode, duration, resolution)}
          mode={mode}
          onCancel={handleCancel}
        />
      )}
        header={{ icon: '▶', label: 'Text → Video' }}
        tips={<TipsPanel mode="text-to-video" />}
        result={resultPanel}
        commandBar={
          <FloatingCommandBar
            prompt={prompt}
            onPromptChange={setPrompt}
            onSubmit={handleSubmit}
            submitDisabled={!prompt.trim() || loading}
            submitLoading={loading}
            submitLabel={loading ? 'Generating' : 'Generate'}
            placeholder="Describe the scene and motion — e.g. 'slow crane up over a neon city at night, rain, cinematic'"
            chips={chips}
            costHint={`≈ ${formatCost(cost.low)} · ${getEstimatedWait(mode, duration, resolution)}`}
            onSavePrompt={() => onSavePrompt(prompt, mode)}
            errorText={error}
            queuedCount={queueCounts?.['text-to-video'] ?? 0}
          />
        }
      />
  );
}

const actionBtnStyle: React.CSSProperties = {
  background: 'var(--bg3)', border: 'none', cursor: 'pointer',
  color: 'var(--text-dim)', fontSize: 11, fontWeight: 500,
  padding: '4px 10px', borderRadius: 999, whiteSpace: 'nowrap',
  fontFamily: 'var(--font-sans)', textDecoration: 'none',
  display: 'inline-flex', alignItems: 'center',
};
