// ── memory/usage.ts (v6.8.7.3 D2) — using a memory, and what the owner's next words do to it ──
// Deterministic. A memory counts as used when the reply shares its content words. The owner's next turn either corrects
// it ("that's wrong", "forget that", "no, it's …": corrected or deleted on the spot) or lets it stand, which reinforces
// a noticed memory. A noticed memory is confirmed in passing the first time TAI uses it, once.
import type { TaiMemory } from '../contracts';

const STOP = new Set(['the', 'owner', 'owners', 'and', 'that', 'this', 'with', 'for', 'are', 'was', 'has', 'have', 'had', 'you', 'your', 'said', 'says', 'likes', 'prefers', 'uses', 'use', 'like', 'prefer', 'not', 'but', 'they', 'them', 'his', 'her', 'its', 'our', 'from', 'about', 'when', 'what', 'which', 'will', 'would', 'can', 'could', 'tai', 'corrected']);
const content = (s: string) => [...new Set((s.toLowerCase().match(/[a-z0-9']+/g) ?? []).filter(w => w.length > 2 && !STOP.has(w)).map(w => w.replace(/(ing|ed|es|s)$/, '')))];

export interface RecalledItem { id: string; text: string; tier: NonNullable<TaiMemory['tier']>; /** this noticed memory is being confirmed in passing this turn */ confirm?: boolean }

/** Which recalled memories the reply actually used: at least two shared content words, or 40% of the memory's. */
export function usedMemories(reply: string, items: readonly RecalledItem[]): RecalledItem[] {
  const r = new Set(content(reply));
  return items.filter(m => { const w = content(m.text); const hit = w.filter(x => r.has(x)).length; return w.length > 0 && (hit >= 2 || hit / w.length >= 0.4); });
}

export type Correction = { kind: 'forget' } | { kind: 'replace'; replacement: string };
const norm = (s: string) => s.replace(/[‘’]/g, "'").replace(/\s+/g, ' ').trim();
/** The owner's turn right after TAI used a memory: a correction, or null. Only at the start of the turn. */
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

/* The last recall, kept until its reply is judged (the observer reads it; nothing here is persisted). */
let last: { turnId: string; items: RecalledItem[] } | null = null;
export function noteRecall(turnId: string | undefined, items: RecalledItem[]): void { last = turnId && items.length ? { turnId, items } : null; }
export function takeRecall(): { turnId: string; items: RecalledItem[] } | null { const r = last; last = null; return r; }
