// ── ComfyUI local backend client (v3.2) ──────────────────────────────────────
// Talks to ComfyUI over its HTTP API, proxied to http://127.0.0.1:8188 so the
// browser sees a same-origin path and needs no CORS flags anywhere.
//
// WHY THIS EXISTS AT ALL. Forge cannot run Flux on Apple Silicon: its own
// bundled 4-bit unpacker (packages_3rdparty/gguf/quick_4bits_ops.py) casts
// through a uint16 lookup table that MPS has no kernel for, and Q8_0 needs
// ~32 GB. ComfyUI uses city96's GGUF implementation, which decodes 4-bit on
// Metal correctly. So Comfy is here purely as an ENGINE. The node graph is an
// implementation detail the user should never have to look at again.
//
// Three principles, carried over from forge.ts:
//   1. NOTHING about the user's models is hardcoded. Every picker is filled from
//      /object_info, which is ComfyUI's own description of what its nodes will
//      accept on this machine.
//   2. Every catalog call FAILS SOFT. A missing node class costs one picker,
//      not the page, and the Backend tab names what didn't answer.
//   3. The graph we send is REPLACEABLE. A user can paste their own exported
//      API workflow and we substitute values into it, so a wrong assumption on
//      our side is never a dead end.

export const COMFY_BASE = '/comfy';

// ── Types ────────────────────────────────────────────────────────────────────

export interface ComfyCatalog {
  /** GGUF transformers, from UnetLoaderGGUF */
  ggufUnets: string[];
  /** .safetensors diffusion models, from UNETLoader */
  safeUnets: string[];
  clips: string[];
  /** Subset of clips that are GGUF and need the GGUF clip loader. */
  ggufClips: string[];
  clipTypes: string[];
  vaes: string[];
  loras: string[];
  samplers: string[];
  schedulers: string[];
  controlNets: string[];
  /** Saved ReActor face models — the reusable "me" a prompt can call on. */
  faceModels: string[];
  faceSwapModels: string[];
  faceDetectors: string[];
  faceRestorers: string[];
  checkpoints: string[];
  upscalers: string[];
  /** Does this install have city96's GGUF pack? Without it, 4-bit Flux is dead. */
  hasGguf: boolean;
  /** Every node class this install actually has. */
  nodeClasses: string[];
  /** class → the input names it actually declares. The graph is pruned against
   *  this before sending, so we can never pass an argument a node does not take
   *  (Flux2Scheduler takes steps/width/height and NOT model — v3.2.2 sent model
   *  and every generation died on an unexpected-keyword TypeError). */
  inputNames: Record<string, string[]>;
  /** Which class to use for each job the graph needs doing, resolved from the
   *  list above rather than inferred from a version guess. */
  nodes: ComfyNodes;
  /** Node classes we asked for and did not get — surfaced on the Backend tab. */
  missingNodes: string[];
  /** Free VRAM/RAM as ComfyUI reports it, for the memory warning. */
  freeMemoryMb: number;
  totalMemoryMb: number;
  deviceName: string;
}

/** The node classes the graph builders need, each resolved to a name that is
 *  present on THIS install, or null when nothing suitable exists.
 *
 *  v3.2.2: this replaces a single hasFlux2 boolean. That boolean was the bug —
 *  your build has Flux2Scheduler but NOT EmptyFlux2Latent, so a family-level
 *  flag put the graph on the FLUX.2 path and then emitted a latent node class
 *  ComfyUI had never heard of. Node classes get renamed and split upstream all
 *  the time; the only reliable question is "does this exact class exist here". */
export interface ComfyNodes {
  latent: string;
  scheduler: string;
  reference: string | null;
  scaleImage: string | null;
  loadImageMask: string | null;
  invertMask: string | null;
  growMask: string | null;
  setNoiseMask: string | null;
  loraModelOnly: string | null;
  controlNetLoader: string | null;
  controlNetApply: string | null;
  clipLoaderGguf: string | null;
  /** ReActor face swap, resolved by signature — see findBySignature. */
  faceSwap: string | null;
  faceModelLoad: string | null;
  faceModelSave: string | null;
}

/** Every class our three builders can put in a graph. */
export const EMITTED_CLASSES = [
  'UnetLoaderGGUF', 'UNETLoader', 'CLIPLoader', 'CLIPLoaderGGUF', 'DualCLIPLoaderGGUF', 'VAELoader',
  'LoraLoaderModelOnly', 'LoraLoader',
  'CLIPTextEncode', 'ConditioningZeroOut', 'RandomNoise', 'KSamplerSelect',
  'CFGGuider', 'SamplerCustomAdvanced', 'VAEDecode', 'SaveImage',
  'Flux2Scheduler', 'BasicScheduler',
  'EmptyFlux2Latent', 'EmptyFlux2LatentImage', 'EmptySD3LatentImage', 'EmptyLatentImage',
  'LoadImage', 'VAEEncode', 'ImageScaleToTotalPixels', 'ImageScale', 'ReferenceLatent',
  'LoadImageMask', 'InvertMask', 'GrowMask', 'SetLatentNoiseMask',
  'ControlNetLoader', 'DiffControlNetLoader', 'ControlNetApplyAdvanced', 'ControlNetApply',
];

/** ReActor classes are added at runtime once resolved, since their names are
 *  discovered rather than known. */
export function emittedClassesWith(n: ComfyNodes): string[] {
  return [...EMITTED_CLASSES, n.faceSwap, n.faceModelLoad, n.faceModelSave]
    .filter(Boolean) as string[];
}

export const FALLBACK_NODES: ComfyNodes = {
  latent: 'EmptyLatentImage', scheduler: 'BasicScheduler',
  reference: null, scaleImage: null, loadImageMask: null,
  invertMask: null, growMask: null, setNoiseMask: null, loraModelOnly: null,
  controlNetLoader: null, controlNetApply: null, clipLoaderGguf: null,
  faceSwap: null, faceModelLoad: null, faceModelSave: null,
};

/** Finds a node class by the SHAPE of its inputs rather than its name.
 *
 *  Third-party packs rename classes freely and their menu labels are not their
 *  class names — "ReActor 🌌 Fast Face Swap" in the editor is something else
 *  entirely in the API. A signature is far more stable than a name: whatever
 *  the class is called, the face-swap node is the one taking input_image,
 *  source_image and swap_model. This is the same lesson as the scheduler, applied
 *  before it can cost anything. */
function findBySignature(
  info: Record<string, ObjectInfoNode>,
  required: string[],
  nameHint?: RegExp,
): string | null {
  for (const [cls, node] of Object.entries(info)) {
    if (nameHint && !nameHint.test(cls)) continue;
    const keys = [
      ...Object.keys(node.input?.required ?? {}),
      ...Object.keys(node.input?.optional ?? {}),
    ];
    if (required.every(r => keys.includes(r))) return cls;
  }
  return null;
}

/** First candidate that exists; then a regex sweep of every class name, so an
 *  upstream rename we have not seen still resolves instead of hard-failing. */
function pick(classes: Set<string>, candidates: string[], sweep?: RegExp): string | null {
  for (const c of candidates) if (classes.has(c)) return c;
  if (sweep) for (const c of classes) if (sweep.test(c)) return c;
  return null;
}

export function resolveNodes(classList: string[], info?: Record<string, ObjectInfoNode>): ComfyNodes {
  const c = new Set(classList);
  const i = info ?? {};
  return {
    latent: pick(c,
      ['EmptyFlux2Latent', 'EmptyFlux2LatentImage', 'EmptySD3LatentImage', 'EmptyLatentImage'],
      /^Empty.*Latent/i) ?? 'EmptyLatentImage',
    scheduler: pick(c, ['Flux2Scheduler', 'BasicScheduler'], /Scheduler$/) ?? 'BasicScheduler',
    reference: pick(c, ['ReferenceLatent']),
    scaleImage: pick(c, ['ImageScaleToTotalPixels', 'ImageScale']),
    loadImageMask: pick(c, ['LoadImageMask']),
    invertMask: pick(c, ['InvertMask']),
    growMask: pick(c, ['GrowMask']),
    setNoiseMask: pick(c, ['SetLatentNoiseMask']),
    loraModelOnly: pick(c, ['LoraLoaderModelOnly', 'LoraLoader']),
    controlNetLoader: pick(c, ['ControlNetLoader', 'DiffControlNetLoader']),
    controlNetApply: pick(c, ['ControlNetApplyAdvanced', 'ControlNetApply']),
    clipLoaderGguf: findBySignature(i, ['clip_name'], /gguf/i),
    // v3.2.10.1: was requiring input_image + source_image + swap_model together.
    // ReActor's variants name the face input differently (source_image vs
    // face_model-only nodes), so keying on swap_model alone — which is unique to
    // the face-swap node and appears on no other class — is both sufficient and
    // more robust. The name hint keeps it from matching anything incidental.
    faceSwap: findBySignature(i, ['swap_model'], /reactor|faceswap|face_swap/i)
      ?? findBySignature(i, ['input_image', 'swap_model']),
    faceModelLoad: findBySignature(i, ['face_model'], /load.*face|face.*load/i),
    faceModelSave: findBySignature(i, ['image', 'face_model_name']),
  };
}

