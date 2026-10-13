// ── executionEconomics.ts (v6.8.3.2 Gate B) — ONE ELIGIBILITY / QUOTE / SAVINGS READER ──
//
// A pure, NONBLOCKING reader of the existing price authority (exactPricing /
// pricingRegistry / exact contracts). It answers three questions and owns
// nothing else:
//   1. Which cost strategies exist for THIS dispatch lane (exact provider +
//      API family + endpoint + modality), and in what evidence state?
//   2. What does the standard path cost vs each eligible alternative?
//   3. After settlement: what did mode and cache actually change (derived),
//      separately from what the provider confirmed?
//
// It does NOT own budget admission, dispatch, credentials, consent, ledger
// writes or async job state. Owner rule: "Hub needs to be able to operate
// regardless of cost savings optimization." Every function here fails OPEN for
// optimization (returns `standard only` + a reason) and never alters the
// standard quote, a reservation or an admission decision. A missing estimate
// is UNKNOWN — never $0, never a ceiling, never a refusal.
import { canonicalTextRates, exactCostUsd, exactRates, type PricingMode, type ResolvedRates } from './exactPricing';
import { exactContractFor } from '../data/exactModelContracts';
import type { UsageReceipt } from './requestTrace';

// ── vocabulary (plan §1.3) ───────────────────────────────────────────────────
export type StrategyId = 'implicit-cache' | 'explicit-cache' | 'batch' | 'flex' | 'off-peak' | 'local';
export type StrategyStatus =
  | 'SUPPORTED'                 // documented for this exact lane and correctly expressed (or provider-automatic and observed by usage)
  | 'IMPLEMENTED_DETERMINISTIC' // LocAI request shape/lifecycle passes offline; provider-live pending
  | 'OBSERVED_PROVIDER_LIVE'    // owner-authorized live response with trustworthy usage exists
  | 'RATE_ONLY'                 // a rate row exists; no working production request lane
  | 'UNVERIFIED'                // compatibility/behaviour unknown — no discount claim
  | 'UNSUPPORTED'               // first-party negative for this lane
  | 'NOT_APPLICABLE';           // the strategy has no meaning here (e.g. Batch for realtime voice)
export type SavingsConfidence = 'provider-confirmed' | 'derived' | 'partial' | 'unknown' | 'not-applicable';
export type EconomicsOptimizationMode = 'off' | 'advisory' | 'apply';

export interface StrategyEntry { status: StrategyStatus; reason: string; source?: string; asOf?: string; exceptModels?: Record<string, { status: StrategyStatus; reason: string }> }
export interface EconomicLane {
  id: string;
  provider: string;
  apiFamily: string;
  /** Matched against the request endpoint/URL. */
  endpoint: RegExp;
  modality: 'text' | 'embedding' | 'image' | 'video' | 'audio' | 'realtime-voice' | 'tool' | 'execution' | 'catalog';
  /** Interactive lanes are never silently moved to asynchronous Batch. */
  interactive: boolean;
  surfaces: string[];
  strategies: Partial<Record<StrategyId, StrategyEntry>>;
  note?: string;
}

const LOCK = 'research lock 2026-10-10 (LocAI_POST_v6.8.3.1 cost-optimization research)';
const AS_OF = '2026-10-10';
const S = (status: StrategyStatus, reason: string, source?: string, extra: Partial<StrategyEntry> = {}): StrategyEntry => ({ status, reason, source: source ?? LOCK, asOf: AS_OF, ...extra });
const TEXT_SURFACES = ['Interact', 'Projects', 'Roundtable', 'Hub', 'Decision Lab', 'Compare (frozen)'];

/**
 * The lane inventory. EVERY real dispatch maps to exactly one row (or to the
 * explicit `unmapped` row). Statuses are per lane with exact-model exceptions;
 * a provider-wide "batch supported" Boolean does not exist here.
 * Rows are reviewed at each gate: a strategy becomes IMPLEMENTED_DETERMINISTIC
 * only when LocAI sends the wire, and OBSERVED_PROVIDER_LIVE only after an
 * owner-authorized live response.
 */
