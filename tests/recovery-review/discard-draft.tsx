// v6.6.6.6 Gate I — Discard draft (one term, from the initial composer onward,
// no resurrection) and Standalone source honesty. Mounted through the real Hub.
import '../support/setup';
import { role } from '../support/fixtures';
import { strict as assert } from 'node:assert';
import { act } from 'react';
import TestRenderer from 'react-test-renderer';
import { HubWorkspace } from '../../src/components/HubWorkspace';
import { BannerSlot } from '../../src/components/TipsSlot';
import { ensureJobsLoaded, setJobs, getJobs, newJob, effectiveSourceNames, draftClearBlockers, clearDraft, type HubJob, type HubEngineDeps } from '../../src/utils/hub';
import { ensureProjectsLoaded, setProjects } from '../../src/utils/projectStore';
import { newProject } from '../../src/utils/projectChat';
import { rememberPendingHubSeed, takePendingHubSeed } from '../../src/utils/hubSeed';
import { ensureTaskLedger, peekLedger, acquireLease } from '../../src/utils/buildLedger';
import { jobActions } from '../../src/utils/hubJobActions';
import { provesAsync, proves, finishEvidenceSuite } from '../support/evidence';

await ensureJobsLoaded(); await ensureProjectsLoaded(); setProjects([]);
(globalThis as { confirm?: unknown }).confirm = () => true;
(globalThis as { alert?: unknown }).alert = () => {};
type R = TestRenderer.ReactTestRenderer; type N = TestRenderer.ReactTestInstance;
const textOf = (n: N | string): string => typeof n === 'string' ? n : n.children.map(textOf).join('');
const byAttr = (r: R, attr: string) => r.root.findAll(n => typeof n.type === 'string' && n.props[attr] !== undefined);
const settle = () => act(async () => { await new Promise(res => setTimeout(res, 40)); });
const noEngine = { onSpend: () => {}, getConnections: () => [], runTurn: async () => {} } as unknown as HubEngineDeps;
async function mount(seed?: unknown): Promise<R> {
  let r!: R;
  await act(async () => { r = TestRenderer.create(<><BannerSlot /><HubWorkspace engine={noEngine} catalogs={{} as never} connections={[]} active {...(seed ? { seed: seed as never } : {})} /></>); });
  await settle(); return r;
}
/* v6.8.7.5 Gate 6a — with no jobs the box is the first screen; the hand set-up is "Set it up by hand". */
async function byHand(r: R): Promise<void> { await act(async () => r.root.findAll(n => n.type === 'button' && n.props['data-brief-by-hand'] !== undefined)[0].props.onClick()); await settle(); }
const draftJob = (name: string): HubJob => {
  const j = newJob(name, '', 'A goal that never ran.', { output: 'job' } as never);
  j.roles = [role('lead', 'anthropic', 'claude-sonnet-5', { kind: 'lead', canWrite: false })];
  return j;
};

await provesAsync({ claim: 'hub.discard_draft', id: 'v6666.i.initial_composer', evidence: 'production-mount', sourceRef: 'HubWorkspace.tsx composer banner Discard draft → clearPendingHubSeed' }, async () => {
  setJobs([]);
  rememberPendingHubSeed({ name: 'Handoff from Work Queue', goal: 'fix it' } as never);
  /* Gate 6a: with no jobs the box is first, so the initial never-run composer is the one a handoff opens. */
  const r = await mount({ name: 'Handoff from Work Queue', goal: 'fix it' });
  const btn = byAttr(r, 'data-discard-draft');
  assert.equal(btn.length, 1, 'Discard draft is offered on the INITIAL never-run composer');
  assert.equal(btn[0].props['data-discard-scope'], 'composer');
  assert.equal(textOf(btn[0]), 'Discard draft', 'one term everywhere');
  await act(async () => { btn[0].props.onClick(); }); await settle();
  assert.equal(takePendingHubSeed(), null, 'the pending handoff is deleted');
  assert.equal(getJobs().length, 0, 'nothing was created');
  r.unmount();
});

await provesAsync({ claim: 'hub.discard_draft', id: 'v6666.i.saved_draft_no_resurrection', evidence: 'production-mount', sourceRef: 'HubWorkspace rail Discard draft → hub.clearDraft (+ discardJobLedger)' }, async () => {
  const d = draftJob('Never-run draft'), keep = draftJob('Other draft');
  setJobs([d, keep]);
  ensureTaskLedger(d.id, { id: 't', title: 't', roleId: 'lead' });
  assert.ok(peekLedger(d.id));
  const r = await mount();
  const x = r.root.findAll(n => n.type === 'button' && n.props['data-discard-draft-rail'] !== undefined && textOf(n.parent!).includes('Never-run draft'))[0];
  assert.match(String(x.props.title), /^Discard draft/);
  await act(async () => { x.props.onClick({ stopPropagation() {} }); }); await settle();
  assert.equal(getJobs().some(j => j.id === d.id), false, 'removed from the rail');
  assert.equal(peekLedger(d.id), null, 'its ledger is gone');
  assert.ok(getJobs().some(j => j.id === keep.id), 'other drafts are untouched');
  r.unmount();
  const again = await mount();
  assert.ok(!again.root.findAll(n => typeof n.type === 'string' && textOf(n) === 'Never-run draft').length, 'no resurrection on remount');
  again.unmount();
});