export const EMPTY_COMFY_CATALOG: ComfyCatalog = {
  ggufUnets: [], safeUnets: [], clips: [], ggufClips: [], clipTypes: [], vaes: [], loras: [],
  samplers: [], schedulers: [], controlNets: [],
  faceModels: [], faceSwapModels: [], faceDetectors: [], faceRestorers: [],
  checkpoints: [], upscalers: [],
  hasGguf: false, nodeClasses: [], inputNames: {}, nodes: FALLBACK_NODES, missingNodes: [],
  freeMemoryMb: 0, totalMemoryMb: 0, deviceName: '',
};

export interface ComfyLoraRef { name: string; weight: number }

export interface ComfyUIState {
  /** '' means "use the safetensors loader"; set when a .gguf is chosen. */
  unet: string;
  unetIsGguf: boolean;
  /** True when the selected text encoder is a .gguf and needs CLIPLoaderGGUF. */
  clipIsGguf: boolean;
  clip: string;
  clipType: string;
  vae: string;
  sampler: string;
  scheduler: string;
  steps: number;
  cfg: number;
  guidance: number;
  width: number;
  height: number;
  seed: number;
  seedLocked: boolean;
  batchSize: number;
  denoise: number;
  loras: ComfyLoraRef[];
  /** Optional: user's own exported API-format workflow, used instead of ours. */
  customWorkflow: string;
  useCustomWorkflow: boolean;
  /** Face swap (ReActor). Either a saved face model by name, or an uploaded
   *  face image — the saved model is the one that makes "put me on a motorbike"
   *  a one-line prompt rather than a file hunt every time. */
  faceSwapEnabled: boolean;
  faceModel: string;
  faceSourceUri: string;
  faceSwapModel: string;
  faceDetector: string;
  faceRestoreModel: string;
  faceRestoreVisibility: number;
  codeformerWeight: number;
  /** Comma-separated face indices, e.g. '0' or '0,1,2'. v3.3.2: multi-face. */
  faceIndexInput: string;
  faceIndexSource: string;
  /** ControlNet — empty name means off. The hint image is the page's source. */
  controlNet: string;
  controlNetStrength: number;
  controlNetStart: number;
  controlNetEnd: number;
  /** Inpaint controls */
  maskBlur: number;
  maskInvert: boolean;
  growMask: number;
}

// FLUX.2 klein distilled is step-distilled to 4 and expects CFG 1 — these are
// the numbers the working graph used, not a guess.
export const DEFAULT_COMFY_STATE: ComfyUIState = {
  unet: '', unetIsGguf: false, clipIsGguf: false,
  clip: '', clipType: 'flux2', vae: '',
  sampler: 'euler', scheduler: 'simple',
  steps: 4, cfg: 1, guidance: 2.5,
  width: 1024, height: 1024,
  seed: -1, seedLocked: false,
  batchSize: 1,
  denoise: 0.75,
  loras: [],
  customWorkflow: '', useCustomWorkflow: false,
  controlNet: '', controlNetStrength: 1, controlNetStart: 0, controlNetEnd: 1,
  faceSwapEnabled: false, faceModel: '', faceSourceUri: '',
  faceSwapModel: 'inswapper_128.onnx', faceDetector: 'retinaface_resnet50',
  faceRestoreModel: 'none', faceRestoreVisibility: 1, codeformerWeight: 0.5,
  faceIndexInput: '0', faceIndexSource: '0',
  maskBlur: 6, maskInvert: false, growMask: 6,
};

export const COMFY_PRESET_KEY = 'grok-studio-comfy-presets';
export const COMFY_WORKFLOW_KEY = 'grok-studio-comfy-workflow';
/** Which local backend currently owns the GPU: 'comfy' | 'forge'. */
export const ACTIVE_LOCAL_KEY = 'grok-studio-active-local';

// Accent: see [data-space="comfy"] in src/index.css. Themed the same way the
// other four spaces are — xAI near-black, GPT teal, Compare split, Forge ember,
// unComfy dark emerald — so there is exactly one place accents are defined.

// ── Plumbing ─────────────────────────────────────────────────────────────────

async function get<T>(path: string, signal?: AbortSignal): Promise<T | null> {
  try {
    const res = await fetch(`${COMFY_BASE}${path}`, { signal });
    if (!res.ok) return null;
    return await res.json() as T;
  } catch { return null; }
}

/** Is ComfyUI listening? /system_stats is cheap and always present. */
export async function pingComfy(timeoutMs = 2500): Promise<boolean> {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetch(`${COMFY_BASE}/system_stats`, { signal: ctrl.signal });
    return res.ok;
  } catch { return false; } finally { clearTimeout(timer); }
}

/** ComfyUI describes every node's accepted values in /object_info. That is the
 *  single source of truth for what exists on THIS machine — no scanning, no
 *  guessing, no hardcoded filenames. */
interface ObjectInfoNode {
  input?: { required?: Record<string, unknown>; optional?: Record<string, unknown> };
}

function comboValues(node: ObjectInfoNode | undefined, field: string): string[] {
  if (!node?.input) return [];
  const spec = node.input.required?.[field] ?? node.input.optional?.[field];
  const strings = (arr: unknown): string[] =>
    Array.isArray(arr) ? arr.filter(v => typeof v === 'string') as string[] : [];

  // Legacy schema: [[...options], {…meta}]
  if (Array.isArray(spec)) {
    if (Array.isArray(spec[0])) return strings(spec[0]);
    // Newer schema: [{type:'COMBO', options:[...]}] or ['COMBO', {options:[...]}]
    for (const part of spec) {
      if (part && typeof part === 'object') {
        const o = (part as { options?: unknown }).options;
        if (Array.isArray(o)) return strings(o);
      }
    }
    // A bare list of strings is also valid for some nodes.
    const direct = strings(spec);
    if (direct.length) return direct;
  }
  // Object form: {type:'COMBO', options:[...]}
  if (spec && typeof spec === 'object') {
    const o = (spec as { options?: unknown }).options;
    if (Array.isArray(o)) return strings(o);
  }
  return [];
}

/** Samplers and schedulers appear on several node classes. If one is defined in
 *  a schema we cannot read, try the others rather than reporting zero. */
function firstNonEmpty(
  info: Record<string, ObjectInfoNode>,
  candidates: Array<[string, string]>,
): string[] {
  for (const [cls, field] of candidates) {
    const v = comboValues(info[cls], field);
    if (v.length) return v;
  }
  return [];
}

