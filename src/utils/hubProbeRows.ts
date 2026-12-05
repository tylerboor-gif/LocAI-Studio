// ── hubProbeRows.ts (v6.8.7.5 Gate 3) — THE ROWS THE hub-1 PROBE READS ────────
//
// Two numbers-and-flags rows, written to LocAI's local telemetry store whenever they change, read back by
// `npm run probe -- --stage hub-1` for this exact commit (scripts/probe/probes/hub-talk.mjs, hub-host.mjs).
//   hub-talk — the selected job's conversation: commands used (go, steer, queue, ask, accept), notes delivered,
//              questions asked and answered. Counts only.
//   hub-host — the open artifact's runtime receipts: what it asked for and the host's outcome code. Codes only.
// Never a goal, a prompt, a reply, a name, an id or file contents (house rule 1, probe rule 8).

import { largestToolResultTokens } from './hubToolResult';
import { putBenchRun } from './tai/telemetry/client';
import type { HubJob } from './hub';
import type { RuntimeReceipt } from './artifactRuntimeHost';
import type { Freezes } from './perf/longTasks';
import { decisionTask } from './hubNextStep';
import { proofCounts } from './hubProof';
import { planCheck, liveNeeds } from './hubPlanCheck';
import { briefLines } from './hubBrief';
import { receiptPassed, receiptRan } from './hubBuildThread';
import { integrationTargets } from './hubCiLane';
import { isCiLaneJob } from './hubCiLane';
import { integrationGaps } from './modelIntegration';
import { intakeStage, provenOnThisBuild } from './modelIntake';
import type { Provider } from './modelCapabilities';

export const HUB_TALK_SUITE = 'hub-talk';
export const HUB_HOST_SUITE = 'hub-host';

export interface TalkRow {
  go: number; steer: number; queue: number; ask: number; askReplied: number; askFailed: number; accept: number;
  notesSent: number; notesDelivered: number; notesUndelivered: number;
  /** Notes delivered with a recorded time and turn: each one's single delivery. */
  notesDeliveredOnce: number;
  memberQuestions: number; memberAnswered: number; memberOpen: number;
  tasks: number; tasksDone: number; finished: boolean; benchmark: boolean;
  /** v6.8.7.5 Gate 3b — the job's end state: stopped (by you or the scheduler), or paused for your verification decision. */
  stopped: boolean; pausedForDecision: boolean;
}

/** The conversation counts for one job. Pure. */
export function talkRow(job: HubJob): TalkRow {
  const thread = job.thread ?? [];
  const events = job.events ?? [];
  const notes = thread.filter(m => m.kind === 'note' && !/^Answer to your earlier question/.test(m.text));
  const delivered = notes.filter(m => m.state === 'delivered');
  const sides = thread.filter(m => m.kind === 'side-question');
  const replies = thread.filter(m => m.kind === 'side-reply');
  const questions = thread.filter(m => m.kind === 'question');
  const approvals = events.filter(e => e.type === 'plan.approved').length;
  const planned = job.tasks.filter(t => !t.repairOfTaskId);
  return {
    go: approvals || (job.consentAt ? 1 : 0),
    steer: notes.filter(m => m.mode === 'steer').length,
    queue: notes.filter(m => m.mode === 'queue').length,
    ask: sides.length,
    askReplied: replies.filter(m => !m.failed && m.text.trim()).length,
    askFailed: replies.filter(m => !!m.failed).length,
    accept: events.filter(e => e.type === 'artifact.accepted').length,
    notesSent: notes.length,
    notesDelivered: delivered.length,
    notesUndelivered: notes.length - delivered.length,
    notesDeliveredOnce: delivered.filter(m => typeof m.deliveredAt === 'number' && !!m.deliveredIn).length,
    memberQuestions: questions.length,
    memberAnswered: questions.filter(m => m.status === 'answered').length,
    memberOpen: questions.filter(m => m.status === 'open').length,
    tasks: planned.length,
    tasksDone: planned.filter(t => t.status === 'done').length,
    finished: job.status === 'done' || (!!planned.length && planned.every(t => t.status === 'done')),
    benchmark: !!job.benchmarkId,
    stopped: job.status === 'stopped',
    pausedForDecision: !!decisionTask(job),
  };
}

export interface HostRow {
  receipts: number; completed: number; denied: number; failed: number;
  /** The newest receipt: its capability, last state and outcome code ('' when none). */
  lastCapability: string; lastState: string; lastCode: string;
  /** Distinct "capability · code" pairs seen in this session, newest first. */
  outcomes: string;
}

