import { inspectVideoSource, localVideoDataUri, type VideoSourceInfo } from '../utils/videoSource';
import React, { useState, useRef, useEffect } from 'react';
import type { GenerationMode, HistoryEntry } from '../types';
import { editVideo } from '../utils/api';
import { LoadingOverlay } from '../components/LoadingOverlay';
import { GenerationShell } from '../components/GenerationShell';
import { TipsPanel } from '../components/TipsPanel';
import { SourcePanel } from '../components/SourcePanel';
import { ResultPanel } from '../components/ResultPanel';
import { MediaLightbox } from '../components/MediaLightbox';
import { FloatingCommandBar } from '../components/FloatingCommandBar';
import { Chip } from '../components/Chip';
import { estimateCost, formatCost } from '../utils/costs';
import { captureVideoFrame } from '../utils/videoFrame';

function proxiedVideoUrl(url: string): string {
  return url.startsWith('https://vidgen.x.ai') ? url.replace('https://vidgen.x.ai', '/xai-cdn') : url;
}

interface Props {
  apiKey: string;
  onGenerated: (entry: HistoryEntry) => void;
  onSavePrompt: (text: string, mode: GenerationMode) => void;
  injectedPrompt: string;
  onPromptConsumed: () => void;
  injectedVideoUrl?: string;
  onVideoConsumed?: () => void;
  onSpend?: (amount: number) => void;
  enqueueGeneration?: (job: { mode: string; label: string; run: () => Promise<void> }) => void;
  queueCounts?: Record<string, number>;
}

