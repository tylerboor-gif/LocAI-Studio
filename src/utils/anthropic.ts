import type { ChatToolEvent } from '../types';
import { planAnthropicCache } from './cacheWire';
import { getEconomicsOptimization } from './executionEconomics';
import { serviceCost } from './servicePricing';
import type { UsageReceipt } from './requestTrace';
import { combineBillingReceipts } from './billingReceipt';
import { stableToolDefinitions } from './promptCache';
import { selectableModels } from './hubRoster';
import {
  temperatureFor, thinkingFor, effortWire, effortAllowedWithoutThinking, type Effort, resolveClaudeToolChoice } from './modelCapabilities';
import { canonicalTextRates, exactRates, exactCostUsd } from './exactPricing';
import { fastModeRequest } from './fastMode';
import { exactContractFor, contractPriceTable, contractsMissingFrom } from '../data/exactModelContracts';
import { boundedTextRequestUsd, textAdmissionEnvelope } from './billingEnvelope';
import { fetchWithGatewayRetry, proxyDropFinal } from './retryGateway';
import { readWithWatchdog } from './streamWatchdog';
import { outputLimitNotice } from './outputLimit';
import { withheldToolNotice } from './modelRequestOptions';
import { inferenceFetch, settleInferenceResponse, estimateTextRequestUsd, carryInterruptedUsage, budgetSnapshot, withheldTools, type BudgetInput } from './inferenceBroker';
import { chatContextManifest, newActionId, type ContextManifestItem, type RequestKind } from './requestTrace';
import { rateOrNull } from './pricing';
import { recordRawCatalog } from './modelDiscovery';   // v6.6.6.5 Gate C — raw discovery before curation
/* ── utils/anthropic.ts (v5.1.0) ──────────────────────────────────────────────
 *
 * The Claude space's transport.
 *
 * WHY THIS IS ITS OWN FILE AND NOT A BRANCH IN api.ts. Kimi and GPT reuse
 * `sendChatMessage` because both speak OpenAI's chat/completions dialect —
 * the same body, the same SSE frames, the same `choices[].delta.content`.
 * Anthropic does not. The differences are structural, not cosmetic:
 *
 *   · `system` is a TOP-LEVEL parameter, not a message with role 'system'
 *   · `max_tokens` is REQUIRED — omitting it is a 400, where every other
 *     provider in this app treats it as optional
 *   · streaming frames are typed events (`content_block_delta`,
 *     `message_delta`) rather than one `choices` array
 *   · usage arrives split across `message_start` (input) and `message_delta`
 *     (output), so it must be accumulated rather than read once
 *   · thinking is a token BUDGET, not an effort enum
 *
 * Branching `sendChatMessage` on all of that would have meant threading a
 * second protocol through a 400-line function whose every existing caller
 * depends on the first. This file speaks Anthropic; `api.ts` keeps speaking
 * OpenAI.
 *
 * WHAT IT DELIBERATELY SHARES: the exact callback signature of
 * `sendChatMessage` — (onChunk, onSearching, onDone, signal). That is what
 * lets `ChatPage`, Projects and the archive consume Claude without learning
 * anything new. The protocol is different; the contract is identical.
 *
 * ⚠️ CORS. Browser calls to api.anthropic.com are refused unless the request
 * carries an explicit opt-in header. Rather than send that from the page, this
 * client goes through the Vite proxy at `/anthropic`, exactly as GPT uses
 * `/openai` and Kimi uses `/kimi`. Adding that route requires a dev-server
 * restart — Vite does not hot-reload proxy config.
 */

export const ANTHROPIC_API_BASE = '/anthropic';
export const ANTHROPIC_SPEND_KEY = 'locai-claude-spend';
export const ANTHROPIC_KEY_STORAGE = 'locai-anthropic-key';

/** Required on every request. Pinned, not floating: a version bump can change
 *  response shapes, and this app should adopt that deliberately. */
export const ANTHROPIC_VERSION = '2023-06-01';

export interface ClaudeModel {
  id: string;
  label: string;
  /** Context window in tokens, for the model picker's helper line. */
  context: number;
  /** Whether this model accepts the extended-thinking block. */
  thinking: boolean;
  blurb: string;
}

/**
 * Verified against Anthropic's published pricing on 2 Sep 2026
 * (artifacts/Research.md). Opus 4.5–4.8 are the current 4.x tier at $5/$25;
 * $15/$75 was the retired 4.0/4.1 rate and was overcharging every 4.8 pick.
 */
export const CLAUDE_PRICING: Record<string, [number, number]> = {
  /* v6.8.8.5 session 4 (Gate M): every model with a record (exactModelContracts.ts) is priced from it: Opus 5.5 [4, 20],
     Sonnet 5.5 [2, 10], Fable 5.2 [8, 40] and Haiku 5.5 were mirrored here by hand, with the same numbers. */
  ...contractPriceTable('anthropic'),
  'claude-opus-5': [5, 25],
  'claude-sonnet-5': [2, 10],
  'claude-haiku-4-5-20251001': [1, 5],
  'claude-haiku-4-5': [1, 5],
  'claude-fable-5-1': [10, 50],
  'claude-fable-5': [10, 50],

  /* 4.x current self-serve (official page 2 Sep 2026). */
  'claude-opus-4-8': [5, 25],
  'claude-opus-4-7': [5, 25],
  'claude-opus-4-6': [5, 25],
  'claude-opus-4-5-20251101': [5, 25],
  'claude-sonnet-4-6': [3, 15],
  'claude-sonnet-4-5-20250929': [3, 15],
  /* Retired 4.0 / 4.1 tier — still listed so an old key is not guessed. */
  'claude-opus-4': [15, 75],
  'claude-opus-4-1': [15, 75],
};

/** Cache-read multiplier vs base input. Global default 0.1; Fable/Mythos 5.1 is 0.025. */
export const CLAUDE_CACHE_READ_MULTIPLIER = 0.1;
export const CLAUDE_CACHE_WRITE_5M_MULTIPLIER = 1.25;
export const CLAUDE_CACHE_WRITE_1H_MULTIPLIER = 2;

/**
 * v6.8.7.5 Gate 10 item 3 — exact cache rates ($/MTok) for table-priced models that have no exact contract. Without them the
 * pre-send estimate priced newly cached input at the plain input rate, so a first call could settle up to 25% over it.
 * claude-sonnet-5: Anthropic's pricing table (https://platform.claude.com/docs/en/about-claude/pricing), read 2026-11-19:
 * input $2, 5-minute cache write $2.50, 1-hour cache write $4, cache hits and refreshes $0.20, output $10.
 */
export const CLAUDE_EXACT_CACHE_RATES: Record<string, { cacheWrite: number; cacheWrite1h: number; cachedInput: number; source: string; asOf: string }> = {
  'claude-sonnet-5': { cacheWrite: 2.5, cacheWrite1h: 4, cachedInput: 0.2, source: 'https://platform.claude.com/docs/en/about-claude/pricing', asOf: '2026-11-19' },
  /* v6.8.8.12 Gate Z.0: as their records say (exactModelContracts.ts); held equal by their contract tests. */
  'claude-opus-5-6': { cacheWrite: 5, cacheWrite1h: 8, cachedInput: 0.2, source: 'https://platform.claude.com/docs/en/about-claude/pricing', asOf: '2026-12-23' },
  'claude-sonnet-5-6': { cacheWrite: 2.5, cacheWrite1h: 4, cachedInput: 0.1, source: 'https://platform.claude.com/docs/en/about-claude/pricing', asOf: '2026-12-23' },
};

export function claudeCacheReadMultiplier(model: string): number {
  /* v6.8.8.12 s1 (A4) — a model with a record is priced from it. Cause: each new model's rate was a line added here by hand
     (Opus 5.5, Sonnet 5.5, Fable 5.2), so one wired in by its record alone, as the Hub does it, was charged the 0.1× default:
     Opus 5.6 at $0.40 per million cached tokens where its price is $0.20. */
  const p = exactContractFor('anthropic', model)?.pricing;
  if (p?.cachedInput != null && p.input > 0) return p.cachedInput / p.input;
  return /fable-5-1|mythos-5-1/i.test(model) ? 0.025 : CLAUDE_CACHE_READ_MULTIPLIER;
}

/**
 * The catalogue this space offers.
 *
 * Anthropic publishes a `/v1/models` endpoint and `fetchClaudeCatalog` below
 * reads it, so this list is the FALLBACK for an unfetched or failed catalogue —
 * never the authority. Same posture as `FALLBACK_KIMI_CHAT`: a hardcoded list
 * that silently replaces a live one is indistinguishable from the real thing to
 * the user, which is the v4.9.1 measurement-fallback lesson.
 */
const HAND_CLAUDE_CHAT: ClaudeModel[] = [
  /* ⚠️ v5.4.1.1 — Opus 4.8 was in the PRICE table and not in this list.
     Audit §5.3: a fallback that omits a current id makes a first launch — before
     the catalogue fetch lands, or after it fails — look poorer than the key
     actually is. The live catalogue is still the authority; this is what shows
     while it is on its way. */
  {
    id: 'claude-opus-4-8', label: 'Claude Opus 4.8', context: 500_000, thinking: true,
    blurb: 'Previous flagship. Still strong on long agentic work; cheaper than Opus 5.',
  },
  {
    id: 'claude-opus-5-6', label: 'Claude Opus 5.6', context: 1_000_000, thinking: true,
    blurb: 'Newest flagship. Hardest coding, research and long-running agent work. Always thinks; Effort sets how deeply. Anthropic requires 30-day data retention for this model.',
  },
  {
    id: 'claude-opus-5-5', label: 'Claude Opus 5.5', context: 1_000_000, thinking: true,
    blurb: 'Flagship. Hardest coding, research and long-running agent work.',
  },
  {
    id: 'claude-opus-5', label: 'Claude Opus 5', context: 1_000_000, thinking: true,
    blurb: 'Flagship. Hardest coding, research and long-running agent work.',
  },
  {
    id: 'claude-sonnet-5-6', label: 'Claude Sonnet 5.6', context: 1_000_000, thinking: true,
    blurb: 'Newest balanced model — production coding, tool use, assistants. Always thinks; Effort sets how deeply.',
  },
  {
    id: 'claude-sonnet-5-5', label: 'Claude Sonnet 5.5', context: 1_000_000, thinking: true,
    blurb: 'The balanced default, newer — production coding, tool use, assistants. Thinking cannot be switched off; its lowest setting is “between tools”.',
  },
  {
    id: 'claude-sonnet-5', label: 'Claude Sonnet 5', context: 1_000_000, thinking: true,
    blurb: 'The balanced default — production coding, tool use, assistants.',
  },
  {
    id: 'claude-haiku-4-5-20251001', label: 'Claude Haiku 4.5', context: 200_000, thinking: true,
    blurb: 'Fast and cheap. Classification, routing, high-volume grunt work. Budget-form thinking.',
  },
  {
    id: 'claude-haiku-5-5', label: 'Claude Haiku 5.5', context: 1_000_000, thinking: true,
    blurb: 'Published 2026-10-07 · adaptive default / medium effort · 1M context, 128K output. Built-in contract; account entitlement and live generation unverified. Tools remain unverified.',
  },
  {
    id: 'claude-fable-5-2', label: 'Claude Fable 5.2', context: 1_000_000, thinking: true,
    blurb: 'Available 2026-11-09 · 1M context, 128K output. Thinking always on (no manual budget, no temperature). Anthropic requires 30-day data retention for this model. Tools remain unverified.',
  },
  {
    /* v5.2.7.5 — released 1 Sep 2026. Listed ABOVE Fable 5 because a catalogue
       that buries the current release under its predecessor invites the wrong
       pick, and priced at the Fable tier: Anthropic prices by family, and a
       point release has never changed the rate. If that turns out wrong the
       ledger says "estimated" rather than a confident wrong number (C7.3). */
    id: 'claude-fable-5-1', label: 'Claude Fable 5.1', context: 1_000_000, thinking: true,
    blurb: 'Anthropic\'s flagship for long-horizon agentic work when Opus 5 at high effort is not enough — and still the strongest writer. Adaptive thinking cannot be disabled. 1M context.',
  },
  {
    id: 'claude-fable-5', label: 'Claude Fable 5', context: 1_000_000, thinking: true,
    blurb: 'Narrative and style-sensitive long-form writing. 1M context.',
  },
];
/** v6.8.8.5 session 4 (Gate M): a record not on the hand list is listed from it. */
export const FALLBACK_CLAUDE_CHAT: ClaudeModel[] = [
  ...HAND_CLAUDE_CHAT,
  ...contractsMissingFrom('anthropic', HAND_CLAUDE_CHAT.map(m => m.id)).map((c): ClaudeModel => ({ id: c.model, label: c.label, context: c.contextWindow, thinking: true, blurb: c.blurb ?? c.label })),
];