/** The runtime receipts of one open artifact session, as codes. Pure. */
export function hostRow(receipts: readonly RuntimeReceipt[]): HostRow {
  const sorted = [...receipts].sort((a, b) => b.startedAt - a.startedAt);
  const stateOf = (r: RuntimeReceipt) => r.states.at(-1)?.state ?? 'requested';
  const codeOf = (r: RuntimeReceipt) => r.error?.code ?? (stateOf(r) === 'completed' ? 'completed' : '');
  const last = sorted[0];
  return {
    receipts: sorted.length,
    completed: sorted.filter(r => stateOf(r) === 'completed').length,
    denied: sorted.filter(r => stateOf(r) === 'denied').length,
    failed: sorted.filter(r => ['failed', 'timed-out', 'cancelled'].includes(stateOf(r))).length,
    lastCapability: last?.capability ?? '', lastState: last ? stateOf(last) : '', lastCode: last ? codeOf(last) : '',
    outcomes: [...new Set(sorted.map(r => `${r.capability} · ${codeOf(r) || stateOf(r)}`))].slice(0, 8).join(', '),
  };
}

// ── v6.8.7.5 Gate 5 — stage hub-chess (parts build and play) and the first-open counts ──
export const HUB_BUILD_SUITE = 'hub-build';
export const HUB_PLAY_SUITE = 'hub-play';
export const HUB_OPEN_SUITE = 'hub-open';

/** One job that started from a brief, as counts and flags. Never the ask, a question, an answer or a file. */
export interface BuildRow {
  fromBrief: boolean; briefLines: number; questionsAsked: number; questionsAnswered: number;
  tasks: number; tasksDone: number; repairs: number; planCheckOk: boolean;
  go: number; steer: number; notesDeliveredOnce: number;
  /** Models the result calls that the crew does not include, and your answer at Go. */
  liveModels: number; liveApproved: boolean; liveDeclined: boolean;
  criteria: number; provenLive: number; rehearsed: number; reviewed: number; notProven: number; failedOrNotRun: number;
  finished: boolean; stopped: boolean; pausedForDecision: boolean; accepted: boolean;
  /** The most launcher connections held at one moment during the run, and what they were (Gate 10 reads these). */
  openWorst: number; openEvents: number; openReply: number; openDesk: number; openPoll: number; openWarm: number; openCall: number;
  /** Gate 6c: Hub provider streams open at that moment, and the longest a launcher request waited in the browser before
   *  it was sent during the run (ms; 0 when nothing waited or nothing was measured). */
  openHub: number; launcherWaitWorstMs: number;
  /** v6.8.8 Gate 0 — screen freezes during the run: long tasks on the page (main-thread work over 50 ms) and the longest
   *  one (ms). 0 when none, or nothing was measured. Reported, never judged (perf/longTasks.ts). */
  longTasks: number; longTaskWorstMs: number;
  /** Gate 7 (stage hub-build) — a job started from a ticket. Counts and flags only; never the issue, the plan or a path.
   *  writingOverlaps: pairs of writing tasks whose turns overlapped in time (one writer at a time means 0). */
  fromTicket: boolean; issueNumber: number; consentApproved: boolean; grantApproved: boolean; writingOverlaps: number;
  /** v6.8.8.4 Gate E (E3): any repository job (from a ticket, from "Integrate with the Hub" or from the box with LocAI's
   *  code on); `fromTicket` is now true only when it has an issue. `ciLane`: checked on the CI Mac, which sends no pack. */
  repositoryJob: boolean; ciLane: boolean;
  /** v6.8.8.4 Gate E (E3): numbers made from names and commits (branchKey), never the names: the job branch its grant names,
   *  the head its draft was opened from, the commit the draft was opened at, and the last commit a check passed for. */
  grantBranchKey: number; prHeadKey: number; prShaKey: number; checkedShaKey: number;
  /** v6.8.8.4 Gate E (E3): an "Integrate with the Hub" job: its model's gaps now, and whether the New models card reads Proven
   *  (a registered request-shape test and a message answered in Interact). The model's id is not sent. */
  integratesModel: boolean; modelGaps: number; modelProven: boolean; modelsIntegrated: number; modelsWithoutGaps: number;
  remoteChecksPassed: number; remoteChecksFailed: number; lastRemoteCheckPushed: boolean; packEntries: number; packCap: number;
  providerCopiesDeleted: number; providerCopiesNotDeleted: number; stoppedAtProvider: number; stopUnconfirmed: number;
  /** Gate 7 corrective 2 — money as thousandths of a dollar (whole numbers): what planning cost, the top of the estimate
   *  that was shown, and the limit it ran under; and the largest single file-tool result any turn received, in tokens. */
  planningCostMilliUsd: number; planningEstimateMilliUsd: number; planningLimitMilliUsd: number; largestToolResultTokens: number; toolResultsCut: number; planningToolCalls: number;
  remoteCallsShown: number; remoteCallsNotSent: number; remoteCallEstimateMilliUsd: number;
  diffFiles: number; diffAdded: number; diffRemoved: number; prExists: boolean; prNumber: number; prDraft: boolean;
  /** Gate 7 corrective — LocAI's record says the PR targets the branch the staged copy was made from. baseBranchKey is a number
   *  made from that branch's name (no name leaves the Mac), so the probe can compare it with the PR's target on GitHub. */
  prTargetsBase: boolean; baseBranchKey: number; ticketInReview: boolean;
}

