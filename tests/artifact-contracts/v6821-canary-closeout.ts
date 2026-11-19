// v6.8.2.1 Lane B — regression built from the owner's real Hosted Shell canary (tests/fixtures/v682-hosted-shell-canary.ts).
// Production scheduler (runJob) + real build ledger + production acceptance observer. Only the model is scripted and the
// browser DOM is emulated (labelled). Must FAIL on v6.8.2 and PASS on v6.8.2.1 — see docs/qualification/v6.8.2.1-baseline-comparison.
import '../support/setup';
import { scriptedEngine, role, until, type ToolCall } from '../support/fixtures';
import { strict as assert } from 'node:assert';
import { ensureJobsLoaded, setJobs, getJobs, newJob, runJob, approvePlanRevision, isJobBusy, recordOwnerCriterionJudgment, taskDeliveryState, verificationOutcome, type HubTask } from '../../src/utils/hub';
import { ensureProjectsLoaded, setProjects } from '../../src/utils/projectStore';
import { reclaimStaleLeases, resumableTasks, peekLedger, LEASE_STALE_MS } from '../../src/utils/buildLedger';
import { installEmulatedBrowser } from '../support/emulatedBrowser';
import { createStubRuntimeDeps } from '../../src/utils/runtimeDeps';
import { validateAcceptanceCriteria, bindBlindScripts, verifyArtifactAcceptance, type AcceptanceContract } from '../../src/utils/artifactAcceptance';
import { CANARY_INDEX_HTML, CANARY_PROBE_TXT, CANARY_BODY_TEXT, CANARY_CRITERIA } from '../support/v682-hosted-shell-canary';
import { provesAsync, finishEvidenceSuite } from '../support/evidence';

await ensureJobsLoaded(); await ensureProjectsLoaded(); setProjects([]); setJobs([]);
const J = (id: string) => getJobs().find(j => j.id === id)!;
function canaryJob(name: string) {
  const j = newJob(name, '', 'Hosted Shell file-count canary: export index.html and probe.txt only.', { output: 'job', maxParallel: 1, jobCeilingUsd: 0, reviewPolicy: 'every-task', compactAtEnd: false, maxRepairs: 0 } as never);
  j.roles = [role('lead', 'gemini', 'gemini-3.8-flash', { kind: 'lead', canWrite: false }), role('impl', 'gpt', 'gpt-6.1-sol')];
  j.tasks = [{ id: 'canary', title: 'File-count canary', detail: 'Create 1,250 scratch files, recount in a separate call, export index.html + probe.txt', roleId: 'impl', status: 'todo', dependsOn: [], createdBy: 'lead', order: 0, spendUsd: 0 } as HubTask];
  setJobs(prev => [...prev, j]); approvePlanRevision(j.id); return j.id;
}
const exportCanary = async (tool: ToolCall) => { await tool('write_file', { name: 'index.html', content: CANARY_INDEX_HTML, why: 'canary display' }); await tool('write_file', { name: 'probe.txt', content: CANARY_PROBE_TXT, why: 'canary probe' }); return 'Exported index.html and probe.txt.'; };

await provesAsync({ claim: ['v6821.hub.lease_review_transition', 'v6821.hub.job_task_status_consistency'], id: 'v6821.canary.review_settles_execution_lease', evidence: ['production-callsite', 'production-behavior'], sourceRef: 'runJob → worker delivers canary files → every-task Review → buildLedger lease; reclaimStaleLeases past LEASE_STALE_MS' }, async () => {
  const id = canaryJob('canary lease');
  await runJob(scriptedEngine({ tasks: { 'File-count canary': exportCanary } }).deps, id);
  await until(() => !isJobBusy(id) && J(id).tasks[0].status === 'review', 'canary task reaches Review with its output');
  assert.deepEqual([...(J(id).tasks[0].producedFiles ?? [])].sort(), ['index.html', 'probe.txt'], 'both canary files were produced');
  // The owner left the job in Review well past the lease timeout (the canary's late "Resume with…").
  reclaimStaleLeases(id, Date.now() + LEASE_STALE_MS + 60_000);
  const t = peekLedger(id)!.tasks['canary'];
  assert.equal(t.lease.state, 'completed', 'the EXECUTION lease ended when output reached Review');
  assert.deepEqual(resumableTasks(id).map(x => x.taskId), [], 'a delivered task is never offered "Resume with…"');
  assert.equal(J(id).tasks[0].status, 'review', 'owner review attention is preserved, independent of any worker');
  assert.ok(!peekLedger(id)!.attentionReason || !/need a worker/.test(peekLedger(id)!.attentionReason!), 'no stale-worker attention');
});

const by = { provider: 'gemini', model: 'gemini-3.8-flash', at: 1, artifactSeen: false as const };
const htmlContract = (expected: string): AcceptanceContract => bindBlindScripts({ schema: 1, goal: 'Canary display', generatedBy: by,
  criteria: validateAcceptanceCriteria([{ id: CANARY_CRITERIA.html, statement: 'index.html displays the canary sentence', evidenceKind: 'content', required: true, verification: 'Body text equals the canary sentence.', mechanism: 'host-script' }]) },
  { scripts: [{ criterionId: CANARY_CRITERIA.html, steps: [{ op: 'assert', selector: 'body', property: 'text', expected }] }] }, by);
