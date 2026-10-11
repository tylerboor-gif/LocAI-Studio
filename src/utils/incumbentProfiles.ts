// ── incumbentProfiles.ts (v6.4.3 §21) — PROFILES AS A VIEW, NOT A DATABASE ───
//
// v6.4.2 seeded ModelProfiles by hand for the three new providers, which was
// right for three models and wrong as a general answer: most Models & Roles
// cards for the five incumbents read "detailed profile not seeded" and "pricing
// unknown", because nobody had retyped fifty cards — and nobody should.
//
// Every fact those cards need already exists in this app, in registries that
// are already maintained and already correct:
//
//   CHAT_MODELS / provider catalogs → id, label, vision, reasoning effort
//   utils/pricing                   → per-model or per-family rates
//   utils/toolCapabilities          → hosted tools per provider
//   utils/structuredOutput          → structured output gate
//   utils/mcp                       → remote MCP gate
//
// So this composes rather than duplicates. The ModelProfile layer becomes a
// VIEW over existing truth: adding a model to the catalog gives it a profile,
// and correcting a price in one table corrects it everywhere.
//
// ⚠️ UNKNOWN STILL MEANS UNKNOWN. Where a registry genuinely has nothing to say
// — a context window this app never recorded, a capability never verified — the
// composed profile carries `'unknown'`, not a confident default. The point of
// §21 is to stop reporting Unknown where LocAI DOES know, not to invent facts.

import { CHAT_MODELS, type ChatModelInfo, type ProviderKey } from '../types';
import { supportedCatalogIds } from './hubRoster';
import { priceFor, type PriceProvider } from './pricing';
import { TOOL_CAPABILITIES } from './toolCapabilities';
import { STRUCTURED_SUPPORT } from './structuredOutput';
import { MCP_SUPPORT } from './mcp';
import { supportsTools } from './appTools';
import { profileFor, registerProfile, type ModelProfile, type Tri, type PricingTier } from './modelProfile';
import type { CloudProviderId } from '../globalNavigation';

/** Catalog entries this app holds for a provider, in the shared shape. */
export interface IncumbentCatalog {
  provider: CloudProviderId;
  /** The pricing vocabulary's id for this provider. */
  priceKey: PriceProvider;
  /** The capability-registry vocabulary's id. */
  toolKey: ProviderKey;
  models: ChatModelInfo[];
}

/** Hosted tools the registry lists for a provider, as a tri-state. */
function hostedTool(toolKey: ProviderKey, id: string): Tri {
  const specs = TOOL_CAPABILITIES[toolKey] ?? [];
  // A registry entry is positive evidence. Its absence is NOT proof of absence,
  // so an unlisted tool is 'unknown' rather than false — except where the
  // provider list is deliberately empty, which the caller handles.
  return specs.some(t => t.id === id) ? true : 'unknown';
}

/**
 * Compose one profile from what the registries already know.
 *
 * Every field is sourced, and anything unsourced stays `'unknown'`.
 */
