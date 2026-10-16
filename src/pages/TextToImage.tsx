import {creativeMeta,type CreativeSpendCallback} from '../utils/creativeSpend';
import { useEffect, useState, useRef } from 'react';
import type { GenerationMode, HistoryEntry } from '../types';
import { IMAGE_MODELS } from '../types';
import { imageModel, estimateImageRun } from '../utils/imageCapabilities';
import { estimateCost, getEstimatedWait, formatCost } from '../utils/costs';
import { generateTextToImage } from '../utils/api';
import { LoadingOverlay } from '../components/LoadingOverlay';
import { GenerationShell } from '../components/GenerationShell';
import { TipsPanel } from '../components/TipsPanel';
import { ResultPanel } from '../components/ResultPanel';
import { ResultStage } from '../components/ResultStage';
import { FloatingCommandBar } from '../components/FloatingCommandBar';
import { Chip, DropdownChip , aspectGraphic } from '../components/Chip';
import { APP_VERSION } from '../types';

interface Props {
  apiKey: string;
  onGenerated: (entry: HistoryEntry) => void;
  onSavePrompt: (text: string, mode: GenerationMode) => void;
  injectedPrompt: string;
  onPromptConsumed: () => void;
  onSpend?: CreativeSpendCallback;
  enqueueGeneration?: (job: { mode: string; label: string; run: () => Promise<void> }) => void;
  queueCounts?: Record<string, number>;
  onSendToI2I?: (dataUri: string) => void;
  onSendToI2V?: (dataUri: string) => void;
  onSendToMulti?: (dataUri: string, slot?: number) => void;
  onSendToR2V?: (dataUri: string, slot?: number) => void;
  onStartEditSession?: (dataUri: string) => void;
}

const ASPECT_OPTIONS = [
  { value: 'auto', label: 'Auto' },
  { value: '1:1', label: '1:1 · Square' },
  { value: '16:9', label: '16:9 · Widescreen' },
  { value: '9:16', label: '9:16 · Portrait' },
  { value: '4:3', label: '4:3 · Classic' },
  { value: '3:4', label: '3:4 · Tall' },
  { value: '2:1', label: '2:1 · Banner' },
  { value: '1:2', label: '1:2 · Tall banner' },
  { value: '19.5:9', label: '19.5:9 · Phone wide' },
  { value: '9:19.5', label: '9:19.5 · Phone tall' },
  { value: '20:9', label: '20:9 · Ultrawide' },
  { value: '9:20', label: '9:20 · Ultratall' },
  { value: '21:9', label: '21:9 · Cinematic' },
  { value: '5:2', label: '5:2 · Wide banner' },
];

