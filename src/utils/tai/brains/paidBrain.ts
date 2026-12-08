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
//   · Money: every call goes through the inference broker (both engines send through it) with an advisory budget: always
//     metered, never refused. The turn records its model, tokens and cost; the chip on TIA's tab shows the session's spend.
//   · Her prompt is the private cloud's own (qwenResponder.ts transport `paid`): persona, memory pack, turns, working line,
//     what LocAI read; L2 decides what of it the paid brain may see.
import { GEMINI_EXACT_CONTRACTS } from '../../../data/geminiArgonContract';
import { contractsOf } from '../../../data/exactModelContracts';
import { geminiTurn } from '../../geminiTurn';
import { sendClaudeMessage } from '../../anthropic';
import { newActionId } from '../../requestTrace';
import { storedAuxiliaryCredentials } from '../../providerConnections';
import type { BudgetRef } from '../../inferenceBroker';
import type { Effort } from '../../modelCapabilities';

export type PaidProvider = 'gemini' | 'anthropic';
export interface PaidModel {
  provider: PaidProvider; id: string; label: string;
  /** The most output the record allows, in tokens (thinking included for Gemini). */ maxOutput: number;
  /** Thinking levels (Gemini) or effort levels (Claude), as the record names them, and its default. */ levels: readonly string[]; defaultLevel: string; levelName: 'Thinking' | 'Effort';
  /** The provider's own tools the record documents (L3 offers them as toggles). */ hostedTools: readonly string[];
}
/** [default] The model pre-selected inside the card (the seat's default stays the private cloud). */
export const PAID_DEFAULT_MODEL = 'gemini-4-hydrogen';
/** [default] Output asked of a deep turn: a spoken answer, well under every record's cap. */
export const PAID_DEFAULT_OUTPUT = 4096;
const PROVIDER_NAME: Record<PaidProvider, string> = { gemini: 'Gemini', anthropic: 'Claude' };

/** Every Gemini and Claude model LocAI holds a record for (Claude: those not retired), in the records' order. Pure. */
export function paidModels(): PaidModel[] {
  const gemini = GEMINI_EXACT_CONTRACTS.map((c): PaidModel => ({ provider: 'gemini', id: c.id, label: c.label, maxOutput: c.synchronousOutput, levels: c.thinkingLevels, defaultLevel: c.defaultThinking, levelName: 'Thinking', hostedTools: c.tools }));
  const claude = contractsOf('anthropic').filter(c => c.lifecycle !== 'retired').map((c): PaidModel => ({ provider: 'anthropic', id: c.model, label: c.label, maxOutput: c.maxOutput ?? PAID_DEFAULT_OUTPUT, levels: c.efforts, defaultLevel: c.defaultEffort, levelName: 'Effort', hostedTools: c.hostedTools === 'unknown' ? [] : c.hostedTools }));
  return [...gemini, ...claude];
}
export const paidModelOf = (id: string | null | undefined): PaidModel | undefined => paidModels().find(m => m.id === id);
export const providerName = (p: PaidProvider) => PROVIDER_NAME[p];

/* ── the choice: this run of LocAI only (L1.2) ── */
export interface PaidChoice { model: string; level: string; maxOutput: number }
let choice: PaidChoice | null = null, revision = 0;
const listeners = new Set<() => void>();
const changed = () => { revision++; for (const f of [...listeners]) { try { f(); } catch { /* a reader never breaks the choice */ } } };
export const paidChoice = (): PaidChoice | null => choice;
export const subscribePaidChoice = (f: () => void) => { listeners.add(f); return () => { listeners.delete(f); }; };
export const paidChoiceRevision = () => revision;
/** Ty chose (or cleared) the paid brain. A level or output the record does not allow is refused, never rounded. */
export function setPaidChoice(c: PaidChoice | null): void {
  if (c) {
    const m = paidModelOf(c.model);
    if (!m) throw new Error('LocAI holds no record for that model.');
    if (!m.levels.includes(c.level)) throw new Error(`${m.label} takes ${m.levelName.toLowerCase()} ${m.levels.join(', ')}.`);
    if (!Number.isInteger(c.maxOutput) || c.maxOutput < 256 || c.maxOutput > m.maxOutput) throw new Error(`${m.label} takes 256 to ${m.maxOutput.toLocaleString('en-US')} output tokens.`);
  }
  choice = c ? { ...c } : null;
  changed();
}

/* ── keys and Gemini's tier (L1.4): the page holds them; the launcher never does ── */
export const GEMINI_KEY_TIER_KEY = 'locai:gemini:key-tier:v1';
/** His word that his Gemini key is on the paid tier ('paid'), else 'unknown' (never guessed). */
export function loadGeminiKeyTier(): 'paid' | 'unknown' { try { return globalThis.localStorage?.getItem(GEMINI_KEY_TIER_KEY) === 'paid' ? 'paid' : 'unknown'; } catch { return 'unknown'; } }
export function saveGeminiKeyTier(paid: boolean): void { try { if (paid) globalThis.localStorage?.setItem(GEMINI_KEY_TIER_KEY, 'paid'); else globalThis.localStorage?.removeItem(GEMINI_KEY_TIER_KEY); } catch { /* the earlier word stands */ } changed(); }
let keyOf: (p: PaidProvider) => string = (p) => { try { return (storedAuxiliaryCredentials()[p === 'gemini' ? 'gemini' : 'anthropic'] ?? '').trim(); } catch { return ''; } };
export function setPaidKeysForTests(f: ((p: PaidProvider) => string) | null): void { keyOf = f ?? ((p) => { try { return (storedAuxiliaryCredentials()[p === 'gemini' ? 'gemini' : 'anthropic'] ?? '').trim(); } catch { return ''; } }); }

