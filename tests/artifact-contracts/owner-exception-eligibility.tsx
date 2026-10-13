// v6.8.3.3 Gate B1 — #2 C-01. The owner verification-exception offer is unchanged in LOGIC; its guards are now
// NAMED so a read-only diagnostic can say which one keeps a retained job locked. Fixtures only: the owner's real
// IndexedDB job is not available in this environment and nothing here claims to unlock it.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { readFileSync } from 'node:fs';
import { act } from 'react';
import TestRenderer from 'react-test-renderer';
import { newJob, setJobs, getJobs, ensureJobsLoaded, jobArtifactRecords, type HubJob, acceptArtifactWithExceptions } from '../../src/utils/hub';
import { requestScopedRepair } from '../../src/utils/hubRepair';
import { classifyBlocker } from '../../src/utils/hubJobActions';
import { artifactReviewReadiness, exceptionEligibilityDiagnostic, ownerExceptionFinalization } from '../../src/utils/hubLifecycle';
import { acceptanceApprovalProblems, validateAcceptanceScript } from '../../src/utils/artifactAcceptance';
import { checkInteractiveWeb } from '../../src/utils/artifactChecks';
import { defaultManifest, contentHashOf, encodeManifestNote, stampArtifactNote } from '../../src/utils/interactiveArtifact';
import { ExceptionEligibilityWhy } from '../../src/components/HubWorkspace';
import { proves, provesAsync, finishEvidenceSuite } from '../support/evidence';
import {pinArtifactSnapshot} from '../../src/utils/artifactSnapshots';
await ensureJobsLoaded();

const DIR = 'tests/support/fixtures/tesseract-owner/';
const ALL = ['index.html', 'style.css', 'app.js', 'artifact-manifest.json', 'verification-report.md', 'spending-receipts.json'];
const files = ALL.map(name => ({ name, text: readFileSync(DIR + name, 'utf8') }));
const exported = JSON.parse(readFileSync(DIR + 'locai.job.json', 'utf8'));

/* The eligible synthetic used by owner-verification-exceptions.ts (same shape). */
function synthetic(): HubJob {
  const j = newJob('Owner review', '', 'native offline', { output: 'job' } as never); j.status = 'stopped';
  j.tasks = [{ id: 'root', title: 'Build tesseract', detail: 'Build native artifact', roleId: 'worker', status: 'blocked', verification: 'failed', failureClass: 'verification', note: 'Repair ceiling reached', dependsOn: [], createdBy: 'you', order: 0, spendUsd: 0, artifactExpectation: 'interactive-web',
    checkResults: [{ kind: 'interactive-web', passed: true, detail: 'Native file checks passed' }, { kind: 'acceptance', passed: false, detail: 'Legacy string-count assertion invalid' }] }] as never;
  const three = files.slice(0, 3);
  j.artifacts = [{ id: 'artifact', kind: 'hub-job', ref: 'interactive-web:/artifact', title: 'Tesseract', createdAt: 1, lineage: { jobId: j.id, taskId: 'root' }, note: stampArtifactNote(encodeManifestNote('', { ...defaultManifest('Tesseract', three.map(f => f.name), 'index.html', 3), contentHash: contentHashOf(three) }), 'fail', 'candidate') } as never];
  return j;
}

/* RECONSTRUCTION (not the owner's record): the exported contract, evidence and revision-3 artifact, with the task
   graph the economics ledger names (producer + two repair helpers) in the states the runtime writes at the repair
   ceiling (hubRepair.requestScopedRepair → blocked/verification). Task states are NOT in the export. */