export interface ClaudeCatalogResult {
  models: ClaudeModel[];
  /** Null when the live catalogue was read; a sentence when it was not. */
  problem: string | null;
}

/**
 * Read the account's real model list.
 *
 * Unknown ids returned by the API are kept and shown with an honest blurb
 * rather than dropped — a model this app has not heard of is still a model the
 * key can call, and hiding it would make the picker quietly wrong (rule 2 in
 * reverse: never invent an id, and never suppress a real one).
 */
export async function fetchClaudeCatalog(key: string, signal?: AbortSignal): Promise<ClaudeCatalogResult> {
  try {
    const res = await fetch(`${ANTHROPIC_API_BASE}/v1/models?limit=100`, {
      headers: {
        'x-api-key': key,
        'anthropic-version': ANTHROPIC_VERSION,
      },
      signal,
    });
    if (!res.ok) {
      const body = await res.text().catch(() => '');
      return {
        models: FALLBACK_CLAUDE_CHAT,
        problem: `Could not read the model list (${res.status}${body ? `: ${body.slice(0, 120)}` : ''}). Showing the built-in list.`,
      };
    }
    const json = await res.json();
    const rows: Array<{ id?: string; display_name?: string; created_at?: string; max_input_tokens?: number; max_tokens?: number; capabilities?: Record<string, unknown>; type?: string }> = Array.isArray(json?.data) ? json.data : [];
    // v6.6.6.5 Gate C — RAW ids; v6.7 §13.2: plus the facts Anthropic returned (absent stays Unknown — never inferred from a sibling model).
    recordRawCatalog('anthropic', rows.filter(r => r.id).map(r => ({
      id: r.id as string, displayName: r.display_name, releasedAt: r.created_at, maxInputTokens: r.max_input_tokens, maxOutputTokens: r.max_tokens,
      capabilities: r.capabilities && typeof r.capabilities === 'object' ? Object.entries(r.capabilities).filter(([, v]) => v === true || (v && typeof v === 'object' && (v as { supported?: boolean }).supported === true)).map(([k]) => k) : undefined,
      raw: r.type ? { type: String(r.type) } : undefined,
    })), { endpoint: '/v1/models' });
    const models = rows
      .filter(r => typeof r.id === 'string' && r.id)
      .map<ClaudeModel>(r => {
        /* v6.7 — exact id, or the same id + a dated snapshot suffix. The old prefix match let a live `claude-sonnet-5-5` inherit
           `claude-sonnet-5`'s label, context and blurb (and `claude-fable-5-1` collapse into `claude-fable-5`). */
        const stripSnap = (x: string) => x.toLowerCase().replace(/-\d{8}$/, '');
        const known = FALLBACK_CLAUDE_CHAT.find(m => m.id === r.id)
          || FALLBACK_CLAUDE_CHAT.find(m => stripSnap(m.id) === stripSnap(r.id!));
        if (known) return { ...known, id: r.id as string, label: r.display_name || known.label };
        const id = r.id as string;
        const familyThinks = /(opus|sonnet|haiku|fable|mythos)/i.test(id);
        return {
          id,
          label: r.display_name || id,
          context: /fable|opus-5|sonnet-5/i.test(id) ? 1_000_000 : 200_000,
          thinking: familyThinks,
          blurb: familyThinks
            ? 'Available on this key.'
            : 'Available on this key. Not in this app\u2019s price table — cost is reported as an estimate.',
        };
      });
    if (!models.length) {
      return { models: FALLBACK_CLAUDE_CHAT, problem: 'The key returned no models. Showing the built-in list.' };
    }
    /* v5.2.8.2 — keep grunt-work Haiku (and other fallback aliases) visible
       even if this key's /v1/models omitted them. Hub work needs a cheap
       scribe; hiding it behind "the live list didn't mention it" is how it
       went missing from the lineup. A pick the key cannot call will 400
       honestly rather than silently vanish.
       Alias match is exact-or-dated-snapshot only: `claude-fable-5-1` must
       NOT collapse into `claude-fable-5` just because one id prefixes the other. */
    const stripDate = (id: string) => id.toLowerCase().replace(/-\d{8}$/, '');
    const have = new Set(models.map(m => stripDate(m.id)));
    for (const fb of FALLBACK_CLAUDE_CHAT) {
      if (!have.has(stripDate(fb.id))) {
        models.push(fb);
        have.add(stripDate(fb.id));
      }
    }
    return { models: selectableModels('anthropic', models, 'interact'), problem: null };
  } catch (e) {
    if ((e as Error)?.name === 'AbortError') throw e;
    return {
      models: FALLBACK_CLAUDE_CHAT,
      problem: `Could not reach the models endpoint (${e instanceof Error ? e.message : String(e)}). Showing the built-in list.`,
    };
  }
}

/**
 * Cost for one Claude turn, including cache write/read when the stream sent them.
 *
 * Ty (3 Sep 2026): the chip was HIGHER than the Anthropic console (console
 * moved by microcents on small talk; a Fable 5.1 tool turn showed $0.18466
 * which is exactly list $10/$50 on raw input+output with no cache). Missing
 * cache-hit fields were billing cached input as fresh.
 *
 * If cache fields are absent the figure is flagged `estimated`.
 */
/**
 * v6.6.6.6 Gate E3 — the Fast Mode wire additions for this model, or null.
 * The exact contract is the only authority: a model whose contract does not
 * price Fast Mode AND declare its request shape never gets `speed` sent.
 */
export function claudeFastModeRequest(model: string, speed: 'fast' | undefined): { body: Record<string, unknown>; betaHeader?: string } | null {
  return fastModeRequest('anthropic', model, speed);
}

/* ── Sonnet 5.5 · "between_tools" and the per-conversation effort lock (v6.7) ────────────────────
   `between_tools` is Sonnet 5.5's lowest thinking setting. While it is in force effort cannot change: a differing per-message
   effort is a 400, and changing top-level effort invalidates the prompt cache. So the effort that established it is remembered per
   conversation; if the owner then moves the effort, the conversation moves to ADAPTIVE thinking instead of sending an invalid
   request — and the reply says so, rather than the request being changed silently. */
/* DURABLE: the lock is persisted (localStorage, bounded), so a reload can never make LocAI forget the effort a conversation is locked to and
   send a differing one (a 400). It is keyed by the conversation's stable local key; one-shot surfaces have no key and need no lock. */
const BETWEEN_TOOLS_LOCK = new Map<string, string>();   // conversationKey → locked effort, or 'adaptive' once transitioned
const LOCK_STORE_KEY = 'locai.claude.betweenTools.v1';
let lockLoaded = false;
function lockLoad(): void {
  if (lockLoaded) return; lockLoaded = true;
  try { for (const [k, v] of Object.entries(JSON.parse(localStorage.getItem(LOCK_STORE_KEY) ?? '{}') as Record<string, string>)) BETWEEN_TOOLS_LOCK.set(k, String(v)); } catch { /* unreadable ⇒ no lock, never a failure */ }
}
function lockSave(): void {
  try { localStorage.setItem(LOCK_STORE_KEY, JSON.stringify(Object.fromEntries([...BETWEEN_TOOLS_LOCK.entries()].slice(-200)))); } catch { /* storage unavailable */ }
}
/** Drop the in-memory copy only (what a page reload does); the persisted lock remains. Exported for tests. */
export function forgetBetweenToolsMemory(): void { BETWEEN_TOOLS_LOCK.clear(); lockLoaded = false; }
export function resetBetweenToolsLock(conversationKey?: string): void {
  lockLoad();
  if (conversationKey) BETWEEN_TOOLS_LOCK.delete(conversationKey); else { BETWEEN_TOOLS_LOCK.clear(); try { localStorage.removeItem(LOCK_STORE_KEY); } catch { /* */ } }
  lockSave();
}
export function betweenToolsDecision(conversationKey: string | undefined, effort: string): { mode: 'between_tools' | 'adaptive'; notice?: string } {
  if (effort === 'xhigh' || effort === 'max') {
    return { mode: 'adaptive', notice: '_[Thinking stays adaptive: Sonnet 5.5’s lowest setting (between tools) is not available at xhigh or max effort.]_\n\n' };
  }
  if (!conversationKey) return { mode: 'between_tools' };   // no identity to remember: a single request cannot conflict with itself
  lockLoad();
  const locked = BETWEEN_TOOLS_LOCK.get(conversationKey);
  if (locked === undefined) { BETWEEN_TOOLS_LOCK.set(conversationKey, effort); lockSave(); return { mode: 'between_tools' }; }
  if (locked === 'adaptive') return { mode: 'adaptive' };
  if (locked === effort) return { mode: 'between_tools' };
  BETWEEN_TOOLS_LOCK.set(conversationKey, 'adaptive'); lockSave();
  return { mode: 'adaptive', notice: `_[Effort changed mid-conversation (${locked} → ${effort}). Sonnet 5.5’s lowest thinking setting locks effort for a conversation, so this conversation now uses adaptive thinking. Start a new chat to return to it.]_\n\n` };
}

/**
 * v6.8.8.12 (0.1) — adaptive thinking, with its summary asked for. Cause: from Opus 4.7 on, Anthropic's default
 * `display` is "omitted": the thinking blocks arrive signed and EMPTY, so `onThinking` never fired and TIA's Thought
 * neuron stayed dark while Opus 5.5 billed about 290 thinking tokens. "summarized" costs the same (display decides what
 * is shown, not how much is thought). Every model that takes the adaptive form takes `display`; `between_tools`,
 * `disabled` and a fixed budget don't get it. The signed block is still replayed unchanged in a tool loop.
 */
export const ADAPTIVE_THINKING = { type: 'adaptive', display: 'summarized' } as const;

