// ── Forge / A1111 local backend client (v3.0) ────────────────────────────────
// Talks to Stable Diffusion WebUI Forge over its /sdapi/v1 surface, proxied to
// http://127.0.0.1:7860 so the browser sees a same-origin path.
//
// Two principles run through this file:
//   1. NOTHING about the user's models is hardcoded. Every dropdown is filled
//      from what the backend reports, so an install with four hundred LoRAs and
//      one with none both work without a code change.
//   2. Every catalog call FAILS SOFT. Forge has historically dropped or renamed
//      individual endpoints; one missing route should cost you that one picker,
//      not the whole page. Unavailable routes are reported on the Backend tab.

export const FORGE_BASE = '/forge';

export interface ForgeModel { title: string; name: string; hash?: string; filename?: string }
export interface ForgeLora { name: string; alias?: string; path?: string; triggers?: string[] }
export interface ForgeNamed { name: string; label?: string }
export interface LoraRef { name: string; weight: number }

export interface ForgeCatalog {
  models: ForgeModel[];
  loras: ForgeLora[];
  embeddings: string[];
  samplers: ForgeNamed[];
  schedulers: ForgeNamed[];
  upscalers: ForgeNamed[];
  vaes: ForgeNamed[];
  currentModel: string;
  currentVae: string;
  /** Endpoints that answered with an error — surfaced on the Backend page. */
  unavailable: string[];
}

export const EMPTY_CATALOG: ForgeCatalog = {
  models: [], loras: [], embeddings: [], samplers: [], schedulers: [],
  upscalers: [], vaes: [], currentModel: '', currentVae: '', unavailable: [],
};

async function get<T>(path: string, signal?: AbortSignal): Promise<T | null> {
  try {
    const res = await fetch(`${FORGE_BASE}${path}`, { signal });
    if (!res.ok) return null;
    return await res.json() as T;
  } catch { return null; }
}

/** Is a backend listening? Cheap call used for the connection badge. */
export async function pingForge(timeoutMs = 2500): Promise<boolean> {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetch(`${FORGE_BASE}/sdapi/v1/options`, { signal: ctrl.signal });
    return res.ok;
  } catch { return false; } finally { clearTimeout(timer); }
}

/** LoRA metadata sometimes carries trigger words — surface them in the picker. */
function extractTriggers(meta: unknown): string[] | undefined {
  if (!meta || typeof meta !== 'object') return undefined;
  const m = meta as Record<string, unknown>;
  const freq = m['ss_tag_frequency'];
  if (freq && typeof freq === 'object') {
    const tags: Array<[string, number]> = [];
    for (const bucket of Object.values(freq as Record<string, unknown>)) {
      if (bucket && typeof bucket === 'object') {
        for (const [tag, n] of Object.entries(bucket as Record<string, number>)) {
          if (typeof n === 'number') tags.push([tag.trim(), n]);
        }
      }
    }
    if (tags.length) {
      return tags.sort((a, b) => b[1] - a[1]).slice(0, 6).map(t => t[0]).filter(Boolean);
    }
  }
  const act = m['activation text'] ?? m['ss_output_name'];
  if (typeof act === 'string' && act.trim()) return [act.trim()];
  return undefined;
}