const milli = (usd: number | undefined) => Math.max(0, Math.round((Number(usd) || 0) * 1000));
/** v6.8.8.4 Gate E (E3): the integrated model's state, read from the registries and the New models card's own proof. */
/* v6.8.8.5 session 2 (Gate B, B1): a job may integrate several models. The row keeps its fields (any model; gaps summed;
   proven only when every model is) and counts the models and those with zero gaps. */
function integrationEvidence(build: Parameters<typeof integrationTargets>[0]): Pick<BuildRow, 'integratesModel' | 'modelGaps' | 'modelProven' | 'modelsIntegrated' | 'modelsWithoutGaps'> {
  const targets = integrationTargets(build);
  if (!targets.length) return { integratesModel: false, modelGaps: 0, modelProven: false, modelsIntegrated: 0, modelsWithoutGaps: 0 };
  /* Gate B (B2): proven on this build: the real message was sent on the build the probe reads (provenOnThisBuild). */
  const each = targets.map(m => { const provider = m.provider as Provider; return { gaps: integrationGaps(provider, m.model).length, proven: intakeStage({ provider, model: m.model }) === 5 && provenOnThisBuild({ provider, model: m.model }) }; });
  return { integratesModel: true, modelGaps: each.reduce((a, x) => a + x.gaps, 0), modelProven: each.every(x => x.proven), modelsIntegrated: targets.length, modelsWithoutGaps: each.filter(x => !x.gaps).length };
}
/** A number from a branch name (FNV-1a, 32-bit). The probe computes the same number from the PR's target on GitHub. */
export function branchKey(name: string): number { let h = 0x811c9dc5; for (let i = 0; i < name.length; i++) h = Math.imul(h ^ name.charCodeAt(i), 0x01000193) >>> 0; return h; }

/** Pairs of writing tasks whose recorded turns overlapped in time. Pure. */
export function writingOverlaps(job: Pick<HubJob, 'tasks' | 'roles'>): number {
  const spans = job.tasks.filter(t => job.roles.find(r => r.id === (t.workerOverride?.executionRoleId ?? t.roleId))?.canWrite && t.startedAt && t.finishedAt && t.finishedAt > t.startedAt)
    .map(t => [t.startedAt as number, t.finishedAt as number]);
  let n = 0;
  for (let i = 0; i < spans.length; i++) for (let k = i + 1; k < spans.length; k++) if (spans[i][0] < spans[k][1] && spans[k][0] < spans[i][1]) n++;
  return n;
}

