// v6.6.6.9 corrective reissue — Workstream A: the Chess smoke's crash seam.
//   A1/A2 strict, fail-closed Runtime-II manifests + benchmark-owned contract
//   A3    worker output + artifact snapshot DURABLE before risky verification
//   A4    $0 recovery: replay verification from hash-matched bytes, no worker call
//   A5    Standalone continuity never uses contained-workspace reconcile
//   A6    diagnostics resolve Standalone Job Files authority
import '../support/setup';
import { strict as assert } from 'node:assert';
import { validateRuntimeManifest, requiredCapabilityErrors } from '../../src/utils/runtimeAuthority';
import { verifyRuntimeBridge, setRuntimeSandboxRunner } from '../../src/utils/runtimeContract';
import { resumeContinuityReason } from '../../src/utils/buildCrew';
import { CHESS_ARTIFACT_FILES } from '../../src/data/chessArtifact';
import { ensureJobsLoaded, setJobs, getJobs, newJob, planJob, runJob, approvePlanRevision, isJobBusy, BUILT_IN_JOB_PRESETS, BUILT_IN_ROLE_PRESETS, roleFromPreset, jobArtifactRecords, type HubJob } from '../../src/utils/hub';
import { exportHubDiagnostics } from '../../src/utils/hubDiagnostics';
import { listJobFiles } from '../../src/utils/jobFiles';
import { idbGet } from '../../src/utils/idb';
import { ensureProjectsLoaded, setProjects } from '../../src/utils/projectStore';
import { vmRuntimeRunner } from '../support/runtimeSandbox';
import { fixtureSeat } from '../support/canary';
import { until } from '../support/fixtures';
import { proves, provesAsync, finishEvidenceSuite } from '../support/evidence';

const LEGACY = '{"maxSpendUsd":0.25,"requests":[{"capability":"model.invoke","model":"grok-4.7"}]}';   // the exact smoke manifest
const GOOD = CHESS_ARTIFACT_FILES.find(f => f.name === 'locai.runtime.json')!.text;
const REQ = { capabilities: ['model.invoke' as const], models: ['grok-4.7'] };

proves({ claim: 'runtime.manifest_contract', id: 'reissue.a.legacy_manifest_fails_closed', evidence: 'production-behavior', sourceRef: 'runtimeAuthority.validateRuntimeManifest / requiredCapabilityErrors' }, () => {
  const v = validateRuntimeManifest(LEGACY);
  assert.equal(v.ok, false);
  assert.ok(v.errors.some(e => /Unknown\/obsolete top-level key "requests"/.test(e)) && v.errors.some(e => /"maxSpendUsd"/.test(e)), 'the obsolete shape is named, not silently dropped');
  assert.ok(v.errors.some(e => /does not declare any capability using the current contract/.test(e)));
  assert.equal(validateRuntimeManifest('not json').ok, false);
  assert.match(validateRuntimeManifest('{"model.invoke":{"models":[],"maxSpendUsd":-1}}').errors.join(' '), /non-empty array[\s\S]*non-negative/);
  assert.match(validateRuntimeManifest('{"model.invoke":{"models":["grok-4.7"],"budget":1}}').errors.join(), /"model\.invoke\.budget" is not part of the current contract/);
  const ok = validateRuntimeManifest(GOOD);
  assert.equal(ok.ok, true, ok.errors.join()); assert.deepEqual(requiredCapabilityErrors(ok.manifest, REQ), []);
  assert.deepEqual(requiredCapabilityErrors(validateRuntimeManifest('{"file.read":{"sources":["artifact"]}}').manifest, REQ), ['Required benchmark capability model.invoke is missing from locai.runtime.json.']);
});

