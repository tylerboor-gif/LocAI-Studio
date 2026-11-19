// ── TaiJobs.tsx (v6.8.7.4 D4) — what TAI is working on, and what he has finished ──
// The jobs on the board: anything slower than his first sound. Each row is the job's own words: its title, its state, its
// progress line while it runs, its result when it is done. Ty can cancel one that is queued or running, run an offered
// one again (LocAI restarted before it finished; nothing re-runs by itself) or dismiss it. Reads the page's one queue;
// starts nothing by itself. Built from the shared blocks.
import { useEffect, useSyncExternalStore } from 'react';
import { Button, ButtonRow, Disclosure, Surface, SurfaceHead } from './ui';
import { canRerun, dismissJob, loadOpenJobs, rerunJob, taiJobs, unseenJobs } from '../utils/tai/jobs/client';
import type { Job, JobQueue, JobState } from '../utils/tai/jobs/queue';
import { hubRowActions } from '../utils/tai/controls/seam';   // v6.8.7.5 Gate 8: a Hub job TAI started is also a row here

export const JOB_STATE_WORD: Readonly<Record<JobState, string>> = { queued: 'Waiting', running: 'Working', 'waiting-on-you': 'Waiting on you', done: 'Done', failed: 'Didn’t finish', cancelled: 'Cancelled' };
export const JOB_ORIGIN_WORD: Readonly<Record<Job['origin'], string>> = { conversation: 'You asked', heartbeat: 'TAI’s own housekeeping', automation: 'An automation' };
const OPEN: readonly JobState[] = ['running', 'waiting-on-you', 'queued'];
/** Open jobs first (working, waiting on Ty, queued), then the newest finished ones. Pure. */
export function boardOrder(jobs: readonly Job[], limit = 12): Job[] {
  const open = jobs.filter(j => OPEN.includes(j.state)).sort((a, b) => OPEN.indexOf(a.state) - OPEN.indexOf(b.state) || b.createdAt - a.createdAt);
  const closed = jobs.filter(j => !OPEN.includes(j.state)).sort((a, b) => (b.endedAt ?? b.createdAt) - (a.endedAt ?? a.createdAt));
  return [...open, ...closed].slice(0, Math.max(limit, open.length));
}
const when = (t: number | null) => (t ? new Date(t).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' }) : '');
const useJobs = (q: JobQueue) => { useSyncExternalStore(q.subscribe, () => q.version, () => q.version); return q.jobs(); };

export function TaiJobs({ queue = taiJobs }: { queue?: JobQueue }) {
  const jobs = boardOrder(useJobs(queue));
  useEffect(() => { if (queue === taiJobs) void loadOpenJobs(); }, [queue]);   // the jobs a restart interrupted, read when the board is shown
  return <Surface className="tai-jobs" aria-labelledby="tai-jobs-h" data-tai-jobs>
    <SurfaceHead id="tai-jobs-h" title="What TAI is working on" help="Anything that takes longer than a moment is a job. One heavy job runs at a time, and a conversation always comes first." />
    {!jobs.length ? <p className="ui-list-meta" data-tai-jobs-empty>Nothing right now.</p> : <ul className="ui-list" data-tai-jobs-list>
      {jobs.map(j => <li key={j.id} className="ui-list-row" data-tai-job={j.id} data-state={j.state} data-unseen={!j.seen && (j.state === 'done' || j.state === 'failed' || j.state === 'waiting-on-you') || undefined}>
          <div>
            <div className="ui-list-title">{j.title}</div>
            <div className="ui-list-meta">{JOB_STATE_WORD[j.state]}{j.progress ? ` · ${j.progress}` : ''} · {JOB_ORIGIN_WORD[j.origin]}{j.heavy ? ' · heavy' : ''} · {when(j.endedAt ?? j.startedAt ?? j.createdAt)}</div>
            {j.state === 'failed' && j.error ? <div className="ui-list-meta">{j.error}</div> : null}
            {j.state === 'done' && j.result && !j.inTurn && !j.hub ? <Disclosure title="What he found" lazy defaultOpen={!j.seen}><p>{j.result}</p></Disclosure> : null}
            {/* Gate 8 — a Hub job's result card: the crew's own summary. "Done" is only ever the Hub saying it was accepted. */}
            {j.hub && j.result ? <Disclosure title={j.state === 'done' ? 'The result (accepted)' : 'The result (waiting for your decision)'} lazy defaultOpen={!j.seen} data-tai-job-hub-result><p>{j.result}</p></Disclosure> : null}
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
      </li>)}
    </ul>}
  </Surface>;
}

/** The badge on Mini TAI: finished or offered jobs Ty has not looked at. Nothing when there are none. */
export function TaiJobsBadge({ queue = taiJobs }: { queue?: JobQueue }) {
  useJobs(queue);
  const n = unseenJobs(queue);
  if (!n) return null;
  return <span className="tai-jobs-badge" data-tai-jobs-badge role="status" aria-label={`${n} finished ${n === 1 ? 'job' : 'jobs'} to look at in TAI Activity`} title={`${n} finished ${n === 1 ? 'job' : 'jobs'} to look at in TAI Activity`}>{n}</span>;
}
