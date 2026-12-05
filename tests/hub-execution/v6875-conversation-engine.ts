// v6.8.7.5 Gate 1 — the conversation engine, through the REAL scheduler and the real worker turn.
// A steer note reaches a mid-turn worker once and only once; a queued note opens the next turn; ask_owner pauses the
// task and resumes on the answer; Stop ends a wait; an unwatched job gives up after its stated wait; every command
// refuses with a reason when it should. $0 — scripted provider boundary, no network.
import { scriptedEngine, role, until } from '../support/fixtures';
import { strict as assert } from 'node:assert';
import {
  ensureJobsLoaded, setJobs, getJobs, newJob, runJob, approvePlanRevision, type HubJob, type HubTask, type JobSettings,
} from '../../src/utils/hub';
import { ensureProjectsLoaded, setProjects } from '../../src/utils/projectStore';
import { hubCommands } from '../../src/utils/hubCommands';
import { jobThread, waitingOnOwner, isMidTurn, NO_ANSWER_TEXT, ASK_OWNER_TOOL, askOwnerOffer } from '../../src/utils/hubThread';
import { getAttention } from '../../src/utils/attention';
import { proves, provesAsync, finishEvidenceSuite } from '../support/evidence';

await ensureJobsLoaded(); await ensureProjectsLoaded(); setProjects([]); setJobs([]);

type Tool = (name: string, args: Record<string, unknown>) => Promise<string>;
const task = (id: string, roleId: string, over: Partial<HubTask> = {}): HubTask => ({ id, title: id, detail: 'Write a short note.', roleId, status: 'todo', dependsOn: [], createdBy: 'lead', order: 0, spendUsd: 0, ...over });
function crewJob(name: string, tasks: HubTask[], settings: Partial<JobSettings> = {}): HubJob {
  const j = newJob(name, '', 'Two short notes.', { output: 'job', maxParallel: 1, jobCeilingUsd: 0, reviewPolicy: 'off', reviewGate: false, compactAtEnd: false, maxRepairs: 0, ...settings } as never);
  j.roles = [role('lead', 'kimi', 'kimi-k3', { kind: 'lead', name: 'Lead' }), role('writer', 'kimi', 'kimi-k2.6', { name: 'Writer' })];
  j.tasks = tasks;
  setJobs(prev => [...prev, j]);
  assert.equal(approvePlanRevision(j.id), true);
  return J(j.id);
}
const J = (id: string) => getJobs().find(j => j.id === id)!;
const gate = () => { let open!: () => void; const wait = new Promise<void>(r => { open = r; }); return { wait, open }; };
const STEER = 'Note from the owner, arrived while you work. It adds to your task and does not replace it unless it says so:';
const QUEUED = 'Note from the owner, sent before this turn. It adds to your task and does not replace it unless it says so:';
const count = (hay: string, needle: string) => hay.split(needle).length - 1;
const src = 'src/utils/hubThread.ts openHubTurn';

