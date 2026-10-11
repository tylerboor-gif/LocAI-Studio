// v6.6.1 — DETERMINISTIC HUB STATE-MACHINE HARNESS. $0: no network, no provider.
// Drives the PRODUCTION planJob / runJob / acceptTask / acceptArtifact seams with
// a scripted fake provider that writes Project files through the real tool path.
// If a future Behold run misbehaves, add its exact shape here first.
import 'fake-indexeddb/auto';
import { strict as assert } from 'node:assert';
import {
  ensureJobsLoaded, newJob, setJobs, getJobs, patchJob, planJob, runJob, approvePlanRevision, acceptTask,
  acceptArtifact, requestArtifactRevision, deriveJobPhase, isJobPlanning, isJobRunning, jobArtifactRecords,
  planFingerprint, canContinueJob, parsePlanChecks, updateArtifactState, registerInteractiveWebArtifact,
  type HubJob, type HubEngineDeps,
} from '../src/utils/hub';
import { artifactReviewReadiness, reviewPolicyOf, parseModelVerdict, explicitReviewPolicy } from '../src/utils/hubLifecycle';
import { diagnoseHubState } from '../src/utils/hubDiagnostics';
import { composeSrcdoc, parseArtifactState } from '../src/utils/interactiveArtifact';
import { checkDomIdReferences, checkScriptSyntax, checkInteractiveWeb } from '../src/utils/artifactChecks';
import { newProject } from '../src/utils/projectChat';
import { ensureProjectsLoaded, setProjects, getProjects } from '../src/utils/projectStore';
import type { SpeakerRunArgs } from '../src/components/RoundtableWorkspace';

(globalThis as { window?: unknown }).window = { setTimeout, clearTimeout };
globalThis.fetch = async () => { throw new Error('Network forbidden in v6.6.1 deterministic tests'); };

let passed = 0, failed = 0;
const test = async (name: string, run: () => unknown | Promise<unknown>) => {
  try { await run(); passed++; console.log(`PASS ${name}`); }
  catch (e) { failed++; console.error(`FAIL ${name}: ${e instanceof Error ? (e.stack ?? e.message).slice(0, 1200) : e}`); }
};

await ensureJobsLoaded();
await ensureProjectsLoaded();

const HTML = `<!doctype html><html><head><title>Odd meter</title><link rel="stylesheet" href="styles.css"></head>
<body>
  <label>Meter <select id="meter"><option>5/8</option><option>7/8</option><option>9/8</option><option>11/8</option></select></label>
  <label>Grouping <input id="group" value="2+2+3"></label>
  <label>Tempo <input id="tempo" type="number" value="120"></label>
  <button id="start">Start</button><button id="stop">Stop</button>
  <div id="beats"></div>
  <script src="app.js"></script>
</body></html>`;
const CSS = 'body{font-family:sans-serif}.beat.on{background:#fc0}';
const JS_OK = `const beats = document.getElementById('beats');
document.getElementById('start').addEventListener('click', () => { beats.textContent = 'playing'; });
document.getElementById('stop').addEventListener('click', () => { beats.textContent = 'stopped'; });`;
const JS_BAD = JS_OK.replace("getElementById('beats')", "getElementById('beat-strip')");

const connections = ['anthropic', 'kimi', 'gemini', 'gpt'].map(id => ({ id, credentialPresent: true, configComplete: true, configValues: {} })) as never;

interface Script {
  plan: unknown;
  /** title → behaviour; `call` counts per title. */
  tasks: Record<string, (tool: (name: string, args: Record<string, unknown>) => Promise<string>, call: number, args: SpeakerRunArgs) => Promise<string>>;
  onPlanning?: () => void;
}

