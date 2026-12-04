// ── data/geminiPricing.ts (v6.6.6.6 Gate F) — GEMINI RATES, NOT JUST FRESHNESS ─
//
// v6.6.6.5 priced Gemini by FAMILY regex (every row read "derived") and had no
// image/video/audio rates at all ("not in LocAI tables"), while the Sources card
// said Google's page was "fresh" — implying coverage that did not exist.
//
// This table is the owner-supplied Google Gemini Developer API pricing dump,
// frozen as a build input (verified 2026-09-30 (finalization frozen input)):
//   https://ai.google.dev/gemini-api/docs/pricing
// Every rate is per EXACT id. Aliases (`*-latest`) are never priced here: their
// price follows the resolved model, or they show as alias-unresolved.
//
// DATA ONLY. This file holds no resolution logic and answers no questions. The
// ONE pricing resolver is `utils/exactPricing.ts` (`exactGeminiTextRates`,
// `exactCreativePrice`, `exactTextPrice`); every consumer asks it.

export const GEMINI_PRICING_SOURCE = 'https://ai.google.dev/gemini-api/docs/pricing';
export const GEMINI_PRICING_VERIFIED = '2026-09-30';

/** Exact dedicated Live endpoint rates; reviewed 2026-10-14. Existing dated tables are unchanged. */
export const GEMINI_LIVE_PRICING = {
  model: 'gemini-3.8-live', asOf: '2026-10-14', source: GEMINI_PRICING_SOURCE,
  paid: { text: { input: 0.75, output: 4.50 }, audio: { input: 3, output: 12 } },
  free: { input: 0, output: 0, condition: 'Eligible Free project; owner declaration is not independent billing verification' },
  freePrivacy: 'Google may use submitted audio and content to improve its products.',
  paidPrivacy: 'Published Paid-tier terms say submitted content is not used to improve Google products.',
} as const;

/** A dated rate period. `until` is inclusive (last day the rate applies). */
export interface GeminiTextRates {
  input: number;
  /** Audio input when Google publishes it separately; otherwise the input rate covers all input modalities. */
  audioInput?: number;
  /** Output INCLUDING thinking tokens. */
  output: number;
  /** Cached-input rate. ABSENT = not published in the model's sources (Unknown) — never filled from a neighbour (gemini-4-neon). */
  cache?: number;
  cacheAudio?: number;
  /** USD per 1M tokens per hour. ABSENT = not published (Unknown). */
  storagePerMTokHour?: number;
}
export interface GeminiTextPricing {
  model: string;
  label: string;
  periods: Array<{ from?: string; until?: string; rates: GeminiTextRates }>;
  /** Above this many input tokens, `longContext` applies to the whole request. */
  longContext?: { aboveInputTokens: number; rates: Omit<GeminiTextRates, 'storagePerMTokHour'> };
  /** Grounding with Google Search / Maps (Gemini 3.x shared allowance). */
  grounding?: { freePromptsPerMonth: number; per1kQueriesUsd: number; sharedAcross: string };
  lifecycle: 'active' | 'deprecated';
  verifiedOn?: string;
  cacheMode?: 'implicit-only';
  /** Where this row's rates were read, when it is not GEMINI_PRICING_SOURCE. */
  source?: string;
}

const GROUNDING_3X = { freePromptsPerMonth: 5000, per1kQueriesUsd: 14, sharedAcross: 'Gemini 3.x' };
const FLASH_PROMO = (model: string, label: string): GeminiTextPricing => ({
  model, label, lifecycle: 'active', grounding: GROUNDING_3X,
  periods: [
    { until: '2026-12-31', rates: { input: 0.75, output: 3.75, cache: 0.075, storagePerMTokHour: 0.50 } },
    { from: '2027-01-01', rates: { input: 1.50, output: 7.50, cache: 0.15, storagePerMTokHour: 1.00 } },
  ],
});