await provesAsync({ claim: 'v6875.hub.steer_reaches_worker_once', id: 'v6875.gate1.steer_once', evidence: 'production-behavior', sourceRef: `${src} withSteer ← hub.ts runHubWorkerTurn onFileTool` }, async () => {
  const job = crewJob('Steer', [task('First note', 'writer'), task('Second note', 'writer', { dependsOn: ['First note'], order: 1 })]);
  const inTurn = gate(), release = gate();
  const results: string[] = []; const users: string[] = [];
  const eng = scriptedEngine({ tasks: {
    'First note': async (tool: Tool, user: string) => { users.push(user); inTurn.open(); await release.wait; results.push(await tool('search_sources', { query: 'a' })); results.push(await tool('search_sources', { query: 'b' })); return 'first done'; },
    'Second note': async (tool: Tool, user: string) => { users.push(user); results.push(await tool('search_sources', { query: 'c' })); return 'second done'; },
  } });
  const cmd = hubCommands(eng.deps);
  const refused = await cmd.say(job.id, 'writer', 'Use British spelling.', 'steer');
  assert.equal(refused.ok, false); assert.match(refused.reason!, /not working right now/);
  const run = runJob(eng.deps, job.id);
  await inTurn.wait;
  assert.equal(isMidTurn(job.id, 'writer'), true);
  assert.deepEqual(await cmd.say(job.id, 'writer', 'Use British spelling.', 'steer'), { ok: true });
  assert.equal(J(job.id).thread![0].state, 'steering');
  release.open(); await run;
  assert.equal(results.length, 3);
  assert.ok(results[0].endsWith(`${STEER} Use British spelling.`), 'the note rides the first tool result after it was sent');
  assert.equal(count(results.join('\n') + users.join('\n'), 'Use British spelling.'), 1, 'once and only once, across later tool results and the next turn');
  const note = J(job.id).thread![0];
  assert.deepEqual([note.state, note.deliveredIn, note.deliveredTaskId], ['delivered', 'tool-result', 'First note']);
  assert.equal(isMidTurn(job.id, 'writer'), false);
});

await provesAsync({ claim: 'v6875.hub.steer_reaches_worker_once', id: 'v6875.gate1.steer_without_tool_call_queues', evidence: 'production-behavior', sourceRef: `${src} close` }, async () => {
  const job = crewJob('Steer, no tool call', [task('First note', 'writer'), task('Second note', 'writer', { dependsOn: ['First note'], order: 1 })]);
  const inTurn = gate(), release = gate(); const users: string[] = [];
  const eng = scriptedEngine({ tasks: {
    'First note': async (_t: Tool, user: string) => { users.push(user); inTurn.open(); await release.wait; return 'first done'; },
    'Second note': async (_t: Tool, user: string) => { users.push(user); return 'second done'; },
  } });
  const cmd = hubCommands(eng.deps);
  const run = runJob(eng.deps, job.id);
  await inTurn.wait;
  assert.equal((await cmd.say(job.id, 'writer', 'Keep it under 50 words.', 'steer')).ok, true);
  release.open(); await run;
  assert.equal(count(users[0], 'Keep it under 50 words.'), 0);
  assert.ok(users[1].includes(`${QUEUED} Keep it under 50 words.`), 'the turn ended before a tool call, so the note opened the next turn');
  assert.equal(J(job.id).thread![0].deliveredIn, 'turn-start');
});

await provesAsync({ claim: 'v6875.hub.queued_note_next_turn', id: 'v6875.gate1.queue_next_turn', evidence: 'production-behavior', sourceRef: `${src} prefix` }, async () => {
  const job = crewJob('Queue', [task('First note', 'writer'), task('Second note', 'writer', { dependsOn: ['First note'], order: 1 })], { reviewPolicy: 'final', reviewGate: false } as never);
  const users: string[] = [];
  const eng = scriptedEngine({ tasks: {
    'First note': (_t: Tool, user: string) => { users.push(user); return 'first done'; },
    'Second note': (_t: Tool, user: string) => { users.push(user); return 'second done'; },
  } });
  const cmd = hubCommands(eng.deps);
  assert.deepEqual(await cmd.say(job.id, 'writer', 'Sign each note “W”.', 'queue'), { ok: true });
  assert.deepEqual(await cmd.say(job.id, 'lead', 'Be strict about length.', 'queue'), { ok: true });
  assert.equal(J(job.id).thread!.every(m => m.state === 'queued'), true);
  await runJob(eng.deps, job.id);
  assert.ok(users[0].includes(`${QUEUED} Sign each note “W”.`), 'arrives at the start of the member\'s next turn');
  assert.equal(count(users.join('\n'), 'Sign each note'), 1, 'and only that turn');
  assert.equal(count(users.join('\n'), 'Be strict about length.'), 0, 'a note to the Lead is not handed to the Writer');
  const review = eng.calls.find(c => c.kind === 'review');
  assert.ok(review, 'the Lead\'s closing review turn ran');
  assert.ok(String(review!.args.messages[0].content).includes(`${QUEUED} Be strict about length.`), 'the Lead gets its note at its next review turn');
  assert.equal(J(job.id).thread!.every(m => m.state === 'delivered'), true);
});

