import {setAlibabaPricingScope} from '../data/alibabaContracts';
// ── pricing.ts (v6.1.2) — ONE PRICE RESOLVER ────────────────────────────────
// Ty's smoke 4: Grok's spend moved, Gemini's moved, GPT's stayed at zero and
// Kimi's and Claude's looked wrong. Not the plumbing — the LOOKUP. Every chat
// surface priced with an exact key (`OPENAI_CHAT_PRICING[model]`), so a live
// catalog that returns a dated or suffixed id — `gpt-6-astra-2026-08-01`,
// `claude-opus-5-20260115` — missed the table, `costPer1M` came back null, the
// cost computed to zero, and NOTHING moved: not the chip, not the lifetime
// total, not the ledger. Grok escaped because its prices ride on CHAT_MODELS
// per id; Gemini escaped because its lookup already matched by family.
//
// Worse, the Hub's estimator had its own resolver with a prefix fallback, so
// the app could estimate a model it then billed at zero. Two resolvers is one
// too many (A1).
//
// Live pricing resolves exact IDs and explicit curated aliases only. A model nobody can price returns `null` and the UI must say
// "rate unknown" — never a silent zero, because a zero is indistinguishable
// from "this turn was free" and the dollar ceiling is built on it.

import { CHAT_MODELS } from '../types';
import { exactTextPrice, canonicalTextRates } from './exactPricing';
import { OPENAI_CHAT_PRICING } from './openai';
import { KIMI_PRICING } from './kimi';
import { CLAUDE_PRICING } from './anthropic';
import {
  deepSeekPricingFor, resolveTimeTier, tierFor,
  profileFor,
} from './modelProfile';
import { seedProviderProfiles } from './providerProfiles';

/** [input, output] USD per 1M tokens. */
export type Rate = [number, number];
export type PriceProvider = 'xai' | 'gpt' | 'gemini' | 'kimi' | 'anthropic' | 'deepseek' | 'zai' | 'alibaba';

/* v6.4.2 (§21/§24) — the three new providers price through the Model Profile
   layer rather than a fourth hand-maintained table, because two of them are not
   flat per-token: DeepSeek has peak/off-peak tiers and Alibaba's rate depends on
   the connected region. `priceFor` still answers with a single [in, out] rate
   for the chat surfaces that want one, and states which tier or region answered
   so the number is never unexplained. A rate that cannot be resolved stays
   `null` — Unknown, never zero. */

export interface PriceInfo {
  rate: Rate | null;
  /** 'exact' | 'prefix' | 'family' — how sure we are. */
  how: 'exact' | 'prefix' | 'family' | 'none';
  /** The table key that answered, for the tooltip. */
  matched?: string;
  /** Something the user should know about this number. */
  note?: string;
}

function fromTable(table: Record<string, Rate>, model: string): PriceInfo | null {
  const exact = table[model];
  if (exact) return { rate: exact, how: 'exact', matched: model };
  return null;
}

