import { GEMINI_DECISION_RECORD, geminiExact } from '../data/geminiArgonContract';
import { fastOnlyRecordFor } from '../data/fastModeRecords';
import { deepSeekPricingFor, resolveTimeTier, tierFor } from './modelProfile';
import {alibabaExactTextRate,alibabaPricingScope} from '../data/alibabaContracts';
// ── exactPricing.ts (v6.6.6.6 Gates E5/F) — ONE AUTHORITY FOR EXACT-MODEL RATES ──
//
// Data lives in `data/exactModelContracts.ts` (frontier contracts) and
// `data/geminiPricing.ts` (Google's published table). Neither answers
// questions. THIS module is the only resolver: tiers, dated periods, modes,
// combinations and creative billing units are all decided here.
//
// Before v6.6.6.6 an exact model's price lived in the exact contract AND in a
// per-provider table AND in a family rule (OpenAI ">272K = 2×/1.5×", xAI ">200K =
// 2× input only"). The xAI rule under-billed Grok 4.7 long-context OUTPUT
// ($6 instead of $12). Every consumer now asks this module first; family rules
// remain only for models with no exact contract.
//
// Rules, all from the contract, none inferred:
//   · tier — above `aboveInputTokens` the whole request is long-context
//     (≤ threshold is standard; the boundary token count itself is standard);
//   · fast — multiplier form (×applicable tier) or explicit rates with the
//     contract's cache modifiers stacked on the fast input rate;
//   · batch — multiplier on the columns the contract lists; other columns are
//     Unknown in batch, not assumed;
//   · combinations — a mode pair the provider does not document (Fast+Batch,
//     Fast+long-context where not stated) is REFUSED with a reason.

import { exactContractFor, type ExactModelContract } from '../data/exactModelContracts';
import { generativeContractFor } from '../data/generativeModelContracts';
import { exactPriceRecord, exactPriceRecords, pricingAlias, providerApiPrice } from './pricingRegistry';
import { bindGeminiProfilePricing } from '../data/geminiProfiles';
import {
  GEMINI_LIVE_PRICING, GEMINI_LIVE_1_PRICING, GEMINI_TEXT_PRICING, GEMINI_IMAGE_PRICING, VEO_31_PRICING, VEO_MODEL_TIER, type GeminiTextRates, type GeminiTextPricing, GEMINI_OMNI_PRICING } from '../data/geminiPricing';

/** Published Live disclosure metadata resolves here; consumers never import the provider table.
 * Monetary rates continue through the canonical registry, with no new billing authority. */
/** v6.8.8.10 s4 (0.3): `model` picks that Live model's own record (its source and the date its rates were verified), so a
 *  Gemini Live 1 session's consent and receipt carry 2026-12-16, not 3.8 Live's 2026-10-14. No model: 3.8 Live, as before. */
export function geminiLiveTerms(tier: 'free' | 'paid', model?: string) {
  const r = model === GEMINI_LIVE_1_PRICING.model ? GEMINI_LIVE_1_PRICING : GEMINI_LIVE_PRICING;
  return {
    privacy: tier === 'free' ? r.freePrivacy : r.paidPrivacy,
    source: r.source,
    asOf: r.asOf,
  } as const;
}

export interface PricingMode { fast?: boolean; batch?: boolean; flex?: boolean }
export interface ResolvedRates {
  input: number;
  output: number;
  cachedInput?: number;
  cacheWrite?: number;
  cacheWrite1h?: number;
  tier: 'standard' | 'long-context';
  mode: 'standard' | 'fast' | 'batch' | 'flex';
}
export type RateResolution = { ok: true; rates: ResolvedRates; contract: ExactModelContract } | { ok: false; reason: string; contract: ExactModelContract };

const ratio = (num: number | undefined, den: number) => (num === undefined ? undefined : num / den);

