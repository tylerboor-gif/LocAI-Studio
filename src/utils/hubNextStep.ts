// ── hubNextStep.ts (v6.8.7.5 Gate 3b) — ONE NEXT STEP, THE JOB PANEL'S ROWS, THE THREAD'S SHAPE ──
//
// Pure functions the Gate 3b screen renders from:
//   verificationDecision — a job paused because its checks failed: what failed in one sentence, and whether Repair again
//                          and Accept anyway can be pressed (and why not)
//   nextStep             — the single thing to click next (Plan, Go, Answer, Decide, Review / Accept, Open artifact); the
//                          screen pulses exactly that one, and the matching "Needs you" chip
//   defaultRecipient     — who the reply box talks to: the member who is mid-turn, else the Lead
//   sendReason           — the plain-words reason a send button is greyed
//   foldPassingChecks    — runs of passing checks become one line ("11 checks passed · Show")
//   jobPanel             — the right rail's Job panel rows: crew, checks, money, settings, files
//   showStageStrip       — whether the Draft › … › Complete strip is shown (Gate 4: large jobs only, from hubSize.ts)
//
// Availability still comes from jobActions (hubJobActions.ts) and the repair rules (hubRepair.ts); nothing here decides
// what is allowed, it only reads it.

import { checkedStatement } from './hubCandidate';
import { spendLine, limitsSummary, LIMIT_CHOICES } from './hubJobLimits';
import { crewLine } from './hubBrief';
import type { HubJob, HubTask } from './hub';
import { taskDeliveryState, jobArtifactRecords } from './hub';
import type { JobActionState } from './hubJobActions';
import type { PrimaryAction } from './hubShell';
import type { NeedKind } from './hubShell';
import type { ThreadEntry } from './hubThread';
import { waitingOnOwner } from './hubThread';
import { repairRootId, repairCeiling } from './hubRepair';
import { repairsIn, nextRepairLimit, priorRepairCostUsd } from './hubRepairLimit';
import { isCodeChangeProducer, reviewPolicyOf } from './hubLifecycle';
import { fmtUsd } from './hubCost';
import { CI_NO_CHANGE, noChangeTask, isCiLaneJob, publishingEnded } from './hubCiLane';
import { COPY_WRITE_TOOLS } from './hubJobWorkspace';
import { jobSpendTruth, spendTruthLabel } from './hubSpendTruth';
import { spendingAuthority } from './fullSendAuthority';
import { showsStages } from './hubSize';
import { recheckOffer, type RecheckOffer } from './hubRecheck';

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

// ── A job paused for a verification decision ────────────────────────────────
export interface VerificationDecision {
  taskId: string;
  failed: number; notRun: number; total: number;
  /** Repairs already made in this task's lineage, and the ceiling. */
  repairs: number; maxRepairs: number;
  /** "5 of 8 checks failed after 1 repair". */
  sentence: string;
  repair: { enabled: boolean; reason?: string; estimate: string };
  acceptAnyway: { enabled: boolean; reason?: string };
  artifactId?: string;
  /** v6.8.7.5 Gate 6a — present when a check was blocked for a reason outside the artifact (a refused call, a cut-off reviewer). */
  recheck?: RecheckOffer;
  /** v6.8.8.5 Gate L (L5) — the writer made no change: closing as "nothing to change" is the first choice, at no cost. */
  noChange?: boolean;
  /** v6.8.8.5 session 2 (Gate R, R2): at the repair limit, the choice to allow one more (raises Repairs to `value` and queues it). */
  allowMore?: { value: number; label: string };
  /** v6.8.8.5 session 2 (Gate R, R2): a repair of this lineage is queued and has not run. */
  queued?: number;
}