export async function fetchCatalog(): Promise<ForgeCatalog> {
  const unavailable: string[] = [];
  const mark = <T,>(path: string, v: T | null, fallback: T): T => {
    if (v === null) unavailable.push(path);
    return v ?? fallback;
  };

  const [models, loras, embeds, samplers, schedulers, upscalers, vaes, options] = await Promise.all([
    get<Array<{ title: string; model_name: string; hash?: string; filename?: string }>>('/sdapi/v1/sd-models'),
    get<Array<{ name: string; alias?: string; path?: string; metadata?: unknown }>>('/sdapi/v1/loras'),
    get<{ loaded?: Record<string, unknown>; skipped?: Record<string, unknown> }>('/sdapi/v1/embeddings'),
    get<Array<{ name: string; aliases?: string[] }>>('/sdapi/v1/samplers'),
    get<Array<{ name: string; label?: string }>>('/sdapi/v1/schedulers'),
    get<Array<{ name: string; scale?: number }>>('/sdapi/v1/upscalers'),
    get<Array<{ model_name: string; filename?: string }>>('/sdapi/v1/sd-vae'),
    get<Record<string, unknown>>('/sdapi/v1/options'),
  ]);

  return {
    models: mark('/sd-models', models, []).map(m => ({
      title: m.title, name: m.model_name, hash: m.hash, filename: m.filename,
    })),
    loras: mark('/loras', loras, []).map(l => ({
      name: l.name, alias: l.alias, path: l.path, triggers: extractTriggers(l.metadata),
    })),
    embeddings: Object.keys(mark('/embeddings', embeds, {}).loaded ?? {}),
    samplers: mark('/samplers', samplers, []).map(s => ({ name: s.name })),
    schedulers: mark('/schedulers', schedulers, []).map(s => ({ name: s.name, label: s.label })),
    upscalers: mark('/upscalers', upscalers, []).map(u => ({ name: u.name })),
    vaes: mark('/sd-vae', vaes, []).map(v => ({ name: v.model_name })),
    currentModel: String((options ?? {})['sd_model_checkpoint'] ?? ''),
    currentVae: String((options ?? {})['sd_vae'] ?? ''),
    unavailable,
  };
}

// ── Additional modules (VAE + text encoders) ─────────────────────────────────
// A Flux GGUF checkpoint is TRANSFORMER ONLY — no VAE, no CLIP, no T5. Forge
// attaches those separately as "additional modules", and without them the
// loader dies on `AssertionError: You do not have CLIP state dict!`. They are
// set through /sdapi/v1/options as ABSOLUTE FILE PATHS (not names), and are NOT
// accepted inside a txt2img override_settings block — hence the separate call.

export async function fetchModules(): Promise<ForgeNamed[]> {
  // Forge treats VAEs and text encoders as the same category, so the VAE
  // endpoint is where both surface. filename is the absolute path we need.
  const vaes = await get<Array<{ model_name: string; filename?: string }>>('/sdapi/v1/sd-vae');
  return (vaes ?? []).map(v => ({ name: v.model_name, label: v.filename ?? v.model_name }));
}

export async function getActiveModules(): Promise<string[]> {
  const opts = await get<Record<string, unknown>>('/sdapi/v1/options');
  const mods = opts?.['forge_additional_modules'];
  return Array.isArray(mods) ? mods.map(String) : [];
}

/** Sets the modules, then CHECKS whether Forge actually holds them.
 *  The options endpoint frequently answers with BrokenPipeError while it
 *  reloads weights — the write usually lands even though the response never
 *  arrives, so the honest test is to read the value back rather than trust the
 *  status code. */
export async function applyModulesVerified(
  paths: string[],
  onStep?: (s: string) => void,
): Promise<{ ok: boolean; actual: string[]; note: string }> {
  const before = await getActiveModules();
  const same = before.length === paths.length && before.every(p => paths.includes(p));
  if (same) return { ok: true, actual: before, note: 'already attached' };

  onStep?.('Attaching modules (Forge reloads weights — this can take a minute)…');
  console.log('[forge] applying modules', paths);
  try {
    await fetch(`${FORGE_BASE}/sdapi/v1/options`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ forge_additional_modules: paths }),
    });
  } catch (e) {
    console.warn('[forge] options POST threw (often harmless):', e);
  }

  // Poll the read-back: the write can land well after the response dies.
  for (let i = 0; i < 30; i++) {
    await new Promise(r => setTimeout(r, 2000));
    const actual = await getActiveModules();
    console.log(`[forge] readback ${i + 1}:`, actual);
    if (actual.length === paths.length && actual.every(p => paths.includes(p))) {
      return { ok: true, actual, note: 'attached and verified' };
    }
    onStep?.(`Waiting for Forge to confirm… (${(i + 1) * 2}s)`);
  }
  const actual = await getActiveModules();
  return {
    ok: false,
    actual,
    note: actual.length
      ? 'Forge holds different modules than requested'
      : 'Forge still reports no modules — the paths may not exist on disk',
  };
}

