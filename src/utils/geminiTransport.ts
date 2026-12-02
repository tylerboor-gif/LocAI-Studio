import { geminiExact } from '../data/geminiArgonContract';
// ── geminiTransport.ts (v6.7 Phase B) — ONE AUTHORITY FOR "WHICH WIRE" ─────────
//
// Before v6.7 the choice of Gemini wire was made by individual pages: a normal
// image went to `generateContent`, Search / video went to Interactions, Omni
// hard-coded its own body, and Veo had its own endpoint. That is how one-shot
// creative Interactions requests came to opt into Google's default `store=true`
// retention without anyone deciding it.
//
// Callers now DESCRIBE what they need (a semantic request). This module decides
// how Google must receive it. It is PURE: no fetch, no storage, no React — so the
// decision can be table-tested and printed on a receipt without running a request.
//
// Rules (owner-frozen, plan §4–§6 + Addendum A/B):
//   · Interactions is the modern default for every model with a known contract.
//   · `generateContent` is kept, deliberately, for capabilities Google documents
//     as unavailable in Interactions, and for dynamic `*-latest` aliases whose
//     contract LocAI cannot know. Every compat choice carries a human reason.
//   · Veo is its own long-running family — never an Interactions fallback.
//   · Live is recognised and refused (deferred), never silently routed.
//   · `store:false` unless the workflow EXPLICITLY asks for provider continuation.
//   · Core GA Interactions requests use `v1`. `v1beta` is used only where a
//     required capability is not verifiably GA on v1 (policy is DATA, below).
//   · A failed Interactions request is NEVER silently re-sent over another wire.

/** The proxy prefix the dev/prod server maps to https://generativelanguage.googleapis.com. */
export const GEMINI_PROXY_PREFIX = '/gemini';

export type GeminiTransportFamily = 'interactions' | 'generate-content' | 'veo-long-running' | 'live';
export type GeminiApiVersion = 'v1' | 'v1beta';

/** What a caller needs, in provider-neutral words. Never a URL, never a body. */
export type GeminiNeed =
  | 'text' | 'image-input' | 'audio-input' | 'document-input' | 'video-input'
  | 'system-instruction' | 'function-calling' | 'structured-output' | 'thinking'
  | 'google-maps' | 'computer-use' | 'google-search' | 'image-search' | 'code-execution' | 'url-context' | 'file-search'
  | 'image-generation' | 'omni-video' | 'veo-video'
  | 'streaming' | 'provider-state'
  // capabilities Google documents as NOT available in Interactions:
  | 'video-metadata' | 'batch' | 'explicit-cache' | 'custom-safety'
  // deferred families:
  | 'live';

export interface GeminiTransportRequest {
  model: string;
  needs: readonly GeminiNeed[];
  /** Present only when the workflow explicitly opts into provider continuation. */
  providerState?: { previousInteractionId?: string };
}

export type GeminiStateMode = 'local-stateless' | 'provider-stateful';

export interface GeminiTransportDecision {
  supported: boolean;
  family: GeminiTransportFamily;
  apiVersion: GeminiApiVersion;
  model: string;
  /** Why this version, in one sentence a diagnostics reader can act on. */
  versionReason: string;
  /** Proxy-relative path for the create call (no host). Empty when unsupported. */
  path: string;
  state: { mode: GeminiStateMode; store: boolean; previousInteractionId?: string };
  streaming: boolean;
  needs: GeminiNeed[];
  /** Set for generate-content when it was chosen deliberately. */
  compatReasons: string[];
  /** Set when the model is a dynamic alias whose contract LocAI cannot know. */
  dynamicAlias: boolean;
  /** Provider-side retention of this request's content, as far as LocAI can state it. */
  providerStored: boolean;
  /** Human label for receipts: "Interactions · v1 · local state". */
  label: string;
  /** Set when supported === false. */
  refusal?: string;
}

/* ── the compatibility lane: what Interactions does NOT do (plan §4.4) ───────── */
export const GENERATE_CONTENT_ONLY: Readonly<Record<'video-metadata' | 'batch' | 'explicit-cache' | 'custom-safety', string>> = {
  'video-metadata': 'video_metadata clipping / custom FPS is documented as unavailable in Interactions',
  batch: 'the Batch API is documented as unavailable in Interactions',
  'explicit-cache': 'explicit context caching is documented as unavailable in Interactions',
  'custom-safety': 'custom safety settings are documented as unavailable in Interactions',
};

/* ── API-version policy — DATA, so promoting a capability to v1 is a one-line change ─
   Google (api-versions, updated 2026-09-23): "The Interactions API and its core
   features are generally available in v1." Owner-verified against the v1 Interactions
   schema (2026-09-29): all FOUR server-side tool types — google_search, code_execution,
   url_context, file_search — are defined in `v1`, with result-bearing streaming deltas
   for each. Video INPUT stays on v1beta: the v1 Content schema exposes no video block
   and Google's video-understanding REST examples still use /v1beta/interactions.
   Anything not verified stays on v1beta (a superset route). The version is printed on
   every receipt, so a mismatch is an honest, specific 400, never a silent second request. */
