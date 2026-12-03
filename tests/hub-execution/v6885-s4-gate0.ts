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

void [copyFileSync, existsSync, mkdirSync, rmSync, dirname, join, fixtures, agreeSheet, loadSheetFacts, openSheet, briefLines, makeBrief, integrationJob, makeRunRoundtableSpeaker, connections, until, repositoryJobRig, J, SETTINGS, greenWithIntegration, Carry];
finishEvidenceSuite('v6885-s4-gate0');
