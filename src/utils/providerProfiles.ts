// ── providerProfiles.ts (v6.4.2 §13/§34) — PROFILE SEEDS ─────────────────────
//
// Composes profiles from retrieved first-party evidence. Anything not retrieved
// is 'unknown' — never a confident `false`, and never a number invented from
// marketing language.

import { registerProfile, DEEPSEEK_FLASH_PRICING, DEEPSEEK_V4_PRO_PRICING, type ModelProfile } from './modelProfile';
import { ALIBABA_TEXT_CONTRACTS,alibabaExactTextRate } from '../data/alibabaContracts';
import { GEMINI_CURATED_PROFILES } from '../data/geminiProfiles';
import { ZAI_TEXT_PRICING } from './zai';
import { exactContractFor } from '../data/exactModelContracts';
import { XAI_VIDEO_LITE } from '../data/xaiVideoContracts';
/* v6.8.2 Lane J — GLM display pricing READS the canonical Z.ai text table; no second rate table. */
const zaiTextPricing = (id: string): ModelProfile['pricing'] => { const r = ZAI_TEXT_PRICING.text[id]; return r ? { basis: 'tokens', inputPerMTok: r.input, outputPerMTok: r.output, ...(r.cachedInput !== undefined ? { cachedInputPerMTok: r.cachedInput } : {}), note: `Canonical Z.ai text rate · checked ${ZAI_TEXT_PRICING.checkedAt}` } : { basis: 'tokens', note: 'Unknown — no qualified first-party text rate in LocAI' }; };

const textOnlyOutput = { text: true as const, image: false as const, video: false as const, audio: false as const, file: false as const };

export const QWEN3_8_FLASH: ModelProfile = {
  id: 'qwen3.8-flash',
  provider: 'alibaba',
  label: 'Qwen3.8-Flash',
  lifecycle: 'ga',
  deployment: { workspaceScoped: true },
  modalities: { text: true, image: true, video: true, audio: 'unknown', file: 'unknown' },
  output: textOnlyOutput,
  tools: {
    functionCalling: true,
    structuredOutput: true,
    streaming: true,
    contextCache: true,
    /* ⚠️ CONTESTED — the retrieved model-page region tables and the current
       first-party Web Search documentation disagree about which regions support
       hosted web search. Per §13 and §14 this stays 'unknown' until verified
       live against BOTH pages; it is not guessed in either direction, and
       'unknown' must not render as "unsupported". See docs/V6_4_2_DISCREPANCIES
       D13 and the open item in the research pack. */
    hostedWebSearch: 'unknown',
  },
  /* Provider-console-confirmed (Tokyo, 2026-09-12): 1M context, 128K max output. */
  limits: { contextWindow: 1_000_000, maxInput: 991_808, maxOutput: 131_072, maxReasoning: 262_144 },
  pricing: {basis:'tokens',inputPerMTok:alibabaExactTextRate('qwen3.8-flash','ap-northeast-1')!.input,outputPerMTok:alibabaExactTextRate('qwen3.8-flash','ap-northeast-1')!.output,note:'Tokyo exact · verified 2026-10-04'},
  providerPositioning: 'Alibaba positions Qwen3.8-Flash for coding assistance, agentic workflows and visual understanding at high concurrency.',
  notes: [
    'Compatible with both OpenAI and Anthropic protocols.',
    'Price and model availability vary by region; resolve from the connected deployment.',
    'Tokyo rates provider-console-confirmed 2026-09-12: $0.113/M input, $0.382/M output.',
    'Compatible Chat streaming preserves Off/Low/Medium/Max; modern Responses is independently qualified.',
  ],
};

