import { exactContractFor } from '../data/exactModelContracts';
import { geminiExact } from '../data/geminiArgonContract';
// ── Tool capabilities (v4.5 / v5.2.8.1) ──────────────────────────────────────
// ONE registry for what each provider's hosted tools can do, shaped like
// utils/imageCapabilities.ts. Lineup and prices: artifacts/Research.md
// (compiled 3 Sep 2026 against first-party docs). Historical tool-calling traps
// still live in docs/archive/RESEARCH_providers_2026-08-15.md.
//
// WHY THIS EXISTS. Before v4.5 the answer to "does Gemini have a code tool"
// lived in four places: a hand-written toggle block in ChatConfigPanel, a
// request builder in api.ts, a different one in gemini.ts, and nothing at all
// in the tips. They disagreed. This file is the only place that answer lives.
//
// ABSENCE IS FIRST CLASS. A provider that lacks a tool gets no entry, and the
// UI is expected to say so rather than silently render a switch that does
// nothing. Nothing in the app tells you today that Kimi cannot run code — that
// is the gap this closes.
//
// C9: do not offer a vendor capability this app does not build a request for.
// Computer / browser use were held out of this registry on that rule until
// v5.2.8.1, when they were wired (request + HITL screenshot loop).

import type { ToolId, ProviderKey, ToolSpec } from '../types';
import { capabilityState } from './modelProfile';
import { seedProviderProfiles } from './providerProfiles';

export type { ToolId, ProviderKey, ToolSpec };

/**
 * The catalogue. `wire` is the type string the provider expects; `execution`
 * decides who runs it, which is the distinction that governs the whole
 * integration:
 *   'server' — the provider runs it inside one request. We set a flag.
 *   'client' — LocAI dispatches an authorized standalone service or application tool.
 */
/* ── v6.4.2 (§18/§23/§26) — HOSTED TOOLS FOR THE NEW PROVIDERS ───────────────
   Only what first-party documentation actually confirms is listed. A capability
   we have not verified is ABSENT rather than guessed, because a tool offered
   here is a tool the app will try to serialize — and DeepSeek silently ignores
   tool types it does not accept, so an invented entry would fail quietly.

   DeepSeek: the current direct Responses adapter offers documented function calling only; hosted search is not offered.
   Z.ai and Alibaba keep their existing qualified search wires. Alibaba requires
   exact profile + configured region; uncertain tool support remains unavailable.
   Function calling is a separate capability, never evidence of hosted search.

   ⚠️ AN EMPTY LIST IS "NOT OFFERED", NOT "NOT SUPPORTED". This registry decides
   which controls render; it cannot express "unverified". The Model Profile's
   tri-state is the source of truth for what a provider can actually do, and
   Alibaba's `hostedWebSearch` is deliberately `'unknown'` there. Read capability
   through `capabilityState` (utils/modelProfile.ts) — never by testing whether
   this array is empty. */
