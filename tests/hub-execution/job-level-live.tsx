// v6.6.6.9 final recovery D — job-level provider calls are LIVE activity; Stop
// appears only while something genuinely cancellable is active.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { ensureJobsLoaded, setJobs, getJobs, newJob, runJob, approvePlanRevision, isJobBusy, jobActivity, ownerAcceptWithReview, BUILT_IN_JOB_PRESETS, type HubJob, type HubTask } from '../../src/utils/hub';
import { activitySummary } from '../../src/components/HubWorkspace';
import { jobActions } from '../../src/utils/hubJobActions';
import { ensureProjectsLoaded, setProjects } from '../../src/utils/projectStore';
import { RUNTIME_FIXTURE_FILES } from '../../src/data/artifactRuntimeFixture';
import { role, scriptedEngine, until } from '../support/fixtures';
import { provesAsync, finishEvidenceSuite } from '../support/evidence';

await ensureJobsLoaded(); await ensureProjectsLoaded(); setProjects([]); setJobs([]);
const J = (id: string): HubJob => getJobs().find(j => j.id === id)!;
const preset = BUILT_IN_JOB_PRESETS.find(p => p.benchmark === 'tiny-stateful-website')!;

await provesAsync({ claim: 'hub.live_truth', id: 'recovery.d.closing_review_live_and_stop', evidence: 'production-behavior', sourceRef: 'hub beginJobCall/endJobCall → jobActivity → activitySummary + jobActions.stop' }, async () => {
  const j = newJob('Site', '', preset.goal, { ...preset.settings, jobCeilingUsd: 0, compactAtEnd: false } as never);
  j.roles = [role('lead', 'xai', 'grok-4.7', { kind: 'lead', canWrite: false }), role('impl', 'kimi', 'kimi-k3')];
  j.tasks = [{ id: 'b', title: 'Build the site', detail: 'x', roleId: 'impl', status: 'todo', dependsOn: [], createdBy: 'lead', order: 0, spendUsd: 0, checks: [{ kind: 'interactive-web', entry: 'index.html' }] } as HubTask];
  j.status = 'planned'; setJobs(prev => [...prev, j]); approvePlanRevision(j.id);
  const eng = scriptedEngine({ tasks: { 'Build the site': async tool => { for (const f of RUNTIME_FIXTURE_FILES) await tool('write_file', { name: f.name, content: f.text, why: 'x' }); return 'ok'; } } });
  let release!: () => void; const gate = new Promise<void>(r => { release = r; });
  const inner = eng.deps.runTurn;
  eng.deps.runTurn = async (a: Parameters<typeof inner>[0]) => { const u = JSON.stringify(a.messages); if (/The crew finished/.test(u)) await gate; return inner(a); };
  await runJob(eng.deps, j.id);
  await until(() => !isJobBusy(j.id) && J(j.id).status !== 'running', 'awaiting owner', 10000);
  // Owner review: no provider call → nothing live → no Stop.
  assert.equal(jobActivity(j.id).live.length, 0);
  assert.equal(jobActions(J(j.id), { running: isJobBusy(j.id), liveRequests: 0 }).stop.available, false, 'during owner review Stop disappears');
  const pending = ownerAcceptWithReview(eng.deps, j.id);
  await until(() => jobActivity(j.id).live.some(a => a.kind === 'closing-review'), 'closing review is LIVE', 5000);
  assert.equal(activitySummary(jobActivity(j.id), J(j.id)), 'grok-4.7 · closing review · live', 'never shown as idle while spend occurs');
  assert.equal(jobActions(J(j.id), { running: isJobBusy(j.id), liveRequests: jobActivity(j.id).live.length }).stop.available, true, 'Stop is available while the review call is cancellable');
  release(); await pending;
  await until(() => !isJobBusy(j.id) && J(j.id).status !== 'running', 'settles', 10000);
  assert.equal(jobActivity(j.id).live.length, 0, 'the job-level call ends cleanly');
});

finishEvidenceSuite('v6.6.6.9 final recovery — job-level live activity + Stop truth');
