// ── standing/board.ts (v6.8.7.4 Gate 6, D6) — open loops, suggestions and "Since last time" (pure rules) ──
//
// Open loops: what, who owes it (TIA or Ty), when, where it came from, its state. They come from TIA's own promises (a
// job she is doing for Ty), commitments noticed in Ty's words (memory noticing's "commitment" kind), and unfinished jobs
// (offered again after a restart). They close when the job finishes, or Ty says so (Done on the board). A reminder Ty
// completes closes the loop it came from (the reminder read sees it gone).
// Suggestions: at most three at a time, each one tap to accept or dismiss, from the fixed table below, and only for
// things an existing capability can do. A kind dismissed twice is not offered again for a week.
import type { Job } from '../jobs/queue';
import type { LoopOutcome, MacReading, OpenLoop } from './client';
import type { MailList } from '../senses/readers';

export const LOOP_OLD_MS = 3 * 86_400_000;
export const DISMISS_WEEK_MS = 7 * 86_400_000;
export const MAX_SUGGESTIONS = 3;
/** How long a closed loop whose source is gone stays on the list (it can never come back: its source is gone). */
export const DONE_KEEP_MS = 7 * 86_400_000;

/** A memory filed under "commitment". `owed`: the noticer's typed answer (v6.8.8.6 2B); only `true` makes an open loop. */
export interface NoticedCommitment { id: string; text: string; createdAt: number; owed?: boolean | null }
/** A job's row as the store last kept it (the jobs a restart or another window knows of). */
export type JobRow = Pick<Job, 'id' | 'state'> & { endedAt?: number | null };

/* v6.8.8.6 session 2 (Gate A1-A3). Causes, read at 0f9c92b5:
   · A1: a loop closed as "done" whenever its job was no longer open, so a failed or cancelled job read as done; a job the
     board no longer knew was marked done too. A closed loop now carries its outcome: done, failed, cancelled, or unknown
     (the job is gone and nobody recorded how it ended).
   · A2: closed loops were dropped after seven days while the commitment's memory was still there, so the next beat added
     it again as open. A closed loop is kept for as long as its source exists; only a new memory makes a new loop.
   · A3: "no longer known" was applied before the job board had loaded. It now applies only once the jobs a restart or
     another window kept have been read (`history`); a failed read (null) leaves those loops as they were. A failed read
     of the noticed commitments (null) adds and drops nothing. */
const outcomeOf = (state: Job['state']): LoopOutcome | null => (state === 'done' || state === 'failed' || state === 'cancelled' ? state : null);
const closeWith = (l: OpenLoop, outcome: LoopOutcome, at: number, by: 'ty' | 'tia') => { l.state = 'closed'; l.outcome = outcome; l.closedAt = at; l.closedBy = by; };

/** The loops as they stand now, from the previous ones and what is true now. Pure.
 *  `noticed` null: the commitments could not be read this beat. `history` null: the jobs the store kept could not be read
 *  (so a job missing from this page's board is not yet "no longer known"). */
