/** ── generativeModelContracts.ts (v6.8.8.5 session 4, Gate G) — THE record for an image or video model ──────────────────
 * The generative twin of Gate M's records (exactModelContracts.ts, geminiArgonContract.ts). Cause: an image or video model's
 * facts were scattered (price in pricingRegistry/costs, limits in generativeCapabilities, the fields it sends only in its
 * request builder, Imagine Video Lite in its own one-off file), so the intake had nowhere to tell a builder to write one.
 * A new image or video model is written ONCE, here: its price per unit, the fields its request builder sends, its limits and
 * its request-shape test. The price registry (utils/pricingRegistry.ts), the creative price resolver (utils/exactPricing.ts),
 * the model's kind (modelLifecycleRegistry.ts modelClassFrom), the intake (utils/modelIntake.ts) and the request-shape test
 * registry (utils/modelIntegration.ts REQUEST_SHAPE_TESTS) read it.
 *
 * Only Imagine Video 1.5 Lite has moved here so far. Every other image and video model keeps its older places (the price
 * tables in utils/costs.ts, utils/openai.ts, data/geminiPricing.ts, utils/zai.ts and utils/alibaba.ts; the rosters in types.ts,
 * gemini.ts, openai.ts and providerProfiles.ts). This file stays data only (no imports).
 */

export type GenerativeKind = 'image' | 'video';
/** What one unit of price buys: one image, one second of video, one whole video, or image tokens (per 1M). */
export type GenerativePriceUnit = 'image' | 'second' | 'video' | 'image-tokens';

export interface GenerativeModelContract {
  provider: 'openai' | 'xai' | 'gemini' | 'alibaba' | 'zai';
  model: string;
  label: string;
  kind: GenerativeKind;
  /** The day the facts below were read from the sources. */
  verifiedOn: string;
  sources: readonly string[];
  pricing: {
    unit: GenerativePriceUnit;
    /** USD per unit, when the model has one price. */
    usd?: number;
    /** USD per unit by size, quality or resolution, when the price depends on it (label as the provider writes it). */
    points?: ReadonlyArray<{ label: string; usd: number }>;
    /** Image-token models: USD per 1M tokens. A rate the provider does not publish stays absent, never borrowed. */
    tokenRates?: { input?: number; imageInput?: number; output?: number };
    /** USD per input (source) image, where the provider charges it separately. */
    inputImageUsd?: number;
    /** The page the price was read from. */
    source: string;
    /** When the price itself was read, if not on `verifiedOn`. */
    verifiedOn?: string;
  };
  /** What the model's request builder sends beyond `model` and `prompt`, by the names the body uses, and the builder. A field
   *  the builder can send that is not listed here is not sent to this model. `accepts` says, in words, what a listed field
   *  takes when `limits` does not already say it. */
  wire: { builder: string; fields: readonly string[]; accepts?: Readonly<Record<string, string>> };
  limits?: { maxImages?: number; durations?: readonly number[]; resolutions?: readonly string[]; aspectRatios?: readonly string[]; sizes?: readonly string[] };
  /** The generation modes LocAI offers it in (text-to-video, image-to-video, ...), when it is limited to some. */
  modes?: readonly string[];
  /** The test that sends this id through its real request builder (read into REQUEST_SHAPE_TESTS). */
  requestShapeTest?: string;
  /** What is not known yet, in words. */
  unknowns: readonly string[];
  /** One line shown beside the model's price and picker. */
  note?: string;
  /** The commit holding the independent review, when there was one. */
  evidenceCommit?: string;
}

const range = (from: number, to: number): number[] => Array.from({ length: to - from + 1 }, (_, i) => from + i);

/* Moved from data/xaiVideoContracts.ts (the owner-authorized, independently reviewed 2026-10-12 packet); that file now
   derives XAI_VIDEO_LITE from this record. The allowed request fields are model, prompt, duration, resolution, and image
   for image-to-video (api.ts generateTextToVideo / generateVideo, checked by validateLiteBasicBody). */
export const IMAGINE_VIDEO_LITE: GenerativeModelContract = {
  provider: 'xai', model: 'grok-imagine-video-1.5-lite', label: 'Imagine Video 1.5 Lite', kind: 'video', verifiedOn: '2026-10-12',
  sources: ['https://docs.x.ai/developers/models/grok-imagine-video-1.5-lite', 'https://docs.x.ai/developers/model-capabilities/video/overview', 'https://docs.x.ai/developers/model-capabilities/video/generation'],
  pricing: {
    unit: 'second', points: [{ label: '480p', usd: 0.02 }, { label: '720p', usd: 0.03 }, { label: '1080p', usd: 0.14 }], inputImageUsd: 0.01,
    source: 'https://docs.x.ai/developers/models/grok-imagine-video-1.5-lite',
  },
  wire: { builder: 'generateTextToVideo / generateVideo (src/utils/api.ts), checked by validateLiteBasicBody (src/data/xaiVideoContracts.ts)', fields: ['duration', 'resolution', 'image'],
    accepts: { image: 'one source image, image-to-video only' } },
  limits: { durations: range(1, 15), resolutions: ['480p', '720p', '1080p'] },
  modes: ['text-to-video', 'image-to-video'],
  requestShapeTest: 'tests/provider-wire/v6834-lite-basic.ts',
  unknowns: ['account entitlement', 'provider-live billing'],
  note: 'Basic T2V/I2V only · 1–15s · 1080p upscaled from 720p · native generated audio · $0.01/input image · reviewed 2026-10-12; account entitlement and provider-live billing unverified.',
  evidenceCommit: 'ba2e6121b1e9d4c18ccd64433e65483c5780a94f',
};

/** Every image and video model written as one record. A new one is added here, once. */
export const GENERATIVE_MODEL_CONTRACTS: readonly GenerativeModelContract[] = [IMAGINE_VIDEO_LITE];

export function generativeContractFor(provider: string, model: string): GenerativeModelContract | undefined {
  const p = provider === 'gpt' ? 'openai' : provider;
  return GENERATIVE_MODEL_CONTRACTS.find(c => c.provider === p && c.model === model);
}
