// ── controls/limits.ts (v6.8.7.5 Gate 8) — the two dollar limits for Hub jobs TIA starts ──
//
// A per-job limit and a per-day limit, shown in "What TIA may do without asking". Both are unset until Ty sets them, and
// unset means TIA may not start a job (the refusal names the missing one). They are Ty's standing approval for exactly
// this: a Hub job TIA starts whose cost stays inside both. TIA has no way to change them (house rule 2).
//
// "Today" is this Mac's calendar day. What a job counts for: what it has already cost, plus its plan's estimate once the
// plan has been approved. Pure functions over the Hub's own job records; no second ledger.
import { taiPrefGet, taiPrefSet, subscribeTaiPrefs } from '../prefsStore';

export const HUB_LIMITS_KEY = 'locai:tai:hub-limits:v1';
export const HUB_LIMIT_MAX_USD = 1000;
export interface HubLimits { perJobUsd: number | null; perDayUsd: number | null }
/** Where Ty sets each thing, as the full path to it (said in refusals, printed in the checkpoint). */
export const WHERE_LIMITS = 'TIA › Abilities › Automations & Retention';
export const WHERE_SWITCH = 'TIA › Abilities › Automations & Retention › Hub jobs';
export const WHERE_TODAY = 'TIA › Today › What TIA is working on';

/** Whole cents, at least one, at most the maximum; anything else is no limit. */
const amount = (v: unknown): number | null => { const n = typeof v === 'number' && Number.isFinite(v) ? Math.round(v * 100) / 100 : 0; return n >= 0.01 && n <= HUB_LIMIT_MAX_USD ? n : null; };
export function loadHubLimits(): HubLimits {
  try { const v = JSON.parse(taiPrefGet(HUB_LIMITS_KEY) ?? 'null') as Partial<HubLimits> | null; return { perJobUsd: amount(v?.perJobUsd), perDayUsd: amount(v?.perDayUsd) }; }
  catch { return { perJobUsd: null, perDayUsd: null }; }
}
/** Ty's own setting (the Allowed page). An amount that is not a positive number of dollars clears that limit. */
export function saveHubLimits(patch: Partial<HubLimits>): HubLimits {
  const cur = loadHubLimits();
  const next: HubLimits = { perJobUsd: 'perJobUsd' in patch ? amount(patch.perJobUsd) : cur.perJobUsd, perDayUsd: 'perDayUsd' in patch ? amount(patch.perDayUsd) : cur.perDayUsd };
  taiPrefSet(HUB_LIMITS_KEY, next.perJobUsd == null && next.perDayUsd == null ? null : JSON.stringify(next));
  return next;
}
let revision = 0;
subscribeTaiPrefs(key => { if (key === HUB_LIMITS_KEY) revision++; });
export const hubLimitsRevision = () => revision;
export const subscribeHubLimits = (f: () => void) => subscribeTaiPrefs(key => { if (key === HUB_LIMITS_KEY) f(); });

/** "$1.00", "$0.25". */
export const usd = (n: number) => `$${(Math.round(n * 100) / 100).toFixed(2)}`;
/** A dollar amount typed by Ty ("1", "$1.50"), or null when it is not one. */
export function parseUsd(text: string): number | null { const t = text.trim().replace(/^\$/, ''); return /^\d{1,4}(\.\d{1,2})?$/.test(t) ? amount(Number(t)) : null; }

/** Which limit is missing, in plain words; null when both are set. */
export function missingLimit(l: HubLimits = loadHubLimits()): string | null {
  const both = l.perJobUsd == null && l.perDayUsd == null;
  const which = both ? 'per-job and per-day limits are' : l.perJobUsd == null ? 'per-job limit is' : l.perDayUsd == null ? 'per-day limit is' : null;
  return which ? `I can’t start a Hub job yet: the ${which} not set. Set ${both ? 'them' : 'it'} in ${WHERE_LIMITS}.` : null;
}

/** What the Hub's own record of a job says it costs: spent so far, plus its plan's estimate once the plan is approved. */
export interface CostFacts { id?: string; totalUsd?: number; consentAt?: number; status?: string; estimate?: { plan?: number; job?: number }; tai?: { startedAt: number } }
export function jobCommittedUsd(j: CostFacts): number {
  const spent = Number(j.totalUsd) || 0;
  // An approved plan still running is counted at its estimate; once it has ended, only what it really cost counts.
  const open = !!j.consentAt && j.status !== 'done' && j.status !== 'stopped';
  return open ? Math.max(spent, Number(j.estimate?.job) || 0) : spent;
}
const dayStart = (now: number) => { const d = new Date(now); d.setHours(0, 0, 0, 0); return d.getTime(); };
/** Today's total for the jobs TIA started today (optionally leaving one job out, to add its new figure instead). */
export function taiSpendToday(jobs: readonly CostFacts[], now = Date.now(), exceptId?: string): number {
  const from = dayStart(now);
  return jobs.filter(j => j.tai && j.tai.startedAt >= from && j.id !== exceptId).reduce((n, j) => n + jobCommittedUsd(j), 0);
}

/** May one job costing `jobUsd` in all go ahead, when today's other TAI jobs come to `todayUsd`? Null when it may;
 *  otherwise the plain reason, naming the limit. */
export function limitRefusal(o: { jobUsd: number; todayUsd: number; limits?: HubLimits }): string | null {
  const l = o.limits ?? loadHubLimits(), missing = missingLimit(l);
  if (missing) return missing;
  if (!Number.isFinite(o.jobUsd) || o.jobUsd < 0) return 'I can’t tell what this would cost, so I haven’t started it.';
  if (o.jobUsd > l.perJobUsd!) return `About ${usd(o.jobUsd)} is over the ${usd(l.perJobUsd!)} per-job limit you set.`;
  if (o.todayUsd + o.jobUsd > l.perDayUsd!) return `It would take today’s Hub total to about ${usd(o.todayUsd + o.jobUsd)}, over the ${usd(l.perDayUsd!)} per-day limit you set.`;
  return null;
}
