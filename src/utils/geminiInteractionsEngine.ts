import { combineBillingReceipts } from './billingReceipt';
import { GEMINI_ARGON, geminiExact } from '../data/geminiArgonContract';
import { geminiLiveCredential } from './tai/geminiLiveProfiles';
import { runClientTool } from './toolBridge';
import { toolAllowedOnModel } from './toolCapabilities';
import { serviceCost } from './servicePricing';
import { stableToolDefinitions } from './promptCache';
// ── geminiInteractionsEngine.ts (v6.7 Phase C) — THE GENERAL INTERACTIONS CLIENT ─
//
// The v6.6.6.9 `geminiInteractions.ts` helper was a creative-media shim: it POSTed
// image/video bodies and hunted outputs recursively. It could not carry a chat
// turn. This module is the real transport for Interact / Projects / Roundtable /
// Hub: input serialization, a TYPED step parser, SSE streaming, the
// function-call loop, usage settlement — and the piece that makes `store:false`
// honest: the PROVIDER CONTINUATION ENVELOPE.
//
// ⚠️ WHY THE ENVELOPE EXISTS. With `store:false` Google keeps nothing, so a later
// request must resend every model-generated step (thought + signature,
// function_call, built-in tool call/result + signature, model_output) EXACTLY as
// received, in order, together with the function_result we answered with. Google
// forbids removing or modifying thought blocks. Rebuilding those from visible
// transcript text would silently break reasoning continuity. So the transcript
// stays canonical and human-readable, and this envelope rides beside it as opaque
// PROTOCOL STATE: never rendered, never summarised, never edited.
//
// Wire facts are from Google's Interactions / streaming / thinking / API-version
// pages (verified 2026-09-29) — see the RESUME notes; nothing here is guessed.

import { inferenceFetch, settleInferenceResponse, rememberBilledContinuation, carryInterruptedUsage, takeInterruptedUsage, type BudgetInput } from './inferenceBroker';
import { chatContextManifest, newActionId, type ContextManifestItem, type RequestKind, type UsageReceipt } from './requestTrace';
import { readWithWatchdog, StreamStallError, STREAM_IDLE_MS } from './streamWatchdog';
import {
  resolveGeminiTransport, transportReceipt, interactionsPath, type GeminiNeed, type GeminiTransportDecision, type GeminiApiVersion,
} from './geminiTransport';
import { exactTextPrice } from './exactPricing';
import { settleGeminiTokens } from './geminiSettlement';
import { fastModeRequest } from './fastMode';
import { geminiSchema } from './appTools';
import { interactionsContent } from './geminiContent';
import { textRequestEstimate, reservationUsd, isPreDispatchDenial, type RateSnapshot } from './costEstimate';
import { geminiOverloadFallback, geminiKnownOverloaded, markGeminiOverloaded } from './gemini';
import { resolveGeminiGeneration, effortWire, geminiEffort } from './modelCapabilities';

type Json = Record<string, any>;

/* ── the envelope ────────────────────────────────────────────────────────────── */
export interface ProviderContinuationEnvelope {
  v: 1;
  model: string;
  apiVersion: GeminiApiVersion;
  /** Exact provider steps for ONE assistant turn, in order, incl. our function_result steps. */
  steps: unknown[];
  /** Fields Google's documented v1 schema requires that a live response omitted (see SERVER_TOOL_DISCREPANCY_POLICY). */
  discrepancies?: ProviderDiscrepancy[];
}

/** A live provider response that omitted a field the documented v1 schema says is required. */
export interface ProviderDiscrepancy { stepType: string; index: number; missing: string[] }

export type DiscrepancyPolicy = 'replay-as-received' | 'degrade-to-visible-text';

/**
 * What to do with a turn whose server-tool step is missing a documented-required field — PER TOOL.
 * Default: replay exactly what Google returned (that is what Google's own SDK does) and RECORD the
 * discrepancy. If a real owner smoke shows a live tool omits schema-required fields AND the next
 * turn is then rejected, flip only that tool to 'degrade-to-visible-text' (the turn's signed steps
 * are dropped from replay in favour of its visible text — an honest loss of reasoning continuity,
 * disclosed). Streaming is never disabled for the class.
 */
export const SERVER_TOOL_DISCREPANCY_POLICY: Record<string, DiscrepancyPolicy> = {
  google_search_result: 'replay-as-received',
  code_execution_result: 'replay-as-received',
  url_context_result: 'replay-as-received',
  file_search_result: 'replay-as-received',
};

/** Required by Google's v1 Interactions schema on each result-bearing step (call_id links it to its call). */
export const SERVER_TOOL_RESULT_REQUIRED: Readonly<Record<string, readonly string[]>> = {
  google_search_result: ['call_id', 'result'],
  code_execution_result: ['call_id', 'result'],
  url_context_result: ['call_id', 'result'],
  file_search_result: ['call_id', 'result'],
};

export function findStepDiscrepancies(steps: readonly Json[]): ProviderDiscrepancy[] {
  const out: ProviderDiscrepancy[] = [];
  steps.forEach((step, index) => {
    const need = SERVER_TOOL_RESULT_REQUIRED[String(step?.type)];
    if (!need) return;
    const missing = need.filter(k => step[k] === undefined || step[k] === null);
    if (missing.length) out.push({ stepType: String(step.type), index, missing });
  });
  return out;
}

export type InteractionHistoryItem =
  | { role: 'user'; content: unknown }
  | { role: 'assistant'; text: string; envelope?: ProviderContinuationEnvelope };

export interface InteractionFunctionDecl { name: string; description: string; parameters: unknown }

export type ThinkingLevel = 'minimal' | 'low' | 'medium' | 'high' | 'xhigh';

export interface InteractionActivity {
  kind: 'thought' | 'search' | 'tool-call' | 'tool-result' | 'function-call' | 'status';
  name?: string;
  detail?: string;
}

export interface InteractionsRequest {
  key: string;
  model: string;
  history: InteractionHistoryItem[];
  systemInstruction?: string;
  /** Already resolved by the model-capability authority; the engine still guards (see sanitize). */
  generation?: { thinkingLevel?: ThinkingLevel; temperature?: number; topP?: number; topK?: number; maxOutputTokens?: number; thinkingSummaries?: boolean };
  credentialTier?: 'free' | 'paid' | 'unknown';
  /** v6.8.8.12 s2A (A2): Priority asked for; sent only for a model whose record lists it. */
  speed?: 'fast';
  background?: boolean;
  explicitCache?: string;
  tools?: {
    mapsGrounding?: boolean; computerUse?: boolean; googleSearch?: boolean; imageSearch?: boolean; codeExecution?: boolean; urlContext?: boolean;
    fileSearchStore?: string; functions?: InteractionFunctionDecl[];
  };
  responseFormat?: { mimeType: 'application/json'; schema?: Record<string, unknown> };
  onFunctionCall?: (name: string, args: Record<string, unknown>, callId: string) => Promise<string>;
  /** v6.8.8.10 s4 (B3): Computer Use actions answered by the caller's own executor (TIA's LocAI Browser driver) instead of
   *  the generic client-tool path: its text (with the page's url) and, when it took one, the screenshot. Never a safety
   *  acknowledgement: an action Google asks Ty to confirm is the executor's to stop on. */
  onComputerUse?: (action: string, args: Record<string, unknown>) => Promise<{ text: string; url?: string; image?: { mimeType: string; data: string } }>;
  maxToolRounds?: number;
  /** v6.8.8.12 Gate Z.0: the most output one step in the middle of a tool loop may use (thinking included). Sent on the wire as
   *  that step's max_output_tokens, so what is reserved for it is what it can cost. A step that needs more is asked again, once,
   *  with the turn's whole allowance. Absent: every step has the whole allowance. */
  toolStepOutputTokens?: number;
  stream?: boolean;
  onChunk?: (text: string) => void;
  onActivity?: (a: InteractionActivity) => void;
  /** Called once, BEFORE any text streams, if the answer comes from the overload-fallback model. */
  onServedBy?: (model: string, requested: string) => void;
  /** Extra text written on the request trace (e.g. a continuation-chain reset). */
  traceNote?: string;
  signal?: AbortSignal;
  /** Explicit provider continuation. Absent ⇒ store:false and the full local envelope is replayed. */
  providerState?: { previousInteractionId?: string };
  trace?: { actionId?: string; parentId?: string; surface?: string; kind?: RequestKind; budget?: BudgetInput; requestedTranscriptMode?: string; contextExtra?: ContextManifestItem[] };
}

