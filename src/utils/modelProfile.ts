// ── modelProfile.ts (v6.4.2 §13/§14) — MODEL / CAPABILITY PROFILE ────────────
//
// Composes OVER the existing registries; it does not replace them. Catalogs,
// pricing tables and capability flags stay where they are — this layer gives a
// single shape to ask "what is true about this exact model, on this exact
// deployment, and how do we know?"
//
// Three rules the rest of the build depends on:
//
//   1. UNKNOWN STAYS UNKNOWN. There is no boolean `false` standing in for "we
//      did not check". A capability is `true`, `false` or `'unknown'`, and
//      `'unknown'` is never rendered as "unsupported".
//   2. EVIDENCE CLASSES DO NOT MIX. What the provider says, what an external
//      benchmark measured, and what LocAI observed are three separate records
//      that are never collapsed into one score.
//   3. A RELATED VARIANT IS NOT THIS MODEL. A benchmark for
//      `qwen3.8-flash-next` may be stored against that id and displayed as a
//      related variant, never attached to `qwen3.8-flash` as if exact.

import type { CloudProviderId } from '../globalNavigation';
import { ALIBABA_REGIONS, activeAlibabaProfile } from './providerConnections';
import { alibabaExactTextRate } from '../data/alibabaContracts';

export type Tri = true | false | 'unknown';

export interface ModalitySupport {
  text: Tri;
  image: Tri;
  video: Tri;
  audio: Tri;
  file: Tri;
}

export interface ToolSupport {
  functionCalling: Tri;
  structuredOutput: Tri;
  streaming: Tri;
  contextCache: Tri;
  /** Provider-hosted web search, as distinct from LocAI's own. */
  hostedWebSearch: Tri;
}

export interface ContextLimits {
  contextWindow?: number;
  maxInput?: number;
  maxOutput?: number;
  /** Chain-of-thought ceiling where the provider publishes one. */
  maxReasoning?: number;
}

/** What a charge is actually metered on. Not every model bills per token. */
/** `not-metered`: an EXPLICIT declaration that the model has no per-use charge (free tier / local / self-hosted) — representable as supported without inventing a dollar rate. */
export type PricingBasis = 'tokens' | 'image-tier' | 'video-seconds' | 'not-metered' | 'unknown';

export interface PricingTier {
  basis: PricingBasis;
  /** USD per 1M tokens. */
  inputPerMTok?: number;
  outputPerMTok?: number;
  cachedInputPerMTok?: number;
  cacheWritePerMTok?: number;
  /** USD per generated second, for video. */
  perSecond?: number;
  /** USD per image, for flat-rate image models. */
  perImage?: number;
  /** Free-text note where the provider's metering needs one. */
  note?: string;
}

/**
 * Time-of-day pricing (DeepSeek). Peak windows are UTC hour ranges on the
 * listed weekdays; everything else is off-peak.
 */
export interface TimeTieredPricing {
  offPeak: PricingTier;
  peak: PricingTier;
  peakWindowsUtc: Array<{ fromHour: number; toHour: number }>;
  /** 1 = Monday … 7 = Sunday. */
  peakDays: number[];
}

export interface ExternalEvidence {
  /** The EXACT model id the benchmark measured. */
  modelId: string;
  source: string;
  benchmark: string;
  /** Methodology version, because a score without one is not comparable. */
  version?: string;
  score?: number;
  throughputTps?: number;
  retrievedAt: string;
  url?: string;
  /** True when `modelId` is a sibling, not this model. Displayed as such. */
  relatedVariant?: boolean;
}

export interface ObservedEvidence {
  samples: number;
  taskClasses: string[];
  completionRate?: number;
  costPerSuccessUsd?: number;
  timePerSuccessMs?: number;
  retryRate?: number;
  verifierPassRate?: number;
  userAcceptanceRate?: number;
}

export type ModelLifecycle = 'ga' | 'preview' | 'deprecated' | 'retired';

/* ── v6.4.2 (§23) — WHAT THE PROVIDER CAN DO vs WHAT THIS ADAPTER DOES ───────
   `tools.streaming` describes the PROVIDER. It stays true for DeepSeek because
   the Responses API does stream — the fact is not wrong. What would be wrong is
   letting a surface infer from it that THIS APP streams DeepSeek, because the
   v6.4.2 adapter is deliberately one-shot: the event sequence was not retrieved
   and guessing it would have been worse than waiting.

   So adapter limits are recorded separately from provider capability. A loader,
   a Cancel affordance or a capability label must read `adapter`, not `tools`,
   when it is about to promise incremental output. */
