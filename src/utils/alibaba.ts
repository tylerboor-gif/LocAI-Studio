// ── alibaba.ts (v6.4.2 §18–§21) — ALIBABA / QWEN / WAN ───────────────────────
//
// A NAMED ALIBABA ADAPTER, even where the wire format is OpenAI-compatible.
// §18 is explicit about this: sharing compatibility code internally is fine,
// labelling the provider "OpenAI" is not. Every request here resolves against a
// declared deployment — region + workspace + matching key + endpoint scope —
// and nothing about network egress or location enters the model.
//
// Transports, per §19's "one robust primary":
//   Qwen text   — OpenAI-compatible chat completions on the workspace host.
//   Qwen Image  — DashScope synchronous multimodal generation. Supports 1–3
//                 image references and 1–6 returned images.
//   Wan video   — DashScope async (the only mode HTTP offers).

import { alibabaDeployment, alibabaKeyOf, describeAlibabaResolution, recordAlibabaProfileValidation, recordAlibabaProfileSweep, type AlibabaDeployment, type AlibabaProfile } from './providerConnections';
import { consoleRequest, normalizeConsoleCatalog, nextConsolePage, type ConsolePage } from './providerConsole';
import { recordRawCatalog, type RawModelRow } from './modelDiscovery';
import { fetchWithGatewayRetry, describeProviderFailure, describeStageFailure } from './retryGateway';
import { authorizeProviderResultAsset, authorizeProviderResultAssets } from './resultAssetAuthority';
import { ALIBABA_TEXT_CONTRACTS } from '../data/alibabaContracts';

/* v6.8.8.5 session 4 (Gate D): one Alibaba catalog read, for the profile manager's buttons and the scheduled check alike.
   Cause: the sweep lived inside AlibabaProfileManager, so Alibaba's list was read only when Ty pressed Inspect catalog and
   a new Alibaba model was never seen by the scheduled check. The read is the same as before: GET /api/v1/models on the
   profile's mediated base with its own key, paged through the console's continuation rules (at most 100 pages, a
   repeated cursor stops it), the result recorded on the profile, and with `sweep` every row recorded raw. */
export const ALIBABA_MODELS_PATH = '/api/v1/models';
export interface AlibabaCatalogRead { at: number; ok: boolean; status: number; host: string; raw: string; rows: RawModelRow[]; error?: string }
export async function fetchAlibabaCatalog(profile: AlibabaProfile, opts: { sweep?: boolean; now?: number; signal?: AbortSignal } = {}): Promise<AlibabaCatalogRead> {
  const at = opts.now ?? Date.now(), sweep = opts.sweep ?? true;
  const deployment = alibabaDeployment({ region: profile.region, workspaceId: profile.workspaceId });
  const host = deployment?.host ?? '';
  try {
    if (!deployment) throw new Error('This profile has no valid region and workspace.');
    const pages: string[] = [], rows: RawModelRow[] = [], cursors = new Set<string>();
    let page: ConsolePage | undefined, res: Response, payload: unknown;
    const key = alibabaKeyOf(profile);   // v6.8.8.13 s3: the Keychain's by its mark, else this browser's
    do {
      const req = consoleRequest('alibaba', ALIBABA_MODELS_PATH, key, deployment.baseUrl, page);
      res = await fetch(req.url, { ...req.init, signal: opts.signal }); const rawPage = await res.text(); pages.push(rawPage);
      if (!res.ok) break;
      payload = JSON.parse(rawPage); if (sweep) rows.push(...normalizeConsoleCatalog(payload));
      page = sweep ? nextConsolePage('alibaba', ALIBABA_MODELS_PATH, payload) : undefined;
      if (page) { const cursor = JSON.stringify(page); if (cursors.has(cursor) || pages.length >= 100) throw new Error('Catalog continuation repeated or exceeded the safe page limit.'); cursors.add(cursor); }
    } while (page);
    recordAlibabaProfileValidation(profile.profileId, { at, ok: res.ok, detail: `GET ${ALIBABA_MODELS_PATH} · HTTP ${res.status} · ${deployment.host}`, resolved: { profileId: profile.profileId, region: profile.region, workspace: profile.workspaceId, host: deployment.host } });
    if (res.ok && sweep) {
      recordRawCatalog('alibaba', rows, { account: `${profile.profileId} · ${profile.region} · ${profile.workspaceId}`, endpoint: `${deployment.host}${ALIBABA_MODELS_PATH}`, now: at });
      recordAlibabaProfileSweep(profile.profileId);
    }
    return { at, ok: res.ok, status: res.status, host, raw: pages.join('\n\n'), rows, ...(res.ok ? {} : { error: `Alibaba rejected the catalog read · HTTP ${res.status}` }) };
  } catch (e) {
    const detail = e instanceof Error ? e.message : String(e);
    recordAlibabaProfileValidation(profile.profileId, { at, ok: false, detail });
    return { at, ok: false, status: 0, host, raw: '', rows: [], error: detail };
  }
}

export interface AlibabaCredentials {
  apiKey: string;
  config: Record<string, string>;
}

export interface AlibabaContext extends AlibabaCredentials {
  deployment: AlibabaDeployment;
}

/** Resolve a callable context, or explain exactly what is missing (§12). */
export function alibabaContext(creds: AlibabaCredentials): { ok: true; ctx: AlibabaContext } | { ok: false; error: string; resolved: Record<string, string> } {
  const resolved = describeAlibabaResolution(creds.config);
  if (!creds.apiKey.trim()) return { ok: false, error: 'No Alibaba API key is saved for this connection.', resolved };
  const deployment = alibabaDeployment(creds.config);
  if (!deployment) {
    return {
      ok: false,
      error: 'Alibaba needs a region and a Workspace ID before it can be called. The key must belong to the same region.',
      resolved,
    };
  }
  return { ok: true, ctx: { ...creds, deployment } };
}

const headers = (ctx: AlibabaContext, extra: Record<string, string> = {}): Record<string, string> => ({
  'Content-Type': 'application/json',
  Authorization: `Bearer ${ctx.apiKey}`,
  ...extra,
});

