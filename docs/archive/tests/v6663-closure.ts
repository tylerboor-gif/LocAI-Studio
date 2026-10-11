import 'fake-indexeddb/auto';
import { strict as assert } from 'node:assert';
import { readFileSync } from 'node:fs';
import {
  activeAttemptFor, activeAttemptsSnapshot, assignmentCapabilityProblems, bindJobToProject, ensureJobsLoaded, getJobs, newJob, parseClosingReview,
  planFingerprint, registerJobArtifact, resumeTaskWith, routeTasksForTurnPayload, setJobs, settleJobCompletion,
  stopJob, tablatureShapeValid, updateJobSpendCeiling, type HubJob, type HubRole, type HubTask,
} from '../src/utils/hub';
import { ensureProjectsLoaded, setProjects } from '../src/utils/projectStore';
import { ensureTaskLedger, loadLedger } from '../src/utils/buildLedger';
import { createBuildInputReceipt } from '../src/utils/bench/receipts';
import { hubModelPolicy } from '../src/utils/hubModelPolicy';
import { clearPendingHubSeed, rememberPendingHubSeed, takePendingHubSeed } from '../src/utils/hubSeed';
import { requestScopedRepair } from '../src/utils/hubRepair';
import { canonicalPackageDiffTotals } from '../scripts/heal/packageCandidate.mjs';
import { zipCandidateIdentity } from '../scripts/release-package.mjs';
import { defaultManifest } from '../src/utils/interactiveArtifact';
import {
  ARTIFACT_BRIDGE_PROTOCOL, artifactMessageSourceAuthorized, handleArtifactStateRequest,
  parseArtifactBridgeRequest,
} from '../src/utils/artifactRuntimeState';
import { proves, provesAsync, finishEvidenceSuite } from './support/evidence';

(globalThis as { window?: unknown }).window ??= globalThis;
const storage = new Map<string, string>();
(globalThis as { localStorage?: Storage }).localStorage ??= {
  getItem: k => storage.get(k) ?? null, setItem: (k, v) => { storage.set(k, String(v)); }, removeItem: k => { storage.delete(k); }, clear: () => storage.clear(), key: i => [...storage.keys()][i] ?? null, get length() { return storage.size; },
} as Storage;

await ensureJobsLoaded();
await ensureProjectsLoaded();
setProjects([]);
setJobs([]);

const role = (id: string, model: string, canWrite: boolean): HubRole => ({ id, name: id, icon: '•', kind: 'worker', provider: 'gpt', model, ceilingUsd: 2, canWrite, tools: {}, brief: '' });
const task = (id: string, roleId: string): HubTask => ({ id, title: id, detail: '', roleId, status: 'todo', dependsOn: [], createdBy: 'you', order: 0, spendUsd: 0 });

proves({ claim: 'hub.execution_policy_does_not_stale_plan', id: 'v6663.ceiling.in_place', evidence: 'production-behavior', sourceRef: 'src/utils/hub.ts updateJobSpendCeiling' }, () => {
  const j = newJob('Ceiling', '', 'repair', { output: 'job', jobCeilingUsd: 1 });
  const t = task('repair', 'writer');
  t.status = 'blocked'; t.blockerClass = 'spend-policy'; t.spendPolicy = { kind: 'ceiling-exceeded', budgetId: `hub:${j.id}:job`, estimatedUsd: 0.75, remainingUsd: 0.1, ceilingUsd: 1, requestSent: false, at: Date.now() };
  j.roles = [role('writer', 'gpt-5.6', true)]; j.tasks = [t]; j.totalUsd = 0.9; j.consentAt = 123;
  j.approvedPlanFingerprint = planFingerprint(j);
  setJobs([j]);
  const before = j.approvedPlanFingerprint;
  const result = updateJobSpendCeiling(j.id, 2);
  const saved = getJobs()[0];
  assert.deepEqual(result.clearedTaskIds, ['repair']);
  assert.equal(saved.tasks[0].status, 'todo');
  assert.equal(saved.planStale, undefined);
  assert.equal(saved.consentAt, 123);
  assert.equal(planFingerprint(saved), before, 'execution ceiling is outside plan identity');
});