function engine(script: Script): HubEngineDeps & { calls: string[]; reads: Record<string, string[]> } {
  const calls: string[] = [];
  const reads: Record<string, string[]> = {};
  const counts: Record<string, number> = {};
  const deps = {
    calls, reads,
    onSpend: () => {},
    getConnections: () => connections,
    runTurn: async (a: SpeakerRunArgs) => {
      const user = String(a.messages?.[0]?.content ?? '');
      let reply: string;
      if (/Produce a plan as JSON ONLY/.test(user)) {
        script.onPlanning?.();
        calls.push('plan');
        reply = JSON.stringify(script.plan);
      } else if (/The crew finished/.test(user)) {
        calls.push('closing-review');
        reply = 'Closing review: done.';
      } else {
        const title = /YOUR TASK: (.*)/.exec(user)?.[1]?.trim() ?? '?';
        calls.push(title);
        counts[title] = (counts[title] ?? 0) + 1;
        const tool = async (name: string, args: Record<string, unknown>) => {
          const out = await a.onFileTool!(name, args);
          if (name === 'read_file') (reads[title] ??= []).push(`${String(args.name)}:${/excluded|No file called/.test(out) ? 'DENIED' : 'OK'}`);
          return out;
        };
        const fn = script.tasks[title] ?? script.tasks[title.replace(/^Repair: /, 'Repair: ')];
        if (!fn) throw new Error(`fixture has no behaviour for task "${title}"`);
        reply = await fn(tool, counts[title], a);
      }
      a.onCost?.(0.001);
      a.onChunk?.(reply);
      a.onFinishReason?.('stop');
    },
  };
  return deps as never;
}

const lead = { id: 'lead', name: 'Lead', icon: 'L', kind: 'lead', provider: 'anthropic', model: 'claude-sonnet-5', canWrite: false, tools: {}, ceilingUsd: 0, brief: 'Plan.' };
const impl = { id: 'impl', name: 'Implementer', icon: 'I', kind: 'worker', provider: 'kimi', model: 'kimi-k3', canWrite: true, tools: {}, ceilingUsd: 0, brief: 'Build.' };
const vv = { id: 'vv', name: 'V&V / QA', icon: 'V', kind: 'worker', provider: 'gemini', model: 'gemini-3.1-pro-preview', canWrite: false, tools: {}, ceilingUsd: 0, brief: 'Verify.' };

const BEHOLD_PLAN = { tasks: [
  { title: 'Create visualizer interface', detail: 'Write index.html and styles.css with controls for the metronome visualizer.', role: 'impl', dependsOn: [] },
  { title: 'Implement metronome behavior', detail: 'Write app.js for playback, accents and grouping.', role: 'impl', dependsOn: ['Create visualizer interface'] },
  { title: 'Validate odd-meter artifact', detail: 'Check index.html, app.js and styles.css against the goal.', role: 'vv', dependsOn: ['Implement metronome behavior'] },
] };

async function makeJob(name: string, opts: { policy?: 'final-output' | 'every-task' | 'off'; odd?: boolean; roles?: unknown[] } = {}): Promise<{ job: HubJob; projectId: string }> {
  const project = newProject(`${name} project`);
  project.files = [];
  setProjects([...getProjects(), project]);
  const settings = { maxParallel: 2, jobCeilingUsd: 0, output: 'project' as const, sourcePolicy: 'none' as const, compactAtEnd: false, maxRepairs: 2,
    ...(opts.policy ? { reviewPolicy: opts.policy, reviewGate: opts.policy === 'every-task' } : {}) };
  const job = newJob(name, project.id, opts.odd === false
    ? 'Build a small interactive counter web page.'
    : 'Build an interactive odd-time-signature visualizer/metronome as a self-contained web artifact.', settings);
  if (opts.odd !== false) job.presetName = 'Odd-time visualizer / metronome';
  job.roles = (opts.roles ?? [lead, impl, vv]) as never;
  setJobs(prev => [...prev, job]);
  return { job: getJobs().find(j => j.id === job.id)!, projectId: project.id };
}
const J = (id: string) => getJobs().find(j => j.id === id)!;
const byTitle = (id: string, title: string) => J(id).tasks.find(t => t.title === title)!;
const writeTool = (tool: (n: string, a: Record<string, unknown>) => Promise<string>, name: string, content: string) => tool('write_file', { name, content, why: 'fixture' });

