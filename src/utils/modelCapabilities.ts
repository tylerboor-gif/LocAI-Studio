import { exactContractFor } from '../data/exactModelContracts';
import { GEMINI_ARGON, GEMINI_CARBON, GEMINI_HYDROGEN, GEMINI_NEON, geminiExact } from '../data/geminiArgonContract';
/* ── Model capabilities (v5.0.2) ──────────────────────────────────────────────
 *
 * Which request parameters a given model will actually accept.
 *
 * WHY THIS FILE EXISTS. Compare sent `temperature: 0.7` to Kimi K3, which
 * answers `invalid temperature: only 1 is allowed for this model` and returns
 * nothing — so the Kimi pane sat on "Awaiting a prompt" while the other three
 * replied. The rule was not unknown: the settings rail already says in plain
 * English that GPT-5 and the o-series reject a custom temperature. It was
 * known by the COPY and not by the CODE, which is the same shape as the Gemini
 * `googleSearch` bug (C9.1) — a page writing its own idea of a provider's
 * vocabulary instead of asking a registry.
 *
 * ARCHITECTURE's first rule for this situation: "If you find yourself adding a
 * per-space `if` branch to a component, a registry is missing a field."
 * Compare had four hardcoded temperatures — 0.7 for xAI, 1 for GPT with a
 * comment explaining why, 0.7 for Gemini, and 0.7 for Kimi which was simply
 * wrong. That is the branch. This is the registry.
 *
 * WHAT IT IS NOT. It does not guess. Every entry below traces to something
 * observed: an error returned by the live API, or a provider's own published
 * constraint. An id this file does not recognise is reported as `supported`
 * with the user's value passed through — the pre-existing behaviour — because
 * inventing a restriction is as bad as missing one, and a new model must not
 * inherit an older one's limits by falling through (C7.5, C10.3).
 */

/* v6.4.2 — the three new providers are recognised here so a caller need not
   cast. No restrictions are declared for them: this file's rule is that an
   unrecognised model reports `supported` with the user's value passed through,
   and inventing a limit is as bad as missing one. Restrictions get added when a
   live API returns one, not in advance. */
export type Provider = 'xai' | 'openai' | 'gemini' | 'kimi' | 'anthropic' | 'deepseek' | 'zai' | 'alibaba';

/**
 * v6.6.6.4 Gate D — WHY a policy says what it says. Added to every return so the
 * canonical model contract can tell a recorded rule from a default:
 *   observed    — an error or behaviour seen from the live API (dated in comments)
 *   documented  — the provider's own published constraint / research notes
 *   family-rule — a deliberate LocAI rule for a model family, without a dated check
 *   transport   — what LocAI's adapter does, independent of the model
 *   fallthrough — no rule matched; the value is a pass-through default, NOT truth
 * Wire behaviour is unchanged: callers that ignore `basis` see identical values.
 */
export type PolicyBasis = 'observed' | 'documented' | 'family-rule' | 'transport' | 'fallthrough';

export interface TemperaturePolicy {
  /** False when the model rejects any value but its own. */
  supported: boolean;
  basis?: PolicyBasis;
  /** The only value accepted, when `supported` is false. Send exactly this. */
  fixed?: number;
  /** Plain sentence for a disabled control. Never a bare error code. */
  reason?: string;
}

const FREE: TemperaturePolicy = { supported: true, basis: 'fallthrough' };
const freeBy = (basis: PolicyBasis): TemperaturePolicy => ({ supported: true, basis });

/**
 * What temperature may this model be sent?
 *
 * Callers should send `policy.supported ? userValue : policy.fixed`. Surfaces
 * with a temperature control should disable it with `policy.reason` attached
 * when unsupported rather than hiding it — C5.6: "A control that cannot work
 * must be visibly disabled with its reason attached, not hidden. The mismatch
 * between engines is information."
 */
