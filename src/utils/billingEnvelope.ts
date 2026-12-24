import { exactContractFor } from '../data/exactModelContracts';
import { profileFor } from './modelProfile';
import { serviceCost } from './servicePricing';
import { canonicalTextRates } from './exactPricing';
import { textTokenEstimate, TEXT_TOKEN_SCHEMA_OVERHEAD } from './requestUsage';

const unboundedMedia = (provider: string, model: string, serialized: string) =>
  /"(?:input_image|input_audio|inlineData|inline_data|fileData|file_data|image_url|file_id)"/.test(serialized)
  || (provider === 'anthropic' && model === 'claude-haiku-5-5' && /"type":"image"/.test(serialized));

/** v6.8.8.13 s2 (Gate B): tools with no price of their own and no pictures in their answers. What they read and write is this request's
 *  own text, so its bytes and its cap already bound them. Taken for unpriced tools, they were removed under any dollar ceiling while
 *  their switches stayed on. (Computer and browser use answer with pictures, which have no byte bound: a ceiling still leaves them out.) */
const pricedByItsTokens = (provider: string, type: string): boolean =>
  (provider === 'anthropic' && type.startsWith('tool_search_tool_')) || (provider === 'openai' && (type === 'tool_search' || type === 'apply_patch'));

/** v6.8.8.12 Gate Z.0: a tool loop's next call resends what the provider has already counted, plus what is new. `tokens` is the
 *  provider's own count for the call before it (its input and its billed output); `appendedBytes` is the UTF-8 size of what was
 *  added since. A token is at least one byte, so the two together are still an upper bound, and no cache hit is assumed. */
export interface MeasuredPrefix { tokens: number; appendedBytes: number }

/** Hard-ceiling upper envelope. No cache hit, no unbounded hosted services,
 * no guess about media or opaque provider history. Output is the wire cap. */
export function boundedTextRequestUsd(provider: string, model: string, body: Record<string, unknown>, knownFees = 0, retainedTokens?: number, transmittedBody?: Record<string, unknown>, measured?: MeasuredPrefix): number | null {
  // DashScope search has no native retrieval/call cap on this existing wire.
  if (provider === 'alibaba' && body.enable_search === true) return null;
  if ((body.previous_response_id || body.previous_interaction_id) && retainedTokens == null) return null;
  const serialized = JSON.stringify(body);
  if (unboundedMedia(provider, model, serialized)) return null;
  const tools = body.tools as Array<{ type?: string }> | undefined;
  let hostedInput = 0, hostedFees = 0;
  for (const tool of tools ?? []) {
    if (!tool.type || tool.type === 'function' || pricedByItsTokens(provider, tool.type)) continue;
    const t = tool as Record<string, unknown>;
    const uses = Number(t.max_uses);
    if (provider !== 'anthropic' || !['web_search_20260318', 'web_fetch_20260318'].includes(tool.type) || !Number.isInteger(uses) || uses < 1 || uses > 20) return null;
    const context = profileFor('anthropic', model)?.limits.contextWindow ?? exactContractFor('anthropic', model)?.contextWindow;
    if (!context) return null;
    const retrieval = tool.type === 'web_fetch_20260318' ? Number(t.max_content_tokens) : context;
    if (!Number.isFinite(retrieval) || retrieval < 1) return null;
    hostedInput += uses * retrieval;
    hostedFees += serviceCost(tool.type === 'web_fetch_20260318' ? 'anthropic.web_fetch' : 'anthropic.web_search', uses)!;
  }
  const gen = (body.generation_config ?? body.generationConfig) as Record<string, unknown> | undefined;
  const output = Number(body.max_output_tokens ?? body.max_completion_tokens ?? body.max_tokens ?? gen?.max_output_tokens ?? gen?.maxOutputTokens ?? exactContractFor(provider,model)?.maxOutput ?? profileFor((provider==='gpt'?'openai':provider==='claude'?'anthropic':provider) as never,model)?.limits.maxOutput);
  if (!Number.isFinite(output) || output <= 0) return null;
  /* v6.8.2.1 Lane A — the declared hard bound (UTF-8 bytes of sent text, ≤ 1 token/byte), from the same
     estimator family the Roundtable composer displays. Was `4 × chars + 256`: bytes mistaken for tokens. */
  /* The byte bound is measured on the body ACTUALLY TRANSMITTED (hosted-tool schemas are billable input even though their
     execution is accounted separately), never on the tool-stripped copy used to price base inference. */
  const input = hostedInput + (retainedTokens ?? 0) + textInputBound(transmittedBody ?? body, measured);
  const resolved=canonicalTextRates(provider,model,input,{fast:body.speed==='fast'||body.service_tier==='fast'||body.service_tier==='priority'});
  if(!resolved)return null;
  const r=resolved.rates;
  const writes=Math.max(r.input,('cacheWrite' in r?r.cacheWrite:0)??0,('cacheWrite1h' in r?r.cacheWrite1h:0)??0);
  return (input*writes+Math.ceil(output)*r.output)/1e6+Math.max(0,knownFees)+hostedFees;
}
/** The most input tokens this body can be: its bytes, or what the provider already counted plus the bytes added since. */
function textInputBound(body: Record<string, unknown>, measured?: MeasuredPrefix): number {
  const bytes = textTokenEstimate(body).bound;
  if (!measured || !Number.isFinite(measured.tokens) || measured.tokens <= 0 || !Number.isFinite(measured.appendedBytes) || measured.appendedBytes < 0) return bytes;
  return Math.min(bytes, Math.ceil(measured.tokens + measured.appendedBytes) + TEXT_TOKEN_SCHEMA_OVERHEAD);
}
/**
 * v6.8.8.12 Gate Z.0: the most a call can cost when the provider's output cap leaves reasoning out. xAI's reference says its cap
 * "only applies to visible output tokens (i.e. does not apply to tokens used for reasoning or function calls)"
 * (docs.grok.com/developers/rest-api-reference/inference/chat, read 2026-12-24), so cap × rate is not a maximum. What the prompt
 * and everything the model writes do share is the context window its record states, and that is one: every token of the window at
 * the dearest rate it can be billed at. Known only for a model whose record has a window and a price; null otherwise, and then
 * Hard Stop refuses the request as before. Never below the ordinary bound.
 */