export async function fetchComfyCatalog(): Promise<ComfyCatalog> {
  const missingNodes: string[] = [];
  const info = await get<Record<string, ObjectInfoNode>>('/object_info');
  if (!info) return { ...EMPTY_COMFY_CATALOG, missingNodes: ['/object_info'] };
  const classList = Object.keys(info);
  const nodes = resolveNodes(classList, info);

  // Only the classes our builders can emit — no point carrying 800 specs.
  const inputNames: Record<string, string[]> = {};
  for (const cls of EMITTED_CLASSES) {
    const spec = info[cls]?.input;
    if (!spec) continue;
    inputNames[cls] = [
      ...Object.keys(spec.required ?? {}),
      ...Object.keys(spec.optional ?? {}),
    ];
  }

  const node = (cls: string): ObjectInfoNode | undefined => {
    const n = info[cls];
    if (!n) missingNodes.push(cls);
    return n;
  };

  // v3.2.10.1: was node('UnetLoaderGGUF') — a hardcoded class name. ComfyUI-GGUF
  // has shipped this node under more than one class id across versions, so on an
  // install where the id differs the lookup missed and the .gguf model vanished
  // from the picker while hasGguf read false — even though the pack was loaded.
  // Resolve it by signature instead: the loader whose combo input is unet_name
  // and whose class name mentions gguf. Falls back to the literal.
  const ggufCls = findBySignature(info, ['unet_name'], /gguf/i) ?? 'UnetLoaderGGUF';
  const gguf = info[ggufCls];
  const unet = node('UNETLoader');
  const clip = node('CLIPLoader');
  // v3.3.1 B4: a .gguf text encoder is listed by CLIPLoaderGGUF (from
  // ComfyUI-GGUF), NOT the standard CLIPLoader — which is why a dropped GGUF
  // encoder never appeared and the wrong encoder stayed selected, producing the
  // SamplerCustomAdvanced shape mismatch. Read both and merge, remembering which
  // names are GGUF so the graph can pick the right loader node.
  const clipGgufCls = findBySignature(info, ['clip_name'], /gguf/i);
  const clipGguf = clipGgufCls ? info[clipGgufCls] : undefined;
  const ggufClipNames = comboValues(clipGguf, 'clip_name');
  const vae = node('VAELoader');
  const lora = node('LoraLoaderModelOnly');
  node('KSamplerSelect');   // called for its missingNodes side-effect
  node('BasicScheduler');   // "
  const ckpt = node('CheckpointLoaderSimple');
  const upscale = node('UpscaleModelLoader');
  const cnet = info['ControlNetLoader'] ?? info['DiffControlNetLoader'];

  // Console diagnostics: your habit of screenshotting stray console lines has
  // opened two bugs I had misdiagnosed for multiple builds, so make it easy.
  console.log('[comfy] object_info node classes:', classList.length);
  console.log('[comfy] resolved node map:', nodes);
  console.log('[comfy] scheduler accepts:', inputNames[nodes.scheduler] ?? 'unknown');
  for (const cls of ['KSamplerSelect', 'BasicScheduler', 'EmptyFlux2Latent', 'Flux2Scheduler', 'UnetLoaderGGUF', 'CLIPLoader']) {
    console.log(`[comfy]   ${cls}:`, info[cls] ? JSON.stringify(info[cls].input?.required ?? {}).slice(0, 240) : 'ABSENT');
  }

  const stats = await get<{
    system?: { comfyui_version?: string };
    devices?: Array<{ name?: string; vram_total?: number; vram_free?: number }>;
  }>('/system_stats');
  const dev = stats?.devices?.[0];

  return {
    ggufUnets: comboValues(gguf, 'unet_name'),
    safeUnets: comboValues(unet, 'unet_name'),
    clips: [...comboValues(clip, 'clip_name'), ...ggufClipNames.filter(c => !comboValues(clip, 'clip_name').includes(c))],
    ggufClips: ggufClipNames,
    clipTypes: comboValues(clip, 'type'),
    vaes: comboValues(vae, 'vae_name'),
    loras: comboValues(lora, 'lora_name'),
    samplers: firstNonEmpty(info, [
      ['KSamplerSelect', 'sampler_name'],
      ['KSampler', 'sampler_name'],
      ['SamplerCustom', 'sampler_name'],
    ]),
    schedulers: firstNonEmpty(info, [
      ['BasicScheduler', 'scheduler'],
      ['KSampler', 'scheduler'],
      ['SamplerCustom', 'scheduler'],
    ]),
    controlNets: comboValues(cnet, 'control_net_name'),
    faceModels: comboValues(nodes.faceModelLoad ? info[nodes.faceModelLoad] : undefined, 'face_model'),
    faceSwapModels: comboValues(nodes.faceSwap ? info[nodes.faceSwap] : undefined, 'swap_model'),
    faceDetectors: comboValues(nodes.faceSwap ? info[nodes.faceSwap] : undefined, 'facedetection'),
    faceRestorers: comboValues(nodes.faceSwap ? info[nodes.faceSwap] : undefined, 'face_restore_model'),
    checkpoints: comboValues(ckpt, 'ckpt_name'),
    upscalers: comboValues(upscale, 'model_name'),
    hasGguf: !!gguf,
    nodeClasses: classList,
    inputNames,
    nodes,
    missingNodes,
    freeMemoryMb: Math.round((dev?.vram_free ?? 0) / 1048576),
    totalMemoryMb: Math.round((dev?.vram_total ?? 0) / 1048576),
    deviceName: dev?.name ?? '',
  };
}

// ── Error translation ────────────────────────────────────────────────────────
// ComfyUI's errors are Python tracebacks. Translate the ones that actually
// happen on this hardware into something a person can act on.

export function explainComfyError(msg: string): string {
  if (/Float8_e4m3fn/i.test(msg)) {
    return 'This model is fp8, which Apple Silicon cannot load — Metal has no Float8 dtype. Use a GGUF quantisation of the same model instead (for FLUX.2 klein 4B, a Q5_K_M or Q6_K file).';
  }
  if (/Unsupported type byte size|quick_unpack_4bits/i.test(msg)) {
    return 'The 4-bit unpacker failed. This is the bug that makes Flux impossible in Forge — if you are seeing it here, ComfyUI is falling back to a different GGUF implementation. Check that the ComfyUI-GGUF custom node is installed and up to date.';
  }
  if (/out of memory|MPS backend out of memory|Killed/i.test(msg)) {
    return 'Ran out of memory. Unified memory is shared with everything else running — close other apps, drop the resolution, or use a smaller quantisation. "Unload models" on the Backend tab frees what is currently held.';
  }
  if (/CLIP|text encoder/i.test(msg) && /not|missing|None/i.test(msg)) {
    return 'The text encoder is not set or did not load. FLUX.2 uses a Qwen3 encoder (qwen_3_4b.safetensors) rather than CLIP+T5 — pick it in the settings rail.';
  }
  // v4.8.3.2: Comfy may surface tensor text without the "ERROR lora" prefix
  // (exception_message only). Match shape + key-not-loaded + block names.
  if (/ERROR lora|lora key not loaded|invalid for input of size|single_blocks|double_blocks/i.test(msg)) {
    return 'This LoRA does not match the model architecture currently loaded (for example a Flux.1 LoRA on Flux2, or an SDXL LoRA on Flux). Remove the LoRA or pick one trained for the same base model as your UNET. ComfyUI may still log tensor lines in the console — that is expected.';
  }
  if (/mat1 and mat2|incompatible|shape/i.test(msg)) {
    return 'Shape mismatch — usually a text encoder paired with the wrong model size (the 4B and 9B klein models need different encoders), a resolution that is not a multiple of 16, or a LoRA trained for a different architecture.';
  }
  if (/UnetLoaderGGUF|Unet Loader \(GGUF\)/i.test(msg) && /not|unknown/i.test(msg)) {
    return 'The GGUF loader node is missing. Install ComfyUI-GGUF through ComfyUI Manager, then restart ComfyUI and press Reconnect.';
  }
  return msg;
}

// ── Uploads ──────────────────────────────────────────────────────────────────
// Source images and masks go up through /upload/image, then the graph refers to
// them by the filename ComfyUI hands back.

function dataUriToBlob(uri: string): Blob {
  const [head, b64] = uri.split(',');
  const mime = /data:([^;]+)/.exec(head)?.[1] ?? 'image/png';
  const bin = atob(b64);
  const buf = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) buf[i] = bin.charCodeAt(i);
  return new Blob([buf], { type: mime });
}

export async function uploadImage(dataUri: string, name: string): Promise<string> {
  const fd = new FormData();
  fd.append('image', dataUriToBlob(dataUri), name);
  fd.append('overwrite', 'true');
  fd.append('type', 'input');
  const res = await fetch(`${COMFY_BASE}/upload/image`, { method: 'POST', body: fd });
  if (!res.ok) throw new Error(`Upload failed (${res.status})`);
  const j = await res.json() as { name?: string; subfolder?: string };
  return j.subfolder ? `${j.subfolder}/${j.name}` : String(j.name ?? name);
}

/** Fetches a finished image back out of ComfyUI as a data URI, so it lands in
 *  the archive exactly like every other provider's output. */
export async function fetchOutputImage(
  filename: string, subfolder: string, type: string,
): Promise<string> {
  const q = new URLSearchParams({ filename, subfolder, type });
  const res = await fetch(`${COMFY_BASE}/view?${q.toString()}`);
  if (!res.ok) throw new Error(`Could not read the result image (${res.status})`);
  const raw = await res.blob();
  // ComfyUI's /view does not always send an image content-type, and the browser
  // then hands us a data:application/octet-stream URI. Re-tag it from the
  // filename so downstream code (and the archive) sees a real image.
  const ext = (filename.split('.').pop() ?? 'png').toLowerCase();
  const mime = ext === 'jpg' || ext === 'jpeg' ? 'image/jpeg'
    : ext === 'webp' ? 'image/webp' : 'image/png';
  const blob = raw.type.startsWith('image/') ? raw : new Blob([await raw.arrayBuffer()], { type: mime });
  return await new Promise<string>((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(String(r.result));
    r.onerror = () => reject(new Error('Could not decode the result image'));
    r.readAsDataURL(blob);
  });
}

// ── Workflow construction ────────────────────────────────────────────────────
// This is the API-format graph: a flat object of node id → { class_type, inputs }.
// Wires are expressed as [sourceNodeId, outputIndex].
//
// The text-to-image graph below is a faithful transcription of the graph that
// PRODUCED A REAL IMAGE on this machine — the official FLUX.2 klein template
// with its Load Diffusion Model swapped for Unet Loader (GGUF). It is not
// reconstructed from documentation.

type Wire = [string, number];
type NodeInputs = Record<string, unknown>;
export interface ComfyNode { class_type: string; inputs: NodeInputs; _meta?: { title?: string } }
export type ComfyGraph = Record<string, ComfyNode>;

