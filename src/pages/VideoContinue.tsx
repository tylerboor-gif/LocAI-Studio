import { inspectVideoSource, type VideoSourceInfo } from '../utils/videoSource';
import React, { useEffect, useRef, useState } from 'react';
import type { GenerationMode, HistoryEntry } from '../types';
import { extendVideo } from '../utils/api';
import { estimateCost, formatCost, getEstimatedWait } from '../utils/costs';
import { captureVideoFrame } from '../utils/videoFrame';
import { GenerationShell } from '../components/GenerationShell';
import { LoadingOverlay } from '../components/LoadingOverlay';
import { SourcePanel } from '../components/SourcePanel';
import { ResultPanel } from '../components/ResultPanel';
import { FloatingCommandBar } from '../components/FloatingCommandBar';
import { Chip } from '../components/Chip';
import { MediaLightbox } from '../components/MediaLightbox';
import { TipsPanel } from '../components/TipsPanel';

function proxiedVideoUrl(url: string): string {
  return url.startsWith('https://vidgen.x.ai') ? url.replace('https://vidgen.x.ai', '/xai-cdn') : url;
}

function generationTimestamp(): number {
  return Date.now();
}

function blobToDataUri(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error('Could not read the source video.'));
    reader.readAsDataURL(blob);
  });
}

