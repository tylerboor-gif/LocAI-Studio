import {ALIBABA_TEXT_CONTRACTS,ALIBABA_EVIDENCE_DATE} from '../data/alibabaContracts';
// ── pricingRegistry.ts (v6.6.6.8 PP-01/02/03) — EVERY EXACT RATE LOCAI KNOWS ──
//
// Owner rule: no empty pricing anywhere when LocAI already knows the provider
// price. Before this build exact rates lived in specialized tables (OpenAI
// audio + image token rates, xAI Imagine image/video, Qwen per-region tables…)
// that Published Pricing never consulted, so it said Unknown for prices LocAI
// was already charging against.
//
//   provider source tables (DATA, unchanged location)
//          ↓
//   exact price REGISTRY (this module — the one normalization layer)
//          ↓
//   exactPricing resolver → Published Pricing · Hub · Roundtable · Generate · Squad
//
// Records keep NATIVE billing units (text tokens, audio tokens, image tokens,
// per image by size/quality, per second by resolution). Nothing here is
// inferred by prefix or family: a record exists only when a source table holds
// an entry for that EXACT id. Frozen source rows are memoized; provider API refreshes enter this same registry with explicit provenance.

import { EXACT_MODEL_CONTRACTS } from '../data/exactModelContracts';
import { XAI_VIDEO_LITE } from '../data/xaiVideoContracts';
import { GENERATIVE_MODEL_CONTRACTS, type GenerativeModelContract } from '../data/generativeModelContracts';
import { GEMINI_TEXT_PRICING, GEMINI_IMAGE_PRICING, GEMINI_OMNI_PRICING, GEMINI_LIVE_PRICINGS, VEO_31_PRICING, VEO_MODEL_TIER } from '../data/geminiPricing';
import { OPENAI_CHAT_PRICING, OPENAI_CACHED_INPUT_PRICING, OPENAI_AUDIO_PRICING, OPENAI_IMAGE_TOKEN_RATES, OPENAI_RETIRED_CODEX_PRICING } from './openai';
import { CLAUDE_PRICING, CLAUDE_EXACT_CACHE_RATES, claudeCacheReadMultiplier } from './anthropic';
import { KIMI_PRICING, KIMI_CACHED_INPUT_PRICING, KIMI_CACHE_WRITE_PRICING, KIMI_CACHE_WRITE_SOURCE } from './kimi';
import { XAI_IMAGINE_PRICING, XAI_IMAGINE_QUALITY_ALIASES } from './costs';
import { ALIBABA_TOKYO_MEDIA_PRICING } from './alibaba';
import { KIMI_HIGHSPEED_PRICING } from './kimi';
import { CHAT_MODELS } from '../types';
import { ZAI_MEDIA_PRICING, ZAI_TEXT_PRICING } from './zai';

export type BillingUnit = 'text-tokens' | 'audio-tokens' | 'image-tokens' | 'video-tokens' | 'per-image' | 'per-second' | 'per-video';
export type PriceModality = 'text' | 'audio' | 'image' | 'video';

export interface ExactPriceRecord {
  provider: string;
  model: string;
  modality: PriceModality;
  unit: BillingUnit;
  /** USD per 1M tokens (text / audio / image-token units). */
  input?: number;
  output?: number;
  cachedInput?: number;
  cacheWrite?: number;
  /** v6.8.2.1 — 1-hour-TTL cache write where a provider prices it separately (Kimi K3). */
  cacheWrite1h?: number;
  /** Image-token models: separate text-in / image-in / image-out rates per 1M tokens. */
  imageTokens?: { textIn: number; imageIn: number; imageOut: number };
  /** Per-image or per-second prices by size / quality / resolution. */
  points?: Array<{ label: string; usd: number }>;
  /** Named rate tiers (context length, region). The headline input/output is the FIRST tier. */
  tiers?: Array<{ label: string; input: number; output: number; cachedInput?: number; cacheWrite?: number; cacheWrite1h?: number }>;
  note?: string;
  /** v6.6.6.9 reissue K — lifecycle + region provenance. */
  status?: 'active' | 'retired';
  retiredAt?: string;
  region?: string;
  checkedAt?: string;
  authority?: 'provider API' | 'provider docs';
  sourceEndpoint?: string;
  fetchedAt?: string;
  effectiveFrom?: string;
  effectiveUntil?: string;
  priceKind?: 'exact' | 'promotional' | 'regional' | 'tiered';
  accountScope?: string;
  /** Wan 3.0: billed duration = input video + generated output video. */
  inputImageCharge?:'separate'|'output-only';
  inputImageUsd?: number;
  durationBasis?: 'input+output';
  /** Where the number lives in LocAI source. */
  sourceTable: string;
  /* cachedInput may be absent: an unpublished cache rate (gemini-4-neon) stays Unknown, never invented. */
  datedPrices?: Array<{from?:string;until?:string;input:number;output:number;cachedInput?:number}>;
}