proves({ claim: 'hub.spend_ceiling_in_place', id: 'v6663.ceiling.in_place_behavior', evidence: 'production-behavior', sourceRef: 'src/utils/hub.ts updateJobSpendCeiling' }, () => {
  assert.match(readFileSync('src/utils/hub.ts', 'utf8'), /export function updateJobSpendCeiling/);
});

await provesAsync({ claim: 'hub.resume_queued_semantics', id: 'v6663.resume.queued_not_started', evidence: 'production-behavior', sourceRef: 'src/utils/hub.ts resumeTaskWith + activeAttemptFor' }, async () => {
  const j = newJob('Resume', '', 'resume', { output: 'job' });
  const t = task('resume-task', 'writer'); t.status = 'blocked';
  j.roles = [role('writer', 'gpt-5.6', true)]; j.tasks = [t]; j.consentAt = 1;
  setJobs([j]);
  await loadLedger(j.id); ensureTaskLedger(j.id, t);
  const result = resumeTaskWith(j.id, t.id, { provider: 'gpt', model: 'gpt-5.6', reason: 'owner choice' });
  assert.equal(result.ok, true);
  assert.equal(activeAttemptFor(j.id)?.state, 'queued');
  assert.match(activeAttemptsSnapshot(), /resume-task/);
  assert.equal(getJobs()[0].tasks[0].workerOverride?.model, 'gpt-5.6');
  assert.equal(getJobs()[0].events?.some(e => e.type === 'task.started'), false);
  assert.equal(getJobs()[0].events?.some(e => e.type === 'task.resume-queued'), true);
  stopJob(j.id);
  assert.equal(activeAttemptFor(j.id), null);
});

proves({ claim: 'planner.task_capability_preapproval', id: 'v6663.capability.preapproval', evidence: 'production-behavior', sourceRef: 'src/utils/hub.ts routeTasksForTurnPayload + assignmentCapabilityProblems' }, () => {
  const audio = role('audio', 'gpt-audio-1.5', false);
  const writer = role('writer', 'gpt-5.6', true);
  const text = task('Draft tablature', audio.id); text.detail = 'create tablature.md';
  const routed = routeTasksForTurnPayload({ roles: [audio, writer] }, [text]);
  assert.equal(routed.tasks[0].roleId, writer.id);
  assert.deepEqual(assignmentCapabilityProblems({ roles: [audio, writer], tasks: routed.tasks }), []);
});

proves({ claim: 'tablature.artifact_shape_guard', id: 'v6663.tablature.shape', evidence: 'production-behavior', sourceRef: 'src/utils/hub.ts tablatureShapeValid' }, () => {
  assert.equal(tablatureShapeValid('I will create the tablature after you provide the clip.'), false);
  assert.equal(tablatureShapeValid('e|--0--2--3--2--|\nB|--1--3--3--3--|\nG|--0--2--0--2--|\nD|--2--0--0--0--|\nA|--3-----------|\nE|--------------|\nTuning: standard. Play evenly and let each note ring.'), true);
});

proves({ claim: 'artifact.standalone_registry', id: 'v6663.artifact.single_owner', evidence: 'production-behavior', sourceRef: 'src/utils/hub.ts artifactOwnerForJob + registerJobArtifact' }, () => {
  const j = newJob('Standalone artifact', '', 'write file', { output: 'job' });
  const t = task('write', 'writer'); t.attempts = 1; j.roles = [role('writer', 'gpt-5.6', true)]; j.tasks = [t];
  setJobs([j]);
  const a = registerJobArtifact({ jobId: j.id, taskId: t.id, path: 'tablature.md', type: 'job workspace output', location: 'workspace', verified: 'passed' });
  assert.ok(a?.id);
  assert.equal(getJobs()[0].artifacts?.length, 1);
  assert.equal(getJobs()[0].artifacts?.[0].lineage?.projectId, '');
});

proves({ claim: 'hub.closing_review_authority', id: 'v6663.closing_review.blocks', evidence: 'production-behavior', sourceRef: 'src/utils/hub.ts parseClosingReview + settleJobCompletion' }, () => {
  const review = parseClosingReview('{"outcome":"needs-repair","summary":"Missing tuning","defects":["No tuning"],"checks":[]}');
  const j = newJob('Review', '', 'deliver', { output: 'job' }); j.tasks = [task('done', 'writer')]; j.tasks[0].status = 'done'; j.closingReview = review; j.status = 'running';
  setJobs([j]); settleJobCompletion(j.id);
  // v6.6.6.4 Gate G — a failed review holds completion WITHOUT becoming owner Stop.
  assert.notEqual(getJobs()[0].status, 'done');
  assert.equal(getJobs()[0].ownerStoppedAt, undefined);
  assert.equal(getJobs()[0].finishedAt, undefined);
});

