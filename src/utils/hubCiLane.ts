// ── hubCiLane.ts (v6.8.8.4 Gate C, C4) — a repository job checked on Ty's CI Mac ───────────────────────────────────────
//
// Lane `ci-verified` (on screen "Checked on your CI Mac"), the default for a repository job. The writer edits the contained
// copy with the file tools only (no check is run on this Mac: the job was latched when it was staged). The task's
// code-profile check is satisfied by Ty's sandbox CI run, never by verifyCodeChange:
//   1. the publisher pushes the candidate to the job's own branch as a work-in-progress checkpoint (its `wip` path);
//   2. sandbox-ci.yml runs on the VM for that commit (its trigger covers `locai/**`);
//   3. a read-only publisher action reads the run for exactly that commit (`ci-run`: two GETs, nothing else).
// Green → the check passes only when the run's sandbox receipt was read and trusted and no check in it failed; it names each
// check that did not run or does not apply (v6.8.8.4 session 5, G2). A green run whose receipt cannot be read is "evidence
// missing": inconclusive, never a pass.
// Cancelled, not found or still running when the wait ends → inconclusive: nothing is claimed, the job waits for Ty.
import { githubPublisherAction, GitHubClientError } from './githubClient';
import { registryKeyFor } from './providerNames';
import type { HubRole } from './hub';
import { DEFAULT_CI_WAIT_MINUTES } from './hubJobLimits';
import { steadyWait } from './steadyTimer';

export const CI_LANE = 'ci-verified' as const;
export const CI_LANE_LABEL = 'Checked on your CI Mac';
/** v6.8.8.5 session 2 (Gate B, B1): a model an integration job wires in. One job, one grant, one branch, one draft for all. */
export interface IntegrationTarget { provider: string; model: string }
/** The models a job integrates, in order, whether it was saved as one object (before session 2) or as a list. */
export function integrationTargets(build: { integrates?: IntegrationTarget[] | IntegrationTarget } | null | undefined): IntegrationTarget[] {
  const v = build?.integrates;
  if (!v) return [];
  return (Array.isArray(v) ? v : [v]).filter(t => !!t && typeof t.provider === 'string' && typeof t.model === 'string');
}
export const isCiLaneJob = (job: { codeJob?: { lane?: string } }): boolean => job.codeJob?.lane === CI_LANE;

/** v6.8.8.5 session 2 (Gate R, R5): a job that has pushed and whose publishing grant has ended cannot push again: the
 *  publisher refuses a push without a live grant (NO_GRANT), and refuses a new grant while the job's branch exists on GitHub
 *  (JOB_BRANCH_EXISTS). Said in one sentence before any paid turn runs, instead of after it. Null when the job can push. */
export function publishingEnded(job: { build?: { grant?: { branch: string; expiresAt: number }; receipts: Array<{ publication: string }> } }, now = Date.now()): string | null {
  const g = job.build?.grant;
  if (!g || g.expiresAt > now || !job.build!.receipts.some(r => r.publication === 'pushed')) return null;
  /* v6.8.8.5 session 3 (Gate 0.5): the grant can be renewed for the same job and branch (hubBuild renewGrant). */
  return `Its publishing grant ended at ${new Date(g.expiresAt).toLocaleString()}, so nothing more can be pushed to ${g.branch} until it is renewed. Renew it (the macOS dialog asks you; the same terms, a new end) and the job continues.`;
}
/** How long a task check waits for Ty's CI run, and how often it reads it. A run takes about 10 minutes when the VM is free. */
/** The default CI wait; a job's own is its owner limit (hubJobLimits ciWaitMinutes). */
export const CI_WAIT_MS = DEFAULT_CI_WAIT_MINUTES * 60_000;
export const CI_POLL_MS = 30_000;

/** v6.8.8.4 session 5 (G2): one check of the sandbox stage, as its receipt says it ended. */
export type CiCheckResult = 'passed' | 'failed' | 'not run' | 'not applicable';
/** v6.8.8.5 Gate A (A7): `files`, `passed` and `deferred` are the check's own counts of what ran (the quick lane), when its
 *  receipt row carries them. */
export interface CiCheckRow { id: string; result: CiCheckResult; code: string; files?: number; passed?: number; deferred?: number;
  /** v6.8.8.5 session 2 (Gate R, R1): a check that did not pass keeps its receipt detail (scrubbed strings: each typecheck
   *  error, a failing test's first assertion and last line). */
  detail?: Record<string, string> }
