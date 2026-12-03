// ── hubRepairLimit.ts (v6.8.8.4 Gate G, G6) — the repair limit a job runs under, said once ──────────────────────────────
//
// `maxRepairs: settings.maxRepairs || 2` turned a limit of 0 ("no repairs: stop for me") into 2. The default applies only
// when the limit is unset; 0 means zero. The plan shows the limit in force (hubThread's plan entry).

export const DEFAULT_MAX_REPAIRS = 2;

/** The job's repair limit: its own setting when set (0 included), else the default. */
export const repairLimitOf = (settings: { maxRepairs?: number } | undefined): number => settings?.maxRepairs ?? DEFAULT_MAX_REPAIRS;

/** The plan's line for the limit in force. */
export const repairLimitLine = (n: number): string => (n === 0
  ? 'Repair limit: none. A failed check stops for you; nothing is retried.'
  : `Repair limit: up to ${n} repair${n === 1 ? '' : 's'} per task after a failed check, then it stops for you.`);

/* ── v6.8.8.5 session 2 (Gate R, R2): a queued repair is not a used one, and a repair is estimated from this job's own
   repairs. Cause (Ty's Mac, 12-02, job_mx6nj1lw_072l): after a third repair was queued the card read "after 3 repairs" and
   "The repair limit is reached (3 of 3)" with the third not run; "Repair again" read "est $1.31" for repairs that had cost
   $0.21 and $0.24 (the estimate counted the whole diff in the repair's brief as files to read). ── */
interface RepairLike { id: string; status: string; repairOfTaskId?: string; repairRootTaskId?: string; startedAt?: number; finishedAt?: number; spendUsd: number; attempts?: number }
const rootOf = (t: RepairLike): string => t.repairRootTaskId ?? t.repairOfTaskId ?? t.id;
/** Repairs in a task's lineage: `used` have run (started or settled); `queued` wait to run. */
export function repairsIn(tasks: readonly RepairLike[], task: RepairLike): { used: number; queued: number; queuedTask?: RepairLike } {
  const root = rootOf(task);
  const lineage = tasks.filter(t => t.id !== root && rootOf(t) === root);
  const waiting = lineage.filter(t => t.status === 'todo' && !t.startedAt && !(t.attempts ?? 0));
  return { used: lineage.length - waiting.length, queued: waiting.length, ...(waiting[0] ? { queuedTask: waiting[0] } : {}) };
}
/** What this job's finished repairs cost on average, or undefined when none has finished with a cost. */
export function priorRepairCostUsd(tasks: readonly RepairLike[]): number | undefined {
  const done = tasks.filter(t => t.repairOfTaskId && t.finishedAt && t.spendUsd > 0);
  return done.length ? done.reduce((s, t) => s + t.spendUsd, 0) / done.length : undefined;
}
/** The next repair limit the owner can choose above `used`, or undefined at the top of the choices. */
export const nextRepairLimit = (used: number, choices: readonly number[]): number | undefined => choices.find(c => c > used);
