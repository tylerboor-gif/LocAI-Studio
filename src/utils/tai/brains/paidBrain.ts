// ── brains/paidBrain.ts (v6.8.8.7 session 3, Gate L1) — the paid deep brain: a model Ty chooses, for this run of LocAI only ──
// Route A (PART106 §509). TIA herself stays free: the paid brain is a brain he chooses, never a default and never chosen
// for him. When he has chosen it, it answers deep turns first; when it cannot (no key, an error before any word, a source
// it may not see), the depth chart goes on as session 2 built it (deepSeat.ts).
//   · The models are every Gemini and Claude model LocAI holds a record for (src/data/geminiArgonContract.ts,
//     src/data/exactModelContracts.ts), each with the settings its record allows: output, and its thinking or effort
//     levels with the record's default. Gemini 4 Hydrogen is pre-selected inside the card.
//   · The choice lives in this module's memory: it is never written anywhere (not `locai:tai:deep-brain:v1`), so a restart
//     of LocAI forgets it, and choosing it changes nothing about the private cloud or its consent.
//   · The page makes the calls, with the keys Ty keeps in Accounts (Gemini, Claude); the launcher holds no key. Gemini's
//     tier is his word, one setting he can see in Accounts › Gemini (GEMINI_KEY_TIER_KEY).
//   · Money (Ty, 24 December): metered, never limited. Every call goes through the inference broker (both engines send through it)
//     with no dollar ceiling (paidBudget): nothing is refused, shortened or sent without its tools for its price. A call that was
//     stopped or broke off is booked too. The turn records its model, tokens and cost; the chip shows the session's spend and
//     Hub › Global Ledger has every row.
//   · Her prompt is the private cloud's own (qwenResponder.ts transport `paid`): persona, memory pack, turns, working line,
//     what LocAI read; L2 decides what of it the paid brain may see.
import { turnOfSignal } from '../origin/turnOrigin';   // v6.8.8.13 s5 (Gate 0)
import { takePicture, pictureFacts, type CloudPicture } from '../senses/cloudPicture';   // v6.8.8.10 s3 (Gate C2)
import { paidMaySee } from './paidSight';   // v6.8.8.10 s3 (Gate C2)
import { paidCardStandingNote } from './paidBrainPrefs';   // v6.8.8.10 s5 (Z0.2)
import { geminiTurn } from '../../geminiTurn';
import { sendClaudeMessage } from '../../anthropic';
import { newActionId, getRequestTrace } from '../../requestTrace';
import { serviceCost } from '../../servicePricing';
import { recordLedger } from '../../ledger';
import { storedAuxiliaryCredentials } from '../../providerConnections';
import type { BudgetRef } from '../../inferenceBroker';
import type { Effort } from '../../modelCapabilities';
import { plainDeeds, type DeepMessage } from '../turn/deepHistory';
import { THOUGHT_MAX_CHARS } from '../sessionProtocol';   // v6.8.8.10 s1 (A3)

export * from './paidChoice';
import { paidModelOf, paidToolOffers, paidChoiceFor, providerName, notePaidChoiceChanged, resetPaidChoiceForTests, type PaidProvider, type PaidModel, type PaidChoice, type TurnRef } from './paidChoice';
/* ── keys and Gemini's tier (L1.4): the page holds them; the launcher never does ── */
export const GEMINI_KEY_TIER_KEY = 'locai:gemini:key-tier:v1';
/** His word that his Gemini key is on the paid tier ('paid'), else 'unknown' (never guessed). */
export function loadGeminiKeyTier(): 'paid' | 'unknown' { try { return globalThis.localStorage?.getItem(GEMINI_KEY_TIER_KEY) === 'paid' ? 'paid' : 'unknown'; } catch { return 'unknown'; } }
export function saveGeminiKeyTier(paid: boolean): void { try { if (paid) globalThis.localStorage?.setItem(GEMINI_KEY_TIER_KEY, 'paid'); else globalThis.localStorage?.removeItem(GEMINI_KEY_TIER_KEY); } catch { /* the earlier word stands */ } notePaidChoiceChanged(); }
let keyOf: (p: PaidProvider) => string = (p) => { try { return (storedAuxiliaryCredentials()[p === 'gemini' ? 'gemini' : 'anthropic'] ?? '').trim(); } catch { return ''; } };
/** v6.8.8.10 s4 (B3): the key the paid brain's provider uses (browser/computerUse.ts runs its own turns with it). */
export const paidKeyFor = (p: PaidProvider): string => keyOf(p);
export function setPaidKeysForTests(f: ((p: PaidProvider) => string) | null): void { keyOf = f ?? ((p) => { try { return (storedAuxiliaryCredentials()[p === 'gemini' ? 'gemini' : 'anthropic'] ?? '').trim(); } catch { return ''; } }); }

