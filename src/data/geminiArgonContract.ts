/** Exact first-party model facts: THE record for each Gemini model with an exact contract.
 * v6.8.8.5 session 4 (Gate M): one record per model. Its price (dated periods), its roster line, its request-shape test
 * and its facts are written here once; every other place reads them: the price table rows (geminiPricing), the price log
 * rows it has none for (priceChangeLog), the thinking matrix and sampling rule (modelCapabilities), the output cap and the
 * reasoning-within-cap rule (modelContract), the roster (gemini.ts), the profile (geminiProfiles), the free-tier notice
 * (geminiTierNotice) and the request-shape test registry (modelIntegration). Before, a new Gemini 4 model meant eleven
 * files (job_mx7mlc44_6mv6). The resolver is still utils/exactPricing.ts; this file stays data only (no imports).
 * Evidence: docs/qualification/v6.8.4.1/gate-0/sources (fetched 2026-10-15).
 */
import type { EndpointPricing } from './exactModelContracts';
/** A record's text price: dated periods per 1M tokens, as the price table holds them (geminiPricing GeminiTextPricing). */
export interface GeminiRecordPrice {
  /* Gate N: `cache` and `storagePerMTokHour` ABSENT = not published (Unknown), never filled from a neighbour (the Hub's rule
     for gemini-4-neon, job_mx7mlc44_6mv6). */
  periods: Array<{ from?: string; until?: string; rates: { input: number; output: number; cache?: number; storagePerMTokHour?: number; audioInput?: number; cacheAudio?: number } }>;
  /** Gate N: the date the price itself was read, when it differs from the record's `verifiedOn` (the price is Unknown before it). */
  verifiedOn?: string;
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
  /** v6.8.8.12 s2A (A2): Google's Priority tier (`service_tier: "priority"`, preview) for this exact id: how many times the
   *  standard rate. ABSENT = Google's page does not list the model. */
  priority?: { multiplier: number; source: string; verifiedOn: string };
  /** Gate M: the roster line, written once (the picker text is built from it and the facts above). */
  positioning?: string; badge?: string;
  /** Gate N: the roster line as the record's author wrote it, when it is not built from the facts (geminiRosterLine). */
  rosterLine?: string;
  /** Gate N: what the profile says beyond the derived core: its own positioning sentence, and tools its sources do not state
   *  (Unknown, never taken from the record's needs list). */
  profile?: { positioning?: string; unknownTools?: ReadonlyArray<'streaming' | 'contextCache'> };
  /** Gate N: why no sampling parameter is sent, as the record's sources say it (else the family's sentence). */
  sampling?: string;
  /** Gate M: the test that sends this id through its real request builder (the request-shape test registry reads it). */
  requestShapeTest?: string;
}
const CORE_NEEDS = ['text', 'system-instruction', 'thinking', 'streaming', 'provider-state'] as const;
const GEMINI4_TOOL_NEEDS = ['function-calling', 'google-search', 'code-execution', 'url-context', 'file-search', 'google-maps'] as const;
const ARGON_TOOLS = ['mapsGrounding', 'computerUse', 'googleSearch', 'codeExecution', 'urlContext', 'fileSearchStore', 'functions'] as const;
const GEMINI4_TOOLS = ARGON_TOOLS.filter(t => t !== 'computerUse');
/* Google's Priority page and price table, read 2026-12-23: Carbon $7.20/$36, Neon $5.40/$27, Hydrogen $2.70/$13.50 (each 1.8×).
   Argon is not on the list. */