const P = (provider: string, model: string, modality: PriceModality, unit: BillingUnit, rest: Omit<ExactPriceRecord, 'provider' | 'model' | 'modality' | 'unit'>): ExactPriceRecord =>
  ({ provider, model, modality, unit, ...rest });

/** v6.8.8.5 session 4 (Gate G): one generative record as a price record, in its native unit. */
const GENERATIVE_UNIT: Record<GenerativeModelContract['pricing']['unit'], BillingUnit> = { image: 'per-image', second: 'per-second', video: 'per-video', 'image-tokens': 'image-tokens' };
export function generativePriceRecord(c: GenerativeModelContract): ExactPriceRecord {
  const p = c.pricing, unit = GENERATIVE_UNIT[p.unit], t = p.tokenRates;
  const points = p.points?.length ? p.points.map(x => ({ ...x })) : p.usd !== undefined ? [{ label: p.unit === 'video' ? 'per video' : p.unit === 'second' ? 'per second' : 'per image', usd: p.usd }] : undefined;
  return P(c.provider, c.model, c.kind, unit, {
    ...(unit === 'image-tokens' ? { input: t?.input, output: t?.output, ...(t?.input !== undefined && t.imageInput !== undefined && t.output !== undefined ? { imageTokens: { textIn: t.input, imageIn: t.imageInput, imageOut: t.output } } : {}) } : { points }),
    ...(p.inputImageUsd !== undefined ? { inputImageCharge: 'separate' as const, inputImageUsd: p.inputImageUsd } : {}),
    checkedAt: p.verifiedOn ?? c.verifiedOn, authority: 'provider docs', sourceEndpoint: p.source,
    note: [c.note, p.source, c.evidenceCommit ? `independent evidence ${c.evidenceCommit}` : ''].filter(Boolean).join(' · '),
    sourceTable: 'data/generativeModelContracts.ts',
  });
}

let memo: ExactPriceRecord[] | null = null;

