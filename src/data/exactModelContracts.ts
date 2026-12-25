// ── exactModelContracts.ts (v6.6.6.5 Gate B) — FIRST-CLASS EXACT CONTRACTS ───
//
// Facts for specific model IDs, each verified against the provider's own
// documentation on the date shown, with the source recorded. This is what
// separates "appears in a picker" from "integrated": a model listed here has
// an exact contract; anything not stated here stays Unknown (never inherited
// from its family).

export type ExactModality = 'text' | 'image' | 'audio' | 'video' | 'file';

/** v6.6.6.6 Gate E4 — "no text output limit" is a FACT, distinct from Unknown and from any number. */
export type OutputLimit =
  | { kind: 'tokens'; value: number }
  /** `defaultTokens`: what the provider applies when a request names no cap (v6.8.8.12 Gate Z.0). */
  | { kind: 'unlimited'; statement: string; defaultTokens?: number }
  | { kind: 'unknown'; reason: string };

/** A tri-state capability fact with provenance. Unknown is first-class. */
export type ExactFact = 'supported' | 'unsupported' | 'unknown';

/**
 * v6.6.6.6 Gate E — how pricing MODES combine. Each combination is stated by
 * the provider or it is `not-documented`; LocAI never infers one (e.g. it does
 * not assume Fast Mode can be batched at 50%, or batch discounts fast rates).
 */
export type ComboStatus = 'supported' | 'unsupported' | 'not-documented';

export interface ExactModelContract {
  provider: 'anthropic' | 'openai' | 'xai';
  model: string;
  label: string;
  released: string;
  retirement?: string;
  /** Lifecycle / alias state (E5). */
  lifecycle: 'active' | 'deprecated' | 'retired';
  aliases?: string[];
  contextWindow: number;
  /** Max output tokens as a number, when (and only when) `outputLimit` is a token cap. */
  maxOutput?: number;
  outputLimit: OutputLimit;
  input: ExactModality[];
  output: ExactModality[];
  /** 'adaptive-default-between-tools': adaptive is on by default, `disabled` is a 400, and the lowest setting is `between_tools`. */
  thinking: 'adaptive-always-on' | 'adaptive-default-between-tools' | 'adaptive-default' | 'reasoning-effort';
  /** 'auto-only': a forced `tool_choice` (`any` or a named `tool`) is rejected — LocAI sends `auto` (or nothing) and never forces a tool. */
  toolChoice?: 'auto-only';
  /** v6.8.8.12 Gate Z.0: the effort is stated on every request that has one, the model's own default included. Absent: a level equal
   *  to the default is left out. */
  effortOnEveryRequest?: true;
  efforts: string[];
  defaultEffort: string;
  /** Caller parameters (E5). */
  params: { temperature: ExactFact };
  reasoningModes?: string[];
  knowledgeCutoff?: string;
  functionCalling: ExactFact;
  structuredOutput: ExactFact;
  /** Provider-hosted tools documented for this id; 'unknown' when not documented. */
  hostedTools: string[] | 'unknown';
  /** Per 1M tokens, standard tier, short context. */
  pricing: {
    input: number; output: number; cachedInput?: number; cacheWrite?: number; cacheWrite1h?: number;
    /** Above `aboveInputTokens` input tokens the WHOLE request is billed at these rates (boundary is inclusive-below: ≤ threshold is standard). */
    longContext?: { aboveInputTokens: number; input: number; output: number; cachedInput?: number; cacheWrite?: number; cacheWrite1h?: number };
    /** Batch (and Flex, where stated) as a multiplier on the applicable standard rates; `unknown` = not published. */
    batch: { status: 'priced'; multiplier: number; appliesTo: Array<'input' | 'output' | 'cachedInput' | 'cacheWrite'>; flex?: boolean } | { status: 'unknown'; reason: string };
    fastMode:
      | { status: 'priced'; multiplier: number; access: 'general' | 'research-preview'; request?: FastModeRequest }
      | { status: 'priced'; input: number; output: number; access: 'general' | 'research-preview'; request?: FastModeRequest; stacksWith: string[] }
      | { status: 'unsupported'; reason: string }
      | { status: 'unknown'; reason: string };
    combinations: { fastBatch: ComboStatus; fastLongContext: ComboStatus };
  };
  /** Request restrictions that change what LocAI may send (transport restrictions, E5). */
  restrictions: string[];
  sources: string[];
  verifiedOn: string;
  /** Facts that could not be confirmed first-party. */
  unknowns: string[];
  /** Dated, owner-authorized review input; not builder network access or provider-live acceptance. */
  reviewInput?: { commit: string; path: string };
  /** v6.8.2 Lane E — prices that apply ONLY on a named service/endpoint for this model.
   *  They never replace `pricing` (the model's normal Responses/Chat rate); a caller
   *  must ask for the service explicitly (`canonicalEndpointRates`). */
  endpointPricing?: Partial<Record<EndpointServiceId, EndpointPricing>>;
  /** v6.8.8.5 session 4 (Gate M): the picker line, written once (the provider's roster lists a record from it). */
  blurb?: string;
  /** Gate M: the test that sends this id through its real request builder (the request-shape test registry reads it). */
  requestShapeTest?: string;
}

/** v6.8.2 — services whose billing differs from the model's normal text pricing. */
export type EndpointServiceId = 'decisions';
export interface EndpointPricing {
  /** The exact wire endpoint this price is valid for. */
  endpoint: string;
  label: string;
  /** Per 1M tokens. A dimension priced 0 is a documented no-charge, not an Unknown. */
  input: number; cachedInput: number; cacheWrite: number; output: number;
  /** Dimensions the service bills at all. Forecasts and settlement use exactly these. */
  billable: ReadonlyArray<'input' | 'cachedInput' | 'cacheWrite' | 'output'>;
  /** The contract's documented long-context INPUT multiplier still applies on this service. */
  longContextInputApplies: boolean;
  /** Documented regional-processing premiums may apply; LocAI applies none it cannot observe. */
  regionalAdjustmentsMayApply: boolean;
  effectiveDate: string;
  source: string;
  note: string;
}

