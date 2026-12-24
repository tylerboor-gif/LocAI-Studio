import type { UsageReceipt } from './requestTrace';
import { toolAllowedOnModel } from './toolCapabilities';
// ── geminiTurn.ts (v6.7 Phase E) — ONE CALL FOR EVERY GEMINI SURFACE ─────────────
//
// Interact, Projects, Roundtable, Hub workers, Compare and QuickAsk all used to call
// `geminiGenerate` directly, each assembling its own request. v6.7 keeps that call
// shape — so a surface changes one import — but the wire is no longer the surface's
// business. This facade:
//
//   1. describes the request as semantic NEEDS and asks the transport authority which
//      wire Google must receive (`geminiTransport.resolveGeminiTransport`);
//   2. sends it over Interactions (`geminiInteractionsEngine`) or, deliberately and
//      with a stated reason, over the generateContent compatibility lane;
//   3. on the Interactions lane replays each earlier assistant turn's exact provider
//      steps (its continuation envelope) and files the new turn's envelope;
//   4. returns the pre-v6.7 result shape, plus the transport receipt and settled cost.
//
// A surface passes the same `contents`, tools and callbacks it always built. It never
// sees a URL, an API version, a `store` flag, or a step. Sampling and thinking are
// gated by `modelCapabilities.resolveGeminiGeneration` on BOTH wires, so no surface can
// send a setting a model does not take.

import { geminiGenerate, type GeminiContent, type GeminiGroundingSource, type GeminiCodeExecution } from './gemini';
import {
  runInteractions, assertGeminiArgonRequest, type ProviderContinuationEnvelope, type InteractionHistoryItem, type InteractionActivity, type InteractionFunctionDecl,
} from './geminiInteractionsEngine';
import { resolveGeminiTransport, transportReceipt, type GeminiNeed, type GeminiTransportDecision, type GeminiTransportReceipt } from './geminiTransport';
import { planReplay, rememberTurn, textOfContent, type EnvelopeTurn } from './geminiEnvelopeStore';
import { supportsTools } from './appTools';
import { prepareGeminiFile } from './geminiFiles';
import { AUDIO_MIME } from './geminiContent';
import type { BudgetInput } from './inferenceBroker';
import type { ContextManifestItem, RequestKind } from './requestTrace';
import type { Effort, GeminiThinkingLevel } from './modelCapabilities';
import { geminiExact } from '../data/geminiArgonContract';
import { ensureTierNotice } from './geminiTierNotice';

/** Stable local identity of a turn. All optional; see geminiEnvelopeStore for what each buys. */
export interface TurnIdentity {
  conversationKey?: string;
  /** Local message ids aligned 1:1 with the request's history (undefined where a message has none — e.g. user lines). */
  turnIds?: Array<string | undefined>;
  /** The id the assistant message being generated WILL have. */
  newTurnId?: string;
  /** The owner's raw text for this turn, when the wire text carries ephemeral extras (attachments, source context). */
  newUserText?: string;
  /** A one-shot request that can never be continued (Compare, Quick Ask, independent planning/review, in-turn retry): record nothing. */
  singleShot?: boolean;
}

export interface GeminiTurnOptions {
  key: string;
  model: string;
  credentialTier?: 'free' | 'paid' | 'unknown';
  /** v6.8.8.12 s2A (A2): Google's Priority tier, where this exact model has it (fastMode.ts). Interactions only. */
  speed?: 'fast';
  background?: boolean;
  explicitCache?: string;
  /** Gemini-shaped history, exactly as the senders already build it. */
  contents: GeminiContent[];
  systemInstruction?: string;
  temperature?: number;
  /** A level the OWNER chose; gated per model. Absent ⇒ the provider default. */
  thinkingLevel?: Effort | GeminiThinkingLevel;
  maxOutputTokens?: number;
  responseMimeType?: 'application/json';
  responseJsonSchema?: Record<string, unknown>;
  signal?: AbortSignal;
  mapsGrounding?: boolean; computerUse?: boolean;
  googleSearch?: boolean;
  imageSearch?: boolean;
  codeExecution?: boolean;
  urlContext?: boolean;
  fileSearchStore?: string;
  functionDeclarations?: Array<{ name: string; description: string; parameters: unknown }>;
  onFunctionCall?: (name: string, args: Record<string, unknown>) => Promise<string>;
  /** v6.8.8.10 s4 (B3): Computer Use answered by TIA's LocAI Browser driver (geminiInteractionsEngine.ts onComputerUse). */
  onComputerUse?: (action: string, args: Record<string, unknown>) => Promise<{ text: string; url?: string; image?: { mimeType: string; data: string } }>;
  maxToolRounds?: number;
  /** The most output one step in the middle of a tool loop may use (geminiInteractionsEngine.ts). */
  toolStepOutputTokens?: number;
  /** Ask for incremental text. Honoured only on the Interactions lane; the compat lane settles once. */
  stream?: boolean;
  onChunk?: (text: string) => void;
  onActivity?: (a: InteractionActivity) => void;
  /** Stable LOCAL identity for continuation (see geminiEnvelopeStore). All optional; a surface without ids still works,
   *  addressed by content and validated by the chain digest. */
  identity?: TurnIdentity;
  trace?: { actionId?: string; parentId?: string; surface?: string; kind?: RequestKind; budget?: BudgetInput; requestedTranscriptMode?: string; contextExtra?: ContextManifestItem[] };
}