export function temperatureFor(provider: Provider, model: string, opts?: { thinking?: boolean; reasoning?: boolean }): TemperaturePolicy {
  const id = (model || '').toLowerCase();

  if (provider === 'deepseek' && opts?.reasoning) {
    return {
      supported: false, basis: 'documented',
      reason: 'DeepSeek reasoning owns sampling while active — set Reasoning to Off to use temperature.',
    };
  }

  if (provider === 'anthropic' && id === 'claude-haiku-5-5' && exactContractFor('anthropic', id)?.params.temperature === 'unsupported') return {supported:false,basis:'documented',reason:'This exact model does not accept temperature, top_p or top_k.'};

  if (opts?.thinking) {
    return {
      supported: false, fixed: 1, basis: 'documented',
      reason: 'Extended thinking fixes temperature at 1.',
    };
  }

  if (provider === 'openai') {
    const exact = exactContractFor(provider, id);
    if (exact?.params.temperature === 'unsupported') return { supported: false, basis: 'documented', reason: `${exact.label} does not accept caller sampling parameters.` };
    // Observed and already documented in the rail copy since v4.8.2. The
    // reasoning families expose effort instead and reject `temperature`.
    /* ⚠️ v5.5.0.2 — GPT-6 WAS NOT MATCHED HERE, SO ASTRA SHOWED A LIVE
       TEMPERATURE SLIDER THAT THE WIRE THROWS AWAY. The GPT-5 family and the
       o-series reject `temperature` outright; GPT-6 does the same, and this
       pattern stopped at 5. Ty spotted it as "the slider does not seem to
       control behaviour" — it was not being sent at all.
       Third model-family pattern this week to stop one version short
       (TOOL_CAPABLE, effortFor, this). Matched by FAMILY so the next one is
       already covered. */
    if (/^gpt-[5-9]/.test(id) || /^o[1-9]/.test(id)) {
      return {
        supported: false, fixed: 1, basis: 'observed',
        reason: 'GPT-5 and the o-series set their own temperature — use Effort instead.',
      };
    }
    return FREE;
  }

  if (provider === 'kimi') {
    // Observed from the live API, 27 Aug 2026: K3 answers
    // `invalid temperature: only 1 is allowed for this model`.
    if (/k3/.test(id)) {
      return {
        supported: false, fixed: 1, basis: 'observed',
        reason: 'Kimi K3 accepts only its default temperature.',
      };
    }
    return FREE;
  }

  if (provider === 'anthropic') {
    /* v6.7 — AN EXACT CONTRACT OUTRANKS EVERY FAMILY RULE BELOW. A model with a verified contract is answered from it; the
       family regexes only serve ids that have none. ('unknown' ⇒ none is sent, and it says so — never a neighbour's answer.) */
    const exact = exactContractFor('anthropic', id);
    if (exact) {
      const t = exact.params.temperature;
      return t === 'supported' ? freeBy('documented')
        : t === 'unsupported' ? { supported: false, basis: 'documented', reason: `${exact.label} does not accept temperature.` }
        : { supported: false, basis: 'fallthrough', reason: `${exact.label}: whether temperature is accepted is not confirmed, so none is sent.` };
    }
    /* ⚠️ v5.1.4 — THE 5-SERIES REJECTS `temperature` ENTIRELY.
       Observed from the live API: `\`temperature\` is deprecated for this
       model.` on claude-opus-5. Not a range complaint — the parameter itself is
       gone, so there is no value that works and `fixed` is deliberately
       UNDEFINED: the only correct request is one that omits the field.
       Callers must therefore check `supported` rather than reaching for
       `fixed`, which is why `sendClaudeMessage` consults this registry directly
       before building the body. */
    /* ⚠️ THE FAMILY MUST BE ANCHORED TO THE VERSION.
       This was `/-5(\b|$)|.../`, which also matches the `-5` INSIDE
       `claude-sonnet-4-5-20250929` — `5` is a word character and the following
       `-` is a boundary. Every 4.5 model was therefore classified as
       5-series, had its temperature stripped, and (via the same pattern in
       `thinkingFor`) was sent adaptive thinking it does not accept: a 400 on
       models Ty's key actually exposes.
       Caught by executing this file's logic against real ids, not by the
       typechecker — a regex that is too permissive is still valid TypeScript. */
    /* v5.2.7.5 — `-5(\b|$)` matched `fable-5` and NOT `claude-fable-5-1`, so
       the new point release would have quietly dropped to the pre-5 policy —
       no extended thinking, no effort control — and looked like a worse model.
       Point releases are the same family. */
    if (/(opus|sonnet|haiku|fable|mythos)-5(\.\d+)?(-\d+)?(\b|$)/.test(id)) {
      return {
        supported: false, basis: 'observed',
        reason: 'Claude 5 models set their own temperature — the parameter is no longer accepted.',
      };
    }
    /* Earlier Claude models accept a caller temperature normally — but NOT while extended
       thinking is enabled, where the API requires exactly 1. Callers that have
       thinking on pass `thinking: true` so this returns the fixed value; the
       Claude client also omits `temperature` entirely on a thinking turn, which
       is belt and braces for a constraint that costs a whole request when it is
       missed. */
    /* v6.6.6.4 — that rule is about the 4.x family; any other Claude id falls
       through to an honest unknown rather than inheriting it. */
    return /claude-(opus|sonnet|haiku)-4/.test(id) ? freeBy('documented') : FREE;
  }

  // xAI and Gemini both take a caller temperature across their current
  // catalogues. No entry means no known restriction, not an assumed one.
  /* v6.6.6.4 — recorded per family: Grok 4 and Gemini (catalogue rule above),
     GLM-5.3 ("temperature stays supported", effortFor) and DeepSeek with
     reasoning off. Anything else is a pass-through default, reported unknown. */
  /* v6.6.6.5 — Grok 4.7 has an exact contract; temperature is NOT documented for it, so no family rule. */
  if (provider === 'xai' && /^grok-4/.test(id) && !/^grok-4\.7/.test(id)) return freeBy('family-rule');
  if (provider === 'gemini') return geminiTemperature(id);
  if (provider === 'zai' && /^glm-5\.3/.test(id)) return freeBy('documented');
  if (provider === 'deepseek' && /^deepseek-(flash|v4)/.test(id)) return freeBy('documented');
  return FREE;
}

/* ── Gemini (v6.7) — thinking matrix, alias rule, sampling gate ─────────────────
 * ONE source for what a Gemini model may be sent. Pages and wires ASK; they do not
 * hold their own copy (the pre-v6.7 Gemini rail hard-coded Temperature and a max-token
 * ceiling, and the wire defaulted `temperature ?? 0.7`). */
export type GeminiThinkingLevel = 'minimal' | 'low' | 'medium' | 'high' | 'xhigh';
export interface GeminiThinkingRow { levels: readonly GeminiThinkingLevel[]; defaultLevel: GeminiThinkingLevel | 'off' }

