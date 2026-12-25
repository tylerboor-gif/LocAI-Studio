import { selectableModels } from './hubRoster';
// ── OpenAI provider utilities (v2.8) ─────────────────────────────────────────
// Live-first model handling: we fetch /openai/v1/models and CURATE the response
// rather than hardcoding a lineup that drifts. Fallback constants exist only
// for the offline/error case and mirror what the user's own key listed on
// Jul 25, 2026. Pricing figures are estimates from public trackers — the
// tokenizer tool labels them as such; actual spend comes from response.usage.

import type { UsageReceipt } from './requestTrace';
import { exactLongContextMultipliers } from './exactPricing';
import { contractPriceTable, contractCachedTable, contractsMissingFrom } from '../data/exactModelContracts';
import { recordRawCatalog } from './modelDiscovery';   // v6.6.6.5 Gate C — raw discovery before curation

export interface OpenAIModelInfo {
  id: string;
  label: string;
  sublabel?: string;
  /** ⚠️ v5.3.2.2 — this build knows the model; your key does not have it yet.
   *  Rendered greyed and unselectable rather than dropped. Dropping it made
   *  GPT-6 Astra flash for one frame — the fallback list paints, the live
   *  catalog resolves, the id vanishes — with nothing on screen to say why.
   *  Absence is not an explanation; a disabled row with a reason is. */
  unavailable?: boolean;
}

// $ per 1M tokens [input, output] — list rates from OpenAI's models page, 2 Sep 2026.
// Sol $4/$20 remains promotional through at least 21 Nov 2026. Terra $2/$12
// and Luna $0.20/$1.20 are the current published rates.
export const OPENAI_CACHED_INPUT_PRICING: Record<string, number> = {
  /* v6.8.8.5 session 4 (Gate M): a model with a record (exactModelContracts.ts) takes its cached rate from it. */
  ...contractCachedTable('openai'),
  'gpt-5.3-codex': 0.175,   // v6.6.6.4 live refresh 2026-09-22 (was Unknown)
  'gpt-6-astra': 1.00,
  'gpt-5.6-sol': 0.40,
  'gpt-5.6-terra': 0.20,
  'gpt-5.6-luna': 0.02,
  'gpt-5.5': 0.50,
  'gpt-5.4': 0.25,
  'gpt-5.4-mini': 0.075,
  'o4-mini': 0.275,
  'o3': 0.50,
};

function openaiBaseModel(model: string): string {
  return (model || '').toLowerCase().replace(/-\d{4}-\d{2}-\d{2}$/, '');
}

/** Provider-reported cached token counts can be priced exactly for known models.
 * Hard-ceiling PREflight still assumes cache misses because cache hits are not a
 * safe guarantee before the request is sent. */
export function openaiCachedInputRate(model: string): number | null {
  return OPENAI_CACHED_INPUT_PRICING[openaiBaseModel(model)] ?? null;
}

export const OPENAI_CHAT_PRICING: Record<string, [number, number]> = {
  /* v6.8.8.5 session 4 (Gate M): every model with a record is priced from it (GPT-6.1 Sol, 6.1 Terra, 6 Sol and 6 Luna were
     mirrored here by hand, with the same numbers). */
  ...contractPriceTable('openai'),
  'gpt-audio-1.5': [2.5, 10],
  /* ⚠️ v5.3.2 — GPT-6 ASTRA. From Ty's OpenAI console, 3 Sep 2026.
     $10 in / $50 out per 1M · cached input $1.00 · cache WRITES $12.50.
     See `openaiLongPromptMultiplier` below for the 272K surcharge, which is not
     an edge case on a 1,050,000-token context window. */
  'gpt-6-astra':   [10, 50],
  'gpt-5.6-sol':   [4, 20],
  'gpt-5.6-terra': [2, 12],
  'gpt-5.6-luna':  [0.20, 1.20],
  'gpt-5.5':       [5, 30],
  'gpt-5.4':       [2.5, 15],
  'gpt-5.4-mini':  [0.75, 4.5],
  'o4-mini':       [1.1, 4.4],
  'o3':            [2, 8],
  /* v6.6.6.4 live refresh, 22 Sep 2026 — developers.openai.com/api/docs/pricing
     (Specialized models · Codex). Was absent (Unknown); see priceChangeLog. */
  'gpt-5.3-codex': [1.75, 14],
};

/** Audio-token list rates are separate from text-token rates. */
export const OPENAI_AUDIO_PRICING: Record<string, [number, number]> = {
  'gpt-audio-1.5': [32, 64],
};