/* ── §28 — ONE ALIBABA JOB LIFECYCLE, TWO SCHEMAS ────────────────────────────
   Qwen Image and Wan share DashScope's task endpoint and status vocabulary, so
   the polling loop is shared. What is NOT shared is how a finished task yields
   its output: image tasks return `results[]`, video tasks return `video_url`.
   Each adapter keeps its own submit and its own extraction. */

export type DashScopeStatus = 'PENDING' | 'RUNNING' | 'SUCCEEDED' | 'FAILED' | 'CANCELED' | 'UNKNOWN';

export interface DashScopeTask {
  taskId: string;
  status: DashScopeStatus;
  /** Present only on SUCCEEDED. Shape differs by service; adapters extract. */
  output?: Record<string, unknown>;
  usage?: Record<string, number | string>;
  error?: string;
}

/** DashScope recommends ~15s between polls; anything tighter is a busy-wait. */
export const DASHSCOPE_POLL_MS = 15_000;

export async function pollDashScopeTask(ctx: AlibabaContext, taskId: string, signal?: AbortSignal): Promise<DashScopeTask> {
  let retried = false;
  const res = await fetchWithGatewayRetry(
    () => fetch(`${ctx.deployment.baseUrl}/api/v1/tasks/${encodeURIComponent(taskId)}`, {
      method: 'GET', headers: headers(ctx), signal,
    }),
    { signal, onRetry: () => { retried = true; } },
  );
  const body = await res.json().catch(() => ({})) as Record<string, unknown>;
  if (!res.ok) {
    return { taskId, status: 'FAILED', error: describeProviderFailure({
      provider: 'Alibaba', endpointFamily: 'task poll', status: res.status,
      providerRequestId: taskId, retried, detail: alibabaError(body, res.status),
    }) };
  }
  const output = (body.output ?? {}) as Record<string, unknown>;
  const status = String(output.task_status ?? 'UNKNOWN').toUpperCase() as DashScopeStatus;
  return {
    taskId,
    status,
    output,
    usage: (body.usage ?? undefined) as Record<string, number | string> | undefined,
    error: status === 'FAILED' ? alibabaError(body, res.status) : undefined,
  };
}

/** Provider errors are surfaced verbatim where possible (§12). */
export function alibabaError(body: Record<string, unknown>, status?: number): string {
  const output = (body.output ?? {}) as Record<string, unknown>;
  const message = body.message ?? output.message ?? (body.error as Record<string, unknown> | undefined)?.message;
  const code = body.code ?? output.code;
  const parts = [code ? String(code) : '', message ? String(message) : ''].filter(Boolean);
  if (parts.length) return parts.join(': ');
  return status ? `Alibaba returned HTTP ${status}.` : 'Alibaba returned an unrecognised error.';
}

/* ── §18 — QWEN3.8-FLASH TEXT ────────────────────────────────────────────────
   OpenAI-compatible chat completions, on the workspace-scoped host. */

export const QWEN_TEXT_MODELS = [
  ...Object.entries(ALIBABA_TEXT_CONTRACTS).map(([id, m]) => ({ id, label: m.label })),
] as const;

/** Exact Responses qualification, separate from compatibility with Chat. */
export function qwenUsesResponses(model: string): boolean {
  return ALIBABA_TEXT_CONTRACTS[model]?.transport === 'responses';
}
export function buildQwenResponsesBody(body: Record<string, unknown>): Record<string, unknown> {
  const contract = ALIBABA_TEXT_CONTRACTS[String(body.model)];
  if (!contract) throw new Error('This Qwen model has no qualified Responses contract.');
  const tools = (Array.isArray(body.tools) ? body.tools : []) as Array<Record<string, unknown>>;
  for (const tool of tools) {
    if (tool.type === 'function' && contract.functionCalling === true) continue;
    if (tool.type === 'web_search' && contract.webSearch === true) continue;
    throw new Error(`Tool ${String(tool.type)} is not qualified for ${String(body.model)}.`);
  }
  const next: Record<string, unknown> = { model: body.model, input: body.input };
  for (const name of ['stream', 'previous_response_id', 'max_output_tokens']) if (body[name] !== undefined) next[name] = body[name];
  if (tools.length) next.tools = tools;
  return next;
}

export interface QwenMessage {
  role: 'system' | 'user' | 'assistant' | 'tool';
  content: string | Array<Record<string, unknown>>;
  tool_call_id?: string;
  tool_calls?: Array<Record<string, unknown>>;
}

export interface QwenTextRequest {
  model: string;
  messages: QwenMessage[];
  stream?: boolean;
  tools?: Array<Record<string, unknown>>;
  temperature?: number;
  max_tokens?: number;
  /** Thinking mode. Serialized only on a streaming transport (see below). */
  enable_thinking?: boolean;
  /** Alibaba accepts 'auto' or 'none' for this contract. */
  tool_choice?: string;
  /** Native ladder value: 'low' | 'medium' | 'xhigh'. Omitted when thinking off. */
  reasoning_effort?: string;
  /** Qwen3.8-Flash defaults this true; historical reasoning stays separate. */
  preserve_thinking?: boolean;
}

export function qwenTextUrl(ctx: AlibabaContext): string {
  return `${ctx.deployment.baseUrl}/compatible-mode/v1/chat/completions`;
}

/**
 * Production guard for Qwen's OpenAI-compatible function-tool dialect.
 *
 * Kept separate from the request fixture because Chat, Code, Projects and the
 * Roundtable all serialize through the shared streaming transport. Every one
 * of those paths calls this same guard before a live body is sent.
 */
/* ── v6.4.3 — ALIBABA SERIALIZER CONSTRAINTS ─────────────────────────────────
   Owner-captured first-party error-reference evidence adds rules this
   serializer could otherwise violate silently. Each is enforced HERE, at the one
   place a Qwen request is built, rather than trusted to callers. */

/** Alibaba accepts these two for this contract. Anything else is refused. */
/* ── v6.4.7 (§4.3) — QWEN REASONING EFFORT, LocAI RUNG → PROVIDER VALUE ──────
   Alibaba's native ladder is `low / medium / xhigh`, with `none` meaning
   thinking off. LocAI shows `Off · Low · Medium · Max` because `xhigh` is not a
   word a person reads as "the most"; `max` is. The mapping lives here, at the
   serializer, so the UI vocabulary and the wire value cannot drift.

   `reasoning_effort` and `thinking_budget` are mutually exclusive at the
   provider — only effort is ever sent. */
