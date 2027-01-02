// v6.8.8.5 Gate L: every limit a repository job can hit, said once (src/utils/hubJobLimits.ts), and what a held task is (src/utils/hubStops.ts).
// Unit level, $0: no provider, no network, no clock. Covers jobLimits / setLimit / spendRule / limitRows, TurnBudget, judgeTurn / carryText /
// storedCarry, turnEndOf, namedFiles / taskToolPlan / taskFit on the real plan's task 1, taskInputChars, stopOf, hubShell needsYou / primaryAction,
// and modelIntake's tools essential.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { ensureJobsLoaded, setJobs, newJob, deriveJobPhase, type HubJob, type HubTask } from '../../src/utils/hub';
import {
  LIMIT_CHOICES, DEFAULT_TOOL_CALLS_PER_TURN, DEFAULT_TURNS_PER_TASK, DEFAULT_CI_WAIT_MINUTES, CARRY_KEEP_CHARS, ENGINE_ROUND_MARGIN,
  jobLimits, setLimit, spendRule, spendLine, limitRows, TurnBudget, judgeTurn, carryText, storedCarry, turnEndOf, namedFiles, taskToolPlan, taskFit, taskInputChars,
  plannerLimitsText, seatBudgetText, limitsSummary,
} from '../../src/utils/hubJobLimits';
import { stopOf, ownerStops } from '../../src/utils/hubStops';
import { jobActions } from '../../src/utils/hubJobActions';
import { primaryAction, needsYou, type PrimaryContext } from '../../src/utils/hubShell';
import { StreamStallError } from '../../src/utils/streamWatchdog';
import { newDefaultPosture } from '../../src/utils/spendPosture';
import { ESSENTIALS, integrationBrief, essentialsMissing, factsChecklist } from '../../src/utils/modelIntake';
import { role } from '../support/fixtures';
import { proves, finishEvidenceSuite } from '../support/evidence';

await ensureJobsLoaded(); setJobs([]);
const claim = undefined as never;
const ID = (s: string) => `v6885.l.${s}`;

const task = (id: string, over: Partial<HubTask> = {}): HubTask => ({ id, title: id, detail: 'Do it.', roleId: 'w', status: 'todo', dependsOn: [], createdBy: 'lead', order: 0, spendUsd: 0, ...over });
function job(name: string, over: Partial<HubJob> = {}): HubJob {
  const j = newJob(name, '', 'Make a small page.', { output: 'job', maxParallel: 1, reviewPolicy: 'final-output', jobCeilingUsd: 2, spendPosture: newDefaultPosture(2) } as never);
  j.roles = [role('lead', 'kimi', 'kimi-k3', { kind: 'lead', name: 'Lead' }), role('w', 'kimi', 'kimi-k2.6', { name: 'Writer' })];
  return { ...j, ...over };
}
const ctx = (j: HubJob, over: Partial<PrimaryContext> = {}): PrimaryContext => ({ running: false, planning: false, phase: deriveJobPhase(j), review: null, hasResult: false, resultOpen: false, ...over });
const patch = (j: HubJob, p: Partial<HubJob['settings']>): HubJob => ({ ...j, settings: { ...j.settings, ...p } });
const REPORT = 'I read the three files and the change is complete: the registry names the model, the capability rules are explicit and the price row is in the log.';
const budgetOf = (calls: number, perTurn = 4) => { const b = new TurnBudget(perTurn, 1, 4); for (let i = 0; i < calls; i++) b.record('read_file', `f${i}.ts`, `result ${i}`); return b; };
const held = (kind: string, reason: string, over: Partial<HubTask> = {}) => task('A', { title: 'Read the facts', holdpoint: { kind, reason, at: 1 } as never, ...over });

