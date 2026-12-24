import { vaultKeyFor } from './vaultClient';
import { serviceCost } from './servicePricing';
import { selectableModels } from './hubRoster';
// ── Kimi / Moonshot (v3.8) ───────────────────────────────────────────────────
// OpenAI-compatible at https://api.moonshot.ai/v1, proxied through /kimi in dev.
// Because the request/response shape matches, sendChatMessage drives this
// provider unchanged — the same way it already drives GPT via an apiBase.
//
// What is DIFFERENT about Kimi, and why this file exists rather than a two-line
// config object:
//   • /v1/users/me/balance returns a REAL account balance. Every other provider
//     in this app can only estimate spend from a hardcoded price table. This is
//     the first ledger that does not have to guess.
//   • K3 always reasons. There is no "off" — the only lever is reasoning_effort,
//     and its scale is low | high | max, not the none/low/medium/high used by
//     Grok and GPT.
//   • Web search is documented as being updated and not recommended for
//     production. The Chat tab still offers the toggle, marked as such, so a
//     person can try it; Completions cannot carry search and thinking together.
//
// STANDING RULE: no model ID is hardcoded as truth. FALLBACK_KIMI_CHAT exists
// only so the tab renders before the user runs a catalog test; the moment
// /v1/models answers, that is the list.

import { recordRawCatalog } from './modelDiscovery';   // v6.6.6.5 Gate C — raw discovery before curation
const KEY_STORAGE = 'grok_studio_kimi_key';
export const KIMI_SPEND_KEY = 'grok_studio_kimi_spend';

/** Dev proxy prefix. See vite.config.ts — adding it required a server restart. */
export const KIMI_API_BASE = '/kimi';

export interface KimiModel {
  id: string;
  label: string;
  sublabel?: string;
}

export interface KimiCatalogResult {
  models: KimiModel[];
  ok: boolean;
  error?: string;
  /** True when the list came from /v1/models rather than the fallback */
  live: boolean;
}

export interface KimiBalance {
  fetchedAt?:number; source?:string; currency?:'USD';
  /** Spendable balance as reported by the platform, in USD */
  available: number | null;
  /** Raw payload, shown verbatim when the shape is not what we expected */
  raw: unknown;
  ok: boolean;
  error?: string;
}

// ── Key storage ──────────────────────────────────────────────────────────────

export function getKimiKey(): string {
  const kept = vaultKeyFor('kimi'); if (kept) return kept;   // v6.8.8.13 s3 (Gate B2)
  try { return localStorage.getItem(KEY_STORAGE) || ''; } catch { return ''; }
}
export function setKimiKey(key: string) {
  try { localStorage.setItem(KEY_STORAGE, key); } catch { /* private mode */ }
}
export function clearKimiKey() {
  try { localStorage.removeItem(KEY_STORAGE); } catch { /* private mode */ }
}

// ── Pricing ──────────────────────────────────────────────────────────────────
// UNVERIFIED AT TIME OF WRITING. These are published rates read from Moonshot's
// platform docs and secondary sources, not measured against a real invoice. They
// exist so the session estimate is not blank, but the Account tab labels them as
// estimates and shows the platform balance beside them as the authoritative
// number. If a model is absent here, $0 is recorded rather than a guess.
// [input $/M, output $/M]
/* ── v6.6.6.9 reissue K2 — kimi-k2.7-code-highspeed ────────────────────────────
   Builder verification 2026-09-27 against the OFFICIAL Kimi pricing row
   (platform.kimi.com/docs/pricing/chat): ¥2.60 cache-hit / ¥13.00 input /
   ¥54.00 output per MTok — exactly 2× kimi-k2.7-code (¥1.30 / ¥6.50 / ¥27.00).
   USD values $0.38 / $1.90 / $8.00 were VERIFIED by the owner in the official Moonshot
   API console on 2026-09-28 (v6.6.6.9 final recovery E3) — consistent with the exact 2×
   relation to kimi-k2.7-code ($0.19 / $0.95 / $4.00). */
export const KIMI_HIGHSPEED_PRICING = {
  model: 'kimi-k2.7-code-highspeed', input: 1.90, cachedInput: 0.38, output: 8.00,
  officialRow: { currency: 'CNY', cacheHit: 2.60, input: 13.00, output: 54.00, source: 'https://platform.kimi.com/docs/pricing/chat', checkedAt: '2026-09-27' },
  usdBasis: 'official USD row — owner-verified in the Moonshot API console 2026-09-28 (CNY row verified: strict 2× of kimi-k2.7-code)',
} as const;

export const KIMI_PRICING: Record<string, [number, number]> = {
  'kimi-k3': [3.00, 15.00],
  'kimi-k2.7-code': [0.95, 4.00],
  /* v6.6.6.9 reissue K2 — ONE source row for Highspeed (was prefix-priced as K2.7 Code everywhere else). */
  'kimi-k2.7-code-highspeed': [KIMI_HIGHSPEED_PRICING.input, KIMI_HIGHSPEED_PRICING.output],
  'kimi-k2.6': [0.95, 4.00],
};