export const QWEN_EFFORT_WIRE: Record<string, string | null> = {
  none: null,      // thinking off
  low: 'low',
  medium: 'medium',
  high: 'xhigh',   // LocAI has no separate `high` rung for Qwen; treated as max
  extra: 'xhigh',
  max: 'xhigh',
};

/** The provider value for a LocAI rung, or null when thinking is off. */
export function qwenReasoningEffort(rung: string | undefined): string | null {
  if (!rung) return null;
  return QWEN_EFFORT_WIRE[rung] ?? null;
}

export const QWEN_TOOL_CHOICES = ['auto', 'none'] as const;
/** Reserved provider-side name; a function tool may not use it. */
export const QWEN_RESERVED_TOOL_NAMES = new Set(['search']);

export function qwenFunctionTools(tools: Array<Record<string, unknown>> = []): Array<Record<string, unknown>> {
  return tools.filter(t => {
    const fn = (t.function ?? {}) as Record<string, unknown>;
    const name = String(fn.name ?? t.name ?? '');
    if (!name || !/^[a-zA-Z0-9_-]{1,128}$/.test(name)) return false;
    // `search` collides with a provider-side name and is rejected outright;
    // dropping it here beats a 400 in the middle of a turn.
    return !QWEN_RESERVED_TOOL_NAMES.has(name.toLowerCase());
  }).map(t => (t.type === 'function' && t.function ? t : { type: 'function', function: t.function ?? t }));
}

export interface QwenSerializerOptions {
  /** True only when the chosen transport actually streams incrementally. */
  streaming?: boolean;
  /** LocAI reasoning rung. Mapped to the provider ladder; 'none' = thinking off. */
  reasoningRung?: string;
  /** From the Model Profile: may this model receive array-shaped content? */
  supportsMultimodal?: boolean;
}

/** Flatten array content for a model that cannot accept parts. */
function flattenQwenContent(content: QwenMessage['content']): string {
  if (typeof content === 'string') return content;
  return (content ?? [])
    .map(part => (typeof part.text === 'string' ? part.text : ''))
    .filter(Boolean)
    .join('\n');
}

export function buildQwenTextRequest(req: QwenTextRequest, o: QwenSerializerOptions = {}): QwenTextRequest {
  const out: QwenTextRequest = { model: req.model, messages: req.messages };
  if (req.stream !== undefined) out.stream = req.stream;
  if (req.temperature !== undefined) out.temperature = req.temperature;
  if (req.max_tokens !== undefined) out.max_tokens = req.max_tokens;

  /* `enable_thinking` requires streaming/incremental output. LocAI's Qwen path
     is non-streaming, so the parameter is OMITTED rather than sent and refused:
     a control that cannot work must not appear on the wire either. */
  if (req.enable_thinking !== undefined && o.streaming === true) out.enable_thinking = req.enable_thinking;

  /* §4.3 — effort, or thinking off. Never both an effort and a budget: the
     provider treats them as mutually exclusive, and sending both is a 400. */
  if (o.reasoningRung !== undefined) {
    const wire = qwenReasoningEffort(o.reasoningRung);
    if (wire) out.reasoning_effort = wire;
    else out.enable_thinking = false;
  } else if (req.reasoning_effort) {
    out.reasoning_effort = req.reasoning_effort;
  }
  if (req.preserve_thinking !== undefined) out.preserve_thinking = req.preserve_thinking;

  /* Multimodal content only for models whose profile supports it — a text-only
     model rejects array-shaped content outright. */
  if (o.supportsMultimodal !== true) {
    out.messages = req.messages.map(m => (
      typeof m.content === 'string' ? m : { ...m, content: flattenQwenContent(m.content) }
    ));
  }

  if (req.tool_choice !== undefined) {
    out.tool_choice = (QWEN_TOOL_CHOICES as readonly string[]).includes(String(req.tool_choice))
      ? req.tool_choice
      : 'auto';
  }

  const tools = qwenFunctionTools(req.tools);
  if (tools.length) out.tools = tools;
  return out;
}

/**
 * Order a tool-call continuation the way the provider requires.
 *
 * The assistant message carrying `tool_calls` must be preserved, and each
 * `tool_call_id` answered by exactly one tool message in the order the calls
 * were made. Missing, duplicated or reordered responses are provider errors, so
 * the sequence is BUILT here rather than assembled by a caller.
 */
export function buildQwenToolContinuation(
  assistant: QwenMessage & { tool_calls?: Array<Record<string, unknown>> },
  results: Array<{ toolCallId: string; content: string }>,
): { messages: QwenMessage[]; error?: string } {
  const calls = assistant.tool_calls ?? [];
  if (!calls.length) return { messages: [assistant], error: 'The assistant message carries no tool_calls.' };
  const byId = new Map<string, string>();
  for (const r of results) {
    if (byId.has(r.toolCallId)) return { messages: [assistant], error: `Duplicate tool response for ${r.toolCallId}.` };
    byId.set(r.toolCallId, r.content);
  }
  if (byId.size !== calls.length) {
    return { messages: [assistant], error: `Expected ${calls.length} tool response(s), received ${byId.size}.` };
  }
  const ordered: QwenMessage[] = [assistant];
  for (const call of calls) {
    const id = String(call.id ?? '');
    if (!byId.has(id)) return { messages: [assistant], error: `Missing tool response for ${id}.` };
    ordered.push({ role: 'tool', tool_call_id: id, content: byId.get(id) as string });
  }
  return { messages: ordered };
}

/** Required when a request references a temporary provider (OSS) URL as input. */
export function ossResolveHeader(usesProviderUrl: boolean): Record<string, string> {
  return usesProviderUrl ? { 'X-DashScope-OssResourceResolve': 'enable' } : {};
}

export function qwenHeaders(ctx: AlibabaContext): Record<string, string> {
  return headers(ctx);
}

