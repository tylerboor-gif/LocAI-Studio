// v6.8.8.5 session 4, Gate 0: a task whose REMAINING names other tasks' work, or a check the seat cannot run, is done; a task that goes round without
// changing a file stops for the owner, with ways on; the carry no longer grows with every turn; a spend check no longer bounds the input at four tokens a
// character, and raising the job's limit raises the seat's wallet too. Cause (Ty's Mac, 12-03, job_mx7mlc44_6mv6 "Integrate gemini-4-neon"): the Opus 5.5 writer
// of task 1 read the whole job's "It is done when" list, so its REMAINING named the lifecycle registry, the hub roster and the request-shape test (other
// tasks' work) and "nothing has been run, so type-checking is unproven"; every turn from 2 to 8 ended REMAINING, turns 6 to 8 changed no file, the stop at 8
// turns offered only "Stop the job", and the spend check refused "Estimated $2.1730; $1.7945 remains" (then $1.9452 under the seat's wallet) after Ty raised the
// job's limit to $5.38 and $7 (the seat's $5 wallet stayed).
// The real texts are in tests/hub-execution/fixtures/v6885-s4-neon-turn-reports.json (the reports of turns 1 to 3 and the tool log of turns 1 to 8 of that task).
// a. remainingItems / judgeTurn on the real reports   b. carryText on them (latest whole, earlier in short, under 40% of the old size)   c. judgeTurn idle counting
// d. stopOf at the turn limit and after "No progress"   e. the real engine (the rehearsal's seams, an Anthropic tool seat scripted from the export's tool log):
// case 1 the old-style seat stops after turn 7 with "No progress" and "Accept what is written" settles it; case 2 a seat that follows SCOPE_RULE is done at turn 6
// and its later notes reach a later task; case 3 the spend check at the export's state and one press on the job limit   f. handTaskOver / tryAutoFailover
// g. needsYou gives a stop its task.
// The new exports are read through namespaces, so this file builds and FAILS by assertion on the commit before this change (ba5f4a1b..bad3468c + the session 3 tip).
import '../support/setup';
import { strict as assert } from 'node:assert';
import { copyFileSync, existsSync, mkdirSync, readFileSync, rmSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fixtures } from '../support/publisherFixture';
import * as Hub from '../../src/utils/hub';
import * as Limits from '../../src/utils/hubJobLimits';
import * as Stops from '../../src/utils/hubStops';
import * as Shell from '../../src/utils/hubShell';
import * as Carry from '../../src/utils/hubCarry';
import { ensureProjectsLoaded, setProjects } from '../../src/utils/projectStore';
import { agreeSheet, loadSheetFacts, openSheet } from '../../src/utils/hubBuild';
import { briefLines, makeBrief } from '../../src/utils/hubBrief';
import { integrationJob } from '../../src/utils/modelIntake';
import { makeRunRoundtableSpeaker } from '../../src/utils/senders';
import { newDefaultPosture } from '../../src/utils/spendPosture';
import { connections, role, until } from '../support/fixtures';
import { repositoryJobRig, J, SETTINGS, greenWithIntegration } from '../support/repositoryJobRig';
import { proves, provesAsync as provesAsyncRaw, finishEvidenceSuite } from '../support/evidence';
console.warn = () => {};
const claim = undefined as never;
const ID = (s: string) => `v6885.s4g0.${s}`;
const provesAsync: typeof provesAsyncRaw = (async (meta: { id: string }, fn: () => Promise<unknown>) => {
  const t0 = Date.now();
  try { return await (provesAsyncRaw as any)(meta, fn); }
  finally { console.log(`TIMING v6885-s4-gate0 case ${meta.id.replace(/^v6885\.s4g0\./, '').slice(0, 70)}: ${Date.now() - t0} ms`); }
}) as never;
await Hub.ensureJobsLoaded(); await ensureProjectsLoaded(); setProjects([]); Hub.setJobs([]);

/* ── the real texts ──────────────────────────────────────────────────────────────────────────────────────────────────────────── */
type RealCall = { name: string; arg: string };
const REAL = JSON.parse(readFileSync(resolve('tests/hub-execution/fixtures/v6885-s4-neon-turn-reports.json'), 'utf8')) as { reports: string[]; toolLog: Record<string, RealCall[]> };
const [REPORT1, REPORT2, REPORT3] = REAL.reports;
/** The detail a call is listed under in "TOOL CALLS ALREADY MADE" (the engine's toolCallRecord: `key: value`). */
const argsOf = (c: RealCall): Record<string, unknown> =>
  c.name === 'workspace_search' ? { query: c.arg.replace(/^"|"$/g, '') } : c.name === 'read_file' ? { name: c.arg } : c.name === 'workspace_diff' || c.name === 'workspace_list' ? {} : { path: c.arg };
const detailOf = (a: Record<string, unknown>) => Object.entries(a).map(([k, v]) => `${k}: ${String(v).slice(0, 60)}`).join(' · ');
const REAL_TURN = (t: number): RealCall[] => REAL.toolLog[String(t)] ?? [];
const SENTENCE_B = 'Other tasks still have to add Neon to the lifecycle registry and hub roster, and add the request-shape test, before the completeness test can pass.';
const SENTENCE_C = /nothing has been run, so type-checking and the completeness test are unproven/.exec(REPORT3)![0];
const budgetOf = (calls: Array<{ name: string; detail?: string }>, perTurn = 16) => { const b = new Limits.TurnBudget(perTurn, 1, 4); calls.forEach((c, i) => b.record(c.name, c.detail ?? `path: f${i}.ts`, `result ${i}`)); return b; };
const budgetFromReal = (t: number) => { const b = new Limits.TurnBudget(16, 1, 8); REAL_TURN(t).forEach(c => b.record(c.name, detailOf(argsOf(c)), 'x'.repeat(3000))); return b; };
const reportOf = (...lines: string[]) => `${'I changed the Neon contract and the capability rules in small patches this turn, and read the files I name below.'}\n\n${lines.join('\n')}`;

