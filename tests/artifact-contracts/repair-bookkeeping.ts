// v6.6.6.4 reissue — repair artifact bookkeeping. A repair starts having produced
// nothing; only real write_file / edit_file calls populate producedFiles; a
// no-op or prose repair can neither satisfy an owed file nor mint a revision.
import { scriptedEngine, role, until, type ToolCall } from '../support/fixtures';
import { strict as assert } from 'node:assert';
import { startVirtualClock } from '../support/virtualClock';
import {
  ensureJobsLoaded, setJobs, getJobs, newJob, runJob, approvePlanRevision, isJobBusy, deriveJobPhase,
  unsatisfiedArtifactExpectations, jobArtifactRecords, type HubTask,
} from '../../src/utils/hub';
import { requestScopedRepair } from '../../src/utils/hubRepair';
import { ensureProjectsLoaded, setProjects } from '../../src/utils/projectStore';
import { listJobFiles } from '../../src/utils/jobFiles';
import { loadArtifactSnapshot } from '../../src/utils/artifactSnapshots';
import { RUNTIME_FIXTURE_FILES } from '../../src/data/artifactRuntimeFixture';
import { proves, provesAsync, finishEvidenceSuite } from '../support/evidence';

await ensureJobsLoaded(); await ensureProjectsLoaded(); setProjects([]); setJobs([]);
/* The web job waits out the runtime check's 8 s self-test twice (no page can load here), and every job the scheduler's 400 ms polls. On the virtual clock
   they keep their length and take no real time (support/virtualClock.ts). */
const realClock = startVirtualClock();
const J = (id: string) => getJobs().find(j => j.id === id)!;
const DOC = '# Notes\n\nStandard tuning. Phrase one climbs to the fifth fret.';
const NEEDS = JSON.stringify({ outcome: 'needs-repair', summary: 'Add the tempo line.', defects: ['notes.md has no tempo line'], checks: ['notes.md states the tempo'] });
const ACHIEVED = JSON.stringify({ outcome: 'achieved', summary: 'ok', defects: [], checks: [] });
function notesJob(name: string, maxRepairs: number) {
  const j = newJob(name, '', 'Write notes.md.', { output: 'job', maxParallel: 1, jobCeilingUsd: 0, reviewPolicy: 'off', reviewGate: false, compactAtEnd: false, maxRepairs } as never);
  j.roles = [role('lead', 'anthropic', 'claude-sonnet-5', { kind: 'lead', canWrite: false }), role('pen', 'kimi', 'kimi-k3')];
  j.tasks = [{ id: 'W', title: 'Write notes', detail: 'Write notes.md', roleId: 'pen', status: 'todo', dependsOn: [], createdBy: 'lead', order: 0, spendUsd: 0,
    expectedArtifact: { kind: 'file', path: 'notes.md', shape: 'markdown-document', required: true, authority: 'job' } } as HubTask];
  setJobs(prev => [...prev, j]); approvePlanRevision(j.id);
  return j.id;
}
const write = (text: string) => async (tool: ToolCall) => { await tool('write_file', { name: 'notes.md', content: text, why: 'x' }); return 'wrote notes.md'; };

proves({ claim: 'repair.bookkeeping', id: 'v6664r.r.scoped_repair_starts_empty', evidence: 'production-behavior', sourceRef: 'src/utils/hubRepair.ts requestScopedRepair' }, () => {
  const j = newJob('scoped', '', 'x', { output: 'job', maxRepairs: 2 } as never);
  j.roles = [role('pen', 'kimi', 'kimi-k3')];
  j.tasks = [{ id: 'T', title: 'T', detail: 'x', roleId: 'pen', status: 'review', verification: 'failed', dependsOn: [], createdBy: 'lead', order: 0, spendUsd: 0,
    producedFiles: ['notes.md'], expectedArtifact: { kind: 'file', path: 'notes.md', shape: 'markdown-document', required: true, authority: 'job' } } as HubTask];
  setJobs(prev => [...prev, j]); approvePlanRevision(j.id);
  const r = requestScopedRepair(j.id, 'T')!;
  assert.deepEqual(r.producedFiles, [], 'a repair has produced nothing when it is created');
  assert.ok(r.repairFileNames?.includes('notes.md'), 'repairFileNames says what it may READ');
  assert.deepEqual(r.writeScope, ['notes.md'], 'writeScope says what it may WRITE');
});

