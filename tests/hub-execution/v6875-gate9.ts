// v6.8.7.5 Gate 9 — files on a job, the second opinion, saved procedures, and a Roundtable brief starting a job, through the
// REAL hubCommands, planner, plan check and scheduler behind a scripted provider boundary. $0 — no network.
//   1. Files attached in the box are held on this Mac until Go: the Lead is told a count and a size only, the plan check
//      lists them under what the crew may read, Go makes them job input files. Limits are stated and enforced. A file
//      attached in the thread after Go is readable at once. Stop during Go's hand-over starts nothing.
//   3. A second opinion shows its estimate first, returns advice into the thread, records that it ran, never blocks Go and
//      never changes the plan. Stop ends it.
//   4. "Save how this was done" drafts a SKILL.md (name, description, steps, pitfalls) only after acceptance; nothing is kept
//      until approved; a later Lead sees names and descriptions only; the procedure it names becomes a job file at Go.
//   2. (Hub side) a Roundtable brief with open questions starts a job through hubCommands.start.
import { role, until, connections } from '../support/fixtures';
import { strict as assert } from 'node:assert';
import { ensureJobsLoaded, setJobs, getJobs, newJob, planFingerprint, isJobRunning, type HubEngineDeps, type HubJob, type HubTask } from '../../src/utils/hub';
import { ensureProjectsLoaded, setProjects } from '../../src/utils/projectStore';
import { hubCommands } from '../../src/utils/hubCommands';
import { jobThread } from '../../src/utils/hubThread';
import { planCheck } from '../../src/utils/hubPlanCheck';
import { listJobFiles } from '../../src/utils/jobFiles';
import { ATTACH_LIMITS, attachProblem, mergeWithinLimits, readAttachments } from '../../src/utils/hubJobFiles';
import { secondOpinionRan } from '../../src/utils/hubJobExtras';
import { secondOpinionOffer, isSecondOpinionRunning, readConcerns, SECOND_OPINION_ROLE_ID } from '../../src/utils/hubSecondOpinion';
import { draftSkill, parseSkill, listProcedures, ensureProceduresLoaded, deleteProcedure, procedurePath, __resetProceduresForTests } from '../../src/utils/hubProcedures';
import { requestBriefJob, takeBriefJobRequest } from '../../src/utils/hubBrief';
import { proves, provesAsync, finishEvidenceSuite } from '../support/evidence';

await ensureJobsLoaded(); await ensureProjectsLoaded(); setProjects([]); setJobs([]);

type Run = Parameters<HubEngineDeps['runTurn']>[0];
const J = (id: string) => getJobs().find(j => j.id === id)!;
const userOf = (a: Run) => { const first = (a as { messages?: Array<{ content: unknown }> }).messages?.[0]?.content; return typeof first === 'string' ? first : Array.isArray(first) ? first.map((p: { text?: string }) => p.text ?? '').join('\n') : ''; };
const crew = () => [role('lead', 'kimi', 'kimi-k3', { kind: 'lead', name: 'Lead', canWrite: false }), role('writer', 'kimi', 'kimi-k2.6', { name: 'Writer' })];
const criterion = (id: string, covers: number[]) => ({ id, statement: `The note says ${id}.`, evidenceKind: 'content', verification: 'Read the note.', required: true, mechanism: 'reviewer', covers });
const settings = { output: 'job', maxParallel: 1, jobCeilingUsd: 0, reviewPolicy: 'off', reviewGate: false, compactAtEnd: false, maxRepairs: 0, allowUnknownSpend: true } as never;
const planned = (id: string) => until(() => J(id).status === 'planned' || !!J(id).planFailure, 'the plan landed');
const PLAN = (extra: Record<string, unknown> = {}, detail = 'Write a short note from the attached file.') => ({ tasks: [{ title: 'Write the note', detail, role: 'writer', dependsOn: [] }], acceptanceCriteria: [criterion('c1', [1])], ...extra });