export interface CiRun { state: 'green' | 'red' | 'cancelled' | 'running' | 'none'; sha: string | null; runId?: number; url?: string; conclusion?: string; notRun?: string[] | null; failed?: string[]; /** v6.8.8.4 A6: the failing job's log, its last lines (read only, bounded) */ logTail?: string[];
  /** v6.8.8.4 session 5 (G2): 'receipt' when the run's sandbox receipt was read and trusted (its commit, stage sandbox-ci,
   *  VALID, its hash); 'missing' otherwise, with `evidenceCode` saying why. `checks` is each check's result from it. */
  evidence?: 'receipt' | 'missing'; evidenceCode?: string; checks?: CiCheckRow[];
  /** v6.8.8.5 Gate A (A7): the checks the job's grant requires to have run and passed (the publisher adds them to its read). */ required?: string[] }
export interface CiCheck { passed: boolean; target: string; detail: string; inconclusive?: 'unavailable'; sha?: string; run?: CiRun; /** v6.8.8.4 G3: why the run could not be read */ fault?: string }

/* ── v6.8.8.4 Gate G (G3): no access is not "still waiting". Before, any error reading the run became "no run yet" for up
   to 40 minutes. A definite refusal (the token cannot read Actions, GitHub is not connected, the publisher refused) ends
   the wait at once with its remedy; a passing fault (offline, rate limit, an uncertain answer) is read again, and after
   CI_READ_RETRIES in a row it is reported with its reason. Nothing is claimed either way. */
export const CI_READ_RETRIES = 3;
export interface CiReadFault { definite: boolean; code: string; line: string }
export function ciReadFault(e: unknown): CiReadFault {
  const code = e instanceof GitHubClientError ? e.code : 'offline', reason = e instanceof GitHubClientError ? e.reason : undefined;
  const said = ((e as Error)?.message ?? String(e)).slice(0, 200);
  if (code === 'forbidden' || code === 'private') return { definite: true, code, line: `GitHub refused to show this repository's Actions runs to LocAI (${code === 'forbidden' ? 'HTTP 403' : 'HTTP 404'}). The "LocAI publisher" token needs Actions: Read-only: on github.com, your avatar › Settings › Developer settings › Personal access tokens › Fine-grained tokens › LocAI publisher › Edit › Repository permissions › Actions › Read-only › Update. Then press Recheck. The CI run itself is not affected.` };
  if (code === 'auth' || code === 'not_connected') return { definite: true, code, line: 'LocAI is not connected to GitHub (the token is missing or was rejected). Connect GitHub in Settings, then press Recheck.' };
  if (reason) return { definite: true, code: reason, line: `The publisher refused to read the CI run (${reason}): ${said}` };
  return { definite: false, code, line: `LocAI could not read the CI run (${code}): ${said}` };
}

/* ── v6.8.8.4 session 5 (G2): what ran, shown as what ran. A finished run is judged by its receipt's checks, not by the
   workflow's one step: green only when the receipt was read and trusted and no check failed. A green workflow whose receipt
   cannot be read is "evidence missing": not green and not red. */
export type CiVerdict = 'green' | 'red' | 'evidence-missing' | 'incomplete' | 'cancelled' | 'running' | 'none';
/* ── v6.8.8.5 Gate A (A7): required checks by kind of change. Before, green meant "the receipt was read and no check failed",
   so a check that did not run passed the page and the publisher alike. Each kind of change names the checks that must have
   run and passed on the candidate; they are bound to the grant (publisher.mjs authorization, `requiredChecks`), the
   publisher adds them to each CI read, and a run missing one is "incomplete": not green, not red. */
export const REQUIRED_CHECKS_ANY_CHANGE = ['ci-typecheck', 'ci-build', 'ci-preflight'] as const;
/** The completeness test and every request-shape test, run by name on every push (scripts/probe/probes/ci-model-integration.mjs). */
export const MODEL_INTEGRATION_CHECK = 'ci-model-integration';
/* v6.8.8.5 session 2 (Gate B, B2): a job that integrates models requires the check, and each model's own request-shape test
   by name: "ci-model-integration:<model>" (the row's per-model detail, probe ci-model-integration). */
export function requiredChecksFor(job: { build?: { integrates?: IntegrationTarget[] | IntegrationTarget } | null }): string[] {
  const targets = integrationTargets(job.build);
  return [...REQUIRED_CHECKS_ANY_CHANGE, ...(targets.length ? [MODEL_INTEGRATION_CHECK, ...targets.map(t => `${MODEL_INTEGRATION_CHECK}:${t.model}`)] : [])];
}
/** A required check passed: its row passed, or for "ci-model-integration:<model>", the row says that model's test passed. */
export function requiredPassed(checks: readonly CiCheckRow[], id: string): boolean {
  const [base, model] = id.split(':');
  const row = checks.find(c => c.id === base);
  if (!model) return row?.result === 'passed';
  return modelResultIn(row, model) === 'passed';
}
/** What a ci-model-integration row says of one model's request-shape test: passed, failed, missing, or undefined (not named). */
export function modelResultIn(row: CiCheckRow | undefined, model: string): string | undefined {
  const d = row?.detail ?? {};
  const k = Object.keys(d).find(key => /^model\d+$/.test(key) && d[key] === model);
  return k ? d[`${k}Result`] : undefined;
}
/** The required checks that did not run and pass. */
export const requiredMissing = (run: Pick<CiRun, 'checks' | 'required'>): string[] => (run.required ?? []).filter(id => !requiredPassed(run.checks ?? [], id));