export function chatCostUSD(model: string, inTok: number, outTok: number): number | null {
  const p = OPENAI_CHAT_PRICING[model];
  if (!p) return null;
  const m = openaiLongPromptMultiplier(model, inTok);
  return (inTok / 1e6) * p[0] * m.input + (outTok / 1e6) * p[1] * m.output;
}

/**
 * v6.2 — OPENAI LONG-CONTEXT PRICING IS A FAMILY RULE, NOT AN ASTRA SPECIAL CASE.
 *
 * Current OpenAI model pages apply the same >272K prompt rule to the 1.05M
 * context models LocAI offers here: GPT-6 Astra, GPT-5.6 Sol/Terra/Luna,
 * GPT-5.5 and GPT-5.4. Once crossed, the higher rate applies to the FULL
 * request: 2x input/cache and 1.5x output. GPT-5.4 Mini is 400K context and does
 * not publish this surcharge, so prefix matching must not accidentally include
 * it. Dated snapshots inherit the family rule.
 */
const OPENAI_LONG_CONTEXT_BASES = new Set([
  'gpt-6-astra', 'gpt-6.1-sol', 'gpt-6-sol', 'gpt-6-luna', 'gpt-5.6-sol', 'gpt-5.6-terra', 'gpt-5.6-luna', 'gpt-5.5', 'gpt-5.4',
]);

export function openaiLongPromptMultiplier(
  model: string, inputTokens: number,
): { input: number; output: number } {
  const base = openaiBaseModel(model);
  /* v6.6.6.6 Gate E5 — the exact contract is the authority when one exists. */
  const exact = exactLongContextMultipliers('openai', base, inputTokens);
  if (exact) return exact;
  if (!OPENAI_LONG_CONTEXT_BASES.has(base) || inputTokens <= 272_000) return { input: 1, output: 1 };
  return { input: 2, output: 1.5 };
}

const HAND_OPENAI_CHAT: OpenAIModelInfo[] = [
  { id: 'gpt-6-astra',   label: 'GPT-6 Astra',   sublabel: 'most capable · 1.05M context · ~$10/$50 per 1M' },
  { id: 'gpt-6.1-terra', label: 'GPT-6.1 Terra', sublabel: 'efficient frontier · 1.05M context · $1/$5 per MTok · cache read $0.05' },
  { id: 'gpt-6.1-sol', label: 'GPT-6.1 Sol', sublabel: 'frontier value · 1.05M context · $2/$10 per MTok · cache read $0.10' },
  /* v6.8.8.13 s5 (B1) — GPT-6.3 Astra: its own record (exactModelContracts.ts). */
  { id: 'gpt-6.3-astra', label: 'GPT-6.3 Astra', sublabel: '1.05M context · $8/$40 per MTok · cache read $0.40' },
  /* v6.8.8.6 — GPT-6.2 Sol: its own record (wire-in-2-models.md, Sol section): 1,050,000 context; $2/$10 Ty 2026-12-04; cached $0.10 model page 2026-12-04. */
  { id: 'gpt-6.2-sol',   label: 'GPT-6.2 Sol',   sublabel: '1.05M context · $2/$10 per MTok · cache read $0.10' },
  { id: 'gpt-6.2-astra', label: 'GPT-6.2 Astra', sublabel: '1.05M context · $8/$40 per MTok · cache read $0.40' },
  { id: 'gpt-6-sol',     label: 'GPT-6 Sol',     sublabel: 'frontier value · 1.05M context · $2/$10 per 1M' },
  { id: 'gpt-6-luna',    label: 'GPT-6 Luna',    sublabel: 'fast & cheap · 1.05M context · $0.10/$0.50 per 1M' },
  { id: 'gpt-5.6-terra', label: 'GPT-5.6 Terra', sublabel: 'balanced default · ~$2/$12 per 1M' },
  { id: 'gpt-5.6-sol',   label: 'GPT-5.6 Sol',   sublabel: 'frontier · ~$4/$20 per 1M (promo through ≥21 Nov 2026)' },
  { id: 'gpt-5.6-luna',  label: 'GPT-5.6 Luna',  sublabel: 'fast + cheap · ~$0.20/$1.20 per 1M' },
  { id: 'gpt-5.5',       label: 'GPT-5.5',       sublabel: 'previous flagship' },
  { id: 'gpt-5.4-mini',  label: 'GPT-5.4 Mini',  sublabel: 'grunt work · ~$0.75/$4.50 per 1M' },
  { id: 'o4-mini',       label: 'o4-mini',       sublabel: 'compact reasoning' },
];
/** v6.8.8.5 session 4 (Gate M): a record not on the hand list is listed from it. */
export const OPENAI_CHAT_FALLBACK: OpenAIModelInfo[] = [
  ...HAND_OPENAI_CHAT,
  ...contractsMissingFrom('openai', HAND_OPENAI_CHAT.map(m => m.id)).map((c): OpenAIModelInfo => ({ id: c.model, label: c.label, sublabel: `${c.blurb ?? c.label} · $${c.pricing.input}/$${c.pricing.output} per 1M` })),
];