await provesAsync({ claim: 'hub.standalone_sources', id: 'v6666.i.standalone_no_project_selected', evidence: 'production-mount', sourceRef: 'HubWorkspace Composer Sources & context (no Project)' }, async () => {
  setJobs([]); setProjects([]);
  const r = await mount(); await byHand(r);
  const tab = byAttr(r, 'data-source-tab').find(n => n.props['data-source-tab'] === 'project')!;
  assert.equal(textOf(tab), 'Project files · none', 'the Project tab says there is nothing');
  assert.equal(byAttr(r, 'data-no-project').length, 1, 'an explicit Standalone / no-Project state, not a "project has no files" message');
  assert.ok(!r.root.findAll(n => typeof n.type === 'string' && n.props['data-inventory'] === 'project-files').length, 'no Project file chips can look selected');
  r.unmount();
  // With a Project, the normal inventory returns.
  const p = newProject('Real project'); p.files = [{ name: 'notes.md', text: 'x' } as never]; setProjects([p]); setJobs([]);
  /* Gate 6a: the unsaved composer with a Project available is the one a handoff opens (the box is first with no jobs). */
  const r2 = await mount({ name: 'Handoff', goal: '' });
  assert.equal(textOf(byAttr(r2, 'data-source-tab').find(n => n.props['data-source-tab'] === 'project')!), 'Project files');
  assert.equal(byAttr(r2, 'data-no-project').length, 0);
  r2.unmount();
});

proves({ claim: 'hub.standalone_sources', id: 'v6666.i.envelope_authority', evidence: 'production-behavior', sourceRef: 'hub.effectiveSourceNames (unchanged authority)' }, () => {
  const j = draftJob('Standalone'); j.settings.sourcePolicy = 'all-project-sources'; j.settings.filesInScope = ['ghost.md'];
  assert.deepEqual(effectiveSourceNames(j, null), [], 'no Project → no Project sources in the context envelope, whatever stale settings say');
});

/* Owner guard: once ANY real provider attempt or its evidence exists, Discard
   draft is unavailable — even when the job still looks draft-like (status
   `draft`, $0 spend, no startedAt, no execution telemetry). */
await provesAsync({ claim: 'hub.discard_draft', id: 'v6666.i.unavailable_with_attempt_evidence', evidence: 'production-mount', sourceRef: 'hub.draftClearBlockers (ledger attempts / task attempt evidence) → hubJobActions.clearDraft → HubWorkspace' }, async () => {
  const cases: Array<[string, (j: HubJob) => void]> = [
    ['ledger attempt only', j => { ensureTaskLedger(j.id, { id: 't1', title: 't1', roleId: 'lead' }); acquireLease(j.id, 't1', { roleId: 'lead', provider: 'anthropic', model: 'claude-sonnet-5' }); }],
    ['task attempt counter', j => { j.tasks[0].attempts = 1; }],
    ['sent request receipt', j => { j.tasks[0].requestConfig = { requested: {}, admitted: {}, dropped: [], sent: { effort: 'low' }, provider: 'anthropic', model: 'claude-sonnet-5', at: 1 }; }],
    ['superseded attempt history', j => { j.tasks[0].priorAttempts = [{ at: 1, reason: 'inputs changed' }]; }],
    ['a result with no telemetry', j => { j.tasks[0].result = 'partial reply'; }],
  ];
  for (const [label, arm] of cases) {
    const j = draftJob(`Draft-like: ${label}`);
    j.tasks = [{ id: 't1', title: 't1', detail: 'x', roleId: 'lead', status: 'todo', dependsOn: [], createdBy: 'lead', order: 0, spendUsd: 0 }];
    assert.equal(j.status, 'draft'); assert.equal(j.totalUsd, 0); assert.equal(j.startedAt, undefined);
    arm(j);
    setJobs([j]);
    assert.ok(draftClearBlockers(j).length > 0, `${label}: blocked`);
    assert.equal(jobActions(j).clearDraft.enabled, false, `${label}: action disabled`);
    assert.equal((await clearDraft(j.id)).ok, false, `${label}: the engine refuses too`);
    assert.ok(getJobs().some(x => x.id === j.id), `${label}: the job survives`);
    const r = await mount();
    assert.equal(r.root.findAll(n => n.type === 'button' && n.props['data-discard-draft-rail'] !== undefined).length, 0, `${label}: no rail Discard`);
    assert.ok(r.root.findAll(n => n.type === 'button' && n.props['data-discard-draft'] !== undefined && !n.props.disabled && n.props['data-discard-scope'] !== 'composer').length === 0, `${label}: no enabled header Discard`);
    r.unmount();
  }
  // Control: the same draft with NO attempt evidence is discardable.
  const clean = draftJob('Truly never-run');
  clean.tasks = [{ id: 't1', title: 't1', detail: 'x', roleId: 'lead', status: 'todo', dependsOn: [], createdBy: 'lead', order: 0, spendUsd: 0 }];
  setJobs([clean]);
  assert.deepEqual(draftClearBlockers(clean), []);
});

finishEvidenceSuite('v6.6.6.6 Gate I — Discard draft + Standalone source honesty');
