// v6.8.8.4 session 5, Gate G5: one summary of the candidate. The same commit and CI receipt with a passing, a blocking and a
// missing review; the summary names the head, the writer that ran, CI coverage and the spend with its basis; draftPrOffer
// reads the checker (a blocking or missing review is still offered, with its caveat); the real publisher puts the summary in
// the pull request body (and so the native dialog's body), drops "Model/cost: Unknown" and refuses a summary for another head.
// Production functions and the real publisher on a stand-in GitHub. $0: no provider, no network.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { rmSync } from 'node:fs';
import { join } from 'node:path';
import { role } from '../support/fixtures';
import { proves, provesAsync, finishEvidenceSuite } from '../support/evidence';
import { ensureJobsLoaded, setJobs, newJob, type HubJob } from '../../src/utils/hub';
import { ensureProjectsLoaded, setProjects } from '../../src/utils/projectStore';
import { newBuildRecord, draftPrOffer } from '../../src/utils/hubBuild';
import { candidateSummary, candidateSummaryText } from '../../src/utils/hubCandidate';
import { GitHubFault } from '../../scripts/github/service.mjs';
import { publisherFixture, fixtures } from '../support/publisherFixture';
import { ciReceiptFields, stageSandboxRun } from '../support/sandboxCi';
import { writeFileSync } from 'node:fs';

await ensureJobsLoaded(); await ensureProjectsLoaded(); setProjects([]); setJobs([]);
console.warn = () => {};
const SHA = 'c'.repeat(40);
const grant = { at: 1, branch: 'locai/job-x', expiresAt: Date.now() + 3600_000 };

type Verdict = 'pass' | 'fail' | 'none';
/** A CI-lane repository job on one pushed commit with the real run's receipt, and a checker's lines (AC-1, AC-2). */
function candidate(review: Verdict, over: { replaced?: boolean } = {}): HubJob {
  const j = newJob('Change the message', '', 'Say that LocAI stopped checking.', { output: 'job', jobCeilingUsd: 2 } as never);
  j.roles = [role('lead', 'claude', 'claude-sonnet-5', { kind: 'lead', canWrite: false }), role('builder', 'gpt', 'gpt-6-sol'), role('checker', 'gemini', 'gemini-3.5-flash', { canWrite: false })];
  j.codeJob = { mode: 'fix', lane: 'ci-verified', source: { kind: 'root', rootId: 'self' }, staged: { at: 1, baseFingerprint: 'f', files: 3, label: 'self' } } as never;
  j.tasks = [{ id: 't1', title: 'Change the stopped message', roleId: 'builder', status: 'done', attempts: 1, artifactExpectation: 'code-change', ...(over.replaced ? { workerOverride: { provider: 'gemini', model: 'gemini-3.5-flash', at: 5 } } : {}) } as never];
  j.totalUsd = 0.4321;
  j.build = { ...newBuildRecord(null, 'self'), grant, receipts: [{ gate: 'ci-1', at: 1, passed: true, wip: true, applied: true, scripts: ['sandbox-ci'], checksPassed: 0, checksFailed: 0, changed: 1, publication: 'pushed', sha: SHA, ci: { state: 'green', runId: 46470632142, ...ciReceiptFields() } }] };
  if (review !== 'none') {
    j.acceptanceContract = { schema: 1, goal: j.goal, generatedBy: { provider: 'gemini', model: 'm', at: 1, artifactSeen: false }, criteria: ['AC-1', 'AC-2'].map(id => ({ id, statement: id, evidenceKind: 'structural', verification: 'read the diff', required: true, mechanism: 'reviewer' })) } as never;
    j.acceptanceEvidence = [
      { criterionId: 'AC-1', status: review === 'fail' ? 'FAIL' : 'PASS', detail: review === 'fail' ? 'The message still says it checked.' : 'The message is changed.', at: 10, artifactFingerprint: 'x', boundary: 'diff' },
      { criterionId: 'AC-2', status: 'PASS', detail: 'No other file changed.', at: 11, artifactFingerprint: 'x', boundary: 'diff' },
    ] as never;
  }
  return j;
}
const READY = /^Ready for your review/, NOT_READY = /^Offered as a draft, not ready: the checker found a blocking problem \(AC-1\)/;

