import { formatUsd } from './hubCost';
import { exactLongContextMultipliers } from './exactPricing';
import type { CostEstimate, GenerationMode } from '../types';
import { XAI_VIDEO_LITE, xaiVideoModeAllowed } from '../data/xaiVideoContracts';

// docs.x.ai pricing. Re-verified 17 Aug 2026 against docs.x.ai model pages
// (grok-imagine-image, grok-imagine-image-pro) and the OpenRouter listing for
// grok-imagine-image-2.0. See LocAI_HISTORY.md §4 for the sourcing note.
//
// v4.9 — the reported "Imagine 2.0 costs less than Imagine Quality" is NOT a
// bug in these numbers: 2.0 at 1K/low really is $0.04 against the quality
// tier's flat $0.05 at 1K. 2.0 is tiered (low/medium × 1K/2K) where the quality
// tier is flat per resolution, so the two curves cross. The real defect was
// that the estimate never SAID which tier it had priced, so the crossover
// looked like an error. The label now names the tier.
//
// Prefer a slight over-estimate. Never a confident number for a model we do not
// have a price for (C7).

/* v6.6.6.8 PP-02 — xAI Imagine rates are SOURCE DATA in one exported object;
   this module's estimators and the canonical pricing registry both read it. */
export const XAI_IMAGINE_PRICING = {
  image20: { '1k': { low: 0.04, medium: 0.06 }, '2k': { low: 0.06, medium: 0.08 } } as Record<'1k' | '2k', { low: number; medium: number }>,
  imageStandard: 0.02,
  imageQuality: { '1k': 0.05, '2k': 0.07 },
  inputImage: { quality20: 0.01, standard: 0.002 },
  video15: { '480p': 0.08, '720p': 0.14, '1080p': 0.25 } as Record<string, number>,
  video15Lite: XAI_VIDEO_LITE.outputPerSecond,
  videoBase: { '480p': 0.05, '720p': 0.07, '1080p': 0.07 } as Record<string, number>,
} as const;
const IMAGE_20 = XAI_IMAGINE_PRICING.image20;
const IMAGE_STANDARD = XAI_IMAGINE_PRICING.imageStandard;

/**
 * v4.10.1 — xAI TTS, billed PER CHARACTER. Voice previews in the Reference
 * Builder are live POST /v1/tts calls, not free samples: before this build
 * every preview click was a real charge that reached no counter anywhere.
 *
 * CONTRACT CORRECTION (v6.2): the old $4.20/M launch constant survived after
 * xAI changed direct API pricing. Current first-party pricing is $15/M chars
 * (re-verified 2026-09-08). This app calls api.x.ai directly, so reseller
 * assumptions are irrelevant; current provider truth wins over the stale note.
 *
 * The ~97-character preview line works out to roughly $0.00146 a click, about
 * 687 previews per dollar. Negligible, and counted anyway: an uncounted
 * charge is the thing the spend chip exists to prevent, at any size.
 */
export const TTS_USD_PER_CHAR = 15 / 1_000_000;

export function estimateTtsCost(text: string): number {
  return text.length * TTS_USD_PER_CHAR;
}const IMAGE_QUALITY_1K = XAI_IMAGINE_PRICING.imageQuality['1k'];
const IMAGE_QUALITY_2K = XAI_IMAGINE_PRICING.imageQuality['2k'];
const INPUT_IMG_20_OR_QUALITY = XAI_IMAGINE_PRICING.inputImage.quality20;
const INPUT_IMG_STANDARD = XAI_IMAGINE_PRICING.inputImage.standard;
const VIDEO_15 = XAI_IMAGINE_PRICING.video15;
const VIDEO_BASE = XAI_IMAGINE_PRICING.videoBase;

function normalizeRes(imageRes?: string): '1k' | '2k' {
  return String(imageRes ?? '1k').toLowerCase().startsWith('2') ? '2k' : '1k';
}

/** Aliases confirmed via GET /v1/models — same engine, same price as the
 *  quality tier. Listed explicitly so a NEW model id cannot inherit this price
 *  by falling through (C10: no silent fallback to whatever branch was last). */
export const XAI_IMAGINE_QUALITY_ALIASES = ['grok-imagine-image-quality-latest', 'grok-imagine-image-quality-20260403', 'grok-imagine-image-pro'] as const;
const QUALITY_IDS = new Set([
  'grok-imagine-image-quality',
  'grok-imagine-image-quality-latest',
  'grok-imagine-image-quality-20260403',
  'grok-imagine-image-pro',
]);

interface ImagePrice { per: number; tier: string; assumed?: boolean }

