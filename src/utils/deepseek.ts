// ── deepseek.ts (v6.4.2 §23) — DEEPSEEK RESPONSES TRANSPORT ──────────────────
//
// THE DOCUMENTED, STATELESS RESPONSES SERIALIZER.
//
// Chat and Code reached DeepSeek through the shared OpenAI-dialect
// chat/completions path as Phase 4d scaffolding. That worked, but it did not
// match the contract the Model Profile advertises, and the differences are the
// kind that fail silently:
//
//   · STATELESS. The server stores nothing; `store` is not offered and the full
//     conversation goes on every turn. LocAI already owns durable history.
//   · A CLOSED LIST OF INPUT ITEM TYPES. Anything outside it is IGNORED, not
//     rejected — so a malformed item looks like a model that forgot its context.
//   · TOOLS: `function` plus the hosted `web_search`. EVERY OTHER BUILT-IN TOOL
//     TYPE IS SILENTLY IGNORED. Same failure shape as the v6.4.1 Kimi bug, so
//     the same guard is reused rather than reimplemented.
//   · FUNCTION NAMES must be non-empty, ≤128 chars, `^[a-zA-Z0-9_-]+$`, unique.
//   · IMAGES are accepted in `user`/`developer` messages and in tool outputs,
//     and are REJECTED (400) in `system` and `assistant` messages.
//
// Provider identity, pricing and trace are preserved: the caller passes the
// same `ChatOptions` every other sender gets, and cost resolves through
// `priceFor('deepseek', …)`, which carries the peak/off-peak tier.

import { normalizeResponseFunctionTools } from './responseTools';
import { deepSeekSettlementUsd } from './exactPricing';
import { consoleRequest, normalizeConsoleCatalog } from './providerConsole';
import { recordRawCatalog } from './modelDiscovery';

export const DEEPSEEK_BASE = '/deepseek';
export const DEEPSEEK_RESPONSES_PATH = '/v1/responses';
/** DeepSeek's OpenAI-compatible model list, the same path the provider console's preset reads. */
export const DEEPSEEK_MODELS_PATH = '/v1/models';

/* v6.8.8.5 session 4 (Gate D): DeepSeek's model list is read on the scheduled check, like the other providers'. Cause: no
   lister existed, so a model DeepSeek added was seen only if Ty read the list by hand in the provider console. The read
   goes through the console's own request builder (same proxy, same auth), and every id with the fields DeepSeek returned
   is recorded raw through recordRawCatalog; nothing here decides support. */
export async function fetchDeepSeekCatalog(key: string, signal?: AbortSignal): Promise<{ ids: string[]; error?: string }> {
  if (!key) return { ids: [], error: 'No API key saved' };
  try {
    const req = consoleRequest('deepseek', DEEPSEEK_MODELS_PATH, key);
    const res = await fetch(req.url, { ...req.init, signal });
    if (!res.ok) {
      const body = await res.text().catch(() => '');
      return { ids: [], error: `${res.status} ${res.statusText}${body ? ` — ${body.slice(0, 200)}` : ''}` };
    }
    const rows = normalizeConsoleCatalog(await res.json());
    recordRawCatalog('deepseek', rows, { endpoint: DEEPSEEK_MODELS_PATH });
    return rows.length ? { ids: rows.map(r => r.id) } : { ids: [], error: 'DeepSeek returned an empty model list' };
  } catch (e) {
    return { ids: [], error: e instanceof Error ? e.message : String(e) };
  }
}

/** Input item types the Responses API accepts. Anything else is dropped. */
export const DEEPSEEK_INPUT_TYPES = new Set([
  'message', 'function_call', 'function_call_output',
  'custom_tool_call', 'custom_tool_call_output',
  'reasoning', 'web_search_call',
]);

/** Roles the API accepts. `developer` is treated as `user` server-side. */
const ROLES = new Set(['user', 'assistant', 'system', 'developer']);

/** Only these roles may carry an image part; the others return 400. */
const IMAGE_ROLES = new Set(['user', 'developer']);

