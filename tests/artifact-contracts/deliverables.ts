// v6.6.6.4 Gate H — generalized deliverable contract, through the real scheduler.
import { scriptedEngine, role, until, type ToolCall } from '../support/fixtures';
import { strict as assert } from 'node:assert';
import {
  ensureJobsLoaded, setJobs, getJobs, newJob, runJob, approvePlanRevision, deriveJobPhase, isJobBusy,
  unsatisfiedArtifactExpectations, expectationOf, writeScopeRefusal, type HubTask,
} from '../../src/utils/hub';
import { effectiveChecks } from '../../src/utils/hubLifecycle';
import { ensureProjectsLoaded, setProjects } from '../../src/utils/projectStore';
import { tablatureShape, validateArtifactShape, ARTIFACT_SHAPES } from '../../src/utils/artifactShapes';
import { proves, provesAsync, finishEvidenceSuite } from '../support/evidence';
import { requestScopedRepair } from '../../src/utils/hubRepair';
import { putJobFile, listJobFiles } from '../../src/utils/jobFiles';

await ensureJobsLoaded(); await ensureProjectsLoaded(); setProjects([]); setJobs([]);
const J = (id: string) => getJobs().find(j => j.id === id)!;

proves({ claim: 'artifact.expectation_contract', id: 'v6664.h.tablature_variants', evidence: 'helper-unit', mechanism: 'helper', sourceRef: 'src/utils/artifactShapes.ts tablatureShape' }, () => {
  const std = 'Phrase 1 (standard tuning)\ne|-----0-----|\nB|---1---1---|\nG|--0-----0--|\nD|-2---------|\nA|3----------|\nE|-----------|';
  const numbered = '1|--5--7--|\n2|--5-----|\n3|--6-----|\n4|--7-----|\n5|--------|\n6|--------|\nRhythm: eighths.';
  const techniques = 'e|--12b14r12--10h12p10--|\nB|-------------13--------|\nG|--12/14--14\\\\12--~~----|\nD|----------------------|';
  for (const [name, tab] of [['standard', std], ['numbered strings', numbered], ['techniques', techniques]]) assert.equal(tablatureShape(tab).passed, true, `${name}: ${tablatureShape(tab).detail}`);
  const prose = [
    'I will transcribe the clip into tablature once I have listened carefully to each phrase and the tuning is clear to me.',
    'Please provide the audio clip so that I can produce the tablature you asked for, with timing and technique markings.',
    'The riff opens on the open low E, climbs through the fifth fret on the A string, and resolves with a bend on the B string. It is in standard tuning.',
    '| Measure | Notes |\n|---|---|\n| 1 | E A D |\n| 2 | G B E |\n| 3 | E E E |\n| 4 | A A A |',
  ];
  for (const p of prose) assert.equal(tablatureShape(p).passed, false, `rejected: ${p.slice(0, 40)}`);
});

proves({ claim: 'artifact.expectation_contract', id: 'v6664.h.shape_registry', evidence: 'helper-unit', mechanism: 'helper', sourceRef: 'src/utils/artifactShapes.ts ARTIFACT_SHAPES' }, () => {
  assert.ok(Object.keys(ARTIFACT_SHAPES).length >= 5, 'more than tablature');
  assert.equal(validateArtifactShape('markdown-document', '# Notes\n\nThe tuning is standard and the riff is in E.')!.passed, true);
  assert.equal(validateArtifactShape('markdown-document', 'I will write the notes shortly, once the clip is analyzed.')!.passed, false);
  assert.equal(validateArtifactShape('json', '{"a":1}')!.passed, true);
  assert.equal(validateArtifactShape('svg', '<svg viewBox="0 0 1 1"></svg>')!.passed, true);
  assert.equal(validateArtifactShape('nope', 'x')!.passed, false, 'an unknown shape fails closed');
  assert.equal(expectationOf({ artifactFile: { path: 'tablature.md', shape: 'tablature' } })!.kind, 'file', 'legacy v6.6.6.3 records still resolve');
  const implied = effectiveChecks({ tasks: [] }, { id: 'x', expectedArtifact: { kind: 'file', path: 'a.md' } } as HubTask);
  assert.deepEqual(implied, [{ kind: 'artifact', path: 'a.md' }], 'a declared file implies its own verification');
});