export type PaidReady = { ready: true; model: PaidModel } | { ready: false; why: 'not-chosen' | 'no-key' | /** s5 Z0.2: his Paid brain switch is off, or Zero-egress is on */ 'switch-off'; reason: string };
/** May the paid brain answer now? Chosen, and its key is in Accounts. Reading sends nothing. `turn`: for that turn (a phone's own choice). */
export const paidReadiness = (turn?: TurnRef): PaidReady => paidReadinessOf(paidChoiceFor(turn));
/** The same, of a choice nobody holds yet. */
export function paidReadinessOf(c: PaidChoice | null): PaidReady {
  const m = c ? paidModelOf(c.model) : undefined;
  if (!c || !m) return { ready: false, why: 'not-chosen', reason: 'No paid brain is chosen.' };
  { const off = paidCardStandingNote(); if (off) return { ready: false, why: 'switch-off', reason: off }; }   // s5 Z0.2: the card may be chosen; answering waits on his switch
  if (!keyOf(m.provider)) return { ready: false, why: 'no-key', reason: `${m.label} needs a ${providerName(m.provider)} key in Accounts › ${providerName(m.provider)}.` };
  return { ready: true, model: m };
}

export * from './paidSpend';
import { noteSpend, RUN_STAMP, resetPaidSpendForTests } from './paidSpend';
/** v6.8.8.13 s3 (Gate 0.2; Ty, 24 December): what Mac TIA spends is counted and never limited. One record for this run of LocAI, with
 *  no dollar ceiling (0 is none). Cause of a web errand without its browser tool: this said `ceilingUsd: 1` and nothing about hosted
 *  tools, and the broker takes a tool whose price has no upper limit out of any request whose budget does not allow it (§15.3), so
 *  Claude's browser, computer and code tools never left. What a tool costs beyond its tokens is booked as unknown, never as $0. */
export const paidBudget = (id = `tia-paid:${RUN_STAMP}`): BudgetRef => ({ id, ceilingUsd: 0, mode: 'advisory', allowUnresolvedHostedTools: true });

/* ── the call: the deep seat's request in, the deep seat's stream out (qwenResponder.ts transport `paid`) ── */
export interface PaidIdentity { id: string; configSha256: string; runtime: 'provider'; runtimeVersion: string; fixture: false; contextTokens: number }
export const paidIdentity = (m: PaidModel): PaidIdentity => ({ id: `paid-${m.id}`, configSha256: 'provider', runtime: 'provider', runtimeVersion: m.provider, fixture: false, contextTokens: 0 });
type Message = DeepMessage;
/** A turn as Claude's sender takes it: text, or blocks (her earlier tool calls and their results). */
type ClaudeTurn = { role: 'user' | 'assistant'; content: string | Array<{ type: string; text?: string; id?: string; name?: string; input?: unknown; tool_use_id?: string; content?: string }> };
/** v6.8.8.8 s4 (X1): the deep seat's messages as Claude's own turns: her earlier calls as `tool_use` blocks and their
 *  results as a user turn of `tool_result` blocks (Claude's own form, as its sender's tool rounds already send them); text
 *  as text. The system message is taken apart (Claude reads it as `system`). Pure. */