export interface GeminiTurnResult {
  text: string;
  servedBy?: string;
  finishReason?: string;
  grounding?: GeminiGroundingSource[];
  codeExecution?: GeminiCodeExecution[];
  searchSuggestions?: string[];
  usage?: { inputTokens: number; outputTokens: number; googleSearchQueries?: number; possibleSearchUsd?: number };
  /** Settled USD from the exact dated rate. `null` = the model's price is unknown (never borrowed). `undefined` = compat lane (caller prices it). */
  costUsd?: number | null;
  usageReceipt?: UsageReceipt;
  /** v6.8.8.10 s1 (A3): the thought summaries the provider returned in this turn's steps (shown folded by TIA; never the answer). */
  thoughts?: string[];
  /** True when `onChunk` already delivered the text incrementally — the caller must not emit it again. */
  streamed: boolean;
  transport: GeminiTransportDecision;
  receipt: GeminiTransportReceipt;
}

/* ── contents ⇄ history ─────────────────────────────────────────────────────── */

type Part = { text?: string; inlineData?: { mimeType: string; data: string }; inline_data?: { mime_type: string; data: string }; fileData?: { mimeType: string; fileUri: string }; file_data?: { mime_type: string; file_uri: string } };
const partsOf = (c: GeminiContent): Part[] => (c.parts ?? []) as Part[];
const textOfParts = (parts: Part[]) => parts.map(p => p.text ?? '').join('');

/** Gemini `contents` → the engine's canonical history (user content in LocAI's own part shape). */
export function contentsToHistory(contents: readonly GeminiContent[]): InteractionHistoryItem[] {
  const out: InteractionHistoryItem[] = [];
  for (const c of contents) {
    const parts = partsOf(c);
    if (c.role === 'model') { out.push({ role: 'assistant', text: textOfParts(parts) }); continue; }
    const blocks: Array<Record<string, unknown>> = [];
    for (const p of parts) {
      const remote = p.fileData ?? (p.file_data ? { mimeType: p.file_data.mime_type, fileUri: p.file_data.file_uri } : undefined);
      const inline = p.inlineData ?? (p.inline_data ? { mimeType: p.inline_data.mime_type, data: p.inline_data.data } : undefined);
      if (remote) blocks.push({ type: remote.mimeType === 'application/pdf' ? 'document' : remote.mimeType.split('/')[0], mime_type: remote.mimeType, uri: remote.fileUri });
      else if (typeof p.text === 'string') blocks.push({ type: 'text', text: p.text });
      else if (inline?.mimeType?.startsWith('image/')) blocks.push({ type: 'image_url', image_url: { url: `data:${inline.mimeType};base64,${inline.data}` } });
      else if (inline?.mimeType?.startsWith('audio/')) {
        const fmt = audioFormatFor(inline.mimeType);
        if (fmt) blocks.push({ type: 'input_audio', input_audio: { data: inline.data, format: fmt } });
      } else if (inline?.mimeType?.startsWith('video/') || inline?.mimeType === 'application/pdf') {
        blocks.push({ type: inline.mimeType === 'application/pdf' ? 'document' : 'video', mime_type: inline.mimeType, data: inline.data });
      } else if (inline) throw new Error(`Unsupported Gemini input MIME: ${inline.mimeType}`);
    }
    out.push({ role: 'user', content: blocks.length ? blocks : '' });
  }
  return out;
}
/** The composer's audio `format` for a mime type (first match; mp4 and m4a share audio/mp4). */
const audioFormatFor = (mime: string): string | undefined => Object.entries(AUDIO_MIME).find(([, m]) => m === mime)?.[0];