export interface AdapterTransport {
  /** Does LocAI's adapter stream tokens, or return one settled response? */
  streaming: boolean;
  /** Can an in-flight request be aborted? One-shot requests still can. */
  cancellable: boolean;
  /** Stated in the UI wherever streaming would otherwise be implied. */
  note?: string;
}

export interface ModelProfile {
  /** Provider-native model id, exactly as the API expects it. */
  id: string;
  provider: CloudProviderId;
  label: string;
  lifecycle: ModelLifecycle;
  /** Deployment this profile describes. Absent = provider-global. */
  deployment?: { region?: string; scope?: string; workspaceScoped?: boolean };
  modalities: ModalitySupport;
  output: ModalitySupport;
  tools: ToolSupport;
  limits: ContextLimits;
  /** Creative services this model backs, if any. */
  creative?: Array<'text-to-image' | 'image-to-image' | 'text-to-video' | 'image-to-video' | 'first-last-frame' | 'reference-to-video'>;
  pricing?: PricingTier;
  timeTieredPricing?: TimeTieredPricing;
  /** The provider's own positioning language. Never converted into a number. */
  providerPositioning?: string;
  external?: ExternalEvidence[];
  observed?: ObservedEvidence;
  /** v6.4.2 — what THIS APP's adapter does, as distinct from the provider. */
  adapter?: AdapterTransport;
  /** Anything the provider documents as a hard constraint worth surfacing. */
  notes?: string[];
  /** v6.7 — hand-verified facts. Catalog seeding (`seedIncumbentProfiles`) must never overwrite a curated profile with
   *  a lesser, catalog-derived one whose modalities are all `unknown`. */
  curated?: boolean;
}

/** User-side overrides. Never merged into provider truth; applied at read time. */
export interface ModelPreference {
  disabled?: boolean;
  pinned?: boolean;
  note?: string;
}

const unknownModalities = (): ModalitySupport => ({ text: 'unknown', image: 'unknown', video: 'unknown', audio: 'unknown', file: 'unknown' });
const unknownTools = (): ToolSupport => ({ functionCalling: 'unknown', structuredOutput: 'unknown', streaming: 'unknown', contextCache: 'unknown', hostedWebSearch: 'unknown' });

/** A profile for a model we know exists but have not characterised. */
export function unknownProfile(provider: CloudProviderId, id: string, label = id): ModelProfile {
  return {
    id, provider, label, lifecycle: 'ga',
    modalities: { ...unknownModalities(), text: true },
    output: { ...unknownModalities(), text: true },
    tools: unknownTools(),
    limits: {},
  };
}

/* ── §14 — ALIBABA: REGION IS A FIRST-CLASS DIMENSION ────────────────────────
   The same model id resolves to a different price in Singapore than elsewhere,
   and is not offered at all in some regions. A single provider-level constant
   cannot express that, so pricing and availability are resolved from the
   connected deployment. */

/** Qwen3.8-Flash text pricing, per retrieved first-party region tables. */
export const QWEN_TEXT_PRICE_SINGAPORE: PricingTier = {
  basis: 'tokens', inputPerMTok: 0.15, outputPerMTok: 0.47, cachedInputPerMTok: 0.016, cacheWritePerMTok: 0.20,
};
export const QWEN_TEXT_PRICE_STANDARD: PricingTier = {
  basis: 'tokens', inputPerMTok: 0.113, outputPerMTok: 0.382, cachedInputPerMTok: 0.014, cacheWritePerMTok: 0.177,
};

/**
 * Region-resolved Qwen text pricing.
 *
 * Singapore is the premium tier; every other region shares the standard table.
 * The standard rates are provider-console-confirmed for Tokyo (2026-09-12):
 * $0.113/M input, $0.382/M output.
 */
export function qwenTextPricing(region: string): PricingTier {
  // Singapore is the most expensive region, not the default — see the research
  // pack. Inheriting the legacy dashscope-intl endpoint silently lands here.
  return region === 'ap-southeast-1' ? QWEN_TEXT_PRICE_SINGAPORE : QWEN_TEXT_PRICE_STANDARD;
}

/**
 * Per-region model availability.
 *
 * Retrieved from each model's own current endpoint list. Qwen Image 3.0 is NOT
 * offered in US Virginia; Wan 3.0 video is. Availability is therefore per
 * model, not per provider — a single Alibaba region switch cannot express it.
 */
