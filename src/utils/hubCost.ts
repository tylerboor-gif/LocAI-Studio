// ── hubCost.ts (v6.1) — LOGIC-ONLY ESTIMATES ─────────────────────────────────
// Every paid control in the Hub is labelled with an estimate before it is
// pressed, and a job carries an estimate that reacts to edits until actuals
// replace it. This is list-price arithmetic from the pricing tables the app
// already keeps, plus two assumptions stated here: a turn reads what it is
// handed (system + task + dependency results + the files it is likely to
// open, capped) and writes about 1,500 tokens. It is labelled "est." in the
// UI everywhere it appears. It is never an agent's guess.

import { priceFor, type Rate } from './pricing';
import { exactTextPrice, canonicalTextRates } from './exactPricing';
import { MIN_EMPIRICAL_SAMPLES, type CostEstimate, type EmpiricalRange, type RateSnapshot } from './costEstimate';
import type { Speaker } from './roundtable';
import { estimateNormalizedUsage, requestPricingSnapshot, type NormalizedRequestUsage } from './requestUsage';

export type { Rate };


export function rateFor(provider: Speaker, model: string): { rate: Rate; assumed: boolean } {
  /* v6.1.2 — the estimator no longer keeps its own table. It had a prefix
     fallback the chat surfaces did not, so the Hub could estimate a model the
     spend chip priced at zero. One resolver (utils/pricing), one answer. An
     unpriced model carries NaN through estimate arithmetic, and `fmtUsd` renders
     that as rate unknown — unknown must never quietly become zero. */
  /* An unpriced or unknown provider id gives no answer at all: unknown, not a crash (v6.8.8.5 Gate L: the sheet's limit
     refreshes the estimate, and a crew from an older record may name a provider by an old id). */
  const p = priceFor(provider, model) as ReturnType<typeof priceFor> | undefined;
  return { rate: p?.rate ?? [Number.NaN, Number.NaN], assumed: p?.how !== 'exact' };
}

/* v6.1.2 — REASONING TOKENS ARE OUTPUT TOKENS.
   Every current flagship bills its thinking at the output rate, and some of
   them cannot be told not to think (Grok 4.20, Kimi K3, Claude Fable). An
   estimate that assumes 1,200 output tokens on a model that reasons for twenty
   thousand is not conservative, it is wrong — which is how a $0.50 plan turn
   was quoted at $0.008. These multipliers are rules of thumb, stated as such,
   and they only ever make an estimate LARGER. */
export function reasoningFactor(provider: Speaker, model: string): number {
  if (provider === 'anthropic') return /fable|mythos/.test(model) ? 6 : 4;
  if (provider === 'kimi') return /k3/.test(model) ? 6 : 2;
  if (provider === 'gpt') return /gpt-6|gpt-5\.6|codex|^o\d/.test(model) ? 5 : 2;
  if (provider === 'xai') return /4\.20|4\.6|4\.5/.test(model) ? 5 : 2;
  return 2;   // Gemini thinks by default on 3.x and does not publish a split.
}

/** ~4 chars per token, the same rule of thumb the composer's estimate uses. */
export const tokensOf = (chars: number) => Math.ceil(chars / 4);

export function estimateTurn(provider: Speaker, model: string, inputChars: number, outputTokens = 1500): number {
  return estimateUsageTurn(provider, model, { textInputTokens: model === 'claude-haiku-5-5' ? Math.ceil(Math.max(0, inputChars) * 4 + 256) : tokensOf(inputChars), textOutputTokens: outputTokens });
}

/** One estimate path for Hub text and media tasks. API reservation consumes
 *  the same normalized contract in requestUsage.ts. */
/** v6.6.6.8 — price normalized usage at an EXPLICIT (already-authorized) text rate. */
export function estimateUsageTurnAt(rate: Rate, provider: Speaker, model: string, usage: NormalizedRequestUsage): number {
  const priced = estimateNormalizedUsage(usage, requestPricingSnapshot({ provider, model, textRate: rate }));
  return priced.usd ?? Number.NaN;
}

export function estimateUsageTurn(provider: Speaker, model: string, usage: NormalizedRequestUsage): number {
  const tier = model === 'claude-haiku-5-5' ? canonicalTextRates(provider, model, usage.textInputTokens)?.rates : undefined;
  const { rate } = tier ? { rate: [tier.input, tier.output] as Rate } : rateFor(provider, model);
  const priced = estimateNormalizedUsage(usage, requestPricingSnapshot({
    provider, model, textRate: Number.isFinite(rate[0]) && Number.isFinite(rate[1]) ? rate : null,
  }));
  return priced.usd ?? Number.NaN;
}