export function priceFor(provider: PriceProvider, model: string): PriceInfo {
  if (!model) return { rate: null, how: 'none' };
  // Region/time-tier providers keep their explicit profile selection below.
  // Curated ordinary exact IDs share the same authority as reservation/settlement.
  if(['xai','gpt','gemini','anthropic'].includes(provider)) {
    const exact=canonicalTextRates(provider,model);
    if(exact)return {rate:[exact.rates.input,exact.rates.output],how:'exact',matched:exact.model,note:exactTextPrice(provider,model)?.note??'Exact canonical pricing authority'};
    return {rate:null,how:'none',...(provider==='gemini'?{note:/-latest$/i.test(model)?'Rolling alias: its price follows the model it resolves to, which LocAI has not resolved. Shown as alias-unresolved, never priced as a family.':'Unknown · no exact published rate for this model ID.'}:{})};
  }
  switch (provider) {
    case 'xai': {
      const m = CHAT_MODELS.find(x => x.id === model) as { inputPricePerM?: number; outputPricePerM?: number } | undefined;
      if (m?.inputPricePerM != null && m?.outputPricePerM != null) {
        return { rate: [m.inputPricePerM, m.outputPricePerM], how: 'exact', matched: model };
      }
      return { rate: null, how: 'none' };
    }
    case 'gpt':
      return model === 'gpt-audio-1.5'
        ? { ...(fromTable(OPENAI_CHAT_PRICING, model)!), note: 'Text tokens only; audio input/output are metered separately at $32/$64 per 1M audio tokens.' }
        : fromTable(OPENAI_CHAT_PRICING, model) ?? { rate: null, how: 'none' };
    case 'anthropic':
      return fromTable(CLAUDE_PRICING, model) ?? { rate: null, how: 'none' };
    case 'kimi': {
      const hit = fromTable(KIMI_PRICING, model);
      if (!hit) return { rate: null, how: 'none' };
      return {
        ...hit,
        // Stated rather than buried: KIMI_PRICING carries the cache-MISS rate,
        // so a cached turn really costs less than this says. Ty read the
        // over-estimate as a bug, which is what an unexplained number earns.
        note: `${hit.note ?? ''} Moonshot bills cache hits far cheaper; this is the cache-miss rate, so it reads high.`.trim(),
      };
    }
    case 'gemini': {
      /* v6.6.6.6 Gate F — exact published rates first (date-aware promo), from the canonical resolver. */
      const exact = exactTextPrice('gemini', model);
      if (exact) return { rate: [exact.input, exact.output], how: 'exact', matched: model, note: exact.note };
      if (/-latest$/i.test(model)) return { rate: null, how: 'none', note: 'Rolling alias: its price follows the model it resolves to, which LocAI has not resolved. Shown as alias-unresolved, never priced as a family.' };
      return { rate: null, how: 'none', note: 'Unknown · no exact published rate for this model ID.' };
    }
    case 'deepseek': {
      /* v6.4.3 (§9) — EXACT PER MODEL. `startsWith('deepseek')` used to route
         every id to the Flash table, so adding V4 Pro would have under-reported
         it by ~4.4x. An unknown id is Unknown, never a Flash fallback. */
      const tiered = deepSeekPricingFor(model);
      if (!tiered) return { rate: null, how: 'none', note: 'No published DeepSeek rate for this model id.' };
      const tier = resolveTimeTier(tiered);
      const t = tierFor(tiered);
      return {
        rate: [t.inputPerMTok as number, t.outputPerMTok as number],
        how: 'exact', matched: model,
        note: `DeepSeek ${tier} rate (peak is 01:00–04:00 and 06:00–10:00 UTC, Mon–Fri, and costs double).`,
      };
    }
    case 'zai': {
      seedProviderProfiles();
      const p = profileFor('zai', model);
      const t = p?.pricing;
      if (!t || t.inputPerMTok === undefined || t.outputPerMTok === undefined) return { rate: null, how: 'none' };
      return { rate: [t.inputPerMTok, t.outputPerMTok], how: 'exact', matched: model };
    }
    case 'alibaba': {
      const rate=exactTextPrice('alibaba',model);return rate?{rate:[rate.input,rate.output],how:'exact',matched:`${model} · ${alibabaPriceRegion}`,note:rate.note}:{rate:null,how:'none',note:'Exact model/regional pricing Unknown'};
    }
  }
}

/* Alibaba's price depends on the connected region, which lives in the provider
   connection rather than in any model id. App sets this once when the connection
   resolves; pricing stays a pure lookup either way. */
let alibabaPriceRegion: string | null = null;
export function setAlibabaPriceRegion(region: string | null): void { alibabaPriceRegion = region;setAlibabaPricingScope(region); }
export function getAlibabaPriceRegion(): string | null { return alibabaPriceRegion; }

/** The shape every chat surface wants: a rate or null, nothing else. */
export function rateOrNull(provider: PriceProvider, model: string): Rate | null {
  return priceFor(provider, model).rate;
}

/** One sentence for a tooltip. Empty when the price is exact and unremarkable. */
export function priceNote(provider: PriceProvider, model: string): string {
  const p = priceFor(provider, model);
  if (!p.rate) {
    return `No published rate for ${model}. Spend for this model is not counted — the figures here are lower than what you are actually paying.`;
  }
  return p.note ?? '';
}
