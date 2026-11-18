// v6.6.6.6 Gate H1/H4 — UI / Button Honesty (the former "Button honesty check"
// Hub preset, now a permanent Bench suite).
//
// OWNER CORRECTION: Stop Job is driven ONLY by stoppable execution — a live
// request/controller, or approved runnable work the scheduler will start.
// Blocked, passive Review Required, Paused and Complete render no Stop. An
// explicit owner Stop keeps its provenance: the stale-`stopped` cleanup never
// relabels it Complete. Proven through the action authority AND the mounted Hub,
// with the closing-review case driven by the REAL engine held mid-request.
import '../support/setup';
import { role, heldEngine, until, openMore } from '../support/fixtures';
import { strict as assert } from 'node:assert';
import { act } from 'react';
import TestRenderer from 'react-test-renderer';
import { HubWorkspace } from '../../src/components/HubWorkspace';
import { BannerSlot } from '../../src/components/TipsSlot';
import {
  ensureJobsLoaded, setJobs, getJobs, newJob, deriveJobPhase, jobActivity, runJob, approvePlanRevision, isJobRunning, stopJobByOwner,
  type HubJob, type HubTask, type HubEngineDeps,
} from '../../src/utils/hub';
import { jobActions } from '../../src/utils/hubJobActions';
import { missionState } from '../../src/components/MissionHeader';
import { ensureProjectsLoaded, setProjects } from '../../src/utils/projectStore';
import { proves, provesAsync, finishEvidenceSuite } from '../support/evidence';

await ensureJobsLoaded(); await ensureProjectsLoaded(); setProjects([]);
(globalThis as { confirm?: unknown }).confirm = () => true;
(globalThis as { alert?: unknown }).alert = () => {};
type R = TestRenderer.ReactTestRenderer;
const byAttr = (r: R, attr: string) => r.root.findAll(n => typeof n.type === 'string' && n.props[attr] !== undefined);
const settle = () => act(async () => { await new Promise(res => setTimeout(res, 30)); });
const noEngine = { onSpend: () => {}, getConnections: () => [], runTurn: async () => {} } as unknown as HubEngineDeps;
const task = (id: string, over: Partial<HubTask> = {}): HubTask => ({ id, title: id, detail: 'x', roleId: 'a', status: 'done', dependsOn: [], createdBy: 'lead', order: 0, spendUsd: 0, ...over });
function job(name: string, status: HubJob['status'], tasks: HubTask[], over: Partial<HubJob> = {}): HubJob {
  const j = newJob(name, '', 'Do the work.', { output: 'job', reviewPolicy: 'off', reviewGate: false } as never);
  j.roles = [role('lead', 'anthropic', 'claude-sonnet-5', { kind: 'lead', canWrite: false }), role('a', 'kimi', 'kimi-k3')];
  return { ...j, status, tasks, consentAt: Date.now(), ...over };
}

const blocked = job('Blocked', 'stopped', [task('A', { status: 'blocked' }), task('B', { status: 'todo', dependsOn: ['A'] })]);
const reviewRequired = job('Review required', 'stopped', [task('A', { finalOutcome: 'verified' })],
  { closingReview: { outcome: 'needs-repair', summary: 'x', defects: ['missing section'], checks: [], at: 1 } } as never);
const needsReview = job('Needs review', 'stopped', [task('A', { status: 'review', verification: 'passed' })]);
const paused = job('Paused', 'stopped', [task('A', { status: 'todo' })]);
const complete = job('Complete (stale stopped status)', 'stopped', [task('A', { finalOutcome: 'verified' }), task('B', { finalOutcome: 'verified' })]);
const failedSettled = job('Ended with failures', 'stopped', [task('A', { finalOutcome: 'verified' }), task('B', { finalOutcome: 'failed', verification: 'failed' })]);
/* The provenance case: the owner stopped the job AFTER every task settled (e.g. during the closing review). */
const ownerStoppedSettled = job('Owner stopped (all settled)', 'stopped', [task('A', { finalOutcome: 'verified' })], { ownerStoppedAt: 1, consentAt: undefined });
const ownerStoppedPending = job('Owner stopped (work pending)', 'stopped', [task('A', { status: 'todo' })], { ownerStoppedAt: 1, consentAt: undefined });
const approvedPending = job('Approved, scheduled', 'planned', [task('A', { status: 'todo' })]);