export const TOOL_CAPABILITIES: Record<ProviderKey, ToolSpec[]> = {
  deepseek: [],
  zai: [
    {
      id: 'webSearch', wire: 'web_search', execution: 'server',
      glyph: '🌐', label: 'Web search',
      blurb: 'Looks things up online while it answers.',
      detail: 'Z.ai native web_search tool on chat/completions (search-prime).',
    },
  ],
  alibaba: [
    {
      id: 'webSearch', wire: 'web_search', execution: 'server',
      glyph: '🌐', label: 'Web search',
      blurb: 'Looks things up online while it answers.',
      detail: 'Built-in web_search on the exact qualified Qwen Responses contract only.',
    },
  ],
  xai: [
    { id: 'attachmentSearch', wire: 'input_file', execution: 'server', glyph: '📎', label: 'Attachment search', blurb: 'Searches explicitly authorized xAI-uploaded files.', detail: 'Native input_file references; not a Collections search tool. $0.01 per successful search.', requiresConfig: 'attachmentFileIds' },
    { id: 'fileSearch', wire: 'file_search', execution: 'server', glyph: '📚', label: 'Collections search', blurb: 'Searches your configured xAI Collections.', detail: 'Native file_search with vector_store_ids. $0.0025 per successful call.', requiresConfig: 'vectorStoreIds' },
    {
      id: 'webSearch', wire: 'web_search', execution: 'server',
      glyph: '🌐', label: 'Web search',
      blurb: 'Looks things up online while it answers, and tells you where it read them.',
      detail: 'Runs on xAI\'s servers during the same request. Roughly $5 per 1,000 searches.',
    },
    {
      id: 'xSearch', wire: 'x_search', execution: 'server',
      glyph: '𝕏', label: 'X search',
      blurb: 'Reads posts and threads on X, not the wider web.',
      detail: 'Useful for "what are people saying right now". Fetched X posts $0.005 each; fetched user profiles $0.01 each.',
    },
    {
      id: 'codeInterpreter', wire: 'code_interpreter', execution: 'server',
      glyph: '</>', label: 'Code interpreter',
      blurb: 'Writes and runs Python to work something out, then shows you the code and the answer.',
      detail: 'Good for sums, data and file formats. It runs on xAI\'s machine, not yours — it cannot see your files.',
    },
    {
      id: 'imageGeneration', wire: 'image_generation', execution: 'server',
      glyph: '🖼', label: 'Image generation',
      blurb: 'Lets it draw a picture inside the conversation.',
      detail: 'The image lands in the message. Text → Image gives you far more control.',
    },
  ],

  openai: [
    {
      id: 'webSearch', wire: 'web_search', execution: 'server',
      glyph: '🌐', label: 'Web search',
      blurb: 'Looks things up online while it answers, with citations.',
      detail: 'Runs on OpenAI\'s servers inside the same request.',
    },
    {
      id: 'codeInterpreter', wire: 'code_interpreter', execution: 'server',
      glyph: '</>', label: 'Code interpreter',
      blurb: 'Writes and runs Python to work something out, then shows its working.',
      detail: 'Sandboxed on OpenAI\'s side. It cannot reach your machine or your archive.',
    },
    {
      id: 'imageGeneration', wire: 'image_generation', execution: 'server',
      glyph: '🖼', label: 'Image generation',
      blurb: 'Lets it draw a picture inside the conversation.',
      detail: 'Uses GPT Image. Supports step-by-step edits across turns.',
    },
    {
      id: 'fileSearch', wire: 'file_search', execution: 'server',
      glyph: '📚', label: 'File search',
      blurb: 'Searches documents you have uploaded to OpenAI and quotes the relevant bits.',
      detail: 'Needs a vector store on your OpenAI account. Different from this app\'s Projects files, '
        + 'which are sent as text and never leave with anyone else.',
      requiresConfig: 'vectorStoreIds',
    },
    {
      id: 'computerUse', wire: 'computer', execution: 'client',
      glyph: '🖥', label: 'Computer use',
      blurb: 'Lets GPT click, type and read a screen — you approve each action and can paste a screenshot back.',
      detail: 'This app does not take over your desktop. GPT asks for a screenshot or a click; a card appears; you skip or attach a picture of the current screen so it can continue. Uses the Responses API `{type:\'computer\'}` tool. Extra tokens; treat anything it reads as untrusted.',
    },
    /* ── v5.3.2 · GPT-6 ASTRA'S TOOLS ────────────────────────────────────────
       All four are Responses-API only and all four are gated to the models that
       actually host them by `supportsTool` below — offering one on GPT-5.6 is a
       400, and a rail that lights up for a tool the request will reject is the
       lying control we spent three builds removing. */
    {
      id: 'applyPatch', wire: 'apply_patch', execution: 'client',
      glyph: '✎', label: 'Edit files',
      blurb: 'Proposes exact changes to your project files — create, update or delete — and you approve each one.',
      detail: 'The model writes a diff; it never applies anything. This app shows you the change, '
        + 'and applies it to the open project\'s files when you say so. Outside a project there is '
        + 'nothing to edit, and it says so rather than failing quietly.',
    },
    {
      id: 'toolSearch', wire: 'tool_search', execution: 'server',
      glyph: '🔎', label: 'Tool search',
      blurb: 'Lets it find the right tool instead of reading every one on every turn.',
      detail: 'Saves input tokens once a space offers app tools, hosted tools and MCP servers at once. '
        + 'It changes how tools are FOUND, not what they can do.',
    },
    {
      id: 'hostedShell', wire: 'shell', execution: 'server',
      glyph: '▮', label: 'Hosted shell',
      blurb: 'Runs shell commands on OpenAI\'s machines to work something out.',
      detail: 'On OpenAI\'s side, not yours — it cannot reach your computer, your files or your archive. '
        + 'Closer to the code interpreter than to Computer use.',
    },
    {
      id: 'skills', wire: 'skills', execution: 'server',
      glyph: '◆', label: 'Skills',
      blurb: 'Lets it load reusable instruction bundles you keep on your OpenAI account.',
      detail: 'Configured on OpenAI\'s side. Nothing is sent from this app; the model asks for a skill by name.',
    },
  ],

  gemini: [
    { id: 'mapsGrounding', wire: 'google_maps', execution: 'server', glyph: '⌖', label: 'Google Maps', blurb: 'Grounds local places in Maps.', detail: 'Paid list $0.014/query; shared free quota is not assumed available.' },
    { id: 'computerUse', wire: 'computer_use', execution: 'client', glyph: '🖥', label: 'Computer use', blurb: 'Requests a browser action or screenshot for your approval.', detail: 'Preview. Each action uses the existing approval/screenshot flow; no unattended desktop control.' },
    {
      id: 'webSearch', wire: 'google_search', execution: 'server',
      glyph: '🌐', label: 'Google Search',
      blurb: 'Grounds the answer in current Google results instead of memory.',
      detail: 'Google calls this "grounding". It reduces confident wrong answers about recent events.',
    },
    {
      id: 'codeInterpreter', wire: 'code_execution', execution: 'server',
      glyph: '</>', label: 'Code execution',
      blurb: 'Writes and runs Python to get maths and data handling exactly right.',
      detail: 'Runs on Google\'s side. It cannot see your machine.',
    },
    {
      id: 'urlContext', wire: 'url_context', execution: 'server',
      glyph: '🔗', label: 'Read a URL',
      blurb: 'Give it a link and it reads that page properly before answering.',
      detail: 'Only Gemini can do this. Paste the URL in your message and turn this on.',
    },
    {
      id: 'fileSearch', wire: 'file_search', execution: 'server',
      glyph: '📚', label: 'File search',
      blurb: 'Searches documents you have uploaded to Google and quotes from them.',
      detail: 'Needs a File Search store on your Google account.',
      requiresConfig: 'fileSearchStore',
    },
  ],

  kimi: [
    {
      id: 'webSearch', canonicalId: 'kimi.search', provider: 'kimi', wire: 'moonshot_search', execution: 'client', adapter: 'moonshot-rest', endpoint: '/tools/search',
      glyph: '🌐', label: 'Search Basic', blurb: 'Search the Web when authorized; billed only with results.', detail: 'Moonshot standalone Search Basic. Default search service; fees and outcomes appear in receipts.',
      permission: 'webSearch', supportedModels: ['kimi-k3','kimi-k2.7-code','kimi-k2.7-code-highspeed','kimi-k2.6'], surfaces: ['interact','compare','roundtable','hub'], lifecycle: 'active', availability: 'documented',
      constraints: { maxCalls: 8, timeoutSeconds: 30, maxResults: 20, maxResponseBytes: 2000000 },
      parameters: { type: 'object', properties: { text_query: {type:'string',minLength:1}, limit: {type:'integer',minimum:1,maximum:20}, timeout_seconds: {type:'integer',minimum:1,maximum:60}, include_content: {type:'boolean'} }, required: ['text_query'], additionalProperties: false },
    },
    {
      id: 'webSearchPro', canonicalId: 'kimi.search_pro', provider: 'kimi', wire: 'moonshot_search_pro', execution: 'client', adapter: 'moonshot-rest', endpoint: '/tools/search_pro',
      glyph: '🔎', label: 'Search Pro', blurb: 'Opt in to site and date filters with richer results.', detail: 'Explicit Pro authorization required. Billed separately using the canonical service price.',
      permission: 'webSearchPro', supportedModels: ['kimi-k3','kimi-k2.7-code','kimi-k2.7-code-highspeed','kimi-k2.6'], surfaces: ['interact','compare','roundtable','hub'], lifecycle: 'active', availability: 'documented',
      constraints: { maxCalls: 8, timeoutSeconds: 30, maxResults: 20, maxSites: 5, maxResponseBytes: 2000000 },
      parameters: { type: 'object', properties: { text_query: {type:'string',minLength:1}, limit: {type:'integer',minimum:1,maximum:20}, timeout_seconds: {type:'integer',minimum:1,maximum:60}, sites: {type:'array',maxItems:5,items:{type:'string'}}, time_window: {type:'object',properties:{start:{type:'string'},end:{type:'string'}},additionalProperties:false} }, required: ['text_query'], additionalProperties: false },
    },
    {
      id: 'urlContext', canonicalId: 'kimi.fetch', provider: 'kimi', wire: 'moonshot_fetch', execution: 'client', adapter: 'moonshot-rest', endpoint: '/tools/fetch',
      glyph: '🔗', label: 'URL Fetch', blurb: 'Opt in to reading a specific Web page.', detail: 'Explicit URL authorization required. Only public HTTP/HTTPS pages; nonblank Markdown is billable.',
      permission: 'urlContext', supportedModels: ['kimi-k3','kimi-k2.7-code','kimi-k2.7-code-highspeed','kimi-k2.6'], surfaces: ['interact','compare','roundtable','hub'], lifecycle: 'active', availability: 'documented',
      constraints: { maxCalls: 8, timeoutSeconds: 30, maxResponseBytes: 2000000 },
      parameters: { type: 'object', properties: { url: {type:'string',format:'uri'} }, required: ['url'], additionalProperties: false },
    },
  ],
  /* Claude (v5.2.8.1). Only what this app actually builds a request for.
     Memory (`memory_20250818`) is a client-shaped Anthropic tool offered via
     ChatConfig.memory, not this hosted registry. Text editor remains unwired. */
  anthropic: [
    { id: 'toolSearch', wire: 'tool_search_tool_regex_20251119', execution: 'server', glyph: '⌕', label: 'Tool search', blurb: 'Loads relevant deferred tool definitions.', detail: 'Current native regex tool-search tool; regular model tokens.' },
    {
      id: 'webSearch', wire: 'web_search_20260318', execution: 'server',
      glyph: '🌐', label: 'Web search',
      blurb: 'Looks things up online while it answers, with citations.',
      detail: 'Anthropic runs the search on their side and Claude cites what it used. '
        + 'Billed per search on top of tokens.',
    },
    {
      /* Reuses the EXISTING `urlContext` id rather than inventing `webFetch`.
         Stable internal ids with per-provider wire names is the whole point of
         this registry — Gemini calls the same capability `url_context`, and a
         second id for one capability is how two surfaces end up disagreeing
         about whether it is on. */
      id: 'urlContext', wire: 'web_fetch_20260318', execution: 'server',
      glyph: '🔗', label: 'Read a URL',
      blurb: 'Opens a link you name and reads the page.',
      detail: 'Different from web search: search finds pages, this one reads a specific address. '
        + 'Anthropic fetches it from their side, so nothing is requested from your machine.',
    },
    {
      id: 'codeInterpreter', wire: 'code_execution_20260521', execution: 'server',
      glyph: '</>', label: 'Code interpreter',
      blurb: 'Writes and runs Python to work something out, then shows its working.',
      detail: 'Runs in Anthropic\u2019s sandbox, not on your machine. Useful for arithmetic, data '
        + 'wrangling and anything where a guessed answer is worse than a computed one.',
    },
    {
      id: 'computerUse', wire: 'computer_toolset_20260801', execution: 'client',
      glyph: '🖥', label: 'Computer use',
      blurb: 'Lets Claude look at a screen and ask for clicks and keystrokes. You approve each step.',
      detail: 'GA as of Aug 2026 (`computer_toolset_20260801`). No beta header. LocAI does not take over your desktop — Claude requests a screenshot or an action, a card appears, and you skip or paste a picture so it can continue. Adds roughly 4,500 extra input tokens for the toolset.',
    },
    {
      id: 'browserUse', wire: 'browser_toolset_20260801', execution: 'client',
      glyph: '🧭', label: 'Browser use',
      blurb: 'Lets Claude drive a web page the same way: look, click, type — with you in the loop.',
      detail: 'Client toolset (`browser_toolset_20260801`) for a browser your app hosts. Same HITL loop as computer use. Adds roughly 6,600 extra input tokens. Supported on Fable 5 / 5.1, Opus 5, Sonnet 5 and Opus 4.8.',
    },
  ],
};