/* ── §19 — QWEN IMAGE 3.0, DASHSCOPE SYNCHRONOUS MULTIMODAL ─────────────────
   Note the encoding trap: DashScope sizes use an ASTERISK (`1024*1024`). The
   OpenAI-compatible route uses `1024x1024`. Staying on one transport keeps one
   encoding, which is why this serializer owns the conversion. */

export const QWEN_IMAGE_MODELS = [
  { id: 'qwen-image-3.0', label: 'Qwen Image 3.0' },
  { id: 'qwen-image-3.0-pro', label: 'Qwen Image 3.0 Pro' },
  { id: 'qwen-image-2.1-pro', label: 'Qwen Image 2.1 Pro' },
  { id: 'wan2.7-image', label: 'Wan 2.7 Image' },
] as const;

export function alibabaImageContract(model: string) {
  if (model === 'qwen-image-2.1-pro') return { maxRefs: 10, maxOutputs: 6, sizes: ['auto', '1024x1024', '1536x1024', '1024x1536', '2048x2048'], compatible: true };
  if (model === 'wan2.7-image') return { maxRefs: 9, maxOutputs: 4, sizes: ['1K', '2K', '1024*1024', '1536*1024', '1024*1536'], compatible: false };
  if (['qwen-image-3.0', 'qwen-image-3.0-pro'].includes(model)) return { maxRefs: 3, maxOutputs: 6, sizes: ['auto', '1024*1024', '1328*1328', '1664*928', '928*1664', '1472*1140', '1140*1472', '2048*2048'], compatible: false };
  throw new Error('Unqualified Alibaba image model.');
}
function requireNewTokyo(ctx: AlibabaContext, model: string) {
  if ((model.startsWith('wan2.7-') || model === 'qwen-image-2.1-pro') && ctx.deployment.region !== 'ap-northeast-1') throw new Error(`${model} is qualified only for the frozen Tokyo profile scope.`);
}
function validateImageSize(size: string, min: number, max: number) {
  const match = /^(\d+)[x*](\d+)$/.exec(size);
  if (!match) throw new Error('Size must specify WIDTHxHEIGHT.');
  const w = Number(match[1]), h = Number(match[2]);
  if (w * h < min * min || w * h > max * max || w / h < 1 / 8 || w / h > 8) throw new Error('Image size is outside the qualified pixel-area/aspect-ratio range.');
}

export const QWEN_IMAGE_MAX_REFS = 3;
export const QWEN_IMAGE_MAX_N = 6;

/** Outputs this synchronous transport is confirmed to request. */
export const QWEN_SYNC_MULTIMODAL_MAX_OUTPUTS = QWEN_IMAGE_MAX_N;

export interface QwenImageOptions {
  model: string;
  prompt: string;
  /** 1–3 reference images; omit for text-to-image. URL or data URI. */
  images?: string[];
  /** 1–6. Values above 1 produce a Result Set. */
  n?: number;
  size?: string;
  negativePrompt?: string;
  seed?: number;
  promptExtend?: boolean;
  watermark?: boolean;
  promptExtendMode?: 'direct' | 'agent';
  enableThinking?: boolean;
}

export interface AlibabaRequestPlan {
  url: string;
  headers: Record<string, string>;
  body: Record<string, unknown>;
}

/** DashScope encodes sizes with `*`. Accepts `x` input and normalises it. */
export function dashScopeSize(size: string): string {
  return size.trim().toLowerCase().replace('x', '*');
}

export function buildQwenImageSubmit(ctx: AlibabaContext, o: QwenImageOptions): AlibabaRequestPlan {
  const refs = o.images ?? [];
  const contract = alibabaImageContract(o.model);
  requireNewTokyo(ctx, o.model);
  if (refs.length > contract.maxRefs) throw new Error(`${o.model} accepts at most ${contract.maxRefs} source images; ${refs.length} were supplied.`);
  if (contract.compatible) {
    if (!o.prompt.trim()) throw new Error('Qwen Image requires a prompt.');
    if (o.n !== undefined && (!Number.isInteger(o.n) || o.n < 1 || o.n > 6)) throw new Error('Qwen Image 2.1 Pro n must be an integer from 1 to 6.');
    const size = o.size?.replace('*', 'x');
    if (size && size !== 'auto') validateImageSize(size, 512, 2048);
    if (refs.length && o.promptExtendMode === 'agent') throw new Error('Agent prompt extension is text-to-image only.');
    if (o.enableThinking === true && o.promptExtend === false) throw new Error('Thinking requires prompt extension.');
    const body: Record<string, unknown> = { model: o.model, prompt: o.prompt };
    if (refs.length) body.image = refs;
    const controls = { n: o.n, size, negative_prompt: o.negativePrompt, seed: o.seed, prompt_extend: o.promptExtend, prompt_extend_mode: o.promptExtendMode, enable_thinking: o.enableThinking, watermark: o.watermark };
    for (const [key, value] of Object.entries(controls)) if (value !== undefined) body[key] = value;
    return { url: `${ctx.deployment.baseUrl}/compatible-mode/v1/images/generations`, headers: headers(ctx), body };
  }
  if (o.model === 'wan2.7-image') {
    if (o.n !== undefined && (!Number.isInteger(o.n) || o.n < 1 || o.n > 4)) throw new Error('Wan 2.7 Image n must be 1–4 in standard image mode.');
    if (o.negativePrompt || o.seed !== undefined || o.promptExtendMode || o.enableThinking !== undefined) throw new Error('These controls are not qualified for Wan 2.7 Image.');
    if (o.size && !['1K', '2K'].includes(o.size)) validateImageSize(o.size, 768, 2048);
  }
  const content: Array<Record<string, unknown>> = [
    ...refs.map(image => ({ image })),
    { text: o.prompt },
  ];
  /* v6.4.5 — owner-verified synchronous contract: `n` is serialized on this
     exact multimodal request and supports 1–6. The clamp is a final wire guard;
     the UI already prevents an invalid selection. */
  const parameters: Record<string, unknown> = {};
  if (o.n !== undefined) parameters.n = Math.max(1, Math.min(QWEN_IMAGE_MAX_N, Math.round(o.n)));
  if (o.size) parameters.size = ['1K', '2K'].includes(o.size) ? o.size : dashScopeSize(o.size);
  if (o.negativePrompt) parameters.negative_prompt = o.negativePrompt;
  if (o.seed !== undefined) parameters.seed = o.seed;
  if (o.promptExtend !== undefined && o.model !== 'wan2.7-image') parameters.prompt_extend = o.promptExtend;
  if (o.watermark !== undefined) parameters.watermark = o.watermark;
  /* ⚠️ v6.4.4 (§3.3) — ONE CONTRACT, END TO END. SYNCHRONOUS.
     v6.4.3.2 moved the URL to the multimodal endpoint and left
     `X-DashScope-Async: enable` and the poller in place. That mixture is what
     the owner's live call rejected:

       403 AccessDenied: current user api does not support asynchronous calls

     The multimodal endpoint is a SYNCHRONOUS contract: no async header, no task
     id, no poll. The reply carries the images directly. Half-correcting this
     cost a paid call to discover, which is why the header is now absent rather
     than merely unused. */
  return {
    url: `${ctx.deployment.baseUrl}/api/v1/services/aigc/multimodal-generation/generation`,
    headers: headers(ctx),
    body: { model: o.model, input: { messages: [{ role: 'user', content }] }, parameters },
  };
}

