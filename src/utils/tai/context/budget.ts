// ── context/budget.ts (v6.8.7.1 D5, Gate 4) — one packer for every local route: the host does the remembering ─────────
//
// Apple's on-device model has an 8K window on macOS 27 (4K fallback when macOS reports nothing); Qwen is configured for
// 16K. Every local route (Apple, Qwen, the Shelf reader, the web reader) packs its request here, so each slice has one
// rule and one receipt:
//
//   instructions and tool schemas   measured, fixed, never dropped
//   task projection                 ≤ 8% of the window (cut to fit, never dropped)
//   retrieved passages              ≤ 45% (lowest-ranked dropped first)
//   memory                          ≤ 8%  (memory/packer.ts budgets derive from this)
//   history                         ≤ 15% (the last 2 turns verbatim, then the rolling summary, then older turns)
//   output reserve                  15%, never under 512 tokens, never given away
//   the owner's message             always sent
//
// Overflow order: the lowest-ranked passages, then the oldest history, then memory. Instructions, the task projection
// and the output reserve are never dropped. Counting is the native token count where one is wired (the afm-native-context
// path), otherwise characters ÷ 3, marked `estimate`. An estimate is never shown as exact. The manifest is recorded on
// the turn: what was supplied, omitted and truncated, and whether the counts were exact.
import { appleContextBasis, appleContextTokens } from '../appleContext';
// v6.8.7.1.1: the manifest's types live in sessionProtocol.ts (the closed pure chain the TAI Companion reads), and are
// re-exported here unchanged.
import type { BudgetRoute, ContextWindow, SliceUse, ContextManifest } from '../sessionProtocol';
import { DEFAULT_LOCAL_MODEL, contextOf, seatedLocalModel } from '../localModels';
export type { BudgetRoute, ContextWindow, SliceUse, ContextManifest };
export const SHARES = Object.freeze({ task: 0.08, passages: 0.45, memory: 0.08, history: 0.15, output: 0.15 });
export const MIN_OUTPUT_TOKENS = 512;
export const CHARS_PER_TOKEN = 3;
/** The local model's configured window: its profile's (scripts/local-models.json; v6.8.8.9 s1 Gate A). The worker and
 *  qwenResponder.ts accept only an identity with that context. */
export const QWEN_CONTEXT_TOKENS = contextOf(DEFAULT_LOCAL_MODEL);
/** v6.8.8.9 s4 (G3): the window of the local model in the seat (its profile's, or what its config states within the ceiling). */
export const localContextTokens = (): number => contextOf(seatedLocalModel());
/** The history slice keeps at least this many of the newest turns verbatim (when they fit at all). */
export const VERBATIM_TURNS = 2;

/* ── v6.8.8.11 session 3 (Gate B): one transcript, one projection per brain ──
   Cause: every deep brain was packed for the local model's 16K window (its history slice, 7,371 characters; its 64 messages;
   its manifest), so Claude, Gemini and Apple's private cloud forgot what Qwen would have had to. The conversation has one
   lossless transcript (the session's turns); what a brain is sent of it is its projection, by the numbers in this one table.
   Nothing a smaller brain leaves out is lost to a larger one: each turn projects the transcript afresh.
     tokens   the window LocAI plans that brain's request for (not the provider's limit): the paid brain's keeps a long
              conversation whole and a turn's cost bounded; the private cloud's sits inside its 64,000-character budget
              (locai-pcc-service.mjs PCC_PROMPT_BUDGET_CHARS) with her persona, memory and what LocAI read.
     history  the characters of earlier conversation it is sent.
     request  its most messages and bytes (the private cloud's 80 are its service's own bound, cleanMessages). */
const CLOUD_WINDOWS = Object.freeze({
  pcc: Object.freeze({ tokens: 32_000, historyChars: 24_000 }),
  paid: Object.freeze({ tokens: 64_000, historyChars: 60_000 }),
});
const isCloudRoute = (route: BudgetRoute): route is 'pcc' | 'paid' => route === 'pcc' || route === 'paid';
const REQUEST_LIMITS: Readonly<Record<'qwen' | 'pcc' | 'paid', { maxMessages: number; maxBytes: number }>> = Object.freeze({
  qwen: Object.freeze({ maxMessages: 64, maxBytes: 230 * 1024 }), pcc: Object.freeze({ maxMessages: 80, maxBytes: 256 * 1024 }), paid: Object.freeze({ maxMessages: 160, maxBytes: 384 * 1024 }) });