/** Google's official per-model thinking matrix — https://ai.google.dev/gemini-api/docs/thinking (updated 2026-09-25). */
export const GEMINI_THINKING_SOURCE = { url: 'https://ai.google.dev/gemini-api/docs/thinking', verifiedOn: '2026-09-25' } as const;
export const GEMINI_THINKING_MATRIX: Readonly<Record<string, GeminiThinkingRow>> = {
  [GEMINI_ARGON.id]: { levels:GEMINI_ARGON.thinkingLevels, defaultLevel:GEMINI_ARGON.defaultThinking },
  /* v6.8.7.2 D11 — owner's reference 2026-11-12. Hydrogen does not inherit Carbon's ladder: low, medium, high (default)
     and xhigh (offered on Ty's direction, 2026-11-13; sent as thinking_level "xhigh", the first live send proves it). */
  [GEMINI_CARBON.id]: { levels: GEMINI_CARBON.thinkingLevels, defaultLevel: GEMINI_CARBON.defaultThinking },
  [GEMINI_HYDROGEN.id]: { levels: GEMINI_HYDROGEN.thinkingLevels, defaultLevel: GEMINI_HYDROGEN.defaultThinking },
  /* gemini-4-neon — Google's guide (2026-12-03): thinking always on; low, medium, high (default), xhigh. Not Carbon's 'medium'. */
  'gemini-4-neon': { levels: GEMINI_NEON.thinkingLevels, defaultLevel: GEMINI_NEON.defaultThinking },
  'gemini-3.8-flash':            { levels: ['low', 'medium', 'high'],                defaultLevel: 'medium' },
  'gemini-3.7-flash':            { levels: ['low', 'medium', 'high'],                defaultLevel: 'medium' },
  'gemini-3.6-flash':            { levels: ['minimal', 'low', 'medium', 'high'],     defaultLevel: 'medium' },
  'gemini-3.5-flash':            { levels: ['minimal', 'low', 'medium', 'high'],     defaultLevel: 'medium' },
  'gemini-3.5-flash-lite':       { levels: ['minimal', 'low', 'medium', 'high'],     defaultLevel: 'minimal' },
  'gemini-3.1-pro-preview':      { levels: ['low', 'medium', 'high'],                defaultLevel: 'high' },
  'gemini-3.1-flash-lite-image': { levels: ['minimal', 'high'],                      defaultLevel: 'minimal' },
  'gemini-3-flash-preview':      { levels: ['minimal', 'low', 'medium', 'high'],     defaultLevel: 'high' },
  'gemini-3-pro-preview':        { levels: ['low', 'high'],                          defaultLevel: 'high' },
  'gemini-2.5-pro':              { levels: ['low', 'medium', 'high'],                defaultLevel: 'medium' },
  'gemini-2.5-flash':            { levels: ['low', 'medium', 'high'],                defaultLevel: 'medium' },
  'gemini-2.5-flash-lite':       { levels: ['low', 'medium', 'high'],                defaultLevel: 'off' },
};

/** `gemini-flash-latest`, `gemini-flash-lite-latest`… — Google hot-swaps what they mean. */
export function isGeminiAlias(id: string): boolean { return /^gemini-.*-latest$/i.test((id || '').trim()); }

/** Sampling parameters Google says to REMOVE (3.8 migration checklist; the 3.6 checklist says the same). */
const GEMINI_NO_SAMPLING = /^gemini-3\.(6|7|8)-/;

/** What may Gemini be sent as a sampling parameter? Aliases and 3.6+ get none. */
function geminiTemperature(id: string): TemperaturePolicy {
  if (id === GEMINI_ARGON.id) return {supported:false,basis:'documented',reason:'Gemini 4 Argon ignores temperature, top_p and top_k. Use Low/Medium/High thinking instead.'};
  /* gemini-4-neon — apidog.com/blog/gemini-4-neon-thinking-levels (read 2026-12-02): in-range values are ignored and
     out-of-range ones are rejected with a 400. Sending one can only fail or do nothing, so none is sent. */
  if (id === 'gemini-4-neon') return { supported: false, basis: 'documented', reason: 'Gemini 4 Neon ignores an in-range temperature and rejects an out-of-range one with a 400, so LocAI sends none. Use thinking (low, medium, high, xhigh) instead.' };
  { const c = geminiExact(id); if (c && c.id !== GEMINI_ARGON.id) return { supported: false, basis: 'documented', reason: `${c.label} takes thinking_level only; LocAI sends it no temperature, top_p or top_k.` }; }
  if (isGeminiAlias(id)) return { supported: false, basis: 'transport', reason: 'A dynamic alias is re-pointed by Google, so LocAI sends it no sampling parameters.' };
  if (/^gemini-3\.8-/.test(id)) return { supported: false, basis: 'documented', reason: 'Gemini 3.8 removed temperature, top_p and top_k — use Thinking instead.' };
  if (GEMINI_NO_SAMPLING.test(id)) return { supported: false, basis: 'family-rule', reason: 'Google’s migration guides remove temperature, top_p and top_k from Gemini 3.6+ — use Thinking instead.' };
  return id.startsWith('gemini-3.') ? freeBy('family-rule') : FREE;
}

export interface GeminiGenerationRequest { effort?: Effort | GeminiThinkingLevel; temperature?: number; topP?: number }
export interface GeminiGeneration {
  thinkingLevel?: GeminiThinkingLevel;
  temperature?: number;
  topP?: number;
  /** Everything asked for and NOT sent, with the reason — so a disabled control can say why. */
  omitted: Array<{ field: 'thinkingLevel' | 'temperature' | 'topP'; reason: string }>;
}