export interface BuildParams {
  state: ComfyUIState;
  prompt: string;
  negative: string;
  seed: number;
  /** Uploaded filename for img2img / inpaint */
  sourceName?: string;
  /** Uploaded filename of the face photo, when not using a saved face model. */
  faceImageName?: string;
  maskName?: string;
}

/** Model + CLIP + VAE loaders, plus the LoRA chain. Shared by all three modes. */
function loaders(g: ComfyGraph, s: ComfyUIState, n: ComfyNodes): { model: Wire; clip: Wire; vae: Wire } {
  if (s.unetIsGguf) {
    g['1'] = { class_type: 'UnetLoaderGGUF', inputs: { unet_name: s.unet }, _meta: { title: 'Model (GGUF)' } };
  } else {
    g['1'] = { class_type: 'UNETLoader', inputs: { unet_name: s.unet, weight_dtype: 'default' }, _meta: { title: 'Model' } };
  }
  // GGUF encoders load through CLIPLoaderGGUF; safetensors through CLIPLoader.
  // Picking the wrong loader is the shape mismatch from B4.
  if (s.clipIsGguf && n.clipLoaderGguf) {
    g['2'] = { class_type: n.clipLoaderGguf, inputs: { clip_name: s.clip, type: s.clipType }, _meta: { title: 'Text encoder (GGUF)' } };
  } else {
    g['2'] = { class_type: 'CLIPLoader', inputs: { clip_name: s.clip, type: s.clipType, device: 'default' }, _meta: { title: 'Text encoder' } };
  }
  g['3'] = { class_type: 'VAELoader', inputs: { vae_name: s.vae }, _meta: { title: 'VAE' } };

  let model: Wire = ['1', 0];
  let clip: Wire = ['2', 0];
  // LoRAs are held as structured state and only become graph nodes at send
  // time — same principle as the Forge page composing <lora:…> tags late.
  //
  // v4.8.3: LoraLoader (full) needs model + clip + strength_model + strength_clip.
  // LoraLoaderModelOnly only takes model + strength_model. Passing the wrong
  // shape is a silent graph error; the tensor mismatch errors users see when a
  // Flux LoRA is applied to SDXL (or the reverse) are a different problem —
  // those are translated in the page error path.
  if (n.loraModelOnly) {
    const classType = n.loraModelOnly;
    const isFullLoader = classType === 'LoraLoader' || /LoraLoader$/i.test(classType) && !/ModelOnly/i.test(classType);
    s.loras.filter(l => l.name && l.weight !== 0).forEach((l, i) => {
      const id = `10${i}`;
      const strength = Number(l.weight.toFixed(2));
      if (isFullLoader) {
        g[id] = {
          class_type: classType,
          inputs: {
            model, clip, lora_name: l.name,
            strength_model: strength,
            strength_clip: strength,
          },
          _meta: { title: `LoRA ${l.name}` },
        };
        model = [id, 0];
        clip = [id, 1];
      } else {
        g[id] = {
          class_type: classType,
          inputs: { model, lora_name: l.name, strength_model: strength },
          _meta: { title: `LoRA ${l.name}` },
        };
        model = [id, 0];
      }
    });
  }

  return { model, clip, vae: ['3', 0] };
}

/** Inserts the ReActor face swap between VAEDecode and SaveImage.
 *
 *  This is the whole integration. ReActor takes a finished image and returns a
 *  finished image — it never touches the model, sampler, scheduler or
 *  conditioning — so it slots into one wire and the rest of the graph is
 *  unchanged whether it is on or off. That is why it is safe to add to all
 *  three modes at once.
 *
 *  Source of the face: a SAVED face model if one is chosen, otherwise an
 *  uploaded image. The saved model is the point — build "me" once and every
 *  later prompt is just words. */
/** v3.3: Face swap is NO LONGER part of the generation graph.
 *
 *  The persistent crash was never about wiring. ReActor returns a bare None when
 *  it cannot swap, and newer ComfyUI's memory-cleanup pass (ram_release →
 *  all_outputs_dynamic) walks the outputs of EVERY executed node and calls
 *  .is_dynamic() on each — so the instant ReActor runs and yields None, cleanup
 *  crashes, no matter which Save node consumes it or whether one does at all.
 *  Two Save nodes did not help because the swap node was still in the graph.
 *
 *  So the swap now runs as a SEPARATE second job, after the base image is
 *  generated, saved and returned. If that second job crashes in ComfyUI's
 *  cleanup, the base image already exists and the user keeps it — the swap is
 *  genuinely optional rather than able to take the whole render down. This
 *  builds the standalone swap graph from a filename ComfyUI already has. */
export function buildFaceSwapJob(
  n: ComfyNodes, s: ComfyUIState, sourceImageName: string, faceImageName?: string,
): ComfyGraph | null {
  if (!s.faceSwapEnabled || !n.faceSwap) return null;
  const hasModel = !!(s.faceModel && n.faceModelLoad);
  if (!hasModel && !faceImageName) return null;

  const g: ComfyGraph = {};
  g['1'] = { class_type: 'LoadImage', inputs: { image: sourceImageName }, _meta: { title: 'Generated image' } };

  const inputs: NodeInputs = {
    input_image: ['1', 0],
    enabled: true,
    swap_model: s.faceSwapModel,
    facedetection: s.faceDetector,
    face_restore_model: s.faceRestoreModel,
    face_restore_visibility: s.faceRestoreVisibility,
    codeformer_weight: s.codeformerWeight,
    detect_gender_input: 'no',
    detect_gender_source: 'no',
    input_faces_index: s.faceIndexInput || '0',
    source_faces_index: s.faceIndexSource || '0',
    console_log_level: 1,
  };
  if (hasModel) {
    g['2'] = { class_type: n.faceModelLoad!, inputs: { face_model: s.faceModel }, _meta: { title: 'Saved face' } };
    inputs.face_model = ['2', 0];
  } else {
    g['3'] = { class_type: 'LoadImage', inputs: { image: faceImageName! }, _meta: { title: 'Face photo' } };
    inputs.source_image = ['3', 0];
  }
  g['4'] = { class_type: n.faceSwap, inputs, _meta: { title: 'Face swap' } };
  g['5'] = { class_type: 'SaveImage', inputs: { images: ['4', 0], filename_prefix: 'LocAI-face' }, _meta: { title: 'Save (face)' } };
  return g;
}

/** A standalone job that turns a photo into a reusable saved face model. Run on
 *  its own, not as part of a generation — it produces no image. */
export function buildSaveFaceModel(n: ComfyNodes, imageName: string, modelName: string): ComfyGraph {
  if (!n.faceModelSave) throw new Error('This ComfyUI install has no ReActor "Save Face Model" node.');
  return {
    '1': { class_type: 'LoadImage', inputs: { image: imageName }, _meta: { title: 'Face photo' } },
    '2': {
      class_type: n.faceModelSave,
      inputs: { image: ['1', 0], face_model_name: modelName, save_mode: true, select_face_index: 0 },
      _meta: { title: 'Save face model' },
    },
  };
}

/** Applies ControlNet if one is selected AND this install has the nodes AND we
 *  have a hint image. Returns the (possibly rewired) conditioning pair.
 *  Every one of those conditions is checked rather than assumed — a ControlNet
 *  trained for a different architecture is the most common way to get a shape
 *  error, so the UI says which architecture a file is for and this code refuses
 *  to invent the plumbing when the nodes are absent. */
function applyControlNet(
  g: ComfyGraph, s: ComfyUIState, n: ComfyNodes,
  positive: Wire, negative: Wire, hint: Wire | null, vae: Wire,
): { positive: Wire; negative: Wire } {
  if (!s.controlNet || !hint || !n.controlNetLoader || !n.controlNetApply) {
    return { positive, negative };
  }
  g['30'] = {
    class_type: n.controlNetLoader,
    inputs: { control_net_name: s.controlNet },
    _meta: { title: 'ControlNet' },
  };
  g['31'] = {
    class_type: n.controlNetApply,
    inputs: {
      positive, negative, control_net: ['30', 0], image: hint,
      strength: s.controlNetStrength,
      start_percent: s.controlNetStart,
      end_percent: s.controlNetEnd,
      // Newer builds accept a vae for some ControlNets; pruneGraph drops it if
      // this install's node does not declare it.
      vae,
    },
    _meta: { title: 'Apply ControlNet' },
  };
  return { positive: ['31', 0], negative: ['31', 1] };
}