proves({ claim: 'ui.button_honesty', id: 'v6666.h.stop_only_for_execution', evidence: 'production-behavior', sourceRef: 'src/utils/hubJobActions.ts jobActions (live || scheduled runnable work)' }, () => {
  const stop = (j: HubJob, rt = {}) => jobActions(j, rt).stop.available;
  assert.equal(stop(blocked), false, 'Blocked → no Stop (nothing executing, nothing runnable)');
  assert.equal(stop(reviewRequired), false, 'passive Review Required → no Stop');
  assert.equal(stop(needsReview), false, 'passive Needs review → no Stop');
  assert.equal(stop(paused), false, 'Paused → no Stop');
  assert.equal(stop(complete), false, 'Complete → no Stop');
  assert.equal(stop(failedSettled), false, 'Ended with failures → no Stop');
  assert.equal(stop(ownerStoppedSettled), false, 'already stopped by you → no Stop');
  assert.equal(stop(approvedPending), true, 'approved runnable work the scheduler will start → Stop');
  assert.equal(stop({ ...approvedPending, planStale: true }), false, 'stale plan is not scheduled work');
  assert.equal(stop(reviewRequired, { running: true }), true, 'a live controller (e.g. closing-review request) → Stop');
  assert.equal(stop(blocked, { liveRequests: 1 }), true, 'a live provider request → Stop');
  assert.equal(jobActions(paused).run.available, true, 'Paused offers Resume (Run), so it is never stranded');
  assert.equal(jobActions(blocked).run.available, false);
});

proves({ claim: 'ui.owner_stop_provenance', id: 'v6666.h.owner_stop_kept', evidence: 'production-behavior', sourceRef: 'hub.deriveJobPhase ownerStoppedAt-first + MissionHeader.missionState' }, () => {
  const st = (j: HubJob) => missionState(j, deriveJobPhase(j), false, jobActivity(j.id));
  for (const j of [ownerStoppedSettled, ownerStoppedPending]) {
    assert.equal(deriveJobPhase(j), 'stopped', `${j.name}: owner Stop outranks settled-work cleanup`);
    assert.deepEqual([st(j).kind, st(j).label], ['stopped', 'Stopped by you']);
    assert.equal(jobActions(j).reopen.available, true);
  }
  assert.deepEqual([deriveJobPhase(complete), st(complete).label], ['complete', 'Complete'], 'only a NON-owner stale status is cleaned up');
  assert.deepEqual([deriveJobPhase(paused), st(paused).label], ['stopped', 'Paused']);
  assert.equal(st(failedSettled).kind, 'failed');
  assert.equal(deriveJobPhase(reviewRequired), 'review-required');
  assert.equal(deriveJobPhase(blocked), 'blocked');
});

async function mount(engine: HubEngineDeps = noEngine): Promise<R> {
  let r!: R;
  await act(async () => { r = TestRenderer.create(<><BannerSlot /><HubWorkspace engine={engine} catalogs={{} as never} connections={[]} active /></>); });
  await settle();
  return r;
}
/* v6.8.7.5 Gate 3 — a live job's Stop is the header's primary; Stop for approved work that has not started is in the More sheet. Count both. */
const stops = async (r: R) => { await openMore(r); return byAttr(r, 'data-stop-job').length + byAttr(r, 'data-stop-scheduled').length; };
const textOf = (n: TestRenderer.ReactTestInstance | string): string => typeof n === 'string' ? n : n.children.map(textOf).join('');

await provesAsync({ claim: 'ui.button_honesty', id: 'v6666.h.mounted_passive_states', evidence: 'production-mount', sourceRef: 'src/components/HubWorkspace.tsx action bar ← jobActions' }, async () => {
  for (const [j, wantStop, wantState] of [
    [blocked, 0, 'blocked'], [reviewRequired, 0, 'review-required'], [needsReview, 0, 'needs-review'], [paused, 0, 'stopped'],
    [complete, 0, 'complete'], [failedSettled, 0, 'failed'], [ownerStoppedSettled, 0, 'stopped'], [approvedPending, 1, undefined],
  ] as const) {
    setJobs([j]);
    const r = await mount();
    assert.equal(await stops(r), wantStop, `${j.name}: ${wantStop ? 'one Stop' : 'no Stop'}`);
    if (wantState) assert.equal(byAttr(r, 'data-mission-state')[0]?.props['data-mission-state'], wantState, `${j.name}: state chip`);
    if (j === approvedPending) assert.equal(byAttr(r, 'data-run-job').length, 1, 'Stop sits beside Run, never replacing it');
    if (j === paused) assert.match(textOf(byAttr(r, 'data-run-job')[0]), /Resume/, 'Paused offers Resume');
    if (j === ownerStoppedSettled) assert.equal(byAttr(r, 'data-reopen-job').length, 1, 'owner-stopped offers Reopen');
    r.unmount();
  }
});

