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
import { carriedLine } from './hubCarryOnto';
import type { HubJob } from './hub';
import { ciCoverage, ciCoverageLine, ciVerdict, writerThatRan, jobModelOutcomes, modelOutcomeLine, type CiRun, type CiVerdict, type ModelOutcome } from './hubCiLane';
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
  /** v6.8.8.5 session 4 (Gate T): who checked the change, the one statement (checkedStatement). */
  checked?: string;
  /** Gate F2: the earlier job whose change this one carries. */
  carried?: string;
}

const BASIS: Record<string, string> = { 'provider-actual': "the providers' own billed amounts", derived: 'derived from token counts and list prices', partial: 'partly unknown: at least one call has no settled price', legacy: 'from older records, partly unknown', 'not-started': 'nothing was spent' };

/** The latest result of each required line the checker reads (mechanism `reviewer`). */
function reviewOf(job: HubJob): CandidateSummary['review'] {
  const lines = (job.acceptanceContract?.criteria ?? []).filter(c => c.mechanism === 'reviewer' && c.required !== false);
  if (!lines.length) return { verdict: 'missing', findings: [] };
  const latest = new Map<string, { status: string; detail: string; at: number }>();
  /* v6.8.8.5 session 4 (Gate T): on a repository job only a verdict given for the change's CURRENT revision and diff counts
     (the screen showed seven passes the record could not bind to the revision being accepted). */
  for (const r of verdictsForCurrentChange(job)) { const p = latest.get(r.criterionId); if (!p || r.at >= p.at) latest.set(r.criterionId, { status: r.status, detail: r.detail, at: r.at }); }
  const findings = lines.map(c => ({ id: c.id, status: latest.get(c.id)?.status ?? 'NOT RUN', detail: (latest.get(c.id)?.detail ?? 'The checker has not read this line.').replace(/\s+/g, ' ').slice(0, 300) }));
  const verdict: ReviewVerdict = findings.some(f => f.status === 'FAIL') ? 'blocking' : findings.every(f => f.status === 'PASS') ? 'passing' : 'missing';
  return { verdict, findings };
}

/** v6.8.8.5 session 4 (Gate F1): the draft's target moved forward since the job was staged. */
export interface CandidateContext { moved?: { branch: string; from: string; tip: string; commits: number | null } }
/** Gate T: the evidence that judged the code change as it is now (its id, revision and diff fingerprint); all evidence on a job
 *  with no code change. */