/** Every exact record, built once from the source tables. First writer for an id wins (contracts first). */
export function exactPriceRecords(date = new Date().toISOString().slice(0,10)): ExactPriceRecord[] {
  if (memo) return mergeApiRecords(resolveDatedPrices(memo,date),date);
  const out: ExactPriceRecord[] = [];
  const seen = new Set<string>();
  const add = (r: ExactPriceRecord) => { const k = `${r.provider}:${r.model}:${r.unit}`; if (!seen.has(k)) { seen.add(k); out.push(r); } };



  for (const c of EXACT_MODEL_CONTRACTS) add(P(c.provider, c.model, 'text', 'text-tokens', {
    input: c.pricing.input, output: c.pricing.output, cachedInput: c.pricing.cachedInput, cacheWrite: c.pricing.cacheWrite, cacheWrite1h: c.pricing.cacheWrite1h,
    tiers: c.pricing.longContext ? [{ label: 'standard', input: c.pricing.input, output: c.pricing.output, cachedInput: c.pricing.cachedInput, cacheWrite: c.pricing.cacheWrite, cacheWrite1h: c.pricing.cacheWrite1h }, { label: `>${c.pricing.longContext.aboveInputTokens / 1000}K input`, input: c.pricing.longContext.input, output: c.pricing.longContext.output, cachedInput: c.pricing.longContext.cachedInput, cacheWrite: c.pricing.longContext.cacheWrite, cacheWrite1h: c.pricing.longContext.cacheWrite1h }] : undefined,
    ...(c.reviewInput ? { checkedAt: c.verifiedOn, authority: 'provider docs' as const, note: `≤${c.pricing.longContext!.aboveInputTokens / 1000}K total prompt: $${c.pricing.input}/$${c.pricing.output}; >threshold whole request: $${c.pricing.longContext!.input}/$${c.pricing.longContext!.output} per MTok, including cache reads/writes. 5m write $${c.pricing.cacheWrite}/$${c.pricing.longContext?.cacheWrite}, 1h $${c.pricing.cacheWrite1h}/$${c.pricing.longContext?.cacheWrite1h}, read $${c.pricing.cachedInput}/$${c.pricing.longContext?.cachedInput} per MTok; published Batch input/output discount ${(c.pricing.batch.status === 'priced' ? 1 - c.pricing.batch.multiplier : 0) * 100}%, execution not enabled. ${c.sources.find(s => s.endsWith('/pricing'))} · independently reviewed ${c.verifiedOn} · evidence ${c.reviewInput.commit}` } : {}),
    sourceTable: 'data/exactModelContracts.ts',
  }));
  /* v6.8.8.5 session 4 (Gate G): an image or video model's one record (data/generativeModelContracts.ts) is its price, read
     here before the older tables so a new generative model is priced from its record, written once. */
  for (const c of GENERATIVE_MODEL_CONTRACTS) add(generativePriceRecord(c));
  for (const g of GEMINI_TEXT_PRICING) {
    /* v6.9 s7. Cause (1 January 2027, the first day of 3.6, 3.7 and 3.8 Flash's second price period): only a model with a check date told its periods, so these three records
       kept the introductory price of 2026 for good. Every model whose price has a date tells it. */
    const r = g.periods[0].rates, dated = g.verifiedOn || g.periods.length > 1 ? { datedPrices: g.periods.map(p => ({ from: p.from, until: p.until, input: p.rates.input, output: p.rates.output, cachedInput: p.rates.cache })) } : {};
    add(P('gemini', g.model, 'text', 'text-tokens', { input: r.input, output: r.output, cachedInput: r.cache,
      tiers: g.periods.map(p => ({ label: p.until ? `through ${p.until}` : p.from ? `from ${p.from}` : 'standard', input: p.rates.input, output: p.rates.output, cachedInput: p.rates.cache })),
      ...(g.verifiedOn ? {checkedAt:g.verifiedOn,effectiveFrom:g.verifiedOn,authority:'provider docs' as const,sourceEndpoint:g.source ?? 'https://ai.google.dev/gemini-api/docs/pricing'} : {}), ...dated,
      note: g.cacheMode==='implicit-only' ? `Paid API only · implicit-cache hits only · no explicit cache storage · output includes thinking · verified ${g.verifiedOn}` : r.audioInput !== undefined && r.audioInput !== r.input ? `Audio input $${r.audioInput}/MTok.` : undefined, sourceTable: 'data/geminiPricing.ts' }));
  }
  /* v6.8.8.10 s3 (Gate A1): each Live model's paid rates by modality (gemini-live-1 adds cached input and image and video
     input). A rate a model's record does not publish is absent here, never a neighbour's. */
  const LIVE_UNIT = { text: 'text-tokens', audio: 'audio-tokens', image: 'image-tokens', video: 'video-tokens' } as const;
  for (const live of GEMINI_LIVE_PRICINGS) for (const [modality, rates] of Object.entries(live.paid) as Array<[keyof typeof LIVE_UNIT, { input: number; output?: number; cachedInput?: number }]>) add(P('gemini', live.model, modality, LIVE_UNIT[modality], {
    input: rates.input, ...(rates.output !== undefined ? { output: rates.output } : {}), ...(rates.cachedInput !== undefined ? { cachedInput: rates.cachedInput } : {}),
    checkedAt: live.asOf, authority: 'provider docs', sourceEndpoint: live.source,
    accountScope: 'Paid Live endpoint only', sourceTable: `data/geminiPricing.ts ${live.model === 'gemini-3.8-live' ? 'GEMINI_LIVE_PRICING' : 'GEMINI_LIVE_1_PRICING'}`,
    note: `Dedicated TAI Live transport; eligible Free-tier model rates are $0, subject to actual project eligibility. ${live.model === 'gemini-live-1' ? 'Implicit caching only (cached input 95% off); output includes thinking; image and video are input only. Functions only when his Tools in cloud voice sessions switch is on.' : 'Search/tools disabled.'} Usage/invoice completeness is separate from published rates.`,
  }));
  for (const img of GEMINI_IMAGE_PRICING) add(P('gemini', img.model, 'image', 'per-image', { points: Object.entries(img.standard.perImage).map(([label, usd]) => ({ label, usd })), sourceTable: 'data/geminiPricing.ts', note: img.lifecycle === 'deprecated' ? `deprecated — shuts ${img.sunsetAt}` : undefined }));
  for (const o of GEMINI_OMNI_PRICING) add(P('gemini', o.model, 'video', 'video-tokens', { input: o.inputPerM, output: o.videoOutputPerM, sourceTable: 'data/geminiPricing.ts', note: `Video output $${o.videoOutputPerM}/MTok (${o.videoTokensPerSecond720p} tokens per second of 720p ≈ $${(o.videoTokensPerSecond720p * o.videoOutputPerM / 1e6).toFixed(4)}/s); text output $${o.textOutputPerM}/MTok. No official conversion for other resolutions — settled from returned usage tokens.${o.lifecycle === 'shutdown' ? ` Shut down ${o.sunsetAt}.` : ''}` }));
  for (const [model, tier] of Object.entries(VEO_MODEL_TIER)) add(P('gemini', model, 'video', 'per-second', { points: Object.entries(VEO_31_PRICING[tier]).map(([label, usd]) => ({ label, usd })), sourceTable: 'data/geminiPricing.ts' }));

  for (const [model, [input, output]] of Object.entries(OPENAI_CHAT_PRICING)) add(P('openai', model, 'text', 'text-tokens', { input, output, cachedInput: OPENAI_CACHED_INPUT_PRICING[model], sourceTable: 'utils/openai.ts OPENAI_CHAT_PRICING' }));
  for (const [model, [input, output]] of Object.entries(OPENAI_AUDIO_PRICING)) add(P('openai', model, 'audio', 'audio-tokens', { input, output, sourceTable: 'utils/openai.ts OPENAI_AUDIO_PRICING' }));
  for (const [model, r] of Object.entries(OPENAI_IMAGE_TOKEN_RATES)) add(P('openai', model, 'image', 'image-tokens', { imageTokens: { ...r }, input: r.textIn, output: r.imageOut, sourceTable: 'utils/openai.ts OPENAI_IMAGE_TOKEN_RATES' }));

  /* v6.8.7.5 Gate 10 item 3 — a table-priced model with published cache rates carries them (write, 1-hour write, read). */
  for (const [model, [input, output]] of Object.entries(CLAUDE_PRICING)) {
    const cache = CLAUDE_EXACT_CACHE_RATES[model];
    add(P('anthropic', model, 'text', 'text-tokens', { input, output, cachedInput: cache?.cachedInput ?? Math.round(input * claudeCacheReadMultiplier(model) * 1e6) / 1e6,
      ...(cache ? { cacheWrite: cache.cacheWrite, cacheWrite1h: cache.cacheWrite1h, checkedAt: cache.asOf, authority: 'provider docs' as const, sourceEndpoint: cache.source,
        note: `5m cache write $${cache.cacheWrite}, 1h $${cache.cacheWrite1h}, read $${cache.cachedInput} per MTok · ${cache.source} · read ${cache.asOf}` } : {}),
      sourceTable: 'utils/anthropic.ts CLAUDE_PRICING' }));
  }
  /* v6.6.6.9 reissue K2 — Kimi Highspeed (official CNY row verified; USD owner-supplied). */
  add(P('kimi', KIMI_HIGHSPEED_PRICING.model, 'text', 'text-tokens', { input: KIMI_HIGHSPEED_PRICING.input, output: KIMI_HIGHSPEED_PRICING.output, cachedInput: KIMI_HIGHSPEED_PRICING.cachedInput, checkedAt: KIMI_HIGHSPEED_PRICING.officialRow.checkedAt, note: KIMI_HIGHSPEED_PRICING.usdBasis, sourceTable: `utils/kimi.ts KIMI_HIGHSPEED_PRICING (${KIMI_HIGHSPEED_PRICING.officialRow.source})` }));
  for (const [model, [input, output]] of Object.entries(KIMI_PRICING)) add(P('kimi', model, 'text', 'text-tokens', { input, output, cachedInput: KIMI_CACHED_INPUT_PRICING[model], ...(KIMI_CACHE_WRITE_PRICING[model] ? { cacheWrite: KIMI_CACHE_WRITE_PRICING[model].ttl5m, cacheWrite1h: KIMI_CACHE_WRITE_PRICING[model].ttl1h, note: `cache write 5min/1h ${KIMI_CACHE_WRITE_SOURCE.source} · checked ${KIMI_CACHE_WRITE_SOURCE.checkedAt}` } : {}), sourceTable: 'utils/kimi.ts KIMI_PRICING' }));
  for (const m of CHAT_MODELS as ReadonlyArray<{ id: string; inputPricePerM?: number; outputPricePerM?: number; cachedInputPricePerM?: number }>) {
    if (m.inputPricePerM != null && m.outputPricePerM != null) add(P('xai', m.id, 'text', 'text-tokens', { input: m.inputPricePerM, output: m.outputPricePerM, cachedInput: m.cachedInputPricePerM, sourceTable: 'types.ts CHAT_MODELS' }));
  }

  const I = XAI_IMAGINE_PRICING;
  add(P('xai', 'grok-imagine-image-2.0', 'image', 'per-image', { points: [
    { label: '1K low', usd: I.image20['1k'].low }, { label: '1K medium', usd: I.image20['1k'].medium },
    { label: '2K low', usd: I.image20['2k'].low }, { label: '2K medium', usd: I.image20['2k'].medium },
  ], note: `input image $${I.inputImage.quality20} each; auto serves low for text-to-image, medium for edits`, sourceTable: 'utils/costs.ts XAI_IMAGINE_PRICING' }));
  add(P('xai', 'grok-imagine-image', 'image', 'per-image', { points: [{ label: 'standard', usd: I.imageStandard }], note: `input image $${I.inputImage.standard} each`, sourceTable: 'utils/costs.ts XAI_IMAGINE_PRICING' }));
  add(P('xai', 'grok-imagine-image-quality', 'image', 'per-image', { points: [{ label: '1K', usd: I.imageQuality['1k'] }, { label: '2K', usd: I.imageQuality['2k'] }], note: `input image $${I.inputImage.quality20} each`, sourceTable: 'utils/costs.ts XAI_IMAGINE_PRICING' }));
  add(P('xai', 'grok-imagine-video-1.5', 'video', 'per-second', { points: Object.entries(I.video15).map(([label, usd]) => ({ label, usd })), sourceTable: 'utils/costs.ts XAI_IMAGINE_PRICING' }));
  add(P('xai', 'grok-imagine-video', 'video', 'per-second', { points: Object.entries(I.videoBase).map(([label, usd]) => ({ label, usd })), sourceTable: 'utils/costs.ts XAI_IMAGINE_PRICING' }));

  /* v6.6.6.9 WS-I — officially verified Z.ai media prices (per image / per video). */
  for (const [model, r] of Object.entries(ZAI_TEXT_PRICING.text)) add(P('zai', model, 'text', 'text-tokens', { input: r.input, output: r.output, cachedInput: r.cachedInput, checkedAt: ZAI_TEXT_PRICING.checkedAt, note: `official · checked ${ZAI_TEXT_PRICING.checkedAt}`, sourceTable: `utils/zai.ts ZAI_TEXT_PRICING (${ZAI_TEXT_PRICING.source})` }));
  for (const [model, usd] of Object.entries(ZAI_MEDIA_PRICING.images)) add(P('zai', model, 'image', 'per-image', { points: [{ label: 'any', usd }], note: `official · checked ${ZAI_MEDIA_PRICING.checkedAt}`, sourceTable: `utils/zai.ts ZAI_MEDIA_PRICING (${ZAI_MEDIA_PRICING.source})` }));
  for (const [model, usd] of Object.entries(ZAI_MEDIA_PRICING.videos)) add(P('zai', model, 'video', 'per-video', { points: [{ label: 'per video', usd }], note: `official · checked ${ZAI_MEDIA_PRICING.checkedAt}`, sourceTable: `utils/zai.ts ZAI_MEDIA_PRICING (${ZAI_MEDIA_PRICING.source})` }));
  /* v6.6.6.9 reissue K1 — Alibaba Tokyo media (separate input/output image charges; Wan input+output duration). */
  const T = ALIBABA_TOKYO_MEDIA_PRICING;
  for (const [model, r] of Object.entries(T.images)) add(P('alibaba', model, 'image', 'per-image', { points: [...Object.entries(r.input).map(([k, usd]) => ({ label: `input ${k}`, usd })), ...Object.entries(r.output).map(([k, usd]) => ({ label: `output ${k}`, usd }))], region: T.region, inputImageCharge:Object.keys(r.input).length?'separate':'output-only', checkedAt: model==='qwen-image-2.1-pro'?ALIBABA_EVIDENCE_DATE:model==='wan2.7-image'?'2026-10-05':T.checkedAt, note: `${T.region} · ${Object.keys(r.input).length?'input (reference/edit) and output images billed separately':'published output image charge; no separate input fee inferred'} · checked ${model==='qwen-image-2.1-pro'?ALIBABA_EVIDENCE_DATE:model==='wan2.7-image'?'2026-10-05':T.checkedAt}`, sourceTable: model==='wan2.7-image'?'https://www.alibabacloud.com/help/en/model-studio/wan2-7-image · Tokyo · verified 2026-10-05':`utils/alibaba.ts ALIBABA_TOKYO_MEDIA_PRICING (${T.source})` }));
  for (const [model, r] of Object.entries(T.videos)) add(P('alibaba', model, 'video', 'per-second', { points: Object.entries(r).map(([label, usd]) => ({ label, usd })), region: T.region, checkedAt: model === 'wan2.7-i2v' ? ALIBABA_EVIDENCE_DATE : model.startsWith('wan2.7-')?'2026-10-05':T.checkedAt, durationBasis: model.startsWith('wan2.7-')?undefined:'input+output', note: `${T.region} · ${model.startsWith('wan2.7-') ? 'successfully generated total output duration' : 'input video + generated output duration'} · checked ${model === 'wan2.7-i2v' ? ALIBABA_EVIDENCE_DATE : model.startsWith('wan2.7-')?'2026-10-05':T.checkedAt}`, sourceTable: ['wan2.7-t2v','wan2.7-r2v','wan2.7-videoedit'].includes(model)?`https://www.alibabacloud.com/help/en/model-studio/${model.replace('wan2.7-','wan2-7-')} · Tokyo · verified 2026-10-05`:`utils/alibaba.ts ALIBABA_TOKYO_MEDIA_PRICING (${T.source})` }));
  /* v6.6.6.9 reissue K3 — HISTORICAL (retired) Codex prices: available to Ledger/history, never active. */
  for (const [model, r] of Object.entries(OPENAI_RETIRED_CODEX_PRICING)) add(P('openai', model, 'text', 'text-tokens', { input: r.input, output: r.output, cachedInput: r.cachedInput, status: 'retired', retiredAt: r.retiredAt, note: `retired ${r.retiredAt} — historical price`, sourceTable: 'utils/openai.ts OPENAI_RETIRED_CODEX_PRICING' }));
  for(const [model,c] of Object.entries(ALIBABA_TEXT_CONTRACTS))add(P('alibaba',model,'text','text-tokens',{input:c.input,output:c.output,region:'ap-northeast-1',checkedAt:ALIBABA_EVIDENCE_DATE,effectiveFrom:ALIBABA_EVIDENCE_DATE,authority:'provider docs',sourceTable:'data/alibabaContracts.ts · owner-frozen Tokyo provider console',note:`Tokyo · exact ${model} · verified ${ALIBABA_EVIDENCE_DATE}`}));
  memo = out;
  return mergeApiRecords(resolveDatedPrices(out,date),date);
}