/** Everything this provider can do. Empty array = no hosted tools at all.
 *  Pass `model` to drop tools that this exact id rejects (computer use on
 *  Haiku, Extra-only SKUs, etc.). */
/**
 * ⚠️ v5.3.2 — HOW MANY TOOL ROUNDS A TURN MAY TAKE, BY DEFAULT. ONE NUMBER.
 *
 * There were two. The rail showed `provider === 'anthropic' ? 6 : 4` and
 * `Chat.tsx`'s continuation independently defaulted to `4`, so an Anthropic turn
 * displayed a budget of six and stopped at four — the same "one control, two
 * defaults" shape as the dollar ceiling, and just as invisible.
 *
 * Ten because LocAI is moving toward agentic work: a model that reads a file,
 * thinks, writes, checks and reports has already spent five, and the dollar
 * ceiling — which is enforced on every hop since v5.3.0 — is the real bound on
 * a runaway. The round count is a coarse backstop, not the budget.
 */
export const DEFAULT_TOOL_ROUNDS = 10;

export function toolsFor(provider: ProviderKey, model?: string): ToolSpec[] {
  const all = TOOL_CAPABILITIES[provider] ?? [];
  if (!model) return all;
  return all.filter(t => toolAllowedOnModel(provider, model, t.id));
}

