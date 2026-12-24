import { hostedToolEvidence } from './hostedToolEvidence';
import { XAI_VIDEO_LITE, validateLiteBasicBody } from '../data/xaiVideoContracts';
import { logWork, summarise, trimResult } from './workLog';
import { authorizedServiceTools, serviceToolDefinition, executeServiceTool } from './serviceToolExecution';
import { toolsFor } from './toolCapabilities';
import { outputCapFor } from './modelContract';
import { ProviderResponseError } from './providerResponseError';
import { executionReceipt } from './executionReceipt';
import { cachePreservingReasoning } from './openaiConfiguration';
import { serviceCost, xaiToolUsage } from './servicePricing';
import { exactContractFor } from '../data/exactModelContracts';
import { fastModeOf, fastModeRequest } from './fastMode';
import { effortFor, modelConfiguration } from './modelCapabilities';
import { stableToolDefinitions, openaiCacheOptions } from './promptCache';
import { rememberBilledContinuation } from './inferenceBroker';
import { frontierUsageCost, cacheUsageDetails } from './frontierBilling';
/**
 * xAI Imagine API client
 * All calls routed through Vite dev proxy to avoid CORS.
 *
 * Endpoints:
 *  POST /v1/images/generations         - text-to-image
 *  POST /v1/images/edits               - image edit (1 source) / multi-image edit (up to 5 on Image 2.0)
 *  POST /v1/videos/generations         - image-to-video (async)
 *  POST /v1/videos/edits               - video editing (async)
 *  POST /v1/videos/extensions          - video extension (async)
 *  GET  /v1/videos/{request_id}        - poll any video job
 */

import { applyCompatHostedSearch, compatSearchEvidence } from './compatHostedSearch';
import { exactRates, exactCostUsd } from './exactPricing';
import { limitsFor, DEFAULT_R2V_MODEL } from './referenceSpec';
import { readWithWatchdog } from './streamWatchdog';
import {
  fetchWithGatewayRetry, gatewayWho, proxyDropFinal, isTransientGatewayError,
} from './retryGateway';
import { xaiLongPromptMultiplier, estimateCost } from './costs';
import { openaiCachedInputRate, openaiLongPromptMultiplier, openaiImageUsageReceipt, type OpenAIImageUsageLike } from './openai';
import { rateOrNull } from './pricing';
import { kimiCachedInputRate } from './kimi';
import { inferenceFetch, settleInferenceResponse, carryInterruptedUsage, withheldTools, type BudgetInput } from './inferenceBroker';
import { withheldToolNotice } from './modelRequestOptions';
import { chatContextManifest, newActionId, type ContextManifestItem, type RequestKind, type UsageReceipt } from './requestTrace';
import {
  estimateNormalizedUsage, normalizedReportedUsage, requestPricingSnapshot, semanticTextCharacters,
  type NormalizedRequestUsage,
} from './requestUsage';
import { buildImagineVideoCompositionBody, buildImagineVideoExtensionBody, type ImagineQuality } from './xaiImagine';
import { normalizeResponseFunctionTools } from './responseTools';
import { buildQwenResponsesBody, qwenUsesResponses, qwenFunctionTools } from './alibaba';
import { recordRawCatalog } from './modelDiscovery';   // v6.6.6.5 Gate C
export { normalizeResponseFunctionTools } from './responseTools';

/**
 * ⚠️ v5.3.1 — A RESPONSES ENDPOINT IS NOT AUTOMATICALLY A STATEFUL ONE.
 *
 * `previous_response_id` continues a turn BY REFERENCE, which needs the provider
 * to have stored the response it refers to. Moonshot's Responses implementation
 * runs with `store=false` and rejects chaining outright:
 *
 *   previous_response_id is not supported: responses are stateless
 *   (store=false) and cannot be chained
 *
 * v5.2.8.2 moved Kimi onto the Responses dialect for a good reason — it is the
 * only way function tools and `reasoning_effort` coexist in one request — and
 * the continuation shape came along with the dialect. Nothing re-checked the
 * assumption underneath it, so every Kimi turn that used a tool died on hop 2.
 *
 * Dialect and statefulness are two different questions. This is the second one,
 * asked out loud so the next provider to gain a Responses endpoint has to answer
 * it rather than inherit an answer.
 */
export function responsesAreStateful(apiBase: string | undefined): boolean {
  return !(apiBase && /kimi/i.test(apiBase));
}

// ── Reference-to-Video (/v1/videos/generations with reference_images) ─────────
// Reference images GUIDE the video style/content without being the first frame.
//
// v4.10 — corrected per Ty's P0.1 probe (18 Aug 2026): BOTH grok-imagine-video
// and grok-imagine-video-1.5 accept reference_images. The prior comment here
// ("Requires grok-imagine-video (NOT 1.5). Can use up to 3 reference images")
// was wrong on both counts — limits are per model, not universal 3, and 1.5 is
// supported and is where voices live. See utils/referenceSpec.ts R2V_LIMITS.
//
// v4.10 also adds three things, all backward compatible with the pre-v4.10
// call shape:
//   - `referenceDataUris` — the DEFAULT path for a built Reference Builder
//     reference (local-first; see build plan D4). Sent as {url} entries
//     exactly like the legacy ad-hoc path, just pre-downscaled.
//   - `referenceFileIds` — only populated when a reference's remoteCache is
//     explicitly on. Sent as {file_id} entries; xAI's API allows mixing
//     {url} and {file_id} entries in the same reference_images array.
//   - `voiceIds` — 0 to (per-model limit) preset voice ids. CRITICAL: when
//     empty, `reference_audios` is OMITTED from the body entirely, not sent
//     as `[]` — an empty array might be read by the API as "zero voices
//     requested" rather than "no preference", and Ty's requirement (note 5)
//     is that a generation with no voice selected must be indistinguishable
//     from a pre-v4.10 request. Do not "tidy" this into an unconditional
//     field — that is the one line in this function most likely to be
//     "cleaned up" by someone who does not realise it is load-bearing.

export interface ReferenceToVideoArgs {
  apiKey: string;
  prompt: string;
  /** Defaults to referenceSpec.DEFAULT_R2V_MODEL if omitted. */
  model?: string;
  /** Local-first default path: pre-downscaled data URIs from
   *  referenceSpec.collectReferenceDataUris(). */
  referenceDataUris?: string[];
  /** Only when a reference's remoteCache toggle is on. */
  referenceFileIds?: string[];
  /** Legacy ad-hoc path — raw File objects dropped directly on the page,
   *  with no saved Reference involved. MUST keep working exactly as before:
   *  this is the only path that existed prior to v4.10. */
  referenceFiles?: File[];
  /** 0 to 3 preset voice ids (model-dependent max). Omitted from the request
   *  body entirely when empty — see note above. */
  voiceIds?: string[];
  duration: number;
  resolution: VideoResolution;
  aspectRatio?: string;
  onStatusUpdate?: (msg: string, progress?: number) => void;
  signal?: AbortSignal;
  onReceipt?: (receipt: UsageReceipt)=>void;
}

export async function referenceToVideo(args: ReferenceToVideoArgs): Promise<string> {
  const {
    apiKey, prompt, voiceIds = [], onStatusUpdate, signal,
  } = args;
  const referenceDataUris = args.referenceDataUris ?? [];
  const referenceFileIds = args.referenceFileIds ?? [];
  const referenceFiles = args.referenceFiles ?? [];
  const model = args.model ?? DEFAULT_R2V_MODEL;

  const hasAnyImages = referenceDataUris.length + referenceFileIds.length + referenceFiles.length > 0;
  if (!hasAnyImages && voiceIds.length === 0) {
    throw new Error('Add at least one reference image or voice.');
  }

  // Clamp to the model's documented limits rather than trusting the caller —
  // this function is the last line of defence even though the UI is also
  // expected to enforce these (build plan §Phase 8: limitsFor drives the
  // duration/resolution controls). Any clamp is ANNOUNCED, never silent.
  const limits = limitsFor(model);
  let duration = args.duration;
  if (duration > limits.maxDuration) {
    onStatusUpdate?.(`${model} caps at ${limits.maxDuration}s — using ${limits.maxDuration}s.`);
    duration = limits.maxDuration;
  }
  let resolution = args.resolution;
  if (resolution !== limits.resolution) {
    onStatusUpdate?.(`Reference-to-video caps at ${limits.resolution} — using ${limits.resolution}.`);
    resolution = limits.resolution as VideoResolution;
  }

  onStatusUpdate?.('Reading reference images...');
  const legacyDataUris = referenceFiles.length ? await Promise.all(referenceFiles.map(fileToDataUri)) : [];

  if (signal?.aborted) throw new DOMException('Cancelled', 'AbortError');
  onStatusUpdate?.('Submitting reference-to-video job...');

  const referenceImages: Array<{ url: string } | { file_id: string }> = [
    ...referenceDataUris.map(url => ({ url })),
    ...legacyDataUris.map(url => ({ url })),
    ...referenceFileIds.map(file_id => ({ file_id })),
  ];

  const body: Record<string, unknown> = {
    model,
    prompt: prompt.trim(),
    duration,
    resolution,
  };
  if (referenceImages.length) body.reference_images = referenceImages;
  // v4.10 — sent so the resulting video's actual aspect matches what the
  // Reference Builder's contact sheet claims (ReferenceSpec.lastAspect, set
  // after a successful generation — see ReferenceToVideo.tsx). Mirrors the
  // exact conditional pattern generateTextToVideo already uses against this
  // same /v1/videos/generations endpoint.
  if (args.aspectRatio && args.aspectRatio !== 'auto') body.aspect_ratio = args.aspectRatio;
  // D11 — omitted, not sent empty. See the block comment above this function.
  if (voiceIds.length) body.reference_audios = voiceIds.map(voice_id => ({ voice_id }));

  const estimatedUsd = estimateCost('reference-to-video', duration, resolution, 1, model, undefined, undefined, referenceImages.length).high;
  const startRes = await submitXaiVideoRequest({
    apiKey, endpoint: '/v1/videos/generations', model, body, surface: 'xAI Reference to Video',
    estimate: estimatedUsd, signal,
    context: [{ source: 'Prompt', chars: prompt.trim().length }, { source: 'Reference images', items: referenceImages.length }, ...(voiceIds.length ? [{ source: 'Reference voices', items: voiceIds.length }] : [])],
  });

  const startText = await startRes.text();
  console.log('[api] submit r2v:', startRes.status, startText);
  if (!startRes.ok) {
    let msg = `xAI error ${startRes.status}`;
    try { msg = (JSON.parse(startText) as {error?:{message?:string}}).error?.message ?? msg; } catch { /* Keep the HTTP status fallback when the provider error body is not JSON. */ }
    throw new Error(msg);
  }
  const { request_id: requestId } = JSON.parse(startText) as { request_id?: string };
  if (!requestId) throw new Error('No request_id in response');

  onStatusUpdate?.('Aurora is generating your reference-guided video...');
  return pollVideoJob(apiKey, requestId, onStatusUpdate, signal, startRes, estimatedUsd, args.onReceipt);
}

// ── Helpers ───────────────────────────────────────────────────────────────────

function fileToDataUri(file: File): Promise<string> {
  return new Promise((res, rej) => {
    const reader = new FileReader();
    reader.onload = e => res(e.target?.result as string);
    reader.onerror = rej;
    reader.readAsDataURL(file);
  });
}

function sleep(ms: number) { return new Promise(r => setTimeout(r, ms)); }

/** xAI v6.2 — first-party responses expose the exact billed amount in integer
 * USD ticks (1 USD = 1e10 ticks), including Imagine and hosted tools. */
function xaiActualUsd(data: unknown): number | null {
  const ticks = (data as { usage?: { cost_in_usd_ticks?: unknown } } | null)?.usage?.cost_in_usd_ticks;
  return typeof ticks === 'number' && Number.isFinite(ticks) && Number.isInteger(ticks) && ticks >= 0 ? ticks / 1e10 : null;
}

function xaiImageEstimate(mode: 'text-to-image' | 'image-to-image' | 'multi-image-edit', model: string, opts: {
  n?: number; imageResolution?: '1k' | '2k'; quality?: ImagineQuality; inputImages?: number;
}): number {
  return estimateCost(mode, undefined, undefined, opts.n ?? 1, model, opts.imageResolution, opts.quality, opts.inputImages).high;
}

async function submitXaiVideoRequest(input: {
  apiKey: string; endpoint: string; model: string; body: Record<string, unknown>;
  surface: string; estimate: number; signal?: AbortSignal; context?: ContextManifestItem[];
}): Promise<Response> {
  if (input.model === XAI_VIDEO_LITE.model) {
    const mode = input.endpoint === '/v1/videos/generations' && input.surface === 'xAI Text to Video' ? 'text-to-video'
      : input.endpoint === '/v1/videos/generations' && input.surface === 'xAI Image to Video' ? 'image-to-video' : 'advanced';
    validateLiteBasicBody(input.model, mode, input.body);
  }
  return inferenceFetch({
    actionId: newActionId(input.surface), surface: input.surface, provider: 'xai', model: input.model,
    endpoint: input.endpoint, kind: 'video', estimatedCostUsd: input.estimate,
    context: input.context,
  }, input.endpoint, {
    method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${input.apiKey}` },
    body: JSON.stringify(input.body), signal: input.signal,
  });
}

async function autoDownload(url: string, filename: string) {
  try {
    const fetchUrl = url.startsWith('https://vidgen.x.ai')
      ? url.replace('https://vidgen.x.ai', '/xai-cdn')
      : url;
    const res = await fetch(fetchUrl);
    if (res.ok) {
      triggerDownload(URL.createObjectURL(await res.blob()), filename);
      return;
    }
  } catch { /* fall through */ }
  triggerDownload(url, filename);
}

function triggerDownload(url: string, filename: string) {
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
}

// ── Text-to-Image ─────────────────────────────────────────────────────────────

export interface TextToImageOptions {
  model?: string;
  aspectRatio?: string;        // 'auto' | '1:1' | '16:9' | ...
  imageResolution?: '1k' | '2k';
  n?: number;                  // 1–10 outputs
  /** 'auto' | 'low' | 'medium'. grok-imagine-image-2.0 only. */
  quality?: ImagineQuality;
  /** Aborts an in-flight render. Without this the Cancel button cannot work. */
  signal?: AbortSignal;
  /** v6.2 — authoritative/derived request receipt for legacy spend chips. */
  onReceipt?: (receipt: UsageReceipt) => void;
}

/**
 * v5.2.7.3 — OpenAI's own image endpoint, for the `generate_image` app tool.
 *
 * Gemini stopped borrowing Grok's Imagine in 5.2.7; GPT never did, because this
 * function did not exist — the GPT image PAGE builds its request inline, so
 * there was nothing to call. Written here rather than extracted from that page:
 * extracting means touching a working surface for the benefit of another, and
 * the request is small enough that a second, honest caller is cheaper than a
 * refactor under time pressure. The page keeps its own path until someone has
 * room to unify them properly.
 *
 * Returns data URIs so the caller can file and render them exactly like xAI's.
 */
export async function openaiGenerateImage(
  apiKey: string,
  prompt: string,
  opts: { n?: number; size?: string; model?: string; signal?: AbortSignal; onReceipt?: (receipt: UsageReceipt) => void } = {},
): Promise<string[]> {
  const model = opts.model ?? 'gpt-image-2';
  const n = Math.min(4, Math.max(1, opts.n ?? 1));
  const r = await inferenceFetch({
    actionId: newActionId('openai-app-image'), surface: 'GPT App Tool · Image', provider: 'openai', model,
    endpoint: '/openai/v1/images/generations', kind: 'image', estimatedCostUsd: null,
    context: [{ source: 'Prompt', chars: prompt.trim().length }], note: `${n} output${n === 1 ? '' : 's'}`,
  }, '/openai/v1/images/generations', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${apiKey}` },
    body: JSON.stringify({ model, prompt, n, size: opts.size ?? '1024x1024' }),
    signal: opts.signal,
  });
  if (!r.ok) {
    const text = await r.text().catch(() => '');
    throw new Error(`OpenAI images rejected the request (${r.status}). ${text.slice(0, 300)}`);
  }
  const data = await r.json() as { data?: Array<{ b64_json?: string; url?: string }>; usage?: OpenAIImageUsageLike };
  const receipt = openaiImageUsageReceipt(model, data.usage, false);
  settleInferenceResponse(r, receipt);
  if(Array.isArray(data.data))receipt.serviceUnits={...receipt.serviceUnits,output_images:data.data.length};
  opts.onReceipt?.(receipt);
  const out: string[] = [];
  for (const item of data.data ?? []) {
    if (item.b64_json) out.push(`data:image/png;base64,${item.b64_json}`);
    else if (item.url) out.push(item.url);
  }
  return out;
}

