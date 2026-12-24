// v6.8.8.12 session 1, A2: one record of a finished result (src/utils/hubReviewCard.ts), on real jobs: an interactive page, a
// repository code change (Ty's Gate T export), files written and a plain answer. What the card says, when its content hash holds and
// moves, which actions it offers, and that an answer given to a card (hubCommands accept / sendBack, `expect`) is refused once the
// result has moved, also from the result card mounted in the real HubWorkspace. $0: no provider, no network.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { act, createElement } from 'react';
import { createRoot } from 'react-dom/client';
import { HubWorkspace } from '../../src/components/HubWorkspace';
import { ensureJobsLoaded, setJobs, getJobs, newJob, jobReviewRecords, isJobBusy, type HubJob, type HubTask } from '../../src/utils/hub';
import { ensureProjectsLoaded, setProjects } from '../../src/utils/projectStore';
import { newBuildRecord } from '../../src/utils/hubBuild';
import { artifactReviewReadiness } from '../../src/utils/hubLifecycle';
import { checkedStatement } from '../../src/utils/hubCandidate';
import { hubCommands } from '../../src/utils/hubCommands';
import { reviewCards, reviewCardOf, cardIsStale, type ReviewCard } from '../../src/utils/hubReviewCard';
import { defaultManifest, encodeManifestNote, interactiveRef, mergeArtifactNote } from '../../src/utils/interactiveArtifact';
import { newDefaultPosture } from '../../src/utils/spendPosture';
import { heldEngine, role, connections, until } from '../support/fixtures';
import { proves, provesAsync, finishEvidenceSuite } from '../support/evidence';

/* This DOM has no layout engine. */(Object.getPrototypeOf(document.createElement('div')) as { scrollIntoView: () => void }).scrollIntoView = () => {};
await ensureJobsLoaded(); await ensureProjectsLoaded(); setProjects([]); setJobs([]);
const E = 'production-behavior' as const;
const J = (id: string) => getJobs().find(j => j.id === id)!;
const task = (id: string, over: Partial<HubTask> = {}): HubTask => ({ id, title: id, detail: 'Do it.', roleId: 'w', status: 'done', dependsOn: [], createdBy: 'lead', order: 0, spendUsd: 0, attempts: 1, ...over });
function job(name: string, over: Partial<HubJob> = {}): HubJob {
  const j = newJob(name, '', 'Make a small thing.', { output: 'job', maxParallel: 1, reviewPolicy: 'final-output', reviewGate: false, compactAtEnd: false, jobCeilingUsd: 2, spendPosture: newDefaultPosture(2), allowUnknownSpend: true } as never);
  j.roles = [role('w', 'anthropic', 'claude-sonnet-5-5', { name: 'Writer' })];
  return { ...j, consentAt: 1, ...over };
}
function artifact(jobId: string, id: string, o: { hash?: string; revision?: number; acceptance?: 'accepted'; taskId?: string } = {}) {
  const manifest = { ...defaultManifest('Tiny page', ['index.html', 'app.js'], 'index.html', o.revision ?? 1), ...(o.hash === '' ? {} : { contentHash: o.hash ?? 'aaaa1111' }) };
  return { id, title: 'Tiny page', ref: interactiveRef('', id), createdAt: 1, lineage: { jobId, taskId: o.taskId ?? 't1', roleId: 'w' },
    note: mergeArtifactNote(encodeManifestNote('', manifest), { verification: 'pass', ...(o.acceptance ? { acceptance: o.acceptance } : {}) }, 'Tiny page') };
}
const CHECKS = [{ kind: 'file', passed: true, detail: 'index.html exists' }, { kind: 'acceptance', passed: false, detail: 'no favicon  was\nfound' }] as never;
function web(o: { hash?: string; revision?: number; acceptance?: 'accepted'; over?: Partial<HubJob> } = {}): HubJob {
  const j = job('Web job', { status: 'done' });
  j.tasks = [task('t1', { producedArtifactIds: ['a1'], artifactExpectation: 'interactive-web', verification: 'passed', checkResults: CHECKS } as never)];
  j.artifacts = [artifact(j.id, 'a1', o)] as never;
  j.finalReview = { artifactIds: ['a1'], at: 1 } as never;
  return { ...j, ...o.over };
}
const docTask = (over: Partial<HubTask> = {}) => task('t1', { status: 'review', producedFiles: ['report.md', 'data.csv'], outputCheckpoint: { files: [{ name: 'report.md', sha256: 'r1' }, { name: 'data.csv', sha256: 'd1' }] } as never, checkResults: [{ kind: 'file', passed: true, detail: 'ok' }] as never, ...over });
const docs = (over: Partial<HubTask> = {}) => job('Report job', { status: 'stopped', tasks: [docTask(over)] });
const answer = (text = 'The answer is 42.', over: Partial<HubTask> = {}) => job('Question job', { status: 'stopped', tasks: [task('t1', { status: 'review', result: text, ...over })] });
const FX = JSON.parse(readFileSync(resolve('tests/hub-execution/fixtures/v6885-gate-t-neon.json'), 'utf8')) as any;
/** Ty's repository job as v6885-s4-gate-t.ts builds it: the change at revision 18, its verdicts stamped for it, one CI run. */
function code(change: Record<string, unknown> = {}): HubJob {
  const j = job('Integrate gemini-4-neon');
  j.roles = FX.roles; j.tasks = FX.tasks;
  j.acceptanceContract = { schema: 1, goal: j.goal, generatedBy: FX.generatedBy, criteria: FX.criteria } as never;
  j.acceptanceEvidence = FX.evidence.map((e: any) => ({ ...e, artifactRevisions: e.artifactFingerprint === '379ce2eb' ? [{ id: FX.change.id, revision: 18, contentHash: '379ce2eb' }] : [] }));
  j.codeJob = { mode: 'fix', lane: 'ci-verified', source: { kind: 'root', rootId: 'self' }, staged: { at: 1, baseFingerprint: 'f', files: 3, label: 'self' }, change: { ...FX.change, diffText: 'x'.repeat(FX.change.diffChars), ...change } } as never;
  j.build = newBuildRecord(null, 'self') as never;
  j.status = 'stopped';
  j.finalReview = { ...FX.finalReview, artifactIds: [FX.change.id] } as never;
  return j;
}
const only = (j: HubJob): ReviewCard => { const c = reviewCards(j); assert.equal(c.length, 1, `one card for ${j.name} (${j.status}), got ${c.length}; records ${jobReviewRecords(j).length}`); return c[0]!; };
const same = (j: HubJob) => {
  const a = only(j).contentHash;
  assert.equal(only(j).contentHash, a, 'the same across calls');
  assert.equal(only(JSON.parse(JSON.stringify(j)) as HubJob).contentHash, a, 'the same after a JSON round trip');
  return a;
};

