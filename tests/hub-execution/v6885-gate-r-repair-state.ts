// v6.8.8.5 session 2, Gate R (R2, R3): repair state said as it is.
// Cause (Ty's Mac, 12-02, job_mx6nj1lw_072l "Integrate gemini-4-neon"): after Repairs was raised from 2 to 3 after Go, the plan's
// fingerprint moved, the job read as unapproved, and the repair "Repair again" queued never ran; the card read "after 3 repairs" and
// "The repair limit is reached (3 of 3)" with the third not yet run; "Repair again" read "est $1.31" for repairs that had cost $0.21 and
// $0.24; "checks failed · your call" showed while automatic repairs ran; a CI receipt's link read "Open the draft pull request".
// Unit level, $0: no provider, no network, no clock (every `now` is passed). Covers hubRepairLimit (repairsIn, priorRepairCostUsd,
// nextRepairLimit), hubRepair.repairCeiling, hubNextStep (verificationDecision, decisionTask, repairingNow), hubStops.stopOf,
// hubShell (jobStatusSentence, needsYou), hub.ts (updateJobLimit keeps an approval matching, continueProblem), hubBuildThread's link
// labels and hubThread's delivered-note title.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { ensureJobsLoaded, setJobs, getJobs, newJob, patchJob, planFingerprint, updateJobLimit, continueProblem, canContinueJob, type HubJob, type HubTask } from '../../src/utils/hub';
import { repairsIn, priorRepairCostUsd, nextRepairLimit } from '../../src/utils/hubRepairLimit';
import { repairCeiling } from '../../src/utils/hubRepair';
import { verificationDecision, decisionTask, repairingNow } from '../../src/utils/hubNextStep';
import { LIMIT_CHOICES } from '../../src/utils/hubJobLimits';
import { stopOf } from '../../src/utils/hubStops';
import { jobStatusSentence, needsYou } from '../../src/utils/hubShell';
import { buildThreadEntries } from '../../src/utils/hubBuildThread';
import { jobThread } from '../../src/utils/hubThread';
import { fmtUsd } from '../../src/utils/hubCost';
import { newDefaultPosture } from '../../src/utils/spendPosture';
import { role } from '../support/fixtures';
import { proves, finishEvidenceSuite } from '../support/evidence';

await ensureJobsLoaded(); setJobs([]);
const claim = undefined as never;
const ID = (s: string) => `v6885.r2.${s}`;
const T0 = Date.UTC(2026, 11, 2, 15, 0);   // the Go of job_mx6nj1lw_072l; every time below is a fixed offset from it
const TITLE = 'Integrate gemini-4-neon';

const task = (id: string, over: Partial<HubTask> = {}): HubTask => ({ id, title: id, detail: 'Do it.', roleId: 'w', status: 'todo', dependsOn: [], createdBy: 'lead', order: 0, spendUsd: 0, ...over });
function job(over: Partial<HubJob> = {}, maxRepairs = 3): HubJob {
  const j = newJob(TITLE, '', 'Integrate gemini-4-neon.', { output: 'job', maxParallel: 1, reviewPolicy: 'final-output', jobCeilingUsd: 5, spendPosture: newDefaultPosture(5), maxRepairs } as never);
  j.roles = [role('lead', 'anthropic', 'claude-sonnet-5-5', { kind: 'lead', name: 'Lead' }), role('w', 'gpt', 'gpt-6.1-sol', { name: 'Writer' })];
  return { ...j, ...over };
}
const failedChecks = [{ kind: 'script', target: 'ci:a1b2c3d4e5', passed: false, detail: 'Failed on your CI Mac.' }] as never;
/** The writer task, in review with its checks failed (CI's), the way the saved job held it. */
const writer = (over: Partial<HubTask> = {}) => task('W', { title: TITLE, status: 'review', startedAt: T0, finishedAt: T0 + 60_000, attempts: 1, verification: 'failed', checkResults: failedChecks, producedFiles: ['src/data/exactModelContracts.ts'], ...over });
/** A repair of W: n-th, as the saved job had them. */
const repair = (n: number, over: Partial<HubTask> = {}) => task(`R${n}`, { title: `${TITLE} (repair ${n})`, repairOfTaskId: 'W', repairRootTaskId: 'W', repairGeneration: n, ...over });
const ran = (n: number, spend: number, over: Partial<HubTask> = {}) => repair(n, { status: 'done', startedAt: T0 + n * 600_000, finishedAt: T0 + n * 600_000 + 120_000, attempts: 1, spendUsd: spend, ...over });
const ceiling = (n: number, max: number, spend: number) => repair(n, { status: 'blocked', blockerClass: 'verification', note: `Repair ceiling reached (${n}/${max})`, blockedReason: `Repair ceiling reached (${n}/${max})`, startedAt: T0 + n * 600_000, finishedAt: T0 + n * 600_000 + 120_000, attempts: 1, spendUsd: spend });
/** What the two finished repairs cost on average, as the card words it ($0.24 and $0.21). */
const EARLIER = (0.24 + 0.21) / 2;
const queued = (n: number, over: Partial<HubTask> = {}) => repair(n, { status: 'todo', ...over });