export const ECONOMIC_LANES: EconomicLane[] = [
  { id: 'openai.responses', provider: 'openai', apiFamily: 'Responses/Chat', endpoint: /\/(responses|chat\/completions)(\b|$|\?)/, modality: 'text', interactive: true, surfaces: TEXT_SURFACES,
    strategies: {
      'implicit-cache': S('SUPPORTED', 'Provider-automatic prompt caching; LocAI sends the tested stable-prefix key on eligible paths and records only provider-reported cached tokens.', 'https://developers.openai.com/api/docs/guides/prompt-caching'),
      'explicit-cache': S('UNVERIFIED', 'Explicit breakpoints are model-generation specific (GPT-5.6+ per docs); not mapped to LocAI exact ids yet — no field is sent.', 'https://developers.openai.com/api/docs/guides/prompt-caching'),
      batch: S('IMPLEMENTED_DETERMINISTIC', 'Documented: Batch covers /v1/responses and /v1/chat/completions; exact contracts publish Batch rates for GPT-6 Sol/Luna/6.1 Sol. Offline-tested: LocAI lifecycle (src/utils/batchLifecycle.ts) uploads JSONL, submits through the broker on the children\'s STANDARD bounds, polls, collects, settles once per child. Provider-live: OWNER-LIVE-PENDING. Never offered for interactive or tool-dependent work; requires explicit owner authorization per batch.', 'https://developers.openai.com/api/docs/guides/batch'),
      flex: S('RATE_ONLY', 'Flex rate recorded on exact contracts; LocAI never sends service_tier=flex from this lane.', 'https://developers.openai.com/api/docs/guides/flex-processing'),
    } },
  { id: 'openai.embeddings', provider: 'openai', apiFamily: 'Embeddings', endpoint: /\/embeddings(\b|$)/, modality: 'embedding', interactive: false, surfaces: ['Semantic Search (background)'],
    strategies: { batch: S('UNVERIFIED', 'Batch lists /v1/embeddings; LocAI has no exact embedding Batch rate row or lane.', 'https://developers.openai.com/api/docs/guides/batch') } },
  { id: 'openai.images', provider: 'openai', apiFamily: 'Images', endpoint: /\/images\/(generations|edits)/, modality: 'image', interactive: true, surfaces: ['Generate', 'Gallery', 'Radial destination', 'Hub tool image'],
    strategies: { batch: S('UNVERIFIED', 'Batch covers images/generations and images/edits; no exact discounted rate row or LocAI submission lane yet.', 'https://developers.openai.com/api/docs/guides/batch') } },
  { id: 'openai.videos', provider: 'openai', apiFamily: 'Videos', endpoint: /\/videos/, modality: 'video', interactive: true, surfaces: ['Gallery (historical)'],
    strategies: { batch: S('UNSUPPORTED', 'Sora creation retired 2026-09-24; /v1/videos listing is not a usable discount lane.', 'https://developers.openai.com/api/docs/deprecations') } },
  { id: 'openai.decisions', provider: 'openai', apiFamily: 'Decisions', endpoint: /\/decisions/, modality: 'text', interactive: false, surfaces: ['Decision Lab'],
    strategies: { batch: S('UNVERIFIED', 'Endpoint-specific pricing (input only); no Batch contract for this service.') } },
  { id: 'anthropic.messages', provider: 'anthropic', apiFamily: 'Messages', endpoint: /\/messages(\b|$|\?)/, modality: 'text', interactive: true, surfaces: TEXT_SURFACES,
    strategies: {
      'explicit-cache': S('IMPLEMENTED_DETERMINISTIC', 'Optimizer "apply" only: the canonical sender marks the system prefix (+ newest message) with 5-minute cache_control when the exact model\'s published write/read rates pay back for an expected reuse (src/utils/cacheWire.ts). Request shape tested offline; provider-live cache hits are OWNER-LIVE-PENDING. Off/advisory: wire unchanged.', 'https://platform.claude.com/docs/en/agents-and-tools/tool-use/tool-use-with-prompt-caching'),
      batch: S('IMPLEMENTED_DETERMINISTIC', 'Documented: Message Batches at 50% (exact contracts). Offline-tested: LocAI lifecycle submits through the broker on STANDARD bounds, polls, collects JSONL results by custom_id, settles once per child; canceled/expired/errored children without usage stay unknown. Provider-live: OWNER-LIVE-PENDING. Explicit owner authorization per batch; never interactive.', 'https://platform.claude.com/docs/en/build-with-claude/batch-processing'),
      flex: S('UNSUPPORTED', 'No Anthropic Flex tier.', 'https://platform.claude.com/docs/en/about-claude/pricing'),
    } },
  { id: 'gemini.interactions', provider: 'gemini', apiFamily: 'Interactions', endpoint: /interactions/, modality: 'text', interactive: true, surfaces: TEXT_SURFACES,
    strategies: {
      'implicit-cache': S('SUPPORTED', 'Implicit prefix caching on modern Interactions; cached usage is parsed.', 'https://ai.google.dev/gemini-api/docs/caching'),
      'explicit-cache': S('UNSUPPORTED', 'Interactions accepts no explicit cache object; explicit cache is generateContent-only.', 'https://ai.google.dev/gemini-api/docs/caching'),
      batch: S('UNSUPPORTED', 'Batch is a separate generateContent transport, never grafted onto Interactions.', 'https://ai.google.dev/gemini-api/docs/batch-api'),
      flex: S('UNVERIFIED', 'Flex is a separate synchronous preemptible service; exact model/transport eligibility not verified for LocAI ids.', 'https://ai.google.dev/gemini-api/docs/optimization'),
    } },
  { id: 'gemini.generateContent', provider: 'gemini', apiFamily: 'generateContent', endpoint: /generateContent|:predict|streamGenerateContent/, modality: 'text', interactive: true, surfaces: ['Generate (Gemini image)', 'legacy Gemini text'],
    strategies: {
      'implicit-cache': S('SUPPORTED', 'Implicit caching for Gemini 2.5+; usage parsed.', 'https://ai.google.dev/gemini-api/docs/caching'),
      'explicit-cache': S('UNVERIFIED', 'Cached-content objects with TTL/storage fees; no LocAI cache lifecycle.', 'https://ai.google.dev/gemini-api/docs/caching'),
      batch: S('UNVERIFIED', 'Batch ~50% for supported models incl. image generation; cached reads in Batch bill at standard cache rates; no LocAI lane.', 'https://ai.google.dev/gemini-api/docs/batch-api'),
    } },
  { id: 'gemini.video', provider: 'gemini', apiFamily: 'Veo/Omni', endpoint: /veo|predictLongRunning|omni/i, modality: 'video', interactive: true, surfaces: ['Generate video'],
    strategies: { batch: S('UNVERIFIED', 'Video generation Batch eligibility must be checked per model; not inferred from image Batch.', 'https://ai.google.dev/gemini-api/docs/batch-api') } },
  { id: 'xai.responses', provider: 'xai', apiFamily: 'Responses/Chat', endpoint: /\/(responses|chat\/completions)(\b|$|\?)/, modality: 'text', interactive: true, surfaces: TEXT_SURFACES,
    strategies: {
      'implicit-cache': S('SUPPORTED', 'Automatic prefix caching; LocAI records provider cached_tokens only.', 'https://docs.x.ai/developers/advanced-api-usage/prompt-caching'),
      batch: S('UNVERIFIED', 'Discounted Batch only for named eligible models (model-specific %, e.g. 20% on some Grok 4.3/4.20).', 'https://docs.x.ai/developers/pricing',
        { exceptModels: { 'grok-4.7': { status: 'UNSUPPORTED', reason: 'Grok 4.7 model card lists Batch unsupported; exact contract publishes no Batch rate.' } } }),
    } },
  { id: 'xai.media', provider: 'xai', apiFamily: 'Imagine image/video', endpoint: /\/(images|video|imagine)/, modality: 'image', interactive: true, surfaces: ['Generate', 'Gallery'],
    strategies: { batch: S('UNSUPPORTED', 'xAI image/video Batch exists but bills at standard rates: scheduling only, never a discount.', 'https://docs.x.ai/developers/pricing') } },
  { id: 'xai.realtime', provider: 'xai', apiFamily: 'Realtime voice', endpoint: /realtime/, modality: 'realtime-voice', interactive: true, surfaces: ['TAI Test Lab'],
    strategies: { batch: S('NOT_APPLICABLE', 'Live speech-to-speech is billed per minute and is never queued.', 'https://docs.x.ai/developers/models/speech-to-speech') } },
  { id: 'xai.speech', provider: 'xai', apiFamily: 'STT/TTS', endpoint: /\/(tts|stt|audio|voices)/, modality: 'audio', interactive: false, surfaces: ['TAI voices', 'audio tools'],
    strategies: { batch: S('UNVERIFIED', 'REST file STT has a lower per-hour tariff than streaming; TTS "batch output" is the same price. No LocAI file-STT lane.', 'https://docs.x.ai/developers/models/speech-to-text') } },
  { id: 'alibaba.wan', provider: 'alibaba', apiFamily: 'Wan image/video', endpoint: /wan|video-synthesis|image-synthesis/i, modality: 'video', interactive: true, surfaces: ['Generate', 'Gallery'],
    strategies: { batch: S('UNSUPPORTED', 'Wan video generation models document Batch and context caching unsupported.', 'https://help.aliyun.com/zh/model-studio/wan3-0-video'), 'explicit-cache': S('UNSUPPORTED', 'Documented unsupported for Wan video.') } },
  { id: 'alibaba.text', provider: 'alibaba', apiFamily: 'Model Studio (OpenAI-compatible)', endpoint: /dashscope|compatible-mode|\/alibaba\//, modality: 'text', interactive: true, surfaces: TEXT_SURFACES,
    strategies: {
      'explicit-cache': S('UNVERIFIED', 'Context cache is model- and region-specific; account/region scope not verified for LocAI ids.', 'https://help.aliyun.com/en/model-studio/model-pricing'),
      batch: S('UNVERIFIED', '50% Batch for named text/multimodal/OCR/embedding models; Batch EXCLUDES context cache and free quota (no stacking).', 'https://help.aliyun.com/en/model-studio/batch-inference'),
    } },
  { id: 'deepseek.chat', provider: 'deepseek', apiFamily: 'Chat/Responses', endpoint: /deepseek|\/(responses|chat\/completions)/, modality: 'text', interactive: true, surfaces: TEXT_SURFACES,
    strategies: {
      'implicit-cache': S('SUPPORTED', 'Automatic disk prefix cache; prompt_cache_hit/miss tokens parsed into settlement.', 'https://api-docs.deepseek.com/guides/kv_cache/'),
      'off-peak': S('SUPPORTED', 'Off-peak tariff is applied at settlement by request time (deepSeekSettlementPrice); LocAI never delays work to reach it.'),
      batch: S('UNVERIFIED', 'No first-party discounted Batch API confirmed.'),
    } },
  { id: 'kimi.chat', provider: 'kimi', apiFamily: 'Chat (OpenAI-compatible) + standalone tools', endpoint: /kimi|moonshot|\/(chat\/completions)/, modality: 'text', interactive: true, surfaces: TEXT_SURFACES,
    strategies: {
      'implicit-cache': S('SUPPORTED', 'K3/K2.7 Code/K2.6 cache read/write prices published; LocAI records reported cache usage only.', 'https://platform.kimi.ai/'),
      batch: S('RATE_ONLY', 'Batch rate rows exist in source; first-party create/poll/cancel endpoint unverified — never dispatched.', 'https://platform.kimi.ai/'),
    } },
  { id: 'zai.chat', provider: 'zai', apiFamily: 'Chat', endpoint: /zai|bigmodel|z\.ai|\/(chat\/completions)/, modality: 'text', interactive: true, surfaces: TEXT_SURFACES,
    strategies: {
      'implicit-cache': S('SUPPORTED', 'Cached-input prices in registry; LocAI records reported cache usage only.', 'https://z.ai/pricing'),
      batch: S('UNVERIFIED', 'No exact first-party Batch endpoint/account availability.', 'https://z.ai/pricing'),
    } },
  { id: 'ollama.local', provider: 'ollama', apiFamily: 'Local Ollama', endpoint: /ollama|11434|\/api\/(chat|generate)/, modality: 'text', interactive: true, surfaces: ['Interact', 'Projects', 'Roundtable', 'Hub', 'TAI (Laya)'],
    strategies: { local: S('SUPPORTED', '$0 provider API (not $0 total cost): local machine time/compute only.', 'LocAI local services'), batch: S('NOT_APPLICABLE', 'Local grouping is not a provider Batch discount.') } },
  { id: 'local.speech', provider: 'local', apiFamily: 'Apple/local speech', endpoint: /launcher|apple|local-speech|tai/, modality: 'audio', interactive: true, surfaces: ['TAI Test Lab'],
    strategies: { local: S('SUPPORTED', 'Local speech: $0 provider API; no audio leaves the machine.', 'LocAI TAI services'), batch: S('NOT_APPLICABLE', 'Live voice is never queued.') } },
  { id: 'provider.execution', provider: '*', apiFamily: 'Hosted shell / code execution / containers', endpoint: /containers|\/shell|code_interpreter|sandbox/, modality: 'execution', interactive: false, surfaces: ['Hub'],
    strategies: { batch: S('NOT_APPLICABLE', 'Stateful execution runtime; billed by runtime/tool units, not Batch.') } },
  { id: 'provider.tools', provider: '*', apiFamily: 'Standalone service tools (search/fetch)', endpoint: /\/tools\//, modality: 'tool', interactive: true, surfaces: TEXT_SURFACES,
    strategies: { batch: S('NOT_APPLICABLE', 'Per-call service fees; cache/Batch discounts never apply to tool fees.') } },
];