await provesAsync({ claim: 'v6875.hub.queued_note_next_turn', id: 'v6875.gate1.failed_turn_requeues', evidence: 'production-behavior', sourceRef: `${src} close(false)` }, async () => {
  const job = crewJob('Queue, failed turn', [task('First note', 'writer')]);
  const eng = scriptedEngine({ tasks: { 'First note': () => { throw new Error('model not found: fixture'); } } });
  await hubCommands(eng.deps).say(job.id, 'writer', 'Mention the date.', 'queue');
  await runJob(eng.deps, job.id).catch(() => {});
  assert.equal(J(job.id).thread![0].state, 'queued', 'a turn that failed hands its queued note back for the next turn');
});

await provesAsync({ claim: 'v6875.hub.question_pauses_and_resumes', id: 'v6875.gate1.ask_owner', evidence: 'production-behavior', sourceRef: `${src} askOwner + answerQuestion` }, async () => {
  const job = crewJob('Question', [task('First note', 'writer')]);
  const answers: string[] = [];
  const eng = scriptedEngine({ tasks: { 'First note': async (tool: Tool) => {
    answers.push(await tool(ASK_OWNER_TOOL, { question: 'Blue or green?' }));
    answers.push(await tool(ASK_OWNER_TOOL, { question: 'Serif or sans?' }));
    answers.push(await tool(ASK_OWNER_TOOL, { question: 'A third thing?' }));
    return 'done, in green';
  } } });
  const cmd = hubCommands(eng.deps);
  const run = runJob(eng.deps, job.id);
  await until(() => waitingOnOwner(J(job.id)).any, 'the question to arrive');
  const turnArgs = eng.calls.find(c => c.kind === 'task')!.args;
  assert.ok(turnArgs.fileTools!.some(t => t.name === ASK_OWNER_TOOL), 'ask_owner is offered to a task worker');
  assert.equal(turnArgs.maxToolRounds, 18, 'tool rounds are set explicitly: the Hub counts 16 calls a turn, the engine bound is calls + 2 (Gate L)');
  const waiting = waitingOnOwner(J(job.id));
  assert.deepEqual([waiting.roleIds, waiting.taskIds, waiting.questions[0].text], [['writer'], ['First note'], 'Blue or green?']);
  const held = J(job.id).tasks[0];
  assert.deepEqual([held.status, held.holdpoint?.kind], ['doing', 'waiting-owner']);
  assert.match(held.holdpoint!.reason, /Writer asks: Blue or green\?/);
  assert.ok(getAttention().some(a => a.space === 'hub' && a.reason === 'question'), 'Hub attention is raised');
  assert.equal(answers.length, 0, 'the task is paused: nothing came back yet');
  assert.equal(cmd.state(job.id).waiting.any, true);
  assert.match(cmd.answer(job.id, waiting.questions[0].id, '  ').reason!, /Type an answer/);
  assert.deepEqual(cmd.answer(job.id, waiting.questions[0].id, 'Green.'), { ok: true });
  assert.match(cmd.answer(job.id, waiting.questions[0].id, 'Blue.').reason!, /already answered/);
  await until(() => waitingOnOwner(J(job.id)).questions[0]?.text === 'Serif or sans?', 'the second question');
  assert.equal(getAttention().some(a => a.reason === 'question'), true);
  cmd.answer(job.id, waitingOnOwner(J(job.id)).questions[0].id, 'Sans.');
  await run;
  assert.deepEqual(answers.slice(0, 2), ['The owner answered: Green.', 'The owner answered: Sans.']);
  assert.match(answers[2], /^Refused: you have already asked the owner 2 questions/, 'at most two questions per task');
  const done = J(job.id).tasks[0];
  assert.deepEqual([done.status, done.holdpoint], ['done', undefined]);
  assert.equal(getAttention().some(a => a.reason === 'question'), false, 'attention settles with the last open question');
  const kinds = jobThread(J(job.id), { roleId: 'writer' }).map(e => e.kind);
  assert.deepEqual(kinds.filter(k => k === 'question' || k === 'answer'), ['question', 'answer', 'question', 'answer']);
  assert.match(cmd.answer(job.id, 'q_missing', 'x').reason!, /not on this job/);
});

