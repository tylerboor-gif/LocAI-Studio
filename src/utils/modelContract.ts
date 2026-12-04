// ── modelContract.ts (v6.5.1) — ONE RESOLVED REQUEST FROM EXISTING REGISTRIES ─
// Surfaces consume this. They do not invent temperature, thinking, output-cap
// or eligibility. Provider transports still own the wire; this owns the values
// they are allowed to send.

import { clampThinkingBudget } from './anthropic';
import {
  effortFor, modelConfiguration, temperatureFor, thinkingBudgetFor, thinkingFor,
  type Effort, type Provider,
} from './modelCapabilities';
import { providerSelectable, resolveRoster, type RosterEntry } from './rosters';
import type { ProviderConnection } from './providerConnections';
import { toolsFor } from './toolCapabilities';
import type { ProviderKey } from '../types';
import { exactContractFor } from '../data/exactModelContracts';
import { GEMINI_NEON } from '../data/geminiArgonContract';

export type ContractSurface = 'interact' | 'projects' | 'roundtable' | 'hub' | 'squad' | 'compare';
export type OutputCapMode = 'required' | 'optional' | 'provider-managed' | 'unsupported';
export type ThinkingMode = 'adaptive' | 'budget' | 'off';

export interface OutputCapPolicy {
  mode: OutputCapMode;
  wireName?: 'max_tokens' | 'max_completion_tokens' | 'maxOutputTokens';
  min?: number;
  max?: number;
  nativeDefault?: number | 'omit';
}

/* ── v6.8.2.1 Lane A — DOES THE TRANSMITTED CAP ALSO BOUND REASONING/THINKING TOKENS? ─────────────────────
   Only first-party-documented answers are `documented`. Everything else is `unverified` and LocAI does NOT treat an
   unreported request on that wire as bounded by its cap (its exposure stays Unknown). Evidence:
   docs/qualification/V6_8_2_1_OUTPUT_CAP_CONTRACTS.md. */
export type ReasoningCapSemantics = 'documented' | 'unverified';
export function reasoningWithinCap(provider: string, model?: string, endpoint?: string): ReasoningCapSemantics {
  const p = provider === 'gpt' ? 'openai' : provider === 'claude' ? 'anthropic' : provider;
  // OpenAI: max_completion_tokens / max_output_tokens are "an upper bound … including visible output tokens and reasoning tokens".
  // Anthropic: thinking.budget_tokens must be below max_tokens; thinking is billed within max_tokens.
  // Moonshot/Kimi thinking-models guide (platform.kimi.ai/docs/guide/use-thinking-models.md, 2026-10-09): reasoning_content +
  // content ≤ max_tokens; the Chat API reference names max_tokens a deprecated alias of max_completion_tokens (sent since v6.8.2.2).
  // 2026-10-09 targeted first-party verification: DeepSeek Responses explicitly includes reasoning; Google Interactions hard cutoff includes thought tokens.
  if(p==='deepseek' && ['deepseek-flash','deepseek-v4-pro'].includes(model ?? '') && /\/responses$/.test(endpoint ?? '')) return 'documented';
  // gemini-4-neon: the brief says its output cap is sent as generation_config.max_output_tokens on the Interactions API
  // (Google's guide, 2026-12-03); the thought-token rule above is the Interactions endpoint's own (verified 2026-10-09).
  if(p==='gemini' && model === GEMINI_NEON.id && /\/interactions(?:\?|$)/.test(endpoint ?? '')) return 'documented';
  if(p==='gemini' && (/^gemini-4-(argon|carbon|hydrogen)$/.test(model ?? '') || /^gemini-(?:3(?:\.|-)|2\.5-)/.test(model ?? '')) && /\/interactions(?:\?|$)/.test(endpoint ?? '')) return 'documented';
  return p === 'openai' || p === 'anthropic' || p === 'kimi' ? 'documented' : 'unverified';
}

