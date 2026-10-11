// v6.6.6.4 Gate A — parallel execution truth, through the REAL scheduler.
// Two worker roles run two independent tasks at once; the provider boundary
// (`deps.runTurn`) holds each request open until the test settles it.
import { heldEngine, role, until, tick,connections } from '../support/fixtures';
import { strict as assert } from 'node:assert';
import { act, createElement } from 'react';
import TestRenderer from 'react-test-renderer';
import {
  ensureJobsLoaded, setJobs, getJobs, newJob, runJob, approvePlanRevision, stopJobByOwner, resumeTaskWith,
  jobActivity, activeAttemptForTask, subscribeActiveAttempts, taskLiveState, type HubJob, type HubTask,
} from '../../src/utils/hub';
import { ensureProjectsLoaded, setProjects } from '../../src/utils/projectStore';
import { ensureTaskLedger, loadLedger } from '../../src/utils/buildLedger';
import { PlanFlow } from '../../src/components/HubMissionControlUI';
import { liveBurn, activitySummary } from '../../src/components/HubWorkspace';
import { proves, provesAsync, finishEvidenceSuite } from '../support/evidence';

await ensureJobsLoaded(); await ensureProjectsLoaded(); setProjects([]); setJobs([]);

const task = (id: string, roleId: string, over: Partial<HubTask> = {}): HubTask => ({ id, title: id, detail: 'Write a short note.', roleId, status: 'todo', dependsOn: [], createdBy: 'lead', order: 0, spendUsd: 0, ...over });
function parallelJob(name: string): HubJob {
  const j = newJob(name, '', 'Two independent notes.', { output: 'job', maxParallel: 2, jobCeilingUsd: 0, reviewPolicy: 'off', reviewGate: false, compactAtEnd: false, maxRepairs: 0 } as never);
  j.roles = [role('alpha', 'kimi', 'kimi-k3'), role('beta', 'kimi', 'kimi-k2.6')];
  j.tasks = [task('Task A', 'alpha'), task('Task B', 'beta')];
  setJobs(prev => [...prev, j]);
  approvePlanRevision(j.id);
  return getJobs().find(x => x.id === j.id)!;
}
const J = (id: string) => getJobs().find(j => j.id === id)!;

// Every state the authority publishes for task A, in order.
const seen: string[] = [];
let watchJob = '';
subscribeActiveAttempts(() => {
  const a = watchJob ? activeAttemptForTask(watchJob, 'Task A') : null;
  if (a && seen[seen.length - 1] !== a.state) seen.push(a.state);
});

await provesAsync({ claim: 'hub.parallel_attempt_truth', id: 'v6664.a.parallel_live', evidence: 'production-behavior', sourceRef: 'src/utils/hub.ts runJob → publishActiveAttempt / jobActivity' }, async () => {
  const job = parallelJob('Parallel'); watchJob = job.id;
  const eng = heldEngine();
  const run = runJob(eng.deps, job.id);
  await eng.open(2);
  await until(() => jobActivity(job.id).running.length === 2, 'both attempts running');
  const act2 = jobActivity(job.id);
  assert.equal(act2.state, 'parallel');
  assert.equal(act2.live.length, 2, 'two live records, not one slot');
  assert.deepEqual(act2.live.map(a => a.taskId).sort(), ['Task A', 'Task B']);
  assert.ok(seen.includes('dispatching') && seen.includes('running') && seen.indexOf('dispatching') < seen.indexOf('running'), `dispatching precedes running: ${seen.join('→')}`);

  // Finish B FIRST — the v6.6.6.3 defect cleared the job slot here.
  eng.pending.get('Task B')!.resolve('B done');
  await until(() => J(job.id).tasks.find(t => t.id === 'Task B')!.status !== 'doing', 'B settled');
  const mid = jobActivity(job.id);
  assert.equal(mid.live.length, 1, 'A still live after B finished');
  assert.equal(mid.headline?.taskId, 'Task A');
  const burn = liveBurn(mid, [], job.id, Date.now());
  assert.equal(burn.kind, 'live', 'live burn stays live until the LAST request ends');
  assert.notEqual(burn.value, '$0.00/min');

  eng.pending.get('Task A')!.resolve('A done');
  await run;
  assert.equal(jobActivity(job.id).state, 'idle');
  assert.equal(liveBurn(jobActivity(job.id), [], job.id, Date.now()).value, '$0.00/min');
});