export async function setAdditionalModules(paths: string[]): Promise<boolean> {
  try {
    const res = await fetch(`${FORGE_BASE}/sdapi/v1/options`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ forge_additional_modules: paths }),
    });
    return res.ok;
  } catch { return false; }
}

/** The three files a Flux GGUF needs, composed from one Forge root. Forge
 *  loads modules by ABSOLUTE PATH regardless of its scan directories — which
 *  matters because a --vae-dir flag REPLACES the default search path, silently
 *  hiding anything you copy into models/VAE afterwards. Paths sidestep that. */
export function buildFluxModulePaths(forgeRoot: string): string[] {
  const root = forgeRoot.replace(/\/+$/, '');
  return [
    `${root}/models/VAE/ae.safetensors`,
    `${root}/models/text_encoder/clip_l.safetensors`,
    `${root}/models/text_encoder/t5xxl_fp16.safetensors`,
  ];
}

export const FORGE_ROOT_KEY = 'grok-studio-forge-root';

/** Turns the loader's cryptic assertion into something actionable. */
export function explainForgeError(msg: string): string {
  if (/CLIP state dict/i.test(msg)) {
    return 'Flux needs its text encoders and VAE attached as additional modules — a GGUF checkpoint contains only the transformer. Pick ae.safetensors, clip_l.safetensors and t5xxl_fp16.safetensors in the "VAE / text encoders" box in the settings rail, then generate again.';
  }
  if (/out of memory|MPS backend out of memory/i.test(msg)) {
    return 'Ran out of memory. Try a smaller size, a smaller quantisation, or close other apps — unified memory is shared with everything else running.';
  }
  if (/Float8_e4m3fn/i.test(msg)) {
    return 'This checkpoint is fp8, which Apple Silicon cannot load. Use a GGUF quantisation instead.';
  }
  return msg;
}

/** Everything that shaped a generation, in A1111's own infotext format so it
 *  round-trips through our metadata parser and any other tool that reads it. */
/** The inverse of describeSettings, so a Gallery redo restores the parameters
 *  and not just the prompt. Only keys actually present are returned. */
export function forgeStateFromInfotext(text: string): Partial<ForgeUIState> {
  const f: Record<string, string> = {};
  for (const part of (text || '').split(', ')) {
    const i = part.indexOf(': ');
    if (i > 0) f[part.slice(0, i).trim()] = part.slice(i + 2).trim();
  }
  const n = (v: string | undefined, d: number) => (Number.isFinite(Number(v)) ? Number(v) : d);
  const out: Partial<ForgeUIState> = {};
  if (f['Steps']) out.steps = n(f['Steps'], 20);
  if (f['Sampler']) out.sampler = f['Sampler'];
  if (f['Schedule type']) out.scheduler = f['Schedule type'];
  if (f['CFG scale']) out.cfgScale = n(f['CFG scale'], 7);
  if (f['Seed']) { out.seed = n(f['Seed'], -1); out.seedLocked = true; }
  if (f['Size']) { const [w, h] = f['Size'].split('x'); out.width = n(w, 1024); out.height = n(h, 1024); }
  if (f['Model']) out.checkpoint = f['Model'];
  if (f['VAE']) out.vae = f['VAE'];
  if (f['Hires upscale']) { out.hiresFix = true; out.hrScale = n(f['Hires upscale'], 2); }
  if (f['Hires upscaler']) out.hrUpscaler = f['Hires upscaler'];
  if (f['Denoising strength']) out.denoisingStrength = n(f['Denoising strength'], 0.7);
  if (f['Face restoration']) out.restoreFaces = f['Face restoration'] === 'on';
  if (f['LoRA']) {
    out.loras = f['LoRA'].split(' ').map(tok => {
      const i = tok.lastIndexOf(':');
      return i > 0 ? { name: tok.slice(0, i), weight: n(tok.slice(i + 1), 1) } : null;
    }).filter(Boolean) as LoraRef[];
  }
  // Deliberately NOT restoring Modules — v3.2.5 removed Flux module handling
  // from the Forge page, and re-attaching a persistent server-side setting from
  // an old record is exactly the cascade that broke every checkpoint twice.
  return out;
}

