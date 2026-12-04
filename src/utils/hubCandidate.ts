// ── hubCandidate.ts (v6.8.8.4 session 5, Gate G5) — one summary of a repository job's candidate ─────────────────────────
//
// Before, the draft pull request said "Model/cost: Unknown", and the draft was offered without a look at the checker's
// verdict. One summary is built here, once, from the job's own record, and the same text is used by the job's thread, the
// draft dialog's scope (the pull request body is in it) and the pull request body:
//   · the head commit (the last commit the publisher pushed and CI checked);
//   · the writer that ran each change (G4's record: a replaced writer is named, not the planned seat);
//   · CI coverage from G2: each check of the sandbox stage passed, failed, not run, not applicable, or evidence missing;
//   · the checker's findings, per required line;
//   · the recorded spend with its basis (provider actual, derived, or partly unknown).
// "Ready" is said only when CI is green on the receipt and every required line the checker reads passed. A green build with a
// blocking or missing review may still be offered as a draft, and says so in its first line.
import type { HubJob } from './hub';
import { ciCoverageLine, ciVerdict, writerThatRan, jobModelOutcomes, modelOutcomeLine, type CiRun, type CiVerdict, type ModelOutcome } from './hubCiLane';
import { isCodeChangeProducer } from './hubLifecycle';
import { jobSpendTruth, spendTruthLabel } from './hubSpendTruth';

export type ReviewVerdict = 'passing' | 'blocking' | 'missing';
export interface CandidateSummary {
  head: string | null;
  writers: Array<{ task: string; provider: string; model: string; replaced: boolean }>;
  ci: { verdict: CiVerdict | 'not run'; runId?: number; line: string };
  review: { verdict: ReviewVerdict; findings: Array<{ id: string; status: string; detail: string }> };
  spend: { line: string; basis: string };
  ready: boolean;
  /** The first line: "Ready for your review: …" or "Offered as a draft, not ready: …". */
  headline: string;
  /** v6.8.8.5 session 2 (Gate B, B2): each integrated model's outcome on the last CI run (empty for other jobs). */
  models?: ModelOutcome[];
  /** v6.8.8.5 session 4 (Gate F1): the target moved forward since staging (CI ran on the older base). */
  moved?: { branch: string; from: string; tip: string; commits: number | null };
}

const BASIS: Record<string, string> = { 'provider-actual': "the providers' own billed amounts", derived: 'derived from token counts and list prices', partial: 'partly unknown: at least one call has no settled price', legacy: 'from older records, partly unknown', 'not-started': 'nothing was spent' };

/** The latest result of each required line the checker reads (mechanism `reviewer`). */
function reviewOf(job: HubJob): CandidateSummary['review'] {
  const lines = (job.acceptanceContract?.criteria ?? []).filter(c => c.mechanism === 'reviewer' && c.required !== false);
  if (!lines.length) return { verdict: 'missing', findings: [] };
  const latest = new Map<string, { status: string; detail: string; at: number }>();
  for (const r of job.acceptanceEvidence ?? []) { const p = latest.get(r.criterionId); if (!p || r.at >= p.at) latest.set(r.criterionId, { status: r.status, detail: r.detail, at: r.at }); }
  const findings = lines.map(c => ({ id: c.id, status: latest.get(c.id)?.status ?? 'NOT RUN', detail: (latest.get(c.id)?.detail ?? 'The checker has not read this line.').replace(/\s+/g, ' ').slice(0, 300) }));
  const verdict: ReviewVerdict = findings.some(f => f.status === 'FAIL') ? 'blocking' : findings.every(f => f.status === 'PASS') ? 'passing' : 'missing';
  return { verdict, findings };
}