proves({ claim, id: ID('repairs_in_counts_a_queued_repair_as_queued_not_used'), evidence: 'production-behavior', sourceRef: 'hubRepairLimit.repairsIn' }, () => {
  const w = writer();
  assert.deepEqual(repairsIn([w], w), { used: 0, queued: 0 }, 'a task with no repair');
  const two = repairsIn([w, ran(1, 0.24), ceiling(2, 2, 0.21)], w); assert.deepEqual([two.used, two.queued], [2, 0], 'two that ran (one finished, one blocked at the ceiling) are used');
  const three = repairsIn([w, ran(1, 0.24), ceiling(2, 2, 0.21), queued(3)], w);
  assert.deepEqual([three.used, three.queued, three.queuedTask?.id], [2, 1, 'R3'], 'the third, never started, is queued: it is not counted as used (the card read "after 3 repairs")');
  const started = repairsIn([w, ran(1, 0.24), queued(2, { startedAt: T0 + 5 })], w); assert.deepEqual([started.used, started.queued], [2, 0], 'a todo repair that has started is used (it was resumed, not waiting)');
  const retried = repairsIn([w, queued(1, { attempts: 1 })], w); assert.deepEqual([retried.used, retried.queued], [1, 0], 'a repair with an attempt on record has run');
  const fromRepair = repairsIn([w, ran(1, 0.24), queued(2)], ran(1, 0.24)); assert.deepEqual([fromRepair.used, fromRepair.queued], [1, 1], 'asked from a repair task, it counts the same lineage (the root\'s)');
  const other = task('X', { repairOfTaskId: 'Z', repairRootTaskId: 'Z' });
  assert.deepEqual(repairsIn([w, ran(1, 0.1), other], w), { used: 1, queued: 0 }, 'another task\'s repair is not this lineage\'s');
});

proves({ claim, id: ID('prior_repair_cost_and_next_limit'), evidence: 'production-behavior', sourceRef: 'hubRepairLimit.priorRepairCostUsd, nextRepairLimit' }, () => {
  const tasks = [writer({ spendUsd: 0.9 }), ran(1, 0.24), ceiling(2, 2, 0.21), queued(3)];
  assert.equal(Math.round((priorRepairCostUsd(tasks) ?? NaN) * 1000) / 1000, 0.225, 'the mean of the repairs that finished with a cost ($0.24 and $0.21), not the writer\'s or the queued one');
  assert.equal(priorRepairCostUsd([writer(), queued(1)]), undefined, 'with no finished repair there is no prior cost');
  assert.equal(priorRepairCostUsd([writer(), ran(1, 0)]), undefined, 'a repair that cost nothing is not a price');
  assert.deepEqual([0, 1, 2, 3, 4, 5].map(n => nextRepairLimit(n, LIMIT_CHOICES.maxRepairs)), [1, 2, 3, 4, 5, undefined], 'the next choice above what was used; none at the top');
  assert.deepEqual([...LIMIT_CHOICES.maxRepairs], [0, 1, 2, 3, 4, 5], 'Repairs can be raised to 5');
});

