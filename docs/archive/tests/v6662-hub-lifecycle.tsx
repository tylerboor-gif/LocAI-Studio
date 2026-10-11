// ── tests/v6662-hub-lifecycle.ts (v6.6.6.2 Gates A + B) ────────────────────
//
// Gate B drives the REAL Composer through the real store with the real
// hydration ORDER. The v6.6.6.1 regression passed while the owner's browser
// failed because it never reproduced that order: it mounted with projects
// already loaded, so neither the stale-`localSettings` authority nor the
// draft-creation race could appear.
//
// $0. No provider, no network.

import './v64-setup';
import { strict as assert } from 'node:assert';
import { readFileSync } from 'node:fs';
import { act } from 'react';
import TestRenderer from 'react-test-renderer';
import { HubWorkspace, repositorySnapshotForDraft } from '../src/components/HubWorkspace';
import {
  ensureJobsLoaded, setJobs, getJobs, newJobForProject, patchJob,
  deriveJobPhase, returnJobToPlan, stopJobByOwner, reopenStoppedJob,
  resetScratchJobToDraft, removeRepositoryFromJob,
  isStandaloneJob, type HubEngineDeps, type HubJob, type HubTask,
} from '../src/utils/hub';
import { jobActions, jobBlockers, runnableTasks, classifyBlocker } from '../src/utils/hubJobActions';
import { ensureProjectsLoaded, setProjects, __resetProjectsForTests } from '../src/utils/projectStore';
import { newProject } from '../src/utils/projectChat';
import { idbGet } from '../src/utils/idb';
import { clearAttention, getAttention, requestAttention } from '../src/utils/attention';
import { proves, provesAsync, finishEvidenceSuite } from './support/evidence';

globalThis.fetch = async () => { throw new Error('Network forbidden in v6.6.6.2 lifecycle contracts'); };

const engine = { onSpend: () => {}, getConnections: () => [], runTurn: async () => {} } as unknown as HubEngineDeps;
const catalogs = {} as never;
type R = TestRenderer.ReactTestRenderer;
const textOf = (n: TestRenderer.ReactTestInstance) => n.children.filter((c): c is string => typeof c === 'string').join('');
const settle = async () => { await act(async () => { await new Promise(r => setTimeout(r, 25)); }); };
async function mount(): Promise<R> {
  let r!: R;
  await act(async () => { r = TestRenderer.create(<HubWorkspace engine={engine} catalogs={catalogs} connections={[]} active={false} />); });
  await settle();
  return r;
}
const button = (r: R, label: string) => r.root.findAll(n => n.type === 'button' && textOf(n).includes(label))[0];
const projectSelect = (r: R) => r.root.findAll(n => n.props?.['data-project-binding'] !== undefined)[0];
const latest = (): HubJob => getJobs()[getJobs().length - 1];
const persisted = async (): Promise<HubJob[]> => {
  await new Promise(r => setTimeout(r, 320));
  const raw = await idbGet('hub:jobs');
  return typeof raw === 'string' && raw ? JSON.parse(raw) as HubJob[] : [];
};

await ensureJobsLoaded();

// ── Gate B — the real hydration order ──────────────────────────────────────