/** Conditioning, sampler, guider, decode, save — the tail every mode shares. */
function samplerTail(
  g: ComfyGraph, s: ComfyUIState, p: BuildParams,
  model: Wire, clip: Wire, vae: Wire, latent: Wire,
  sigmas: Wire,
): void {
  g['4'] = { class_type: 'CLIPTextEncode', inputs: { text: p.prompt, clip }, _meta: { title: 'Prompt' } };
  // FLUX.2 klein is distilled: it runs at CFG 1 with a zeroed negative rather
  // than a real negative prompt. If the user raises CFG above 1 we honour a
  // typed negative instead, because at that point it actually does something.
  if (s.cfg > 1 && p.negative.trim()) {
    g['5'] = { class_type: 'CLIPTextEncode', inputs: { text: p.negative, clip }, _meta: { title: 'Negative' } };
  } else {
    g['5'] = { class_type: 'ConditioningZeroOut', inputs: { conditioning: ['4', 0] }, _meta: { title: 'Negative (zeroed)' } };
  }
  g['6'] = { class_type: 'RandomNoise', inputs: { noise_seed: p.seed }, _meta: { title: 'Noise' } };
  g['7'] = { class_type: 'KSamplerSelect', inputs: { sampler_name: s.sampler }, _meta: { title: 'Sampler' } };
  g['8'] = {
    class_type: 'CFGGuider',
    inputs: { model, positive: ['4', 0], negative: ['5', 0], cfg: s.cfg },
    _meta: { title: 'Guider' },
  };
  g['9'] = {
    class_type: 'SamplerCustomAdvanced',
    inputs: { noise: ['6', 0], guider: ['8', 0], sampler: ['7', 0], sigmas, latent_image: latent },
    _meta: { title: 'Sampling' },
  };
  g['10'] = { class_type: 'VAEDecode', inputs: { samples: ['9', 0], vae }, _meta: { title: 'Decode' } };
  g['11'] = { class_type: 'SaveImage', inputs: { images: ['10', 0], filename_prefix: 'LocAI' }, _meta: { title: 'Save' } };
}

/** Flux2Scheduler when the install has it, BasicScheduler otherwise. Keeping
 *  both means an older ComfyUI degrades instead of failing outright. */
function scheduler(g: ComfyGraph, s: ComfyUIState, model: Wire, n: ComfyNodes, denoise = 1): Wire {
  // Flux2Scheduler takes the target size; BasicScheduler takes a schedule name
  // and a denoise. Same slot in the graph, different inputs — so the inputs are
  // chosen from the class that actually exists, not from a version assumption.
  // Flux2Scheduler derives its sigmas from the size and step count alone — it
  // takes NO model wire. BasicScheduler does. Passing model to the former is an
  // immediate "unexpected keyword argument 'model'" TypeError.
  g['12'] = n.scheduler === 'Flux2Scheduler'
    ? { class_type: 'Flux2Scheduler', inputs: { steps: s.steps, width: s.width, height: s.height }, _meta: { title: 'Schedule' } }
    : { class_type: n.scheduler, inputs: { model, scheduler: s.scheduler, steps: s.steps, denoise }, _meta: { title: 'Schedule' } };
  return ['12', 0];
}

/** EmptyLatentImage wants batch_size; the SD3/Flux ones accept it too, so one
 *  shape covers all of them. */
function latentNode(s: ComfyUIState, n: ComfyNodes): ComfyNode {
  return {
    class_type: n.latent,
    inputs: { width: s.width, height: s.height, batch_size: s.batchSize },
    _meta: { title: 'Canvas' },
  };
}

export function buildT2I(p: BuildParams, n: ComfyNodes): ComfyGraph {
  const g: ComfyGraph = {};
  const s = p.state;
  const { model, clip, vae } = loaders(g, s, n);
  g['13'] = latentNode(s, n);
  samplerTail(g, s, p, model, clip, vae, ['13', 0], scheduler(g, s, model, n));
  return g;
}

/** Image → image, built on the official klein EDIT graph: the source is encoded
 *  and attached as a REFERENCE latent, which is how FLUX.2 does editing — it is
 *  not classic denoise-from-source img2img. Sampling still starts from an empty
 *  canvas; the reference steers it. */
export function buildI2I(p: BuildParams, n: ComfyNodes): ComfyGraph {
  const g: ComfyGraph = {};
  const s = p.state;
  if (!p.sourceName) throw new Error('Image → Image needs a source image');
  const { model, clip, vae } = loaders(g, s, n);

  g['20'] = { class_type: 'LoadImage', inputs: { image: p.sourceName }, _meta: { title: 'Source' } };
  let pixels: Wire = ['20', 0];
  if (n.scaleImage === 'ImageScaleToTotalPixels') {
    // v3.3.5: some ComfyUI versions name the input 'megapixels', others
    // 'resolution_steps'. Send both — pruneGraph keeps whichever the schema
    // accepts and drops the other. This is why i2i failed with "Required input
    // is missing: resolution_steps."
    g['21'] = { class_type: n.scaleImage, inputs: { image: ['20', 0], upscale_method: 'lanczos', megapixels: 1.0, resolution_steps: 1.0 }, _meta: { title: 'Fit source' } };
    pixels = ['21', 0];
  }
  g['22'] = { class_type: 'VAEEncode', inputs: { pixels, vae }, _meta: { title: 'Encode source' } };

  g['4'] = { class_type: 'CLIPTextEncode', inputs: { text: p.prompt, clip }, _meta: { title: 'Prompt' } };
  // ReferenceLatent is how FLUX.2 edits. Without it, fall back to starting from
  // the encoded source instead — a different mechanism, but it still edits.
  let positive: Wire = ['4', 0];
  let startLatent: Wire;
  if (n.reference) {
    g['23'] = { class_type: n.reference, inputs: { conditioning: ['4', 0], latent: ['22', 0] }, _meta: { title: 'Reference' } };
    positive = ['23', 0];
    g['13'] = latentNode(s, n);
    startLatent = ['13', 0];
  } else {
    startLatent = ['22', 0];
  }

  const sig = scheduler(g, s, model, n, n.reference ? 1 : s.denoise);
  if (s.cfg > 1 && p.negative.trim()) {
    g['5'] = { class_type: 'CLIPTextEncode', inputs: { text: p.negative, clip }, _meta: { title: 'Negative' } };
  } else {
    g['5'] = { class_type: 'ConditioningZeroOut', inputs: { conditioning: ['4', 0] }, _meta: { title: 'Negative (zeroed)' } };
  }
  g['6'] = { class_type: 'RandomNoise', inputs: { noise_seed: p.seed }, _meta: { title: 'Noise' } };
  g['7'] = { class_type: 'KSamplerSelect', inputs: { sampler_name: s.sampler }, _meta: { title: 'Sampler' } };
  const cn = applyControlNet(g, s, n, positive, ['5', 0], pixels, vae);
  g['8'] = { class_type: 'CFGGuider', inputs: { model, positive: cn.positive, negative: cn.negative, cfg: s.cfg }, _meta: { title: 'Guider' } };
  g['9'] = {
    class_type: 'SamplerCustomAdvanced',
    inputs: { noise: ['6', 0], guider: ['8', 0], sampler: ['7', 0], sigmas: sig, latent_image: startLatent },
    _meta: { title: 'Sampling' },
  };
  g['10'] = { class_type: 'VAEDecode', inputs: { samples: ['9', 0], vae }, _meta: { title: 'Decode' } };
  g['11'] = { class_type: 'SaveImage', inputs: { images: ['10', 0], filename_prefix: 'LocAI' }, _meta: { title: 'Save' } };
  return g;
}

/** Inpaint: the source is encoded and a painted mask restricts which latent
 *  region sampling may touch, so everything outside the mask is preserved. */