proves({ claim, id: ID('repair_ceiling_ignores_a_helpers_copied_limit'), evidence: 'production-behavior', sourceRef: 'hubRepair.repairCeiling' }, () => {
  /* A repair helper carried the limit in force when it was queued (maxRepairs: 2); that copy outranked the owner's 3. */
  assert.equal(repairCeiling(repair(2, { maxRepairs: 2 }), 3), 3, 'the owner\'s limit governs a repair helper');
  assert.equal(repairCeiling(writer({ maxRepairs: 1 }), 3), 1, 'a planned task\'s own limit is kept');
  assert.equal(repairCeiling(writer(), 3), 3); assert.equal(repairCeiling(writer(), undefined), 2, 'the default when nothing is set');
  assert.equal(repairCeiling(repair(1, { maxRepairs: 0 }), undefined), 2, 'a helper\'s copy is ignored when the job has no limit too');
});

proves({ claim, id: ID('decision_says_a_queued_repair_has_not_run_and_the_estimate_is_from_earlier_repairs'), evidence: 'production-behavior', sourceRef: 'hubNextStep.verificationDecision' }, () => {
  const j = job({ status: 'stopped', consentAt: T0, startedAt: T0, tasks: [writer({ spendUsd: 0.9, estimateUsd: 1.31 }), ran(1, 0.24), ceiling(2, 2, 0.21), queued(3, { maxRepairs: 2 })] });
  const d = verificationDecision(j)!;
  assert.equal(d.taskId, 'W'); assert.equal(d.repairs, 2, 'two repairs used, not three'); assert.equal(d.maxRepairs, 3, 'the owner\'s 3, not the helper\'s copy of 2'); assert.equal(d.queued, 1);
  assert.match(d.sentence, /after 2 repairs$/, `the sentence counts used repairs: ${d.sentence}`);
  assert.equal(d.repair.enabled, false); assert.match(d.repair.reason!, /Repair 3 of 3 is queued and has not run yet/, `a queued repair is said as that: ${d.repair.reason}`);
  assert.doesNotMatch(d.repair.reason!, /limit is reached/, 'it is not the limit');
  assert.equal(d.allowMore, undefined, 'no "allow one more" beside a repair that has not run');
  assert.equal(d.repair.estimate, `est ${fmtUsd(EARLIER)} (earlier repairs)`, `the estimate reads the job\'s own repairs, not the $1.31 estimate of the whole task: ${d.repair.estimate}`);
});

proves({ claim, id: ID('decision_at_the_limit_offers_one_more_repair_with_the_next_value'), evidence: 'production-behavior', sourceRef: 'hubNextStep.verificationDecision (allowMore)' }, () => {
  const atTwo = job({ status: 'stopped', consentAt: T0, tasks: [writer(), ran(1, 0.24), ceiling(2, 2, 0.21)] }, 2);
  const d = verificationDecision(atTwo)!;
  assert.deepEqual([d.repairs, d.maxRepairs, d.queued], [2, 2, undefined]);
  assert.equal(d.repair.enabled, false); assert.match(d.repair.reason!, /^The repair limit is reached \(2 of 2\)\. Allow one more repair, or revise the plan\.$/);
  assert.deepEqual(d.allowMore, { value: 3, label: `Allow one more repair · est ${fmtUsd(EARLIER)}` }, 'raises Repairs to the next choice, 3, and says what it will cost from the earlier repairs');
  const atFour = job({ status: 'stopped', consentAt: T0, tasks: [writer(), ran(1, 0.1), ran(2, 0.1), ran(3, 0.1), ran(4, 0.1)] }, 4);
  assert.equal(verificationDecision(atFour)!.allowMore?.value, 5, 'from 4 it offers 5');
  const atFive = job({ status: 'stopped', consentAt: T0, tasks: [writer(), ran(1, 0.1), ran(2, 0.1), ran(3, 0.1), ran(4, 0.1), ran(5, 0.1)] }, 5);
  const top = verificationDecision(atFive)!; assert.equal(top.allowMore, undefined, 'at the top of the choices there is nothing to allow'); assert.match(top.repair.reason!, /^The repair limit is reached \(5 of 5\)\. Revise the plan\.$/);
  assert.equal(verificationDecision(atTwo, { busy: true })!.allowMore, undefined, 'not while the job is working');
  const room = verificationDecision(job({ status: 'stopped', consentAt: T0, tasks: [writer(), ran(1, 0.24)] }, 3))!;
  assert.equal(room.repair.enabled, true, 'under the limit a repair is offered'); assert.equal(room.allowMore, undefined);
});