export function claudeCost(
  model: string,
  inputTokens: number,
  outputTokens: number,
  extra?: {
    cacheRead?: number;
    cacheCreation?: number;
    cacheCreation1h?: number;
    /** v6.6.6.6 — Fast Mode: exact fast rates with cache modifiers stacked. */
    speed?: 'fast';
  },
): { cost: number; estimated: boolean; unknown?: true } {
  const exactDefault = exactContractFor('anthropic', model);
  if (exactDefault?.thinking === 'adaptive-default') {
    const ex = exactRates('anthropic', model, inputTokens);
    const values = [inputTokens, outputTokens, extra?.cacheRead ?? 0, extra?.cacheCreation ?? 0, extra?.cacheCreation1h ?? 0];
    if (extra?.speed || !ex?.ok || values.some(v => !Number.isInteger(v) || v < 0) || values.slice(2).reduce((a, b) => a + b, 0) > inputTokens) return { cost: 0, estimated: true, unknown: true };
    return { cost: exactCostUsd(ex.rates, { inputTokens, outputTokens, cachedInputTokens: extra?.cacheRead, cacheWriteTokens: extra?.cacheCreation, cacheWrite1hTokens: extra?.cacheCreation1h }), estimated: extra?.cacheRead == null && extra?.cacheCreation == null };
  }
  if (extra?.speed === 'fast' && claudeFastModeRequest(model, 'fast')) {
    const fast = exactRates('anthropic', model, inputTokens, { fast: true });
    /* v6.8.8.12 s2A (A2): a model without a full record (Opus 5) at its documented fast rate; cached input keeps the multiple this
       file already settles the model with, since cache multipliers apply on top of the fast price. */
    const other = fast ? null : canonicalTextRates('anthropic', model, inputTokens, { fast: true })?.rates;
    if (other) return { cost: exactCostUsd({ ...other, tier: 'standard', mode: 'fast', cachedInput: other.input * claudeCacheReadMultiplier(model) }, { inputTokens, outputTokens, cachedInputTokens: extra.cacheRead, cacheWriteTokens: extra.cacheCreation, cacheWrite1hTokens: extra.cacheCreation1h }), estimated: extra.cacheRead == null && extra.cacheCreation == null };
    if (fast?.ok) {
      const cost = exactCostUsd(fast.rates, { inputTokens, outputTokens, cachedInputTokens: extra.cacheRead, cacheWriteTokens: extra.cacheCreation, cacheWrite1hTokens: extra.cacheCreation1h });
      return { cost, estimated: extra.cacheRead == null && extra.cacheCreation == null };
    }
  }
  const row = CLAUDE_PRICING[model];
  if (!row) {
    // v6.7 — no borrowed rate. An id with an exact contract prices from it; anything else is UNKNOWN (it used to be billed as Sonnet 5).
    const ex = exactRates('anthropic', model, inputTokens);
    if (ex?.ok) {
      const cost = exactCostUsd(ex.rates, { inputTokens, outputTokens, cachedInputTokens: extra?.cacheRead, cacheWriteTokens: extra?.cacheCreation, cacheWrite1hTokens: extra?.cacheCreation1h });
      return { cost, estimated: extra?.cacheRead == null && extra?.cacheCreation == null };
    }
    return { cost: 0, estimated: true, unknown: true };
  }
  const [inRate, outRate] = row;
  const cacheRead = extra?.cacheRead ?? 0;
  const cache5m = extra?.cacheCreation ?? 0;
  const cache1h = extra?.cacheCreation1h ?? 0;
  const uncached = Math.max(0, inputTokens - cacheRead - cache5m - cache1h);
  const readMult = claudeCacheReadMultiplier(model);
  const cost =
    (uncached / 1_000_000) * inRate
    + (cacheRead / 1_000_000) * inRate * readMult
    + (cache5m / 1_000_000) * inRate * CLAUDE_CACHE_WRITE_5M_MULTIPLIER
    + (cache1h / 1_000_000) * inRate * CLAUDE_CACHE_WRITE_1H_MULTIPLIER
    + (outputTokens / 1_000_000) * outRate;
  const sawCacheFields = extra != null && (extra.cacheRead != null || extra.cacheCreation != null);
  return { cost, estimated: !sawCacheFields };
}

/* v6.8.8.13 s2 (C3): what a conversation's next request will start with again. A cache write costs 1.25× and pays only if the next
   request begins the same way. A chat's window drops its oldest turn once it is full, and a project's instructions can change with
   each message; from then on every request would be written to the cache and never read. So the start of each conversation's last
   request is kept (as a digest of its length and ends), and only what stayed the same is marked. A first request is marked.
   v6.8.8.13 s4 (0.1): `first` is null when the only message carries text for its own turn (`lastMessageChanges`): the next request
   holds it without that text, so it says nothing about whether the window has moved. Cause: TIA's first message carries her turn's
   note, so her second request always looked like a window that had moved, and its history was not marked. */
const CONVERSATION_START = new Map<string, { system: string; first: string | null }>();
const digestOf = (v: unknown): string => { const t = JSON.stringify(v ?? null); return t.length > 400 ? `${t.length}:${t.slice(0, 200)}${t.slice(-200)}` : t; };
function startsTheSame(identity: string | undefined, system: unknown, first: unknown): { system: boolean; history: boolean } {
  if (!identity) return { system: true, history: true };
  const before = CONVERSATION_START.get(identity), now = { system: digestOf(system), first: first === null ? null : digestOf(first) };
  CONVERSATION_START.delete(identity); CONVERSATION_START.set(identity, now);
  if (CONVERSATION_START.size > 200) CONVERSATION_START.delete(CONVERSATION_START.keys().next().value!);
  const same = !before || before.system === now.system;
  return { system: same, history: same && (!before || before.first === null || before.first === now.first) };
}

/* v6.8.8.13 s2 (C3): a strict budget holds what a request could cost at its cap, so the larger default caps would have had a seat
   or a turn refused that used to run. A cap nobody chose gives way first. It grows past 8,192 (what every chat sent before) only
   while the request holds at most a quarter of what is left, so a continuation, a tool's next round and the seats still to speak
   keep their room. Below 8,192 the broker's refusal stands, and it is about the money, not the cap. */
const LEAST_DEFAULT_CAP = 8192;
/** How often one turn is resumed after Anthropic pauses it. */
const MAX_PAUSES = 5;
function fittedCap(model: string, body: Record<string, unknown>, budget: BudgetInput | undefined): number {
  const cap = Number(body.max_tokens), thinking = (body.thinking as { budget_tokens?: number } | undefined)?.budget_tokens ?? 0;
  const least = Math.max(LEAST_DEFAULT_CAP, thinking + 1024);
  const strict = (Array.isArray(budget) ? budget : budget ? [budget] : []).filter(b => b.mode !== 'advisory' && b.ceilingUsd > 0);
  if (!strict.length || cap <= least) return cap;
  const room = Math.min(...strict.map(b => budgetSnapshot(b).remainingUsd)) / 4;
  const at = (max_tokens: number) => { const a = textAdmissionEnvelope('anthropic', model, { ...body, max_tokens }); return a.kind === 'bounded' ? a.baseUsd : null; };
  const whole = at(cap), small = at(least);
  if (whole == null || small == null || whole <= room) return cap;
  return small >= room ? least : Math.floor(least + (cap - least) * (room - small) / (whole - small));
}

export interface ClaudeOptions {
  /** The conversation this request belongs to (never prompt text): lets its history be cached while it grows. */
  cacheIdentity?: string;
  /** v6.8.8.13 s2 (C3): a conversation he keeps talking in (Interact, Projects, a Roundtable seat). Its prompt cache is on unless
   *  the optimizer is Off. Cause: it was on only under "Apply", which nobody finds, so each turn resent the whole chat at full price. */
  cacheConversation?: boolean;
  /** v6.8.8.13 s2 (C3): nobody chose this cap, so under a strict budget it may shrink to what is left (fittedCap). */
  capIsDefault?: boolean;
  /** The newest message carries text for this turn only (an attached file, a source block): the next request will not hold it, so
   *  the history is marked before it. */
  lastMessageChanges?: boolean;
  /** Say in the reply that it stopped at the output cap. Off for a caller that continues a cut reply itself (Hub, Roundtable). */
  announceOutputLimit?: boolean;
  model: string;
  systemPrompt: string;
  /** Required by the API. The caller always supplies one; there is no default
   *  here on purpose, so a missing value fails loudly in TypeScript rather than
   *  quietly at the provider. */
  maxTokens: number;
  temperature: number;
  /**
   * v5.1.5 — `output_config.effort`, SEPARATE from thinking. Omitted when
   * 'high': the API treats 'high' and absent identically, and a request should
   * carry no field that changes nothing.
   */
  effort?: Effort;
  /**
   * v6.6.6.6 Gate E3 — Opus 5.5 Fast Mode (Claude API research preview). Sent
   * ONLY when the exact contract prices Fast Mode and declares its request
   * shape (`speed: "fast"` + the `fast-mode-2026-02-01` beta header); for any
   * other model the field is dropped, never forwarded.
   */
  speed?: 'fast';
  /**
   * v5.1.5 — how the `thinking` block is shaped. 'adaptive' is the default and
   * recommended form on the 5-series; 'off' sends `{type:'disabled'}`.
   */
  thinkingMode?: 'adaptive' | 'off' | 'budget';
  /** v6.7 — local conversation identity; lets the Sonnet 5.5 `between_tools` effort lock survive across turns. */
  conversationKey?: string;
  /** Where a visible notice goes when it must NOT become part of the reply text (e.g. a Hub worker's output is written to files). Defaults to the reply. */
  onNotice?: (text: string) => void;
  /** Fixed thinking budget in tokens, for older models that only take that form.
   *  Must be LESS than maxTokens — the API rejects a budget that meets or
   *  exceeds it, and `clampThinkingBudget` below is the single place that rule
   *  is enforced. */
  thinkingBudget?: number;
  webSearch?: boolean;
  /** v6.2 — provider-side search can fan out inside one request. Explicit cap;
   *  each successful search is $0.01 as of 2026-09-08. */
  webSearchMaxUses?: number;
  /** v5.1.2 — reads a URL you name. Server-side; Anthropic fetches it. */
  urlContext?: boolean;
  /** v5.1.2 — Python in Anthropic's sandbox, never on this machine. */
  codeInterpreter?: boolean;
  /** v5.2.8.1 — computer_toolset_20260801. Client HITL. */
  computerUse?: boolean;
  /** v5.2.8.1 — browser_toolset_20260801. Client HITL. */
  browserUse?: boolean;
  /** v6.8.8.10 s4 (B3): the toolset's `configs` (members switched off that the executor does not run). */
  browserConfigs?: Record<string, { enabled: boolean }>;
  /**
   * v6.8.8.10 s4 (B3): a turn's toolset calls (tool_use blocks carrying `toolset_name`, e.g. the browser toolset), handed
   * over together and IN ORDER: the executor runs them one by one and answers every call (after a failure, each later one
   * with the halt text). Each result goes back with `toolset_name` echoed; its content may be text or blocks (an image).
   */
  onToolset?: (calls: Array<{ id: string; name: string; toolset: string; input: Record<string, unknown> }>) => Promise<Array<{ content: string | Array<Record<string, unknown>>; isError?: boolean }>>;
  /** Remote MCP servers, already filtered by utils/mcp.ts. */
  mcpServers?: Array<Record<string, unknown>>;
  toolSearch?: boolean;
  /**
   * v5.1.3 — client-side tools the model may request: the Roundtable's file
   * tools, and any app tool the user has approved.
   *
   * Anthropic's shape is `{name, description, input_schema}` — note
   * `input_schema`, not `parameters`, which is the OpenAI spelling. Converted
   * at the boundary in `sendClaudeMessage` so callers keep passing the one
   * shape the rest of this app already uses.
   */
  clientTools?: Array<{ name: string; description: string; parameters: unknown }>;
  /**
   * Runs a requested tool and returns its result as a string.
   *
   * ⚠️ THE CALLER DECIDES WHETHER TO RUN IT. This client never executes
   * anything; it hands the request over and waits. A caller that wants approval
   * puts the prompt inside this function and resolves once the user answers —
   * which is exactly how the chat surfaces use it, and why there is no
   * auto-execute path here to accidentally rely on.
   */
  onClientTool?: (name: string, args: Record<string, unknown>) => Promise<string>;
  /** v6.8.8.10 s1 (A3): the model's thinking as it streams (thinking_delta), for a surface that shows it apart from the
   *  answer (TIA's transcript, folded). Never mixed into onChunk. */
  onThinking?: (delta: string) => void;
  onToolEvent?: (event: ChatToolEvent) => void;
  /** Hard ceiling on tool round trips in one turn. Bounded by construction. */
  maxToolRounds?: number;
  /**
   * v5.2.2 — Anthropic's own memory tool, `{type:'memory_20250818'}`.
   *
   * CLIENT-SIDE, like the app tools: Claude only ever REQUESTS a file
   * operation and this app executes it against storage it controls. Offered
   * only when a handler exists, because an accepted tool with nowhere to run
   * is a turn that stalls. Dispatch is by name through `onClientTool`, so this
   * transport stays ignorant of where memory is actually kept
   * (utils/memoryTool.ts backs it with IndexedDB).
   *
   * No beta header: the tool schema is GA even though the SDK helpers for it
   * live in a beta namespace.
   */
  memory?: boolean;
  /**
   * v5.2.2 — parallel tool use is ON by default at the API, which is why there
   * is no flag to switch it on. This switches it OFF, for a turn where the
   * order of two tools matters and the model would otherwise fire both at once.
   */
  disableParallelToolUse?: boolean;
  /** v5.2.2 — one call per tool round, for the work log. Never the transcript. */
  onRound?: (info: { round: number; tools: string[] }) => void;
  /** v6.5.1 — length/stop reason, when Anthropic reports one. */
  onFinishReason?: (reason: string, /** the output cap that was sent */ cap?: number) => void;
  /** v6.2 — shared request observability/budget gate. */
  trace?: {
    actionId?: string; parentId?: string; surface?: string; kind?: RequestKind;
    budget?: BudgetInput; requestedTranscriptMode?: string; contextExtra?: ContextManifestItem[];
  };
}

