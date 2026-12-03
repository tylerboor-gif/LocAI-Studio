import { geminiExact } from '../data/geminiArgonContract';
import { combineBillingReceipts } from './billingReceipt';
import type { UsageReceipt } from './requestTrace';
import { stableToolDefinitions } from './promptCache';
import { selectableModels } from './hubRoster';
import { geminiImageCapabilities, geminiImageEstimate, validateVeo } from './generativeCapabilities';
import { textRequestEstimate, reservationUsd, isPreDispatchDenial, type CostEstimate, type RateSnapshot } from './costEstimate';
import { semanticTextCharacters } from './requestUsage';
import { exactTextPrice } from './exactPricing';
import { geminiSchema } from './appTools';
import { withDeadline, StreamStallError, STREAM_IDLE_MS } from './streamWatchdog';
import { inferenceFetch, settleInferenceResponse, type BudgetInput } from './inferenceBroker';
import { chatContextManifest, newActionId, type ContextManifestItem, type RequestKind } from './requestTrace';
import { settleGeminiTokens, SEARCH_USD_PER_QUERY } from './geminiSettlement';
import { resolveGeminiGeneration, type Effort, type GeminiThinkingLevel } from './modelCapabilities';
import { runGeminiInteraction } from './geminiInteractions';
import { recordRawCatalog } from './modelDiscovery';   // v6.6.6.5 Gate C — raw discovery before curation
import { GEMINI_PROXY_PREFIX } from './geminiTransport';   // v6.7 — one proxy prefix, one authority

export const GEMINI_KEY_STORAGE = 'grok-studio-gemini-key';
export const GEMINI_SPEND_KEY = 'grok-studio-gemini-spend';

export function getGeminiKey(): string | null {
  try { return localStorage.getItem(GEMINI_KEY_STORAGE); } catch { return null; }
}
export function setGeminiKey(key: string): void {
  try { localStorage.setItem(GEMINI_KEY_STORAGE, key); globalThis.dispatchEvent?.(new Event("locai:gemini-credential-changed")); } catch { /* Storage denial leaves the existing credential behavior unchanged; no fallback persistence is attempted. */ }
}
export function clearGeminiKey(): void {
  try { localStorage.removeItem(GEMINI_KEY_STORAGE); globalThis.dispatchEvent?.(new Event("locai:gemini-credential-changed")); } catch { /* Storage denial leaves the existing credential behavior unchanged; no fallback persistence is attempted. */ }
}

export interface GeminiModel {
  id: string;
  label: string;
  kind: 'chat' | 'image';
  maxRefs?: number;
  pricePerImage?: number;
  inputPricePerM?: number;
  outputPricePerM?: number;
  badge?: string;
  role?: string;
}

/** Prefer current (non-sunset) IDs. 2.5 family shuts Oct 2026 — kept only as last resort. */
export const FALLBACK_CHAT: GeminiModel[] = [
  /* v5.1.0 — 3.7 Flash launched 13 Aug 2026 and is now the newest and
     strongest Flash tier, 23 days after 3.6. Both run at introductory
     $0.75 in / $3.75 out per million THROUGH 31 DEC 2026, then double to
     $1.50 / $7.50 on 1 Jan 2027 — a dated change worth carrying in the
     comment so the price table is corrected deliberately rather than
     discovered by a surprising invoice. */
  /* v5.1.7.1 — 3.7 is NO LONGER THE DEFAULT BADGE.
     Ty's key returns 503 for `gemini-3.7-flash` on every attempt while 3.6
     answers immediately, so pointing new sessions at it means every first
     message pays three failed requests before falling back.
     `gemini-flash-latest` is the ALIAS Google resolves to whatever Flash it is
     currently serving — which is the honest answer to Ty's question about the
     list looking redundant. The versioned ids pin a specific model; the
     `-latest` ids follow Google's routing, which is exactly what you want when
     a brand-new version is capacity-constrained. */
  /* v6.7 — the PINNED current stable Flash is the default. `*-latest` are dynamic aliases Google
     re-points, so they have no exact contract, price or thinking ladder in LocAI; they stay selectable,
     labelled as aliases, and never inherit a neighbour's rules (modelCapabilities.isGeminiAlias). */
  { id: 'gemini-3.8-flash', label: 'Gemini 3.8 Flash', kind: 'chat', badge: 'DEFAULT', role: 'Current stable Flash (pinned) — agentic / software engineering; thinking levels low–high' },
  /* v6.8.7.2 D11 — Carbon (paid only) and Hydrogen (free and paid tiers); defaults unchanged. */
  { id:'gemini-4-carbon',label:'Gemini 4 Carbon',kind:'chat',badge:'PAID',role:'Frontier reasoning · Paid API only · Low/Medium/High thinking (Medium default) · output ≤65,536 · tools not offered yet' },
  { id:'gemini-4-hydrogen',label:'Gemini 4 Hydrogen',kind:'chat',role:'Reasoning · free and paid API tiers (free tier: Google may use your content) · Low/Medium/High thinking (High default) · tools not offered yet' },
  /* gemini-4-neon — exact contract in data/geminiArgonContract (GEMINI_NEON); defaults unchanged. */
  { id:'gemini-4-neon',label:'Gemini 4 Neon',kind:'chat',badge:'PAID',role:'Reasoning · thinking always on: Low/Medium/High/xhigh (High default) · context 1,048,576 · output ≤65,536 · no temperature' },
  { id:'gemini-4-argon',label:'Gemini 4 Argon',kind:'chat',badge:'PAID',role:'Frontier reasoning · Paid API only · Low/Medium/High thinking · synchronous output ≤65,536; background long decode gated' },
  { id: 'gemini-3.7-flash', label: 'Gemini 3.7 Flash', kind: 'chat', role: 'Previous Flash generation, pinned. Can be capacity-limited while it is new' },
  { id: 'gemini-3.6-flash', label: 'Gemini 3.6 Flash', kind: 'chat', badge: 'STRONG', role: 'Previous Flash generation — still current' },
  { id: 'gemini-3.5-flash', label: 'Gemini 3.5 Flash', kind: 'chat', role: 'Earlier Flash tier' },
  { id: 'gemini-3.5-flash-lite', label: 'Gemini 3.5 Flash-Lite', kind: 'chat', badge: 'FAST', role: 'Cheapest / fastest 3.5 tier' },
  { id: 'gemini-3.1-flash-lite', label: 'Gemini 3.1 Flash-Lite', kind: 'chat', badge: 'FAST', role: 'Low-cost grunt work' },
  { id: 'gemini-3.1-pro-preview', label: 'Gemini 3.1 Pro', kind: 'chat', badge: 'PRO', role: 'Flagship reasoning (preview)' },
  { id: 'gemini-flash-latest', label: 'Gemini Flash (dynamic alias)', kind: 'chat', badge: 'ALIAS', role: 'Google re-points this to whichever Flash it is serving. No fixed contract or price in LocAI — prefer a pinned model' },
  { id: 'gemini-flash-lite-latest', label: 'Gemini Flash-Lite (dynamic alias)', kind: 'chat', badge: 'ALIAS', role: 'Google re-points this to whichever Flash-Lite it is serving. No fixed contract or price in LocAI' },
];

export const FALLBACK_IMAGE: GeminiModel[] = [
  { id: 'gemini-3.1-flash-image', label: 'Nano Banana 2', kind: 'image', maxRefs: 10, pricePerImage: 0.067, badge: 'DEFAULT', role: 'Best multi-ref workhorse' },
  { id: 'gemini-3-pro-image', label: 'Nano Banana Pro', kind: 'image', maxRefs: 6, pricePerImage: 0.134, badge: 'PRO', role: 'Highest quality, better text in images' },
  { id: 'gemini-3.1-flash-lite-image', label: 'Nano Banana 2 Lite', kind: 'image', maxRefs: 14, pricePerImage: 0.0336, badge: 'FAST', role: 'Fastest / cheapest image' },
];

export type GeminiContent = {
  role: 'user' | 'model';
  parts: Array<{ text?: string; inline_data?: { mime_type: string; data: string }; inlineData?: { mimeType: string; data: string }; fileData?: { mimeType: string; fileUri: string }; file_data?: { mime_type: string; file_uri: string } }>;
};

