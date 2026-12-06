// ── resumeReply.ts (v6.8.8.6 session 3, C4) — "continue where you stopped": the unheard rest of her interrupted reply ─────
// Before: nothing handled it. Qwen was told the previous reply was interrupted and what was heard (qwenResponder
// interruptedNote), and Apple was told nothing, so "go on" was answered as a new question, often from the start.
// Now the typed decision's `request` reads it (`resume`, router/intents.ts; no phrase list), and the hybrid brain says the
// rest of the last interrupted reply exactly as she wrote it: what was generated (generatedText) after what Ty heard
// (heardText), from the start of the sentence he was cut off in, so it is spoken as whole sentences. Pure.
import type { TaiTurnRoute, TaiTurnV1 } from './sessionProtocol';

export interface UnheardRest { responseId: string; text: string; fromChar: number; route?: TaiTurnRoute }

const INTERRUPTED = new Set(['interrupted', 'cancelled']);
/** Where the heard text stops inside the generated text: the length of their common start (whitespace-insensitive at
 *  the boundary). Pure. */
export function heardUpTo(generated: string, heard: string): number {
  let i = 0;
  while (i < generated.length && i < heard.length && generated[i] === heard[i]) i++;
  return i;
}
/** Back to the start of the sentence that position `at` falls in (after the last . ! ? or line break before it). Pure. */
export function sentenceStart(text: string, at: number): number {
  if (at <= 0) return 0;
  for (let i = Math.min(at, text.length) - 1; i > 0; i--) if (text[i] === '\n' || (/\s/.test(text[i]) && /[.!?]/.test(text[i - 1]))) return i + 1;
  return 0;
}
/** The last reply of hers that was cut off (interrupted or cancelled) and has words he did not hear; null when there is
 *  none, or when a later reply of hers finished (the conversation moved on). Pure. */
export function unheardRest(turns: readonly TaiTurnV1[] | undefined): UnheardRest | null {
  const replies = (turns ?? []).filter((t): t is Extract<TaiTurnV1, { role: 'assistant' }> => t.role === 'assistant' && !!t.generatedText?.trim());
  const last = replies.at(-1);
  if (!last || !INTERRUPTED.has(String(last.delivery))) return null;
  const generated = last.generatedText, heard = last.heardText ?? '';
  const cut = heardUpTo(generated, heard);
  if (cut >= generated.trimEnd().length) return null;   // he heard all of it
  const from = sentenceStart(generated, cut);
  const text = generated.slice(from).trim();
  return text ? { responseId: last.responseId, text, fromChar: from, ...(last.route ? { route: last.route } : {}) } : null;
}