/* Row order matters within a provider: the first endpoint match wins, so specific media rows precede broad text rows. */
/** The explicit "we don't know this lane" row: a determination, never a silent gap. Standard path unchanged. */
export const UNMAPPED_LANE: EconomicLane = { id: 'unmapped', provider: '*', apiFamily: 'unknown', endpoint: /$^/, modality: 'text', interactive: true, surfaces: [], strategies: {}, note: 'No economic lane row matches this dispatch. Standard execution is unaffected; no optimization is claimed.' };

const PROVIDER_ALIASES: Record<string, string> = { gpt: 'openai', claude: 'anthropic', grok: 'xai', moonshot: 'kimi', qwen: 'alibaba', glm: 'zai' };
export const canonicalProvider = (p: string) => PROVIDER_ALIASES[p] ?? p;

export function laneFor(provider: string, endpoint = '', modality?: EconomicLane['modality']): EconomicLane {
  const p = canonicalProvider(provider);
  const rows = ECONOMIC_LANES.filter(l => (l.provider === p || l.provider === '*') && (!modality || l.modality === modality));
  /* Provider-specific rows win over shared '*' rows; first endpoint match in table order. */
  return rows.filter(l => l.provider === p).find(l => l.endpoint.test(endpoint))
    ?? rows.filter(l => l.provider === '*').find(l => l.endpoint.test(endpoint))
    ?? (modality ? undefined : rows.find(l => l.provider === p && l.modality === 'text' && !endpoint))
    ?? UNMAPPED_LANE;
}