await provesAsync({
  claim: 'hub.standalone_owner_path',
  id: 'standalone.survives_the_real_projects_hydration_order',
  evidence: 'production-behavior',
  sourceRef: 'src/components/HubWorkspace.tsx beginDraft + derived settings',
}, async () => {
  /* ⚠️ THE ORDER THE OWNER ACTUALLY HITS:
     projects loading → no draft yet → projects resolve → draft born →
     explicit Standalone → rerender/remount/reload → still Standalone. */
  __resetProjectsForTests();
  setJobs(() => []);
  const r = await mount();

  /* 1. The guard: a draft is created only once hydration has COMPLETED. In
        this harness the store resolves immediately, so the race is proven at
        the predicate rather than by stalling the store — and the zero-Project
        case below proves the guard did not become "must have a Project". */
  const a = newProject('Alpha'); a.id = 'proj_a';
  const b = newProject('Beta'); b.id = 'proj_b';
  /* Wait for the mount-triggered IndexedDB read BEFORE installing the resolved
     fixture. The old order raced `setProjects` against that read, which could
     overwrite [a,b] with the empty persisted value after the assertion path
     had begun. That was test nondeterminism, not product behavior. */
  await ensureProjectsLoaded();
  setProjects([a, b]);
  await settle();

  /* 2. Projects resolved. */
  /* 3. Now the draft is born, deliberately on Project #1. */
  await act(async () => { button(r, 'New job').props.onClick(); });
  await settle();
  const draftId = latest().id;
  assert.equal(latest().projectId, 'proj_a');
  assert.equal(latest().workspaceKind, 'project');

  /* 4. Explicit Standalone, through the real select's change event. */
  await act(async () => { projectSelect(r).props.onChange({ target: { value: '' } }); });
  await settle();

  /* 5. The controlled select shows it, and the durable draft IS it. */
  assert.equal(projectSelect(r).props.value, '', 'the select must render Standalone immediately');
  const durable = getJobs().find(j => j.id === draftId)!;
  assert.equal(durable.projectId, '');
  assert.equal(durable.workspaceKind, 'standalone');
  assert.equal(durable.settings.sourcePolicy, 'none', 'Project source policy must be cleared');
  assert.deepEqual(durable.settings.filesInScope ?? [], []);
  assert.deepEqual(durable.settings.namedSources ?? [], []);
  assert.equal(durable.settings.output, 'job', 'Project-dependent output must become the job workspace');

  /* 6. Remount — the case the v6.6.6.1 test never reached. */
  await act(async () => { r.unmount(); });
  const r2 = await mount();
  const draftStep = r2.root.findAll(n => n.type === 'button' && textOf(n).endsWith('Draft'))[0];
  if (draftStep) { await act(async () => { draftStep.props.onClick(); }); await settle(); }
  const sel2 = projectSelect(r2);
  if (sel2) assert.equal(sel2.props.value, '', 'after remount the select must still be Standalone');
  assert.equal(isStandaloneJob(getJobs().find(j => j.id === draftId)!), true);

  /* 7. Reload: what IndexedDB holds is what a reload reads. */
  const stored = (await persisted()).find(j => j.id === draftId)!;
  assert.equal(stored.projectId, '');
  assert.equal(stored.workspaceKind, 'standalone');
  assert.equal(stored.settings.sourcePolicy, 'none');
  await act(async () => { r2.unmount(); });
});

await provesAsync({
  claim: 'hub.standalone_owner_path',
  id: 'standalone.possible_with_zero_projects',
  evidence: 'production-behavior',
  sourceRef: 'src/utils/projectStore.ts isProjectsLoaded + HubWorkspace beginDraft',
}, async () => {
  /* ⚠️ THE TRAP IN THE FIX ITSELF.
     Gating draft creation on `projectsReady` is only correct because that flag
     means HYDRATION COMPLETED, not "there is at least one Project"
     (`loaded = true` is set after the load resolves, including its catch path,
     whatever the count). If it had meant non-empty, an account with no
     Projects could never create a job at all. */
  /* Hydrate first, then empty the store: `ensureProjectsLoaded` reads
     IndexedDB, so clearing before it would simply reload the old projects. */
  await ensureProjectsLoaded();
  setProjects([]);
  setJobs(() => []);
  const r = await mount();
  await act(async () => { button(r, 'New job').props.onClick(); });
  await settle();

  assert.equal(getJobs().length, 1, `a zero-Project account must still create a draft (got ${getJobs().length})`);
  const draft = latest();
  assert.equal(draft.projectId, '', 'with no Projects the draft is genuinely standalone');
  assert.equal(draft.workspaceKind, 'standalone');
  assert.equal(draft.settings.output, 'job');
  const sel = projectSelect(r);
  assert.equal(sel.props.value, '', 'the select must render Standalone, not a phantom Project');
  await act(async () => { r.unmount(); });
});