export function describeSettings(s: ForgeUIState, seed: number, modelName: string): string {
  const parts = [
    `Steps: ${s.steps}`,
    `Sampler: ${s.sampler}`,
    `Schedule type: ${s.scheduler}`,
    `CFG scale: ${s.cfgScale}`,
    `Seed: ${seed}`,
    `Size: ${s.width}x${s.height}`,
    `Model: ${modelName}`,
  ];
  if (s.vae) parts.push(`VAE: ${s.vae}`);
  if (s.hiresFix) parts.push(`Hires upscale: ${s.hrScale}`, `Hires upscaler: ${s.hrUpscaler}`, `Denoising strength: ${s.denoisingStrength}`);
  if (s.restoreFaces) parts.push('Face restoration: on');
  if (s.loras.length) parts.push(`LoRA: ${s.loras.map(l => `${l.name}:${l.weight}`).join(' ')}`);
  if (s.modules?.length) parts.push(`Modules: ${s.modules.map(m => m.split('/').pop()).join(' ')}`);
  return parts.join(', ');
}

/** Ask the backend to rescan its model folders (new files without a restart). */
export async function refreshCatalog(): Promise<void> {
  await Promise.all([
    fetch(`${FORGE_BASE}/sdapi/v1/refresh-checkpoints`, { method: 'POST' }).catch(() => null),
    fetch(`${FORGE_BASE}/sdapi/v1/refresh-loras`, { method: 'POST' }).catch(() => null),
    fetch(`${FORGE_BASE}/sdapi/v1/refresh-vae`, { method: 'POST' }).catch(() => null),
  ]);
}

// ── LoRA stack ↔ prompt syntax ───────────────────────────────────────────────
// The stack is held as structured data and only serialized at send time, so the
// Gallery stores real values (chips, redo restores slider positions) instead of
// a wall of angle brackets. Pasting someone else's prompt parses back INTO it.

export function composeLoras(prompt: string, stack: LoraRef[]): string {
  const tags = stack
    .filter(l => l.name && l.weight !== 0)
    .map(l => `<lora:${l.name}:${Number(l.weight.toFixed(2))}>`)
    .join(' ');
  return tags ? `${prompt.trim()} ${tags}`.trim() : prompt.trim();
}

export function parseLoras(prompt: string): { clean: string; stack: LoraRef[] } {
  const stack: LoraRef[] = [];
  const clean = prompt.replace(/<lora:([^:>]+):([-\d.]+)>/gi, (_m, name: string, w: string) => {
    const weight = Number(w);
    stack.push({ name: name.trim(), weight: Number.isFinite(weight) ? weight : 1 });
    return '';
  }).replace(/\s{2,}/g, ' ').trim();
  return { clean, stack };
}

// ── Generation ───────────────────────────────────────────────────────────────

export interface ForgeParams {
  prompt: string;
  negativePrompt: string;
  steps: number;
  cfgScale: number;
  width: number;
  height: number;
  sampler: string;
  scheduler: string;
  seed: number;          // -1 = random
  batchSize: number;
  checkpoint?: string;
  vae?: string;
  restoreFaces?: boolean;
  hiresFix?: boolean;
  hrScale?: number;
  hrUpscaler?: string;
  denoisingStrength?: number;
  // img2img / inpaint
  initImage?: string;    // data URI
  mask?: string;         // data URI, white = repaint
  maskBlur?: number;
  inpaintingFill?: number;      // 0 fill · 1 original · 2 latent noise · 3 latent nothing
  inpaintFullRes?: boolean;
  inpaintFullResPadding?: number;
  maskInvert?: boolean;
  /** Absolute paths for VAE / text encoders. [] explicitly clears them. */
  modules?: string[];
}

export interface ForgeResult {
  images: string[];      // data URIs
  seed: number;
  infoRaw: string;
}

const strip = (uri: string) => uri.replace(/^data:[^;]+;base64,/, '');

