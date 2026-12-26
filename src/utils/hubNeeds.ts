// ── hubNeeds.ts (v6.8.8.12 session 1, A3) — the Hub's side of "Needs Ty" (needsTy.ts) ──
//
// Two things a Hub job says: it waits for his decision (hubShell needsYou, the Hub's own reading: a question, a plan ready
// for Go, a stop, a failed check, a result to judge), and one he started has finished while he was elsewhere. The first
// goes the moment the job no longer waits; the second when he opens the job, or it goes away. Started once, where the
// Hub's engine is handed to TIA (tai/controls/hostApp.ts). It reads; it acts on nothing.
import { deriveJobPhase, getJobs, isJobPlanning, isJobRunning, jobsReady, subscribeJobs, type HubJob } from './hub';
import { getOpenHubJob, subscribeOpenHubJob } from './hubOpenJob';
import { waitingOnOwner } from './hubThread';
import { needsYou, type NeedItem, type NeedKind as HubNeed } from './hubShell';
import { syncNeeds, type NeedInput } from './needsTy';

const n = (k: number, one: string) => `${k} ${one}${k === 1 ? '' : 's'}`;
const WORDS: Record<HubNeed, (i: NeedItem) => string> = {
  question: i => (i.count === 1 ? 'has a question for you' : `has ${i.count} questions for you`),
  stop: () => 'stopped and waits for your choice',
  grant: () => 'needs its publishing permission renewed',
  blocked: i => `is blocked (${n(i.count, 'task')})`,
  plan: () => 'has a plan ready for your Go',
  decision: () => 'waits for your decision on its checks',
  'no-change': () => 'made no change and waits for your decision',
  result: i => (i.count === 1 ? 'has a result ready for your review' : `has ${i.count} results ready for your review`),
};
/** A result to judge is a job that finished; everything else is the job waiting on him to go on. */
const kindOf = (k: HubNeed) => (k === 'result' ? 'hub-finished' as const : 'hub-decision' as const);
const target = (jobId: string) => ({ space: 'hub', view: 'hub', id: jobId });
export function needOfHub(i: NeedItem): NeedInput {
  const says = WORDS[i.kind](i);
  return { id: `hub:${i.jobId}:${i.kind}`, kind: kindOf(i.kind), urgency: i.kind === 'result' || i.kind === 'no-change' ? 'soon' : 'now', line: `“${i.jobName}” ${says}.`, says, target: target(i.jobId) };
}
const finishedNeed = (j: HubJob): NeedInput => ({ id: `hub:${j.id}:finished`, kind: 'hub-finished', urgency: 'soon', line: `“${j.name}” is finished.`, says: 'is finished', target: target(j.id) });
const phaseOf = (j: HubJob) => deriveJobPhase(j, { running: isJobRunning(j.id), planning: isJobPlanning(j.id) });

/* v6.9 S1 (Gate B): he may take a job off the list of what waits for him without touching the job (one that never ran cannot be archived). It comes back
   when what it waits for changes. Kept in this browser; the Hub itself still shows it. */
const DISMISSED_KEY = 'locai.hub.needs.dismissed.v1';
/** What a job waits for, told apart from the next thing it may wait for: another question in the place of one he answered is another. */
const waitsFor = (job: HubJob | undefined, of: readonly NeedItem[]) => [...of.map(i => `${i.kind}:${i.count}:${i.taskId ?? ''}`).sort(), ...waitingOnOwner(job).questions.map(q => q.id)].join(' ');
const readDismissed = (): Record<string, string> => { try { const v = JSON.parse(localStorage.getItem(DISMISSED_KEY) ?? '{}'); return v && typeof v === 'object' && !Array.isArray(v) ? v as Record<string, string> : {}; } catch { return {}; } };
let dismissed: Record<string, string> | null = null, lookNow: (() => void) | null = null;
const keepDismissed = (next: Record<string, string>) => { dismissed = next; try { localStorage.setItem(DISMISSED_KEY, JSON.stringify(next)); } catch { /* kept for this page only */ } };
/** Off the list as it stands now. False when the job waits for nothing. */
export function dismissHubNeed(jobId: string): boolean {
  const job = getJobs().find(j => j.id === jobId), of = job ? needsYou([job], phaseOf) : []; if (!of.length) return false;
  keepDismissed({ ...(dismissed ?? readDismissed()), [jobId]: waitsFor(job, of) }); lookNow?.(); return true;
}
/** The list is read again now (a job was archived), not at the next quarter of a second. */
export const lookAtHubNeeds = (): void => lookNow?.();
export function resetDismissedForTests(): void { dismissed = null; }

/** Jobs change many times a second while one runs; they are read again at most this often. */
export const HUB_NEEDS_EVERY_MS = 250;
export function watchHubNeeds(everyMs = HUB_NEEDS_EVERY_MS): () => void {
  /* A job that ends by itself is news; one that ends because he judged it is not (he was there). `working`: seen planning or
     running on this page, so a job already done when the page opened is never announced. */
  const working = new Set<string>(), finished = new Set<string>();
  let timer: ReturnType<typeof setTimeout> | null = null, read = false;
  const look = () => {
    timer = null;
    /* v6.8.8.12 s3 (0.1; Ty's Mac, 12-23): the saved jobs are read when something first asks for them (opening the Hub, a
       backup), which can be long after LocAI opened. What waits at that first read was waiting before: it is listed, and it is
       `old`, so nobody is notified of it. Cause of a run of notices for old jobs beside the Save dialog of a backup. */
    if (!jobsReady()) return;
    const old = !read; read = true;
    const jobs = getJobs(), open = getOpenHubJob(), all = needsYou(jobs, phaseOf), judged = new Set(all.map(i => i.jobId));
    const byId = new Map(jobs.map(j => [j.id, j])), off = dismissed ??= readDismissed(), still = Object.fromEntries(Object.entries(off).filter(([id, was]) => all.some(i => i.jobId === id) && waitsFor(byId.get(id), all.filter(i => i.jobId === id)) === was));
    if (Object.keys(still).length !== Object.keys(off).length) keepDismissed(still);
    const waiting = all.filter(i => !still[i.jobId]);
    for (const j of jobs) {
      if (j.status === 'done' && working.has(j.id)) { working.delete(j.id); if (j.objectiveDisposition !== 'rejected' && !j.tai && open !== j.id) finished.add(j.id); }
      else if (judged.has(j.id)) working.delete(j.id);
      else if (j.status === 'running' || j.status === 'planning') { working.add(j.id); finished.delete(j.id); }
    }
    if (open) finished.delete(open);
    // Since when: for one that waited before this page looked, the job's own last change (it was the moment it was read, so a job stopped for a month
    // "waited since today"). One that begins to wait now, waits since now: a permission runs out without any change to its job.
    syncNeeds('hub:', [...waiting.map(i => ({ ...needOfHub(i), old, ...(old ? { at: byId.get(i.jobId)!.updatedAt } : {}) })), ...jobs.filter(j => finished.has(j.id) && !j.archivedAt && !judged.has(j.id)).map(finishedNeed)]);
  };
  const soon = () => { if (timer === null) timer = setTimeout(look, everyMs); }, now = () => { if (timer !== null) clearTimeout(timer); look(); };
  const offJobs = subscribeJobs(soon), offOpen = subscribeOpenHubJob(soon);
  look(); lookNow = now;
  return () => { offJobs(); offOpen(); if (lookNow === now) lookNow = null; if (timer !== null) clearTimeout(timer); syncNeeds('hub:', []); };
}