/** One streaming content block, mid-flight. See the cursor note in the round
 *  loop for why the blocks are rebuilt rather than read from the final event. */
interface CurBlock {
  raw?: Record<string, unknown>;
  type: string;
  text: string;
  citations?: unknown[];
  json: string;
  thinking: string;
  signature: string;
  data: string;
  id?: string;
  name?: string;
  /** v6.8.8.10 s4 (B3): a toolset member's call says which toolset it belongs to; echoed back unchanged. */
  toolset?: string;
}

/**
 * The one place the thinking/max-tokens relationship is enforced.
 *
 * Anthropic requires `thinking.budget_tokens < max_tokens`. Leaving that to
 * each surface is how a "control that cannot work" ships — the rail would
 * happily offer a budget the request then rejects. Returns 0 when thinking
 * cannot be enabled at all, so callers have one falsy check.
 */
export function clampThinkingBudget(budget: number | undefined, maxTokens: number): number {
  if (!budget || budget <= 0) return 0;
  // 1024 is the documented floor for the thinking block.
  if (maxTokens <= 1024) return 0;
  return Math.max(1024, Math.min(budget, maxTokens - 512));
}

/**
 * Send one Claude turn.
 *
 * Callback signature is deliberately identical to `sendChatMessage` so the
 * existing chat surfaces consume it without modification.
 */