async function providerVideoInput(source: string, signal: AbortSignal): Promise<string> {
  if (source.startsWith('data:video')) return source;
  if (/^https?:\/\//.test(source) && !source.startsWith('https://vidgen.x.ai')) return source;
  if (source.startsWith('https://vidgen.x.ai')) return source;
  const response = await fetch(source, { signal });
  if (!response.ok) throw new Error(`Could not read the archived source video (${response.status}).`);
  const blob = await response.blob();
  if (!blob.type.startsWith('video/')) throw new Error('The selected archive item is not a video.');
  return blobToDataUri(blob);
}

interface Props {
  apiKey: string;
  onGenerated: (entry: HistoryEntry) => void;
  onSavePrompt: (text: string, mode: GenerationMode) => void;
  onSpend?: (amount: number) => void;
  enqueueGeneration?: (job: { mode: string; label: string; run: () => Promise<void> }) => void;
  queueCounts?: Record<string, number>;
  injectedPrompt?: string;
  onPromptConsumed?: () => void;
  injectedVideoUrl?: string;
  injectedSourceEntryId?: string;
  onVideoConsumed?: () => void;
  onSendToCapture?: (videoUrl: string) => void;
}

export function VideoContinuePage({
  apiKey, onGenerated, onSavePrompt, onSpend, enqueueGeneration, queueCounts,
  injectedPrompt = '', onPromptConsumed, injectedVideoUrl = '', injectedSourceEntryId = '',
  onVideoConsumed, onSendToCapture,
}: Props) {
  const [sourceUrl, setSourceUrl] = useState('');
  const [sourceName, setSourceName] = useState('');
  const [sourceEntryId, setSourceEntryId] = useState('');
  const [prompt, setPrompt] = useState('');
  const [sourceInfo, setSourceInfo] = useState<VideoSourceInfo | null>(null);
  const [duration, setDuration] = useState(6);
  const [result, setResult] = useState('');
  const [resultEntryId, setResultEntryId] = useState('');
  const [loading, setLoading] = useState(false);
  const [loadingMessage, setLoadingMessage] = useState('Preparing source…');
  const [loadingProgress, setLoadingProgress] = useState(-1);
  const [messageKey, setMessageKey] = useState(0);
  const [error, setError] = useState('');
  const [lightbox, setLightbox] = useState('');
  const abortRef = useRef<AbortController | null>(null);
  const consumedVideo = useRef('');
  const consumedPrompt = useRef('');
  const cost = estimateCost('video-extend', duration, sourceInfo?.outputResolution ?? '720p', 1, 'grok-imagine-video');

  useEffect(() => {
    let cancelled = false; setSourceInfo(null);
    if (sourceUrl) void inspectVideoSource(sourceUrl).then(info => { if (!cancelled) setSourceInfo(info); }, e => { if (!cancelled) setError(String(e.message ?? e)); });
    return () => { cancelled = true; };
  }, [sourceUrl]);
  useEffect(() => {
    if (!injectedVideoUrl || consumedVideo.current === injectedVideoUrl) return;
    consumedVideo.current = injectedVideoUrl;
    setSourceUrl(injectedVideoUrl);
    setSourceName(injectedSourceEntryId ? 'Gallery clip' : 'Generated clip');
    setSourceEntryId(injectedSourceEntryId);
    setResult(''); setResultEntryId(''); setError('');
    queueMicrotask(() => onVideoConsumed?.());
  }, [injectedVideoUrl, injectedSourceEntryId, onVideoConsumed]);

  useEffect(() => {
    if (!injectedPrompt || consumedPrompt.current === injectedPrompt) return;
    consumedPrompt.current = injectedPrompt;
    setPrompt(injectedPrompt);
    queueMicrotask(() => onPromptConsumed?.());
  }, [injectedPrompt, onPromptConsumed]);

  function chooseFile(file: File) {
    if (!file.type.startsWith('video/')) { setError('Choose a video file.'); return; }
    const reader = new FileReader();
    reader.onload = () => {
      setSourceUrl(String(reader.result)); setSourceName(file.name); setSourceEntryId('');
      setResult(''); setResultEntryId(''); setError('');
    };
    reader.onerror = () => setError('Could not read that video file.');
    reader.readAsDataURL(file);
  }

  function submit() {
    if (!sourceUrl || loading) return;
    const label = prompt.trim().slice(0, 60) || 'continue video';
    if (enqueueGeneration) enqueueGeneration({ mode: 'video-extend', label, run: runGeneration });
    else void runGeneration();
  }

  async function runGeneration() {
    if (!sourceUrl) return;
    setError(''); setLoading(true); setLoadingProgress(-1); setLoadingMessage('Preparing source…');
    const controller = new AbortController();
    abortRef.current = controller;
    try {
      const inspected = await inspectVideoSource(sourceUrl);
      if (inspected.duration < 2 || inspected.duration > 15) throw new Error('Source clip must be 2–15 seconds.');
      const wireSource = await providerVideoInput(sourceUrl, controller.signal);
      let billedCost = cost.high;
      const outputUrl = await extendVideo(
        apiKey, prompt, wireSource, duration,
        (message, progress) => {
          setLoadingMessage(message);
          if (progress != null) setLoadingProgress(progress);
          setMessageKey(key => key + 1);
        },
        controller.signal,
        receipt => {
          const usd = receipt.usd ?? (receipt.confidence === 'estimated' ? receipt.estimatedUsd : undefined);
          if (usd != null && Number.isFinite(usd)) { billedCost = usd; onSpend?.(usd); }
        },
      );
      const id = crypto.randomUUID();
      setResult(outputUrl); setResultEntryId(id);
      onGenerated({
        id, provider: 'xai', mode: 'video-extend',
        prompt: prompt.trim() || 'continue the motion naturally',
        inputImageUrl: '', inputVideoUrl: sourceUrl,
        outputUrl, thumbnailUrl: await captureVideoFrame(outputUrl, 480, 0.8).catch(() => ''),
        duration, resolution: inspected.outputResolution, aspectRatio: inspected.aspectRatio, model: 'grok-imagine-video',
        timestamp: generationTimestamp(), estimatedCost: billedCost,
        settings: JSON.stringify({source:inspected,extensionSeconds:duration,outputResolution:inspected.outputResolution}),
        videoComposition: 'continue', videoContinuationOf: sourceEntryId || undefined,
      });
    } catch (caught) {
      if (caught instanceof DOMException && caught.name === 'AbortError') setError('Continuation cancelled.');
      else setError(caught instanceof Error ? caught.message : 'Video continuation failed.');
      if (!(caught instanceof DOMException && caught.name === 'AbortError')) throw caught;
    } finally {
      setLoading(false);
      if (abortRef.current === controller) abortRef.current = null;
    }
  }

  const sources = (
    <>
      <div className="pane-glass" style={{ padding: '9px 12px', borderRadius: 12, fontSize: 11, color: 'var(--text-dim)', lineHeight: 1.55 }}>
        <strong>Continue</strong> appends motion to the whole source clip through xAI’s extension endpoint.
        <strong> Bridge</strong> belongs in Video Composer and connects two pinned still frames.
      </div>
      <SourcePanel label="Clip to continue" meta={sourceName || undefined} previewUrl={sourceUrl || undefined}
        previewType="video" accept="video/*" onFile={chooseFile}
        onClear={sourceUrl ? () => { setSourceUrl(''); setSourceName(''); setSourceEntryId(''); setResult(''); } : undefined}
        height={300} placeholder="Drop a 2–15 second MP4, or choose Continue from Gallery" />
    </>
  );

  const resultPanel = (
    <ResultPanel emptyHeight={132} loading={loading} loadingMsg={loadingMessage} loadingPct={loadingProgress}
      hasResults={!!result} label={result ? 'Continued clip' : 'Result'} emptyIcon="↗"
      emptyTitle="The continued clip will appear here" emptyHint={sourceUrl ? 'Describe what happens next below' : 'Add a source clip first'}
      actions={result ? <>
        <button style={actionBtnStyle} onClick={() => setLightbox(proxiedVideoUrl(result))}>⛶ View</button>
        <button style={actionBtnStyle} onClick={() => { setSourceUrl(result); setSourceName('Previous continuation'); setSourceEntryId(resultEntryId); setResult(''); }}>↗ Continue again</button>
        {onSendToCapture && <button style={actionBtnStyle} onClick={() => onSendToCapture(result)}>▶◼ Capture frame</button>}
        <a style={actionBtnStyle} href={proxiedVideoUrl(result)} download="locai-continued-video.mp4">↓ Save</a>
        {lightbox && <MediaLightbox src={lightbox} isVideo caption={prompt} onClose={() => setLightbox('')} />}
      </> : null} minHeight={280}>
      {result && <video src={proxiedVideoUrl(result)} controls autoPlay playsInline style={{ display: 'block', width: '100%', maxHeight: '65vh', background: '#000' }} />}
    </ResultPanel>
  );

  return <GenerationShell
    loading={loading && <LoadingOverlay key={messageKey} message={loadingMessage} progress={loadingProgress}
      estimatedWait={getEstimatedWait('video-extend', duration, '720p')} mode="video-extend"
      onCancel={() => abortRef.current?.abort()} />}
    header={{ icon: '↗', label: 'Continue Video' }} tips={<TipsPanel mode="video-extend" />}
    sources={sources} result={resultPanel}
    commandBar={<FloatingCommandBar prompt={prompt} onPromptChange={setPrompt} onSubmit={submit}
      errorText={error} queuedCount={queueCounts?.['video-extend'] ?? 0}
      submitDisabled={!sourceUrl || loading} submitLoading={loading}
      submitLabel={loading ? 'Continuing' : 'Continue'} placeholder="What happens next? Optional — natural continuation is the default"
      chips={<>
        <Chip small>Dedicated extension endpoint</Chip>
        <label style={{ display: 'inline-flex', alignItems: 'center', gap: 7, fontSize: 11, color: 'var(--text-dim)' }}>
          +{duration}s <input aria-label="Continuation duration" type="range" min={2} max={10} value={duration}
            onChange={event => setDuration(Number(event.target.value))} />
        </label>
        <Chip small>{sourceInfo ? `Source: ${sourceInfo.resolution} · ${sourceInfo.aspectRatio} · ${sourceInfo.duration.toFixed(1)}s → Output: ${sourceInfo.outputResolution} · ${sourceInfo.aspectRatio}` : 'Inspecting source…'}</Chip>
      </>}
      costHint={`≈ ${formatCost(cost.high)}`} onSavePrompt={() => onSavePrompt(prompt, 'video-extend')}
      />}
  />;
}

const actionBtnStyle: React.CSSProperties = {
  background: 'var(--bg3)', border: 'none', cursor: 'pointer', color: 'var(--text-dim)',
  fontSize: 11, fontWeight: 500, padding: '4px 10px', borderRadius: 999,
  whiteSpace: 'nowrap', fontFamily: 'var(--font-sans)', textDecoration: 'none',
  display: 'inline-flex', alignItems: 'center',
};
