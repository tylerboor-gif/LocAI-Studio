// ── Image capability registry (v4.2) ─────────────────────────────────────────
// The companion to videoCapabilities.ts. Same decision, same shape: one curated
// registry describing what each model actually does, rather than a bare list of
// IDs in a <select> that tells you nothing about which to pick.
//
// PROVENANCE — this matters more than the contents. Every id below was read out
// of this codebase (the model option lists in the provider pages and the keys in
// utils/costs.ts), NOT from memory. That rule exists because a model name was
// once invented from memory and shipped into a dropdown. If you add a model
// here, add it because the app already sends that string to an API, or because
// you have provider documentation open in front of you.
//
// Descriptions are editorial and safe to be wrong-ish — they help someone
// choose. Prices and waits are ESTIMATES used for a pre-flight figure only;
// where a real price is unknown the field is null and the UI says "unpriced"
// rather than printing a confident $0.00.

export type ImageProviderId = 'xai' | 'gpt' | 'gemini';

export interface ImageModel {
  /** The exact string sent to the API. */
  id: string;
  /** Human name for the chip and the menu row. */
  label: string;
  /** One line on what this model is FOR — the reason the menu exists. */
  blurb: string;
  /** Rough seconds for a single render. Display only. */
  typicalWaitSeconds: number;
  /** Rough $ per image. null = unpriced; the UI must say so, not print $0.00. */
  pricePerImage: number | null;
  /** Marks the sensible default for someone who has not chosen. */
  recommended?: boolean;
}

export interface ImageCapability {
  id: ImageProviderId;
  label: string;
  tint: string;
  models: ImageModel[];
}

export const IMAGE_PROVIDERS: ImageCapability[] = [
  {
    id: 'xai',
    label: 'xAI',
    tint: '#5E6AD2',
    models: [
      {
        id: 'grok-imagine-image-2.0',
        label: 'Imagine Image 2.0',
        blurb: 'Current default · precise detail, text and infographics · Auto/Low/Medium quality.',
        typicalWaitSeconds: 10,
        pricePerImage: 0.04,
        recommended: true,
      },
      {
        id: 'grok-imagine-image-quality',
        label: 'Imagine · Quality',
        blurb: 'Distinct older aesthetic · retires 2 Nov 2026 · still selectable until then.',
        typicalWaitSeconds: 14,
        pricePerImage: 0.05,
      },
      {
        id: 'grok-imagine-image',
        label: 'Imagine · Speed',
        blurb: 'Faster, lower detail. Good for finding a composition before committing.',
        typicalWaitSeconds: 3,
        pricePerImage: 0.02,
      },
    ],
  },
  {
    id: 'gpt',
    label: 'GPT',
    tint: '#0e9384',
    models: [
      {
        id: 'gpt-image-2',
        label: 'gpt-image-2',
        blurb: 'Current flagship. Strongest at rendering legible text inside an image.',
        typicalWaitSeconds: 12,
        pricePerImage: null,
        recommended: true,
      },
      {
        id: 'gpt-image-1.5',
        label: 'gpt-image-1.5',
        blurb: 'Cheaper than the flagship and still strong for most subjects.',
        typicalWaitSeconds: 9,
        pricePerImage: null,
      },
      {
        id: 'gpt-image-1',
        label: 'gpt-image-1',
        blurb: 'The previous generation. Kept for reproducing older results.',
        typicalWaitSeconds: 9,
        pricePerImage: null,
      },
      {
        id: 'gpt-image-1-mini',
        label: 'gpt-image-1-mini',
        blurb: 'Draft quality at a fraction of the cost. Iterate here, finish elsewhere.',
        typicalWaitSeconds: 4,
        pricePerImage: null,
      },
    ],
  },
  {
    id: 'gemini',
    label: 'Gemini',
    tint: '#3b82f6',
    models: [
      {
        id: 'gemini-3-pro-image',
        label: 'Nano Banana Pro',
        blurb: 'Best composition and text handling of the Gemini image models.',
        typicalWaitSeconds: 15,
        pricePerImage: null,
        recommended: true,
      },
      {
        id: 'gemini-3.1-flash-image',
        label: 'Flash Image',
        blurb: 'Fast and cheaper, slightly looser on fine detail.',
        typicalWaitSeconds: 5,
        pricePerImage: null,
      },
      {
        id: 'gemini-3.1-flash-lite-image',
        label: 'Flash Image Lite',
        blurb: 'Thumbnail-grade drafts. Fastest way to test a prompt shape.',
        typicalWaitSeconds: 2,
        pricePerImage: null,
      },
      {
        id: 'gemini-2.5-flash-image',
        label: 'Flash Image 2.5',
        blurb: 'Previous generation, kept for reproducing older results.',
        typicalWaitSeconds: 5,
        pricePerImage: null,
      },
    ],
  },
];