export const DEEPSEEK_FUNCTION_NAME = /^[a-zA-Z0-9_-]{1,128}$/;

export interface DeepSeekTextPart { type: 'input_text' | 'output_text'; text: string }
export interface DeepSeekImagePart { type: 'input_image'; image_url?: string; file_id?: string }
export type DeepSeekContentPart = DeepSeekTextPart | DeepSeekImagePart;

export interface DeepSeekMessageItem {
  type: 'message';
  role: string;
  content: DeepSeekContentPart[];
}

/** An input item: a message, or a tool call / tool output during continuation. */
export type DeepSeekInputItem = DeepSeekMessageItem | Record<string, unknown>;

export interface DeepSeekRequest {
  model: string;
  input: DeepSeekInputItem[];
  instructions?: string;
  stream?: boolean;
  max_output_tokens?: number;
  temperature?: number;
  reasoning?: { effort: 'none' | 'low' | 'high' | 'max' };
  tools?: Array<Record<string, unknown>>;
  /** Never `true`: the API is stateless and this app owns the history. */
  store: false;
}

interface SourceMessage {
  role: string;
  content: string | Array<{ type: string; text?: string; image_url?: { url: string } }>;
}

/**
 * Serialize this app's message list into Responses input items.
 *
 * Images are stripped from roles that cannot legally carry them, and a note is
 * returned rather than the request silently losing them — a dropped attachment
 * with no explanation reads as the model ignoring the picture.
 */
export function buildDeepSeekInput(messages: SourceMessage[]): { input: DeepSeekMessageItem[]; droppedImages: number } {
  const input: DeepSeekMessageItem[] = [];
  let droppedImages = 0;
  for (const m of messages) {
    const role = ROLES.has(m.role) ? m.role : 'user';
    const textType: DeepSeekTextPart['type'] = role === 'assistant' ? 'output_text' : 'input_text';
    const parts: DeepSeekContentPart[] = [];
    if (typeof m.content === 'string') {
      if (m.content) parts.push({ type: textType, text: m.content });
    } else {
      for (const p of m.content ?? []) {
        if (p.type === 'text' && p.text) parts.push({ type: textType, text: p.text });
        else if (p.type === 'image_url' && p.image_url?.url) {
          if (IMAGE_ROLES.has(role)) parts.push({ type: 'input_image', image_url: p.image_url.url });
          else droppedImages += 1;
        }
      }
    }
    if (parts.length) input.push({ type: 'message', role, content: parts });
  }
  return { input, droppedImages };
}

/**
 * Tool serialization, reusing the v6.4.1 guard.
 *
 * `normalizeResponseFunctionTools` already drops empty/malformed function tools
 * and never emits an empty `type`. DeepSeek adds two constraints on top: the
 * name charset, and uniqueness. Hosted `web_search` is NOT serialized: DeepSeek documents that OpenAI-style
 * built-ins are ignored. A request that carries them succeeds while doing nothing.
 */
export function buildDeepSeekTools(appTools: unknown[] = [], _opts: { webSearch?: boolean } = {}): Array<Record<string, unknown>> {
  const functions = normalizeResponseFunctionTools(appTools)
    .filter(t => DEEPSEEK_FUNCTION_NAME.test(String(t.name ?? '')));
  const seen = new Set<string>();
  const unique = functions.filter(t => {
    const name = String(t.name);
    if (seen.has(name)) return false;
    seen.add(name);
    return true;
  });
  return unique; // v6.6.5.2: hosted web_search is documented-ignored; do not serialize it.
}

export interface DeepSeekBuildOptions {
  model: string;
  systemPrompt?: string;
  maxTokens?: number;
  temperature?: number;
  reasoningEffort?: 'none' | 'low' | 'medium' | 'high' | 'extra' | 'max';
  appTools?: unknown[];
  webSearch?: boolean;
  stream?: boolean;
}

