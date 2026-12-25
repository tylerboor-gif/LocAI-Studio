// ── hubModelContract.ts (v6.6.6.4 Gate D/E) — ONE RESOLVED ANSWER PER MODEL ───
//
// The Hub needs one answer to "what can this exact model do, what may I send
// it, and how do we know?". The facts already live in five places and this
// module does NOT copy any of them:
//
//   modelContract.resolveModelContract  → the resolved wire values every surface sends
//   modelCapabilities (temperature/effort/thinking, each now carrying a `basis`)
//   toolCapabilities.toolsFor           → provider-hosted tools per model
//   modelProfile.profileFor             → modalities, limits, lifecycle (tri-state)
//   audioWorker                         → audio input + audio-every-request truth
//   hubPlanContract                     → structured output reachable on the Hub route
//   pricing.priceFor                    → published list rate, and how it matched
//
// It COMPOSES them, on top of the canonical contract rather than beside it (it
// lives in its own module only because audioWorker → senders → modelContract
// would otherwise form an import cycle on the send path).
//
// ⚠️ FIRST-CLASS UNKNOWN. A registry that fell through to its default is not a
// fact. `basis: 'fallthrough'` becomes `unknown` here, and an unknown control is
// never offered as a working one. Unknown is never "free", never "not exposed",
// never "unsupported", and never inherited from the provider family.

import { fastModeOf } from './fastMode';
import { resolveModelContract, resolveProductionRequest, type ThinkingMode } from './modelContract';
import {
  effortFor, effortAllowedWithoutThinking, temperatureFor, thinkingFor,
  type Effort, type PolicyBasis, type Provider,
} from './modelCapabilities';
import { toolsFor } from './toolCapabilities';
import { profileFor, type Tri } from './modelProfile';
import { workerAcceptsAudio, workerRequiresAudioEachRequest } from './audioWorker';
import { planStructuredOutputFor } from './hubPlanContract';
import { canonicalTextRates } from './exactPricing';
import { priceFor, type PriceProvider } from './pricing';
import { seedProviderProfiles } from './providerProfiles';
import { exactContractFor, type ExactModelContract } from '../data/exactModelContracts';
import { seedStaticIncumbentProfilesIfMissing } from './incumbentProfiles';
import { OPENAI_CHAT_FALLBACK } from './openai';
import { FALLBACK_CHAT as GEMINI_FALLBACK_CHAT } from './gemini';
import { FALLBACK_CLAUDE_CHAT } from './anthropic';
import { FALLBACK_KIMI_CHAT } from './kimi';
import type { ProviderKey } from '../types';
import type { CloudProviderId } from '../globalNavigation';

export type Truth = 'supported' | 'unsupported' | 'unknown';
export interface Fact { value: Truth; source: string }
export type Modality = 'text' | 'image' | 'audio' | 'video' | 'file';
export const MODALITIES: readonly Modality[] = ['text', 'image', 'audio', 'video', 'file'];

export interface TemperatureControl {
  state: 'adjustable' | 'fixed' | 'rejected' | 'unknown';
  fixed?: number;
  basis: PolicyBasis;
  reason?: string;
}
export interface EffortControl {
  state: 'ladder' | 'none' | 'unknown';
  levels: Effort[];
  fallback?: Effort;
  basis: PolicyBasis;
  reason?: string;
}
export interface ThinkingControl {
  state: 'adaptive' | 'budget' | 'always-on' | 'none' | 'unknown';
  canDisable: boolean;
  minBudget: number;
  basis: PolicyBasis;
  reason?: string;
}

export interface HubModelContract {
  provider: Provider;
  model: string;
  /** A profile exists for this exact id (static or seeded from a live catalog). */
  profiled: boolean;
  lifecycle: string;
  input: Record<Modality, Fact>;
  output: Record<Modality, Fact>;
  /** GPT-Audio-style: the model rejects a request with no audio in it. */
  audioEveryRequest: boolean;
  functionCalling: Fact;
  /** LocAI's contained-workspace file tools reach this model on the Hub route. */
  workspaceWrite: Fact;
  /** Provider-native structured output reachable through the Hub transport. */
  structuredOutput: Fact;
  hostedTools: Array<{ id: string; label: string }>;
  controls: { temperature: TemperatureControl; effort: EffortControl; thinking: ThinkingControl };
  /** Couplings between controls, in plain words, exactly as the registry enforces them. */
  exclusions: string[];
  limits: { contextWindow?: number; maxOutput?: number; outputLimit?: ExactModelContract['outputLimit'] };
  pricing: { inputPerM?: number; outputPerM?: number; how: 'exact' | 'prefix' | 'family' | 'none'; note?: string };
  /** Field paths that are Unknown — for the census and the role card. */
  unknowns: string[];
  /** Places two sources disagree about this model. */
  contradictions: string[];
  /** v6.6.6.5 Gate B — present only when an exact, source-verified contract exists for THIS id. */
  exact?: Pick<ExactModelContract, 'verifiedOn' | 'sources' | 'restrictions' | 'unknowns' | 'released' | 'retirement' | 'defaultEffort' | 'pricing'>;
}

