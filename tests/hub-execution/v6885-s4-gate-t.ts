// v6.8.8.5 session 4, Gate T: who checked the change, said once.
// Cause (Ty's export, job_mx7mlc44_6mv6, Integrate gemini-4-neon): the checker's 14 verdicts (c1-c7 twice) were stored with
// artifactRevisions [] because they were stamped from the interactive artifacts only, never the code change cc_mx7n5z4r_fdju. So readiness,
// Accept and the export said "c1: NOT EXERCISED" while the Job tab (which took the latest verdict whatever its revision) said seven passes,
// and the header said "15 of 15 passed" (the repair task's 8 results restated the verdicts, then the 7 verdicts again).
// Fixture tests/hub-execution/fixtures/v6885-gate-t-neon.json is that export, trimmed. Proves the old record shape reads as missing everywhere,
// the new shape reads as passing, a verdict for another revision or diff does not count, standingChecks counts each check once, the panel's
// label and crew line, the export's checkedBy, and (the publisher) the draft's "Publications" list on the CI lane. $0: no provider, no network.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { proves, provesAsync, finishEvidenceSuite } from '../support/evidence';
import { ensureJobsLoaded, getJobs, setJobs, newJob, jobReviewRecords, type HubJob } from '../../src/utils/hub';
import { ensureProjectsLoaded, setProjects } from '../../src/utils/projectStore';
import { newBuildRecord } from '../../src/utils/hubBuild';
import { artifactReviewReadiness } from '../../src/utils/hubLifecycle';
import { candidateSummary, candidateSummaryText, checkedStatement, verdictsForCurrentChange } from '../../src/utils/hubCandidate';
import { hubCommands } from '../../src/utils/hubCommands';
import { ATTACH_LIMITS, attachProblem } from '../../src/utils/hubJobFiles';
import { role } from '../support/fixtures';
import { standingChecks, jobPanel } from '../../src/utils/hubNextStep';
import { exportHubDiagnostics } from '../../src/utils/hubDiagnostics';
import { publisherFixture, fixtures } from '../support/publisherFixture';
import { ciReceiptFields, stageSandboxRun, type ProbeResult } from '../support/sandboxCi';
import { rmSync } from 'node:fs';

await ensureJobsLoaded(); await ensureProjectsLoaded(); setProjects([]); setJobs([]);
console.warn = () => {};
const E = 'production-behavior' as const;
const FX = JSON.parse(readFileSync(resolve('tests/hub-execution/fixtures/v6885-gate-t-neon.json'), 'utf8')) as any;
const CHANGE_ID = 'cc_mx7n5z4r_fdju', REV = 18, DIFF = '379ce2eb', RUN = 47250958988;
const PASSED = ['ci-typecheck', 'ci-build', 'ci-preflight', 'kit-self-check', 'native-apps-build', 'browser-sim-mac', 'ci-swift-tests', 'ci-model-integration', 'ci-quick-lane', 'design-lint'];
const NOT_APPLICABLE: Array<[string, string]> = [['evals-package-build', 'NEEDS_FULL_XCODE'], ['ci-native-bargein', 'NATIVE_UNCHANGED'], ['ci-native-ambient', 'NATIVE_UNCHANGED'], ['ci-native-voice-input', 'NATIVE_UNCHANGED'], ['ci-native-shortcuts', 'NATIVE_UNCHANGED']];
const CI_ROWS: ProbeResult[] = [
  ...PASSED.map(id => ({ id, status: 'pass' as const, code: 'OK', durationMs: 1 })),
  ...NOT_APPLICABLE.map(([id, code]) => ({ id, status: 'not-applicable' as const, code, durationMs: 1 })),
];
const READER = { provider: 'gemini', model: 'gemini-3.8-flash', contentChars: 90000, diffChars: 41843, diffSentChars: 41843 };