/** The completed exchanges in the request, with their local ids, in the shape the replay planner walks. */
export function turnsOf(contents: readonly GeminiContent[], ids?: ReadonlyArray<string | undefined>): EnvelopeTurn[] {
  const turns: EnvelopeTurn[] = [];
  let lastUser = '';
  contents.forEach((c, i) => {
    const text = textOfParts(partsOf(c));
    if (c.role === 'model') turns.push({ id: ids?.[i], user: lastUser, assistant: text });
    else lastUser = text;
  });
  return turns;
}

/** Attach each assistant turn's planned envelope (already validated against the chain). */
export function withEnvelopes(history: InteractionHistoryItem[], envelopes: ReadonlyArray<ProviderContinuationEnvelope | undefined>): InteractionHistoryItem[] {
  let n = 0;
  return history.map(h => {
    if (h.role === 'user') return h;
    const env = envelopes[n++];
    return env ? { ...h, envelope: env } : h;
  });
}

/* ── needs ──────────────────────────────────────────────────────────────────── */

export function needsForTurn(o: GeminiTurnOptions): GeminiNeed[] {
  const needs = new Set<GeminiNeed>(['text']);
  if (o.systemInstruction) needs.add('system-instruction');
  if (o.thinkingLevel) needs.add('thinking');
  if (o.functionDeclarations?.length && o.onFunctionCall) needs.add('function-calling');
  if (o.mapsGrounding) needs.add('google-maps');
  if (o.computerUse) needs.add('computer-use');
  if (o.googleSearch) needs.add('google-search');
  if (o.imageSearch) needs.add('image-search');
  if (o.codeExecution) needs.add('code-execution');
  if (o.urlContext) needs.add('url-context');
  if (o.fileSearchStore) needs.add('file-search');
  if (o.responseMimeType) needs.add('structured-output');
  if (o.stream) needs.add('streaming');
  for (const c of o.contents) for (const p of partsOf(c)) {
    const mime = (p.inlineData?.mimeType ?? p.inline_data?.mime_type ?? p.fileData?.mimeType ?? p.file_data?.mime_type ?? '').toLowerCase();
    if (mime.startsWith('image/')) needs.add('image-input');
    else if (mime.startsWith('audio/')) needs.add('audio-input');
    else if (mime.startsWith('video/')) needs.add('video-input');
    else if (mime === 'application/pdf') needs.add('document-input');
  }
  return [...needs];
}

/* ── the turn ───────────────────────────────────────────────────────────────── */