export function outputCapFor(provider: Provider, model: string): OutputCapPolicy {
  const id = (model || '').toLowerCase();
  const reviewed = exactContractFor(provider, id);
  if (reviewed?.thinking === 'adaptive-default') return { mode: 'required', wireName: 'max_tokens', min: 1, max: reviewed.maxOutput, nativeDefault: 8192 };
  if (provider === 'anthropic') {
    return { mode: 'required', wireName: 'max_tokens', min: 256, max: 64_000, nativeDefault: 8192 };
  }
  if (provider === 'openai' && (/^gpt-[5-9]/.test(id) || /^o[1-9]/.test(id))) {
    return { mode: 'optional', wireName: 'max_completion_tokens', nativeDefault: 'omit' };
  }
  /* gemini-4-neon — max output 65,536 (docs.cloud.google.com/gemini-enterprise-agent-platform/models/guides/gemini-4-neon,
     2026-12-03), read from its exact contract rather than the family default below; sent as
     generation_config.max_output_tokens by the Interactions builder. */
  if (provider === 'gemini' && id === GEMINI_NEON.id) {
    return { mode: 'optional', wireName: 'maxOutputTokens', min: 256, max: GEMINI_NEON.synchronousOutput, nativeDefault: 'omit' };
  }
  if (provider === 'gemini') {
    /* v6.7 — 65,536 is the documented max output for every current Gemini chat model (3.8 Flash: "64k",
       65,536 on 3.5 Flash-Lite / 2.5). One number here replaces the `max={65536}` the Gemini rail carried. */
    return { mode: 'optional', wireName: 'maxOutputTokens', min: 256, max: 65_536, nativeDefault: 'omit' };
  }
  /* v6.8.2.2 Lane C — Kimi Chat Completions (platform.kimi.ai/docs/api/chat.md, retrieved 2026-10-09): `max_tokens` is
     DEPRECATED ("please refer to max_completion_tokens"); `max_completion_tokens` is the current cap (K3 default 131,072,
     up to 1,048,576). v6.8.2.1 had moved Kimi onto the deprecated alias. */
  if (provider === 'kimi') return { mode: 'optional', wireName: 'max_completion_tokens', nativeDefault: 'omit' };
  if (provider === 'xai' || provider === 'deepseek' || provider === 'zai' || provider === 'alibaba' || provider === 'openai') {
    return { mode: 'optional', wireName: 'max_tokens', nativeDefault: 'omit' };
  }
  return { mode: 'optional', wireName: 'max_tokens', nativeDefault: 'omit' };
}

export function resolveOutputTokens(
  provider: Provider,
  model: string,
  requested?: number,
  /** v6.8.2.1 Lane A — a surface's declared output allowance. When the provider SUPPORTS a cap but manages
   *  it by default, a surface that admits spend under a hard ceiling sends this real cap on the wire, so the
   *  broker bounds what the provider will actually honour (never an unsupported control). */
  surfaceAllowance?: number,
): { send: number | undefined; omitted: boolean; derivedFrom: string } {
  const cap = outputCapFor(provider, model);
  if (cap.mode === 'unsupported') return { send: undefined, omitted: true, derivedFrom: 'unsupported' };
  if ((typeof requested !== 'number' || !(requested > 0)) && typeof surfaceAllowance === 'number' && surfaceAllowance > 0 && cap.mode !== 'required')
    return { send: Math.max(cap.min ?? 1, Math.min(cap.max ?? 1_000_000, Math.round(surfaceAllowance))), omitted: false, derivedFrom: 'surface-allowance' };
  if (typeof requested === 'number' && Number.isFinite(requested) && requested > 0) {
    const n = Math.max(cap.min ?? 1, Math.min(cap.max ?? 1_000_000, Math.round(requested)));
    return { send: n, omitted: false, derivedFrom: 'user' };
  }
  if (cap.mode === 'required') {
    const n = typeof cap.nativeDefault === 'number' ? cap.nativeDefault : 8192;
    return { send: n, omitted: false, derivedFrom: 'required-native' };
  }
  return { send: undefined, omitted: true, derivedFrom: 'provider-managed' };
}

export interface ResolvedModelContract {
  provider: Provider;
  model: string;
  surface?: ContractSurface;
  intrinsic: {
    temperature: ReturnType<typeof temperatureFor>;
    thinking: ReturnType<typeof thinkingFor>;
    effort: ReturnType<typeof effortFor>;
    outputCap: OutputCapPolicy;
    tools: ReturnType<typeof toolsFor>;
  };
  eligibility: {
    connected: boolean;
    eligible: boolean;
    reason?: string;
    roster?: RosterEntry;
  };
  resolved: {
    temperature: number;
    effort?: Effort;
    thinkingMode?: ThinkingMode;
    thinkingBudget: number;
    maxTokens?: number;
    omitMaxTokens: boolean;
  };
  reasons: { output: string };
}