type Shape = 'old' | 'new';
/** Ty's job as the export holds it. 'old': the verdicts as stored (artifactRevisions []). 'new': the same verdicts stamped for the change. */
function neon(shape: Shape, over: { closing?: boolean; stamp?: { id?: string; revision?: number; contentHash?: string } } = {}): HubJob {
  const j = newJob('Integrate gemini-4-neon', '', 'Integrate gemini-4-neon into LocAI.', { output: 'job', jobCeilingUsd: 7 } as never);
  j.id = 'job_mx7mlc44_6mv6'; j.roles = FX.roles;
  j.tasks = FX.tasks;
  j.acceptanceContract = { schema: 1, goal: j.goal, generatedBy: FX.generatedBy, criteria: FX.criteria } as never;
  const stamp = { id: CHANGE_ID, revision: REV, contentHash: DIFF, ...over.stamp };
  /* the first batch (revision 17's, all FAIL for c2, c3, c6, c7) is on the record too: only the last batch judged this diff */
  j.acceptanceEvidence = FX.evidence.map((e: any) => shape === 'old' ? e : { ...e, artifactRevisions: e.artifactFingerprint === DIFF ? [stamp] : [{ id: CHANGE_ID, revision: 17, contentHash: 'fd2e6acc' }], ...(e.artifactFingerprint === DIFF ? { reader: READER } : {}) });
  j.codeJob = { mode: 'fix', lane: 'ci-verified', source: { kind: 'root', rootId: 'self' }, staged: { at: 1, baseFingerprint: 'f', files: 3, label: 'self' }, change: { ...FX.change, diffText: 'x'.repeat(FX.change.diffChars) } } as never;
  j.build = { ...newBuildRecord(null, 'self'), grant: { at: 1, branch: 'claude/trusting-bardeen-2ywdhk', expiresAt: 9e12 }, receipts: [{ gate: 'ci-1', at: 1, passed: true, wip: true, applied: true, scripts: ['sandbox-ci'], checksPassed: 0, checksFailed: 0, changed: 16, publication: 'pushed', sha: FX.ci.sha + 'a'.repeat(30), ci: { state: 'green', runId: RUN, ...ciReceiptFields(CI_ROWS) } }] } as never;
  if (over.closing) j.closingReview = { outcome: 'achieved', summary: 'The change is complete.', defects: [], checks: [], at: FX.finalReview.requestedAt } as never;
  return j;
}
const codeView = (j: HubJob) => jobReviewRecords(j).find(r => r.kind === 'code-change')! as never;
const notExercised = (reasons: string[]) => reasons.filter(r => /NOT EXERCISED/.test(r));

/* ── a. the old record shape: screen and record agree it is missing ───────────────────────────────────── */
proves({ claim: undefined as never, id: 'v6885.s4.t.a_verdicts_stored_with_no_revision_are_missing_on_readiness_the_summary_and_the_statement', evidence: E, sourceRef: 'artifactReviewReadiness; hubCandidate.reviewOf / checkedStatement' }, () => {
  const j = neon('old');
  assert.ok(j.acceptanceEvidence!.every(e => (e.artifactRevisions ?? []).length === 0), 'the fixture is the stored shape: no revisions');
  const r = artifactReviewReadiness(j, codeView(j));
  assert.equal(r.ready, false);
  assert.deepEqual(notExercised(r.reasons).map(x => x.slice(0, 2)), ['c1', 'c2', 'c3', 'c4', 'c5', 'c6', 'c7'], 'readiness says what the export said');
  assert.match(r.reasons[0], /No independent evidence for this artifact revision/);
  const s = candidateSummary(j);
  assert.equal(s.review.verdict, 'missing', 'the Job tab no longer says seven passes the record cannot bind to the revision');
  assert.ok(s.review.findings.every(f => f.status === 'NOT RUN'));
  assert.equal(s.ready, false);
  const c = checkedStatement(j);
  assert.match(c.line, /No checker verdict for this revision \(7 required lines\)/);
  assert.equal(c.reader, null);
  assert.deepEqual(c.verdicts, { passed: 0, failed: 0, other: 0, required: 7 });
  const nobody = c.nobody.find(x => /no verdict for this revision of the change/.test(x))!;
  assert.ok(nobody.startsWith('c1, c2, c3, c4, c5, c6, c7:'), nobody);
  assert.deepEqual(verdictsForCurrentChange(j), []);
});

