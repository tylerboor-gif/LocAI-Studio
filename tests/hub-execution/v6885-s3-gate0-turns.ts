// v6.8.8.5 session 3, Gate 0.1 and 0.3: a report that says what remains is never "done", and the owner is told in words what each stop and each
// Continue does. Cause (Ty's Mac, 12-03, job_mx7mlc44_6mv6 "Integrate gemini-4-neon"): two writer tasks each made 15 of their 16 calls (the seat is told to
// stop short and say what is left), ended with a "REMAINING:" list of six and of five items, were judged DONE (the turn had not spent its last call), and
// the unfinished change was minted and pushed. Unit level, $0: no provider, no network, no clock (Date.now is only read through a grant that ended in 1970).
// Covers hubJobLimits.judgeTurn / reportsRemaining / taskInputChars, hubStops.stopOf / remainingOf / RENEW_GRANT_CHOICE, hub.reopenReportedRemaining and
// the load of a saved job, hubShell.primaryAction, hubCommands.resolveStop('continue'), hubBuild.recoverBuild's offer. The two real reports are in the
// fixture tests/hub-execution/fixtures/v6885-s3-neon-export-shape.json (the rehearsal case in v6885-gate-l-rehearsal.ts replays them through the engine).
// It FAILS on f9e61e91 (before Gate 0.1): judgeTurn answered done at 15 of 16 calls, and the stop text carried no report.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { ensureJobsLoaded, setJobs, getJobs, newJob, deriveJobPhase, reopenReportedRemaining, __reloadJobsForTests, type HubJob, type HubTask } from '../../src/utils/hub';
import { jobLimits, LIMIT_CHOICES, TurnBudget, judgeTurn, reportsRemaining, taskInputChars, turnEndWords, AVERAGE_TOOL_RESULT_CHARS } from '../../src/utils/hubJobLimits';
import { stopOf, remainingOf, RENEW_GRANT_CHOICE } from '../../src/utils/hubStops';
import { jobActions } from '../../src/utils/hubJobActions';
import { primaryAction, type PrimaryContext } from '../../src/utils/hubShell';
import { hubCommands } from '../../src/utils/hubCommands';
import { stopJob } from '../../src/utils/hub';
import { INDEX_KEY, recordKey, resetJobStoreForTests } from '../../src/utils/hubJobStore';
import { idbPutStrict } from '../../src/utils/idb';
import { newDefaultPosture } from '../../src/utils/spendPosture';
import { role } from '../support/fixtures';
import { proves, provesAsync, finishEvidenceSuite } from '../support/evidence';

await ensureJobsLoaded(); setJobs([]);
const claim = undefined as never;
const ID = (s: string) => `v6885.s3g0.${s}`;
const SHAPE = JSON.parse(readFileSync(resolve('tests/hub-execution/fixtures/v6885-s3-neon-export-shape.json'), 'utf8')) as { tasks: Array<{ title: string; report: string; calls: unknown[] }> };
const REPORT1 = SHAPE.tasks[0].report, REPORT2 = SHAPE.tasks[1].report;

const task = (id: string, over: Partial<HubTask> = {}): HubTask => ({ id, title: id, detail: 'Do it.', roleId: 'w', status: 'todo', dependsOn: [], createdBy: 'lead', order: 0, spendUsd: 0, ...over });
function job(name: string, over: Partial<HubJob> = {}): HubJob {
  const j = newJob(name, '', 'Make a small change.', { output: 'job', maxParallel: 1, reviewPolicy: 'final-output', jobCeilingUsd: 2, spendPosture: newDefaultPosture(2) } as never);
  j.roles = [role('lead', 'kimi', 'kimi-k3', { kind: 'lead', name: 'Lead' }), role('w', 'kimi', 'kimi-k2.6', { name: 'Writer' })];
  return { ...j, ...over };
}
const ctx = (j: HubJob, over: Partial<PrimaryContext> = {}): PrimaryContext => ({ running: false, planning: false, phase: deriveJobPhase(j), review: null, hasResult: false, resultOpen: false, ...over });
const budgetOf = (calls: number, perTurn = 16) => { const b = new TurnBudget(perTurn, 1, 4); for (let i = 0; i < calls; i++) b.record('workspace_read', `f${i}.ts`, `result ${i}`); return b; };
const held = (kind: string, reason: string, over: Partial<HubTask> = {}) => task('A', { title: 'Add exact Neon contract controls and pricing', holdpoint: { kind, reason, at: 1 } as never, ...over });
const ciLane = (j: HubJob, grantEnds?: number): HubJob => ({ ...j, codeJob: { lane: 'ci-verified' } as never,
  ...(grantEnds == null ? {} : { build: { grant: { branch: 'locai/job-x', expiresAt: grantEnds }, receipts: [{ publication: 'pushed' }] } as never }) });