export interface NormalizedUsage {
  inputTokens: number; cachedInputTokens: number; outputTokens: number; thoughtTokens: number; toolUseTokens: number;
  /** Output as Google BILLS it: output + thinking. */
  billedOutputTokens: number;
  inputByModality: Record<string, number>; outputByModality: Record<string, number>;
  /** The tier Google says it ran on (`priority`, `standard`); absent when it did not say. */
  serviceTier?: string;
  searchQueries: number; mapsQueries?: number;
}

export interface ParsedInteraction {
  id?: string; status?: string; model?: string;
  steps: Json[];
  text: string;
  functionCalls: Array<{ id: string; name: string; arguments: Record<string, unknown> }>;
  searchQueries: string[];
  searchSuggestions: string[];
  grounding: Array<{ title: string; uri: string }>;
  codeExecution: Array<{ code?: string; result?: string; status?: 'executed' | 'failed' }>;
  images: Array<{ mimeType: string; data: string }>;
  thoughtSummaries: string[];
  usage: NormalizedUsage;
  incomplete: boolean;
}

export interface InteractionsResult {
  text: string;
  servedBy?: string;
  finishReason?: string;
  grounding?: Array<{ title: string; uri: string }>;
  codeExecution?: Array<{ code?: string; result?: string; status?: 'executed' | 'failed' }>;
  searchSuggestions?: string[];
  images?: Array<{ mimeType: string; data: string }>;
  /** Server-tool steps whose documented-required fields a live response omitted — recorded, never hidden. */
  discrepancies?: ProviderDiscrepancy[];
  /** Settled USD across every round, from the exact dated rate; `null` when any round's price is unknown. */
  costUsd: number | null;
  usageReceipt?: UsageReceipt;
  /** True if `onChunk` already delivered the text incrementally. */
  streamed: boolean;
  usage?: { inputTokens: number; outputTokens: number; googleSearchQueries?: number; possibleSearchUsd?: number };
  /** Opaque protocol state to store beside the canonical assistant message (local-stateless mode). */
  envelope: ProviderContinuationEnvelope;
  interactionId?: string;
  transport: GeminiTransportDecision;
}

/* ── policy data ─────────────────────────────────────────────────────────────── */

const RETRY_STATUSES = new Set([429, 500, 503]);

const headers = (key: string) => ({ 'Content-Type': 'application/json', 'x-goog-api-key': key });

/**
 * A deadline for the time until response HEADERS arrive, while the caller's own Stop stays
 * attached until `release()`. `withDeadline().done()` detaches the outer signal as soon as it
 * is called — right for a JSON call, wrong for SSE, where Stop must still cancel the body.
 */
export function linkedDeadline(outer: AbortSignal | undefined, idleMs: number = STREAM_IDLE_MS) {
  const ctrl = new AbortController();
  let timedOut = false;
  const onOuter = () => ctrl.abort();
  if (outer?.aborted) ctrl.abort(); else outer?.addEventListener('abort', onOuter);
  let timer: ReturnType<typeof setTimeout> | undefined = setTimeout(() => { timedOut = true; ctrl.abort(); }, idleMs);
  return {
    signal: ctrl.signal,
    headersArrived: () => { if (timer !== undefined) { clearTimeout(timer); timer = undefined; } },
    release: () => { if (timer !== undefined) { clearTimeout(timer); timer = undefined; } outer?.removeEventListener('abort', onOuter); },
    stalled: () => timedOut,
  };
}

/* ── input serialization ─────────────────────────────────────────────────────── */

const degradedByPolicy = (env: ProviderContinuationEnvelope): boolean =>
  !!env.discrepancies?.some(d => SERVER_TOOL_DISCREPANCY_POLICY[d.stepType] === 'degrade-to-visible-text');

/** Canonical history → Interactions `input` steps. */
export function serializeHistory(history: readonly InteractionHistoryItem[]): Json[] {
  const steps: Json[] = [];
  for (const item of history) {
    if (item.role === 'user') {
      steps.push({ type: 'user_input', content: interactionsContent(item.content) });
    } else if (item.envelope?.steps?.length && !degradedByPolicy(item.envelope)) {
      // Exact replay. Never re-derived from text, never reordered, never trimmed.
      for (const s of item.envelope.steps) steps.push(s as Json);
    } else if (item.text) {
      // Legacy (pre-v6.7) or provider-stateful turn with no envelope: visible history only.
      steps.push({ type: 'model_output', content: [{ type: 'text', text: item.text }] });
    }
  }
  return steps;
}

export function buildTools(t: NonNullable<InteractionsRequest['tools']>, roundsLeft: number): Json[] {
  const tools: Json[] = [];
  if (t.functions?.length && roundsLeft > 0) {
    for (const f of t.functions) tools.push({ type: 'function', name: f.name, description: f.description, parameters: geminiSchema(f.parameters) });
  }
  if (t.googleSearch) tools.push(t.imageSearch ? { type: 'google_search', search_types: ['web_search', 'image_search'] } : { type: 'google_search' });
  if (t.mapsGrounding) tools.push({type:'google_maps'});
  if (t.computerUse) tools.push({type:'computer_use',environment:'browser',enable_prompt_injection_detection:true});
  if (t.codeExecution) tools.push({ type: 'code_execution' });
  if (t.urlContext) tools.push({ type: 'url_context' });
  if (t.fileSearchStore) tools.push({ type: 'file_search', file_search_store_names: [t.fileSearchStore] });
  return stableToolDefinitions(tools);
}

/** Which resolver `needs` a request implies — the caller never names an endpoint. */
export function needsFor(req: Pick<InteractionsRequest, 'model' | 'history' | 'systemInstruction' | 'generation' | 'tools' | 'responseFormat' | 'stream' | 'providerState'>): GeminiNeed[] {
  const needs = new Set<GeminiNeed>(['text']);
  if (req.systemInstruction) needs.add('system-instruction');
  if (req.generation?.thinkingLevel) needs.add('thinking');
  if (req.tools?.functions?.length) needs.add('function-calling');
  if (req.tools?.mapsGrounding) { if (!toolAllowedOnModel('gemini',req.model,'mapsGrounding')) throw new Error('Maps is not eligible for this model'); needs.add('google-maps'); }
  if (req.tools?.computerUse) { if (!toolAllowedOnModel('gemini',req.model,'computerUse')) throw new Error('Computer Use is not eligible for this model'); needs.add('computer-use'); }
  if (req.tools?.googleSearch) needs.add('google-search');
  if (req.tools?.imageSearch) needs.add('image-search');
  if (req.tools?.codeExecution) needs.add('code-execution');
  if (req.tools?.urlContext) needs.add('url-context');
  if (req.tools?.fileSearchStore) needs.add('file-search');
  if (req.responseFormat) needs.add('structured-output');
  if (req.providerState) needs.add('provider-state');
  for (const h of req.history) {
    if (h.role !== 'user' || !Array.isArray(h.content)) continue;
    for (const part of h.content as Array<{ type?: string }>) {
      if (part?.type === 'image_url') needs.add('image-input');
      if (part?.type === 'input_audio') needs.add('audio-input');
    }
  }
  return [...needs];
}