export const QWEN_IMAGE_30: ModelProfile = {
  id: 'qwen-image-3.0',
  provider: 'alibaba',
  label: 'Qwen Image 3.0',
  lifecycle: 'ga',
  deployment: { workspaceScoped: true },
  modalities: { text: true, image: true, video: false, audio: false, file: false },
  output: { text: false, image: true, video: false, audio: false, file: false },
  tools: { functionCalling: false, structuredOutput: false, streaming: false, contextCache: false, hostedWebSearch: false },
  limits: {},
  creative: ['text-to-image', 'image-to-image'],
  pricing: { basis: 'image-tier', note: 'Billed on qima_* pixel-area tiers; USD rate not yet retrieved.' },
  notes: [
    'Accepts 1–3 reference images; n of 1–6 produces a Result Set.',
    'Result URLs expire after 24 hours — archive to the Gallery on receipt.',
    'Not offered in US (Virginia).',
  ],
};

export const WAN3_VIDEO_PRIME: ModelProfile = {
  id: 'wan3.0-video-prime',
  provider: 'alibaba',
  label: 'Wan 3.0 Video Prime',
  lifecycle: 'preview',
  deployment: { workspaceScoped: true },
  modalities: { text: true, image: true, video: true, audio: true, file: true },
  output: { text: false, image: false, video: true, audio: true, file: false },
  tools: { functionCalling: false, structuredOutput: false, streaming: false, contextCache: false, hostedWebSearch: false },
  limits: {},
  creative: ['text-to-video', 'image-to-video', 'first-last-frame', 'reference-to-video'],
  pricing: { basis: 'video-seconds', note: 'Billed per second of output; USD rate not yet retrieved.' },
  notes: [
    'Currently in preview.',
    'Duration 2–30s, or -1 for smart duration. Audio defaults on and does not change price.',
    'First/last frame mode is mutually exclusive with reference media, file and link.',
    'Covers editing and extension via reference_video; Wan 2.7 is only needed for driving_audio.',
  ],
};

export const DEEPSEEK_FLASH: ModelProfile = {
  id: 'deepseek-flash',
  provider: 'deepseek',
  label: 'DeepSeek V4.1 Flash',
  lifecycle: 'ga',
  modalities: { text: true, image: true, video: false, audio: false, file: false },
  output: textOnlyOutput,
  tools: {
    functionCalling: true,
    structuredOutput: 'unknown',
    streaming: true,
    contextCache: true,
    hostedWebSearch: false,
  },
  limits: { contextWindow: 1_048_576, maxOutput: 393_216 },
  timeTieredPricing: DEEPSEEK_FLASH_PRICING,
  /* v6.4.2 (§23) — the provider streams; THIS ADAPTER does not. Recorded here
     so no loader, Cancel affordance or capability label implies otherwise. */
  adapter: {
    streaming: false,
    cancellable: true,
    note: 'This app sends DeepSeek one request and waits for the whole reply, so text arrives at once rather than word by word. The request can still be cancelled.',
  },
  notes: [
    'Responses API is stateless — LocAI owns durable conversation history.',
    'Only function tools are accepted. Hosted OpenAI-style built-ins including web_search are ignored by DeepSeek and are not sent.',
    'Peak pricing is exactly double off-peak; the tier is recorded on each receipt.',
    'Images are billed as input tokens and are rejected in system and assistant messages.',
    'Replies arrive complete rather than streaming, in this release.',
  ],
};

export const GLM_53_FLASH: ModelProfile = {
  id: 'glm-5.3-flash',
  provider: 'zai',
  label: 'GLM-5.3-Flash',
  lifecycle: 'ga',
  modalities: { text: true, image: true, video: true, audio: 'unknown', file: true },
  output: textOnlyOutput,
  tools: { functionCalling: true, structuredOutput: true, streaming: true, contextCache: true, hostedWebSearch: 'unknown' },
  // Console 2026-09-12 closed the 1M vs 1.31M question for Flash.
  limits: { contextWindow: 1_000_000, maxOutput: 131_072 },
  pricing: zaiTextPricing('glm-5.3-flash'),
  notes: [
    'Thinking mode is always on and cannot be disabled — do not offer a thinking-off control.',
    'The $0.075/$0.25 rates on aggregators were a launch promo that expired 2026-09-09.',
  ],
};