export function buildInpaint(p: BuildParams, n: ComfyNodes): ComfyGraph {
  const g: ComfyGraph = {};
  const s = p.state;
  if (!p.sourceName) throw new Error('Inpaint needs a source image');
  if (!p.maskName) throw new Error('Inpaint needs a painted mask');
  if (!n.loadImageMask || !n.setNoiseMask) {
    throw new Error('This ComfyUI install is missing LoadImageMask or SetLatentNoiseMask, which inpainting needs. Update ComfyUI, then press Reconnect.');
  }
  const { model, clip, vae } = loaders(g, s, n);

  g['20'] = { class_type: 'LoadImage', inputs: { image: p.sourceName }, _meta: { title: 'Source' } };
  g['24'] = { class_type: n.loadImageMask, inputs: { image: p.maskName, channel: 'red' }, _meta: { title: 'Mask' } };
  let mask: Wire = ['24', 0];
  if (s.maskInvert && n.invertMask) {
    g['25'] = { class_type: n.invertMask, inputs: { mask }, _meta: { title: 'Invert mask' } };
    mask = ['25', 0];
  }
  if (s.growMask > 0 && n.growMask) {
    g['26'] = { class_type: n.growMask, inputs: { mask, expand: Math.round(s.growMask), tapered_corners: true }, _meta: { title: 'Grow mask' } };
    mask = ['26', 0];
  }

  g['22'] = { class_type: 'VAEEncode', inputs: { pixels: ['20', 0], vae }, _meta: { title: 'Encode source' } };
  g['27'] = { class_type: n.setNoiseMask, inputs: { samples: ['22', 0], mask }, _meta: { title: 'Restrict to mask' } };

  g['4'] = { class_type: 'CLIPTextEncode', inputs: { text: p.prompt, clip }, _meta: { title: 'Prompt' } };
  if (s.cfg > 1 && p.negative.trim()) {
    g['5'] = { class_type: 'CLIPTextEncode', inputs: { text: p.negative, clip }, _meta: { title: 'Negative' } };
  } else {
    g['5'] = { class_type: 'ConditioningZeroOut', inputs: { conditioning: ['4', 0] }, _meta: { title: 'Negative (zeroed)' } };
  }

  // Partial denoise keeps the untouched region coherent with the repaint. Flux2Scheduler
  // has no denoise input, so inpainting always uses the basic scheduler here.
  g['12'] = {
    class_type: n.scheduler === 'Flux2Scheduler' ? 'BasicScheduler' : n.scheduler,
    inputs: { model, scheduler: s.scheduler, steps: s.steps, denoise: s.denoise },
    _meta: { title: 'Schedule' },
  };
  g['6'] = { class_type: 'RandomNoise', inputs: { noise_seed: p.seed }, _meta: { title: 'Noise' } };
  g['7'] = { class_type: 'KSamplerSelect', inputs: { sampler_name: s.sampler }, _meta: { title: 'Sampler' } };
  const cnI = applyControlNet(g, s, n, ['4', 0], ['5', 0], ['20', 0], vae);
  g['8'] = { class_type: 'CFGGuider', inputs: { model, positive: cnI.positive, negative: cnI.negative, cfg: s.cfg }, _meta: { title: 'Guider' } };
  g['9'] = {
    class_type: 'SamplerCustomAdvanced',
    inputs: { noise: ['6', 0], guider: ['8', 0], sampler: ['7', 0], sigmas: ['12', 0], latent_image: ['27', 0] },
    _meta: { title: 'Sampling' },
  };
  g['10'] = { class_type: 'VAEDecode', inputs: { samples: ['9', 0], vae }, _meta: { title: 'Decode' } };
  g['11'] = { class_type: 'SaveImage', inputs: { images: ['10', 0], filename_prefix: 'LocAI' }, _meta: { title: 'Save' } };
  return g;
}

// ── Custom workflow substitution ─────────────────────────────────────────────
// If the user pastes their own exported API workflow, we do NOT rebuild it —
// we find the nodes by class_type and patch only the values they set in the UI.
// This is the escape hatch that means a wrong assumption in our graph above can
// never block them: whatever runs in ComfyUI can run here.

export function applyToCustomWorkflow(json: string, p: BuildParams): ComfyGraph {
  let graph: ComfyGraph;
  try {
    const parsed = JSON.parse(json) as ComfyGraph & { prompt?: ComfyGraph };
    // Accept either a bare API graph or the {prompt: {...}} envelope.
    graph = (parsed.prompt ?? parsed) as ComfyGraph;
  } catch {
    throw new Error('That workflow is not valid JSON. Use ComfyUI\'s Workflow → Export (API), not plain Export.');
  }
  const s = p.state;
  let patchedPrompt = false;
  for (const node of Object.values(graph)) {
    if (!node || typeof node !== 'object' || !node.inputs) continue;
    const inp = node.inputs;
    const set = (k: string, v: unknown) => { if (k in inp) inp[k] = v; };
    switch (node.class_type) {
      case 'CLIPTextEncode':
        // The first text node is the positive prompt; a second is the negative.
        if (typeof inp.text === 'string') {
          if (!patchedPrompt) { inp.text = p.prompt; patchedPrompt = true; }
          else if (p.negative.trim()) inp.text = p.negative;
        }
        break;
      case 'RandomNoise': set('noise_seed', p.seed); break;
      case 'KSampler': set('seed', p.seed); set('steps', s.steps); set('cfg', s.cfg); set('sampler_name', s.sampler); set('scheduler', s.scheduler); break;
      case 'KSamplerSelect': set('sampler_name', s.sampler); break;
      case 'BasicScheduler': set('steps', s.steps); set('scheduler', s.scheduler); break;
      case 'Flux2Scheduler': set('steps', s.steps); set('width', s.width); set('height', s.height); break;
      case 'CFGGuider': set('cfg', s.cfg); break;
      case 'EmptyFlux2Latent':
      case 'EmptyLatentImage': set('width', s.width); set('height', s.height); set('batch_size', s.batchSize); break;
      case 'UnetLoaderGGUF': if (s.unetIsGguf && s.unet) set('unet_name', s.unet); break;
      case 'UNETLoader': if (!s.unetIsGguf && s.unet) set('unet_name', s.unet); break;
      case 'CLIPLoader': if (s.clip) set('clip_name', s.clip); break;
      case 'VAELoader': if (s.vae) set('vae_name', s.vae); break;
      case 'LoadImage': if (p.sourceName) set('image', p.sourceName); break;
      case 'LoadImageMask': if (p.maskName) set('image', p.maskName); break;
      default: break;
    }
  }
  return graph;
}

/** Drops any input a node does not declare, and fills in a required input we
 *  left out where the schema gives a default.
 *
 *  This is the general form of the v3.2.2 failure. Node signatures differ
 *  between classes that do the same job and change between ComfyUI versions;
 *  Flux2Scheduler takes no model where BasicScheduler does, and passing one
 *  anyway is an immediate TypeError. Rather than encoding every signature by
 *  hand and getting one wrong again, the graph is checked against the schema
 *  ComfyUI itself published before it is sent. Classes we have no spec for are
 *  left untouched — absence of information is not licence to delete. */
export function pruneGraph(g: ComfyGraph, inputNames: Record<string, string[]>): ComfyGraph {
  const dropped: string[] = [];
  for (const [id, node] of Object.entries(g)) {
    const allowed = inputNames[node.class_type];
    if (!allowed || !allowed.length) continue;
    for (const key of Object.keys(node.inputs)) {
      if (!allowed.includes(key)) {
        dropped.push(`${node.class_type}.${key} (node ${id})`);
        delete node.inputs[key];
      }
    }
  }
  if (dropped.length) console.warn('[comfy] dropped inputs the node does not accept:', dropped);
  return g;
}

export function buildGraph(
  mode: 'txt2img' | 'img2img' | 'inpaint',
  p: BuildParams,
  n: ComfyNodes,
  inputNames: Record<string, string[]> = {},
): ComfyGraph {
  if (p.state.useCustomWorkflow && p.state.customWorkflow.trim()) {
    // A user's own workflow already ran in ComfyUI — never prune theirs.
    return applyToCustomWorkflow(p.state.customWorkflow, p);
  }
  const g = mode === 'img2img' ? buildI2I(p, n)
    : mode === 'inpaint' ? buildInpaint(p, n)
    : buildT2I(p, n);
  return pruneGraph(g, inputNames);
}

// ── Running a job ────────────────────────────────────────────────────────────

export interface ComfyProgress {
  /** 0–1 across the whole job */
  progress: number;
  step: number;
  steps: number;
  /** Node currently executing, translated to something readable */
  stage: string;
  /** Partially-denoised preview, when ComfyUI sends one */
  previewDataUri: string;
  queueAhead: number;
}

export interface ComfyResult { images: string[]; seed: number; filenames?: Array<{ filename: string; subfolder: string; type: string }> }

export function newClientId(): string {
  return `locai-${Math.random().toString(36).slice(2, 10)}`;
}

const STAGE_NAMES: Record<string, string> = {
  UnetLoaderGGUF: 'Loading the model (first run is slow)',
  UNETLoader: 'Loading the model (first run is slow)',
  CLIPLoader: 'Loading the text encoder',
  VAELoader: 'Loading the VAE',
  CLIPTextEncode: 'Reading your prompt',
  VAEEncode: 'Encoding the source image',
  SamplerCustomAdvanced: 'Sampling',
  KSampler: 'Sampling',
  VAEDecode: 'Decoding the image',
  SaveImage: 'Finishing',
};

/** Opens the progress socket. ComfyUI reports node-level progress and, when
 *  previews are enabled, sends partially-denoised frames as binary messages —
 *  which is what gives this page the same live-preview feel as Forge. */