export function windowBoundUsd(provider: string, model: string, body: Record<string, unknown>, capBoundUsd: number, retainedTokens = 0): number | null {
  const c = exactContractFor(provider, model);
  if (!c?.contextWindow) return null;
  const mode = { fast: body.speed === 'fast' || body.service_tier === 'fast' || body.service_tier === 'priority' };
  const dearest = (r: { input: number; output: number; cacheWrite?: number; cacheWrite1h?: number }) => ({ input: Math.max(r.input, r.cacheWrite ?? 0, r.cacheWrite1h ?? 0), output: r.output });
  const short = canonicalTextRates(provider, model, 0, mode);
  if (!short) return null;
  const s = dearest(short.rates);
  let usd = c.contextWindow * Math.max(s.input, s.output) / 1e6;
  const long = c.pricing.longContext, input = textInputBound(body) + retainedTokens;
  if (long && input > long.aboveInputTokens) {
    const l = canonicalTextRates(provider, model, long.aboveInputTokens + 1, mode);
    if (!l) return null;
    const r = dearest(l.rates);
    usd = Math.max(usd, r.input >= r.output ? c.contextWindow * r.input / 1e6 : (long.aboveInputTokens * r.input + (c.contextWindow - long.aboveInputTokens) * r.output) / 1e6);
  }
  return Math.max(usd, capBoundUsd);
}
/** Report the dimension that refused a guarantee, not a generic model error. */
export function textReservationUnknown(provider:string,model:string,body:Record<string,unknown>):string[] {
 if(!canonicalTextRates(provider,model))return ['model input/output rate unknown'];
 if(body.previous_response_id||body.previous_interaction_id)return ['retained provider context unbounded or unavailable'];
 if(unboundedMedia(provider,model,JSON.stringify(body)))return ['multimodal input exposure unbounded'];
 if(Array.isArray(body.tools)&&body.tools.some((t:any)=>t.type&&t.type!=='function'))return ['hosted-tool call count or unit price unbounded'];
 if(provider==='alibaba'&&body.enable_search)return ['hosted search retrieval/call count unbounded'];
 return ['model output cap, context tier or cache-write rate unavailable for this wire'];
}

/** Known model dimensions of an Unknown hosted-tool request. Never an aggregate ceiling. */
export function knownTextRequestUsd(provider:string,model:string,body:Record<string,unknown>,retainedTokens?:number):number|undefined {
 const tools=Array.isArray(body.tools)?body.tools.filter((t:any)=>!t.type||t.type==='function'):body.tools;
 const known=boundedTextRequestUsd(provider,model,{...body,tools,enable_search:false},0,retainedTokens);
 return known??undefined;
}

/* ── v6.8.1 corrective §15 — SHARED TEXT ADMISSION THAT IGNORES WIRE SHAPE ──────────────────────────
   6.7.9 hardening refused any strict-ceiling turn whose body carried `tools:[{type:…}]` — while Gemini's
   untyped `{googleSearch:{}}` slipped through as if it were a function. Provider serialization decided
   whether semantically equivalent known-cost work was admissible (owner smoke: 4 of 5 Roundtable seats
   skipped under a $1.00 ceiling with a ~$0.55 known estimate). The admission envelope now separates:
     §15.1 bounded base-model inference          → admitted under its known reservation
     §15.2 potential (uninvoked) hosted tools     → recorded, never priced as base cost
     §15.3 hosted tools the provider would run    → policy at the tool boundary LocAI controls (the wire)
     §15.4 genuinely Unknown base-model pricing   → Unknown for that request only */