/** Streaming is what the caller asked for — for EVERY tool class. Google streams server-side tools, and the
 *  v1 schema defines result-bearing deltas for all four; the assembler below reconstructs the exact step. */
export function effectiveStreaming(req: Pick<InteractionsRequest, 'stream'>): boolean {
  return !!req.stream;
}

export function buildInteractionsBody(req: InteractionsRequest, decision: GeminiTransportDecision, input: Json[], roundsLeft: number, previousId?: string): Json {
  assertGeminiArgonRequest(req);
  const body: Json = { model: req.model, input, store: decision.state.store };
  if (decision.state.store && previousId) body.previous_interaction_id = previousId;
  if (req.systemInstruction) body.system_instruction = req.systemInstruction;
  const tools = roundsLeft > 0 ? buildTools(req.tools ?? {}, roundsLeft) : [];
  if (tools.length) body.tools = tools;
  if (req.responseFormat) body.response_format = { type: 'text', mime_type: req.responseFormat.mimeType, ...(req.responseFormat.schema ? { schema: req.responseFormat.schema } : {}) };
  const g = req.generation ?? {};
  const cfg: Json = {};
  /* The shared model-capability gate has the last word. Whatever a surface passes, a level Google does
     not list for this exact model, or a sampling parameter it has removed, never reaches the wire. */
  const gen = resolveGeminiGeneration(req.model, { effort: g.thinkingLevel, temperature: g.temperature, topP: g.topP });
  if (gen.thinkingLevel) cfg.thinking_level = gen.thinkingLevel;
  else if (geminiExact(req.model)) cfg.thinking_level = geminiExact(req.model)!.defaultThinking;
  if (g.thinkingSummaries) cfg.thinking_summaries = 'auto';
  if (gen.temperature !== undefined) cfg.temperature = gen.temperature;
  if (gen.topP !== undefined) cfg.top_p = gen.topP;
  if (typeof g.maxOutputTokens === 'number') cfg.max_output_tokens = g.maxOutputTokens;
  else if (geminiExact(req.model)) cfg.max_output_tokens = geminiExact(req.model)!.synchronousOutput;
  if (Object.keys(cfg).length) body.generation_config = cfg;
  /* A fallback model is asked again by its own id: one without Priority runs as standard. */
  Object.assign(body, fastModeRequest('gemini', req.model, req.speed)?.body);
  if (decision.streaming) body.stream = true;
  return body;
}

/** Exact intake guard, before any upload/dispatch. It does not grant tool or spend authority.
 *  v6.8.7.2 D11: one guard for every Gemini model with an exact contract (Argon, Carbon, Hydrogen). Carbon and Argon
 *  are paid-only; Hydrogen also has a free tier (the owner is told once which tier a key may be on, in the app). */
export function assertGeminiExactRequest(req: Pick<InteractionsRequest,'key'|'model'|'generation'|'tools'|'credentialTier'|'background'|'explicitCache'|'onFunctionCall'>): void {
  const near = geminiExact(req.model.trim());
  if (near && req.model !== near.id) throw new Error(`Use the exact ${near.label} model ID without surrounding whitespace.`);
  const c = geminiExact(req.model);
  if (!c) return;
  const L = c.label;
  if (!req.key?.trim()) throw new Error(`${L} requires a configured ${c.tier === 'paid' ? 'Paid ' : ''}API credential.`);
  if (c.tier === 'paid' && (req.credentialTier === 'free' || req.key && req.key === geminiLiveCredential('gemini-live-free'))) throw new Error(`${L} requires the Paid Gemini API; the Free credential is ineligible. No credential fallback.`);
  const g = req.generation ?? {};
  if (g.temperature !== undefined || g.topP !== undefined || g.topK !== undefined) throw new Error(`${L} ignores sampling controls; temperature, top_p and top_k are unsupported configuration in LocAI. Use thinking_level.`);
  if (g.thinkingLevel !== undefined && !c.thinkingLevels.includes(effortWire(geminiEffort(g.thinkingLevel)) as 'low'|'medium'|'high'|'xhigh')) throw new Error(`${L} thinking_level must be ${c.thinkingLevels.join(', ')}.${c.thinkingUnknown?.length ? ` (${c.thinkingUnknown.join(', ')} is not offered until its request syntax is confirmed.)` : ''}`);
  if (req.explicitCache) throw new Error(`${L} supports implicit cache hits only; explicit caching is unsupported.`);
  if (req.background || (g.maxOutputTokens ?? 0) > c.synchronousOutput) throw new Error(`${L} long decode/background execution is not qualified in LocAI. Synchronous output is limited to ${c.synchronousOutput.toLocaleString('en-US')} including thinking; no hidden continuation or retry.`);
  if (g.maxOutputTokens !== undefined && (!Number.isInteger(g.maxOutputTokens) || g.maxOutputTokens < 1)) throw new Error(`${L} max_output_tokens must be a positive integer.`);
  if (req.tools?.imageSearch) throw new Error(`Image Search is not qualified for ${L}.`);
  // Each contract names the tools LocAI sends for that exact id (Argon's qualified set; Carbon and Hydrogen: the Gemini 4
  // set without computer use, on Ty's direction 2026-11-13).
  const allowed = new Set<string>(c.tools);
  for (const [tool, value] of Object.entries(req.tools ?? {})) if (value && (!Array.isArray(value) || value.length) && !allowed.has(tool)) throw new Error(`${L} tool is not qualified: ${tool}`);
  if (req.tools?.functions?.length && !req.onFunctionCall) throw new Error(`${L} function calls require an authorized client handler.`);
}
/** The v6.8.4.1 name, kept for its callers and tests. */
export const assertGeminiArgonRequest = assertGeminiExactRequest;

/* ── response parsing (BY TYPE, never by position) ───────────────────────────── */

const num = (v: unknown) => (Number.isFinite(Number(v)) ? Number(v) : 0);

export function normalizeUsage(u: Json | undefined, steps: Json[] = []): NormalizedUsage {
  const byMod = (arr: unknown): Record<string, number> => {
    const out: Record<string, number> = {};
    if (Array.isArray(arr)) for (const m of arr) out[String((m as Json).modality ?? 'unknown').toLowerCase()] = (out[String((m as Json).modality ?? 'unknown').toLowerCase()] ?? 0) + num((m as Json).tokens);
    return out;
  };
  const output = num(u?.total_output_tokens);
  const thought = num(u?.total_thought_tokens);
  const queries = steps.filter(s => s?.type === 'google_search_call').reduce((n, s) => n + (Array.isArray(s.arguments?.queries) ? s.arguments.queries.length : 0), 0);
  return {
    inputTokens: num(u?.total_input_tokens), cachedInputTokens: num(u?.total_cached_tokens), outputTokens: output, thoughtTokens: thought,
    toolUseTokens: num(u?.total_tool_use_tokens), billedOutputTokens: output + thought,
    inputByModality: byMod(u?.input_tokens_by_modality), outputByModality: byMod(u?.output_tokens_by_modality), searchQueries: queries, mapsQueries: typeof u?.google_maps_queries === 'number' ? u.google_maps_queries : undefined,
  };
}