export interface TaskEstimateInput {
  provider: Speaker;
  model: string;
  /** System prompt + task text + dependency results, chars. */
  promptChars: number;
  /** Chars of project files this task is likely to read (capped by caller). */
  fileChars: number;
  /** Tool rounds a worker typically spends: each re-sends the prompt. */
  rounds?: number;
  /** v6.1.2 — multiplies the assumed output to cover reasoning tokens. */
  thinkFactor?: number;
  /** Semantic audio duration for this task only. Encoded bytes are irrelevant. */
  audioInputSeconds?: number;
  /** v6.8.8.5 Gate L — a tool-reading task's whole input across its rounds and turns (hubJobLimits taskInputChars): every
   *  round re-sends the turn so far. When given it replaces the rounds model's input, and `requests` / `turns` its output. */
  inputChars?: number;
  /** v6.8.8.5 session 3 (Gate 0.4): of inputChars, what is new to the provider (each turn's last context, once). The rest
   *  is a re-sent prefix the provider reads from its prompt cache, priced by that provider's cache rule (cacheInputRates). */
  freshInputChars?: number;
  requests?: number;
  turns?: number;
}

/**
 * v6.8.8.5 session 3 (Gate 0.4) — a provider's prompt-cache rule for the estimate, the same rates the receipts settle with.
 * Before, a tool-reading task was estimated as if nothing were cached; on Ty's Mac (12-03) its writer turns ran 80 to 97%
 * cached and cost $0.47 and $0.49 against estimates of $3.94 and $4.79. Anthropic: LocAI marks the stable prefix (cacheWire),
 * new input is written to the cache (its cache-write rate) and the re-sent prefix is read (its cache-read rate). OpenAI,
 * Gemini, xAI, Kimi, DeepSeek, Qwen: the provider caches a repeated prefix itself and bills it at its published cached-input
 * rate. A model with no published cached rate gets no discount.
 */
export function cacheInputRates(provider: Speaker, model: string, input: number): { fresh: number; cached: number; rule: string } {
  const key = provider === 'gpt' ? 'openai' : provider;
  const exact = canonicalTextRates(key as Speaker, model, 0)?.rates as { cachedInput?: number; cacheWrite?: number } | undefined;
  const reg = exactTextPrice(key, model) as { cachedInput?: number; cacheWrite?: number } | null;
  const cached = exact?.cachedInput ?? reg?.cachedInput;
  if (key === 'anthropic') {
    /* The multiples anthropic.ts settles a model with no exact cache rates by: write 1.25×, read 0.1× input. */
    const write = exact?.cacheWrite ?? reg?.cacheWrite ?? input * 1.25, read = cached ?? input * 0.1;
    return { fresh: write, cached: read, rule: 'Anthropic prompt cache: new input at the cache-write rate, the re-sent prefix at the cache-read rate' };
  }
  if (cached != null && Number.isFinite(cached) && cached >= 0) return { fresh: input, cached, rule: `${key} caches a repeated prefix: re-sent input at its published cached-input rate` };
  return { fresh: input, cached: input, rule: 'no published cached-input rate: no cache discount assumed' };
}

/** Output of a tool-reading task: a full reply a turn, a short one a tool round (measured: 45 to 900 tokens, mostly thinking).
 *  v6.8.8.5 session 3 (Gate 0.4). Cause: these figures were measured as billed, thinking included, and were then multiplied
 *  by the model's reasoning factor again (×4 for claude-opus-5-5, ×2 for gemini-3.8-flash), so a tool task's output was
 *  priced at 2.3 to 2.5 times what it cost. job_mx7mlc44_6mv6's export, per request as billed: tool rounds 60 to 530
 *  tokens, the report 1,534 to 4,016; per task 6,939 (Gemini, 17 requests), 7,989 and 5,844 (Opus, 10 and 13). This gives
 *  7,900, 5,100 and 6,300. The reasoning factor stays on a one-reply task, whose 1,500 is not measured with thinking. */
const toolTaskOutputTokens = (t: TaskEstimateInput) => Math.round(1500 * (t.turns ?? 1) + 400 * Math.max(0, (t.requests ?? 0) - (t.turns ?? 1)));