proves({ claim: undefined as never, id: 'v68812.a2.the_card_of_each_kind_of_result', evidence: E, sourceRef: 'hubReviewCard.ts reviewCards' }, () => {
  const w = only(web({ over: { totalUsd: 0.25, spendEvidence: { job: { receipts: 1, unresolved: 0, actual: 1, derived: 0 }, roles: {}, tasks: {} } as never } }));
  assert.deepEqual([w.kind, w.artifactId, w.revision, w.title], ['interactive-web', 'a1', 1, 'Tiny page']);
  assert.deepEqual(w.body, { kind: 'interactive-web', entry: 'index.html', files: ['index.html', 'app.js'] });
  assert.deepEqual([w.checks.passed, w.checks.of], [1, 2]);
  assert.equal(w.checks.notes.length, 1); assert.match(w.checks.notes[0]!, /^FAIL: no favicon was found$/, 'the check\'s own words on one line');
  assert.equal(w.line, 'Tiny page r1: ready for your review · 1 of 2 checks passed');
  assert.deepEqual(w.workers, [{ role: 'Writer', provider: 'anthropic', model: 'claude-sonnet-5-5' }]);
  assert.equal(w.spentUsd, 0.25); assert.equal(w.spendOpen, undefined);
  assert.equal(only(web({ over: { totalUsd: 0.25 } })).spendOpen, true, 'money with no record of how it was priced is open');

  const cj = code(), c = only(cj), s = checkedStatement(cj);
  assert.deepEqual([c.kind, c.artifactId, c.revision], ['code', FX.change.id, FX.change.revision]);
  assert.equal(c.contentHash, FX.change.diffHash ?? c.contentHash);
  assert.equal(c.body.kind, 'code');
  assert.deepEqual((c.body as { files: string[] }).files, FX.change.files);
  assert.equal(c.checks.of, s.verdicts.required, 'no CI receipt here: the checker\'s own counts');
  assert.equal(c.checks.passed, s.verdicts.passed);
  assert.ok(s.nobody.every(n => c.checks.notes.includes(n)), 'what nobody checked is said');
  assert.match(c.line, new RegExp(` r${FX.change.revision}: .* · ${c.checks.passed} of ${c.checks.of} checks passed$`));

  const d = only(docs({ workerOverride: { provider: 'gemini', model: 'gemini-3.5-flash' } } as never));
  assert.deepEqual([d.kind, d.artifactId, d.title], ['document', 'task:t1', 'Report job']);
  assert.deepEqual(d.body, { kind: 'document', files: [{ name: 'report.md', sha256: 'r1' }, { name: 'data.csv', sha256: 'd1' }] });
  assert.equal(d.line, '2 files: ready for your review · 1 of 1 checks passed');
  assert.deepEqual(d.workers, [{ role: 'Writer', provider: 'gemini', model: 'gemini-3.5-flash' }], 'the replaced writer is named, with what ran it');

  const a = only(answer());
  assert.deepEqual([a.kind, a.revision], ['answer', 1]);
  assert.deepEqual(a.body, { kind: 'answer', text: 'The answer is 42.' });
  assert.equal(a.line, 'The answer: ready for your review · not checked');
});

