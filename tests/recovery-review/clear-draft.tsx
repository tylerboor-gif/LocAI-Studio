import '../support/setup';
// v6.6.6.4 Gate C — Clear draft, only for never-run drafts. Through the real
// clearDraft authority and the real mounted HubWorkspace. $0 — no provider.
import { role, openMore } from '../support/fixtures';
import { strict as assert } from 'node:assert';
import { act } from 'react';
import TestRenderer from 'react-test-renderer';
import { HubWorkspace } from '../../src/components/HubWorkspace';
import { ensureJobsLoaded, setJobs, getJobs, newJob, clearDraft, draftClearBlockers, type HubJob, type HubEngineDeps } from '../../src/utils/hub';
import { jobActions } from '../../src/utils/hubJobActions';
import { ensureProjectsLoaded, setProjects, getProjects } from '../../src/utils/projectStore';
import { newProject } from '../../src/utils/projectChat';
import { putJobFile, listJobFiles } from '../../src/utils/jobFiles';
import { rememberPendingHubSeed, takePendingHubSeed } from '../../src/utils/hubSeed';
import { recordExecution, getExecutions } from '../../src/utils/telemetry';
import { provesAsync, finishEvidenceSuite } from '../support/evidence';

await ensureJobsLoaded(); await ensureProjectsLoaded();
(globalThis as { confirm?: unknown }).confirm = () => true;
(globalThis as { alert?: unknown }).alert = () => {};
const J = (id: string) => getJobs().find(j => j.id === id);
const draft = (name: string, projectId = ''): HubJob => { const j = newJob(name, projectId, 'Draft goal.', { output: 'job' } as never); j.roles = [role('w', 'kimi', 'kimi-k3')]; return j; };

await provesAsync({ claim: 'hub.clear_draft', id: 'v6664.c.clears_only_the_draft', evidence: 'production-behavior', sourceRef: 'src/utils/hub.ts clearDraft' }, async () => {
  const proj = newProject('Keep me'); proj.files = [{ id: 'f', name: 'keep.md', text: 'KEEP', bytes: 4, source: 'upload', addedAt: 1 }] as never;
  setProjects([proj]);
  const other = draft('Other job', proj.id); other.startedAt = 1; other.totalUsd = 0.5;
  const d = draft('Throwaway', proj.id);
  setJobs([other, d]);
  await putJobFile(d.id, { name: 'staged.md', text: 'draft-only', role: 'input' });
  await putJobFile(other.id, { name: 'result.md', text: 'evidence', role: 'generated' });
  recordExecution({ surface: 'hub', provider: 'kimi', model: 'kimi-k3', usd: 0.5, spendClassification: 'settled', jobId: other.id } as never);
  rememberPendingHubSeed({ name: 'Repair', goal: 'x', projectId: '' } as never);
  const before = getExecutions().length;
  const r = await clearDraft(d.id);
  assert.equal(r.ok, true, r.reason);
  assert.equal(J(d.id), undefined, 'the draft is gone');
  assert.ok(J(other.id), 'other jobs are untouched');
  assert.deepEqual((await listJobFiles(d.id)), [], "the draft's own workspace files are removed");
  assert.equal((await listJobFiles(other.id)).length, 1, "another job's files are untouched");
  assert.equal(getProjects()[0].files[0].text, 'KEEP', 'Project files are untouched');
  assert.equal(getExecutions().length, before, 'telemetry is untouched');
  assert.equal(takePendingHubSeed(), null, 'a pending handoff cannot resurrect the cleared draft on reload');
});

await provesAsync({ claim: 'hub.clear_draft', id: 'v6664.c.evidence_disqualifies', evidence: 'production-behavior', sourceRef: 'src/utils/hub.ts draftClearBlockers + hubJobActions.clearDraft' }, async () => {
  const cases: Array<[string, (j: HubJob) => void]> = [
    ['started task', j => { j.tasks = [{ id: 't', title: 't', detail: '', roleId: 'w', status: 'done', dependsOn: [], createdBy: 'lead', order: 0, spendUsd: 0, startedAt: 1 }]; }],
    ['spend', j => { j.totalUsd = 0.01; }],
    ['unpriced provider call', j => { recordExecution({ surface: 'hub', provider: 'kimi', model: 'kimi-k3', usd: null, spendClassification: 'unknown', jobId: j.id } as never); }],
    ['artifact', j => { j.artifacts = [{ id: 'a' }] as never; }],
    ['closing review', j => { j.closingReview = { outcome: 'blocked', summary: '', defects: [], checks: [], at: 1 }; }],
  ];
  for (const [label, mutate] of cases) {
    const j = draft(`evidence: ${label}`);
    mutate(j);
    setJobs(prev => [...prev, j]);
    assert.ok(draftClearBlockers(J(j.id)!).length > 0, `${label} disqualifies`);
    assert.equal(jobActions(J(j.id)!).clearDraft.available, false, `${label}: action not offered`);
    assert.equal((await clearDraft(j.id)).ok, false, `${label}: clearDraft refuses`);
    assert.ok(J(j.id), `${label}: job kept`);
  }
});

const engine = { onSpend: () => {}, getConnections: () => [], runTurn: async () => {} } as unknown as HubEngineDeps;
const textOf = (n: TestRenderer.ReactTestInstance): string => n.children.map(c => typeof c === 'string' ? c : textOf(c)).join('');
async function mount() {
  let r!: TestRenderer.ReactTestRenderer;
  await act(async () => { r = TestRenderer.create(<HubWorkspace engine={engine} catalogs={{} as never} connections={[]} active={false} />); });
  await act(async () => { await new Promise(res => setTimeout(res, 30)); });
  return r;
}

await provesAsync({ claim: 'hub.clear_draft', id: 'v6664.c.mounted_button', evidence: 'production-mount', sourceRef: 'src/components/HubWorkspace.tsx data-clear-draft' }, async () => {
  setProjects([]);
  const executed = draft('Ran once'); executed.startedAt = 1; executed.totalUsd = 0.2;
  const d = draft('Fresh draft');
  setJobs([executed, d]);
  const r = await mount();
  const rail = r.root.findAll(n => n.type === 'div' && String(n.props.className ?? '').startsWith('hub-job ') && typeof n.props.onClick === 'function');
  const railDraft = rail.find(n => textOf(n).includes('Fresh draft'))!;
  await act(async () => { railDraft.props.onClick(); });
  await act(async () => { await new Promise(res => setTimeout(res, 20)); });
  /* v6.8.7.5 Gate 3 — Discard draft is in the job's More sheet. */
  await openMore(r);
  const btn = r.root.findAll(n => n.props['data-discard-draft'] !== undefined && n.type === 'button');
  assert.equal(btn.length, 1, 'Discard draft (v6.6.6.6: one term) is offered on the never-run draft');
  await act(async () => { btn[0].props.onClick(); await new Promise(res => setTimeout(res, 30)); });
  assert.equal(J(d.id), undefined, 'clicking clears the draft');
  assert.ok(J(executed.id), 'the executed job remains');
  const railRan = r.root.findAll(n => n.type === 'div' && String(n.props.className ?? '').startsWith('hub-job ') && typeof n.props.onClick === 'function').find(n => textOf(n).includes('Ran once'))!;
  await act(async () => { railRan.props.onClick(); });
  await act(async () => { await new Promise(res => setTimeout(res, 20)); });
  await openMore(r);
  assert.equal(r.root.findAll(n => n.props['data-discard-draft'] !== undefined && n.type === 'button').length, 0, 'never offered on a job with execution history');
  r.unmount();
});

finishEvidenceSuite('v6.6.6.4 Gate C — Clear draft');
