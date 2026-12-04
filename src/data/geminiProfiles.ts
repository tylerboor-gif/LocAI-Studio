// ── data/geminiProfiles.ts (v6.7) — CURATED GEMINI FACTS, THROUGH THE PROFILE AUTHORITY ──
//
// Only what has been VERIFIED is stated; everything else stays 'unknown' (never a confident `false`). This is DATA
// with no dependency on the pricing chain (that chain reaches `audioWorker`, which reads THIS list — a cycle if this
// file imported it). So a profile's price is not typed or imported here: `pricing` is read through a resolver that
// `utils/exactPricing` binds at load. The profile can therefore never disagree with what settlement charges.

import { registerProfile, type ModelProfile, type PricingTier } from '../utils/modelProfile';
import { GEMINI_ARGON, GEMINI_EXACT_CONTRACTS, type GeminiExactContract } from './geminiArgonContract';

type PriceReader = (id: string) => PricingTier | undefined;
let readPrice: PriceReader = () => undefined;
/** Called once by utils/exactPricing. */
export function bindGeminiProfilePricing(fn: PriceReader): void { readPrice = fn; }
const priceOf = (id: string): PricingTier => readPrice(id) ?? { basis: 'unknown', note: 'No exact published rate is stored for this exact model.' };

const textOnlyOutput = { text: true as const, image: false as const, video: false as const, audio: false as const, file: false as const };
const tools = (over: Partial<ModelProfile['tools']> = {}): ModelProfile['tools'] =>
  ({ functionCalling: true, structuredOutput: true, streaming: true, contextCache: true, hostedWebSearch: true, ...over });
const unknownMedia = { text: true as const, image: 'unknown' as const, video: 'unknown' as const, audio: 'unknown' as const, file: 'unknown' as const };

/** v6.8.8.5 session 4 (Gate M): a Gemini model's profile, from its record. Its tools and input media are the record's
 *  (Carbon and Hydrogen said function calling and search were Unknown while their record offered both: the
 *  contract-profile-disagree gap); what the record does not say stays Unknown. */
const need = (c: GeminiExactContract, n: string) => c.supportedNeeds.includes(n) ? true as const : 'unknown' as const;
const exactCore = (c: GeminiExactContract): ModelProfile => ({
  id: c.id, provider: 'gemini', label: c.label, lifecycle: 'ga', curated: true,
  modalities: { text: true, image: need(c, 'image-input'), video: need(c, 'video-input'), audio: need(c, 'audio-input'), file: need(c, 'document-input') },
  output: textOnlyOutput,
  /* The record's tools are the ones LocAI sends this id: one it leaves out is not offered, said as no (the integration report
     reads the record the same way). */
  tools: { functionCalling: c.tools.includes('functions'), structuredOutput: c.supportedNeeds.includes('structured-output') ? true : 'unknown', streaming: c.profile?.unknownTools?.includes('streaming') ? 'unknown' : true, contextCache: c.profile?.unknownTools?.includes('contextCache') ? 'unknown' : false, hostedWebSearch: c.tools.includes('googleSearch') },
  limits: { contextWindow: c.contextWindow, maxOutput: c.synchronousOutput },
  get pricing() { return priceOf(c.id); },
  providerPositioning: c.profile?.positioning ?? `${c.positioning ?? 'Gemini model'}, text output. ${c.tier === 'paid' ? 'Paid Gemini API only.' : 'Free and paid API tiers.'}`,
  notes: [c.entitlement, c.limits, `Thinking ${c.thinkingLevels.join('/')}; ${c.defaultThinking} by default. Sampling controls are not sent.`],
});

