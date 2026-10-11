// v6.6.2 — MISSION CONTROL CONTRACTS. $0: no network, no provider.
// Covers plan §33 B–L. §33 A (golden Behold gates) is tests/v661-hub-state.ts,
// which `npm run test:v662` runs first.
import 'fake-indexeddb/auto';
import { strict as assert } from 'node:assert';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server.browser';
import {
  ensureJobsLoaded, newJob, setJobs, getJobs, patchJob, planJob, runJob, approvePlanRevision, acceptTask,
  acceptArtifact, deriveJobPhase, jobArtifactRecords, planFingerprint, canContinueJob, emitHubEvent,
  type HubJob, type HubEngineDeps,
} from '../src/utils/hub';
import {
  NEW_JOB_SELECTION, deleteDraftAndSelect, hydrationSelection, groupJobsForRail, archiveJob, unarchiveJob,
  savePlanEdits, planGraph, createFollowUpJob, type MissionControlSelection,
} from '../src/utils/hubMissionControl';
import { artifactReviewReadiness, parseModelVerdict } from '../src/utils/hubLifecycle';
import { diagnosticsForChoice, vvLabel, shortToolLabel } from '../src/utils/hubUiHelpers';
import { ArtifactInspector, HubSheet } from '../src/components/HubMissionControlUI';
import { observedConfidence, outcomePerformance, describeOutcome } from '../src/utils/recommendations';
import { getLedger } from '../src/utils/ledger';
import { getOutcomes } from '../src/utils/telemetry';
import { newProject } from '../src/utils/projectChat';
import { ensureProjectsLoaded, setProjects, getProjects } from '../src/utils/projectStore';
import type { SpeakerRunArgs } from '../src/components/RoundtableWorkspace';

(globalThis as { window?: unknown }).window = { setTimeout, clearTimeout, addEventListener() {}, removeEventListener() {} };
globalThis.fetch = async () => { throw new Error('Network forbidden in v6.6.2 deterministic tests'); };

let passed = 0, failed = 0;
const test = async (name: string, run: () => unknown | Promise<unknown>) => {
  try { await run(); passed++; console.log(`PASS ${name}`); }
  catch (e) { failed++; console.error(`FAIL ${name}: ${e instanceof Error ? (e.stack ?? e.message).slice(0, 1200) : e}`); }
};
await ensureJobsLoaded();
await ensureProjectsLoaded();

// ── fixtures ────────────────────────────────────────────────────────────────
const HTML = '<!doctype html><html><head><link rel="stylesheet" href="styles.css"></head><body><select id="meter"><option>5/8</option><option>7/8</option><option>9/8</option><option>11/8</option></select><input id="group" value="2+3"><input id="tempo"><button id="start">Start</button><button id="stop">Stop</button><div id="beats"></div><script src="app.js"></script></body></html>';
const CSS = 'body{margin:0}';
const JS = "const b=document.getElementById('beats');document.getElementById('start').onclick=()=>{b.textContent='on'};document.getElementById('stop').onclick=()=>{b.textContent='off'};";
const connections = ['anthropic', 'kimi', 'gemini'].map(id => ({ id, credentialPresent: true, configComplete: true, configValues: {} })) as never;
const lead = { id: 'lead', name: 'Lead', icon: 'L', kind: 'lead', provider: 'anthropic', model: 'claude-sonnet-5', canWrite: false, tools: {}, ceilingUsd: 0, brief: 'Plan.' };
const impl = { id: 'impl', name: 'Implementer', icon: 'I', kind: 'worker', provider: 'kimi', model: 'kimi-k3', canWrite: true, tools: {}, ceilingUsd: 0, brief: 'Build.' };
const vv = { id: 'vv', name: 'V&V / QA', icon: 'V', kind: 'worker', provider: 'gemini', model: 'gemini-3.1-pro-preview', canWrite: false, tools: {}, ceilingUsd: 0, brief: 'Verify.' };