export type PaidReady = { ready: true; model: PaidModel } | { ready: false; why: 'not-chosen' | 'no-key'; reason: string };
/** May the paid brain answer now? Chosen, and its key is in Accounts. Reading sends nothing. */
export function paidReadiness(): PaidReady {
  const c = choice, m = c ? paidModelOf(c.model) : undefined;
  if (!c || !m) return { ready: false, why: 'not-chosen', reason: 'No paid brain is chosen.' };
  if (!keyOf(m.provider)) return { ready: false, why: 'no-key', reason: `${m.label} needs a ${PROVIDER_NAME[m.provider]} key in Accounts › ${PROVIDER_NAME[m.provider]}.` };
  return { ready: true, model: m };
}
/** The chosen model's name, or null (her line before it answers; the pills when she asks). */
export const paidName = (): string | null => (choice ? paidModelOf(choice.model)?.label ?? null : null);

/* ── the session's spend (L1.4): what the chip shows while a paid model is chosen ── */
export interface PaidSpend { usd: number; turns: number; unpriced: number }
let spend: PaidSpend = { usd: 0, turns: 0, unpriced: 0 };
const spendListeners = new Set<() => void>(); let spendRevision = 0;
export const paidSpend = (): PaidSpend => spend;
export const subscribePaidSpend = (f: () => void) => { spendListeners.add(f); return () => { spendListeners.delete(f); }; };
export const paidSpendRevision = () => spendRevision;
function noteSpend(usd: number | null | undefined): void {
  spend = { usd: spend.usd + (typeof usd === 'number' && Number.isFinite(usd) ? usd : 0), turns: spend.turns + 1, unpriced: spend.unpriced + (typeof usd === 'number' && Number.isFinite(usd) ? 0 : 1) };
  spendRevision++; for (const f of [...spendListeners]) { try { f(); } catch { /* never breaks a turn */ } }
}
/** The chip's words: "$0.04 this session" (and how many turns had no price). Pure. */
export const paidSpendWords = (s: PaidSpend): string => `$${s.usd < 0.01 && s.usd > 0 ? s.usd.toFixed(4) : s.usd.toFixed(2)} this session${s.unpriced ? ` · ${s.unpriced} turn${s.unpriced === 1 ? '' : 's'} without a price` : ''}`;
/** One advisory budget for this run of LocAI: always metered, never refused (inferenceBroker.ts BudgetRef.mode). */
const RUN_STAMP = Date.now().toString(36);
export const paidBudget = (): BudgetRef => ({ id: `tia-paid:${RUN_STAMP}`, ceilingUsd: 1, mode: 'advisory' });

/* ── the call: the deep seat's request in, the deep seat's stream out (qwenResponder.ts transport `paid`) ── */
export interface PaidIdentity { id: string; configSha256: string; runtime: 'provider'; runtimeVersion: string; fixture: false; contextTokens: number }
export const paidIdentity = (m: PaidModel): PaidIdentity => ({ id: `paid-${m.id}`, configSha256: 'provider', runtime: 'provider', runtimeVersion: m.provider, fixture: false, contextTokens: 0 });
type Message = { role: string; content: string };
/** What one paid turn cost and used, for the turn's record (L1.4). */
export interface PaidReceipt { provider: PaidProvider; model: string; inputTokens: number | null; outputTokens: number | null; costUsd: number | null; streamed: boolean }
export interface PaidEngines { gemini?: typeof geminiTurn; claude?: typeof sendClaudeMessage }
const refusal = (status: number, code: string, error: string) => new Response(JSON.stringify({ error, code }), { status, headers: { 'Content-Type': 'application/json' } });
const claudeEffort = (level: string): Effort => (level === 'xhigh' ? 'extra' : level) as Effort;

