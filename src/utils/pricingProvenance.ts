// ── pricingProvenance.ts (v6.6.6.4 Gate M) — PUBLISHED PRICES THAT CANNOT ROT QUIETLY
//
// LocAI's list rates live in several tables (openai.ts, anthropic.ts, kimi.ts,
// pricing.ts, types.ts, modelProfile.ts). Until now the only record of WHERE a
// rate came from and WHEN it was checked was a code comment — true when it was
// written and invisible afterwards. This module is that record, structured:
//
//   · every table names its official source and the date it was verified;
//   · a table with no recorded date is UNVERIFIED, never assumed current;
//   · freshness is COMPUTED from the date (fresh → aging → stale), so age is
//     visible on every row instead of silently accumulating;
//   · when the owner re-checks a provider's page, that is recorded as an
//     auditable verification event (who/when/what), not a silent edit.
//
// It never invents a price. Rates still come from the existing authorities via
// Exact contract first, then an exact-id match in the existing published
// provider tables. Prefix/family estimates are never published model prices.

import { priceFor, type PriceProvider } from './pricing';
import { geminiExact } from '../data/geminiArgonContract';
import { providerApiPrice, pricingAlias, exactPriceRecord } from './pricingRegistry';
import { exactGeminiTextRates, exactTextPrice, todayIso } from './exactPricing';
import { OPENAI_CACHED_INPUT_PRICING } from './openai';
import { KIMI_CACHED_INPUT_PRICING } from './kimi';
import { exactContractFor } from '../data/exactModelContracts';

export type PriceUnit = 'text-tokens' | 'audio-tokens' | 'image' | 'video-seconds';
export type Freshness = 'fresh' | 'aging' | 'stale' | 'unverified';

export interface PriceSource {
  provider: PriceProvider;
  /** What the table prices, in its own unit. Units are never mixed in one list. */
  unit: PriceUnit;
  label: string;
  /** The provider's own pricing page — the first-party source to re-check. */
  sourceUrl: string;
  /** ISO date the table was last verified against that page; absent = never recorded. */
  asOf?: string;
  /** Where the as-of came from. */
  asOfBasis: 'recorded-in-source' | 'owner-verified' | 'provider-api' | 'none';
  sourceEndpoint?:string;
  fetchedAt?:string;
  /** The source table in LocAI that holds the rates. */
  table: string;
  notes?: string;
}

/**
 * The as-of dates below are the ones already written in LocAI's source when
 * those tables were last verified (see the comment beside each table). Tables
 * whose source carries no date are left UNVERIFIED rather than given one.
 */