export function strategyFor(lane: EconomicLane, strategy: StrategyId, model?: string): StrategyEntry {
  if (model && exactContractFor('anthropic', model)?.thinking === 'adaptive-default' && lane.provider === 'anthropic') {
    if (strategy === 'batch') return { status: 'RATE_ONLY', reason: 'Haiku 5.5 published Batch discount is priced; exact execution is not qualified.', asOf: '2026-10-12' };
    if (strategy === 'explicit-cache') return { status: 'UNVERIFIED', reason: 'Haiku 5.5 cache rates are published, but its minimum explicit cache prefix is unverified.', asOf: '2026-10-12' };
  }
  const s = lane.strategies[strategy];
  if (!s) return { status: lane === UNMAPPED_LANE ? 'UNVERIFIED' : 'NOT_APPLICABLE', reason: lane === UNMAPPED_LANE ? UNMAPPED_LANE.note! : `${strategy} is not a documented strategy for ${lane.apiFamily}.` };
  const ex = model ? s.exceptModels?.[model] : undefined;
  return ex ? { ...s, ...ex, exceptModels: undefined } : s;
}

// ── optimizer setting (owner control; advisory by default) ───────────────────
const SETTING_KEY = 'locai:economics-optimization';
/**
 * off      — no optimizer diagnostics are computed; settlement ACCOUNTING (derived savings) still records truth.
 * advisory — default. Eligibility/quotes are computed and shown; the wire is never changed.
 * apply    — owner opt-in: only SUPPORTED/IMPLEMENTED exact-lane wire strategies may change the request
 *            (per-request, before dispatch, falling back to the unchanged standard request on any doubt).
 */
