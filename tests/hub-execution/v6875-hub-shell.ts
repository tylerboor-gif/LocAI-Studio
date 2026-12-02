// v6.8.7.5 Gate 3 — the shell's words and its one next step (src/utils/hubShell.ts) and the hub-1 probe rows
// (src/utils/hubProbeRows.ts), on real jobs and real jobActions. The settings summary, the single primary action in
// the order the owner must act, the More sheet's contents, "Needs you" across jobs from holds and phases, the Host line
// in plain words, and the counts-and-codes rows (never text). $0.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { ensureJobsLoaded, setJobs, newJob, deriveJobPhase, type HubJob, type HubTask } from '../../src/utils/hub';
import { jobActions } from '../../src/utils/hubJobActions';
import { jobSettingsSummary, jobStatusSentence, primaryAction, moreActions, needsYou, hostLines, type PrimaryContext } from '../../src/utils/hubShell';
import { talkRow, hostRow, probeRowWriter, HUB_TALK_SUITE, HUB_HOST_SUITE } from '../../src/utils/hubProbeRows';
import { newDefaultPosture, selectedPosture } from '../../src/utils/spendPosture';
import type { RuntimeReceipt } from '../../src/utils/artifactRuntimeHost';
import { role } from '../support/fixtures';
import { proves, provesAsync, finishEvidenceSuite } from '../support/evidence';

await ensureJobsLoaded(); setJobs([]);

const task = (id: string, over: Partial<HubTask> = {}): HubTask => ({ id, title: id, detail: 'Do it.', roleId: 'w', status: 'todo', dependsOn: [], createdBy: 'lead', order: 0, spendUsd: 0, ...over });
function job(name: string, over: Partial<HubJob> = {}): HubJob {
  const j = newJob(name, '', 'Make a small page.', { output: 'job', maxParallel: 1, reviewPolicy: 'final-output', jobCeilingUsd: 2, spendPosture: newDefaultPosture(2) } as never);
  j.roles = [role('lead', 'kimi', 'kimi-k3', { kind: 'lead', name: 'Lead' }), role('w', 'kimi', 'kimi-k2.6', { name: 'Writer' })];
  return { ...j, ...over };
}
const ctx = (j: HubJob, over: Partial<PrimaryContext> = {}): PrimaryContext => ({ running: false, planning: false, phase: deriveJobPhase(j), review: null, hasResult: false, resultOpen: false, ...over });
const primary = (j: HubJob, over: Partial<PrimaryContext> = {}, rt = {}) => primaryAction(j, jobActions(j, rt), ctx(j, over))?.kind ?? null;

proves({ claim: 'v6875.hub.job_settings_sheet', id: 'v6875.gate3.settings_summary', evidence: 'production-behavior', sourceRef: 'src/utils/hubShell.ts jobSettingsSummary' }, () => {
  assert.match(jobSettingsSummary(job('a')), /^Spend target \$2\.00 · an alert only, the job does not stop · one at a time · review at the end$/);
  const hard = job('b'); hard.settings.spendPosture = selectedPosture('hard', 5, 1); hard.settings.jobCeilingUsd = 5; hard.settings.maxParallel = 3; hard.settings.reviewPolicy = 'every-task';
  assert.match(jobSettingsSummary(hard), /^Spend limit \$5\.00 · the job stops before passing it · 3 at once · review every task$/);
  const legacy = job('c'); legacy.settings.spendPosture = undefined;
  assert.match(jobSettingsSummary(legacy), /^Spend limit \$2\.00 · the job stops/, 'a job saved without a posture stays hard, as the broker enforces it');
});

proves({ claim: 'v6875.hub.one_primary_action', id: 'v6875.gate3.primary_order', evidence: 'production-behavior', sourceRef: 'src/utils/hubShell.ts primaryAction ← jobActions' }, () => {
  const planned = job('Planned', { status: 'planned', tasks: [task('A')] });
  assert.equal(primary(planned, { planning: true }), 'cancel-planning', 'a planning job can only be stopped');
  assert.equal(primary(planned), 'go', 'a plan waiting for approval: Go');
  const approved = job('Approved', { status: 'planned', consentAt: 1, tasks: [task('A')] });
  assert.equal(primary(approved), 'run', 'approved work not yet running: Run (Go)');
  assert.equal(primary(approved, { running: true }, { running: true }), 'stop', 'a live job: Stop');
  assert.equal(primary(job('Stopped', { status: 'stopped', consentAt: 1, ownerStoppedAt: 2, tasks: [task('A')] })), 'reopen');
  assert.equal(primary(job('Edited', { status: 'planned', planStale: true, tasks: [task('A')] })), 'save-plan');
  const waiting = job('Result', { status: 'running', consentAt: 1, tasks: [task('A', { status: 'done' })], finalReview: { artifactIds: ['art'], at: 1 } as never });
  assert.equal(primary(waiting, { hasResult: true }), 'review-result', 'a result waiting: Review opens it');
  assert.equal(primary(waiting, { hasResult: true, resultOpen: true }), 'accept-result', 'with it open: Accept');
  const done = job('Done', { status: 'done', consentAt: 1, tasks: [task('A', { status: 'done' })] });
  assert.equal(primary(done, { hasResult: true }), 'open-result');
  assert.equal(primary(done, { hasResult: true, resultOpen: true }), null, 'nothing left to do: no primary');
  assert.equal(primary(job('Draft')), 'plan');
  assert.equal(primary(job('Review task', { status: 'stopped', consentAt: 1, tasks: [task('A', { status: 'review' })] }), { review: { kind: 'accept', taskId: 'A' } }), 'accept-task');
});