// ── §22 — the exact Behold regression, through production planJob/runJob ─────
await test('Gate D: Behold — ingredient task mints nothing; producer mints r1 with lineage; V&V runs before owner review', async () => {
  const { job } = await makeJob('Behold', { policy: 'final-output' });
  let phaseDuringPlanning = '';
  let afterTask1: { artifacts: number; t2: string; acceptable: boolean } | null = null;
  const deps = engine({
    plan: BEHOLD_PLAN,
    onPlanning: () => { phaseDuringPlanning = `${deriveJobPhase(J(job.id), { running: isJobRunning(job.id), planning: isJobPlanning(job.id) })}/${isJobRunning(job.id)}`; },
    tasks: {
      'Create visualizer interface': async tool => { await writeTool(tool, 'index.html', HTML); await writeTool(tool, 'styles.css', CSS); return 'Interface written.'; },
      'Implement metronome behavior': async tool => {
        const j = J(job.id);
        afterTask1 = { artifacts: jobArtifactRecords(j).length, t2: byTitle(job.id, 'Implement metronome behavior').status, acceptable: jobArtifactRecords(j).some(r => artifactReviewReadiness(j, r).ready) };
        await tool('read_file', { name: 'index.html' });
        await writeTool(tool, 'app.js', JS_OK);
        return 'Behaviour written.';
      },
      'Validate odd-meter artifact': async tool => {
        for (const n of ['index.html', 'styles.css', 'app.js']) await tool('read_file', { name: n });
        return 'All controls wired.\nVERDICT: PASS';
      },
    },
  });
  await planJob(deps, job.id);
  assert.equal(phaseDuringPlanning, 'planning/false', 'planning must not masquerade as Run');
  assert.equal(deriveJobPhase(J(job.id)), 'awaiting-approval');
  assert.equal(deps.calls.length, 1, 'no worker runs before consent');
  const t2 = byTitle(job.id, 'Implement metronome behavior');
  assert.equal(t2.artifactExpectation, 'interactive-web', 'deepest writer is the producer');
  assert.equal(byTitle(job.id, 'Create visualizer interface').artifactExpectation, undefined);
  assert.equal(byTitle(job.id, 'Validate odd-meter artifact').artifactExpectation, undefined);
  approvePlanRevision(job.id);
  await runJob(deps, job.id);

  assert.ok(afterTask1, 'task 2 ran');
  assert.deepEqual(afterTask1, { artifacts: 0, t2: 'doing', acceptable: false }, 'after task 1: no artifact, nothing acceptable');
  assert.deepEqual(deps.reads['Implement metronome behavior'], ['index.html:OK'], 'producer can read the upstream interface');
  assert.deepEqual(deps.reads['Validate odd-meter artifact'], ['index.html:OK', 'styles.css:OK', 'app.js:OK'], 'V&V can read every artifact file');
  assert.deepEqual(deps.calls, ['plan', 'Create visualizer interface', 'Implement metronome behavior', 'Validate odd-meter artifact', 'closing-review']);

  const j = J(job.id);
  const recs = jobArtifactRecords(j);
  assert.equal(recs.length, 1, 'one lineage, no sibling');
  const r = recs[0];
  assert.equal(r.taskId, t2.id, 'producer owns the lineage');
  assert.equal(r.revision, 1);
  assert.deepEqual([...r.files].sort(), ['app.js', 'index.html', 'styles.css']);
  assert.equal(r.verification, 'pass');
  assert.equal(r.acceptance, 'candidate', 'no implicit acceptance');
  assert.equal(r.vv, 'pass');
  assert.ok(j.tasks.every(t => t.status === 'done'), `all tasks settled: ${j.tasks.map(t => t.status)}`);
  assert.equal(deriveJobPhase(j), 'needs-review');
  assert.deepEqual(j.finalReview?.artifactIds, [r.id]);
  const ready = artifactReviewReadiness(j, r);
  assert.equal(ready.ready, true, ready.reasons.join(' '));
  const ev = (j.events ?? []).map(e => e.type);
  assert.ok(ev.indexOf('artifact.minted') < ev.lastIndexOf('task.started'), 'artifact minted before V&V started');
  assert.equal(diagnoseHubState(j).filter(f => f.severity === 'error').length, 0, JSON.stringify(diagnoseHubState(j)));

  const res = acceptArtifact(job.id, r.id);
  assert.equal(res.ok, true, res.reasons.join(' '));
  const done = J(job.id);
  const after = jobArtifactRecords(done)[0];
  assert.equal(after.acceptance, 'accepted');
  assert.equal(after.verification, 'pass');
  assert.equal(after.revision, 1, 'verification alone never bumps a revision');
  assert.equal(deriveJobPhase(done), 'complete');
  assert.equal(done.finalReview, undefined);
  assert.equal(diagnoseHubState(done).filter(f => f.severity === 'error').length, 0, JSON.stringify(diagnoseHubState(done)));
});

