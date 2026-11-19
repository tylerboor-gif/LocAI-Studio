// ── hubPlanBudget.ts (v6.8.7.5 Gate 7 corrective 2) — what planning a repository job carries, costs and may cost ──
//
// Cause this answers: the plan button said "est $0.05–$0.19" for a job on a staged repository copy, because the
// estimate was the plain-job figure (the goal, the roster and the Project's files; a code job has no Project files).
// The planning turn then carried tool results the estimate never counted, and nothing compared a planning call with a
// limit before it was sent.
//
// Pure. No import of hub.ts at runtime.
import type { Speaker } from './roundtable';
import { estimateTurn, reasoningFactor } from './hubCost';
import { PLANNING_READ_LINES } from './hubToolResult';

/** The fixed part of a planning request for a code job: the plan shape and rules, the capability sheet and the tool
 *  schemas. Measured: Ty's first planning call on a ticket job was 6,494 input tokens with a short issue. */
export const PLAN_FIXED_CHARS = 23_000;
/** Range reads the estimate allows for: this many rounds, each one read of PLANNING_READ_LINES lines. */
export const PLAN_READ_ROUNDS = 3;
export const PLAN_READ_CHARS = PLANNING_READ_LINES * 50;

export interface PlanMapEntry { path: string; touched: boolean; purpose: string | null; exports: string[]; moreExports: number; test: boolean; directTests: string[]; tests: number }
export interface PlanMap { ok: boolean; files: number; touches: string[]; entries: PlanMapEntry[]; left: number; folders: Array<{ path: string; files: number }>; error?: string }
/** What is kept on the job: the block the Lead is given, and its counts. */
export interface StoredPlanMap { at: number; text: string; files: number; entries: number; touches: string[] }

/** File-like strings in the brief ("src/utils/api.ts", "index.js"). The launcher keeps only those that are files in the copy. */
export function candidatePaths(text: string): string[] {
  return [...new Set([...text.matchAll(/(?:^|[\s`'"(\[])((?:[\w@.-]+\/)*[\w@-][\w@.-]*\.[A-Za-z][A-Za-z0-9]{0,5})(?=$|[\s`'"),.:;\]])/gm)].map(m => m[1]))].slice(0, 40);
}

/** The map as the Lead reads it: purpose lines, exports and tests. Never file contents. */
export function planMapBlock(map: PlanMap): string {
  const line = (e: PlanMapEntry) => `- ${e.path}${e.touched ? ' [named in the brief]' : e.test ? ' [test]' : ''}: ${e.purpose ?? 'no purpose line'}`
    + (e.exports.length ? ` Exports: ${e.exports.join(', ')}${e.moreExports ? ` (+${e.moreExports} more)` : ''}.` : '')
    + (e.directTests.length ? ` Tests that import it: ${e.directTests.join(', ')}.` : '') + (e.tests ? ` Reached by ${e.tests} test${e.tests === 1 ? '' : 's'}.` : '');
  return [
    `CODE MAP of the staged copy (${map.files.toLocaleString('en-US')} code files). Plan from this map. It gives each file's purpose line, exports and tests, not its contents.`,
    map.entries.length ? `The files the brief names, what they import, and the tests that import them:\n${map.entries.map(line).join('\n')}${map.left ? `\n(${map.left} more related files are not listed.)` : ''}`
      : 'The brief names no file that exists in the copy. Use workspace_search to find where the change belongs.',
    `Folders (code files): ${map.folders.map(f => `${f.path || 'top level'} ${f.files}`).join(' · ')}`,
    `To see code, call workspace_search, or workspace_read with "from" and "to" line numbers. While planning, a read with no range returns the first ${PLANNING_READ_LINES} lines. Do not read whole files and do not list the whole tree: name the files and the tests in each task's detail and let the worker read them.`,
  ].join('\n\n');
}
export const storedPlanMap = (map: PlanMap, at = Date.now()): StoredPlanMap => ({ at, text: planMapBlock(map), files: map.files, entries: map.entries.length, touches: map.touches });

/** What a planning turn for a repository job will carry on its first call, in characters. */
export const planCarryChars = (a: { goalChars: number; rosterChars: number; mapChars: number }): number => PLAN_FIXED_CHARS + a.goalChars + a.rosterChars + a.mapChars;

/**
 * The estimate for planning a repository job. Low: one call carrying the map, the issue and the sheet. High: that call
 * plus PLAN_READ_ROUNDS range reads, each later call resending what came before at the list price (no cache assumed).
 */
export function repoPlanRange(a: { provider: Speaker; model: string; goalChars: number; rosterChars: number; mapChars: number }): { low: number; high: number; carryChars: number } {
  const carry = planCarryChars(a), think = reasoningFactor(a.provider, a.model);
  const low = estimateTurn(a.provider, a.model, carry, Math.round(1200 * think));
  let high = 0;
  for (let k = 0; k <= PLAN_READ_ROUNDS; k++) high += estimateTurn(a.provider, a.model, carry + k * PLAN_READ_CHARS, k === PLAN_READ_ROUNDS ? Math.round(3000 * think) : 300);
  return { low, high: Math.max(low, high), carryChars: carry };
}

/** The planning limit: twice the top of the estimate shown on the button, never above 25% of the job's ceiling. */
export function planningLimit(estimateHighUsd: number, jobCeilingUsd: number): number {
  const twice = 2 * Math.max(0, estimateHighUsd);
  return jobCeilingUsd > 0 ? Math.min(twice, 0.25 * jobCeilingUsd) : twice;
}
export interface PlanBudget { at: number; estimateLowUsd: number; estimateHighUsd: number; limitUsd: number; jobCeilingUsd: number; /** what the attempt cost, written when it ends */ spentUsd?: number }
const usd = (n: number) => `$${n.toFixed(n < 0.1 ? 3 : 2)}`;
export const planningLimitWords = (b: Pick<PlanBudget, 'estimateHighUsd' | 'limitUsd' | 'jobCeilingUsd'>): string =>
  `${usd(b.limitUsd)} (twice the ${usd(b.estimateHighUsd)} estimate shown on the button${b.jobCeilingUsd > 0 ? `, and never above 25% of this job's ${usd(b.jobCeilingUsd)} ceiling` : ''})`;
export class PlanningLimitError extends Error {
  readonly requestSent = false;
  constructor(public estimatedUsd: number, public spentUsd: number, public budget: PlanBudget, first: boolean) {
    super(first
      ? `Planning was not sent. Its first call is estimated at ${usd(estimatedUsd)}, over the planning limit of ${planningLimitWords(budget)}. Raise the job's ceiling in the job settings, or shorten the issue, then press Plan again.`
      : `Planning stopped before sending its next call. That call is estimated at ${usd(estimatedUsd)}; with the ${usd(spentUsd)} already spent on this attempt it would pass the planning limit of ${planningLimitWords(budget)}. The Lead asked for more than a plan should need. Nothing was retried.`);
    /* The name is shown before the message in the job's failure line. */
    this.name = 'Planning limit';
  }
}