/**
 * v5.2.8.2 — hosted tools are per MODEL. Offering Claude's computer toolset
 * on Haiku, or GPT computer use on gpt-5.4-mini, is a 400 the rail must
 * refuse rather than the API. Generate image as an APP tool is a different
 * list (appTools.ts) and is not filtered here.
 */
export function toolAllowedOnModel(provider: ProviderKey, model: string, id: ToolId): boolean {
  const m = (model || '').toLowerCase();
  if(provider==='kimi') return TOOL_CAPABILITIES.kimi.find(t=>t.id===id)?.supportedModels?.includes(m) ?? false;
  // v6.8.7.2: a Gemini model with an exact contract is offered exactly the tools its contract names (Carbon and Hydrogen:
  // the Gemini 4 set without computer use, on Ty's direction 2026-11-13). Rail ids map to the engine's names.
  { const c = geminiExact(m); if (provider === 'gemini' && c && m !== 'gemini-4-argon') {
    const engine: Partial<Record<ToolId, string>> = { webSearch: 'googleSearch', codeInterpreter: 'codeExecution', urlContext: 'urlContext', mapsGrounding: 'mapsGrounding', computerUse: 'computerUse', fileSearch: 'fileSearchStore' };
    return !!engine[id] && c.tools.includes(engine[id]!);
  } }
  if (id === 'mapsGrounding') return provider === 'gemini' && ['gemini-4-argon','gemini-3.8-flash','gemini-3.7-flash','gemini-3.6-flash','gemini-3.5-flash-lite','gemini-3.5-flash','gemini-3.1-pro-preview','gemini-3.1-flash-lite','gemini-3-flash-preview','gemini-2.5-pro','gemini-2.5-flash','gemini-2.5-flash-lite'].includes(m);
  if (provider === 'gemini' && id === 'computerUse') return ['gemini-4-argon','gemini-3.8-flash','gemini-3.7-flash'].includes(m);
  if (id === 'attachmentSearch' || (provider === 'xai' && id === 'fileSearch')) return provider === 'xai' && m === 'grok-4.7';
  if (provider === 'anthropic' && id === 'toolSearch') return ['claude-sonnet-5-5','claude-opus-5-5','claude-haiku-5-5','claude-fable-5-2'].includes(m);
  const exact = exactContractFor(provider, m);
  if (provider === 'anthropic' && exact?.hostedTools === 'unknown') return false;
  if (Array.isArray(exact?.hostedTools)) return exact.hostedTools.includes(id === 'browserUse' ? 'computerUse' : id);
  // Alibaba's provider-level transport supports Web, but the exact Qwen
  // contract leaves account/region availability unresolved. Unknown is never
  // a permission on the rail or on the outbound request.
  if (provider === 'alibaba' && id === 'webSearch') {
    seedProviderProfiles();
    return capabilityState('alibaba', model, 'hostedWebSearch').state === true;
  }
  /* v5.3.2 — GPT-6 Astra's four. Offering them on a 5.6 model is a 400, and a
     rail that lights up for a tool the request will reject is the lying control
     we spent three builds removing. */
  if (id === 'toolSearch' || id === 'hostedShell' || id === 'skills') {
    /* v5.3.2.2 — the 5.6 family hosts these too, not only GPT-6. Gated to
       `/^gpt-6/` when Astra was added because that is the model whose console
       page listed them; Ty checked the docs and Sol, Terra and Luna support the
       same set. Offering a tool on a model that has it is the whole job of this
       function — the narrow gate was a lying control in the other direction. */
    return provider === 'openai' && /^gpt-(6|5\.6)/.test(m);
  }
  /* ⚠️ v5.3.2 — apply_patch IS REGISTERED AND NOT YET OFFERED, DELIBERATELY.
     The wire side is done (api.ts sends `{type:'apply_patch'}` when the flag is
     set) and the model is gated correctly. What does not exist is the half that
     makes it honest: apply_patch is a HUMAN-IN-THE-LOOP tool — the model returns
     `apply_patch_call` items describing create/update/delete as V4A diffs, and
     the app must apply them and answer with `apply_patch_call_output`. Until the
     stream parser recognises those items and the diff reaches the approval card,
     switching this on would offer a tool whose calls nothing can answer, which
     is the exact stall this project spent three builds removing.
     The design is written up in the handoff; it wants the Project file store as
     its working directory. */
  /* ⚠️ v5.5.0 — OFFERED NOW. It was registered, gated and wired on the request
     side in v5.3.2 and returned false here on purpose: nothing in this app could
     answer an `apply_patch_call`, and offering a tool whose calls die silently
     is the stall we spent three builds removing.
     Both halves exist as of this build — the stream recognises the item and
     `ProjectWorkspace` applies the diff to project files behind the approval
     card — and GPT-6 Astra reaching Ty's key is what made it testable rather
     than theoretical. Same model gate as Astra's other tools. */
  if (id === 'applyPatch') {
    return provider === 'openai' && /^gpt-(6|5\.6)/.test(m);
  }
  if (id === 'computerUse' || id === 'browserUse') {
    if (provider === 'openai') return /^gpt-5\.6/.test(m) || /^gpt-6/.test(m);
    if (provider === 'anthropic') {
      return /(fable-5|opus-5|sonnet-5|opus-4-8)/.test(m) && !/haiku/.test(m);
    }
    return false;
  }
  /* Gemini 2.x cannot combine hosted builtins with this app's function tools
     in one generateContent call (400). App tools are always offered on chat,
     so the hosted pair would never actually fire — hide it rather than leave
     a switch that the request silently drops. 3.x combines them. */
  if (provider === 'gemini' && /^gemini-2(\.|-|$)/i.test(m)) {
    if (id === 'webSearch' || id === 'codeInterpreter' || id === 'urlContext' || id === 'fileSearch') {
      return false;
    }
  }
  if (provider === 'xai' && /grok-build/.test(m) && (id === 'xSearch' || id === 'imageGeneration')) {
    return true;
  }
  return true;
}