export async function generateTextToImage(
  apiKey: string,
  prompt: string,
  opts: TextToImageOptions = {}
): Promise<string[]> {
  const model = opts.model ?? 'grok-imagine-image-2.0';
  // v4.3.3.3 — grok-imagine-image-2.0 SEVERS THE CONNECTION when asked for
  // b64_json: the socket hangs up with no response, which the dev proxy surfaces
  // as a bare 500 with an empty body. Verified by curl straight to the API — the
  // same request without response_format returns an image every time. The docs
  // only ever demonstrate base64 with the older engines, and the native SDK
  // spells the field `image_format`, so b64 is unsupported here. Take the URL.
  const is20 = model === 'grok-imagine-image-2.0';

  // v4.3.4 — controls restored. Probe full (quality + resolution) and Text-to-Image
  // short-prompt both returned 200 through the Vite proxy after the earlier hangs.
  // Those hangs correlated with long/complex prompts more than with the field set.
  // Still never send response_format:b64_json on 2.0 — that path severs the socket;
  // take the temporary URL and inline bytes via /imgen (same as v4.3.3.3+).
  const body: Record<string, unknown> = {
    model,
    prompt: prompt.trim(),
  };
  if (!is20) body.response_format = 'b64_json';
  if (opts.quality && is20) body.quality = opts.quality;
  if (opts.imageResolution) body.resolution = opts.imageResolution;
  if (opts.n && opts.n > 1) body.n = opts.n;
  if (opts.aspectRatio && opts.aspectRatio !== 'auto') body.aspect_ratio = opts.aspectRatio;

  const actionId = newActionId('xai-image');
  const estimate = xaiImageEstimate('text-to-image', model, opts);
  const post = async (payload: Record<string, unknown>) => {
    const r = await inferenceFetch({
      actionId, surface: 'xAI Image', provider: 'xai', model,
      endpoint: '/v1/images/generations', kind: 'image', estimatedCostUsd: estimate,
      context: [{ source: 'Prompt', chars: prompt.trim().length }],
      note: `${opts.n ?? 1} output${(opts.n ?? 1) === 1 ? '' : 's'} · ${opts.imageResolution ?? 'provider default'}${opts.quality ? ` · ${opts.quality}` : ''}`,
    }, '/v1/images/generations', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${apiKey}` },
      body: JSON.stringify(payload),
      signal: opts.signal,
    });
    return { r, body: await r.text() };
  };

  const { r: res, body: text } = await post(body);

  console.log('[api] text-to-image:', res.status, text.slice(0, 200));

  if (!res.ok) {
    let msg = '';
    try { msg = (JSON.parse(text) as { error?: { message?: string } }).error?.message ?? ''; } catch { /* not JSON */ }
    if (!msg) msg = text.trim() || 'the server returned no detail';
    if (is20 && !text.trim()) {
      msg += '. Imagine 2.0 empty 500 on the proxy path — run Account → Diagnostics → Imagine 2.0 probe.';
    }
    throw new Error(`Image generation failed (${res.status}) — ${msg}`);
  }

  const data = JSON.parse(text) as { data: { b64_json?: string; mime_type?: string; url?: string }[]; usage?: { cost_in_usd_ticks?: number } };
  const actualUsd = xaiActualUsd(data);
  const receipt: UsageReceipt = actualUsd != null
    ? { usd: actualUsd, confidence: 'actual', source: 'xAI usage.cost_in_usd_ticks', pricingAsOf: '2026-09-08', estimatedUsd: estimate }
    : { estimatedUsd: estimate, confidence: 'estimated', source: 'xAI Imagine estimate; provider cost field missing', pricingAsOf: '2026-09-08' };
  if(Array.isArray(data.data))receipt.serviceUnits={...receipt.serviceUnits,output_images:data.data.length};
  settleInferenceResponse(res, receipt);
  opts.onReceipt?.(receipt);
  // Returned URLs are TEMPORARY. Anything archived must hold the bytes, not a
  // link that will 404 later, so a URL result is fetched and inlined here —
  // through the /imgen proxy, since the image host is a different origin.
  if (is20) {
    return await Promise.all(data.data.map(async item => {
      if (item.b64_json) return `data:${item.mime_type ?? 'image/png'};base64,${item.b64_json}`;
      if (!item.url) throw new Error('The provider returned neither an image nor a link.');
      const proxied = item.url.replace(/^https:\/\/[^/]+/, '/imgen');
      const imgRes = await fetch(proxied, { signal: opts.signal });
      if (!imgRes.ok) throw new Error(`Could not retrieve the generated image (${imgRes.status}).`);
      const blob = await imgRes.blob();
      return await new Promise<string>((resolve, reject) => {
        const fr = new FileReader();
        fr.onload = () => resolve(String(fr.result));
        fr.onerror = () => reject(new Error('Could not read the generated image.'));
        fr.readAsDataURL(blob);
      });
    }));
  }
  return data.data.map(item => {
    if (item.b64_json) return `data:${item.mime_type ?? 'image/png'};base64,${item.b64_json}`;
    if (item.url) return item.url;
    throw new Error('No image in response');
  });
}

// ── Imagine 2.0 proxy probe (v4.3.3.5) ────────────────────────────────────────
// Direct curl with { model, prompt } succeeds. The same body through the Vite
// /v1 proxy hangs up for this model only. Quality and Speed work through the
// identical proxy. This probe runs the minimal request (and optionally the
// full controls request) through the same path the app uses, so the Account
// Diagnostics panel can show status, timing, body snippet, and whether the
// hang-up reproduced — without guessing.

export interface Imagine20ProbeResult {
  ok: boolean;
  status: number | null;
  ms: number;
  bodySnippet: string;
  hangUp: boolean;
  error?: string;
  /** Which payload was used. */
  shape: 'minimal' | 'full';
  payload: Record<string, unknown>;
}

async function runImagine20Once(
  apiKey: string,
  payload: Record<string, unknown>,
  shape: 'minimal' | 'full',
): Promise<Imagine20ProbeResult> {
  const started = Date.now();
  try {
    const estimate = estimateCost('text-to-image', undefined, undefined, 1, 'grok-imagine-image-2.0', String(payload.resolution ?? '1k'), String(payload.quality ?? 'low')).high;
    const r = await inferenceFetch({
      actionId: newActionId('imagine-probe'), surface: 'Diagnostics · Imagine 2.0 probe', provider: 'xai',
      model: 'grok-imagine-image-2.0', endpoint: '/v1/images/generations', kind: 'image', estimatedCostUsd: estimate,
      context: [{ source: 'Diagnostic prompt', chars: String(payload.prompt ?? '').length }], note: `${shape} paid probe`,
    }, '/v1/images/generations', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${apiKey}` },
      body: JSON.stringify(payload),
    });
    const text = await r.text();
    if (r.ok) {
      let parsed: unknown = null;
      try { parsed = JSON.parse(text); } catch { /* trace falls back to estimate */ }
      const actualUsd = xaiActualUsd(parsed);
      settleInferenceResponse(r, actualUsd != null
        ? { usd: actualUsd, confidence: 'actual', source: 'xAI usage.cost_in_usd_ticks', pricingAsOf: '2026-09-08', estimatedUsd: estimate }
        : { estimatedUsd: estimate, confidence: 'estimated', source: 'Imagine diagnostic estimate; provider cost field missing', pricingAsOf: '2026-09-08' });
    }
    const ms = Date.now() - started;
    return {
      ok: r.ok,
      status: r.status,
      ms,
      bodySnippet: text.slice(0, 280),
      hangUp: !r.ok && !text.trim(),
      shape,
      payload,
      error: r.ok ? undefined : (text.trim() || 'empty body / socket hang up'),
    };
  } catch (e) {
    const ms = Date.now() - started;
    const msg = e instanceof Error ? e.message : String(e);
    return {
      ok: false,
      status: null,
      ms,
      bodySnippet: '',
      hangUp: /hang up|Failed to fetch|NetworkError|ECONNRESET/i.test(msg),
      shape,
      payload,
      error: msg,
    };
  }
}

/**
 * Runs two sequential probes against grok-imagine-image-2.0 through the same
 * /v1 proxy the app uses: first the proven-minimal body, then the full
 * controls body (quality + resolution). Costs one or two image generations if
 * they succeed — label the button accordingly. Returns both results so the UI
 * can show a side-by-side without further guessing.
 */
export async function probeImagine20(apiKey: string): Promise<{
  minimal: Imagine20ProbeResult;
  full: Imagine20ProbeResult;
}> {
  const prompt = 'a red cube on a white table';
  const minimal = await runImagine20Once(
    apiKey,
    { model: 'grok-imagine-image-2.0', prompt },
    'minimal',
  );
  // Always run the second shape so we can see whether quality/resolution is the
  // differentiator or whether the proxy path fails for both.
  const full = await runImagine20Once(
    apiKey,
    {
      model: 'grok-imagine-image-2.0',
      prompt,
      quality: 'medium',
      resolution: '1k',
    },
    'full',
  );
  return { minimal, full };
}

// ── Image Editing (single source) ─────────────────────────────────────────────

export interface ImageEditOptions {
  model?: string;
  aspectRatio?: string;
  imageResolution?: '1k' | '2k';
  n?: number;
  /** 2.0 only — auto | low | medium */
  quality?: ImagineQuality;
  signal?: AbortSignal;
  /** v6.2 — authoritative/derived request receipt for legacy spend chips. */
  onReceipt?: (receipt: UsageReceipt) => void;
}

export async function generateImage(
  apiKey: string,
  prompt: string,
  imageFile: File,
  opts: ImageEditOptions = {}
): Promise<string[]> {
  const dataUri = await fileToDataUri(imageFile);
  const model = opts.model ?? 'grok-imagine-image-2.0';
  const is20 = model === 'grok-imagine-image-2.0';
  // v4.3.4: same 2.0 rules as text-to-image — no b64_json; quality optional;
  // URL responses are inlined so the archive holds bytes.
  const body: Record<string, unknown> = {
    model,
    prompt: prompt.trim(),
    image: { url: dataUri, type: 'image_url' },
  };
  if (!is20) body.response_format = 'b64_json';
  if (opts.quality && is20) body.quality = opts.quality;
  if (opts.n && opts.n > 1) body.n = opts.n;
  if (opts.aspectRatio && opts.aspectRatio !== 'auto') body.aspect_ratio = opts.aspectRatio;
  if (opts.imageResolution) body.resolution = opts.imageResolution;

  const estimate = xaiImageEstimate('image-to-image', model, { ...opts, inputImages: 1 });
  const res = await inferenceFetch({
    actionId: newActionId('xai-image-edit'), surface: 'xAI Image Edit', provider: 'xai', model,
    endpoint: '/v1/images/edits', kind: 'image', estimatedCostUsd: estimate,
    context: [{ source: 'Prompt', chars: prompt.trim().length }, { source: 'Input images', items: 1 }],
  }, '/v1/images/edits', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${apiKey}` },
    body: JSON.stringify(body),
    signal: opts.signal,
  });

  const text = await res.text();
  console.log('[api] image edit:', res.status, text.slice(0, 200));

  if (!res.ok) {
    let msg = `xAI error ${res.status}`;
    try { msg = (JSON.parse(text) as {error?:{message?:string}}).error?.message ?? msg; } catch { /* Keep the HTTP status fallback when the provider error body is not JSON. */ }
    if (is20 && !text.trim()) msg = 'the server returned no detail';
    throw new Error(msg);
  }

  const data = JSON.parse(text) as { data: { b64_json?: string; mime_type?: string; url?: string }[]; usage?: { cost_in_usd_ticks?: number } };
  const actualUsd = xaiActualUsd(data);
  const receipt: UsageReceipt = actualUsd != null
    ? { usd: actualUsd, confidence: 'actual', source: 'xAI usage.cost_in_usd_ticks', pricingAsOf: '2026-09-08', estimatedUsd: estimate }
    : { estimatedUsd: estimate, confidence: 'estimated', source: 'xAI Imagine edit estimate; provider cost field missing', pricingAsOf: '2026-09-08' };
  if(Array.isArray(data.data))receipt.serviceUnits={...receipt.serviceUnits,output_images:data.data.length};
  settleInferenceResponse(res, receipt);
  opts.onReceipt?.(receipt);
  if (is20) {
    return await Promise.all(data.data.map(async item => {
      if (item.b64_json) return `data:${item.mime_type ?? 'image/png'};base64,${item.b64_json}`;
      if (!item.url) throw new Error('The provider returned neither an image nor a link.');
      const proxied = item.url.replace(/^https:\/\/[^/]+/, '/imgen');
      const imgRes = await fetch(proxied, { signal: opts.signal });
      if (!imgRes.ok) throw new Error(`Could not retrieve the generated image (${imgRes.status}).`);
      const blob = await imgRes.blob();
      return await new Promise<string>((resolve, reject) => {
        const fr = new FileReader();
        fr.onload = () => resolve(String(fr.result));
        fr.onerror = () => reject(new Error('Could not read the generated image.'));
        fr.readAsDataURL(blob);
      });
    }));
  }
  return data.data.map(item => {
    if (item.b64_json) return `data:${item.mime_type ?? 'image/png'};base64,${item.b64_json}`;
    if (item.url) return item.url;
    throw new Error('No image in response');
  });
}

// ── Multi-Image Editing (up to 5 on Image 2.0; 3 on older engines) ───────────

export async function generateMultiImageEdit(
  apiKey: string,
  prompt: string,
  imageFiles: File[],
  opts: ImageEditOptions = {}
): Promise<string[]> {
  const model = opts.model ?? 'grok-imagine-image-2.0';
  const is20 = model === 'grok-imagine-image-2.0';
  const maxSources = is20 ? 5 : 3;
  if (imageFiles.length === 0 || imageFiles.length > maxSources) {
    throw new Error(`Multi-image edit requires 1–${maxSources} source images for ${model}`);
  }

  const dataUris = await Promise.all(imageFiles.map(fileToDataUri));
  // v4.3.4: same 2.0 rules as text-to-image / single edit.
  const body: Record<string, unknown> = {
    model,
    prompt: prompt.trim(),
    // xAI /v1/images/edits multi-image format: plural `images` array of
    // { type:'image_url', url } objects (up to 5 on 2.0). Singular `image` expects a
    // string and triggers "image[0]: invalid type: map, expected a string".
    images: dataUris.map(url => ({ type: 'image_url', url })),
  };
  if (!is20) body.response_format = 'b64_json';
  if (opts.quality && is20) body.quality = opts.quality;
  if (opts.n && opts.n > 1) body.n = opts.n;
  if (opts.aspectRatio && opts.aspectRatio !== 'auto') body.aspect_ratio = opts.aspectRatio;
  if (opts.imageResolution) body.resolution = opts.imageResolution;

  const estimate = xaiImageEstimate('multi-image-edit', model, { ...opts, inputImages: imageFiles.length });
  const res = await inferenceFetch({
    actionId: newActionId('xai-multi-image-edit'), surface: 'xAI Multi Image Edit', provider: 'xai', model,
    endpoint: '/v1/images/edits', kind: 'image', estimatedCostUsd: estimate,
    context: [{ source: 'Prompt', chars: prompt.trim().length }, { source: 'Input images', items: imageFiles.length }],
  }, '/v1/images/edits', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${apiKey}` },
    body: JSON.stringify(body),
    signal: opts.signal,
  });

  const text = await res.text();
  console.log('[api] multi-image edit:', res.status, text.slice(0, 200));

  if (!res.ok) {
    let msg = `xAI error ${res.status}`;
    try { msg = (JSON.parse(text) as {error?:{message?:string}}).error?.message ?? msg; } catch { /* Keep the HTTP status fallback when the provider error body is not JSON. */ }
    if (is20 && !text.trim()) msg = 'the server returned no detail';
    throw new Error(msg);
  }

  const data = JSON.parse(text) as { data: { b64_json?: string; mime_type?: string; url?: string }[]; usage?: { cost_in_usd_ticks?: number } };
  const actualUsd = xaiActualUsd(data);
  const receipt: UsageReceipt = actualUsd != null
    ? { usd: actualUsd, confidence: 'actual', source: 'xAI usage.cost_in_usd_ticks', pricingAsOf: '2026-09-08', estimatedUsd: estimate }
    : { estimatedUsd: estimate, confidence: 'estimated', source: 'xAI Imagine multi-edit estimate; provider cost field missing', pricingAsOf: '2026-09-08' };
  if(Array.isArray(data.data))receipt.serviceUnits={...receipt.serviceUnits,output_images:data.data.length};
  settleInferenceResponse(res, receipt);
  opts.onReceipt?.(receipt);
  if (is20) {
    return await Promise.all(data.data.map(async item => {
      if (item.b64_json) return `data:${item.mime_type ?? 'image/png'};base64,${item.b64_json}`;
      if (!item.url) throw new Error('The provider returned neither an image nor a link.');
      const proxied = item.url.replace(/^https:\/\/[^/]+/, '/imgen');
      const imgRes = await fetch(proxied, { signal: opts.signal });
      if (!imgRes.ok) throw new Error(`Could not retrieve the generated image (${imgRes.status}).`);
      const blob = await imgRes.blob();
      return await new Promise<string>((resolve, reject) => {
        const fr = new FileReader();
        fr.onload = () => resolve(String(fr.result));
        fr.onerror = () => reject(new Error('Could not read the generated image.'));
        fr.readAsDataURL(blob);
      });
    }));
  }
  return data.data.map(item => {
    if (item.b64_json) return `data:${item.mime_type ?? 'image/png'};base64,${item.b64_json}`;
    if (item.url) return item.url;
    throw new Error('No image in response');
  });
}

// ── Video generation (image-to-video) ─────────────────────────────────────────

export type VideoResolution = '480p' | '720p' | '1080p';

export interface VideoOptions {
  model?: string;
  resolution?: VideoResolution;
  aspectRatio?: string;
}

async function pollVideoJob(
  apiKey: string,
  requestId: string,
  onStatusUpdate?: (msg: string, progress?: number) => void,
  signal?: AbortSignal,
  billingResponse?: Response,
  estimatedUsd?: number,
  onReceipt?: (receipt: UsageReceipt) => void,
  pricingAsOf = '2026-09-08',
): Promise<string> {
  const MAX_POLLS = 100;
  const MAX_CONSECUTIVE_ERRORS = 1;
  let attempt = 0;
  let consecutiveErrors = 0;
  const settleUnknown = (status: 'failed' | 'aborted' | 'unknown', note: string) => {
    if (!billingResponse) return;
    const receipt: UsageReceipt = {
      estimatedUsd, confidence: 'unknown', source: 'xAI video job ended without a final provider billing receipt', pricingAsOf,
    };
    settleInferenceResponse(billingResponse, receipt, { status, note });
    onReceipt?.(receipt);
  };

  while (attempt < MAX_POLLS) {
    await sleep(3000);
    if (signal?.aborted) {
      settleUnknown('aborted', 'Polling cancelled before a final billing receipt');
      throw new DOMException('Cancelled', 'AbortError');
    }
    attempt++;

    let pollRes: Response;
    let pollText: string;
    try {
      pollRes = await fetch(`/v1/videos/${requestId}`, {
        headers: { Authorization: `Bearer ${apiKey}` }, signal,
      });
      pollText = await pollRes.text();
    } catch (e) {
      if (e instanceof DOMException && e.name === 'AbortError') {
        settleUnknown('aborted', 'Polling cancelled before a final billing receipt');
        throw e;
      }
      consecutiveErrors++;
      onStatusUpdate?.(`Poll ${attempt} · Network error`);
      if (consecutiveErrors >= MAX_CONSECUTIVE_ERRORS) {
        settleUnknown('unknown', 'Polling stopped after a network error; provider billing state is unknown');
        throw new Error('Auto-cancelled — network error.');
      }
      continue;
    }

    console.log(`[api] poll ${attempt} (${pollRes.status}):`, pollText);

    if (!pollRes.ok) {
      consecutiveErrors++;
      onStatusUpdate?.(`Poll ${attempt} · HTTP ${pollRes.status} (${consecutiveErrors}/${MAX_CONSECUTIVE_ERRORS})`);
      if (consecutiveErrors >= MAX_CONSECUTIVE_ERRORS) {
        settleUnknown('unknown', `Polling stopped after HTTP ${pollRes.status}; provider billing state is unknown`);
        throw new Error(`Auto-cancelled — xAI returned HTTP ${pollRes.status}. Generation stopped to protect credits.`);
      }
      continue;
    }
    consecutiveErrors = 0;

    let data: { status?: string; video?: { url?: string }; progress?: number; error?: { message?: string } | string; usage?: { cost_in_usd_ticks?: number } };
    try { data = JSON.parse(pollText); } catch {
      onStatusUpdate?.(`Poll ${attempt} · Unexpected response`);
      continue;
    }

    const progress = data.progress ?? -1;
    const elapsed = `${attempt * 3}s`;
    const statusDisplay = data.status ?? 'unknown';

    if (data.status === 'queued') {
      onStatusUpdate?.(`Poll ${attempt} · Queued... (${elapsed})`, progress >= 0 ? progress : undefined);
    } else if (data.status === 'pending') {
      onStatusUpdate?.(`Poll ${attempt} · Pending — Aurora warming up (${elapsed})`, progress >= 0 ? progress : undefined);
    } else if (data.status === 'processing') {
      onStatusUpdate?.(`Poll ${attempt} · Processing — composing frames (${elapsed})`, progress >= 0 ? progress : undefined);
    } else if (data.video?.url) {
      onStatusUpdate?.(`Poll ${attempt} · Done!`, 100);
    } else {
      onStatusUpdate?.(`Poll ${attempt} · ${statusDisplay}: ${pollText.slice(0, 80)}`, progress >= 0 ? progress : undefined);
    }

    if (data.status === 'pending' || data.status === 'processing' || data.status === 'queued') continue;

    if (data.video?.url) {
      const actualUsd = xaiActualUsd(data);
      const receipt: UsageReceipt = actualUsd != null
        ? { usd: actualUsd, confidence: 'actual', source: 'xAI video usage.cost_in_usd_ticks', pricingAsOf, estimatedUsd }
        : { estimatedUsd, confidence: 'estimated', source: 'xAI video estimate; final cost field missing', pricingAsOf };
      if (billingResponse) settleInferenceResponse(billingResponse, receipt);
      onReceipt?.(receipt);
      onStatusUpdate?.('Complete! Saving to Downloads...');
      await autoDownload(data.video.url, `grok-video-${Date.now()}.mp4`);
      return data.video.url;
    }

    if (data.status === 'failed' || data.status === 'expired' || data.error) {
      const receipt: UsageReceipt = {
        estimatedUsd, confidence: 'unknown', source: `xAI async job ended ${data.status ?? 'failed'}; final billed amount unavailable`, pricingAsOf,
      };
      if (billingResponse) settleInferenceResponse(billingResponse, receipt, { status: 'failed', note: `Async job ${data.status ?? 'failed'}` });
      onReceipt?.(receipt);
      const errDetail = typeof data.error === 'string'
        ? data.error
        : (data.error as { message?: string })?.message ?? '';
      throw new Error(
        errDetail
          ? `xAI: ${data.status ?? 'failed'} — ${errDetail}`
          : `xAI returned status "${data.status ?? 'failed'}" — generation stopped.`
      );
    }
  }
  const timeoutReceipt: UsageReceipt = { estimatedUsd, confidence: 'unknown', source: 'xAI video job timed out before final billing receipt', pricingAsOf };
  if (billingResponse) settleInferenceResponse(billingResponse, timeoutReceipt, { status: 'unknown', note: 'Polling timed out' });
  onReceipt?.(timeoutReceipt);
  throw new Error('Timed out after 5 minutes. Try a shorter duration or lower resolution.');
}