export const PRICE_SOURCES: readonly PriceSource[] = [
  { provider: 'gpt', unit: 'text-tokens', label: 'OpenAI text models', sourceUrl: 'https://developers.openai.com/api/docs/pricing', asOf: '2026-10-01', asOfBasis: 'recorded-in-source', table: 'exactModelContracts.ts → exactPricing.ts; openai.ts maintained tables', notes: 'GPT-6.1 Sol frozen first-party input 2026-10-01: fresh/read/write/output, exact long-context and processing modes. Existing older rows retain their historical source dates. Re-checked 2026-09-22: gpt-6-astra and gpt-5.6-sol match; gpt-5.3-codex added (was Unknown). gpt-5.6-sol $4/$20 is PROMOTIONAL through at least 2026-11-21 (standard $5/$30). gpt-5.5, 5.4, 5.4-mini, o4-mini, o3 and gpt-audio-1.5 are not on the current page and were not re-verified.' },
  { provider: 'gpt', unit: 'audio-tokens', label: 'OpenAI audio models', sourceUrl: 'https://openai.com/api/pricing/', asOf: '2026-09-08', asOfBasis: 'recorded-in-source', table: 'openai.ts OPENAI_AUDIO_PRICING' },
  { provider: 'anthropic', unit: 'text-tokens', label: 'Anthropic Claude', sourceUrl: 'https://platform.claude.com/docs/en/about-claude/pricing', asOf: '2026-12-24', asOfBasis: 'recorded-in-source', table: 'exactModelContracts.ts records; anthropic.ts CLAUDE_PRICING', notes: 'Re-checked 2026-12-24, whole table: every Claude rate matches. New: Opus 5.6 $4/$20 (cache hits $0.20), Sonnet 5.6 $2/$10 (cache hits $0.10). Sonnet 5 $2/$10 is now the permanent standard price (the scheduled $3/$15 increase was cancelled). Fable/Mythos 5.1 cache hits at 0.025x input are already applied.' },
  { provider: 'gemini', unit: 'text-tokens', label: 'Google Gemini (Developer API)', sourceUrl: 'https://ai.google.dev/gemini-api/docs/pricing', asOf: '2026-09-30', asOfBasis: 'recorded-in-source', table: 'geminiPricing.ts published rates → exactPricing.ts canonical resolver', notes: 'Exact model IDs and date-aware rate periods; unresolved aliases remain Unknown. 3.6–3.8 Flash introductory rates through 2026-12-31; new rates from 2027-01-01. Exception: gemini-4-neon input $3 / output $15 per 1M come from https://vercel.com/ai-gateway/models/google/gemini-4-neon (verified 2026-12-02), not this page; its cached-input rate is Unknown (row note names that source).' },
  { provider: 'kimi', unit: 'text-tokens', label: 'Moonshot Kimi', sourceUrl: 'https://platform.moonshot.ai/docs/pricing', asOf: '2026-09-08', asOfBasis: 'recorded-in-source', table: 'kimi.ts KIMI_PRICING' },
  { provider: 'xai', unit: 'text-tokens', label: 'xAI Grok', sourceUrl: 'https://docs.x.ai/developers/pricing', asOf: '2026-09-22', asOfBasis: 'recorded-in-source', table: 'types.ts CHAT_MODELS prices', notes: 'Re-checked 2026-09-22: grok-4.6/4.5/4.3/build-0.1 input/output match. Published cached rates for grok-4.5 ($0.30) and 4.3 ($0.20) appear on trackers but were not confirmed first-party, so they stay Unknown; grok-4.20 is reported inconsistently by secondary sources and was left unchanged. Rates double above 200K prompt tokens.' },
  { provider: 'deepseek', unit: 'text-tokens', label: 'DeepSeek', sourceUrl: 'https://api-docs.deepseek.com/quick_start/pricing', asOfBasis: 'none', table: 'modelProfile.ts DEEPSEEK_*_PRICING', notes: 'Time-tiered (peak/off-peak) — shown at the standard tier.' },
  { provider: 'zai', unit: 'text-tokens', label: 'Z.ai GLM', sourceUrl: 'https://docs.z.ai/guides/overview/pricing', asOfBasis: 'none', table: 'providerProfiles.ts GLM profiles' },
  { provider: 'alibaba', unit: 'text-tokens', label: 'Alibaba Qwen · Tokyo', sourceUrl: 'https://www.alibabacloud.com/help/en/model-studio/models', asOf: '2026-10-04', asOfBasis: 'recorded-in-source', table: 'alibabaContracts.ts frozen provider-console facts → exactPricing.ts', notes: 'Exact model ID, active regional profile and date determine pricing. Frozen Tokyo input/output rates; other regions, snapshots and unverified dimensions remain Unknown.' },
];

const DAY = 86_400_000;
/** Thresholds are deliberately short: provider list prices change often. */
export const FRESH_DAYS = 14;
export const STALE_DAYS = 45;

export function freshnessOf(asOf: string | undefined, now = Date.now()): { freshness: Freshness; ageDays: number | null } {
  if (!asOf) return { freshness: 'unverified', ageDays: null };
  const t = Date.parse(`${asOf}T00:00:00Z`);
  if (!Number.isFinite(t)) return { freshness: 'unverified', ageDays: null };
  const ageDays = Math.max(0, Math.floor((now - t) / DAY));
  return { freshness: ageDays <= FRESH_DAYS ? 'fresh' : ageDays <= STALE_DAYS ? 'aging' : 'stale', ageDays };
}

// ── owner re-verification: an auditable event, never a silent edit ─────────
export interface PriceVerification { provider: PriceProvider; unit: PriceUnit; at: number; date: string; note: string }
const VERIFY_KEY = 'locai:pricing:verifications:v1';
function readVerifications(): PriceVerification[] {
  try { const raw = localStorage.getItem(VERIFY_KEY); return raw ? JSON.parse(raw) as PriceVerification[] : []; } catch { return []; }
}
export function priceVerifications(): PriceVerification[] { return readVerifications(); }
/**
 * Record that the owner re-checked a provider's first-party page. The rates
 * themselves are NOT edited here: if a rate changed, the source table must be
 * updated in code — this records that the table was checked and when.
 */
