// ── zai.ts (v6.4.2 §27) — Z.ai / GLM CREATIVE TRANSPORTS ─────────────────────
//
// GLM-Image is SYNCHRONOUS and returns exactly one image (there is no `n`).
// Video is ASYNCHRONOUS with its own result endpoint and its own status
// vocabulary — PROCESSING / SUCCESS / FAIL, not DashScope's PENDING / RUNNING /
// SUCCEEDED. Sharing a poll helper across the two providers would have meant
// mapping one vocabulary onto the other, so each keeps its own.
//
// Control surfaces are provider-native on purpose (§12): duration here is a
// two-value enum, not xAI's 1–15s slider.

import { fetchWithGatewayRetry, isTransientGatewayError, describeProviderFailure, describeStageFailure } from './retryGateway';
import { authorizeProviderResultAsset } from './resultAssetAuthority';
import { consoleRequest, normalizeConsoleCatalog } from './providerConsole';
import { recordRawCatalog } from './modelDiscovery';

export const ZAI_BASE = '/zai/api/paas/v4';

/* v6.8.8.5 session 4 (Gate D): Z.ai's model list is read on the scheduled check, like the other providers'. Cause: no
   lister existed, so a model Z.ai added was never seen.
   UNVERIFIED ENDPOINT: nothing in the repository establishes that Z.ai answers a model list (the provider console says so).
   GET {ZAI_BASE}/models is the OpenAI-compatible convention and is assumed until a live answer is seen. A 404, 405 or 501
   is recorded as Z.ai offering no list at this address (noList), not as a failure, so the check says so plainly and the
   next run comes at the ordinary interval instead of retrying as an error. */
export const ZAI_MODELS_PATH = '/api/paas/v4/models';
export const ZAI_NO_MODEL_LIST = 'Z.ai offers no model list at this address';
export async function fetchZaiCatalog(key: string, signal?: AbortSignal): Promise<{ ids: string[]; error?: string; noList?: string }> {
  if (!key) return { ids: [], error: 'No API key saved' };
  try {
    const req = consoleRequest('zai', ZAI_MODELS_PATH, key);
    const res = await fetch(req.url, { ...req.init, signal });
    if (res.status === 404 || res.status === 405 || res.status === 501) return { ids: [], noList: `${ZAI_NO_MODEL_LIST} (HTTP ${res.status})` };
    if (!res.ok) {
      const body = await res.text().catch(() => '');
      return { ids: [], error: `${res.status} ${res.statusText}${body ? ` — ${body.slice(0, 200)}` : ''}` };
    }
    const rows = normalizeConsoleCatalog(await res.json());
    recordRawCatalog('zai', rows, { endpoint: ZAI_MODELS_PATH });
    return rows.length ? { ids: rows.map(r => r.id) } : { ids: [], error: 'Z.ai returned an empty model list' };
  } catch (e) {
    return { ids: [], error: e instanceof Error ? e.message : String(e) };
  }
}

export const GLM_IMAGE_SIZES = [
  '1280x1280', '1568x1056', '1056x1568', '1472x1088', '1088x1472', '1728x960', '960x1728',
] as const;

export const COGVIDEO_SIZES = [
  '1280x720', '720x1280', '1024x1024', '1920x1080', '1080x1920', '2048x1080', '3840x2160',
] as const;

/** CogVideoX-3 accepts 5 or 10 seconds. Nothing between, and nothing above. */
export const COGVIDEO_DURATIONS = [5, 10] as const;
export const COGVIDEO_FPS = [30, 60] as const;
export const ZAI_VIDEO_PROMPT_MAX = 512;

const headers = (key: string) => ({ 'Content-Type': 'application/json', Authorization: `Bearer ${key}` });

/* ── v6.4.3 (§8) — THE MATURE GATEWAY SEAM, NOT A SECOND ONE ─────────────────
   v6.4.2's creative transports used bare `fetch`, outside the retry policy every
   incumbent chat transport already goes through. The owner's GLM-Image smoke hit
   one HTTP 502 — the classic dropped-proxy-socket signature — and it looked like
   a schema failure because nothing retried and nothing said what had happened.

   `fetchWithGatewayRetry` is the existing policy: one retry, only on
   502/504/429/500/503 or a network throw, never on a 4xx answer. */
async function zaiFetch(
  url: string,
  init: RequestInit,
  family: string,
  signal?: AbortSignal,
): Promise<{ res: Response; retried: boolean }> {
  let retried = false;
  const res = await fetchWithGatewayRetry(
    () => fetch(url, { ...init, signal }),
    { signal, onRetry: () => { retried = true; } },
  );
  if (!res.ok && !isTransientGatewayError(res.status)) {
    // A 4xx is an answer, not a drop. Say so rather than implying a retry would help.
    void family;
  }
  return { res, retried };
}