await provesAsync({ claim: 'v6875.hub.stop_ends_owner_wait', id: 'v6875.gate1.stop_ends_wait', evidence: 'production-behavior', sourceRef: `${src} askOwner abort ← hubCommands.stop → stopJobByOwner` }, async () => {
  const job = crewJob('Stop a wait', [task('First note', 'writer')]);
  let returned = false;
  const eng = scriptedEngine({ tasks: { 'First note': async (tool: Tool) => { await tool(ASK_OWNER_TOOL, { question: 'Which one?' }); returned = true; return 'done'; } } });
  const cmd = hubCommands(eng.deps);
  const run = runJob(eng.deps, job.id);
  await until(() => waitingOnOwner(J(job.id)).any, 'the question');
  const qid = waitingOnOwner(J(job.id)).questions[0].id;
  assert.deepEqual(cmd.stop(job.id), { ok: true });
  await run.catch(() => {});
  const after = J(job.id);
  assert.equal(returned, false, 'the wait ended without an answer being invented');
  assert.deepEqual([after.status, !!after.ownerStoppedAt, after.tasks[0].status, after.tasks[0].holdpoint], ['stopped', true, 'todo', undefined]);
  assert.equal(after.thread!.find(m => m.id === qid)!.status, 'stopped');
  assert.equal(waitingOnOwner(after).any, false);
  assert.equal(getAttention().some(a => a.reason === 'question'), false);
  assert.match(cmd.answer(job.id, qid, 'late').reason!, /closed when the job stopped/);
});

await provesAsync({ claim: 'v6875.hub.question_pauses_and_resumes', id: 'v6875.gate1.unwatched_gives_up', evidence: 'production-behavior', sourceRef: `${src} askOwner wait` }, async () => {
  const job = crewJob('Nobody watching', [task('First note', 'writer')], { ownerAway: true, askOwnerWaitMinutes: 0.001 });
  let result = '';
  const eng = scriptedEngine({ tasks: { 'First note': async (tool: Tool) => { result = await tool(ASK_OWNER_TOOL, { question: 'Which one?' }); return 'done, assumed blue'; } } });
  await runJob(eng.deps, job.id);
  assert.equal(result, NO_ANSWER_TEXT);
  assert.equal(result, 'No answer. Proceed on your best reading and say what you assumed.');
  assert.deepEqual([J(job.id).thread![0].status, J(job.id).tasks[0].status, J(job.id).tasks[0].holdpoint], ['no-answer', 'done', undefined]);
  assert.deepEqual(askOwnerOffer({ worker: true, hostedShell: true }).offered, false, 'not offered to hosted-shell workers');
  assert.match(askOwnerOffer({ worker: true, hostedShell: true }).reason!, /hosted-shell workers: they run remotely/);
});