export function getEconomicsOptimization(): EconomicsOptimizationMode {
  try { const v = globalThis.localStorage?.getItem(SETTING_KEY); return v === 'off' || v === 'apply' ? v : 'advisory'; } catch { return 'advisory'; }
}
export function setEconomicsOptimization(mode: EconomicsOptimizationMode): void {
  try { globalThis.localStorage?.setItem(SETTING_KEY, mode); } catch { /* setting is a preference; never blocks */ }
}

/** Deterministic fault seam for the Gate B "optimizer failing" matrix. Never set in production code. */
export const economicsFaults: { quoteThrows: boolean; settlementThrows: boolean } = { quoteThrows: false, settlementThrows: false };

// ── quote comparison (pure, nonblocking) ─────────────────────────────────────
export interface QuoteInput {
  provider: string; model: string; endpoint?: string;
  inputTokens: number; outputTokens: number;
  /** Hypothetical reusable prefix — a quote input only, never subtracted from a hard bound. */
  reusablePrefixTokens?: number;
  /** Owner's delivery tolerance; absent = interactive (now). */
  deadline?: 'now' | 'minutes' | 'hours' | '24h';
}
export interface StrategyQuote { strategy: StrategyId; status: StrategyStatus; reason: string; usd: number | null; source?: string; asOf?: string; dispatchable: boolean }
export interface QuoteComparison {
  lane: string; mode: EconomicsOptimizationMode;
  /** The standard quote exactly as the existing authority computes it (null = Unknown base price — existing policy applies). */
  standardUsd: number | null;
  alternatives: StrategyQuote[];
  unknownDimensions: string[];
  /** Ordinary, valid outcome: nothing cheaper is dispatchable. */
  noOptimization: boolean;
  error?: string;
}