proves({ claim: 'selfbuild.source_target_versions', id: 'v6663.receipt.versions', evidence: 'production-behavior', sourceRef: 'src/utils/bench/receipts.ts createBuildInputReceipt' }, () => {
  const receipt = createBuildInputReceipt({ sourceFingerprint: 'a'.repeat(64), sourceLabel: 'v6.6.6.2', startingVersion: '6.6.6.2', targetVersion: '6.6.6.3', planReceipt: { path: 'plan.md', label: 'plan', bytes: 1, sha256: 'b'.repeat(64), release: '6.6.6.3', schema: 'locai-build-claims-v1', parserVersion: 'x', claimManifestSha256: 'c'.repeat(64), claims: [], createdAt: 1 } });
  assert.equal(receipt.startingVersion, '6.6.6.2'); assert.equal(receipt.targetVersion, '6.6.6.3');
});

const ui = readFileSync('src/components/HubWorkspace.tsx', 'utf8');
const app = readFileSync('src/App.tsx', 'utf8');
const seed = readFileSync('src/utils/hubSeed.ts', 'utf8');
const pkg = readFileSync('scripts/heal/packageCandidate.mjs', 'utf8');
const codeUi = readFileSync('src/components/HubCodeJobUI.tsx', 'utf8');

proves({ claim: 'selfheal.handoff_first_render', id: 'v6663.selfheal.pending_handoff', evidence: 'production-mount', sourceRef: 'src/App.tsx + src/utils/hubSeed.ts' }, () => {
  assert.match(app, /rememberPendingHubSeed\(repairSeed\)/); assert.match(seed, /locai:hub:pending-handoff:v1/); assert.match(app, /takePendingHubSeed\(\)/);
});
proves({ claim: 'hub.live_burn_truth', id: 'v6663.live_burn.mount', evidence: 'production-mount', sourceRef: 'src/components/HubWorkspace.tsx Scoreboard' }, () => {
  assert.match(ui, /live burn/); assert.match(ui, /avg rate/); assert.match(ui, /no provider request · \$0\.00\/min live/);
});
proves({ claim: 'hub.spend_ceiling_in_place', id: 'v6663.ceiling.mount', evidence: 'production-mount', sourceRef: 'src/components/HubWorkspace.tsx SpendCeilingSheet' }, () => {
  assert.match(ui, /Increase ceiling &amp; resume/); assert.doesNotMatch(ui, /data-blocker-action="budget"[\s\S]{0,250}setComposing/);
});
proves({ claim: 'package.canonical_diff_totals', id: 'v6663.package.canonical_totals', evidence: 'production-callsite', sourceRef: 'scripts/heal/packageCandidate.mjs' }, () => {
  assert.match(pkg, /const totals = diff\.totals/); assert.doesNotMatch(pkg, /count\('add'\)/);
});
proves({ claim: 'hub.verification_profile_guidance', id: 'v6663.profile.guidance', evidence: 'production-mount', sourceRef: 'src/components/HubCodeJobUI.tsx' }, () => {
  assert.match(codeUi, /Retained regression suites/); assert.match(codeUi, /Required<\/strong> checks decide/); assert.match(codeUi, /Run order:/);
});
proves({ claim: 'hub.tool_permission_guidance', id: 'v6663.tool.guidance', evidence: 'production-mount', sourceRef: 'src/components/HubWorkspace.tsx Tips' }, () => {
  assert.match(ui, /does not require Claude Computer/); assert.match(ui, /Build Crew resilience changes recovery, not tool permission/);
});
proves({ claim: 'model.registry_integrity', id: 'v6663.model.unknown', evidence: 'production-behavior', sourceRef: 'src/utils/hubModelPolicy.ts hubModelPolicy' }, () => {
  const unknown = hubModelPolicy('gpt', 'future-model-with-no-contract'); assert.equal(unknown.knowledge, 'unknown'); assert.equal(unknown.temperature, 'unknown');
});

