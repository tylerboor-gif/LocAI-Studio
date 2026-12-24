// ── decisionCheck.ts (v6.8.8.12 session 2A, B2; Ty 12-23) — "Decision check": a second look by a model that only judges ──
//
// One small paid call to a Decisions model: it is given the evidence and a set of questions, and answers each with a probability,
// writing nothing. It is shared by the new-model intake (does the page really say this?, modelDecisionCheck.ts) and the Hub (can
// this seat do this task?, hubPlanDecision.ts). It decides nothing: its rows are shown to Ty, and no button waits for it.
//   · Who judges: Ty's choice (s2B; Gemini Decision 2 until he picks), and the other one when the chosen one has no key. With
//     neither key, or with Zero-egress on, it says why it cannot run and nothing is sent.
//   · Money: each call has its own ceiling (CHECK_CEILING_USD), is bounded before it is sent, metered by the broker and written
//     to the Global Ledger like every other call. What it cost is shown with its answer.
//   · This is the one file outside the Governor that may use its judges (tests/storage-integrity/governor-evidence-integrity.tsx).
//   · A probability is the model's own; "sure" and "not sure" are only its size (SURE).
import { storedAuxiliaryCredentials } from './providerConnections';
import { sendCloudDecision, type CloudDecisions } from './governor/cloudDecision';
import { GEMINI_DECISIONS, geminiUnsupported } from './governor/geminiDecision';
import { LUNA_DECISIONS } from './governor/luna';
import { governorFingerprint, type Judgment, type Question } from './governor/protocol';
import { getGeminiKey } from './gemini';
import { cloudBlockedReason } from './tai/cloudPrefs';

/** The most one check may cost. A full plan or a full card is a few thousand tokens: about a tenth of a cent. */
export const CHECK_CEILING_USD = 0.02;
/** At or above this the model is sure; between it and its opposite it is not. */
export const SURE = 0.7;
const pct = (p: number) => `${Math.round(p * 100)}%`;

/** A stable name for exactly this content: an answer belongs to the evidence it was about. */
export const contentKey = governorFingerprint;

export type CheckState = 'pass' | 'warn' | 'unsure';
export interface CheckRow { id: string; label: string; state: CheckState; /** what it says, in one line */ words: string; /** the model's own probability for what `words` says */ probability?: number }
export interface DecisionCheckResult { at: number; model: string; label: string; rows: CheckRow[]; usd: number | null; inputTokens?: number; error?: string }
/** One thing to ask, and how its answer reads as a row. */
export interface CheckItem { question: Question; label: string; read: (a: Judgment) => Pick<CheckRow, 'state' | 'words' | 'probability'> }

/** A yes/no question whose right answer is known: green when the model is sure of it, amber when it is sure of the opposite or not sure. */
export function yesNo(id: string, label: string, instructions: string, expect: boolean, words: { good: string; bad: string }): CheckItem {
  return { label, question: { id, kind: 'boolean', instructions }, read: a => {
    const yes = a.distribution?.find(d => d.value === true)?.probability ?? (a.value === true ? a.confidence ?? 1 : 1 - (a.confidence ?? 1));
    const good = expect ? yes : 1 - yes;
    return good >= SURE ? { state: 'pass', words: words.good, probability: good } : good <= 1 - SURE ? { state: 'warn', words: words.bad, probability: 1 - good } : { state: 'unsure', words: `Not sure: ${words.bad.charAt(0).toLowerCase()}${words.bad.slice(1)}`, probability: 1 - good };
  } };
}

export interface CheckKeys { gemini: string; openai: string }
export const storedCheckKeys = (): CheckKeys => { const openai = storedAuxiliaryCredentials().openai ?? ''; return { gemini: (getGeminiKey() ?? '').trim(), openai: openai.trim() }; };
/** The two judges he can choose between, in the order they are offered. */
export type JudgeId = 'gemini' | 'luna';
export const JUDGES: ReadonlyArray<{ id: JudgeId; judge: CloudDecisions; key: keyof CheckKeys }> = [{ id: 'gemini', judge: GEMINI_DECISIONS, key: 'gemini' }, { id: 'luna', judge: LUNA_DECISIONS, key: 'openai' }];
const JUDGE_KEY = 'locai:decision-check:judge:v1', judgeListeners = new Set<() => void>();
/** His judge, one preference on this Mac for every Decision check. Anything else stored reads as the default. */
export const chosenJudge = (): JudgeId => { try { return localStorage.getItem(JUDGE_KEY) === 'luna' ? 'luna' : 'gemini'; } catch { return 'gemini'; } };
export function chooseJudge(id: JudgeId): void { try { if (id === 'luna') localStorage.setItem(JUDGE_KEY, id); else localStorage.removeItem(JUDGE_KEY); } catch { /* it stays as it was */ } for (const f of [...judgeListeners]) f(); }
export const subscribeJudge = (f: () => void) => { judgeListeners.add(f); return () => { judgeListeners.delete(f); }; };
/** The judges whose key is connected: a choice is offered only when both are. */
export const judgesConnected = (keys: CheckKeys = storedCheckKeys()) => JUDGES.filter(j => keys[j.key]);
export type CheckReady = { ready: true; judge: CloudDecisions; key: string; label: string } | { ready: false; reason: string };
export function decisionCheckReady(keys: CheckKeys = storedCheckKeys(), blocked: string | null = cloudBlockedReason(), want: JudgeId = chosenJudge()): CheckReady {
  if (blocked) return { ready: false, reason: blocked };
  const can = judgesConnected(keys), j = can.find(x => x.id === want) ?? can[0];
  return j ? { ready: true, judge: j.judge, key: keys[j.key], label: j.judge.candidate.label } : { ready: false, reason: 'Connect a Gemini key (or an OpenAI key) in Accounts first.' };
}