// ── §23 — every-task review: accept continues without a second Run ──────────
await test('Gate E: every-task — intermediate review creates no artifact; accept resumes the plan', async () => {
  const { job } = await makeJob('Every task', { policy: 'every-task' });
  const deps = engine({ plan: BEHOLD_PLAN, tasks: {
    'Create visualizer interface': async tool => { await writeTool(tool, 'index.html', HTML); await writeTool(tool, 'styles.css', CSS); return 'ok'; },
    'Implement metronome behavior': async tool => { await writeTool(tool, 'app.js', JS_OK); return 'ok'; },
    'Validate odd-meter artifact': async () => 'VERDICT: PASS',
  } });
  await planJob(deps, job.id);
  approvePlanRevision(job.id);
  await runJob(deps, job.id);
  const t1 = byTitle(job.id, 'Create visualizer interface');
  assert.equal(t1.status, 'review');
  assert.equal(jobArtifactRecords(J(job.id)).length, 0, 'no artifact from the ingredient task');
  assert.equal(byTitle(job.id, 'Implement metronome behavior').status, 'todo');
  assert.equal(acceptTask(job.id, t1.id), true);
  assert.equal(jobArtifactRecords(J(job.id)).length, 0, 'task acceptance creates no artifact');
  assert.equal(canContinueJob(job.id), true, 'Accept & continue may resume');
  await runJob(deps, job.id);
  const t2 = byTitle(job.id, 'Implement metronome behavior');
  assert.equal(t2.status, 'review');
  assert.equal(t2.verification, 'passed');
  const rec = jobArtifactRecords(J(job.id))[0];
  assert.equal(rec.acceptance, 'candidate');
  assert.equal(artifactReviewReadiness(J(job.id), rec).ready, false, 'not ready while task review and V&V are pending');
});

// ── §24 — human task acceptance cannot invent verification ───────────────────
await test('Gate F: acceptTask never synthesizes verification or artifact acceptance', async () => {
  const { job, projectId } = await makeJob('No synth', { policy: 'every-task' });
  const art = registerInteractiveWebArtifact({ jobId: job.id, taskId: 'p', roleId: 'impl', path: 'index.html', type: 'interactive-web', location: 'project', title: 'X', files: ['index.html'], entry: 'index.html' })!;
  patchJob(job.id, { tasks: [{ id: 'p', title: 'P', detail: '', roleId: 'impl', status: 'review', dependsOn: [], order: 0, createdBy: 'you', spendUsd: 0, producedArtifactIds: [art.id] }] });
  assert.equal(acceptTask(job.id, 'p'), true);
  const st = parseArtifactState(getProjects().find(p => p.id === projectId)!.artifacts!.find(a => a.id === art.id)!.note);
  assert.notEqual(st.verification, 'pass');
  assert.notEqual(st.acceptance, 'accepted');
  const hub = (await import('node:fs')).readFileSync('src/utils/hub.ts', 'utf8');
  assert.doesNotMatch(hub, /verification \?\? 'passed'/);
});

// ── §25 — failure → auto repair → same lineage r2 → V&V → owner ──────────────
await test('Gate G: failed DOM contract auto-repairs into r2 of the same artifact, then V&V, then owner review', async () => {
  const { job } = await makeJob('Repair', { policy: 'final-output' });
  const deps = engine({ plan: BEHOLD_PLAN, tasks: {
    'Create visualizer interface': async tool => { await writeTool(tool, 'index.html', HTML); await writeTool(tool, 'styles.css', CSS); return 'ok'; },
    'Implement metronome behavior': async tool => { await writeTool(tool, 'app.js', JS_BAD); return 'ok'; },
    'Repair: Implement metronome behavior': async (tool, _n, a) => {
      assert.match(String(a.messages[0].content), /beat-strip/, 'repair sees the failing check');
      const read = await tool('read_file', { name: 'index.html' });
      assert.doesNotMatch(read, /excluded/, 'repair can read the upstream entry');
      await writeTool(tool, 'app.js', JS_OK);
      return 'fixed';
    },
    'Validate odd-meter artifact': async () => 'VERDICT: CONCERNS',
  } });
  await planJob(deps, job.id);
  approvePlanRevision(job.id);
  await runJob(deps, job.id);
  assert.deepEqual(deps.calls, ['plan', 'Create visualizer interface', 'Implement metronome behavior', 'Repair: Implement metronome behavior', 'Validate odd-meter artifact', 'closing-review']);
  const j = J(job.id);
  const recs = jobArtifactRecords(j);
  assert.equal(recs.length, 1, 'no sibling artifact');
  assert.equal(recs[0].revision, 2);
  assert.equal(recs[0].verification, 'pass');
  assert.equal(recs[0].acceptance, 'candidate', 'repair success is not owner acceptance');
  assert.equal(recs[0].vv, 'concerns');
  assert.ok(j.tasks.every(t => t.status === 'done'), j.tasks.map(t => `${t.title}:${t.status}`).join(', '));
  assert.equal(artifactReviewReadiness(j, recs[0]).ready, true, 'concerns inform, they do not block');
  assert.equal(deriveJobPhase(j), 'needs-review');
  assert.ok((j.events ?? []).some(e => e.type === 'artifact.revision-created' && e.revision === 2));
  // Owner requests a revision: producer + dependants re-run; unchanged files keep r2.
  assert.equal(requestArtifactRevision(job.id, recs[0].id, 'Make the accent louder.'), true);
  assert.equal(byTitle(job.id, 'Implement metronome behavior').status, 'todo');
  assert.equal(byTitle(job.id, 'Validate odd-meter artifact').status, 'todo');
  assert.equal(deriveJobPhase(J(job.id)), 'stopped');
});