export function updateLoops(prev: readonly OpenLoop[], now: number, src: { jobs: readonly Job[]; noticed: readonly NoticedCommitment[] | null; history?: readonly JobRow[] | null }): OpenLoop[] {
  const byId = new Map(prev.map(l => [l.id, { ...l }]));
  const history = src.history ?? null;
  for (const j of src.jobs) {
    const id = `job:${j.id}`, open = j.state === 'queued' || j.state === 'running' || j.state === 'waiting-on-you';
    if (j.origin !== 'conversation') continue;
    const l = byId.get(id);
    // Gate 8: a Hub job TIA started waits on Ty because a member asked or the plan waits for Go, never because of a restart.
    if (open && !l) byId.set(id, { id, what: j.title, owner: j.state === 'waiting-on-you' ? 'ty' : 'tai', due: null, from: j.state === 'waiting-on-you' && !j.hub ? 'unfinished-job' : 'job', ref: j.id, state: 'open', createdAt: j.createdAt ?? now });
    if (l && l.state === 'open') {
      const outcome = outcomeOf(j.state);
      if (outcome) closeWith(l, outcome, j.endedAt ?? now, 'tia');
      else if (j.state === 'waiting-on-you') { l.owner = 'ty'; if (!j.hub) l.from = 'unfinished-job'; }
      else if (j.hub) l.owner = 'tai';
    }
  }
  /* v6.8.8.6 session 2B (Gate A2 item 5): only something owed is an open loop. Ty's Today listed "Ty is in a long-term
     commitment." as his to do: a fact filed under the commitment category became a loop. The noticer now says, as a
     typed field, whether an action is owed (owed: true). A fact stays a memory. A loop already made from one (owed not
     true: false, or never judged by an older build) is closed as "not something to do", never silently deleted. */
  if (src.noticed) for (const n of src.noticed) {
    const id = `noticed:${n.id}`, l = byId.get(id);
    if (n.owed === true) { if (!l) byId.set(id, { id, what: n.text.slice(0, 200), owner: 'ty', due: null, from: 'noticed', ref: n.id, state: 'open', createdAt: n.createdAt }); }
    else if (l && l.state === 'open') closeWith(l, 'not-owed', now, 'tia');
  }
  // A job loop whose job this page's board does not hold: the store's row says how it ended. With no row at all, the
  // job is gone and nobody recorded how it ended: unknown. Only once the store was read.
  const onBoard = new Set(src.jobs.map(j => `job:${j.id}`));
  const rows = new Map((history ?? []).map(r => [`job:${r.id}`, r]));
  if (history) for (const l of byId.values()) {
    if (l.from === 'noticed' || l.state !== 'open' || !l.id.startsWith('job:') || onBoard.has(l.id)) continue;
    const row = rows.get(l.id);
    if (!row) closeWith(l, 'unknown', now, 'tia');
    else { const outcome = outcomeOf(row.state); if (outcome) closeWith(l, outcome, row.endedAt ?? now, 'tia'); }   // still open elsewhere: left open
  }
  const noticedIds = src.noticed ? new Set(src.noticed.map(n => `noticed:${n.id}`)) : null;
  const sourceExists = (l: OpenLoop) => (l.from === 'noticed' ? (noticedIds ? noticedIds.has(l.id) : true)
    : l.id.startsWith('job:') ? (onBoard.has(l.id) || (history ? rows.has(l.id) : true)) : false);
  return [...byId.values()].filter(l => l.state === 'open' || sourceExists(l) || now - (l.closedAt ?? now) < DONE_KEEP_MS).sort((a, b) => a.createdAt - b.createdAt);
}
/** Ty closed it himself (Done on the board): done, by Ty. */
export function closeLoop(loops: readonly OpenLoop[], id: string, now: number): OpenLoop[] {
  return loops.map(l => (l.id === id && l.state === 'open' ? { ...l, state: 'closed' as const, outcome: 'done' as const, closedAt: now, closedBy: 'ty' as const } : l));
}
/** The ids of closed loops the update dropped (their source is gone), so the launcher forgets them too. */
export const droppedLoops = (prev: readonly OpenLoop[], next: readonly OpenLoop[]): string[] => {
  const kept = new Set(next.map(l => l.id));
  return prev.filter(l => l.state === 'closed' && !kept.has(l.id)).map(l => l.id);
};

/** The loops an update added or changed: all a patch needs to carry (the launcher merges by id). */
export const changedLoops = (prev: readonly OpenLoop[], next: readonly OpenLoop[]): OpenLoop[] => {
  const before = new Map(prev.map(l => [l.id, JSON.stringify(l)]));
  return next.filter(l => before.get(l.id) !== JSON.stringify(l));
};
/* v6.8.8.6 session 2 (Gate A8): why a loop is on Ty's list, opened on demand on Today, and what changed since he last
   opened Today (the time is kept by the launcher: `todaySeenAt`). Plain lines from the loop's own fields. Pure. */