/** The most a call can cost: a token is at least one byte of what is sent. */
export function checkBoundUsd(judge: CloudDecisions, input: string, items: readonly CheckItem[]): number | null {
  const bytes = new TextEncoder().encode(JSON.stringify(judge.body(input, setOf(items)))).length, r = judge.rates(bytes);
  return r ? (bytes * r.rates.input) / 1e6 : null;
}
const setOf = (items: readonly CheckItem[]) => ({ id: 'decision-check', version: 1, label: 'Decision check', questions: items.map(i => i.question) });

/** Ask once. Never throws: a check that could not run says so in `error`, with no rows. */
export async function runDecisionCheck(o: { items: readonly CheckItem[]; input: string; purpose: { space: string; operation: string; reason: string; contextRef?: string }; ready?: CheckReady; signal?: AbortSignal; onSpend?: (usd: number, provider: string) => void }): Promise<DecisionCheckResult> {
  const ready = o.ready ?? decisionCheckReady(), at = Date.now();
  if (!ready.ready) return { at, model: '', label: '', rows: [], usd: 0, error: ready.reason };
  const { judge, key, label } = ready, none = { at, model: judge.candidate.model, label, rows: [] as CheckRow[] };
  if (!o.items.length) return { ...none, usd: 0, error: 'There is nothing to check yet.' };
  const items = judge === GEMINI_DECISIONS ? o.items.filter(i => geminiUnsupported(i.question) === null) : o.items;
  const bound = checkBoundUsd(judge, o.input, items), runId = `decision-check-${at.toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
  try {
    const r = await sendCloudDecision(judge, { apiKey: key, input: o.input, questions: setOf(items), runId, budget: { id: runId, ceilingUsd: CHECK_CEILING_USD, allowUnknownPricing: false },
      forecastUsd: bound === null ? null : bound / 4, boundUsd: bound, signal: o.signal, onSpend: usd => o.onSpend?.(usd, judge.candidate.provider),
      purpose: { surface: o.purpose.space, space: o.purpose.space, stage: 'decision-check', operation: o.purpose.operation, reason: o.purpose.reason, ...(o.purpose.contextRef ? { contextRef: o.purpose.contextRef } : {}), note: 'Decision check; it decides nothing' } });
    const cost = { usd: r.usage.usd ?? null, ...(r.usage.inputTokens !== undefined ? { inputTokens: r.usage.inputTokens } : {}) };
    if (r.status !== 'completed') return { ...none, ...cost, error: r.error ?? 'The check did not finish.' };
    if (r.answers.length && r.answers.every(a => a.refused)) return { ...none, ...cost, error: `${label} would not judge this.` };
    const rows = items.map((item): CheckRow => { const a = r.answers.find(x => x.questionId === item.question.id);
      return { id: item.question.id, label: item.label, ...(a && !a.refused && !a.unsupported ? item.read(a) : { state: 'unsure' as const, words: `${label} gave no answer.` }) }; });
    return { ...none, ...cost, rows };
  } catch (e) { return { ...none, usd: 0, error: e instanceof Error ? e.message : String(e) }; }
}
/** "$0.0004", or "under $0.0001"; an unknown cost is said to be unknown. */
export const checkCost = (usd: number | null): string => (usd === null ? 'cost not reported' : usd === 0 ? '$0' : usd < 0.0001 ? 'under $0.0001' : `$${usd.toFixed(4)}`);
export const checkSummary = (r: DecisionCheckResult): string => { const n = r.rows.filter(x => x.state !== 'pass').length; return r.error ? r.error : n ? `${n} of ${r.rows.length} to look at` : `All ${r.rows.length} look right`; };
export const rowSureness = (r: CheckRow): string => (r.probability === undefined ? '' : `${pct(r.probability)} sure`);