/**
 * THE Gemini generation-config gate. Every Gemini wire (Interactions and generateContent) and every
 * surface (Interact, Projects, Roundtable, Hub, Compare, creative) routes through this, so no page
 * can invent a setting a model does not take.
 *  · a thinking level is sent ONLY if the owner chose it AND Google lists it for this exact model —
 *    otherwise the provider default applies (the owner's old temperature is never turned into a level);
 *  · temperature / top_p are sent only where the model still takes them.
 */
export function resolveGeminiGeneration(model: string, requested: GeminiGenerationRequest = {}): GeminiGeneration {
  const id = (model || '').toLowerCase();
  const out: GeminiGeneration = { omitted: [] };
  if (requested.effort !== undefined && requested.effort !== 'none') {
    const pol = effortFor('gemini', id);
    /* v6.8.7.5 — the ladder is in LocAI's spelling ('extra'); Google's wire says "xhigh". A level saved
       as 'xhigh' before this fix is still honoured: both spellings come in, only "xhigh" goes out. */
    const asked = geminiEffort(requested.effort);
    if (pol.levels.includes(asked)) out.thinkingLevel = effortWire(asked) as GeminiThinkingLevel;
    else out.omitted.push({ field: 'thinkingLevel', reason: pol.levels.length ? `${requested.effort} is not one of Google’s levels for this model (${pol.levels.join(', ')}).` : (pol.reason ?? 'No thinking control for this model.') });
  }
  const temp = temperatureFor('gemini', id);
  if (typeof requested.temperature === 'number' && Number.isFinite(requested.temperature)) {
    if (temp.supported) out.temperature = requested.temperature; else out.omitted.push({ field: 'temperature', reason: temp.reason ?? 'Not accepted by this model.' });
  }
  if (typeof requested.topP === 'number' && Number.isFinite(requested.topP)) {
    if (temp.supported) out.topP = requested.topP; else out.omitted.push({ field: 'topP', reason: temp.reason ?? 'Not accepted by this model.' });
  }
  return out;
}

/* ── Reasoning effort (v5.1.0) ───────────────────────────────────────────────
 *
 * The same problem temperature had: the rail offered three effort levels for
 * every provider because three is what the first provider had. GPT-5.6 accepts
 * six (none, low, medium, high, xhigh, max), so two real settings were simply
 * unreachable — a control narrower than the model, which is the quieter cousin
 * of a control the model rejects.
 *
 * Anthropic does not use an effort enum at all. Extended thinking is a TOKEN
 * BUDGET, so it gets its own shape rather than being squeezed into this one;
 * `thinkingFor` below is the honest answer for that provider, and a surface
 * that asks for efforts on Claude gets an empty list rather than a fake scale.
 */
/* v6.7 — `minimal` exists because Google's published Gemini thinking ladder has it (3.6 Flash,
   3.5 Flash-Lite, 3-flash-preview, 3.1 Flash-Lite Image…). It is NOT `none`: Gemini still emits
   a thought signature at minimal, so it is a real (lowest) rung, not "thinking off". */
export type Effort = 'none' | 'minimal' | 'low' | 'medium' | 'high' | 'extra' | 'max';

/**
 * One sentence per rung, so no surface writes its own.
 *
 * v5.1.3 — `ChatConfigPanel` used to carry a hand-written ladder of ternaries
 * whose final `else` described xAI, which is how the Claude rail ended up
 * explaining Grok (fixed in v5.1.1) and how the Kimi scale needed a special
 * case beside it. Copy lives with the capability now.
 */
/**
 * Wire value for a rung. The UI says "Extra"; Anthropic and OpenAI both spell
 * that level `xhigh`. One mapping, so no request builder has to remember.
 */
export function effortWire(e: Effort): string {
  return e === 'extra' ? 'xhigh' : e;
}
/** Inbound half of `effortWire` for Gemini: Google's "xhigh" (in the matrix, or saved by an older
 *  build) is LocAI's 'extra'. Every other level is spelled the same on both sides. */
export function geminiEffort(l: Effort | GeminiThinkingLevel): Effort {
  return l === 'xhigh' ? 'extra' : l;
}

/**
 * ⚠️ THE COUPLING THAT RETURNS A 400 (v5.1.5).
 * With thinking disabled, Claude caps effort at `high` — `xhigh` or `max`
 * alongside disabled thinking is rejected outright. The two controls are not
 * independent, so the UI must not offer a pair the API will refuse (C5.6).
 */
export function effortAllowedWithoutThinking(e: Effort): boolean {
  return e !== 'extra' && e !== 'max';
}

export const EFFORT_COPY: Record<Effort, { label: string; tip: string }> = {
  none:   { label: 'Off',    tip: 'No thinking tokens. Fastest and cheapest — best for short, factual turns.' },
  minimal: { label: 'Minimal', tip: 'The lightest thinking the model offers — fastest, for lookups and simple classification. Not the same as Off.' },
  low:    { label: 'Low',    tip: 'A little thinking before answering. Good default for everyday work.' },
  medium: { label: 'Medium', tip: 'More thinking. Worth it for analysis, refactors and long context.' },
  high:   { label: 'High',   tip: 'Deep thinking. For hard debugging and multi-step reasoning.' },
  extra:  { label: 'Extra',  tip: 'Deeper still. Noticeably slower and more expensive — reach for it when High was not enough.' },
  max:    { label: 'Max',    tip: 'The deepest setting available. Slowest and most expensive; reserve it for genuinely hard problems.' },
};