await provesAsync({ claim: 'runtime.manifest_contract', id: 'reissue.a.bridge_requires_model_invoke', evidence: 'production-behavior', sourceRef: 'runtimeContract.verifyRuntimeBridge(required)' }, async () => {
  setRuntimeSandboxRunner(vmRuntimeRunner);
  const withManifest = (text?: string) => CHESS_ARTIFACT_FILES.filter(f => f.name !== 'locai.runtime.json').concat(text === undefined ? [] : [{ name: 'locai.runtime.json', text }]);
  const legacy = await verifyRuntimeBridge(withManifest(LEGACY), 'index.html', 8000, REQ);
  assert.deepEqual([legacy.applies, legacy.passed], [true, false], 'the malformed manifest is a deterministic FAILURE, never "skip"');
  assert.match(legacy.detail, /^Runtime II manifest: [\s\S]*Unknown\/obsolete top-level key "requests"/);
  const missing = await verifyRuntimeBridge(withManifest(undefined), 'index.html', 8000, REQ);
  assert.equal(missing.passed, false); assert.match(missing.detail, /locai\.runtime\.json is missing/, 'file absence with a required capability fails');
  const good = await verifyRuntimeBridge(withManifest(GOOD), 'index.html', 8000, REQ);
  assert.equal(good.passed, true, good.detail);
  setRuntimeSandboxRunner(null);
});

proves({ claim: 'runtime.recovery', id: 'reissue.a.standalone_continuity', evidence: 'production-behavior', sourceRef: 'buildCrew.resumeContinuityReason(authority)' }, () => {
  const task = { taskId: 't', title: 't', attempts: [], filesChanged: [], nextAction: 'x' } as never;
  const drifted = { task, liveFingerprint: 'fp-changed', jobLedger: { workspaceFingerprint: 'fp-old' } as never, workspaceClean: false };
  assert.match(resumeContinuityReason(drifted)!, /contained workspace has changed/, 'a contained repo job still requires reconciliation');
  assert.equal(resumeContinuityReason({ ...drifted, authority: 'standalone-job-files' }), null, 'a Standalone job is never blocked on an impossible reconcile');
});

// ── A3/A4 through the REAL Hub pipeline (fixture seat; no provider) ──
await ensureJobsLoaded(); await ensureProjectsLoaded(); setProjects([]); setJobs([]);
const preset = BUILT_IN_JOB_PRESETS.find(p => p.benchmark === 'chess-vs-grok')!;
const J = (id: string): HubJob => getJobs().find(j => j.id === id)!;
function chessJob(name: string): HubJob {
  const j = newJob(name, '', preset.goal, { ...preset.settings, jobCeilingUsd: 0, reviewPolicy: 'off', reviewGate: false, compactAtEnd: false } as never);
  j.presetName = preset.name; j.benchmarkId = preset.benchmark;
  j.roles = preset.crew.map(n => { const rp = BUILT_IN_ROLE_PRESETS.find(r => r.name === n)!; return roleFromPreset(rp, rp.provider === 'anthropic' ? 'claude-sonnet-5' : 'kimi-k3'); });
  setJobs(prev => [...prev, j]);
  return j;
}
const impl = (j: HubJob) => j.roles.find(r => r.name === 'Implementer')!.id;
let brief = '';
let workerCalls = 0;
const build = (manifest: string) => async (tool: (n: string, a: Record<string, unknown>) => Promise<string>, user: string) => {
  workerCalls++; brief = user;
  for (const f of CHESS_ARTIFACT_FILES) await tool('write_file', { name: f.name, content: f.name === 'locai.runtime.json' ? manifest : f.text, why: 'chess' });
  return 'built';
};
const plan = (j: HubJob) => ({ tasks: [{ title: 'Build Chess vs Grok', detail: 'files', role: impl(j), dependsOn: [], verify: { kind: 'interactive-web' } }] });