export function zaiError(body: Record<string, unknown>, status?: number): string {
  const err = (body.error ?? {}) as Record<string, unknown>;
  const message = err.message ?? body.message;
  const code = err.code ?? body.code;
  const parts = [code ? String(code) : '', message ? String(message) : ''].filter(Boolean);
  if (parts.length) return parts.join(': ');
  return status ? `Z.ai returned HTTP ${status}.` : 'Z.ai returned an unrecognised error.';
}

export interface GlmImageOptions {
  prompt: string;
  /** 'hd' is GLM-Image's own default and takes noticeably longer than standard. */
  quality?: 'hd' | 'standard';
  size?: string;
}

/** One call, one image. Returns the temporary URL; it expires after 30 days. */
export async function glmImage(key: string, o: GlmImageOptions, signal?: AbortSignal): Promise<{ url: string; contentFilter?: unknown[] }> {
  const { res, retried } = await zaiFetch(`${ZAI_BASE}/images/generations`, {
    method: 'POST', headers: headers(key),
    body: JSON.stringify({ model: 'glm-image', prompt: o.prompt, ...(o.quality ? { quality: o.quality } : {}), ...(o.size ? { size: o.size } : {}) }),
  }, 'image generation', signal);
  const body = await res.json().catch(() => ({})) as Record<string, unknown>;
  if (!res.ok) {
    throw new Error(describeProviderFailure({
      provider: 'Z.ai', endpointFamily: 'image generation', status: res.status,
      providerRequestId: typeof body.request_id === 'string' ? body.request_id : undefined,
      retried, detail: zaiError(body, res.status),
    }));
  }
  const data = (body.data ?? []) as Array<{ url?: string }>;
  const url = data[0]?.url;
  if (!url) {
    throw new Error(describeStageFailure({
      stage: 'response parse', provider: 'Z.ai', model: 'glm-image',
      requestId: typeof body.request_id === 'string' ? body.request_id : undefined,
      generationSucceeded: true,
      detail: `The call succeeded but carried no image URL. Response carried: ${Object.keys(body).join(', ') || '(no fields)'}.`,
    }));
  }
  /* §2.2 — the SAME authority Alibaba uses. v6.4.3 trusted
     `aigc-files.bigmodel.cn` from a static list while Z.ai actually returned
     `mlfile.z.ai`, so a real image failed to archive. Provenance does not care
     which host it came from. */
  authorizeProviderResultAsset('Z.ai', url, typeof body.request_id === 'string' ? body.request_id : '');
  return { url, contentFilter: body.content_filter as unknown[] | undefined };
}

export type ZaiTaskStatus = 'PROCESSING' | 'SUCCESS' | 'FAIL';

export interface ZaiVideoOptions {
  prompt?: string;
  /** URL or data URI. One entry = image-to-video; two = first and last frame. */
  imageUrls?: string[];
  quality?: 'speed' | 'quality';
  withAudio?: boolean;
  size?: string;
  fps?: 30 | 60;
  duration?: 5 | 10;
}

/**
 * §27 — the one combination Z.ai documents as mode-restricted.
 * First/last frame guidance is accepted only at `speed` quality.
 */
export function validateZaiVideo(o: ZaiVideoOptions): string | null {
  const images = o.imageUrls ?? [];
  if (!o.prompt?.trim() && images.length === 0) return 'CogVideoX-3 needs a prompt, an image, or both.';
  if ((o.prompt ?? '').length > ZAI_VIDEO_PROMPT_MAX) return `The prompt is limited to ${ZAI_VIDEO_PROMPT_MAX} characters here.`;
  if (images.length > 2) return 'CogVideoX-3 takes at most two images — the first frame and the last.';
  if (images.length === 2 && o.quality === 'quality') {
    return 'First and last frame guidance works only at speed quality. Switch quality to speed, or supply a single image.';
  }
  if (o.duration !== undefined && !COGVIDEO_DURATIONS.includes(o.duration)) return 'CogVideoX-3 generates 5 or 10 second clips only.';
  return null;
}