/**
 * Thinking-token budget for a rung, on providers that take a budget rather than
 * an enum (Anthropic). Returns 0 for 'none'.
 *
 * ⚠️ These are BUDGETS, not spend: the model uses what it needs up to the cap,
 * and every one of them is billed as output. `clampThinkingBudget` still has
 * the final word, because the budget must stay under max_tokens.
 */
export function thinkingBudgetFor(effort: Effort): number {
  switch (effort) {
    case 'none': return 0;
    case 'minimal': return 1024;
    case 'low': return 2048;
    case 'medium': return 6144;
    case 'high': return 12288;
    case 'extra': return 24576;
    case 'max': return 40960;
  }
}

export interface EffortPolicy {
  /** Empty when this model exposes no effort control at all. */
  levels: Effort[];
  /** Sensible starting point, always a member of `levels`. */
  fallback: Effort;
  /** Plain sentence when the control is absent, for a disabled state. */
  reason?: string;
  /** v6.6.6.4 Gate D — see PolicyBasis. */
  basis?: PolicyBasis;
  /** v6.7 — what the PROVIDER does when no level is sent. `'off'` = thinking is off by default, so
   *  a wire must send a level only when the owner explicitly chose one (never `fallback`). */
  providerDefault?: Effort | 'off';
}

const NO_EFFORT: EffortPolicy = {
  levels: [], fallback: 'medium', basis: 'fallthrough',
  reason: 'This model does not expose a reasoning-effort control.',
};
const by = <T extends object>(basis: PolicyBasis, p: T): T & { basis: PolicyBasis } => ({ ...p, basis });