// The real plan's task 1 (job_mx6e5hh4_xgr2, "Integrate gemini-4-neon"), copied from the saved plan.
const TASK1 = {
  title: 'Read facts and map neighbours',
  detail: 'Read the attached wire-in-gemini-4-neon.md in full: the confirmed facts (id, limits, modalities, temperature, effort or thinking, tools, price rates, sources and dates). Use only those facts. Then read how the sibling Gemini 4 models (gemini-4-carbon, gemini-4-hydrogen, gemini-4-argon) are wired. Files: src/data/geminiArgonContract.ts (GEMINI_ARGON, GEMINI_CARBON, GEMINI_HYDROGEN, GEMINI_EXACT_CONTRACTS, geminiExact), src/utils/modelCapabilities.ts (temperatureFor, effortFor, GEMINI_THINKING_MATRIX, isGeminiAlias), src/utils/gemini.ts (FALLBACK_CHAT, pricing tables), src/utils/modelContract.ts, src/utils/toolCapabilities.ts, src/utils/appTools.ts, src/utils/exactPricing.ts, src/utils/pricingProvenance.ts, src/data/priceChangeLog.ts, src/data/modelLifecycleRegistry.ts, src/utils/hubRoster.ts, src/utils/incumbentProfiles.ts, src/utils/modelProfile.ts, src/data/integrationGrandfather.ts. Also read src/utils/modelIntegration.ts for every gap rule (name-rule-missing files, contract-profile-disagree fields, price-restated-mismatch, REQUEST_SHAPE_TESTS) and tests/exact-models/v6884-integration-gaps.ts. Report an ordered edit checklist naming each file and the exact place gemini-4-neon must be added, and flag any attached fact that is missing (do not infer it from a neighbour). Flag where function calling and structured outputs must be recorded the same way the other Gemini 4 models record them.',
};

proves({ claim, id: ID('defaults_and_settings'), evidence: 'production-behavior', sourceRef: 'hubJobLimits.jobLimits' }, () => {
  const l = jobLimits(job('a'));
  assert.equal(l.toolCallsPerTurn, 16); assert.equal(DEFAULT_TOOL_CALLS_PER_TURN, 16);
  assert.equal(l.turnsPerTask, 4); assert.equal(DEFAULT_TURNS_PER_TASK, 4);
  assert.equal(l.engineRounds, 18, 'the engine rounds are calls + 2'); assert.equal(ENGINE_ROUND_MARGIN, 2);
  assert.equal(l.ciWaitMinutes, 40); assert.equal(DEFAULT_CI_WAIT_MINUTES, 40);
  assert.equal(l.planTasksMax, 12);
  const set = jobLimits(patch(job('b'), { limits: { toolCallsPerTurn: 24, turnsPerTask: 6, ciWaitMinutes: 90 } } as never));
  assert.deepEqual([set.toolCallsPerTurn, set.turnsPerTask, set.engineRounds, set.ciWaitMinutes], [24, 6, 26, 90]);
  const bad = jobLimits(patch(job('c'), { limits: { toolCallsPerTurn: 0, turnsPerTask: 'many', ciWaitMinutes: -5 } } as never));
  assert.deepEqual([bad.toolCallsPerTurn, bad.turnsPerTask, bad.ciWaitMinutes], [16, 4, 40], 'values outside the choices fall back to the defaults');
  assert.match(limitsSummary(job('d')), /16 calls a turn · 4 turns a task/);
});

proves({ claim, id: ID('set_limit_holds_the_choices_and_spend_is_a_stop'), evidence: 'production-behavior', sourceRef: 'hubJobLimits.setLimit, spendRule, spendLine ← fullSendAuthority.spendingAuthority' }, () => {
  const j = job('a');
  assert.deepEqual(setLimit(j.settings, 'toolCallsPerTurn', 24), { limits: { toolCallsPerTurn: 24 } });
  assert.deepEqual((setLimit({ ...j.settings, limits: { turnsPerTask: 6 } } as never, 'toolCallsPerTurn', 32) as { limits: object }).limits, { turnsPerTask: 6, toolCallsPerTurn: 32 }, 'a patch keeps the other limits');
  assert.deepEqual(setLimit(j.settings, 'maxRepairs', 3), { maxRepairs: 3 });
  for (const [k, v] of [['toolCallsPerTurn', 13], ['turnsPerTask', 5], ['ciWaitMinutes', 30], ['maxRepairs', 9]] as const) assert.throws(() => setLimit(j.settings, k, v), /must be one of/, `${k} ${v}`);
  assert.throws(() => setLimit(j.settings, 'jobCeilingUsd', -1), /must be one of/, 'spend takes any amount but not a negative one');
  assert.doesNotThrow(() => setLimit(j.settings, 'jobCeilingUsd', 3));
  // The new-default Advisory posture is an alert only (the broker enforces 0 under Advisory).
  const advisory = job('adv');
  assert.equal(spendRule(advisory).stops, false); assert.equal(spendRule(advisory).usd, 2);
  assert.match(spendLine(advisory), /an alert only/); assert.match(spendLine(advisory), /Spend target \$2\.00/);
  // The sheet's limit writes a hard user-selected posture: the job stops.
  const hard = patch(advisory, setLimit(advisory.settings, 'jobCeilingUsd', 2));
  assert.equal(hard.settings.spendPosture?.mode, 'hard'); assert.equal(hard.settings.spendPosture?.origin, 'user-selection');
  assert.equal(spendRule(hard).stops, true); assert.equal(spendRule(hard).usd, 2);
  assert.match(spendLine(hard), /Spend limit \$2\.00/); assert.match(spendLine(hard), /the job stops/);
  assert.equal(jobLimits(hard).spendStops, true);
});