export function claudeTurns(messages: readonly Message[]): ClaudeTurn[] {
  const out: ClaudeTurn[] = [];
  for (const m of messages) {
    if (m.role === 'system') continue;
    if (m.role === 'assistant' && m.tool_calls) {
      out.push({ role: 'assistant', content: [...(m.content.trim() ? [{ type: 'text', text: m.content }] : []),
        ...m.tool_calls.map(c => { let input: unknown = {}; try { input = JSON.parse(c.function.arguments); } catch { /* none */ } return { type: 'tool_use', id: c.id, name: c.function.name, input: input && typeof input === 'object' ? input : {} }; })] });
      continue;
    }
    if (m.role === 'tool') {
      const block = { type: 'tool_result', tool_use_id: m.tool_call_id, content: m.content }, last = out.at(-1);
      if (last?.role === 'user' && Array.isArray(last.content) && last.content.every(b => b.type === 'tool_result')) last.content.push(block); else out.push({ role: 'user', content: [block] });
      continue;
    }
    out.push({ role: m.role === 'assistant' ? 'assistant' : 'user', content: m.content });
  }
  return out;
}
/** What one paid turn cost and used, for the turn's record (L1.4; P7: the hosted tools it had on and what they did). */
export interface PaidReceipt { provider: PaidProvider; model: string; inputTokens: number | null; /** v6.8.8.13 s4: how many of them Claude read from its prompt cache */ cachedTokens?: number; outputTokens: number | null; costUsd: number | null; streamed: boolean; /** v6.8.8.10 s3 (Gate C2): the frame sent with the turn: counts and hash, never bytes */ image?: { mimeType: string; bytes: number; width: number; height: number; sha256: string };
  /** P7: his hosted tools on for this turn, the uses the provider reported, and their share of the cost when it is known. */
  tools?: { on: string[]; used: Array<{ tool: string; count: number }>; usd: number | null } }
export interface PaidEngines { gemini?: typeof geminiTurn; claude?: typeof sendClaudeMessage }
/** P8: her turn tools in the format the deep seat sends them (turn/tools.ts, OpenAI's function format). */
export type PaidTurnTool = { type: 'function'; function: { name: string; description: string; parameters: unknown } };
const refusal = (status: number, code: string, error: string) => new Response(JSON.stringify({ error, code }), { status, headers: { 'Content-Type': 'application/json' } });
const claudeEffort = (level: string): Effort => (level === 'xhigh' ? 'extra' : level) as Effort;
/** v6.8.8.13 s4 (Gate 0.1): a conversation with her on Claude is cached as any chat with Claude is (anthropic.ts `cacheConversation`; Hub ›
 *  Global Ledger › Optimization "Off" turns it off). Cause: this door never said that a turn belongs to a conversation, so her system
 *  message and everything said before were paid in full on every turn. His newest message carries the turn's own note (the time, what
 *  LocAI read), which the next request leaves out, so the cache is marked before it. The tools come first in Claude's prompt, so an ask
 *  with other tools (her answer after a tool carries none) is a start of its own. No conversation (a lesson, `paidAsk`,
 *  `paidRead`): one request, nothing to read again, not marked. Pure. */
export function claudeCacheOf(body: { conversation?: string; spendAs?: 'lesson' }, model: string, tools: ReadonlyArray<{ name: string }>): { cacheConversation?: true; cacheIdentity?: string; lastMessageChanges?: true } {
  if (!body.conversation || body.spendAs === 'lesson') return {};
  return { cacheConversation: true, cacheIdentity: `tia:${body.conversation}:${model}:${tools.map(t => t.name).join(',')}`, lastMessageChanges: true };
}
/** P8: what the paid turn cost when it ended at her tool call: the settled rows the broker traced for this turn. */
/** v6.8.8.7 s5 (U2): a turn that ended at her tool call: its tokens, from the broker's settled rows (as its cost is). */
function tracedTokens(actionId: string): { inputTokens: number | null; outputTokens: number | null } {
  const rows = getRequestTrace().filter(r => r.actionId === actionId && r.usage);
  const sum = (k: 'inputTokens' | 'outputTokens') => rows.some(r => typeof r.usage![k] === 'number') ? rows.reduce((n, r) => n + (typeof r.usage![k] === 'number' ? r.usage![k]! : 0), 0) : null;
  return { inputTokens: sum('inputTokens'), outputTokens: sum('outputTokens') };
}
function tracedUsd(actionId: string): number | null {
  const rows = getRequestTrace().filter(r => r.actionId === actionId && r.usage);
  if (!rows.length || rows.some(r => r.usage!.usd == null || !['actual', 'derived'].includes(r.usage!.confidence))) return null;
  return rows.reduce((n, r) => n + (r.usage!.usd ?? 0), 0);
}
/** v6.8.8.13 s3 (Gate 0.2): what a paid call that ended early (Stop, a broken line) is known to have cost, or null when nothing that is
 *  billed left this Mac: refused before it was sent, or answered with an HTTP error. `usd` null: it was sent, and its cost is not
 *  known. Cause: such a call was on no row at all, and a web errand that broke off was a row of $0. */
