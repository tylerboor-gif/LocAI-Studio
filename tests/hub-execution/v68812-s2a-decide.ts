// v6.8.8.12 session 2A, Gate 0 (0.3): the state pill's answer at the command level (hubCommands.decide with the cards seen,
// hubReviewCard pendingCards), on real jobs. Each answer is recorded when the results are the ones that were shown; a result whose
// revision or content moved, that went away, or that is new since, refuses it with the reason and nothing is recorded. $0: no
// provider (the one paid Lead review is held by a stand-in engine), no network.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { ensureJobsLoaded, setJobs, getJobs, newJob, isJobBusy, type HubJob, type HubTask } from '../../src/utils/hub';
import { ensureProjectsLoaded, setProjects } from '../../src/utils/projectStore';
import { hubCommands, type OwnerDecision } from '../../src/utils/hubCommands';
import { pendingCards } from '../../src/utils/hubReviewCard';
import { defaultManifest, encodeManifestNote, interactiveRef, mergeArtifactNote } from '../../src/utils/interactiveArtifact';
import { newDefaultPosture } from '../../src/utils/spendPosture';
import { heldEngine, role, until } from '../support/fixtures';
import { provesAsync, finishEvidenceSuite } from '../support/evidence';

await ensureJobsLoaded(); await ensureProjectsLoaded(); setProjects([]); setJobs([]);
const C = { claim: undefined as never, evidence: 'production-behavior' as const, sourceRef: 'hubCommands.decide ← hubReviewCard.pendingCards / cardIsStale' };
const J = (id: string) => getJobs().find(j => j.id === id)!;
function artifact(jobId: string, id: string, hash: string, revision: number) {
  const manifest = { ...defaultManifest(id === 'a1' ? 'Tiny page' : 'Second page', ['index.html'], 'index.html', revision), contentHash: hash };
  return { id, title: 'Tiny page', ref: interactiveRef('', id), createdAt: 1, lineage: { jobId, taskId: 't1', roleId: 'w' },
    note: mergeArtifactNote(encodeManifestNote('', manifest), { verification: 'pass' }, 'Tiny page') };
}
function web(): HubJob {
  const j = newJob('Web job', '', 'Make a small page.', { output: 'job', maxParallel: 1, reviewPolicy: 'final-output', reviewGate: false, compactAtEnd: false, jobCeilingUsd: 2, spendPosture: newDefaultPosture(2), allowUnknownSpend: true } as never);
  j.roles = [role('lead', 'anthropic', 'claude-sonnet-5', { kind: 'lead', canWrite: false }), role('w', 'anthropic', 'claude-sonnet-5-5', { name: 'Writer' })];
  j.status = 'stopped'; j.consentAt = 1;
  j.tasks = [{ id: 't1', title: 'Build', detail: 'files', roleId: 'w', status: 'done', dependsOn: [], createdBy: 'lead', order: 0, spendUsd: 0, attempts: 1, producedArtifactIds: ['a1'], artifactExpectation: 'interactive-web', verification: 'passed' } as never as HubTask];
  j.artifacts = [artifact(j.id, 'a1', 'aaaa1111', 1)] as never;
  j.finalReview = { artifactIds: ['a1'], at: 1 } as never;
  return j;
}
const put = (): HubJob => { const j = web(); setJobs([j]); return j; };
const move = (id: string, artifacts: unknown[]) => setJobs(prev => prev.map(j => j.id === id ? { ...j, artifacts: artifacts as never } : j));
const untouched = (id: string, label: string) => {
  const j = J(id);
  assert.deepEqual([j.ownerFeedback ?? [], j.status, j.objectiveDisposition, j.failureAttribution], [[], 'stopped', undefined, undefined], `${label}: nothing is recorded`);
  assert.ok(j.finalReview, `${label}: still waiting for his word`);
  assert.doesNotMatch(String((j.artifacts![0] as { note: string }).note), /"acceptance":"(accepted|rejected)"/, `${label}: no acceptance`);
};
const ANSWERS: OwnerDecision[] = [{ kind: 'accept' }, { kind: 'accept', note: 'Good.' }, { kind: 'accept-review' }, { kind: 'reject', attribution: 'planning', contributors: ['model'], note: 'Wrong page.' }, { kind: 'revise', note: 'Bigger.' }];
const engine = heldEngine();
const commands = hubCommands(engine.deps);