const TURN_CARRY = { turns: 1, why: 'remaining' as const, notes: [REPORT1], calls: ['workspace_read a.ts (10 characters)'], results: '' };

proves({ claim, id: ID('the_real_reports_have_six_and_five_remaining_items'), evidence: 'production-behavior', sourceRef: 'fixture v6885-s3-neon-export-shape.json (job_mx7mlc44_6mv6)' }, () => {
  assert.equal(SHAPE.tasks.length, 2); assert.deepEqual(SHAPE.tasks.map(t => t.calls.length), [15, 15], 'each writer task made 15 calls');
  assert.equal(jobLimits(job('a')).toolCallsPerTurn, 16, 'of a budget of 16');
  const items1 = REPORT1.slice(REPORT1.indexOf('REMAINING:')).match(/\(\d\) /g) ?? [];
  const items2 = REPORT2.slice(REPORT2.indexOf('REMAINING:')).split('\n').filter(l => /^- /.test(l));
  assert.equal(items1.length, 6, 'task 1: six items'); assert.equal(items2.length, 5, 'task 2: five items');
});

proves({ claim, id: ID('a_report_with_remaining_at_15_of_16_calls_is_not_done'), evidence: 'production-behavior', sourceRef: 'hubJobLimits.judgeTurn (reached = remaining)' }, () => {
  const b = budgetOf(15); assert.equal(b.spent, false, 'the turn did not spend its last call');
  for (const [i, report] of [REPORT1, REPORT2].entries()) {
    const r = judgeTurn({ text: report, budget: b });
    assert.equal(r.done, false, `the real report of task ${i + 1} (REMAINING) at 15 of 16 calls is not done`);
    if (r.done) continue;
    assert.equal(r.carry.why, 'remaining'); assert.equal(r.carry.turns, 1); assert.deepEqual(r.carry.notes, [report.trim()], 'the report is the note the next turn continues from');
    assert.equal(r.carry.calls.length, 15, 'its 15 calls are kept');
  }
  assert.match(turnEndWords('remaining'), /REMAINING/);
  /* the controls: the same turn with a report that names nothing left is done; a spent budget with a usable report and no REMAINING is done; a spent budget WITH one is not */
  const finished = REPORT1.slice(0, REPORT1.indexOf('REMAINING:')).trim();
  assert.deepEqual(judgeTurn({ text: finished, budget: b }), { done: true });
  assert.deepEqual(judgeTurn({ text: finished, budget: budgetOf(16) }), { done: true });
  const spent = judgeTurn({ text: REPORT1, budget: budgetOf(16) }); assert.equal(spent.done, false); if (!spent.done) assert.equal(spent.carry.why, 'tool-calls', 'a spent budget keeps its own reason');
  /* a turn that has a prior carry adds this report to its notes */
  const second = judgeTurn({ text: REPORT2, budget: budgetOf(0), prior: { ...TURN_CARRY, calls: [] } }); assert.equal(second.done, false); if (!second.done) assert.deepEqual([second.carry.turns, second.carry.notes.length], [2, 2]);
});