const priceKey = (p: Provider): PriceProvider => (p === 'openai' ? 'gpt' : p) as PriceProvider;
const tri = (v: Tri | undefined, source: string): Fact => ({
  value: v === true ? 'supported' : v === false ? 'unsupported' : 'unknown',
  source: v === undefined ? 'no profile records this' : source,
});

function temperatureControl(provider: Provider, model: string): TemperatureControl {
  const t = temperatureFor(provider, model);
  const basis = t.basis ?? 'fallthrough';
  if (basis === 'fallthrough') return { state: 'unknown', basis, reason: 'No LocAI rule records whether this model accepts a caller temperature.' };
  if (t.supported) return { state: 'adjustable', basis, reason: t.reason };
  if (t.fixed !== undefined) return { state: 'fixed', fixed: t.fixed, basis, reason: t.reason };
  return { state: 'rejected', basis, reason: t.reason };
}

function effortControl(provider: Provider, model: string): EffortControl {
  const e = effortFor(provider, model);
  const basis = e.basis ?? 'fallthrough';
  if (basis === 'fallthrough') return { state: 'unknown', levels: [], basis, reason: 'No LocAI rule records this model\'s reasoning-effort ladder.' };
  return e.levels.length
    ? { state: 'ladder', levels: [...e.levels], fallback: e.fallback, basis, reason: e.reason }
    : { state: 'none', levels: [], basis, reason: e.reason };
}

function thinkingControl(provider: Provider, model: string): ThinkingControl {
  const t = thinkingFor(provider, model);
  const basis = t.basis ?? 'fallthrough';
  if (exactContractFor(provider, model)?.thinking === 'adaptive-default') return { state: 'adaptive', canDisable: t.canDisable, minBudget: 0, basis, reason: t.reason };
  if (basis === 'fallthrough') return { state: 'unknown', canDisable: false, minBudget: 0, basis, reason: 'No LocAI rule records which thinking form this model takes.' };
  if (!t.supported && t.style === 'adaptive') return { state: 'always-on', canDisable: false, minBudget: 0, basis, reason: t.reason };
  if (!t.supported) return { state: 'none', canDisable: false, minBudget: 0, basis, reason: t.reason };
  return { state: t.style === 'budget' ? 'budget' : 'adaptive', canDisable: t.canDisable, minBudget: t.minBudget, basis, reason: t.reason };
}