/** v6.8.8.5 session 2 (Gate B, B2): each model's outcome on one CI run, in plain words. */
export interface ModelOutcome { provider: string; model: string; state: 'wired' | 'open'; why: string }
export function modelOutcomes(targets: readonly IntegrationTarget[], run: Pick<CiRun, 'checks' | 'state'> & { runId?: number | string } | null | undefined): ModelOutcome[] {
  const row = run?.checks?.find(c => c.id === MODEL_INTEGRATION_CHECK);
  return targets.map(t => {
    if (!run || !row) return { ...t, state: 'open' as const, why: 'no CI run has checked it yet' };
    if (row.result === 'not run' || row.result === 'not applicable') return { ...t, state: 'open' as const, why: `its request-shape test did not run (${row.code ?? row.result})` };
    const r = modelResultIn(row, t.model);
    if (r === 'passed') return { ...t, state: 'wired' as const, why: 'its request-shape test passed on CI' };
    if (r === 'failed') return { ...t, state: 'open' as const, why: 'its request-shape test failed on CI' };
    if (r === 'missing') return { ...t, state: 'open' as const, why: 'its request-shape test file does not exist on this commit' };
    return { ...t, state: 'open' as const, why: 'no request-shape test is registered for it on this commit (REQUEST_SHAPE_TESTS)' };
  });
}
export function ciVerdict(run: Pick<CiRun, 'state' | 'evidence' | 'checks' | 'required'>): CiVerdict {
  if (run.state === 'red') return 'red';
  if (run.state !== 'green') return run.state;
  if (run.evidence !== 'receipt' || !run.checks?.length) return 'evidence-missing';
  if (run.checks.some(c => c.result === 'failed')) return 'red';
  return requiredMissing(run).length ? 'incomplete' : 'green';
}
/** Counts and names by result, for the thread, the checker and the draft's summary. Pure. */
export function ciCoverage(run: Pick<CiRun, 'evidence' | 'evidenceCode' | 'checks'>): { evidence: 'receipt' | 'missing'; evidenceCode?: string; passed: string[]; failed: string[]; notRun: string[]; notApplicable: string[] } {
  const of = (r: CiCheckResult) => (run.checks ?? []).filter(c => c.result === r).map(c => `${c.id} (${c.code})`);
  const named = (r: CiCheckResult) => (run.checks ?? []).filter(c => c.result === r).map(c => c.id);
  return { evidence: run.evidence === 'receipt' && run.checks?.length ? 'receipt' : 'missing', ...(run.evidenceCode ? { evidenceCode: run.evidenceCode } : {}), passed: named('passed'), failed: of('failed'), notRun: of('not run'), notApplicable: of('not applicable') };
}
/** v6.8.8.5 Gate A (A7): what a check that counts its files ran: "552 files ran and passed, none deferred" or "500 of 552
 *  files ran and passed, 52 deferred". Never says it ran everything when it deferred files. Undefined without counts. */
export function laneCounts(c: Pick<CiCheckRow, 'files' | 'passed' | 'deferred'>): string | undefined {
  if (!Number.isFinite(c.files)) return undefined;
  const files = c.files!, deferred = c.deferred ?? 0, passed = c.passed ?? 0, ran = files;
  const all = deferred ? `${ran.toLocaleString('en-US')} of ${(ran + deferred).toLocaleString('en-US')} files ran` : `${ran.toLocaleString('en-US')} files ran`;
  return `${all}${passed === ran ? ' and passed' : `, ${passed.toLocaleString('en-US')} passed`}, ${deferred ? `${deferred.toLocaleString('en-US')} deferred` : 'none deferred'}`;
}
/** "7 passed, 1 ran with an escalation: ci-quick-lane (552 files ran and passed, none deferred; ESCALATED: the milestone grid
 *  covers what it cannot), 1 not applicable: evals-package-build (NEEDS_FULL_XCODE)". Pure. v6.8.8.5 Gate A (A7): a lane
 *  that ran its selection and escalated is not "not run"; a required check that did not run is named as missing. */