const dayWord = (t: number) => new Date(t).toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' });
export function loopWhy(l: OpenLoop): string {
  const from = l.from === 'job' ? `You asked TIA for this in a conversation on ${dayWord(l.createdAt)}.`
    : l.from === 'unfinished-job' ? `A restart interrupted this job on or after ${dayWord(l.createdAt)}; it waits for you to run it again or close it.`
    : l.from === 'noticed' && l.outcome === 'not-owed' ? `TIA once took this for something you said you would do (${dayWord(l.createdAt)}). It is a fact about you, kept as a memory, not something to do.`
    : l.from === 'noticed' ? `TIA noticed this as something you said you would do, on ${dayWord(l.createdAt)}. It stays until you close it.`
    : `It came from minutes TIA took on ${dayWord(l.createdAt)}.`;
  const who = l.owner === 'tai' ? ' TIA is doing it.' : ' It is on your side.';
  if (l.state === 'open') return `${from}${who}`;
  const how = l.outcome === 'unknown' ? 'the job is gone and nobody recorded how it ended' : (LOOP_OUTCOME_WORD[l.outcome ?? 'unknown'] ?? '').toLowerCase();
  return `${from} Closed ${l.closedAt ? dayWord(l.closedAt) : ''}${l.closedBy === 'ty' ? ' by you' : l.closedBy === 'tia' ? ' by TIA' : ''}: ${how}.`;
}
export interface SinceItem { id: string; kind: 'new' | 'closed' | 'note'; text: string; at: number; outcome?: LoopOutcome }
/** What changed since `since` (Ty last opened Today): loops added, loops closed and how, and board notes. Newest first. */
export function sinceLooked(loops: readonly OpenLoop[], board: readonly { id: string; at: number; text: string }[], since: number): SinceItem[] {
  const out: SinceItem[] = [];
  for (const l of loops) {
    if (l.createdAt > since && l.outcome !== 'not-owed') out.push({ id: `new:${l.id}`, kind: 'new', text: l.what, at: l.createdAt });
    if (l.state === 'closed' && l.outcome !== 'not-owed' && (l.closedAt ?? 0) > since) out.push({ id: `closed:${l.id}`, kind: 'closed', text: l.what, at: l.closedAt ?? 0, outcome: l.outcome ?? 'unknown' });
  }
  for (const b of board) if (b.at > since) out.push({ id: `note:${b.id}`, kind: 'note', text: b.text, at: b.at });
  return out.sort((a, b) => b.at - a.at);
}

/** A closed loop's outcome as Ty reads it. */
export const LOOP_OUTCOME_WORD: Readonly<Record<LoopOutcome, string>> = { done: 'Done', failed: 'Failed', cancelled: 'Cancelled', unknown: 'Ended, outcome not recorded', 'not-owed': 'Not something to do' };

export type SuggestionAction = { kind: 'quit-app'; app: string } | { kind: 'rerun-job'; jobId: string } | { kind: 'loop-done'; loopId: string };
export interface Suggestion { id: string; kind: SuggestionAction['kind']; text: string; action: SuggestionAction }
/** The fixed table. Each row names the existing capability its tap uses. */
export const SUGGESTION_RULES = Object.freeze([
  { kind: 'quit-app', uses: 'Quitting an app (it still asks for a yes)', when: 'memory pressure is warning or critical and an app that is not part of LocAI uses 1.5 GB or more' },
  { kind: 'rerun-job', uses: 'Run it again (the jobs board)', when: 'a job Ty asked for was interrupted by a restart' },
] as const);
/* v6.8.8.6 session 2B (Gate A2 item 7): the "Done with it?" offer for a loop three days old used to be a suggestion as
   well, so the same loop showed twice on Today (Still open, and Suggestions as "Still on your list: … commitment.. Done
   with it?", a doubled full stop). It rides on the loop's own row now (stillOnYourList, TaiToday LoopRow); suggest() no
   longer offers it. The 'loop-done' action stays for a suggestion an older page already holds. */
/** Is this open loop old enough for its row to ask "Done with it?" Pure. */
export const stillOnYourList = (l: Pick<OpenLoop, 'state' | 'owner' | 'createdAt'>, now: number) => l.state === 'open' && l.owner === 'ty' && now - l.createdAt >= LOOP_OLD_MS;
const offered = (kind: string, dismissals: Record<string, number[]>, now: number) => {
  const d = (dismissals[kind] ?? []).filter(t => now - t < DISMISS_WEEK_MS);
  return d.length < 2;
};
export function suggest(o: { now: number; mac: MacReading | null; jobs: readonly Job[]; loops: readonly OpenLoop[]; dismissals: Record<string, number[]> }): Suggestion[] {
  const out: Suggestion[] = [];
  const big = o.mac && o.mac.seeApps && (o.mac.memoryPressure === 'warning' || o.mac.memoryPressure === 'critical')
    ? o.mac.topByMemory.find(a => !a.ours && !a.protected && !a.host && a.name && (a.bytes ?? 0) >= 1.5 * 1024 ** 3) : undefined;   // 2B: never the page's own browser
  if (big?.name && offered('quit-app', o.dismissals, o.now)) out.push({ id: `quit-app:${big.name}`, kind: 'quit-app', text: `Quit ${big.name} to free some memory? (${((big.bytes ?? 0) / 1024 ** 3).toFixed(1)} GB)`, action: { kind: 'quit-app', app: big.name } });
  const waiting = o.jobs.find(j => j.state === 'waiting-on-you' && j.origin === 'conversation' && !j.hub);
  if (waiting && offered('rerun-job', o.dismissals, o.now)) out.push({ id: `rerun-job:${waiting.id}`, kind: 'rerun-job', text: `Run “${waiting.title}” again? A restart interrupted it.`, action: { kind: 'rerun-job', jobId: waiting.id } });
  return out.slice(0, MAX_SUGGESTIONS);
}
export function dismissSuggestion(dismissals: Record<string, number[]>, kind: string, now: number): Record<string, number[]> {
  return { ...dismissals, [kind]: [...(dismissals[kind] ?? []).filter(t => now - t < DISMISS_WEEK_MS), now] };
}