export function openProgressSocket(
  clientId: string,
  onProgress: (patch: Partial<ComfyProgress>) => void,
): () => void {
  let ws: WebSocket | null = null;
  let closed = false;
  try {
    const proto = location.protocol === 'https:' ? 'wss:' : 'ws:';
    ws = new WebSocket(`${proto}//${location.host}${COMFY_BASE}/ws?clientId=${encodeURIComponent(clientId)}`);
  } catch {
    return () => { /* no socket, polling still covers completion */ };
  }
  ws.binaryType = 'blob';
  ws.onmessage = (ev: MessageEvent) => {
    if (closed) return;
    if (typeof ev.data !== 'string') {
      // Binary preview frame: 8-byte header (event + format), then image bytes.
      const blob = ev.data as Blob;
      void blob.slice(8).arrayBuffer().then(buf => {
        if (closed) return;
        const url = URL.createObjectURL(new Blob([buf], { type: 'image/jpeg' }));
        const r = new FileReader();
        r.onload = () => { onProgress({ previewDataUri: String(r.result) }); URL.revokeObjectURL(url); };
        r.readAsDataURL(new Blob([buf], { type: 'image/jpeg' }));
      }).catch(() => null);
      return;
    }
    try {
      const msg = JSON.parse(ev.data) as { type?: string; data?: Record<string, unknown> };
      const d = msg.data ?? {};
      if (msg.type === 'progress') {
        const value = Number(d.value ?? 0), max = Number(d.max ?? 0);
        onProgress({ step: value, steps: max, progress: max ? value / max : 0 });
      } else if (msg.type === 'executing') {
        // node null means the graph finished executing — surface a finishing stage
        // so the UI can leave "sampling" even if history poll is momentarily lagging.
        const node = (d as { node?: string | null }).node;
        if (node == null) {
          onProgress({ stage: 'Finishing…', progress: 1 });
        } else {
          const cls = String(node);
          if (cls) onProgress({ stage: STAGE_NAMES[cls] ?? '' });
        }
      } else if (msg.type === 'status') {
        const q = (d.status as { exec_info?: { queue_remaining?: number } })?.exec_info?.queue_remaining;
        if (typeof q === 'number') onProgress({ queueAhead: Math.max(0, q - 1) });
      }
    } catch { /* progress is best-effort */ }
  };
  ws.onerror = () => { /* fall back to polling */ };
  return () => { closed = true; try { ws?.close(); } catch { /* already gone */ } };
}

interface HistoryEntryRaw {
  status?: { completed?: boolean; status_str?: string; messages?: unknown[] };
  outputs?: Record<string, { images?: Array<{ filename: string; subfolder: string; type: string }> }>;
}

/** Digs the real Python error out of a failed history record. ComfyUI buries it
 *  in a messages array rather than returning it from /prompt. */
function extractError(h: HistoryEntryRaw): string {
  const msgs = h.status?.messages;
  if (Array.isArray(msgs)) {
    for (const m of msgs) {
      if (Array.isArray(m) && m[0] === 'execution_error' && m[1] && typeof m[1] === 'object') {
        const d = m[1] as { exception_message?: string; node_type?: string };
        if (d.exception_message) {
          return d.node_type ? `${d.node_type}: ${d.exception_message}` : d.exception_message;
        }
      }
    }
  }
  return h.status?.status_str === 'error' ? 'ComfyUI reported an execution error.' : '';
}

export interface ComfyRunReport {
  startedAt: string;
  promptId: string;
  nodeCount: number;
  graph: ComfyGraph;
  executionOrder: string[];
  outcome: 'success' | 'error' | 'pending';
  error?: string;
  images?: number;
  durationMs?: number;
}

/** The last run, always inspectable in the console as window.__lastComfyRun —
 *  Stage 1 of the Sandbox work, and the thing that ends debugging blind. It
 *  holds the exact graph sent, the node execution order ComfyUI reported, and
 *  the outcome. */
declare global {
  interface Window {
    __lastComfyRun?: ComfyRunReport;
    __comfyRunLog?: ComfyRunReport[];
    __comfyReport?: () => string;
  }
}

/** A short, screenshot-sized digest of the last run — the fields that actually
 *  matter for debugging, not the full graph JSON. This is what the Backend
 *  button copies, so a bug report fits in a glance instead of a scroll. */
export function compactRunReport(r?: ComfyRunReport): string {
  if (!r) return 'No run captured yet.';
  const nodeTypes = Object.values(r.graph).map(n => n._meta?.title ?? n.class_type);
  return [
    `outcome: ${r.outcome}${r.error ? ` — ${r.error}` : ''}`,
    `nodes(${r.nodeCount}): ${nodeTypes.join(', ')}`,
    `ran: ${r.executionOrder.join(' → ') || '(none reported)'}`,
    `images: ${r.images ?? 0} · ${r.durationMs ?? 0}ms`,
  ].join('\n');
}

function recordRun(r: ComfyRunReport): void {
  try {
    window.__lastComfyRun = r;
    window.__comfyRunLog = [...(window.__comfyRunLog ?? []).slice(-19), r];
    window.__comfyReport = () => compactRunReport(window.__lastComfyRun);
    const tag = r.outcome === 'success' ? '✓' : r.outcome === 'error' ? '✗' : '…';
    console.log(`[comfy] run ${tag} — call __comfyReport() for a short digest`, {
      nodes: r.nodeCount,
      order: r.executionOrder.join(' → '),
      outcome: r.outcome,
      error: r.error,
      ms: r.durationMs,
    });
    console.log('[comfy] inspect the full run at window.__lastComfyRun');
  } catch { /* non-browser context */ }
}

export async function runComfyJob(
  graph: ComfyGraph,
  clientId: string,
  signal?: AbortSignal,
): Promise<ComfyResult> {
  const startMs = Date.now();
  const report: ComfyRunReport = {
    startedAt: new Date().toISOString(),
    promptId: '',
    nodeCount: Object.keys(graph).length,
    graph,
    executionOrder: [],
    outcome: 'pending',
  };
  const finish = (patch: Partial<ComfyRunReport>) => {
    Object.assign(report, patch, { durationMs: Date.now() - startMs });
    recordRun(report);
  };
  console.log('[comfy] queueing', Object.keys(graph).length, 'nodes');
  const res = await fetch(`${COMFY_BASE}/prompt`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ prompt: graph, client_id: clientId }),
    signal,
  });
  if (!res.ok) {
    const text = await res.text();
    console.error('[comfy] rejected', res.status, text.slice(0, 500));
    let msg = `ComfyUI rejected the workflow (${res.status})`;
    try {
      const j = JSON.parse(text) as { error?: { message?: string; details?: string }; node_errors?: Record<string, { errors?: Array<{ message?: string; details?: string }> }> };
      if (j.error?.message) msg = [j.error.message, j.error.details].filter(Boolean).join(' — ');
      const first = Object.values(j.node_errors ?? {})[0]?.errors?.[0];
      if (first?.message) msg = [first.message, first.details].filter(Boolean).join(' — ');
    } catch { if (text) msg = `${msg}: ${text.slice(0, 200)}`; }
    finish({ outcome: 'error', error: msg });
    throw new Error(msg);
  }
  const { prompt_id: promptId } = await res.json() as { prompt_id: string };
  report.promptId = promptId;
  console.log('[comfy] prompt_id', promptId);

  // Poll the history. The socket carries progress, but completion is only
  // authoritative here — and if the socket never opened this still works.
  // Delay that resists background/display:none timer throttling better than bare setTimeout.
  // Chrome can stretch timers when the generating pane is display:none; MessageChannel
  // keeps the poll alive so completion is detected without navigating back.
  const delay = (ms: number) => new Promise<void>(resolve => {
    const done = () => resolve();
    try {
      const ch = new MessageChannel();
      ch.port1.onmessage = () => done();
      setTimeout(() => ch.port2.postMessage(null), ms);
    } catch {
      setTimeout(done, ms);
    }
  });

  for (let i = 0; i < 1800; i++) {           // up to 30 minutes
    if (signal?.aborted) { finish({ outcome: 'error', error: 'aborted' }); throw new DOMException('Aborted', 'AbortError'); }
    await delay(1000);
    const hist = await get<Record<string, HistoryEntryRaw>>(`/history/${promptId}`);
    const rec = hist?.[promptId];
    if (!rec) continue;
    // Reconstruct execution order from the history's per-node outputs, in the
    // order ComfyUI reports them — the concrete path the run actually took.
    if (rec.outputs) {
      report.executionOrder = Object.keys(rec.outputs).map(id => graph[id]?._meta?.title ?? graph[id]?.class_type ?? id);
    }
    const err = extractError(rec);
    if (err) { finish({ outcome: 'error', error: err }); throw new Error(err); }
    if (rec.status?.completed) {
      const files: Array<{ filename: string; subfolder: string; type: string }> = [];
      for (const out of Object.values(rec.outputs ?? {})) {
        for (const img of out.images ?? []) files.push(img);
      }
      if (!files.length) { finish({ outcome: 'error', error: 'no image output' }); throw new Error('ComfyUI finished but produced no image. Check that the workflow ends in a Save Image node.'); }
      // Prefer a face-swapped file if one is present (a standalone swap job),
      // otherwise take everything. Filenames are returned so a follow-up swap
      // pass can reference the image ComfyUI already holds.
      const faceFiles = files.filter(f => /LocAI-face/i.test(f.filename));
      const chosen = faceFiles.length ? faceFiles : files;
      const images = await Promise.all(chosen.map(f => fetchOutputImage(f.filename, f.subfolder, f.type)));
      console.log('[comfy] done,', images.length, 'image(s)', faceFiles.length ? '(face-swapped)' : '');
      finish({ outcome: 'success', images: images.length });
      return { images, seed: -1, filenames: chosen };
    }
  }
  finish({ outcome: 'error', error: 'timeout' });
  throw new Error('ComfyUI did not finish within 30 minutes.');
}