export function resolveModelContract(input: {
  provider: Provider;
  model: string;
  connection?: ProviderConnection;
  surface?: ContractSurface;
  requested?: { effort?: Effort; temperature?: number; thinkingMode?: ThinkingMode; maxTokens?: number; surfaceAllowance?: number };
  candidates?: Array<{ id: string; label?: string }>;
}): ResolvedModelContract {
  const { provider, model, connection, surface, requested = {}, candidates } = input;
  const thinking = thinkingFor(provider, model);
  const effortPolicy = effortFor(provider, model);
  let thinkingMode: ThinkingMode | undefined = requested.thinkingMode;
  if (!thinkingMode && thinking.supported) {
    thinkingMode = thinking.style === 'budget' ? 'budget' : 'adaptive';
  }
  if (thinkingMode === 'adaptive' && thinking.style === 'budget') thinkingMode = 'budget';
  if (!thinking.supported) thinkingMode = undefined;

  const cfg = modelConfiguration(provider, model, {
    effort: requested.effort,
    temperature: requested.temperature,
    thinkingMode: thinkingMode === 'off' ? 'off' : thinkingMode === 'adaptive' ? 'adaptive' : undefined,
  });

  let output = resolveOutputTokens(provider, model, requested.maxTokens, requested.surfaceAllowance);
  let thinkingBudget = 0;
  if (thinking.style === 'budget' && thinkingMode !== 'off') {
    const raw = (cfg.effort && cfg.effort !== 'none')
      ? thinkingBudgetFor(cfg.effort)
      : Math.max(thinking.minBudget, 1024);
    const cap = output.send ?? (typeof outputCapFor(provider, model).nativeDefault === 'number'
      ? outputCapFor(provider, model).nativeDefault as number
      : 8192);
    thinkingBudget = clampThinkingBudget(raw, cap);
    if (output.send != null && thinkingBudget >= output.send) {
      output = { send: thinkingBudget + 512, omitted: false, derivedFrom: 'raised-for-thinking-budget' };
      thinkingBudget = clampThinkingBudget(raw, output.send ?? cap);
    }
    if (output.omitted && thinkingBudget > 0) {
      output = { send: Math.max(thinkingBudget + 512, 8192), omitted: false, derivedFrom: 'required-with-thinking' };
    }
  }

  const selectable = providerSelectable(connection);
  const roster = resolveRoster(provider as RosterEntry['provider'], candidates?.length ? candidates : [{ id: model }], connection,
    { modelClass: 'crew' });
  const entry = roster?.find(e => e.id === model);

  return {
    provider, model, surface,
    intrinsic: {
      temperature: temperatureFor(provider, model, {
        thinking: provider === 'anthropic' && thinkingMode !== 'off' && thinking.supported,
        reasoning: provider === 'deepseek' && cfg.effort !== 'none',
      }),
      thinking,
      effort: effortPolicy,
      outputCap: outputCapFor(provider, model),
      tools: toolsFor(provider as ProviderKey, model),
    },
    eligibility: {
      connected: selectable.ok,
      eligible: entry ? entry.eligible : selectable.ok,
      reason: entry?.detail ?? (!selectable.ok ? selectable.detail : undefined),
      roster: entry,
    },
    resolved: {
      temperature: cfg.temperature,
      effort: cfg.effort,
      thinkingMode,
      thinkingBudget,
      maxTokens: output.send,
      omitMaxTokens: output.omitted,
    },
    reasons: { output: output.derivedFrom },
  };
}

/** Production request fields shared by Projects, Roundtable and Hub. */
export function resolveProductionRequest(
  provider: Provider,
  model: string,
  requested?: { effort?: Effort; temperature?: number; thinkingMode?: ThinkingMode; maxTokens?: number; surfaceAllowance?: number },
  surface?: ContractSurface,
) {
  const c = resolveModelContract({ provider, model, requested, surface });
  return {
    temperature: c.resolved.temperature,
    effort: c.resolved.effort,
    thinkingMode: c.resolved.thinkingMode,
    thinkingBudget: c.resolved.thinkingBudget,
    maxTokens: c.resolved.maxTokens,
    omitMaxTokens: c.resolved.omitMaxTokens,
    thinkingStyle: c.intrinsic.thinking.style,
  };
}
