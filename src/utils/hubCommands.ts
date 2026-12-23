// ── hubCommands.ts (v6.8.7.5 Gate 1) — THE ONE WAY TO ACT ON A JOB ───────────
//
// start · go · revise · say · answer · stop · reopen · accept · sendBack · fixPlan · recheck · approveBuild · openDraftPr ·
// attach · secondOpinion · draftProcedure · keepProcedure (Gate 9).
//
// Every command returns `{ ok, reason }` and wraps a function that already
// exists in hub.ts. The screen (Gates 2–3) and TAI (Gate 8) call nothing else,
// so a button and a spoken request can never disagree about what is allowed.
//
// Availability and "why not" come from `jobActions` / `sayAction`
// (hubJobActions.ts), never from the caller. A command that starts work says
// "started", not "done" (house rule 4): `go` and `start` return as soon as the
// work is under way.

import { carryOffer, carryBrief, carrierLive } from './hubCarryOnto';
import {
  getJobs, setJobs, newJob, newJobForProject, planFingerprint, estimatePlan, planJob, runJob, approvePlanRevision, planApprovalBlockers, revisePlanWithIntent,
  stopJob, stopJobByOwner, reopenStoppedJob, acceptArtifact, requestArtifactRevision, canContinueJob, continueProblem,
  isJobRunning, isJobPlanning, isJobBusy, isHistoricalJob, runHubWorkerTurn, hubThreadStore,
  acceptTask, rejectTask, acceptDespiteWarning, verifySavedOutput, recheckSavedOutput, returnJobToDraft, returnJobToPlan, resetScratchJobToDraft, clearDraft,
  type HubEngineDeps, type HubJob, type HubRole, type JobSettings,
  patchJob, logJob, updateJobLimit, releaseOwnerStop, closeAsNothingToChange, acceptWrittenTask, handTaskOver,
  requestPlanning, dropPlanRequest, ownerAccept, ownerAcceptWithReview, ownerReject, ownerRevise, type FailureAttribution,
} from './hub';
import { jobActions, sayAction, type JobActions, type JobActionState, type JobRuntime } from './hubJobActions';
import { addThreadMessage, answerQuestion, midTurnRoleIds, waitingOnOwner, type SayMode } from './hubThread';
import { estimateTurn, formatUsd } from './hubCost';
import { archiveJob, unarchiveJob, savePlanEdits } from './hubMissionControl';
import { requestScopedRepair } from './hubRepair';
import { verificationDecision } from './hubNextStep';
import { repositoryCrew, repositoryReadiness, isCiLaneJob, publishingEnded } from './hubCiLane';
import { makeBrief, briefGoal, answerBriefQuestion, jobNameFrom, type HubBrief } from './hubBrief';
import { planCheck, fixRequest } from './hubPlanCheck';
import { liveProofOffer, liveProofConsent } from './hubProof';
import { runRecheck, stopRecheck, isRechecking } from './hubRecheck';
import { repairLimitOf } from './hubRepairLimit';
import { approveBuild as approveBuildSheet, readDraftPrState, checkBaseForPlan, buildConsentNeeded, fixWithHubOffer, followBuild, newBuildRecord, openDraftPr as openBuildDraftPr, recordDiffSummary, recordRemoteReceipts, recoverBuild, renewGrant, settleBuild, stageBuildCopy, type BuildRecovery, ticketBrief, type SheetState } from './hubBuild';
import { getTickets, linkTicketToJob } from './tickets';
import { ensurePlanMap } from './hubPlanMap';
import { attachToJob, attachmentRecords, briefAttached, recordOf, hasHeldFiles, mergeWithinLimits, releaseHeldFiles, removeHeldFile, type AttachedFile } from './hubJobFiles';
import { chosenProcedure, discardProcedureDraft, ensureProceduresLoaded, keepProcedure as keepProcedureText, loadChosenProcedure, procedureIndex, startProcedureDraft } from './hubProcedures';
import { runSecondOpinion, secondOpinionEstimate, stopSecondOpinion, type OpinionChoice } from './hubSecondOpinion';

import { stopOf, type StopChoiceId } from './hubStops';
import { remainingItems } from './hubJobLimits';
import { cardIsStale, pendingCards, taskOfCard, type CardExpectation, type ReviewCard } from './hubReviewCard';

export interface CommandResult { ok: boolean; reason?: string }
/** v6.8.8.12 session 2A (0.3): Ty's answer to the whole job's result, from Mission Control's state pill. */
export type OwnerDecision = { kind: 'accept' | 'revise'; note?: string } | { kind: 'accept-review' } | { kind: 'reject'; attribution: FailureAttribution; contributors?: FailureAttribution[]; note?: string };
/** A job starts from one box. `ask` (with optional plain `acceptance` lines) is the brief; `goal` is the older hand-written form. */
export interface StartBrief { ask?: string; acceptance?: string | readonly string[]; goal?: string; name?: string; projectId?: string; settings?: Partial<JobSettings>; roles?: HubRole[];
  /** v6.8.7.5 Gate 6a — the never-run draft whose settings the box's "change" edited; it becomes this job. */
  draftId?: string;
  /** v6.8.7.5 Gate 7 — "Fix with the Hub": the brief is this GitHub ticket, and the job is a code job on this repository. */
  ticket?: { ticketId: string; rootId: string };
  /** v6.8.8.4 Gate C (C6) — one start for a repository job, whoever asks (a Work Queue ticket, the one box with "LocAI's
   *  code" on, a New models card, TIA later): the registered root and, when there is one, the ticket. `ticket` above is the
   *  same thing said the old way. */
  repository?: { rootId: string; ticketId?: string; /** v6.8.8.12 s2A (0.4): the branch Ty chose; absent: the folder's own */ branch?: string };
  /** v6.8.8.4 Gate E (E3): the model a repository job wires in ("Integrate with the Hub"). */
  integrates?: import('./hubBuildThread').IntegrationTarget[];
  /** v6.8.7.5 Gate 8 — TAI started it from your words: the job is marked, so it also shows on Today as a TAI job. */
  startedBy?: 'tai';
  /** v6.8.7.5 Gate 9 — files attached in the box (or carried from a Roundtable). Held on this Mac until Go. */
  files?: readonly AttachedFile[]; filesFrom?: 'box' | 'roundtable';
  /** v6.8.7.5 Gate 9 — a Roundtable's dissent, carried to the Lead as open questions. */
  open?: readonly string[];
  /** v6.8.7.5 Gate 9 — a Roundtable's structured hand-off (the real source evidence behind its answers), kept on the job as
   *  `roundtableHandoff`, which the Lead's planning turn already renders. */
  handoff?: import('./handoffEnvelope').RoundtableHandoff }