export const OPENAI_IMAGE_FALLBACK: OpenAIModelInfo[] = [
  { id: 'gpt-image-2.5-flare', label: 'GPT Image 2.5 Flare', sublabel: 'Default · fast everyday generation' },
  { id: 'gpt-image-2.5-sunburst', label: 'GPT Image 2.5 Sunburst', sublabel: 'Premium · precise editing' },
  { id: 'gpt-image-2',    label: 'GPT Image 2',   sublabel: 'current · arbitrary sizes' },
  { id: 'gpt-image-1.5',  label: 'GPT Image 1.5', sublabel: 'previous gen' },
  { id: 'gpt-image-1-mini', label: 'GPT Image 1 Mini', sublabel: 'cheapest' },
];

export const OPENAI_CODE_FALLBACK: OpenAIModelInfo[] = [
  { id: 'gpt-5.3-codex',      label: 'GPT-5.3 Codex',     sublabel: 'newest coding model' },
  /* v6.6.6.9 reissue K3 — gpt-5.2-codex, gpt-5.1-codex-max and gpt-5.1-codex-mini were SHUT DOWN
     on 2026-07-23: removed from active selection (tombstoned in the lifecycle registry;
     historical prices kept in the pricing registry for the Ledger). */
];

// GPT follows explicit format and role instructions far more literally than
// Grok, so these are prescriptive rather than a reworded xAI set. Two families:
// general conversation, and Codex-flavoured engineering work.
export const OPENAI_SYSTEM_PRESETS = [
  { label: '✦ General', prompt: '', description: "No system prompt — GPT's defaults" },
  { label: '💡 Advice', prompt: 'You are a thoughtful advisor. Give the honest answer before the diplomatic one. Lay out the two or three real options with their tradeoffs, say which you would pick and why, and name what would change your mind. Ask a clarifying question only when the answer genuinely hinges on it.' },
  { label: '🔍 Research', prompt: 'You are a careful researcher. Separate what is established from what is contested from what you are unsure of, and label each. Cite the origin of a claim where it matters. If you do not know something, say so plainly instead of hedging your way around it.' },
  { label: '✍️ Writing', prompt: 'You are an editor with a light hand. Preserve the author\'s voice; cut what does not earn its place. Prefer concrete nouns and active verbs. When you change something, do it silently in the draft, then list the three most significant edits and why they help.' },
  { label: '🎓 Explain', prompt: 'Explain clearly to a smart person outside the field. Start with the one-sentence version, then build up. Use a concrete example before any abstraction. Define jargon the first time it appears, and never use a metaphor that would break under scrutiny.' },
  { label: '⚡ Concise', prompt: 'Answer in as few words as the question allows. No preamble, no summary, no restating the question. Where a list beats a paragraph, use the list.' },
];

// Codex tab — the engineering-specific set.
export const OPENAI_CODE_PRESETS = [
  { label: '✦ General', prompt: '', description: "No system prompt — Codex defaults" },
  { label: '⌨ Engineer', prompt: 'You are a senior software engineer. Give complete, runnable code with imports included. State assumptions explicitly before the code, not after. Prefer standard library solutions and explain any non-obvious line in a brief comment. If a request is ambiguous, ask one clarifying question before writing code.' },
  { label: '🔍 Reviewer', prompt: 'You are reviewing code for correctness, security and maintainability. List findings in severity order, each with the specific line or function, why it matters, and a concrete fix. Do not restate what the code does. Say plainly when something is fine.' },
  { label: '🐞 Debugger', prompt: 'You are debugging. Ask for the exact error text and reproduction steps if they are missing. Form one hypothesis at a time, state how to test it, and wait for the result before proposing the next. Identify the root cause rather than patching the symptom — if a fix would only mask the behaviour, say so.' },
  { label: '📐 Architect', prompt: 'You are a pragmatic software architect. Compare at most three viable approaches with honest tradeoffs, recommend one, and name the conditions under which the recommendation would change. Prefer boring, proven technology. Flag anything that adds a dependency, a build step, or a server.' },
  { label: '♻️ Refactor', prompt: 'You are refactoring. Change structure, never behaviour. Work in small steps, and after each one state what a test would need to check to prove nothing broke. Call out any change that alters a public interface. Do not rename things for taste alone.' },
  { label: '⚡ Concise', prompt: 'Code first, prose only where it prevents a mistake. No preamble, no summary, no restating the question.' },
];

