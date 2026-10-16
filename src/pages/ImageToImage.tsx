import {creativeMeta,type CreativeSpendCallback} from '../utils/creativeSpend';
import React, { useEffect, useState, useRef } from 'react';
import type { GenerationMode, HistoryEntry } from '../types';
import { APP_VERSION, IMAGE_MODELS } from '../types';
import { estimateCost, getEstimatedWait, formatCost } from '../utils/costs';
import { generateImage } from '../utils/api';
import { LoadingOverlay } from '../components/LoadingOverlay';
import { GenerationShell } from '../components/GenerationShell';
import { TipsPanel } from '../components/TipsPanel';
import { SourcePanel } from '../components/SourcePanel';
import { ResultPanel } from '../components/ResultPanel';
import { ResultStage } from '../components/ResultStage';
import { FloatingCommandBar } from '../components/FloatingCommandBar';
import { DropdownChip, aspectGraphic } from '../components/Chip';
import { ReferencePicker } from '../components/ReferencePicker';
import { useSourceDrop } from '../hooks/useSourceDrop';
import { xaiImageRatiosFor } from '../utils/imageCapabilities';
import { EditSessionWorkspace } from '../components/EditSessionWorkspace';

function dataUriToFile(dataUri: string, filename: string): File {
  const [header, b64] = dataUri.split(',');
  const mime = header.match(/:(.*?);/)?.[1] ?? 'image/jpeg';
  const binary = atob(b64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return new File([bytes], filename, { type: mime });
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
  injectedImageUri?: string;
  onImageConsumed?: () => void;
  onSendToI2V?: (dataUri: string) => void;
  onSendToI2I?: (dataUri: string) => void;
  onSendToMulti?: (dataUri: string, slot?: number) => void;
  onSendToR2V?: (dataUri: string, slot?: number) => void;
  editSessionSeedUri?: string;
  openEditSessionId?: string;
  onEditSessionSeedConsumed?: () => void;
  onOpenEditSessionConsumed?: () => void;
}


export function ImageToImagePage({
  apiKey, onGenerated, onSavePrompt,
  injectedPrompt, onPromptConsumed,
  injectedImageUri, onImageConsumed,
  onSendToI2V, onSendToI2I, onSendToMulti, onSendToR2V,
  editSessionSeedUri = '', openEditSessionId = '', onEditSessionSeedConsumed, onOpenEditSessionConsumed,
  onSpend,
  enqueueGeneration, queueCounts,
}: Props) {
  const [prompt, setPrompt] = useState('');
  const [imageFile, setImageFile] = useState<File | null>(null);
  const [imagePreview, setImagePreview] = useState<string>('');
  const [model, setModel] = useState('grok-imagine-image-2.0');
  const [aspectRatio, setAspectRatio] = useState('auto');
  const [imageResolution, setImageResolution] = useState<'1k' | '2k'>('2k');
  const [count, setCount] = useState(1);
  const [quality, setQuality] = useState<'auto' | 'low' | 'medium'>('auto');
  const is20 = model === 'grok-imagine-image-2.0';
  const [results, setResults] = useState<string[]>([]);
  /* ⚠️ v5.2.7.1 — CANCEL WAS `() => {}` HERE.
     v4.3.3.1 found and fixed exactly this on TextToImage, and left the note
     that is still in that file: "Cancel was wired to an empty function, so a
     hung or failing generation could only be escaped by reloading". The same
     button on this page was never wired at all — one page fixed, its siblings
     forgotten, which is the shape this codebase keeps producing.
     The request already accepts a signal; nothing needed inventing. */
  const [loading, setLoading] = useState(false);
  const abortRef = useRef<AbortController | null>(null);
  const [error, setError] = useState('');
  const [resultSetId, setResultSetId] = useState('');
  /** v6.4 (A1) — minted once at completion: the result's identity and the metadata
   *  it was generated with. Never rebuilt at render time. */
  const [generation, setGeneration] = useState<{ id: string; meta: ReturnType<typeof downloadMeta> } | null>(null);
  const [workspace, setWorkspace] = useState<'quick' | 'session'>('quick');
  const [localSessionSeed, setLocalSessionSeed] = useState('');
  const consumedImageRef = useRef<string>('');
  const mode: GenerationMode = 'image-to-image';
  /* ⚠️ v5.3.2 — THE SOURCE IMAGE COUNTS TOWARD THE ESTIMATE, AND WAS NOT COUNTED.
     `estimateCost` has taken `inputImages` as its EIGHTH argument since image
     editing was added; this call site passed seven and stopped. So adding a
     source photo changed the request and not the number beside the button — the
     estimate was for a text-to-image run every time.
     Not a stale memo: this is computed on every render, which is why changing
     the MODEL did move it and adding a picture did not. */
  const cost = estimateCost(
    mode, undefined, undefined, count, model, imageResolution, quality,
    imagePreview ? 1 : 0,
  );


  // v6.3: every export carries the same relationship/provenance crumbs as
  // the Gallery entry so re-imported work can recover its batch identity.
  function downloadMeta() {
    return {
      tool: 'locai-studio', version: APP_VERSION, provider: 'xai',
      mode: 'image-to-image', prompt, model, aspectRatio, imageResolution,
      quality: is20 ? quality : undefined, count, inputCount: 1, timestamp: Date.now(),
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

  // Consume injected image
  useEffect(() => {
    if (!injectedImageUri) { consumedImageRef.current = ''; return; } // reset so the SAME image can be re-injected later (gallery redo, repeat send-to)
    if (consumedImageRef.current === injectedImageUri) return;
    consumedImageRef.current = injectedImageUri;
    setImagePreview(injectedImageUri);
    try { setImageFile(dataUriToFile(injectedImageUri, 'injected.png')); } catch { /* malformed */ }
    setResults([]);
    setTimeout(() => onImageConsumed?.(), 0);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [injectedImageUri]);

  useEffect(() => {
    if (editSessionSeedUri || openEditSessionId) setWorkspace('session');
  }, [editSessionSeedUri, openEditSessionId]);

  function beginEditSession(uri: string) {
    setLocalSessionSeed(uri);
    setWorkspace('session');
  }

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

  function handleClearSource() {
    setImageFile(null); setImagePreview(''); setResults([]);
  }

  // v2.0: submissions enter the global generation queue (FIFO, one at a time).
  // The page's loading/result UI activates when this job reaches the front.
  function handleSubmit() {
    const label = (prompt || '').trim().slice(0, 60) || 'image-to-image';
    if (enqueueGeneration) enqueueGeneration({ mode: 'image-to-image', label, run: runGeneration });
    else void runGeneration();
  }

  async function runGeneration() {
    if (!imageFile || !prompt.trim()) return;
    setError(''); setLoading(true);
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;
    try {
      let billedCost = cost.low;
      const outputUrls = await generateImage(apiKey, prompt, imageFile, {
        signal: controller.signal,
        model, aspectRatio, imageResolution, n: count,
        onReceipt: receipt => {
          const usd = receipt.usd ?? receipt.estimatedUsd;
          if (usd != null && Number.isFinite(usd)) billedCost = usd; onSpend?.(usd ?? 0,creativeMeta(model,'image-to-image',receipt,'image'));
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
          inputImageUrl: imagePreview, outputUrl, thumbnailUrl: outputUrl,
          aspectRatio, imageResolution, imageQuality: is20 ? quality : undefined, count: 1, model,
          resultSetId: setId || undefined, resultSetIndex: setId ? index : undefined, resultSetCount: setId ? outputUrls.length : undefined,
          timestamp: Date.now(),
          estimatedCost: billedCost / Math.max(1, outputUrls.length),
        });
      });
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Something went wrong');
      if (!(e instanceof DOMException && e.name === 'AbortError')) throw e; // let the queue chip flash red
    } finally { setLoading(false); }
  }

  const selectedModel = IMAGE_MODELS.find(m => m.id === model);

  // ── Source panel ──────────────────────────────────────────────
  // v3.4 B3: Reference picker sits in its own row above the source pane —
  // left-aligned with Multi/r2v — so the history sidebar can never clip it.
  /* v5.0.4 — one source slot, so the WHOLE PAGE is the drop target.
   * With exactly one place a file can go there is nothing to disambiguate, so
   * demanding precision is pure friction. The pane collapses to a strip when
   * empty and grows back the moment a drag enters the window, which is what
   * makes collapsing it safe rather than annoying.
   * `hostRef` keeps this page's listener quiet while the page is hidden: every
   * generate page is keep-alive and mounted at once, so without it a single
   * dropped file would land on nine tabs. */
  const dropHostRef = React.useRef<HTMLDivElement | null>(null);
  const { dragging } = useSourceDrop({
    slotCount: 1,
    hostRef: dropHostRef,
    emptySlots: () => (imagePreview ? [] : [0]),
    onFile: (_i, file) => handleFile(file),
  });

  const sources = (
    <div ref={dropHostRef} style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
        <ReferencePicker
          label={imagePreview ? 'Replace from collection' : 'From collection'}
          onPick={(uri) => handleDataUri(uri)}
        />
        <span style={{ fontSize: 11, color: 'var(--text-dimmer)' }}>
          or drop an image anywhere on this page
        </span>
      </div>
      <SourcePanel
        label="Source"
        meta={imageFile?.name}
        previewUrl={imagePreview}
        onFile={handleFile}
        onDataUri={handleDataUri}
        onClear={handleClearSource}
        height={320}
        emptyHeight={112}
        dragActive={dragging}
        placeholder={dragging ? 'Drop anywhere on this page' : 'Drop the image you want to edit'}
      />
    </div>
  );

  // ── Result panel ──────────────────────────────────────────────
  const resultPanel = (
    <ResultPanel
      emptyHeight={132}
      loading={loading}
      hasResults={results.length > 0}
      label={results.length > 0 ? `Result · ${results.length} ${results.length === 1 ? 'edit' : 'edits'}` : 'Result'}
      emptyIcon="◼"
      emptyTitle="Your edit will appear here"
      emptyHint={imagePreview ? 'Describe the change below' : 'Add a source image'}
      minHeight={260}
    >
      {results.length > 0 && (
        <ResultStage
          urls={results}
          resultId={generation?.id ?? ''}
          prompt={String(generation?.meta.prompt ?? prompt)}
          baseName="grok-edit"
          metadata={generation?.meta ?? downloadMeta()}
          actions={[
            ...(onSendToI2I ? [{ label: '✦ Quick edit', title: 'Use this result as a new one-off Image → Image source', onClick: (url: string) => onSendToI2I(url) }] : []),
            { label: '↳ Edit session', title: 'Start a persistent branching edit session from this image', onClick: (url: string) => beginEditSession(url), primary: true },
            ...(onSendToI2V ? [{ label: '▶ Animate', title: 'Use as the first frame of Image → Video', onClick: (url: string) => onSendToI2V(url) }] : []),
            ...(onSendToMulti ? [{ label: '◼◼ Multi', title: 'Add to Multi-Image Edit', onClick: (url: string) => onSendToMulti(url) }] : []),
            ...(onSendToR2V ? [{ label: '◈ Video ref', title: 'Add to Reference → Video', onClick: (url: string) => onSendToR2V(url) }] : []),
          ]}
        />
      )}
    </ResultPanel>
  );

  // ── Chips ─────────────────────────────────────────────────────
  const aspectOptions = xaiImageRatiosFor(model);
  const chips = (
    <>
      <DropdownChip
        label={selectedModel?.label ?? 'Model'} icon="✦" title="Quality = higher detail (slower, pricier). Speed = faster drafts."
        value={model} onChange={setModel}
        options={IMAGE_MODELS.map(m => ({
          value: m.id, label: m.label, sublabel: m.description,
        }))}
      />
      {is20 && (
        <DropdownChip
          label={`Quality: ${quality}`}
          icon="◑"
          title="Imagine 2.0 only. Auto follows xAI's edit default (currently medium)."
          value={quality}
          onChange={(v) => setQuality(v as 'auto' | 'low' | 'medium')}
          options={[
            { value: 'auto', label: 'Auto', sublabel: 'Provider default · currently medium for edits' },
            { value: 'medium', label: 'Medium', sublabel: 'More detail' },
            { value: 'low', label: 'Low', sublabel: 'Cheaper, faster' },
          ]}
        />
      )}
      <DropdownChip
        label={aspectOptions.find(a => a.value === aspectRatio)?.label ?? aspectRatio}
        title="Shape of the output. Auto keeps the source/prompt's natural ratio."
        value={aspectRatio} onChange={setAspectRatio} options={aspectOptions.map(o => ({ ...o, graphic: aspectGraphic(o.value) }))}
        icon={aspectGraphic(aspectRatio)}
      />
      <DropdownChip
        label={imageResolution.toUpperCase()} title="1K is faster and smaller; 2K is sharper but costs more."
        value={imageResolution} onChange={v => setImageResolution(v as '1k' | '2k')}
        options={[
          { value: '1k', label: '1K' },
          { value: '2k', label: '2K' },
        ]}
      />
      <DropdownChip
        label={`×${count}`} title="How many variations to generate in one request (each is billed)."
        value={String(count)} onChange={v => setCount(Number(v))}
        options={[1, 2, 3, 4].map(n => ({ value: String(n), label: `${n} ${n === 1 ? 'image' : 'images'}` }))}
      />
    </>
  );

  const quickWorkspace = (
    <GenerationShell
      loading={loading && (
        <LoadingOverlay
          message="Aurora is editing your image…"
          progress={-1}
          estimatedWait={getEstimatedWait(mode)}
          mode={mode}
          onCancel={() => { abortRef.current?.abort(); setLoading(false); }}
        />
      )}
        header={{ icon: '◼', label: 'Image → Image' }}
        tips={<TipsPanel mode="image-to-image" />}
        sources={sources}
        result={resultPanel}
        commandBar={
          <FloatingCommandBar
            prompt={prompt}
            onPromptChange={setPrompt}
            onSubmit={handleSubmit}
            errorText={error}
            queuedCount={queueCounts?.['image-to-image'] ?? 0}
            submitDisabled={!imageFile || !prompt.trim() || loading}
            submitLoading={loading}
            submitLabel={loading ? 'Editing' : 'Edit'}
            placeholder={imagePreview ? "Describe the edit — e.g. 'make it black and white'" : "Add a source image above first"}
            chips={chips}
            costHint={`≈ ${formatCost(cost.low)}`}
            onSavePrompt={() => onSavePrompt(prompt, mode)}
          />
        }
      />
  );

  return (
    <div style={{ minHeight: '100%', display: 'flex', flexDirection: 'column' }}>
      <div style={{ padding: '8px 14px 0', display: 'flex', gap: 6, alignItems: 'center' }}>
        <button className={`btn ${workspace === 'quick' ? 'btn-primary' : 'btn-ghost'}`} style={{ fontSize: 11 }} onClick={() => setWorkspace('quick')}>Quick Edit</button>
        <button className={`btn ${workspace === 'session' ? 'btn-primary' : 'btn-ghost'}`} style={{ fontSize: 11 }} onClick={() => setWorkspace('session')}>↳ Edit Session</button>
        <span style={{ fontSize: 10, color: 'var(--text-dimmer)' }}>Quick Edit stays one-shot. Edit Sessions are local Gallery-backed lineages.</span>
      </div>
      <div style={{ flex: 1, minHeight: 0 }}>
        {workspace === 'quick' ? quickWorkspace : (
          <EditSessionWorkspace
            onSavePrompt={text => onSavePrompt(text, 'image-to-image')}
            injectedPrompt={injectedPrompt}
            onPromptConsumed={onPromptConsumed}
            apiKey={apiKey}
            seedUri={editSessionSeedUri || localSessionSeed}
            openSessionId={openEditSessionId}
            onSeedConsumed={() => { setLocalSessionSeed(''); onEditSessionSeedConsumed?.(); }}
            onOpenConsumed={onOpenEditSessionConsumed}
            onGenerated={onGenerated}
            onSpend={onSpend}
            enqueueGeneration={enqueueGeneration}
            queueCounts={queueCounts}
            onQuickEdit={uri => { setWorkspace('quick'); handleDataUri(uri); }}
            onAnimate={onSendToI2V}
          />
        )}
      </div>
    </div>
  );

}

