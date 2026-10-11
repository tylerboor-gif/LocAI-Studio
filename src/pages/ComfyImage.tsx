import { useState, useEffect, useRef } from 'react';
import { CollectionSlot } from '../components/CollectionSlot';
import { PromptDrawerChip } from '../components/PromptDrawer';
import { ReferencePicker } from '../components/ReferencePicker';
import { APP_VERSION, type HistoryEntry } from '../types';
import { SourcePanel } from '../components/SourcePanel';
import { ResultPanel } from '../components/ResultPanel';
import { MaskCanvas } from '../components/MaskCanvas';
import { GptTips } from '../components/GptTips';
import { downloadDataUri } from '../utils/download';
import { announceGpuBusy } from '../surface/tier';
import {
  buildGraph, buildFaceSwapJob, runComfyJob, uploadImage, interruptComfy, openProgressSocket, freeComfyCache,
  newClientId, explainComfyError, describeComfySettings, inferComfyArch,
  COMFY_ARCH_DEFAULTS,
  type ComfyUIState, type ComfyCatalog, type ComfyProgress,
} from '../utils/comfy';

// ── unComfy — the ComfyUI space (v3.2) ───────────────────────────────────────
// One component, three surfaces: text → image, image → image, inpaint.
//
// The point of this page is that it is NOT ComfyUI. Comfy's node graph is a
// programming language wearing a diagram costume; everything it exposes as
// wires and boxes is exposed here as a labelled control with a sentence
// explaining what it does. The graph is generated in utils/comfy.ts at send
// time and the user never sees it — unless they want to, in which case the
// settings rail lets them paste their own and we substitute into it instead.

interface Props {
  variant: 'txt2img' | 'img2img' | 'inpaint';
  state: ComfyUIState;
  catalog: ComfyCatalog;
  connected: boolean;
  prompt: string;
  setPrompt: (v: string) => void;
  negative: string;
  setNegative: (v: string) => void;
  onStateChange: (patch: Partial<ComfyUIState>) => void;
  onGenerated: (entry: HistoryEntry) => void;
  onSavePrompt?: (text: string, extras: { negativePrompt?: string; settings?: string }) => void;
  enqueueGeneration?: (job: { mode: string; label: string; run: () => Promise<void> }) => void;
  queueCounts?: Record<string, number>;
  injectedPrompt?: string;
  onPromptConsumed?: () => void;
  injectedImageUri?: string;
  onImageConsumed?: () => void;
  onOpenBackend?: () => void;
  /** True when the Forge backend is also live — they fight over memory. */
  forgeBusy?: boolean;
  onOpenForge?: () => void;
}