export async function sendClaudeMessage(
  apiKey: string,
  messages: Array<{ role: string; content: string | Array<{ type: string; text?: string; image_url?: { url: string }; id?: string; name?: string; input?: unknown; tool_use_id?: string; content?: string }> }>,
  opts: ClaudeOptions,
  onChunk: (delta: string) => void,
  onSearching: (searching: boolean, tool?: string) => void,
  onDone: (usage: { inputTokens: number; outputTokens: number; cost: number; estimated?: boolean; missing?: boolean; receipt?: UsageReceipt }) => void,
  signal?: AbortSignal,
): Promise<void> {
  const defaultContract = exactContractFor('anthropic', opts.model);
  const verifiedAdaptiveDefault = defaultContract?.thinking === 'adaptive-default';
  if (verifiedAdaptiveDefault) {
    if (!Number.isInteger(opts.maxTokens) || opts.maxTokens < 1 || opts.maxTokens > defaultContract.maxOutput!) throw new Error('Haiku 5.5 standard output must be 1–128,000 tokens; Batch beta output is not enabled.');
    if (opts.effort && !defaultContract.efforts.includes(effortWire(opts.effort))) throw new Error('Unqualified Haiku 5.5 effort.');
    if (opts.thinkingMode === 'off' && opts.effort && !effortAllowedWithoutThinking(opts.effort)) throw new Error('Haiku 5.5 thinking Off is valid only at low, medium or high effort.');
    if (opts.thinkingMode === 'budget' || (opts.thinkingBudget ?? 0) > 0) throw new Error('Haiku 5.5 does not support manual thinking budgets.');
    if (opts.mcpServers?.length || opts.computerUse || opts.browserUse) throw new Error('Haiku 5.5 MCP roster binding/computer/browser toolsets are not qualified in this transport; blocked before network or spend.');
  }
  if (!opts.trace?.actionId) {
    opts = { ...opts, trace: { ...opts.trace, actionId: newActionId(opts.trace?.surface ?? 'anthropic') } };
  }
  /* Anthropic takes the system prompt as a top-level field, so any 'system'
     role in the history is lifted out rather than sent as a turn — sending it
     inline is a 400, and dropping it silently would change the model's
     behaviour without telling anyone. */
  const inlineSystem = messages
    .filter(m => m.role === 'system' && typeof m.content === 'string')
    .map(m => m.content as string);
  const system = [opts.systemPrompt, ...inlineSystem].filter(Boolean).join('\n\n');

  /* Image parts arrive in OpenAI's `image_url` shape from the shared composer.
     Anthropic wants `{type:'image', source:{type:'base64', media_type, data}}`,
     so they are converted here rather than at every call site. A URL that is
     not a data URI is dropped with its text kept: Anthropic's base64 source
     cannot fetch a remote URL, and sending it would fail the whole turn. */
  const converted = messages
    .filter(m => m.role !== 'system')
    .map(m => {
      if (typeof m.content === 'string') {
        return { role: m.role === 'assistant' ? 'assistant' : 'user', content: m.content };
      }
      const parts: Array<Record<string, unknown>> = [];
      for (const p of m.content) {
        if (p.type === 'text' && p.text) parts.push({ type: 'text', text: p.text });
        /* v6.8.8.8 s4 (X1): an earlier tool call and its result, in Anthropic's own blocks (TIA's deep seat gives the paid
           model what LocAI did on earlier turns this way, brains/paidBrain.ts claudeTurns). Dropped before, like any part
           this converter did not know. */
        if (p.type === 'tool_use' && p.id && p.name) parts.push({ type: 'tool_use', id: p.id, name: p.name, input: p.input && typeof p.input === 'object' ? p.input : {} });
        if (p.type === 'tool_result' && p.tool_use_id) parts.push({ type: 'tool_result', tool_use_id: p.tool_use_id, content: typeof p.content === 'string' ? p.content : '' });
        if (p.type === 'image_url' && p.image_url?.url) {
          const url = p.image_url.url;
          const match = /^data:([^;]+);base64,(.+)$/.exec(url);
          if (match) {
            parts.push({ type: 'image', source: { type: 'base64', media_type: match[1], data: match[2] } });
          } else if (/^https?:\/\//i.test(url)) {
            /* v6.6.5 §31 — a hosted image URL used to be DROPPED HERE. Only a
               data URI matched, so an http(s) image silently vanished while the
               turn was still sent and billed — the same defect class as the
               Gemini Interact sender in §11. Anthropic's Messages API documents
               three image source types: base64, `url`, and a Files API
               `file_id` (platform.claude.com/docs/en/build-with-claude/vision,
               retrieved 18 Sep 2026). We now send the second. `file_id` is
               recorded in the ledger as offered-but-not-implemented rather than
               half-built here. */
            parts.push({ type: 'image', source: { type: 'url', url } });
          }
        }
      }
      return { role: m.role === 'assistant' ? 'assistant' : 'user', content: parts.length ? parts : '' };
    })
    // A turn with no content at all is rejected by the API, and one blank turn
    // poisons every later turn — the v4.8 Moonshot lesson, which applies here
    // for the same structural reason.
    .filter(m => (typeof m.content === 'string' ? m.content.trim() : (m.content as unknown[]).length));
  if (verifiedAdaptiveDefault && converted.at(-1)?.role === 'assistant') throw new Error('Haiku 5.5 does not support final assistant prefill. End this request with a user turn.');

  const thinking = clampThinkingBudget(opts.thinkingBudget, opts.maxTokens);
  const tempPolicy = temperatureFor('anthropic', opts.model);
  const thinkPolicy = thinkingFor('anthropic', opts.model);

  /* The shape is resolved from what the MODEL accepts, not from what the caller
     asked for: a fixed budget sent to a model that only takes adaptive is a
     400, and no caller should have to know which is which. */
  const mode: 'adaptive' | 'off' | 'budget' | 'none' = !thinkPolicy.supported
    ? 'none'
    : opts.thinkingMode === 'off'
      ? 'off'
      : thinkPolicy.style === 'adaptive'
        ? 'adaptive'
        : thinkPolicy.style === 'budget'
          ? 'budget'
          : 'none';

  /* ⚠️ THE COUPLING, HELD AT THE WIRE TOO.
     Disabled thinking caps effort at 'high'. The rail already prevents the
     pair, but this is the last gate before the request — same reasoning as
     re-checking temperature. CLAMPED, not thrown: the user asked for a valid
     amount of effort, and the honest answer is the most this request can
     carry, not a failure. */
  let wireEffort = opts.effort ? effortWire(opts.effort) : '';
  if (mode === 'off' && opts.effort && !effortAllowedWithoutThinking(opts.effort) && !thinkPolicy.lowest) {
    wireEffort = 'high';
  }

  /* Wire names come from `toolCapabilities`, never hand-written here — C9.2.
     A registry entry with no request wiring is an inert toggle, which is the
     exact failure the Gemini `googleSearch` bug was. */
  const receipts: UsageReceipt[] = [];
  const tools: Array<Record<string, unknown>> = [];
  if (opts.toolSearch) tools.push({type:'tool_search_tool_regex_20251119', name:'tool_search_tool_regex'});
  if (opts.webSearch) tools.push({ type: 'web_search_20260318', name: 'web_search', max_uses: Math.max(1, Math.min(20, opts.webSearchMaxUses ?? 5)) });
  if (opts.urlContext) tools.push({ type: 'web_fetch_20260318', name: 'web_fetch', max_uses: 5, max_content_tokens: 6000 });
  if (opts.codeInterpreter) tools.push({ type: 'code_execution_20260521', name: 'code_execution' });
  /* v5.2.8.1 — GA toolsets, no beta header. Client-executed: the model asks
     for screenshot/click/type; this app surfaces a card. Wire names from the
     registry, not guessed here. */
  if (opts.computerUse) tools.push({ type: 'computer_toolset_20260801' });
  if (opts.browserUse) tools.push({ type: 'browser_toolset_20260801', ...(opts.browserConfigs ? { configs: opts.browserConfigs } : {}) });

  /* ── v5.1.3 · THE TOOL LOOP ────────────────────────────────────────────────
   *
   * Anthropic's tool cycle: the model returns `stop_reason: 'tool_use'` with
   * one or more tool_use blocks; the caller runs them and sends the results
   * back as a `user` turn of `tool_result` blocks; the model continues. That
   * repeats until it stops asking.
   *
   * WHY A LOOP AND NOT ONE PASS. A single pass would hand back a turn whose
   * visible text is empty and whose real answer never arrives — the exact
   * shape of the v5.0.6 "No response was returned" bug, where a tool-call turn
   * was mistaken for a blank one. Here the tool call IS mid-turn by
   * construction.
   *
   * BOUNDED BY CONSTRUCTION. `maxToolRounds` caps the round trips; on the final
   * round incumbent models withhold client tools to encourage prose. Haiku
   * keeps the signed tool prefix and instead refuses further local execution.
   * The conversation array grows locally and is never written back to the
   * caller's state, so an aborted turn leaves nothing behind.
   */
  const convo: Array<Record<string, unknown>> = converted.map(m => ({ ...m }));
  const maxRounds = Math.max(1, opts.maxToolRounds ?? 6);
  /** Everything Claude read, cached or not. */
  let inputTokens = 0;
  /* v6.8.8.12 s2A (A2): what ran, as Anthropic's `usage.speed` says it; until it does, what was sent. A turn that ran at
     standard speed is never billed as fast. */
  let reportedSpeed: string | undefined;
  const ranFast = (): 'fast' | undefined => (claudeFastModeRequest(opts.model, opts.speed) && (reportedSpeed ?? 'fast') === 'fast' ? 'fast' : undefined);
  let outputTokens = 0;
  let turnCost = 0, turnEstimated = false, turnUnknown = false;
  let sawText = false;
  let webSearchRequests = 0;
  let lastStopReason = '', lastCap = opts.maxTokens;
  /** The request being read, and what it is known to have cost so far (settled here if the turn ends inside it). */
  const reading: { now: { res: Response; soFar: () => UsageReceipt } | null } = { now: null };
  let pauses = 0, container: string | undefined;
  const steady = startsTheSame(opts.cacheConversation ? opts.cacheIdentity : undefined, system, opts.lastMessageChanges && converted.length === 1 ? null : converted[0] ?? null);

  try {
  for (let round = 0; round < maxRounds; round++) {
    const lastRound = round === maxRounds - 1;
    let roundInputTokens = 0;
    let roundCacheRead = 0;
    let roundCacheCreation = 0;
    let roundCacheCreation1h = 0;
    let roundInputObserved = false, roundOutputObserved = false, roundCacheTtlKnown = true;
    let roundSawCacheFields = false;
    let roundWebSearchRequests = 0;
    let searchUsageObserved=false,searchUsageInvalid=false;
    let observedSearchResult = false;

    const body: Record<string, unknown> = {
      model: opts.model,
      max_tokens: opts.maxTokens,
      messages: convo,
      stream: true,
    };
    if (system) body.system = system;
    if (container) body.container = container;   // what the turn's code run left there is still there

    /* Incumbent client tools are withheld on the last round to encourage prose;
       Haiku preserves definitions and enforces the execution cap locally. Anthropic
       spells the schema `input_schema`; the rest of this app uses OpenAI's
       `parameters`, so the conversion happens here rather than at each caller. */
    const roundTools = [...tools];
    // Haiku binds replayed thinking to the preceding tools. Keep that prefix
    // immutable even on the capped round; its local execution guard is below.
    /* v6.8.8.13 s2 (Gate B): so do Opus 5.6, Sonnet 5.6 and Fable 5.2, which refuse a request that replays signed thinking under a
       changed tool list; a turn that used all its rounds ended in that refusal, after every round was paid for. The tools stay on
       the last round for every model, and `tool_choice: none` is what makes it write. Only a turn of one round withholds them. */
    const writeNow = lastRound && round > 0 && !verifiedAdaptiveDefault;
    if (opts.clientTools?.length && (!lastRound || round > 0 || verifiedAdaptiveDefault)) {
      for (const t of opts.clientTools) {
        roundTools.push({ name: t.name, description: t.description, input_schema: t.parameters, ...(opts.toolSearch ? {defer_loading:true} : {}) });
      }
    }
    /* An Anthropic-defined client tool: the `type` IS the schema, and the name
       must be exactly `memory`. Withheld on the last round for the same reason
       the app tools are — the final round has to produce prose. */
    /* ⚠️ v5.4.1.2 — THE NATIVE MEMORY TOOL IS NO LONGER SENT. THIS IS THE FIX.
       Two things were true at once and together they left Claude with NO memory
       tool: `appTools.toolsForRequest` stripped the app's `memory` tool for any
       Anthropic base on the assumption this pushed the native one — and this
       only pushes it when the caller sets `opts.memory`, which the PROJECT
       sender never did. Claude said so himself, plainly, three separate times,
       and was reported as ignoring instructions each time.
       Wiring the native tool would not have fixed it either. Anthropic's
       trained-in schema has six commands: view, create, str_replace, insert,
       delete, rename. It has no `manifest`, no `search`, no `digest`, no
       `promote` — the entire tiering surface v5.4.0 was built around. Claude
       would still have failed every memory test, just with a different reason.
       So Claude uses the SAME app tool as the other four, over the same store,
       with the same ten commands. The v5.2.3 note's fear was two tools named
       `memory` in one request; the answer is to send one, not to send the weaker
       one. `opts.memory` is still honoured — it now selects the app tool through
       `toolsForRequest`, which is where every other provider gets it. */
    if (roundTools.length) body.tools = stableToolDefinitions(roundTools);
    /* Parallel tool use is the API's default. `tool_choice` is only sent to
       TURN IT OFF — sending `{type:'auto'}` otherwise would be a no-op that
       looks like a setting. */
    if (writeNow && (roundTools.length || opts.mcpServers?.length)) body.tool_choice = { type: 'none' };
    else if (opts.disableParallelToolUse && roundTools.length) {
      body.tool_choice = { type: 'auto', disable_parallel_tool_use: true };
    }
    // §13.6(4): a model that rejects a forced tool_choice is only ever sent `auto` — enforced at the last moment, whichever path set it.
    if (body.tool_choice) body.tool_choice = resolveClaudeToolChoice(opts.model, body.tool_choice as never).choice;

    /* ── v5.1.5 · THINKING AND EFFORT, SENT SEPARATELY ─────────────────────
       v5.1.3 sent a fixed `budget_tokens` for every model and no effort at all.
       Both were wrong on the 5-series: adaptive is both the recommended form
       and the default, so a request that merely omitted the field still thought
       — which is exactly why the old "Off" spent tokens it claimed not to. */
    /* ⚠️ v5.2.7.6 — WHICH THINKING CONFIGURATIONS EACH MODEL WILL ACCEPT.
       Verified against Anthropic's own thinking-troubleshooting page, because
       Ty noticed the desktop app offers no Thinking toggle on Opus 5, Fable 5
       or Fable 5.1 and asked what the API actually supports. The rules are not
       uniform and every one of them returns a 400 rather than being ignored:
         · Fable / Mythos / Opus 5.5 — thinking is ALWAYS ON. They reject
           `disabled` AND `enabled`; `{type:'adaptive'}` is accepted and asks
           for nothing they don't already do (see ADAPTIVE_THINKING for why it
           is sent).
         · Opus 5 — accepts `disabled` only at effort high or below; pairing it
           with xhigh or max is a 400.
         · Opus 4.7+ and all 5-series — reject `enabled` with budget_tokens;
           adaptive plus effort is the only way to ask for thinking.
       So this is now a decision per model rather than per mode, and where a
       mode cannot be honoured the field is omitted rather than sent to fail —
       omission is the documented way to get these models' default behaviour. */
    // Always-on by its contract or its family (`thinkingFor`): Fable, Mythos, Opus 5.5 and any model whose record says so.
    const alwaysThinks = !thinkPolicy.supported && thinkPolicy.style === 'adaptive';
    const rejectsBudget = /(opus|sonnet|fable|mythos)-5|opus-4-[78]/i.test(opts.model);
    const disableNeedsLowEffort = /opus-5/i.test(opts.model);
    const bigEffort = wireEffort === 'xhigh' || wireEffort === 'max';

    let thinkingNotice: string | undefined;
    if (alwaysThinks) {
      // They think without being asked; the field is here for `display` only.
      body.thinking = { ...ADAPTIVE_THINKING };
    } else if (mode === 'off' && thinkPolicy.lowest === 'between_tools') {
      /* Sonnet 5.5 rejects `disabled` (400). "Off" is its LOWEST setting — `between_tools` — valid only at low/medium/high effort
         and carrying no other thinking field. xhigh/max cannot pair with it, so those stay adaptive (and say so). Effort is LOCKED
         for the conversation once between_tools is in force: a changed effort moves the conversation to adaptive, visibly. */
      /* The lock belongs to a real conversation — history that is PRESERVED across requests — keyed by conversation AND model. A request whose
         history holds no assistant turn is the START of a conversation, so any earlier lock for that key is stale and is cleared; a request that
         replays an assistant turn (a chat follow-up, a Hub worker's "continue from the cutoff") continues one, and the lock holds. Derived from
         the messages themselves, not from a surface name. */
      const lockKey = opts.conversationKey ? `${opts.conversationKey}|${opts.model}` : undefined;
      if (lockKey && round === 0 && !converted.some(m => m.role === 'assistant')) resetBetweenToolsLock(lockKey);
      const d = betweenToolsDecision(lockKey, wireEffort || 'high');
      body.thinking = d.mode === 'between_tools' ? { type: 'between_tools' } : { ...ADAPTIVE_THINKING };
      thinkingNotice = d.notice;
    } else if (mode === 'adaptive') {
      body.thinking = { ...ADAPTIVE_THINKING };
    } else if (mode === 'off') {
      if (disableNeedsLowEffort && bigEffort) {
        // Asked to switch thinking off at an effort that forbids it. Honour the
        // EFFORT — it is the setting the user just moved — and leave thinking
        // at the model's default rather than sending a request we know is a 400.
      } else {
        body.thinking = { type: 'disabled' };
      }
    } else if (mode === 'budget' && !rejectsBudget) {
      let budget = thinking || Math.max(thinkPolicy.minBudget || 1024, 1024);
      let maxTokens = opts.maxTokens;
      if (budget >= maxTokens) {
        maxTokens = budget + 512;
        budget = clampThinkingBudget(budget, maxTokens);
        body.max_tokens = maxTokens;
      }
      body.thinking = { type: 'enabled', budget_tokens: budget };
    } else if (mode === 'budget' && thinking) {
      // The budget form is gone on these; adaptive plus effort is its successor.
      body.thinking = { ...ADAPTIVE_THINKING };
    }
    if (thinkingNotice && round === 0) (opts.onNotice ?? onChunk)(thinkingNotice);   // visible, in the reply — never a silent change to the request
    /* v6.8.8.12 (0.1) — the effort is left out only when it IS this model's own default. Cause: "high" was left out for
       every model but Haiku 5.5, and Opus 5.5 defaults to medium, so High on Opus 5.5 ran at medium. A record may ask for it on
       every request (Opus 5.6, Sonnet 5.6: `effortOnEveryRequest`). */
    if (wireEffort && (defaultContract?.effortOnEveryRequest || wireEffort !== (defaultContract?.defaultEffort ?? 'high'))) {
      body.output_config = { effort: wireEffort };
    }

    if (mode === 'adaptive' || (mode === 'budget' && thinking)) {
      // Thinking of any kind fixes temperature; the field is omitted entirely.
    } else if (tempPolicy.supported) {
      body.temperature = opts.temperature;
    } else if (tempPolicy.fixed !== undefined) {
      body.temperature = tempPolicy.fixed;
    }
    /* else: OMITTED. A model that has retired the parameter rejects every
       value, so there is nothing safe to send — the field must not appear at
       all. This is the last gate before the wire and it asks the registry
       itself rather than trusting the caller, because one temperature reaching
       a 5-series model costs the entire request. */
    if (opts.mcpServers?.length) {
      body.mcp_servers = opts.mcpServers.map(({ allowed_tools: _allowed, ...server }) => server);
      body.tools = [...(body.tools as Array<Record<string, unknown>> ?? []), ...opts.mcpServers.map(server => ({ type: 'mcp_toolset', mcp_server_name: server.name, default_config: { enabled: !Array.isArray(server.allowed_tools), ...(opts.toolSearch ? { defer_loading: true } : {}) }, ...(Array.isArray(server.allowed_tools) ? { configs: Object.fromEntries(server.allowed_tools.map(name => [String(name), { enabled: true }])) } : {}) }))];
    }

    if (!verifiedAdaptiveDefault || body.tools) body.tools = stableToolDefinitions(body.tools as Array<Record<string, unknown>> ?? []);
    const headers: Record<string, string> = {
      'content-type': 'application/json',
      'x-api-key': apiKey,
      'anthropic-version': ANTHROPIC_VERSION,
    };
    const betas: string[] = [];
    const fast = claudeFastModeRequest(opts.model, opts.speed);
    if (fast) {
      Object.assign(body, fast.body);
      if (fast.betaHeader) betas.push(fast.betaHeader);
    }
    if (opts.mcpServers?.length) betas.push('mcp-client-2025-11-20');

    if (betas.length) headers['anthropic-beta'] = betas.join(',');

    /* v6.8.3.2 Gate C1 — explicit prompt cache, ONLY under optimizer "apply" and only when the exact model's published
       read/write rates pay back for the reuse this round can honestly expect (tool loop / continuing conversation).
       Off/advisory/any doubt → the identical body. Admission already bounds input at the cache-write rate. */
    /* v6.8.7.5 Gate 7 corrective 2 — cause of "cachedInputTokens 0" on a Hub Lead's follow-up calls: markers were added only
       under optimizer "apply", and the setting defaults to "advisory", so every tool continuation resent the whole
       conversation at the full input price. A Hub turn that offers tools is a tool loop by construction (each
       continuation resends the same prefix), so on the Hub surface the markers are placed unless the optimizer is "off".
       Other surfaces keep the setting exactly.
       Second cause, same evidence: the Lead was claude-sonnet-5, which is priced from the table with no exact cache rates,
       so the planner answered "rates are not published" and marked nothing even under "apply". On the Hub surface it is
       given the multiples this file already settles that model's cache usage with. */
    /* v6.8.8.13 s2 (C3): and so is a chat. Its next message resends all of it, so the write (1.25× input) is paid back by the
       first follow-up within five minutes (0.1× or less). */
    const optimizer = getEconomicsOptimization(), chat = !!opts.cacheConversation && opts.trace?.surface !== 'hub';
    const onByDefault = optimizer !== 'off' && (chat || (opts.trace?.surface === 'hub' && (round > 0 || roundTools.length > 0)));
    const cachePlan = planAnthropicCache({ model: opts.model, body, mode: onByDefault ? 'apply' : optimizer,
      ...(onByDefault && opts.model in CLAUDE_PRICING ? { settlement: { readMultiple: claudeCacheReadMultiplier(opts.model), writeMultiple: CLAUDE_CACHE_WRITE_5M_MULTIPLIER } } : {}),
      expectedReuses: round > 0 || (chat ? steady.system : roundTools.length > 0 || convo.length >= 3) ? 1 : 0, history: round > 0 || !chat ? 'newest' : !steady.history ? 'none' : opts.lastMessageChanges ? 'before-newest' : 'newest', fast: opts.speed === 'fast' });
    if (opts.capIsDefault) { const cap = fittedCap(opts.model, cachePlan.body, opts.trace?.budget); if (cap !== body.max_tokens) { body.max_tokens = cap; cachePlan.body = { ...cachePlan.body, max_tokens: cap }; } }
    const wireBody = cachePlan.body, sentCap = Number(wireBody.max_tokens);
    let attempt = 0;
    const endpoint = `${ANTHROPIC_API_BASE}/v1/messages`;
    const fastRate = fast ? canonicalTextRates('anthropic', opts.model, 0, { fast: true })?.rates : null;
    const rate: [number, number] | null = fastRate ? [fastRate.input, fastRate.output] : rateOrNull('anthropic', opts.model);
    const textEstimate = verifiedAdaptiveDefault ? boundedTextRequestUsd('anthropic', opts.model, wireBody) : estimateTextRequestUsd({
      inputChars: JSON.stringify(wireBody).length, maxOutputTokens: sentCap, rate,
    });
    // Anthropic web search is billed in addition to tokens. max_uses gives us a
    // real upper bound, so include it in hard-ceiling reservations rather than
    // allowing a server tool to spend outside the Broker.
    const webSearchMaxUses = opts.webSearch ? Math.max(1, Math.min(20, opts.webSearchMaxUses ?? 5)) : 0;
    const estimate = textEstimate == null ? null : textEstimate + (verifiedAdaptiveDefault?0:serviceCost('anthropic.web_search', webSearchMaxUses)!);
    const res = await fetchWithGatewayRetry(
      () => {
        attempt += 1;
        return inferenceFetch({
          actionId: opts.trace!.actionId!, parentId: opts.trace?.parentId,
          surface: opts.trace?.surface ?? 'anthropic', provider: 'anthropic', model: opts.model, endpoint,
          kind: attempt > 1 ? 'retry' : (round > 0 || pauses > 0 ? 'tool-continuation' : (opts.trace?.kind ?? 'initial')),
          attempt, budget: opts.trace?.budget, estimatedCostUsd: estimate,
          requestedTranscriptMode: opts.trace?.requestedTranscriptMode, finalMessageCount: convo.length,
          context: chatContextManifest({
            systemPrompt: system, messages: convo as Array<{ role?: string; content?: unknown }>,
            tools: roundTools, mcpServers: opts.mcpServers, extra: opts.trace?.contextExtra,
          }),
          note: `Claude transport round ${round + 1}/${maxRounds}${cachePlan.apply ? ` · ${cachePlan.reason}` : ''}`,
          ...(cachePlan.apply ? { processingMode: 'standard · explicit-cache 5m', cacheDecision: cachePlan.reason } : {}),
        }, endpoint, { method: 'POST', headers, body: JSON.stringify(wireBody), signal });
      },
      {
        signal,
        onRetry: ({ status, error }) => {
          console.warn('[claude] transient gateway — retrying once', status ?? error);
          onSearching(true, 'retry');
        },
      },
    );

    if (!res.ok || !res.body) {
      // Body read ONCE as text then parsed from it — a Response drains on first
      // read, so json() then text() finds nothing (the v5.0.7 Gemini lesson).
      const raw = await res.text().catch(() => '');
      const transient = res.status === 502 || res.status === 504;
      let msg = transient
        ? proxyDropFinal('Claude', res.status)
        : `Claude ${res.status}`;
      if (transient && !raw) {
        throw new Error(msg);
      }
      try {
        const j = JSON.parse(raw);
        if (j?.error?.message && !transient) msg = j.error.message;
        else if (raw && !transient) msg = `${msg}: ${raw.slice(0, 200)}`;
      } catch {
        if (raw && !transient) msg = `${msg}: ${raw.slice(0, 200)}`;
      }
      if (transient) {
        console.warn('[claude] 502 after retry', raw.slice(0, 200));
      }
      throw new Error(msg);
    }

    const leftOut = round === 0 ? withheldToolNotice('anthropic', withheldTools(res), opts) : undefined;
    if (leftOut) opts.onToolEvent?.({ id: `withheld-${opts.trace!.actionId}`, tool: 'function_call', title: leftOut, status: 'unavailable' });
    const reader = res.body.getReader();
    const decoder = new TextDecoder();
    let buffer = '';
    let searching = false;
    let stopReason = '';
    let streamedChars = 0, ended = false, streamError = '';
    /* Ended inside this request: Claude counts the input at the start and the output only at the end. What it counted is priced;
       the rest is named as unresolved, with an estimate from what had arrived, never called free. */
    reading.now = { res, soFar: () => {
      const input = roundInputTokens + roundCacheRead + roundCacheCreation;
      const priced = (out: number) => claudeCost(opts.model, input, out, roundSawCacheFields ? { cacheRead: roundCacheRead, cacheCreation: roundCacheCreation - roundCacheCreation1h, cacheCreation1h: roundCacheCreation1h, speed: ranFast() } : { speed: ranFast() });
      const tokens = { ...(roundInputObserved ? { inputTokens: input, cachedInputTokens: roundCacheRead, cacheWriteTokens: roundCacheCreation - roundCacheCreation1h, cacheWrite1hTokens: roundCacheCreation1h } : {}), ...(roundOutputObserved ? { outputTokens: roundOutput } : {}) };
      const whole = roundInputObserved && roundOutputObserved && !opts.webSearch && !opts.codeInterpreter ? priced(roundOutput) : null;
      if (whole && !whole.unknown) return { ...tokens, usd: whole.cost, confidence: 'derived', source: 'Stopped after Claude had reported its usage × verified LocAI rate' };
      const known = roundInputObserved ? priced(roundOutputObserved ? roundOutput : 0) : null, likely = roundInputObserved ? priced(roundOutputObserved ? roundOutput : Math.ceil(streamedChars / 4)) : null;
      return { ...tokens, confidence: 'unknown', ...(likely && !likely.unknown ? { estimatedUsd: likely.cost } : {}),
        source: known ? 'Stopped before Claude reported the whole turn: what it had counted is priced, the rest is unresolved' : 'Stopped before Claude reported any usage: unresolved',
        billing: { pricingConfidence: 'unknown', reconciliationStatus: 'partial', ...(known && !known.unknown ? { knownSubtotalUsd: known.cost, modelUsd: known.cost } : {}) } };
    } };
    /** Assistant blocks for this round, rebuilt so they can be echoed back. */
    const blocks: Array<Record<string, unknown>> = [];
    /* ── v5.2.2 · ONE CURSOR, NOT THREE ACCUMULATORS ───────────────────────
       Through v5.2.1 this loop tracked text in `textAcc` and tools in
       `toolJson`/`toolIdx`, and pushed a block on `content_block_stop` by
       guessing from which accumulator was non-empty. That worked while a turn
       held only text and tool_use. It cannot express a THINKING block, and it
       loses block ORDER the moment two kinds interleave — which is precisely
       the case this build had to support. One cursor, closed on
       `content_block_stop`, keeps the round's blocks in the order the API sent
       them, which is the order it demands them back. */
    /* Held on an object rather than in a `let`: TypeScript does not track an
       assignment made inside a closure, so a bare `let cur` narrows to `null`
       for the rest of the function and every read after `openBlock` is a type
       error. A property is re-widened at each call boundary, which is both
       correct here and honest about the fact that these two helpers mutate it. */
    const acc: { cur: CurBlock | null } = { cur: null };
    const openBlock = (type: string, id?: string, name?: string) => {
      acc.cur = { type, text: '', json: '', thinking: '', signature: '', data: '', id, name };
    };
    const closeBlock = () => {
      const c = acc.cur;
      if (!c) return;
      acc.cur = null;
      if (c.type === 'text') {
        if (c.text) blocks.push({ type: 'text', text: c.text, ...(c.citations?.length ? { citations: c.citations } : {}) });
      } else if (c.type === 'tool_use') {
        let input: unknown = {};
        if (c.json) { try { input = JSON.parse(c.json); } catch { input = {}; } }
        blocks.push({ type: 'tool_use', id: c.id, name: c.name, input, ...(c.toolset ? { toolset_name: c.toolset } : {}) });
      } else if (c.raw) {
        if (c.type.endsWith('tool_use') && c.json) { try { c.raw.input = JSON.parse(c.json); } catch { /* cut off inside its arguments */ } }
        blocks.push(c.raw);
      } else if (c.type === 'thinking') {
        /* ⚠️ THE SIGNATURE IS THE POINT. Anthropic signs each thinking block
           and verifies it when the block is echoed back; a thinking block
           returned without its signature is rejected, and one DROPPED breaks
           the chain of reasoning the model built before it called the tool.
           v5.2.1 dropped every one of them, so a Claude turn that used a tool
           re-derived its thinking from scratch on the next round and paid for
           it twice. An unsigned block is not sent — better one round without
           its scratchpad than a 400 that loses the whole turn. */
        /* v6.7 §13.6(6) — keep the block whenever it is SIGNED, even with empty text. Sonnet 5.5 returns thinking with display "omitted"
           (empty text + signature), and those blocks must be replayed unchanged in a tool loop; dropping them for having no text loses the chain. */
        if (c.signature) {
          blocks.push({ type: 'thinking', thinking: c.thinking ?? '', signature: c.signature });
        }
      } else if (c.type === 'redacted_thinking') {
        if (c.data) blocks.push({ type: 'redacted_thinking', data: c.data });
      }
    };
    const hostedTools = new Map<string,string>();
    let roundOutput = 0;

    while (true) {
      const { done, value } = await readWithWatchdog(reader);   // v6.1.1 — a silent stream closes the turn instead of hanging it
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split('\n');
      buffer = lines.pop() ?? '';

      for (const line of lines) {
        if (!line.startsWith('data:')) continue;
        const payload = line.slice(5).trim();
        if (!payload || payload === '[DONE]') continue;
        let evt: {
          type?: string; index?: number;
          delta?: {
            type?: string; text?: string; partial_json?: string; stop_reason?: string;
            thinking?: string; signature?: string;
          };
          content_block?: { type?: string; name?: string; id?: string; input?: unknown; data?: string; tool_use_id?: string; content?: unknown; is_error?: boolean };
          message?: { usage?: {
            speed?: string;
            input_tokens?: number; output_tokens?: number;
            cache_read_input_tokens?: number;
            cache_creation_input_tokens?: number;
            cache_creation?: { ephemeral_5m_input_tokens?: number; ephemeral_1h_input_tokens?: number };
            server_tool_use?: { web_search_requests?: number; web_fetch_requests?: number; code_execution_requests?: number };
          } };
          usage?: {
            speed?: string;
            input_tokens?: number; output_tokens?: number;
            cache_read_input_tokens?: number;
            cache_creation_input_tokens?: number;
            server_tool_use?: { web_search_requests?: number; web_fetch_requests?: number; code_execution_requests?: number };
          };
        };
        try { evt = JSON.parse(payload); } catch { continue; }

        switch (evt.type) {
          case 'message_start':
            container = (evt.message as { container?: { id?: string } | null } | undefined)?.container?.id ?? container;
            const haikuSplit = evt.message?.usage?.cache_creation;
            const haikuCreationReported = evt.message?.usage?.cache_creation_input_tokens ?? (verifiedAdaptiveDefault ? (haikuSplit?.ephemeral_5m_input_tokens ?? 0) + (haikuSplit?.ephemeral_1h_input_tokens ?? 0) : 0);
            reportedSpeed = evt.message?.usage?.speed ?? reportedSpeed;
            // Input usage arrives here and only here. ACCUMULATED across rounds:
            // every round is a separate billed request, and reporting only the
            // last would under-count a tool-using turn.
            roundInputTokens += evt.message?.usage?.input_tokens ?? 0;
            roundInputObserved = Number.isInteger(evt.message?.usage?.input_tokens) && (evt.message!.usage!.input_tokens! >= 0);
            if (verifiedAdaptiveDefault) {
              const split = evt.message?.usage?.cache_creation;
              roundCacheCreation1h = split?.ephemeral_1h_input_tokens ?? 0;
              const total = haikuCreationReported;
              if (total > 0 || split) roundCacheTtlKnown = !!split && Number.isInteger(split.ephemeral_5m_input_tokens ?? 0) && Number.isInteger(split.ephemeral_1h_input_tokens ?? 0) && (split.ephemeral_5m_input_tokens ?? 0) >= 0 && roundCacheCreation1h >= 0 && (split.ephemeral_5m_input_tokens ?? 0) + roundCacheCreation1h === total;
              for (const key of ['cache_read_input_tokens', 'cache_creation_input_tokens'] as const) { const u = evt.message?.usage; if (u && key in u && (!Number.isInteger(u[key]) || u[key]! < 0)) roundCacheTtlKnown = false; }
            }
            if (typeof evt.message?.usage?.server_tool_use?.web_search_requests === 'number') {
              const count=evt.message.usage.server_tool_use.web_search_requests;
              if(verifiedAdaptiveDefault&&(!Number.isInteger(count)||count<0))searchUsageInvalid=true;
              else{searchUsageObserved=true;roundWebSearchRequests=Math.max(roundWebSearchRequests,count);}
            }
            if (typeof evt.message?.usage?.cache_read_input_tokens === 'number'
              || typeof evt.message?.usage?.cache_creation_input_tokens === 'number' || (verifiedAdaptiveDefault && !!haikuSplit)) {
              roundSawCacheFields = true;
              roundCacheRead += evt.message?.usage?.cache_read_input_tokens ?? 0;
              roundCacheCreation += haikuCreationReported;
            }
            break;
          case 'content_block_start':
            closeBlock();
            const block = evt.content_block;
            if (block?.type === 'server_tool_use' && block.id) hostedTools.set(block.id, block.name ?? 'Hosted tool');
            if (block?.type?.endsWith('_tool_result')) {
              const toolName = hostedTools.get(block.tool_use_id ?? '') ?? block.type.replace(/_tool_result$/, '');
              if (toolName === 'web_search') observedSearchResult = true;
              const output = typeof block.content === 'string' ? block.content : JSON.stringify(block.content ?? block);
              const links = [...output.matchAll(/https?:\/\/[^\s"<>]+/g)].map(m => m[0]);
              const failed = !!block.is_error || /"type":"[^" ]*error"/.test(output);
              opts.onToolEvent?.({id:block.tool_use_id ?? `anthropic-${round}-${blocks.length}`,tool:/web_search|web_fetch/.test(toolName)?'web_search':/code|bash/.test(toolName)?'code_interpreter':'function_call',title:!failed && toolName==='web_search' && !links.length?'Search executed · no citations returned':toolName,status:failed?'failed':'executed',output,...(links.length?{links:[...new Set(links)]}:{})});
            }
            if (evt.content_block?.type === 'server_tool_use') {
              searching = true;
              onSearching(true, evt.content_block?.name || 'web search');
            }
            /* v6.8.8.13 s2 (Gate B): what Anthropic's own tools were asked and returned is part of the turn: kept as sent, for every model.
               Only Haiku 5.5's was; another model that read a page and then used an app tool was asked to go on without the page. */
            if (block && (block.type === 'server_tool_use' || block.type === 'mcp_tool_use' || block.type?.endsWith('_tool_result'))) {
              openBlock(block.type!,block.id,block.name);if(acc.cur)acc.cur.raw={...block};
            } else if (evt.content_block?.type === 'tool_use') {
              openBlock('tool_use', evt.content_block.id, evt.content_block.name);
              const ts = (evt.content_block as { toolset_name?: unknown }).toolset_name;
              if (acc.cur && typeof ts === 'string' && ts) acc.cur.toolset = ts;   // s4 (B3)
            } else if (evt.content_block?.type === 'text') {
              openBlock('text');
            } else if (evt.content_block?.type === 'thinking') {
              openBlock('thinking');
            } else if (evt.content_block?.type === 'redacted_thinking') {
              openBlock('redacted_thinking');
              if (acc.cur && typeof evt.content_block.data === 'string') {
                acc.cur.data = evt.content_block.data;
              }
            }
            break;
          case 'content_block_delta':
            if (evt.delta?.type === 'text_delta' && evt.delta.text) {
              if (searching) { searching = false; onSearching(false); }
              sawText = true;
              streamedChars += evt.delta.text.length;
              if (acc.cur?.type === 'text') acc.cur.text += evt.delta.text;
              onChunk(evt.delta.text);
            }
            // Tool arguments stream as JSON fragments, exactly like OpenAI's.
            if (evt.delta?.type === 'input_json_delta' && evt.delta.partial_json && acc.cur) {
              acc.cur.json += evt.delta.partial_json;
            }
            // `thinking_delta` is deliberately NOT streamed into the transcript:
            // it is the model's scratchpad, billed as output, and showing it
            // inline would read as the answer. It IS kept, because the block
            // has to be echoed back on the next tool round (see closeBlock).
            if (evt.delta?.type === 'thinking_delta' && evt.delta.thinking && acc.cur) {
              acc.cur.thinking += evt.delta.thinking;
              streamedChars += evt.delta.thinking.length;
              try { opts.onThinking?.(evt.delta.thinking); } catch { /* a viewer never breaks the stream */ }   // A3
            }
            // A cited sentence goes back with its citations: what precedes a signed thinking block may not change.
            if (evt.delta?.type === 'citations_delta' && acc.cur) (acc.cur.citations ??= []).push((evt.delta as { citation?: unknown }).citation);
            if (evt.delta?.type === 'signature_delta' && evt.delta.signature && acc.cur) {
              acc.cur.signature += evt.delta.signature;
            }
            break;
          case 'content_block_stop':
            closeBlock();
            break;
          case 'message_delta':
            /* Output usage here is cumulative FOR THIS ROUND and final, so it
               is ASSIGNED to the round and added to the running total when the
               round closes. Adding it here would double-count if Anthropic ever
               emitted a second message_delta. */
            if (typeof evt.usage?.output_tokens === 'number') { roundOutput = evt.usage.output_tokens; roundOutputObserved = Number.isInteger(roundOutput) && roundOutput >= 0; }
            /* v6.8.8.13 s2 (C3): the counts here are running totals too. A turn that searches or reads a page reads what it found, and only
               this event says how much: priced on the opening count, it was booked at about half its bill. */
            if (typeof evt.usage?.input_tokens === 'number') { roundInputTokens = evt.usage.input_tokens; roundInputObserved = Number.isInteger(roundInputTokens) && roundInputTokens >= 0; }
            if (typeof evt.usage?.cache_read_input_tokens === 'number') { roundCacheRead = evt.usage.cache_read_input_tokens; roundSawCacheFields = true; }
            if (typeof evt.usage?.cache_creation_input_tokens === 'number' && evt.usage.cache_creation_input_tokens !== roundCacheCreation) { roundCacheCreation = evt.usage.cache_creation_input_tokens; roundSawCacheFields = true; }   // LocAI only ever writes for five minutes (cacheWire.ts)
            if (typeof evt.usage?.server_tool_use?.web_search_requests === 'number') {
              const count=evt.usage.server_tool_use.web_search_requests;
              if(verifiedAdaptiveDefault&&(!Number.isInteger(count)||count<0))searchUsageInvalid=true;
              else{searchUsageObserved=true;roundWebSearchRequests=Math.max(roundWebSearchRequests,count);}
            }
            reportedSpeed = evt.usage?.speed ?? reportedSpeed;
            container = (evt.delta as { container?: { id?: string } | null } | undefined)?.container?.id ?? container;
            if (evt.delta?.stop_reason) {
              stopReason = evt.delta.stop_reason;
              lastStopReason = stopReason; lastCap = sentCap;
            }
            break;
          case 'message_stop':
            ended = true;
            break;
          case 'error':
            streamError = (evt as { error?: { message?: string } }).error?.message ?? 'Claude reported an error';
            break;
          default:
            break;
        }
      }
      if (streamError) break;
    }
    /* v6.8.8.13 s2 (C2): a reply that broke off is not a finished one. Anthropic says so in an `error` event, or the connection just
       closes; both ended here as a complete answer whose unreported output cost $0. */
    if (streamError) { try { await reader.cancel(); } catch { /* already gone */ } throw new Error(`Claude stopped before the reply ended: ${streamError}`); }
    if (!ended && !stopReason) throw new Error('The connection to Claude closed before the reply ended.');

    if (searching) onSearching(false);
    closeBlock();
    outputTokens += roundOutput;
    // §13.6(7): the stop reasons introduced with Sonnet 5.5 are stated, never swallowed into an empty reply.
    if (stopReason === 'refusal') onChunk('\n\n_[Claude declined this request (stop reason: refusal).]_');
    else if (stopReason === 'model_context_window_exceeded') onChunk('\n\n_[This conversation no longer fits the model’s context window (stop reason: model_context_window_exceeded). Start a new chat or trim the history.]_');
    /* v6.8.8.13 s2 (C3): Anthropic's `input_tokens` leaves out what was read from or written to the cache, and claudeCost takes the
       whole prompt. Only Haiku 5.5 was given the whole: every other model's new input was priced at nothing on a cached turn. */
    const totalPromptTokens = roundInputTokens + roundCacheRead + roundCacheCreation;
    inputTokens += totalPromptTokens;
    const roundCost = verifiedAdaptiveDefault && (!roundInputObserved || !roundOutputObserved || !roundCacheTtlKnown)
      ? { cost: 0, estimated: true, unknown: true as const }
      : claudeCost(opts.model, totalPromptTokens, roundOutput, roundSawCacheFields
        ? { cacheRead: roundCacheRead, cacheCreation: verifiedAdaptiveDefault ? roundCacheCreation - roundCacheCreation1h : roundCacheCreation, ...(verifiedAdaptiveDefault ? { cacheCreation1h: roundCacheCreation1h } : {}), speed: ranFast() } : { speed: ranFast() });
    if (roundWebSearchRequests > 0 && !observedSearchResult) opts.onToolEvent?.({id:`anthropic-search-${crypto.randomUUID()}`,tool:'web_search',status:'executed',title:'Search executed · no citations returned'});
    webSearchRequests += roundWebSearchRequests;
    const webSearchUsd = serviceCost('anthropic.web_search', roundWebSearchRequests)!; // $10 / 1,000 successful searches
    const roundUsd = roundCost.cost + webSearchUsd;
    turnCost += roundUsd; turnEstimated ||= roundCost.estimated; turnUnknown ||= !!roundCost.unknown;
    const runtimeUnresolved=verifiedAdaptiveDefault && !!opts.codeInterpreter && !(opts.webSearch||opts.urlContext);
    const searchUnresolved=verifiedAdaptiveDefault&&!!opts.webSearch&&(searchUsageInvalid||!searchUsageObserved);
    const aggregateUnknown=!!roundCost.unknown||runtimeUnresolved||searchUnresolved;
    const receipt: UsageReceipt = {
      inputTokens: roundInputTokens + roundCacheRead + roundCacheCreation, cachedInputTokens: roundCacheRead, cacheWriteTokens: roundCacheCreation, outputTokens: roundOutput,
      ...(verifiedAdaptiveDefault ? { cacheWriteTokens: roundCacheCreation - roundCacheCreation1h, cacheWrite1hTokens: roundCacheCreation1h } : {}),
      ...(claudeFastModeRequest(opts.model, opts.speed) ? { serviceTier: ranFast() ?? 'standard' } : {}),
      serviceUnits: roundWebSearchRequests ? { web_search_requests: roundWebSearchRequests } : undefined,
      usd: aggregateUnknown ? undefined : roundUsd, confidence: aggregateUnknown ? 'unknown' : roundCost.estimated ? 'estimated' : 'derived',
      source: searchUnresolved ? 'Provider search usage count missing/invalid; known token subtotal retained, aggregate fee unknown.' : runtimeUnresolved ? 'Standalone code runtime usage/allowance unverified; known token/search subtotal retained, aggregate cost unknown.' : roundCost.unknown
        ? (verifiedAdaptiveDefault ? 'Haiku 5.5 provider usage or cache TTL breakdown missing/invalid; billed amount stays unknown.' : `No exact published rate for "${opts.model}" — cost left unknown rather than billed as another Claude model.`)
        : roundCost.estimated
        ? 'Anthropic usage × fallback/uncertain cache pricing + reported server tool use'
        : 'Anthropic usage × verified LocAI rate + reported server tool use',
      billing: {...(aggregateUnknown?{knownSubtotalUsd:roundUsd,reconciliationStatus:'partial' as const}:{}),...(verifiedAdaptiveDefault && !roundCost.unknown ? {longContextTier: totalPromptTokens > defaultContract!.pricing.longContext!.aboveInputTokens ? 'long-context' as const : 'standard' as const} : {}),modelUsd:roundCost.unknown ? undefined : roundCost.cost,toolUsd:webSearchUsd,runtimeUsd:opts.codeInterpreter && (verifiedAdaptiveDefault?(opts.webSearch||opts.urlContext):(opts.webSearch&&opts.urlContext)) ? 0 : undefined,pricingConfidence:aggregateUnknown?'unknown':opts.codeInterpreter && !(verifiedAdaptiveDefault?(opts.webSearch||opts.urlContext):(opts.webSearch&&opts.urlContext)) ? 'unknown' : roundCost.unknown ? 'unknown' : roundCost.estimated ? 'estimated' : 'derived',services:[{authorityId:'anthropic.web_search',quantity:roundWebSearchRequests,usd:webSearchUsd,effectiveDate:'2026-10-01'},...(opts.codeInterpreter ? [{authorityId:'anthropic.code',quantity:0,usd:(verifiedAdaptiveDefault?(opts.webSearch||opts.urlContext):(opts.webSearch&&opts.urlContext)) ? 0 : null,effectiveDate:'2026-10-01'}] : [])]},
      pricingAsOf: defaultContract?.reviewInput ? defaultContract.verifiedOn : '2026-09-08', estimatedUsd: roundCost.unknown && verifiedAdaptiveDefault ? estimate ?? undefined : roundCost.estimated && !roundCost.unknown ? roundUsd : undefined,
    };
    receipts.push(receipt);
    reading.now = null;
    settleInferenceResponse(res, receipt, { note: `Claude round ${round + 1}${roundWebSearchRequests ? ` · ${roundWebSearchRequests} web search${roundWebSearchRequests === 1 ? '' : 'es'}` : ''}` });

    /* A long search or code run pauses the turn; sent back as it stands, it goes on (it used to end here, without a word). It is no tool
       round of LocAI's, so it is not counted as one. */
    if (stopReason === 'pause_turn') {
      if (blocks.length && pauses < MAX_PAUSES) { pauses++; convo.push({ role: 'assistant', content: blocks }); round--; continue; }
      onChunk(`${sawText ? '\n\n' : ''}_[Claude paused a long search or code run, and LocAI stopped waiting for it. Say “Continue” to go on.]_`); sawText = true;
      break;
    }
    const requests = blocks.filter(b => b.type === 'tool_use');
    if (stopReason !== 'tool_use' || !requests.length || (!opts.onClientTool && !opts.onToolset)) break;
    if (lastRound) {   // no request is left to carry an answer back, so nothing is run
      // This round used to withhold definitions to coerce prose. Definitions
      // must stay unchanged for signed replay, but the same execution ceiling
      // still applies: do not execute or dispatch another continuation.
      const notice = 'Tool-round limit reached. No further client tools were executed.';
      for (const r of requests) opts.onToolEvent?.({ id: String(r.id), tool: 'function_call', title: String(r.name), status: 'failed', output: notice });
      onChunk(`\n\n${notice}`);
      sawText = true;
      break;
    }
    /* The work log's only hook into the transport. Reporting the round — its
       number and the tools it asked for — is what makes CHAINING visible as
       something the model did rather than as latency. Never the transcript:
       C4.4 keeps tool narration out of message content. */
    opts.onRound?.({ round: round + 1, tools: requests.map(r => String(r.name)) });

    // Echo the assistant turn back verbatim — Anthropic requires the tool_use
    // blocks it sent, unchanged, before it will accept their results.
    convo.push({ role: 'assistant', content: blocks });

    const results: Array<Record<string, unknown>> = [];
    /* v6.8.8.10 s4 (B3): toolset calls run as one ordered batch through onToolset; every call gets its result, with its
       toolset_name echoed (Anthropic rejects the next request otherwise). */
    const toolsetCalls = requests.filter(r => typeof r.toolset_name === 'string' && r.toolset_name);
    const toolsetOut = new Map<string, { content: string | Array<Record<string, unknown>>; isError?: boolean }>();
    if (toolsetCalls.length) {
      let outs: Array<{ content: string | Array<Record<string, unknown>>; isError?: boolean }> = [];
      /* v6.8.8.13 s2 (Gate B): "Computer use" and "Browser use" in a chat or a project have no executor of their own; each action is
         a card he answers, through the surface's ordinary tool handler. Cause of the dead switch: only an executor was asked, so
         every action came back as "this toolset is not run here" and no card was ever shown. */
      if (!opts.onToolset && opts.onClientTool) for (const r of toolsetCalls) {
        if (outs.some(o => o.isError)) break;
        try {
          // Asked for as "computer" or "browser", with the action inside, so every action of either set has its card.
          const out = await opts.onClientTool(/browser/i.test(String(r.toolset_name)) ? 'browser' : 'computer', { action: r.name, ...((r.input as Record<string, unknown>) ?? {}) }), shot = /^data:([^;]+);base64,(.+)$/.exec(out);
          outs.push({ content: shot ? [{ type: 'image', source: { type: 'base64', media_type: shot[1], data: shot[2] } }] : out });
        } catch (e) { outs.push({ content: `Error: ${e instanceof Error ? e.message : String(e)}`, isError: true }); }
      }
      else try { outs = opts.onToolset ? await opts.onToolset(toolsetCalls.map(r => ({ id: String(r.id), name: String(r.name), toolset: String(r.toolset_name), input: (r.input as Record<string, unknown>) ?? {} }))) : []; }
      catch (e) { outs = toolsetCalls.map((_, i) => ({ content: i ? 'Not executed: an earlier action in this turn failed.' : `Error: ${e instanceof Error ? e.message : String(e)}`, isError: true })); }
      toolsetCalls.forEach((r, i) => toolsetOut.set(String(r.id), outs[i] ?? { content: opts.onToolset || opts.onClientTool ? 'Not executed: an earlier action in this turn failed.' : 'Error: this toolset is not run here.', isError: true }));
    }
    for (const r of requests) {
      const ts = toolsetOut.get(String(r.id));
      if (ts) {
        opts.onToolEvent?.({ id: String(r.id), tool: 'function_call', title: String(r.name), status: ts.isError ? 'failed' : 'executed', output: typeof ts.content === 'string' ? ts.content : '[result with a picture]' });
        results.push({ type: 'tool_result', tool_use_id: r.id, toolset_name: r.toolset_name, content: ts.content, ...(ts.isError ? { is_error: true } : {}) });
        continue;
      }
      if (!opts.onClientTool) { results.push({ type: 'tool_result', tool_use_id: r.id, content: 'Error: no handler for this tool here.', is_error: true }); continue; }
      let out: string;
      let isError = false;
      try {
        out = await opts.onClientTool(String(r.name), (r.input as Record<string, unknown>) ?? {});
      } catch (e) {
        // A refused or failed tool is REPORTED to the model, not thrown: it can
        // then say what it could not do. Throwing here would lose the turn and
        // the tokens already spent on it.
        out = e instanceof Error ? e.message : String(e);
        isError = true;
      }
      opts.onToolEvent?.({id:String(r.id),tool:'function_call',title:String(r.name),status:isError?'failed':'executed',output:out});
      results.push({ type: 'tool_result', tool_use_id: r.id, content: out, ...(isError ? { is_error: true } : {}) });
    }
    convo.push({ role: 'user', content: results });
  }
  } catch (error) {
    if (reading.now) {
      const receipt = reading.now.soFar();
      settleInferenceResponse(reading.now.res, receipt, { status: signal?.aborted ? 'aborted' : 'unknown', note: signal?.aborted ? 'Stopped before the reply ended' : 'The reply was cut off' });
      receipts.push(receipt);
    }
    throw carryInterruptedUsage(error, receipts);
  }

  if (lastStopReason === 'max_tokens' && opts.announceOutputLimit) {
    onChunk(`${sawText ? '\n\n' : ''}${outputLimitNotice(lastCap)}`);
  } else if (!sawText) {
    onChunk(
      mode === 'adaptive' || (mode === 'budget' && thinking)
        ? `No answer came back. The turn used its ${opts.maxTokens.toLocaleString()}-token budget on thinking before writing. Raise Max tokens, or lower Effort.`
        : 'No response was returned.',
    );
  }

  if (verifiedAdaptiveDefault) {
    const receipt = (receipts.length === 1 ? receipts[0] : combineBillingReceipts(receipts)) ?? { confidence: 'unknown' as const, source: 'No completed Haiku usage receipt.' };
    // Each billed request has its own threshold. Never reprice a multi-round aggregate at a different tier.
    onDone({ inputTokens: receipt.inputTokens ?? inputTokens, outputTokens, cost: receipt.usd ?? receipt.billing?.knownSubtotalUsd ?? 0, estimated: receipt.confidence !== 'actual' && receipt.confidence !== 'derived', ...(receipt.confidence === 'unknown' ? { missing: true } : {}), receipt });
    if (lastStopReason) opts.onFinishReason?.(lastStopReason, lastCap);
    return;
  }
  onDone({ inputTokens, outputTokens, cost: turnCost, estimated: turnEstimated, ...(turnUnknown ? { missing: true } : {}), receipt: combineBillingReceipts(receipts) });
  if (lastStopReason) opts.onFinishReason?.(lastStopReason, lastCap);
}