export const GEMINI_TEXT_PRICING: GeminiTextPricing[] = [
  {model:'gemini-4-argon',label:'Gemini 4 Argon',lifecycle:'active',verifiedOn:'2026-10-15',cacheMode:'implicit-only',
    grounding:{...GROUNDING_3X,sharedAcross:'Gemini 3 and newer'},
    periods:[
      {until:'2026-11-30',rates:{input:2,output:10,cache:0.10,storagePerMTokHour:0}},
      {from:'2026-12-01',rates:{input:4,output:20,cache:0.20,storagePerMTokHour:0}},
    ]},
  /* v6.8.7.2 D11 — owner's reference, verified 2026-11-12. Carbon's rate doubles on 2026-12-01: usage is priced by the
     date it happens and older receipts are never repriced. Grounding charges are not in the facts: no `grounding`, so a
     grounded estimate is Unknown (and grounding tools are not qualified for these ids). */
  {model:'gemini-4-carbon',label:'Gemini 4 Carbon',lifecycle:'active',verifiedOn:'2026-11-12',cacheMode:'implicit-only',
    periods:[
      {until:'2026-11-30',rates:{input:2,output:10,cache:0.10,storagePerMTokHour:0}},
      {from:'2026-12-01',rates:{input:4,output:20,cache:0.20,storagePerMTokHour:0}},
    ]},
  {model:'gemini-4-hydrogen',label:'Gemini 4 Hydrogen',lifecycle:'active',verifiedOn:'2026-11-12',cacheMode:'implicit-only',
    periods:[{rates:{input:1.50,output:7.50,cache:0.075,storagePerMTokHour:0}}]},
  /* Gemini 4 Neon — wire-in-gemini-4-neon.md: $3 in / $15 out per 1M tokens, read from Vercel AI Gateway on 2026-12-02.
     Cached-input, cache storage, cache mode, long-context tier and Search/Maps grounding charges were not found: those
     fields are ABSENT (Unknown), not copied from Argon/Carbon/Hydrogen. Matching rows: priceChangeLog.ts. */
  {model:'gemini-4-neon',label:'Gemini 4 Neon',lifecycle:'active',verifiedOn:'2026-12-02',
    source:'https://vercel.com/ai-gateway/models/google/gemini-4-neon',
    periods:[{rates:{input:3,output:15}}]},
  FLASH_PROMO('gemini-3.8-flash', 'Gemini 3.8 Flash'),
  FLASH_PROMO('gemini-3.7-flash', 'Gemini 3.7 Flash'),
  FLASH_PROMO('gemini-3.6-flash', 'Gemini 3.6 Flash'),
  { model: 'gemini-3.5-flash', label: 'Gemini 3.5 Flash', lifecycle: 'active', grounding: GROUNDING_3X,
    periods: [{ rates: { input: 1.50, output: 9.00, cache: 0.15, storagePerMTokHour: 1.00 } }] },
  { model: 'gemini-3.5-flash-lite', label: 'Gemini 3.5 Flash-Lite', lifecycle: 'active', grounding: GROUNDING_3X,
    periods: [{ rates: { input: 0.30, audioInput: 0.30, output: 2.50, cache: 0.03, storagePerMTokHour: 1.00 } }] },
  { model: 'gemini-3.1-flash-lite', label: 'Gemini 3.1 Flash-Lite', lifecycle: 'active', grounding: GROUNDING_3X,
    periods: [{ rates: { input: 0.25, audioInput: 0.50, output: 1.50, cache: 0.025, cacheAudio: 0.05, storagePerMTokHour: 1.00 } }] },
  { model: 'gemini-3.1-pro-preview', label: 'Gemini 3.1 Pro Preview', lifecycle: 'active', grounding: GROUNDING_3X,
    periods: [{ rates: { input: 2.00, output: 12.00, cache: 0.20, storagePerMTokHour: 4.50 } }],
    longContext: { aboveInputTokens: 200_000, rates: { input: 4.00, output: 18.00, cache: 0.40 } } },
];