/** The task waiting for your decision because its checks failed or could not run, if any. */
export function decisionTask(job: Pick<HubJob, 'tasks'>, busy = false): HubTask | undefined {
  /* v6.8.8.5 session 2 (Gate R, R3): while a repair of the task's lineage is queued or running, the Hub is repairing on its
     own: that is not a decision of the owner's (on Ty's Mac, 12-02, "checks failed · your call" and "Needs you" showed while
     automatic repairs ran and pushed). */
  /* A queued repair counts only while the job runs: a paused job with a queued repair is still the owner's to see (the card
     says the repair is queued and why it has not run). */
  return job.tasks.find(t => t.status === 'review' && taskDeliveryState(t) === 'verification-needs-attention' && !repairUnderway(job, t, busy));
}
/** A repair of this task's lineage that is running, or queued while the job runs. */
export function repairUnderway(job: Pick<HubJob, 'tasks'>, t: HubTask, busy = false): HubTask | undefined {
  const root = repairRootId(t);
  return job.tasks.find(x => x.id !== root && x.id !== t.id && repairRootId(x) === root && (x.status === 'doing' || (busy && x.status === 'todo')));
}
/** v6.8.8.5 session 2 (Gate R, R3): the repair the Hub is running on its own, as "repair 2 of 3", or null. */
export function repairingNow(job: Pick<HubJob, 'tasks' | 'settings'>): { generation: number; of: number; title: string } | null {
  const r = job.tasks.find(x => x.repairOfTaskId && x.status === 'doing') ?? job.tasks.find(x => x.repairOfTaskId && x.status === 'todo');
  if (!r) return null;
  return { generation: r.repairGeneration ?? 1, of: repairCeiling(r, job.settings.maxRepairs), title: job.tasks.find(x => x.id === repairRootId(r))?.title ?? r.title };
}

export function verificationDecision(job: HubJob, opts: { busy?: boolean } = {}): VerificationDecision | null {
  const t = decisionTask(job, !!opts.busy);
  if (!t) return null;
  const checks = t.checkResults ?? [];
  const failed = checks.filter(c => !c.passed && !c.inconclusive).length;
  const notRun = checks.filter(c => c.inconclusive).length;
  const root = repairRootId(t);
  /* v6.8.8.5 session 2 (Gate R, R2): a queued repair is not a used one. */
  const { used: repairs, queued } = repairsIn(job.tasks, t);
  const maxRepairs = repairCeiling(t, job.settings.maxRepairs);
  /* v6.8.8.5 session 2 (Gate R, R5): a job that can no longer push says so here, and offers no repair. */
  const ended = isCiLaneJob(job) ? publishingEnded(job) : null;
  const more = !opts.busy && !queued && !ended && repairs >= maxRepairs ? nextRepairLimit(repairs, LIMIT_CHOICES.maxRepairs) : undefined;
  const after = repairs ? ` after ${plural(repairs, 'repair')}` : '';
  /* v6.8.8.5 Gate A (A4): a writer that changed nothing is said as that. Nothing was pushed, so there is nothing to recheck;
     sending it back is the next step, and only when its last turn had a tool that changes the copy (no repair call is spent
     while the tool it needs is unavailable). */
  const noChange = checks.some(c => c.target === CI_NO_CHANGE);
  const lastTurn = t.writerTurns?.at(-1);
  const toolMissing = noChange && lastTurn && !lastTurn.tools.some(n => (COPY_WRITE_TOOLS as readonly string[]).includes(n))
    ? `The writer was not offered a tool that changes the copy (it had ${lastTurn.tools.join(', ') || 'none'}), so a repair would end the same way. Revise the plan or the crew.` : undefined;
  const sentence = noChange ? `The writer made no change${after}` : checks.length === 0 ? `The checks did not run${after}`
    : failed ? `${failed} of ${plural(checks.length, 'check')} failed${after}`
      : `${notRun} of ${plural(checks.length, 'check')} could not run${after}`;
  const rootTask = job.tasks.find(x => x.id === root);
  const est = t.estimateUsd ?? rootTask?.estimateUsd;
  const repairReason = opts.busy ? 'The job is still working.' : toolMissing ? toolMissing
    : ended ? (queued ? `Repair ${repairs + 1} of ${maxRepairs} is queued and cannot run. ${ended}` : ended)
    : queued ? `Repair ${repairs + 1} of ${maxRepairs} is queued and has not run yet; it runs when the job continues.`
      : repairs >= maxRepairs ? `The repair limit is reached (${repairs} of ${maxRepairs}).${more ? ' Allow one more repair, or revise the plan.' : ' Revise the plan.'}`
        : undefined;
  const prior = priorRepairCostUsd(job.tasks);
  const code = isCodeChangeProducer(job, t);
  const recheck = noChange ? null : recheckOffer(job, t.id, opts);
  return {
    taskId: t.id, failed, notRun, total: checks.length, repairs, maxRepairs, sentence,
    repair: { enabled: !repairReason, reason: repairReason, estimate: prior != null ? `est ${fmtUsd(prior)} (earlier repairs)` : typeof est === 'number' && est > 0 ? `est ${fmtUsd(est)}` : 'estimate pending' },
    ...(more != null ? { allowMore: { value: more, label: `Allow one more repair${prior != null ? ` · est ${fmtUsd(prior)}` : ''}` } } : {}),
    ...(queued ? { queued } : {}),
    acceptAnyway: code ? { enabled: false, reason: 'A code change’s required checks cannot be accepted away. Repair it or revise the plan.' }
      : opts.busy ? { enabled: false, reason: 'The job is still working.' } : { enabled: true },
    artifactId: t.producedArtifactIds?.[0] ?? t.verifiedArtifactIds?.[0],
    ...(recheck ? { recheck } : {}),
    ...(noChange ? { noChange: true } : {}),
  };
}