const MODE_OF: Partial<Record<StrategyId, PricingMode>> = { batch: { batch: true }, flex: { flex: true } };

function costAt(provider: string, model: string, inputTokens: number, mode: PricingMode, u: { cachedInputTokens?: number; cacheWriteTokens?: number; cacheWrite1hTokens?: number; outputTokens: number }): number | null {
  const resolved = canonicalTextRates(provider, model, inputTokens, mode);
  if (!resolved) return null;
  const r = resolved.rates as ResolvedRates;
  if (!Number.isFinite(r.input) || !Number.isFinite(r.output)) return null;
  if ((u.cachedInputTokens && r.cachedInput === undefined) || (u.cacheWriteTokens && r.cacheWrite === undefined) || (u.cacheWrite1hTokens && r.cacheWrite1h === undefined)) return null;
  if ((u.cachedInputTokens ?? 0) + (u.cacheWriteTokens ?? 0) + (u.cacheWrite1hTokens ?? 0) > inputTokens) return null;
  const v = exactCostUsd(r, { ...u, inputTokens });
  return Number.isFinite(v) ? v : null;
}

/** Never throws. Optimization failure returns the standard quote with an explanation. */
export function quoteExecution(input: QuoteInput, mode: EconomicsOptimizationMode = getEconomicsOptimization()): QuoteComparison {
  const provider = canonicalProvider(input.provider);
  const lane = laneFor(provider, input.endpoint);
  let standardUsd: number | null = null;
  try { standardUsd = costAt(provider, input.model, input.inputTokens, {}, { outputTokens: input.outputTokens }); } catch { standardUsd = null; }
  const base: QuoteComparison = { lane: lane.id, mode, standardUsd, alternatives: [], unknownDimensions: standardUsd == null ? ['base price'] : [], noOptimization: true };
  if (mode === 'off') return base;
  try {
    if (economicsFaults.quoteThrows) throw new Error('fault-injected quote failure');
    const alts: StrategyQuote[] = [];
    for (const id of Object.keys(lane.strategies) as StrategyId[]) {
      const s = strategyFor(lane, id, input.model);
      let usd: number | null = null;
      const pm = MODE_OF[id];
      if (pm) {
        const rr = exactRates(provider, input.model, input.inputTokens, pm);
        usd = rr && rr.ok ? costAt(provider, input.model, input.inputTokens, pm, { outputTokens: input.outputTokens }) : null;
      } else if ((id === 'implicit-cache' || id === 'explicit-cache') && input.reusablePrefixTokens) {
        usd = costAt(provider, input.model, input.inputTokens, {}, { cachedInputTokens: Math.min(input.reusablePrefixTokens, input.inputTokens), outputTokens: input.outputTokens });
      } else if (id === 'local') usd = 0;
      const urgent = !input.deadline || input.deadline === 'now';
      const lifecycleOk = !(id === 'batch' && (lane.interactive && urgent));
      const dispatchable = (s.status === 'SUPPORTED' || s.status === 'IMPLEMENTED_DETERMINISTIC' || s.status === 'OBSERVED_PROVIDER_LIVE') && lifecycleOk;
      alts.push({ strategy: id, status: s.status, reason: !lifecycleOk ? `${s.reason} Not offered: the work is interactive/urgent; Batch never auto-queues it.` : s.reason, usd, source: s.source, asOf: s.asOf, dispatchable });
    }
    base.alternatives = alts;
    base.noOptimization = !alts.some(a => a.dispatchable && a.usd != null && standardUsd != null && a.usd < standardUsd);
    return base;
  } catch (e) {
    return { ...base, alternatives: [], noOptimization: true, error: `optimizer unavailable (${e instanceof Error ? e.message : String(e)}); standard path unaffected` };
  }
}

// ── settlement waterfall (derived accounting; never a reservation input) ──────
export interface ReceiptEconomics {
  /** Lane determination for this dispatch. */
  lane: string;
  optimizerMode: EconomicsOptimizationMode;
  processingModeRequested: string;
  /** From the provider's reported service tier; 'not reported' when absent. */
  processingModeConfirmed: string;
  cacheStrategy: 'none-observed' | 'provider-reported';
  /** The sender's explicit-cache decision for this wire, when one was made (e.g. Anthropic cache_control). */
  cacheDecision?: string;
  /** Same model, same usage, standard mode, no cache. */
  standardComparableUsd?: number;
  /** Confirmed mode, no cache − standard comparable. Negative = cheaper. */
  modePriceDeltaUsd?: number;
  /** Effect of provider-reported cache READS (negative = cheaper). */
  cacheReadDeltaUsd?: number;
  /** Premium of provider-reported cache WRITES over fresh input (positive = costlier). */
  cacheWritePremiumUsd?: number;
  /** Derived token cost with mode + cache as reported. */
  optimizedDerivedUsd?: number;
  /** standardComparable − optimizedDerived. May be NEGATIVE (write premium). Never provider-confirmed. */
  derivedComparativeBenefitUsd?: number;
  /** Only when a provider itself reports a discount figure. */
  providerConfirmedDiscountUsd?: number;
  /** Observed cached / observed provider input (null = not reported). */
  cacheReadRatio?: number | null;
  savingsConfidence: SavingsConfidence;
  unknownCostDimensions: string[];
  rateAsOf?: string;
}