await provesAsync({ ...C, id: 'v68812.s2a.decide.each_answer_is_recorded_on_the_results_that_were_seen' }, async () => {
  for (const d of ANSWERS) {
    const { id } = put(), seen = pendingCards(J(id));
    assert.deepEqual(seen.map(c => [c.artifactId, c.revision, c.contentHash]), [['a1', 1, 'aaaa1111']]);
    const label = `${d.kind}${'note' in d && d.note ? ' with note' : ''}`;
    const answered = commands.decide(id, d, seen);
    if (d.kind !== 'accept-review') assert.deepEqual(await answered, { ok: true }, label);
    const f = J(id).ownerFeedback!.at(-1)!;
    assert.equal(f.action, d.kind === 'accept' && d.note ? 'accept-with-note' : d.kind, label);
    if (d.kind === 'accept') assert.deepEqual([J(id).status, J(id).objectiveDisposition, f.note || undefined], ['done', 'accepted', d.note], label);
    if (d.kind === 'accept-review') {
      assert.equal(J(id).objectiveDisposition, 'accepted-with-review', label);
      await engine.open(1); engine.pending.get('__review__')!.resolve(JSON.stringify({ outcome: 'achieved', summary: 'Works.', defects: [], checks: [] }));
      assert.deepEqual(await answered, { ok: true }, label);
      await until(() => !isJobBusy(id), 'the one review settles', 8000);
    }
    if (d.kind === 'reject') assert.deepEqual([J(id).objectiveDisposition, J(id).failureAttribution, f.contributors, f.note], ['rejected', 'planning', ['model'], 'Wrong page.'], label);
    if (d.kind === 'revise') { assert.equal(J(id).objectiveDisposition, 'revision-requested', label); assert.ok(J(id).tasks.some(t => t.repairOrigin === 'owner-revision'), label); }
  }
});

const refusals: Array<[string, (id: string) => void, RegExp]> = [
  ['revision', id => move(id, [artifact(id, 'a1', 'bbbb2222', 2)]), /^This was about revision 1; the result is now revision 2\. Look at it again first\.$/],
  ['content', id => move(id, [artifact(id, 'a1', 'cccc3333', 1)]), /^Revision 1 has changed since you saw it\. Look at it again first\.$/],
  ['gone', id => move(id, []), /^That result is no longer on this job\.$/],
  ['unseen', id => move(id, [artifact(id, 'a1', 'aaaa1111', 1), artifact(id, 'a2', 'dddd4444', 1)]), /^Second page is a new result you have not seen\. Look at it first\.$/],
];
for (const [name, change, why] of refusals) {
  await provesAsync({ ...C, id: `v68812.s2a.decide.refused_when_${name}_moved_and_nothing_is_recorded` }, async () => {
    for (const d of ANSWERS) {
      const { id } = put(), seen = pendingCards(J(id));
      change(id);
      const r = await commands.decide(id, d, seen);
      assert.equal(r.ok, false, `${d.kind} ${JSON.stringify(pendingCards(J(id)).map(c => [c.artifactId, c.revision]))}`); assert.match(r.reason!, why, `${d.kind}: ${r.reason}`);
      if (name !== 'gone') untouched(id, d.kind); else assert.equal(J(id).ownerFeedback, undefined);
    }
  });
}

await provesAsync({ ...C, id: 'v68812.s2a.decide.the_same_answer_works_once_the_new_revision_was_seen' }, async () => {
  const { id } = put(), old = pendingCards(J(id));
  move(id, [artifact(id, 'a1', 'bbbb2222', 2)]);
  assert.equal((await commands.decide(id, { kind: 'accept' }, old)).ok, false);
  assert.deepEqual(await commands.decide(id, { kind: 'accept' }, pendingCards(J(id))), { ok: true });
  assert.equal(J(id).objectiveDisposition, 'accepted');
  assert.match((await commands.decide('no-such-job', { kind: 'accept' }, old)).reason!, /\S/, 'a job that is gone refuses with words');
});

finishEvidenceSuite('v6.8.8.12 s2A decide: an answer checks what was seen');