proves({ claim: 'v6875.hub.one_primary_action', id: 'v6875.gate3.more_sheet', evidence: 'production-behavior', sourceRef: 'src/utils/hubShell.ts moreActions ← jobActions' }, () => {
  const ids = (j: HubJob, over: Partial<Parameters<typeof moreActions>[2]> = {}) => moreActions(j, jobActions(j), { running: false, planning: false, neverRun: false, historical: false, canArchive: false, primary: null, anyAccepted: false, ...over }).map(i => i.id);
  const approved = job('Approved', { status: 'planned', consentAt: 1, tasks: [task('A')] });
  assert.ok(ids(approved).includes('stop-scheduled'), 'Stop for approved work that has not started is in More');
  assert.ok(ids(approved).includes('revise-plan') && ids(approved).includes('revise-setup'));
  const done = job('Done', { status: 'done', consentAt: 1, tasks: [task('A', { status: 'done' })], summary: 'All good.' });
  assert.deepEqual(ids(done, { canArchive: true }), ['chain', 'lead-review', 'team', 'diagnostics', 'archive']);   // Gate 4: Team is a sheet, reached from More
  assert.deepEqual(ids({ ...done, archivedAt: 5 }), ['chain', 'lead-review', 'team', 'diagnostics', 'unarchive']);
  assert.ok(ids(job('Never ran', { status: 'planned', tasks: [task('A')] }), { neverRun: true }).includes('start-over'));
  const stopped = moreActions(job('Stopped', { status: 'stopped', consentAt: 1, ownerStoppedAt: 2, tasks: [task('A')] }), jobActions(job('x')), { running: false, planning: false, neverRun: false, historical: false, canArchive: false, primary: 'reopen', anyAccepted: false });
  assert.ok(stopped.filter(i => i.id === 'revise-plan').every(i => !i.enabled && /Reopen/.test(i.reason ?? '')), 'a disabled item says why');
});

proves({ claim: 'v6875.hub.needs_you_strip', id: 'v6875.gate3.needs_you', evidence: 'production-behavior', sourceRef: 'src/utils/hubShell.ts needsYou (holds and phases, no store)' }, () => {
  const plan = job('Plan job', { status: 'planned', tasks: [task('A')] });
  const asked = job('Asked job', { status: 'running', consentAt: 1, tasks: [task('A', { status: 'doing' })], thread: [{ id: 'q1', at: 1, kind: 'question', roleId: 'w', taskId: 'A', text: 'Which colour?', status: 'open' }] });
  const result = job('Result job', { status: 'done', consentAt: 1, tasks: [task('A', { status: 'done' })], finalReview: { artifactIds: ['a1'], at: 1 } as never });
  const quiet = job('Quiet job', { status: 'done', consentAt: 1, tasks: [task('A', { status: 'done' })] });
  const archived = { ...job('Archived plan', { status: 'planned', tasks: [task('A')] }), archivedAt: 9 };
  const items = needsYou([result, quiet, plan, asked, archived], j => deriveJobPhase(j));
  assert.deepEqual(items.map(i => [i.jobName, i.kind, i.count]), [['Asked job', 'question', 1], ['Plan job', 'plan', 1], ['Result job', 'result', 1]]);
  const held = job('Held job', { status: 'running', consentAt: 1, tasks: [task('A', { holdpoint: { kind: 'waiting-owner', reason: 'asks', at: 1 } } as never)] });
  assert.equal(needsYou([held], j => deriveJobPhase(j))[0]?.kind, 'stop', 'a waiting-owner hold is a stop with choices, not a question (v6.8.8.5 Gate L)');
});

proves({ claim: 'v6875.hub.status_sentence', id: 'v6875.gate3.status_sentence', evidence: 'production-behavior', sourceRef: 'src/utils/hubShell.ts jobStatusSentence (the old Outcome card, for every phase)' }, () => {
  const running = job('R', { tasks: [task('A', { status: 'done' }), task('B', { status: 'doing' })] });
  assert.equal(jobStatusSentence(running, 'running'), 'Working · 1 of 2 tasks done');
  assert.equal(jobStatusSentence(running, 'complete', { results: { total: 2, verified: 2, accepted: 1 }, spend: '$0.12' }), 'Complete · 2/2 verified · 1 accepted · $0.12');
  assert.equal(jobStatusSentence({ ...running, ownerStoppedAt: 1 }, 'stopped'), 'Stopped by you');
  assert.equal(jobStatusSentence(running, 'awaiting-approval', { questions: 1 }), 'Plan ready · waiting for your Go · 1 question for you');
});

