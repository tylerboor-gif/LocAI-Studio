/** Exact first-party model facts feeding the incumbent Gemini registries.
 * Pricing remains exclusively in geminiPricing → registry/resolver.
 * Evidence: docs/qualification/v6.8.4.1/gate-0/sources (fetched 2026-10-15).
 */
export const GEMINI_ARGON = {
  id: 'gemini-4-argon', label: 'Gemini 4 Argon', verifiedOn: '2026-10-15',
  contextWindow: 1_048_576, synchronousOutput: 65_536, longDecodeOutput: 1_048_576,
  thinkingLevels: ['low','medium','high'] as const, defaultThinking: 'medium' as const,
  apiVersion: 'v1beta' as const, tier: 'paid' as const, cache: 'implicit-only' as const,
  sources: ['https://ai.google.dev/gemini-api/docs/models/gemini-4-argon','https://ai.google.dev/gemini-api/docs/latest-model','https://ai.google.dev/gemini-api/docs/pricing'],
  supportedNeeds: ['text','image-input','audio-input','video-input','document-input','system-instruction','function-calling','structured-output','thinking','google-search','code-execution','url-context','file-search','google-maps','computer-use','streaming','provider-state'] as readonly string[],
  vendorPreview: ['computer-use'] as const,
  limits: 'Unified input + output context. Standard synchronous output includes thinking. Long decode requires background execution and retained provider state; not qualified in this transport.',
  entitlement: 'Paid Gemini API only. Existing Paid-profile credential remains owner-declared/unverified; catalog visibility is not entitlement or invoice proof.',
} as const;

/* ── v6.8.7.2 D11: Gemini 4 Carbon and Gemini 4 Hydrogen, in the same shape ─────────────────────────────────────────────
 * Facts: the owner's four-model reference (verified 2026-11-12 against Google's pages). Hydrogen is a distinct model,
 * not an alias of Carbon: it does not inherit Carbon's thinking list or default. Neither model's tool matrix is in the
 * facts. Ty's direction (2026-11-13): every model gets its tools. Carbon and Hydrogen take the Gemini 4 tool set Argon is
 * qualified for (search, Maps, code execution, URL context, file search, functions), except computer use, which Google
 * offers only on named models. The first live call with each tool proves it; a refusal from Google is shown as is. */
export interface GeminiExactContract {
  id: string; label: string; verifiedOn: string;
  contextWindow: number; synchronousOutput: number;
  thinkingLevels: readonly ('low' | 'medium' | 'high' | 'xhigh')[]; defaultThinking: 'low' | 'medium' | 'high';
  /** The Interactions tools LocAI may send for this exact id (engine names). */
  tools: readonly string[];
  /** Levels the provider documents that LocAI does not offer yet, with why (the exact transport syntax is unconfirmed). */
  thinkingUnknown?: readonly string[];
  apiVersion: 'v1beta'; tier: 'paid' | 'free-and-paid'; cache: 'implicit-only';
  sources: readonly string[]; supportedNeeds: readonly string[];
  limits: string; entitlement: string; unknowns: readonly string[];
}
const CORE_NEEDS = ['text', 'system-instruction', 'thinking', 'streaming', 'provider-state'] as const;
const GEMINI4_TOOL_NEEDS = ['function-calling', 'google-search', 'code-execution', 'url-context', 'file-search', 'google-maps'] as const;
const ARGON_TOOLS = ['mapsGrounding', 'computerUse', 'googleSearch', 'codeExecution', 'urlContext', 'fileSearchStore', 'functions'] as const;
const GEMINI4_TOOLS = ARGON_TOOLS.filter(t => t !== 'computerUse');
export const GEMINI_CARBON: GeminiExactContract = {
  id: 'gemini-4-carbon', label: 'Gemini 4 Carbon', verifiedOn: '2026-11-12',
  contextWindow: 1_048_576, synchronousOutput: 65_536,
  thinkingLevels: ['low', 'medium', 'high'], defaultThinking: 'medium',
  apiVersion: 'v1beta', tier: 'paid', cache: 'implicit-only',
  sources: ['https://ai.google.dev/gemini-api/docs/models', 'https://ai.google.dev/gemini-api/docs/pricing'],
  // Inputs per the reference: text, images, audio, video and documents.
  supportedNeeds: [...CORE_NEEDS, 'image-input', 'audio-input', 'video-input', 'document-input', ...GEMINI4_TOOL_NEEDS], tools: GEMINI4_TOOLS,
  limits: 'Unified input + output context (1,048,576). Synchronous output about 65,536 tokens, thinking included (thinking bills as output). thinking_level only: never thinking_budget or MINIMAL; no xhigh.',
  entitlement: 'Paid Gemini API only (no free tier). The key on the request must be a paid key; catalog visibility is not entitlement.',
  unknowns: ['Tool support confirmed by a live call (offered on the owner\'s direction)', 'Search and Maps grounding charges', 'Live account entitlement and generation'],
};
export const GEMINI_HYDROGEN: GeminiExactContract = {
  id: 'gemini-4-hydrogen', label: 'Gemini 4 Hydrogen', verifiedOn: '2026-11-12',
  // "About 1M shared" and "about 64K" in the facts: LocAI uses the lower round figures until exact numbers are confirmed.
  contextWindow: 1_000_000, synchronousOutput: 64_000,
  thinkingLevels: ['low', 'medium', 'high', 'xhigh'], defaultThinking: 'high',
  apiVersion: 'v1beta', tier: 'free-and-paid', cache: 'implicit-only',
  sources: ['https://ai.google.dev/gemini-api/docs/models', 'https://ai.google.dev/gemini-api/docs/pricing'],
  // Inputs per the reference: text, images, audio and video.
  supportedNeeds: [...CORE_NEEDS, 'image-input', 'audio-input', 'video-input', ...GEMINI4_TOOL_NEEDS], tools: GEMINI4_TOOLS,
  limits: 'About 1M shared context; about 64K synchronous output, thinking included. Thinking low, medium, high (default) and xhigh.',
  entitlement: 'Free and paid API tiers. On the free tier Google may use submitted content to improve its products; the paid tier says it does not.',
  unknowns: ['Exact context and output limits', 'xhigh confirmed by a live call (sent as thinking_level "xhigh")', 'Tool support confirmed by a live call (offered on the owner\'s direction)', 'Search and Maps grounding charges'],
};
/* Gemini 4 Neon — facts only from the owner's brief wire-in-gemini-4-neon.md (gathered 2026-12-02/03); nothing is taken from
 * Argon, Carbon or Hydrogen. Id: listed by Google 2026-12-03. Context 1,048,576 in: reported by Google 2026-12-03. Output
 * 65,536, thinking always on, levels low/medium/high/xhigh, default high, built-in tools (code execution, file search, URL
 * context, computer use, Google Search and Google Maps grounding): Google's guide, 2026-12-03. Function calling and structured
 * output: apidog.com, 2026-12-03. Temperature (ignored in range, 400 out of range): apidog.com, read 2026-12-02. Price: vercel.com
 * AI Gateway, 2026-12-02 (in geminiPricing). Input/output kinds, how it can be called, tier, cached-input and tool prices and
 * retirement date were looked for on 2026-12-02 and not found: recorded as unknowns, never filled from a neighbour. */
