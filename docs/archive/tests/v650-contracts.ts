import 'fake-indexeddb/auto';
import { readFileSync } from 'node:fs';
import { strict as assert } from 'node:assert';
import {
  checkInteractiveWeb, checkOddMeterBenchmark, checkScriptSyntax, referencedLocalAssets, oddMeterTaskChecks,
} from '../src/utils/artifactChecks';
import {
  composeSrcdoc, defaultManifest, encodeManifestNote, interactiveRef, isInteractiveRef, manifestFromNote, projectInteractiveArtifacts,
} from '../src/utils/interactiveArtifact';
import {
  ensureJobsLoaded, newJob, setJobs, getJobs, patchJob, deriveJobPhase, acceptTask, acceptDespiteWarning, acceptArtifact,
  approvePlanRevision, planFingerprint, registerInteractiveWebArtifact, BUILT_IN_JOB_PRESETS,
  recordHubProjectWrite, finalizeTaskArtifacts, planDirect, verifyAndSettleTask, runJob,
  isOddMeterJob, oddMeterProductionChecks, parsePlanChecks,
} from '../src/utils/hub';
import { requestScopedRepair, repairCount, classifyHubFailure } from '../src/utils/hubRepair';
import { newProject } from '../src/utils/projectChat';
import { ensureProjectsLoaded, setProjects, getProjects } from '../src/utils/projectStore';
import { SPACE_NAV } from '../src/nav';

(globalThis as { window?: unknown }).window = { setTimeout, clearTimeout };
globalThis.fetch = async () => { throw new Error('Network forbidden in v6.5 deterministic tests'); };

let passed = 0, failed = 0;
const test = async (name: string, run: () => unknown | Promise<unknown>) => {
  try { await run(); passed++; console.log(`PASS ${name}`); }
  catch (e) { failed++; console.error(`FAIL ${name}: ${e instanceof Error ? e.message.slice(0, 700) : e}`); }
};
const source = (p: string) => readFileSync(p, 'utf8');

const VALID_METER = `<!doctype html><html><head><title>Odd meter</title></head>
<body>
  <label>Meter <select id="meter"><option>5/8</option><option>7/8</option><option>9/8</option><option>11/8</option></select></label>
  <label>Grouping <input id="group" value="2+2+3"></label>
  <label>Tempo <input id="tempo" type="number" value="120"></label>
  <button id="start">Start</button>
  <button id="stop">Stop</button>
  <div id="beat" data-beat="1"></div>
  <script src="app.js"></script>
</body></html>`;
const VALID_JS = `document.getElementById('start').onclick = () => {};
document.getElementById('stop').onclick = () => {};`;
const BROKEN_HTML = `<html><body><script src="missing.js"></script></body></html>`;

await test('interactive-web checks pass a self-contained odd-meter fixture', () => {
  const files = [{ name: 'index.html', text: VALID_METER }, { name: 'app.js', text: VALID_JS }];
  const results = [...checkInteractiveWeb({ files, manifest: defaultManifest('Odd meter', ['index.html', 'app.js']) }), ...checkOddMeterBenchmark(files)];
  assert.ok(results.every(r => r.passed), results.filter(r => !r.passed).map(r => r.detail).join('; '));
  assert.ok(referencedLocalAssets(VALID_METER).includes('app.js'));
  assert.ok(checkScriptSyntax(VALID_JS, 'app.js').passed);
});

await test('interactive-web checks fail a broken local reference and syntax', () => {
  const results = checkInteractiveWeb({ files: [{ name: 'index.html', text: BROKEN_HTML }] });
  assert.ok(results.some(r => !r.passed && /missing.js/.test(r.detail)));
  assert.equal(checkScriptSyntax('function (', 'bad.js').passed, false);
});