export const GEMINI_V1_CORE: ReadonlySet<GeminiNeed> = new Set<GeminiNeed>([
  'text', 'image-input', 'audio-input', 'document-input', 'system-instruction',
  'function-calling', 'structured-output', 'thinking',
  'google-search', 'code-execution', 'url-context', 'file-search',
  'streaming', 'provider-state',
]);

/** File Search TOOL INVOCATION (a `file_search` tool on an Interactions request) is v1 core.
 *  File Search STORE MANAGEMENT (create store / upload / import — `fileSearchStores/*`) is a
 *  different family of routes and some remain v1beta. LocAI does not call them today (the owner
 *  supplies a store name); if a store-admin call is ever added it MUST use this constant, never
 *  the tool-invocation version above. */
export const FILE_SEARCH_STORE_ADMIN_VERSION: GeminiApiVersion = 'v1beta';

const NEEDS_LABEL: Partial<Record<GeminiNeed, string>> = {
  'video-input': 'video input',
  'image-search': 'Image Search grounding', 'image-generation': 'image generation',
  'omni-video': 'Omni video', 'veo-video': 'Veo',
};

/** `gemini-flash-latest`, `gemini-flash-lite-latest`, … — Google hot-swaps what they mean. */
export function isGeminiDynamicAlias(model: string): boolean {
  return /^gemini-.*-latest$/i.test((model || '').trim());
}

export function geminiVideoModel(model: string): boolean {
  return /^veo-/i.test((model || '').trim());
}

/** Receipt-ready label. Pure function of a decision; also used by trace rows. */
export function transportLabel(d: Pick<GeminiTransportDecision, 'family' | 'apiVersion' | 'state' | 'compatReasons' | 'supported' | 'refusal'>): string {
  if (!d.supported) return `Not supported · ${d.refusal ?? 'deferred'}`;
  if (d.family === 'veo-long-running') return 'Veo long-running';
  if (d.family === 'live') return 'Live (deferred)';
  const state = d.state.mode === 'provider-stateful' ? 'provider state (store)' : 'local state';
  if (d.family === 'interactions') return `Interactions · ${d.apiVersion} · ${state}`;
  const why = d.compatReasons[0] ? ` · ${d.compatReasons[0]}` : '';
  return `generateContent · ${d.apiVersion}${why}`;
}

export function interactionsPath(version: GeminiApiVersion, opts: { id?: string; stream?: boolean; cancel?: boolean } = {}): string {
  const base = `${GEMINI_PROXY_PREFIX}/${version}/interactions${opts.id ? `/${encodeURIComponent(opts.id)}` : ''}${opts.cancel ? '/cancel' : ''}`;
  return opts.stream ? `${base}?alt=sse` : base;
}

/** generateContent stays on the wire it is proven on. */
export function generateContentPath(model: string): string {
  return `${GEMINI_PROXY_PREFIX}/v1beta/models/${model}:generateContent`;
}

export const VEO_LONG_RUNNING_VERSION: GeminiApiVersion = 'v1beta';