function resolveDatedPrices(records:ExactPriceRecord[],date:string):ExactPriceRecord[]{
  return records.flatMap(r=>{
    if(!r.datedPrices)return [r];
    if(r.effectiveFrom && date<r.effectiveFrom)return [];
    const period=r.datedPrices.find(p=>(!p.from||p.from<=date)&&(!p.until||p.until>=date));
    return period?[{...r,input:period.input,output:period.output,cachedInput:period.cachedInput}]:[];
  });
}

const norm = (p: string) => (p === 'gpt' ? 'openai' : p);

/* ── v6.6.6.8 — ALIAS PRICING IS A DELIBERATE DECISION ────────────────────────
   Two kinds of alias, decided from what the provider guarantees:
     fixed    the provider documents the alias as the SAME model and price
              (xAI returns aliases on the model object via GET /v1/models) →
              "Alias of X · uses canonical model pricing", priced from X;
     rolling  the provider repoints it to whatever model is current (Google's
              `*-latest`) → no single pricing contract → Unknown BY DESIGN,
              which is not a missing-price gap. */
export interface PricingAlias { provider: string; alias: string; target?: string; basis: 'fixed' | 'rolling'; source: string }
export const PRICING_ALIASES: readonly PricingAlias[] = [
  ...XAI_IMAGINE_QUALITY_ALIASES.map(alias => ({ provider: 'xai', alias, target: 'grok-imagine-image-quality', basis: 'fixed' as const, source: 'xAI GET /v1/models aliases (utils/costs.ts XAI_IMAGINE_QUALITY_ALIASES)' })),
];
export function pricingAlias(provider: string, model: string): PricingAlias | undefined {
  const p = norm(provider);
  const explicit = PRICING_ALIASES.find(a => a.provider === p && a.alias === model);
  if (explicit) return explicit;
  if (/-latest$/.test(model)) return { provider: p, alias: model, basis: 'rolling', source: p === 'gemini' ? 'Google routes *-latest to whichever model is currently serving' : 'rolling *-latest alias convention' };
  return undefined;
}
export function exactPriceRecord(provider: string, model: string, unit?: BillingUnit, date=new Date().toISOString().slice(0,10)): ExactPriceRecord | undefined {
  const available=exactPriceRecords(date);
  return available.find(r => r.provider === norm(provider) && r.model === model && !r.accountScope && (r.authority !== 'provider API' || (!r.region&&r.priceKind!=='tiered')) && (!unit || r.unit === unit));
}

