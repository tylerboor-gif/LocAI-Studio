// v6.8.8.5 session 2, Gate B (B1 to B3): several models in one Hub job.
// Cause (Ty, 12-02): New models could pick several models, but each went to its own job (the batch path), so each paid for its own plan, its own
// reads and its own CI run. Now one job wires in all of them: one file with a section per model, one grant, one branch, one CI run per push, one draft,
// and each model its own outcome (its own request-shape test, required by name on CI: "ci-model-integration:<model>").
// Unit level, $0: no provider, no network (the GitHub transport is a stub where a CI read is needed). The two-model job at real size is
// tests/hub-execution/v6885-gate-l-rehearsal.ts (B6).
// Proves: integrationJob([A, B]); integrationTargets (a saved single object and a list); requiredChecksFor; requiredPassed / modelResultIn (the page's and
// publisher.mjs's, which agree); modelOutcomes / jobModelOutcomes; ciFailures (the failing model first, NO_REQUEST_SHAPE_TEST) and ciVerifyCodeChange's
// reading of it; candidateSummary (not ready while a model is open, "Models:" in its text); ciRepairEvidence scoped to the open model; earlierTaskNotes
// and pathsRead; estimateByModel and modelOfTask; recordProvenMessage / provenMessage / provenOnThisBuild; leadSheet on a repository job. The probe's
// per-model detail and the receipt's detailOnPass are scripts/probe/ci-model-integration.test.mjs.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { ensureJobsLoaded, setJobs, newJob, type HubJob, type HubTask } from '../../src/utils/hub';
import { newBuildRecord } from '../../src/utils/hubBuild';
import { setGitHubTransportForTests } from '../../src/utils/githubClient';
import {
  integrationTargets, requiredChecksFor, requiredPassed, requiredMissing, modelResultIn, modelOutcomes, jobModelOutcomes, modelOutcomeLine, modelLinesIn, ciFailures, ciFailureText, ciVerifyCodeChange,
  modelOfTask, estimateByModel, MODEL_INTEGRATION_CHECK, type CiCheckRow, type CiRun, type IntegrationTarget,
} from '../../src/utils/hubCiLane';
import * as publisher from '../../scripts/github/publisher.mjs';
import { candidateSummary, candidateSummaryText } from '../../src/utils/hubCandidate';
import { ciRepairEvidence, newCodeChangeRecord, type CodeChangeRecord } from '../../src/utils/hubCodeJob';
import { earlierTaskNotes, pathsRead, CARRY_NOTE_CHARS, CARRY_TOTAL_CHARS } from '../../src/utils/hubCarry';
import { integrationJob, recordProvenMessage, provenMessage, provenOnThisBuild, hasProvenMessage, stageSentence, __resetIntakeForTests } from '../../src/utils/modelIntake';
import { leadSheet } from '../../src/utils/hubCapabilitySheet';
import { briefLines, makeBrief } from '../../src/utils/hubBrief';
import { newDefaultPosture } from '../../src/utils/spendPosture';
import { unifiedDiff } from '../../scripts/heal/manifest.mjs';
import { role } from '../support/fixtures';
import { proves, provesAsync, finishEvidenceSuite } from '../support/evidence';

await ensureJobsLoaded(); setJobs([]);
const claim = undefined as never;
const ID = (s: string) => `v6885.b.${s}`;
console.warn = () => {};

// Gate N: A is the permanent unwired fixture (on no roster, no record), not the real gemini-4-neon, which the Hub's job integrated: the real Neon has zero gaps now.
const A: IntegrationTarget = { provider: 'gemini', model: 'gemini-4-unwired-fixture' }, B: IntegrationTarget = { provider: 'gemini', model: 'gemini-9.9-xenon-fixture' }, C: IntegrationTarget = { provider: 'openai', model: 'gpt-6.1-terra' };
const SHA = 'a1b2c3d4e5f60718293a4b5c6d7e8f9012345678';
const TEST_A = 'tests/provider-wire/gemini-neon-request-shape.ts', TEST_B = 'tests/provider-wire/gemini-xenon-request-shape.ts';
const row = (id: string, result: CiCheckRow['result'], code = 'OK', detail?: Record<string, string>): CiCheckRow => ({ id, result, code, ...(detail ? { detail } : {}) });
/** The ci-model-integration row as the probe returns it: each model's id and result, then the failing files. */
const integrationRow = (results: Array<[string, 'passed' | 'failed' | 'missing']>, extra: Record<string, string> = {}, over: Partial<CiCheckRow> = {}): CiCheckRow => {
  const detail: Record<string, string> = {};
  results.forEach(([m], i) => { detail[`model${i + 1}`] = m; });
  results.forEach(([, r], i) => { detail[`model${i + 1}Result`] = r; });
  const bad = results.some(([, r]) => r !== 'passed');
  return { id: MODEL_INTEGRATION_CHECK, result: bad ? 'failed' : 'passed', code: bad ? 'INTEGRATION_TESTS_FAILED' : 'OK', detail: { ...detail, ...extra }, ...over };
};
const BASE_ROWS = [row('ci-typecheck', 'passed'), row('ci-build', 'passed'), row('ci-preflight', 'passed')];
const REQUIRED_AB = [...requiredChecksFor({ build: { integrates: [A, B] } })];
const run = (checks: CiCheckRow[], over: Partial<CiRun> = {}): CiRun => ({ state: 'green', sha: SHA, runId: 47001234567, url: 'https://github.com/o/r/actions/runs/47001234567', evidence: 'receipt', checks, required: REQUIRED_AB, ...over });
const A_PASSED_B_FAILED = integrationRow([[A.model, 'passed'], [B.model, 'failed']], { file1: TEST_B, file1Assertion: `expected 'gemini-9.9-xenon-fixture-typo' to equal 'gemini-9.9-xenon-fixture'`, file1LastLine: 'AssertionError' });