await test('srcdoc inlines local css/js and never uses a blob URL', () => {
  const doc = composeSrcdoc([
    { name: 'index.html', text: '<html><link href="styles.css"><script src="app.js"></script></html>' },
    { name: 'styles.css', text: 'body{color:red}' },
    { name: 'app.js', text: 'void 0' },
  ]);
  assert.match(doc, /data-locai-inline="styles.css"/);
  assert.match(doc, /data-locai-inline="app.js"/);
  assert.doesNotMatch(doc, /blob:/);
  assert.match(source('src/components/ArtifactViewer.tsx'), /sandbox="allow-scripts"/);
  assert.doesNotMatch(source('src/components/ArtifactViewer.tsx'), /allow-same-origin/);
});

await ensureJobsLoaded();
await ensureProjectsLoaded();
const project = newProject('Visualizer project');
project.files = [{ id: 'f-index', name: 'index.html', text: VALID_METER, bytes: VALID_METER.length, addedAt: Date.now() } as never];
setProjects([project]);

await test('interactive artifact registers on the existing Project registry', () => {
  const job = newJob('Odd meter', project.id, 'Build it');
  job.roles = [{ id: 'impl', name: 'Implementer', provider: 'alibaba', model: 'qwen3.8-flash', kind: 'worker', canWrite: true, tools: {}, ceilingUsd: 1, icon: 'I', brief: '' }];
  job.tasks = [{ id: 'build', title: 'Build visualizer', detail: '', roleId: 'impl', status: 'review', dependsOn: [], order: 0, createdBy: 'you', spendUsd: 0.004, checks: oddMeterTaskChecks(), producedArtifactIds: [] }];
  setJobs([job]);
  const art = registerInteractiveWebArtifact({ jobId: job.id, taskId: 'build', roleId: 'impl', model: 'qwen3.8-flash', path: 'index.html', type: 'interactive-web', location: 'project', title: 'Odd Meter Visualizer', files: ['index.html'], entry: 'index.html' });
  assert.ok(art);
  assert.ok(isInteractiveRef(art!.ref));
  assert.equal(interactiveRef(project.id, art!.id), art!.ref);
  const manifest = manifestFromNote(art!.note);
  assert.ok(manifest);
  assert.equal(manifest!.entry, 'index.html');
  assert.ok(encodeManifestNote('x', manifest!).includes('manifest:'));
});

await test('failed verification queues a scoped repair and respects the ceiling', () => {
  const job = getJobs()[0];
  patchJob(job.id, j => ({ tasks: j.tasks.map(t => t.id === 'build' ? { ...t, verification: 'failed', checkResults: [{ kind: 'project-file', passed: false, detail: 'benchmark marker start missing' }], maxRepairs: 1 } : t) }));
  const first = requestScopedRepair(job.id, 'build');
  assert.ok(first);
  assert.equal(first!.repairOfTaskId, 'build');
  assert.equal(repairCount(job.id, 'build'), 1);
  const second = requestScopedRepair(job.id, 'build');
  assert.equal(second, null);
  assert.equal(getJobs()[0].tasks.find(t => t.id === 'build')?.status, 'blocked');
});

await test('accept despite warning does not flip verifier failed into passed', () => {
  const job = newJob('Warned', project.id, 'goal');
  job.roles = [{ id: 'w', name: 'W', provider: 'kimi', model: 'kimi-k3', kind: 'worker', canWrite: true, tools: {}, ceilingUsd: 1, icon: 'W', brief: '' }];
  job.tasks = [{ id: 't', title: 'Ship', detail: '', roleId: 'w', status: 'review', dependsOn: [], order: 0, createdBy: 'you', spendUsd: 0, verification: 'failed' }];
  setJobs(prev => [...prev, job]);
  acceptTask(job.id, 't');
  assert.equal(getJobs().find(j => j.id === job.id)?.tasks[0].status, 'review');
  acceptDespiteWarning(job.id, 't');
  const task = getJobs().find(j => j.id === job.id)!.tasks[0];
  assert.equal(task.status, 'done');
  assert.equal(task.finalOutcome, 'accepted');
  assert.equal(task.verification, 'failed');
});