// ── The single next thing to click ──────────────────────────────────────────
export type NextKind = 'plan' | 'go' | 'answer' | 'decide' | 'review' | 'accept' | 'open-artifact';
export interface NextStep {
  kind: NextKind;
  /** Where the pulse goes: the header's primary button (and the rail's copy of it), or a member question's Answer. */
  target: 'primary' | 'answer';
  questionId?: string;
  /** The "Needs you" chip that pulses with it, when there is one. */
  need?: NeedKind;
}

const PRIMARY_NEXT: Partial<Record<PrimaryAction['kind'], { kind: NextKind; need?: NeedKind }>> = {
  plan: { kind: 'plan' }, 'plan-again': { kind: 'plan' },
  go: { kind: 'go', need: 'plan' }, run: { kind: 'go' },
  decide: { kind: 'decide', need: 'decision' },
  /* v6.8.8.5 Gate L (L4): a stop is a decision of yours; its pill is the stop's. */
  'resolve-stop': { kind: 'decide', need: 'stop' },
  /* v6.8.8.5 session 3 (Gate U): the grant's and the blocked job's pills pulse with their step. */
  'renew-grant': { kind: 'decide', need: 'grant' }, 'run-blocked': { kind: 'decide', need: 'blocked' },
  'review-task': { kind: 'review', need: 'result' }, 'review-result': { kind: 'review', need: 'result' },
  'accept-task': { kind: 'accept', need: 'result' }, 'accept-result': { kind: 'accept', need: 'result' },
  'open-result': { kind: 'open-artifact' },
};

/**
 * One at a time. A member waiting on your answer comes first (the work is stopped on it); otherwise the header's primary
 * action, when it is one of the steps you take (Stop, Cancel and Reopen are not "next steps") and it can be pressed.
 */
export function nextStep(job: HubJob, primary: PrimaryAction | null): NextStep | null {
  const q = waitingOnOwner(job).questions[0];
  if (q) return { kind: 'answer', target: 'answer', questionId: q.id, need: 'question' };
  if (!primary || !primary.enabled) return null;
  const m = PRIMARY_NEXT[primary.kind];
  const need = m?.need === 'decision' && noChangeTask(job) ? 'no-change' as const : m?.need;
  return m ? { kind: m.kind, target: 'primary', ...(need ? { need } : {}) } : null;
}

/** v6.8.8.12 s2B (0.2; Ty 12-23: one notice, said three times). Everything this job needs from Ty is the very step its primary button
 *  takes, and there is no more to say about it: the status chip and Next step already carry it, so nothing else repeats it. */
export const onlyRepeatsPrimary = (mine: ReadonlyArray<{ kind: NeedKind }>, next: NextStep | null, sentences: readonly string[] = []): boolean =>
  mine.length > 0 && next?.target === 'primary' && !!next.need && mine.every(n => n.kind === next.need) && sentences.length === 0;