await test('Gate G: repair ceiling cannot reset and stops the job blocked', async () => {
  const { job } = await makeJob('Ceiling', { policy: 'final-output' });
  const deps = engine({ plan: BEHOLD_PLAN, tasks: {
    'Create visualizer interface': async tool => { await writeTool(tool, 'index.html', HTML); return 'ok'; },
    'Implement metronome behavior': async tool => { await writeTool(tool, 'app.js', JS_BAD); return 'ok'; },
    'Repair: Implement metronome behavior': async tool => { await writeTool(tool, 'app.js', `${JS_BAD}\n// still wrong`); return 'tried'; },
    'Validate odd-meter artifact': async () => { throw new Error('V&V must not run on a failed artifact'); },
  } });
  await planJob(deps, job.id);
  approvePlanRevision(job.id);
  await runJob(deps, job.id);
  assert.equal(deps.calls.filter(c => c.startsWith('Repair')).length, 2, 'bounded to maxRepairs');
  assert.ok(!deps.calls.includes('Validate odd-meter artifact'));
  assert.equal(deriveJobPhase(J(job.id)), 'blocked');
  const rec = jobArtifactRecords(J(job.id))[0];
  assert.equal(artifactReviewReadiness(J(job.id), rec).ready, false);
});

// ── §26 / Gate L — planning phase and migration ─────────────────────────────
await test('Gate H/L: planning phase; review-policy migration keeps fingerprints stable', async () => {
  assert.equal(deriveJobPhase({ ...(newJob('x', '', 'g')), roles: [lead as never], status: 'planned', tasks: [] }, { running: false, planning: true }), 'planning');
  assert.equal(reviewPolicyOf({ reviewGate: true }), 'every-task');
  assert.equal(reviewPolicyOf({ reviewGate: false }), 'off');
  assert.equal(explicitReviewPolicy({}), undefined);
  assert.equal(reviewPolicyOf(newJob('n', '', 'g').settings), 'final-output', 'new jobs default to final artifact review');
  assert.equal(reviewPolicyOf(newJob('n', '', 'g', { reviewGate: true }).settings), 'every-task', 'a legacy preset keeps its meaning');
  const legacy = newJob('legacy', '', 'g', { reviewGate: true });
  const asLegacy = { ...legacy, settings: { ...legacy.settings, reviewPolicy: undefined } } as HubJob;
  assert.equal(planFingerprint(asLegacy), planFingerprint(legacy), 'migration does not stale an approved plan');
  const { BUILT_IN_JOB_PRESETS } = await import('../src/utils/hub');
  assert.equal(reviewPolicyOf(BUILT_IN_JOB_PRESETS.find(p => p.id === 'odd-meter')!.settings), 'final-output');
});

