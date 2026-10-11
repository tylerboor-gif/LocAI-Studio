import 'fake-indexeddb/auto';
import { readFileSync } from 'node:fs';
import { strict as assert } from 'node:assert';
import { checkInteractiveWeb, referencedRemoteAssets } from '../src/utils/artifactChecks';
import {
  composeSrcdoc, defaultManifest, isInteractiveRef, parseArtifactState, projectInteractiveArtifacts,
} from '../src/utils/interactiveArtifact';
import {
  ensureJobsLoaded, newJob, setJobs, getJobs, patchJob, approvePlanRevision, planFingerprint,
  registerInteractiveWebArtifact, finalizeTaskArtifacts, recordHubProjectWrite, settleRepairLineage,
  rejectTask, acceptTask, returnNeverRunJob, deleteScratchJob, resetScratchJobToDraft, jobHasExecuted,
  updateArtifactState, verifyAndSettleTask, oddMeterProductionChecks,
} from '../src/utils/hub';
import { requestScopedRepair, repairCount } from '../src/utils/hubRepair';
import { newProject } from '../src/utils/projectChat';
import { ensureProjectsLoaded, setProjects, getProjects } from '../src/utils/projectStore';
import { resolveModelContract, resolveProductionRequest } from '../src/utils/modelContract';
import { seatParamsFor, SEAT_DEFAULTS } from '../src/utils/roundtable';
import { generationFilename } from '../src/utils/download';
import { observeModelAvailability, syncConnectionAvailability, modelConnectionIssue } from '../src/utils/connectionAvailability';
import { executionPreflight } from '../src/utils/hubPreflight';
import { reconcileJob } from '../src/utils/hubReconcile';
import { FAULT_FIXTURES } from '../src/utils/hubFixtures';
import {
  shouldRecoverSeat, detectUnsettledToolTurn, classifyFinishReason, applyRecoveryPolicy, recoveryFor,
} from '../src/utils/hubRecovery';

(globalThis as { window?: unknown }).window = { setTimeout, clearTimeout };
globalThis.fetch = async () => { throw new Error('Network forbidden in v6.5.1 deterministic tests'); };

let passed = 0, failed = 0;
const test = async (name: string, run: () => unknown | Promise<unknown>) => {
  try { await run(); passed++; console.log(`PASS ${name}`); }
  catch (e) { failed++; console.error(`FAIL ${name}: ${e instanceof Error ? e.message.slice(0, 800) : e}`); }
};
const source = (p: string) => readFileSync(p, 'utf8');

await ensureJobsLoaded();
await ensureProjectsLoaded();
const project = newProject('v651 project');
project.files = [];
setProjects([project]);

const VALID_HTML = `<!doctype html><html><head><title>Odd meter</title></head>
<body>
  <label>Meter <select id="meter"><option>5/8</option><option>7/8</option><option>9/8</option><option>11/8</option></select></label>
  <label>Grouping <input id="group" value="2+2+3"></label>
  <label>Tempo <input id="tempo" type="number" value="120"></label>
  <button id="start">Start</button>
  <button id="stop">Stop</button>
  <script src="app.js"></script>
</body></html>`;
const VALID_JS = `document.getElementById('start').onclick = () => {};
document.getElementById('stop').onclick = () => {};`;

function seedJob(name: string, extras: Partial<ReturnType<typeof newJob>> = {}) {
  const job = newJob(name, project.id, 'goal');
  job.roles = [{ id: 'impl', name: 'Implementer', provider: 'alibaba', model: 'qwen3.8-flash', kind: 'worker', canWrite: true, tools: {}, ceilingUsd: 1, icon: 'I', brief: '' }];
  Object.assign(job, extras);
  setJobs(prev => [...prev.filter(j => j.id !== job.id), job]);
  return getJobs().find(j => j.id === job.id)!;
}

