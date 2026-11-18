// ── hubSelfCheck.ts (v6.8.7.5 Gate 5) — A PRODUCER CHECKS ITS OWN WORK INSIDE THE TURN ──
//
// `check_my_work` runs the task's own free checks against the workspace as it stands and returns the failures, so a
// worker fixes before handing over. Free means: file and page checks, and the approved success criteria rehearsed on the
// stand-in host. No model is called (a criterion that needs a reviewer or a live model reads "not run"), nothing is
// recorded on the job, and it may be used at most three times in one turn. Code jobs already have workspace_run_check.

import type { CheckResult, HubJob, HubRole, HubTask } from './hub';

export const CHECK_MY_WORK_TOOL = 'check_my_work';
export const MAX_SELF_CHECKS_PER_TURN = 3;

export function checkMyWorkSchema(): { name: string; description: string; parameters: unknown } {
  return {
    name: CHECK_MY_WORK_TOOL,
    description: `Run this task's own checks against the files as they are right now and get back what fails. Free: no model is called. Use it after you have written your files and before you hand over; fix what it reports. At most ${MAX_SELF_CHECKS_PER_TURN} times in one turn.`,
    parameters: { type: 'object', properties: {}, additionalProperties: false },
  };
}

/** Offered to a worker that may write, on a task that has checks, outside code jobs. */
export function offersSelfCheck(job: Pick<HubJob, 'codeJob'>, role: Pick<HubRole, 'canWrite' | 'resource'>, task: Pick<HubTask, 'checks'> | null, traceKind: string): boolean {
  return traceKind === 'worker' && !job.codeJob && role.canWrite && role.resource !== 'ollama' && !!task?.checks?.length;
}

/** What the worker is told: only what fails or could not run, in the checks' own words. */
export function selfCheckReport(results: readonly CheckResult[], usesLeft: number): string {
  const left = `You may check ${usesLeft} more time${usesLeft === 1 ? '' : 's'} this turn.`;
  if (!results.length) return `This task has no checks to run. ${left}`;
  const failed = results.filter(r => !r.passed && !r.inconclusive);
  const notRun = results.filter(r => r.inconclusive);
  const line = (r: CheckResult) => `- ${r.kind}${r.target ? ` ${r.target}` : ''}: ${r.detail}`.slice(0, 600);
  if (!failed.length) return `All ${results.length - notRun.length} free check${results.length - notRun.length === 1 ? '' : 's'} pass.${notRun.length ? ` ${notRun.length} could not run here (they need a reviewer or a live model) and will run after you hand over.` : ''} ${left}`;
  return [`${failed.length} of ${results.length} check${results.length === 1 ? '' : 's'} fail. Fix these, then check again:`, ...failed.slice(0, 12).map(line), failed.length > 12 ? `…and ${failed.length - 12} more.` : '', notRun.length ? `${notRun.length} could not run here and will run after you hand over.` : '', left].filter(Boolean).join('\n');
}

/** One turn's allowance. `run` is the caller's free check run (hub.ts selfCheckTask). */
export function selfChecker(run: () => Promise<CheckResult[]>): (name: string) => Promise<string> | null {
  let used = 0;
  return name => {
    if (name !== CHECK_MY_WORK_TOOL) return null;
    if (used >= MAX_SELF_CHECKS_PER_TURN) return Promise.resolve(`Refused: check_my_work has been used ${MAX_SELF_CHECKS_PER_TURN} times this turn. Hand over; LocAI runs the full checks next.`);
    used++;
    return run().then(results => selfCheckReport(results, MAX_SELF_CHECKS_PER_TURN - used), error => `Could not run the checks: ${error instanceof Error ? error.message : String(error)}`.slice(0, 400));
  };
}