/** Published cache-hit input rates, USD / 1M tokens, verified 8 Sep 2026.
 *  Highspeed is intentionally absent until Moonshot publishes a rate we can
 *  verify; an unknown discount must not become an invented number. */
export const KIMI_CACHED_INPUT_PRICING: Record<string, number> = {
  'kimi-k3': 0.30,
  'kimi-k2.7-code': 0.19,
  'kimi-k2.7-code-highspeed': KIMI_HIGHSPEED_PRICING.cachedInput,
  'kimi-k2.6': 0.16,
};

/* v6.8.2.1 corrective-2 — K3 CACHE-WRITE rates (first-party: platform.kimi.ai "Model Inference Pricing Explanation",
   owner-supplied copy 2026-10-08). K3 bills writes of request prefixes into the context cache separately, by TTL: 5min
   $3.00 / 1h $6.00 per 1M (5min is the default when no TTL is requested; LocAI requests none). A cache HIT is billed at the
   cached-input rate only, with no extra write charge. Absent this row, a reported cache_write_tokens made the whole Kimi
   receipt "model price Unknown" (frontierUsageCost refuses an unpriced reported dimension) — the v6.8.2.1 live failure.
   Only K3 publishes these columns; K2.x rows keep cache-hit/cache-miss pricing and get no invented write rate. */
export const KIMI_CACHE_WRITE_PRICING: Record<string, { ttl5m: number; ttl1h: number }> = {
  'kimi-k3': { ttl5m: 3.00, ttl1h: 6.00 },
};
export const KIMI_CACHE_WRITE_SOURCE = { source: 'https://platform.kimi.ai/docs/pricing (Model Inference Pricing Explanation · K3 Series)', checkedAt: '2026-10-08', basis: 'owner-supplied first-party documentation copy' } as const;

/* ── v6.6.6.9 final recovery E5 — Kimi hosted-tool pricing (owner-verified official console, 2026-09-28) ──
   Billing CONDITIONS are part of the authority: a call is charged only when it
   succeeds with content. Failed / empty / no-content calls are free. */
export type KimiTool = 'web-search-basic' | 'web-search-pro' | 'url-fetch';
/** The fee for ONE call, applying Kimi's billing conditions. `unobservable` content retains unresolved per-call exposure. */
export function kimiToolCharge(tool: KimiTool, r: { httpStatus: number; searchResults?: unknown[] | 'unobservable'; markdown?: string | 'unobservable' }): { usd: number | null; billed: 'yes' | 'no' | 'unverified'; reason: string } {
  if (r.httpStatus !== 200) return { usd: 0, billed: 'no', reason: `HTTP ${r.httpStatus} — not billed` };
  const content = tool === 'url-fetch' ? r.markdown : r.searchResults;
  if (content === 'unobservable' || content == null) return { usd: null, billed: 'unverified', reason: 'HTTP 200; content unobservable — retain canonical per-call exposure; charge is unresolved' };
  const has = tool === 'url-fetch' ? typeof content === 'string' && content.trim().length > 0 : Array.isArray(content) && content.length > 0;
  return has ? { usd: serviceCost(tool === 'url-fetch' ? 'kimi.fetch' : tool === 'web-search-pro' ? 'kimi.search_pro' : 'kimi.search', 1)!, billed: 'yes', reason: 'HTTP 200 with content' } : { usd: 0, billed: 'no', reason: tool === 'url-fetch' ? 'blank markdown — not billed' : 'empty search_results — not billed' };
}

/* ── E4 — Kimi Batch API (official: 60% of standard for SUPPORTED Batch models). Highspeed is NOT listed. ── */
export const KIMI_BATCH_PRICING: Record<string, { input: number; cachedInput: number; output: number }> = {
  'kimi-k2.7-code': { input: 0.57, cachedInput: 0.114, output: 2.40 },
  'kimi-k2.6': { input: 0.57, cachedInput: 0.10, output: 2.40 },
};
export function kimiBatchPrice(model: string): { input: number; cachedInput: number; output: number } | null { return KIMI_BATCH_PRICING[model] ?? null; }

export function kimiCostFor(model: string): [number, number] | null {
  return KIMI_PRICING[model] ?? null;
}

export function kimiCachedInputRate(model: string): number | null {
  const exact = KIMI_CACHED_INPUT_PRICING[model];
  if (exact != null) return exact;
  const key = Object.keys(KIMI_CACHED_INPUT_PRICING)
    .filter(k => model.startsWith(k))
    .sort((a, b) => b.length - a.length)[0];
  return key ? KIMI_CACHED_INPUT_PRICING[key] : null;
}