export function effortFor(provider: Provider, model: string): EffortPolicy {
  const id = (model || '').toLowerCase();

  if (provider === 'openai') {
    const exact = exactContractFor(provider, id);
    if (exact) return by('documented', { levels: exact.efforts.map(e => e === 'xhigh' ? 'extra' : e) as Effort[], fallback: exact.defaultEffort === 'xhigh' ? 'extra' : exact.defaultEffort as Effort });
    /* v5.3.2 — GPT-6 Astra. The console lists reasoning.effort as low, medium,
       high, xhigh, max — no `none`, unlike the 5.6 family. LocAI spells xhigh
       `extra`, the same mapping the 5.6 rungs already use. */
    /* v6.6.6.5 Gate B — exact: GPT-6 Sol/Luna take none…max, default medium (developers.openai.com, 2026-09-23). */
    if (/^gpt-6-(sol|luna)(\b|$)/.test(id)) {
      return by('documented', { levels: ['none', 'low', 'medium', 'high', 'extra', 'max'] as Effort[], fallback: 'medium' as Effort });
    }
    if (/^gpt-6/.test(id)) {
      return by('documented', { levels: ['low', 'medium', 'high', 'extra', 'max'] as Effort[], fallback: 'medium' as Effort });
    }
    // Verified against OpenAI's model page for the 5.6 family, 29 Aug 2026.
    if (/^gpt-5\.6/.test(id)) {
      return by('observed', { levels: ['none', 'low', 'medium', 'high', 'extra', 'max'] as Effort[], fallback: 'medium' as Effort });
    }
    if (/^gpt-[5-9]/.test(id) || /^o[1-9]/.test(id) || /codex/.test(id)) {
      return by('family-rule', { levels: ['low', 'medium', 'high'] as Effort[], fallback: 'medium' as Effort });
    }
    return NO_EFFORT;
  }

  if (provider === 'xai') {
    // Research.md 3 Sep 2026: Grok 4.6 takes low/medium/high/xhigh (Extra),
    // default high. 4.5 and 4.3 take a dial. 4.20 always reasons — no control.
    // The old regex (`reasoning|grok-4.20`) inverted this: flagships got no
    // rungs and 4.20 got three. CHAT_MODELS.supportsReasoningEffort already
    // said the truth; the rail was not reading it.
    /* v6.6.6.5 Gate B — exact: Grok 4.7 low…xhigh, default high (docs.x.ai, 2026-09-23). */
    if (/grok-4\.7/.test(id)) {
      return by('documented', { levels: ['low', 'medium', 'high', 'extra'] as Effort[], fallback: 'high' as Effort });
    }
    if (/grok-4\.6/.test(id)) {
      return by('documented', { levels: ['low', 'medium', 'high', 'extra'] as Effort[], fallback: 'high' as Effort });
    }
    if (/grok-4\.5|grok-4\.3/.test(id)) {
      return by('documented', { levels: ['low', 'medium', 'high'] as Effort[], fallback: 'high' as Effort });
    }
    // 4.20 always reasons and takes no control (Research.md 3 Sep 2026) — a recorded NO.
    if (/grok-4\.20/.test(id)) return { ...NO_EFFORT, basis: 'documented', reason: 'Grok 4.20 always reasons; it takes no effort control.' };
    return NO_EFFORT;
  }

  if (provider === 'kimi') {
    // K3 thinks on every turn. The lever is depth, not on/off: low / high / max.
    // There is no Medium and no Off. Mapping medium→high lives in the transport.
    if (/k2/.test(id) && !/k3/.test(id)) {
      return by('family-rule', { levels: ['low', 'high'] as Effort[], fallback: 'high' as Effort });
    }
    /* Only K3 is recorded. Another id keeps the K3 wire default but is not
       reported as known. */
    return by(/k3/.test(id) ? 'documented' : 'fallthrough', { levels: ['low', 'high', 'max'] as Effort[], fallback: 'high' as Effort });
  }

  if (provider === 'deepseek') {
    /* Thinking is on by default; Off disables it. Native rungs are Low/High/Max
       — `medium`/`xhigh` exist only as compatibility mappings and are not
       user-facing tiers, so they are not offered. */
    return by(/^deepseek-(flash|v4)/.test(id) ? 'documented' : 'fallthrough', { levels: ['none', 'low', 'high', 'max'] as Effort[], fallback: 'high' as Effort });
  }

  if (provider === 'zai') {
    /* ⚠️ GLM-5.3 FAMILY ONLY: thinking is always ON and cannot be disabled, so
       there is deliberately NO `none` rung — an Off control that cannot work is
       worse than no control. Effort is configurable Low/High/Max, default Max.
       Temperature stays supported here, unlike DeepSeek's thinking mode.
       Not generalised to other Z.ai models: an unrecognised id gets no dial
       rather than inheriting a contract it may not honour. */
    if (/^glm-5\.3/.test(id)) {
      return by('documented', { levels: ['low', 'high', 'max'] as Effort[], fallback: 'max' as Effort });
    }
    return NO_EFFORT;
  }

  if (provider === 'alibaba') {
    /* Qwen3.8-Flash is hybrid: thinking on by default, native effort
       low/medium/xhigh with `none` mapping to thinking off. LocAI's `max` rung
       maps to provider `xhigh` in the serializer — the ladder the user sees is
       LocAI's vocabulary, the wire value is Alibaba's.
       `reasoning_effort` and `thinking_budget` are mutually exclusive at the
       provider, so only the effort control is exposed in this pass. */
    if (/^qwen3\.8-flash/.test(id)) {
      return by('documented', { levels: ['none', 'low', 'medium', 'max'] as Effort[], fallback: 'max' as Effort });
    }
    return NO_EFFORT;
  }

  if (provider === 'anthropic') {
    /* v5.1.3 — Claude DOES get a ladder now. Anthropic's API takes a token
       budget rather than an enum, but a budget is a terrible control to hand a
       person: 12,288 means nothing at a glance. The rungs map to budgets in
       `thinkingBudgetFor`, which is the same shape the desktop app presents.
       Haiku takes no thinking block at all, so it gets no ladder — an
       unusable control is worse than none. */
    /* ⚠️ v5.1.5 — EFFORT AND THINKING ARE TWO PARAMETERS, and v5.1.3 shipped
       them as one control:
         · `output_config.effort` — low/medium/high/xhigh/max. How many tokens
           Claude may spend. The API DEFAULTS TO HIGH; sending 'high' is
           identical to omitting the field.
         · `thinking` — adaptive / disabled / fixed budget. See `thinkingFor`.
       Conflating them made the old "Off" rung a lie: omitting the thinking
       field on a 5-series model runs ADAPTIVE thinking, so "Off" still spent
       thinking tokens and still billed them as output.
       There is deliberately no 'none' rung here — switching thinking off is
       the other control's job, and offering it in both is how two controls
       drift into disagreeing. */
  const exactEffort = exactContractFor('anthropic', id);
  if (exactEffort) return by('documented', { levels: exactEffort.efforts.map(e => (e === 'xhigh' ? 'extra' : e)) as Effort[], fallback: (exactEffort.defaultEffort === 'xhigh' ? 'extra' : exactEffort.defaultEffort) as Effort });
  if (/haiku/.test(id)) {
    /* Research.md 3 Sep 2026: Haiku 4.5 takes extended thinking in the older
       BUDGET form, not adaptive, and has no effort enum. The previous "Haiku
       takes no thinking block" line was a 4.0 leftover. */
    return { levels: [], fallback: 'high', basis: 'documented', reason: 'Haiku 4.5 has no effort ladder — use Extended thinking for a token budget.' };
  }
    /* v6.6.6.4 — the ladder is recorded for the 5-series and the late 4.x
       models that share its request shape; an older id keeps the wire default
       but is reported unknown rather than known. */
    /* v6.7 — exact contract first (its ladder + its own default effort: Opus 5.5 = medium, Sonnet 5.5 = high). LocAI spells the
       provider's `xhigh` as `extra`. Family rules below serve only ids with no contract. */
    const exactC = exactContractFor('anthropic', id);
    if (exactC) return by('documented', { levels: exactC.efforts.map(e => (e === 'xhigh' ? 'extra' : e)) as Effort[], fallback: (exactC.defaultEffort === 'xhigh' ? 'extra' : exactC.defaultEffort) as Effort });
    return by(/(opus|sonnet|fable|mythos)-5(\.\d+)?(-\d+)?(\b|$)|opus-4-[5678]|sonnet-4-6/.test(id) ? 'family-rule' : 'fallthrough',
      { levels: ['low', 'medium', 'high', 'extra', 'max'] as Effort[], fallback: 'high' as Effort });
  }

  /* v6.7 — Gemini's ladder comes from Google's OFFICIAL per-model thinking matrix (below), exact ids
     only. A dynamic alias and any model Google does not list get NO control — never a neighbour's. */
  if (provider === 'gemini') {
    if (isGeminiAlias(id)) return { ...NO_EFFORT, basis: 'transport', reason: 'A dynamic alias is re-pointed by Google, so LocAI cannot know its thinking ladder — pick a pinned model such as Gemini 3.8 Flash.' };
    /* gemini-4-neon — its own documented policy (docs.cloud.google.com/gemini-enterprise-agent-platform/models/guides/gemini-4-neon,
       2026-12-03): thinking always on (no 'none'/off rung, no thinking_budget, no MINIMAL); levels low, medium, high, xhigh;
       default high. Read from its exact contract, never Carbon's or Hydrogen's ladder. */
    if (id === GEMINI_NEON.id) return by('documented', {
      levels: GEMINI_NEON.thinkingLevels.map(geminiEffort),
      fallback: geminiEffort(GEMINI_NEON.defaultThinking),
      providerDefault: geminiEffort(GEMINI_NEON.defaultThinking),
      reason: 'Gemini 4 Neon always thinks; Google lists thinking levels low, medium, high and xhigh, default high (Google guide, 3 Dec 2026).',
    });
    const row = GEMINI_THINKING_MATRIX[id];
    if (!row) return { ...NO_EFFORT, basis: 'fallthrough', reason: 'Google publishes no thinking-level ladder for this model, so LocAI offers no thinking control.' };
    /* v6.8.7.5 — the matrix holds Google's wire spelling ("xhigh"); a policy speaks LocAI's ('extra'),
       like every other provider's branch. Untranslated, the panel read EFFORT_COPY['xhigh'] and crashed. */
    return by('documented', {
      levels: row.levels.map(geminiEffort),
      fallback: geminiEffort(row.defaultLevel === 'off' ? row.levels[0] : row.defaultLevel),
      providerDefault: row.defaultLevel === 'off' ? 'off' : geminiEffort(row.defaultLevel),
    });
  }
  return NO_EFFORT;
}