/** Pure. `open` is the page's own connection sample for the run (launcherPool.openWorst). */
export function buildRow(job: HubJob, open: { total: number; kinds: Record<string, number> } | null = null, launcherWaitMs: number | null = null, ticketInReview = false, longTasks: { count: number; worstMs: number } | null = null): BuildRow {
  const b = job.build, last = b?.receipts.at(-1);
  const copies = job.tasks.map(t => t.providerCopy).filter(c => !!c), stops = job.tasks.map(t => t.providerStop).filter(s => !!s);
  const talk = talkRow(job);
  const proof = proofCounts(job);
  const check = planCheck(job);
  const needs = liveNeeds(job);
  const kind = (k: string) => Math.max(0, Math.round(Number(open?.kinds?.[k]) || 0));
  return {
    fromBrief: !!job.brief, briefLines: job.brief ? briefLines(job.brief).length : 0,
    questionsAsked: job.brief?.questions.length ?? 0, questionsAnswered: job.brief?.questions.filter(q => !!q.answer).length ?? 0,
    tasks: talk.tasks, tasksDone: talk.tasksDone, repairs: job.tasks.filter(t => !!t.repairOfTaskId).length, planCheckOk: !!check?.ok,
    go: talk.go, steer: talk.steer, notesDeliveredOnce: talk.notesDeliveredOnce,
    liveModels: needs.length, liveApproved: job.liveProof?.decision === 'approved', liveDeclined: job.liveProof?.decision === 'declined',
    criteria: job.acceptanceContract?.criteria.length ?? 0,
    provenLive: proof['proven-live'], rehearsed: proof.rehearsed, reviewed: proof.reviewed, notProven: proof['not-proven'], failedOrNotRun: proof.other,
    finished: talk.finished, stopped: talk.stopped, pausedForDecision: talk.pausedForDecision,
    accepted: (job.events ?? []).some(e => e.type === 'artifact.accepted'),
    openWorst: Math.max(0, Math.round(open?.total ?? 0)), openEvents: kind('events'), openReply: kind('reply'), openDesk: kind('desk'), openPoll: kind('poll'), openWarm: kind('warm'), openCall: kind('call'),
    openHub: kind('hub'), launcherWaitWorstMs: Math.max(0, Math.round(Number(launcherWaitMs) || 0)),
    longTasks: Math.max(0, Math.round(Number(longTasks?.count) || 0)), longTaskWorstMs: Math.max(0, Math.round(Number(longTasks?.worstMs) || 0)),
    fromTicket: !!b && (b.ticket.number ?? 0) > 0, issueNumber: b?.ticket.number ?? 0, consentApproved: !!b?.consent, grantApproved: !!b?.grant, writingOverlaps: writingOverlaps(job),
    repositoryJob: !!b, ciLane: !!b && isCiLaneJob(job),
    /* v6.8.8.4 Gate E (E3): one rule for a passed check (receiptPassed): a CI-lane receipt passed when its run is green. A
       CI run that has not finished (running, none, cancelled) is neither passed nor failed. */
    remoteChecksPassed: b?.receipts.filter(receiptPassed).length ?? 0, remoteChecksFailed: b?.receipts.filter(r => receiptRan(r) && !receiptPassed(r)).length ?? 0,
    lastRemoteCheckPushed: !!last && receiptPassed(last),
    /* The CI lane sends no pack (Gate E, E1): no pack is reported for it. */
    packEntries: b?.consent && !isCiLaneJob(job) ? b.consent.pack.count : 0, packCap: b?.consent && !isCiLaneJob(job) ? b.consent.pack.cap : 0,
    grantBranchKey: b?.grant?.branch ? branchKey(b.grant.branch) : 0, prHeadKey: b?.pr?.branch ? branchKey(b.pr.branch) : 0, prShaKey: b?.pr?.sha ? branchKey(b.pr.sha) : 0,
    checkedShaKey: (() => { const sha = b?.receipts.filter(receiptPassed).at(-1)?.sha; return sha ? branchKey(sha) : 0; })(),
    ...integrationEvidence(b),
    providerCopiesDeleted: copies.reduce((n, c) => n + c!.deleted, 0), providerCopiesNotDeleted: copies.reduce((n, c) => n + c!.notDeleted, 0),
    stoppedAtProvider: stops.length, stopUnconfirmed: stops.filter(s => !s!.confirmed).length,
    planningCostMilliUsd: milli(job.planBudget?.spentUsd), planningEstimateMilliUsd: milli(job.planBudget?.estimateHighUsd), planningLimitMilliUsd: milli(job.planBudget?.limitUsd),
    largestToolResultTokens: Math.max(largestToolResultTokens(job.planToolLog), ...job.tasks.map(t => largestToolResultTokens(t.toolLog as never))),
    toolResultsCut: (job.planToolLog ?? []).filter(r => r.cut).length + job.tasks.reduce((n, t) => n + (t.toolLog ?? []).filter(r => r.cut).length, 0), planningToolCalls: job.planToolLog?.length ?? 0,
    remoteCallsShown: job.remoteCalls?.length ?? 0, remoteCallsNotSent: (job.remoteCalls ?? []).filter(p => !p.sent).length, remoteCallEstimateMilliUsd: milli(Math.max(0, ...(job.remoteCalls ?? []).map(p => p.estimateUsd))),
    diffFiles: b?.diff?.files ?? 0, diffAdded: b?.diff?.added ?? 0, diffRemoved: b?.diff?.removed ?? 0,
    prExists: !!b?.pr, prNumber: b?.pr?.number ?? 0, prDraft: b?.pr?.draft === true, prTargetsBase: !!b?.pr && !!b.base?.branch && b.pr.target === b.base.branch, baseBranchKey: b?.base?.branch ? branchKey(b.base.branch) : 0, ticketInReview,
  };
}

