// ── requestUsage.ts (v6.6.6.2 Gate C) — SEMANTIC BILLING UNITS ─────────────
// A transport body is not a bill. In particular, base64 is an encoding of
// media bytes, not millions of text tokens. This module is the single internal
// contract used by request reservation, Hub estimates and provider settlement.

import { OPENAI_AUDIO_PRICING } from './openai';
import { exactTextPrice } from './exactPricing';

export const REQUEST_PRICING_AS_OF = '2026-09-20';

/** Conservative internal conversion used only before the provider returns real
 *  usage. 31.25 tokens/second is a budgeting assumption, not a provider-
 *  published tokenization guarantee for this exact Chat Completions model.
 *  Provider-reported audio tokens always supersede it after settlement. */
export const AUDIO_TOKEN_CONVERSION: Record<string, { inputTokensPerSecond: number; outputTokensPerSecond?: number; source: string }> = {
  'openai:gpt-audio-1.5': {
    inputTokensPerSecond: 31.25,
    source: 'LocAI conservative GPT-Audio preflight assumption (31.25 audio tokens/second); actual provider usage supersedes it',
  },
};

export interface NormalizedRequestUsage {
  textInputTokens: number;
  cachedTextInputTokens?: number;
  audioInputTokens?: number;
  /** Preflight-only semantic duration. Converted by the dated model snapshot. */
  audioInputSeconds?: number;
  textOutputTokens: number;
  audioOutputTokens?: number;
  knownServiceFeesUsd?: number;
}

export interface RequestPricingSnapshot {
  provider: string;
  model: string;
  textInputPerMTok?: number;
  cachedTextInputPerMTok?: number;
  textOutputPerMTok?: number;
  audioInputPerMTok?: number;
  audioOutputPerMTok?: number;
  audioInputTokensPerSecond?: number;
  audioOutputTokensPerSecond?: number;
  inputMultiplier?: number;
  outputMultiplier?: number;
  asOf: string;
  source: string;
}

export interface UsageCostBreakdown {
  usd: number | null;
  textInputTokens: number;
  cachedTextInputTokens: number;
  audioInputTokens: number;
  textOutputTokens: number;
  audioOutputTokens: number;
  knownServiceFeesUsd: number;
  pricingAsOf: string;
  source: string;
  confidence: 'estimated' | 'derived' | 'unknown';
}

const finite = (n: unknown): number => typeof n === 'number' && Number.isFinite(n) ? Math.max(0, n) : 0;

/**
 * v6.6.6.5 Gate F — why an audio estimate is Unknown for a provider. Gemini's
 * official pricing page (ai.google.dev, checked 2026-09-23) publishes no
 * per-model audio-input rate or token conversion for the Gemini 3.x text
 * models LocAI uses as audio workers; the only audio conversion shown belongs
 * to a Live native-audio model and is not applied to other models.
 */
export function audioRateUnknownReason(provider: string, model?: string): string | null {
  const p = provider === 'gpt' ? 'openai' : provider;
  if (p === 'openai') return null;
  if (p === 'gemini') {
    /* v6.6.6.6 Gate F4 — the TOKEN RATE is known and in the table; only the
       preflight seconds→tokens conversion is unproven for this exact model. The
       25 tokens/s figure Google publishes belongs to the specialized
       transcription families and is NOT generalized. */
    const r = model ? exactTextPrice('gemini', model) : null;
    if (r) return `Gemini audio input is billed at ${model}'s published token rate ($${r.audioInput}/MTok), but LocAI cannot prove the seconds→tokens conversion for this exact model before the call, so the PREFLIGHT estimate is incomplete. Spend settles from the provider's reported tokens.`;
    return 'No published Gemini audio-input rate is recorded for this exact model, so the audio part stays Unknown rather than guessed.';
  }
  return `No verified audio-input rate for ${p}; the audio part stays Unknown.`;
}