proves({ claim, id: ID('limit_rows'), evidence: 'production-behavior', sourceRef: 'hubJobLimits.limitRows, plannerLimitsText, seatBudgetText' }, () => {
  const rows = limitRows(job('a'));
  const owner = rows.filter(r => r.ownerSets);
  assert.deepEqual(owner.map(r => r.key).sort(), ['ciWaitMinutes', 'jobCeilingUsd', 'maxRepairs', 'seatUsd', 'toolCallsPerTurn', 'turnsPerTask']);
  for (const r of owner) {
    assert.ok(r.choices && r.choices.length > 0, `${r.key} has choices`);
    assert.equal(typeof r.current, 'number', `${r.key} has a current value`);
    assert.deepEqual([...r.choices!], [...LIMIT_CHOICES[r.key as keyof typeof LIMIT_CHOICES]]);
    assert.ok(r.whenHit.length > 20, `${r.key} says what happens`);
  }
  assert.equal(owner.find(r => r.key === 'toolCallsPerTurn')!.current, 16);
  const rest = rows.filter(r => !r.ownerSets).map(r => r.key);
  for (const k of ['toolResultChars', 'outputTokens', 'streamIdle', 'publisherReadWait', 'planTasks']) assert.ok(rest.includes(k as never), `the ${k} row exists`);
  assert.ok(rows.filter(r => !r.ownerSets).every(r => r.choices === undefined && r.current === undefined));
  assert.match(rows.find(r => r.key === 'jobCeilingUsd')!.whenHit, /alert only/);
  assert.match(plannerLimitsText(job('a')), /at most 16 tool calls/); assert.match(plannerLimitsText(job('a')), /64 calls/);
  assert.match(seatBudgetText(job('a')), /16 tool calls/); assert.match(seatBudgetText(job('a')), /REMAINING:/);
});