const API_PRICE_KEY='locai:pricing:provider-api:v1';
const priceListeners=new Set<()=>void>();let apiPriceVersion=0;
export const subscribePrices=(listener:()=>void)=>{priceListeners.add(listener);return()=>{priceListeners.delete(listener);};};
export const getPriceVersion=()=>apiPriceVersion;
const validNumber=(v:unknown):number|undefined=>{if(typeof v!=='number'&&typeof v!=='string')return undefined;if(typeof v==='string'&&!v.trim())return undefined;const n=Number(v);return Number.isFinite(n)&&n>=0?n:undefined;};
const isoDate=(v:unknown)=>typeof v==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(v)&&Number.isFinite(Date.parse(v))?v:undefined;
function apiRecords():ExactPriceRecord[] {
  try {const rows:unknown=JSON.parse(localStorage.getItem(API_PRICE_KEY)??'[]');return Array.isArray(rows)?rows.filter((r):r is ExactPriceRecord=>!!r&&typeof r==='object'&&PROVIDER_PRICING_ADAPTERS.some(a=>a.provider===r.provider&&a.endpoint===r.sourceEndpoint)&&r.authority==='provider API'&&r.unit==='text-tokens'&&typeof r.model==='string'&&typeof r.input==='number'&&validNumber(r.input)!==undefined&&typeof r.output==='number'&&validNumber(r.output)!==undefined&&typeof r.fetchedAt==='string'&&Number.isFinite(Date.parse(r.fetchedAt))):[];}catch{return [];}
}
/** Scoped records remain visible as evidence; they cannot replace global rates. */
function mergeApiRecords(frozen:ExactPriceRecord[],date=new Date().toISOString().slice(0,10)):ExactPriceRecord[] {
  const applicable=apiRecords().filter(r=>r.fetchedAt!.slice(0,10)<=date).filter(r=>!r.effectiveFrom||r.effectiveFrom<=date).filter(r=>!r.effectiveUntil||r.effectiveUntil>=date);
  const scopedKey=(r:ExactPriceRecord)=>`${r.provider}:${r.model}:${r.unit}:${r.region??''}:${r.accountScope??''}`;
  const seen=new Set<string>();const latest=applicable.filter(r=>{const key=scopedKey(r);if(seen.has(key))return false;seen.add(key);return true;});
  const shared=latest.filter(r=>!r.region&&!r.accountScope&&r.priceKind!=='tiered');
  const identity=(r:ExactPriceRecord)=>`${r.provider}:${r.model}:${r.unit}`;
  return [...shared,...frozen.filter(r=>!shared.some(a=>identity(a)===identity(r))),...latest.filter(r=>r.region||r.accountScope||r.priceKind==='tiered')];
}
export function providerApiPrice(provider:string,model:string,date=new Date().toISOString().slice(0,10)):ExactPriceRecord|undefined {
  return apiRecords().find(r=>r.provider===norm(provider)&&r.model===model&&!r.region&&!r.accountScope&&r.priceKind!=='tiered'&&(!r.effectiveFrom||r.effectiveFrom<=date)&&(!r.effectiveUntil||r.effectiveUntil>=date)&&r.fetchedAt!.slice(0,10)<=date);
}
/** The supported xAI language-model endpoint publishes USD ticks per token.
 * 1 USD = 1e10 ticks (the existing xAI billing contract); ×1e6 tokens / 1e10.
 * A catalog-only /models response or another provider is never a pricing source. */
