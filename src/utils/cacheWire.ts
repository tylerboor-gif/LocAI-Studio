// ── cacheWire.ts (v6.8.3.2 Gate C1) — EXPLICIT PROMPT-CACHE WIRE, ONE PROVIDER AT A TIME ──
//
// A pure planner. Given the body a sender has ALREADY built, it returns either
// the identical body (the default — off / advisory / anything uncertain) or a
// NEW body carrying the provider's documented cache markers. It never mutates
// its input (the Claude tool loop reuses its conversation array across rounds;
// mutating it would accumulate breakpoints past the provider's limit of 4).
//
// It never touches admission: the broker's hard bound already prices every
// input token at max(input, cache-write 5m, cache-write 1h) for the exact model,
// so a cache-marked wire can never exceed the reservation it was admitted on.
//
// Break-even uses the exact model's canonical rates (never a family multiplier):
//   caching a prefix of P tokens with R expected reuses costs  P·w + R·P·r
//   not caching costs                                          (1+R)·P·in
//   → cache only if  w + R·r < (1+R)·in   for the expected R.
import { canonicalTextRates } from './exactPricing';
import { textTokenEstimate } from './requestUsage';
import type { EconomicsOptimizationMode } from './executionEconomics';

/** Anthropic documents model-specific minimum cacheable prefixes (1,024–4,096 tokens on current families). Below
 *  the model's minimum the provider simply does not cache — no error and no write charge. LocAI uses the lowest
 *  documented minimum as a floor so it never marks prefixes that cannot possibly be cached. */
export const ANTHROPIC_MIN_CACHE_PREFIX_TOKENS = 1024;
export const ANTHROPIC_MAX_BREAKPOINTS = 4;

export interface CacheBreakEven {
  inputPerM: number; cacheWritePerM: number; cacheReadPerM: number;
  /** Smallest whole number of reuses for which the 5-minute write pays back (null = never with these rates). */
  minReuses: number | null;
  /** Cost multiple of one cached reuse vs one uncached send of the same prefix. */
  writeMultiple: number; readMultiple: number;
}

export function anthropicBreakEven(model: string, fast = false, settlement?: { readMultiple: number; writeMultiple: number }): CacheBreakEven | null {
  const resolved = canonicalTextRates('anthropic', model, 0, fast ? { fast: true } : {});
  if (!resolved) return null;
  const exact = resolved.rates as { input: number; cachedInput?: number; cacheWrite?: number };
  /* v6.8.7.5 Gate 7 corrective 2 — a model priced from the table without an exact contract (claude-sonnet-5) has no cache
     rates here, so it was never marked. LocAI already SETTLES that model's cache reads and writes with fixed multiples of
     its input rate (anthropic.ts); a caller may hand those same multiples in, so the plan and the settlement agree. */
  const r = exact.input > 0 && (exact.cacheWrite == null || exact.cachedInput == null) && settlement && settlement.readMultiple > 0 && settlement.writeMultiple > 0
    ? { input: exact.input, cachedInput: exact.input * settlement.readMultiple, cacheWrite: exact.input * settlement.writeMultiple } : exact;
  if (!(r.input > 0) || r.cacheWrite == null || r.cachedInput == null) return null;
  let minReuses: number | null = null;
  for (let reuses = 1; reuses <= 20; reuses++) if (r.cacheWrite + reuses * r.cachedInput < (1 + reuses) * r.input) { minReuses = reuses; break; }
  return { inputPerM: r.input, cacheWritePerM: r.cacheWrite, cacheReadPerM: r.cachedInput, minReuses, writeMultiple: r.cacheWrite / r.input, readMultiple: r.cachedInput / r.input };
}

export interface CachePlan {
  apply: boolean;
  reason: string;
  body: Record<string, unknown>;
  prefixTokens?: number;
  breakEven?: CacheBreakEven | null;
  breakpoints: Array<'system' | 'last-tool' | 'last-message'>;
}

const marker = { type: 'ephemeral' } as const;
const countMarkers = (v: unknown): number => (JSON.stringify(v ?? null).match(/"cache_control"/g) ?? []).length;

/**
 * Plan explicit Anthropic Messages caching for one round.
 * `expectedReuses` is the caller's honest expectation: ≥1 when a tool loop or a continuing conversation will resend
 * the same prefix; 0 for a one-shot request (then nothing is marked — a lone write costs more than it saves).
 */