export const GLM_IMAGE: ModelProfile = {
  id: 'glm-image',
  provider: 'zai',
  label: 'GLM-Image',
  lifecycle: 'ga',
  modalities: { text: true, image: false, video: false, audio: false, file: false },
  output: { text: false, image: true, video: false, audio: false, file: false },
  tools: { functionCalling: false, structuredOutput: false, streaming: false, contextCache: false, hostedWebSearch: false },
  limits: {},
  creative: ['text-to-image'],
  pricing: { basis: 'image-tier', note: 'Per-image rate not yet retrieved from first-party pricing.' },
  notes: [
    'Text-to-image only — there is no edit endpoint.',
    'Returns exactly one image; there is no n parameter, so Result Sets do not apply.',
    'Result URLs expire after 30 days — archive to the Gallery on receipt.',
  ],
};

export const COGVIDEOX_3: ModelProfile = {
  id: 'cogvideox-3',
  provider: 'zai',
  label: 'CogVideoX-3',
  lifecycle: 'ga',
  modalities: { text: true, image: true, video: false, audio: false, file: false },
  output: { text: false, image: false, video: true, audio: true, file: false },
  tools: { functionCalling: false, structuredOutput: false, streaming: false, contextCache: false, hostedWebSearch: false },
  limits: {},
  creative: ['text-to-video', 'image-to-video', 'first-last-frame'],
  pricing: { basis: 'unknown', note: 'Video pricing not yet retrieved from first-party pricing.' },
  notes: [
    'Duration is 5 or 10 seconds only — not a free range.',
    'First/last frame mode works only at speed quality.',
    'Z.ai exposes no Vidu models and no reference-to-video.',
  ],
};

/* v6.4.3 (§7/§9) — provider-confirmed 2026-09-12. Vision is explicitly NOT
   supported on V4 Pro; the console says so, so the profile says so. */
export const DEEPSEEK_V4_PRO: ModelProfile = {
  ...DEEPSEEK_FLASH,
  id: 'deepseek-v4-pro',
  label: 'DeepSeek V4 Pro',
  modalities: { text: true, image: false, video: false, audio: false, file: false },
  limits: { contextWindow: 1_048_576, maxOutput: 393_216 },
  timeTieredPricing: DEEPSEEK_V4_PRO_PRICING,
  notes: [
    'Responses API is stateless — LocAI owns durable conversation history.',
    'Only function tools are accepted. Hosted OpenAI-style built-ins including web_search are ignored by DeepSeek and are not sent.',
    'Peak pricing is exactly double off-peak; the tier is recorded on each receipt.',
    'No vision: this model does not accept images.',
    'Replies arrive complete rather than streaming, in this release.',
  ],
};

/* GLM-5.3 rides the same proven Z.ai text transport as Flash — same endpoint,
   different model id — so it is exposed without a transport fork (§7). Only the
   capabilities the console confirmed are seeded; the rest stay unknown. */
export const GLM_53: ModelProfile = {
  ...GLM_53_FLASH,
  id: 'glm-5.3',
  label: 'GLM-5.3',
  modalities: { text: true, image: false, video: false, audio: 'unknown', file: 'unknown' },
  tools: { functionCalling: 'unknown', structuredOutput: 'unknown', streaming: 'unknown', contextCache: true, hostedWebSearch: 'unknown' },
  limits: { contextWindow: 1_000_000 },
  /* v6.8.2 Lane J — the previous $1.40/$4.40 row carried no dated first-party provenance,
     so it is not promoted to canonical authority and is no longer displayed as a price. */
  pricing: zaiTextPricing('glm-5.3'),
  notes: [
    'Text input only, per the provider pricing page.',
    'Shares the GLM text transport; capabilities beyond context and pricing are not yet verified.',
  ],
};

