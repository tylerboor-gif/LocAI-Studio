// ── standing/today.ts (v6.8.8.6 session 3, Gate T) — what Today shows, from one read (pure) ──
//
// Today is built from the locked mock-up (docs/reference/tia-design/today.dc.html) on the facts Gate A made true: the
// standing state (loops, board notes, when Ty last opened Today), the last beat (suggestions, what is timed ahead), the
// page's job board and TIA's proposals. Everything here is pure, so each part is tested from fixture data.
//
// One item appears once:
//   · Needs you is one list of four kinds (their names and what belongs to each: todayTruth.ts, which his iPhone and her
//     network read too). Decision: a thing that stands still until he answers (v6.9 S1). Yours: an open loop on Ty's side.
//     Suggestion: an offer from the fixed table. Idea: one of TIA's proposals. A "run it again" suggestion belongs to the restart-interrupted loop of the same job,
//     so the two are one row (the loop's), never two; a "Done with it?" suggestion an older page kept is on its loop's row.
//   · A loop about a job that is on the job board shows as the job's row in "TIA is working on", not as a loop row: a Hub
//     job waiting on Ty is a job row ("Waiting on you"); a job of TIA's own that a restart interrupted is a Yours row
//     (its Run it again, Not now and Dismiss stay reachable there), so the board leaves it out.
import type { Job } from '../jobs/queue';
import type { Finding } from '../analyst/finding';
import type { BoardNote, LoopOutcome, OpenLoop } from './client';
import { LOOP_OUTCOME_WORD, stillOnYourList, SUGGESTION_RULES, type Suggestion } from './board';
import type { AheadItem } from './beat';
import { sayDate } from '../dateWords';
import type { Need } from '../../needsTy';
import { countsLine, decisionsOf, type Decision, type DecisionKind, type TodayCounts, type WaitingCard } from './todayTruth';

export type NeedKind = 'decision' | 'yours' | 'suggestion' | 'idea';
export const NEED_KIND_WORD: Readonly<Record<NeedKind, string>> = { decision: 'Decision', yours: 'Yours', suggestion: 'Suggestion', idea: 'Idea' };
/** Where a decision came from, in the row's second line. */
export const DECISION_FROM: Readonly<Record<DecisionKind, string>> = { approval: 'TIA asked', hub: 'From the Hub', trigger: 'An automation', booking: 'A booking', errand: 'An errand' };
export interface NeedItem {
  id: string; kind: NeedKind; title: string;
  /** one line: where it came from */
  from: string;
  loop?: OpenLoop; suggestion?: Suggestion; finding?: Finding; decision?: Decision;
}
export const LOOP_SOURCE_WORD: Readonly<Record<OpenLoop['from'], string>> = { job: 'From a conversation', noticed: 'Noticed in what you said', minutes: 'From minutes TIA took', 'unfinished-job': 'A restart interrupted it' };
const dayWord = (t: number, now?: number) => sayDate(t, { now });   // v6.8.8.8 s7 Gate S: dateWords.ts
export const clockWord = (t: number) => new Date(t).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' }).replace(/\s?(AM|PM)$/i, (_m, p: string) => ` ${p.toLowerCase()}`);

/** A job TIA does for Ty (not a Hub job) that a restart interrupted: its row is in Needs you. */
const interruptedJob = (j: Pick<Job, 'state' | 'hub'>) => j.state === 'waiting-on-you' && !j.hub;
/** The job a loop is about, when it is on the page's board. */
const jobOf = (l: OpenLoop, jobs: readonly Job[]) => (l.id.startsWith('job:') ? jobs.find(j => `job:${j.id}` === l.id) : undefined);