export function composeIncumbentProfile(cat: IncumbentCatalog, m: ChatModelInfo): ModelProfile {
  const price = priceFor(cat.priceKey, m.id);
  /* The catalog's own per-million figures are the most specific thing this app
     holds; `priceFor` is the fallback for models priced by family. Neither is
     invented, and when both are silent the tier carries no rate at all. */
  const pricing: PricingTier | undefined = Number.isFinite(m.inputPricePerM) && Number.isFinite(m.outputPricePerM)
    ? {
      basis: 'tokens',
      inputPerMTok: m.inputPricePerM,
      outputPerMTok: m.outputPricePerM,
      ...(m.cachedInputPricePerM !== undefined ? { cachedInputPerMTok: m.cachedInputPricePerM } : {}),
    }
    : price.rate
      ? { basis: 'tokens', inputPerMTok: price.rate[0], outputPerMTok: price.rate[1], note: price.note }
      : { basis: 'unknown', note: 'No published rate in any registry this app holds.' };

  return {
    id: m.id,
    label: m.label,
    provider: cat.provider,
    lifecycle: 'ga',
    curated: price.how === 'exact' && supportedCatalogIds(cat.provider).has(m.id),
    modalities: {
      text: true,
      /* v6.6.6.4 Gate D — vision is a catalog fact ONLY where the catalog records
         it per model (xAI's CHAT_MODELS). App maps GPT with a hard-coded
         `false` and Claude/Gemini with no field at all, so for them "not true"
         means "not recorded" — Unknown, never No. */
      image: m.supportsVision === true ? true : (cat.provider === 'xai' && m.supportsVision === false ? false : 'unknown'),
      video: 'unknown',
      audio: 'unknown',
      file: 'unknown',
    },
    output: { text: true, image: false, video: false, audio: false, file: false },
    tools: {
      /* v6.6.6.4 Gate D — function calling is VERIFIED by the appTools allow-list
         (a deliberate, tested list). A model outside it is not proven either
         way: Unknown, not a blanket true. */
      functionCalling: supportsTools(m.id) ? true : 'unknown',
      structuredOutput: STRUCTURED_SUPPORT[cat.toolKey] === true ? true : 'unknown',
      streaming: true,
      contextCache: m.cachedInputPricePerM !== undefined ? true : 'unknown',
      hostedWebSearch: hostedTool(cat.toolKey, 'webSearch'),
    },
    // Context limits are not in this app's catalogs, so they stay unsaid.
    limits: {},
    pricing,
    providerPositioning: m.description,
    notes: [
      m.supportsReasoningEffort ? 'Exposes a reasoning-effort control.' : '',
      MCP_SUPPORT[cat.toolKey] ? 'Accepts remote MCP servers.' : '',
      'Profile composed from this app\'s own catalog, pricing and capability registries.',
    ].filter(Boolean),
  };
}

/**
 * Seed every incumbent model from the catalogs supplied by the caller.
 *
 * The caller owns the catalogs because they are assembled in App from live
 * provider fetches (GPT's `/v1/models`, Gemini's list) as well as static
 * tables; this module must not reach for them and get a stale copy.
 */
export function seedIncumbentProfiles(catalogs: IncumbentCatalog[]): number {
  let seeded = 0;
  for (const cat of catalogs) {
    for (const m of cat.models) {
      if (!m?.id) continue;
      if (profileFor(cat.provider, m.id)?.curated) continue;   // v6.7 — verified facts outrank catalog inference
      registerProfile(composeIncumbentProfile(cat, m));
      seeded += 1;
    }
  }
  return seeded;
}

/** xAI's catalog is static in this app, so it can be seeded without App. */
export const XAI_CATALOG: IncumbentCatalog = {
  provider: 'xai', priceKey: 'xai', toolKey: 'xai', models: CHAT_MODELS,
};

/**
 * v6.6.6.4 Gate D — the ONE assembly of incumbent catalogs, used by App (with
 * live lists) and by the Hub model census (with the static fallbacks). Same
 * mapping either way, so the census audits exactly what the app seeds.
 */
export function hubIncumbentCatalogs(lists: {
  gpt: ReadonlyArray<{ id: string; label?: string }>;
  kimi: ReadonlyArray<{ id: string; label?: string }>;
  gemini: ReadonlyArray<{ id: string; label?: string }>;
  anthropic: ReadonlyArray<{ id: string; label?: string }>;
}): IncumbentCatalog[] {
  return [
    XAI_CATALOG,
    { provider: 'kimi', priceKey: 'kimi', toolKey: 'kimi', models: lists.kimi as never },
    { provider: 'openai', priceKey: 'gpt', toolKey: 'openai', models: lists.gpt as never },
    { provider: 'gemini', priceKey: 'gemini', toolKey: 'gemini', models: lists.gemini as never },
    { provider: 'anthropic', priceKey: 'anthropic', toolKey: 'anthropic', models: lists.anthropic as never },
  ];
}

/**
 * v6.6.6.4 Gate D/F — the contract must not depend on WHEN App's effect runs.
 * Seeds the static fallback catalogs through the same composer, but only for
 * ids that have no profile yet, so live-seeded profiles are never overwritten.
 */
let staticSeeded = false;
export function seedStaticIncumbentProfilesIfMissing(lists: Parameters<typeof hubIncumbentCatalogs>[0]): void {
  if (staticSeeded) return;
  staticSeeded = true;
  for (const cat of hubIncumbentCatalogs(lists)) {
    for (const m of cat.models) {
      if (!m?.id || profileFor(cat.provider, m.id)) continue;
      registerProfile(composeIncumbentProfile(cat, m));
    }
  }
}