proves({ claim, id: ID('remaining_in_markdown_forms_counts_and_the_word_inside_a_sentence_does_not'), evidence: 'production-behavior', sourceRef: 'hubJobLimits.REMAINING, reportsRemaining, hubStops.remainingOf' }, () => {
  const body = 'I changed the contract and the capability rules in three small patches and nothing else was touched in this turn.';
  for (const line of ['REMAINING: the price row', '**REMAINING:** the price row', '**REMAINING**: the price row', '__REMAINING:__ the price row', '- REMAINING: the price row', '* REMAINING: the price row', '## REMAINING: the price row', '> REMAINING: the price row', '   remaining: the price row']) {
    assert.equal(reportsRemaining(`${body}\n\n${line}`), true, `"${line}" is a REMAINING line`);
    const r = judgeTurn({ text: `${body}\n\n${line}`, budget: budgetOf(15) }); assert.equal(r.done, false, `"${line}" at 15 of 16 calls is not done`);
    assert.match(remainingOf(`${body}\n\n${line}`), /the price row$/, `remainingOf quotes from "${line}"`);
  }
  for (const line of ['Nothing remaining: the work is complete.', 'There is nothing REMAINING: all done.', 'The remaining work is small.', 'Remaining budget: 3 calls.', 'REMAININGS: x']) {
    assert.equal(reportsRemaining(`${body}\n\n${line}`), false, `"${line}" is not a REMAINING line`);
    assert.deepEqual(judgeTurn({ text: `${body}\n\n${line}`, budget: budgetOf(15) }), { done: true }, `"${line}" at 15 of 16 calls is done`);
    assert.equal(remainingOf(`${body}\n\n${line}`), '');
  }
});

proves({ claim, id: ID('task_input_chars_returns_the_fresh_characters_of_each_turn'), evidence: 'production-behavior', sourceRef: 'hubJobLimits.taskInputChars (freshChars)' }, () => {
  const g = AVERAGE_TOOL_RESULT_CHARS, p = 10_000;
  const one = taskInputChars({ promptChars: p, calls: 16, perTurn: 16 });
  assert.equal(one.freshChars, p + 16 * g, 'one turn: its last context, once'); assert.ok(one.freshChars < one.inputChars, 'the rest is the re-sent context');
  const two = taskInputChars({ promptChars: p, calls: 20, perTurn: 16 });
  assert.deepEqual([two.turns, two.freshChars], [2, (p + 16 * g) + (p + 4_000 + 4 * g)], 'two turns: the second starts from the notes (4,000) and has 4 calls');
});

proves({ claim, id: ID('the_turns_stop_quotes_the_report_and_says_how_many_more_turns'), evidence: 'production-behavior', sourceRef: 'hubStops.stopOf (turns per task), remainingOf' }, () => {
  const j = job('a'), l = jobLimits(j);
  assert.equal(l.turnsPerTask, 4); assert.deepEqual([...LIMIT_CHOICES.turnsPerTask], [2, 4, 6, 8]);
  const stop = stopOf(j, held('waiting-owner', 'Turns per task reached: 4 turns (15 tool calls) and the task is not finished.', { turnCarry: { ...TURN_CARRY, turns: 4 } }))!;
  assert.ok(stop.text.includes('Its last report says what is left: REMAINING: (1) Read `src/utils/exactPricing.ts`'), `the stop carries the REMAINING section: ${stop.text}`);
  assert.ok(stop.text.includes('(2) Read `src/data/priceChangeLog.ts`') && stop.text.endsWith('…'), 'the section is held to 600 characters, cut with an ellipsis');
  /* session 4 (Gate 0.2): the seat has written nothing yet (no edited turn), so no "Accept what is written"; more turns stays first, and the Lead can re-split it */
  assert.deepEqual(stop.choices.map(c => c.id), ['more-turns', 'resplit', 'stop-job']);
  assert.equal(stop.choices[0].label, 'Give it 2 more turns', 'from 4 to 6 is 2 more'); assert.equal(stop.choices[0].value, 6, 'the limit it sets is still the absolute 6');
  const at2 = stopOf({ ...j, settings: { ...j.settings, limits: { turnsPerTask: 2 } } as never }, held('waiting-owner', 'Turns per task reached', { turnCarry: { ...TURN_CARRY, turns: 2 } }))!;
  assert.deepEqual([at2.choices[0].label, at2.choices[0].value], ['Give it 2 more turns', 4], 'from 2 to 4 is 2 more');
  const lastNote = (r: string) => stopOf(j, held('waiting-owner', 'Turns per task reached', { turnCarry: { ...TURN_CARRY, turns: 4, notes: ['An early note.', r] } }))!.text;
  assert.ok(lastNote(REPORT2).includes('REMAINING: - Write `tests/provider-wire/v6886-gemini-neon.ts`'), 'the LAST note is the one quoted');
  assert.ok(!lastNote(REPORT2).includes('An early note'));
  assert.doesNotMatch(stopOf(j, held('waiting-owner', 'Turns per task reached', { turnCarry: { ...TURN_CARRY, turns: 4, notes: ['I read three files.'] } }))!.text, /what is left/, 'no REMAINING, no quote');
  const long = remainingOf(`Report.\nREMAINING: ${'x'.repeat(2000)}`); assert.equal(long.length, 600); assert.ok(long.endsWith('…'), 'held to 600 characters');
  assert.equal(remainingOf('No list here.'), '');
});