// ── Fallback catalog ─────────────────────────────────────────────────────────
// Deliberately minimal. Moonshot retired kimi-k2.5 and the moonshot-v1 series
// for new users with a full sunset dated 31 August 2026, so anything older than
// K2.6 is intentionally absent — shipping a list that dies within the month is
// worse than shipping a short one.
export const FALLBACK_KIMI_CHAT: KimiModel[] = [
  { id: 'kimi-k3', label: 'Kimi K3', sublabel: 'Flagship · 1M context · always reasons · vision' },
  // v5.4.1.1 — the highspeed SKU was missing from the fallback. Same reason as
  // the Anthropic list: an unfetched catalogue should not hide a model you own.
  { id: 'kimi-k2.7-code-highspeed', label: 'Kimi K2.7 Highspeed', sublabel: 'Fast · 256k context' },
  { id: 'kimi-k2.7-code', label: 'Kimi K2.7 Code', sublabel: 'Coding · 256k context' },
  { id: 'kimi-k2.6', label: 'Kimi K2.6', sublabel: 'General · vision · 256k context' },
];

function labelFor(id: string): { label: string; sublabel: string } {
  const known = FALLBACK_KIMI_CHAT.find(m => m.id === id);
  if (known) return { label: known.label, sublabel: known.sublabel ?? '' };
  // Unknown IDs get a readable label rather than being hidden — a model we have
  // never heard of is exactly the one the user should be able to select.
  const label = id
    .replace(/^kimi-/, 'Kimi ')
    .replace(/^moonshot-/, 'Moonshot ')
    .replace(/-/g, ' ')
    .replace(/\bk(\d)/gi, (_m, d) => `K${d}`);
  return { label: label.charAt(0).toUpperCase() + label.slice(1), sublabel: id };
}

/** Chat-capable models only. Moonshot has no image or video generation endpoint,
 *  which is why this space has no Generate section at all. */
export async function fetchKimiCatalog(key: string, signal?: AbortSignal): Promise<KimiCatalogResult> {
  if (!key) {
    return { models: FALLBACK_KIMI_CHAT, ok: false, error: 'No API key saved', live: false };
  }
  try {
    const res = await fetch(`${KIMI_API_BASE}/v1/models`, {
      headers: { Authorization: `Bearer ${key}` },
      signal,
    });
    if (!res.ok) {
      const body = await res.text().catch(() => '');
      return {
        models: FALLBACK_KIMI_CHAT,
        ok: false,
        live: false,
        error: `${res.status} ${res.statusText}${body ? ` — ${body.slice(0, 200)}` : ''}`,
      };
    }
    const json = await res.json() as { data?: Array<{ id?: string }> };
    const ids = (json.data ?? []).map(m => m.id).filter((x): x is string => !!x);
    recordRawCatalog('kimi', ids);   // v6.6.6.5 Gate C
    if (!ids.length) {
      return { models: FALLBACK_KIMI_CHAT, ok: false, live: false, error: 'Catalog returned no models' };
    }
    const models = ids
      .sort((a, b) => b.localeCompare(a, undefined, { numeric: true }))
      .map(id => ({ id, ...labelFor(id) }));
    return { models: selectableModels('kimi', models, 'interact'), ok: true, live: true };
  } catch (e) {
    return {
      models: FALLBACK_KIMI_CHAT,
      ok: false,
      live: false,
      error: e instanceof Error ? e.message : String(e),
    };
  }
}

/**
 * Read the real platform balance.
 *
 * The exact response shape is NOT documented in what we had available when this
 * was written, so this probes the plausible field names and, if none match,
 * returns the raw payload for the Account tab to display verbatim. That is
 * deliberate: showing the user an unparsed number they can read is honest;
 * showing a confidently wrong $0.00 is not.
 */
export async function fetchKimiBalance(key: string, signal?: AbortSignal): Promise<KimiBalance> {
  if (!key) return { available: null, raw: null, ok: false, error: 'No API key saved' };
  try {
    const res = await fetch(`${KIMI_API_BASE}/v1/users/me/balance`, {
      headers: { Authorization: `Bearer ${key}` },
      signal,
    });
    const raw = await res.json().catch(() => null);
    if (!res.ok) {
      return { available: null, raw, ok: false, error: `${res.status} ${res.statusText}` };
    }
    const probe = (obj: unknown): number | null => {
      if (!obj || typeof obj !== 'object') return null;
      const o = obj as Record<string, unknown>;
      for (const k of ['available_balance', 'availableBalance']) {
        const v = o[k];
        if (typeof v === 'number'&&Number.isFinite(v)) return v;
        if (typeof v === 'string' && v.trim() !== '' && !Number.isNaN(Number(v))) return Number(v);
      }
      for (const k of ['data', 'result']) {
        const nested = probe(o[k]);
        if (nested != null) return nested;
      }
      return null;
    };
    const available=probe(raw);
    return {available,raw,ok:available!=null,error:available==null?'Malformed available balance payload':undefined,fetchedAt:available!=null?Date.now():undefined,source:'Kimi Platform · api.moonshot.ai',currency:'USD'};
  } catch (e) {
    return { available: null, raw: null, ok: false, error: e instanceof Error ? e.message : String(e) };
  }
}