const refuse = (reason: string): CommandResult => ({ ok: false, reason });
const jobOf = (jobId: string): HubJob | undefined => getJobs().find(j => j.id === jobId);
const GONE = 'That job no longer exists.';

// ── Side turns ("Ask now") in flight, so Stop can end them ─────────────────
const sideAsks = new Map<string, AbortController>();
const sideKey = (jobId: string, roleId: string) => `${jobId}\u0000${roleId}`;
/* Gate 9 — attached files still being saved, and Go's step that releases them (Stop ends it). */
const holds = new Map<string, Promise<void>>();
const preparing = new Set<string>();
void ensureProceduresLoaded().catch(() => undefined);
const sideAskRoleIds = (jobId: string) => [...sideAsks.keys()].filter(k => k.startsWith(`${jobId}\u0000`)).map(k => k.slice(jobId.length + 1));

/** The live facts every availability answer is derived from. */
export function jobRuntime(jobId: string): JobRuntime {
  return { running: isJobRunning(jobId), planning: isJobPlanning(jobId), midTurnRoleIds: midTurnRoleIds(jobId), sideAskRoleIds: sideAskRoleIds(jobId) };
}

/** A member by id, or the Lead by the word "lead". */
export function memberOf(job: HubJob, member: string): HubRole | undefined {
  return job.roles.find(r => r.id === member)
    ?? (member === 'lead' ? job.roles.find(r => r.kind === 'lead') ?? (job.roles.length === 1 ? job.roles[0] : undefined) : undefined);
}

const SIDE_REPLY_TOKENS = 700;
function sideTurnText(job: HubJob, role: HubRole, question: string): { system: string; user: string } {
  const last = [...job.tasks].filter(t => (t.workerOverride?.executionRoleId ?? t.roleId) === role.id && (t.prompt || t.result || t.live))
    .sort((a, b) => (b.startedAt ?? 0) - (a.startedAt ?? 0))[0];
  const reply = last?.result ?? last?.live ?? (role.kind === 'lead' ? job.summary ?? job.planText : undefined);
  const system = `You are the ${role.name} in a small crew. ${role.brief}\n\nThe owner is asking you a side question about your work on this job. Answer briefly and plainly. You have no tools on this turn and you cannot change any file; do not claim that you did.`;
  const user = `Goal of the job: ${job.goal}`
    + (last?.prompt ? `\n\nThe end of your last task prompt (“${last.title}”):\n${last.prompt.slice(-2000)}` : '')
    + (reply ? `\n\nThe end of your last reply:\n${reply.slice(-3000)}` : '')
    + `\n\nThe owner asks: ${question}`;
  return { system, user };
}