export function exactRates(provider: string, model: string, inputTokens: number, mode: PricingMode = {}, date?:string): RateResolution | null {
  const c = exactContractFor(provider, model);
  if (!c) return null;
  if (mode.flex) {
    if (c.pricing.batch.status !== 'priced' || !c.pricing.batch.flex || mode.fast || mode.batch) return { ok: false, contract: c, reason: `Flex or its requested combination is not documented for ${c.label}.` };
    const result = exactRates(provider, model, inputTokens, { batch: true });
    return result?.ok ? { ...result, rates: { ...result.rates, mode: 'flex' } } : result;
  }
  const p = c.pricing;
  const api=providerApiPrice(provider,model,date);
  // An API base rate does not establish new processing-mode or long-context tiers.
  if(api&&!mode.fast&&!mode.batch&&!mode.flex&&(!p.longContext||inputTokens<=p.longContext.aboveInputTokens))return {ok:true,contract:c,rates:{input:api.input!,output:api.output!,cachedInput:api.cachedInput,tier:'standard',mode:'standard'}};
  const long = !!p.longContext && inputTokens > p.longContext.aboveInputTokens;
  const tier: ResolvedRates['tier'] = long ? 'long-context' : 'standard';
  let r: ResolvedRates = long
    ? { input: p.longContext!.input, output: p.longContext!.output, cachedInput: p.longContext!.cachedInput, cacheWrite: p.longContext!.cacheWrite, cacheWrite1h: p.longContext!.cacheWrite1h, tier, mode: 'standard' }
    : { input: p.input, output: p.output, cachedInput: p.cachedInput, cacheWrite: p.cacheWrite, cacheWrite1h: p.cacheWrite1h, tier, mode: 'standard' };

  if (mode.fast && mode.batch && p.combinations.fastBatch !== 'supported') {
    return { ok: false, contract: c, reason: `Fast Mode + Batch is ${p.combinations.fastBatch.replace('-', ' ')} for ${c.label}; LocAI does not infer a rate.` };
  }
  if (mode.fast) {
    const f = p.fastMode;
    if (f.status === 'unsupported' || f.status === 'unknown') return { ok: false, contract: c, reason: `Fast Mode is ${f.status} for ${c.label}: ${f.reason}` };
    if (long && p.combinations.fastLongContext !== 'supported') {
      return { ok: false, contract: c, reason: `Fast Mode on a long-context request is ${p.combinations.fastLongContext.replace('-', ' ')} for ${c.label}; LocAI does not infer a rate.` };
    }
    if ('multiplier' in f) {
      const m = f.multiplier;
      r = { ...r, input: r.input * m, output: r.output * m, cachedInput: r.cachedInput && r.cachedInput * m, cacheWrite: r.cacheWrite && r.cacheWrite * m, cacheWrite1h: r.cacheWrite1h && r.cacheWrite1h * m, mode: 'fast' };
    } else {
      /* Explicit fast rates; the contract's prompt-cache modifiers STACK on the
         fast input rate (same ratio to input as on standard). */
      const cacheStacks = f.stacksWith.includes('prompt-cache');
      r = {
        input: f.input, output: f.output, tier, mode: 'fast',
        cachedInput: cacheStacks ? mult(f.input, ratio(p.cachedInput, p.input)) : undefined,
        cacheWrite: cacheStacks ? mult(f.input, ratio(p.cacheWrite, p.input)) : undefined,
        cacheWrite1h: cacheStacks ? mult(f.input, ratio(p.cacheWrite1h, p.input)) : undefined,
      };
    }
  }
  if (mode.batch) {
    const b = p.batch;
    if (b.status !== 'priced') return { ok: false, contract: c, reason: `Batch is unknown for ${c.label}: ${b.reason}` };
    const col = <K extends keyof ResolvedRates>(k: K & ('input' | 'output' | 'cachedInput' | 'cacheWrite')) =>
      /* v6.8.8.5 session 4 (Gate P): rounded to a millionth of a dollar per MTok (Grok 4.7's 6 × 0.8 read $4.800000000000001). */
      b.appliesTo.includes(k) && r[k] !== undefined ? Math.round((r[k] as number) * b.multiplier * 1e6) / 1e6 : undefined;
    /* v6.8.3.2 Gate B — a priced Batch row that does not cover BOTH input and output is malformed for a quote:
       return an explicit reason instead of letting a non-null assertion turn into NaN. */
    const bi = col('input'), bo = col('output');
    if (bi === undefined || bo === undefined || !Number.isFinite(b.multiplier)) return { ok: false, contract: c, reason: `Batch pricing for ${c.label} does not cover input and output; LocAI does not infer a rate.` };
    r = { input: bi, output: bo, cachedInput: col('cachedInput'), cacheWrite: col('cacheWrite'), tier, mode: 'batch' };
  }
  return { ok: true, rates: r, contract: c };
}
function mult(a: number, b: number | undefined): number | undefined { return b === undefined ? undefined : Math.round(a * b * 1e6) / 1e6; }