/** The characters of earlier conversation a brain is sent. */
export const historyBudgetCharsFor = (route: BudgetRoute): number => (isCloudRoute(route) ? CLOUD_WINDOWS[route].historyChars : sliceChars(route, 'history'));
/** The most messages and bytes one request to a brain holds. Pure. */
export const requestLimitsFor = (route: BudgetRoute): { maxMessages: number; maxBytes: number } => REQUEST_LIMITS[route === 'apple' ? 'qwen' : route];
/** When the older turns give way to Apple's rolling summary, in characters of conversation: the local model's as it has been
 *  (6,000, from which the summary is also kept ready for every brain), a cloud's near its own budget. */
export const COMPACTION_FROM_CHARS = 6000, COMPACTION_SHARE = 0.85;
export const compactsFrom = (route: BudgetRoute): number => (isCloudRoute(route) ? Math.floor(historyBudgetCharsFor(route) * COMPACTION_SHARE) : COMPACTION_FROM_CHARS);

export function contextWindow(route: BudgetRoute): ContextWindow {
  if (isCloudRoute(route)) return { route, tokens: CLOUD_WINDOWS[route].tokens, basis: 'configured' };
  return route === 'apple' ? { route, tokens: appleContextTokens(), basis: appleContextBasis() } : { route, tokens: localContextTokens(), basis: 'configured' };
}

/** A native token counter returns a count, or null when it cannot count this text. */
export type TokenCounter = (text: string) => number | null;
const counters: Partial<Record<BudgetRoute, TokenCounter>> = {};
/** Wire the native counter for a route (Apple's on macOS 27 through LocAI Senses). Null removes it. */
export function setTokenCounter(route: BudgetRoute, counter: TokenCounter | null): void { if (counter) counters[route] = counter; else delete counters[route]; }
export function countTokens(text: string, route: BudgetRoute): { tokens: number; exact: boolean } {
  const n = counters[route]?.(text);
  if (typeof n === 'number' && Number.isFinite(n) && n >= 0) return { tokens: Math.ceil(n), exact: true };
  return { tokens: Math.ceil(String(text ?? '').length / CHARS_PER_TOKEN), exact: false };
}

/** A slice's budget in tokens, and in characters for callers that still budget by characters. */
export const sliceTokens = (w: ContextWindow, slice: keyof typeof SHARES) => slice === 'output' ? Math.max(MIN_OUTPUT_TOKENS, Math.round(w.tokens * SHARES.output)) : slice === 'history' && isCloudRoute(w.route) ? Math.floor(CLOUD_WINDOWS[w.route].historyChars / CHARS_PER_TOKEN) : Math.floor(w.tokens * SHARES[slice]);
export const sliceChars = (route: BudgetRoute, slice: keyof typeof SHARES) => sliceTokens(contextWindow(route), slice) * CHARS_PER_TOKEN;

export interface PackItem { id: string; text: string; kind?: string; /** passages: 0 = best */ rank?: number }
export interface PackInput {
  route: BudgetRoute; window?: ContextWindow;
  instructions: string; tools?: unknown;
  task?: string;
  passages?: readonly PackItem[];
  memory?: readonly PackItem[];
  /** Oldest first. A rolling summary is an item with kind 'summary'. */
  history?: readonly PackItem[];
  message: string;
}
export interface Packed { task: string; passages: PackItem[]; memory: PackItem[]; history: PackItem[]; manifest: ContextManifest }

