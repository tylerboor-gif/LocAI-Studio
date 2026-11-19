// ── hubSize.ts (v6.8.7.5 Gate 4) — SIZE DECIDES THE CEREMONY ────────────────
//
// A job is sized from facts only: how many tasks the plan has, what it is estimated to cost, whether it writes to a
// repository, and whether its result needs qualification. No phrase lists, no presets, no job types.
//
//   small   the plan, the cost range and the crew arrive as one reply in the conversation with one Go. No stage strip.
//   medium  the same, with the plan card expandable and the Board one click away.
//   large   code jobs and build-from-plan: the existing stages, unchanged.
//
// This replaces Gate 3b's stopgap rule (not a code job and two tasks or fewer).

import type { HubJob } from './hub';

export type JobSize = 'small' | 'medium' | 'large';
export interface SizeFacts { tasks: number; estimateUsd: number; writesRepository: boolean; needsQualification: boolean }

export const SMALL_MAX_TASKS = 3;
export const SMALL_MAX_USD = 1;

export function sizeFacts(job: Pick<HubJob, 'tasks' | 'estimate' | 'codeJob' | 'settings' | 'repairContext'>): SizeFacts {
  return {
    tasks: job.tasks.filter(t => !t.repairOfTaskId).length,
    estimateUsd: job.estimate?.job ?? 0,
    writesRepository: !!job.codeJob || job.settings.output === 'repo',
    needsQualification: !!job.settings.buildPlan || !!job.repairContext,
  };
}

export function sizeFromFacts(f: SizeFacts): JobSize {
  if (f.writesRepository || f.needsQualification) return 'large';
  return f.tasks <= SMALL_MAX_TASKS && f.estimateUsd <= SMALL_MAX_USD ? 'small' : 'medium';
}

export const jobSize = (job: Pick<HubJob, 'tasks' | 'estimate' | 'codeJob' | 'settings' | 'repairContext'>): JobSize => sizeFromFacts(sizeFacts(job));

/** The Draft › … › Complete strip belongs to large jobs only. */
export const showsStages = (job: Pick<HubJob, 'tasks' | 'estimate' | 'codeJob' | 'settings' | 'repairContext'>): boolean => jobSize(job) === 'large';