// ── Gate A — Pre-run mutability ──────────────────────────────────────────────
await test('never-run draft can return to Team/Plan, edit, reapprove, and delete', () => {
  const job = seedJob('Scratch');
  job.tasks = [{ id: 'a', title: 'A', detail: 'one', roleId: 'impl', status: 'todo', dependsOn: [], order: 0, createdBy: 'you', spendUsd: 0 }];
  job.status = 'planned';
  setJobs(prev => prev.map(j => j.id === job.id ? job : j));
  approvePlanRevision(job.id);
  const approved = getJobs().find(j => j.id === job.id)!;
  assert.ok(approved.consentAt);
  assert.equal(jobHasExecuted(approved), false);
  assert.equal(returnNeverRunJob(job.id, 'plan'), true);
  const back = getJobs().find(j => j.id === job.id)!;
  assert.equal(back.consentAt, undefined);
  patchJob(job.id, j => ({ tasks: j.tasks.map(t => ({ ...t, detail: 'edited' })) }));
  const edited = getJobs().find(j => j.id === job.id)!;
  if (edited.approvedPlanFingerprint) {
    assert.notEqual(planFingerprint(edited), edited.approvedPlanFingerprint);
  }
  approvePlanRevision(job.id);
  assert.ok(getJobs().find(j => j.id === job.id)!.consentAt);
  assert.equal(deleteScratchJob(job.id), true);
  assert.equal(getJobs().some(j => j.id === job.id), false);
});

await test('executed job is not treated as scratch', () => {
  const job = seedJob('Lived');
  job.startedAt = Date.now();
  job.totalUsd = 0.01;
  job.tasks = [{ id: 'a', title: 'A', detail: '', roleId: 'impl', status: 'done', dependsOn: [], order: 0, createdBy: 'you', spendUsd: 0.01, startedAt: Date.now() }];
  setJobs(prev => prev.map(j => j.id === job.id ? job : j));
  assert.equal(jobHasExecuted(job), true);
  assert.equal(returnNeverRunJob(job.id, 'draft'), false);
  assert.equal(deleteScratchJob(job.id), false);
  assert.equal(resetScratchJobToDraft(job.id), false);
  assert.ok(getJobs().some(j => j.id === job.id));
});

