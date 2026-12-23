// ── fastMode.ts (v6.8.8.12 session 2A, Gate A2; Ty 12-23) — may THIS model run fast, how it is asked, what it costs ──
//
// The one answer every surface and every wire reads (the Hub's seats, Interact, TIA's paid brain; anthropic.ts, api.ts,
// geminiInteractionsEngine.ts). It is about an exact model id, never a provider or a family: Claude Opus 5.5 has fast mode on
// Anthropic's API and Opus 5.6 does not, Gemini 4 Carbon has Priority and Argon does not. A model without a record, or whose
// record does not say so, has none; nothing is taken from a neighbour.
//
//   · Anthropic: `speed: "fast"`; the reply's `usage.speed` says what ran, and the cost follows it.
//   · OpenAI: `service_tier: "fast"` on Responses; the reply's `service_tier` says what ran (`default` when it was not fast).
//   · Google: `service_tier: "priority"` on Interactions (preview); an overflow runs as standard, is billed as standard, and says so.
//   · xAI: `service_tier: "priority"` on Responses and Chat Completions (s2B); billed at the higher price only when the reply says
//     `priority`. "Grok 4.7 Fast" is something else: Grok Build's, not the public API's, and never asked for here.
//   · Everyone else: not offered.
import { exactContractFor, type FastModeRequest } from '../data/exactModelContracts';
import { fastOnlyRecordFor } from '../data/fastModeRecords';
import { geminiExact } from '../data/geminiArgonContract';
import { exactRates, exactTextPrice } from './exactPricing';

export interface FastModeOffer {
  /** What it is called where he switches it on. */ name: 'Fast mode' | 'Priority';
  /** How many times the standard price it costs. */ multiplier: number;
  input: number; output: number;
  /** The provider calls it a preview: it can change, or not be on for an account. */ preview: boolean;
  request: FastModeRequest;
}
export type FastModeAnswer = { offered: true; offer: FastModeOffer; line: string } | { offered: false; reason: string };

const NONE: Readonly<Record<string, string>> = {
  kimi: 'Moonshot’s API has no fast mode LocAI holds a record of.', deepseek: 'DeepSeek’s API has no fast mode LocAI holds a record of.',
  zai: 'Z.ai’s API has no fast mode LocAI holds a record of.', alibaba: 'Alibaba’s API has no fast mode LocAI holds a record of.',
};
const keyOf = (provider: string) => (provider === 'gpt' ? 'openai' : provider === 'claude' ? 'anthropic' : provider === 'glm' ? 'zai' : provider);
const money = (n: number) => `$${Number.isInteger(n) ? n : n.toFixed(2)}`;
const offered = (offer: FastModeOffer, who = 'Google'): FastModeAnswer => ({ offered: true, offer,
  line: `Costs ${offer.multiplier}× the standard price: ${money(offer.input)} in, ${money(offer.output)} out per 1M tokens.${offer.name === 'Priority' ? ` When ${who} is busy it runs as standard and is billed as standard.` : ''}${offer.preview ? ' Preview.' : ''}` });

export function fastModeOf(provider: string, model: string): FastModeAnswer {
  const p = keyOf(provider);
  if (p === 'gemini') {
    const c = geminiExact(model), price = c?.priority ? exactTextPrice('gemini', model) : null;
    if (!c?.priority || !price) return { offered: false, reason: c ? `Google does not list ${c.label} for Priority.` : 'LocAI holds no record that Google offers Priority for this model.' };
    const m = c.priority.multiplier;
    return offered({ name: 'Priority', multiplier: m, input: round(price.input * m), output: round(price.output * m), preview: true, request: { body: { service_tier: 'priority' } } });
  }
  if (p !== 'anthropic' && p !== 'openai' && p !== 'xai') return { offered: false, reason: NONE[p] ?? 'LocAI holds no record of a fast mode for this model.' };
  const extra = fastOnlyRecordFor(p, model);
  if (extra) return offered({ name: 'Fast mode', multiplier: extra.multiplier, input: extra.input, output: extra.output, preview: extra.access === 'research-preview', request: extra.request });
  const c = exactContractFor(p, model), f = c?.pricing.fastMode;
  if (!c || !f) return { offered: false, reason: 'LocAI holds no record of a fast mode for this model.' };
  if (f.status !== 'priced') return { offered: false, reason: f.reason };
  if (!f.request) return { offered: false, reason: `${c.label} has a fast price, but its record does not say how to ask for it.` };
  const r = exactRates(p, model, 0, { fast: true });
  if (!r?.ok) return { offered: false, reason: r ? r.reason : 'Its fast price is not known.' };
  return offered({ name: p === 'xai' ? 'Priority' : 'Fast mode', multiplier: round(r.rates.input / c.pricing.input), input: r.rates.input, output: r.rates.output, preview: f.access === 'research-preview', request: f.request }, 'xAI');
}
const round = (n: number) => Math.round(n * 1e6) / 1e6;

/** The speed a request may carry: 'fast' only when he asked for it and this exact model has it. */
export const admittedSpeed = (provider: string, model: string, asked: 'fast' | undefined | null | false): 'fast' | undefined => (asked === 'fast' && fastModeOf(provider, model).offered ? 'fast' : undefined);
/** What a fast request adds to the body (and Anthropic's header); null for a model without it. */
export function fastModeRequest(provider: string, model: string, asked: 'fast' | undefined): FastModeRequest | null {
  const a = asked === 'fast' ? fastModeOf(provider, model) : null;
  return a?.offered ? { body: { ...a.offer.request.body }, ...(a.offer.request.betaHeader ? { betaHeader: a.offer.request.betaHeader } : {}) } : null;
}