/** Submit a video job. Returns the task id to poll. */
export async function submitZaiVideo(key: string, o: ZaiVideoOptions, signal?: AbortSignal): Promise<string> {
  const problem = validateZaiVideo(o);
  if (problem) throw new Error(problem);
  const body: Record<string, unknown> = { model: 'cogvideox-3' };
  if (o.prompt?.trim()) body.prompt = o.prompt.trim();
  if (o.imageUrls?.length) body.image_url = o.imageUrls;
  if (o.quality) body.quality = o.quality;
  if (o.withAudio !== undefined) body.with_audio = o.withAudio;
  if (o.size) body.size = o.size;
  if (o.fps) body.fps = o.fps;
  if (o.duration) body.duration = o.duration;
  const { res, retried } = await zaiFetch(`${ZAI_BASE}/videos/generations`, { method: 'POST', headers: headers(key), body: JSON.stringify(body) }, 'video submit', signal);
  const parsed = await res.json().catch(() => ({})) as Record<string, unknown>;
  if (!res.ok) {
    throw new Error(describeProviderFailure({
      provider: 'Z.ai', endpointFamily: 'video submit', status: res.status,
      providerRequestId: typeof parsed.request_id === 'string' ? parsed.request_id : undefined,
      retried, detail: zaiError(parsed, res.status),
    }));
  }
  const id = parsed.id;
  if (typeof id !== 'string' || !id) throw new Error('Z.ai accepted the request but returned no task id.');
  return id;
}

export interface ZaiVideoResult {
  status: ZaiTaskStatus;
  videoUrl?: string;
  coverUrl?: string;
  error?: string;
}

/** Poll a video job. Image async results come back from this same endpoint. */
export async function pollZaiTask(key: string, id: string, signal?: AbortSignal): Promise<ZaiVideoResult> {
  const { res, retried } = await zaiFetch(`${ZAI_BASE}/async-result/${encodeURIComponent(id)}`, { method: 'GET', headers: headers(key) }, 'video poll', signal);
  const body = await res.json().catch(() => ({})) as Record<string, unknown>;
  if (!res.ok) {
    return { status: 'FAIL', error: describeProviderFailure({
      provider: 'Z.ai', endpointFamily: 'video poll', status: res.status,
      providerRequestId: id, retried, detail: zaiError(body, res.status),
    }) };
  }
  const status = String(body.task_status ?? 'PROCESSING').toUpperCase() as ZaiTaskStatus;
  const results = (body.video_result ?? []) as Array<{ url?: string; cover_image_url?: string }>;
  const videoUrl = results[0]?.url;
  // Same authority for video results.
  if (videoUrl) authorizeProviderResultAsset('Z.ai', videoUrl, id);
  return {
    status,
    videoUrl,
    coverUrl: results[0]?.cover_image_url,
    error: status === 'FAIL' ? zaiError(body, res.status) : undefined,
  };
}

/** Z.ai suggests a few seconds between polls; video runs on the order of minutes. */
export const ZAI_POLL_MS = 5_000;

/** v6.4.3 (§16.2) — the single currently supported video identity, as a roster. */
export const ZAI_VIDEO_MODELS = [{ id: 'cogvideox-3', label: 'CogVideoX-3' }] as const;


/* ── v6.6.6.9 WS-I — OFFICIAL Z.ai media prices (source data) ────────────────
   Verified 2026-09-26 against Z.ai's official pricing page
   (https://docs.z.ai/guides/overview/pricing): GLM-Image is priced PER IMAGE,
   CogVideoX-3 PER VIDEO (not per second). Consumed by the pricing registry. */
/* v6.8.2 Lane J — GLM TEXT rates, now the ONE canonical authority (pricingRegistry →
   exactPricing.canonicalTextRates). Before v6.8.2 GLM-5.3-Flash's rate lived only on its
   display profile, so Roundtable/broker reported it Unknown while Squad showed a price.
   Only rows with DATED first-party provenance are promoted. GLM-5.3's profile rate had
   no recorded date/source, so it stays Unknown until re-verified first-party. */
export const ZAI_TEXT_PRICING = {
  source: 'Z.ai API console pricing (first-party) · owner-verified 2026-09-12; launch promo $0.075/$0.25 expired 2026-09-09',
  checkedAt: '2026-09-12',
  text: { 'glm-5.3-flash': { input: 0.15, cachedInput: 0.03, output: 0.50 } } as Record<string, { input: number; cachedInput?: number; output: number }>,
} as const;

export const ZAI_MEDIA_PRICING = {
  source: 'https://docs.z.ai/guides/overview/pricing',
  checkedAt: '2026-09-26',
  images: { 'glm-image': 0.015 } as Record<string, number>,
  videos: { 'cogvideox-3': 0.2 } as Record<string, number>,
} as const;