export function requestPricingSnapshot(input: {
  provider: string;
  model: string;
  textRate: [number, number] | null | undefined;
  cachedTextInputRate?: number | null;
  inputMultiplier?: number;
  outputMultiplier?: number;
}): RequestPricingSnapshot {
  const provider = input.provider === 'gpt' ? 'openai' : input.provider;
  const key = `${provider}:${input.model.toLowerCase()}`;
  const gem = provider === 'gemini' ? exactTextPrice('gemini', input.model) : null;
  /* v6.6.6.6 Gate F4 — Gemini audio tokens settle at the published audio (or all-modality input) rate. */
  const audio = provider === 'openai' ? OPENAI_AUDIO_PRICING[input.model.toLowerCase()]
    : gem ? [gem.audioInput ?? gem.input, gem.output] as [number, number] : undefined;
  const conversion = AUDIO_TOKEN_CONVERSION[key];
  return {
    provider,
    model: input.model,
    textInputPerMTok: input.textRate?.[0],
    cachedTextInputPerMTok: input.cachedTextInputRate ?? input.textRate?.[0],
    textOutputPerMTok: input.textRate?.[1],
    audioInputPerMTok: audio?.[0],
    audioOutputPerMTok: audio?.[1],
    audioInputTokensPerSecond: conversion?.inputTokensPerSecond,
    audioOutputTokensPerSecond: conversion?.outputTokensPerSecond,
    inputMultiplier: input.inputMultiplier ?? 1,
    outputMultiplier: input.outputMultiplier ?? 1,
    asOf: REQUEST_PRICING_AS_OF,
    source: conversion?.source ?? `${provider} text-token pricing snapshot`,
  };
}

/** Price semantic units once. Unknown remains Unknown if any consumed modality
 *  lacks a rate/conversion; it never becomes a reassuring zero. */
export function estimateNormalizedUsage(
  usage: NormalizedRequestUsage,
  pricing: RequestPricingSnapshot,
  confidence: 'estimated' | 'derived' = 'estimated',
): UsageCostBreakdown {
  const textInputTokens = finite(usage.textInputTokens);
  const cachedTextInputTokens = Math.min(textInputTokens, finite(usage.cachedTextInputTokens));
  const freshTextInputTokens = Math.max(0, textInputTokens - cachedTextInputTokens);
  const audioInputTokens = usage.audioInputTokens == null
    ? finite(usage.audioInputSeconds) * finite(pricing.audioInputTokensPerSecond)
    : finite(usage.audioInputTokens);
  const textOutputTokens = finite(usage.textOutputTokens);
  const audioOutputTokens = finite(usage.audioOutputTokens);
  const knownServiceFeesUsd = finite(usage.knownServiceFeesUsd);

  const missing = (freshTextInputTokens > 0 && pricing.textInputPerMTok == null)
    || (cachedTextInputTokens > 0 && pricing.cachedTextInputPerMTok == null)
    || (textOutputTokens > 0 && pricing.textOutputPerMTok == null)
    || ((finite(usage.audioInputSeconds) > 0 || audioInputTokens > 0)
      && (pricing.audioInputPerMTok == null || (usage.audioInputTokens == null && pricing.audioInputTokensPerSecond == null)))
    || (audioOutputTokens > 0 && pricing.audioOutputPerMTok == null);

  const textInputUsd = ((freshTextInputTokens * (pricing.textInputPerMTok ?? 0))
    + (cachedTextInputTokens * (pricing.cachedTextInputPerMTok ?? 0))) / 1e6 * (pricing.inputMultiplier ?? 1);
  const textOutputUsd = (textOutputTokens * (pricing.textOutputPerMTok ?? 0)) / 1e6 * (pricing.outputMultiplier ?? 1);
  const audioInputUsd = (audioInputTokens * (pricing.audioInputPerMTok ?? 0)) / 1e6;
  const audioOutputUsd = (audioOutputTokens * (pricing.audioOutputPerMTok ?? 0)) / 1e6;
  const usd = missing ? null : textInputUsd + textOutputUsd + audioInputUsd + audioOutputUsd + knownServiceFeesUsd;

  return {
    usd,
    textInputTokens,
    cachedTextInputTokens,
    audioInputTokens,
    textOutputTokens,
    audioOutputTokens,
    knownServiceFeesUsd,
    pricingAsOf: pricing.asOf,
    source: pricing.source,
    confidence: usd == null ? 'unknown' : confidence,
  };
}

/** Provider totals include modality detail. Split them so audio is not also
 *  charged at the generic text rate. */