const haiku55 = exactContractFor('anthropic', 'claude-haiku-5-5')!;
export const V6834_MODEL_PROFILES: ModelProfile[] = [
  { id: haiku55.model, label: haiku55.label, provider: 'anthropic', lifecycle: 'ga', curated: true,
    modalities: { text: true, image: true, video: 'unknown', audio: 'unknown', file: 'unknown' }, output: textOnlyOutput,
    tools: { functionCalling: true, structuredOutput: 'unknown', hostedWebSearch: true, contextCache: 'unknown', streaming: true },
    limits: { contextWindow: haiku55.contextWindow, maxOutput: haiku55.maxOutput },
    pricing: { basis: 'tokens', inputPerMTok: haiku55.pricing.input, outputPerMTok: haiku55.pricing.output, cachedInputPerMTok: haiku55.pricing.cachedInput, cacheWritePerMTok: haiku55.pricing.cacheWrite,
      note: `≤${haiku55.pricing.longContext!.aboveInputTokens / 1000}K total prompt: $${haiku55.pricing.input}/$${haiku55.pricing.output}; >threshold whole request: $${haiku55.pricing.longContext!.input}/$${haiku55.pricing.longContext!.output} per MTok. Cache 5m write $${haiku55.pricing.cacheWrite}/$${haiku55.pricing.longContext!.cacheWrite}, 1h $${haiku55.pricing.cacheWrite1h}/$${haiku55.pricing.longContext!.cacheWrite1h}, read $${haiku55.pricing.cachedInput}/$${haiku55.pricing.longContext!.cachedInput}. Published Batch input/output discount recorded; execution unqualified.` },
    adapter: { streaming: true, cancellable: true, note: 'Existing Messages transport; deterministic compatibility, provider-live pending.' },
    notes: [...haiku55.restrictions, ...haiku55.sources, `Capabilities directly reviewed on official sources ${haiku55.verifiedOn}; original pricing intake packet ${haiku55.reviewInput!.commit} preserved; account entitlement unverified.`] },
  { id: XAI_VIDEO_LITE.model, label: XAI_VIDEO_LITE.label, provider: 'xai', lifecycle: 'ga', curated: true,
    modalities: { text: true, image: true, video: false, audio: false, file: false }, output: { text: false, image: false, video: true, audio: false, file: false },
    tools: { functionCalling: false, structuredOutput: false, hostedWebSearch: false, contextCache: false, streaming: false }, limits: {}, creative: ['text-to-video', 'image-to-video'],
    pricing: { basis: 'video-seconds', note: `${Object.entries(XAI_VIDEO_LITE.outputPerSecond).map(([r, n]) => `${r} $${n}/s`).join(' · ')} · input image $${XAI_VIDEO_LITE.inputImageUsd} each` },
    adapter: { streaming: false, cancellable: true, note: 'Existing basic submit → poll → download; deterministic compatibility, provider-live pending.' },
    notes: [XAI_VIDEO_LITE.note, 'No references, voices, pinned/last frames, keyframes, edit or extension. Standalone audio output is not a qualified destination; audio is generated within video.', ...XAI_VIDEO_LITE.sources, `Independent evidence ${XAI_VIDEO_LITE.evidenceCommit}`] },
];
const ALL = [QWEN3_8_FLASH, QWEN_IMAGE_30, WAN3_VIDEO_PRIME, DEEPSEEK_FLASH, DEEPSEEK_V4_PRO, GLM_53_FLASH, GLM_53, GLM_IMAGE, COGVIDEOX_3, ...V6834_MODEL_PROFILES];