proves({ claim: undefined as never, id: 'v68812.a2.actions_are_what_the_hub_allows_now', evidence: E, sourceRef: 'hubReviewCard.ts actions ← hubLifecycle.artifactReviewReadiness' }, () => {
  const ready = web();
  assert.equal(artifactReviewReadiness(ready, jobReviewRecords(ready)[0]!).ready, true);
  assert.deepEqual(only(ready).actions, ['accept', 'revise', 'reject']);
  assert.deepEqual(reviewCards(ready, { busy: true })[0]!.actions, [], 'a working job offers nothing');
  assert.deepEqual(only(web({ acceptance: 'accepted' })).actions, [], 'accepted');
  assert.match(only(web({ acceptance: 'accepted' })).line, /: accepted · /);
  assert.deepEqual(only(web({ over: { finalReview: undefined } })).actions, [], 'settled history');
  const notReady = web(); notReady.tasks.push(task('t2', { status: 'blocked', title: 'Publish', order: 1 }));
  assert.equal(artifactReviewReadiness(notReady, jobReviewRecords(notReady)[0]!).ready, false);
  assert.ok(!only(notReady).actions.includes('accept'), 'no Accept while the Hub would refuse it');
  assert.match(only(notReady).line, /Publish is blocked/);
  const cj = code();
  assert.equal(only(cj).actions.includes('accept'), artifactReviewReadiness(cj, jobReviewRecords(cj)[0]!).ready);
  assert.deepEqual(only(docs()).actions, ['accept', 'revise']);
  assert.deepEqual(reviewCards(docs(), { busy: true })[0]!.actions, []);
  assert.deepEqual(only({ ...answer(), status: 'done', tasks: [task('t1', { result: 'x' })] }).actions, []);
});

proves({ claim: undefined as never, id: 'v68812.a2.the_content_hash_holds_and_moves_with_the_content', evidence: E, sourceRef: 'hubReviewCard.ts contentHash' }, () => {
  const w = web(), h = same(w);
  assert.notEqual(only({ ...w, artifacts: [artifact(w.id, 'a1', { hash: 'bbbb2222' })] as never }).contentHash, h, 'other bytes');
  assert.match(same({ ...w, artifacts: [artifact(w.id, 'a1', { hash: '' })] as never }), /^unpinned:/, 'no hash kept');
  assert.notEqual(same(code()), same(code({ diffHash: 'ffff0000' })));
  const byDiff = same(code({ diffHash: undefined }));
  assert.doesNotMatch(byDiff, /^unpinned:/, 'with no fingerprint, the diff itself');
  assert.notEqual(same(code({ diffHash: undefined, diffText: 'another diff' })), byDiff);
  assert.match(same(code({ diffHash: undefined, diffText: undefined })), /^unpinned:/);
  const d = same(docs());
  assert.doesNotMatch(d, /^unpinned:/);
  assert.notEqual(same(docs({ outputCheckpoint: { files: [{ name: 'report.md', sha256: 'r2' }, { name: 'data.csv', sha256: 'd1' }] } } as never)), d);
  assert.match(same(docs({ outputCheckpoint: undefined })), /^unpinned:/);
  assert.notEqual(same(answer('one')), same(answer('two')));
});

