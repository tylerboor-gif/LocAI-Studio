// ── standing/todayTruth.ts (v6.9 session 1, Gate B) — what waits for Ty, counted once and the same everywhere (pure) ──
//
// Cause (Ty's Mac and iPhone, 12-26): at the same second Today on the Mac said 14 (his list and her ideas, no Hub jobs), her network said 9 ideas and
// 17 changes, and his iPhone said "11 things need you" (the Hub's waiting jobs, no list and no ideas). Each surface had counted another set and
// called it by the same name. There is one set now, in five parts that never share an item, each with one name:
//   · decisions    something stands still until he answers: her cards, a Hub job that waits or stopped, a result to judge, an automation's
//                  held action, a booking or an errand that asks him something.
//   · yours        his own list: open loops on his side.
//   · suggestions  an offer of hers from the fixed table.
//   · ideas        her proposals.
//   · away         what happened without him and asks nothing: her changes he has not looked at. (A Hub job that finished with nothing to judge is told
//                  under the same heading, by its name; it is no decision and not in any number.)
// Today on the Mac, her network and TIA on his iPhone all read this file; the phone's number is made here from the same list, so it cannot differ. A leaf:
// it imports types only, because the phone's bundle carries it.
import type { Need, NeedTarget } from '../../needsTy';

export type TodayBucket = 'decisions' | 'yours' | 'suggestions' | 'ideas' | 'away';
export type TodayCounts = Record<TodayBucket, number>;
/** Each part's name, as every surface says it. */
export const BUCKET_WORD: Readonly<Record<TodayBucket, string>> = { decisions: 'Hub & Decisions', yours: 'Yours', suggestions: 'Suggestions', ideas: 'Ideas', away: 'While you were away' };
/** The same names where there is only a phone's width, as headings there. */
export const BUCKET_HEAD: Readonly<Record<TodayBucket, string>> = { decisions: 'Needs your decision', yours: 'Your list', suggestions: 'Suggestions', ideas: 'Ideas', away: 'While you were away' };

export type DecisionKind = 'approval' | 'hub' | 'trigger' | 'booking' | 'errand';
/** One thing that waits for him. A Hub job with three reasons is one thing, and so are an errand and its booking. */
export interface Decision { id: string; kind: DecisionKind; line: string; at: number; urgency: Need['urgency']; target: NeedTarget; needs: readonly Need[]; /** her card's own id, when it can be answered here */ cardId?: string }
/** A card that is up. `line`: what it asks, in its own words. `view`: where it is answered, when that is one of her pages (another chat's card is answered there). */
export interface WaitingCard { id: string; at: number; line?: string; view?: string }

/** Several reasons of ONE thing in one line: "“Atlas” has a plan ready for your Go and waits for your decision on its checks." */
export function lineOfNeeds(of: readonly Need[]): string {
  const [first, ...rest] = of, more = rest.map(n => n.says).filter((s): s is string => !!s && s !== first?.says);
  if (!first || !more.length) return first?.line ?? '';
  return `${[first.line.replace(/\.$/, ''), ...more.slice(0, -1)].join(', ')} and ${more[more.length - 1]}.`;
}

/** Ended with nothing to judge: news, not a decision (hubNeeds.ts `finishedNeed`). */
const isNews = (n: Need) => n.kind === 'hub-finished' && n.id.endsWith(':finished');
const KIND: Readonly<Record<string, DecisionKind>> = { 'hub-decision': 'hub', 'hub-finished': 'hub', trigger: 'trigger', booking: 'booking', errand: 'errand' };
const keyOf = (n: Need) => (n.kind.startsWith('hub-') ? `hub:${n.target.id}` : n.about ?? n.id);

/** Everything that waits for him, each thing once, in the order it came (what is urgent first), and the jobs that only finished. A card is said
 *  twice, as a card and as a need of the kind `approval`: it counts once. A need carries its card's id, so one whose card is no longer here to be answered (a phone holds it for ten minutes) still counts, once. Pure. */
export function decisionsOf(needs: readonly Need[], cards: readonly WaitingCard[] = []): { decisions: Decision[]; finished: Decision[] } {
  const here = new Set(cards.map(c => `approval:${c.id}`)), groups = new Map<string, Need[]>(), finished: Decision[] = [];
  const decisions: Decision[] = cards.map(c => ({ id: `card:${c.id}`, kind: 'approval', line: c.line ?? 'TIA waits for your yes.', at: c.at, urgency: 'now', target: { space: 'hub', view: c.view ?? '', id: c.id }, needs: [], cardId: c.id }));
  const plain = (n: Need, kind: DecisionKind, of: readonly Need[] = [n]): Decision => ({ id: keyOf(n), kind, line: lineOfNeeds(of), at: Math.min(...of.map(x => x.at)), urgency: of.some(x => x.urgency === 'now') ? 'now' : 'soon', target: n.target, needs: of });
  for (const n of needs) {
    if (n.kind === 'approval') { if (!here.has(n.id)) decisions.push(plain(n, 'approval')); continue; }
    if (isNews(n)) { finished.push(plain(n, 'hub')); continue; }
    const k = keyOf(n), had = groups.get(k); if (had) had.push(n); else groups.set(k, [n]);
  }
  for (const of of groups.values()) decisions.push(plain(of[0]!, KIND[of[0]!.kind] ?? 'hub', of));
  // A job that waits for him has not merely finished.
  return { decisions, finished: finished.filter(f => !groups.has(f.id)) };
}

/** All that waits for him, for the one number over a list that shows them all. What happened while he was away asks nothing, so it is not in it. */
export const waitsInAll = (c: Omit<TodayCounts, 'away'>): number => c.decisions + c.yours + c.suggestions + c.ideas;
const some = (k: number, one: string, many = `${one}s`) => `${k} ${k === 1 ? one : many}`;
/** The parts of that number, which add up to it: "14 decisions · 5 yours · 0 suggestions · 9 ideas". */
export const countsLine = (c: Omit<TodayCounts, 'away'>): string => (waitsInAll(c) ? [some(c.decisions, 'decision'), `${c.yours} yours`, some(c.suggestions, 'suggestion'), some(c.ideas, 'idea')].join(' · ') : 'Nothing waits on you');

/** What is true of her watching with LocAI closed: his switch (TIA Home, "Keep going when LocAI is closed") as the launcher says it. "Only while LocAI
 *  is open" is said only when that is known. Pure. */
export function watchLine(home: { mode: 'auto' | 'off'; startsHere: boolean; last?: unknown } | null | undefined): string {
  if (!home) return 'TIA keeps an eye on things while LocAI is open.';
  if (home.mode === 'off' || !home.startsHere) return 'TIA keeps an eye on things only while LocAI is open.';
  return home.last ? 'TIA keeps an eye on things while LocAI is open. The last time you closed it, she could not carry on: see Settings › System & Remote.' : 'TIA keeps an eye on things even while LocAI is closed.';
}
