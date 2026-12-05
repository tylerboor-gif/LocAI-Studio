// v6.8.7.5 Gate 3b — one next step, the rail's Job panel rows and the thread's shape (src/utils/hubNextStep.ts), and the
// shell words they change (src/utils/hubShell.ts), on real jobs and real jobActions. The decision a failed verification
// asks for, the single thing to click next, who the reply box talks to, why a greyed send button is greyed, folded passing
// checks, the panel's crew / checks / money / settings rows, the stage-strip rule, "Needs you" for a decision, and the
// hub-talk row's end state. $0.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { ensureJobsLoaded, setJobs, newJob, deriveJobPhase, type HubJob, type HubTask } from '../../src/utils/hub';
import { jobActions, sayAction } from '../../src/utils/hubJobActions';
import { primaryAction, needsYou, jobShell, type PrimaryAction } from '../../src/utils/hubShell';
import { verificationDecision, nextStep, defaultRecipient, sendReason, foldPassingChecks, passedLine, jobPanel, showStageStrip, standingChecks } from '../../src/utils/hubNextStep';
import { talkRow } from '../../src/utils/hubProbeRows';
import type { ThreadEntry } from '../../src/utils/hubThread';
import { newDefaultPosture } from '../../src/utils/spendPosture';
import { role } from '../support/fixtures';
import { proves, finishEvidenceSuite } from '../support/evidence';

await ensureJobsLoaded(); setJobs([]);

const task = (id: string, over: Partial<HubTask> = {}): HubTask => ({ id, title: id, detail: 'Do it.', roleId: 'w', status: 'todo', dependsOn: [], createdBy: 'lead', order: 0, spendUsd: 0, ...over });
function job(name: string, over: Partial<HubJob> = {}): HubJob {
  const j = newJob(name, '', 'Make a small page.', { output: 'job', maxParallel: 1, reviewPolicy: 'final-output', jobCeilingUsd: 2, spendPosture: newDefaultPosture(2), maxRepairs: 2 } as never);
  j.roles = [role('lead', 'kimi', 'kimi-k3', { kind: 'lead', name: 'Lead' }), role('w', 'kimi', 'kimi-k2.6', { name: 'Writer' })];
  return { ...j, ...over };
}
const checks = (pass: number, fail: number) => [...Array(pass).fill(0).map((_, i) => ({ kind: 'file-exists', target: `p${i}`, passed: true, detail: 'ok' })), ...Array(fail).fill(0).map((_, i) => ({ kind: 'interactive-web', target: `f${i}`, passed: false, detail: 'no' }))] as never;
/** A job paused for your decision: the first attempt was repaired once and the repair's checks failed 5 of 8. */
const paused = (over: Partial<HubJob> = {}) => job('Paused', {
  status: 'stopped', consentAt: 1, startedAt: 1,
  tasks: [
    task('A', { status: 'done', startedAt: 1, finishedAt: 2, estimateUsd: 0.05, checkResults: checks(2, 6), verification: 'failed', producedFiles: ['index.html'] }),
    task('A-r1', { status: 'review', repairOfTaskId: 'A', repairRootTaskId: 'A', startedAt: 3, finishedAt: 4, checkResults: checks(3, 5), verification: 'failed', producedFiles: ['index.html'], producedArtifactIds: ['art1'] } as never),
  ], ...over,
});
const rt = (j: HubJob) => ({ running: false, planning: false, phase: deriveJobPhase(j), openArtifactId: null });

proves({ claim: 'v6875b.decision_card', id: 'v6875.gate3b.verification_decision', evidence: 'production-behavior', sourceRef: 'src/utils/hubNextStep.ts verificationDecision (hubRepair ceiling, isCodeChangeProducer)' }, () => {
  const d = verificationDecision(paused())!;
  assert.equal(d.sentence, '5 of 8 checks failed after 1 repair', 'what failed, in one sentence');
  assert.equal(d.taskId, 'A-r1'); assert.equal(d.artifactId, 'art1');
  assert.deepEqual([d.repair.enabled, d.repair.estimate], [true, 'est $0.05'], 'Repair again carries its estimate (the repaired task\'s)');
  assert.equal(d.acceptAnyway.enabled, true);
  const limit = verificationDecision(paused({ settings: { ...paused().settings, maxRepairs: 1 } }))!;
  assert.equal(limit.repair.enabled, false); assert.match(limit.repair.reason!, /repair limit is reached \(1 of 1\)/, 'at the ceiling it says why instead of blocking the task');
  assert.equal(verificationDecision(paused(), { busy: true })!.repair.enabled, false, 'not while the job is working');
  assert.equal(verificationDecision(job('Quiet', { tasks: [task('A', { status: 'review', verification: 'passed', producedFiles: ['x'] })] })), null, 'passed checks are not a decision');
  const sh = jobShell(paused(), null, jobActions(paused()), rt(paused()));
  assert.equal(sh.primary?.kind, 'decide', 'the header\'s one step is Decide');
  assert.equal(sh.sentence, 'Waiting for your decision · 5 of 8 checks failed after 1 repair');
});