function commonBody(p: ForgeParams): Record<string, unknown> {
  const override: Record<string, unknown> = {};
  if (p.checkpoint) override['sd_model_checkpoint'] = p.checkpoint;
  if (p.vae) override['sd_vae'] = p.vae;
  // v3.1.2: forge_additional_modules is DELIBERATELY ABSENT here.
  //
  // Putting it in override_settings — even as an empty array — makes Forge
  // reload models in the middle of the request and the connection dies with
  // BrokenPipeError [Errno 32] in under a second. That broke generation for
  // EVERY checkpoint, not just Flux. v3.0 worked precisely because it never
  // sent this key on a generation.
  //
  // Modules are applied ahead of time through applyModulesVerified() instead,
  // which tolerates the same broken pipe on the options endpoint and then reads
  // the setting back to see whether it actually took.
  return {
    prompt: composeLoras(p.prompt, []) || p.prompt,
    negative_prompt: p.negativePrompt,
    steps: p.steps,
    cfg_scale: p.cfgScale,
    width: p.width,
    height: p.height,
    sampler_name: p.sampler,
    scheduler: p.scheduler,
    seed: p.seed,
    batch_size: p.batchSize,
    n_iter: 1,
    restore_faces: !!p.restoreFaces,
    save_images: false,
    // Per-request checkpoint switching beats POSTing /options, which blocks the
    // whole backend while weights load and leaves the change stuck afterwards.
    ...(Object.keys(override).length ? {
      override_settings: override,
      override_settings_restore_afterwards: false,
    } : {}),
  };
}