// ── v6.8.7.5 Gate 8 — stage hub-tai (parts start and answer): the newest Hub job TAI started ──
export const HUB_TAI_SUITE = 'hub-tai';
/** Counts and flags only. Never Ty's words, a question, an answer or a name. Amounts are whole cents. */
export interface TaiRow {
  /** The switch and the limits as they are NOW (reported, not judged: Checkpoint 4 switches the Hub off before the probe). */
  hubOn: boolean; perJobSet: boolean; perDaySet: boolean; refusedWhileOff: number;
  /** The newest job TAI started, and what was true when it started. */
  startedByTai: boolean; startedSwitchOn: boolean; startedLimitsSet: boolean;
  /** v6.8.8 Gate 0 (issue 67): `estimateCents` is the plan's own estimate (planCost), alone, in whole cents: the figure TAI
   *  says. It used to add what the job had already cost (43 where the estimate was 27). `estimateInsidePerJob` is unchanged:
   *  what the job has cost so far plus that estimate, against the per-job limit. */
  planning: boolean; planReady: boolean; estimateKnown: boolean; estimateCents: number; perJobCents: number; estimateInsidePerJob: boolean;
  todayCents: number; perDayCents: number; todayInsidePerDay: boolean; planCheckOk: boolean;
  goPressed: boolean; goByTai: boolean; waitingOnYou: boolean; accepted: boolean; stopped: boolean;
  /** Questions: asked by a member or the Lead, relayed to Ty by TAI, answers TAI carried back (and how many were spoken),
   *  answers TAI gave from what Ty said earlier, and for the carried ones how many reached the member once or more than once. */
  questionsAsked: number; questionsOpen: number; questionsRelayed: number; answersCarried: number; answersSpoken: number; answeredFromFact: number;
  answersReachedOnce: number; answersReachedTwice: number;
  openWorst: number; openEvents: number; openReply: number; openDesk: number; openPoll: number; openWarm: number; openCall: number; openHub: number; launcherWaitWorstMs: number;
  /** v6.8.8 Gate 0 — screen freezes since the job started: long tasks on the page and the longest (ms). Never judged. */
  longTasks: number; longTaskWorstMs: number;
  /** What the Hub's routing decision costs a spoken turn (tai/controls/speed.ts), with the switch on and with it off: turns
   *  heard, the median and the last time from the end of Ty's speech to the first sound (ms), how many of them waited for
   *  the decision and that wait's median (ms), and how many took no decision. Reported, never judged. */
  soundOnTurns: number; soundOnMedianMs: number; soundOnLastMs: number; decidedOnTurns: number; decisionOnMedianMs: number; undecidedOnTurns: number;
  soundOffTurns: number; soundOffMedianMs: number; soundOffLastMs: number; decidedOffTurns: number; decisionOffMedianMs: number; undecidedOffTurns: number;
}
export type TaiSpeed = Pick<TaiRow, 'soundOnTurns' | 'soundOnMedianMs' | 'soundOnLastMs' | 'decidedOnTurns' | 'decisionOnMedianMs' | 'undecidedOnTurns' | 'soundOffTurns' | 'soundOffMedianMs' | 'soundOffLastMs' | 'decidedOffTurns' | 'decisionOffMedianMs' | 'undecidedOffTurns'>;
const NO_SPEED: TaiSpeed = { soundOnTurns: 0, soundOnMedianMs: 0, soundOnLastMs: 0, decidedOnTurns: 0, decisionOnMedianMs: 0, undecidedOnTurns: 0, soundOffTurns: 0, soundOffMedianMs: 0, soundOffLastMs: 0, decidedOffTurns: 0, decisionOffMedianMs: 0, undecidedOffTurns: 0 };
export interface TaiFacts {
  speed?: TaiSpeed;
  hubOn: boolean; perJobUsd: number | null; perDayUsd: number | null; todayUsd: number; refusedWhileOff: number;
  /** TAI's reading of the job: 'planning' | 'asking' | 'plan-ready' | 'working' | 'result' | 'accepted' | 'stopped' | 'held'. */
  phase: string; estimateUsd: number | null;
  stats: { startedSwitchOn: boolean; startedLimitsSet: boolean; relayed: number; carried: number; spoken: number; fromFact: number; goByTai: number; carriedIds: readonly string[] };
}
/** v6.8.8 Gate 0b (item 5): was Go ever pressed on this job (by Ty or by TAI)? `consentAt` alone said no after a Stop,
 *  because Stop withdraws the approval (a reopened job needs a fresh Go), so a job TAI pressed Go on and later stopped
 *  read goPressed false beside goByTai true. Approval also leaves the authority envelope (never cleared) and a
 *  "plan.approved" event. */