/** Tier string reported by a provider → canonical mode, or null when unknown. */
function confirmedMode(tier?: string): { label: string; mode: PricingMode | null } {
  if (!tier) return { label: 'not reported', mode: {} };
  if (tier === 'default' || tier === 'standard' || tier === 'auto') return { label: 'standard', mode: {} };
  if (tier === 'batch' || tier === 'flex' || tier === 'fast') return { label: tier, mode: { [tier]: true } as PricingMode };
  return { label: tier, mode: null };
}

/**
 * Derived accounting for one settled receipt. Pure; never throws (returns an
 * `unknown` record on any failure). Tool fees, runtime and native media units
 * stay in the existing billing breakdown — they are listed, never discounted.
 */
export function settlementEconomics(provider: string, model: string, u: UsageReceipt, opts: { endpoint?: string; requestedMode?: string; mode?: EconomicsOptimizationMode; cacheDecision?: string } = {}): ReceiptEconomics {
  const p = canonicalProvider(provider);
  const lane = laneFor(p, opts.endpoint);
  const out: ReceiptEconomics = { lane: lane.id, optimizerMode: opts.mode ?? getEconomicsOptimization(), processingModeRequested: opts.requestedMode ?? 'standard', processingModeConfirmed: confirmedMode(u.serviceTier).label,
    cacheStrategy: (u.cachedInputTokens ?? 0) + (u.cacheWriteTokens ?? 0) + (u.cacheWrite1hTokens ?? 0) > 0 ? 'provider-reported' : 'none-observed', savingsConfidence: 'unknown', unknownCostDimensions: [],
    ...(opts.cacheDecision ? { cacheDecision: opts.cacheDecision } : {}) };
  try {
    if (economicsFaults.settlementThrows) throw new Error('fault-injected settlement failure');
    // Gate A: carry the reviewed rate date into the existing Ledger economics projection.
    // Missing/invalid new-model usage cannot become a claimed comparative saving.
    if (exactContractFor(p, model)?.reviewInput) {
      out.rateAsOf = u.pricingAsOf;
      if (u.confidence === 'unknown') { out.unknownCostDimensions.push('provider usage is missing or invalid'); return out; }
    }
    const input = u.inputTokens, output = u.outputTokens ?? u.billedOutputTokens;
    out.cacheReadRatio = input && input > 0 && u.cachedInputTokens != null ? u.cachedInputTokens / input : null;
    if (u.billing?.toolUsd) out.unknownCostDimensions.push('hosted tools billed separately (never discounted)');
    if (u.billing?.runtimeUsd) out.unknownCostDimensions.push('runtime billed separately (never discounted)');
    if (input == null || output == null) { out.unknownCostDimensions.push('token usage not reported'); out.savingsConfidence = (u.confidence === 'local-zero') ? 'not-applicable' : 'unknown'; return out; }
    const conf = confirmedMode(u.serviceTier);
    if (!conf.mode) { out.unknownCostDimensions.push(`unrecognized service tier "${u.serviceTier}"`); return out; }
    const cache = { cachedInputTokens: u.cachedInputTokens ?? 0, cacheWriteTokens: u.cacheWriteTokens ?? 0, cacheWrite1hTokens: u.cacheWrite1hTokens ?? 0 };
    const standard = costAt(p, model, input, {}, { outputTokens: output });
    const modeNoCache = costAt(p, model, input, conf.mode, { outputTokens: output });
    const modeReadsOnly = costAt(p, model, input, conf.mode, { cachedInputTokens: cache.cachedInputTokens, outputTokens: output });
    const modeFull = costAt(p, model, input, conf.mode, { ...cache, outputTokens: output });
    if (standard == null) { out.unknownCostDimensions.push('no canonical standard rate for this exact model'); return out; }
    out.standardComparableUsd = standard;
    if (modeNoCache == null) { out.unknownCostDimensions.push(`no canonical ${conf.label} rate`); out.savingsConfidence = 'partial'; return out; }
    out.modePriceDeltaUsd = modeNoCache - standard;
    if (modeReadsOnly == null || modeFull == null) { out.unknownCostDimensions.push('cache read/write rate not published for this mode'); out.savingsConfidence = 'partial'; return out; }
    out.cacheReadDeltaUsd = modeReadsOnly - modeNoCache;
    out.cacheWritePremiumUsd = modeFull - modeReadsOnly;
    out.optimizedDerivedUsd = modeFull;
    out.derivedComparativeBenefitUsd = standard - modeFull;
    out.savingsConfidence = 'derived';
    return out;
  } catch (e) {
    out.unknownCostDimensions.push(`economics unavailable (${e instanceof Error ? e.message : String(e)})`);
    out.savingsConfidence = 'unknown';
    return out;
  }
}