export async function generateVideo(
  apiKey: string,
  prompt: string,
  imageFile: File,
  duration: number,
  resolution: VideoResolution,
  model: string = 'grok-imagine-video-1.5',
  onStatusUpdate?: (msg: string, progress?: number) => void,
  signal?: AbortSignal,
  // v4.10 D19/D11 — same trailing-optional, omit-when-empty rule as
  // generateTextToVideo above. See that function's comment.
  voiceIds?: string[],
  onReceipt?: (receipt: UsageReceipt) => void,
): Promise<string> {
  onStatusUpdate?.('Reading image...');
  const dataUri = await fileToDataUri(imageFile);
  if (signal?.aborted) throw new DOMException('Cancelled', 'AbortError');

  onStatusUpdate?.('Submitting video job to xAI...');
  const body: Record<string, unknown> = {
    model, prompt: prompt.trim(),
    image: { url: dataUri },
    duration, resolution,
  };
  if (voiceIds && voiceIds.length) body.reference_audios = voiceIds.map(voice_id => ({ voice_id }));

  const estimatedUsd = estimateCost('image-to-video', duration, resolution, 1, model).high;
  const startRes = await submitXaiVideoRequest({
    apiKey, endpoint: '/v1/videos/generations', model, body, surface: 'xAI Image to Video', estimate: estimatedUsd, signal,
    context: [{ source: 'Prompt', chars: prompt.trim().length }, { source: 'Input images', items: 1 }, ...(voiceIds?.length ? [{ source: 'Reference voices', items: voiceIds.length }] : [])],
  });

  const startText = await startRes.text();
  console.log('[api] submit i2v:', startRes.status, startText);
  if (!startRes.ok) {
    let msg = `xAI error ${startRes.status}`;
    try { msg = (JSON.parse(startText) as {error?:{message?:string}}).error?.message ?? msg; } catch { /* Keep the HTTP status fallback when the provider error body is not JSON. */ }
    throw new Error(msg);
  }
  const { request_id: requestId } = JSON.parse(startText) as { request_id?: string };
  if (!requestId) throw new Error('No request_id in response: ' + startText);

  onStatusUpdate?.('Aurora is generating your video...');
  return pollVideoJob(apiKey, requestId, onStatusUpdate, signal, startRes, estimatedUsd, onReceipt, model === XAI_VIDEO_LITE.model ? XAI_VIDEO_LITE.verifiedOn : undefined);
}

// ── Text → Video ──────────────────────────────────────────────────────────────
// Standard generation mode: /v1/videos/generations with a prompt and NO image/video
// field. Confirmed against xAI docs. Polls (and auto-downloads) via pollVideoJob.
export async function generateTextToVideo(
  apiKey: string,
  prompt: string,
  duration: number,
  resolution: VideoResolution,
  aspectRatio: string,
  model: string = 'grok-imagine-video-1.5',
  onStatusUpdate?: (msg: string, progress?: number) => void,
  signal?: AbortSignal,
  // v4.10 D19/D11 — trailing and OPTIONAL specifically so every existing
  // positional call site (this one, TextToVideo.tsx) needs zero changes when
  // it doesn't pass one. Omitted from the body entirely when empty/undefined
  // — never sent as `[]` — so a generation with no voice selected produces the
  // exact same request this function has always sent. Do not "tidy" the
  // conditional below into an unconditional field; see api.ts's referenceToVideo
  // for the same rule stated at length.
  voiceIds?: string[],
  onReceipt?: (receipt: UsageReceipt) => void,
): Promise<string> {
  onStatusUpdate?.('Submitting text-to-video job to xAI...');
  const body: Record<string, unknown> = {
    model, prompt: prompt.trim(), duration, resolution,
  };
  if (aspectRatio && aspectRatio !== 'auto' && model !== XAI_VIDEO_LITE.model) body.aspect_ratio = aspectRatio;
  if (voiceIds && voiceIds.length) body.reference_audios = voiceIds.map(voice_id => ({ voice_id }));

  const estimatedUsd = estimateCost('text-to-video', duration, resolution, 1, model).high;
  const startRes = await submitXaiVideoRequest({
    apiKey, endpoint: '/v1/videos/generations', model, body, surface: 'xAI Text to Video', estimate: estimatedUsd, signal,
    context: [{ source: 'Prompt', chars: prompt.trim().length }, ...(voiceIds?.length ? [{ source: 'Reference voices', items: voiceIds.length }] : [])],
  });

  const startText = await startRes.text();
  console.log('[api] submit t2v:', startRes.status, startText);
  if (!startRes.ok) {
    let msg = `xAI error ${startRes.status}`;
    try { msg = (JSON.parse(startText) as {error?:{message?:string}}).error?.message ?? msg; } catch { /* Keep the HTTP status fallback when the provider error body is not JSON. */ }
    throw new Error(msg);
  }
  const { request_id: requestId } = JSON.parse(startText) as { request_id?: string };
  if (!requestId) throw new Error('No request_id in response: ' + startText);

  onStatusUpdate?.('Aurora is generating your video...');
  return pollVideoJob(apiKey, requestId, onStatusUpdate, signal, startRes, estimatedUsd, onReceipt, model === XAI_VIDEO_LITE.model ? XAI_VIDEO_LITE.verifiedOn : undefined);
}


// ── v6.3 Video Composer (additive; legacy T2V/I2V/R2V senders untouched) ─────
export interface VideoCompositionArgs {
  apiKey: string;
  model?: string;
  prompt?: string;
  duration: number;
  resolution: VideoResolution;
  aspectRatio?: string;
  firstFrameFile?: File;
  lastFrameFile?: File;
  referenceDataUris?: string[];
  referenceFiles?: File[];
  voiceIds?: string[];
  generateAudio?: boolean;
  onStatusUpdate?: (msg: string, progress?: number) => void;
  signal?: AbortSignal;
  onReceipt?: (receipt: UsageReceipt) => void;
}

export async function generateVideoComposition(args: VideoCompositionArgs): Promise<string> {
  const model = args.model ?? 'grok-imagine-video-1.5';
  const firstFrame = args.firstFrameFile ? await fileToDataUri(args.firstFrameFile) : undefined;
  const lastFrame = args.lastFrameFile ? await fileToDataUri(args.lastFrameFile) : undefined;
  const fileRefs = args.referenceFiles?.length ? await Promise.all(args.referenceFiles.map(fileToDataUri)) : [];
  const referenceImages = [
    ...(args.referenceDataUris ?? []),
    ...fileRefs,
  ].map(url => ({ url }));
  if (referenceImages.length > 7) throw new Error('Imagine Video 1.5 accepts up to 7 reference images.');

  const body = buildImagineVideoCompositionBody({
    model, prompt: args.prompt, duration: args.duration, resolution: args.resolution,
    aspectRatio: args.aspectRatio, firstFrame, lastFrame, referenceImages,
    voiceIds: args.voiceIds, generateAudio: args.generateAudio,
  });
  const inputImages = referenceImages.length + (firstFrame ? 1 : 0) + (lastFrame ? 1 : 0);
  const estimatedUsd = estimateCost('reference-to-video', args.duration, args.resolution, 1, model, undefined, undefined, inputImages).high;
  args.onStatusUpdate?.('Submitting composed video job to xAI…');
  const startRes = await submitXaiVideoRequest({
    apiKey: args.apiKey, endpoint: '/v1/videos/generations', model, body,
    surface: 'xAI Video Composer', estimate: estimatedUsd, signal: args.signal,
    context: [
      { source: 'Prompt', chars: (args.prompt ?? '').trim().length },
      ...(firstFrame ? [{ source: 'Pinned first frame', items: 1 }] : []),
      ...(lastFrame ? [{ source: 'Pinned last frame', items: 1 }] : []),
      ...(referenceImages.length ? [{ source: 'Reference images', items: referenceImages.length }] : []),
      ...((args.voiceIds?.length ?? 0) ? [{ source: 'Reference voices', items: args.voiceIds!.length }] : []),
    ],
  });
  const startText = await startRes.text();
  if (!startRes.ok) {
    let msg = `xAI error ${startRes.status}`;
    try { msg = (JSON.parse(startText) as {error?:{message?:string}}).error?.message ?? msg; } catch { /* Keep the HTTP status fallback when the provider error body is not JSON. */ }
    throw new Error(msg);
  }
  const { request_id: requestId } = JSON.parse(startText) as { request_id?: string };
  if (!requestId) throw new Error('No request_id in response');
  args.onStatusUpdate?.('Imagine is composing the shot…');
  return pollVideoJob(args.apiKey, requestId, args.onStatusUpdate, args.signal, startRes, estimatedUsd, args.onReceipt);
}

// ── Video Extension (proper /v1/videos/extensions endpoint) ───────────────────
// Input video must be .mp4 H.264/H.265/AV1, 2–15s
// Extension duration: 2–10s (default 6)
// Output = original + extension as a single seamless clip
// aspect_ratio and resolution NOT supported — inherits from input, capped at 720p

export async function extendVideo(
  apiKey: string,
  prompt: string,
  videoUrl: string,
  extensionDuration: number = 6,
  onStatusUpdate?: (msg: string, progress?: number) => void,
  signal?: AbortSignal,
  onReceipt?: (receipt: UsageReceipt) => void,
): Promise<string> {
  onStatusUpdate?.('Submitting extension job to xAI...');
  const model = 'grok-imagine-video';
  const body = buildImagineVideoExtensionBody({ prompt, video: { url: videoUrl }, duration: extensionDuration });
  const estimatedUsd = estimateCost('video-extend', extensionDuration, '720p', 1, model).high;
  const startRes = await submitXaiVideoRequest({
    apiKey, endpoint: '/v1/videos/extensions', model, body, surface: 'xAI Video Extend', estimate: estimatedUsd, signal,
    context: [{ source: 'Prompt', chars: prompt.trim().length }, { source: 'Input video', items: 1 }],
  });

  const startText = await startRes.text();
  console.log('[api] submit extend:', startRes.status, startText);
  if (!startRes.ok) {
    let msg = `xAI error ${startRes.status}`;
    try { msg = (JSON.parse(startText) as {error?:{message?:string}}).error?.message ?? msg; } catch { /* Keep the HTTP status fallback when the provider error body is not JSON. */ }
    throw new Error(msg);
  }
  const { request_id: requestId } = JSON.parse(startText) as { request_id?: string };
  if (!requestId) throw new Error('No request_id in response');

  onStatusUpdate?.('Extending video — Aurora continuing from last frame...');
  return pollVideoJob(apiKey, requestId, onStatusUpdate, signal, startRes, estimatedUsd, onReceipt);
}

// ── Video Editing (/v1/videos/edits endpoint) ─────────────────────────────────
// Input video max 8.7s, output retains duration/aspect/resolution capped at 720p
// uses grok-imagine-video (not 1.5)

export async function editVideo(
  apiKey: string,
  prompt: string,
  videoUrl: string,
  onStatusUpdate?: (msg: string, progress?: number) => void,
  signal?: AbortSignal,
  onReceipt?: (receipt: UsageReceipt) => void,
  source?: { duration: number; resolution: string },
): Promise<string> {
  onStatusUpdate?.('Submitting video edit job to xAI...');
  const model = 'grok-imagine-video';
  const body: Record<string, unknown> = { model, prompt: prompt.trim(), video: { url: videoUrl } };
  // Video edits retain duration; the API does not expose it here. Reserve the
  // documented 8.7s maximum so any future hard ceiling remains conservative.
  const estimatedUsd = estimateCost('video-edit', source?.duration ?? 8.7, source?.resolution ?? '720p', 1, model).high;
  const startRes = await submitXaiVideoRequest({
    apiKey, endpoint: '/v1/videos/edits', model, body, surface: 'xAI Video Edit', estimate: estimatedUsd, signal,
    context: [{ source: 'Prompt', chars: prompt.trim().length }, { source: 'Input video', items: 1 }],
  });

  const startText = await startRes.text();
  console.log('[api] submit video edit:', startRes.status, startText);
  if (!startRes.ok) {
    let msg = `xAI error ${startRes.status}`;
    try { msg = (JSON.parse(startText) as {error?:{message?:string}}).error?.message ?? msg; } catch { /* Keep the HTTP status fallback when the provider error body is not JSON. */ }
    throw new Error(msg);
  }
  const { request_id: requestId } = JSON.parse(startText) as { request_id?: string };
  if (!requestId) throw new Error('No request_id in response');

  onStatusUpdate?.('Editing video — Aurora applying changes...');
  return pollVideoJob(apiKey, requestId, onStatusUpdate, signal, startRes, estimatedUsd, onReceipt);
}

// ── Chat completions (streaming) ──────────────────────────────────────────────
// POST /v1/chat/completions — streaming SSE, same proxy as other endpoints
// Web search: pass search_parameters (Live Search); Grok decides when to use it
// Vision: pass image_url content parts for grok-2-vision

/**
 * v4.6 — exported so the smoke suite asserts the SAME conversion the sender
 * uses. A test against a re-implementation proves nothing about the shipped
 * path; that is how the flatten() bug survived unnoticed in the first place.
 */
export function toResponsesParts(
  content: string | Array<{ type: string; text?: string; image_url?: { url: string } }>,
): string | Array<{ type: string; text?: string; image_url?: string }> {
  if (typeof content === 'string') return content;
  const parts: Array<{ type: string; text?: string; image_url?: string }> = [];
  for (const p of content) {
    if (p.type === 'text' || p.type === 'input_text') {
      if (p.text) parts.push({ type: 'input_text', text: p.text });
    } else if (p.type === 'image_url' || p.type === 'input_image') {
      const url = p.image_url?.url ?? (p as unknown as { image_url?: string }).image_url;
      if (typeof url === 'string' && url) parts.push({ type: 'input_image', image_url: url });
    }
  }
  if (!parts.length) return '';
  if (parts.length === 1 && parts[0].type === 'input_text') return parts[0].text ?? '';
  return parts;
}

export interface ChatOptions {
  nativeMaxTurns?: number;
  executionAllowance?: import('./executionAllowance').ExecutionAllowance;
  allowUnknownExecution?:boolean;
  attachmentSearch?: boolean; attachmentFileIds?: string; vectorStoreIds?: string; mapsGrounding?: boolean;
  fileSearch?: boolean;
  /** Stable conversation/project/Hub task identity, never prompt text. */
  cacheIdentity?: string;
  /** The newest message carries text for this turn only (an attached file, a source block). Read by Claude's prompt cache. */
  lastMessageChanges?: boolean;
  model: string;
  /** Exact Hub planning only; never inferred from a provider family. */
  planResponseFormat?: Record<string, unknown>;
  /**
   * v6.6.5.1 §16 — GPT's native `image_generation` tool for THIS turn, already
   * built by `utils/interactImaging.ts` (action, partial_images clamped to the
   * documented 0–3, and `input_image_mask` when the owner masked a region).
   * Absent on every ordinary turn, so nothing changes for a text message.
   */
  imageTool?: Record<string, unknown>;
  /** Reference images for an edit turn; several are allowed by the contract. */
  imageReferences?: string[];
  systemPrompt: string;
  temperature: number;
  /** v6.5.1 — omit when the exact-model contract is provider-managed. Anthropic still requires it on its own transport. */
  maxTokens?: number;
  webSearch: boolean;
  webSearchPro?: boolean;
  serviceToolCalls?: number;
  /** Request-local notice identities, carried through tool continuations; never on the wire. */
  serviceNotices?: Set<string>;
  clientToolCalls?: number;
  reasoningEffort?: import('./modelCapabilities').Effort;
  /** v6.8.8.12 s2A (A2): asked for; sent only where fastMode.ts says this exact model has it. */
  speed?: 'fast';
  /** v6.7 — local identity of THIS conversation and turn, for transports that keep provider continuation state
   *  (Gemini Interactions). `turnIds` is aligned 1:1 with the `messages` array passed alongside these options. */
  conversationKey?: string;
  turnIds?: Array<string | undefined>;
  /** The id the assistant message being generated will have, and the owner's raw text for this turn. */
  newTurnId?: string;
  newUserText?: string;
  /** v5.1.5 — Anthropic only. Carried on the shared options object so
   *  `ChatPage` can hand it to whichever transport it was given, without the
   *  page learning anything provider-specific. Ignored by every other client. */
  thinkingMode?: 'adaptive' | 'off';
  /** Hosted image-generation tool on Responses API (xAI + OpenAI). */
  imageGeneration?: boolean;
  /** v4.0.1: sandboxed Python via code_interpreter (xAI + OpenAI Responses). */
  codeInterpreter?: boolean;
  /** v4.0.1: X Search — xAI only. */
  xSearch?: boolean;
  /** v5.2.8.1 — OpenAI `{type:'computer'}`. Client HITL. */
  computerUse?: boolean;
  /** v5.3.2 — GPT-6 Astra's Responses tools. See utils/toolCapabilities.ts. */
  applyPatch?: boolean;
  toolSearch?: boolean;
  hostedShell?: boolean;
  skills?: boolean; /** the skills' IDs on his OpenAI account, comma-separated */ skillIds?: string;
  /** v5.2.8.1 — Anthropic browser_toolset. Carried so ChatPage stays provider-neutral. */
  browserUse?: boolean;
  /** v5.1.2 — read a named URL. Gemini calls it url_context, Anthropic
   *  web_fetch; one id, two wire names, per the tool registry. Optional, so no
   *  existing caller changes. */
  urlContext?: boolean;
  /** v3.8: caller asserts this model takes reasoning_effort. Added for Kimi,
   *  whose IDs match none of the xAI/OpenAI patterns below. Opt-in, so no
   *  existing caller's behaviour changes. */
  supportsReasoning?: boolean;
  /** Proxy prefix for a non-xAI provider (e.g. '/openai'). Empty = xAI. */
  apiBase?: string;
  /** v4.3.2: custom app tools the MODEL may ask the APP to run. Only supplied
   *  when the chosen model is verified capable — see utils/appTools.ts. */
  appTools?: Array<Record<string, unknown>>;
  /** v4.7 — remote MCP servers. The provider connects to these from THEIR
   *  network; nothing runs on this machine. Built by utils/mcp.ts, which drops
   *  disabled servers and unsupported providers before they reach here. */
  mcpServers?: Array<Record<string, unknown>>;
  /** Called when the model proposes an app tool call. NOTHING RUNS from here:
   *  the caller holds it as a proposal until the user approves. */
  onToolCall?: (call: { callId: string; name: string; argsJson: string }) => void;
  /** v4.3.8: a hosted tool finished. Delivered as structured data so the UI can
   *  render an expandable disclosure. Deliberately NOT streamed into the text —
   *  see types.ts ChatToolEvent for why that cost real money. */
  onToolEvent?: (ev: import('../types').ChatToolEvent) => void;
  /** Continues a held response after a tool result is returned. */
  previousResponseId?: string;
  /** Tool results to send back when continuing. */
  /* `argsJson` is v5.3.2 and it is not optional decoration: a STATELESS provider
     replays the turn, and a `function_call_output` is meaningless without the
     `function_call` it answers. See the replay branch below. */
  toolResults?: Array<{
    callId: string; output: string; name?: string; screenshot?: string; argsJson?: string;
  }>;
  /** Receives the response id so a continuation can reference it. */
  onResponseId?: (id: string) => void;
  /** v6.5.1 — provider finish/stop reason when the transport reports one. */
  onFinishReason?: (reason: string) => void;
  /** [$/1M input, $/1M output] for cost display; null = pricing unknown. */
  costPer1M?: [number, number] | null;
  /** v6.2 internal: known provider-side service fee attached to THIS request
   *  (currently Kimi hosted web search). Included in both reservation and
   *  postflight receipt; not a user-facing knob. */
  knownServiceFeeUsd?: number; unknownServiceFee?: boolean; builtinSearchHops?: number;
  knownServiceUnits?: Record<string, number>;
  /** v6.6.6.2 Gate C — semantic media units for reservation. The encoded
   * payload remains on the body, but never becomes fake text tokens. */
  usageEstimate?: Pick<NormalizedRequestUsage, 'audioInputSeconds' | 'audioInputTokens' | 'audioOutputTokens'>;
  /** v5.2.2 — Anthropic's client-side memory tool. Carried here for the same
   *  reason `thinkingMode` is: `ChatPage` hands the whole options object to
   *  whichever transport it was given and stays provider-neutral. Every other
   *  client ignores it. */
  memory?: boolean;
  /**
   * v5.2.3 — the AWAITING client-tool shape, brought to the OpenAI dialect and
   * Gemini from the Anthropic transport that has had it since 5.1.3.
   *
   * `onToolCall` REPORTS a call and the page holds it as a proposal, then
   * continues the turn with `previous_response_id`. That only works where the
   * provider keeps conversation state — xAI and OpenAI do; Kimi and Gemini do
   * not. So those two get the shape that needs no server-side state: the
   * transport hands the request over, awaits the decision, and continues the
   * loop itself with the result appended to a local transcript.
   *
   * Both routes end at the same approval card and the same work log; what
   * differs is only who owns the conversation between rounds.
   */
  onClientTool?: (name: string, args: Record<string, unknown>) => Promise<string>;
  /** v5.2.4.1 — MCP instrumentation. `sent` carries the blocks attached to the
   *  request; `listed` carries what the provider reported finding on the
   *  server. Silence from both means the request never carried one. */
  onMcpDebug?: (e: { phase: 'sent' | 'listed' | 'called' | 'failed' | 'tools'; detail: string }) => void;
  /** Hard ceiling on client-tool round trips in one turn. Default 4. */
  maxToolRounds?: number;
  /** v5.2.2 — parallel tool use, ON at the API by default. `false` sends the
   *  opt-out; absent or `true` sends nothing, because a request that says
   *  "please do the default" is a request that can only go wrong. */
  parallelTools?: boolean;
  /** v6.2 — request observability. Every actual provider POST inherits this
   *  action id/budget so retries and continuations become child requests rather
   *  than invisible side effects. Optional: legacy callers get a generated id. */
  trace?: {
    actionId?: string;
    parentId?: string;
    surface?: string;
    kind?: RequestKind;
    budget?: BudgetInput;
    requestedTranscriptMode?: string;
    contextExtra?: ContextManifestItem[];
  };
}

