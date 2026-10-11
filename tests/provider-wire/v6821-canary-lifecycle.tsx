// (file renamed in place: .tsx because it mounts the real recovery panel after reload)
// v6.8.2.1 Lane B — ONE production lifecycle from the owner's Hosted Shell canary evidence:
//   Execution → Verification → Review → Owner decision → Complete.
// planJob → approve → runJob → native Gemini wire (network edge replayed) → real file import → production acceptance
// observer (emulated DOM, labelled) → reviewer criterion TRUNCATED (as in the canary) → Review → $0 verify → owner accepts.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { role, connections, until } from '../support/fixtures';
import React, { act } from 'react';
import TestRenderer from 'react-test-renderer';
import { BuildCrewPanel } from '../../src/components/HubBuildCrew';
import { ensureJobsLoaded, newJob, setJobs, getJobs, planJob, approvePlanRevision, runJob, isJobBusy, taskDeliveryState, reviewNextAction, verifySavedOutput, acceptDespiteWarning, ownerAccept, recordOwnerCriterionJudgment, outputSettledIn, jobReviewRecords, flushJobs, __reloadJobsForTests } from '../../src/utils/hub';
import { artifactReviewReadiness } from '../../src/utils/hubLifecycle';
import { saveLedger, loadLedger, __resetLedgersForTests } from '../../src/utils/buildLedger';
import { ensureProjectsLoaded, setProjects } from '../../src/utils/projectStore';
import { makeRunRoundtableSpeaker } from '../../src/utils/senders';
import { reclaimStaleLeases, resumableTasks, peekLedger, LEASE_STALE_MS } from '../../src/utils/buildLedger';
import { installEmulatedBrowser } from '../support/emulatedBrowser';
import { setRuntimeSandboxRunner } from '../../src/utils/runtimeContract';
import { vmRuntimeRunner } from '../support/runtimeSandbox';
import { CANARY_INDEX_HTML, CANARY_PROBE_TXT, CANARY_BODY_TEXT, CANARY_CRITERIA } from '../support/v682-hosted-shell-canary';
import { provesAsync, finishEvidenceSuite } from '../support/evidence';
console.warn = () => {};
await ensureJobsLoaded(); await ensureProjectsLoaded(); setProjects([]); setJobs([]);
await provesAsync({ claim: ['v6821.hub.artifact_produced_vs_verified', 'v6821.hub.verifier_truncation_classification', 'v6821.hub.no_replan_review_actions', 'v6821.hub.closing_review_completion', 'v6821.hub.no_paid_retries_for_persisted_output', 'v6821.hub.lease_review_transition', 'v6821.hub.job_task_status_consistency', 'v6821.hub.verifier_dom_assertions'], id: 'v6821.canary.production_lifecycle', evidence: ['production-callsite', 'wire-request', 'production-behavior', 'artifact'], sourceRef: 'planJob → approvePlanRevision → runJob → makeRunRoundtableSpeaker (Gemini Interactions wire replayed) → write_file import → verifyArtifactAcceptance (emulated DOM) → reviewer truncation → Review → verifySavedOutput → acceptDespiteWarning → ownerAccept' }, async () => {
  const j = newJob('Hosted Shell canary', '', 'Create 1,250 scratch files, recount them in a separate call, and export only index.html (showing the canary sentence) and probe.txt.', { output: 'job', jobCeilingUsd: 2, allowUnknownSpend: false, reviewPolicy: 'final-output', compactAtEnd: false, maxRepairs: 0, maxParallel: 1 } as never);
  j.roles = [role('lead', 'gemini', 'gemini-3.8-flash', { kind: 'lead', canWrite: false, brief: 'Plan and review', ceilingUsd: 1 }), role('worker', 'gemini', 'gemini-3.5-flash', { brief: 'Run the canary', ceilingUsd: 1 })];
  setJobs([j]);
  const old = globalThis.fetch; let hop = 0; const kinds: string[] = [];
  globalThis.fetch = async (input, init) => {
    assert.match(String(input), /\/gemini\/v1\/interactions/); const body = JSON.stringify(JSON.parse(String(init?.body))); hop++;
    let text = 'Exported index.html and probe.txt.'; let toolSteps: any[] | undefined; let status = 'completed';
    if (hop === 1) { kinds.push('plan'); text = JSON.stringify({ tasks: [{ title: 'File-count canary', detail: 'Create the scratch files, recount separately, export index.html and probe.txt only.', role: 'worker', dependsOn: [], verify: { interactiveWeb: true, entry: 'index.html' } }],
      acceptanceCriteria: [
        { id: CANARY_CRITERIA.html, statement: 'index.html displays the canary sentence', evidenceKind: 'content', required: true, verification: 'Body text equals the canary sentence.', mechanism: 'host-script' },
        { id: CANARY_CRITERIA.twoStep, statement: 'Creation and recount happened in separate shell calls', evidenceKind: 'runtime', required: true, verification: 'Review probe.txt and the execution receipts.', mechanism: 'reviewer' }] }); }
    else if (hop === 2) { kinds.push('scripts'); text = JSON.stringify({ scripts: [{ criterionId: CANARY_CRITERIA.html, steps: [{ op: 'assert', selector: 'body', property: 'text', expected: CANARY_BODY_TEXT }] }] }); }
    else if (hop === 3) { kinds.push('worker'); toolSteps = [{ name: 'index.html', content: CANARY_INDEX_HTML }, { name: 'probe.txt', content: CANARY_PROBE_TXT }].map((f, i) => ({ type: 'function_call', id: `w-${i}`, name: 'write_file', arguments: { ...f, why: 'canary export' } })); }
    else if (body.includes('independent artifact content/quality reviewer')) { kinds.push('reviewer'); text = '{"status":"PA'; status = 'incomplete'; }   // the canary's MAX_TOKENS evaluator
    else { kinds.push('other'); text = JSON.stringify({ outcome: 'achieved', summary: 'Canary exported', defects: [], checks: [] }); }
    const events: any[] = [{ event_type: 'interaction.created', interaction: { id: `c-${hop}`, status: 'in_progress', model: 'gemini-3.5-flash' } }];
    if (toolSteps) toolSteps.forEach((step, index) => events.push({ event_type: 'step.start', index, step }, { event_type: 'step.stop', index }));
    else events.push({ event_type: 'step.start', index: 0, step: { type: 'model_output' } }, { event_type: 'step.delta', index: 0, delta: { type: 'text', text } }, { event_type: 'step.stop', index: 0 });
    events.push({ event_type: 'interaction.completed', interaction: { id: `c-${hop}`, status: toolSteps ? 'requires_action' : status, usage: { total_input_tokens: 100, total_output_tokens: 50 } } });
    return new Response(events.map(e => `data: ${JSON.stringify(e)}\n\n`).join(''), { headers: { 'content-type': 'text/event-stream' } });
  };
  const deps = { runTurn: makeRunRoundtableSpeaker({ geminiKey: 'fixture', mcpServers: [], pendingToolCalls: { current: [] }, xaiPriceFor: () => null } as never), getConnections: () => connections, onSpend: () => {} };
  const env = installEmulatedBrowser(); setRuntimeSandboxRunner(vmRuntimeRunner);
  try {
    await planJob(deps as never, j.id); assert.equal(approvePlanRevision(j.id), true);
    await runJob(deps as never, j.id); await until(() => !isJobBusy(j.id), 'canary job settled', 15000);
    const J = () => getJobs().find(x => x.id === j.id)!; const task = () => J().tasks[0];
    // EXECUTION succeeded: both declared files exist; that is never painted as failure.
    assert.deepEqual([...(task().producedFiles ?? [])].sort(), ['index.html', 'probe.txt']);
    assert.notEqual(J().status, 'failed'); assert.notEqual(task().status, 'blocked');
    // VERIFICATION: the HTML criterion PASSES on the real page; the truncated evaluator is BLOCKED (inconclusive), never FAIL.
    const ev = (id: string) => [...(J().acceptanceEvidence ?? [])].reverse().find(r => r.criterionId === id)!;
    assert.equal(ev(CANARY_CRITERIA.html).status, 'PASS', JSON.stringify(ev(CANARY_CRITERIA.html)));
    assert.equal(ev(CANARY_CRITERIA.twoStep).status, 'BLOCKED'); assert.match(ev(CANARY_CRITERIA.twoStep).detail, /cut off.*not judged/);
    assert.equal(kinds.filter(k => k === 'worker').length, 1, 'the producing worker ran exactly once — no re-run because an evaluator truncated');
    // REVIEW: one honest state, the right next action, no stale worker.
    assert.equal(task().status, 'review'); assert.equal(taskDeliveryState(task()), 'verification-needs-attention');
    assert.equal(reviewNextAction(J())!.kind, 'review-verification'); assert.equal(reviewNextAction(J())!.paid, false);
    reclaimStaleLeases(j.id, Date.now() + LEASE_STALE_MS + 60_000);
    assert.deepEqual(resumableTasks(j.id), [], 'no "Resume with…" for delivered work'); assert.notEqual(peekLedger(j.id)!.tasks[task().id].lease.state, 'stale');
    // $0 VERIFY SAVED OUTPUT: deterministic checks rerun on the same bytes; no model call of any kind.
    const before = hop; await verifySavedOutput(j.id, task().id);
    assert.equal(hop, before, '$0 verification dispatched no provider request');
    assert.equal(ev(CANARY_CRITERIA.html).status, 'PASS'); assert.equal(ev(CANARY_CRITERIA.twoStep).status, 'BLOCKED');
    assert.match(ev(CANARY_CRITERIA.twoStep).detail, /needs a paid reviewer turn|cut off/);
    // RELOAD: the saved Review checkpoint rehydrates without reopening an execution lease or offering a bogus Resume.
    await flushJobs(); await saveLedger(j.id); __resetLedgersForTests(); await __reloadJobsForTests(); await loadLedger(j.id);
    reclaimStaleLeases(j.id, Date.now() + LEASE_STALE_MS + 120_000, outputSettledIn(J()));   // what the Hub runs on open
    assert.equal(task().status, 'review'); assert.equal(taskDeliveryState(task()), 'verification-needs-attention');
    assert.equal(peekLedger(j.id)!.tasks[task().id].lease.state, 'completed'); assert.deepEqual(resumableTasks(j.id), []);
    assert.equal(reviewNextAction(J())!.kind, 'review-verification', 'same intelligible state after reload');
    let panel!: TestRenderer.ReactTestRenderer;
    await act(async () => { panel = TestRenderer.create(<BuildCrewPanel job={J()} engine={deps as never} catalogs={{}} connections={connections as never} />); });
    await act(async () => { await new Promise(r => setTimeout(r, 60)); });
    assert.equal(panel.root.findAll(n => n.type === 'button' && JSON.stringify(n.children).includes('Resume with')).length, 0, 'mounted recovery panel offers no "Resume with…" after reload');
    await act(async () => panel.unmount());
    assert.equal(hop, before, 'reload made no provider call');
    // CANONICAL ACCEPTANCE STATE: verification RAN (inconclusive) — readiness must not claim it never ran.
    const artifact = () => jobReviewRecords(J())[0];
    const readiness = () => artifactReviewReadiness(J(), artifact(), {});
    assert.ok(artifact(), 'the produced artifact is registered for owner review');
    { assert.doesNotMatch(readiness().reasons.join(' '), /has not run/); assert.equal(readiness().canAcceptDespiteWarning, false, 'an unjudged inconclusive required criterion still blocks acceptance'); }
    // Genuine results stay what they are: a PASS cannot be "judged", and judging records owner evidence, never PASS.
    assert.equal(recordOwnerCriterionJudgment(j.id, CANARY_CRITERIA.html).ok, false);
    assert.ok(recordOwnerCriterionJudgment(j.id, CANARY_CRITERIA.twoStep, 'probe.txt shows 1,250/1,250; separate calls accepted from diagnostics').ok);
    assert.equal(ev(CANARY_CRITERIA.twoStep).status, 'BLOCKED'); assert.ok(ev(CANARY_CRITERIA.twoStep).ownerJudgment);
    assert.equal(readiness().canAcceptDespiteWarning, true, 'with the owner\'s specific judgment, acceptance is a recorded warning');
    // OWNER DECISION → COMPLETE: accepting with the criterion unresolved is recorded as such; one acceptance closes the job.
    acceptDespiteWarning(j.id, task().id); assert.equal(task().status, 'done');
    const accepted = ownerAccept(j.id); assert.ok(accepted.ok, accepted.reasons.join('; '));
    assert.equal(J().status, 'done'); assert.equal(reviewNextAction(J()), null);
    assert.equal(ev(CANARY_CRITERIA.twoStep).status, 'BLOCKED', 'acceptance never rewrites an unresolved check as PASS');
    assert.equal(hop, before, 'Review → decision → Complete made no paid call and never re-planned');
    assert.equal(kinds.filter(k => k === 'plan').length, 1);
  } finally { env.restore(); globalThis.fetch = old; }
});
finishEvidenceSuite('v6.8.2.1 · canary production lifecycle · $0');
