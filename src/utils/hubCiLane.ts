// ── hubCiLane.ts (v6.8.8.4 Gate C, C4) — a repository job checked on Ty's CI Mac ───────────────────────────────────────
//
// Lane `ci-verified` (on screen "Checked on your CI Mac"), the default for a repository job. The writer edits the contained
// copy with the file tools only (no check is run on this Mac: the job was latched when it was staged). The task's
// code-profile check is satisfied by Ty's sandbox CI run, never by verifyCodeChange:
//   1. the publisher pushes the candidate to the job's own branch as a work-in-progress checkpoint (its `wip` path);
//   2. sandbox-ci.yml runs on the VM for that commit (its trigger covers `locai/**`);
//   3. a read-only publisher action reads the run for exactly that commit (`ci-run`: two GETs, nothing else).
// Green → the check passes; a green run with steps that did not run says "green, N not run" with their names, never a plain
// pass. Red → the failing steps go back to the job as repair evidence (the Hub's own repair limit), then it waits for Ty.
// Cancelled, not found or still running when the wait ends → inconclusive: nothing is claimed, the job waits for Ty.
import { githubPublisherAction, GitHubClientError } from './githubClient';
import { registryKeyFor } from './providerNames';
import type { HubRole } from './hub';

export const CI_LANE = 'ci-verified' as const;
export const CI_LANE_LABEL = 'Checked on your CI Mac';
export const isCiLaneJob = (job: { codeJob?: { lane?: string } }): boolean => job.codeJob?.lane === CI_LANE;
/** How long a task check waits for Ty's CI run, and how often it reads it. A run takes about 10 minutes when the VM is free. */
export const CI_WAIT_MS = 40 * 60_000;
export const CI_POLL_MS = 30_000;

export interface CiRun { state: 'green' | 'red' | 'cancelled' | 'running' | 'none'; sha: string | null; runId?: number; url?: string; conclusion?: string; notRun?: string[] | null; failed?: string[]; /** v6.8.8.4 A6: the failing job's log, its last lines (read only, bounded) */ logTail?: string[] }
export interface CiCheck { passed: boolean; target: string; detail: string; inconclusive?: 'unavailable'; sha?: string; run?: CiRun }

/** The sentence for one CI run, from its fields. Pure. */
export function ciRunLine(run: CiRun): string {
  const at = run.sha ? ` for ${run.sha.slice(0, 10)}` : '';
  if (run.state === 'green') return run.notRun?.length ? `Sandbox CI green${at}, ${run.notRun.length} not run: ${run.notRun.join(', ')}.` : `Sandbox CI green${at}.`;
  if (run.state === 'red') return `Sandbox CI failed${at}${run.failed?.length ? ` at: ${run.failed.join(', ')}` : ''}.`;
  if (run.state === 'cancelled') return `Sandbox CI was cancelled${at} (not a failure). Start the CI Mac, or push again, then press Recheck.`;
  if (run.state === 'running') return `Sandbox CI is still running${at}.`;
  return `No sandbox CI run has started${at} yet. Is the CI Mac on?`;
}

const wait = (ms: number, signal?: AbortSignal) => new Promise<void>((resolve, reject) => {
  const t = setTimeout(resolve, ms);
  signal?.addEventListener('abort', () => { clearTimeout(t); reject(signal.reason ?? new Error('aborted')); }, { once: true });
});

/** Push the candidate as a work-in-progress checkpoint and wait for Ty's CI run on that commit. Never throws for a refusal. */
export async function ciVerifyCodeChange(jobId: string, gate: string, signal?: AbortSignal, opts: { waitMs?: number; pollMs?: number; now?: () => number } = {}): Promise<CiCheck> {
  const now = opts.now ?? Date.now;
  let sha: string;
  try {
    const pub = await githubPublisherAction<{ sha?: string; state?: string }>({ action: 'checkpoint', jobId, gate, wip: true });
    if (!pub?.sha) return { passed: false, target: 'ci:push', detail: 'The candidate was not pushed to the job branch; nothing was checked.', inconclusive: 'unavailable' };
    sha = pub.sha;
  } catch (e) {
    const reason = e instanceof GitHubClientError && e.reason ? ` (${e.reason})` : '';
    return { passed: false, target: 'ci:push', detail: `The candidate could not be pushed to the job branch${reason}: ${(e as Error).message.slice(0, 200)}`, inconclusive: 'unavailable' };
  }
  const until = now() + (opts.waitMs ?? CI_WAIT_MS);
  let run: CiRun = { state: 'none', sha };
  for (;;) {
    try { run = await githubPublisherAction<CiRun>({ action: 'ci-run', jobId }); } catch { run = { state: 'none', sha }; }
    if (run.sha && run.sha !== sha) run = { state: 'none', sha };
    if (run.state === 'green' || run.state === 'red' || run.state === 'cancelled' || now() >= until) break;
    await wait(opts.pollMs ?? CI_POLL_MS, signal);
  }
  // v6.8.8.4 A6: on red, the failing job's last log lines go back to the job as repair evidence.
  const tail = run.state === 'red' && run.logTail?.length ? `\nThe failing job's log, last ${run.logTail.length} lines:\n${run.logTail.join('\n')}` : '';
  const detail = `${ciRunLine(run)}${run.url ? ` ${run.url}` : ''}${tail}`;
  if (run.state === 'green') return { passed: true, target: `ci:${sha.slice(0, 10)}`, detail, sha, run };
  if (run.state === 'red') return { passed: false, target: `ci:${sha.slice(0, 10)}`, detail, sha, run };
  return { passed: false, target: `ci:${sha.slice(0, 10)}`, detail, inconclusive: 'unavailable', sha, run };
}

/* ── v6.8.8.4 Gate D (Checkpoint 2): who is on a repository job, and who reads its diff. One place for both: hubCommands.start
   seats the crew with `repositoryCrew`, hub.ts's review batch asks `diffReviewer`, and the draft and the job card say the
   same through crewLine. Before, the draft named "Gemini checks" from the whole picked crew while start dropped the
   read-only seat, so the job showed a Lead and an Implementer: the draft was the one that was wrong. */
/** A repository job's crew: the Lead and the members that write. Every worker task ends in a checkpoint the CI Mac (or a
 *  provider sandbox) checks, and a read-only member cannot make one. */
export const repositoryCrew = <R extends Pick<HubRole, 'kind' | 'canWrite'>>(roles: readonly R[]): R[] => roles.filter(r => r.kind === 'lead' || r.canWrite);
/** The seat that reads a repository job's diff: on a DIFFERENT provider from the writer, so the same model never grades its
 *  own change; a read-only seat first, else any seat (the Lead, usually). Undefined when no seat is on another provider. */
export function diffReviewer<R extends Pick<HubRole, 'canWrite' | 'provider' | 'resource'>>(roles: readonly R[], writerProvider: string): R | undefined {
  const writer = registryKeyFor(writerProvider ?? '');
  const other = (r: R) => r.resource !== 'ollama' && registryKeyFor(r.provider) !== writer;
  return roles.find(r => !r.canWrite && other(r)) ?? roles.find(other);
}