/** The one Hub answer for an exact provider/model. Pure: no network, no store writes beyond idempotent profile seeding. */
export function hubModelContract(provider: Provider, model: string): HubModelContract {
  seedProviderProfiles();
  seedStaticIncumbentProfilesIfMissing({ gpt: OPENAI_CHAT_FALLBACK, kimi: FALLBACK_KIMI_CHAT, gemini: GEMINI_FALLBACK_CHAT, anthropic: FALLBACK_CLAUDE_CHAT });
  const profile = profileFor(provider as CloudProviderId, model);
  const audioEvery = workerRequiresAudioEachRequest({ provider: provider === 'openai' ? 'gpt' : provider, model });
  const audioIn = workerAcceptsAudio({ provider: provider === 'openai' ? 'gpt' : provider, model });
  const contradictions: string[] = [];

  /* v6.6.6.5 Gate B — an exact contract is authoritative for its own facts. */
  const exact = exactContractFor(provider, model);
  const exactSrc = exact ? `exact contract (${exact.sources[0]}, verified ${exact.verifiedOn})` : '';
  const input = Object.fromEntries(MODALITIES.map(m => [m, exact
    ? { value: exact.input.includes(m) ? 'supported' : 'unsupported', source: exactSrc } as Fact
    : tri(profile?.modalities[m], `modelProfile ${profile?.id ?? ''}`.trim())])) as Record<Modality, Fact>;
  const output = Object.fromEntries(MODALITIES.map(m => [m, exact
    ? { value: exact.output.includes(m) ? 'supported' : 'unsupported', source: exactSrc } as Fact
    : tri(profile?.output[m], `modelProfile ${profile?.id ?? ''}`.trim())])) as Record<Modality, Fact>;
  /* Audio input on the HUB route is proven per exact worker, independent of any
     profile. A profile that disagrees is a contradiction worth surfacing. */
  if (audioIn) {
    if (input.audio.value === 'unsupported') contradictions.push('input.audio: profile says no, but audioWorker proves this exact Hub audio worker.');
    input.audio = { value: 'supported', source: 'audioWorker HUB_AUDIO_WORKERS (proven Hub audio route)' };
  }
  /* v6.8.8.13 s5 (B1). Cause: GPT-6.3 Astra is the first chat record that takes audio, and a record's own input list was read as the
     Hub's. A model may take audio while the Hub has no proven way to send it any, so an audio task is never seated on it. */
  if (!audioIn && exact?.input.includes('audio')) input.audio = { value: 'unknown', source: 'The model takes audio; the Hub has no proven route that sends this model any (audioWorker HUB_AUDIO_WORKERS).' };
  if (audioEvery) {
    /* A text-only Hub turn is rejected before dispatch for this model. */
    input.text = { value: 'supported', source: 'audioWorker — text only alongside audio' };
  }

  const functionCalling = tri(profile?.tools.functionCalling, `modelProfile ${model} tools.functionCalling`);
  const workspaceWrite: Fact = audioEvery
    ? { value: 'unsupported', source: 'Hub audio turns carry no file tools (hub.ts runHubWorkerTurn), and this model rejects text-only turns.' }
    : functionCalling.value === 'supported'
      ? { value: 'supported', source: 'Hub passes contained-workspace file tools on every text wire; model function calling is verified.' }
      : { value: functionCalling.value, source: `Workspace writes need function calling, which is ${functionCalling.value} for this model.` };
  const structured = planStructuredOutputFor(provider, model);
  const structuredOutput: Fact = { value: structured.native ? 'supported' : 'unsupported', source: structured.reason };

  const temperature = temperatureControl(provider, model);
  const effort = effortControl(provider, model);
  const thinking = thinkingControl(provider, model);

  const exclusions: string[] = [];
  if (provider === 'anthropic' && thinking.state === 'budget') exclusions.push('Extended thinking on fixes temperature at 1.');
  if (provider === 'anthropic' && effort.state === 'ladder' && effort.levels.some(l => !effortAllowedWithoutThinking(l))) exclusions.push('Extra and Max effort require thinking on.');
  if (provider === 'deepseek') exclusions.push('Reasoning owns sampling while active — temperature applies only with effort None.');
  if (thinking.state === 'always-on') exclusions.push('Thinking is always on and cannot be switched off.');

  const price = priceFor(priceKey(provider), model);
  /* Only a settlement-grade price is a claim. `family`/`prefix` matches are
     assumed rates (e.g. the Alibaba pre-connection Singapore upper bound) and
     region-specific profiles legitimately differ from them. */
  if (price.how === 'exact' && profile?.pricing?.inputPerMTok !== undefined && price.rate && Math.abs(profile.pricing.inputPerMTok - price.rate[0]) > 1e-9 && profile.pricing.basis === 'tokens') {
    contradictions.push(`pricing.input: profile ${profile.pricing.inputPerMTok} vs pricing.ts ${price.rate[0]} ($/M).`);
  }

  const unknowns: string[] = [];
  for (const m of MODALITIES) if (input[m].value === 'unknown') unknowns.push(`input.${m}`);
  if (functionCalling.value === 'unknown') unknowns.push('functionCalling');
  if (temperature.state === 'unknown') unknowns.push('controls.temperature');
  if (effort.state === 'unknown') unknowns.push('controls.effort');
  if (thinking.state === 'unknown') unknowns.push('controls.thinking');
  if (!price.rate) unknowns.push('pricing');
  /* v6.6.6.6 Gate E4 — only an UNKNOWN limit is Unknown; "no text output limit" is a fact. */
  if (exact && exact.outputLimit.kind === 'unknown') unknowns.push('limits.maxOutput');
  if (exact?.pricing.fastMode.status === 'unknown') unknowns.push('pricing.fastMode');
  /* E5 — facts only the exact contract can state (others' tri-states are already above). */
  if (exact && exact.params.temperature === 'unknown' && !unknowns.includes('controls.temperature')) unknowns.push('controls.temperature');

  return {
    provider, model, profiled: !!profile || !!exact, lifecycle: exact ? 'active' : profile?.lifecycle ?? 'unknown',
    input, output, audioEveryRequest: audioEvery, functionCalling, workspaceWrite, structuredOutput,
    hostedTools: toolsFor(provider as ProviderKey, model).map(t => ({ id: t.id, label: t.label })),
    controls: { temperature, effort, thinking }, exclusions,
    limits: exact ? { contextWindow: exact.contextWindow, maxOutput: exact.maxOutput, outputLimit: exact.outputLimit } : { contextWindow: profile?.limits.contextWindow, maxOutput: profile?.limits.maxOutput },
    pricing: { inputPerM: price.rate?.[0], outputPerM: price.rate?.[1], how: price.how, note: price.note },
    unknowns, contradictions,
    ...(exact ? { exact: { verifiedOn: exact.verifiedOn, sources: exact.sources, restrictions: exact.restrictions, unknowns: exact.unknowns, released: exact.released, retirement: exact.retirement, defaultEffort: exact.defaultEffort, pricing: exact.pricing } } : {}),
  };
}