export const ALIBABA_NEW_PROFILES:ModelProfile[]=[
 ...Object.entries(ALIBABA_TEXT_CONTRACTS).filter(([id])=>id!=='qwen3.8-flash').map(([id,c]):ModelProfile=>({id,provider:'alibaba',label:c.label,lifecycle:'ga',deployment:{region:'ap-northeast-1',scope:'Global',workspaceScoped:true},modalities:{text:true,image:c.omni?true:'unknown',video:c.omni?true:'unknown',audio:c.omni?true:'unknown',file:'unknown'},output:textOnlyOutput,tools:{functionCalling:c.functionCalling,hostedWebSearch:c.webSearch,streaming:true,structuredOutput:'unknown',contextCache:'unknown'},limits:{},pricing:{basis:'tokens',inputPerMTok:c.input,outputPerMTok:c.output,note:'Tokyo exact console facts · 2026-10-04'},adapter:{streaming:true,cancellable:true,note:'Modern OpenAI-compatible Responses; local history remains canonical; provider response IDs expire after seven days.'},notes:['Exact model contract; undocumented reasoning/sampling/cache controls remain Unknown.']})),
 ...['qwen-image-2.1-pro','wan2.7-image'].map((id):ModelProfile=>({id,provider:'alibaba',label:id==='qwen-image-2.1-pro'?'Qwen Image 2.1 Pro':'Wan 2.7 Image',lifecycle:'ga',deployment:{region:'ap-northeast-1',scope:'Global',workspaceScoped:true},modalities:{text:true,image:true,video:false,audio:false,file:false},output:{text:false,image:true,video:false,audio:false,file:false},tools:{functionCalling:false,structuredOutput:false,streaming:false,contextCache:false,hostedWebSearch:false},limits:{},creative:['text-to-image','image-to-image'],pricing:{basis:'image-tier',note:'Tokyo published output image charge through canonical exactPricing; no input fee inferred'},adapter:{streaming:false,cancellable:true},notes:[id==='qwen-image-2.1-pro'?'Synchronous compatible images/generations · PNG · up to ten references':'Synchronous native multimodal generation · up to nine references']})),
 ...['wan2.7-t2v','wan2.7-i2v','wan2.7-r2v','wan2.7-videoedit'].map((id):ModelProfile=>({id,provider:'alibaba',label:id,lifecycle:'ga',deployment:{region:'ap-northeast-1',scope:'Global',workspaceScoped:true},modalities:{text:true,image:id!=='wan2.7-t2v',video:['wan2.7-i2v','wan2.7-r2v','wan2.7-videoedit'].includes(id),audio:id!=='wan2.7-videoedit',file:false},output:{text:false,image:false,video:true,audio:'unknown',file:false},tools:{functionCalling:false,structuredOutput:false,streaming:false,contextCache:false,hostedWebSearch:false},limits:{},creative:id==='wan2.7-t2v'?['text-to-video']:id==='wan2.7-i2v'?['image-to-video','first-last-frame']:['reference-to-video'],pricing:{basis:'video-seconds',note:'Tokyo exact per-second pricing through canonical exactPricing; model-specific billing basis'},adapter:{streaming:false,cancellable:true},notes:['Exact model media/parameter contract; async native task with profile-derived regional origin.']})),
];
ALL.push(...ALIBABA_NEW_PROFILES);
let seeded = false;
export function seedProviderProfiles(): void {
  if (seeded) return;
  seeded = true;
  for (const p of ALL) registerProfile({ ...p, curated: true });
  for (const p of GEMINI_CURATED_PROFILES) registerProfile(p);
}

export const V642_PROFILES = ALL;

/* ── §25/§30 — DECLARED ROSTERS ──────────────────────────────────────────────
   The v6.4.2 providers expose no live catalogue endpoint this app consumes, so
   their rosters are derived from the profiles above rather than fetched. Derived
   from the profile list on purpose: adding a profile adds the model everywhere
   at once, and a model cannot appear in a roster with no profile behind it. */
function roster(provider: string, kinds: Array<'text' | 'image' | 'video'>): Array<{ id: string; label: string }> {
  return ALL
    .filter(p => p.provider === provider)
    .filter(p => {
      const isImage = p.output.image === true;
      const isVideo = p.output.video === true;
      if (isVideo) return kinds.includes('video');
      if (isImage) return kinds.includes('image');
      return kinds.includes('text');
    })
    .map(p => ({ id: p.id, label: p.label }));
}

/** Text rosters, for Interact / Projects / Roundtable / Hub seats. */
export const V642_ROSTERS = {
  deepseek: roster('deepseek', ['text']),
  zai: roster('zai', ['text']),
  alibaba: roster('alibaba', ['text']),
} as const;

/** Creative rosters, for the Generate branches. */
export const V642_CREATIVE_ROSTERS = {
  zaiImage: roster('zai', ['image']),
  zaiVideo: roster('zai', ['video']),
  alibabaImage: roster('alibaba', ['image']),
  alibabaVideo: roster('alibaba', ['video']),
} as const;