proves({ claim, id: ID('decision_task_skips_a_lineage_the_hub_is_repairing'), evidence: 'production-behavior', sourceRef: 'hubNextStep.decisionTask, repairUnderway' }, () => {
  const todo = job({ tasks: [writer(), ran(1, 0.24), queued(2)] });
  assert.equal(decisionTask(todo, true), undefined, 'busy, with the repair queued: the Hub is repairing on its own, it is not the owner\'s decision');
  assert.equal(decisionTask(todo, false)?.id, 'W', 'not busy: the owner sees the decision (the card says the repair is queued and why it has not run)');
  assert.equal(decisionTask(todo)?.id, 'W', 'busy defaults to false');
  const doing = job({ tasks: [writer(), ran(1, 0.24), repair(2, { status: 'doing', startedAt: T0 + 7 })] });
  assert.equal(decisionTask(doing, true), undefined, 'a repair that is running is skipped when busy'); assert.equal(decisionTask(doing, false), undefined, 'and when not busy (a running repair is never the owner\'s call)');
  assert.equal(decisionTask(job({ tasks: [writer(), ran(1, 0.24)] }), true)?.id, 'W', 'with no repair under way it is the owner\'s call');
  const phase = (x: HubJob, p: 'running' | 'stopped') => needsYou([x], () => p).map(i => i.kind);
  assert.deepEqual(phase(todo, 'running'), [], '"Needs you" does not show while the Hub repairs on its own');
  assert.deepEqual(phase(todo, 'stopped'), ['decision'], 'it shows once the job is not running');
});

proves({ claim, id: ID('repairing_on_its_own_is_said_with_the_count'), evidence: 'production-behavior', sourceRef: 'hubNextStep.repairingNow, hubShell.jobStatusSentence' }, () => {
  const j = job({ status: 'running', consentAt: T0, tasks: [writer(), ran(1, 0.24), repair(2, { status: 'doing', startedAt: T0 + 7, maxRepairs: 2 })] });
  assert.deepEqual(repairingNow(j), { generation: 2, of: 3, title: TITLE }, 'repair 2 of the owner\'s 3, named by the task it repairs');
  const sentence = jobStatusSentence(j, 'running');
  assert.ok(sentence.startsWith('Repairing on its own · repair 2 of 3 of “Integrate gemini-4-neon”'), `the header says it: ${sentence}`);
  const waiting = job({ status: 'running', consentAt: T0, tasks: [writer(), ran(1, 0.24), queued(2)] });
  assert.deepEqual(repairingNow(waiting), { generation: 2, of: 3, title: TITLE }, 'a queued repair is the next one');
  assert.equal(repairingNow(job({ tasks: [writer(), ran(1, 0.24)] })), null, 'none under way');
  const plain = jobStatusSentence(job({ status: 'running', consentAt: T0, tasks: [task('A', { status: 'doing' }), task('B')] }), 'running');
  assert.ok(plain.startsWith('Working · 0 of 2 tasks done'), `a job with no repair keeps its sentence: ${plain}`);
});