export function endedEarly(actionId: string): { usd: number | null } | null {
  const sent = getRequestTrace().filter(r => r.actionId === actionId && !(r.status === 'failed' && /^HTTP /.test(r.error ?? '')) && !/no provider request sent/.test(r.usage?.source ?? ''));
  if (!sent.length) return null;
  const known = sent.every(r => r.usage?.usd != null && ['actual', 'derived'].includes(r.usage.confidence));
  return { usd: known ? sent.reduce((n, r) => n + r.usage!.usd!, 0) : null };
}
/** s7 (O2): the calls of the paid answer's first batch LocAI takes (Apple's tool limit, scripts/tai-native/apple-tool-limits.mjs, is four too). */
export const MAX_PAID_CALLS = 4;
/** A marker the engines throw when LocAI ends the paid turn at her tool call. */
class StoppedForTool extends Error { constructor() { super('stopped for her tool'); this.name = 'StoppedForTool'; } }

/** Never throws but for Stop. A refusal (not chosen, no key) is an HTTP error the responder reads as any failed request.
 *  P8: with `tools` (her turn tools, sent when the deep brain's tools are on), they are the engine's client tools. The first
 *  batch the model calls ends its turn, as the private cloud's does: each call is sent as a `tool` event, in the model's
 *  order (s7, O2), and LocAI runs them after the stream (turn/deepTools.ts through the deep seat), never inside the engine. */