proves({ claim: undefined as never, id: 'v68812.a2.no_card_while_planning_or_working_and_the_waiting_result_first', evidence: E, sourceRef: 'hubReviewCard.ts hasFinishedResult / reviewCards' }, () => {
  assert.deepEqual(reviewCards(job('Planning', { status: 'planning' })), []);
  assert.deepEqual(reviewCards(job('Running', { status: 'running', tasks: [task('t1', { status: 'done', result: 'half' }), task('t2', { status: 'doing' })] })), []);
  const two = web();
  two.tasks.push(task('t2', { producedArtifactIds: ['a2'], order: 1 }));
  two.artifacts = [artifact(two.id, 'a1', { revision: 3 }), artifact(two.id, 'a2', { taskId: 't2' })] as never;
  two.finalReview = { artifactIds: ['a2'], at: 1 } as never;
  assert.deepEqual(reviewCards(two).map(c => c.artifactId), ['a2', 'a1'], 'the one waiting for him, before the higher revision');
});

const held = heldEngine();
const commands = hubCommands(held.deps);
const put = (j: HubJob) => { setJobs([j]); return j.id; };
const snapshot = (id: string) => JSON.stringify(J(id));

proves({ claim: undefined as never, id: 'v68812.a2.an_answer_to_a_card_is_refused_once_the_result_has_moved', evidence: E, sourceRef: 'hubCommands accept / sendBack `expect` ← hubReviewCard.cardIsStale' }, () => {
  for (const [moved, why] of [[{ revision: 2 }, /revision 1; the result is now revision 2/], [{ hash: 'bbbb2222' }, /Revision 1 has changed since you saw it/]] as const) {
    const id = put(web()), seen = only(J(id));
    setJobs(prev => prev.map(j => ({ ...j, artifacts: [artifact(j.id, 'a1', moved)] as never })));
    const before = snapshot(id);
    for (const r of [commands.accept(id, { artifactId: 'a1', expect: seen }), commands.sendBack(id, 'Bigger title.', { artifactId: 'a1', expect: seen }), commands.accept(id, { expect: seen })]) {
      assert.equal(r.ok, false); assert.match(r.reason!, why);
    }
    assert.equal(snapshot(id), before, 'nothing changed');
  }
  assert.equal(cardIsStale(web(), 'gone', { revision: 1, contentHash: 'x' }), 'That result is no longer on this job.');

  let id = put(web());
  assert.deepEqual(commands.accept(id, { expect: only(J(id)) }), { ok: true });
  assert.equal(jobReviewRecords(J(id))[0]!.acceptance, 'accepted');
  id = put(web());
  assert.deepEqual(commands.sendBack(id, 'Bigger title.', { artifactId: 'a1', expect: only(J(id)) }), { ok: true });
  assert.equal(J(id).tasks[0]!.revisionRequest, 'Bigger title.');
  /* callers without `expect` behave as before */
  id = put(web({ revision: 7 }));
  assert.deepEqual(commands.accept(id), { ok: true });
  id = put(web({ revision: 7 }));
  assert.deepEqual(commands.sendBack(id, 'Again.'), { ok: true });
});