export const ALIBABA_MODEL_REGIONS: Record<string, string[]> = {
  'qwen3.8-max':['ap-northeast-1'], 'qwen3.8-omni-flash':['ap-northeast-1'], 'qwen3.7-plus':['ap-northeast-1'], 'qwen3.7-flash':['ap-northeast-1'],
  'qwen-image-2.1-pro':['ap-northeast-1'],'wan2.7-image':['ap-northeast-1'],'wan2.7-t2v':['ap-northeast-1'],'wan2.7-i2v':['ap-northeast-1'],'wan2.7-r2v':['ap-northeast-1'],'wan2.7-videoedit':['ap-northeast-1'],
  'qwen3.8-flash': ALIBABA_REGIONS.map(r => r.value),
  'qwen-image-3.0': ['ap-southeast-1', 'cn-beijing', 'cn-hongkong', 'eu-central-1', 'ap-northeast-1'],
  'qwen-image-3.0-pro': ['ap-southeast-1', 'cn-beijing', 'cn-hongkong', 'eu-central-1', 'ap-northeast-1'],
  'wan3.0-video-prime': ALIBABA_REGIONS.map(r => r.value),
  'wan3.0-video': ALIBABA_REGIONS.map(r => r.value),
};

export function modelAvailableInRegion(modelId: string, region: string): Tri {
  const list = ALIBABA_MODEL_REGIONS[modelId];
  if (!list) return 'unknown';
  return list.includes(region);
}

/* ── DeepSeek time-tiered pricing (§24) ─────────────────────────────────────── */

/* ── v6.4.3 (§9) — EXACT PER-MODEL DEEPSEEK PRICING ──────────────────────────
   Provider-confirmed from the DeepSeek Models & Pricing console, 2026-09-12.
   v6.4.2 priced anything starting with `deepseek` at Flash rates, which would
   have under-reported V4 Pro by roughly 4.4x once it appeared in the selector.
   Peak is exactly double off-peak for both models; the windows are shared. */
const DEEPSEEK_PEAK_WINDOWS = [{ fromHour: 1, toHour: 4 }, { fromHour: 6, toHour: 10 }];
const DEEPSEEK_PEAK_DAYS = [1, 2, 3, 4, 5];

export const DEEPSEEK_FLASH_PRICING: TimeTieredPricing = {
  offPeak: { basis: 'tokens', inputPerMTok: 0.15, outputPerMTok: 0.60, cachedInputPerMTok: 0.003 },
  peak: { basis: 'tokens', inputPerMTok: 0.30, outputPerMTok: 1.20, cachedInputPerMTok: 0.006 },
  peakWindowsUtc: DEEPSEEK_PEAK_WINDOWS,
  peakDays: DEEPSEEK_PEAK_DAYS,
};

/** DeepSeek-V4-Pro-0813. Confirmed 2026-09-12; no vision. */
export const DEEPSEEK_V4_PRO_PRICING: TimeTieredPricing = {
  offPeak: { basis: 'tokens', inputPerMTok: 0.66, outputPerMTok: 1.98, cachedInputPerMTok: 0.022 },
  peak: { basis: 'tokens', inputPerMTok: 1.32, outputPerMTok: 3.96, cachedInputPerMTok: 0.044 },
  peakWindowsUtc: DEEPSEEK_PEAK_WINDOWS,
  peakDays: DEEPSEEK_PEAK_DAYS,
};

/**
 * Exact pricing for a DeepSeek model id.
 *
 * ⚠️ An unrecognised id returns `null` — Unknown — and must NOT fall back to
 * Flash. A wrong-but-plausible number is worse than an absent one, because it
 * settles into the ledger as if it were measured.
 */
export function deepSeekPricingFor(model: string): TimeTieredPricing | null {
  const id = (model ?? '').trim().toLowerCase();
  if (id === 'deepseek-flash') return DEEPSEEK_FLASH_PRICING;
  if (id === 'deepseek-v4-pro') return DEEPSEEK_V4_PRO_PRICING;
  return null;
}

export type PricingTierName = 'peak' | 'off-peak';

/**
 * Which tier a charge falls in. Exported so the spend receipt can RECORD the
 * tier rather than leaving a reader to re-derive it later, when "now" has moved.
 */
export function resolveTimeTier(p: TimeTieredPricing, at: Date = new Date()): PricingTierName {
  const day = at.getUTCDay() === 0 ? 7 : at.getUTCDay();
  if (!p.peakDays.includes(day)) return 'off-peak';
  const hour = at.getUTCHours();
  return p.peakWindowsUtc.some(w => hour >= w.fromHour && hour < w.toHour) ? 'peak' : 'off-peak';
}