// ── Gate E — durable requested config → the SAME production resolver ────────

/** What an owner asked for on a Hub role. LocAI vocabulary, never provider wire syntax. */
export interface HubRequestedConfig {
  temperature?: number;
  effort?: Effort;
  thinkingMode?: ThinkingMode;
  /** v6.6.6.6 Gate E3 — admitted only where the exact contract prices Fast Mode and declares its wire shape. */
  speed?: 'fast';
}

export interface HubRequestResolution {
  requested: HubRequestedConfig;
  /** What actually goes to `resolveProductionRequest` after the contract's gate. */
  admitted: HubRequestedConfig;
  /** Each requested field that was not admitted, and exactly why. */
  dropped: Array<{ field: keyof HubRequestedConfig; value: unknown; reason: string }>;
  /** The production wire fields — identical to what every other surface would send for `admitted`. */
  production: ReturnType<typeof resolveProductionRequest>;
}

/**
 * Validate a role's requested config against the exact model contract, then
 * resolve it through `resolveProductionRequest` — the one resolver Projects,
 * Roundtable and Interact already use. Nothing here builds a provider
 * request by hand. Unknown or unsupported fields are DROPPED with a reason, so a
 * receipt can never claim a parameter was used that was not sent.
 */
/* v6.8.8.4 Gate C (C7). Cause: every Hub call reserved money for the model's whole output allowance (65,536 tokens on many
   models), so a planning call or a two-line review reserved what a whole code generation would, and jobs stopped on their
   limit before writing anything. The output allowance now follows the task's class; a task that declares its own need
   (`requiredOutputTokens`, the plan's outputRequirement) gets that instead. Hard Stop stays exact (the wallet still caps it). */
