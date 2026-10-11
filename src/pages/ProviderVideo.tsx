import {videoQuote,quoteLabel,primaryQuoteLabel} from '../utils/creativeQuote';
import {normalSurfacePriceGate} from '../utils/normalSurfacePricing';
// ── ProviderVideo.tsx (v6.4.2 §20/§27) ───────────────────────────────────────
//
// TWO PROVIDERS, TWO GENUINELY DIFFERENT CONTROL SURFACES.
//
//   Wan 3.0      — duration 2–30s plus `-1` for smart duration, resolution and
//                  ratio, audio ON by default, and seven media slot types whose
//                  legal combinations are documented and mutually exclusive.
//                  Marked PREVIEW by Alibaba.
//   CogVideoX-3  — duration is an enum of exactly 5 or 10, fps 30 or 60,
//                  quality speed/quality, and first/last frame guidance works
//                  only at speed.
//
// This is precisely why §12 forbids a universal Generate composer: xAI's 1–15s
// duration slider is wrong for both of these, and a shared "duration" control
// would have to misrepresent one of them. Each branch renders only what its own
// API accepts, and impossible combinations are blocked here rather than sent.

import { useEffect, useMemo, useRef, useState } from 'react';
import type { HistoryEntry, ProviderRecipe } from '../types';
import { PROVIDER_TINT } from '../providerTints';
import { CloudStudio, cloudPill } from '../components/CloudStudio';
import { Chip, DropdownChip } from '../components/Chip';
import { DurationControl } from '../components/DurationControl';
import { resolveRoster, rosterLabel } from '../utils/rosters';
import type { ProviderConnection } from '../utils/providerConnections';
import { SourcePanel } from '../components/SourcePanel';
import { GptTips } from '../components/GptTips';
import {
  runWanVideo, validateWan27, wanContract, WAN_DURATION_MAX, WAN_DURATION_MIN, WAN_DURATION_SMART,
  WAN_VIDEO_MODELS, WAN_MEDIA_LIMITS, type AlibabaContext, type WanMedia,
} from '../utils/alibaba';
import { submitZaiVideo, pollZaiTask, validateZaiVideo, COGVIDEO_SIZES, ZAI_POLL_MS, ZAI_VIDEO_MODELS } from '../utils/zai';
import { archiveAlibabaResultAsset, archiveRemoteAsset } from '../utils/remoteAsset';
import { progressiveSourceCount } from '../utils/progressiveSources';

interface Props {
  provider: 'alibaba' | 'zai';
  alibabaCtx: AlibabaContext | null;
  zaiKey: string;
  onGenerated: (entry: HistoryEntry) => void;
  onSpend: (usd: number, meta: { model: string; seconds: number | null; confidence?:'derived'|'unknown' }) => void;
  onSavePrompt?: (text: string) => void;
  injectedPrompt?: string;
  injectedImages?: string[];
  injectedVideoUrl?: string;
  injectedAudioUrl?: string;
  injectedRecipe?: ProviderRecipe | null;
  onInjectionConsumed?: () => void;
  /** v6.4.3 (§16.2) — resolves the model roster and its eligibility. */
  connection?: ProviderConnection;
}

const WAN_RESOLUTIONS = ['480P', '720P', '1080P'] as const;
const WAN_RATIOS = ['adaptive', '16:9', '4:3', '1:1', '3:4', '9:16'] as const;