/* ── v6.4.3.2 (§2.1) — THE REAL CAUSE OF "SUCCESS BUT NO IMAGE URL" ──────────
   v6.4.3 sent ONE protocol's body to ANOTHER protocol's endpoint:

     URL   `/api/v1/services/aigc/image-generation/generation`  (async image)
     BODY  `input: { messages: [{ role, content: [{image},{text}] }] }`
                                                    (multimodal-generation)
     PARSE `output.results[].url`                    (async image)

   DashScope documents these as two access methods for Qwen Image, with
   different bodies AND different outputs. We sent the multimodal body, so the
   task genuinely succeeded — and then the parser looked for the async shape,
   found nothing, and reported "no image URL". The generation was never the
   problem; nobody had ever looked where the reply actually was.

   The fix is to stop mixing them. `buildQwenImageSubmit` now sends the
   multimodal body to the MULTIMODAL endpoint, which is the one whose request
   and response shapes are both documented and both recorded in our research
   pack, and which is the path that supports reference images at all.

   The extractor reads the two DOCUMENTED output shapes — not a pile of
   speculative optional paths — and reports WHICH one matched, so a future
   mismatch is visible rather than silent. */

export interface QwenImageExtraction {
  urls: string[];
  /** Which documented shape produced them. 'none' when neither did. */
  shape: 'multimodal-choices' | 'compatible-data' | 'async-results' | 'none';
  /** Top-level keys of `output`, for diagnosis when nothing matched. */
  outputKeys: string[];
}

/* ⚠️ v6.4.4 (§3.3) — THE PARSER IS CHOSEN BY TRANSPORT, NOT BY GUESSING.
   v6.4.3.2 tried the multimodal shape, then fell back to the async shape. That
   permissiveness is how endpoint/body drift stays invisible: a request sent to
   the wrong endpoint still "works" because some other branch catches the reply.
   Each transport now has exactly one parser, and an unexpected shape FAILS. */

/** Synchronous multimodal reply: `output.choices[].message.content[].image`. */
export function parseQwenMultimodalImage(output: Record<string, unknown> | undefined): QwenImageExtraction {
  const out = output ?? {};
  const outputKeys = Object.keys(out);
  const urls: string[] = [];
  for (const choice of (out.choices ?? []) as Array<Record<string, unknown>>) {
    const message = (choice.message ?? {}) as Record<string, unknown>;
    for (const part of (message.content ?? []) as Array<Record<string, unknown>>) {
      const image = part.image;
      if (typeof image === 'string' && image) urls.push(image);
    }
  }
  return { urls, shape: urls.length ? 'multimodal-choices' : 'none', outputKeys };
}

/** Asynchronous image-generation reply: `output.results[].url`. Not used by the
 *  Qwen Image path in v6.4.4; kept for the Wan/task lifecycle and for clarity
 *  about which shape belongs to which contract. */
export function parseQwenAsyncImage(output: Record<string, unknown> | undefined): QwenImageExtraction {
  const out = output ?? {};
  const outputKeys = Object.keys(out);
  const urls = ((out.results ?? []) as Array<Record<string, unknown>>)
    .map(r => String(r.url ?? '')).filter(Boolean);
  return { urls, shape: urls.length ? 'async-results' : 'none', outputKeys };
}

/** @deprecated Use the transport-specific parser. Retained for the task path. */
export function extractQwenImage(task: DashScopeTask): QwenImageExtraction {
  return parseQwenAsyncImage(task.output);
}

/** Back-compat wrapper. Prefer `extractQwenImage`, which reports the shape. */
export function extractQwenImageUrls(task: DashScopeTask): string[] {
  return extractQwenImage(task).urls;
}

/* ── §20 — WAN 3.0 VIDEO ─────────────────────────────────────────────────────
   Status: PREVIEW. Recorded in Known Limitations. */

export const WAN_VIDEO_MODELS = [
  { id: 'wan3.0-video-prime', label: 'Wan 3.0 Video Prime (high speed)' },
  { id: 'wan3.0-video', label: 'Wan 3.0 Video (standard)' },
  { id: 'wan2.7-t2v', label: 'Wan 2.7 · Text → Video' },
  { id: 'wan2.7-i2v', label: 'Wan 2.7 · Frames / Continuation' },
  { id: 'wan2.7-r2v', label: 'Wan 2.7 · Reference → Video' },
  { id: 'wan2.7-videoedit', label: 'Wan 2.7 · Video editing' },
] as const;

export type WanMediaType = 'first_frame' | 'last_frame' | 'reference_image' | 'reference_video' | 'reference_audio' | 'driving_audio' | 'first_clip' | 'video' | 'file' | 'link';

export interface WanMedia { type: WanMediaType; url: string; reference_voice?: string }

export const WAN_MEDIA_LIMITS: Record<WanMediaType, number> = {
  first_frame: 1, last_frame: 1, reference_image: 10, reference_video: 5, reference_audio: 5, file: 1, link: 1,
  driving_audio: 1, first_clip: 1, video: 1,
};