export function TextToImagePage({
  apiKey, onGenerated, onSavePrompt,
  injectedPrompt, onPromptConsumed,
  onSendToI2I, onSendToI2V, onSendToMulti, onSendToR2V, onStartEditSession,
  onSpend,
  enqueueGeneration, queueCounts,
}: Props) {
  const [prompt, setPrompt] = useState('');
  const [model, setModel] = useState('grok-imagine-image-2.0');
  // v4.3.3.4: 2.0-only. Offered because it changes both the result and the
  // price; hidden elsewhere because no other engine accepts the field.
  const [quality, setQuality] = useState<'auto' | 'low' | 'medium'>('auto');
  const is20 = model === 'grok-imagine-image-2.0';
  const [aspectRatio, setAspectRatio] = useState('auto');
  const [imageResolution, setImageResolution] = useState<'1k' | '2k'>('2k');
  const [count, setCount] = useState(1);
  const [results, setResults] = useState<string[]>([]);
  const [loading, setLoading] = useState(false);
  /** v4.3.3.1: Cancel was wired to an empty function, so a hung or failing
   *  request could not be stopped and the button was decorative. */
  const abortRef = useRef<AbortController | null>(null);
  const [error, setError] = useState('');
  const [resultSetId, setResultSetId] = useState('');
  /** v6.4 (A1) — minted once at completion: the result's identity and the metadata
   *  it was generated with. Never rebuilt at render time. */
  const [generation, setGeneration] = useState<{ id: string; meta: ReturnType<typeof downloadMeta> } | null>(null);
  const mode: GenerationMode = 'text-to-image';
  const cost = estimateCost(mode, undefined, undefined, count, model, imageResolution, quality);


  // C1/v6.3: the generation record stamped into every exported file. The same
  // relationship fields also live on HistoryEntry, so a file re-imported years
  // later can rejoin its batch rather than becoming an orphan.
  function downloadMeta() {
    return {
      tool: 'locai-studio', version: APP_VERSION, provider: 'xai',
      mode: 'text-to-image', prompt, model, aspectRatio, imageResolution,
      quality: is20 ? quality : undefined, count, timestamp: Date.now(),
      resultSetId: resultSetId || undefined, resultSetCount: results.length || undefined,
    };
  }

  // Consume injected prompt
  useEffect(() => {
    if (injectedPrompt) {
      setPrompt(injectedPrompt);
      onPromptConsumed();
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [injectedPrompt]);

  // v2.0: submissions enter the global generation queue (FIFO, one at a time).
  // The page's loading/result UI activates when this job reaches the front.
  function handleSubmit() {
    const label = (prompt || '').trim().slice(0, 60) || 'text-to-image';
    if (enqueueGeneration) enqueueGeneration({ mode: 'text-to-image', label, run: runGeneration });
    else void runGeneration();
  }

  async function runGeneration() {
    if (!prompt.trim()) return;
    setError('');
    setLoading(true);
    try {
      abortRef.current?.abort();
      const controller = new AbortController();
      abortRef.current = controller;
      let billedCost = cost.low;
      const outputUrls = await generateTextToImage(apiKey, prompt, {
        model, aspectRatio, imageResolution, n: count, signal: controller.signal,
        onReceipt: receipt => {
          const usd = receipt.usd ?? receipt.estimatedUsd;
          if (usd != null && Number.isFinite(usd)) billedCost = usd; onSpend?.(usd ?? 0,creativeMeta(model,'text-to-image',receipt,'image'));
        },
        ...(is20 ? { quality } : {}),
      });
      const setId = outputUrls.length > 1 ? crypto.randomUUID() : '';
      setResultSetId(setId);
      setResults(outputUrls);
      setGeneration({ id: crypto.randomUUID(), meta: { ...downloadMeta(), timestamp: Date.now(), resultSetId: setId || undefined, resultSetCount: outputUrls.length } });
      outputUrls.forEach((outputUrl, index) => {
        onGenerated({
          id: crypto.randomUUID(), provider: 'xai', mode, prompt,
          inputImageUrl: '', outputUrl, thumbnailUrl: outputUrl,
          aspectRatio, imageResolution, imageQuality: is20 ? quality : undefined, count: 1, model,
          resultSetId: setId || undefined, resultSetIndex: setId ? index : undefined, resultSetCount: setId ? outputUrls.length : undefined,
          timestamp: Date.now(),
          estimatedCost: billedCost / Math.max(1, outputUrls.length),
        });
      });
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Something went wrong');
      if (!(e instanceof DOMException && e.name === 'AbortError')) throw e; // let the queue chip flash red
    } finally {
      setLoading(false);
    }
  }

  const selectedModel = IMAGE_MODELS.find(m => m.id === model);

  // ── Result panel ─────────────────────────────────────────────────
  const resultPanel = (
    <ResultPanel
    /* v5.0.6 — content-shaped, extrapolated from the v5.0.4 pilot on
       Image -> Image and Multi-Image Edit. An empty result pane is a container
       for absence: it should say what to do and get out of the way. The filled
       state is untouched and still governed by `minHeight`. */
    emptyHeight={132}
      loading={loading}
      hasResults={results.length > 0}
      label={results.length > 0 ? `Result · ${results.length} ${results.length === 1 ? 'image' : 'images'}` : 'Result'}
      emptyIcon="✦"
      emptyTitle="Your image will appear here"
      emptyHint="Type a prompt below to begin"
    >
      {results.length > 0 && (
        <ResultStage
          urls={results}
          resultId={generation?.id ?? ''}
          prompt={String(generation?.meta.prompt ?? prompt)}
          baseName="grok-image"
          metadata={generation?.meta ?? downloadMeta()}
          actions={[
            ...(onSendToI2I ? [{ label: '✦ Quick edit', title: 'Open in Image → Image', onClick: (url: string) => onSendToI2I(url) }] : []),
            ...(onStartEditSession ? [{ label: '↳ Edit session', title: 'Start a persistent branching edit session', onClick: (url: string) => onStartEditSession(url), primary: true }] : []),
            ...(onSendToI2V ? [{ label: '▶ Animate', title: 'Use as the first frame of Image → Video', onClick: (url: string) => onSendToI2V(url) }] : []),
            ...(onSendToMulti ? [{ label: '◼◼ Multi', title: 'Add to Multi-Image Edit', onClick: (url: string) => onSendToMulti(url) }] : []),
            ...(onSendToR2V ? [{ label: '◈ Video ref', title: 'Add to Reference → Video', onClick: (url: string) => onSendToR2V(url) }] : []),
          ]}
        />
      )}
    </ResultPanel>
  );

  // ── Chip controls row ────────────────────────────────────────────
  const chips = (
    <>
      <DropdownChip
        label={selectedModel?.label ?? 'Model'}
        icon="✦"
        title="Quality = higher detail (slower, pricier). Speed = faster drafts."
        value={model}
        onChange={setModel}
        /* v5.3.0 — the wait and the price come from `imageCapabilities`, which
           is where they are maintained, rather than being re-typed into a
           description that then drifts. A model the registry does not know keeps
           its own description instead of gaining an invented number. */
        options={IMAGE_MODELS.map(m => {
          const cap = imageModel(m.id);
          if (!cap) return { value: m.id, label: m.label, sublabel: m.description };
          const { cost, seconds } = estimateImageRun(m.id, 1);
          const price = cost === null ? 'unpriced' : `~$${cost.toFixed(3)}`;
          return {
            value: m.id, label: m.label,
            sublabel: `${cap.blurb.split('·')[0].trim()} · ~${Math.round(seconds)}s · ${price}`,
          };
        })}
      />
      {is20 && (
        <DropdownChip
          label={`Quality: ${quality}`}
          icon="◑"
          title="Imagine 2.0 only. Auto follows xAI's current default (low for generation)."
          value={quality}
          onChange={(v) => setQuality(v as 'auto' | 'low' | 'medium')}
          options={[
            { value: 'auto', label: 'Auto', sublabel: 'Provider default · currently low for generation' },
            { value: 'medium', label: 'Medium', sublabel: 'More detail' },
            { value: 'low', label: 'Low', sublabel: 'Cheaper, faster' },
          ]}
        />
      )}
      <DropdownChip
        label={ASPECT_OPTIONS.find(a => a.value === aspectRatio)?.label ?? aspectRatio}
        title="Shape of the output. Auto keeps the source/prompt's natural ratio."
        value={aspectRatio}
        onChange={setAspectRatio}
        options={ASPECT_OPTIONS.map(o => ({ ...o, graphic: aspectGraphic(o.value) }))}
        icon={aspectGraphic(aspectRatio)}
      />
      <DropdownChip
        label={imageResolution.toUpperCase()}
        title="1K is faster and smaller; 2K is sharper but costs more."
        value={imageResolution}
        onChange={v => setImageResolution(v as '1k' | '2k')}
        options={[
          { value: '1k', label: '1K · 1024px', sublabel: 'Faster, smaller' },
          { value: '2k', label: '2K · 2048px', sublabel: 'Higher quality' },
        ]}
      />
      <DropdownChip
        label={`×${count}`}
        title="How many variations to generate in one request (each is billed)."
        value={String(count)}
        onChange={v => setCount(Number(v))}
        options={[
          { value: '1', label: '1 image' },
          { value: '2', label: '2 images' },
          { value: '3', label: '3 images' },
          { value: '4', label: '4 images' },
          { value: '6', label: '6 images' },
          { value: '8', label: '8 images' },
          { value: '10', label: '10 images · provider max' },
        ]}
      />
      {error && (
        <Chip small>⚠ {error.length > 40 ? error.slice(0, 40) + '…' : error}</Chip>
      )}
    </>
  );

  return (
    <GenerationShell
      loading={loading && (
        <LoadingOverlay
          message="Aurora is generating your image…"
          progress={-1}
          estimatedWait={getEstimatedWait(mode)}
          mode={mode}
          onCancel={() => { abortRef.current?.abort(); setLoading(false); }}
        />
      )}
        header={{ icon: '✦', label: 'Text → Image' }}
        tips={<TipsPanel mode="text-to-image" />}
        result={resultPanel}
        commandBar={
          <FloatingCommandBar
            prompt={prompt}
            onPromptChange={setPrompt}
            onSubmit={handleSubmit}
            errorText={error}
            queuedCount={queueCounts?.['text-to-image'] ?? 0}
            submitDisabled={!prompt.trim() || loading}
            submitLoading={loading}
            submitLabel={loading ? 'Generating' : 'Generate'}
            placeholder="Describe an image — e.g. 'a misty mountain lake at dawn, cinematic'"
            chips={chips}
            costHint={`≈ ${formatCost(cost.low)}`}
            onSavePrompt={() => onSavePrompt(prompt, mode)}
          />
        }
      />
  );
}