export function ProviderVideoPage({ provider, alibabaCtx, zaiKey, onGenerated, onSpend, onSavePrompt, injectedPrompt, injectedImages, injectedVideoUrl, injectedAudioUrl, injectedRecipe, onInjectionConsumed, connection }: Props) {
  const isWan = provider === 'alibaba';
  const [prompt, setPrompt] = useState('');
  const [firstFrame, setFirstFrame] = useState('');
  const [lastFrame, setLastFrame] = useState('');
  /* ── §7.4 — WAN MODES MIRROR THE DOCUMENTED EXCLUSION, NOT THE ADAPTER ─────
     `validateWanMedia` encodes the provider's own rule: first/last frame is
     mutually exclusive with every reference type. That rule is the source of
     truth here — the modes exist so the user picks a legal shape up front
     instead of discovering it from a rejection two minutes into a paid job.

     `file` and `link` are carried by the adapter's type but are NOT offered:
     the schema being able to hold them is not evidence of a verified workflow. */
  const [wanSourceMode, setWanSourceMode] = useState<'text' | 'frames' | 'reference'>('text');
  const [referenceImages, setReferenceImages] = useState<string[]>([]);
  const [referenceVideo, setReferenceVideo] = useState('');
  const [referenceAudio, setReferenceAudio] = useState('');
  const [seed, setSeed] = useState('');
  const [promptExtend, setPromptExtend] = useState(true);
  const [watermark, setWatermark] = useState(false);
  /* §7.2 — CogVideoX's own modes. First+last frame is accepted only at speed
     quality, which the provider documents; the mode makes that visible rather
     than letting a quality switch silently invalidate the sources. */
  const [zaiMode, setZaiMode] = useState<'text' | 'image' | 'frames'>('text');
  // Wan
  const [resolution, setResolution] = useState<'480P' | '720P' | '1080P'>('1080P');
  const [ratio, setRatio] = useState<string>('adaptive');
  const [duration, setDuration] = useState(5);
  const [smartDuration, setSmartDuration] = useState(false);
  const [audio, setAudio] = useState(true);
  // CogVideoX
  const [zaiDuration, setZaiDuration] = useState<5 | 10>(5);
  const [zaiFps, setZaiFps] = useState<30 | 60>(30);
  const [zaiQuality, setZaiQuality] = useState<'speed' | 'quality'>('speed');
  const [withAudio, setWithAudio] = useState(false);
  const [zaiSize, setZaiSize] = useState<string>('1280x720');

  const [loading, setLoading] = useState(false);
  const [stage, setStage] = useState('');
  const [error, setError] = useState('');
  const [video, setVideo] = useState('');
  const abort = useRef<AbortController | null>(null);

  useEffect(() => {
    if (injectedPrompt) setPrompt(injectedPrompt);
    if (injectedRecipe?.kind === 'wan-video') {
      setModelId(injectedRecipe.model); setWanSourceMode(injectedRecipe.mode);
      setResolution(injectedRecipe.resolution as '480P' | '720P' | '1080P'); setRatio(injectedRecipe.aspectRatio);
      setSmartDuration(injectedRecipe.duration === 'smart');
      if (injectedRecipe.duration !== 'smart') setDuration(injectedRecipe.duration);
      setAudio(injectedRecipe.audio); setPromptExtend(injectedRecipe.promptExtend); setWatermark(injectedRecipe.watermark);
      setSeed(injectedRecipe.seed === undefined ? '' : String(injectedRecipe.seed));
      const images = injectedImages ?? [];
      if (injectedRecipe.mode === 'frames') { setFirstFrame(images[0] ?? ''); setLastFrame(images[1] ?? ''); }
      else if (injectedRecipe.mode === 'reference') {
        setReferenceImages(images);
        if (injectedVideoUrl) setReferenceVideo(injectedVideoUrl);
        if (injectedAudioUrl) setReferenceAudio(injectedAudioUrl);
      }
    } else if (injectedRecipe?.kind === 'cogvideo') {
      setModelId(injectedRecipe.model); setZaiMode(injectedRecipe.mode); setZaiDuration(injectedRecipe.duration);
      setZaiQuality(injectedRecipe.quality); setZaiFps(injectedRecipe.fps); setZaiSize(injectedRecipe.size); setWithAudio(injectedRecipe.audio);
      setFirstFrame(injectedImages?.[0] ?? ''); setLastFrame(injectedImages?.[1] ?? '');
    }
    if (injectedPrompt || injectedImages?.length || injectedVideoUrl || injectedAudioUrl || injectedRecipe) onInjectionConsumed?.();
  }, [injectedPrompt, injectedImages, injectedVideoUrl, injectedAudioUrl, injectedRecipe, onInjectionConsumed]);

  /* ── v6.4.3 (§16.2) — THE MODEL COMES FROM THE REGISTRY ────────────────────
     v6.4.2 hard-coded one id per page, so Wan's second model (`wan3.0-video`)
     existed in the profile registry and was unreachable from the UI. The roster
     is resolved the same way every other picker resolves one, so an unavailable
     model is disabled with its reason rather than silently absent. */
  const roster = useMemo(
    () => resolveRoster(
      isWan ? 'alibaba' : 'zai',
      isWan ? [...WAN_VIDEO_MODELS] : [...ZAI_VIDEO_MODELS],
      connection,
      { modelClass: 'creative',surface:'generate' },
    ),
    [isWan, connection],
  );
  const [modelId, setModelId] = useState<string>(isWan ? 'wan3.0-video-prime' : 'cogvideox-3');
  const model = modelId;
  const contract = wanContract(model);
  const modern = contract.modern;
  const [negative, setNegative] = useState('');
  const maxDuration = modern ? (contract.kind === 'reference' && referenceVideo ? 10 : 15) : WAN_DURATION_MAX;
  /* §16.6 — the lifecycle fact comes from the selected model's profile, so
     switching from Prime to standard updates it rather than showing a sentence
     hard-coded for one of them. */
  const lifecycle = roster.find(r => r.id === model)?.lifecycle;

  /* Media assembled the way each provider expects it, so validation runs
     against the real request rather than a UI approximation. */
  const wanMedia: WanMedia[] = modern ? (
    contract.kind === 'text' ? [] : contract.kind === 'frames' ? [
      ...(firstFrame && !referenceVideo ? [{ type: 'first_frame' as const, url: firstFrame }] : []),
      ...(lastFrame ? [{ type: 'last_frame' as const, url: lastFrame }] : []),
      ...(referenceVideo ? [{ type: 'first_clip' as const, url: referenceVideo }] : []),
      ...(referenceAudio ? [{ type: 'driving_audio' as const, url: referenceAudio }] : []),
    ] : contract.kind === 'edit' ? [
      ...(referenceVideo ? [{ type: 'video' as const, url: referenceVideo }] : []),
      ...referenceImages.filter(Boolean).map(url => ({ type: 'reference_image' as const, url })),
    ] : [
      ...(firstFrame ? [{ type: 'first_frame' as const, url: firstFrame }] : []),
      ...referenceImages.filter(Boolean).map(url => ({ type: 'reference_image' as const, url, ...(referenceAudio ? { reference_voice: referenceAudio } : {}) })),
      ...(referenceVideo ? [{ type: 'reference_video' as const, url: referenceVideo, ...(referenceAudio ? { reference_voice: referenceAudio } : {}) }] : []),
    ]
  ) : [
    ...(firstFrame ? [{ type: 'first_frame' as const, url: firstFrame }] : []),
    ...(lastFrame ? [{ type: 'last_frame' as const, url: lastFrame }] : []),
    ...referenceImages.filter(Boolean).map(url => ({ type: 'reference_image' as const, url })),
    ...(referenceVideo ? [{ type: 'reference_video' as const, url: referenceVideo }] : []),
    ...(referenceAudio ? [{ type: 'reference_audio' as const, url: referenceAudio }] : []),
  ];
  const zaiImages = [firstFrame, lastFrame].filter(Boolean);

  const priceGate=normalSurfacePriceGate(provider,model,'video',alibabaCtx?.deployment.region);
  const [inputVideoSeconds,setInputVideoSeconds]=useState<number>();
  useEffect(()=>{setInputVideoSeconds(undefined);if(!referenceVideo)return;const video=document.createElement('video');video.preload='metadata';let current=true;video.onloadedmetadata=()=>{if(current&&Number.isFinite(video.duration))setInputVideoSeconds(video.duration);};video.src=referenceVideo;return()=>{current=false;video.removeAttribute('src');};},[referenceVideo]);
  const quote=isWan&&(contract.kind!=='edit'||inputVideoSeconds!=null)?videoQuote(provider,model,resolution,contract.kind==='edit'?inputVideoSeconds!:smartDuration?'smart':duration,maxDuration,referenceVideo?inputVideoSeconds:0,alibabaCtx?.deployment.region):null;
  const blocked = !priceGate.ok?priceGate.detail:isWan
    ? (!alibabaCtx ? 'Alibaba needs a region and a Workspace ID on the Connections page before it can be called.' : '')
    : (!zaiKey ? 'Add a Z.ai key on the Connections page.' : '');

  /* The documented impossible combinations, surfaced live as the reason
     Generate is off — not as a 400 after a two-minute wait. */
  const combinationProblem = isWan
    ? validateWan27({model,prompt,media:wanMedia,resolution, duration:contract.kind === 'edit' ? undefined : modern ? duration : smartDuration ? WAN_DURATION_SMART : duration})
    : validateZaiVideo({ prompt, imageUrls: zaiImages, quality: zaiQuality, duration: zaiDuration });

  useEffect(() => {
    // Keep persisted state valid if this shared page switches provider.
    if (!isWan) setWanSourceMode('frames');
  }, [isWan]);

  const run = async () => {
    if (blocked || combinationProblem) return;
    abort.current?.abort();
    abort.current = new AbortController();
    setLoading(true); setError(''); setVideo('');
    const at = Date.now();
    const generationPrompt = prompt.trim();
    let requestIdForRun: string | undefined;
    try {
      let url: string;
      let seconds: number | null = null;
      if (isWan && alibabaCtx) {
        setStage('Submitting to Model Studio…');
        const out = await runWanVideo(alibabaCtx, {
          model,
          prompt: prompt.trim() || undefined,
          media: wanMedia.length ? wanMedia : undefined,
          resolution,
          ratio: modern ? (['text','reference'].includes(contract.kind) && ratio !== 'adaptive' ? ratio as '16:9' : undefined) : ratio as 'adaptive',
          duration: contract.kind === 'edit' ? undefined : modern ? duration : smartDuration ? WAN_DURATION_SMART : duration,
          audio: modern ? undefined : audio,
          negativePrompt: modern ? negative.trim() || undefined : undefined,
          audioUrl: contract.kind === 'text' ? referenceAudio || undefined : undefined,
          promptExtend,
          watermark,
          ...(contract.kind !== 'edit' && seed.trim() ? { seed: Number(seed) } : {}),
        }, {
          signal: abort.current.signal,
          onProgress: p => setStage(`${p.status === 'PENDING' ? 'Queued' : 'Generating'} · ${Math.round(p.elapsedMs / 1000)}s elapsed`),
        });
        url = out.url;
        seconds = out.seconds;
        requestIdForRun = out.requestId;
      } else {
        setStage('Submitting to Z.ai…');
        const id = await submitZaiVideo(zaiKey, {
          prompt: prompt.trim() || undefined,
          imageUrls: zaiImages.length ? zaiImages : undefined,
          quality: zaiQuality,
          withAudio,
          size: zaiSize,
          fps: zaiFps,
          duration: zaiDuration,
        }, abort.current.signal);
        const started = Date.now();
        for (;;) {
          if (abort.current.signal.aborted) throw new DOMException('Aborted', 'AbortError');
          const r = await pollZaiTask(zaiKey, id, abort.current.signal);
          setStage(`Generating · ${Math.round((Date.now() - started) / 1000)}s elapsed`);
          if (r.status === 'SUCCESS' && r.videoUrl) { url = r.videoUrl; break; }
          if (r.status === 'FAIL') throw new Error(r.error ?? 'Z.ai reported the job as failed.');
          await new Promise(res => setTimeout(res, ZAI_POLL_MS));
        }
        seconds = zaiDuration;
      }
      // Provider video URLs expire; the Gallery bytes are the canonical asset.
      setStage('Filing into the Gallery…');
      const archived = isWan
        ? await archiveAlibabaResultAsset(url, abort.current.signal)
        : await archiveRemoteAsset(url, abort.current.signal);
      setVideo(archived);
      /* ⚠️ v6.4.4 (§3.4) — CANONICAL `outputUrl`, AND NO CAST.
         Same defect as the image page: `videoUrl` written through
         `as unknown as HistoryEntry`, so the Gallery — which reads `outputUrl`
         — had a record it could not display for a video that archived fine. */
      const imageSources = [firstFrame, lastFrame, ...referenceImages].filter(Boolean);
      const hasSourceMedia = imageSources.length > 0 || Boolean(referenceVideo);
      const entry: HistoryEntry = {
        id: `${at}-${Math.random().toString(36).slice(2, 7)}`,
        provider,
        mode: hasSourceMedia ? 'image-to-video' : 'text-to-video',
        prompt: generationPrompt,
        inputImageUrl: imageSources[0] ?? '',
        ...(imageSources.length > 1 ? { inputImageUrls: imageSources } : {}),
        ...(referenceVideo ? { inputVideoUrl: referenceVideo } : {}),
        ...(referenceAudio ? { inputAudioUrl: referenceAudio } : {}),
        outputUrl: archived,
        timestamp: at,
        model,
        ...(seconds ? { duration: seconds } : {}),
        ...(isWan ? { resolution } : { resolution: zaiSize }),
        ...(isWan && ratio !== 'adaptive' ? { aspectRatio: ratio } : {}),
        ...(requestIdForRun ? { providerRequestId: requestIdForRun } : {}),
        costEstimated: true,
        originSurface: `${provider}-video`,
        providerRecipe: isWan ? {
          kind: 'wan-video', mode: wanSourceMode, model, mediaTypes: wanMedia.map(m => m.type),
          duration: smartDuration ? 'smart' : duration, resolution, aspectRatio: ratio,
          audio, promptExtend, seed: seed.trim() ? Number(seed) : undefined, watermark,
        } : {
          kind: 'cogvideo', mode: zaiMode, model, duration: zaiDuration,
          quality: zaiQuality, fps: zaiFps, size: zaiSize, audio: withAudio,
        },
      };
      onGenerated(entry);
      // Only observed duration and exact applicable billing dimensions settle
      // as derived spend. Missing input/output duration remains Unknown.
      const observed=isWan&&seconds!=null?videoQuote(provider,model,resolution,seconds,maxDuration,referenceVideo?inputVideoSeconds:0,alibabaCtx?.deployment.region):null;
      const known=observed&&observed.minUsd===observed.maxUsd;
      onSpend(known?observed.minUsd:0,{model,seconds,confidence:known?'derived':'unknown'});
    } catch (e) {
      if ((e as Error)?.name !== 'AbortError') setError(e instanceof Error ? e.message : String(e));
    } finally {
      setLoading(false); setStage('');
    }
  };

  return (
    <CloudStudio
      accent={PROVIDER_TINT[provider]}
      sourcesLayout="inline"
      boundedResult
      headerIcon="▶"
      headerLabel={isWan ? 'Alibaba · Video' : 'Z.ai · Video'}
      loading={loading}
      loadingMessage={stage || 'Generating…'}
      estimatedWait={isWan ? '~1–5 min' : '~1–3 min'}
      onCancel={() => abort.current?.abort()}
      /* §16.6 — ONE treatment. v6.4.2 rendered a full-width notice panel AND
         repeated the same preview sentence in Tips, in two different visual
         languages. The shell's notice slot now carries only a real blocker; the
         lifecycle fact is a compact status pill beside the header. */
      notice={blocked || undefined}
      headerAside={lifecycle && lifecycle !== 'ga'
        ? <span className="cloud-lifecycle-note" title="Provider lifecycle status for the selected model">◷ {lifecycle}</span>
        : undefined}
      tipsRevision={`${model}:${quoteLabel(quote)}`}
      tips={
        <GptTips
          title={isWan ? model : 'CogVideoX-3'}
          items={isWan && modern ? [
            <>This model uses its own media contract. No smart duration or Wan 3.0 audio toggle.</>,
            <>720P / 1080P · {contract.kind === 'edit' ? 'input-derived duration' : `2–${maxDuration}s`} · async provider task.</>,
            <>{quoteLabel(quote)} · {quote?.basis} · verified {quote?.checkedAt??'unavailable'}. No sibling price is substituted.</>,
            <>{contract.kind==='frames'?'Use first/last frames, optional driving audio, or a first clip; provider-supported combinations are enforced before dispatch.':contract.kind==='edit'?'Editing uses the input clip duration; upload it before a numeric estimate is possible.':'Negative prompt and prompt enhancement follow this exact model contract.'}</>,
          ] : isWan ? [
            <><strong>Model:</strong> Prime is the high-speed path; standard trades speed for fidelity.</>,
            <>Duration runs <strong>2 to 30 seconds</strong> on the slider, or let the model choose with smart duration.</>,
            <><strong>Audio is on by default</strong> and does not change the price.</>,
            <>First and last frame guidance <strong>cannot be combined</strong> with reference media — Alibaba rejects it, so this page blocks it.</>,
            <>{model} · {contract.kind} workflow. Maximum {maxDuration}s; {modern?'720P / 1080P':'480P / 720P / 1080P'}. {modern?'Negative prompt and prompt enhancement follow this exact model contract.':''}</>,
            <>{quoteLabel(quote)} · {quote?.basis} · verified {quote?.checkedAt??'unavailable'}. Runtime spend is recorded separately.</>,
            <>Reference video supports Wan’s editing/extension-shaped workflows; source modes remain mutually exclusive.</>,
            <>The result URL expires in <strong>24 hours</strong>, so the clip is filed into the Gallery immediately.</>,
          ] : [
            <>One model here — <strong>CogVideoX-3</strong> — so the Model row states it rather than offering a choice that does not exist.</>,
            <>Clips are <strong>5 or 10 seconds</strong> — there is nothing in between, so there is no slider here.</>,
            <>First and last frame guidance works <strong>only at speed quality</strong>.</>,
            <>Audio is <strong>off</strong> unless you turn it on.</>,
            <>Prompts are limited to <strong>512 characters</strong> on this endpoint.</>,
          ]}
        />
      }
      sources={
        <>
          {isWan && !modern && (
            <div className="provider-source-mode" aria-label="Wan source type">
              <Chip active={wanSourceMode === 'text'}
                onClick={() => { setWanSourceMode('text'); setFirstFrame(''); setLastFrame(''); setReferenceImages([]); setReferenceVideo(''); setReferenceAudio(''); }}
                title="Prompt only. Wan generates the whole clip.">Text → Video</Chip>
              <Chip active={wanSourceMode === 'frames'}
                onClick={() => { setWanSourceMode('frames'); setReferenceImages([]); setReferenceVideo(''); setReferenceAudio(''); }}
                title="Pin the opening and/or closing frame. Cannot be combined with reference media.">Frame-conditioned</Chip>
              <Chip active={wanSourceMode === 'reference'}
                onClick={() => { setWanSourceMode('reference'); setFirstFrame(''); setLastFrame(''); }}
                title="Guide with reference images, a reference video to extend or edit, and reference audio. Cannot be combined with fixed frames.">Reference media</Chip>
            </div>
          )}
          {/* ── §7.2 — COGVIDEOX MODES, DISCOVERABLE ────────────────────────
              The three supported workflows were reachable only by guessing
              which wells to fill. They are now named, and the one documented
              restriction is enforced by the mode rather than discovered from a
              rejection: first+last frame is accepted ONLY at speed quality, so
              choosing it selects speed and choosing quality leaves it. */}
          {!isWan && (
            <div className="provider-mode-row">
              <Chip active={zaiMode === 'text'}
                onClick={() => { setZaiMode('text'); setFirstFrame(''); setLastFrame(''); }}
                title="Prompt only.">Text → Video</Chip>
              <Chip active={zaiMode === 'image'}
                onClick={() => { setZaiMode('image'); setLastFrame(''); }}
                title="One source image becomes the opening of the clip.">Image → Video</Chip>
              <Chip active={zaiMode === 'frames'}
                onClick={() => { setZaiMode('frames'); setZaiQuality('speed'); }}
                title="Pin the first and last frame. CogVideoX accepts this only at speed quality, so selecting it switches quality to speed.">
                First + Last frame
              </Chip>
            </div>
          )}
          <div className="provider-source-wells">
            {((isWan && (modern ? ['frames','reference'].includes(contract.kind) : wanSourceMode === 'frames')) || (!isWan && zaiMode !== 'text')) && Array.from({
              length: (modern && contract.kind === 'reference') || (!isWan && zaiMode === 'image') ? 1 : progressiveSourceCount([firstFrame, lastFrame], 2),
            }, (_, index) => index === 0 ? (
              <SourcePanel
                key="first"
                label={isWan ? 'First frame' : 'First frame / source image'}
                meta="optional"
                previewUrl={firstFrame || undefined}
                height={150}
                onFile={file => { const r = new FileReader(); r.onload = () => setFirstFrame(String(r.result)); r.readAsDataURL(file); }}
                onDataUri={setFirstFrame}
                onClear={() => { setFirstFrame(''); setLastFrame(''); }}
              />
            ) : (
              <SourcePanel
                key="last"
                label="Last frame"
                meta={isWan ? 'optional' : 'optional — speed quality only'}
                previewUrl={lastFrame || undefined}
                height={150}
                onFile={file => { const r = new FileReader(); r.onload = () => setLastFrame(String(r.result)); r.readAsDataURL(file); }}
                onDataUri={setLastFrame}
                onClear={() => setLastFrame('')}
              />
            ))}
            {isWan && (modern || wanSourceMode === 'reference') && (
              <>
                {/* Up to the provider's own limit, revealed progressively. The
                    cap comes from WAN_MEDIA_LIMITS, not a number typed here. */}
                {(!modern || ['reference','edit'].includes(contract.kind)) && Array.from({ length: progressiveSourceCount(referenceImages, modern ? 5 : WAN_MEDIA_LIMITS.reference_image) }, (_, i) => (
                  <SourcePanel
                    key={`ref-${i}`}
                    label={`Reference image ${i + 1}`}
                    meta={i === 0 ? `optional · up to ${WAN_MEDIA_LIMITS.reference_image}` : 'optional'}
                    previewUrl={referenceImages[i] || undefined}
                    height={150}
                    onFile={file => { const r = new FileReader(); r.onload = () => setReferenceImages(prev => { const n = [...prev]; n[i] = String(r.result); return n.filter(Boolean); }); r.readAsDataURL(file); }}
                    onDataUri={uri => setReferenceImages(prev => { const n = [...prev]; n[i] = uri; return n.filter(Boolean); })}
                    onClear={() => setReferenceImages(prev => prev.filter((_, j) => j !== i))}
                  />
                ))}
                {contract.kind !== 'text' && <SourcePanel
                  label={contract.kind === 'frames' ? 'First clip · continuation' : contract.kind === 'edit' ? 'Video to edit' : 'Reference video'}
                  meta="optional · extend or edit an existing clip"
                  previewUrl={referenceVideo || undefined}
                  height={150}
                  accept="video/*"
                  onFile={file => { const r = new FileReader(); r.onload = () => setReferenceVideo(String(r.result)); r.readAsDataURL(file); }}
                  onDataUri={setReferenceVideo}
                  onClear={() => setReferenceVideo('')}
                />}
                {contract.kind !== 'edit' && <SourcePanel
                  label={contract.kind === 'frames' ? 'Driving audio' : contract.kind === 'reference' ? 'Reference voice' : 'Audio URL'}
                  meta="optional · drives motion and timing"
                  previewUrl={referenceAudio || undefined}
                  height={150}
                  accept="audio/*"
                  onFile={file => { const r = new FileReader(); r.onload = () => setReferenceAudio(String(r.result)); r.readAsDataURL(file); }}
                  onDataUri={setReferenceAudio}
                  onClear={() => setReferenceAudio('')}
                />}
              </>
            )}
          </div>
        </>
      }
      prompt={prompt}
      onPromptChange={setPrompt}
      promptPlaceholder={isWan ? 'Describe the shot, the motion, and any audio…' : 'Describe the shot (512 characters max)…'}
      onSavePrompt={onSavePrompt}
      secondaryPrompt={modern ? negative : undefined}
      onSecondaryPromptChange={modern ? setNegative : undefined}
      secondaryPromptPlaceholder="Negative prompt (optional)"
      options={isWan ? (
        <>
          {/* §16.2 — a real Model section, from the registry. */}
          <DropdownChip label={`Model · ${roster.find(r => r.id === model)?.label ?? model}`}
            title="Choose an exact qualified video model and its native media contract."
            value={model}
            options={roster.map(r => ({ value: r.id, label: rosterLabel(r), disabled: !r.eligible }))}
            onChange={v => { setModelId(v); setResolution('1080P'); setDuration(d => Math.min(d,wanContract(v).modern?15:30)); setRatio(wanContract(v).modern?'16:9':'adaptive'); }} />
          <DropdownChip label={`Resolution · ${resolution}`} title={modern ? 'Wan 2.7 supports 720P and 1080P.' : 'Wan 3.0 supports 480P, 720P and 1080P.'}
            value={resolution} options={(modern ? contract.resolutions : WAN_RESOLUTIONS).map(r => ({ value: r, label: r }))} onChange={v => setResolution(v as '1080P')} />
          {(!modern || ['text','reference'].includes(contract.kind)) && <DropdownChip label={`Ratio · ${ratio}`} title="Adaptive follows the source or the prompt; the rest are fixed."
            value={ratio} options={(modern ? WAN_RATIOS.filter(r => r !== 'adaptive') : WAN_RATIOS).map(r => ({ value: r, label: r }))} onChange={setRatio} />}
          {!modern && <Chip active={smartDuration} onClick={() => setSmartDuration(v => !v)}
            title="Let Wan choose the length (its -1 smart duration) instead of fixing it.">
            Smart duration
          </Chip>}
          {/* §16.4 — the SHARED duration control, over Wan's own 2–30s range.
              Same visual language as the xAI video pages; the provider's limits,
              not xAI's 1–15 rule. Ticks every five seconds so the range reads. */}
          {contract.kind !== 'edit' && (modern || !smartDuration) && (
            <DurationControl
              value={duration}
              onChange={setDuration}
              min={WAN_DURATION_MIN}
              max={maxDuration}
              label="Clip duration in seconds"
            />
          )}
          <Chip active={promptExtend} onClick={() => setPromptExtend(v => !v)}
            title="Alibaba rewrites a short prompt into a longer one before generating. On by default at the API.">
            Prompt enhancement
          </Chip>
          <Chip active={watermark} onClick={() => setWatermark(v => !v)}
            title="Adds Alibaba's watermark to the output. Off by default at the API.">
            Watermark
          </Chip>
          {contract.kind !== 'edit' && <input
            value={seed}
            onChange={e => setSeed(e.target.value.replace(/[^0-9]/g, ''))}
            placeholder="Seed (optional)"
            inputMode="numeric"
            style={{ ...cloudPill, width: 130 }}
            title="Fixing the seed makes a run repeatable. Leave blank to let Wan choose."
          />}
          {!modern && <Chip active={audio} onClick={() => setAudio(v => !v)}
            title="Wan generates audio by default, and it does not change the price.">
            Audio
          </Chip>}
        </>
      ) : (
        <>
          {/* §16.2 — one supported model, still stated: an honest identity row
              beats a rail that looks unfinished. */}
          <Chip active={false} onClick={() => {}} title="The only video model Z.ai currently exposes.">
            Model · CogVideoX-3
          </Chip>
          <DropdownChip label={`${zaiDuration}s`} title="CogVideoX-3 generates 5 or 10 second clips. There is no value in between."
            value={String(zaiDuration)} options={[{ value: '5', label: '5 seconds' }, { value: '10', label: '10 seconds' }]}
            onChange={v => setZaiDuration(Number(v) as 5 | 10)} />
          <DropdownChip label={`Quality · ${zaiQuality}`}
            title="First/last frame guidance is accepted only at speed quality, so choosing quality here leaves that mode."
            value={zaiQuality}
            options={[{ value: 'speed', label: 'speed · allows first/last frame' }, { value: 'quality', label: 'quality · single image only' }]}
            onChange={v => {
              const next = v as 'speed' | 'quality';
              setZaiQuality(next);
              // Keep mode and quality consistent rather than letting the request
              // become invalid behind the user's back.
              if (next === 'quality' && zaiMode === 'frames') { setZaiMode('image'); setLastFrame(''); }
            }} />
          <DropdownChip label={`${zaiFps} fps`} title="30 or 60 frames per second."
            value={String(zaiFps)} options={[{ value: '30', label: '30 fps' }, { value: '60', label: '60 fps' }]}
            onChange={v => setZaiFps(Number(v) as 30 | 60)} />
          <DropdownChip label={`Size · ${zaiSize}`} title="CogVideoX-3 output size."
            value={zaiSize} options={[...COGVIDEO_SIZES].map(s => ({ value: s, label: s }))} onChange={setZaiSize} />
          <Chip active={withAudio} onClick={() => setWithAudio(v => !v)} title="Off unless you ask for it.">
            Audio
          </Chip>
        </>
      )}
      generateLabel="Generate video"
      onGenerate={() => void run()}
      generateDisabled={loading || !!blocked || !!combinationProblem}
      caption={`${isWan?primaryQuoteLabel(quote,contract.kind==='edit'?`${inputVideoSeconds??'?'}s input`:smartDuration?`2–${maxDuration}s`:`${duration}s`):'Exact per-video price'}${blocked||combinationProblem?` · ${blocked||combinationProblem}`:''}`}
      error={error}
      hasResult={!!video}
      resultLabel="Result"
      resultMinHeight={320}
    >
      {video && (
        <video src={video} controls playsInline style={{ width: '100%', borderRadius: 12, display: 'block' }} />
      )}
    </CloudStudio>
  );
}