type Tool = (name: string, args: Record<string, unknown>) => Promise<string>;
function engine(plan: unknown, tasks: Record<string, (tool: Tool) => Promise<string>>) {
  const calls: string[] = [];
  const deps = {
    calls, onSpend: () => {}, getConnections: () => connections,
    runTurn: async (a: SpeakerRunArgs) => {
      const user = String(a.messages?.[0]?.content ?? '');
      let reply: string;
      if (/Produce a plan as JSON ONLY/.test(user)) { calls.push('plan'); reply = JSON.stringify(typeof plan === 'function' ? (plan as () => unknown)() : plan); }
      else if (/The crew finished/.test(user)) { calls.push('closing-review'); reply = 'Closing review.'; }
      else {
        const title = /YOUR TASK: (.*)/.exec(user)?.[1]?.trim() ?? '?';
        calls.push(title);
        const fn = tasks[title];
        if (!fn) throw new Error(`no fixture for "${title}"`);
        reply = await fn((n, args) => a.onFileTool!(n, args));
      }
      a.onCost?.(0.001); a.onChunk?.(reply); a.onFinishReason?.('stop');
    },
  };
  return deps as unknown as HubEngineDeps & { calls: string[] };
}
const write = (tool: Tool, name: string, content: string) => tool('write_file', { name, content, why: 'fixture' });
const BEHOLD = { tasks: [
  { title: 'Create visualizer interface', detail: 'index.html + styles.css', role: 'impl', dependsOn: [] },
  { title: 'Implement metronome behavior', detail: 'app.js', role: 'impl', dependsOn: ['Create visualizer interface'] },
  { title: 'Validate odd-meter artifact', detail: 'check the files', role: 'vv', dependsOn: ['Implement metronome behavior'] },
] };
const BEHOLD_TASKS = {
  'Create visualizer interface': async (t: Tool) => { await write(t, 'index.html', HTML); await write(t, 'styles.css', CSS); return 'ok'; },
  'Implement metronome behavior': async (t: Tool) => { await write(t, 'app.js', JS); return 'ok'; },
  'Validate odd-meter artifact': async () => 'Looks right.', // no VERDICT line on purpose
};

function makeJob(name: string, policy: 'final-output' | 'every-task' | 'off' = 'final-output'): HubJob {
  const project = newProject(`${name} project`);
  project.files = [];
  setProjects([...getProjects(), project]);
  const job = newJob(name, project.id, 'Build an interactive odd-time-signature visualizer/metronome as a web artifact.', {
    maxParallel: 2, jobCeilingUsd: 0, output: 'project', sourcePolicy: 'none', compactAtEnd: false, maxRepairs: 2,
    reviewPolicy: policy, reviewGate: policy === 'every-task',
  });
  job.presetName = 'Odd-time visualizer / metronome';
  job.roles = [lead, impl, vv] as never;
  setJobs(prev => [...prev, job]);
  return job;
}
const J = (id: string) => getJobs().find(j => j.id === id)!;

/** A completed, owner-accepted Behold run (shared by J, K, H). */
async function acceptedBehold(name: string) {
  const job = makeJob(name);
  const deps = engine(BEHOLD, BEHOLD_TASKS);
  await planJob(deps, job.id);
  approvePlanRevision(job.id);
  await runJob(deps, job.id);
  const rec = jobArtifactRecords(J(job.id))[0];
  assert.ok(rec, 'artifact exists');
  const res = acceptArtifact(job.id, rec.id);
  assert.equal(res.ok, true, res.reasons.join(' '));
  return { job: J(job.id), artifactId: rec.id };
}

// ── B ───────────────────────────────────────────────────────────────────────
await test('B: deleting the active draft enters a clean New Job state; no historical auto-select; replacement gets a new id', async () => {
  const historic = makeJob('Historic');
  patchJob(historic.id, { status: 'done', startedAt: Date.now(), finishedAt: Date.now() });
  const draft = newJob('Scratch', '', '');
  setJobs(prev => [...prev, draft]);
  const sel: MissionControlSelection = { activeId: draft.id, draftId: draft.id, composing: false, newJobMode: false, preRunStage: 'plan', requestedTaskId: 't1', openArtifactId: 'a1' };
  const { deleted, next } = deleteDraftAndSelect(draft.id, sel);
  assert.equal(deleted, true);
  assert.deepEqual(next, NEW_JOB_SELECTION);
  assert.ok(!getJobs().some(j => j.id === draft.id));
  assert.equal(hydrationSelection(getJobs(), next), null, 'no historical job is auto-selected after explicit delete');
  assert.equal(deriveJobPhase(null), 'draft', 'stage is Draft');
  const replacement = newJob('Scratch', '', '');
  assert.notEqual(replacement.id, draft.id);
  // Executed jobs are never scratch-deleted; a different draft leaves selection alone.
  assert.equal(deleteDraftAndSelect(historic.id, next).deleted, false);
  const other = newJob('Other', '', ''); setJobs(prev => [...prev, other]);
  const keep = { ...NEW_JOB_SELECTION, activeId: historic.id, newJobMode: false, composing: false };
  assert.deepEqual(deleteDraftAndSelect(other.id, keep).next, keep);
  // Initial hydration (no explicit New Job) may still pick the latest visible job.
  assert.ok(hydrationSelection(getJobs(), { ...NEW_JOB_SELECTION, newJobMode: false, composing: false }));
});