function reconstruction(): HubJob {
  const j = newJob('Tesseract Instrument Mini (reconstruction)', exported.acceptance.contract.goal, 'native offline', { output: 'job' } as never); j.status = 'stopped';
  const rev1 = exported.acceptance.evidence.filter((e: { artifactRevisions: Array<{ revision: number }> }) => e.artifactRevisions[0].revision === 1);
  const base = { roleId: 'worker', dependsOn: [], createdBy: 'you', spendUsd: 0, artifactExpectation: 'interactive-web', checks: [{ kind: 'interactive-web' }, { kind: 'acceptance' }] };
  j.tasks = [
    { ...base, id: 't_mv1fog38_0', title: 'Build Tesseract app', detail: 'Build', order: 0, status: 'review', verification: 'failed',
      checkResults: [{ kind: 'interactive-web', passed: true, detail: 'Native file checks passed' }, ...rev1.map((e: { criterionId: string; status: string; detail: string }) => ({ kind: 'acceptance', target: e.criterionId, passed: false, detail: `${e.criterionId} ${e.status}: ${e.detail}` }))] },
    { ...base, id: 't_repair_mv1fy2zm_hlq', title: 'Verifier repair: Build Tesseract app (attempt 1/2)', detail: 'Repair', order: 0.01, status: 'review', verification: 'failed', repairOfTaskId: 't_mv1fog38_0', repairRootTaskId: 't_mv1fog38_0', repairGeneration: 1 },
    { ...base, id: 't_repair_mv1g1j6j_e49', title: 'Verifier repair: Build Tesseract app (attempt 2/2)', detail: 'Repair', order: 0.02, status: 'blocked', verification: 'failed', failureClass: 'verification', note: 'Repair ceiling reached (2/2)', repairOfTaskId: 't_repair_mv1fy2zm_hlq', repairRootTaskId: 't_mv1fog38_0', repairGeneration: 2 },
  ] as never;
  j.acceptanceContract = exported.acceptance.contract; j.acceptanceEvidence = exported.acceptance.evidence;
  j.artifacts = [{ id: 'art_mv1fxkjk_onlv5', kind: 'hub-job', ref: 'interactive-web:job:x/art_mv1fxkjk_onlv5', title: 'Build Tesseract app', createdAt: 1, lineage: { jobId: j.id, taskId: 't_mv1fog38_0' },
    note: stampArtifactNote(encodeManifestNote('', { ...defaultManifest('Build Tesseract app', ALL, 'index.html', 3), contentHash: '3526af11' }), 'fail', 'candidate') } as never];
  return j;
}
const rec = (j: HubJob) => jobArtifactRecords(j)[0];

proves({ claim: 'artifact.expectation_contract', id: 'v6833.c01.named_guards_equal_offer', evidence: 'production-behavior', sourceRef: 'artifactReviewReadiness → exceptionEligibilityTerms (single conjunction)' }, () => {
  const ok = synthetic();
  assert.equal(artifactReviewReadiness(ok, rec(ok)).canAcceptWithExceptions, true);
  assert.equal(exceptionEligibilityDiagnostic(ok, rec(ok))!.failing.length, 0);
  // Each existing refusal guard now has a NAME, and the offer stays closed exactly when a named guard fails.
  const cases: Array<[string, (j: HubJob) => void]> = [
    ['not-archived', j => { j.archivedAt = 1; }],
    ['job-stopped', j => { j.status = 'running'; }],
    ['verification-only-failures', j => { j.tasks[0].failureClass = 'permission'; }],
    ['interactive-web-producer', j => { j.tasks[0].artifactExpectation = 'code-change'; }],
    ['native-checks-clean', j => { j.tasks[0].checkResults![1].detail = 'Security permission failure'; }],
    ['native-checks-clean', j => { j.tasks[0].checkResults![0].passed = false; }],
    ['no-script-checks', j => { j.tasks[0].checks = [{ kind: 'script', script: 'test' }]; }],
    ['other-work-settled', j => { j.tasks.push({ ...j.tasks[0], id: 'qa', title: 'QA', status: 'todo', artifactExpectation: undefined, checkResults: undefined, failureClass: undefined } as never); }],
    ['no-contained-source', j => { (j.settings as { containedSource?: unknown }).containedSource = { rootId: 'x' }; }],
  ];
  for (const [term, mutate] of cases) {
    const j = synthetic(); mutate(j);
    assert.equal(artifactReviewReadiness(j, rec(j)).canAcceptWithExceptions, false, term);
    assert.ok(exceptionEligibilityDiagnostic(j, rec(j))!.failing.some(t => t.id === term), `${term} is named`);
  }
});