/* ── a. remainingItems ──────────────────────────────────────────────────────────────────────────────────────────────────────── */
proves({ claim, id: ID('a_remaining_items_on_the_real_reports_split_the_tasks_own_from_other_tasks_and_unrunnable_checks'), evidence: 'production-behavior', sourceRef: 'hubJobLimits.remainingItems, reportsRemaining, judgeTurn (fixture v6885-s4-neon-turn-reports.json)' }, () => {
  assert.equal(typeof Limits.remainingItems, 'function', 'remainingItems is exported');
  const r1 = Limits.remainingItems(REPORT1), r2 = Limits.remainingItems(REPORT2);
  assert.equal(r1.mine.length, 5, `turn 1: items (1) to (5) are the task's own: ${JSON.stringify(r1.mine)}`);
  assert.equal(r1.later.length, 1, 'turn 1: item (6) is not');
  assert.match(r1.later[0], /belong to other tasks/, 'turn 1: item 6 is "…belong to other tasks…"');
  assert.match(r1.mine[0], /^Read `src\/utils\/exactPricing\.ts`/); assert.match(r1.mine[4], /^Check `exactModelContracts\.ts`/);
  assert.equal(r2.mine.length, 4, `turn 2: items (1) to (4) are the task's own: ${JSON.stringify(r2.mine)}`);
  assert.equal(r2.later.length, 1); assert.match(r2.later[0], /^Other tasks still have to add Neon to the lifecycle registry/, 'turn 2: item (5)');
  assert.match(r2.mine[0], /^Read `src\/utils\/pricingRegistry\.ts`/);
  /* turn 3's text is cut by the export before it; its "nothing has been run…" sentence, put under REMAINING, is a check the seat cannot run */
  const r3 = Limits.remainingItems(reportOf(`REMAINING: (1) Check \`exactModelContracts.ts\` for Carbon and Hydrogen names. (2) Neon is not fully wired in, and ${SENTENCE_C}.`));
  assert.equal(r3.mine.length, 1, `the check of a file is the task's own: ${JSON.stringify(r3)}`); assert.match(r3.later[0], /unproven/);
  assert.equal(Limits.reportsRemaining(REPORT1), true, 'REMAINING with its own items still keeps the task open'); assert.equal(Limits.reportsRemaining(REPORT2), true);
  /* a report whose REMAINING holds only later items is DONE, and the later items come back */
  const onlyLater = reportOf(`REMAINING: (1) ${SENTENCE_B} (2) Neon is not fully wired in, and ${SENTENCE_C}.`);
  const items = Limits.remainingItems(onlyLater); assert.equal(items.mine.length, 0); assert.equal(items.later.length, 2, JSON.stringify(items));
  assert.equal(Limits.reportsRemaining(onlyLater), false, 'nothing of its own is left');
  assert.deepEqual(Limits.judgeTurn({ text: onlyLater, budget: budgetOf(Array(15).fill({ name: 'workspace_read' })) }), { done: true }, 'so the turn is done, at 15 of 16 calls');
  assert.deepEqual(Limits.judgeTurn({ text: onlyLater, budget: budgetOf(Array(16).fill({ name: 'workspace_read' })) }), { done: true }, 'and when the turn spent its last call');
  /* the real report 2, with only its fifth item (the other task's) left, is done */
  const lastItem = REPORT2.slice(0, REPORT2.indexOf('REMAINING:')) + `REMAINING: (1) ${r2.later[0]}`;
  assert.deepEqual(Limits.judgeTurn({ text: lastItem, budget: budgetFromReal(2) }), { done: true });
  /* FOR LATER (what SCOPE_RULE tells the seat to write) is later, and a REMAINING line beside it still counts */
  const scoped = reportOf(`REMAINING: (1) Add the Neon rule to \`modelContract.ts\`.`, `FOR LATER: (1) ${SENTENCE_B}`, `(2) ${SENTENCE_C}.`);
  const sc = Limits.remainingItems(scoped); assert.equal(sc.mine.length, 1); assert.equal(sc.later.length, 2, JSON.stringify(sc));
  const forLaterOnly = reportOf('Everything of my task is written.', `FOR LATER:`, `- ${SENTENCE_B}`, `- Type-checking cannot be run here.`);
  const fl = Limits.remainingItems(forLaterOnly); assert.deepEqual([fl.mine.length, fl.later.length], [0, 2], JSON.stringify(fl)); assert.equal(Limits.reportsRemaining(forLaterOnly), false);
  assert.equal(typeof Limits.SCOPE_RULE, 'string'); assert.match(Limits.SCOPE_RULE, /FOR LATER/);
  /* the markdown forms still count, and the word inside a sentence does not */
  for (const line of ['REMAINING: the price row', '**REMAINING:** the price row', '**REMAINING**: the price row', '__REMAINING:__ the price row', '- REMAINING: the price row', '## REMAINING: the price row', '> REMAINING: the price row']) {
    assert.equal(Limits.reportsRemaining(reportOf(line)), true, `"${line}" is a REMAINING line`);
    assert.deepEqual(Limits.remainingItems(reportOf(line)).mine, ['the price row'], `"${line}" has the item`);
    assert.equal(Limits.judgeTurn({ text: reportOf(line), budget: budgetOf(Array(15).fill({ name: 'workspace_read' })) }).done, false, `"${line}" at 15 of 16 calls is not done`);
  }
  for (const line of ['Nothing remaining: the work is complete.', 'REMAINING: none', 'REMAINING: Nothing.', 'The remaining work is small.']) assert.equal(Limits.reportsRemaining(reportOf(line)), false, `"${line}" names no work`);
  /* a heading after REMAINING ends it: the "Risks" that follow are not items */
  const heading = reportOf('REMAINING: (1) Read `pricingRegistry.ts`.', '', '## Risks for the Lead', '- Type-checking may fail in other tasks.');
  assert.deepEqual(Limits.remainingItems(heading).mine, ['Read `pricingRegistry.ts`.']);
});