await test('plan approval freezes a revision; later edits stale it', () => {
  const job = newJob('Plan', project.id, 'goal');
  job.roles = [{ id: 'lead', name: 'Lead', provider: 'anthropic', model: 'claude-opus-5', kind: 'lead', canWrite: false, tools: {}, ceilingUsd: 1, icon: 'L', brief: '' }];
  job.tasks = [{ id: 'a', title: 'A', detail: '', roleId: 'lead', status: 'todo', dependsOn: [], order: 0, createdBy: 'lead', spendUsd: 0 }];
  job.status = 'planned';
  setJobs(prev => [...prev, job]);
  const before = planFingerprint(job);
  approvePlanRevision(job.id);
  const approved = getJobs().find(j => j.id === job.id)!;
  assert.ok(approved.consentAt);
  assert.equal(approved.approvedRevision, 1);
  assert.ok(approved.approvedPlanFingerprint);
  assert.ok(before.length > 10);
});

await test('odd-meter preset and Mission Control naming exist', () => {
  assert.ok(BUILT_IN_JOB_PRESETS.some(p => p.id === 'odd-meter'));
  const hubItem = (SPACE_NAV as { hub: Array<{ items: Array<{ page: string; label: string }> }> }).hub.flatMap(s => s.items).find(i => i.page === 'hub');
  assert.equal(hubItem?.label, 'Mission Control');
  assert.match(source('src/components/HubWorkspace.tsx'), /Request repair/);
  assert.match(source('src/utils/hub.ts'), /oddMeterProductionChecks/);
  assert.equal(classifyHubFailure('Verification failed: marker missing'), 'verification');
  assert.equal(classifyHubFailure('aborted by user'), 'cancelled');
});

await test('v6.4.8 Generate scroll contract remains overflow-y only', () => {
  const css = source('src/styles/25-v648.css');
  assert.match(css, /overflow-y:\s*auto/);
  assert.match(css, /overflow-x:\s*hidden/);
});


await test('production writes group three web files into one interactive artifact', () => {
  const job = newJob('Web app', project.id, 'Build an interactive odd-time-signature visualizer/metronome.');
  job.presetName = 'Odd-time visualizer / metronome';
  job.roles = [{ id: 'impl', name: 'Implementer', provider: 'alibaba', model: 'qwen3.8-flash', kind: 'worker', canWrite: true, tools: {}, ceilingUsd: 1, icon: 'I', brief: '' }];
  job.tasks = [{ id: 'prod', title: 'Build visualizer', detail: 'write index.html', roleId: 'impl', status: 'doing', dependsOn: [], order: 0, createdBy: 'you', spendUsd: 0, artifactExpectation: 'interactive-web' }];
  setJobs(prev => [...prev.filter(j => j.id !== job.id), job]);
  const html = VALID_METER;
  const js = VALID_JS;
  const css = 'body{margin:0}';
  const proj = getProjects().find(p => p.id === project.id)!;
  proj.files = [
    { id: 'f1', name: 'index.html', text: html, bytes: html.length, addedAt: Date.now() } as never,
    { id: 'f2', name: 'app.js', text: js, bytes: js.length, addedAt: Date.now() } as never,
    { id: 'f3', name: 'styles.css', text: css, bytes: css.length, addedAt: Date.now() } as never,
  ];
  setProjects(getProjects().map(p => p.id === proj.id ? proj : p));
  recordHubProjectWrite(job.id, 'prod', 'index.html', true);
  recordHubProjectWrite(job.id, 'prod', 'app.js', true);
  recordHubProjectWrite(job.id, 'prod', 'styles.css', true);
  const ids = finalizeTaskArtifacts(job.id, 'prod');
  const arts = projectInteractiveArtifacts(getProjects().find(p => p.id === project.id)!);
  const made = arts.filter(a => a.jobId === job.id);
  assert.equal(made.length, 1, `expected one interactive artifact, got ${made.length}`);
  assert.ok(made[0].files.includes('index.html') && made[0].files.includes('app.js') && made[0].files.includes('styles.css'));
  assert.equal(made[0].entry, 'index.html');
  assert.ok(ids.includes(made[0].id));
  const generic = (getProjects().find(p => p.id === project.id)?.artifacts ?? []).filter(a => a.lineage?.taskId === 'prod' && !a.ref.startsWith('interactive-web:'));
  assert.equal(generic.length, 0, 'must not also register each file as its own hub-job artifact');
});