await provesAsync({ claim: 'hub.parallel_attempt_truth', id: 'v6664.a.stop_clears_all', evidence: 'production-behavior', sourceRef: 'src/utils/hub.ts stopJobByOwner → stopJob → clearActiveAttempt' }, async () => {
  const job = parallelJob('Stop parallel');
  const eng = heldEngine();
  const run = runJob(eng.deps, job.id);
  await eng.open(2);
  await until(() => jobActivity(job.id).live.length === 2, 'two live');
  const r = stopJobByOwner(job.id);
  assert.equal(r.ok, true, r.reason);
  await run.catch(() => {});
  assert.equal(jobActivity(job.id).state, 'idle', 'every attempt cleared by Stop');
  assert.equal(J(job.id).status, 'stopped');
});

await provesAsync({ claim: 'hub.parallel_attempt_truth', id: 'v6664.a.queued_not_running', evidence: 'production-behavior', sourceRef: 'src/utils/hub.ts resumeTaskWith + taskLiveState' }, async () => {
  const j = newJob('Queued', '', 'x', { output: 'job',allowUnknownSpend:true } as never);
  const t = task('Blocked task', 'alpha', { status: 'blocked' });
  j.roles = [role('alpha', 'kimi', 'kimi-k3'), role('fallback', 'kimi', 'kimi-k2.6')]; j.tasks = [t]; j.consentAt = 1;
  setJobs(prev => [...prev, j]);
  await loadLedger(j.id); ensureTaskLedger(j.id, t);
  assert.equal(resumeTaskWith(j.id, t.id, { executionRoleId:'fallback', provider: 'kimi', model: 'kimi-k2.6', reason: 'owner' },{connections,catalogs:{kimi:[{id:'kimi-k2.6'}]}}).ok, true);
  const a = activeAttemptForTask(j.id, t.id);
  assert.equal(a?.state, 'queued');
  assert.equal(taskLiveState(J(j.id).tasks[0], a), 'queued', 'a queued recovery never renders as running');
  assert.equal(liveBurn(jobActivity(j.id), [], j.id, Date.now()).value, '$0.00/min', 'queued spends nothing');
  assert.match(activitySummary(jobActivity(j.id), J(j.id)), /queued .* no request yet/);
  // A blocked task with a stale RUNNING record still cannot look live.
  assert.equal(taskLiveState({ status: 'blocked' }, { state: 'running' }), 'none');
});

await provesAsync({ claim: 'hub.active_dag_visual', id: 'v6664.a.dag_mount', evidence: 'production-mount', sourceRef: 'src/components/HubMissionControlUI.tsx PlanFlow → FlowNode useTaskLiveState' }, async () => {
  const job = parallelJob('DAG');
  const eng = heldEngine();
  let r!: TestRenderer.ReactTestRenderer;
  await act(async () => { r = TestRenderer.create(createElement(PlanFlow, { job: J(job.id), onOpenTask: () => {}, tint: () => 'red' })); });
  const nodes = () => r.root.findAll(n => n.type === 'button' && typeof n.props['data-task-live'] === 'string');
  assert.deepEqual(nodes().map(n => n.props['data-task-live']), ['none', 'none'], 'nothing live before run');
  const run = runJob(eng.deps, job.id);
  await eng.open(2);
  await until(() => jobActivity(job.id).running.length === 2, 'running');
  await act(async () => { r.update(createElement(PlanFlow, { job: J(job.id), onOpenTask: () => {}, tint: () => 'red' })); await tick(20); });
  assert.deepEqual(nodes().map(n => n.props['data-task-live']), ['live', 'live'], 'both parallel tasks lifted');
  assert.ok(nodes().every(n => /\bis-live\b/.test(n.props.className)));
  assert.match(r.root.findByProps({ id: 'hub-plan-flow' }).props.className, /has-live/);
  await act(async () => { eng.pending.get('Task B')!.resolve(); await until(() => J(job.id).tasks.find(t => t.id === 'Task B')!.status !== 'doing', 'B'); });
  await act(async () => { r.update(createElement(PlanFlow, { job: J(job.id), onOpenTask: () => {}, tint: () => 'red' })); await tick(20); });
  const states = Object.fromEntries(nodes().map(n => [n.props.title.split('\n')[0], n.props['data-task-live']]));
  assert.equal(states['Task A'], 'live'); assert.equal(states['Task B'], 'none', 'the settled task lands, the live one stays lifted');
  await act(async () => { eng.pending.get('Task A')!.resolve(); await run; });
  r.unmount();
});

proves({ claim: 'hub.parallel_attempt_truth', id: 'v6664.a.snapshot_stable', evidence: 'production-behavior', sourceRef: 'src/utils/hub.ts jobActivity memo' }, () => {
  // useSyncExternalStore requires a stable snapshot while nothing changed.
  const id = getJobs()[0].id;
  assert.equal(jobActivity(id), jobActivity(id));
});

finishEvidenceSuite('v6.6.6.4 Gate A — parallel execution truth');
