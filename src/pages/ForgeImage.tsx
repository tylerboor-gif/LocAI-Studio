import { useState, useEffect, useRef } from 'react';
import { CollectionSlot } from '../components/CollectionSlot';
import { PromptDrawerChip } from '../components/PromptDrawer';
import { APP_VERSION, type HistoryEntry } from '../types';
import { SourcePanel } from '../components/SourcePanel';
import { ResultPanel } from '../components/ResultPanel';
import { MaskCanvas } from '../components/MaskCanvas';
import { GptTips } from '../components/GptTips';
import { downloadDataUri } from '../utils/download';
import { LoadingOverlay } from '../components/LoadingOverlay';
import { ReferencePicker } from '../components/ReferencePicker';
import { announceGpuBusy } from '../surface/tier';
import {
  txt2img, img2img, fetchProgress, interruptForge, composeLoras,
  applyModulesVerified, explainForgeError, describeSettings, inferArch,
  type ForgeUIState, type ForgeCatalog, type ForgeProgress,
} from '../utils/forge';

// ── Forge generation page (v3.0) ─────────────────────────────────────────────
// One component, three surfaces: text → image, image → image, and inpaint.
// The thing that makes local generation feel different is the LIVE PREVIEW —
// Forge reports the partially-denoised image each poll, so you watch the picture
// resolve and can stop it the moment you know it's wrong. Interrupt genuinely
// stops the GPU rather than just closing our eyes.

interface Props {
  variant: 'txt2img' | 'img2img' | 'inpaint';
  state: ForgeUIState;
  catalog: ForgeCatalog;
  connected: boolean;
  prompt: string;
  setPrompt: (v: string) => void;
  negative: string;
  setNegative: (v: string) => void;
  onStateChange: (patch: Partial<ForgeUIState>) => void;
  onGenerated: (entry: HistoryEntry) => void;
  onSavePrompt?: (text: string, extras: { negativePrompt?: string; settings?: string }) => void;
  enqueueGeneration?: (job: { mode: string; label: string; run: () => Promise<void> }) => void;
  queueCounts?: Record<string, number>;
  injectedPrompt?: string;
  onPromptConsumed?: () => void;
  injectedImageUri?: string;
  onImageConsumed?: () => void;
  onOpenBackend?: () => void;
}