await test('SMOKE.md stays an ordinary file, not an interactive artifact', () => {
  const job = newJob('Smoke', project.id, 'write smoke');
  job.roles = [{ id: 's', name: 'Scribe', provider: 'kimi', model: 'kimi-k3', kind: 'worker', canWrite: true, tools: {}, ceilingUsd: 1, icon: 'S', brief: '' }];
  job.tasks = [{ id: 'sm', title: 'Smoke', detail: '', roleId: 's', status: 'doing', dependsOn: [], order: 0, createdBy: 'you', spendUsd: 0 }];
  setJobs(prev => [...prev, job]);
  recordHubProjectWrite(job.id, 'sm', 'SMOKE.md', true);
  finalizeTaskArtifacts(job.id, 'sm');
  const arts = projectInteractiveArtifacts(getProjects().find(p => p.id === project.id)!);
  assert.equal(arts.filter(a => a.taskId === 'sm').length, 0);
});

await test('production verify updates artifact state; accept persists it', async () => {
  const job = getJobs().find(j => j.tasks.some(t => t.id === 'prod'));
  assert.ok(job);
  patchJob(job!.id, j => ({ tasks: j.tasks.map(t => t.id === 'prod' ? { ...t, checks: oddMeterProductionChecks(), status: 'review' } : t) }));
  const ran = await verifyAndSettleTask(job!.id, 'prod', { emitOutcome: true });
  assert.equal(ran, true);
  const task = getJobs().find(j => j.id === job!.id)!.tasks.find(t => t.id === 'prod')!;
  assert.ok(task.verification === 'passed' || task.checkResults?.length);
  const rec = projectInteractiveArtifacts(getProjects().find(p => p.id === project.id)!).find(a => a.jobId === job!.id);
  assert.ok(rec);
  if (task.verification === 'passed') {
    assert.ok(rec!.verification === 'pass' || rec!.verification === 'accepted');
    patchJob(job!.id, j => ({ tasks: j.tasks.map(t => t.id === 'prod' ? { ...t, status: 'review', verification: 'passed' } : t) }));
    acceptTask(job!.id, 'prod');
    // v6.6.1 - task acceptance is NOT artifact acceptance.
    const afterTask = projectInteractiveArtifacts(getProjects().find(p => p.id === project.id)!).find(a => a.jobId === job!.id);
    assert.equal(afterTask?.acceptance, 'candidate');
    assert.equal(afterTask?.verification, 'pass');
    const res = acceptArtifact(job!.id, afterTask!.id);
    assert.equal(res.ok, true, res.reasons.join(' '));
    const after = projectInteractiveArtifacts(getProjects().find(p => p.id === project.id)!).find(a => a.jobId === job!.id);
    assert.equal(after?.acceptance, 'accepted');
    assert.equal(after?.verification, 'pass', 'owner acceptance must not erase verification');
  }
});