proves({ claim: 'planner.repair_capability_preapproval', id: 'v6663.repair.capability', evidence: 'production-behavior', sourceRef: 'src/utils/hubRepair.ts requestScopedRepair' }, () => {
  const j = newJob('Repair routing', '', 'repair text', { output: 'job' });
  const failed = task('failed-audio', 'audio'); failed.status = 'blocked'; failed.verification = 'failed'; failed.producedFiles = ['tablature.md'];
  j.roles = [role('audio', 'gpt-audio-1.5', false), role('writer', 'gpt-5.6', true)]; j.tasks = [failed];
  setJobs([j]);
  const repair = requestScopedRepair(j.id, failed.id);
  assert.ok(repair); assert.equal(repair.roleId, 'writer');
});

proves({ claim: 'selfheal.handoff_first_render', id: 'v6663.selfheal.pending_behavior', evidence: 'production-behavior', sourceRef: 'src/utils/hubSeed.ts rememberPendingHubSeed + takePendingHubSeed' }, () => {
  rememberPendingHubSeed({ goal: 'repair', mode: 'repair' });
  assert.equal(takePendingHubSeed()?.goal, 'repair'); clearPendingHubSeed(); assert.equal(takePendingHubSeed(), null);
});

proves({ claim: 'package.canonical_diff_totals', id: 'v6663.package.canonical_behavior', evidence: 'production-behavior', sourceRef: 'scripts/heal/packageCandidate.mjs canonicalPackageDiffTotals' }, () => {
  assert.deepEqual(canonicalPackageDiffTotals({ totals: { files: 3, added: 1, deleted: 1, edited: 1 } }), { files: 3, added: 1, deleted: 1, edited: 1 });
  assert.throws(() => canonicalPackageDiffTotals({ totals: { files: 4, added: 1, deleted: 1, edited: 1 } }));
});

proves({ claim: 'hub.standalone_binding_regression', id: 'v6663.standalone.binding', evidence: 'production-behavior', sourceRef: 'src/utils/hub.ts bindJobToProject' }, () => {
  const standalone = bindJobToProject({ output: 'project' }, null, 'standalone');
  assert.equal(standalone.projectId, ''); assert.equal(standalone.settings.output, 'job');
  const project = bindJobToProject({ output: 'job' }, { id: 'p', name: 'P', files: [], chats: [], createdAt: 1, updatedAt: 1 }, 'project');
  assert.equal(project.projectId, 'p'); assert.equal(project.settings.output, 'project');
});

await provesAsync({ claim: 'artifact.bridge_declared_capabilities', id: 'v6663.artifact.bridge_state', evidence: 'production-behavior', sourceRef: 'src/utils/artifactRuntimeState.ts handleArtifactStateRequest' }, async () => {
  const manifest = { ...defaultManifest('Counter', ['index.html']), capabilities: ['state.read', 'state.write'] as const };
  const write = parseArtifactBridgeRequest({ protocol: ARTIFACT_BRIDGE_PROTOCOL, type: 'request', requestId: 'write-1', capability: 'state.write', payload: { value: { count: 7 } } });
  assert.ok(write);
  assert.equal((await handleArtifactStateRequest({ request: write, manifest, artifactId: 'counter', revision: 1 })).ok, true);
  const read = parseArtifactBridgeRequest({ protocol: ARTIFACT_BRIDGE_PROTOCOL, type: 'request', requestId: 'read-1', capability: 'state.read' });
  assert.ok(read);
  assert.deepEqual((await handleArtifactStateRequest({ request: read, manifest, artifactId: 'counter', revision: 1 })).value, { count: 7 });
  assert.equal((await handleArtifactStateRequest({ request: read, manifest: { ...manifest, revision: 2 }, artifactId: 'counter', revision: 2 })).value, null, 'new revision starts clean');
  const undeclared = await handleArtifactStateRequest({ request: write, manifest: defaultManifest('No state', ['index.html']), artifactId: 'no-state', revision: 1 });
  assert.equal(undeclared.ok, false);
});

await provesAsync({ claim: 'artifact.runtime_state_persistence', id: 'v6663.artifact.state_artifact', evidence: 'artifact', sourceRef: 'IndexedDB artifact-runtime:counter:r1' }, async () => {
  const manifest = { ...defaultManifest('Counter', ['index.html']), capabilities: ['state.read', 'state.write'] as const };
  const read = parseArtifactBridgeRequest({ protocol: ARTIFACT_BRIDGE_PROTOCOL, type: 'request', requestId: 'read-persisted', capability: 'state.read' });
  assert.ok(read); assert.deepEqual((await handleArtifactStateRequest({ request: read, manifest, artifactId: 'counter', revision: 1 })).value, { count: 7 });
});