export function tierFor(p: TimeTieredPricing, at: Date = new Date()): PricingTier {
  return resolveTimeTier(p, at) === 'peak' ? p.peak : p.offPeak;
}

/* ── Cost, with Unknown preserved ───────────────────────────────────────────── */

export interface CostResult {
  usd: number | null;
  /** 'measured' = provider rate applied. 'unknown' = no rate; never zero. */
  classification: 'measured' | 'derived' | 'unknown';
  tier?: PricingTierName;
  basis: PricingBasis;
  note?: string;
}

export function tokenCost(tier: PricingTier | undefined, inputTokens: number, outputTokens: number, cachedInputTokens = 0): CostResult {
  if (!tier || tier.basis !== 'tokens' || tier.inputPerMTok === undefined || tier.outputPerMTok === undefined) {
    // §21/§24 — Unknown must never silently become $0.
    return { usd: null, classification: 'unknown', basis: tier?.basis ?? 'unknown', note: 'No published rate for this model or deployment.' };
  }
  const billableInput = Math.max(0, inputTokens - cachedInputTokens);
  const cachedRate = tier.cachedInputPerMTok ?? tier.inputPerMTok;
  const usd = (billableInput / 1e6) * tier.inputPerMTok
    + (cachedInputTokens / 1e6) * cachedRate
    + (outputTokens / 1e6) * tier.outputPerMTok;
  return { usd: Math.round(usd * 1e9) / 1e9, classification: 'measured', basis: 'tokens' };
}

export function videoCost(tier: PricingTier | undefined, seconds: number): CostResult {
  if (!tier || tier.perSecond === undefined) {
    return { usd: null, classification: 'unknown', basis: 'video-seconds', note: 'No published per-second rate retrieved yet.' };
  }
  return { usd: Math.round(tier.perSecond * seconds * 1e9) / 1e9, classification: 'measured', basis: 'video-seconds' };
}

export function imageCost(tier: PricingTier | undefined, images: number): CostResult {
  if (!tier || tier.perImage === undefined) {
    return { usd: null, classification: 'unknown', basis: 'image-tier', note: 'No published per-image rate retrieved yet.' };
  }
  return { usd: Math.round(tier.perImage * images * 1e9) / 1e9, classification: 'measured', basis: 'image-tier' };
}

/* ── Registry ───────────────────────────────────────────────────────────────── */

const registry = new Map<string, ModelProfile>();
const key = (provider: CloudProviderId, id: string, region?: string) => `${provider}:${id}${region ? `@${region}` : ''}`;

export function registerProfile(p: ModelProfile): void {
  registry.set(key(p.provider, p.id, p.deployment?.region), p);
}

/**
 * Look up a profile, preferring a deployment-specific record and falling back to
 * the provider-global one with its pricing resolved for the region.
 */
export function profileFor(provider: CloudProviderId, id: string, region?: string): ModelProfile | null {
  const resolvedRegion = region ?? (provider === 'alibaba' ? activeAlibabaProfile()?.region : undefined);
  const exact = resolvedRegion ? registry.get(key(provider, id, resolvedRegion)) : undefined;
  if (exact) return exact;
  const base = registry.get(key(provider, id));
  if (!base) return null;
  if (!resolvedRegion || provider !== 'alibaba') return base;
  const rate = alibabaExactTextRate(id, resolvedRegion);
  return {
    ...base,
    deployment: { ...base.deployment, region: resolvedRegion, workspaceScoped: true },
    pricing: base.pricing?.basis === 'tokens' ? (rate ? {basis:'tokens',inputPerMTok:rate.input,outputPerMTok:rate.output,note:rate.note} : {basis:'tokens',note:'Exact pricing Unknown for this regional profile'}) : base.pricing,
  };
}

export function allProfiles(): ModelProfile[] {
  return [...registry.values()];
}

/** Hard eligibility for §37's recommendation engine. Unknown is not eligible. */
export function satisfies(p: ModelProfile, need: { modality?: keyof ModalitySupport; tool?: keyof ToolSupport; creative?: NonNullable<ModelProfile['creative']>[number]; region?: string }): boolean {
  if (need.modality && p.modalities[need.modality] !== true) return false;
  if (need.tool && p.tools[need.tool] !== true) return false;
  if (need.creative && !(p.creative ?? []).includes(need.creative)) return false;
  if (need.region && p.provider === 'alibaba' && modelAvailableInRegion(p.id, need.region) !== true) return false;
  return true;
}