/** Needs you: his decisions first, then Yours (oldest first), then suggestions, then ideas. Each item once. Pure. */
export function needsYou(o: { loops: readonly OpenLoop[]; suggestions: readonly Suggestion[]; proposals: readonly Finding[]; jobs: readonly Job[]; now: number; decisions?: readonly Decision[] }): NeedItem[] {
  const out: NeedItem[] = (o.decisions ?? []).map(d => ({ id: `decide:${d.id}`, kind: 'decision', title: d.line, from: `${DECISION_FROM[d.kind]} · since ${dayWord(d.at, o.now)}, ${clockWord(d.at)}`, decision: d })), used = new Set<string>();
  const rerunFor = new Map(o.suggestions.filter(s => s.action.kind === 'rerun-job').map(s => [`job:${(s.action as { jobId: string }).jobId}`, s]));
  for (const l of o.loops) {
    if (l.state !== 'open' || l.owner !== 'ty') continue;
    const j = jobOf(l, o.jobs);
    if (j && !interruptedJob(j)) continue;                       // a Hub job waiting on Ty: its job row says so
    const s = rerunFor.get(l.id);
    if (s) used.add(s.id);
    const ask = stillOnYourList(l, o.now) ? ' · Still on your list after three days. Done with it?' : '';
    out.push({ id: `loop:${l.id}`, kind: 'yours', title: l.what, from: `${LOOP_SOURCE_WORD[l.from]}, ${dayWord(l.createdAt, o.now)}${ask}`, loop: l, ...(s ? { suggestion: s } : {}) });
  }
  const shownLoops = new Set(out.flatMap(n => (n.loop ? [n.loop.id] : [])));
  for (const s of o.suggestions) {
    if (used.has(s.id)) continue;
    if (s.action.kind === 'loop-done' && shownLoops.has(s.action.loopId)) continue;   // an older page's offer, already on its row
    if (out.some(n => n.id === `sugg:${s.id}`)) continue;
    const rule = SUGGESTION_RULES.find(r => r.kind === s.kind);
    out.push({ id: `sugg:${s.id}`, kind: 'suggestion', title: s.text, from: s.kind === 'quit-app' ? 'Memory pressure is high · TIA still asks before quitting anything' : s.kind === 'rerun-job' ? 'A restart interrupted it' : rule ? `It uses: ${rule.uses}` : 'Offered by TIA', suggestion: s });
  }
  for (const f of o.proposals) if (Array.isArray(f.evidence) && !out.some(n => n.id === `idea:${f.id}`)) out.push({ id: `idea:${f.id}`, kind: 'idea', title: f.title, from: f.summary, finding: f });
  return out;
}
export const needCounts = (items: readonly NeedItem[]) => ({ all: items.length, decision: items.filter(i => i.kind === 'decision').length, yours: items.filter(i => i.kind === 'yours').length, suggestion: items.filter(i => i.kind === 'suggestion').length, idea: items.filter(i => i.kind === 'idea').length });
export const needHint = (items: readonly NeedItem[]) => { const c = needCounts(items); return countsLine({ decisions: c.decision, yours: c.yours, suggestions: c.suggestion, ideas: c.idea }); };

/** v6.9 S1 (Gate B): how things stand for him, from what each part's own keeper says now: the one reading behind Today on the Mac and what the Mac tells
 *  his iPhone. `away`: her changes he has not looked at. `finished`: Hub jobs that ended with nothing to judge. Pure. */
export interface TodayTruth { items: NeedItem[]; decisions: Decision[]; finished: Decision[]; counts: TodayCounts }
export function todayTruth(o: { needs: readonly Need[]; cards?: readonly WaitingCard[]; loops: readonly OpenLoop[]; suggestions: readonly Suggestion[]; proposals: readonly Finding[]; jobs: readonly Job[]; away?: number; now: number }): TodayTruth {
  const { decisions, finished } = decisionsOf(o.needs, o.cards), items = needsYou({ ...o, decisions }), c = needCounts(items);
  return { items, decisions, finished, counts: { decisions: c.decision, yours: c.yours, suggestions: c.suggestion, ideas: c.idea, away: Math.max(0, o.away ?? 0) } };
}

/** Which jobs Today's "TIA is working on" lists: what the board shows on Today, less what Needs you holds: a job a restart interrupted, and a Hub job
 *  that waits for his decision (v6.9 S1). */