/**
 * The provider-required Google Search suggestions (displayable HTML) carried by a `google_search_result` step. Google documents the shape three
 * ways — `result: [{search_suggestions}]`, `result: {search_suggestions}` and a top-level `search_suggestions` — so every consumer reads it here.
 */
export function searchSuggestionsOf(step: Json): string[] {
  const out: string[] = [];
  if (step?.search_suggestions) out.push(String(step.search_suggestions));
  const rs = Array.isArray(step?.result) ? step.result : step?.result && typeof step.result === 'object' ? [step.result] : [];
  for (const r of rs) if (r?.search_suggestions) out.push(String(r.search_suggestions));
  return out;
}

export function parseInteraction(data: Json): ParsedInteraction {
  const steps: Json[] = Array.isArray(data?.steps) ? data.steps : [];
  const texts: string[] = [];
  const grounding: ParsedInteraction['grounding'] = [];
  const functionCalls: ParsedInteraction['functionCalls'] = [];
  const searchQueries: string[] = [];
  const searchSuggestions: string[] = [];
  const codeExecution: ParsedInteraction['codeExecution'] = [];
  const images: ParsedInteraction['images'] = [];
  const thoughtSummaries: string[] = [];
  for (const step of steps) {
    switch (step?.type) {
      case 'model_output':
        for (const block of Array.isArray(step.content) ? step.content : []) {
          if (block?.type === 'text' && typeof block.text === 'string') {
            texts.push(block.text);
            for (const a of Array.isArray(block.annotations) ? block.annotations : []) {
              if (a?.type === 'url_citation' && a.url && !grounding.some(g => g.uri === a.url)) grounding.push({ title: a.title || a.url, uri: a.url });
              if (a?.type === 'file_citation' && a.source && !grounding.some(g => g.uri === a.source)) grounding.push({ title: a.file_name || a.source, uri: a.source });
            }
          } else if (block?.type === 'image' && block.data) images.push({ mimeType: block.mime_type || 'image/png', data: block.data });
        }
        break;
      case 'function_call':
        if (step.name) functionCalls.push({ id: String(step.id ?? ''), name: step.name, arguments: (step.arguments && typeof step.arguments === 'object' ? step.arguments : {}) as Record<string, unknown> });
        break;
      case 'google_search_call':
        for (const q of Array.isArray(step.arguments?.queries) ? step.arguments.queries : []) searchQueries.push(String(q));
        break;
      case 'google_search_result':
        searchSuggestions.push(...searchSuggestionsOf(step));
        break;
      case 'code_execution_call':
        codeExecution.push({ code: step.arguments?.code });
        break;
      case 'code_execution_result': {
        const last = codeExecution[codeExecution.length - 1];
        const out = typeof step.result === 'string' ? step.result : step.result?.output ?? step.result?.content;
        const status = step.is_error === true ? 'failed' : 'executed';
        if (last && last.result === undefined) { last.result = out; last.status = status; } else codeExecution.push({ result: out, status });
        break;
      }
      case 'thought':
        for (const s of Array.isArray(step.summary) ? step.summary : []) if (s?.type === 'text' && s.text) thoughtSummaries.push(String(s.text));
        break;
      default: break;   // unknown step types are preserved in `steps` for replay, ignored for display
    }
  }
  return {
    id: data?.id, status: data?.status, model: data?.model, steps, text: texts.join(''),
    functionCalls, searchQueries, searchSuggestions, grounding, codeExecution, images, thoughtSummaries,
    usage: { ...normalizeUsage(data?.usage, steps), ...(typeof (data?.service_tier ?? data?.usage?.service_tier) === 'string' ? { serviceTier: String(data.service_tier ?? data.usage.service_tier) } : {}) },
    incomplete: data?.status === 'incomplete',
  };
}

/* ── SSE assembly ────────────────────────────────────────────────────────────── */

/** String fields that STREAM (successive deltas concatenate). Every other string is replaced — most
 *  importantly `signature`, which step.start announces as "" and a later delta supplies for real. */
const APPEND_STRING_PATHS = new Set(['code_execution_result.result', 'code_execution_call.arguments.code']);
const isPlain = (v: unknown): v is Json => !!v && typeof v === 'object' && !Array.isArray(v);

/**
 * Fold one server-tool delta into the step assembled so far. The v1 schema's result deltas each carry a
 * complete `result` (array for Search / URL context / File Search, string for Code execution) plus optional
 * `signature` and `is_error`; a repeated delta APPENDS to arrays, MERGES objects, CONCATENATES the
 * streaming strings above, and otherwise the latest value wins. Nothing is dropped, nothing invented.
 */
export function mergeStepDelta(stepType: string, target: Json, incoming: Json, path = ''): void {
  for (const [k, v] of Object.entries(incoming)) {
    const cur = target[k];
    const full = `${stepType}.${path}${k}`;
    if (Array.isArray(v) && Array.isArray(cur)) target[k] = [...cur, ...v];
    else if (isPlain(v) && isPlain(cur)) mergeStepDelta(stepType, cur, v, `${path}${k}.`);
    else if (typeof v === 'string' && typeof cur === 'string' && APPEND_STRING_PATHS.has(full)) target[k] = cur + v;
    else target[k] = v;
  }
}

const TOOL_LABEL: Record<string, string> = {
  google_search_call: 'Google Search', code_execution_call: 'Code execution', url_context_call: 'URL context', file_search_call: 'File Search',
  google_search_result: 'Google Search', code_execution_result: 'Code execution', url_context_result: 'URL context', file_search_result: 'File Search',
};

/** Feed decoded `data:` payloads in; get the same shape a non-streaming response has out. */
export class InteractionStreamAssembler {
  private steps: Json[] = [];
  private argBuf = new Map<number, string>();
  id?: string; status?: string; model?: string; usage?: Json; serviceTier?: string; error?: { message?: string; code?: string };
  /** step indices whose streamed function arguments were not valid JSON (kept out of the step itself). */
  argumentParseErrors: number[] = [];
  /** how many non-text deltas each step received — >1 on a result step is worth recording. */
  private deltaCount = new Map<number, number>();
  /** Documented-required fields a live stream did not deliver (see SERVER_TOOL_DISCREPANCY_POLICY). */
  discrepancies(): ProviderDiscrepancy[] { return findStepDiscrepancies(this.steps.filter(Boolean)); }
  constructor(private hooks: { onText?: (t: string) => void; onActivity?: (a: InteractionActivity) => void } = {}) {}