/** The wire shape a priced Fast Mode requires. */
export interface FastModeRequest { body: Record<string, unknown>; betaHeader?: string }

/** v6.8.8.12 s2A (A2): how OpenAI is asked, on Responses. A record carries it only where its own facts price the tier. */
const OPENAI_FAST: FastModeRequest = { body: { service_tier: 'fast' } };
/** v6.8.8.12 s2B (0.1): xAI's Priority tier, on Responses and Chat Completions. */
const XAI_PRIORITY: FastModeRequest = { body: { service_tier: 'priority' } };

/* Owner-frozen build inputs (v6.6.6.6 plan §E), prices verified 2026-09-23. */
export const EXACT_MODEL_CONTRACTS: readonly ExactModelContract[] = [
  /* Claude Fable 5.2 — owner facts verified 2026-11-12. LocAI never replays thinking blocks across turns:
     src/utils/anthropic.ts builds `convo` from text/image parts only and echoes signed thinking blocks back
     only inside one call's own tool loop, so the "dropped, never replayed" rule below holds by construction. */
  {
    provider: 'anthropic', model: 'claude-fable-5-2', label: 'Claude Fable 5.2', released: '2026-11-09', retirement: 'not before 2027-11-09', lifecycle: 'active',
    contextWindow: 1_000_000, maxOutput: 128_000, outputLimit: { kind: 'tokens', value: 128_000 }, input: ['text', 'image'], output: ['text'],
    thinking: 'adaptive-always-on', toolChoice: 'auto-only', efforts: ['low', 'medium', 'high', 'xhigh', 'max'], defaultEffort: 'high',
    // Ty's direction (2026-11-13) and Anthropic's API reference: Fable 5.2 takes the same server tools as Opus 5.5 (web search
    // and fetch, code execution, tool search, computer use through computer_toolset_20260801, MCP).
    params: { temperature: 'unsupported' }, functionCalling: 'supported', structuredOutput: 'unknown', hostedTools: ['webSearch', 'urlContext', 'codeInterpreter', 'toolSearch', 'computerUse', 'mcp'],
    pricing: { input: 8, output: 40, cachedInput: 0.20, cacheWrite: 10, cacheWrite1h: 16,
      batch: { status: 'unknown', reason: "Not in the owner's 2026-11-12 facts." },
      /* v6.8.8.12 s2A (A2): Anthropic's fast-mode page, read 2026-12-23: available on the Claude API for this id, $16/$80, across
         the whole context window; cache multipliers apply on top; not with the Batch API. No beta header is asked for it. */
      fastMode: { status: 'priced', input: 16, output: 80, access: 'general', request: { body: { speed: 'fast' } }, stacksWith: ['prompt-cache'] },
      combinations: { fastBatch: 'unsupported', fastLongContext: 'supported' } },
    restrictions: [
      'Thinking is always on and cannot be turned off; there is no manual budget_tokens.',
      'Omit temperature, top_p and top_k.',
      'Never send a forced tool_choice (any or a named tool): it returns a 400; LocAI sends auto only.',
      'Thinking blocks are tied to the conversation prefix they came from: when LocAI edits or packs earlier history, changes the system prompt or tools, or the user switches models, they are dropped, never replayed, and never handed to an older Claude model.',
      'Anthropic requires 30-day data retention for this model.',
      'Fast mode ($16 in / $80 out per 1M) is sent only when it is switched on for a turn; a fast and a standard request do not share a cached prefix.',
      'Published Batch discount (half base input/output) is pricing evidence only; Batch execution is not enabled for this model.',
    ],
    sources: ['https://platform.claude.com/docs/en/about-claude/models/overview', 'https://platform.claude.com/docs/en/about-claude/pricing'],
    verifiedOn: '2026-11-12', unknowns: ['Batch pricing', 'Live account entitlement'],
  },
  {
    provider: 'anthropic', model: 'claude-haiku-5-5', label: 'Claude Haiku 5.5', released: '2026-10-07', lifecycle: 'active',
    contextWindow: 1_000_000, maxOutput: 128_000, outputLimit: { kind: 'tokens', value: 128_000 }, input: ['text', 'image'], output: ['text'],
    thinking: 'adaptive-default', efforts: ['low', 'medium', 'high', 'xhigh', 'max'], defaultEffort: 'medium',
    params: { temperature: 'unsupported' }, functionCalling: 'supported', structuredOutput: 'unknown', hostedTools: ['webSearch', 'urlContext', 'codeInterpreter', 'toolSearch'],
    pricing: { input: 0.10, output: 0.50, cachedInput: 0.01, cacheWrite: 0.125, cacheWrite1h: 0.20,
      longContext: { aboveInputTokens: 100_000, input: 0.50, output: 2.50, cachedInput: 0.05, cacheWrite: 0.625, cacheWrite1h: 1.00 },
      batch: { status: 'priced', multiplier: 0.5, appliesTo: ['input', 'output'] },
      fastMode: { status: 'unknown', reason: 'No Haiku 5.5 Fast Mode contract is verified in the approved packet.' },
      combinations: { fastBatch: 'not-documented', fastLongContext: 'not-documented' } },
    restrictions: [
      'Adaptive thinking defaults on at medium effort; low/medium/high/xhigh/max are documented. Thinking disabled is legal only at low/medium/high; manual budgets are rejected.',
      'Omit temperature, top_p and top_k. Manual budget_tokens and final assistant prefill are not supported.',
      'The whole request uses the higher tier above 100,000 total prompt tokens, including cache reads and writes.',
      'Tokenizer differs from Haiku 4.5; heuristic counts are not exact. Admission uses the canonical UTF-8 bound; unbounded multimodal exposure remains Unknown.',
      'Published Batch discount is pricing evidence only; Batch execution and 300K-output beta are not enabled for this model.',
      'Custom functions and version-qualified web search/fetch, code execution and tool search reuse existing consent and billing guards. Computer/browser toolset replay and hidden-definition exposure are unqualified in LocAI; MCP roster binding, structured output and explicit cache minimum remain unqualified in this transport.',
    ],
    sources: ['https://platform.claude.com/docs/en/models/haiku-5-5/overview', 'https://platform.claude.com/docs/en/models/haiku-5-5/whats-new-haiku-5-5', 'https://platform.claude.com/docs/en/about-claude/pricing', 'https://platform.claude.com/docs/en/models/haiku-5-5/migration-guide', 'https://platform.claude.com/docs/en/build-with-claude/prompt-engineering/prompting-claude-haiku-5-5', 'https://platform.claude.com/docs/en/agents-and-tools/tool-use/tool-search-tool', 'https://platform.claude.com/docs/en/agents-and-tools/tool-use/web-search-tool', 'https://platform.claude.com/docs/en/agents-and-tools/tool-use/web-fetch-tool', 'https://platform.claude.com/docs/en/agents-and-tools/tool-use/code-execution-tool', 'https://platform.claude.com/docs/en/agents-and-tools/tool-use/computer-use-tool', 'https://platform.claude.com/docs/en/agents-and-tools/tool-use/browser-use-tool'],
    verifiedOn: '2026-10-13', reviewInput: { commit: 'ba2e6121b1e9d4c18ccd64433e65483c5780a94f', path: 'docs/qualification/v6.8.3.4/gate-0/EXTERNAL_VENDOR_AND_ISSUE_EVIDENCE_2026-10-12.md' },
    unknowns: ['MCP roster binding, structured output and explicit cache minimum', 'Live account entitlement, generation compatibility and actual charges', 'Batch execution eligibility and beta-output support in LocAI'],
  },
  /* v6.8.8.12 Gate Z.0 — Claude Opus 5.6 and Claude Sonnet 5.6, from Ty's facts (Anthropic's pages, read 2026-12-23) and read again
     on the pricing page and both migration guides 2026-12-24. Unlike Sonnet 5.5, Sonnet 5.6 rejects `between_tools`: on both,
     thinking cannot be turned down except by effort. */
  {
    provider: 'anthropic', model: 'claude-opus-5-6', label: 'Claude Opus 5.6', released: '2026-12-21', retirement: 'not before 2027-12-21', lifecycle: 'active',
    contextWindow: 1_000_000, maxOutput: 128_000, outputLimit: { kind: 'tokens', value: 128_000 }, input: ['text', 'image'], output: ['text'],
    thinking: 'adaptive-always-on', toolChoice: 'auto-only', efforts: ['low', 'medium', 'high', 'xhigh', 'max'], defaultEffort: 'medium', effortOnEveryRequest: true,
    params: { temperature: 'unsupported' }, functionCalling: 'supported', structuredOutput: 'supported', hostedTools: ['webSearch', 'urlContext', 'codeInterpreter', 'toolSearch', 'computerUse', 'mcp'],
    pricing: { input: 4, output: 20, cachedInput: 0.20, cacheWrite: 5, cacheWrite1h: 8,
      batch: { status: 'priced', multiplier: 0.5, appliesTo: ['input', 'output'] },
      /* The pricing page lists $8 / $40 for it, "on Claude Models on Google Cloud (Anthropic managed)" only. */
      fastMode: { status: 'unsupported', reason: 'Fast mode for Claude Opus 5.6 is Google Cloud only right now, not on the native Claude API.' },
      combinations: { fastBatch: 'unsupported', fastLongContext: 'unsupported' } },
    restrictions: [
      'Adaptive thinking is always on: thinking.type "disabled", "between_tools" and a manual budget_tokens each return a 400. Effort sets the depth.',
      'Omit temperature, top_p and top_k.',
      'tool_choice is auto or none only; a forced one (any or a named tool) returns a 400.',
      'No assistant prefill: the last message is a user turn.',
      'Computer use is computer_toolset_20260801 only; computer_20251124 returns a 400.',
      'Anthropic requires 30-day data retention for this model unless the organization is eligible for zero data retention.',
      'A thinking summary arrives when its stretch of reasoning ends, not during it.',
      'Its thinking blocks are not read by any other model; they go back unchanged, in place, in the conversation that made them.',
    ],
    sources: ['https://platform.claude.com/docs/en/models/opus-5-6/overview', 'https://platform.claude.com/docs/en/models/opus-5-6/migration-guide', 'https://platform.claude.com/docs/en/about-claude/pricing', 'https://platform.claude.com/docs/en/build-with-claude/effort', 'https://platform.claude.com/docs/en/build-with-claude/fast-mode'],
    verifiedOn: '2026-12-23', unknowns: ['Live account entitlement and actual charges'],
    requestShapeTest: 'tests/exact-models/claude-opus-5-6-contract.ts',
  },
  {
    provider: 'anthropic', model: 'claude-sonnet-5-6', label: 'Claude Sonnet 5.6', released: '2026-12-21', retirement: 'not before 2027-12-21', lifecycle: 'active',
    contextWindow: 1_000_000, maxOutput: 128_000, outputLimit: { kind: 'tokens', value: 128_000 }, input: ['text', 'image'], output: ['text'],
    thinking: 'adaptive-always-on', toolChoice: 'auto-only', efforts: ['low', 'medium', 'high', 'xhigh', 'max'], defaultEffort: 'medium', effortOnEveryRequest: true,
    params: { temperature: 'unsupported' }, functionCalling: 'supported', structuredOutput: 'supported', hostedTools: ['webSearch', 'urlContext', 'codeInterpreter', 'toolSearch', 'computerUse', 'mcp'],
    pricing: { input: 2, output: 10, cachedInput: 0.10, cacheWrite: 2.50, cacheWrite1h: 4,
      batch: { status: 'priced', multiplier: 0.5, appliesTo: ['input', 'output'] },
      fastMode: { status: 'unsupported', reason: 'Claude Sonnet 5.6 does not offer Fast mode on the Claude API.' },
      combinations: { fastBatch: 'unsupported', fastLongContext: 'unsupported' } },
    restrictions: [
      'Adaptive thinking is always on: thinking.type "disabled", "between_tools" (Sonnet 5.5 took it) and a manual budget_tokens each return a 400. Effort sets the depth.',
      'Omit temperature, top_p and top_k.',
      'tool_choice is auto or none only; a forced one (any or a named tool) returns a 400.',
      'No assistant prefill: the last message is a user turn.',
      'Computer use is computer_toolset_20260801 only; earlier versions return a 400.',
      'A thinking summary arrives when its stretch of reasoning ends, not during it.',
      'Its thinking blocks are read by one other model only, claude-opus-5-6; they go back unchanged, in place, in the conversation that made them.',
    ],
    sources: ['https://platform.claude.com/docs/en/models/sonnet-5-6/overview', 'https://platform.claude.com/docs/en/models/sonnet-5-6/migration-guide', 'https://platform.claude.com/docs/en/about-claude/pricing', 'https://platform.claude.com/docs/en/build-with-claude/effort', 'https://platform.claude.com/docs/en/build-with-claude/fast-mode'],
    verifiedOn: '2026-12-23', unknowns: ['Live account entitlement and actual charges'],
    requestShapeTest: 'tests/exact-models/claude-sonnet-5-6-contract.ts',
  },
  {
    provider: 'anthropic', model: 'claude-opus-5-5', label: 'Claude Opus 5.5', released: '2026-09-22', retirement: 'not before 2027-09-22', lifecycle: 'active',
    contextWindow: 1_000_000, maxOutput: 128_000, outputLimit: { kind: 'tokens', value: 128_000 }, input: ['text', 'image'], output: ['text'],
    thinking: 'adaptive-always-on', efforts: ['low', 'medium', 'high', 'xhigh', 'max'], defaultEffort: 'medium',
    params: { temperature: 'unsupported' }, functionCalling: 'supported', structuredOutput: 'unknown', hostedTools: ['webSearch', 'urlContext', 'codeInterpreter', 'toolSearch', 'computerUse', 'mcp'],
    pricing: { input: 4, output: 20, cachedInput: 0.20, cacheWrite: 5, cacheWrite1h: 8,
      batch: { status: 'priced', multiplier: 0.5, appliesTo: ['input', 'output'] },
      fastMode: { status: 'priced', input: 8, output: 40, access: 'general',
        request: { body: { speed: 'fast' }, betaHeader: 'fast-mode-2026-02-01' },
        stacksWith: ['prompt-cache', 'data-residency'] },
      /* v6.8.8.5 session 4 (Gate P): Anthropic's fast-mode page (platform.claude.com/docs/en/build-with-claude/fast-mode,
         read 12-03; not checked by the planner): "Fast mode is not available with the Batch API", and fast mode "applies
         across the full context window, including requests over 200k input tokens" (Opus 5.5 has no separate long-context
         tier: the full 1M window is at standard pricing). Both were not-documented. */
      combinations: { fastBatch: 'unsupported', fastLongContext: 'supported' } },
    restrictions: [
      'Adaptive thinking is always on; thinking cannot be disabled.',
      'Forced tool use (tool_choice any/tool) returns an error.',
      'The computer_20251124 computer-use tool is not accepted on the Claude API.',
      'Thinking blocks are tied to the model and the conversation.',
      'Batch API max output 300K only with the output-300k-2026-03-24 beta header.',
      'Fast mode is available on the Claude API (read 2026-12-23): speed:"fast"; the fast-mode-2026-02-01 beta header it needed as a preview is still sent.',
    ],
    sources: ['https://platform.claude.com/docs/en/models/opus-5-5/overview', 'https://platform.claude.com/docs/en/build-with-claude/fast-mode', 'https://platform.claude.com/docs/en/agents-and-tools/tool-use/overview'],
    verifiedOn: '2026-09-23', unknowns: ['Fast mode on this account (a live call proves it)'],
  },
  {
    provider: 'anthropic', model: 'claude-sonnet-5-5', label: 'Claude Sonnet 5.5', released: '2026-09-28', retirement: 'not before 2027-09-28', lifecycle: 'active',
    contextWindow: 1_000_000, maxOutput: 128_000, outputLimit: { kind: 'tokens', value: 128_000 }, input: ['text', 'image'], output: ['text'],
    thinking: 'adaptive-default-between-tools', efforts: ['low', 'medium', 'high', 'xhigh', 'max'], defaultEffort: 'high', toolChoice: 'auto-only',
    // Whether Sonnet 5.5 still takes `temperature` was not confirmed first-party: it stays UNKNOWN and none is sent (never inherited from Sonnet 5 / Opus 5.5).
    params: { temperature: 'unknown' }, functionCalling: 'supported', structuredOutput: 'unknown', hostedTools: ['webSearch', 'urlContext', 'codeInterpreter', 'toolSearch', 'computerUse', 'mcp'],
    /* v6.8.8 Gate 0 (issue 52) — cache hits and refreshes are $0.10 / MTok (0.05× input), not $0.20: Anthropic's pricing
       table, https://platform.claude.com/docs/en/about-claude/pricing, read 2026-11-19. */
    pricing: { input: 2, output: 10, cachedInput: 0.10, cacheWrite: 2.50, cacheWrite1h: 4,
      batch: { status: 'priced', multiplier: 0.5, appliesTo: ['input', 'output'] },
      fastMode: { status: 'unknown', reason: 'Fast Mode is not documented for Sonnet 5.5 in the sources reviewed.' },
      combinations: { fastBatch: 'not-documented', fastLongContext: 'not-documented' } },
    restrictions: [
      'thinking:{type:"disabled"} returns a 400; the lowest setting is thinking:{type:"between_tools"}.',
      'between_tools is valid only at effort low, medium or high (xhigh/max use adaptive) and accepts no display, budget_tokens or block_binding.',
      'With between_tools, effort is locked for the conversation: a differing per-message effort is a 400 and changing top-level effort invalidates the prompt cache.',
      'Adaptive thinking is on by default; thinking blocks arrive with display "omitted" (empty text + signature) and must be passed back unchanged.',
      'A forced tool_choice (any / a named tool) must not be sent — use auto; thinking blocks are replayed unchanged in tool loops, including empty display text plus signature.',
      'New stop reasons: refusal and model_context_window_exceeded.',
      'Batch API max output 300K only with the output-300k-2026-03-24 beta header.',
    ],
    sources: ['https://platform.claude.com/docs/en/models/sonnet-5-5/overview', 'https://platform.claude.com/docs/en/models/sonnet-5-5/migration-guide', 'https://platform.claude.com/docs/en/agents-and-tools/tool-use/overview'],
    verifiedOn: '2026-09-29', unknowns: ['Whether temperature is still accepted (not confirmed first-party)', 'Fast Mode availability', 'Structured-output support'],
  },
  {
    provider: 'openai', model: 'gpt-6.1-sol', label: 'GPT-6.1 Sol', released: 'unknown', lifecycle: 'active', knowledgeCutoff: '2026-04-30',
    contextWindow: 1_050_000, maxOutput: 128_000, outputLimit: { kind: 'tokens', value: 128_000 }, input: ['text', 'image'], output: ['text'],
    thinking: 'reasoning-effort', efforts: ['low', 'medium', 'high', 'xhigh', 'max'], defaultEffort: 'medium', reasoningModes: ['standard', 'pro'],
    params: { temperature: 'unsupported' }, functionCalling: 'supported', structuredOutput: 'supported',
    hostedTools: ['webSearch', 'fileSearch', 'imageGeneration', 'codeInterpreter', 'hostedShell', 'applyPatch', 'skills', 'computerUse', 'mcp', 'toolSearch'],
    pricing: { input: 2, output: 10, cachedInput: .10, cacheWrite: 2.50,
      longContext: { aboveInputTokens: 272_000, input: 4, output: 15, cachedInput: .20, cacheWrite: 5 },
      batch: { status: 'priced', multiplier: .5, appliesTo: ['input', 'output', 'cachedInput', 'cacheWrite'], flex: true },
      fastMode: { status: 'priced', multiplier: 2, access: 'general', request: OPENAI_FAST },
      combinations: { fastBatch: 'not-documented', fastLongContext: 'supported' } },
    restrictions: ['Responses API required for tool calling.', 'No none/minimal effort; no temperature, top_p, top_logprobs or logprobs.', 'Long-context rates apply to the entire request above 272,000 input tokens.', 'Regional processing adds 10% only when the deployment authoritatively requires it.', 'Prompt caching: 1,024-token reusable prefix; modern TTL 30m. Fast/Flex/Batch recorded, not exposed as LocAI controls.'],
    sources: ['https://developers.openai.com/api/docs/models/gpt-6.1-sol', 'https://developers.openai.com/api/docs/pricing', 'https://developers.openai.com/api/docs/guides/prompt-caching'],
    verifiedOn: '2026-10-01', unknowns: ['Release date was not specified in the frozen owner contract.'],
  },
  {
    provider: 'openai', model: 'gpt-6.1-terra', label: 'GPT-6.1 Terra', released: '2026-10-26', lifecycle: 'active',
    contextWindow: 1_050_000, maxOutput: 128_000, outputLimit: { kind: 'tokens', value: 128_000 }, input: ['text', 'image'], output: ['text'],
    thinking: 'reasoning-effort', efforts: ['none', 'low', 'medium', 'high', 'xhigh', 'max'], defaultEffort: 'medium',
    params: { temperature: 'unknown' }, functionCalling: 'supported', structuredOutput: 'unknown', hostedTools: 'unknown',
    pricing: { input: 1, output: 5, cachedInput: .05, cacheWrite: 1.25,
      longContext: { aboveInputTokens: 272_000, input: 2, output: 7.50, cachedInput: .10, cacheWrite: 2.50 },
      batch: { status: 'unknown', reason: "Not in the owner's facts" },
      fastMode: { status: 'unknown', reason: "Not in the owner's facts" },
      combinations: { fastBatch: 'not-documented', fastLongContext: 'not-documented' } },
    restrictions: [
      'Maximum input is 922,000 tokens (context window 1,050,000).',
      'Responses API required for tool calling.',
      'Effort none is supported. With any effort other than none, omit temperature, top_p and log-probability fields; LocAI never sends temperature for this model.',
      'Long-context rates apply to the entire request above 272,000 input tokens; at exactly 272,000 the base rate applies.',
      'Cache write is $1.25 per 1M at the 30-minute TTL LocAI sends ($2.50 above 272K); a 12-hour cache write would be $2.50 ($5.00 above 272K) and is not used.',
    ],
    sources: ['https://developers.openai.com/api/docs/models/gpt-6.1-terra', 'https://developers.openai.com/api/docs/pricing'],
    verifiedOn: '2026-11-12', unknowns: ['Batch/flex and Fast Mode pricing, hosted-tool matrix and structured-output support are not in the owner facts.'],
  },
  /* GPT-6.2 Sol — wire-in-2-models.md (Sol section) only; nothing taken from GPT-6.1 Sol or any other neighbour.
     Id listed by OpenAI 2026-11-18. Input/output price: Ty (owner), 2026-12-04. Cached input $0.10: model page, 2026-12-04.
     Limits, modalities, thinking, temperature and tools: GPT-6.2 Sol model page, read 2026-12-04. */
  {
    provider: 'openai', model: 'gpt-6.2-sol', label: 'GPT-6.2 Sol', released: 'unknown', lifecycle: 'active',
    contextWindow: 1_050_000, maxOutput: 128_000, outputLimit: { kind: 'tokens', value: 128_000 }, input: ['text', 'image'], output: ['text'],
    thinking: 'reasoning-effort', efforts: ['low', 'medium', 'high', 'xhigh', 'max'], defaultEffort: 'medium', reasoningModes: ['standard', 'pro'],
    params: { temperature: 'unsupported' }, functionCalling: 'supported', structuredOutput: 'supported',
    hostedTools: ['webSearch', 'fileSearch', 'imageGeneration', 'codeInterpreter', 'hostedShell', 'applyPatch', 'skills', 'computerUse', 'mcp', 'toolSearch'],
    pricing: { input: 2, output: 10, cachedInput: 0.10,
      batch: { status: 'unknown', reason: 'Not in the confirmed facts (wire-in-2-models.md, 2026-12-04).' },
      /* v6.8.8.12 s2B (0.1): confirmed by Ty (owner), 2026-12-23: OpenAI's Fast tier at 2x, $4 / $20. */
      fastMode: { status: 'priced', multiplier: 2, access: 'general', request: OPENAI_FAST },
      combinations: { fastBatch: 'not-documented', fastLongContext: 'not-documented' } },
    restrictions: [
      'Temperature is not supported: LocAI never sends temperature for this model.',
      'No none/minimal effort: levels are low, medium, high, xhigh, max (medium default).',
      'Max output 128,000 tokens is sent as max_output_tokens (Responses) / max_tokens (Chat Completions).',
    ],
    sources: [
      'https://developers.openai.com/api/docs/models/gpt-6.2-sol (read 2026-12-04: limits, modalities, thinking, temperature, tools, cached input $0.10)',
      'Ty (owner), 2026-12-04: $2 input / $10 output per 1M tokens',
      'Ty (owner), 2026-12-23: Fast tier (service_tier "fast") at 2x',
      'https://developers.openai.com/api/docs/deprecations (read 2026-12-04)',
      'OpenAI model list, 2026-11-18 (id gpt-6.2-sol listed)',
    ],
    verifiedOn: '2026-12-04',
    unknowns: [
      'Release date not in the confirmed facts.',
      'Retirement: the Deprecations page (read 2026-12-04) was recorded as "Jun 11, 2026", a date before the id was listed (2026-11-18); not applied until the owner confirms it.',
      'Tool prices: unknown (a Business Pricing figure awaits owner confirmation).',
      'Long-context tier, cache-write, and Batch/Flex pricing are not in the confirmed facts.',
      'Calling restrictions (API-only, streaming, batch) were not stated concretely.',
    ],
    requestShapeTest: 'tests/provider-wire/v6886-gpt-6-2-sol.ts',
  },
  /* v6.8.8.13 s5 (B1): GPT-6.3 Astra. Facts: Ty's session 5 kickoff, read from OpenAI's pages 2026-12-24. No value is taken from
     GPT-6.2 Astra: unlike it, 6.3 has no Pro reasoning mode and no Ultrafast tier, so neither is ever sent. Its beta
     `persistent` mode has no published price and is left out of every request. */
  {
    provider: 'openai', model: 'gpt-6.3-astra', label: 'GPT-6.3 Astra', released: '2026-12-11', lifecycle: 'active', knowledgeCutoff: '2026-05-18',
    contextWindow: 1_050_000, maxOutput: 128_000, outputLimit: { kind: 'tokens', value: 128_000 }, input: ['text', 'image', 'audio'], output: ['text'],
    thinking: 'reasoning-effort', efforts: ['low', 'medium', 'high', 'xhigh', 'max'], defaultEffort: 'medium', reasoningModes: ['standard'],
    params: { temperature: 'unsupported' }, functionCalling: 'supported', structuredOutput: 'supported',
    hostedTools: ['webSearch', 'fileSearch', 'imageGeneration', 'codeInterpreter', 'hostedShell', 'applyPatch', 'skills', 'computerUse', 'mcp', 'toolSearch'],
    pricing: { input: 8, output: 40, cachedInput: 0.40, cacheWrite: 10,
      longContext: { aboveInputTokens: 272_000, input: 16, output: 60, cachedInput: 0.80, cacheWrite: 20 },
      batch: { status: 'unknown', reason: 'Not in the confirmed facts (session 5 kickoff, 2026-12-24).' },
      fastMode: { status: 'priced', multiplier: 2, access: 'general', request: OPENAI_FAST },
      combinations: { fastBatch: 'not-documented', fastLongContext: 'supported' } },
    restrictions: [
      'Temperature is not supported: LocAI never sends temperature for this model.',
      'No none/minimal effort: levels are low, medium, high, xhigh, max (medium default).',
      'Standard reasoning only: there is no Pro reasoning mode, and LocAI never sends reasoning.mode for this model.',
      'Fast (service_tier "fast") is the only faster tier; there is no Ultrafast tier for this model.',
      'Long-context rate applies to the whole request above 272K input tokens. Fast = 2× the applicable (standard or long-context) rate.',
      'Video is inspected through a tool, never sent as an input.',
      'Max output 128,000 tokens is sent as max_output_tokens (Responses) / max_tokens (Chat Completions).',
    ],
    sources: [
      'https://developers.openai.com/api/docs/models/gpt-6.3-astra',
      'https://developers.openai.com/api/docs/guides/latest-model',
      'https://developers.openai.com/api/docs/models',
      'https://openai.com/index/introducing-gpt-6-3-astra/',
    ],
    verifiedOn: '2026-12-24',
    unknowns: [
      'Batch and Flex prices are not in the confirmed facts.',
      'Fast above 272K input ($32 / $120) is 2× the long-context rate; read in write-ups that quote the model page, not on the page itself.',
      'The beta persistent mode has no published price; LocAI does not offer it.',
      'Retirement date: none announced in the facts read.',
    ],
    requestShapeTest: 'tests/provider-wire/v68813-gpt-6-3-astra.ts',
  },
  /* GPT-6.2 Astra: facts from wire-in-2-models.md, Astra section only (model page read 2026-11-24 and 2026-12-04;
     function-calling guide read 2026-11-24). No value is taken from GPT-6.2 Sol or any other record. */
  {
    provider: 'openai', model: 'gpt-6.2-astra', label: 'GPT-6.2 Astra', released: 'unknown', lifecycle: 'active',
    contextWindow: 1_050_000, maxOutput: 128_000, outputLimit: { kind: 'tokens', value: 128_000 }, input: ['text', 'image'], output: ['text'],
    thinking: 'reasoning-effort', efforts: ['low', 'medium', 'high', 'xhigh', 'max'], defaultEffort: 'medium', reasoningModes: ['standard', 'pro'],
    params: { temperature: 'unsupported' }, functionCalling: 'supported', structuredOutput: 'supported',
    hostedTools: ['webSearch', 'fileSearch', 'imageGeneration', 'codeInterpreter', 'hostedShell', 'applyPatch', 'skills', 'computerUse', 'mcp', 'toolSearch'],
    pricing: { input: 8, output: 40, cachedInput: 0.40,
      batch: { status: 'unknown', reason: 'Not in the confirmed facts (wire-in-2-models.md, Astra section, 2026-12-04).' },
      /* v6.8.8.12 s2B (0.1): confirmed by Ty (owner), 2026-12-23: OpenAI's Fast tier at 2x, $16 / $80. */
      fastMode: { status: 'priced', multiplier: 2, access: 'general', request: OPENAI_FAST },
      combinations: { fastBatch: 'not-documented', fastLongContext: 'not-documented' } },
    restrictions: [
      'Temperature is not supported: LocAI never sends temperature for this model.',
      'No none/minimal effort: levels are low, medium, high, xhigh, max (medium default).',
      'Max output 128,000 tokens is sent as max_output_tokens (Responses) / max_tokens (Chat Completions).',
      'Fine-tuning is not supported (model page, read 2026-11-24).',
    ],
    sources: [
      'https://developers.openai.com/api/docs/models/gpt-6.2-astra (read 2026-12-04: $8 input / $40 output / $0.40 cached input per 1M tokens, 1,050,000 context, 128,000 max output, thinking standard/pro, levels low–max, medium default, temperature not supported)',
      'https://developers.openai.com/api/docs/models/gpt-6.2-astra (read 2026-11-24: built-in tools, text+image in, text out, fine-tuning not supported, other names gpt-6.2-astra)',
      'https://developers.openai.com/api/docs/guides/function-calling?api-mode=responses (read 2026-11-24: function calling, structured output)',
      'OpenAI model list, 2026-11-18 (id gpt-6.2-astra listed)',
      'Ty (owner), 2026-12-23: Fast tier (service_tier "fast") at 2x',
    ],
    verifiedOn: '2026-12-04',
    unknowns: [
      'Release date not in the confirmed facts.',
      'Retirement date: not found (looked 2026-11-24, 3 pages read; the value read was not for this model).',
      'Tool prices: unknown (a Pricing | OpenAI API figure awaits owner confirmation).',
      'Long-context tier, cache-write, and Batch/Flex pricing are not in the confirmed facts.',
    ],
    requestShapeTest: 'tests/provider-wire/v6886-gpt-6-2-astra.ts',
  },
  {
    provider: 'openai', model: 'gpt-6-sol', label: 'GPT-6 Sol', released: '2026-09-22', lifecycle: 'active',
    contextWindow: 1_050_000, maxOutput: 128_000, outputLimit: { kind: 'tokens', value: 128_000 }, input: ['text', 'image', 'file'], output: ['text'],
    thinking: 'reasoning-effort', efforts: ['none', 'low', 'medium', 'high', 'xhigh', 'max'], defaultEffort: 'medium',
    params: { temperature: 'unknown' }, functionCalling: 'supported', structuredOutput: 'supported', hostedTools: 'unknown',
    pricing: { input: 2, output: 10, cachedInput: 0.20, cacheWrite: 2.50,
      longContext: { aboveInputTokens: 272_000, input: 4, output: 15, cachedInput: 0.40, cacheWrite: 5 },
      batch: { status: 'priced', multiplier: 0.5, appliesTo: ['input', 'output', 'cachedInput', 'cacheWrite'], flex: true },
      fastMode: { status: 'priced', multiplier: 2, access: 'general', request: OPENAI_FAST },
      combinations: { fastBatch: 'not-documented', fastLongContext: 'supported' } },
    restrictions: ['Long-context rate applies to the whole request above 272K input tokens.', 'Fast = 2× the applicable (standard or long-context) rate.'],
    sources: ['https://developers.openai.com/api/docs/models/gpt-6-sol', 'https://developers.openai.com/api/docs/pricing'],
    verifiedOn: '2026-09-23', unknowns: ['Fast Mode combined with Batch/Flex (not documented)'],
  },
  {
    provider: 'openai', model: 'gpt-6-luna', label: 'GPT-6 Luna', released: '2026-09-22', lifecycle: 'active',
    contextWindow: 1_050_000, maxOutput: 128_000, outputLimit: { kind: 'tokens', value: 128_000 }, input: ['text', 'image', 'file'], output: ['text'],
    thinking: 'reasoning-effort', efforts: ['none', 'low', 'medium', 'high', 'xhigh', 'max'], defaultEffort: 'medium',
    params: { temperature: 'unknown' }, functionCalling: 'supported', structuredOutput: 'supported', hostedTools: 'unknown',
    pricing: { input: 0.10, output: 0.50, cachedInput: 0.01, cacheWrite: 0.125,
      longContext: { aboveInputTokens: 272_000, input: 0.20, output: 0.75, cachedInput: 0.02, cacheWrite: 0.25 },
      batch: { status: 'priced', multiplier: 0.5, appliesTo: ['input', 'output', 'cachedInput', 'cacheWrite'], flex: true },
      fastMode: { status: 'priced', multiplier: 2, access: 'general', request: OPENAI_FAST },
      combinations: { fastBatch: 'not-documented', fastLongContext: 'supported' } },
    restrictions: ['Long-context rate applies to the whole request above 272K input tokens.', 'Fast = 2× the applicable (standard or long-context) rate.'],
    sources: ['https://developers.openai.com/api/docs/models/gpt-6-luna', 'https://developers.openai.com/api/docs/pricing'],
    verifiedOn: '2026-09-23', unknowns: ['Fast Mode combined with Batch/Flex (not documented)'],
    /* v6.8.2 Lane E — owner-verified against OpenAI's first-party Decisions guide on 2026-10-08.
       Applies to POST /v1/decisions ONLY. Every other GPT-6 Luna request keeps `pricing` above. */
    endpointPricing: {
      decisions: {
        endpoint: '/v1/decisions', label: 'OpenAI Decisions · GPT-6 Luna',
        input: 0.10, cachedInput: 0, cacheWrite: 0, output: 0, billable: ['input'],
        longContextInputApplies: true, regionalAdjustmentsMayApply: true, effectiveDate: '2026-10-08',
        source: 'OpenAI first-party Decisions guide (developers.openai.com API docs) · owner-verified 2026-10-08',
        note: 'Input tokens only. No cache-read, cache-write or output-token charge on /v1/decisions. Regional-processing premiums and long-context input multipliers may apply where documented.',
      },
    },
  },
  {
    provider: 'xai', model: 'grok-4.7', label: 'Grok 4.7', released: '2026-09-21', lifecycle: 'active',
    /* "Defaults to 128,000 when unset", visible output only: docs.grok.com API reference, read 2026-12-24. */
    contextWindow: 500_000, outputLimit: { kind: 'unlimited', statement: 'xAI documents no text output limit for Grok 4.7.', defaultTokens: 128_000 },
    input: ['text', 'image'], output: ['text'],
    thinking: 'reasoning-effort', efforts: ['low', 'medium', 'high', 'xhigh'], defaultEffort: 'high',
    params: { temperature: 'unknown' }, functionCalling: 'supported', structuredOutput: 'supported', hostedTools: ['webSearch', 'xSearch', 'imageGeneration', 'codeInterpreter', 'attachmentSearch', 'fileSearch', 'mcp'],
    pricing: { input: 2, output: 6, cachedInput: 0.50, longContext: { aboveInputTokens: 200_000, input: 4, output: 12, cachedInput: 1.00 },
      /* v6.8.8.5 session 4 (Gate P, Q17): xAI's model page (read 2026-12-04) says Batch API supported, 20% off standard.
         Session 5 (X6): settled by Ty's screenshot of docs.grok.com/docs/models/grok-4.7 with "Show batch API pricing" switched on (2026-12-04):
         batch input $1.60, output $4.80, cached input $0.40 per 1M. The 20% covers cached input too, so a cached token in a batch is $0.40. */
      batch: { status: 'priced', multiplier: 0.8, appliesTo: ['input', 'output', 'cachedInput'] },
      /* v6.8.8.12 s2B (0.1): Priority Processing, read 2026-12-23 on xAI's pricing page: 2x the standard rates for input, output, cached
         and reasoning tokens, cache discount first; Chat Completions and Responses only, never Batch; billed at 2x only when the
         reply says `service_tier: "priority"`. The page doubles "standard rates" and names no exception for long context, so a long
         priority request is reserved at twice the long-context rates. "Grok 4.7 Fast" is another thing: Grok Build only. */
      fastMode: { status: 'priced', multiplier: 2, access: 'general', request: XAI_PRIORITY },
      combinations: { fastBatch: 'unsupported', fastLongContext: 'supported' } },
    restrictions: ['Priority (service_tier "priority") costs 2x and is billed only when the reply confirms it. Grok 4.7 Fast is Grok Build only, not on the public API.', 'US regional endpoint is priced at a 10% premium.', 'Long-context rate applies to the whole request above 200K input tokens.'],
    sources: ['https://docs.x.ai/developers/grok-4-7', 'https://docs.x.ai/developers/models/grok-4.7', 'https://docs.grok.com/docs/models/grok-4.7', 'https://docs.x.ai/developers/advanced-api-usage/priority-processing', 'https://docs.x.ai/developers/pricing'],
    /* Re-read 2026-12-04 (docs.x.ai now redirects to docs.grok.com): $2 / $0.50 cached / $6; above 200K input $4 / $1 / $12. */
    verifiedOn: '2026-12-04',
    unknowns: ['Whether a caller temperature is accepted'],
  },
];