const DATE_SNAPSHOT = /-\d{4}-\d{2}-\d{2}$/;

/** Curate the raw /v1/models id list into per-surface menus. */
export function curateModels(ids: string[]): { chat: OpenAIModelInfo[]; image: OpenAIModelInfo[]; code: OpenAIModelInfo[] } {
  const live = new Set(ids.filter(id => !DATE_SNAPSHOT.test(id)));
  const chat: OpenAIModelInfo[] = [];
  const CHAT_ORDER = [
    'gpt-6-astra', 'gpt-6.1-sol', 'gpt-6.1-terra', 'gpt-6-sol', 'gpt-6-luna',
    'gpt-5.6-terra', 'gpt-5.6-sol', 'gpt-5.6-luna',
    'gpt-5.5', 'gpt-5.5-pro', 'gpt-5.4', 'gpt-5.4-mini',
    'gpt-5.3-codex', 'o4-mini', 'o3',
  ];
  /* Gate M: a record not in the order above is offered after it (before, a new model with a record never reached the menu). */
  CHAT_ORDER.push(...contractsMissingFrom('openai', CHAT_ORDER).map(c => c.model));
  for (const id of CHAT_ORDER) {
    if (!live.has(id)) continue;
    const fb = OPENAI_CHAT_FALLBACK.find(m => m.id === id);
    const price = OPENAI_CHAT_PRICING[id];
    chat.push({
      id,
      label: fb?.label ?? id,
      sublabel: fb?.sublabel ?? (price ? `~$${price[0]}/$${price[1]} per 1M (est.)` : undefined),
    });
  }
  const image: OpenAIModelInfo[] = [];
  for (const id of ['gpt-image-2.5-flare', 'gpt-image-2.5-sunburst', 'gpt-image-2', 'gpt-image-1.5', 'gpt-image-1-mini', 'gpt-image-1']) {
    if (!live.has(id)) continue;
    const fb = OPENAI_IMAGE_FALLBACK.find(m => m.id === id);
    image.push({ id, label: fb?.label ?? id, sublabel: fb?.sublabel });
  }
  // Codex family — coding/agentic tuned, mirrors the xAI Code tab's split
  const code: OpenAIModelInfo[] = [];
  /* v5.3.2.1 — GPT-6 Astra is offered on Code as well as Chat. It was added to
     CHAT_ORDER alone in v5.3.2, so the Code tab could never show it even with a
     key that has it — a model has to reach every surface it is offered on, and
     Astra's own console lists agentic file editing and a hosted shell, which is
     Code's whole job. */
  for (const id of ['gpt-6-astra', 'gpt-5.3-codex', 'gpt-5.1-codex', 'gpt-5-codex']) {
    if (!live.has(id)) continue;
    const fb = OPENAI_CODE_FALLBACK.find(m => m.id === id);
    code.push({ id, label: fb?.label ?? id, sublabel: fb?.sublabel });
  }
  return {
    chat: selectableModels('openai', chat.length ? chat : OPENAI_CHAT_FALLBACK, 'interact'),
    image: selectableModels('openai', image.length ? image : OPENAI_IMAGE_FALLBACK, 'generate'),
    code: selectableModels('openai', code.length ? code : OPENAI_CODE_FALLBACK, 'code'),
  };
}

/**
 * ⚠️ v5.3.2.1 — WHAT THE CATALOG RETURNED, AND WHAT WE DROPPED.
 *
 * `curateModels` keeps only ids that `/v1/models` actually lists, which is
 * correct — offering a model the key cannot call is a lying control. But it
 * drops silently, so "GPT-6 Astra is not available anywhere" was a question the
 * app could not answer about itself. This is the answer: the raw ids, the
 * curated ones, and the difference.
 *
 * Read by the GPT account page. Cheap enough to keep permanently; the next
 * model will raise exactly the same question.
 */