const PRIORITY = { multiplier: 1.8, source: 'https://ai.google.dev/gemini-api/docs/priority-inference', verifiedOn: '2026-12-23' } as const;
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
  priority: PRIORITY,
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
  priority: PRIORITY,
  positioning: 'Reasoning',
  requestShapeTest: 'tests/provider-wire/v6872-gemini-carbon-hydrogen.ts',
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
  unknowns: ['Input kinds (not found 2026-12-02)', 'Output kinds (not found 2026-12-02)', 'How it can be called (not found 2026-12-02)', 'Free or paid tier', 'Tool prices, incl. Search and Maps grounding (not found 2026-12-02)', 'Retirement date (not found 2026-12-02)', 'xhigh and tools confirmed by a live call'],
  /* Gate N (merge of job_mx7mlc44_6mv6): the rows the Hub wrote by hand in geminiPricing.ts, gemini.ts, geminiProfiles.ts,
     modelCapabilities.ts and modelIntegration.ts, moved here unchanged; those files derive them from this record since Gate M. */
  /* wire-in-gemini-4-neon.md: $3 in / $15 out per 1M tokens, read from Vercel AI Gateway on 2026-12-02. Cached-input, cache
     storage, cache mode, long-context tier and Search/Maps grounding charges were not found: those fields are ABSENT
     (Unknown), not copied from Argon/Carbon/Hydrogen. Matching rows: priceChangeLog.ts. */
  /* v6.8.8.5 session 4 (Q18, Ty 12-04): cached input $0.15 per 1M, from Google's pricing page as LocAI recorded it on 2026-12-03
     (aistudio.google.com/docs/pricing: "Context caching price $0.15 · Implicit caching only (explicit caching is not
     supported)"); the Hub had not found it. Cache storage stays Unknown. */
  pricing: { source: 'https://vercel.com/ai-gateway/models/google/gemini-4-neon', verifiedOn: '2026-12-02', periods: [{ rates: { input: 3, output: 15, cache: 0.15 } }] },
  priority: PRIORITY,
  positioning: 'Reasoning', badge: 'PAID',
  rosterLine: 'Reasoning · thinking always on: Low/Medium/High/xhigh (High default) · context 1,048,576 · output ≤65,536 · no temperature',
  /* Only wire-in-gemini-4-neon.md: function calling and structured output (apidog.com, 2026-12-03) and Google Search grounding
     among its built-in tools (Google's guide, 2026-12-03) are stated. Input kinds, streaming and caching were not found:
     Unknown, never taken from a neighbour. */
  /* Q18: Google's page says implicit caching only, so explicit context caching is no (as for the other Gemini 4 records). */
  profile: { positioning: 'Thinking model with built-in tools, text output (wire-in-gemini-4-neon.md).', unknownTools: ['streaming'] },
  /* apidog.com/blog/gemini-4-neon-thinking-levels (read 2026-12-02): in-range values are ignored and out-of-range ones are
     rejected with a 400. Sending one can only fail or do nothing, so none is sent. */
  sampling: 'Gemini 4 Neon ignores an in-range temperature and rejects an out-of-range one with a 400, so LocAI sends none. Use thinking (low, medium, high, xhigh) instead.',
  requestShapeTest: 'tests/provider-wire/v6886-gemini-neon.ts',
};
/** Every Gemini model with an exact contract. Argon keeps its original constant (its tools are qualified). */
export const GEMINI_EXACT_CONTRACTS: readonly GeminiExactContract[] = [
  { ...GEMINI_ARGON, thinkingLevels: GEMINI_ARGON.thinkingLevels, supportedNeeds: GEMINI_ARGON.supportedNeeds, tools: ARGON_TOOLS, unknowns: [],
    pricing: { source: 'https://ai.google.dev/gemini-api/docs/pricing', grounding: { freePromptsPerMonth: 5000, per1kQueriesUsd: 14, sharedAcross: 'Gemini 3 and newer' }, periods: [
      { until: '2026-11-30', rates: { input: 2, output: 10, cache: 0.10, storagePerMTokHour: 0 } },
      { from: '2026-12-01', rates: { input: 4, output: 20, cache: 0.20, storagePerMTokHour: 0 } },
    ] },
    positioning: 'Frontier reasoning', badge: 'PAID', requestShapeTest: 'tests/provider-wire/gemini-argon-contract.ts' },
  GEMINI_CARBON, GEMINI_HYDROGEN, GEMINI_NEON,
];
/* ── v6.8.8.12 session 2A (B1): Gemini Decision 2 ── A model that answers questions with probabilities and writes nothing, so it has
 * no place in the chat rosters above: its record is its own. Google's Decisions guide and model page, read 2026-12-23: input text
 * up to 262,144 tokens with the questions, 1 to 1,000 questions, $0.10 per 1M input tokens, no output tokens; no caching, Batch,
 * Flex or Priority. The API is in beta. */
export const GEMINI_DECISION_RECORD = {
  id: 'gemini-decision-2', label: 'Gemini Decision 2', verifiedOn: '2026-12-23', contextWindow: 262_144, maxQuestions: 1_000,
  /** Options of one `choice` or `score` question. */ minOptions: 2, maxOptions: 255, maxOptionKeyChars: 128, questionKey: /^[A-Za-z0-9_-]{1,64}$/,
  sources: ['https://ai.google.dev/gemini-api/docs/decisions', 'https://ai.google.dev/gemini-api/docs/models/gemini-decision-2'],
  decisions: {
    endpoint: '/v1beta/decisions', label: 'Google Decisions · Gemini Decision 2',
    input: 0.10, cachedInput: 0, cacheWrite: 0, output: 0, billable: ['input'],
    longContextInputApplies: false, regionalAdjustmentsMayApply: false, effectiveDate: '2026-12-23',
    source: 'https://ai.google.dev/gemini-api/docs/models/gemini-decision-2',
    note: 'Input tokens only, one flat rate. No caching, Batch, Flex or Priority.',
  } satisfies EndpointPricing,
} as const;
export const geminiExact = (model: string | undefined): GeminiExactContract | undefined => GEMINI_EXACT_CONTRACTS.find(c => c.id === model);

/** Gate M: the picker line for a record, from its facts (was hand-written in gemini.ts, and went stale: Carbon and Hydrogen
 *  read "tools not offered yet" after their tools were offered, and Hydrogen "Low/Medium/High" without its xhigh). */
export function geminiRosterLine(c: GeminiExactContract): string {
  if (c.rosterLine) return c.rosterLine;
  const cap = (l: string) => l === 'xhigh' ? 'XHigh' : l.charAt(0).toUpperCase() + l.slice(1);
  const tier = c.tier === 'paid' ? 'Paid API only' : 'free and paid API tiers (free tier: Google may use your content)';
  const tools = c.tools.includes('functions') ? 'functions and Google tools' : c.tools.length ? 'Google tools' : 'no tools';
  return `${c.positioning ?? 'Gemini model'} · ${tier} · ${c.thinkingLevels.map(cap).join('/')} thinking (${cap(c.defaultThinking)} default) · output ≤${c.synchronousOutput.toLocaleString('en-US')} · ${tools}`;
}