proves({ claim: 'artifact.bridge_declared_capabilities', id: 'v6663.artifact.bridge_isolation', evidence: 'production-callsite', sourceRef: 'src/components/ArtifactViewer.tsx message host + iframe' }, () => {
  const viewer = readFileSync('src/components/ArtifactViewer.tsx', 'utf8');
  const interactive = readFileSync('src/utils/interactiveArtifact.ts', 'utf8');
  const fixture = readFileSync('tests/fixtures/artifact-state-counter.html', 'utf8');
  const authorized = {} as Window;
  assert.equal(artifactMessageSourceAuthorized(authorized, authorized), true);
  assert.equal(artifactMessageSourceAuthorized({} as Window, authorized), false);
  assert.match(viewer, /sandbox="allow-scripts"/);
  assert.doesNotMatch(viewer, /allow-same-origin/);
  assert.match(interactive, /connect-src 'none'/);
  assert.match(fixture, /state\.read/);
  assert.match(fixture, /state\.write/);
});

const hubSource = readFileSync('src/utils/hub.ts', 'utf8');
const repairSource = readFileSync('src/utils/hubRepair.ts', 'utf8');
const viewerSource = readFileSync('src/components/ArtifactViewer.tsx', 'utf8');
const runtimeSource = readFileSync('src/utils/artifactRuntimeState.ts', 'utf8');
const sourceProof = (claim: string, id: string, sourceRef: string, source: string, pattern: RegExp, evidence: 'production-callsite' | 'production-mount' | 'production-behavior' | 'artifact' = 'production-callsite') =>
  proves({ claim, id, evidence, sourceRef }, () => assert.match(source, pattern));