/** Never throws but for Stop. A refusal (not chosen, no key) is an HTTP error the responder reads as any failed request. */
export async function paidGenerate(body: { requestId: string; messages: Message[]; conversation?: string }, signal?: AbortSignal, engines: PaidEngines = {}, onReceipt?: (r: PaidReceipt) => void): Promise<Response> {
  const ready = paidReadiness();
  if (!ready.ready) return refusal(503, ready.why, ready.reason);
  const m = ready.model, c = choice!, key = keyOf(m.provider);
  const system = body.messages[0]?.role === 'system' ? body.messages[0].content : '';
  const turns = body.messages.filter((x, i) => !(i === 0 && x.role === 'system')).filter(x => x.role === 'user' || x.role === 'assistant');
  const enc = new TextEncoder(), requestId = body.requestId;
  const stream = new ReadableStream<Uint8Array>({
    async start(ctl) {
      const send = (o: Record<string, unknown>) => { try { ctl.enqueue(enc.encode(`${JSON.stringify({ requestId, ...o })}\n`)); } catch { /* closed */ } };
      send({ type: 'started', identity: paidIdentity(m) });
      const t0 = Date.now(); let first: number | null = null, text = '';
      const onChunk = (t: string) => { if (!t) return; if (first === null) first = Date.now() - t0; text += t; send({ type: 'text', text: t }); };
      const trace = { actionId: newActionId('tia-paid'), surface: 'tia-deep', kind: 'initial' as const, budget: paidBudget() };
      try {
        let receipt: PaidReceipt;
        if (m.provider === 'gemini') {
          const r = await (engines.gemini ?? geminiTurn)({ key, model: m.id, credentialTier: loadGeminiKeyTier(), contents: turns.map(x => ({ role: x.role === 'assistant' ? 'model' as const : 'user' as const, parts: [{ text: x.content }] })),
            ...(system ? { systemInstruction: system } : {}), thinkingLevel: c.level as never, maxOutputTokens: c.maxOutput, stream: true, onChunk, signal, identity: { singleShot: true }, trace });
          if (!r.streamed && r.text) onChunk(r.text);
          receipt = { provider: 'gemini', model: m.id, inputTokens: r.usage?.inputTokens ?? null, outputTokens: r.usage?.outputTokens ?? null, costUsd: r.costUsd ?? null, streamed: r.streamed };
        } else {
          type ClaudeUsage = { inputTokens: number; outputTokens: number; cost: number; estimated?: boolean; missing?: boolean };
          const got: { usage: ClaudeUsage | null } = { usage: null };
          await (engines.claude ?? sendClaudeMessage)(key, turns, { model: m.id, systemPrompt: system, maxTokens: c.maxOutput, temperature: 1, effort: claudeEffort(c.level), thinkingMode: 'adaptive', trace },
            onChunk, () => undefined, (u) => { got.usage = u; }, signal);
          const u = got.usage;
          receipt = { provider: 'anthropic', model: m.id, inputTokens: u?.inputTokens ?? null, outputTokens: u?.outputTokens ?? null, costUsd: u && !u.missing ? u.cost : null, streamed: true };
        }
        if (signal?.aborted) { send({ type: 'cancelled' }); ctl.close(); return; }
        noteSpend(receipt.costUsd); onReceipt?.(receipt);
        if (!text.trim()) { send({ type: 'error', code: 'empty', message: `${m.label} answered with nothing LocAI can say.` }); ctl.close(); return; }
        const ms = Date.now() - t0;
        send({ type: 'metrics', firstVisibleTextMs: first ?? ms, completionMs: ms, paid: receipt });
        send({ type: 'completed', metrics: { finishReason: 'stop' } });
      } catch (e) {
        if (signal?.aborted) send({ type: 'cancelled' });
        else send({ type: 'error', code: 'provider-error', message: `${m.label} did not answer: ${String((e as Error)?.message ?? e).slice(0, 200)}` });
      }
      ctl.close();
    },
  });
  return new Response(stream, { status: 200, headers: { 'Content-Type': 'application/x-ndjson' } });
}
export function resetPaidBrainForTests(): void { choice = null; revision = 0; spend = { usd: 0, turns: 0, unpriced: 0 }; spendRevision = 0; setPaidKeysForTests(null); }

/** F6/L1: a short one-text ask of the paid brain (the query writer's one line), metered like any paid turn. Throws when it
 *  cannot answer; the caller hands on to the next writer. */
export async function paidAsk(system: string, prompt: string, signal: AbortSignal, engines: PaidEngines = {}): Promise<string> {
  const ready = paidReadiness();
  if (!ready.ready) throw new Error(ready.reason);
  const m = ready.model, key = keyOf(m.provider), trace = { actionId: newActionId('tia-paid-query'), surface: 'tia-query-writer', kind: 'initial' as const, budget: paidBudget() };
  const low = m.levels.includes('low') ? 'low' : m.defaultLevel;
  if (m.provider === 'gemini') {
    const r = await (engines.gemini ?? geminiTurn)({ key, model: m.id, credentialTier: loadGeminiKeyTier(), contents: [{ role: 'user', parts: [{ text: prompt }] }], systemInstruction: system, thinkingLevel: low as never, maxOutputTokens: 1024, signal, identity: { singleShot: true }, trace });
    noteSpend(r.costUsd ?? null);
    return r.text;
  }
  let text = '', cost: number | null = null;
  await (engines.claude ?? sendClaudeMessage)(key, [{ role: 'user', content: prompt }], { model: m.id, systemPrompt: system, maxTokens: 1024, temperature: 0, effort: claudeEffort(low), thinkingMode: 'adaptive', trace },
    t => { text += t; }, () => undefined, u => { cost = u.missing ? null : u.cost; }, signal);
  noteSpend(cost);
  return text;
}