export const workingJobs = (jobs: readonly Job[], onToday: (j: Job) => boolean, needs: readonly NeedItem[]) => {
  const inNeeds = new Set(needs.filter(i => i.loop).map(i => i.loop!.id)), hub = new Set(needs.flatMap(i => (i.decision?.kind === 'hub' ? [i.decision.target.id] : [])));
  return jobs.filter(j => onToday(j) && !(interruptedJob(j) && inNeeds.has(`job:${j.id}`)) && !(j.hub?.jobId && hub.has(j.hub.jobId)));
};
/** TIA's side of the loops that are not already a job row (a loop about a job on the board is that row). */
export const tiaLoops = (loops: readonly OpenLoop[], jobs: readonly Job[]) => loops.filter(l => l.state === 'open' && l.owner === 'tai' && !jobOf(l, jobs));

/** "TIA is doing": running (and queued) and waiting on Ty, from her board and her loops. Pure. */
export function doingCounts(jobs: readonly Job[], loops: readonly OpenLoop[]) {
  const running = jobs.filter(j => j.state === 'running' || j.state === 'queued').length + loops.length;
  const waiting = jobs.filter(j => j.state === 'waiting-on-you').length;
  return { total: running + waiting, running, waiting };
}

/** Next up: the next timed event or reminder still ahead, and when she will tell him (the ten-minute mark). Pure. */
export function nextUp(ahead: readonly AheadItem[] | undefined, now: number): { item: AheadItem; line: string } | null {
  const item = (ahead ?? []).filter(a => a.at > now).sort((a, b) => a.at - b.at)[0];
  if (!item) return null;
  return { item, line: item.tellAt > now ? `She’ll tell you at ${clockWord(item.tellAt)}` : 'Due within ten minutes' };
}

/** The Mail count on the board notes since a time: their sum, "at least" when any note said so. Counts only. Pure. */
const MAIL_NOTE = /^(At least )?(\d{1,4}) new emails? since /;
export function mailSince(notes: readonly BoardNote[], since: number): { count: number; atLeast: boolean } | null {
  let count = 0, atLeast = false, any = false;
  for (const b of notes) {
    if (b.kind !== 'mail' || b.at <= since) continue;
    const m = MAIL_NOTE.exec(b.text); if (!m) continue;
    any = true; count += Number(m[2]); atLeast ||= !!m[1];
  }
  return any ? { count, atLeast } : null;
}
export const mailWords = (m: { count: number; atLeast: boolean }) => `${m.atLeast ? 'at least ' : ''}${m.count} new email${m.count === 1 ? '' : 's'}`;

/** The note a spoken line leaves (live.ts speakUp, and the probe reads it): "TIA said this: <why she spoke>". */
export const SAID_PREFIX = 'TIA said this: ';
export const spokenWhy = (b: Pick<BoardNote, 'why'>) => (b.why?.startsWith(SAID_PREFIX) ? b.why.slice(SAID_PREFIX.length) : null);

/** Since you last looked: how many changes, with a failed job and the Mail count named. Pure. */
export function sinceSummary(loops: readonly OpenLoop[], notes: readonly BoardNote[], since: number) {
  const closed = loops.filter(l => l.state === 'closed' && l.outcome !== 'not-owed' && (l.closedAt ?? 0) > since);
  const added = loops.filter(l => l.createdAt > since && l.outcome !== 'not-owed');
  const said = notes.filter(b => b.at > since && b.kind !== 'mail' && b.kind !== 'since');
  const mail = mailSince(notes, since);
  const failed = closed.filter(l => l.outcome === 'failed').length;
  const changes = closed.length + added.length + said.length + (mail ? 1 : 0);
  const parts = [failed ? `${failed} failed` : '', mail ? mailWords(mail) : ''].filter(Boolean);
  return { changes, failed, mail, hint: parts.length ? parts.join(' · ') : changes ? 'Nothing failed' : 'Nothing new' };
}

/* ── Your day: one time line ── */
export type DayKind = 'looked' | 'closed' | 'mail' | 'said' | 'noted' | 'now' | 'mark' | 'event' | 'reminder';
export interface DayRow { id: string; at: number; kind: DayKind; text: string; badge?: string; badgeTone?: 'neutral' | 'bad' | 'warn'; note?: string; ahead: boolean }
export const OUTCOME_TONE: Readonly<Record<LoopOutcome, 'neutral' | 'bad' | 'warn'>> = { done: 'neutral', cancelled: 'neutral', failed: 'bad', unknown: 'warn', 'not-owed': 'neutral' };
/** In time order: the "you last looked" mark, what closed and how, Mail as a count, what she said and why, "Now", then
 *  what is ahead (her ten-minute marks, events, reminders). Kinds differ by words and by shape (data-kind), not colour
 *  alone. `since`: when Ty last opened Today (null: the start of today). Pure. */