/**
 * v6.6.6.8 EST-02 — the TYPED task estimate. Priority: exact published rate →
 * known quantities (semantic text, files, output ceiling) → local observed cost
 * for comparable tasks (≥ MIN_EMPIRICAL_SAMPLES) → explicit partial/unknown
 * components. No undocumented conversion is invented (audio seconds → tokens
 * only where the exact contract publishes one).
 */
export function estimateTaskTyped(t: TaskEstimateInput & { empirical?: EmpiricalRange | null }): CostEstimate {
  if (t.model === 'claude-haiku-5-5') {
    const rounds = Math.max(1, Math.ceil(t.rounds ?? 2));
    const output = Math.round(1500 * (t.thinkFactor ?? reasoningFactor(t.provider, t.model)));
    let total = 0, inputTokens = 0, maxIn = 0, maxOut = 0;
    for (let n = 0; n < rounds; n++) {
      // Only a character count is supplied here: four UTF-8 bytes per code unit is a conservative scenario,
      // not a measured Haiku tokenizer count. The broker separately bounds the actual transmitted body.
      const bound = Math.ceil(Math.max(0, t.promptChars + t.fileChars + n * 2000) * 4 + 256);
      const r = canonicalTextRates(t.provider, t.model, bound)?.rates;
      if (!r) return { kind: 'rate-unknown', reason: 'Haiku 5.5 exact request tier unresolved.' };
      total += (bound * r.input + output * r.output) / 1e6;
      inputTokens += bound; maxIn = Math.max(maxIn, r.input); maxOut = Math.max(maxOut, r.output);
    }
    const common = { rate: { input: maxIn, output: maxOut, source: 'canonical Haiku per-request tiers; snapshot shows highest forecast tier' }, usage: { textInputTokens: inputTokens, outputTokens: output * rounds }, provenance: ['dated exact Haiku rates; no cache discount assumed', 'conservative supplied-text scenario; tokenizer unmeasured', 'tier applied separately to each projected request; actual wire reservation remains broker authority'] };
    return t.audioInputSeconds ? { kind: 'partial-estimate', knownUsd: total, unknownComponents: ['Haiku audio input unqualified'], ...common } : { kind: 'exact-estimate', estimatedUsd: total, ...common };
  }
  /* Only an EXACT rate may back a typed estimate: the table's exact hit, or the
     canonical registry's exact record. A prefix/family match (e.g. Kimi K2.7
     Highspeed → K2.7 Code) is NOT this id's published rate. */
  const { rate: tableRate, assumed } = rateFor(t.provider, t.model);
  const reg = assumed ? exactTextPrice(t.provider === 'gpt' ? 'openai' : t.provider, t.model) : null;
  const rate: Rate = !assumed ? tableRate : reg ? [reg.input, reg.output] : [Number.NaN, Number.NaN];
  if (!(Number.isFinite(rate[0]) && Number.isFinite(rate[1]))) {
    const derived = Number.isFinite(tableRate[0]) ? ` A derived (prefix/family) rate of $${tableRate[0]}/$${tableRate[1]} per MTok exists but is not this id's published rate.` : '';
    return { kind: 'rate-unknown', reason: `No exact published rate is stored for ${t.model}.${derived}` };
  }
  const snap: RateSnapshot = { input: rate[0], output: rate[1], source: assumed ? `registry (${reg?.sourceTable ?? 'exact'})` : 'canonical exact rate' };
  const rounds = Math.max(1, t.rounds ?? 2);
  const think = t.thinkFactor ?? reasoningFactor(t.provider, t.model);
  const usage = t.inputChars != null
    ? { textInputTokens: tokensOf(t.inputChars + t.fileChars), outputTokens: toolTaskOutputTokens(t) }
    : { textInputTokens: tokensOf((t.promptChars + t.fileChars) * rounds + (rounds - 1) * 2000), outputTokens: Math.round(1500 * rounds * think) };
  /* Gate 0.4: a tool-reading task re-sends its turn each round; the re-sent part is priced by the provider's cache rule. */
  const cache = t.inputChars != null && t.freshInputChars != null && t.freshInputChars < t.inputChars ? cacheInputRates(t.provider, t.model, rate[0]) : null;
  const cachedTokens = cache ? Math.max(0, tokensOf(t.inputChars! - t.freshInputChars!)) : 0;
  const textOnly = cache
    ? estimateNormalizedUsage({ textInputTokens: usage.textInputTokens, cachedTextInputTokens: Math.min(cachedTokens, usage.textInputTokens), textOutputTokens: usage.outputTokens },
      requestPricingSnapshot({ provider: t.provider, model: t.model, textRate: [cache.fresh, rate[1]], cachedTextInputRate: cache.cached })).usd ?? Number.NaN
    : estimateUsageTurnAt(rate, t.provider, t.model, { textInputTokens: usage.textInputTokens, textOutputTokens: usage.outputTokens });
  const provenance = ['exact published rate', 'known request quantities (prompt, files, output ceiling)', ...(cache ? [cache.rule] : [])];
  const empirical = t.empirical && t.empirical.samples >= MIN_EMPIRICAL_SAMPLES ? t.empirical : undefined;
  if (empirical) provenance.push(`${empirical.samples} comparable local tasks`);
  if (t.audioInputSeconds) {
    const full = estimateUsageTurnAt(rate, t.provider, t.model, { textInputTokens: usage.textInputTokens, textOutputTokens: usage.outputTokens, audioInputSeconds: t.audioInputSeconds });
    if (Number.isFinite(full)) return { kind: 'exact-estimate', estimatedUsd: full, rate: snap, usage, provenance: [...provenance, 'published audio conversion'], empirical };
    return { kind: 'partial-estimate', knownUsd: textOnly, unknownComponents: ['audio usage'], rate: snap, usage, provenance, empirical };
  }
  return { kind: 'exact-estimate', estimatedUsd: textOnly, rate: snap, usage, provenance, empirical };
}