export function imageProvider(id: ImageProviderId): ImageCapability | null {
  return IMAGE_PROVIDERS.find(p => p.id === id) ?? null;
}

/** Lookup by the exact API string. Returns null for anything unregistered — a
 *  miss should be visible, not smoothed over with a plausible-looking default. */
export function imageModel(modelId: string): ImageModel | null {
  for (const p of IMAGE_PROVIDERS) {
    const m = p.models.find(x => x.id === modelId);
    if (m) return m;
  }
  return null;
}

/**
 * Pre-flight estimate for a run. Returns null when the model is unpriced, so
 * callers can print "unpriced" instead of a confident and wrong $0.00 —
 * the same contract videoCapabilities.estimateRun uses.
 */
/**
 * ⚠️ v5.3.0 — THE READER THIS FILE HAD BEEN WAITING FOR.
 *
 * This registry shipped in v4.x with the blurb, the typical wait and the price
 * of every image model, and until now NOTHING imported it — 0 of 246 files. A
 * registry with no readers is worse than none: it looks like the source of
 * truth, it drifts without anyone noticing, and the numbers the user actually
 * sees come from somewhere else.
 *
 * The right first reader is the approval card, because that is the moment a
 * spend is about to be authorised and "3 images · billed to Grok" does not tell
 * you what it costs. Returns null when the registry does not know this model —
 * the caller then keeps its existing wording rather than printing a confident
 * and wrong number, which is the contract `estimateImageRun` already keeps.
 */
export function imageRunHint(args: Record<string, unknown>): string | null {
  const id = typeof args.model === 'string' ? args.model : '';
  if (!id) return null;
  const m = imageModel(id);
  if (!m) return null;
  const count = Math.max(1, Number(args.count ?? 1) || 1);
  const { cost, seconds } = estimateImageRun(id, count);
  const price = cost === null ? 'price not published' : `~$${cost.toFixed(3)}`;
  return `${count} image${count === 1 ? '' : 's'} · ${m.label} · ~${Math.round(seconds)}s · ${price}`;
}

export function estimateImageRun(modelId: string, count: number): { cost: number | null; seconds: number } {
  const m = imageModel(modelId);
  if (!m) return { cost: null, seconds: 0 };
  return {
    cost: m.pricePerImage === null ? null : m.pricePerImage * count,
    seconds: m.typicalWaitSeconds * Math.max(1, count),
  };
}


/** v6.3 — xAI's current image ratio vocabulary. One shared list prevents T2I,
 * I2I and Multi from drifting again. Older engines may reject newer ratios;
 * the UI filters those through xaiImageRatiosFor(). */
export const XAI_IMAGE_ASPECT_OPTIONS = [
  { value: 'auto', label: 'Auto' },
  { value: '1:1', label: '1:1 · Square' },
  { value: '16:9', label: '16:9 · Widescreen' },
  { value: '9:16', label: '9:16 · Portrait' },
  { value: '4:3', label: '4:3 · Classic' },
  { value: '3:4', label: '3:4 · Tall' },
  { value: '3:2', label: '3:2 · Photo' },
  { value: '2:3', label: '2:3 · Portrait photo' },
  { value: '2:1', label: '2:1 · Banner' },
  { value: '1:2', label: '1:2 · Tall banner' },
  { value: '19.5:9', label: '19.5:9 · Phone wide', modern: true },
  { value: '9:19.5', label: '9:19.5 · Phone tall', modern: true },
  { value: '20:9', label: '20:9 · Ultrawide', modern: true },
  { value: '9:20', label: '9:20 · Ultratall', modern: true },
  { value: '21:9', label: '21:9 · Cinematic', modern: true },
  { value: '5:2', label: '5:2 · Wide banner', modern: true },
] as const;

export function xaiImageRatiosFor(model: string) {
  // Current docs guarantee the expanded set on Image 2.0. Do not silently
  // push newer ratios through the older engines just because the field name is
  // shared — those paths are intentionally conservative.
  return model === 'grok-imagine-image-2.0'
    ? XAI_IMAGE_ASPECT_OPTIONS
    : XAI_IMAGE_ASPECT_OPTIONS.filter(x => !('modern' in x && x.modern));
}

export function xaiImageMaxSources(model: string): number {
  return model === 'grok-imagine-image-2.0' ? 5 : 3;
}