export type HubTaskClass = 'planning' | 'check-script' | 'review' | 'code-edit' | 'generation';
export const OUTPUT_CAP_BY_CLASS: Readonly<Record<HubTaskClass, number>> = Object.freeze({ planning: 16_384, 'check-script': 8_192, review: 8_192, 'code-edit': 32_768, generation: Number.POSITIVE_INFINITY });
/** The output tokens a call of this class may reserve: the class's cap, or the task's own declared need, never above the model's. */
export function classOutputCap(taskClass: HubTaskClass | undefined, requiredOutputTokens?: number): number {
  if (requiredOutputTokens != null && Number.isFinite(requiredOutputTokens) && requiredOutputTokens > 0) return Math.ceil(requiredOutputTokens);
  return taskClass ? OUTPUT_CAP_BY_CLASS[taskClass] : Number.POSITIVE_INFINITY;
}
export function resolveHubRequest(provider: Provider, model: string, requested: HubRequestedConfig | undefined, allowance?: {remainingUsd:number;inputTokenUpperBound:number}, shape?: { taskClass?: HubTaskClass; requiredOutputTokens?: number; /** the job has not approved unknown spend: a request may not go out without a bound */ mustBeBounded?: boolean }): HubRequestResolution {
  const c = hubModelContract(provider, model);
  const req = requested ?? {};
  const admitted: HubRequestedConfig = {};
  const dropped: HubRequestResolution['dropped'] = [];

  if (req.thinkingMode !== undefined) {
    const t = c.controls.thinking;
    const ok = (t.state === 'adaptive' && (req.thinkingMode === 'adaptive' || (req.thinkingMode === 'off' && t.canDisable)))
      || (t.state === 'budget' && (req.thinkingMode === 'budget' || (req.thinkingMode === 'off' && t.canDisable)));
    if (ok) admitted.thinkingMode = req.thinkingMode;
    else dropped.push({ field: 'thinkingMode', value: req.thinkingMode, reason: t.state === 'unknown' ? 'Thinking support for this model is unknown.' : (t.reason ?? `This model takes ${t.state} thinking.`) });
  }
  if (req.effort !== undefined) {
    const e = c.controls.effort;
    if (e.state === 'ladder' && e.levels.includes(req.effort)) {
      if (provider === 'anthropic' && admitted.thinkingMode === 'off' && !effortAllowedWithoutThinking(req.effort)) {
        dropped.push({ field: 'effort', value: req.effort, reason: `${req.effort} effort requires thinking on; thinking is off for this role.` });
      } else admitted.effort = req.effort;
    } else {
      dropped.push({ field: 'effort', value: req.effort, reason: e.state === 'unknown' ? 'This model\'s effort ladder is unknown.' : e.state === 'none' ? (e.reason ?? 'This model takes no effort control.') : `${req.effort} is not on this model's ladder (${e.levels.join(', ')}).` });
    }
  }
  if (req.temperature !== undefined) {
    const t = c.controls.temperature;
    const thinkingFixes = provider === 'anthropic' && c.controls.thinking.state === 'budget' && admitted.thinkingMode !== 'off';
    const deepseekReasoning = provider === 'deepseek' && (admitted.effort ?? c.controls.effort.fallback) !== 'none';
    if (!Number.isFinite(req.temperature) || req.temperature < 0 || req.temperature > 2) {
      dropped.push({ field: 'temperature', value: req.temperature, reason: 'Temperature must be between 0 and 2.' });
    } else if (t.state !== 'adjustable') {
      dropped.push({ field: 'temperature', value: req.temperature, reason: t.state === 'unknown' ? 'Whether this model accepts a caller temperature is unknown.' : (t.reason ?? `Temperature is ${t.state} for this model.`) });
    } else if (thinkingFixes) {
      dropped.push({ field: 'temperature', value: req.temperature, reason: 'Extended thinking is on, which fixes temperature at 1.' });
    } else if (deepseekReasoning) {
      dropped.push({ field: 'temperature', value: req.temperature, reason: 'DeepSeek reasoning owns sampling; set effort to None to use temperature.' });
    } else admitted.temperature = req.temperature;
  }
  if (req.speed !== undefined) {
    // v6.8.8.12 s2A (A2): the one per-model answer (fastMode.ts), for Anthropic, OpenAI and Google alike.
    const f = fastModeOf(provider, model);
    if (f.offered) admitted.speed = 'fast'; else dropped.push({ field: 'speed', value: req.speed, reason: f.reason });
  }
  let maxTokens:number|undefined;
  const cap=classOutputCap(shape?.taskClass,shape?.requiredOutputTokens);
  // The class only ever LOWERS a reservation: where the production default is already below the cap, it is left as it is.
  if(Number.isFinite(cap)){const def=resolveProductionRequest(provider,model,admitted,'hub').maxTokens??c.limits.maxOutput??Infinity;if(def>cap)maxTokens=Math.min(cap,c.limits.maxOutput??Infinity);}
  if(allowance && Number.isFinite(allowance.remainingUsd)) {
    const exact=canonicalTextRates(provider,model,allowance.inputTokenUpperBound,{fast:admitted.speed==='fast'});
    if(exact && exact.rates.output>0) {
      const rates=exact.rates;
      const inputRate=Math.max(rates.input,('cacheWrite' in rates?rates.cacheWrite:0)??0,('cacheWrite1h' in rates?rates.cacheWrite1h:0)??0);
      const headroom=allowance.remainingUsd-allowance.inputTokenUpperBound*inputRate/1e6;
      const derived=Math.floor(Math.max(0,headroom)*1e6/rates.output);
      const native=c.limits.maxOutput;
      maxTokens=Math.min(derived,native??Infinity,cap);
    }
  }
  /* v6.8.8.12 Gate Z.0: Grok 4.7 documents no output limit, only a default (128,000). A task that asked for no cap sent none, so its
     request had no bound and the broker refused a priced model as "pricing unknown". Where unknown spend is not approved the
     provider's own default is sent as a real cap; where it is, nothing is capped, as before. */
  const limit=exactContractFor(provider,model)?.outputLimit;
  if(maxTokens===undefined&&shape?.mustBeBounded&&limit?.kind==='unlimited'&&limit.defaultTokens&&resolveProductionRequest(provider,model,admitted,'hub').maxTokens==null)maxTokens=Math.max(limit.defaultTokens,shape.requiredOutputTokens??0);
  const production=resolveProductionRequest(provider,model,maxTokens===undefined?admitted:{...admitted,maxTokens},'hub');
  // A provider-required minimum/thinking budget cannot silently exceed a wallet.
  // The caller rejects it before dispatch; the broker independently checks the wire.
  return { requested:req,admitted,dropped,production };

}

/** The canonical contract, for callers that need eligibility/roster truth alongside. */
export { resolveModelContract };