proves({ claim, id: ID('turn_budget_notes_and_refusal'), evidence: 'production-behavior', sourceRef: 'hubJobLimits.TurnBudget' }, () => {
  const b = new TurnBudget(4, 1, 4);
  assert.equal(b.record('read_file', 'a', 'r'), '', 'no note with calls to spare');
  assert.match(b.record('read_file', 'b', 'r'), /2 tool calls are left in this turn of 4/, 'a note at two left');
  assert.equal(b.record('read_file', 'c', 'r'), '', 'none at one left');
  assert.equal(b.spent, false);
  assert.match(b.record('read_file', 'd', 'r'), /last tool call of this turn/, 'a note at none left');
  assert.equal(b.spent, true); assert.equal(b.used, 4);
  assert.equal(b.refused, 0);
  assert.match(b.refusal(), /^Not run: this turn's 4 tool calls are used/); assert.match(b.refusal(), /REMAINING:/);
  assert.equal(b.refused, 2, 'each refusal is counted');
  assert.equal(b.used, 4, 'a refused call is not recorded');
});

proves({ claim, id: ID('judge_turn'), evidence: 'production-behavior', sourceRef: 'hubJobLimits.judgeTurn' }, () => {
  assert.deepEqual(judgeTurn({ text: REPORT, budget: budgetOf(2) }), { done: true }, 'a normal finish is done');
  assert.deepEqual(judgeTurn({ text: REPORT, budget: budgetOf(4) }), { done: true }, 'spent, with a usable report and nothing remaining: done');
  const rem = judgeTurn({ text: `${REPORT}\nREMAINING: the price rows`, budget: budgetOf(4) });
  assert.equal(rem.done, false);
  if (!rem.done) { assert.equal(rem.carry.turns, 1); assert.equal(rem.carry.why, 'tool-calls'); assert.equal(rem.carry.notes.length, 1); assert.match(rem.carry.notes[0], /REMAINING: the price rows/); assert.equal(rem.carry.results, '', 'with notes, the results are not carried'); assert.equal(rem.carry.calls.length, 4); }
  const empty = judgeTurn({ text: '', budget: budgetOf(4) });
  assert.equal(empty.done, false);
  if (!empty.done) { assert.deepEqual(empty.carry.notes, []); assert.match(empty.carry.results, /result 0/); assert.match(empty.carry.results, /result 3/, 'with no report, what it read is carried'); }
  const cut = judgeTurn({ text: REPORT, budget: budgetOf(1), ended: 'truncated' });
  assert.equal(cut.done, false, 'a truncated turn always continues'); if (!cut.done) assert.equal(cut.carry.why, 'truncated');
  const stalled = judgeTurn({ text: '', budget: budgetOf(2), ended: 'stalled' });
  assert.equal(stalled.done, false); if (!stalled.done) assert.match(stalled.carry.results, /result 1/);
  const second = judgeTurn({ text: `${REPORT}\nREMAINING: more`, budget: budgetOf(4), prior: (rem as { carry: never }).carry });
  assert.equal(second.done, false); if (!second.done) { assert.equal(second.carry.turns, 2); assert.equal(second.carry.notes.length, 2); assert.equal(second.carry.calls.length, 8); }
});

proves({ claim, id: ID('carry_text_and_stored_carry'), evidence: 'production-behavior', sourceRef: 'hubJobLimits.carryText, storedCarry' }, () => {
  const big = judgeTurn({ text: '', budget: (() => { const b = new TurnBudget(3, 1, 4); for (let i = 0; i < 3; i++) b.record('read_file', `f${i}.ts`, `body${i} ${'y'.repeat(40_000)}`); return b; })() });
  assert.equal(big.done, false); if (big.done) return;
  const text = carryText(big.carry, { turnsPerTask: 4 });
  assert.match(text, /CONTINUING THIS TASK/); assert.match(text, /turn 2 of up to 4/);
  assert.match(text, /TOOL CALLS ALREADY MADE \(3\)/); assert.match(text, /read_file f0\.ts/); assert.match(text, /WHAT THOSE CALLS RETURNED/); assert.match(text, /body2/);
  const withNotes = judgeTurn({ text: `${REPORT}\nREMAINING: x`, budget: budgetOf(4) });
  if (!withNotes.done) { const t = carryText(withNotes.carry, { turnsPerTask: 4 }); assert.match(t, /YOUR NOTES SO FAR/); assert.doesNotMatch(t, /WHAT THOSE CALLS RETURNED/); }
  const kept = storedCarry(big.carry);
  assert.ok(big.carry.results.length > CARRY_KEEP_CHARS, 'the carried results are longer than what is stored');
  assert.ok(kept.notes.join('').length + kept.calls.join('').length + kept.results.length <= CARRY_KEEP_CHARS, 'what is stored is held to CARRY_KEEP_CHARS');
  assert.deepEqual(kept.calls, big.carry.calls, 'the calls are kept whole');
});

proves({ claim, id: ID('turn_end_of'), evidence: 'production-behavior', sourceRef: 'hubJobLimits.turnEndOf' }, () => {
  assert.equal(turnEndOf(new StreamStallError(180)), 'stalled');
  assert.equal(turnEndOf(new Error('Gemini kept requesting tools after the round limit was reached.')), 'tool-ceiling');
  assert.equal(turnEndOf(new Error('truncated: max_output_tokens')), 'truncated');
  assert.equal(turnEndOf(Object.assign(new Error('The operation was aborted'), { name: 'AbortError' })), null);
  assert.equal(turnEndOf(new Error('401 unauthorized')), null);
});

proves({ claim, id: ID('named_files_tool_plan_and_fit'), evidence: 'production-behavior', sourceRef: 'hubJobLimits.namedFiles, taskToolPlan, taskFit' }, () => {
  const files = namedFiles(TASK1, ['wire-in-gemini-4-neon.md']);
  assert.ok(files.length >= 16 && files.length <= 18, `task 1 names about 16-17 files (got ${files.length})`);
  assert.ok(files.includes('src/utils/gemini.ts') && files.includes('src/data/priceChangeLog.ts') && files.includes('wire-in-gemini-4-neon.md'));
  assert.equal(new Set(files).size, files.length);
  const plan = taskToolPlan(TASK1, false, ['wire-in-gemini-4-neon.md']);
  assert.equal(plan.files, files.length); assert.equal(plan.calls, files.length * 2 + 1);
  assert.equal(taskToolPlan(TASK1, true, ['wire-in-gemini-4-neon.md']).calls, plan.calls, 'a writer needs the same calls: its edit replaces a second read');
  assert.equal(taskToolPlan({ title: 'Say hello', detail: 'No files.' }, false).calls, 3, 'at least three calls');
  const fit = taskFit(job('a'), TASK1, false, ['wire-in-gemini-4-neon.md']);
  assert.equal(fit.fits, true); assert.equal(fit.capacity, 64); assert.equal(fit.reason, undefined);
  assert.ok(fit.turns <= 4);
  const many = { title: 'Read everything', detail: `Files: ${Array.from({ length: 70 }, (_, i) => `src/area${i}/file${i}.ts`).join(', ')}.` };
  const no = taskFit(job('a'), many, false);
  assert.equal(no.fits, false); assert.equal(no.files, 70);
  assert.match(no.reason ?? '', /Turns per task/); assert.match(no.reason ?? '', /70 files/);
  assert.equal(taskFit(patch(job('a'), { limits: { turnsPerTask: 8 } } as never), many, false).fits, true, '70 files fit 16 x 8 = 128 calls');
});

proves({ claim, id: ID('task_input_chars'), evidence: 'production-behavior', sourceRef: 'hubJobLimits.taskInputChars' }, () => {
  const at = (calls: number, perTurn: number) => taskInputChars({ promptChars: 10_000, calls, perTurn });
  const a = at(4, 100).inputChars, b = at(8, 100).inputChars, c = at(16, 100).inputChars;
  assert.ok(b > 2 * a && c > 2 * b, `input grows faster than linearly with calls in one turn (${a}, ${b}, ${c})`);
  const one = at(32, 32), split = at(32, 16);
  assert.equal(one.turns, 1); assert.equal(split.turns, 2);
  assert.ok(split.inputChars < one.inputChars, `splitting across turns costs less input (${split.inputChars} < ${one.inputChars})`);
  assert.equal(at(0, 16).requests, 1, 'a task with no calls is one request');
});

proves({ claim, id: ID('stops'), evidence: 'production-behavior', sourceRef: 'hubStops.stopOf, ownerStops' }, () => {
  const j = job('a');
  const turns = stopOf(j, held('waiting-owner', 'Turns per task reached: 4 turns (64 tool calls) and the task is not finished.', { turnCarry: { turns: 4, why: 'tool-calls', notes: [], calls: ['read_file a.ts (10 characters)'], results: '' } }))!;
  /* v6.8.8.5 session 4 (Gate 0.2): a turn stop is never a dead end. A task with no report of its own left is offered "Accept what is written" first, the Lead can re-split it, and with one writer in the crew there is no seat to hand it to. */
  assert.deepEqual(turns.choices.map(c => c.id), ['accept-written', 'more-turns', 'resplit', 'stop-job']);
  assert.equal(turns.choices.find(c => c.id === 'more-turns')!.value, 6, 'more turns is the next choice above the current one');
  assert.match(turns.text, /used its 4 turns/);
  const eight = stopOf(patch(j, { limits: { turnsPerTask: 8 } } as never), held('waiting-owner', 'Turns per task reached'))!;
  assert.deepEqual(eight.choices.map(c => c.id), ['accept-written', 'resplit', 'stop-job'], 'no larger choice: no more turns, but never only "Stop the job" (it was the only one before session 4)');
  const spend = stopOf(j, held('waiting-spend', 'would pass the job ceiling'))!;
  assert.deepEqual(spend.choices.map(c => c.id), ['raise-spend', 'stop-job']); assert.equal(spend.choices[0].value, 5); assert.match(spend.text, /\$2\.00/);
  /* v6.9 s7: the raise has room for the refused request, over what is spent and held; with no such choice the stop says what it takes and where to set it. */
  const refused = (spent: number, estimatedUsd: number, ceilingUsd = 2, seat = '') => stopOf({ ...patch(j, { jobCeilingUsd: ceilingUsd } as never), totalUsd: spent, spendByRole: seat ? { [seat]: spent } : {} },
    task('A', { status: 'blocked', blockerClass: 'spend-policy', spendPolicy: { kind: 'ceiling-exceeded', budgetId: `hub:${j.id}:${seat ? `role:${seat}` : 'job'}`, estimatedUsd, remainingUsd: Math.max(0, ceilingUsd - spent), ceilingUsd, requestSent: false, at: 1 } }))!;
  const raise = (...a: Parameters<typeof refused>) => refused(...a).choices.find(c => c.id === 'raise-spend')?.value;
  assert.equal(raise(1.95, 0.11), 5); assert.equal(raise(4.89, 0.11), 5, 'exactly enough is enough'); assert.equal(raise(4.9, 0.11), 10, 'one press, not two'); assert.equal(raise(1.2, 9), 20);
  assert.equal(raise(4.9, 0.11, 2, 'w'), 10, "a seat's wallet rises with it");
  const beyond = refused(19.95, 0.4, 10); assert.deepEqual(beyond.choices.map(c => c.id), ['stop-job']); assert.match(beyond.text, /It needs a limit of \$20\.35, more than the choices here: set it in Review spend ceiling\.$/);
  const generic = stopOf(j, held('waiting-owner', 'asks; checkpoint retained.'))!;
  assert.deepEqual(generic.choices.map(c => c.id), ['continue', 'stop-job']); assert.doesNotMatch(generic.text, /checkpoint retained/);
  assert.equal(stopOf(j, held('paused-safely', 'paused')) !== null, true);
  assert.equal(stopOf(j, held('recovering', 'recovering')), null, 'only held kinds are stops');
  const asking = task('A', { status: 'doing', holdpoint: { kind: 'waiting-owner', reason: 'asks', at: 1 } as never });
  assert.equal(stopOf(j, asking), null, 'a task doing, with an ask_owner question, is not a stop');
  assert.equal(ownerStops({ ...j, tasks: [asking] }).length, 0);
  assert.equal(ownerStops({ ...j, tasks: [asking, held('waiting-owner', 'asks')] }).length, 1);
});

proves({ claim, id: ID('shell_needs_you_and_primary'), evidence: 'production-behavior', sourceRef: 'hubShell.needsYou, primaryAction' }, () => {
  const j = job('Held job', { status: 'running', consentAt: 1, tasks: [held('waiting-owner', 'Turns per task reached')] });
  const items = needsYou([j], x => deriveJobPhase(x));
  assert.equal(items[0]?.kind, 'stop'); assert.equal(items[0]?.count, 1);
  assert.ok(!items.some(i => i.kind === 'question'), 'a held task is a stop, not a question');
  const p = primaryAction(j, jobActions(j, {}), ctx(j));
  assert.equal(p?.kind, 'resolve-stop'); assert.equal(p?.taskId, 'A'); assert.equal(p?.enabled, true);
  const asked = job('Asked job', { status: 'running', consentAt: 1, tasks: [task('A', { status: 'doing' })], thread: [{ id: 'q1', at: 1, kind: 'question', roleId: 'w', taskId: 'A', text: 'Which colour?', status: 'open' }] });
  assert.equal(needsYou([asked], x => deriveJobPhase(x))[0]?.kind, 'question', 'a real question stays a question');
});

/* v6.8.8.12 s3 (A2, rule 19): "Mark ready" no longer waits for tools (no provider page need state them); the fact is still shown as
   not known and still goes to the builder, so it is not dropped. */
proves({ claim, id: ID('intake_tools_shown_and_briefed_not_essential'), evidence: 'production-behavior', sourceRef: 'modelIntake.ESSENTIALS, essentialsMissing, factsChecklistLines' }, () => {
  assert.equal((ESSENTIALS as readonly string[]).includes('tools'), false);
  const m = { provider: 'openai' as const, model: 'gpt-zz-unlisted-9' };
  assert.equal(factsChecklist(m).find(f => f.id === 'tools')?.known, false);
  assert.equal(essentialsMissing(m).includes('Tools'), false, 'not knowing its tools holds nothing back');
  for (const label of ['Price', 'Context window', 'Longest reply', 'Thinking controls']) assert.ok(essentialsMissing(m).includes(label), `${label} still does`);
  assert.match(integrationBrief(m), /- Tools: NOT KNOWN YET/, 'the builder is still told to find it');
});

finishEvidenceSuite('v6885-gate-l-limits');