// ── C / D / E ───────────────────────────────────────────────────────────────
await test('C: Save Plan keeps edits exactly, makes no provider call, invalidates approval, changes the fingerprint', async () => {
  const job = makeJob('Save plan');
  const deps = engine(BEHOLD, {});
  await planJob(deps, job.id);
  approvePlanRevision(job.id);
  const approved = J(job.id);
  assert.ok(approved.consentAt && approved.approvedPlanFingerprint);
  const before = planFingerprint(approved);
  const [a, b, c] = approved.tasks;
  patchJob(job.id, j => ({
    planStale: true, consentAt: undefined, status: 'draft',
    tasks: j.tasks.map(t => t.id === a.id ? { ...t, title: 'Define acceptance checks', detail: 'my words' }
      : t.id === c.id ? { ...t, dependsOn: [a.id, b.id] } : t),
  }));
  const callsBefore = deps.calls.length;
  const res = savePlanEdits(job.id);
  assert.equal(res.ok, true, res.problems.map(p => p.message).join(' '));
  assert.equal(deps.calls.length, callsBefore, 'no Lead call');
  const saved = J(job.id);
  assert.equal(saved.tasks.find(t => t.id === a.id)!.title, 'Define acceptance checks');
  assert.equal(saved.tasks.find(t => t.id === a.id)!.detail, 'my words');
  assert.deepEqual(saved.tasks.find(t => t.id === c.id)!.dependsOn, [a.id, b.id]);
  assert.equal(saved.consentAt, undefined);
  assert.equal(saved.approvedPlanFingerprint, undefined);
  assert.equal(saved.planStale, false);
  assert.equal(deriveJobPhase(saved), 'awaiting-approval', 'returns to Approve (planning spend is not execution)');
  assert.notEqual(planFingerprint(saved), before);
  assert.equal(saved.tasks.find(t => t.id === b.id)!.artifactExpectation, 'interactive-web', 'producer attachment reconciled');
  assert.equal(saved.tasks.filter(t => t.artifactExpectation).length, 1);
  assert.ok((saved.events ?? []).some(e => e.type === 'plan.saved'));
});

await test('D: only Regenerate with Lead replaces the plan', async () => {
  const job = makeJob('Regenerate');
  let round = 0;
  const deps = engine(() => (++round === 1 ? BEHOLD : { tasks: [{ title: 'Lead rewrite', detail: 'new', role: 'impl', dependsOn: [] }] }), {});
  await planJob(deps, job.id);
  patchJob(job.id, j => ({ planStale: true, tasks: j.tasks.map((t, i) => i === 0 ? { ...t, title: 'Mine' } : t) }));
  savePlanEdits(job.id);
  assert.equal(J(job.id).tasks[0].title, 'Mine');
  await planJob(deps, job.id); // the explicit Regenerate action
  assert.deepEqual(J(job.id).tasks.map(t => t.title), ['Lead rewrite']);
  assert.equal(deps.calls.filter(c => c === 'plan').length, 2);
});

