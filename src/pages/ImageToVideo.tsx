import {creativeMeta,type CreativeSpendCallback} from '../utils/creativeSpend';
import React, { useState, useRef, useEffect } from 'react';
import type { GenerationMode, HistoryEntry } from '../types';
import type { VideoResolution } from '../utils/api';
import { VIDEO_MODELS } from '../types';
import { Chip } from '../components/Chip';
import { XAI_VIDEO_LITE } from '../data/xaiVideoContracts';
import { estimateCost, getEstimatedWait, formatCost } from '../utils/costs';
import { generateVideo, extendVideo } from '../utils/api';
import { LoadingOverlay } from '../components/LoadingOverlay';
import { GenerationShell } from '../components/GenerationShell';
import { TipsPanel } from '../components/TipsPanel';
import { SourcePanel } from '../components/SourcePanel';
import { ResultPanel } from '../components/ResultPanel';
import { MediaLightbox } from '../components/MediaLightbox';
import { FloatingCommandBar } from '../components/FloatingCommandBar';
import { DurationControl } from '../components/DurationControl';
import { DropdownChip } from '../components/Chip';
import { VoiceSlot } from '../components/VoiceSlot';
import { captureVideoFrame } from '../utils/videoFrame';
import { ReferencePicker } from '../components/ReferencePicker';

function dataUriToFile(dataUri: string, filename: string): File {
  const [header, b64] = dataUri.split(',');
  const mime = header.match(/:(.*?);/)?.[1] ?? 'image/jpeg';
  const binary = atob(b64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return new File([bytes], filename, { type: mime });
}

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
  injectedImageUri?: string;
  onImageConsumed?: () => void;
  onSpend?: CreativeSpendCallback;
  enqueueGeneration?: (job: { mode: string; label: string; run: () => Promise<void> }) => void;
  queueCounts?: Record<string, number>;
  onThumbnailCaptured?: (entryId: string, thumbJpeg: string, fullFrameJpeg: string) => void;
  onSendToCapture?: (videoUrl: string) => void;
}

type VideoResolutionType = '480p' | '720p' | '1080p';

