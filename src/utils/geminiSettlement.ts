// ── geminiSettlement.ts (v6.7) — ONE PLACE A GEMINI TOKEN BILL IS COMPUTED ─────
// The Interactions engine and the generateContent compatibility lane both settle a request here, through the
// exact dated-rate resolver (utils/exactPricing). Before v6.7 the compat lane priced its TRACE ROW from a family
// lookup (`rateOrNull`) while the visible total came from somewhere else — two truths for one request. There is now
// one: this function's receipt is what the ledger row stores AND what the sender reports as spend.
//
// Rules (Addendum A.8 / round 5): a model with no exact published rate is UNKNOWN — never priced from a neighbouring
// model; thinking tokens are billed as output; Google Search is billed per QUERY performed, but the account's remaining
// monthly allowance (5,000 free requests shared across Gemini 3.x, then $14 / 1,000) is not visible to LocAI, so the
// surcharge is reported as QUOTA-DEPENDENT (`possibleAdditionalUsd`), never as a certain amount and never as zero.

import { geminiExact } from '../data/geminiArgonContract';
import { serviceCost } from './servicePricing';
import { exactTextPrice, todayIso } from './exactPricing';
import type { UsageReceipt } from './requestTrace';

export const SEARCH_USD_PER_QUERY = serviceCost('gemini.google_search', 1)!;

export interface GeminiSettleInput {
  inputTokens: number;
  cachedInputTokens?: number;
  /** Output as Google BILLS it: candidate tokens + thinking tokens. */
  billedOutputTokens: number;
  thoughtTokens?: number;
  toolUseTokens?: number;
  searchQueries?: number;
  /** v6.8.8.12 s2A: the tier Google says it ran on (Interactions). */
  serviceTier?: string;
}

export function settleGeminiTokens(model: string, u: GeminiSettleInput, opts: { date?: string } = {}): UsageReceipt {
  const date = opts.date ?? todayIso();
  const standard = exactTextPrice('gemini', model, { date, inputTokens: u.inputTokens });
  /* v6.8.8.12 s2A (A2): a turn Google ran as Priority costs the model's own multiple of its dated rate; Unknown where no record has one. */
  const m = u.serviceTier === 'priority' ? geminiExact(model)?.priority?.multiplier : 1;
  const price = standard && m ? { ...standard, input: standard.input * m, output: standard.output * m, ...(standard.cachedInput !== undefined ? { cachedInput: standard.cachedInput * m } : {}) } : null;
  const cached = u.cachedInputTokens ?? 0;
  const queries = u.searchQueries ?? 0;
  const serviceUnits: Record<string, number> = {};
  if (queries) serviceUnits.google_search_queries = queries;
  if (u.toolUseTokens) serviceUnits.tool_use_tokens = u.toolUseTokens;
  const base: UsageReceipt = {
    inputTokens: u.inputTokens, cachedInputTokens: cached || undefined, outputTokens: u.billedOutputTokens,
    reasoningTokens: u.thoughtTokens || undefined, serviceUnits: Object.keys(serviceUnits).length ? serviceUnits : undefined,
    ...(u.serviceTier ? { serviceTier: u.serviceTier } : {}), possibleAdditionalUsd: queries ? queries * SEARCH_USD_PER_QUERY : undefined, confidence: 'unknown',
  };
  if (!price) return { ...base, source: `No exact published rate for "${model}" — cost left unknown rather than borrowed from a neighbouring model.` };
  const fresh = Math.max(0, u.inputTokens - cached);
  const usd = (fresh * price.input + cached * (price.cachedInput ?? price.input) + u.billedOutputTokens * price.output) / 1_000_000;
  return {
    ...base, billing: {modelUsd: usd, pricingConfidence: queries ? 'unknown' : 'derived', services: queries ? [{authorityId:'gemini.google_search',quantity:queries,usd:null,effectiveDate:'2026-10-01'}] : []}, usd, confidence: 'derived', pricingAsOf: date,
    source: queries
      ? 'Usage × exact dated Gemini rate. Google Search is quota-dependent: 5,000 free requests/month are shared across Gemini 3.x on a paid key, then $14 per 1,000 — LocAI cannot see your remaining allowance.'
      : 'Usage × exact dated Gemini rate (output includes thinking tokens)',
  };
}