/* ── Extended thinking (v5.1.0, Anthropic only) ──────────────────────────── */
/* Three shapes exist, and which one a model takes is not something the UI can
 * guess:
 *   · 'adaptive' — `{type:'adaptive'}`. Claude decides how much to think per
 *                  request. Recommended, and the DEFAULT on the 5-series:
 *                  omitting the field runs adaptive.
 *   · 'budget'   — `{type:'enabled', budget_tokens:N}`. The older fixed form.
 *   · 'none'     — the model takes no thinking block at all. */
export type ThinkingStyle = 'adaptive' | 'budget' | 'none';

export interface ThinkingPolicy {
  supported: boolean;
  style: ThinkingStyle;
  /** Whether `{type:'disabled'}` is accepted. */
  canDisable: boolean;
  /** Documented floor for a fixed budget. */
  minBudget: number;
  reason?: string;
  /** v6.6.6.4 Gate D — see PolicyBasis. */
  basis?: PolicyBasis;
  /** v6.7 — the lowest setting when `disabled` is rejected (Sonnet 5.5). Never a wire value for a model without it. */
  lowest?: 'between_tools';
}

/**
 * ⚠️ Enabling thinking FIXES temperature at 1 — sending both is a 400. That is
 * why `temperatureFor` takes an optional `thinking` flag below: the two
 * settings are coupled at the provider, so they must be coupled in the registry
 * rather than in each surface's head.
 */
export function thinkingFor(provider: Provider, model: string): ThinkingPolicy {
  if (provider !== 'anthropic') {
    return {
      supported: false, style: 'none', canDisable: false, minBudget: 0, basis: 'transport',
      reason: 'Extended thinking is an Anthropic feature.',
    };
  }
  const id = (model || '').toLowerCase();
  const exactDefault = exactContractFor('anthropic', id);
  if (exactDefault?.thinking === 'adaptive-default') return {
    supported: true, style: 'adaptive', canDisable: true, minBudget: 0, basis: 'documented',
    reason: `${exactDefault.label} defaults to adaptive thinking; Off is legal at low, medium or high effort. Extra and Max require adaptive thinking; manual budgets are unsupported.`,
  };
  if (/haiku/.test(id)) {
    return {
      supported: true, style: 'budget', canDisable: true, minBudget: 1024, basis: 'documented',
      reason: 'Haiku 4.5 takes a fixed thinking budget, not adaptive.',
    };
  }
  /* ⚠️ v5.2.7.6 — FABLE AND MYTHOS THINK ALWAYS, AND CANNOT BE ASKED NOT TO.
     Verified against Anthropic's thinking-troubleshooting page: these models
     reject BOTH `thinking.type.disabled` and `thinking.type.enabled` with a
     400. There is no toggle to offer, which is exactly what Ty observed in the
     desktop app and reasonably asked about.
     Reported as unsupported-with-a-reason rather than hidden (C5.6): a control
     that is absent without explanation reads as a missing feature. */
  /* v6.7 — exact contract first. Adaptive-always-on models take no thinking field at all; Sonnet 5.5 rejects `disabled` (400) and its
     lowest setting is `between_tools`. Neither ever falls through to the generic 5-series rule (which would send `disabled`). */
  const exactT = exactContractFor('anthropic', id);
  if (exactT?.thinking === 'adaptive-always-on') {
    return { supported: false, style: 'adaptive', canDisable: false, minBudget: 0, basis: 'documented', reason: `${exactT.label} thinks on every request (adaptive, always on); effort sets the depth.` };
  }
  if (exactT?.thinking === 'adaptive-default-between-tools') {
    return { supported: true, style: 'adaptive', canDisable: false, lowest: 'between_tools', minBudget: 0, basis: 'documented',
      reason: `${exactT.label} cannot switch thinking off (that is rejected). "Off" means its lowest setting — thinking between tool calls — which needs low, medium or high effort and locks effort for the conversation.` };
  }
  if (/(fable|mythos)/.test(id)) {
    return {
      supported: false, style: 'adaptive', canDisable: false, minBudget: 0, basis: 'documented',
      reason: 'Fable thinks on every request and cannot be switched off — '
        + 'use Effort to control how deeply.',
    };
  }
  /* The 5-series and the late 4.x models take ADAPTIVE thinking and run it by
     default. Fable and Opus 4.7 accept only adaptive — a fixed budget is
     rejected — so the style is per model, not per provider. */
  // Same anchoring fix as `temperatureFor` above: `-5` alone also matched the
  // 4.5 ids. 4.6, 4.7 and 4.8 are listed explicitly because they take adaptive
  // too.
  /* ⚠️ v5.3.1 — OPUS 4.8 WAS MISSING FROM THIS PATTERN.
     `opus-4-[67]` did not match `claude-opus-4-8`, so 4.8 fell through to the
     final line and was reported as taking a FIXED THINKING BUDGET. The rail
     therefore offered it "On / Off" with a 1024-token floor instead of
     "Adaptive", and the request carried a budget field for a model that takes
     the adaptive form.
     4.8 is grouped with the 5-series everywhere else it matters — it shares the
     $5/$25 current tier, `toolCapabilities.ts` groups it with fable-5/opus-5 for
     tool support, and Anthropic's fast mode is documented as "Opus 5 / 4.8
     only". Research.md does not state its thinking form in as many words, so
     this is inference from the company it keeps rather than a quoted line;
     it is recorded in the handoff at that confidence.
     The effort interaction below needs no change: `effortAllowedWithoutThinking`
     and the two snaps in ChatConfigPanel already refuse xhigh/max with thinking
     off, in both directions. That half was right. */
  if (/(opus|sonnet|fable|mythos)-5(\.\d+)?(-\d+)?(\b|$)|opus-4-[678]/.test(id)) {
    return { supported: true, style: 'adaptive', canDisable: true, minBudget: 0, basis: /opus-4-8/.test(id) ? 'family-rule' : 'documented' };
  }
  /* The older fixed-budget form is the wire default for any other Claude id. It
     is not recorded per model, so it is reported as unknown. */
  return { supported: true, style: 'budget', canDisable: true, minBudget: 1024, basis: 'fallthrough' };
}