/* ── b. carryText ───────────────────────────────────────────────────────────────────────────────────────────────────────────── */
proves({ claim, id: ID('b_carry_text_carries_the_latest_report_whole_and_earlier_ones_in_short_under_40_percent_of_the_old_size'), evidence: 'production-behavior', sourceRef: 'hubJobLimits.carryText, noteDigest (fixture v6885-s4-neon-turn-reports.json)' }, () => {
  const callsOf = (turns: number[]) => turns.flatMap(t => REAL_TURN(t).map(c => `${c.name} ${detailOf(argsOf(c))} (3,000 characters)`.replace(/ +\(/, ' (')));
  const limits = Limits.jobLimits({ settings: { limits: { turnsPerTask: 8 } } } as never);
  /* turns 1 to 3, the three real reports */
  const carry3 = { turns: 3, why: 'remaining' as const, notes: [REPORT1, REPORT2, REPORT3], calls: callsOf([1, 2, 3]), results: '' };
  const text3 = Limits.carryText(carry3, limits);
  assert.match(text3, /CONTINUING THIS TASK: this is turn 4 of up to 8/); assert.match(text3, /YOUR NOTES SO FAR:/); assert.match(text3, /TOOL CALLS ALREADY MADE \(42\):/);
  assert.ok(text3.includes(REPORT3), 'the latest report is there whole');
  assert.ok(!text3.includes(REPORT1) && !text3.includes(REPORT2), 'earlier reports are not carried whole');
  assert.ok(text3.includes('(turn 1, in short)') && text3.includes('(turn 2, in short)') && text3.includes('(turn 3, your last report)'), 'each earlier report is a digest, the last is the report');
  const digest1 = /\(turn 1, in short\) (.*)/.exec(text3)![1], digest2 = /\(turn 2, in short\) (.*)/.exec(text3)![1];
  assert.match(digest1, /^I've done part of the Neon work, but it is not finished\./); assert.ok(digest1.length <= 280 + 60, `a digest is its first line, held to 280 characters, and says how many items were left: ${digest1.length}`);
  assert.match(digest1, /\(5 items of the task left then\)$/, 'turn 1 left five items of its own (the sixth was another task\'s)');
  assert.match(digest2, /\(4 items of the task left then\)$/);
  assert.match(text3, new RegExp(Limits.SCOPE_RULE.slice(0, 40).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')), 'the continuation says what REMAINING is for');
  /* turn 8: turns 1 to 3 are the real reports; the export lost turns 4 to 7, so turn 2's report stands in for them (the builder's own stand-in) */
  const notes7 = [REPORT1, REPORT2, REPORT3, REPORT2, REPORT2, REPORT2, REPORT2];
  const carry7 = { turns: 7, why: 'remaining' as const, notes: notes7, calls: callsOf([1, 2, 3, 4, 5, 6, 7]), results: '' };
  const text7 = Limits.carryText(carry7, limits);
  assert.match(text7, /CONTINUING THIS TASK: this is turn 8 of up to 8/); assert.match(text7, /TOOL CALLS ALREADY MADE \(79\):/);
  const oldSize = notes7.reduce((n, x) => n + x.length, 0) + carry7.calls.join('\n').length;   // every note whole, plus the calls: how the carry was written before
  console.log(`CARRY turn 8: old (every note whole + calls) ${oldSize} characters; now ${text7.length} (${(100 * text7.length / oldSize).toFixed(1)}%)`);
  assert.ok(text7.length < 0.4 * oldSize, `the turn-8 carry is ${text7.length} characters, ${(100 * text7.length / oldSize).toFixed(1)}% of the old ${oldSize} (must be under 40%)`);
  assert.equal(text7.split(REPORT2).length - 1, 1, 'turn 2\'s report is whole once (as the latest), not six times');
  assert.equal((text7.match(/\(turn \d, in short\)/g) ?? []).length, 6, 'six digests');
  /* a continuing task with one note is just that note */
  const one = Limits.carryText({ turns: 1, why: 'remaining', notes: [REPORT1], calls: callsOf([1]), results: '' }, limits);
  assert.ok(one.includes(REPORT1) && one.includes('(turn 1, your last report)') && !one.includes('in short'));
});

/* ── c. judgeTurn idle counting ─────────────────────────────────────────────────────────────────────────────────────────────── */
proves({ claim, id: ID('c_judge_turn_counts_turns_in_a_row_that_changed_no_file_after_an_earlier_change_and_an_edit_resets_it'), evidence: 'production-behavior', sourceRef: 'hubJobLimits.judgeTurn (carry.edited, carry.idle), IDLE_TURNS_STOP' }, () => {
  assert.equal(Limits.IDLE_TURNS_STOP, 2);
  const own = reportOf('REMAINING: (1) Check `exactModelContracts.ts` for Carbon and Hydrogen names.');
  const turn = (calls: string[], prior?: unknown) => { const v = Limits.judgeTurn({ text: own, budget: budgetOf(calls.map(name => ({ name }))), prior: prior as never }); assert.equal(v.done, false); return (v as { carry: any }).carry; };
  /* the export's turns 1 to 5 edited, 6 and 7 only read and searched */
  const c1 = turn(['workspace_read', 'workspace_search', 'workspace_edit']); assert.deepEqual([c1.edited, c1.idle], [true, 0], 'a turn with an edit: edited, not idle');
  const c2 = turn(['workspace_read', 'workspace_search', 'workspace_list'], c1); assert.deepEqual([c2.edited, c2.idle], [true, 1], 'one read-only turn after an edit');
  const c3 = turn(['workspace_search'], c2); assert.deepEqual([c3.edited, c3.idle], [true, 2], 'two in a row');
  const c4 = turn(['workspace_search', 'workspace_edit'], c3); assert.deepEqual([c4.edited, c4.idle], [true, 0], 'an edit resets it');
  const c5 = turn(['workspace_diff', 'read_file'], c4); assert.equal(c5.idle, 1, 'workspace_diff and read_file are not edits');
  /* a task that never changed a file is not "going round": it has not started */
  const r1 = turn(['workspace_read', 'workspace_search']); assert.deepEqual([r1.edited, r1.idle], [false, 0]);
  const r2 = turn(['workspace_read'], r1); assert.deepEqual([r2.edited, r2.idle], [false, 0], 'reads before any edit are the task reading, not idle');
  for (const name of ['workspace_write', 'workspace_create', 'workspace_delete', 'workspace_apply_patch']) assert.equal(turn([name]).edited, true, `${name} counts as a change`);
  /* it survives the storage round trip */
  const kept = Limits.storedCarry(c3 as never); assert.deepEqual([kept?.edited, kept?.idle], [true, 2]);
});

/* ── d. stopOf ──────────────────────────────────────────────────────────────────────────────────────────────────────────────── */
const roles2 = () => [role('lead', 'anthropic', 'claude-sonnet-5-5', { kind: 'lead', name: 'Lead', canWrite: false }), role('w1', 'anthropic', 'claude-opus-5-5', { name: 'Implementer' }), role('w2', 'gpt', 'gpt-6.1-sol', { name: 'Second writer' })];
function stopJob(turnsPerTask: number, over: Partial<Hub.HubJob> = {}): Hub.HubJob {
  const j = Hub.newJob('Integrate gemini-4-neon', '', 'Wire in gemini-4-neon.', { output: 'job', maxParallel: 1, reviewPolicy: 'final-output', jobCeilingUsd: 5, spendPosture: newDefaultPosture(5), limits: { turnsPerTask } } as never);
  j.roles = roles2(); j.consentAt = 1;
  return { ...j, ...over };
}
const heldTask = (reason: string, carry: Partial<Limits.TurnCarry> = {}, over: Partial<Hub.HubTask> = {}): Hub.HubTask => ({ id: 'T1', title: 'Add exact Neon contract controls and pricing', detail: 'Do it.', roleId: 'w1', status: 'todo', dependsOn: [], createdBy: 'lead', order: 0, spendUsd: 3.0548,
  holdpoint: { kind: 'waiting-owner', reason, at: 1 } as never, turnCarry: { turns: 8, why: 'remaining', notes: [REPORT2], calls: ['workspace_read a.ts (100 characters)'], results: '', edited: true, idle: 0, ...carry } as never, ...over });
const ids = (s: Stops.OwnerStop | null) => (s?.choices ?? []).map(c => c.id);
proves({ claim, id: ID('d_the_turn_stop_offers_accept_hand_over_resplit_and_more_turns_only_while_a_higher_limit_exists'), evidence: 'production-behavior', sourceRef: 'hubStops.stopOf / turnStop, costPerTurn' }, () => {
  const at8 = stopJob(8), t8 = heldTask('Turns per task reached: 8 turns (112 tool calls) and the task is not finished. Its notes are kept. Choose how it goes on.');
  const s8 = Stops.stopOf(at8, t8)!;
  assert.ok(s8, 'a stop');
  assert.deepEqual(ids(s8), ['hand-over', 'accept-written', 'resplit', 'stop-job'], `at the highest limit, own items left, still editing: another seat first, no more turns (it was "Stop the job" only): ${JSON.stringify(ids(s8))}`);
  const hand = s8.choices.find(c => c.id === 'hand-over')!;
  assert.equal(hand.roleId, 'w2', 'the hand-over names the other writer, not the Lead and not itself'); assert.equal(hand.label, 'Hand the rest to Second writer');
  assert.match(hand.hint, /About \$0\.38 a turn/, `the hint says the task's own cost a turn ($3.0548 over 8 turns): ${hand.hint}`);
  assert.equal(s8.choices.find(c => c.id === 'accept-written')!.label, 'Accept what is written'); assert.equal(s8.choices.find(c => c.id === 'resplit')!.label, 'Send the rest to the Lead');
  assert.equal(s8.taskId, 'T1'); assert.match(s8.text, /used its 8 turns \(1 tool calls\) and is not finished\. Its notes and what it wrote are kept\. Its last report says what is left: REMAINING: \(1\)/);
  /* the Lead is a resplit target, never a hand-over seat; a seat the task came from is not offered */
  assert.deepEqual(ids(Stops.stopOf(at8, heldTask('Turns per task reached: 8 turns', {}, { handedFrom: ['w2'] }))), ['accept-written', 'resplit', 'stop-job'], 'a seat it was handed from is not offered again');
  const onW2 = { workerOverride: { executionRoleId: 'w2', provider: 'gpt', model: 'gpt-6.1-sol', at: 1 } as never };
  assert.equal(Stops.stopOf(at8, heldTask('Turns per task reached: 8 turns', {}, onW2))!.choices.find(c => c.id === 'hand-over')?.roleId, 'w1', 'a task on the second writer is offered the first, never its current seat');
  assert.ok(!ids(Stops.stopOf(at8, heldTask('Turns per task reached: 8 turns', {}, { ...onW2, handedFrom: ['w1'] }))).includes('hand-over'), 'handed from the first and now on the second: no seat is left');
  /* below the highest limit, with own items and still editing: more turns first */
  const at4 = stopJob(4), t4 = heldTask('Turns per task reached: 4 turns (56 tool calls) and the task is not finished.', { turns: 4 });
  const s4 = Stops.stopOf(at4, t4)!; assert.deepEqual(ids(s4), ['more-turns', 'hand-over', 'accept-written', 'resplit', 'stop-job'], JSON.stringify(ids(s4)));
  assert.deepEqual([s4.choices[0].label, s4.choices[0].value], ['Give it 2 more turns', 6]);
  /* nothing of its own left: accept first */
  const doneItems = `${REPORT2.slice(0, REPORT2.indexOf('REMAINING:'))}REMAINING: (1) ${SENTENCE_B}`;
  assert.deepEqual(ids(Stops.stopOf(at4, heldTask('Turns per task reached: 4 turns', { turns: 4, notes: [doneItems] }))).slice(0, 2), ['accept-written', 'more-turns'], 'no own items left: accept is first');
  /* a task that wrote nothing and has own items is not offered "Accept what is written" */
  const wroteNothing = Stops.stopOf(at4, heldTask('Turns per task reached: 4 turns', { turns: 4, edited: false }));
  assert.deepEqual(ids(wroteNothing), ['more-turns', 'hand-over', 'resplit', 'stop-job'], 'nothing written, own items left: no accept');
  /* "No progress": no more turns; accept first when it wrote */
  const idle = Stops.stopOf(at4, heldTask('No progress: 2 turns in a row changed no file after earlier changes (7 turns, 79 tool calls), and its report still names work left.', { turns: 7, idle: 2 }));
  assert.deepEqual(ids(idle), ['accept-written', 'hand-over', 'resplit', 'stop-job'], `no more turns after "No progress", though 4 is below 8: ${JSON.stringify(ids(idle))}`);
  assert.match(idle!.text, /changed no file in its last two turns, after earlier changes, and its report still names work left \(7 turns, 1 tool calls\)\./);
  assert.ok(!ids(Stops.stopOf(stopJob(2), heldTask('No progress: 2 turns in a row', { turns: 2 }))).includes('more-turns'));
  /* a paused or spend stop is not a turn stop */
  assert.ok(!ids(Stops.stopOf(at4, heldTask('the page was closed or reloaded', {}, { holdpoint: { kind: 'paused-safely', reason: 'the page was closed or reloaded', at: 1 } as never }))).includes('accept-written'));
  assert.equal(Stops.costPerTurn({ spendUsd: 3.0548, turnCarry: { turns: 8 } as never } as never)!.toFixed(4), '0.3819');
  assert.equal(Stops.costPerTurn({ spendUsd: 0, turnCarry: { turns: 8 } as never } as never), undefined);
});

/* ── g. needsYou ────────────────────────────────────────────────────────────────────────────────────────────────────────────── */
proves({ claim, id: ID('g_needs_you_gives_a_stop_its_task'), evidence: 'production-behavior', sourceRef: 'hubShell.needsYou NeedItem.taskId' }, () => {
  const j = stopJob(8, { status: 'stopped', tasks: [heldTask('Turns per task reached: 8 turns')] });
  const items = Shell.needsYou([j], () => 'running' as never).filter(n => n.kind === 'stop');
  assert.equal(items.length, 1); assert.equal(items[0].taskId, 'T1', 'Show me knows which task card to open');
  const rev = stopJob(4, { status: 'stopped', tasks: [{ ...heldTask('x'), holdpoint: undefined, status: 'review' as const }] });
  assert.equal(Shell.needsYou([rev], () => 'needs-review' as never).find(n => n.kind === 'result')?.taskId, 'T1', 'a result names the task waiting for review');
});


/* ══ e, f: the real engine, an Anthropic tool seat scripted from the export's tool log ═══════════════════════════════════════════════
   The rehearsal's seams (tests/hub-execution/v6885-gate-l-rehearsal.ts): the real plan path (Integrate with the Hub, planned by an Anthropic Lead, approved on the CI
   lane), the real engine (makeRunRoundtableSpeaker) with only the providers' HTTP stubbed at globalThis.fetch through the shared rig, and the real files copied into the
   fixture repository. The Implementer is Opus 5.5 on Anthropic's Messages API with tools (tool_use / tool_result), as in the export. */
type Call = { name: string; args: Record<string, unknown> };
const PATH_FILES = [...new Set(Object.values(REAL.toolLog).flat().filter(c => c.name === 'workspace_read' || c.name === 'workspace_edit').map(c => c.arg))];
const SRC = new Map<string, string>(); for (const p of PATH_FILES) if (existsSync(p)) SRC.set(p, readFileSync(p, 'utf8'));
const ATTACHMENT = 'wire-in-gemini-4-neon.md';
/** A small real edit: after the first line of the file that occurs once, a comment naming the model. */
function editOf(path: string): Call {
  const text = SRC.get(path) ?? assert.fail(`the export's tool log names ${path} and the working tree has it`);
  const line = text.split('\n').find(l => l.trim().length >= 12 && text.indexOf(l) === text.lastIndexOf(l)); assert.ok(line, `${path} has a line that occurs once`);
  return { name: 'workspace_edit', args: { path, old_text: line, new_text: `${line}\n// gemini-4-neon: wired here (s4 rehearsal edit)` } };
}
/** The export's calls of one turn of task 1, as the engine's tools take them. */
const realCalls = (t: number): Call[] => REAL_TURN(t).map(c => c.name === 'workspace_edit' ? editOf(c.arg) : { name: c.name, args: argsOf(c) });

interface TurnScript { calls: Call[]; report: string }
interface Script { turn: (n: number) => TurnScript }
interface Usage { input: number; output: number; cacheRead?: number; cacheWrite?: number }
interface Wire { seq: number; kind: 'plan' | 'seat' | 'checker' | 'lead-review' | 'other'; provider: string; task?: number; turn?: number; round?: number; chars: number; body: any; reply?: string; call?: string }
const tokensOf = (chars: number) => Math.max(1, Math.ceil(chars / 3.5));
const sse = (events: unknown[]) => new Response(events.map(e => `data: ${JSON.stringify(e)}\n\n`).join(''), { headers: { 'content-type': 'text/event-stream' } });
const sse2 = (events: Array<{ event: string } & Record<string, unknown>>) => new Response(events.map(e => `event: ${e.event}\ndata: ${JSON.stringify(e)}\n\n`).join(''), { headers: { 'content-type': 'text/event-stream' } });
const anthropicReply = (n: number, reply: { text?: string; call?: Call }, u: Usage) => sse2([
  { event: 'message_start', type: 'message_start', message: { id: `msg_s4_${n}`, role: 'assistant', content: [], model: 'claude-opus-5-5', usage: { input_tokens: u.input, output_tokens: 1, ...(u.cacheRead != null || u.cacheWrite != null ? { cache_read_input_tokens: u.cacheRead ?? 0, cache_creation_input_tokens: u.cacheWrite ?? 0 } : {}) } } },
  ...(reply.call
    ? [{ event: 'content_block_start', type: 'content_block_start', index: 0, content_block: { type: 'tool_use', id: `toolu_s4_${n}`, name: reply.call.name, input: {} } },
       { event: 'content_block_delta', type: 'content_block_delta', index: 0, delta: { type: 'input_json_delta', partial_json: JSON.stringify(reply.call.args) } }]
    : [{ event: 'content_block_start', type: 'content_block_start', index: 0, content_block: { type: 'text', text: '' } },
       { event: 'content_block_delta', type: 'content_block_delta', index: 0, delta: { type: 'text_delta', text: reply.text ?? '' } }]),
  { event: 'content_block_stop', type: 'content_block_stop', index: 0 },
  { event: 'message_delta', type: 'message_delta', delta: { stop_reason: reply.call ? 'tool_use' : 'end_turn' }, usage: { output_tokens: u.output } },
  { event: 'message_stop', type: 'message_stop' },
]);
const geminiText = (id: string, text: string, inTok: number) => sse([
  { event_type: 'interaction.created', interaction: { id, status: 'in_progress', model: 'gemini-3.8-flash' } },
  { event_type: 'step.start', index: 0, step: { type: 'model_output' } }, { event_type: 'step.delta', index: 0, delta: { type: 'text', text } }, { event_type: 'step.stop', index: 0 },
  { event_type: 'interaction.completed', interaction: { id, status: 'completed', model: 'gemini-3.8-flash', usage: { total_input_tokens: inTok, total_output_tokens: 100 } } },
]);
const openaiText = (id: string, text: string, inTok: number) => sse([
  { type: 'response.created', response: { id } }, { type: 'response.output_text.delta', delta: text },
  { type: 'response.completed', response: { id, status: 'completed', usage: { input_tokens: inTok, output_tokens: 100 } } },
]);
const flat = (body: unknown): string => JSON.stringify(body).replace(/\\n/g, '\n').replace(/\\"/g, '"').replace(/\\\\/g, '\\');
const CLOSING = 'Done: every item of my task is written and the checklist for it is complete; nothing of this task is open.';

interface ProviderOptions { plan: { tasks: Array<{ title: string; detail: string }>; acceptanceCriteria: Array<{ id: string }> }; scripts: Script[]; usage?: (a: { task: number; turn: number; round: number; chars: number }) => Usage | undefined; planUsage?: Usage }
/** The scripted provider: routed by URL (which provider) and by content (plan, checker, review, a seat). The Implementer's calls and report are the script's turn `n`. */
function provider(o: ProviderOptions) {
  const wires: Wire[] = []; let seq = 0;
  const executed: Array<{ task: number; turn: number; call: Call; out: string }> = [];
  const ids = o.plan.acceptanceCriteria.map(c => c.id); const chain = new Map<string, number>();
  const PASS = JSON.stringify({ verdicts: Object.fromEntries(ids.map(i => [i, 'PASS'])), details: Object.fromEntries(ids.map(i => [i, 'The diff adds gemini-4-neon where the attachment says; every value traces to it.'])) });
  const handler = async (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
    const url = String(input).split('?')[0], body = JSON.parse(String(init?.body ?? '{}')), text = JSON.stringify(body), chars = text.length;
    const prov = /\/openai\/v1\/responses$/.test(url) ? 'openai' : /\/gemini\/v1\/interactions$/.test(url) ? 'gemini' : /\/anthropic\/v1\/messages$/.test(url) ? 'anthropic' : null;
    if (!prov) { wires.push({ seq: seq++, kind: 'other', provider: 'unknown', chars, body }); throw new Error(`the scripted provider has no route for ${url}`); }
    const kind: Wire['kind'] = /Produce a plan as JSON ONLY/.test(text) ? 'plan' : /independent artifact content\/quality reviewer/.test(text) ? 'checker' : /The crew finished/.test(text) ? 'lead-review' : /YOUR TASK:/.test(text) ? 'seat' : 'other';
    const n = seq;
    const side = (reply: string): Response => {
      wires.push({ seq: seq++, kind, provider: prov, chars, body, reply });
      if (prov === 'anthropic') return anthropicReply(n, { text: reply }, kind === 'plan' && o.planUsage ? o.planUsage : { input: tokensOf(chars), output: Math.min(400, tokensOf(reply.length)) });
      return prov === 'gemini' ? geminiText(`s4-g${n}`, reply, tokensOf(chars)) : openaiText(`s4-o${n}`, reply, tokensOf(chars));
    };
    if (kind === 'plan') return side(JSON.stringify(o.plan));
    if (kind === 'checker') return side(PASS);
    if (kind === 'lead-review') return side(JSON.stringify({ outcome: 'achieved', summary: 'ok', defects: [], checks: [] }));
    if (kind === 'other') return side('ok');
    const task = o.plan.tasks.findIndex(t => text.includes(JSON.stringify(t.detail.slice(0, 80)).slice(1, -1)));
    assert.ok(task >= 0, `a seat request names one of the plan's tasks: ${text.slice(0, 300)}`);
    const turn = Number(/this is turn (\d+) of/.exec(flat(body))?.[1] ?? 1);
    if (prov !== 'anthropic') { wires.push({ seq: seq++, kind, provider: prov, task, turn, round: 0, chars, body, reply: CLOSING }); return prov === 'openai' ? openaiText(`s4-o${n}`, CLOSING, tokensOf(chars)) : geminiText(`s4-g${n}`, CLOSING, tokensOf(chars)); }
    const messages = (body.messages ?? []) as any[];
    const uses = messages.filter(m => m.role === 'assistant' && Array.isArray(m.content)).flatMap(m => m.content.filter((b: any) => b.type === 'tool_use'));
    const last = messages.at(-1), lastOut = Array.isArray(last?.content) ? last.content.filter((b: any) => b.type === 'tool_result').map((b: any) => typeof b.content === 'string' ? b.content : JSON.stringify(b.content)).join('') : '';
    if (uses.length && lastOut) executed.push({ task, turn, call: { name: uses.at(-1).name, args: uses.at(-1).input }, out: lastOut });
    const script = o.scripts[task].turn(turn), round = uses.length;
    const call = round < script.calls.length && !/^Not run:/.test(lastOut) ? script.calls[round] : undefined;
    /* usage as the export's providers reported it (12-03: round 1 of a turn about 0% cached, every later round re-read the previous request from the cache, and a turn's
       first request re-read the 4,522-token prefix): the new part of a request is written to the cache, the re-sent part is read. */
    const key = `${task}:${turn}`, tokens = tokensOf(chars), prev = chain.get(key) ?? (turn > 1 ? 4522 : 0), read = Math.min(prev, tokens - 4);
    chain.set(key, tokens + (call ? 60 : 0));
    const u = o.usage?.({ task, turn, round, chars }) ?? { input: 4, cacheRead: read, cacheWrite: Math.max(0, tokens - 4 - read), output: call ? 60 : Math.min(400, tokensOf(script.report.length)) };
    wires.push({ seq: seq++, kind, provider: prov, task, turn, round, chars, body, ...(call ? { call: `${call.name} ${detailOf(call.args)}` } : { reply: script.report }) });
    return anthropicReply(n, call ? { call } : { text: script.report }, u);
  };
  return { wires, handler, executed, seat: (task?: number) => wires.filter(w => w.kind === 'seat' && (task == null || w.task === task)), turnsOf: (task: number) => [...new Set(wires.filter(w => w.kind === 'seat' && w.task === task).map(w => w.turn!))] };
}
function rig(o: ProviderOptions) {
  let prov!: ReturnType<typeof provider>;
  const r = repositoryJobRig({
    ci: 'green', size: 'small', mode: 'integrate', ciResults: greenWithIntegration(['gemini-4-neon']),
    engine: () => {
      prov = provider(o);
      const runTurn = makeRunRoundtableSpeaker({ openaiKey: 'fixture', geminiKey: 'fixture', claudeKey: 'fixture', mcpServers: [], pendingToolCalls: { current: [] }, xaiPriceFor: () => null } as never);
      return { deps: { runTurn, getConnections: () => connections, onSpend: () => {} } as unknown as Hub.HubEngineDeps };
    },
    providerFetch: (input, init) => prov.handler(input, init),
  });
  for (const [path] of SRC) { const to = join(r.f.root, path); mkdirSync(dirname(to), { recursive: true }); copyFileSync(path, to); }
  r.f.git(r.f.root, ['add', '-A']); r.f.git(r.f.root, ['commit', '-q', '-m', 'the files the export names, at their real size']);
  r.f.git(r.f.remote, ['fetch', '-q', r.f.root, '+refs/heads/baseline:refs/heads/baseline']);
  const have = new Set(r.pack.entries.map(e => e.path));
  for (const [path, text] of SRC) if (!have.has(path)) r.pack.entries.push({ path, bytes: text.length, hash: `s4-${path}`, purpose: null });
  for (const dir of new Set([...SRC.keys()].map(p => p.split('/')[0]))) if (!r.pack.folders.some(f => f.path === dir)) r.pack.folders.push({ path: dir, entries: 0, bytes: 0, total: 0, ticked: true, partial: false });
  Object.assign(r.pack, { files: r.pack.entries.length, count: r.pack.entries.length + 4, bytes: r.pack.entries.reduce((n, e) => n + e.bytes, 0) });
  return Object.assign(r, { get prov() { return prov; } });
}
type Rig = ReturnType<typeof rig>;
/** The crew as the export's job had it: the Lead and the Implementer (Opus 5.5) on Anthropic, V&V on Gemini; and a second writer on OpenAI for the hand-over. */
const crew = () => [
  role('lead', 'anthropic', 'claude-sonnet-5-5', { kind: 'lead', name: 'Lead', canWrite: false, ceilingUsd: 5 }),
  role('impl', 'anthropic', 'claude-opus-5-5', { name: 'Implementer', canWrite: true, ceilingUsd: 5 }),
  role('impl2', 'gpt', 'gpt-6-luna', { name: 'Second writer', canWrite: true, ceilingUsd: 5 }),
  role('vv', 'gemini', 'gemini-3.8-flash', { name: 'V&V', canWrite: false, ceilingUsd: 5 }),
];
const CATALOGS = { gpt: [{ id: 'gpt-6-luna' }], claude: [{ id: 'claude-sonnet-5-5' }, { id: 'claude-opus-5-5' }], anthropic: [{ id: 'claude-sonnet-5-5' }, { id: 'claude-opus-5-5' }], gemini: [{ id: 'gemini-3.8-flash' }] };
/** The real details of the export job's tasks 1 and 2 (v6885-s3-neon-export-shape.json): they name the files, so the seat's output is edits, not a reply. */
const EXPORT_TASKS = (JSON.parse(readFileSync(resolve('tests/hub-execution/fixtures/v6885-s3-neon-export-shape.json'), 'utf8')) as { tasks: Array<{ title: string; detail: string }> }).tasks;
const TASK1 = { title: EXPORT_TASKS[0].title, detail: EXPORT_TASKS[0].detail };
const TASK2 = { title: EXPORT_TASKS[1].title, detail: EXPORT_TASKS[1].detail };
const TASK3 = { title: 'Write the Neon request-shape test', detail: 'Write the request-shape test for gemini-4-neon and register it in the list of request-shape tests, as the sibling tests are.' };
const planOf = (tasks: Array<{ title: string; detail: string }>) => {
  const lines = briefLines(makeBrief(integrationJob({ provider: 'gemini', model: 'gemini-4-neon' }).ask, integrationJob({ provider: 'gemini', model: 'gemini-4-neon' }).acceptance)).map((_, i) => i + 1);
  return { tasks: tasks.map((t, i) => ({ ...t, role: 'impl', dependsOn: i ? [tasks[i - 1].title] : [], requiresAudio: false })),
    acceptanceCriteria: [{ id: 'c1', statement: 'gemini-4-neon is wired in.', evidenceKind: 'content', verification: 'Read the diff.', required: true, mechanism: 'reviewer', covers: lines }] };
};
async function planJob(r: Rig, settings: Record<string, unknown> = {}): Promise<string> {
  const brief = integrationJob({ provider: 'gemini', model: 'gemini-4-neon' }); const startedAt = Date.now();
  const started = r.commands.start({ ask: brief.ask, acceptance: brief.acceptance, repository: { rootId: 'fixture' }, integrates: brief.integrates, files: brief.files as never, settings: { ...SETTINGS, ...settings } as never, roles: crew() });
  assert.equal(started.ok, true, started.reason);
  const id = r.jobId = started.jobId!;
  await until(() => J(id).status === 'planned' || !!J(id).planFailure || Date.now() - startedAt > 40000, 'the plan landed', 45000);
  assert.equal(J(id).status, 'planned', JSON.stringify({ failure: J(id).planFailure, events: J(id).build?.events.map(e => e.text) }));
  return id;
}
async function approve(r: Rig, id: string, limitUsd: number) {
  const inputs = { connections: [{ id: 'openai', connected: true }, { id: 'anthropic', connected: true }, { id: 'gemini', connected: true }], catalogs: CATALOGS };
  const facts = await loadSheetFacts(id, inputs as never); assert.equal(facts.ok, true, facts.reason);
  (facts.sheet as any).spendLimitUsd = limitUsd;
  const ok = await r.commands.approveBuild(id, agreeSheet(openSheet(facts.sheet!), J(id))); assert.equal(ok.ok, true, ok.reason);
  Hub.rememberHubCatalogs(CATALOGS);
}
const where = (id: string) => JSON.stringify({ status: J(id).status, tasks: J(id).tasks.map(t => [t.title, t.status, t.holdpoint?.reason ?? t.note ?? '']), log: J(id).log.slice(-4).map(l => l.text.slice(0, 160)) });
async function until2(id: string, what: string, done: () => boolean, ms = 120000) {
  const t0 = Date.now(); let idleSince = 0;
  while (!done()) {
    if (Date.now() - t0 > ms) throw new Error(`timed out waiting for ${what}: ${where(id)}`);
    if (!Hub.isJobBusy(id)) { idleSince ||= Date.now(); if (Date.now() - idleSince > 1500 && !done()) throw new Error(`the job stopped before ${what}: ${where(id)}`); } else idleSince = 0;
    await new Promise(res => setTimeout(res, 25));
  }
}
const heldAt = (id: string, i = 0) => () => J(id).tasks[i].status === 'todo' && J(id).tasks[i].holdpoint?.kind === 'waiting-owner';
const settled = (id: string) => until(() => !Hub.isJobBusy(id), 'the job settled', 15000);

/* ── the scripts ────────────────────────────────────────────────────────────────────────────────────────────────────────────── */
const OWN = ['Check `exactModelContracts.ts` and `modelDiscovery.ts` and add Neon wherever Carbon or Hydrogen are named.', 'Check `modelProfile.ts` and `geminiProfiles.ts` and add a Neon profile with `functionCalling: true`.', 'Read `pricingRegistry.ts` and make `datedPrices` take a missing cached-input price.'];
const LATER_OLD = [SENTENCE_B, 'Nothing has been run, so type-checking is unproven.'];
/** The seat as it wrote in the export: its REMAINING lists its own items and, in the old style, other tasks' work and the check it cannot run. `own` is how many of its own are left. */
const oldStyle = (turn: number, own: number) => `Turn ${turn}: I patched the files my calls name and read the rest; the change is not finished and nothing has been run.\n\nREMAINING: ${[...OWN.slice(0, own), ...LATER_OLD].map((x, i) => `(${i + 1}) ${x}`).join(' ')}`;
/** The export's task 1: its real calls of turns 1 to 7, its real reports of turns 1 and 2, then the old style with its own items shrinking as its edits land (turns 3 to 5 edit; 6 and 7 only read and search). */
const exportSeat = (): Script => ({ turn: n => ({ calls: realCalls(Math.min(n, 8)), report: n === 1 ? REPORT1 : n === 2 ? REPORT2 : oldStyle(n, n <= 3 ? 3 : n === 4 ? 3 : n === 5 ? 2 : 1) }) });
const quick = (text = CLOSING): Script => ({ turn: () => ({ calls: [], report: text }) });
const turnsOf = (j: Hub.HubJob, i = 0) => (j.tasks[i] as any).turnsUsed as number;
const E_LIMITS = { limits: { turnsPerTask: 8 } };

try {
  /* ── e. case 1: the seat that keeps writing REMAINING in the old style ─────────────────────────────────────────────────────── */
  await provesAsync({ claim, id: ID('e1_a_seat_that_keeps_writing_remaining_stops_after_turn_7_with_no_progress_and_accept_what_is_written_settles_it_with_no_model_turn'), evidence: ['production-callsite', 'wire-request', 'production-behavior'],
    sourceRef: 'runTaskTurns (judgeTurn idle → TaskTurnsSpentError(idle)) → hold → hubStops.stopOf → resolveStop(accept-written) → acceptWrittenTask → runJob → runTaskTurns (acceptWritten) → reopenReportedRemaining' }, async () => {
    const r = rig({ plan: planOf([TASK1]), scripts: [exportSeat()] });
    try {
      const id = await planJob(r, E_LIMITS); await approve(r, id, 20);
      await until2(id, 'the task was held', heldAt(id)); await settled(id);
      const held = J(id).tasks[0];
      assert.match(held.holdpoint!.reason, /^No progress: 2 turns in a row changed no file after earlier changes \(7 turns, \d+ tool calls\)/, `it stopped for going round, not at turn 8: ${held.holdpoint!.reason}`);
      assert.equal(held.turnCarry?.turns, 7); assert.deepEqual([held.turnCarry?.edited, held.turnCarry?.idle], [true, 2]);
      assert.deepEqual(r.prov.turnsOf(0), [1, 2, 3, 4, 5, 6, 7], 'turns 1 to 7 were sent and turn 8 was not');
      const calls = (t: number) => r.prov.seat(0).filter(w => w.turn === t && w.call).length;
      assert.deepEqual([1, 2, 3, 4, 5, 6, 7].map(calls), [1, 2, 3, 4, 5, 6, 7].map(t => REAL_TURN(t).length), 'each turn made the export\'s real calls (14, 14, 14, 14, 14, 8, 1)');
      assert.equal(Limits.jobLimits(J(id)).turnsPerTask, 8);
      /* turn 7 stored its report as the result (a continued task's result is its latest report, not turn 1's) */
      assert.equal(held.result, oldStyle(7, 1).trim()); assert.ok(held.laterNotes?.length === 2 && held.laterNotes.every(n => /type-checking|Other tasks/.test(n)), `later notes: ${JSON.stringify(held.laterNotes)}`);
      /* the stop */
      const stops = Stops.ownerStops(J(id)); assert.equal(stops.length, 1); const stop = stops[0];
      assert.equal(stop.taskId, held.id); assert.equal(stop.choices[0].id, 'accept-written', `the first choice is the default: ${JSON.stringify(stop.choices.map(c => c.id))}`); assert.equal(stop.choices[0].label, 'Accept what is written');
      assert.ok(!stop.choices.some(c => c.id === 'more-turns'), 'no more turns for a task going round'); assert.ok(stop.choices.some(c => c.id === 'hand-over') && stop.choices.some(c => c.id === 'resplit') && stop.choices.some(c => c.id === 'stop-job'));
      assert.equal(Shell.needsYou([J(id)], j => Hub.deriveJobPhase(j, { running: Hub.isJobRunning(j.id), planning: Hub.isJobPlanning(j.id) })).find(n => n.kind === 'stop')?.taskId, held.id);
      /* press it: the task settles from its latest report; no seat request is made for it */
      const seatRequests = r.prov.seat().length, spend = held.spendUsd, report7 = held.result!;
      const res = r.commands.resolveStop(id, held.id, 'accept-written'); assert.equal(res.ok, true, res.reason);
      await until2(id, 'the task was accepted', () => J(id).tasks[0].status === 'done');
      const done = J(id).tasks[0];
      assert.equal(r.prov.seat().length, seatRequests, 'no further request was sent for the task'); assert.ok(done.spendUsd - spend < 0.01, `and it cost no model turn (only the checks after it): ${done.spendUsd - spend}`);
      assert.equal(done.acceptedAsWritten, true); assert.equal(done.acceptWritten, undefined, 'the one-shot flag is spent'); assert.equal(done.result, report7, 'its result is its latest report'); assert.equal(done.turnCarry, undefined); assert.equal(done.holdpoint, undefined);
      assert.ok(J(id).log.some(l => /accepted as written by you/.test(l.text)), 'the thread says so'); assert.equal(Stops.ownerStops(J(id)).length, 0, 'the stop is cleared');
      /* a reload does not reopen it for its REMAINING line; the same task without the mark is reopened (the reason the mark exists) */
      const reload = (t: Hub.HubTask) => Hub.reopenReportedRemaining({ ...J(id), status: 'stopped', finalReview: undefined, consentAt: 1 }, [t])[0];
      assert.equal(Limits.reportsRemaining(done.result!), true, 'its result still has an own REMAINING item');
      assert.equal(reload(done).status, 'done', 'reopenReportedRemaining leaves an accepted task done');
      assert.equal(reload({ ...done, acceptedAsWritten: undefined }).status, 'todo', 'control: without the mark the REMAINING line reopens it');
      console.log(`REHEARSAL s4 case 1 (export task 1, Opus 5.5): turns 1-7 sent (turn 8 not), "No progress" at turn 7, spent $${spend.toFixed(4)}; accepted as written with no request`);
    } finally { await r.cleanup(); }
  });

  /* ── e. case 2: the seat that follows SCOPE_RULE ───────────────────────────────────────────────────────────────────────────── */
  await provesAsync({ claim, id: ID('e2_a_seat_that_lists_other_tasks_work_under_for_later_is_done_and_a_later_task_carries_the_notes'), evidence: ['production-callsite', 'wire-request', 'production-behavior'],
    sourceRef: 'runTaskTurns (judgeTurn done, laterNotes) → hubCarry.earlierTaskNotes → workerTurnFor prompt' }, async () => {
    const scoped = `Everything of my task is written: the contract, the rules and the price rows, and I read the registries I name.\n\nFOR LATER: (1) ${SENTENCE_B} (2) ${LATER_OLD[1]}`;
    const seat1: Script = { turn: n => ({ calls: realCalls(n), report: n === 1 ? REPORT1 : n === 2 ? REPORT2 : n <= 5 ? oldStyle(n, n === 3 ? 3 : n === 4 ? 2 : 1) : scoped }) };
    const r = rig({ plan: planOf([TASK1, TASK2, TASK3]), scripts: [seat1, quick(), quick()] });
    try {
      const id = await planJob(r, E_LIMITS); await approve(r, id, 20);
      await until2(id, 'the first task was done', () => J(id).tasks[0].status === 'done');
      const t1 = J(id).tasks[0];
      assert.equal(turnsOf(J(id)), 6, 'the task took six turns (the export\'s 8 needed an owner)'); assert.equal(t1.holdpoint, undefined); assert.equal(t1.turnCarry, undefined);
      assert.deepEqual(r.prov.turnsOf(0), [1, 2, 3, 4, 5, 6]);
      assert.deepEqual(t1.laterNotes, [SENTENCE_B, LATER_OLD[1]], 'its FOR LATER items are kept on the task'); assert.equal(t1.result, scoped);
      await until2(id, 'the third task was done', () => J(id).tasks[2].status === 'done');
      const notes = Carry.earlierTaskNotes(J(id), J(id).tasks[2]);
      assert.ok(notes.includes('Left for later tasks and the Lead: ') && notes.includes(SENTENCE_B) && notes.includes(LATER_OLD[1]), `earlierTaskNotes carries them: ${notes.slice(0, 500)}`);
      const prompt3 = flat(r.prov.seat(2)[0].body);
      assert.ok(prompt3.includes('NOTES FROM EARLIER TASKS IN THIS JOB') && prompt3.includes('Left for later tasks and the Lead: ') && prompt3.includes(SENTENCE_B), 'and the third task\'s real request has them');
      /* the seat was told the scope rule in its first request, and again at every continuation */
      assert.ok(flat(r.prov.seat(0)[0].body).includes(Limits.SCOPE_RULE), 'the turn budget carries SCOPE_RULE'); assert.ok(flat(r.prov.seat(0).find(w => w.turn === 2)!.body).includes(Limits.SCOPE_RULE), 'so does the continuation');
      assert.match(flat(r.prov.seat(0)[0].body), /The goal is the whole crew's; other tasks own parts of it\./, 'the worker system prompt says the goal is the crew\'s');
      assert.ok(!J(id).log.some(l => /Turns per task reached|No progress/.test(l.text)), 'no limit was reached');
    } finally { await r.cleanup(); }
  });

  /* ── e. case 3: the spend check at the export's state ──────────────────────────────────────────────────────────────────────── */
  /** Turn 1 spends the export's $3.05 on the seat in one request (610,400 input and 25,500 output tokens at Opus 5.5's $4 and $20 a million) and reports `chars` characters of REMAINING; turn 2 is the continuation. */
  const spender = (reportChars: number) => {
    const filler = (n: number) => 'The registry entries follow the sibling Gemini 4 shape and carry a source and a date. '.repeat(Math.ceil(n / 86)).slice(0, n);
    const report = `Turn 1: read the contract files and the price registry; the change is not finished.\n\nREMAINING: (1) Add the Neon rule to \`modelContract.ts\`. ${filler(reportChars)}`;
    return { script: { turn: (n: number) => ({ calls: [], report: n === 1 ? report : CLOSING }) } as Script, usage: (a: { turn: number; round: number }) => a.turn === 1 && a.round === 0 ? { input: 610_400, output: 25_500 } : undefined };
  };
  await provesAsync({ claim, id: ID('e3a_a_continuing_turn_of_87000_characters_is_not_refused_at_the_exports_spend'), evidence: ['production-callsite', 'wire-request', 'production-behavior'],
    sourceRef: 'runHubWorkerTurnInner (inputTokenUpperBound = UTF-8 bytes + 256) → resolveHubRequest / BudgetExceededError' }, async () => {
    const sp = spender(72_000);
    const r = rig({ plan: planOf([TASK1]), scripts: [sp.script], usage: sp.usage, planUsage: { input: 72_800, output: 500 } });
    try {
      const id = await planJob(r, E_LIMITS); await approve(r, id, 5);
      await until2(id, 'turn 2 was sent or the task held', () => r.prov.seat(0).some(w => w.turn === 2) || J(id).tasks[0].status === 'blocked');
      const j = J(id), seatSpend = j.spendByRole.impl ?? 0;
      console.log(`REHEARSAL s4 case 3a: job committed $${j.totalUsd.toFixed(4)} of $${j.settings.jobCeilingUsd}, seat $${seatSpend.toFixed(4)} of $${j.roles.find(x => x.id === 'impl')!.ceilingUsd}; turn 2 request ${r.prov.seat(0).find(w => w.turn === 2)?.chars} characters; task ${j.tasks[0].status}: ${j.tasks[0].blockedReason ?? ''}`);
      assert.ok(Math.abs(seatSpend - 3.0548) < 0.15 && Math.abs(j.totalUsd - 3.2055) < 0.15, `the state is the export's ($3.2055 committed of $5, seat $3.0548): job ${j.totalUsd}, seat ${seatSpend}`);
      const turn2 = r.prov.seat(0).find(w => w.turn === 2)!;
      assert.ok(turn2, `the continuing turn was sent, not refused: ${j.tasks[0].blockedReason ?? where(id)}`);
      assert.ok(turn2.chars > 82_000 && turn2.chars < 92_000, `the continuing request is about 87,000 characters (the export's turn 8 was 24,845 tokens): ${turn2.chars}`);
      assert.notEqual(j.tasks[0].blockerClass, 'spend-policy'); assert.equal(j.tasks[0].spendPolicy, undefined);
      await until2(id, 'turn 2 finished the task', () => ['done', 'review'].includes(J(id).tasks[0].status));
      assert.equal(turnsOf(J(id)), 2);
    } finally { await r.cleanup(); }
  });

  await provesAsync({ claim, id: ID('e3b_one_press_on_the_job_limit_raises_the_seat_wallet_returns_the_held_task_and_a_refusal_that_sent_nothing_is_no_attempt'), evidence: ['production-callsite', 'wire-request', 'production-behavior'],
    sourceRef: 'runJob (spend refusal takes back its attempt) → hub.updateJobSpendCeiling → carrySeatWallets, clearSpendBlocks → go' }, async () => {
    const sp = spender(215_000);
    const r = rig({ plan: planOf([TASK1]), scripts: [sp.script], usage: sp.usage, planUsage: { input: 72_800, output: 500 } });
    try {
      const id = await planJob(r, E_LIMITS); await approve(r, id, 5);
      await until2(id, 'the task was refused for spend', () => J(id).tasks[0].status === 'blocked' && J(id).tasks[0].blockerClass === 'spend-policy');
      await settled(id);
      const refused = J(id).tasks[0], p = refused.spendPolicy!;
      assert.equal(p.kind, 'ceiling-exceeded', 'a refusal before the request is a spend stop (the output allowance the request leaves is a BudgetExceededError too)'); assert.equal(p.requestSent, false);
      assert.ok(p.remainingUsd! > 1.7 && p.remainingUsd! < 1.9 && p.estimatedUsd! > p.remainingUsd!, `the export's room: $${p.remainingUsd} against an estimate of $${p.estimatedUsd}`); assert.match(refused.blockedReason ?? '', /before dispatch|before the provider request was sent/);
      assert.deepEqual(r.prov.turnsOf(0), [1], 'turn 2 was never sent');
      assert.deepEqual(J(id).roles.map(x => x.ceilingUsd), [5, 5, 5, 5], 'every seat has the $5 wallet');
      console.log(`REHEARSAL s4 case 3b: refusal "${refused.blockedReason}"; attempts ${refused.attempts}`);
      const attempts = refused.attempts ?? 0;
      /* $5.1 (Ty set $5.38 in the export; the bound is a quarter of what it was, so it takes a larger request than the export's to be refused again at his figure): the wallets rise with it (they stayed $5 in the export); still short for this request, so the same task is refused again, before anything is sent, and takes no attempt */
      const first = Hub.updateJobSpendCeiling(id, 5.1); assert.equal(first.ok, true);
      assert.deepEqual(J(id).roles.map(x => x.ceilingUsd), [5.1, 5.1, 5.1, 5.1], 'one press: every seat wallet below the new job limit rises to it');
      assert.deepEqual(first.clearedTaskIds, [refused.id], 'the held task returned to the queue (more room than at the refusal)'); assert.equal(J(id).tasks[0].status, 'todo'); assert.equal(J(id).tasks[0].spendPolicy, undefined);
      assert.equal(r.commands.go(id).ok, true);
      await until2(id, 'the task was refused again', () => J(id).tasks[0].status === 'blocked' && J(id).tasks[0].blockerClass === 'spend-policy'); await settled(id);
      assert.equal(J(id).tasks[0].attempts ?? 0, attempts, `a run whose request the spend check refused sent nothing and takes its attempt back (attempts stay ${attempts})`);
      assert.deepEqual(r.prov.turnsOf(0), [1], 'still nothing sent');
      /* $7: one press, no second visit to a seat wallet: the task goes on and turn 2 is sent */
      const second = Hub.updateJobSpendCeiling(id, 7); assert.equal(second.ok, true);
      assert.deepEqual(J(id).roles.map(x => x.ceilingUsd), [7, 7, 7, 7], 'the $5.1 wallets rise to $7 with it (a wallet is never lowered)');
      assert.deepEqual(second.clearedTaskIds, [refused.id]); assert.equal(r.commands.go(id).ok, true);
      await until2(id, 'turn 2 was sent', () => r.prov.seat(0).some(w => w.turn === 2) && J(id).tasks[0].status !== 'blocked');
      assert.equal(Hub.updateJobSpendCeiling(id, 6).ok, true); assert.ok(J(id).roles.every(x => x.ceilingUsd === 7), 'a lower job limit does not lower a wallet');
    } finally { await r.cleanup(); }
  });

  /* ── f. handTaskOver and tryAutoFailover ───────────────────────────────────────────────────────────────────────────────────── */
  /** The seat edits in each of its two turns and reports its own items left, so the turn limit (2) stops it with progress. */
  const editing = (): Script => ({ turn: n => ({ calls: realCalls(n), report: n === 1 ? REPORT1 : REPORT2 }) });
  const F_LIMITS = { limits: { turnsPerTask: 2 } };
  await provesAsync({ claim, id: ID('f1_hand_task_over_goes_to_the_other_writer_with_the_notes_resets_the_turns_and_never_goes_back'), evidence: ['production-callsite', 'production-behavior'],
    sourceRef: 'hub.handTaskOver → evaluateHubReplacements, resumeTaskWith; hub.tryAutoFailover under Ask me' }, async () => {
    const r = rig({ plan: planOf([TASK1]), scripts: [editing()] });
    try {
      const id = await planJob(r, F_LIMITS); await approve(r, id, 20);
      await until2(id, 'the task was held at its turns', heldAt(id)); await settled(id);
      const held = J(id).tasks[0]; assert.match(held.holdpoint!.reason, /^Turns per task reached: 2 turns/); assert.equal(held.turnCarry?.turns, 2);
      const notes = [...held.turnCarry!.notes], calls = [...held.turnCarry!.calls];
      const stop = Stops.ownerStops(J(id))[0]; assert.deepEqual(stop.choices.map(c => c.id), ['more-turns', 'hand-over', 'accept-written', 'resplit', 'stop-job']); assert.equal(stop.choices[1].roleId, 'impl2');
      /* Ask me: failover does nothing by itself */
      assert.equal(Hub.effectiveFailover(J(id).settings), 'ask');
      const before = r.prov.wires.length, asked = await Hub.tryAutoFailover(r.engine.deps, id, CATALOGS);
      assert.equal(asked.started, false); assert.match(asked.reason, /Ask me/); assert.equal(J(id).tasks[0].holdpoint?.kind, 'waiting-owner', 'the task is still held'); assert.equal(r.prov.wires.length, before, 'no request');
      assert.equal(typeof Hub.handTaskOver, 'function', 'handTaskOver is exported');
      /* the owner's hand-over */
      const res = Hub.handTaskOver(id, held.id, 'impl2', 'handed over by you at the stop'); assert.deepEqual([res.ok, res.seat], [true, 'Second writer'], res.error);
      const t = J(id).tasks[0];
      assert.equal(t.status, 'todo'); assert.equal(t.holdpoint, undefined, 'queued, not held'); assert.equal(t.workerOverride?.executionRoleId, 'impl2'); assert.deepEqual([t.workerOverride?.provider, t.workerOverride?.model], ['gpt', 'gpt-6-luna']);
      assert.equal(t.turnCarry?.turns, 0, 'the second seat gets the job\'s whole turns per task'); assert.equal(t.turnCarry?.idle, 0);
      assert.deepEqual(t.turnCarry?.notes, notes, 'the notes are kept'); assert.deepEqual(t.turnCarry?.calls, calls, 'and the calls'); assert.equal(t.turnCarry?.edited, true);
      assert.deepEqual(t.handedFrom, ['impl'], 'handedFrom records the seat it came from');
      assert.ok(J(id).log.some(l => /handed to Second writer/.test(l.text)));
      /* a second hand-over cannot go back to the first seat */
      const again = Hub.handTaskOver(id, held.id, undefined, 'again'); assert.equal(again.ok, false, `no seat to hand it to: ${again.seat}`);
      assert.equal(J(id).tasks[0].workerOverride?.executionRoleId, 'impl2', 'still on the second writer'); assert.deepEqual(J(id).tasks[0].handedFrom, ['impl']);
      assert.equal(Hub.handTaskOver(id, held.id, 'impl', 'back').ok, false, 'and asking for the first by name is refused');
      /* the stop for a task now on the second writer offers no hand-over (every writer has had it) */
      const stopBack = Stops.stopOf(J(id), { ...J(id).tasks[0], status: 'todo', holdpoint: { kind: 'waiting-owner', reason: 'Turns per task reached: 2 turns', at: 1 } as never });
      assert.ok(!stopBack!.choices.some(c => c.id === 'hand-over'), JSON.stringify(stopBack!.choices.map(c => c.id)));
    } finally { await r.cleanup(); }
  });

  await provesAsync({ claim, id: ID('f2_cost_aware_failover_hands_a_turn_stopped_task_on_by_itself'), evidence: ['production-callsite', 'wire-request', 'production-behavior'],
    sourceRef: 'hub.tryAutoFailover (cost-aware) → isTurnStop → handTaskOver → runJob → the second seat continues from the notes' }, async () => {
    const r = rig({ plan: planOf([TASK1]), scripts: [editing()] });
    try {
      const id = await planJob(r, { ...F_LIMITS, buildCrew: { enabled: true, autoFailover: true, recoveryPolicy: 'cost-aware' } }); await approve(r, id, 20);
      assert.equal(Hub.effectiveFailover(J(id).settings), 'cost-aware');
      await until2(id, 'the task was held at its turns', heldAt(id)); await settled(id);
      const notes = [...J(id).tasks[0].turnCarry!.notes], seatWires = r.prov.seat().length;
      const res = await Hub.tryAutoFailover(r.engine.deps, id, CATALOGS);
      assert.equal(res.started, true, res.reason); const handed = J(id).tasks[0];
      assert.deepEqual(handed.handedFrom, ['impl'], `the hand-over is handTaskOver's (a failover of a paused task resumed it with the turn count at its limit): ${res.reason}`);
      assert.equal(handed.turnCarry?.turns, 0, 'a fresh set of turns for the second writer (else it stops at once: "Turns per task reached: 2 turns")');
      await until2(id, 'the second writer finished the task', () => J(id).tasks[0].status === 'done');
      const t = J(id).tasks[0]; assert.deepEqual(t.handedFrom, ['impl']); assert.equal(t.workerOverride?.executionRoleId, 'impl2');
      const fresh = r.prov.seat().slice(seatWires); assert.ok(fresh.length >= 1 && fresh.every(w => w.provider === 'openai'), 'the rest ran on the second writer\'s provider');
      const text = flat(fresh[0].body); assert.match(text, /CONTINUING THIS TASK: this is turn 1 of up to 2/, 'a fresh set of turns'); assert.ok(text.includes(notes.at(-1)!.slice(0, 120)), 'from the first seat\'s latest report');
      assert.equal(t.holdpoint, undefined);
    } finally { await r.cleanup(); }
  });
} finally { for (const dir of fixtures) rmSync(dir, { recursive: true, force: true }); }

void [copyFileSync, existsSync, mkdirSync, rmSync, dirname, join, fixtures, agreeSheet, loadSheetFacts, openSheet, briefLines, makeBrief, integrationJob, makeRunRoundtableSpeaker, connections, until, repositoryJobRig, J, SETTINGS, greenWithIntegration, Carry];
finishEvidenceSuite('v6885-s4-gate0');