// ── Gate M — review off never implies owner acceptance ──────────────────────
await test('Gate M: review off completes verified but not owner-accepted', async () => {
  const { job } = await makeJob('Off', { policy: 'off' });
  const deps = engine({ plan: BEHOLD_PLAN, tasks: {
    'Create visualizer interface': async tool => { await writeTool(tool, 'index.html', HTML); await writeTool(tool, 'styles.css', CSS); return 'ok'; },
    'Implement metronome behavior': async tool => { await writeTool(tool, 'app.js', JS_OK); return 'ok'; },
    'Validate odd-meter artifact': async () => 'VERDICT: PASS',
  } });
  await planJob(deps, job.id);
  approvePlanRevision(job.id);
  await runJob(deps, job.id);
  const j = J(job.id);
  assert.equal(deriveJobPhase(j), 'complete');
  const r = jobArtifactRecords(j)[0];
  assert.equal(r.verification, 'pass');
  assert.equal(r.acceptance, 'candidate');
});

// ── §34 / Gate J — generic, no odd-meter preset, Lead-declared producer ─────
await test('Gate J/N: generic job — declared object-form verify designates the producer; manifest excludes unrelated files', async () => {
  const { job, projectId } = await makeJob('Generic', { policy: 'final-output', odd: false });
  const proj = getProjects().find(p => p.id === projectId)!;
  proj.files = [{ id: 'u', name: 'UNRELATED.html', text: '<p>old</p>', bytes: 10, addedAt: Date.now() } as never];
  setProjects(getProjects().map(p => p.id === projectId ? proj : p));
  const plan = { tasks: [
    { title: 'Page shell', detail: 'Write index.html', role: 'impl', dependsOn: [] },
    { title: 'Counter logic', detail: 'Write app.js', role: 'impl', dependsOn: ['Page shell'], verify: { interactiveWeb: true, entry: 'index.html' } },
    { title: 'Review page', detail: 'Check it', role: 'vv', dependsOn: ['Counter logic'] },
  ] };
  const deps = engine({ plan, tasks: {
    'Page shell': async tool => { await writeTool(tool, 'index.html', HTML.replace('<link rel="stylesheet" href="styles.css">', '')); return 'ok'; },
    'Counter logic': async tool => { await writeTool(tool, 'app.js', JS_OK); return 'ok'; },
    'Review page': async () => 'fine\nVerdict: pass',
  } });
  await planJob(deps, job.id);
  const producer = byTitle(job.id, 'Counter logic');
  assert.equal(producer.artifactExpectation, 'interactive-web');
  assert.equal(byTitle(job.id, 'Page shell').artifactExpectation, undefined);
  approvePlanRevision(job.id);
  await runJob(deps, job.id);
  const recs = jobArtifactRecords(J(job.id));
  assert.equal(recs.length, 1);
  assert.equal(recs[0].taskId, producer.id);
  assert.deepEqual([...recs[0].files].sort(), ['app.js', 'index.html']);
  assert.equal(recs[0].verification, 'pass');
  assert.equal(recs[0].vv, 'pass');
  assert.equal(artifactReviewReadiness(J(job.id), recs[0]).ready, true);
  assert.equal(parsePlanChecks({ interactiveWeb: true })[0].kind, 'interactive-web', 'object-form verify is accepted');
});

// ── §27 / Gate I — readiness matrix ─────────────────────────────────────────
await test('Gate I: readiness matrix — Accept is legal in exactly one state', async () => {
  const base = { id: 'a', taskId: 'p', title: 'A', verification: 'pass' as const, acceptance: 'candidate' as const };
  const mk = (p: string, v: string, extra: Partial<Record<string, unknown>> = {}) => ({
    ...newJob('m', '', 'g', { reviewPolicy: 'final-output' }), roles: [impl, vv] as never,
    tasks: [
      { id: 'p', title: 'Producer', detail: '', roleId: 'impl', status: p, dependsOn: [], order: 0, createdBy: 'lead', spendUsd: 0, artifactExpectation: 'interactive-web', verification: p === 'done' ? 'passed' : undefined },
      { id: 'v', title: 'V&V', detail: '', roleId: 'vv', status: v, dependsOn: ['p'], order: 1, createdBy: 'lead', spendUsd: 0, ...extra },
    ],
  }) as HubJob;
  const cases: Array<[string, HubJob, typeof base | Record<string, unknown>, boolean]> = [
    ['producer todo', mk('todo', 'todo'), { ...base, verification: 'pending' }, false],
    ['producer doing', mk('doing', 'todo'), { ...base, verification: 'pending' }, false],
    ['checks queued', mk('done', 'todo'), { ...base, verification: 'checking' }, false],
    ['checks failed', mk('review', 'todo'), { ...base, verification: 'fail' }, false],
    ['repair requested', mk('review', 'todo'), { ...base, verification: 'repair-requested' }, false],
    ['rechecking', mk('review', 'todo'), { ...base, verification: 'rechecking' }, false],
    ['passed, V&V todo', mk('done', 'todo'), base, false],
    ['V&V doing', mk('done', 'doing'), base, false],
    ['V&V FAIL', mk('done', 'done', { modelVerdict: 'fail' }), base, false],
    ['ready', mk('done', 'done', { modelVerdict: 'pass' }), base, true],
    ['accepted', mk('done', 'done'), { ...base, acceptance: 'accepted' }, false],
  ];
  const legal = cases.filter(([, j, a]) => artifactReviewReadiness(j, a as never).ready).map(([n]) => n);
  assert.deepEqual(legal, ['ready']);
  assert.equal(artifactReviewReadiness(cases[8][1], cases[8][2] as never).canAcceptDespiteWarning, true, 'V&V fail allows the labelled warning path');
  assert.equal(artifactReviewReadiness(cases[6][1], cases[6][2] as never).canAcceptDespiteWarning, false, 'pending work never allows it');
  assert.equal(parseModelVerdict('x\n**VERDICT: FAIL**'), 'fail');
  assert.equal(parseModelVerdict('no verdict'), undefined);
});