export async function paidGenerate(body: { requestId: string; messages: Message[]; conversation?: string; tools?: readonly PaidTurnTool[]; /** v6.8.8.8 s8 (N3): a lesson he started, not a conversation */ spendAs?: 'lesson' }, signal?: AbortSignal, engines: PaidEngines = {}, onReceipt?: (r: PaidReceipt) => void): Promise<Response> {
  const c = paidChoiceFor({ signal })!, ready = paidReadinessOf(c);   // v6.8.8.13 s5 (Gate 0): the brain of the turn this request belongs to
  if (!ready.ready) return refusal(503, ready.why, ready.reason);
  const m = ready.model, key = keyOf(m.provider);
  const system = body.messages[0]?.role === 'system' ? body.messages[0].content : '';
  /* v6.8.8.8 s4 (X1): her earlier calls go to Claude as its own tool_use and tool_result blocks. Gemini replays only the steps
     it signed itself (geminiInteractionsEngine.ts: steps are never rebuilt from text), so it reads each as the plain line. */
  const rest = body.messages.filter((x, i) => !(i === 0 && x.role === 'system'));
  const turns = plainDeeds(rest).filter(x => x.role === 'user' || x.role === 'assistant');
  /* v6.8.8.10 s3 (Gate C2): a look on this turn, with his "pictures and looks" switch on: the confirmed frame, handed over once
     for this request (senses/cloudPicture.ts) and only when its hash is the one the request names; sent with his last message
     (Gemini an inlineData part, Claude a base64 image block), then the launcher's slot is discarded. Never in the record. */
  const handed = takePicture(body.requestId), named = (body as { image?: { sha256?: unknown } }).image?.sha256;
  const picture = handed && paidMaySee('look') && named === handed.picture.sha256 ? handed.picture : null;
  if (handed && !picture) void handed.discard().catch(() => undefined);
  const lastUser = turns.map(x => x.role).lastIndexOf('user');
  const enc = new TextEncoder(), requestId = body.requestId;
  const hosted = (c.tools ?? []).filter(t => paidToolOffers(m).some(o => o.id === t));
  const fns = (body.tools ?? []).filter(t => t?.type === 'function' && t.function?.name).map(t => ({ name: t.function.name, description: t.function.description, parameters: t.function.parameters }));
  const stream = new ReadableStream<Uint8Array>({
    async start(ctl) {
      const send = (o: Record<string, unknown>) => { try { ctl.enqueue(enc.encode(`${JSON.stringify({ requestId, ...o })}\n`)); } catch { /* closed */ } };
      send({ type: 'started', identity: paidIdentity(m) });
      const t0 = Date.now(); let first: number | null = null, text = '';
      const onChunk = (t: string) => { if (!t) return; if (first === null) first = Date.now() - t0; text += t; send({ type: 'text', text: t }); };
      /* v6.8.8.10 s1 (A3): the provider's thinking, when it returns any, as the same `thought` frames the local worker sends:
         shown folded in the transcript, never spoken (qwenResponder.ts sends it to onThought only). Bounded per reply. */
      let thought = 0;
      const onThinking = (t: string) => { const part = t ? t.slice(0, Math.max(0, THOUGHT_MAX_CHARS - thought)) : ''; if (part) { thought += part.length; send({ type: 'thought', text: part }); } };
      const trace = { actionId: newActionId('tia-paid'), surface: 'tia-deep', kind: 'initial' as const, budget: paidBudget() };
      // P8: the engine's own signal, so LocAI can end the paid turn at her tool call (Stop still ends it as before).
      const own = new AbortController(), onStop = () => own.abort();
      if (signal?.aborted) own.abort(); else signal?.addEventListener('abort', onStop, { once: true });
      /* v6.8.8.8 s7 (O2). Cause: only the first call was sent, so a second call in the same answer (two commands in one
         sentence: both are done, Ty 12-08) never reached LocAI. Both engines hand a batch's calls over one by one, in the
         order the model wrote them, and report what this throws to the model and go on to the next call
         (anthropic.ts sendClaudeMessage, geminiInteractionsEngine.ts); the abort then ends the turn before another round.
         So every call of the first batch is sent, in that order (at most MAX_PAID_CALLS, as Apple's tool limit), and the
         turn still ends there. */
      let called = 0;
      const onCall = async (name: string, args: Record<string, unknown>, id?: string): Promise<string> => {
        if (called < MAX_PAID_CALLS) { called++; send({ type: 'tool', id: String(id ?? (called === 1 ? `call_${requestId}` : `call_${requestId}_${called}`)), name, arguments: JSON.stringify(args ?? {}) }); }
        own.abort(); throw new StoppedForTool();
      };
      const used = new Map<string, number>(), use = (t: string, n = 1) => used.set(t, (used.get(t) ?? 0) + n);
      let booked = false;   // one row a call, whatever ends it; a lesson's cost is a lesson row (N3)
      const book = (usd: number | null) => { if (booked) return; booked = true; noteSpend(usd, { conversation: body.spendAs === 'lesson' ? null : body.conversation ?? null, model: m.id, what: body.spendAs === 'lesson' ? 'lesson' : 'answer', turn: turnOfSignal(signal) }); };
      try {
        let receipt: PaidReceipt;
        try {
          if (m.provider === 'gemini') {
            const r = await (engines.gemini ?? geminiTurn)({ key, model: m.id, credentialTier: loadGeminiKeyTier(), contents: turns.map((x, i) => ({ role: x.role === 'assistant' ? 'model' as const : 'user' as const, parts: [...(picture && i === lastUser ? [{ inlineData: { mimeType: picture.mimeType, data: picture.data } }] : []), { text: x.content }] })),
              ...(system ? { systemInstruction: system } : {}), thinkingLevel: c.level as never, ...(c.fast ? { speed: 'fast' as const } : {}), maxOutputTokens: c.maxOutput, stream: true, onChunk, signal: own.signal, identity: { singleShot: true }, trace,
              ...Object.fromEntries(hosted.map(t => [t, true])), ...(fns.length ? { functionDeclarations: fns, onFunctionCall: (n: string, a: Record<string, unknown>) => onCall(n, a) } : {}) });
            if (r.thoughts?.length) onThinking(r.thoughts.join('\n\n'));   // A3: Gemini's summaries come with its steps
            if (!r.streamed && r.text) onChunk(r.text);
            if (r.usage?.googleSearchQueries) use('googleSearch', r.usage.googleSearchQueries);
            if (r.codeExecution?.length) use('codeExecution', r.codeExecution.length);
            const possible = r.usage?.possibleSearchUsd;
            receipt = { provider: 'gemini', model: m.id, inputTokens: r.usage?.inputTokens ?? null, outputTokens: r.usage?.outputTokens ?? null, costUsd: r.costUsd ?? null, streamed: r.streamed,
              ...(hosted.length ? { tools: { on: hosted, used: [...used].map(([tool, count]) => ({ tool, count })), usd: typeof possible === 'number' ? possible : used.size ? null : 0 } } : {}) };
          } else {
            type ClaudeUsage = { inputTokens: number; outputTokens: number; cost: number; estimated?: boolean; missing?: boolean; receipt?: { cachedInputTokens?: number } };
            const got: { usage: ClaudeUsage | null } = { usage: null };
            await (engines.claude ?? sendClaudeMessage)(key, withClaudePicture(claudeTurns(rest), picture), { model: m.id, systemPrompt: system, maxTokens: c.maxOutput, temperature: 1, effort: claudeEffort(c.level), thinkingMode: 'adaptive', ...(c.fast ? { speed: 'fast' as const } : {}), trace, onThinking, ...claudeCacheOf(body, m.id, fns),
              ...Object.fromEntries(hosted.map(t => [t, true])), ...(fns.length ? { clientTools: fns, onClientTool: (n: string, a: Record<string, unknown>) => onCall(n, a), maxToolRounds: 2 } : {}),
              onToolEvent: (ev: { tool: string; title?: string }) => { if (ev.tool !== 'function_call') use(ev.tool === 'web_search' ? 'webSearch' : ev.tool === 'code_interpreter' ? 'codeInterpreter' : ev.tool); } },
              onChunk, () => undefined, (u) => { got.usage = u; }, own.signal);
            const u = got.usage;
            receipt = { provider: 'anthropic', model: m.id, inputTokens: u?.inputTokens ?? null, ...(typeof u?.receipt?.cachedInputTokens === 'number' ? { cachedTokens: u.receipt.cachedInputTokens } : {}), outputTokens: u?.outputTokens ?? null, costUsd: u && !u.missing ? u.cost : null, streamed: true,
              ...(hosted.length ? { tools: { on: hosted, used: [...used].map(([tool, count]) => ({ tool, count })), usd: used.has('webSearch') ? serviceCost('anthropic.web_search', used.get('webSearch')!) ?? null : used.size ? null : 0 } } : {}) };
          }
        } catch (e) {
          // P8: the turn ended at her tool call: what it cost is what the broker settled for it.
          if (!called || signal?.aborted) throw e;
          receipt = { provider: m.provider, model: m.id, ...tracedTokens(trace.actionId), costUsd: tracedUsd(trace.actionId), streamed: true, ...(hosted.length ? { tools: { on: hosted, used: [...used].map(([tool, count]) => ({ tool, count })), usd: used.size ? null : 0 } } : {}) };
        }
        if (picture) receipt = { ...receipt, image: pictureFacts(picture) };   // C2: counts and hash only
        book(receipt.costUsd);   // before Stop is looked at: what was answered was billed
        if (signal?.aborted) { send({ type: 'cancelled' }); ctl.close(); return; }
        onReceipt?.(receipt);
        if (!text.trim() && !called) { send({ type: 'error', code: 'empty', message: `${m.label} answered with nothing LocAI can say.` }); ctl.close(); return; }
        const ms = Date.now() - t0;
        /* v6.8.8.9 s2 (F4): the turn's receipt carries the fields every seat's does (its prompt and output tokens at the top,
           read by qwenResponder.ts like a local or private-cloud turn's), beside the paid record. */
        send({ type: 'metrics', firstVisibleTextMs: first ?? ms, completionMs: ms, ...(Number.isFinite(receipt.inputTokens) ? { promptTokens: receipt.inputTokens } : {}), ...(Number.isFinite(receipt.outputTokens) ? { outputTokens: receipt.outputTokens } : {}), paid: receipt });
        send({ type: 'completed', metrics: { finishReason: called ? 'tool_calls' : 'stop' } });
      } catch (e) {
        const early = endedEarly(trace.actionId); if (early) book(early.usd);
        if (signal?.aborted) send({ type: 'cancelled' });
        else send({ type: 'error', code: 'provider-error', message: `${m.label} did not answer: ${String((e as Error)?.message ?? e).slice(0, 200)}` });
      } finally { signal?.removeEventListener('abort', onStop); if (handed && picture) void handed.discard().catch(() => undefined); }   // C2: the slot goes once sent
      ctl.close();
    },
  });
  return new Response(stream, { status: 200, headers: { 'Content-Type': 'application/x-ndjson' } });
}
/** v6.8.8.10 s3 (Gate C2): his last message to Claude with the frame first, as the data URI Anthropic's sender turns into a
 *  base64 image block (anthropic.ts sendClaudeMessage). Pure. */