/* ── b. the new record shape ───────────────────────────────────────────────────────────────────────── */
proves({ claim: undefined as never, id: 'v6885.s4.t.b_verdicts_stamped_for_the_change_pass_readiness_the_summary_and_say_who_checked', evidence: E, sourceRef: 'artifactReviewReadiness; hubCandidate.checkedStatement / candidateSummaryText' }, () => {
  const j = neon('new', { closing: true });
  const r = artifactReviewReadiness(j, codeView(j));
  assert.deepEqual(notExercised(r.reasons), [], `no NOT EXERCISED left: ${r.reasons.join(' | ')}`);
  const s = candidateSummary(j);
  assert.equal(s.review.verdict, 'passing'); assert.deepEqual(s.review.findings.map(f => f.status), Array(7).fill('PASS'));
  const c = checkedStatement(j);
  assert.deepEqual(c.verdicts, { passed: 7, failed: 0, other: 0, required: 7 });
  assert.equal(c.ci?.runId, RUN); assert.deepEqual([c.ci!.passed, c.ci!.failed, c.ci!.notRun, c.ci!.notApplicable], [10, 0, 0, 5]);
  assert.deepEqual(c.reader, { provider: 'gemini', model: 'gemini-3.8-flash', diffChars: 41843, diffSentChars: 41843, whole: true });
  assert.ok(c.line.includes(`CI on the CI Mac (run ${RUN}): 10 passed, 0 failed, 5 not applicable`), c.line);
  assert.ok(c.line.includes('gemini-3.8-flash (gemini) read the whole diff (41,843 characters): 7 of 7 required lines passed'), c.line);
  const notChecked = c.line.slice(c.line.indexOf('Not checked by anyone:'));
  assert.ok(notChecked.startsWith('Not checked by anyone:'));
  for (const [id, code] of NOT_APPLICABLE) assert.ok(notChecked.includes(`${id} (${code})`), `${id} is listed: ${notChecked}`);
  assert.ok(notChecked.includes('5 CI checks not applicable'));
  assert.ok(notChecked.includes("the Lead's closing review did not read the diff"));
  assert.ok(notChecked.includes('nobody has run it on your Mac'));
  assert.equal(c.leadReadDiff, false);
  assert.equal(c.nobody.some(x => /no verdict/.test(x)), false);
  /* the draft's text carries the same sentence */
  assert.equal(s.checked, c.line);
  assert.ok(candidateSummaryText(s).split('\n').includes(`Who checked it: ${c.line}`));
  /* without a closing review the Lead is not said to have skipped the diff */
  const noClose = checkedStatement(neon('new'));
  assert.equal(noClose.leadReadDiff, null); assert.equal(noClose.nobody.some(x => /closing review/.test(x)), false);
  assert.ok(noClose.nobody.includes('nobody has run it on your Mac'));
});

/* ── c. a verdict for another revision or diff does not count ──────────────────────────────────────────── */
proves({ claim: undefined as never, id: 'v6885.s4.t.c_a_verdict_for_revision_17_or_another_diff_does_not_count_for_revision_18', evidence: E, sourceRef: 'hubCandidate.verdictsForCurrentChange' }, () => {
  for (const stamp of [{ revision: 17 }, { contentHash: 'fd2e6acc' }, { id: 'cc_other_0000' }, { contentHash: undefined as unknown as string }]) {
    const j = neon('new', { stamp });
    const r = artifactReviewReadiness(j, codeView(j));
    assert.equal(notExercised(r.reasons).length, 7, `${JSON.stringify(stamp)}: still NOT EXERCISED for the seven lines`);
    assert.equal(candidateSummary(j).review.verdict, 'missing', JSON.stringify(stamp));
    assert.match(checkedStatement(j).line, /No checker verdict for this revision/);
    assert.deepEqual(verdictsForCurrentChange(j), []);
  }
  /* the revision-17 batch (stamped 17, with FAILs) is on the record in the good shape and is not read as 18's */
  const good = neon('new');
  assert.equal(good.acceptanceEvidence!.filter(e => e.artifactRevisions?.[0]?.revision === 17).length, 7);
  assert.equal(verdictsForCurrentChange(good).length, 7); assert.ok(verdictsForCurrentChange(good).every(e => e.artifactRevisions![0].revision === REV));
  assert.equal(candidateSummary(good).review.verdict, 'passing', 'the earlier FAILs do not make revision 18 blocking');
  /* a job with no code change reads all its evidence as before */
  const plain = { acceptanceEvidence: good.acceptanceEvidence, codeJob: undefined } as Pick<HubJob, 'acceptanceEvidence' | 'codeJob'>;
  assert.equal(verdictsForCurrentChange(plain).length, 14);
});

