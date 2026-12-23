// ── memory/usage.ts (v6.8.7.3 D2) — using a memory, and what the owner's next words do to it ──
// Deterministic. A memory counts as used when the reply shares its content words. The owner's next turn either corrects
// it ("that's wrong", "forget that", "no, it's …": corrected or deleted on the spot) or lets it stand, which reinforces
// a noticed memory. A noticed memory is confirmed in passing the first time TIA uses it, once.
import type { TaiMemory } from '../contracts';

import { usedItems, correctionTarget } from '../../../../scripts/tai-store/memoryUse.mjs';

export interface RecalledItem { id: string; text: string; tier: NonNullable<TaiMemory['tier']>; /** this noticed memory is being confirmed in passing this turn */ confirm?: boolean }

/** Which recalled memories the reply actually used: at least two shared content words, or 40% of the memory's.
 *  v6.8.8.6 session 4 (D1): the one measure, shared with sleep (scripts/tai-store/memoryUse.mjs replyUsed). */
export function usedMemories(reply: string, items: readonly RecalledItem[]): RecalledItem[] { return usedItems(reply, items); }
/** D3: the used memory his correction is about, or null when his words do not single one out (never all, never the first). */
export function correctedMemory<T extends { text: string }>(words: string, used: readonly T[]): T | null { return correctionTarget(words, used); }

export type Correction = { kind: 'forget' } | { kind: 'replace'; replacement: string };
const norm = (s: string) => s.replace(/[‘’]/g, "'").replace(/\s+/g, ' ').trim();
/** The owner's turn right after TIA used a memory: a correction, or null. Only at the start of the turn. */
export function correctionOf(text: string): Correction | null {
  const t = norm(text).replace(/^(?:hey\s+)?tai[,.!\s]+/i, '');
  let m = /^(?:no[,.!]?\s+)?(?:that's|that is|thats|that was|you're|you are|youre) (?:wrong|not right|incorrect|not true|mistaken)\b[,.!;:\s-]*(?:(?:it's|it is|i'm|i am|actually)\b)?[,\s]*(.*)$/i.exec(t);
  if (m) { const rest = m[1]!.trim(); return rest.length >= 3 ? { kind: 'replace', replacement: fullSentence(t, rest) } : { kind: 'forget' }; }
  if (/^(?:please\s+)?forget (?:that|it|about that)\b(?!\s+object)/i.test(t)) return { kind: 'forget' };
  m = /^no(?:pe)?[,.!]?\s+((?:it's|it is|i'm|i am|i have|i've|i use|i'm on|my|we|actually)\b.{2,200})$/i.exec(t);
  if (m) return { kind: 'replace', replacement: m[1]!.replace(/^actually[,\s]+/i, '').trim() };
  return null;
}
const fullSentence = (whole: string, rest: string) => (/^(it's|it is|i'm|i am|actually)\b/i.test(whole.slice(whole.length - rest.length - 12)) ? `it's ${rest}` : rest).replace(/[.!\s]+$/, '');

/** A question about an earlier conversation ("what did we decide about the projector last week?"). */
export function pastConversationQuestion(text: string): boolean {
  const t = norm(text).toLowerCase();
  return /\b(last (week|time|month|night|session)|yesterday|the other day|a (few|couple of) days ago|earlier this (week|month)|previously|the last time we|when we (last )?(talked|spoke|discussed)|did we (decide|say|agree|talk|discuss|settle)|what did (we|i|you) (decide|say|agree|talk about|discuss|conclude)|we (decided|agreed|talked about|discussed)|our (last|previous|earlier) (conversation|chat|talk)|remind me what we)\b/.test(t);
}

/* v6.8.8.6 session 4 (D2). Before: one slot, the last recall, taken by whichever reply completed next. A recall that gave
   up waiting (MEMORY_WAIT_MS) still landed in the slot after its turn was answered without it, and a later turn that
   recalled nothing was judged against it, so a use, a reinforcement or a correction could land on the wrong turn. Now each
   recall is kept under its own turn; a reply takes only its own turn's recall; a turn that was answered (or gave up on
   recall) is closed, and a recall arriving for a closed turn is discarded. Nothing here is persisted. */