/* v6.4.2 (§18/§25) — WHICH PROVIDER IS ON THE OTHER END OF THIS BASE.
   Z.ai and Alibaba both speak OpenAI-dialect chat/completions, so they reuse
   this transport rather than duplicating a streaming parser. §18 permits
   sharing the compatibility code; what it forbids is CALLING them OpenAI. This
   function is why that distinction holds: the provider identity resolved here
   drives pricing, the work log and the trace, so a Qwen turn is priced and
   labelled as Qwen even though the body shape is OpenAI's.
   Alibaba is matched on its derived workspace host, which is the only base it
   ever has (see the vite proxy note). */
export function compatProvider(apiBase: string | undefined): 'xai' | 'openai' | 'kimi' | 'deepseek' | 'zai' | 'alibaba' {
  const base = apiBase ?? '';
  if (/openai/i.test(base)) return 'openai';
  if (/kimi|moonshot/i.test(base)) return 'kimi';
  if (/deepseek/i.test(base)) return 'deepseek';
  if (/(^|\/)zai|z\.ai/i.test(base)) return 'zai';
  // v6.4.3 — the mediated same-origin base is the production shape now; the
  // direct host stays matched for diagnostics and any legacy caller.
  if (/^\/alibaba-api\//.test(base) || /maas\.aliyuncs\.com|dashscope/i.test(base)) return 'alibaba';
  return 'xai';
}

/** Exact chat-completions endpoint for each compatible dialect. */
export function chatCompletionsEndpoint(apiBase: string | undefined): string {
  const base = apiBase ?? '';
  // Z.ai's published base already ends in /api/paas/v4; unlike OpenAI-style
  // roots it does not insert another /v1 before chat/completions.
  return `${base}${compatProvider(apiBase) === 'zai' ? '' : '/v1'}/chat/completions`;
}

export function serializeClientToolsForChat(
  provider: ReturnType<typeof compatProvider>,
  appTools: Array<Record<string, unknown>> = [],
): Array<Record<string, unknown>> {
  const tools = appTools.map(t => ({
    type: 'function',
    function: {
      name: t.name as string,
      description: t.description as string,
      parameters: t.parameters as Record<string, unknown>,
    },
  }));
  return stableToolDefinitions(provider === 'alibaba' ? qwenFunctionTools(tools) : tools);
}

/** The tier a finished turn is priced at. xAI bills Priority only when its reply says `priority` (its pricing page), so silence there is
 *  the standard price. Elsewhere: asked for fast and told nothing back is priced as asked, never as the cheaper tier. */
const tierBilled = (provider: string, said: string | undefined, body: Record<string, unknown>): string | undefined => said ?? (provider === 'xai' ? undefined : body.service_tier as string | undefined);

function requestEstimate(opts: ChatOptions, body: unknown): number | null {
  const provider = compatProvider(opts.apiBase);
  /* v6.8.8.12 s2A (A2): a fast request is estimated at its fast price (the long-context multiple still applies on top). */
  const fast = ['fast', 'priority'].includes((body as { service_tier?: string } | null)?.service_tier ?? '') ? fastModeOf(provider, opts.model) : null;
  const rate = fast?.offered ? [fast.offer.input, fast.offer.output] as [number, number] : opts.costPer1M === undefined
    ? rateOrNull(provider === 'openai' ? 'gpt' : provider, opts.model)
    : opts.costPer1M;
  const textChars = semanticTextCharacters(body);
  const approxIn = Math.ceil(textChars / 4);
  const openaiLong = provider === 'openai' ? openaiLongPromptMultiplier(opts.model, approxIn) : { input: 1, output: 1 };
  const xai = provider === 'xai' ? xaiLongPromptMultiplier(opts.model, approxIn) : { input: 1, output: 1 };
  const pricing = requestPricingSnapshot({
    provider, model: opts.model, textRate: rate,
    cachedTextInputRate: provider === 'openai' ? openaiCachedInputRate(opts.model) : undefined,
    inputMultiplier: openaiLong.input * xai.input, outputMultiplier: openaiLong.output * xai.output,
  });
  return estimateNormalizedUsage({
    textInputTokens: approxIn,
    textOutputTokens: opts.maxTokens ?? 0,
    audioInputSeconds: opts.usageEstimate?.audioInputSeconds,
    audioInputTokens: opts.usageEstimate?.audioInputTokens,
    audioOutputTokens: opts.usageEstimate?.audioOutputTokens,
    knownServiceFeesUsd: opts.knownServiceFeeUsd,
  }, pricing).usd;
}

function traceMeta(messages: Array<{ role: string; content: unknown }>, opts: ChatOptions, body: unknown, endpoint: string, kind: RequestKind, attempt: number) {
  const provider = compatProvider(opts.apiBase);
  const actionId = opts.trace?.actionId ?? newActionId(opts.trace?.surface ?? provider);
  const tools = (body as { tools?: unknown[] })?.tools ?? opts.appTools ?? [];
  return {
    actionId, parentId: opts.trace?.parentId, surface: opts.trace?.surface ?? provider, provider, model: opts.model, endpoint, kind, attempt,
    context: chatContextManifest({ systemPrompt: opts.systemPrompt, messages, tools, mcpServers: opts.mcpServers, extra: opts.trace?.contextExtra }),
    requestedTranscriptMode: opts.trace?.requestedTranscriptMode, finalMessageCount: messages.length,
    executionAllowance:opts.executionAllowance, allowUnknownExecution:opts.allowUnknownExecution, budget: opts.trace?.budget, estimatedCostUsd: requestEstimate(opts, body),
  } as const;
}

export function calculateChatCost(
  model: string,
  inputTokens: number,
  outputTokens: number,
  cachedInputTokens = 0,
): number {
  // Pricing per million tokens. Cached input is the column xAI publishes;
  // absent from the usage object we price as fresh. grok-code-fast-1 retired
  // 15 May 2026 and redirects at grok-4.3 rates.
  const pricing: Record<string, { input: number; output: number; cached?: number }> = {
    'grok-4.6':         { input: 2.00, output: 6.00, cached: 0.50 },
    'grok-4.5':         { input: 2.00, output: 6.00, cached: 0.30 },
    'grok-4.3':         { input: 1.25, output: 2.50, cached: 0.20 },
    'grok-4.20':        { input: 1.25, output: 2.50, cached: 0.20 },
    'grok-build-0.1':   { input: 1.00, output: 2.00, cached: 0.20 },
    'grok-code-fast-1': { input: 1.25, output: 2.50 },
  };
  /* v6.6.6.6 Gate E5 — exact contracts first (Grok 4.7 was missing here and
     silently fell back to $1.25/$2.50, with no >200K tier). */
  const exact = exactRates('xai', model, inputTokens);
  if (exact?.ok) return exactCostUsd(exact.rates, { inputTokens, outputTokens, cachedInputTokens });
  const p = pricing[model] ?? { input: 1.25, output: 2.50 };
  const fresh = Math.max(0, inputTokens - cachedInputTokens);
  const cachedRate = p.cached ?? p.input;
  return (fresh * p.input + cachedInputTokens * cachedRate + outputTokens * p.output) / 1_000_000;
}

// Web search via the Agent Tools API on the Responses endpoint (/v1/responses).
// Live Search (search_parameters on chat/completions) was retired — that path now
// returns 410. The Responses API uses `input` (not `messages`), `tools:[{type:
// 'web_search'}]`, and returns an `output` array. We run it non-streaming so the
// response is parsed from a single well-formed JSON body rather than an event
// stream with a different shape than chat-completions.

/** v6.8.8.12 s2A (A1): the effort xAI is sent for this exact model, or null when it takes none (Grok 4.20 always reasons; an id
 *  with no documented ladder is not guessed at) or none was chosen. A rung the model does not have becomes its nearest. */
export function xaiEffort(model: string, chosen: ChatOptions['reasoningEffort']): 'low' | 'medium' | 'high' | 'xhigh' | 'max' | null {
  if (!chosen || chosen === 'none') return null;
  const levels = effortFor('xai', model).levels.filter(l => l !== 'none');
  if (!levels.length) return null;
  const RUNGS = ['minimal', 'low', 'medium', 'high', 'extra', 'max'], at = RUNGS.indexOf(chosen);
  const sent = levels.includes(chosen) ? chosen : [...levels].sort((a, b) => Math.abs(RUNGS.indexOf(a) - at) - Math.abs(RUNGS.indexOf(b) - at))[0]!;
  return (sent === 'extra' ? 'xhigh' : sent) as 'low';
}

export function resolveResponsesImageTool(opts: Pick<ChatOptions, 'imageTool' | 'imageGeneration'>, isOpenAi: boolean): Record<string, unknown> | null {
  /* v6.8.8.13 s2: the composer's settings (model name, previews, mask) are OpenAI's; Grok draws with its own model and takes the action only. */
  if (!isOpenAi) return opts.imageGeneration ? { type: 'image_generation', ...(opts.imageTool?.action && opts.imageTool.action !== 'auto' ? { action: opts.imageTool.action } : {}) } : null;
  const detailed = opts.imageTool && typeof opts.imageTool === 'object'
    ? { ...opts.imageTool, type: 'image_generation' }
    : null;
  if (detailed) return detailed;
  if (opts.imageGeneration) return { type: 'image_generation' };
  return null;
}

/** What a patch's answer says when the file was changed (ProjectWorkspace.tsx `executeWrite`); anything else is a refusal or a failure. */
const PATCH_APPLIED = /^(Created|Applied to) /;
/** The picture that goes back when he gave none: one clear pixel. */
const NO_PICTURE = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=';
/** The warnings OpenAI put on a computer action, by call: they were on the card he answered, and are acknowledged with his answer. */
const COMPUTER_CHECKS = new Map<string, Array<{ id: string; code?: string | null; message?: string | null }>>();

export function appendImageReferences<T extends { role: string; content: unknown }>(input: T[], refs?: string[]): T[] {
  const urls = (refs ?? []).filter(u => typeof u === 'string' && u);
  if (!urls.length) return input;
  const out = input.map(item => ({ ...item }));
  for (let i = out.length - 1; i >= 0; i -= 1) {
    if (out[i].role !== 'user') continue;
    const existing = out[i].content;
    const parts: Array<Record<string, unknown>> = Array.isArray(existing)
      ? [...(existing as Array<Record<string, unknown>>)]
      : existing ? [{ type: 'input_text', text: String(existing) }] : [];
    for (const url of urls) {
      if (!parts.some(p => p.type === 'input_image' && p.image_url === url)) {
        parts.push({ type: 'input_image', image_url: url });
      }
    }
    out[i] = { ...out[i], content: parts };
    break;
  }
  return out;
}

async function sendChatViaResponses(
  apiKey: string,
  messages: Array<{ role: string; content: string | Array<{ type: string; text?: string; image_url?: { url: string } }> }>,
  opts: ChatOptions,
  onChunk: (delta: string) => void,
  onSearching: (searching: boolean, tool?: string) => void,
  onDone: (usage: { inputTokens: number; outputTokens: number; cost: number; estimated?: boolean; missing?: boolean; receipt?: UsageReceipt; intermediate?: boolean }) => void,
  signal?: AbortSignal,
  onImage?: (dataUri: string) => void,
  /** v6.6.5.1 §17 — intermediate frames; never a Gallery asset, never lineage. */
  onImagePartial?: (dataUri: string, index: number) => void,
): Promise<void> {
  // ── v4.6: ATTACHMENTS SURVIVE THE RESPONSES PATH ──────────────────────────
  //
  // This used to flatten every message to a plain string, keeping text parts
  // and DISCARDING everything else. Its comment said "web search is text-driven,
  // so we drop inline images" — true when web search was the only hosted tool,
  // and quietly false ever since. Because ANY enabled tool routes here (see
  // wantsHostedTools below), switching on image generation, code interpreter or
  // web search made every attachment vanish before the request was built. The
  // model was not refusing to look at the picture; it never received one.
  //
  // The Responses API does accept images — it just names the parts differently
  // from Chat Completions: input_text / input_image rather than text /
  // image_url. So this converts rather than discards. Gated by the
  // `responses-vision` smoke check, because the failure mode is silent: no
  // error, no console line, just a model that cannot see.
  // toResponsesParts is defined once, near ChatOptions, and exported so the
  // smoke check asserts THIS function rather than a copy of it. An unrecognised
  // part is the only thing skipped; a message left with nothing usable falls
  // back to a string, because an empty parts array is rejected outright.
  const input = appendImageReferences<{role:string;content:string|Array<Record<string,unknown>>}>([
    { role: 'system', content: opts.systemPrompt || 'You are a helpful assistant.' },
    ...messages.map(m => ({ role: m.role, content: toResponsesParts(m.content) })),
  ], opts.imageReferences);

  // Only tools the user enabled. xAI and OpenAI both speak Responses tools;
  // Kimi never reaches this path. X Search is xAI-only.
  const isOpenAi = !!opts.apiBase && (opts.apiBase === '/openai' || opts.apiBase.startsWith('/openai'));
  const isXai = !opts.apiBase;
  const isAlibaba = compatProvider(opts.apiBase) === 'alibaba';
  const tools: Array<Record<string, unknown>> = [];
  if (isAlibaba && opts.webSearch) tools.push({ type: 'web_search' });
  if (isXai || isOpenAi) {
    if (opts.webSearch) tools.push({ type: 'web_search' });
    const imageTool = resolveResponsesImageTool(opts, isOpenAi);
    if (imageTool) tools.push(imageTool);
    if (opts.codeInterpreter) {
      tools.push(isOpenAi
        ? { type: 'code_interpreter', container: { type: 'auto' } }
        : { type: 'code_interpreter' });
    }
    if (isXai && opts.xSearch) tools.push({ type: 'x_search' });
    const configuredIds = (value?: string) => value?.split(',').map(id => id.trim()).filter(Boolean) ?? [];
    if (opts.fileSearch) {
      const ids = configuredIds(opts.vectorStoreIds); if (!ids.length) throw new Error('File/Collections search requires configured store IDs');
      tools.push({ type: 'file_search', vector_store_ids: ids, max_num_results: 10 });
    }
    if (isXai && opts.attachmentSearch && !(opts.previousResponseId && opts.toolResults?.length)) {   // a continuation has no message of his: xAI holds the files from the first request
      const ids = configuredIds(opts.attachmentFileIds); if (!ids.length) throw new Error('Attachment search requires explicitly authorized xAI file IDs');
      const user = [...input].reverse().find(m => m.role === 'user');
      if (!user) throw new Error('Attachment search requires an owner input turn');
      user.content = [...(typeof user.content === 'string' ? [{ type: 'input_text', text: user.content }] : user.content), ...ids.map(file_id => ({ type: 'input_file', file_id }))];
    }
    /* v5.3.2 — GPT-6 Astra's Responses tools. Gated by the rail through
       `toolAllowedOnModel`, so a 5.6 model never reaches here with them set. */
    /* v6.8.8.13 s2 (Gate B): the shapes OpenAI's own SDK types give (openai 7.82.1, responses.d.ts `Tool`). They had never been
       sent from here, and were wrong: a shell runs in a container it is told to make; skills live in that container, by id, and are
       no tool of their own; the computer tool takes no size. */
    if (isOpenAi && opts.toolSearch) tools.push({ type: 'tool_search' });
    const skillIds = opts.skills ? configuredIds(opts.skillIds) : [];
    if (opts.skills && isOpenAi && !skillIds.length) throw new Error('Skills need the IDs of skills on your OpenAI account');
    if (isOpenAi && (opts.hostedShell || skillIds.length)) tools.push({ type: 'shell', environment: { type: 'container_auto', ...(skillIds.length ? { skills: skillIds.map(skill_id => ({ type: 'skill_reference', skill_id })) } : {}) } });
    if (isOpenAi && opts.applyPatch) tools.push({ type: 'apply_patch' });
    if (isOpenAi && opts.computerUse) tools.push({ type: 'computer' });
  }
  // Custom app tools ride alongside the hosted ones — the provider documents
  // combining them explicitly. The caller has already checked model capability;
  // an empty array here means "this model does not take tools", not "none
  // enabled", and the two must not be conflated.
  // With tool search on, LocAI's own functions are the ones it looks through: they are named, and read only when found.
  if (opts.appTools?.length) tools.push(...normalizeResponseFunctionTools(opts.appTools).map(t => (isOpenAi && opts.toolSearch ? { ...t, defer_loading: true } : t)));
  // v4.7 — remote MCP rides the same tools array. From the model's side an MCP
  // tool is indistinguishable from a hosted one, which is exactly why this fits
  // the existing architecture rather than needing a new one.
  if (opts.mcpServers?.length) {
    for (const srv of opts.mcpServers) tools.push({ type: 'mcp', ...srv });
    /* ⚠️ v5.2.4.1 — SAY WHAT WAS SENT. Two builds have now been spent guessing
       why "no MCP tools this session" appears with a server that the panel
       shows as connected, and the reason guessing was possible is that an
       unrecognised tool block is IGNORED rather than refused: nothing appears
       anywhere. This logs the exact blocks attached to the request, so the next
       failure is read rather than deduced. Paired with the `mcp_list_tools`
       reader below, which records what the provider says it actually found. */
    opts.onMcpDebug?.({
      phase: 'sent',
      detail: JSON.stringify(opts.mcpServers),
    });
  }

  /* ⚠️ v5.2.5.1 — WHAT THE REQUEST ACTUALLY CARRIED.
     Three builds have now turned on a question of the form "does the model have
     tool X", and every time the evidence offered was the MODEL'S OWN ANSWER.
     That is not evidence. Hosted and MCP tools are not enumerated in a model's
     context the way client tools are: asked "what tools do you have", it
     answers from its system prompt and says none — while being perfectly able
     to call them, which Grok demonstrated in the same session it denied having
     them.
     So the app states it instead. One row per request naming every tool
     attached and its kind. If `mcp` is in that row the server reached the
     provider; if `memory` is in it the model was offered memory. Neither
     question needs asking again. */
  if (tools.length) {
    opts.onMcpDebug?.({
      phase: 'tools',
      detail: tools
        .map(t => {
          const kind = String(t.type ?? 'function');
          const label = String((t as { server_label?: string; name?: string }).server_label
            ?? (t as { name?: string }).name ?? '');
          return label ? `${kind}:${label}` : kind;
        })
        .join('  ·  '),
    });
  }

  /* Continuing after a tool result. Two shapes, and which one is legal is a
     property of the PROVIDER, not of the dialect:
       · Stateful (xAI, OpenAI) — the provider already holds the conversation
         under previousResponseId, so only the outputs are sent. Resending the
         transcript would duplicate it and bill for it twice.
       · Stateless (Moonshot) — nothing was stored, so the transcript is replayed
         with the outputs appended and previous_response_id is omitted entirely.
         That costs the input tokens again, which is why it is not the default;
         a turn that completes and bills twice still beats one that 400s. */
  const canChain = responsesAreStateful(opts.apiBase);
  const hasResults = !!opts.toolResults?.length;
  const continuing = !!(opts.previousResponseId && hasResults && canChain);
  const replaying = hasResults && !canChain;
  /* Each kind of call has its own kind of answer. A computer call takes a picture and nothing else, so "skipped" goes back as an
     empty picture with his words after it; a patch says whether it was applied. */
  const outputItems = (opts.toolResults ?? []).map((r): Record<string, unknown> => (
        r.name === 'computer' || !!r.screenshot
          ? {
            type: 'computer_call_output',
            call_id: r.callId,
            output: { type: 'computer_screenshot', image_url: r.screenshot ?? NO_PICTURE },
            ...(COMPUTER_CHECKS.get(r.callId)?.length ? { acknowledged_safety_checks: COMPUTER_CHECKS.get(r.callId) } : {}),
          }
          : r.name === 'apply_patch' && isOpenAi
            ? { type: 'apply_patch_call_output', call_id: r.callId, status: PATCH_APPLIED.test(r.output) ? 'completed' : 'failed', output: r.output }
            : {
              type: 'function_call_output',
              call_id: r.callId,
              output: r.output,
            }
      ));
  const saidInstead = (opts.toolResults ?? []).filter(r => r.name === 'computer' && !r.screenshot).map(r => ({ role: 'user', content: [{ type: 'input_text', text: r.output }] }));

  const body: Record<string, unknown> = {
    model: opts.model,
    /* Stateful continuation sends only the outputs. Stateless replay sends the
       whole transcript with the outputs appended — the model needs both the
       calls it made and the answers, and it kept neither. */
    /* ⚠️ v5.3.2 — A REPLAY CARRIES THE CALL AS WELL AS THE ANSWER.
       v5.3.1 replayed `[...input, ...outputItems]`, which is the transcript plus
       the tool outputs — and no `function_call` items, because the stateful path
       never needed them: the provider was holding its own copy of the turn. A
       `function_call_output` whose `call_id` appears nowhere in the input is
       rejected outright ("tool_call_id is not found"), so every Kimi tool turn
       died on hop 2 in a new way. The call and its answer are one fact and they
       travel together. */
    input: continuing
      ? [...outputItems, ...saidInstead]
      : replaying
        ? [...input, ...(opts.toolResults ?? []).flatMap((r, i) => [
          {
            type: 'function_call',
            call_id: r.callId,
            name: r.name ?? 'unknown',
            // Empty arguments would work for a zero-arg tool and quietly lie to
            // the model about every other one, so the callers now carry this.
            arguments: r.argsJson ?? '{}',
          },
          outputItems[i],
        ])]
        : input,
    tools: stableToolDefinitions(tools),
    stream: true,
  };
  if (!isOpenAi && opts.nativeMaxTurns != null) { body.max_turns = opts.nativeMaxTurns; body.parallel_tool_calls = false; }
  if (isOpenAi) Object.assign(body, openaiCacheOptions(opts.model, opts.cacheIdentity, semanticTextCharacters({ system: opts.systemPrompt, tools })));
  if (opts.planResponseFormat) {
    const f = opts.planResponseFormat.json_schema as { name: string; schema: Record<string, unknown>; strict: boolean };
    body.text = { format: { type: 'json_schema', name: f.name, schema: f.schema, strict: f.strict } };
  }
  if (typeof opts.maxTokens === 'number' && opts.maxTokens > 0) {
    body.max_output_tokens = opts.maxTokens;
  }
  if (continuing) body.previous_response_id = opts.previousResponseId;
  /* v6.8.8.12 s2A (A2): OpenAI's fast tier, only for a model whose record prices it; the reply's own `service_tier` is what is billed. */
  if (isOpenAi) Object.assign(body, fastModeRequest('openai', opts.model, opts.speed)?.body);
  /* s2B (0.1): xAI's Priority, the same way. */
  if (compatProvider(opts.apiBase) === 'xai') Object.assign(body, fastModeRequest('xai', opts.model, opts.speed)?.body);

  /* v5.2.8.1 — effort on the Responses body. The resolver routes here
     specifically so function tools AND effort can coexist; omitting the field
     would silently drop the setting the user paid for. K3 accepts only
     low/high/max. Temperature is omitted while reasoning is on, and always
     omitted on K3 (locked to 1).
     v5.2.8.1 follow-up — OpenAI Responses (and xAI Responses, same contract)
     take a nested object: `{ reasoning: { effort } }`. The Chat Completions
     name `reasoning_effort` is a 400 here: "Unsupported parameter:
     'reasoning_effort'. In the Responses API, this parameter has moved to
     'reasoning.effort'." Completions still uses the flat field; do not
     "unify" them. */
  const isKimiResponses = !!opts.apiBase && /kimi/i.test(opts.apiBase);
  const forXai = compatProvider(opts.apiBase) === 'xai', xaiReasoning = forXai ? xaiEffort(opts.model, opts.reasoningEffort) : null;
  if (forXai ? xaiReasoning : opts.reasoningEffort && opts.reasoningEffort !== 'none') {
    const effort = isKimiResponses || /^kimi-/.test(opts.model)
      ? ({ low: 'low', medium: 'high', high: 'high', extra: 'max', max: 'max' } as const)[
        opts.reasoningEffort as 'low' | 'medium' | 'high' | 'extra' | 'max'] ?? 'high'
      : xaiReasoning ?? (opts.reasoningEffort === 'extra' ? 'xhigh' : opts.reasoningEffort!);
    const preserved = isOpenAi ? cachePreservingReasoning(opts.model,opts.cacheIdentity,body.input as Array<Record<string,unknown>>,effort,continuing || replaying) : {input:body.input,effort};
    body.input = preserved.input;
    body.reasoning = { effort: preserved.effort };
  }
  /* v6.8.7 — GPT-6.1 exact contracts that list a `none` rung (Terra) state it explicitly: omitting `reasoning` would silently
     fall back to the model's default (medium) when the user chose none. Their temperature is not confirmed, so none is sent. */
  /* v6.8.8.6 — GPT-6.2 records (Sol, Astra) say temperature is not supported: the same rule leaves it out with no effort chosen.
     v6.8.8.12 s1 (A4) — every GPT-6 point release with a record follows it, so a new one needs no line here. */
  const exact61 = isOpenAi && /^gpt-6\.\d+-/.test(opts.model) ? exactContractFor('openai', opts.model) : undefined;
  if (exact61?.efforts.includes('none') && opts.reasoningEffort === 'none') body.reasoning = { effort: 'none' };
  if (!isKimiResponses && !(forXai ? xaiReasoning : opts.reasoningEffort && opts.reasoningEffort !== 'none') && !(exact61 && exact61.params.temperature !== 'supported')) {
    body.temperature = opts.temperature;
  }

  if (isAlibaba) {
    const canonical = buildQwenResponsesBody(body);
    for (const key of Object.keys(body)) delete body[key];
    Object.assign(body, canonical);
  }

  // v4.3.8 — was `onSearching(true)` with no tool. The UI's fallthrough glyph
  // was a globe, so EVERY turn on this transport opened with the web-search
  // icon regardless of what ran — which is why a code-interpreter call read as
  // a web search. Waiting on the model is a state of its own, not an unnamed
  // tool, and it is now labelled as one.
  onSearching(true, 'thinking');
  const who = gatewayWho(opts.apiBase);
  let res: Response;
  let responseAttempt = 0;
  const baseResponseKind: RequestKind = opts.trace?.kind
    ?? ((opts.previousResponseId || opts.toolResults?.length) ? 'tool-continuation' : 'initial');
  try {
    res = await fetchWithGatewayRetry(
      () => {
        responseAttempt += 1;
        const endpoint = `${opts.apiBase ?? ''}/v1/responses`;
        return inferenceFetch(
          traceMeta(messages, opts, body, endpoint, responseAttempt > 1 ? 'retry' : baseResponseKind, responseAttempt),
          endpoint,
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${apiKey}` },
            body: JSON.stringify(body),
            signal,
          },
        );
      },
      {
        signal,
        onRetry: ({ status, error }) => {
          console.warn('[chat:responses] transient gateway — retrying once', status ?? error);
          opts.onMcpDebug?.({
            phase: 'tools',
            detail: proxyDropFinal(who, status ?? error ?? 'network').replace('The retry also failed — try again in a moment.', 'Retrying once…'),
          });
        },
      },
    );
  } catch (e) {
    onSearching(false); // network/abort — don't leave the indicator spinning
    throw e;
  }

  if (!res.ok) {
    onSearching(false);
    const errText = await res.text();
    console.error('[chat:responses] Responses API rejected. Status:', res.status, 'Body:', JSON.stringify(body), 'Response:', errText);
    const transient = isTransientGatewayError(res.status);
    let msg = transient
      ? proxyDropFinal(who, res.status)
      : `${who} rejected the Responses request (${res.status})`;
    if (!transient) {
      try {
        const parsed = JSON.parse(errText) as { error?: { message?: string }; message?: string };
        msg = parsed.error?.message ?? parsed.message ?? msg;
      } catch {
        if (errText.trim()) msg = `${msg}: ${errText.slice(0, 300)}`;
      }
    }
    throw new Error(msg);
  }

  // Stream Responses API SSE events. We surface text as it arrives (so the user
  // sees progress instead of a minute-long blank "searching" wait) and collect
  // citations to append at the end.
  const reader = res.body?.getReader();
  if (!reader) { onSearching(false); throw new Error('No response body from web search'); }
  const decoder = new TextDecoder();
  let buffer = '';
  let gotText = false;
  /* v5.0.6 — A TURN THAT PRODUCED TOOL CALLS IS NOT AN EMPTY ANSWER.
   * The empty-reply notice below was firing on tool-call-only turns, and the
   * real answer then streamed in behind it — so replies arrived reading
   * "No response was returned.The product has a strong…". In Roundtable the
   * same root surfaced as Kimi's "[used tools without adding anything to the
   * conversation]" and as Grok appearing to end its turn immediately after
   * `[called read_file]`.
   * This is the v4.8 lesson restated: a tool-call-only turn is an intermediate
   * step, not a blank message, and treating it as blank poisons what follows. */
  let sawToolCall = false;
  const leftOut = opts.previousResponseId ? undefined : withheldToolNotice(compatProvider(opts.apiBase), withheldTools(res), opts as Partial<Record<import('../types').ToolId, boolean>>);
  if (leftOut) opts.onToolEvent?.({ id: `withheld-${opts.trace?.actionId ?? crypto.randomUUID()}`, tool: 'function_call', title: leftOut, status: 'unavailable' });
  // v6.2 — OpenAI hosted tools can carry service fees in addition to model
  // tokens. Count completed tool items at the final Responses boundary so the
  // receipt can distinguish model usage from provider-side service usage. xAI
  // supersedes this math with usage.cost_in_usd_ticks, which already includes
  // its server-tool charges.
  const hostedEvidence = hostedToolEvidence(`hosted-${crypto.randomUUID()}`);
  let webSearchCalls = 0;
  let fileSearchCalls = 0;
  let codeInterpreterCalls = 0;
  let hostedShellCalls = 0;
  let imageGenerationCalls = 0;

  // The hosted image tool returns BARE base64 in `result` — no data-URL prefix.
  // Several events can carry it depending on how xAI streams tool output, so
  // emission is centralised and de-duplicated by payload.
  const emittedImages = new Set<string>();
  const emitImage = (result: string) => {
    if (!result || emittedImages.has(result)) return;
    emittedImages.add(result);
    gotText = true;
    onSearching(false);
    const uri = result.startsWith('data:') ? result : `data:image/png;base64,${result}`;
    // v3.9.6.4: hand the image to a dedicated sink when the caller has one.
    // Falling back to markdown-in-text is kept only for callers that predate
    // onImage (project chats), and even they get the stripper below.
    if (onImage) onImage(uri); else onChunk(`\n\n![generated image](${uri})\n\n`);
  };

  const citations: string[] = [];

  let usage: {
    input_tokens?: number; output_tokens?: number;
    input_tokens_details?: { cached_tokens?: number; cache_write_tokens?: number };
    cache_write_tokens?: number;
    service_tier?: string;
    output_tokens_details?: { reasoning_tokens?: number };
    cached_tokens?: number;
    cost_in_usd_ticks?: number; server_side_tool_usage_details?: Record<string, number>;
    num_server_side_tools_used?: number;
  } = {};
  let sawUsage = false;
  let billingResponseId = '';

  /* v6.6.6.9 final recovery E1 — output streamed so far, for an honest settlement if the request is interrupted. */
  let streamedChars = 0;
  try {
    while (true) {
      const { done, value } = await readWithWatchdog(reader);   // v6.1.1 — a silent stream closes the turn instead of hanging it
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split('\n');
      buffer = lines.pop() ?? '';

      for (const line of lines) {
        const trimmed = line.trim();
        if (!trimmed.startsWith('data:')) continue;
        const data = trimmed.slice(5).trim();
        if (!data || data === '[DONE]') continue;

        try {
          const ev = JSON.parse(data) as {
            type?: string;
            delta?: string;
            response?: {
              usage?: {
                input_tokens?: number; output_tokens?: number;
                input_tokens_details?: { cached_tokens?: number; cache_write_tokens?: number };
    cache_write_tokens?: number;
    service_tier?: string;
                output_tokens_details?: { reasoning_tokens?: number };
                cached_tokens?: number;
                cost_in_usd_ticks?: number; server_side_tool_usage_details?: Record<string, number>;
                num_server_side_tools_used?: number;
              };
              service_tier?: string;
              output?: Array<{ type?: string; result?: string }>;
            };
            annotation?: { url?: string; type?: string };
            item?: {
              type?: string;
              result?: string;
              content?: Array<{ annotations?: Array<{ type?: string; url?: string }> }>;
            };
          };

          // Usage wherever it appears. The Responses API attaches it to the
          // terminal event, but which event is terminal varies — and a token
          // count that silently reads zero is worse than no count at all,
          // because the session spend figure quietly under-reports.
          const evUsage = ev.response?.usage
            ?? (ev as { usage?: typeof usage }).usage;
          if (ev.response?.service_tier) usage.service_tier = ev.response.service_tier;
          if (evUsage && (evUsage.cache_write_tokens || evUsage.input_tokens_details?.cache_write_tokens || evUsage.input_tokens || evUsage.output_tokens
            || evUsage.input_tokens_details?.cached_tokens || evUsage.cached_tokens)) {
            usage = { ...usage, ...evUsage };
            sawUsage = true;
          }

          switch (ev.type) {
            case 'response.output_text.delta':
              if (ev.delta) {
                streamedChars += ev.delta.length;
                if (!gotText) { gotText = true; onSearching(false); }
                onChunk(ev.delta);
              }
              break;
            case 'response.output_text.annotation.added':
              if (ev.annotation?.type === 'url_citation' && ev.annotation.url && !citations.includes(ev.annotation.url)) {
                citations.push(ev.annotation.url); hostedEvidence.citation(ev.annotation.url);
              }
              break;
            case 'response.web_search_call.in_progress':
            case 'response.web_search_call.searching':
              onSearching(true, 'web_search');
              break;
            case 'response.x_search_call.in_progress':
            case 'response.x_search_call.searching':
              onSearching(true, 'x_search');
              break;
            case 'response.code_interpreter_call.in_progress':
            case 'response.code_interpreter_call.interpreting':
              onSearching(true, 'code_interpreter');
              break;
            case 'response.image_generation_call.in_progress':
            case 'response.image_generation_call.generating':
              onSearching(true, 'image_generation');
              break;
            /* v6.6.5.1 §17 — the REAL partial-image event. Up to three
               intermediates arrive before the final image. They are pictures
               that are still wrong, so they go to `onImagePartial` and never
               through `emitImage`: a partial must not become a Gallery asset or
               a lineage parent. Simulating these from the final output — which
               is what "showing progress" usually degenerates into — would be a
               lie about what the provider sent. */
            case 'response.image_generation_call.partial_image': {
              const b64 = (ev as { partial_image_b64?: string }).partial_image_b64
                ?? (ev.item as { partial_image_b64?: string } | undefined)?.partial_image_b64;
              const index = (ev as { partial_image_index?: number }).partial_image_index ?? 0;
              if (b64 && onImagePartial) onImagePartial(`data:image/png;base64,${b64}`, index);
              break;
            }
            case 'response.image_generation_call.completed':
              if (ev.item?.result) emitImage(ev.item.result);
              break;
            case 'response.output_item.done': {
              const item = ev.item as {
                type?: string;
                result?: string;
                outputs?: Array<{ type?: string; logs?: string; content?: string }>;
                code?: string;
                call_id?: string;
                name?: string;
                arguments?: string;
                server_label?: string;
                tools?: Array<{ name?: string }>;
                output?: unknown;
                error?: unknown;
              } | undefined;
              /* v5.2.4.1 — the provider's own answer about MCP. Both OpenAI and
                 xAI emit an `mcp_list_tools` item after connecting to a server,
                 naming what it offered; a failure comes back as
                 `mcp_approval_request`/error on the same channel. Either way it
                 is now recorded, so "no MCP tools this session" can be checked
                 against what the provider actually reported instead of taken at
                 the model's word — a model saying it has no tools is a claim,
                 not a diagnosis. */
              if (item) hostedEvidence.add(item);
              webSearchCalls = hostedEvidence.counts.web_search_call ?? 0;
              fileSearchCalls = hostedEvidence.counts.file_search_call ?? 0;
              codeInterpreterCalls = hostedEvidence.counts.code_interpreter_call ?? 0;
              if (item?.type === 'shell_call') hostedShellCalls += 1;
              if (item?.type === 'image_generation_call') imageGenerationCalls += 1;
              if (item?.type === 'mcp_list_tools') {
                opts.onMcpDebug?.({
                  phase: 'listed',
                  detail: `${item.server_label ?? 'server'}: `
                    + `${(item.tools ?? []).map(t => t.name).filter(Boolean).join(', ') || 'no tools offered'}`,
                });
              }
              /* v5.2.5 — EVERY MCP CALL IS A ROW, not just the failures.
                 Claude's own smoke notes were the specification here: four real
                 calls happened and the UI showed only "servers attached", so
                 the invocations that did the work were the one thing missing.
                 ⚠️ AND A FAILED MCP CALL ARRIVES AS A SUCCESSFUL RESULT. There
                 is no error flag on the common case: the server returns 200
                 with a body that says "Repository not found". Keying success
                 off the presence of a result renders a failure with a green
                 tick — Claude flagged exactly this. So the output is sniffed
                 for the shapes servers actually use. Heuristic, and labelled as
                 one: a false positive marks a real result as failed, which is
                 recoverable by reading it; a false negative teaches you to
                 trust a tick that means nothing. */
              if (item?.type === 'mcp_call') {
                const out = typeof item.output === 'string' ? item.output : '';
                const failed = !!item.error || /^\s*(error|Error)\b/.test(out)
                  || /\b(not found|failed|unauthori[sz]ed|forbidden|rate limit)\b/i.test(out.slice(0, 200));
                opts.onMcpDebug?.({
                  phase: failed ? 'failed' : 'called',
                  detail: `${item.server_label ?? 'server'} · ${item.name ?? 'tool'}`
                    + (item.arguments ? ` · ${String(item.arguments).slice(0, 200)}` : '')
                    + (out ? `\n\n${out.slice(0, 1200)}` : ''),
                });
              }
              // v4.3.2: a custom tool call. Documented as arriving WHOLE in a
              // single event rather than streaming as deltas, so it is read
              // here and not from the text path. It is handed up as a proposal
              // — this function never executes anything.
              if (item?.type === 'function_call' && item.call_id && item.name) {
                sawToolCall = true;
                opts.onToolCall?.({
                  callId: item.call_id,
                  name: item.name,
                  argsJson: item.arguments ?? '{}',
                });
              }
              /* ⚠️ v5.5.0 — apply_patch. GPT-6 Astra returns `apply_patch_call`
                 items, each ONE file operation as a V4A diff, and THIS APP
                 applies them. Surfaced through the same proposal path as a
                 function call so it inherits everything: the approval card, the
                 work log, the spend ceiling, the stop. The model never writes —
                 it proposes and the app decides, which is the only reason this
                 could be switched on at all.
                 Registered and deliberately dark since v5.3.2 because nothing
                 could answer the call. Astra landing on Ty's key is what made it
                 testable rather than theoretical. */
              if (item?.type === 'apply_patch_call' && item.call_id) {
                sawToolCall = true;
                opts.onToolCall?.({
                  callId: item.call_id,
                  name: 'apply_patch',
                  argsJson: JSON.stringify(
                    // The item's own shape is not in our response type; read it
                    // structurally rather than widening that type for one field.
                    (() => {
                      const op = ((item as unknown as { operation?: unknown }).operation ?? {}) as { type?: string; path?: string; diff?: string };
                      return { operation: String(op.type ?? 'update_file').replace(/_file$/, ''), path: String(op.path ?? ''), diff: String(op.diff ?? '') };
                    })(),
                  ),
                });
              }
              /* v5.2.8.1 — OpenAI computer tool. Same proposal path as a
                 function call; Chat.tsx / runAppTool treat name `computer` as
                 HITL (screenshot or skip). The continuation sends
                 computer_call_output rather than function_call_output. */
              if (item?.type === 'computer_call' && item.call_id) {
                sawToolCall = true;
                /* One call may ask for several actions in order; the card shows them all, and any warning OpenAI put on them. */
                const call = item as { action?: Record<string, unknown>; actions?: Array<Record<string, unknown>>; pending_safety_checks?: Array<{ id: string; code?: string | null; message?: string | null }> };
                const actions = call.actions?.length ? call.actions : call.action ? [call.action] : [{ type: 'screenshot' }];
                const checks = call.pending_safety_checks ?? [];
                if (checks.length) COMPUTER_CHECKS.set(item.call_id, checks);
                opts.onToolCall?.({
                  callId: item.call_id,
                  name: 'computer',
                  argsJson: JSON.stringify({ ...(actions.length === 1 ? actions[0] : { actions }), ...(checks.length ? { warnings: checks.map(c => c.message ?? c.code ?? 'OpenAI asks you to check this action.') } : {}) }),
                });
              }
              if (item?.type === 'image_generation_call' && item.result) emitImage(item.result);
              // v4.3.8: the code interpreter's own output. This used to be
              // concatenated into the message text as markdown, which is why it
              // rendered as a bare dump with no framing AND was replayed as
              // input tokens on every later turn of the conversation. It is now
              // handed up as structured data and never touches `content`.

              break;
            }
            case 'response.created':
              // Needed to continue the conversation after a tool result.
              billingResponseId = (ev.response as { id?: string } | undefined)?.id ?? '';
              opts.onResponseId?.(billingResponseId);
              break;
            case 'response.completed':
            case 'response.done':
            case 'response.incomplete':
              // v4.4 — `incomplete` is a real terminal state (a stop reason, a
              // cap) and carries usage and output exactly like `completed`.
              // Handling only `completed` is why a turn could render its answer
              // and still report 0 in / 0 out / $0.00000. Usage is also
              // captured from ANY event that carries it — see above the switch.
              if (ev.response?.usage) { usage = { ...usage, ...ev.response.usage }; sawUsage = true; }
              for (const item of ev.response?.output ?? []) {
                hostedEvidence.add(item);
                if (item?.type === 'image_generation_call' && item.result) emitImage(item.result);
              }
              if (ev.type === 'response.incomplete') {
                const reason = (ev.response as { incomplete_details?: { reason?: string } } | undefined)?.incomplete_details?.reason
                  ?? 'length';
                opts.onFinishReason?.(reason);
              }
              break;
            case 'response.error':
              throw new Error('The xAI Responses API reported an error.');
            default:
              break;
          }
        } catch { /* malformed event — skip */ }
      }
    }
  } catch (err) {
    /* v6.6.6.9 final recovery E1 — an INTERRUPTED request (Stop, ceiling abort, dropped
       connection) is still billed by the provider for its input and whatever it generated.
       Before, settlement ran only on the success path, so these requests recorded $0.
       Settle what is observable: provider usage if it arrived (derived), otherwise an
       ESTIMATE from the request size and streamed output — labelled as such, never exact. */
    const provider = compatProvider(opts.apiBase);
    const rate = opts.costPer1M === undefined ? rateOrNull(provider === 'openai' ? 'gpt' : provider, opts.model) : opts.costPer1M;
    const inTok = sawUsage && usage.input_tokens ? usage.input_tokens : Math.ceil(JSON.stringify(body).length / 4);
    const outTok = sawUsage && usage.output_tokens ? usage.output_tokens : Math.ceil(streamedChars / 4);
    const cachedInputTokens = usage.input_tokens_details?.cached_tokens ?? usage.cached_tokens ?? 0;
    const cacheWriteTokens = usage.cache_write_tokens ?? usage.input_tokens_details?.cache_write_tokens ?? 0;
    const frontier = frontierUsageCost(provider, opts.model, { inputTokens: inTok, outputTokens: outTok, cachedInputTokens, cacheWriteTokens, serviceTier: tierBilled(provider, usage.service_tier, body) });
    const usd = frontier !== undefined ? frontier : rate ? (inTok / 1e6) * rate[0] + (outTok / 1e6) * rate[1] : null;
    const interruptedReceipt: UsageReceipt = {
      inputTokens: inTok, outputTokens: outTok, cachedInputTokens, cacheWriteTokens, serviceTier: usage.service_tier,
      ...(usd != null ? { estimatedUsd: usd, ...(sawUsage && !Object.keys(hostedEvidence.counts).length ? { usd } : {}) } : {}),
      confidence: sawUsage && usd != null && !Object.keys(hostedEvidence.counts).length ? 'derived' as const : 'unknown' as const,
      serviceUnits: { ...hostedEvidence.counts },
      source: sawUsage ? 'request interrupted after provider usage was reported' : 'request interrupted before provider usage arrived — estimated from request size + streamed output',
      pricingAsOf: '2026-09-08',
    };
    settleInferenceResponse(res, interruptedReceipt, { status: signal?.aborted ? 'aborted' : 'unknown' });
    onDone({ inputTokens: inTok, outputTokens: outTok, cost: usd ?? 0, missing: !sawUsage, estimated: true, receipt: interruptedReceipt } as Parameters<typeof onDone>[0]);
    throw err;
  } finally {
    hostedEvidence.finish(usage as Record<string,unknown>, opts.onToolEvent);
    webSearchCalls = hostedEvidence.counts.web_search_call ?? 0;
    fileSearchCalls = hostedEvidence.counts.file_search_call ?? 0;
    codeInterpreterCalls = hostedEvidence.counts.code_interpreter_call ?? 0;
    reader.releaseLock();
    onSearching(false);
  }

  if (!gotText && !sawToolCall) {
    /* v5.0.2 — "No response was returned." was true and useless.
     *
     * Ty hit this on GPT-5.6 in Compare with the footer reading
     * `44689 in · 2048 out · $0.06098` — an empty pane, the output cap hit
     * EXACTLY, and a real charge. That is not a silent failure, it is a
     * reasoning model spending its entire output budget on reasoning tokens
     * with nothing left to write the answer with. The information needed to
     * say so was already in scope; the message just never used it.
     *
     * The distinction matters because the two cases need opposite responses:
     * a budget exhaustion is fixed by raising Max tokens or lowering Effort,
     * while a genuinely empty reply is worth retrying. Telling the user which
     * one happened is the difference between an actionable message and a
     * shrug. We only make the reasoning claim when the numbers actually
     * support it — output at or above the cap — rather than guessing. */
    const out = usage.output_tokens ?? 0;
    const cap = opts.maxTokens ?? 0;
    const spentEverything = cap > 0 && out >= cap;
    const effort = opts.reasoningEffort;
    if (spentEverything) {
      onChunk(
        `No answer came back: the reply stopped at its ${cap.toLocaleString()}-token output limit ` +
        `having produced ${out.toLocaleString()} tokens, none of them text. ` +
        (effort && effort !== 'none'
          ? `Reasoning models count their thinking against this budget, so at effort "${effort}" it can be used up before writing begins. Raise Max tokens, or lower Effort.`
          : 'Raise Max tokens and try again.'),
      );
    } else {
      onChunk('No response was returned.');
    }
  }
  // v4.3.8: sources are a tool artefact, not prose. Appending them to the text
  // meant every later turn re-sent the whole list. Same treatment as the code
  // interpreter — structured, display-only.


  const inputTokens = usage.input_tokens ?? 0;
  const outputTokens = usage.output_tokens ?? 0;
  const cached = usage.input_tokens_details?.cached_tokens ?? usage.cached_tokens ?? 0;
  const reasoningTokens = usage.output_tokens_details?.reasoning_tokens ?? 0;
  const cacheWriteTokens = usage.cache_write_tokens ?? usage.input_tokens_details?.cache_write_tokens ?? 0;
  const serviceTier = tierBilled(compatProvider(opts.apiBase), usage.service_tier, body);
  if (sawUsage) rememberBilledContinuation(compatProvider(opts.apiBase), opts.model, billingResponseId, inputTokens, outputTokens);
  const missing = !sawUsage || (inputTokens === 0 && outputTokens === 0 && gotText);
  const provider = compatProvider(opts.apiBase);
  const ticks = provider === 'xai' && Number.isFinite(usage.cost_in_usd_ticks)
    ? Number(usage.cost_in_usd_ticks) : null;
  const actualUsd = ticks != null ? ticks / 10_000_000_000 : null;
  const resolvedRate = opts.costPer1M === undefined
    ? rateOrNull(provider === 'openai' ? 'gpt' : provider, opts.model)
    : opts.costPer1M;
  const openaiLong = provider === 'openai' ? openaiLongPromptMultiplier(opts.model, inputTokens) : { input: 1, output: 1 };
  const xai = provider === 'xai' ? xaiLongPromptMultiplier(opts.model, inputTokens) : { input: 1, output: 1 };
  // Cached-token price is provider-specific and not available in the generic
  // rate tuple. Charging all reported input at the normal input rate is a
  // conservative fallback; provider-reported xAI actuals supersede it.
  const openaiCachedRate = provider === 'openai' ? openaiCachedInputRate(opts.model) : null;
  const kimiCachedRate = provider === 'kimi' ? kimiCachedInputRate(opts.model) : null;
  const freshInput = Math.max(0, inputTokens - cached);
  const derivedInputUsd = resolvedRate
    ? provider === 'openai' && openaiCachedRate != null
      ? ((freshInput / 1e6) * resolvedRate[0] + (cached / 1e6) * openaiCachedRate) * openaiLong.input
      : provider === 'kimi' && kimiCachedRate != null
        ? (freshInput / 1e6) * resolvedRate[0] + (cached / 1e6) * kimiCachedRate
        : (inputTokens / 1e6) * resolvedRate[0] * openaiLong.input * xai.input
    : null;
  const serviceFeeUsd = Math.max(0, opts.knownServiceFeeUsd ?? 0);
  const frontier = frontierUsageCost(provider, opts.model, { inputTokens, outputTokens, cachedInputTokens: cached, cacheWriteTokens, serviceTier });
  const derivedUsd = frontier !== undefined ? frontier == null ? null : frontier + serviceFeeUsd : derivedInputUsd == null
    ? null
    : derivedInputUsd + (outputTokens / 1e6) * resolvedRate![1] * openaiLong.output * xai.output + serviceFeeUsd;
  const xaiServices = provider === 'xai' ? xaiToolUsage(usage as Record<string,unknown>,!!opts.executionAllowance) : {units:{},usd:0};
  const openAiServiceUsd = provider === 'openai'
    ? serviceCost('openai.web_search',webSearchCalls)! + serviceCost('openai.file_search',fileSearchCalls)!
    : 0;
  // Hosted OpenAI image generation has its own image-token pricing. The
  // Responses stream does not currently give this path enough image-token
  // detail to derive that fee reliably, so do not label the aggregate exact.
  const hasUnpricedHostedService = provider === 'openai' && (imageGenerationCalls > 0 || codeInterpreterCalls > 0 || hostedShellCalls > 0);
  const derivedWithServices = derivedUsd == null || xaiServices.usd == null ? null : derivedUsd + openAiServiceUsd + xaiServices.usd;
  const cost = actualUsd ?? derivedWithServices ?? 0;
  const serviceUnits = {
    ...xaiServices.units,
    ...(usage.num_server_side_tools_used ? { serverTools: usage.num_server_side_tools_used } : {}),
    ...(webSearchCalls ? { webSearchCalls } : {}),
    ...(fileSearchCalls ? { fileSearchCalls } : {}),
    ...(codeInterpreterCalls ? { codeInterpreterCalls } : {}),
    ...(hostedShellCalls ? { hostedShellCalls } : {}),
    ...(imageGenerationCalls ? { imageGenerationCalls } : {}),
  };
  const receipt: UsageReceipt = {
    inputTokens, cachedInputTokens: cached, cacheWriteTokens, serviceTier, outputTokens, reasoningTokens,
    ...cacheUsageDetails(provider, opts.model, { inputTokens, cachedInputTokens: cached, cacheWriteTokens, outputTokens, serviceTier, confidence: 'derived' }),
    ...(actualUsd != null ? { usd: actualUsd, confidence: 'actual' as const, source: 'xAI usage.cost_in_usd_ticks' }
      : hasUnpricedHostedService
        ? { estimatedUsd: derivedWithServices ?? undefined, confidence: 'unknown' as const, source: 'OpenAI token/service usage known; hosted image/runtime aggregate fees not fully reported on this path' }
        : !missing && derivedWithServices != null ? { usd: derivedWithServices, confidence: 'derived' as const, source: 'provider usage × verified LocAI rate + completed hosted-tool service fees' }
          : { confidence: 'unknown' as const, source: missing ? 'provider usage missing' : 'model price unknown' }),
    pricingAsOf: provider === 'openai' ? '2026-10-01' : '2026-09-08',
    serviceUnits: Object.keys(serviceUnits).length ? serviceUnits : undefined,
    billing: {modelUsd:derivedUsd==null ? undefined : derivedUsd-serviceFeeUsd, derivedUsd: derivedWithServices ?? undefined, providerReportedUsd: actualUsd ?? undefined, reconciliationDeltaUsd: actualUsd != null && derivedWithServices != null ? actualUsd-derivedWithServices : undefined, toolUsd: xaiServices.usd == null ? undefined : xaiServices.usd+openAiServiceUsd},
};
  if(opts.executionAllowance && provider==='xai') {const dimensions=executionReceipt(provider,opts.model,'xai-code',{usage:usage});receipt.billing={...dimensions.billing,...receipt.billing,modelUsd:dimensions.billing?.modelUsd,runtimeUsd:0,services:dimensions.billing?.services};}
  settleInferenceResponse(res, receipt);
  onDone({ inputTokens, outputTokens, cost, missing: missing || hasUnpricedHostedService || (actualUsd == null && derivedWithServices == null), estimated: missing || hasUnpricedHostedService , receipt});
}

/**
 * v3.9.6.4 — DEFENSIVE, and the reason this exists: a generated image once
 * landed inside an assistant message's text as a multi-megabyte data URI. Every
 * later turn then replayed it as tokens, which burned real money and hung the
 * conversation. Histories already poisoned in a live session are repaired here
 * on the way out, so a reload is not required to recover.
 */
function stripInlineMedia(text: string): string {
  return text
    .replace(/!\[[^\]]*\]\(data:[^)]{200,}\)/g, '[generated image]')
    .replace(/data:(?:image|video)\/[a-z0-9.+-]+;base64,[A-Za-z0-9+/=]{200,}/gi, '[generated image]');
}

export async function sendChatMessage(
  apiKey: string,
  messages: Array<{ role: string; content: string | Array<{type: string; text?: string; image_url?: {url: string}}> }>,
  opts: ChatOptions,
  onChunk: (delta: string) => void,
  onSearching: (searching: boolean, tool?: string) => void,
  onDone: (usage: { inputTokens: number; outputTokens: number; cost: number; estimated?: boolean; missing?: boolean; receipt?: UsageReceipt; intermediate?: boolean }) => void,
  signal?: AbortSignal,
  onImage?: (dataUri: string) => void,
  /** v6.6.5.1 §17 — intermediate image frames, straight from the provider. */
  onImagePartial?: (dataUri: string, index: number) => void,
): Promise<void> {
  const exact = exactContractFor(compatProvider(opts.apiBase), opts.model);
  if (exact?.thinking === 'reasoning-effort' && compatProvider(opts.apiBase) === 'openai') {
    const resolved = modelConfiguration('openai', opts.model, { effort: opts.reasoningEffort });
    opts = { ...opts, reasoningEffort: resolved.effort, supportsReasoning: true };
  }
  // v6.2 — one visible Send owns one action id. Recursive tool/search
  // continuations inherit it; retry attempts become sibling request rows.
  if (!opts.trace?.actionId) {
    opts = { ...opts, trace: { ...opts.trace, actionId: newActionId(opts.trace?.surface ?? compatProvider(opts.apiBase)) } };
  }
  // Applies to BOTH transports and every provider. An ATTACHED image (a user's
  // own upload, sent as an image_url part) is untouched — only base64 that has
  // leaked into prose is removed.
  messages = messages.map(m => typeof m.content === 'string'
    ? { ...m, content: stripInlineMedia(m.content) }
    : m);
  // Web search now runs through the Responses API (Agent Tools). Live Search on
  // chat/completions is retired (returns 410), so hand off before building the
  // chat-completions body.
  // Hosted tools (web search, image generation) live ONLY on the Responses API.
  // Plain chat/completions gives the model no tools at all, which is why asking
  // Grok for an image there just produced prose. xAI-only: the apiBase check
  // keeps GPT and Kimi on their own transport.
  // Some OpenAI models — the Codex line among them — are served ONLY by
  // /v1/responses and reject /v1/chat/completions outright. The Responses path
  // below already speaks that protocol; it simply was not reachable with an
  // apiBase because until now only xAI used it.
  // Responses path: xAI when any hosted tool is on; OpenAI when tools are on or
  // the model is Responses-only (Codex line). Kimi stays on chat/completions.
  const isOpenAiBase = !!opts.apiBase && (opts.apiBase === '/openai' || opts.apiBase.startsWith('/openai'));
  const isKimiBase = !!opts.apiBase && /kimi/i.test(opts.apiBase);
  /* ══ v5.2.7.2 · WHICH ENDPOINT CAN ACTUALLY SERVE THIS REQUEST ══════════════
   *
   * This decision has now produced two separate memory failures, and both were
   * the same mistake: the condition asked "did the user switch on a hosted
   * tool?" when the question is "which endpoint supports EVERYTHING this
   * request is carrying?".
   *
   *   v5.2.7.1 — client tools were dropped entirely on chat/completions.
   *   v5.2.7.2 — GPT, verbatim: "Function tools with reasoning_effort are not
   *     supported for gpt-5.6-terra in /v1/chat/completions. To use function
   *     tools, use /v1/responses or set reasoning_effort to 'none'."
   *
   * So it is a resolver over the whole configuration, and every rule is written
   * down with the reason. The order matters: a HARD requirement (only one
   * endpoint can do this) beats a preference, and an incompatibility that
   * cannot be resolved by choosing an endpoint is resolved by DROPPING THE
   * OPTION AND SAYING SO — never by sending a request we know will fail.
   *
   * Kimi's Responses endpoint is documented (2 Sep 2026) but was unwired here
   * because the transport was written when Moonshot had none. First live call
   * is the authority: try Responses when this turn needs tools+effort; if the
   * key 404s/400s, remember that and stay on completions for the rest of the
   * session so regular chat cannot fail as a result. */
  const wantsHostedTools = !!(
    opts.fileSearch || opts.attachmentSearch || opts.webSearch || opts.imageGeneration || opts.codeInterpreter || opts.xSearch
    || opts.computerUse
    // v5.3.2 — all four are Responses-only, so wanting one forces that dialect.
    || opts.toolSearch || opts.hostedShell || opts.skills || opts.applyPatch
  );
  const wantsClientTools = !!opts.appTools?.length;
  const wantsMcp = !!opts.mcpServers?.length;
  const wantsEffort = !!opts.reasoningEffort && opts.reasoningEffort !== 'none';
  const compat = compatProvider(opts.apiBase);
  const dialectHasResponses = compat === 'xai' || compat === 'openai'
    || compat === 'alibaba';
  // Kimi uses documented Chat Completions; no paid endpoint probing or dialect fallback.

  const reasons: string[] = [];
  let useResponses = compat === 'alibaba' && qwenUsesResponses(opts.model);
  if (dialectHasResponses) {
    if (isOpenAiBase && /codex/i.test(opts.model)) {
      useResponses = true; reasons.push('codex models are Responses-only');
    }
    if (wantsHostedTools && !isKimiBase) {
      useResponses = true; reasons.push('hosted tools run there');
    }
    if (isOpenAiBase && fastModeRequest('openai', opts.model, opts.speed)) {
      useResponses = true; reasons.push('fast mode is asked for there');
    }
    if (wantsMcp) {
      useResponses = true; reasons.push('remote MCP is a Responses tool block');
    }
    /* THE 5.2.7.2 RULE. Function tools live happily on either endpoint alone,
       but chat/completions refuses them ALONGSIDE a reasoning effort, and every
       reasoning-capable model in this app runs with one. Responses accepts
       both, so the tools survive and the effort survive.
       Kimi uses Chat Completions with standalone authorized function services. */
    if (wantsClientTools && (wantsEffort || opts.supportsReasoning) ) {
      useResponses = true; reasons.push('function tools with a reasoning effort');
    }
    /* v5.2.8.2 — A TURN THAT STARTED ON RESPONSES MUST FINISH THERE.
       Hop 1 can succeed (effort Off omits the field). Hop 2 was still sending
       Completions `reasoning_effort` because continueAfterBatch closed over
       mount-time Medium AND the resolver treated a tool-result request as a
       fresh Completions call. OpenAI then 400s with the exact message Ty
       photographed. previous_response_id is Responses-only; Completions cannot
       honour it. */
    if (opts.previousResponseId && opts.toolResults?.length) {
      useResponses = true; reasons.push('continuation of a Responses turn');
    }
  }

  if (useResponses) {
    opts.onMcpDebug?.({
      phase: 'tools',
      detail: `transport: /v1/responses — ${reasons.join('; ')}`,
    });
    await sendChatViaResponses(apiKey, messages, opts, onChunk, onSearching, onDone, signal, onImage, onImagePartial);
    return;
  }

  /* Staying on chat/completions. If this request carries a combination THIS
     endpoint refuses, the offending option is dropped here — visibly — rather
     than sent to be rejected. The only such combination today is the one GPT
     named above, and on a dialect with no working Responses endpoint (Kimi
     after a failed probe, or before the first try) the tools are what matter
     more than the effort. */
  if (wantsClientTools && wantsEffort && (
    isOpenAiBase && !useResponses
  )) {
    opts.onMcpDebug?.({
      phase: 'tools',
      detail: 'transport: /v1/chat/completions — reasoning effort dropped for this turn so '
        + 'function tools could be sent (this dialect cannot carry both)',
    });
    opts = { ...opts, reasoningEffort: undefined };
  }

  // Minimal, safe request body — use the standard OpenAI-compatible field name
  // (max_tokens), which is what xAI's documented examples show.
  const body: Record<string, unknown> = {
    model: opts.model,
    messages: [
      { role: 'system', content: opts.systemPrompt || 'You are a helpful assistant.' },
      ...messages,
    ],
    stream: true,
  };
  if (isOpenAiBase) Object.assign(body, openaiCacheOptions(opts.model, opts.cacheIdentity, semanticTextCharacters({system: opts.systemPrompt,tools: opts.appTools})));
  if (opts.planResponseFormat) body.response_format = opts.planResponseFormat;
  if (typeof opts.maxTokens === 'number' && opts.maxTokens > 0) {
    body.max_tokens = opts.maxTokens;
  }

  Object.assign(body, applyCompatHostedSearch(compatProvider(opts.apiBase), body, !!opts.webSearch));
  const roundsLeft = Math.max(0, opts.maxToolRounds ?? 4);
  const enabledServices = {webSearch:!!opts.webSearch,webSearchPro:!!opts.webSearchPro,urlContext:!!opts.urlContext};
  const serviceMeta = traceMeta(messages,opts,body,chatCompletionsEndpoint(opts.apiBase),'other',1);
  const serviceLimit = isKimiBase ? Math.max(0,...toolsFor('kimi',opts.model).map(t=>t.constraints?.maxCalls??0)) : 0;
  const serviceTools = isKimiBase && roundsLeft>0 && (opts.serviceToolCalls??0)<serviceLimit ? await authorizedServiceTools('kimi',opts.model,enabledServices,serviceMeta) : [];
  const withheldServices = isKimiBase ? toolsFor('kimi',opts.model).filter(t=>enabledServices[t.id as keyof typeof enabledServices] && !serviceTools.includes(t)) : [];
  const serviceNotices = opts.serviceNotices ?? new Set<string>();
  opts = { ...opts, serviceNotices };
  const serviceNotice = (event: import('../types').ChatToolEvent) => { if (!serviceNotices.has(event.id)) { serviceNotices.add(event.id); opts.onToolEvent?.(event); } };
  for(const t of withheldServices) serviceNotice({id:`withheld:${t.canonicalId}`,tool:'web_search',status:'unavailable',title:`Web withheld: ${t.label} unavailable under this turn's permissions, limits or remaining budget. No call executed.`});
  if(isKimiBase && !serviceTools.length && !withheldServices.length) {
    const userText=String(opts.newUserText??[...messages].reverse().find(m=>m.role==='user')?.content??'');
    if(/\b(search|browse|look up|fetch|web|online)\b|https?:\/\//i.test(userText))serviceNotice({id:'web-unauthorized',tool:'web_search',status:'unavailable',title:'Web available but not authorized · no search or fetch executed.'});
  }
  if(isKimiBase && !serviceTools.length && !withheldServices.length) (body.messages as unknown[]).push({role:'system',content:'Web capabilities may be available but none are authorized for this request. No Web search or fetch has occurred. If asked to browse, explain that Web permission must be enabled. Never imply that you searched.'});
  if(withheldServices.length) (body.messages as unknown[]).push({role:'system',content:`Web withheld for this request: ${withheldServices.map(t=>t.label).join(', ')}. No such search/fetch has occurred. Explain this limitation truthfully; do not imply that Web was used.`});
  if(serviceTools.length) {body.tools=serviceTools.map(serviceToolDefinition);body.tool_choice='auto';}
  const kimiCalls: Array<{ id: string; name: string; args: string }> = [];
  const assistantMessage: Record<string,unknown> = {role:'assistant',content:''};
  /* ── v5.2.3 · CLIENT TOOLS ON CHAT/COMPLETIONS (Kimi) ─────────────────────
   *
   * Until now `providerSupportsTools` returned false for Kimi, and the comment
   * said Kimi "cannot carry these tools yet". That was true of the WIRING, not
   * of the model: Moonshot speaks OpenAI-dialect function calling, issues
   * parallel calls, and scores at the top of the open-weight tool benchmarks.
   * What was missing was a loop on this side.
   *
   * The schema shape differs from the Responses path — chat/completions nests
   * everything under `function`, Responses hoists `name` and `parameters` to
   * the top level. `appTools` arrives in the Responses shape (utils/appTools.ts
   * builds one), so it is converted here rather than at the call site, for the
   * same reason wire names live in the registry: one dialect per transport,
   * decided in the transport.
   *
   * Withheld on the final round, which is what forces prose instead of another
   * request — the technique the Anthropic loop and the Roundtable retry both
   * already use. */
  /* ⚠️ v5.2.7.1 — WAS `isKimiBase && …`, AND THAT IS WHY GROK AND GPT COULD
     NOT WRITE TO MEMORY.
     This function serves xAI, OpenAI and Kimi. The Responses path above is
     taken only when HOSTED tools are wanted (or the model is codex) — so with
     web search and code execution switched off, xAI and GPT arrive HERE, and
     here client tools were offered to Kimi alone. Memory was in
     `opts.appTools`, correctly, and was then dropped on the floor.
     It presented as Grok "losing" an ability, because whether the tool existed
     depended on whether an unrelated hosted-tool toggle happened to be on: with
     web search on, the turn went via Responses and memory worked; with it off,
     the same request silently carried no tools at all. Ty toggled memory on
     before every test and was right to be certain about it.
     The loop below is OpenAI-dialect and provider-neutral — it was only ever
     the GATE that was Kimi-shaped. `isKimiBase` remains where it belongs: on
     standalone Moonshot services, which are provider-specific. */
  const offerClientTools = !!opts.appTools?.length && !!opts.onClientTool && roundsLeft > 0;
  /* ⚠️ v5.2.7.4 — WHEN TOOLS ARE ABSENT, SAY WHY.
     Kimi answered "no memory-related function definitions have been passed to
     me" and produced no manifest row, which left two possible readings — the
     model was wrong, or this gate was false — and no way to tell them apart. A
     silent false is the worst kind: it looks identical to a model that simply
     chose not to call anything. Each condition is now reported by name. */
  if (!offerClientTools) {
    opts.onMcpDebug?.({
      phase: 'tools',
      detail: 'No client tools sent — '
        + `${opts.appTools?.length ?? 0} declared`
        + `, handler ${opts.onClientTool ? 'present' : 'MISSING'}`
        + `, ${roundsLeft} round${roundsLeft === 1 ? '' : 's'} left`,
    });
  }
  if (offerClientTools) {
    const asChatTools = serializeClientToolsForChat(compatProvider(opts.apiBase), opts.appTools ?? []);
    /* Qwen's production paths share this transport. Apply the provider guard
       here—not only in buildQwenTextRequest's fixture—so malformed or empty
       function declarations cannot escape from Chat, Code, Projects or Hub. */
    body.tools = [...((body.tools as unknown[]) ?? []), ...asChatTools];
    /* v5.2.7.3 — `tool_choice: 'auto'` stated rather than left to the default.
       Kimi answered a memory request with "no memory-related function
       definitions have been passed to me" while this code was demonstrably
       building them, and a model's self-report is not evidence (C9.0ab) — but
       nor is our code, on its own. Stating the choice removes one of the two
       explanations, costs nothing, and matches what Moonshot's own K3 docs
       show. */
    body.tool_choice = 'auto';
    /* And the manifest row now fires HERE as well. It only ever existed on the
       Responses path, so a Kimi turn produced no evidence at all about what it
       was sent — the exact question we then spent a build arguing about. */
    opts.onMcpDebug?.({
      phase: 'tools',
      detail: (body.tools as Array<{ type?: string; function?: { name?: string } }>)
        .map(t => t.function?.name ? `function:${t.function.name}` : String(t.type ?? 'tool'))
        .join('  ·  '),
    });
  }

  if (opts.apiBase) {
    /* v6.8.2.1 Lane A — the output-cap FIELD comes from the one contract table (modelContract.outputCapFor), not a blanket
       rule. Before, every compat provider (Kimi, Z.ai, DeepSeek, Alibaba) was sent OpenAI's `max_completion_tokens`, which the
       contract records as `max_tokens` for them — a cap the provider may not honour while the broker reserved against it. */
    delete body.max_tokens;
    delete body.max_completion_tokens;
    if (typeof opts.maxTokens === 'number' && opts.maxTokens > 0) {
      const wire = outputCapFor(compatProvider(opts.apiBase), opts.model).wireName === 'max_completion_tokens' ? 'max_completion_tokens' : 'max_tokens';
      body[wire] = opts.maxTokens;
    }
  }
  /* ⚠️ v6.1.1 — ASK FOR USAGE ON EVERY COMPLETIONS REQUEST, NOT JUST OPENAI'S.
     `stream_options.include_usage` sat inside the `if (opts.apiBase)` branch
     above, and xAI has no apiBase (it is the default /v1). So every Grok turn
     on Chat Completions streamed without a usage frame, `missing` went true,
     and the cost came out as 0 — which is why Ty saw no spend chip and no
     token estimate for Grok in the Roundtable while the other four metered
     fine. xAI's API is OpenAI-compatible and takes this option; a provider
     that does not recognise it ignores an unknown field.
     An estimate that reads zero is worse than no estimate: the per-turn dollar
     ceiling is built on it. */
  body.stream_options = { include_usage: true };
  /* v6.8.8.12 s2B (0.1): xAI takes Priority on Chat Completions too; billed by the tier its reply names. */
  if (compat === 'xai') Object.assign(body, fastModeRequest('xai', opts.model, opts.speed)?.body);

  // Omitted entirely for 'none': sending it explicitly can itself trigger validation errors on some reasoning endpoints.
  /* v6.8.8.12 s2A (A1). Cause: xAI's models were a list kept here ('grok-4.3', 'grok-4.5', 'grok-4.6'), so Grok 4.7's effort was
     shown and chosen but never sent. What xAI takes is the capability registry's answer now (xaiEffort), as on Responses. */
  const forXai = compat === 'xai';
  const reasoningActive = forXai ? xaiEffort(opts.model, opts.reasoningEffort) !== null : !!opts.reasoningEffort
    && opts.reasoningEffort !== 'none'
    && (opts.supportsReasoning
      || (!!opts.apiBase && /^(gpt-5|o\d)/.test(opts.model))
      // v3.8: every current Kimi model takes reasoning_effort, and K3 cannot be
      // told to stop reasoning at all — 'none' is simply not in its vocabulary.
      || (!!opts.apiBase && /^kimi-/.test(opts.model)));
  if (reasoningActive) {
    /* ⚠️ v5.2.7.3 — MOONSHOT'S VOCABULARY IS NOT OPENAI'S.
       K3 thinks by default and accepts only `low`, `high` and `max` — there is
       no `medium`, no `none`, and no way to switch thinking off. This app's
       effort control offers the OpenAI rungs, so `medium` (its own default) and
       `extra` were being sent to an endpoint that does not know those words.
       Mapped rather than blocked: the user asked for a middling effort and gets
       the nearest thing Moonshot has, instead of a rejected request or a
       silently dropped setting. */
    const isKimiModel = /^kimi-/.test(opts.model);
    const effort = isKimiModel
      ? ({ low: 'low', medium: 'high', high: 'high', extra: 'max', max: 'max' } as const)[
        opts.reasoningEffort as 'low' | 'medium' | 'high' | 'extra' | 'max'] ?? 'high'
      : forXai ? xaiEffort(opts.model, opts.reasoningEffort)
        : opts.reasoningEffort === 'extra' ? 'xhigh' : opts.reasoningEffort;
    body.reasoning_effort = effort;
  }

  // temperature is omitted when reasoning is active (reasoning models reject it).
  // Web search no longer reaches this path (handled via Responses API above).
  const omitTemperature = reasoningActive;
  if (!omitTemperature) {
    body.temperature = opts.temperature;
  }

  const who = gatewayWho(opts.apiBase);
  let completionAttempt = 0;
  const baseCompletionKind: RequestKind = opts.trace?.kind ?? 'initial';
  const endpoint = chatCompletionsEndpoint(opts.apiBase);
  const res = await fetchWithGatewayRetry(
    () => {
      completionAttempt += 1;
      return inferenceFetch(
        traceMeta(messages, opts, body, endpoint, completionAttempt > 1 ? 'retry' : baseCompletionKind, completionAttempt),
        endpoint,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${apiKey}`,
          },
          body: JSON.stringify(body),
          signal,
        },
      );
    },
    {
      signal,
      onRetry: ({ status, error }) => {
        console.warn('[chat] transient gateway — retrying once', status ?? error);
      },
    },
  );
  if (!res.ok) {
    const errText = await res.text();
    console.error(`[chat] ${who} rejected request. Status:`, res.status, 'Body sent:', JSON.stringify(body), 'Response:', errText);
    const transient = isTransientGatewayError(res.status);
    let msg = transient
      ? proxyDropFinal(who, res.status)
      : `${who} rejected the request (${res.status})`;
    if (!transient) {
      try {
        const parsedErr = JSON.parse(errText) as {error?:{message?:string}; message?: string};
        msg = parsedErr.error?.message ?? parsedErr.message ?? msg;
      } catch {
        if (errText.trim()) msg = `${msg}: ${errText.slice(0, 300)}`;
      }
    }
    throw new Error(msg);
  }

  const reader = res.body?.getReader();
  if (!reader) throw new Error('No response body');
  const decoder = new TextDecoder();
  let buffer = '';
  let finalUsage: {
    prompt_tokens?: number; completion_tokens?: number;
    prompt_tokens_details?: { cached_tokens?: number; audio_tokens?: number; cache_write_tokens?: number };
    cache_write_tokens?: number; service_tier?: string;
    completion_tokens_details?: { reasoning_tokens?: number; audio_tokens?: number };
    cost_in_usd_ticks?: number; server_side_tool_usage_details?: Record<string, number>;
  } | null = null;

  /* v6.7.9.1 §0B.6 — frame accounting. A stream with no recognizable choice
     frame is not an empty answer: it is a malformed body or a contract
     violation, and is raised as a typed provider-response failure below. */
  let sseFrames = 0, malformedFrames = 0, choiceFrames = 0, excessiveToolCalls = false;
  let choiceLevelUsage = false;
  /** xAI says on the reply itself, not inside usage, which tier it ran at. */ let xaiTier: string | undefined;
  const nativeEvidenceSeen = new Set<string>();
  const nativeEvidenceId = `native-search-${crypto.randomUUID()}`;
  try {
    while (true) {
      const { done, value } = await readWithWatchdog(reader);   // v6.1.1 — a silent stream closes the turn instead of hanging it
      if(done){buffer+=decoder.decode();if(!buffer.trim())break;buffer+='\n';}
      else buffer += decoder.decode(value, { stream: true });

      const lines = buffer.split('\n');
      buffer = lines.pop() ?? '';

      for (const line of lines) {
        const trimmed = line.trim();
        if (!trimmed.startsWith('data:')) continue;
        const data = trimmed.slice(5).trim();
        if (data === '[DONE]') continue;
        sseFrames++;
        let frame: unknown;
        try { frame = JSON.parse(data); } catch { malformedFrames++; continue; }
        const nativeEvidence = compatSearchEvidence(compatProvider(opts.apiBase), frame, `${nativeEvidenceId}:${nativeEvidenceSeen.size}`);
        if (nativeEvidence) { const signature = JSON.stringify([nativeEvidence.title,nativeEvidence.links]); if (!nativeEvidenceSeen.has(signature)) { nativeEvidenceSeen.add(signature); opts.onToolEvent?.(nativeEvidence); } }
        if (Array.isArray((frame as { choices?: unknown })?.choices) && (frame as { choices: unknown[] }).choices.length) choiceFrames++;

        try {
          const parsed = frame as {
            choices?: Array<{
              delta?: { content?: string; reasoning_content?: string; tool_calls?: unknown; [key:string]:unknown };
              finish_reason?: string;
            }>;
            usage?: {
              prompt_tokens: number; completion_tokens: number;
              prompt_tokens_details?: { cached_tokens?: number; audio_tokens?: number; cache_write_tokens?: number };
    cache_write_tokens?: number; service_tier?: string;
              completion_tokens_details?: { reasoning_tokens?: number; audio_tokens?: number };
              cost_in_usd_ticks?: number; server_side_tool_usage_details?: Record<string, number>;
            };
          };

          // Capture usage when provided (usually in last chunk)
          /* v6.8.2.2 Lane C — Kimi documents usage in TWO places when streaming: the include_usage final chunk
             (`choices: []`, top-level usage WITH the cache read/write breakdown) and the end block of each choice
             (`choice.usage`, totals only). The top-level chunk wins; the per-choice totals are a documented fallback so a
             missing final chunk is not mistaken for unreported usage. Totals without a cache breakdown price every input
             token as fresh (never cheaper than the truth). */
          if (compat === 'xai' && typeof (parsed as { service_tier?: unknown }).service_tier === 'string') xaiTier = (parsed as { service_tier?: string }).service_tier;
          if (parsed.usage) finalUsage = parsed.usage;
          else if (!finalUsage && (parsed.choices?.[0] as { usage?: typeof finalUsage } | undefined)?.usage) { finalUsage = (parsed.choices![0] as { usage?: typeof finalUsage }).usage!; choiceLevelUsage = true; }

          const choice = parsed.choices?.[0];
          if (!choice) continue;
          if (choice.finish_reason) opts.onFinishReason?.(choice.finish_reason);
          for(const [key,value] of Object.entries(choice.delta ?? {})) {
            if(key==='tool_calls'||value==null)continue;
            if(typeof value==='string'&&key!=='role')assistantMessage[key]=String(assistantMessage[key]??'')+value;
            else if(Array.isArray(value))assistantMessage[key]=[...((assistantMessage[key] as unknown[])??[]),...value];
            else assistantMessage[key]=value;
          }

          /* ⚠️ v5.2.7.6 — WAS ALWAYS 'web_search'. This branch fires for ANY
             tool call on this dialect, and since 5.2.7.5 that includes memory
             and the other app tools — so Kimi announced she was searching the
             web while writing a file. Tool progress is named from the actual call.
             The name is not known until the fragments have accumulated, so the
             generic 'tool' is used and the specific name is set below once the
             call has one. */
          if (choice.delta?.tool_calls !== undefined) {
            onSearching(true, 'tool');
            // Accumulate tool calls for authorized execution and exact continuation. Moonshot
            // streams tool_calls in fragments like content, so name and
            // arguments are appended rather than assigned.
            const frags = choice.delta.tool_calls as Array<{
              index?: number; id?: string;
              function?: { name?: string; arguments?: string };
            }>;
            for (const fr of frags ?? []) {
              const i = fr.index ?? 0;
              if(!Number.isInteger(i)||i<0||i>=32){excessiveToolCalls=true;continue;}
              const cur = kimiCalls[i] ?? { id: '', name: '', args: '' };
              kimiCalls[i] = {
                id: fr.id || cur.id,
                name: fr.function?.name || cur.name,
                args: cur.args + (fr.function?.arguments ?? ''),
              };
              // Once the name has arrived, say what is actually running.
              const named = kimiCalls[i].name;
              if (named) {
                onSearching(true, serviceTools.some(t=>t.wire===named) ? 'web_search' : named);
              }
            }
          }

          const delta = choice.delta?.content;
          if (delta) {
            onSearching(false); // search done, streaming response
            onChunk(delta);
          }
        } catch { /* malformed chunk — skip */ }
      }
      if(done)break;
    }
  } catch(error) {
    /* v6.8.8.13 s2 (C2): what the provider had counted by then is priced; the rest is named as unresolved, never as $0. */
    const provider = compatProvider(opts.apiBase), seen = finalUsage;
    const counted = seen ? { inputTokens: seen.prompt_tokens ?? 0, outputTokens: seen.completion_tokens ?? 0, cachedInputTokens: seen.prompt_tokens_details?.cached_tokens ?? 0 } : null;
    const rate = opts.costPer1M === undefined ? rateOrNull(provider === 'openai' ? 'gpt' : provider, opts.model) : opts.costPer1M;
    const known = !seen ? null : provider === 'xai' && Number.isFinite(seen.cost_in_usd_ticks) ? Number(seen.cost_in_usd_ticks) / 10_000_000_000
      : frontierUsageCost(provider, opts.model, { ...counted!, cacheWriteTokens: seen.cache_write_tokens ?? 0, serviceTier: tierBilled(provider, xaiTier ?? seen.service_tier, body) }) ?? (rate ? (counted!.inputTokens / 1e6) * rate[0] + (counted!.outputTokens / 1e6) * rate[1] : null);
    const interrupted: UsageReceipt = { ...counted, confidence: 'unknown', source: known != null ? 'Stopped before the reply ended: what the provider had counted is priced, the rest is unresolved' : 'Stopped before the provider reported any usage: unresolved',
      billing: { pricingConfidence: 'unknown', reconciliationStatus: 'partial', ...(known != null ? { knownSubtotalUsd: known, modelUsd: known } : {}) } };
    settleInferenceResponse(res, interrupted, { status: signal?.aborted ? 'aborted' : 'unknown' });
    throw carryInterruptedUsage(error, [interrupted]);
  } finally {
    reader.releaseLock();
  }
  if (sseFrames > 0 && choiceFrames === 0 && !signal?.aborted) {
    const who = compatProvider(opts.apiBase);
    /* The request was dispatched and may be billed: release the reservation
       into unresolved exposure (Unknown), never leak it or call it free. */
    settleInferenceResponse(res, {
      inputTokens: finalUsage?.prompt_tokens ?? 0, outputTokens: finalUsage?.completion_tokens ?? 0,
      confidence: 'unknown' as const,
      source: 'provider answered with an unreadable or non-contract body — billing unresolved',
      pricingAsOf: '2026-09-08',
    }, { status: 'failed', note: malformedFrames > 0 ? 'malformed provider response' : 'provider response contract violation' });
    throw malformedFrames > 0
      ? new ProviderResponseError('provider-response', who, `${malformedFrames} of ${sseFrames} stream frame(s) were not valid JSON and no choice frame arrived.`)
      : new ProviderResponseError('provider-contract', who, `${sseFrames} JSON frame(s) arrived without the documented choices envelope.`);
  }

  const inputTokens = finalUsage?.prompt_tokens ?? 0;
  const outputTokens = finalUsage?.completion_tokens ?? 0;
  const cached = finalUsage?.prompt_tokens_details?.cached_tokens ?? 0;
  const cacheWriteTokens = finalUsage?.cache_write_tokens ?? finalUsage?.prompt_tokens_details?.cache_write_tokens ?? 0;
  const serviceTier = xaiTier ?? finalUsage?.service_tier;
  const audioInputTokens = finalUsage?.prompt_tokens_details?.audio_tokens ?? 0;
  const audioOutputTokens = finalUsage?.completion_tokens_details?.audio_tokens ?? 0;
  const reasoningTokens = finalUsage?.completion_tokens_details?.reasoning_tokens ?? 0;
  const missing = !finalUsage;
  const provider = compatProvider(opts.apiBase);
  const ticks = provider === 'xai' && Number.isFinite(finalUsage?.cost_in_usd_ticks)
    ? Number(finalUsage?.cost_in_usd_ticks) : null;
  const actualUsd = ticks != null ? ticks / 10_000_000_000 : null;
  const resolvedRate = opts.costPer1M === undefined
    ? rateOrNull(provider === 'openai' ? 'gpt' : provider, opts.model)
    : opts.costPer1M;
  const openaiLong = provider === 'openai' ? openaiLongPromptMultiplier(opts.model, inputTokens) : { input: 1, output: 1 };
  const xai = provider === 'xai' ? xaiLongPromptMultiplier(opts.model, inputTokens) : { input: 1, output: 1 };
  const openaiCachedRate = provider === 'openai' ? openaiCachedInputRate(opts.model) : null;
  const kimiCachedRate = provider === 'kimi' ? kimiCachedInputRate(opts.model) : null;
  const serviceFeeUsd = Math.max(0, opts.knownServiceFeeUsd ?? 0);
  const normalized = normalizedReportedUsage({
    inputTokens, cachedInputTokens: cached, audioInputTokens,
    outputTokens, audioOutputTokens, knownServiceFeesUsd: serviceFeeUsd,
  });
  const pricing = requestPricingSnapshot({
    provider, model: opts.model, textRate: resolvedRate,
    cachedTextInputRate: provider === 'openai' ? openaiCachedRate : provider === 'kimi' ? kimiCachedRate : undefined,
    inputMultiplier: openaiLong.input * xai.input, outputMultiplier: openaiLong.output * xai.output,
  });
  const breakdown = estimateNormalizedUsage(normalized, pricing, 'derived');
  /* If audio was sent but the provider omitted its modality detail, generic
     totals cannot be priced truthfully. Preserve Unknown instead of charging
     the entire prompt at the text rate. */
  const audioDetailMissing = (opts.usageEstimate?.audioInputSeconds ?? 0) > 0 && audioInputTokens === 0;
  const frontier = frontierUsageCost(provider, opts.model, { inputTokens, outputTokens, cachedInputTokens: cached, cacheWriteTokens, serviceTier });
  const nativeServices = provider === 'xai' ? xaiToolUsage((finalUsage ?? {}) as Record<string, unknown>,!!opts.executionAllowance) : { units: {}, usd: 0 };
  const modelDerived = audioDetailMissing ? null : frontier !== undefined ? frontier == null ? null : frontier + serviceFeeUsd : breakdown.usd;
  const derivedUsd = modelDerived == null || nativeServices.usd == null ? null : modelDerived + nativeServices.usd;
  const cost = actualUsd ?? derivedUsd ?? 0;
  const receipt: UsageReceipt = {
    inputTokens, cachedInputTokens: cached, cacheWriteTokens, serviceTier, outputTokens, reasoningTokens,
    textInputTokens: breakdown.textInputTokens,
    cachedTextInputTokens: breakdown.cachedTextInputTokens,
    audioInputTokens: breakdown.audioInputTokens,
    textOutputTokens: breakdown.textOutputTokens,
    audioOutputTokens: breakdown.audioOutputTokens,
    ...((opts.usageEstimate?.audioInputSeconds ?? 0) > 0 ? { audioInputSeconds: opts.usageEstimate!.audioInputSeconds } : {}),
    serviceUnits: { ...opts.knownServiceUnits, ...nativeServices.units },
    billing: { derivedUsd: derivedUsd ?? undefined, providerReportedUsd: actualUsd ?? undefined, reconciliationDeltaUsd: actualUsd != null && derivedUsd != null ? actualUsd - derivedUsd : undefined, toolUsd: nativeServices.usd ?? undefined },
    ...(actualUsd != null ? { usd: actualUsd, confidence: 'actual' as const, source: 'xAI usage.cost_in_usd_ticks' }
      : !missing && derivedUsd != null ? {
        usd: derivedUsd, confidence: 'derived' as const,
        source: `${breakdown.source}; provider totals split into text/audio detail without double-counting${serviceFeeUsd > 0 ? ' + verified hosted-service fee' : ''}${choiceLevelUsage ? '; per-choice usage totals (no cache breakdown) — all input priced as fresh' : ''}`,
      }
        : {
          confidence: 'unknown' as const,
          source: missing ? 'provider usage missing'
            : audioDetailMissing ? 'audio was sent but provider usage omitted audio-token detail; aggregate totals not mispriced as text'
            : serviceFeeUsd > 0 ? `model price unknown; known hosted-service fee $${serviceFeeUsd.toFixed(4)} is not the full request cost`
              : 'model price unknown',
        }),
    pricingAsOf: breakdown.pricingAsOf,
};
  if(provider==='kimi')receipt.billing={...receipt.billing,modelUsd:modelDerived??undefined,toolUsd:0};
  if(opts.executionAllowance && provider==='xai') {const dimensions=executionReceipt(provider,opts.model,'xai-code',{usage:finalUsage??{}});receipt.billing={...dimensions.billing,...receipt.billing,modelUsd:dimensions.billing?.modelUsd,runtimeUsd:0,services:dimensions.billing?.services};}
  const unreportedHostedSearch = (provider === 'zai' && !!opts.webSearch) || (provider === 'alibaba' && (body.enable_search === true || nativeEvidenceSeen.size > 0));
  if (opts.unknownServiceFee || unreportedHostedSearch) {receipt.usd=undefined;receipt.confidence='unknown';receipt.source=`${provider} native search fee/usage unresolved for this wire; model cost is partial`;receipt.billing={...receipt.billing,modelUsd:modelDerived??undefined,toolUsd:undefined,pricingConfidence:'unknown'};}
  settleInferenceResponse(res, receipt);
  onDone({ inputTokens, outputTokens, cost, missing: !!opts.unknownServiceFee || unreportedHostedSearch || missing || (actualUsd == null && derivedUsd == null), estimated: missing , receipt, intermediate:kimiCalls.length>0});

  // Every proposed call receives its own matching result, including refusals; mixed batches stay intact.
  if(excessiveToolCalls)throw new Error('Provider exceeded the bounded tool-call batch limit; no tools executed.');
  if (kimiCalls.length && !signal?.aborted) {
    const calls=kimiCalls.filter(Boolean);
    if(calls.some(c=>!c.id||!c.name) || new Set(calls.map(c=>c.id)).size!==calls.length)throw new Error('Malformed or duplicate tool_call_id; no tool executed.');
    if(roundsLeft<=0)throw new Error('Tool round limit reached; further execution withheld.');
    const results:Array<Record<string,unknown>>=[];
    const appNames=new Set(offerClientTools?(opts.appTools??[]).map(t=>String(t.name)):[]);
    let serviceCalls=opts.serviceToolCalls??0;
    let clientCalls=opts.clientToolCalls??0;
    for(const c of calls) {
      let out:string;
      try {
        if(isKimiBase && clientCalls++>=32)throw new Error('Tool-call allowance reached; further execution withheld');
        const parsed=JSON.parse(c.args||'{}');
        if(!parsed||typeof parsed!=='object'||Array.isArray(parsed))throw new Error('Tool arguments must be an object');
        const spec=isKimiBase ? toolsFor('kimi',opts.model).find(t=>t.wire===c.name && t.adapter) : undefined;
        if(spec) {
          const authorized=serviceTools.some(t=>t.wire===c.name)&&serviceCalls<serviceLimit;
          const result=await executeServiceTool({provider:'kimi',model:opts.model,name:c.name,callId:c.id,args:parsed,enabled:authorized?enabledServices:{},apiKey,apiBase:opts.apiBase!,meta:serviceMeta,signal});
          if(!result.reused && result.receipt) {serviceCalls++;onDone({inputTokens:0,outputTokens:0,cost:result.receipt.usd??0,missing:result.receipt.confidence==='unknown',receipt:result.receipt,intermediate:true});}
          const charge=result.receipt?.usd;
          const webTitle=`${result.outcome==='withheld'?'Web withheld':result.outcome==='success'?'Web used':result.outcome==='empty'?'Web used (empty results)':'Web outcome '+result.outcome}: ${spec.label}${charge!=null?' · $'+charge.toFixed(3):result.outcome==='unknown'?' · charge unresolved':''}${result.reused?' · reused, no new call':''}`;
          opts.onToolEvent?.({id:c.id,tool:'web_search',status:result.outcome==='success'||result.outcome==='empty'?'executed':result.outcome==='withheld'?'unavailable':'failed',title:webTitle,output:result.content});
          /* v6.8.2.2 Lane C2 — the invocation joins the SEAT'S chronological activity stream (same log memory uses), linked
             to its immutable event so the transcript shows the evidence in place, once. Never added to model context. */
          if(result.outcome!=='withheld'){let urls:string[]=[];try{const d=JSON.parse(result.content) as {search_results?:Array<{url?:string}>;url?:string};urls=(d.search_results?.map(r=>r.url??'')??[d.url??'']).filter(Boolean).slice(0,5);}catch{/* non-JSON outcome text */}
            logWork({kind:'hosted',provider:'kimi',model:opts.model,tool:'web_search',title:webTitle,detail:summarise(parsed),result:urls.length?urls.join('\n'):trimResult(result.content,200),ok:result.outcome==='success'||result.outcome==='empty',evidenceId:c.id});}
          out=result.content;
        } else if(appNames.has(c.name)) out=await opts.onClientTool!(c.name,parsed);
        else out='Tool withheld: unavailable or unauthorized. No execution occurred; do not claim Web was used.';
      }catch(e){out=`Tool refused: ${String(e)}. No successful execution established.`;}
      results.push({role:'tool',tool_call_id:c.id,name:c.name,content:out});
    }
    assistantMessage.tool_calls=calls.map(c=>({id:c.id,type:'function',function:{name:c.name,arguments:c.args}}));
    await sendChatMessage(apiKey,[...messages,assistantMessage as never,...results as never[]],{
      ...opts,maxToolRounds:roundsLeft-1,serviceToolCalls:serviceCalls,clientToolCalls:clientCalls,knownServiceFeeUsd:undefined,unknownServiceFee:undefined,knownServiceUnits:undefined,
      trace:{...opts.trace,kind:'tool-continuation'},
    },onChunk,onSearching,onDone,signal,onImage,onImagePartial);
  }

}

/**
 * v6.6.6.5 Gate C — xAI DISCOVERY. xAI previously had no discovery path at all
 * (the picker was a static list). This reads the provider's RAW model list
 * through the same proxy every xAI request uses, and records it before any
 * curation. Silent and $0: it never throws, and a missing key just yields [].
 */
/**
 * v6.6.6.6 Gate D1 — the xAI raw-catalog request, as a pure shape so the Bench
 * can assert it. `/v1/models` REQUIRES the configured xAI bearer credential;
 * v6.6.6.5 sent it unauthenticated, so production discovery never saw anything.
 */
export function xaiModelsRequest(apiKey: string): { url: string; init: RequestInit } {
  return {
    url: chatCompletionsEndpoint(undefined).replace(/\/chat\/completions$/, '/models'),
    init: { method: 'GET', headers: { Authorization: `Bearer ${apiKey}`, Accept: 'application/json' } },
  };
}

export async function discoverXaiModels(apiKey: string, fetchImpl: typeof fetch = fetch): Promise<string[]> {
  /* No credential → no request. An unauthenticated call can only fail, and
     "failed quietly" is exactly how the v6.6.6.5 path hid itself. */
  if (!apiKey?.trim()) return [];
  try {
    const { url, init } = xaiModelsRequest(apiKey.trim());
    const res = await fetchImpl(url, init);
    if (!res.ok) return [];
    const json = await res.json() as { data?: Array<{ id?: string }> };
    const ids = (json.data ?? []).map(m => m?.id).filter((x): x is string => typeof x === 'string' && !!x);
    recordRawCatalog('xai', ids);
    return ids;
  } catch { return []; }
}