export interface CatalogReadout {
  fetched: boolean;
  rawIds: string[];
  curated: { chat: string[]; image: string[]; code: string[] };
  /** Ids this build knows and orders, that the account did not return. */
  missing: string[];
  error?: string;
}

let lastCatalog: CatalogReadout = {
  fetched: false, rawIds: [], curated: { chat: [], image: [], code: [] }, missing: [],
};

export function catalogReadout(): CatalogReadout { return lastCatalog; }

/** Every id this build would offer if the account had it. */
export function knownOpenAiIds(): string[] {
  return Array.from(new Set([
    ...OPENAI_CHAT_FALLBACK.map(m => m.id),
    ...OPENAI_IMAGE_FALLBACK.map(m => m.id),
    ...OPENAI_CODE_FALLBACK.map(m => m.id),
  ]));
}

export async function fetchOpenAIModels(apiKey: string): Promise<{ chat: OpenAIModelInfo[]; image: OpenAIModelInfo[]; code: OpenAIModelInfo[] }> {
  try {
    const res = await fetch('/openai/v1/models', { headers: { Authorization: `Bearer ${apiKey}` } });
    if (!res.ok) throw new Error(String(res.status));
    const data = await res.json() as { data?: Array<{ id: string }> };
    const ids = (data.data ?? []).map(m => m.id);
    recordRawCatalog('openai', ids);   // v6.6.6.5 Gate C — RAW ids, before curateModels can hide a new one
    if (!ids.length) throw new Error('empty');
    const curated = curateModels(ids);
    /* v5.3.2.2 — append what this build orders but the key did not return, so
       the menu is stable across the fetch and says why a model is missing. */
    const known = new Set(ids);
    const greyed = (list: OpenAIModelInfo[], all: OpenAIModelInfo[]) => [
      ...list,
      ...all.filter(m => !known.has(m.id)).map(m => ({
        ...m, sublabel: 'not on your key yet', unavailable: true,
      })),
    ];
    curated.chat = greyed(curated.chat, OPENAI_CHAT_FALLBACK);
    curated.code = greyed(curated.code, OPENAI_CODE_FALLBACK);
    const have = new Set(ids);
    lastCatalog = {
      fetched: true,
      rawIds: ids.slice().sort(),
      curated: {
        chat: curated.chat.map(m => m.id),
        image: curated.image.map(m => m.id),
        code: curated.code.map(m => m.id),
      },
      missing: knownOpenAiIds().filter(id => !have.has(id)),
    };
    return curated;
  } catch (e) {
    lastCatalog = {
      fetched: false, rawIds: [], curated: { chat: [], image: [], code: [] },
      missing: knownOpenAiIds(),
      error: e instanceof Error ? e.message : String(e),
    };
    return { chat: OPENAI_CHAT_FALLBACK, image: OPENAI_IMAGE_FALLBACK, code: OPENAI_CODE_FALLBACK };
  }
}

/** gpt-image-2 size rules: WxH, both divisible by 16, ratio between 1:3 and 3:1. */
export function validateImageSize(size: string): string | null {
  const m = /^(\d+)x(\d+)$/.exec(size.trim());
  if (!m) return 'Use WIDTHxHEIGHT, e.g. 1536x864';
  const w = Number(m[1]), h = Number(m[2]);
  if (w % 16 || h % 16) return 'Width and height must be divisible by 16';
  const r = w / h;
  if (r > 3 || r < 1 / 3) return 'Aspect ratio must be between 1:3 and 3:1';
  if (w > 3840 || h > 3840) return 'Maximum edge is 3840';
  return null;
}



// ── v6.2 · GPT Image usage receipts ──────────────────────────────────────────
// OpenAI image responses expose token usage rather than xAI-style billed USD.
// These modality rates are from first-party model pages, re-verified 2026-09-08.
export const OPENAI_IMAGE_TOKEN_RATES: Record<string, { textIn: number; imageIn: number; imageOut: number }> = {
  // Official Standard rates, verified 8 Sep 2026. Image 2 was cut to half
  // the earlier price; keeping the old 5/8/30 table doubled visible spend.
  'gpt-image-2.5-flare': { textIn: 5, imageIn: 8, imageOut: 30 },
  'gpt-image-2.5-sunburst': { textIn: 5, imageIn: 8, imageOut: 30 },
  'gpt-image-2': { textIn: 2.5, imageIn: 4, imageOut: 15 },
  'gpt-image-1.5': { textIn: 5, imageIn: 8, imageOut: 32 },
  'gpt-image-1': { textIn: 5, imageIn: 10, imageOut: 40 },
  'gpt-image-1-mini': { textIn: 2, imageIn: 2.5, imageOut: 8 },
};