function decodeXaiTextPricing(payload:unknown,now:number):ExactPriceRecord[] {
  const provider='xai',endpoint='/v1/language-models';
  if(!payload||typeof payload!=='object')return [];
  const body=payload as Record<string,unknown>;const raw=body.models??body.data;
  if(!Array.isArray(raw))return [];
  const records:ExactPriceRecord[]=[];
  for(const item of raw) {
    if(!item||typeof item!=='object')continue;const m=item as Record<string,unknown>;
    const input=validNumber(m.prompt_text_token_price),output=validNumber(m.completion_text_token_price),cached=validNumber(m.cached_prompt_text_token_price);
    if(typeof m.id!=='string'||!m.id.trim()||m.id.length>200||input===undefined||output===undefined)continue;
    const region=typeof m.region==='string'?m.region.slice(0,100):undefined,accountScope=typeof m.account_scope==='string'?m.account_scope.slice(0,100):undefined;
    const priceKind=m.price_tiers?'tiered':region?'regional':m.promotional===true?'promotional':'exact';
    records.push(P(provider,m.id,'text','text-tokens',{input:input/10000,output:output/10000,cachedInput:cached===undefined?undefined:cached/10000,authority:'provider API',sourceEndpoint:endpoint,sourceTable:'provider API → pricingRegistry.ts → exactPricing.ts',fetchedAt:new Date(now).toISOString(),checkedAt:new Date(now).toISOString().slice(0,10),effectiveFrom:isoDate(m.effective_from),effectiveUntil:isoDate(m.effective_until),priceKind,region,accountScope,note:`${priceKind} · USD per 1M text tokens · provider API ${endpoint}${region?` · region ${region}`:''}${accountScope?' · account scoped':''}`}));
  }
  return records;
}
export interface ProviderPricingAdapter {provider:string;endpoint:string;decode:(payload:unknown,now:number)=>ExactPriceRecord[]}
/** Only proven price endpoints are registered. Raw model lists are never prices. */
export const PROVIDER_PRICING_ADAPTERS:readonly ProviderPricingAdapter[]=[{provider:'xai',endpoint:'/v1/language-models',decode:decodeXaiTextPricing}];
export function ingestProviderApiPricing(provider:string,endpoint:string,payload:unknown,now=Date.now()):number {
  const adapter=PROVIDER_PRICING_ADAPTERS.find(a=>a.provider===provider&&a.endpoint===endpoint);
  if(!adapter)return 0;const records=adapter.decode(payload,now);
  if(!records.length)return 0;
  const key=(r:ExactPriceRecord)=>`${r.provider}:${r.model}:${r.unit}:${r.region??''}:${r.accountScope??''}:${r.fetchedAt}`;
  const next=[...records,...apiRecords().filter(r=>!records.some(n=>key(n)===key(r)))].slice(0,1000),serialized=JSON.stringify(next);
  try{if(localStorage.getItem(API_PRICE_KEY)===serialized)return records.length;localStorage.setItem(API_PRICE_KEY,serialized);}catch{return 0;}
  apiPriceVersion++;priceListeners.forEach(fn=>fn());return records.length;
}