export function recordPriceVerification(provider: PriceProvider, unit: PriceUnit, note: string, now = Date.now()): PriceVerification {
  const v: PriceVerification = { provider, unit, at: now, date: new Date(now).toISOString().slice(0, 10), note: note.trim().slice(0, 300) || 'Re-checked against the provider page; no change.' };
  try { localStorage.setItem(VERIFY_KEY, JSON.stringify([...readVerifications(), v].slice(-200))); } catch { /* storage unavailable: the event still returns */ }
  return v;
}

/** The effective provenance of a source: the newer of the recorded date and the latest owner verification. */
export function effectiveSource(src: PriceSource, verifications = readVerifications()): PriceSource & { lastVerification?: PriceVerification } {
  const mine = verifications.filter(v => v.provider === src.provider && v.unit === src.unit).sort((a, b) => b.at - a.at)[0];
  if (mine && (!src.asOf || mine.date > src.asOf)) return { ...src, asOf: mine.date, asOfBasis: 'owner-verified', lastVerification: mine };
  return { ...src, lastVerification: mine };
}

// ── rows ────────────────────────────────────────────────────────────────────
export type PriceStatus = 'exact' | 'derived' | 'unknown';
export interface PublishedPriceRow {
  provider: PriceProvider;
  model: string;
  unit: PriceUnit;
  /** USD per 1M tokens. Undefined = Unknown (never $0). */
  inputPerM?: number;
  cachedInputPerM?: number;
  outputPerM?: number;
  status: PriceStatus;
  /** How the rate was matched: exact id, id prefix, or model family. */
  match: 'exact' | 'prefix' | 'family' | 'none' | 'alias';
  note?: string;
  source: PriceSource & { lastVerification?: PriceVerification };
  freshness: Freshness;
  ageDays: number | null;
}

const cachedFor = (provider: PriceProvider, model: string): number | undefined =>
  provider === 'gpt' ? OPENAI_CACHED_INPUT_PRICING[model] : provider === 'kimi' ? KIMI_CACHED_INPUT_PRICING[model]
    : provider === 'gemini' ? exactGeminiTextRates(model, todayIso())?.cache : undefined;

/**
 * v6.6.6.6 Gate F5 — SOURCE FRESHNESS AND RATE COVERAGE ARE DIFFERENT FACTS.
 * A provider card may be "fresh" while half its models have no rate in LocAI.
 * This summarises what is actually priced, e.g.
 *   "Google pricing source verified · 9 current model contracts priced · 1 alias unresolved · 1 deprecated"
 */
export interface PricingCoverage { priced: number; aliasUnresolved: number; deprecated: number; unpriced: number; total: number; summary: string }
export function pricingCoverage(rows: Array<{ model: string; status: PriceStatus; note?: string; lifecycle?: string }>, sourceLabel: string, fresh: boolean): PricingCoverage {
  const alias = rows.filter(r => r.status === 'unknown' && /alias/i.test(r.note ?? '')).length;
  const deprecated = rows.filter(r => r.lifecycle === 'deprecated').length;
  const priced = rows.filter(r => r.status !== 'unknown' && r.lifecycle !== 'deprecated').length;
  const unpriced = rows.filter(r => r.status === 'unknown' && !/alias/i.test(r.note ?? '') && r.lifecycle !== 'deprecated').length;
  const parts = [`${sourceLabel} pricing source ${fresh ? 'verified' : 'not re-verified'}`, `${priced} current model contract${priced === 1 ? '' : 's'} priced`];
  if (alias) parts.push(`${alias} alias unresolved`);
  if (deprecated) parts.push(`${deprecated} deprecated`);
  if (unpriced) parts.push(`${unpriced} unpriced`);
  return { priced, aliasUnresolved: alias, deprecated, unpriced, total: rows.length, summary: parts.join(' · ') };
}

/**
 * Text-token price rows for the given models, each with its provenance and
 * freshness. Only comparable units are produced here; image/video/audio
 * services are separate sections with their own units.
 */
/** v6.6.6.8 — a FIXED alias is priced from its canonical target and says so. */
function aliasRow(provider: PriceProvider, model: string, now: number): { rate: [number, number]; how: 'alias'; note: string } | null {
  const a = pricingAlias(provider, model);
  if (a?.basis !== 'fixed' || !a.target) return null;
  const t = exactTextPrice(provider, a.target, { date: todayIso(now) });
  return t ? { rate: [t.input, t.output], how: 'alias', note: `Alias of ${a.target} · uses canonical model pricing (${a.source}).` } : null;
}

