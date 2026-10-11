import {imageQuote,quoteLabel,primaryQuoteLabel} from '../utils/creativeQuote';
import {normalSurfacePriceGate} from '../utils/normalSurfacePricing';
// ── ProviderImage.tsx (v6.4.2 §19/§27) ───────────────────────────────────────
//
// PROVIDER-NATIVE IMAGE PAGES, NOT A UNIVERSAL COMPOSER.
//
// §12 is explicit that a single Generate composer across providers would have
// to lie about somebody's controls. This file serves two providers because the
// SHELL is shared, but the control surface is switched on `provider` and each
// one exposes only what its own API accepts:
//
//   Qwen Image 3.0 — DashScope synchronous multimodal. 1–3 reference images
//                    for edits), n of 1–6, sizes on the `*` encoding,
//                    negative prompt, seed, prompt extension.
//   GLM-Image      — synchronous, text only, exactly ONE image per call (there
//                    is no `n`), quality hd/standard, its own size enum.
//
// Neither gets a control the other has. That is the point.

import { useEffect, useMemo, useRef, useState } from 'react';
import type { HistoryEntry, ProviderRecipe } from '../types';
import { PROVIDER_TINT } from '../providerTints';
import { CloudStudio, cloudPill } from '../components/CloudStudio';
import { ResultStage } from '../components/ResultStage';
import { Chip, DropdownChip } from '../components/Chip';
import { SourcePanel } from '../components/SourcePanel';
import { GptTips } from '../components/GptTips';
import { runQwenImage, QWEN_IMAGE_MODELS, alibabaImageContract, type AlibabaContext, type CreativePhase } from '../utils/alibaba';
import { resolveRoster, rosterLabel } from '../utils/rosters';
import type { ProviderConnection } from '../utils/providerConnections';
import { glmImage, GLM_IMAGE_SIZES } from '../utils/zai';
import { modelAvailableInRegion } from '../utils/modelProfile';
import { archiveAlibabaResultAsset, archiveRemoteAsset } from '../utils/remoteAsset';
import { progressiveSourceCount } from '../utils/progressiveSources';


interface Props {
  provider: 'alibaba' | 'zai';
  workflow?: 'text-to-image' | 'image-to-image';
  /** Resolved Alibaba deployment; null when region/workspace are incomplete. */
  alibabaCtx: AlibabaContext | null;
  zaiKey: string;
  onGenerated: (entry: HistoryEntry) => void;
  onSpend: (usd: number, meta: { model: string; images: number; confidence?:'derived'|'unknown' }) => void;
  injectedPrompt?: string;
  onPromptConsumed?: () => void;
  onSavePrompt?: (text: string) => void;
  onSaveNegativePrompt?: (text: string) => void;
  injectedNegativePrompt?: string;
  injectedImages?: string[];
  injectedRecipe?: ProviderRecipe | null;
  onInjectionConsumed?: () => void;
  /** v6.4.3 (§16.2) — resolves the model roster and its eligibility. */
  connection?: ProviderConnection;
}