export function supportsTool(provider: ProviderKey, id: ToolId): boolean {
  return toolsFor(provider).some(t => t.id === id);
}

export function toolSpec(provider: ProviderKey, id: ToolId): ToolSpec | undefined {
  return toolsFor(provider).find(t => t.id === id);
}

/**
 * The wire `type` strings to send, given which toggles are on.
 *
 * Two rules encoded here rather than at four call sites:
 *   1. A toggle for a tool this provider does not have is DROPPED, never sent.
 *      A stale flag in saved config would otherwise 400 the whole request.
 *   2. A tool needing configuration it has not been given is dropped too, so
 *      turning on File Search without a store cannot break an ordinary chat.
 */
export function wireToolsFor(
  provider: ProviderKey,
  enabled: Partial<Record<ToolId, boolean>>,
  configured: Partial<Record<string, unknown>> = {},
  model?: string,
): ToolSpec[] {
  return toolsFor(provider, model).filter(t => {
    if (!enabled[t.id]) return false;
    if (t.requiresConfig && !configured[t.requiresConfig]) return false;
    return true;
  });
}

/**
 * Tools the user has switched on that this provider cannot honour. Surfaced in
 * the UI so a silently-ignored toggle is impossible — the honest-zero rule
 * applied to capabilities.
 */
export function unsupportedEnabled(
  provider: ProviderKey,
  enabled: Partial<Record<ToolId, boolean>>,
  model?: string,
): ToolId[] {
  const have = new Set(toolsFor(provider, model).map(t => t.id));
  return (Object.keys(enabled) as ToolId[]).filter(id => enabled[id] && !have.has(id));
}