proves({ claim, id: ID('stop_at_the_repair_ceiling_offers_more_repairs_and_stop'), evidence: 'production-behavior', sourceRef: 'hubStops.stopOf' }, () => {
  const blocked = ceiling(2, 2, 0.21);
  const j = job({ tasks: [writer(), ran(1, 0.24), blocked] }, 2);
  const s = stopOf(j, blocked)!;
  assert.deepEqual(s.choices.map(c => c.id), ['more-repairs', 'stop-job'], 'a task stopped at the ceiling is a stop with one more repair, or stop the job');
  assert.equal(s.choices[0].value, 3); assert.equal(s.choices[0].label, `Allow one more repair · est $${priorRepairCostUsd(j.tasks)!.toFixed(2)}`, 'with the cost of the earlier repairs');
  assert.match(s.text, /still fails its checks after 2 repairs, the job's limit\. The change and its checks are kept\./);
  const withQueued = stopOf(job({ tasks: [writer(), ran(1, 0.24), blocked, queued(3)] }, 2), blocked)!;
  assert.deepEqual(withQueued.choices.map(c => c.id), ['stop-job'], 'with a repair queued there is no more-repairs choice: it would queue a second');
  assert.match(withQueued.text, /Repair 3 is queued and has not run yet; it runs when the job continues\./);
  const atTop = ceiling(5, 5, 0.1);
  assert.deepEqual(stopOf(job({ tasks: [writer(), ran(1, 0.1), ran(2, 0.1), ran(3, 0.1), ran(4, 0.1), atTop] }, 5), atTop)!.choices.map(c => c.id), ['stop-job'], 'at 5 there is nothing more to allow');
  const plain = task('P', { status: 'blocked', blockerClass: 'verification', note: 'The checks failed.' });
  assert.equal(stopOf(job({ tasks: [plain] }), plain), null, 'a verification block that is not the ceiling is not this stop');
});

proves({ claim, id: ID('raising_a_limit_after_go_keeps_the_approval_matching'), evidence: 'production-behavior', sourceRef: 'hub.updateJobLimit, hub.continueProblem, hub.canContinueJob' }, () => {
  const approved = (id: string, drift = false): HubJob => {
    const j = job({ id, status: 'stopped', consentAt: T0, tasks: [writer({ status: 'done' }), ran(1, 0.24), ceiling(2, 2, 0.21), queued(3)] }, 2);
    return { ...j, approvedPlanFingerprint: drift ? 'a plan approved before the crew changed' : planFingerprint(j) };
  };
  setJobs([approved('r2-match'), approved('r2-drift', true)]);
  assert.equal(getJobs()[0].approvedPlanFingerprint, planFingerprint(getJobs()[0]), 'the approval matches before the change');
  assert.equal(continueProblem('r2-match'), null, 'it can continue with a repair queued');
  const r = updateJobLimit('r2-match', 'maxRepairs', 3); assert.equal(r.ok, true, r.error);
  const after = getJobs().find(j => j.id === 'r2-match')!;
  assert.equal(after.settings.maxRepairs, 3);
  assert.equal(after.approvedPlanFingerprint, planFingerprint(after), 'the approval moved with the owner\'s own change: it still matches the plan');
  assert.equal(continueProblem('r2-match'), null, `the queued repair can run (before: "The plan or its settings changed after approval"): ${continueProblem('r2-match')}`);
  assert.equal(canContinueJob('r2-match'), true, 'canContinueJob reads the same decision');
  /* what the change does NOT do: an approval that did not match before the change does not match after it */
  assert.equal(updateJobLimit('r2-drift', 'maxRepairs', 3).ok, true);
  const drifted = getJobs().find(j => j.id === 'r2-drift')!;
  assert.equal(drifted.approvedPlanFingerprint, 'a plan approved before the crew changed', 'drift is not forgiven by a limit change');
  assert.match(continueProblem('r2-drift') ?? '', /^The plan or its settings changed after approval\. Review and approve it to continue\.$/);
  assert.equal(canContinueJob('r2-drift'), false);
  /* and the cause: a settings change made any other way is still drift */
  patchJob('r2-match', j => ({ settings: { ...j.settings, maxRepairs: 4 } }));
  assert.match(continueProblem('r2-match') ?? '', /changed after approval/, 'a change that does not go through updateJobLimit moves the fingerprint and reads as drift (the reported failure)');
  assert.equal(continueProblem('no-such-job'), 'The job is gone.');
  setJobs([]);
});

proves({ claim, id: ID('thread_links_are_labelled_by_what_they_open'), evidence: 'production-behavior', sourceRef: 'hubBuildThread.buildThreadEntries (link label)' }, () => {
  const ev = (kind: string, url: string, i: number) => ({ at: T0 + i, kind, text: kind, url, ...(kind === 'receipt' ? { gate: 'ci-a1', ok: false } : {}) });
  const j = job({ build: { ticket: { number: 0 }, rootId: 'self', receipts: [], events: [
    ev('receipt', 'https://github.com/o/r/actions/runs/47001234567', 1), ev('pr', 'https://github.com/o/r/pull/12', 2),
    ev('diff', 'https://github.com/o/r/pull/13', 3), ev('grant', 'https://github.com/o/r/actions/runs/9', 4), ev('staged', 'https://example.com/x', 5),
  ] } as never });
  const labels = buildThreadEntries(j).map(e => [e.title, e.link?.label]);
  const byKind = (title: RegExp) => labels.find(([t]) => title.test(String(t)))?.[1];
  assert.equal(byKind(/^Remote check receipt/), 'Open the CI run in GitHub', 'a receipt\'s link is the CI run, not a pull request');
  assert.equal(byKind(/^Draft pull request$/), 'Open the draft pull request in GitHub');
  assert.equal(byKind(/^Diff summary$/), 'Open the pull request in GitHub', 'any other event whose link is a pull request');
  assert.equal(byKind(/^Publishing grant$/), 'Open the CI run in GitHub', 'any other event whose link is an Actions run');
  assert.equal(byKind(/^Repository copy staged$/), 'Open in GitHub', 'anything else');
});

proves({ claim, id: ID('a_delivered_note_says_which_turn_carried_it'), evidence: 'production-behavior', sourceRef: 'hubThread.jobThread (note title)' }, () => {
  const note = (id: string, over: Record<string, unknown>) => ({ id, at: T0 + 10, kind: 'note' as const, roleId: 'w', text: `note ${id}`, mode: 'queue' as const, ...over });
  const j = job({ tasks: [writer(), ran(1, 0.24)], thread: [
    note('n1', { state: 'delivered', deliveredAt: T0 + 20, deliveredTaskId: 'R1', deliveredIn: 'turn-start' }),
    note('n2', { state: 'delivered', deliveredAt: T0 + 21, deliveredTaskId: 'W', deliveredIn: 'tool-result' }),
    note('n3', { state: 'queued' }),
    note('n4', { state: 'delivered', deliveredAt: T0 + 22, deliveredTaskId: 'gone-task', deliveredIn: 'turn-start' }),
  ] as never });
  const title = (id: string) => jobThread(j).find(e => e.id === id)?.title;
  assert.equal(title('n1'), `You → Writer · opened “${TITLE} (repair 1)”`, 'a note opened a repair\'s turn: the owner can see the repair had it');
  assert.equal(title('n2'), `You → Writer · read during “${TITLE}”`, 'a steering note rides a tool result');
  assert.equal(title('n3'), 'You → Writer', 'a note not delivered has no turn to name');
  assert.equal(title('n4'), 'You → Writer', 'a delivery to a task that is gone names nothing rather than guessing');
});

finishEvidenceSuite('v6885-gate-r-repair-state');