// ── Gate K — invariant diagnostics detect without mutating ──────────────────
await test('Gate K: diagnoseHubState detects contradictions and mutates nothing', async () => {
  const { job, projectId } = await makeJob('Diag', { policy: 'final-output' });
  const art = registerInteractiveWebArtifact({ jobId: job.id, taskId: 'shell', roleId: 'impl', path: 'index.html', type: 'interactive-web', location: 'project', title: 'Wrong', files: ['index.html'], entry: 'index.html' })!;
  updateArtifactState(projectId, art.id, { acceptance: 'accepted' });
  patchJob(job.id, { status: 'stopped', consentAt: Date.now(), tasks: [
    { id: 'shell', title: 'Shell', detail: '', roleId: 'impl', status: 'done', dependsOn: [], order: 0, createdBy: 'lead', spendUsd: 0 },
    { id: 'prod', title: 'Prod', detail: '', roleId: 'impl', status: 'todo', dependsOn: ['shell'], order: 1, createdBy: 'lead', spendUsd: 0, artifactExpectation: 'interactive-web' },
  ] });
  const before = JSON.stringify([J(job.id), getProjects().find(p => p.id === projectId)]);
  const codes = diagnoseHubState(J(job.id)).map(f => f.code);
  for (const c of ['accepted-unverified', 'wrong-producer-lineage', 'stopped-with-runnable', 'acceptance-without-owner-event']) assert.ok(codes.includes(c), `${c} in ${codes}`);
  assert.equal(JSON.stringify([J(job.id), getProjects().find(p => p.id === projectId)]), before, 'read-only');
});

// ── Runtime + checks ────────────────────────────────────────────────────────
await test('runtime: deferred scripts run after the DOM; DOM id and module checks', () => {
  const doc = composeSrcdoc([
    { name: 'index.html', text: '<!doctype html><html><head><script defer src="app.js"></script><link rel="icon" href="x.png"></head><body><div id="a"></div></body></html>' },
    { name: 'app.js', text: "document.getElementById('a').textContent='ok'" },
  ]);
  assert.ok(doc.indexOf('data-locai-inline="app.js"') > doc.indexOf('<div id="a">'), 'deferred script moved after the body content');
  assert.equal((doc.match(/<!doctype/gi) ?? []).length, 1);
  const bad = checkDomIdReferences([{ name: 'index.html', text: '<div id="x"></div>' }, { name: 'app.js', text: "document.querySelector('#y')" }]);
  assert.equal(bad?.passed, false);
  assert.equal(checkScriptSyntax("import x from './y';\nexport function f(){ return x; }\nawait Promise.resolve();", 'm.js').passed, true, 'module syntax parses');
  const web = checkInteractiveWeb({ files: [{ name: 'index.html', text: '<script type="module" src="m.js"></script>' }, { name: 'm.js', text: "import a from './a.js';" }] });
  assert.ok(web.some(r => !r.passed && /module/.test(r.detail)), 'local module imports fail in the sandbox');
});

console.log(`v6.6.1 hub state-machine gates: ${passed} passed, ${failed} failed. $0 — no provider or network call. Owner visual acceptance is NOT proven.`);
process.exit(failed ? 1 : 0);