/* ── B1 · one job, one file, a section a model ─────────────────────────────────────────────────────────────────────────────── */
proves({ claim, id: ID('b1.integration_job_for_two_models_is_one_file_with_a_section_each_and_names_both'), evidence: 'production-behavior', sourceRef: 'modelIntake.integrationJob([a, b])' }, () => {
  const one = integrationJob(A);
  assert.equal(one.name, 'Integrate gemini-4-unwired-fixture'); assert.equal(one.files![0].name, 'wire-in-gemini-4-unwired-fixture.md', 'one model: the name and the file are as they were');
  assert.deepEqual(one.integrates, [A], 'one model is a list of one');
  assert.deepEqual(integrationJob([A]).files![0].name, 'wire-in-gemini-4-unwired-fixture.md', 'a list of one is the same job');
  const job = integrationJob([A, B]);
  assert.equal(job.name, 'Integrate 2 models: gemini-4-unwired-fixture and gemini-9.9-xenon-fixture');
  assert.equal(job.files!.length, 1, 'one file for both'); assert.equal(job.files![0].name, 'wire-in-2-models.md');
  assert.deepEqual(job.integrates, [A, B], 'the list is the job\'s models, in order');
  assert.equal(job.target, 'locai'); assert.equal(job.review, true);
  assert.ok(job.ask.includes('gemini-4-unwired-fixture') && job.ask.includes('gemini-9.9-xenon-fixture'), 'the ask lists each model');
  assert.match(job.ask, /Plan one writing task per model/); assert.match(job.ask, /wire-in-2-models\.md, one section per model/);
  const text = job.files![0].text;
  assert.equal(job.files![0].bytes, new TextEncoder().encode(text).length);
  const heads = text.split('\n').filter(l => /^## Wire in /.test(l));
  assert.equal(heads.length, 2, `one section a model; headings are demoted one level under the file's own: ${text.split('\n').filter(l => /^#+ /.test(l)).slice(0, 12)}`);
  assert.ok(heads[0].includes('gemini-4-unwired-fixture') && heads[1].includes('gemini-9.9-xenon-fixture'), 'in order');
  assert.equal(text.split('\n').filter(l => /^# /.test(l)).length, 1, 'the file has exactly one top heading');
  /* the acceptance lines: each model's own, each naming it, both completeness lines */
  const forA = job.acceptance.filter(l => l.includes('gemini-4-unwired-fixture')), forB = job.acceptance.filter(l => l.includes('gemini-9.9-xenon-fixture'));
  assert.ok(forA.length >= 3 && forB.length >= 3, `each model has acceptance lines naming it: ${forA.length}, ${forB.length}`);
  assert.equal(forA.length + forB.length, job.acceptance.length, 'every line names one model');
  assert.ok(forA.length <= 6 && forB.length <= 6, 'at most max(3, floor(12 / 2)) = 6 each');
  assert.match(forA.at(-1)!, /The completeness test \(.*\) passes for gemini-4-unwired-fixture: it has zero integration gaps\./); assert.match(forB.at(-1)!, /passes for gemini-9.9-xenon-fixture/);
  assert.equal(briefLines(makeBrief(job.ask, job.acceptance)).length, 1 + job.acceptance.length);
  /* three models: 4 each; a known model with no gaps has only its completeness line */
  const three = integrationJob([A, B, { provider: 'gemini', model: 'gemini-4-argon' }]);
  assert.equal(three.name, 'Integrate 3 models: gemini-4-unwired-fixture, gemini-9.9-xenon-fixture and gemini-4-argon');
  for (const m of ['gemini-4-unwired-fixture', 'gemini-9.9-xenon-fixture']) assert.equal(three.acceptance.filter(l => l.includes(m)).length, 4, `max(3, floor(12 / 3)) = 4 lines for ${m}`);
  assert.deepEqual(integrationJob([C, A]).acceptance.filter(l => l.includes('gpt-6.1-terra')).length, 1, 'a model with zero gaps has its completeness line only');
  assert.throws(() => integrationJob([]), /Pick at least one model/, 'no model is not a job');
});

proves({ claim, id: ID('b1.integration_targets_reads_a_saved_single_object_and_a_list'), evidence: 'production-behavior', sourceRef: 'hubCiLane.integrationTargets (HubBuildRecord.integrates before and after session 2)' }, () => {
  assert.deepEqual(integrationTargets({ integrates: [A, B] }), [A, B], 'a list');
  assert.deepEqual(integrationTargets({ integrates: A }), [A], 'a job saved before session 2 holds one object');
  assert.deepEqual(integrationTargets({}), []); assert.deepEqual(integrationTargets(null), []); assert.deepEqual(integrationTargets(undefined), []);
  assert.deepEqual(integrationTargets({ integrates: [] }), []);
  assert.deepEqual(integrationTargets({ integrates: [A, null, { provider: 'gemini' }, { model: 'x' }, B] as never }), [A, B], 'a malformed entry is skipped, not trusted');
  /* a saved job's required checks and outcomes read the same way */
  assert.deepEqual(requiredChecksFor({ build: { integrates: A } }), [...BASE_ROWS.map(r => r.id), 'ci-model-integration', 'ci-model-integration:gemini-4-unwired-fixture']);
});

/* ── B2 · each model has its own outcome ──────────────────────────────────────────────────────────────────────────────────── */
proves({ claim, id: ID('b2.required_checks_name_each_models_own_request_shape_test'), evidence: 'production-behavior', sourceRef: 'hubCiLane.requiredChecksFor' }, () => {
  assert.deepEqual(requiredChecksFor({ build: null }), ['ci-typecheck', 'ci-build', 'ci-preflight'], 'a change that integrates nothing');
  assert.deepEqual(requiredChecksFor({ build: { integrates: [A, B] } }), ['ci-typecheck', 'ci-build', 'ci-preflight', 'ci-model-integration', 'ci-model-integration:gemini-4-unwired-fixture', 'ci-model-integration:gemini-9.9-xenon-fixture'], 'the check, then one per model, in order');
  assert.deepEqual(requiredChecksFor({ build: { integrates: [A] } }).slice(3), ['ci-model-integration', 'ci-model-integration:gemini-4-unwired-fixture'], 'one model: the check and its own');
  assert.equal(requiredChecksFor({ build: { integrates: [A, B, C] } }).length, 3 + 1 + 3);
  assert.ok(requiredChecksFor({ build: { integrates: Array.from({ length: 8 }, (_, i) => ({ provider: 'gemini', model: `m-${i}` })) } }).length <= 12, 'the publisher accepts at most 12 required checks: 8 models fit (3 + 1 + 8)');
});

proves({ claim, id: ID('b2.required_passed_and_model_result_in_read_each_models_own_result_from_the_row'), evidence: 'production-behavior', sourceRef: 'hubCiLane.requiredPassed / modelResultIn' }, () => {
  /* model 1 passed, model 2 failed: the row itself failed */
  const checks = [...BASE_ROWS, A_PASSED_B_FAILED];
  assert.equal(modelResultIn(A_PASSED_B_FAILED, A.model), 'passed'); assert.equal(modelResultIn(A_PASSED_B_FAILED, B.model), 'failed');
  assert.equal(modelResultIn(A_PASSED_B_FAILED, 'gemini-4-other'), undefined, 'a model the row does not name has no result'); assert.equal(modelResultIn(undefined, A.model), undefined);
  assert.equal(modelResultIn(row('ci-model-integration', 'passed'), A.model), undefined, 'a row with no detail names no model');
  assert.equal(requiredPassed(checks, `ci-model-integration:${A.model}`), true, 'A passed although the row failed');
  assert.equal(requiredPassed(checks, `ci-model-integration:${B.model}`), false, 'B failed');
  assert.equal(requiredPassed(checks, 'ci-model-integration'), false, 'the check itself did not pass');
  assert.equal(requiredPassed(checks, 'ci-typecheck'), true); assert.equal(requiredPassed(checks, 'ci-docs'), false, 'a check the run has no row for did not pass');
  assert.equal(requiredPassed([...BASE_ROWS, integrationRow([[A.model, 'passed']])], `ci-model-integration:${B.model}`), false, 'a model the passing row does not name did not pass');
  assert.equal(requiredPassed([...BASE_ROWS, integrationRow([[A.model, 'missing']])], `ci-model-integration:${A.model}`), false, 'missing is not passed');
  /* requiredMissing is the same reading over a run's required list */
  assert.deepEqual(requiredMissing({ checks, required: REQUIRED_AB }), ['ci-model-integration', `ci-model-integration:${B.model}`]);
  assert.deepEqual(requiredMissing({ checks: [...BASE_ROWS, integrationRow([[A.model, 'passed'], [B.model, 'passed']])], required: REQUIRED_AB }), []);
  assert.deepEqual(requiredMissing({ checks: BASE_ROWS, required: undefined }), []);
});

proves({ claim, id: ID('b2.publisher_and_page_agree_on_which_required_checks_passed'), evidence: 'production-behavior', sourceRef: 'scripts/github/publisher.mjs requiredPassed / requiredMissing ↔ hubCiLane.requiredPassed / requiredMissing' }, () => {
  const rows: CiCheckRow[][] = [
    [...BASE_ROWS, A_PASSED_B_FAILED],
    [...BASE_ROWS, integrationRow([[A.model, 'passed'], [B.model, 'passed']])],
    [...BASE_ROWS, integrationRow([[A.model, 'passed']])],
    [...BASE_ROWS, integrationRow([[B.model, 'missing'], [A.model, 'passed']])],
    [...BASE_ROWS, row('ci-model-integration', 'passed')],
    [...BASE_ROWS, row('ci-model-integration', 'not run', 'STAGE_STOPPED')],
    [], BASE_ROWS,
  ];
  const ids = [...REQUIRED_AB, 'ci-model-integration:gpt-6.1-terra', 'ci-docs', 'ci-model-integration:'];
  for (const checks of rows) {
    for (const id of ids) assert.equal(publisher.requiredPassed(checks, id), requiredPassed(checks, id), `${id} on ${JSON.stringify(checks.map(c => [c.id, c.result, c.detail && Object.keys(c.detail).length]))}`);
    assert.deepEqual(publisher.requiredMissing({ checks, required: REQUIRED_AB }), requiredMissing({ checks, required: REQUIRED_AB }), 'requiredMissing agrees');
  }
  assert.deepEqual(publisher.requiredMissing({ required: REQUIRED_AB } as never), REQUIRED_AB, 'a run with no rows has every required check missing, on both');
  assert.deepEqual(publisher.requiredMissing(null as never), []);
});

proves({ claim, id: ID('b2.model_outcomes_say_wired_or_open_with_the_reason'), evidence: 'production-behavior', sourceRef: 'hubCiLane.modelOutcomes / jobModelOutcomes / modelOutcomeLine / modelLinesIn' }, () => {
  const targets = [A, B];
  const out = modelOutcomes(targets, run([...BASE_ROWS, A_PASSED_B_FAILED], { state: 'red' }));
  assert.deepEqual(out.map(o => [o.model, o.state]), [[A.model, 'wired'], [B.model, 'open']], 'A wired, B open');
  assert.equal(out[0].why, 'its request-shape test passed on CI'); assert.equal(out[1].why, 'its request-shape test failed on CI');
  assert.deepEqual(modelOutcomes(targets, run([...BASE_ROWS, integrationRow([[A.model, 'passed'], [B.model, 'passed']])])).map(o => o.state), ['wired', 'wired']);
  assert.match(modelOutcomes(targets, run([...BASE_ROWS, integrationRow([[A.model, 'passed'], [B.model, 'missing']])]))[1].why, /file does not exist on this commit/);
  assert.match(modelOutcomes(targets, run([...BASE_ROWS, integrationRow([[A.model, 'passed']])]))[1].why, /no request-shape test is registered for it on this commit \(REQUEST_SHAPE_TESTS\)/, 'a model the row does not name');
  assert.match(modelOutcomes(targets, run([...BASE_ROWS, row('ci-model-integration', 'not run', 'STAGE_STOPPED')]))[0].why, /did not run \(STAGE_STOPPED\)/);
  assert.deepEqual(modelOutcomes(targets, null).map(o => [o.state, o.why]), [['open', 'no CI run has checked it yet'], ['open', 'no CI run has checked it yet']]);
  assert.deepEqual(modelOutcomes(targets, run(BASE_ROWS)).map(o => o.state), ['open', 'open'], 'a run with no model row: both open');
  assert.equal(modelOutcomeLine(out), 'gemini-4-unwired-fixture wired in (its request-shape test passed on CI); gemini-9.9-xenon-fixture open (its request-shape test failed on CI)');
  assert.deepEqual(modelLinesIn(A_PASSED_B_FAILED), ['gemini-9.9-xenon-fixture: its request-shape test failed'], 'only a model that did not pass has a line');
  assert.deepEqual(modelLinesIn(integrationRow([[A.model, 'missing']])), ['gemini-4-unwired-fixture: its request-shape test file does not exist']);
  /* from a job: the last receipt that has a CI run; none run is all open; a saved single object reads as one model */
  const receipt = (ci: CiRun | null, sha = SHA) => ({ gate: 'ci-1', at: 1, passed: ci?.state === 'green', wip: true, applied: false, scripts: [], checksPassed: 0, checksFailed: 0, changed: 1, publication: 'pushed', sha, ...(ci ? { ci: { state: ci.state, runId: ci.runId, evidence: ci.evidence, checks: ci.checks, required: ci.required } } : {}) });
  const jobWith = (integrates: IntegrationTarget[] | IntegrationTarget | undefined, receipts: ReturnType<typeof receipt>[]) => ({ build: { ...newBuildRecord(null, 'fixture'), integrates, receipts } as never });
  assert.deepEqual(jobModelOutcomes(jobWith([A, B], [])).map(o => o.state), ['open', 'open'], 'no CI run: all open');
  assert.deepEqual(jobModelOutcomes(jobWith([A, B], [receipt(run([...BASE_ROWS, A_PASSED_B_FAILED], { state: 'red' }))])).map(o => [o.model, o.state]), [[A.model, 'wired'], [B.model, 'open']]);
  const later = receipt(run([...BASE_ROWS, integrationRow([[A.model, 'passed'], [B.model, 'passed']])]), 'b'.repeat(40));
  assert.deepEqual(jobModelOutcomes(jobWith([A, B], [receipt(run([...BASE_ROWS, A_PASSED_B_FAILED], { state: 'red' })), later, receipt(null, 'c'.repeat(40))])).map(o => o.state), ['wired', 'wired'], 'the last receipt that carries a CI run counts, not a later one with none');
  assert.deepEqual(jobModelOutcomes(jobWith(A, [receipt(run([...BASE_ROWS, integrationRow([[A.model, 'passed']])]))])).map(o => [o.model, o.state]), [[A.model, 'wired']], 'a job saved with one object');
  assert.deepEqual(jobModelOutcomes(jobWith(undefined, [receipt(run(BASE_ROWS))])), [], 'a job that integrates nothing has no outcomes');
  assert.deepEqual(jobModelOutcomes({ build: null }), []);
});

proves({ claim, id: ID('b2.ci_failures_lists_the_failing_model_first_and_a_model_the_row_does_not_name_is_a_failure'), evidence: 'production-behavior', sourceRef: 'hubCiLane.ciFailures (modelLinesIn, NO_REQUEST_SHAPE_TEST) / ciFailureText' }, () => {
  const red = ciFailures(run([...BASE_ROWS, A_PASSED_B_FAILED], { state: 'red' }))!;
  assert.deepEqual(red.failed.map(f => [f.id, f.code]), [['ci-model-integration', 'INTEGRATION_TESTS_FAILED']]);
  assert.equal(red.failed[0].lines[0], 'gemini-9.9-xenon-fixture: its request-shape test failed', 'the model that did not pass is the first line');
  assert.ok(red.failed[0].lines.some(l => l.includes(TEST_B) && l.includes("expected 'gemini-9.9-xenon-fixture-typo'")), 'then the failing file\'s line');
  assert.ok(!red.failed[0].lines.some(l => l.startsWith('gemini-4-unwired-fixture:')), 'a model that passed has no line');
  assert.deepEqual(red.failed[0].files, [TEST_B], 'the files the repair reads: the failing test\'s, not the passing one\'s');
  assert.match(ciFailureText(red), /gemini-9.9-xenon-fixture: its request-shape test failed/);
  /* a model the passing row does not name: the check passed without it */
  const unnamed = ciFailures(run([...BASE_ROWS, integrationRow([[A.model, 'passed']])]))!;
  assert.deepEqual(unnamed.failed.map(f => [f.id, f.code]), [['ci-model-integration:gemini-9.9-xenon-fixture', 'NO_REQUEST_SHAPE_TEST']], 'only B, which the row does not name');
  assert.deepEqual(unnamed.failed[0].files, ['src/utils/modelIntegration.ts'], 'it points at the registry'); assert.match(unnamed.failed[0].lines[0], /^gemini-9.9-xenon-fixture: no request-shape test is registered for it on this commit \(add its entry to REQUEST_SHAPE_TESTS in src\/utils\/modelIntegration\.ts/);
  assert.equal(ciFailures(run([...BASE_ROWS, integrationRow([[A.model, 'passed'], [B.model, 'passed']])])), null, 'both passed: nothing failed');
  assert.equal(ciFailures(run([...BASE_ROWS, integrationRow([[A.model, 'passed']])], { required: requiredChecksFor({ build: { integrates: [A] } }) })), null, 'a job that integrates only A does not need B');
  assert.equal(ciFailures({ ...run([...BASE_ROWS, integrationRow([[A.model, 'passed']])]), required: undefined }), null, 'no required list: nothing to hold the row to');
  /* a red run's failure and a missing model together: the row's own failure first */
  const both = ciFailures(run([...BASE_ROWS.slice(0, 2), row('ci-typecheck', 'failed', 'TYPECHECK_FAILED', { error1: 'src/a.ts(1,1): error TS6133: x' }), integrationRow([[A.model, 'passed'], [B.model, 'missing']])], { state: 'red' }))!;
  assert.ok(both.failed.some(f => f.id === 'ci-typecheck') && both.failed.find(f => f.id === MODEL_INTEGRATION_CHECK)!.lines[0] === 'gemini-9.9-xenon-fixture: its request-shape test file does not exist');
});

/* CI green for the commit, the check passed, but B has no request-shape test: the writer's to fix, so a failure (a repair runs), not "inconclusive" */
const json = (v: unknown, status = 200) => new Response(JSON.stringify(v), { status, headers: { 'content-type': 'application/json' } });
function launcher(ciRun: CiRun) {
  setGitHubTransportForTests((async (input: RequestInfo | URL, init?: RequestInit) => {
    if (String(input).endsWith('/session')) return json({ ok: true, value: { capability: 'c', expiresAt: Date.now() + 60000 } });
    const b = JSON.parse(String(init?.body));
    if (b.action === 'checkpoint') return json({ ok: true, value: { sha: SHA, state: 'pushed' } });
    if (b.action === 'ci-run') return json({ ok: true, value: ciRun });
    return json({ ok: false, error: `unexpected ${b.action}`, code: 'refused' }, 400);
  }) as typeof fetch);
}
try {
await provesAsync({ claim, id: ID('b2.green_ci_with_a_model_that_has_no_request_shape_test_is_a_failure_a_repair_reads_not_inconclusive'), evidence: ['production-behavior', 'wire-request'], sourceRef: 'hubCiLane.ciVerifyCodeChange (incomplete + NO_REQUEST_SHAPE_TEST)' }, async () => {
  const fast = { waitMs: 5000, pollMs: 1 };
  launcher(run([...BASE_ROWS, integrationRow([[A.model, 'passed']])]));
  const r = await ciVerifyCodeChange('job1', 'g', undefined, fast);
  assert.equal(r.passed, false); assert.equal(r.inconclusive, undefined, 'a failure the repair works on, not "inconclusive: unavailable" (which waits for a Recheck)');
  assert.equal(r.target, `ci:${SHA.slice(0, 10)}`); assert.match(r.detail, /gemini-9.9-xenon-fixture: no request-shape test is registered/);
  /* any other incomplete run (a required check that did not run at all) stays inconclusive */
  launcher(run(BASE_ROWS.slice(0, 2)));
  const other = await ciVerifyCodeChange('job1', 'g', undefined, fast);
  assert.equal(other.passed, false); assert.equal(other.inconclusive, 'unavailable', 'a check that did not run is still inconclusive, as before');
  launcher(run([...BASE_ROWS, integrationRow([[A.model, 'passed'], [B.model, 'passed']])]));
  assert.equal((await ciVerifyCodeChange('job1', 'g', undefined, fast)).passed, true, 'both models passed: green');
  launcher(run([...BASE_ROWS, A_PASSED_B_FAILED], { state: 'red' }));
  const redRun = await ciVerifyCodeChange('job1', 'g', undefined, fast);
  assert.equal(redRun.passed, false); assert.equal(redRun.inconclusive, undefined); assert.match(redRun.detail, /gemini-9.9-xenon-fixture: its request-shape test failed/, 'a red run says which model');
});
} finally { setGitHubTransportForTests(null); }

/* ── the candidate ─────────────────────────────────────────────────────────────────────────────────────────────────────────── */
function candidateJob(integrates: IntegrationTarget[] | IntegrationTarget, checks: CiCheckRow[], state: 'green' | 'red' = 'green'): HubJob {
  const j = newJob('Integrate 2 models', '', 'Integrate two models.', { output: 'job', maxParallel: 1, reviewPolicy: 'final-output', jobCeilingUsd: 5, spendPosture: newDefaultPosture(5) } as never);
  j.roles = [role('lead', 'anthropic', 'claude-sonnet-5-5', { kind: 'lead', name: 'Lead' }), role('w', 'gpt', 'gpt-6.1-sol', { name: 'Writer' })];
  j.build = { ...newBuildRecord(null, 'fixture'), integrates, receipts: [{ gate: 'ci-1', at: 1, passed: state === 'green', wip: true, applied: false, scripts: [], checksPassed: 0, checksFailed: 0, changed: 3, publication: 'pushed', sha: SHA,
    ci: { state, runId: 47001234567, evidence: 'receipt', checks, required: REQUIRED_AB } }] } as never;
  /* the checker read the diff and passed its one required line: only the models can keep it from "ready" */
  j.acceptanceContract = { criteria: [{ id: 'AC-1', statement: 'Both models are wired in.', mechanism: 'reviewer', required: true }] } as never;
  j.acceptanceEvidence = [{ criterionId: 'AC-1', status: 'PASS', detail: 'The diff wires both in.', at: 2 }] as never;
  return j;
}
proves({ claim, id: ID('b2.candidate_is_not_ready_while_a_model_is_open_and_its_text_lists_the_models'), evidence: 'production-behavior', sourceRef: 'hubCandidate.candidateSummary / candidateSummaryText' }, () => {
  const allGreen = candidateSummary(candidateJob([A, B], [...BASE_ROWS, integrationRow([[A.model, 'passed'], [B.model, 'passed']])]));
  assert.equal(allGreen.ready, true, `both wired, CI green, the checker passed: ready: ${allGreen.headline}`);
  assert.match(allGreen.headline, /^Ready for your review: CI green on the CI Mac for a1b2c3d4e5/);
  assert.match(candidateSummaryText(allGreen), /Models: gemini-4-unwired-fixture wired in \(its request-shape test passed on CI\); gemini-9.9-xenon-fixture wired in \(its request-shape test passed on CI\)\./);
  /* B open: the run is red for B's required check, and the summary says so (a green run with the row naming only A is the same) */
  for (const [label, checks, state] of [['red, B failed', [...BASE_ROWS, A_PASSED_B_FAILED], 'red'], ['green workflow, the row names only A', [...BASE_ROWS, integrationRow([[A.model, 'passed']])], 'green']] as const) {
    const s = candidateSummary(candidateJob([A, B], [...checks], state));
    assert.equal(s.ready, false, `not ready while B is open (${label})`);
    assert.match(s.headline, /^Offered as a draft, not ready: gemini-9.9-xenon-fixture is not wired in \(/, `the headline names B (${label}): ${s.headline}`);
    assert.doesNotMatch(s.headline, /gemini-4-unwired-fixture is not wired|gemini-4-unwired-fixture, gemini-9.9-xenon-fixture/, 'and not A, which is done');
    assert.deepEqual(s.models!.map(m => [m.model, m.state]), [[A.model, 'wired'], [B.model, 'open']]);
    assert.match(candidateSummaryText(s), /Models: gemini-4-unwired-fixture wired in \(its request-shape test passed on CI\); gemini-9.9-xenon-fixture open \(.+\)\./, `the text carries "Models:" (${label})`);
  }
  const neither = candidateSummary(candidateJob([A, B], [...BASE_ROWS, integrationRow([[A.model, 'failed'], [B.model, 'failed']])], 'red'));
  assert.match(neither.headline, /gemini-4-unwired-fixture, gemini-9.9-xenon-fixture are not wired in/, 'two open models: "are"');
  /* a job that integrates nothing has no Models line */
  const plain = candidateJob([], [...BASE_ROWS]); (plain.build as { integrates?: unknown }).integrates = undefined;
  const p = candidateSummary(plain); assert.deepEqual(p.models, []); assert.doesNotMatch(candidateSummaryText(p), /Models:/);
  /* a job saved with one object */
  assert.match(candidateSummaryText(candidateSummary(candidateJob(A, [...BASE_ROWS, integrationRow([[A.model, 'passed']])]))), /Models: gemini-4-unwired-fixture wired in/);
});

/* ── the repair ────────────────────────────────────────────────────────────────────────────────────────────────────────────── */
const BEFORE_B = '', AFTER_B = `import { strict as assert } from 'node:assert';\nassert.equal(body.model, 'gemini-9.9-xenon-fixture-typo');\n`;
const diffB = unifiedDiff(TEST_B, BEFORE_B, AFTER_B), diffA = unifiedDiff(TEST_A, '', `assert.equal(body.model, 'gemini-4-unwired-fixture');\nA_ONLY_HUNK();\n`);
function changeOf(): CodeChangeRecord {
  const j = candidateJob([A, B], [...BASE_ROWS, A_PASSED_B_FAILED], 'red');
  const t: HubTask = { id: 'writer-1', title: 'w', detail: 'x', roleId: 'w', status: 'done', dependsOn: [], createdBy: 'lead', order: 0, spendUsd: 0 };
  return { ...newCodeChangeRecord(j, t, role('w', 'gpt', 'gpt-6.1-sol')), files: [`+ ${TEST_A}`, `+ ${TEST_B}`], diffText: [diffA, diffB].join('\n'), repairs: 0, revision: 1 };
}
proves({ claim, id: ID('b2.repair_prompt_with_two_models_scopes_the_repair_to_the_open_one'), evidence: 'production-behavior', sourceRef: 'hubCodeJob.ciRepairEvidence (models) ← hubRepair.requestScopedRepair (jobModelOutcomes)' }, () => {
  const f = ciFailures(run([...BASE_ROWS, A_PASSED_B_FAILED], { state: 'red' }))!;
  const outcomes = modelOutcomes([A, B], run([...BASE_ROWS, A_PASSED_B_FAILED], { state: 'red' }));
  const prompt = ciRepairEvidence(changeOf(), f, [], ciFailureText, outcomes);
  assert.match(prompt, /MODELS IN THIS JOB\. Still open \(work only on these\): gemini-9.9-xenon-fixture \(its request-shape test failed on CI\)\. Done \(do not read or write their files again\): gemini-4-unwired-fixture\./, `the prompt names the open model and the done one: ${prompt.slice(0, 800)}`);
  assert.ok(prompt.includes('gemini-9.9-xenon-fixture: its request-shape test failed'), 'it carries the failing line');
  const shown = /```diff\n([\s\S]*?)\n```/.exec(prompt)?.[1] ?? assert.fail('the prompt has a diff section');
  assert.ok(shown.includes(TEST_B) && !shown.includes('A_ONLY_HUNK') && !shown.includes(`+++ b/${TEST_A}`), 'the diff shown is the open model\'s file, not the done one\'s');
  assert.ok(prompt.includes(`Other files this change touches (not named by a failing check; read one only if the fix needs it): ${TEST_A}.`), 'A\'s file is named by path only');
  /* every model open: all listed, nothing done */
  const none = ciRepairEvidence(changeOf(), f, [], ciFailureText, modelOutcomes([A, B], run([...BASE_ROWS, integrationRow([[A.model, 'failed'], [B.model, 'failed']])], { state: 'red' })));
  assert.match(none, /Still open \(work only on these\): gemini-4-unwired-fixture \([^)]*\); gemini-9.9-xenon-fixture \([^)]*\)\.(?! Done)/, 'two open: both named, no "Done"');
  /* one model, or none: no scope line (the prompt is as it was) */
  const one = ciRepairEvidence(changeOf(), f, [], ciFailureText, outcomes.slice(1));
  assert.doesNotMatch(one, /MODELS IN THIS JOB/, 'one model: nothing to scope');
  assert.equal(ciRepairEvidence(changeOf(), f, [], ciFailureText), one, 'and the same as with no models given');
  assert.match(ciRepairEvidence(changeOf(), f, [], ciFailureText, [{ ...A, state: 'wired', why: 'x' }, { ...B, state: 'wired', why: 'y' }]), /Still open \(work only on these\): none\. Done/, 'all wired but a failure remains: it says none are open');
});

/* ── B3 · what a later task carries ────────────────────────────────────────────────────────────────────────────────────────── */
const task = (id: string, over: Partial<HubTask> = {}): HubTask => ({ id, title: id, detail: 'Do it.', roleId: 'w', status: 'done', dependsOn: [], createdBy: 'lead', order: 0, spendUsd: 0, result: `${id}'s own report`, ...over });
const log = (name: string, detail: string, ok = true) => ({ at: 1, name, detail, ok });
proves({ claim, id: ID('b3.paths_read_come_from_the_tool_log_once_each_in_order'), evidence: 'production-behavior', sourceRef: 'hubCarry.pathsRead' }, () => {
  const t = task('t1', { toolLog: [log('workspace_read', 'path: src/a.ts'), log('workspace_search', 'query: temperatureFor'), log('read_file', 'name: wire-in-2-models.md'), log('workspace_read', 'path: src/a.ts'), log('workspace_read', 'path: src/b.ts · lines: 1-40'),
    log('workspace_read', 'path: src/refused.ts', false), log('workspace_edit', 'path: src/edited.ts'), log('workspace_read', 'something else')] });
  assert.deepEqual(pathsRead(t), ['src/a.ts', 'wire-in-2-models.md', 'src/b.ts'], 'reads only (workspace_read, read_file), each once, a refused read and an edit left out');
  assert.deepEqual(pathsRead({}), []);
});
proves({ claim, id: ID('b3.earlier_task_notes_carry_notes_and_files_not_raw_results'), evidence: 'production-behavior', sourceRef: 'hubCarry.earlierTaskNotes (CARRY_NOTE_CHARS 1,500; CARRY_TOTAL_CHARS 6,000)' }, () => {
  const RAW = 'RAW_TOOL_RESULT_BODY: export const GEMINI_NEON = {};';
  const t1 = task('read-facts', { result: 'Facts for both models: neon has 1M context; xenon 2M.', toolLog: [log('read_file', 'name: wire-in-2-models.md'), log('workspace_read', 'path: src/data/geminiArgonContract.ts')], artifacts: [] as never, ...({ rawResults: [RAW] } as object) });
  const t2 = task('wire-neon', { dependsOn: ['read-facts'], result: 'neon wired in the contract.', toolLog: [log('workspace_read', 'path: src/utils/gemini.ts')] });
  const t3 = task('wire-xenon', { dependsOn: ['wire-neon'], status: 'todo', result: undefined });
  const job = { tasks: [t1, t2, t3] };
  /* t3 depends on t2 only: t1 is carried (earlier, finished, not a dependency), t2 is not (its fuller result is the dependency's) */
  const notes = earlierTaskNotes(job, t3);
  assert.match(notes, /^NOTES FROM EARLIER TASKS IN THIS JOB \(their own reports; the raw tool results are not carried\)\./);
  assert.ok(notes.includes('### read-facts\nFacts for both models: neon has 1M context; xenon 2M.'), `the earlier task's own report is carried: ${notes}`);
  assert.ok(notes.includes('Read: wire-in-2-models.md, src/data/geminiArgonContract.ts'), 'and the files it read');
  assert.ok(!notes.includes('### wire-neon'), 'a direct dependency is not carried here');
  assert.ok(!notes.includes(RAW), 'no raw tool result is carried');
  assert.match(notes, /Files these tasks already read and summarised: wire-in-2-models\.md, src\/data\/geminiArgonContract\.ts\. Do not read one again unless you must edit it or the notes above do not answer what you need\./, 'the do-not-re-read line names the files');
  /* what is not carried */
  assert.equal(earlierTaskNotes({ tasks: [task('only')] }, task('only')), '', 'no earlier task: nothing');
  assert.equal(earlierTaskNotes({ tasks: [task('a', { status: 'todo' }), task('b', { result: '  ' }), task('c', { status: 'failed' as never })] }, task('z', { status: 'todo' })), '', 'unfinished tasks, tasks with no report: nothing');
  /* a repair's own lineage is not carried back to it */
  const root = task('write-test'), repair = task('write-test-r1', { repairOfTaskId: 'write-test', repairRootTaskId: 'write-test', status: 'todo' }), other = task('other', { result: 'other report' });
  const lineage = earlierTaskNotes({ tasks: [root, other, repair] }, repair);
  assert.ok(lineage.includes('### other') && !lineage.includes('### write-test'), 'a repair does not carry its own root task\'s notes');
  /* caps: one note 1,500 characters, all of them 6,000, and the line saying how many were left out */
  const long = task('long', { result: 'L'.repeat(5000) });
  const cut = earlierTaskNotes({ tasks: [long] }, task('next', { status: 'todo' }));
  assert.ok(cut.includes('L'.repeat(CARRY_NOTE_CHARS) + '… (cut)') && !cut.includes('L'.repeat(CARRY_NOTE_CHARS + 1)), 'one note is cut at 1,500 characters and says so');
  const many = Array.from({ length: 10 }, (_, i) => task(`t${i}`, { result: `${i}`.repeat(CARRY_NOTE_CHARS) }));
  const capped = earlierTaskNotes({ tasks: many }, task('next', { status: 'todo' }));
  const carried = (capped.match(/^### t\d/gm) ?? []).length;
  assert.ok(carried >= 3 && carried < 10, `six thousand characters hold a few of ten 1,500-character notes (${carried})`);
  assert.ok(capped.length <= CARRY_TOTAL_CHARS + 600, `bounded: ${capped.length} characters for notes capped at ${CARRY_TOTAL_CHARS} (plus the header and trailing lines)`);
  assert.match(capped, new RegExp(`\\(${10 - carried} earlier tasks? not carried: the notes are long\\)`), 'the notes left out are counted, not dropped silently');
  assert.deepEqual([CARRY_NOTE_CHARS, CARRY_TOTAL_CHARS], [1500, 6000]);
});

/* ── B3 · the estimate by model ────────────────────────────────────────────────────────────────────────────────────────────── */
proves({ claim, id: ID('b3.model_of_task_and_estimate_by_model_split_the_estimate_per_model_and_shared'), evidence: 'production-behavior', sourceRef: 'hubCiLane.modelOfTask / estimateByModel' }, () => {
  const T = (title: string, estimateUsd: number, detail = '', over: Partial<HubTask> = {}): HubTask => task(title, { title, detail, estimateUsd, status: 'todo', ...over });
  assert.equal(modelOfTask([A, B], { title: 'Wire in gemini-4-unwired-fixture: contract' }), 'gemini-4-unwired-fixture');
  assert.equal(modelOfTask([A, B], { title: 'Write the test', detail: 'Add tests/x.ts for GEMINI-9.9-XENON-FIXTURE.' }), 'gemini-9.9-xenon-fixture', 'the detail counts, in any case');
  assert.equal(modelOfTask([A, B], { title: 'Read facts for gemini-4-unwired-fixture and gemini-9.9-xenon-fixture' }), undefined, 'a task naming both is shared');
  assert.equal(modelOfTask([A, B], { title: 'Verify zero gaps' }), undefined, 'a task naming neither is shared');
  assert.equal(modelOfTask([], { title: 'gemini-4-unwired-fixture' }), undefined);
  const tasks = [T('Read facts for both: gemini-4-unwired-fixture, gemini-9.9-xenon-fixture', 0.9), T('Wire in gemini-4-unwired-fixture', 0.6), T("Write gemini-4-unwired-fixture's test", 0.4), T('Wire in gemini-9.9-xenon-fixture', 0.7), T("Write gemini-9.9-xenon-fixture's test", 0.5), T('Verify', 0.3), T('Repair of the xenon test', 0.2, '', { repairOfTaskId: 'x' })];
  const by = estimateByModel({ build: { integrates: [A, B] }, tasks });
  const usd = (m: string | null) => by.find(x => x.model === m)!.usd;
  assert.deepEqual(by.map(x => x.model), ['gemini-4-unwired-fixture', 'gemini-9.9-xenon-fixture', null], 'each model, then the shared rest');
  assert.ok(Math.abs(usd('gemini-4-unwired-fixture') - 1.0) < 1e-9 && Math.abs(usd('gemini-9.9-xenon-fixture') - 1.2) < 1e-9 && Math.abs(usd(null) - 1.4) < 1e-9, `${JSON.stringify(by)}: neon 0.6 + 0.4; xenon 0.7 + 0.5; shared 0.9 + 0.3 + 0.2`);
  assert.ok(Math.abs(by.reduce((n, x) => n + x.usd, 0) - tasks.reduce((n, t) => n + (t.estimateUsd ?? 0), 0)) < 1e-9, 'the parts add up to the job\'s estimate');
  assert.deepEqual(estimateByModel({ build: { integrates: [A] }, tasks }), [], 'one model: no split');
  assert.deepEqual(estimateByModel({ build: null, tasks }), [], 'a job that integrates nothing: no split');
  assert.deepEqual(estimateByModel({ build: { integrates: A }, tasks }), [], 'a saved single object: one model');
});

proves({ claim, id: ID('b3.model_of_task_matches_the_whole_id_so_a_prefix_model_does_not_collide'), evidence: 'production-behavior', sourceRef: 'hubCiLane.modelOfTask / estimateByModel (whole-id match)' }, () => {
  const P: IntegrationTarget = { provider: 'openai', model: 'gpt-6.1' }, T: IntegrationTarget = { provider: 'openai', model: 'gpt-6.1-terra' };
  const of = (title: string) => modelOfTask([P, T], { title });
  assert.equal(of('Wire gpt-6.1-terra'), 'gpt-6.1-terra', 'the longer id names only itself: gpt-6.1 is not named by it');
  assert.equal(of('Test (gpt-6.1)'), 'gpt-6.1', 'a parenthesis ends the id');
  assert.equal(of('edit wire-in-gpt-6.1.md'), 'gpt-6.1', 'a file name still names the model');
  assert.equal(of('Wire gpt-6.1 and gpt-6.1-terra'), undefined, 'a title naming both is shared');
  assert.equal(of('gpt-6.1.5 x'), undefined, 'a different model (gpt-6.1.5) names neither');
  const mk = (title: string, estimateUsd: number): HubTask => task(title, { title, detail: '', estimateUsd, status: 'todo' });
  const tasks = [mk('Wire gpt-6.1-terra', 0.5), mk('Test (gpt-6.1)', 0.25), mk('edit wire-in-gpt-6.1.md', 0.125), mk('Wire gpt-6.1 and gpt-6.1-terra', 1), mk('gpt-6.1.5 x', 2)];
  const by = estimateByModel({ build: { integrates: [P, T] }, tasks });
  const usd = (m: string | null) => by.find(x => x.model === m)!.usd;
  assert.deepEqual(by.map(x => x.model), ['gpt-6.1', 'gpt-6.1-terra', null]);
  assert.deepEqual([usd('gpt-6.1'), usd('gpt-6.1-terra'), usd(null)], [0.375, 0.5, 3], 'gpt-6.1: 0.25 + 0.125; terra: 0.5; shared: 1 + 2');
});

/* ── B2 · the proof is tied to the build ───────────────────────────────────────────────────────────────────────────────────── */
proves({ claim, id: ID('b2.proven_message_records_the_build_a_newer_commit_replaces_the_same_commit_does_not'), evidence: 'production-behavior', sourceRef: 'modelIntake.recordProvenMessage / provenMessage / provenOnThisBuild / hasProvenMessage' }, () => {
  __resetIntakeForTests();
  const m = { provider: 'gemini', model: 'gemini-4-hydrogen' } as const;
  const C1 = '1'.repeat(40), C2 = '2'.repeat(40);
  assert.equal(provenMessage(m), undefined); assert.equal(hasProvenMessage(m), false); assert.equal(provenOnThisBuild(m, C1), false, 'no message sent: not proven on any build');
  recordProvenMessage('gemini', m.model, 1000, C1);
  assert.deepEqual(provenMessage(m), { at: 1000, commit: C1 }, 'the time and the commit it was sent on');
  assert.equal(provenOnThisBuild(m, C1), true); assert.equal(provenOnThisBuild(m, C2), false, 'a reply sent on an older build is not proof for this one');
  recordProvenMessage('gemini', m.model, 2000, C1);
  assert.deepEqual(provenMessage(m), { at: 1000, commit: C1 }, 'a second reply on the same commit does not replace it');
  recordProvenMessage('gemini', m.model, 3000, C2);
  assert.deepEqual(provenMessage(m), { at: 3000, commit: C2 }, 'a reply on a newer commit replaces the time and the commit');
  assert.equal(provenOnThisBuild(m, C2), true); assert.equal(provenOnThisBuild(m, C1), false);
  assert.equal(provenOnThisBuild(m, 'unknown'), true, 'a build that does not know its commit (tests, no git) takes any proof');
  assert.equal(provenOnThisBuild({ provider: 'gemini', model: 'gemini-4-carbon' }, 'unknown'), false, 'but not no proof at all');
  /* a proof saved before session 2 holds only a time: it reads as such, and is not proof on a known build */
  __resetIntakeForTests();
  localStorage.setItem('locai:model-intake:proven-message:v1', JSON.stringify({ [`gemini:${m.model}`]: 500 }));
  assert.deepEqual(provenMessage(m), { at: 500 }, 'a legacy proof: a time and no commit');
  assert.equal(hasProvenMessage(m), true, 'it still counts as a message sent'); assert.equal(provenOnThisBuild(m, C1), false, 'but not on a known build');
  assert.equal(provenOnThisBuild(m, 'unknown'), true, 'and on a build that does not know its commit');
  assert.match(stageSentence(m, 5), /^Proven\. Its request tests are in and you have sent it a real message \(build not recorded\)\.$/, 'the sentence says the build was not recorded');
  recordProvenMessage('gemini', m.model, 900, C1);
  assert.deepEqual(provenMessage(m), { at: 900, commit: C1 }, 'a reply on a known build replaces a legacy proof (it had no commit to match)');
  /* the stage-5 sentence names the build when it is recorded */
  __resetIntakeForTests(); recordProvenMessage('anthropic', 'claude-fable-5-2', 1, C1);
  assert.match(stageSentence({ provider: 'anthropic', model: 'claude-fable-5-2' }, 5), /^Proven\. Its request tests are in and you have sent it a real message on build 1111111111\./);
  __resetIntakeForTests();
  assert.match(stageSentence({ provider: 'anthropic', model: 'claude-fable-5-2' }, 5), /^Proven\. Its request tests are in and you have sent it a real message\.$/, 'no proof recorded: the plain sentence');
});

/* ── Q3 · the Lead's sheet on a repository job ─────────────────────────────────────────────────────────────────────────────── */
proves({ claim, id: ID('q3.lead_sheet_on_a_repository_job_drops_the_page_material_and_keeps_reviewer_and_owner'), evidence: 'production-behavior', sourceRef: 'hubCapabilitySheet.leadSheet (job.build)' }, () => {
  const roles = [role('lead', 'anthropic', 'claude-sonnet-5-5', { kind: 'lead', name: 'Lead' }), role('w', 'gpt', 'gpt-6.1-sol', { name: 'Writer' })];
  const settings = { output: 'job', maxParallel: 1, reviewPolicy: 'final-output', jobCeilingUsd: 5 } as never;
  const repo = leadSheet({ roles, settings, build: newBuildRecord(null, 'fixture'), codeJob: { mode: 'fix', source: { kind: 'root', rootId: 'fixture' } } } as never);
  const plain = leadSheet({ roles, settings } as never);
  for (const gone of ['HOST ABILITIES', 'SELECTABLE MODELS', 'LIMITS. A page', 'mechanism "host-script":', '{"interactiveWeb"', '{"projectFile"', '{"script"', 'Add "verify" to a task only when a machine can check']) {
    assert.ok(!repo.includes(gone), `a repository job's sheet has no "${gone}"`);
    assert.ok(plain.includes(gone), `a job that is not a repository job keeps "${gone}"`);
  }
  assert.ok(repo.includes('mechanism "reviewer"') && repo.includes('mechanism "owner"'), 'the repository job\'s sheet still names reviewer and owner');
  assert.ok(plain.includes('mechanism "reviewer"') && plain.includes('mechanism "owner"') && plain.includes('mechanism "host-script"'), 'the plain job names all three');
  assert.ok(repo.includes('Do not add "verify" to a task: the CI run on the pushed commit is the check.'));
  assert.match(repo, /THIS IS A REPOSITORY JOB/); assert.doesNotMatch(plain, /THIS IS A REPOSITORY JOB/);
  assert.ok(repo.includes('SEATS (assign tasks by role id):') && repo.includes('- w: may write files'), 'and the seats');
  assert.ok(repo.length < plain.length * 0.7, `the repository sheet is much shorter (${repo.length} against ${plain.length} characters)`);
});

finishEvidenceSuite('v6885-gate-b-models');