const GEMINI_HOSTED_KEYS = ['google_search', 'googleSearch', 'google_search_retrieval', 'googleSearchRetrieval', 'code_execution', 'codeExecution', 'url_context', 'urlContext', 'google_maps', 'googleMaps', 'file_search', 'fileSearch', 'computer_use', 'computerUse', 'enterprise_web_search', 'enterpriseWebSearch'];

/** Is this tool entry a hosted (provider-executed) tool whose cost the existing envelope can bound? */
function boundedHostedTool(provider: string, tool: Record<string, unknown>): boolean {
  const uses = Number(tool.max_uses), type = String(tool.type);
  if (pricedByItsTokens(provider, type)) return true;
  return provider === 'anthropic' && ['web_search_20260318', 'web_fetch_20260318'].includes(String(tool.type)) && Number.isInteger(uses) && uses >= 1 && uses <= 20;
}

/**
 * Provider-neutral inventory of UNPRICEABLE hosted tools in a native request body, by semantic name.
 * Function tools (OpenAI `{type:'function'}`, Gemini `functionDeclarations`, Anthropic `{name,input_schema}`)
 * are never hosted. Anthropic server tools with a bounded `max_uses` are priced by the envelope, so excluded.
 */
export function unboundedHostedTools(provider: string, body: Record<string, unknown>): string[] {
  const out: string[] = [];
  for (const raw of Array.isArray(body.tools) ? body.tools : []) {
    const tool = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
    if (typeof tool.type === 'string') {
      if (tool.type === 'function') continue;
      if (tool.type === 'builtin_function') { out.push(String((tool.function as { name?: string } | undefined)?.name ?? 'builtin')); continue; }
      if (boundedHostedTool(provider, tool)) continue;
      out.push(tool.type);
      continue;
    }
    for (const key of GEMINI_HOSTED_KEYS) if (key in tool) out.push(key.replace(/[A-Z]/g, (c) => `_${c.toLowerCase()}`));
  }
  if (provider === 'alibaba' && body.enable_search === true) out.push('enable_search');
  return [...new Set(out)];
}

/** The same body with only its unpriceable hosted tools removed — every wire shape, one rule. */
export function withoutUnboundedHostedTools(provider: string, body: Record<string, unknown>): Record<string, unknown> {
  const next: Record<string, unknown> = { ...body };
  if (Array.isArray(body.tools)) {
    const kept: unknown[] = [];
    for (const raw of body.tools) {
      const tool = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
      if (typeof tool.type === 'string') {
        if (tool.type === 'function' || boundedHostedTool(provider, tool)) kept.push(raw);
        continue;
      }
      const stripped = Object.fromEntries(Object.entries(tool).filter(([k]) => !GEMINI_HOSTED_KEYS.includes(k)));
      if (Object.keys(stripped).length) kept.push(stripped);
    }
    /* A tool may be deferred only while there is a search tool to find it: Anthropic refuses a request in which all of them are. */
    const search = kept.some(t => /^tool_search/.test(String((t as { type?: unknown }).type ?? '')));
    if (!search) kept.forEach((t, i) => { if ((t as { defer_loading?: unknown }).defer_loading) { const { defer_loading: _deferred, ...plain } = t as Record<string, unknown>; kept[i] = plain; } });
    if (kept.length) next.tools = kept; else delete next.tools;
    // Anthropic refuses a server that no toolset names.
    if (provider === 'anthropic' && body.mcp_servers && !kept.some(t => (t as { type?: unknown }).type === 'mcp_toolset')) delete next.mcp_servers;
    const choice = body.tool_choice as unknown;
    if (!kept.length || (choice && typeof choice === 'object' && typeof (choice as { type?: unknown }).type === 'string' && !['function', 'none', 'auto'].includes((choice as { type: string }).type))) delete next.tool_choice;   // only a choice that names a removed tool goes with it
  }
  if (provider === 'alibaba' && body.enable_search === true) next.enable_search = false;
  return next;
}

export type TextAdmission =
  | { kind: 'bounded'; baseUsd: number; potentialHostedTools: string[] }
  | { kind: 'unknown-base'; reasons: string[] };

/** §15 — one admission envelope for every provider: base inference bounded on canonical pricing, tools separate. */
export function textAdmissionEnvelope(provider: string, model: string, body: Record<string, unknown>, retainedTokens?: number, measured?: MeasuredPrefix): TextAdmission {
  const potentialHostedTools = unboundedHostedTools(provider, body);
  const base = withoutUnboundedHostedTools(provider, body);
  const baseUsd = boundedTextRequestUsd(provider, model, base, 0, retainedTokens, body, measured);
  if (baseUsd == null) return { kind: 'unknown-base', reasons: textReservationUnknown(provider, model, base) };
  return { kind: 'bounded', baseUsd, potentialHostedTools };
}