/** v6.8.8.5 session 4 (Gate F1): the draft's target moved forward since the job was staged. */
export interface CandidateContext { moved?: { branch: string; from: string; tip: string; commits: number | null } }
export function candidateSummary(job: HubJob, context: CandidateContext = {}): CandidateSummary {
  const ciReceipt = job.build?.receipts.filter(r => r.ci).at(-1);
  const head = ciReceipt?.sha ?? job.build?.receipts.at(-1)?.sha ?? null;
  const run: CiRun | null = ciReceipt?.ci ? { state: ciReceipt.ci.state as CiRun['state'], sha: ciReceipt.sha ?? null, runId: ciReceipt.ci.runId, url: ciReceipt.ci.url, notRun: ciReceipt.ci.notRun, failed: ciReceipt.ci.failed, evidence: ciReceipt.ci.evidence, evidenceCode: ciReceipt.ci.evidenceCode, checks: ciReceipt.ci.checks } : null;
  const ci: CandidateSummary['ci'] = run ? { verdict: ciVerdict(run), ...(run.runId ? { runId: run.runId } : {}), line: ciCoverageLine(run) } : { verdict: 'not run', line: 'no CI run is recorded for this job' };
  const writers = job.tasks.filter(t => isCodeChangeProducer(job, t) && (t.attempts ?? 0) > 0).map(t => {
    const role = job.roles.find(r => r.id === t.roleId);
    return { task: t.title, provider: writerThatRan(t, job.roles), model: t.workerOverride?.model ?? role?.model ?? 'unknown', replaced: !!t.workerOverride };
  });
  const review = reviewOf(job);
  const truth = jobSpendTruth(job);
  const spend = { line: spendTruthLabel(truth), basis: `${BASIS[truth.kind] ?? truth.kind}; ${truth.receipts} recorded call${truth.receipts === 1 ? '' : 's'}` };
  /* v6.8.8.5 session 2 (Gate B, B2): each model the job integrates has its own outcome, listed in the draft and the summary. */
  const models = jobModelOutcomes(job);
  const open = models.filter(m => m.state === 'open');
  /* Gate F1: CI ran on the job's commit built on the staged commit, not on the moved target's tip: never "ready". */
  const moved = context.moved ?? job.build?.pr?.targetMoved;
  const ready = ci.verdict === 'green' && review.verdict === 'passing' && !open.length && !moved;
  const why = [
    ...(open.length ? [`${open.map(m => m.model).join(', ')} ${open.length === 1 ? 'is' : 'are'} not wired in (${open.map(m => m.why).join('; ')})`] : []),
    ...(ci.verdict !== 'green' ? [ci.verdict === 'evidence-missing' ? 'what ran on the CI Mac is not known (its receipt could not be read)' : ci.verdict === 'incomplete' ? 'a check this change requires did not run and pass on the CI Mac' : `CI is ${ci.verdict}`] : []),
    ...(review.verdict === 'blocking' ? [`the checker found a blocking problem (${review.findings.filter(f => f.status === 'FAIL').map(f => f.id).join(', ')})`] : []),
    ...(review.verdict === 'missing' ? [review.findings.length ? `the checker's read is missing for ${review.findings.filter(f => f.status !== 'PASS').map(f => f.id).join(', ')}` : 'no checker read the change'] : []),
    ...(moved ? [`${moved.branch} moved ${moved.commits == null ? 'on' : `${moved.commits} commit${moved.commits === 1 ? '' : 's'}`} since this job was staged from ${moved.from.slice(0, 7)}, and CI ran on the job's commit built on that older commit`] : []),
  ];
  const headline = ready ? `Ready for your review: CI green on the CI Mac${head ? ` for ${head.slice(0, 10)}` : ''} and the checker passed every required line.` : `Offered as a draft, not ready: ${why.join('; ')}.`;
  return { head, writers, ci, review, spend, ready, headline, models, ...(moved ? { moved } : {}) };
}

/** The summary as text: the thread shows it, and the same text goes into the pull request body (and so the draft dialog). */
export function candidateSummaryText(s: CandidateSummary): string {
  const name = (p: string, m: string) => `${m} (${p})`;
  return [
    s.headline,
    `Head ${s.head ?? 'not pushed'}.`,
    `Writer: ${s.writers.length ? s.writers.map(w => `${name(w.provider, w.model)}${w.replaced ? ', replacing the planned seat' : ''} for "${w.task.slice(0, 80)}"`).join('; ') : 'none recorded'}.`,
    `CI on the CI Mac${s.ci.runId ? ` (run ${s.ci.runId})` : ''}: ${s.ci.verdict === 'not run' ? s.ci.line : `${s.ci.verdict}; ${s.ci.line}`}.`,
    ...(s.models?.length ? [`Models: ${modelOutcomeLine(s.models)}.`] : []),
    `Checker: ${s.review.verdict}${s.review.findings.length ? `; ${s.review.findings.map(f => `${f.id} ${f.status}: ${f.detail.slice(0, 160)}`).join(' | ')}` : ''}.`,
    ...(s.moved ? [`Target: ${s.moved.branch} at ${s.moved.tip.slice(0, 10)}, ${s.moved.commits == null ? 'moved' : `${s.moved.commits} commit${s.moved.commits === 1 ? '' : 's'}`} past ${s.moved.from.slice(0, 10)}, the commit this job was staged from. CI ran on the older commit.`] : []),
    `Spend: ${s.spend.line} (${s.spend.basis}).`,
  ].join('\n');
}