/* ── d. no double count; the panel says it as the draft does ───────────────────────────────────────────── */
proves({ claim: undefined as never, id: 'v6885.s4.t.d_standing_checks_count_the_ci_script_and_seven_verdicts_not_fifteen_and_the_panel_says_what_the_draft_says', evidence: E, sourceRef: 'hubNextStep.standingChecks / jobPanel' }, () => {
  for (const shape of ['old', 'new'] as const) {
    const j = neon(shape, { closing: true });
    assert.equal(j.tasks.filter(t => (t as any).checkResults?.length === 8).length, 2, 'the plan task and its repair both carry 8 results (1 CI + c1-c7 restated)');
    assert.deepEqual(standingChecks(j), { passed: 8, total: 8 }, shape);
  }
  /* an acceptance result that FAILED on a task is still not counted twice: the latest verdict stands for it */
  const failing = neon('new'); failing.tasks = failing.tasks.map(t => t.repairOfTaskId ? { ...t, checkResults: [...t.checkResults!, { kind: 'script', passed: false, target: 'x', detail: 'x' }] } : t) as never;
  assert.deepEqual(standingChecks(failing), { passed: 8, total: 9 }, 'a non-acceptance check still counts');
  const j = neon('new', { closing: true });
  const panel = jobPanel(j, []), c = checkedStatement(j);
  assert.equal(panel.checks.label, c.short);
  assert.ok(panel.checks.label.includes('10 passed') && panel.checks.label.includes('5 not applicable') && panel.checks.label.includes('checker 7 of 7'), panel.checks.label);
  assert.equal(panel.checks.label, 'CI 10 passed · 5 not applicable · checker 7 of 7');
  assert.ok(panel.crewLine.endsWith('; CI 10 passed · 5 not applicable · checker 7 of 7 · gemini-3.8-flash read the whole diff'), panel.crewLine);
  assert.doesNotMatch(panel.checks.label, /of 15|15 passed/);
  /* the same job with the old records: no checker claimed */
  const old = jobPanel(neon('old'), []);
  assert.equal(old.checks.label, 'CI 10 passed · 5 not applicable · checker 0 of 7');
  assert.doesNotMatch(old.crewLine, /read the whole diff/);
  /* a job that is not a repository job keeps "n of m passed" */
  const plain = newJob('Plain', '', 'g', { output: 'job' } as never); plain.roles = FX.roles;
  assert.equal(jobPanel(plain, []).checks.label, 'No checks yet');
});

/* ── e. the stamp: the code change is among the records a verdict is bound to ───────────────────────────── */
proves({ claim: undefined as never, id: 'v6885.s4.t.e_the_review_records_name_the_code_change_with_its_diff_fingerprint_and_a_stamp_from_them_is_accepted', evidence: E, sourceRef: 'hub.jobReviewRecords' }, () => {
  const j = neon('old');
  const rec = jobReviewRecords(j).filter(r => r.kind === 'code-change');
  assert.equal(rec.length, 1); assert.equal(rec[0].id, CHANGE_ID); assert.equal(rec[0].revision, REV); assert.equal(rec[0].contentHash, DIFF); assert.equal(rec[0].contentHash, j.codeJob!.change!.diffHash);
  /* the engine stamps exactly this mapping (runTaskChecks): evidence stamped so is read as judging the change */
  const artifactRevisions = jobReviewRecords(j).map(r => ({ id: r.id, revision: r.revision, contentHash: r.contentHash }));
  j.acceptanceEvidence = j.acceptanceEvidence!.filter(e => e.artifactFingerprint === DIFF).map(e => ({ ...e, artifactRevisions, reader: READER }));
  assert.equal(verdictsForCurrentChange(j).length, 7);
  assert.equal(candidateSummary(j).review.verdict, 'passing');
  assert.deepEqual(notExercised(artifactReviewReadiness(j, codeView(j)).reasons), []);
  /* a change with no diff hash has none to bind to */
  const bare = neon('old'); delete (bare.codeJob!.change as any).diffHash;
  assert.equal(jobReviewRecords(bare).find(r => r.kind === 'code-change')!.contentHash, undefined);
});

