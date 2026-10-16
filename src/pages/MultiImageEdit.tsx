import {creativeMeta,type CreativeSpendCallback} from '../utils/creativeSpend';
import React, { useState, useRef, useEffect } from 'react';
import type { GenerationMode, HistoryEntry } from '../types';
import { APP_VERSION, IMAGE_MODELS } from '../types';
import { estimateCost, getEstimatedWait, formatCost } from '../utils/costs';
import { generateMultiImageEdit } from '../utils/api';
import { LoadingOverlay } from '../components/LoadingOverlay';
import { GenerationShell } from '../components/GenerationShell';
import { TipsPanel } from '../components/TipsPanel';
import { SourcePanel } from '../components/SourcePanel';
import { ResultPanel } from '../components/ResultPanel';
import { ResultStage } from '../components/ResultStage';
import { FloatingCommandBar } from '../components/FloatingCommandBar';
import { Chip, DropdownChip , aspectGraphic } from '../components/Chip';
import { ReferencePicker } from '../components/ReferencePicker';
import { ReferenceSetPicker } from '../components/ReferenceSetPicker';
import { useSourceDrop } from '../hooks/useSourceDrop';
import { xaiImageMaxSources, xaiImageRatiosFor } from '../utils/imageCapabilities';
import { collectReferenceDataUris, scaffoldPrompt } from '../utils/referenceSpec';
import type { CollectionDef } from '../utils/collections';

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
  injectedImageSlot?: number | null;
  onImageConsumed?: () => void;
  injectedImageUris?: string[];
  onImagesConsumed?: () => void;
  onSendToI2V?: (dataUri: string) => void;
  onSendToI2I?: (dataUri: string) => void;
  onSendToR2V?: (dataUri: string, slot?: number) => void;
  onStartEditSession?: (dataUri: string) => void;
}