await provesAsync({ claim: 'runtime.manifest_contract', id: 'reissue.a.hub_legacy_manifest_fails', evidence: 'production-behavior', sourceRef: 'hub worker brief (canonical manifest) + runTaskChecks runtime bridge (required capabilities)' }, async () => {
  setRuntimeSandboxRunner(vmRuntimeRunner);
  const j = chessJob('Legacy manifest');
  const seat = fixtureSeat({ plan: plan(j), tasks: { 'Build Chess vs Grok': build(LEGACY) } });
  await planJob(seat.deps, j.id); approvePlanRevision(j.id); await runJob(seat.deps, j.id);
  await until(() => !isJobBusy(j.id) && J(j.id).status !== 'running', 'settles', 15000);
  /* v6.8.7.5 Gate 4 — the capability sheet words this line now; the exact benchmark JSON is still in the brief. */
  assert.match(brief, /Write locai\.runtime\.json with EXACTLY this text:[\s\S]*"model\.invoke": \{\s*"models": \[\s*"grok-4\.7"/, 'the benchmark-owned canonical manifest is in the brief as exact JSON');
  const bridge = J(j.id).tasks[0].checkResults?.find(c => c.target === 'runtime bridge');
  assert.equal(bridge?.passed, false, 'the smoke\'s legacy manifest can no longer pass verification');
  assert.match(bridge!.detail!, /Unknown\/obsolete top-level key "requests"/);
  setRuntimeSandboxRunner(null);
});

await provesAsync({ claim: 'runtime.recovery', id: 'reissue.a.durable_before_risky_and_zero_cost_recovery', evidence: 'production-behavior', sourceRef: 'hub.writeOutputCheckpoint (flushJobs) before runTaskChecks; hub.recoverableOutput replay' }, async () => {
  const j = chessJob('Crash seam');
  let durableAtRiskyStep: { checkpoint: boolean; snapshotRecorded: boolean } | null = null;
  // The risky step "crashes the renderer": before failing, inspect what already reached STORAGE.
  setRuntimeSandboxRunner(async () => {
    const stored = JSON.parse(String(await idbGet('hub:jobs'))) as HubJob[];
    const t = stored.find(x => x.id === j.id)!.tasks[0];
    durableAtRiskyStep = { checkpoint: !!t.outputCheckpoint?.files.length, snapshotRecorded: !!t.outputCheckpoint?.artifactId };
    throw new Error('renderer crashed during runtime verification');
  });
  workerCalls = 0;
  const seat = fixtureSeat({ plan: plan(j), tasks: { 'Build Chess vs Grok': build(GOOD) } });
  await planJob(seat.deps, j.id); approvePlanRevision(j.id); await runJob(seat.deps, j.id).catch(() => {});
  await until(() => !isJobBusy(j.id) && J(j.id).status !== 'running', 'settles', 15000);
  assert.deepEqual(durableAtRiskyStep, { checkpoint: true, snapshotRecorded: true }, 'output checkpoint + artifact identity were DURABLE before the risky step');
  assert.equal(workerCalls, 1);
  const before = { rec: jobArtifactRecords(J(j.id))[0], hash: (await import('../../src/utils/interactiveArtifact')).manifestFromNote(J(j.id).artifacts![0].note)!.contentHash, turns: seat.provenance().turns.length };
  // Simulate the reload: the interrupted task is normalized back to runnable, unverified.
  setJobs(prev => prev.map(x => x.id === j.id ? { ...x, status: 'stopped', tasks: x.tasks.map(t => ({ ...t, status: 'todo' as const, verification: undefined, checkResults: undefined })) } : x));
  setRuntimeSandboxRunner(vmRuntimeRunner);
  await runJob(seat.deps, j.id);
  await until(() => !isJobBusy(j.id) && J(j.id).status !== 'running', 'recovers', 15000);
  assert.equal(workerCalls, 1, 'recovery made NO second worker/provider call');
  assert.ok((J(j.id).events ?? []).some(e => e.type === 'recovery.verify-existing' && /no worker call/.test(e.reason ?? '')));
  assert.equal(J(j.id).tasks[0].verification, 'passed', 'the exact existing bytes were verified and settled');
  const after = { rec: jobArtifactRecords(J(j.id))[0], hash: (await import('../../src/utils/interactiveArtifact')).manifestFromNote(J(j.id).artifacts![0].note)!.contentHash };
  assert.equal(jobArtifactRecords(J(j.id)).length, 1, 'the same artifact, not a re-minted one');
  assert.deepEqual([after.rec.id, after.rec.revision, after.hash], [before.rec.id, before.rec.revision, before.hash], 'exact artifact ID, revision and content hash preserved');
  const recoveryTurns=seat.provenance().turns.slice(before.turns);assert.equal(recoveryTurns.length,1);assert.equal(recoveryTurns[0].kind,'criterion-review','approved criterion review is metered separately; no repeated worker or implicit Lead closing review');
  assert.match(J(j.id).closingReviewDeferred?.reason ?? '', /without repeating worker calls[\s\S]*paid model call/, 'the closing review is an explicit owner choice');
  // Breadcrumbs keep the hidden verifier distinct from any owner preview.
  const ev = J(j.id).events ?? [];
  assert.ok(ev.some(e => e.type === 'runtime.verify-started' && /^hidden verification · deterministic stub host · no owner session/.test(e.reason ?? '')));
  assert.ok(!ev.some(e => e.type === 'preview.bootstrap'), 'no owner preview was opened by verification');
  // Checkpoint precedes execution: a still-finalizing revision cannot be previewed.
  const { artifactPreviewAllowed } = await import('../../src/utils/hub');
  const fin = { ...J(j.id), tasks: J(j.id).tasks.map(t => ({ ...t, status: 'doing' as const, outputCheckpoint: undefined })) };
  assert.equal(artifactPreviewAllowed(fin, after.rec.id, after.rec.revision).allowed, false, 'no preview before the output checkpoint is durable');
  assert.equal(artifactPreviewAllowed(J(j.id), after.rec.id, after.rec.revision).allowed, true);
  const seam = (J(j.id).events ?? []).map(e => e.type);
  for (const step of ['task.completed', 'artifact.snapshot-saved', 'runtime.manifest-parsed', 'task.output-checkpoint', 'runtime.verify-started', 'runtime.verify-finished']) assert.ok(seam.includes(step as never), `seam event ${step} recorded (A7)`);
  // Changed bytes are NOT recoverable: the worker genuinely runs again.
  setJobs(prev => prev.map(x => x.id === j.id ? { ...x, status: 'stopped', tasks: x.tasks.map(t => ({ ...t, status: 'todo' as const, verification: undefined, outputCheckpoint: t.outputCheckpoint && { ...t.outputCheckpoint, files: t.outputCheckpoint.files.map(f => ({ ...f, sha256: 'tampered' })) } })) } : x));
  await runJob(seat.deps, j.id);
  await until(() => !isJobBusy(j.id) && J(j.id).status !== 'running', 'reruns', 15000);
  assert.equal(workerCalls, 2, 'only genuinely missing/changed bytes cause a worker run');
  // Changed INPUTS are never recoverable either (e.g. after an upstream repair).
  const { recoverableOutput } = await import('../../src/utils/hub');
  setJobs(prev => prev.map(x => x.id === j.id ? { ...x, tasks: x.tasks.map(t => ({ ...t, status: 'todo' as const, outputCheckpoint: t.outputCheckpoint && { ...t.outputCheckpoint, inputFingerprint: 'in_stale' } })) } : x));
  assert.equal(await recoverableOutput(j.id, J(j.id).tasks[0].id), null, 'a checkpoint produced from different dependency inputs is not replayed');
  setRuntimeSandboxRunner(null);
});

await provesAsync({ claim: 'runtime.recovery', id: 'reissue.a.standalone_diagnostics', evidence: 'production-behavior', sourceRef: 'hubDiagnostics.exportHubDiagnostics ← jobFiles.peekJobFiles + snapshots' }, async () => {
  const j = getJobs().find(x => x.name === 'Crash seam')!;
  await listJobFiles(j.id);
  const d = JSON.parse(exportHubDiagnostics(j.id)) as { fileAuthority: string; files: Array<{ name: string; exists: boolean; authority: string; immutableSnapshot: boolean; text?: string }> };
  assert.equal(d.fileAuthority, 'standalone-job-files');
  const idx = d.files.find(f => f.name === 'index.html')!;
  assert.deepEqual([idx.exists, idx.authority, idx.immutableSnapshot], [true, 'standalone-job-files', true], 'Standalone files exist in Job Files (not falsely exists:false)');
  assert.equal(idx.text, undefined, 'safe diagnostics expose no file bodies');
});

finishEvidenceSuite('v6.6.6.9 reissue — Workstream A (Runtime-II crash seam)');
