// v6.6.6.4 Gate A — React bindings over the ONE active-attempt authority in
// hub.ts. Every surface that shows "is this working right now" reads through
// here: the header, the scoreboard, the swimlanes and the plan-flow DAG.
import { useSyncExternalStore } from 'react';
import { activeAttemptForTask, jobActivity, subscribeActiveAttempts, taskLiveState, type HubTask, type JobActivity, type TaskLiveState } from './hub';

const IDLE: JobActivity = { state: 'idle', live: [], running: [], queued: [], headline: null };

export function useJobActivity(jobId: string | null | undefined): JobActivity {
  return useSyncExternalStore(subscribeActiveAttempts, () => (jobId ? jobActivity(jobId) : IDLE), () => IDLE);
}

/** A task's live state. Returns a primitive, so the snapshot is always stable. */
export function useTaskLiveState(jobId: string, task: Pick<HubTask, 'id' | 'status'>): TaskLiveState {
  return useSyncExternalStore(subscribeActiveAttempts, () => taskLiveState(task, activeAttemptForTask(jobId, task.id)), () => 'none');
}

/** Class names for a task card/node in its live state. */
export const TASK_LIVE_CLASS: Record<TaskLiveState, string> = {
  live: 'is-live', dispatching: 'is-dispatching', queued: 'is-queued', none: '',
};