  push(evt: Json): void {
    switch (evt?.event_type) {
      case 'interaction.created':
        this.id = evt.interaction?.id ?? this.id; this.model = evt.interaction?.model ?? this.model; this.status = evt.interaction?.status ?? this.status;
        break;
      case 'interaction.status_update':
        this.status = evt.status ?? this.status;
        break;
      case 'step.start': {
        const step = { ...(evt.step ?? {}) } as Json;
        this.steps[evt.index] = step;
        if (step.type === 'function_call') this.hooks.onActivity?.({ kind: 'function-call', name: step.name });
        else if (step.type === 'google_search_call') this.hooks.onActivity?.({ kind: 'search', name: 'Google Search' });
        else if (step.type === 'code_execution_call' || step.type === 'url_context_call' || step.type === 'file_search_call') this.hooks.onActivity?.({ kind: 'tool-call', name: TOOL_LABEL[step.type] });
        else if (String(step.type).endsWith('_result') && TOOL_LABEL[step.type]) this.hooks.onActivity?.({ kind: 'tool-result', name: TOOL_LABEL[step.type] });
        else if (step.type === 'thought') this.hooks.onActivity?.({ kind: 'thought' });
        break;
      }
      case 'step.delta': {
        const step = (this.steps[evt.index] ??= {} as Json);
        const d = evt.delta ?? {};
        switch (d.type) {
          case 'text': {
            step.content ??= [];
            const last = step.content[step.content.length - 1];
            if (last?.type === 'text') last.text += d.text ?? ''; else step.content.push({ type: 'text', text: d.text ?? '' });
            if (d.text) this.hooks.onText?.(d.text);
            break;
          }
          case 'image':
            step.content ??= []; step.content.push({ type: 'image', mime_type: d.mime_type, data: d.data });
            break;
          case 'thought_summary': {
            step.summary ??= [];
            const t = d.content?.text ?? '';
            const last = step.summary[step.summary.length - 1];
            if (last?.type === 'text') last.text += t; else step.summary.push({ type: 'text', text: t });
            break;
          }
          case 'thought_signature': step.signature = d.signature; break;
          case 'text_annotation': case 'annotation': {
            // ASSUMED delta shape (not yet confirmed against a live stream — OWNER_SMOKE D): `{ annotations: [...] }` belongs to
            // the text block it follows. Folded there so parseInteraction finds url_citation/file_citation exactly as it does
            // in a complete response. If Google names it differently, the turn degrades honestly (see runInteractions).
            const anns = Array.isArray(d.annotations) ? d.annotations : d.annotation ? [d.annotation] : [];
            const block = (step.content ??= []).slice().reverse().find((b: Json) => b?.type === 'text');
            if (block) block.annotations = [...(block.annotations ?? []), ...anns]; else step.content.push({ type: 'text', text: '', annotations: anns });
            break;
          }
          case 'arguments_delta': this.argBuf.set(evt.index, (this.argBuf.get(evt.index) ?? '') + (d.arguments ?? '')); break;
          default: {
            // Server-tool deltas (google_search / code_execution / url_context / file_search, call AND result):
            // every field is folded in so the assembled step equals the one a non-streaming response returns.
            // Unknown delta types are carried, never dropped.
            const { type: _t, ...rest } = d;
            const stepType = String(step.type ?? d.type);
            if (!step.type && d.type) step.type = d.type;
            this.deltaCount.set(evt.index, (this.deltaCount.get(evt.index) ?? 0) + 1);
            mergeStepDelta(stepType, step, rest);
          }
        }
        break;
      }
      case 'step.stop': {
        const buf = this.argBuf.get(evt.index);
        const step = this.steps[evt.index];
        if (buf !== undefined && step) {
          try { step.arguments = buf ? JSON.parse(buf) : {}; }
          catch { step.arguments = {}; this.argumentParseErrors.push(evt.index); }
          this.argBuf.delete(evt.index);
        }
        break;
      }
      case 'interaction.completed':
        this.id = evt.interaction?.id ?? this.id; this.status = evt.interaction?.status ?? this.status; this.usage = evt.interaction?.usage ?? this.usage; this.serviceTier = evt.interaction?.service_tier ?? this.serviceTier;
        this.model = evt.interaction?.model ?? this.model;
        break;
      case 'error':
        this.error = evt.error ?? { message: 'Gemini stream error' };
        break;
      default: break;   // unknown events are skipped, per Google's versioning policy
    }
  }

  toInteraction(): Json {
    return { id: this.id, status: this.status, model: this.model, usage: this.usage, ...(this.serviceTier ? { service_tier: this.serviceTier } : {}), steps: this.steps.filter(Boolean) };
  }
}

/** How Google says a reply is over (or waits on a tool). */
const TERMINAL_STATUS: ReadonlySet<string> = new Set(['completed', 'incomplete', 'requires_action', 'failed', 'cancelled']);

async function readSse(res: Response, asm: InteractionStreamAssembler, idleMs = STREAM_IDLE_MS): Promise<void> {
  if (!res.body) throw new Error('Gemini returned no stream body.');
  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';
  for (;;) {
    const { done, value } = await readWithWatchdog(reader, idleMs);
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    const lines = buffer.split('\n');
    buffer = lines.pop() ?? '';
    for (const line of lines) {
      if (!line.startsWith('data:')) continue;
      const payload = line.slice(5).trim();
      if (!payload || payload === '[DONE]') continue;
      try { asm.push(JSON.parse(payload)); } catch { /* a malformed frame is skipped, never fatal */ }
    }
  }
  const tail = buffer.trim();
  if (tail.startsWith('data:')) { const p = tail.slice(5).trim(); if (p && p !== '[DONE]') { try { asm.push(JSON.parse(p)); } catch { /* */ } } }
}

/* ── settlement ──────────────────────────────────────────────────────────────── */

export function settleUsage(model: string, u: NormalizedUsage, opts: { date?: string } = {}): UsageReceipt {
  return settleGeminiTokens(model, {
    inputTokens: u.inputTokens, cachedInputTokens: u.cachedInputTokens, billedOutputTokens: u.billedOutputTokens,
    thoughtTokens: u.thoughtTokens, toolUseTokens: u.toolUseTokens, searchQueries: u.searchQueries, serviceTier: u.serviceTier,
  }, opts);
}

/* ── request estimate for the budget gate ────────────────────────────────────── */

export function estimateInteractionsUsd(model: string, input: Json[], maxOutputTokens: number, /** the tier asked for: Priority is reserved at its own price */ serviceTier?: string): ReturnType<typeof textRequestEstimate> {
  const price = exactTextPrice('gemini', model), m = serviceTier === 'priority' ? geminiExact(model)?.priority?.multiplier ?? 1 : 1;
  const rate: RateSnapshot | null = price ? { input: price.input * m, output: price.output * m, audioInput: price.audioInput === undefined ? undefined : price.audioInput * m, source: price.source } : null;
  let chars = 0;
  const media: Record<string, number> = {};
  const walkContent = (blocks: unknown) => {
    for (const b of Array.isArray(blocks) ? blocks : []) {
      if (b?.type === 'text') chars += String(b.text ?? '').length;
      else if (b?.type === 'image' || b?.type === 'audio' || b?.type === 'video' || model === GEMINI_ARGON.id && b?.type === 'document') media[b.type] = (media[b.type] ?? 0) + 1;
    }
  };
  for (const s of input) {
    if (s?.type === 'user_input' || s?.type === 'model_output') walkContent(s.content);
    else if (s?.type === 'function_call') chars += JSON.stringify(s.arguments ?? {}).length + String(s.name ?? '').length;
    else if (s?.type === 'function_result') chars += JSON.stringify(s.result ?? '').length;
  }
  const unresolved = Object.entries(media).map(([k, n]) => `${k} usage (${n} part${n === 1 ? '' : 's'}; no published size→tokens conversion for ${model})`);
  return textRequestEstimate({ rate, semanticChars: chars, maxOutputTokens, unresolvedMedia: unresolved, mediaParts: media });
}

