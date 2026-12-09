// ── browser/searchedNow.ts (v6.8.8.7 session 3, Gate F6) — what was just searched, as data for the answering brain ──
// On 12-08 (tai-mxes971b) a question was searched, the search found nothing she could use, and the turn went on to the
// deep brain, which offered to "look it up" as if no search had run; after his yes she said "the pages still don't mention
// that" three times. Cause: the answering brain was never told a search had run. Now, when a search has just run (this
// turn, or one of her last three replies) and found nothing she could use, the answering brain is given that as data (the
// words searched, and that it found nothing), so it does not offer the same search again. Data, never her words.
import type { TaiTurnV1 } from '../sessionProtocol';

export interface SearchedFact { query: string; found: boolean }
const now = new Map<string, SearchedFact>();
/** This turn's search found nothing she could use (webLookup.ts, after a lookup that did not answer). */
export function noteSearched(turnId: string | undefined, fact: SearchedFact): void {
  if (!turnId) return;
  now.set(turnId, { query: fact.query.slice(0, 200), found: fact.found });
  while (now.size > 20) now.delete(now.keys().next().value as string);
}
type Routed = { role?: string; route?: { lookup?: { query?: string; followUp?: boolean }; intent?: string; webLookup?: { sources?: unknown[] } } };
/** The last search in her last three replies, its words and whether it found something she could use. Pure. */
export function lastSearchOf(history: readonly TaiTurnV1[] | undefined, currentTurnId?: string): SearchedFact | null {
  const replies = (history ?? []).filter(t => t.id !== currentTurnId && t.role === 'assistant').slice(-3).reverse() as unknown as Routed[];
  const searched = replies.find(r => typeof r.route?.lookup?.query === 'string' && r.route.lookup.followUp !== true);
  return searched ? { query: searched.route!.lookup!.query!, found: searched.route?.intent === 'web' && (searched.route.webLookup?.sources?.length ?? 0) > 0 } : null;
}
/** What the answering brain is told: this turn's search, else a recent one, when it found nothing she could use. */
export function searchedNothing(turnId: string | undefined, history: readonly TaiTurnV1[] | undefined): SearchedFact | null {
  const f = (turnId ? now.get(turnId) : undefined) ?? lastSearchOf(history, turnId);
  return f && !f.found ? f : null;
}
/** The data line (LocAI's fact, not her words). Pure. */
export const searchedNothingLine = (f: SearchedFact) => `LocAI searched the web just now for "${f.query}" and found nothing she could use there. That search has been made: offering to make it again would repeat it.`;
export function resetSearchedNowForTests(): void { now.clear(); }