await test('E: a dependency cycle cannot be saved and is explained', async () => {
  const job = makeJob('Cycle');
  await planJob(engine(BEHOLD, {}), job.id);
  const [a, b] = J(job.id).tasks;
  patchJob(job.id, j => ({ planStale: true, tasks: j.tasks.map(t => t.id === a.id ? { ...t, dependsOn: [b.id] } : t) }));
  const res = savePlanEdits(job.id);
  assert.equal(res.ok, false);
  assert.ok(res.problems.some(p => /cycle/i.test(p.message) && p.taskIds.includes(a.id)), JSON.stringify(res.problems));
  assert.equal(J(job.id).planStale, true, 'nothing saved');
  const g = planGraph(J(job.id));
  assert.ok(g.problems.length > 0, 'the board sees it immediately');
  assert.equal(g.levels.flat().length, 3, 'the graph still draws every task');
  // A valid linear plan reads as a chain; a fork is parallel.
  patchJob(job.id, j => ({ tasks: j.tasks.map(t => t.id === a.id ? { ...t, dependsOn: [] } : t) }));
  const lin = planGraph(J(job.id));
  assert.equal(lin.linear, true);
  assert.deepEqual(lin.levels.map(l => l.length), [1, 1, 1]);
  assert.equal(lin.levels[1][0].role, 'producer');
  assert.equal(lin.levels[2][0].role, 'verifier');
  patchJob(job.id, j => ({ tasks: j.tasks.map(t => t.id === b.id ? { ...t, dependsOn: [] } : t) }));
  const fork = planGraph(J(job.id));
  assert.equal(fork.linear, false);
  assert.ok(fork.levels[0].every(n => n.parallel));
});

// ── F ───────────────────────────────────────────────────────────────────────
await test('F: every-task — accepting the final worker settles the job without a second Run', async () => {
  const job = makeJob('Every task final', 'every-task');
  patchJob(job.id, { presetName: undefined, goal: 'Write notes.' });
  const deps = engine({ tasks: [{ title: 'Write notes', detail: 'NOTES.md', role: 'impl', dependsOn: [] }] }, {
    'Write notes': async t => { await write(t, 'NOTES.md', '# notes'); return 'written'; },
  });
  await planJob(deps, job.id);
  approvePlanRevision(job.id);
  await runJob(deps, job.id);
  const t = J(job.id).tasks[0];
  assert.equal(t.status, 'review');
  assert.equal(acceptTask(job.id, t.id), true);
  assert.ok(!J(job.id).tasks.some(x => x.status === 'todo'), 'nothing To do');
  assert.equal(canContinueJob(job.id), true, 'Accept & continue still resumes');
  await runJob(deps, job.id); // what Accept & continue invokes
  assert.equal(deps.calls.at(-1), 'closing-review');
  assert.equal(J(job.id).status, 'done');
  assert.equal(deriveJobPhase(J(job.id)), 'complete');
  assert.equal(canContinueJob(job.id), false);
});

// ── G ───────────────────────────────────────────────────────────────────────
await test('G: V&V without a verdict is "complete · inconclusive", never pending or PASS', async () => {
  const job = makeJob('Inconclusive');
  const deps = engine(BEHOLD, BEHOLD_TASKS);
  await planJob(deps, job.id);
  approvePlanRevision(job.id);
  await runJob(deps, job.id);
  const j = J(job.id);
  const vvTask = j.tasks.find(t => t.title === 'Validate odd-meter artifact')!;
  assert.equal(vvTask.status, 'done');
  assert.equal(vvTask.modelVerdict, undefined);
  assert.equal(parseModelVerdict(vvTask.result), undefined);
  assert.equal(vvLabel(vvTask), 'V&V complete · verdict inconclusive');
  assert.equal(vvLabel({ status: 'todo' }), 'V&V pending');
  const rec = jobArtifactRecords(j)[0];
  assert.equal(rec.vv, undefined, 'no manufactured PASS');
  assert.equal(artifactReviewReadiness(j, rec).ready, true, 'verdict stays non-blocking (policy)');
});

// ── H ───────────────────────────────────────────────────────────────────────
await test('H: artifact inspector panels render files, verification, lineage and a Close control', async () => {
  const { job, artifactId } = await acceptedBehold('Panels');
  const project = getProjects().find(p => p.id === job.projectId)!;
  const render = (tab: 'files' | 'verification' | 'lineage') => renderToStaticMarkup(createElement(ArtifactInspector, {
    job, project, artifactId, tab, onTab: () => {}, onClose: () => {},
  }));
  const files = render('files');
  for (const s of ['index.html', 'styles.css', 'app.js', 'Entry point', 'r1', 'Implement metronome behavior', 'aria-label="Close inspector"']) assert.ok(files.includes(s), `files: ${s}`);
  const ver = render('verification');
  for (const s of ['LocAI deterministic checks', 'Model V&amp;V', 'verdict inconclusive', 'Repair history', 'Accepted']) assert.ok(ver.includes(s), `verification: ${s}`);
  const lin = render('lineage');
  for (const s of [artifactId, 'Revisions', 'Follow-up jobs', 'artifact · minted']) assert.ok(lin.includes(s) || lin.includes(s.replace(' · ', '.')), `lineage: ${s}`);
  const sheet = renderToStaticMarkup(createElement(HubSheet, { title: 'T', onClose: () => {} }, 'body'));
  assert.ok(sheet.includes('aria-label="Close"') && sheet.includes('role="dialog"'));
  assert.equal(shortToolLabel('Web search'), 'Web');
  assert.equal(shortToolLabel('Hosted shell'), 'Shell');
});