await provesAsync({ claim: 'repair.bookkeeping', id: 'v6664r.r.noop_repair_cannot_satisfy', evidence: 'production-behavior', sourceRef: 'src/utils/hub.ts queueClosingReviewRepair → verify (didNotWrite) → unsatisfiedArtifactExpectations' }, async () => {
  // A VALID owed file already exists (revision 1). The closing review asks for a
  // change; the repair only replies with prose and writes nothing.
  const id = notesJob('noop repair', 1);
  const eng = scriptedEngine({ reviews: [NEEDS, ACHIEVED], tasks: { 'Write notes': write(DOC), 'Repair: Lead closing review': () => 'I have reviewed notes.md and it looks complete.' } });
  await runJob(eng.deps, id);
  await until(() => !isJobBusy(id) && eng.calls.some(c => c.title?.startsWith('Repair: Lead closing review')) && J(id).status !== 'running', 'repair ran');
  await until(() => !isJobBusy(id), 'settled');
  const j = J(id);
  const writer = j.tasks.find(t => t.id === 'W')!;
  const repair = j.tasks.find(t => t.repairOfClosingReview)!;
  assert.ok(repair, 'the closing-review repair ran');
  assert.deepEqual(repair.producedFiles, [], 'a prose-only repair produced nothing');
  assert.equal(repair.artifactStatus?.produced, false);
  assert.match(repair.artifactStatus!.detail, /did not write it/);
  assert.equal(repair.artifactStatus?.revision, undefined, 'no new revision is minted by a no-op');
  assert.equal(writer.artifactStatus?.revision, 1, 'revision 1 is untouched');
  assert.ok(unsatisfiedArtifactExpectations(j).some(u => /did not write it/.test(u)), 'the obligation is NOT satisfied by the earlier valid file');
  assert.notEqual(deriveJobPhase(j), 'complete');
  assert.equal((await listJobFiles(id)).find(f => f.name === 'notes.md')!.text, DOC, 'the file is unchanged');
});

await provesAsync({ claim: 'repair.bookkeeping', id: 'v6664r.r.real_edit_satisfies', evidence: 'production-behavior', sourceRef: 'src/utils/hub.ts verify lineage on a real repair write' }, async () => {
  const id = notesJob('real repair', 1);
  const eng = scriptedEngine({ reviews: [NEEDS, ACHIEVED], tasks: { 'Write notes': write(DOC), 'Repair: Lead closing review': write(`${DOC}\n\nTempo: 92 bpm.`) } });
  await runJob(eng.deps, id);
  await until(() => !isJobBusy(id) && J(id).closingReview?.outcome === 'achieved', 'second review', 8000);
  const j = J(id);
  const repair = j.tasks.find(t => t.repairOfClosingReview)!;
  assert.deepEqual(repair.producedFiles, ['notes.md'], 'only the real write populated producedFiles');
  assert.equal(repair.artifactStatus?.revision, 2);
  assert.equal(repair.artifactStatus?.previousSha256, j.tasks.find(t => t.id === 'W')!.artifactStatus?.contentSha256);
  assert.deepEqual(unsatisfiedArtifactExpectations(j), []);
  assert.equal(deriveJobPhase(j), 'complete');
});

await provesAsync({ claim: 'repair.bookkeeping', id: 'v6664r.r.noop_web_repair_no_revision', evidence: 'production-behavior', sourceRef: 'src/utils/hub.ts finalizeStandaloneInteractiveArtifact with an empty repair' }, async () => {
  const j = newJob('site noop', '', 'site', { output: 'job', maxParallel: 1, jobCeilingUsd: 0, reviewPolicy: 'off', reviewGate: false, compactAtEnd: false, maxRepairs: 1 } as never);
  j.roles = [role('impl', 'kimi', 'kimi-k3')];
  const t = (id: string, title: string, over: Partial<HubTask> = {}): HubTask => ({ id, title, detail: 'site', roleId: 'impl', status: 'todo', dependsOn: [], createdBy: 'lead', order: 0, spendUsd: 0,
    artifactExpectation: 'interactive-web', checks: [{ kind: 'interactive-web', entry: 'index.html' }], ...over });
  j.tasks = [t('site', 'Build site'), t('fix', 'Revise site', { dependsOn: ['site'], artifactExpectation: undefined, repairOfTaskId: 'site', repairRootTaskId: 'site', repairGeneration: 1, producedFiles: [] })];
  setJobs(prev => [...prev, j]); approvePlanRevision(j.id);
  await runJob(scriptedEngine({ tasks: {
    'Build site': async (tool: ToolCall) => { for (const f of RUNTIME_FIXTURE_FILES) await tool('write_file', { name: f.name, content: f.text, why: 'site' }); return 'built'; },
    'Revise site': () => 'Looks good to me; no changes needed.',
  } }).deps, j.id);
  await until(() => !isJobBusy(j.id) && J(j.id).status !== 'running', 'site run');
  const rec = jobArtifactRecords(J(j.id))[0];
  assert.equal(rec.revision, 1, 'a repair that wrote nothing does not mint revision 2');
  assert.equal(await loadArtifactSnapshot(rec.id, 2), null, 'and no revision-2 bytes are pinned');
  assert.deepEqual(J(j.id).tasks.find(x => x.id === 'fix')!.producedFiles ?? [], []);
});

realClock();
finishEvidenceSuite('v6.6.6.4 reissue — repair artifact bookkeeping');
