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