/* ── §13/§14 (D13/D18) — TRI-STATE CAPABILITY, NOT A BOOLEAN ─────────────────
   Two kinds of registry now describe capability and they answer different
   questions:

     · The Model Profile carries the TRUTH about the provider, as `Tri`.
       `'unknown'` means "not yet verified from first-party documentation".
     · `TOOL_CAPABILITIES`, `MCP_SUPPORT` and `STRUCTURED_SUPPORT` are
       OPERATIONAL GATES: "does LocAI offer this control today". They are
       booleans because a control is either rendered or it is not.

   A gate saying `false` therefore does NOT mean the provider cannot do it. An
   absent hosted tool and a proven-unsupported hosted tool look identical to a
   boolean, and collapsing them is how "we have not checked" becomes "it does
   not work" in the UI.

   `capabilityState` keeps the distinction: the profile wins wherever it has an
   opinion, and the boolean gate is consulted only when no profile exists at all.
   Proven unsupported stays `false`; unresolved stays `'unknown'`. */

export type CapabilityVerdict =
  | { state: true; source: 'profile' | 'registry' }
  | { state: false; source: 'profile' | 'registry'; proven: boolean }
  | { state: 'unknown'; source: 'profile' | 'absent' };

/**
 * Resolve one tool capability for a model.
 *
 * `registryGate` is the app's operational boolean, passed in by the caller so
 * this module does not depend on the tool registries (which would be a cycle).
 * It is only consulted when there is no profile to ask.
 */
export function capabilityState(
  provider: CloudProviderId,
  model: string,
  tool: keyof ToolSupport,
  registryGate?: boolean,
  region?: string,
): CapabilityVerdict {
  const p = profileFor(provider, model, region);
  if (p) {
    const v = p.tools[tool];
    if (v === 'unknown') return { state: 'unknown', source: 'profile' };
    if (v === true) return { state: true, source: 'profile' };
    // A profile that says `false` says it on evidence — that is proven.
    return { state: false, source: 'profile', proven: true };
  }
  if (registryGate === undefined) return { state: 'unknown', source: 'absent' };
  return registryGate
    ? { state: true, source: 'registry' }
    // A bare gate cannot distinguish "unsupported" from "not offered yet".
    : { state: false, source: 'registry', proven: false };
}

/**
 * Does this app stream output for this model?
 *
 * Deliberately NOT `profile.tools.streaming` — that is the provider's
 * capability. A surface asking "should I show an incremental loader" must ask
 * this, or it will promise streaming the adapter does not do.
 */
export function adapterStreams(p: ModelProfile | null | undefined): boolean {
  if (!p) return false;
  if (p.adapter) return p.adapter.streaming;
  // No adapter record means the shared transport, which does stream.
  return p.tools.streaming === true;
}

/** Can an in-flight request be cancelled? One-shot requests still can. */
export function adapterCancellable(p: ModelProfile | null | undefined): boolean {
  return p?.adapter ? p.adapter.cancellable : true;
}

/** UI wording for a verdict. Never renders an unresolved capability as unsupported. */
export function capabilityLabel(v: CapabilityVerdict): string {
  if (v.state === true) return 'Supported';
  if (v.state === 'unknown') return 'Not yet verified';
  return v.proven ? 'Not supported' : 'Not offered here';
}

/** Hard eligibility: only a verified `true` satisfies a requirement (§37). */
export function capabilitySatisfies(v: CapabilityVerdict): boolean {
  return v.state === true;
}

/* ── v6.4.3 (§22) — CREW MODELS vs CREATIVE SERVICES ─────────────────────────
   ONE registry, two audiences. Models & Roles was offering GLM-Image and Wan as
   candidates for Reviewer and Lead, because a crew role picker and a creative
   service picker were reading the same undifferentiated list. An image
   generator cannot review a patch; offering it is not a neutral extra choice,
   it is a wrong answer presented as an option.

   The split is derived, not a second list: a model that outputs text is crew, a
   model that outputs an image or a video is a creative service. Nothing has to
   be tagged by hand, and a model added to either side classifies itself. */
export type ModelClass = 'crew' | 'creative';

export function modelClass(p: ModelProfile): ModelClass {
  if (p.output.image === true || p.output.video === true) return 'creative';
  if ((p.creative ?? []).length > 0) return 'creative';
  return 'crew';
}

export const isCrewModel = (p: ModelProfile): boolean => modelClass(p) === 'crew';
export const isCreativeService = (p: ModelProfile): boolean => modelClass(p) === 'creative';

/** Profiles for one audience. Role pickers default to `'crew'`. */
export function profilesByClass(cls: ModelClass): ModelProfile[] {
  return allProfiles().filter(p => modelClass(p) === cls);
}