export const WAN_DURATION_MIN = 2;
export const WAN_DURATION_MAX = 30;
/** Smart duration: the model chooses. */
export const WAN_DURATION_SMART = -1;

export interface WanOptions {
  model: string;
  prompt?: string;
  media?: WanMedia[];
  resolution?: '480P' | '720P' | '1080P';
  ratio?: 'adaptive' | '16:9' | '4:3' | '1:1' | '3:4' | '9:16';
  duration?: number;
  audio?: boolean;
  seed?: number;
  promptExtend?: boolean;
  watermark?: boolean;
  negativePrompt?: string;
  audioUrl?: string;
}

export function wanContract(model: string) {
  const kind = model === 'wan2.7-t2v' ? 'text' : model === 'wan2.7-i2v' ? 'frames' : model === 'wan2.7-r2v' ? 'reference' : model === 'wan2.7-videoedit' ? 'edit' : 'legacy';
  return { kind, modern: kind !== 'legacy', maxDuration: 15, resolutions: kind === 'legacy' ? ['480P', '720P', '1080P'] : ['720P', '1080P'] };
}
export function validateWan27(o: WanOptions): string | null {
  const media = o.media ?? [], types = media.map(m => m.type), kind = wanContract(o.model).kind;
  if (kind === 'legacy') return validateWanMedia(media, o.prompt);
  if (o.resolution && !['720P', '1080P'].includes(o.resolution)) return 'Wan 2.7 supports 720P or 1080P.';
  if (media.some(m => !m.url.trim())) return 'Each media asset requires a URL or supported Base64 image.';
  const web = (url:string) => /^https?:\/\/[^\s]+$/i.test(url);
  const image = (url:string) => web(url) || /^data:image\/(?:png|jpeg|webp);base64,[a-z0-9+/=]+$/i.test(url);
  if(media.some(m=>!(['first_frame','last_frame','reference_image'].includes(m.type)?image(m.url):web(m.url))))return 'Images require an HTTP(S) URL or supported Base64 image; video and audio require HTTP(S) URLs.';
  if(o.audioUrl&&!web(o.audioUrl)||media.some(m=>m.reference_voice&&(!web(m.reference_voice)||kind!=='reference'||!['reference_image','reference_video'].includes(m.type))))return 'Reference voice and driving audio require supported HTTP(S) audio URLs.';
  if (kind === 'text' && (!o.prompt?.trim() || media.length)) return 'Wan 2.7 T2V requires a prompt and does not accept media[].';
  if (kind === 'frames') {
    const signature = [...types].sort().join(',');
    if (!['first_frame', 'driving_audio,first_frame', 'first_frame,last_frame', 'driving_audio,first_frame,last_frame', 'first_clip', 'first_clip,last_frame'].includes(signature)) return 'Use first frame, optional last frame/audio, or first clip with optional last frame.';
    if (o.ratio || o.audioUrl) return 'I2V derives its ratio from media; external audio belongs in driving_audio.';
  }
  if (kind === 'reference') {
    const references = media.filter(m => ['reference_image', 'reference_video'].includes(m.type));
    if (!o.prompt?.trim() || !references.length || references.length > 5 || media.some(m => !['reference_image', 'reference_video', 'first_frame'].includes(m.type)) || types.filter(t => t === 'first_frame').length > 1) return 'R2V requires a prompt and 1–5 mixed image/video references, plus at most one first frame.';
  }
  if (kind === 'edit') {
    if (!o.prompt?.trim() || types.filter(t => t === 'video').length !== 1 || media.some(m => !['video', 'reference_image'].includes(m.type)) || types.filter(t => t === 'reference_image').length > 5) return 'Video editing requires a prompt, one video and at most five reference images.';
    if (o.duration !== undefined || o.ratio || o.audio !== undefined || o.seed !== undefined) return 'Duration, ratio, audio and seed are not qualified video-edit controls.';
  }
  const max = kind === 'reference' && types.includes('reference_video') ? 10 : 15;
  if (kind !== 'edit' && o.duration !== undefined && (!Number.isInteger(o.duration) || o.duration < 2 || o.duration > max)) return `Wan 2.7 duration must be an integer from 2 to ${max}.`;
  if (o.ratio && !['16:9', '9:16', '1:1', '4:3', '3:4'].includes(o.ratio)) return 'Unsupported Wan 2.7 aspect ratio.';
  if (o.audio !== undefined) return 'The Wan 3.0 audio toggle is not a Wan 2.7 control.';
  return null;
}

const FRAME_TYPES: WanMediaType[] = ['first_frame', 'last_frame'];
const REFERENCE_TYPES: WanMediaType[] = ['reference_image', 'reference_video', 'reference_audio'];

/**
 * §20/§28.3 — the documented material-combination rules, enforced BEFORE a call.
 *
 * These are not invented constraints: the provider returns "The two modes are
 * mutually exclusive" for a violation, so the UI must prevent the combination
 * rather than surface a 400 after the user has waited.
 */
export function validateWanMedia(media: WanMedia[] = [], prompt?: string): string | null {
  if (!media.length) {
    return prompt?.trim() ? null : 'Wan needs a prompt, reference media, or both.';
  }
  const counts = new Map<WanMediaType, number>();
  for (const m of media) counts.set(m.type, (counts.get(m.type) ?? 0) + 1);
  for (const [type, n] of counts) {
    const max = WAN_MEDIA_LIMITS[type];
    if (n > max) return `Wan accepts at most ${max} ${type.replace('_', ' ')} item${max === 1 ? '' : 's'}; ${n} were supplied.`;
  }
  const hasFrame = FRAME_TYPES.some(t => counts.has(t));
  const hasReference = REFERENCE_TYPES.some(t => counts.has(t));
  const hasFile = counts.has('file');
  const hasLink = counts.has('link');
  if (hasFrame && (hasReference || hasFile || hasLink)) {
    return 'First/last frame mode cannot be combined with reference media, a file or a link — the two modes are mutually exclusive.';
  }
  if (hasFile && hasLink) return 'A file and a link cannot be used in the same request.';
  return null;
}