await provesAsync({ claim: 'v6821.hub.verifier_dom_assertions', id: 'v6821.canary.html_body_text_observer', evidence: ['production-callsite', 'production-behavior', 'artifact'], sourceRef: 'verifyArtifactAcceptance → production observer program (emulated DOM, not a real browser)' }, async () => {
  const env = installEmulatedBrowser();
  try {
    const verify = async (html: string, expected = CANARY_BODY_TEXT) => (await verifyArtifactAcceptance({ contract: htmlContract(expected), files: [{ name: 'index.html', text: html }], entry: 'index.html', artifactFingerprint: `fp-${html.length}-${expected.length}`, deps: createStubRuntimeDeps().deps }))[0];
    const canary = await verify(CANARY_INDEX_HTML);
    assert.equal(canary.status, 'PASS', `the real canary page passes: ${JSON.stringify(canary.observations)}`);
    assert.equal(canary.observations?.[0].observed, CANARY_BODY_TEXT, 'observed = the user-visible body text, not LocAI script source');
    // A real mismatch still fails (no blanket PASS).
    assert.equal((await verify(CANARY_INDEX_HTML.replace('Passed', 'Failed'))).status, 'FAIL');
    // The artifact's own inline script code is not visible text; its rendered text is.
    assert.equal((await verify(CANARY_INDEX_HTML.replace('</body>', '<script>var x="not visible";</script></body>'))).status, 'PASS');
    // Whitespace compares as rendered.
    assert.equal((await verify(CANARY_INDEX_HTML.replace(CANARY_BODY_TEXT, `\n   ${CANARY_BODY_TEXT.replace(' ', '\n  ')}  \n`))).status, 'PASS');
  } finally { env.restore(); }
});
await provesAsync({ claim: 'v6821.hub.artifact_produced_vs_verified', id: 'v6821.outcomes.distinct_and_fail_enforced', evidence: ['production-behavior'], sourceRef: 'hub.verificationOutcome / taskDeliveryState / recordOwnerCriterionJudgment' }, async () => {
  // Produced ≠ verified ≠ accepted.
  const base = { producedFiles: ['index.html'], producedArtifactIds: [], finalOutcome: undefined } as never as HubTask;
  assert.equal(taskDeliveryState({ ...base, status: 'review', verification: undefined }), 'produced');
  assert.equal(taskDeliveryState({ ...base, status: 'review', verification: 'skipped' }), 'verification-needs-attention');
  assert.equal(taskDeliveryState({ ...base, status: 'review', verification: 'failed' }), 'verification-needs-attention');
  assert.equal(taskDeliveryState({ ...base, status: 'review', verification: 'passed' }), 'awaiting-acceptance');
  assert.equal(taskDeliveryState({ ...base, status: 'done', verification: 'passed', finalOutcome: 'accepted' }), 'accepted');
  assert.equal(taskDeliveryState({ ...base, producedFiles: [], status: 'blocked' }), 'failed-blocked');
  // Inconclusive = execution succeeded, verifier unverified; a real FAIL stays a failure.
  assert.deepEqual([verificationOutcome([{ kind: 'acceptance', passed: false, target: 'x', detail: 'cut off', inconclusive: 'unavailable' } as never]).status, verificationOutcome([{ kind: 'acceptance', passed: false, target: 'x', detail: 'cut off', inconclusive: 'unavailable' } as never]).verifier], ['succeeded', 'skipped']);
  assert.deepEqual([verificationOutcome([{ kind: 'acceptance', passed: false, target: 'x', detail: 'wrong text' } as never]).status], ['failed']);
  /* v6.8.7.5 Gate 0 (F2) — a real failure beside an inconclusive (timed-out) check is still a failure, in either order. */
  const realFail = { kind: 'acceptance', passed: false, target: 'x', detail: 'wrong text' } as never;
  const timedOut = { kind: 'acceptance', passed: false, target: 'y', detail: 'timed out', inconclusive: 'timeout' } as never;
  for (const set of [[realFail, timedOut], [timedOut, realFail]]) {
    const o = verificationOutcome(set);
    assert.deepEqual([o.status, o.verifier, o.failureClass], ['failed', 'failed', 'verification']);
  }
  assert.equal(verificationOutcome([timedOut, { kind: 'acceptance', passed: true, target: 'z', detail: 'ok' } as never]).verifier, 'skipped');
  // A genuine required FAIL cannot be "judged" away.
  const j = newJob('fail policy', '', 'x', { output: 'job' } as never);
  (j as any).acceptanceEvidence = [{ criterionId: CANARY_CRITERIA.html, status: 'FAIL', detail: 'observed state differs', at: 1, artifactFingerprint: 'f', boundary: 'b' }];
  setJobs(prev => [...prev, j]);
  const r = recordOwnerCriterionJudgment(j.id, CANARY_CRITERIA.html);
  assert.equal(r.ok, false); assert.match(r.reason!, /FAILED/);
});
finishEvidenceSuite('v6.8.2.1 · Hosted Shell canary closeout regression · $0');