export function ImageToVideoPage({
  apiKey, onGenerated, onSavePrompt,
  injectedPrompt, onPromptConsumed,
  injectedImageUri, onImageConsumed,
  onSpend, enqueueGeneration, queueCounts,
  onThumbnailCaptured, onSendToCapture,
}: Props) {
  const [prompt, setPrompt] = useState('');
  const [imageFile, setImageFile] = useState<File | null>(null);
  const [imagePreview, setImagePreview] = useState<string>('');
  const [duration, setDuration] = useState(6);
  const [resolution, setResolution] = useState<VideoResolutionType>('480p');
  const [model, setModel] = useState('grok-imagine-video-1.5');
  const isLite = model === XAI_VIDEO_LITE.model;
  // v4.10 D19 — same optional, xAI-space-only, default-none voice slot as
  // TextToVideo.tsx; see that page's identical comment for the full rationale.
  const [voiceIds, setVoiceIds] = useState<string[]>([]);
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
  const consumedImageRef = useRef<string>('');
  const mode: GenerationMode = 'image-to-video';
  const cost = estimateCost(mode, duration, resolution, 1, model, undefined, undefined, 1);

  // Consume injected prompt
  useEffect(() => {
    if (injectedPrompt) { setPrompt(injectedPrompt); onPromptConsumed(); }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [injectedPrompt]);

  // Consume injected image
  useEffect(() => {
    if (!injectedImageUri) { consumedImageRef.current = ''; return; } // reset so the SAME image can be re-injected later (gallery redo, repeat send-to)
    if (consumedImageRef.current === injectedImageUri) return;
    consumedImageRef.current = injectedImageUri;
    setImagePreview(injectedImageUri);
    try { setImageFile(dataUriToFile(injectedImageUri, 'injected.jpg')); }
    catch (err) { console.error('[I2V] dataUriToFile FAILED:', err); }
    setResult('');
    setTimeout(() => onImageConsumed?.(), 0);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [injectedImageUri]);

  function handleFile(file: File) {
    setImageFile(file);
    const reader = new FileReader();
    reader.onload = e => setImagePreview(e.target?.result as string);
    reader.readAsDataURL(file);
  }
  function handleDataUri(uri: string) {
    setImagePreview(uri);
    try { setImageFile(dataUriToFile(uri, 'dropped.png')); } catch { /* malformed */ }
  }
  function handleClearSource() { setImageFile(null); setImagePreview(''); setResult(''); }
  function handleCancel() { abortRef.current?.abort(); }

  // v2.0: submissions enter the global generation queue (FIFO, one at a time).
  // The page's loading/result UI activates when this job reaches the front.
  function handleSubmit() {
    const label = (prompt || '').trim().slice(0, 60) || 'image-to-video';
    if (enqueueGeneration) enqueueGeneration({ mode: 'image-to-video', label, run: runGeneration });
    else void runGeneration();
  }

  async function runGeneration() {
    if (!imageFile) return;
    setError(''); setLoading(true);
    setLoadingMessage('Starting...'); setLoadingProgress(-1);
    abortRef.current = new AbortController();
    frameCapturedRef.current = false;
    try {
      let billedCost = (cost.low + cost.high) / 2;
      const outputUrl = await generateVideo(
        apiKey, prompt.trim() || 'animate this image', imageFile, duration, resolution as VideoResolution, model,
        (msg, pct) => { setLoadingMessage(msg); if (pct !== undefined) setLoadingProgress(pct); setMsgKey(k => k + 1); },
        abortRef.current.signal,
        model === 'grok-imagine-video-1.5' ? voiceIds : undefined,
        receipt => {
          const usd = receipt.usd ?? (receipt.confidence === 'estimated' ? receipt.estimatedUsd : undefined);
          if (usd != null && Number.isFinite(usd)) billedCost = usd; onSpend?.(usd ?? 0,creativeMeta(model,'image-to-video',receipt,'video'));
        },
      );
      setResult(outputUrl);
      resultUrlRef.current = outputUrl;
      setShowExtend(false); setExtendResult('');
      // NOTE: the video is auto-downloaded centrally inside pollVideoJob (api.ts) on
      // completion. Do NOT download again here — that caused the persistent double
      // download.
      const entryId = crypto.randomUUID();
      entryIdRef.current = entryId;
      onGenerated({
        id: entryId, mode, prompt,
        inputImageUrl: imagePreview, outputUrl, thumbnailUrl: await captureVideoFrame(outputUrl, 480, 0.8).catch(() => ''),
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
          if (usd != null && Number.isFinite(usd)) billedCost = usd; onSpend?.(usd ?? 0,creativeMeta(model,'image-to-video',receipt,'video'));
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

  // Thumbnail capture handler (last-frame freeze) — attached to the result video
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
      onEnded: (e: React.SyntheticEvent<HTMLVideoElement>) => {
        const v = e.currentTarget; v.pause();
        try {
          if (!frameCapturedRef.current) {
            const canvas = document.createElement('canvas');
            const scale = Math.min(1, 320 / v.videoWidth);
            canvas.width = Math.round(v.videoWidth * scale);
            canvas.height = Math.round(v.videoHeight * scale);
            const ctx = canvas.getContext('2d');
            if (ctx) {
              ctx.drawImage(v, 0, 0, canvas.width, canvas.height);
              const jpeg = canvas.toDataURL('image/jpeg', 0.75);
              if (jpeg.length > 500 && entryIdRef.current) {
                frameCapturedRef.current = true;
                onThumbnailCaptured?.(entryIdRef.current, jpeg, jpeg);
              }
            }
          }
        } catch { /* taint */ }
      },
    };
  }

  const selectedModel = VIDEO_MODELS.find(m => m.id === model);

  // ── Source ────────────────────────────────────────────────────
  const sources = (
    <>
    {/* v3.9.4: pull the source from a Gallery collection. The archive is
        the fastest place to find the image you mean. */}
    <div style={{ marginBottom: 8 }}>
      <ReferencePicker label="Source from collection" onPick={handleDataUri} />
    </div>
    <SourcePanel
      label="Source image"
      meta={imageFile?.name}
      previewUrl={imagePreview}
      onFile={handleFile}
      onDataUri={handleDataUri}
      onClear={handleClearSource}
      height={300}
      placeholder="Drop an image to animate"
    />
    </>
  );

  // ── Result ────────────────────────────────────────────────────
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
      emptyHint={imagePreview ? 'Add a motion prompt below and generate' : 'Add a source image first'}
      actions={resultActions}
      minHeight={280}
    >
      {result && (
        <div>
          <video
            src={proxiedVideoUrl(result)}
            controls autoPlay
            draggable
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
                  <div style={{ fontSize: 11, color: 'var(--text-dimmer)', marginTop: 4 }}>
                    Continued clip archived and saved.
                  </div>
                </div>
              )}
              <textarea value={extendPrompt} onChange={e => setExtendPrompt(e.target.value)}
                placeholder="What happens next (optional)" rows={2} style={{ marginBottom: 10 }} />
              <div style={{ fontSize: 11, color: 'var(--text-dimmer)', marginBottom: 6 }}>
                Added duration · {extendDuration}s
              </div>
              <input type="range" min={2} max={10} value={extendDuration}
                onChange={e => setExtendDuration(Number(e.target.value))} style={{ marginBottom: 10, width: '100%' }} />
              <div style={{ fontSize: 11, color: 'var(--text-dimmer)', marginBottom: 10 }}>
                💡 Requires grok-imagine-video (not 1.5). Est. {formatCost(extendDuration * 0.08)}.
              </div>
              <button className="btn btn-primary" style={{ width: '100%' }}
                disabled={extendLoading} onClick={handleExtendSubmit}>
                {extendLoading ? 'Continuing…' : '↗ Continue Video'}
              </button>
            </div>
          )}
        </div>
      )}
    </ResultPanel>
  );

  // ── Chips ─────────────────────────────────────────────────────
  const chips = (
    <>
      <DropdownChip
        label={selectedModel?.label ?? 'Model'} icon="▶" title="v1.5 includes native audio. The classic model powers Continue and video edit workflows."
        value={model} onChange={setModel}
        options={VIDEO_MODELS.map(m => ({ value: m.id, label: m.label, sublabel: m.description }))}
      />
      {isLite && <Chip small title={XAI_VIDEO_LITE.note}>Lite · basic only · 1–15s · no reference controls</Chip>}
      {model === 'grok-imagine-video-1.5' && (
        <VoiceSlot apiKey={apiKey} selectedIds={voiceIds} onChange={setVoiceIds} onSpend={onSpend} />
      )}
      <DurationControl value={duration} onChange={setDuration} min={1} max={15} />
      <DropdownChip
        label={resolution} title="1K is faster and smaller; 2K is sharper but costs more."
        value={resolution} onChange={v => setResolution(v as VideoResolutionType)}
        options={[
          { value: '480p', label: '480p' },
          { value: '720p', label: '720p' },
          { value: '1080p', label: isLite ? '1080p · upscaled from 720p' : '1080p' },
        ]}
      />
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
        header={{ icon: '▶', label: 'Image → Video' }}
        tips={<TipsPanel mode="image-to-video" />}
        sources={sources}
        result={resultPanel}
        commandBar={
          <FloatingCommandBar
            prompt={prompt}
            onPromptChange={setPrompt}
            onSubmit={handleSubmit}
            errorText={error}
            queuedCount={queueCounts?.['image-to-video'] ?? 0}
            submitDisabled={!imageFile || loading}
            submitLoading={loading}
            submitLabel={loading ? 'Generating' : 'Animate'}
            placeholder={imagePreview ? "Describe the motion — e.g. 'slow camera pull back, leaves blowing'" : "Add a source image above first"}
            chips={chips}
            costHint={`≈ ${formatCost(cost.low)} · ${getEstimatedWait(mode, duration, resolution)}`}
            onSavePrompt={() => onSavePrompt(prompt, mode)}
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