proves({ claim: undefined as never, id: 'v6884.s5_g5.the_same_commit_and_receipt_with_a_passing_review_is_ready_and_offered_with_no_caveat', evidence: 'production-behavior', sourceRef: 'hubCandidate.candidateSummary; hubBuild.draftPrOffer' }, () => {
  const j = candidate('pass'), s = candidateSummary(j);
  assert.deepEqual([s.ready, s.review.verdict, s.ci.verdict, s.head], [true, 'passing', 'green', SHA]);
  assert.match(s.headline, READY); assert.match(s.headline, /cccccccccc/);
  const offer = draftPrOffer(j);
  assert.equal(offer.enabled, true); assert.equal(offer.caveat, undefined, 'no caveat for a ready candidate'); assert.equal(offer.summary, s.headline);
});
proves({ claim: undefined as never, id: 'v6884.s5_g5.a_blocking_review_on_the_same_commit_is_not_ready_but_still_offered_with_its_caveat', evidence: 'production-behavior', sourceRef: 'hubCandidate.candidateSummary; hubBuild.draftPrOffer' }, () => {
  const j = candidate('fail'), s = candidateSummary(j);
  assert.deepEqual([s.ready, s.review.verdict, s.ci.verdict, s.head], [false, 'blocking', 'green', SHA], 'CI and commit are the same; only the checker differs');
  assert.match(s.headline, NOT_READY); assert.doesNotMatch(s.headline, READY);
  assert.deepEqual(s.review.findings.map(f => [f.id, f.status]), [['AC-1', 'FAIL'], ['AC-2', 'PASS']]);
  const offer = draftPrOffer(j);
  assert.equal(offer.enabled, true, 'a blocking review does not forbid the draft'); assert.equal(offer.caveat, s.headline); assert.match(offer.caveat!, NOT_READY);
  assert.match(candidateSummaryText(s), /Checker: blocking; AC-1 FAIL: The message still says it checked\. \| AC-2 PASS/);
});
proves({ claim: undefined as never, id: 'v6884.s5_g5.a_missing_review_is_missing_not_passing_and_offered_with_a_caveat', evidence: 'production-behavior', sourceRef: 'hubCandidate.reviewOf' }, () => {
  const none = candidateSummary(candidate('none'));
  assert.deepEqual([none.ready, none.review.verdict], [false, 'missing']); assert.match(none.headline, /^Offered as a draft, not ready: no checker read the change\./);
  assert.equal(draftPrOffer(candidate('none')).enabled, true); assert.match(draftPrOffer(candidate('none')).caveat!, /not ready/);
  /* one line read and passing, another never read: still missing */
  const half = candidate('pass'); half.acceptanceEvidence = half.acceptanceEvidence!.slice(0, 1);
  const s = candidateSummary(half);
  assert.deepEqual([s.ready, s.review.verdict, s.review.findings[1].status], [false, 'missing', 'NOT RUN']); assert.match(s.headline, /missing for AC-2/);
  /* CI that is not green is not offered at all, whatever the checker said */
  const red = candidate('pass'); red.build!.receipts[0].ci = { state: 'red', failed: ['ci-typecheck'] };
  assert.equal(draftPrOffer(red).enabled, false);
});
proves({ claim: undefined as never, id: 'v6884.s5_g5.the_summary_text_names_the_head_the_writer_that_ran_ci_coverage_the_checker_and_the_spend_with_its_basis', evidence: 'production-behavior', sourceRef: 'hubCandidate.candidateSummaryText' }, () => {
  const t = candidateSummaryText(candidateSummary(candidate('pass')));
  assert.match(t, new RegExp(`^Ready for your review[^\\n]*\\nHead ${SHA}\\.\\n`));
  assert.match(t, /Writer: gpt-6-sol \(gpt\) for "Change the stopped message"\./); assert.doesNotMatch(t, /replacing the planned seat/);
  assert.match(t, /CI on the CI Mac \(run 46470632142\): green; 7 passed, 2 not run: evals-package-build \(NEEDS_FULL_XCODE\), ci-quick-lane \(ESCALATED\)\./);
  assert.match(t, /Checker: passing; AC-1 PASS: The message is changed\. \| AC-2 PASS/);
  assert.match(t, /Spend: .*\$?0\.43.* \(.+; \d+ recorded calls?\)\.$/m, 'the recorded spend and its basis');
  /* a task that ran on a replacement names the replacement and says it replaced the planned seat */
  const r = candidateSummary(candidate('pass', { replaced: true }));
  assert.deepEqual(r.writers.map(w => [w.provider, w.model, w.replaced]), [['gemini', 'gemini-3.5-flash', true]]);
  assert.match(candidateSummaryText(r), /Writer: gemini-3\.5-flash \(gemini\), replacing the planned seat for "Change the stopped message"\./); assert.doesNotMatch(candidateSummaryText(r), /gpt-6-sol/);
  /* no commit pushed: the head says so, never a made-up sha */
  const unpushed = candidate('pass'); unpushed.build!.receipts = [];
  assert.match(candidateSummaryText(candidateSummary(unpushed)), /\nHead not pushed\.\n/);
});