export function VideoEditPage({
  apiKey, onGenerated, onSavePrompt,
  injectedPrompt, onPromptConsumed,
  injectedVideoUrl, onVideoConsumed,
  onSpend, enqueueGeneration, queueCounts,
}: Props) {
  const [prompt, setPrompt] = useState('');
  const [sourceInfo, setSourceInfo] = useState<VideoSourceInfo | null>(null);
  const [sourceUrl, setSourceUrl] = useState<string>('');
  const [sourceLabel, setSourceLabel] = useState<string>('');
  const [result, setResult] = useState<string>('');
  const [loading, setLoading] = useState(false);
  const [loadingMsg, setLoadingMsg] = useState('');
  const [loadingPct, setLoadingPct] = useState(-1);
  const [msgKey, setMsgKey] = useState(0);
  const [error, setError] = useState('');
  const [lightboxUrl, setLightboxUrl] = useState<string>('');
  const abortRef = useRef<AbortController | null>(null);
  const consumedPromptRef = useRef('');
  const consumedVideoRef = useRef('');
  const estimatedCost = sourceInfo ? estimateCost('video-edit', sourceInfo.duration, sourceInfo.outputResolution, 1, 'grok-imagine-video').high : undefined;

  useEffect(() => {
    let cancelled = false; setSourceInfo(null);
    if (sourceUrl) void inspectVideoSource(sourceUrl).then(info => { if (!cancelled) setSourceInfo(info); }, e => { if (!cancelled) setError(String(e.message ?? e)); });
    return () => { cancelled = true; };
  }, [sourceUrl]);
  useEffect(() => {
    if (!injectedPrompt) return;
    if (consumedPromptRef.current === injectedPrompt) return;
    consumedPromptRef.current = injectedPrompt;
    setPrompt(injectedPrompt);
    setTimeout(() => onPromptConsumed(), 0);
  }, [injectedPrompt, onPromptConsumed]);

  useEffect(() => {
    if (!injectedVideoUrl) return;
    if (consumedVideoRef.current === injectedVideoUrl) return;
    consumedVideoRef.current = injectedVideoUrl;
    setSourceUrl(injectedVideoUrl);
    setSourceLabel('Injected from history/result');
    onVideoConsumed?.();
  }, [injectedVideoUrl, onVideoConsumed]);

  // v2.0: submissions enter the global generation queue (FIFO, one at a time).
  // The page's loading/result UI activates when this job reaches the front.
  function handleSubmit() {
    const label = (prompt || '').trim().slice(0, 60) || 'video-edit';
    if (enqueueGeneration) enqueueGeneration({ mode: 'video-edit', label, run: runGeneration });
    else void runGeneration();
  }

  async function runGeneration() {
    if (!sourceUrl || !prompt.trim()) return;
    setError(''); setLoading(true);
    setLoadingMsg('Submitting video edit…'); setLoadingPct(-1);
    abortRef.current = new AbortController();
    try {
      const inspected = await inspectVideoSource(sourceUrl);
      if (inspected.duration < 0 || inspected.duration > 8.7) throw new Error('Source clip must be no longer than 8.7 seconds.');
      let billedCost = estimateCost('video-edit', inspected.duration, inspected.outputResolution, 1, 'grok-imagine-video').high;
      let confidence = 'estimated';
      const wireSource = sourceUrl.startsWith('blob:') ? await localVideoDataUri(new File([await fetch(sourceUrl).then(r=>r.blob())], 'source.mp4', {type:'video/mp4'})) : sourceUrl;
      const publicUrl = wireSource.startsWith('/xai-cdn')
        ? wireSource.replace('/xai-cdn', 'https://vidgen.x.ai')
        : wireSource;
      const url = await editVideo(
        apiKey, prompt, publicUrl,
        (msg, pct) => { setLoadingMsg(msg); if (pct !== undefined) setLoadingPct(pct); setMsgKey(k => k + 1); },
        abortRef.current.signal,
        receipt => { confidence = receipt.confidence; const usd = receipt.usd ?? (receipt.confidence === 'estimated' ? receipt.estimatedUsd : undefined); if (usd != null) { billedCost = usd; onSpend?.(usd); } },
        { duration: inspected.duration, resolution: inspected.outputResolution }
      );
      setResult(url);
      // Video is auto-downloaded centrally in pollVideoJob (api.ts) — no duplicate here.
      onGenerated({
        id: crypto.randomUUID(), provider: 'xai', inputVideoUrl: sourceUrl, duration: inspected.duration, resolution: inspected.outputResolution, aspectRatio: inspected.aspectRatio, mode: 'video-edit' as GenerationMode, prompt,
        inputImageUrl: '', outputUrl: url, thumbnailUrl: await captureVideoFrame(url, 480, 0.8).catch(() => ''),
        model: 'grok-imagine-video', timestamp: Date.now(), estimatedCost: billedCost,
        settings: JSON.stringify({ source: inspected, outputResolution: inspected.outputResolution, spendConfidence: confidence, inputType: publicUrl.startsWith('data:') ? 'base64' : 'url' }),
      });
    } catch (e) {
      if (e instanceof DOMException && e.name === 'AbortError') setError('Cancelled.');
      else setError(e instanceof Error ? e.message : 'Video edit failed');
      if (!(e instanceof DOMException && e.name === 'AbortError')) throw e; // let the queue chip flash red
    } finally { setLoading(false); abortRef.current = null; }
  }

  // Source is a video URL (not a file upload) — SourcePanel used in video preview mode
  const sources = (
    <SourcePanel
      label="Source video"
      meta={sourceUrl ? sourceLabel : undefined}
      previewUrl={sourceUrl || undefined}
      previewType="video"
      accept="video/*"
      onFile={file => { void localVideoDataUri(file).then(uri => { setSourceUrl(uri); setSourceLabel(file.name); setError(''); }, e => setError(String(e))); }}
      onClear={sourceUrl ? () => { setSourceUrl(''); setSourceLabel(''); } : undefined}
      height={300}
      placeholder="Drop a local video (up to 8.7s), or load a Gallery clip"
    />
  );

  const resultPanel = (
    <ResultPanel
    /* v5.0.6 — content-shaped, extrapolated from the v5.0.4 pilot on
       Image -> Image and Multi-Image Edit. An empty result pane is a container
       for absence: it should say what to do and get out of the way. The filled
       state is untouched and still governed by `minHeight`. */
    emptyHeight={132}
      loading={loading} loadingMsg={loadingMsg} loadingPct={loadingPct}
      hasResults={!!result}
      label={result ? 'Edited video' : 'Result'}
      emptyIcon="✎"
      emptyTitle="Your edited video will appear here"
      emptyHint={sourceUrl ? 'Describe the edit below and generate' : 'Load a source video first'}
      actions={result ? <><button onClick={() => setLightboxUrl(proxiedVideoUrl(result))} title="View fullscreen" style={actionBtnStyle}>⛶</button><a href={proxiedVideoUrl(result)} download={`grok-video-edit-${Date.now()}.mp4`} style={actionBtnStyle}>↓</a>{lightboxUrl && <MediaLightbox src={lightboxUrl} isVideo caption={prompt} onClose={() => setLightboxUrl('')} />}</> : null}
      minHeight={260}
    >
      {result && (
        <video src={proxiedVideoUrl(result)} controls autoPlay
          style={{ display: 'block', width: '100%', maxHeight: '65vh', background: '#000' }} />
      )}
    </ResultPanel>
  );

  const chips = (
    <>
      <Chip small icon="✎">grok-imagine-video v1.0</Chip>
      <Chip small>≤ 8.7s input</Chip>
      <Chip small>{sourceInfo ? `Source: ${sourceInfo.resolution} · ${sourceInfo.aspectRatio} · ${sourceInfo.duration.toFixed(1)}s → Output: ${sourceInfo.outputResolution}` : 'Source contract: unknown until loaded'}</Chip>
    </>
  );

  return (
    <GenerationShell
      loading={loading && (
        <LoadingOverlay key={msgKey} message={loadingMsg} progress={loadingPct}
          estimatedWait="Typically 30–60s for a short clip"
          mode="video-edit" onCancel={() => abortRef.current?.abort()} />
      )}
        header={{ icon: '✎', label: 'Video Edit' }}
        tips={<TipsPanel mode="video-edit" />}
        sources={sources}
        result={resultPanel}
        commandBar={
          <FloatingCommandBar
            prompt={prompt}
            onPromptChange={setPrompt}
            onSubmit={handleSubmit}
            errorText={error}
            queuedCount={queueCounts?.['video-edit'] ?? 0}
            submitDisabled={!sourceUrl || !prompt.trim() || loading}
            submitLoading={loading}
            submitLabel={loading ? 'Editing' : 'Edit'}
            placeholder={sourceUrl ? "Describe the edit — e.g. 'give her a silver necklace', 'colorize the video'" : "Load a source video above first"}
            chips={chips}
            costHint={estimatedCost == null ? 'Unknown · load a source clip' : `Estimated ${formatCost(estimatedCost)}`}
            onSavePrompt={() => onSavePrompt(prompt, 'video-edit')}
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
