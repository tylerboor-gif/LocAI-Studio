// v6.6.6.6 Gate H1/H3/H4 — every Mission Control surface consumes the canonical
// lifecycle: Build Crew never says "Working" on a settled job, context popovers
// never overlap, and the timeline begins at Lead planning.
import '../support/setup';
import { role, heldEngine, scriptedEngine, until } from '../support/fixtures';
import { strict as assert } from 'node:assert';
import { act } from 'react';
import TestRenderer from 'react-test-renderer';
import { ContextChip } from '../../src/components/MissionHeader';
import { crewStatusLine } from '../../src/components/HubBuildCrew';
import { timelineEmptyMessage } from '../../src/components/HubWorkspace';
import { ensureJobsLoaded, setJobs, getJobs, newJob, planJob, runJob, approvePlanRevision, isJobPlanning, isJobBusy, stopJob, stopJobByOwner, type HubJob, type HubTask } from '../../src/utils/hub';
import { ensureProjectsLoaded, setProjects } from '../../src/utils/projectStore';
import { proves, provesAsync, finishEvidenceSuite } from '../support/evidence';

await ensureJobsLoaded(); await ensureProjectsLoaded(); setProjects([]);
const J = (id: string): HubJob => getJobs().find(j => j.id === id)!;
const task = (id: string, over: Partial<HubTask> = {}): HubTask => ({ id, title: id, detail: 'x', roleId: 'w', status: 'done', dependsOn: [], createdBy: 'lead', order: 0, spendUsd: 0, ...over });
const base = (name: string, over: Partial<HubJob> = {}): HubJob => {
  const j = newJob(name, '', 'Do it.', { output: 'job', reviewPolicy: 'off', reviewGate: false, compactAtEnd: false } as never);
  j.roles = [role('lead', 'anthropic', 'claude-sonnet-5', { kind: 'lead', canWrite: false }), role('w', 'kimi', 'kimi-k3')];
  return { ...j, consentAt: 1, ...over };
};
const events = (id: string) => (J(id).events ?? []).map(e => e.type);

proves({ claim: 'mission.lifecycle_authority', id: 'v6666.h.crew_no_stale_working', evidence: 'production-behavior', sourceRef: 'HubBuildCrew.crewStatusLine ← jobActivity + deriveJobPhase' }, () => {
  const staleLease = { taskId: 'A', title: 'Write tablature.md', model: 'grok-4.7' };   // a lease the ledger still calls "leased"
  const blocked = base('Blocked', { status: 'stopped', tasks: [task('A', { status: 'blocked', finalOutcome: 'blocked', note: 'Blocked: out of repairs' })] });
  const review = base('Review', { status: 'stopped', tasks: [task('A', { finalOutcome: 'verified' })], closingReview: { outcome: 'needs-repair', summary: 's', defects: ['x'], checks: [], at: 1 } } as never);
  const done = base('Done', { status: 'done', tasks: [task('A', { finalOutcome: 'verified' })] });
  for (const j of [blocked, review, done]) setJobs([j]), assert.doesNotMatch(crewStatusLine(j, staleLease, 0), /Working/, `${j.name}: a stale lease never reads as Working`);
  assert.match(crewStatusLine(blocked, staleLease, 0), /blocked: A \(repairs exhausted\)/);
  assert.match(crewStatusLine(review, staleLease, 0), /closing review requires your decision/);
  assert.match(crewStatusLine(done, staleLease, 0), /all work settled/);
});

await provesAsync({ claim: 'mission.popover_collision', id: 'v6666.h.one_popover_open', evidence: 'production-mount', sourceRef: 'MissionHeader.ContextChip shared controller' }, async () => {
  let r!: TestRenderer.ReactTestRenderer;
  await act(async () => { r = TestRenderer.create(<div>
    <ContextChip id="corrections" tone="info" label="Plan corrections" defaultOpen>c</ContextChip>
    <ContextChip id="blocked" tone="danger" label="Blocked" defaultOpen>b</ContextChip>
    <ContextChip id="attention" tone="warn" label="Needs your attention">a</ContextChip>
  </div>); });
  const openIds = () => r.root.findAll(n => n.type === 'details' && n.props.open).map(n => n.props['data-context-chip']);
  assert.deepEqual(openIds(), ['blocked'], 'two defaults → only the most urgent (danger) is open');
  const summary = (id: string) => r.root.findAll(n => n.type === 'details' && n.props['data-context-chip'] === id)[0].findByType('summary');
  await act(async () => { summary('attention').props.onClick({ preventDefault() {} }); });
  assert.deepEqual(openIds(), ['attention'], 'opening one closes the others — never two panels stacked');
  await act(async () => { summary('attention').props.onClick({ preventDefault() {} }); });
  assert.deepEqual(openIds(), [], 'and it closes');
  r.unmount();
});