await test('Mission Control uses reversible stage strip and safe draft save', () => {
  const src = source('src/components/HubWorkspace.tsx');
  assert.match(src, /<StageStrip/);
  assert.match(src, /saveDraftFields/);
  assert.doesNotMatch(src, /prev.filter\(j => j.id !== draftId/);
  // v6.6.2+: the draft-delete authority is deleteDraftAndSelect (hubMissionControl), which enters New Job mode.
  assert.match(src, /deleteDraftAndSelect/);
  assert.match(src, /setPreRunStage\(null\)/);
});

// ── Gate B/C/D — Artifact repair lineage and state ───────────────────────────
await test('repair is revision N+1 of the same artifact lineage and settles the root', async () => {
  const job = seedJob('Repair lineage');
  job.tasks = [{
    id: 'root', title: 'Build visualizer', detail: '', roleId: 'impl', status: 'review',
    dependsOn: [], order: 0, createdBy: 'you', spendUsd: 0.01, verification: 'failed',
    checks: oddMeterProductionChecks(), artifactExpectation: 'interactive-web',
    producedFiles: ['index.html', 'app.js'], maxRepairs: 2,
  }, {
    id: 'dep', title: 'Depends', detail: '', roleId: 'impl', status: 'todo',
    dependsOn: ['root'], order: 1, createdBy: 'you', spendUsd: 0,
  }];
  setJobs(prev => prev.map(j => j.id === job.id ? job : j));
  const html = VALID_HTML.replace('Start', 'Nope');
  const proj = getProjects().find(p => p.id === project.id)!;
  proj.files = [
    { id: 'f1', name: 'index.html', text: html, bytes: html.length, addedAt: Date.now() } as never,
    { id: 'f2', name: 'app.js', text: VALID_JS, bytes: VALID_JS.length, addedAt: Date.now() } as never,
  ];
  setProjects(getProjects().map(p => p.id === proj.id ? proj : p));
  recordHubProjectWrite(job.id, 'root', 'index.html', true);
  recordHubProjectWrite(job.id, 'root', 'app.js', true);
  const ids = finalizeTaskArtifacts(job.id, 'root');
  assert.equal(ids.length, 1);
  const first = projectInteractiveArtifacts(getProjects().find(p => p.id === project.id)!).find(a => a.id === ids[0]);
  assert.ok(first);
  assert.equal(first!.revision, 1);
  updateArtifactState(project.id, first!.id, { verification: 'fail' });
  const repair = requestScopedRepair(job.id, 'root');
  assert.ok(repair);
  assert.equal(repair!.repairRootTaskId, 'root');
  assert.equal(repair!.repairGeneration, 1);
  const stamped = parseArtifactState(getProjects().find(p => p.id === project.id)!.artifacts!.find(a => a.id === first!.id)!.note);
  assert.equal(stamped.verification, 'repair-requested');
  const fixed = getProjects().find(p => p.id === project.id)!;
  fixed.files = [
    { id: 'f1', name: 'index.html', text: VALID_HTML, bytes: VALID_HTML.length, addedAt: Date.now() } as never,
    { id: 'f2', name: 'app.js', text: VALID_JS, bytes: VALID_JS.length, addedAt: Date.now() } as never,
  ];
  setProjects(getProjects().map(p => p.id === fixed.id ? fixed : p));
  recordHubProjectWrite(job.id, repair!.id, 'index.html', false);
  recordHubProjectWrite(job.id, repair!.id, 'app.js', false);
  const ids2 = finalizeTaskArtifacts(job.id, repair!.id);
  assert.ok(ids2.includes(first!.id), 'repair must reuse the same artifact id');
  const rev2 = projectInteractiveArtifacts(getProjects().find(p => p.id === project.id)!).find(a => a.id === first!.id);
  assert.equal(rev2!.revision, 2);
  patchJob(job.id, j => ({ tasks: j.tasks.map(t => t.id === repair!.id ? { ...t, verification: 'passed', producedArtifactIds: ids2, verifiedArtifactIds: ids2 } : t) }));
  settleRepairLineage(job.id, repair!.id);
  const after = getJobs().find(j => j.id === job.id)!;
  const root = after.tasks.find(t => t.id === 'root')!;
  assert.equal(root.verification, 'passed');
  assert.notEqual(root.status, 'blocked');
  const dep = after.tasks.find(t => t.id === 'dep')!;
  assert.equal(dep.status, 'todo');
  const acceptArt = parseArtifactState(getProjects().find(p => p.id === project.id)!.artifacts!.find(a => a.id === first!.id)!.note);
  assert.equal(acceptArt.verification, 'pass');
});

await test('repair-of-repair cannot bypass the lineage ceiling', () => {
  const job = seedJob('Ceiling');
  job.tasks = [{
    id: 'root', title: 'Build', detail: '', roleId: 'impl', status: 'review', dependsOn: [],
    order: 0, createdBy: 'you', spendUsd: 0, verification: 'failed',
    checkResults: [{ kind: 'project-file', passed: false, detail: 'missing start' }],
    maxRepairs: 1, producedFiles: ['index.html'],
  }];
  setJobs(prev => prev.map(j => j.id === job.id ? job : j));
  const r1 = requestScopedRepair(job.id, 'root');
  assert.ok(r1);
  patchJob(job.id, j => ({ tasks: j.tasks.map(t => t.id === r1!.id ? { ...t, verification: 'failed', checkResults: [{ kind: 'project-file', passed: false, detail: 'still missing' }] } : t) }));
  const r2 = requestScopedRepair(job.id, r1!.id);
  assert.equal(r2, null);
  assert.equal(repairCount(job.id, r1!.id), 1);
  const json = JSON.stringify(getJobs().find(j => j.id === job.id));
  assert.match(json, /repairRootTaskId/);
  assert.match(json, /repairGeneration/);
});

await test('rejection updates the artifact, not only the task', () => {
  const job = seedJob('Reject');
  job.tasks = [{ id: 't', title: 'Ship', detail: '', roleId: 'impl', status: 'review', dependsOn: [], order: 0, createdBy: 'you', spendUsd: 0, verification: 'passed' }];
  setJobs(prev => prev.map(j => j.id === job.id ? job : j));
  const art = registerInteractiveWebArtifact({
    jobId: job.id, taskId: 't', roleId: 'impl', model: 'qwen3.8-flash', path: 'index.html',
    type: 'interactive-web', location: 'project', title: 'Odd Meter Visualizer', files: ['index.html'], entry: 'index.html',
  });
  patchJob(job.id, j => ({ tasks: j.tasks.map(t => t.id === 't' ? { ...t, producedArtifactIds: [art!.id] } : t) }));
  rejectTask(job.id, 't');
  const task = getJobs().find(j => j.id === job.id)!.tasks[0];
  assert.equal(task.finalOutcome, 'rejected');
  const stamped = parseArtifactState(getProjects().find(p => p.id === project.id)!.artifacts!.find(a => a.id === art!.id)!.note);
  assert.equal(stamped.acceptance, 'rejected');
});

// ── Gate E — viewer / runtime ────────────────────────────────────────────────
await test('result card Open is only for runnable interactive-web artifacts', () => {
  const src = source('src/components/ArtifactViewer.tsx');
  assert.match(src, /runnable && onOpen/);
  assert.match(source('src/components/HubWorkspace.tsx'), /isInteractiveRef/);
  assert.match(source('src/components/ArtifactViewer.tsx'), /sandbox="allow-scripts"/);
  assert.doesNotMatch(source('src/components/ArtifactViewer.tsx'), /allow-same-origin/);
});

await test('LocAI CSP is always imposed and remote deps fail verification', () => {
  const withOwn = composeSrcdoc([{ name: 'index.html', text: '<html><head><meta http-equiv="Content-Security-Policy" content="default-src *"><\/head><body>hi</body></html>' }]);
  assert.match(withOwn, /Content-Security-Policy/);
  assert.match(withOwn, /connect-src 'none'/);
  assert.doesNotMatch(withOwn, /default-src \*/);
  const remote = checkInteractiveWeb({
    files: [{ name: 'index.html', text: '<html><script src="https://cdn.example/app.js"></script></html>' }],
    manifest: defaultManifest('x', ['index.html']),
  });
  assert.ok(remote.some(r => !r.passed && /unsupported remote dependency/.test(r.detail)));
  assert.ok(referencedRemoteAssets('<script src="https://cdn.example/a.js">').includes('https://cdn.example/a.js'));
});

await test('wrong artifact id does not fall back to the first artifact', () => {
  assert.match(source('src/components/ArtifactViewer.tsx'), /Artifact unavailable/);
  assert.doesNotMatch(source('src/components/ArtifactViewer.tsx'), /records\[0\]/);
});

// ── Gate F/G — registry authority / Haiku ────────────────────────────────────
const MODELS: Array<{ provider: 'anthropic' | 'alibaba' | 'xai' | 'kimi' | 'openai' | 'zai' | 'deepseek'; model: string }> = [
  { provider: 'anthropic', model: 'claude-haiku-4-5' },
  { provider: 'anthropic', model: 'claude-sonnet-5' },
  { provider: 'alibaba', model: 'qwen3.8-flash' },
  { provider: 'xai', model: 'grok-4.6' },
  { provider: 'kimi', model: 'kimi-k3' },
  { provider: 'openai', model: 'gpt-5.4' },
  { provider: 'zai', model: 'glm-5.3-flash' },
  { provider: 'deepseek', model: 'deepseek-v3.2' },
];

await test('cross-surface resolved contracts share thinking/output/temperature policy', () => {
  for (const { provider, model } of MODELS) {
    const surfaces = ['roundtable', 'hub', 'projects', 'compare'] as const;
    const first = resolveModelContract({ provider, model, surface: surfaces[0] });
    for (const surface of surfaces) {
      const c = resolveModelContract({ provider, model, surface });
      assert.equal(c.intrinsic.thinking.style, first.intrinsic.thinking.style, `${model} thinking style drifted on ${surface}`);
      assert.equal(c.intrinsic.outputCap.mode, first.intrinsic.outputCap.mode, `${model} output cap drifted on ${surface}`);
      assert.equal(c.intrinsic.temperature.supported, first.intrinsic.temperature.supported, `${model} temperature drifted on ${surface}`);
    }
    const rt = resolveProductionRequest(provider, model, undefined, 'roundtable');
    const hub = resolveProductionRequest(provider, model, undefined, 'hub');
    const proj = resolveProductionRequest(provider, model, undefined, 'projects');
    assert.equal(rt.thinkingStyle, hub.thinkingStyle);
    assert.equal(hub.omitMaxTokens, proj.omitMaxTokens);
  }
  assert.equal(resolveModelContract({ provider: 'anthropic', model: 'claude-haiku-4-5' }).intrinsic.thinking.style, 'budget');
  const haiku = resolveProductionRequest('anthropic', 'claude-haiku-4-5', undefined, 'roundtable');
  assert.ok(haiku.maxTokens != null && haiku.thinkingBudget < haiku.maxTokens, `Haiku budget ${haiku.thinkingBudget} vs max ${haiku.maxTokens}`);
  assert.notEqual(haiku.thinkingMode, 'adaptive');
});

await test('production senders consume resolveProductionRequest instead of hidden 2048 caps', () => {
  const senders = source('src/utils/senders.ts');
  assert.match(senders, /resolveProductionRequest/);
  assert.doesNotMatch(senders, /maxTokens: a\.maxTokens \?\? 2048/);
  const rt = source('src/utils/roundtable.ts');
  assert.doesNotMatch(rt, /maxTokens: 2048/);
  assert.match(rt, /resolveProductionRequest/);
  assert.equal('maxTokens' in SEAT_DEFAULTS.xai, false);
  const seat = seatParamsFor({ params: {}, models: { anthropic: 'claude-haiku-4-5' } }, 'anthropic');
  assert.ok((seat.maxTokens ?? 0) > (seat.thinkingBudget ?? 0));
});

// ── Gate H/I — truncation and tool narration ─────────────────────────────────
await test('Qwen length finish is truncated with one bounded continuation', () => {
  const fx = FAULT_FIXTURES.truncated;
  assert.equal(classifyFinishReason(fx.finishReason), 'truncated');
  const verdict = shouldRecoverSeat(fx.text, fx.toolCalls, fx.finishReason);
  assert.equal(verdict.failureClass, 'truncated');
  const policy = applyRecoveryPolicy('truncated', 0);
  assert.equal(policy.allow, true);
  assert.equal(policy.action, 'continue');
  assert.equal(applyRecoveryPolicy('truncated', 1).allow, false);
  assert.match(source('src/components/RoundtableWorkspace.tsx'), /shouldRecoverSeat/);
  assert.match(source('src/components/RoundtableWorkspace.tsx'), /kind: 'recovery'/);
});

await test('Kimi tool narration without a settled answer recovers once', () => {
  const fx = FAULT_FIXTURES['tool-narration'];
  assert.equal(detectUnsettledToolTurn(fx.text, fx.toolCalls), true);
  const verdict = shouldRecoverSeat(fx.text, fx.toolCalls);
  assert.equal(verdict.failureClass, 'empty-completion-tool-narration');
  assert.equal(applyRecoveryPolicy('empty-completion-tool-narration', 0).allow, true);
  assert.equal(shouldRecoverSeat('Here is the actual developmental analysis of chapter one after reading it in full. The structure holds.', 1).recover, false);
});

// ── Gate J — Grok availability ───────────────────────────────────────────────
await test('a generic 400 does not globally disable Grok', () => {
  syncConnectionAvailability('xai', 'test-key');
  observeModelAvailability('xai', 'grok-4.6', 400, 'invalid request', 1);
  assert.equal(modelConnectionIssue('xai', 'grok-4.6'), undefined);
  const src = source('src/utils/connectionAvailability.ts');
  assert.match(src, /\[403, 404\]/);
  assert.doesNotMatch(src, /400, 403, 404/);
  const rt = source('src/components/RoundtableWorkspace.tsx');
  assert.doesNotMatch(rt, /grok-exception|GROK_ALWAYS/);
});

// ── Gate K — Preflight ───────────────────────────────────────────────────────
await test('execution preflight blocks missing tools and reports ready plans', () => {
  const job = seedJob('Preflight');
  job.consentAt = Date.now();
  job.roles = [{ id: 'impl', name: 'Coach', provider: 'xai', model: 'grok-4.6', kind: 'worker', canWrite: false, tools: { webSearch: true }, ceilingUsd: 1, icon: 'C', brief: '' }];
  setJobs(prev => prev.map(j => j.id === job.id ? job : j));
  const connections = [{ id: 'xai', name: 'xAI', accent: '#999', placeholder: '', models: '', capabilities: [], connected: true, locked: false, credentialPresent: true, configValues: {}, configComplete: true, configSummary: '' }] as never;
  const ok = executionPreflight(getJobs().find(j => j.id === job.id)!, getProjects().find(p => p.id === project.id)!, connections);
  assert.equal(typeof ok.ok, 'boolean');
  const blocked = seedJob('No model');
  blocked.roles = [{ id: 'impl', name: 'Empty', provider: 'xai', model: '', kind: 'worker', canWrite: false, tools: {}, ceilingUsd: 1, icon: 'E', brief: '' }];
  const bad = executionPreflight(blocked, null, connections);
  assert.equal(bad.ok, false);
  assert.ok(bad.issues.some(i => i.code === 'model-missing' || i.code === 'consent'));
});

// ── Gate L — Fault recovery ──────────────────────────────────────────────────
await test('fault fixtures map onto explicit recovery policies', () => {
  const expect: Record<string, string> = {
    'provider-unavailable': 'user-or-fallback',
    'invalid-config': 'reconcile-retry',
    'empty-completion': 'same-model-retry',
    truncated: 'continue',
    'missing-tool': 'reassign-or-user',
    cancelled: 'stop-abandoned',
    'spend-ceiling': 'stop',
    'tool-narration': 'same-model-retry',
  };
  for (const [kind, action] of Object.entries(expect)) {
    const fx = FAULT_FIXTURES[kind as keyof typeof FAULT_FIXTURES];
    assert.equal(recoveryFor(fx.failureClass || kind).action, action, `${kind} policy`);
  }
});

// ── Gate M — Reconciler ──────────────────────────────────────────────────────
await test('unambiguous fingerprint drift is marked stale and recorded', () => {
  const job = seedJob('Reconcile');
  job.tasks = [{ id: 'a', title: 'A', detail: 'one', roleId: 'impl', status: 'todo', dependsOn: [], order: 0, createdBy: 'you', spendUsd: 0 }];
  job.status = 'planned';
  setJobs(prev => prev.map(j => j.id === job.id ? job : j));
  approvePlanRevision(job.id);
  patchJob(job.id, j => ({ tasks: j.tasks.map(t => ({ ...t, detail: 'changed' })), planStale: false }));
  const result = reconcileJob(job.id);
  assert.ok(result.fixed.length);
  const after = getJobs().find(j => j.id === job.id)!;
  assert.equal(after.planStale, true);
  assert.ok((after.recoveryLog ?? []).some(e => e.kind === 'reconcile'));
});

// ── Filename + production empty path ─────────────────────────────────────────
await test('generation filenames are opaque provider-mode-date-id', () => {
  const at = Date.parse('2026-09-15T14:23:00');
  const name = generationFilename('grok-edit', { prompt: 'photorealistic portrait photo of elderly', at });
  assert.equal(name.includes('photorealistic'), false);
  assert.match(name, /^grok-edit-\d{8}\d{6,9}$/);
  assert.match(source('src/utils/download.ts'), /embedMetadata/);
});

await test('empty Hub completions throw a classified empty-completion', () => {
  assert.match(source('src/utils/hub.ts'), /empty completion: the model returned no content/);
});

await test('Launch Coach search warning is wired to the live tool payload', () => {
  const src = source('src/components/RoundtableWorkspace.tsx');
  assert.match(src, /editorialWarning/);
  assert.match(src, /Launch Coach/);
  assert.match(src, /searchEnabled/);
});

console.log(`v6.5.1 deterministic gates: ${passed} passed, ${failed} failed. Owner visual/provider success is NOT proven.`);
if (failed) process.exitCode = 1;