export function hubCommands(deps: HubEngineDeps) {
  /** Every command's availability for this job, and who is waiting on the owner. */
  function state(jobId: string): { actions: JobActions; say: (member: string, mode: SayMode) => JobActionState; waiting: ReturnType<typeof waitingOnOwner> } {
    const job = jobOf(jobId) ?? null;
    const runtime = jobRuntime(jobId);
    return {
      actions: jobActions(job, runtime),
      say: (member, mode) => sayAction(job, job ? memberOf(job, member)?.id ?? member : member, mode, runtime),
      waiting: waitingOnOwner(job),
    };
  }

  /** A new job from a brief. With a Lead on the crew, planning starts; nothing runs until `go`. */
  function start(input: StartBrief): CommandResult & { jobId?: string; planning?: boolean } {
    /* Gate 7 — a ticket job is an ordinary job whose brief is the issue: title and body are the ask, its checklist the acceptance lines. */
    const repo = input.repository ?? (input.ticket ? { rootId: input.ticket.rootId, ticketId: input.ticket.ticketId } : undefined);
    const ticket = repo?.ticketId ? getTickets().find(t => t.id === repo.ticketId) : undefined;
    if (repo?.ticketId) {
      if (!ticket) return refuse('That ticket no longer exists.');
      const offer = fixWithHubOffer([ticket], repo.rootId);
      if (!offer.enabled) return refuse(offer.reason ?? 'This ticket cannot start a job.');
    }
    if (repo && !/^[A-Za-z0-9._-]{1,120}$/.test(repo.rootId)) return refuse('That repository is not registered.');
    const brief: StartBrief = ticket ? { ...input, ...ticketBrief(ticket) } : input;
    const stored: HubBrief | undefined = brief.ask?.trim() ? makeBrief(brief.ask, brief.acceptance) : undefined;
    /* Gate 9 — attached files within the limits (a count and a size go on the brief, nothing else); the saved procedures'
       names and descriptions; a Roundtable's open questions. */
    const files = brief.files?.length ? mergeWithinLimits([], brief.files) : null;
    if (input.files?.length && !files?.accepted.length) return refuse(files?.problems[0] ?? 'Those files cannot be attached.');
    /* v6.8.8.5 session 4 (Gate T, audit H14): a file that does not fit was dropped one by one and the job went on to paid
       planning without it, saying nothing. Now nothing starts until every attached file fits, and each problem is named. */
    if (input.files?.length && files && files.accepted.length < input.files.length) return refuse(`Not started: ${input.files.length - files.accepted.length} of ${input.files.length} attached files cannot be attached (${files.problems.join(' ')}). Remove or shrink ${input.files.length - files.accepted.length === 1 ? 'it' : 'them'}, then start again. Nothing was spent.`);
    if (stored && files?.accepted.length) stored.attached = briefAttached(files.accepted);
    if (stored && !ticket) { const index = procedureIndex(); if (index.length) stored.procedures = index; }
    if (stored && input.open?.length) stored.open = [...new Set(input.open.map(q => q.replace(/\s+/g, ' ').trim()).filter(Boolean))].slice(0, 12).map(q => q.slice(0, 500));
    const goal = stored ? briefGoal(stored) : (brief.goal ?? '').trim();
    if (!goal) return refuse('Say what you want made first.');
    const name = brief.name?.trim() || jobNameFrom(stored?.ask ?? goal);   // v6.8.8 Gate 0 (issue 62): a short name on a word boundary
    /* A job with no Project is born Standalone (its files live in its own workspace), exactly as ＋ New job always made it. */
    /* v6.8.8.5 Gate A (A6): the one readiness check, here too, so no caller starts a repository job its crew cannot finish. */
    if (repo) { const ready = repositoryReadiness(repositoryCrew(brief.roles ?? [])); if (!ready.ready) return refuse(`Not ready to start: ${ready.reason}`); }
    const draft = brief.draftId ? jobOf(brief.draftId) : undefined;
    if (brief.draftId && (!draft || draft.status !== 'draft' || draft.tasks.length || isJobBusy(draft.id))) return refuse('Those settings belong to a job that has already started.');
    const job = draft ? { ...draft, name, goal, settings: { ...draft.settings, ...brief.settings }, updatedAt: Date.now() }
      : brief.projectId ? newJob(name, brief.projectId, goal, brief.settings) : newJobForProject(name, null, goal, brief.settings);
    if (stored) job.brief = stored;
    if (brief.startedBy === 'tai') job.tai = { startedAt: Date.now() };
    if (brief.handoff) job.roundtableHandoff = brief.handoff;
    /* v6.8.8.4 Gate C (C7): a role's limit is never above the job's (a preset's $3 writer on a $2 job read as $3). */
    job.roles = (brief.roles ?? []).map(r => (job.settings.jobCeilingUsd > 0 && (r.ceilingUsd ?? 0) > job.settings.jobCeilingUsd ? { ...r, ceilingUsd: job.settings.jobCeilingUsd } : r));
    if (repo) {
      /* A repository job's crew is the Lead and the members that write: every worker task ends in a checkpoint the CI Mac
         (or a provider sandbox) checks, and a read-only checker cannot make one. */
      job.roles = repositoryCrew(job.roles);
      /* The same state "Make contained code job" set by hand, on the repository; the copy (its commit) is staged below. */
      if (ticket) job.ticketIds = [ticket.id];
      job.codeJob = { mode: 'fix', source: { kind: 'root', rootId: repo.rootId }, staging: { startedAt: Date.now() } };
      job.settings = { ...job.settings, output: 'job', maxRepairs: repairLimitOf(job.settings) };
      job.build = { ...newBuildRecord(ticket ?? null, repo.rootId, name, input.repository?.branch), ...(input.integrates?.length ? { integrates: input.integrates.map(t => ({ provider: t.provider, model: t.model })) } : {}) };
    }
    if (files?.accepted.length) job.attachments = files.accepted.map(f => recordOf(f, brief.filesFrom ?? 'box', job.createdAt));
    setJobs(prev => draft ? prev.map(j => j.id === job.id ? job : j) : [...prev, job]);
    /* The bytes are saved on this Mac (held, not readable by the crew) while the Lead plans from the count alone. */
    if (files?.accepted.length) holds.set(job.id, attachmentRecords(files.accepted, brief.filesFrom ?? 'box', job.createdAt)
      .then(records => attachToJob(hubThreadStore, job.id, files.accepted, brief.filesFrom ?? 'box', { records })).then(() => undefined));
    const canPlan = job.roles.some(r => r.kind === 'lead') || job.roles.length === 1;
    /* v6.8.8.5 Gate L (L4): planning is under way from this press (the board shows it and Cancel, not the old Plan button). */
    if (canPlan) requestPlanning(job.id);
    if (repo) {
      if (ticket) linkTicketToJob(ticket.id, job.id);
      /* v6.8.8.4 Gate C (C6): a repository start plans on the same press as any other job (the estimate was shown first):
         its copy is staged from the commit, the base is checked (the commit, the branch, what of the folder is left out;
         a refusal says why, before anything is spent), its planning map is read, then the Lead plans. */
      void stageBuildCopy(job.id).then(async staged => {
        if (!staged.ok) { dropPlanRequest(job.id); return; }
        const base = await checkBaseForPlan(job.id);
        if (!base.ok) { dropPlanRequest(job.id); return; }
        await ensurePlanMap(job.id);
        if (canPlan) void planJob(deps, job.id); else dropPlanRequest(job.id);
      });
      return { ok: true, jobId: job.id, planning: canPlan, ...(canPlan ? {} : { reason: 'The job is saved as a draft. It needs a crew with a Lead before it can be planned.' }) };
    }
    if (canPlan) void planJob(deps, job.id);
    return { ok: true, jobId: job.id, planning: canPlan, ...(canPlan ? {} : { reason: 'The job is saved as a draft. It needs a crew with a Lead before it can be planned.' }) };
  }

  /** Approve the plan shown and start it, or continue approved work. */
  function go(jobId: string, opts: { liveProof?: boolean } = {}): CommandResult & { needsLiveProofAnswer?: string; needsBuildConsent?: boolean } {
    const job = jobOf(jobId); if (!job) return refuse(GONE);
    const action = state(jobId).actions.go;
    if (!action.enabled) return refuse(action.reason ?? 'This job cannot start right now.');
    /* Gate 7 — a ticket job shows ONE consent sheet before a fresh approval: the provider, the pack, what the provider
       keeps and the spend limit. `approveBuild` records the answer against exactly what the sheet showed, then calls go. */
    if (!job.consentAt) {
      const consent = buildConsentNeeded(job);
      if (consent) return { ok: false, reason: consent, needsBuildConsent: !!job.codeJob?.staged };
    }
    /* Gate 5 — when the result calls a model the crew does not include, Go first shows the sentence and takes your answer.
       The answer is recorded against the exact plan it was shown with (house rule 2); approving a plan never implies it. */
    if (!job.consentAt) {
      const offer = liveProofOffer(job);
      if (offer && opts.liveProof === undefined) return { ok: false, reason: offer.sentence, needsLiveProofAnswer: offer.sentence };
      if (offer) setJobs(prev => prev.map(j => j.id === jobId ? { ...j, liveProof: liveProofConsent(offer, opts.liveProof === true, planFingerprint(j)) } : j));
    }
    if (!job.consentAt && !approvePlanRevision(jobId)) return refuse(planApprovalBlockers(jobOf(jobId) ?? job)[0]?.message ?? 'The plan could not be approved.');
    if (job.build) followBuild(jobId);
    /* Gate 9 — Go is when attached files and the saved procedure the Lead chose become files the crew may read. Until this
       press nothing about them was sent. Stop during this short step means nothing starts (house rule 3). */
    const live = jobOf(jobId) ?? job;
    if (hasHeldFiles(live) || holds.has(jobId) || (chosenProcedure(live) && !live.procedure?.loaded?.at)) {
      preparing.add(jobId);
      void (async () => {
        try { await holds.get(jobId); await releaseHeldFiles(hubThreadStore, jobId); await loadChosenProcedure(hubThreadStore, jobId); }
        finally { holds.delete(jobId); }
        if (preparing.delete(jobId)) void runJob(deps, jobId);
      })();
      return { ok: true };
    }
    void runJob(deps, jobId);
    return { ok: true };
  }

  /** v6.8.7.5 Gate 6a — what a revise (a Lead planning turn) would cost, shown before it is sent. */
  function reviseEstimate(jobId: string): CommandResult & { usd?: number; label?: string } {
    const job = jobOf(jobId); if (!job) return refuse(GONE);
    const usd = estimatePlan(job);
    return { ok: true, usd, label: Number.isFinite(usd) && usd > 0 ? `est ${formatUsd(usd)}` : 'estimate pending' };
  }

  async function revise(jobId: string, text: string): Promise<CommandResult> {
    if (!jobOf(jobId)) return refuse(GONE);
    const action = state(jobId).actions.revise;
    if (!action.enabled) return refuse(action.reason ?? 'This plan cannot be revised right now.');
    if (!text.trim()) return refuse('Describe what should change.');
    return revisePlanWithIntent(deps, jobId, text);
  }

  /** What an "Ask now" would cost, shown before it is sent. */
  function askEstimate(jobId: string, member: string, text: string): CommandResult & { usd?: number; label?: string } {
    const job = jobOf(jobId); if (!job) return refuse(GONE);
    const role = memberOf(job, member); if (!role) return refuse('That member is not on this crew.');
    const { system, user } = sideTurnText(job, role, text.trim());
    const usd = estimateTurn(role.provider, role.model, system.length + user.length, SIDE_REPLY_TOKENS);
    return { ok: true, usd, label: `est ${formatUsd(usd)}` };
  }

  async function askNow(job: HubJob, role: HubRole, text: string, taskId?: string): Promise<CommandResult> {
    const key = sideKey(job.id, role.id);
    const ctrl = new AbortController();
    sideAsks.set(key, ctrl);
    const asked = addThreadMessage(hubThreadStore, job.id, { kind: 'side-question', roleId: role.id, taskId, text });
    try {
      const { system, user } = sideTurnText(job, role, text);
      /* No tools, no writes, source-blind: a side turn cannot touch the job's files and takes no queued notes. */
      const r = await runHubWorkerTurn(deps, jobOf(job.id) ?? job, { ...role, tools: {}, canWrite: false }, null, system, user, ctrl.signal, 'review',
        { sourceBlind: true, maxOutputTokens: SIDE_REPLY_TOKENS, maxToolRounds: 1, operation: { stage: 'owner-ask', reason: 'owner side question' } });
      if (!r.text.trim()) throw new Error('The member returned no reply.');
      addThreadMessage(hubThreadStore, job.id, { kind: 'side-reply', roleId: role.id, taskId, text: r.text.trim().slice(0, 8000), replyTo: asked.id, usd: r.usd });
      return { ok: true };
    } catch (error) {
      const reason = ctrl.signal.aborted ? 'Stopped before a reply.' : `No reply: ${error instanceof Error ? error.message : String(error)}`.slice(0, 300);
      addThreadMessage(hubThreadStore, job.id, { kind: 'side-reply', roleId: role.id, taskId, text: '', replyTo: asked.id, failed: reason });
      return refuse(reason);
    } finally {
      if (sideAsks.get(key) === ctrl) sideAsks.delete(key);
    }
  }

  /**
   * Talk to a member.
   *  steer — rides the member's next tool result inside the running turn.
   *  queue — opens the member's next turn.
   *  ask   — a short side turn now; resolves when the reply is in the thread.
   */
  async function say(jobId: string, member: string, text: string, mode: SayMode, opts: { taskId?: string } = {}): Promise<CommandResult> {
    const job = jobOf(jobId); if (!job) return refuse(GONE);
    const role = memberOf(job, member); if (!role) return refuse('That member is not on this crew.');
    const body = text.trim(); if (!body) return refuse('Type a message first.');
    const action = sayAction(job, role.id, mode, jobRuntime(jobId));
    if (!action.enabled) return refuse(action.reason ?? 'That cannot be sent right now.');
    if (mode === 'ask') return askNow(job, role, body.slice(0, 4000), opts.taskId);
    addThreadMessage(hubThreadStore, jobId, { kind: 'note', roleId: role.id, taskId: opts.taskId, text: body.slice(0, 4000), mode, state: mode === 'steer' ? 'steering' : 'queued' });
    return { ok: true };
  }

  function answer(jobId: string, questionId: string, text: string): CommandResult {
    /* Gate 4 — one of the Lead's questions about the brief: record the answer, and when none is left open, planning continues. */
    const briefAnswer = answerBriefQuestion(hubThreadStore, jobId, questionId, text);
    if (briefAnswer) {
      if (!briefAnswer.ok) return refuse(briefAnswer.reason ?? 'That answer could not be sent.');
      if (briefAnswer.remaining === 0 && !isJobBusy(jobId)) void planJob(deps, jobId);
      return { ok: true };
    }
    const r = answerQuestion(hubThreadStore, jobId, questionId, text);
    return r.ok ? { ok: true } : refuse(r.reason ?? 'That answer could not be sent.');
  }

  /** Stop: planning, running work, a worker waiting on an answer, and any side turn. */
  /** v6.8.8.5 Gate L (L4) — the owner's answer to a stop (hubStops): give a task more turns, raise the spend limit, continue,
   *  or stop the job. Each is the choice the stop showed, carried out as shown. */
  function resolveStop(jobId: string, taskId: string, choice: StopChoiceId): CommandResult {
    const job = jobOf(jobId); if (!job) return refuse(GONE);
    const held = job.tasks.find(t => t.id === taskId);
    const shown = held ? stopOf(job, held) : null;
    const pick = shown?.choices.find(c => c.id === choice);
    if (!shown || !pick) return refuse('That stop has already been answered.');
    if (choice === 'stop-job') return stop(jobId);
    /* Gate 0.5: renew the grant in the macOS dialog, then continue. The answer is said in the thread (hubBuild note). */
    if (choice === 'renew-grant') { void renewAndContinue(jobId, taskId); return { ok: true }; }
    if (choice === 'more-repairs') return moreRepairs(jobId, taskId, pick.value!);
    /* v6.8.8.5 session 4 (Gate 0.2): the turn stop's ways forward (hubStops turnStop). */
    if (choice === 'accept-written') {
      const r = acceptWrittenTask(jobId, taskId);
      if (!r.ok) return refuse(r.error ?? 'It could not be accepted.');
      return go(jobId);
    }
    if (choice === 'hand-over') {
      const r = handTaskOver(jobId, taskId, pick.roleId, 'handed over by you at the stop');
      if (!r.ok) return refuse(r.error ?? 'No seat could take it.');
      return go(jobId);
    }
    if (choice === 'resplit') {
      const last = held!.turnCarry?.notes.at(-1) ?? String(held!.result ?? '');
      const { mine, later } = remainingItems(last);
      const files = [...new Set(held!.producedFiles ?? [])];
      const text = [
        `Re-split the rest of "${held!.title}". It stopped at its turns; keep what it wrote and plan only what is left.`,
        files.length ? `Already written: ${files.join(', ')}.` : '',
        mine.length ? `Left in that task:\n${mine.map(i => `- ${i}`).join('\n')}` : '',
        [...later, ...(held!.laterNotes ?? [])].length ? `It left for later tasks or you:\n${[...new Set([...later, ...(held!.laterNotes ?? [])])].map(i => `- ${i}`).join('\n')}` : '',
      ].filter(Boolean).join('\n\n');
      void revisePlanWithIntent(deps, jobId, text);
      return { ok: true };
    }
    if (choice === 'more-turns' || choice === 'raise-spend') {
      const r = updateJobLimit(jobId, choice === 'more-turns' ? 'turnsPerTask' : 'jobCeilingUsd', pick.value!);
      if (!r.ok) return refuse(r.error ?? 'The limit could not be changed.');
    }
    releaseOwnerStop(jobId, taskId);
    /* Session 3 (Gate 0.3): Continue continues the job. Every task the run itself left paused (the page closed, the run
       stopped, a report with REMAINING) is released with it, so one press carries the job on, not one press per task. */
    if (choice === 'continue') for (const t of jobOf(jobId)?.tasks ?? []) if (t.status === 'todo' && t.holdpoint?.kind === 'paused-safely') releaseOwnerStop(jobId, t.id);
    return go(jobId);
  }

  /** v6.8.8.5 session 3 (Gate 0.5): renew the publishing grant (the macOS dialog), then carry on where the job stopped. */
  async function renewAndContinue(jobId: string, taskId?: string): Promise<CommandResult> {
    const r = await renewGrant(jobId);
    if (!r.ok) return refuse(r.reason ?? 'The publishing grant was not renewed.');
    if (taskId) releaseOwnerStop(jobId, taskId);
    return canContinueJob(jobId) ? go(jobId) : { ok: true };
  }
  /** v6.8.8.5 Gate L (L5) — a writer that made no change: close the job as "nothing to change". Free. */
  const closeNoChange = (jobId: string): CommandResult => (jobOf(jobId) ? closeAsNothingToChange(jobId) : refuse(GONE));

  function stop(jobId: string): CommandResult {
    if (!jobOf(jobId)) return refuse(GONE);
    /* Gate 9 — a second opinion still reading, or Go's step that hands the crew its files, ends here. */
    const opinion = stopSecondOpinion(jobId);
    if (preparing.delete(jobId)) { stopJobByOwner(jobId); return { ok: true }; }
    const asking = sideAskRoleIds(jobId);
    for (const roleId of asking) sideAsks.get(sideKey(jobId, roleId))?.abort();
    if (stopRecheck(jobId)) return { ok: true };
    if (isJobPlanning(jobId)) { stopJob(jobId); return { ok: true }; }
    const r = stopJobByOwner(jobId);
    return r.ok || asking.length || opinion ? { ok: true } : r;
  }

  function reopen(jobId: string): CommandResult {
    return reopenStoppedJob(jobId);
  }

  /* v6.8.8.12 s1 (A2): `expect` is the ReviewCard Ty answered (its revision and content hash). When the result has moved on since
     it was shown, the answer is refused with the reason: it was given for something else (house rule 2). */
  function accept(jobId: string, opts: { artifactId?: string; despiteWarning?: boolean; expect?: CardExpectation } = {}): CommandResult {
    const job = jobOf(jobId); if (!job) return refuse(GONE);
    const artifactId = opts.artifactId ?? job.finalReview?.artifactIds[0];
    if (!artifactId) return refuse('Nothing is waiting for your decision.');
    const stale = opts.expect ? cardIsStale(job, artifactId, opts.expect) : null;
    if (stale) return refuse(stale);
    const taskId = taskOfCard(artifactId);
    if (taskId) return acceptOne(jobId, taskId);
    const r = acceptArtifact(jobId, artifactId, { despiteWarning: opts.despiteWarning });
    return r.ok ? { ok: true } : refuse(r.reasons.join(' ') || 'That result cannot be accepted yet.');
  }

  /* v6.8.8.12 session 2A (0.3). Cause: the state pill's Accept, Reject and Revise called the Hub's own functions directly, so an
     answer given to revision 2 was recorded on revision 3 when the result had moved on; only the result card checked. The
     answer names every result it was shown (`seen`), and one that changed, went away or is new since refuses it with the reason. */
  async function decide(jobId: string, d: OwnerDecision, seen: ReadonlyArray<Pick<ReviewCard, 'artifactId' | 'title'> & CardExpectation>): Promise<CommandResult> {
    const job = jobOf(jobId); if (!job) return refuse(GONE);
    if (isJobBusy(jobId)) return refuse('The job is still working.');
    for (const c of seen) { const stale = cardIsStale(job, c.artifactId, c); if (stale) return refuse(stale); }
    const unseen = pendingCards(job).find(c => !seen.some(x => x.artifactId === c.artifactId));
    if (unseen) return refuse(`${unseen.title} is a new result you have not seen. Look at it first.`);
    if (d.kind === 'accept' || d.kind === 'accept-review') { const r = d.kind === 'accept' ? ownerAccept(jobId, d.note) : await ownerAcceptWithReview(deps, jobId); return r.ok ? { ok: true } : refuse(r.reasons.join(' ') || 'That result cannot be accepted yet.'); }
    if (d.kind === 'reject') return ownerReject(jobId, d.attribution, d.note ?? '', d.contributors) ? { ok: true } : refuse('That result cannot be rejected right now.');
    return ownerRevise(jobId, d.note ?? '') ? { ok: true } : refuse('That result cannot be sent back right now.');
  }

  /** Send the result back with what should change. Consent stands, so approved work continues at once. */
  function sendBack(jobId: string, reason: string, opts: { artifactId?: string; expect?: CardExpectation } = {}): CommandResult {
    const job = jobOf(jobId); if (!job) return refuse(GONE);
    if (!reason.trim()) return refuse('Say what should change.');
    const artifactId = opts.artifactId ?? job.finalReview?.artifactIds[0];
    if (!artifactId) return refuse('Nothing is waiting for your decision.');
    if (isJobBusy(jobId)) return refuse('The job is still working.');
    if (isHistoricalJob(job)) return refuse('This job is settled. Create a revision instead.');
    const stale = opts.expect ? cardIsStale(job, artifactId, opts.expect) : null;
    if (stale) return refuse(stale);
    const taskId = taskOfCard(artifactId);
    if (taskId) {   // files or an answer with no artifact record: the task goes back with his words, which its worker is told (hub.ts revisionRequest)
      if (job.tasks.find(t => t.id === taskId)?.status !== 'review') return refuse('That result cannot be sent back right now.');
      rejectTask(jobId, taskId);
      patchJob(jobId, j => ({ tasks: j.tasks.map(t => (t.id === taskId ? { ...t, revisionRequest: reason.trim() } : t)) }));
      if (canContinueJob(jobId)) void runJob(deps, jobId);
      return { ok: true };
    }
    if (!requestArtifactRevision(jobId, artifactId, reason)) return refuse('That result cannot be sent back right now.');
    if (canContinueJob(jobId)) void runJob(deps, jobId);
    return { ok: true };
  }

  /* ── v6.8.7.5 Gate 3 — the rest of the shell's buttons. Each wraps the function the header called before. ── */

  /** A paid Lead turn that plans (or re-plans) the job. Nothing runs until `go`. */
  function plan(jobId: string): CommandResult {
    if (!jobOf(jobId)) return refuse(GONE);
    if (isJobBusy(jobId)) return refuse('The job is already working.');
    // v6.8.8.4 Gate C (C2): a repository job's Plan button tells the truth about its base first; nothing is spent if it refuses.
    requestPlanning(jobId);
    if (jobOf(jobId)?.build) { void checkBaseForPlan(jobId).then(b => { if (b.ok) void planJob(deps, jobId); else dropPlanRequest(jobId); }); return { ok: true }; }
    void planJob(deps, jobId);
    return { ok: true };
  }

  /** Keep exactly the edited plan. No Lead call; approval is needed again. */
  function savePlan(jobId: string): CommandResult & { problems?: string[]; reconcile?: string[] } {
    if (!jobOf(jobId)) return refuse(GONE);
    const r = savePlanEdits(jobId);
    return { ok: r.ok, ...(r.ok ? {} : { reason: r.problems[0]?.message ?? 'The plan could not be saved.' }), problems: r.problems.map(p => p.message), ...(r.needsReconcile ? { reconcile: r.needsReconcile.reasons } : {}) };
  }

  /** Accept one task's result that is waiting for your review. */
  function acceptOne(jobId: string, taskId: string): CommandResult {
    if (!jobOf(jobId)) return refuse(GONE);
    return acceptTask(jobId, taskId) ? { ok: true } : refuse('That task cannot be accepted right now.');
  }

  /** Re-run the deterministic checks on saved output. No model is called. */
  function verifySaved(jobId: string, taskId: string): CommandResult {
    if (!jobOf(jobId)) return refuse(GONE);
    void verifySavedOutput(jobId, taskId);
    return { ok: true };
  }

  /* ── v6.8.7.5 Gate 3b — the decision card's two choices when checks failed. ── */

  /** Queue a scoped repair for the failing checks and run it under the approved plan (paid). Refused at the repair limit. */
  function repairAgain(jobId: string, taskId: string): CommandResult {
    const job = jobOf(jobId); if (!job) return refuse(GONE);
    const d = verificationDecision(job, { busy: isJobBusy(jobId) });
    if (!d || d.taskId !== taskId) return refuse('Nothing is waiting for a repair decision.');
    if (!d.repair.enabled) return refuse(d.repair.reason ?? 'A repair cannot start right now.');
    return queueRepairAndRun(jobId, taskId);
  }

  /* v6.8.8.5 session 2 (Gate R, R2): queue the repair and run it, or say why it cannot run. Cause (Ty's Mac, 12-02): "Repair
     again" queued repair 3/3 and reported success; the job did not continue (its approval no longer matched after the
     repair limit was raised), and nothing said so. */
  function queueRepairAndRun(jobId: string, taskId: string): CommandResult {
    /* Gate R (R5): a job that can no longer push queues nothing (the repair would be paid for and then refused). */
    const job = jobOf(jobId); if (!job) return refuse(GONE);
    const ended = isCiLaneJob(job) ? publishingEnded(job) : null;
    if (ended) return refuse(ended);
    const repair = requestScopedRepair(jobId, taskId);
    if (!repair) return refuse(jobOf(jobId)?.tasks.find(t => t.id === taskId)?.note ?? 'The repair could not be queued.');
    const why = continueProblem(jobId);
    if (why && why !== 'The job is already working.') return refuse(`${repair.title} is queued but cannot run: ${why}`);
    if (!why) void runJob(deps, jobId);
    return { ok: true };
  }

  /** v6.8.8.5 session 2 (Gate R, R2): at the repair limit, raise Repairs by one choice and repair again, from the card or the stop. */
  function moreRepairs(jobId: string, taskId: string, value: number): CommandResult {
    if (!jobOf(jobId)) return refuse(GONE);
    if (isJobBusy(jobId)) return refuse('The job is still working.');
    const ended = isCiLaneJob(jobOf(jobId)!) ? publishingEnded(jobOf(jobId)!) : null;
    if (ended) return refuse(ended);
    const r = updateJobLimit(jobId, 'maxRepairs', value);
    if (!r.ok) return refuse(r.error ?? 'The repair limit could not be changed.');
    return queueRepairAndRun(jobId, taskId);
  }

  /** The decision card's "Allow one more repair". */
  function allowOneMoreRepair(jobId: string, taskId: string): CommandResult {
    const job = jobOf(jobId); if (!job) return refuse(GONE);
    const d = verificationDecision(job, { busy: isJobBusy(jobId) });
    if (!d || d.taskId !== taskId || !d.allowMore) return refuse('Nothing is waiting at the repair limit.');
    return moreRepairs(jobId, taskId, d.allowMore.value);
  }

  /** Accept the output although its checks failed. The failed checks stay on the record; approved work continues. */
  function acceptAnyway(jobId: string, taskId: string): CommandResult {
    const job = jobOf(jobId); if (!job) return refuse(GONE);
    const d = verificationDecision(job, { busy: isJobBusy(jobId) });
    if (!d || d.taskId !== taskId) return refuse('Nothing is waiting for your decision.');
    if (!d.acceptAnyway.enabled) return refuse(d.acceptAnyway.reason ?? 'This cannot be accepted right now.');
    acceptDespiteWarning(jobId, taskId);
    if (jobOf(jobId)?.tasks.find(t => t.id === taskId)?.status !== 'done') return refuse('That task cannot be accepted right now.');
    if (canContinueJob(jobId)) void runJob(deps, jobId);
    return { ok: true };
  }

  /* ── v6.8.7.5 Gate 6a — "Run the checks again": a check was blocked for a reason outside the artifact. Paid; criteria
        already judged on this revision are reused. Stop aborts it. ── */
  function recheck(jobId: string, taskId: string): CommandResult {
    const job = jobOf(jobId); if (!job) return refuse(GONE);
    const d = verificationDecision(job, { busy: isJobBusy(jobId) });
    if (!d || d.taskId !== taskId || !d.recheck) return refuse('No check is waiting to be run again.');
    if (!d.recheck.enabled) return refuse(d.recheck.reason ?? 'The checks cannot run again right now.');
    void runRecheck(jobId, signal => recheckSavedOutput(deps, jobId, taskId, signal));
    return { ok: true };
  }

  /* ── v6.8.7.5 Gate 4 — the plan check's "Ask the Lead to fix it": the failed lines go through `revise`. ── */
  async function fixPlan(jobId: string): Promise<CommandResult> {
    const job = jobOf(jobId); if (!job) return refuse(GONE);
    const check = planCheck(job);
    if (!check || check.ok) return refuse('The plan check found nothing to fix.');
    return revise(jobId, fixRequest(check));
  }

  /* ── v6.8.7.5 Gate 7 — the consent sheet's Approve, and the draft pull request. ── */

  /** Approve exactly what the sheet shows, do the steps it stands for (checks, the remote lane, the publishing grant with
   *  its macOS dialog), then Go. A refused dialog leaves no branch and no pull request, and nothing starts. */
  async function approveBuild(jobId: string, sheet: SheetState, opts: { liveProof?: boolean } = {}): Promise<CommandResult & { needsLiveProofAnswer?: string }> {
    if (!jobOf(jobId)) return refuse(GONE);
    const action = state(jobId).actions.go;
    if (!action.enabled) return refuse(action.reason ?? 'This job cannot start right now.');
    const approved = await approveBuildSheet(jobId, sheet);
    if (!approved.ok) return refuse(approved.reason ?? 'The sheet could not be approved.');
    return go(jobId, opts);
  }

  /** Ask again for the draft pull request (its macOS dialog was refused, or LocAI was restarted before it opened). */
  /* ── v6.8.8.4 session 5 (G1): reopening a repository job reads what the publisher holds (the grant, the pushed commit, its
        CI run) and brings the job back to it; `continueBuild` is the offered next step. One grant, one push, no writer call. */
  async function recover(jobId: string): Promise<CommandResult & { recovery?: BuildRecovery }> {
    if (!jobOf(jobId)) return refuse(GONE);
    if (isJobBusy(jobId) || isRechecking(jobId)) return { ok: true };   // working now: nothing to recover
    const recovery = await recoverBuild(jobId);
    return { ok: recovery.grant !== 'unread', ...(recovery.grant === 'unread' ? { reason: recovery.line } : {}), recovery };
  }
  async function continueBuild(jobId: string): Promise<CommandResult> {
    if (!jobOf(jobId)) return refuse(GONE);
    if (isJobBusy(jobId) || isRechecking(jobId)) return refuse('The job is still working.');
    const r = await recoverBuild(jobId);
    if (r.next === 'draft') { await settleBuild(jobId); return { ok: true }; }
    if (r.next !== 'recheck' || !r.taskId) return refuse(r.line || 'There is nothing to continue.');
    const taskId = r.taskId;
    void runRecheck(jobId, async signal => { await recheckSavedOutput(deps, jobId, taskId, signal); await settleBuild(jobId); });
    return { ok: true };
  }

  async function openDraftPr(jobId: string): Promise<CommandResult & { url?: string }> {
    if (!jobOf(jobId)) return refuse(GONE);
    /* Read the launcher's receipts first: after a restart the job's record may be behind what was checked and pushed. */
    await recordRemoteReceipts(jobId); await recordDiffSummary(jobId);
    return openBuildDraftPr(jobId);
  }

  /* ── v6.8.7.5 Gate 9 — files from the thread, the second opinion, saved procedures. ── */

  /** Attach files from the thread's reply box. Before Go they are held on this Mac; after Go the press is your say-so and
   *  the crew may read them at once. */
  async function attach(jobId: string, files: readonly AttachedFile[]): Promise<CommandResult & { held?: boolean; problems?: string[] }> {
    const job = jobOf(jobId); if (!job) return refuse(GONE);
    if (!files.length) return refuse('Choose a file first.');
    if (isHistoricalJob(job)) return refuse('This job is settled. Start a new job (or a revision) to give the crew files.');
    const r = await attachToJob(hubThreadStore, jobId, files, 'thread');
    return r.ok ? { ok: true, held: r.held, problems: r.problems } : { ok: false, reason: r.reason, problems: r.problems };
  }
  const removeAttachment = async (jobId: string, name: string): Promise<CommandResult> =>
    (await removeHeldFile(hubThreadStore, jobId, name)) ? { ok: true } : refuse('Only a file still held for Go can be removed.');

  /** What the second opinion would cost on this plan, shown before it runs. */
  function secondOpinionCost(jobId: string, choice: Pick<OpinionChoice, 'provider' | 'model'>): CommandResult & { usd?: number; label?: string } {
    const job = jobOf(jobId); if (!job) return refuse(GONE);
    return { ok: true, ...secondOpinionEstimate(job, choice) };
  }
  /** Ask one model for a second opinion on the plan. Advice only: it never blocks Go and never edits the plan. */
  const secondOpinion = (jobId: string, choice: Pick<OpinionChoice, 'provider' | 'model'>): Promise<CommandResult> => runSecondOpinion(deps, jobId, choice);

  /** "Save how this was done": a SKILL.md drafted from the accepted job, shown for your approval. Free. */
  const draftProcedure = (jobId: string): CommandResult => (jobOf(jobId) ? startProcedureDraft(hubThreadStore, jobId) : refuse(GONE));
  const keepProcedure = (jobId: string, text: string): Promise<CommandResult & { name?: string }> => keepProcedureText(hubThreadStore, jobId, text);
  const discardProcedure = (jobId: string): CommandResult => { if (!jobOf(jobId)) return refuse(GONE); discardProcedureDraft(hubThreadStore, jobId); return { ok: true }; };

  const reviseSetup = (jobId: string): CommandResult => (jobOf(jobId) ? returnJobToDraft(jobId) : refuse(GONE));
  const revisePlan = (jobId: string): CommandResult => (jobOf(jobId) ? returnJobToPlan(jobId) : refuse(GONE));
  const startOver = (jobId: string): CommandResult => (resetScratchJobToDraft(jobId) ? { ok: true } : refuse('Only a job that has never run can start over.'));
  const discardDraft = (jobId: string): Promise<CommandResult> => clearDraft(jobId);
  const archive = (jobId: string): CommandResult => (archiveJob(jobId) ? { ok: true } : refuse('Only a finished job that is not working can be archived.'));
  const unarchive = (jobId: string): CommandResult => (unarchiveJob(jobId) ? { ok: true } : refuse('This job is not archived.'));

  /** v6.8.8.5 session 5 (X4): what the Carry press spends before anything else is asked: the new job's planning turn, priced
   *  as the one box prices it (the Lead's one planning request on a staged copy, plus its check). The figure is taken on
   *  this job's staged copy, the nearest copy to the folder the new job stages; the new job's plan check shows its own. */
  function carryEstimate(jobId: string): CommandResult & { usd?: number; label?: string } {
    const old = jobOf(jobId); if (!old) return refuse(GONE);
    const offer = carryOffer(old);
    if (!offer.enabled) return refuse(offer.reason ?? 'This job cannot be carried onto a new tip.');
    const brief = carryBrief(old);
    const stored = makeBrief(brief.ask, brief.acceptance);
    const probe: HubJob = { ...old, id: `${old.id}:carry-estimate`, name: brief.name, goal: briefGoal(stored), brief: stored, pendingPlanRevision: undefined };
    const usd = estimatePlan(probe);
    return { ok: true, usd, label: Number.isFinite(usd) && usd > 0 ? `est ${formatUsd(usd)}` : 'estimate pending' };
  }

  /** v6.8.8.5 session 4 (Gate F2): a new job that carries a repository job's change onto the target's current tip (its own
   *  estimate, sheet, grant, CI run and draft). Nothing is spent by this press beyond what start() spends: planning, after
   *  the estimate was shown. */
  async function carryOntoNewTip(jobId: string): Promise<CommandResult & { jobId?: string; planning?: boolean }> {
    const old0 = jobOf(jobId); if (!old0) return refuse(GONE);
    /* The draft's state on GitHub is read first: a merged or closed draft has nothing to carry. */
    if (old0.build?.pr) await readDraftPrState(jobId);
    const old = jobOf(jobId); if (!old) return refuse(GONE);
    const offer = carryOffer(old);
    if (!offer.enabled) return refuse(offer.reason ?? 'This job cannot be carried onto a new tip.');
    /* A carrier that stopped without a draft, or was archived, does not block carrying again. */
    if (old.carriedTo && carrierLive(jobOf(old.carriedTo.jobId))) return refuse(`This change is already being carried by the job "${old.carriedTo.name}".`);
    const brief = carryBrief(old);
    const rootId = (old.codeJob!.source as { rootId: string }).rootId;
    const r = start({ name: brief.name, ask: brief.ask, acceptance: brief.acceptance, repository: { rootId, ...(old.build?.branch ? { branch: old.build.branch } : {}) }, roles: old.roles,
      settings: { jobCeilingUsd: old.settings.jobCeilingUsd }, files: [{ name: brief.file.name, text: brief.file.text, bytes: brief.file.bytes, kind: 'text' }],
      ...(old.build?.integrates ? { integrates: ([] as import('./hubBuildThread').IntegrationTarget[]).concat(old.build.integrates) } : {}) });
    if (!r.ok || !r.jobId) return r;
    const pr = old.build?.pr;
    patchJob(r.jobId, { carriedFrom: { jobId: old.id, name: old.name, ...(pr ? { pr: { number: pr.number, url: pr.url } } : {}), ...(old.codeJob?.change?.diffHash ? { diffHash: old.codeJob.change.diffHash } : {}) } });
    patchJob(old.id, { carriedTo: { jobId: r.jobId, name: brief.name, at: Date.now() } });
    logJob(old.id, { kind: 'info', text: `Carried onto the current tip as the job "${brief.name}". This job's draft stays as it is.` });
    return r;
  }

  return { state, start, go, carryOntoNewTip, carryEstimate, resolveStop, renewGrant: (jobId: string) => renewAndContinue(jobId), closeNoChange, revise, reviseEstimate, say, askEstimate, answer, stop, reopen, accept, decide, sendBack,
    plan, savePlan, acceptOne, verifySaved, repairAgain, allowOneMoreRepair, acceptAnyway, recheck, fixPlan, approveBuild, openDraftPr, recover, continueBuild, reviseSetup, revisePlan, startOver, discardDraft, archive, unarchive,
    attach, removeAttachment, secondOpinionCost, secondOpinion, draftProcedure, keepProcedure, discardProcedure };
}

export type HubCommands = ReturnType<typeof hubCommands>;