await provesAsync({ claim: 'mission.timeline_from_planning', id: 'v6666.h.no_nothing_while_planning', evidence: 'production-behavior', sourceRef: 'HubWorkspace.timelineEmptyMessage ← isJobPlanning (real planJob held mid-call)' }, async () => {
  const j = base('Planning', { status: 'draft', consentAt: undefined });
  setJobs([j]);
  const eng = heldEngine();
  const p = planJob(eng.deps, j.id);
  await eng.open(1);
  assert.equal(isJobPlanning(j.id), true, 'the Lead\'s planning request is in flight');
  const msg = timelineEmptyMessage(J(j.id), true)!;
  assert.doesNotMatch(msg, /Nothing has run yet/, 'never "Nothing has run yet" while the Lead is making a provider call');
  assert.match(msg, /Lead is planning/);
  assert.ok(events(j.id).includes('plan.started'));
  stopJob(j.id); await p.catch(() => {});
  await until(() => !isJobBusy(j.id), 'planning cancelled');
  assert.ok(events(j.id).includes('plan.cancelled'), 'a cancelled planning call is recorded as cancelled, not failed');
  assert.match(timelineEmptyMessage(J(j.id), false)!, /Planning activity is below/, 'afterwards the planning history still shows');
});

await provesAsync({ claim: 'mission.timeline_from_planning', id: 'v6666.h.lifecycle_events', evidence: 'production-behavior', sourceRef: 'hub.planJob / runJob / closing review / settleJobCompletion / stopJobByOwner emitHubEvent' }, async () => {
  const j = base('Events', { status: 'draft', consentAt: undefined, settings: { ...newJob('x', '', 'x').settings, output: 'job', reviewPolicy: 'final-output', reviewGate: false, compactAtEnd: false } as never });
  j.roles.push(role('ear', 'gpt', 'gpt-audio-1.5'));
  setJobs([j]);
  const eng = scriptedEngine({ plan: { tasks: [{ title: 'Write the notes', detail: 'Write notes.md summarizing the brief.', role: 'ear', dependsOn: [] }] }, tasks: { 'Write the notes': async tool => { await tool('write_file', { name: 'notes.md', content: '# notes', why: 'x' }); return 'done'; } } });
  await planJob(eng.deps, j.id);
  assert.deepEqual(['plan.started', 'plan.ready', 'plan.normalized', 'plan.awaiting-approval'].filter(e => events(j.id).includes(e)), ['plan.started', 'plan.ready', 'plan.normalized', 'plan.awaiting-approval'], 'planning → normalized/corrected → awaiting approval');
  approvePlanRevision(j.id);
  await runJob(eng.deps, j.id);
  await until(() => !isJobBusy(j.id) && J(j.id).status !== 'running', 'settles');
  const ev = events(j.id);
  for (const e of ['plan.approved', 'scheduler.started', 'task.started', 'review.started', 'review.settled', 'job.completed']) assert.ok(ev.includes(e), `${e} recorded`);
  assert.ok(ev.indexOf('plan.started') < ev.indexOf('task.started') && ev.indexOf('review.started') < ev.indexOf('job.completed'), 'in lifecycle order');
  const k = base('Owner stop', { status: 'planned', tasks: [task('A', { status: 'todo' })] }); setJobs(prev => [...prev, k]);
  stopJobByOwner(k.id);
  assert.ok(events(k.id).includes('job.stopped'), 'an owner stop is a recorded terminal event');
});

finishEvidenceSuite('v6.6.6.6 Gate H — Build Crew truth, one popover, timeline from Lead planning');