export const goWasPressed = (job: Pick<HubJob, 'consentAt' | 'authorityEnvelope' | 'events'> | null | undefined): boolean =>
  !!job && (!!job.consentAt || !!job.authorityEnvelope?.approvedAt || (job.events ?? []).some(e => e.type === 'plan.approved'));
const cents = (n: number | null | undefined) => Math.max(0, Math.round((Number(n) || 0) * 100));
/** Pure. `job` is the newest job TAI started (null when there is none). */
export function taiRow(job: HubJob | null, f: TaiFacts, open: { total: number; kinds: Record<string, number> } | null = null, launcherWaitMs: number | null = null, longTasks: { count: number; worstMs: number } | null = null): TaiRow {
  const kind = (k: string) => Math.max(0, Math.round(Number(open?.kinds?.[k]) || 0));
  const thread = job?.thread ?? [], briefQs = job?.brief?.questions ?? [];
  const memberQs = thread.filter(m => m.kind === 'question');
  // How many answers reached each question TAI carried: a thread answer per member question; a recorded answer per brief question.
  const reached = f.stats.carriedIds.map(id => briefQs.some(q => q.id === id) ? (briefQs.find(q => q.id === id)?.answer ? 1 : 0) : thread.filter(m => m.kind === 'answer' && m.replyTo === id).length);
  const jobUsd = job && f.estimateUsd != null ? (Number(job.totalUsd) || 0) + f.estimateUsd : null;
  const check = job ? planCheck(job) : null;
  return {
    hubOn: f.hubOn, perJobSet: f.perJobUsd != null, perDaySet: f.perDayUsd != null, refusedWhileOff: Math.max(0, Math.round(f.refusedWhileOff)),
    startedByTai: !!job?.tai, startedSwitchOn: !!job && f.stats.startedSwitchOn, startedLimitsSet: !!job && f.stats.startedLimitsSet,
    planning: f.phase === 'planning', planReady: !!job && job.tasks.length > 0, estimateKnown: f.estimateUsd != null, estimateCents: cents(f.estimateUsd), perJobCents: cents(f.perJobUsd),
    estimateInsidePerJob: jobUsd != null && f.perJobUsd != null && jobUsd <= f.perJobUsd,
    todayCents: cents(f.todayUsd), perDayCents: cents(f.perDayUsd), todayInsidePerDay: f.perDayUsd != null && f.todayUsd <= f.perDayUsd, planCheckOk: !!check?.ok,
    goPressed: goWasPressed(job), goByTai: f.stats.goByTai > 0, waitingOnYou: ['asking', 'plan-ready', 'result', 'held'].includes(f.phase), accepted: f.phase === 'accepted', stopped: f.phase === 'stopped',
    questionsAsked: memberQs.length + briefQs.length, questionsOpen: memberQs.filter(m => m.status === 'open').length + briefQs.filter(q => !q.answer).length,
    questionsRelayed: f.stats.relayed, answersCarried: f.stats.carried, answersSpoken: f.stats.spoken, answeredFromFact: f.stats.fromFact,
    answersReachedOnce: reached.filter(n => n === 1).length, answersReachedTwice: reached.filter(n => n > 1).length,
    openWorst: Math.max(0, Math.round(open?.total ?? 0)), openEvents: kind('events'), openReply: kind('reply'), openDesk: kind('desk'), openPoll: kind('poll'), openWarm: kind('warm'), openCall: kind('call'), openHub: kind('hub'),
    launcherWaitWorstMs: Math.max(0, Math.round(Number(launcherWaitMs) || 0)),
    longTasks: Math.max(0, Math.round(Number(longTasks?.count) || 0)), longTaskWorstMs: Math.max(0, Math.round(Number(longTasks?.worstMs) || 0)),
    ...(f.speed ?? NO_SPEED),
  };
}