export function withClaudePicture<T extends { role: string; content: unknown }>(turns: T[], picture: CloudPicture | null): T[] {
  if (!picture) return turns;
  const at = turns.map(t => t.role).lastIndexOf('user');
  if (at < 0) return turns;
  const t = turns[at]!, text = typeof t.content === 'string' ? [{ type: 'text', text: t.content }] : Array.isArray(t.content) ? t.content : [];
  return turns.map((x, i) => (i === at ? { ...x, content: [{ type: 'image_url', image_url: { url: `data:${picture.mimeType};base64,${picture.data}` } }, ...text] } : x));
}
export function resetPaidBrainForTests(): void { resetPaidChoiceForTests(); resetPaidSpendForTests(); setPaidKeysForTests(null); }

/* ── v6.8.8.12 s3 (A1): one reading of a model's documentation pages, for Hub › Squad › New models ──
   It is not TIA's paid brain: he names the reader on that page and presses the button, so neither her Companion card nor its switch
   has a say (as with a Decision check). Zero-egress is asked by whoever offers it (utils/factReader.ts). It is billed to the Hub, not
   to her: it writes its own ledger row, `onSpend` gets its cost (null: a call was sent and no cost is known), and it is in none of
   her figures (paidSpend.ts). */
export async function paidRead(m: PaidModel, system: string, prompt: string, o: { signal?: AbortSignal; search?: boolean; maxTokens?: number; contextRef?: string; onSpend?: (usd: number | null, provider: PaidProvider) => void; engines?: PaidEngines }): Promise<string> {
  const key = keyOf(m.provider);
  if (!key) throw new Error(`${m.label} needs a ${providerName(m.provider)} key in Accounts › ${providerName(m.provider)}`);
  const at = Date.now(), actionId = newActionId('new-model-facts'), trace = { actionId, surface: 'new-models', kind: 'initial' as const,     /* Google does not say in its reply whether a search was free under his quota. One is asked for here only for the one reading whose
       page LocAI could not open, and counted at its full price. No dollar ceiling, as for TIA's own calls (paidBudget). */
    budget: paidBudget(`new-model-facts:${RUN_STAMP}`) };
  const level = m.levels.includes('low') ? 'low' : m.defaultLevel, maxTokens = Math.min(o.maxTokens ?? 8000, m.maxOutput);
  let text = '', usd: number | null = null, sent = false, tokens: { inputTokens?: number; outputTokens?: number } = {};
  try {
    if (m.provider === 'gemini') {
      const r = await (o.engines?.gemini ?? geminiTurn)({ key, model: m.id, credentialTier: loadGeminiKeyTier(), contents: [{ role: 'user', parts: [{ text: prompt }] }], systemInstruction: system, thinkingLevel: level as never, maxOutputTokens: maxTokens, ...(o.search ? { googleSearch: true } : {}), signal: o.signal, identity: { singleShot: true }, trace });
      sent = true; text = r.text; usd = typeof r.costUsd === 'number' ? r.costUsd + (r.usage?.possibleSearchUsd ?? 0) : null; tokens = { inputTokens: r.usage?.inputTokens, outputTokens: r.usage?.outputTokens };
    } else {
      await (o.engines?.claude ?? sendClaudeMessage)(key, [{ role: 'user', content: prompt }], { model: m.id, systemPrompt: system, maxTokens, temperature: 0, effort: claudeEffort(level), thinkingMode: 'adaptive', ...(o.search ? { webSearch: true, webSearchMaxUses: 3 } : {}), trace },
        t => { text += t; }, () => undefined, u => { sent = true; usd = u.missing ? null : u.cost; tokens = { inputTokens: u.inputTokens, outputTokens: u.outputTokens }; }, o.signal);
    }
    return text;
  } finally {
    /* A call that failed after it was sent may still have cost something: what the broker settled for it, or unknown. */
    if (!sent && getRequestTrace().some(r => r.actionId === actionId)) { sent = true; usd = tracedUsd(actionId); }
    if (sent) {
      recordLedger({ space: 'new-models', provider: m.provider, model: m.id, usd: usd ?? 0, spendClassification: usd === null ? 'unknown' : 'derived', ...tokens, runId: actionId, operation: 'model-facts', wallMs: Date.now() - at, ...(o.contextRef ? { contextManifestRef: o.contextRef } : {}) } as Parameters<typeof recordLedger>[0]);
      o.onSpend?.(usd, m.provider);
    }
  }
}