/** A3: the text of each `thought` step's summary, as the Interactions API returns it (read-only; the steps are never changed). Pure. */
export function thoughtsOf(steps: unknown): string[] {
  const out: string[] = [];
  for (const st of Array.isArray(steps) ? steps : []) {
    const x = st as { type?: unknown; summary?: unknown };
    if (x?.type !== 'thought') continue;
    for (const p of Array.isArray(x.summary) ? x.summary : []) { const q = p as { type?: unknown; text?: unknown }; if (q?.type === 'text' && typeof q.text === 'string' && q.text.trim()) out.push(q.text); }
  }
  return out;
}
export async function geminiTurn(o: GeminiTurnOptions): Promise<GeminiTurnResult> {
  const exact = geminiExact(o.model);
  let toolsNote = '';
  const inactiveArgonSampling = !!exact && o.temperature !== undefined;
  // Shared form preferences may retain another model's temperature. It is an
  // inactive control for Argon, never part of its effective request; record why.
  if (exact) {
    // v6.8.7.2: a saved tool toggle from another model reaches Carbon or Hydrogen only when its contract names that tool
    // (the Gemini 4 set without computer use); the trace says which were left off. Argon keeps its qualified tools.
    if (exact.id !== 'gemini-4-argon') {
      const offered = new Set(exact.tools);
      const dropped: string[] = (['googleSearch','imageSearch','codeExecution','urlContext','fileSearchStore','mapsGrounding','computerUse'] as const).filter(k => !!o[k] && !offered.has(k));
      if (o.functionDeclarations?.length && !offered.has('functions')) dropped.push('functions');
      if (dropped.length) {
        const off: Partial<GeminiTurnOptions> = Object.fromEntries(dropped.map(k => [k === 'functions' ? 'functionDeclarations' : k, undefined]));
        o = { ...o, ...off, ...(dropped.includes('functions') ? { onFunctionCall: undefined } : {}) };
        toolsNote = `${exact.label}: tools not offered (${dropped.join(', ')}).`;
      }
    }
    await ensureTierNotice(o.model, o.key, o.credentialTier);   // v6.8.7.2: Hydrogen's free tier, said once per key
    assertGeminiArgonRequest({key:o.key,model:o.model,credentialTier:o.credentialTier,background:o.background,explicitCache:o.explicitCache,
      generation:{thinkingLevel:o.thinkingLevel as GeminiThinkingLevel|undefined,maxOutputTokens:o.maxOutputTokens},
      tools:{googleSearch:o.googleSearch,imageSearch:o.imageSearch,codeExecution:o.codeExecution,urlContext:o.urlContext,fileSearchStore:o.fileSearchStore,mapsGrounding:o.mapsGrounding,computerUse:o.computerUse,functions:o.functionDeclarations},onFunctionCall:o.onFunctionCall});
    o = {...o,temperature:undefined};
  }
  if (!supportsTools(o.model)) o = { ...o, functionDeclarations: undefined, onFunctionCall: undefined };
  const preflight = resolveGeminiTransport({ model: o.model, needs: needsForTurn(o) });
  if (!preflight.supported) throw new Error(preflight.refusal ?? 'This Gemini request is not supported.');
  // Shared file policy runs before either transport: generic media cannot outrun serialization.
  const contents: GeminiContent[] = [];
  for (const c of o.contents) {
    const parts: GeminiContent['parts'] = [];
    for (const p of partsOf(c)) {
      const inline = p.inlineData ?? (p.inline_data ? { mimeType: p.inline_data.mime_type, data: p.inline_data.data } : undefined);
      const remote = p.fileData ?? (p.file_data ? { mimeType: p.file_data.mime_type, fileUri: p.file_data.file_uri } : undefined);
      if (remote) {
        if (!/^(image|audio|video)\//.test(remote.mimeType) && remote.mimeType !== 'application/pdf') throw new Error(`Unsupported Gemini input MIME: ${remote.mimeType}`);
        if (!/^https:\/\//.test(remote.fileUri)) throw new Error('Gemini file inputs require an explicit HTTPS URI.');
        parts.push({ fileData: remote });
      } else if (inline) {
        if (!/^(image|audio|video)\//.test(inline.mimeType) && inline.mimeType !== 'application/pdf') throw new Error(`Unsupported Gemini input MIME: ${inline.mimeType}`);
        const bytes = Uint8Array.from(atob(inline.data), c => c.charCodeAt(0));
        const f = await prepareGeminiFile(o.key, new File([bytes], 'turn-input', { type: inline.mimeType }), { feature: 'Gemini turn input', signal: o.signal });
        parts.push(f.part.uri ? { fileData: { mimeType: inline.mimeType, fileUri: String(f.part.uri) } } : { inlineData: { mimeType: inline.mimeType, data: String(f.part.data) } });
      } else parts.push(p);
    }
    contents.push({ ...c, parts });
  }
  o = { ...o, contents };
  const decision = resolveGeminiTransport({ model: o.model, needs: needsForTurn(o) });
  if (!decision.supported) throw new Error(decision.refusal ?? 'This Gemini request is not supported.');

  if (o.mapsGrounding && !toolAllowedOnModel('gemini',o.model,'mapsGrounding') || o.computerUse && !toolAllowedOnModel('gemini',o.model,'computerUse')) throw new Error('Selected Gemini model is not eligible for this native tool');
  if (decision.family !== 'interactions') {
    if (o.mapsGrounding || o.computerUse) throw new Error('Maps/Computer Use requires the native Interactions transport');
    // Deliberate compatibility lane (alias, or a capability Interactions lacks). Same gate, same pricing, no streaming.
    const legacy = await geminiGenerate({
      key: o.key, model: o.model, contents: o.contents, systemInstruction: o.systemInstruction, temperature: o.temperature,
      thinkingLevel: o.thinkingLevel, maxOutputTokens: o.maxOutputTokens, responseMimeType: o.responseMimeType,
      responseJsonSchema: o.responseJsonSchema, signal: o.signal, googleSearch: o.googleSearch, codeExecution: o.codeExecution,
      urlContext: o.urlContext, fileSearchStore: o.fileSearchStore, functionDeclarations: o.functionDeclarations,
      onFunctionCall: o.onFunctionCall, maxToolRounds: o.maxToolRounds, trace: o.trace,
    });
    /* The compat lane settles through the SAME exact dated-rate authority as Interactions. Its `usage` already
       folds thinking tokens into output. No usage, or a model with no exact price (a rolling alias), is UNKNOWN
       (`null`) — never priced from a neighbouring model or from the page's own rate table. */
    const costUsd = legacy.costUsd;
    return { ...legacy, costUsd, streamed: false, transport: decision, receipt: transportReceipt(decision) };
  }

  const history0 = contentsToHistory(o.contents);
  /* Which stored envelopes may be replayed? Decided by walking the prompt's chain from the top: an edited turn, or
     trimmed/changed earlier context, withholds the affected envelopes and starts a fresh chain — RECORDED on the trace. */
  const conv = o.identity?.conversationKey;
  const plan = await planReplay(conv, turnsOf(o.contents, o.identity?.turnIds), o.model);
  const history = withEnvelopes(history0, plan.envelopes);
  const lastUserText = (() => { for (let i = history.length - 1; i >= 0; i--) { const h = history[i]; if (h.role === 'user') return textOfContent(h.content); } return ''; })();
  const traceNote = [plan.notes.length ? `Gemini continuation: ${plan.notes.join('; ')}` : '',inactiveArgonSampling?`${exact!.id === 'gemini-4-argon' ? 'Argon' : exact!.label} sampling control inactive by exact model contract; no sampling parameter sent.`:'',toolsNote].filter(Boolean).join(' · ') || undefined;

  let prefix = '';
  const streaming = !!o.stream && !!o.onChunk;
  const result = await runInteractions({
    key: o.key, model: o.model, history, systemInstruction: o.systemInstruction, ...(o.speed ? { speed: o.speed } : {}), credentialTier:o.credentialTier,background:o.background,explicitCache:o.explicitCache,
    generation: { thinkingLevel: o.thinkingLevel as GeminiThinkingLevel | undefined, temperature: o.temperature, maxOutputTokens: o.maxOutputTokens },
    tools: {
      mapsGrounding: o.mapsGrounding, computerUse: o.computerUse, googleSearch: o.googleSearch, imageSearch: o.imageSearch, codeExecution: o.codeExecution, urlContext: o.urlContext, fileSearchStore: o.fileSearchStore,
      functions: o.functionDeclarations?.length && o.onFunctionCall ? (o.functionDeclarations as InteractionFunctionDecl[]) : undefined,
    },
    responseFormat: o.responseMimeType ? { mimeType: o.responseMimeType, schema: o.responseJsonSchema } : undefined,
    onFunctionCall: o.onFunctionCall ? (name, args) => o.onFunctionCall!(name, args) : undefined,
    ...(o.onComputerUse ? { onComputerUse: o.onComputerUse } : {}),
    maxToolRounds: o.maxToolRounds, toolStepOutputTokens: o.toolStepOutputTokens, stream: streaming, onChunk: streaming ? o.onChunk : undefined, onActivity: o.onActivity,
    // The substitution is stated IN the reply, exactly as the legacy lane always did — before any text streams.
    onServedBy: (served, requested) => { prefix = `_[${requested} was overloaded — answered by ${served}]_\n\n`; if (streaming) o.onChunk?.(prefix); },
    signal: o.signal, trace: o.trace, traceNote,
  });

  const text = prefix + result.text;
  // File this turn's exact provider steps under the visible text the owner will see (and later resend).
  if (!o.identity?.singleShot) await rememberTurn(conv, o.identity?.newTurnId, o.identity?.newUserText ?? lastUserText, text, plan.basis, result.envelope);
  return {
    text, servedBy: result.servedBy, finishReason: result.finishReason === 'incomplete' ? 'MAX_TOKENS' : 'STOP',
    grounding: result.grounding, codeExecution: result.codeExecution, searchSuggestions: result.searchSuggestions,
    usage: result.usage, costUsd: result.costUsd, usageReceipt: result.usageReceipt, streamed: streaming,
    transport: result.transport, receipt: transportReceipt(result.transport, { interactionId: result.interactionId }),
    ...(() => { const t = thoughtsOf(result.envelope?.steps); return t.length ? { thoughts: t } : {}; })(),
  };
}