/** Long-context multipliers (applied to the standard table rate) from the exact contract, or null when none exists. */
export function exactLongContextMultipliers(provider: string, model: string, inputTokens: number): { input: number; output: number } | null {
  const c = exactContractFor(provider, model);
  if (!c) return null;
  const lc = c.pricing.longContext;
  if (!lc || inputTokens <= lc.aboveInputTokens) return { input: 1, output: 1 };
  return { input: lc.input / c.pricing.input, output: lc.output / c.pricing.output };
}

/** Cost of one request in USD from exact rates. */
export function exactCostUsd(r: ResolvedRates, u: { inputTokens: number; outputTokens: number; cachedInputTokens?: number; cacheWriteTokens?: number; cacheWrite1hTokens?: number }): number {
  const cached = u.cachedInputTokens ?? 0, w5 = u.cacheWriteTokens ?? 0, w1 = u.cacheWrite1hTokens ?? 0;
  const fresh = Math.max(0, u.inputTokens - cached - w5 - w1);
  return (fresh * r.input + cached * (r.cachedInput ?? r.input) + w5 * (r.cacheWrite ?? r.input) + w1 * (r.cacheWrite1h ?? r.cacheWrite ?? r.input) + u.outputTokens * r.output) / 1_000_000;
}


// ── Gemini (v6.6.6.6 Gate F) ────────────────────────────────────────────────

export const todayIso = (now = Date.now()) => new Date(now).toISOString().slice(0, 10);

export function geminiTextPricing(model: string): GeminiTextPricing | undefined {
  return GEMINI_TEXT_PRICING.find(p => p.model === model);
}

/**
 * The Gemini rates in force on `date` (YYYY-MM-DD, UTC). Periods are inclusive:
 * a rate `until: '2026-12-31'` applies all of Dec 31; `from: '2027-01-01'`
 * applies from the first instant of Jan 1. Above a long-context threshold the
 * whole request takes the long-context rates (≤ threshold is standard).
 */
export function exactGeminiTextRates(model: string, date: string, inputTokens = 0): (GeminiTextRates & { tier: 'standard' | 'long-context'; period: string }) | null {
  const p = geminiTextPricing(model);
  if (!p) return null;
  if (p.verifiedOn && date < p.verifiedOn) return null; // no retroactive pricing evidence for newly reviewed models
  const period = p.periods.find(x => (!x.from || date >= x.from) && (!x.until || date <= x.until));
  if (!period) return null;
  const label = period.until ? `through ${period.until}` : period.from ? `from ${period.from}` : 'standard';
  if (p.longContext && inputTokens > p.longContext.aboveInputTokens) {
    return { ...period.rates, ...p.longContext.rates, tier: 'long-context', period: label };
  }
  return { ...period.rates, tier: 'standard', period: label };
}