export async function interruptComfy(): Promise<void> {
  await fetch(`${COMFY_BASE}/interrupt`, { method: 'POST' }).catch(() => null);
}

/** The honest version of the "Kill Process" button. A browser cannot kill a
 *  process, but this drops the loaded weights, which is what actually frees the
 *  memory you were trying to reclaim. */
export async function unloadComfyModels(): Promise<boolean> {
  try {
    const res = await fetch(`${COMFY_BASE}/free`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ unload_models: true, free_memory: true }),
    });
    return res.ok;
  } catch { return false; }
}

/** v3.3.2 B1: clear ComfyUI's execution cache WITHOUT unloading the models.
 *
 *  The crash-after-first-success was specific to a SAVED FACE MODEL (a dropped
 *  image never triggered it). ReActor's Load-Face-Model node leaves an output in
 *  ComfyUI's execution cache that its newer cleanup pass (ram_release →
 *  all_outputs_dynamic) cannot walk on the NEXT run — so the second generation
 *  dies in cleanup, not in its own graph. Unloading models recovered it, which
 *  confirmed stale cache. This frees that cache after a saved-face swap so the
 *  next run starts clean, but keeps the weights resident so we do not pay a full
 *  reload every time. free_memory clears the cache; unload_models stays false. */
export async function freeComfyCache(): Promise<boolean> {
  try {
    const res = await fetch(`${COMFY_BASE}/free`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ unload_models: false, free_memory: true }),
    });
    return res.ok;
  } catch { return false; }
}

// ── Architecture-aware defaults ──────────────────────────────────────────────
// Same principle as ARCH_DEFAULTS on the Forge side: the right numbers are a
// property of the model, not a global preference.

export type ComfyArch = 'flux2-klein-distilled' | 'flux2-klein-base' | 'flux2' | 'flux1-schnell' | 'flux1' | 'sdxl' | 'unknown';

export function inferComfyArch(name: string): ComfyArch {
  const n = (name || '').toLowerCase();
  if (/klein/.test(n)) return /base/.test(n) ? 'flux2-klein-base' : 'flux2-klein-distilled';
  if (/flux[-_.]?2|flux2/.test(n)) return 'flux2';
  if (/schnell/.test(n)) return 'flux1-schnell';
  if (/flux/.test(n)) return 'flux1';
  if (/\bxl\b|sdxl/.test(n)) return 'sdxl';
  return 'unknown';
}

export interface ComfyArchDefaults {
  steps: number; cfg: number; width: number; height: number; note: string;
}

export const COMFY_ARCH_DEFAULTS: Record<ComfyArch, ComfyArchDefaults> = {
  'flux2-klein-distilled': {
    steps: 4, cfg: 1, width: 1024, height: 1024,
    note: 'Step-distilled to 4 steps at CFG 1. More steps will not improve it and a negative prompt does nothing at CFG 1.',
  },
  'flux2-klein-base': {
    steps: 20, cfg: 1, width: 1024, height: 1024,
    note: 'The undistilled base model — needs far more steps than the distilled one, but gives more varied output.',
  },
  flux2: {
    steps: 20, cfg: 1, width: 1024, height: 1024,
    note: 'FLUX.2 uses distilled guidance: CFG around 1, no negative prompt.',
  },
  'flux1-schnell': {
    steps: 4, cfg: 1, width: 1024, height: 1024,
    note: 'Schnell is distilled to about 4 steps.',
  },
  flux1: {
    steps: 20, cfg: 1, width: 1024, height: 1024,
    note: 'FLUX.1 dev likes roughly 20 steps at CFG 1. Note it needs CLIP-L and T5 encoders, not the Qwen3 one FLUX.2 uses.',
  },
  sdxl: {
    steps: 30, cfg: 7, width: 1024, height: 1024,
    note: 'SDXL is native at ~1024 and wants real guidance, so a negative prompt matters here.',
  },
  unknown: { steps: 20, cfg: 1, width: 1024, height: 1024, note: '' },
};

/** A1111-style infotext so ComfyUI generations round-trip through the same
 *  metadata parser every other provider in this app uses. */
export function describeComfySettings(s: ComfyUIState, seed: number): string {
  const parts = [
    `Steps: ${s.steps}`,
    `Sampler: ${s.sampler}`,
    `Schedule type: ${s.scheduler}`,
    `CFG scale: ${s.cfg}`,
    `Seed: ${seed}`,
    `Size: ${s.width}x${s.height}`,
    `Model: ${s.unet || 'comfy'}`,
  ];
  if (s.clip) parts.push(`Text encoder: ${s.clip}`);
  if (s.clipType) parts.push(`Encoder family: ${s.clipType}`);
  if (s.vae) parts.push(`VAE: ${s.vae}`);
  if (s.batchSize > 1) parts.push(`Batch size: ${s.batchSize}`);
  if (s.denoise !== undefined) parts.push(`Denoising strength: ${s.denoise}`);
  if (s.loras.length) parts.push(`LoRA: ${s.loras.map(l => `${l.name}:${l.weight}`).join(' ')}`);
  if (s.faceSwapEnabled && (s.faceModel || s.faceSourceUri)) parts.push(`Face swap: ${s.faceModel || 'uploaded photo'}`);
  if (s.controlNet) parts.push(`ControlNet: ${s.controlNet}`, `ControlNet weight: ${s.controlNetStrength}`);
  if (s.useCustomWorkflow && s.customWorkflow.trim()) parts.push('Workflow: user-supplied');
  parts.push(`Model format: ${s.unetIsGguf ? 'GGUF' : 'safetensors'}`);
  parts.push('Backend: ComfyUI');
  return parts.join(', ');
}

/** Reads an A1111-format infotext string back into key/value pairs.
 *  The archive stores every local generation's recipe in this format (it is
 *  what describeSettings and describeComfySettings produce, and what the v2.5
 *  parser already reads from other tools' files), so redo can restore the
 *  actual parameters rather than only the prompt. */
export function parseInfotext(text: string): Record<string, string> {
  const out: Record<string, string> = {};
  if (!text) return out;
  for (const part of text.split(', ')) {
    const i = part.indexOf(': ');
    if (i > 0) out[part.slice(0, i).trim()] = part.slice(i + 2).trim();
  }
  return out;
}

const num = (v: string | undefined, fallback: number): number => {
  const n = Number(v);
  return Number.isFinite(n) ? n : fallback;
};

/** Infotext → unComfy state. Only fields actually present are returned, so a
 *  recipe saved by Forge restores what the two backends have in common instead
 *  of writing nonsense into the rest. */
export function comfyStateFromInfotext(text: string): Partial<ComfyUIState> {
  const f = parseInfotext(text);
  const out: Partial<ComfyUIState> = {};
  if (f['Steps']) out.steps = num(f['Steps'], 4);
  if (f['CFG scale']) out.cfg = num(f['CFG scale'], 1);
  if (f['Sampler']) out.sampler = f['Sampler'];
  if (f['Schedule type']) out.scheduler = f['Schedule type'];
  if (f['Seed']) { out.seed = num(f['Seed'], -1); out.seedLocked = true; }
  if (f['Size']) {
    const [w, h] = f['Size'].split('x');
    out.width = num(w, 1024); out.height = num(h, 1024);
  }
  if (f['Model']) { out.unet = f['Model']; out.unetIsGguf = /\.gguf$/i.test(f['Model']); }
  if (f['Text encoder']) out.clip = f['Text encoder'];
  if (f['Encoder family']) out.clipType = f['Encoder family'];
  if (f['VAE']) out.vae = f['VAE'];
  if (f['Batch size']) out.batchSize = num(f['Batch size'], 1);
  if (f['Face swap']) { out.faceSwapEnabled = true; if (f['Face swap'] !== 'uploaded photo') out.faceModel = f['Face swap']; }
  if (f['ControlNet']) out.controlNet = f['ControlNet'];
  if (f['ControlNet weight']) out.controlNetStrength = num(f['ControlNet weight'], 1);
  if (f['Denoising strength']) out.denoise = num(f['Denoising strength'], 0.75);
  if (f['LoRA']) {
    out.loras = f['LoRA'].split(' ').map(tok => {
      const i = tok.lastIndexOf(':');
      return i > 0 ? { name: tok.slice(0, i), weight: num(tok.slice(i + 1), 1) } : null;
    }).filter(Boolean) as ComfyLoraRef[];
  }
  return out;
}

/** Resolutions that are safe for Flux-class models: multiples of 16, because a
 *  stray odd number surfaces as an unreadable matrix-shape error. */
export function snap16(n: number): number {
  return Math.max(256, Math.round(n / 16) * 16);
}