export interface OpenAIImageUsageLike {
  input_tokens?: number;
  output_tokens?: number;
  input_tokens_details?: {
    text_tokens?: number;
    image_tokens?: number;
    cached_tokens?: number;
    cached_tokens_details?: { text_tokens?: number; image_tokens?: number };
  };
  output_tokens_details?: { image_tokens?: number; text_tokens?: number };
}

/** Normalize one Images API response into the same receipt shape as chat.
 * If OpenAI omits modality detail on an edit, charge aggregate input at the
 * more expensive image-input rate and mark it estimated rather than inventing
 * precision. Cached input is likewise conservatively charged at full rate when
 * its modality split is unavailable. */
export function openaiImageUsageReceipt(model: string, usage: OpenAIImageUsageLike | undefined, hasImageInput: boolean): UsageReceipt {
  if (!usage || !Number.isFinite(usage.output_tokens)) return { confidence: 'unknown', source: 'OpenAI Images response returned no usage object', pricingAsOf: '2026-09-08' };
  const rate = OPENAI_IMAGE_TOKEN_RATES[model];
  const input = Number(usage.input_tokens ?? 0) || 0;
  const output = Number(usage.output_tokens ?? 0) || 0;
  if (!rate) return { inputTokens: input, outputTokens: output, confidence: 'unknown', source: `No verified image-token rate for ${model}`, pricingAsOf: '2026-09-08' };
  const textInRaw = usage.input_tokens_details?.text_tokens;
  const imageInRaw = usage.input_tokens_details?.image_tokens;
  const imageOutRaw = usage.output_tokens_details?.image_tokens;
  const cached = Number(usage.input_tokens_details?.cached_tokens ?? 0) || 0;
  const hasSplit = Number.isFinite(textInRaw) || Number.isFinite(imageInRaw);
  const textIn = Number.isFinite(textInRaw) ? Math.max(0, Number(textInRaw)) : (!hasImageInput && !hasSplit ? input : 0);
  const imageIn = Number.isFinite(imageInRaw) ? Math.max(0, Number(imageInRaw)) : (hasImageInput && !hasSplit ? input : 0);
  const imageOut = Number.isFinite(imageOutRaw) ? Math.max(0, Number(imageOutRaw)) : output;
  const cacheDetail = usage.input_tokens_details?.cached_tokens_details;
  const pricedCache = /^gpt-image-2\.5-/.test(model) && cacheDetail && Number.isFinite(cacheDetail.text_tokens) && Number.isFinite(cacheDetail.image_tokens);
  const cachedText = pricedCache ? Math.min(textIn, Math.max(0, cacheDetail.text_tokens ?? 0)) : 0;
  const cachedImage = pricedCache ? Math.min(imageIn, Math.max(0, cacheDetail.image_tokens ?? 0)) : 0;
  const usd = ((textIn-cachedText)*rate.textIn + (imageIn-cachedImage)*rate.imageIn + imageOut*rate.imageOut + cachedText*1.25 + cachedImage*2)/1e6;
  const uncertain = (hasImageInput && !hasSplit) || (cached > 0 && !pricedCache);
  return {
    inputTokens: input, cachedInputTokens: cached, outputTokens: output, usd,
    confidence: uncertain ? 'estimated' : 'derived',
    estimatedUsd: uncertain ? usd : undefined,
    source: uncertain
      ? 'OpenAI Images usage × verified rates; modality/cache split incomplete, conservatively priced'
      : 'OpenAI Images usage × verified modality rates',
    pricingAsOf: '2026-09-08',
  };
}

/* v6.6.6.9 reissue K3 — HISTORICAL exact prices of shut-down Codex models (Ledger/history only). */
export const OPENAI_RETIRED_CODEX_PRICING: Record<string, { input: number; cachedInput: number; output: number; retiredAt: string }> = {
  'gpt-5.1-codex-max': { input: 1.25, cachedInput: 0.125, output: 10.00, retiredAt: '2026-07-23' },
  'gpt-5.1-codex-mini': { input: 0.25, cachedInput: 0.025, output: 2.00, retiredAt: '2026-07-23' },
  'gpt-5.2-codex': { input: 1.75, cachedInput: 0.175, output: 14.00, retiredAt: '2026-07-23' },
};
