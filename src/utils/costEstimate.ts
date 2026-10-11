// ── costEstimate.ts (v6.6.6.8 EST-01) — ONE TYPED COST-ESTIMATE RESULT ──────
//
// `rate unknown` used to label every non-finite number: a genuinely missing
// published rate, a known rate with an unresolved usage conversion, and a
// request that could only be partly priced all read the same. These are
// different facts, and the owner must be able to tell them apart:
//
//   exact-estimate           rate known + usage known          → "Est. $0.18"
//   partial-estimate         some components priced, some not  → "Est. known subtotal $0.03 + audio usage unavailable"
//   rate-known-usage-unknown rate known, quantity unresolvable → "Rate known · cost estimate incomplete"
//   rate-unknown             no exact published rate stored    → "Published rate unknown"
//
// A known rate with unknown usage is NOT an unknown rate.

export interface RateSnapshot { input: number; output: number; audioInput?: number; source: string }
/** EST-02 — observed local cost for comparable tasks (never shown under MIN_EMPIRICAL_SAMPLES). */
export interface EmpiricalRange { lowUsd: number; highUsd: number; samples: number }
export const MIN_EMPIRICAL_SAMPLES = 5;

export interface UsageEstimate { textInputTokens: number; outputTokens: number; mediaParts?: Record<string, number> }

export type CostEstimate =
  | { kind: 'exact-estimate'; estimatedUsd: number; rate: RateSnapshot; usage: UsageEstimate; provenance: string[]; empirical?: EmpiricalRange }
  | { kind: 'partial-estimate'; knownUsd: number; unknownComponents: string[]; rate: RateSnapshot; usage: UsageEstimate; provenance: string[]; empirical?: EmpiricalRange }
  | { kind: 'rate-known-usage-unknown'; rate: RateSnapshot; reason: string }
  | { kind: 'rate-unknown'; reason: string };

/** What a hard-ceiling reservation may rely on: the priced part only, never a fake total. */
export function reservationUsd(e: CostEstimate): number | null {
  return e.kind === 'exact-estimate' ? e.estimatedUsd : e.kind === 'partial-estimate' ? e.knownUsd : null;
}

const usd = (n: number) => `$${n < 0.01 ? n.toFixed(4) : n.toFixed(2)}`;
/** The owner-facing wording. Never "rate unknown" unless the published rate is genuinely missing. */
export function estimateLabel(e: CostEstimate): string {
  switch (e.kind) {
    /* v6.6.6.8 (owner) — the range is LocAI's OWN observed history, never a provider quote. */
    case 'exact-estimate': return e.empirical ? `Est. ${usd(e.empirical.lowUsd)}–${usd(e.empirical.highUsd)} · local observed history: ${e.empirical.samples} comparable LocAI tasks (not a provider quote) · published rate exact` : `Est. ${usd(e.estimatedUsd)}`;
    case 'partial-estimate': return `Est. known subtotal ${usd(e.knownUsd)} + ${e.unknownComponents.join(', ')} unavailable`;
    case 'rate-known-usage-unknown': return 'Rate known · cost estimate incomplete';
    case 'rate-unknown': return 'Published rate unknown';
  }
}

/** Text tokens from semantic characters (4 chars/token — the broker's existing convention). */
export const textTokensFromChars = (chars: number) => Math.max(0, Math.ceil(chars / 4));

/**
 * Build a typed estimate from a text rate, semantic text size, output ceiling
 * and any media parts whose usage conversion is not published for this model.
 */
export function textRequestEstimate(input: {
  rate: RateSnapshot | null; semanticChars: number; maxOutputTokens: number;
  unresolvedMedia?: string[]; mediaParts?: Record<string, number>; provenance?: string[];
}): CostEstimate {
  if (!input.rate) return { kind: 'rate-unknown', reason: 'No exact published rate is stored for this exact model.' };
  const usage: UsageEstimate = { textInputTokens: textTokensFromChars(input.semanticChars), outputTokens: Math.max(0, Math.ceil(input.maxOutputTokens)), mediaParts: input.mediaParts };
  const known = (usage.textInputTokens / 1e6) * input.rate.input + (usage.outputTokens / 1e6) * input.rate.output;
  const provenance = input.provenance ?? [`rate: ${input.rate.source}`, 'text: semantic characters (encoded media excluded)', `output: ceiling ${usage.outputTokens} tokens`];
  if (input.unresolvedMedia?.length) return { kind: 'partial-estimate', knownUsd: known, unknownComponents: input.unresolvedMedia, rate: input.rate, usage, provenance };
  return { kind: 'exact-estimate', estimatedUsd: known, rate: input.rate, usage, provenance };
}

/** Deterministic host-policy denials that happened BEFORE any request was sent. */
export function isPreDispatchDenial(e: unknown): boolean {
  return !!e && typeof e === 'object' && (e as { requestSent?: unknown }).requestSent === false
    && /BudgetExceededError|UnknownPricingBudgetError|SpendPolicy/i.test(String((e as { name?: unknown }).name ?? ''));
}