export interface MissingPrice { provider: string; model: string; modality: string; unit: string; reason: string; /** A rolling alias is Unknown BY DESIGN, not a data gap. */ category: 'missing' | 'rolling-alias-by-design' }
/**
 * PP-03 — the deterministic missing-price report. For each exact model LocAI
 * offers, report why no exact rate resolves. Never fabricates a rate.
 */
export function missingPriceReport(models: Array<{ provider: string; model: string; kinds: string[] }>, resolves: (provider: string, model: string, kind: string) => boolean): MissingPrice[] {
  const out: MissingPrice[] = [];
  for (const m of models) {
    const kind = m.kinds.find(k => k === 'image' || k === 'video') ?? (m.kinds.includes('audio') && !m.kinds.some(k => k === 'text' || k === 'code') ? 'audio' : 'text');
    if (resolves(m.provider, m.model, kind)) continue;
    const alias = pricingAlias(m.provider, m.model)?.basis === 'rolling';
    out.push({
      provider: norm(m.provider), model: m.model, modality: kind,
      category: alias ? 'rolling-alias-by-design' : 'missing',
      unit: kind === 'video' ? 'per-second' : kind === 'image' ? 'per-image / image tokens' : kind === 'audio' ? 'audio tokens' : 'text tokens',
      reason: alias ? 'Rolling alias: the provider repoints it to whichever model is current, so it has no single pricing contract. Unknown by design.' : RESEARCHED[`${norm(m.provider)}:${m.model}`] ?? 'No exact published rate for this id is stored in LocAI source; owner can supply the official console/source.',
    });
  }
  return out.sort((a, b) => `${a.provider}:${a.model}`.localeCompare(`${b.provider}:${b.model}`));
}