function imageOutputPrice(model?: string, imageRes?: string, quality?: string, mode?: GenerationMode): ImagePrice {
  const res = normalizeRes(imageRes);
  if (model === 'grok-imagine-image-2.0') {
    const requested = String(quality ?? 'auto').toLowerCase();
    // xAI's `auto` currently resolves to low for fresh generation and medium
    // for editing. Keep the label honest about the requested policy while
    // pricing the tier the provider currently serves.
    const served: 'low' | 'medium' = requested === 'low' ? 'low'
      : requested === 'medium' ? 'medium'
        : mode === 'text-to-image' ? 'low' : 'medium';
    return { per: IMAGE_20[res][served], tier: requested === 'auto' ? `auto→${served}` : served };
  }
  if (model === 'grok-imagine-image') return { per: IMAGE_STANDARD, tier: 'standard' };
  if (QUALITY_IDS.has(String(model))) {
    return { per: res === '2k' ? IMAGE_QUALITY_2K : IMAGE_QUALITY_1K, tier: 'quality' };
  }
  // Unknown or newly released id: price it as the quality tier so the figure is
  // not silently zero, but SAY that it is an assumption rather than a quote.
  return { per: res === '2k' ? IMAGE_QUALITY_2K : IMAGE_QUALITY_1K, tier: 'quality', assumed: true };
}

function imageInputPrice(model?: string): number {
  return model === 'grok-imagine-image' ? INPUT_IMG_STANDARD : INPUT_IMG_20_OR_QUALITY;
}

function videoOutputPerSec(model?: string, resolution?: string): number {
  const res = String(resolution ?? '720p').toLowerCase();
  if (model === XAI_VIDEO_LITE.model) return XAI_VIDEO_LITE.outputPerSecond[res] ?? Number.NaN;
  if (model === 'grok-imagine-video-1.5') return VIDEO_15[res] ?? VIDEO_15['720p'];
  return VIDEO_BASE[res] ?? VIDEO_BASE['720p'];
}

/**
 * ⚠️ v5.4.1.1 — xAI BILLS A LONG PROMPT AT A HIGHER RATE, AND THIS DID NOT KNOW.
 *
 * Audit §5.3: Astra's 272k surcharge is in the OpenAI helper and xAI's ≥200k
 * doubling was in neither. Same rule, one provider done and one not — and a long
 * Roundtable is exactly where it bites, because every seat resends the
 * transcript. An estimate that under-reads is worse than none: the spend ceiling
 * is built on it.
 */
/**
 * v6.6.6.6 Gate E4/E5 — xAI long-context multipliers for input AND output.
 * The exact contract is the authority (Grok 4.7 >200K: $4/$12 — output doubles
 * too; the old family rule doubled input only). Grok models without an exact
 * contract keep the published family rule (input ×2).
 */
export function xaiLongPromptMultiplier(model: string, inputTokens: number): { input: number; output: number } {
  const exact = exactLongContextMultipliers('xai', model, inputTokens);
  if (exact) return exact;
  const isGrok = /^grok/i.test(model || '');
  return isGrok && inputTokens > 200_000 ? { input: 2, output: 1 } : { input: 1, output: 1 };
}

export function estimateCost(
  mode: GenerationMode,
  duration?: number,
  resolution?: string,
  count: number = 1,
  model?: string,
  imageRes?: string,
  quality?: string,
  inputImages?: number,
): CostEstimate {
  if (model === XAI_VIDEO_LITE.model && (!xaiVideoModeAllowed(model, mode) || !Number.isInteger(duration ?? 6) || (duration ?? 6) < 1 || (duration ?? 6) > 15)) return { low: Number.NaN, high: Number.NaN, label: 'Lite mode/duration unqualified; cost unknown' };
  const nOut = Math.max(1, count);
  const price = imageOutputPrice(model, imageRes, quality, mode);
  const perOut = price.per;
  // v4.9 — the tier is now part of the label. Without it, 2.0/low at $0.04 next
  // to quality at $0.05 reads as a pricing error rather than a tier difference.
  const resTag = (imageRes ? ` · ${String(imageRes).toUpperCase()}` : '')
    + (price.tier === 'standard' ? '' : ` · ${price.tier}`)
    + (price.assumed ? ' (assumed price)' : '');

  switch (mode) {
    case 'text-to-image': {
      const c = perOut * nOut;
      return { low: c, high: c, label: (nOut > 1 ? `for ${nOut} images` : 'per image') + resTag };
    }
    case 'image-to-image':
    case 'multi-image-edit': {
      const nIn = inputImages ?? (mode === 'multi-image-edit' ? Math.max(1, nOut) : 1);
      const c = imageInputPrice(model) * nIn + perOut * nOut;
      return {
        low: c, high: c,
        label: (nOut > 1 ? `${nIn} input + ${nOut} outputs` : 'input + output') + resTag,
      };
    }
    case 'text-to-video':
    case 'image-to-video':
    case 'video-edit':
    case 'reference-to-video': {
      const secs = duration ?? 6;
      const perSec = videoOutputPerSec(model, resolution);
      const nIn = inputImages ?? 1;
      const inCost = (mode === 'image-to-video' || mode === 'reference-to-video')
        ? (model === XAI_VIDEO_LITE.model ? XAI_VIDEO_LITE.inputImageUsd : model === 'grok-imagine-video-1.5' ? 0.01 : 0.002) * nIn
        : mode === 'video-edit' ? 0.01 * secs : 0;
      const c = perSec * secs + inCost;
      return { low: c, high: c, label: `for ${secs}s${resolution ? ` · ${resolution}` : ''}` };
    }
    case 'video-extend': {
      const extSecs = duration ?? 6;
      const perSec = videoOutputPerSec(model, resolution);
      const inputVideo = model === 'grok-imagine-video' ? 0.01 * extSecs : 0;
      const c = perSec * extSecs + inputVideo;
      return { low: c, high: c, label: `for ${extSecs}s extension` };
    }
    case 'video-capture':
    default:
      return { low: 0, high: 0, label: 'no cost' };
  }
}