/* v6.8.8.6 session 2 (Gate A4) — Mail says "at least N". Cause (read at 0f9c92b5): the read asks for ten messages, and the
   beat counted what came back as the exact number and moved its one marker to the newest, so an eleventh message, or an
   account that failed to answer, went uncounted for good. Each account now counts since its own marker (the read's
   `inRange`); a failed account keeps its marker and makes the line "at least N"; an account whose read window ran out
   (more messages since its marker than the read looks at) also makes it "at least N". Counts and a date only. */
export interface MailCount { count: number; atLeast: boolean; markers: Record<string, string>; newest: string | null }
const laterIso = (a: string | null | undefined, b: string | null | undefined) => (!a ? b ?? null : !b ? a : Date.parse(b) > Date.parse(a) ? b : a);
export function mailCountOf(m: Pick<MailList, 'messages' | 'coverage' | 'accountResults' | 'failures'>, sinceIso: string, markers: Readonly<Record<string, string>>): MailCount {
  const rows = m.accountResults ?? [];
  const ambiguous = (m.failures ?? []).some(f => f.startsWith('ambiguous-'));
  if (rows.length && rows.every(r => r.status !== 'ok' || typeof r.inRange === 'number')) {
    const next: Record<string, string> = { ...markers };
    let count = 0, newest: string | null = null;
    for (const r of rows) {
      if (r.status !== 'ok') continue;                                    // not read: its marker stays where it was
      count += r.inRange ?? 0;
      const moved = laterIso(markers[r.accountId] ?? sinceIso, r.newest);
      if (moved) next[r.accountId] = new Date(moved).toISOString();
      newest = laterIso(newest, r.newest);
    }
    const failed = rows.some(r => r.status !== 'ok');
    return { count, atLeast: failed || ambiguous || rows.some(r => r.windowExhausted), markers: next, newest: failed || ambiguous ? null : newest };
  }
  // A LocAI Senses built before this gate does not count per account: the messages it returned (at most the read's limit).
  const after = m.messages.filter(x => x.date && Date.parse(x.date) > Date.parse(sinceIso));
  const complete = m.coverage === 'complete';
  return { count: after.length, atLeast: !complete || after.length >= 10, markers: { ...markers }, newest: complete ? after.map(x => x.date!).sort().at(-1) ?? null : null };
}
/** The board's Mail line: a count and a time, "At least" when the read could not see everything. */
export const mailLine = (count: number, atLeast: boolean, from: string) => `${atLeast ? 'At least ' : ''}${count} new email${count === 1 ? '' : 's'} since ${from}.`;

const clock = (t: number) => new Date(t).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
/** "Since last time": counts and plain lines only; Mail is a count, never a sender or subject. Pure. */
export function sinceLastTime(o: { since: number | null; mailCount: number | null; mailAtLeast?: boolean; jobsFinished: number; jobsFailed?: number; jobsCancelled?: number; nextEvent: { title: string; start: number } | null; remindersDue: number | null }): string[] {
  const lines: string[] = [];
  const from = o.since ? clock(o.since) : 'this morning';
  if (o.mailCount) lines.push(mailLine(o.mailCount, !!o.mailAtLeast, from));
  if (o.jobsFinished) lines.push(`${o.jobsFinished} job${o.jobsFinished === 1 ? '' : 's'} finished.`);
  // v6.8.8.6 session 2 (Gate A1): a job that failed or was cancelled is said as such, never folded into "finished".
  if (o.jobsFailed) lines.push(`${o.jobsFailed} job${o.jobsFailed === 1 ? '' : 's'} failed.`);
  if (o.jobsCancelled) lines.push(`${o.jobsCancelled} job${o.jobsCancelled === 1 ? ' was' : 's were'} cancelled.`);
  if (o.remindersDue) lines.push(`${o.remindersDue} reminder${o.remindersDue === 1 ? '' : 's'} due today.`);
  if (o.nextEvent) lines.push(`Next: ${o.nextEvent.title.slice(0, 80)} at ${clock(o.nextEvent.start)}.`);
  return lines;
}