function headers(key: string): HeadersInit {
  return { 'Content-Type': 'application/json', 'x-goog-api-key': key };
}

/**
 * ⚠️ v5.2.6 — THE KEY IS NO LONGER IN THE URL.
 *
 * It was appended as `?key=…` "because some proxies strip custom headers",
 * belt-and-braces from before this app had its own proxy. The braces cost more
 * than they held up: a URL is logged EVERYWHERE — the Vite dev server prints
 * every proxied path, browser history keeps it, an error overlay shows it — and
 * Ty's terminal screenshot of a Gemini 502 had his live API key in it, which is
 * how he came to rotate a key over a screenshot.
 *
 * `headers()` has always sent `x-goog-api-key`, and this app's own proxy
 * (vite.config.ts, `changeOrigin: true`) passes custom headers through
 * untouched. So the query parameter was never load-bearing here — only
 * leaking. Secrets belong in headers; headers do not appear in logs.
 *
 * The `key` parameter stays in the signature: every call site already passes
 * it, and removing it would be a wide edit for no gain, while keeping it means
 * a future non-proxied path can put it back in ONE place.
 */
function geminiUrl(path: string, _key?: string): string {
  return `${GEMINI_PROXY_PREFIX}${path}`;
}

export type CatalogResult = {
  chat: GeminiModel[];
  image: GeminiModel[];
  live: boolean;
  rawCount: number;
  error?: string;
};

function enrichChat(m: GeminiModel): GeminiModel {
  const id = m.id;
  if (/flash-lite-latest/.test(id)) return { ...m, badge: m.badge || 'FAST', role: m.role || 'Cheapest grunt work (alias)' };
  if (/3\.8-flash/.test(id)) return { ...m, badge: m.badge || 'NEW', role: m.role || 'Current Flash workhorse' };
  if (/3\.6-flash/.test(id)) return { ...m, badge: m.badge || 'DEFAULT', role: m.role || 'Everyday chat & code' };
  if (/3\.1-flash-lite/.test(id) || /3\.5-flash-lite/.test(id) || /flash-lite/.test(id)) {
    return { ...m, badge: m.badge || 'FAST', role: m.role || 'Cheapest / fastest' };
  }
  if (/3\.5-flash/.test(id)) return { ...m, badge: m.badge || 'STRONG', role: m.role || 'Higher-intelligence Flash' };
  if (/pro/i.test(id)) return { ...m, badge: m.badge || 'PRO', role: m.role || 'Flagship reasoning' };
  if (/2\.5/.test(id)) return { ...m, badge: m.badge || 'LEGACY', role: m.role || 'Still works; shuts Oct 2026' };
  return m;
}

function enrichImage(m: GeminiModel): GeminiModel {
  const id = m.id;
  // Prefer short product names; keep the real id for API calls (preview vs GA may both exist on a key).
  const baseLabel = (() => {
    if (/3\.1-flash-lite-image/.test(id)) return 'Nano Banana 2 Lite';
    if (/3\.1-flash-image/.test(id)) return 'Nano Banana 2';
    if (/3-pro-image/.test(id)) return 'Nano Banana Pro';
    if (/2\.5-flash-image/.test(id)) return 'Nano Banana (2.5)';
    return m.label.replace(/\s*\(.*?\)\s*/g, ' ').trim() || id;
  })();
  const preview = /-preview$/i.test(id);
  if (/3\.1-flash-lite-image/.test(id)) {
    return { ...m, label: baseLabel, badge: preview ? 'PREVIEW' : (m.badge || 'FAST'), role: 'Fastest / cheapest image', maxRefs: m.maxRefs ?? 14, pricePerImage: 0.0336 };
  }
  if (/3\.1-flash-image/.test(id)) {
    return { ...m, label: baseLabel, badge: preview ? 'PREVIEW' : (m.badge || 'DEFAULT'), role: 'Best multi-ref workhorse', maxRefs: 14, pricePerImage: 0.067 };
  }
  if (/3-pro-image/.test(id) || (/pro-image/.test(id) && /gemini/.test(id))) {
    return { ...m, label: baseLabel, badge: preview ? 'PREVIEW' : (m.badge || 'PRO'), role: 'Highest quality, better text in images', maxRefs: 14, pricePerImage: m.pricePerImage ?? 0.134 };
  }
  if (/2\.5-flash-image/.test(id)) {
    return { ...m, label: baseLabel, badge: m.badge || 'LEGACY', role: 'Still works; shuts Oct 2026', maxRefs: m.maxRefs ?? 3, pricePerImage: 0.03369 };
  }
  return { ...m, maxRefs: m.maxRefs ?? 4 };
}