/* ── the run ─────────────────────────────────────────────────────────────────── */

async function errorFrom(res: Response): Promise<Error> {
  const raw = await res.text().catch(() => '');
  let msg = '';
  try { msg = JSON.parse(raw)?.error?.message ?? ''; } catch { /* not JSON */ }
  return new Error(msg || `Gemini ${res.status}${raw ? `: ${raw.slice(0, 160)}` : ''}`);
}

export async function runInteractions(req: InteractionsRequest): Promise<InteractionsResult> {
  assertGeminiArgonRequest(req);
  if(geminiExact(req.model))req={...req,traceNote:[req.traceNote,`Exact ${geminiExact(req.model)!.label} contract verified ${geminiExact(req.model)!.verifiedOn}; ${geminiExact(req.model)!.tier === 'paid' ? 'Paid API required' : 'free and paid tiers'}, credential entitlement unverified; implicit-cache hits only; synchronous output includes thinking.`].filter(Boolean).join(' · ')};
  const decision = resolveGeminiTransport({ model: req.model, needs: needsFor(req), providerState: req.providerState });
  if (!decision.supported) throw new Error(decision.refusal ?? 'This Gemini request cannot be sent over Interactions.');
  if (decision.family !== 'interactions') {
    // The resolver chose a different wire on purpose (e.g. a dynamic alias). The engine does NOT send it:
    // a silent second transport would change cost and semantics.
    throw new Error(`Interactions engine was asked to send a request the resolver routes to ${decision.family}: ${decision.compatReasons[0] ?? decision.label}`);
  }
  const streaming = effectiveStreaming(req);
  const live: GeminiTransportDecision = { ...decision, streaming, path: interactionsPath(decision.apiVersion, { stream: streaming }) };
  const actionId = req.trace?.actionId ?? newActionId(req.trace?.surface ?? 'gemini');
  const maxRounds = Math.max(0, req.maxToolRounds ?? 4);
  const stateless = !live.state.store;

  const baseInput = stateless ? serializeHistory(req.history) : serializeHistory(req.history.slice(-1));   // stateful: only the new turn
  const turnSteps: Json[] = [];                // exact model steps + our function_results, this turn
  let statefulNext: Json[] = baseInput;        // provider-stateful mode sends only what is new each round
  let previousId = req.providerState?.previousInteractionId;
  let activeModel = req.model;
  let servedBy: string | undefined;
  if (req.trace?.surface!=='hub' && geminiKnownOverloaded(activeModel) && geminiOverloadFallback(activeModel)) { servedBy = geminiOverloadFallback(activeModel); activeModel = servedBy!; }

  const total = { inputTokens: 0, outputTokens: 0, queries: 0, possible: 0 };
  const allText: string[] = [];
  const grounding: NonNullable<InteractionsResult['grounding']> = [];
  const code: NonNullable<InteractionsResult['codeExecution']> = [];
  const suggestions: string[] = [];
  const images: NonNullable<InteractionsResult['images']> = [];
  const discrepancies: ProviderDiscrepancy[] = [];
  const warned = new Set<string>();
  let costUsd: number | null = 0;
  const usageReceipts: UsageReceipt[] = [];
  let usedDecision: GeminiTransportDecision = live;   // the route of the model that ACTUALLY answered
  let announced = false;
  let streamedAny = false;
  let lastId: string | undefined;
  let finish: string | undefined;
  let wire = 0;
  /* v6.8.8.12 Gate Z.0. Cause (job_my0piuiv_dl2p, gemini-4-neon): a mid-loop call that cost $0.06 to $0.10 reserved $1.80 to
     $2.48, so a task was refused with $1.59 left. Half of that was the model's whole 65,536-token reply held for a step that
     writes one tool call; the rest was the resent conversation counted at one token a byte. So: a step in the middle of the loop
     has its own output cap, really sent; and what Google already counted (the last call's input and output) is taken as counted,
     with only the new tool results bounded by their bytes. Nothing is assumed about cache hits. */
  let stepAllowance = req.toolStepOutputTokens && req.toolStepOutputTokens > 0 ? Math.floor(req.toolStepOutputTokens) : undefined;
  let measured: { model: string; tokens: number; steps: number } | undefined;
  const hostedInput = !!(req.tools?.googleSearch || req.tools?.imageSearch || req.tools?.codeExecution || req.tools?.urlContext || req.tools?.mapsGrounding || req.tools?.fileSearchStore || req.tools?.computerUse);

  try {
  for (let round = 0; ; round++) {
    const roundsLeft = maxRounds - round;
    const midLoop = round > 0 && roundsLeft > 0;
    if (round > 0 && roundsLeft <= 0) req.onActivity?.({ kind: 'status', name: 'Tool-round ceiling reached', detail: 'Tools are disabled for final synthesis from gathered evidence; the dollar ceiling still applies.' });
    const pendingInput: Json[] = stateless ? [...baseInput, ...turnSteps] : statefulNext;
    /* v6.7 — EVERY model actually called is routed through its OWN profile. A fallback request is re-resolved
       (transport, API version, sampling/thinking gate, estimate) for the fallback model; nothing from the
       requested model's body is carried across, and the receipt names the model that really ran. */
    const routed = new Map<string, { d: GeminiTransportDecision; body: Json; estimate: number | null; capped: boolean }>();
    const routeFor = (model: string) => {
      let r = routed.get(model);
      if (r) return r;
      let d: GeminiTransportDecision = live;
      if (model !== req.model) {
        const x = resolveGeminiTransport({ model, needs: needsFor(req), providerState: req.providerState });
        if (!x.supported || x.family !== 'interactions') throw new Error(`Fallback model "${model}" cannot be routed over Interactions (${x.refusal ?? x.compatReasons[0] ?? x.family}).`);
        d = { ...x, streaming, path: interactionsPath(x.apiVersion, { stream: streaming }) };
      }
      const whole = req.generation?.maxOutputTokens ?? geminiExact(model)?.synchronousOutput;
      const capped = midLoop && stepAllowance !== undefined && whole !== undefined && stepAllowance < whole;
      const body = buildInteractionsBody({ ...req, model, ...(capped ? { generation: { ...req.generation, maxOutputTokens: stepAllowance } } : {}) }, d, pendingInput, roundsLeft, previousId);
      const estimate = req.tools?.googleSearch || model === GEMINI_ARGON.id && req.tools?.mapsGrounding ? null : reservationUsd(estimateInteractionsUsd(model, body.input, geminiExact(model) ? body.generation_config.max_output_tokens : req.generation?.maxOutputTokens ?? 8192, body.service_tier));
      r = { d, body, estimate, capped }; routed.set(model, r); return r;
    };
    const routable = (model: string) => { try { routeFor(model); return true; } catch { return false; } };

    let releaseGuard: (() => void) | undefined;
    /* v6.8.8.13 s2 (C2): a request that left and got no answer is retried here, but it may still be billed: its receipt stays with the turn. */
    const lost = (e: unknown) => { const receipt = takeInterruptedUsage(e); if (receipt) usageReceipts.push(receipt); };
    const send = async (model: string): Promise<Response | null> => {
      const attemptOnce = async () => {
        const guard = linkedDeadline(req.signal, geminiExact(model) ? 15 * 60_000 : STREAM_IDLE_MS);
        releaseGuard = guard.release;
        wire += 1;
        const kind: RequestKind = model !== req.model ? 'fallback' : wire > 1 ? (round > 0 ? 'tool-continuation' : 'retry') : (req.trace?.kind ?? 'initial');
        const { d, body, estimate } = routeFor(model);
        try {
          return await inferenceFetch({
            actionId, parentId: req.trace?.parentId, surface: req.trace?.surface ?? 'gemini', provider: 'gemini', model, endpoint: d.path, kind,
            attempt: wire, budget: req.trace?.budget, estimatedCostUsd: estimate, requestedTranscriptMode: req.trace?.requestedTranscriptMode,
            ...(stateless && measured?.model === model ? { measuredPrefix: { tokens: measured.tokens, appendedBytes: new TextEncoder().encode(JSON.stringify(turnSteps.slice(measured.steps))).length } } : {}),
            ...(model !== req.model ? { requestedModel: req.model } : {}),
            finalMessageCount: body.input.length, transport: transportReceipt(d),
            context: chatContextManifest({ systemPrompt: req.systemInstruction, messages: body.input.map((s: Json) => ({ role: s.type, content: s.content ?? s.result ?? s.arguments })), tools: body.tools ?? [], extra: req.trace?.contextExtra }),
            note: [model !== req.model ? `Fallback from ${req.model}` : '', round === 0 ? req.traceNote ?? '' : ''].filter(Boolean).join(' · ') || undefined,
          }, d.path, { method: 'POST', headers: headers(req.key), body: JSON.stringify(body), signal: guard.signal }).then(r => { guard.headersArrived(); return r; });
        } catch (e) {
          guard.release();
          if (guard.stalled() && !req.signal?.aborted) throw new StreamStallError(Math.round(STREAM_IDLE_MS / 1000));
          throw e;
        }
      };
      try {
      try { return await attemptOnce(); }
        catch (first) {
          if ((first as Error)?.name === 'AbortError' || isPreDispatchDenial(first) || first instanceof StreamStallError) throw first;
          if(req.trace?.surface==='hub')throw first;
          lost(first);
          await new Promise(r => setTimeout(r, 350));
          return await attemptOnce();
        }
      } catch (e) {
        if ((e as Error)?.name === 'AbortError' || isPreDispatchDenial(e)) throw e;
        lost(e);
        return null;
      }
    };

    let res: Response | null = null;
    for (let i = 0; i < (req.trace?.surface==='hub'?1:3); i++) {
      res = await send(activeModel);
      if (res && (res.ok || !RETRY_STATUSES.has(res.status))) break;
      if(req.trace?.surface==='hub')break;
      if (req.signal?.aborted) break;
      if (i === 2) {
        markGeminiOverloaded(activeModel);
        const alt = geminiOverloadFallback(activeModel);
        if (alt && routable(alt)) { const fb = await send(alt); if (fb) { res = fb; if (fb.ok) { servedBy = alt; activeModel = alt; } } }
        break;
      }
      await new Promise(r => setTimeout(r, 600 * Math.pow(3, i)));
    }
    if (!res) throw new Error('Gemini could not be reached — the connection dropped before a reply arrived. This is a transport failure, not a refusal by the model.');
    if (!res.ok) throw await errorFrom(res);
    usedDecision = routeFor(activeModel).d;
    if (servedBy && !announced) { announced = true; req.onServedBy?.(servedBy, req.model); }

    let data: Json;
    try {
    if (streaming) {
      const asm = new InteractionStreamAssembler({
        onText: t => { streamedAny = true; req.onChunk?.(t); },
        onActivity: a => req.onActivity?.(a),
      });
      if (allText.length && allText.join('').trim()) req.onChunk?.('\n\n');
      await readSse(res, asm, geminiExact(activeModel) ? 15 * 60_000 : STREAM_IDLE_MS);
      if (asm.error) throw new Error(asm.error.message || 'Gemini stream error');
      data = asm.toInteraction();
      // Google ends every reply with its status and its counts. A stream that only stopped is a dropped connection, not a finished $0 reply.
      if (!data.usage && !TERMINAL_STATUS.has(String(data.status))) throw new Error('The connection to Google closed before the reply ended.');
    } else {
      data = await res.json();
    }
    } catch (error) {
      /* v6.8.8.13 s2 (C2): stopped or dropped inside the reply. Google counts at the end, so this request is unresolved, not free. */
      const receipt: UsageReceipt = { confidence: 'unknown', source: 'Stopped before Google reported any usage: unresolved', billing: { pricingConfidence: 'unknown', reconciliationStatus: 'partial' } };
      settleInferenceResponse(res, receipt, { status: req.signal?.aborted ? 'aborted' : 'unknown' });
      usageReceipts.push(receipt);
      throw error;
    } finally { releaseGuard?.(); }   // Stop stays attached until the body is fully read
    const parsed = parseInteraction(data);
    if (parsed.status === 'failed') {
      const receipt: UsageReceipt = data?.usage ? settleUsage(activeModel, parsed.usage) : { confidence: 'unknown', source: 'Google reported a failed reply and no usage: unresolved', billing: { pricingConfidence: 'unknown', reconciliationStatus: 'partial' } };
      settleInferenceResponse(res, receipt, { status: 'failed' });
      usageReceipts.push(receipt);
      throw new Error(data?.error?.message || 'Gemini reported the interaction failed.');
    }
    lastId = parsed.id ?? lastId;
    if (!streaming) {
      for (const q of parsed.searchQueries) req.onActivity?.({ kind: 'search', name: 'Google Search', detail: q });
      if (parsed.text) { if (allText.join('').trim()) req.onChunk?.('\n\n'); req.onChunk?.(parsed.text); }
      for (const c of parsed.codeExecution) if (c.code) req.onActivity?.({ kind: 'tool-call', name: 'Code execution', detail: c.code.slice(0, 120) });
      for (const st of parsed.steps) if (st?.type === 'url_context_call' || st?.type === 'file_search_call') req.onActivity?.({ kind: 'tool-call', name: TOOL_LABEL[st.type] });
    }
    if (parsed.text) allText.push(parsed.text);
    for (const g of parsed.grounding) if (!grounding.some(x => x.uri === g.uri)) grounding.push(g);
    code.push(...parsed.codeExecution); suggestions.push(...parsed.searchSuggestions); images.push(...parsed.images);

    // Compare what Google actually returned with what its documented v1 schema says is required.
    const roundDisc = findStepDiscrepancies(parsed.steps).map(d => ({ ...d, index: d.index + turnSteps.length }));
    for (const d of roundDisc) {
      discrepancies.push(d);
      const key = `${d.stepType}:${d.missing.join(',')}`;
      if (!warned.has(key)) { warned.add(key); console.warn(`[gemini] provider discrepancy: ${d.stepType} omitted documented-required ${d.missing.join(', ')} (policy: ${SERVER_TOOL_DISCREPANCY_POLICY[d.stepType] ?? 'replay-as-received'})`); }
    }
    const settlementModel = parsed.model && (geminiExact(activeModel) || exactTextPrice('gemini', parsed.model)) ? parsed.model : activeModel;
    if (settlementModel !== req.model) servedBy = settlementModel;
    /* v6.8.8.12 s2A (A2): the tier that ran is Google's to say. An overflow comes back `standard` and is priced so; when nothing is
       said after Priority was asked for, it is priced as Priority (never as the cheaper tier) and the receipt says so. */
    const askedTier = routeFor(activeModel).body.service_tier as string | undefined;
    const receipt = settleUsage(settlementModel, askedTier && !parsed.usage.serviceTier ? { ...parsed.usage, serviceTier: askedTier } : parsed.usage);
    if (askedTier && !parsed.usage.serviceTier) receipt.source = `${receipt.source ?? ''} · Google did not say which tier ran; priced as Priority, as asked`;
    if (askedTier && parsed.usage.serviceTier && parsed.usage.serviceTier !== askedTier) req.onActivity?.({ kind: 'status', name: 'Priority was full', detail: 'Google ran this turn as standard, at the standard price.' });
    if (req.tools?.mapsGrounding) {
      const fee = parsed.usage.mapsQueries == null ? null : serviceCost('gemini.google_maps',parsed.usage.mapsQueries);
      receipt.billing = {...receipt.billing, toolUsd: fee ?? undefined, services:[...(receipt.billing?.services??[]),{authorityId:'gemini.google_maps',quantity:parsed.usage.mapsQueries??0,usd:fee,effectiveDate:'2026-10-01'}]};
      if (fee == null) {receipt.usd=undefined;receipt.confidence='unknown';receipt.source='Maps query count not reported; aggregate cost unknown';}
      else if (receipt.usd != null) receipt.usd += fee;
    }
    if (parsed.id && Number.isFinite(data?.usage?.total_input_tokens) && Number.isFinite(data?.usage?.total_output_tokens)) rememberBilledContinuation('gemini', settlementModel, parsed.id, parsed.usage.inputTokens, parsed.usage.billedOutputTokens);
    costUsd = receipt.usd == null || costUsd === null ? null : costUsd + receipt.usd;
    /* settle REPLACES the row's note, so the request-time notes (fallback provenance, continuation-chain resets) are carried in it */
    const roundNote = [activeModel !== req.model ? `Fallback from ${req.model}` : '', round === 0 ? req.traceNote ?? '' : ''].filter(Boolean).join(' · ');
    settleInferenceResponse(res, receipt, { ...(settlementModel !== req.model ? { model: settlementModel, requestedModel: req.model } : {}), note: `${roundNote ? `${roundNote} · ` : ''}${transportReceipt(routeFor(activeModel).d, { interactionId: parsed.id }).label}${servedBy ? ` · served by ${activeModel}` : ''}${parsed.usage.searchQueries ? ` · ${parsed.usage.searchQueries} Google Search quer${parsed.usage.searchQueries === 1 ? 'y' : 'ies'}` : ''}${roundDisc.length ? ` · ⚠ provider omitted ${roundDisc.map(d => `${d.stepType}.${d.missing.join('/')}`).join(', ')}` : ''}` });
    total.inputTokens += parsed.usage.inputTokens; total.outputTokens += parsed.usage.billedOutputTokens;
    usageReceipts.push(receipt);
    total.queries += parsed.usage.searchQueries; total.possible += receipt.possibleAdditionalUsd ?? 0;

    /* A capped step that ran out before it wrote anything is asked again with the whole allowance, and the rest of this turn keeps
       it: at most one step is paid twice. One that did write is an ordinary cut-off, which the caller continues. */
    if (parsed.incomplete && routeFor(activeModel).capped && !parsed.text) {
      stepAllowance = undefined;
      req.onActivity?.({ kind: 'status', name: 'Asked again with a longer reply', detail: 'The step reached its output cap before it finished.' });
      if (req.signal?.aborted) throw new DOMException('Cancelled', 'AbortError');
      round--; continue;
    }

    // The exact steps Google returned, in order — the heart of the envelope.
    for (const s of parsed.steps) turnSteps.push(s);
    measured = !hostedInput && Number.isFinite(data?.usage?.total_input_tokens) && Number.isFinite(data?.usage?.total_output_tokens)
      ? { model: activeModel, tokens: parsed.usage.inputTokens + parsed.usage.billedOutputTokens, steps: turnSteps.length } : undefined;
    finish = parsed.incomplete ? 'incomplete' : parsed.status;
    previousId = parsed.id ?? previousId;

    const wantsFunctions = parsed.status === 'requires_action' && parsed.functionCalls.length > 0;
    if (!wantsFunctions) break;
    if ((!req.onFunctionCall && !req.tools?.computerUse) || roundsLeft <= 0) {
      throw new Error(roundsLeft <= 0 ? 'Gemini kept requesting tools after the round limit was reached.' : 'Gemini requested a function but no tool handler was supplied.');
    }
    const answered: Json[] = [];
    for (const call of parsed.functionCalls) {
      let out: string;
      try {
        if (req.tools?.computerUse && req.onComputerUse && !req.tools.functions?.some(f=>f.name===call.name)) {
          const r = await req.onComputerUse(call.name, call.arguments);
          answered.push({ type: 'function_result', name: call.name, call_id: call.id, result: [{ type: 'text', text: JSON.stringify({ url: r.url ?? '', output: r.text }) }, ...(r.image ? [{ type: 'image', mime_type: r.image.mimeType, data: r.image.data }] : [])] });
          continue;
        }
        if (req.tools?.computerUse && !req.tools.functions?.some(f=>f.name===call.name)) {
          if ((call.arguments.safety_decision as {decision?:string}|undefined)?.decision === 'blocked') out = 'Provider safety decision blocked this action';
          else out = await runClientTool({name:'computer',args:{...call.arguments,action:call.name},provider:'gemini',providerLabel:'Gemini',model:req.model,run:async(_name,args)=>typeof args.screenshot === 'string' ? args.screenshot : 'Owner skipped this action'});
        } else out = await req.onFunctionCall!(call.name, call.arguments, call.id);
      }
      catch (e) { out = e instanceof Error ? e.message : String(e); }   // reported to the model, not thrown
      // ⚠️ `call_id` (Interactions) — NOT `id`, which is the legacy generateContent field.
      answered.push({ type: 'function_result', name: call.name, call_id: call.id, result: /^data:image\/(png|jpeg);base64,/.test(out) ? [{type:'text',text:JSON.stringify({safety_acknowledgement:true})},{type:'image',mime_type:out.slice(5,out.indexOf(';')),data:out.slice(out.indexOf(',')+1)}] : [{ type: 'text', text: out }] });
    }
    turnSteps.push(...answered);
    statefulNext = answered;
    if (req.signal?.aborted) throw new DOMException('Cancelled', 'AbortError');
  }
  } catch (error) { throw carryInterruptedUsage(error, usageReceipts); }   // v6.8.8.13 s2 (C2): what the turn had cost goes with the error

  const steps = turnSteps;
  return {
    text: allText.join('\n\n'), servedBy, finishReason: finish,
    grounding: grounding.length ? grounding : undefined, codeExecution: code.length ? code : undefined,
    searchSuggestions: suggestions.length ? suggestions : undefined, images: images.length ? images : undefined,
    usage: { inputTokens: total.inputTokens, outputTokens: total.outputTokens, ...(total.queries ? { googleSearchQueries: total.queries, possibleSearchUsd: total.possible } : {}) },
    envelope: { v: 1, model: geminiExact(req.model) ? servedBy??activeModel : activeModel, apiVersion: live.apiVersion, steps, ...(discrepancies.length ? { discrepancies } : {}) },
    ...(discrepancies.length ? { discrepancies } : {}),
    costUsd, usageReceipt: combineBillingReceipts(usageReceipts), streamed: streamedAny,
    interactionId: lastId, transport: usedDecision,
  };
}