proves({ claim: 'artifact.expectation_contract', id: 'v6833.c01.diagnostic_read_only', evidence: 'production-behavior', sourceRef: 'exceptionEligibilityDiagnostic never mutates' }, () => {
  const j = synthetic(); j.status = 'running'; setJobs([j]);
  const before = JSON.stringify(j);
  const d = exceptionEligibilityDiagnostic(j, rec(j))!;
  assert.equal(d.eligible, false); assert.deepEqual(d.failing.map(t => t.id), ['job-stopped']);
  assert.equal(JSON.stringify(j), before, 'diagnostic changes nothing');
  const accepted = synthetic(); accepted.artifacts![0].note = stampArtifactNote(encodeManifestNote('', { ...defaultManifest('Tesseract', ['index.html'], 'index.html', 3), contentHash: 'x' }), 'fail', 'accepted');
  assert.equal(exceptionEligibilityDiagnostic(accepted, rec(accepted)), null, 'no diagnostic once accepted');
});

proves({ claim: 'artifact.expectation_contract', id: 'v6833.c01.reconstruction_terms', evidence: 'production-behavior', sourceRef: 'exported revision-3 contract/evidence/bytes → exceptionEligibilityTerms' }, () => {
  // The exported bytes ARE revision 3 and pass native validity — the write-path gate is not the blocker.
  assert.equal(contentHashOf(files), '3526af11');
  assert.ok(checkInteractiveWeb({ files, manifest: defaultManifest('Build Tesseract app', ALL, 'index.html', 3) }).every(c => c.passed));
  const j = reconstruction();
  const d = exceptionEligibilityDiagnostic(j, rec(j))!;
  // Evidence-side terms are satisfied by the real exported data.
  for (const id of ['revision-evidence', 'pinned-revision', 'verification-not-passing', 'interactive-web-producer', 'native-checks-clean'])
    assert.ok(d.terms.find(t => t.id === id)!.ok, id);
  // Under the runtime's own ceiling states the reconstruction is ELIGIBLE. The owner's locked record must therefore
  // differ in a task-state term; the read-only diagnostic names it on the owner's Mac. (Not a claim about that record.)
  assert.equal(d.eligible, true);
  // Plausible divergences the export cannot rule out, each named rather than guessed:
  const qa = reconstruction(); qa.tasks.push({ ...qa.tasks[0], id: 'vv', title: 'Verify Tesseract', status: 'blocked', failureClass: undefined, artifactExpectation: undefined, repairOfTaskId: undefined, checkResults: undefined } as never);
  assert.deepEqual(exceptionEligibilityDiagnostic(qa, rec(qa))!.failing.map(t => t.id), ['other-work-settled']);
  const inconclusive = reconstruction(); inconclusive.tasks[2].failureClass = 'verification-unavailable';
  assert.ok(exceptionEligibilityDiagnostic(inconclusive, rec(inconclusive))!.failing.some(t => t.id === 'verification-only-failures'));
});

proves({ claim: 'artifact.expectation_contract', id: 'v6833.c01.contract_defect_disclosed_not_rewritten', evidence: 'production-behavior', sourceRef: 'acceptanceApprovalProblems on the exported approved contract' }, () => {
  const problems = acceptanceApprovalProblems(exported.acceptance.contract);
  for (const id of ['ac1', 'ac2', 'ac3', 'ac4']) assert.ok(problems.some(p => p.startsWith(id) && /count expects/.test(p)), id);
  // ac1 carries a second defect behind the first: even typed correctly, a positive count of the inlined <link> is refused.
  const ac1 = exported.acceptance.contract.criteria.find((c: { id: string }) => c.id === 'ac1').script.map((s: { expected?: unknown }) => s.expected === '1' ? { ...s, expected: 1 } : s.expected === '0' ? { ...s, expected: 0 } : s);
  assert.throws(() => validateAcceptanceScript(ac1, 'ac1'), /inlined in the assembled preview/);
  // Recorded results stay exactly FAIL; nothing relabels them.
  assert.ok(exported.acceptance.evidence.every((e: { status: string }) => e.status === 'FAIL'));
});

