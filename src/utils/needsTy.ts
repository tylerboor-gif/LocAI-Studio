// ── needsTy.ts (v6.8.8.12 session 1, A3) — what is waiting for Ty, said once ──
//
// Before, each thing that needed him said so in its own place: the Hub a pill and a space chip, an action of TIA's a card, an
// automation a row, a booking a card on Today. Nothing could ask "what needs Ty now, and where?" This is that list: the
// places that know a thing is waiting put it here and take it away the moment it is answered, and whoever tells him (a
// notice; TIA Link in v6.8.8.13) reads it here, with the exact place to open.
//
//   · In memory only, this page's. Every need is put back by its own source after a reload; nothing is stored or sent.
//   · Nothing here decides anything: a need is a pointer. Approving still happens on the thing itself (house rule 2).
//   · It imports nothing, so TIA's mind and the Hub can both hold it.

export type NeedKind = 'approval' | 'hub-decision' | 'hub-finished' | 'trigger' | 'booking';
export type NeedUrgency = 'now' | 'soon';
/** Where the thing is: a space, a page in it, and the thing's own id there. */
export interface NeedTarget { space: string; view: string; id: string }
export interface Need {
  /** Stable for the thing: `<source>:<its id>`, so saying it twice is once. */
  id: string;
  kind: NeedKind; urgency: NeedUrgency;
  /** One plain line. */
  line: string;
  target: NeedTarget;
  at: number;
  /** The words after the thing's name, so several reasons of one thing can be said in one line (`lineOfNeeds`). */
  says?: string;
  /** v6.8.8.12 s3 (0.1): it was already waiting when LocAI read it: listed like any other, never a notice. */
  old?: boolean;
}
export type NeedInput = Omit<Need, 'at'> & { at?: number };

const needs = new Map<string, Need>();
const listeners = new Set<() => void>();
let list: readonly Need[] = Object.freeze([]);
const RANK: Record<NeedUrgency, number> = { now: 0, soon: 1 };
function changed(): void {
  list = Object.freeze([...needs.values()].sort((a, b) => RANK[a.urgency] - RANK[b.urgency] || a.at - b.at));
  for (const f of [...listeners]) { try { f(); } catch { /* one reader never stops the others */ } }
}
const same = (a: Need, b: NeedInput) => a.kind === b.kind && a.urgency === b.urgency && a.line === b.line && a.target.space === b.target.space && a.target.view === b.target.view && a.target.id === b.target.id;
/** Put one in the list without telling anyone yet; false when it is already there as it is. It keeps when it began. */
function put(n: NeedInput): boolean {
  const had = needs.get(n.id);
  if (had && same(had, n)) return false;
  const old = had ? had.old : n.old;
  needs.set(n.id, Object.freeze({ ...n, target: Object.freeze({ ...n.target }), at: had?.at ?? n.at ?? Date.now(), old }));
  return true;
}

/** Something waits for Ty. Said again with the same words: nothing happens; with other words: they replace the old ones. */
export function emitNeed(n: NeedInput): void { if (put(n)) changed(); }
/** It was answered, or is no longer waiting. */
export function clearNeed(id: string): void { if (needs.delete(id)) changed(); }
/** A source that knows all of its own (`hub:`, `booking:`): what it names now is what waits; the rest of its own is cleared. */
export function syncNeeds(source: string, now: readonly NeedInput[]): void {
  const keep = new Set(now.map(n => n.id));
  let any = false;
  for (const id of [...needs.keys()]) if (id.startsWith(source) && !keep.has(id)) any = needs.delete(id) || any;
  for (const n of now) any = put(n) || any;
  if (any) changed();
}
/** What waits now: "now" before "soon", then the one that has waited longest. The same array until something changes. */
export const activeNeeds = (): readonly Need[] => list;
export function subscribeNeeds(fn: () => void): () => void { listeners.add(fn); return () => { listeners.delete(fn); }; }

/** Several reasons of ONE thing in one line: "“Atlas” has a plan ready for your Go and waits for your decision on its checks." */
export function lineOfNeeds(of: readonly Need[]): string {
  const [first, ...rest] = of, more = rest.map(n => n.says).filter((s): s is string => !!s && s !== first?.says);
  if (!first || !more.length) return first?.line ?? '';
  return `${[first.line.replace(/\.$/, ''), ...more.slice(0, -1)].join(', ')} and ${more[more.length - 1]}.`;
}

/* A notice about a need carries its id, so a click on it can open the thing itself. A Hub need's id names its job, so the
   click finds it also when the page (and this list) is newer than the notice. */
const NOTICE = 'need-';
export const noticeIdOf = (need: Pick<Need, 'id'>): string => `${NOTICE}${need.id}`;
export function targetOfNotice(noticeId: string): NeedTarget | null {
  if (!noticeId.startsWith(NOTICE)) return null;
  const id = noticeId.slice(NOTICE.length), here = needs.get(id);
  if (here) return here.target;
  const job = /^hub:([A-Za-z0-9_-]+):/.exec(id)?.[1];
  return job ? { space: 'hub', view: 'hub', id: job } : null;
}
export function resetNeedsForTests(): void { needs.clear(); listeners.clear(); list = Object.freeze([]); }