export function normalizedReportedUsage(input: {
  inputTokens?: number;
  cachedInputTokens?: number;
  audioInputTokens?: number;
  outputTokens?: number;
  audioOutputTokens?: number;
  knownServiceFeesUsd?: number;
}): NormalizedRequestUsage {
  const audioInputTokens = finite(input.audioInputTokens);
  const audioOutputTokens = finite(input.audioOutputTokens);
  const textInputTokens = Math.max(0, finite(input.inputTokens) - audioInputTokens);
  const textOutputTokens = Math.max(0, finite(input.outputTokens) - audioOutputTokens);
  return {
    textInputTokens,
    cachedTextInputTokens: Math.min(textInputTokens, finite(input.cachedInputTokens)),
    audioInputTokens,
    textOutputTokens,
    audioOutputTokens,
    knownServiceFeesUsd: finite(input.knownServiceFeesUsd),
  };
}

/** Count only billable text-like strings. Encoded media is explicitly zero
 *  text characters, whether it appears as input_audio.data or a data URI. */
export function semanticTextCharacters(value: unknown, parentKey = '', encodedMedia = false, measure: (s: string) => number = (s) => s.length): number {
  if (typeof value === 'string') {
    if ((encodedMedia && parentKey === 'data') || /^data:(?:audio|image|video)\//i.test(value)) return 0;
    return measure(value);
  }
  if (Array.isArray(value)) return value.reduce((sum, item) => sum + semanticTextCharacters(item, '', encodedMedia, measure), 0);
  if (!value || typeof value !== 'object') return 0;
  let chars = 0;
  /* v6.6.6.8 GEM-01 — a Gemini media envelope (inlineData / fileData) is media plus MIME metadata:
     none of it is billable prompt text. */
  if (parentKey === 'inlineData' || parentKey === 'inline_data' || parentKey === 'fileData' || parentKey === 'file_data') return 0;
  const mediaEnvelope = encodedMedia || parentKey === 'input_audio';
  for (const [key, item] of Object.entries(value as Record<string, unknown>)) {
    chars += semanticTextCharacters(item, key, mediaEnvelope, measure);
  }
  return chars;
}

/* ── v6.8.2.1 Lane A — ONE DECLARED TEXT-TOKEN ESTIMATOR FAMILY ──────────────────────────────────
   Before: the Roundtable composer showed ~chars/4 tokens while the broker reserved 4 × chars + 256
   ("4 bytes per code point" read as TOKENS) — a 16× divergence that turned a ~$0.09 turn into a
   $1.49 refusal. Every production tokenizer LocAI prices (byte-level BPE / SentencePiece with byte
   fallback) emits at most one token per UTF-8 byte, so the hard bound is the UTF-8 byte count of the
   semantic text actually sent. `likely` is the display estimate (~4 chars/token). Both come from the
   same walk of the same request body, so the composer and the broker can never disagree in kind. */
const utf8 = (s: string): number => { let n = 0; for (let i = 0; i < s.length; i++) { const c = s.charCodeAt(i); if (c < 0x80) n += 1; else if (c < 0x800) n += 2; else if (c >= 0xd800 && c <= 0xdbff) { n += 4; i++; } else n += 3; } return n; };
export const TEXT_TOKEN_SCHEMA_OVERHEAD = 256;
export interface TextTokenEstimate { likely: number; bound: number; basis: string }
/** The COMPLETE billable request context as serialized: every role, system/instruction field, message, tool and
 *  function schema (keys included), structured-output schema and option — minus encoded media, which the bounded
 *  path refuses separately. Per-message chat-template tokens are covered because each serialized message carries
 *  more JSON bytes ({"role":…,"content":…}) than any provider's template adds for it. */
export function billableRequestBytes(body: unknown): number {
  const MEDIA_KEYS = new Set(['inlineData', 'inline_data', 'fileData', 'file_data', 'input_audio']);
  const json = JSON.stringify(body, (key, value) => (MEDIA_KEYS.has(key) ? undefined : typeof value === 'string' && /^data:(?:audio|image|video)\//i.test(value) ? '' : value)) ?? '';
  return utf8(json);
}
export function textTokenEstimate(body: unknown): TextTokenEstimate {
  const chars = semanticTextCharacters(body);
  return { likely: Math.ceil(chars / 4) + TEXT_TOKEN_SCHEMA_OVERHEAD, bound: billableRequestBytes(body) + TEXT_TOKEN_SCHEMA_OVERHEAD,
    basis: 'likely ≈ text characters ÷ 4; hard bound = UTF-8 bytes of the whole serialized request (all messages, system, tool/function schemas; ≤ 1 token per byte) + overhead' };
}
