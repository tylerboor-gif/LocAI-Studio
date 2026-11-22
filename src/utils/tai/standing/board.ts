// ── standing/board.ts (v6.8.7.4 Gate 6, D6) — open loops, suggestions and "Since last time" (pure rules) ──
//
// Open loops: what, who owes it (TIA or Ty), when, where it came from, its state. They come from TIA's own promises (a
// job she is doing for Ty), commitments noticed in Ty's words (memory noticing's "commitment" kind), and unfinished jobs
// (offered again after a restart). They close when the job finishes, or Ty says so (Done on the board). A reminder Ty
// completes closes the loop it came from (the reminder read sees it gone).
// Suggestions: at most three at a time, each one tap to accept or dismiss, from the fixed table below, and only for
// things an existing capability can do. A kind dismissed twice is not offered again for a week.
import type { Job } from '../jobs/queue';
import type { MacReading, OpenLoop } from './client';

export const LOOP_OLD_MS = 3 * 86_400_000;
export const DISMISS_WEEK_MS = 7 * 86_400_000;
export const MAX_SUGGESTIONS = 3;
const DONE_KEEP_MS = 7 * 86_400_000;

export interface NoticedCommitment { id: string; text: string; createdAt: number }

/** The loops as they stand now, from the previous ones and what is true now. Pure. */
export function updateLoops(prev: readonly OpenLoop[], now: number, src: { jobs: readonly Job[]; noticed: readonly NoticedCommitment[] }): OpenLoop[] {
  const byId = new Map(prev.map(l => [l.id, { ...l }]));
  for (const j of src.jobs) {
    const id = `job:${j.id}`, open = j.state === 'queued' || j.state === 'running' || j.state === 'waiting-on-you';
    if (j.origin !== 'conversation') continue;
    const l = byId.get(id);
    // Gate 8: a Hub job TIA started waits on Ty because a member asked or the plan waits for Go, never because of a restart.
    if (open && !l) byId.set(id, { id, what: j.title, owner: j.state === 'waiting-on-you' ? 'ty' : 'tai', due: null, from: j.state === 'waiting-on-you' && !j.hub ? 'unfinished-job' : 'job', ref: j.id, state: 'open', createdAt: j.createdAt ?? now });
    if (l && l.state === 'open') {
      if (!open) { l.state = 'done'; l.closedAt = now; }
      else if (j.state === 'waiting-on-you') { l.owner = 'ty'; if (!j.hub) l.from = 'unfinished-job'; }
      else if (j.hub) l.owner = 'tai';
    }
  }
  for (const n of src.noticed) {
    const id = `noticed:${n.id}`;
    if (!byId.has(id)) byId.set(id, { id, what: n.text.slice(0, 200), owner: 'ty', due: null, from: 'noticed', ref: n.id, state: 'open', createdAt: n.createdAt });
  }
  // A job loop whose job is no longer known (cleared from the board) is done.
  const known = new Set(src.jobs.map(j => `job:${j.id}`));
  for (const l of byId.values()) if (l.from !== 'noticed' && l.state === 'open' && l.id.startsWith('job:') && !known.has(l.id)) { l.state = 'done'; l.closedAt = now; }
  return [...byId.values()].filter(l => l.state === 'open' || now - (l.closedAt ?? now) < DONE_KEEP_MS).sort((a, b) => a.createdAt - b.createdAt);
}
export function closeLoop(loops: readonly OpenLoop[], id: string, now: number): OpenLoop[] {
  return loops.map(l => (l.id === id && l.state === 'open' ? { ...l, state: 'done' as const, closedAt: now } : l));
}

export type SuggestionAction = { kind: 'quit-app'; app: string } | { kind: 'rerun-job'; jobId: string } | { kind: 'loop-done'; loopId: string };
export interface Suggestion { id: string; kind: SuggestionAction['kind']; text: string; action: SuggestionAction }
/** The fixed table. Each row names the existing capability its tap uses. */
export const SUGGESTION_RULES = Object.freeze([
  { kind: 'quit-app', uses: 'Quitting an app (it still asks for a yes)', when: 'memory pressure is warning or critical and an app that is not part of LocAI uses 1.5 GB or more' },
  { kind: 'rerun-job', uses: 'Run it again (the jobs board)', when: 'a job Ty asked for was interrupted by a restart' },
  { kind: 'loop-done', uses: 'Mark it done (the board)', when: 'one of Ty\'s open loops is three days old' },
] as const);
const offered = (kind: string, dismissals: Record<string, number[]>, now: number) => {
  const d = (dismissals[kind] ?? []).filter(t => now - t < DISMISS_WEEK_MS);
  return d.length < 2;
};
export function suggest(o: { now: number; mac: MacReading | null; jobs: readonly Job[]; loops: readonly OpenLoop[]; dismissals: Record<string, number[]> }): Suggestion[] {
  const out: Suggestion[] = [];
  const big = o.mac && o.mac.seeApps && (o.mac.memoryPressure === 'warning' || o.mac.memoryPressure === 'critical')
    ? o.mac.topByMemory.find(a => !a.ours && !a.protected && a.name && (a.bytes ?? 0) >= 1.5 * 1024 ** 3) : undefined;
  if (big?.name && offered('quit-app', o.dismissals, o.now)) out.push({ id: `quit-app:${big.name}`, kind: 'quit-app', text: `Quit ${big.name} to free some memory? (${((big.bytes ?? 0) / 1024 ** 3).toFixed(1)} GB)`, action: { kind: 'quit-app', app: big.name } });
  const waiting = o.jobs.find(j => j.state === 'waiting-on-you' && j.origin === 'conversation' && !j.hub);
  if (waiting && offered('rerun-job', o.dismissals, o.now)) out.push({ id: `rerun-job:${waiting.id}`, kind: 'rerun-job', text: `Run “${waiting.title}” again? A restart interrupted it.`, action: { kind: 'rerun-job', jobId: waiting.id } });
  const old = o.loops.find(l => l.state === 'open' && l.owner === 'ty' && o.now - l.createdAt >= LOOP_OLD_MS);
  if (old && offered('loop-done', o.dismissals, o.now)) out.push({ id: `loop-done:${old.id}`, kind: 'loop-done', text: `Still on your list: ${old.what}. Done with it?`, action: { kind: 'loop-done', loopId: old.id } });
  return out.slice(0, MAX_SUGGESTIONS);
}
export function dismissSuggestion(dismissals: Record<string, number[]>, kind: string, now: number): Record<string, number[]> {
  return { ...dismissals, [kind]: [...(dismissals[kind] ?? []).filter(t => now - t < DISMISS_WEEK_MS), now] };
}

const clock = (t: number) => new Date(t).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
/** "Since last time": counts and plain lines only; Mail is a count, never a sender or subject. Pure. */
export function sinceLastTime(o: { since: number | null; mailCount: number | null; jobsFinished: number; nextEvent: { title: string; start: number } | null; remindersDue: number | null }): string[] {
  const lines: string[] = [];
  const from = o.since ? clock(o.since) : 'this morning';
  if (o.mailCount) lines.push(`${o.mailCount} new email${o.mailCount === 1 ? '' : 's'} since ${from}.`);
  if (o.jobsFinished) lines.push(`${o.jobsFinished} job${o.jobsFinished === 1 ? '' : 's'} finished.`);
  if (o.remindersDue) lines.push(`${o.remindersDue} reminder${o.remindersDue === 1 ? '' : 's'} due today.`);
  if (o.nextEvent) lines.push(`Next: ${o.nextEvent.title.slice(0, 80)} at ${clock(o.nextEvent.start)}.`);
  return lines;
}