async function callForge(path: string, body: unknown, signal?: AbortSignal): Promise<ForgeResult> {
  const b = body as { override_settings?: Record<string, unknown>; prompt?: string };
  console.log('[forge] POST', path, {
    checkpoint: b.override_settings?.['sd_model_checkpoint'],
    modules: b.override_settings?.['forge_additional_modules'],
    prompt: (b.prompt ?? '').slice(0, 60),
  });
  const res = await fetch(`${FORGE_BASE}${path}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
    signal,
  });
  if (!res.ok) {
    const t = await res.text();
    console.error('[forge] error', res.status, t.slice(0, 400));
    let msg = `Forge rejected the request (${res.status})`;
    try {
      const j = JSON.parse(t) as { detail?: unknown; error?: string; errors?: string; message?: string };
      msg = String(j.detail || j.errors || j.error || j.message || msg);
    } catch { if (t) msg = `${msg}: ${t.slice(0, 200)}`; }
    throw new Error(msg);
  }
  console.log('[forge] ok', res.status);
  const data = await res.json() as { images?: string[]; info?: string };
  const images = (data.images ?? []).map(b => b.startsWith('data:') ? b : `data:image/png;base64,${b}`);
  if (!images.length) throw new Error('Forge returned no image');
  let seed = -1;
  try {
    const info = JSON.parse(data.info ?? '{}') as { seed?: number };
    if (typeof info.seed === 'number') seed = info.seed;
  } catch { /* info is best-effort */ }
  return { images, seed, infoRaw: data.info ?? '' };
}

export function txt2img(p: ForgeParams, signal?: AbortSignal): Promise<ForgeResult> {
  return callForge('/sdapi/v1/txt2img', {
    ...commonBody(p),
    ...(p.hiresFix ? {
      enable_hr: true,
      hr_scale: p.hrScale ?? 2,
      hr_upscaler: p.hrUpscaler || 'Latent',
      denoising_strength: p.denoisingStrength ?? 0.5,
    } : {}),
  }, signal);
}

export function img2img(p: ForgeParams, signal?: AbortSignal): Promise<ForgeResult> {
  if (!p.initImage) throw new Error('img2img needs a source image');
  return callForge('/sdapi/v1/img2img', {
    ...commonBody(p),
    init_images: [strip(p.initImage)],
    denoising_strength: p.denoisingStrength ?? 0.6,
    resize_mode: 0,
    ...(p.mask ? {
      mask: strip(p.mask),
      mask_blur: p.maskBlur ?? 4,
      inpainting_fill: p.inpaintingFill ?? 1,
      inpaint_full_res: p.inpaintFullRes ?? true,
      inpaint_full_res_padding: p.inpaintFullResPadding ?? 32,
      inpainting_mask_invert: p.maskInvert ? 1 : 0,
    } : {}),
  }, signal);
}

export interface ForgeProgress {
  progress: number;       // 0–1
  etaSeconds: number;
  step: number;
  steps: number;
  previewDataUri: string; // '' when the backend sends none
}

/** Live progress — including the partially-denoised preview image. */
export async function fetchProgress(): Promise<ForgeProgress | null> {
  const d = await get<{
    progress?: number; eta_relative?: number; current_image?: string;
    state?: { sampling_step?: number; sampling_steps?: number };
  }>('/sdapi/v1/progress?skip_current_image=false');
  if (!d) return null;
  return {
    progress: typeof d.progress === 'number' ? d.progress : 0,
    etaSeconds: typeof d.eta_relative === 'number' ? Math.max(0, d.eta_relative) : 0,
    step: d.state?.sampling_step ?? 0,
    steps: d.state?.sampling_steps ?? 0,
    previewDataUri: d.current_image ? `data:image/png;base64,${d.current_image}` : '',
  };
}

export interface ForgeDiagnostic {
  connected: boolean;
  checkpointCount: number;
  currentCheckpoint: string;
  serverModules: string[];
  testPassed: boolean;
  testError: string;
  elapsedMs: number;
}

/** End-to-end proof: reads what Forge sees, then runs a tiny real generation
 *  with the exact checkpoint and modules the UI would use. Cheap, and it turns
 *  "it doesn't work" into a specific line of evidence. */
export async function runDiagnostic(
  checkpoint: string,
  modules: string[],
  onStep?: (s: string) => void,
): Promise<ForgeDiagnostic> {
  const t0 = Date.now();
  const out: ForgeDiagnostic = {
    connected: false, checkpointCount: 0, currentCheckpoint: '',
    serverModules: [], testPassed: false, testError: '', elapsedMs: 0,
  };
  onStep?.('Pinging the backend…');
  out.connected = await pingForge(4000);
  console.log('[forge][diag] connected:', out.connected);
  if (!out.connected) { out.elapsedMs = Date.now() - t0; return out; }

  onStep?.('Reading what Forge can see…');
  const cat = await fetchCatalog();
  out.checkpointCount = cat.models.length;
  out.currentCheckpoint = cat.currentModel;
  out.serverModules = await getActiveModules();
  console.log('[forge][diag] checkpoints:', out.checkpointCount, 'loaded:', out.currentCheckpoint);
  console.log('[forge][diag] server modules:', out.serverModules);
  console.log('[forge][diag] modules the UI will send:', modules);

  // Only attach modules when the checkpoint under test actually needs them —
  // bolting Flux encoders onto SDXL is its own failure.
  const testName = cat.models.find(m => m.title === (checkpoint || cat.currentModel))?.name
    || checkpoint || cat.currentModel;
  const testArch = inferArch(testName);
  if ((testArch === 'flux' || testArch === 'sd3') && modules.length) {
    const applied = await applyModulesVerified(modules, onStep);
    out.serverModules = applied.actual;
    if (!applied.ok) {
      out.testError = `Modules did not attach: ${applied.note}. Verify each path exists — in Terminal: ls -lh ${modules.map(m => `"${m}"`).join(' ')}`;
      out.elapsedMs = Date.now() - t0;
      return out;
    }
  }

  onStep?.('Running a 1-step test render…');
  try {
    // Deliberately minimal: 1 step at 256px. Proves the model, the encoders and
    // the VAE all load, without waiting on a real render.
    await txt2img({
      prompt: 'a red square',
      negativePrompt: '',
      steps: 1, cfgScale: 1, width: 256, height: 256,
      sampler: cat.samplers[0]?.name ?? 'Euler',
      scheduler: cat.schedulers[0]?.name ?? 'Simple',
      seed: 1, batchSize: 1,
      checkpoint: checkpoint || undefined,
    });
    out.testPassed = true;
    console.log('[forge][diag] test render PASSED');
  } catch (e) {
    out.testError = explainForgeError(e instanceof Error ? e.message : String(e));
    console.error('[forge][diag] test render FAILED:', out.testError);
  }
  out.elapsedMs = Date.now() - t0;
  return out;
}

/** Stops the GPU — a real cancel, not just us looking away. */
export async function interruptForge(): Promise<void> {
  await fetch(`${FORGE_BASE}/sdapi/v1/interrupt`, { method: 'POST' }).catch(() => null);
}

/** Builds the launch line for the user's own folders — we never probe the disk. */
export function buildLaunchArgs(dirs: {
  ckpt?: string; lora?: string; vae?: string; embeddings?: string; controlnet?: string;
}): string {
  const parts = ['--api'];
  if (dirs.ckpt) parts.push(`--ckpt-dir "${dirs.ckpt}"`);
  if (dirs.lora) parts.push(`--lora-dir "${dirs.lora}"`);
  if (dirs.vae) parts.push(`--vae-dir "${dirs.vae}"`);
  if (dirs.embeddings) parts.push(`--embeddings-dir "${dirs.embeddings}"`);
  if (dirs.controlnet) parts.push(`--controlnet-dir "${dirs.controlnet}"`);
  return parts.join(' ');
}

// ── UI state + per-checkpoint presets ────────────────────────────────────────
// Presets are deliberately NOT global constants. Optimal settings are a property
// of the checkpoint, not of Stable Diffusion: 30 steps at CFG 7 suits an SDXL
// model and is flatly wrong for a Lightning/LCM one that wants 6 steps at CFG
// 1.5. So each checkpoint keeps its own saved baselines, and you can re-baseline
// from whatever is currently on screen.

export interface ForgeUIState {
  checkpoint: string; vae: string;
  sampler: string; scheduler: string;
  steps: number; cfgScale: number;
  width: number; height: number;
  seed: number; seedLocked: boolean;
  batchSize: number;
  restoreFaces: boolean;
  hiresFix: boolean; hrScale: number; hrUpscaler: string;
  denoisingStrength: number;
  loras: LoraRef[];
  /** Absolute paths of VAE / text-encoder files to attach (Flux needs these) */
  modules: string[];
  maskBlur: number; inpaintingFill: number; inpaintFullRes: boolean; maskInvert: boolean;
}

export const DEFAULT_FORGE_STATE: ForgeUIState = {
  checkpoint: '', vae: '',
  sampler: 'DPM++ 2M', scheduler: 'Karras',
  steps: 30, cfgScale: 7,
  width: 1024, height: 1024,
  seed: -1, seedLocked: false,
  batchSize: 1,
  restoreFaces: false,
  hiresFix: false, hrScale: 2, hrUpscaler: 'Latent',
  denoisingStrength: 0.6,
  loras: [],
  modules: [],
  maskBlur: 4, inpaintingFill: 1, inpaintFullRes: true, maskInvert: false,
};

export type PresetName = 'draft' | 'balanced' | 'quality';
type PresetFields = Pick<ForgeUIState, 'steps' | 'cfgScale' | 'sampler' | 'scheduler' | 'hiresFix' | 'hrScale' | 'width' | 'height'>;
const PRESET_KEY = 'grok-studio-forge-presets';

/** Fallback baselines, used only until a checkpoint has its own saved values. */
const GENERIC: Record<PresetName, PresetFields> = {
  draft:    { steps: 12, cfgScale: 6, sampler: 'DPM++ 2M', scheduler: 'Karras', hiresFix: false, hrScale: 2, width: 768,  height: 768 },
  balanced: { steps: 30, cfgScale: 7, sampler: 'DPM++ 2M', scheduler: 'Karras', hiresFix: false, hrScale: 2, width: 1024, height: 1024 },
  quality:  { steps: 45, cfgScale: 7, sampler: 'DPM++ 2M', scheduler: 'Karras', hiresFix: true,  hrScale: 1.5, width: 1024, height: 1024 },
};

/** Names hinting at few-step architectures, where the generic numbers are wrong. */
function looksFewStep(checkpoint: string): boolean {
  return /lightning|turbo|lcm|hyper|flash/i.test(checkpoint);
}

function readAll(): Record<string, Partial<Record<PresetName, PresetFields>>> {
  try { return JSON.parse(localStorage.getItem(PRESET_KEY) ?? '{}') as Record<string, Partial<Record<PresetName, PresetFields>>>; }
  catch { return {}; }
}

export function getPreset(checkpoint: string, name: PresetName): { fields: PresetFields; saved: boolean } {
  const saved = readAll()[checkpoint]?.[name];
  if (saved) return { fields: saved, saved: true };
  if (looksFewStep(checkpoint)) {
    const base = { sampler: 'DPM++ SDE', scheduler: 'Karras', hiresFix: false, hrScale: 2, width: 1024, height: 1024 };
    const few: Record<PresetName, PresetFields> = {
      draft:    { ...base, steps: 4, cfgScale: 1.5 },
      balanced: { ...base, steps: 8, cfgScale: 2 },
      quality:  { ...base, steps: 12, cfgScale: 2.5, hiresFix: true, hrScale: 1.5 },
    };
    return { fields: few[name], saved: false };
  }
  return { fields: GENERIC[name], saved: false };
}

export function savePreset(checkpoint: string, name: PresetName, state: ForgeUIState): void {
  const all = readAll();
  all[checkpoint] = {
    ...(all[checkpoint] ?? {}),
    [name]: {
      steps: state.steps, cfgScale: state.cfgScale,
      sampler: state.sampler, scheduler: state.scheduler,
      hiresFix: state.hiresFix, hrScale: state.hrScale,
      width: state.width, height: state.height,
    },
  };
  try { localStorage.setItem(PRESET_KEY, JSON.stringify(all)); } catch { /* quota */ }
}

// ── Architecture-aware defaults (v3.0 correction) ────────────────────────────
// Resolution is a property of the model's TRAINING, not a global preference.
// SD 1.5 was trained at 512: ask it for 1024 and it sees room for two subjects
// and grows a second body — the classic duplicated-limbs artifact. SDXL wants
// ~1024. Flux is happy around 1024 and needs far fewer steps at high guidance.
// Shipping one default for all of them was a real bug.

export type Arch = 'sd15' | 'sdxl' | 'flux' | 'sd3' | 'unknown';

export function inferArch(name: string): Arch {
  const n = (name || '').toLowerCase();
  if (/flux/.test(n)) return 'flux';
  if (/sd3|stable[-_ ]?diffusion[-_ ]?3/.test(n)) return 'sd3';
  if (/\bxl\b|sdxl|pony|juggernaut|illustrious|noobai/.test(n)) return 'sdxl';
  if (/1[._-]?5|v1-5|sd15|realistic[-_ ]?vision|deliberate|epicrealism|dreamshaper(?!.*xl)|anythingv|revanimated/.test(n)) return 'sd15';
  return 'unknown';
}

export interface ArchDefaults {
  width: number; height: number; steps: number; cfgScale: number;
  note: string;
}

export const ARCH_DEFAULTS: Record<Arch, ArchDefaults> = {
  sd15: {
    width: 512, height: 512, steps: 25, cfgScale: 7,
    note: 'SD 1.5 was trained at 512 — going much larger tends to duplicate heads and limbs. Use Hires fix to get bigger cleanly.',
  },
  sdxl: {
    width: 1024, height: 1024, steps: 30, cfgScale: 7,
    note: 'SDXL is native at ~1024. Below about 768 it loses coherence.',
  },
  flux: {
    width: 1024, height: 1024, steps: 20, cfgScale: 1,
    note: 'Flux uses distilled guidance — CFG around 1 and no negative prompt. Dev likes ~20 steps, Schnell only 4.',
  },
  sd3: {
    width: 1024, height: 1024, steps: 28, cfgScale: 4.5,
    note: 'SD 3.5 is native at 1024 and prefers lower guidance than SDXL.',
  },
  unknown: {
    width: 1024, height: 1024, steps: 30, cfgScale: 7,
    note: '',
  },
};