// ── The reply box ────────────────────────────────────────────────────────────
/** The member who is mid-turn, else the Lead (else the only member). */
export function defaultRecipient(job: Pick<HubJob, 'roles'>, midTurn: readonly string[]): string | undefined {
  const live = midTurn.find(id => job.roles.some(r => r.id === id));
  if (live) return live;
  return (job.roles.find(r => r.kind === 'lead') ?? (job.roles.length === 1 ? job.roles[0] : undefined))?.id;
}

/** Why a send button is greyed, in plain words. Undefined when it can be pressed. */
export function sendReason(job: Pick<HubJob, 'roles'>, toId: string, mode: 'queue' | 'steer' | 'ask', midTurn: readonly string[], action: JobActionState, waiting?: string): string | undefined {
  if (action.enabled) return undefined;
  const name = (id: string) => job.roles.find(r => r.id === id)?.name ?? id;
  if (mode === 'steer') {
    const live = midTurn.filter(id => job.roles.some(r => r.id === id));
    /* v6.8.8.5 session 3 (Gate 0.4): what the job is doing instead, when it is waiting on the CI Mac. */
    if (!live.length) return waiting ? `Nobody is mid-turn: ${waiting}` : 'Nobody is mid-turn, so there is nothing to steer.';
    if (!live.includes(toId)) return `${name(toId)} is not mid-turn; ${live.map(name).join(' and ')} ${live.length === 1 ? 'is' : 'are'}. Pick ${live.length === 1 ? 'them' : 'one'} under To to steer.`;
  }
  return action.reason;
}

// ── The conversation's shape ─────────────────────────────────────────────────
export type ThreadItem = { kind: 'entry'; entry: ThreadEntry } | { kind: 'passed'; id: string; entries: ThreadEntry[] };
const isPassingCheck = (e: ThreadEntry) => (e.kind === 'check' || e.kind === 'acceptance') && e.status === 'pass';

/** Two or more passing checks in a row become one line. Each failed or not-run check keeps its own line. */
export function foldPassingChecks(entries: readonly ThreadEntry[]): ThreadItem[] {
  const out: ThreadItem[] = [];
  let run: ThreadEntry[] = [];
  const flush = () => {
    if (run.length >= 2) out.push({ kind: 'passed', id: `passed:${run[0].id}`, entries: run });
    else for (const e of run) out.push({ kind: 'entry', entry: e });
    run = [];
  };
  for (const e of entries) {
    if (isPassingCheck(e)) { run.push(e); continue; }
    flush();
    out.push({ kind: 'entry', entry: e });
  }
  flush();
  return out;
}

export const passedLine = (n: number) => `${plural(n, 'check')} passed`;

// ── The right rail's Job panel ───────────────────────────────────────────────
export interface CrewRow { roleId: string; name: string; icon?: string; doing: string; live: boolean; waiting: boolean }
export interface JobPanelRows {
  crew: CrewRow[];
  /** v6.8.8.4 Gate D3: the crew in one line, from the same words as the draft and the plan reply (hubBrief crewLine). */
  crewLine: string;
  checks: { passed: number; total: number; label: string };
  money: { label: string; settled: string; limit: string };
  settings: { runs: string; spending: string; limits: string; crew: string };
  files: Array<{ id: string; title: string; revision: number }>;
}

/** The checks that still stand: a task's results until a repair replaced it, plus the latest result per criterion. */
export function standingChecks(job: Pick<HubJob, 'tasks' | 'acceptanceEvidence'>): { passed: number; total: number } {
  const replaced = new Set(job.tasks.map(t => t.repairOfTaskId).filter((id): id is string => !!id));
  let passed = 0, total = 0;
  for (const t of job.tasks) {
    if (replaced.has(t.id)) continue;
    /* Gate T: a task's acceptance results restate the checker's verdicts, which are counted once, below. */
    for (const c of t.checkResults ?? []) { if (c.kind === 'acceptance') continue; total++; if (c.passed && !c.inconclusive) passed++; }
  }
  const latest = new Map<string, { status: string; at: number }>();
  for (const r of job.acceptanceEvidence ?? []) { const prev = latest.get(r.criterionId); if (!prev || r.at >= prev.at) latest.set(r.criterionId, { status: r.status, at: r.at }); }
  for (const r of latest.values()) { total++; if (r.status === 'PASS') passed++; }
  return { passed, total };
}

