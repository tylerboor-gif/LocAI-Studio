/** Exact first-party model facts: THE record for each Gemini model with an exact contract.
 * v6.8.8.5 session 4 (Gate M): one record per model. Its price (dated periods), its roster line, its request-shape test
 * and its facts are written here once; every other place reads them: the price table rows (geminiPricing), the price log
 * rows it has none for (priceChangeLog), the thinking matrix and sampling rule (modelCapabilities), the output cap and the
 * reasoning-within-cap rule (modelContract), the roster (gemini.ts), the profile (geminiProfiles), the free-tier notice
 * (geminiTierNotice) and the request-shape test registry (modelIntegration). Before, a new Gemini 4 model meant eleven
 * files (job_mx7mlc44_6mv6). The resolver is still utils/exactPricing.ts; this file stays data only (no imports).
 * Evidence: docs/qualification/v6.8.4.1/gate-0/sources (fetched 2026-10-15).
 */
/** A record's text price: dated periods per 1M tokens, as the price table holds them (geminiPricing GeminiTextPricing). */
export interface GeminiRecordPrice {
  periods: Array<{ from?: string; until?: string; rates: { input: number; output: number; cache: number; storagePerMTokHour: number; audioInput?: number; cacheAudio?: number } }>;
  grounding?: { freePromptsPerMonth: number; per1kQueriesUsd: number; sharedAcross: string };
  longContext?: { aboveInputTokens: number; rates: { input: number; output: number; cache: number; audioInput?: number; cacheAudio?: number } };
  /** The page the rates were read from. */
  source: string;
}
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
  /** Gate M: the price, written once (none = no published price: the model stays price-unresolved). */
  pricing?: GeminiRecordPrice;
  /** Gate M: the roster line, written once (the picker text is built from it and the facts above). */
  positioning?: string; badge?: string;
  /** Gate M: the test that sends this id through its real request builder (the request-shape test registry reads it). */
  requestShapeTest?: string;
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
  /* v6.8.7.2 D11 — owner's reference, verified 2026-11-12. Carbon's rate doubles on 2026-12-01: usage is priced by the
     date it happens and older receipts are never repriced. Grounding charges are not in the facts: no `grounding`, so a
     grounded estimate is Unknown. (Moved here from geminiPricing in Gate M; the rates are unchanged.) */
  pricing: { source: 'https://ai.google.dev/gemini-api/docs/pricing', periods: [
    { until: '2026-11-30', rates: { input: 2, output: 10, cache: 0.10, storagePerMTokHour: 0 } },
    { from: '2026-12-01', rates: { input: 4, output: 20, cache: 0.20, storagePerMTokHour: 0 } },
  ] },
  positioning: 'Frontier reasoning', badge: 'PAID',
  requestShapeTest: 'tests/provider-wire/v6872-gemini-carbon-hydrogen.ts',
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
  pricing: { source: 'https://ai.google.dev/gemini-api/docs/pricing', periods: [{ rates: { input: 1.50, output: 7.50, cache: 0.075, storagePerMTokHour: 0 } }] },
  positioning: 'Reasoning',
  requestShapeTest: 'tests/provider-wire/v6872-gemini-carbon-hydrogen.ts',
};
/** Every Gemini model with an exact contract. Argon keeps its original constant (its tools are qualified). */
export const GEMINI_EXACT_CONTRACTS: readonly GeminiExactContract[] = [
  { ...GEMINI_ARGON, thinkingLevels: GEMINI_ARGON.thinkingLevels, supportedNeeds: GEMINI_ARGON.supportedNeeds, tools: ARGON_TOOLS, unknowns: [],
    pricing: { source: 'https://ai.google.dev/gemini-api/docs/pricing', grounding: { freePromptsPerMonth: 5000, per1kQueriesUsd: 14, sharedAcross: 'Gemini 3 and newer' }, periods: [
      { until: '2026-11-30', rates: { input: 2, output: 10, cache: 0.10, storagePerMTokHour: 0 } },
      { from: '2026-12-01', rates: { input: 4, output: 20, cache: 0.20, storagePerMTokHour: 0 } },
    ] },
    positioning: 'Frontier reasoning', badge: 'PAID', requestShapeTest: 'tests/provider-wire/gemini-argon-contract.ts' },
  GEMINI_CARBON, GEMINI_HYDROGEN,
];
export const geminiExact = (model: string | undefined): GeminiExactContract | undefined => GEMINI_EXACT_CONTRACTS.find(c => c.id === model);

/** Gate M: the picker line for a record, from its facts (was hand-written in gemini.ts, and went stale: Carbon and Hydrogen
 *  read "tools not offered yet" after their tools were offered, and Hydrogen "Low/Medium/High" without its xhigh). */
export function geminiRosterLine(c: GeminiExactContract): string {
  const cap = (l: string) => l === 'xhigh' ? 'XHigh' : l.charAt(0).toUpperCase() + l.slice(1);
  const tier = c.tier === 'paid' ? 'Paid API only' : 'free and paid API tiers (free tier: Google may use your content)';
  const tools = c.tools.includes('functions') ? 'functions and Google tools' : c.tools.length ? 'Google tools' : 'no tools';
  return `${c.positioning ?? 'Gemini model'} · ${tier} · ${c.thinkingLevels.map(cap).join('/')} thinking (${cap(c.defaultThinking)} default) · output ≤${c.synchronousOutput.toLocaleString('en-US')} · ${tools}`;
}