const job = (name: string, maxRepairs: number, task: Partial<HubTask>) => {
  const j = newJob(name, '', 'Write the notes.', { output: 'job', maxParallel: 1, jobCeilingUsd: 0, reviewPolicy: 'off', reviewGate: false, compactAtEnd: false, maxRepairs } as never);
  j.roles = [role('lead', 'anthropic', 'claude-sonnet-5', { kind: 'lead', canWrite: false }), role('pen', 'kimi', 'kimi-k3')];
  j.tasks = [{ id: 'W', title: 'Write notes', detail: 'Write notes.md', roleId: 'pen', status: 'todo', dependsOn: [], createdBy: 'lead', order: 0, spendUsd: 0, ...task }];
  setJobs(prev => [...prev, j]); approvePlanRevision(j.id);
  return J(j.id);
};
const writeFile = (content: string) => async (tool: ToolCall) => { await tool('write_file', { name: 'notes.md', content, why: 't' }); return 'wrote notes.md'; };

await provesAsync({ claim: 'artifact.expectation_contract', id: 'v6664.h.prose_file_repaired', evidence: 'production-behavior', sourceRef: 'src/utils/hub.ts verify → artifactStatus → requestScopedRepair → unsatisfiedArtifactExpectations' }, async () => {
  const j = job('shape repair', 1, { expectedArtifact: { kind: 'file', path: 'notes.md', shape: 'markdown-document', required: true } });
  const eng = scriptedEngine({ tasks: { 'Write notes': writeFile('I will write the notes once the clip is analyzed properly.'), 'Verifier repair: Write notes': writeFile('# Notes\n\nStandard tuning. Phrase one climbs to the fifth fret.') } });
  await runJob(eng.deps, j.id);
  await until(() => !isJobBusy(j.id) && J(j.id).status !== 'running', 'run settles');
  const first = J(j.id).tasks.find(t => t.id === 'W')!;
  assert.equal(first.artifactStatus?.pathExists, true, 'the file existed…');
  assert.equal(first.artifactStatus?.shapeValid, false, '…but its shape was recorded as invalid, separately');
  const repair = J(j.id).tasks.find(t => t.repairOfTaskId === 'W');
  assert.ok(repair, 'a bounded repair was queued');
  assert.equal(repair!.artifactStatus?.shapeValid, true);
  assert.deepEqual(unsatisfiedArtifactExpectations(J(j.id)), [], 'the repair settled the path obligation');
});

await provesAsync({ claim: 'artifact.expectation_contract', id: 'v6664.h.review_cannot_pass_unmet', evidence: 'production-behavior', sourceRef: 'src/utils/hub.ts runJob closing review ← unsatisfiedArtifactExpectations' }, async () => {
  // Every task settled, the owed file malformed, and a Lead that would say "achieved".
  const j = job('unmet', 0, { status: 'done', expectedArtifact: { kind: 'file', path: 'tab.md', shape: 'tablature', required: true },
    artifactStatus: { produced: true, pathExists: true, shapeValid: false, detail: 'has 0 tablature string lines (needs at least 4)', at: Date.now() } });
  const eng = scriptedEngine({ reviews: [JSON.stringify({ outcome: 'achieved', summary: 'looks great', defects: [], checks: [] })] });
  await runJob(eng.deps, j.id);
  const after = J(j.id);
  assert.equal(eng.calls.filter(c => c.kind === 'review').length, 0, 'no provider money is spent asking a reviewer to override a deterministic fact');
  assert.equal(after.closingReview?.outcome, 'needs-repair');
  assert.match(after.closingReview!.defects[0], /tab\.md has 0 tablature string lines/);
  assert.notEqual(deriveJobPhase(after), 'complete');
});