export function ciCoverageLine(run: Pick<CiRun, 'evidence' | 'evidenceCode' | 'checks' | 'required'>): string {
  const c = ciCoverage(run);
  if (c.evidence === 'missing') return `evidence missing: the run's receipt could not be read (${c.evidenceCode ?? 'NO_RECEIPT'})`;
  const rows = run.checks ?? [];
  const escalated = rows.filter(r => r.result === 'not run' && r.code === 'ESCALATED' && (r.files ?? 0) > 0);
  const notRun = rows.filter(r => r.result === 'not run' && !escalated.includes(r)).map(r => `${r.id} (${r.code})`);
  const missing = requiredMissing(run);
  const counted = (id: string) => { const r = rows.find(x => x.id === id); const n = r ? laneCounts(r) : undefined; return n ? `${id} (${n})` : id; };
  const passedCounts = c.passed.map(counted).filter(x => x.includes('('));
  return [`${c.passed.length} passed${passedCounts.length ? ` (${passedCounts.join(', ')})` : ''}`,
    ...(c.failed.length ? [`${c.failed.length} failed: ${c.failed.join(', ')}`] : []),
    ...(escalated.length ? [`${escalated.length} ran with an escalation: ${escalated.map(r => `${r.id} (${laneCounts(r)}; ESCALATED: the milestone grid covers what it cannot)`).join(', ')}`] : []),
    ...(notRun.length ? [`${notRun.length} not run: ${notRun.join(', ')}`] : []),
    ...(c.notApplicable.length ? [`${c.notApplicable.length} not applicable: ${c.notApplicable.join(', ')}`] : []),
    ...(missing.length ? [`required but not passed: ${missing.join(', ')}`] : [])].join(', ');
}

/* ── v6.8.8.5 session 2 (Gate R, R1): a red run is repaired from what CI said. Cause (Ty's Mac, 12-02, job_mx6nj1lw_072l):
   three pushes failed typecheck on one line (TS6133, an unused declaration); the job was given the failing job's last 40 log
   lines, which were the upload step after the probe, and two repairs never touched the line. The receipt held the error.
   One description of what failed, in CI's words, for the repair prompt, the thread and the blocked popover. ── */