export function dayLine(o: { since: number | null; now: number; loops: readonly OpenLoop[]; notes: readonly BoardNote[]; ahead: readonly AheadItem[] | undefined }): DayRow[] {
  const from = o.since ?? new Date(new Date(o.now).setHours(0, 0, 0, 0)).getTime();
  const past: DayRow[] = [];
  if (o.since != null) past.push({ id: 'looked', at: o.since, kind: 'looked', text: 'You last looked', ahead: false });
  for (const l of o.loops) {
    if (l.state !== 'closed' || l.outcome === 'not-owed' || (l.closedAt ?? 0) <= from || (l.closedAt ?? 0) > o.now) continue;
    const out = l.outcome ?? 'unknown';
    past.push({ id: `closed:${l.id}`, at: l.closedAt!, kind: 'closed', text: `Closed: ${l.what}`, badge: LOOP_OUTCOME_WORD[out], badgeTone: OUTCOME_TONE[out], ...(l.closedBy === 'ty' ? { note: 'You closed it' } : {}), ahead: false });
  }
  for (const b of o.notes) {
    if (b.at <= from || b.at > o.now || b.kind === 'since' || b.kind === 'suggestion') continue;
    if (b.kind === 'mail') { past.push({ id: `note:${b.id}`, at: b.at, kind: 'mail', text: b.text.replace(/\.$/, ''), note: 'Counts only', ahead: false }); continue; }
    const why = spokenWhy(b);
    past.push(why != null
      ? { id: `note:${b.id}`, at: b.at, kind: 'said', text: `TIA said: ${b.text}`, note: `Why she spoke: ${why}`, ahead: false }
      : { id: `note:${b.id}`, at: b.at, kind: 'noted', text: `Not said aloud: ${b.text}`, ...(b.why ? { note: `Why: ${b.why}` } : {}), ahead: false });
  }
  past.sort((a, b) => a.at - b.at);
  const ahead: DayRow[] = [];
  for (const a of o.ahead ?? []) {
    if (a.at <= o.now) continue;
    if (a.tellAt > o.now) ahead.push({ id: `mark:${a.source}:${a.title}:${a.at}`, at: a.tellAt, kind: 'mark', text: `She’ll tell you about ${a.title}`, note: 'Ten minutes before; a notification if LocAI’s page is closed', ahead: true });
    ahead.push({ id: `${a.source}:${a.title}:${a.at}`, at: a.at, kind: a.source === 'calendar' ? 'event' : 'reminder', text: a.title, badge: a.source === 'calendar' ? 'Calendar' : 'Reminder', badgeTone: 'neutral', ahead: true });
  }
  ahead.sort((a, b) => a.at - b.at);
  return [...past, { id: 'now', at: o.now, kind: 'now', text: 'Now', ahead: false }, ...ahead];
}

/** Closed this week: counts by outcome (the list opens on demand). Newest first. Pure. */
export const WEEK_MS = 7 * 86_400_000;
export function closedThisWeek(loops: readonly OpenLoop[], now: number) {
  const list = loops.filter(l => l.state === 'closed' && now - (l.closedAt ?? 0) < WEEK_MS).sort((a, b) => (b.closedAt ?? 0) - (a.closedAt ?? 0));
  const counts: Partial<Record<LoopOutcome, number>> = {};
  for (const l of list) { const k = l.outcome ?? 'unknown'; counts[k] = (counts[k] ?? 0) + 1; }
  return { list, counts };
}
export const OUTCOME_ORDER: readonly LoopOutcome[] = ['done', 'failed', 'cancelled', 'unknown', 'not-owed'];
export const outcomeCountWord = (k: LoopOutcome, c: number) => `${c} ${k === 'unknown' ? 'ended, outcome not recorded' : k === 'not-owed' ? 'not something to do' : LOOP_OUTCOME_WORD[k].toLowerCase()}`;