await provesAsync({ claim: 'artifact.expectation_contract', id: 'v6664.h.repair_inherits_obligation', evidence: 'production-behavior', sourceRef: 'src/utils/hubRepair.ts requestScopedRepair → expectedArtifact + writeScope' }, async () => {
  const j = job('inherit', 2, { status: 'review', verification: 'failed', producedFiles: ['tab.md'],
    expectedArtifact: { kind: 'file', path: 'tab.md', shape: 'tablature', required: true, authority: 'job' } });
  const r = requestScopedRepair(j.id, 'W')!;
  assert.ok(r, 'repair queued');
  assert.deepEqual(r.expectedArtifact, { kind: 'file', path: 'tab.md', shape: 'tablature', required: true, authority: 'job' }, 'path, shape AND authority inherited');
  assert.deepEqual(r.writeScope, ['tab.md'], 'the repair may write only the file it repairs');
  assert.equal(writeScopeRefusal({ title: 'x' }, 'anything.md'), null, 'unscoped tasks keep normal permission');
});

await provesAsync({ claim: 'artifact.expectation_contract', id: 'v6664.h.scope_enforced_on_write', evidence: 'production-behavior', sourceRef: 'src/utils/hub.ts fileToolFor write_file → writeScopeRefusal' }, async () => {
  const j = job('scope', 1, { expectedArtifact: { kind: 'file', path: 'notes.md', shape: 'markdown-document', required: true, authority: 'job' } });
  let refusal = '';
  const eng = scriptedEngine({ tasks: {
    'Write notes': writeFile('I will write these notes later on, once everything is clear.'),
    'Verifier repair: Write notes': async (tool: ToolCall) => {
      refusal = await tool('write_file', { name: 'notes-final.md', content: '# Notes\n\nStandard tuning. Phrase one climbs to the fifth fret.', why: 'dodge' });
      await tool('write_file', { name: 'notes.md', content: '# Notes\n\nStandard tuning. Phrase one climbs to the fifth fret.', why: 'fix' });
      return 'done';
    },
  } });
  await runJob(eng.deps, j.id);
  await until(() => !isJobBusy(j.id) && J(j.id).status !== 'running', 'settles');
  assert.match(refusal, /scoped repair authorized to write only notes\.md; notes-final\.md is outside that scope/);
  const files = (await listJobFiles(j.id)).map(f => f.name);
  assert.ok(!files.includes('notes-final.md'), 'the out-of-scope file was never written');
  assert.deepEqual(unsatisfiedArtifactExpectations(J(j.id)), [], 'the in-scope write satisfies the obligation');
});

await provesAsync({ claim: 'artifact.expectation_contract', id: 'v6664.h.wrong_authority_fails', evidence: 'production-behavior', sourceRef: 'src/utils/hub.ts verify → owed authority' }, async () => {
  // Owed in the PROJECT output, but the job now resolves files in its own workspace,
  // where a file of the right name exists. It must not count.
  const j = job('authority', 0, { expectedArtifact: { kind: 'file', path: 'owed.md', shape: 'markdown-document', required: true, authority: 'project' } });
  await putJobFile(j.id, { name: 'owed.md', text: '# Owed\n\nRight name, wrong place entirely.', role: 'generated' });
  await runJob(scriptedEngine({ tasks: { 'Write notes': async () => 'done' } }).deps, j.id);
  const t = J(j.id).tasks.find(x => x.id === 'W')!;
  assert.equal(t.artifactStatus?.pathExists, false, 'existence is judged in the owed authority');
  assert.match(t.artifactStatus!.detail, /owed in the project output/);
  assert.ok(unsatisfiedArtifactExpectations(J(j.id)).length === 1, 'the obligation stays open');
  assert.notEqual(deriveJobPhase(J(j.id)), 'complete');
});

finishEvidenceSuite('v6.6.6.4 Gate H — generalized artifact expectation');