/** Image models: token rates plus Google's published per-image equivalents. */
export interface GeminiImagePricing {
  model: string;
  label: string;
  lifecycle: 'active' | 'deprecated';
  sunsetAt?: string;
  replacement?: string;
  standard: { input: number; imageInput?: number; textOutput?: number; imageOutput?: number; perImage: Record<string, number> };
  batch?: { input: number; textOutput?: number; imageOutput?: number; perImage: Record<string, number> };
}
export const GEMINI_IMAGE_PRICING: GeminiImagePricing[] = [
  { model: 'gemini-3.1-flash-image', label: 'Nano Banana 2', lifecycle: 'active',
    standard: { input: 0.50, textOutput: 3.00, imageOutput: 60, perImage: { '0.5K': 0.045, '1K': 0.067, '2K': 0.101, '4K': 0.151 } } },
  { model: 'gemini-3.1-flash-lite-image', label: 'Nano Banana 2 Lite', lifecycle: 'active',
    standard: { input: 0.25, textOutput: 1.50, imageOutput: 30, perImage: { '1K': 0.0336 } },
    batch: { input: 0.125, textOutput: 0.75, imageOutput: 15, perImage: { '1K': 0.0168 } } },
  { model: 'gemini-3-pro-image', label: 'Nano Banana Pro', lifecycle: 'active',
    standard: { input: 2.00, imageInput: 0.0011, textOutput: 12.00, imageOutput: 120, perImage: { '1K': 0.134, '2K': 0.134, '4K': 0.24 } } },
  { model: 'gemini-2.5-flash-image', label: 'Gemini 2.5 Flash Image (legacy)', lifecycle: 'deprecated', sunsetAt: '2026-10-02', replacement: 'gemini-3.1-flash-image / gemini-3.1-flash-lite-image',
    standard: { input: 0.30, perImage: { any: 0.039 } }, batch: { input: 0.15, perImage: { any: 0.0195 } } },
];

/** Veo 3.1 — USD per second of generated video (with audio). Missing resolution = unsupported. */
export const VEO_31_PRICING: Record<'standard' | 'fast' | 'lite', Record<string, number>> = {
  standard: { '720p': 0.40, '1080p': 0.40, '4K': 0.60 },
  fast: { '720p': 0.10, '1080p': 0.12, '4K': 0.30 },
  lite: { '720p': 0.05, '1080p': 0.08 },
};

/**
 * Specialized transcription families. Google publishes 25 audio tokens/sec
 * input and 175 text tokens/min output FOR THESE FAMILIES ONLY. The conversion
 * is never generalized to other Gemini models (F4).
 */
export const GEMINI_TRANSCRIBE_PRICING = [
  { model: 'gemini-3.5-transcribe', audioInput: 2.00, textOutput: 12.00, audioTokensPerSecond: 25, outputTokensPerMinute: 175, blendedPerMinute: 0.005 },
  { model: 'gemini-3.5-transcribe-live', audioInput: 3.50, textOutput: 21.00, audioTokensPerSecond: 25, outputTokensPerMinute: 175, blendedPerMinute: 0.009 },
] as const;

/** LocAI's Veo ids → published Veo 3.1 tier. */
export const VEO_MODEL_TIER: Record<string, keyof typeof VEO_31_PRICING> = {
  'veo-3.1-generate-preview': 'standard',
  'veo-3.1-fast-generate-preview': 'fast',
  'veo-3.1-lite-generate-preview': 'lite',
};


/** Gemini Omni — Google's official pricing page (2026-09-29). Rates are per 1M tokens; video output is billed in TOKENS, and
 *  Google publishes one conversion: 5,792 output tokens per second of 720p video (≈ $0.1014 / s). Google publishes NO
 *  conversion for 360p / 1080p / 4K, so a preflight for those resolutions is UNKNOWN — actual cost always settles from the
 *  usage tokens the response reports. No free tier, no batch discount. */
export interface GeminiOmniPricing {
  model: string; label: string; lifecycle: 'active' | 'shutdown'; sunsetAt?: string;
  inputPerM: number; textOutputPerM: number; videoOutputPerM: number; videoTokensPerSecond720p: number;
}
export const GEMINI_OMNI_PRICING: GeminiOmniPricing[] = [
  { model: 'gemini-omni-1.1-flash', label: 'Omni 1.1 Flash', lifecycle: 'active', inputPerM: 1.50, textOutputPerM: 9.00, videoOutputPerM: 17.50, videoTokensPerSecond720p: 5792 },
  // Historical only: the Preview id shuts down 2026-09-30. Kept so old Gallery/History records still price and explain themselves.
  { model: 'gemini-omni-flash-preview', label: 'Omni Flash Preview (shut down 2026-09-30)', lifecycle: 'shutdown', sunsetAt: '2026-09-30', inputPerM: 1.50, textOutputPerM: 9.00, videoOutputPerM: 17.50, videoTokensPerSecond720p: 5792 },
];