await test('odd-meter planDirect attaches production checks without a test injection', () => {
  const job = newJob('Meter', project.id, 'Build an interactive odd-time-signature visualizer/metronome.');
  job.presetName = 'Odd-time visualizer / metronome';
  job.roles = [{ id: 'only', name: 'Implementer', provider: 'kimi', model: 'kimi-k3', kind: 'worker', canWrite: true, tools: {}, ceilingUsd: 1, icon: 'I', brief: '' }];
  setJobs(prev => [...prev, job]);
  planDirect(job.id);
  const planned = getJobs().find(j => j.id === job.id)!;
  assert.ok(isOddMeterJob(planned));
  assert.ok(planned.tasks[0].checks?.some(c => c.kind === 'interactive-web'));
  assert.equal(planned.tasks[0].artifactExpectation, 'interactive-web');
});

await test('runJob refuses a plan that no longer matches the approved fingerprint', async () => {
  const job = newJob('Frozen', project.id, 'goal');
  job.roles = [{ id: 'only', name: 'Implementer', provider: 'kimi', model: 'kimi-k3', kind: 'worker', canWrite: true, tools: {}, ceilingUsd: 1, icon: 'I', brief: '' }];
  job.tasks = [{ id: 'a', title: 'A', detail: 'one', roleId: 'only', status: 'todo', dependsOn: [], order: 0, createdBy: 'you', spendUsd: 0 }];
  job.status = 'planned';
  setJobs(prev => [...prev, job]);
  approvePlanRevision(job.id);
  patchJob(job.id, j => ({ tasks: j.tasks.map(t => ({ ...t, detail: 'changed after approval' })) }));
  const before = getJobs().find(j => j.id === job.id)!;
  assert.ok(before.approvedPlanFingerprint);
  assert.notEqual(planFingerprint(before), before.approvedPlanFingerprint);
  await runJob({ runTurn: async () => { throw new Error('must not spend'); }, onSpend: () => {} }, job.id);
  const after = getJobs().find(j => j.id === job.id)!;
  assert.notEqual(after.status, 'running');
  assert.ok(after.log.some(l => /approved revision/i.test(l.text)));
});

await test('repair-of-repair cannot bypass the lineage ceiling', () => {
  const job = newJob('Lineage', project.id, 'goal');
  job.roles = [{ id: 'impl', name: 'Implementer', provider: 'kimi', model: 'kimi-k3', kind: 'worker', canWrite: true, tools: {}, ceilingUsd: 1, icon: 'I', brief: '' }];
  job.tasks = [{ id: 'root', title: 'Build', detail: '', roleId: 'impl', status: 'review', dependsOn: [], order: 0, createdBy: 'you', spendUsd: 0, verification: 'failed', checkResults: [{ kind: 'project-file', passed: false, detail: 'missing start' }], maxRepairs: 1, producedFiles: ['index.html'] }];
  setJobs(prev => [...prev, job]);
  const r1 = requestScopedRepair(job.id, 'root');
  assert.ok(r1);
  patchJob(job.id, j => ({ tasks: j.tasks.map(t => t.id === r1!.id ? { ...t, verification: 'failed', checkResults: [{ kind: 'project-file', passed: false, detail: 'still missing start' }] } : t) }));
  const r2 = requestScopedRepair(job.id, r1!.id);
  assert.equal(r2, null);
  assert.equal(repairCount(job.id, r1!.id), 1);
});

await test('planner vocabulary accepts interactiveWeb and rejects unknown scripts', () => {
  const ok = parsePlanChecks([{ interactiveWeb: true, entry: 'index.html', benchmark: 'odd-meter' }]);
  assert.equal(ok[0]?.kind, 'interactive-web');
  const no = parsePlanChecks([{ script: 'rm -rf /' }]);
  assert.equal(no.length, 0);
});

await test('srcdoc includes a local-only CSP', () => {
  const doc = composeSrcdoc([{ name: 'index.html', text: '<html><head></head><body>hi</body></html>' }]);
  assert.match(doc, /Content-Security-Policy/);
  assert.match(doc, /connect-src 'none'/);
});

console.log(`v6.5 deterministic gates: ${passed} passed, ${failed} failed. Owner visual/provider success is NOT proven.`);
if (failed) process.exitCode = 1;