/**
 * The one text-rate question every table consumer asks: an exact [input,
 * output] rate for this exact id on this date, or null. Frontier contracts and
 * Google's table are both answered here; family/prefix fallbacks are NOT (they
 * stay in `pricing.ts` and are labelled as derived there).
 */
export function exactTextPrice(provider: string, model: string, opts: { date?: string; inputTokens?: number } = {}): { input: number; output: number; cachedInput?: number; cacheWrite?: number; cacheWrite1h?: number; audioInput?: number; source: 'exact-contract' | 'gemini-table' | 'registry' | 'provider-api'; sourceTable?: string; note?: string } | null {
  const p = provider === 'gpt' ? 'openai' : provider;
  if(p==='alibaba'){const scoped=providerApiPrice(p,model,opts.date);if(scoped&&scoped.region===alibabaPricingScope())return {input:scoped.input!,output:scoped.output!,cachedInput:scoped.cachedInput,source:'provider-api'};const exact=alibabaExactTextRate(model,alibabaPricingScope(),opts.date??todayIso());return exact?{...exact,source:'registry'}:null;}
  const api=providerApiPrice(p,model,opts.date);
  const contract=exactContractFor(p,model);
  if(api&&(!contract?.pricing.longContext||(opts.inputTokens??0)<=contract.pricing.longContext.aboveInputTokens))return {input:api.input!,output:api.output!,cachedInput:api.cachedInput,source:'provider-api',sourceTable:api.sourceTable,note:api.note};
  const c = exactRates(p, model, opts.inputTokens ?? 0,{},opts.date);
  if (c?.ok) return { input: c.rates.input, output: c.rates.output, cachedInput: c.rates.cachedInput, source: 'exact-contract', ...(c.contract.reviewInput ? { cacheWrite: c.rates.cacheWrite, cacheWrite1h: c.rates.cacheWrite1h, sourceTable: 'data/exactModelContracts.ts', note: exactPriceRecord(p, model, 'text-tokens')?.note } : {}) };
  if (p === 'gemini') {
    const date = opts.date ?? todayIso();
    const g = exactGeminiTextRates(model, date, opts.inputTokens ?? 0);
    if (!g) return null;
    const table = geminiTextPricing(model)!;
    const next = table.periods.find(x => x.from && x.from > date);
    const note = [g.audioInput !== undefined && g.audioInput !== g.input ? `Audio input $${g.audioInput}/MTok.` : '',
      next ? `Introductory rate ${g.period}; $${next.rates.input}/$${next.rates.output} from ${next.from}.` : '',
      table.longContext ? `Above ${table.longContext.aboveInputTokens / 1000}K input: $${table.longContext.rates.input}/$${table.longContext.rates.output}.` : '',
      table.cacheMode === 'implicit-only' ? `Paid API only; implicit-cache hits only, no explicit cache storage. Thinking tokens are included in output. Verified ${table.verifiedOn}.` : '',
      /* gemini-4-neon — a row priced from a non-Google page names that page and its date; an unpublished cache rate is said, not invented. */
      table.source ? `Source ${table.source}, verified ${table.verifiedOn}.${g.cache === undefined ? ' Cached-input rate not published (Unknown).' : ''}` : ''].filter(Boolean).join(' ') || undefined;
    return { input: g.input, output: g.output, cachedInput: g.cache, audioInput: g.audioInput ?? g.input, source: 'gemini-table', note };
  }
  /* v6.7.9.1 reissue §2 — DeepSeek's provider-confirmed time-tiered table is the
     existing authority (modelProfile). Admission/bounds use the PEAK tier so a
     reservation can never under-reserve; settlement prices the actual tier. */
  if (p === 'deepseek') {
    const t = deepSeekPricingFor(model);
    const peak = t?.peak;
    if (peak?.inputPerMTok !== undefined && peak.outputPerMTok !== undefined) return { input: peak.inputPerMTok, output: peak.outputPerMTok, cachedInput: peak.cachedInputPerMTok, source: 'registry', note: 'DeepSeek peak-tier rate (conservative admission bound, DeepSeek Models & Pricing 2026-09-12); settlement uses the actual time tier (deepSeekSettlementPrice).' };
  }
  /* v6.6.6.8 PP-01/02 — every other exact text rate LocAI stores (provider
     tables, region tables) through the ONE registry. Exact ids only. */
  const r = exactPriceRecord(p, model, 'text-tokens',opts.date);
  /* v6.6.6.9 reissue K3 — a RETIRED model's historical price is never an active rate. */
  /* v6.8.2.1 corrective-2 — documented registry cache-write rates flow through to canonical rates (Kimi K3). */
  if (r && r.status !== 'retired' && r.input !== undefined && r.output !== undefined) return { input: r.input, output: r.output, cachedInput: r.cachedInput, ...(r.cacheWrite !== undefined ? { cacheWrite: r.cacheWrite } : {}), ...(r.cacheWrite1h !== undefined ? { cacheWrite1h: r.cacheWrite1h } : {}), source: 'registry', sourceTable: r.sourceTable, note: r.note };
  return null;
}