proves({ claim: 'v6875b.one_next_step', id: 'v6875.gate3b.next_step_order', evidence: 'production-behavior', sourceRef: 'src/utils/hubNextStep.ts nextStep ← primaryAction / waitingOnOwner' }, () => {
  const p = (kind: PrimaryAction['kind'], enabled = true): PrimaryAction => ({ kind, enabled });
  const j = job('J');
  assert.deepEqual(nextStep(j, p('go')), { kind: 'go', target: 'primary', need: 'plan' });
  assert.deepEqual(nextStep(j, p('plan')), { kind: 'plan', target: 'primary' });
  assert.deepEqual(nextStep(j, p('decide')), { kind: 'decide', target: 'primary', need: 'decision' });
  assert.equal(nextStep(j, p('review-task'))?.kind, 'review'); assert.equal(nextStep(j, p('accept-result'))?.kind, 'accept');
  assert.equal(nextStep(j, p('open-result'))?.kind, 'open-artifact');
  assert.equal(nextStep(j, p('stop')), null, 'Stop is not a next step'); assert.equal(nextStep(j, p('reopen')), null);
  assert.equal(nextStep(j, p('go', false)), null, 'a greyed button never pulses');
  const asked = job('Asked', { status: 'running', consentAt: 1, tasks: [task('A', { status: 'doing' })], thread: [{ id: 'q1', at: 1, kind: 'question', roleId: 'w', taskId: 'A', text: 'Which colour?', status: 'open' }] as never });
  assert.deepEqual(nextStep(asked, p('stop')), { kind: 'answer', target: 'answer', questionId: 'q1', need: 'question' }, 'a member waiting on you comes first');
  /* The status and the button say the same thing. */
  const planned = job('Planned', { status: 'planned', tasks: [task('A', { estimateUsd: 0.05 })] });
  assert.equal(primaryAction(planned, jobActions(planned), { running: false, planning: false, phase: deriveJobPhase(planned), review: null, hasResult: false, resultOpen: false })?.kind, 'go');
  assert.match(jobShell(planned, null, jobActions(planned), rt(planned)).sentence, /^Plan ready · waiting for your Go/);
});

proves({ claim: 'v6875b.reply_box', id: 'v6875.gate3b.recipient_and_reasons', evidence: 'production-behavior', sourceRef: 'src/utils/hubNextStep.ts defaultRecipient / sendReason ← sayAction' }, () => {
  const j = job('Talk', { status: 'running', consentAt: 1, tasks: [task('A', { status: 'doing' })] });
  assert.equal(defaultRecipient(j, ['w']), 'w', 'the member who is mid-turn');
  assert.equal(defaultRecipient(j, []), 'lead', 'the Lead only when nobody is');
  assert.equal(defaultRecipient({ roles: [j.roles[1]] }, []), 'w', 'a crew of one talks to that one');
  assert.equal(sendReason(j, 'lead', 'steer', [], sayAction(j, 'lead', 'steer', {})), 'Nobody is mid-turn, so there is nothing to steer.');
  assert.match(sendReason(j, 'lead', 'steer', ['w'], sayAction(j, 'lead', 'steer', { midTurnRoleIds: ['w'] }))!, /^Lead is not mid-turn; Writer is\. Pick them under To to steer\.$/);
  assert.match(sendReason(j, 'w', 'ask', ['w'], sayAction(j, 'w', 'ask', { midTurnRoleIds: ['w'] }))!, /mid-turn/);
  assert.equal(sendReason(j, 'w', 'steer', ['w'], sayAction(j, 'w', 'steer', { midTurnRoleIds: ['w'] })), undefined, 'a live button has no reason');
});