export interface CiFailedCheck { id: string; code: string; lines: string[]; files: string[] }
export interface CiFailures { runId?: number; url?: string; sha: string | null; failed: CiFailedCheck[]; stopped: string[]; stoppedAfter?: string }
/** The repository paths a line names (src/…, tests/…, scripts/…). */
const PATHS = /(?:^|[\s(:'"`])((?:src|tests|scripts|docs|server|public)\/[A-Za-z0-9._/@-]+\.[A-Za-z0-9]+)/g;
export const pathsIn = (line: string): string[] => [...line.matchAll(PATHS)].map(m => m[1]);
/** A failed check's own lines, in its receipt's order: each typecheck error, each failing test file with its first
 *  assertion and last line, or the command's first error. Pure. */
export function ciCheckLines(row: Pick<CiCheckRow, 'detail'>): string[] {
  const d = row.detail ?? {};
  const num = (k: string, prefix: string) => Number(k.slice(prefix.length));
  const errors = Object.keys(d).filter(k => /^error\d+$/.test(k)).sort((a, b) => num(a, 'error') - num(b, 'error')).map(k => d[k]);
  if (errors.length) return errors;
  const lines: string[] = [];
  for (const stem of ['fail', 'file']) {
    for (const k of Object.keys(d).filter(x => new RegExp(`^${stem}\\d+$`).test(x)).sort((a, b) => num(a, stem) - num(b, stem))) {
      const said = [d[`${k}Assertion`], d[`${k}Waiting`], d[`${k}LastLine`]].filter(x => x && x !== '(none)');
      lines.push(`${d[k]}${said.length ? `: ${[...new Set(said)].join(' · ')}` : ''}`);
    }
  }
  if (lines.length) return lines;
  return [d.firstError, d.lastLine].filter((x): x is string => !!x);
}
/** What failed on the CI Mac and what did not run because of it, from the run's receipt. Null when nothing failed or
 *  there is no receipt. Pure. */
export function ciFailures(run: Pick<CiRun, 'checks' | 'sha' | 'runId' | 'url' | 'evidence'> & { required?: string[] }): CiFailures | null {
  if (run.evidence !== 'receipt' || !run.checks?.length) return null;
  const failed: CiFailedCheck[] = run.checks.filter(c => c.result === 'failed').map(c => {
    /* v6.8.8.5 session 2 (Gate B, B2): the model-integration row says which model's test did not pass, first. */
    const models = c.id === MODEL_INTEGRATION_CHECK ? modelLinesIn(c) : [];
    const lines = [...models, ...ciCheckLines(c)];
    return { id: c.id, code: c.code, lines, files: [...new Set(lines.flatMap(pathsIn))] };
  });
  /* A model the job integrates whose request-shape test the run does not name: the check passed without it. */
  const base = run.checks.find(c => c.id === MODEL_INTEGRATION_CHECK);
  if (base?.result === 'passed') for (const id of run.required ?? []) {
    const [b, model] = id.split(':');
    if (b !== MODEL_INTEGRATION_CHECK || !model || modelResultIn(base, model) === 'passed') continue;
    failed.push({ id, code: 'NO_REQUEST_SHAPE_TEST', lines: [`${model}: no request-shape test is registered for it on this commit (add its entry to REQUEST_SHAPE_TESTS in src/utils/modelIntegration.ts, with a test that sends it through its request builder)`], files: ['src/utils/modelIntegration.ts'] });
  }
  if (!failed.length) return null;
  const stoppedRows = run.checks.filter(c => c.result === 'not run' && c.code === 'STAGE_STOPPED');
  return { sha: run.sha ?? null, ...(run.runId ? { runId: run.runId } : {}), ...(run.url ? { url: run.url } : {}), failed, stopped: stoppedRows.map(c => c.id),
    ...(stoppedRows[0]?.detail?.after ? { stoppedAfter: stoppedRows[0].detail.after } : {}) };
}
/** The models a ci-model-integration row names whose request-shape test did not pass, as lines. */
export function modelLinesIn(row: Pick<CiCheckRow, 'detail'>): string[] {
  const d = row.detail ?? {};
  return Object.keys(d).filter(k => /^model\d+$/.test(k)).filter(k => d[`${k}Result`] && d[`${k}Result`] !== 'passed').map(k => `${d[k]}: its request-shape test ${d[`${k}Result`] === 'missing' ? 'file does not exist' : 'failed'}`);
}
/** v6.8.8.5 session 2 (Gate B, B2): each integrated model's outcome on the job's last CI run (none run: all open). */
export function jobModelOutcomes(job: { build?: { integrates?: IntegrationTarget[] | IntegrationTarget; receipts: Array<{ sha?: string; ci?: { state: string; runId?: number; checks?: CiCheckRow[] } }> } | null }): ModelOutcome[] {
  const targets = integrationTargets(job.build);
  if (!targets.length) return [];
  const last = job.build!.receipts.filter(r => r.ci).at(-1);
  return modelOutcomes(targets, last?.ci ? { state: last.ci.state as CiRun['state'], checks: last.ci.checks, runId: last.ci.runId } : null);
}
/** v6.8.8.5 session 2 (Gate B, B3): the model a task works on: the one target its title and detail name, else none (shared). */
export function modelOfTask(targets: readonly IntegrationTarget[], t: { title: string; detail?: string }): string | undefined {
  const text = `${t.title}\n${t.detail ?? ''}`.toLowerCase();
  /* The whole id, not a prefix of a longer one ("gpt-6.1" is not named by "gpt-6.1-terra" or "gpt-6.1.5"); a file name such as
     "wire-in-gpt-6.1.md" still names it. */
  const named = targets.filter(x => new RegExp(`(?<![a-z0-9_])${x.model.toLowerCase().replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?![a-z0-9_]|-[a-z0-9]|\\.\\d)`).test(text));
  return named.length === 1 ? named[0].model : undefined;
}
/** The estimate before Go, per model and the shared rest, from each task's own estimate. Empty below two models. */
export function estimateByModel(job: { build?: { integrates?: IntegrationTarget[] | IntegrationTarget } | null; tasks: ReadonlyArray<{ title: string; detail?: string; estimateUsd?: number; repairOfTaskId?: string }> }): Array<{ model: string | null; usd: number }> {
  const targets = integrationTargets(job.build);
  if (targets.length < 2) return [];
  const sums = new Map<string | null, number>(targets.map(t => [t.model, 0]));
  sums.set(null, 0);
  for (const t of job.tasks) { const m = modelOfTask(targets, t) ?? null; sums.set(m, (sums.get(m) ?? 0) + (t.estimateUsd ?? 0)); }
  return [...sums].map(([model, usd]) => ({ model, usd }));
}
/** The outcomes as one line: "gemini-4-carbon wired in (its request-shape test passed on CI); gemini-4-neon open (…)". */
export const modelOutcomeLine = (o: readonly ModelOutcome[]): string => o.map(x => `${x.model} ${x.state === 'wired' ? 'wired in' : 'open'} (${x.why})`).join('; ');
/** The failing checks in CI's words: one block, the same in the repair prompt, the thread and the blocked popover. Pure. */
export function ciFailureText(f: CiFailures, { max = 40 }: { max?: number } = {}): string {
  const at = `${f.runId ? `run ${f.runId}` : 'the run'}${f.sha ? `, commit ${f.sha.slice(0, 10)}` : ''}`;
  const blocks = f.failed.map(c => {
    const shown = c.lines.slice(0, max);
    return `- ${c.id} failed (${c.code})${shown.length ? `:\n${shown.map(l => `    ${l}`).join('\n')}` : ': the receipt names no line.'}${c.lines.length > shown.length ? `\n    …and ${c.lines.length - shown.length} more` : ''}`;
  });
  const stopped = f.stopped.length ? `\nDid not run, because ${f.stoppedAfter ?? f.failed[0].id} failed first: ${f.stopped.join(', ')}.` : '';
  return `Failed on your CI Mac (${at}):\n${blocks.join('\n')}${stopped}`;
}

/** The sentence for one CI run, from its fields. Pure. */
export function ciRunLine(run: CiRun): string {
  const at = run.sha ? ` for ${run.sha.slice(0, 10)}` : '';
  const verdict = ciVerdict(run);
  if (verdict === 'evidence-missing') return `Sandbox CI finished green${at}, but ${ciCoverageLine(run)}. Not counted as green: open the run, then press Recheck.`;
  if (verdict === 'incomplete') return `Sandbox CI finished green${at}, but a check this change requires did not run and pass: ${requiredMissing(run).join(', ')} (${ciCoverageLine(run)}). Not counted as green.`;
  if (verdict === 'green') return `Sandbox CI green${at}: ${ciCoverageLine(run)}.`;
  if (run.state === 'green' && verdict === 'red') return `Sandbox CI finished${at} with a failed check: ${ciCoverageLine(run)}.`;
  if (run.state === 'red') return `Sandbox CI failed${at}${run.failed?.length ? ` at: ${run.failed.join(', ')}` : ''}${run.evidence === 'receipt' && run.checks?.length ? ` (${ciCoverageLine(run)})` : ''}.`;
  if (run.state === 'cancelled') return `Sandbox CI was cancelled${at} (not a failure). Start the CI Mac, or push again, then press Recheck.`;
  if (run.state === 'running') return `Sandbox CI is still running${at}.`;
  return `No sandbox CI run has started${at} yet. Is the CI Mac on?`;
}

/* v6.8.8.5 Gate A (A8): a signal that is already aborted rejects at once, and the listener is removed when the timer wins
   (before, an aborted signal waited the whole interval, and every poll of a 40-minute wait left a listener behind). */
/* v6.8.8.5 session 3 (Gate 0.2): kept on time in a hidden page (steadyTimer). */
export const wait = (ms: number, signal?: AbortSignal) => steadyWait(ms, signal);

/* ── v6.8.8.5 Gate A (A4): a writer that changed nothing is said as that. Cause: on Ty's Mac (12-01) the writer changed no
   file, the empty candidate was sent to the publisher, and the thread read "The candidate could not be pushed to the job
   branch: Remote issue changed…". The candidate is read back before any push; an empty change is never pushed (the
   publisher refuses one too, EMPTY_CANDIDATE), and the check says what happened, quoting the writer's last message. */
export const CI_NO_CHANGE = 'ci:no-change';
/** v6.8.8.5 Gate L (L5): the task whose writer made no change (nothing was pushed), if the job is waiting on it. */
export const noChangeTask = <T extends { status: string; checkResults?: ReadonlyArray<{ target?: string }> }>(job: { tasks: readonly T[] } | undefined): T | undefined =>
  job?.tasks.find(t => t.status === 'review' && !!t.checkResults?.some(c => c.target === CI_NO_CHANGE));
export function noChangeLine(lastMessage: string): string {
  const said = lastMessage.replace(/\s+/g, ' ').trim();
  return `The writer made no change to the copy, so nothing was pushed and nothing was checked.${said ? ` Its last message: “${said.length > 400 ? `${said.slice(0, 400)}…` : said}”` : ' It sent no message.'}`;
}

/** Push the candidate as a work-in-progress checkpoint and wait for Ty's CI run on that commit. Never throws for a refusal.
 *  v6.8.8.5 Gate A (A8): a cancelled job never pushes: the signal is read before the push, and after it no wait starts. */
export async function ciVerifyCodeChange(jobId: string, gate: string, signal?: AbortSignal, opts: { waitMs?: number; pollMs?: number; now?: () => number;
  /** v6.8.8.5 session 3 (Gate 0.4): told when the candidate is pushed and after each read of its run, so the page says the
   *  job is waiting on the CI Mac (with the run), not that a model is live. */
  onWait?: (w: { sha: string; run: CiRun; until: number }) => void } = {}): Promise<CiCheck> {
  const now = opts.now ?? Date.now;
  signal?.throwIfAborted();
  let sha: string;
  try {
    const pub = await githubPublisherAction<{ sha?: string; state?: string }>({ action: 'checkpoint', jobId, gate, wip: true });
    if (!pub?.sha) return { passed: false, target: 'ci:push', detail: 'The candidate was not pushed to the job branch; nothing was checked.', inconclusive: 'unavailable' };
    sha = pub.sha;
  } catch (e) {
    const reason = e instanceof GitHubClientError && e.reason ? ` (${e.reason})` : '';
    if (e instanceof GitHubClientError && e.reason === 'EMPTY_CANDIDATE') return { passed: false, target: CI_NO_CHANGE, detail: noChangeLine(''), inconclusive: 'unavailable' };
    return { passed: false, target: 'ci:push', detail: `The candidate could not be pushed to the job branch${reason}: ${(e as Error).message.slice(0, 200)}`, inconclusive: 'unavailable' };
  }
  /* v6.8.8.5 Gate L (L2): the job's own CI wait, which the owner sees and sets before Go; the caller passes it (hub.ts, from
     jobLimits). v6.8.8.5 session 2: before, this read the job through a dynamic import of ./hub, which pulled the whole
     engine into the build-1 probe's bundle, and that bundle failed (a Vite-only `?url` import): probe build-1 stopped at
     its push step with "Error". */
  const until = now() + (opts.waitMs ?? CI_WAIT_MS);
  let run: CiRun = { state: 'none', sha }, faults = 0;
  opts.onWait?.({ sha, run, until });
  for (;;) {
    signal?.throwIfAborted();
    try { run = await githubPublisherAction<CiRun>({ action: 'ci-run', jobId }); faults = 0; if (!run.sha || run.sha === sha) opts.onWait?.({ sha, run, until }); }
    catch (e) {
      /* The last run read is kept: a passing fault is not "no run yet". */
      const f = ciReadFault(e);
      faults += 1;
      if (f.definite || faults >= CI_READ_RETRIES) {
        const detail = f.definite ? f.line : `${f.line} It failed ${faults} times in a row; the last state read was: ${ciRunLine(run)} Press Recheck when GitHub answers.`;
        return { passed: false, target: `ci:${sha.slice(0, 10)}`, detail, inconclusive: 'unavailable', sha, run, fault: f.code };
      }
      if (now() >= until) break;
      await wait(opts.pollMs ?? CI_POLL_MS, signal);
      continue;
    }
    if (run.sha && run.sha !== sha) run = { state: 'none', sha };
    if (run.state === 'green' || run.state === 'red' || run.state === 'cancelled' || now() >= until) break;
    await wait(opts.pollMs ?? CI_POLL_MS, signal);
  }
  signal?.throwIfAborted();   // v6.8.8.5 A8: a job cancelled during the wait (or as it went green) settles nothing
  /* v6.8.8.5 session 2 (Gate R, R1): on red, what failed in CI's words (the receipt's checks). The log's last lines only when
     there is no receipt to read: they are the steps after the probe and rarely say what failed. */
  const failures = ciFailures(run);
  const tail = failures ? `\n${ciFailureText(failures)}` : run.state === 'red' && run.logTail?.length ? `\nNo receipt could be read; the failing job's log, last ${run.logTail.length} lines:\n${run.logTail.join('\n')}` : '';
  const detail = `${ciRunLine(run)}${run.url ? ` ${run.url}` : ''}${tail}`;
  const verdict = ciVerdict(run);
  if (verdict === 'green') return { passed: true, target: `ci:${sha.slice(0, 10)}`, detail, sha, run };
  if (verdict === 'red') return { passed: false, target: `ci:${sha.slice(0, 10)}`, detail, sha, run };
  /* v6.8.8.5 session 2 (Gate B, B2): green, but a model the job integrates has no request-shape test on the commit. That is
     the writer's to fix (a failure the repair reads), not a run to wait on. */
  if (verdict === 'incomplete' && failures?.failed.some(f => f.code === 'NO_REQUEST_SHAPE_TEST')) return { passed: false, target: `ci:${sha.slice(0, 10)}`, detail, sha, run };
  return { passed: false, target: `ci:${sha.slice(0, 10)}`, detail, inconclusive: 'unavailable', sha, run };
}

/* ── v6.8.8.4 Gate D (Checkpoint 2): who is on a repository job, and who reads its diff. One place for both: hubCommands.start
   seats the crew with `repositoryCrew`, hub.ts's review batch asks `diffReviewer`, and the draft and the job card say the
   same through crewLine. Before, the draft named "Gemini checks" from the whole picked crew while start dropped the
   read-only seat, so the job showed a Lead and an Implementer: the draft was the one that was wrong. */
/** A repository job's crew: the Lead, the members that write, and a read-only member Ty seated to check. Every worker task
 *  ends in a checkpoint the CI Mac (or a provider sandbox) checks, which a read-only member cannot make (workerFitness
 *  refuses it a writing task); it reads the diff instead. v6.8.8.4 Gate G (G4): before, start dropped that seat while
 *  diffReviewer preferred exactly such a seat. Retired local seats are still dropped. */
export const repositoryCrew = <R extends Pick<HubRole, 'kind' | 'canWrite'> & { resource?: string }>(roles: readonly R[]): R[] => roles.filter(r => r.kind === 'lead' || r.canWrite || r.resource !== 'ollama');
/** The seat that reads a repository job's diff: on a DIFFERENT provider from the writer, so the same model never grades its
 *  own change; a read-only seat first, else any seat (the Lead, usually). Undefined when no seat is on another provider. */
export function diffReviewer<R extends Pick<HubRole, 'canWrite' | 'provider' | 'resource'> & { kind?: HubRole['kind'] }>(roles: readonly R[], writerProvider: string): R | undefined {
  const writer = registryKeyFor(writerProvider ?? '');
  const other = (r: R) => r.resource !== 'ollama' && registryKeyFor(r.provider) !== writer;
  /* v6.8.8.4 Gate G (G4): a reviewer Ty seated comes before a read-only Lead. */
  return roles.find(r => !r.canWrite && r.kind !== 'lead' && other(r)) ?? roles.find(r => !r.canWrite && other(r)) ?? roles.find(other);
}
/** v6.8.8.4 Gate G (G4): the provider whose model wrote this task's change: the replacement recorded on the task when its
 *  writer was replaced, else the seat it was assigned. The checker is chosen against this, never against the plan alone. */
export const writerThatRan = (task: { roleId?: string; workerOverride?: { provider: string } }, roles: ReadonlyArray<Pick<HubRole, 'id' | 'provider'>>): string =>
  task.workerOverride?.provider ?? roles.find(r => r.id === task.roleId)?.provider ?? '';
/** v6.8.8.4 Gate G (G4): before anything is spent, for each provider that would write, the seat that would read its diff
 *  (undefined: the crew cannot check that writer independently). The writing seats are the non-Lead writers, else the Lead. */
export function independentChecks<R extends Pick<HubRole, 'kind' | 'canWrite' | 'provider' | 'resource'>>(roles: readonly R[]): Array<{ writer: R; reviewer: R | undefined }> {
  const lead = roles.find(r => r.kind === 'lead');
  const writers = roles.filter(r => r !== lead && r.canWrite && r.resource !== 'ollama');
  const seats = writers.length ? writers : lead ? [lead] : [];
  const seen = new Set<string>();
  return seats.filter(w => { const k = registryKeyFor(w.provider); if (seen.has(k)) return false; seen.add(k); return true; }).map(writer => ({ writer, reviewer: diffReviewer(roles, writer.provider) }));
}

/* ── v6.8.8.5 Gate A (A6; H12): Start is governed by readiness. Before, a LocAI's-code job could be started (paid planning)
   with a crew that could not finish it: no seat that writes, or no seat on another provider to check the writer's change
   (the checker then blocks every criterion, after the spend). One check, for both ways of starting (the box with "LocAI's
   code" on, and "Integrate with the Hub", which opens the same box): when it is not ready, Start is not offered and the
   reason is shown at the estimate and on Start, before any paid call. */
export interface RepositoryReadiness { ready: boolean; reason?: string }
export function repositoryReadiness<R extends Pick<HubRole, 'kind' | 'canWrite' | 'provider' | 'resource' | 'name'>>(roles: readonly R[]): RepositoryReadiness {
  const live = roles.filter(r => r.resource !== 'ollama');
  if (!live.length) return { ready: false, reason: 'No crew is seated. Seat a Lead and a member that writes.' };
  if (!live.some(r => r.canWrite)) return { ready: false, reason: 'No seat can change code. Change a seat to a member that writes, then Start.' };
  const unchecked = independentChecks(live).filter(c => !c.reviewer);
  if (unchecked.length) return { ready: false, reason: `Nothing in the crew can check ${unchecked.map(c => c.writer.name).join(' and ')}'s change: the checker must be on a different provider from the writer. Change a seat to another provider, then Start.` };
  return { ready: true };
}