const recalls = new Map<string, RecalledItem[]>(), closed = new Set<string>();
const bound = <T>(m: Map<string, T> | Set<string>, n: number) => { while (m.size > n) m.delete(m.keys().next().value!); };
export function noteRecall(turnId: string | undefined, items: RecalledItem[]): void {
  if (!turnId || closed.has(turnId)) return;
  recalls.delete(turnId);
  if (items.length) { recalls.set(turnId, items); bound(recalls, 16); }
}
/** v6.8.8.11 s4 (Gate C): what recall_past found joins what the turn recalled, so a correction right after it lands on it. */
export function addRecall(turnId: string | undefined, items: RecalledItem[]): void {
  if (!turnId || !items.length) return;
  const have = recalls.get(turnId) ?? [];
  recalls.set(turnId, [...have, ...items.filter(i => !have.some(h => h.id === i.id))]); bound(recalls, 16);
}
/** The turn is answered (or stopped waiting for recall): its recall, if any, is taken; anything arriving later is dropped. */
export function closeRecall(turnId: string | undefined): void { if (!turnId) return; recalls.delete(turnId); closed.add(turnId); bound(closed, 200); }
export function takeRecall(turnId: string | undefined): { turnId: string; items: RecalledItem[] } | null {
  if (!turnId) return null;
  const items = recalls.get(turnId) ?? null;
  closeRecall(turnId);
  return items ? { turnId, items } : null;
}
/** Tests only. */
export function resetRecallsForTests(): void { recalls.clear(); closed.clear(); }

/* v6.8.8.6 session 4B (Gate C4, Ty agreed 12-06): she asks which memory. Session 4 recorded a correction that could mean
   either of two memories as "Not sure which" and changed nothing. Now, when his correction comes right after a reply that
   used two or more memories and his words do not single one out, her reply to it is a few-word question asking which
   (askWhich.ts, written by Apple); his answer lands the correction (observer.ts). Nothing changes until he answers. Per
   conversation, in this page only; nothing persisted. */
export interface UsedBefore { turnId: string; items: Array<{ id: string; text: string }> }
export interface WhichAsk { items: Array<{ id: string; text: string }>; replacement: string | null; usedOn: string; askedOn: string; at: number }
/** How long his answer may take; after that the question lapses and nothing changes. */
export const WHICH_OPEN_MS = 3 * 60_000;
const usedLast = new Map<string, UsedBefore>(), whichOpen = new Map<string, WhichAsk>();
/** The memories her latest reply in this conversation used (set when the reply completes; cleared when it used none). */
export function noteUsedForNext(sessionId: string | undefined, v: UsedBefore | null): void {
  if (!sessionId) return;
  if (v && v.items.length) { usedLast.set(sessionId, v); bound(usedLast, 20); } else usedLast.delete(sessionId);
}
export const usedBefore = (sessionId: string | undefined): UsedBefore | null => (sessionId ? usedLast.get(sessionId) ?? null : null);
export function openWhich(sessionId: string, w: WhichAsk): void { whichOpen.set(sessionId, w); bound(whichOpen, 20); }
/** The open question in this conversation, or null (none, or lapsed). */
export function peekWhich(sessionId: string | undefined, now = Date.now()): WhichAsk | null {
  const w = sessionId ? whichOpen.get(sessionId) ?? null : null;
  if (w && now - w.at > WHICH_OPEN_MS) { whichOpen.delete(sessionId!); return null; }
  return w;
}
export function takeWhich(sessionId: string | undefined, now = Date.now()): WhichAsk | null { const w = peekWhich(sessionId, now); if (w) whichOpen.delete(sessionId!); return w; }
/** Tests only. */
export function resetWhichForTests(): void { usedLast.clear(); whichOpen.clear(); }