/**
 * v6.6.6.6 Gate F2/F3/G3 — creative models in THEIR OWN billing units
 * (per image by resolution, per second of video by resolution). Never
 * converted into a text-token rate.
 */
export interface CreativePrice {
  status: 'exact' | 'unknown';
  unit: 'per image' | 'per second of video' | 'per video' | 'audio tokens' | 'video tokens' | 'image tokens' | 'unknown';
  /** Resolution → USD, in the unit above. */
  points: Array<{ label: string; usd: number }>;
  unsupported?: string[];
  lifecycle?: 'deprecated';
  note?: string;
}
/** The canonical image price row for a model id. Exact id, or the same id without Google's `-preview` suffix (Google's naming
 *  for the pre-GA build of the same model). An id with NO such row — e.g. `nano-banana-pro-preview`, which third-party catalogs
 *  label "Nano Banana Pro" but Google does not document as priced identically — is UNKNOWN, never a neighbour's price. */
export function geminiImagePriceRow(model: string) {
  const id = (model || '').toLowerCase();
  return GEMINI_IMAGE_PRICING.find(r => r.model === id) ?? GEMINI_IMAGE_PRICING.find(r => r.model === id.replace(/-preview$/, ''));
}
export function geminiOmniPricingRow(model: string) { return GEMINI_OMNI_PRICING.find(r => r.model === (model || '').toLowerCase()); }

export function geminiVeoModelTier(model:string) { return VEO_MODEL_TIER[model]; }