const receipt = (capability: RuntimeReceipt['capability'], state: string, at: number, code?: string, target?: string): RuntimeReceipt => ({
  requestId: `r${at}`, sessionId: 's', artifactId: 'chess', revision: 1, capability, target, states: [{ state: 'requested', at } as never, { state, at } as never], dispatched: false, startedAt: at,
  ...(code ? { error: { code, reason: 'secret reason text', sentToProvider: false, billed: 'no' } as never } : {}),
});

proves({ claim: 'v6875.hub.host_line', id: 'v6875.gate3.host_line_words', evidence: 'production-behavior', sourceRef: 'src/utils/hubShell.ts hostLines' }, () => {
  const lines = hostLines([receipt('model.invoke', 'completed', 1, undefined, 'kimi-k3'), receipt('state.write', 'denied', 2, 'undeclared')]);
  assert.deepEqual(lines.map(l => [l.capability, l.state, l.code]), [['state.write', 'denied', 'undeclared'], ['model.invoke', 'completed', undefined]], 'newest first');
  assert.equal(lines[0].words, 'The page asked to save its state · refused: not declared in the artifact’s runtime file');
  assert.equal(lines[1].words, 'The page asked to call a model (kimi-k3) · done');
  assert.equal(hostLines([receipt('model.invoke', 'denied', 1, 'model-not-allowed', 'gpt-x')])[0].words, 'The page asked to call a model (gpt-x) · refused: that model is not allowed');
  assert.equal(hostLines(Array.from({ length: 6 }, (_, i) => receipt('state.read', 'completed', i))).length, 3, 'the last three');
});

proves({ claim: 'v6875.hub.probe_rows', id: 'v6875.gate3.rows_counts_and_codes_only', evidence: 'production-behavior', sourceRef: 'src/utils/hubProbeRows.ts talkRow / hostRow' }, () => {
  const j = job('Talked', {
    status: 'done', consentAt: 1, benchmarkId: 'tiny-site', tasks: [task('A', { status: 'done' })],
    events: [{ type: 'plan.approved', at: 1 }, { type: 'artifact.accepted', at: 9 }] as never,
    thread: [
      { id: 'n1', at: 2, kind: 'note', roleId: 'w', text: 'PRIVATE steer words', mode: 'steer', state: 'delivered', deliveredAt: 3, deliveredIn: 'tool-result' },
      { id: 'n2', at: 4, kind: 'note', roleId: 'w', text: 'PRIVATE queued words', mode: 'queue', state: 'queued' },
      { id: 's1', at: 5, kind: 'side-question', roleId: 'w', text: 'PRIVATE question' },
      { id: 's2', at: 6, kind: 'side-reply', roleId: 'w', text: 'PRIVATE reply', replyTo: 's1' },
      { id: 'q1', at: 7, kind: 'question', roleId: 'w', text: 'PRIVATE ask', status: 'answered' },
    ],
  });
  const t = talkRow(j);
  assert.deepEqual([t.go, t.steer, t.queue, t.ask, t.askReplied, t.accept, t.notesSent, t.notesDelivered, t.notesUndelivered, t.notesDeliveredOnce, t.memberQuestions, t.memberAnswered, t.finished, t.benchmark],
    [1, 1, 1, 1, 1, 1, 2, 1, 1, 1, 1, 1, true, true]);
  const h = hostRow([receipt('state.write', 'denied', 2, 'undeclared'), receipt('state.read', 'completed', 1)]);
  assert.deepEqual([h.receipts, h.denied, h.completed, h.lastCapability, h.lastCode, h.outcomes], [2, 1, 1, 'state.write', 'undeclared', 'state.write · undeclared, state.read · completed']);
  const both = JSON.stringify([t, h]);
  assert.ok(!/PRIVATE|secret|chess|Talked|tiny-site/.test(both), 'no text, names, ids or reasons leave the page');
  for (const v of [...Object.values(t), ...Object.values(h)]) assert.ok(['number', 'boolean', 'string'].includes(typeof v));
});

await provesAsync({ claim: 'v6875.hub.probe_rows', id: 'v6875.gate3.row_on_change', evidence: 'production-behavior', sourceRef: 'src/utils/hubProbeRows.ts probeRowWriter' }, async () => {
  const stored: Array<Record<string, unknown>> = [];
  const write = probeRowWriter<{ n: number }>(HUB_TALK_SUITE, { store: async r => { stored.push(r); } });
  assert.equal(write({ n: 1 }), true); assert.equal(write({ n: 1 }), false, 'an unchanged row is stored once'); assert.equal(write({ n: 2 }), true);
  await new Promise(r => setTimeout(r, 0));
  assert.equal(stored.length, 2);
  assert.deepEqual([stored[0].suiteId, stored[0].kind, stored[0].event], [HUB_TALK_SUITE, 'probe', HUB_TALK_SUITE]);
  assert.ok(stored[0].source && typeof stored[0].source === 'object', 'the row names the commit the probe matches');
  assert.notEqual(HUB_HOST_SUITE, HUB_TALK_SUITE);
});

finishEvidenceSuite('v6.8.7.5 Gate 3 · the shell: words, one next step, Needs you, Host line, probe rows · $0');