export function exactContractFor(provider: string, model: string): ExactModelContract | undefined {
  const p = provider === 'gpt' ? 'openai' : provider === 'claude' ? 'anthropic' : provider;
  return EXACT_MODEL_CONTRACTS.find(c => c.provider === p && c.model === model);
}

/* ── v6.8.8.5 session 4 (Gate M): one record per model ──────────────────────────────────────────────────────────────────
 * A contract here is the record for its model. The provider tables that LocAI's older code reads (CLAUDE_PRICING,
 * OPENAI_CHAT_PRICING and its cached-input table, xAI's CHAT_MODELS prices) and the provider rosters take the record's
 * values from these, so a new model is written once, here. The rates are the same numbers the tables held. */
export const contractsOf = (provider: ExactModelContract['provider']): ExactModelContract[] => EXACT_MODEL_CONTRACTS.filter(c => c.provider === provider);
/** [input, output] per 1M tokens, standard tier, for every record of a provider. */
export const contractPriceTable = (provider: ExactModelContract['provider']): Record<string, [number, number]> =>
  Object.fromEntries(contractsOf(provider).map(c => [c.model, [c.pricing.input, c.pricing.output] as [number, number]]));
/** Cached input per 1M tokens, where the record states it. */
export const contractCachedTable = (provider: ExactModelContract['provider']): Record<string, number> =>
  Object.fromEntries(contractsOf(provider).flatMap(c => c.pricing.cachedInput != null ? [[c.model, c.pricing.cachedInput] as [string, number]] : []));
/** Records of a provider not on a hand-kept list (a roster appends them, so a new record is listed). */
export const contractsMissingFrom = (provider: ExactModelContract['provider'], ids: readonly string[]): ExactModelContract[] =>
  contractsOf(provider).filter(c => c.lifecycle === 'active' && !ids.includes(c.model));