// ── I ───────────────────────────────────────────────────────────────────────
await test('I: diagnostics — dismiss exports nothing; safe excludes content; full includes it; secrets never', async () => {
  const job = makeJob('Diag export');
  const deps = engine(BEHOLD, {
    ...BEHOLD_TASKS,
    'Validate odd-meter artifact': async () => 'Secret-looking sk-ABCDEFGHIJKLMNOPQRSTUV123 and the report body.\nVERDICT: PASS',
  });
  await planJob(deps, job.id);
  approvePlanRevision(job.id);
  await runJob(deps, job.id);
  assert.equal(diagnosticsForChoice(job.id, 'dismiss'), null);
  const safe = diagnosticsForChoice(job.id, 'safe')!;
  assert.ok(!safe.includes('the report body'), 'safe: no worker reports (also not via artifact readiness)');
  assert.ok(!safe.includes("getElementById('beats')"), 'safe: no file contents');
  assert.ok(safe.includes('app.js') && safe.includes('"includesContent": false'), 'safe: names and states');
  const full = diagnosticsForChoice(job.id, 'full')!;
  assert.ok(full.includes('the report body'), 'full: reports');
  assert.ok(full.includes("getElementById('beats')"), 'full: file contents');
  assert.ok(!full.includes('sk-ABCDEFGHIJKLMNOPQRSTUV123') && full.includes('[redacted]'), 'full: secrets redacted');
});

// ── J ───────────────────────────────────────────────────────────────────────
await test('J: archive moves an executed job out of the active rail and changes nothing it recorded', async () => {
  const { job, artifactId } = await acceptedBehold('Archive me');
  const project = () => getProjects().find(p => p.id === job.projectId)!;
  const ledger = JSON.stringify(getLedger());
  const outcomes = JSON.stringify(getOutcomes());
  const artifacts = JSON.stringify(project().artifacts);
  const tasks = JSON.stringify(J(job.id).tasks);
  assert.ok(groupJobsForRail(getJobs()).recent.some(j => j.id === job.id));
  assert.equal(archiveJob(job.id), true);
  const g = groupJobsForRail(getJobs());
  assert.ok(!g.active.some(j => j.id === job.id) && !g.recent.some(j => j.id === job.id));
  assert.ok(g.archive.some(j => j.id === job.id));
  assert.equal(JSON.stringify(getLedger()), ledger, 'ledger unchanged');
  assert.equal(JSON.stringify(getOutcomes()), outcomes, 'telemetry unchanged');
  assert.equal(JSON.stringify(project().artifacts), artifacts, 'artifacts unchanged');
  assert.equal(JSON.stringify(J(job.id).tasks), tasks, 'task outcomes unchanged');
  assert.equal(jobArtifactRecords(J(job.id)).find(r => r.id === artifactId)?.acceptance, 'accepted');
  assert.equal(hydrationSelection(getJobs().filter(j => j.id === job.id), { ...NEW_JOB_SELECTION, newJobMode: false, composing: false }), null, 'archived jobs are not auto-selected');
  const draft = newJob('never run', '', ''); setJobs(prev => [...prev, draft]);
  assert.equal(archiveJob(draft.id), false, 'drafts are deleted, not archived');
  assert.equal(unarchiveJob(job.id), true);
  assert.ok(groupJobsForRail(getJobs()).recent.some(j => j.id === job.id));
});

