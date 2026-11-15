// ── src/utils/tai/context/appleCounts.ts (v6.8.7.2 D10) — exact token counts for the Apple route ──
//
// The packer (budget.ts) is pure and synchronous; Apple's token count lives in LocAI Senses (macOS 27 SDK) behind one
// async call. So: collect every text the packer will count, ask LocAI Senses for all of them in one `countTokens` call,
// then pack with a counter that answers from those counts only. A text it was not given (a truncated task) still falls
// back to the estimate, and the manifest then says `estimate`: never a guess shown as exact. Without the SDK (or when
// the call fails or takes longer than a second) the pack is the same as before, marked estimate.
import { packContext, setTokenCounter, type PackInput, type Packed, type TokenCounter } from './budget';
import { nativeInvoke } from '../nativeClient';

type Invoke = typeof nativeInvoke;
const MAX_TEXTS = 64, MAX_CHARS = 200_000;

/**
 * v6.8.7.3 Gate 0: how long a count may take when the caller sizes the wait to the number of texts. LocAI Senses counts
 * one text at a time (`tokenCount(for:)` per text): Ty's Mac took 523–737 ms for three short texts (insights-apple-count),
 * about 175–245 ms a text. The web answer counts its instruction, the question and up to six passages (8 texts, about
 * 1.4–2 s at that rate), longer than the fixed 1 s wait, so the pack fell back to the estimate (`contextCountingExact:
 * false`). 400 ms plus 300 ms a text, at most 3 s. Other routes keep the 1 s wait: they are on a spoken turn's path.
 */
export const COUNT_DEADLINE_MS = 1000;
export function countDeadlineMs(texts: number): number { return Math.min(3000, 400 + 300 * Math.max(1, texts)); }
export interface CountOptions { deadlineMs?: number | 'per-text' }

/** Every text packContext counts for this input (the empty task included), de-duplicated, in a stable order. */
export function textsToCount(input: PackInput): string[] {
  const all = [input.instructions, input.message, input.task ?? '', ...(input.tools ? [JSON.stringify(input.tools)] : []),
    ...[...(input.passages ?? []), ...(input.memory ?? []), ...(input.history ?? [])].map(i => i.text)];
  return [...new Set(all)];
}

/** Ask LocAI Senses to count `texts` exactly. Null when it cannot (no SDK, too much text, an error, or slower than 1 s). */
export async function appleExactCounts(texts: readonly string[], invoke: Invoke = nativeInvoke, opts: CountOptions = {}): Promise<Map<string, number> | null> {
  const nonEmpty = texts.filter(t => t.length > 0);
  if (nonEmpty.length > MAX_TEXTS || nonEmpty.reduce((n, t) => n + t.length, 0) > MAX_CHARS) return null;
  const counts = new Map<string, number>([['', 0]]);
  if (!nonEmpty.length) return counts;
  try {
    const deadlineMs = opts.deadlineMs === 'per-text' ? countDeadlineMs(nonEmpty.length) : opts.deadlineMs ?? COUNT_DEADLINE_MS;
    const { result } = await invoke<{ counts?: unknown }>('senses', 'appleModel', 'countTokens', { texts: nonEmpty }, { deadlineMs, trace: false });
    const list = Array.isArray(result?.counts) ? result.counts : null;
    if (!list || list.length !== nonEmpty.length || list.some(n => typeof n !== 'number' || !Number.isFinite(n) || n < 0)) return null;
    nonEmpty.forEach((t, i) => counts.set(t, list[i] as number));
    return counts;
  } catch { return null; }
}

/** packContext on the Apple route with Apple's own counts where LocAI Senses can give them. Other routes pack as before. */
export async function packContextExact(input: PackInput, invoke: Invoke = nativeInvoke, opts: CountOptions = {}): Promise<Packed> {
  if (input.route !== 'apple') return packContext(input);
  const counts = await appleExactCounts(textsToCount(input), invoke, opts);
  if (!counts) return packContext(input);
  const counter: TokenCounter = t => counts.get(t) ?? null;
  setTokenCounter('apple', counter);
  try { return packContext(input); } finally { setTokenCounter('apple', null); }   // synchronous: nothing else packs meanwhile
}