export function exactCreativePrice(provider: string, model: string): CreativePrice {
  /* v6.8.8.5 session 4 (Gate G): a model with a generative record (data/generativeModelContracts.ts) is priced from it, through
     the registry below; Google's older image and Veo tables are read only for models without one. */
  if (provider === 'gemini' && !generativeContractFor(provider, model)) {
    const img = GEMINI_IMAGE_PRICING.find(p => p.model === model);
    if (img) return {
      status: 'exact', unit: 'per image', points: Object.entries(img.standard.perImage).map(([label, usd]) => ({ label, usd })),
      lifecycle: img.lifecycle === 'deprecated' ? 'deprecated' : undefined,
      note: [img.standard.imageOutput ? `image output $${img.standard.imageOutput}/MTok` : '', img.standard.textOutput ? `text+thinking $${img.standard.textOutput}/MTok` : '', `input $${img.standard.input}/MTok`,
        img.batch ? `batch ${Object.entries(img.batch.perImage).map(([k, v]) => `${k} $${v}`).join(', ')}` : '',
        img.sunsetAt ? `deprecated — shuts ${img.sunsetAt}; migrate to ${img.replacement}` : ''].filter(Boolean).join(' · '),
    };
    const tier = VEO_MODEL_TIER[model];
    if (tier) {
      const t = VEO_31_PRICING[tier];
      return { status: 'exact', unit: 'per second of video', points: Object.entries(t).map(([label, usd]) => ({ label, usd })),
        unsupported: ['720p', '1080p', '4K'].filter(r => !(r in t)), note: `Veo 3.1 ${tier}, with audio` };
    }
  }
  /* v6.6.6.8 — a FIXED alias uses its canonical target's price, labelled as such. */
  const alias = pricingAlias(provider, model);
  if (alias?.basis === 'fixed' && alias.target && alias.target !== model) {
    const t = exactCreativePrice(provider, alias.target);
    if (t.status === 'exact') return { ...t, note: `Alias of ${alias.target} · uses canonical model pricing${t.note ? ` · ${t.note}` : ''}` };
  }
  if (alias?.basis === 'rolling') return { status: 'unknown', unit: 'unknown', points: [], note: 'Rolling alias — the provider repoints it to whichever model is current, so there is no single pricing contract. Unknown by design.' };
  /* v6.6.6.8 PP-01/02 — every other exact creative/audio rate, in its NATIVE unit. */
  const reg = exactPriceRecords().filter(r => r.provider === (provider === 'gpt' ? 'openai' : provider) && r.model === model && r.unit !== 'text-tokens')[0];
  if (reg) {
    if (reg.unit === 'per-image' || reg.unit === 'per-second' || reg.unit === 'per-video') return { status: 'exact', unit: reg.unit === 'per-image' ? 'per image' : reg.unit === 'per-video' ? 'per video' : 'per second of video', points: reg.points ?? [], note: [reg.note, `source: ${reg.sourceTable}`].filter(Boolean).join(' · ') };
    if (reg.unit === 'image-tokens' && reg.imageTokens) return { status: 'exact', unit: 'image tokens', points: [{ label: 'text in /MTok', usd: reg.imageTokens.textIn }, { label: 'image in /MTok', usd: reg.imageTokens.imageIn }, { label: 'image out /MTok', usd: reg.imageTokens.imageOut }], note: `billed by tokens · source: ${reg.sourceTable}` };
    /* Gate G: a record that publishes only some token rates shows those; a missing one is not filled from another. */
    if (reg.unit === 'image-tokens' && (reg.input !== undefined || reg.output !== undefined)) return { status: 'exact', unit: 'image tokens', points: [...(reg.input !== undefined ? [{ label: 'input /MTok', usd: reg.input }] : []), ...(reg.output !== undefined ? [{ label: 'image out /MTok', usd: reg.output }] : [])], note: [reg.note, `billed by tokens · source: ${reg.sourceTable}`].filter(Boolean).join(' · ') };
    if (reg.unit === 'video-tokens') return { status: 'exact', unit: 'video tokens', points: [{ label: 'input /MTok', usd: reg.input! }, { label: 'video out /MTok', usd: reg.output! }], note: reg.note };
    if (reg.unit === 'audio-tokens') return { status: 'exact', unit: 'audio tokens', points: [{ label: 'audio in /MTok', usd: reg.input! }, { label: 'audio out /MTok', usd: reg.output! }], note: `source: ${reg.sourceTable}` };
  }
  return { status: 'unknown', unit: 'unknown', points: [], note: 'Unknown · exact official rate not currently stored in LocAI.' };
}

/* v6.7 — curated Gemini profiles read their displayed price THROUGH this resolver (never a second table). */
bindGeminiProfilePricing(id => {
  const p = exactTextPrice('gemini', id);
  return p
    ? { basis: 'tokens', inputPerMTok: p.input, outputPerMTok: p.output, ...(p.cachedInput !== undefined ? { cachedInputPerMTok: p.cachedInput } : {}), note: p.note ?? 'Display snapshot of the exact dated rate (utils/exactPricing).' }
    : undefined;
});