const REVIEW_WORDS = { 'final-output': 'review at the end', 'every-task': 'review every task', off: 'no review' } as const;

export function jobPanel(job: HubJob, midTurn: readonly string[]): JobPanelRows {
  const asked = new Set(waitingOnOwner(job).questions.map(q => q.roleId));
  const crew = job.roles.map(r => {
    const mine = job.tasks.filter(t => (t.workerOverride?.executionRoleId ?? t.roleId) === r.id);
    const doing = mine.find(t => t.status === 'doing');
    const live = midTurn.includes(r.id);
    const waiting = asked.has(r.id);
    const todo = mine.filter(t => t.status === 'todo').length;
    const review = mine.filter(t => t.status === 'review').length;
    const words = waiting ? 'Waiting on your answer'
      : doing ? `Working on “${doing.title}”`
        : review ? `${plural(review, 'result')} waiting for you`
          : todo ? `${plural(todo, 'task')} to do`
            : mine.length ? (mine.every(t => t.status === 'done') ? 'Done' : `${plural(mine.length, 'task')}`)
              : r.kind === 'lead' ? 'Leads the crew' : 'No tasks yet';
    return { roleId: r.id, name: r.name, icon: r.icon, doing: words, live: live || !!doing, waiting };
  });
  const { passed, total } = standingChecks(job);
  const authority = spendingAuthority(job);
  const settled = spendTruthLabel(jobSpendTruth(job));
  const limitUsd = authority.targetUsd;
  const limit = limitUsd > 0 ? `${fmtUsd(limitUsd)} ${authority.knownCeilingMode === 'hard' ? 'limit' : 'target'}` : 'no limit';
  const parallel = Math.max(1, job.settings.maxParallel || 1);
  const policy = job.settings.buildCrew?.recoveryPolicy ?? (job.settings.buildCrew?.autoFailover ? 'cost-aware' : 'ask');
  return {
    /* v6.8.8.5 session 4 (Gate T): once the change has been checked, the crew line says what the crew did, not the plan. */
    crew, crewLine: (() => { const did = job.codeJob ? checkedStatement(job) : null; return did && (did.reader || did.ci) ? crewLine(job, { did: `${did.short}${did.reader ? ` · ${did.reader.model} read ${did.reader.whole ? 'the whole diff' : 'part of the diff'}` : ''}` }) : crewLine(job); })(),
    /* v6.8.8.5 session 4 (Gate T): a repository job's checks are said as the Job tab and the draft say them. */
    checks: { passed, total, label: job.codeJob ? (checkedStatement(job).short || 'No checks yet') : total ? `${passed} of ${total} passed` : 'No checks yet' },
    money: { settled, limit, label: limitUsd > 0 ? `${settled} of ${limit}` : `${settled} · no limit` },
    settings: {
      runs: `${parallel === 1 ? 'One at a time' : `${parallel} at once`} · ${REVIEW_WORDS[reviewPolicyOf(job.settings)]}`,
      /* v6.8.8.5 Gate L (L1): the same true sentence as the sheet's spend limit (hubJobLimits.spendLine). */
      spending: spendLine(job),
      limits: limitsSummary(job),
      crew: `${plural(job.roles.length, 'member')} · ${policy === 'ask' ? 'asks you if a worker stops' : policy === 'resume-same' ? 'resumes the same worker' : 'cost-aware failover'}`,
    },
    files: jobArtifactRecords(job).map(r => ({ id: r.id, title: r.title, revision: r.revision })),
  };
}

// ── The stage strip ──────────────────────────────────────────────────────────
/** v6.8.7.5 Gate 4 — size decides (hubSize.ts): the Draft › … › Complete strip belongs to large jobs (code jobs, build-from-plan). */
export function showStageStrip(job: Pick<HubJob, 'tasks' | 'estimate' | 'codeJob' | 'settings' | 'repairContext'>): boolean {
  return showsStages(job);
}