export function buildWanSubmit(ctx: AlibabaContext, o: WanOptions): AlibabaRequestPlan | { error: string } {
  if (!WAN_VIDEO_MODELS.some(m => m.id === o.model)) return { error: 'Unqualified Wan model.' };
  requireNewTokyo(ctx, o.model);
  const modern = wanContract(o.model).modern;
  const problem = modern ? validateWan27(o) : validateWanMedia(o.media, o.prompt);
  if (problem) return { error: problem };
  const input: Record<string, unknown> = {};
  if (o.prompt?.trim()) input.prompt = o.prompt.trim();
  if (o.media?.length) input.media = o.media.map(m => ({ type: m.type, url: m.url, ...(m.reference_voice && o.model === 'wan2.7-r2v' ? { reference_voice: m.reference_voice } : {}) }));
  if (modern && o.negativePrompt) input.negative_prompt = o.negativePrompt;
  if (o.model === 'wan2.7-t2v' && o.audioUrl) input.audio_url = o.audioUrl;
  const parameters: Record<string, unknown> = {};
  if (o.resolution) parameters.resolution = o.resolution;
  if (o.ratio) parameters.ratio = o.ratio;
  if (o.duration !== undefined) {
    parameters.duration = modern ? o.duration : o.duration === WAN_DURATION_SMART
      ? WAN_DURATION_SMART
      : Math.max(WAN_DURATION_MIN, Math.min(WAN_DURATION_MAX, Math.round(o.duration)));
  }
  // Audio defaults to TRUE at the provider, and does not change the price.
  if (o.audio !== undefined) parameters.audio = o.audio;
  if (o.seed !== undefined) parameters.seed = o.seed;
  if (o.promptExtend !== undefined) parameters.prompt_extend = o.promptExtend;
  if (o.watermark !== undefined) parameters.watermark = o.watermark;
  return {
    url: `${ctx.deployment.baseUrl}/api/v1/services/aigc/video-generation/video-synthesis`,
    headers: headers(ctx, { 'X-DashScope-Async': 'enable' }),
    body: { model: o.model, input, parameters },
  };
}

/** Video tasks return a single `video_url`, valid 24h. Archive immediately. */
export function extractWanVideoUrl(task: DashScopeTask): string | null {
  const url = task.output?.video_url;
  return typeof url === 'string' && url ? url : null;
}

/** Seconds actually produced, for per-second billing (§21). */
export function wanBilledSeconds(task: DashScopeTask): number | null {
  const usage = task.usage ?? {};
  const n = Number(usage.output_video_duration ?? usage.duration);
  return Number.isFinite(n) && n > 0 ? n : null;
}

export function extractTaskId(body: Record<string, unknown>): string | null {
  const output = (body.output ?? {}) as Record<string, unknown>;
  const id = output.task_id ?? body.task_id;
  return typeof id === 'string' && id ? id : null;
}

/* ── §19/§20/§28 — THE SHARED ALIBABA JOB RUNNER ─────────────────────────────
   Qwen Image and Wan share DashScope's submit-then-poll lifecycle, so the loop
   lives here once. Each adapter still supplies its own request plan and its own
   output extraction — the schemas are genuinely different and pretending
   otherwise is how one provider's field name ends up in the other's request. */

export interface AlibabaJobProgress {
  status: DashScopeStatus;
  taskId: string;
  /** Seconds elapsed. There is no provider-reported percentage to show. */
  elapsedMs: number;
}

export async function submitAlibabaJob(
  plan: AlibabaRequestPlan,
  signal?: AbortSignal,
): Promise<string> {
  // v6.4.3 (§8) — same mature policy as every other transport: one retry on a
  // transient class only, never on a 4xx answer.
  let retried = false;
  const res = await fetchWithGatewayRetry(
    () => fetch(plan.url, { method: 'POST', headers: plan.headers, signal, body: JSON.stringify(plan.body) }),
    { signal, onRetry: () => { retried = true; } },
  );
  const body = await res.json().catch(() => ({})) as Record<string, unknown>;
  if (!res.ok) {
    throw new Error(describeProviderFailure({
      provider: 'Alibaba', endpointFamily: 'task submit', status: res.status,
      providerRequestId: typeof body.request_id === 'string' ? body.request_id : undefined,
      retried, detail: alibabaError(body, res.status),
    }));
  }
  const id = extractTaskId(body);
  if (!id) throw new Error('Alibaba accepted the request but returned no task id.');
  return id;
}

/**
 * Poll until the task settles.
 *
 * `UNKNOWN` is treated as terminal: DashScope returns it for a task id older
 * than 24 hours, so continuing to poll would loop forever on a job whose result
 * has already expired.
 */
export async function awaitAlibabaJob(
  ctx: AlibabaContext,
  taskId: string,
  opts: { signal?: AbortSignal; onProgress?: (p: AlibabaJobProgress) => void; intervalMs?: number } = {},
): Promise<DashScopeTask> {
  const started = Date.now();
  const interval = opts.intervalMs ?? DASHSCOPE_POLL_MS;
  for (;;) {
    if (opts.signal?.aborted) throw new DOMException('Aborted', 'AbortError');
    const task = await pollDashScopeTask(ctx, taskId, opts.signal);
    opts.onProgress?.({ status: task.status, taskId, elapsedMs: Date.now() - started });
    if (task.status === 'SUCCEEDED') return task;
    if (task.status === 'FAILED' || task.status === 'CANCELED') {
      throw new Error(task.error ?? `Alibaba reported the task as ${task.status}.`);
    }
    if (task.status === 'UNKNOWN') {
      throw new Error('Alibaba no longer recognises this task id. Results and task ids expire after 24 hours.');
    }
    await new Promise(r => setTimeout(r, interval));
  }
}

/** Qwen Image, end to end. Returns temporary URLs valid for 24 hours. */
/** Truthful lifecycle states for a creative call (§3.2). No invented numbers. */
export type CreativePhase = 'submitting' | 'queued' | 'processing' | 'retrieving' | 'done';

export interface CreativeProgress {
  phase: CreativePhase;
  elapsedMs: number;
  /** Only when the provider actually returns one. Otherwise indeterminate. */
  percent?: number;
  requestId?: string;
}