export const GEMINI_CURATED_PROFILES: ModelProfile[] = [
  ...GEMINI_EXACT_CONTRACTS.filter(c => c.id !== GEMINI_ARGON.id).map(c => exactCore(c)),
  {
    id: GEMINI_ARGON.id, provider:'gemini', label:GEMINI_ARGON.label, lifecycle:'ga', curated:true,
    modalities:{text:true,image:true,video:true,audio:true,file:true}, output:textOnlyOutput,
    tools:tools({contextCache:false}), limits:{contextWindow:GEMINI_ARGON.contextWindow,maxOutput:GEMINI_ARGON.synchronousOutput},
    get pricing(){return priceOf(GEMINI_ARGON.id);},
    providerPositioning:'Frontier reasoning, multimodal input, text output. Paid Gemini API only.',
    notes:[GEMINI_ARGON.entitlement,GEMINI_ARGON.limits,'Low/Medium/High thinking; Medium default. Sampling controls are ignored by Google and inactive in LocAI. No image/audio/video generation or Live API. Vendor Computer Use Preview uses the incumbent owner-approved screenshot/action loop; no autonomous host control. Explicit cache creation is unsupported; implicit cache hits alone receive cache-read rates.',`Official evidence reviewed ${GEMINI_ARGON.verifiedOn}: ${GEMINI_ARGON.sources.join(' · ')}`],
  },
  {
    id: 'gemini-3.8-flash', provider: 'gemini', label: 'Gemini 3.8 Flash', lifecycle: 'ga', curated: true,
    // Google's model page: input Text, Image, Video, Audio and PDF; output text (owner-verified 2026-09-29).
    modalities: { text: true, image: true, video: true, audio: true, file: true },
    output: textOnlyOutput, tools: tools(),
    limits: { contextWindow: 1_048_576, maxOutput: 65_536 },
    get pricing() { return priceOf('gemini-3.8-flash'); },
    providerPositioning: 'Google positions Gemini 3.8 Flash for long-horizon software engineering, autonomous agents and enterprise workflows.',
    notes: ['Thinking levels low, medium, high (default medium) — modelCapabilities.GEMINI_THINKING_MATRIX.', 'Temperature, top_p and top_k were removed for this model.'],
  },
  // Audio input on these four is owner-PROVEN on the Hub worker path (v6.6.6); their other modalities are not recorded here.
  ...(['gemini-3.7-flash', 'gemini-3.6-flash', 'gemini-3.5-flash', 'gemini-3.1-pro-preview'] as const).map((id): ModelProfile => ({
    id, provider: 'gemini', label: id.replace('gemini-', 'Gemini ').replace(/-flash/, ' Flash').replace(/-pro-preview/, ' Pro (preview)'),
    lifecycle: id.endsWith('preview') ? 'preview' : 'ga', curated: true,
    modalities: { ...unknownMedia, audio: true }, output: textOnlyOutput, tools: tools({ structuredOutput: 'unknown', contextCache: 'unknown' }), limits: {},
    get pricing() { return priceOf(id); },
    notes: ['Audio input proven on the Hub worker path (owner smoke, v6.6.6). Other modalities and limits are not recorded.'],
  })),
  ...(['gemini-3.1-flash-lite', 'gemini-3.5-flash-lite'] as const).map((id): ModelProfile => ({
    id, provider: 'gemini', label: id, lifecycle: 'ga', curated: true,
    modalities: unknownMedia, output: textOnlyOutput, tools: tools(), limits: {}, get pricing() { return priceOf(id); },
  })),
  ...(['gemini-3.1-flash-lite-image', 'gemini-3.1-flash-image', 'gemini-3-pro-image', 'gemini-omni-1.1-flash',
    'veo-3.1-generate-preview', 'veo-3.1-fast-generate-preview', 'veo-3.1-lite-generate-preview'] as const).map((id): ModelProfile => ({
    id, provider: 'gemini', label: id, lifecycle: id.startsWith('veo-') ? 'preview' : 'ga', curated: true,
    modalities: unknownMedia, output: { ...textOnlyOutput, image: id.includes('-image'), video: id.startsWith('veo-') || id.includes('omni') },
    tools: tools({ functionCalling: false, streaming: false }), limits: {}, get pricing() { return priceOf(id); },
  })),
];
for (const p of GEMINI_CURATED_PROFILES) registerProfile(p);   // at module load: importing the list registers it