/* v6.6.6.9 WS-I — what build-time research against OFFICIAL sources found for
   each remaining gap (aggregator listings are never accepted as authority). */
const RESEARCHED: Record<string, string> = {
};

/* ── v6.6.6.9 reissue K1 — media cost estimators over the registry (no false zero) ── */
/** Qwen Image: input (reference/edit) images + output images, each at its size tier. */
export function estimateImageCost(provider: string, model: string, a: { size: string; inputImages: number; outputImages: number }): number | null {
  const r = exactPriceRecord(provider, model, 'per-image'); if (!r?.points) return null;
  const pt = (label: string) => r.points!.find(p => p.label === label)?.usd;
  const inp = a.inputImages && r.inputImageCharge!=='output-only' ? pt(`input ${a.size}`) : 0, out = a.outputImages ? pt(`output ${a.size}`) : 0;
  if (inp === undefined || out === undefined) return null;
  return (inp ?? 0) * a.inputImages + (out ?? 0) * a.outputImages;
}
/** Wan 3.0: (input video seconds + generated output seconds) × per-second rate at the resolution. */
export function estimateVideoCost(provider: string, model: string, a: { resolution: string; inputSeconds: number; outputSeconds: number; inputImages?: number }): number | null {
  if (model === XAI_VIDEO_LITE.model && (a.inputSeconds !== 0 || !Number.isInteger(a.outputSeconds) || a.outputSeconds < 1 || a.outputSeconds > 15 || !Number.isInteger(a.inputImages ?? 0) || (a.inputImages ?? 0) < 0 || (a.inputImages ?? 0) > 1)) return null;
  const r = exactPriceRecord(provider, model, 'per-second'); const rate = r?.points?.find(p => p.label === a.resolution)?.usd;
  if (rate === undefined) return null;
  const seconds = (r!.durationBasis === 'input+output' ? a.inputSeconds : 0) + a.outputSeconds;
  if ((a.inputImages ?? 0) > 0 && r!.inputImageUsd === undefined) return null;
  return rate * seconds + (a.inputImages ?? 0) * (r!.inputImageUsd ?? 0);
}