/** Planning replies scripted in order; a second opinion answers with concerns (or waits on `hold`); workers answer plainly. */
function engine(replies: unknown[], opts: { hold?: Promise<void> } = {}) {
  const queue = [...replies];
  const seen = { plan: [] as string[], task: [] as string[], opinion: [] as Array<{ user: string; system: string }> };
  const deps = {
    onSpend: () => {}, getConnections: () => connections,
    runTurn: async (a: Run) => {
      const user = userOf(a); const system = String((a as { system?: unknown }).system ?? '');
      let reply = 'done';
      if (/Produce a plan as JSON ONLY|PROTOCOL REPAIR/.test(user)) { seen.plan.push(user); const next = queue.shift(); reply = typeof next === 'string' ? next : JSON.stringify(next ?? { tasks: [] }); }
      else if (/\{"concerns":\[/.test(user)) {
        seen.opinion.push({ user, system });
        if (opts.hold) { const signal = (a as { signal?: AbortSignal }).signal; await Promise.race([opts.hold, new Promise((_, rej) => signal?.addEventListener('abort', () => rej(new Error('aborted'))))]); }
        reply = JSON.stringify({ concerns: ['Task 1 never says how long the note should be.', 'c1 would pass on an empty note.'] });
      }
      else if (/CRITERION:/.test(user) && /ARTIFACT:/.test(user)) {
        const ids = (JSON.parse(user.split('\n').find(l => l.startsWith('EACH CRITERION: '))!.slice(16)) as Array<{ id: string }>).map(c => c.id);
        reply = JSON.stringify({ verdicts: Object.fromEntries(ids.map(i => [i, 'PASS'])), details: Object.fromEntries(ids.map(i => [i, 'fixture reviewer'])) });
      }
      else if (/The crew finished/.test(user)) reply = '{"outcome":"achieved","summary":"ok","defects":[],"checks":[]}';
      else seen.task.push(user);
      (a as { onCost?: (n: number) => void }).onCost?.(0.001); (a as { onChunk?: (s: string) => void }).onChunk?.(reply); (a as { onFinishReason?: (s: string) => void }).onFinishReason?.('stop');
    },
  } as unknown as HubEngineDeps;
  return { deps, seen };
}

const MENU = { name: 'menu.csv', text: 'dish,price\nsecret soup,12\n', bytes: 0 };
MENU.bytes = new TextEncoder().encode(MENU.text).length;

await provesAsync({ claim: 'v6875.gate9.files_on_a_job', id: 'v6875.gate9.box_files_held_until_go_listed_by_the_plan_check', evidence: 'production-behavior', sourceRef: 'hubCommands.start(files) → hubJobFiles.attachToJob (held) → hub.ts planJob (brief count only) → hubPlanCheck readsLine → hubCommands.go → releaseHeldFiles → jobFiles input' }, async () => {
  const eng = engine([PLAN()]);
  const cmd = hubCommands(eng.deps);
  const started = cmd.start({ ask: 'Write a note about tonight’s menu.', roles: crew(), settings, files: [MENU] });
  assert.equal(started.ok, true);
  const id = started.jobId!;
  assert.deepEqual(J(id).brief!.attached, { count: 1, bytes: MENU.bytes }, 'the brief carries a count and a size');
  assert.equal(J(id).attachments!.length, 1); assert.equal(J(id).attachments![0].state, 'held');
  await planned(id);
  const prompt = eng.seen.plan[0];
  assert.match(prompt, /The owner attached one file to this job/, 'the Lead is told a file exists');
  assert.ok(!prompt.includes('menu.csv') && !prompt.includes('secret soup'), 'no file name or content reaches the Lead before Go');
  assert.deepEqual((await listJobFiles(id)).filter(f => f.role === 'input'), [], 'the crew cannot read it before Go');
  await until(() => !!J(id).attachments![0].sha256, 'the bytes were saved on this Mac');
  const check = planCheck(J(id))!;
  const reads = check.lines.find(l => l.id === 'reads');
  assert.ok(reads && reads.ok, 'the plan check lists what the crew may read');
  assert.match(reads.text, /The crew may read the file you attached\. Nothing is sent until you press Go/);
  assert.deepEqual(reads.details, [`menu.csv · CSV · ${MENU.bytes} B · held on this Mac`]);
  assert.equal(check.ok, true, 'the reads line never fails the check');
  assert.ok(jobThread(J(id)).some(e => e.kind === 'files' && /menu\.csv/.test(e.text ?? '') && /Held on this Mac/.test(e.text ?? '')), 'the attachment is in the conversation');
  assert.deepEqual(cmd.go(id), { ok: true });
  await until(() => J(id).tasks[0].status === 'done', 'the approved plan ran');
  const inputs = (await listJobFiles(id)).filter(f => f.role === 'input');
  assert.deepEqual(inputs.map(f => [f.name, f.text]), [['menu.csv', MENU.text]], 'Go made it a job input file');
  assert.equal(J(id).attachments![0].state, 'readable');
});

proves({ claim: 'v6875.gate9.files_on_a_job', id: 'v6875.gate9.size_and_type_limits', evidence: 'production-behavior', sourceRef: 'hubJobFiles.attachProblem / mergeWithinLimits / readAttachments' }, () => {
  assert.match(attachProblem('photo.png', 10)!, /not a text file the crew can read/);
  assert.match(attachProblem('big.txt', ATTACH_LIMITS.fileBytes + 1)!, /the limit is 256 KB a file/);
  assert.equal(attachProblem('notes.md', 100), null);
  const nine = Array.from({ length: 9 }, (_, i) => ({ name: `f${i}.txt`, text: 'x', bytes: 1 }));
  const m = mergeWithinLimits([], nine);
  assert.equal(m.accepted.length, ATTACH_LIMITS.files); assert.match(m.problems[0], /at most 8 files/);
  const heavy = Array.from({ length: 5 }, (_, i) => ({ name: `h${i}.txt`, text: '', bytes: 250 * 1024 }));
  const t = mergeWithinLimits([], heavy);
  assert.equal(t.accepted.length, 4); assert.match(t.problems[0], /over 1\.0 MB in all/);
});

await provesAsync({ claim: 'v6875.gate9.files_on_a_job', id: 'v6875.gate9.binary_content_refused_on_read', evidence: 'production-behavior', sourceRef: 'hubJobFiles.readAttachments' }, async () => {
  const r = await readAttachments([new File(['a\u0000b'], 'fake.txt'), new File(['hello'], 'hello.md')]);
  assert.deepEqual(r.files.map(f => f.name), ['hello.md']);
  assert.match(r.problems[0], /fake\.txt looks like a binary file/);
});

await provesAsync({ claim: 'v6875.gate9.files_on_a_job', id: 'v6875.gate9.thread_attach_before_and_after_go', evidence: 'production-behavior', sourceRef: 'hubCommands.attach → hubJobFiles.attachToJob (held before Go, input file after)' }, async () => {
  const eng = engine([PLAN()]);
  const cmd = hubCommands(eng.deps);
  const id = cmd.start({ ask: 'Write a note.', roles: crew(), settings }).jobId!;
  await planned(id);
  const before = await cmd.attach(id, [{ name: 'a.md', text: 'alpha', bytes: 5 }]);
  assert.equal(before.ok, true); assert.equal(before.held, true, 'before Go a thread file is held');
  assert.deepEqual((await listJobFiles(id)).filter(f => f.role === 'input'), []);
  assert.equal(J(id).brief!.attached, undefined, 'a thread file does not change the brief the plan was made from');
  assert.deepEqual(cmd.go(id), { ok: true });
  await until(() => J(id).tasks[0].status === 'done', 'ran');
  const after = await cmd.attach(id, [{ name: 'b.md', text: 'beta', bytes: 4 }]);
  assert.equal(after.held, false, 'after Go the press lets the crew read it at once');
  assert.deepEqual((await listJobFiles(id)).filter(f => f.role === 'input').map(f => f.name).sort(), ['a.md', 'b.md']);
  assert.equal((await cmd.attach(id, [{ name: 'c.png', text: 'x', bytes: 1 }])).ok, false, 'limits hold in the thread too');
});

await provesAsync({ claim: 'v6875.gate9.files_on_a_job', id: 'v6875.gate9.stop_during_go_handover_starts_nothing', evidence: 'production-behavior', sourceRef: 'hubCommands.go (preparing) / hubCommands.stop' }, async () => {
  const eng = engine([PLAN()]);
  const cmd = hubCommands(eng.deps);
  const id = cmd.start({ ask: 'Write a note.', roles: crew(), settings, files: [MENU] }).jobId!;
  await planned(id);
  assert.deepEqual(cmd.go(id), { ok: true });
  assert.equal(cmd.stop(id).ok, true);
  await new Promise(r => setTimeout(r, 80));
  assert.equal(isJobRunning(id), false); assert.equal(eng.seen.task.length, 0, 'no worker turn after Stop (house rule 3)');
});

await provesAsync({ claim: 'v6875.gate9.second_opinion', id: 'v6875.gate9.second_opinion_is_advice_with_its_estimate_first', evidence: 'production-behavior', sourceRef: 'hubCommands.secondOpinionCost / secondOpinion → hubSecondOpinion.runSecondOpinion → hub.ts runHubWorkerTurn' }, async () => {
  const eng = engine([{ ...PLAN(), acceptanceCriteria: [criterion('c1', [1, 2])] }]);
  const cmd = hubCommands(eng.deps);
  const id = cmd.start({ ask: 'Write a note.', acceptance: 'It is friendly', roles: crew(), settings }).jobId!;
  await planned(id);
  const pick = { provider: 'kimi', model: 'kimi-k3' } as const;
  const cost = cmd.secondOpinionCost(id, pick);
  assert.ok(cost.ok && cost.usd! > 0 && /^est \$/.test(cost.label!), 'the estimate is shown before it runs');
  const fp = planFingerprint(J(id)); const goBefore = cmd.state(id).actions.go;
  assert.equal(secondOpinionRan(J(id)), false);
  assert.deepEqual(await cmd.secondOpinion(id, pick), { ok: true });
  const sent = eng.seen.opinion[0];
  assert.match(sent.user, /THE BRIEF:\n1\. Write a note\.\n2\. It is friendly/); assert.match(sent.user, /THE PLAN:\n1\. Write the note/); assert.match(sent.user, /THE PLAN CHECK/);
  assert.match(sent.system, /You are an adviser: you cannot change the plan, you have no tools/);
  const run = J(id).secondOpinions![0];
  assert.equal(run.state, 'done'); assert.deepEqual(run.concerns, ['Task 1 never says how long the note should be.', 'c1 would pass on an empty note.']);
  assert.equal(run.estimateUsd, cost.usd); assert.equal(run.planFingerprint, fp);
  assert.equal(secondOpinionRan(J(id)), true, 'the job records that it ran');
  assert.equal(planFingerprint(J(id)), fp, 'it never edits the plan');
  assert.deepEqual(cmd.state(id).actions.go, goBefore, 'it never changes Go');
  assert.ok((J(id).spendByRole[SECOND_OPINION_ROLE_ID] ?? 0) > 0, 'its spend is its own seat');
  const line = jobThread(J(id)).find(e => e.kind === 'opinion')!;
  assert.match(line.title, /Second opinion · kimi-k3 · advice, not a change to the plan/); assert.match(line.text!, /• c1 would pass on an empty note\./);
  assert.deepEqual(cmd.go(id), { ok: true });
  assert.equal(secondOpinionOffer(J(id)).enabled, false, 'it is asked for before Go');
  assert.deepEqual(readConcerns('Looks fine to me.'), { concerns: [], whole: 'Looks fine to me.' });
});

await provesAsync({ claim: 'v6875.gate9.second_opinion', id: 'v6875.gate9.second_opinion_never_blocks_go_and_stop_ends_it', evidence: 'production-behavior', sourceRef: 'hubCommands.go while hubSecondOpinion runs; hubCommands.stop → stopSecondOpinion' }, async () => {
  let release!: () => void; const hold = new Promise<void>(r => { release = r; });
  const eng = engine([PLAN()], { hold });
  const cmd = hubCommands(eng.deps);
  const id = cmd.start({ ask: 'Write a note.', roles: crew(), settings }).jobId!;
  await planned(id);
  const pending = cmd.secondOpinion(id, { provider: 'kimi', model: 'kimi-k3' });
  await until(() => isSecondOpinionRunning(id) && eng.seen.opinion.length === 1, 'reading');
  assert.equal(cmd.state(id).actions.go.enabled, true, 'Go stays available while it reads');
  assert.equal(cmd.stop(id).ok, true);
  assert.deepEqual(await pending, { ok: false, reason: 'Stopped before it replied.' });
  assert.equal(J(id).secondOpinions![0].state, 'stopped'); assert.equal(secondOpinionRan(J(id)), false);
  release();
});

await provesAsync({ claim: 'v6875.gate9.saved_procedures', id: 'v6875.gate9.save_how_this_was_done_then_a_later_lead_loads_it', evidence: 'production-behavior', sourceRef: 'hubCommands.draftProcedure / keepProcedure → hubProcedures (IndexedDB hub:procedures) → hubCommands.start (brief.procedures) → planJob → hubCommands.go → loadChosenProcedure' }, async () => {
  __resetProceduresForTests(); await ensureProceduresLoaded();
  const task = (over: Partial<HubTask>): HubTask => ({ id: 't1', title: 'Build the page', detail: 'Write index.html with the opening hours.', roleId: 'writer', status: 'done', dependsOn: [], createdBy: 'lead', order: 0, spendUsd: 0, ...over });
  const base = newJob('Bakery page', '', 'Make a page for my bakery.', settings);
  const accepted: HubJob = { ...base, roles: crew(), status: 'done' as never,
    tasks: [task({ priorAttempts: [{ at: 1, reason: 'The hours table was missing Sunday.', result: '' }] as never })],
    events: [{ type: 'artifact.accepted', at: 2 }] as never };
  const notYet: HubJob = { ...base, id: 'not-yet', events: [] };
  setJobs([accepted, notYet]);
  const cmd = hubCommands(engine([]).deps);
  assert.equal(cmd.draftProcedure('not-yet').ok, false, 'only after you accept the job');
  assert.deepEqual(cmd.draftProcedure(accepted.id), { ok: true });
  const draft = J(accepted.id).procedure!.draft!.text;
  const parsed = parseSkill(draft);
  assert.ok(parsed.ok); assert.equal(parsed.name, 'bakery-page');
  assert.match(parsed.description, /^How to make a page for my bakery\./);
  assert.match(draft, /## Steps\n\n1\. \*\*Build the page\*\* \(Writer, writes\)\. Write index\.html/);
  assert.match(draft, /## Pitfalls the repairs revealed\n\n- Build the page: The hours table was missing Sunday\./);
  assert.equal(listProcedures().length, 0, 'nothing is kept until you approve it');
  assert.equal((await cmd.keepProcedure(accepted.id, draft.replace('name: bakery-page', 'name: Bad Name'))).ok, false, 'the name must follow the format');
  const kept = await cmd.keepProcedure(accepted.id, draft);
  assert.deepEqual(kept, { ok: true, name: 'bakery-page' });
  assert.deepEqual(listProcedures().map(p => p.name), ['bakery-page']);
  assert.ok(jobThread(J(accepted.id)).some(e => e.kind === 'procedure' && /You saved how this was done as “bakery-page”/.test(e.title)));
  __resetProceduresForTests(); await ensureProceduresLoaded();
  assert.deepEqual(listProcedures().map(p => p.name), ['bakery-page'], 'stored on this Mac (IndexedDB), read back');

  /* A later job: the Lead sees the name and description only, names it, and at Go the crew gets the whole SKILL.md. */
  const eng = engine([PLAN({ procedure: 'bakery-page' }, 'Procedure: bakery-page. Write the page.')]);
  const later = hubCommands(eng.deps);
  const id = later.start({ ask: 'Make a page for my flower shop.', roles: crew(), settings }).jobId!;
  assert.deepEqual(J(id).brief!.procedures, [{ name: 'bakery-page', description: parsed.description }]);
  await planned(id);
  assert.match(eng.seen.plan[0], /SAVED PROCEDURES[^\n]*names and descriptions only[\s\S]*- bakery-page: How to make a page for my bakery/);
  assert.ok(!eng.seen.plan[0].includes('missing Sunday'), 'the body is not shown to the Lead');
  const reads = planCheck(J(id))!.lines.find(l => l.id === 'reads')!;
  assert.match(reads.text, /the saved procedure “bakery-page”/); assert.deepEqual(reads.details, [procedurePath('bakery-page')]);
  assert.deepEqual(later.go(id), { ok: true });
  await until(() => J(id).tasks[0].status === 'done', 'ran');
  const file = (await listJobFiles(id)).find(f => f.name === 'procedures/bakery-page/SKILL.md');
  assert.equal(file?.text, draft, 'the crew may read the whole procedure after Go'); assert.equal(file?.role, 'input');
  assert.ok(jobThread(J(id)).some(e => e.kind === 'procedure' && /given to the crew/.test(e.title)));
  assert.equal(await deleteProcedure('bakery-page'), true);
  assert.deepEqual(listProcedures(), []);
  const none = later.start({ ask: 'Another job.', roles: crew(), settings }).jobId!;
  assert.equal(J(none).brief!.procedures, undefined, 'a deleted procedure is no longer offered');
  later.stop(none);
});

await provesAsync({ claim: 'v6875.gate9.roundtable_brief', id: 'v6875.gate9.roundtable_brief_starts_through_hubcommands_start', evidence: 'production-behavior', sourceRef: 'hubBrief.requestBriefJob / takeBriefJobRequest → hubCommands.start(ask, acceptance, open, files)' }, async () => {
  requestBriefJob({ name: 'Room → crew', ask: 'Build the timer page.', acceptance: ['It counts down from 5'], open: ['Grok dissented: use seconds, not minutes'], files: [{ name: 'DESIGN.md', text: '# Timer', bytes: 7 }] });
  const req = takeBriefJobRequest()!;
  assert.equal(takeBriefJobRequest(), null, 'taken once');
  const eng = engine([PLAN()]);
  const cmd = hubCommands(eng.deps);
  const id = cmd.start({ ...req, filesFrom: 'roundtable', roles: crew(), settings }).jobId!;
  assert.deepEqual(J(id).brief!.open, ['Grok dissented: use seconds, not minutes']);
  assert.match(J(id).goal, /Open questions the Roundtable left for the Lead[^\n]*\n- Grok dissented: use seconds, not minutes/);
  assert.equal(J(id).attachments![0].from, 'roundtable');
  await planned(id);
  assert.match(eng.seen.plan[0], /Grok dissented: use seconds, not minutes/, 'the Lead gets the open questions');
  cmd.stop(id);
});

finishEvidenceSuite('v6.8.7.5 Gate 9 · files on a job, second opinion, saved procedures, a Roundtable brief · $0');