export function buildDeepSeekRequest(messages: SourceMessage[], o: DeepSeekBuildOptions): { body: DeepSeekRequest; droppedImages: number } {
  /* A system prompt travels in `instructions`, which is the Responses field for
     it. Sending it as a `system` message would also work, but `instructions` is
     what the reference documents and it keeps the turn list purely conversational. */
  const conversational = messages.filter(m => m.role !== 'system');
  const systemFromMessages = messages.filter(m => m.role === 'system')
    .map(m => (typeof m.content === 'string' ? m.content : ''))
    .filter(Boolean)
    .join('\n\n');
  const { input, droppedImages } = buildDeepSeekInput(conversational);
  const instructions = [o.systemPrompt?.trim(), systemFromMessages].filter(Boolean).join('\n\n');
  const tools = buildDeepSeekTools(o.appTools, { webSearch: o.webSearch });
  const body: DeepSeekRequest = {
    model: o.model,
    input,
    // Stateless: stated explicitly rather than left to a server default.
    store: false,
  };
  if (instructions) body.instructions = instructions;
  if (o.stream !== undefined) body.stream = o.stream;
  if (o.maxTokens !== undefined) body.max_output_tokens = o.maxTokens;
  if (o.reasoningEffort !== undefined) {
    const effort = o.reasoningEffort === 'medium' ? 'high' : o.reasoningEffort === 'extra' ? 'max' : o.reasoningEffort;
    body.reasoning = { effort };
    if (effort === 'none' && o.temperature !== undefined) body.temperature = o.temperature;
  } else if (o.temperature !== undefined) body.temperature = o.temperature;
  if (tools.length) body.tools = tools;
  return { body, droppedImages };
}

/** Extract assistant text from a settled (non-streaming) Responses payload. */
export function deepSeekNormalizedOutput(payload: Record<string, unknown>): { text: string; diagnostics: string[] } {
  const direct = payload.output_text;
  const diagnostics: string[] = [];
  const safePart = (part: string): string => {
    // Only the known DSML tool envelope is control material. Preserve normal
    // angle brackets, code, and quoted examples verbatim. An unparsed envelope
    // is diagnostic evidence; it is NEVER proof that a tool ran.
    const marker = /(?:^|\n)(<\|tool_calls\|>|<｜tool▁calls｜>|<\|tool_call\|>)/.exec(part);
    if (!marker) return part;
    const at = marker.index + (marker[0].startsWith('\n') ? 1 : 0);
    diagnostics.push(part.slice(at));
    return part.slice(0, at).trimEnd();
  };
  const output = (payload.output ?? []) as Array<Record<string, unknown>>;
  const hasDirect = typeof direct === 'string' && direct.length > 0;
  const chunks: string[] = hasDirect ? [safePart(direct as string)] : [];
  for (const item of output) {
    if (item.type === 'custom_tool_call') {
      diagnostics.push(JSON.stringify(item)); // inspectable; not an executed function_call
      continue;
    }
    if (item.type !== 'message' || hasDirect) continue;
    for (const part of (item.content ?? []) as Array<Record<string, unknown>>) {
      if (typeof part.text === 'string') chunks.push(safePart(part.text));
    }
  }
  return { text: chunks.join(''), diagnostics };
}

export function deepSeekOutputText(payload: Record<string, unknown>): string {
  return deepSeekNormalizedOutput(payload).text;
}

export interface DeepSeekUsage { inputTokens: number; outputTokens: number; cachedInputTokens: number; reasoningTokens: number }

export function deepSeekUsage(payload: Record<string, unknown>): DeepSeekUsage {
  const u = (payload.usage ?? {}) as Record<string, unknown>;
  const inputDetails = (u.input_tokens_details ?? {}) as Record<string, unknown>;
  const outputDetails = (u.output_tokens_details ?? {}) as Record<string, unknown>;
  return {
    inputTokens: Number(u.input_tokens ?? 0) || 0,
    outputTokens: Number(u.output_tokens ?? 0) || 0,
    cachedInputTokens: Number(inputDetails.cached_tokens ?? 0) || 0,
    reasoningTokens: Number(outputDetails.reasoning_tokens ?? 0) || 0,
  };
}