/** All money-sensitive consumers share this exact identity/rate resolution.
 * No family fallback: registry/table/contract entries are exact IDs only. */
export function canonicalTextRates(provider: string, model: string, inputTokens=0, mode:PricingMode={}) {
  const p=provider==='gpt'?'openai':provider==='claude'?'anthropic':provider;
  const alias=pricingAlias(p,model);const id=alias?.basis==='fixed'&&alias.target?alias.target:model;
  const exact=exactRates(p,id,inputTokens,mode);
  if(exact) return exact.ok?{provider:p,model:id,rates:exact.rates,authority:'exact-contract'}:null;
  /* v6.8.8.12 s2A (A2): a fast request of a model without a full record (Claude Opus 5, Mythos 5.2), and Gemini's Priority. */
  if(mode.fast&&!mode.batch&&!mode.flex){
    const f=fastOnlyRecordFor(p,id);
    if(f)return{provider:p,model:id,rates:{input:f.input,output:f.output,cacheWrite:f.input*1.25,cacheWrite1h:f.input*2,tier:'standard' as const,mode:'fast' as const},authority:'exact-contract'};
    const m=p==='gemini'?geminiExact(id)?.priority?.multiplier:undefined,base=m?exactTextPrice(p,id,{inputTokens}):null;
    if(m&&base)return{provider:p,model:id,rates:{input:mult(base.input,m)!,output:mult(base.output,m)!,cachedInput:mult(m,base.cachedInput),tier:'standard' as const,mode:'fast' as const},authority:base.source};
  }
  if(mode.fast||mode.batch||mode.flex)return null;
  const plain=exactTextPrice(p,id,{inputTokens});
  return plain?{provider:p,model:id,rates:{...plain,tier:p==='gemini' ? (exactGeminiTextRates(id,new Date().toISOString().slice(0,10),inputTokens)?.tier ?? 'standard') : 'standard',mode:'standard' as const},authority:plain.source}:null;
}

/* ── v6.8.2 Lane E — SERVICE / ENDPOINT-SPECIFIC TEXT PRICING ─────────────────
   `canonicalTextRates` answers "what does this MODEL cost on its normal text
   service" (Responses/Chat). Some services bill the same model differently —
   OpenAI `/v1/decisions` bills input only. Those prices live on the exact
   contract under `endpointPricing[service]` and are resolved ONLY here, by an
   explicit service id. There is no fallback in either direction: a service with
   no endpoint price is null (Unknown), never the generic model rate, and the
   generic resolver never sees an endpoint price. */