export const GEMINI_NEON_SOURCE_DATES: Readonly<Record<string, string>> = {
  'https://docs.cloud.google.com/gemini-enterprise-agent-platform/models/guides/gemini-4-neon': '2026-12-03',
  'https://apidog.com/blog/gemini-4-neon-thinking-levels/': '2026-12-03',
  'https://vercel.com/ai-gateway/models/google/gemini-4-neon': '2026-12-02',
};
export const GEMINI_NEON: GeminiExactContract = {
  id: 'gemini-4-neon', label: 'Gemini 4 Neon', verifiedOn: '2026-12-03',
  contextWindow: 1_048_576, synchronousOutput: 65_536,
  thinkingLevels: ['low', 'medium', 'high', 'xhigh'], defaultThinking: 'high',
  // Tier is not in the facts: treated as paid-only (a free key is refused) until Google's page says otherwise.
  apiVersion: 'v1beta', tier: 'paid', cache: 'implicit-only',
  sources: Object.keys(GEMINI_NEON_SOURCE_DATES),
  // Input kinds are unknown (not found 2026-12-02): text only, no image/audio/video/document input claimed.
  supportedNeeds: [...CORE_NEEDS, ...GEMINI4_TOOL_NEEDS, 'structured-output', 'computer-use'], tools: ARGON_TOOLS,
  limits: 'Context 1,048,576 tokens in; longest reply 65,536 tokens (generation_config.max_output_tokens). Thinking always on: thinking_level low, medium, high (default) or xhigh; never thinking_budget or MINIMAL. Temperature: in-range values are ignored, out-of-range ones are rejected with a 400, so LocAI sends none.',
  entitlement: 'Tier not stated in the facts; LocAI requires a paid Gemini API key. Catalog visibility is not entitlement.',
  unknowns: ['Input kinds (not found 2026-12-02)', 'Output kinds (not found 2026-12-02)', 'How it can be called (not found 2026-12-02)', 'Free or paid tier', 'Cached input price (not found 2026-12-02)', 'Tool prices, incl. Search and Maps grounding (not found 2026-12-02)', 'Retirement date (not found 2026-12-02)', 'xhigh and tools confirmed by a live call'],
};
/** Every Gemini model with an exact contract. Argon keeps its original constant (its tools are qualified). */
export const GEMINI_EXACT_CONTRACTS: readonly GeminiExactContract[] = [
  { ...GEMINI_ARGON, thinkingLevels: GEMINI_ARGON.thinkingLevels, supportedNeeds: GEMINI_ARGON.supportedNeeds, tools: ARGON_TOOLS, unknowns: [] },
  GEMINI_CARBON, GEMINI_HYDROGEN, GEMINI_NEON,
];
export const geminiExact = (model: string | undefined): GeminiExactContract | undefined => GEMINI_EXACT_CONTRACTS.find(c => c.id === model);
