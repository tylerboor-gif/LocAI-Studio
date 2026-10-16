import {creativeMeta,type CreativeSpendCallback} from '../utils/creativeSpend';
import { ResultStage } from '../components/ResultStage';
import { openaiImageRequest, imageQualities } from '../utils/openaiImageRequest';
import { useState, useEffect, useRef } from 'react';
import type { HistoryEntry } from '../types';
import { SourcePanel } from '../components/SourcePanel';
import { ReferencePicker } from '../components/ReferencePicker';
import { validateImageSize, openaiImageUsageReceipt, type OpenAIModelInfo, type OpenAIImageUsageLike } from '../utils/openai';
import { inferenceFetch, settleInferenceResponse } from '../utils/inferenceBroker';
import { newActionId, type UsageReceipt } from '../utils/requestTrace';
import { CloudStudio, cloudPill, cloudCount, cloudLabel } from '../components/CloudStudio';
import { GptTips } from '../components/GptTips';

// ── GPT Image Studio (plan item C) ───────────────────────────────────────────
// Generation via /openai/v1/images/generations; drop a source image and the
// same prompt drives /openai/v1/images/edits instead. Honest copy note: GPT
// Image edits are GUIDED REGIONAL EDITING — the model treats the source as
// strong guidance and regenerates, it does not do pixel-exact inpainting.
// Results terminate in the shared Gallery with provider 'openai'.

interface Props {
  /** 'generate' = text → image (/images/generations); 'edit' = guided edit (/images/edits) */
  variant: 'generate' | 'edit';
  apiKey: string;
  models: OpenAIModelInfo[];
  onGenerated: (entry: HistoryEntry) => void;
  onSpend: CreativeSpendCallback;
  enqueueGeneration?: (job: { mode: string; label: string; run: () => Promise<void> }) => void;
  queueCounts?: Record<string, number>;
  injectedPrompt?: string;
  onPromptConsumed?: () => void;
  injectedImageUri?: string;
  onImageConsumed?: () => void;
  onSavePrompt?: (text: string) => void;
}

const SIZE_PRESETS = [
  { value: '1024x1024', label: '1024 · square' },
  { value: '1536x1024', label: '1536×1024 · wide' },
  { value: '1024x1536', label: '1024×1536 · tall' },
  { value: '1536x864',  label: '1536×864 · 16:9' },
  { value: 'custom',    label: 'Custom…' },
];