export interface EndpointRates {
  provider: string; model: string; service: import('../data/exactModelContracts').EndpointServiceId; endpoint: string; label: string;
  rates: ResolvedRates;
  billable: ReadonlyArray<'input' | 'cachedInput' | 'cacheWrite' | 'output'>;
  longContextInputMultiplier: number;
  regionalAdjustmentsMayApply: boolean;
  authority: 'exact-contract:endpoint';
  source: string; asOf: string; note: string;
}
export function canonicalEndpointRates(provider: string, model: string, service: import('../data/exactModelContracts').EndpointServiceId, inputTokens = 0): EndpointRates | null {
  /* v6.8.8.12 s2A (B1): Google's Decisions model has a record of its own (one flat rate). */
  if (provider === 'gemini' && model === GEMINI_DECISION_RECORD.id && service === 'decisions') {
    const g = GEMINI_DECISION_RECORD.decisions;
    return { provider, model, service, endpoint: g.endpoint, label: g.label, rates: { input: g.input, output: g.output, cachedInput: g.cachedInput, cacheWrite: g.cacheWrite, tier: 'standard', mode: 'standard' },
      billable: g.billable, longContextInputMultiplier: 1, regionalAdjustmentsMayApply: g.regionalAdjustmentsMayApply, authority: 'exact-contract:endpoint', source: g.source, asOf: g.effectiveDate, note: g.note };
  }
  const c = exactContractFor(provider, model);
  const e = c?.endpointPricing?.[service];
  if (!c || !e) return null;
  const lc = c.pricing.longContext;
  const m = e.longContextInputApplies && lc && inputTokens > lc.aboveInputTokens ? lc.input / c.pricing.input : 1;
  return {
    provider: c.provider, model: c.model, service, endpoint: e.endpoint, label: e.label,
    /* v6.8.2 — the documented >threshold multiplier scales ONLY the billable input dimension. Output and cache
       dimensions are the endpoint's own documented values; normal-model output/cache pricing is never inherited. */
    rates: { input: e.billable.includes('input') ? e.input * m : e.input, output: e.output, cachedInput: e.cachedInput, cacheWrite: e.cacheWrite, tier: m === 1 ? 'standard' : 'long-context', mode: 'standard' },
    billable: e.billable, longContextInputMultiplier: m, regionalAdjustmentsMayApply: e.regionalAdjustmentsMayApply,
    authority: 'exact-contract:endpoint', source: e.source, asOf: e.effectiveDate, note: e.note,
  };
}
/** Cost of one endpoint request from its OWN billable dimensions. Null when a billable dimension is not reported. */
export function endpointUsageCostUsd(r: EndpointRates, u: { inputTokens?: number; outputTokens?: number; cachedInputTokens?: number; cacheWriteTokens?: number }): number | null {
  const need = (k: 'input' | 'cachedInput' | 'cacheWrite' | 'output', v: number | undefined) => !r.billable.includes(k) || v !== undefined;
  if (!need('input', u.inputTokens) || !need('output', u.outputTokens)) return null;
  const input = u.inputTokens ?? 0, cached = Math.min(input, u.cachedInputTokens ?? 0), write = Math.min(input - cached, u.cacheWriteTokens ?? 0);
  const fresh = input - cached - write;
  return (fresh * r.rates.input + cached * (r.rates.cachedInput ?? 0) + write * (r.rates.cacheWrite ?? 0) + (r.billable.includes('output') ? (u.outputTokens ?? 0) * r.rates.output : 0)) / 1_000_000;
}

/* v6.7.9.1 reissue §2 — DeepSeek's one canonical price authority. Provider-confirmed
   DeepSeek Models & Pricing console table (modelProfile), dated below. Admission
   bounds use the PEAK tier (exactTextPrice above); SETTLEMENT prices the actual
   time tier at the request time. Callers never hold a second table. */
export const DEEPSEEK_PRICING_AS_OF = '2026-09-12';
export function deepSeekSettlementPrice(model: string, at: Date = new Date()): { tier: 'peak' | 'off-peak'; input: number; output: number; cachedInput: number; source: string; pricingAsOf: string } | null {
  const table = deepSeekPricingFor(model);
  if (!table) return null;
  const tier = resolveTimeTier(table, at), r = tierFor(table, at);
  if (r.inputPerMTok === undefined || r.outputPerMTok === undefined) return null;
  return { tier, input: r.inputPerMTok, output: r.outputPerMTok, cachedInput: r.cachedInputPerMTok ?? r.inputPerMTok, source: `DeepSeek Models & Pricing (${DEEPSEEK_PRICING_AS_OF}) · ${tier} tier at request time`, pricingAsOf: DEEPSEEK_PRICING_AS_OF };
}
export function deepSeekSettlementUsd(model: string, usage: { inputTokens: number; outputTokens: number; cachedInputTokens: number }, at: Date = new Date()): number {
  const r = deepSeekSettlementPrice(model, at);
  if (!r) return 0;
  const fresh = Math.max(0, usage.inputTokens - usage.cachedInputTokens);
  return (fresh / 1e6) * r.input + (usage.cachedInputTokens / 1e6) * r.cachedInput + (usage.outputTokens / 1e6) * r.output;
}