export function publishedTextPrices(models: Array<{ provider: PriceProvider; model: string }>, now = Date.now()): PublishedPriceRow[] {
  const verifications = readVerifications();
  return models.map(({ provider, model }) => {
    let src = effectiveSource(PRICE_SOURCES.find(s => s.provider === provider && s.unit === 'text-tokens') ?? PRICE_SOURCES[0], verifications);
    const datedGemini = provider==='gemini' ? exactPriceRecord(provider,model,'text-tokens',todayIso(now)) : undefined;
    const exactGemini = provider==='gemini' ? geminiExact(model) : undefined;
    const beforeArgonEvidence = !!exactGemini && todayIso(now)<exactGemini.verifiedOn;
    if(beforeArgonEvidence)src={...src,asOf:undefined,asOfBasis:'none',notes:`No ${exactGemini?.label ?? 'exact'} price evidence was recorded for the requested historical date.`};
    if(datedGemini?.datedPrices&&datedGemini.checkedAt)src={...src,sourceUrl:datedGemini.sourceEndpoint??src.sourceUrl,asOf:datedGemini.checkedAt,asOfBasis:'recorded-in-source',table:datedGemini.sourceTable,notes:datedGemini.note};
    const reviewed = exactContractFor(provider, model);
    if (reviewed?.reviewInput) src = { ...src, sourceUrl: reviewed.sources.find(s => s.endsWith('/pricing')) ?? reviewed.sources[0], asOf: reviewed.verifiedOn, asOfBasis: 'recorded-in-source', table: 'data/exactModelContracts.ts', notes: `Dated independent vendor review authorized by owner; evidence ${reviewed.reviewInput.commit}. Not builder first-party access or provider-live acceptance.` };
    const canonical = exactTextPrice(provider, model, { date: todayIso(now) });
    const api=canonical?.source==='provider-api'?providerApiPrice(provider,model,todayIso(now)):undefined;
    if(api)src={...src,asOf:api.checkedAt,asOfBasis:'provider-api',sourceEndpoint:api.sourceEndpoint,fetchedAt:api.fetchedAt,table:api.sourceTable,notes:api.note};
    const legacy = canonical || beforeArgonEvidence ? null : priceFor(provider, model);
    const p = canonical
      ? { rate: [canonical.input, canonical.output] as [number, number], how: 'exact' as const, note: canonical.note }
      : legacy?.how === 'exact' ? legacy
        : aliasRow(provider, model, now) ?? { rate: null, how: 'none' as const, note: pricingAlias(provider, model)?.basis === 'rolling'
          ? 'Rolling alias — the provider repoints it to whichever model is current, so there is no single pricing contract. Unknown by design.'
          : `Unknown · exact official rate not currently stored in LocAI.${legacy?.rate ? ` (A ${legacy.how} estimate exists but is not this exact id's published rate.)` : ''}` };
    const status: PriceStatus = p.rate ? 'exact' : 'unknown';
    /* a fixed alias is exact BY WAY OF its target; `match` says so. */
    const f = freshnessOf(src.asOf, now);
    return {
      provider, model, unit: 'text-tokens' as const,
      inputPerM: p.rate?.[0], outputPerM: p.rate?.[1], cachedInputPerM: p.rate ? canonical?.cachedInput ?? cachedFor(provider, model) : undefined,
      status, match: p.how, note: p.note, source: src, freshness: f.freshness, ageDays: f.ageDays,
    };
  });
}

export type PriceSortKey = 'input' | 'cached' | 'output';
/**
 * Cheapest → most expensive by ONE declared basis. Unknown prices sort last and
 * stay Unknown; no blended "universal" rate is invented.
 */
export function sortPriceRows(rows: PublishedPriceRow[], key: PriceSortKey, dir: 'asc' | 'desc' = 'asc'): PublishedPriceRow[] {
  const val = (r: PublishedPriceRow) => key === 'input' ? r.inputPerM : key === 'cached' ? r.cachedInputPerM : r.outputPerM;
  return [...rows].sort((a, b) => {
    const va = val(a), vb = val(b);
    if (va === undefined && vb === undefined) return `${a.provider}:${a.model}`.localeCompare(`${b.provider}:${b.model}`);
    if (va === undefined) return 1;
    if (vb === undefined) return -1;
    return dir === 'asc' ? va - vb : vb - va;
  });
}


/* v6.6.6.6 — creative prices are resolved by the canonical resolver. */
export { exactCreativePrice as publishedCreativePrice, type CreativePrice } from './exactPricing';