export function verdictsForCurrentChange(job: Pick<HubJob, 'acceptanceEvidence' | 'codeJob'>): NonNullable<HubJob['acceptanceEvidence']> {
  const c = job.codeJob?.change, all = job.acceptanceEvidence ?? [];
  if (!c) return all;
  /* A change with no diff fingerprint yet has no verdict that can be bound to it. */
  if (!c.diffHash) return [];
  return all.filter(r => r.artifactRevisions?.some(a => a.id === c.id && a.revision === c.revision && a.contentHash === c.diffHash));
}
/** Gate T: who checked the change, said once. The Job tab, the header, the export and the draft's summary all use it. */
export interface CheckedStatement {
  ci: { runId?: number; passed: number; failed: number; notRun: number; notApplicable: number; notApplicableNames: string[] } | null;
  reader: { provider: string; model: string; diffChars?: number; diffSentChars?: number; whole: boolean } | null;
  verdicts: { passed: number; failed: number; other: number; required: number };
  leadReadDiff: boolean | null;
  nobody: string[];
  line: string;
  short: string;
}
export function checkedStatement(job: HubJob): CheckedStatement {
  const ciReceipt = job.build?.receipts.filter(r => r.ci).at(-1);
  const cov = ciReceipt?.ci ? ciCoverage({ evidence: ciReceipt.ci.evidence as CiRun['evidence'], evidenceCode: ciReceipt.ci.evidenceCode, checks: ciReceipt.ci.checks }) : null;
  const ci = cov && cov.evidence === 'receipt' ? { ...(ciReceipt!.ci!.runId ? { runId: ciReceipt!.ci!.runId } : {}), passed: cov.passed.length, failed: cov.failed.length, notRun: cov.notRun.length, notApplicable: cov.notApplicable.length, notApplicableNames: cov.notApplicable } : null;
  const required = (job.acceptanceContract?.criteria ?? []).filter(c => c.required !== false);
  const mine = verdictsForCurrentChange(job);
  const latest = new Map<string, (typeof mine)[number]>();
  for (const r of mine) { const p = latest.get(r.criterionId); if (!p || r.at >= p.at) latest.set(r.criterionId, r); }
  const judged = required.map(c => latest.get(c.id)).filter((r): r is (typeof mine)[number] => !!r);
  const verdicts = { passed: judged.filter(r => r.status === 'PASS').length, failed: judged.filter(r => r.status === 'FAIL').length, other: judged.filter(r => r.status !== 'PASS' && r.status !== 'FAIL').length, required: required.length };
  const lastReader = [...judged].sort((a, b) => b.at - a.at).find(r => r.reader)?.reader;
  const reader = lastReader ? { provider: lastReader.provider, model: lastReader.model, ...(lastReader.diffChars != null ? { diffChars: lastReader.diffChars } : {}), ...(lastReader.diffSentChars != null ? { diffSentChars: lastReader.diffSentChars } : {}), whole: lastReader.diffChars == null || lastReader.diffSentChars == null || lastReader.diffSentChars >= lastReader.diffChars } : null;
  /* The Lead's closing review is sent the task reports and the checks, not a repository job's diff (closingReviewInputs reads
     interactive artifacts and job files only). */
  const leadReadDiff = job.closingReview ? (job.codeJob ? false : null) : null;
  const unjudged = required.filter(c => !latest.has(c.id)).map(c => c.id);
  const nobody = [
    ...(ci?.notApplicable ? [`${ci.notApplicable} CI check${ci.notApplicable === 1 ? '' : 's'} not applicable (${ci.notApplicableNames.join(', ')})`] : []),
    ...(ci?.notRun ? [`${ci.notRun} CI check${ci.notRun === 1 ? '' : 's'} not run`] : []),
    ...(!ci && job.build ? ['no CI run is recorded with its receipt'] : []),
    ...(unjudged.length ? [`${unjudged.join(', ')}: no verdict for this revision of the change`] : []),
    ...(leadReadDiff === false ? ["the Lead's closing review did not read the diff (it read the task reports)"] : []),
    ...(job.codeJob ? ['nobody has run it on your Mac'] : []),
  ];
  const chars = (n: number) => n.toLocaleString('en-US');
  const ciLine = ci ? `CI on the CI Mac${ci.runId ? ` (run ${ci.runId})` : ''}: ${ci.passed} passed, ${ci.failed} failed${ci.notRun ? `, ${ci.notRun} not run` : ''}, ${ci.notApplicable} not applicable` : job.build ? 'CI: no run recorded' : '';
  const readerLine = reader ? `${reader.model} (${reader.provider}) read ${reader.diffChars == null ? 'the change' : reader.whole ? `the whole diff (${chars(reader.diffChars)} characters)` : `${chars(reader.diffSentChars ?? 0)} of ${chars(reader.diffChars)} diff characters`}: ${verdicts.passed} of ${verdicts.required} required lines passed${verdicts.failed ? `, ${verdicts.failed} failed` : ''}${verdicts.other ? `, ${verdicts.other} not settled` : ''}` : required.length ? `No checker verdict for this revision (${verdicts.required} required lines)` : '';
  const line = [ciLine, readerLine, nobody.length ? `Not checked by anyone: ${nobody.join('; ')}` : ''].filter(Boolean).join('. ') + '.';
  const short = [ci ? `CI ${ci.passed} passed${ci.failed ? ` · ${ci.failed} failed` : ''}${ci.notApplicable ? ` · ${ci.notApplicable} not applicable` : ''}` : '', required.length ? `checker ${verdicts.passed} of ${verdicts.required}` : ''].filter(Boolean).join(' · ');
  return { ci, reader, verdicts, leadReadDiff, nobody, line, short };
}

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
  return { head, writers, ci, review, spend, ready, headline, models, ...(job.carriedFrom ? { carried: carriedLine(job.carriedFrom) } : {}), ...(moved ? { moved } : {}), ...(job.codeJob ? { checked: checkedStatement(job).line } : {}) };
}

/** The summary as text: the thread shows it, and the same text goes into the pull request body (and so the draft dialog). */
export function candidateSummaryText(s: CandidateSummary): string {
  const name = (p: string, m: string) => `${m} (${p})`;
  return [
    s.headline,
    ...(s.carried ? [s.carried] : []),
    `Head ${s.head ?? 'not pushed'}.`,
    `Writer: ${s.writers.length ? s.writers.map(w => `${name(w.provider, w.model)}${w.replaced ? ', replacing the planned seat' : ''} for "${w.task.slice(0, 80)}"`).join('; ') : 'none recorded'}.`,
    `CI on the CI Mac${s.ci.runId ? ` (run ${s.ci.runId})` : ''}: ${s.ci.verdict === 'not run' ? s.ci.line : `${s.ci.verdict}; ${s.ci.line}`}.`,
    ...(s.models?.length ? [`Models: ${modelOutcomeLine(s.models)}.`] : []),
    `Checker: ${s.review.verdict}${s.review.findings.length ? `; ${s.review.findings.map(f => `${f.id} ${f.status}: ${f.detail.slice(0, 160)}`).join(' | ')}` : ''}.`,
    ...(s.checked ? [`Who checked it: ${s.checked}`] : []),
    ...(s.moved ? [`Target: ${s.moved.branch} at ${s.moved.tip.slice(0, 10)}, ${s.moved.commits == null ? 'moved' : `${s.moved.commits} commit${s.moved.commits === 1 ? '' : 's'}`} past ${s.moved.from.slice(0, 10)}, the commit this job was staged from. CI ran on the older commit.`] : []),
    `Spend: ${s.spend.line} (${s.spend.basis}).`,
  ].join('\n');
}