export function ForgeImagePage({
  variant, state, catalog, connected,
  prompt, setPrompt, negative, setNegative,
  onStateChange, onGenerated, onSavePrompt,
  enqueueGeneration, queueCounts,
  injectedPrompt, onPromptConsumed,
  injectedImageUri, onImageConsumed,
  onOpenBackend,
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

  const [progress, setProgress] = useState<ForgeProgress | null>(null);
  const [error, setError] = useState('');
  const [savedFlash, setSavedFlash] = useState(false);
  const [statusNote, setStatusNote] = useState('');
  const consumedRef = useRef('');
  const consumedImgRef = useRef('');
  const abortRef = useRef<AbortController | null>(null);

  const needsSource = variant !== 'txt2img';
  const queueMode = `forge-${variant}`;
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

  // Live progress + preview while a job runs.
  useEffect(() => {
    if (!loading) { setProgress(null); return; }
    let alive = true;
    const tick = async () => {
      const p = await fetchProgress();
      if (alive && p) setProgress(p);
    };
    void tick();
    const t = setInterval(() => void tick(), 800);
    return () => { alive = false; clearInterval(t); };
  }, [loading]);

  function setSourceFromFile(f: File) {
    const r = new FileReader();
    r.onload = () => { setSourceUri(String(r.result)); setSourceName(f.name); setMaskUri(''); setClearSignal(s => s + 1); };
    r.readAsDataURL(f);
  }

  async function run() {
    setError('');
    setLoading(true);
    const ctrl = new AbortController();
    abortRef.current = ctrl;
    try {
      // v3.1.2: modules are applied BEFORE the render and verified by reading
      // the setting back — never sent with the generation, which broke every
      // checkpoint. Anything that doesn't need modules is left completely alone.
      const archForRun = inferArch(catalog.models.find(m => m.title === state.checkpoint)?.name || state.checkpoint);
      const wantsModules = archForRun === 'flux' || archForRun === 'sd3';
      if (wantsModules && state.modules.length) {
        setStatusNote('Attaching VAE and text encoders…');
        const applied = await applyModulesVerified(state.modules, setStatusNote);
        setStatusNote('');
        if (!applied.ok) {
          throw new Error(`Could not attach the VAE / text encoders: ${applied.note}. Run Test this setup on the Backend tab for detail.`);
        }
      }

      const params = {
        prompt: composeLoras(prompt, state.loras),
        negativePrompt: negative,
        steps: state.steps,
        cfgScale: state.cfgScale,
        width: state.width,
        height: state.height,
        sampler: state.sampler,
        scheduler: state.scheduler,
        seed: state.seedLocked ? state.seed : -1,
        batchSize: state.batchSize,
        checkpoint: state.checkpoint || undefined,
        vae: state.vae || undefined,
        restoreFaces: state.restoreFaces,
        hiresFix: state.hiresFix,
        hrScale: state.hrScale,
        hrUpscaler: state.hrUpscaler,
        denoisingStrength: state.denoisingStrength,
        ...(needsSource ? { initImage: sourceUri } : {}),
        ...(variant === 'inpaint' && maskUri ? {
          mask: maskUri,
          maskBlur: state.maskBlur,
          inpaintingFill: state.inpaintingFill,
          inpaintFullRes: state.inpaintFullRes,
          maskInvert: state.maskInvert,
        } : {}),
      };

      const res = variant === 'txt2img'
        ? await txt2img(params, ctrl.signal)
        : await img2img(params, ctrl.signal);

      setResults(res.images);
      setLastSeed(res.seed);
      // A returned seed is worth keeping — it's what makes a result reproducible.
      if (res.seed >= 0 && !state.seedLocked) onStateChange({ seed: res.seed });

      res.images.forEach((uri, i) => {
        const entry: HistoryEntry = {
          id: crypto.randomUUID(),
          provider: 'forge',
          mode: needsSource ? 'image-to-image' : 'text-to-image',
          prompt,
          negativePrompt: negative || undefined,
          model: catalog.models.find(m => m.title === state.checkpoint)?.name || state.checkpoint || 'forge',
          imageResolution: `${state.width}x${state.height}`,
          settings: describeSettings(state, res.seed, catalog.models.find(m => m.title === state.checkpoint)?.name || state.checkpoint || 'forge'),
          outputUrl: uri,
          inputImageUrl: needsSource ? sourceUri : '',
          thumbnailUrl: '',
          timestamp: Date.now() + i,
          estimatedCost: 0, // local generation is genuinely free — this zero is real
          count: 1,
        } as HistoryEntry;
        onGenerated(entry);
      });

      downloadDataUri(res.images[0], `forge-${Date.now()}.png`, {
        tool: 'grok-studio', version: APP_VERSION, provider: 'forge',
        mode: needsSource ? 'image-to-image' : 'text-to-image',
        prompt, negativePrompt: negative, model: state.checkpoint,
        imageResolution: `${state.width}x${state.height}`, timestamp: Date.now(),
      });
    } catch (e) {
      const aborted = e instanceof DOMException && e.name === 'AbortError';
      setError(aborted
        ? 'Interrupted — the GPU stopped.'
        : explainForgeError(e instanceof Error ? e.message : 'Generation failed'));
      if (!aborted) throw e;
    } finally {
      abortRef.current = null;
      setLoading(false);
    }
  }

  function submit() {
    if (!prompt.trim() || loading || !connected) return;
    if (needsSource && !sourceUri) return;
    if (variant === 'inpaint' && !maskUri) return;
    const job = { mode: queueMode, label: prompt.slice(0, 40), run };
    if (enqueueGeneration) enqueueGeneration(job); else void run();
  }

  async function cancel() {
    await interruptForge();       // stops the GPU
    abortRef.current?.abort();    // stops us waiting
  }

  const blocked = !connected
    || !state.checkpoint
    || (needsSource && !sourceUri)
    || (variant === 'inpaint' && !maskUri);

  const archNow = inferArch(catalog.models.find(m => m.title === state.checkpoint)?.name || state.checkpoint);
  const missingModules = (archNow === 'flux' || archNow === 'sd3') && state.modules.length === 0;

  return (
    <div style={{ width: '100%', display: 'flex', flexDirection: 'column', gap: 16 }}>
      {loading && (
        <LoadingOverlay
          message={statusNote || (progress && progress.steps
            ? `Denoising · step ${progress.step} of ${progress.steps}`
            : 'Starting the model…')}
          progress={progress ? Math.round(progress.progress * 100) : -1}
          estimatedWait={progress && progress.etaSeconds > 0 ? `~${Math.ceil(progress.etaSeconds)}s` : 'first run loads the model'}
          mode={'text-to-image' as never}
          onCancel={() => void cancel()}
        />
      )}
      <GptTips
        title={variant === 'txt2img' ? 'How local generation works' : variant === 'inpaint' ? 'How inpainting works' : 'How image → image works'}
        items={variant === 'txt2img' ? [
          <>Everything runs on your own machine — no credits, no filters, no rate limits. The trade is speed and one job at a time.</>,
          <>Watch the preview: the image resolves step by step, so you can <strong>interrupt</strong> the moment you can tell it's wrong.</>,
          <>Settings live in the right rail. Presets are saved <strong>per checkpoint</strong>, because a Lightning model needs completely different numbers than an SDXL one.</>,
          <>Lock the seed to reproduce a result exactly — same seed and settings give the same image, permanently.</>,
        ] : variant === 'inpaint' ? [
          <>Drop an image, then <strong>paint the area you want changed</strong>. Everything outside your mask is preserved — genuinely, pixel for pixel.</>,
          <>Describe only what belongs in the masked area, not the whole picture.</>,
          <>"Only masked" re-renders your selection at full resolution, which is what you want for faces and small details.</>,
          <>Denoising controls how far it strays: around 0.4 nudges, 0.9 replaces.</>,
        ] : [
          <>Your source image guides the composition; denoising decides how much freedom the model gets.</>,
          <>Around 0.3–0.5 restyles while keeping the layout. Above 0.75 it mostly reinvents.</>,
          <>Send any Gallery image here with the ↻ buttons to iterate on earlier work, from any provider.</>,
        ]}
      />

      {!connected && (
        <div className="card" style={{ borderLeft: '3px solid var(--accent)' }}>
          <div style={{ fontSize: 13, fontWeight: 600, marginBottom: 4 }}>No local backend detected</div>
          <div style={{ fontSize: 12, color: 'var(--text-dim)', lineHeight: 1.6, marginBottom: 10 }}>
            This tab talks to Stable Diffusion WebUI Forge running on your own machine.
            Nothing here reaches the internet.
          </div>
          {onOpenBackend && (
            <button className="btn btn-primary" style={{ fontSize: 12 }} onClick={onOpenBackend}>
              Open Backend setup →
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
              <button className="btn btn-ghost" style={{ fontSize: 11 }} onClick={() => { setClearSignal(s => s + 1); setMaskUri(''); }}>Clear</button>
              <button className="btn btn-ghost" style={{ fontSize: 11 }} onClick={() => { setSourceUri(''); setMaskUri(''); }}>Change image</button>
            </div>
            <MaskCanvas src={sourceUri} brush={brush} erasing={erasing} clearSignal={clearSignal} onMaskChange={setMaskUri} />
          </div>
        ) : (
          <>
          {/* v3.9.4: pull the source from a Gallery collection. The archive is
              the fastest place to find the image you mean. */}
          <div style={{ marginBottom: 8 }}>
            <ReferencePicker label="Source from collection" onPick={uri => { setSourceUri(uri); setSourceName('from-collection.png'); }} />
          </div>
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
          />
          </>
        )
      )}

      <div className="card">
        <textarea
          value={prompt}
          onChange={e => setPrompt(e.target.value)}
          rows={3}
          placeholder="Describe the image — subject, style, lighting, lens…"
          style={{ width: '100%', fontSize: 13, lineHeight: 1.55, resize: 'vertical', marginBottom: 8 }}
        />
        <textarea
          value={negative}
          onChange={e => setNegative(e.target.value)}
          rows={2}
          placeholder="Negative prompt — what to avoid…"
          style={{ width: '100%', fontSize: 12, lineHeight: 1.5, resize: 'vertical', marginBottom: 10, color: 'var(--text-dim)' }}
        />

        <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
          {state.loras.length > 0 && (
            <span style={{ fontSize: 10.5, color: 'var(--accent-text)', background: 'var(--accent-bg)', borderRadius: 999, padding: '3px 9px' }}>
              {state.loras.length} LoRA{state.loras.length === 1 ? '' : 's'} attached
            </span>
          )}
          <CollectionSlot />
          {onSavePrompt && (
            <button className="btn btn-ghost" style={{ fontSize: 12 }} disabled={!prompt.trim()}
              onClick={() => {
                // The whole recipe: words, what to avoid, and every dial.
                onSavePrompt(prompt.trim(), {
                  negativePrompt: negative.trim() || undefined,
                  settings: JSON.stringify({
                    checkpoint: state.checkpoint, vae: state.vae,
                    sampler: state.sampler, scheduler: state.scheduler,
                    steps: state.steps, cfgScale: state.cfgScale,
                    width: state.width, height: state.height,
                    seed: state.seed, seedLocked: state.seedLocked,
                    hiresFix: state.hiresFix, hrScale: state.hrScale, hrUpscaler: state.hrUpscaler,
                    denoisingStrength: state.denoisingStrength,
                    restoreFaces: state.restoreFaces,
                    loras: state.loras, modules: state.modules,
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

        <div style={{ fontSize: 10.5, color: 'var(--text-dimmer)', marginTop: 8 }}>
          {!state.checkpoint && connected
            ? 'Pick a checkpoint in the settings rail first — Forge needs to know which model to load.'
            : missingModules
            ? 'This checkpoint needs its VAE and text encoders attached — see "VAE / text encoders" in the settings rail.'
            : variant === 'inpaint' && !maskUri && sourceUri
            ? 'Paint a region above to enable inpainting.'
            : `${state.steps} steps · CFG ${state.cfgScale} · ${state.width}×${state.height}${state.seedLocked ? ` · seed ${state.seed}` : ''} — runs on your machine, costs nothing`}
        </div>

        {error && (
          <div style={{ marginTop: 10, fontSize: 12, color: 'var(--red, #dc2626)', background: 'var(--bg3)', borderRadius: 10, padding: '8px 12px', userSelect: 'text' }}>
            {error}
          </div>
        )}
      </div>

      <ResultPanel hasResults={results.length > 0 || loading} loading={false} label="Result" minHeight={300} emptyHeight={132}>
        {loading && (
          <div>
            {progress?.previewDataUri ? (
              <img src={progress.previewDataUri} alt="Denoising preview"
                style={{ width: '100%', borderRadius: 12, display: 'block' }} />
            ) : (
              <div style={{ minHeight: 220, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 10, color: 'var(--text-dimmer)', fontSize: 12 }}>
                <div className="spinner" style={{ width: 26, height: 26 }} />
                {/* Live previews only appear once sampling starts, and Forge can be
                    configured not to send them at all — so say what's happening
                    rather than showing an empty box. */}
                {progress && progress.steps
                  ? `Sampling — step ${progress.step} of ${progress.steps}`
                  : 'Loading the model into memory (can take a minute or two)…'}
              </div>
            )}
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginTop: 10 }}>
              <div style={{ flex: 1, height: 5, borderRadius: 999, background: 'var(--bg3)', overflow: 'hidden' }}>
                <div style={{ width: `${Math.round((progress?.progress ?? 0) * 100)}%`, height: '100%', background: 'var(--accent)', transition: 'width 0.4s' }} />
              </div>
              <span style={{ fontSize: 11, fontFamily: 'var(--font-mono)', color: 'var(--text-dim)' }}>
                {progress?.steps ? `${progress.step}/${progress.steps}` : `${Math.round((progress?.progress ?? 0) * 100)}%`}
              </span>
              {(progress?.etaSeconds ?? 0) > 0 && (
                <span style={{ fontSize: 11, color: 'var(--text-dimmer)' }}>~{Math.ceil(progress!.etaSeconds)}s</span>
              )}
              <button className="btn btn-ghost" style={{ fontSize: 10.5, padding: '2px 9px', color: 'var(--red, #dc2626)' }}
                onClick={() => void cancel()}>■ Stop</button>
            </div>
          </div>
        )}

        {!loading && results.length > 0 && (
          <div style={{ display: 'grid', gridTemplateColumns: results.length > 1 ? 'repeat(auto-fit, minmax(220px, 1fr))' : '1fr', gap: 10 }}>
            {results.map((uri, i) => (
              <div key={i} style={{ position: 'relative' }}>
                <img src={uri} alt={`Result ${i + 1}`} style={{ width: '100%', borderRadius: 12, display: 'block' }} />
                <div style={{ position: 'absolute', top: 8, right: 8, display: 'flex', gap: 6 }}>
                  <button title="Use as source"
                    onClick={() => { setSourceUri(uri); setSourceName('previous-result.png'); setMaskUri(''); setClearSignal(s => s + 1); }}
                    style={{ fontSize: 11, padding: '4px 10px', borderRadius: 999, border: 'none', cursor: 'pointer', background: 'rgba(0,0,0,0.6)', color: '#fff' }}>↺</button>
                  <button title="Download"
                    onClick={() => downloadDataUri(uri, `forge-${Date.now()}.png`, {
                      tool: 'grok-studio', version: APP_VERSION, provider: 'forge',
                      mode: needsSource ? 'image-to-image' : 'text-to-image',
                      prompt, negativePrompt: negative, model: state.checkpoint,
                      imageResolution: `${state.width}x${state.height}`, timestamp: Date.now(),
                    })}
                    style={{ fontSize: 11, padding: '4px 10px', borderRadius: 999, border: 'none', cursor: 'pointer', background: 'rgba(0,0,0,0.6)', color: '#fff' }}>↓</button>
                </div>
              </div>
            ))}
            {lastSeed !== null && lastSeed >= 0 && (
              <div style={{ gridColumn: '1 / -1', fontSize: 11, color: 'var(--text-dimmer)', display: 'flex', alignItems: 'center', gap: 8 }}>
                <span style={{ fontFamily: 'var(--font-mono)' }}>seed {lastSeed}</span>
                <button className="btn btn-ghost" style={{ fontSize: 10.5, padding: '2px 9px' }}
                  onClick={() => onStateChange({ seed: lastSeed, seedLocked: true })}>🔒 Lock this seed</button>
              </div>
            )}
          </div>
        )}
      </ResultPanel>
    </div>
  );
}