/** Convenience: the value that should actually go on the wire. */
export function resolveTemperature(provider: Provider, model: string, wanted: number): number {
  const p = temperatureFor(provider, model);
  return p.supported ? wanted : (p.fixed ?? wanted);
}

/**
 * Which providers in a set will actually honour a shared temperature control.
 * Compare uses this to say so on the slider rather than claiming "only xAI
 * uses this", which stopped being true once the value was routed properly.
 */
export function temperatureAudience(
  entries: Array<{ provider: Provider; model: string; label: string }>,
): { honours: string[]; ignores: Array<{ label: string; reason: string }> } {
  const honours: string[] = [];
  const ignores: Array<{ label: string; reason: string }> = [];
  for (const e of entries) {
    const p = temperatureFor(e.provider, e.model);
    if (p.supported) honours.push(e.label);
    else ignores.push({ label: e.label, reason: p.reason ?? 'fixed by the model' });
  }
  return { honours, ignores };
}

/** Surface-independent resolution; workflow token budgets remain with callers. */
export function modelConfiguration(provider: Provider, model: string, requested: { effort?: Effort; temperature?: number; thinkingMode?: 'adaptive' | 'off' } = {}) {
  const policy = effortFor(provider, model);
  let effort = policy.levels.length
    ? (requested.effort && policy.levels.includes(requested.effort) ? requested.effort : policy.fallback)
    : undefined;
  if (provider === 'anthropic' && requested.thinkingMode === 'off' && effort && !effortAllowedWithoutThinking(effort)) effort = 'high';
  const thinking = thinkingFor(provider, model);
  const temperaturePolicy = temperatureFor(provider, model, {
    reasoning: provider === 'deepseek' && effort !== 'none',
    thinking: provider === 'anthropic' && thinking.style === 'budget' && requested.thinkingMode !== 'off',
  });
  return {
    effort, effortPolicy: policy, temperaturePolicy,
    temperature: temperaturePolicy.supported ? (requested.temperature ?? 1) : (temperaturePolicy.fixed ?? 1),
    thinkingMode: thinking.supported ? (requested.thinkingMode ?? 'adaptive') : undefined,
  };
}

/**
 * Plan §13.6 (4) — Sonnet 5.5 rejects a FORCED `tool_choice` (`any`, or a named `tool`). A model whose exact contract says `auto-only` is only ever
 * sent `auto` (with the parallel-tool flag preserved); every other model is passed through untouched. LocAI never forces a tool today; this is
 * the guard at the wire so that no path ever can.
 */
export function resolveClaudeToolChoice(model: string, requested?: { type: string; name?: string; disable_parallel_tool_use?: boolean }): { choice?: { type: string; name?: string; disable_parallel_tool_use?: boolean }; downgradedFrom?: string } {
  if (!requested) return {};
  const exact = exactContractFor('anthropic', (model || '').toLowerCase());
  if (exact?.toolChoice === 'auto-only' && (requested.type === 'any' || requested.type === 'tool')) {
    return { choice: { type: 'auto', ...(requested.disable_parallel_tool_use ? { disable_parallel_tool_use: true } : {}) }, downgradedFrom: requested.type };
  }
  return { choice: requested };
}
