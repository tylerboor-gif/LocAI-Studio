// ── jobs/client.ts (v6.8.7.4 D4) — TAI's jobs: the one queue, kept in the launcher's Activity store ──
// The queue (queue.ts) lives in this page; its rows live on this Mac in `.locai/tai/activity/` (the `jobs` table,
// scripts/tai-store/activity.mjs). This file joins the two: every change of a job is written to its row, and after a
// restart the rows still open are put back on the board. Nothing is started from a row: a job Ty asked for that LocAI's
// restart interrupted comes back as "waiting on you" and runs again only when he says so.
import { createJobQueue, type Job, type JobQueue } from './queue';
import { heavyIdleAllowed, idleKindOf } from '../standing/client';

type Fetch = typeof fetch;
let fetchImpl: Fetch = (...a) => fetch(...a);
export function setJobsTransportForTests(f: Fetch | null): void { fetchImpl = f ?? ((...a) => fetch(...a)); }
const HEADERS = { 'X-LocAI-Client': 'locai-app', 'Content-Type': 'application/json' };

export async function jobPut(job: Job, signal?: AbortSignal): Promise<Job> {
  const r = await fetchImpl('/launcher/tai/activity/job', { method: 'POST', headers: HEADERS, body: JSON.stringify({ job }), ...(signal ? { signal } : {}) });
  const out = await r.json().catch(() => ({}));
  if (!r.ok) throw Object.assign(new Error(String(out?.error ?? `TAI jobs HTTP ${r.status}`)), { code: out?.code ?? `http-${r.status}` });
  return out.job as Job;
}
export async function jobsList(o: { open?: boolean; limit?: number } = {}): Promise<Job[]> {
  const r = await fetchImpl(`/launcher/tai/activity/jobs?limit=${o.limit ?? 100}${o.open ? '&open=1' : ''}`, { headers: HEADERS });
  const out = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(String(out?.error ?? `TAI jobs HTTP ${r.status}`));
  return Array.isArray(out.jobs) ? out.jobs as Job[] : [];
}

/** TAI's one job queue. A row that cannot be written never fails a job (the board still shows it for this session). */
export const taiJobs: JobQueue = createJobQueue({ persist: job => jobPut(job).catch(() => undefined), mayStartIdle: job => heavyIdleAllowed(Date.now(), idleKindOf(job.kind)) });   // Gates 5–6: TAI's own heavy work waits for the governor and for idle time

let loaded: Promise<void> | null = null;
/** After a start: the jobs still open in the store come back to the board (idempotent). */
export function loadOpenJobs(): Promise<void> {
  return loaded ??= jobsList({ open: true }).then(rows => { taiJobs.adopt(rows.filter(j => j.state === 'waiting-on-you')); }, () => { loaded = null; });
}

/* "Run it again": how an offered job of each kind is started again. The original function is gone with the restart, so a
   kind says how to begin afresh from the job's own fields (usually Ty's words, typed back into the conversation). */
const rerunners = new Map<string, (job: Job) => Promise<unknown> | unknown>();
export function registerJobRerun(kind: string, fn: (job: Job) => Promise<unknown> | unknown): () => void { rerunners.set(kind, fn); return () => { if (rerunners.get(kind) === fn) rerunners.delete(kind); }; }
export const canRerun = (job: Pick<Job, 'kind'>) => rerunners.has(job.kind);
/** Ty pressed "Run it again" on an offered job: the old row ends (cancelled, superseded) and the kind starts afresh. */
export async function rerunJob(id: string): Promise<boolean> {
  const job = taiJobs.get(id), fn = job ? rerunners.get(job.kind) : undefined;
  if (!job || !fn || job.state !== 'waiting-on-you') return false;
  taiJobs.mark(id, { state: 'cancelled', progress: 'Started again.', seen: true, offeredAgain: false });
  await fn(job);
  return true;
}
/** Ty dismissed a card (an offered job he does not want, or a finished one he has read). */
export function dismissJob(id: string, q: typeof taiJobs = taiJobs): boolean {   // v6.8.8.6 s3: the page's own queue (Today)
  const job = q.get(id);
  if (!job) return false;
  if (job.state === 'waiting-on-you') return !!q.mark(id, { state: 'cancelled', progress: 'Dismissed.', seen: true, offeredAgain: false });
  if (job.state === 'queued' || job.state === 'running') return q.cancel(id, 'never-mind');
  return !!q.mark(id, { seen: true });
}
/** Finished or offered jobs Ty has not looked at yet (the badge on Mini TAI). */
export const unseenJobs = (q: JobQueue = taiJobs): number => q.jobs().filter(j => !j.seen && j.origin === 'conversation' && (j.state === 'waiting-on-you' || ((j.state === 'done' || j.state === 'failed') && j.delivered !== 'spoken'))).length;