/** Aggregate per-request economics without double counting. Any unknown member makes the aggregate partial, never zero. */
export function combineReceiptEconomics(items: Array<ReceiptEconomics | undefined>): ReceiptEconomics | undefined {
  const xs = items.filter((x): x is ReceiptEconomics => !!x);
  if (!xs.length) return undefined;
  const sum = (k: keyof ReceiptEconomics) => xs.every(x => typeof x[k] === 'number') ? xs.reduce((n, x) => n + (x[k] as number), 0) : undefined;
  const confidences = new Set(xs.map(x => x.savingsConfidence));
  const missing = items.length !== xs.length;
  return {
    lane: [...new Set(xs.map(x => x.lane))].join('+'), optimizerMode: xs[xs.length - 1].optimizerMode,
    processingModeRequested: [...new Set(xs.map(x => x.processingModeRequested))].join('+'),
    processingModeConfirmed: [...new Set(xs.map(x => x.processingModeConfirmed))].join('+'),
    cacheStrategy: xs.some(x => x.cacheStrategy === 'provider-reported') ? 'provider-reported' : 'none-observed',
    standardComparableUsd: sum('standardComparableUsd'), modePriceDeltaUsd: sum('modePriceDeltaUsd'), cacheReadDeltaUsd: sum('cacheReadDeltaUsd'),
    cacheWritePremiumUsd: sum('cacheWritePremiumUsd'), optimizedDerivedUsd: sum('optimizedDerivedUsd'), derivedComparativeBenefitUsd: sum('derivedComparativeBenefitUsd'),
    providerConfirmedDiscountUsd: sum('providerConfirmedDiscountUsd'),
    savingsConfidence: missing ? 'partial' : confidences.size === 1 ? xs[0].savingsConfidence : (confidences.has('derived') || confidences.has('partial')) ? 'partial' : 'unknown',
    unknownCostDimensions: [...new Set([...xs.flatMap(x => x.unknownCostDimensions), ...(missing ? ['some requests have no savings record'] : [])])],
  };
}

/** Exact-mode eligibility rows for Published Pricing (rate ≠ execution support). */
export function publishedModeLabels(provider: string, model: string): Array<{ strategy: StrategyId | 'standard'; label: string; status: StrategyStatus | 'STANDARD'; rate?: string; reason: string; asOf?: string; source?: string }> {
  const p = canonicalProvider(provider);
  const lane = laneFor(p, '');
  const c = exactContractFor(p, model);
  const rows: ReturnType<typeof publishedModeLabels> = [{ strategy: 'standard', label: 'Standard', status: 'STANDARD', reason: 'Canonical standard rate', asOf: c?.verifiedOn }];
  for (const id of ['implicit-cache', 'explicit-cache', 'batch', 'flex', 'off-peak'] as StrategyId[]) {
    if (!lane.strategies[id]) continue;
    const s = strategyFor(lane, id, model);
    const pm = MODE_OF[id];
    let rate: string | undefined;
    if (pm && c) { const r = exactRates(p, model, 0, pm); if (r?.ok) rate = `$${r.rates.input}/$${r.rates.output} per MTok`; }
    if ((id === 'implicit-cache' || id === 'explicit-cache') && c?.pricing.cachedInput != null) rate = `read $${c.pricing.cachedInput}${c.pricing.cacheWrite != null ? ` · write $${c.pricing.cacheWrite}` : ''} per MTok`;
    rows.push({ strategy: id, label: ({ 'implicit-cache': 'Cache (automatic)', 'explicit-cache': 'Cache (explicit)', batch: 'Batch', flex: 'Flex', 'off-peak': 'Off-peak', local: 'Local' } as Record<string, string>)[id], status: s.status, rate, reason: s.reason, asOf: s.asOf, source: s.source });
  }
  return rows;
}