await provesAsync({ claim: undefined as never, id: 'v68812.a2.a_task_card_accepts_and_goes_back_with_the_words_the_worker_is_told', evidence: E, sourceRef: 'hubCommands `task:` cards → acceptTask / rejectTask + revisionRequest → hub.ts worker briefing' }, async () => {
  let id = put(docs());
  const seen = only(J(id));
  setJobs(prev => prev.map(j => ({ ...j, tasks: [docTask({ outputCheckpoint: { files: [{ name: 'report.md', sha256: 'r2' }, { name: 'data.csv', sha256: 'd1' }] } } as never)] })));
  const before = snapshot(id);
  assert.equal(commands.accept(id, { artifactId: 'task:t1', expect: seen }).ok, false);
  assert.equal(commands.sendBack(id, 'Shorter.', { artifactId: 'task:t1', expect: seen }).ok, false);
  assert.equal(snapshot(id), before);

  assert.deepEqual(commands.accept(id, { artifactId: 'task:t1', expect: only(J(id)) }), { ok: true });
  assert.deepEqual([J(id).tasks[0]!.status, J(id).tasks[0]!.finalOutcome], ['done', 'accepted']);
  assert.equal(commands.sendBack(id, 'Shorter.', { artifactId: 'task:t1' }).ok, false, 'an accepted task is not sent back');

  id = put(docs({ producedFiles: undefined, outputCheckpoint: undefined, result: 'A long answer.' }));
  const calls = held.calls.length;
  assert.deepEqual(commands.sendBack(id, 'Say it in one line.', { artifactId: 'task:t1', expect: only(J(id)) }), { ok: true });
  assert.equal(J(id).tasks[0]!.revisionRequest, 'Say it in one line.');
  await until(() => held.calls.length > calls, 'the worker was called again');
  assert.match(JSON.stringify(held.calls[calls]!.messages), /OWNER REVISION REQUEST[^"]*Say it in one line\./);
  commands.stop(id);
  await until(() => !isJobBusy(id), 'stopped');
});

await provesAsync({ claim: undefined as never, id: 'v68812.a2.the_result_card_refuses_accept_on_a_result_that_moved_after_it_was_drawn', evidence: ['production-mount', 'production-behavior'], sourceRef: 'HubWorkspace result card → reviewCardOf → hubCommands.accept expect' }, async () => {
  /* stopped with its page ready and no final review: the result card offers Accept (with one, the owner-decision panel does) */
  const j = web({ over: { status: 'stopped', finalReview: undefined } }); setJobs([j]);
  const alerts: string[] = [];
  (window as unknown as { alert: (t: string) => void }).alert = t => { alerts.push(t); };
  const host = document.createElement('div'), rail = document.createElement('aside'); document.body.append(host, rail);
  const root = createRoot(host);
  await act(async () => root.render(createElement(HubWorkspace, { engine: held.deps, catalogs: { anthropic: [{ id: 'claude-sonnet-5-5' }] }, connections, settingsRailEl: rail, active: true } as never)));
  const accept = () => [...document.querySelectorAll('button')].find(b => b.textContent!.trim() === 'Accept' && !b.disabled);
  try {
    for (let i = 0; i < 100 && !accept(); i++) {
      /* the result card's buttons are in the job's More sheet */
      const more = [...document.querySelectorAll('button')].find(b => b.textContent!.trim().startsWith('More'));
      await act(async () => { if (i % 10 === 0 && !document.querySelector('[data-artifact-primary]')) more?.click(); await new Promise(r => setTimeout(r, 0)); });
    }
    assert.ok(accept(), `an Accept button: ${[...document.querySelectorAll('button')].map(b => b.textContent!.trim()).join(' | ')}`);
    const drawn = reviewCardOf(J(j.id), 'a1')!;
    /* the bytes move under the card without the screen being told: the same record object, another hash */
    J(j.id).artifacts![0]!.note = artifact(j.id, 'a1', { hash: 'bbbb2222' }).note;
    assert.notEqual(reviewCardOf(J(j.id), 'a1')!.contentHash, drawn.contentHash);
    await act(async () => accept()!.click());
    assert.deepEqual(alerts, ['Revision 1 has changed since you saw it. Look at it again first.']);
    assert.notEqual(jobReviewRecords(J(j.id))[0]!.acceptance, 'accepted', 'not accepted');
    /* drawn again, the same button accepts what is now shown */
    await act(async () => setJobs(prev => prev.map(x => ({ ...x }))));
    assert.ok(accept(), 'still offered');
    await act(async () => accept()!.click());
    assert.equal(jobReviewRecords(J(j.id))[0]!.acceptance, 'accepted');
    assert.equal(alerts.length, 1);
  } finally { await act(async () => root.unmount()); host.remove(); rail.remove(); }
});

finishEvidenceSuite('v6.8.8.12 s1 A2 · one record of a finished result, and answers that must match it · $0');