export function deepSeekError(body: Record<string, unknown>, status?: number): string {
  const err = (body.error ?? {}) as Record<string, unknown>;
  const message = err.message ?? body.message;
  const code = err.code ?? err.type ?? body.code;
  const parts = [code ? String(code) : '', message ? String(message) : ''].filter(Boolean);
  if (parts.length) return parts.join(': ');
  return status ? `DeepSeek returned HTTP ${status}.` : 'DeepSeek returned an unrecognised error.';
}

/** Streaming delta events carry the text; everything else is metadata. */
export function deepSeekStreamDelta(event: Record<string, unknown>): string {
  if (event.type === 'response.output_text.delta' && typeof event.delta === 'string') return event.delta;
  return '';
}

/* ── v6.4.3 (§5) — THE FUNCTION-CALL CONTINUATION LIFECYCLE ──────────────────
   v6.4.2 advertised function tools and then only read `output_text`. When
   DeepSeek answered with a `function_call` item there was no text, so the turn
   ended looking like the model had ignored the question — which is exactly what
   the owner's Project source-tool smoke saw.
   The Responses API is STATELESS, so continuation is not "reply to a thread":
   LocAI re-sends the whole input each round, appending the model's own
   `function_call` item and our `function_call_output`. That is why history
   ownership stays here. */

export interface DeepSeekFunctionCall {
  /** Echoed back verbatim on the output item; the provider matches on it. */
  callId: string;
  name: string;
  /** Raw JSON string as the model produced it. */
  argumentsJson: string;
  /** The original item, re-sent unmodified in the next request. */
  item: Record<string, unknown>;
}

/** Pull any function calls out of a settled Responses payload. */
export function deepSeekFunctionCalls(payload: Record<string, unknown>): DeepSeekFunctionCall[] {
  const output = (payload.output ?? []) as Array<Record<string, unknown>>;
  const calls: DeepSeekFunctionCall[] = [];
  for (const item of output) {
    if (item.type !== 'function_call') continue;
    const callId = String(item.call_id ?? item.id ?? '');
    const name = String(item.name ?? '');
    if (!callId || !name) continue;
    calls.push({
      callId,
      name,
      argumentsJson: typeof item.arguments === 'string' ? item.arguments : JSON.stringify(item.arguments ?? {}),
      item,
    });
  }
  return calls;
}

/** Parse tool arguments defensively: a malformed blob is the tool's problem to report. */
export function deepSeekCallArgs(call: DeepSeekFunctionCall): Record<string, unknown> {
  try {
    const parsed = JSON.parse(call.argumentsJson || '{}') as unknown;
    return parsed && typeof parsed === 'object' ? parsed as Record<string, unknown> : {};
  } catch {
    return {};
  }
}

/** The output item that answers one call. `call_id` must match exactly. */
export function deepSeekFunctionOutput(call: DeepSeekFunctionCall, output: string): Record<string, unknown> {
  return { type: 'function_call_output', call_id: call.callId, output };
}

/**
 * Does this payload still want work from us?
 *
 * `incomplete` with a length reason means the model was cut off, which is not a
 * tool round — treating it as one would loop forever against a token ceiling.
 */
export function deepSeekWantsTools(payload: Record<string, unknown>): boolean {
  return deepSeekFunctionCalls(payload).length > 0;
}

export function deepSeekIncompleteReason(payload: Record<string, unknown>): string | null {
  if (payload.status !== 'incomplete') return null;
  const details = (payload.incomplete_details ?? {}) as Record<string, unknown>;
  return String(details.reason ?? 'incomplete');
}

/**
 * Cost of one settled Responses round (§9).
 *
 * Exact per model: `deepseek-flash` and `deepseek-v4-pro` have separate
 * peak/off-peak tables, and an unknown id resolves to Unknown rather than
 * falling back to Flash — a 4.4x under-report at V4 Pro rates.
 */
export function deepSeekRoundCost(
  model: string,
  usage: { inputTokens: number; outputTokens: number; cachedInputTokens: number },
): number {
  /* v6.7.9.1 reissue §2 — no local price math: the canonical authority prices the actual tier. */
  return deepSeekSettlementUsd(model, usage);
}