/**
 * ⚠️ v5.1.7.3 — TAKES `undefined`, AND THAT IS THE FIX FOR THE xAI WHITE SCREEN.
 *
 * `HistoryEntry.estimatedCost` is OPTIONAL, because a record written before
 * that field existed simply lacks it — C6.5: fields are optional in the type
 * because they are optional in the data. `HistoryPanel` renders the archive, so
 * it is the one surface that routinely meets those older records, and it called
 * `formatCost(entry.estimatedCost)` straight. On an entry with no recorded cost
 * that reached `amount.toFixed` on `undefined` and threw.
 *
 * The history rail is shown by exactly the spaces with `showsHistoryRail`, which
 * is why the xAI space went blank while every other space opened perfectly. The
 * fault was never in the xAI pages — it was in what the xAI rail renders.
 *
 * Fixed HERE rather than at the call site, because there are many callers and
 * the next one would repeat it. An unknown cost renders as an em dash: there is
 * a real difference between "this cost nothing" and "nobody recorded what this
 * cost", and printing $0.00 for the second is exactly the confident wrong number
 * C7.3 forbids.
 */
export function formatCost(amount: number | undefined | null): string {
  if (typeof amount !== 'number' || !Number.isFinite(amount)) return '—';
  return formatUsd(amount);
}

export function getEstimatedWait(
  mode: GenerationMode,
  duration?: number,
  resolution?: string
): string {
  if (mode === 'text-to-image' || mode === 'image-to-image' || mode === 'multi-image-edit') {
    return '~10–20 seconds';
  }
  const secs = duration ?? 5;
  const resMult = resolution === '1080p' ? 1.8 : resolution === '720p' ? 1.5 : 1.0;
  return `~${Math.round(secs * 4 * resMult)}–${Math.round(secs * 8 * resMult)} seconds`;
}

/* ── v5.2.3 · xAI SERVER-SIDE TOOL INVOCATIONS ───────────────────────────────
 *
 * xAI bills hosted tools PER CALL, on top of tokens. A token-only estimate is
 * therefore not merely imprecise on an agentic run, it is structurally low: the
 * model decides how many searches to make, so the meter this app does not read
 * is the one that scales with autonomy. Ten searches in a turn is five cents
 * that never appeared anywhere.
 *
 * Re-verified against docs.x.ai, 8 Sep 2026. Remote MCP invocations are NOT
 * charged — tokens only — which is why it is absent rather than zero: absence
 * is first class in this project's registries, and a 0 here would read as
 * "priced, and free".
 */
export const XAI_TOOL_INVOCATION_USD: Record<string, number> = {
  web_search: 0.005,
  x_search: 0.005,
  code_execution: 0.005,
  // The app's internal id for the same tool — ChatToolEvent calls it this.
  code_interpreter: 0.005,
  // xAI currently aliases file_search to Collections Search, not attachments.
  file_search: 0.0025,
  collections_search: 0.0025,
  attachment_search: 0.010,
};

/** What a turn's hosted-tool calls cost, on top of its tokens. Unknown tool
 *  names contribute nothing rather than an invented price (C7.3). */
export function xaiToolInvocationCost(calls: Array<{ tool: string }>): number {
  let usd = 0;
  for (const c of calls) usd += XAI_TOOL_INVOCATION_USD[c.tool] ?? 0;
  return usd;
}