/* ── the real publisher: the summary is the body ───────────────────────────────────────────────────────────────────── */
try {
  await provesAsync({ claim: undefined as never, id: 'v6884.s5_g5.preview_pr_puts_the_summary_in_the_body_which_is_the_dialogs_scope_and_drops_model_cost_unknown', evidence: ['production-behavior', 'wire-request'], sourceRef: 'publisher.previewPR / approvePR native scope body' }, async () => {
    const f = publisherFixture({ repository: true });
    await f.auth({ issue: null }); writeFileSync(join(f.ws.repo, 'index.js'), 'console.log("ci");\n');
    const head = (await f.call({ action: 'checkpoint', gate: 'ci-1', wip: true })).sha as string;
    stageSandboxRun(f, { id: 5, sha: head });
    const summary = candidateSummaryText(candidateSummary({ ...candidate('fail'), build: { ...candidate('fail').build!, receipts: [{ ...candidate('fail').build!.receipts[0], sha: head }] } }));
    const p = await f.call({ action: 'preview-pr', target: 'baseline', title: 'AI-authored fixture proposal', summary });
    assert.ok(p.body.includes(summary), 'the page\'s summary is in the body, whole');
    assert.match(p.body, /Offered as a draft, not ready: the checker found a blocking problem \(AC-1\)/);
    assert.doesNotMatch(p.body, /Model\/cost: Unknown/); assert.equal(/closes?\b/i.test(p.body), false);
    assert.match(p.body, /7 passed, 2 not run/, 'the publisher\'s own CI lane line is still there');
    /* The native dialog is shown by approvePR from the stored preview (`body: p.body`, publisher.mjs; skipped in fixture mode),
       so the body here is the dialog's scope. Approving opens the draft with that same body. */
    const sent = await f.call({ action: 'approve-pr', previewId: p.previewId, ownerApproved: true });
    assert.equal(sent.status, 'STOP FOR OWNER SMOKE'); assert.ok(f.writes.includes('POST /pulls'));
    /* without a summary the body does not claim an unknown model or cost either */
    const q = await f.call({ action: 'preview-pr', target: 'baseline', title: 'AI-authored fixture proposal' });
    assert.doesNotMatch(q.body, /Model\/cost: Unknown/);
  });
  await provesAsync({ claim: undefined as never, id: 'v6884.s5_g5.a_summary_for_another_head_or_an_unbounded_or_closing_one_is_refused', evidence: ['production-behavior', 'wire-request'], sourceRef: 'publisher.previewPR SUMMARY_NOT_THIS_HEAD' }, async () => {
    const f = publisherFixture({ repository: true });
    await f.auth({ issue: null }); writeFileSync(join(f.ws.repo, 'index.js'), 'console.log("ci");\n');
    const head = (await f.call({ action: 'checkpoint', gate: 'ci-1', wip: true })).sha as string;
    stageSandboxRun(f, { id: 5, sha: head });
    const title = 'AI-authored fixture proposal', pv = (summary: string) => f.call({ action: 'preview-pr', target: 'baseline', title, summary });
    const code = (reason: string) => (e: unknown) => e instanceof GitHubFault && e.reason === reason;
    await assert.rejects(() => pv(`Ready.\nHead ${'1'.repeat(40)}.\n`), code('SUMMARY_NOT_THIS_HEAD'));
    await assert.rejects(() => pv('Ready.\nno head named\n'), code('SUMMARY_NOT_THIS_HEAD'));
    await assert.rejects(() => pv(`Head ${head}`), code('SUMMARY_NOT_THIS_HEAD'), 'the exact "Head <sha>." sentence is required');
    await assert.rejects(() => pv(`Head ${head}.\n${'x'.repeat(6000)}`), (e: unknown) => e instanceof GitHubFault, 'over 6000 characters');
    await assert.rejects(() => pv(`Head ${head}.\nCloses #27`), (e: unknown) => e instanceof GitHubFault, 'a closing word');
    await assert.rejects(() => pv('   '), (e: unknown) => e instanceof GitHubFault, 'blank');
    assert.equal((await pv(`Head ${head}.\nfine`)).head, head, 'the right head is accepted');
  });
} finally { for (const d of fixtures) rmSync(d, { recursive: true, force: true }); }
finishEvidenceSuite('v6.8.8.4 session 5 G5: one summary of the candidate (passing, blocking and missing review; the publisher body; SUMMARY_NOT_THIS_HEAD)');