proves({ claim, id: ID('a_paused_safely_stop_says_what_continue_does'), evidence: 'production-behavior', sourceRef: 'hubStops.stopOf (paused-safely)' }, () => {
  const j = job('a');
  const written = held('paused-safely', 'LocAI was closed or reloaded while this task ran', { outputCheckpoint: { files: [] } as never, result: 'Done: the contract is patched.' });
  const box = stopOf(j, written)!; assert.match(box.text, /Its writing was finished and kept\. Continue checks it again with no model turn\.$/); assert.doesNotMatch(box.text, /pushed twice/);
  const ci = stopOf(ciLane(j), written)!; assert.match(ci.text, /the CI run for the commit already pushed is read, and nothing is pushed twice\./);
  assert.deepEqual(ci.choices.map(c => c.id), ['continue', 'stop-job']); assert.match(ci.choices[0].hint, /nothing is pushed twice/);
  const carry = stopOf(j, held('paused-safely', 'Its last report ended with REMAINING', { turnCarry: { ...TURN_CARRY, turns: 1 } }))!;
  assert.match(carry.text, /Continue gives "Add exact Neon contract controls and pricing" turn 2 of 4, from its notes\./);
  const late = stopOf(j, held('paused-safely', 'x', { turnCarry: { ...TURN_CARRY, turns: 5 } }))!; assert.match(late.text, /turn 6 of 6/, 'never "turn 6 of 4"');
  assert.match(stopOf(j, held('paused-safely', 'paused'))!.text, /What it did is kept\. Continue runs it again from there\./, 'a plain pause keeps its old words');
});

proves({ claim, id: ID('a_stop_on_a_job_whose_grant_ended_offers_renew_and_stop'), evidence: 'production-behavior', sourceRef: 'hubStops.stopOf (publishingEnded), RENEW_GRANT_CHOICE' }, () => {
  const ended = ciLane(job('a'), 1);
  for (const h of [held('paused-safely', 'LocAI was closed'), held('waiting-owner', 'asks; checkpoint retained.'), held('waiting-owner', 'Turns per task reached', { turnCarry: { ...TURN_CARRY, turns: 4 } })]) {
    const s = stopOf(ended, h)!;
    assert.deepEqual(s.choices.map(c => c.id), ['renew-grant', 'stop-job'], `${h.holdpoint!.kind}: renew the grant or stop the job`);
    assert.deepEqual(s.choices[0], RENEW_GRANT_CHOICE); assert.match(s.text, /Its publishing grant ended at .*Renew it/);
  }
  const live = stopOf(ciLane(job('a'), Number.MAX_SAFE_INTEGER), held('paused-safely', 'x'))!; assert.deepEqual(live.choices.map(c => c.id), ['continue', 'stop-job'], 'a live grant offers no renewal');
  assert.deepEqual(stopOf({ ...ended, codeJob: undefined }, held('paused-safely', 'x'))!.choices.map(c => c.id), ['continue', 'stop-job'], 'a job off the CI lane has no grant to renew');
});

