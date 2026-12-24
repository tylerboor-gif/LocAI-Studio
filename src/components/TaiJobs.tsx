// ── TaiJobs.tsx (v6.8.7.4 D4) — what TIA is working on, and what she has finished ──
// The jobs on the board: anything slower than her first sound. Each row is the job's own words: its title, its state, its
// progress line while it runs, its result when it is done. Ty can cancel one that is queued or running, run an offered
// one again (LocAI restarted before it finished; nothing re-runs by itself) or dismiss it. Reads the page's one queue;
// starts nothing by itself. Built from the shared blocks.
import { useEffect, useState, useSyncExternalStore } from 'react';
import { Badge, Button, ButtonRow, DetailPill, Surface, SurfaceHead } from './ui';
import { canRerun, dismissJob, loadOpenJobs, rerunJob, taiJobs, unseenJobs } from '../utils/tai/jobs/client';
import type { Job, JobQueue, JobState } from '../utils/tai/jobs/queue';
import { currentWork, foregroundWork, subscribeExecution } from '../utils/tai/hands/events';
import { hubRowActions } from '../utils/tai/controls/seam';   // v6.8.7.5 Gate 8: a Hub job TIA started is also a row here

export const JOB_STATE_WORD: Readonly<Record<JobState, string>> = { queued: 'Waiting', running: 'Working', 'waiting-on-you': 'Waiting on you', done: 'Done', failed: 'Didn’t finish', cancelled: 'Cancelled' };
export const JOB_ORIGIN_WORD: Readonly<Record<Job['origin'], string>> = { conversation: 'You asked', heartbeat: 'TIA’s own housekeeping', automation: 'An automation' };
/** v6.8.8.6 session 3 (Gate T): the state tag. Coloured only for news: waiting on Ty amber, failed red. */
export const JOB_STATE_TONE: Readonly<Record<JobState, 'neutral' | 'warn' | 'bad'>> = { queued: 'neutral', running: 'neutral', 'waiting-on-you': 'warn', done: 'neutral', failed: 'bad', cancelled: 'neutral' };
const OPEN: readonly JobState[] = ['running', 'waiting-on-you', 'queued'];
/** Open jobs first (working, waiting on Ty, queued), then the newest finished ones. Pure. */
export function boardOrder(jobs: readonly Job[], limit = 12): Job[] {
  const open = jobs.filter(j => OPEN.includes(j.state)).sort((a, b) => OPEN.indexOf(a.state) - OPEN.indexOf(b.state) || b.createdAt - a.createdAt);
  const closed = jobs.filter(j => !OPEN.includes(j.state)).sort((a, b) => (b.endedAt ?? b.createdAt) - (a.endedAt ?? a.createdAt));
  return [...open, ...closed].slice(0, Math.max(limit, open.length));
}
const when = (t: number | null) => (t ? new Date(t).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' }) : '');
const useJobs = (q: JobQueue) => { useSyncExternalStore(q.subscribe, () => q.version, () => q.version); return q.jobs(); };

/* v6.8.8 U1 (item 2, Ty's decision) — a Hub job Ty accepted, rejected or stopped leaves Today's list the moment it ends.
   Its row ended on the board (done or cancelled, jobs/queue.ts `mirror`, the Hub's own state) and Today drew every row
   on the board, finished ones too, until a restart cleared it (Gate 0b item 3). The row stays on the board, so Activity
   history (TAI Activity › Actions) still lists it, as before; Today shows only what is still open on the Hub side. */
const endedHubRow = (j: Job) => !!j.hub && (j.state === 'done' || j.state === 'cancelled');
/* v6.8.8 Gate C (item 6, Ty's decision 2026-11-20) — a job of TIA's own that Ty cancels leaves Today at once, the same way.
   Cause: Today hid only ended Hub rows, so a cancelled job of TIA’s stayed on Today as "Cancelled". "Ty cancels" is
   the queue's own record of why (jobs/queue.ts `finish`): `never-mind` (the Cancel button, "never mind") and `owner-stop`
   (Stop). A job cancelled for another reason (its turn ended, the heavy slot was busy) is not Ty's cancel and stays, with
   its line. Activity history still lists every one. */
const TY_CANCELLED = new Set(['never-mind', 'owner-stop']);
const cancelledByTy = (j: Job) => !j.hub && j.state === 'cancelled' && TY_CANCELLED.has(j.why ?? '');

/* v6.8.8 P0 (item 4, Ty 2026-11-20) — finished jobs leave Today. Cause: "Got it" only set `seen`, so a finished job was never
   removed and Today kept the newest twelve, done or not. Now a done or failed job leaves when Ty presses "Got it"; a job
   whose result the conversation already gave (`inTurn`) or that is TIA's own housekeeping (origin `heartbeat`) leaves as
   soon as it ends (done, failed or cancelled). A Hub row keeps its own rule above. Activity history still lists every one. */
const ENDED: readonly JobState[] = ['done', 'failed', 'cancelled'];
const gotIt = (j: Job) => !j.hub && (j.state === 'done' || j.state === 'failed') && j.seen;
const endedQuietly = (j: Job) => !j.hub && ENDED.includes(j.state) && (!!j.inTurn || j.origin === 'heartbeat');
/** Whether a job still shows on TAI › Today › What TIA is working on. Pure. */
export const onToday = (j: Job) => !endedHubRow(j) && !cancelledByTy(j) && !gotIt(j) && !endedQuietly(j);

export function TaiJobs({ queue = taiJobs, history = false, hideEmpty = false }: { queue?: JobQueue; /** Activity history: every job, the ones that left Today too */ history?: boolean; /** v6.8.8.3 corrective G2: Activity shows the panel only when there is a job */ hideEmpty?: boolean }) {
  const all = useJobs(queue), jobs = boardOrder(history ? all : all.filter(onToday));
  useEffect(() => { if (queue === taiJobs) void loadOpenJobs(); }, [queue]);   // the jobs a restart interrupted, read when the board is shown
  if (hideEmpty && !jobs.length) return null;
  return <Surface className="tai-jobs" aria-labelledby="tai-jobs-h" data-tai-jobs>
    <SurfaceHead id="tai-jobs-h" title="What TIA is working on" help="Anything that takes longer than a moment is a job. One heavy job runs at a time, and a conversation always comes first." />
    {!jobs.length ? <p className="ui-list-meta" data-tai-jobs-empty>Nothing right now.</p> : <ul className="ui-list" data-tai-jobs-list>
      {jobs.map(j => <JobRow key={j.id} j={j} queue={queue} />)}
    </ul>}
  </Surface>;
}

/** A step of a longer piece of work (an errand, from session 5): done, the one now, or still ahead. */
export interface WorkStep { label: string; state: 'done' | 'now' | 'ahead' }
const STEP_TONE: Readonly<Record<WorkStep['state'], 'good' | 'warn' | 'neutral'>> = { done: 'good', now: 'warn', ahead: 'neutral' };
/** v6.8.8.6 session 3 (Gate T): the steps of a piece of work, as words in pills. No row passes any yet (an errand record
 *  comes in session 5); the row can show them. */
export function WorkSteps({ steps }: { steps: readonly WorkStep[] }) {
  return <ol className="tai-work-steps" aria-label="Steps" data-tai-work-steps>{steps.map((s, i) => <li key={i} data-step-state={s.state}><Badge tone={STEP_TONE[s.state]}>{s.label}</Badge></li>)}</ol>;
}
/** One job's row: its title, its state, its progress line while it runs, its result when done, and its controls. Today
 *  and TIA Activity share it. `steps`: optional steps of the work (none today). */
export function JobRow({ j, queue = taiJobs, steps }: { j: Job; queue?: JobQueue; steps?: readonly WorkStep[] }) {
  return <li className="ui-list-row" data-tai-job={j.id} data-state={j.state} data-unseen={!j.seen && (j.state === 'done' || j.state === 'failed' || j.state === 'waiting-on-you') || undefined}>
          <div>
            <div className="ui-list-title"><Badge tone={JOB_STATE_TONE[j.state]} data-tai-job-state>{JOB_STATE_WORD[j.state]}</Badge> {j.title}</div>
            <div className="ui-list-meta">{j.progress ? `${j.progress} · ` : ''}{JOB_ORIGIN_WORD[j.origin]}{j.heavy ? ' · heavy' : ''} · Started {when(j.startedAt ?? j.createdAt)}{j.endedAt ? ` · Ended ${when(j.endedAt)}` : ''}</div>
            {steps?.length ? <WorkSteps steps={steps} /> : null}
            {j.state === 'failed' && j.error ? <div className="ui-list-meta">{j.error}</div> : null}
            {/* G2b: no caret folds on TIA's pages. A result he has not seen shows; a seen one opens from its pill. */}
            {j.state === 'done' && j.result && !j.inTurn && !j.hub ? (j.seen ? <DetailPill title="What she found"><p>{j.result}</p></DetailPill> : <div className="tai-job-result"><strong>What she found</strong><p>{j.result}</p></div>) : null}
            {/* Gate 8 — a Hub job's result card: the crew's own summary. "Done" is only ever the Hub saying it was accepted. */}
            {j.hub && j.result ? (j.seen ? <DetailPill title={j.state === 'done' ? 'The result (accepted)' : 'The result (waiting for your decision)'} data-tai-job-hub-result><p>{j.result}</p></DetailPill>
              : <div className="tai-job-result" data-tai-job-hub-result><strong>{j.state === 'done' ? 'The result (accepted)' : 'The result (waiting for your decision)'}</strong><p>{j.result}</p></div>) : null}
          </div>
          <ButtonRow>
            {/* Gate 8 — a Hub job: the link to it in the Hub, and the Hub's own Stop. The row is a view; the Hub keeps the job. */}
            {j.hub && <Button size="sm" variant="secondary" data-tai-job-open-hub disabled={!hubRowActions()} onClick={() => { queue.mark(j.id, { seen: true }); hubRowActions()?.open(j.hub!.jobId); }}>Open in the Hub</Button>}
            {j.hub && (j.state === 'running' || j.state === 'waiting-on-you') && <Button size="sm" variant="quiet" data-tai-job-stop-hub disabled={!hubRowActions()} onClick={() => { hubRowActions()?.stop(j.hub!.jobId); }}>Stop the Hub job</Button>}
            {!j.hub && (j.state === 'queued' || j.state === 'running') && <Button size="sm" variant="quiet" data-tai-job-cancel onClick={() => queue.cancel(j.id, 'never-mind')}>Cancel</Button>}
            {!j.hub && j.state === 'waiting-on-you' && canRerun(j) && <Button size="sm" variant="secondary" data-tai-job-rerun onClick={() => { void rerunJob(j.id); }}>Run it again</Button>}
            {!j.hub && j.state === 'waiting-on-you' && <Button size="sm" variant="quiet" data-tai-job-dismiss onClick={() => { dismissJob(j.id); }}>Dismiss</Button>}
            {(j.state === 'done' || j.state === 'failed') && !j.seen && <Button size="sm" variant="quiet" data-tai-job-seen onClick={() => { queue.mark(j.id, { seen: true }); }}>Got it</Button>}
          </ButtonRow>
      </li>;
}

/* v6.8.8 U1 (item 1) — what TIA is doing now, in one line, from her own board: a Hub job she started and its state, a job of
   her own, or a lookup a turn is waiting on. Mini TAI showed the Hands simulation's line here whenever one existed, even a
   finished one ("Simulation · completed"), while the work she was really doing went unsaid. Pure. */
export type DoingKind = 'hub' | 'lookup' | 'job';
export function doingNow(jobs: readonly Job[]): { job: Job; kind: DoingKind; line: string; more: number } | null {
  const rank = (j: Job) => j.state === 'running' ? (j.inTurn ? 0 : 1) : j.state === 'waiting-on-you' && j.hub ? 2 : j.state === 'queued' ? 3 : -1;
  const open = jobs.filter(j => rank(j) >= 0).sort((a, b) => rank(a) - rank(b) || (b.startedAt ?? b.createdAt) - (a.startedAt ?? a.createdAt));
  const job = open[0];
  if (!job) return null;
  const state = job.state === 'waiting-on-you' ? JOB_STATE_WORD[job.state] : job.progress.trim() || JOB_STATE_WORD[job.state];
  const more = open.length - 1;
  return { job, kind: job.hub ? 'hub' : job.inTurn ? 'lookup' : 'job', line: `${job.title} · ${state}${more ? ` · ${more} more` : ''}`, more };
}
/** Mini TAI's one line for what TIA is doing (nothing when nothing is open). v6.8.8.6 V1: with nothing open on her job
 *  board, what she is working on (hands/events.ts currentWork: gathering a model's facts, writing minutes, a read…). */
/* v6.8.8.10 s5 (Gate Z0.6) [Ty, 12-21, image_25f9ca: "My note for next time · Waiting until the Mac is i…" clipped in the
   stage's corner]. With the left pane gone, the stage's status corner showed the job board's top line, and a queued
   background job ranks there. `foreground`: only a job running inside the turn he is in, or her current work (a read, a
   look, minutes); background and queued jobs stay on Mini TIA's line and in Activity. */
export const foregroundJobs = (jobs: readonly Job[]): Job[] => jobs.filter(j => j.state === 'running' && j.inTurn);
/** v6.8.8.12 (0.2): how long a foreground read has to last before the stage says it. Cause of the flicker Ty saw in the
 *  corner: a tool read inside a turn (what is open on the desktop, a memory, a page already held) is over in well under a
 *  third of a second, and its line was mounted and gone again. Mini TIA's own line is not held back. */
export const STAGE_LINE_AFTER_MS = 350;
/** True once `id` has been there for `ms`; one that ends sooner is never said (its timer is cleared). A line already shown
 *  goes straight to what follows it, so two reads in a row don't blink. */
function useLasting(id: string | null, ms: number): boolean {
  const [shown, setShown] = useState(false);
  useEffect(() => {
    if (id === null) { setShown(false); return; }
    if (shown || ms <= 0) return;
    const t = setTimeout(() => setShown(true), ms);
    return () => clearTimeout(t);
  }, [id, ms, shown]);
  return id !== null && (ms <= 0 || shown);
}
export function TaiDoingLine({ queue = taiJobs, foreground = false, afterMs = STAGE_LINE_AFTER_MS }: { queue?: JobQueue; foreground?: boolean; afterMs?: number }) {
  const all = useJobs(queue), d = doingNow(foreground ? foregroundJobs(all) : all);
  const work = useSyncExternalStore(subscribeExecution, foreground ? foregroundWork : currentWork, foreground ? foregroundWork : currentWork);   // v6.8.8.11 s2: the corner leaves out a Hub job's and a model's facts
  const said = d ? `job:${d.job.id}` : work?.caption ? `work:${work.id}` : null;
  if (!useLasting(said, foreground ? afterMs : 0)) return null;
  if (!d && work?.caption) return <span className="ui-note tai-doing" role="status" data-tai-doing="work" data-tai-doing-work={work.id} title={work.caption}>{work.caption}</span>;
  if (!d) return null;
  return <span className="ui-note tai-doing" role="status" data-tai-doing={d.kind} data-tai-doing-job={d.job.id} data-state={d.job.state} title={d.line}>{d.line}</span>;
}

/** The badge on Mini TAI: finished or offered jobs Ty has not looked at. Nothing when there are none. */
export function TaiJobsBadge({ queue = taiJobs }: { queue?: JobQueue }) {
  useJobs(queue);
  const n = unseenJobs(queue);
  if (!n) return null;
  return <span className="tai-jobs-badge" data-tai-jobs-badge role="status" aria-label={`${n} finished ${n === 1 ? 'job' : 'jobs'} to look at in TIA Activity`} title={`${n} finished ${n === 1 ? 'job' : 'jobs'} to look at in TIA Activity`}>{n}</span>;
}