/** What the open artifact asked the host for while you used it, as counts. Pure. */
export interface PlayRow {
  receipts: number;
  /** Model calls that reached a provider and completed (the other side moved). */
  liveModelCompleted: number; modelRefused: number; modelFailed: number;
  stateSaved: number; stateRead: number; undeclared: number; permissionDenied: number;
}
export function playRow(receipts: readonly RuntimeReceipt[]): PlayRow {
  const done = (r: RuntimeReceipt) => r.states.some(s => s.state === 'completed');
  const model = receipts.filter(r => r.capability === 'model.invoke');
  return {
    receipts: receipts.length,
    liveModelCompleted: model.filter(r => done(r) && r.dispatched).length,
    modelRefused: model.filter(r => r.states.at(-1)?.state === 'denied').length,
    modelFailed: model.filter(r => ['failed', 'timed-out'].includes(r.states.at(-1)?.state ?? '')).length,
    stateSaved: receipts.filter(r => r.capability === 'state.write' && done(r)).length,
    stateRead: receipts.filter(r => r.capability === 'state.read' && done(r)).length,
    undeclared: receipts.filter(r => r.error?.code === 'undeclared').length,
    permissionDenied: receipts.filter(r => r.error?.code === 'permission-denied').length,
  };
}

/** The first five seconds of an artifact's open, as counts (the Gate 3b Hold: first-open flicker). Measure only. */
export interface OpenRow { firstOpen: boolean; windowMs: number; stageHeightChanges: number; frameSizeReports: number; scrollbarToggles: number; lastStageHeight: number }
export const OPEN_WINDOW_MS = 5000;
export function openCounter(now: () => number = () => Date.now(), windowMs = OPEN_WINDOW_MS) {
  const t0 = now();
  let heights = 0, reports = 0, toggles = 0, lastH: number | undefined, lastBar: boolean | undefined;
  const within = () => now() - t0 <= windowMs;
  return {
    stageHeight(h: number) { if (!within() || !Number.isFinite(h)) return; if (lastH !== undefined && h !== lastH) heights++; lastH = h; },
    sizeReport() { if (within()) reports++; },
    scrollbar(shown: boolean) { if (!within()) return; if (lastBar !== undefined && shown !== lastBar) toggles++; lastBar = shown; },
    row(firstOpen: boolean): OpenRow { return { firstOpen, windowMs, stageHeightChanges: heights, frameSizeReports: reports, scrollbarToggles: toggles, lastStageHeight: Math.round(lastH ?? 0) }; },
  };
}
const opened = new Set<string>();
/** True the first time this artifact revision is opened in this run of the app. */
export function isFirstOpen(key: string): boolean { if (opened.has(key)) return false; opened.add(key); return true; }

type Store = (run: Record<string, unknown>) => Promise<unknown>;

/** A writer that stores a row only when it differs from the last one it stored. */
/** v6.8.8 Gate 0b (item 4): the stored probe row may carry, BESIDE its numbers-and-flags metrics, what was running in the
 *  five longest freezes (perf/longTasks.ts freezesBetween): file and function names, invoker types and durations only. */
export interface ProbeRowExtra { freezes?: Freezes }
export function probeRowWriter<T extends object>(suite: string, opts: { store?: Store; now?: () => number } = {}): (row: T, extra?: ProbeRowExtra) => boolean {
  const runId = `${suite}-${Date.now().toString(36)}`;
  let last = '';
  return (row, extra = {}) => {
    const key = JSON.stringify([row, extra.freezes ?? null]);
    if (key === last) return false;
    last = key;
    const source = typeof __LOCAI_SOURCE__ === 'undefined' ? { commit: 'unknown', tree: 'unknown', dirty: true } : __LOCAI_SOURCE__;
    const at = (opts.now ?? Date.now)();
    void Promise.resolve((opts.store ?? putBenchRun)({ id: `${runId}-${at}`, kind: 'probe', suiteId: suite, at, event: suite, runId, source, metrics: row, ...(extra.freezes ? { freezes: extra.freezes } : {}) })).catch(() => null);
    return true;
  };
}