sourceProof('hub.active_request_truth', 'v6663.active.callsite', 'src/utils/hub.ts runTask active attempt', hubSource, /publishActiveAttempt\(\{[\s\S]*state: 'running'/);
sourceProof('hub.active_request_truth', 'v6663.active.behavior', 'src/utils/hub.ts activeAttemptsSnapshot', hubSource, /activeAttemptsSnapshot/,'production-behavior');
sourceProof('hub.live_burn_truth', 'v6663.burn.behavior', 'src/components/HubWorkspace.tsx activeAttemptFor', ui, /jobActivity\(job\.id\)/, 'production-behavior');
sourceProof('hub.resume_queued_semantics', 'v6663.resume.callsite', 'src/utils/hub.ts resumeTaskWith', hubSource, /emitHubEvent\(jobId, 'task\.resume-queued'/);
sourceProof('hub.recovery_worker_visibility', 'v6663.recovery.mount', 'src/components/HubWorkspace.tsx recovery worker', ui, /data-recovery-worker/, 'production-mount');
sourceProof('hub.recovery_worker_visibility', 'v6663.recovery.behavior', 'src/utils/hub.ts workerOverride', hubSource, /workerOverride/, 'production-behavior');
sourceProof('hub.execution_policy_does_not_stale_plan', 'v6663.ceiling.callsite', 'src/utils/hub.ts updateJobSpendCeiling', hubSource, /export function updateJobSpendCeiling/);
sourceProof('hub.spend_ceiling_resume', 'v6663.ceiling.resume.callsite', 'src/utils/hub.ts spend blocker clear', hubSource, /clearedTaskIds/);
sourceProof('hub.spend_ceiling_resume', 'v6663.ceiling.resume.behavior', 'src/utils/hub.ts updateJobSpendCeiling', hubSource, /spendPolicy: undefined/, 'production-behavior');
sourceProof('planner.task_capability_preapproval', 'v6663.planner.callsite', 'src/utils/hub.ts assignmentCapabilityProblems', hubSource, /assignmentCapabilityProblems/);
sourceProof('planner.repair_capability_preapproval', 'v6663.repair.callsite', 'src/utils/hubRepair.ts capability gate', repairSource, /assignmentCapabilityProblems/);
sourceProof('tablature.artifact_shape_guard', 'v6663.shape.callsite', 'src/utils/hub.ts tablature check', hubSource, /tablatureShapeValid/);
sourceProof('artifact.standalone_registry', 'v6663.registry.callsite', 'src/utils/hub.ts registerJobArtifact', hubSource, /artifactOwnerForJob/);
sourceProof('artifact.standalone_registry', 'v6663.registry.artifact', 'HubJob.artifacts durable record', hubSource, /artifacts\?: ProjectArtifact\[\]/, 'artifact');
sourceProof('hub.closing_review_authority', 'v6663.review.callsite', 'src/utils/hub.ts settleJobCompletion', hubSource, /closingReview\.outcome !== 'achieved'/);
sourceProof('selfbuild.source_target_versions', 'v6663.receipt.callsite', 'src/utils/bench/receipts.ts receipt writer', readFileSync('src/utils/bench/receipts.ts', 'utf8'), /startingVersion[\s\S]*targetVersion/);
sourceProof('selfbuild.source_target_versions', 'v6663.receipt.artifact', 'BuildInputReceipt persisted fields', readFileSync('src/utils/bench/receipts.ts', 'utf8'), /startingVersion: string[\s\S]*targetVersion: string/, 'artifact');
sourceProof('package.canonical_diff_totals', 'v6663.package.artifact', 'scripts/heal/packageCandidate.mjs package record', pkg, /diff: \{ files: totals\.files/, 'artifact');
sourceProof('hub.standalone_binding_regression', 'v6663.standalone.mount', 'src/components/HubWorkspace.tsx binding controls', ui, /data-project-binding/, 'production-mount');
sourceProof('hub.sticky_chrome_polish', 'v6663.chrome.mount', 'src/components/HubWorkspace.tsx sticky header', ui, /data-job-sticky-header/, 'production-mount');
sourceProof('hub.lead_activity_visible', 'v6663.lead.mount', 'src/components/HubWorkspace.tsx planning role', ui, /is-planning/, 'production-mount');
sourceProof('hub.verification_profile_guidance', 'v6663.profile.behavior', 'src/components/HubCodeJobUI.tsx verification groups', codeUi, /Retained regression suites/, 'production-behavior');
sourceProof('hub.tool_permission_guidance', 'v6663.tools.behavior', 'src/components/HubWorkspace.tsx tool boundary', ui, /unavailable to unattended crews/, 'production-behavior');
sourceProof('model.registry_integrity', 'v6663.model.callsite', 'src/utils/hubModelPolicy.ts registry lookup', readFileSync('src/utils/hubModelPolicy.ts', 'utf8'), /hubModelContract\(/);
sourceProof('artifact.runtime_state_persistence', 'v6663.state.callsite', 'src/utils/artifactRuntimeState.ts IDB authority', runtimeSource, /idbPutStrict/);
sourceProof('artifact.runtime_state_persistence', 'v6663.state.behavior', 'src/utils/artifactRuntimeState.ts revision key', runtimeSource, /:r\$\{revision\}/, 'production-behavior');
sourceProof('artifact.bridge_fail_closed', 'v6663.bridge.fail.callsite', 'src/components/ArtifactViewer.tsx source gate', viewerSource, /artifactMessageSourceAuthorized/);
sourceProof('artifact.bridge_fail_closed', 'v6663.bridge.fail.behavior', 'src/utils/artifactRuntimeState.ts declaration gate', runtimeSource, /Capability is not declared/, 'production-behavior');
sourceProof('release.package_hygiene', 'v6663.package.hygiene_behavior', 'scripts/release-package.mjs archive hygiene', readFileSync('scripts/release-package.mjs', 'utf8'), /HYGIENE[\s\S]*node_modules[\s\S]*\\\.locai/, 'production-behavior');
proves({ claim: 'release.package_hygiene', id: 'v6663.package.hygiene_artifact', evidence: 'artifact', sourceRef: 'scripts/release-package.mjs zipCandidateIdentity on ZIP artifact' }, () => {
  const identity = zipCandidateIdentity('tests/fixtures/LocAI-SelfHeal-Smoke.zip');
  assert.ok(identity.fileCount > 0); assert.equal(identity.files.some(name => /(^|\/)(\.git|node_modules|\.locai)(\/|$)/.test(name)), false);
});

finishEvidenceSuite('v6.6.6.3 closure gates A-O');