await provesAsync({ claim: 'ui.button_honesty', id: 'v6666.h.active_closing_review', evidence: 'production-mount', sourceRef: 'hub.runJob closing review (live controller) → jobActions → HubWorkspace Stop' }, async () => {
  const base = newJob('Closing review in flight', '', 'Do the work.', { output: 'job', reviewPolicy: 'final-output', reviewGate: false, compactAtEnd: false } as never);
  base.roles = [role('lead', 'anthropic', 'claude-sonnet-5', { kind: 'lead', canWrite: false }), role('a', 'kimi', 'kimi-k3')];
  base.tasks = [task('A', { status: 'todo' })]; base.status = 'planned';
  setJobs([base]); approvePlanRevision(base.id);
  const eng = heldEngine();
  const run = runJob(eng.deps, base.id);
  await eng.open(1); eng.pending.get('A')!.resolve('done');
  await until(() => eng.pending.has('__review__'), 'the closing-review request is open');
  assert.equal(isJobRunning(base.id), true, 'the closing review runs under the live controller');
  assert.equal(jobActions(getJobs().find(x => x.id === base.id)!, { running: true }).stop.available, true);
  const r = await mount(eng.deps);
  assert.equal(await stops(r), 1, 'an ACTIVE closing-review request renders Stop');
  // The owner stops it — every task has settled, yet the provenance must survive.
  assert.equal(stopJobByOwner(base.id).ok, true);
  await run.catch(() => {}); await settle();
  const after = getJobs().find(x => x.id === base.id)!;
  assert.deepEqual([deriveJobPhase(after), missionState(after, deriveJobPhase(after), false, jobActivity(after.id)).label], ['stopped', 'Stopped by you'], 'owner Stop is never relabelled Complete');
  assert.equal(await stops(r), 0, 'and no Stop remains once it is stopped');
  r.unmount();
});

/* Visibility matrix only. Native production interaction proofs live in approval-resolvers and mounted-ui/hub-product-truth. */
await provesAsync({ claim: 'hub.action_visibility.lifecycle', id: 'v67.h.approve_run_stop_visible_only_in_valid_states', evidence: 'production-mount', sourceRef: 'src/components/HubWorkspace.tsx (Approve Plan · Run/Resume · Stop) ← deriveJobPhase / jobActions' }, async () => {
  const awaiting = job('Awaiting approval', 'planned', [task('A', { status: 'todo' })], { consentAt: undefined });
  const blockedWhy = job('Blocked with a reason', 'stopped', [task('A', { status: 'blocked', verification: 'failed', checkResults: [{ kind: 'interactive-web', passed: false, target: 'runtime bridge', detail: 'Runtime II bridge: model.invoke was never attempted (no host receipt was produced)' }] } as never)]);
  const table: Array<[HubJob, string, { approve: number; run: number; stop: number }]> = [
    [awaiting, 'awaiting-approval', { approve: 1, run: 0, stop: 0 }],   // only Approve Plan is offered before consent
    [approvedPending, 'approved + scheduled', { approve: 0, run: 1, stop: 1 }],   // Run, with Stop beside it
    [paused, 'paused', { approve: 0, run: 1, stop: 0 }],                // Resume, no Stop (nothing is executing)
    [blockedWhy, 'blocked', { approve: 0, run: 0, stop: 0 }],           // none of the three
    [complete, 'complete', { approve: 0, run: 0, stop: 0 }],
    [needsReview, 'needs-review', { approve: 0, run: 0, stop: 0 }],
  ];
  for (const [j, label, want] of table) {
    setJobs([j]); const r = await mount();
    assert.equal(byAttr(r, 'data-approve-plan').length, want.approve, `${label}: Approve Plan ${want.approve ? 'is' : 'is NOT'} offered`);
    assert.equal(byAttr(r, 'data-run-job').length, want.run, `${label}: Run/Resume ${want.run ? 'is' : 'is NOT'} offered`);
    assert.equal(await stops(r), want.stop, `${label}: Stop ${want.stop ? 'is' : 'is NOT'} offered`);
    if (j === paused) assert.match(textOf(byAttr(r, 'data-run-job')[0]), /Resume/);
    r.unmount();
  }
  // a blocked job says WHY owner review is not available, and lists the specific failing check (no silent missing controls)
  setJobs([blockedWhy]); const r = await mount();
  assert.equal(byAttr(r, 'data-review-locked').length, 1, 'blocked: the locked-review explanation is shown');
  assert.match(textOf(byAttr(r, 'data-review-locked')[0]), /model\.invoke was never attempted/);
  r.unmount();
});

finishEvidenceSuite('v6.6.6.6 Gate H — Stop from stoppable execution only; owner-stop provenance');