/** Pack one request. Pure: no storage, no network. */
export function packContext(input: PackInput): Packed {
  const w = input.window ?? contextWindow(input.route);
  let exact = true;
  const count = (t: string) => { const c = countTokens(t, input.route); if (!c.exact) exact = false; return c.tokens; };
  const reserve = sliceTokens(w, 'output');
  const available = w.tokens - reserve;
  const fixedTokens = count(input.instructions) + (input.tools ? count(JSON.stringify(input.tools)) : 0);
  const messageTokens = count(input.message);
  const omitted: ContextManifest['omitted'] = [], truncated: ContextManifest['truncated'] = [];

  // Task projection: cut to its share, never dropped.
  let task = input.task ?? '';
  const taskBudget = sliceTokens(w, 'task');
  if (task && count(task) > taskBudget) { const to = taskBudget * CHARS_PER_TOKEN; truncated.push({ id: 'task', kind: 'task', fromChars: task.length, toChars: to }); task = `${task.slice(0, Math.max(0, to - 1))}…`; }

  // Passages: best first, while they fit their share.
  const passBudget = sliceTokens(w, 'passages');
  const sized = (items: readonly PackItem[] | undefined, kind: string) => (items ?? []).map(i => ({ ...i, kind: i.kind ?? kind, tokens: count(i.text) }));
  const passIn = sized(input.passages, 'passage').sort((a, b) => (a.rank ?? 0) - (b.rank ?? 0));
  const passages: typeof passIn = []; let used = 0;
  for (const p of passIn) { if (used + p.tokens <= passBudget) { passages.push(p); used += p.tokens; } else omitted.push({ id: p.id, kind: p.kind!, reason: 'passage-budget' }); }

  // Memory: in the order recalled, while it fits.
  const memBudget = sliceTokens(w, 'memory');
  const memory: ReturnType<typeof sized> = []; used = 0;
  for (const m of sized(input.memory, 'memory')) { if (used + m.tokens <= memBudget) { memory.push(m); used += m.tokens; } else omitted.push({ id: m.id, kind: m.kind!, reason: 'memory-budget' }); }

  // History: the newest VERBATIM_TURNS turns first, then the rolling summary, then older turns newest-first.
  const histBudget = sliceTokens(w, 'history');
  const histIn = sized(input.history, 'turn');
  const summaryIdx = histIn.findIndex(h => h.kind === 'summary');
  const turns = histIn.map((h, i) => ({ h, i })).filter(x => x.h.kind !== 'summary');
  const order = [...turns.slice(-VERBATIM_TURNS).reverse(), ...(summaryIdx >= 0 ? [{ h: histIn[summaryIdx], i: summaryIdx }] : []), ...turns.slice(0, -VERBATIM_TURNS).reverse()];
  const keep = new Set<number>(); used = 0;
  for (const x of order) { if (used + x.h.tokens <= histBudget) { keep.add(x.i); used += x.h.tokens; } else omitted.push({ id: x.h.id, kind: x.h.kind!, reason: 'history-budget' }); }
  const history = histIn.filter((_, i) => keep.has(i));

  // Overflow: lowest-ranked passages, then the oldest history, then memory. Never instructions, task or reserve.
  const total = () => fixedTokens + count(task) + messageTokens + [...passages, ...memory, ...history].reduce((n, x) => n + x.tokens, 0);
  while (total() > available && passages.length) { const p = passages.pop()!; omitted.push({ id: p.id, kind: p.kind!, reason: 'overflow' }); }
  while (total() > available && history.length) { const h = history.shift()!; omitted.push({ id: h.id, kind: h.kind!, reason: 'overflow' }); }
  while (total() > available && memory.length) { const m = memory.pop()!; omitted.push({ id: m.id, kind: m.kind!, reason: 'overflow' }); }

  const strip = <T extends { tokens: number }>(xs: T[]) => xs.map(({ tokens: _t, ...rest }) => rest as unknown as PackItem);
  const totalTokens = total();
  const manifest: ContextManifest = {
    route: input.route, windowTokens: w.tokens, windowBasis: w.basis, counting: exact ? 'exact' : 'estimate',
    outputReserve: reserve, fixedTokens, totalTokens, overBudget: totalTokens > available,
    slices: {
      task: { tokens: count(task), budget: taskBudget }, passages: { tokens: passages.reduce((n, x) => n + x.tokens, 0), budget: passBudget },
      memory: { tokens: memory.reduce((n, x) => n + x.tokens, 0), budget: memBudget }, history: { tokens: history.reduce((n, x) => n + x.tokens, 0), budget: histBudget },
      message: { tokens: messageTokens },
    },
    supplied: [...passages, ...memory, ...history].map(x => ({ id: x.id, kind: x.kind!, tokens: x.tokens })),
    omitted, truncated,
  };
  return { task, passages: strip(passages), memory: strip(memory), history: strip(history), manifest };
}

/** One line for a turn's route reason: what the packer did, honest about estimates. */
export function manifestLine(m: ContextManifest): string {
  const est = m.counting === 'estimate' ? ' (estimated: characters ÷ 3)' : ' (exact)';
  return `Context ${m.totalTokens + m.outputReserve}/${m.windowTokens} tokens${est}: ${m.supplied.length} item(s) supplied, ${m.omitted.length} left out, ${m.truncated.length} cut.`;
}