proves({ claim: 'v6875b.thread_shape', id: 'v6875.gate3b.fold_passing_checks', evidence: 'production-behavior', sourceRef: 'src/utils/hubNextStep.ts foldPassingChecks' }, () => {
  const e = (id: string, kind: ThreadEntry['kind'], status?: ThreadEntry['status']): ThreadEntry => ({ id, at: 1, kind, from: 'locai', title: id, status });
  const items = foldPassingChecks([e('t', 'turn', 'done'), ...['a', 'b', 'c'].map(x => e(x, 'check', 'pass')), e('bad', 'check', 'fail'), e('d', 'acceptance', 'pass'), e('n', 'note')]);
  assert.deepEqual(items.map(i => i.kind === 'passed' ? `passed:${i.entries.length}` : i.entry.id), ['t', 'passed:3', 'bad', 'd', 'n'], 'a run of passes is one line; a failed check and a lone pass keep their own');
  assert.equal(passedLine(11), '11 checks passed'); assert.equal(passedLine(1), '1 check passed');
});

proves({ claim: 'v6875b.job_panel', id: 'v6875.gate3b.panel_rows', evidence: 'production-behavior', sourceRef: 'src/utils/hubNextStep.ts jobPanel / standingChecks / showStageStrip' }, () => {
  const j = paused();
  assert.deepEqual(standingChecks(j), { passed: 3, total: 8 }, 'a repaired attempt\'s checks stop counting');
  const rows = jobPanel(j, []);
  assert.equal(rows.checks.label, '3 of 8 passed');
  assert.deepEqual(rows.crew.map(c => [c.name, c.doing]), [['Lead', 'Leads the crew'], ['Writer', '1 result waiting for you']]);
  assert.match(rows.money.label, /^\$0(\.00)? of \$2(\.00)? target$/);
  assert.deepEqual(rows.settings, { runs: 'One at a time · review at the end', spending: 'Spend target $2.00 · an alert only, the job does not stop', limits: '16 calls a turn · 4 turns a task · 2 repairs · CI wait 40 min', crew: '2 members · asks you if a worker stops' });
  const live = jobPanel(job('L', { status: 'running', tasks: [task('A', { status: 'doing', title: 'Build it' }), task('B')] }), ['w']);
  assert.deepEqual(live.crew[1], { roleId: 'w', name: 'Writer', icon: 'W', doing: 'Working on “Build it”', live: true, waiting: false });
  assert.equal(showStageStrip(job('two', { tasks: [task('A'), task('B')] })), false, 'two tasks: no strip');
  /* Gate 4 — size decides (hubSize.ts): the strip belongs to large jobs (code, build-from-plan), not to a task count. */
  assert.equal(showStageStrip(job('three', { tasks: [task('A'), task('B'), task('C')] })), false, 'three tasks, not a code job: no strip');
  assert.equal(showStageStrip(job('repairs do not count', { tasks: [task('A'), task('B'), task('B-r', { repairOfTaskId: 'B' })] })), false);
  assert.equal(showStageStrip(job('code', { tasks: [task('A')], codeJob: {} as never })), true, 'a code job always shows it');
});

proves({ claim: 'v6875b.one_next_step', id: 'v6875.gate3b.needs_you_decision', evidence: 'production-behavior', sourceRef: 'src/utils/hubShell.ts needsYou (decision kind)' }, () => {
  const plan = job('Plan job', { status: 'planned', tasks: [task('A')] });
  const items = needsYou([paused(), plan], j => deriveJobPhase(j));
  assert.deepEqual(items.map(i => [i.jobName, i.kind]), [['Plan job', 'plan'], ['Paused', 'decision']], 'a failed verification waiting on you is a decision, ordered after plans');
});

proves({ claim: 'v6875b.probe_talk', id: 'v6875.gate3b.talk_row_end_state', evidence: 'production-behavior', sourceRef: 'src/utils/hubProbeRows.ts talkRow (stopped, pausedForDecision)' }, () => {
  const p = talkRow(paused());
  assert.deepEqual([p.stopped, p.pausedForDecision, p.accept], [true, true, 0], 'stopped and paused for your decision; nothing accepted');
  const running = talkRow(job('R', { status: 'running', tasks: [task('A', { status: 'doing' })] }));
  assert.deepEqual([running.finished, running.stopped, running.pausedForDecision], [false, false, false]);
  for (const v of Object.values(p)) assert.ok(typeof v === 'number' || typeof v === 'boolean', 'counts and flags only');
});

finishEvidenceSuite('v6.8.7.5 Gate 3b · one next step, the Job panel rows, the thread\'s shape · $0');