proves({ claim, id: ID('reopen_reported_remaining_holds_a_task_whose_report_names_what_is_left'), evidence: 'production-behavior', sourceRef: 'hub.reopenReportedRemaining' }, () => {
  /* the saved job as the export has it: two writer tasks "done" with a REMAINING report, a third in "doing" */
  const approved = { status: 'stopped' as const, consentAt: 1, finalReview: undefined };
  const done1 = task('T1', { status: 'done', result: REPORT1, turnsUsed: 1, outputCheckpoint: { files: [] } as never, finishedAt: 5 } as never);
  const done2 = task('T2', { status: 'done', result: REPORT2, outputCheckpoint: { files: [] } as never });
  const finished = task('T0', { status: 'done', result: 'Done: the map is written. Every fact is traced to its registry and the checklist is complete.' });
  const out = reopenReportedRemaining(approved, [finished, done1, done2]);
  assert.equal(out[0], finished, 'a task with no REMAINING is the same object');
  for (const [i, rep] of [[1, REPORT1], [2, REPORT2]] as const) {
    const t = out[i];
    assert.equal(t.status, 'todo'); assert.equal(t.outputCheckpoint, undefined, 'no output to replay: the unfinished change is not checked as if done');
    assert.equal(t.turnCarry?.why, 'remaining'); assert.deepEqual(t.turnCarry?.notes, [rep.trim()]); assert.equal(t.turnCarry?.turns, 1);
    assert.equal(t.holdpoint?.kind, 'paused-safely'); assert.match(t.holdpoint!.reason, /REMAINING/);
  }
  assert.equal(reopenReportedRemaining(approved, [task('T3', { status: 'todo', result: REPORT1 })])[0].status, 'todo', 'a todo task with such a result is held too');
  assert.equal(reopenReportedRemaining(approved, [task('T3', { status: 'todo', result: REPORT1 })])[0].holdpoint?.kind, 'paused-safely');
  /* what it leaves alone */
  const tasks = [done1]; assert.equal(reopenReportedRemaining({ ...approved, consentAt: undefined }, tasks), tasks, 'a job not approved');
  assert.equal(reopenReportedRemaining({ ...approved, status: 'done' }, tasks), tasks, 'a finished job');
  assert.equal(reopenReportedRemaining({ ...approved, finalReview: {} as never }, tasks), tasks, 'a job already in its final review');
  const carried = [task('T4', { status: 'done', result: REPORT1, turnCarry: TURN_CARRY })]; assert.equal(reopenReportedRemaining(approved, carried)[0], carried[0], 'a task already continuing from its notes');
  const noRole = [task('T5', { status: 'done', result: REPORT1, roleId: undefined as never })]; assert.equal(reopenReportedRemaining(approved, noRole)[0], noRole[0], 'a task no seat ran (a check)');
  const turns3 = reopenReportedRemaining(approved, [task('T6', { status: 'done', result: REPORT1, turnsUsed: 3 } as never)])[0]; assert.equal(turns3.turnCarry?.turns, 3, 'the turns it used are kept');
});

await provesAsync({ claim, id: ID('loading_a_saved_job_reopens_reported_remaining_and_holds_a_task_left_doing'), evidence: 'production-behavior', sourceRef: 'hub.ensureJobsLoaded (reopenReportedRemaining, doing → paused-safely)' }, async () => {
  const saved = job('Integrate gemini-4-neon', { status: 'running', consentAt: 1796306975191, tasks: [
    task('T0', { status: 'done', result: 'Done: the map is written. Every fact is traced to its registry and the checklist is complete.' }),
    task('T1', { status: 'done', result: REPORT1, dependsOn: ['T0'], outputCheckpoint: { files: [] } as never }),
    task('T2', { status: 'doing', dependsOn: ['T1'] }),
  ] });
  await idbPutStrict(recordKey(saved.id), JSON.stringify(saved)); await idbPutStrict(INDEX_KEY, JSON.stringify({ v: 1, ids: [saved.id] }));
  resetJobStoreForTests(); await __reloadJobsForTests();
  const j = getJobs().find(x => x.id === saved.id)!; assert.ok(j, 'the saved job loaded');
  assert.equal(j.status, 'stopped', 'a running job loads stopped');
  assert.equal(j.tasks[0].status, 'done');
  assert.deepEqual([j.tasks[1].status, j.tasks[1].turnCarry?.why, j.tasks[1].holdpoint?.kind, j.tasks[1].outputCheckpoint], ['todo', 'remaining', 'paused-safely', undefined], 'the reported-remaining task is reopened');
  assert.deepEqual([j.tasks[2].status, j.tasks[2].holdpoint?.kind], ['todo', 'paused-safely'], 'a task left doing is held, with a reason');
  assert.match(j.tasks[2].holdpoint!.reason, /closed or reloaded/);
  const p = primaryAction(j, jobActions(j, {}), ctx(j)); assert.equal(p?.kind, 'resolve-stop', 'the job offers Continue in words, not "Plan"');
  setJobs([]);
});