/* ── the export carries the statement ───────────────────────────────────────────────────────────────────── */
proves({ claim: undefined as never, id: 'v6885.s4.t.f_the_diagnostics_export_carries_checkedBy_on_a_code_job_only', evidence: E, sourceRef: 'hubDiagnostics.exportHubDiagnostics' }, () => {
  const j = neon('new', { closing: true });
  setJobs([j]);
  const out = JSON.parse(exportHubDiagnostics(j.id)) as any;
  assert.deepEqual(out.job.checkedBy, JSON.parse(JSON.stringify(checkedStatement(j))));
  assert.equal(out.job.checkedBy.verdicts.passed, 7);
  const plain = newJob('Plain', '', 'g', { output: 'job' } as never); setJobs([plain]);
  assert.equal('checkedBy' in (JSON.parse(exportHubDiagnostics(plain.id)) as any).job, false);
  setJobs([]);
});

/* ── audit H14: a file that does not fit stops the start, it is not dropped in silence ─────────────────────────────────── */
proves({ claim: undefined as never, id: 'v6885.s4.t.h_three_files_one_over_the_size_limit_is_refused_by_name_and_no_job_is_created', evidence: E, sourceRef: 'hubCommands.start → mergeWithinLimits' }, () => {
  const cmd = hubCommands({} as never);
  const crew = [role('lead', 'kimi', 'kimi-k3', { kind: 'lead', name: 'Lead', canWrite: false }), role('writer', 'kimi', 'kimi-k2.6', { name: 'Writer' })];
  const settings = { output: 'job', maxParallel: 1, jobCeilingUsd: 0, reviewPolicy: 'off', reviewGate: false, compactAtEnd: false, maxRepairs: 0, allowUnknownSpend: true } as never;
  const small = (name: string) => ({ name, text: 'ok', bytes: 2 });
  const big = { name: 'huge.txt', text: 'x', bytes: ATTACH_LIMITS.textBytes + 1 };
  const before = getJobs().length;
  const r = cmd.start({ ask: 'Write a note from the files.', roles: crew, settings, files: [small('a.txt'), big, small('b.txt')] });
  assert.equal(r.ok, false); assert.equal(r.jobId, undefined);
  assert.equal(getJobs().length, before, 'no job was created');
  assert.match(r.reason!, /^Not started: 1 of 3 attached files cannot be attached \(/); assert.match(r.reason!, /huge\.txt is /); assert.match(r.reason!, /Nothing was spent\.$/);
  assert.equal(attachProblem(big.name, big.bytes) !== null, true);
  /* all three within the limits starts */
  const ok = cmd.start({ ask: 'Write a note from the files.', roles: crew, settings, files: [small('a.txt'), small('c.txt'), small('b.txt')] });
  assert.equal(ok.ok, true); assert.equal(getJobs().length, before + 1);
  /* every file over the limit keeps its own refusal */
  assert.equal(cmd.start({ ask: 'Write a note.', roles: crew, settings, files: [big] }).ok, false); assert.equal(getJobs().length, before + 1);
});

/* ── the publisher: the draft's "Publications" list on the CI lane ──────────────────────────────────────── */
try {
  await provesAsync({ claim: undefined as never, id: 'v6885.s4.t.g_the_draft_says_the_head_was_checked_by_the_green_run_and_an_earlier_push_was_superseded', evidence: ['production-behavior', 'wire-request'], sourceRef: 'publisher.previewPR publicationLine' }, async () => {
    const f = publisherFixture({ repository: true });
    await f.auth({ issue: null });
    writeFileSync(join(f.ws.repo, 'index.js'), 'console.log("one");\n');
    const first = (await f.call({ action: 'checkpoint', gate: 'ci-1', wip: true })).sha as string;
    writeFileSync(join(f.ws.repo, 'index.js'), 'console.log("two");\n');
    const head = (await f.call({ action: 'checkpoint', gate: 'ci-2', wip: true })).sha as string;
    assert.notEqual(first, head);
    stageSandboxRun(f, { id: 47250958988, sha: head });
    const p = await f.call({ action: 'preview-pr', target: 'baseline', title: 'AI-authored fixture proposal' });
    const lines = (p.body as string).split('\n').filter((l: string) => /^- ci-\d: /.test(l));
    assert.deepEqual(lines, [
      `- ci-1: ${first}; pushed before its CI run; superseded by a later push`,
      `- ci-2: ${head}; pushed before its CI run, then checked: sandbox CI run 47250958988 green for this commit`,
    ]);
    assert.doesNotMatch(p.body, /WIP \/ INCOMPLETE; receipt Unknown/);
  });
} finally { for (const d of fixtures) rmSync(d, { recursive: true, force: true }); }

finishEvidenceSuite();