export function ComfyImagePage({
  variant, state, catalog, connected,
  prompt, setPrompt, negative, setNegative,
  onStateChange, onGenerated, onSavePrompt,
  enqueueGeneration, queueCounts,
  injectedPrompt, onPromptConsumed,
  injectedImageUri, onImageConsumed,
  onOpenBackend, forgeBusy, onOpenForge,
}: Props) {
  const [sourceUri, setSourceUri] = useState('');
  const [sourceName, setSourceName] = useState('');
  const [maskUri, setMaskUri] = useState('');
  const [brush, setBrush] = useState(42);
  const [erasing, setErasing] = useState(false);
  const [clearSignal, setClearSignal] = useState(0);
  const [results, setResults] = useState<string[]>([]);
  const [lastSeed, setLastSeed] = useState<number | null>(null);
  const [loading, setLoading] = useState(false);

  /**
   * v5.0 — tell the Surface field this machine's GPU is busy.
   *
   * ARCHITECTURE is explicit that this box may be holding twelve gigabytes of
   * model weights, and a local generation is competing for exactly the silicon
   * the field draws on. A background decoration must never take frames from
   * the thing the user actually asked for, so the field drops to its Calm tier
   * for the duration and restores itself afterwards.
   *
   * Announced through a window event rather than an import so this page keeps
   * knowing nothing about the renderer; the cleanup clears the flag even if the
   * page unmounts mid-generation, which would otherwise leave the field calm
   * forever with no way to find out why.
   */
  useEffect(() => {
    announceGpuBusy(loading);
    return () => announceGpuBusy(false);
  }, [loading]);

  const [progress, setProgress] = useState<ComfyProgress | null>(null);
  const [error, setError] = useState('');
  const [savedFlash, setSavedFlash] = useState(false);
  const [statusNote, setStatusNote] = useState('');
  const consumedRef = useRef('');
  const consumedImgRef = useRef('');
  const abortRef = useRef<AbortController | null>(null);

  const needsSource = variant !== 'txt2img';
  const queueMode = `comfy-${variant}`;
  const queued = queueCounts?.[queueMode] ?? 0;

  useEffect(() => {
    if (!injectedPrompt) { consumedRef.current = ''; return; }
    if (consumedRef.current === injectedPrompt) return;
    consumedRef.current = injectedPrompt;
    setPrompt(injectedPrompt);
    onPromptConsumed?.();
  }, [injectedPrompt, onPromptConsumed, setPrompt]);

  useEffect(() => {
    if (!injectedImageUri) { consumedImgRef.current = ''; return; }
    if (consumedImgRef.current === injectedImageUri) return;
    consumedImgRef.current = injectedImageUri;
    setSourceUri(injectedImageUri);
    setSourceName('from-history.png');
    onImageConsumed?.();
  }, [injectedImageUri, onImageConsumed]);

  function setSourceFromFile(f: File) {
    const r = new FileReader();
    r.onload = () => { setSourceUri(String(r.result)); setSourceName(f.name); setMaskUri(''); setClearSignal(s => s + 1); };
    r.readAsDataURL(f);
  }

  const arch = inferComfyArch(state.unet);
  const archInfo = COMFY_ARCH_DEFAULTS[arch];

  // Everything that must be true before Generate can mean anything. Stated as a
  // list rather than one boolean so the UI can say WHICH thing is missing.
  const missing: string[] = [];
  if (!connected) missing.push('ComfyUI is not running');
  if (!state.unet) missing.push('no model selected');
  if (!state.clip) missing.push('no text encoder selected');
  if (!state.vae) missing.push('no VAE selected');
  if (needsSource && !sourceUri) missing.push('no source image');
  if (variant === 'inpaint' && !maskUri) missing.push('nothing painted');
  const usingCustom = state.useCustomWorkflow && state.customWorkflow.trim().length > 0;
  const blocked = usingCustom ? (!connected || (needsSource && !sourceUri)) : missing.length > 0;

  const fp8Warning = /fp8/i.test(state.unet);

  async function run() {
    setError('');
    setLoading(true);
    setProgress(null);
    const ctrl = new AbortController();
    abortRef.current = ctrl;
    const clientId = newClientId();
    let closeSocket: (() => void) | null = null;
    try {
      closeSocket = openProgressSocket(clientId, patch => {
        setProgress(prev => ({
          progress: 0, step: 0, steps: 0, stage: '', previewDataUri: '', queueAhead: 0,
          ...(prev ?? {}), ...patch,
        }));
      });

      let uploadedSource: string | undefined;
      let uploadedMask: string | undefined;
      if (needsSource && sourceUri) {
        setStatusNote('Sending the source image to ComfyUI…');
        uploadedSource = await uploadImage(sourceUri, `locai-src-${Date.now()}.png`);
      }
      if (variant === 'inpaint' && maskUri) {
        uploadedMask = await uploadImage(maskUri, `locai-mask-${Date.now()}.png`);
      }
      // A saved face model needs no upload; a one-off photo does.
      let uploadedFace: string | undefined;
      if (state.faceSwapEnabled && !state.faceModel && state.faceSourceUri) {
        setStatusNote('Sending the face photo…');
        uploadedFace = await uploadImage(state.faceSourceUri, `locai-face-${Date.now()}.png`);
      }
      setStatusNote('');

      const seed = state.seedLocked && state.seed >= 0
        ? state.seed
        : Math.floor(Math.random() * 2 ** 31);

      const graph = buildGraph(variant, {
        state, prompt, negative, seed,
        sourceName: uploadedSource, maskName: uploadedMask,
      }, catalog.nodes, catalog.inputNames);

      const res = await runComfyJob(graph, clientId, ctrl.signal);
      let finalImages = res.images;

      // v3.3.1 B1: face swap failed with "Invalid image file" because the swap
      // job's LoadImage reads ComfyUI's INPUT folder, but the base render was
      // saved to the OUTPUT folder — the filename existed nowhere LoadImage
      // looks. Re-upload the finished image (which we already hold as a data
      // URI) into the input folder, and hand the swap that name instead.
      if (state.faceSwapEnabled && (state.faceModel || uploadedFace) && res.images.length) {
        try {
          setStatusNote('Swapping the face…');
          const baseInInput = await uploadImage(res.images[0], `locai-base-${Date.now()}.png`);
          const swapGraph = buildFaceSwapJob(catalog.nodes, state, baseInInput, uploadedFace);
          if (swapGraph) {
            // v3.3.3 B1: the crash is inside the SWAP job's own cleanup, not a
            // later run — ComfyUI's ram_release walks the execution cache and
            // ReActorLoadFaceModel (the saved-face path only) leaves an entry it
            // cannot process. Freeing AFTER the swap (as 3.3.2 did) was too late.
            // Clearing the cache BEFORE the swap means its cleanup pass has no
            // prior dynamic entry to trip over. We free again after, too.
            if (state.faceModel) await freeComfyCache();
            let swapped = false;
            for (let attempt = 0; attempt < 2 && !swapped; attempt++) {
              try {
                // v3.3.6 B1: reuse the SAME clientId so the open progress socket
                // keeps receiving step/preview events through the swap pass.
                // A new clientId left the UI frozen at the end of the base render
                // while the GPU was still working on the face swap.
                const swapRes = await runComfyJob(swapGraph, clientId, ctrl.signal);
                if (swapRes.images.length) { finalImages = swapRes.images; swapped = true; }
              } catch (e) {
                if (ctrl.signal.aborted) throw e;      // user cancelled — stop
                // A saved-face swap can crash ComfyUI's cleanup on the first go;
                // freeing the cache and retrying once clears the poisoned entry.
                if (attempt === 0 && state.faceModel) { await freeComfyCache(); continue; }
                throw e;
              }
            }
            if (state.faceModel) await freeComfyCache();
          }
        } catch (swapErr) {
          // The base image survives. Tell the user the swap alone failed —
          // usually the first-run model download not being finished yet.
          console.warn('[comfy] face swap failed, keeping base image:', swapErr);
          setStatusNote('Face swap failed — kept the original. If this was the first swap, let ReActor finish downloading its models, then try again.');
          setTimeout(() => setStatusNote(''), 6000);
        }
      }

      const res2 = { images: finalImages };
      setResults(res2.images);
      setLastSeed(seed);
      // B6: an unlocked seed stays -1 in the field (random every run, the A1111
      // convention) rather than being overwritten with the number just used —
      // the actual seed is still shown under the result and saved with the entry.
      // Locking captures whatever seed you want to reuse.

      res2.images.forEach((uri, i) => {
        const entry: HistoryEntry = {
          id: crypto.randomUUID(),
          provider: 'comfy',
          mode: needsSource ? 'image-to-image' : 'text-to-image',
          prompt,
          negativePrompt: negative || undefined,
          model: state.unet || 'comfyui',
          imageResolution: `${state.width}x${state.height}`,
          settings: describeComfySettings(state, seed),
          outputUrl: uri,
          inputImageUrl: needsSource ? sourceUri : '',
          thumbnailUrl: '',
          timestamp: Date.now() + i,
          estimatedCost: 0, // your own silicon — this zero is real
          count: 1,
        } as HistoryEntry;
        onGenerated(entry);
      });

      downloadDataUri(finalImages[0], `uncomfy-${Date.now()}.png`, {
        tool: 'grok-studio', version: APP_VERSION, provider: 'comfy',
        mode: needsSource ? 'image-to-image' : 'text-to-image',
        prompt, negativePrompt: negative, model: state.unet,
        imageResolution: `${state.width}x${state.height}`, timestamp: Date.now(),
      });
    } catch (e) {
      const aborted = e instanceof DOMException && e.name === 'AbortError';
      setError(aborted
        ? 'Interrupted — the GPU stopped.'
        : explainComfyError(e instanceof Error ? e.message : 'Generation failed'));
      if (!aborted) throw e;
    } finally {
      closeSocket?.();
      abortRef.current = null;
      setStatusNote('');
      setLoading(false);
    }
  }

  function submit() {
    if (!prompt.trim() || loading || blocked) return;
    const job = { mode: queueMode, label: prompt.slice(0, 40), run };
    if (enqueueGeneration) enqueueGeneration(job); else void run();
  }

  async function cancel() {
    await interruptComfy();      // stops the GPU for real
    abortRef.current?.abort();   // stops us waiting
  }

  const pct = Math.round((progress?.progress ?? 0) * 100);
  const stageText = statusNote || progress?.stage || (progress?.steps
    ? `Sampling · step ${progress.step} of ${progress.steps}`
    : 'Loading the model into memory…');

  return (
    // Accent comes from [data-space="comfy"] in index.css, the same way every
    // other space is themed — one place accents are defined, not two.
    //
    // v3.3.6 B1: progress lives ON the result pane (GenerationShell pattern),
    // not as a top-of-page card that scrolls out of view after the first image.
    // Previous results stay under a veil so subsequent runs never feel like the
    // progress UI "went away."
    <div style={{ width: '100%', display: 'flex', flexDirection: 'column', gap: 16 }}>
      <GptTips
        title={variant === 'txt2img' ? 'How this page works' : variant === 'inpaint' ? 'How inpainting works' : 'How image → image works'}
        items={variant === 'txt2img' ? [
          <>This runs Flux on your own machine through ComfyUI — but you never touch ComfyUI. Start it, leave it, and work here.</>,
          <>Everything ComfyUI exposes as wires and boxes is a labelled control in the right rail. Nothing is hidden from you; it is just named.</>,
          <>Distilled models like <strong>FLUX.2 klein</strong> want about <strong>4 steps at CFG 1</strong>. More steps will not help, and a negative prompt does nothing at CFG 1 — the model was trained without one.</>,
          <>Local generation costs nothing and has no filters or rate limits. The trade is that your Mac does the work, so expect a minute or two per image.</>,
        ] : variant === 'inpaint' ? [
          <>Drop an image, then <strong>paint the area you want changed</strong>. Everything outside the mask is preserved.</>,
          <>Describe only what belongs in the painted area, not the whole picture.</>,
          <>Denoising decides how far the repaint strays from what was there: around 0.5 nudges, 0.9 replaces.</>,
          <>Grow expands the mask outwards by a few pixels, which blends the seam and avoids a visible edge.</>,
        ] : [
          <>FLUX.2 edits by <strong>reference</strong> rather than by denoising from your source, which is why edits keep the subject but can reframe it.</>,
          <>Describe the change you want, not the whole scene — "make the jacket red" works better than a full re-description.</>,
          <>Send any Gallery image here with the ↻ buttons to iterate on earlier work, from any provider.</>,
        ]}
      />

      {!connected && (
        <div className="card" style={{ borderLeft: '3px solid var(--accent)' }}>
          <div style={{ fontSize: 13, fontWeight: 600, marginBottom: 4 }}>ComfyUI is not running</div>
          <div style={{ fontSize: 12, color: 'var(--text-dim)', lineHeight: 1.6, marginBottom: 10 }}>
            This page talks to ComfyUI on your own machine. Nothing here reaches the internet,
            and nothing is billed. Start ComfyUI, then press Reconnect on the Backend tab.
          </div>
          {onOpenBackend && (
            <button className="btn btn-primary" style={{ fontSize: 12 }} onClick={onOpenBackend}>
              Open Backend setup →
            </button>
          )}
        </div>
      )}

      {connected && !catalog.hasGguf && (
        <div className="card" style={{ borderLeft: '3px solid var(--red, #dc2626)' }}>
          <div style={{ fontSize: 13, fontWeight: 600, marginBottom: 4 }}>The GGUF loader is missing</div>
          <div style={{ fontSize: 12, color: 'var(--text-dim)', lineHeight: 1.6 }}>
            ComfyUI is running, but it has no <code>UnetLoaderGGUF</code> node — so it cannot read
            .gguf models, which are the only Flux format that works on Apple Silicon. Install
            <strong> ComfyUI-GGUF</strong> through ComfyUI Manager, restart ComfyUI, then Reconnect.
          </div>
        </div>
      )}

      {connected && fp8Warning && (
        <div className="card" style={{ borderLeft: '3px solid var(--red, #dc2626)' }}>
          <div style={{ fontSize: 13, fontWeight: 600, marginBottom: 4 }}>That model is fp8 — it will not load</div>
          <div style={{ fontSize: 12, color: 'var(--text-dim)', lineHeight: 1.6 }}>
            Apple Silicon has no Float8 dtype, so an fp8 checkpoint fails the moment sampling starts.
            Pick a <strong>.gguf</strong> build of the same model instead. This is the wall, not a setting you can change.
          </div>
        </div>
      )}

      {connected && forgeBusy && (
        <div className="card" style={{ borderLeft: '3px solid var(--accent)' }}>
          <div style={{ fontSize: 13, fontWeight: 600, marginBottom: 4 }}>Forge is also running</div>
          <div style={{ fontSize: 12, color: 'var(--text-dim)', lineHeight: 1.6, marginBottom: 10 }}>
            Two backends holding models at once will exhaust unified memory and one of them will be
            killed mid-render. Unload one before generating here.
          </div>
          {onOpenForge && (
            <button className="btn btn-ghost" style={{ fontSize: 12 }} onClick={onOpenForge}>
              Go to Forge Backend →
            </button>
          )}
        </div>
      )}

      {needsSource && (
        variant === 'inpaint' && sourceUri ? (
          <div className="card">
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 10, flexWrap: 'wrap' }}>
              <span style={{ fontSize: 11, color: 'var(--text-dimmer)', textTransform: 'uppercase', letterSpacing: '0.05em' }}>Mask</span>
              <button className="btn btn-ghost" style={{ fontSize: 11, background: erasing ? 'transparent' : 'var(--accent-bg)', color: erasing ? 'var(--text-dim)' : 'var(--accent-text)' }}
                onClick={() => setErasing(false)}>✎ Paint</button>
              <button className="btn btn-ghost" style={{ fontSize: 11, background: erasing ? 'var(--accent-bg)' : 'transparent', color: erasing ? 'var(--accent-text)' : 'var(--text-dim)' }}
                onClick={() => setErasing(true)}>⌫ Erase</button>
              <label style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 11, color: 'var(--text-dim)' }}>
                Brush
                <input type="range" min={4} max={160} step={2} value={brush}
                  onChange={e => setBrush(Number(e.target.value))}
                  style={{ width: 110, accentColor: 'var(--accent)' }} />
                <span style={{ fontFamily: 'var(--font-mono)', fontSize: 10.5 }}>{brush}</span>
              </label>
              <span style={{ flex: 1 }} />
              <ReferencePicker compact label="Replace from collection" onPick={(uri) => {
                setSourceUri(uri); setSourceName('from-collection.png'); setMaskUri(''); setClearSignal(s => s + 1);
              }} />
              <button className="btn btn-ghost" style={{ fontSize: 11 }} onClick={() => { setClearSignal(s => s + 1); setMaskUri(''); }}>Clear</button>
              <button className="btn btn-ghost" style={{ fontSize: 11 }} onClick={() => { setSourceUri(''); setMaskUri(''); }}>Change image</button>
            </div>
            <MaskCanvas src={sourceUri} brush={brush} erasing={erasing} clearSignal={clearSignal} onMaskChange={setMaskUri} />
          </div>
        ) : (
          <SourcePanel
            label={variant === 'inpaint' ? 'Image to inpaint' : 'Source image'}
            meta={sourceName || 'Required'}
            previewUrl={sourceUri}
            onFile={setSourceFromFile}
            onDataUri={uri => { setSourceUri(uri); setSourceName('injected.png'); }}
            onClear={() => { setSourceUri(''); setSourceName(''); setMaskUri(''); }}
            /* v4.3.1 click-to-size. Rounded DOWN to a multiple of 8 because both
               backends need dimensions divisible by 8 — offering the raw pixel
               size would hand the user a value the sampler then silently
               changes, which is worse than not offering it. */
            onUseSize={(w, h) => onStateChange({
              width: Math.max(8, Math.floor(w / 8) * 8),
              height: Math.max(8, Math.floor(h / 8) * 8),
            })}
            height={248}
            autoHeight
            placeholder={variant === 'inpaint' ? 'Drop the image you want to paint on' : 'Drop a source image'}
            headerExtras={
              <ReferencePicker compact onPick={(uri) => {
                setSourceUri(uri); setSourceName('from-collection.png'); setMaskUri('');
              }} />
            }
          />
        )
      )}

      <div className="card">
        <textarea
          value={prompt}
          onChange={e => setPrompt(e.target.value)}
          rows={3}
          placeholder={variant === 'txt2img'
            ? 'Describe the image — subject, style, lighting, lens…'
            : 'Describe the change you want…'}
          style={{ width: '100%', fontSize: 13, lineHeight: 1.55, resize: 'vertical', marginBottom: 8 }}
        />
        {/* At CFG 1 the negative prompt is genuinely inert, so say so rather than
            offering a control that quietly does nothing. */}
        <textarea
          value={negative}
          onChange={e => setNegative(e.target.value)}
          rows={2}
          placeholder={state.cfg <= 1
            ? 'Negative prompt — has no effect at CFG 1 (distilled models ignore it). Raise CFG above 1 to use it.'
            : 'Negative prompt — what to avoid…'}
          style={{
            width: '100%', fontSize: 12, lineHeight: 1.5, resize: 'vertical',
            marginBottom: 10, color: 'var(--text-dim)', opacity: state.cfg <= 1 ? 0.7 : 1,
          }}
        />

        <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
          {state.loras.length > 0 && (
            <span style={{ fontSize: 10.5, color: 'var(--accent-text)', background: 'var(--accent-bg)', borderRadius: 999, padding: '3px 9px' }}>
              {state.loras.length} LoRA{state.loras.length === 1 ? '' : 's'} attached
            </span>
          )}
          {usingCustom && (
            <span style={{ fontSize: 10.5, color: 'var(--accent-text)', background: 'var(--accent-bg)', borderRadius: 999, padding: '3px 9px' }}>
              using your workflow
            </span>
          )}
          {state.faceSwapEnabled && (state.faceModel || state.faceSourceUri) && (
            <span style={{ fontSize: 10.5, color: 'var(--accent-text)', background: 'var(--accent-bg)', borderRadius: 999, padding: '3px 9px' }}>
              ⛆ face: {state.faceModel || 'photo'}
            </span>
          )}
          <CollectionSlot />
          {onSavePrompt && (
            <button className="btn btn-ghost" style={{ fontSize: 12 }} disabled={!prompt.trim()}
              onClick={() => {
                onSavePrompt(prompt.trim(), {
                  negativePrompt: negative.trim() || undefined,
                  settings: JSON.stringify({
                    unet: state.unet, unetIsGguf: state.unetIsGguf,
                    clip: state.clip, clipType: state.clipType, vae: state.vae,
                    sampler: state.sampler, scheduler: state.scheduler,
                    steps: state.steps, cfg: state.cfg, guidance: state.guidance,
                    width: state.width, height: state.height,
                    seed: state.seed, seedLocked: state.seedLocked,
                    denoise: state.denoise, loras: state.loras,
                  }),
                });
                setSavedFlash(true); setTimeout(() => setSavedFlash(false), 1400);
              }}>
              {savedFlash ? '✓ Saved' : '💾 Save prompt'}
            </button>
          )}
          <PromptDrawerChip />
          <span style={{ flex: 1 }} />
          {queued > 0 && (
            <span style={{ fontSize: 10.5, fontWeight: 600, background: 'var(--accent-bg)', color: 'var(--accent-text)', borderRadius: 999, padding: '3px 9px' }}>⧗ {queued}</span>
          )}
          {loading && (
            <button className="btn btn-ghost" style={{ fontSize: 12, color: 'var(--red, #dc2626)' }} onClick={() => void cancel()}>
              ■ Interrupt
            </button>
          )}
          <button className="btn btn-primary" disabled={!prompt.trim() || loading || blocked} onClick={submit}>
            {loading ? '⧗ Generating…' : variant === 'inpaint' ? '✦ Inpaint' : '✦ Generate'}
          </button>
        </div>

        <div style={{ fontSize: 10.5, color: 'var(--text-dimmer)', marginTop: 8, lineHeight: 1.6 }}>
          {missing.length > 0 && !usingCustom
            ? `Not ready — ${missing.join(', ')}. Everything is in the settings rail.`
            : `${state.steps} steps · CFG ${state.cfg} · ${state.width}×${state.height}${state.seedLocked ? ` · seed ${state.seed}` : ''} — runs on your machine, costs nothing`}
          {archInfo.note && missing.length === 0 && (
            <><br /><span style={{ color: 'var(--accent-text)' }}>{archInfo.note}</span></>
          )}
        </div>

        {error && (
          <div style={{ marginTop: 10, fontSize: 12, color: 'var(--red, #dc2626)', background: 'var(--bg3)', borderRadius: 10, padding: '8px 12px', userSelect: 'text', lineHeight: 1.6 }}>
            {error}
          </div>
        )}
      </div>

      <ResultPanel hasResults={results.length > 0 || loading} loading={false} label="Result" minHeight={300} emptyHeight={132}>
        {/* v3.3.6 B1: result pane owns the progress veil. Previous images stay
            under a dimmed layer so a second (or tenth) run never loses the
            progress surface the way a top-of-page card did. */}
        <div style={{ position: 'relative', minHeight: results.length === 0 && loading ? 240 : undefined }}>
          {results.length > 0 && (
            <div style={{
              display: 'grid',
              gridTemplateColumns: results.length > 1 ? 'repeat(auto-fit, minmax(220px, 1fr))' : '1fr',
              gap: 10,
              opacity: loading ? 0.28 : 1,
              transition: 'opacity 0.25s',
              filter: loading ? 'saturate(0.7)' : undefined,
            }}>
              {results.map((uri, i) => (
                <div key={i} style={{ position: 'relative' }}>
                  <img src={uri} alt={`Result ${i + 1}`} style={{ width: '100%', borderRadius: 12, display: 'block' }} />
                  {!loading && (
                    <div style={{ position: 'absolute', top: 8, right: 8, display: 'flex', gap: 6 }}>
                      <button title="Use as source"
                        onClick={() => { setSourceUri(uri); setSourceName('previous-result.png'); setMaskUri(''); setClearSignal(s => s + 1); }}
                        style={{ fontSize: 11, padding: '4px 10px', borderRadius: 999, border: 'none', cursor: 'pointer', background: 'rgba(0,0,0,0.6)', color: '#fff' }}>↺</button>
                      <button title="Download"
                        onClick={() => downloadDataUri(uri, `uncomfy-${Date.now()}.png`, {
                          tool: 'grok-studio', version: APP_VERSION, provider: 'comfy',
                          mode: needsSource ? 'image-to-image' : 'text-to-image',
                          prompt, negativePrompt: negative, model: state.unet,
                          imageResolution: `${state.width}x${state.height}`, timestamp: Date.now(),
                        })}
                        style={{ fontSize: 11, padding: '4px 10px', borderRadius: 999, border: 'none', cursor: 'pointer', background: 'rgba(0,0,0,0.6)', color: '#fff' }}>↓</button>
                    </div>
                  )}
                </div>
              ))}
              {!loading && lastSeed !== null && lastSeed >= 0 && (
                <div style={{ gridColumn: '1 / -1', fontSize: 11, color: 'var(--text-dimmer)', display: 'flex', alignItems: 'center', gap: 8 }}>
                  <span style={{ fontFamily: 'var(--font-mono)' }}>seed {lastSeed}</span>
                  <button className="btn btn-ghost" style={{ fontSize: 10.5, padding: '2px 9px' }}
                    onClick={() => onStateChange({ seed: lastSeed, seedLocked: true })}>🔒 Lock this seed</button>
                </div>
              )}
            </div>
          )}

          {loading && (
            <div style={{
              position: results.length > 0 ? 'absolute' : 'relative',
              inset: results.length > 0 ? 0 : undefined,
              zIndex: 6,
              display: 'flex', flexDirection: 'column',
              alignItems: 'center', justifyContent: 'center',
              gap: 12, padding: '28px 24px',
              background: results.length > 0
                ? 'color-mix(in srgb, var(--bg) 55%, transparent)'
                : 'transparent',
              backdropFilter: results.length > 0 ? 'blur(3px)' : undefined,
              WebkitBackdropFilter: results.length > 0 ? 'blur(3px)' : undefined,
              borderRadius: 12,
              minHeight: results.length > 0 ? undefined : 220,
            }}>
              {progress?.previewDataUri ? (
                <img src={progress.previewDataUri} alt="Denoising preview"
                  style={{
                    maxWidth: '100%', maxHeight: 280, borderRadius: 12,
                    display: 'block', boxShadow: '0 4px 20px rgba(0,0,0,0.18)',
                  }} />
              ) : (
                <div className="loading-bars" style={{ marginBottom: 4 }}>
                  {[1, 2, 3, 4, 5].map(i => <div key={i} className="loading-bar" />)}
                </div>
              )}
              <div style={{
                fontSize: 13, fontWeight: 600, color: 'var(--text)',
                textAlign: 'center', maxWidth: 320, lineHeight: 1.4,
              }}>
                {stageText}
              </div>
              <div style={{ width: 'min(280px, 80%)', display: 'flex', flexDirection: 'column', gap: 6 }}>
                <div style={{ height: 6, borderRadius: 999, background: 'var(--bg3)', overflow: 'hidden' }}>
                  <div style={{
                    width: `${progress?.steps ? pct : Math.min(92, 12 + (progress?.step ?? 0) * 4)}%`,
                    height: '100%', background: 'linear-gradient(90deg, var(--accent), var(--accent-dim, var(--accent)))',
                    transition: 'width 0.4s ease',
                  }} />
                </div>
                <div style={{
                  display: 'flex', alignItems: 'center', justifyContent: 'space-between',
                  fontSize: 11, fontFamily: 'var(--font-mono)', color: 'var(--text-dim)',
                }}>
                  <span>
                    {progress?.steps
                      ? `${progress.step} / ${progress.steps}`
                      : 'first run loads the model'}
                  </span>
                  {(progress?.queueAhead ?? 0) > 0 && (
                    <span style={{ color: 'var(--text-dimmer)' }}>{progress!.queueAhead} ahead</span>
                  )}
                </div>
              </div>
              <button
                className="btn btn-ghost"
                style={{ fontSize: 12, color: 'var(--red, #dc2626)', marginTop: 4 }}
                onClick={() => void cancel()}
              >■ Interrupt</button>
            </div>
          )}
        </div>
      </ResultPanel>
    </div>
  );
}