await provesAsync({ claim: 'v6875.hub.ask_side_turn', id: 'v6875.gate1.ask_now', evidence: 'production-behavior', sourceRef: 'src/utils/hubCommands.ts say(ask) → runHubWorkerTurn' }, async () => {
  const job = crewJob('Ask', [task('First note', 'writer')]);
  const inTurn = gate(), release = gate();
  const eng = scriptedEngine({ tasks: { 'First note': async () => { inTurn.open(); await release.wait; return 'I wrote it in the present tense.'; } } });
  const cmd = hubCommands(eng.deps);
  const run = runJob(eng.deps, job.id);
  await inTurn.wait;
  assert.match((await cmd.say(job.id, 'writer', 'Why?', 'ask')).reason!, /mid-turn/);
  release.open(); await run;
  const est = cmd.askEstimate(job.id, 'writer', 'Why the present tense?');
  assert.equal(est.ok, true); assert.ok(est.usd! > 0); assert.match(est.label!, /^est \$/);
  const before = eng.calls.length;
  assert.deepEqual(await cmd.say(job.id, 'writer', 'Why the present tense?', 'ask'), { ok: true });
  const side = eng.calls[before].args;
  assert.equal(side.fileTools, undefined, 'no tools');
  assert.deepEqual(side.tools, {}, 'no hosted tools');
  const sent = String(side.messages[0].content);
  assert.ok(sent.includes('The owner asks: Why the present tense?') && sent.includes('I wrote it in the present tense.'), 'the last reply tail plus the question');
  const stored = J(job.id).thread!.slice(-2);
  assert.deepEqual(stored.map(m => m.kind), ['side-question', 'side-reply']);
  assert.equal(stored[1].replyTo, stored[0].id);
  assert.ok((J(job.id).spendByRole.writer ?? 0) > 0, 'the side turn is charged to the member');
  assert.equal(J(job.id).tasks[0].result, 'I wrote it in the present tense.', 'a side turn changes no task');
});

await provesAsync({ claim: 'v6875.hub.commands_refuse_with_reason', id: 'v6875.gate1.commands_refuse', evidence: 'production-behavior', sourceRef: 'src/utils/hubCommands.ts + hubJobActions.ts jobActions/sayAction' }, async () => {
  const eng = scriptedEngine({});
  const cmd = hubCommands(eng.deps);
  const refuses = (r: { ok: boolean; reason?: string }, pattern: RegExp) => { assert.equal(r.ok, false); assert.match(r.reason ?? '', pattern); };
  refuses(cmd.start({ goal: '  ' }), /Say what you want made/);
  const draft = cmd.start({ goal: 'A haiku about rain.' });
  assert.deepEqual([draft.ok, draft.planning, J(draft.jobId!).status], [true, false, 'draft']);
  refuses(cmd.go(draft.jobId!), /no plan to approve/);
  refuses(cmd.go('nope'), /no longer exists/);
  refuses(cmd.stop('nope'), /no longer exists/);
  refuses(cmd.reopen(draft.jobId!), /not stopped by you/);
  refuses(cmd.accept(draft.jobId!), /Nothing is waiting/);
  refuses(cmd.sendBack(draft.jobId!, ''), /Say what should change/);
  refuses(cmd.sendBack(draft.jobId!, 'Shorter.'), /Nothing is waiting/);
  refuses(await cmd.revise(draft.jobId!, ' '), /Describe what should change/);
  refuses(await cmd.say(draft.jobId!, 'ghost', 'hello', 'queue'), /not on this crew/);

  const job = crewJob('Refusals', [task('First note', 'writer')]);
  refuses(await cmd.say(job.id, 'writer', '   ', 'queue'), /Type a message/);
  refuses(await cmd.say(job.id, 'writer', 'hello', 'steer'), /Writer is not working right now/);
  setJobs(prev => prev.map(j => j.id === job.id ? { ...j, planStale: true } : j));
  refuses(cmd.go(job.id), /plan changed/);
  setJobs(prev => prev.map(j => j.id === job.id ? { ...j, planStale: false } : j));

  const inTurn = gate(), release = gate();
  const live = scriptedEngine({ tasks: { 'First note': async () => { inTurn.open(); await release.wait; return 'done'; } } });
  const liveCmd = hubCommands(live.deps);
  assert.deepEqual(liveCmd.go(job.id), { ok: true });
  await inTurn.wait;
  refuses(liveCmd.go(job.id), /already working/);
  refuses(await liveCmd.revise(job.id, 'Make it longer.'), /Stop the job before revising/);
  refuses(liveCmd.sendBack(job.id, 'Shorter.'), /Nothing is waiting/);
  assert.deepEqual(liveCmd.stop(job.id), { ok: true });
  release.open();
  await until(() => !liveCmd.state(job.id).actions.go.reason?.includes('already working'), 'the stopped run to unwind');
  refuses(liveCmd.stop(job.id), /already stopped/);
  refuses(liveCmd.go(job.id), /stopped by you/);
  refuses(await liveCmd.revise(job.id, 'Make it longer.'), /Reopen the owner-stopped job/);
  assert.deepEqual(liveCmd.reopen(job.id), { ok: true });
  refuses(liveCmd.go(job.id), /plan changed/);
});

