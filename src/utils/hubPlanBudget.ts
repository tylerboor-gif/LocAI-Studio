// ── hubPlanBudget.ts (v6.8.7.5 Gate 7 corrective 2) — what planning a repository job carries, costs and may cost ──
//
// Cause this answers: the plan button said "est $0.05–$0.19" for a job on a staged repository copy, because the
// estimate was the plain-job figure (the goal, the roster and the Project's files; a code job has no Project files).
// The planning turn then carried tool results the estimate never counted, and nothing compared a planning call with a
// limit before it was sent.
//
// Pure. No import of hub.ts at runtime.
import type { Speaker } from './roundtable';
import { estimateUsageTurn, reasoningFactor } from './hubCost';
import { tokensOf } from './hubToolResult';

/** v6.8.7.5 Gate 7 corrective 3 — the reply a plan needs, in tokens, before the model's own thinking. The planning call's
 *  output is capped at this times the model's thinking factor, so the call cannot settle above the figure shown. */
export const PLAN_REPLY_TOKENS = 4_000;
export const planOutputCap = (provider: Speaker, model: string): number => Math.round(PLAN_REPLY_TOKENS * reasoningFactor(provider, model));

export interface PlanMapEntry { path: string; touched: boolean; purpose: string | null; exports: string[]; moreExports: number; test: boolean; directTests: string[]; tests: number }
export interface PlanExcerpt { path: string; from: number; to: number; of: number; why: string; text: string }
export interface PlanContext { excerpts: PlanExcerpt[]; chars: number; cut: boolean; found: string[]; missing: string[]; limits: { headLines: number; around: number; hitsPerString: number; strings: number; capChars: number } }
export interface PlanMap { ok: boolean; files: number; touches: string[]; entries: PlanMapEntry[]; left: number; folders: Array<{ path: string; files: number }>; context?: PlanContext; error?: string }
/** What is kept on the job: the block the Lead is given, and its counts. */
export interface StoredPlanMap { at: number; text: string; files: number; entries: number; touches: string[]; /** how many excerpts the block carries; absent on a map stored before corrective 3 */ excerpts?: number; excerptChars?: number }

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
      : 'The brief names no file that exists in the copy.',
    `Folders (code files): ${map.folders.map(f => `${f.path || 'top level'} ${f.files}`).join(' · ')}`,
    planExcerptBlock(map.context),
    'You have NO tools in this turn and cannot read or search the copy. Plan from what is above. The workers read the code: name the files and the tests in each task\'s detail. If you need something you were not given, do not guess it: add a top-level "questions" list to the plan (at most 2 short questions for the owner) and plan on your best reading.',
  ].filter(Boolean).join('\n\n');
}
/** The lines LocAI found for the issue: what the issue names and quotes, searched for plainly in the copy. */
export function planExcerptBlock(c: PlanContext | undefined): string {
  if (!c) return '';
  const head = `LINES FROM THE COPY, found by LocAI with a plain search for what the brief names and quotes (the first ${c.limits.headLines} lines of each named file; ${c.limits.around} lines before and after each of the first ${c.limits.hitsPerString} places a quoted string appears; ${c.limits.capChars.toLocaleString('en-US')} characters at most${c.cut ? '; that limit was reached, so some places are not shown' : ''}).`;
  const body = c.excerpts.map(e => `--- ${e.path} · lines ${e.from}-${e.to} of ${e.of} · ${e.why}\n${e.text}`).join('\n');
  const missing = c.missing.length ? `Quoted in the brief but not found in the copy: ${c.missing.map(m => JSON.stringify(m)).join(', ')}.` : '';
  return [head, body || 'Nothing the brief names or quotes was found in the copy.', missing].filter(Boolean).join('\n');
}
export const storedPlanMap = (map: PlanMap, at = Date.now()): StoredPlanMap => ({ at, text: planMapBlock(map), files: map.files, entries: map.entries.length, touches: map.touches, excerpts: map.context?.excerpts.length ?? 0, excerptChars: map.context?.chars ?? 0 });

/**
 * THE one figure for a planning call (corrective 3). The same function prices the button, the pre-send check and the
 * free script: the assembled request's characters as input tokens, and the output cap the call is sent with. `high` is
 * what the call costs if the model uses its whole output cap; `low` is a short plan with ordinary thinking.
 */
export function planCallFigure(a: { provider: Speaker; model: string; requestChars: number }): { low: number; high: number; inputTokens: number; outputCap: number } {
  const inputTokens = tokensOf(a.requestChars), outputCap = planOutputCap(a.provider, a.model);
  const price = (out: number) => estimateUsageTurn(a.provider, a.model, { textInputTokens: inputTokens, textOutputTokens: out });
  const high = price(outputCap);
  return { low: Math.min(high, price(Math.round(1200 * reasoningFactor(a.provider, a.model)))), high, inputTokens, outputCap };
}

/** The planning limit: twice the top of the estimate shown on the button, never above 25% of the job's ceiling. */
export function planningLimit(estimateHighUsd: number, jobCeilingUsd: number): number {
  const twice = 2 * Math.max(0, estimateHighUsd);
  return jobCeilingUsd > 0 ? Math.min(twice, 0.25 * jobCeilingUsd) : twice;
}
export interface PlanBudget { at: number; estimateLowUsd: number; estimateHighUsd: number; limitUsd: number; jobCeilingUsd: number; /** the figure that was checked before the call: the same number as estimateHighUsd */ checkedUsd?: number; inputTokens?: number; outputCap?: number; /** what the attempt cost, written when it ends */ spentUsd?: number }
const usd = (n: number) => `$${n.toFixed(n < 0.1 ? 3 : 2)}`;
export const planningLimitWords = (b: Pick<PlanBudget, 'estimateHighUsd' | 'limitUsd' | 'jobCeilingUsd'>): string =>
  `${usd(b.limitUsd)} (twice the ${usd(b.estimateHighUsd)} estimate shown on the button${b.jobCeilingUsd > 0 ? `, and never above 25% of this job's ${usd(b.jobCeilingUsd)} ceiling` : ''})`;
export class PlanningLimitError extends Error {
  readonly requestSent = false;
  constructor(public estimatedUsd: number, public spentUsd: number, public budget: PlanBudget, first: boolean) {
    super(first
      ? `Planning was not sent. It is estimated at ${usd(estimatedUsd)}, over the planning limit of ${planningLimitWords(budget)}. Raise the job's ceiling in the job settings, or shorten the issue, then press Plan again.`
      : `The Lead's reply was not a usable plan, and the one repair call was not sent: it is estimated at ${usd(estimatedUsd)}, and with the ${usd(spentUsd)} already spent it would pass the planning limit of ${planningLimitWords(budget)}. Press Retry planning.`);
    /* The name is shown before the message in the job's failure line. */
    this.name = 'Planning limit';
  }
}