export function planAnthropicCache(input: { model: string; body: Record<string, unknown>; mode: EconomicsOptimizationMode; expectedReuses: number; /** how far the next request will start with this history: all of it, all but the newest message, or not at all */ history?: 'newest' | 'before-newest' | 'none'; fast?: boolean; /** the multiples the sender settles this model's cache usage with, used only when the model has no exact cache rates */ settlement?: { readMultiple: number; writeMultiple: number } }): CachePlan {
  const { body } = input;
  const none = (reason: string, extra: Partial<CachePlan> = {}): CachePlan => ({ apply: false, reason, body, breakpoints: [], ...extra });
  if (input.mode !== 'apply') return none(`optimizer ${input.mode}: wire unchanged`);
  if (input.model === 'claude-haiku-5-5') return none('Haiku 5.5 exact cache minimum is unverified; no explicit cache markers added. Published cache rates still price reported usage.');
  try {
    if (countMarkers(body) > 0) return none('request already carries cache markers: unchanged');
    const be = anthropicBreakEven(input.model, input.fast, input.settlement);
    if (!be) return none('cache read/write rates are not published for this exact model: unchanged');
    if (be.minReuses == null) return none('the cache write never pays back at these rates: unchanged', { breakEven: be });
    if (input.expectedReuses < be.minReuses) return none(`expected reuses ${input.expectedReuses} < break-even ${be.minReuses} (write ${be.writeMultiple.toFixed(2)}× input, read ${be.readMultiple.toFixed(2)}×): unchanged`, { breakEven: be });
    const tools = Array.isArray(body.tools) ? body.tools as Array<Record<string, unknown>> : [];
    /* v6.8.8.13 s2 (C3): what a marker caches is everything before it, so the history's marker is worth setting once the whole
       request is large enough, even when the system prompt alone is not (a long chat with a short prompt was never cached). */
    const stable = textTokenEstimate({ tools, system: body.system }).likely;
    const sent = Array.isArray(body.messages) ? body.messages as Array<Record<string, unknown>> : [];
    const upTo = input.history === 'none' ? -1 : sent.length - (input.history === 'before-newest' ? 2 : 1);
    const prefixTokens = upTo >= 0 ? textTokenEstimate({ tools, system: body.system, messages: sent.slice(0, upTo + 1) }).likely : stable;
    if (prefixTokens < ANTHROPIC_MIN_CACHE_PREFIX_TOKENS) return none(`stable prefix ≈${prefixTokens} tokens is below the ${ANTHROPIC_MIN_CACHE_PREFIX_TOKENS}-token cacheable floor: unchanged`, { breakEven: be, prefixTokens });

    const next: Record<string, unknown> = { ...body };
    const breakpoints: CachePlan['breakpoints'] = [];
    /* Prefix order is tools → system → messages: a marker on system caches tools + system together. */
    if (stable < ANTHROPIC_MIN_CACHE_PREFIX_TOKENS) { /* too small to cache by itself */ }
    else if (typeof body.system === 'string' && body.system) { next.system = [{ type: 'text', text: body.system, cache_control: marker }]; breakpoints.push('system'); }
    else if (tools.length) {
      const i = tools.map(t => !!t.input_schema && !t.defer_loading).lastIndexOf(true);
      if (i >= 0) { next.tools = tools.map((t, j) => j === i ? { ...t, cache_control: marker } : t); breakpoints.push('last-tool'); }
    }
    /* A second marker on the newest message makes a growing tool-loop / conversation history reusable next round. */
    const last = upTo >= 0 ? sent[upTo] : undefined;
    if (last) {
      const content = last.content;
      let blocks: Array<Record<string, unknown>> | null = null;
      if (typeof content === 'string' && content) blocks = [{ type: 'text', text: content, cache_control: marker }];
      else if (Array.isArray(content) && content.length) {
        const k = (content as Array<Record<string, unknown>>).map(b => ['text', 'tool_result', 'image', 'document'].includes(String(b.type))).lastIndexOf(true);
        if (k >= 0) blocks = (content as Array<Record<string, unknown>>).map((b, j) => j === k ? { ...b, cache_control: marker } : b);
      }
      if (blocks) { next.messages = sent.map((m, i) => (i === upTo ? { ...m, content: blocks } : m)); breakpoints.push('last-message'); }
    }
    if (!breakpoints.length) return none('no cacheable block found: unchanged', { breakEven: be, prefixTokens });
    if (countMarkers(next) > ANTHROPIC_MAX_BREAKPOINTS) return none('marker limit would be exceeded: unchanged', { breakEven: be, prefixTokens });
    return { apply: true, reason: `explicit 5-minute cache on ${breakpoints.join(' + ')} (prefix ≈${prefixTokens} tokens; pays back after ${be.minReuses} reuse${be.minReuses === 1 ? '' : 's'}: write ${be.writeMultiple.toFixed(2)}× input, read ${be.readMultiple.toFixed(2)}×)`, body: next, prefixTokens, breakEven: be, breakpoints };
  } catch (e) {
    /* Fail open for optimization: the standard request goes out unchanged. */
    return none(`cache planner unavailable (${e instanceof Error ? e.message : String(e)}): unchanged`);
  }
}