export function GptImagePage({
  variant, apiKey, models: providedModels, onGenerated, onSpend,
  enqueueGeneration, queueCounts,
  injectedPrompt, onPromptConsumed,
  injectedImageUri, onImageConsumed, onSavePrompt,
}: Props) {
  const models = [...providedModels, ...[{id:'gpt-image-2.5-flare',label:'GPT Image 2.5 Flare'},{id:'gpt-image-2.5-sunburst',label:'GPT Image 2.5 Sunburst'}].filter(m=>!providedModels.some(p=>p.id===m.id))];
  const [prompt, setPrompt] = useState('');
  const [model, setModel] = useState('gpt-image-2.5-flare');
  const [sizeSel, setSizeSel] = useState('1024x1024');
  const [customSize, setCustomSize] = useState('1536x864');
  const [quality, setQuality] = useState('auto');
  const [sourceUri, setSourceUri] = useState('');
  const [sourceName, setSourceName] = useState('');
  const [results, setResults] = useState<string[]>([]);
  const result = results[0] ?? '';
  const [count, setCount] = useState(1);
  const [format, setFormat] = useState('png');
  const [background, setBackground] = useState('auto');
  const [extraSources, setExtraSources] = useState<string[]>([]);
  const [mask, setMask] = useState('');
  const [resultMeta, setResultMeta] = useState<Record<string, string | number>>({});
  useEffect(() => { if (!imageQualities(model).includes(quality)) setQuality('auto'); }, [model, quality]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const consumedRef = useRef('');
  const consumedImgRef = useRef('');
  const abortRef = useRef<AbortController | null>(null);

  useEffect(() => { if (!models.find(m => m.id === model) && models[0]) setModel(models[0].id); }, [models, model]);

  useEffect(() => {
    if (!injectedPrompt) { consumedRef.current = ''; return; }
    if (consumedRef.current === injectedPrompt) return;
    consumedRef.current = injectedPrompt;
    setPrompt(injectedPrompt);
    onPromptConsumed?.();
  }, [injectedPrompt, onPromptConsumed]);

  useEffect(() => {
    if (!injectedImageUri) { consumedImgRef.current = ''; return; }
    if (consumedImgRef.current === injectedImageUri) return;
    consumedImgRef.current = injectedImageUri;
    setSourceUri(injectedImageUri);
    setSourceName('from-history.png');
    onImageConsumed?.();
  }, [injectedImageUri, onImageConsumed]);

  const size = sizeSel === 'custom' ? customSize : sizeSel;
  const sizeError = sizeSel === 'custom' ? validateImageSize(customSize) : null;
  // The variant decides the endpoint; in edit mode a source is REQUIRED.
  const isEdit = variant === 'edit';
  const queueMode = isEdit ? 'gpt-edit' : 'gpt-image';
  const queued = queueCounts?.[queueMode] ?? 0;
  const missingSource = isEdit && !sourceUri;

  function setSourceFromFile(f: File) {
    const r = new FileReader();
    r.onload = () => { setSourceUri(String(r.result)); setSourceName(f.name); };
    r.readAsDataURL(f);
  }

  /** OpenAI occasionally 500s on long high-quality renders. v6.2 keeps each
   * retry as a distinct child request so one visible render cannot hide a
   * second billable inference attempt. */
  async function fetchWithRetry(url: string, init: RequestInit, actionId: string): Promise<Response> {
    const send = (attempt: number, kind: 'image' | 'retry') => inferenceFetch({
      actionId, surface: isEdit ? 'GPT Image Edit' : 'GPT Image', provider: 'openai', model,
      endpoint: url, kind, attempt, estimatedCostUsd: null,
      context: [{ source: 'Prompt', chars: prompt.trim().length }, ...(isEdit ? [{ source: 'Input images', items: 1 }] : [])],
    }, url, init);
    try {
      const res = await send(1, 'image');
      if (res.status >= 500 && res.status < 600) {
        await new Promise(r => setTimeout(r, 1500));
        return await send(2, 'retry');
      }
      return res;
    } catch (e) {
      if (e instanceof DOMException && e.name === 'AbortError') throw e;
      await new Promise(r => setTimeout(r, 1500));
      return await send(2, 'retry');
    }
  }


  async function runGeneration() {
    setError('');
    setLoading(true);
    const ctrl = new AbortController();
    abortRef.current = ctrl;
    try {
      let outputUris: string[] = [];
      if (isEdit && extraSources.length + 1 > 16) throw new Error('At most 16 edit input images. Remove additional sources.');
      const request = openaiImageRequest({ model, prompt, size, quality, n: count, background, output_format: format });
      let receipt: UsageReceipt = { confidence: 'unknown', source: 'OpenAI Images usage not yet parsed' };
      const actionId = newActionId(isEdit ? 'gpt-image-edit' : 'gpt-image');
      if (isEdit) {
        // images.edit wants multipart form data with a real file part
        const blob = await fetch(sourceUri).then(r => r.blob());
        const form = new FormData();
        for (const [key,value] of Object.entries(request)) form.append(key, String(value));
        form.append(extraSources.length ? 'image[]' : 'image', blob, sourceName || 'source.png');
        for (const [i,uri] of extraSources.entries()) form.append('image[]', await fetch(uri).then(r => r.blob()), 'reference-' + i + '.png');
        if (mask) form.append('mask', await fetch(mask).then(r => r.blob()), 'mask.png');
        const res = await fetchWithRetry('/openai/v1/images/edits', {
          method: 'POST',
          headers: { Authorization: `Bearer ${apiKey}` },
          body: form,
          signal: ctrl.signal,
        }, actionId);
        if (!res.ok) throw new Error(await describeError(res));
        const data = await res.json() as { data?: Array<{ b64_json?: string }>; usage?: OpenAIImageUsageLike };
        receipt = openaiImageUsageReceipt(model, data.usage, true);
        settleInferenceResponse(res, receipt);
        outputUris = (data.data ?? []).filter(d => d.b64_json).map(d => `data:image/${format};base64,${d.b64_json}`);
        if (!outputUris.length) throw new Error('OpenAI returned no image data');
      } else {
        const res = await fetchWithRetry('/openai/v1/images/generations', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${apiKey}` },
          body: JSON.stringify(request),
          signal: ctrl.signal,
        }, actionId);
        if (!res.ok) throw new Error(await describeError(res));
        const data = await res.json() as { data?: Array<{ b64_json?: string }>; usage?: OpenAIImageUsageLike };
        receipt = openaiImageUsageReceipt(model, data.usage, false);
        settleInferenceResponse(res, receipt);
        outputUris = (data.data ?? []).filter(d => d.b64_json).map(d => `data:image/${format};base64,${d.b64_json}`);
        if (!outputUris.length) throw new Error('OpenAI returned no image data');
      }

      setResults(outputUris);
      const resultSetId = crypto.randomUUID();
      const timestamp = Date.now();
      const settings = JSON.stringify({ quality, background, format, size, inputCount: isEdit ? 1 + extraSources.length : 0, mask: !!mask, spendConfidence: receipt.confidence, receipt });
      setResultMeta({ prompt, model, imageResolution: size, timestamp, settings, resultSetId });
      outputUris.forEach((dataUri, index) => onGenerated({
        id: crypto.randomUUID(), provider: 'openai', mode: isEdit ? 'image-to-image' : 'text-to-image',
        prompt, model, imageResolution: size, outputUrl: dataUri, inputImageUrl: isEdit ? sourceUri : '',
        inputImageUrls: isEdit ? [sourceUri, ...extraSources] : undefined,
        thumbnailUrl: '', timestamp, count: outputUris.length, settings,
        estimatedCost: receipt.usd == null ? undefined : receipt.usd / outputUris.length,
        resultSetId, resultSetIndex: index, resultSetCount: outputUris.length,
      }));
      onSpend(receipt.usd??receipt.estimatedUsd??0,creativeMeta(model,isEdit?'gpt-image-edit':'gpt-image',receipt,'image',outputUris.length,'tokens'));
    } catch (e) {
      const aborted = e instanceof DOMException && e.name === 'AbortError';
      setError(aborted ? 'Cancelled before the request completed.' : (e instanceof Error ? e.message : 'Generation failed'));
      if (!aborted) throw e; // surfaces to the queue: flashes the chip AND purges this mode
    } finally {
      abortRef.current = null;
      setLoading(false);
    }
  }

  async function describeError(res: Response): Promise<string> {
    const t = await res.text();
    try {
      const j = JSON.parse(t) as { error?: { message?: string } };
      let msg = j.error?.message ?? `OpenAI rejected the request (${res.status})`;
      if (res.status >= 500) msg = `${msg} — OpenAI server error (already retried once). High quality renders fail this way under load; try again or drop to medium.`;
      return res.status === 403 && /verif/i.test(msg)
        ? `${msg} — GPT Image models require API Organization Verification at platform.openai.com`
        : msg;
    } catch { return `OpenAI rejected the request (${res.status}): ${t.slice(0, 200)}`; }
  }

  function handleSubmit() {
    if (!prompt.trim() || loading || sizeError || missingSource) return;
    const job = { mode: queueMode, label: prompt.slice(0, 40), run: runGeneration };
    if (enqueueGeneration) enqueueGeneration(job); else void runGeneration();
  }

  function handleCancel() {
    abortRef.current?.abort();
  }

  return (
    <CloudStudio
      headerLabel={isEdit ? 'GPT · Image Edit' : 'GPT · Text → Image'}
      loading={loading}
      loadingMessage={isEdit ? 'GPT Image is editing your image…' : 'GPT Image is generating…'}
      estimatedWait="~25s"
      onCancel={handleCancel}
      prompt={prompt}
      onPromptChange={setPrompt}
      promptPlaceholder={isEdit ? 'Describe how to change the source image…' : 'Describe the image to generate…'}
      onSavePrompt={onSavePrompt}
      generateLabel={loading ? '⧗ Working…' : isEdit ? '◨ Edit image' : '✦ Generate'}
      onGenerate={handleSubmit}
      generateDisabled={!prompt.trim() || !!sizeError || loading || missingSource}
      error={sizeError ?? error}
      hasResult={!!result}
      tips={
        <GptTips
          title={isEdit ? 'How Image Edit works' : 'How Text → Image works'}
          items={isEdit ? [
            <>Drop the image you want to change, then describe the change — "make the sky stormy", "turn the jacket red".</>,
            <>GPT edits are <strong>guided regeneration</strong>: the whole image is redrawn using yours as strong guidance, so expect small shifts outside the change too.</>,
            <>Chain edits with <strong>↺ Iterate</strong> — each result becomes the next source. Everything lands in the shared Gallery with a GPT badge.</>,
          ] : [
            <>Describe subject, style, and mood in plain language — "a lighthouse in fog, oil painting, warm dusk light". Specific beats long.</>,
            <>Sizes are flexible: presets cover the classics, or type any WIDTHxHEIGHT divisible by 16 (up to 3:1 either way).</>,
            <>Quality tiers change the per-image price — <strong>auto</strong> is the sensible default. Results auto-download and file into the Gallery.</>,
          ]}
        />
      }
      /* ── v6.4.3 (§14) — SOURCE CONTROLS BELONG TO THE SOURCE STAGE ─────────
         Same controls, same handlers, same provider contract — regrouped.

         The order used to be: additional-sources button, clear-additional,
         mask, THEN the primary source image, then its collection picker, then
         the guidance note. So the required input appeared third, beneath two
         optional extras, and the collection picker that fills it sat below it
         detached from the well it populates.

         Now it reads top-down the way the work happens: the primary source and
         the two ways of filling it, then the optional extras, then the mask.
         No workflow, limit or capability is changed. */
      sources={isEdit ? (
        <>
          <div className="gpt-source-stage">
            <SourcePanel
              label="Source image"
              meta={sourceName || 'Required — the image your prompt will edit'}
              previewUrl={sourceUri}
              onFile={setSourceFromFile}
              onDataUri={uri => { setSourceUri(uri); setSourceName('injected.png'); }}
              onClear={() => { setSourceUri(''); setSourceName(''); }}
              height={220}
              autoHeight
              placeholder="Drop the image you want to edit"
            />
            {/* v3.9.3: pull the source straight from a Gallery collection rather
                than hunting for the file on disk. Adjacent to the well it fills. */}
            <div className="gpt-source-actions">
              <ReferencePicker label="Source from collection"
                onPick={uri => { setSourceUri(uri); setSourceName('from-collection.png'); }} />
            </div>
          </div>

          <div className="gpt-source-extras">
            <label className="btn btn-ghost" style={{ fontSize: 11, borderRadius: 999, cursor: 'pointer' }} title="Add more images for this edit">＋ Additional edit sources ({extraSources.length})<input type="file" accept="image/*" multiple style={{ display: 'none' }} onChange={e => { const files = Array.from(e.target.files ?? []); void Promise.all(files.map(file => new Promise<string>(resolve => { const r = new FileReader(); r.onload = () => resolve(String(r.result)); r.readAsDataURL(file); }))).then(setExtraSources); }} /></label>
            {extraSources.length > 0 && <button type="button" className="btn btn-ghost" style={{ fontSize: 11, borderRadius: 999, cursor: 'pointer' }} onClick={() => setExtraSources([])}>Clear additional sources</button>}
          </div>

          <SourcePanel label="Optional mask · transparent area is edited" previewUrl={mask} onDataUri={setMask} onFile={file => { const r = new FileReader(); r.onload = () => setMask(String(r.result)); r.readAsDataURL(file); }} onClear={() => setMask('')} height={100} />

          <div style={{ fontSize: 11, color: 'var(--text-dimmer)', marginTop: 2 }}>
            Guided regional editing: GPT Image uses the source as strong guidance and
            regenerates — it is not pixel-exact inpainting.
          </div>
        </>
      ) : undefined}
      options={
        <>
          <label style={cloudLabel} title="How many images this request returns. Each one is billed.">Outputs <input type="number" min={1} max={10} value={count} onChange={e => setCount(Number(e.target.value))} style={cloudCount} /></label>
          <select value={format} onChange={e => setFormat(e.target.value)} style={cloudPill}>{['png','jpeg','webp'].map(v => <option key={v}>{v}</option>)}</select>
          <select value={background} onChange={e => setBackground(e.target.value)} style={cloudPill}>{['auto','opaque','transparent'].map(v => <option key={v}>{v}</option>)}</select>
          <select value={model} onChange={e => setModel(e.target.value)} style={cloudPill}>
            {models.map(m => <option key={m.id} value={m.id}>{m.label}</option>)}
          </select>
          <select value={sizeSel} onChange={e => setSizeSel(e.target.value)} style={cloudPill}>
            {SIZE_PRESETS.map(s => <option key={s.value} value={s.value}>{s.label}</option>)}
          </select>
          {sizeSel === 'custom' && (
            <input value={customSize} onChange={e => setCustomSize(e.target.value)}
              placeholder="1536x864" spellCheck={false}
              style={{ width: 110, fontSize: 12, fontFamily: 'var(--font-mono)', padding: '6px 10px' }} />
          )}
          <select value={quality} onChange={e => setQuality(e.target.value as never)}
            title="Quality tier (affects per-image price)" style={cloudPill}>
            {imageQualities(model).map(q => <option key={q} value={q}>quality: {q}</option>)}
          </select>
        </>
      }
      queuedCount={queued}
      caption={missingSource
        ? 'Drop a source image above to begin — this tab edits an existing image.'
        : 'Preflight cost: Unknown. Final spend uses reported image/text tokens. GPT Image 2.5 consumption is not predicted with the Image 2 calculator.'}
    >
      {result && <ResultStage resultId={String(resultMeta.resultSetId ?? '')} actions={isEdit?[{label:'Iterate',onClick:uri=>{setSourceUri(uri);setSourceName('previous-result.png');setExtraSources([]);setMask('');}}]:[]} prompt={String(resultMeta.prompt ?? '')} urls={results} baseName="gpt-image" metadata={resultMeta} />}
    </CloudStudio>
  );
}