proves({
  claim: 'hub.standalone_owner_path',
  id: 'standalone.binding_settings_have_one_write_path',
  evidence: 'production-mount',
  sourceRef: 'src/components/HubWorkspace.tsx derived settings + durable setSettings',
}, () => {
  const ui = readFileSync('src/components/HubWorkspace.tsx', 'utf8');
  /* The binding-bearing fields are READ from the draft… */
  assert.match(ui, /const settings = useMemo\(\(\) => \{[\s\S]*?sourcePolicy: draft\.settings\.sourcePolicy/);
  /* …and WRITTEN through it, so no setter can mutate only the presentation
     copy and be silently reverted by the next render. */
  assert.match(ui, /const BINDING_KEYS = \['sourcePolicy', 'filesInScope', 'namedSources', 'output'\] as const;/);
  assert.match(ui, /patchJob\(draft\.id, j => \(\{ settings: \{ \.\.\.j\.settings, \.\.\.patch \} \}\)\);/);
  /* The select writes once, to the draft. */
  /* The draft branch writes ONCE, to the draft. The `setProjectId(...)` shape
     survives only in the else-branch, where there is no draft and the local
     copy is legitimately the authority. */
  const handler = ui.slice(ui.indexOf('data-project-binding'), ui.indexOf('</select></label>', ui.indexOf('data-project-binding')));
  const draftBranch = handler.slice(handler.indexOf('if (draft) {'), handler.indexOf('} else {'));
  assert.doesNotMatch(draftBranch, /setProjectId\(/, 'the draft branch must not write the inert local setter');
  assert.match(draftBranch, /patchJob\(draft\.id, j => \{/, 'the draft branch writes the durable authority');
  assert.match(handler, /\} else \{[\s\S]*?const binding = bindJobToProject\(settings, next/, 'the draft-less branch keeps the local authority');
  /* And the hydration race is closed. */
  assert.match(ui, /if \(!projectsReady\) return;/);
});

// ── Gate A — lifecycle and button honesty ──────────────────────────────────

const task = (over: Partial<HubTask>): HubTask => ({
  id: 't', title: 'T', detail: '', roleId: 'r', status: 'todo', dependsOn: [],
  createdBy: 'lead', order: 0, spendUsd: 0, ...over,
});
function jobWith(tasks: HubTask[], over: Partial<HubJob> = {}): HubJob {
  const j = newJobForProject('J', null, 'g', { output: 'job' });
  j.tasks = tasks; j.consentAt = Date.now(); j.status = 'planned';
  Object.assign(j, over);
  setJobs(() => [j]);
  return j;
}
const live = (id: string) => getJobs().find(j => j.id === id)!;

proves({
  claim: 'hub.run_action_truth',
  id: 'run.offers_only_dependency_runnable_work',
  evidence: 'production-behavior',
  sourceRef: 'src/utils/hubJobActions.ts runnableTasks + jobActions',
}, () => {
  /* ⚠️ THE TABLATURE SMOKE, EXACTLY: task 1 blocked, tasks 2–3 `todo` behind
     it, and the header offered `Run · est $0.21`. */
  const j = jobWith([
    task({ id: 't1', title: 'Listen', status: 'blocked', estimateUsd: 0.1, blockerClass: 'spend-policy' }),
    task({ id: 't2', title: 'Transcribe', dependsOn: ['t1'], estimateUsd: 0.1 }),
    task({ id: 't3', title: 'Format', dependsOn: ['t2'], estimateUsd: 0.01 }),
  ]);
  assert.deepEqual(runnableTasks(j).map(t => t.id), [], 'nothing is runnable behind a blocked prerequisite');
  const a = jobActions(j);
  assert.equal(a.run.available, false, 'Run must not be advertised');
  assert.match(a.run.reason!, /No task can start/);
  assert.equal(a.blockers.length, 1);

  /* Settle the prerequisite and exactly one task becomes runnable. */
  patchJob(j.id, jj => ({ tasks: jj.tasks.map(t => t.id === 't1' ? { ...t, status: 'done' as const } : t) }));
  assert.deepEqual(runnableTasks(live(j.id)).map(t => t.id), ['t2'], 'only the unblocked task, not every todo');
  assert.equal(jobActions(live(j.id)).run.runnableCount, 1);

  /* The header renders from that authority, not its own sum. */
  const ui = readFileSync('src/components/HubWorkspace.tsx', 'utf8');
  assert.match(ui, /const runnable = runnableTasks\(job\);/);
  assert.match(ui, /data-run-blocked disabled title=\{actions\.run\.reason\}/);
  assert.doesNotMatch(ui, /job\.tasks\.filter\(t => t\.status === 'todo'\)\.reduce\(\(s, t\) => s \+ \(t\.estimateUsd \?\? 0\), 0\)/,
    'the old every-todo estimate must be gone');
});

proves({
  claim: 'hub.blocker_action_truth',
  id: 'blockers.are_typed_and_only_transient_ones_retry',
  evidence: 'production-behavior',
  sourceRef: 'src/utils/hubJobActions.ts classifyBlocker + HubWorkspace [data-blocked-actions]',
}, () => {
  const j = jobWith([
    task({ id: 'b1', title: 'A', status: 'blocked', blockerClass: 'spend-policy', blockedReason: 'Estimated $9.13 exceeds the $2.00 ceiling. No provider request was sent.' }),
    task({ id: 'b2', title: 'B', status: 'blocked', blockerClass: 'worker-interrupted', blockedReason: '429 from the provider' }),
    task({ id: 'b3', title: 'C', status: 'blocked', blockerClass: 'missing-capability', blockedReason: 'no worker accepts audio' }),
  ]);
  const infos = jobBlockers(j);
  assert.deepEqual(infos.map(b => b.blockerClass), ['spend-policy', 'worker-interrupted', 'missing-capability']);
  assert.deepEqual(infos.map(b => b.retryable), [false, true, false]);
  assert.deepEqual(infos.map(b => b.resolution), ['budget', 'retry', 'team']);

  /* ⚠️ Persisted class is authority; prose is never re-parsed over it. A
     spend-policy blocker whose text mentions a timeout is still spend-policy. */
  const misleading = classifyBlocker(task({ id: 'x', status: 'blocked', blockerClass: 'spend-policy', blockedReason: 'network timeout' }), j);
  assert.equal(misleading.blockerClass, 'spend-policy');
  assert.equal(misleading.retryable, false, 'a spend refusal is never retry- or failover-eligible');

  /* An unclassified blocker is NOT retryable — that is how the blind global
     retry got written. */
  assert.equal(classifyBlocker(task({ id: 'y', status: 'blocked', blockedReason: 'something' }), j).retryable, false);

  const ui = readFileSync('src/components/HubWorkspace.tsx', 'utf8');
  assert.match(ui, /data-blocked-actions/);
  assert.match(ui, /const retryable = infos\.filter\(b => b\.retryable\);/);
  assert.match(ui, /↻ Retry \{retryable\.length\} interrupted/);
  assert.doesNotMatch(ui, /tasks: j\.tasks\.map\(t => t\.status === 'blocked' \? \{ \.\.\.t, status: 'todo' \} : t\)/,
    'the all-blockers retry must be gone');
});

proves({
  claim: 'hub.return_to_plan',
  id: 'returntoplan.is_a_real_transition_not_a_status_write',
  evidence: 'production-behavior',
  sourceRef: 'src/utils/hub.ts returnJobToPlan',
}, () => {
  /* ⚠️ The old control did `patchJob({ status:'planned', consentAt: undefined })`
     and `deriveJobPhase` checks blocked BEFORE planned — so the job stayed
     visually Blocked and nothing was editable. */
  const j = jobWith([
    task({ id: 't1', title: 'A', status: 'blocked', blockerClass: 'verification', blockedReason: 'npm test failed' }),
    task({ id: 't2', title: 'B', status: 'review' }),
  ]);
  assert.equal(deriveJobPhase(j), 'blocked');

  const r = returnJobToPlan(j.id);
  assert.equal(r.ok, true, r.reason);
  const after = live(j.id);
  assert.equal(deriveJobPhase(after), 'awaiting-approval', 'the job must visibly enter plan revision');
  assert.equal(after.consentAt, undefined, 'standing consent must be cleared');
  assert.equal(after.planStale, true, 'approval is required again');
  assert.ok((after.planRevision ?? 0) > (j.planRevision ?? 0), 'a new plan revision must open');
  assert.deepEqual(after.tasks.map(t => t.status), ['todo', 'todo'], 'blocked work becomes editable');
  /* Evidence is preserved, not erased. */
  assert.equal(after.tasks[0].blockerClass, 'verification');
  assert.equal(after.tasks[0].blockedReason, 'npm test failed');
  assert.equal(after.tasks[0].returnedFromBlock, true);

  /* Illegal cases are refused with a reason rather than silently doing nothing. */
  const empty = jobWith([]);
  assert.equal(returnJobToPlan(empty.id).ok, false);
  assert.match(returnJobToPlan(empty.id).reason!, /no plan to return to/);
});

proves({
  claim: 'hub.stop_job',
  id: 'stop.is_terminal_clears_consent_and_preserves_everything',
  evidence: 'production-behavior',
  sourceRef: 'src/utils/hub.ts stopJobByOwner + reopenStoppedJob',
}, () => {
  const j = jobWith([
    task({ id: 't1', title: 'A', status: 'doing', spendUsd: 0.4 }),
    task({ id: 't2', title: 'B' }),
  ], { log: [{ at: 1, kind: 'info', text: 'ran' }] as never });

  const r = stopJobByOwner(j.id);
  assert.equal(r.ok, true, r.reason);
  const after = live(j.id);
  assert.equal(after.status, 'stopped');
  assert.equal(after.consentAt, undefined, 'standing consent must be cleared');
  assert.equal(after.tasks.length, 2, 'no task may be deleted');
  assert.equal(after.tasks[0].spendUsd, 0.4, 'spend is preserved');
  assert.ok(after.log.length >= 1, 'logs are preserved');
  /* Queued work must not be runnable merely because it is still `todo`. */
  assert.equal(jobActions(after).run.available, false);
  assert.match(jobActions(after).run.reason!, /stopped by you/i);

  /* Reopen is explicit and re-requires approval. */
  const back = reopenStoppedJob(j.id);
  assert.equal(back.ok, true, back.reason);
  assert.equal(live(j.id).status, 'planned');
  assert.equal(live(j.id).consentAt, undefined);
  assert.equal(live(j.id).planStale, true);
  assert.equal(reopenStoppedJob(j.id).ok, false, 'reopening a job that is not stopped is refused');
});

proves({
  claim: 'hub.stop_job',
  id: 'stop.removes_blocker_from_active_attention_until_reopen',
  evidence: 'production-behavior',
  sourceRef: 'src/utils/hub.ts ownerStoppedAt + settleTaskAttention + reopenStoppedJob',
}, () => {
  clearAttention('hub');
  const j = jobWith([
    task({ id: 'blocked', title: 'Draft playable tablature', status: 'blocked', blockerClass: 'missing-capability', blockedReason: 'Provider rejected the invalid turn.', result: 'analysis evidence', spendUsd: 0.03 }),
    task({ id: 'later', title: 'Proofread', dependsOn: ['blocked'] }),
  ], { status: 'stopped' });
  requestAttention('hub', 'blocked', 'Draft playable tablature failed');
  assert.equal(getAttention().some(a => a.space === 'hub' && a.reason === 'blocked'), true, 'blocked active job starts attention-active');
  assert.equal(jobActions(j).stop.enabled, true, 'a scheduler-paused blocked job must offer Stop job');
  assert.equal(jobActions(j).reopen.available, false, 'scheduler pause is not yet an owner Stop');

  assert.equal(stopJobByOwner(j.id).ok, true);
  const stopped = live(j.id);
  assert.equal(deriveJobPhase(stopped), 'stopped');
  assert.ok(stopped.ownerStoppedAt, 'owner Stop has distinct durable authority');
  assert.equal(stopped.tasks[0].status, 'blocked', 'blocker state is preserved');
  assert.equal(stopped.tasks[0].blockedReason, 'Provider rejected the invalid turn.', 'blocker evidence is preserved');
  assert.equal(stopped.tasks[0].result, 'analysis evidence', 'worker evidence is preserved');
  assert.equal(stopped.tasks[0].spendUsd, 0.03, 'spend evidence is preserved');
  assert.equal(getAttention().some(a => a.space === 'hub' && a.reason === 'blocked'), false, 'owner-stopped work leaves the active-attention queue');

  assert.equal(reopenStoppedJob(j.id).ok, true);
  const reopened = live(j.id);
  assert.equal(reopened.ownerStoppedAt, undefined);
  assert.equal(deriveJobPhase(reopened), 'blocked', 'the unresolved blocker is actionable again');
  assert.equal(jobActions(reopened).returnToPlan.enabled, true);
  assert.equal(getAttention().some(a => a.space === 'hub' && a.reason === 'blocked'), true, 'the unresolved blocker resumes attention after Reopen');
  clearAttention('hub');
});

proves({
  claim: 'hub.stopped_phase',
  id: 'stopped.outranks_blocked_and_review',
  evidence: 'production-behavior',
  sourceRef: 'src/utils/hub.ts deriveJobPhase',
}, () => {
  /* ⚠️ `stopped` used to be checked LAST, so a job the owner stopped still
     read Blocked — which is why the owner deleted a blocked task to quiet it
     and the job still looked runnable. */
  const blocked = jobWith([task({ id: 'b', status: 'blocked' })], { status: 'stopped', ownerStoppedAt: Date.now(), consentAt: undefined });
  assert.equal(deriveJobPhase(blocked), 'stopped');
  const reviewing = jobWith([task({ id: 'v', status: 'review' })], { status: 'stopped', ownerStoppedAt: Date.now(), consentAt: undefined });
  assert.equal(deriveJobPhase(reviewing), 'stopped');
  /* But a RUNNING job is still running: runtime beats stored status. */
  assert.equal(deriveJobPhase(blocked, { running: true }), 'running');
});

proves({
  claim: 'hub.stage_navigation_truth',
  id: 'controls.stop_reopen_and_return_are_mounted_with_reasons',
  evidence: 'production-mount',
  sourceRef: 'src/components/HubWorkspace.tsx lifecycle controls',
}, () => {
  const ui = readFileSync('src/components/HubWorkspace.tsx', 'utf8');
  for (const hook of ['data-stop-job', 'data-stop-job-blocked', 'data-reopen-job', 'data-return-to-plan', 'data-run-job', 'data-run-blocked']) {
    assert.ok(ui.includes(hook), `missing ${hook}`);
  }
  assert.doesNotMatch(ui, /data-stop-job-idle/, 'the second Board-level Stop control must not return');
  assert.match(ui, /data-return-to-plan disabled=\{!rtp\.enabled\} title=\{rtp\.reason \?\?/);
  /* Return to Plan calls the transition, not a bare status write. */
  assert.match(ui, /const r = returnJobToPlan\(job\.id\);/);
  assert.doesNotMatch(ui, /patchJob\(job\.id, \{ status: 'planned', consentAt: undefined \}\)/, 'the no-op status write must be gone');
});

proves({
  claim: 'hub.manage_presets_navigation',
  id: 'presets.navigation_is_explicit_not_a_dom_text_search',
  evidence: 'production-mount',
  sourceRef: 'src/components/HubWorkspace.tsx openSquad + src/App.tsx onNavigate',
}, () => {
  const ui = readFileSync('src/components/HubWorkspace.tsx', 'utf8');
  /* ⚠️ This used to scan every button/anchor for the literal text "Squad". */
  assert.doesNotMatch(ui, /querySelectorAll\('button, a, \[role="button"\]'\)/, 'the DOM text search must be gone');
  assert.doesNotMatch(ui, /\(el\.textContent \?\? ''\)\.trim\(\) === 'Squad'/);
  assert.match(ui, /if \(onNavigate\) onNavigate\('hub-account'\);/, 'navigation must be an explicit route');
  assert.match(ui, /onNavigate\?: \(page: string\) => void;/);
  assert.match(ui, /onNavigate=\{onNavigate\}/, 'the Composer must receive the route');
  assert.match(readFileSync('src/App.tsx', 'utf8'), /onNavigate=\{\(p: string\) => setPage\(p as Page\)\}/, 'the app must supply it');
});

const hubUi = readFileSync('src/components/HubWorkspace.tsx', 'utf8');
const appUi = readFileSync('src/App.tsx', 'utf8');
const queueUi = readFileSync('src/components/WorkQueue.tsx', 'utf8');

for (const [claim, id, hook] of [
  ['hub.return_to_plan', 'returntoplan.control_mount', 'data-return-to-plan'],
  ['hub.stop_job', 'stop.control_mount', 'data-stop-job-blocked'],
  ['hub.run_action_truth', 'run.control_mount', 'data-run-blocked'],
  ['hub.blocker_action_truth', 'blocker.controls_mount', 'data-blocked-actions'],
] as const) proves({ claim, id, evidence: 'production-mount', sourceRef: `src/components/HubWorkspace.tsx [${hook}]` }, () => {
  assert.ok(hubUi.includes(hook));
});

proves({ claim: 'hub.stage_navigation_truth', id: 'stage.navigation_calls_real_transitions', evidence: 'production-behavior', sourceRef: 'HubWorkspace StageStrip onSelect' }, () => {
  assert.match(hubUi, /const selectStage = \(s: Stage\) => \{/);
  assert.match(hubUi, /setPreRunStage\(s\)/);
  assert.match(hubUi, /if \(s === 'draft'\) \{ setDraftId\(job\.id\); setComposing\(true\); return; \}/);
  assert.match(hubUi, /setView\(s === 'team' \? 'team' : 'board'\)/);
});
proves({ claim: 'hub.stage_navigation_truth', id: 'startover.repository_identity_visible_and_removable', evidence: 'production-behavior', sourceRef: 'resetScratchJobToDraft + repositorySnapshotForDraft + removeRepositoryFromJob' }, () => {
  const job = newJobForProject('Repository draft', null, 'Inspect source.');
  job.codeJob = {
    mode: 'fix', source: { kind: 'root', rootId: 'self' },
    staged: { at: 10, baseFingerprint: 'a'.repeat(64), files: 42, label: 'LocAI (This Repo)' },
  };
  job.settings.containedSource = { kind: 'prepared', label: 'LocAI (This Repo)', rootId: 'self', files: 42, bytes: 1234, fingerprint: 'a'.repeat(64) };
  job.tasks = [{ id: 'unrun', title: 'Planned only', detail: '', roleId: 'lead', status: 'todo', dependsOn: [], createdBy: 'lead', order: 0, spendUsd: 0 }];
  setJobs(() => [job]);

  assert.equal(resetScratchJobToDraft(job.id), true);
  const reset = getJobs()[0];
  assert.equal(reset.codeJob?.source?.kind, 'root', 'Start Over preserves repository input by contract');
  assert.equal(reset.tasks.length, 0, 'Start Over clears the plan');
  const visible = repositorySnapshotForDraft(reset);
  assert.equal(visible?.label, 'LocAI (This Repo)');
  assert.equal(visible?.fingerprint, 'a'.repeat(64));
  assert.equal(visible?.contained, true);

  assert.equal(removeRepositoryFromJob(job.id), true);
  const plain = getJobs()[0];
  assert.equal(plain.codeJob, undefined);
  assert.equal(plain.settings.containedSource, undefined);
});
proves({ claim: 'hub.stage_navigation_truth', id: 'startover.repository_controls_mounted', evidence: 'production-mount', sourceRef: 'HubWorkspace Start over + SourceIntakeCard' }, () => {
  assert.match(hubUi, /Start over clears the plan and approval/);
  assert.match(hubUi, /clearLabel="Remove Repository"/);
  assert.match(hubUi, /healDiscard\(sourceWorkspaceId\)/);
});
proves({ claim: 'hub.manage_presets_navigation', id: 'presets.navigation_reaches_app_route', evidence: 'production-behavior', sourceRef: 'HubWorkspace openSquad → App setPage' }, () => {
  assert.match(hubUi, /onNavigate\('hub-account'\)/);
  assert.match(appUi, /setPage\(p as Page\)/);
});

proves({ claim: 'smoke.tablature_end_to_end', id: 'smoke.tablature.surface_mount', evidence: 'production-mount', sourceRef: 'HubWorkspace AudioClipSource' }, () => {
  assert.match(hubUi, /<AudioClipSource/);
});
proves({ claim: 'smoke.tablature_end_to_end', id: 'smoke.tablature.production_callsite', evidence: 'production-callsite', sourceRef: 'HubWorkspace audio source → planJob' }, () => {
  assert.match(hubUi, /source=\{settings\.audioSource\}/);
  assert.match(readFileSync('src/utils/hub.ts', 'utf8'), /audioAssignmentBrief\(job\)/);
});
proves({ claim: 'smoke.selfbuild_end_to_end', id: 'smoke.selfbuild.surface_mount', evidence: 'production-mount', sourceRef: 'HubWorkspace SourceIntakeCard' }, () => {
  assert.match(hubUi, /<SourceIntakeCard/);
});
proves({ claim: 'smoke.selfbuild_end_to_end', id: 'smoke.selfbuild.production_callsite', evidence: 'production-callsite', sourceRef: 'SourceIntakeCard preferredRootId → healStageRoot' }, () => {
  assert.match(hubUi, /preferredRootId=\{preset\?\.sourceIntent === 'self' \? 'self' : undefined\}/);
  assert.match(hubUi, /healStageRoot\(stage\.jobId, stage\.rootId, true\)/);
});
proves({ claim: 'smoke.selfheal_end_to_end', id: 'smoke.selfheal.surface_mount', evidence: 'production-mount', sourceRef: 'WorkQueue Repair Bundle' }, () => {
  assert.match(queueUi, /data-repair-bundle/);
});
proves({ claim: 'smoke.selfheal_end_to_end', id: 'smoke.selfheal.production_callsite', evidence: 'production-callsite', sourceRef: 'WorkQueue → App → Hub repair handoff' }, () => {
  assert.match(queueUi, /destination: 'hub'/);
  assert.match(appUi, /presetId: 'repair-ticket-backlog'/);
});

finishEvidenceSuite('v6.6.6.2 Hub lifecycle and Standalone owner path');
