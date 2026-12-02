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
  thinkingLevels: readonly ('low' | 'medium' | 'high' | 'xhigh')[]; defaultThinking: 'low' | 'medium' | 'high' | 'unknown';
  /** Per-field provenance when the brief cites different authorities. */
  evidence?: readonly { fields: readonly string[]; source: string; verifiedOn: string }[];
  params?: { temperature: 'supported' | 'unsupported' | 'unknown'; topP: 'supported' | 'unsupported' | 'unknown'; topK: 'supported' | 'unsupported' | 'unknown' };
  /** The Interactions tools LocAI may send for this exact id (engine names). */
  tools: readonly string[];
  /** Levels the provider documents that LocAI does not offer yet, with why (the exact transport syntax is unconfirmed). */
  thinkingUnknown?: readonly string[];
  apiVersion: 'v1beta' | 'unknown'; tier: 'paid' | 'free-and-paid' | 'unknown'; cache: 'implicit-only' | 'unknown';
  sources: readonly string[]; supportedNeeds: readonly string[];
  limits: string; entitlement: string; unknowns: readonly string[];
}
const CORE_NEEDS = ['text', 'system-instruction', 'thinking', 'streaming', 'provider-state'] as const;
const GEMINI4_TOOL_NEEDS = ['function-calling', 'google-search', 'code-execution', 'url-context', 'file-search', 'google-maps'] as const;
const ARGON_TOOLS = ['mapsGrounding', 'computerUse', 'googleSearch', 'codeExecution', 'urlContext', 'fileSearchStore', 'functions'] as const;
const GEMINI4_TOOLS = ARGON_TOOLS.filter(t => t !== 'computerUse');
export const GEMINI_CARBON = {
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
} satisfies GeminiExactContract;
export const GEMINI_HYDROGEN = {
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
} satisfies GeminiExactContract;
/** Neon facts only from wire-in-gemini-4-neon.md, read 2026-12-02.
 * The brief says "Google" but supplies no Google URL; do not invent one. */
export const GEMINI_NEON: GeminiExactContract = {
  id: 'gemini-4-neon', label: 'Gemini 4 Neon', verifiedOn: '2026-12-02',
  contextWindow: 1_048_576, synchronousOutput: 65_536,
  thinkingLevels: ['low', 'medium', 'high', 'xhigh'], defaultThinking: 'unknown',
  params: { temperature: 'unknown', topP: 'unknown', topK: 'unknown' },
  apiVersion: 'unknown', tier: 'unknown', cache: 'unknown',
  // Basic text chat is the operation requested by the brief; no multimodal support is inferred.
  supportedNeeds: ['text', 'thinking', 'function-calling'], tools: ['functions'],
  sources: [
    'wire-in-gemini-4-neon.md (Google reports id and limits, 2026-12-02; no URL supplied)',
    'https://vercel.com/ai-gateway/models/google/gemini-4-neon',
    'https://apidog.com/blog/gemini-4-neon-thinking-levels/',
  ],
  evidence: [
    { fields: ['id', 'contextWindow', 'synchronousOutput'], source: 'Google, reported in wire-in-gemini-4-neon.md (no Google URL supplied)', verifiedOn: '2026-12-02' },
    { fields: ['thinkingLevels'], source: 'https://apidog.com/blog/gemini-4-neon-thinking-levels/', verifiedOn: '2026-12-02' },
    { fields: ['tools', 'supportedNeeds.function-calling'], source: 'https://vercel.com/ai-gateway/models/google/gemini-4-neon', verifiedOn: '2026-12-02' },
    { fields: ['params', 'defaultThinking', 'apiVersion', 'tier', 'cache', 'unknowns'], source: 'wire-in-gemini-4-neon.md (not confirmed)', verifiedOn: '2026-12-02' },
  ],
  limits: 'Google reports 1,048,576 input tokens and 65,536 maximum reply tokens (2026-12-02). Shared-context accounting and whether thinking consumes the reply limit are unknown.',
  entitlement: 'API tier, account entitlement and retention terms are unknown as of 2026-12-02.',
  unknowns: [
    'Temperature, top_p and top_k support or ranges; default thinking level; thinking wire syntax and budget support',
    'API version, free/paid tiers, account entitlement, retention and caching',
    'Specific hosted tools, structured output, streaming, provider state, system instructions and input/output modalities',
    'Shared-context accounting, thinking-token accounting and long/background output',
    'Cached-input, cache-write, batch, fast, long-context and tool rates; price effective date (brief gives observation date only)',
    'Release date, lifecycle stage, aliases and knowledge cutoff; live generation and tool verification',
  ],
};
/** Every Gemini model with an exact contract. Argon keeps its original constant (its tools are qualified). */
export const GEMINI_EXACT_CONTRACTS: readonly GeminiExactContract[] = [
  { ...GEMINI_ARGON, thinkingLevels: GEMINI_ARGON.thinkingLevels, supportedNeeds: GEMINI_ARGON.supportedNeeds, tools: ARGON_TOOLS, unknowns: [] },
  GEMINI_CARBON, GEMINI_HYDROGEN, GEMINI_NEON,
];
export const geminiExact = (model: string | undefined): GeminiExactContract | undefined => GEMINI_EXACT_CONTRACTS.find(c => c.id === model);
