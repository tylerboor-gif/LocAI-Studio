import { toolsFor } from './toolCapabilities';
import { servicePrice } from './servicePricing';
/**
 * v6.8.1 corrective §13/§17 — ONE ECONOMIC INTERPRETATION FOR ROUNDTABLE.
 *
 * Before: Roundtable showed "≈ $0.55 under $1.00" from its own lookup, then the shared broker
 * refused four seats because their provider-native request carried `tools:[{type:…}]`. Two
 * interpretations, one contradictory UI. This preflight uses the SAME canonical price authority
 * the broker uses (`canonicalTextRates`) and the SAME categories the broker now admits on:
 * known base inference, potential hosted-tool exposure, genuinely Unknown base pricing.
 * It is a disclosure, not an authority: the broker still decides every request.
 */
import { canonicalTextRates } from './exactPricing';
import { textTokenEstimate } from './requestUsage';
import { registryKeyFor } from './providerNames';
import type { Speaker, SpeakerTools } from './roundtable';

/** Hosted (provider-executed) tool flags a seat can enable. Function calling is not hosted. */
const HOSTED_TOOL_FLAGS: Array<[keyof SpeakerTools, string]> = [
  ['webSearch', 'web search'], ['xSearch', 'X search'], ['googleSearch', 'Google Search'], ['mapsGrounding', 'Maps grounding'],
  ['codeInterpreter', 'code interpreter'], ['codeExecution', 'code execution'], ['fileSearch', 'file search'],
  ['computerUse', 'computer use'], ['imageGeneration', 'image generation'],
];

export interface SeatEconomics {
  speaker: Speaker;
  model: string;
  price: 'known' | 'unknown';
  /** Known base-inference HARD BOUND for this seat's next turn — the same bound the broker reserves (null when Unknown). */
  knownUsd: number | null;
  /** v6.8.2.1 — likely cost (~chars/4 input) for display; the reservation above is the bound. */
  likelyUsd: number | null;
  hostedTools: string[];
  pricedServiceTools?: string[];
}

export interface RoundtableEconomics {
  seats: SeatEconomics[];
  knownSeats: number;
  unknownSeats: SeatEconomics[];
  knownUsd: number;
  likelyUsd: number;
  /** The declared estimator basis shared with the broker. */
  basis: string;
  hostedToolSeats: number;
}

export function roundtableSeatEconomics(
  seats: Array<{ speaker: Speaker; model: string; tools?: SpeakerTools; outputAllowance: number }>,
  /** v6.8.2.1 Lane A — the sent TEXT (preferred: one estimator family with the broker) or a legacy token count. */
  sentTextOrTokens: number | string,
): RoundtableEconomics {
  const est = typeof sentTextOrTokens === 'string' ? textTokenEstimate({ text: sentTextOrTokens }) : { likely: sentTextOrTokens, bound: sentTextOrTokens, basis: 'caller-supplied token count' };
  const estimatedInputTokens = est.bound;
  const rows: SeatEconomics[] = seats.map(({ speaker, model, tools, outputAllowance }) => {
    const rates = model ? canonicalTextRates(registryKeyFor(speaker), model, model === 'claude-haiku-5-5' ? estimatedInputTokens : 0)?.rates : undefined;
    const reserveInput = rates && model === 'claude-haiku-5-5' ? Math.max(rates.input, ('cacheWrite' in rates ? rates.cacheWrite : 0) ?? 0, ('cacheWrite1h' in rates ? rates.cacheWrite1h : 0) ?? 0) : rates?.input;
    const standalone=toolsFor(registryKeyFor(speaker),model).filter(t=>t.adapter && tools?.[t.id as keyof SpeakerTools]);
    const hostedTools = HOSTED_TOOL_FLAGS.filter(([flag]) => !!tools?.[flag] && !standalone.some(t=>t.id===flag)).map(([, label]) => label);
    const pricedServiceTools=standalone.map(t=>`${t.label}: $${servicePrice(t.canonicalId!)?.usd?.toFixed(3)}/call with data; reserved separately if invoked`);
    return {
      speaker, model, hostedTools, pricedServiceTools,
      price: rates ? 'known' : 'unknown',
      knownUsd: rates ? (estimatedInputTokens * reserveInput! + outputAllowance * rates.output) / 1_000_000 : null,
      likelyUsd: rates ? (est.likely * rates.input + outputAllowance * rates.output) / 1_000_000 : null,
    };
  });
  return {
    seats: rows,
    knownSeats: rows.filter((r) => r.price === 'known').length,
    unknownSeats: rows.filter((r) => r.price === 'unknown'),
    knownUsd: rows.reduce((n, r) => n + (r.knownUsd ?? 0), 0),
    likelyUsd: rows.reduce((n, r) => n + (r.likelyUsd ?? 0), 0),
    basis: est.basis + (seats.some(s => s.model === 'claude-haiku-5-5') ? ' · Haiku tier chosen from input bound; tokenizer count is not measured. Actual per-request usage supersedes the forecast.' : ''),
    hostedToolSeats: rows.filter((r) => r.hostedTools.length).length,
  };
}

/** v6.8.2 Lane I — one Unknown-price seat as the owner sees it: who, which model, why. No internal IDs. */
export function unknownSeatLines(e: RoundtableEconomics, label: (speaker: Speaker) => string): string[] {
  return e.unknownSeats.map((s) => `${label(s.speaker)} · ${s.model || 'no model selected'} — ${s.model ? 'canonical text rate unresolved' : 'no model selected'}`);
}

/** DETAIL text for the economics popover (v6.8.2: no longer rendered as composer chrome). Honest about each category; never folds Unknown into known. */
export function roundtableEconomicsSummary(e: RoundtableEconomics, opts: { ceilingUsd: number; allowUnknown: boolean; allowTools?: boolean }): string {
  const parts = [
    `${e.seats.length} seat${e.seats.length === 1 ? '' : 's'} · ${e.knownSeats} known-price`,
    ...(e.unknownSeats.length ? [`${e.unknownSeats.length} Unknown-price (${e.unknownSeats.map((s) => s.model || s.speaker).join(', ')}) — ${opts.allowUnknown ? 'allowed; recorded as unresolved' : 'skipped unless you allow Unknown Price Seats'}`] : []),
    `known estimate ≤ $${e.knownUsd.toFixed(2)}${opts.ceilingUsd > 0 ? ` of $${opts.ceilingUsd.toFixed(2)}` : ''} (likely ≈ $${e.likelyUsd.toFixed(2)}; bound = what the broker reserves: ${e.basis}; each seat is admitted and settled separately)`,
    ...e.seats.flatMap(s=>s.pricedServiceTools??[]),
    ...(e.hostedToolSeats ? [`hosted tools on ${e.hostedToolSeats} seat${e.hostedToolSeats === 1 ? '' : 's'}: ${opts.allowTools || opts.ceilingUsd <= 0 ? 'unpriced, recorded only if invoked' : 'withheld this turn — unpriced hosted tools need their own permission in every spend mode'}`] : []),
  ];
  return parts.join(' · ');
}