proves({ claim: 'v6875.hub.thread_is_derived', id: 'v6875.gate1.job_thread', evidence: 'production-behavior', sourceRef: 'src/utils/hubThread.ts jobThread' }, () => {
  const j = newJob('Thread', '', 'Make a one-page site.', { output: 'job' } as never);
  j.createdAt = 1000;
  j.roles = [role('lead', 'kimi', 'kimi-k3', { kind: 'lead', name: 'Lead' }), role('writer', 'kimi', 'kimi-k2.6', { name: 'Writer' })];
  j.events = [{ at: 1100, type: 'plan.ready' }, { at: 1200, type: 'plan.approved' }];
  j.tasks = [task('Build page', 'writer', { status: 'done', startedAt: 1300, finishedAt: 1900, prompt: 'x'.repeat(40), result: 'Built index.html.',
    toolLog: [{ at: 1400, name: 'write_file', detail: 'name: index.html', ok: true }, { at: 1500, name: 'read_file', detail: 'name: missing.css', ok: false }],
    checkResults: [{ kind: 'file-exists', passed: true, detail: 'index.html exists', target: 'index.html' }, { kind: 'script', passed: false, detail: 'timed out', inconclusive: 'timeout' }] as never })];
  j.thread = [
    { id: 'm1', at: 1450, kind: 'note', roleId: 'writer', text: 'Dark theme please.', mode: 'steer', state: 'delivered' },
    { id: 'q1', at: 1600, kind: 'question', roleId: 'writer', taskId: 'Build page', text: 'One page or two?', status: 'answered' },
    { id: 'a1', at: 1700, kind: 'answer', roleId: 'writer', taskId: 'Build page', text: 'One.', replyTo: 'q1' },
  ];
  j.closingReview = { outcome: 'achieved', summary: 'Meets the brief.', defects: [], checks: [], at: 2000 };
  const before = JSON.stringify(j);
  const all = jobThread(j);
  assert.equal(JSON.stringify(j), before, 'pure: the job is not changed');
  assert.deepEqual(all.map(e => e.kind), ['brief', 'plan', 'approval', 'turn', 'note', 'question', 'answer', 'check', 'check', 'review']);
  assert.deepEqual(all.map(e => e.at), [...all.map(e => e.at)].sort((a, b) => a - b), 'one timeline, in order');
  const turn = all.find(e => e.kind === 'turn')!;
  assert.deepEqual(turn.chips, [{ label: 'write_file', detail: 'name: index.html', ok: true }, { label: 'read_file', detail: 'name: missing.css', ok: false }]);
  assert.deepEqual([turn.promptRef, turn.text, turn.status], [{ taskId: 'Build page', chars: 40 }, 'Built index.html.', 'done']);
  assert.deepEqual(all.filter(e => e.kind === 'check').map(e => e.status), ['pass', 'not-run']);
  assert.deepEqual(jobThread(j, { roleId: 'lead' }).map(e => e.kind), ['plan', 'review']);
  assert.deepEqual(jobThread(j, { taskId: 'Build page' }).map(e => e.kind), ['turn', 'question', 'answer', 'check', 'check']);
  assert.deepEqual(jobThread(null), []);
});

finishEvidenceSuite('v6.8.7.5 Gate 1 conversation engine');