export function resolveGeminiTransport(req: GeminiTransportRequest): GeminiTransportDecision {
  const model = (req.model || '').trim();
  const needs = [...new Set(req.needs)] as GeminiNeed[];
  const has = (n: GeminiNeed) => needs.includes(n);
  const dynamicAlias = isGeminiDynamicAlias(model);
  const stateful = has('provider-state') || !!req.providerState;
  const streaming = has('streaming');

  const base = { model, needs, dynamicAlias, streaming } as const;
  const refuse = (family: GeminiTransportFamily, refusal: string): GeminiTransportDecision => {
    const d: GeminiTransportDecision = {
      ...base, supported: false, family, apiVersion: 'v1beta', versionReason: refusal, path: '',
      state: { mode: 'local-stateless', store: false }, compatReasons: [], providerStored: false, label: '', refusal,
    };
    return { ...d, label: transportLabel(d) };
  };

  const exact = geminiExact(model);
  if (exact) {
    const unsupported = needs.filter(n => !exact.supportedNeeds.includes(n));
    if (unsupported.length) return refuse(has('live') ? 'live' : 'interactions', `${exact.label} does not support this LocAI operation: ${unsupported.join(', ')}. No alternate model or transport was selected.`);
  }

  // 1) Deferred family — recognised, refused, never routed elsewhere.
  if (has('live')) return refuse('live', 'Gemini Live (WebSocket) is deferred in v6.7; it is not routed to another wire.');

  // 2) Veo — its own long-running family. Interactions never carries it.
  if (has('veo-video') || geminiVideoModel(model)) {
    if (stateful) return refuse('veo-long-running', 'Veo has no provider-continuation state; it is a stateless long-running operation.');
    const d: GeminiTransportDecision = {
      ...base, supported: true, family: 'veo-long-running', apiVersion: VEO_LONG_RUNNING_VERSION,
      versionReason: 'Veo runs on its own predictLongRunning operation route, unchanged from the proven transport.',
      path: `${GEMINI_PROXY_PREFIX}/${VEO_LONG_RUNNING_VERSION}/models/${model}:predictLongRunning`,
      state: { mode: 'local-stateless', store: false }, compatReasons: [], providerStored: false, label: '',
    };
    return { ...d, label: transportLabel(d) };
  }

  // 3) Compatibility lane — chosen deliberately, with a reason.
  const compatReasons: string[] = [];
  for (const k of ['video-metadata', 'batch', 'explicit-cache', 'custom-safety'] as const) {
    if (has(k)) compatReasons.push(GENERATE_CONTENT_ONLY[k]);
  }
  if (dynamicAlias) {
    compatReasons.push(`"${model}" is a dynamic alias Google re-points; LocAI has no exact contract for it, so it stays on the proven lane with no assumed sampling or thinking rules`);
  }
  if (compatReasons.length) {
    // Provider continuation exists only on Interactions. Asking for both is a contradiction, not a fallback.
    if (stateful) return refuse('generate-content', `Provider-stateful continuation needs Interactions, but this request also requires generateContent (${compatReasons[0]}).`);
    const d: GeminiTransportDecision = {
      ...base, supported: true, family: 'generate-content', apiVersion: 'v1beta',
      versionReason: 'generateContent stays on the v1beta route it is proven on in LocAI.',
      path: generateContentPath(model),
      state: { mode: 'local-stateless', store: false }, compatReasons, providerStored: false, label: '',
    };
    return { ...d, label: transportLabel(d) };
  }

  // 4) Interactions — the modern default.
  const beta = needs.filter(n => !GEMINI_V1_CORE.has(n));
  // Unknown provider availability is not a wire version. Use LocAI's existing
  // unverified-capability beta route, without upgrading the model's evidence.
  const apiVersion: GeminiApiVersion = exact ? exact.apiVersion === 'unknown' ? 'v1beta' : exact.apiVersion : beta.length ? 'v1beta' : 'v1';
  const versionReason = exact?.apiVersion === 'unknown'
    ? `${exact.label} API version is unconfirmed; LocAI attempts v1beta/interactions under its unverified-capability policy. Provider acceptance is not verified; no alternate transport is selected on failure.`
    : exact ? `Exact ${exact.label} official REST contract verified ${exact.verifiedOn} uses v1beta/interactions; stable-v1 availability is not inferred.` : beta.length
    ? `v1beta because ${beta.map(n => NEEDS_LABEL[n] ?? n).join(', ')} ${beta.length === 1 ? 'has' : 'have'} no affirmative stable-v1 schema proof (the parent Interactions API being GA does not imply it).`
    : 'v1: every requested capability is core GA Interactions.';
  const state = stateful
    ? { mode: 'provider-stateful' as const, store: true, ...(req.providerState?.previousInteractionId ? { previousInteractionId: req.providerState.previousInteractionId } : {}) }
    : { mode: 'local-stateless' as const, store: false };
  const d: GeminiTransportDecision = {
    ...base, supported: true, family: 'interactions', apiVersion, versionReason,
    path: interactionsPath(apiVersion, { stream: streaming }),
    state, compatReasons: [], providerStored: state.store, label: '',
  };
  return { ...d, label: transportLabel(d) };
}

/** The compact, non-secret record written onto a request-trace row. */
export interface GeminiTransportReceipt {
  family: GeminiTransportFamily;
  apiVersion: GeminiApiVersion;
  stateMode: GeminiStateMode;
  store: boolean;
  streaming: boolean;
  needs: GeminiNeed[];
  compatReason?: string;
  dynamicAlias?: boolean;
  /** Provider interaction id, once known. */
  interactionId?: string;
  label: string;
}

export function transportReceipt(d: GeminiTransportDecision, extra: { interactionId?: string } = {}): GeminiTransportReceipt {
  return {
    family: d.family, apiVersion: d.apiVersion, stateMode: d.state.mode, store: d.state.store, streaming: d.streaming,
    needs: d.needs, ...(d.compatReasons[0] ? { compatReason: d.compatReasons[0] } : {}),
    ...(d.dynamicAlias ? { dynamicAlias: true } : {}), ...(extra.interactionId ? { interactionId: extra.interactionId } : {}),
    label: d.label,
  };
}