/**
 * Qwen Image — SYNCHRONOUS multimodal, end to end (§3.3/§4.1).
 *
 * One request, one reply, one parser. No async header, no task id, no poll.
 * The provider returns the images in the response body, so there is no queue to
 * report on — the loader shows `submitting` then `retrieving`, which is what is
 * actually happening rather than a fabricated queue.
 */
export async function runQwenImage(
  ctx: AlibabaContext,
  o: QwenImageOptions,
  opts: { signal?: AbortSignal; onProgress?: (p: CreativeProgress) => void } = {},
): Promise<{ urls: string[]; usage?: Record<string, number | string>; requestId?: string }> {
  const started = Date.now();
  const plan = buildQwenImageSubmit(ctx, o);
  opts.onProgress?.({ phase: 'submitting', elapsedMs: 0 });

  let retried = false;
  const res = await fetchWithGatewayRetry(
    () => fetch(plan.url, { method: 'POST', headers: plan.headers, signal: opts.signal, body: JSON.stringify(plan.body) }),
    { signal: opts.signal, onRetry: () => { retried = true; } },
  );
  const body = await res.json().catch(() => ({})) as Record<string, unknown>;
  const requestId = typeof body.request_id === 'string' ? body.request_id : undefined;

  if (!res.ok) {
    throw new Error(describeStageFailure({
      stage: res.status >= 500 ? 'provider processing' : 'request',
      provider: 'Alibaba', model: o.model, requestId, status: res.status,
      endpointFamily: 'multimodal image generation', retried,
      detail: alibabaError(body, res.status),
    }));
  }

  opts.onProgress?.({ phase: 'retrieving', elapsedMs: Date.now() - started, requestId });

  /* ONE parser, matched to this transport. If the reply is not the multimodal
     shape, that is endpoint or body drift and it FAILS here — it is no longer
     masked by falling through to another protocol's parser. */
  const extracted: QwenImageExtraction = o.model === 'qwen-image-2.1-pro'
    ? { urls: ((Array.isArray(body.data) ? body.data : []) as Array<Record<string, unknown>>).flatMap(d => typeof d.url === 'string' ? [d.url] : typeof d.b64_json === 'string' ? [`data:image/png;base64,${d.b64_json}`] : []), shape: 'compatible-data', outputKeys: Object.keys(body) }
    : parseQwenMultimodalImage(body.output as Record<string, unknown> | undefined);
  if (!extracted.urls.length) {
    throw new Error(describeStageFailure({
      stage: 'response parse', provider: 'Alibaba', model: o.model, requestId,
      generationSucceeded: true,
      detail: 'The call succeeded but the reply was not the synchronous multimodal shape. '
        + `Response output carried: ${extracted.outputKeys.length ? extracted.outputKeys.join(', ') : '(no output field)'}.`,
    }));
  }

  authorizeProviderResultAssets('Alibaba', extracted.urls, requestId ?? '');
  opts.onProgress?.({ phase: 'done', elapsedMs: Date.now() - started, requestId });
  return {
    urls: extracted.urls,
    usage: body.usage as Record<string, number | string> | undefined,
    requestId,
  };
}

/** Wan 3.0, end to end. Typically 1–5 minutes; the URL is valid 24 hours. */
export async function runWanVideo(
  ctx: AlibabaContext,
  o: WanOptions,
  opts: { signal?: AbortSignal; onProgress?: (p: AlibabaJobProgress) => void } = {},
): Promise<{ url: string; seconds: number | null; usage?: Record<string, number | string>; requestId: string }> {
  const plan = buildWanSubmit(ctx, o);
  if ('error' in plan) throw new Error(plan.error);
  const taskId = await submitAlibabaJob(plan, opts.signal);
  const task = await awaitAlibabaJob(ctx, taskId, opts);
  const url = extractWanVideoUrl(task);
  if (!url) {
    throw new Error(describeStageFailure({
      stage: 'response parse', provider: 'Alibaba', model: o.model, requestId: taskId,
      generationSucceeded: true,
      detail: `The job completed but no video URL was found. Response output carried: ${Object.keys(task.output ?? {}).join(', ') || '(no fields)'}.`,
    }));
  }
  authorizeProviderResultAsset('Alibaba', url, taskId);
  return { url, seconds: wanBilledSeconds(task), usage: task.usage, requestId: taskId };
}


/* ── v6.6.6.9 reissue K1 — Alibaba Model Studio, JAPAN (TOKYO) ONLY ──────────────
   The owner's workspace/API region. Multi-region workspace selection is future work.
   Image models bill INPUT (reference/edit) images and OUTPUT images separately;
   Wan 3.0 bills input-video duration + successfully generated output duration. */
export const ALIBABA_TOKYO_MEDIA_PRICING = {
    region: 'Japan (Tokyo) / ap-northeast-1',
  source: 'Alibaba Cloud Model Studio pricing — Japan (Tokyo) workspace (owner-verified official rates)',
  checkedAt: '2026-09-27',
  images: {
    'qwen-image-2.1-pro': { input: {}, output: { '1K': 0.035333, '2K': 0.035333 } },
    'wan2.7-image': { input: {}, output: { '1K': 0.027504, '2K': 0.027504 } },
    'qwen-image-3.0': { input: { '1K': 0.002750, '2K': 0.002750 }, output: { '1K': 0.024754, '2K': 0.024754 } },
    'qwen-image-3.0-pro': { input: { '1K': 0.002750, '2K': 0.002750 }, output: { '1K': 0.034380, '2K': 0.068761 } },
  } as Record<string, { input: Record<string, number>; output: Record<string, number> }>,
  videos: {
    'wan3.0-video': { '480p': 0.041256, '720p': 0.082513, '1080p': 0.165025 },
    'wan3.0-video-prime': { '480p': 0.063600, '720p': 0.127199, '1080p': 0.254399 },
    'wan2.7-t2v': { '720p': 0.086012, '1080p': 0.143353 },
    'wan2.7-r2v': { '720p': 0.086012, '1080p': 0.143353 },
    'wan2.7-videoedit': { '720p': 0.086012, '1080p': 0.143353 },
    'wan2.7-i2v': { '720p': 0.086012, '1080p': 0.143353 },
  } as Record<string, Record<string, number>>,
} as const;