await provesAsync({ claim: 'artifact.expectation_contract', id: 'v6833.c01.why_disclosure_mount', evidence: 'production-mount', sourceRef: 'HubWorkspace ExceptionEligibilityWhy' }, async () => {
  const j = reconstruction(); j.tasks.push({ ...j.tasks[0], id: 'vv', title: 'Verify Tesseract', status: 'blocked', failureClass: undefined, artifactExpectation: undefined, repairOfTaskId: undefined, checkResults: undefined } as never);
  let r!: TestRenderer.ReactTestRenderer;
  await act(async () => { r = TestRenderer.create(<ExceptionEligibilityWhy job={j} artifact={rec(j)} />); });
  const d = r.root.find(n => n.type === 'details');
  assert.equal(d.props['data-exception-eligibility'], 'other-work-settled');
  assert.equal(r.root.findAll(n => n.type === 'button').length, 0, 'read-only: no action is offered');
  const text = JSON.stringify(r.toJSON());
  assert.match(text, /Verify Tesseract · blocked/); assert.match(text, /count expects/);
  const ok = synthetic(); let r2!: TestRenderer.ReactTestRenderer;
  await act(async () => { r2 = TestRenderer.create(<ExceptionEligibilityWhy job={ok} artifact={rec(ok)} />); });
  assert.equal(r2.toJSON(), null, 'eligible jobs show the existing action instead');
});
proves({ claim: 'artifact.expectation_contract', id: 'v6833.c01.repair_ceiling_is_verification_blocker', evidence: 'production-behavior', sourceRef: 'hubRepair.requestScopedRepair ceiling → task.blockerClass → hubJobActions.classifyBlocker' }, () => {
  // Real ceiling path: a failed task whose lineage already used both repairs.
  const j = reconstruction(); j.tasks[2] = { ...j.tasks[2], status: 'review', failureClass: undefined, note: undefined } as never; setJobs([j]);
  assert.equal(requestScopedRepair(j.id, j.tasks[2].id), null, 'ceiling reached: no third repair');
  const halted = getJobs()[0].tasks[2];
  assert.equal(halted.status, 'blocked'); assert.match(halted.note ?? '', /Repair ceiling reached/);
  const b = classifyBlocker(halted, getJobs()[0]);
  assert.equal(b.blockerClass, 'verification', 'a repair ceiling is a verification halt, not a spend ceiling');
  assert.equal(b.resolution, 'repair'); assert.equal(b.retryable, false);
  // Records saved by v6.8.3.2 (no persisted class) classify the same way from their failure class.
  const legacy = { ...halted, blockerClass: undefined };
  assert.equal(classifyBlocker(legacy, getJobs()[0]).blockerClass, 'verification');
  // Real spend halts are untouched.
  assert.equal(classifyBlocker({ ...legacy, failureClass: 'role-budget', note: 'Role ceiling reached' }, getJobs()[0]).blockerClass, 'spend-policy');
});
await provesAsync({claim:'artifact.expectation_contract',id:'v6833.corrective_exported_tesseract_with_idle_verifier',evidence:'production-behavior',sourceRef:'exported revision-3 evidence and bytes + explicitly reconstructed pending V&V → owner finalization'},async()=>{
 const j=reconstruction(); j.totalUsd=0.314;
 j.roles.push({id:'qa',kind:'worker',name:'V&V',provider:'kimi',model:'kimi-k3',ceilingUsd:0,tools:{},canWrite:false,brief:''} as never);
 j.tasks.push({id:'qa',title:'Verify Tesseract',roleId:'qa',status:'todo',dependsOn:['t_mv1fog38_0'],detail:'Review delivered artifact',createdBy:'you',order:1,spendUsd:0} as never);
 const artifact=rec(j);const before=JSON.stringify(j.acceptanceEvidence);setJobs([j]);await pinArtifactSnapshot(artifact.id,3,files);
 assert.equal(artifactReviewReadiness(j,artifact).canAcceptWithExceptions,false);
 assert.equal(ownerExceptionFinalization(j,artifact).eligible,true);
 assert.equal((await acceptArtifactWithExceptions(j.id,artifact.id,'Manually inspected the original Tesseract deliverable','Host scripts have malformed count expectations',true)).ok,true);
 const accepted=getJobs()[0];assert.equal(accepted.objectiveDisposition,'accepted-with-exceptions');assert.equal(accepted.totalUsd,0.314);assert.equal(JSON.stringify(accepted.acceptanceEvidence),before);assert.equal(jobArtifactRecords(accepted)[0].verification,'fail');assert.equal(accepted.tasks.find(t=>t.id==='qa')!.finalOutcome,'abandoned');
});
finishEvidenceSuite('C-01 named owner-exception guards, read-only diagnostic, exported revision-3 reconstruction · zero paid calls');