export function ProviderImagePage({ provider, workflow = 'text-to-image', alibabaCtx, zaiKey, onGenerated, onSpend, injectedPrompt, onPromptConsumed, onSavePrompt, onSaveNegativePrompt, injectedNegativePrompt, injectedImages, injectedRecipe, onInjectionConsumed, connection }: Props) {
  const isQwen = provider === 'alibaba';
  const [prompt, setPrompt] = useState('');
  const [negative, setNegative] = useState('');
  const [size, setSize] = useState(isQwen ? 'auto' : '1280x1280');

  const [quality, setQuality] = useState<'hd' | 'standard'>('hd');
  const [refs, setRefs] = useState<string[]>([]);
  const [promptExtend, setPromptExtend] = useState(true);
  const [count, setCount] = useState(1);
  const [seed, setSeed] = useState('');
  const [watermark, setWatermark] = useState(false);
  const [extendMode, setExtendMode] = useState<'direct' | 'agent'>('direct');
  const [thinking, setThinking] = useState(false);
  const [loading, setLoading] = useState(false);
  const [stage, setStage] = useState('');
  const [error, setError] = useState('');
  const [results, setResults] = useState<string[]>([]);
  /** Minted once at completion, per v6.4 (A1). Never rebuilt at render time. */
  const [generation, setGeneration] = useState<{ id: string; prompt: string; model: string; at: number } | null>(null);
  /** Provider request id from the last call, for receipts and diagnostics. */
  const [, setRequestId] = useState<string | undefined>(undefined);
  /* §3.2 — truthful lifecycle, not an invented percentage. */
  const [phase, setPhase] = useState<CreativePhase>('submitting');
  const [elapsed, setElapsed] = useState(0);

  /* ── §3.2 — TRUTHFUL LIFECYCLE, NO INVENTED PERCENTAGE ────────────────────
     Qwen Image is synchronous now, so there is no queue to report and no
     provider percentage to show. The loader says what is actually happening and
     how long it has taken; progress stays indeterminate because the provider
     returns no number and inventing one from elapsed time would be a lie the
     user cannot distinguish from a measurement. */
  const PHASE_LABEL: Record<CreativePhase, string> = {
    submitting: 'Submitting…',
    queued: 'Queued at the provider…',
    processing: 'Generating…',
    retrieving: 'Retrieving and filing into the Gallery…',
    done: 'Done',
  };
  const loaderMessage = stage || `${PHASE_LABEL[phase]}${elapsed > 1500 ? ` · ${Math.round(elapsed / 1000)}s` : ''}`;
  const abort = useRef<AbortController | null>(null);

  useEffect(() => {
    if (injectedPrompt) { setPrompt(injectedPrompt); onPromptConsumed?.(); }
  }, [injectedPrompt, onPromptConsumed]);
  useEffect(() => {
    if (injectedNegativePrompt !== undefined && injectedNegativePrompt !== '') setNegative(injectedNegativePrompt);
    if (injectedImages?.length) setRefs(injectedImages);
    if (injectedRecipe?.kind === 'qwen-image') {
      setModelId(injectedRecipe.model); setSize(injectedRecipe.size); setCount(injectedRecipe.count);
      setPromptExtend(injectedRecipe.promptExtend); setWatermark(injectedRecipe.watermark); setExtendMode(injectedRecipe.promptExtendMode ?? 'direct'); setThinking(injectedRecipe.enableThinking ?? false);
      setSeed(injectedRecipe.seed === undefined ? '' : String(injectedRecipe.seed));
      if (injectedRecipe.negativePrompt !== undefined) setNegative(injectedRecipe.negativePrompt);
    } else if (injectedRecipe?.kind === 'zai-image') {
      setModelId(injectedRecipe.model); setSize(injectedRecipe.size); setQuality(injectedRecipe.quality);
    }
    if (injectedImages?.length || injectedRecipe || injectedNegativePrompt) onInjectionConsumed?.();
  }, [injectedImages, injectedRecipe, injectedNegativePrompt, onInjectionConsumed]);

  /* §16.2 — from the registry, so `qwen-image-3.0-pro` is reachable rather
     than existing only in the profile list. */
  const roster = useMemo(
    () => resolveRoster(isQwen ? 'alibaba' : 'zai',
      isQwen ? [...QWEN_IMAGE_MODELS] : [{ id: 'glm-image', label: 'GLM-Image' }],
      connection, { requiredCreative: 'text-to-image', modelClass: 'creative',surface:'generate' }),
    [isQwen, connection],
  );
  const [modelId, setModelId] = useState<string>(isQwen ? 'qwen-image-3.0' : 'glm-image');
  const model = modelId;
  const imageContract = isQwen ? alibabaImageContract(model) : null;
  const wanImage = model === 'wan2.7-image';
  const maxRefs = imageContract?.maxRefs ?? 0;
  const maxOutputs = imageContract?.maxOutputs ?? 1;
  const modelLabel = roster.find(r => r.id === model)?.label ?? model;
  const sourceProblem = refs.length > maxRefs ? `Remove extra references: ${modelLabel} supports ${maxRefs}.` : '';
  const region = alibabaCtx?.deployment.region;
  /* §14 — availability is per model per region. US (Virginia) does not offer
     Qwen Image, so the page says so instead of failing at call time. */
  const unavailableHere = isQwen && region ? modelAvailableInRegion(model, region) === false : false;

  const priceGate=normalSurfacePriceGate(provider,model,'image',region);
  const quote=isQwen?imageQuote(provider,model,size,refs.length,count,region):null;
  useEffect(()=>{if(refs.length&&extendMode==='agent')setExtendMode('direct');if(!promptExtend&&thinking)setThinking(false);},[refs.length,extendMode,promptExtend,thinking]);
  const blocked = !priceGate.ok?priceGate.detail:isQwen
    ? (!alibabaCtx
      ? 'Alibaba needs a region and a Workspace ID on the Connections page before it can be called.'
      : sourceProblem ? sourceProblem : unavailableHere
        ? `${modelLabel} is not offered in ${region}. Connect a workspace in another region to use it.`
        : '')
    : (!zaiKey ? 'Add a Z.ai key on the Connections page.' : '');

  const run = async () => {
    if (blocked || !prompt.trim() || (isQwen && workflow === 'image-to-image' && refs.length === 0)) return;
    abort.current?.abort();
    abort.current = new AbortController();
    setLoading(true); setError(''); setResults([]); setGeneration(null);
    setStage(isQwen ? 'Submitting to Model Studio…' : quality === 'hd' ? 'Generating at hd — this takes around 20 seconds…' : 'Generating…');
    const at = Date.now();
    // Captured once so the archived record describes the call that ran, not
    // whatever the composer holds by the time it finishes.
    const generationPrompt = prompt.trim();
    let requestIdForRun: string | undefined;
    try {
      let urls: string[];
      if (isQwen && alibabaCtx) {
        const out = await runQwenImage(alibabaCtx, {
          model, prompt: prompt.trim(),
          images: refs.length ? refs : undefined,
          size: size === 'auto' ? undefined : size,
          negativePrompt: wanImage ? undefined : negative.trim() || undefined,
          promptExtend: wanImage ? undefined : promptExtend,
          ...(model === 'qwen-image-2.1-pro' ? { promptExtendMode: extendMode, enableThinking: thinking } : {}),
          n: count,
          ...(!wanImage && seed.trim() ? { seed: Number(seed) } : {}),
          watermark,
        }, {
          signal: abort.current.signal,
          onProgress: p => { setPhase(p.phase); setElapsed(p.elapsedMs); },
        });
        urls = out.urls;
        requestIdForRun = out.requestId;
        setRequestId(out.requestId);
      } else {
        const out = await glmImage(zaiKey, { prompt: prompt.trim(), quality, size }, abort.current.signal);
        urls = [out.url];
      }
      /* ⚠️ ARCHIVE IMMEDIATELY. Qwen URLs expire in 24 hours and GLM's in 30
         days, so a provider URL is never the canonical asset — the Gallery
         bytes are. This converts to a data URI before anything is displayed. */
      setStage('Filing into the Gallery…');
      const archived = await Promise.all(urls.map(u => isQwen
        ? archiveAlibabaResultAsset(u, abort.current?.signal)
        : archiveRemoteAsset(u, abort.current?.signal)));
      setResults(archived);
      setGeneration({ id: crypto.randomUUID(), prompt: prompt.trim(), model, at });
      /* ⚠️ v6.4.4 (§3.4) — CANONICAL `outputUrl`, AND NO CAST TO HIDE IT.
         These records used `imageUrl` and were forced through
         `as unknown as HistoryEntry`. The Gallery reads `outputUrl`, so a real
         generation archived real bytes into a record the Gallery could not
         display — the owner's "GLM generated, Gallery blank" exactly. The cast
         is what let a wrong shape compile; without it TypeScript enforces the
         contract, including `inputImageUrl`, which is required. */
      const setId = archived.length > 1 ? `${at}-set` : undefined;
      archived.forEach((uri, index) => {
        const entry: HistoryEntry = {
          id: `${at}-${Math.random().toString(36).slice(2, 7)}`,
          provider,
          mode: refs.length ? 'image-to-image' : 'text-to-image',
          prompt: generationPrompt,
          // Required by the contract: the first reference for an edit, empty
          // for a pure generation. Not optional, and no longer cast away.
          inputImageUrl: refs[0] ?? '',
          ...(refs.length > 1 ? { inputImageUrls: refs } : {}),
          outputUrl: uri,
          timestamp: at,
          model,
          ...(negative.trim() ? { negativePrompt: negative.trim() } : {}),
          ...(size !== 'auto' ? { resolution: size } : {}),
          ...(archived.length > 1 ? { count: archived.length } : {}),
          ...(setId ? { resultSetId: setId, resultSetIndex: index, resultSetCount: archived.length } : {}),
          ...(requestIdForRun ? { providerRequestId: requestIdForRun } : {}),
          // Gallery estimates stay separate from observed ledger derivation.
          costEstimated: true,
          originSurface: isQwen ? (workflow === 'image-to-image' ? 'alibaba-image-edit' : 'alibaba-image') : 'zai-image',
          providerRecipe: isQwen ? {
            kind: 'qwen-image', workflow, model, size, referenceCount: refs.length,
            count, negativePrompt: negative.trim() || undefined, promptExtend,
            seed: seed.trim() ? Number(seed) : undefined, watermark, ...(model === 'qwen-image-2.1-pro' ? {promptExtendMode:extendMode,enableThinking:thinking}:{}),
          } : { kind: 'zai-image', model, size, quality },
        };
        onGenerated(entry);
      });
      // Derive only from exact rates and observed output count. Auto tier
      // ambiguity remains Unknown; an estimate is never provider-reported USD.
      const observed=isQwen?imageQuote(provider,model,size,refs.length,archived.length,alibabaCtx?.deployment.region):null;
      const known=observed&&observed.minUsd===observed.maxUsd;
      onSpend(known?observed.minUsd:0,{model,images:archived.length,confidence:known?'derived':'unknown'});
    } catch (e) {
      if ((e as Error)?.name !== 'AbortError') setError(e instanceof Error ? e.message : String(e));
    } finally {
      setLoading(false); setStage('');
    }
  };

  return (
    <CloudStudio
      /* §3.1 — the space's own accent, so the loader matches the page. */
      accent={PROVIDER_TINT[provider]}
      /* §5 — multi-source wells flow inline rather than stacking. */
      sourcesLayout="inline"
      boundedResult
      headerIcon="✦"
      headerLabel={isQwen ? `Alibaba · ${workflow === 'image-to-image' ? 'Image → Image' : 'Text → Image'}` : 'Z.ai · Text → Image'}
      loading={loading}
      loadingMessage={loaderMessage}
      estimatedWait={isQwen ? '~20–60s' : quality === 'hd' ? '~20s' : '~8s'}
      onCancel={() => abort.current?.abort()}
      notice={blocked || undefined}
      tipsRevision={`${model}:${workflow}:${maxRefs}:${maxOutputs}:${quoteLabel(quote)}`}
      tips={
        <GptTips
          title={isQwen ? modelLabel : 'GLM-Image'}
          items={isQwen ? [
            <>{workflow === 'image-to-image' ? <>Add <strong>up to {maxRefs} ordered source images</strong>; LocAI never truncates extras.</> : <>This tab generates from text. Use <strong>Image → Image</strong> when you want source references.</>}</>,
            <>Up to <strong>{maxOutputs} results</strong> in one call. Each is billed. Sizes: {imageContract?.sizes.join(', ')}.</>,
            <>{wanImage?'No negative-prompt control is documented for this exact model.':'Negative prompt excludes unwanted elements. Prompt enhancement expands your description.'}{model==='qwen-image-2.1-pro'?' Direct enhancement works with references; Agent enhancement is text only. Enhanced reasoning requires prompt enhancement.':''}</>,
            <>{quoteLabel(quote)} · {quote?.basis} · verified {quote?.checkedAt??'unavailable'}.</>,
            <>Result URLs expire after <strong>24 hours</strong>, so every image is filed into the Gallery the moment it arrives.</>,
            <>Availability and price both follow your connected <strong>region</strong>.</>,
          ] : [
            <>GLM-Image is <strong>text to image only</strong> — there is no edit endpoint.</>,
            <>One call returns <strong>exactly one image</strong>; there is no count control to offer.</>,
            <><strong>hd</strong> is the default and takes around 20 seconds; standard is faster.</>,
            <>Custom sizes must be 1024–2048px per side and divisible by 32.</>,
          ]}
        />
      }
      /* Qwen takes 1–3 references, so three slots are rendered. GLM-Image has
         no edit path at all and therefore gets no source panel — an empty one
         would advertise a capability the provider does not have. */
      /* ── §16.5 — PROGRESSIVE SOURCE WELLS ──────────────────────────────────
         v6.4.2 rendered all three reference slots up front, which reads as three
         REQUIRED inputs on a page whose references are optional — and crushed
         the rail on a short viewport. Only the next useful slot is shown; the
         one after it appears once this one is populated. Provider rules are
         unchanged: still 1–3, still optional, still what turns generation into
         an edit. */
      sources={isQwen && workflow === 'image-to-image' ? (
        <>
          <div className="provider-source-wells">
          {Array.from({ length: progressiveSourceCount(refs, maxRefs) }, (_, i) => (
            <SourcePanel
              key={i}
              label={`Reference ${i + 1}`}
              meta={i === 0 ? 'optional — references make this an edit' : undefined}
              previewUrl={refs[i]}
              height={150}
              onFile={file => {
                const reader = new FileReader();
                reader.onload = () => setRefs(prev => { const next = [...prev]; next[i] = String(reader.result); return next.filter(Boolean); });
                reader.readAsDataURL(file);
              }}
              onDataUri={uri => setRefs(prev => { const next = [...prev]; next[i] = uri; return next.filter(Boolean); })}
              onClear={() => setRefs(prev => prev.filter((_, j) => j !== i))}
            />
          ))}
          </div>
          {refs.length > 0 && refs.length < maxRefs && (
            <div className="src-progressive-hint">
              {refs.length} of {maxRefs} references · the next slot appears as you fill this one
            </div>
          )}
          {refs.length >= maxRefs && (
            <div className="src-progressive-hint">
              The selected model accepts at most {maxRefs} references. Remove one to add another.
            </div>
          )}
        </>
      ) : undefined}
      prompt={prompt}
      onPromptChange={setPrompt}
      promptPlaceholder={isQwen && workflow === 'image-to-image' ? 'Describe what to change about the source images…' : 'Describe the image to generate…'}
      onSavePrompt={onSavePrompt}
      secondaryPrompt={isQwen && !wanImage ? negative : undefined}
      onSecondaryPromptChange={isQwen ? setNegative : undefined}
      secondaryPromptPlaceholder="Negative prompt — what should not appear (optional)"
      onSaveSecondaryPrompt={isQwen && onSaveNegativePrompt ? () => onSaveNegativePrompt(negative.trim()) : undefined}
      options={
        <>
          {isQwen ? (
            <DropdownChip label={`Model · ${roster.find(r => r.id === model)?.label ?? model}`}
              title="Exact image models available in the connected region."
              value={model}
              options={roster.map(r => ({ value: r.id, label: rosterLabel(r), disabled: !r.eligible }))}
              onChange={v => { setModelId(v); const c = alibabaImageContract(v); setCount(n => Math.min(n, c.maxOutputs)); setSize(c.sizes[0]); }} />
          ) : (
            /* One supported model — stated, not hidden, so the rail reads as
               finished rather than missing a section. */
            <Chip active={false} onClick={() => {}} title="The only image model Z.ai currently exposes.">
              Model · GLM-Image
            </Chip>
          )}
          <DropdownChip
            label={size === 'auto' ? 'Size · auto' : `Size · ${size}`}
            title={isQwen ? (imageContract!.compatible ? 'Width × height in pixels; auto lets the model choose.' : 'DashScope encodes sizes with an asterisk. Auto lets the model choose.') : 'GLM-Image size enum, or a custom size divisible by 32.'}
            value={size}
            options={(isQwen ? imageContract!.sizes : [...GLM_IMAGE_SIZES]).map(s => ({ value: s, label: s }))}
            onChange={setSize}
          />
          {isQwen ? (
            <>
              <DropdownChip label={`Outputs · ${count}`} value={String(count)}
                options={Array.from({ length: maxOutputs }, (_, i) => ({ value: String(i + 1), label: String(i + 1) }))}
                onChange={v => setCount(Number(v))} />
              {!wanImage && <Chip active={promptExtend} onClick={() => setPromptExtend(v => !v)}
                title="Alibaba rewrites a short prompt into a longer one before generating. On by default at the API.">
                Prompt enhancement
              </Chip>}
              {model === 'qwen-image-2.1-pro' && <>
                <DropdownChip label={`Enhancement mode · ${extendMode}`} value={extendMode} options={[{value:'direct',label:'Direct'},{value:'agent',label:'Agent · text only',disabled:refs.length > 0}]} onChange={v => setExtendMode(v as 'direct' | 'agent')} />
                <Chip active={thinking} onClick={() => { setThinking(v => !v); setPromptExtend(true); }} title="Enhanced reasoning requires prompt enhancement.">Enhanced reasoning</Chip>
              </>}
              <Chip active={watermark} onClick={() => setWatermark(v => !v)} title="Ask Alibaba to apply its watermark.">Watermark</Chip>
              {!wanImage && <input value={seed} onChange={e => setSeed(e.target.value.replace(/[^0-9]/g, ''))} placeholder="Seed · random" inputMode="numeric" style={{ ...cloudPill, width: 104 }} />}
            </>
          ) : (
            <DropdownChip
              label={`Quality · ${quality}`}
              title="hd is GLM-Image's own default and takes noticeably longer."
              value={quality}
              options={[{ value: 'hd', label: 'hd · slower, default' }, { value: 'standard', label: 'standard · faster' }]}
              onChange={v => setQuality(v as 'hd' | 'standard')}
            />
          )}
        </>
      }
      generateLabel="Generate"
      onGenerate={() => void run()}
      generateDisabled={loading || !prompt.trim() || !!blocked || (isQwen && workflow === 'image-to-image' && refs.length === 0)}
      caption={blocked || (isQwen?primaryQuoteLabel(quote,`${count} image${count===1?'':'s'}`):'Exact per-image price')}
      error={error}
      hasResult={results.length > 0}
      resultLabel={results.length > 1 ? `${results.length} results` : 'Result'}
    >
      {results.length > 0 && generation && (
        <ResultStage
          resultId={generation.id}
          urls={results}
          prompt={generation.prompt}
          baseName={isQwen ? 'qwen-image' : 'glm-image'}
          metadata={{ prompt: generation.prompt, model: generation.model, timestamp: generation.at }}
        />
      )}
    </CloudStudio>
  );
}