export function MultiImageEditPage({
  apiKey, onGenerated, onSavePrompt,
  injectedPrompt, onPromptConsumed,
  injectedImageUri, injectedImageSlot, onImageConsumed,
  injectedImageUris, onImagesConsumed,
  onSendToI2V,
  onSendToI2I,
  onSendToR2V,
  onStartEditSession,
  onSpend,
  enqueueGeneration, queueCounts,
}: Props) {
  const [prompt, setPrompt] = useState('');
  const [files, setFiles] = useState<(File | null)[]>([null, null, null, null, null]);
  const [previews, setPreviews] = useState<string[]>(['', '', '', '', '']);
  const [model, setModel] = useState('grok-imagine-image-2.0');
  const [aspectRatio, setAspectRatio] = useState('auto');
  const [imageResolution, setImageResolution] = useState<'1k' | '2k'>('2k');
  const [count, setCount] = useState(1);
  const [quality, setQuality] = useState<'auto' | 'low' | 'medium'>('auto');
  const [referenceCollectionId, setReferenceCollectionId] = useState('');
  const [referenceDef, setReferenceDef] = useState<CollectionDef | undefined>();
  const [roleGuidance, setRoleGuidance] = useState(true);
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
  const consumedImageRef = useRef<string>('');
  const mode: GenerationMode = 'multi-image-edit';
  const maxSources = xaiImageMaxSources(model);
  const overLimitSources = previews.slice(maxSources).some(Boolean);
  const activeFiles = files.slice(0, maxSources).filter((f): f is File => f !== null);
  /* ⚠️ v5.3.2 — THE SOURCE PHOTOS COUNT, AND WERE NOT COUNTED.
     `estimateCost` takes `inputImages` as its EIGHTH argument; this passed seven
     and stopped, so adding a second or third source changed the request and not
     the number beside the button. On a multi-image edit that is the whole
     variable — the inputs ARE the cost difference.
     Computed on every render, so it moves the moment a slot fills. */
  const cost = estimateCost(
    mode, undefined, undefined, count, model, imageResolution, quality,
    previews.slice(0, maxSources).filter(p => p).length,
  );


  // v6.3: export the same source/batch provenance the Gallery archive keeps.
  function downloadMeta() {
    return {
      tool: 'locai-studio', version: APP_VERSION, provider: 'xai',
      mode: 'multi-image-edit', prompt, model, aspectRatio, imageResolution,
      quality: is20 ? quality : undefined,
      count, inputCount: previews.slice(0, maxSources).filter(Boolean).length, timestamp: Date.now(),
      resultSetId: resultSetId || undefined, resultSetCount: results.length || undefined,
    };
  }

  useEffect(() => {
    if (injectedPrompt) { setPrompt(injectedPrompt); onPromptConsumed(); }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [injectedPrompt]);

  useEffect(() => {
    if (!injectedImageUri) { consumedImageRef.current = ''; return; } // reset so the SAME image can be re-injected later (gallery redo, repeat send-to)
    if (consumedImageRef.current === injectedImageUri) return;
    consumedImageRef.current = injectedImageUri;
    // A targeted slot (Multi 1 / Multi 2 buttons) wins; otherwise first empty.
    if (injectedImageSlot != null && injectedImageSlot >= 0 && injectedImageSlot < maxSources) {
      setSlotImage(injectedImageSlot, injectedImageUri);
    } else {
      const emptyIdx = files.findIndex(f => f === null);
      setSlotImage(emptyIdx === -1 ? maxSources - 1 : Math.min(emptyIdx, maxSources - 1), injectedImageUri);
    }
    setTimeout(() => onImageConsumed?.(), 0);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [injectedImageUri]);

  // Consume a FULL SET of injected sources (multi-image redo / welcome card):
  // fills as many current model source slots as the original generation needs.
  const consumedImagesRef = useRef<string>('');
  useEffect(() => {
    if (!injectedImageUris || injectedImageUris.length === 0) { consumedImagesRef.current = ''; return; } // reset for repeat multi redos
    const sig = `${injectedImageUris.length}:${injectedImageUris[0]?.slice(0, 64)}`;
    if (consumedImagesRef.current === sig) return;
    consumedImagesRef.current = sig;
    injectedImageUris.slice(0, maxSources).forEach((uri, i) => setSlotImage(i, uri));
    setResults([]);
    setTimeout(() => onImagesConsumed?.(), 0);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [injectedImageUris]);

  function setSlotImage(idx: number, source: string | File) {
    if (typeof source === 'string') {
      try {
        const file = dataUriToFile(source, `source-${idx + 1}.png`);
        setFiles(prev => { const n = [...prev]; n[idx] = file; return n; });
        setPreviews(prev => { const n = [...prev]; n[idx] = source; return n; });
      } catch { /* malformed */ }
    } else {
      setFiles(prev => { const n = [...prev]; n[idx] = source; return n; });
      const reader = new FileReader();
      reader.onload = e => {
        const uri = e.target?.result as string;
        setPreviews(prev => { const n = [...prev]; n[idx] = uri; return n; });
      };
      reader.readAsDataURL(source);
    }
  }

  function clearSlot(idx: number) {
    setFiles(prev => { const n = [...prev]; n[idx] = null; return n; });
    setPreviews(prev => { const n = [...prev]; n[idx] = ''; return n; });
  }

  async function loadReferenceSet(id: string, def?: CollectionDef) {
    setReferenceCollectionId(id); setReferenceDef(def);
    if (!id || !def?.reference) return;
    if (def.reference.members.length > maxSources) {
      setError(`${def.name} has ${def.reference.members.length} images. ${IMAGE_MODELS.find(m => m.id === model)?.label ?? model} accepts at most ${maxSources}; nothing was loaded.`);
      return;
    }
    try {
      setError('');
      const uris = await collectReferenceDataUris(def.reference);
      setFiles([null, null, null, null, null]);
      setPreviews(['', '', '', '', '']);
      uris.forEach((uri, i) => setSlotImage(i, uri));
      setResults([]);
    } catch (e) { setError(e instanceof Error ? e.message : 'Reference Set could not be loaded.'); }
  }

  // v2.0: submissions enter the global generation queue (FIFO, one at a time).
  // The page's loading/result UI activates when this job reaches the front.
  function handleSubmit() {
    const label = (prompt || '').trim().slice(0, 60) || 'multi-image-edit';
    if (enqueueGeneration) enqueueGeneration({ mode: 'multi-image-edit', label, run: runGeneration });
    else void runGeneration();
  }

  async function runGeneration() {
    if (activeFiles.length === 0 || !prompt.trim()) return;
    if (overLimitSources) { setError(`${IMAGE_MODELS.find(m => m.id === model)?.label ?? model} accepts ${maxSources} sources here, but more are still loaded from the previous model. Switch back or clear the extra sources; nothing was sent.`); return; }
    setError(''); setLoading(true);
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;
    try {
      let billedCost = cost.low;
      const guidance = roleGuidance && referenceDef?.reference && referenceCollectionId ? scaffoldPrompt(referenceDef.reference) : '';
      const effectivePrompt = guidance ? `${guidance}\n\nEdit instruction: ${prompt.trim()}` : prompt.trim();
      const outputUrls = await generateMultiImageEdit(apiKey, effectivePrompt, activeFiles, {
        signal: controller.signal,
        model, aspectRatio, imageResolution, n: count,
        onReceipt: receipt => {
          const usd = receipt.usd ?? receipt.estimatedUsd;
          if (usd != null && Number.isFinite(usd)) billedCost = usd; onSpend?.(usd ?? 0,creativeMeta(model,'multi-image-edit',receipt,'image'));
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
          inputImageUrl: previews[0],
          inputImageUrls: previews.slice(0, maxSources).filter(p => p),
          outputUrl, thumbnailUrl: outputUrl,
          aspectRatio, imageResolution, imageQuality: is20 ? quality : undefined, count: 1, model,
          resultSetId: setId || undefined, resultSetIndex: setId ? index : undefined, resultSetCount: setId ? outputUrls.length : undefined,
          referenceCollectionId: referenceCollectionId || undefined, referenceGuidance: guidance || undefined,
          timestamp: Date.now(), estimatedCost: billedCost / Math.max(1, outputUrls.length),
        });
      });
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Something went wrong');
      if (!(e instanceof DOMException && e.name === 'AbortError')) throw e; // let the queue chip flash red
    } finally { setLoading(false); }
  }

  const selectedModel = IMAGE_MODELS.find(m => m.id === model);

  // ── Sources: model-aware panels (Image 2.0 = 5; older models = 3) ──
  const visibleSlots = (() => {
    const slots: number[] = [];
    for (let i = 0; i < maxSources; i++) {
      if (previews[i] || i === files.slice(0, maxSources).findIndex(f => f === null)) slots.push(i);
    }
    // Always show at least slot 0
    if (slots.length === 0) slots.push(0);
    return slots;
  })();

  // Reactive layout: panes sit side-by-side in a responsive grid and each pane's
  // height follows its image's aspect ratio (autoHeight) — tall 9:16 sources grow
  // downward, wide 16:9 sources stay short, and neither is letterboxed into a
  // fixed 200px strip. Empty slots keep a fixed height so the drop target is
  // always comfortable. Narrow windows wrap to fewer columns automatically.
  //
  // v3.3.6 E2 / v3.4 B2: fill the first empty slot. Use a ref so the picker
  // always sees the latest previews array (avoids a stale closure overwriting
  // slot 0 on the second pick). Per-slot pickers are labeled Replace once full
  // so the user is never surprised by an overwrite.
  const previewsRef = React.useRef(previews);
  previewsRef.current = previews;
  function pickIntoNextEmpty(uri: string) {
    const cur = previewsRef.current;
    const empty = cur.slice(0, maxSources).findIndex(p => !p);
    setSlotImage(empty === -1 ? Math.min(maxSources - 1, Math.max(0, cur.slice(0, maxSources).filter(Boolean).length - 1)) : empty, uri);
  }
  const hasEmptySlot = previews.slice(0, maxSources).some(p => !p) || previews.slice(0, maxSources).filter(Boolean).length < maxSources;

  /* v5.0.4 — drop anywhere on this page, into the next empty slot.
   *
   * Three slots means the window cannot be a single target, so the panes grow
   * and go dashed while a drag is in flight and each becomes a large target of
   * its own. A drop that misses them all lands here and fills the next empty
   * slot in order; several files at once fill consecutive slots, which is the
   * actual gesture for a multi-image edit.
   *
   * `hostRef` is not optional in spirit: this page is keep-alive, so without it
   * the window listener would fire here even while you are looking at Text →
   * Video, and one dropped file would quietly populate slots on pages you never
   * opened. See the hook's own note. */
  const dropHostRef = React.useRef<HTMLDivElement | null>(null);
  const { dragging } = useSourceDrop({
    slotCount: maxSources,
    hostRef: dropHostRef,
    emptySlots: () => previewsRef.current.slice(0, maxSources)
      .map((p, i) => (p ? -1 : i)).filter(i => i >= 0),
    onFile: (idx, file) => setSlotImage(idx, file),
  });

  const sources = (
    <div ref={dropHostRef} style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
        <span style={{fontSize:11}}>Load Reference Set as sources</span><ReferenceSetPicker value={referenceCollectionId} onChange={(id, def) => void loadReferenceSet(id, def)} maxMembers={maxSources} />
        {referenceDef?.reference && <Chip active={roleGuidance} onClick={() => setRoleGuidance(v => !v)} title="Use the Reference Set's semantic roles as local prompt guidance; this does not upload anything.">{roleGuidance ? 'Roles guide prompt ✓' : 'Roles guide prompt off'}</Chip>}
        {hasEmptySlot && <ReferencePicker label="Add one from collection" onPick={(uri) => pickIntoNextEmpty(uri)} />}
        <span style={{ fontSize: 11, color: 'var(--text-dimmer)' }}>Reference Sets load locally; single picks fill the next empty source.</span>
      </div>
      <div style={{
        display: 'grid',
        gridTemplateColumns: 'repeat(auto-fit, minmax(230px, 1fr))',
        gap: 12,
        alignItems: 'start',
      }}>
        {visibleSlots.map(idx => (
          <SourcePanel
            key={idx}
            label={`Source ${idx + 1}`}
            meta={files[idx]?.name ?? (idx === 0 ? 'Required' : 'Optional')}
            previewUrl={previews[idx]}
            onFile={f => setSlotImage(idx, f)}
            onDataUri={uri => setSlotImage(idx, uri)}
            onClear={() => clearSlot(idx)}
            height={248}
            emptyHeight={104}
            dragActive={dragging}
            autoHeight
            placeholder={`Drop image ${idx + 1}${idx === 0 ? ' (required)' : ' (optional)'}`}
            headerExtras={
              <ReferencePicker
                compact
                label={previews[idx] ? 'Replace' : 'From collection'}
                onPick={(uri) => setSlotImage(idx, uri)}
              />
            }
          />
        ))}
      </div>
    </div>
  );

  const resultPanel = (
    <ResultPanel
      emptyHeight={132}
      loading={loading}
      hasResults={results.length > 0}
      label={results.length > 0 ? `Result · ${results.length} ${results.length === 1 ? 'composition' : 'compositions'}` : 'Result'}
      emptyIcon="◼◼"
      emptyTitle="Your composition will appear here"
      emptyHint={activeFiles.length > 0 ? 'Describe how to combine the images below' : 'Add at least one source image'}
      minHeight={260}
    >
      {results.length > 0 && (
        <ResultStage
          urls={results}
          resultId={generation?.id ?? ''}
          prompt={String(generation?.meta.prompt ?? prompt)}
          baseName="grok-multi"
          metadata={generation?.meta ?? downloadMeta()}
          actions={[
            ...(onSendToI2I ? [{ label: '✦ Quick edit', title: 'Open in Image → Image', onClick: (url: string) => onSendToI2I(url) }] : []),
            ...(onStartEditSession ? [{ label: '↳ Edit session', title: 'Start a persistent branching edit session', onClick: (url: string) => onStartEditSession(url), primary: true }] : []),
            ...(onSendToI2V ? [{ label: '▶ Animate', title: 'Use as a video start frame', onClick: (url: string) => onSendToI2V(url) }] : []),
            { label: '◼ Add source', title: 'Use this result as another Multi-Image source', onClick: (url: string) => pickIntoNextEmpty(url) },
            ...(onSendToR2V ? [{ label: '◈ Video ref', title: 'Add to Reference → Video', onClick: (url: string) => onSendToR2V(url) }] : []),
          ]}
        />
      )}
    </ResultPanel>
  );

  const aspectOptions = xaiImageRatiosFor(model);
  const chips = (
    <>
      <DropdownChip label={selectedModel?.label ?? 'Model'} icon="✦" title="Quality = higher detail (slower, pricier). Speed = faster drafts."
        value={model} onChange={setModel}
        options={IMAGE_MODELS.map(m => ({ value: m.id, label: m.label, sublabel: m.description }))} />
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
      <DropdownChip label={aspectOptions.find(a => a.value === aspectRatio)?.label ?? aspectRatio} title="Shape of the output. Auto keeps the source/prompt's natural ratio."
        value={aspectRatio} onChange={setAspectRatio} options={aspectOptions.map(o => ({ ...o, graphic: aspectGraphic(o.value) }))}
        icon={aspectGraphic(aspectRatio)} />
      <DropdownChip label={imageResolution.toUpperCase()} title="1K is faster and smaller; 2K is sharper but costs more."
        value={imageResolution} onChange={v => setImageResolution(v as '1k' | '2k')}
        options={[{ value: '1k', label: '1K' }, { value: '2k', label: '2K' }]} />
      <DropdownChip label={`×${count}`} title="How many variations to generate in one request (each is billed)."
        value={String(count)} onChange={v => setCount(Number(v))}
        options={[1, 2, 3, 4].map(n => ({ value: String(n), label: `${n} ${n === 1 ? 'image' : 'images'}` }))} />
      <Chip small>{activeFiles.length} loaded</Chip>
    </>
  );

  return (
    <GenerationShell
      loading={loading && (
        <LoadingOverlay message="Aurora is combining your images…" progress={-1}
          estimatedWait={getEstimatedWait(mode)} mode={mode} onCancel={() => { abortRef.current?.abort(); setLoading(false); }} />
      )}
        header={{ icon: '◼◼', label: 'Multi-Image Edit' }}
        tips={<TipsPanel mode="multi-image-edit" />}
        sources={sources}
        result={resultPanel}
        commandBar={
          <FloatingCommandBar
            prompt={prompt}
            onPromptChange={setPrompt}
            onSubmit={handleSubmit}
            errorText={error}
            queuedCount={queueCounts?.['multi-image-edit'] ?? 0}
            submitDisabled={activeFiles.length === 0 || !prompt.trim() || loading || overLimitSources}
            submitLoading={loading}
            submitLabel={loading ? 'Combining' : 'Combine'}
            placeholder="e.g. 'put the person from image 1 with the puppy from image 2'"
            chips={chips}
            costHint={overLimitSources ? `source limit · max ${maxSources}` : `≈ ${formatCost(cost.low)}`}
            onSavePrompt={() => onSavePrompt(prompt, mode)}
          />
        }
      />
  );
}