export async function fetchGeminiCatalog(key: string): Promise<CatalogResult> {
  try {
    const res = await fetch(geminiUrl('/v1beta/models', key), { headers: headers(key) });
    if (!res.ok) {
      const errText = await res.text().catch(() => '');
      throw new Error(`catalog ${res.status}${errText ? `: ${errText.slice(0, 120)}` : ''}`);
    }
    const data = await res.json();
    const models: any[] = data.models || [];
    // v6.6.6.5 Gate C — RAW, before curation. v6.7 §13.2: with the facts Google returned for each id (absent stays Unknown).
    recordRawCatalog('gemini', models.flatMap(m => {
      const id = String(m?.name ?? '').replace(/^models\//, '');
      return id ? [{
        id, displayName: m?.displayName, capabilities: Array.isArray(m?.supportedGenerationMethods) ? m.supportedGenerationMethods : undefined,
        maxInputTokens: m?.inputTokenLimit, maxOutputTokens: m?.outputTokenLimit,
        raw: { ...(m?.version ? { version: String(m.version) } : {}), ...(m?.description ? { description: String(m.description) } : {}) },
      }] : [];
    }), { endpoint: '/v1beta/models' });
    const chat: GeminiModel[] = [];
    const image: GeminiModel[] = [];
    for (const m of models) {
      const name: string = (m.name || '').replace(/^models\//, '');
      const methods: string[] = m.supportedGenerationMethods || m.supported_generation_methods || [];
      if (!methods.includes('generateContent') && !methods.includes('generateImages') && !geminiExact(name)) continue; // exact official Interactions model; not a generateContent compatibility claim
      // Skip embeddings, TTS, robotics, etc.
      if (/embed|aqa|gecko|tts|robot|lyria|veo|imagen-4/i.test(name)) continue;
      const isImage = /image/i.test(name) || /imagen/i.test(name) || /banana/i.test(m.displayName || '');
      if (isImage) {
        image.push(enrichImage({
          id: name,
          label: m.displayName || name,
          kind: 'image',
          maxRefs: /pro/i.test(name) ? 6 : /lite/i.test(name) ? 14 : 10,
        }));
      } else if (/gemini/i.test(name)) {
        chat.push(enrichChat({ id: name, label: m.displayName || name, kind: 'chat' }));
      }
    }
    // Prefer non-legacy when sorting
    const rank = (id: string) => (/2\.5/.test(id) ? 1 : 0);
    chat.sort((a, b) => rank(a.id) - rank(b.id) || b.id.localeCompare(a.id));
    image.sort((a, b) => rank(a.id) - rank(b.id) || b.id.localeCompare(a.id));
    /* v5.2.8.2 — Hub grunt-work aliases. Live /v1beta/models is still the
       authority for what this key can call, but Flash-Lite is easy to miss
       (Google lists it under a -latest alias that some keys omit). Keep the
       fallback cheap tier in the picker if the live list has no lite id. */
    const hasLite = chat.some(m => /flash-lite/i.test(m.id));
    if (!hasLite) {
      for (const fb of FALLBACK_CHAT) {
        if (/flash-lite/i.test(fb.id) && !chat.some(m => m.id === fb.id)) chat.push(fb);
      }
    }
    const hasLatestLite = chat.some(m => /flash-lite-latest/i.test(m.id));
    if (!hasLatestLite) {
      const fb = FALLBACK_CHAT.find(m => /flash-lite-latest/i.test(m.id));
      if (fb) chat.unshift(fb);
    }
    return {
      chat: selectableModels('gemini', chat.length ? chat : FALLBACK_CHAT, 'interact'),
      image: selectableModels('gemini', image.length ? image : FALLBACK_IMAGE, 'generate'),
      live: chat.length > 0 || image.length > 0,
      rawCount: models.length,
    };
  } catch (e: any) {
    return {
      chat: FALLBACK_CHAT,
      image: FALLBACK_IMAGE,
      live: false,
      rawCount: 0,
      error: e?.message || String(e),
    };
  }
}

export type GeminiGroundingSource = { title: string; uri: string };
export type GeminiCodeExecution = { code?: string; result?: string; status?: 'executed' | 'failed' };

/* ── v5.1.7.1 · MODULE SCOPE, AND THAT IS THE WHOLE POINT ────────────────────
 * These were declared INSIDE `geminiGenerate`, so the Set was rebuilt on every
 * call and could never remember anything — the session memory compiled, ran,
 * and did nothing. Caught by driving two consecutive turns against a stubbed
 * fetch and watching the second one still make four requests.
 * A cache that is recreated per call is not a cache; it is a local variable
 * with an optimistic name.
 */
const FALLBACK_CHAIN: Record<string, string> = {
  /* v6.7 — 3.8 falls back to 3.6, not 3.7: 3.7 answered 503 on every attempt on the owner's key
     (v5.1.7.1), and one hop is all this chain takes. The substitution is always disclosed. */
  'gemini-3.8-flash': 'gemini-3.6-flash',
  'gemini-3.7-flash': 'gemini-3.6-flash',
  'gemini-3.6-flash': 'gemini-3.5-flash',
};

/** v6.7 — the overload-fallback knowledge is shared with the Interactions engine, not copied. */
export function geminiOverloadFallback(model: string): string | undefined { return FALLBACK_CHAIN[model]; }
export function geminiKnownOverloaded(model: string): boolean { return OVERLOADED_THIS_SESSION.has(model); }
export function markGeminiOverloaded(model: string): void { OVERLOADED_THIS_SESSION.add(model); }

/** Models that exhausted their retries this session. Cleared by a page reload,
 *  deliberately: a capacity problem that clears should be picked up again, not
 *  written off permanently. */
const OVERLOADED_THIS_SESSION = new Set<string>();

export async function geminiGenerate(opts: {
  key: string;
  model: string;
  contents: GeminiContent[];
  systemInstruction?: string;
  temperature?: number;
  /** v6.7 — a thinking level the OWNER chose. Sent only where Google lists it for the exact model
   *  (modelCapabilities.resolveGeminiGeneration); absent ⇒ the provider default applies. */
  thinkingLevel?: Effort | GeminiThinkingLevel;
  maxOutputTokens?: number;
  /** Qualified Hub planning only. Native Gemini generationConfig field. */
  responseMimeType?: 'application/json';
  responseJsonSchema?: Record<string, unknown>;
  signal?: AbortSignal;
  /** v4.0.1 Path B: Google Search grounding */
  googleSearch?: boolean;
  /** v4.0.1 Path B: server-side Python code execution */
  codeExecution?: boolean;
  /** v4.5: url_context — give it a link and it reads that page before answering.
   *  Unique to Gemini; no other provider in this app can fetch a URL directly. */
  urlContext?: boolean;
  /** v4.5: file_search over a store on the user's own Google account. Requires
   *  a store name — sending the tool without one is a 400, so the caller must
   *  supply it and the registry marks it `requiresConfig`. */
  fileSearchStore?: string;
  /**
   * v5.2.3 — custom function declarations, in Gemini's own shape.
   *
   * ⚠️ MUTUALLY EXCLUSIVE WITH THE BUILT-INS, BY DECISION. Combining
   * `functionDeclarations` with `google_search` / `code_execution` is Gemini 3
   * only, still Preview, and needs the call `id` AND an encrypted `signature`
   * round-tripped on every step when history is managed manually — which this
   * client does. Ty's call for 5.2.3: custom functions win and the built-ins are
   * dropped for that turn, with the rail saying so. A request that half-works is
   * worse than one that states its terms.
   */
  functionDeclarations?: Array<{ name: string; description: string; parameters: unknown }>;
  /** Executes one function call and returns what the model should see. */
  onFunctionCall?: (name: string, args: Record<string, unknown>) => Promise<string>;
  /** Hard ceiling on function-call round trips. Default 4. */
  maxToolRounds?: number;
  onActivity?: import('./geminiInteractionsEngine').InteractionsRequest['onActivity'];
  /**
   * v5.2.4.1 — remote MCP servers, already in wire shape.
   *
   * ⚠️ THIS IS AN EXPERIMENT WITH A VISIBLE RESULT, NOT A CLAIM THAT IT WORKS.
   * Remote MCP is documented on Google's Interactions API; this client talks to
   * `generateContent`. Attaching the block either works — in which case the
   * registry was wrong and we learn it in one turn — or returns a 400 naming
   * the unknown field, which is an ANSWER. The alternative, which 5.2.4 chose
   * and Ty correctly rejected, was to hide the panel and keep guessing.
   */
  mcpServers?: Array<Record<string, unknown>>;
  /*
   * v6.7 — STREAMING LIVES ON THE INTERACTIONS LANE, NOT HERE.
   *
   * This function is the `generateContent` COMPATIBILITY lane (dynamic aliases and the capabilities
   * Google documents as unavailable in Interactions — see utils/geminiTransport). It stays one settled
   * response. The pre-v6.7 note that streaming "needs `inferenceFetch` to grow a streaming mode" was
   * wrong: `inferenceFetch` returns the raw Response and settles later, and Anthropic already streams
   * through it. Interactions streaming is `utils/geminiInteractionsEngine.runInteractions`.
   */
  /** v6.2 — shared request observability/budget gate. */
  trace?: {
    actionId?: string; parentId?: string; surface?: string; kind?: RequestKind;
    budget?: BudgetInput; requestedTranscriptMode?: string; contextExtra?: ContextManifestItem[];
  };
}): Promise<{ text: string; grounding?: GeminiGroundingSource[]; codeExecution?: GeminiCodeExecution[]; usage?: { inputTokens: number; outputTokens: number; googleSearchQueries?: number; possibleSearchUsd?: number }; servedBy?: string; finishReason?: string; costUsd: number | null; usageReceipt?: UsageReceipt }> {
  if (geminiExact(opts.model)) throw new Error(`${geminiExact(opts.model)!.label} uses the shared Interactions transport, not the legacy generateContent lane.`);
  if (!opts.trace?.actionId) {
    opts = { ...opts, trace: { ...opts.trace, actionId: newActionId(opts.trace?.surface ?? 'gemini') } };
  }
  /* v6.7 — generationConfig is built PER MODEL by the shared gate. It used to be built once with
     `temperature: opts.temperature ?? 0.7`, which (a) sent a sampling parameter Gemini 3.6+ has
     removed and (b) was then reused, unchanged, for the overload-fallback model. */
  const generationConfigFor = (model: string): Record<string, unknown> => {
    const gen = resolveGeminiGeneration(model, { effort: opts.thinkingLevel, temperature: opts.temperature ?? 0.7 });
    const cfg: Record<string, unknown> = { maxOutputTokens: opts.maxOutputTokens ?? 8192 };
    if (gen.temperature !== undefined) cfg.temperature = gen.temperature;
    if (gen.thinkingLevel) cfg.thinkingConfig = { thinkingLevel: gen.thinkingLevel.toUpperCase() };
    if (opts.responseMimeType) cfg.responseMimeType = opts.responseMimeType;
    if (opts.responseMimeType && opts.responseJsonSchema) cfg.responseJsonSchema = opts.responseJsonSchema;
    return cfg;
  };
  const body: any = {
    contents: opts.contents,
    generationConfig: generationConfigFor(opts.model),
  };
  if (opts.systemInstruction) {
    body.systemInstruction = { parts: [{ text: opts.systemInstruction }] };
  }
  // Built-in tools — Gemini's own shape, NOT the OpenAI Responses shape. Each
  // tool is its own object with an empty config, rather than {type: '...'}.
  //
  // v4.5 caveat recorded here because it will matter the moment custom
  // functions arrive: combining built-in tools with function calling is Gemini
  // 3 series only, is still Preview, and requires round-tripping both the call
  // `id` AND an encrypted `signature` on every step when history is managed
  // manually. Built-ins alone — which is all this path sends — need neither.
  // See docs/RESEARCH_providers_2026-08-15.md.
  const tools: any[] = [];
  /* v5.2.3 — see `functionDeclarations` above: custom functions REPLACE the
     built-ins rather than joining them. `roundsLeft` reaching zero withholds
     them, which is what forces prose on the last hop. */
  const fnRounds = Math.max(0, opts.maxToolRounds ?? 4);
  if (fnRounds === 0 && opts.trace?.kind === 'tool-continuation') opts.onActivity?.({ kind: 'status', name: 'Tool-round ceiling reached', detail: 'Tools are disabled for final synthesis from gathered evidence; the dollar ceiling still applies.' });
  const useFunctions = !!opts.functionDeclarations?.length && !!opts.onFunctionCall && fnRounds > 0;
  /* ── v5.2.5 · EARMARK D — THE BUILT-INS NO LONGER STAND ASIDE ─────────────
     5.2.3 made custom functions REPLACE Google Search, code execution and URL
     context for a turn, because combining them is a Gemini 3 feature that needs
     the model's `thoughtSignature` echoed back on every hop when history is
     managed manually — and this client manages it manually.
     It turns out we were already doing the hard part: the function-call loop
     sends the model turn back as `{role:'model', parts}` VERBATIM, and
     `thoughtSignature` rides on those parts. Nothing had to be threaded; the
     exclusion was protecting against a problem the verbatim echo had already
     solved.
     Gated on the model family rather than assumed, because on 2.x the combined
     request is a 400 and a silent downgrade is worse than a stated one. */
  const canCombine = /gemini-[3-9]/i.test(opts.model);
  const keepBuiltins = !useFunctions || canCombine;
  if (useFunctions) {
    tools.push({
      function_declarations: stableToolDefinitions(opts.functionDeclarations!).map(f => ({
        name: f.name,
        description: f.description,
        /* ⚠️ v5.3.2.1 — SANITISED IN THE TRANSPORT, NOT AT THE CALL SITE.
           `geminiSchema` has existed since v5.2.5 — Google's function
           declarations take a subset of OpenAPI 3.0 and refuse
           `additionalProperties`, which the other four providers require — and
           it was applied in exactly ONE caller: geminiSender, the chat space.
           Every surface added since carried the tools and not the adapter:
           Gemini Projects, Compare's Gemini pane and the Roundtable's Gemini
           seat all sent raw JSON Schema and 400'd, once per tool, and it read
           as "Gemini tools are broken" rather than "one key is unwelcome".
           A dialect adapter belongs where the dialect is known, for the same
           reason wire names live in toolCapabilities. Here, every caller is
           correct by construction and the next surface cannot forget. */
        parameters: geminiSchema(f.parameters),
      })),
    });
  }
  if (keepBuiltins && fnRounds > 0 && opts.googleSearch) tools.push({ google_search: {} });
  if (keepBuiltins && fnRounds > 0 && opts.codeExecution) tools.push({ code_execution: {} });
  if (keepBuiltins && fnRounds > 0 && opts.urlContext) tools.push({ url_context: {} });
  /* v5.2.5 — the MCP attach is GONE, having done its job. It returned
     `Unknown name "mcp" at 'tools[1]'`, which is the answer we could not get by
     reasoning: `generateContent` has no MCP block. `mcpForRequest('gemini', …)`
     now returns [] at the registry, so nothing reaches here; this comment is
     the receipt so nobody re-attaches it on a hunch. */
  if (keepBuiltins && fnRounds > 0 && opts.fileSearchStore) {
    tools.push({ file_search: { file_search_store_names: [opts.fileSearchStore] } });
  }
  if (tools.length) body.tools = tools;
  /* ⚠️ v5.3.2 — GOOGLE NOW REQUIRES THIS TO BE SAID OUT LOUD.
     v5.2.5 established that a 3-series model may take custom functions AND the
     built-ins (Google Search, code execution, URL context, file search) in one
     request. That is still true, but the API has since added an opt-in and
     refuses the combination without it:
       "Please enable tool_config.include_server_side_tool_invocations to use
        Built-in tools with Function calling."
     So a Gemini turn with memory on and Google Search on has been failing since
     the flag appeared. Sent ONLY when both kinds are actually present — a
     functions-only or built-ins-only request is byte-identical to before.
     Merged rather than assigned: `function_calling_config` also lives on
     `tool_config`, and whichever was written second would have erased the other. */
  const hasBuiltin = tools.some(t => t && !('function_declarations' in t));
  if (useFunctions && hasBuiltin) {
    body.tool_config = {
      ...(body.tool_config ?? {}),
      include_server_side_tool_invocations: true,
    };
  }

  /* ── v5.1.4 · RETRY THE OVERLOADS, AND ONLY THE OVERLOADS ────────────────
   *
   * Ty's report: Gemini works "about 2 in 5 times" in Compare, failing with
   * "This model is currently experiencing high demand… Please try again
   * later." That is Google returning 503 / RESOURCE_EXHAUSTED, and the message
   * is literally an instruction to retry — so the app was surfacing a
   * transient condition as a hard failure and making the user do it by hand.
   *
   * It hits Compare hardest by construction: five providers fire simultaneously,
   * so Gemini's request lands inside the app's own burst every single time.
   *
   * ⚠️ NARROW ON PURPOSE. Only 429/500/503 retry. A 400 is a malformed request
   * and will be malformed again; a 401 is a key problem. Retrying either spends
   * time to reach the same answer. Two extra attempts, short backoff, and an
   * abort breaks out immediately so cancelling still cancels.
   * BILLING NOTE (v6.2): a transport/status failure does not prove the provider
   * did not bill. Every retry is therefore a separate Broker receipt; ambiguous
   * failed attempts remain UNKNOWN rather than being asserted free.
   */
  /* ── v5.1.5 · AUTOMATIC FALLBACK, ALWAYS DISCLOSED ───────────────────────
   * Retrying alone was not enough: 3.7 Flash launched two weeks ago and is the
   * most capacity-constrained model in the catalogue, so a spike outlasts three
   * attempts. After the retries are exhausted the call is repeated ONCE on the
   * previous Flash generation, which is still current and rarely busy.
   *
   * ⚠️ IT IS ALWAYS REPORTED. `servedBy` comes back set whenever the answer did
   * not come from the model that was asked for, and the caller states it in the
   * reply. A silent model swap would make a side-by-side comparison meaningless
   * — you would be comparing a model you did not choose and would have no way
   * to know.
   *
   * CORRECTION TO v5.1.4: that handoff blamed "the app's own burst" of five
   * simultaneous provider calls. That reasoning was wrong — they are five
   * different companies' servers, and this app's traffic has no bearing on
   * Google's capacity. The cause is demand on their side for a new model.
   */
  const RETRY_STATUSES = new Set([429, 500, 503]);
  let servedBy: string | undefined;
  const hubOwned=opts.trace?.surface==='hub';
  let activeModel = opts.model;
  // Already known bad this session? Go straight to the working one.
  if (!hubOwned && OVERLOADED_THIS_SESSION.has(activeModel) && FALLBACK_CHAIN[activeModel]) {
    servedBy = FALLBACK_CHAIN[activeModel];
    activeModel = servedBy;
  }
  let res: Response | null = null;
  /** Last transport-level failure, kept so it can be reported honestly.
   *  Boxed, not a bare `let`: the write happens inside `attempt`'s catch, which
   *  TypeScript's flow analysis cannot see, so a plain local narrows to `never`
   *  at the read site. Same shape as the v5.0.7 `turnUsage` box. */
  const netErr: { e: Error | null } = { e: null };
  let wireAttempt = 0;

  /* ⚠️ v5.1.7 — THE LOOP CATCHES THROWS NOW, AND THAT IS THE WHOLE FIX.
   *
   * A `socket hang up` does not produce an HTTP status — it makes `fetch`
   * THROW. The v5.1.4 loop only inspected `res.status`, so a dropped connection
   * skipped the retries AND the fallback and went straight to the pane.
   *
   * That is exactly why Gemini works in its own tab and fails in Compare: the
   * tab's failure arrives as a 503 and is handled, while Compare's connection
   * dies outright and never reaches any of this. Same code, two different
   * failure modes, only one of them covered.
   *
   * A network error is treated as retryable — it is the definition of
   * transient — but it is REMEMBERED, so if every attempt dies the same way the
   * user is told the connection dropped rather than being handed a vague
   * failure that reads like the model refused.
   */
  const attempt = async (model: string): Promise<Response | null> => {
    try {
      netErr.e = null;
      /* v5.2.6 — ONE retry on a hung socket.
         Ty's 502/503 came with `Error: socket hang up` in the Vite log: the
         upstream closed the connection mid-request, which the dev proxy reports
         as a gateway error. It is transient — the proxy runs with keep-alive
         off and `Connection: close`, so an occasional reset is the cost of that
         posture, not a fault. Retried ONCE, and only for a network-level
         failure: an HTTP error is an answer and must not be re-sent, and a
         second silent retry would turn a slow failure into a slower one. */
      /* v6.1.2 — a deadline, because this transport has no stream to watch.
         Without it a Gemini turn that opens and goes quiet locks the composer
         until the user presses Stop — the failure v6.1.1 removed everywhere
         else. */
      const send = async () => {
        const guard = withDeadline(opts.signal);
        const endpoint = geminiUrl(`/v1beta/models/${model}:generateContent`);
        wireAttempt += 1;
        const isFallback = model !== opts.model;
        const kind: RequestKind = isFallback ? 'fallback'
          : wireAttempt > 1 ? 'retry' : (opts.trace?.kind ?? 'initial');
        /* v6.6.6.8 GEM-01 — reserve from SEMANTIC usage. v6.6.6.7 priced
           `JSON.stringify(body).length`, so a base64 audio clip became millions
           of fake text tokens (the Tablature smoke's $2.6592). Encoded media is
           excluded from text; media whose usage conversion is not published for
           this model makes the estimate PARTIAL, never a fake text total. */
        const modelBody = model === opts.model ? body : { ...body, generationConfig: generationConfigFor(model) };
        const gemEstimate = geminiRequestEstimate(model, modelBody, opts.maxOutputTokens ?? 8192);
        const textEstimate = reservationUsd(gemEstimate);
        /* Google Search can execute one or more separately billed queries and
           LocAI cannot see the account's shared 5k/month allowance before the
           call. Under an explicit hard ceiling this request is therefore not
           safely priceable; normal no-ceiling use remains uninterrupted. */
        const estimate = opts.googleSearch ? null : textEstimate;
        try {
          return await inferenceFetch({
            actionId: opts.trace!.actionId!, parentId: opts.trace?.parentId,
            surface: opts.trace?.surface ?? 'gemini', provider: 'gemini', model, endpoint, kind,
            attempt: wireAttempt, budget: opts.trace?.budget, estimatedCostUsd: estimate,
            requestedTranscriptMode: opts.trace?.requestedTranscriptMode, finalMessageCount: opts.contents.length,
            context: chatContextManifest({
              systemPrompt: opts.systemInstruction,
              messages: opts.contents.map(c => ({ role: c.role, content: c.parts })) as Array<{ role?: string; content?: unknown }>,
              tools, extra: opts.trace?.contextExtra,
            }),
            ...(isFallback ? { requestedModel: opts.model } : {}),
            note: isFallback ? `Fallback from ${opts.model}` : undefined,
          }, endpoint, {
            method: 'POST',
            headers: headers(opts.key),
            body: JSON.stringify(modelBody),
            signal: guard.signal,
          });
        } catch (e) {
          if (guard.stalled() && !opts.signal?.aborted) throw new StreamStallError(Math.round(STREAM_IDLE_MS / 1000));
          throw e;
        } finally {
          guard.done();
        }
      };
      try {
        return await send();
      } catch (first) {
        if ((first as Error)?.name === 'AbortError') throw first;
        /* v6.6.6.8 GEM-02 — a host-policy denial before dispatch is not a
           network fault: never retried, never a fallback, never an overload
           mark, never "could not be reached". */
        if (isPreDispatchDenial(first)) throw first;
        if (hubOwned) throw first; // Hub owns the durable retry/seat allowance.
        if (first instanceof StreamStallError) throw first;   // do not re-send a turn that already went quiet
        await new Promise(r => setTimeout(r, 350));
        return await send();
      }
    } catch (e) {
      // An abort is the user's doing and must propagate untouched.
      if ((e as Error)?.name === 'AbortError') throw e;
      // v6.6.6.8 GEM-02 — so must a deterministic pre-dispatch spend-policy denial.
      if (isPreDispatchDenial(e)) throw e;
      netErr.e = e instanceof Error ? e : new Error(String(e));
      return null;
    }
  };

  for (let i = 0; i < (hubOwned?1:3); i++) {
    res = await attempt(activeModel);
    if (res && (res.ok || !RETRY_STATUSES.has(res.status))) break;
    if (hubOwned) break;
    if (opts.signal?.aborted) break;
    if (i === 2) {
      // Retries exhausted — one attempt on the previous generation. Reached by
      // an overload status OR by a dead connection, which is the case v5.1.4
      // could not see.
      // Every retry failed: note it so the next turn does not repeat the wait.
      OVERLOADED_THIS_SESSION.add(activeModel);
      const alt = FALLBACK_CHAIN[activeModel];
      if (!alt) break;
      const fb = await attempt(alt);
      if (fb && fb.ok) { res = fb; servedBy = alt; activeModel = alt; }
      else if (fb) { res = fb; }
      break;
    }
    await new Promise(r => setTimeout(r, 600 * Math.pow(3, i)));
  }

  /* Every attempt died at the transport. Say so plainly: "socket hang up" from
     the dev proxy means the connection was dropped before a reply existed, which
     is a different problem from the model rejecting the request — and the two
     want opposite responses from the reader. */
  if (!res) {
    throw new Error(
      `Gemini could not be reached — the connection dropped before a reply arrived`
      + `${netErr.e ? ` (${netErr.e.message})` : ''}.`
      + ` This is a transport failure, not a refusal by the model.`,
    );
  }

  if (!res.ok) {
    // Read the body ONCE as text, then parse from that — a Response body can
    // only be consumed a single time, so json() followed by text() on failure
    // would find it already drained.
    const rawBody = await res.text().catch(() => '');
    let err: { error?: { message?: string } } = {};
    try { err = JSON.parse(rawBody); } catch { /* not JSON — rawBody carries it */ }
    /* v5.0.7 — "Gemini 500" was all Ty had to report from a Roundtable
       failure, because when the error body is not JSON (or carries no
       error.message) the status code was the entire message. The raw body
       slice makes the NEXT report diagnosable — a payload-size rejection, a
       tool-config complaint and a genuine server fault all read differently. */
    throw new Error(err?.error?.message || `Gemini ${res.status}${rawBody ? `: ${rawBody.slice(0, 160)}` : ''}`);
  }
  const data = await res.json();
  const reportedModel = data?.modelVersion ?? data?.model_version;
  const resolvedServing = typeof reportedModel === 'string' && reportedModel !== activeModel && exactTextPrice('gemini', reportedModel) ? reportedModel : undefined;
  if (resolvedServing) servedBy = resolvedServing;
  const settlementModel = resolvedServing ?? activeModel;
  const responseUsage = data?.usageMetadata || data?.usage_metadata;
  const responseInput = Number(responseUsage?.promptTokenCount ?? responseUsage?.prompt_token_count ?? 0) || 0;
  const responseOutput = (Number(responseUsage?.candidatesTokenCount ?? responseUsage?.candidates_token_count ?? 0) || 0)
    + (Number(responseUsage?.thoughtsTokenCount ?? responseUsage?.thoughts_token_count ?? 0) || 0);
  const responseThoughts = Number(responseUsage?.thoughtsTokenCount ?? responseUsage?.thoughts_token_count ?? 0) || 0;
  const responseCached = Number(responseUsage?.cachedContentTokenCount ?? responseUsage?.cached_content_token_count ?? 0) || 0;
  const candidate = data?.candidates?.[0] || {};
  const gm = candidate.groundingMetadata || candidate.grounding_metadata || {};
  const searchQueries = gm.webSearchQueries || gm.web_search_queries || [];
  const googleSearchQueries = Array.isArray(searchQueries) ? searchQueries.length : 0;
  /* v6.7 — the trace row is settled by the SAME exact dated-rate resolver the sender reports spend from
     (utils/geminiSettlement). It used to call the family lookup `rateOrNull` here — split truth. */
  const possibleSearchUsd = googleSearchQueries * SEARCH_USD_PER_QUERY;   // quota-dependent: see geminiSettlement
  const legacyReceipt = settleGeminiTokens(settlementModel, {
    inputTokens: responseInput, cachedInputTokens: responseCached, billedOutputTokens: responseOutput,
    thoughtTokens: responseThoughts, searchQueries: googleSearchQueries,
  });
  settleInferenceResponse(res, legacyReceipt, { ...(settlementModel !== opts.model ? { model: settlementModel, requestedModel: opts.model } : {}), note: `${servedBy ? `Served by ${activeModel}` : 'Gemini response'}${googleSearchQueries ? ` · ${googleSearchQueries} Google Search quer${googleSearchQueries === 1 ? 'y' : 'ies'}` : ''}` });
  const parts = candidate?.content?.parts || [];
  const textBits: string[] = [];
  const codeExec: GeminiCodeExecution[] = [];
  for (const p of parts) {
    if (p.text) textBits.push(p.text);
    const exec = p.executable_code || p.executableCode;
    const result = p.code_execution_result || p.codeExecutionResult;
    if (exec?.code || result) {
      codeExec.push({
        code: exec?.code,
        result: result?.output || result?.content || (typeof result === 'string' ? result : undefined),
      });
    }
  }
  /* ── v5.2.3 · the function-call loop ──────────────────────────────────────
     Gemini answers with `functionCall` parts instead of text. The model turn
     goes back verbatim, each result as a `functionResponse` part in a single
     user turn, and the call repeats with one fewer round available. Parallel
     calls arrive as several parts in one response and are all run before the
     next hop, which is what Gemini's parallel function calling means in
     practice. */
  const fnCalls = parts
    .map((p: any) => p.functionCall || p.function_call)
    .filter((c: any) => c && c.name) as Array<{ id?: string; name: string; args?: Record<string, unknown> }>;
  if (useFunctions && fnCalls.length && !opts.signal?.aborted) {
    const responses: any[] = [];
    for (const call of fnCalls) {
      let out: string;
      try {
        out = await opts.onFunctionCall!(call.name, (call.args ?? {}) as Record<string, unknown>);
      } catch (e) {
        // Reported, not thrown — the model can say what it could not do.
        out = e instanceof Error ? e.message : String(e);
      }
      /* v6.7 — Google associates legacy generateContent results by the call's `id` (+ name). The
         pre-v6.7 loop dropped it, which Gemini 3.x can reject as an unmatched function response.
         (The Interactions lane uses `call_id` on its own function_result step — different field.) */
      responses.push({ functionResponse: { ...(call.id ? { id: call.id } : {}), name: call.name, response: { result: out } } });
    }
    /* ⚠️ v5.2.4 — SUM THE HOPS. v5.2.3 returned the recursive call's result
       verbatim, so a three-round turn reported the THIRD round's usage as the
       whole turn and the first two were billed to nobody. Every round is a real
       request against a real quota; the estimate has to be the sum, or the
       scoreboard lies in the direction of "cheaper than reality" — the worst
       direction for it to lie in, and the one that would poison the hub. */
    const hopIn = responseInput;
    const hopOut = responseOutput;
    const next = await geminiGenerate({
      ...opts,
      contents: [
        ...opts.contents,
        { role: 'model', parts } as never,
        { role: 'user', parts: responses } as never,
      ],
      maxToolRounds: fnRounds - 1,
      trace: { ...opts.trace, kind: 'tool-continuation' },
    });
    return {
      ...next,
      usageReceipt: combineBillingReceipts([legacyReceipt, ...(next.usageReceipt ? [next.usageReceipt] : [])]),
      costUsd: legacyReceipt.usd == null || next.costUsd == null ? null : legacyReceipt.usd + next.costUsd,
      usage: {
        inputTokens: hopIn + (next.usage?.inputTokens ?? 0),
        outputTokens: hopOut + (next.usage?.outputTokens ?? 0),
        googleSearchQueries: googleSearchQueries + (next.usage?.googleSearchQueries ?? 0),
        possibleSearchUsd: possibleSearchUsd + (next.usage?.possibleSearchUsd ?? 0),
      },
    };
  }

  const chunks = gm.groundingChunks || gm.grounding_chunks || [];
  const grounding: GeminiGroundingSource[] = [];
  for (const ch of chunks) {
    const web = ch.web || ch.retrievedContext || ch.retrieved_context || {};
    const uri = web.uri || web.url || '';
    const title = web.title || uri;
    if (uri && !grounding.some(g => g.uri === uri)) grounding.push({ title, uri });
  }
  /* v5.0.2 — Gemini has always returned `usageMetadata`; this client simply
     never read it, so Compare's Gemini pane showed no token counts and was
     assumed not to have any. Reported here rather than in the page so every
     caller gets the same shape and no surface has to learn Google's field
     names. `thoughtsTokenCount` is folded into output because it is billed as
     output — a count that excluded it would be quietly wrong on 2.5+ models. */
  const usage = responseUsage ? { inputTokens: responseInput, outputTokens: responseOutput, ...(googleSearchQueries ? { googleSearchQueries, possibleSearchUsd } : {}) } : undefined;

  return {
    /* The substitution is stated in the reply body, not only in metadata: the
       token counts and the cost line already sit below the text, and a reader
       comparing five panes needs to know THIS pane answered from a different
       model before they draw a conclusion from it. */
    text: (servedBy ? (resolvedServing ? `_[${opts.model} was served by ${servedBy}]_\n\n` : `_[${opts.model} was overloaded — answered by ${servedBy}]_\n\n`) : '') + textBits.join(''),
    servedBy,
    costUsd: legacyReceipt.usd ?? null,
    usageReceipt: legacyReceipt,
    finishReason: candidate.finishReason,
    grounding: grounding.length ? grounding : undefined,
    codeExecution: codeExec.length ? codeExec : undefined,
    usage,
  };
}

export async function geminiImage(opts: {
  key: string;
  model: string;
  prompt: string;
  sources?: Blob[];
  aspectRatio?: string;
  signal?: AbortSignal;
  imageSize?: string;
  /** Optional known per-request image price from the live catalogue. */
  estimatedUsd?: number;
  /** v6.7 — a thinking level the OWNER chose; sent only where Google publishes a ladder for this exact model. */
  thinkingLevel?: Effort | GeminiThinkingLevel;
  /** v6.2 — normalized receipt for callers that maintain legacy spend chips. */
  onReceipt?: (receipt: import('./requestTrace').UsageReceipt) => void;
}): Promise<{ blob: Blob; mimeType: string }[]> {
  if (geminiExact(opts.model.trim())) throw new Error(`${geminiExact(opts.model.trim())!.label} returns text only; image generation is unsupported.`);
  /* v6.7 — a plain image generation used to be the ONE creative request that bypassed the transport authority (straight to
     `generateContent`, its own body, no transport receipt) while Search/video went to Interactions. It now goes where the
     resolver sends every image request: a one-shot Interactions call, `store:false`, on the version the resolver names. The
     signature is unchanged, so Compare and the Image page are untouched. */
  const caps = geminiImageCapabilities(opts.model);
  if (!caps.sizes.includes(opts.imageSize ?? '1K')) throw new Error('Unsupported output resolution for this Gemini model.');
  if ((opts.sources?.length ?? 0) > caps.maxRefs) throw new Error(`At most ${caps.maxRefs} references for this model.`);
  const input: Array<Record<string, unknown>> = [];
  for (const src of opts.sources ?? []) {
    const bytes = new Uint8Array(await src.arrayBuffer());
    let binary = '';
    for (let i = 0; i < bytes.length; i++) binary += String.fromCharCode(bytes[i]);
    input.push({ type: 'image', data: btoa(binary), mime_type: src.type || 'image/png' });
  }
  input.push({ type: 'text', text: opts.prompt });
  const size = opts.imageSize ?? '1K';
  const gen = resolveGeminiGeneration(opts.model, { effort: opts.thinkingLevel });
  const body = {
    model: opts.model, input,
    response_format: { type: 'image', aspect_ratio: opts.aspectRatio ?? '1:1', image_size: size === '0.5K' ? '512' : size },
    ...(gen.thinkingLevel ? { generation_config: { thinking_level: gen.thinkingLevel } } : {}),
  };
  const estimate = opts.estimatedUsd ?? geminiImageEstimate(opts.model, size) ?? null;
  const out = await runGeminiInteraction(opts.key, body, { signal: opts.signal, estimate, surface: 'Gemini · Image', onReceipt: opts.onReceipt });
  const results: { blob: Blob; mimeType: string }[] = [];
  for (const uri of out.media) {
    const m = /^data:(image\/[^;]+);base64,(.*)$/.exec(uri);
    if (!m) continue;
    const bin = atob(m[2]);
    const arr = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i);
    results.push({ blob: new Blob([arr], { type: m[1] }), mimeType: m[1] });
  }
  if (!results.length) {
    const said = (Array.isArray(out.data?.steps) ? out.data.steps : []).flatMap((st: { content?: Array<{ type?: string; text?: string }> }) => (st.content ?? []).map(c => (c.type === 'text' ? c.text ?? '' : ''))).join('').trim();
    throw new Error(said
      ? `Model returned text instead of an image: ${said.slice(0, 160)}`
      : 'No image in response — confirm this is an *-image model from the live catalog');
  }
  return results;
}

export function translateGeminiError(e: unknown): string {
  const msg = e instanceof Error ? e.message : String(e);
  if (/API key|401|UNAUTHENTICATED|API_KEY_INVALID/i.test(msg)) return 'Add or re-save your Gemini key in the Account tab';
  if (/PERMISSION_DENIED|403/i.test(msg)) return 'Key does not have access to this model';
  if (/RESOURCE_EXHAUSTED|429/i.test(msg)) return 'Rate limit hit — wait a minute';
  if (/not found|404/i.test(msg)) {
    return 'Model not found (404). If Account → Test shows “fallback only”, restart the dev server so the /gemini proxy is live, then Test again and pick a model from the live list.';
  }
  if (/INVALID_ARGUMENT|400/i.test(msg)) return 'Bad request — sources may be too large, or this model rejects the image config';
  return msg;
}


/** Live Veo models (3.0 family shut 30 Jun 2026). */
export const FALLBACK_VIDEO: GeminiModel[] = [
  { id: 'veo-3.1-generate-preview', label: 'Veo 3.1', kind: 'chat', badge: 'DEFAULT', role: '8s cinematic video with native audio' },
  { id: 'veo-3.1-fast-generate-preview', label: 'Veo 3.1 Fast', kind: 'chat', badge: 'FAST', role: 'Faster / cheaper Veo 3.1' },
  { id: 'veo-3.1-lite-generate-preview', label: 'Veo 3.1 Lite', kind: 'chat', badge: 'LITE', role: '720p/1080p · no extension or references' },
];


/** Sep 8 2026 Google list price for Veo 3.1 with audio, per generated second. */
export function veoPricePerSecond(model: string, resolution = '720p'): number | null {
  const r = resolution.toLowerCase();
  if (/lite/i.test(model)) return r === '1080p' ? 0.08 : r === '4k' ? null : 0.05;
  if (/fast/i.test(model)) return r === '4k' ? 0.30 : r === '1080p' ? 0.12 : 0.10;
  if (/veo-3\.1/i.test(model)) return r === '4k' ? 0.60 : 0.40;
  return null;
}

type VeoInlineImage = { inlineData: { mimeType: string; data: string } };

/** A data URI normalised to the current Gemini Veo REST image envelope. */
function veoImagePart(dataUri?: string): VeoInlineImage | undefined {
  if (!dataUri) return undefined;
  const m = dataUri.match(/^data:([^;]+);base64,(.*)$/);
  if (!m) return undefined;
  return { inlineData: { mimeType: m[1], data: m[2] } };
}

export type VeoRequestOptions = {
  prompt: string;
  aspectRatio?: string;
  negativePrompt?: string;
  resolution?: string;
  imageDataUri?: string;
  lastFrameDataUri?: string;
  subjectRefs?: string[];
  videoDataUri?: string;
  model?: string;
  durationSeconds?: number;
};

/**
 * Pure, zero-network Veo serializer. The shape mirrors Google's current
 * predictLongRunning REST examples: first/last frames and reference images sit
 * on the instance, every image uses inlineData, and references are assets.
 */
export function buildVeoRequestBody(opts: VeoRequestOptions): {
  instances: Array<Record<string, unknown>>;
  parameters: Record<string, unknown>;
} {
  validateVeo(opts.model ?? 'veo-3.1-generate-preview', opts.resolution ?? '720p', !!opts.videoDataUri, opts.subjectRefs?.length ?? 0, opts.durationSeconds ?? 8);
  const instance: Record<string, unknown> = { prompt: opts.prompt.trim() };
  if (opts.videoDataUri) { const m = opts.videoDataUri.match(/^data:([^;]+);base64,(.*)$/); if (!m) throw new Error('Invalid Veo video source.'); instance.video = { bytesBase64Encoded: m[2], mimeType: m[1] }; }
  const first = veoImagePart(opts.imageDataUri);
  if (first) instance.image = first;
  const last = veoImagePart(opts.lastFrameDataUri);
  if (last && !first) throw new Error('Veo requires a first frame when an end frame is supplied.');
  if (opts.videoDataUri && (first || last || opts.subjectRefs?.length)) throw new Error('Veo extension cannot use additional frame/reference controls.');
  if (last) instance.lastFrame = last;

  const refs = (opts.subjectRefs ?? [])
    .map(veoImagePart)
    .filter((part): part is VeoInlineImage => Boolean(part));
  if (refs.length > 3) throw new Error('Veo accepts at most three asset reference images');
  if (refs.length) instance.referenceImages = refs.map(image => ({ image, referenceType: 'asset' }));

  const parameters: Record<string, unknown> = { aspectRatio: opts.aspectRatio || '16:9' };
  if (opts.negativePrompt?.trim()) parameters.negativePrompt = opts.negativePrompt.trim();
  if (opts.resolution) parameters.resolution = opts.resolution;
  // Sent only when the caller chose one (the proven default request is unchanged). Extension always carries the provider's 8-second setting.
  if (opts.durationSeconds != null) parameters.durationSeconds = opts.videoDataUri ? 8 : opts.durationSeconds;
  return { instances: [instance], parameters };
}

export async function veoGenerate(opts: {
  key: string;
  model: string;
  prompt: string;
  aspectRatio?: string;
  negativePrompt?: string;
  resolution?: string;
  /** First frame — turns text-to-video into image-to-video */
  imageDataUri?: string;
  /** Last frame. With a first frame this specifies an interpolation. */
  lastFrameDataUri?: string;
  /** Up to 3 subject images (character/product consistency) */
  subjectRefs?: string[];
  videoDataUri?: string;
  /** 4, 6 or 8 seconds (validated; see generativeCapabilities.veoAllowedDurations). */
  durationSeconds?: number;
  signal?: AbortSignal;
  onStatus?: (msg: string) => void;
  onReceipt?: (receipt: UsageReceipt)=>void;
}): Promise<{ blob: Blob; mimeType: string; uri?: string }> {
  if (geminiExact(opts.model.trim())) throw new Error(`${geminiExact(opts.model.trim())!.label} returns text only; video generation is unsupported.`);
  // ── v3.9.3 ────────────────────────────────────────────────────────────────
  // Google documents Veo 3.1 as supporting first-frame images, first+last frame
  // generation and up to three asset reference images. The exact REST field
  // names and inlineData envelope are verified against Google's current Veo 3.1
  // examples; the UI deliberately exposes no undocumented `style` ref type.
  const body = buildVeoRequestBody(opts);
  const instance = body.instances[0];
  const first = Boolean(instance.image);
  const last = Boolean(instance.lastFrame);
  const refs = Array.isArray(instance.referenceImages) ? instance.referenceImages : [];
  // Price is per generated second, not per request. An extension adds a 7-second continuation (its request carries the 8-second setting).
  const billedSeconds = opts.videoDataUri ? 7 : (opts.durationSeconds ?? 8);
  const perSecond = veoPricePerSecond(opts.model, opts.resolution || '720p');
  const estimatedUsd = perSecond == null ? null : perSecond * billedSeconds;
  const actionId = newActionId('gemini-veo');
  opts.onStatus?.('Submitting to Veo…');
  const res = await inferenceFetch({
    actionId, surface: 'Gemini · Veo', provider: 'gemini', model: opts.model,
    endpoint: `/v1beta/models/${opts.model}:predictLongRunning`, kind: 'video', estimatedCostUsd: estimatedUsd,
    context: [
      { source: 'Prompt', chars: opts.prompt.trim().length },
      ...(first ? [{ source: 'First frame', items: 1 }] : []),
      ...(last ? [{ source: 'Last frame', items: 1 }] : []),
      ...(refs.length ? [{ source: 'Reference images', items: refs.length }] : []),
    ],
    note: `8s · ${opts.resolution || '720p'} · ${opts.aspectRatio || '16:9'}`,
  }, geminiUrl(`/v1beta/models/${opts.model}:predictLongRunning`, opts.key), {
    method: 'POST',
    headers: headers(opts.key),
    body: JSON.stringify(body),
    signal: opts.signal,
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err?.error?.message || `Veo ${res.status}`);
  }
  const start = await res.json();
  // Operation name may be full resource or relative
  const settle=(response:Response,receipt:UsageReceipt,extra?:Parameters<typeof settleInferenceResponse>[2])=>{settleInferenceResponse(response,receipt,extra);opts.onReceipt?.(receipt);};
  const opName: string = start.name || start.operation?.name || '';
  if (!opName) throw new Error('Veo did not return an operation name');
  // Poll until done (up to ~10 min)
  for (let i = 0; i < 120; i++) {
    if (opts.signal?.aborted) {
      settle(res, { estimatedUsd: estimatedUsd ?? undefined, confidence: 'unknown', source: 'Veo polling cancelled; remote job may still complete and bill', pricingAsOf: '2026-09-08' }, { status: 'aborted', note: 'Local polling cancelled before final operation state' });
      throw new DOMException('Aborted', 'AbortError');
    }
    await new Promise(r => setTimeout(r, 5000));
    opts.onStatus?.(`Rendering… (${(i + 1) * 5}s)`);
    const path = opName.startsWith('operations/') || opName.startsWith('models/')
      ? `/v1beta/${opName.replace(/^\/v1beta\//, '')}`
      : `/v1beta/${opName}`;
    let st: Response;
    try {
      st = await fetch(geminiUrl(path, opts.key), { headers: headers(opts.key), signal: opts.signal });
    } catch (e) {
      if (e instanceof DOMException && e.name === 'AbortError') {
        settle(res, { estimatedUsd: estimatedUsd ?? undefined, confidence: 'unknown', source: 'Veo polling cancelled; remote job may still complete and bill', pricingAsOf: '2026-09-08' }, { status: 'aborted', note: 'Local polling cancelled before final operation state' });
      }
      throw e;
    }
    if (!st.ok) continue;
    const data = await st.json();
    if (data.done) {
      if (data.error) {
        settle(res, { usd: 0, confidence: 'derived', source: 'Google Veo pricing: unsuccessful generation is not charged', pricingAsOf: '2026-09-08', estimatedUsd: estimatedUsd ?? undefined });
        throw new Error(data.error.message || 'Veo operation failed');
      }
      // Response shapes vary: try common paths
      const resp = data.response || data;
      const videos = resp?.generateVideoResponse?.generatedSamples
        || resp?.generatedVideos
        || resp?.predictions
        || [];
      let fileUri: string | undefined;
      let b64: string | undefined;
      for (const v of (Array.isArray(videos) ? videos : [videos])) {
        fileUri = v?.video?.uri || v?.video?.fileUri || v?.uri || fileUri;
        b64 = v?.video?.bytesBase64Encoded || v?.bytesBase64Encoded || b64;
      }
      // Also check nested generateVideoResponse
      const gvr = resp?.generateVideoResponse;
      if (!fileUri && gvr?.generatedSamples?.[0]?.video?.uri) fileUri = gvr.generatedSamples[0].video.uri;
      if (b64) {
        const bin = atob(b64);
        const arr = new Uint8Array(bin.length);
        for (let j = 0; j < bin.length; j++) arr[j] = bin.charCodeAt(j);
        settle(res, estimatedUsd != null
          ? { usd: estimatedUsd, confidence: 'derived', source: 'Google Veo 3.1 successful generation × per-second list price', pricingAsOf: '2026-09-08', estimatedUsd, serviceUnits: { video_seconds: billedSeconds } }
          : { confidence: 'unknown', source: `No verified Veo price for ${opts.model}/${opts.resolution || '720p'}`, pricingAsOf: '2026-09-08', serviceUnits: { video_seconds: billedSeconds } });
        return { blob: new Blob([arr], { type: 'video/mp4' }), mimeType: 'video/mp4' };
      }
      if (fileUri) {
        // Download via proxy if Google URI
        const dl = fileUri.includes('generativelanguage.googleapis.com')
          // v5.2.6 — no `?key=` here either; the header carries it.
          ? fileUri.replace('https://generativelanguage.googleapis.com', '/gemini')
          : fileUri;
        const vidRes = await fetch(dl, { headers: headers(opts.key), signal: opts.signal });
        if (!vidRes.ok) throw new Error(`Video download failed (${vidRes.status})`);
        const blob = await vidRes.blob();
        settle(res, estimatedUsd != null
          ? { usd: estimatedUsd, confidence: 'derived', source: 'Google Veo 3.1 successful generation × per-second list price', pricingAsOf: '2026-09-08', estimatedUsd, serviceUnits: { video_seconds: billedSeconds } }
          : { confidence: 'unknown', source: `No verified Veo price for ${opts.model}/${opts.resolution || '720p'}`, pricingAsOf: '2026-09-08', serviceUnits: { video_seconds: billedSeconds } });
        return { blob, mimeType: blob.type || 'video/mp4', uri: fileUri };
      }
      throw new Error('Veo finished but no video payload was found in the operation response');
    }
  }
  settle(res, { estimatedUsd: estimatedUsd ?? undefined, confidence: 'unknown', source: 'Veo polling timed out; remote job billing outcome unknown', pricingAsOf: '2026-09-08' }, { status: 'unknown', note: 'Polling timed out before final operation state' });
  throw new Error('Veo timed out after 10 minutes');
}


/**
 * v6.6.6.8 GEM-01 / EST-01 — the typed estimate for ONE generateContent body.
 * Text = semantic characters with inlineData excluded. Audio/image/video parts
 * are counted by MIME; their usage conversion is only used where the exact
 * contract publishes one (the specialized transcribe families), otherwise they
 * are listed as unresolved components.
 */
export function geminiRequestEstimate(model: string, body: unknown, maxOutputTokens: number): CostEstimate {
  /* v6.7 — the exact dated-rate resolver ONLY. The old `rateOrNull` "gemini table" fallback priced a model with no
     exact rate (a rolling alias) from a neighbour; now that request is UNKNOWN and a hard ceiling blocks it. */
  const price = exactTextPrice('gemini', model);
  const rate: RateSnapshot | null = price
    ? { input: price.input, output: price.output, audioInput: price.audioInput, source: price.source }
    : null;
  const media: Record<string, number> = {};
  const walk = (v: unknown): void => {
    if (Array.isArray(v)) { v.forEach(walk); return; }
    if (!v || typeof v !== 'object') return;
    const o = v as Record<string, unknown>;
    const inline = (o.inlineData ?? o.inline_data) as { mimeType?: string; mime_type?: string } | undefined;
    const file = (o.fileData ?? o.file_data) as { mimeType?: string; mime_type?: string } | undefined;
    const mime = (inline?.mimeType ?? inline?.mime_type ?? file?.mimeType ?? file?.mime_type ?? '').toLowerCase();
    if (inline || file) { const kind = mime.split('/')[0] || 'media'; media[kind] = (media[kind] ?? 0) + 1; return; }
    Object.values(o).forEach(walk);
  };
  walk((body as { contents?: unknown })?.contents);
  const unresolved = Object.entries(media).map(([k, n]) => `${k} usage (${n} part${n === 1 ? '' : 's'}; no published seconds/size→tokens conversion for ${model})`);
  return textRequestEstimate({ rate, semanticChars: semanticTextCharacters(body), maxOutputTokens, unresolvedMedia: unresolved, mediaParts: media });
}