// ── K ───────────────────────────────────────────────────────────────────────
await test('K: Create revision / Chain job make new linked jobs; the accepted history is untouched; revision produces r2', async () => {
  const { job, artifactId } = await acceptedBehold('Source');
  const project = () => getProjects().find(p => p.id === job.projectId)!;
  const sourceBefore = JSON.stringify(J(job.id));
  const artBefore = JSON.stringify(project().artifacts!.find(a => a.id === artifactId));
  assert.equal(createFollowUpJob(job.id, { kind: 'revision', objective: '   ', artifactId }), null, 'needs an objective');
  const rev = createFollowUpJob(job.id, { kind: 'revision', objective: 'Add an accent toggle.', artifactId })!;
  assert.ok(rev && rev.id !== job.id);
  assert.equal(rev.afterJobId, job.id);
  assert.equal(rev.followUpKind, 'revision');
  assert.equal(rev.revisionOf?.artifactId, artifactId);
  assert.equal(rev.settings.sourcePolicy, 'named-sources');
  assert.deepEqual([...(rev.settings.namedSources ?? [])].sort(), ['app.js', 'index.html', 'styles.css']);
  assert.ok(rev.goal.startsWith('Add an accent toggle.'));
  assert.equal(rev.tasks.length, 0);
  const chain = createFollowUpJob(job.id, { kind: 'chain', objective: 'Write a README.' })!;
  assert.equal(chain.afterJobId, job.id);
  assert.equal(chain.revisionOf, undefined);
  assert.match(chain.goal, /Context from the previous job/);
  // Run the revision: it edits only app.js, yet the artifact assembles from the source files.
  const deps = engine({ tasks: [
    { title: 'Add accent toggle', detail: 'edit app.js', role: 'impl', dependsOn: [] },
    { title: 'Validate revision', detail: 'check', role: 'vv', dependsOn: ['Add accent toggle'] },
  ] }, {
    'Add accent toggle': async t => {
      const read = await t('read_file', { name: 'index.html' });
      assert.doesNotMatch(read, /excluded|No file called/, 'revision crew can read the source entry');
      await write(t, 'app.js', `${JS}\n// accent`);
      return 'ok';
    },
    'Validate revision': async () => 'VERDICT: PASS',
  });
  await planJob(deps, rev.id);
  approvePlanRevision(rev.id);
  await runJob(deps, rev.id);
  const recs = jobArtifactRecords(J(rev.id));
  assert.equal(recs.length, 1);
  assert.equal(recs[0].revision, 2);
  assert.equal(recs[0].derivedFrom, artifactId);
  assert.deepEqual([...recs[0].files].sort(), ['app.js', 'index.html', 'styles.css']);
  assert.equal(recs[0].acceptance, 'candidate');
  assert.equal(recs[0].verification, 'pass');
  // History is immutable (the source job gained only its own log line and nothing else).
  const after = J(job.id);
  const strip = (j: HubJob) => JSON.stringify({ ...j, log: [], updatedAt: 0 });
  assert.equal(strip(after), strip(JSON.parse(sourceBefore)), 'source job unchanged apart from its log');
  const art = project().artifacts!.find(a => a.id === artifactId)!;
  assert.equal(JSON.stringify(art), artBefore, 'accepted r1 unchanged (file bytes may move on in the Project; the record does not)');
  assert.equal(jobArtifactRecords(after)[0].acceptance, 'accepted');
});

// ── L ───────────────────────────────────────────────────────────────────────
await test('L: Squad evidence — calls are not quality; first-pass vs repaired stays distinguishable', () => {
  assert.equal(observedConfidence(0), 0, 'no completed tasks → no confidence, however many calls');
  assert.ok(observedConfidence(1) < observedConfidence(10));
  const firstPass = outcomePerformance({ completionRate: 1, firstPassRate: 1, verifierPassRate: 1, userAcceptanceRate: 1 })!;
  const repaired = outcomePerformance({ completionRate: 1, firstPassRate: 0, verifierPassRate: 1, userAcceptanceRate: 1 })!;
  assert.ok(firstPass > repaired, 'repair is visible in the score');
  assert.equal(outcomePerformance({}), null, 'nothing measured → no score');
  assert.equal(outcomePerformance({ completionRate: 1 }), 1, 'an absent verifier is skipped, not counted as failure');
  assert.match(describeOutcome({ tasks: 2, completionRate: 1 }, observedConfidence(2)), /provisional/);
  assert.ok(describeOutcome({ tasks: 3, userAcceptanceRate: 1 }, 0.3).includes('accepted by you'), 'owner acceptance is its own signal');
  emitHubEvent('none', 'job.archived'); // tolerated for unknown ids
});

console.log(`v6.6.2 mission control gates: ${passed} passed, ${failed} failed. $0 — no provider or network call. Owner visual smokes are NOT proven.`);
process.exit(failed ? 1 : 0);