proves({ claim, id: ID('an_approved_job_never_offers_plan_and_a_grant_that_ended_offers_renew'), evidence: 'production-behavior', sourceRef: 'hubShell.primaryAction' }, () => {
  const kind = (j: HubJob, c: Partial<PrimaryContext> = {}) => primaryAction(j, jobActions(j, {}), ctx(j, c));
  const nothing = job('a', { status: 'stopped', consentAt: 1, tasks: [task('A', { status: 'done', result: 'Done.' }), task('B', { status: 'blocked' })] });
  const p = kind(nothing); assert.notEqual(p?.kind, 'plan', 'an approved job with nothing to run is never "Plan" (a new paid plan)');
  assert.equal(p?.kind, 'run-blocked'); assert.equal(p?.enabled, false); assert.ok(p?.reason, 'and it says why');
  assert.equal(kind(job('b', { status: 'draft', tasks: [] }))?.kind, 'plan', 'control: a job with no plan still plans');
  assert.equal(kind(job('c', { status: 'planned', tasks: [task('A')] }))?.kind, 'go', 'control: a plan not yet approved is approved with Go, as before');
  const ended = ciLane(job('d', { status: 'stopped', consentAt: 1, tasks: [task('A', { status: 'todo' })] }), 1);
  const r = kind(ended); assert.equal(r?.kind, 'renew-grant'); assert.equal(r?.enabled, true); assert.match(r?.reason ?? '', /Its publishing grant ended/);
  assert.equal(kind(ciLane(job('e', { status: 'stopped', consentAt: 1, tasks: [task('A', { status: 'todo' })] }), Number.MAX_SAFE_INTEGER))?.kind, 'run', 'a live grant runs');
  const asStop = kind(ciLane(job('f', { status: 'stopped', consentAt: 1, tasks: [held('paused-safely', 'x')] }), 1)); assert.equal(asStop?.kind, 'resolve-stop', 'a stop is answered first, and its choices include the renewal');
});

await provesAsync({ claim, id: ID('continue_releases_every_paused_safely_task_of_the_job'), evidence: 'production-behavior', sourceRef: 'hubCommands.resolveStop (continue)' }, async () => {
  const j = job('Two held', { status: 'stopped', consentAt: 1, tasks: [
    task('A', { status: 'todo', holdpoint: { kind: 'paused-safely', reason: 'LocAI was closed', at: 1 } as never }),
    task('B', { status: 'todo', dependsOn: ['A'], holdpoint: { kind: 'paused-safely', reason: 'Its last report ended with REMAINING', at: 1 } as never, turnCarry: TURN_CARRY }),
    task('C', { status: 'todo', dependsOn: ['B'], holdpoint: { kind: 'waiting-owner', reason: 'asks', at: 1 } as never }),
  ] });
  setJobs([j]);
  const commands = hubCommands({ runTurn: () => new Promise(() => {}), getConnections: () => [], onSpend: () => {} } as never);
  try { commands.resolveStop(j.id, 'A', 'continue'); } finally { stopJob(j.id); }
  const after = getJobs().find(x => x.id === j.id)!;
  assert.equal(after.tasks.find(t => t.id === 'A')?.holdpoint, undefined, 'the task the stop named is released');
  assert.equal(after.tasks.find(t => t.id === 'B')?.holdpoint, undefined, 'and the other paused-safely one, with it: one press, not one per task');
  assert.equal(after.tasks.find(t => t.id === 'B')?.turnCarry?.why, 'remaining', 'its notes are kept');
  assert.equal(after.tasks.find(t => t.id === 'C')?.holdpoint?.kind, 'waiting-owner', 'a task waiting on the owner for something else is not released');
  setJobs([]);
});

finishEvidenceSuite('v6885-s3-gate0-turns');