export function estimateTask(t: TaskEstimateInput): number {
  if (t.model === 'claude-haiku-5-5') { const e = estimateTaskTyped(t); return e.kind === 'exact-estimate' ? e.estimatedUsd : e.kind === 'partial-estimate' ? e.knownUsd : Number.NaN; }
  const rounds = Math.max(1, t.rounds ?? 2);
  // Round 1 reads the prompt + files; later rounds re-send the growing context.
  const perRound = t.promptChars + t.fileChars;
  const input = perRound * rounds + (rounds - 1) * 2000;
  const think = t.thinkFactor ?? reasoningFactor(t.provider, t.model);
  return estimateUsageTurn(t.provider, t.model, {
    textInputTokens: tokensOf(input),
    textOutputTokens: Math.round(1500 * rounds * think),
    audioInputSeconds: t.audioInputSeconds,
  });
}

/* ── v6.4.7 (§13) — ADAPTIVE USD PRECISION, DOWN TO MICROCENT ────────────────
   The Qwen Hub smoke cost about $0.001, and the low-cost provider strategy will
   push that further. `n < 0.01 ? toFixed(3) : toFixed(2)` rounded a real charge
   of $0.0004 to `$0.000` — a spend readout showing zero for money that was
   actually spent, which is the one thing a ledger may never do.

   ⚠️ DISPLAY ONLY. Receipt math, settlement, stored values, ceilings and
   pricing are untouched; this decides how a number is written, never what it is.

   Rules:
     · a true zero may still read `$0.00` — zero is zero;
     · a NONZERO value never renders as zero. Precision grows until a digit
       survives, to six decimals;
     · below that, `<$0.000001` rather than a false zero;
     · trailing zeros are trimmed so `$0.0010` reads `$0.001`;
     · a non-finite value stays `rate unknown` — absent is not free. */
export const USD_MAX_DECIMALS = 6;

export function formatUsd(n: number): string {
  /* v6.6.6.8 EST-01 — a non-finite number is "not computable", not a verdict on the RATE. */
  if (!Number.isFinite(n)) return 'not computable';
  if (n === 0) return '$0.00';
  const negative = n < 0;
  const value = Math.abs(n);
  if (value >= 0.01) return `${negative ? '-' : ''}$${value.toFixed(2)}`;
  // Grow precision until the value survives rounding.
  for (let dp = 3; dp <= USD_MAX_DECIMALS; dp += 1) {
    const rendered = value.toFixed(dp);
    if (Number(rendered) !== 0) {
      const trimmed = rendered.replace(/(\.\d*?[1-9])0+$/, '$1').replace(/\.0+$/, '');
      return `${negative ? '-' : ''}$${trimmed}`;
    }
  }
  // Real, but below what six decimals can show. Say that, do not say zero.
  return `${negative ? '-' : ''}<$0.000001`;
}

/** Retained name; every Hub/Squad/Ledger surface already calls this. */
export const fmtUsd = (n: number) => formatUsd(n);