/** F6/L1: a short one-text ask of the paid brain (the query writer's one line), metered like any paid turn. Throws when it
 *  cannot answer; the caller hands on to the next writer. */
export async function paidAsk(system: string, prompt: string, signal: AbortSignal, engines: PaidEngines = {}, conversation?: string): Promise<string> {
  const ready = paidReadiness({ signal });   // v6.8.8.13 s5 (Gate 0): the paid brain of the turn this is asked for
  if (!ready.ready) throw new Error(ready.reason);
  const m = ready.model, key = keyOf(m.provider), trace = { actionId: newActionId('tia-paid-query'), surface: 'tia-query-writer', kind: 'initial' as const, budget: paidBudget() };
  const low = m.levels.includes('low') ? 'low' : m.defaultLevel;
  const book = (usd: number | null) => noteSpend(usd, { conversation: conversation ?? null, model: m.id, what: 'query', turn: turnOfSignal(signal) });
  const early = (e: unknown): never => { const had = endedEarly(trace.actionId); if (had) book(had.usd); throw e; };   // v6.8.8.13 s3 (Gate 0.2)
  if (m.provider === 'gemini') {
    const r = await (engines.gemini ?? geminiTurn)({ key, model: m.id, credentialTier: loadGeminiKeyTier(), contents: [{ role: 'user', parts: [{ text: prompt }] }], systemInstruction: system, thinkingLevel: low as never, maxOutputTokens: 1024, signal, identity: { singleShot: true }, trace }).catch(early);
    book(r.costUsd ?? null);
    return r.text;
  }
  let text = '', cost: number | null = null;
  await (engines.claude ?? sendClaudeMessage)(key, [{ role: 'user', content: prompt }], { model: m.id, systemPrompt: system, maxTokens: 1024, temperature: 0, effort: claudeEffort(low), thinkingMode: 'adaptive', trace },
    t => { text += t; }, () => undefined, u => { cost = u.missing ? null : u.cost; }, signal).catch(early);
  book(cost);
  return text;
}
