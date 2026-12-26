import { openHubTurn, askOwnerOffer } from './hubThread';
import { fastModeOf } from './fastMode';
import { noChangeTask } from './hubCiLane';
import { earlierTaskNotes } from './hubCarry';
import { priorRepairCostUsd } from './hubRepairLimit';
import { jobLimits, ENGINE_ROUND_MARGIN, TurnBudget, judgeTurn, reportsRemaining, remainingItems, IDLE_TURNS_STOP, carryText, storedCarry, turnEndOf, turnEndWords, TaskTurnsSpentError, setLimit, seatBudgetText, plannerLimitsText, taskFit, taskInputChars, estimatedTaskCalls, observedWriterCalls, type TurnCarry } from './hubJobLimits';
import { briefPromptBlock, mayAskQuestions, readLeadQuestions, recordLeadQuestions, readBriefCoverage, briefLines } from './hubBrief';
import { leadSheet, checkWriterSheet, hostSheet, readHostAbilities, manifestTextForAbilities, usesHost } from './hubCapabilitySheet';
import { planCheckBlockers } from './hubPlanCheck';
import { liveAllowance, liveProofSeat } from './hubProof';
import { reviewCriteria, reviewerPrompt } from './hubReviewer';
import { checkMyWorkSchema, offersSelfCheck, selfChecker } from './hubSelfCheck';
import {beginHubStartupMetrics,hubStartupSample,finishHubStartupMetrics} from './hubStartupMetrics';
import { spendingAuthority, fullSendState, type FullSendAuthorization } from './fullSendAuthority';
import {taskOutputRequirement,toolStepOutputTokens,OutputAllowanceError,type OutputRequirement} from './hubOutputRequirement';
import {automaticRecoveryBound,boundedRecoveryDelay,waitRecoveryBackoff} from './hubRecoveryBounds';
import { steadyInterval, steadyWait } from './steadyTimer';
import {acquireOwnerFinalizationLease,acquireJobLease,renewJobLease,releaseJobLease,assertJobLease,setJobStoppedIntent,flushJobStopWrites,type JobLease} from './hubOwnership';
import {validateAcceptanceCriteria,bindBlindScripts,hostScriptCriteria,verifierOrderContract,acceptanceApprovalProblems,verifyArtifactAcceptance,type AcceptanceContract,type AcceptanceResult,type AcceptanceCriterion} from './artifactAcceptance';
import {productionRuntimeDeps} from './runtimeDeps';
import {hubExecutionOutputs} from './executionExport';
import {parseStructuredObject,isProtocolError,protocolAttemptRecord,protocolRepairPrompt,describeProtocolFailure,PROTOCOL_ATTEMPTS_KEEP,PROTOCOL_RAW_KEEP,type HubProtocolAttempt,type ProtocolStage,type ProtocolPhase} from './hubStructuredProtocol';
import {DEFAULT_HOST_POLICY} from './runtimeAuthority';
import {activeAlibabaProfile} from './providerConnections';
import {addSpendEvidence,historicalSpendEvidence} from './hubSpendTruth';
import {ProviderExecutionError,type ExecutionErrorEvidence} from './providerExecutionError';
import {executionReadiness} from './executionReadiness';
import {normalizeTaskExecutionIntent,taskNeedsExecution,hubExecutionContract,resolveExecutionEnvironment,type TaskExecutionRequirements} from './executionEnvironment';
import { canonicalTextRates } from './exactPricing';
import {rememberCompletedImportRetry} from './providerExecution';
import { failoverReservation } from './failoverCost';
import { budgetSnapshot, flushBudgetWrites } from './inferenceBroker';
import {hydrateBudgets,subscribeBudgets,recoverOwnedBudgetRequests,recoverBudgetRequests,scopedEconomicRequests,scopedEconomicKnown} from './durableBudget';
import { containedExecutionCopies,containedAcceptanceSnapshot } from './containedExecution';
import { isCiLaneJob, publishingEnded, ciVerifyCodeChange, CI_NO_CHANGE, noChangeLine, ciRunLine, ciVerdict, ciCoverage, ciFailures, ciFailureText, diffReviewer, writerThatRan, type CiRun } from './hubCiLane';
import { isRemoteLaneJob, remoteExecutionCopies, remoteLaneProblem, isRemoteLaneEnvironment, REMOTE_LANE_ENVIRONMENTS, type RemoteLaneEnvironment, type RemoteExecutionCopies } from './remoteCodeJob';
import { healRemoteEnroll, healRemoteStatus } from './healClient';
import { writerMayStart } from './hubWriterLock';
import { providerCopyLine, providerStopLine } from './providerCopy';
import { capToolResult, shapeToolCall, toolCallRecord, TOOL_RESULT_CAP_CHARS } from './hubToolResult';
import { planCallFigure, planOutputCap, planningLimit, PlanningLimitError, type PlanBudget } from './hubPlanBudget';
import { remoteCallPreview, remoteCallLine, RemoteCallLimitError } from './hubRemoteCall';
import { executionAllowance } from './executionAllowance';
import { fileBytes, type ExecutionFile } from './executionFiles';
import { verifyExecutionOutputs } from './executionVerification';
import { billingReceiptFields } from './billingReceipt';
import { executionInputs, pinExecutionOutputs, mergeExecutionOutputs } from './executionImport';
import { declaredStateCapabilities } from './runtimeCapabilityUsage';
import { benchmarkAdapterById } from './benchmarkAdapters';
import './benchmarkAdapters/index';
import { manifestDrift } from './bench/buildManifest';
import { renderRepairRequest, renderRoundtableHandoff } from './handoffEnvelope';
import { verifyRuntimeBridge, runtimeEvidenceSummary, safeDiagnostic } from './runtimeContract';
import { parseRuntimeManifest, RUNTIME_MANIFEST_FILE, canonicalManifestText, validateRuntimeManifest } from './runtimeAuthority';
import { estimateLabel, MIN_EMPIRICAL_SAMPLES, type CostEstimate, type EmpiricalRange } from './costEstimate';
import { closingReviewEvidence, classifyReviewDefects, applyClosingReviewPolicy, type ReviewArtifact, type ReviewContract } from './closingReviewPolicy';
import type { RoleSelectionBasis } from './roleProvenance';
import { audioSpecialistEvidence, isSpecialistEvidenceTask, downstreamOf } from './specialistEvidence';
import { dependencyInputFingerprint } from './dependencyInputs';
import { benchmarkForJob, benchmarkRuntimeRequirement, launchableBenchmarks, type BenchmarkDefinition } from '../data/benchmarks';
// ── hub.ts (v6.1) — THE HUB ENGINE ───────────────────────────────────────────
// A Job is a goal, a crew of Roles, and the Tasks the Lead planned to reach it.
// A role's turn is the Roundtable speaker turn (senders.ts) with the Hub's
// system prompt, the shared project's files (projectStore.ts), the run-tier
// memory (memoryTool surface 'run'), and — when the job's output is the
// repository — the dev launcher's allowlisted repo endpoints.
//
// Consent (A18): the user approves the PLAN once — standing consent for that
// job. Project writes under it land as revisions without a card. REPOSITORY
// writes never run unattended: they queue on the task, the user approves each
// in the task detail, the launcher applies it and runs `tsc -b` (the verify
// gate). A role at its ceiling stops. Stop aborts every in-flight turn.
//
// Money: every turn is estimated before it runs (hubCost.ts, list-price
// arithmetic, labelled est.) and recorded after (ledger.ts). The job keeps
// both, which is what the Global Ledger compares.

import { idbGet, idbPut } from './idb';
import { noteHubLoad } from './hubSaveStats';
import { loadStoredJobs, rememberLoaded, saveJobs as saveStoredJobs, resetJobStoreForTests } from './hubJobStore';
import { getProjects, setProjects, ensureProjectsLoaded } from './projectStore';
import type { ProjectArtifact } from './projectChat';
import { INTERACTIVE_WEB, defaultManifest, encodeManifestNote, interactiveRef, stampArtifactNote, type InteractiveWebManifest } from './interactiveArtifact';
import { checkInteractiveWeb, referencedLocalAssets } from './artifactChecks';
import { classifyHubFailure } from './hubFailure';
import { readWorkspaceFile, runWorkspaceScript } from './jobWorkspace';
import { putJobFile, listJobFiles } from './jobFiles';
import { applyFileWrite, applyV4A, resolveContextFiles, readFileForTool, type ChatProject } from './projectChat';
import { searchProjectSources } from './projectModel';
import { searchPreparedProjectSources } from './documentSources';
import { BUILDER_TOOLS, type Speaker, type SpeakerTools } from './roundtable';
import { toolsForRequest, WRITE_TOOLS, toolSchema } from './appTools';
import { runClientTool } from './toolBridge';
import { recordLedger, getLedger, projectLedgerReceipt, flushLedgerProjections } from './ledger';
import { recordOutcome, getExecutions, recordJobLesson } from './telemetry';
import { jobEndingOf, lessonOf, type JobEnding } from './hubLessons';
import { logWork } from './workLog';
import { requestAttention, clearAttention } from './attention';
import { compactRunTier, setMemoryAuthority, promoteEntryManually, runMemoryCommand, resolveScope, USER_AUTHORITIES, type MemoryAuthority } from './memoryTool';
import { resolveHubRequest, hubModelContract, type HubRequestedConfig, type HubTaskClass } from './hubModelContract';
import { registryKeyFor } from './providerNames';
import { toolsFor } from './toolCapabilities';
import { estimateTurn, estimateTask, estimateTaskTyped, reasoningFactor, formatUsd } from './hubCost';
import { BudgetExceededError, UnknownPricingBudgetError } from './inferenceBroker';
import type { SpeakerRunArgs } from '../components/RoundtableWorkspace';
import { useSyncExternalStore } from 'react';
import { ownerExceptionFinalization,
  reviewPolicyOf, explicitReviewPolicy, withReviewPolicy, mayProduceInteractiveArtifact, lineageFileNames,
  upstreamFileNames, jobProducedFileNames, declaredProducers, isRepairHelper, repairRootOf, taskIsGated, isCodeChangeProducer,
  taskIsSettled, isVerifierTask, parseModelVerdict, effectiveChecks, artifactReviewReadiness, descendantIds,
  producerAncestorOf, type ReviewPolicy, type ModelVerdict,
} from './hubLifecycle';
import { pinArtifactSnapshot, loadArtifactSnapshot } from './artifactSnapshots';
import {
  codeJobToolsFor, runWorkspaceToolForTask, verifyCodeChange, snapshotDiff, buildCandidateZip, newCodeChangeRecord,
  codeJobRunProblems, isCodeChangeId, PRISTINE_WORKSPACE_FINGERPRINT, type CodeJobState, type CodeChangeRecord,
} from './hubCodeJob';
import { jobWorkspace, type WorkspaceSeat } from './hubJobWorkspace';
import { autoReplacement, eligibleReplacements, resumeContinuityReason } from './buildCrew';
import { projectBuildLedgerEconomics,
  acquireLease, blockTask, checkpointTask, claimAutoFailover, completeLease, completeLeaseForReview, ensureTaskLedger,
  failAutoFailoverBeforeAttempt, interruptLease, isResumableInterruption, latestAttempt, loadLedger,
  markAutoFailoverLaunched, peekLedger, persistWorkspaceFingerprint, clearWorkspaceFingerprint, reclaimStaleLeases,
  recordToolAction, resumableTasks, saveLedger, updateJobLedger, invalidateTaskCheckpoint, discardJobLedger,
} from './buildLedger';
import { markTicketsInProgress, markTicketsReview, ownerAcceptTickets, ownerRequestRevisionTickets, ownerRejectTickets, linkTicketTasks, recordTicketVerification } from './tickets';
import { mergeArtifactNote, contentHashOf, projectInteractiveArtifacts, isInteractiveRef, recordFromArtifact, type InteractiveArtifactRecord } from './interactiveArtifact';

// ── Types ────────────────────────────────────────────────────────────────────

export type RoleKind = 'lead' | 'worker';

export interface HubRole {
  resource?: 'ollama';
  id: string;
  name: string;
  icon: string;
  kind: RoleKind;
  provider: Speaker;
  model: string;
  /** Dollar ceiling for this role within the job. 0 = none. A role at its
   *  ceiling STOPS; it does not escalate to a bigger model. */
  ceilingUsd: number;
  canWrite: boolean;
  /** Hosted tools, keyed by ToolId — the registry decides which exist per model. */
  tools: SpeakerTools;
  brief: string;
  preset?: string;
  /** Transparent recommendation provenance; neither field changes execution. */
  recommendedModel?: string;
  recommendationId?: string;
  userOverrode?: boolean;
  /** v6.6.6.6 Gate J — why this model is in this seat (stamped where it is chosen). */
  selectionBasis?: RoleSelectionBasis;
  selectionDetail?: string;
  /** v6.6.6.4 Gate E — owner-selected model parameters, in LocAI vocabulary.
   *  Validated against the exact model contract and resolved through the ONE
   *  production resolver at send time; never provider wire syntax. */
  executionEnvironmentId?: string;
  recommendedTools?: string[];
  requestedModelConfig?: HubRequestedConfig;
}

export type TaskStatus = 'todo' | 'doing' | 'review' | 'done' | 'blocked';

export interface PendingRepoWrite {
  id: string;
  path: string;
  content: string;
  why: string;
  status: 'pending' | 'applied' | 'rejected' | 'failed';
  verify?: string;
  at: number;
}

/** v6.8.2.1 — tasks whose worker output already reached Review or Done (never lost workers). */
export function outputSettledIn(job: { tasks: Array<{ id: string; status: string }> }): (taskId: string) => boolean {
  return taskId => ['review', 'done'].includes(job.tasks.find(t => t.id === taskId)?.status ?? '');
}

/* ── v6.4.2 (§10) — AUTHORITY, NOT PAPERWORK ────────────────────────────────
   An approved job with a permitted role scope writes its own Run memory, its
   run notes and ordinary Project observations WITHOUT a card. That work is
   what consent was given for, and carding it trains the user to click through.

   What still needs the user is the small set of acts that would let a model
   promote its own statement into approved truth, or destroy something:
   promotion to Core, marking an entry an Accepted Fact or a Decision, and
   deleting outside the run's own tier. Those queue here and appear in the
   Hub Approval Tray instead of executing.

   Principle: models may observe and propose; they may not declare their own
   statement user-approved truth. */
export type MemoryApprovalKind = 'promote' | 'authority' | 'delete';

export interface PendingMemoryApproval {
  id: string;
  kind: MemoryApprovalKind;
  /** The memory path the request targets. */
  path: string;
  /** For 'authority': the level the model asked for. */
  authority?: MemoryAuthority;
  /** The model's stated reason, or the task title. */
  why: string;
  roleId: string;
  roleName: string;
  status: 'pending' | 'approved' | 'rejected' | 'failed';
  note?: string;
  at: number;
}

export interface HubTask {
  /** v6.8.8.5 Gate A (A4): each writer turn of a code job, as it ran (hubJobWorkspace.ts WriterTurnRecord); newest last. */
  writerTurns?: import('./hubJobWorkspace').WriterTurnRecord[];
  /** v6.8.8.5 session 2 (Gate R, R4): each turn of any seat on this task: the tools it was offered and the tools it used. */
  turnTools?: Array<{ at: number; roleId: string; model: string; kind: string; offered: string[]; used: string[]; ok: boolean }>;
  /** v6.8.8.5 Gate L (L3): what this task's earlier turns kept (notes, calls, results), so a new turn continues from it. */
  turnCarry?: import('./hubJobLimits').TurnCarry;
  /** v6.8.8.5 Gate L: the turn this task is on (1-based), against the job's turns per task. */
  turnsUsed?: number;
  /** v6.8.8.5 session 4 (Gate 0.1): what the seat's latest report left for other tasks and the Lead (its FOR LATER items,
   *  and REMAINING items that are not its own); later tasks carry them (hubCarry), and a re-split hands them to the Lead. */
  laterNotes?: string[];
  /** Gate 0.2: the owner accepted what is written (the stop's "Accept what is written"): the next run settles the task from
   *  its latest report with no model turn (`acceptWritten`), and once settled it is never reopened for its REMAINING. */
  acceptWritten?: boolean;
  acceptedAsWritten?: boolean;
  /** Gate 0.2: the seats this task was handed from at a stop (the owner's hand-over, or failover), oldest first. */
  handedFrom?: string[];
  outputRequirement?:OutputRequirement;
  holdpoint?: {kind:'recovering'|'waiting-authority'|'waiting-owner'|'waiting-provider-setup'|'waiting-spend'|'paused-safely'|'blocked-product-defect';reason:string;at:number};
  executionError?: ExecutionErrorEvidence;
  recoveryStartedAt?:number; recoveryNotBefore?:number;
  recoveryAttempts?: Record<string,number>; recommendedTools?:string[]; executionRequirements?: TaskExecutionRequirements; executionReservation?: import('./executionReservation').ExecutionReservation; failoverEvidence?: { at:number; policy:string; checkpointAt:number; from:{provider:string;model:string;environment?:string}; remainingUsd:number; candidates:import('./buildCrew').ReplacementCandidate[]; selected?:{provider:string;model:string}; continuingReservationUsd:number|null; spentBefore:number; settledDeltaUsd?:number; settledDeltaUnknown?:boolean }; 
  id: string;
  title: string;
  detail: string;
  roleId: string;
  status: TaskStatus;
  deliveryWarning?:string;
  /** v6.8.7.5 Gate 6b — the provider's copy of this task's hosted run: deleted, or "provider copy not deleted". */
  providerCopy?:import('./providerCopy').ProviderCopyRecord;
  /** v6.8.7.5 Gate 7 — what your Stop did to this task's hosted run at the provider, and what is left there. */
  providerStop?:import('./providerCopy').ProviderStopRecord;
  dependsOn: string[];
  createdBy: 'lead' | 'you';
  order: number;
  result?: string;
  spendUsd: number;
  /** Explicit planner/user source scope. Audio is never inferred from prose. */
  requiresAudio?: boolean;
  /**
   * v6.6.6.1 — the role the Lead ASKED FOR, when it named one that is not on
   * this crew and LocAI substituted the Lead. Kept on the task itself so the
   * board, the diagnostics and the claim mapping all read the same truth: the
   * assignment is LocAI's rewrite, not the model's request.
   */
  requestedRoleId?: string;
  roleSubstituted?: boolean;
  /** v6.6.6.1 §6 — release claim ids this task is declared to address. */
  claimIds?: string[];
  /**
   * v6.6.6.2 Gate A — WHY this task is blocked, as a fact. Persisted at the
   * production boundary that knew, never inferred from prose afterwards.
   */
  blockerClass?: import('./hubJobActions').BlockerClass;
  blockedReason?: string;
  /** Gate C — exact pre-request ceiling refusal. Kept on the task so Review,
   *  reload and ticket evidence do not have to parse an error sentence. */
  spendPolicy?: {
    kind: 'ceiling-exceeded' | 'unknown-pricing';
    budgetId: string;
    estimatedUsd?: number;
    remainingUsd: number;
    ceilingUsd: number;
    requestSent: false;
    at: number;
  };
  /** v6.6.6.2 — this task was blocked and the owner returned it to Plan. */
  returnedFromBlock?: boolean;
  estimateUsd?: number;
  /** v6.6.6.8 EST-01 — typed estimate kind + owner-facing wording for this task. */
  estimateKind?: CostEstimate['kind'];
  estimateLabel?: string;
  startedAt?: number;
  finishedAt?: number;
  note?: string;
  pendingWrites?: PendingRepoWrite[];
  /** v6.4.3 (§19) — attempts made on this task; 1 means it passed first time. */
  attempts?: number;
  /** Exact local Gemini conversation text/IDs, retained for signed-envelope replay after a cutoff. */
  geminiTurns?: Array<{ id: string; user: string; assistant: string }>;

  /** v6.4.3 (§28) — deterministic checks this task declares. Absent = none. */
  checks?: TaskCheck[];
  /** Result of checks that actually ran. Absent means no verification event. */
  verification?: 'passed' | 'failed' | 'skipped';
  checkResults?: CheckResult[];
  verifiedArtifactIds?: string[];
  producedArtifactIds?: string[];
  inputArtifactIds?: string[];
  ticketIds?: string[];
  /** v6.4.2 (§10) — authority-elevating memory requests awaiting the user. */
  pendingMemory?: PendingMemoryApproval[];
  /* ── v6.1.2 — VISIBILITY (Ty: "the user should have visibility into
     everything every team member is saying"). A crew's turns were assembled,
     sent and thrown away; only the final text survived, and only once the turn
     ended, so a running job looked identical to a stalled one.

     Worth saying plainly because it is a common misreading: NO MODEL PROMPTS
     ANOTHER MODEL here. The Lead writes task titles and details; the app builds
     each worker's turn from its brief, the goal, the files index, the task and
     the results it depends on. `prompt` is that assembled turn, verbatim. */
  /** The exact system + user text this role was sent. Capped for storage. */
  prompt?: string;
  /** Partial reply while the turn runs, so the board shows work happening. */
  live?: string;
  /** What the role is doing right now: 'thinking' or a tool name. */
  activity?: string;
  /** Tool calls this task made, newest last. */
  toolLog?: Array<{ at: number; name: string; detail: string; ok: boolean; /** Gate 7 corrective 2: the result's size and whether LocAI cut it */ chars?: number; tokens?: number; cut?: boolean }>;
  /** Provider prose is a report; these fields are locally observed evidence. */
  observedWork?: string[];
  finalOutcome?: 'unreviewed' | 'accepted' | 'verified' | 'rejected' | 'failed' | 'blocked' | 'abandoned';
  /** v6.5 — this task exists to repair another task's failed verification. */
  repairOrigin?: 'owner-revision' | 'lead-review-repair' | 'verifier-repair';
  ownerRevisionRequest?: { note: string; at: number };
  repairOfTaskId?: string;
  /** v6.7 — the scrubbed structured outcome of the last hidden Runtime-II verification of this task (see runtimeContract.RuntimeEvidenceSummary). */
  runtimeEvidence?: import('./runtimeContract').RuntimeEvidenceSummary;
  /** v6.6.6.4 Gate E — what the last attempt asked for, what was admitted, what
   *  was dropped and why, and the resolved wire values actually sent. */
  requestConfig?: { requested: HubRequestedConfig; admitted: HubRequestedConfig; dropped: Array<{ field: string; value: unknown; reason: string }>; sent: { speed?: 'fast'; temperature?: number; effort?: string; thinkingMode?: string; thinkingBudget?: number; maxTokens?: number }; provider: string; model: string; at: number };
  /** v6.6.6.4 Gate I — a split listener: hears the clip, returns evidence, owes and writes NO file. */
  listenOnly?: boolean;
  /** v6.6.6.4 Gate F — hosted tools this task depends on, from the plan. */
  requiredTools?: string[];
  /** v6.6.6.4 Gate F — the task needs provider-native structured output. */
  requiresStructuredOutput?: boolean;
  /** v6.6.6.4 Gate G — the closing review (its `at`) this repair answers. */
  repairOfClosingReview?: number;
  /** Root of the repair lineage. Direct children and repair-of-repair share it. */
  repairRootTaskId?: string;
  repairGeneration?: number;
  /** v6.6.6.6 Gate A1 — reset to rerun because this upstream repair replaced its input. */
  invalidatedBy?: string;
  /** v6.6.6.6 Gate L — EXPLICIT repair lineage: the artifact this repair revises. */
  repairsArtifactId?: string;
  /** v6.6.6.6 — attempt-local outcomes superseded by a dependency change. History, never erased. */
  priorAttempts?: PriorTaskAttempt[];
  maxRepairs?: number;
  executionProvenance?: import('./executionProvenance').ExecutionProvenance[];
  failureClass?: string;
  /** Project file names this task wrote. Grouped at settle, not per write. */
  producedFiles?: string[];
  /** v6.6.6.9 reissue A3/A4 — DURABLE proof the worker finished: its reply + the exact bytes (hashes) it produced, and the minted artifact revision. */
  outputCheckpoint?: { at: number; files: Array<{ name: string; sha256: string }>; artifactId?: string; revision?: number;
    /** The dependency INPUTS this output was produced from: a changed input is never recoverable. */
    inputFingerprint?: string };
  /** v6.6.3 — 'code-change' marks the contained code job's designated producer. */
  artifactExpectation?: 'interactive-web' | 'code-change';
  /** Explicit ordinary-file deliverable; avoids inferring artifact ownership from prose. */
  /** @deprecated v6.6.6.3 tablature-only form. Read through `expectationOf`; new tasks use `expectedArtifact`. */
  /** v6.6.6.9 final recovery G2 — a generic artifact-shape registry id (utils/artifactShapes), never a benchmark name. */
  artifactFile?: { path: string; shape?: string };
  /** v6.6.6.4 Gate H — the typed deliverable this task owes. */
  expectedArtifact?: ExpectedArtifact;
  /** v6.6.6.4 Gate H — a repair may write ONLY these files. Enforced by every
   *  write path; absent means the role's normal permission applies. */
  writeScope?: string[];
  /** v6.6.6.4 Gate H — the separately-tracked truths about that deliverable. */
  artifactStatus?: ArtifactStatus;
  repairFileNames?: string[];
  /** v6.6.1 — model V&V verdict parsed from a verifier task's report. */
  modelVerdict?: ModelVerdict;
  /** Artifacts this (verifier) task inspected. Evidence, not production. */
  reviewedArtifactIds?: string[];
  /** Owner feedback when a final artifact was sent back for revision. */
  revisionRequest?: string;
  /** v6.6.4 §13 — replacement worker for THIS task only (the role is unchanged). */
  workerOverride?: { executionRoleId?:string; environmentId?:string; provider: string; model: string; at: number; reason?: string; resource?: 'ollama'; liveFingerprint?: string; wallet?: {id:string;ceilingUsd:number;spentBefore:number} };
  /** v6.6.4 §12 — this run is a resumption: the worker gets durable evidence. */
  resumeFromLedger?: boolean;
}

export type JobStatus = 'draft' | 'planning' | 'planned' | 'running' | 'stopped' | 'done';

/** v6.6.6.6 — what one superseded attempt produced, kept when its inputs changed. */
export interface PriorTaskAttempt {
  at: number;
  reason: string;
  result?: string;
  verification?: HubTask['verification'];
  producedFiles?: string[];
  producedArtifactIds?: string[];
  contentSha256?: string;
  inputFingerprint?: string;
}

export interface JobLogEntry { at: number; roleId?: string; taskId?: string; text: string; kind: 'info' | 'write' | 'spend' | 'stop' | 'error' | 'repo' }

/** §13.2 — the master plus three independent child preferences. */
export interface BuildCrewSettings {
  /** Master. Gates whether recovery behaviour runs; never a child's value. */
  enabled: boolean;
  durableCheckpoints: boolean;
  resumeSameWorkspace: boolean;
  autoFailover: boolean; /** Legacy policy is accepted on load and normalized to Cost-aware. */ recoveryPolicy?: 'ask' | 'resume-same' | 'cost-aware' | 'auto-same-or-cheaper';
}

/** §13.2 — the shipped defaults, in one place so a migration cannot drift. */
export const BUILD_CREW_DEFAULTS: BuildCrewSettings = {
  enabled: true,
  durableCheckpoints: true,
  resumeSameWorkspace: true,
  autoFailover: false,
};

/**
 * §13.2/§13.3 — read the Build Crew configuration of a job.
 *
 * Legacy jobs carry only `failover`. Their auto-failover preference is derived
 * from it once, here, rather than at three call sites; every other child gets
 * the shipped default. A job saved before v6.6.6.1 therefore opens with the
 * behaviour it already had.
 */
export function buildCrewOf(settings: Pick<JobSettings, 'buildCrew' | 'failover'>): BuildCrewSettings {
  if (settings.buildCrew) return settings.buildCrew;
  return { ...BUILD_CREW_DEFAULTS, autoFailover: settings.failover === 'auto-same-or-cheaper' };
}

/**
 * §13.3 — is a given recovery behaviour ACTIVE right now?
 *
 * Two questions, deliberately separate: what is the preference set to, and is
 * the master letting it run. `buildCrewOf(...).autoFailover` answers the first
 * and must NOT be used to answer the second, or turning the master off would
 * once again look like the child changed.
 */
export function buildCrewActive(settings: Pick<JobSettings, 'buildCrew' | 'failover'>, key: Exclude<keyof BuildCrewSettings, 'enabled' | 'recoveryPolicy'>): boolean {
  const crew = buildCrewOf(settings);
  return crew.enabled && (key==='autoFailover' ? effectiveFailover(settings)!=='ask' : crew[key]);
}

/** §13.2 — set one child without the master being able to rewrite it. */
export function setBuildCrewPreference(
  settings: Pick<JobSettings, 'buildCrew' | 'failover'>,
  key: Exclude<keyof BuildCrewSettings,'recoveryPolicy'>,
  value: boolean,
): BuildCrewSettings {
  return { ...buildCrewOf(settings), [key]: value };
}

/**
 * §13 — the one-time normalization applied when a job is loaded from storage.
 *
 * Returns BOTH fields, so the stored record carries the new authority and the
 * legacy field agrees with it. Nothing downstream needs to know a migration
 * happened, and nothing downstream can find the two disagreeing.
 */
export function normalizeBuildCrew(raw: Partial<Pick<JobSettings, 'buildCrew' | 'failover'>>): Pick<JobSettings, 'buildCrew' | 'failover'> {
  const prior = buildCrewOf(raw);
  const buildCrew = {...prior,recoveryPolicy:(prior.recoveryPolicy==='auto-same-or-cheaper'?'cost-aware':prior.recoveryPolicy)??(prior.autoFailover?'cost-aware':'ask') as BuildCrewSettings['recoveryPolicy']};
  return { buildCrew, failover: effectiveFailover({ buildCrew }) };
}

/**
 * §14 — the effective failover policy the scheduler must obey.
 *
 * The legacy `failover` field stays the wire the runner reads, so nothing in
 * the existing recovery machinery changes shape. It is DERIVED from the crew
 * settings rather than being the master's storage, which is what makes
 * "parent off" stop the behaviour without touching the preference.
 */
export function effectiveFailover(settings: Pick<JobSettings, 'buildCrew' | 'failover'>): import('./buildLedger').FailoverPolicy {
  const crew=buildCrewOf(settings);
  return !crew.enabled ? 'ask' : (crew.recoveryPolicy==='auto-same-or-cheaper'?'cost-aware':crew.recoveryPolicy) ?? (crew.autoFailover ? 'cost-aware' : 'ask');
}

export interface JobSettings {
  /** Retired in v6.8.8.5 Gate L: tool calls per turn are the owner's limit, in `limits` (hubJobLimits.ts). Ignored. */
  maxToolRounds?: number;
  /** v6.8.8.5 Gate L — the owner's limits for this job (tool calls per turn, turns per task, CI wait). Read only through hubJobLimits.jobLimits. */
  limits?: import('./hubJobLimits').JobLimitSettings;
  /** v6.8.7.5 Gate 1 — nobody is watching this job (TAI started it, or the owner chose "don't wait for me"): ask_owner gives up after `askOwnerWaitMinutes` (default 10). */
  ownerAway?: boolean;
  askOwnerWaitMinutes?: number;
  /** v6.8.2.2 Lane A3 — explicit spend posture for the job TOTAL. Absent = pre-6.8.2.2 / approved job: hard, unchanged. */
  spendPosture?: import('./spendPosture').SpendPosture;
  execution?: import('./providerExecution').ExecutionConfig;
  /**
   * v6.6.6 §4 — the contained source this job works FROM. Identity only: the
   * bytes live in the contained workspace, and `output` (elsewhere in this
   * interface) remains where writes LAND. Two different questions, two fields.
   */
  containedSource?: { kind: 'zip' | 'folder' | 'prepared'; label: string; files: number; bytes: number; fingerprint?: string;
    /** §3 (audit) — the registered repository root id (`self` for LocAI itself). */
    rootId?: string;
    /** v6.8.8.12 session 2A (0.4) — a branch Ty chose that is not the one checked out: the copy is that branch's commit. */
    branch?: string };
  /**
   * v6.6.6.1 §7 — BUILD FROM PLAN. The frozen build plan this job builds, with
   * its SHA, its parsed claim manifest and the parser version. Presence of this
   * field is what makes a job a Build From Plan job: the Lead is handed the
   * claim manifest (§7.3), every required claim must be mapped before approval
   * (§6.3), and a Build Input Receipt is minted at approval (§3.4).
   */
  buildPlan?: import('./bench/receipts').FrozenPlanReceipt;
  audioSource?: {
    name: string; mimeType: string; format: string; durationSeconds: number;
    originalBytes: number; originalBase64: string; payloadBase64: string;
    startSeconds: number; endSeconds: number; materialized: boolean; path: string;
    /**
     * v6.6.6.1 §15.3 — provenance of the DERIVATIVE. `path` is real only when
     * `containedPath` is set: it names the bytes the launcher actually wrote,
     * hashed on both sides. `payloadBase64` still carries the clip to the
     * sender; the two are the same bytes and `clipSha256` says so.
     */
    containedPath?: string;
    clipSha256?: string;
    sourceSha256?: string;
    sourceAssetId?: string;
    startMs?: number; endMs?: number;
    selectedDurationSeconds?: number;
    normalizedFormat?: 'wav-pcm16';
    materializer?: 'web-audio' | 'pcm-wav-passthrough' | 'cda';
    /** §3.2 step 7 — which approved tool cut this clip, when CDA did it. */
    cdaReceipt?: { name: string; resolvedVersion?: string; requestId: string; sha256?: string };
    /** §15.2 — what is missing when local decode cannot run. */
    missingCapability?: string;
  };
  maxParallel: number;
  /** LEGACY mirror of `reviewPolicy === 'every-task'`. Read reviewPolicyOf(). */
  reviewGate: boolean;
  /** v6.6.1 — which human decisions pause execution. */
  reviewPolicy?: ReviewPolicy;
  /** v6.6.4 §14 — what happens when a worker is interrupted (default: ask). */
  failover?: import('./buildLedger').FailoverPolicy;
  /**
   * ── v6.6.6.1 §13 — BUILD CREW: A MASTER AND THREE REAL PREFERENCES ───────
   *
   * ⚠️ THE DEFECT THIS REPLACES. There was no state model. The "master" toggle
   * was bound straight to `failover`, "Durable checkpoints" and "Resume same
   * workspace" were hard-coded `On` pills that no setting backed, and "Auto
   * failover" re-rendered the master. So the master appeared to force every
   * child on, because two of the children were decoration and the third WAS
   * the master.
   *
   * The correct model: the parent controls whether recovery behaviour is
   * ACTIVE. It never rewrites a child value. Turning it off dims the children
   * and retains exactly what they were set to; turning it back on restores
   * exactly that configuration, because nothing was ever overwritten.
   */
  buildCrew?: BuildCrewSettings;
  /** Whole-job ceiling. 0 = none. */
  jobCeilingUsd: number;
  /** Explicit owner approval of Unknown aggregate pricing, independent of execution approval. */
  allowUnknownSpend?: boolean;
  /** v6.8.2.1 — Full Send (job-scoped, plan-bound, never inherited). See utils/fullSendAuthority.ts. */
  fullSend?: import('./fullSendAuthority').FullSendAuthorization;
  /** v6.8.2.1 — job-level soft-alert bookkeeping while an uncapped Full Send runs. */
  fullSendAlertedAtUsd?: number;
  /** Memory: true = roles read every tier (run → project → core); false = this job's tier only. */
  readAll: boolean;
  /** 'project' = the shared project's files (revisions, under standing consent).
   *  'repo' = the repository through the dev launcher (queued, approved one by one, verified). */
  output: 'project' | 'repo' | 'job';
  compactAtEnd: boolean;
  /** Project file names in scope; undefined = the project's own ticks. */
  filesInScope?: string[];
  /** v6.1.1 — which repository root the crew works in when output is 'repo'.
   *  'self' is the app's own source (writes hot-reload the app); any other id
   *  is a folder the user added, which nothing is watching. */
  repoRoot?: string;
  /** Explicit source authority. Legacy jobs derive this from filesInScope. */
  sourcePolicy?: 'none' | 'selected' | 'all-project-sources' | 'named-sources';
  namedSources?: string[];
  /** v6.5 — scoped verification repairs per original task. */
  maxRepairs?: number;
}

export const DEFAULT_SETTINGS: JobSettings = {
  maxParallel: 3, reviewGate: false, reviewPolicy: 'final-output', failover: 'ask', buildCrew: { ...BUILD_CREW_DEFAULTS }, jobCeilingUsd: 0, allowUnknownSpend: false, readAll: true, output: 'project', compactAtEnd: true,
  /* ⚠️ v6.1.2 — EMPTY, NOT UNDEFINED. `undefined` meant "every file the project
     holds", so a new job silently carried a whole file store into its first
     prompt — and the only place to turn files off is the job's settings rail,
     which does not exist until the job does. Cost before consent. A job now
     starts with NOTHING in scope and the composer asks. */
  filesInScope: [],
  sourcePolicy: 'none',
};

/** v6.4.3 (§27) — a dependency edge LocAI removed to make a plan runnable. */
export interface PlanRepair {
  taskId: string;
  taskTitle: string;
  removedDependencyId: string;
  removedDependencyTitle: string;
  reason: string;
  at: number;
}

export interface HubJob {
  /** v6.8.7.5 Gate 8 — TAI started this job from the owner's words (tai/controls/taiHub.ts), through hubCommands.start. It is then
   *  also a TAI job, shown on Today. Absent on every job started on the Hub's own screen. */
  tai?: { startedAt: number };
  /** v6.8.7.5 Gate 4 — the brief the job started from (hubBrief.ts): the ask, plain acceptance lines, the Lead's questions and
   *  your answers, and which success criterion covers each line. Absent on a job set up by hand. */
  brief?: import('./hubBrief').HubBrief;
  /** v6.8.7.5 Gate 4 — what the plan says the finished page asks the host for (hubCapabilitySheet.ts). */
  hostAbilities?: import('./hubCapabilitySheet').HostAbilities;
  /** v6.8.7.5 Gate 5 — your answer, at Go, to "prove this live" for models outside the crew (hubProof.ts). Bound to the plan shown. */
  liveProof?: import('./hubProof').LiveProofConsent;
  /** v6.8.7.5 Gate 1 — only what exists nowhere else: owner notes, member questions, answers, side replies (hubThread.ts). */
  thread?: import('./hubThread').HubThreadMessage[];
  /** v6.8.7.5 Gate 7 corrective 2 — the code map block the Lead plans a repository job from (hubPlanMap.ts), and the
   *  estimate and limit the last planning attempt ran under (hubPlanBudget.ts). */
  planMap?: import('./hubPlanBudget').StoredPlanMap;
  planBudget?: import('./hubPlanBudget').PlanBudget;
  /** v6.8.8.5 session 5 (X3): the estimate shown when Go was pressed (the work's known figure, and what planning had already
   *  spent), kept so a job's Lessons Learned entry can say its spend against it. Written once at approval. */
  goEstimate?: { at: number; workUsd: number; spentBeforeUsd: number };
  /** v6.8.7.5 Gate 7 corrective 2, item 10 — what each remote worker call carried and its estimate, recorded before it was sent. */
  remoteCalls?: import('./hubRemoteCall').RemoteCallPreview[];
  /** v6.8.7.5 Gate 7 corrective 2 — the file-tool calls of planning turns (a planning turn has no task): name, argument
   *  summary, the size of each result. */
  planToolLog?: Array<import('./hubToolResult').ToolCallRecord & { stage: string; roleId: string }>;
  /** v6.8.7.5 Gate 7 — a job started from a GitHub ticket (hubBuild.ts): the consent you gave at Go, the remote check receipts,
   *  the diff summary and the draft pull request. Absent on every other job. */
  build?: import('./hubBuildThread').HubBuildRecord;
  /** v6.8.7.5 Gate 9 — files you attached from the box or the thread (hubJobFiles.ts; held on this Mac until Go), the second
   *  opinion on the plan (hubSecondOpinion.ts; advice only), and "Save how this was done" (hubProcedures.ts). */
  attachments?: import('./hubJobExtras').JobAttachment[];
  secondOpinions?: import('./hubJobExtras').SecondOpinionRun[];
  procedure?: import('./hubJobExtras').JobProcedureRecord;
  acceptanceContract?:AcceptanceContract;
  acceptanceEvidence?:AcceptanceResult[];
  ownerVerificationExceptions?:Array<{at:number;artifactId:string;revision:number;contentHash?:string;manualBehaviors:string;rationale:string;nativeChecks:CheckResult[];retiredTaskIds?:string[]}>;
  acceptanceExceptions?:Array<{at:number;artifactId:string;revision:number;criterionId:string;status:string;artifactFingerprint:string;reason:string}>;
  id: string;
  name: string;
  projectId: string;
  goal: string;
  roles: HubRole[];
  tasks: HubTask[];
  status: JobStatus;
  settings: JobSettings;
  planText?: string;
  previousPlans?: Array<{at:number;revision:number;tasks:HubTask[];planText?:string;closingReview?:HubJob['closingReview'];summary?:string;approvedPlanFingerprint?:string}>;
  authorityEnvelope?: {approvedAt:number;planFingerprint:string;executionFingerprint?:string;spendCeilingUsd:number;allowUnknownSpend:boolean;execution?:JobSettings['execution'];crew:HubRole[];recoveryPolicy:string;output:JobSettings['output'];};
  consentAt?: number;
  /** A user edit changed the approved/planned contract. Old tasks remain
   * inspectable, but Update Plan is required before approval or execution. */
  planStale?: boolean;
  /** v6.4.3 (§27) — persisted so the approval gate sees the CORRECTED graph. */
  planRepairs?: PlanRepair[];
  /** v6.7.9.2 §3.5 — owner revision intent consumed by the next planning turn (one atomic bundle). */
  pendingPlanRevision?: { instruction: string; at: number };
  /** v6.7.9.2 §3.7 — semantic basis of the last coherent plan bundle (goal + task semantics). */
  planSemanticBasis?: PlanSemanticBasis;
  /**
   * v6.6.6.1 (§5.4) — the last planning turn that was PAID FOR and did not
   * produce a usable plan: the raw reply, the exact problem and the receipt.
   * Cleared the moment a planning turn succeeds. Nothing retries on its own.
   */
  planFailure?: PlanAttemptFailure;
  /** v6.8 §4.7 — every paid Hub protocol turn (plan, revision, verifier, and each one's bounded repair),
   *  recorded the moment it returns so a later throw cannot lose the reply that actually failed. */
  protocolAttempts?: HubProtocolAttempt[];
  /** v6.8 §4.8 — planning attempts started on this job (a Retry planning is a new attempt on the SAME job). */
  planAttempts?: number;
  /** v6.6.6.1 (§5.4) — non-blocking corrections the owner sees before approving. */
  planWarnings?: string[];
  /**
   * v6.6.6.1 — structured record of every assignment LocAI rewrote because the
   * Lead named a role that is not on this crew. Persisted, surfaced in Plan
   * Review before approval, and carried into plan diagnostics/evidence.
   */
  planRoleSubstitutions?: import('./hubPlanContract').RoleSubstitution[];
  /**
   * v6.6.6.1 §3.4 — minted at APPROVAL of a Build From Plan job, binding the
   * source fingerprint, the starting version, the plan SHA and the claim
   * manifest SHA together. If any of them moves afterwards, execution stops
   * rather than silently continuing against something else.
   */
  buildInputReceipt?: import('./bench/receipts').BuildInputReceipt;
  /** v6.6.6.1 §11/§12 — where a Build From Plan job is on its product boundary. */
  buildFromPlanStage?: import('./candidatePackage').BuildFromPlanStage;
  /** v6.6.6.1 §12 — the final Test Bench run of this job's candidate. */
  qualificationRun?: { runId: string; token?: string; level: 'checkpoint' | 'release'; gate: 'PASS' | 'FAIL'; accounted: number; total: number; unaccounted: number; at: number };
  /** v6.6.6.1 §11 — the candidate package. Its presence + a green run = Complete. */
  candidatePackage?: import('./candidatePackage').CandidatePackageRecord;
  /**
   * v6.6.6.1 recovery §1.2 — the repair context, persisted on the job.
   *
   * Survives draft creation, job creation, reload and worker continuation, so a
   * repair job can always answer "which run, which candidate, which plan, which
   * assertions" without the owner reconstructing any of it.
   */
  repairContext?: import('./benchHandoff').RepairPacket;
  /** v6.6.6.1 §6 — claim→task coverage as of the last planning turn. */
  claimCoverage?: {
    mapped: number; requiredTotal: number; unmapped: string[];
    unknownClaimIds: string[]; unclaimedTaskIds: string[];
    at: number;
  };
  summary?: string;
  /** Structured Lead verdict. Raw review prose remains in `summary`. */
  closingReview?: {
    outcome: 'achieved' | 'needs-repair' | 'blocked'; summary: string; defects: string[]; checks: string[]; at: number;
    /** v6.6.6.6 Gate L — non-repair-worthy findings (additive enhancements, claims contradicted by existing files). */
    notes?: Array<{ text: string; class: string; reason?: string }>;
    /** v6.6.6.6 Gate L — the policy changed the reviewer's raw verdict. */
    policyAdjusted?: { from: 'needs-repair'; to: 'achieved' | 'needs-repair' };
    /** v6.6.6.6 Gate L — the artifact revisions the reviewer was shown. */
    reviewedArtifacts?: Array<{ id: string; revision: number }>;
  };
  /** v6.6.6.4 Gate G — owner accepted the work despite a non-achieved review. Evidence, not a silent flag. */
  closingReviewOverride?: { at: number; reason: string; reviewOutcome: 'needs-repair' | 'blocked'; defects: string[] };
  /** v6.6.6.9 reissue A4 — output was recovered at $0 this run; the PAID Lead closing review was not bought automatically. */
  recoveredAt?: number;
  closingReviewDeferred?: { at: number; reason: string };
  /** v6.6.6.9 final recovery A2 — the OWNER's objective disposition (separate from failure attribution). */
  ownerFeedback?: Array<{ action: 'accept' | 'accept-with-note' | 'accept-review' | 'reject' | 'revise'; provenance: 'owner'; note: string; at: number; jobId: string; artifacts: Array<{ id: string; revision: number }>; primaryCause?: FailureAttribution; contributors?: FailureAttribution[] }>;
  objectiveDisposition?: 'accepted-with-exceptions' | 'accepted' | 'accepted-with-review' | 'rejected' | 'revision-requested';
  /** A2 — WHO/WHAT failed, recorded only on Reject. Only `model` may touch model competence. */
  failureAttribution?: 'model' | 'planning' | 'locai-platform' | 'source-input' | 'user-abandoned' | 'unknown';
  /** A5 — truthful closing-review state (never a fake "blocked" review). */
  closingReviewState?: 'not-run-owner-accepted' | 'requested' | 'settled';
  /** Old review remains historical evidence when its candidate is rejected by the owner. */
  closingReviewRejectedAt?: number;
  /** v6.6.6.4 Gate G — bounded repairs LocAI queued from closing reviews, under standing consent. */
  closingReviewRepairs?: number;
  /** v6.6.6.4 Gate F — structured pre-approval reassignments, shown with the plan. */
  planNormalizations?: PlanNormalization[];
  /** Standalone jobs own artifact records here. Project jobs use project.artifacts, never both. */
  artifacts?: ProjectArtifact[];
  spendEvidence?: import('./hubSpendTruth').HubSpendEvidence;
  spendByRole: Record<string, number>;
  totalUsd: number;
  /** Estimates (hubCost). `job` is refreshed on every edit until actuals replace it. */
  estimate: { plan: number; job: number; /** v6.6.6.8 EST-02 — typed detail; `job` is the KNOWN subtotal. */ detail?: { kind: 'exact' | 'partial' | 'unknown'; knownUsd: number; incompleteTasks: Array<{ taskId: string; title: string; components: string[] }>; unknownRateTasks: Array<{ taskId: string; title: string; model: string }>; empiricalTasks: number; label: string } };
  log: JobLogEntry[];
  createdAt: number;
  updatedAt: number;
  startedAt?: number;
  finishedAt?: number;
  /**
   * Owner lifecycle authority. `status: stopped` is also used when the
   * scheduler pauses on a blocker; only this timestamp means the owner chose
   * Stop and the job must leave the active-attention queue until Reopen.
   */
  ownerStoppedAt?: number;
  afterJobId?: string;
  compactedTo?: string;
  presetName?: string;
  /** v6.8.8.12 s2B (0.2): the seats ticked on a never-run draft, kept when its page is left for the quick box. */
  draftCrew?: string[];
  /** v6.6.6.6 Gate C — the Benchmark this job runs, stamped at creation. */
  benchmarkId?: string;
  ticketIds?: string[];
  /** v6.6.6.2 — authoritative Work Queue repair scope and evidence lineage. */
  workContext?: import('./workHandoff').WorkContextPacket;
  /** v6.6.6.9 WS-E3 — Roundtable's owner-selected outcome / evidence / dissent. */
  roundtableHandoff?: import('./handoffEnvelope').RoundtableHandoff;
  /** v6.8.8.5 session 4 (Gate F2): this job carries an earlier repository job's change onto the target's current tip. */
  carriedFrom?: { jobId: string; name: string; pr?: { number: number; url: string }; diffHash?: string };
  /** Gate F2: the job that carried this job's change onto the new tip. */
  carriedTo?: { jobId: string; name: string; at: number };
  workplanId?: string;
  /** v6.8.6.2 Gate I — one model of an owner-approved Model Integration batch. The batch wallet
   *  (`hub:integration-batch:<batchId>`, hard, total ceiling) is admitted alongside this job's own wallet,
   *  so one approval bounds every job in the batch. `drivenAt` marks that the batch runner started it. */
  integrationBatch?: { batchId: string; packetId: string; batchCeilingUsd: number; drivenAt?: number };
  workspaceKind?: 'standalone' | 'project';
  /** v6.5 — plan identity. Approval freezes a revision; later edits stale it. */
  planRevision?: number;
  approvedRevision?: number;
  approvedPlanFingerprint?: string;
  /** v6.5.1 — bounded recovery/preflight provenance. */
  recoveryLog?: Array<{ at: number; kind: string; text: string; taskId?: string; failureClass?: string }>;
  /** v6.6.1 — structured state-transition events (observe the state machine). */
  events?: HubEvent[];
  /** v6.6.1 — the job finished its work and waits for owner artifact decisions. */
  finalReview?: { artifactIds: string[]; requestedAt: number };
  /** v6.6.2 — archived: out of the active rail, never deleted. */
  archivedAt?: number;
  /** v6.6.2 — this job revises an accepted artifact of an earlier job. */
  revisionOf?: { jobId: string; artifactId: string; revision: number; title: string; files: string[]; entry: string };
  /** v6.6.2 — how this job was created from another one. */
  followUpKind?: 'chain' | 'revision';
  /** v6.6.3 — contained code job (fixed repository copy, verification profile, code-change candidate). */
  codeJob?: CodeJobState;
  /** v6.8.8.12 session 2A (B2): the Decision check of a plan, with the plan it was about (hubPlanDecision.ts). Advice only. */
  decisionCheck?: import('./hubPlanDecision').PlanDecision;
  /** v6.6.3 — where supplied source files came from (e.g. a Roundtable BUILD_PLAN.md revision). */
  sourceProvenance?: Array<import('./sourceCapture').SourceCapture & { roundtableName?: string }>;
}

export type HubEventType =
  | 'plan.started' | 'plan.ready' | 'plan.approved' | 'plan.failed' | 'plan.saved' | 'plan.revision-opened'
  /* v6.6.6.6 Gate H4 — the timeline begins at creation + Lead planning. */
  | 'job.created' | 'plan.cancelled' | 'plan.normalized' | 'plan.awaiting-approval' | 'plan.questions'
  | 'review.started' | 'review.settled' | 'review.rejected-by-owner' | 'job.completed' | 'job.stopped'
  | 'job.archived' | 'job.unarchived' | 'job.follow-up-created' | 'job.review-required' | 'job.review-overridden'
  | 'task.repair-queued'
  /* v6.6.6.9 reissue A7 — the finalization seam, step by step (last durable step is identifiable). */
  | 'job.owner-accepted' | 'job.owner-rejected' | 'job.revision-requested'
  | 'runtime.permission-requested' | 'runtime.permission-granted' | 'runtime.permission-denied' | 'runtime.session-closed'
  | 'task.output-checkpoint' | 'artifact.minted' | 'artifact.snapshot-saved' | 'runtime.manifest-parsed' | 'runtime.verify-started' | 'runtime.verify-finished' | 'preview.bootstrap' | 'recovery.verify-existing'
  | 'task.resume-queued' | 'task.started' | 'task.files-written' | 'task.completed' | 'task.review-required' | 'task.accepted' | 'task.rejected' | 'task.failed' | 'task.verdict' | 'task.causal-repair'
  | 'artifact.minted' | 'artifact.revision-created' | 'artifact.checking' | 'artifact.verified' | 'artifact.failed'
  | 'artifact.repair-requested' | 'artifact.ready-for-review' | 'artifact.accepted' | 'artifact.rejected'
  | 'scheduler.started' | 'scheduler.paused' | 'scheduler.resumed' | 'scheduler.blocked' | 'scheduler.complete' | 'scheduler.stopped'
  | 'diagnostic.invariant';

export interface HubEvent {
  at: number;
  type: HubEventType;
  taskId?: string;
  artifactId?: string;
  revision?: number;
  reason?: string;
}

const EVENT_KEEP = 400;
/** Observe a transition. Never drives state; the canonical state machine does. */
export function emitHubEvent(jobId: string, type: HubEventType, data: Omit<HubEvent, 'at' | 'type'> = {}): void {
  patchJob(jobId, j => ({ events: [...(j.events ?? []), { at: Date.now(), type, ...data }].slice(-EVENT_KEEP) }));
}

export type JobPhase = 'draft' | 'team' | 'planning' | 'awaiting-approval' | 'running' | 'needs-review' | 'review-required' | 'blocked' | 'complete' | 'stopped' | 'recovering' | 'waiting-authority' | 'waiting-owner' | 'waiting-provider-setup' | 'waiting-spend' | 'paused-safely' | 'blocked-product-defect';

/**
 * ── v6.6.6.4 Gate G — THE CLOSING REVIEW IS ITS OWN AUTHORITY ───────────────
 * A non-`achieved` structured closing review holds completion until it is
 * repaired and re-reviewed, or the OWNER explicitly overrides it with a
 * recorded reason. It is never owner Stop: that remains `ownerStoppedAt`, the
 * only record of owner intent. (`status: 'stopped'` is the scheduler's
 * mechanical "not running" and carries no meaning about why.)
 */
export function closingReviewBlocksCompletion(job: Pick<HubJob, 'closingReview' | 'closingReviewOverride'> & { closingReviewDeferred?: HubJob['closingReviewDeferred'] }): boolean {
  /* A1 — the owner already accepted: a closing review is commentary, never a gate. */
  if ((job as { objectiveDisposition?: string }).objectiveDisposition?.startsWith('accepted')) return false;
  if (job.closingReviewDeferred && !job.closingReviewOverride) return true;
  return !!job.closingReview && job.closingReview.outcome !== 'achieved' && !job.closingReviewOverride && !('closingReviewRejectedAt' in job && job.closingReviewRejectedAt);
}

/** One lifecycle authority for the stage strip, list, scoreboard and actions. */
export function deriveJobPhase(job: HubJob | null, runtime: { running?: boolean; planning?: boolean } = {}): JobPhase {
  if (!job) return 'draft';
  /* v6.6.1 — planning owns a controller too; it is not worker execution. */
  if (runtime.planning || job.status === 'planning') return 'planning';
  if (runtime.running || job.status === 'running') return 'running';
  /* Owner Stop outranks the preserved blocker. A scheduler pause does not:
     that remains Blocked/Needs review until the owner explicitly stops it. */
  if (job.status === 'done' && job.objectiveDisposition === 'accepted-with-exceptions') return 'complete';
  if (job.ownerStoppedAt) return 'stopped';
  const hold=job.tasks.find(t=>t.holdpoint&&t.status==='todo')?.holdpoint;
  if(hold)return hold.kind;
  if (job.status === 'planned' && job.planStale) return 'awaiting-approval';
  if (job.tasks.some(t => t.status === 'blocked')) return 'blocked';
  if (job.tasks.some(t => t.status === 'review')) return 'needs-review';
  /* Gate G — a failed closing review is REVIEW REQUIRED, not Stopped and never
     Complete: every task settled, and the Lead said the goal was not met. */
  if (closingReviewBlocksCompletion(job) && job.tasks.every(t => t.status === 'done' || t.status === 'todo')) return 'review-required';
  /* v6.6.6.6 Gate H4 — a scheduler "stopped" status only means Stopped while
     work is still OPEN. When every task has settled the job is finished, and
     the status string the scheduler left behind must not read as Paused. */
  if (job.status === 'stopped' && job.tasks.some(t => t.status === 'todo' || t.status === 'doing')) return 'stopped';
  if (job.finalReview?.artifactIds.length) return 'needs-review';
  if (job.tasks.length && job.tasks.every(t => t.status === 'done')) return 'complete';
  if (job.status === 'done' && !job.tasks.length) return 'complete';
  if (job.status === 'planned' && !job.consentAt) return 'awaiting-approval';
  if (!job.goal.trim() || !job.roles.length || job.roles.some(r => !r.model)) return 'draft';
  return 'team';
}

export interface HubPreflightIssue { code: string; message: string; field: 'project' | 'sources' | 'roles' | 'output' | 'checks' | 'dependencies' | 'budget' }

export function effectiveSourceNames(job: HubJob, project: ChatProject | null): string[] {
  if (!project) return [];
  const policy = job.settings.sourcePolicy ?? (job.settings.filesInScope === undefined ? 'selected' : job.settings.filesInScope.length ? 'named-sources' : 'none');
  if (policy === 'none') return [];
  if (policy === 'all-project-sources') return project.files.map(f => f.name);
  if (policy === 'named-sources') return job.settings.namedSources ?? job.settings.filesInScope ?? [];
  const readable = resolveContextFiles(project);
  return job.settings.filesInScope === undefined ? readable.map(f => f.name) : job.settings.filesInScope;
}

export {
  projectFileInventory, defaultProjectScope, dynamicProjectScope, scopeForSelectedFiles, scopeAfterProjectSwitch,
  bindJobToProject, isStandaloneJob, STANDALONE_OPTION_LABEL,
  composerScopeFromState,
} from './hubProjectScope';
import { dynamicProjectScope } from './hubProjectScope';
import { audioContentPart, resolveAudioCompatibility, audioWorkerPreflight, policyForGoal, rosterCapabilityNote, eligibleAudioWorkers, workerRequiresAudioEachRequest } from './audioWorker';
import {
  recoverPlanJson as recoverPlanJsonImpl, validateHubPlan as validateHubPlanImpl,
  planStructuredOutputFor, describePlanFailure, planFailureRetryable, STRICT_JSON_INSTRUCTION,
  type PlanAttemptFailure,
} from './hubPlanContract';
import { computeClaimCoverage, coverageApprovalBlockers, claimBriefForPlanner, describeCoverage } from './hubClaimCoverage';
import { createBuildInputReceipt, buildInputDrift } from './bench/receipts';
import { buildFromPlanComplete, candidatePackageGaps } from './candidatePackage';
import { tablatureShape, validateArtifactShape } from './artifactShapes';
import { sha256Hex } from './sourceCapture';
import { whileOpen } from './launcherPool';

export function taskConsumesAudio(job: Pick<HubJob, 'settings' | 'goal'>, task: Pick<HubTask, 'title' | 'detail' | 'requiresAudio'> | null): boolean {
  return !!job.settings.audioSource && !!task && task.requiresAudio === true;
}

/**
 * Route against the bytes in THIS turn, not the model family's capabilities.
 * Only the invalid text→audio-required case is reassigned automatically. An
 * audio task assigned to a worker that cannot hear still fails closed so LocAI
 * never substitutes the listener behind the owner's back.
 */
export function textWorkerForTask(job: Pick<HubJob, 'roles'>, task: Pick<HubTask, 'roleId'>): HubRole | null {
  const assigned = job.roles.find(r => r.id === task.roleId);
  if (!assigned || !workerRequiresAudioEachRequest(assigned)) return assigned ?? null;
  const workers = job.roles.filter(r => r.kind === 'worker' && !workerRequiresAudioEachRequest(r));
  return workers.find(r => !assigned.canWrite || r.canWrite) ?? workers[0] ?? null;
}

/* ── v6.6.6.4 Gate H — ONE TYPED DELIVERABLE CONTRACT ──────────────────────
   Replaces the tablature-only `artifactFile`. A task declares what it owes;
   verification records four DIFFERENT truths about it, never collapsed:
     produced    — this task wrote the path (its file tools reported it)
     pathExists  — the path resolves in the job's output authority now
     shapeValid  — the registered shape validator passed (artifactShapes.ts)
     accepted    — semantic acceptance (checks / closing review / owner)
   A generic file-producing task needs no new branch here: add a shape to
   artifactShapes.ts and declare it. */
export type ArtifactKind = 'file' | 'interactive-web' | 'code-change';
export interface ExpectedArtifact {
  kind: ArtifactKind; path?: string; shape?: string; required?: boolean;
  /** Where the file is owed: stamped when the plan is made, inherited by every
   *  repair. A file of the right name in a DIFFERENT authority does not count. */
  authority?: HubOutputAuthority;
}
export interface ArtifactStatus {
  produced: boolean; pathExists: boolean; shapeValid?: boolean; accepted?: boolean; detail: string; at: number;
  /** Where the verifier actually found (or looked for) the file. */
  authority?: HubOutputAuthority;
  /** v6.6.6.4 Gate I — REVISION LINEAGE of the one owed deliverable: this
   *  revision's content hash, the hash of the revision it replaced (the most
   *  recent earlier verified revision of the SAME path in this job), and its
   *  ordinal. A correction is provably a new revision of the same file. */
  contentSha256?: string;
  previousSha256?: string;
  revision?: number;
}

/** The task's deliverable contract, including the v6.6.6.3 legacy form. */
export function expectationOf(task: Pick<HubTask, 'expectedArtifact' | 'artifactFile'>): ExpectedArtifact | null {
  if (task.expectedArtifact) return task.expectedArtifact;
  if (task.artifactFile) return { kind: 'file', path: task.artifactFile.path, shape: task.artifactFile.shape, required: true };
  return null;
}

/** v6.6.6.4 Gate H — a scoped task (every repair) may write only its authorized files. */
export function writeScopeRefusal(task: Pick<HubTask, 'writeScope' | 'title'>, target: string): string | null {
  if (!task.writeScope) return null;
  if (task.writeScope.includes(target)) return null;
  return `Refused: “${task.title}” is a scoped repair authorized to write only ${task.writeScope.join(', ') || 'no files'}; ${target} is outside that scope.`;
}

/** Required deliverables that are missing or malformed, as defect sentences. Settled tasks only. */
export function unsatisfiedArtifactExpectations(job: Pick<HubJob, 'tasks'>): string[] {
  /* The obligation belongs to the PATH, not the task that first owed it: a
     scoped repair or a closing-review repair that writes a valid file settles
     it for everyone who owed that file. */
  const owed = new Map<string, { title: string; shape?: string; authority?: HubOutputAuthority; statuses: ArtifactStatus[] }>();
  for (const t of job.tasks) {
    const e = expectationOf(t);
    if (!e || e.kind !== 'file' || !e.path || e.required === false) continue;
    const entry = owed.get(e.path) ?? { title: t.title, shape: e.shape, authority: e.authority, statuses: [] as ArtifactStatus[] };
    if (t.artifactStatus && t.status === 'done') entry.statuses.push(t.artifactStatus);
    else if (t.artifactStatus) entry.statuses.push(t.artifactStatus);
    owed.set(e.path, entry);
  }
  const out: string[] = [];
  for (const [path, o] of owed) {
    /* The LATEST revision decides: an earlier valid revision cannot stand in for a later task that owed a correction and failed to write it. */
    const latestFirst = [...o.statuses].sort((a, b) => b.at - a.at);
    const head = latestFirst[0];
    if (head && head.produced && head.pathExists && head.shapeValid !== false && (!o.authority || !head.authority || head.authority === o.authority)) continue;
    const latest = head;
    if (!latest) out.push(`“${o.title}” owed ${path}${o.shape ? ` (${o.shape})` : ''} and it was never verified.`);
    else if (!latest.pathExists) out.push(`“${o.title}” owed ${path} and it does not exist.`);
    else if (!latest.produced) out.push(`${path} was owed by a later task that did not write it; its revision was never delivered.`);
    else out.push(`“${o.title}”: ${path} ${latest.detail}.`);
  }
  return out;
}

export function taskRequiresArtifactWrite(task: Pick<HubTask, 'title' | 'detail' | 'checks' | 'artifactExpectation' | 'artifactFile' | 'expectedArtifact' | 'listenOnly'> & Partial<Pick<HubTask, 'requiresAudio'>>): boolean {
  /* An explicit structural decision outranks the title heuristic below. */
  if (task.listenOnly) return false;
  /* v6.6.6.5 Gate A — an audio ANALYSIS task never requires writing, even if
     the Lead attached a stray deliverable check to it (planJob moves those). */
  if (isAudioAnalysisTask(task as HubTask) && !task.expectedArtifact && !task.artifactFile) return false;
  return !!task.artifactExpectation || !!expectationOf(task)
    || !!task.checks?.some(c => c.kind === 'artifact' || c.kind === 'project-file' || c.kind === 'code-profile');
  /* v6.6.6.9 WS-A — no "mentions tablature ⇒ owes a file" heuristic in generic
     code: the Tablature benchmark ADAPTER stamps its obligation explicitly. */
}

/* ── v6.6.6.4 Gate F — PLANNER CAPABILITY DISCIPLINE ───────────────────────
   One derivation of what a task NEEDS, one judgment of whether a worker can
   provide it, both read from the exact model contract (hubModelContract). The
   planner may normalize an assignment to an eligible crew member BEFORE
   approval — visibly, as a structured record — and a plan with a task no
   worker can do is not approvable. Nothing is substituted after approval.

   Fitness is three-valued, like the contract:
     proven   — every requirement is supported and permitted;
     unproven — nothing is unsupported, but a requirement is Unknown for this
                exact model (LocAI routes to a proven worker when one exists
                and discloses it; it does not block, because Unknown ≠ No);
     unfit    — a requirement is unsupported or not permitted. Blocks approval. */
export interface TaskRequirements {
  audio: boolean;
  textOnly: boolean;
  write: boolean;
  tools: string[];
  execution?: TaskExecutionRequirements;
  structuredOutput: boolean;
}
export function taskRequirements(task: Pick<HubTask, 'requiresAudio' | 'title' | 'detail' | 'checks' | 'artifactExpectation' | 'artifactFile' | 'expectedArtifact' | 'listenOnly' | 'requiredTools' | 'requiresStructuredOutput'>): TaskRequirements {
  return {
    audio: task.requiresAudio === true,
    textOnly: task.requiresAudio !== true,
    write: taskRequiresArtifactWrite(task),
    tools: [...(task.requiredTools ?? [])],
    structuredOutput: task.requiresStructuredOutput === true,
  };
}
export type WorkerFit = 'proven' | 'unproven' | 'unfit';
export function workerFitness(role: HubRole, req: TaskRequirements): { fit: WorkerFit; reasons: string[] } {
  const unfit: string[] = [];
  const unproven: string[] = [];
  if (role.resource === 'ollama') {
    return { fit: 'unfit', reasons: [`${role.name} is a retired local Scribe and cannot run`] };
  }
  const c = hubModelContract(registryKeyFor(role.provider), role.model);
  if (req.audio && !eligibleAudioWorkers([role]).length) unfit.push(`${role.model} has no proven audio-input route on the Hub`);
  if (req.textOnly && c.audioEveryRequest) unfit.push(`${role.model} requires audio on every request and this task is text-only`);
  if (req.write) {
    if (!role.canWrite) unfit.push(`${role.name} is read-only (May write is off)`);
    if (c.workspaceWrite.value === 'unsupported') unfit.push(`${role.model} cannot write workspace files on the Hub route (${c.workspaceWrite.source})`);
    else if (c.workspaceWrite.value === 'unknown') unproven.push(`${role.model} workspace writing is unproven (${c.workspaceWrite.source})`);
  }
  for (const tool of req.tools) {
    if(req.execution && ['hostedShell','codeInterpreter'].includes(tool))continue;
    if (!c.hostedTools.some(t => t.id === tool)) unfit.push(`${role.model} has no hosted tool "${tool}"`);
    else if (!role.tools[tool as keyof SpeakerTools]) unfit.push(`${role.name} has "${tool}" available but switched off — enable it on the role`);
  }
  if (req.structuredOutput && c.structuredOutput.value !== 'supported') unfit.push(`native structured output is not reachable for ${role.model} on the Hub route (${c.structuredOutput.source})`);
  return unfit.length ? { fit: 'unfit', reasons: unfit } : unproven.length ? { fit: 'unproven', reasons: unproven } : { fit: 'proven', reasons: [] };
}

/** v6.6.6.4 Gate F — one structured record per pre-approval reassignment. */
export interface PlanNormalization {
  taskId: string;
  taskTitle: string;
  requestedRoleId: string;
  requestedModel: string;
  substitutedRoleId: string;
  substitutedModel: string;
  reason: string;
}

export function routeTasksForTurnPayload(job: Pick<HubJob, 'roles'>, tasks: HubTask[]): { tasks: HubTask[]; warnings: string[]; normalizations: PlanNormalization[] } {
  const warnings: string[] = [];
  const normalizations: PlanNormalization[] = [];
  const routed = tasks.map(task => {
    const assigned = job.roles.find(r => r.id === task.roleId);
    if (!assigned) return task;
    const req = taskRequirements(task);
    const mine = workerFitness(assigned, req);
    if (mine.fit === 'proven') return task;
    /* Audio tasks are never silently re-pointed at a different LISTENER: the
       exact audio worker stays owner-controlled. A text-only task, or a writer
       task, may move to an eligible crew member. */
    if (req.audio && mine.fit === 'unfit' && !eligibleAudioWorkers([assigned]).length) return task;
    const candidates = job.roles.filter(r => r.kind === 'worker' && r.id !== assigned.id)
      .map(r => ({ r, f: workerFitness(r, req) }))
      .filter(x => x.f.fit !== 'unfit');
    const best = candidates.find(x => x.f.fit === 'proven') ?? (mine.fit === 'unfit' ? candidates[0] : undefined);
    if (!best) return task;
    const reason = mine.reasons.join('; ');
    warnings.push(`“${task.title}” was moved from ${assigned.name} to ${best.r.name}: ${reason}.`);
    normalizations.push({ taskId: task.id, taskTitle: task.title, requestedRoleId: assigned.id, requestedModel: assigned.model, substitutedRoleId: best.r.id, substitutedModel: best.r.model, reason });
    return { ...task, requestedRoleId: assigned.id, roleId: best.r.id, roleSubstituted: true };
  });
  return { tasks: routed, warnings, normalizations };
}

/** Blocking capability problems. `unproven` is disclosed, never blocking. */
export function assignmentCapabilityProblems(job: Pick<HubJob, 'roles' | 'tasks'>): string[] {
  return job.tasks.flatMap(task => {
    const role = job.roles.find(r => r.id === task.roleId);
    if (!role) return [`${task.title}: assigned role does not exist.`];
    const f = workerFitness(role, taskRequirements(task));
    return f.fit === 'unfit' ? f.reasons.map(r => `${task.title}: ${r}.`) : [];
  });
}

/** Non-blocking disclosures shown before approval: unproven fits and requested parameters the contract will drop. */
export function assignmentCapabilityNotes(job: Pick<HubJob, 'roles' | 'tasks'>): string[] {
  const notes: string[] = [];
  for (const task of job.tasks) {
    const role = job.roles.find(r => r.id === task.roleId);
    if (!role) continue;
    const f = workerFitness(role, taskRequirements(task));
    if (f.fit === 'unproven') notes.push(`${task.title}: ${f.reasons.join('; ')}.`);
  }
  for (const role of job.roles) {
    if (role.resource === 'ollama' || !role.requestedModelConfig) continue;
    for (const d of resolveHubRequest(registryKeyFor(role.provider), role.model, role.requestedModelConfig).dropped) {
      notes.push(`${role.name}: ${d.field} ${JSON.stringify(d.value)} will not be sent — ${d.reason}`);
    }
  }
  return notes;
}

/* ── v6.6.6.5 Gate A — ANALYSIS OBLIGATIONS ≠ DELIVERABLE OBLIGATIONS ────────
   The v6.6.6.4 Tab smoke: a listening task that said "do not write files"
   still matched the title/detail heuristic (it mentioned tablature near a
   verb like write/apply), so it was judged a WRITER, GPT-Audio was judged
   unfit, the task moved to an audio worker that can write, and the designator
   then handed THAT listening task the tablature.md obligation. An audio
   analysis task now never owns a deliverable; only an explicit writer or
   correction task does. */
const WRITE_DISCLAIMER = /\b(?:do not|don['’]t|never|without|no need to)\s+(?:write|writing|create|creating|edit|editing|produce|producing|save|saving|touch)\b[^.\n]{0,48}\b(?:files?|tablature\.md|anything|it)\b|\bwrite no files\b|\bno file (?:writes?|output)\b|\breturn (?:it|them|this|the [\w -]{1,30}) (?:as|in) your reply\b/i;
const ANALYSIS_TITLE = /\b(?:listen|analy[sz]e|analysis|transcri(?:be|ption)|identify|detect|proof-?listen|compare|audit|review|verify|check)\b/i;
const WRITER_TITLE = /\b(?:write|draft|materiali[sz]e|author|create|produce|render|format|apply|patch|revise|correct|edit|update)\b/i;
/** The task text says it writes no files. */
export function taskDisclaimsFileWrites(task: Pick<HubTask, 'title' | 'detail'>): boolean {
  return WRITE_DISCLAIMER.test(`${task.title}\n${task.detail}`);
}
/**
 * An AUDIO ANALYSIS task: consumes the clip and returns evidence; it owes no
 * file. Explicit structure (`listenOnly`) or an explicit write disclaimer wins;
 * otherwise an analysis-shaped TITLE without a writing verb in it.
 */
export function isAudioAnalysisTask(task: Pick<HubTask, 'title' | 'detail' | 'requiresAudio' | 'listenOnly'>): boolean {
  if (task.requiresAudio !== true) return false;
  if (task.listenOnly || taskDisclaimsFileWrites(task)) return true;
  return ANALYSIS_TITLE.test(task.title) && !WRITER_TITLE.test(task.title);
}


/** v6.6.6.5 Gate A — analysis tasks owe evidence, never the deliverable. */
export function separateAnalysisObligations(tasks: HubTask[]): { tasks: HubTask[]; warnings: string[] } {
  const warnings: string[] = [];
  const out = tasks.map(task => {
    if (!isAudioAnalysisTask(task) || task.expectedArtifact) return task;
    const fileChecks = (task.checks ?? []).filter(c => c.kind === 'artifact' || c.kind === 'project-file');
    if (fileChecks.length) warnings.push(`“${task.title}” is audio analysis, so it owes transcription evidence, not a file; its ${fileChecks.map(c => 'path' in c ? c.path : 'file').join(', ')} check belongs to the writer.`);
    return { ...task, listenOnly: true, checks: (task.checks ?? []).filter(c => !(c.kind === 'artifact' || c.kind === 'project-file')), artifactFile: undefined };
  });
  return { tasks: out, warnings };
}

/** v6.6.6.4 Gate I — is this audio task's assigned listener proven to write workspace files? */
export function listenerCanWrite(job: Pick<HubJob, 'roles'>, task: Pick<HubTask, 'roleId'>): boolean {
  const r = job.roles.find(x => x.id === task.roleId);
  return !!r && workerFitness(r, { audio: true, textOnly: false, write: true, tools: [], structuredOutput: false }).fit === 'proven';
}

/** v6.6.6.4 Gate I — the current contents of files an audio task's dependencies wrote. */
export async function upstreamFilesForListener(job: HubJob, deps_: HubTask[]): Promise<string> {
  const names = [...new Set(deps_.flatMap(d => d.producedFiles ?? []))];
  if (!names.length) return '';
  const blocks: string[] = [];
  for (const name of names) {
    const r = await readJobOutputFile(job, name);
    if (r.ok) blocks.push(`### ${name} (current)\n${r.content.slice(0, 12000)}`);
  }
  return blocks.length ? `\n\nCurrent files written by the tasks this depends on (you cannot open files; they are supplied here):\n${blocks.join('\n\n')}` : '';
}


/** Kept for callers of the v6.6.6.3 name; the validator lives in artifactShapes.ts. */
export function tablatureShapeValid(text: string): boolean {
  return tablatureShape(text).passed;
}

/** v6.6.6.6 Gate L — the evidence the closing reviewer must receive. */
export async function closingReviewInputs(job: HubJob): Promise<{ packet: string; fileNames: string[]; deterministicPassed: boolean; artifacts: ReviewArtifact[] }> {
  const project = projectFor(job);
  const files: ExecutionFile[] = job.settings.output === 'project' && project
    ? project.files.map(f => ({ ...f, text: f.text ?? '' }))
    : (await listJobFiles(job.id).catch(() => [])).filter(f => f.role !== 'input').map(f => ({ ...f, text: f.text ?? '' }));
  const byName = new Map(files.map(f => [f.name, f]));
  const records = jobArtifactRecords(job);
  /* v6.6.6.6 Gate L (owner guard) — the reviewer inspects IMMUTABLE bytes of
     the EXACT revision under review: the pinned snapshot, never the current
     workspace (which may have drifted). An unpinned revision is reported as
     unreviewable, not silently replaced by workspace bytes. */
  const artifacts: ReviewArtifact[] = [];
  const unreviewable: string[] = [];
  for (const r of records) {
    const snap = await loadArtifactSnapshot(r.id, r.revision).catch(() => null);
    if (!snap) { unreviewable.push(`${r.id} r${r.revision}: revision bytes are not pinned`); continue; }
    artifacts.push({ id: r.id, revision: r.revision, entry: r.entry, files: snap });
  }
  if (!records.length) {
    /* Plain file deliverables have no snapshot store: their workspace bytes are
       used ONLY when they hash to the revision the producing task recorded. */
    for (const t of job.tasks) {
      const st = t.artifactStatus;
      const path = st?.contentSha256 ? expectationOf(t)?.path : undefined;
      const f = path ? byName.get(path) : undefined;
      if (!st?.contentSha256 || !f) continue;
      if (await sha256Hex(fileBytes(f)) !== st.contentSha256) { unreviewable.push(`${path} r${st.revision ?? 1}: workspace bytes changed since that revision`); continue; }
      const prev = artifacts.find(a => a.id === `file:${path}`);
      if (prev) { if ((st.revision ?? 1) >= prev.revision) { prev.revision = st.revision ?? 1; prev.files = [f]; } }
      else artifacts.push({ id: `file:${path}`, revision: st.revision ?? 1, files: [f] });
    }
  }
  const contracts: ReviewContract[] = job.tasks.filter(t => !t.repairOfTaskId).map(t => ({
    task: t.title,
    checks: (t.checkResults ?? []).map(c => ({ kind: c.kind, target: c.target, passed: c.passed })),
  }));
  const bm = benchmarkForJob(job);
  const creative = !!records.length || !!bm?.files.some(f => f.shape === 'interactive-web' || f.shape === 'svg-seven-beat');
  return {
    packet: closingReviewEvidence({ artifacts, contracts, requiredBehavior: bm?.verification ?? [job.goal], creative, unreviewable }),
    /* Only bytes the reviewer was actually SHOWN count as "existing" for the uninspected rule. */
    fileNames: artifacts.flatMap(a => a.files.map(f => f.name)),
    deterministicPassed: !job.tasks.some(t => !t.repairOfTaskId && t.verification === 'failed'),
    artifacts,
  };
}

export function parseClosingReview(text: string): HubJob['closingReview'] {
  const raw = String(text ?? '').trim();
  try {
    /* v6.8 §4.1 — the closing verdict crosses the same structured boundary. */
    const value = parseStructuredObject(raw, v => 'outcome' in v).value;
    const outcome = value.outcome;
    if (outcome !== 'achieved' && outcome !== 'needs-repair' && outcome !== 'blocked') throw new Error('invalid outcome');
    return {
      outcome,
      summary: typeof value.summary === 'string' ? value.summary : raw,
      /* v6.6.6.6 Gate L — defects may be classified objects {text, class}. */
      defects: Array.isArray(value.defects) ? value.defects.map(x => typeof x === 'string' ? x : (x && typeof x === 'object' && typeof (x as { text?: unknown }).text === 'string') ? (x as { text: string }).text : null).filter((x): x is string => !!x).slice(0, 20) : [],
      checks: Array.isArray(value.checks) ? value.checks.filter((x): x is string => typeof x === 'string').slice(0, 20) : [],
      at: Date.now(),
    };
  } catch {
    return { outcome: 'blocked', summary: raw || 'The Lead returned no structured closing verdict.', defects: ['Closing review was not valid structured JSON.'], checks: [], at: Date.now() };
  }
}

/** Local and free. Nothing reaches a provider when a contradiction exists. */
export function preflightHubJob(job: HubJob, project: ChatProject | null): HubPreflightIssue[] {
  const issues: HubPreflightIssue[] = [];
  if (!project && job.projectId) issues.push({ code: 'project-missing', field: 'project', message: 'The selected Project no longer exists.' });
  if (!project && !job.projectId && job.settings.output === 'project') issues.push({ code: 'write-target-missing', field: 'output', message: 'Project output needs an existing Project, or switch output to job workspace.' });
  if (!job.goal.trim()) issues.push({ code: 'goal-empty', field: 'project', message: 'Describe the objective before planning.' });
  if (!job.roles.length) issues.push({ code: 'roles-empty', field: 'roles', message: 'Add at least one role.' });
  if (job.roles.some(r => !r.model)) issues.push({ code: 'role-model-missing', field: 'roles', message: 'Every role needs an eligible model.' });
  const named = effectiveSourceNames(job, project);
  const missing = named.filter(name => !project?.files.some(f => f.name === name));
  if (missing.length) issues.push({ code: 'source-missing', field: 'sources', message: `Missing source${missing.length === 1 ? '' : 's'}: ${missing.join(', ')}` });
  if (job.settings.output === 'project' && !project) issues.push({ code: 'write-target-missing', field: 'output', message: 'Project output needs an existing Project.' });
  const faults = validateTaskDependencies(job.tasks);
  if (faults.length) issues.push({ code: 'dependency-invalid', field: 'dependencies', message: faults.map(f => f.detail).join('; ') });
  if (spendingAuthority(job).enforcedJobCeilingUsd > 0 && job.totalUsd >= spendingAuthority(job).enforcedJobCeilingUsd) issues.push({ code: 'job-ceiling', field: 'budget', message: 'The Job ceiling has already been reached.' });
  if (job.settings.audioSource) {
    /* §16 — the SAME preflight the worker turn runs before fetch. */
    const audio = job.settings.audioSource;
    const policy = policyForGoal(job.goal);
    for (const task of job.tasks.filter(t => taskConsumesAudio(job, t))) {
      const role = job.roles.find(r => r.id === task.roleId);
      const pre = audioWorkerPreflight({ worker: { provider: role?.provider ?? '', model: role?.model ?? '' }, audio, policy, transport: role?.provider === 'gpt' ? 'chat-completions' : undefined });
      for (const b of pre.blocks) issues.push({ code: b.includes('proven Hub audio catalog') ? 'audio-worker-incompatible' : 'audio-not-materialized', field: b.includes('catalog') ? 'roles' : 'sources', message: `${task.title}: ${b}` });
    }
    if (!job.tasks.length && !audio.materialized) issues.push({ code: 'audio-not-materialized', field: 'sources', message: 'Materialize the selected audio range before Run. The full original will not be substituted.' });
  }
  for (const task of job.tasks.filter(t => !t.requiresAudio)) {
    const role = job.roles.find(r => r.id === task.roleId);
    if (role && workerRequiresAudioEachRequest(role)) {
      const replacement = textWorkerForTask(job, task);
      issues.push({
        code: 'audio-required-model-text-task', field: 'roles',
        message: `${task.title}: ${role.name} requires audio on every request, but this task is text-only. ${replacement && replacement.id !== role.id ? `Assign ${replacement.name} before Run.` : 'Add or assign a text-capable worker before Run.'}`,
      });
    }
  }
  return issues;
}

// ── Presets ──────────────────────────────────────────────────────────────────

export interface RolePreset {
  id: string;
  name: string;
  icon: string;
  kind: RoleKind;
  provider: Speaker;
  /** Optional exact assignment. Empty/absent continues to use the provider default. */
  model?: string;
  recommendedModel?: string;
  recommendationId?: string;
  userOverrode?: boolean;
  /** v6.6.6.6 Gate J — why this model is in this seat (stamped where it is chosen). */
  selectionBasis?: RoleSelectionBasis;
  selectionDetail?: string;
  ceilingUsd: number;
  canWrite: boolean;
  tools: SpeakerTools;
  brief: string;
  builtIn?: boolean;
}

/** v6.8.8.12 s2B (A2): a model he equipped a seat with on Squad. */
export interface SeatChoice { provider: Speaker; model: string }

export interface JobPreset {
  id: string;
  name: string;
  hint: string;
  goal: string;
  /** Role preset names, in lane order. */
  crew: string[];
  /** v6.8.8.12 s2B (A2): the model a seat of this preset takes, by role name; a seat not named here takes the party's. */
  seats?: Record<string, SeatChoice>;
  settings?: Partial<JobSettings>;
  builtIn?: boolean;
  /** v6.6.3 — read-only audit over a staged FIXED COPY of a repository (never live writes). */
  repoAudit?: boolean;
  /** Workflow facts only. They never pin a provider, model, ticket or source snapshot. */
  requirements?: {
    requiresRepository?: boolean;
    requiresBuildPlan?: boolean;
    requiresTicketBundle?: boolean;
    requiresAudio?: boolean;
    qualificationRequired?: boolean;
    artifactKind?: string;
  };
  /** Portable intent; exact roots and job instances never belong in a preset. */
  sourceIntent?: 'self' | 'repository' | 'work-queue' | 'project' | 'standalone';
  /** Visible record of unsafe legacy fields removed by migration. */
  migrationNotes?: string[];
  /** v6.6.6.6 Gate C — this preset launches the named Benchmark (src/data/benchmarks.ts). */
  benchmark?: string;
}

/** v6.6.6.6 Gate C — a benchmark's Hub preset, built ONLY from its canonical definition. */
export function benchmarkPreset(b: BenchmarkDefinition & { launch: NonNullable<BenchmarkDefinition['launch']> }): JobPreset {
  return {
    id: b.launch.presetId, name: b.launch.presetName, hint: b.launch.hint, goal: b.launch.goal,
    crew: [...b.launch.crew], builtIn: true, benchmark: b.id,
    settings: { ...b.launch.settings, ...withReviewPolicy(b.launch.reviewPolicy) },
  };
}

const PORTABLE_PRESET_SETTING_KEYS = [
  'maxParallel', 'reviewGate', 'reviewPolicy', 'failover', 'buildCrew',
  'execution', 'jobCeilingUsd', 'readAll', 'output', 'compactAtEnd', 'sourcePolicy', 'maxRepairs',
] as const satisfies readonly (keyof JobSettings)[];

/** One allowlist for save, load migration and tests. Instance state is dropped. */
export function portablePresetSettings(settings: Partial<JobSettings> | undefined): {
  settings: Partial<JobSettings>; discarded: string[];
} {
  const source = settings ?? {};
  const out: Partial<JobSettings> = {};
  for (const key of PORTABLE_PRESET_SETTING_KEYS) {
    if (source[key] !== undefined) (out as Record<string, unknown>)[key] = source[key];
  }
  /* Project-bound output is portable only as an explicit intent. Repository
     output is the retired live-write contract and becomes the safe job target. */
  if (out.output === 'repo') out.output = 'job';
  const allowed = new Set<string>(PORTABLE_PRESET_SETTING_KEYS);
  return { settings: out, discarded: Object.keys(source).filter(key => !allowed.has(key)).sort() };
}

export function normalizeJobPreset(preset: JobPreset): JobPreset {
  const portable = portablePresetSettings(preset.settings);
  const notes = [...new Set([
    ...(preset.migrationNotes ?? []),
    ...portable.discarded.map(key => `Removed non-portable setting: ${key}`),
    ...(preset.settings?.output === 'repo' ? ['Changed retired live-repository output to job workspace.'] : []),
  ])];
  return { ...preset, settings: portable.settings, ...(notes.length ? { migrationNotes: notes } : { migrationNotes: undefined }) };
}

/* Kimi carries the grunt work until Ollama lands (Ty, 7 Sep 2026): the cheapest
   seat for docs, digests and changelogs. */
export const BUILT_IN_ROLE_PRESETS: RolePreset[] = [
  { id: 'lead', name: 'Lead', icon: '◆', kind: 'lead', provider: 'anthropic', ceilingUsd: 2, canWrite: false, tools: {}, builtIn: true,
    brief: 'You plan and review. Break the goal into small, independently checkable tasks, assign each to the best-suited role, order them by dependency, and at the end review what the crew produced against the goal. You do not write files yourself.' },
  { id: 'implementer', name: 'Implementer', icon: '▣', kind: 'worker', provider: 'gpt', ceilingUsd: 3, canWrite: true, tools: {}, builtIn: true,
    brief: 'You do the work: read the files you need, make the change, and report exactly what you changed and why. Small diffs. Never rewrite a file you could patch.' },
  { id: 'engineer', name: 'Engineer / Architect', icon: '⌂', kind: 'worker', provider: 'anthropic', ceilingUsd: 3, canWrite: true, tools: {}, builtIn: true,
    brief: 'You own the shape of the code: module boundaries, one place for each fact, registries over branches, no silent fallbacks. Before changing anything, read the working implementation nearby. Say what your change touches and what it must not break.' },
  /* v6.8.8.12 s2B (A1, Ty 12-23): was "UI / UX Design", a name that pulled the model into web screens on jobs with none. */
  { id: 'designer', name: 'Designer', icon: '◐', kind: 'worker', provider: 'gpt', ceilingUsd: 2, canWrite: true, tools: {}, builtIn: true,
    brief: 'You design whatever the job makes: a picture or a page, a document or a deck, a sound or a story, a system or a screen. Start from who it is for and what it must do, then settle structure, hierarchy, words, look and states. Propose the smallest change that makes it clearer, then make it in the patterns already there. When the job has a user interface, that is one of your crafts: layout, copy, motion, accessibility, design tokens and never colour literals, every control labelled, every paid action saying so. When it has none, do not invent one.' },
  { id: 'qa', name: 'V&V / QA', icon: '☑', kind: 'worker', provider: 'gemini', ceilingUsd: 1.5, canWrite: false, tools: {}, builtIn: true,
    brief: 'You verify and validate. For each change: what is the observable pass condition, what would fail it, what else could it break. Write smoke tests a non-coder can run and fail closed. Report defects with file, line and mechanism. Preflight the observability and property types of each acceptance criterion before approval. After build categorize each finding as ARTIFACT_DEFECT, TEST_CONTRACT_DEFECT, ENVIRONMENT_LIMIT, UNVERIFIED or PASS with source/receipt links and artifact revision/hash. Model advice cannot supersede deterministic checks. Do not change requirements or approve your findings. You do not write product files.' },
  { id: 'reviewer', name: 'Reviewer', icon: '◎', kind: 'worker', provider: 'gemini', ceilingUsd: 1, canWrite: false, tools: {}, builtIn: true,
    brief: 'You check. Read what another role produced and try to find what is wrong, missing, or risky. Be specific: file, line, why. You do not write files.' },
  { id: 'researcher', name: 'Researcher', icon: '◉', kind: 'worker', provider: 'xai', ceilingUsd: 1, canWrite: false, tools: { webSearch: true }, builtIn: true,
    brief: 'You find things out. Look in the job\'s own files, the documentation and the web for what the job needs to know, and read the source itself, not a summary of it. Give each finding with where it is from (the page or file, and its date), say how sure you are, and name what you looked for and did not find. Prefer the primary source; when two disagree, show both. You report; you do not write files or decide.' },
  { id: 'scribe', name: 'Scribe', icon: '✎', kind: 'worker', provider: 'kimi', ceilingUsd: 1, canWrite: true, tools: {}, builtIn: true,
    brief: 'You document: changelogs, digests, summaries, handoffs, notes for the record. Plain language, no padding. Write to the files you are told to; append rather than replace.' },
];

export const BUILT_IN_JOB_PRESETS: JobPreset[] = [
  /* v6.8.8.5 session 2 (Gate B, B4): "Build LocAI from Plan" (selfbuild-locai) and "Repair Ticket Backlog"
     (repair-ticket-backlog) are retired onto the one path: a repository job from the one box, a ticket or New models
     (hubCommands.start). A draft saved under either name still loads; it no longer matches a preset. */
  { id: 'debug', name: 'Debug this', hint: 'Give the crew a symptom; the Lead plans the hunt.', crew: ['Lead', 'Engineer / Architect', 'Implementer', 'V&V / QA', 'Scribe'], builtIn: true,
    goal: 'Symptom: (describe it). Reproduce from the code, isolate the mechanism, propose the smallest root-cause fix as a patch, have V&V write the failing-then-passing smoke test, and have the Scribe write the changelog entry.' },
  { id: 'buildplan', name: 'Build plan', hint: 'From a roadmap or audit to a gated plan for the next version.', crew: ['Lead', 'Engineer / Architect', 'Designer', 'V&V / QA', 'Scribe'], builtIn: true,
    goal: 'From the roadmap, audit and handoff files in this project, produce a build plan for the next version: numbered gates in dependency order, each with scope, files touched, risk, and a fail-closed smoke test. The Scribe writes it to BUILD_PLAN.md.' },
  /* v6.6.6.5 Gate E — consumes a Model Qualification Packet (seeded by Learn &
     Integrate). Produces a SOURCE-CITED exact contract; nothing is guessed. */
  { id: 'model-integration', name: 'Model Integration', hint: 'Qualify a newly discovered model from official sources. Verified facts only; Unknown stays Unknown.', crew: ['Lead', 'Engineer / Architect', 'V&V / QA'], builtIn: true,
    settings: { maxParallel: 1, jobCeilingUsd: 1, output: 'job', ...withReviewPolicy('final-output'), sourcePolicy: 'none', maxRepairs: 1 },
    goal: 'Qualify the model in the MODEL QUALIFICATION PACKET below. Research ONLY its Unknown fields from the provider\'s official documentation and cite the URL for every fact. Write exact-contract.json in this job\'s workspace where the existing canonical ExactModelContract schema applies; otherwise write a provider-appropriate mapping with explicit schema gaps and Unknowns and integration-notes.md listing the census/contract, pricing, tools/params, eligibility, telemetry, tests and release-note changes to make. Never infer from the model family; anything unconfirmed goes in unknowns with the reason. To apply the result to LocAI itself, run it as a Self-Build.' },
  /* v6.6.6.6 Gate C — first-class Benchmarks. Generated from the canonical
     contract in src/data/benchmarks.ts; no benchmark fact lives here. Planned
     benchmarks (Real Website, Chess vs Grok) generate nothing: not runnable. */
  ...launchableBenchmarks().map(benchmarkPreset),
  /* v6.1.2 — WHAT TY ACTUALLY ASKED FOR WHEN HE SAID "DON'T DUMP THEM".
     Reconcile could only archive the digests written before whole-file reads
     worked, and archiving is not what he wanted: each of those cost a turn of
     real money, and the parts that were right are still right. What he wanted
     was the valid parts merged into one current file — which needs judgement
     against the source, which is a model's job, not a heuristic's. It is
     cheap because the work is reading and rewriting, not reasoning: the Scribe
     seat does it. The archived originals are never touched, so a bad merge
     costs one run and nothing else. */
];

/* v6.8.8.12 s2B (A1): a seat's older name still finds it: in a saved job preset's crew, a draft, or a job made before the change.
   Jobs keep the name they ran under. */
const RENAMED_ROLES: Readonly<Record<string, string>> = { 'UI / UX Design': 'Designer' };
export const currentRoleName = (name: string): string => RENAMED_ROLES[name] ?? name;
export const rolePresetNamed = (roles: readonly RolePreset[], name: string): RolePreset | undefined => roles.find(r => r.name === name) ?? roles.find(r => r.name === currentRoleName(name));
/** A role with the model he chose for its seat. A Researcher keeps its web search where the model has one. */
export function withSeat(r: RolePreset, c: SeatChoice): RolePreset {
  const tools = r.id === 'researcher' ? (toolsFor(registryKeyFor(c.provider), c.model).some(t => t.id === 'webSearch') ? { webSearch: true } : {}) : c.provider === r.provider ? r.tools : {};
  return { ...r, provider: c.provider, model: c.model, tools, selectionBasis: 'owner-selection', selectionDetail: 'You equipped this seat on Squad.' };
}
/** The roles a crew's names stand for, each with the model this job preset gives its seat (else the party's). */
export function crewPresets(names: readonly string[], roles: readonly RolePreset[], preset?: Pick<JobPreset, 'seats'> | null): RolePreset[] {
  return names.flatMap(n => { const r = rolePresetNamed(roles, n), c = r && (preset?.seats?.[r.name] ?? preset?.seats?.[n]); return r ? [c ? withSeat(r, c) : r] : []; });
}

const PRESETS_KEY = 'hub:presets';
/** What he changed about a built-in job preset's crew. */
export interface PresetCrew { crew: string[]; seats?: Record<string, SeatChoice> }
interface PresetStore { roles: RolePreset[]; jobs: JobPreset[]; /** the models he equipped the built-in seats with, by role id */ seats: Record<string, SeatChoice>; presetCrews: Record<string, PresetCrew> }
const builtInRoles = (seats: PresetStore['seats']) => BUILT_IN_ROLE_PRESETS.map(r => (seats[r.id] ? withSeat(r, seats[r.id]) : r));
const builtInJobs = (crews: PresetStore['presetCrews']) => BUILT_IN_JOB_PRESETS.map(j => (crews[j.id] ? { ...j, ...crews[j.id] } : j));
let presets: PresetStore = { roles: [...BUILT_IN_ROLE_PRESETS], jobs: [...BUILT_IN_JOB_PRESETS], seats: {}, presetCrews: {} };
const isSeat = (c: unknown): c is SeatChoice => !!c && typeof c === 'object' && typeof (c as SeatChoice).model === 'string' && !!(c as SeatChoice).model && (c as SeatChoice).provider in SPEAKER_LABEL;
const keepSeats = (o: unknown): Record<string, SeatChoice> => Object.fromEntries(Object.entries(o && typeof o === 'object' ? o as Record<string, unknown> : {}).filter((e): e is [string, SeatChoice] => isSeat(e[1])));
let presetsLoaded = false;
const presetListeners = new Set<() => void>();
function emitPresets() { for (const fn of [...presetListeners]) { try { fn(); } catch { /* keep going */ } } }
export function ensurePresetsLoaded(): Promise<void> {
  if (presetsLoaded) return Promise.resolve();
  return (async () => {
    try {
      const raw = await idbGet(PRESETS_KEY);
      if (typeof raw === 'string' && raw) {
        const saved = JSON.parse(raw) as { roles?: RolePreset[]; jobs?: JobPreset[]; seats?: unknown; presetCrews?: Record<string, PresetCrew> };
        /* s2B (A1): his own role that already bore a new built-in's name keeps its brief under "… (yours)", and his job presets
           go on meaning that one. A preset written before says so by having no `seats` field in the store. */
        const taken = new Set(BUILT_IN_ROLE_PRESETS.map(r => r.name)), own = (saved.roles ?? []).filter(r => !r.builtIn), clash = new Set(saved.seats === undefined ? own.filter(r => taken.has(r.name)).map(r => r.name) : []);
        const named = (n: string) => (clash.has(n) ? `${n} (yours)` : currentRoleName(n));
        const seats = keepSeats(saved.seats), presetCrews = Object.fromEntries(Object.entries(saved.presetCrews ?? {}).filter(([, c]) => Array.isArray(c?.crew)).map(([id, c]) => [id, { crew: c.crew.map(currentRoleName), seats: keepSeats(c.seats) }]));
        // Built-ins always come from code (a build may update them); user copies persist.
        presets = {
          roles: [...builtInRoles(seats), ...own.map(r => ({ ...r, name: clash.has(r.name) ? named(r.name) : r.name }))],
          jobs: [...builtInJobs(presetCrews), ...(saved.jobs ?? []).filter(j => !j.builtIn).map(j => normalizeJobPreset({ ...j, crew: j.crew.map(named) }))],
          seats, presetCrews,
        };
      }
    } catch { /* keep defaults */ }
    presetsLoaded = true; emitPresets();
  })();
}
function persistPresets() {
  void idbPut(PRESETS_KEY, JSON.stringify({ roles: presets.roles.filter(r => !r.builtIn), jobs: presets.jobs.filter(j => !j.builtIn), seats: presets.seats, presetCrews: presets.presetCrews }))
    .catch(e => console.warn('[hub] presets save failed', e));
}
export function getPresets(): PresetStore { return presets; }
export function subscribePresets(fn: () => void): () => void { presetListeners.add(fn); return () => { presetListeners.delete(fn); }; }
export function usePresets(): PresetStore { return useSyncExternalStore(subscribePresets, getPresets, getPresets); }
export function saveRolePreset(p: Omit<RolePreset, 'id' | 'builtIn'> & { id?: string }): void {
  const id = p.id && !presets.roles.find(r => r.id === p.id)?.builtIn ? p.id : `rp_${Date.now().toString(36)}`;
  presets = { ...presets, roles: [...presets.roles.filter(r => r.id !== id), { ...p, id, builtIn: false }] };
  emitPresets(); persistPresets();
}
/** v6.8.8.12 s2B (A2): equip a seat with a model, everywhere it is seated from now on; null: the seat's own default again. */
export function equipSeat(roleId: string, choice: SeatChoice | null): void {
  const role = presets.roles.find(r => r.id === roleId);
  if (!role || (choice && !isSeat(choice))) return;
  if (!role.builtIn) { presets = { ...presets, roles: presets.roles.map(r => (r.id === roleId ? choice ? withSeat(r, choice) : { ...r, model: undefined, selectionBasis: undefined, selectionDetail: undefined } : r)) }; emitPresets(); persistPresets(); return; }
  const seats = { ...presets.seats };
  if (choice) seats[roleId] = choice; else delete seats[roleId];
  presets = { ...presets, seats, roles: [...builtInRoles(seats), ...presets.roles.filter(r => !r.builtIn)] };
  emitPresets(); persistPresets();
}
/** v6.8.8.12 s2B (A2): a job preset's crew and the model of each seat; null: a built-in's own crew again. */
export function savePresetCrew(presetId: string, crew: PresetCrew | null): void {
  const job = presets.jobs.find(j => j.id === presetId);
  if (!job) return;
  const next = crew && { crew: [...new Set(crew.crew)], seats: Object.fromEntries(Object.entries(keepSeats(crew.seats)).filter(([name]) => crew.crew.includes(name))) };
  if (!job.builtIn) { presets = { ...presets, jobs: presets.jobs.map(j => (j.id === presetId && next ? { ...j, ...next } : j)) }; emitPresets(); persistPresets(); return; }
  const presetCrews = { ...presets.presetCrews };
  if (next) presetCrews[presetId] = next; else delete presetCrews[presetId];
  presets = { ...presets, presetCrews, jobs: [...builtInJobs(presetCrews), ...presets.jobs.filter(j => !j.builtIn)] };
  emitPresets(); persistPresets();
}
export function deleteRolePreset(id: string): void {
  if (presets.roles.find(r => r.id === id)?.builtIn) return;
  presets = { ...presets, roles: presets.roles.filter(r => r.id !== id) }; emitPresets(); persistPresets();
}
export function saveJobPreset(p: Omit<JobPreset, 'id' | 'builtIn'> & { id?: string }): void {
  const id = p.id && !presets.jobs.find(j => j.id === p.id)?.builtIn ? p.id : `jp_${Date.now().toString(36)}`;
  const safe = normalizeJobPreset({ ...p, id, builtIn: false });
  presets = { ...presets, jobs: [...presets.jobs.filter(j => j.id !== id), safe] };
  emitPresets(); persistPresets();
}
export function deleteJobPreset(id: string): void {
  if (presets.jobs.find(j => j.id === id)?.builtIn) return;
  presets = { ...presets, jobs: presets.jobs.filter(j => j.id !== id) }; emitPresets(); persistPresets();
}

export function roleFromPreset(p: RolePreset, model = ''): HubRole {
  return {
    id: `r_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
    name: p.name, icon: p.icon, kind: p.kind, provider: p.provider, model: p.model || model,
    ceilingUsd: p.ceilingUsd, canWrite: p.canWrite, tools: { ...p.tools }, brief: p.brief, preset: p.name,
    recommendedModel: p.recommendedModel,
    recommendationId: p.recommendationId,
    userOverrode: p.userOverrode,
    /* v6.6.6.6 Gate J — a preset that names a model SEEDS it; an empty preset
       seat filled by `model` (a catalog default) is a no-evidence default. A
       preset that carries its own stamped basis (e.g. from Decisioning) keeps it. */
    selectionBasis: p.selectionBasis ?? (p.model ? 'preset-seed' : model ? 'no-evidence-default' : undefined),
    selectionDetail: p.selectionDetail,
  };
}

export function newJob(name: string, projectId: string, goal: string, settings?: Partial<JobSettings>): HubJob {
  const now = Date.now();
  return {
    id: `job_${now.toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
    name: name.trim() || 'Untitled job', projectId, goal, roles: [], tasks: [],
    status: 'draft', settings: {
      ...DEFAULT_SETTINGS, ...(settings ?? {}),
      /* v6.8.2.1 — Full Send is NEVER inherited (presets, follow-ups, workplans, clones). Arm it on the new job itself. */
      fullSend: undefined, fullSendAlertedAtUsd: undefined,
      ...withReviewPolicy(explicitReviewPolicy(settings) ?? reviewPolicyOf(DEFAULT_SETTINGS)),
      sourcePolicy: settings?.sourcePolicy ?? ((settings?.filesInScope?.length ?? 0) > 0 ? 'named-sources' : 'none'),
      namedSources: settings?.namedSources ?? settings?.filesInScope ?? [],
      /* §13 — a caller supplying only the legacy `failover` (presets, seeds,
         older tests) is normalised into the preference authority HERE, not left
         to be overridden by DEFAULT_SETTINGS' own `buildCrew`. Same trap as the
         load path, same fix. */
      ...normalizeBuildCrew(settings ?? {}),
    },
    spendByRole: {}, totalUsd: 0, estimate: { plan: 0, job: 0 }, log: [], createdAt: now, updatedAt: now,
  };
}

/**
 * v6.6.4.2 P0 — the ONE way Mission Control starts a persistent draft.
 *
 * `newJob` applies DEFAULT_SETTINGS, whose source policy is `none`. That is
 * correct for a job with no Project, and it is indistinguishable from the
 * owner having pressed `none` — so a draft created through plain `newJob`
 * against a real Project was born deaf to that Project's files and the
 * composer had no honest way to recover. The draft is bound HERE, at birth.
 *
 * The binding is DYNAMIC, not a snapshot: the draft stores the
 * `all-project-sources` policy and no file names, so a file added to the
 * Project after the draft exists is in scope, and a file removed from it is
 * not. The owner freezes that into a named subset by ticking chips, and
 * answers it with `none`; both are then preserved verbatim.
 */
export function newJobForProject(
  name: string,
  project: { id: string } | null | undefined,
  goal = '',
  settings?: Partial<JobSettings>,
): HubJob {
  const bound = project ? dynamicProjectScope() : { filesInScope: [], namedSources: [], sourcePolicy: 'none' as const };
  const job = newJob(name, project?.id ?? '', goal, { ...bound, ...(settings ?? {}) });
  /* §A10 — a job is born knowing which kind of workspace it is. Standalone is a
     state, not the absence of a Project id. */
  job.workspaceKind = project ? 'project' : 'standalone';
  if (!project && job.settings.output === 'project') job.settings.output = 'job';
  return job;
}

// ── Job store ────────────────────────────────────────────────────────────────

let jobs: HubJob[] = [];
let loaded = false;
let loading: Promise<void> | null = null;
const listeners = new Set<() => void>();
function emit() { for (const fn of [...listeners]) { try { fn(); } catch { /* keep going */ } } }
/* v6.8.4.1 R3 — this projection runs only for the Hub jobs whose own wallets changed. It used to run over every job
   (plus a linear ledger scan per request) on ANY wallet change app-wide, so a TAI Gemini Live start/stop — whose
   `tai-live:*` wallet Hub never reads — blocked the main thread for seconds in proportion to Hub history. */
subscribeBudgets(changedIds=>{if(!loaded)return;
 const hubIds=changedIds.filter(id=>id.startsWith('hub:'));
 if(!hubIds.length)return;
 projectJobEconomics(job=>hubIds.some(id=>id.startsWith(`hub:${job.id}:`)));
});
const projectedWalletVersions = new WeakMap<HubJob, number>();
/** Project durable wallet evidence onto the selected jobs (all jobs once after load; afterwards only changed ones). */
function projectJobEconomics(touched:(job:HubJob)=>boolean):void {
 if(!jobs.some(touched))return;
 let ledgerIndex:Map<string,ReturnType<typeof getLedger>[number]>|null=null;
 const ledgerRow=(economicRequestId:string)=>{
  if(!ledgerIndex){ledgerIndex=new Map();for(const row of getLedger())if(row.economicRequestId)ledgerIndex.set(row.economicRequestId,row);}
  return ledgerIndex.get(economicRequestId);
 };
 let anyChanged=false;
 const nextJobs=jobs.map(job=>{
 if(!touched(job))return job;
 const ref={id:`hub:${job.id}:job`,ceilingUsd:spendingAuthority(job).enforcedJobCeilingUsd,committedUsd:job.totalUsd};
 const economy=budgetSnapshot(ref);
 if(projectedWalletVersions.get(job)===economy.version)return job;
 if(!economy.requests.length){projectedWalletVersions.set(job,economy.version);return job;}
 for(const request of economy.requests.filter(r=>r.jobId===job.id&&['settled','unresolved'].includes(r.state)&&r.stage!=='migration')){
  const existing=ledgerRow(request.id);
  void projectLedgerReceipt({...existing,...billingReceiptFields(request.usage),economicRequestId:request.id,at:existing?.at??request.createdAt,space:'hub',taskClass:request.taskClass,...(request.operation?{operation:request.operation,parentOperation:request.parentOperation,operationReason:request.operationReason}:{}),provider:request.provider==='openai'?'gpt':request.provider,model:request.model,usd:request.knownUsd,jobId:job.id,projectId:job.projectId,roleId:request.executionRoleId,executionRoleId:request.executionRoleId,logicalRoleId:request.logicalRoleId,taskId:request.taskId,attemptId:request.attemptId,environmentId:request.environmentId,
   spendClassification:request.state==='unresolved'?'unknown':request.confidence==='actual'?'measured':'derived',pricingBasis:request.state==='unresolved'?'unknown':'tokens',billing:{...existing?.billing,...request.usage?.billing,knownSubtotalUsd:request.knownUsd,pricingConfidence:request.state==='unresolved'?'unknown':request.confidence==='actual'?'actual':'derived',reconciliationStatus:request.state==='unresolved'?'partial':request.confidence==='actual'?'provider-actual':'derived',providerActualPending:request.state==='unresolved'},note:existing?.note??(request.operation?HUB_OPERATION_NOTE[request.operation]:undefined)??`Durable ${request.state} request evidence; ${request.receiptSource??request.exposure?.basis??request.stage}`}).catch(()=>{/* Projection is diagnostic; never changes wallet authority. */});
 }
 projectBuildLedgerEconomics(job.id,economy.settledKnownUsd,job.tasks.filter(t=>economy.requests.some(r=>r.taskId===t.id)).map(t=>({taskId:t.id,knownUsd:scopedEconomicKnown(ref,{taskId:t.id}),byAttempt:economy.requests.filter(r=>r.taskId===t.id&&r.attemptId).reduce<Record<string,number>>((sum,r)=>{sum[r.attemptId!]=(sum[r.attemptId!]??0)+r.knownUsd;return sum;},{})})));
 const spendByRole=Object.fromEntries(job.roles.map(r=>[r.id,scopedEconomicKnown(ref,{executionRoleId:r.id})]));
 const tasks=job.tasks.map(t=>{const spendUsd=scopedEconomicKnown(ref,{taskId:t.id});return t.spendUsd===spendUsd?t:{...t,spendUsd};});
 const changed=job.totalUsd!==economy.settledKnownUsd || Object.keys(job.spendByRole).length!==Object.keys(spendByRole).length || Object.entries(spendByRole).some(([id,usd])=>job.spendByRole[id]!==usd) || tasks.some((t,i)=>t!==job.tasks[i]);
 const next=changed?{...job,totalUsd:economy.settledKnownUsd,spendByRole,tasks}:job;
 projectedWalletVersions.set(next,economy.version);anyChanged ||= changed;return next;
 });
 if(anyChanged){jobs=nextJobs;emit();persist();}
}
let saveTimer: number | null = null;
function persist() {
  if (saveTimer !== null) window.clearTimeout(saveTimer);
  saveTimer = window.setTimeout(hubSaveJobsAfterChange, 250);
}
/* v6.8.8 Gate S — the debounced save, NAMED (part 1: Chrome's Long Animation Frame entries named only "user-callback in
   hub.ts" for the 2.2-4.5 s freezes in Ty's hub-tai receipt on f99e2e5b). Part 2: it no longer serialises every stored
   job into one block. hubJobStore.ts writes one record per job, and only the jobs that changed since the last save, in
   one transaction with the index and any deletes. hubSaveStats.ts measures each save (stage hub-save). */
function hubSaveJobsAfterChange(): void {
  saveTimer = null;
  void saveStoredJobs(() => jobs).catch(e => console.warn('[hub] save failed', e));
}
/** v6.6.6.9 reissue A3 — write NOW (awaited). Used before any risky step so a renderer crash cannot lose finished paid work.
 *  v6.8.8 Gate S: the save runs behind any save already in flight and writes every job changed since the last write
 *  that landed, so when this resolves the jobs as they are now are stored. */
export async function flushJobs(): Promise<void> {
  if (saveTimer !== null) { window.clearTimeout(saveTimer); saveTimer = null; }
  await flushBudgetWrites();
  await flushLedgerProjections().catch(()=>{/* Reporting failure is visible to Ledger, not a new spend gate. */});
  await flushJobStopWrites();
  /* Fail-soft, as idbPut was: a failed write is logged, never thrown into the step that asked for it (and the jobs stay
     marked unwritten, so the next save writes them). */
  await saveStoredJobs(() => jobs).catch(e => console.warn('[hub] save failed', e));
}
/* v6.8.8 Gate S — load normalises a few fields (below). A job it changed is written at the next save, as the whole-block
   save used to; a job it did not change is not rewritten. Settings are compared with their keys in sorted order. */
const sortedJson = (v: unknown) => JSON.stringify(v ?? null, (_k, x) => x && typeof x === 'object' && !Array.isArray(x) ? Object.fromEntries(Object.keys(x).sort().map(k => [k, (x as Record<string, unknown>)[k]])) : x);
function sameAfterLoad(raw: HubJob, j: HubJob): boolean {
  return raw.status === j.status && !!raw.estimate && Array.isArray(raw.tasks) && raw.tasks.length === j.tasks.length && raw.tasks.every((t, i) => t === j.tasks[i]) && sortedJson(raw.settings) === sortedJson(j.settings);
}
/**
 * v6.8.8.5 session 3 (Gate 0.1) — a task whose seat's last report ends with a "REMAINING:" line is not finished. Before
 * this build such a turn was judged done when the seat stopped one call short of its budget, as it is told to
 * (job_mx7mlc44_6mv6: two writer tasks "done" with five and six items remaining, and the unfinished change pushed). A job
 * saved in that state, approved and not finished, has those tasks reopened as the rule reads them: held, with the report
 * as the notes the next turn continues from, and no output to replay (so the unfinished change is not checked again as if
 * it were done). Nothing runs until the owner presses Continue.
 */
export function reopenReportedRemaining(job: Pick<HubJob, 'status' | 'consentAt' | 'finalReview'>, tasks: HubTask[]): HubTask[] {
  if (!job.consentAt || job.status === 'done' || job.finalReview) return tasks;
  return tasks.map(t => {
    if ((t.status !== 'done' && t.status !== 'todo') || t.turnCarry || t.acceptedAsWritten || !t.roleId || !reportsRemaining(String(t.result ?? ''))) return t;
    return {
      ...t, status: 'todo' as const, activity: undefined, outputCheckpoint: undefined,
      turnCarry: { turns: Math.max(1, t.turnsUsed ?? 1), why: 'remaining' as const, notes: [String(t.result).trim()], calls: [], results: '' },
      holdpoint: { kind: 'paused-safely' as const, reason: 'Its last report ended with REMAINING: the task is not finished; it continues from that report', at: Date.now() },
    };
  });
}
/** Test hook: drop the in-memory projection so the next ensureJobsLoaded() rehydrates from durable storage (an app reload). */
export function __reloadJobsForTests(): Promise<void> { loaded = false; loading = null as never; jobs = []; resetJobStoreForTests(); return ensureJobsLoaded(); }
export function ensureJobsLoaded(): Promise<void> {
  if (loaded) return Promise.resolve();
  if (loading) return loading;
  loading = (async () => {
    const metricsEpoch=beginHubStartupMetrics();const readDone=hubStartupSample('jobReadDecode');
    try {
      /* v6.8.8 Gate S: one record per job, read in one transaction (hubJobStore.ts); the old single block is moved once. */
      const stored = await loadStoredJobs();
      const d0 = performance.now(), raw = stored.jobs as HubJob[];
      jobs = raw.map(j => ({
        ...j,
        settings: {
          ...DEFAULT_SETTINGS, ...(j.settings ?? {}),
          /* v6.6.1 — legacy reviewGate true → every-task, false/absent → off. */
          ...withReviewPolicy(explicitReviewPolicy(j.settings) ?? 'off'),
          sourcePolicy: j.settings?.sourcePolicy ?? (j.settings?.filesInScope === undefined ? 'selected' : j.settings.filesInScope.length ? 'named-sources' : 'none'),
          namedSources: j.settings?.namedSources ?? j.settings?.filesInScope,
          /* ── v6.6.6.1 §13 — NORMALIZE, ONCE, INTO THE NEW AUTHORITY ──────────
             ⚠️ This must read the RAW stored settings, not the merged object
             above it: `DEFAULT_SETTINGS` already carries a `buildCrew`, so a
             legacy job merged naively would receive the shipped defaults and
             its `failover: 'auto-same-or-cheaper'` would be silently lost.
             `buildCrewOf` on the raw legacy record derives the preference from
             `failover` exactly once; after this load `buildCrew` is stored and
             `failover` is a derived projection, never a second source of truth. */
          ...normalizeBuildCrew(j.settings ?? {}),
        },
        estimate: j.estimate ?? { plan: 0, job: 0 },
        status: j.status === 'running' || j.status === 'planning' ? 'stopped' : j.status,
        /* v6.8.8.5 session 3 (Gate 0.3): a task that was running when the page closed is held with the reason, so the job
           offers Continue in words (hubStops) instead of nothing, or "Plan". */
        tasks: reopenReportedRemaining(j, (j.tasks ?? []).map(t => t.status === 'doing' ? { ...t, status: 'todo', activity: undefined, ...(j.consentAt && !t.holdpoint ? { holdpoint: { kind: 'paused-safely' as const, reason: 'LocAI was closed or reloaded while this task ran', at: Date.now() } } : {}) } : t)),
      }));
      rememberLoaded(jobs, i => sameAfterLoad(raw[i], jobs[i]));
      noteHubLoad({ format: stored.format, jobs: jobs.length, chars: stored.chars, readMs: stored.readMs, decodeMs: stored.parseMs + performance.now() - d0 });
    } catch { jobs = []; }
    readDone();const refsDone=hubStartupSample('walletReferences');
    // Sequential bounded waves reduce cold-entry transaction overhead without parallelizing authority.
    // loaded remains false until every wallet is hydrated; no wallet is advertised safe early.
    const hydrationRefs=jobs.flatMap(job=>[{id:`hub:${job.id}:job`,ceilingUsd:spendingAuthority(job).enforcedJobCeilingUsd,committedUsd:job.totalUsd,allowUnknownPricing:spendingAuthority(job).generalUnknownApproved,legacyTaskUsd:Object.fromEntries(job.tasks.map(t=>[t.id,t.spendUsd])),legacyRoleUsd:job.spendByRole,legacyUnresolved:(job.spendEvidence??historicalSpendEvidence(job)).job.unresolved>0},...job.roles.filter(r=>r.ceilingUsd>0).map(r=>({id:`hub:${job.id}:role:${r.id}`,ceilingUsd:r.ceilingUsd,committedUsd:job.spendByRole[r.id]??0,allowUnknownPricing:spendingAuthority(job).generalUnknownApproved}))]);
    refsDone();const hydrationDone=hubStartupSample('walletHydration');
    for(let i=0;i<hydrationRefs.length;i+=32)await hydrateBudgets(hydrationRefs.slice(i,i+32));
    hydrationDone();const publicationDone=hubStartupSample('readyPublication');
    loaded = true; emit();publicationDone();
    /* Hydration above precedes `loaded`, so it never projected. Previously the first unrelated wallet change anywhere
       did this implicitly; now it is explicit and happens exactly once. */
    const projectionDone=hubStartupSample('economicProjection');projectJobEconomics(() => true);projectionDone();
    const flushDone=hubStartupSample('ledgerFlush');void flushLedgerProjections().finally(()=>{flushDone();finishHubStartupMetrics(metricsEpoch);});
  })();
  return loading;
}
export function getJobs(): HubJob[] { return jobs; }
/** v6.8.8.12 s3 (0.1): whether the saved jobs have been read yet (they are read when something first asks for them). */
export const jobsReady = (): boolean => loaded;
export function subscribeJobs(fn: () => void): () => void { listeners.add(fn); return () => { listeners.delete(fn); }; }
export function setJobs(next: HubJob[] | ((prev: HubJob[]) => HubJob[])): void {
  if (!loaded) return;
  jobs = typeof next === 'function' ? next(jobs) : next;
  emit(); persist();
}
/**
 * v6.6.3 §2.3 — SETTLED HISTORY IS READ-ONLY AT THE MUTATION AUTHORITY.
 * A job that ran and is complete (not awaiting an owner artifact decision) or
 * archived may only gain evidence: events, log lines, recovery notes, late
 * spend, and its archive flag. Team, models, ceilings, tools, tasks, settings
 * and sources cannot change. Future work happens through Create revision or
 * Chain a job, which create NEW jobs.
 */
export function isHistoricalJob(job: HubJob): boolean {
  if (!jobHasExecuted(job)) return false;
  if (job.archivedAt) return true;
  return job.status === 'done' && !job.finalReview?.artifactIds.length;
}
/* v6.8.7.5 Gate 1 — `thread` is additive like `log`: the owner may still ask a member "why did you do it that way?" after the job settles. */
const HISTORY_WRITABLE = new Set<keyof HubJob>(['archivedAt', 'events', 'log', 'recoveryLog', 'totalUsd', 'spendByRole', 'spendEvidence', 'updatedAt', 'thread', 'planBudget',
  /* v6.8.7.5 Gate 7 — a ticket job's record of what happened after the run ended: the diff summary and the draft pull request. It changes no task, evidence or spend. */
  'build',
  /* v6.8.7.5 Gate 9 — "Save how this was done" happens after you accept: the draft and whether you kept it. It changes no task, evidence or spend. */
  'procedure']);
let historyRefusals = 0;
/** How many history mutations were refused this session (diagnostics/tests). */
export function historyRefusalCount(): number { return historyRefusals; }

export function patchJob(id: string, patch: Partial<HubJob> | ((j: HubJob) => Partial<HubJob>)): void {
  let ended: { job: HubJob; ending: JobEnding } | null = null;
  setJobs(prev => prev.map(j => {
    if (j.id !== id) return j;
    let next = typeof patch === 'function' ? patch(j) : patch;
    if (isHistoricalJob(j)) {
      const refused = Object.keys(next).filter(k => !HISTORY_WRITABLE.has(k as keyof HubJob));
      if (refused.length) {
        historyRefusals++;
        console.warn(`[hub] refused to modify settled job ${j.id}: ${refused.join(', ')} (history is read-only; create a revision or chain a job)`);
        next = Object.fromEntries(Object.entries(next).filter(([k]) => HISTORY_WRITABLE.has(k as keyof HubJob))) as Partial<HubJob>;
        if (!Object.keys(next).length) return j;
      }
    }
    const after = { ...j, ...next, updatedAt: Date.now() };
    const ending = jobEndingOf(j, after);
    if (ending) ended = { job: after, ending };
    return after;
  }));
  /* v6.8.8.5 session 5 (X3): a job that just ended gets its Lessons Learned entry, from its own record, with no model call. */
  const e = ended as { job: HubJob; ending: JobEnding } | null;
  if (e) { try { recordJobLesson(lessonOf(e.job, e.ending)); } catch (err) { console.warn('[hub] lesson not written', err); } }
}
export function useJobs(): [HubJob[], boolean] {
  const list = useSyncExternalStore(subscribeJobs, getJobs, getJobs);
  const ready = useSyncExternalStore(subscribeJobs, () => loaded, () => loaded);
  return [list, ready];
}
export function logJob(id: string, entry: Omit<JobLogEntry, 'at'>): void {
  patchJob(id, j => ({ log: [...j.log, { ...entry, at: Date.now() }].slice(-400) }));
}

// ── Estimates ────────────────────────────────────────────────────────────────

export const SPEAKER_LABEL: Record<Speaker, string> = {
  xai: 'Grok', gpt: 'GPT', gemini: 'Gemini', kimi: 'Kimi', anthropic: 'Claude',
  deepseek: 'DeepSeek', zai: 'GLM', alibaba: 'Qwen',
};
/* Dev-proxy prefixes. Alibaba is deliberately `undefined`: its host is derived
   from the connected workspace and region, so there is no single static base
   path to proxy — the adapter builds an absolute URL instead. */
const SPEAKER_BASE: Record<Speaker, string | undefined> = {
  xai: undefined, gpt: '/openai', gemini: '/gemini', kimi: '/kimi', anthropic: '/anthropic',
  deepseek: '/deepseek', zai: '/zai', alibaba: undefined,
};

export function projectFor(job: HubJob): ChatProject | null {
  return getProjects().find(p => p.id === job.projectId) ?? null;
}
/** v6.6.4.2 — exported so the New Job regression can assert the bytes a worker would actually get. */
export function scopedFiles(job: HubJob, project: ChatProject | null, extra: string[] = []) {
  if (!project) return [];
  const names = new Set([...effectiveSourceNames(job, project), ...extra]);
  /* v6.6.4.2 — Hub job source scope is the Project durable file store, not the
     chat-context ticks (`resolveContextFiles`). Named / all-project selections
     must remain worker-readable even when the Project's conversation context is empty. */
  const allowed = project.files.filter(f => names.has(f.name));
  /* Repair files may exist in the Project even when sourcePolicy is none. */
  const extras = extra
    .map(name => project.files.find(f => f.name === name))
    .filter((f): f is ChatProject['files'][number] => !!f && !allowed.some(a => a.id === f.id));
  return [...allowed, ...extras];
}
/**
 * v6.6.1 — files a worker may read BEYOND the job's source policy: whatever its
 * own lineage (dependency ancestors, repair root/helpers, itself) has written
 * in this job. Read LIVE, never from the task snapshot taken when it started:
 * a worker must be able to read the file it just wrote, and a downstream
 * verifier must be able to read what the producer wrote. Source policy `none`
 * means "no pre-existing Project sources", not "blind to this job's output".
 */
export function workerReadableNames(jobId: string, taskId: string): string[] {
  const job = jobs.find(j => j.id === jobId);
  if (!job) return [];
  const names = upstreamFileNames(job, taskId);
  /* A verifier downstream of the producer also needs the entry and any local
     asset the entry references, even if a sibling task wrote them. */
  const producer = producerAncestorOf(job, taskId);
  if (producer) {
    for (const n of artifactInputFiles(job, producer.id)) if (!names.includes(n)) names.push(n);
  }
  return names;
}

/** The files line of a seat's system text. v6.8.8.5 Gate A (A1): made by jobWorkspace (hubJobWorkspace.ts), the one
 *  description of what a job's files are; a contained code job's files are its fixed copy, never "no files in scope".
 *  `seat` null: the Lead's planning turn. */
function filesIndex(job: HubJob, project: ChatProject | null, seat: WorkspaceSeat, extra: string[] = []): string {
  return jobWorkspace(job, seat, scopedFiles(job, project, extra)).line;
}
function rosterText(job: HubJob): string {
  /* §4.2 (recovery) — the roster carries CAPABILITY TRUTH, not just names. The
     Lead cannot assign audio work correctly from a list that does not say who
     can hear; the execution preflight would then block a plan the owner paid
     for. Capability comes from the shared catalog/profile authority, so the
     roster and the preflight cannot disagree. */
  return job.roles.map(r => {
    const audio = r.resource === 'ollama' ? '' : ` · ${rosterCapabilityNote({ provider: r.provider, model: r.model })}`;
    return `- ${r.name} [${r.id}] — ${r.resource === 'ollama' ? 'retired local seat' : SPEAKER_LABEL[r.provider]} ${r.model}${r.canWrite ? ', may write' : ', read-only'}${r.ceilingUsd ? `, ceiling $${r.ceilingUsd.toFixed(2)}` : ''}${audio}${r.brief?.trim() ? `: ${r.brief}` : ''}`;   // v6.8.8.5 A1: no dangling ": " for a seat with no brief
  }).join('\n');
}

/**
 * §4.2 (recovery) — the audio-assignment instruction the Lead receives when the
 * job carries audio. Names the eligible workers explicitly rather than hoping
 * the Lead infers eligibility from a capability note.
 */
export function audioAssignmentBrief(job: HubJob): string {
  if (!job.settings.audioSource) return '';
  const eligible = eligibleAudioWorkers(job.roles.map(r => ({ provider: r.provider, model: r.model, id: r.id, name: r.name })));
  if (!eligible.length) {
    return '\n\nAUDIO: this job carries an audio source, but NO worker on this crew can receive audio. '
      + 'Do not set "requiresAudio": true on any task; say so in the plan instead so the owner can change the crew.';
  }
  /* v6.6.6.4 Gate I — LISTENING AND WRITING ARE SEPARATE CAPABILITIES. The
     v6.6.6.3 rule told the Lead to make the audio model draft tablature.md,
     but on the Hub route an audio-every-request model receives no file tools.
     Unless an eligible listener is PROVEN to write workspace files, the plan
     separates the work; the planner also enforces it (splitListenAndWrite). */
  const listenerWrites = eligible.some(w => { const r = job.roles.find(x => x.id === w.id); return !!r && workerFitness(r, { audio: true, textOnly: false, write: true, tools: [], structuredOutput: false }).fit === 'proven'; });
  /* v6.6.6.9 WS-A — Tablature guidance ONLY for the Tablature benchmark (host-owned
     identity), never because a goal mentions tablature. Generic audio jobs get the
     generic listen/write rule. */
  /* v6.6.6.9 reissue B1 — benchmark guidance comes ONLY from the active adapter. */
  const tablature = benchmarkAdapter(job)?.plannerGuidance?.({ listenerWrites })
    ?? (listenerWrites ? '' : ' No listener on this crew can write files: an audio task RETURNS its analysis as its reply and writes no files; a text-capable writer with May write on ("requiresAudio": false) depends on it and materializes any file the job owes.');
  return `\n\nAUDIO: this job carries an audio source. ONLY these workers can receive it: `
    + `${eligible.map(w => `${w.name} [${w.id}]`).join(', ')}. `
    + 'Assign every task with "requiresAudio": true to one of them. Assigning audio to any other worker will be blocked before the request is made. '
    + 'A model that requires audio on every request must never receive a task whose actual payload is text-only.' + tablature;
}

/* v6.1.2 — Ty's plan click estimated $0.008 and cost about $0.50. Two blind
   spots, both mine: the Lead is handed file tools during planning and the loop
   allows several tool rounds, so "one turn" can be seven requests with a
   growing prompt; and reasoning tokens bill as OUTPUT, which Grok 4.6 always
   spends and the estimate assumed away at 1,200. Estimates are now a RANGE and
   the button shows the top of it, because a number that reads low is worse than
   no number at all. */
/** v6.8.8.12 s2A (A2): what a seat's own calls cost against the standard price: its model's fast multiple while fast mode is on for it. */
const seatFactor = (r: Pick<HubRole, 'provider' | 'model' | 'requestedModelConfig'>): number => { const f = r.requestedModelConfig?.speed === 'fast' ? fastModeOf(registryKeyFor(r.provider), r.model) : null; return f?.offered ? f.offer.multiplier : 1; };
export function planRange(job: HubJob): { low: number; high: number } {
  const lead = job.roles.find(r => r.kind === 'lead') ?? (job.roles.length===1?job.roles[0]:undefined);
  if (!lead?.model) return { low: 0, high: 0 };
  /* v6.8.7.5 Gate 7 corrective 3 — a job on a staged repository copy is planned in ONE call with no tools. Its estimate is
     the price of that exact request (planRequestFor) with the output cap it is sent with, plus the verifier call. This
     is the figure planJob checks before sending; there is no second estimator on this path. */
  if (job.codeJob?.staged) return repoPlanFigure(job, lead);
  const chars = 1200 + job.goal.length + rosterText(job).length + filesIndex(job, projectFor(job), null).length;
  const think = reasoningFactor(lead.provider, lead.model);
  const low = estimateTurn(lead.provider, lead.model, chars, Math.round(1200 * think));
  // If it reads the files it was shown the index of, that is more rounds and a
  // much larger prompt each time.
  const files = scopedFiles(job, projectFor(job));
  const readable = Math.min(120_000, files.reduce((n, f) => n + f.bytes, 0));
  const high = estimateTurn(lead.provider, lead.model, chars * 3 + readable, Math.round(3000 * think));
  const verifier = estimateTurn(lead.provider,lead.model,2000+job.goal.length,Math.round(1600*think));
  const f = seatFactor(lead);
  return { low: low*f, high: (Math.max(high, low)+verifier)*f };
}
/** The planning figure of a repository job: what the button shows and what planJob checks. */
export function repoPlanFigure(job: HubJob, lead: HubRole): { low: number; high: number; inputTokens: number; outputCap: number; requestChars: number; verifierUsd: number } {
  const req = planRequestFor(job, lead), requestChars = req.system.length + req.planPrompt.length;
  const fig = planCallFigure({ provider: lead.provider, model: lead.model, requestChars });
  const verifierUsd = estimateTurn(lead.provider, lead.model, 2000 + job.goal.length, Math.round(1600 * reasoningFactor(lead.provider, lead.model)));
  const f = seatFactor(lead);
  return { low: fig.low * f, high: (fig.high + verifierUsd) * f, inputTokens: fig.inputTokens, outputCap: fig.outputCap, requestChars, verifierUsd: verifierUsd * f };
}
/** The stored single figure stays the pessimistic one. */
export function estimatePlan(job: HubJob): number { return planRange(job).high; }

/** The whole job on its current roles and tasks plus the Lead's closing
 *  review. Re-run on every edit. Files-likely-read is the smaller of "files
 *  named in the task" and 40k chars; a task naming nothing assumes one read
 *  of the largest file in scope. */
export function estimateJob(job: HubJob): { total: number; byTask: Record<string, number> } {
  const files = scopedFiles(job, projectFor(job));
  const byTask: Record<string, number> = {};
  let total = 0;
  for (const t of job.tasks) {
    const role = resolveExecutionSeat(job,t);
    if (!role?.model) { byTask[t.id] = 0; continue; }
    if (role.resource === 'ollama') { byTask[t.id] = 0; continue; }
    const named = files.filter(f => t.detail.includes(f.name) || t.title.includes(f.name));
    const fileChars = Math.min(40_000, named.length ? named.reduce((s, f) => s + f.bytes, 0) : Math.max(0, ...files.map(f => f.bytes)));
    const est = estimateTask({
      provider: role.provider, model: role.model,
      promptChars: 1500 + job.goal.length + t.detail.length + t.dependsOn.length * 3000,
      fileChars, rounds: role.canWrite ? 3 : 2,
      // v6.1.2 — thinking bills as output; see reasoningFactor.
      thinkFactor: reasoningFactor(role.provider, role.model),
      audioInputSeconds: t.requiresAudio && job.settings.audioSource
        ? Math.max(0, job.settings.audioSource.endSeconds - job.settings.audioSource.startSeconds)
        : undefined,
    });
    const priced = est * seatFactor(role);
    byTask[t.id] = priced; total += priced;
  }
  const lead = job.roles.find(r => r.kind === 'lead');
  if (lead?.model && job.tasks.length) total += estimateTurn(lead.provider, lead.model, 2000 + job.tasks.length * 1500, 800) * seatFactor(lead);
  return { total, byTask };
}

/* ── v6.6.6.8 EST-02 — typed, evidence-backed job estimate ─────────────────── */
export interface JobEstimateDetail {
  kind: 'exact' | 'partial' | 'unknown';
  knownUsd: number;
  byTask: Record<string, CostEstimate>;
  incompleteTasks: Array<{ taskId: string; title: string; components: string[] }>;
  unknownRateTasks: Array<{ taskId: string; title: string; model: string }>;
  empiricalTasks: number;
}

/** Observed cost of COMPARABLE completed Hub tasks for this exact model (p25–p75), from local receipts. */
export function observedTaskCostRange(provider: string, model: string, stage?: {taskClass:string;operation:string}): EmpiricalRange | null {
  const byTask = new Map<string, number>();
  const jobIds = new Set<string>();
  for (const e of getExecutions()) {
    if (e.surface !== 'hub' || e.provider !== provider || e.model !== model || e.usd == null || !Number.isFinite(e.usd) || e.usd < 0 || e.spendClassification === 'unknown' || !e.jobId || !e.taskId) continue;
    if (stage && (e.taskClass !== stage.taskClass || e.operation !== stage.operation)) continue;
    jobIds.add(e.jobId);
    const k = `${e.jobId}::${e.taskId}`; byTask.set(k, (byTask.get(k) ?? 0) + e.usd);
  }
  const v = [...byTask.values()].sort((a, b) => a - b);
  if (v.length < MIN_EMPIRICAL_SAMPLES || (stage && jobIds.size < MIN_EMPIRICAL_SAMPLES)) return null;
  const q = (p: number) => v[Math.min(v.length - 1, Math.max(0, Math.round(p * (v.length - 1))))];
  return { lowUsd: q(0.25), highUsd: q(0.75), samples: v.length };
}

/** Honest aggregate: a known subtotal plus explicit incomplete/unpriced components — never a fake total. */
export function jobEstimateDetail(job: HubJob): JobEstimateDetail {
  const files = scopedFiles(job, projectFor(job));
  const byTask: Record<string, CostEstimate> = {};
  const incompleteTasks: JobEstimateDetail['incompleteTasks'] = [];
  const unknownRateTasks: JobEstimateDetail['unknownRateTasks'] = [];
  let knownUsd = 0, empiricalTasks = 0;
  /* v6.8.8.5 session 5: a writing task's calls on the observed basis (hubJobLimits estimatedTaskCalls), read once per estimate. */
  let writerHistory: { calls: number; samples: number } | null | undefined;
  for (const t of job.tasks) {
    const role = resolveExecutionSeat(job,t);
    if (!role?.model || role.resource === 'ollama') continue;
    const named = files.filter(f => t.detail.includes(f.name) || t.title.includes(f.name));
    const fileChars = Math.min(40_000, named.length ? named.reduce((s, f) => s + f.bytes, 0) : Math.max(0, ...files.map(f => f.bytes)));
    const promptChars = 1500 + job.goal.length + t.detail.length + t.dependsOn.length * 3000;
    /* v6.8.8.5 Gate L (L3) — a repository job's task reads the copy with tool calls, and every round re-sends the turn so
       far: the estimate counts the calls the task needs and the transcript re-sent on each, turn by turn (hubJobLimits). */
    const toolTurns = job.codeJob ? taskInputChars({ promptChars: promptChars + 6_000, calls: estimatedTaskCalls(t, role.canWrite, true, jobLimits(job).toolCallsPerTurn, writerHistory ??= observedWriterCalls(jobs.filter(j => j.id !== job.id))), perTurn: jobLimits(job).toolCallsPerTurn }) : undefined;
    const e = estimateTaskTyped({
      provider: role.provider, model: role.model,
      promptChars,
      fileChars, rounds: role.canWrite ? 3 : 2, thinkFactor: reasoningFactor(role.provider, role.model),
      ...(toolTurns ? { inputChars: toolTurns.inputChars, freshInputChars: toolTurns.freshChars, requests: toolTurns.requests, turns: toolTurns.turns } : {}),
      audioInputSeconds: t.requiresAudio && job.settings.audioSource ? Math.max(0, job.settings.audioSource.endSeconds - job.settings.audioSource.startSeconds) : undefined,
      empirical: observedTaskCostRange(role.provider, role.model, {taskClass:role.kind,operation:isRepairHelper(t)?'artifact-repair':'worker'}),
    });
    /* v6.8.8.5 session 2 (Gate R, R2): a repair still to run is estimated from what this job's earlier repairs cost (its brief
       carries the diff, which the general estimate counted as files to read: $4.03 became $12.18 on Ty's Mac). */
    const prior = isRepairHelper(t) && t.status === 'todo' ? priorRepairCostUsd(job.tasks) : undefined;
    const eFinal: typeof e = prior != null && (e.kind === 'exact-estimate' || e.kind === 'partial-estimate') ? { kind: 'exact-estimate', estimatedUsd: prior, rate: e.rate, usage: e.usage, provenance: [...e.provenance, "the mean cost of this job's earlier repairs"] } : e;
    if(taskNeedsExecution(job,t)) incompleteTasks.push({taskId:t.id,title:t.title,components:['execution runtime / hosted tools (provider limits are best effort)']});
    else if(Object.entries(role.tools ?? {}).some(([id,enabled])=>enabled===true && id!=='memory')) incompleteTasks.push({taskId:t.id,title:t.title,components:['hosted tool usage']});
    byTask[t.id] = eFinal;
    if (eFinal.kind === 'exact-estimate') { knownUsd += eFinal.estimatedUsd; if (eFinal.empirical) empiricalTasks++; }
    else if (eFinal.kind === 'partial-estimate') { knownUsd += eFinal.knownUsd; incompleteTasks.push({ taskId: t.id, title: t.title, components: eFinal.unknownComponents }); }
    else unknownRateTasks.push({ taskId: t.id, title: t.title, model: role.model });
  }
  const lead = job.roles.find(r => r.kind === 'lead');
  if (lead?.model && job.tasks.length) { const r = estimateTurn(lead.provider, lead.model, 2000 + job.tasks.length * 1500, 800); if (Number.isFinite(r)) knownUsd += r; }
  return { kind: unknownRateTasks.length && !knownUsd ? 'unknown' : incompleteTasks.length || unknownRateTasks.length ? 'partial' : 'exact', knownUsd, byTask, incompleteTasks, unknownRateTasks, empiricalTasks };
}

/** Display only: the Broker still reserves each actual request atomically. */
export function jobCostComposition(job: HubJob): { expectedUsd: number; reservedUsd: number | null; modelUsd: number; executionUsd: number | null; toolUsd: number | null } {
  const detail = jobEstimateDetail(job);
  let reserved = 0;
  const pending = job.tasks.filter(t=>!['done','skipped'].includes(t.status));
  for (const task of pending) {
    const role = job.roles.find(r=>r.id===task.roleId);
    if (!role || role.resource === 'ollama') continue;
    const bound = failoverReservation(job,role,role.provider,role.model);
    if (bound == null) return {expectedUsd:detail.knownUsd,modelUsd:detail.knownUsd,reservedUsd:null,executionUsd:job.settings.execution ? null : 0,toolUsd:null};
    reserved += bound;
  }
  return {expectedUsd:detail.knownUsd,modelUsd:detail.knownUsd,reservedUsd:reserved,executionUsd:0,toolUsd:0};
}

/** The owner-facing job estimate line. */
export function jobEstimateLabel(d: JobEstimateDetail, ceilingUsd?: number): string {
  if (d.kind === 'exact') return `Est. ${formatUsd(d.knownUsd)}`;
  const parts = [`Known subtotal ${formatUsd(d.knownUsd)}`];
  const audio = d.incompleteTasks.filter(t => t.components.includes('audio usage')).length;
  if (audio) parts.push(`${audio} task${audio === 1 ? ' has' : 's have'} unresolved audio usage`);
  const other = d.incompleteTasks.length - audio;
  if (other) parts.push(`${other} task${other === 1 ? '' : 's'} partly priced`);
  if (d.unknownRateTasks.length) parts.push(`${d.unknownRateTasks.length} task${d.unknownRateTasks.length === 1 ? ' has' : 's have'} no published rate`);
  if (ceilingUsd) parts.push(`Job ceiling ${formatUsd(ceilingUsd)}`);
  return parts.join(' · ');
}

/** Refresh the stored estimate (the UI calls this after any edit). */
export function refreshEstimate(jobId: string): void {
  const job = jobs.find(j => j.id === jobId); if (!job) return;
  /* v6.6.6.8 EST-02 — the stored job figure is the KNOWN subtotal (always
     finite); the typed detail says what is incomplete or unpriced. */
  const detail = jobEstimateDetail(job);
  const byTask: Record<string, number> = {};
  for (const [id, e] of Object.entries(detail.byTask)) byTask[id] = e.kind === 'exact-estimate' ? e.estimatedUsd : e.kind === 'partial-estimate' ? e.knownUsd : Number.NaN;
  const total = detail.knownUsd;
  patchJob(jobId, j => ({ estimate: { plan: estimatePlan(j), job: total, detail: { kind: detail.kind, knownUsd: detail.knownUsd, incompleteTasks: detail.incompleteTasks, unknownRateTasks: detail.unknownRateTasks, empiricalTasks: detail.empiricalTasks, label: jobEstimateLabel(detail, j.settings.jobCeilingUsd) } }, tasks: j.tasks.map(t => ({ ...t, estimateKind: detail.byTask[t.id]?.kind, estimateLabel: detail.byTask[t.id] ? estimateLabel(detail.byTask[t.id]) : undefined, estimateUsd: byTask[t.id] ?? 0 })) }));
}

// ── Engine ───────────────────────────────────────────────────────────────────

export interface HubEngineDeps {
  runTurn: (a: SpeakerRunArgs) => Promise<void>;
  /** Report a charge to the provider's float only — the Hub writes its own ledger row. */
  onSpend: (provider: Speaker, usd: number) => void;
  getConnections: () => import('./providerConnections').ProviderConnection[];
}

/* v6.6.1 — a controller knows WHAT it controls. Planning is not execution:
   the stage strip used to jump to Run while the Lead was still planning. */
interface JobController { ctrl: AbortController; kind: 'planning' | 'execution';lease:JobLease;heartbeat:()=>void }
/* v6.8.8.5 session 3 (Gate 0.2) — an abort records who asked for it. Before, every abort of a run was logged "stopped by owner",
   including the run that aborted itself when its lease heartbeat came late in a hidden page (job_mx7mlc44_6mv6). */
export const OWNER_STOP_REASON = 'stopped by owner';
const abortBecause = (why: string) => new DOMException(why, 'AbortError');
/** Why a run's signal was aborted, in words. */
export function abortWhy(signal: AbortSignal): string {
  const r = signal.reason as unknown;
  if (typeof r === 'string' && r.trim()) return r;
  const m = (r as { message?: string } | undefined)?.message;
  return m && !/without reason|operation was aborted/i.test(m) ? m : 'stopped (no reason was recorded)';
}
/** The lease heartbeat's answer to a refused renewal: the owner's Stop, another scheduler, or (after three in a row) a store
 *  that cannot be written. A late renewal is not refused (hubOwnership), so lateness alone never ends a run. */
function heartbeatFor(lease: JobLease, ctrl: AbortController): () => void {
  let faults = 0;
  return steadyInterval(() => {
    if (ctrl.signal.aborted) return;
    void renewJobLease(lease).then(() => { faults = 0; }, (error: unknown) => {
      const msg = error instanceof Error ? error.message : String(error);
      if (/Stopped by the owner/i.test(msg)) ctrl.abort(abortBecause(OWNER_STOP_REASON));
      else if (/Stale Hub execution owner/i.test(msg)) ctrl.abort(abortBecause(`lost ownership of the job: ${msg.replace(/^Stale Hub execution owner:?\s*/i, '')}`));
      else if (++faults >= 3) ctrl.abort(abortBecause(`its ownership could not be renewed three times in a row (${msg.slice(0, 160)})`));
    });
  }, 8000);
}
const acceptanceEngines=new Map<string,HubEngineDeps>();
const controllers = new Map<string, JobController>();
export type ActiveAttemptState = 'queued' | 'dispatching' | 'running';
/* ── v6.6.6.4 Gate A — ONE RECORD PER LIVE ATTEMPT, NOT ONE SLOT PER JOB ─────
   v6.6.6.3 kept `Map<jobId, ActiveAttempt>`. With parallelism 3 the second
   task overwrote the first, and whichever finished first cleared the slot while
   the others were still billing — the header read "idle · $0.00/min" during
   real spend. The authority is now keyed by attempt identity (`job::task`; a
   task has at most one live attempt at a time) and every job-level surface
   DERIVES from all of that job's attempts. */
export interface ActiveAttempt {
  /** Stable identity: `${jobId}::${taskId}`. */
  attemptId: string;
  jobId: string; taskId: string; logicalRoleId: string;
  /** The role actually executing — differs from `logicalRoleId` for a recovery override. */
  executionRoleId?: string;
  provider: string; model: string; resource?: 'ollama'; attempt: number;
  state: ActiveAttemptState; selectedAt: number; requestStartedAt?: number;
  /** Provider request/trace id, when the transport exposes one. */
  requestId?: string;
  /** v6.6.6.9 final recovery D1 — job-level provider calls are live activity too. */
  kind?: 'task' | 'closing-review' | 'planning';
}
export type JobActivityState = 'idle' | 'queued' | 'dispatching' | 'running' | 'parallel';
/** v6.8.8.5 session 3 (Gate 0.4): a job waiting on Ty's CI Mac for a pushed commit. No model is working and nothing is spent. */
export interface CiWaitState { jobId: string; taskId: string; sha: string; since: number; until: number; runId?: number; url?: string; runState?: CiRun['state'] }
const ciWaits = new Map<string, CiWaitState>();
export function ciWaitOf(jobId: string): CiWaitState | null { return ciWaits.get(jobId) ?? null; }
/** The CI wait in words, for the header, the crew line and the reply box. */
export function ciWaitLine(w: CiWaitState): string {
  const run = w.runId ? `run ${w.runId}${w.runState === 'running' ? ', running' : ''}` : 'its run has not started yet';
  return `Waiting on your CI Mac for commit ${w.sha.slice(0, 7)} (${run}). No model is working and nothing is being spent.`;
}
export interface JobActivity {
  state: JobActivityState;
  /** Gate 0.4: the job is waiting on the CI Mac (not a model request). */
  ciWait?: CiWaitState | null;
  /** dispatching + running: a provider request is in flight or about to be. */
  live: ActiveAttempt[];
  running: ActiveAttempt[];
  queued: ActiveAttempt[];
  /** The attempt a one-line summary should name: running, else dispatching, else queued. */
  headline: ActiveAttempt | null;
}
export const attemptIdFor = (jobId: string, taskId: string): string => `${jobId}::${taskId}`;
export const JOB_CALL_LABEL: Record<'closing-review' | 'planning', string> = { 'closing-review': 'closing review', planning: 'planning' };
/** D1 — publish / end a JOB-LEVEL provider call (planning, closing review) as live activity. */
function beginJobCall(jobId: string, kind: 'closing-review' | 'planning', role: { id: string; provider: string; model: string }): void {
  const now = Date.now();
  publishActiveAttempt({ jobId, taskId: `__${kind}__`, logicalRoleId: role.id, provider: role.provider, model: role.model, attempt: 1, state: 'running', selectedAt: now, requestStartedAt: now, kind });
}
function endJobCall(jobId: string, kind: 'closing-review' | 'planning'): void {
  if (activeAttempts.delete(attemptIdFor(jobId, `__${kind}__`))) notifyActiveAttempts();
}
const activeAttempts = new Map<string, ActiveAttempt>();
const activeAttemptListeners = new Set<() => void>();
let activeAttemptVersion = 0;
/* useSyncExternalStore needs a STABLE snapshot while nothing changed, or React
   re-renders forever. One memo per job, invalidated by the version counter. */
const activityMemo = new Map<string, { version: number; activity: JobActivity }>();
const STATE_RANK: Record<ActiveAttemptState, number> = { running: 0, dispatching: 1, queued: 2 };
const notifyActiveAttempts = () => { activeAttemptVersion++; activeAttemptListeners.forEach(fn => fn()); };
const publishActiveAttempt = (attempt: Omit<ActiveAttempt, 'attemptId'> & { attemptId?: string }) => {
  const attemptId = attempt.attemptId ?? attemptIdFor(attempt.jobId, attempt.taskId);
  activeAttempts.set(attemptId, { ...attempt, attemptId });
  notifyActiveAttempts();
};
/**
 * Clear one task's attempt, or — with no task — every attempt of the job.
 * `keepQueued` preserves owner-selected recovery attempts that have not been
 * dispatched: a run ending does not un-select the worker the owner chose.
 */
const clearActiveAttempt = (jobId: string, taskId?: string, opts: { keepQueued?: boolean } = {}) => {
  let changed = false;
  if (taskId) changed = activeAttempts.delete(attemptIdFor(jobId, taskId));
  else {
    for (const [id, a] of activeAttempts) {
      if (a.jobId !== jobId) continue;
      if (opts.keepQueued && a.state === 'queued') continue;
      activeAttempts.delete(id); changed = true;
    }
  }
  if (changed) notifyActiveAttempts();
};
/** Every attempt of one job, derived. Stable reference until something changes. */
export function jobActivity(jobId: string): JobActivity {
  const memo = activityMemo.get(jobId);
  if (memo && memo.version === activeAttemptVersion) return memo.activity;
  const mine = [...activeAttempts.values()].filter(a => a.jobId === jobId)
    .sort((a, b) => STATE_RANK[a.state] - STATE_RANK[b.state] || a.selectedAt - b.selectedAt);
  const running = mine.filter(a => a.state === 'running');
  const live = mine.filter(a => a.state === 'running' || a.state === 'dispatching');
  const queued = mine.filter(a => a.state === 'queued');
  const state: JobActivityState = live.length > 1 ? 'parallel'
    : running.length ? 'running' : live.length ? 'dispatching' : queued.length ? 'queued' : 'idle';
  const activity: JobActivity = { state, live, running, queued, headline: mine[0] ?? null, ciWait: ciWaits.get(jobId) ?? null };
  activityMemo.set(jobId, { version: activeAttemptVersion, activity });
  return activity;
}
/** The one attempt a single-line surface should name (compat: v6.6.6.3 callers). */
export function activeAttemptFor(jobId: string): ActiveAttempt | null { return jobActivity(jobId).headline; }
/** One task's live attempt, if any. Drives the DAG / swimlane active treatment. */
export function activeAttemptForTask(jobId: string, taskId: string): ActiveAttempt | null { return activeAttempts.get(attemptIdFor(jobId, taskId)) ?? null; }
/**
 * v6.6.6.4 Gate A — the ONE mapping from runtime truth to a task's visual state.
 * A task renders live only when its attempt is running AND its durable status
 * is `doing`: a blocked, settled or todo task can never look active, however
 * stale an attempt record might be. Queued recovery is visibly distinct and
 * never animated.
 */
export type TaskLiveState = 'live' | 'dispatching' | 'queued' | 'none';
export function taskLiveState(task: Pick<HubTask, 'status'>, attempt: Pick<ActiveAttempt, 'state'> | null): TaskLiveState {
  if (!attempt) return 'none';
  if (attempt.state === 'queued') return task.status === 'todo' || task.status === 'blocked' ? 'queued' : 'none';
  if (task.status !== 'doing') return 'none';
  return attempt.state === 'running' ? 'live' : 'dispatching';
}
export function subscribeActiveAttempts(fn: () => void): () => void { activeAttemptListeners.add(fn); return () => activeAttemptListeners.delete(fn); }
export function activeAttemptsSnapshot(): string { return JSON.stringify([...activeAttempts.values()]); }
/** v6.8.6.2 Gate I — the integration-batch wallet is SHARED by the batch's jobs, so whole-wallet recovery
 *  would release another live job's money. A new scheduler recovers only ITS job's abandoned holds there,
 *  by id, with the existing primitive. */
export async function recoverBatchWalletHolds(job:Pick<HubJob,'id'|'integrationBatch'>,lease:JobLease):Promise<void>{
  if(!job.integrationBatch)return;
  const batchRef={id:`hub:integration-batch:${job.integrationBatch.batchId}`,ceilingUsd:job.integrationBatch.batchCeilingUsd};
  await hydrateBudgets([batchRef]);
  const abandoned=scopedEconomicRequests(batchRef,{jobId:job.id}).filter(r=>['reserved','dispatched'].includes(r.state)&&r.executionEpoch!==lease.epoch).map(r=>r.id);
  await recoverBudgetRequests([batchRef],abandoned);
}
async function claimController(id:string,kind:JobController['kind']):Promise<JobController|undefined>{
  const lease=await acquireJobLease(id);if(!lease){logJob(id,{kind:'info',text:'This job is already owned by another active scheduler. No duplicate workers were started.'});return;}
  try {
    const job=jobs.find(j=>j.id===id);
    if(job)await recoverOwnedBudgetRequests([
      {id:`hub:${id}:job`,ceilingUsd:spendingAuthority(job).enforcedJobCeilingUsd,committedUsd:job.totalUsd},
      ...job.roles.filter(r=>r.ceilingUsd>0).map(r=>({id:`hub:${id}:role:${r.id}`,ceilingUsd:r.ceilingUsd,committedUsd:job.spendByRole[r.id]??0})),
      ...job.tasks.flatMap(t=>t.workerOverride?.wallet?[{id:t.workerOverride.wallet.id,ceilingUsd:t.workerOverride.wallet.ceilingUsd,committedUsd:Math.max(0,t.spendUsd-t.workerOverride.wallet.spentBefore)}]:[]),
    ],lease);
    if(job)await recoverBatchWalletHolds(job,lease);
  }catch(error){await releaseJobLease(lease);throw error;}
  const ctrl=new AbortController();
  const heartbeat=heartbeatFor(lease,ctrl);
  const entry={ctrl,kind,lease,heartbeat};controllers.set(id,entry);return entry;
}
function releaseController(id:string,entry:JobController):void{
  entry.heartbeat();void releaseJobLease(entry.lease).catch(error=>console.warn('[hub] ownership release failed',error));
  if(controllers.get(id)===entry)controllers.delete(id);
}
export function stopJob(id: string): void {
  const entry = controllers.get(id);
  if (!entry && planRequests.delete(id)) { logJob(id, { kind: 'stop', text: 'Planning cancelled by you before the Lead started. Nothing was spent.' }); return; }
  entry?.ctrl.abort(abortBecause(OWNER_STOP_REASON));
  // Keep durable ownership until the old worker unwinds; Stop cannot open a
  // second scheduler while late file/response callbacks are still arriving.
  if(entry)entry.heartbeat();
  clearActiveAttempt(id);
  if (entry?.kind === 'planning') {
    logJob(id, { kind: 'stop', text: 'Planning cancelled by you. Tokens already spent are spent.' });
    return;
  }
  patchJob(id, j => ({ status: j.status === 'done' ? 'done' : 'stopped', tasks: j.tasks.map(t => t.status === 'doing' ? { ...t, status: 'todo' } : t) }));
  logJob(id, { kind: 'stop', text: 'Stopped by you. In-flight turns were aborted; tokens already spent are spent.' });
  clearAttention('hub', 'complete');
}
/** True only while APPROVED WORKER EXECUTION is in flight. */
export function isJobRunning(id: string): boolean { return controllers.get(id)?.kind === 'execution'; }
/** True while the Lead is planning. */
export function isJobPlanning(id: string): boolean { return controllers.get(id)?.kind === 'planning' || planRequests.has(id); }
/* v6.8.8.5 Gate L (L4) — planning is under way from the press, not from the moment the Lead's turn opens: a repository job
   stages its copy and reads its map first. Without this the board showed the old "Plan · $x" button in between. */
const planRequests = new Set<string>();
export function requestPlanning(id: string): void { planRequests.add(id); patchJob(id, j => ({ name: j.name })); }
/** The press's planning will not happen (staging or the base check refused, and said why). */
export function dropPlanRequest(id: string): void { if (planRequests.delete(id)) patchJob(id, j => ({ name: j.name })); }
/** Any provider activity (planning or execution). */
export function isJobBusy(id: string): boolean { return controllers.has(id); }

/* ── v6.4.3 (§19) — REAL TASK OUTCOMES ───────────────────────────────────────
   `recordOutcome` existed since v6.4.2 with no production call site, so Lessons
   Learned could count calls and never tasks: completion, first pass and
   verification all read Unknown.

   Outcomes are emitted ONLY at boundaries where a task genuinely settled. An
   ordinary Direct Chat turn emits none — receiving an API response is not
   evidence that work succeeded, and counting it as one would inflate every rate
   in the report with traffic that was never a task.

   A worker task that stops at `review` has NO outcome yet, deliberately: the
   crew produced a result and nobody has judged it. It gets one when you accept
   it (§19's explicit user acceptance) or when the job settles without review.
   There is no reject action in the UI today — a rejected result is handed back
   by reopening the task — so no rejection outcome is invented for one.

   The outcome links every execution the task consumed, which is what lets
   cost-per-success and time-per-success be computed over a multi-call task
   rather than per request. */
function taskExecutionIds(jobId: string, taskId: string): string[] {
  return getExecutions().filter(e => e.jobId === jobId && e.taskId === taskId).map(e => e.id);
}

function taskCompletionExecutionIds(jobId:string,taskId:string):string[] {
  const task=peekLedger(jobId)?.tasks[taskId],attempt=task?latestAttempt(task):undefined;
  return attempt?.provider&&attempt.model?getExecutions().filter(e=>e.jobId===jobId&&e.taskId===taskId&&e.attemptId===attempt.id).map(e=>e.id):[];
}

export function emitTaskOutcome(
  jobId: string,
  taskId: string,
  status: 'succeeded' | 'failed' | 'abandoned',
  extra: { userAccepted?: boolean; failureClass?: string; verifier?: 'passed' | 'failed' | 'skipped'; artifactIds?: string[] } = {},
): void {
  const job = jobs.find(j => j.id === jobId);
  const task = job?.tasks.find(t => t.id === taskId);
  if (!job || !task) return;
  const role = job.roles.find(r => r.id === task.roleId);
  recordOutcome({
    executionIds: taskExecutionIds(jobId, taskId),
    completionExecutionIds:taskCompletionExecutionIds(jobId,taskId),
    logicalRoleId:task.roleId,
    status,
    projectId: job.projectId,
    jobId,
    taskId,
    roleId: task.roleId,
    taskClass: role?.kind ?? 'worker',
    /* Repair rounds and first-pass are DERIVED from what the task actually took.
       A caller may not assert them: quality signals come from their own events —
       a verifier that ran, a human who accepted — or they stay absent. */
    repairRounds: Math.max(0, (task.attempts ?? 1) - 1),
    firstPass: (task.attempts ?? 1) <= 1 && status === 'succeeded',
    ...(task.producedArtifactIds?.length ? { artifactIds: task.producedArtifactIds } : {}),
    ...extra,
  });
}

/** The review gate — TASK review.
 *
 * "This intermediate worker result may feed its dependants."
 *
 * v6.6.1 — it must NOT:
 *   · mark any product artifact accepted (that is acceptArtifact());
 *   · synthesize verification (the old undefined-to-passed fallback is gone);
 *   · finalize a product that is not ready.
 * The caller (Accept & continue) resumes the approved plan.
 */
export function acceptTask(jobId: string, taskId: string): boolean {
  const task = jobs.find(j => j.id === jobId)?.tasks.find(t => t.id === taskId);
  /* A human review may accept a model result, but it cannot turn a failed or
     inconclusive deterministic contract into success-shaped telemetry. Those
     tasks must be revised and verified again (or accepted despite warning). */
  if (!task || task.status !== 'review' || task.verification === 'failed' || task.verification === 'skipped') return false;
  patchJob(jobId, j => ({ tasks: j.tasks.map(t => t.id === taskId ? { ...t, status: 'done', finalOutcome: 'accepted' } : t) }));
  settleTaskAttention();
  emitHubEvent(jobId, 'task.accepted', { taskId });
  /* An explicit human acceptance of the TASK — the only place `userAccepted`
     may be set true for a task outcome. Verifier evidence is passed through
     only when a verifier actually ran. */
  emitTaskOutcome(jobId, taskId, 'succeeded', {
    userAccepted: true,
    ...(task.verification ? { verifier: task.verification } : {}),
    ...(task.verifiedArtifactIds?.length ? { artifactIds: [...new Set([...(task.producedArtifactIds ?? []), ...task.verifiedArtifactIds])] } : {}),
  });
  return true;
}

/** Can the approved plan continue right now without a new consent? */
export function canContinueJob(jobId: string): boolean {
  return continueProblem(jobId) === null;
}
/** v6.8.8.5 session 2 (Gate R, R2): why a job cannot continue, in words, or null when it can. One decision: canContinueJob
 *  reads it, and a command that queued work says it instead of reporting success for work that will not run. */
export function continueProblem(jobId: string): string | null {
  const job = jobs.find(j => j.id === jobId);
  if (!job) return 'The job is gone.';
  /* Gate R (R5): a job that can no longer push says so first; approving it again would not let it push. */
  const ended = publishingEnded(job); if (ended) return ended;
  if (!job.consentAt) return 'The plan is not approved. Approve it to continue.';
  if (job.planStale) return 'The plan changed after approval. Review and approve it to continue.';
  if (isJobBusy(jobId)) return 'The job is already working.';
  if (job.approvedPlanFingerprint && planFingerprint(job) !== job.approvedPlanFingerprint) return 'The plan or its settings changed after approval. Review and approve it to continue.';
  const authority = executionAuthorityProblem(job); if (authority) return authority;
  if (job.tasks.some(t => t.status === 'todo')) return null;
  /* v6.6.2 — accepting the LAST worker leaves nothing To do, but the approved
     workflow still owes its closing review and final settlement. */
  return job.tasks.length > 0 && job.tasks.every(t => t.status === 'done') && job.status !== 'done' && !job.finalReview ? null : 'Nothing is waiting to run.';
}

export function jobHasExecuted(job: HubJob): boolean {
  return !!job.startedAt
    || job.totalUsd > 0
    || job.tasks.some(t => !!t.startedAt || t.spendUsd > 0 || t.status === 'doing' || t.status === 'done' || t.status === 'review');
}

/**
 * ── v6.6.6.4 Gate C — CLEAR DRAFT, ONLY FOR NEVER-RUN DRAFTS ────────────────
 * Why a draft can NOT be cleared. Empty means it can. Anything that makes the
 * job evidence — a provider call (priced or not), spend, a started task, an
 * artifact, a closing review, a lifecycle event of execution — disqualifies it;
 * such jobs use Stop / Archive / revision instead.
 */
export function draftClearBlockers(job: HubJob): string[] {
  const out: string[] = [];
  if (isJobBusy(job.id)) out.push('it is planning or running');
  if (job.archivedAt) out.push('it is archived');
  if (jobHasExecuted(job)) out.push('it has execution history');
  if (job.totalUsd > 0) out.push('it has spend');
  /* An UNPRICED provider call leaves totalUsd at 0 but is still evidence. */
  if (getExecutions().some(e => e.jobId === job.id)) out.push('a provider call was recorded for it');
  if ((job.artifacts ?? []).length) out.push('it has artifacts');
  if (job.closingReview) out.push('it has a closing review');
  if ((job.events ?? []).some(e => e.type === 'task.started' || e.type === 'scheduler.started' || e.type.startsWith('artifact.'))) out.push('it has execution events');
  /* v6.6.6.6 Gate I1 guard — ANY real provider attempt or its evidence makes the
     job non-discardable, even when it still looks draft-like (status `draft`,
     $0, no startedAt): an attempt that failed before telemetry was written, an
     interrupted attempt only the Build Ledger remembers, a sent request
     receipt, a live turn, or superseded attempt history. */
  const ledger = peekLedger(job.id);
  if (ledger && Object.values(ledger.tasks).some(t => t.attempts.length > 0)) out.push('a provider attempt is recorded in its build ledger');
  if (job.tasks.some(t => (t.attempts ?? 0) > 0 || !!t.requestConfig || !!t.priorAttempts?.length || !!t.result || !!t.verification)) out.push('a task has attempt evidence');
  const act = jobActivity(job.id);
  if (act.live.length || act.running.length) out.push('a provider turn is live for it');
  return [...new Set(out)];
}

/**
 * Discard a never-run draft: the job record, its own workspace files, and a
 * pending Work Queue handoff that would otherwise re-create it on reload.
 * Never touches another job, a Project's files, the ledger or telemetry.
 */
export async function clearDraft(jobId: string): Promise<{ ok: boolean; reason?: string }> {
  const job = jobs.find(j => j.id === jobId);
  if (!job) return { ok: false, reason: 'No such job.' };
  const blockers = draftClearBlockers(job);
  if (blockers.length) return { ok: false, reason: `This draft cannot be discarded: ${blockers.join('; ')}.` };
  setJobs(prev => prev.filter(j => j.id !== jobId));
  /* v6.6.6.6 Gate I1 — no resurrection: the draft's ledger goes with it. */
  try { discardJobLedger(jobId); } catch { /* no ledger yet */ }
  try { const { deleteJobFiles } = await import('./jobFiles'); await deleteJobFiles(jobId); await (await import('./hubJobFiles')).dropHeldFiles(jobId); } catch { /* files are the draft's own; a failed delete leaves orphan bytes, not wrong state */ }
  try { const { clearPendingHubSeed } = await import('./hubSeed'); clearPendingHubSeed(); } catch { /* no seed store */ }
  clearAttention('hub', 'plan-approval');
  return { ok: true };
}

export function returnNeverRunJob(jobId: string, stage: 'draft' | 'team' | 'plan' | 'approve'): boolean {
  const job = jobs.find(j => j.id === jobId);
  if (!job || jobHasExecuted(job)) return false;
  if (stage === 'draft') {
    patchJob(jobId, { status: 'draft', consentAt: undefined, planStale: true, approvedPlanFingerprint: undefined, approvedRevision: undefined });
  } else if (stage === 'team') {
    patchJob(jobId, { status: 'draft', consentAt: undefined, planStale: !!job.tasks.length, approvedPlanFingerprint: undefined });
  } else if (stage === 'plan') {
    patchJob(jobId, { status: job.tasks.length ? 'planned' : 'draft', consentAt: undefined, planStale: true, approvedPlanFingerprint: undefined });
  } else {
    patchJob(jobId, { status: 'planned', consentAt: undefined, planStale: false });
  }
  return true;
}

export function deleteScratchJob(jobId: string): boolean {
  const job = jobs.find(j => j.id === jobId);
  if (!job || jobHasExecuted(job)) return false;
  setJobs(prev => prev.filter(j => j.id !== jobId));
  return true;
}

export function resetScratchJobToDraft(jobId: string): boolean {
  const job = jobs.find(j => j.id === jobId);
  if (!job || jobHasExecuted(job)) return false;
  patchJob(jobId, {
    status: 'draft',
    tasks: [],
    consentAt: undefined,
    planStale: false,
    planText: undefined,
    planRepairs: undefined,
    approvedPlanFingerprint: undefined,
    approvedRevision: undefined,
    planRevision: undefined,
  });
  return true;
}

/** Explicitly convert a never-run repository job back to a non-code job. */
export function removeRepositoryFromJob(jobId: string): boolean {
  const job = jobs.find(j => j.id === jobId);
  const hasRepositoryIdentity = !!job?.codeJob || !!job?.settings.containedSource || !!job?.settings.repoRoot;
  if (!job || jobHasExecuted(job) || !hasRepositoryIdentity) return false;
  patchJob(jobId, j => ({
    codeJob: undefined,
    buildInputReceipt: undefined,
    settings: { ...j.settings, containedSource: undefined, repoRoot: undefined, output: j.settings.output === 'repo' ? 'job' : j.settings.output },
    planStale: false,
    consentAt: undefined,
  }));
  return true;
}

/** Owner may accept a warning without rewriting the verifier result as a pass. */
export function acceptDespiteWarning(jobId: string, taskId: string): void {
  const task = jobs.find(j => j.id === jobId)?.tasks.find(t => t.id === taskId);
  if (!task || task.status !== 'review') return;
  if (task.verification !== 'failed' && task.verification !== 'skipped') return;
  /* Gate B — a code change's required deterministic profile is a hard gate. */
  const owner = jobs.find(j => j.id === jobId);
  if (owner && isCodeChangeProducer(owner, task)) {
    logJob(jobId, { kind: 'error', taskId, text: `"${task.title}" cannot continue despite a failed required verification profile. Repair it, raise the repair ceiling, revise the plan, or change the approved profile before another run.` });
    return;
  }
  patchJob(jobId, j => ({ tasks: j.tasks.map(t => t.id === taskId ? {
    ...t, status: 'done', finalOutcome: 'accepted', note: t.note ?? 'Accepted despite failed or skipped verification.',
  } : t) }));
  settleTaskAttention();
  emitHubEvent(jobId, 'task.accepted', { taskId, reason: `despite ${task.verification} verification` });
  /* The artifact keeps its failed/inconclusive verification. Final product
     acceptance is a separate owner decision (acceptArtifact, despite warning). */
  emitTaskOutcome(jobId, taskId, 'succeeded', {
    userAccepted: true,
    verifier: task.verification,
    failureClass: task.failureClass ?? 'verification',
    ...(task.producedArtifactIds?.length ? { artifactIds: task.producedArtifactIds } : {}),
  });
}

/** Additional execution/spend authority is frozen at approval without invalidating
 * historical approved-plan fingerprints from earlier releases. */
export function executionAuthorityFingerprint(job:HubJob):string {
 return JSON.stringify({jobCeilingUsd:job.settings.jobCeilingUsd,spendPosture:job.settings.spendPosture,allowUnknownSpend:!!job.settings.allowUnknownSpend,execution:job.settings.execution,crew:job.roles.map(r=>({id:r.id,provider:r.provider,model:r.model,brief:r.brief,requestedModelConfig:r.requestedModelConfig,ceilingUsd:r.ceilingUsd,canWrite:r.canWrite,tools:r.tools,executionEnvironmentId:r.executionEnvironmentId})),recoveryPolicy:effectiveFailover(job.settings),buildCrew:normalizeBuildCrew(job.settings).buildCrew,sourcePolicy:job.settings.sourcePolicy,namedSources:job.settings.namedSources,filesInScope:job.settings.filesInScope,containedSource:job.settings.containedSource});
}
export function executionAuthorityProblem(job:HubJob):string|undefined {
 return job.authorityEnvelope?.executionFingerprint&&job.authorityEnvelope.executionFingerprint!==executionAuthorityFingerprint(job)?'Execution, network, source or spend authority changed after approval. Reapprove the revised authority before continuing.':undefined;
}
export function planFingerprint(job: HubJob): string {
  return JSON.stringify({
    acceptance:job.acceptanceContract?{goal:job.acceptanceContract.goal,criteria:job.acceptanceContract.criteria,scriptProvenance:job.acceptanceContract.scriptProvenance}:undefined,
    goal: job.goal,
    roles: job.roles.map(r => ({ id: r.id, provider: r.provider, model: r.model, canWrite: r.canWrite, tools: r.tools, ceilingUsd: r.ceilingUsd })),
    tasks: job.tasks.map(t => ({
      id: t.id, title: t.title, detail: t.detail, roleId: t.roleId, dependsOn: t.dependsOn,
      executionRequirements:t.executionRequirements, ...(t.outputRequirement?{outputRequirement:t.outputRequirement}:{}), requiredTools:t.requiredTools, checks: t.checks, maxRepairs: t.maxRepairs, artifactExpectation: t.artifactExpectation, expectedArtifact: t.expectedArtifact,
    })),
    settings: {
      maxParallel: job.settings.maxParallel,
      /* v6.6.1 — normalized so the reviewGate → reviewPolicy migration keeps
         every previously approved fingerprint byte-identical. */
      reviewGate: reviewPolicyOf(job.settings) === 'every-task',
      output: job.settings.output,
      sourcePolicy: job.settings.sourcePolicy,
      namedSources: job.settings.namedSources ?? [],
      filesInScope: job.settings.filesInScope ?? [],
      maxRepairs: job.settings.maxRepairs ?? 0,
      ...(reviewPolicyOf(job.settings) === 'final-output' ? { reviewPolicy: 'final-output' } : {}),
    },
  });
}

/**
 * §6 — claim→task coverage for a job, recomputed from the frozen manifest and
 * the live task list. Recomputed rather than read from the persisted summary so
 * that editing the board updates the gate: a plan whose coverage was fine when
 * the Lead wrote it, and which the owner then edited, must be re-checked.
 */
export function claimCoverageFor(job: HubJob) {
  const frozen = job.settings.buildPlan;
  if (!frozen) return null;
  return computeClaimCoverage(
    { release: frozen.release, schema: frozen.schema, claims: frozen.claims, parserVersion: frozen.parserVersion },
    job.tasks.map(t => ({ id: t.id, title: t.title, roleId: t.roleId, requestedRoleId: t.requestedRoleId, claimIds: t.claimIds })),
  );
}

/**
 * §6.3 — why `Approve Plan` is unavailable. Empty means approval may proceed.
 *
 * ⚠️ THE GATE IS COMPUTED, NOT CACHED. Reading the persisted coverage summary
 * would let an owner edit a task's claims after planning and approve against a
 * stale count.
 */
export type ApprovalResolver = 'claims' | 'crew' | 'execution' | 'verification' | 'repair' | 'plan-check';
export type PlanApprovalBlocker = {
  id:string; kind:'claim-coverage'|'assignment-capability'|'execution-capability'|'verification-authority'|'repair-ticket-mapping'|'plan-check';
  message:string; taskId?:string; roleId?:string; claimId?:string; ticketId?:string;
  requiredCapabilities?:string[]; resolver:ApprovalResolver; resolverLabel:string; ownerResolvable:boolean;
};
export function planApprovalBlockers(job: HubJob): PlanApprovalBlocker[] {
  const coverage = claimCoverageFor(job);
  const blockers:PlanApprovalBlocker[] = coverage ? [
    ...coverage.unmapped.map(claimId=>({id:`claim:${claimId}`,kind:'claim-coverage' as const,claimId,
      message:`Required release claim ${claimId} has no mapped task.`,resolver:'claims' as const,resolverLabel:'Review claim coverage',ownerResolvable:true})),
    ...coverage.unknownClaimIds.map(claimId=>({id:`unknown-claim:${claimId}`,kind:'claim-coverage' as const,claimId,
      taskId:job.tasks.find(t=>t.claimIds?.includes(claimId))?.id,message:`${claimId} is not in the frozen build plan.`,resolver:'claims' as const,resolverLabel:'Review claim mapping',ownerResolvable:true}))] : [];
  if(job.acceptanceContract?.goal!==undefined&&job.acceptanceContract.goal!==job.goal)blockers.push({id:'acceptance:goal-drift',kind:'verification-authority',message:'Success criteria describe a different goal. Regenerate the plan before approval.',resolver:'verification',resolverLabel:'Regenerate success criteria',ownerResolvable:true});
  if(job.acceptanceContract&&!job.tasks.some(t=>t.checks?.some(c=>c.kind==='acceptance')))blockers.push({id:'acceptance:missing-check',kind:'verification-authority',message:'No final output task runs the approved success criteria.',resolver:'verification',resolverLabel:'Review verification',ownerResolvable:true});
  if(job.acceptanceContract)for(const [i,message] of acceptanceApprovalProblems(job.acceptanceContract).entries())blockers.push({id:`acceptance:${i}`,kind:'verification-authority',message,resolver:'verification',resolverLabel:'Review success criteria',ownerResolvable:true});
  for(const task of job.tasks){
    for(const message of verificationAuthorityProblems({...job,tasks:[task]})) blockers.push({id:`verification:${task.id}`,kind:'verification-authority',message,taskId:task.id,roleId:task.roleId,resolver:'verification',resolverLabel:'Review verification',ownerResolvable:true});
    const role=job.roles.find(r=>r.id===task.roleId);
    for(const [index,message] of assignmentCapabilityProblems({...job,tasks:[task]}).entries()) blockers.push({id:`assignment:${task.id}:${index}`,kind:'assignment-capability',message,taskId:task.id,roleId:task.roleId,resolver:'crew',resolverLabel:'Review assigned worker',ownerResolvable:!!role});
  }
  for(const task of job.tasks.filter(t=>t.status!=='done')){
    const role=job.roles.find(r=>r.id===task.roleId);if(!role)continue;
    const intent=normalizeTaskExecutionIntent(task);
    if(intent.correction){blockers.push({id:`execution:${task.id}`,kind:'execution-capability',message:intent.correction,taskId:task.id,roleId:role.id,resolver:'execution',resolverLabel:'Fix plan',ownerResolvable:true});continue;}
    if(!taskNeedsExecution(job,task))continue;
    if(!job.settings.execution){blockers.push({id:`execution:${task.id}`,kind:'execution-capability',message:`${task.title}: task requires execution, but its execution envelope is not enabled.`,taskId:task.id,roleId:role.id,resolver:'execution',resolverLabel:'Review execution requirements',ownerResolvable:true});continue;}
    const contract=hubExecutionContract(job,role,task);
    const result=resolveExecutionEnvironment(registryKeyFor(role.provider),role.model,'hub',contract.requirements,contract.config?.environmentId,contract.config?.allowance?.network);
    if(!result.environment)blockers.push({id:`execution:${task.id}`,kind:'execution-capability',message:`${task.title}: missing execution capabilities ${result.missing.join(', ')}`,taskId:task.id,roleId:role.id,requiredCapabilities:result.missing,resolver:'execution',resolverLabel:'Review execution requirements',ownerResolvable:true});
  }
  const selected = job.workContext?.repairBundle?.selectedTicketIds ?? [];
  if (selected.length) {
    const mapped = new Set(job.tasks.flatMap(task => task.ticketIds ?? []));
    const omitted = selected.filter(id => !mapped.has(id));
    for(const ticketId of omitted) blockers.push({id:`repair:${ticketId}`,kind:'repair-ticket-mapping',message:`Selected Repair Bundle ticket ${ticketId} has no mapped work.`,ticketId,resolver:'repair',resolverLabel:'Map repair ticket',ownerResolvable:true});
  }
  /* v6.8.7.5 Gate 4 — the plan check's own lines (brief coverage, files written at the same time). */
  blockers.push(...planCheckBlockers(job));
  /* v6.8.8.5 Gate L (L2) — a task that cannot fit the job's limits is caught before approval, with the reason. */
  for (const task of job.tasks.filter(t => t.status !== 'done')) {
    const fit = taskFit(job, task, !!job.roles.find(r => r.id === task.roleId)?.canWrite);
    if (!fit.fits) blockers.push({ id: `limits:${task.id}`, kind: 'plan-check', message: fit.reason!, taskId: task.id, roleId: task.roleId, resolver: 'plan-check', resolverLabel: 'Split the task, or raise Turns per task', ownerResolvable: true });
  }
  return blockers;
}

/** Tickets may advance only through mapped task evidence that actually passed. */
export function verifiedMappedTicketIds(job: HubJob): string[] {
  const allowed = new Set(job.workContext?.repairBundle?.selectedTicketIds ?? job.ticketIds ?? []);
  return [...new Set(job.tasks
    .filter(task => task.verification === 'passed')
    .flatMap(task => task.ticketIds ?? [])
    .filter(id => allowed.has(id)))];
}

/**
 * §2.2 / §4.2 — RETURN TO PLAN, as a real transition.
 *
 * ⚠️ WHAT THIS REPLACES. The blocked-job control did only:
 *
 *     patchJob(job.id, { status: 'planned', consentAt: undefined })
 *
 * and `deriveJobPhase` checks blocked tasks BEFORE `planned`, so the job stayed
 * visually Blocked, the blocked tasks stayed blocked, and nothing entered a
 * revision state. The owner pressed a button that promised a transition and
 * performed none. An enabled control that silently does nothing is the defect.
 *
 * This clears standing consent, converts blocked work back into editable
 * planned work WITHOUT erasing why it failed, opens a new plan revision, and
 * requires Save Plan / approval again before anything can run.
 */
/** Owner mutation, distinct from stage history navigation. Paid history stays. */
export function returnJobToDraft(jobId:string):{ok:boolean;reason?:string} {
 const job=jobs.find(j=>j.id===jobId);
 if(!job)return {ok:false,reason:'That job no longer exists.'};
 if(job.ownerStoppedAt)return {ok:false,reason:'Reopen the owner-stopped job before editing its lifecycle.'};
 if(isJobBusy(jobId)||job.status==='done')return {ok:false,reason:'Stop active work first; completed jobs require a follow-up.'};
 patchJob(jobId,j=>({status:'draft' as const,previousPlans:[...(j.previousPlans??[]),{at:Date.now(),revision:j.planRevision??0,tasks:j.tasks,planText:j.planText,closingReview:j.closingReview,summary:j.summary,approvedPlanFingerprint:j.approvedPlanFingerprint}],tasks:[],planText:undefined,summary:undefined,closingReview:undefined,buildInputReceipt:undefined,candidatePackage:undefined,planStale:false,consentAt:undefined,approvedRevision:undefined,approvedPlanFingerprint:undefined,planRevision:(j.planRevision??0)+1}));
 emitHubEvent(jobId,'plan.revision-opened',{reason:'Owner returned to Draft; previous plan and paid history retained.'});
 logJob(jobId,{kind:'info',text:'Returned to Draft. Previous plan retained; approval cleared. No provider request sent.'});
 return {ok:true};
}

/** Pre-approval acknowledgement changes the frozen authority fingerprint. */
export function acknowledgeAcceptanceJudgment(jobId:string,criterionId:string,acknowledged:boolean):boolean {
 const job=jobs.find(j=>j.id===jobId);
 if(!job?.acceptanceContract||job.consentAt||isJobBusy(jobId)||job.status==='done')return false;
 if(!job.acceptanceContract.criteria.some(c=>c.id===criterionId&&(c.mechanism==='owner'||c.machineUnavailable)))return false;
 patchJob(jobId,j=>({acceptanceContract:{...j.acceptanceContract!,approvedAt:undefined,approvedRevision:undefined,criteria:j.acceptanceContract!.criteria.map(c=>c.id===criterionId?{...c,ownerAcknowledged:acknowledged}:c)},approvedPlanFingerprint:undefined,approvedRevision:undefined}));
 return true;
}

/* ── v6.7.9.2 §3.5–§3.7 — Plan Revision Bundle ────────────────────────────────
   A semantic revision commits goal, tasks, execution intent, Acceptance Contract, source-blind
   scripts, artifact producer and plan identity together (planJob's single commit), or the prior
   bundle is retained unchanged. Recovery coverage is derived from the committed tasks. */
export interface PlanSemanticBasis { goal: string; tasks: Array<{ id: string; detail: string; roleId: string; dependsOn: string[]; execution: string; artifact: string; checks: string }> }
export function planSemanticBasis(job: Pick<HubJob, 'goal' | 'tasks'>): PlanSemanticBasis {
  return { goal: job.goal.trim(), tasks: job.tasks.filter(t => !isRepairHelper(t)).map(t => ({ id: t.id, detail: (t.detail ?? '').trim(), roleId: t.roleId, dependsOn: [...t.dependsOn].sort(), execution: JSON.stringify(t.executionRequirements ?? null), artifact: JSON.stringify(t.expectedArtifact ?? t.artifactExpectation ?? null), checks: JSON.stringify(t.checks ?? []) })) };
}
export type PlanDeltaKind = 'goal' | 'task-detail' | 'role' | 'dependency' | 'execution' | 'artifact' | 'task-added' | 'task-removed';
/** Typed plan delta: cosmetic edits (titles, card order, notes) are local; anything that changes what the plan means is semantic. */
export function classifyPlanDelta(job: HubJob): { semantic: boolean; kinds: PlanDeltaKind[]; reasons: string[] } {
  const kinds = new Set<PlanDeltaKind>(), reasons: string[] = [];
  const base = job.planSemanticBasis, now = planSemanticBasis(job);
  if (!base) {
    if (job.acceptanceContract && job.acceptanceContract.goal.trim() !== now.goal) { kinds.add('goal'); reasons.push('The goal changed since the success criteria were written.'); }
    return { semantic: kinds.size > 0, kinds: [...kinds], reasons };
  }
  if (base.goal !== now.goal) { kinds.add('goal'); reasons.push('Goal changed.'); }
  const before = new Map(base.tasks.map(t => [t.id, t]));
  for (const t of now.tasks) {
    const b = before.get(t.id); const title = job.tasks.find(x => x.id === t.id)?.title ?? t.id;
    if (!b) { kinds.add('task-added'); reasons.push(`Task “${title}” added.`); continue; }
    if (b.detail !== t.detail) { kinds.add('task-detail'); reasons.push(`Task “${title}” changed what it delivers.`); }
    if (b.roleId !== t.roleId) { kinds.add('role'); reasons.push(`Task “${title}” has a different owner.`); }
    if (b.dependsOn.join() !== t.dependsOn.join()) { kinds.add('dependency'); reasons.push(`Task “${title}” waits for different work.`); }
    if (b.execution !== t.execution) { kinds.add('execution'); reasons.push(`Task “${title}” changed execution needs.`); }
    if (b.artifact !== t.artifact || b.checks !== t.checks) { kinds.add('artifact'); reasons.push(`Task “${title}” changed its expected output.`); }
  }
  for (const b of base.tasks) if (!now.tasks.some(t => t.id === b.id)) { kinds.add('task-removed'); reasons.push(`A task was removed.`); }
  return { semantic: kinds.size > 0, kinds: [...kinds], reasons };
}
/** Revise with intent (default Revise plan): one planner turn returns the whole revised bundle; on any failure the prior bundle is restored unchanged (spend/history kept). */
export async function revisePlanWithIntent(deps: HubEngineDeps, jobId: string, instruction: string): Promise<{ ok: boolean; reason?: string }> {
  const job = jobs.find(j => j.id === jobId);
  if (!job) return { ok: false, reason: 'That job no longer exists.' };
  if (isJobBusy(jobId)) return { ok: false, reason: 'Stop the job before revising its plan.' };
  if (job.status === 'done') return { ok: false, reason: 'This job is complete; chain a new job instead.' };
  const text = instruction.trim(); if (!text) return { ok: false, reason: 'Describe what should change.' };
  const prior = structuredClone({ goal: job.goal, acceptanceEvidence: job.acceptanceEvidence, planRoleSubstitutions: job.planRoleSubstitutions, claimCoverage: job.claimCoverage, tasks: job.tasks, acceptanceContract: job.acceptanceContract, status: job.status, planStale: job.planStale, planWarnings: job.planWarnings, planRepairs: job.planRepairs, planNormalizations: job.planNormalizations, planText: job.planText, planSemanticBasis: job.planSemanticBasis, planRevision: job.planRevision, approvedPlanFingerprint: job.approvedPlanFingerprint, approvedRevision: job.approvedRevision, consentAt: job.consentAt });
  patchJob(jobId, { pendingPlanRevision: { instruction: text.slice(0, 4000), at: Date.now() } });
  try { await planJob(deps, jobId); } catch (error) { patchJob(jobId, { ...prior, pendingPlanRevision: undefined }); return { ok: false, reason: safeDiagnostic(error, 300) }; }
  const after = jobs.find(j => j.id === jobId)!;
  const coherent = !after.pendingPlanRevision && !after.planFailure && after.tasks.length > 0 && after.acceptanceContract?.goal === after.goal && after.status === 'planned';
  if (!coherent) {
    const reason = after.planFailure ? describePlanFailure(after.planFailure) : 'The revision did not produce a complete, coherent plan.';
    patchJob(jobId, { ...prior, pendingPlanRevision: undefined, planFailure: after.planFailure });
    logJob(jobId, { kind: 'error', text: `Plan revision not applied — the previous plan is unchanged. ${reason}` });
    return { ok: false, reason };
  }
  logJob(jobId, { kind: 'info', text: 'Plan revised as one coherent bundle: tasks, execution needs, success criteria and their checks now match the current goal. Approve it to run.' });
  return { ok: true };
}

export function returnJobToPlan(jobId: string): { ok: boolean; reason?: string } {
  const job = jobs.find(j => j.id === jobId);
  if (!job) return { ok: false, reason: 'That job no longer exists.' };
  if (!job.tasks.length) return { ok: false, reason: 'This job has no plan to return to.' };
  if(job.ownerStoppedAt)return {ok:false,reason:'Reopen the owner-stopped job before revising its plan.'};
  if (isJobBusy(jobId)) return { ok: false, reason: 'Stop the job before revising its plan.' };
  if (job.status === 'done') return { ok: false, reason: 'This job is complete; chain a new job instead.' };

  patchJob(jobId, j => ({
    status: 'planned' as const,
    closingReviewRejectedAt: j.closingReview ? Date.now() : j.closingReviewRejectedAt,
    consentAt: undefined,
    planStale: true,
    planRevision: (j.planRevision ?? 0) + 1,
    approvedRevision: undefined,
    approvedPlanFingerprint: undefined,
    acceptanceContract:j.acceptanceContract?{...j.acceptanceContract,approvedAt:undefined,approvedRevision:undefined}:undefined,
    /* Blocked work becomes editable again. The failure evidence stays ON the
       task — note, blocker class and reason are preserved, so Plan Review can
       still show what went wrong and the owner can decide what to change. */
    tasks: j.tasks.map(t => (t.status === 'blocked' || t.status === 'review'
      ? { ...t, status: 'todo' as const, returnedFromBlock: true }
      : t)),
  }));
  emitHubEvent(jobId, 'review.rejected-by-owner', { reason: 'Review rejected by owner · returned to Plan; previous run preserved.' });
  emitHubEvent(jobId, 'plan.revision-opened', { reason: 'editable revision opened after owner rejected review' });
  logJob(jobId, {
    kind: 'info',
    text: 'Returned to Plan. Standing consent is cleared and blocked work is editable again; the failure evidence is kept on each task. Save the plan and approve it before it can run.',
  });
  return { ok: true };
}

/**
 * §2.3 / §4.3 — STOP, as a terminal owner state.
 *
 * The old Stop aborted the controller and marked execution stopped but left
 * standing consent in place and only touched tasks that were mid-flight, so a
 * "stopped" job could still advertise Run. Stopping now means the job does not
 * proceed until the owner reopens it — while preserving every task, artifact,
 * log line and dollar already spent.
 */
export function stopJobByOwner(jobId: string, reason = 'Stopped by you.'): { ok: boolean; reason?: string } {
  const job = jobs.find(j => j.id === jobId);
  if (!job) return { ok: false, reason: 'That job no longer exists.' };
  if (job.status === 'done') return { ok: false, reason: 'This job is already complete.' };
  if (job.ownerStoppedAt) return { ok: false, reason: 'This job is already stopped by you.' };

  /* In-flight provider work goes through the EXISTING abort path. */
  void setJobStoppedIntent(jobId,true).catch(error=>logJob(jobId,{kind:'error',text:`Stop could not be persisted: ${String(error)}`}));
  stopJob(jobId);
  patchJob(jobId, j => ({
    status: 'stopped' as const,
    ownerStoppedAt: Date.now(),
    settings: {...j.settings,...(j.settings.fullSend?{fullSend:{...j.settings.fullSend,disarmedAt:Date.now()}}:{})},
    consentAt: undefined,
    /* Queued work must not start on reopen without a fresh approval, but it is
       not deleted and not called failed: nothing failed, the owner stopped. */
    tasks: j.tasks.map(t => (t.status === 'doing' ? { ...t, status: 'todo' as const } : t)),
  }));
  emitHubEvent(jobId, 'scheduler.paused', { reason: 'stopped by owner' });
  emitHubEvent(jobId, 'job.stopped', { reason: 'stopped by owner' });
  logJob(jobId, { kind: 'info', text: `${reason} Tasks, evidence, files, artifacts and spend are preserved. Reopen the job to make it runnable again; approval is required.` });
  settleTaskAttention();
  return { ok: true };
}

/** §4.3 — Reopen: back to a legal pre-run state, approval required again. */
export function reopenStoppedJob(jobId: string): { ok: boolean; reason?: string } {
  const job = jobs.find(j => j.id === jobId);
  if (!job) return { ok: false, reason: 'That job no longer exists.' };
  if (job.status === 'done' && job.objectiveDisposition === 'accepted-with-exceptions') return {ok:false,reason:'Owner-accepted delivery is complete. Create a linked revision to continue.'};
  if (!job.ownerStoppedAt) return { ok: false, reason: 'This job was not stopped by you.' };
  patchJob(jobId, j => ({
    status: j.tasks.length ? ('planned' as const) : ('draft' as const),
    ownerStoppedAt: undefined,
    consentAt: undefined,
    planStale: true,
  }));
  logJob(jobId, { kind: 'info', text: 'Job reopened. It will not run until you approve the plan again.' });
  const blocked = job.tasks.find(t => t.status === 'blocked');
  if (blocked) requestAttention('hub', 'blocked', `${blocked.title}: ${blocked.blockedReason ?? blocked.note ?? 'blocked'}`);
  return { ok: true };
}

/** These owner actions approve only their spend dimension. Do not snapshot
 * current tools/network here: that would bless unrelated unapproved edits. */
function approvedSpendChange(job:HubJob,change:{allowUnknownSpend?:boolean;jobCeilingUsd?:number;spendPosture?:JobSettings['spendPosture']}):HubJob['authorityEnvelope'] {
 const envelope=job.authorityEnvelope;if(!envelope)return undefined;
 let fingerprint=envelope.executionFingerprint;
 if(fingerprint){try{const recorded=JSON.parse(fingerprint);if(!recorded||typeof recorded!=='object'||Array.isArray(recorded))return envelope;fingerprint=JSON.stringify({...recorded,...change});}catch{return envelope;}}
 return {...envelope,approvedAt:Date.now(),executionFingerprint:fingerprint,...('allowUnknownSpend' in change?{allowUnknownSpend:change.allowUnknownSpend!}:{}),...('jobCeilingUsd' in change?{spendCeilingUsd:change.jobCeilingUsd!}:{})};
}

/* ── v6.8.2.1 Full Send API ── one owner action to arm (before approval), bound at approval, disarm any time. */
export function armFullSend(jobId: string, opts: { uncapped?: boolean; uncappedConfirmed?: boolean } = {}): { ok: boolean; reason?: string } {
  const job = jobs.find(j => j.id === jobId);
  if (!job) return { ok: false, reason: 'Job not found.' };
  if (job.consentAt && !job.planStale && job.approvedPlanFingerprint) return { ok: false, reason: 'Full Send is armed before plan approval. Revise the plan to arm it for a new approval; an approved job is never silently upgraded.' };
  if (opts.uncapped && !opts.uncappedConfirmed) return { ok: false, reason: 'Removing the hard spending stop needs its own explicit confirmation.' };
  const fs: FullSendAuthorization = { armedAt: Date.now(), uncapped: !!opts.uncapped, ...(opts.uncapped ? { uncappedConfirmedAt: Date.now() } : {}) };
  patchJob(jobId, j => ({ settings: { ...j.settings, fullSend: fs, fullSendAlertedAtUsd: undefined } }));
  logJob(jobId, { kind: 'info', text: `🤘 Full Send armed for this job${fs.uncapped ? ' (UNCAPPED: the known ceiling becomes an alert)' : ' (hard ceiling kept)'}. It takes effect only when you approve the plan, and covers spending only — not files, network, credentials or tools.` });
  return { ok: true };
}
export function disarmFullSend(jobId: string): boolean {
  const job = jobs.find(j => j.id === jobId); const fs = job?.settings.fullSend;
  if (!job || !fs || fs.disarmedAt || isHistoricalJob(job)) return false;
  patchJob(jobId, j => ({ settings: { ...j.settings, fullSend: { ...fs, disarmedAt: Date.now() } } }));
  logJob(jobId, { kind: 'info', text: 'Full Send disarmed for future calls. Requests already sent to a provider may still bill; recorded spend and evidence are kept.' });
  return true;
}
export { fullSendState };

/** Execution-policy mutation: changing a ceiling never rewrites or stales the approved plan. */
export function updateJobUnknownSpend(jobId:string,allow:boolean):boolean {
 const job=jobs.find(j=>j.id===jobId);if(!job)return false;
 if(!!job.settings.allowUnknownSpend===allow)return true;
 patchJob(jobId,j=>({settings:{...j.settings,allowUnknownSpend:allow},authorityEnvelope:approvedSpendChange(j,{allowUnknownSpend:allow}),tasks:j.tasks.map(t=>allow&&t.blockerClass==='spend-policy'&&t.spendPolicy?.kind==='unknown-pricing'?{...t,status:'todo' as const,blockerClass:undefined,blockedReason:undefined,spendPolicy:undefined,note:'Owner approved Unknown spend; known ceilings remain enforced.'}:t)}));
 logJob(jobId,{kind:'info',text:`Owner ${allow?'approved':'revoked'} Unknown spend authority. Known spend ceilings and execution approval remain separate.`});
 return true;
}

/** v6.8.8.5 Gate L (L5) — a repository job whose writer made no change closes as "nothing to change": no model call, no
 *  push, nothing spent. The writer's last message stays on the record; the tasks after it did not run and are marked so. */
export function closeAsNothingToChange(jobId: string): { ok: boolean; reason?: string } {
  const job = jobs.find(j => j.id === jobId);
  if (!job) return { ok: false, reason: 'That job no longer exists.' };
  const t = noChangeTask(job);
  if (!t) return { ok: false, reason: 'Only a job whose writer made no change can be closed as nothing to change.' };
  if (isJobBusy(jobId)) return { ok: false, reason: 'The job is still working.' };
  const at = Date.now();
  patchJob(jobId, j => ({
    tasks: j.tasks.map(x => x.id === t.id ? { ...x, status: 'done', finalOutcome: 'abandoned', activity: undefined, note: 'Closed by you: nothing to change.', finishedAt: at }
      : x.status === 'todo' || x.status === 'review' ? { ...x, status: 'done', finalOutcome: 'abandoned', activity: undefined, note: 'Not run: the job closed with nothing to change.', finishedAt: at } : x),
    status: 'done', finishedAt: at, finalReview: undefined, summary: j.summary ?? 'Nothing to change: the writer read the code and made no change. Nothing was pushed.',
  }));
  emitHubEvent(jobId, 'scheduler.complete', { reason: 'closed by the owner: nothing to change' });
  logJob(jobId, { kind: 'info', text: 'Closed as nothing to change. No model was called and nothing was pushed; the writer\'s last message stays on the record.' });
  settleTaskAttention();
  return { ok: true };
}

/** v6.8.8.5 Gate L (L2) — change one of the owner's limits (hubJobLimits), the one way the sheet and Settings do it.
 *  Like the spend ceiling, a limit change keeps the approved plan: it bounds the run, it does not change the work. */
export function updateJobLimit(jobId: string, key: import('./hubJobLimits').OwnerLimitKey, value: number): { ok: boolean; error?: string } {
  const job = jobs.find(j => j.id === jobId);
  if (!job) return { ok: false, error: 'Job not found.' };
  let patch: Partial<JobSettings>;
  try { patch = setLimit(job.settings, key, value); } catch (e) { return { ok: false, error: e instanceof Error ? e.message : String(e) }; }
  if (key === 'jobCeilingUsd') { const r = updateJobSpendCeiling(jobId, value); if (!r.ok) return { ok: false, error: r.error }; }
  /* The sheet's limit is a hard stop (setLimit writes the posture with it); the approval's record moves with the owner's own
     change, as it does for the amount, so a raise in place does not read as changed authority. */
  /* v6.8.8.5 session 2 (Gate R, R2): the repair limit is in the approved plan's fingerprint. Cause (Ty's Mac, 12-02,
     job_mx6nj1lw_072l): raising Repairs from 2 to 3 after Go moved the fingerprint, so the job read as unapproved,
     canContinueJob was false and the repair "Repair again" queued never ran. An owner's own change of a limit moves the
     approval with it, as a wallet's does; any other change still reads as drift. */
  patchJob(jobId, j => {
    const settings = { ...j.settings, ...patch };
    const rebased = j.approvedPlanFingerprint && j.approvedPlanFingerprint === planFingerprint(j) ? { approvedPlanFingerprint: planFingerprint({ ...j, settings }) } : {};
    return { settings, ...rebased, ...('spendPosture' in patch ? { authorityEnvelope: approvedSpendChange(j, { spendPosture: patch.spendPosture }) } : {}) };
  });
  /* A seat's wallet is the owner's limit too. The spend limit set before Go carries every wallet with it (a wallet below the
     job's own limit would stop the job early, unseen); after Go a wallet only rises with it. Bound into the approval as the
     spend ceiling is (approvedSeatChange), so a change in place does not read as drift. */
  if (key === 'seatUsd' || key === 'jobCeilingUsd') { carrySeatWallets(jobId, value, key === 'seatUsd' || !job.consentAt); clearSpendBlocks(jobId); }
  refreshEstimate(jobId);
  return { ok: true };
}

/** v6.8.8.5 Gate L — the approval's record of the crew's wallets, moved with an owner's change in place (as approvedSpendChange does for the job's). */
function approvedSeatChange(job: HubJob): HubJob['authorityEnvelope'] {
  const envelope = job.authorityEnvelope; if (!envelope) return undefined;
  const wallet = new Map(job.roles.map(r => [r.id, r.ceilingUsd]));
  let fingerprint = envelope.executionFingerprint;
  if (fingerprint) { try { const rec = JSON.parse(fingerprint); if (rec && Array.isArray(rec.crew)) fingerprint = JSON.stringify({ ...rec, crew: rec.crew.map((c: { id: string; ceilingUsd?: number }) => wallet.has(c.id) ? { ...c, ceilingUsd: wallet.get(c.id) } : c) }); } catch { return envelope; } }
  const crew = (envelope as { crew?: Array<{ id: string; ceilingUsd?: number }> }).crew;
  return { ...envelope, executionFingerprint: fingerprint, ...(Array.isArray(crew) ? { crew: crew.map(c => wallet.has(c.id) ? { ...c, ceilingUsd: wallet.get(c.id) } : c) } : {}) } as HubJob['authorityEnvelope'];
}

/** A task blocked before a request by a wallet that has since been raised returns to the queue (its turn's work is on turnCarry). */
function clearSpendBlocks(jobId: string): void {
  const job = jobs.find(j => j.id === jobId); if (!job) return;
  const roomFor = (t: HubTask) => {
    const p = t.spendPolicy; if (!p || p.kind !== 'ceiling-exceeded') return false;
    const role = job.roles.find(r => p.budgetId === `hub:${job.id}:role:${r.id}`);
    /* Gate 0.4: more room than when it was refused returns it to the queue; the request's own check decides at send. The
       refusal's figure was a bound, not the cost (job_mx7mlc44_6mv6: $2.17 for turns of $0.17 to $0.60). */
    if (role) return role.ceilingUsd - (job.spendByRole[role.id] ?? 0) > (p.remainingUsd ?? Number.POSITIVE_INFINITY) + 1e-9;
    return false;
  };
  const cleared = job.tasks.filter(t => t.status === 'blocked' && t.blockerClass === 'spend-policy' && roomFor(t)).map(t => t.id);
  if (!cleared.length) return;
  patchJob(jobId, j => ({ tasks: j.tasks.map(t => cleared.includes(t.id) ? { ...t, status: 'todo' as const, blockerClass: undefined, blockedReason: undefined, spendPolicy: undefined, finalOutcome: undefined, finishedAt: undefined, note: 'Seat wallet raised; continues from what it kept.' } : t) }));
  clearAttention('hub', 'blocked');
}

/** v6.8.8.5 Gate L (L4) — a held task continues: its stop is cleared; its kept notes (turnCarry) stay, so it does not restart. */
export function releaseOwnerStop(jobId: string, taskId: string): boolean {
  const t = jobs.find(j => j.id === jobId)?.tasks.find(x => x.id === taskId);
  if (!t || t.status !== 'todo' || !t.holdpoint) return false;
  patchJob(jobId, j => ({ tasks: j.tasks.map(x => x.id === taskId ? { ...x, holdpoint: undefined, note: undefined, recoveryNotBefore: undefined } : x) }));
  return true;
}

/** A seat's wallet is the owner's limit too. The spend limit set before Go carries every wallet with it (a wallet below the
 *  job's own limit would stop the job early, unseen); after Go a wallet only rises with it. Bound into the approval as the
 *  spend ceiling is (approvedSeatChange), so a change in place does not read as drift. v6.8.8.5 session 4 (Gate 0.4): every
 *  way of raising the job's limit does this (the sheet, Settings, the stop, "Review spend ceiling"). Cause
 *  (job_mx7mlc44_6mv6, 12-03): Ty raised the job's limit to $5.38 and then $7 in "Review spend ceiling", which set only the
 *  job's; the seat's $5 wallet refused the next turn twice more, and he had to find and raise it too. */
function carrySeatWallets(jobId: string, value: number, setAll: boolean): void {
  const seat = (r: HubRole) => setAll ? value : Math.max(r.ceilingUsd, value);
  patchJob(jobId, j => {
    const roles = j.roles.map(r => r.ceilingUsd === seat(r) ? r : { ...r, ceilingUsd: seat(r) });
    if (roles.every((r, i) => r === j.roles[i])) return {};
    /* The wallets are part of the approved plan's fingerprint. An approval of the plan as it stood moves with the owner's
       own change of a wallet, as the execution record does (approvedSeatChange); any other change still reads as drift. */
    const rebased = j.approvedPlanFingerprint && j.approvedPlanFingerprint === planFingerprint(j) ? { approvedPlanFingerprint: planFingerprint({ ...j, roles }) } : {};
    return { roles, authorityEnvelope: approvedSeatChange({ ...j, roles }), ...rebased };
  });
}

export function updateJobSpendCeiling(jobId: string, ceilingUsd: number): { ok: boolean; clearedTaskIds: string[]; error?: string } {
  const job = jobs.find(j => j.id === jobId);
  if (!job) return { ok: false, clearedTaskIds: [], error: 'Job not found.' };
  if (!Number.isFinite(ceilingUsd) || ceilingUsd < 0) return { ok: false, clearedTaskIds: [], error: 'Enter a non-negative ceiling.' };
  const remaining = ceilingUsd > 0 ? Math.max(0, ceilingUsd - job.totalUsd) : Number.POSITIVE_INFINITY;
  const clearedTaskIds = job.tasks.filter(task => {
    const policy = task.spendPolicy;
    if (!policy || task.blockerClass !== 'spend-policy') return false;
    return policy.kind === 'ceiling-exceeded' && !/:role:/.test(policy.budgetId ?? '') && remaining > (policy.remainingUsd ?? Number.POSITIVE_INFINITY) + 1e-9;
  }).map(task => task.id);
  patchJob(jobId, j => ({
    settings: { ...j.settings, jobCeilingUsd: ceilingUsd },
    authorityEnvelope: approvedSpendChange(j,{jobCeilingUsd:ceilingUsd}),
    tasks: j.tasks.map(task => clearedTaskIds.includes(task.id) ? {
      ...task, status: 'todo' as const, blockerClass: undefined, blockedReason: undefined,
      spendPolicy: undefined, note: 'Spend ceiling raised; queued under the existing approved plan.', finishedAt: undefined,
    } : task),
  }));
  /* Gate 0.4: one limit, one press. A wallet below the job's new limit rises to it (never lowers), and a task held by a
     wallet that now fits returns to the queue. */
  if (ceilingUsd > 0) { carrySeatWallets(jobId, ceilingUsd, false); clearSpendBlocks(jobId); }
  if (clearedTaskIds.length) clearAttention('hub', 'blocked');
  logJob(jobId, { kind: 'spend', text: `Job ceiling updated to ${ceilingUsd > 0 ? `$${ceilingUsd.toFixed(2)}` : 'no ceiling'} in place.${clearedTaskIds.length ? ` Cleared ${clearedTaskIds.length} obsolete spend blocker(s).` : ''}` });
  return { ok: true, clearedTaskIds };
}

export function approvePlanRevision(jobId: string): boolean {
  const job = jobs.find(j => j.id === jobId);
  if (!job) return false;
  /* §6.3 — no silent omission. A Build From Plan job cannot be approved while a
     required release claim has nobody responsible for it. */
  const blockers = planApprovalBlockers(job);
  if (blockers.length) {
    logJob(jobId, { kind: 'error', text: `Approval blocked: ${blockers.map(b=>b.message).join(' ')}` });
    requestAttention('hub', 'blocked', blockers[0].message);
    return false;
  }
  /* §3.4 — THE BUILD INPUT RECEIPT IS MINTED HERE, at approval, because this
     is the moment the owner says "build THIS source against THAT plan". Minting
     it earlier would bind inputs nobody had agreed to yet; minting it later
     would mean the approval referred to nothing in particular. */
  const frozen = job.settings.buildPlan;
  const receipt = frozen
    ? createBuildInputReceipt({
      /* Identity comes from the EXISTING fingerprint authorities — the staged
         contained copy, or the declared contained source — never a new scheme. */
      sourceFingerprint: job.codeJob?.staged?.baseFingerprint
        ?? job.settings.containedSource?.fingerprint
        ?? '',
      sourceLabel: job.settings.containedSource?.label ?? job.settings.repoRoot ?? '(working tree)',
      startingVersion: job.codeJob?.staged?.packageVersion ?? '',
      targetVersion: job.codeJob?.targetVersion ?? frozen.release,
      /* §3 — the receipt records the ROOT ID, so a restage is unambiguous. */
      preparedRepositoryId: job.settings.containedSource?.kind === 'prepared'
        ? (job.settings.containedSource.rootId ?? job.settings.containedSource.label)
        : undefined,
      workspaceId: job.codeJob?.staged ? `staged@${job.codeJob.staged.baseFingerprint.slice(0, 12)}` : undefined,
      planReceipt: frozen,
    })
    : undefined;

  emitHubEvent(jobId, 'plan.approved');
  void setJobStoppedIntent(jobId,false).catch(error=>logJob(jobId,{kind:'error',text:`Approval could not clear durable Stop: ${String(error)}`}));
  patchJob(jobId, j => {
    const next = (j.planRevision ?? 0) + 1;
    const tasks=j.tasks.map(t=>{const role=j.roles.find(r=>r.id===t.roleId);return role?{...t,outputRequirement:taskOutputRequirement(j,role,t)}:t;});
    const approvedJob={...j,tasks};
    return {
      authorityEnvelope:{approvedAt:Date.now(),executionFingerprint:executionAuthorityFingerprint(j),planFingerprint:planFingerprint({...approvedJob,planRevision:next}),spendCeilingUsd:j.settings.jobCeilingUsd,allowUnknownSpend:!!j.settings.allowUnknownSpend,execution:j.settings.execution?structuredClone(j.settings.execution):undefined,crew:structuredClone(j.roles),recoveryPolicy:effectiveFailover(j.settings),output:j.settings.output},
      consentAt: Date.now(),
      goEstimate: { at: Date.now(), workUsd: Number.isFinite(j.estimate?.job) ? j.estimate.job : 0, spentBeforeUsd: j.totalUsd ?? 0 },
      acceptanceContract:j.acceptanceContract?{...j.acceptanceContract,approvedAt:Date.now(),approvedRevision:next}:undefined,
      tasks:tasks.map(t=>t.holdpoint?.kind==='waiting-authority'?{...t,holdpoint:undefined}:t),
      status: 'planned' as const,
      planStale: false,
      planRevision: next,
      approvedRevision: next,
      approvedPlanFingerprint: planFingerprint({ ...approvedJob, planRevision: next }),
      /* v6.8.2.1 — an armed (not disarmed) Full Send binds to EXACTLY this approved plan revision. */
      ...(j.settings.fullSend && !j.settings.fullSend.disarmedAt ? { settings: { ...j.settings, fullSend: { ...j.settings.fullSend, boundPlanFingerprint: planFingerprint({ ...approvedJob, planRevision: next }), confirmedAt: Date.now() } } } : {}),
      ...(receipt ? { buildInputReceipt: receipt } : {}),
    };
  });
  if (receipt) {
    logJob(jobId, {
      kind: 'info',
      text: `Build Input Receipt ${receipt.id}: source ${receipt.sourceFingerprint.slice(0, 12) || '(unidentified)'} · `
        + `starting v${receipt.startingVersion} · plan ${receipt.buildPlanSha256.slice(0, 12)} · claims ${receipt.claimManifestSha256.slice(0, 12)}. `
        + 'If the source or the plan changes after this, execution stops rather than continuing against something else.',
    });
  }
  return true;
}

/**
 * §3.4 — the drift check `runJob` performs before it executes an approved Build
 * From Plan job. Returns the reasons execution must not continue.
 */
export function buildInputDriftFor(job: HubJob): string[] {
  const receipt = job.buildInputReceipt;
  if (!receipt) return [];
  const frozen = job.settings.buildPlan;
  return buildInputDrift(receipt, {
    sourceFingerprint: job.codeJob?.staged?.baseFingerprint ?? job.settings.containedSource?.fingerprint ?? '',
    buildPlanSha256: frozen?.sha256,
    claimManifestSha256: frozen?.claimManifestSha256,
  });
}

/** Human rejection is an outcome, not a success-shaped Accept with different copy. */
export function rejectTask(jobId: string, taskId: string): void {
  const job = jobs.find(j => j.id === jobId);
  const task = job?.tasks.find(t => t.id === taskId);
  if (!job || !task || task.status !== 'review') return;
  patchJob(jobId, j => ({ tasks: j.tasks.map(t => t.id === taskId ? { ...t, status: 'todo', finalOutcome: 'rejected', note: 'Returned by you for revision.' } : t) }));
  /* Returning a producer rejects its candidate artifact; verification is left
     exactly as the checks recorded it. */
  for (const id of new Set([...(task.producedArtifactIds ?? []), ...(task.verifiedArtifactIds ?? [])])) {
    updateArtifactState(job.projectId, id, { acceptance: 'rejected' });
  }
  emitHubEvent(jobId, 'task.rejected', { taskId });
  recordOutcome({
    executionIds: taskExecutionIds(jobId, taskId), completionExecutionIds:taskCompletionExecutionIds(jobId,taskId), logicalRoleId:task.roleId, status: 'failed', reviewer: 'rejected', userAccepted: false,
    projectId: job.projectId, jobId, taskId, roleId: task.roleId, taskClass: 'worker', failureClass: 'human-rejected',
  });
  settleTaskAttention();
}

/** Clear only review conditions that are genuinely settled across every job.
 *  Attention is space-keyed, so resolving one card must not hide another job's
 *  pending review or verifier failure. */
export function settleTaskAttention(): void {
  const active = jobs.filter(jobAttentionActive);
  const pendingReview = active.some(job => job.tasks.some(task => task.status === 'review'));
  const pendingVerifier = active.some(job => job.tasks.some(task =>
    task.status === 'review' && (task.verification === 'failed' || task.verification === 'skipped')));
  const pendingBlocked = active.some(job => job.tasks.some(task => task.status === 'blocked'));
  if (!pendingReview) clearAttention('hub', 'task-review');
  if (!pendingVerifier) clearAttention('hub', 'verifier');
  if (!pendingBlocked) clearAttention('hub', 'blocked');
}

function requestHaltedJobAttention(jobId:string,kind:Parameters<typeof requestAttention>[1],text:string):void {
  const job=jobs.find(j=>j.id===jobId);if(job&&jobAttentionActive(job))requestAttention('hub',kind,text);
}

/** A stopped-by-owner job is evidence/history, not a live demand for action. */
export function jobAttentionActive(job: Pick<HubJob, 'ownerStoppedAt' | 'status' | 'archivedAt'>): boolean {
  return !job.ownerStoppedAt && job.status === 'stopped' && !job.archivedAt;
}

/* ── v6.1.2 / v6.6.6.1 §5.3 — READING A PLAN OUT OF A REPLY ────────────────
   The first version took everything between the first `{` and the LAST `}`. A
   Lead that wrote a sentence, the plan, and then a second brace-block produced
   a slice spanning two objects, and JSON.parse stopped at the end of the first:
   "Unexpected non-whitespace character after JSON at position 1159." Ty paid
   about fifty cents for that turn and got nothing.

   v6.6.6.1 moved the recovery itself into `utils/hubPlanContract.ts`, where it
   is a pure function with its own regressions, and added the cases §5.3 names:
   fenced JSON, leading/trailing prose, one embedded valid object, harmless
   wrappers. `extractPlanJson` is kept as the throwing shim its existing callers
   expect. Nothing here invents a plan when none exists. */
export { extractPlanJson, recoverPlanJson, validateHubPlan } from './hubPlanContract';

// ── Repo access through the dev launcher (v6.1) ─────────────────────────────

async function repoCall(path: string, init?: RequestInit): Promise<{ ok: boolean; status: number; body: Record<string, unknown> }> {
  try {
    const res = await fetch(`/launcher/repo/${path}`, init);
    const body = await res.json().catch(() => ({})) as Record<string, unknown>;
    return { ok: res.ok, status: res.status, body };
  } catch {
    return { ok: false, status: 0, body: { error: 'The dev launcher is not running (start the app with npm run dev). Repository tools need it.' } };
  }
}
export interface RepoRoot { id: string; label: string; path: string; writable: boolean; self: boolean; live?: boolean; verify?: boolean }
export async function repoStatus(): Promise<{ ok: boolean; root?: string; roots?: RepoRoot[]; error?: string }> {
  const r = await repoCall('status');
  return r.ok
    ? { ok: true, root: String(r.body.root ?? ''), roots: (r.body.roots as RepoRoot[]) ?? [] }
    : { ok: false, error: String(r.body.error ?? `launcher ${r.status}`) };
}
const REPO_TOOLS = [
  { name: 'repo_list', description: 'List repository files under an allowlisted directory (src/, server/, docs/, scripts/, root configs). Args: dir (optional).', parameters: { type: 'object', properties: { dir: { type: 'string' } } } },
  { name: 'repo_search', description: 'Search the repository for a string or regex. Returns path:line: text, capped. Search BEFORE you read.', parameters: { type: 'object', properties: { query: { type: 'string' }, regex: { type: 'boolean' } }, required: ['query'] } },
  { name: 'repo_read', description: 'Read a repository file. Without a range you get 400 lines from the top; the reply states the total and the line to continue from. Args: path, from, to.', parameters: { type: 'object', properties: { path: { type: 'string' }, from: { type: 'number' }, to: { type: 'number' } }, required: ['path'] } },
  { name: 'repo_write', description: 'Propose the COMPLETE new contents of one repository file. It does not apply: it queues for the user to approve, and is verified with tsc -b before it lands. Args: path, content, why.', parameters: { type: 'object', properties: { path: { type: 'string' }, content: { type: 'string' }, why: { type: 'string' } }, required: ['path', 'content', 'why'] } },
];

/** Read a repository file as it stands right now (for the diff before Apply). */
export async function repoCurrent(path: string, root = 'self'): Promise<string | null> {
  const r = await repoCall(`read?path=${encodeURIComponent(path)}&raw=1&root=${encodeURIComponent(root)}`);
  return r.ok ? String(r.body.text ?? '') : null;
}

/** v6.1.1 — Apply one queued repository write: ONE call that backs up, writes,
 *  typechecks, and rolls back if the check fails. A patch either compiles or
 *  never happened; on failure the compiler output becomes the crew's next task
 *  instead of the user's problem. */
export async function applyRepoWrite(jobId: string, taskId: string, writeId: string): Promise<string> {
  const job = jobs.find(j => j.id === jobId); const task = job?.tasks.find(t => t.id === taskId);
  const w = task?.pendingWrites?.find(x => x.id === writeId);
  if (!job || !task || !w) return 'That write is gone.';
  const setW = (patch: Partial<PendingRepoWrite>) => patchJob(jobId, j => ({ tasks: j.tasks.map(t => t.id !== taskId ? t : { ...t, pendingWrites: (t.pendingWrites ?? []).map(x => x.id === writeId ? { ...x, ...patch } : x) }) }));
  logJob(jobId, { kind: 'repo', taskId, text: `You approved a repository write: ${w.path} — ${w.why}` });
  const r = await repoCall('apply', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ path: w.path, content: w.content, root: job.settings.repoRoot ?? 'self' }) });
  if (!r.ok) {
    const err = String(r.body.error ?? r.status);
    setW({ status: 'failed', verify: err });
    logJob(jobId, { kind: 'error', taskId, text: `${w.path} refused: ${err}` });
    return `Write refused: ${err}`;
  }
  const passed = r.body.ok === true;
  const verify = `tsc -b: ${passed ? 'PASS' : 'FAIL'}${r.body.rolledBack ? ' — the file was restored to how it was' : ''}\n${String(r.body.verify ?? '').slice(0, 4000)}`;
  setW({ status: passed ? 'applied' : 'failed', verify });
  logJob(jobId, { kind: 'repo', taskId, text: passed
    ? `${w.path} applied and verified.`
    : `${w.path} did not typecheck and was rolled back. The error is on the task; hand it back to the crew.` });
  if (!passed) {
    // The crew gets the compiler's words, not a summary of them.
    patchJob(jobId, j => ({ tasks: j.tasks.map(t => t.id !== taskId ? t : {
      ...t, status: 'todo',
      detail: `${t.detail}\n\n[Your patch to ${w.path} was applied and REJECTED by tsc -b, then rolled back. Fix it and propose again. Compiler output:\n${String(r.body.verify ?? '').slice(0, 2000)}]`,
    }) }));
    requestAttention('hub', 'error', `${w.path} failed tsc — rolled back`);
  }
  return verify;
}
/** v6.4.2 (§10) — the user grants the authority the model could only request. */
export async function approveMemoryRequest(jobId: string, taskId: string, id: string): Promise<void> {
  const job = getJobs().find(j => j.id === jobId);
  const req = job?.tasks.find(t => t.id === taskId)?.pendingMemory?.find(x => x.id === id);
  if (!job || !req) return;
  const patch = (p: Partial<PendingMemoryApproval>) => patchJob(jobId, j => ({
    tasks: j.tasks.map(t => t.id !== taskId ? t : { ...t, pendingMemory: (t.pendingMemory ?? []).map(x => x.id === id ? { ...x, ...p } : x) }),
  }));
  try {
    if (req.kind === 'promote') {
      const r = await promoteEntryManually(req.path);
      patch({ status: r.ok ? 'approved' : 'failed', note: r.text });
      logJob(jobId, { kind: 'info', roleId: req.roleId, taskId, text: `You approved promotion of ${req.path} to Core. ${r.text}` });
    } else if (req.kind === 'authority' && req.authority) {
      const ok = await setMemoryAuthority(req.path, req.authority, { clearPromotionRequest: true });
      patch({ status: ok ? 'approved' : 'failed', note: ok ? `Marked ${req.authority}.` : 'That entry no longer exists.' });
      logJob(jobId, { kind: 'info', roleId: req.roleId, taskId, text: `You marked ${req.path} as ${req.authority}.` });
    } else {
      const out = await runMemoryCommand({ command: 'delete', path: req.path } as never, resolveScope({ kind: 'chat' }, 'You'));
      patch({ status: out.isError ? 'failed' : 'approved', note: out.text });
      logJob(jobId, { kind: 'info', roleId: req.roleId, taskId, text: `You approved deletion of ${req.path}.` });
    }
  } catch (e) {
    patch({ status: 'failed', note: e instanceof Error ? e.message : String(e) });
  }
  settleApprovalAttention(jobId);
}

export function rejectMemoryRequest(jobId: string, taskId: string, id: string): void {
  patchJob(jobId, j => ({
    tasks: j.tasks.map(t => t.id !== taskId ? t : { ...t, pendingMemory: (t.pendingMemory ?? []).map(x => x.id === id ? { ...x, status: 'rejected' } : x) }),
  }));
  settleApprovalAttention(jobId);
}

/** §10 — "clearing the queue clears the attention state". */
export function settleApprovalAttention(jobId: string): void {
  if (!getJobs().some(j => j.id === jobId)) return;
  const outstanding = getJobs().some(job => job.tasks.some(t =>
    (t.pendingWrites ?? []).some(w => w.status === 'pending')
    || (t.pendingMemory ?? []).some(m => m.status === 'pending')));
  if (!outstanding) {
    clearAttention('hub', 'repo-approval');
    clearAttention('hub', 'memory-approval');
  }
}

export function rejectRepoWrite(jobId: string, taskId: string, writeId: string): void {
  patchJob(jobId, j => ({ tasks: j.tasks.map(t => t.id !== taskId ? t : { ...t, pendingWrites: (t.pendingWrites ?? []).map(x => x.id === writeId ? { ...x, status: 'rejected' } : x) }) }));
}

// ── Tools for a role ─────────────────────────────────────────────────────────

function toolsForRole(job: HubJob, role: HubRole): SpeakerRunArgs['fileTools'] {
  const list: Array<{ name: string; description: string; parameters: unknown }> = [];
  if (job.codeJob) {
    /* v6.6.3 §24 — contained code jobs get the workspace tools ONLY: no live
       repo_* tools and no Project write tools, whatever the output setting. */
    /* v6.8.8.5 Gate A (A1): exactly the tools its workspace description names (hubJobWorkspace.ts): the copy's tools, and
       list_files / read_file only when the job has input files to read. search_sources searched Project sources, which a
       code job does not have, and is no longer offered here. */
    const names = jobWorkspace(job, role, scopedFiles(job, projectFor(job))).tools;
    /* Their descriptions say what they read here: the job's input files, not a Roundtable project and not the copy. */
    const inputsOnly: Record<string, string> = { list_files: "List this job's input files (files attached to the job, such as its brief), with their sizes. The repository copy is listed with workspace_list.", read_file: "Read one of this job's input files by exact name. The repository copy is read with workspace_read." };
    for (const t of BUILDER_TOOLS) if (names.includes(t.name)) list.push({ name: t.name, description: t.name === 'read_file' ? `${inputsOnly.read_file} ${t.description.replace(/^Read one file from this project by name\.\s*/, '')}` : inputsOnly[t.name] ?? t.description, parameters: t.parameters });
    list.push(...codeJobToolsFor(job, role));
    for (const t of toolsForRequest(role.model, SPEAKER_BASE[role.provider], { memory: true, writer: SPEAKER_LABEL[role.provider], sandboxedOnly: true })) {
      list.push(t as { name: string; description: string; parameters: unknown });
    }
    return list;
  }
  for (const t of BUILDER_TOOLS) if (t.name !== 'write_file') list.push({ name: t.name, description: t.description, parameters: t.parameters });
  if (role.canWrite && job.settings.output === 'project') for (const t of WRITE_TOOLS) if (t.name !== 'apply_patch') list.push(toolSchema(t) as { name: string; description: string; parameters: unknown });
  /* v6.6.6.4 Gate I — A STANDALONE JOB'S WRITERS CAN WRITE. Until now a job
     with Output = job workspace offered its writers no write tool at all
     (`write_file` required a Project), so the only way a Standalone file ever
     appeared was the v6.6.6.3 reply→file materialization. Writers now get the
     same write_file / edit_file, scoped to this job's own workspace. */
  if (role.canWrite && outputAuthorityFor(job) === 'job') {
    for (const t of WRITE_TOOLS) if (t.name !== 'apply_patch') {
      const schema = toolSchema(t) as { name: string; description: string; parameters: unknown };
      list.push({ ...schema, description: `${schema.description} Writes to THIS job's workspace (Standalone job files), never a Project.` });
    }
  }
  if (job.settings.output === 'repo') for (const t of REPO_TOOLS) if (t.name !== 'repo_write' || role.canWrite) list.push(t);
  for (const t of toolsForRequest(role.model, SPEAKER_BASE[role.provider], { memory: true, writer: SPEAKER_LABEL[role.provider], sandboxedOnly: true })) {
    list.push(t as { name: string; description: string; parameters: unknown });
  }
  return list;
}

function fileToolFor(job: HubJob, role: HubRole, task: HubTask) {
  return async (name: string, args: Record<string, unknown>): Promise<string> => {
    const proj = projectFor(job);
    const observe = (text: string) => patchJob(job.id, j => ({ tasks: j.tasks.map(t => t.id === task.id ? { ...t, observedWork: [...(t.observedWork ?? []), text].slice(-80) } : t) }));
    const readable = () => [...(task.repairFileNames ?? []), ...workerReadableNames(job.id, task.id)];
    const live = jobs.find(x => x.id === job.id) ?? job;
    if (live.codeJob) {
      if (name.startsWith('repo_') || name === 'write_file' || name === 'edit_file' || name === 'apply_patch') {
        return `Refused: this is a contained code job. Use the workspace_* tools on the fixed copy; the original repository is never written.`;
      }
      if (name.startsWith('workspace_')) {
        const r = await runWorkspaceToolForTask(live, role, task, name, args);
        recordToolAction(job.id, task.id, { at: Date.now(), kind: 'tool', name, ok: r.ok, detail: String(args.path ?? args.from ?? args.script ?? args.query ?? '').slice(0, 160) },
          { read: name === 'workspace_read' && args.path ? [String(args.path)] : [], changed: r.wrote ? [r.wrote] : [] });
        observe(`${name}${args.path ? ` ${String(args.path)}` : args.query ? ` ${JSON.stringify(String(args.query))}` : args.script ? ` ${String(args.script)}` : ''}${r.ok ? '' : ' (refused)'}.`);
        if (r.wrote) {
          patchJob(job.id, jj => ({ tasks: jj.tasks.map(t => t.id === task.id ? { ...t, producedFiles: [...new Set([...(t.producedFiles ?? []), r.wrote!])] } : t) }));
          logJob(job.id, { kind: 'write', roleId: role.id, taskId: task.id, text: `${role.name} ${name.replace('workspace_', '')} ${r.wrote} (contained copy)` });
          try {
            const diff = await snapshotDiff(job.id);
            updateCodeChange(job.id, c => ({
              files: diff.files, totals: diff.totals, diffText: diff.diffText,
              ...(c.diffHash && c.diffHash !== diff.hash ? { revision: c.revision + 1 } : {}),
              diffHash: diff.hash,
            }));
            persistWorkspaceFingerprint(job.id, task.id, diff.hash);
            updateJobLedger(job.id, { workspaceFingerprint: diff.hash });
            const saved = await saveLedger(job.id);
            if (!saved) {
              clearWorkspaceFingerprint(job.id, task.id);
              logJob(job.id, { kind: 'error', taskId: task.id, text: 'Workspace changed but the Build Ledger checkpoint could not be stored. Resume is blocked until storage works.' });
              requestAttention('hub', 'blocked', 'Build Ledger could not be stored after a workspace change');
              throw new Error('Build Ledger checkpoint failed after the workspace change. The live copy has the edit; the worker cannot continue until storage works.');
            }
          } catch (e) {
            if (e instanceof Error && /ledger checkpoint/i.test(e.message)) throw e;
            logJob(job.id, { kind: 'error', taskId: task.id, text: `Workspace fingerprint could not be refreshed: ${e instanceof Error ? e.message : String(e)}` });
            clearWorkspaceFingerprint(job.id, task.id);
            throw new Error(`Build Ledger checkpoint failed after the workspace change (${e instanceof Error ? e.message : String(e)}).`);
          }
        }
        return r.text;
      }
      if (name === 'job_report_write') {
        if (!role.canWrite) return `Refused: the ${role.name} role is read-only.`;
        const fileName = String(args.name ?? '').split('/').pop()?.replace(/[^\w.-]+/g, '_') ?? '';
        if (!fileName) return 'job_report_write needs a file name.';
        await putJobFile(job.id, { name: fileName, text: String(args.content ?? ''), role: 'generated' });
        patchJob(job.id, jj => ({ tasks: jj.tasks.map(t => t.id === task.id ? { ...t, producedFiles: [...new Set([...(t.producedFiles ?? []), fileName])] } : t) }));
        observe(`Wrote report ${fileName} to the job's files.`);
        logJob(job.id, { kind: 'write', roleId: role.id, taskId: task.id, text: `${role.name} wrote report ${fileName} (job files; repository untouched)` });
        return `Saved ${fileName} to this job's files.`;
      }
    }
    /* v6.6.3.1 Gate G — imported job inputs (immutable copies, e.g. a
       Roundtable BUILD_PLAN.md) are real files workers can list and read. */
    const liveJob = jobs.find(x => x.id === job.id) ?? job;
    const storedJobFiles = (name === 'list_files' || name === 'read_file') ? await listJobFiles(job.id).catch(() => []) : [];
    const inputs = storedJobFiles.filter(f => f.role === 'input');
    const jobOutputs = outputAuthorityFor(liveJob) === 'job'
      ? storedJobFiles.filter(f => f.role !== 'input' && readable().includes(f.name))
      : [];
    const provOf = (n: string) => liveJob.sourceProvenance?.find(pv => pv.fileName === n);
    if (name === 'list_files') {
      observe('Listed authorized sources.');
      /* v6.8.8.5 A1: a code job's files line already lists its input files. */
      const extra = (inputs.length && !liveJob.codeJob ? `\n\nJob input files (immutable copies; read with read_file):\n${inputs.map(f => { const pv = provOf(f.name); return `- ${f.name} (${f.text.length} chars${pv ? `, from Roundtable, sha256 ${pv.sha256.slice(0, 12)}` : ''})`; }).join('\n')}` : '')
        + (jobOutputs.length ? `\n\nJob workspace outputs (read with read_file):\n${jobOutputs.map(f => `- ${f.name} (${f.text.length} chars)`).join('\n')}` : '');
      return filesIndex(job, proj, role, readable()) + extra;
    }
    if (name === 'read_file') {
      const want = String(args.name ?? args.path ?? '');
      const input = inputs.find(f => f.name === want);
      const output = jobOutputs.find(f => f.name === want);
      if (output) {
        observe(`Read job workspace output ${output.name}.`);
        return readFileForTool([{ id: `joboutput:${output.name}`, name: output.name, text: output.text, bytes: output.text.length, addedAt: output.updatedAt } as unknown as ChatProject['files'][number]], [], args);
      }
      if (input && !scopedFiles(job, proj, readable()).some(f => f.name === want)) {
        const asFile = { id: `jobinput:${input.name}`, name: input.name, text: input.text, bytes: input.text.length, addedAt: input.updatedAt } as unknown as ChatProject['files'][number];
        observe(`Read job input ${input.name}.`);
        return readFileForTool([asFile], [], args);
      }
    }
    if (name === 'read_file') {
      // v6.1.1 — same paged reader as Projects and the Roundtable.
      const target = String(args.name ?? args.path ?? 'source');
      const result = readFileForTool(scopedFiles(job, proj, readable()), proj?.files ?? [], args);
      observe(`Read ${target}.`);
      return result;
    }
    if (name === 'search_sources') {
      /* v6.4.7 (§5) — the real worker file-tool path. `scopedFiles` already
         applies the job's authorization, so scope is unchanged; what changes is
         that a prepared source is navigated by its index. */
      const outcome = await searchPreparedProjectSources(
        scopedFiles(job, proj, readable()), String(args.query ?? ''), Number(args.limit) || 10, searchProjectSources,
      );
      const result = outcome.text;
      observe(`Searched authorized sources for ${JSON.stringify(String(args.query ?? ''))} (${outcome.path === 'prepared' ? 'prepared index' : outcome.path === 'mixed' ? 'prepared index + raw scan' : 'raw scan'}).`);
      return result;
    }
    if ((name === 'write_file' || name === 'edit_file') && outputAuthorityFor(liveJob) === 'job') {
      /* v6.6.6.4 Gate I — Standalone job workspace write. Same permission rule,
         same producedFiles lineage, same write log as every other write path. */
      if (!role.canWrite) return `Refused: the ${role.name} role is read-only in this crew. Tell the Lead what should change.`;
      const target = (String(args.name ?? args.path ?? '').split('/').pop() ?? '').replace(/[^\w.-]+/g, '_');
      if (!target) return `${name} needs a file name.`;
      const scopeRefusal = writeScopeRefusal(task, target);
      if (scopeRefusal) return scopeRefusal;
      const why = String(args.why ?? '').trim() || task.title;
      let nextText: string;
      const existing = (await listJobFiles(job.id).catch(() => [])).find(f => f.name === target && f.role !== 'input');
      if (name === 'write_file') {
        nextText = String(args.content ?? '');
        if (!nextText) return 'write_file needs content.';
      } else {
        if (!existing) return `No job file called "${target}". Use write_file to create it.`;
        const applied = applyV4A(existing.text, String(args.diff ?? ''));
        if (applied.problem) return `Could not apply the patch: ${applied.problem}`;
        nextText = applied.text;
      }
      await putJobFile(job.id, { name: target, text: nextText, role: 'generated' });
      patchJob(job.id, jj => ({ tasks: jj.tasks.map(t => t.id === task.id ? { ...t, producedFiles: [...new Set([...(t.producedFiles ?? []), target])] } : t) }));
      observe(`${existing ? 'Revised' : 'Created'} job file ${target}.`);
      logJob(job.id, { kind: 'write', roleId: role.id, taskId: task.id, text: `${role.name} ${existing ? 'revised' : 'created'} ${target} (job workspace) — ${why}` });
      return `${existing ? 'Revised' : 'Created'} ${target} in this job's workspace. Done — reply now, do not re-read to verify.`;
    }
    if (name === 'write_file' || name === 'edit_file') {
      if (!role.canWrite) return `Refused: the ${role.name} role is read-only in this crew. Tell the Lead what should change.`;
      if (!proj) return 'Refused: this job has no project.';
      const target = String(args.name ?? '').split('/').pop() ?? '';
      if (!target) return `${name} needs a file name.`;
      const scopeRefusal = writeScopeRefusal(task, target);
      if (scopeRefusal) return scopeRefusal;
      const why = String(args.why ?? '').trim() || task.title;
      let nextText: string;
      if (name === 'write_file') {
        nextText = String(args.content ?? '');
        if (!nextText) return 'write_file needs content.';
      } else {
        const f = proj.files.find(x => x.name === target);
        if (!f) return `No project file called "${target}". Use write_file to create it.`;
        const applied = applyV4A(f.text, String(args.diff ?? ''));
        if (applied.problem) return `Could not apply the patch: ${applied.problem}`;
        nextText = applied.text;
      }
      const { files, created, refused } = applyFileWrite(proj.files, target, nextText, `${SPEAKER_LABEL[role.provider]} (${role.name})`, why);
      if (refused) return refused;
      setProjects(prev => prev.map(p => p.id === proj.id ? { ...p, files, updatedAt: Date.now() } : p));
      recordHubProjectWrite(job.id, task.id, target, created);
      observe(`${created ? 'Created' : 'Revised'} Project file ${target}.`);
      logJob(job.id, { kind: 'write', roleId: role.id, taskId: task.id, text: `${role.name} ${created ? 'created' : 'revised'} ${target} — ${why}` });
      logWork({ kind: 'run', provider: role.provider, model: role.model, tool: name, title: `${role.name} ${created ? 'created' : 'revised'} ${target}`, detail: why, ok: true });
      return `${created ? 'Created' : 'Applied to'} ${target}. Previous version kept. Done — the app has applied it; reply now, do not re-read to verify.`;
    }
    if (name.startsWith('repo_')) {
      const rootQ = `&root=${encodeURIComponent(job.settings.repoRoot ?? 'self')}`;
      if (name === 'repo_list') {
        const r = await repoCall(`list?dir=${encodeURIComponent(String(args.dir ?? ''))}${rootQ}`);
        return r.ok ? String(r.body.text ?? '') : `repo_list failed: ${String(r.body.error ?? r.status)}`;
      }
      if (name === 'repo_search') {
        const r = await repoCall(`search?q=${encodeURIComponent(String(args.query ?? ''))}&regex=${args.regex ? 1 : 0}${rootQ}`);
        return r.ok ? String(r.body.text ?? '') : `repo_search failed: ${String(r.body.error ?? r.status)}`;
      }
      if (name === 'repo_read') {
        const r = await repoCall(`read?path=${encodeURIComponent(String(args.path ?? ''))}&from=${Number(args.from ?? 0) || 0}&to=${Number(args.to ?? 0) || 0}${rootQ}`);
        return r.ok ? String(r.body.text ?? '') : `repo_read failed: ${String(r.body.error ?? r.status)}`;
      }
      if (name === 'repo_write') {
        if (!role.canWrite) return `Refused: the ${role.name} role is read-only.`;
        const path = String(args.path ?? '').trim(); const content = String(args.content ?? ''); const why = String(args.why ?? '').trim() || task.title;
        if (!path || !content) return 'repo_write needs path and content.';
        const guard = await repoCall(`can-write?path=${encodeURIComponent(path)}${rootQ}`);
        if (!guard.ok) return `Refused: ${String(guard.body.error ?? guard.status)}`;
        const w: PendingRepoWrite = { id: `w_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 5)}`, path, content, why, status: 'pending', at: Date.now() };
        patchJob(job.id, j => ({ tasks: j.tasks.map(t => t.id === task.id ? { ...t, pendingWrites: [...(t.pendingWrites ?? []), w] } : t) }));
        logJob(job.id, { kind: 'repo', roleId: role.id, taskId: task.id, text: `${role.name} proposed a repository write: ${path} — ${why}. Waiting for your approval.` });
        observe(`Proposed repository write ${path}; awaiting approval.`);
        requestAttention('hub', 'repo-approval', `${role.name}: repo write ${path}`);
        return `Queued: ${path} is waiting for the user to approve; it will be applied and verified (tsc -b) then. Continue; do not re-propose it.`;
      }
    }
    /* ── v6.4.2 (§10) — THE AUTHORITY GATE, NOT A WRITE GATE ─────────────────
       Everything the job was approved to do still runs card-free: Run memory,
       run notes, ordinary Project observations. Only the acts that would turn a
       model's own statement into approved truth, or destroy an entry, are held
       here for the user.

       This deliberately does NOT change `resolveScope`. The Hub's memory
       hierarchy (own run tier + parent Project + Core) is v6.4 truth that §3
       preserves and a regression test pins; consent is a Hub concern layered
       above it, so tightening the UX cannot silently re-cut the read boundary. */
    if (name === 'memory') {
      const command = String(args.command ?? '');
      const path = String(args.path ?? '').trim();
      const wanted = String(args.authority ?? '').trim();
      const runRoot = `/memories/run/${job.id}`;
      const queue = (kind: MemoryApprovalKind, authority?: MemoryAuthority): string => {
        const req: PendingMemoryApproval = {
          id: `m_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 5)}`,
          kind, path, authority, why: String(args.summary ?? '').trim() || task.title,
          roleId: role.id, roleName: role.name, status: 'pending', at: Date.now(),
        };
        patchJob(job.id, j => ({ tasks: j.tasks.map(t => t.id === task.id ? { ...t, pendingMemory: [...(t.pendingMemory ?? []), req] } : t) }));
        logJob(job.id, { kind: 'info', roleId: role.id, taskId: task.id, text: `${role.name} asked the user to ${kind === 'promote' ? 'promote' : kind === 'delete' ? 'delete' : `mark ${authority}`} ${path}.` });
        requestAttention('hub', 'memory-approval', `${role.name}: ${kind} ${path.split('/').pop() ?? path}`);
        return kind;
      };
      if (command === 'promote' && path) {
        queue('promote');
        return `Promotion to Core is the user's call. ${path} is queued in the Hub approval tray with your reason; nothing was copied. `
          + 'Carry on with the task and do not re-propose it.';
      }
      if (command === 'delete' && path && !path.startsWith(`${runRoot}/`) && path !== runRoot) {
        queue('delete');
        return `Deleting outside this run's own memory is the user's call. ${path} is queued in the Hub approval tray; nothing was deleted. Continue.`;
      }
      if (wanted && USER_AUTHORITIES.has(wanted) && path) {
        // The write itself still proceeds (and lands as a proposal, per v6.4 G2);
        // what is queued is the elevation the model asked for and cannot grant.
        queue('authority', wanted as MemoryAuthority);
      }
    }
    return runClientTool({
      name, args, provider: role.provider, providerLabel: SPEAKER_LABEL[role.provider], model: role.model,
      surface: { kind: 'run', id: job.id, parent: { kind: 'project', id: job.projectId }, readAll: job.settings.readAll },
    });
  };
}

/** v6.8 — owner-readable ledger notes for Hub protocol operations; each paid turn stays its own row. */
const HUB_OPERATION_NOTE: Record<string, string> = {
  planning: 'Planning',
  'planning-repair': 'Planning · bounded protocol repair',
  verifier: 'Planning · source-blind verifier',
  'verifier-repair': 'Planning · bounded verifier repair',
};

const PROMPT_KEEP = 24_000;   // enough to read; not enough to bloat the job store
const LIVE_KEEP = 12_000;

/** v6.8.7.5 Gate 1 — the store hubThread.ts and hubCommands.ts act through. */
export const hubThreadStore: import('./hubThread').ThreadStore = { get: id => jobs.find(j => j.id === id), all: () => jobs, patch: (id, fn) => patchJob(id, fn) };
type HubTurnOptions = {sourceBlind?:boolean;/** v6.8.7.5 Gate 7 corrective 3: send no tool schemas at all (file tools, ask_owner, hosted tools). */noTools?:boolean;maxOutputTokens?:number;extraBudget?:import('./inferenceBroker').BudgetRef;economicTask?:HubTask;protocolJson?:boolean;
    /** v6.8.7.5 Gate 1 — explicit tool-round bound for this turn (a one-round side turn); absent = the job's limits (hubJobLimits). */
    maxToolRounds?:number;
    /** v6.8.8.5 Gate L — the Hub's own count of this turn's tool calls (hubJobLimits TurnBudget); the engine's bound sits above it. */
    budget?:import('./hubJobLimits').TurnBudget;
    /** v6.8 — the concrete paid operation (`planning`, `planning-repair`, `verifier`, `verifier-repair`): becomes the canonical EconomicRequest stage and ledger provenance. */
    operation?:{stage:string;parent?:string;reason?:string};
    /** v6.8.8.5 session 2 (Gate R, R4): the tools this turn offers the seat, by name (set by runHubWorkerTurn; recorded on
     *  the task, the ledger row and the export). */
    offered?:string[]};
/** v6.8.7.5 Gate 1 — every Hub turn opens a conversation turn (hubThread.openHubTurn): queued owner notes open it,
 *  steer notes ride its tool results, ask_owner waits inside it. A failed turn hands its queued notes back. */
export async function runHubWorkerTurn(
  deps: HubEngineDeps, job: HubJob, role: HubRole, task: HubTask | null, system: string, user: string, signal: AbortSignal,
  traceKind: 'planning' | 'worker' | 'review' = 'worker',
  options:HubTurnOptions={},
): Promise<{ text: string; usd: number; requests?: Array<{ id: string; providerRequestId?: string }> }> {
  const worker = !!task && traceKind === 'worker';
  /* v6.8.8.5 Gate L (L3) — a task's work runs in turns under the job's limits; a turn that reaches one continues, it is never discarded. */
  if (worker && options.maxToolRounds == null && !options.budget) return runTaskTurns(deps, job, role, task!, system, user, signal, options);
  /* The Lead's planning turn has the same call budget and is told when it nears the end (it answers in one turn). */
  if (traceKind === 'planning' && !task && options.maxToolRounds == null && !options.budget && !options.sourceBlind && !options.noTools)
    options = { ...options, budget: new TurnBudget(jobLimits(job).toolCallsPerTurn, 1, 1) };
  const leadTalking = !task && (role.kind === 'lead' || job.roles.length === 1) && !options.operation?.stage.startsWith('verifier');
  const turn = openHubTurn(hubThreadStore, { jobId: job.id, role, task, conversational: !options.sourceBlind && (worker || leadTalking), offerAskOwner: askOwnerOffer({ worker, hostedShell: worker && taskNeedsExecution(job, task) }).offered });
  /* v6.8.8.5 session 2 (Gate R, R4): Ty asked "how do I see what tools are enabled for them?". Each turn records the tools
     it offered (the file and workspace tools, check_my_work, ask_owner, and the seat's hosted tools) and the tools the seat
     used, on the task (the card), on each ledger row of the turn, and in the diagnostics export. */
  const offered = offeredToolNames(job, role, task, traceKind, options, turn);
  const startedAt = Date.now();
  const recordTurn = (ok: boolean) => {
    if (!task) return;
    const used = [...new Set((jobs.find(j => j.id === job.id)?.tasks.find(t => t.id === task.id)?.toolLog ?? []).filter(x => x.at >= startedAt).map(x => x.name))];
    const rec = { at: startedAt, roleId: role.id, model: role.model, kind: options.operation?.stage ?? traceKind, offered, used, ok };
    patchJob(job.id, j => ({ tasks: j.tasks.map(t => t.id === task.id ? { ...t, turnTools: [...(t.turnTools ?? []), rec].slice(-24) } : t) }));
  };
  try { const r = await runHubWorkerTurnInner(deps, job, role, task, system, user + turn.prefix, signal, traceKind, { ...options, offered }, turn); turn.close(true); recordTurn(true); return r; }
  catch (error) { turn.close(false); recordTurn(false); throw error; }
}
/** v6.8.8.5 session 2 (Gate R, R4): the tools a turn offers, by name, from the same functions that build its request. */
function offeredToolNames(job: HubJob, role: HubRole, task: HubTask | null, traceKind: 'planning' | 'worker' | 'review', options: HubTurnOptions, turn: import('./hubThread').HubTurnHandle): string[] {
  const hosted = Object.entries(role.tools ?? {}).filter(([, on]) => on === true).map(([id]) => `${id} (hosted)`);
  if (options.sourceBlind || options.noTools) return hosted;
  const file = (toolsForRole(job, role) ?? []).map(t => t.name);
  const self = !options.sourceBlind && task && offersSelfCheck(job, role, task, traceKind) ? [checkMyWorkSchema().name] : [];
  const ask = (turn.tools([]) ?? []).map(t => (t as { name: string }).name);
  return [...new Set([...file, ...self, ...ask, ...hosted])];
}
/**
 * v6.8.8.5 Gate L (L3) — a task's work, in turns under the job's limits (hubJobLimits). Each turn has a call budget the
 * Hub counts; the seat is told it, and told when it nears the end. A turn that reaches a per-turn limit (its calls, the
 * engine's rounds, the output limit, a stall) ends with what it has: a usable report that names nothing remaining is the
 * task's result; otherwise the task continues in a new turn from the report, or from what the turn read. Only the owner's
 * limits stop it: money (the broker refuses the request), and turns per task (TaskTurnsSpentError: the owner decides).
 */
async function runTaskTurns(
  deps: HubEngineDeps, job: HubJob, role: HubRole, task: HubTask, system: string, user: string, signal: AbortSignal, options: HubTurnOptions,
): Promise<{ text: string; usd: number; requests?: Array<{ id: string; providerRequestId?: string }> }> {
  const limits = jobLimits(jobs.find(j => j.id === job.id) ?? job);
  const live = () => jobs.find(j => j.id === job.id)?.tasks.find(t => t.id === task.id);
  const keep = (patch: Partial<HubTask>) => { if (!signal.aborted) patchJob(job.id, j => ({ tasks: j.tasks.map(t => t.id === task.id ? { ...t, ...patch } : t) })); };
  let carry: TurnCarry | undefined = live()?.turnCarry ?? task.turnCarry;
  let usd = 0; const requests: Array<{ id: string; providerRequestId?: string }> = [];
  /* v6.8.8.5 session 4 (Gate 0.2): the owner accepted what is written. The task settles from its latest report (its
     result), with no model turn and no spend, and goes on to its checks as a finished turn does. */
  const accepted = live()?.acceptWritten ?? task.acceptWritten;
  if (accepted) {
    const text = carry?.notes.at(-1) ?? String(live()?.result ?? task.result ?? '');
    keep({ turnCarry: undefined, acceptWritten: undefined, acceptedAsWritten: true, holdpoint: undefined });
    logJob(job.id, { kind: 'info', roleId: role.id, taskId: task.id, text: `${role.name}: "${task.title}" accepted as written by you; it goes to its checks from its latest report, with no model turn.` });
    return { text, usd: 0 };
  }
  for (;;) {
    const turnNo = (carry?.turns ?? 0) + 1;
    if (turnNo > limits.turnsPerTask) throw new TaskTurnsSpentError(carry?.turns ?? 0, carry?.calls.length ?? 0);
    const budget = new TurnBudget(limits.toolCallsPerTurn, turnNo, limits.turnsPerTask);
    keep({ turnsUsed: turnNo });
    const jobNow = jobs.find(j => j.id === job.id) ?? job, taskNow = live() ?? task;
    let text = '', ended: ReturnType<typeof turnEndOf> = null;
    try {
      const r = await runHubWorkerTurn(deps, jobNow, role, taskNow, system, user + (carry ? carryText(carry, limits) : ''), signal, 'worker', { ...options, budget });
      text = r.text; usd += r.usd; requests.push(...(r.requests ?? []));
    } catch (error) {
      ended = signal.aborted ? null : turnEndOf(error);
      if (!ended) {
        /* Stopped for the owner mid-turn (a wallet or the spend limit refused the next request): what the turn read is kept,
           so the task continues from it when he raises the limit. */
        if (!signal.aborted && budget.used > 0) {
          const kept = judgeTurn({ text: String((error as { partialText?: string }).partialText ?? ''), budget, ended: 'interrupted', prior: carry });
          if (!kept.done) keep({ turnCarry: storedCarry(kept.carry) });
        }
        throw error;
      }
      text = String((error as { partialText?: string }).partialText ?? '');
    }
    const verdict = judgeTurn({ text, budget, ended: ended ?? undefined, prior: carry });
    /* Gate 0.1: what the report leaves for other tasks and the Lead travels on, whether or not the task is done. */
    const later = usableNotes(text) ? remainingItems(text).later : [];
    if (verdict.done) {
      keep({ turnCarry: undefined, ...(later.length ? { laterNotes: later } : {}) });
      return { text, usd, ...(requests.length ? { requests } : {}) };
    }
    carry = verdict.carry;
    /* Gate 0.6: a continued task's stored result is its latest report (before, it stayed the first turn's). */
    keep({ turnCarry: storedCarry(carry), ...(usableNotes(text) ? { result: text.trim(), laterNotes: later } : {}) });
    const kept = usableNotes(text) ? 'its report' : 'what it read';
    logJob(job.id, { kind: 'info', roleId: role.id, taskId: task.id, text: `${role.name}: turn ${turnNo} of ${limits.turnsPerTask} on "${task.title}" ${turnEndWords(carry.why)} after ${budget.used} tool call${budget.used === 1 ? '' : 's'}. LocAI kept ${kept} and continues the task in a new turn.` });
    /* Gate 0.1: a writing task that changed files and then changed none in IDLE_TURNS_STOP turns in a row is going round
       (job_mx7mlc44_6mv6's turns 6 to 8: searches only, REMAINING each time). It stops for the owner, with the choices. */
    if ((carry.idle ?? 0) >= IDLE_TURNS_STOP && turnNo < limits.turnsPerTask) throw new TaskTurnsSpentError(carry.turns, carry.calls.length, true);
  }
}
const usableNotes = (text: string) => text.replace(/\s+/g, ' ').trim().length >= 60;

async function runHubWorkerTurnInner(
  deps: HubEngineDeps, job: HubJob, role: HubRole, task: HubTask | null, system: string, user: string, signal: AbortSignal,
  traceKind: 'planning' | 'worker' | 'review', options:HubTurnOptions, turn: import('./hubThread').HubTurnHandle,
): Promise<{ text: string; usd: number; requests?: Array<{ id: string; providerRequestId?: string }> }> {
  if (role.resource === 'ollama') {
    throw new Error('Local Scribe is retired; LocAI no longer runs local models. Reassign this seat to a cloud worker.');
  }
  const resuming = !!task?.note?.includes('truncated');
  const geminiHistory = role.provider === 'gemini' && resuming ? task?.geminiTurns ?? [] : [];
  // A new Gemini conversation is never reconstructed from the UI's clipped tail.
  const prior = resuming ? (role.provider === 'gemini' ? geminiHistory.map(t => t.assistant).join('') : task?.live ?? '') : '';
  const conversationKey = `hub:${job.id}:${role.id}:${task?.id ?? traceKind}`;
  const newTurnId = task ? `${task.id}:${task.attempts ?? 0}:${geminiHistory.length}` : undefined;
  const continueText = 'Continue from the cutoff without repeating or restarting. Preserve completed file changes.';
  let text = prior; let usd = 0; let finishReason = '';
  const deliveredByRequest=new Map(getLedger().filter(r=>r.jobId===job.id&&r.economicRequestId).map(r=>[r.economicRequestId!,r.usd]));
  /* v6.1.2 — the assembled turn is recorded before it is sent, and the reply is
     written back as it streams (throttled: a patch per token would re-render the
     board on every frame and persist the job store just as often). */
  const patchTask = (patch: Partial<HubTask>) => {
    if(signal.aborted)return;
    if (!task) return;
    patchJob(job.id, j => ({ tasks: j.tasks.map(t => t.id === task.id ? { ...t, ...patch } : t) }));
  };
  patchTask({
    prompt: `── SYSTEM ──\n${system}\n\n── TASK ──\n${user}`.slice(0, PROMPT_KEEP),
    /* v6.8.8.5 Gate L: a continuation turn keeps the task's tool log; only a task's first turn starts it empty. */
    live: '', activity: 'thinking', ...(options.budget && options.budget.turnNo > 1 ? {} : { toolLog: [] }),
  });
  let lastFlush = 0;
  const audio = job.settings.audioSource;
  const consumesAudio = !!audio && taskConsumesAudio(job, task);
  /* GPT-Audio-1.5 is not a general text worker. This guard reads the ACTUAL
     turn payload and runs before deps.runTurn/provider dispatch. Planning
     normally reassigns this case to a text worker; manual/stale plans fail
     closed here rather than buying a provider 400. */
  if (task && workerRequiresAudioEachRequest(role) && !consumesAudio) {
    throw new Error(`${role.provider} ${role.model} requires audio on every request, but “${task.title}” is text-only. Assign a text-capable worker before Run; no provider request was sent.`);
  }
  if (consumesAudio) {
    const compatibility = resolveAudioCompatibility({ provider: role.provider, model: role.model }, { format: audio.format, hasRange: audio.startSeconds > 0 || audio.endSeconds < audio.durationSeconds, clipMaterialized: audio.materialized });
    if (!compatibility.ok) throw new Error(compatibility.reason);
    /* §16/§17.3 — exact preflight BEFORE fetch: derivative, range, policy,
       proven worker, proven transport. The transport for a GPT worker is
       resolved from the shared routing table, so a future non-Chat-Completions
       branch is blocked here rather than silently used. */
    const { roundtableTransportFor } = await import('./senders');
    const route = role.provider === 'gpt' ? roundtableTransportFor('gpt', { apiKey: '', openaiKey: '', geminiKey: '', kimiKey: '', claudeKey: '', deepseekKey: '', zaiKey: '', alibabaKey: '', alibabaApiBase: '' }).wire : undefined;
    const pre = audioWorkerPreflight({ worker: { provider: role.provider, model: role.model }, audio, policy: policyForGoal(job.goal), transport: route });
    if (!pre.ok) { emitHubEvent(job.id, 'task.failed', { reason: `audio preflight: ${pre.blocks[0].slice(0, 180)}` }); throw new Error(pre.blocks.join(' ')); }
  }
  const firstContent = consumesAudio && audio
    ? [{ type: 'text', text: user }, audioContentPart(audio.payloadBase64, audio.format)]
    : user;
  /* v6.6.6.4 Gate E — the role's durable requested config goes through the
     exact model contract and then the SAME production resolver every other
     surface uses. Nothing is hand-built; a field the contract cannot honour is
     dropped with its reason and recorded, so no receipt claims it was sent. */
  const economicTask=task??options.economicTask;
  const budgetRefs = [
    {id:`hub:${job.id}:job`,mode:job.settings.spendPosture?.mode,ceilingUsd:spendingAuthority(job).enforcedJobCeilingUsd,committedUsd:job.totalUsd,legacyTaskUsd:Object.fromEntries(job.tasks.map(t=>[t.id,t.spendUsd])),legacyRoleUsd:job.spendByRole},
    ...(task?.workerOverride?.wallet ? [{id:task.workerOverride.wallet.id,ceilingUsd:task.workerOverride.wallet.ceilingUsd,committedUsd:Math.max(0,task.spendUsd-task.workerOverride.wallet.spentBefore)}] : role.ceilingUsd>0 ? [{id:`hub:${job.id}:role:${role.id}`,ceilingUsd:role.ceilingUsd,committedUsd:job.spendByRole[role.id]??0}] : []),
    ...(options.extraBudget?[options.extraBudget]:[]),
    ...(job.integrationBatch?[{id:`hub:integration-batch:${job.integrationBatch.batchId}`,mode:'hard' as const,ceilingUsd:job.integrationBatch.batchCeilingUsd}]:[]),
  ].map(ref=>({...ref,allowUnknownPricing:spendingAuthority(job).generalUnknownApproved,ownerLease:controllers.get(job.id)?.lease,
    provenance:{taskClass:role.kind,operation:options.operation?.stage ?? (task && isRepairHelper(task)?'artifact-repair':traceKind),...(options.operation?{operation:options.operation.stage,...(options.operation.parent?{parentOperation:options.operation.parent}:{}),...(options.operation.reason?{operationReason:options.operation.reason.slice(0,300)}:{})}:{}),jobId:job.id,taskId:economicTask?.id,attemptId:economicTask?peekLedger(job.id)?.tasks[economicTask.id]?.attempts.at(-1)?.id:undefined,logicalRoleId:economicTask?.roleId,executionRoleId:role.id,executionEpoch:controllers.get(job.id)?.lease.epoch}}));
  await hydrateBudgets(budgetRefs);
  const remaining=Math.min(Infinity,...budgetRefs.map(ref=>budgetSnapshot(ref).remainingUsd));
  const requestMessages=role.provider==='gemini'&&geminiHistory.length
    ? [...geminiHistory.flatMap(t=>[{role:'user' as const,content:t.user},{role:'assistant' as const,content:t.assistant}]),{role:'user' as const,content:continueText}]
    : [{role:'user' as const,content:firstContent},...(prior?[{role:'assistant' as const,content:prior},{role:'user' as const,content:continueText}]:[])];
  /* v6.8.7.5 Gate 5 — check_my_work: a producer may run its task's own free checks inside the turn (hubSelfCheck.ts). */
  const selfCheck=!options.sourceBlind&&task&&offersSelfCheck(job,role,task,traceKind)?selfChecker(()=>selfCheckTask(job.id,task.id,signal)):null;
  const requestFileTools=options.sourceBlind||options.noTools||consumesAudio&&role.provider==='gpt'?undefined:turn.tools([...(toolsForRole(job,role)??[]),...(selfCheck?[checkMyWorkSchema()]:[])]);
  // Reserve all assembled text and schema bytes, uncached, before allocating output.
  // Serialized keys/punctuation are included conservatively even where not billed.
  /* v6.8.8.5 session 4 (Gate 0.4): the bound is from the UTF-8 bytes of what the Hub assembles (a token is at least one
     byte), as the broker's own bound has been since v6.8.2.1 (billingEnvelope.ts). It was 4 × characters: four tokens a
     character, so job_mx7mlc44_6mv6's turn 8 (a first request of 24,845 tokens) was bounded at $2.17 of input and refused
     with $1.79 left, where its turns cost $0.16 to $0.52. The provider's wire body is larger than what is assembled here
     (its own structure, and JSON escaping of quotes, backslashes and newlines, which at most doubles such a byte), and the
     broker bounds THAT body: so twice the bytes plus 8,192 for structure. A bytes-only bound let this allowance pass what
     the broker then refused on the wire (CI run 47208138835: four spend tests). The broker stays the authority. */
  const inputTokenUpperBound=2*new TextEncoder().encode(JSON.stringify({system,messages:requestMessages,tools:requestFileTools,hostedTools:role.tools,model:role.model})).length+8192;
  /* v6.8.8.4 Gate C (C7): the call's class sets its output reservation (hubModelContract.ts OUTPUT_CAP_BY_CLASS), and a
     check-script or review turn asks for low effort: it writes a script or verdicts, not the work. */
  const taskClass:HubTaskClass=traceKind==='review'?'review':traceKind==='planning'?(/verif|script/i.test(String((options as {operation?:{stage?:string}}).operation?.stage??''))?'check-script':'planning'):job.codeJob?'code-edit':'generation';
  const classConfig=taskClass==='check-script'||taskClass==='review'?{...role.requestedModelConfig,effort:'low' as const}:role.requestedModelConfig;
  const request=resolveHubRequest(registryKeyFor(role.provider),role.model,classConfig,
    budgetRefs.length?{remainingUsd:remaining,inputTokenUpperBound}:undefined,{taskClass,requiredOutputTokens:task?.outputRequirement?.minimumTokens,mustBeBounded:!spendingAuthority(job).generalUnknownApproved});
  const outputRequirement=task&&traceKind==='worker'?taskOutputRequirement(job,role,task):undefined;
  if(outputRequirement?.channel==='response'){
    const ref=budgetRefs.find(b=>budgetSnapshot(b).remainingUsd===remaining)??budgetRefs[0];
    const rates=canonicalTextRates(role.provider,role.model,inputTokenUpperBound,{fast:request.admitted.speed==='fast'})?.rates;
    const inputUsd=rates?inputTokenUpperBound*Math.max(rates.input,('cacheWrite' in rates?rates.cacheWrite:0)??0,('cacheWrite1h' in rates?rates.cacheWrite1h:0)??0)/1e6:undefined;
    const admitted=rates&&inputUsd!=null?Math.min(request.production.maxTokens??Infinity,Math.max(0,Math.floor((remaining-inputUsd)*1e6/rates.output))):request.production.maxTokens;
    if(admitted!=null&&admitted<outputRequirement.minimumTokens){const requiredUsd=rates&&inputUsd!=null?inputUsd+outputRequirement.minimumTokens*rates.output/1e6:Infinity;
      throw new OutputAllowanceError(outputRequirement.minimumTokens,admitted,remaining,requiredUsd,ref.ceilingUsd,ref.id,outputRequirement.basis);
    }
  }

  if(Number.isFinite(remaining) && canonicalTextRates(role.provider,role.model,inputTokenUpperBound,{fast:request.admitted.speed==='fast'})) {
    const cap=request.production.maxTokens;
    const rates=canonicalTextRates(role.provider,role.model,inputTokenUpperBound,{fast:request.admitted.speed==='fast'})!.rates;
    const inputRate=Math.max(rates.input,('cacheWrite' in rates?rates.cacheWrite:0)??0,('cacheWrite1h' in rates?rates.cacheWrite1h:0)??0);
    const minimum=inputTokenUpperBound*inputRate/1e6+Math.max(1,cap??1)*rates.output/1e6;
    if(!cap || cap<1 || minimum>remaining+1e-9){const ref=budgetRefs.find(b=>budgetSnapshot(b).remainingUsd===remaining)!;throw new BudgetExceededError(remaining,minimum,ref.ceilingUsd,ref.id);}
  }


  if (task) {
    patchTask({ requestConfig: {
      requested: request.requested, admitted: request.admitted, dropped: request.dropped,
      sent: { speed: request.admitted.speed, temperature: request.production.temperature, effort: request.production.effort, thinkingMode: request.production.thinkingMode, thinkingBudget: request.production.thinkingBudget || undefined, maxTokens: request.production.maxTokens },
      provider: role.provider, model: role.model, at: Date.now(),
    } });
  }
  for (const d of request.dropped) logJob(job.id, { kind: 'info', roleId: role.id, taskId: task?.id, text: `${role.name}: ${d.field} ${JSON.stringify(d.value)} not sent to ${role.model} — ${d.reason}` });
  if(isRemoteLaneJob(job)&&traceKind==='worker'&&!taskNeedsExecution(job,task))throw new ProviderExecutionError({provider:registryKeyFor(role.provider),environmentId:job.codeJob?.remote?.environmentId??'unknown',stage:'environment-selection',failureClass:'invalid-config',retryable:false,requestStarted:false,message:'Remote code job requires explicit hosted execution configuration; chat/local fallback refused.'});
  if(taskNeedsExecution(job,task)&&task&&traceKind==='worker'){const contract=hubExecutionContract(job,role,task);const resolved=resolveExecutionEnvironment(registryKeyFor(role.provider),role.model,'hub',contract.requirements,contract.config!.environmentId,contract.config!.allowance?.network);if(!resolved.environment)throw new ProviderExecutionError({provider:registryKeyFor(role.provider),environmentId:contract.config!.environmentId,stage:'environment-selection',failureClass:'invalid-config',retryable:false,requestStarted:false,message:`Execution capability mismatch: ${resolved.missing.join(', ')}`});if(isRemoteLaneJob(job)){const problem=remoteLaneProblem(job);if(problem||resolved.environment.id!==job.codeJob?.remote?.environmentId)throw new ProviderExecutionError({provider:registryKeyFor(role.provider),environmentId:resolved.environment.id,stage:'environment-selection',failureClass:'invalid-config',retryable:false,requestStarted:false,message:problem??`Remote-verified jobs run only in ${job.codeJob?.remote?.environmentId}, the environment approved for source egress.`});}}
  /* v6.8.4.3 D1 — remote-verified jobs swap the contained copies for ONE launcher-built transfer and ONE returned checkpoint. */
  const contained = taskNeedsExecution(job,task) && job.codeJob && task && traceKind === 'worker' ? (isRemoteLaneJob(job) ? await remoteExecutionCopies(job, role, task, signal) : await containedExecutionCopies(job, role, task)) : undefined;
  /* v6.8.7.5 Gate 7 corrective 2, item 10 — before a remote worker call is sent: what it carries and its estimate, from the
     request just built, shown in the conversation and checked against what is left under the job's ceiling. */
  if (contained && task && isRemoteLaneJob(job)) {
    const live = jobs.find(j => j.id === job.id) ?? job;
    const preview = remoteCallPreview({ taskId: task.id, roleId: role.id, provider: role.provider, model: role.model, environmentId: job.codeJob?.remote?.environmentId ?? '',
      promptChars: system.length + JSON.stringify(requestMessages).length + JSON.stringify(requestFileTools ?? []).length,
      fileBytes: contained.files.map(f => f.dataBase64 ? Math.floor(f.dataBase64.length * 3 / 4) : f.text.length),
      maxAgentTokens: executionAllowance(hubExecutionContract(job, role, task).config?.allowance).maxAgentTokens, jobCeilingUsd: live.settings.jobCeilingUsd, jobSpentUsd: live.totalUsd });
    patchJob(job.id, j => ({ remoteCalls: [...(j.remoteCalls ?? []), preview].slice(-40) }));
    logJob(job.id, { kind: preview.sent ? 'info' : 'error', roleId: role.id, taskId: task.id, text: remoteCallLine(preview) });
    if (!preview.sent) throw new RemoteCallLimitError(preview);
  }
  const owner=controllers.get(job.id);if(owner)await assertJobLease(owner.lease);
  signal.throwIfAborted();
  const requestsBeforeTurn=new Set(budgetSnapshot(budgetRefs[0]).requests.map(r=>r.id));
  /* v6.8.7.5 Gate 6c — the one place the Hub sends provider requests: held open as `hub` until it settles (success or
     failure), so the always-on polls give way during a Hub run. Counting never delays, retries or reorders it. */
  const turnArgs: Parameters<HubEngineDeps['runTurn']>[0] = {
    execution: taskNeedsExecution(job,task) && task && traceKind==='worker' && (job.settings.output!=='repo' || !!contained) ? { minimumOutputTokens:outputRequirement?.minimumTokens,generalUnknownApproved:spendingAuthority(job).generalUnknownApproved,requirements:hubExecutionContract(job,role,task).requirements,config:hubExecutionContract(job,role,task).config!,scopeId:`hub:${job.id}:${role.id}:${task.id}`,files:contained ? contained.files : outputAuthorityFor(job)==='job' ? await listJobFiles(job.id) : await executionInputs(scopedFiles(job,projectFor(job))),onReservation:reservation=>patchTask({executionReservation:reservation}),/* v6.8.1 corrective §5.E — the deliverable is declared BEFORE execution: exact files, or an interactive-web directory artifact rooted at its entry. */...(()=>{if(contained&&'remote' in contained)return {requiredOutputs:[(contained as RemoteExecutionCopies).remote.outputName]};const outputs=hubExecutionOutputs(task,effectiveChecks(job,task).find((c):c is Extract<TaskCheck,{kind:'interactive-web'}>=>c.kind==='interactive-web')?.entry);return {requiredOutputs:outputs.requiredOutputs,outputContract:outputs};})(),...(isRemoteLaneJob(job)?{onStopped:(rec:import('./providerCopy').ProviderStopRecord)=>{patchTask({providerStop:rec});logJob(job.id,{kind:rec.confirmed?'info':'error',taskId:task.id,text:providerStopLine(rec)});}}:{}),onProviderCopy:rec=>{patchTask({providerCopy:rec});const line=providerCopyLine(rec);if(line)logJob(job.id,{kind:'error',taskId:task.id,text:line});},onWarning:(warning,retry)=>{rememberCompletedImportRetry(task.id,retry);patchTask({deliveryWarning:warning});logJob(job.id,{kind:'info',taskId:task.id,text:warning});},onProvenance:p=>{if(signal.aborted)return;const current=jobs.find(j=>j.id===job.id)?.tasks.find(t=>t.id===task.id);patchTask({executionProvenance:[...(current?.executionProvenance??[]).filter(x=>x.actionId!==p.actionId),p]});},importFiles:async files=>{ if(signal.aborted&&contained&&'remote' in contained){await contained.importFiles(files);throw new Error('Stopped remote run: available checkpoint retained; task remains INCOMPLETE.');}signal.throwIfAborted();const owner=controllers.get(job.id);if(!owner)throw new Error('Stale Hub execution owner.');await assertJobLease(owner.lease);signal.throwIfAborted();if(!role.canWrite){const inputs=contained?contained.files:outputAuthorityFor(job)==='job'?await listJobFiles(job.id):await executionInputs(scopedFiles(job,projectFor(job)));for(const file of files){const input=inputs.find(f=>f.name===file.name);if(!input||await sha256Hex(fileBytes(input))!==await sha256Hex(fileBytes(file)))throw new Error('Read-only worker cannot create or change canonical files.');}return;} const pinned=await pinExecutionOutputs(`hub-${job.id}-${task.id}`,files); if(contained){await contained.importFiles(files);const diff=await snapshotDiff(job.id);persistWorkspaceFingerprint(job.id,task.id,diff.hash);updateJobLedger(job.id,{workspaceFingerprint:diff.hash});if(!await saveLedger(job.id))throw new Error('Contained execution checkpoint could not be saved; resume is blocked.');updateCodeChange(job.id,c=>({...c,files:diff.files,totals:diff.totals,diffText:diff.diffText,diffHash:diff.hash}));}else if(outputAuthorityFor(job)==='job'){for(const f of files)await putJobFile(job.id,{...f,role:'generated'});}else{setProjects(prev=>prev.map(p=>p.id===job.projectId?{...p,files:mergeExecutionOutputs(p.files,files),updatedAt:Date.now()}:p));} for(const f of files)recordToolAction(job.id,task.id,{at:Date.now(),kind:'tool',name:'execution.import',ok:true,detail:`Canonical output ${f.name} pinned ${pinned}`},{changed:[f.name]});if(peekLedger(job.id)&&!await saveLedger(job.id))throw new Error('Execution output ledger checkpoint failed'); const registered=files.filter(f=>!/\.html?$/i.test(f.name)).map(f=>registerJobArtifact({jobId:job.id,taskId:task.id,roleId:role.id,provider:role.provider,model:role.model,path:f.name,type:f.mimeType??'Execution output',bytes:fileBytes(f).length,hash:undefined,executionRevision:{artifactId:pinned,revision:1},location:outputAuthorityFor(job)==='project'?'project':'workspace'})).filter(a=>!!a);patchJob(job.id,j=>({tasks:j.tasks.map(t=>t.id===task.id?{...t,producedArtifactIds:[...new Set([...(t.producedArtifactIds??[]),...registered.map(a=>a.id)])],producedFiles:[...new Set([...(t.producedFiles??[]),...files.map(f=>f.name)])]}:t)}));logJob(job.id,{kind:'info',roleId:role.id,taskId:task.id,text:`Execution outputs pinned as ${pinned} before task completion.`});} } : undefined,
    speaker: role.provider, model: role.model, system,
    planningJson: !options.sourceBlind && traceKind === 'planning' && planStructuredOutputFor(role.provider, role.model).native,
    /* v6.8 §4.3 — the source-blind verifier asks for native JSON MIME mode on routes already qualified for it (no plan schema). */
    protocolJson: !!options.protocolJson && traceKind === 'planning' && planStructuredOutputFor(role.provider, role.model).native,
    ...request.production,
    ...(options.maxOutputTokens?{maxTokens:Math.min(options.maxOutputTokens,request.production.maxTokens??Infinity)}:{}),
    /* v6.6.6.6 Gate E3 — only an ADMITTED speed reaches the sender. */
    ...(request.admitted.speed ? { speed: request.admitted.speed } : {}),
    messages: requestMessages,
    identity: { conversationKey, singleShot: !task || traceKind !== 'worker', newTurnId,
      turnIds: geminiHistory.length ? [...geminiHistory.flatMap(t => [undefined, t.id]), undefined] : [undefined] },
    onNotice: n => logJob(job.id, { kind: 'info', roleId: role.id, taskId: task?.id, text: `${role.name}: ${n.replace(/^_\[|\]_\s*$/g, '').trim()}` }),
    onFinishReason: reason => { finishReason = reason; },
    onChunk: d => {
      text += d;
      const now = Date.now();
      if (now - lastFlush > 400) {
        lastFlush = now;
        patchTask({ live: text.slice(-LIVE_KEEP), activity: 'writing' });
      }
    },
    trace: {
      actionId: `hub-${job.id}`,
      surface: 'hub',
      kind: traceKind,
      budget: budgetRefs,
      contextExtra: [
        { source: 'Hub job goal', chars: job.goal.length },
        ...(task ? [{ source: 'Hub task', chars: task.title.length + task.detail.length, note: task.id }] : []),
        { source: 'Hub assembled prompt', chars: system.length + user.length, note: traceKind },
      ],
    },
    usageEstimate: consumesAudio && audio
      ? { audioInputSeconds: Math.max(0, audio.endSeconds - audio.startSeconds) }
      : undefined,
    onCost: (reported, receipt) => {
      const aggregateNative=!receipt?.economicRequestId?budgetSnapshot(budgetRefs[0]).requests.filter(r=>!requestsBeforeTurn.has(r.id)&&r.executionRoleId===role.id&&r.taskId===economicTask?.id&&['settled','unresolved'].includes(r.state)):[];
      const c=aggregateNative.length?aggregateNative.reduce((sum,r)=>sum+r.knownUsd,0):receipt?.confidence==='unknown'?Math.max(reported,receipt.billing?.knownSubtotalUsd??receipt.billing?.modelUsd??0):reported;
      const alreadyDelivered=aggregateNative.length?aggregateNative.every(r=>deliveredByRequest.has(r.id)):receipt?.economicRequestId?deliveredByRequest.has(receipt.economicRequestId):false;
      const delta=c-(aggregateNative.length?aggregateNative.reduce((sum,r)=>sum+(deliveredByRequest.get(r.id)??0),0):receipt?.economicRequestId?deliveredByRequest.get(receipt.economicRequestId)??0:0);
      for(const r of aggregateNative)deliveredByRequest.set(r.id,r.knownUsd);
      if(receipt?.economicRequestId)deliveredByRequest.set(receipt.economicRequestId,c);
      usd += delta;
      const priorJob=jobs.find(j=>j.id===job.id);
      const previousSpendEvidence=priorJob?.spendEvidence??(priorJob?historicalSpendEvidence(priorJob):undefined);
      if(delta)deps.onSpend(role.provider, delta);
      const ledgerTask=economicTask?peekLedger(job.id)?.tasks[economicTask.id]:undefined;
      const attempt=ledgerTask?(receipt?.provenance?.attemptId?ledgerTask.attempts.find(a=>a.id===receipt.provenance!.attemptId):latestAttempt(ledgerTask)):undefined;
      if(!aggregateNative.length)recordLedger({ economicRequestId:receipt?.economicRequestId, space: 'hub', provider: role.provider, model: role.model, usd: c, ...(role.provider==='alibaba'?{region:activeAlibabaProfile()?.region,accountScope:activeAlibabaProfile()?.profileId}:{}), ...billingReceiptFields(receipt??{confidence:'unknown',billing:{knownSubtotalUsd:c,pricingConfidence:'unknown',reconciliationStatus:'partial'}}), jobId: job.id, roleId: role.id, taskClass:role.kind, operation:options.operation?.stage ?? (task && isRepairHelper(task) ? 'artifact-repair' : traceKind), ...(options.operation?{operation:options.operation.stage,parentOperation:options.operation.parent,operationReason:options.operation.reason?.slice(0,300)}:{}), logicalRoleId:economicTask?.roleId,executionRoleId:role.id,attemptId:receipt?.provenance?.attemptId??attempt?.id,environmentId:receipt?.provenance?.environmentId??attempt?.environmentId,resumedFromAttemptId:attempt?.resumedFromAttemptId,taskId: economicTask?.id, projectId: job.projectId, recommendationId: role.recommendationId, userOverrode: role.userOverrode, ...(options.offered ? { toolsOffered: options.offered } : {}), note: economicTask?.title ?? (options.operation ? HUB_OPERATION_NOTE[options.operation.stage] ?? options.operation.stage : 'plan/review') });
      const unknownDelta = !receipt || !['actual', 'derived', 'local-zero'].includes(receipt.billing?.pricingConfidence ?? receipt.confidence);
      patchJob(job.id, j => {
        const byRole = { ...j.spendByRole, [role.id]:receipt?.economicRequestId||aggregateNative.length?scopedEconomicKnown({id:`hub:${j.id}:job`,ceilingUsd:j.settings.jobCeilingUsd},{executionRoleId:role.id}):(j.spendByRole[role.id] ?? 0) + delta };
        return { spendEvidence:alreadyDelivered?previousSpendEvidence:addSpendEvidence(previousSpendEvidence,receipt,role.id,economicTask?.id), spendByRole: byRole, totalUsd: budgetSnapshot({id:`hub:${j.id}:job`,ceilingUsd:j.settings.jobCeilingUsd,committedUsd:j.totalUsd}).requests.length ? budgetSnapshot({id:`hub:${j.id}:job`,ceilingUsd:j.settings.jobCeilingUsd}).settledKnownUsd : j.totalUsd+c, ...(!economicTask ? {} : { tasks: j.tasks.map(t => t.id === economicTask.id ? { ...t, spendUsd:receipt?.economicRequestId||aggregateNative.length?scopedEconomicKnown({id:`hub:${j.id}:job`,ceilingUsd:j.settings.jobCeilingUsd},{taskId:t.id}):t.spendUsd+delta, failoverEvidence:t.failoverEvidence ? {...t.failoverEvidence,settledDeltaUsd:unknownDelta || t.failoverEvidence.settledDeltaUnknown ? undefined : (t.failoverEvidence.settledDeltaUsd??0)+c,settledDeltaUnknown:unknownDelta || t.failoverEvidence.settledDeltaUnknown} : undefined } : t) }) };
      });
    },
    signal,
    /* GPT-Audio is proven only on the existing Chat Completions route. Hosted
       tools can select Responses, so an audio turn is deliberately tool-free. */
    tools: options.sourceBlind||options.noTools||consumesAudio && role.provider === 'gpt' ? {} : role.tools,
    fileTools: requestFileTools,
    /* v6.8.7.5 Gate 1 (C5) — explicit, so the transports' own 4 and 6 stop deciding. */
    /* v6.8.8.5 Gate L (L2) — one description: the engine's bound sits ENGINE_ROUND_MARGIN above the Hub's call budget, so the
       Hub's budget (which tells the seat, and keeps what it read) always decides first. */
    toolStepOutputTokens: toolStepOutputTokens(task ?? undefined),
    maxToolRounds: Math.max(1, options.maxToolRounds ?? (options.budget ? options.budget.perTurn + ENGINE_ROUND_MARGIN : jobLimits(job).engineRounds)),
    onFileTool: async (name, args) => {
      signal.throwIfAborted();
      if(owner)await assertJobLease(owner.lease);
      signal.throwIfAborted();
      /* v6.8.8.5 Gate L (L2) — the turn's budget: a call past it is not run, and the seat is told to write its report. */
      const counted = !!options.budget && !turn.isAskOwner(name);
      if (counted && options.budget!.spent) return options.budget!.refusal();
      patchTask({ activity: name });
      const checking = turn.isAskOwner(name) ? null : selfCheck?.(name) ?? null;
      const out = turn.isAskOwner(name) ? await turn.askOwner(String(args.question ?? ''), signal)
        : checking ? await checking
        : await fileToolFor(job, role, task ?? { id: 'plan', title: 'planning', detail: '', roleId: role.id, status: 'doing', dependsOn: [], createdBy: 'lead', order: 0, spendUsd: 0 })(name, shapeToolCall(name, args, traceKind === 'planning'));
      /* v6.8.7.5 Gate 7 corrective 2 — ONE place, every role: the result is capped, and the call is recorded with its size.
         A planning turn has no task, so its calls are kept on the job (planToolLog). */
      const capped = capToolResult(name, out);
      const record = toolCallRecord(name, args, out, capped.text, capped.cut);
      if (task) patchTask({
        activity: 'thinking',
        toolLog: [...((jobs.find(j => j.id === job.id)?.tasks.find(t => t.id === task?.id)?.toolLog) ?? []), record].slice(-30),
      });
      else patchJob(job.id, j => ({ planToolLog: [...(j.planToolLog ?? []), { ...record, stage: options.operation?.stage ?? traceKind, roleId: role.id }].slice(-60) }));
      if (capped.cut) logJob(job.id, { kind: 'info', roleId: role.id, taskId: task?.id, text: `${role.name}: ${name} returned ${record.chars.toLocaleString('en-US')} characters; LocAI cut it to ${TOOL_RESULT_CAP_CHARS.toLocaleString('en-US')} and told the model how to ask for a range.` });
      /* Steer now — the owner's note rides this tool result, once. The budget's note (calls left) rides it too. */
      return turn.withSteer(capped.text + (counted ? options.budget!.record(name, record.detail, capped.text) : ''));
    },
  };
  /* v6.8.8.5 Gate L (L3) — a turn that ends at a limit keeps what arrived: the text rides the error. */
  try { await whileOpen('hub', () => deps.runTurn(turnArgs)); }
  catch (error) {
    if (signal.aborted || (error as { name?: string })?.name === 'AbortError' || error == null || typeof error !== 'object') throw error;
    if ((error as { partialText?: string }).partialText == null) { try { Object.assign(error, { partialText: text.slice(prior.length) }); } catch { /* frozen error: no text kept */ } }
    throw error;
  }
  signal.throwIfAborted();
  if(owner)await assertJobLease(owner.lease);
  patchTask({ live: text.slice(-LIVE_KEEP), activity: undefined,
    ...(role.provider === 'gemini' && task && traceKind === 'worker' ? { geminiTurns: [...geminiHistory, { id: newTurnId!, user: geminiHistory.length ? continueText : user, assistant: text.slice(prior.length) }] } : {}),
  });
  /* Responses-family providers report the cap as `max_output_tokens`; it is truncation too. */
  /* v6.8.2.1 — Gemini Interactions reports an output-budget stop as status `incomplete`. */
  /* v6.8.7.5 Gate 6a — the text that did arrive rides the error, so a reviewer's verdicts written before the cutoff count. */
  if (/length|max[_-]?(?:output[_-]?)?tokens|^incomplete$/i.test(finishReason)) throw Object.assign(new Error(`truncated: ${finishReason}`), { partialText: text });
  /* v6.8 §4.7 — the economic and provider request identities this turn created, for protocol diagnostics. */
  const requests=budgetSnapshot(budgetRefs[0]).requests.filter(r=>!requestsBeforeTurn.has(r.id)&&r.executionRoleId===role.id).map(r=>({id:r.id,...(r.providerRequestId?{providerRequestId:r.providerRequestId}:{})}));
  return { text, usd, ...(requests.length?{requests}:{}) };
}

function ceilingHit(job: HubJob, role: HubRole): boolean {
  return role.ceilingUsd > 0 && (job.spendByRole[role.id] ?? 0) >= role.ceilingUsd;
}
function jobCeilingHit(job: HubJob): boolean {
  const a = spendingAuthority(job);
  /* v6.8.2.1 — an approved UNCAPPED Full Send makes the known ceiling an alert, not a stop (nonmodal, no new gate). */
  if (a.knownCeilingMode === 'advisory') {
    if (a.targetUsd > 0 && job.totalUsd >= a.targetUsd && (job.settings.fullSendAlertedAtUsd ?? -1) < a.targetUsd) {
      patchJob(job.id, j => ({ settings: { ...j.settings, fullSendAlertedAtUsd: a.targetUsd } }));
      if (a.advisorySource === 'posture') logJob(job.id, { kind: 'spend', text: `Advisory: known spend $${job.totalUsd.toFixed(2)} passed your $${a.targetUsd.toFixed(2)} job target. This is an alert only — the job total has no hard stop. Approved role wallets and execution allowances still apply. Unknown charges may add more; provider invoices are not capped by LocAI. Stop job to end further calls.` });
      else logJob(job.id, { kind: 'spend', text: `🤘 Full Send: known spend $${job.totalUsd.toFixed(2)} passed your $${a.targetUsd.toFixed(2)} target. This is an alert only — the job total has no hard stop. Approved role wallets and execution allowances still apply. Unknown charges may add more; provider invoices are not capped by LocAI. Disarm or Stop job to end further calls.` });
    }
    return false;
  }
  return a.enforcedJobCeilingUsd > 0 && job.totalUsd >= a.enforcedJobCeilingUsd;
}

/** The Lead turns the goal into tasks. Nothing runs until the user approves. */
/** v6.1.2 — a crew of one needs no planning turn: the goal IS the task. Paying
 *  a Lead to break a single-role job into steps for itself was a tax on the
 *  cheapest thing the Hub can do, and it was the reason the cheap smoke presets
 *  quietly hired a second model. */
export function canPlanDirectly(job: HubJob): boolean {
  return job.roles.length === 1;
}
/** Legacy direct-plan entry point cannot bypass goal-derived acceptance. */
export function planDirect(jobId: string): void {
  logJob(jobId,{kind:'error',text:'Use Plan with Lead to derive success criteria before approval; a sole role can plan its own job.'});
}

/**
 * §1 (audit) — why planning is not allowed to start yet.
 *
 * ⚠️ A PAID PLANNING TURN AGAINST AN UNBOUND JOB IS MONEY BURNED.
 * A repair job whose candidate has not finished staging, or whose frozen plan
 * could not be reconstructed, would have the Lead plan against nothing. The
 * provider call is therefore blocked until both are real, and the reason says
 * which one is missing.
 */
export function planningBlockers(job: HubJob): string[] {
  const blocks: string[] = [];
  if (job.workContext?.repairBundle && !job.codeJob?.staged?.baseFingerprint) {
    blocks.push(job.codeJob?.staging?.error
      ? `The Repair Bundle repository failed to stage: ${job.codeJob.staging.error}`
      : 'The Repair Bundle repository is still staging into its contained workspace.');
  }
  if (job.repairContext) {
    if (!job.codeJob?.staged?.baseFingerprint) {
      blocks.push(`The failed candidate for run ${job.repairContext.failedRunId} has not finished staging into this job's contained workspace. Planning is held until it has.`);
    }
    if (!job.settings.buildPlan?.claims?.length) {
      blocks.push(`The frozen build plan for run ${job.repairContext.failedRunId} could not be reconstructed, so there are no claims to plan against. Attach the build plan before planning.`);
    }
  }
  return blocks;
}

/**
 * v6.8.7.5 Gate 7 corrective 3 — the planning request, assembled in ONE place. planJob sends exactly this; planRange
 * prices exactly this for the button; scripts/hub/plan-check prints exactly this. Pure: reads the job, changes nothing.
 */
export function planRequestFor(job: HubJob, lead: HubRole) {
  const proj = projectFor(job);
  const system = `You are the ${lead.name} of a small crew working inside a local studio app. ${lead.brief}\n\nCrew roster (assign tasks by role id):\n${rosterText(job)}\n\n${filesIndex(job, proj, null)}\n\nProject instruction: ${proj?.systemPrompt || '(none)'}${job.codeJob ? '\n\nOutput target: the job\'s contained copy of the repository (see the files line above); nothing else.' : job.settings.output === 'repo' ? '\n\nOutput target: the REPOSITORY (roles use repo_search/repo_read; writers propose with repo_write, which the user approves one by one).' : '\n\nOutput target: the project files.'}`;
  const codeNote = job.codeJob
    ? `\n\nCONTAINED CODE JOB (${job.codeJob.mode === 'fix' ? 'it changes the copy' : 'a read-only audit'}). No installs, no network, no live repository writes.${job.codeJob.profile ? ` LocAI verifies the change with the approved profile: ${job.codeJob.profile.required.join(' → ')}${job.codeJob.profile.advisory.length ? ` (advisory: ${job.codeJob.profile.advisory.join(', ')})` : ''}. Do not add a "run the tests" task; that is automatic.` : ''}${job.codeJob.targetVersion ? ` Target version: ${job.codeJob.targetVersion}.` : ''}`
    : '';
  const mapNote = job.codeJob && job.planMap ? `\n\n${job.planMap.text}` : job.codeJob?.staged ? `\n\nThe code map of the staged copy could not be read, so no lines from it are included. You have NO tools in this turn. Plan from the goal; name the files you expect each task to touch and let the workers read them. If you need something you were not given, add a top-level "questions" list to the plan (at most 2 short questions for the owner).` : '';
  const audioPlanRule = job.settings.audioSource
    ? '\nAn Audio Clip Source is attached. Set "requiresAudio": true ONLY on each task that must receive those bytes; omit it from every other task.'
    : '';
  const ticketShape = job.workContext?.repairBundle ? ',"ticketIds":["<selected ticket id>"]' : '';
  /* v6.8.7.5 Gate 4 — the capability sheet (hubCapabilitySheet.ts) states the plan shape, the check kinds, the criteria
     rules, host abilities, seats and limits ONCE. The hand-written hints that said the same things here are gone. */
  const outputContract = planStructuredOutputFor(lead.provider, lead.model);
  const mayAsk = !job.pendingPlanRevision && mayAskQuestions(job.brief) && outputContract.strategy === 'strict-json-prompt';
  const briefBlock = job.brief ? `\n\n${briefPromptBlock(job.brief, { mayAsk })}` : '';
  const user = `GOAL:\n${job.goal}${codeNote}${mapNote}\n\nProduce a plan as JSON ONLY, no prose, in this exact shape:\n{"tasks":[{"title":"short","detail":"what to do, which files, what done looks like","role":"<role id from the roster>","dependsOn":["<title of an earlier task>"],"requiresAudio":false${ticketShape}}],"acceptanceCriteria":[{"id":"c1","statement":"…","evidenceKind":"${job.build ? 'content' : 'behavioral'}","verification":"how it is checked","required":true,"mechanism":"${job.build ? 'reviewer' : 'host-script'}"${job.brief ? ',"covers":[1]' : ''}}]}\nRules: 1–12 tasks, proportional to the requested outcome. A tiny CSV/file plus summary normally needs one writing task; add separate research, review, or build phases only when the goal requires them. Do not add a ceremonial/final review task; LocAI runs one closing Lead review after the work completes.\n${plannerLimitsText(job)}${job.workContext?.repairBundle ? ` Every task MUST map only to one or more of these owner-selected tickets: ${job.workContext.repairBundle.selectedTicketIds.join(', ')}. Do not add unrelated work.` : ''}${audioPlanRule}\nOptionally add "tools":["<hosted tool id>"] when a task depends on a provider-hosted tool (for example webSearch), and "structuredOutput":true only when it needs provider-native structured output; LocAI validates both against the assigned model before approval. Artifact/code-writing tasks may also specify requiredOutputTokens and outputRequirementBasis derived from the deliverable complexity; if omitted, LocAI freezes the selected model's allowance.\n\n${leadSheet(job, { scripts: [...PLAN_RUNNABLE_SCRIPTS] })}${briefBlock}`;

  /* ── §7.3 — BUILD FROM PLAN: THE LEAD GETS THE PLAN, NOT A SUMMARY ───────
     When the job carries a frozen build plan, the Lead is handed the exact
     plan path, its SHA and the parsed claim manifest with the claim ids
     verbatim, plus the instruction to read the real plan before planning. The
     ids are literal because the Lead has to emit them back on each task and a
     paraphrase it cannot quote is a mapping nothing can validate. */
  const frozenPlan = job.settings.buildPlan;
  const planContext = frozenPlan
    ? `\n\nBUILD FROM PLAN.\nBuild plan file: ${frozenPlan.path}\nPlan SHA-256: ${frozenPlan.sha256}\n`
      + `Release: ${frozenPlan.release} · claim manifest ${frozenPlan.claimManifestSha256.slice(0, 16)} · parser ${frozenPlan.parserVersion}\n`
      + 'Read the actual build plan file before planning. Do not work from this summary alone.\n\n'
      + claimBriefForPlanner({ release: frozenPlan.release, schema: frozenPlan.schema, claims: frozenPlan.claims, parserVersion: frozenPlan.parserVersion })
    : '';

  /* §1.5 (recovery) — a repair job's planner receives the STRUCTURED evidence,
     targeted at the failed claims. Not a prose retelling: the claim ids, the
     failing assertion ids and their source refs, so the plan can go straight to
     the right files. */
  const repairContext = job.repairContext
    ? `\n\nREPAIR CONTEXT — Test Bench run ${job.repairContext.failedRunId}.\n`
      + `Candidate: ${job.repairContext.candidate.label} (${job.repairContext.candidate.sha256.slice(0, 16)}).\n`
      + `Build plan: ${job.repairContext.buildPlan.label} SHA ${job.repairContext.buildPlan.sha256.slice(0, 16)}.\n`
      + `Fix ONLY these claims: ${job.repairContext.claims.map(c => c.id).join(', ') || '(none listed)'}.\n`
      + job.repairContext.failingAssertions.map(a => `- \`${a.assertionId}\` (${a.claimId})${a.sourceRef ? ` at ${a.sourceRef}` : ''}${a.detail ? `: ${a.detail}` : ''}`).join('\n')
      + (job.repairContext.integrity.length ? `\nGrader integrity failures (defects in the MEASUREMENT): ${job.repairContext.integrity.join(' ')}` : '')
    : '';
  const workContext = job.workContext?.repairBundle
    ? `\n\nSELF-HEAL REPAIR BUNDLE — STRUCTURED AUTHORITY.\nSelected tickets: ${job.workContext.repairBundle.selectedTicketIds.join(', ')}.\nRepository: ${job.workContext.repairBundle.repoRootId}.\nDiagnosis ids: ${job.workContext.diagnosisIds.join(', ') || '(none)'}.\nAttachment ids retained locally: ${job.workContext.attachmentIds.join(', ') || '(none)'}.\nEvidence refs:\n${job.workContext.evidenceRefs.map(e => `- ${e.path}:${e.from}-${e.to} (${e.fingerprint.slice(0, 12)})`).join('\n') || '- (none)'}\nProvider Ops snapshots (local, timestamped, no probe):\n${(job.workContext.providerOpsSnapshots ?? []).map(s => `- ${s.provider}: ${s.health}; region ${s.region ?? 'unknown'}; workspace ${s.workspace ?? 'unknown'}; generation ${s.generation}; last local error ${s.lastError ?? 'none'}`).join('\n') || '- (none relevant)'}`
    : '';
  /* v6.6.6.9 WS-E2/E3 — structured handoffs render as ADVISORY context; the Lead plans. */
  const repairRequest = job.workContext?.repairRequest ? `\n\n${renderRepairRequest(job.workContext.repairRequest)}` : '';
  const rtHandoff = job.roundtableHandoff ? `\n\n${renderRoundtableHandoff(job.roundtableHandoff)}` : '';
  /* v6.7.9.2 §3.6 — Revise with intent: the Lead receives the CURRENT plan + Acceptance Contract and the
     owner's plain-English change and returns one complete revised bundle for the current goal. */
  const revisionContext = job.pendingPlanRevision
    ? `\n\nOWNER REVISION REQUEST (revise the whole semantic plan coherently from the current GOAL and owner instruction; return JSON {goal: the complete revised goal, tasks: the complete revised tasks, acceptanceCriteria: the complete revised criteria}, keeping criterion ids whose meaning is unchanged):\n${job.pendingPlanRevision.instruction}\n\nCURRENT PLAN:\n${JSON.stringify(job.tasks.filter(t=>!isRepairHelper(t)).map(t=>({title:t.title,detail:t.detail,role:t.roleId,dependsOn:t.dependsOn.map(d=>job.tasks.find(x=>x.id===d)?.title??d),executionRequirements:t.executionRequirements})))}\n\nCURRENT ACCEPTANCE CRITERIA (written for goal: ${JSON.stringify(job.acceptanceContract?.goal ?? '')}):\n${JSON.stringify((job.acceptanceContract?.criteria??[]).map(c=>({id:c.id,statement:c.statement,mechanism:c.mechanism})))}`
    : '';
  const planPrompt = `${user}${audioAssignmentBrief(job)}${repairContext}${workContext}${repairRequest}${rtHandoff}${planContext}${revisionContext}\n\n${STRICT_JSON_INSTRUCTION}`;

  return { proj, system, user, planPrompt, outputContract, mayAsk, frozenPlan };
}

/** The Lead plans. A press that requested planning (requestPlanning) and was cancelled before the turn opened plans nothing. */
export async function planJob(deps: HubEngineDeps, jobId: string): Promise<void> {
  const viaRequest = planRequests.has(jobId);
  try { await planJobInner(deps, jobId, () => !viaRequest || planRequests.has(jobId)); }
  /* v6.8.8.5 Gate L: a failure before the Lead's turn opens is said on the job, never swallowed by `void planJob(...)`. */
  catch (error) { logJob(jobId, { kind: 'error', text: `Planning did not start: ${safeDiagnostic(error, 300)}` }); throw error; }
  finally { if (planRequests.delete(jobId)) patchJob(jobId, j => ({ name: j.name })); }
}
/** v6.8.8.5 Gate L — for a test's diagnostics: whether the press's planning request is still held. */
export const planRequestHeld = (id: string): boolean => planRequests.has(id);
async function planJobInner(deps: HubEngineDeps, jobId: string, stillWanted: () => boolean = () => true): Promise<void> {
  await ensureProjectsLoaded();
  /* v6.8.8.5 Gate L: every return between the press and the Lead's turn says why, on the job (or, with no job, in the console). */
  const found = jobs.find(j => j.id === jobId); if (!found) { console.warn(`[hub] planning did not start: job ${jobId} is not in the store`); return; }
  let job: HubJob = found;
  const preflight = preflightHubJob(job, projectFor(job));
  if (preflight.length) {
    logJob(jobId, { kind: 'error', text: `Planning stopped before any provider call: ${preflight.map(i => i.message).join(' ')}` });
    requestAttention('hub', 'blocked', preflight[0].message);
    return;
  }
  const { executionPreflight } = await import('./hubPreflight');
  const eligibility = executionPreflight({ ...job, consentAt: job.consentAt ?? Date.now() }, projectFor(job), deps.getConnections());
  if (!eligibility.ok) { logJob(jobId, { kind: 'error', text: eligibility.issues.filter(i => i.severity === 'block').map(i => i.message).join('; ') }); return; }
  const lead = job.roles.find(r => r.kind === 'lead')??(job.roles.length===1?job.roles[0]:undefined);
  if (!lead) {
    logJob(jobId, { kind: 'error', text: 'This crew has more than one role and no Lead, so nobody can assign the work. Press ◆ Lead on the role that should plan — or remove roles until one is left, and its goal becomes its task.' });
    requestAttention('hub', 'blocked', 'This job has no Lead');
    return;
  }
  if (!lead.model) { logJob(jobId, { kind: 'error', text: 'The Lead has no model. Pick one on the Team tab.' }); return; }
  if (isJobBusy(jobId)) { logJob(jobId, { kind: 'info', text: 'This job is already busy; planning was not started twice.' }); return; }
  if (!stillWanted()) { logJob(jobId, { kind: 'info', text: 'Planning did not start: its request was withdrawn before the Lead\'s turn opened (cancelled, or a refusal before planning).' }); return; }
  const owned = await claimController(jobId, 'planning');
  if (!owned) { logJob(jobId, { kind: 'info', text: 'Planning did not start: this page could not take ownership of the job (another scheduler holds it).' }); return; }
  const planSpentBefore = job.totalUsd;
  /* v6.8.7.5 Gate 7 corrective 2 — a repository job is planned from the code map. Read here too, so Retry planning on a job
     made before this change takes the same path. */
  if (job.codeJob?.staged && !(job.planMap && job.planMap.at >= job.codeJob.staged.at && job.planMap.excerpts != null)) { const { ensurePlanMap } = await import('./hubPlanMap'); await ensurePlanMap(jobId); job = jobs.find(j => j.id === jobId) ?? job; }
  const ctrl = owned.ctrl;
  patchJob(jobId, { status: 'planning' });
  emitHubEvent(jobId, 'plan.started');
  logJob(jobId, { kind: 'info', roleId: lead.id, text: `${lead.name} (${SPEAKER_LABEL[lead.provider]} ${lead.model}) is deriving the plan and success criteria. Behavioral criteria require a separate source-blind verifier turn; nothing runs until you approve.` });
  const { proj, system, user, planPrompt, outputContract, mayAsk, frozenPlan } = planRequestFor(job, lead);
  /* ── §5.2 — HOW DO WE ASK FOR JSON ON *THIS* ROUTE? ──────────────────────
     Provider-native structured output is used only where LocAI's ACTUAL Hub
     transport can carry a schema. Qualified pinned Gemini routes request
     native JSON mode; other routes use strict JSON and deterministic recovery. The capability is
     resolved rather than assumed, so the day a schema field exists on the
     transport this prompt stops being the mechanism without anyone remembering
     to come back here. */
  /* §1 — refuse BEFORE any provider call. */
  const blockers = planningBlockers(job);
  if (blockers.length) {
    logJob(jobId, { kind: 'error', roleId: lead.id, text: `Planning is unavailable: ${blockers.join(' ')}` });
    emitHubEvent(jobId, 'plan.failed', { reason: blockers[0].slice(0, 200) });
    requestAttention('hub', 'blocked', 'A repair job is not bound to its candidate or plan');
    return;
  }

  let rawReply = '';
  let turnUsd = 0;
  /* ── v6.8 Lane A — ONE STRUCTURED-PROTOCOL BOUNDARY, ONE BOUNDED REPAIR PER STAGE ──
     Stage 1 (plan): normalize → plan schema → Acceptance Contract schema.
     Stage 2 (verifier): normalize → scripts schema → HOST-OWNED binding.
     Each stage may spend at most ONE repair turn inside this planning attempt's
     existing spend authority. Every paid protocol turn is recorded on the job the
     moment it returns. Nothing is committed to the plan until both stages pass. */
  const protocolStage: ProtocolStage = job.pendingPlanRevision ? 'revision' : 'plan';
  const revisionInstruction = job.pendingPlanRevision?.instruction;
  const recordAttempt = (rec: HubProtocolAttempt) => patchJob(jobId, j => ({ protocolAttempts: [...(j.protocolAttempts ?? []), rec].slice(-PROTOCOL_ATTEMPTS_KEEP) }));
  /* v6.8.7.5 Gate 7 corrective 3 — the planning limit is checked ONCE, before the call, with the figure the button shows
     (planRange: for a repository job the price of this exact request at its output cap). Corrective 2's per-call budget
     is gone: it compared a second call's RESERVATION (input plus the model's whole output allowance) with a limit made
     from the button's EXPECTATION (300 output tokens for that call), so the two could never agree. A repository job's
     planning call carries no tools and is sent with the output cap the figure was priced with. */
  const repoPlan = !!job.codeJob?.staged;
  const shownEstimate = planRange(job);
  const repoFigure = repoPlan ? repoPlanFigure(job, lead) : null;
  const checkedUsd = repoPlan ? shownEstimate.high : shownEstimate.low;
  const planBudget: PlanBudget = { at: Date.now(), estimateLowUsd: shownEstimate.low, estimateHighUsd: shownEstimate.high, limitUsd: planningLimit(shownEstimate.high, job.settings.jobCeilingUsd), jobCeilingUsd: job.settings.jobCeilingUsd, checkedUsd, ...(repoFigure ? { inputTokens: repoFigure.inputTokens, outputCap: repoFigure.outputCap } : {}) };
  const planTurnOptions = repoPlan ? { noTools: true, maxOutputTokens: planOutputCap(lead.provider, lead.model) } : {};
  const planTurn = async (prompt: string, operation: { stage: string; parent?: string; reason?: string }) => {
    beginJobCall(jobId, 'planning', lead);
    const r = await runHubWorkerTurn(deps, job, lead, null, system, prompt, ctrl.signal, 'planning', { operation, ...planTurnOptions })
      .finally(() => endJobCall(jobId, 'planning'));
    turnUsd += r.usd;
    return r;
  };
  const planExpectation = `${user}\nRole ids on this crew: ${job.roles.map(r => r.id).join(', ')}.${job.pendingPlanRevision ? '\nThis is a plan REVISION: the object must also carry "goal" (the complete revised goal).' : ''}\n${STRICT_JSON_INSTRUCTION}`;
  type PlanStage =
    | { ok: true; recovery: Extract<ReturnType<typeof recoverPlanJsonImpl>, { ok: true }>; validation: ReturnType<typeof validateHubPlanImpl>; criteria: ReturnType<typeof validateAcceptanceCriteria> }
    | { ok: false; phase: ProtocolPhase; failureStage: PlanAttemptFailure['stage']; problems: string[]; validation?: ReturnType<typeof validateHubPlanImpl>; recoveryMethod?: PlanAttemptFailure['recoveryMethod'] };
  const readPlan = (text: string): PlanStage => {
    const recovery = recoverPlanJsonImpl(text);
    if (!recovery.ok) return { ok: false, phase: 'normalize', failureStage: 'no-json', problems: [recovery.reason] };
    /* §5.4 — validate against the schema the production planner consumes,
       BEFORE any state transition. */
    const validation = validateHubPlanImpl(recovery.value, {
      roleIds: job.roles.map(r => r.id),
      leadRoleId: lead.id,
      allowedTicketIds: job.workContext?.repairBundle?.selectedTicketIds,
      revision: !!job.pendingPlanRevision,
    });
    if (!validation.ok) return { ok: false, phase: 'schema', failureStage: 'schema-invalid', problems: validation.problems, validation, recoveryMethod: recovery.method };
    try {
      const criteria = validateAcceptanceCriteria((recovery.value as { acceptanceCriteria?: unknown }).acceptanceCriteria);
      return { ok: true, recovery, validation, criteria };
    } catch (e) {
      return { ok: false, phase: 'schema', failureStage: 'acceptance-invalid', problems: [e instanceof Error ? e.message : String(e)], validation, recoveryMethod: recovery.method };
    }
  };
  const retryEstimate = planRange(job);
  const failureBase = () => ({
    at: Date.now(),
    usd: turnUsd,
    provider: lead.provider,
    model: lead.model,
    roleId: lead.id,
    strategy: outputContract.strategy,
    retryEstimate: { low: retryEstimate.low, high: retryEstimate.high },
    retryable: true,
    ...(revisionInstruction ? { revisionInstruction } : {}),
  });
  /* One truthful failure: draft, the paid replies kept, an honest priced retry. No partial plan state. */
  const failPlanning = (failure: PlanAttemptFailure, event: string) => {
    patchJob(jobId, { status: 'draft', planText: failure.rawResponse || undefined, planFailure: failure, planWarnings: undefined });
    emitHubEvent(jobId, 'plan.failed', { reason: (failure.problems[0] ?? event).slice(0, 200) });
    logJob(jobId, { kind: 'error', roleId: lead.id, text: describePlanFailure(failure) });
    requestAttention('hub', 'blocked', event);
  };
  try {
    patchJob(jobId, j => ({ planAttempts: (j.planAttempts ?? 0) + 1, planBudget }));
    if (planBudget.limitUsd > 0 && checkedUsd > planBudget.limitUsd + 1e-9) throw new PlanningLimitError(checkedUsd, 0, planBudget, true);
    const first = await planTurn(planPrompt, { stage: 'planning' });
    /* ⚠️ §5.4 — THE PAID REPLY IS HELD OUTSIDE THE TRY FROM HERE ON. */
    rawReply = first.text;
    /* v6.8.7.5 Gate 4 — the Lead's first reply may be up to two questions instead of a plan. They go into the conversation;
       planning continues when you have answered (hubCommands.answer). The paid turn is on the receipt either way. */
    const asked = mayAsk ? readLeadQuestions(first.text) : null;
    if (asked) {
      recordAttempt(protocolAttemptRecord({ stage: protocolStage, attempt: 'initial', provider: lead.provider, model: lead.model, roleId: lead.id, usd: first.usd, economicRequestIds: first.requests?.map(r => r.id), providerRequestIds: first.requests?.flatMap(r => r.providerRequestId ? [r.providerRequestId] : []), outcome: 'accepted', normalization: 'questions', raw: first.text }));
      patchJob(jobId, { status: 'draft', planText: first.text, planFailure: undefined });
      recordLeadQuestions(hubThreadStore, jobId, lead.id, asked);
      emitHubEvent(jobId, 'plan.questions', { reason: `${asked.length} question${asked.length === 1 ? '' : 's'}` });
      logJob(jobId, { kind: 'info', roleId: lead.id, text: `${lead.name} asked ${asked.length === 1 ? 'a question' : `${asked.length} questions`} before planning. Answer in the conversation; planning continues with your answers.` });
      return;
    }
    let plan = readPlan(first.text);
    recordAttempt(protocolAttemptRecord({ stage: protocolStage, attempt: 'initial', provider: lead.provider, model: lead.model, roleId: lead.id, usd: first.usd, economicRequestIds: first.requests?.map(r => r.id), providerRequestIds: first.requests?.flatMap(r => r.providerRequestId ? [r.providerRequestId] : []), outcome: plan.ok ? 'accepted' : 'rejected', ...(plan.ok ? { normalization: plan.recovery.method } : { phase: plan.phase, error: plan.problems.join(' ').slice(0, 1000), repairAttempted: true }), raw: first.text }));
    let planRepair: PlanAttemptFailure['repair'] = { attempted: false, result: 'not-attempted' };
    if (!plan.ok) {
      /* §4.4 — ONE bounded repair: the validation error and the original protocol expectation only. */
      const firstProblems = plan.problems;
      logJob(jobId, { kind: 'info', roleId: lead.id, text: `${describeProtocolFailure(protocolStage, plan.phase, plan.problems[0] ?? 'invalid reply')} LocAI is making one bounded repair turn inside this planning attempt's spend authority.` });
      const repairPrompt = protocolRepairPrompt({ stage: protocolStage, expectation: planExpectation, error: plan.problems.slice(0, 6).join(' '), previous: first.text });
      /* Corrective 3 — the repair is a second paid call. It is priced by the same function and sent only if it fits what is left under the planning limit. */
      if (repoPlan && planBudget.limitUsd > 0) { const repairUsd = planCallFigure({ provider: lead.provider, model: lead.model, requestChars: system.length + repairPrompt.length }).high; if (turnUsd + repairUsd > planBudget.limitUsd + 1e-9) throw new PlanningLimitError(repairUsd, turnUsd, planBudget, false); }
      const second = await planTurn(repairPrompt, { stage: 'planning-repair', parent: 'planning', reason: `${plan.phase}: ${plan.problems[0] ?? 'invalid reply'}` });
      const repaired = readPlan(second.text);
      recordAttempt(protocolAttemptRecord({ stage: protocolStage, attempt: 'repair', provider: lead.provider, model: lead.model, roleId: lead.id, usd: second.usd, economicRequestIds: second.requests?.map(r => r.id), providerRequestIds: second.requests?.flatMap(r => r.providerRequestId ? [r.providerRequestId] : []), outcome: repaired.ok ? 'accepted' : 'rejected', ...(repaired.ok ? { normalization: repaired.recovery.method } : { phase: repaired.phase, error: repaired.problems.join(' ').slice(0, 1000) }), repairResult: repaired.ok ? 'accepted' : 'rejected', raw: second.text }));
      planRepair = { attempted: true, result: repaired.ok ? 'accepted' : 'rejected', firstProblems };
      if (!repaired.ok) {
        rawReply = second.text;
        failPlanning({
          ...failureBase(), stage: repaired.failureStage, problems: repaired.problems,
          warnings: repaired.validation?.warnings, roleSubstitutions: repaired.validation?.roleSubstitutions,
          recoveryMethod: repaired.recoveryMethod, rawResponse: second.text, rawChars: second.text.length, repair: planRepair,
        }, 'A planning turn produced no usable plan, and its one bounded repair also failed');
        return;
      }
      logJob(jobId, { kind: 'info', roleId: lead.id, text: 'The bounded repair turn returned a valid plan. Both turns are on this job\'s receipt.' });
      rawReply = second.text;
      plan = repaired;
    }
    const text = rawReply;
    const { recovery, validation } = plan;

    // Stage the response goal locally: no durable mutation until every derived authority is ready.
    if (job.pendingPlanRevision) job = { ...job, goal: validation.goal! };
    let acceptanceContract:AcceptanceContract={schema:1,goal:job.goal,criteria:plan.criteria,generatedBy:{provider:lead.provider,model:lead.model,at:Date.now(),artifactSeen:scopedFiles(job,proj).length>0}};
    if (job.pendingPlanRevision && !acceptanceContract.criteria.length) throw new Error('The revised acceptance criteria are invalid.');
    /* v6.8.8.4 Gate C (C5): a repository job (job.build) is never read whole by the page verifier: its criteria use the
       reviewer and Ty only, and its proof is the CI run, the checker's read of the diff and Ty's review of the draft PR. */
    if(job.codeJob&&!job.build)try{await containedAcceptanceSnapshot(jobId,ctrl.signal);}catch(error){
      ctrl.signal.throwIfAborted();const detail=safeDiagnostic(error,800);
      acceptanceContract={...acceptanceContract,criteria:acceptanceContract.criteria.map(c=>c.mechanism==='owner'?c:{...c,machineUnavailable:`Contained source cannot currently be exercised by the bounded verifier: ${detail}. This criterion requires owner judgment until the plan is revised with available source.`})};
    }
    /* ── §4.5 — HOST-OWNED VERIFIER IDENTITY ──
       Only host-script criteria are sent, in host order, WITHOUT their IDs.
       The verifier returns scripts in that order; LocAI binds the identity. */
    const hostCriteria = hostScriptCriteria(acceptanceContract);
    /* Frozen ONCE from the exact array that builds the prompt below; binding must match it. */
    const verifierOrder = verifierOrderContract(hostCriteria);
    if(hostCriteria.length){
      const blindRole={...(job.roles.find(r=>/V&V|QA/i.test(r.name)&&!r.canWrite)??lead),canWrite:false,tools:{}};
      const verifierSystem='You are an independent source-blind acceptance verifier. You have only the goal and criteria, never artifact source. Return bounded interaction scripts, not artifact code.';
      const verifierExpectation=`GOAL: ${job.goal}\nHOST CRITERIA (in order, ${hostCriteria.length}): ${JSON.stringify(hostCriteria.map((c,i)=>({position:i+1,statement:c.statement,verification:c.verification,evidenceKind:c.evidenceKind})))}\nReturn ONLY JSON {"scripts":[{"steps":[...]}]} with EXACTLY ${hostCriteria.length} script${hostCriteria.length===1?'':'s'}, one per host criterion, in the SAME ORDER as listed. Do not include criterion ids; LocAI binds each script to its criterion by position.\n${checkWriterSheet()}`;
      const by={provider:blindRole.provider,model:blindRole.model,at:Date.now(),artifactSeen:false as const};
      const verifierTurn=async(prompt:string,operation:{stage:string;parent?:string;reason?:string})=>{const r=await runHubWorkerTurn(deps,job,blindRole,null,verifierSystem,prompt,ctrl.signal,'planning',{sourceBlind:true,protocolJson:true,operation});turnUsd+=r.usd;return r;};
      const bindVerifier=(reply:string):{ok:true;contract:AcceptanceContract;normalization:string}|{ok:false;phase:ProtocolPhase;error:string}=>{
        try{
          const parsed=parseStructuredObject(reply,v=>Array.isArray(v.scripts));
          return {ok:true,contract:bindBlindScripts(acceptanceContract,parsed.value,by,verifierOrder),normalization:parsed.normalization};
        }catch(e){
          if(isProtocolError(e))return {ok:false,phase:e.phase,error:e.message};
          throw e; // host invariant (e.g. VerifierOrderError): fail closed, never spend a repair on it
        }
      };
      const v1=await verifierTurn(verifierExpectation,{stage:'verifier',parent:'planning'});
      let bound=bindVerifier(v1.text);
      recordAttempt(protocolAttemptRecord({stage:'verifier',attempt:'initial',verifierOrder:{count:verifierOrder.count,fingerprint:verifierOrder.fingerprint},provider:blindRole.provider,model:blindRole.model,roleId:blindRole.id,usd:v1.usd,economicRequestIds:v1.requests?.map(r=>r.id),providerRequestIds:v1.requests?.flatMap(r=>r.providerRequestId?[r.providerRequestId]:[]),outcome:bound.ok?'accepted':'rejected',...(bound.ok?{normalization:bound.normalization}:{phase:bound.phase,error:bound.error.slice(0,1000),repairAttempted:true}),raw:v1.text}));
      if(!bound.ok){
        const firstError=bound.error;
        logJob(jobId,{kind:'info',roleId:lead.id,text:`${describeProtocolFailure('verifier',bound.phase,bound.error)} LocAI is making one bounded verifier repair turn.`});
        const v2=await verifierTurn(protocolRepairPrompt({stage:'verifier',expectation:verifierExpectation,error:bound.error,previous:v1.text}),{stage:'verifier-repair',parent:'planning',reason:`${bound.phase}: ${bound.error}`});
        bound=bindVerifier(v2.text);
        recordAttempt(protocolAttemptRecord({stage:'verifier',attempt:'repair',verifierOrder:{count:verifierOrder.count,fingerprint:verifierOrder.fingerprint},provider:blindRole.provider,model:blindRole.model,roleId:blindRole.id,usd:v2.usd,economicRequestIds:v2.requests?.map(r=>r.id),providerRequestIds:v2.requests?.flatMap(r=>r.providerRequestId?[r.providerRequestId]:[]),outcome:bound.ok?'accepted':'rejected',...(bound.ok?{normalization:bound.normalization}:{phase:bound.phase,error:bound.error.slice(0,1000)}),repairResult:bound.ok?'accepted':'rejected',raw:v2.text}));
        if(!bound.ok){
          failPlanning({...failureBase(),stage:'verifier-invalid',problems:[bound.error],rawResponse:text,rawChars:text.length,verifierResponse:v2.text.slice(0,PROTOCOL_RAW_KEEP),recoveryMethod:recovery.method,repair:{attempted:true,result:'rejected',firstProblems:[firstError]}},'The source-blind verifier could not produce bindable scripts');
          return;
        }
        logJob(jobId,{kind:'info',roleId:lead.id,text:'The bounded verifier repair returned scripts bound to every host-script criterion.'});
      }
      acceptanceContract=bound.contract;
    }
    // `verify` is optional (§28): a plan may declare deterministic checks.
    const raw = validation.tasks!;
    const titles = new Map<string, string>();
    /* v6.6.6.9 WS-A — plan corrections for stripped benchmark metadata (visible before approval). */
    const benchmarkCorrections: string[] = [];
    let tasks: HubTask[] = raw.map((t, i) => {
      const id = `t_${Date.now().toString(36)}_${i}`;
      const title = String(t.title ?? `Task ${i + 1}`).slice(0, 120);
      titles.set(title.toLowerCase(), id);
      /* §5.4 — the validator already resolved this against the crew and
         recorded any substitution structurally. The REQUESTED id travels with
         the task so nothing downstream can mistake LocAI's rewrite for what the
         Lead actually wrote. */
      const roleId = t.role ?? lead.id;
      /* §28 — a plan may DECLARE deterministic verification. Only the two
         shapes the runner can actually check are accepted, and a script name is
         validated against the same allowlist the runner enforces, so a plan
         cannot smuggle in an arbitrary command by naming it here. */
      const checks = alignChecksToOutputAuthority(job, parsePlanChecks(t.verify, { active: activeBenchmarkId(job), task: t.title, corrections: benchmarkCorrections }));
      return {
        id, title, detail: String(t.detail ?? ''), roleId, status: 'todo', dependsOn: [],
        createdBy: 'lead', order: i, spendUsd: 0,
        ...(t.requiredOutputTokens?{outputRequirement:{minimumTokens:t.requiredOutputTokens,basis:t.outputRequirementBasis!,channel:t.executionRequirements?'execution' as const:'response' as const}}:{}),
        ...(t.requiresAudio === true ? { requiresAudio: true } : {}),
        ...(t.tools?.length ? { requiredTools: t.tools } : {}),
        ...(t.recommendedTools?.length?{recommendedTools:t.recommendedTools}:{}),
        ...(t.executionRequirements?{executionRequirements:t.executionRequirements}:{}),
        ...(t.structuredOutput ? { requiresStructuredOutput: true } : {}),
        ...(t.roleSubstituted ? { roleSubstituted: true, requestedRoleId: t.requestedRole } : {}),
        ...(t.claims?.length ? { claimIds: t.claims } : {}),
        ...(t.ticketIds?.length ? { ticketIds: t.ticketIds } : {}),
        ...(checks.length ? { checks } : {}),
      };
    });
    raw.forEach((t, i) => {
      tasks[i].dependsOn = (t.dependsOn ?? []).map(d => titles.get(String(d).toLowerCase())).filter((x): x is string => !!x && x !== tasks[i].id);
    });
    /* Owner-smoke correction — the Lead may understand that GPT-Audio can
       listen yet miss that it MUST listen on every request. Normalize that
       one invalid assignment before approval, visibly. Audio tasks are never
       silently reassigned: their exact listener remains owner-controlled. */
    /* v6.6.6.5 Gate A — BEFORE any routing: an audio analysis task is marked
       listen-only and loses any deliverable check the Lead attached to it, so
       capability routing judges it as a LISTENER (GPT-Audio stays eligible).
       The writer is the only owner of the file. */
    const separated = separateAnalysisObligations(tasks);
    tasks = separated.tasks;
    const routed = routeTasksForTurnPayload(job, tasks);
    tasks = routed.tasks;
    const payloadRoutingWarnings = [...benchmarkCorrections, ...separated.warnings, ...routed.warnings];
    const planNormalizations: PlanNormalization[] = [...routed.normalizations];
    /* v6.6.1 — ONE designated producer per interactive artifact. A Lead that
       declared `interactiveWeb` verify designates its task; otherwise the
       odd-meter preset designates the DEEPEST writer task that matches the
       build — never a read-only verifier, never an early interface skeleton
       that a later writer task builds on. */
    designateArtifactProducer(job, tasks);
    /* v6.6.6.6 Gate C — producer checks come from the canonical benchmark
       contract (the behold branch keyed on the preset NAME is gone). Odd-meter
       keeps its designation rule above; its checks are attached there. */
    {
      const bm = benchmarkForJob(job);
      if (bm?.producer && benchmarkAdapter(job)?.producerRule !== 'deepest-writer') {
        const producer = [...tasks].reverse().find(task => bm.producer!.match.test(`${task.title} ${task.detail}`)) ?? tasks[tasks.length - 1];
        if (producer) producer.checks = bm.producer.checks.map(c => ({ ...c }));
      }
    }
    tasks = tasks.map(task => task.checks?.length
      ? { ...task, checks: alignChecksToOutputAuthority(job, task.checks) }
      : task);
    /* v6.6.6.4 Gate I — an older-style plan (the owner smoke: "Write
       tablature.md" → GPT Audio) is split BEFORE approval, visibly. */
    /* v6.6.6.9 WS-A — benchmark-owned normalization runs ONLY for the active
       benchmark; the Tablature split + tablature.md obligation is its adapter. */
    const adapted = benchmarkAdapter(job)?.normalizePlan?.(job, tasks, ADAPTER_HELPERS) ?? { tasks, warnings: [] as string[] };
    tasks = adapted.tasks;
    payloadRoutingWarnings.push(...adapted.warnings);
    const capabilityRouted = routeTasksForTurnPayload(job, tasks);
    tasks = capabilityRouted.tasks;
    payloadRoutingWarnings.push(...capabilityRouted.warnings);
    planNormalizations.push(...capabilityRouted.normalizations);

    /* v6.4.3 (§27) — a malformed plan fails LOUDLY here rather than becoming a
       job that reports itself idle while a task waits on a dependency that can
       never settle. Self-dependencies are already filtered above; a cycle
       between two or more tasks is not, and is what this catches. The offending
       edges are dropped so the plan is still runnable, and the Lead is told
       what was removed rather than the plan silently differing from its reply. */
    /* ⚠️ v6.4.3 (§27) — LocAI MAY REPAIR A MALFORMED GRAPH; IT MAY NOT QUIETLY
       CHANGE THE LEAD'S PLAN AND RUN IT.
       A cycle makes a plan permanently unrunnable, so rejecting it outright
       would waste a turn the user paid for. Breaking one edge makes it runnable
       — but that is a change to what the Lead proposed, so every removed edge is
       PERSISTED on the job and rendered on the board before approval. The plan
       still stops at the same consent gate it always did; what the user approves
       is now the corrected graph, described. */
    const faults = validateTaskDependencies(tasks);
    const repairs: PlanRepair[] = [];
    if (faults.length) {
      for (const f of faults) {
        logJob(jobId, { kind: 'error', roleId: lead.id, text: `Dependency problem in the plan — ${f.detail}` });
      }
      const titleOf = (id: string) => tasks.find(x => x.id === id)?.title ?? id;
      for (const c of faults.filter(f => f.kind === 'cycle')) {
        const from = c.taskIds[c.taskIds.length - 2];
        const target = c.taskIds[c.taskIds.length - 1];
        const t = tasks.find(x => x.id === from);
        if (!t || !t.dependsOn.includes(target)) continue;
        t.dependsOn = t.dependsOn.filter(d => d !== target);
        repairs.push({
          taskId: t.id,
          taskTitle: t.title,
          removedDependencyId: target,
          removedDependencyTitle: titleOf(target),
          reason: c.detail,
          at: Date.now(),
        });
      }
      requestAttention('hub', 'blocked', `Plan had ${faults.length} dependency problem${faults.length === 1 ? '' : 's'}`);
    }
    // The final output task carries acceptance through the ordinary verifier
    // and bounded causal repair path, including non-code/content jobs.
    const acceptanceTarget=[...tasks].reverse().find(t=>t.artifactExpectation==='interactive-web')??tasks.at(-1);
    if(acceptanceTarget)acceptanceTarget.checks=[...(acceptanceTarget.checks??[]),{kind:'acceptance'}];

    patchJob(jobId, {
      goal: job.goal, acceptanceContract,acceptanceEvidence:undefined,
      status: tasks.length ? 'planned' : 'draft', tasks, planText: text, planStale: false,
      /* v6.8.7.5 Gate 4 — which criterion covers each brief line, and what the page will ask the host for. A new plan
         always needs a new answer about live proof (Gate 5). */
      ...(job.brief ? { brief: { ...job.brief, coverage: readBriefCoverage(recovery.value, briefLines(job.brief).length) } } : {}),
      hostAbilities: readHostAbilities(recovery.value), liveProof: undefined,
      pendingPlanRevision: undefined,
      planSemanticBasis: planSemanticBasis({ ...job, tasks }),
      ...(job.pendingPlanRevision ? { planRevision: (job.planRevision ?? 0) + 1 } : {}),
      consentAt: undefined, approvedRevision: undefined, approvedPlanFingerprint: undefined,
      planRepairs: repairs.length ? repairs : undefined,
      /* §5.4 — a successful turn clears the previous failure record. The raw
         reply of the SUCCESSFUL turn is `planText`, as it always was. */
      planFailure: undefined,
      planWarnings: [...validation.warnings, ...payloadRoutingWarnings].length ? [...validation.warnings, ...payloadRoutingWarnings] : undefined,
      planNormalizations: planNormalizations.length ? planNormalizations : undefined,
      planRoleSubstitutions: validation.roleSubstitutions.length ? validation.roleSubstitutions : undefined,
      /* §6 — coverage is computed from the SAME frozen manifest the bench will
         grade against, over the tasks that actually landed on the board. */
      claimCoverage: frozenPlan
        ? (() => {
          const cov = computeClaimCoverage(
            { release: frozenPlan.release, schema: frozenPlan.schema, claims: frozenPlan.claims, parserVersion: frozenPlan.parserVersion },
            tasks.map(t => ({ id: t.id, title: t.title, roleId: t.roleId, requestedRoleId: t.requestedRoleId, claimIds: t.claimIds })),
          );
          return {
            mapped: cov.mapped, requiredTotal: cov.requiredTotal, unmapped: cov.unmapped,
            unknownClaimIds: cov.unknownClaimIds, unclaimedTaskIds: cov.unclaimedTaskIds, at: Date.now(),
          };
        })()
        : undefined,
    });
    if (job.workContext?.repairBundle) {
      linkTicketTasks(jobId, tasks.map(task => ({ taskId: task.id, ticketIds: task.ticketIds ?? [] })));
    }
    if (frozenPlan) {
      const cov = claimCoverageFor({ ...job, tasks, settings: job.settings });
      logJob(jobId, {
        kind: cov && coverageApprovalBlockers(cov).length ? 'error' : 'info', roleId: lead.id,
        text: cov
          ? `${describeCoverage(cov)}.${cov.unmapped.length ? ` Unmapped: ${cov.unmapped.join(', ')}. Approve Plan is unavailable until every required claim is mapped.` : ' Every required release claim has a task.'}`
          : 'Build From Plan: claim coverage could not be computed.',
      });
    }
    for (const w of validation.warnings) {
      logJob(jobId, { kind: 'info', roleId: lead.id, text: `Plan correction: ${w}` });
    }
    for (const w of payloadRoutingWarnings) {
      logJob(jobId, { kind: 'info', roleId: lead.id, text: `Payload routing correction: ${w}` });
    }
    for (const r of repairs) {
      logJob(jobId, {
        kind: 'info', roleId: lead.id,
        text: `LocAI removed one dependency to make the plan runnable: "${r.taskTitle}" no longer waits for "${r.removedDependencyTitle}". Review the board before approving.`,
      });
    }
    refreshEstimate(jobId);
    logJob(jobId, { kind: 'info', roleId: lead.id, text: tasks.length ? `Plan ready: ${tasks.length} tasks. Planning cost ${turnUsd > 0 ? `$${turnUsd.toFixed(4)}` : '$0.0000'}. Review the board, move anything, then approve. No worker tasks run until you do.` : 'The Lead returned no tasks. Its reply is kept under Plan text.' });
    if (tasks.length) emitHubEvent(jobId, 'plan.ready', { reason: `${tasks.length} tasks` });
    /* Corrective 3 — a Lead with no tools says what it was not given as questions inside the plan; they are shown, not acted on. */
    { const asks = (recovery.value as { questions?: unknown }).questions; const qs = Array.isArray(asks) ? asks.filter((q): q is string => typeof q === 'string' && !!q.trim()).slice(0, 2).map(q => q.trim().slice(0, 500)) : [];
      if (qs.length) logJob(jobId, { kind: 'info', roleId: lead.id, text: `${lead.name} planned without something it wanted to know. ${qs.map((q, i) => `Question ${i + 1}: ${q}`).join(' ')} Answer in the conversation and revise the plan, or approve it as it is.` }); }
    {
      const pj = jobs.find(x => x.id === jobId);
      const corrections = (pj?.planNormalizations?.length ?? 0) + (pj?.planWarnings?.length ?? 0) + (pj?.planRepairs?.length ?? 0);
      if (corrections) emitHubEvent(jobId, 'plan.normalized', { reason: `${corrections} correction${corrections === 1 ? '' : 's'} before approval` });
      if (tasks.length && !pj?.consentAt) emitHubEvent(jobId, 'plan.awaiting-approval');
    }
    requestAttention('hub', 'plan-approval', 'A plan is waiting for your approval');
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    /* §5.4 — whatever arrived before the throw is kept, and the message only
       claims the reply was kept when there actually is one. `rawReply` is
       populated the moment the turn returns, so a transport error mid-stream
       still leaves the owner with what was paid for.
       v6.8 §4.8 — a non-abort failure now leaves a REAL failure record, so the
       board shows the reason and a working Retry planning control instead of
       log copy pointing at a button that did not exist. */
    if (/abort/i.test(msg)) {
      patchJob(jobId, { status: 'draft', ...(rawReply ? { planText: rawReply } : {}) });
      emitHubEvent(jobId, 'plan.cancelled', { reason: msg.slice(0, 200) });
      logJob(jobId, { kind: 'error', roleId: lead.id, text: 'Planning stopped.' });
    } else {
      const leaseLost = /lease|stale hub execution owner/i.test(msg);
      const failure: PlanAttemptFailure = {
        ...failureBase(), stage: 'turn-failed', problems: [safeDiagnostic(e, 400)],
        rawResponse: rawReply, rawChars: rawReply.length,
        ...(leaseLost ? { retryable: false, nonRetryableReason: 'another LocAI window now owns this job. Reopen it there, or reload this window first.' } : {}),
      };
      patchJob(jobId, { status: 'draft', ...(rawReply ? { planText: rawReply } : {}), planFailure: failure });
      emitHubEvent(jobId, 'plan.failed', { reason: msg.slice(0, 200) });
      logJob(jobId, {
        kind: 'error', roleId: lead.id,
        text: rawReply
          ? `Planning failed: ${msg}. The Lead's reply is kept — open "Plan text" on the board to read it. That attempt cost $${turnUsd.toFixed(4)}; nothing was retried automatically.${planFailureRetryable(failure) ? ' Retry planning is available on the board.' : ` Retry is not available: ${failure.nonRetryableReason}`}`
          : `Planning failed before any reply arrived: ${msg}. Nothing was retried automatically.${planFailureRetryable(failure) ? ' Retry planning is available on the board.' : ` Retry is not available: ${failure.nonRetryableReason}`}`,
      });
    }
  } finally {
    /* Gate 7 corrective 2 — what this planning attempt cost, beside the estimate it was shown with. */
    patchJob(jobId, j => (j.planBudget ? { planBudget: { ...j.planBudget, spentUsd: Math.max(0, j.totalUsd - planSpentBefore) } } : {}));
    releaseController(jobId, owned);
  }
}

/**
 * v6.8.8.5 Gate A (A1) — what the checker reads: the files, a code job's change (its diff), and on the CI lane what ran on
 * the CI Mac for the pushed commit, check by check (v6.8.8.4 session 5, G2). One place: the review batch sends exactly this
 * and the prompt-contract test reads exactly this.
 */
export function checkerContentFor(job: HubJob, task: HubTask, files: Array<{ name: string; text: string }>, source?: { changes?: unknown; diffText?: string }): string {
  const ciNow = job.build ? job.build.receipts.filter(r => r.ci).at(-1) : undefined;
  const ci = ciNow?.ci ? { commit: ciNow.sha, run: ciNow.ci.runId, verdict: ciVerdict({ state: ciNow.ci.state as CiRun['state'], evidence: ciNow.ci.evidence, checks: ciNow.ci.checks, required: ciNow.ci.required }), ...ciCoverage({ evidence: ciNow.ci.evidence, evidenceCode: ciNow.ci.evidenceCode, checks: ciNow.ci.checks }) } : undefined;
  return JSON.stringify({ files, ...(job.codeJob ? { changes: source?.changes, diff: source?.diffText } : { result: files.length ? undefined : task.result }), ...(ci ? { ciOnTheCiMac: ci } : {}) });
}
/** v6.8.8.5 Gate A (A1): a repository job's checker turn: the seat (on a different provider from the writer that ran) and
 *  the text reviewCriteria sends it. It is sent with no tools (sourceBlind): everything it judges is in the text. */
export function checkerTurnFor(job: HubJob, task: HubTask, criteria: AcceptanceCriterion[], files: Array<{ name: string; text: string }>, source?: { changes?: unknown; diffText?: string }): { role: HubRole | undefined; system: string; user: string } {
  const role = diffReviewer(job.roles, writerThatRan(task, job.roles));
  return { role, ...reviewerPrompt(job.acceptanceContract?.goal ?? job.goal, criteria, checkerContentFor(job, task, files, source)) };
}

/**
 * v6.8.8.5 Gate A (A1) — a worker's turn (system text and first user message), assembled in ONE place. runJob sends exactly
 * this; the prompt-contract test (A2) reads exactly this. Its file and workspace tools come from toolsForRole, made from the
 * same workspace description (hubJobWorkspace.ts). Reads the job and its ledger; changes nothing.
 */
export async function workerTurnFor(j: HubJob, task: HubTask, role: HubRole): Promise<{ system: string; user: string }> {
  const jobId = j.id;
  const proj = () => projectFor(jobs.find(x => x.id === jobId) ?? j);
  const deps_ = j.tasks.filter(t => task.dependsOn.includes(t.id) && t.result);
  const readable = [...(task.repairFileNames ?? []), ...workerReadableNames(jobId, task.id)];
  const isProducer = task.artifactExpectation === 'interactive-web';
  // (code-change producers get the contained-code briefing above instead)
  const verifier = isVerifierTask(j, task);
  const checks = effectiveChecks(j, task);
  const upstream = workerReadableNames(jobId, task.id).filter(n => !(task.producedFiles ?? []).includes(n) || task.repairOfTaskId);
  const briefing: string[] = [];
  if (upstream.length) {
    briefing.push(`FILES ALREADY WRITTEN IN THIS JOB (read them with read_file before building on or checking them — do not guess their contents):\n${upstream.map(n => `- ${n}`).join('\n')}`);
  }
  if (j.codeJob) {
    const rec = j.codeJob.change;
    /* v6.8.8.5 Gate A (A1): the same description that makes this seat's files line and its tool list. */
    briefing.push(jobWorkspace(j, role, scopedFiles(j, proj(), readable)).briefing!);
    /* v6.8.8.5 session 2 (Gate B, B3): the earlier tasks' notes and the files they read, not their raw tool results. */
    const carried = earlierTaskNotes(j, task);
    if (carried) briefing.push(carried);
    if (verifier && rec) {
      briefing.push(`DETERMINISTIC RESULTS (LocAI): ${rec.checks.map(c => `${c.script}: ${c.ok ? 'passed' : 'failed'}`).join(', ') || 'none yet'}. Read the change with workspace_diff and the files with workspace_read, and check it against the ticket acceptance criteria.`);
    }
  }
  if (isProducer || (task.repairOfTaskId && checks.some(c => c.kind === 'interactive-web'))) {
    briefing.push([
      'YOU PRODUCE THE INTERACTIVE WEB ARTIFACT (entry index.html). LocAI assembles it from the files above plus yours and checks it deterministically:',
      '- every <script src> / stylesheet the entry references must exist in the Project;',
      '- every element id the JavaScript looks up (getElementById / querySelector("#…")) must exist in the HTML;',
      '- JavaScript must parse; no framework, npm, ES module imports or remote resources;',
      '- load scripts with a classic <script src="…"> at the end of <body> (or with defer).',
      'Read the existing files first, then write or edit what is needed so the pieces work together.',
      /* v6.8.7.5 Gate 4/5 — the one page API and the EXACT locai.runtime.json text ("capabilities" included), from the
         capability sheet. The text is built from the plan's host abilities for every job; an active benchmark's own
         manifest wins for that benchmark. */
      (() => { const m = benchmarkRuntimeRequirement(benchmarkForJob(j)).manifest; return hostSheet(j.hostAbilities, m ? canonicalManifestText(m as never) : usesHost(j.hostAbilities) ? manifestTextForAbilities(j.hostAbilities!) : undefined); })(),
      checks.length ? `Declared checks: ${checks.map(describeCheck).join('; ')}.` : '',
    ].filter(Boolean).join('\n'));
  }
  if (verifier) {
    briefing.push([
      'YOU ARE VERIFYING THE ARTIFACT. Read every artifact file listed above with read_file. Check it against the goal:',
      'controls exist and are wired, element ids match between HTML and JavaScript, the behaviour the goal asks for is implemented, and nothing depends on remote resources.',
      'Report concrete findings with file names, exact revision/hash and receipt links. Categorize as ARTIFACT_DEFECT, TEST_CONTRACT_DEFECT, ENVIRONMENT_LIMIT, UNVERIFIED or PASS. Do not rewrite the product or change the approved criteria. DOM labels do not establish canvas motion; unavailable execution remains UNVERIFIED. Model advice cannot supersede native checks.',
      `APPROVED ACCEPTANCE: ${JSON.stringify(j.acceptanceContract??null)}\nHOST EVIDENCE (not a model assertion): ${JSON.stringify(j.acceptanceEvidence??[]).slice(0,24000)}`, 
      'End your report with exactly one line: `VERDICT: PASS`, `VERDICT: CONCERNS` or `VERDICT: FAIL`.',
    ].join('\n'));
  }
  if (task.resumeFromLedger) {
    const ledgerTask = peekLedger(jobId)?.tasks[task.id];
    if (ledgerTask) {
      const { buildResumePacket } = await import('./buildCrew');
      briefing.push(buildResumePacket(j, task, ledgerTask, {
        repoLabel: j.codeJob?.staged?.label,
        diffText: j.codeJob?.change?.diffText,
      }));
    }
  }
  if (task.revisionRequest) {
    briefing.push(`OWNER REVISION REQUEST (the previous revision was sent back — address this):\n${task.revisionRequest}`);
  }
  /* v6.8.8.5 Gate L (L2) — the seat is told its own budget for the turn, from the job's limits. */
  briefing.push(seatBudgetText(j));
  if(j.acceptanceContract)briefing.push(`APPROVED SUCCESS CRITERIA AND FIXED VERIFIER INTERACTIONS:\n${JSON.stringify(j.acceptanceContract.criteria)}\nImplement the requested outcome, including these stable controls. Do not change success criteria or return a self-asserted pass flag. Exact failed criteria from previous revisions:\n${JSON.stringify(j.acceptanceEvidence?.filter(r=>r.status!=='PASS')??[])}`);
  /* v6.8.8.5 session 4 (Gate 0.1): the job's goal is the crew's; the seat's own task is in its turn. Cause (job_mx7mlc44_6mv6):
     a writer read the whole job's "It is done when" list and kept other tasks' lines as its own REMAINING. */
  const system = `You are the ${role.name} in a small crew. ${role.brief}\n\nGoal of the job: ${j.goal}\n\nThe goal is the whole crew's; other tasks own parts of it. Your own task is the one in your turn ("YOUR TASK").\n\n${filesIndex(j, proj(), role, readable)}\n\nProject instruction: ${proj()?.systemPrompt || '(none)'}\n\nWhen finished, end with a short report of what you did and anything the Lead should know.`;
  const user = `YOUR TASK: ${task.title}\n${task.detail}`
    + (briefing.length ? `\n\n${briefing.join('\n\n')}` : '')
    /* v6.6.6.4 Gate I — an audio task's transcription is the writer's ONLY
       source of notes, so it passes at a larger cap. */
    + (deps_.length ? `\n\nResults of tasks this depends on:\n${deps_.map(d => `### ${d.title}\n${(d.result ?? '').slice(0, d.requiresAudio ? 12000 : 4000)}`).join('\n\n')}` : '')
    /* v6.6.6.4 Gate I — an audio turn carries no file tools, so a proof-listen
       task receives the CURRENT files its dependencies wrote, inline. */
    + (task.requiresAudio === true ? await upstreamFilesForListener(j, deps_) : '');
  return { system, user };
}

/** v6.8.8.5 Gate A (A1): the tools a seat's turn is offered for its files and workspace, as toolsForRole makes them. */
export const workerToolsFor = (job: HubJob, role: HubRole) => toolsForRole(job, role) ?? [];

/** Runs an approved plan: tasks whose dependencies are settled run in
 *  parallel, one at a time per role, up to settings.maxParallel. */
export async function runJob(deps: HubEngineDeps, jobId: string): Promise<void> {
  acceptanceEngines.set(jobId,deps);
  await ensureProjectsLoaded();
  let job = jobs.find(j => j.id === jobId); if (!job) return;
  if (isJobBusy(jobId)) return; // one scheduler per job; a running loop picks up newly settled work
  const preflight = preflightHubJob(job, projectFor(job));
  if (preflight.length) {
    logJob(jobId, { kind: 'error', text: `Run stopped before any provider call: ${preflight.map(i => i.message).join(' ')}` });
    requestAttention('hub', 'blocked', preflight[0].message);
    return;
  }
  if (job.planStale) { logJob(jobId, { kind: 'error', text: 'The job changed after planning. Update Plan before it can run.' }); return; }
  /* §3.4 — source or plan moved after approval: execution cannot silently
     continue against inputs nobody approved. */
  const drift = buildInputDriftFor(job);
  if (drift.length) {
    logJob(jobId, { kind: 'error', text: `Execution stopped: ${drift.join(' ')}` });
    requestAttention('hub', 'blocked', 'Build inputs changed after approval');
    emitHubEvent(jobId, 'plan.failed', { reason: 'build input drift' });
    return;
  }
  const codeProblems = codeJobRunProblems(job);
  if (codeProblems.length) {
    logJob(jobId, { kind: 'error', text: `Run stopped before any provider call: ${codeProblems.join(' ')}` });
    requestAttention('hub', 'blocked', codeProblems[0]);
    return;
  }
  if (!job.consentAt) { logJob(jobId, { kind: 'error', text: 'Approve the plan first — that is the standing consent for this job.' }); return; }
  if (job.approvedPlanFingerprint && planFingerprint(job) !== job.approvedPlanFingerprint) {
    logJob(jobId, { kind: 'error', text: 'The executable plan no longer matches the approved revision. Reapprove before it can run.' });
    requestAttention('hub', 'plan-approval', 'Plan changed after approval');
    return;
  }
  const authorityProblem=executionAuthorityProblem(job);
  if(authorityProblem){patchJob(jobId,j=>({tasks:j.tasks.map(t=>t.status==='todo'?{...t,holdpoint:{kind:'waiting-authority' as const,reason:authorityProblem,at:Date.now()}}:t)}));logJob(jobId,{kind:'info',text:authorityProblem});requestAttention('hub','plan-approval',authorityProblem);return;}
  const { reconcileJob } = await import('./hubReconcile');
  reconcileJob(jobId);
  job = jobs.find(j => j.id === jobId)!;
  const { executionPreflight } = await import('./hubPreflight');
  if (typeof deps.getConnections !== 'function') {
    throw new Error('runJob is missing getConnections; execution preflight cannot guess connection state.');
  }
  const connections = deps.getConnections();
  lastHubConnections=connections;
  const exec = executionPreflight(job, projectFor(job), connections);
  if (!exec.ok) {
    logJob(jobId, { kind: 'error', text: `Execution preflight blocked the run: ${exec.issues.filter(i => i.severity === 'block').map(i => i.message).join(' ')}` });
    requestAttention('hub', 'blocked', exec.issues.find(i => i.severity === 'block')?.message ?? 'Preflight failed');
    emitHubEvent(jobId, 'scheduler.blocked', { reason: 'execution preflight' });
    return;
  }
  if (isJobBusy(jobId)) return;
  patchJob(jobId, j => ({
    recoveryLog: [...(j.recoveryLog ?? []), { at: Date.now(), kind: 'preflight', text: `Execution preflight: ${exec.ready} configuration checks passed${exec.issues.length ? `; ${exec.issues.length} notes` : ''}. This is setup, not artifact verification.` }],
  }));
  if (job.revisionOf && !job.tasks.some(t => t.startedAt)) await restoreRevisionBase(jobId);
  if (isJobBusy(jobId)) return;
  const owned = await claimController(jobId, 'execution');if(!owned)return;
  const ctrl = owned.ctrl;
  /* Gate G — a closing-review repair continues under the same consent once
     this run has released its controller. */
  let rerunAfterRepair = false;
  clearAttention('hub', 'plan-approval');
  const resumed = !!job.startedAt;
  const policy = reviewPolicyOf(job.settings);
  /* v6.6.6.9 final recovery A — a revision run returns to OWNER review at its end (never an automatic Lead review). */
  patchJob(jobId, { status: 'running', startedAt: job.startedAt ?? Date.now(), finalReview: undefined, ...(job.objectiveDisposition === 'revision-requested' ? { objectiveDisposition: undefined } : {}) });
  emitHubEvent(jobId, resumed ? 'scheduler.resumed' : 'scheduler.started', { reason: `review policy ${policy}` });
  if (job.ticketIds?.length) markTicketsInProgress(job.ticketIds);
  /* v6.6.4 §7/§9 — the build owns the state: durable ledger before any worker. */
  await loadLedger(jobId);
  updateJobLedger(jobId, {
    state: 'running', ceilingUsd: spendingAuthority(job).enforcedJobCeilingUsd, totalUsd: job.totalUsd,
    failover: effectiveFailover(job.settings),
    workspaceId: job.codeJob ? jobId : undefined,
    baseline: job.codeJob?.staged ? { kind: job.codeJob.source?.kind ?? 'root', label: job.codeJob.staged.label, fingerprint: job.codeJob.staged.baseFingerprint } : undefined,
  });
  reclaimStaleLeases(jobId, Date.now(), outputSettledIn(job));
  logJob(jobId, { kind: 'info', text: `Running under standing consent (${job.settings.maxParallel} at once · review: ${policy === 'every-task' ? 'every task' : policy === 'final-output' ? 'final artifact' : 'off'}${job.settings.output === 'repo' ? ' · repository writes queue for approval' : ''}). Stop aborts every in-flight turn.` });
  const busy = new Set<string>();
  const proj = () => projectFor(jobs.find(j => j.id === jobId)!);
  const currentTask = (id: string) => jobs.find(x => x.id === jobId)?.tasks.find(t => t.id === id);
  let haltScheduler = false;

  const runTask = async (task: HubTask) => {
    const j = jobs.find(x => x.id === jobId)!;
    const role = resolveExecutionSeat(j,task);
    if(!role){patchJob(jobId,jj=>({tasks:jj.tasks.map(t=>t.id===task.id?{...t,status:'todo',holdpoint:{kind:'waiting-owner',reason:'No approved complete execution seat matches this attempt.',at:Date.now()}}:t)}));haltScheduler=true;return;}
    busy.add(role.id);
    try {
    if(task.recoveryNotBefore){
      await waitRecoveryBackoff(task.recoveryNotBefore,ctrl.signal);
      await assertJobLease(owned.lease);
      const liveJob=jobs.find(j=>j.id===jobId)!,liveTask=currentTask(task.id)!;
      const seats=evaluateHubReplacements(liveJob,liveTask,{connections,catalogs:lastHubCatalogs,includeCurrent:true});
      const candidate=seats.find(c=>c.executionRoleId===role.id);
      const boundary=automaticRecoveryProblem(liveJob,liveTask,role.id,Date.now(),true)??candidate?.blocked??(!candidate?'Current catalog/credential evidence does not permit the same-seat retry.':undefined);
      if(boundary){patchJob(jobId,j=>({tasks:j.tasks.map(t=>t.id===task.id?{...t,status:'todo',recoveryNotBefore:undefined,holdpoint:{kind:'paused-safely',reason:boundary,at:Date.now()}}:t)}));haltScheduler=true;return;}
      patchJob(jobId,j=>({tasks:j.tasks.map(t=>t.id===task.id?{...t,recoveryNotBefore:undefined}:t)}));
    }
    publishActiveAttempt({
      jobId, taskId: task.id, logicalRoleId: task.roleId, executionRoleId: role.id,
      provider: role.provider, model: role.model, resource: role.resource,
      attempt: (task.attempts ?? 0) + 1, state: 'dispatching', selectedAt: task.workerOverride?.at ?? Date.now(),
    });
    // Counted here so `firstPass` and `repairRounds` are facts rather than guesses.
    patchJob(jobId, jj => ({ tasks: jj.tasks.map(t => t.id === task.id ? { ...t, status: 'doing', startedAt: Date.now(), attempts: (t.attempts ?? 0) + 1, verification: undefined, checkResults: undefined, verifiedArtifactIds: [], producedArtifactIds: [], reviewedArtifactIds: [], modelVerdict: undefined, finalOutcome: 'unreviewed', note: undefined } : t) }));
    /* §9 — checkpoint immediately BEFORE the provider call, so an interrupted
       worker leaves durable state rather than a gap. */
    ensureTaskLedger(jobId, task);
    /* v6.6.6.6 — checkpoint validity includes the dependency outputs. A
       checkpoint made against inputs that have since changed is stale: it is
       invalidated (history kept) and this becomes a fresh attempt, never a
       resume, so the continuity guard judges the new attempt, not the old one. */
    const inputFingerprint = dependencyInputFingerprint(j, task);
    {
      const prior = peekLedger(jobId)?.tasks[task.id];
      if (prior?.inputFingerprint && prior.inputFingerprint !== inputFingerprint) {
        invalidateTaskCheckpoint(jobId, task.id, { reason: 'dependency outputs changed since the last checkpoint', inputFingerprint });
        logJob(jobId, { kind: 'info', taskId: task.id, text: `"${task.title}": its inputs changed since the last checkpoint, so this is a fresh attempt (prior attempts kept in history).` });
      }
    }
    const resumeFrom = peekLedger(jobId)?.tasks[task.id];
    /* v6.6.4.2 — execution truth is the contained copy itself, never the last
       record of it. A reload that lost the post-mutation checkpoint also lost
       the change record, so re-derive before judging continuity. */
    const live = await liveWorkspaceTruth(j);
    const continuity = resumeFrom
      ? resumeContinuityReason({ authority: fileAuthorityOf(job ?? {}), task: resumeFrom, jobLedger: peekLedger(jobId), liveFingerprint: live.fingerprint, workspaceClean: live.clean })
      : null;
    if (continuity) {
      logJob(jobId, { kind: 'error', taskId: task.id, text: continuity });
      requestHaltedJobAttention(jobId, 'blocked', continuity);
      patchJob(jobId, jj => ({ tasks: jj.tasks.map(t => t.id === task.id ? { ...t, status: 'todo', activity: undefined, note: continuity } : t) }));
      haltScheduler = true;
      return;
    }
    const lastAttempt = resumeFrom?.attempts.length ? resumeFrom.attempts[resumeFrom.attempts.length - 1] : undefined;
    acquireLease(jobId, task.id, {
      roleId: role.id, provider: role.provider, model: role.model,
      environmentId: taskNeedsExecution(j,task) ? resolveExecutionEnvironment(registryKeyFor(role.provider),role.model,'hub',hubExecutionContract(j,role,task).requirements,hubExecutionContract(j,role,task).config?.environmentId,hubExecutionContract(j,role,task).config?.allowance?.network).environment?.id : undefined,
      /* A fresh attempt after invalidation does not "resume" the stale one. */
      resumedFromAttemptId: lastAttempt && !lastAttempt.invalidated ? lastAttempt.id : undefined,
      inputFingerprint: inputFingerprint || undefined,
    });
    const checkpointOk = await saveLedger(jobId);
    if (!checkpointOk) {
      logJob(jobId, { kind: 'error', taskId: task.id, text: 'Build Ledger checkpoint failed — the worker was not started. Fix local storage and retry.' });
      requestHaltedJobAttention(jobId, 'blocked', 'Build Ledger could not be stored');
      interruptLease(jobId, task.id, { reason: 'Durable checkpoint write failed before the provider call.', failureClass: 'adapter-defect', summary: 'Storage failed before the worker launched.' });
      await saveLedger(jobId);
      patchJob(jobId, jj => ({ tasks: jj.tasks.map(t => t.id === task.id ? { ...t, status: 'todo', activity: undefined, holdpoint:{kind:'blocked-product-defect',reason:'Checkpoint storage failed; no worker was started.',at:Date.now()}, note: 'Checkpoint storage failed; worker was not started.' } : t) }));
      haltScheduler = true;
      return;
    }
    if (task.repairOfTaskId) {
      for (const id of [...new Set([...(task.producedArtifactIds ?? []), ...(task.inputArtifactIds ?? [])])]) {
        updateArtifactState(j.projectId, id, { verification: 'repairing' });
      }
    }
    const deps_ = j.tasks.filter(t => task.dependsOn.includes(t.id) && t.result);
    const producerAbove = producerAncestorOf(j, task.id);
    const inputArtifactIds = [...new Set([
      ...deps_.flatMap(t => [...(t.producedArtifactIds ?? []), ...(t.verifiedArtifactIds ?? [])]),
      ...(producerAbove?.producedArtifactIds ?? []),
      ...(j.afterJobId ? (proj()?.artifacts ?? []).filter(a => a.lineage?.jobId === j.afterJobId || a.runId === j.afterJobId).map(a => a.id) : []),
      ...(task.repairOfTaskId ? (task.inputArtifactIds ?? []) : []),
    ])];
    patchJob(jobId, jj => ({ tasks: jj.tasks.map(t => t.id === task.id ? { ...t, inputArtifactIds } : t) }));
    const verifier = isVerifierTask(j, task);
    const checks = effectiveChecks(j, task);
    /* v6.8.8.5 Gate A (A1): the writer's turn, assembled in ONE place (workerTurnFor), so a test reads exactly what is sent. */
    const { system, user } = await workerTurnFor(j, task, role);
    try {
      // Actual request allowance + broker wire reservation decide admission.
      publishActiveAttempt({
        jobId, taskId: task.id, logicalRoleId: task.roleId, executionRoleId: role.id,
        provider: role.provider, model: role.model, resource: role.resource,
        attempt: (task.attempts ?? 0) + 1, state: 'running', selectedAt: task.workerOverride?.at ?? Date.now(), requestStartedAt: Date.now(),
      });
      emitHubEvent(jobId, 'task.started', { taskId: task.id, reason: `${role.provider}/${role.model}` });
      /* v6.6.6.9 reissue A4 — if this task's worker ALREADY finished (durable output
         checkpoint whose bytes still hash-match), replay only the settle half:
         verification → review → settlement. $0: no provider or worker call. */
      const replay = await recoverableOutput(jobId, task.id);
      if (replay) { emitHubEvent(jobId, 'recovery.verify-existing', { taskId: task.id, reason: `${replay.files} file(s) · no worker call · approved acceptance checks still apply` }); patchJob(jobId, { recoveredAt: Date.now() }); }
      const { text } = replay ? { text: replay.text } : await runHubWorkerTurn(deps, j, role, task, system, user, ctrl.signal, 'worker');
      /* v6.8.8.5 Gate A (A4): a code job's writer turn is recorded as it ran: the tools offered, the grant, the staged commit
         and the count of changed files, so a writer that changed nothing is seen as that, with what it had. */
      if (!replay && j.codeJob && role.canWrite) {
        const changed = await snapshotDiff(jobId).then(d => d.files.length).catch(() => -1);
        const live = jobs.find(x => x.id === jobId) ?? j;
        const record = { at: Date.now(), tools: workerToolsFor(live, role).map(t => t.name), grant: live.build?.grant?.branch ?? null, stagedCommit: live.build?.base?.head ?? null, changedFiles: changed };
        patchJob(jobId, jj => ({ tasks: jj.tasks.map(t => t.id === task.id ? { ...t, writerTurns: [...(t.writerTurns ?? []), record].slice(-12) } : t) }));
      }
      if (!String(text ?? '').trim()) {
        throw new Error('empty completion: the model returned no content');
      }
      if (ctrl.signal.aborted) return;
      await assertJobLease(owned.lease);
      /* v6.6.6.4 Gate H/I — REMOVED: the v6.6.6.3 reply→file materialization
         that wrote a worker's reply into tablature.md. A durable deliverable is
         written by a worker with proven workspace-write capability through its
         file tools; the planner (Gate F) no longer assigns a file-owing task to
         a worker that cannot write, and verification (below) checks the file
         that actually exists. Prose can never become the artifact. */
      if (task.resumeFromLedger) patchJob(jobId, jj => ({ tasks: jj.tasks.map(t => t.id === task.id ? { ...t, resumeFromLedger: false } : t) }));
      const gate = taskIsGated(j, task, role);
      /* v6.6.1 — the task stays `doing` until its deterministic checks settle,
         so no dependant can start against an unchecked result. */
      const verdict = verifier ? parseModelVerdict(text) : undefined;
      patchJob(jobId, jj => ({ tasks: jj.tasks.map(t => t.id === task.id ? {
        ...t, result: text, finishedAt: Date.now(), activity: checks.length ? 'verifying' : undefined,
        ...(verifier ? { modelVerdict: verdict, reviewedArtifactIds: inputArtifactIds } : {}),
      } : t) }));
      /* §9 — checkpoint after the worker response is accepted. */
      checkpointTask(jobId, task.id, {
        checkpointSummary: `${role.name} replied (${String(text ?? '').length} chars).`,
        nextAction: checks.length ? 'Run the approved deterministic checks.' : 'Settle the task.',
        addFilesChanged: currentTask(task.id)?.producedFiles ?? [],
        spendDelta: Math.max(0, (currentTask(task.id)?.spendUsd ?? 0) - (task.spendUsd ?? 0)),
        ...copyFingerprint(jobId),
      });
      await saveLedger(jobId);
      const written = currentTask(task.id)?.producedFiles ?? [];
      if (written.length) emitHubEvent(jobId, 'task.files-written', { taskId: task.id, reason: written.join(', ') });
      emitHubEvent(jobId, 'task.completed', { taskId: task.id });
      if (verifier) attachModelVerdict(jobId, task.id, verdict, role);
      finalizeTaskArtifacts(jobId, task.id);
      const mintedId = outputAuthorityFor(jobs.find(x => x.id === jobId) ?? j) === 'job' ? await finalizeStandaloneInteractiveArtifact(jobId, task.id) : null;
      /* v6.6.6.9 reissue A3 — worker output + artifact identity + immutable snapshot
         are DURABLE before any risky runtime verification / preview bootstrap. */
      await writeOutputCheckpoint(jobId, task.id, mintedId);
      ensureCodeChange(jobId, task.id);
      let verified = false;
      if (checks.length) {
        verified = await verifyAndSettleTask(jobId, task.id, { signal: ctrl.signal, emitOutcome: !gate, finalize: false });
      }
      if(ctrl.signal.aborted)return;
      await assertJobLease(owned.lease);
      const now = currentTask(task.id);
      if (!now) return;
      if (checks.length) {
        const live = jobs.find(x => x.id === jobId);
        checkpointTask(jobId, task.id, {
          receipt: { at: Date.now(), kind: 'check', name: 'verification profile', ok: now.verification === 'passed', detail: (now.checkResults ?? []).map(c => `${c.target}:${c.passed ? 'pass' : 'fail'}`).join(', '), fingerprint: live?.codeJob?.change?.diffHash },
          lastCheck: { at: Date.now(), passed: now.verification === 'passed', detail: (now.checkResults ?? []).filter(c => !c.passed).map(c => c.detail).join(' | ').slice(0, 800) || 'all checks passed' },
          ...copyFingerprint(jobId),
        });
        await saveLedger(jobId);
      }
      if (now.status === 'doing' && !ctrl.signal.aborted) {
        const settleTo: TaskStatus = role.kind === 'lead' ? 'done' : gate ? 'review' : 'done';
        patchJob(jobId, jj => ({ tasks: jj.tasks.map(t => t.id === task.id ? {
          ...t, status: settleTo, activity: undefined,
        } : t) }));
        if (!verified && (role.kind === 'lead' || !gate)) emitTaskOutcome(jobId, task.id, 'succeeded');
        if (settleTo === 'done') completeLease(jobId, task.id, `${role.name} completed "${task.title}".`);
        /* v6.8.2.1 Lane B — Review ends the EXECUTION lease exactly like done (the v6.8.2 canary aged this lease into a
           stale-worker "Resume with…" after the files were already committed). */
        else completeLeaseForReview(jobId, task.id, `${role.name} delivered "${task.title}"; awaiting owner review.`);
        await saveLedger(jobId);
      }
      /* v6.8.2.1 — the canary path: verification ran while the task was still `doing` and itself moved it to Review
         (failed/inconclusive check), so the branch above never ran and the execution lease stayed `leased` until it aged
         into "Resume with…". The worker has delivered; end its lease here too. */
      /* Same seam for a task that verification settled straight to DONE (e.g. a repair whose recheck passed — found by the
         H2 integration rehearsal): its worker delivered, so its execution lease ends too. */
      else if (['review', 'done'].includes(currentTask(task.id)?.status ?? '') && peekLedger(jobId)?.tasks[task.id]?.lease.state === 'leased' && !ctrl.signal.aborted) {
        if (currentTask(task.id)?.status === 'done') completeLease(jobId, task.id, `${role.name} completed "${task.title}" (settled by verification).`);
        else completeLeaseForReview(jobId, task.id, `${role.name} delivered "${task.title}"; verification needs owner attention.`);
        await saveLedger(jobId);
      }
      const after = currentTask(task.id);
      if (after?.status === 'review' && after.verification === 'failed' && policy !== 'every-task' && !ctrl.signal.aborted) {
        /* Standing consent covers a BOUNDED repair of a failed deterministic
           contract. The ceiling is per lineage root and cannot reset. */
        /* v6.6.6.6 Gate A1 — causal routing: an empty upstream input is
           repaired first; the downstream task is not retried without it. */
        const { requestCausalRepair } = await import('./hubRepair');
        const { repair, upstream } = requestCausalRepair(jobId, task.id);
        if (!upstream) logJob(jobId, { kind: repair ? 'info' : 'error', roleId: role.id, taskId: task.id, text: repair
          ? `Verification failed — LocAI queued ${repair.title} (repair ${repair.repairGeneration}/${repair.maxRepairs}) under the approved plan.`
          : `Verification failed and the repair ceiling is reached for "${task.title}". The job will stop for you.` });
      } else if (after?.status === 'review') {
        emitHubEvent(jobId, 'task.review-required', { taskId: task.id, reason: after.verification ?? 'task review' });
        if (jobAttentionActive(jobs.find(j=>j.id===jobId)!)) requestHaltedJobAttention(jobId, after.verification === 'failed' || after.verification === 'skipped' ? 'verifier' : 'task-review',
          after.verification === 'failed' ? `${role.name}: "${task.title}" failed verification` : `${role.name} finished "${task.title}" — Accept & continue`);
      }
      logJob(jobId, { kind: 'info', roleId: role.id, taskId: task.id, text: `${role.name} finished "${task.title}".${after?.status === 'review' && after.verification !== 'failed' ? ' Waiting for your review.' : ''}${verdict ? ` V&V verdict: ${verdict.toUpperCase()}.` : verifier ? ' V&V gave no VERDICT line.' : ''}` });
    } catch (e) {
      // Stale schedulers may retain genuine cost evidence, but must never
      // rewrite the newer owner's task state or initiate recovery.
      try{await assertJobLease(owned.lease);}catch{if(ctrl.signal.aborted&&jobs.find(j=>j.id===jobId)?.ownerStoppedAt){interruptLease(jobId,task.id,{reason:'Stopped by the owner.',failureClass:'owner-pause'});await saveLedger(jobId);}return;}
      /* ── v6.6.6.2 Gate C — SPEND POLICY IS NOT A WORKER FAILURE ──────────
         These typed exceptions are thrown by reservation before fetch. They
         must never enter recovery/failover or acquire lease-interruption copy:
         another model or retry cannot change the owner's ceiling decision. */
      const spendPolicy = e instanceof BudgetExceededError
        ? {
            kind: 'ceiling-exceeded' as const, budgetId: e.budgetId,
            estimatedUsd: e.estimatedUsd, remainingUsd: e.remainingUsd,
            ceilingUsd: e.ceilingUsd, requestSent: false as const, at: Date.now(),
          }
        : e instanceof UnknownPricingBudgetError
          ? {
              kind: 'unknown-pricing' as const, budgetId: e.budgetId,
              remainingUsd: e.remainingUsd, ceilingUsd: e.ceilingUsd,
              requestSent: false as const, at: Date.now(),
            }
          : null;
      const notKnown = e instanceof UnknownPricingBudgetError ? e.unresolvedDimensions.join('; ') : '';
      /* v6.8.8.5 session 4 (Gate 0.4): a refusal before anything was sent is not an attempt. Cause (job_mx7mlc44_6mv6): three
         refusals while Ty raised limits counted three attempts (9 in all). Each run counts one when it starts; a run whose
         first request the spend check refused takes it back. */
      if (spendPolicy && (currentTask(task.id)?.spendUsd ?? 0) <= (task.spendUsd ?? 0) + 1e-9) patchJob(jobId, jj => ({ tasks: jj.tasks.map(t => t.id === task.id ? { ...t, attempts: Math.max(0, (t.attempts ?? 1) - 1) } : t) }));
      if (spendPolicy && effectiveFailover(jobs.find(j=>j.id===jobId)!.settings) === 'cost-aware') {
        const detail = e instanceof OutputAllowanceError?e.message:`Preflight blocked continuation: ${spendPolicy.kind}; remaining wallet unchanged.`;
        checkpointTask(jobId,task.id,{checkpointSummary:detail,nextAction:'Resume from the existing workspace with an eligible conservatively bounded worker.'});
        interruptLease(jobId,task.id,{failureClass:spendPolicy.kind==='unknown-pricing'?'cost-uncertainty':'role-budget',reason:detail,summary:detail});
        patchJob(jobId,j=>({tasks:j.tasks.map(t=>t.id===task.id?{...t,status:'todo',activity:undefined,note:detail}:t)}));
        await saveLedger(jobId); haltScheduler=true; return;
      }
      if (spendPolicy) {
        const detail = spendPolicy.kind === 'ceiling-exceeded'
          ? `Estimated $${spendPolicy.estimatedUsd!.toFixed(4)}; $${Math.max(0, spendPolicy.remainingUsd).toFixed(4)} remains under ${spendPolicy.budgetId}.`
          : `What this request could cost is not known: ${notKnown}. Your limit is not the reason${Number.isFinite(spendPolicy.remainingUsd) ? `: $${Math.max(0, spendPolicy.remainingUsd).toFixed(4)} remains under ${spendPolicy.budgetId}` : ''}.`;
        const reason = e instanceof OutputAllowanceError?e.message:`Spend policy blocked this task before the provider request was sent. ${detail}`;
        blockTask(jobId, task.id, reason, spendPolicy.kind === 'unknown-pricing' ? 'Give the seat another model in Team; the plan is kept and continues after your Go. A higher limit does not help.' : 'Change the applicable ceiling or choose a model with known pricing, then return the job to Plan.', 'spend-policy');
        patchJob(jobId, jj => ({ tasks: jj.tasks.map(t => t.id === task.id ? {
          ...t, status: 'blocked', blockerClass: 'spend-policy', blockedReason: reason,
          spendPolicy, activity: undefined, finalOutcome: 'failed', note: reason, finishedAt: Date.now(),
        } : t) }));
        emitTaskOutcome(jobId, task.id, 'failed', { failureClass: 'spend-policy' });
        emitHubEvent(jobId, 'task.failed', { taskId: task.id, reason });
        logJob(jobId, { kind: 'spend', roleId: role.id, taskId: task.id, text: reason });
        requestHaltedJobAttention(jobId, 'blocked', `${role.name}: spend policy blocked the request`);
        void saveLedger(jobId);
        return;
      }
      /* v6.8.8.5 Gate L (L3) — a task that used every turn the owner allowed: his limit, so he decides. Its notes stay on the
         task (turnCarry) and it continues from them; the stop says so, with the choices (hubStops). Not a worker failure. */
      if (e instanceof TaskTurnsSpentError && !ctrl.signal.aborted) {
        checkpointTask(jobId, task.id, { spendDelta: Math.max(0, (currentTask(task.id)?.spendUsd ?? 0) - (task.spendUsd ?? 0)), checkpointSummary: e.message, nextAction: 'Owner: give the task more turns, or stop the job.' });
        interruptLease(jobId, task.id, { reason: e.message, failureClass: 'owner-pause', summary: `${role.name} stopped at the job's turns per task.` });
        patchJob(jobId, jj => ({ tasks: jj.tasks.map(t => t.id === task.id ? { ...t, status: 'todo', activity: undefined, holdpoint: { kind: 'waiting-owner', reason: e.message, at: Date.now() }, note: e.message } : t) }));
        logJob(jobId, { kind: 'info', roleId: role.id, taskId: task.id, text: `${role.name}: ${e.message}` });
        requestHaltedJobAttention(jobId, 'blocked', `${role.name}: "${task.title}" used its turns`);
        emitHubEvent(jobId, 'scheduler.paused', { reason: 'turns per task' });
        haltScheduler = true; await saveLedger(jobId); return;
      }
      const msg = e instanceof Error ? e.message : String(e);
      const cancelled = /abort/i.test(msg) || ctrl.signal.aborted;
      const storageBlocked = /ledger checkpoint/i.test(msg);
      const failureClass = cancelled ? 'cancelled' : e instanceof ProviderExecutionError ? e.evidence.failureClass : /empty completion/i.test(msg) ? 'empty-completion' : classifyHubFailure(msg);
      if(e instanceof ProviderExecutionError)patchJob(jobId,jj=>({tasks:jj.tasks.map(t=>t.id===task.id?{...t,executionError:e.evidence}:t)}));
      const { applyRecoveryPolicy, logRecovery } = await import('./hubRecovery');
      const current = currentTask(task.id);
      if(current&&!current.recoveryStartedAt&&!cancelled)patchJob(jobId,jj=>({tasks:jj.tasks.map(t=>t.id===task.id?{...t,recoveryStartedAt:Date.now()}:t)}));
      const retryKey=`${role.id}:${failureClass}`;
      const priorRetries=current?.recoveryAttempts?.[retryKey]??0;
      const decision = applyRecoveryPolicy(failureClass, priorRetries);
      const retrySafe=!(e instanceof ProviderExecutionError)||e.evidence.retryable||failureClass==='execution-budget';
      const recoveryPolicy=effectiveFailover(j.settings);
      const liveRecoveryJob=jobs.find(j=>j.id===jobId)!,liveRecoveryTask=currentTask(task.id)!;
      const sameCandidate=evaluateHubReplacements(liveRecoveryJob,liveRecoveryTask,{connections,catalogs:lastHubCatalogs,includeCurrent:true}).find(c=>c.executionRoleId===role.id);
      const recoveryBoundary=automaticRecoveryProblem(liveRecoveryJob,liveRecoveryTask,role.id)??sameCandidate?.blocked??(!sameCandidate?'Current catalog/credential evidence does not permit this same-seat retry.':undefined);
      const retryInsideAuthority=!recoveryBoundary&&retrySafe&&decision.allow&&['same-model-retry','continue','reconcile-retry'].includes(decision.action);
      logRecovery(jobId, { kind: 'recovery', taskId: task.id, failureClass, text: `${decision.action}: ${decision.reason}` });
      /* §20 — whatever the worker spent before stopping stays on the record. */
      checkpointTask(jobId, task.id, { spendDelta: Math.max(0, (currentTask(task.id)?.spendUsd ?? 0) - (task.spendUsd ?? 0)) });
      /* §8 — worker failure and code failure are different authorities: a
         resumable interruption pauses the LEASE (the task and its work stand);
         anything else blocks the task for repair/owner attention. */
      if (cancelled) {
        /* Gate 0.2: "by the owner" only when he pressed Stop. */
        const why = ctrl.signal.aborted ? abortWhy(ctrl.signal) : OWNER_STOP_REASON;
        interruptLease(jobId, task.id, { reason: why === OWNER_STOP_REASON ? 'Stopped by the owner.' : `Stopped: ${why}.`, failureClass: 'owner-pause' });
      } else if (storageBlocked || isResumableInterruption(failureClass)) {
        interruptLease(jobId, task.id, { reason: msg.slice(0, 300), failureClass, summary: `${role.name} stopped: ${failureClass}.` });
      } else {
        blockTask(jobId, task.id, msg.slice(0, 300), `Fix the cause of "${task.title}" (${failureClass}); this is not a worker failover case.`,failureClass);
      }
      void saveLedger(jobId);
      if (storageBlocked) {
        haltScheduler = true;
        patchJob(jobId, jj => ({ tasks: jj.tasks.map(t => t.id === task.id ? { ...t, status: 'todo', activity: undefined, holdpoint:{kind:'blocked-product-defect',reason:'Durable checkpoint storage failed after a workspace change.',at:Date.now()}, note: 'Workspace changed; Build Ledger checkpoint failed. Resume is blocked until storage is restored and the fingerprint is reconciled.' } : t) }));
        logJob(jobId, { kind: 'error', roleId: role.id, taskId: task.id, text: `${role.name} paused "${task.title}": durable checkpoint failed after a workspace change.` });
        requestHaltedJobAttention(jobId, 'blocked', 'Build Ledger could not be stored after a workspace change');
      } else if(retryInsideAuthority) {
        patchJob(jobId,jj=>({tasks:jj.tasks.map(t=>t.id===task.id?{...t,status:'todo',activity:undefined,resumeFromLedger:true,recoveryNotBefore:Date.now()+boundedRecoveryDelay(e instanceof ProviderExecutionError?e.evidence.retryAfterMs:undefined),recoveryAttempts:{...t.recoveryAttempts,[retryKey]:priorRetries+1,[failureClass]:(t.recoveryAttempts?.[failureClass]??0)+1},note:`Recovering safely: retry ${priorRetries+1}/${1} (${failureClass}); checkpoint retained.`}:t)}));
        await flushJobs();
        if(!await saveLedger(jobId)){
          haltScheduler=true;
          patchJob(jobId,jj=>({tasks:jj.tasks.map(t=>t.id===task.id?{...t,recoveryNotBefore:undefined,holdpoint:{kind:'blocked-product-defect',reason:'Recovery checkpoint storage failed; no retry was dispatched.',at:Date.now()}}:t)}));
        }
      } else if(!cancelled && failureClass==='provider-file-limit') {
        patchJob(jobId,jj=>({tasks:jj.tasks.map(t=>t.id===task.id?{...t,status:'blocked',activity:undefined,blockerClass:'provider-file-limit',blockedReason:msg,holdpoint:{kind:'waiting-owner',reason:'Hosted Shell file limit: large-build compatibility is blocked. Retained outputs remain inspectable. A contained repository runner requires separate source/profile authority; no automatic runtime switch or repeat dispatch.',at:Date.now()},note:msg}:t)}));
      } else if(!cancelled && ['waiting-authority','invalid-config','adapter-defect','unknown'].includes(failureClass)) {
        if(failureClass==='waiting-authority')interruptLease(jobId,task.id,{failureClass,reason:msg,summary:'Provider explicitly requested owner confirmation; completed work retained.'});
        patchJob(jobId,jj=>({tasks:jj.tasks.map(t=>t.id===task.id?{...t,status:'todo',activity:undefined,holdpoint:{kind:failureClass==='waiting-authority'?'waiting-authority':'blocked-product-defect',reason:msg,at:Date.now()},note:msg,finalOutcome:undefined}:t)}));
        await saveLedger(jobId);
      } else if(!cancelled && isResumableInterruption(failureClass)) {
        haltScheduler=true;
        patchJob(jobId,jj=>({tasks:jj.tasks.map(t=>t.id===task.id?{...t,status:'todo',activity:undefined,holdpoint:{kind:recoveryPolicy==='ask'?'waiting-owner':failureClass==='execution-budget'?'waiting-spend':'recovering',reason:`${failureClass}; checkpoint retained`,at:Date.now()},note:`Checkpoint retained: ${failureClass}; ${recoveryPolicy==='ask'?'waiting for owner':'compatible replacement pending'}.`}:t)}));
        await saveLedger(jobId);
      } else {
        patchJob(jobId, jj => ({ tasks: jj.tasks.map(t => t.id === task.id ? { ...t, status: cancelled ? 'todo' : 'blocked', activity: undefined, finalOutcome: cancelled ? 'abandoned' : 'failed', note: cancelled ? undefined : msg, finishedAt: Date.now() } : t) }));
        emitTaskOutcome(jobId, task.id, cancelled ? 'abandoned' : 'failed', { failureClass });
        if (!cancelled) {
          emitHubEvent(jobId, 'task.failed', { taskId: task.id, reason: msg.slice(0, 200) });
          logJob(jobId, { kind: 'error', roleId: role.id, taskId: task.id, text: `${role.name} failed "${task.title}": ${msg}` });
          requestHaltedJobAttention(jobId, 'blocked', `${role.name}: ${msg.slice(0, 80)}`);
        }
      }
    } finally {
      busy.delete(role.id);
      clearActiveAttempt(jobId, task.id);
    }
    } catch(error) {
      haltScheduler=true;
      if(!ctrl.signal.aborted&&await assertJobLease(owned.lease).then(()=>true,()=>false)){
        const reason=`Worker preflight/checkpoint failed: ${safeDiagnostic(error,500)}`;
        interruptLease(jobId,task.id,{reason,failureClass:'adapter-defect'});
        patchJob(jobId,j=>({tasks:j.tasks.map(t=>t.id===task.id?{...t,status:'todo',activity:undefined,holdpoint:{kind:'blocked-product-defect',reason,at:Date.now()}}:t)}));
        logJob(jobId,{kind:'error',taskId:task.id,roleId:role.id,text:reason});
        await saveLedger(jobId);
      }
    } finally {busy.delete(role.id);clearActiveAttempt(jobId,task.id);}
  };

  try {
    while (!ctrl.signal.aborted && !haltScheduler) {
      job = jobs.find(j => j.id === jobId)!;
      const snapshot = job;
      if (jobCeilingHit(job)) {
        logJob(jobId, { kind: 'spend', text: `The job reached its $${job.settings.jobCeilingUsd.toFixed(2)} ceiling and stopped. Raise it in the job settings and press Run again.` });
        requestHaltedJobAttention(jobId, 'ceiling', 'Job ceiling reached');
        emitHubEvent(jobId, 'scheduler.paused', { reason: 'job ceiling' });
        break;
      }
      const runnable = job.tasks
        .filter(t => t.status === 'todo' && !t.holdpoint && t.dependsOn.every(d => { const dep = snapshot.tasks.find(x => x.id === d); return dep ? taskIsSettled(snapshot, dep) : true; }))
        .sort((a, b) => a.order - b.order)
        .filter(t => !busy.has(resolveExecutionSeat(snapshot,t)?.id??t.roleId));
      const inFlight = busy.size;
      if (!runnable.length && inFlight === 0) break;
      const slots = Math.max(0, job.settings.maxParallel - inFlight);
      const picked: HubTask[] = [];
      for (const t of runnable) {
        if (picked.length >= slots) break;
        const role = resolveExecutionSeat(job,t);
        if (!role || !role.model) {
          patchJob(jobId, jj => ({ tasks: jj.tasks.map(x => x.id === t.id ? { ...x, status: 'blocked', note: 'role has no model' } : x) }));
          continue;
        }
        if (!t.workerOverride?.wallet && ceilingHit(job, role) && effectiveFailover(job.settings)!=='cost-aware') {
          patchJob(jobId, jj => ({ tasks: jj.tasks.map(x => x.id === t.id ? { ...x, status: 'blocked', note: `${role.name} hit its $${role.ceilingUsd.toFixed(2)} ceiling` } : x) }));
          logJob(jobId, { kind: 'spend', roleId: role.id, text: `${role.name} reached its ceiling and stopped. Raise it on Team and press Run again.` });
          requestHaltedJobAttention(jobId, 'ceiling', `${role.name} hit its ceiling`);
          continue;
        }
        if (picked.some(p => resolveExecutionSeat(snapshot,p)?.id === role.id)) continue;
        if (!writerMayStart(snapshot, role, [...busy].map(id => snapshot.roles.find(r => r.id === id)))) continue;   // C1: one writer at a time (hubWriterLock)
        picked.push(t);
        busy.add(role.id); // reserve the actual seat before the async turn starts
      }
      picked.forEach(t => { void runTask(t); });
      await steadyWait(400);   // Gate 0.2: on time in a hidden page (a page timer there fires about once a minute)
    }
    while(haltScheduler && busy.size && !ctrl.signal.aborted) await steadyWait(400);
    job = jobs.find(j => j.id === jobId)!;
    const final = job;
    const waitingReview = final.tasks.filter(t => t.status === 'review');
    const blocked = final.tasks.filter(t => t.status === 'blocked');
    const stranded = final.tasks.filter(t => t.status === 'todo');
    if (ctrl.signal.aborted) {
      /* Gate 0.2: the reason is the abort's own; "stopped by owner" only when the owner pressed Stop. */
      const why = abortWhy(ctrl.signal);
      emitHubEvent(jobId, 'scheduler.stopped', { reason: why });
      if (why !== OWNER_STOP_REASON) {
        patchJob(jobId, jj => ({ status: jj.status === 'done' ? 'done' : 'stopped', tasks: jj.tasks.map(t => t.status === 'doing' ? { ...t, status: 'todo' as const, activity: undefined, holdpoint: { kind: 'paused-safely' as const, reason: `The run stopped: ${why}`, at: Date.now() } } : t) }));
        logJob(jobId, { kind: 'error', text: `The run stopped without your Stop: ${why}. What was done is kept; Continue picks it up.` });
        requestHaltedJobAttention(jobId, 'blocked', 'The run stopped on its own');
      }
    } else if (haltScheduler) {
      patchJob(jobId, { status: 'stopped' });
      emitHubEvent(jobId, 'scheduler.paused', { reason: final.tasks.find(t=>t.status==='todo' && t.note)?.note ?? 'Build Ledger could not be stored' });
      requestHaltedJobAttention(jobId,'blocked','Automatic work paused; open the task for its cause and next action.');
    } else if (jobCeilingHit(final) && (stranded.length || waitingReview.length)) {
      patchJob(jobId, { status: 'stopped' });
      requestHaltedJobAttention(jobId,'ceiling','Job ceiling reached');
    } else if (waitingReview.length) {
      patchJob(jobId, { status: 'stopped' });
      const failed = waitingReview.some(t => t.verification === 'failed' || t.verification === 'skipped');
      requestAttention('hub', failed ? 'verifier' : 'task-review', failed ? 'Verification needs your decision' : 'Task review ready');
      emitHubEvent(jobId, 'scheduler.paused', { taskId: waitingReview[0].id, reason: failed ? 'verification needs a decision' : 'task review' });
      logJob(jobId, { kind: 'info', text: failed
        ? 'Paused: a verification result needs your decision. Open the task to repair or accept despite the warning.'
        : 'Paused for task review. Accept & continue resumes the approved plan.' });
    } else if (blocked.length) {
      patchJob(jobId, { status: 'stopped' });
      updateJobLedger(jobId, { state: 'blocked', attentionReason: blocked[0].note ?? 'blocked' });
      requestAttention('hub', 'blocked', blocked[0].note ?? 'Blocked — open the task for the cause and next action');
      emitHubEvent(jobId, 'scheduler.blocked', { taskId: blocked[0].id, reason: blocked[0].note ?? 'blocked' });
      logJob(jobId, { kind: 'info', text: 'Nothing left to run — some tasks are blocked. Fix the reason on the board and Run again.' });
    } else if (stranded.some(t=>t.holdpoint)) {
      patchJob(jobId,{status:'stopped'});
      emitHubEvent(jobId,'scheduler.paused',{reason:stranded.find(t=>t.holdpoint)!.holdpoint!.reason});
    } else if (stranded.length) {
      patchJob(jobId, { status: 'stopped' });
      emitHubEvent(jobId, 'scheduler.blocked', { taskId: stranded[0].id, reason: 'unsatisfiable dependency' });
      logJob(jobId, { kind: 'error', text: `Nothing can run: "${stranded[0].title}" waits on work that cannot settle. Check its dependencies on the board.` });
      requestAttention('hub', 'blocked', `"${stranded[0].title}" cannot start`);
    } else if (final.tasks.length && final.tasks.every(t => t.status === 'done')) {
      const lead = final.roles.find(r => r.kind === 'lead');
      let closingReview: HubJob['closingReview'] = undefined;
      /* v6.6.6.4 Gate H — a required deliverable that is missing or malformed is
         a deterministic fact; no reviewer can talk it into "achieved", and no
         provider money is spent asking. It enters the same repair loop. */
      const unsatisfied = unsatisfiedArtifactExpectations(final);
      if (unsatisfied.length) {
        closingReview = { outcome: 'needs-repair', summary: 'A required deliverable is missing or does not have its declared shape.', defects: unsatisfied, checks: unsatisfied.map(u => `Deliver: ${u}`), at: Date.now() };
        patchJob(jobId, { closingReview, closingReviewRejectedAt: undefined });
      } else if (awaitsOwnerDecision(final)) {
        /* v6.6.6.9 final recovery A1/D3 — artifact verified → OWNER preview → owner decision.
           No Lead closing review is bought before the owner decides (Accept + Final Review asks for it). */
        emitHubEvent(jobId, 'job.review-required', { reason: 'awaiting owner decision (Accept · Accept + Final Review · Reject · Revise)' });
      } else if (final.recoveredAt) {
        /* v6.6.6.9 reissue A4 — a $0 recovery never buys the Lead review implicitly:
           deterministic verification settled the tasks; the paid closing review is
           an explicit owner choice (Run closing review · Accept without review). */
        patchJob(jobId, { closingReviewDeferred: { at: Date.now(), reason: 'Output was recovered without repeating worker calls. Approved acceptance checks may make budgeted model calls. The Lead closing review is a paid model call, so it was not run automatically.' } });
        emitHubEvent(jobId, 'job.review-required', { reason: 'closing review deferred after output recovery' });
      } else if (lead && lead.model && !ceilingHit(final, lead) && !jobCeilingHit(final)) {
        const results = final.tasks.map(t => `### ${t.title} — ${t.status}${t.note ? ` (${t.note})` : ''}${t.modelVerdict ? ` [V&V ${t.modelVerdict.toUpperCase()}]` : ''}${t.verification ? ` [checks ${t.verification}]` : ''}\n${(t.result ?? '').slice(0, 3000)}`).join('\n\n');
        /* v6.6.6.6 Gate L — the reviewer receives the EVIDENCE: artifact ids +
           revisions, actual file contents, the verifier contract and the
           required behaviour — not just each task's reply text. */
        const review = await closingReviewInputs(final);
        emitHubEvent(jobId, 'review.started', { reason: `Lead reviews ${review.artifacts.map(a => `${a.id} r${a.revision}`).join(', ') || 'the task results'}` });
        try {
          beginJobCall(jobId, 'closing-review', lead);
          const { text } = await runHubWorkerTurn(deps, final, lead, null, `You are the ${lead.name}. ${lead.brief}`, `The crew finished. Goal:\n${final.goal}\n\nWhat each task produced:\n${results}\n\n${review.packet}\n\nReturn ONLY JSON: {"outcome":"achieved|needs-repair|blocked","summary":"under 220 words","defects":[{"text":"...","class":"requirement-violation|broken-behavior|runtime-security|harmful-scope-creep|additive-enhancement"}],"checks":["..."]}. Use achieved only when the requested deliverable and required verification are genuinely satisfied.`, ctrl.signal, 'review').finally(() => endJobCall(jobId, 'closing-review'));
          closingReview = parseClosingReview(text);
          if (closingReview) {
            const pol = applyClosingReviewPolicy({ outcome: closingReview.outcome, defects: classifyReviewDefects(text) }, { existingFiles: review.fileNames, deterministicPassed: review.deterministicPassed });
            const from = closingReview.outcome;
            closingReview = {
              ...closingReview,
              outcome: pol.outcome,
              defects: from === 'needs-repair' ? pol.repairDefects.map(d => d.text) : closingReview.defects,
              notes: pol.notes.length ? pol.notes : undefined,
              policyAdjusted: pol.adjusted && from === 'needs-repair' ? { from, to: pol.outcome === 'achieved' ? 'achieved' : 'needs-repair' } : undefined,
              reviewedArtifacts: review.artifacts.map(a => ({ id: a.id, revision: a.revision })),
            };
            if (pol.adjusted) logJob(jobId, { kind: 'info', roleId: lead.id, text: `Closing review policy: ${pol.notes.length} finding${pol.notes.length === 1 ? '' : 's'} not repair-worthy (${[...new Set(pol.notes.map(n => n.class))].join(', ')}).${pol.outcome === 'achieved' ? ' No repair-worthy defect remains and every deterministic check passed, so the review authorizes completion.' : ''}` });
          }
          patchJob(jobId, { summary: text, closingReview, closingReviewRejectedAt: undefined });
          emitHubEvent(jobId, 'review.settled', { reason: closingReview?.outcome ?? 'unparsed' });
          if (final.closingReviewState === 'requested') patchJob(jobId, { closingReviewState: 'settled' });
        } catch (e) {
          logJob(jobId, { kind: 'error', roleId: lead.id, text: `The Lead's closing review failed (${e instanceof Error ? e.message : String(e)}). The work itself is unaffected.` });
          closingReview = { outcome: 'blocked', summary: 'The closing review could not be completed.', defects: [e instanceof Error ? e.message : String(e)], checks: [], at: Date.now() };
          patchJob(jobId, { closingReview, closingReviewRejectedAt: undefined });
        }
      }
      if (ctrl.signal.aborted) {
        emitHubEvent(jobId, 'scheduler.stopped', { reason: 'stopped during closing review' });
      } else if (!closingReview) {
        /* No Lead review happened (no Lead, or a ceiling). Completion follows
           the configured owner-review policy exactly as before. */
        let compactedTo: string | undefined;
        if (final.settings.compactAtEnd) {
          try { compactedTo = (await compactRunTier(final.id, final.projectId, final.name)) ?? undefined; } catch { compactedTo = undefined; }
        }
        settleJobCompletion(jobId, compactedTo);
        updateJobLedger(jobId, { state: 'complete', totalUsd: jobs.find(x => x.id === jobId)?.totalUsd ?? 0, attentionReason: undefined });
      } else if (closingReview.outcome !== 'achieved') {
        /* Gate G — REVIEW REQUIRED, not owner Stop. `status` goes idle because
           the scheduler is idle; the phase comes from the review itself. */
        patchJob(jobId, { status: 'stopped' });
        emitHubEvent(jobId, 'job.review-required', { reason: `closing review: ${closingReview.outcome}` });
        updateJobLedger(jobId, { state: 'blocked', attentionReason: `closing review ${closingReview.outcome}` });
        const repair = closingReview.outcome === 'needs-repair' ? queueClosingReviewRepair(jobId) : null;
        if (repair) {
          rerunAfterRepair = true;
          logJob(jobId, { kind: 'info', taskId: repair.id, text: `Closing review found ${closingReview.defects.length || 'unlisted'} defect${closingReview.defects.length === 1 ? '' : 's'}. LocAI queued “${repair.title}” (${repair.repairGeneration}/${repair.maxRepairs}) under the approved plan; the Lead reviews again when it settles.` });
        } else {
          logJob(jobId, { kind: 'error', text: `Closing review did not authorize completion (${closingReview.outcome}). ${closingReview.outcome === 'needs-repair' ? 'The repair allowance for closing reviews is used up. ' : ''}Review required: repair, return to plan, or accept with a recorded reason. All work is preserved.` });
          requestAttention('hub', 'verifier', closingReview.defects[0] ?? 'Closing review requires your decision');
        }
      } else {
        let compactedTo: string | undefined;
        if (final.settings.compactAtEnd) {
          try { compactedTo = (await compactRunTier(final.id, final.projectId, final.name)) ?? undefined; } catch { compactedTo = undefined; }
        }
        settleJobCompletion(jobId, compactedTo);
        updateJobLedger(jobId, { state: 'complete', totalUsd: jobs.find(x => x.id === jobId)?.totalUsd ?? 0, attentionReason: undefined });
      }
    } else {
      patchJob(jobId, { status: 'stopped' });
      emitHubEvent(jobId, 'scheduler.paused', { reason: 'nothing runnable' });
    }
  } finally {
    /* The run is over: nothing it dispatched is still in flight. An owner-queued
       recovery that was never dispatched stays queued — the owner chose it. */
    clearActiveAttempt(jobId, undefined, { keepQueued: true });
    releaseController(jobId, owned);
    patchJob(jobId, j => j.status === 'running' ? { status: 'stopped' } : {});
    if (rerunAfterRepair && !ctrl.signal.aborted) setTimeout(() => { void runJob(deps, jobId); }, 0);
    try {
      const { recordHubDiagnostics } = await import('./hubDiagnostics');
      recordHubDiagnostics(jobId);
    } catch (e) { console.warn('[hub] diagnostics failed', e); }
    /* §13.3 — the MASTER decides whether this runs. The child preference is
       still exactly what the owner set it to either way. */
    const crewJob = jobs.find(j => j.id === jobId);
    if (crewJob && !ctrl.signal.aborted && effectiveFailover(crewJob.settings)!=='ask' && resumableTasks(jobId).some(t=>crewJob.tasks.find(x=>x.id===t.taskId)?.holdpoint?.kind==='recovering')) {
      queueMicrotask(() => { void tryAutoFailover(deps, jobId); });
    }
  }
}

/**
 * v6.6.3 §2.1 — a revision starts from the SOURCE revision's pinned bytes,
 * not from whatever the shared Project filenames hold now (a sibling revision
 * may have rewritten them). Legacy sources without a snapshot use the current
 * files and the log says so. The other lineage keeps its own snapshot.
 */
export async function restoreRevisionBase(jobId: string): Promise<'restored' | 'unchanged' | 'legacy'> {
  const job = jobs.find(j => j.id === jobId);
  const base = job?.revisionOf;
  if (!job || !base) return 'unchanged';
  const snap = await loadArtifactSnapshot(base.artifactId, base.revision);
  if (!snap) {
    logJob(jobId, { kind: 'info', text: `r${base.revision} has no pinned snapshot (older build); starting from the current Project files.` });
    return 'legacy';
  }
  const project = getProjects().find(p => p.id === job.projectId);
  if (!project) return 'unchanged';
  const differs = snap.filter(f => project.files.find(x => x.name === f.name)?.text !== f.text);
  if (!differs.length) return 'unchanged';
  setProjects(prev => prev.map(p => p.id !== project.id ? p : {
    ...p,
    files: [
      ...p.files.map(f => { const pinned = differs.find(d => d.name === f.name); return pinned ? { ...f, text: pinned.text, bytes: pinned.text.length } : f; }),
      ...differs.filter(d => !p.files.some(f => f.name === d.name)).map(d => ({ id: crypto.randomUUID(), name: d.name, text: d.text, bytes: d.text.length, addedAt: Date.now() }) as ChatProject['files'][number]),
    ],
    updatedAt: Date.now(),
  }));
  logJob(jobId, { kind: 'info', text: `Restored ${base.title} r${base.revision} as the starting point (${differs.map(d => d.name).join(', ')}). Other revisions keep their own pinned bytes.` });
  return 'restored';
}

/**
 * v6.6.4 §13/§16 — hand one interrupted logical task to another eligible
 * worker. No new task is created: the same task gets another ATTEMPT, against
 * the same contained workspace, with durable resume context. Nothing is called
 * until the caller runs the job.
 */
/**
 * v6.6.4.2 — what the contained workspace actually is right now. A job with no
 * contained workspace is trivially clean. If the workspace cannot be read, the
 * last recorded change stands in, and an unreadable workspace with a recorded
 * change is NOT reported clean.
 */
async function liveWorkspaceTruth(job: HubJob): Promise<{ fingerprint?: string; clean: boolean }> {
  if (!job.codeJob) return { clean: true };
  try {
    const diff = await snapshotDiff(job.id);
    return { fingerprint: diff.hash, clean: diff.files.length === 0 };
  } catch {
    const recorded = job.codeJob.change;
    return {
      fingerprint: recorded?.diffHash ?? peekLedger(job.id)?.workspaceFingerprint,
      clean: (recorded?.diffHash ?? peekLedger(job.id)?.workspaceFingerprint ?? PRISTINE_WORKSPACE_FINGERPRINT) === PRISTINE_WORKSPACE_FINGERPRINT,
    };
  }
}

/**
 * v6.6.4.2 — the owner's explicit, evidence-backed recovery from a workspace
 * whose durable checkpoint never landed.
 *
 * This is the ONLY way unproven continuity becomes proven. It does not assert
 * that the workspace is fine; it reads the contained copy, records WHAT it
 * found (the changed files, the totals, the fingerprint and a checkpoint
 * summary naming this as an owner reconcile) and then demands that the
 * evidence reach durable storage. If the write fails, nothing is adopted and
 * the task stays blocked — a reconcile that cannot be stored has reconciled
 * nothing.
 */
export async function reconcileWorkspaceCheckpoint(
  jobId: string,
  taskId?: string,
): Promise<{ ok: boolean; fingerprint?: string; files?: string[]; error?: string }> {
  const job = jobs.find(j => j.id === jobId);
  if (!job) return { ok: false, error: 'Job not found.' };
  if (!job.codeJob) return { ok: false, error: 'This job has no contained workspace to reconcile.' };
  if (isJobBusy(jobId)) return { ok: false, error: 'The job is running; stop it before reconciling the workspace.' };
  await loadLedger(jobId);
  const ledger = peekLedger(jobId);
  if (!ledger) return { ok: false, error: 'This job has no durable Build Ledger to reconcile against.' };
  let diff: Awaited<ReturnType<typeof snapshotDiff>>;
  try { diff = await snapshotDiff(jobId); }
  catch (e) { return { ok: false, error: `The contained workspace could not be read (${e instanceof Error ? e.message : String(e)}). Nothing was adopted.` }; }

  const previousJobFp = ledger.workspaceFingerprint;
  const ids = taskId ? [taskId] : Object.keys(ledger.tasks);
  const previousTaskFps = new Map(ids.map(id => [id, ledger.tasks[id]?.workspaceFingerprint]));
  const evidence = diff.files.length ? diff.files.join(', ') : 'no files differ from the staged baseline';
  const summary = `Owner reconcile at ${new Date().toISOString()}: adopted the live contained workspace as the checkpoint (${diff.files.length} file(s) changed — ${evidence}; fingerprint ${diff.hash}).`;

  updateCodeChange(jobId, c => ({
    files: diff.files, totals: diff.totals, diffText: diff.diffText,
    ...(c.diffHash && c.diffHash !== diff.hash ? { revision: c.revision + 1 } : {}),
    diffHash: diff.hash,
  }));
  for (const id of ids) {
    if (!ledger.tasks[id]) continue;
    persistWorkspaceFingerprint(jobId, id, diff.hash);
    checkpointTask(jobId, id, {
      checkpointSummary: summary,
      receipt: { at: Date.now(), kind: 'note', name: 'owner-reconcile', ok: true, detail: evidence.slice(0, 160), fingerprint: diff.hash },
      nextAction: `Resume "${ledger.tasks[id].title}" with an eligible worker (workspace reconciled by the owner).`,
    });
  }
  updateJobLedger(jobId, { workspaceFingerprint: diff.hash, attentionReason: undefined });

  if (!(await saveLedger(jobId))) {
    /* Storage is still broken: adopt nothing, stay blocked, say so. */
    for (const id of ids) {
      const prior = previousTaskFps.get(id);
      if (prior) persistWorkspaceFingerprint(jobId, id, prior);
      else clearWorkspaceFingerprint(jobId, id);
    }
    updateJobLedger(jobId, { workspaceFingerprint: previousJobFp });
    logJob(jobId, { kind: 'error', text: 'Workspace reconcile failed: the checkpoint could not be stored, so nothing was adopted and resume stays blocked.' });
    return { ok: false, error: 'The reconciled checkpoint could not be stored. Nothing was adopted and resume stays blocked until storage works.' };
  }
  logJob(jobId, { kind: 'info', text: summary });
  clearAttention('hub', 'blocked');
  return { ok: true, fingerprint: diff.hash, files: diff.files };
}

/** v6.8.8.5 session 4 (Gate 0.2): a task held at its turns (or going round) that the owner accepts as written: the next run
 *  settles it from its latest report with no model turn (runTaskTurns), then its checks run as for any finished turn. */
export function acceptWrittenTask(jobId: string, taskId: string): { ok: boolean; error?: string } {
  const job = jobs.find(j => j.id === jobId), task = job?.tasks.find(t => t.id === taskId);
  if (!job || !task) return { ok: false, error: 'Task not found.' };
  if (isJobBusy(jobId)) return { ok: false, error: 'The job is running.' };
  patchJob(jobId, j => ({ tasks: j.tasks.map(t => t.id === taskId ? { ...t, status: 'todo' as const, holdpoint: undefined, acceptWritten: true, note: 'Accepted as written by you; it goes to its checks.' } : t) }));
  logJob(jobId, { kind: 'info', taskId, text: `You accepted "${task.title}" as written. Its latest report is its result; what it leaves goes to the later tasks and the Lead.` });
  return { ok: true };
}

/** A task stopped at its turns or going round (hubStops turnStop). */
export const isTurnStop = (t: HubTask): boolean => t.status === 'todo' && t.holdpoint?.kind === 'waiting-owner' && /turns per task|no progress/i.test(`${t.holdpoint.reason} ${t.note ?? ''}`);

/**
 * v6.8.8.5 session 4 (Gate 0.2): hand the rest of a task to another seat of the crew, with its notes. One mechanism for the
 * owner's "Hand the rest to …" and for Cost-aware failover (tryAutoFailover): the replacement is checked as any failover
 * is (evaluateHubReplacements: fit, catalog, credentials, wallets, workspace continuity) and queued by resumeTaskWith.
 * The new seat continues from the same notes and calls, with the job's turns per task; a seat it was handed from is never
 * handed to again, so a task cannot go round the crew.
 */
export function handTaskOver(jobId: string, taskId: string, roleId: string | undefined, reason: string): { ok: boolean; error?: string; seat?: string } {
  const job = jobs.find(j => j.id === jobId), task = job?.tasks.find(t => t.id === taskId);
  if (!job || !task) return { ok: false, error: 'Task not found.' };
  const current = task.workerOverride?.executionRoleId ?? task.roleId;
  const candidates = evaluateHubReplacements(job, task, { connections: lastHubConnections, catalogs: lastHubCatalogs, includeCurrent: false })
    .filter(c => c.executionRoleId !== current && !(task.handedFrom ?? []).includes(c.executionRoleId ?? '') && (!roleId || c.executionRoleId === roleId));
  const pick = candidates.find(c => !c.blocked);
  if (!pick) return { ok: false, error: candidates[0]?.blocked ? `${job.roles.find(r => r.id === candidates[0].executionRoleId)?.name ?? 'That seat'} cannot take it: ${candidates[0].blocked}` : 'No other seat of this crew can take this task.' };
  const r = resumeTaskWith(jobId, taskId, { executionRoleId: pick.executionRoleId, environmentId: pick.environmentId, provider: pick.provider, model: pick.model, reason });
  if (!r.ok) return { ok: false, error: r.error };
  patchJob(jobId, j => ({ tasks: j.tasks.map(t => t.id === taskId ? {
    ...t, handedFrom: [...(t.handedFrom ?? []), current],
    turnCarry: t.turnCarry ? { ...t.turnCarry, turns: 0, idle: 0 } : t.turnCarry,
  } : t) }));
  const seat = job.roles.find(x => x.id === pick.executionRoleId)?.name ?? pick.model;
  logJob(jobId, { kind: 'info', taskId, text: `"${task.title}" handed to ${seat} (${pick.model}) with its notes and what it wrote: ${reason}.` });
  return { ok: true, seat };
}

export function resumeTaskWith(jobId: string, taskId: string, worker: { executionRoleId?:string; environmentId?:string; provider: string; model: string; reason?: string; resource?: 'ollama'; liveFingerprint?: string; wallet?: {id:string;ceilingUsd:number;spentBefore:number} },authority?:{connections:Array<{id:string;credentialPresent?:boolean;configComplete?:boolean;connected?:boolean}>;catalogs:Record<string,Array<{id:string}>>}): { ok: boolean; error?: string } {
  const job = jobs.find(j => j.id === jobId);
  const task = job?.tasks.find(t => t.id === taskId);
  if (!job || !task) return { ok: false, error: 'Task not found.' };
  const authorityProblem=executionAuthorityProblem(job);if(authorityProblem)return{ok:false,error:authorityProblem};
  if (isJobBusy(jobId)) return { ok: false, error: 'The job is running; stop it before replacing a worker.' };
  const ledgerTask = peekLedger(jobId)?.tasks[taskId];
  if (!ledgerTask) return { ok: false, error: 'This task has no durable checkpoint to resume from.' };
  if (ledgerTask.lease.state === 'leased') return { ok: false, error: 'Another worker still holds this task’s lease.' };
  if (ledgerTask.state === 'complete') return { ok: false, error: 'This task is already complete.' };
  const evaluated=evaluateHubReplacements(job,task,{connections:authority?.connections??lastHubConnections,catalogs:authority?.catalogs??lastHubCatalogs,includeCurrent:true}).find(c=>(!worker.executionRoleId||c.executionRoleId===worker.executionRoleId)&&c.provider===worker.provider&&c.model===worker.model);
  if(!evaluated||evaluated.blocked)return{ok:false,error:evaluated?.blocked??'No live credential/catalog evidence for this replacement.'};
  worker={...worker,executionRoleId:evaluated.executionRoleId,environmentId:evaluated.environmentId,resource:evaluated.seat?.resource,wallet:undefined};
  const liveFp = worker.liveFingerprint ?? job.codeJob?.change?.diffHash ?? peekLedger(jobId)?.workspaceFingerprint;
  /* v6.6.4.2 — same authority the scheduler and Auto-failover use. The change
     record is NOT evidence of cleanliness: it does not exist until something
     is written, so "no record" and "nothing changed" look identical there. */
  const drift = resumeContinuityReason({
    authority: fileAuthorityOf(job), task: ledgerTask, jobLedger: peekLedger(jobId), liveFingerprint: liveFp,
    workspaceClean: !job.codeJob || liveFp === PRISTINE_WORKSPACE_FINGERPRINT,
  });
  if (drift) return { ok: false, error: drift };
  patchJob(jobId, j => ({
    tasks: j.tasks.map(t => t.id === taskId ? {
      ...t, holdpoint:undefined, status: 'todo' as const, workerOverride: { ...worker, at: Date.now() }, resumeFromLedger: true,
      note: `Resuming with ${worker.model}${worker.reason ? ` — ${worker.reason}` : ''}.`, finishedAt: undefined,
    } : t),
  }));
  checkpointTask(jobId, taskId, { nextAction: `${worker.model} resumes "${task.title}" from the last checkpoint.`, state: 'pending' });
  void saveLedger(jobId);
  publishActiveAttempt({
    jobId, taskId, logicalRoleId: task.roleId, executionRoleId:worker.executionRoleId, provider: worker.provider, model: worker.model,
    resource: worker.resource, attempt: (task.attempts ?? 0) + 1, state: 'queued', selectedAt: Date.now(),
  });
  emitHubEvent(jobId, 'task.resume-queued', { taskId, reason: `resume with ${worker.provider}/${worker.model}` });
  logJob(jobId, { kind: 'info', taskId, text: `Queued "${task.title}" with ${worker.model} (${worker.provider}). Earlier work, spend and receipts are kept; no provider request has started.` });
  return { ok: true };
}

/** Resolve the complete approved seat; never synthesize a provider-swapped role. */
export function resolveExecutionSeat(job:Pick<HubJob,'roles'>,task:HubTask):HubRole|undefined {
 const override=task.workerOverride;
 if(!override)return job.roles.find(r=>r.id===task.roleId);
 const match=override.executionRoleId?job.roles.find(r=>r.id===override.executionRoleId):job.roles.find(r=>r.provider===override.provider&&r.model===override.model);
 if(!match||match.provider!==override.provider||match.model!==override.model)return undefined;
 return match;
}
export function executionRoleForTask(job:HubJob,task:HubTask):string {
 return activeAttemptForTask(job.id,task.id)?.executionRoleId??(peekLedger(job.id)?.tasks[task.id] ? latestAttempt(peekLedger(job.id)!.tasks[task.id])?.roleId : undefined)??resolveExecutionSeat(job,task)?.id??task.roleId;
}

/* v6.7.9.1 reissue §3 — no post-approval authority expansion. Recovery (automatic or
   owner "Resume with…") selects only already-approved eligible seats. A genuinely new
   seat goes through returnJobToPlan → revise crew → owner re-approval; the former
   addApprovedFallbackWorker, which appended a seat and rewrote the approved authority
   envelope after approval, is removed. */

/** One task-aware authority for every replacement presentation and dispatch. */
export function automaticRecoveryProblem(job:HubJob,task:HubTask,seatId:string,now=Date.now(),queued=false):string|undefined {
 const lt=peekLedger(job.id)?.tasks[task.id],last=lt?latestAttempt(lt):undefined;
 return automaticRecoveryBound({stopped:!!job.ownerStoppedAt,policy:effectiveFailover(job.settings),seatId,currentSeatId:last?.roleId??resolveExecutionSeat(job,task)?.id,crewSeats:job.roles.length,startedAt:task.recoveryStartedAt??lt?.attempts.find(a=>a.interruption)?.endedAt,now,attempts:lt?.attempts??[],recoveryAttempts:task.recoveryAttempts,queued});
}
export function evaluateHubReplacements(job:HubJob,task:HubTask,args:{connections:Array<{id:string;credentialPresent?:boolean;configComplete?:boolean;connected?:boolean}>;catalogs:Record<string,Array<{id:string}>>;includeCurrent?:boolean}) {
  const role=job.roles.find(r=>r.id===task.roleId);if(!role)return [];
  const jobRemaining=spendingAuthority(job).enforcedJobCeilingUsd>0?budgetSnapshot({id:`hub:${job.id}:job`,ceilingUsd:spendingAuthority(job).enforcedJobCeilingUsd,committedUsd:job.totalUsd,allowUnknownPricing:spendingAuthority(job).generalUnknownApproved,legacyTaskUsd:Object.fromEntries(job.tasks.map(t=>[t.id,t.spendUsd])),legacyRoleUsd:job.spendByRole,legacyUnresolved:(job.spendEvidence??historicalSpendEvidence(job)).job.unresolved>0}).remainingUsd:Infinity;
  const remaining=effectiveFailover(job.settings)==='cost-aware'?jobRemaining:Math.min(jobRemaining,role.ceilingUsd>0?budgetSnapshot({id:`hub:${job.id}:role:${role.id}`,ceilingUsd:role.ceilingUsd,committedUsd:job.spendByRole[role.id]??0,allowUnknownPricing:spendingAuthority(job).generalUnknownApproved}).remainingUsd:Infinity);
  const ledger=peekLedger(job.id), lt=ledger?.tasks[task.id];
  const candidates=eligibleReplacements({job,role,task,current:{executionRoleId:lt?latestAttempt(lt)?.roleId:role.id,provider:lt?.provider??role.provider,model:lt?.model??role.model},...args,remainingUsd:remaining});
  for(const candidate of candidates){
    candidate.blocked??=executionAuthorityProblem(job);
    const seat=candidate.seat!; const fitness=workerFitness(seat,{...taskRequirements(task),execution:taskNeedsExecution(job,task)?hubExecutionContract(job,seat,task).requirements:undefined});
    if(fitness.fit!=='proven')candidate.blocked??=fitness.reasons.join('; ');
    const seatRemaining=Math.min(remaining,seat.ceilingUsd>0?budgetSnapshot({id:`hub:${job.id}:role:${seat.id}`,ceilingUsd:seat.ceilingUsd,committedUsd:job.spendByRole[seat.id]??0,allowUnknownPricing:spendingAuthority(job).generalUnknownApproved}).remainingUsd:Infinity);
    if((candidate.reservationUsd??candidate.knownReserveUsd??Infinity)>seatRemaining)candidate.blocked??='Reservation exceeds remaining job or execution-seat wallet';
    if(!job.settings.execution&&candidate.reservationUsd==null&&!spendingAuthority(job).generalUnknownApproved)candidate.blocked??='Unknown spend needs owner approval';
    if(candidate.environmentId&&job.settings.execution){const readiness=executionReadiness(registryKeyFor(candidate.provider),candidate.model,{...hubExecutionContract(job,seat,task).config!,environmentId:candidate.environmentId},candidate.requirements);if(!readiness.localContractValid)candidate.blocked??=readiness.detail;}
    if(lt){const drift=resumeContinuityReason({authority:fileAuthorityOf(job),task:lt,jobLedger:ledger,liveFingerprint:job.codeJob?.change?.diffHash??ledger?.workspaceFingerprint,workspaceClean:!job.codeJob});if(drift)candidate.blocked??=drift;}
  }
  return candidates.sort((a,b)=>Number(!!a.blocked)-Number(!!b.blocked)||(a.reservationUsd??a.knownReserveUsd??Infinity)-(b.reservationUsd??b.knownReserveUsd??Infinity));
}

export interface RecoveryCoverage {
 at:number;taskId:string;assignedSeat?:string;policy:string;level:'Full'|'Limited'|'Single-seat'|'None';
 sameSeatRetry:string;eligibleAlternateSeats:string[];seats:Array<{id:string;model:string;eligible:boolean;reason:string}>;outputRequirement?:OutputRequirement;
}
/** Timestamped assessment from the SAME task-aware eligibility/policy used at
 * recovery dispatch. Catalog entries validate approved seats; they add none. */
/** v6.7.9.2 §3.12 — owner presentation over canonical coverage (scheduler truth unchanged): why
 *  coverage is or is not available — Ready / Single-seat / Needs approval / No compatible worker. */
export type RecoveryOwnerState='ready'|'single-seat'|'needs-approval'|'no-compatible';
/** Current task truth takes precedence over hypothetical replacement coverage. */
export function taskRecoveryPresentation(task: HubTask): {state:string;label:string;reason:string}|null {
  if(task.status==='done')return {state:'complete',label:'Complete',reason:'Output settled; no worker recovery is needed.'};
  if(task.deliveryWarning)return {state:'delivery',label:'Output delivery needs attention',reason:'The provider completed. Retry retrieval/import of existing output; do not rerun the worker.'};
  if(task.outputCheckpoint && (task.producedFiles?.length || task.producedArtifactIds?.length))return task.verification==='passed'
    ? {state:'owner-decision',label:'Produced · awaiting owner decision',reason:'Saved output is verified. Inspect and accept the result; no worker replacement is needed.'}
    : {state:'verification',label:'Produced · verification needs attention',reason:'Saved output exists. Inspect it or verify the same bytes at $0; unresolved checks are not PASS.'};
  if(task.executionError?.failureClass==='provider-file-limit')return {state:'environment',label:'Hosted Shell file limit',reason:'This provider refused the build tree. Scratch is not proven quota-exempt. Retained work remains inspectable; a contained runner requires separately approved source and required-check profile.'};
  if(task.spendPolicy?.kind==='unknown-pricing')return {state:'spend',label:'Unknown spend approval needed',reason:'Authorize the identified unpriced dimension or choose a known-price route. This is a spending decision, not a stale worker.'};
  if(task.spendPolicy?.kind==='ceiling-exceeded')return {state:'spend',label:'Known spending limit reached',reason:'Review the job and role wallets. Full Send does not remove approved role ceilings.'};
  if(task.executionError?.failureClass==='credential-required'||task.executionError?.failureClass==='provider-account-config')return {state:'provider-setup',label:'Provider setup required',reason:'Check provider credentials, account entitlement or network settings. Full Send grants none of these.'};
  if(task.executionError?.failureClass==='invalid-config')return {state:'environment',label:'Execution unsupported or misconfigured',reason:task.executionError.message};
  if(task.holdpoint)return {state:task.holdpoint.kind,label:task.holdpoint.kind==='waiting-owner'?'Owner decision needed':'Paused safely',reason:task.holdpoint.reason};
  return null;
}
export function recoveryOwnerState(c:RecoveryCoverage):{state:RecoveryOwnerState;label:string;reason:string} {
 if(c.level==='Full'||c.level==='Limited')return {state:'ready',label:'Ready',reason:`${c.eligibleAlternateSeats.length} approved fallback${c.eligibleAlternateSeats.length===1?'':'s'} available.`};
 if(c.level==='Single-seat')return {state:'single-seat',label:'Single-seat',reason:'The assigned worker is eligible; no compatible alternate is approved.'};
 const authority=c.seats.find(s=>/approv|unknown spend|authority|consent|ceiling/i.test(s.reason));
 if(authority)return {state:'needs-approval',label:'Needs approval',reason:`A compatible worker exists; ${authority.reason.replace(/\.$/,'')}.`};
 return {state:'no-compatible',label:'No compatible worker',reason:c.seats[0]?.reason??'No approved, configured worker can do this task.'};
}
export function recoveryCoverageFor(job:HubJob,args:Parameters<typeof evaluateHubReplacements>[2]):RecoveryCoverage[] {
 const policy=effectiveFailover(job.settings);
 return job.tasks.filter(t=>!t.repairOfTaskId).map(task=>{
  const assigned=job.roles.find(r=>r.id===task.roleId),candidates=evaluateHubReplacements(job,task,{...args,includeCurrent:true});const lt=peekLedger(job.id)?.tasks[task.id],currentSeatId=(lt?latestAttempt(lt)?.roleId:undefined)??resolveExecutionSeat(job,task)?.id??task.roleId;
  const seats=job.roles.map(seat=>{
   const c=candidates.find(c=>c.executionRoleId===seat.id);
   const remaining=Math.min(spendingAuthority(job).enforcedJobCeilingUsd>0?budgetSnapshot({id:`hub:${job.id}:job`,ceilingUsd:spendingAuthority(job).enforcedJobCeilingUsd,committedUsd:job.totalUsd}).remainingUsd:Infinity,seat.ceilingUsd>0?budgetSnapshot({id:`hub:${job.id}:role:${seat.id}`,ceilingUsd:seat.ceilingUsd,committedUsd:job.spendByRole[seat.id]??0}).remainingUsd:Infinity);
   const boundary=automaticRecoveryProblem(job,task,seat.id);
   const eligible=!!c&&!c.blocked&&!boundary&&c.connected&&(c.reservationUsd!=null?c.reservationUsd<=remaining:c.unknownApproved===true&&c.aggregateBounded===false&&(c.knownReserveUsd??Infinity)<=remaining);
   return {id:seat.id,model:seat.model,eligible,reason:c?.blocked??boundary??(!c?'Exact selected model is absent from its current catalog':!eligible?'Reservation/Unknown authority does not fit the approved wallet':'Eligible within existing authority')};
  });
  const automatic=seats.filter(s=>s.eligible&&policy!=='ask'&&(policy!=='resume-same'||s.id===currentSeatId));
  const alternates=automatic.filter(s=>s.id!==currentSeatId);
  const same=automatic.some(s=>s.id===currentSeatId);
  const unknownAlternate=alternates.some(s=>candidates.find(c=>c.executionRoleId===s.id)?.reservationUsd==null);
  const level=alternates.length?(unknownAlternate?'Limited':'Full'):same?'Single-seat':'None';
  return {at:Date.now(),taskId:task.id,assignedSeat:assigned?.id,policy,level,sameSeatRetry:seats.find(s=>s.id===currentSeatId)?.eligible?'One bounded transient retry; finite seat attempts and 10-minute recovery limit':seats.find(s=>s.id===currentSeatId)?.reason??'No eligible same-seat retry',eligibleAlternateSeats:alternates.map(s=>s.id),seats,outputRequirement:assigned?taskOutputRequirement(job,assigned,task):undefined};
 });
}

/** v6.6.4 §14 — the conservative automatic choice, or null with a reason. */
export function autoResumeDecision(jobId: string, taskId: string, args: { connections: Array<{ id: string; credentialPresent?: boolean; configComplete?: boolean; connected?: boolean }>; catalogs: Record<string, Array<{ id: string }>> }): { candidate?: { executionRoleId?:string; provider: string; model: string; environmentId?:string }; reason: string } {
  const job = jobs.find(j => j.id === jobId);
  const ledger = peekLedger(jobId);
  const ledgerTask = ledger?.tasks[taskId];
  const task = job?.tasks.find(t => t.id === taskId);
  if (!job || !task || !ledgerTask) return { reason: 'No durable checkpoint for this task.' };
  if(effectiveFailover(job.settings)==='ask')return {reason:'Owner decision required: automatic recovery is disabled.'};
  const role = job.roles.find(r => r.id === task.roleId);
  if (!role) return { reason: 'The task has no role.' };
  const jobRemaining = spendingAuthority(job).enforcedJobCeilingUsd > 0 ? budgetSnapshot({id:`hub:${job.id}:job`,ceilingUsd:spendingAuthority(job).enforcedJobCeilingUsd,committedUsd:job.totalUsd,allowUnknownPricing:spendingAuthority(job).generalUnknownApproved,legacyTaskUsd:Object.fromEntries(job.tasks.map(t=>[t.id,t.spendUsd])),legacyRoleUsd:job.spendByRole,legacyUnresolved:(job.spendEvidence??historicalSpendEvidence(job)).job.unresolved>0}).remainingUsd : Infinity;
  const remaining = effectiveFailover(job.settings)==='cost-aware' ? jobRemaining : Math.min(jobRemaining, role.ceilingUsd > 0 ? budgetSnapshot({id:`hub:${job.id}:role:${role.id}`,ceilingUsd:role.ceilingUsd,committedUsd:job.spendByRole[role.id]??0,allowUnknownPricing:spendingAuthority(job).generalUnknownApproved}).remainingUsd : Infinity);
  const last = ledgerTask.attempts[ledgerTask.attempts.length - 1];
  const candidates = evaluateHubReplacements(job,task,{connections:args.connections,catalogs:args.catalogs,includeCurrent:true});
  const retryClass=last?.interruption??'unknown';
  const retriableSame=['context-ceiling','execution-allowance','runtime-terminated','stale-runtime','transport','usage-limit','stale-lease','reload'].includes(retryClass);
  for(const c of candidates){c.blocked??=automaticRecoveryProblem(job,task,c.executionRoleId!);const attempts=ledgerTask.attempts.filter(a=>a.roleId===c.executionRoleId&&a.interruption===retryClass); if(attempts.length>(retriableSame?1:0))c.blocked??='Bounded recovery for this execution seat and failure class is exhausted';}
  const same=candidates.find(c=>c.executionRoleId===last?.roleId&&!c.blocked&&retriableSame);
  if(same&&((same.reservationUsd??same.knownReserveUsd??Infinity)>remaining))same.blocked='Continuation does not fit the approved remaining wallet';
  if(same&&!same.blocked)candidates.splice(0,candidates.length,same,...candidates.filter(c=>c!==same));
  const decision = same&&!same.blocked ? {candidate:same,reason:`Continue the same approved execution seat: ${same.seat?.name}.`} : autoReplacement({
    policy: effectiveFailover(job.settings),
    interrupted: { provider: ledgerTask.provider, model: ledgerTask.model },
    candidates, remainingUsd: remaining,
    resumable: isResumableInterruption(last?.interruption),
  });
  if (['cost-aware','resume-same'].includes(effectiveFailover(job.settings))) patchJob(jobId,j=>({tasks:j.tasks.map(t=>t.id===taskId?{...t,failoverEvidence:{at:Date.now(),policy:effectiveFailover(job.settings),checkpointAt:ledger!.lastCheckpointAt,from:{provider:last?.provider??role.provider,model:last?.model??role.model,environment:last?.environmentId},remainingUsd:remaining,candidates,selected:decision.candidate?{provider:decision.candidate.provider,model:decision.candidate.model}:undefined,continuingReservationUsd:failoverReservation(job,role,role.provider,role.model),spentBefore:t.spendUsd}}:t)}));
  return decision.candidate ? { candidate: { executionRoleId:decision.candidate.executionRoleId, provider: decision.candidate.provider, model: decision.candidate.model, environmentId:decision.candidate.environmentId }, reason: decision.reason } : { reason: decision.reason };
}

let lastHubConnections: Array<{id:string;credentialPresent?:boolean;configComplete?:boolean;connected?:boolean}>=[];
let lastHubCatalogs: Record<string, Array<{ id: string }>> = {};
export function rememberHubCatalogs(catalogs: Record<string, Array<{ id: string }>>): void {
  lastHubCatalogs = catalogs;
}

export async function tryAutoFailover(
  deps: HubEngineDeps,
  jobId: string,
  catalogs?: Record<string, Array<{ id: string }>>,
): Promise<{ started: boolean; reason: string }> {
  const job = jobs.find(j => j.id === jobId);
  if (!job) return { started: false, reason: 'Job not found.' };
  if (effectiveFailover(job.settings) === 'ask') {
    return { started: false, reason: 'Failover policy is “Ask me”: the task waits for your choice.' };
  }
  if (isJobBusy(jobId)) return { started: false, reason: 'The job is still running.' };
  const catalog = catalogs && Object.keys(catalogs).length ? catalogs : lastHubCatalogs;
  const connections = typeof deps.getConnections === 'function' ? deps.getConnections() : [];
  lastHubConnections=connections;rememberHubCatalogs(catalog);
  for (const task of resumableTasks(jobId)) {
    const last = latestAttempt(task);
    if (!last?.interruption || !isResumableInterruption(last.interruption)) continue;
    /* v6.8.8.5 session 4 (Gate 0.2): a task stopped at its turns is the owner's limit, not an interruption to resume (its
       lease reads 'owner-pause'). Resumed here it kept its spent turns and stopped again at once (the Gate 0 test f2).
       It goes on below, by hand-over under Cost-aware, or by the owner's choice on the stop. */
    const held = jobs.find(j => j.id === jobId)?.tasks.find(t => t.id === task.taskId);
    if (held && isTurnStop(held)) continue;
    const live = jobs.find(j => j.id === jobId);
    let liveFp = live?.codeJob?.change?.diffHash ?? peekLedger(jobId)?.workspaceFingerprint;
    if (live?.codeJob) {
      try {
        const diff = await snapshotDiff(jobId);
        liveFp = diff.hash;
        updateCodeChange(jobId, () => ({ diffHash: diff.hash, files: diff.files, totals: diff.totals, diffText: diff.diffText }));
      } catch { /* keep last known identity */ }
    }
    /* v6.6.4.2 — Auto must not be able to start what Resume would refuse. */
    const drift = resumeContinuityReason({
      authority: fileAuthorityOf(live ?? job), task, jobLedger: peekLedger(jobId), liveFingerprint: liveFp,
      workspaceClean: !live?.codeJob || liveFp === PRISTINE_WORKSPACE_FINGERPRINT,
    });
    if (drift) {
      logJob(jobId, { kind: 'error', taskId: task.taskId, text: drift });
      continue;
    }
    const decision = autoResumeDecision(jobId, task.taskId, { connections, catalogs: catalog });
    if (!decision.candidate) {
      patchJob(jobId,j=>({tasks:j.tasks.map(t=>t.id===task.taskId?{...t,holdpoint:{kind:last.interruption==='credential-required'||last.interruption==='provider-account-config'?'waiting-provider-setup':last.interruption==='role-budget'||last.interruption==='execution-budget'||last.interruption==='cost-uncertainty'?'waiting-spend':'paused-safely',reason:decision.reason,at:Date.now()}}:t)}));
      logJob(jobId, { kind: 'info', taskId: task.taskId, text: `Paused safely: ${decision.reason}` });
      continue;
    }
    const claim = claimAutoFailover(jobId, task.taskId, decision.candidate);
    const stored = await saveLedger(jobId);
    if (!claim.ok) {
      logJob(jobId, { kind: 'info', taskId: task.taskId, text: claim.reason });
      continue;
    }
    if (!stored) {
      failAutoFailoverBeforeAttempt(jobId, task.taskId, 'checkpoint could not be stored');
      await saveLedger(jobId);
      logJob(jobId, { kind: 'error', taskId: task.taskId, text: 'Auto-failover did not start: the claim could not be stored.' });
      continue;
    }
    const latestJob=jobs.find(j=>j.id===jobId)!;
    const latestTask=latestJob.tasks.find(t=>t.id===task.taskId)!;
    const remaining=latestTask.failoverEvidence?.remainingUsd;
    const cap=remaining!=null&&Number.isFinite(remaining)?remaining:failoverReservation(latestJob,latestJob.roles.find(r=>r.id===latestTask.roleId)!,decision.candidate.provider,decision.candidate.model);
    const wallet=effectiveFailover(latestJob.settings)==='cost-aware' && cap!=null && cap>0 ? {id:`hub:${jobId}:replacement:${task.taskId}:${Date.now()}`,ceilingUsd:cap,spentBefore:latestTask.spendUsd}:undefined;
    const resumed = resumeTaskWith(jobId, task.taskId, { ...decision.candidate, reason: 'auto failover', liveFingerprint: liveFp, wallet });
    if (!resumed.ok) {
      failAutoFailoverBeforeAttempt(jobId, task.taskId, resumed.error ?? 'resume refused');
      await saveLedger(jobId);
      logJob(jobId, { kind: 'error', taskId: task.taskId, text: `Auto-failover did not start: ${resumed.error}` });
      continue;
    }
    markAutoFailoverLaunched(jobId, task.taskId);
    await saveLedger(jobId);
    logJob(jobId, { kind: 'info', taskId: task.taskId, text: decision.reason });
    try {
      await runJob(deps, jobId);
      return { started: true, reason: decision.reason };
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      failAutoFailoverBeforeAttempt(jobId, task.taskId, msg);
      await saveLedger(jobId);
      return { started: false, reason: msg };
    }
  }
  /* v6.8.8.5 session 4 (Gate 0.2): Cost-aware failover also covers a task stopped at its turns or going round (before, only
     an interrupted attempt): the rest goes to the cheapest fitting seat of the crew, with the notes. "Ask me" offers the
     same hand-over as a choice on the stop (hubStops); "Resume same worker" leaves the stop to the owner. */
  if (effectiveFailover(job.settings) === 'cost-aware') {
    for (const t of jobs.find(j => j.id === jobId)?.tasks.filter(isTurnStop) ?? []) {
      const r = handTaskOver(jobId, t.id, undefined, 'cost-aware failover at the turn limit');
      if (!r.ok) { logJob(jobId, { kind: 'info', taskId: t.id, text: `Failover did not hand "${t.title}" on: ${r.error}` }); continue; }
      await saveLedger(jobId);
      try { await runJob(deps, jobId); return { started: true, reason: `Handed to ${r.seat} at the turn limit.` }; }
      catch (e) { return { started: false, reason: e instanceof Error ? e.message : String(e) }; }
    }
  }
  return { started: false, reason: 'No Auto-failover opportunity passed every gate.' };
}

function describeCheck(c: TaskCheck): string {
  if (c.kind === 'interactive-web') return `interactive-web contract${c.benchmark ? ` + ${c.benchmark} benchmark markers` : ''}`;
  if (c.kind === 'acceptance') return 'the approved success criteria and fixed independent checks';
  if (c.kind === 'script') return `script ${c.script}`;
  if (c.kind === 'code-profile') return 'the approved verification profile (contained copy, offline)';
  if (c.kind === 'artifact') return `workspace file ${c.path}`;
  if (c.kind === 'specialist-evidence') return 'substantive specialist evidence (not a preamble)';
  return `Project file ${c.path}${c.contains !== undefined ? ` contains ${JSON.stringify(c.contains)}` : ''}`;
}

/**
 * The job's work is done. Under `off` it completes; otherwise every candidate
 * interactive artifact of this job waits for the OWNER, and the job stays in
 * Review until each one is accepted or sent back.
 */
/**
 * v6.6.6.4 Gate E — model parameters are EXECUTION POLICY, like the spend
 * ceiling: they change how a role runs, not the task graph, so they never stale
 * an approved plan. Historical (executed, settled) jobs stay read-only.
 */
export function setRoleModelConfig(jobId: string, roleId: string, config: HubRequestedConfig | undefined): { ok: boolean; reason?: string } {
  const job = jobs.find(j => j.id === jobId);
  if (!job) return { ok: false, reason: 'No such job.' };
  if (isHistoricalJob(job)) return { ok: false, reason: 'This job is read-only history.' };
  if (!job.roles.some(r => r.id === roleId)) return { ok: false, reason: 'No such role.' };
  const clean = config && Object.fromEntries(Object.entries(config).filter(([, v]) => v !== undefined)) as HubRequestedConfig;
  patchJob(jobId, j => ({ roles: j.roles.map(r => r.id === roleId ? { ...r, requestedModelConfig: clean && Object.keys(clean).length ? clean : undefined } : r) }));
  refreshEstimate(jobId);
  return { ok: true };
}

/**
 * v6.6.6.4 Gate G — a repair added UNDER STANDING CONSENT keeps the approval.
 * The owner approved a plan whose policy includes bounded repair; a repair
 * that policy authorizes is not a plan edit. The fingerprint is re-stamped
 * only if the plan matched its approval immediately before — an owner edit
 * that already dirtied the plan stays dirty.
 */
export function admitRepairUnderConsent(jobId: string, add: () => void): void {
  const before = jobs.find(j => j.id === jobId);
  const wasClean = !!before?.consentAt && !!before.approvedPlanFingerprint && !before.planStale
    && planFingerprint(before) === before.approvedPlanFingerprint;
  add();
  if (!wasClean) return;
  const after = jobs.find(j => j.id === jobId);
  if (after) patchJob(jobId, { approvedPlanFingerprint: planFingerprint(after) });
}

/**
 * v6.6.6.4 Gate G — the bounded repair a `needs-repair` closing review earns.
 * One task, carrying the review's defects and checks, routed to a capable
 * writer through the same capability gate every repair uses. Ceiling: the
 * job's `maxRepairs` (at least one), counted separately from task repairs.
 */
export function queueClosingReviewRepair(jobId: string, owner?: { note: string }): HubTask | null {
  const job = jobs.find(j => j.id === jobId);
  /* v6.6.6.9 final recovery A1 — an OWNER revision is an explicit choice: it carries the owner's
     note as the defect and is not limited by the automatic-repair budget. */
  const review = owner && job ? { outcome: 'needs-repair' as const, summary: `Owner revision request: ${owner.note}`, defects: [owner.note], checks: [], at: Date.now(), reviewedArtifacts: jobArtifactRecords(job).map(r => ({ id: r.id, revision: r.revision })) } : job?.closingReview;
  if (!job || !review || review.outcome !== 'needs-repair') return null;
  const used = job.closingReviewRepairs ?? 0;
  const max = Math.max(0, job.settings.maxRepairs ?? 1);
  if (!owner && used >= max) return null;
  const producers = job.tasks.filter(t => (t.producedFiles ?? []).length || (t.producedArtifactIds ?? []).length);
  const files = [...new Set(producers.flatMap(t => t.producedFiles ?? []))];
  const expectation = producers.map(t => t.artifactExpectation).find(Boolean);
  const owedFile = job.tasks.map(t => expectationOf(t)).find(e => e?.kind === 'file' && e.path);
  const writer = job.roles.find(r => r.kind === 'worker' && r.canWrite && !workerRequiresAudioEachRequest(r));
  if (!writer) return null;
  /* v6.6.6.9 final recovery A — the revision is deterministically verified like the original:
     it inherits the producers' checks (e.g. interactive-web + runtime bridge) before reaching the owner. */
  const inheritedChecks = [...new Map(producers.flatMap(t => t.checks ?? []).filter(c => c.kind !== 'specialist-evidence').map(c => [JSON.stringify(c), c])).values()];
  const proposed: HubTask = {
    id: `t_review_repair_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 5)}`,
    title: owner ? 'Revise artifact — Owner request' : `Repair: Lead closing review ${used + 1}`,
    detail: [
      owner ? `Owner revision request: ${owner.note}. This owner request governs this revision and all subsequent verifier repairs.` : `The Lead's closing review said the goal is NOT yet achieved. Fix exactly these defects without rewriting unrelated work.`,
      `Review summary: ${review.summary.slice(0, 1200)}`,
      review.defects.length ? `Defects:\n${review.defects.map(d => `- ${d}`).join('\n')}` : '',
      review.checks.length ? `Checks the Lead expects to pass:\n${review.checks.map(c => `- ${c}`).join('\n')}` : '',
      files.length ? `Files already produced (read them before editing): ${files.join(', ')}` : '',
    ].filter(Boolean).join('\n\n'),
    roleId: writer.id, status: 'todo', dependsOn: [], createdBy: owner ? 'you' : 'lead',
    repairOrigin: owner ? 'owner-revision' : 'lead-review-repair',
    ...(owner ? { ownerRevisionRequest: { note: owner.note, at: review.at } } : {}),
    order: Math.max(0, ...job.tasks.map(t => t.order)) + 1, spendUsd: 0,
    /* v6.6.6.4 reissue — produced nothing yet; authorized files are read/write scope only. */
    producedFiles: [], repairFileNames: [...new Set([...files, ...(owedFile?.path ? [owedFile.path] : [])])],
    inputArtifactIds: [...new Set(producers.flatMap(t => t.producedArtifactIds ?? []))],
    ...(expectation ? { artifactExpectation: expectation } : {}),
    ...(owedFile ? { expectedArtifact: { ...owedFile, authority: owedFile.authority ?? outputAuthorityFor(job) }, checks: [{ kind: 'artifact' as const, path: owedFile.path! }] } : inheritedChecks.length ? { checks: inheritedChecks } : {}),
    ...(job.codeJob ? {} : { writeScope: [...new Set([...files, ...(owedFile?.path ? [owedFile.path] : [])])] }),
    repairGeneration: used + 1, maxRepairs: max, attempts: 0, failureClass: 'verification',
    repairOfClosingReview: review.at,
    /* v6.6.6.6 Gate L — explicit lineage: the ONE interactive artifact revision
       the reviewer inspected is the artifact this repair revises. */
    ...((review.reviewedArtifacts ?? []).filter(a => a.id !== 'job-files').length === 1
      ? { repairsArtifactId: review.reviewedArtifacts!.filter(a => a.id !== 'job-files')[0].id } : {}),
  };
  const routed = routeTasksForTurnPayload(job, [proposed]);
  const repair = routed.tasks[0];
  if (!repair || assignmentCapabilityProblems({ roles: job.roles, tasks: [repair] }).length) return null;
  admitRepairUnderConsent(jobId, () => patchJob(jobId, j => ({ tasks: [...j.tasks, repair], closingReviewRepairs: owner ? used : used + 1 })));
  emitHubEvent(jobId, 'task.repair-queued', { taskId: repair.id, reason: owner ? 'owner revision request' : `Lead closing review ${used + 1}/${max}` });
  return repair;
}

/**
 * v6.6.6.4 Gate G — the owner's explicit override. Recorded with the reason
 * and the exact review it overrode, then completion proceeds under the normal
 * owner-review policy. The review itself is never rewritten to `achieved`.
 */
export function overrideClosingReview(jobId: string, reason: string): { ok: boolean; reason?: string } {
  const job = jobs.find(j => j.id === jobId);
  if (!job) return { ok: false, reason: 'No such job.' };
  if (!closingReviewBlocksCompletion(job)) return { ok: false, reason: 'No failed closing review is holding this job.' };
  if (isJobBusy(jobId)) return { ok: false, reason: 'The job is running.' };
  const why = reason.trim();
  if (why.length < 4) return { ok: false, reason: 'Record why you are accepting the work despite the review.' };
  const review = job.closingReview!;
  patchJob(jobId, { closingReviewOverride: { at: Date.now(), reason: why.slice(0, 600), reviewOutcome: review.outcome as 'needs-repair' | 'blocked', defects: review.defects } });
  emitHubEvent(jobId, 'job.review-overridden', { reason: why.slice(0, 180) });
  logJob(jobId, { kind: 'info', text: `You accepted the work despite a ${review.outcome} closing review: “${why.slice(0, 300)}”. The review is preserved unchanged.` });
  clearAttention('hub', 'verifier');
  settleJobCompletion(jobId);
  return { ok: true };
}

export function settleJobCompletion(jobId: string, compactedTo?: string): void {
  const job = jobs.find(j => j.id === jobId);
  if (!job) return;
  if (closingReviewBlocksCompletion(job)) {
    /* Gate G — held in Review Required. Not Stopped: the owner did not stop it. */
    emitHubEvent(jobId, 'job.review-required', { reason: job.closingReviewDeferred ? 'closing review deferred after output recovery' : `closing review: ${job.closingReview?.outcome ?? 'pending'}` });
    return;
  }
  /* ── §11/§12 — A BUILD FROM PLAN JOB DOES NOT COMPLETE HERE ──────────────
     Its coding tasks settled. That is IMPLEMENTED, and nothing more: the
     candidate has not been qualified and no package exists. The job stays
     `running`-but-idle with an explicit stage, the owner is told exactly what
     is left, and `completeBuildFromPlan` is the only path to `done`. */
  if (job.settings.buildPlan && !buildFromPlanComplete(job)) {
    patchJob(jobId, { buildFromPlanStage: 'implemented', compactedTo, finalReview: undefined });
    emitHubEvent(jobId, 'scheduler.paused', { reason: 'build-from-plan: implemented, not qualified' });
    logJob(jobId, { kind: 'info', text: 'Coding tasks settled. This is a Build From Plan job, so it is NOT complete: the candidate must pass deterministic qualification and be packaged. Press Qualify candidate.' });
    requestAttention('hub', 'complete', `${job.name}: implemented — qualify and package to complete`);
    return;
  }
  const policy = reviewPolicyOf(job.settings);
  const records = jobReviewRecords(job).filter(r => r.acceptance !== 'accepted' && r.acceptance !== 'rejected');
  const code = job.codeJob?.change;
  if (code && code.verification === 'pass' && code.ticketIds.length) {
    const verifiedTickets = verifiedMappedTicketIds(job).filter(id => code.ticketIds.includes(id));
    recordTicketVerification(job.id, code.id, job.tasks);
    markTicketsReview(verifiedTickets, code.id);
  }
  const needOwner = policy !== 'off' ? records : [];
  if (needOwner.length) {
    patchJob(jobId, { status: 'done', finishedAt: Date.now(), compactedTo, finalReview: { artifactIds: needOwner.map(r => r.id), requestedAt: Date.now() } });
    emitHubEvent(jobId, 'job.completed', { reason: 'terminal: done — owner artifact review pending' });
    for (const r of needOwner) {
      const ready = artifactReviewReadiness(jobs.find(j => j.id === jobId)!, r);
      emitHubEvent(jobId, 'artifact.ready-for-review', { artifactId: r.id, revision: r.revision, reason: ready.ready ? 'verified' : ready.reasons.join(' ') });
    }
    const first = needOwner[0];
    const firstReady = artifactReviewReadiness(jobs.find(j => j.id === jobId)!, first);
    logJob(jobId, { kind: 'info', text: `Work complete. ${first.title} r${first.revision} ${firstReady.ready ? 'is verified and' : 'is'} waiting for your decision — open it, then Accept or Request revision.` });
    requestAttention('hub', 'complete', firstReady.ready ? `${first.title} verified — owner review required` : `${first.title} needs your decision`);
    emitHubEvent(jobId, 'scheduler.paused', { reason: 'final artifact review' });
    return;
  }
  patchJob(jobId, { status: 'done', finishedAt: Date.now(), compactedTo, finalReview: undefined });
  emitHubEvent(jobId, 'job.completed', { reason: 'terminal: done' });
  emitHubEvent(jobId, 'scheduler.complete', { reason: records.length ? `${records.length} verified artifact(s) not owner-accepted (review off)` : undefined });
  logJob(jobId, { kind: 'info', text: `Job done.${records.length ? ' Artifacts finished verified but not owner-accepted (review policy: off).' : ''} Read the Lead's review and the file cards.${compactedTo ? ` Run notes were folded into ${compactedTo.split('/').pop()} in the project's memory.` : ''}` });
  requestAttention('hub', 'complete', `${job.name} is complete`);
}

/**
 * §12 — record the outcome of the candidate's qualification run.
 *
 * The run itself is executed by the Test Bench controller (launcher) with the
 * job's exported workspace as Candidate — the same intake and the same grader
 * every other run uses. This function records the immutable result on the job
 * and moves the stage. It never starts a paid canary (§12: "No automatic paid
 * canaries").
 */
export function recordBuildFromPlanQualification(jobId: string, run: NonNullable<HubJob['qualificationRun']>): void {
  const job = jobs.find(j => j.id === jobId);
  if (!job?.settings.buildPlan) return;
  /* v6.6.6.9 WS-F — the manifest must still describe the reviewed Markdown; drift is never green. */
  const bp = job.settings.buildPlan;
  const drift = bp.buildManifest ? manifestDrift(bp.buildManifest, [{ name: bp.label, sha256: bp.sha256 }], bp.claims) : [];
  const green = run.gate === 'PASS' && run.level === 'release' && drift.length === 0;
  if (drift.length) logJob(jobId, { kind: 'error', text: `Build manifest drift — qualification cannot be green: ${drift.join(' ')}` });
  patchJob(jobId, { qualificationRun: run, buildFromPlanStage: green ? 'qualified-green' : 'qualified-red' });
  emitHubEvent(jobId, green ? 'scheduler.complete' : 'scheduler.paused', { reason: `qualification ${run.runId}: ${run.gate} / ${run.level}` });
  logJob(jobId, {
    kind: green ? 'info' : 'error',
    text: green
      ? `Qualification ${run.runId} passed: ${run.accounted}/${run.total} claims accounted. Write the candidate package to complete the job.`
      : `Qualification ${run.runId} did not pass (${run.gate}, ${run.level}; ${run.unaccounted} required claim${run.unaccounted === 1 ? '' : 's'} unaccounted). The job stays incomplete — use Send to Hub for Fix from the Test Bench report.`,
  });
  requestAttention('hub', green ? 'complete' : 'blocked', green ? `${job.name}: qualified — package to complete` : `${job.name}: qualification failed`);
}

export function markBuildFromPlanQualifying(jobId: string, token?: string): void {
  const job = jobs.find(j => j.id === jobId);
  if (!job?.settings.buildPlan) return;
  patchJob(jobId, { buildFromPlanStage: 'qualifying', qualificationRun: token ? { ...(job.qualificationRun ?? { runId: '', level: 'checkpoint', gate: 'FAIL', accounted: 0, total: 0, unaccounted: 0 }), token, at: Date.now() } : job.qualificationRun });
  logJob(jobId, { kind: 'info', text: 'Qualifying the candidate: deterministic checks and the required Test Bench lanes. $0 — no provider call.' });
}

/**
 * §11 — the ONLY way a Build From Plan job becomes `done`.
 *
 * Refuses unless the package is complete and its recorded qualification is a
 * passed RELEASE. "Job does not become Complete merely because coding tasks
 * settled."
 */
export function completeBuildFromPlan(jobId: string, pkg: NonNullable<HubJob['candidatePackage']>): { ok: boolean; reason?: string } {
  const job = jobs.find(j => j.id === jobId);
  if (!job?.settings.buildPlan) return { ok: false, reason: 'Not a Build From Plan job.' };
  const gaps = candidatePackageGaps(pkg);
  if (gaps.length) return { ok: false, reason: `The candidate package is incomplete: ${gaps.join(', ')}.` };
  if (pkg.qualification.gate !== 'PASS' || pkg.qualification.level !== 'release') {
    return { ok: false, reason: `The package records a ${pkg.qualification.gate} ${pkg.qualification.level} qualification. Only a passed RELEASE run completes a Build From Plan job.` };
  }
  if (job.qualificationRun && job.qualificationRun.runId !== pkg.qualification.runId) {
    return { ok: false, reason: 'The package names a different qualification run than the one recorded on this job.' };
  }
  patchJob(jobId, { candidatePackage: pkg, buildFromPlanStage: 'packaged', status: 'done', finishedAt: Date.now(), finalReview: undefined });
  emitHubEvent(jobId, 'scheduler.complete', { reason: `candidate package ${pkg.zip.name}` });
  logJob(jobId, { kind: 'info', text: `Candidate package written: ${pkg.zip.name} (${pkg.zip.entries} entries, SHA ${pkg.zip.sha256.slice(0, 12)}) · v${pkg.version} · qualification ${pkg.qualification.runId} · manifest ${pkg.manifestPath}. This candidate may now be nominated as a Baseline Candidate from the Test Bench.` });
  requestAttention('hub', 'complete', `${job.name} is complete: candidate package written`);
  return { ok: true };
}

/**
 * v6.6.2 — ONE producer-designation authority, used by planJob and Save Plan.
 * Mutates `tasks`. A Lead-declared interactiveWeb check designates its task;
 * odd-meter and artifact-revision jobs designate the deepest writer build task.
 */
export function designateArtifactProducer(job: Pick<HubJob, 'roles' | 'presetName' | 'goal' | 'revisionOf' | 'codeJob'>, tasks: HubTask[]): HubTask | undefined {
  if (job.codeJob) return designateCodeProducer(job, tasks);
  for (const t of tasks) if (t.checks?.some(c => c.kind === 'interactive-web')) t.artifactExpectation = 'interactive-web';
  const ad = benchmarkAdapter(job);
  if (ad?.producerRule === 'deepest-writer' || job.revisionOf) {
    const writer = (t: HubTask) => {
      const role = resolveExecutionSeat(job,t);
      if (!role || role.kind === 'lead' || !role.canWrite) return false;
      /* A writable QA/Scribe seat still does not BUILD the product. */
      if (/v\s*&\s*v|\bqa\b|review|scribe/i.test(role.name)) return false;
      return !/^\s*(validate|verify|review|test|qa\b|document|record|summari[sz]e)/i.test(t.title);
    };
    const depth = (id: string, seen = new Set<string>()): number => {
      if (seen.has(id)) return 0; seen.add(id);
      const t = tasks.find(x => x.id === id);
      return t && t.dependsOn.length ? 1 + Math.max(...t.dependsOn.map(d => depth(d, seen))) : 0;
    };
    const rank = (list: HubTask[]) => [...list].sort((a, b) => depth(b.id) - depth(a.id) || b.order - a.order);
    const declared = tasks.filter(t => t.artifactExpectation === 'interactive-web' && writer(t));
    const matching = tasks.filter(t => writer(t) && (ad?.producerMatch ?? /index\.html|app\.js|implement|build|interactive|behaviou?r/i).test(`${t.title} ${t.detail}`));
    const producer = rank(declared)[0] ?? rank(matching)[0] ?? rank(tasks.filter(writer))[0] ?? tasks[tasks.length - 1];
    for (const t of tasks) {
      if (t === producer) continue;
      if (t.artifactExpectation) delete t.artifactExpectation;
      if (t.checks?.some(c => c.kind === 'interactive-web')) t.checks = t.checks.filter(c => c.kind !== 'interactive-web');
      if (t.checks && !t.checks.length) delete t.checks;
    }
    if (producer) {
      if (ad?.producerChecks) producer.checks = ad.producerChecks();
      producer.artifactExpectation = 'interactive-web';
    }
  }
  return tasks.find(t => t.artifactExpectation === 'interactive-web');
}

/** v6.6.3 — the deepest writer task produces the code change (fix mode only). */
function designateCodeProducer(job: Pick<HubJob, 'roles' | 'codeJob'>, tasks: HubTask[]): HubTask | undefined {
  for (const t of tasks) {
    if (t.artifactExpectation) delete t.artifactExpectation;
    if (t.checks) { t.checks = t.checks.filter(c => c.kind !== 'interactive-web' && c.kind !== 'code-profile' && c.kind !== 'script'); if (!t.checks.length) delete t.checks; }
  }
  if (job.codeJob?.mode !== 'fix') return undefined;
  const writer = (t: HubTask) => {
    const role = resolveExecutionSeat(job,t);
    if (!role || role.kind === 'lead' || !role.canWrite || /v\s*&\s*v|\bqa\b|review|scribe/i.test(role.name)) return false;
    return !/^\s*(validate|verify|review|test|qa\b|document|record|summari[sz]e)/i.test(t.title);
  };
  const depth = (id: string, seen = new Set<string>()): number => {
    if (seen.has(id)) return 0; seen.add(id);
    const t = tasks.find(x => x.id === id);
    return t && t.dependsOn.length ? 1 + Math.max(...t.dependsOn.map(d => depth(d, seen))) : 0;
  };
  const producer = tasks.filter(writer).sort((a, b) => depth(b.id) - depth(a.id) || b.order - a.order)[0];
  if (producer) { producer.artifactExpectation = 'code-change'; producer.checks = [{ kind: 'code-profile' }]; }
  return producer;
}

/** Seed a new job from a finished one: the previous summary and results
 *  become context in the goal. */
export function chainedGoal(prev: HubJob, nextGoal: string): string {
  const results = prev.tasks.filter(t => t.result).map(t => `- ${t.title}: ${(t.result ?? '').slice(0, 600).replace(/\s+/g, ' ')}`).join('\n');
  return `${nextGoal}\n\n--- Context from the previous job "${prev.name}" ---\n${prev.summary ? `Lead's review:\n${prev.summary}\n\n` : ''}Task results:\n${results}`;
}

/* ── v6.4.3 (§27) — DEPENDENCY VALIDATION ────────────────────────────────────
   A malformed plan must fail loudly at plan time, not become silently
   unrunnable. Both faults produce the same symptom today — a task whose
   dependency never settles, so it sits in `todo` forever while the job reports
   itself idle:

     · a task that depends on itself;
     · a cycle, A → B → A.

   The existing runner already asks "are all my dependencies settled?", which is
   the right question and can never be answered yes for either shape. So this
   catches them where the plan is accepted rather than adding scheduler
   machinery. Small and deterministic on purpose: no graph subsystem. */
export interface DependencyFault {
  kind: 'self' | 'cycle' | 'missing';
  taskIds: string[];
  detail: string;
}

export function validateTaskDependencies(
  tasks: Array<{ id: string; title?: string; dependsOn?: string[] }>,
): DependencyFault[] {
  const faults: DependencyFault[] = [];
  const byId = new Map(tasks.map(t => [t.id, t]));
  const name = (id: string) => byId.get(id)?.title || id;

  for (const t of tasks) {
    for (const dep of t.dependsOn ?? []) {
      if (dep === t.id) {
        faults.push({ kind: 'self', taskIds: [t.id], detail: `"${name(t.id)}" depends on itself, so it could never start.` });
      } else if (!byId.has(dep)) {
        faults.push({ kind: 'missing', taskIds: [t.id, dep], detail: `"${name(t.id)}" depends on a task that is not in this plan.` });
      }
    }
  }

  /* Iterative DFS with an explicit stack: a deep plan should not risk the call
     stack, and the path is needed to name the cycle rather than just report one. */
  const state = new Map<string, 'open' | 'done'>();
  const seenCycles = new Set<string>();
  for (const start of tasks) {
    if (state.get(start.id) === 'done') continue;
    const stack: Array<{ id: string; path: string[] }> = [{ id: start.id, path: [] }];
    while (stack.length) {
      const { id, path } = stack.pop() as { id: string; path: string[] };
      if (path.includes(id)) {
        const cycle = [...path.slice(path.indexOf(id)), id];
        const key = [...cycle].sort().join('>');
        if (!seenCycles.has(key) && cycle.length > 2) {
          seenCycles.add(key);
          faults.push({
            kind: 'cycle',
            taskIds: cycle,
            detail: `These tasks depend on each other in a loop and none of them could ever start: ${cycle.map(name).join(' → ')}.`,
          });
        }
        continue;
      }
      state.set(id, 'open');
      for (const dep of byId.get(id)?.dependsOn ?? []) {
        if (dep !== id && byId.has(dep)) stack.push({ id: dep, path: [...path, id] });
      }
      state.set(id, 'done');
    }
  }
  return faults;
}

/** True when every dependency has settled, so this task may run. */
export function taskIsReady(
  task: { id: string; status: string; dependsOn?: string[] },
  all: Array<{ id: string; status: string }>,
  settled: (t: { id: string; status: string }) => boolean,
): boolean {
  if (task.status !== 'todo') return false;
  return (task.dependsOn ?? []).every(d => {
    const dep = all.find(x => x.id === d);
    // A dependency that is not in the plan cannot settle; validation reports it.
    return dep ? settled(dep) : true;
  });
}

/* ── v6.4.3 (§28) — VERIFICATION FEEDS THE OUTCOME ───────────────────────────
   "The model said it was done" is not verification. A check is deterministic:
   a package script exits zero, or an expected artifact exists. Its result is
   what sets `verifier` on the ExecutionOutcome — the field Lessons Learned reads
   for verification rate, which until now was always Unknown because nothing
   produced it.

   A failed check marks the task for repair/review. It does NOT trigger
   replanning: open-ended autonomous recovery is explicitly out of scope here. */
/** Package scripts a plan may name. Mirrors the runner's own allowlist; the
 *  runner re-checks, so this is a fast refusal rather than the boundary. */
const PLAN_RUNNABLE_SCRIPTS = new Set([
  'typecheck', 'build', 'lint', 'test', 'test:v631', 'test:v64', 'test:v642', 'test:v643', 'test:v6431', 'test:regression',
]);

/**
 * Read a plan's `verify` field into checks the runner can execute.
 *
 * Anything unrecognised is DROPPED rather than approximated: a check LocAI
 * cannot actually run must not become a verification claim.
 */
export function parsePlanChecks(raw: unknown, ctx?: { active?: string; task?: string; corrections?: string[] }): TaskCheck[] {
  /* v6.6.1 — the planning prompt shows `verify` as ONE object; the parser used
     to accept only arrays, so every Lead-declared check was silently dropped. */
  const list = Array.isArray(raw) ? raw : raw && typeof raw === 'object' ? [raw] : [];
  const out: TaskCheck[] = [];
  for (const entry of list.slice(0, 4)) {
    if (!entry || typeof entry !== 'object') continue;
    const e = entry as Record<string, unknown>;
    const script = typeof e.script === 'string' ? e.script.trim() : '';
    const path = typeof e.artifact === 'string' ? e.artifact.trim() : (typeof e.path === 'string' ? e.path.trim() : '');
    const projectFile = typeof e.projectFile === 'string' ? e.projectFile.trim() : '';
    const contains = typeof e.contains === 'string' ? e.contains : undefined;
    const regex = typeof e.regex === 'string' ? e.regex : undefined;
    const notRegex = typeof e.notRegex === 'string' ? e.notRegex : undefined;
    const countRegex = typeof e.countRegex === 'string' ? e.countRegex : undefined;
    const count = typeof e.count === 'number' && Number.isInteger(e.count) ? e.count : undefined;
    if (e.interactiveWeb === true || e.kind === 'interactive-web') {
      /* v6.6.6.9 WS-A — a plan may request only the GENERIC contract. Any
         model-proposed benchmark is stripped and recorded; LocAI attaches the
         active benchmark's own validators from the canonical adapter. */
      if (e.benchmark !== undefined && ctx) ctx.corrections?.push(`“${ctx.task ?? 'task'}”: removed model-proposed benchmark verifier "${String(e.benchmark).slice(0, 40)}" — benchmark checks come only from this job's benchmark (${ctx.active ?? 'none'}).`);
      out.push({ kind: 'interactive-web', entry: typeof e.entry === 'string' ? e.entry : 'index.html' });
    } else if (script && PLAN_RUNNABLE_SCRIPTS.has(script)) out.push({ kind: 'script', script });
    else if (projectFile && !projectFile.includes('..')) out.push({ kind: 'project-file', path: projectFile, contains, regex, notRegex, countRegex, count });
    else if (path && !path.includes('..')) out.push({ kind: 'artifact', path, contains, regex, notRegex, countRegex, count });
  }
  return out;
}

/** The durable output target is the only file authority execution, checks and Review may use. */
export type HubOutputAuthority = 'job' | 'project' | 'code';
export function outputAuthorityFor(job: Pick<HubJob, 'codeJob' | 'settings'>): HubOutputAuthority {
  if (job.codeJob || job.settings.output === 'repo') return 'code';
  return job.settings.output === 'project' ? 'project' : 'job';
}

/**
 * Lead JSON has two historical spellings for file checks. Normalize those
 * spellings as the plan enters durable state; after that a Project switch or
 * Output edit is detectable as stale hidden verification metadata.
 */
export function alignChecksToOutputAuthority(job: Pick<HubJob, 'codeJob' | 'settings'>, checks: TaskCheck[]): TaskCheck[] {
  const authority = outputAuthorityFor(job);
  return checks.map(check => {
    if (check.kind !== 'artifact' && check.kind !== 'project-file') return check;
    return { ...check, kind: authority === 'project' ? 'project-file' as const : 'artifact' as const };
  });
}

export function verificationAuthorityProblems(job: Pick<HubJob, 'codeJob' | 'settings' | 'tasks'>): string[] {
  const authority = outputAuthorityFor(job);
  const problems: string[] = [];
  for (const task of job.tasks) for (const check of task.checks ?? []) {
    if (check.kind === 'project-file' && authority !== 'project') {
      problems.push(`“${task.title}” verifies ${check.path} in Project files, but this job outputs to the ${authority === 'code' ? 'contained code workspace' : 'job workspace'}. Re-save or regenerate the plan.`);
    } else if (check.kind === 'artifact' && authority === 'project') {
      problems.push(`“${task.title}” verifies ${check.path} in a workspace, but this job outputs to Project files. Re-save or regenerate the plan.`);
    }
  }
  return [...new Set(problems)];
}

export type TaskCheck =
  | { kind:'acceptance' }
  | { kind: 'script'; script: string }
  | { kind: 'artifact'; path: string; contains?: string; regex?: string; notRegex?: string; countRegex?: string; count?: number }
  | { kind: 'project-file'; path: string; contains?: string; regex?: string; notRegex?: string; countRegex?: string; count?: number }
  | { kind: 'interactive-web'; entry?: string; /** host-attached by the ACTIVE benchmark adapter only */ benchmark?: string }
  /** v6.6.3 — the contained code job's approved verification profile. */
  | { kind: 'code-profile' }
  /** v6.6.6.6 Gate A2 — a listen-only specialist's reply must carry substantive evidence. */
  | { kind: 'specialist-evidence'; specialist: 'audio-transcription' };

function checkTextContract(check: Exclude<TaskCheck, { kind:'acceptance' } | { kind: 'script' } | { kind: 'interactive-web' } | { kind: 'code-profile' } | { kind: 'specialist-evidence' }>, text: string): { passed: boolean; detail: string } | null {
  if (check.contains !== undefined) return { passed: text.includes(check.contains), detail: `contains exact text ${JSON.stringify(check.contains)}` };
  try {
    if (check.regex !== undefined) return { passed: new RegExp(check.regex, 'm').test(text), detail: `matches /${check.regex}/` };
    if (check.notRegex !== undefined) return { passed: !new RegExp(check.notRegex, 'm').test(text), detail: `does not match /${check.notRegex}/` };
    if (check.countRegex !== undefined && check.count !== undefined) {
      const found = [...text.matchAll(new RegExp(check.countRegex, 'gm'))].length;
      return { passed: found === check.count, detail: `matches /${check.countRegex}/ ${found} time${found === 1 ? '' : 's'}; expected ${check.count}` };
    }
  } catch { return { passed: false, detail: 'has an invalid expected regular expression' }; }
  return null;
}

export interface CheckResult {
  kind: TaskCheck['kind'];
  passed: boolean;
  detail: string;
  target?: string;
  authority?: HubOutputAuthority;
  /** Operational inability is not evidence that the worker's output is bad. */
  inconclusive?: 'cancelled' | 'timeout' | 'unavailable';
  /** v6.8.3.1 C-02 — explicit evidence category from a producer that knows it (e.g. INVALID criterion). Optional:
   *  records written before v6.8.3.1 are categorized by verificationEvidence.checkEvidence without mutation. */
  evidence?: import('./verificationEvidence').VerificationEvidence;
  evidenceReason?: string;
  ms?: number;
  exitCode?: number | null;
}

/** Read an output through the same durable authority used by worker execution. */
export async function readJobOutputFile(job: HubJob, path: string): Promise<{ ok: boolean; content: string; file?: ExecutionFile; authority: HubOutputAuthority; error?: string }> {
  const authority = outputAuthorityFor(job);
  if (authority === 'code') {
    const read = await readWorkspaceFile(job.id, path);
    return { ok: read.ok, content: read.ok ? read.content : '', authority, ...(!read.ok ? { error: read.error } : {}) };
  }
  if (authority === 'project') {
    const file = projectFor(job)?.files.find(f => f.name === path);
    return file
      ? { ok: true, content: file.text ?? '', file, authority }
      : { ok: false, content: '', authority, error: `${path} was not produced in Project files` };
  }
  const file = (await listJobFiles(job.id)).find(f => f.name === path);
  return file
    ? { ok: true, content: file.text, file, authority }
    : { ok: false, content: '', authority, error: `${path} was not produced in the job workspace` };
}

/** Map a set of check results onto the outcome's verifier field. */
export function verifierVerdict(results: CheckResult[]): 'passed' | 'failed' | 'skipped' {
  if (!results.length) return 'skipped';
  /* v6.8.7.5 Gate 0 (F2) — one rule: a real failure wins over an inconclusive check beside it. Before this, any
     inconclusive result turned a real failed check into "succeeded, unverified". */
  if (results.some(r => !r.passed && !r.inconclusive)) return 'failed';
  if (results.some(r => r.inconclusive)) return 'skipped';
  return 'passed';
}

/** Pure mapping used by production settlement and deterministic fixtures. */
export function verificationOutcome(results: CheckResult[]): {
  status: 'succeeded' | 'failed' | 'abandoned';
  verifier: 'passed' | 'failed' | 'skipped';
  failureClass?: string;
} {
  const verifier = verifierVerdict(results);
  if (verifier === 'passed') return { status: 'succeeded', verifier };
  if (verifier === 'failed') return { status: 'failed', verifier, failureClass: 'verification' };
  /* v6.8.2.1 Lane B §artifact_produced_vs_verified — an INCONCLUSIVE verifier (e.g. an evaluator truncated at MAX_TOKENS)
     says nothing against the artifact: execution SUCCEEDED and the verifier is `skipped` (unverified). It is never promoted
     to PASS, and never recorded as abandoned/failed execution. A real FAIL above stays a failure. */
  return {
    status: 'succeeded', verifier,
    failureClass: `verification-${results.find(r => r.inconclusive)?.inconclusive ?? 'unavailable'}`,
  };
}

/* ── v6.8.2.1 Lane B — ONE OWNER-FACING DELIVERY STATE ────────────────────────────────────────────────
   Execution → Verification → Review → Owner decision → Complete. Produced bytes are never painted as failure; unresolved
   verification is never painted as success. Every Hub surface (CTA, chips, closeout) reads this one projection. */
export type DeliveryState = 'no-output' | 'produced' | 'verification-passed' | 'verification-needs-attention' | 'awaiting-acceptance' | 'accepted' | 'complete' | 'failed-blocked';
export const DELIVERY_LABEL: Record<DeliveryState, string> = {
  'no-output': 'No output yet', produced: 'Output produced · ready to inspect', 'verification-passed': 'Verification passed',
  'verification-needs-attention': 'Output produced · verification needs attention', 'awaiting-acceptance': 'Awaiting owner acceptance',
  accepted: 'Complete · accepted', complete: 'Complete', 'failed-blocked': 'Failed / blocked',
};
export function taskDeliveryState(task: Pick<HubTask, 'status' | 'verification' | 'producedFiles' | 'producedArtifactIds' | 'finalOutcome'>): DeliveryState {
  const produced = !!(task.producedFiles?.length || task.producedArtifactIds?.length);
  if (task.status === 'done') return task.finalOutcome === 'accepted' ? 'accepted' : 'complete';
  if (!produced) return task.status === 'blocked' ? 'failed-blocked' : 'no-output';
  if (task.status === 'review') return task.verification === 'passed' ? 'awaiting-acceptance' : task.verification === 'failed' || task.verification === 'skipped' ? 'verification-needs-attention' : 'produced';
  return 'produced';
}
export type ReviewAction = { kind: 'accept' | 'review-verification' | 'inspect'; taskId: string; label: string; title: string; paid: false };
/** The primary action while work sits in Review: the ACTUAL next step, never a paid Plan. */
export function reviewNextAction(job: Pick<HubJob, 'tasks'>): ReviewAction | null {
  const t = job.tasks.find(x => x.status === 'review');
  if (!t) return null;
  const st = taskDeliveryState(t);
  if (st === 'awaiting-acceptance') return { kind: 'accept', taskId: t.id, label: '✓ Accept output', title: 'Required checks passed. Accepting settles this task; no model is called.', paid: false };
  if (st === 'verification-needs-attention') return { kind: 'review-verification', taskId: t.id, label: 'Review verification', title: 'The output exists. Inspect it and the failed or inconclusive check, then accept, verify again at $0, or direct a fix.', paid: false };
  return { kind: 'inspect', taskId: t.id, label: 'Inspect result', title: 'Open the produced output. No model is called.', paid: false };
}

/** v6.8.2.1 §no_paid_retries_for_persisted_output — jobs currently running a $0 re-verification. */
const zeroCostVerification = new Set<string>();
/** Re-verify SAVED output with deterministic checks only: host-script acceptance, scripts, file checks. Criteria that need
 *  a model reviewer — and any artifact runtime model call — are reported as "needs a paid reviewer turn", never dispatched.
 *  The producing worker is never re-run. */
/** v6.8.7.5 Gate 5 — check_my_work: the task's checks, free (no reviewer, no live model) and unrecorded, against the workspace now. */
const selfCheckRuns = new Set<string>();
export async function selfCheckTask(jobId: string, taskId: string, signal?: AbortSignal): Promise<CheckResult[]> {
  const already = zeroCostVerification.has(jobId);
  zeroCostVerification.add(jobId); selfCheckRuns.add(jobId);
  try { return await runTaskChecks(jobId, taskId, signal); }
  finally { selfCheckRuns.delete(jobId); if (!already) zeroCostVerification.delete(jobId); }
}
/** v6.8.7.5 Gate 6a — "Run the checks again" (hubRecheck.ts): the saved output's checks, paid (reviewer and live calls allowed). */
export async function recheckSavedOutput(deps: HubEngineDeps, jobId: string, taskId: string, signal?: AbortSignal): Promise<boolean> {
  acceptanceEngines.set(jobId, deps);
  return verifyAndSettleTask(jobId, taskId, { signal, emitOutcome: false });
}
export async function verifySavedOutput(jobId: string, taskId: string, signal?: AbortSignal): Promise<boolean> {
  zeroCostVerification.add(jobId);
  try { return await verifyAndSettleTask(jobId, taskId, { signal, emitOutcome: false }); }
  finally { zeroCostVerification.delete(jobId); }
}

/** v6.8.2.1 §verifier_truncation_classification — the owner's SPECIFIC judgment on one inconclusive required criterion for
 *  the current artifact revision. Recorded as owner evidence (status stays BLOCKED/NOT EXERCISED); refused for a real FAIL,
 *  for a PASS, and for criteria the producer's code-change profile hard-gates. */
export function recordOwnerCriterionJudgment(jobId: string, criterionId: string, note = ''): { ok: boolean; reason?: string } {
  const job = jobs.find(j => j.id === jobId);
  const latest = [...(job?.acceptanceEvidence ?? [])].reverse().find(r => r.criterionId === criterionId);
  if (!job || !latest) return { ok: false, reason: 'No evidence exists for this criterion.' };
  if (latest.status === 'FAIL') return { ok: false, reason: `${criterionId} FAILED. A real failure is repaired or revised, not judged away.` };
  if (latest.status === 'PASS') return { ok: false, reason: `${criterionId} already passed.` };
  if (job.codeJob && job.tasks.some(t => isCodeChangeProducer(job, t))) return { ok: false, reason: 'A code change\'s required profile cannot be overridden.' };
  const judged = { ...latest, at: Date.now(), ownerJudgment: { decision: 'accept-unverified' as const, at: Date.now(), note: note.trim() || 'Owner judged the produced output acceptable without an automated verdict for this criterion.' } };
  patchJob(jobId, j => ({ acceptanceEvidence: [...(j.acceptanceEvidence ?? []), judged] }));
  logJob(jobId, { kind: 'info', text: `Owner judgment recorded for ${criterionId}: accepted UNVERIFIED (${latest.status}). Not a PASS.` });
  return { ok: true };
}

/**
 * Run the checks a task DECLARED, through the safe workspace runner.
 *
 * §28's production linkage, deliberately minimal:
 *   · a task with no `checks` runs nothing and claims nothing;
 *   · a script check goes through `runWorkspaceScript`, so the allowlist, the
 *     daemon refusal, the timeout and the process-tree kill all apply — this
 *     path cannot execute arbitrary text;
 *   · an artifact check asks whether the file exists inside the workspace, so
 *     realpath containment applies to it too.
 *
 * There is no autonomous verifier, no replanning and no general check system: a
 * failed check marks the task for review and stops.
 */
export async function runTaskChecks(jobId: string, taskId: string, signal?: AbortSignal): Promise<CheckResult[]> {
  const job = jobs.find(j => j.id === jobId);
  const task = job?.tasks.find(t => t.id === taskId);
  if (!job || !task || !effectiveChecks(job, task).length) return [];
  const results: CheckResult[] = [];
  for (const check of effectiveChecks(job, task)) {
    if(check.kind==='acceptance'){
      const contract=job.acceptanceContract;
      if(!contract?.approvedAt){results.push({kind:'acceptance',passed:false,target:'Approved success criteria',detail:'Success criteria were not frozen at approval.',inconclusive:'unavailable'});continue;}
      let source:Awaited<ReturnType<typeof containedAcceptanceSnapshot>>|undefined,sourceBlocker:string|undefined;
      // v6.8.8.4 Gate C (C5): a repository job's acceptance reads its change (the diff), never the whole copy.
      const acceptanceSource=async()=>{if(!job.build)return containedAcceptanceSnapshot(jobId,signal);const d=await snapshotDiff(jobId);return {files:[] as Awaited<ReturnType<typeof containedAcceptanceSnapshot>>['files'],changes:d.files,diffText:d.diffText,fingerprint:d.hash} as unknown as Awaited<ReturnType<typeof containedAcceptanceSnapshot>>;};
      if(job.codeJob)try{source=await acceptanceSource();}catch(error){sourceBlocker=safeDiagnostic(error,800);}
      /* v6.8.8.5 Gate A (A4): a repository job whose writer changed nothing has nothing to review: no paid checker turn. */
      if(job.build&&source&&!((source as {changes?:unknown[]}).changes?.length))sourceBlocker=noChangeLine(jobs.find(j=>j.id===jobId)?.tasks.find(t=>t.id===taskId)?.result??'');
      /* v6.8.8.5 Gate A (A4): nor when the candidate was not pushed (a refused push: no grant, a moved branch): nothing was
         checked on the CI Mac, so the checker is not paid to read a change the CI never saw. */
      else if(job.build&&isCiLaneJob(job)&&results.some(r=>r.kind==='script'&&r.target==='ci:push'&&!r.passed))sourceBlocker='The candidate was not pushed to the job branch, so the CI Mac checked nothing and the checker was not asked. Fix what stopped the push, then press Recheck.';
      const outputFiles=(job.codeJob?source?.files??[]:await outputFilesOf(jobId)).sort((a,b)=>a.name.localeCompare(b.name));
      const files=outputFiles.filter(f=>f.encoding!=='base64').map(f=>({name:f.name,text:f.text??''}));
      const artifactFingerprint=source?.fingerprint??await sha256Hex(JSON.stringify(await Promise.all(outputFiles.map(async f=>[f.name,await sha256Hex(fileBytes(f))]))))+(!files.length?await sha256Hex(job.codeJob?sourceBlocker??'Contained source unavailable':task.result??''):'');
      const engine=acceptanceEngines.get(jobId),state=new Map<string,unknown>();
      const live=productionRuntimeDeps({
        readArtifactFile:async(_id,_revision,path)=>files.find(f=>f.name===path)??null,
        readWorkspaceFile:async()=>null,
        state:async a=>{const k=`${a.artifactId}:${a.revision}`;if(a.capability==='state.read')return {ok:true,value:state.get(k)??null};state.set(k,(a.payload as {value?:unknown}).value);return {ok:true,value:true};},
        recordSpend:()=>{}, // The actual Hub broker/sender owns money and receipts.
      });
      /* v6.8.7.5 Gate 5 (5.2, C2) — the host used to allow only the crew's own models, so a result that calls another model
         could never be proven. Models you approved at Go ("Proving this live will call …, at most $0.25") that Squad can
         select join the allowed list, under that limit. Anything else is refused and reads "not proven", never a pass. */
      const allowance=liveAllowance(job),liveSeats=allowance.allowed.map(liveProofSeat);
      live.policy=()=>({...DEFAULT_HOST_POLICY,models:[...job.roles.filter(r=>r.resource!=='ollama').map(r=>r.model),...liveSeats.map(r=>r.model)],tools:[]});
      live.providerOf=model=>{const seat=job.roles.find(r=>r.model===model)??liveSeats.find(r=>r.model===model);return seat?registryKeyFor(seat.provider):undefined;};
      live.requestPermission=async p=>{
        if(p.capability!=='model.invoke'||!job.consentAt)return {decision:'deny'};
        if(job.roles.find(r=>`${registryKeyFor(r.provider)}/${r.model}`===p.target))return {decision:'session'};
        return liveSeats.some(r=>`${registryKeyFor(r.provider)}/${r.model}`===p.target)?{decision:'session',maxSpendUsd:allowance.maxUsd}:{decision:'deny'};
      };
      live.invokeModel=async a=>{
        if(zeroCostVerification.has(jobId))throw Object.assign(new Error('Artifact model call not run during $0 verification of saved output.'),{requestSent:false});
        const role=job.roles.find(r=>r.model===a.model&&registryKeyFor(r.provider)===a.provider)??liveSeats.find(r=>r.model===a.model&&registryKeyFor(r.provider)===a.provider);
        if(!role||!engine)throw new Error('No approved connected Hub seat can execute this verification model request.');
        /* v6.7.9.1 §0B.6 — the production credential gate applies to Runtime II
           calls too: an unconfigured seat is refused before dispatch, typed. */
        const connection=engine.getConnections().find(c=>c.id===role.provider||c.id===registryKeyFor(role.provider)) as {connected?:boolean;credentialPresent?:boolean;configComplete?:boolean}|undefined;
        if(connection&&!(connection.connected??(connection.credentialPresent&&connection.configComplete!==false)))throw Object.assign(new Error(`${role.provider} credential is not configured for ${role.model}`),{requestSent:false,failureClass:'credential-required'});
        const current=jobs.find(j=>j.id===jobId)!;
        const response=await runHubWorkerTurn(engine,current,{...role,tools:{},canWrite:false},null,a.messages.filter(m=>m.role==='system').map(m=>m.content).join('\n'),a.messages.filter(m=>m.role!=='system').map(m=>m.content).join('\n'),signal?AbortSignal.any([signal,a.signal]):a.signal,'review',{sourceBlind:true,maxOutputTokens:a.maxOutputTokens,extraBudget:a.budget,economicTask:task});
        return {text:response.text,usd:response.usd};
      };
      /* Gate T: who read the change for this verdict, and how much of the diff they were sent. */
      let reviewReader:{provider:string;model:string;contentChars:number;diffChars?:number;diffSentChars?:number}|undefined;
      let evidence=await verifyArtifactAcceptance({contract,files,entry:effectiveChecks(job,task).find((c):c is Extract<TaskCheck,{kind:'interactive-web'}>=>c.kind==='interactive-web')?.entry??'index.html',artifactFingerprint,contractFingerprint:await sha256Hex(JSON.stringify(contract)),previousResults:job.acceptanceEvidence,deps:live,signal,blocked:sourceBlocker,live:{unavailable:allowance.unavailable,declined:allowance.declined},
        /* v6.8.7.5 Gate 6a — every reviewer criterion for this revision in ONE turn, verdicts first (hubReviewer.ts). */
        reviewBatch:async criteria=>{
          const all=(detail:(id:string)=>string)=>new Map(criteria.map(c=>[c.id,{status:'BLOCKED' as const,detail:detail(c.id)}]));
          if(zeroCostVerification.has(jobId))return all(id=>`${id}: needs a paid reviewer turn — not run during $0 verification of saved output.`);
          /* v6.8.8.4 Gate C (C5): on a repository job the checker reads the diff as a read-only seat on a DIFFERENT provider
             from the writer, so the same model never grades its own change. */
          const role=job.build?diffReviewer(job.roles,writerThatRan(task,job.roles))   // v6.8.8.4 Gate D: one place; Gate G (G4): against the writer that ran
            :job.roles.find(r=>r.kind==='lead')??job.roles.find(r=>r.id!==task.roleId&&r.resource!=='ollama')??job.roles.find(r=>r.id===task.roleId);
          if(job.build&&!role)return all(()=>'The checker must be a seat on a different provider from the writer. Add one to the crew, then recheck.');
          if(!engine||!role)return all(()=>'Approved criterion reviewer is unavailable.');
          /* v6.8.8.4 session 5 (G2): on the CI lane the checker is told what ran on the CI Mac for this commit, check by check
             (passed, failed, not run, not applicable, or evidence missing), so it never reads a green workflow as "all checked". */
          const content=checkerContentFor(jobs.find(j=>j.id===jobId)??job,task,files,source);
          if(content.length>128000)return all(()=>'Criterion review exceeds the bounded content envelope; revise/decompose the approved review.');
          reviewReader={provider:role.provider,model:role.model,contentChars:content.length,...(source?.diffText!=null?{diffChars:(jobs.find(j=>j.id===jobId)??job).codeJob?.change?.diffText?.length??source.diffText.length,diffSentChars:source.diffText.length}:{})};
          return reviewCriteria({goal:contract.goal,criteria,content,run:async(system,user,maxOutputTokens)=>(await runHubWorkerTurn(engine,jobs.find(j=>j.id===jobId)!,{...role,tools:{},canWrite:false},null,system,user,signal??new AbortController().signal,'review',{sourceBlind:true,maxOutputTokens,economicTask:task})).text});
        }});
      if(source){
        try{if((await acceptanceSource()).fingerprint!==artifactFingerprint)throw new Error('Contained source changed during acceptance; recheck the final revision');}
        catch(error){evidence=evidence.map(r=>({...r,status:'BLOCKED',detail:safeDiagnostic(error,800),at:Date.now()}));}
        evidence=evidence.map(r=>({...r,sourceEvidence:source.sourceEvidence,boundary:r.boundary.includes('contained fixed-copy source and diff')?r.boundary:r.boundary+' · contained fixed-copy source and diff'}));
      }
      signal?.throwIfAborted();const owner=controllers.get(jobId);if(owner)await assertJobLease(owner.lease);
      /* v6.8.8.5 session 4 (Gate T). Cause (Ty's Neon job, 12-03): the revisions a verdict was given for were read from the
         interactive artifacts only, so a code change was never among them: all 14 of the job's verdicts carried `[]`, and
         readiness, Accept and the export said "NOT EXERCISED" for a change the checker had passed. The review records
         include the code change (its revision and diff fingerprint), so the judged revision is the accepted revision. */
      const artifactRevisions=jobReviewRecords(jobs.find(j=>j.id===jobId)!).map(r=>({id:r.id,revision:r.revision,contentHash:r.contentHash}));
      if(!selfCheckRuns.has(jobId))patchJob(jobId,j=>({acceptanceEvidence:[...(j.acceptanceEvidence??[]),...evidence.filter(r=>!(j.acceptanceEvidence??[]).some(old=>old.at===r.at&&old.criterionId===r.criterionId&&old.artifactFingerprint===r.artifactFingerprint&&old.contractFingerprint===r.contractFingerprint)).map(r=>({...r,artifactRevisions,...(reviewReader?{reader:reviewReader}:{})}))]}));
      results.push(...evidence.map(r=>({kind:'acceptance' as const,target:r.criterionId,passed:r.status==='PASS'||!contract.criteria.find(c=>c.id===r.criterionId)?.required,detail:`${r.criterionId} ${r.status}: ${r.detail}`,...(['BLOCKED','NOT EXERCISED','INVALID','UNVERIFIED'].includes(r.status)?{inconclusive:'unavailable' as const}:{})})));
      continue;
    }
    if (check.kind === 'code-profile' && isCiLaneJob(job)) {
      /* v6.8.8.4 Gate C (C4): a CI-lane job is never checked on this Mac. Its candidate is pushed to its branch as a
         work-in-progress checkpoint and Ty's sandbox CI run for that exact commit is the check (hubCiLane.ts). */
      /* v6.8.8.5 Gate A (A4): the candidate is read back before any push. A writer that changed nothing is said as that,
         quoting its last message, and nothing is pushed or checked (no "could not be pushed … Remote issue changed"). */
      const before = await snapshotDiff(jobId);
      if (!before.files.length) {
        const last = jobs.find(j => j.id === jobId)?.tasks.find(t => t.id === taskId)?.result ?? '';
        results.push({ kind: 'script', passed: false, target: CI_NO_CHANGE, detail: noChangeLine(last), inconclusive: 'unavailable' });
        logJob(jobId, { kind: 'info', taskId, text: noChangeLine(last) });
        continue;
      }
      /* Gate 0.4: while the CI Mac runs, the job reads as waiting on it, with the run; the writer's attempt is not "live". */
      const since = Date.now();
      const ci = await ciVerifyCodeChange(jobId, `ci-${String(taskId).replace(/[^A-Za-z0-9._-]+/g, '-').replace(/^[^A-Za-z0-9]+/, '').slice(0, 40) || 'gate'}-a${task.attempts ?? 1}`, signal, { waitMs: jobLimits(job).ciWaitMinutes * 60_000,
        onWait: w => { activeAttempts.delete(attemptIdFor(jobId, taskId)); ciWaits.set(jobId, { jobId, taskId, sha: w.sha, since, until: w.until, ...(w.run.runId ? { runId: w.run.runId } : {}), ...(w.run.url ? { url: w.run.url } : {}), runState: w.run.state }); notifyActiveAttempts(); } })
        .finally(() => { if (ciWaits.get(jobId)?.taskId === taskId) { ciWaits.delete(jobId); notifyActiveAttempts(); } });
      const diff = await snapshotDiff(jobId);
      results.push({ kind: 'script', passed: ci.passed, target: ci.target, detail: ci.detail, ...(ci.inconclusive ? { inconclusive: ci.inconclusive } : {}) });
      /* v6.8.8.5 session 2 (Gate R, R1): what failed on the CI Mac, in CI's words, is kept on the change for the repair turn
         (cleared on a run that did not fail a check). */
      const failures = ci.run ? ciFailures(ci.run) : null;
      updateCodeChange(jobId, c => ({ files: diff.files, totals: diff.totals, diffText: diff.diffText, ...(c.diffHash && c.diffHash !== diff.hash ? { revision: c.revision + 1 } : {}), diffHash: diff.hash, ...(ci.run && ci.run.state !== 'running' && ci.run.state !== 'none' ? { ciFailures: failures } : {}) }));
      if (ci.run) recordCiRun(jobId, ci.run);
      continue;
    }
    if (check.kind === 'code-profile' && isRemoteLaneJob(job)) {
      /* v6.8.4.3 D1 — never verify a remote-verified job locally; read its newest remote receipt. */
      const status = await healRemoteStatus(jobId);
      const last = status.checkpoints?.at(-1);
      const diff = await snapshotDiff(jobId);
      if (!last) results.push({ kind: 'script', passed: false, target: 'remote-verification', detail: 'No remote checkpoint has been received for this job yet.', inconclusive: 'unavailable' as const });
      else {const ready=last.passed&&!last.wip&&last.candidateFingerprint===status.currentCandidateFingerprint&&last.publication?.state==='pushed'&&!!last.publication.sha;results.push({kind:'script',passed:!!ready,target:`remote:${last.gate}`,detail:`Remote gate ${last.gate}: verification ${last.passed?'verified':'failed'}; publication ${last.publication?.state??'not confirmed'}${last.publication?.sha?` at ${last.publication.sha}`:''}${last.wip?' / WIP INCOMPLETE':''}. Remote environment evidence, not qualification.`,...(!ready?{inconclusive:'unavailable' as const}:{})});}
      updateCodeChange(jobId, c => ({ files: diff.files, totals: diff.totals, diffText: diff.diffText, ...(c.diffHash && c.diffHash !== diff.hash ? { revision: c.revision + 1 } : {}), diffHash: diff.hash }));
      continue;
    }
    if (check.kind === 'code-profile') {
      const rec = job.codeJob?.change;
      const v = await verifyCodeChange(jobId, rec?.failingScripts ?? [], signal);
      const diff = await snapshotDiff(jobId);
      for (const r of v.results) results.push({ kind: 'script', passed: r.passed, target: r.target, detail: r.detail, ...(r.inconclusive ? { inconclusive: 'unavailable' as const } : {}) });
      updateCodeChange(jobId, c => ({
        checks: v.checks, failingScripts: v.failing, files: diff.files, totals: diff.totals, diffText: diff.diffText,
        ...(c.diffHash && c.diffHash !== diff.hash ? { revision: c.revision + 1 } : {}), diffHash: diff.hash,
      }));
      if (v.passed) {
        const cand = await buildCandidateZip(jobId, job.codeJob?.targetVersion);
        if (cand) {
          updateCodeChange(jobId, () => ({ candidate: cand }));
          logJob(jobId, { kind: 'info', taskId, text: `Candidate ZIP ${cand.name} built from the verified copy (${cand.entries ?? '?'} files). The original repository is unchanged.` });
        }
      }
      continue;
    }
    if (check.kind === 'script' && isRemoteLaneJob(job)) {
      results.push({ kind: 'script', passed: false, target: check.script, detail: 'Local script execution is refused for a remote-verified job; its checks run in the provider-hosted gate.', inconclusive: 'unavailable' as const });
      continue;
    }
    if (check.kind === 'script') {
      const run = await runWorkspaceScript(jobId, check.script, signal);
      const inconclusive = run.cancelled ? 'cancelled' : run.timedOut ? 'timeout' : run.error ? 'unavailable' : undefined;
      results.push({
        kind: 'script',
        passed: run.ok === true && run.exitCode === 0,
        target: check.script,
        ...(inconclusive ? { inconclusive } : {}),
        ms: run.ms,
        exitCode: run.exitCode ?? null,
        detail: run.error
          ? `${check.script}: ${run.error}`
          : run.timedOut
            ? `${check.script} timed out`
            : `${check.script} exited ${run.exitCode}`,
      });
    } else if (check.kind === 'specialist-evidence') {
      /* v6.6.6.6 Gate A2 — non-empty text is not success. */
      const v = audioSpecialistEvidence(task.result);
      results.push({ kind: 'specialist-evidence', passed: v.substantive, target: 'specialist reply', detail: v.detail });
    } else if (check.kind === 'interactive-web') {
      /* v6.6.1 — check the ASSEMBLED artifact (lineage + entry + referenced
         assets), not only the files this one task touched. Checking app.js
         alone reported the upstream styles.css as a broken reference. */
      const project = projectFor(job);
      const entry = check.entry ?? 'index.html';
      let names: string[];
      let files: Array<{ name: string; text: string }>;
      if (outputAuthorityFor(job) === 'job' && !job.codeJob) {
        /* v6.6.6.4 Gate N — a Standalone site is checked from the job workspace. */
        const { listJobFiles } = await import('./jobFiles');
        const available = (await listJobFiles(job.id)).filter(f => f.role !== 'input').map(f => ({ ...f }));
        names = standaloneArtifactFileNames(job, task.id, entry, available);
        files = names.map(n => available.find(f => f.name === n)!).filter(Boolean);
      } else {
        names = artifactInputFiles(job, task.id, entry);
        files = names.map(name => project?.files.find(f => f.name === name)).filter((f): f is NonNullable<typeof f> => !!f).map(f => ({ ...f, text: f.text ?? '' }));
      }
      const web = checkInteractiveWeb({ files, manifest: defaultManifest(task.title, names.length ? names : [entry], entry) });
      /* v6.6.6.9 WS-A — defense in depth: a benchmark validator runs only for the
         job's active benchmark; a mismatched one is REFUSED, never executed. */
      const active = activeBenchmarkId(job);
      const bench = !check.benchmark ? []
        : check.benchmark !== active ? [{ kind: 'interactive-web' as const, passed: false, target: 'benchmark validator', detail: `Refused to run the "${check.benchmark}" benchmark validator: this job's benchmark is ${active ?? 'none'}. Return to Plan to replan with the generic contract.` }]
          : benchmarkAdapter(job)?.verifyInteractive?.(files) ?? [];
      results.push(...web, ...bench);
      /* v6.6.6.8 AR2 (addendum §3) — a Runtime II artifact is booted through the
         REAL bridge on the deterministic stub host (no prompt, no spend). */
      /* reissue A2 — the ACTIVE benchmark's required capabilities are enforced even
         when the manifest is missing or malformed (fail closed). */
      const need = benchmarkRuntimeRequirement(benchmarkForJob(job));
      if (files.length) {
        emitHubEvent(job.id, 'runtime.verify-started', { taskId: task.id, reason: `hidden verification · deterministic stub host · no owner session · required: ${need.capabilities.join(',') || 'as declared'}` });
        const rt = await verifyRuntimeBridge(files, entry, 8000, need);
        emitHubEvent(job.id, 'runtime.verify-finished', { taskId: task.id, reason: `hidden verification · runner ${rt.runner ?? 'unknown'} · self-test ${rt.selfTest ?? 'n/a'} · ${rt.passed ? 'passed' : rt.detail.slice(0, 420)}` });
        if (rt.applies) {
          results.push({ kind: 'interactive-web', passed: rt.passed, target: 'runtime bridge', detail: rt.detail, ...(rt.inconclusive ? { inconclusive: 'unavailable' as const } : {}) });
          // v6.7 §15.5 — keep the STRUCTURED, scrubbed evidence on the task so diagnostics and repair can show exactly what happened.
          const summary = runtimeEvidenceSummary(rt);
          if (summary && !selfCheckRuns.has(job.id)) patchJob(job.id, j => ({ tasks: j.tasks.map(t => t.id === task.id ? { ...t, runtimeEvidence: summary } : t) }));
        }
      }
    } else if (check.kind === 'artifact' || check.kind === 'project-file') {
      const resolved = await readJobOutputFile(job, check.path);
      const expectation = expectationOf(task);
      const owed = expectation?.kind === 'file' && expectation.path === check.path ? expectation : null;
      const shape = resolved.ok && owed?.shape ? validateArtifactShape(owed.shape, resolved.content) : null;
      /* Authority is part of the obligation: the file must exist WHERE it was
         owed. A later Output change cannot let a same-named file elsewhere count. */
      const wrongAuthority = !!owed?.authority && resolved.authority !== owed.authority;
      /* v6.6.6.4 Gate I — the task that OWES a file must WRITE it. Existence
         alone (an upstream revision still sitting there) does not discharge
         this task's obligation: a correction pass that writes a side-file
         instead of the owed path would otherwise pass while its corrections
         were silently lost. */
      const didNotWrite = !!owed && resolved.ok && !wrongAuthority && !(task.producedFiles ?? []).includes(check.path);
      let lineage: Pick<ArtifactStatus, 'contentSha256' | 'previousSha256' | 'revision'> = {};
      /* v6.6.6.4 reissue — only a task that actually WROTE the owed file creates a new
         revision. A no-op/prose repair leaves the lineage exactly as it was. */
      if (owed && resolved.ok && !wrongAuthority && !didNotWrite) {
        if (resolved.file?.encoding === 'base64') await verifyExecutionOutputs([resolved.file]);
        const contentSha256 = await sha256Hex(resolved.file ? fileBytes(resolved.file) : resolved.content);
        const prior = (jobs.find(x => x.id === job.id)?.tasks ?? [])
          .filter(t => (t.id !== task.id || !!t.priorAttempts?.length) && expectationOf(t)?.path === check.path && t.artifactStatus?.contentSha256)
          /* v6.6.6.6 — a FRESH attempt (inputs changed) continues its own lineage:
             the file its superseded attempt wrote is the parent revision. */
          .map(t => t.artifactStatus!).sort((a, b) => b.at - a.at)[0];
        lineage = { contentSha256, previousSha256: prior?.contentSha256, revision: (prior?.revision ?? 0) + 1 };
      }
      if (owed) {
        const produced = (task.producedFiles ?? []).includes(check.path);
        const status: ArtifactStatus = {
          produced, pathExists: resolved.ok && !wrongAuthority, authority: resolved.authority,
          shapeValid: owed.shape ? (resolved.ok && !wrongAuthority ? shape!.passed : false) : undefined,
          detail: wrongAuthority ? `was owed in the ${owed.authority} output but this job now resolves files in ${resolved.authority}`
            : didNotWrite ? `was owed by this task, which did not write it${(task.producedFiles ?? []).length ? ` (it wrote ${(task.producedFiles ?? []).join(', ')} instead)` : ''}`
            : !resolved.ok ? 'does not exist' : shape ? shape.detail : 'exists',
          at: Date.now(), ...lineage,
        };
        patchJob(job.id, j => ({ tasks: j.tasks.map(t => t.id === task.id ? { ...t, artifactStatus: status } : t) }));
      }
      const contract = shape ?? (resolved.ok && (check.contains !== undefined || check.regex !== undefined || check.notRegex !== undefined || check.countRegex !== undefined)
        ? checkTextContract(check, resolved.content)
        : null);
      const label = resolved.authority === 'project' ? 'Project files' : resolved.authority === 'code' ? 'contained code workspace' : 'job workspace';
      results.push({
        kind: check.kind,
        authority: resolved.authority,
        passed: resolved.ok && !wrongAuthority && !didNotWrite && (contract?.passed ?? true),
        target: check.path,
        detail: wrongAuthority ? `${check.path} was owed in the ${owed!.authority} output, not ${label}` : didNotWrite ? `${check.path} was owed by this task, which did not write it` : !resolved.ok ? (resolved.error ?? `${check.path} was not produced in ${label}`) : contract ? `${check.path} ${contract.detail} in ${label}` : `${check.path} exists in ${label}`,
      });
    }
  }
  return results;
}

/**
 * Verify a task that declared checks, and record the outcome.
 *
 * Returns false when the task declared nothing — the caller then records an
 * ordinary completion, with no verification claim attached.
 */
export async function verifyAndSettleTask(
  jobId: string,
  taskId: string,
  options: { signal?: AbortSignal; emitOutcome?: boolean; finalize?: boolean } = {},
): Promise<boolean> {
  if (options.finalize) finalizeTaskArtifacts(jobId, taskId);
  const jobNow = jobs.find(j => j.id === jobId);
  const task = jobNow?.tasks.find(t => t.id === taskId);
  if (!jobNow || !task || !effectiveChecks(jobNow, task).length) return false;
  for (const id of [...new Set([...(task.producedArtifactIds ?? []), ...(task.verifiedArtifactIds ?? [])])]) {
    updateArtifactState(jobNow.projectId, id, { verification: task.repairOfTaskId ? 'rechecking' : 'checking' });
    emitHubEvent(jobId, 'artifact.checking', { taskId, artifactId: id });
  }
  const results = await runTaskChecks(jobId, taskId, options.signal);
  if (!results.length) return false;
  const job = jobs.find(j => j.id === jobId);
  const role = job?.roles.find(r => r.id === task.roleId);
    const grouped = jobs.find(j => j.id === jobId)?.tasks.find(t => t.id === taskId)?.producedArtifactIds ?? task.producedArtifactIds ?? [];
    /* Per-check registration is for plain file contracts only. An interactive
       producer's evidence belongs to its one lineage artifact (benchmark marker
       results are not files). */
    const plainContract = !effectiveChecks(jobNow, task).some(c => c.kind === 'interactive-web');
    const artifactIds = grouped.length || !plainContract ? grouped : results.flatMap(result => {
      if ((result.kind !== 'artifact' && result.kind !== 'project-file') || !result.passed || !result.target) return [];
      const artifact = registerJobArtifact({
        jobId, taskId, roleId: task.roleId, model: role?.model, provider: role?.provider,
        path: result.target,
        type: result.authority === 'project' ? 'Project file' : result.authority === 'job' ? 'job workspace output' : 'contained workspace output',
        location: result.authority === 'project' ? 'project' : 'workspace', verified: 'passed',
      });
    return artifact ? [artifact.id] : [];
  });
  emitVerifiedOutcome(jobId, taskId, results, artifactIds, options.emitOutcome !== false);
  return true;
}

/**
 * Record a verified task settlement.
 *
 * Separate from `emitTaskOutcome` on purpose: verification is a real event with
 * a real result, so it may set `verifier` — which a plain completion may not.
 */
export function emitVerifiedOutcome(
  jobId: string,
  taskId: string,
  results: CheckResult[],
  artifactIds: string[] = [],
  emitOutcome = true,
): void {
  const outcome = verificationOutcome(results);
  const verifier = outcome.verifier;
  patchJob(jobId, j => ({ tasks: j.tasks.map(t => t.id === taskId ? {
    ...t, verification: verifier, checkResults: results,
    finalOutcome: verifier === 'passed' ? 'verified' : verifier === 'failed' ? 'failed' : 'unreviewed',
    ...(artifactIds.length ? { verifiedArtifactIds: artifactIds } : {}),
  } : t) }));
  syncArtifactsFromTask(jobId, taskId, verifier);
  for (const id of artifactIds) emitHubEvent(jobId, verifier === 'passed' ? 'artifact.verified' : 'artifact.failed', { taskId, artifactId: id, reason: verifier });
  settleRepairLineage(jobId, taskId);
  if (emitOutcome) {
    emitTaskOutcome(jobId, taskId, outcome.status, {
      verifier,
      artifactIds,
      ...(outcome.failureClass ? { failureClass: outcome.failureClass } : {}),
    });
  }
  const failed = results.filter(r => !r.passed && !r.inconclusive);
  const inconclusive = results.filter(r => r.inconclusive);
  logJob(jobId, {
    kind: failed.length ? 'error' : 'info',
    taskId,
    text: inconclusive.length
      ? `Verification could not complete: ${inconclusive.map(f => f.detail).join('; ')}`
      : failed.length
      ? `Verification failed: ${failed.map(f => f.detail).join('; ')}`
      : `Verification passed: ${results.map(r => r.detail).join('; ')}`,
  });
  if (failed.length || inconclusive.length) {
    const issue = failed[0] ?? inconclusive[0];
    patchJob(jobId, j => ({ tasks: j.tasks.map(t => t.id === taskId ? { ...t, status: 'review', note: issue.detail } : t) }));
    if (jobs.find(j => j.id === jobId)?.status === 'stopped') requestAttention('hub', 'verifier', failed.length ? 'A task failed verification' : 'A task needs verification review');
  }
}

/* ── v6.4.3 (§29) — ARTIFACT REGISTRY PLUMBING ───────────────────────────────
   Extends the existing Project artifact concept so a Job can register what its
   workspace produced. References, never payloads — the same rule v6.4 set for
   Project artifacts, and the reason removing one never deletes the asset. */
export interface JobArtifactInput {
  jobId: string;
  taskId?: string;
  roleId?: string;
  model?: string;
  provider?: string;
  /** Workspace-relative path; the bytes stay where they are. */
  path: string;
  type: string;
  bytes?: number;
  hash?: string;
  verified?: 'passed' | 'failed' | 'skipped';
  location?: 'workspace' | 'project';
  executionRevision?: { artifactId: string; revision: number };
}

export function artifactOwnerForJob(job: HubJob): { kind: 'project'; project: ChatProject; artifacts: ProjectArtifact[] } | { kind: 'job'; job: HubJob; artifacts: ProjectArtifact[] } {
  const project = getProjects().find(p => p.id === job.projectId);
  return project
    ? { kind: 'project', project, artifacts: project.artifacts ?? [] }
    : { kind: 'job', job, artifacts: job.artifacts ?? [] };
}

export function registerJobArtifact(input: JobArtifactInput): ProjectArtifact | null {
  const job = jobs.find(j => j.id === input.jobId);
  if (!job) return null;
  const project = getProjects().find(p => p.id === job.projectId);
  const owner = artifactOwnerForJob(job);
  if (input.location === 'project' && !project) return null;
  const ref = input.location === 'project' && project ? `project-file:${project.id}/${input.path}` : `workspace:${input.jobId}/${input.path}`;
  const task = job.tasks.find(t => t.id === input.taskId);
  const existing = owner.artifacts.find(a => a.ref === ref && a.lineage?.jobId === job.id && a.lineage?.taskId === input.taskId && a.lineage?.attempt === task?.attempts);
  if (existing) return existing;
  const artifact: ProjectArtifact = {
    id: `art_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`,
    kind: 'hub-job',
    executionRevision: input.executionRevision,
    // The canonical reference: which job, and where inside its workspace.
    ref,
    title: input.path.split('/').pop() || input.path,
    createdAt: Date.now(),
    runId: input.jobId,
    lineage: { projectId: project?.id ?? '', jobId: job.id, taskId: input.taskId, roleId: task?.roleId??input.roleId,
      logicalRoleId:task?.roleId,executionRoleId:input.roleId,attemptId:task?peekLedger(job.id)?.tasks[task.id]?.lease.ownerAttemptId:undefined,environmentId:task&&peekLedger(job.id)?.tasks[task.id]?latestAttempt(peekLedger(job.id)!.tasks[task.id])?.environmentId:undefined,resumedFromAttemptId:task&&peekLedger(job.id)?.tasks[task.id]?latestAttempt(peekLedger(job.id)!.tasks[task.id])?.resumedFromAttemptId:undefined,
      attempt: task?.attempts, sourceIds: project ? scopedFiles(job, project).map(f => f.id) : [],
      inputArtifactIds: task?.inputArtifactIds ?? [], previousJobId: job.afterJobId },
    ...(input.roleId ? { chatId: undefined } : {}),
    ...(input.model ? { model: input.model } : {}),
    ...(input.provider ? { provider: input.provider as ProjectArtifact['provider'] } : {}),
    note: [
      input.type,
      input.bytes !== undefined ? `${input.bytes} bytes` : '',
      input.hash ? `hash ${input.hash}` : '',
      input.verified ? `verification ${input.verified}` : '',
      input.taskId ? `task ${input.taskId}` : '',
    ].filter(Boolean).join(' · '),
  };
  if (owner.kind === 'project') {
    setProjects(prev => prev.map(p => (p.id === owner.project.id
      ? { ...p, artifacts: [...(p.artifacts ?? []), artifact], updatedAt: Date.now() }
      : p)));
  } else {
    patchJob(job.id, j => ({ artifacts: [...(j.artifacts ?? []), artifact] }));
  }
  return artifact;
}


/* ── v6.5 — INTERACTIVE-WEB ARTIFACT ON THE EXISTING REGISTRY ─────────────── */
export function registerInteractiveWebArtifact(input: JobArtifactInput & { title?: string; files?: string[]; entry?: string; revision?: number; spendUsd?: number }): ProjectArtifact | null {
  const base = registerJobArtifact({ ...input, type: input.type || INTERACTIVE_WEB, path: input.path || input.entry || 'index.html' });
  if (!base) return null;
  const job = jobs.find(j => j.id === input.jobId);
  if (!job) return base;
  const manifest: InteractiveWebManifest = defaultManifest(
    input.title || base.title,
    input.files ?? [input.path || 'index.html'],
    input.entry || input.path || 'index.html',
    input.revision ?? 1,
  );
  const note = encodeManifestNote(base.note ?? '', manifest);
  setProjects(prev => prev.map(p => p.id !== job.projectId ? p : {
    ...p,
    artifacts: (p.artifacts ?? []).map(a => a.id === base.id ? {
      ...a,
      ref: interactiveRef(p.id, a.id),
      title: manifest.title,
      note: stampArtifactNote(`${note}${input.spendUsd != null ? ` · spend ${input.spendUsd}` : ''}`, input.verified === 'passed' ? 'pass' : input.verified === 'failed' ? 'fail' : 'pending', 'candidate'),
    } : a),
    updatedAt: Date.now(),
  }));
  return getProjects().find(p => p.id === job.projectId)?.artifacts?.find(a => a.id === base.id) ?? base;
}

const WEB_FILE = /\.(html?|css|js)$/i;

export function looksLikeInteractiveWeb(names: string[]): boolean {
  return names.some(n => /\.html?$/i.test(n));
}


/** v6.6.6.9 WS-A — THE active benchmark: from the job definition (benchmarkId / preset), never model output or goal text. */
/** v6.6.6.9 reissue A5 — the job's file authority (contained repo workspace vs Standalone Job Files). */
export function fileAuthorityOf(job: { codeJob?: unknown }): 'contained-workspace' | 'standalone-job-files' { return job.codeJob ? 'contained-workspace' : 'standalone-job-files'; }

/** v6.6.6.9 reissue B1 — the ACTIVE benchmark's adapter (host-owned identity only). */
export function benchmarkAdapter(job: { presetName?: string; benchmarkId?: string }): import('./benchmarkAdapters').BenchmarkAdapter | undefined {
  return benchmarkAdapterById(activeBenchmarkId(job));
}
/* Generic helpers an adapter may use (injected — adapters never import the Hub at runtime). */
const ADAPTER_HELPERS: import('./benchmarkAdapters').AdapterHelpers = {
  isAudioAnalysisTask: t => isAudioAnalysisTask(t), taskDisclaimsFileWrites: t => taskDisclaimsFileWrites(t),
  listenerCanWrite: (j, t) => listenerCanWrite(j, t), outputAuthorityFor: j => outputAuthorityFor(j) as 'project' | 'job',
  alignChecksToOutputAuthority: (j, c) => alignChecksToOutputAuthority(j, c),
};

export function activeBenchmarkId(job: { presetName?: string; benchmarkId?: string }): string | undefined {
  return benchmarkForJob(job)?.id;
}


/** v6.6.3 — merge-patch the job's code-change record (never resets unspecified fields). */
/**
 * v6.8.4.3 D1 — enrol a fix-mode code job in the remote-verified lane. One-way:
 * the launcher records the lane and refuses local execution from then on.
 * `sourceEgressApproved` must come from an explicit owner action in the UI.
 */
/** v6.8.8.4 Gate C (C4): record Ty's CI run for a CI-lane job's pushed commit on the job's build record, in order. */
export function recordCiRun(jobId: string, run: CiRun): void {
  const job = jobs.find(j => j.id === jobId);
  if (!job?.build || !run.sha) return;
  const gate = `ci-${run.runId ?? run.sha.slice(0, 10)}`;
  /* v6.8.8.4 session 5 (G2): passed only on the receipt's own checks (ciVerdict); the per-check results are kept with it. */
  const verdict = ciVerdict(run), cov = ciCoverage(run);
  const receipt = { gate, at: Date.now(), passed: verdict === 'green', wip: true, applied: true, scripts: ['sandbox-ci'], checksPassed: cov.passed.length, checksFailed: verdict === 'red' ? Math.max(1, cov.failed.length) : 0, changed: job.codeJob?.change?.totals?.files ?? 0, publication: 'pushed', sha: run.sha,
    ci: { state: run.state, ...(run.runId ? { runId: run.runId } : {}), ...(run.url ? { url: run.url } : {}), ...(run.notRun !== undefined ? { notRun: run.notRun } : {}), ...(run.failed?.length ? { failed: run.failed } : {}),
      ...(run.evidence ? { evidence: run.evidence } : {}), ...(run.evidenceCode ? { evidenceCode: run.evidenceCode } : {}), ...(run.checks?.length ? { checks: run.checks } : {}), ...(run.required?.length ? { required: run.required } : {}) } };
  if (job.build.receipts.some(r => r.gate === gate && r.ci?.state === run.state && r.ci?.evidence === run.evidence)) return;
  patchJob(jobId, j => (j.build ? { build: { ...j.build, receipts: [...j.build.receipts.filter(r => r.gate !== gate), receipt], events: [...j.build.events, { at: Date.now(), kind: 'receipt' as const, gate, ok: receipt.passed, text: (f => `${ciRunLine(run)}${f ? `\n${ciFailureText(f)}` : ''}`)(ciFailures(run)), ...(run.url ? { url: run.url } : {}) }].slice(-200) } } : {}));
}
export async function setCodeJobRemoteLane(jobId: string, opts: { environmentId: RemoteLaneEnvironment; scripts: string[]; sourceEgressApproved: true; issue?: number | null }): Promise<{ ok: boolean; error?: string }> {
  const job = jobs.find(j => j.id === jobId);
  if (!job?.codeJob || job.codeJob.mode !== 'fix' || !job.codeJob.staged) return { ok: false, error: 'Stage a fix-mode code job before enrolling the remote lane.' };
  if(job.tasks.some(t=>t.status==='doing'))return {ok:false,error:'Stop active local workers before enrolling the remote lane.'};
  if (opts.sourceEgressApproved !== true) return { ok: false, error: 'Source-code egress to the provider must be explicitly approved.' };
  if (!isRemoteLaneEnvironment(opts.environmentId)) return { ok: false, error: `Eligible environments: ${REMOTE_LANE_ENVIRONMENTS.join(', ')}.` };
  const scripts = [...new Set(opts.scripts.map(String).filter(Boolean))];
  if (!scripts.length || scripts.length > 12) return { ok: false, error: 'Declare 1–12 focused package scripts for remote gates.' };
  const enrolled = await healRemoteEnroll(jobId, opts.environmentId, opts.issue ?? null);
  if (!enrolled.ok) return { ok: false, error: enrolled.error ?? 'The launcher refused remote-lane enrolment.' };
  const now = Date.now();
  patchJob(jobId, j => ({ codeJob: { ...j.codeJob!, lane: 'remote-verified', remote: { environmentId: opts.environmentId, enrolledAt: j.codeJob?.remote?.enrolledAt ?? now, sourceEgressApprovedAt: now, allowedDomains: enrolled.dependencyPlan?.allowedDomains ?? [], scripts, issue: opts.issue ?? null } } }));
  logJob(jobId, { kind: 'info', text: `Remote-verified lane enabled (${opts.environmentId}). Source-code egress to that provider approved by the owner; local execution for this job is now refused by the launcher.` });
  return { ok: true };
}

export function updateCodeChange(jobId: string, fn: (c: CodeChangeRecord) => Partial<CodeChangeRecord>): void {
  /* v6.8.8.5 session 2 (Gate R, R3): a new revision of the code change is recorded as an event here, where the revision is
     raised. Cause of "Code change · self is revision 8 but no file-changing revision event was recorded" (12-02): the CI,
     remote and local lanes raised `revision` when the diff's hash moved and no event was ever written for a code change. */
  let raised: { id: string; taskId?: string; revision: number } | null = null;
  patchJob(jobId, j => {
    const c = j.codeJob?.change;
    if (!j.codeJob || !c) return {};
    const next = { ...c, ...fn(c), updatedAt: Date.now() };
    if (next.revision > c.revision) raised = { id: c.id, taskId: next.taskId, revision: next.revision };
    return { codeJob: { ...j.codeJob, change: next } };
  });
  const r = raised as { id: string; taskId?: string; revision: number } | null;
  if (r) emitHubEvent(jobId, 'artifact.revision-created', { taskId: r.taskId, artifactId: r.id, revision: r.revision, reason: 'code change: the diff changed' });
}

/** Everything in this job that awaits an owner decision: interactive artifacts + the code change. */
export type ReviewRecord = Pick<InteractiveArtifactRecord, 'id' | 'taskId' | 'verification' | 'acceptance' | 'title' | 'revision' | 'files' | 'acceptedAt' | 'acceptedDespiteWarning' | 'vv' | 'vvModel'> & { contentHash?:string; kind: 'interactive-web' | 'code-change' };
export function jobReviewRecords(job: HubJob): ReviewRecord[] {
  const out: ReviewRecord[] = jobArtifactRecords(job).map(r => ({ ...r, kind: 'interactive-web' as const }));
  const c = job.codeJob?.change;
  /* v6.8.8.5 session 4 (Gate T): the code change's content hash is its diff fingerprint, so a verdict is bound to the exact
     diff it judged (it had none, and evidence could never name it). */
  if (c) out.push({ ...c, ...(c.diffHash ? { contentHash: c.diffHash } : {}), kind: 'code-change' });
  return out;
}

export function updateArtifactState(projectId: string, artifactId: string, patch: { verification?: import('./interactiveArtifact').ArtifactCheckState; acceptance?: import('./interactiveArtifact').ArtifactAcceptance; revision?: number; files?: string[]; manifest?: Partial<import('./interactiveArtifact').InteractiveWebManifest> }): void {
  if (isCodeChangeId(artifactId)) {
    const owner = jobs.find(j => j.codeJob?.change?.id === artifactId);
    if (!owner) return;
    updateCodeChange(owner.id, () => ({
      ...(patch.verification ? { verification: patch.verification } : {}),
      ...(patch.acceptance ? { acceptance: patch.acceptance } : {}),
      ...(patch.manifest?.vv !== undefined || patch.manifest?.vvModel !== undefined ? { vv: patch.manifest?.vv, vvModel: patch.manifest?.vvModel } : {}),
      ...(patch.manifest?.acceptedAt !== undefined ? { acceptedAt: patch.manifest.acceptedAt, acceptedDespiteWarning: patch.manifest.acceptedDespiteWarning } : {}),
    }));
    return;
  }
  /* v6.6.1 — merge, never reset: an unspecified half keeps its current value. */
  setProjects(prev => prev.map(p => {
    if (p.id !== projectId) return p;
    return {
      ...p,
      artifacts: (p.artifacts ?? []).map(a => {
        if (a.id !== artifactId) return a;
        const manifest = { ...(patch.manifest ?? {}), ...(patch.files ? { files: patch.files } : {}), ...(patch.revision ? { revision: patch.revision } : {}) };
        const note = mergeArtifactNote(a.note, {
          verification: patch.verification,
          acceptance: patch.acceptance,
          ...(Object.keys(manifest).length ? { manifest } : {}),
        }, a.title);
        return { ...a, note, updatedAt: Date.now() };
      }),
      updatedAt: Date.now(),
    };
  }));
}

/* v6.8.8.5 session 3. Cause (Ty, 12-03, job_mx7mlc44_6mv6: "no durable checkpoint fingerprint was stored", on Continue,
   once per writer): a worker's end-of-turn checkpoint took the contained copy's fingerprint from the code-change record,
   which does not exist until the designated producer has run, so a writer before it (both of Ty's) had none, and the
   checkpoint wrote `undefined` over the fingerprint stored after each of its writes. The copy's fingerprint is the one
   every write stores in the Build Ledger (fileToolFor: updateJobLedger), the change record's when it has one; a
   checkpoint with neither leaves the stored one as it is. */
function copyFingerprint(jobId: string): { workspaceFingerprint?: string } {
  const fp = jobs.find(x => x.id === jobId)?.codeJob?.change?.diffHash ?? peekLedger(jobId)?.workspaceFingerprint;
  return fp ? { workspaceFingerprint: fp } : {};
}

/** v6.6.3 — the code-change record exists once the designated producer (or its repair) has run. */
export function ensureCodeChange(jobId: string, taskId: string): void {
  const job = jobs.find(j => j.id === jobId);
  const task = job?.tasks.find(t => t.id === taskId);
  if (!job?.codeJob || job.codeJob.mode !== 'fix' || !task) return;
  const rootId = repairRootOf(task);
  const root = job.tasks.find(t => t.id === rootId);
  if (root?.artifactExpectation !== 'code-change') return;
  let id = job.codeJob.change?.id;
  if (!job.codeJob.change) {
    const rec = newCodeChangeRecord(job, root, job.roles.find(r => r.id === root.roleId));
    id = rec.id;
    patchJob(jobId, j => ({ codeJob: { ...j.codeJob!, change: rec } }));
    emitHubEvent(jobId, 'artifact.minted', { taskId, artifactId: rec.id, revision: 1, reason: 'code change' });
  } else {
    updateCodeChange(jobId, c => ({ acceptance: c.acceptance === 'rejected' ? 'candidate' : c.acceptance, verification: 'pending', repairs: task.repairOfTaskId ? Math.max(c.repairs, task.repairGeneration ?? 1) : c.repairs }));
  }
  patchJob(jobId, j => ({ tasks: j.tasks.map(t => (t.id === taskId || t.id === rootId) ? { ...t, producedArtifactIds: [...new Set([...(t.producedArtifactIds ?? []), id!])] } : t) }));
}

/**
 * v6.6.3 §31/§33 — the owner REJECTS a code-change candidate. The job
 * completes with the rejection on record; its tickets return to backlog
 * with the reason (never closed).
 */
export function rejectArtifact(jobId: string, artifactId: string, reason: string): boolean {
  const job = jobs.find(j => j.id === jobId);
  if (!job || isJobBusy(jobId)) return false;
  const record = jobReviewRecords(job).find(r => r.id === artifactId);
  if (!record || record.acceptance === 'accepted') return false;
  const why = reason.trim() || 'Rejected by the owner.';
  setArtifactState(job, artifactId, { acceptance: 'rejected' });
  if (record.kind === 'code-change') updateCodeChange(jobId, () => ({ rejectedReason: why }));
  if (job.ticketIds?.length) ownerRejectTickets(job.ticketIds, why);
  emitHubEvent(jobId, 'artifact.rejected', { artifactId, revision: record.revision, reason: why.slice(0, 200) });
  const remaining = (job.finalReview?.artifactIds ?? []).filter(id => id !== artifactId);
  if (job.finalReview) {
    patchJob(jobId, remaining.length ? { finalReview: { ...job.finalReview, artifactIds: remaining } } : { finalReview: undefined });
    if (!remaining.length) clearAttention('hub', 'complete');
  }
  logJob(jobId, { kind: 'info', text: `You rejected ${record.title} r${record.revision}: ${why}` });
  return true;
}

/**
 * v6.6.3.1 Gate H — seal PROVABLE legacy artifact revisions.
 * An accepted revision recorded before snapshots existed is pinned only when
 * the current Project bytes reproduce its recorded content hash exactly.
 * Otherwise nothing is written as history: a mismatch is recorded as
 * `unprovable`, and a revision with no recorded hash as `no-evidence`.
 */
export async function sealLegacyArtifactSnapshots(projectId: string): Promise<Array<{ artifactId: string; revision: number; result: 'sealed' | 'unprovable' | 'no-evidence' | 'already-pinned' | 'storage-failed' }>> {
  const project = getProjects().find(p => p.id === projectId);
  if (!project) return [];
  const out: Array<{ artifactId: string; revision: number; result: 'sealed' | 'unprovable' | 'no-evidence' | 'already-pinned' | 'storage-failed' }> = [];
  for (const rec of projectInteractiveArtifacts(project)) {
    if (rec.acceptance !== 'accepted') continue;
    if (await loadArtifactSnapshot(rec.id, rec.revision)) { out.push({ artifactId: rec.id, revision: rec.revision, result: 'already-pinned' }); continue; }
    if (!rec.contentHash) {
      if (rec.sealStatus !== 'no-evidence') updateArtifactState(projectId, rec.id, { manifest: { sealStatus: 'no-evidence' } });
      out.push({ artifactId: rec.id, revision: rec.revision, result: 'no-evidence' });
      continue;
    }
    const live = getProjects().find(p => p.id === projectId)!;
    const files = rec.files.map(name => live.files.find(f => f.name === name));
    const complete = files.every(Boolean) && files.length > 0;
    const bytes = complete ? files.map(f => ({ ...f!, text: f!.text ?? '' })) : [];
    if (complete && contentHashOf(bytes) === rec.contentHash) {
      /* Hash proven — but sealed only after the bytes are durably stored. */
      const durable = await pinArtifactSnapshot(rec.id, rec.revision, bytes);
      if (!durable) {
        if (rec.sealStatus !== 'pending') updateArtifactState(projectId, rec.id, { manifest: { sealStatus: 'pending' } });
        out.push({ artifactId: rec.id, revision: rec.revision, result: 'storage-failed' });
        continue;
      }
      updateArtifactState(projectId, rec.id, { manifest: { sealStatus: 'sealed', sealedAt: Date.now() } });
      out.push({ artifactId: rec.id, revision: rec.revision, result: 'sealed' });
    } else {
      if (rec.sealStatus !== 'unprovable') updateArtifactState(projectId, rec.id, { manifest: { sealStatus: 'unprovable' } });
      out.push({ artifactId: rec.id, revision: rec.revision, result: 'unprovable' });
    }
  }
  return out;
}

/** Interactive artifacts this job registered (one per producer lineage). */
export function jobArtifactRecords(job: HubJob): InteractiveArtifactRecord[] {
  const project = projectFor(job);
  if (!project) return standaloneInteractiveRecords(job);
  return projectInteractiveArtifacts(project).filter(r => r.jobId === job.id);
}

/* ── v6.6.6.4 Gate N — ARTIFACT RUNTIME II: A STANDALONE WEBSITE, PREVIEWABLE ─
   Slice 0 (v6.6.6.3) gave interactive artifacts a fail-closed state bridge,
   but the whole pipeline — minting, the input workset, records, the viewer —
   assumed a Project, so a Standalone website job could never reach Open
   Preview. This seam makes the SAME pipeline owner-aware:
     · the artifact record lives on its ONE owner (the job; never mirrored);
     · bytes come from the job workspace, the revision rule is unchanged (a new
       revision only when product bytes change), and each revision's exact
       bytes are pinned with the same `pinArtifactSnapshot`;
     · the preview is the same ArtifactViewer, sandbox and bridge.
   Deployment and Interact actions are deliberately NOT here. */
export const STANDALONE_OWNER_PREFIX = 'job:';
/** v6.6.6.6 Gate L — one spelling of an entry path: `/`, no `./` or leading `/`, no doubled separators. */
export function normalizeEntryPath(p: string | undefined): string {
  return String(p ?? '').replace(/\\/g, '/').replace(/\/{2,}/g, '/').replace(/^(?:\.\/)+/, '').replace(/^\//, '');
}

export function standaloneInteractiveRecords(job: HubJob): InteractiveArtifactRecord[] {
  return (job.artifacts ?? [])
    .filter(a => isInteractiveRef(a.ref) && a.lineage?.jobId === job.id)
    .map(a => recordFromArtifact(null as never, a))
    .filter((r): r is InteractiveArtifactRecord => !!r);
}

/**
 * Capabilities an artifact DECLARES by its own code's use of the guest bridge.
 * Declaration is not authority: the host still validates every request against
 * the manifest, the revision and the frame (artifactRuntimeState.ts).
 */
export function declaredBridgeCapabilities(files: Array<{ name: string; text: string }>): import('./interactiveArtifact').ArtifactCapability[] {
  return declaredStateCapabilities(files);
}

/** The producer's assembled workset from the JOB workspace (mirror of artifactInputFiles). */
export function standaloneArtifactFileNames(job: HubJob, producerTaskId: string, entry: string, available: ReadonlyArray<{ name: string; text: string }>): string[] {
  const exists = (n: string) => available.some(f => f.name === n);
  const lineage = lineageFileNames(job, producerTaskId).filter(n => WEB_FILE.test(n) || /\.(svg|png|jpe?g|gif|webp|json|txt|md|wav|mp3|ogg)$/i.test(n));
  const names = [...lineage];
  if (!names.includes(entry) && exists(entry)) names.unshift(entry);
  const entryText = available.find(f => f.name === entry)?.text;
  if (entryText) for (const ref of referencedLocalAssets(entryText)) if (!names.includes(ref) && exists(ref)) names.push(ref);
  const out = [...new Set(names)].filter(exists);
  return out.includes(entry) ? [entry, ...out.filter(n => n !== entry)] : out;
}

/** Job-owned twin of updateArtifactState: merge, never reset. */
export function updateStandaloneArtifactState(jobId: string, artifactId: string, patch: { verification?: import('./interactiveArtifact').ArtifactCheckState; acceptance?: import('./interactiveArtifact').ArtifactAcceptance; manifest?: Partial<InteractiveWebManifest> }): void {
  patchJob(jobId, j => ({
    artifacts: (j.artifacts ?? []).map(a => a.id !== artifactId ? a : {
      ...a,
      note: mergeArtifactNote(a.note, { verification: patch.verification, acceptance: patch.acceptance, ...(patch.manifest ? { manifest: patch.manifest } : {}) }, a.title),
      updatedAt: Date.now(),
    }),
  }));
}

/**
 * Mint or revise the Standalone job's interactive-web artifact from the job
 * workspace, and pin that revision's exact bytes. Returns the artifact id.
 */
export async function finalizeStandaloneInteractiveArtifact(jobId: string, taskId: string): Promise<string | null> {
  const job = jobs.find(j => j.id === jobId);
  const task = job?.tasks.find(t => t.id === taskId);
  const role = job?.roles.find(r => r.id === task?.roleId);
  if (!job || !task || !role || outputAuthorityFor(job) !== 'job' || job.codeJob) return null;
  if (!mayProduceInteractiveArtifact(job, task, task.producedFiles ?? [])) return null;
  const { listJobFiles } = await import('./jobFiles');
  const available = (await listJobFiles(jobId)).filter(f => f.role !== 'input').map(f => ({ ...f }));
  const rootId = repairRootOf(task);
  const root = job.tasks.find(t => t.id === rootId);
  const entry = (task.producedFiles ?? []).find(n => /(^|\/)index\.html?$/i.test(n)) ?? 'index.html';
  const names = standaloneArtifactFileNames(job, taskId, entry, available);
  if (!names.includes(entry)) {
    logJob(jobId, { kind: 'error', taskId, text: `No ${entry} exists in this job's workspace for "${task.title}" yet, so no artifact revision was created.` });
    return null;
  }
  const bytes = names.map(name => ({ ...available.find(f => f.name === name)!, name }));
  const hash = contentHashOf(bytes);
  const capabilities = declaredBridgeCapabilities(bytes);
  /* v6.6.6.8 AR2 — the runtime REQUEST is evaluated and saved per exact revision. */
  const runtimeFile = bytes.find(f => f.name === RUNTIME_MANIFEST_FILE);
  const runtimeRequest = parseRuntimeManifest(runtimeFile?.text);
  const runtimeManifestSha256 = runtimeFile ? await sha256Hex(runtimeFile.text) : undefined;
  const live = jobs.find(j => j.id === jobId)!;
  /* v6.6.6.6 Gate L — artifact IDENTITY, in authority order:
       1. task lineage (this task / its repair root produced it);
       2. EXPLICIT repair lineage (`repairsArtifactId`, stamped by the closing-
          review repair from the exact revision the reviewer inspected);
       3. fallback only: same workspace authority (this job's own interactive
          artifacts) + same NORMALIZED entry path + same kind (interactive web).
     Never a bare basename match. A closing-review repair used to mint a second
     artifact at revision 1 instead of revision 2 of the one it repaired. */
  const interactive = (live.artifacts ?? []).filter(a => isInteractiveRef(a.ref) && a.lineage?.jobId === jobId);
  const byTask = interactive.find(a => a.lineage?.taskId === rootId || a.lineage?.taskId === taskId || root?.producedArtifactIds?.includes(a.id));
  const byExplicit = task.repairsArtifactId ? interactive.find(a => a.id === task.repairsArtifactId) : undefined;
  const normEntry = normalizeEntryPath(entry);
  const byWorkspace = standaloneInteractiveRecords(live)
    .filter(r => normalizeEntryPath(r.entry) === normEntry)
    .sort((a, b) => b.revision - a.revision)
    .map(r => interactive.find(a => a.id === r.id))
    .find(Boolean);
  const existing = byTask ?? byExplicit ?? byWorkspace;
  let artifactId: string;
  let revision: number;
  if (existing) {
    const prev = standaloneInteractiveRecords(live).find(r => r.id === existing.id);
    const prevRev = prev?.revision ?? 1;
    const changed = prev?.contentHash ? prev.contentHash !== hash : !!task.repairOfTaskId;
    revision = changed ? prevRev + 1 : prevRev;
    updateStandaloneArtifactState(jobId, existing.id, {
      verification: 'pending', ...(changed ? { acceptance: 'candidate' as const } : {}),
      manifest: { files: names, entry, revision, contentHash: hash, capabilities, runtimeRequest, runtimeManifestSha256, ...(changed ? { vv: undefined, vvModel: undefined, vvTaskId: undefined, acceptedAt: undefined, acceptedDespiteWarning: undefined } : {}) },
    });
    if (changed) emitHubEvent(jobId, 'artifact.revision-created', { taskId, artifactId: existing.id, revision, reason: task.repairOfTaskId ? 'repair' : 'revision' });
    artifactId = existing.id;
  } else {
    const base = registerJobArtifact({ jobId, taskId: rootId, roleId: role.id, model: role.model, provider: role.provider, path: entry, type: INTERACTIVE_WEB, location: 'workspace' });
    if (!base) return null;
    revision = 1;
    const title = root?.title && declaredProducers(job).length ? root.title : entry;
    const manifest: InteractiveWebManifest = { ...defaultManifest(title, names, entry, 1), contentHash: hash, capabilities, runtimeRequest, runtimeManifestSha256 };
    patchJob(jobId, j => ({
      artifacts: (j.artifacts ?? []).map(a => a.id !== base.id ? a : {
        ...a, ref: interactiveRef(`${STANDALONE_OWNER_PREFIX}${jobId}`, a.id), title,
        note: stampArtifactNote(encodeManifestNote(a.note ?? '', manifest), 'pending', 'candidate'),
      }),
    }));
    emitHubEvent(jobId, 'artifact.minted', { taskId, artifactId: base.id, revision: 1 });
    artifactId = base.id;
  }
  const pinned = await pinArtifactSnapshot(artifactId, revision, bytes);
  if (!pinned) logJob(jobId, { kind: 'error', taskId, text: `Revision r${revision} bytes could not be stored durably; it is NOT pinned.` });
  /* reissue A7 — seam events: the snapshot + the parsed runtime manifest. */
  else emitHubEvent(jobId, 'artifact.snapshot-saved', { taskId, artifactId, revision, reason: `${bytes.length} file(s) pinned` });
  if (runtimeFile) emitHubEvent(jobId, 'runtime.manifest-parsed', { taskId, artifactId, revision, reason: validateRuntimeManifest(runtimeFile.text).ok ? 'valid (current contract)' : `INVALID: ${validateRuntimeManifest(runtimeFile.text).errors[0]?.slice(0, 140)}` });
  patchJob(jobId, j => ({ tasks: j.tasks.map(t => (t.id === taskId || (root && t.id === root.id)) ? { ...t, producedArtifactIds: [...new Set([...(t.producedArtifactIds ?? []), artifactId])] } : t) }));
  return artifactId;
}

/**
 * v6.6.1 — THE canonical artifact workset for a producer (or its repair):
 * files its lineage wrote (dependency ancestors → producer → repairs), plus the
 * entry and every local asset the entry references when some task IN THIS JOB
 * wrote them. Only files that still exist. Never arbitrary Project files.
 * Used for the manifest, deterministic checks, repair context and the viewer.
 */
export function artifactInputFiles(job: HubJob, producerTaskId: string, entry = 'index.html'): string[] {
  const project = projectFor(job);
  const exists = (n: string) => !!project?.files.some(f => f.name === n);
  const lineage = lineageFileNames(job, producerTaskId).filter(n => WEB_FILE.test(n) || /\.(svg|png|jpe?g|gif|webp|json|txt|md|wav|mp3|ogg)$/i.test(n));
  /* v6.6.2 — a revision job starts from the source artifact's files; files the
     revision rewrote are the same names and carry the new bytes. */
  const base = job.revisionOf?.files ?? [];
  const names = [...base.filter(n => !lineage.includes(n)), ...lineage];
  const produced = new Set([...jobProducedFileNames(job), ...base]);
  if (!names.includes(entry) && produced.has(entry)) names.unshift(entry);
  const entryText = project?.files.find(f => f.name === entry)?.text;
  if (entryText) {
    for (const ref of referencedLocalAssets(entryText)) {
      if (!names.includes(ref) && produced.has(ref)) names.push(ref);
    }
  }
  const out = [...new Set(names)].filter(exists);
  // Entry first, so manifests read naturally.
  return out.includes(entry) ? [entry, ...out.filter(n => n !== entry)] : out;
}

/** Production write seam. Web files accumulate; a single artifact is minted at settle. */
export function recordHubProjectWrite(jobId: string, taskId: string, fileName: string, _created: boolean): void {
  const job = jobs.find(j => j.id === jobId);
  const task = job?.tasks.find(t => t.id === taskId);
  const role = job?.roles.find(r => r.id === task?.roleId);
  if (!job || !task || !role) return;
  /* v6.6.1 — whether a write is part of an interactive artifact is decided by
     the DESIGNATED producer, never by the job preset. Web files written by an
     ingredient task stay ordinary Project work (visible as file cards) and are
     assembled into the producer's artifact when it settles. */
  const producerLineage = task.artifactExpectation === 'interactive-web'
    || (isRepairHelper(task) && job.tasks.find(t => t.id === repairRootOf(task))?.artifactExpectation === 'interactive-web');
  const web = producerLineage || WEB_FILE.test(fileName);
  patchJob(jobId, j => ({
    tasks: j.tasks.map(t => t.id !== taskId ? t : {
      ...t,
      producedFiles: [...new Set([...(t.producedFiles ?? []), fileName])],
    }),
  }));
  if (!web) {
    const artifact = registerJobArtifact({ jobId, taskId, roleId: role.id, model: role.model, provider: role.provider, path: fileName, type: 'Project file', location: 'project' });
    if (artifact) patchJob(jobId, j => ({ tasks: j.tasks.map(t => t.id === taskId ? { ...t, producedArtifactIds: [...new Set([...(t.producedArtifactIds ?? []), artifact.id])] } : t) }));
  }
}

export function finalizeTaskArtifacts(jobId: string, taskId: string): string[] {
  const job = jobs.find(j => j.id === jobId);
  const task = job?.tasks.find(t => t.id === taskId);
  const role = job?.roles.find(r => r.id === task?.roleId);
  if (!job || !task || !role) return task?.producedArtifactIds ?? [];
  const own = task.producedFiles ?? [];
  /* v6.6.1 — only the designated producer (or its repair) may mint. A task
     that merely wrote HTML while another task is the producer is an
     ingredient: no artifact, no acceptance surface. */
  if (!mayProduceInteractiveArtifact(job, task, own)) return task.producedArtifactIds ?? [];
  const project = getProjects().find(p => p.id === job.projectId);
  if (!project) return task.producedArtifactIds ?? [];
  const rootId = repairRootOf(task);
  const root = job.tasks.find(t => t.id === rootId);
  const entryGuess = own.find(n => /(^|\/)index\.html?$/i.test(n)) ?? own.find(n => /\.html?$/i.test(n));
  const entry = entryGuess && !declaredProducers(job).length ? entryGuess : 'index.html';
  const files = artifactInputFiles(job, taskId, entry);
  if (!files.length || !files.includes(entry)) {
    /* Nothing runnable yet (a producer that wrote no entry and has none
       upstream). The deterministic entry check will say so. */
    if (task.artifactExpectation === 'interactive-web' || isRepairHelper(task)) {
      logJob(jobId, { kind: 'error', taskId, text: `No ${entry} exists for "${task.title}" yet, so no artifact revision was created.` });
    }
    return task.producedArtifactIds ?? [];
  }
  const bytes = files.map(name => ({ ...project.files.find(f => f.name === name)!, name, text: project.files.find(f => f.name === name)?.text ?? '' }));
  const hash = contentHashOf(bytes);
  const existing = (project.artifacts ?? []).find(a =>
    a.ref.startsWith('interactive-web:')
    && a.lineage?.jobId === job.id
    && (a.lineage?.taskId === rootId || a.lineage?.taskId === taskId || root?.producedArtifactIds?.includes(a.id)),
  );
  const title = job.revisionOf?.title ?? (benchmarkAdapter(job)?.artifactTitle ? benchmarkAdapter(job)!.artifactTitle! : (root?.title && declaredProducers(job).length ? root.title : entry));
  let artifactId: string | undefined;
  if (existing) {
    const prev = projectInteractiveArtifacts(project).find(r => r.id === existing.id);
    const prevRev = prev?.revision ?? 1;
    /* A new revision requires an actual change to product files. Legacy
       manifests without a hash keep the old rule: a repair is N+1. */
    const changed = prev?.contentHash ? prev.contentHash !== hash : !!task.repairOfTaskId;
    const revision = changed ? prevRev + 1 : prevRev;
    updateArtifactState(project.id, existing.id, {
      verification: 'pending',
      ...(changed ? { acceptance: 'candidate' as const } : {}),
      manifest: { files, entry, revision, contentHash: hash, capabilities: declaredBridgeCapabilities(bytes), ...(changed ? { vv: undefined, vvModel: undefined, vvTaskId: undefined, acceptedAt: undefined, acceptedDespiteWarning: undefined } : {}) },
    });
    if (changed) emitHubEvent(jobId, 'artifact.revision-created', { taskId, artifactId: existing.id, revision, reason: task.repairOfTaskId ? 'repair' : 'revision' });
    artifactId = existing.id;
  } else {
    const art = registerInteractiveWebArtifact({
      jobId, taskId: rootId, roleId: role.id, model: role.model, provider: role.provider,
      path: entry, type: INTERACTIVE_WEB, location: 'project',
      title, files, entry, revision: job.revisionOf ? job.revisionOf.revision + 1 : 1,
    });
    if (art) {
      updateArtifactState(project.id, art.id, { manifest: { contentHash: hash, capabilities: declaredBridgeCapabilities(bytes), ...(job.revisionOf ? { derivedFrom: job.revisionOf.artifactId, derivedFromJobId: job.revisionOf.jobId } : {}) } });
      emitHubEvent(jobId, 'artifact.minted', { taskId, artifactId: art.id, revision: job.revisionOf ? job.revisionOf.revision + 1 : 1, reason: job.revisionOf ? `revision of ${job.revisionOf.artifactId}` : undefined });
      artifactId = art.id;
    }
  }
  const ids = artifactId ? [artifactId] : [];
  if (artifactId) {
    /* v6.6.3 §2.1 — pin THIS revision's exact bytes. */
    const rec = projectInteractiveArtifacts(getProjects().find(p => p.id === job.projectId)!).find(r => r.id === artifactId);
    if (rec) {
      /* v6.6.4 §5 — only durable storage may claim pinned bytes. */
      void pinArtifactSnapshot(artifactId, rec.revision, bytes).then(ok => {
        if (!ok) logJob(jobId, { kind: 'error', taskId, text: `Revision r${rec.revision} bytes could not be stored durably; it is NOT pinned. Retry from the artifact card.` });
      });
    }
  }
  if (ids.length) {
    patchJob(jobId, j => ({
      tasks: j.tasks.map(t => {
        if (t.id === taskId || (root && t.id === root.id)) return { ...t, producedArtifactIds: [...new Set([...(t.producedArtifactIds ?? []), ...ids])] };
        return t;
      }),
    }));
  }
  return jobs.find(j => j.id === jobId)?.tasks.find(t => t.id === taskId)?.producedArtifactIds ?? ids;
}

/**
 * Mirror a task's DETERMINISTIC verification onto its artifacts. Acceptance is
 * only written when a caller passes an explicit owner decision; otherwise it
 * is left exactly as it was.
 */
export function syncArtifactsFromTask(jobId: string, taskId: string, verification: 'passed' | 'failed' | 'skipped', acceptance?: 'rejected'): void {
  const job = jobs.find(j => j.id === jobId);
  const task = job?.tasks.find(t => t.id === taskId);
  if (!job || !task) return;
  /* v6.8.2.1 Lane B — the canonical acceptance-state seam. `skipped` after checks actually RAN is INCONCLUSIVE, not
     "has not run" (the canary's Review could never close because readiness said verification had not run). */
  const ran = !!task.checkResults?.length;
  const mapped = verification === 'passed' ? 'pass' : verification === 'failed' ? 'fail' : ran ? 'inconclusive' : 'pending';
  for (const id of [...new Set([...(task.producedArtifactIds ?? []), ...(task.verifiedArtifactIds ?? [])])]) {
    setArtifactState(job, id, { verification: mapped, ...(acceptance ? { acceptance } : {}) });
  }
}

/**
 * v6.6.6.6 — GENERAL DEPENDENCY INVALIDATION (fresh-attempt semantics).
 *
 * When a dependency's output is (or is about to be) replaced, every descendant
 * that already RAN against the old output is stale. For each affected
 * descendant, and only those:
 *   · the attempt-local outcome (result, verification, checks, produced-file
 *     and artifact bookkeeping, verdict) moves into `priorAttempts` — history
 *     is kept, never erased;
 *   · the task returns to `todo` for a NEW attempt (attempt counters keep
 *     counting; a fresh attempt is not a repair and does not consume one);
 *   · its Build Ledger checkpoint is invalidated (lease released, files
 *     read/changed and workspace fingerprint cleared, prior attempts marked
 *     invalidated) so the rerun is not mistaken for a resume;
 *   · the durable workspace is untouched: the rerun may read and replace the
 *     files the stale attempt wrote, and file lineage (`artifactStatus`
 *     content/previous hash + revision) continues from them.
 * A descendant REPAIR HELPER is superseded instead (its root reruns).
 * Descendants that never ran are left alone.
 */
export function invalidateDependents(jobId: string, changedTaskId: string, args: { reason: string; by?: string; include?: string[] }): string[] {
  const job = jobs.find(j => j.id === jobId);
  if (!job) return [];
  const affected = new Set([...(args.include ?? []), ...downstreamOf(job, changedTaskId)]);
  const reset: string[] = [];
  const at = Date.now();
  patchJob(jobId, j => ({ tasks: j.tasks.map(t => {
    if (!affected.has(t.id)) return t;
    const ran = t.status !== 'todo' || !!t.result || (t.attempts ?? 0) > 0;
    if (!ran) return t;
    if (t.repairOfTaskId) return { ...t, status: 'done' as TaskStatus, finalOutcome: 'failed' as const, note: `Superseded: its input changed (${args.reason}).` };
    reset.push(t.id);
    const prior: PriorTaskAttempt = {
      at, reason: args.reason, result: t.result, verification: t.verification,
      producedFiles: t.producedFiles, producedArtifactIds: t.producedArtifactIds,
      contentSha256: t.artifactStatus?.contentSha256, inputFingerprint: peekLedger(jobId)?.tasks[t.id]?.inputFingerprint,
    };
    return {
      ...t, status: 'todo' as TaskStatus,
      priorAttempts: [...(t.priorAttempts ?? []), prior],
      result: undefined, verification: undefined, checkResults: undefined, finalOutcome: undefined, modelVerdict: undefined,
      producedFiles: [], producedArtifactIds: [], verifiedArtifactIds: [], reviewedArtifactIds: [],
      activity: undefined, resumeFromLedger: false, workerOverride: undefined,
      ...(args.by ? { invalidatedBy: args.by } : {}),
      note: `Inputs changed: ${args.reason}. A fresh attempt will run.`,
    };
  }) }));
  for (const id of reset) invalidateTaskCheckpoint(jobId, id, { reason: args.reason });
  return reset;
}

export function settleRepairLineage(jobId: string, repairTaskId: string): void {
  const job = jobs.find(j => j.id === jobId);
  const repair = job?.tasks.find(t => t.id === repairTaskId);
  if (!job || !repair?.repairOfTaskId || repair.verification !== 'passed') return;
  const rootId = repairRootOf(repair);
  const root = job.tasks.find(t => t.id === rootId);
  const rootRole = job.roles.find(r => r.id === root?.roleId);
  /* A repaired root follows the same review policy as any worker result. It is
     never marked owner-accepted: a passing recheck is verification, not a
     human decision. The helper itself needs no review. */
  const gate = !!root && taskIsGated(job, root, rootRole);
  patchJob(jobId, j => ({
    tasks: j.tasks.map(t => t.id === rootId ? {
      ...t,
      status: gate ? 'review' as const : 'done' as const,
      verification: 'passed' as const,
      checkResults: repair.checkResults ?? t.checkResults,
      finalOutcome: 'verified' as const,
      /* v6.6.6.6 Gate A — for a task whose REPLY is its deliverable (a
         listen-only specialist), the repaired reply replaces the empty one, so
         the invalidated downstream work reruns on the new evidence. */
      ...(isSpecialistEvidenceTask(t) && repair.result ? { result: repair.result } : {}),
      producedFiles: [...new Set([...(t.producedFiles ?? []), ...(repair.producedFiles ?? [])])],
      producedArtifactIds: [...new Set([...(t.producedArtifactIds ?? []), ...(repair.producedArtifactIds ?? [])])],
      verifiedArtifactIds: [...new Set([...(t.verifiedArtifactIds ?? []), ...(repair.verifiedArtifactIds ?? []), ...(repair.producedArtifactIds ?? [])])],
      note: `Settled by repair ${repair.title} (generation ${repair.repairGeneration ?? 1}).`,
    } : t.id === repairTaskId ? {
      ...t, status: 'done' as const, finalOutcome: 'verified' as const,
      note: t.note ?? 'Repair helper settled; the root artifact carries the result.',
    } : t),
  }));
  for (const id of repair.producedArtifactIds ?? []) {
    updateArtifactState(job.projectId, id, { verification: 'pass' });
  }
  settleTaskAttention();
}

/** Attach a verifier's model verdict to the artifacts it inspected. */
export function attachModelVerdict(jobId: string, taskId: string, verdict: ModelVerdict | undefined, role?: HubRole): void {
  const job = jobs.find(j => j.id === jobId);
  const task = job?.tasks.find(t => t.id === taskId);
  if (!job || !task) return;
  const producer = producerAncestorOf(job, taskId);
  const ids = [...new Set([...(task.reviewedArtifactIds ?? []), ...(producer?.producedArtifactIds ?? [])])];
  const records = jobReviewRecords(job).filter(r => ids.includes(r.id));
  for (const r of records) {
    updateArtifactState(job.projectId, r.id, { manifest: { vv: verdict, vvModel: role ? `${role.name} · ${role.model}` : undefined, vvTaskId: taskId } });
  }
  emitHubEvent(jobId, 'task.verdict', { taskId, artifactId: records[0]?.id, reason: verdict ?? 'no verdict line' });
}

/**
 * ARTIFACT acceptance — the only writer of `acceptance: accepted`.
 * Legal only when artifactReviewReadiness() says ready, or when the owner
 * explicitly takes the labelled despite-warning path and nothing is still
 * running or waiting.
 */
/** Explicit owner judgment over immutable native artifact bytes. Never changes automated evidence. */
export async function acceptArtifactWithExceptions(jobId: string, artifactId: string, manualBehaviors: string, rationale = '', finalizePending = false): Promise<{ok:boolean;reasons:string[]}> {
  const job = jobs.find(j => j.id === jobId);
  const record = job && jobArtifactRecords(job).find(r => r.id === artifactId);
  if (!job || !record) return {ok:false,reasons:['Artifact not found.']};
  const prior = job.ownerVerificationExceptions?.find(e => e.artifactId === artifactId && e.revision === record.revision && e.contentHash === record.contentHash);
  if (record.acceptance === 'accepted' && prior) { await flushJobs(); return {ok:true,reasons:[]}; }
  const eligible = () => {
    const current = jobs.find(j => j.id === jobId);
    const rec = current && jobArtifactRecords(current).find(r => r.id === artifactId);
    return !!current && !!rec && rec.revision === record.revision && rec.contentHash === record.contentHash
      && (finalizePending ? ownerExceptionFinalization(current, rec, isJobBusy(jobId)).eligible : artifactReviewReadiness(current, rec, {running:isJobBusy(jobId)}).canAcceptWithExceptions)
      && !budgetSnapshot({id:`hub:${jobId}:job`,ceilingUsd:spendingAuthority(current).enforcedJobCeilingUsd,committedUsd:current.totalUsd}).requests.some(r=>r.state==='reserved'||r.state==='dispatched')
      && !current.tasks.some(t => t.pendingWrites?.some(w => w.status === 'pending') || t.pendingMemory?.some(m => m.status === 'pending'));
  };
  if (!eligible() || !manualBehaviors.trim()) return {ok:false,reasons:['Stop automatic work and record the behaviors you actually checked. Only eligible native verification exceptions can be accepted.']};
  const lease=await acquireOwnerFinalizationLease(jobId);
  if(!lease)return {ok:false,reasons:['Another scheduler owns this job. Wait for execution to settle; acceptance refused.']};
  try {
  const files = await loadArtifactSnapshot(record.id, record.revision);
  if (!files?.length || contentHashOf(files) !== record.contentHash) return {ok:false,reasons:['Pinned revision bytes are unavailable or changed. Acceptance refused.']};
  const native = checkInteractiveWeb({files,manifest:defaultManifest(record.title,record.files,record.entry,record.revision)});
  if (native.some(c => !c.passed) || files.some(f => f.name === RUNTIME_MANIFEST_FILE))
    return {ok:false,reasons:['Native validity or runtime authority needs resolution. This gate cannot be waived.']};
  if (!eligible()) return {ok:false,reasons:['The candidate or job changed while reviewing. Reopen the exact revision.']};
  await assertJobLease(lease);
  if (!eligible()) return {ok:false,reasons:['The candidate changed during review.']};
  const at = Date.now();
  const retiredTaskIds = finalizePending ? ownerExceptionFinalization(jobs.find(j=>j.id===jobId)!, record).tasks.map(t=>t.id) : [];
  const basis = {at,artifactId,revision:record.revision,contentHash:record.contentHash,retiredTaskIds,manualBehaviors:manualBehaviors.trim(),rationale:rationale.trim(),nativeChecks:native};
  patchJob(jobId,j=>({ownerVerificationExceptions:[...(j.ownerVerificationExceptions??[]),basis],acceptanceExceptions:[...(j.acceptanceExceptions??[]),...(j.acceptanceContract?.criteria.filter(c=>c.required).flatMap(c=>{
    const r=[...(j.acceptanceEvidence??[])].reverse().find(r=>r.criterionId===c.id&&r.artifactRevisions?.some(a=>a.id===artifactId&&a.revision===record.revision&&a.contentHash===record.contentHash));
    return r && r.status !== 'PASS' ? [{at,artifactId,revision:record.revision,criterionId:c.id,status:r.status,artifactFingerprint:r.artifactFingerprint,reason:`Qualified owner acceptance: ${manualBehaviors.trim()}${rationale.trim() ? ' · '+rationale.trim():''}`}] : [];
  })??[])]}));
  setArtifactState(job,artifactId,{acceptance:'accepted',manifest:{acceptedAt:at,acceptedDespiteWarning:true}});
  const producer = artifactReviewReadiness(job,record).producer!;
  // Completion of the reviewed lineage is an owner decision, not model success or verified PASS.
  const lineage = new Set([producer.id,...job.tasks.filter(t => repairRootOf(t) === producer.id).map(t=>t.id)]);
  patchJob(jobId,j=>({tasks:j.tasks.map(t=>lineage.has(t.id)||retiredTaskIds.includes(t.id)?{...t,status:'done',finalOutcome:t.id===producer.id?'accepted':retiredTaskIds.includes(t.id)?'abandoned':t.finalOutcome,note:[t.note,'Owner completed this lineage with verification exceptions.'].filter(Boolean).join(' ')}:t)}));
  emitTaskOutcome(jobId,producer.id,'failed',{userAccepted:true,verifier:producer.verification??'skipped',failureClass:'verification',artifactIds:[artifactId]});
  recordOwnerFeedback(jobs.find(j=>j.id===jobId)!,'accept-with-note',`Qualified owner acceptance r${record.revision} / ${record.contentHash}: ${manualBehaviors.trim()} ${rationale.trim()}`);
  emitHubEvent(jobId,'artifact.accepted',{artifactId,revision:record.revision,taskId:producer.id,reason:'qualified owner acceptance · automated evidence unchanged'});
  const current=jobs.find(j=>j.id===jobId)!;
  if(current.tasks.every(t=>t.status==='done')&&jobReviewRecords(current).every(r=>r.acceptance==='accepted')){
    patchJob(jobId,{status:'done',finishedAt:at,finalReview:undefined,objectiveDisposition:'accepted-with-exceptions',closingReviewState:'not-run-owner-accepted'});
    emitHubEvent(jobId,'scheduler.complete',{reason:'qualified owner acceptance with verification exceptions'});
  }
  settleTaskAttention();
  logJob(jobId,{kind:'info',text:`Qualified owner acceptance: ${record.title} r${record.revision} / ${record.contentHash}. Automated checks retain their original statuses.`});
  await flushJobs();
  return {ok:true,reasons:[]};
  } catch(error) {return {ok:false,reasons:[String(error)]};} finally {await releaseJobLease(lease);}
}

export function acceptArtifact(jobId: string, artifactId: string, opts: { despiteWarning?: boolean } = {}): { ok: boolean; reasons: string[] } {
  const job = jobs.find(j => j.id === jobId);
  if (!job) return { ok: false, reasons: ['Job not found.'] };
  const record = jobReviewRecords(job).find(r => r.id === artifactId);
  if (!record) return { ok: false, reasons: ['Artifact not found.'] };
  const readiness = artifactReviewReadiness(job, record, { running: isJobBusy(jobId) });
  const legal = readiness.ready || (opts.despiteWarning === true && readiness.canAcceptDespiteWarning);
  if (!legal) return { ok: false, reasons: readiness.reasons };
  if(!readiness.ready&&job.acceptanceContract)patchJob(jobId,j=>({acceptanceExceptions:[...(j.acceptanceExceptions??[]),...j.acceptanceContract!.criteria.filter(c=>c.required).flatMap(c=>{const r=[...(j.acceptanceEvidence??[])].reverse().find(r=>r.criterionId===c.id&&r.artifactRevisions?.some(a=>a.id===record.id&&a.revision===record.revision&&a.contentHash===record.contentHash));return r&&r.status!=='PASS'?[{at:Date.now(),artifactId:record.id,revision:record.revision,criterionId:c.id,status:r.status,artifactFingerprint:r.artifactFingerprint,reason:`Owner accepted despite: ${readiness.reasons.join(' ')}`}]:[];})]}));
  setArtifactState(job, artifactId, {
    acceptance: 'accepted',
    manifest: { acceptedAt: Date.now(), acceptedDespiteWarning: !readiness.ready || undefined },
  });
  emitHubEvent(jobId, 'artifact.accepted', { artifactId, revision: record.revision, reason: readiness.ready ? 'owner accepted' : `owner accepted despite: ${readiness.reasons.join(' ')}` });
  // §33 — the OWNER accepting the final code change resolves its tickets (never closes them).
  if (record.kind === 'code-change') ownerAcceptTickets(verifiedMappedTicketIds(job), artifactId);
  const producer = readiness.producer;
  if (producer) {
    emitTaskOutcome(jobId, producer.id, readiness.ready ? 'succeeded' : 'failed', {
      userAccepted: true,
      ...(producer.verification ? { verifier: producer.verification } : {}),
      artifactIds: [artifactId],
    });
  }
  const remaining = (job.finalReview?.artifactIds ?? []).filter(id => id !== artifactId
    && jobReviewRecords(job).find(r => r.id === id)?.acceptance !== 'accepted');
  if (job.finalReview) {
    patchJob(jobId, remaining.length ? { finalReview: { ...job.finalReview, artifactIds: remaining } } : { finalReview: undefined, status: 'done', finishedAt: job.finishedAt ?? Date.now() });
    if (!remaining.length) {
      clearAttention('hub', 'complete');
      emitHubEvent(jobId, 'scheduler.complete', { reason: 'owner accepted the final artifact' });
      logJob(jobId, { kind: 'info', text: `You accepted ${record.title} r${record.revision}${readiness.ready ? '' : ' despite warnings'}. Job complete.` });
    }
  } else {
    logJob(jobId, { kind: 'info', text: `You accepted ${record.title} r${record.revision}${readiness.ready ? '' : ' despite warnings'}.` });
  }
  return { ok: true, reasons: [] };
}

/**
 * Owner sends the final artifact back. The producer (and everything after it)
 * returns to To do with the owner's feedback; the same lineage gets the next
 * revision when the files actually change. Consent is unchanged, so the caller
 * may resume the approved plan immediately.
 */
export function requestArtifactRevision(jobId: string, artifactId: string, feedback: string): boolean {
  const job = jobs.find(j => j.id === jobId);
  if (!job || isJobBusy(jobId)) return false;
  /* Settled history cannot be reopened in place: use Create revision. */
  if (isHistoricalJob(job)) return false;
  const record = jobReviewRecords(job).find(r => r.id === artifactId);
  if (!record) return false;
  const readiness = artifactReviewReadiness(job, record);
  const producer = readiness.producer;
  if (!producer || producer.status === 'doing') return false;
  const reopen = new Set([producer.id, ...descendantIds(job, producer.id)]);
  const text = feedback.trim() || 'The owner requested a revision.';
  patchJob(jobId, j => ({
    status: 'stopped',
    finalReview: undefined,
    finishedAt: undefined,
    tasks: j.tasks.map(t => {
      if (t.id === producer.id) return { ...t, status: 'todo' as const, finalOutcome: 'rejected' as const, revisionRequest: text, note: 'Revision requested by you.' };
      if (reopen.has(t.id) && !isRepairHelper(t)) return { ...t, status: 'todo' as const, finalOutcome: 'unreviewed' as const, note: `Re-runs after the revision of ${producer.title}.` };
      return t;
    }),
  }));
  updateArtifactState(job.projectId, artifactId, { acceptance: 'rejected' });
  if (record.kind === 'code-change') ownerRequestRevisionTickets(verifiedMappedTicketIds(job), text.slice(0, 300));
  emitHubEvent(jobId, 'artifact.rejected', { artifactId, revision: record.revision, taskId: producer.id, reason: text.slice(0, 200) });
  recordOutcome({
    executionIds: taskExecutionIds(jobId, producer.id), completionExecutionIds:taskCompletionExecutionIds(jobId,producer.id), logicalRoleId:producer.roleId, status: 'failed', reviewer: 'rejected', userAccepted: false,
    projectId: job.projectId, jobId, taskId: producer.id, roleId: producer.roleId, taskClass: 'worker', failureClass: 'human-rejected',
  });
  clearAttention('hub', 'complete');
  logJob(jobId, { kind: 'info', taskId: producer.id, text: `You requested a revision of ${record.title} r${record.revision}. ${producer.title} and ${reopen.size - 1} dependent task${reopen.size === 2 ? '' : 's'} will run again under the approved plan.` });
  return true;
}

/** Draft-form transaction. Team/tasks remain owned by their editors. */
export function saveDraftFields(id: string, fields: { name: string; goal: string; projectId: string; settings: Partial<JobSettings>; afterJobId?: string }): boolean {
  const job = getJobs().find(j => j.id === id);
  if (!job || jobHasExecuted(job)) return false;
  const changed = job.goal !== fields.goal || job.projectId !== fields.projectId || JSON.stringify(job.settings) !== JSON.stringify({ ...job.settings, ...fields.settings });
  patchJob(id, {
    name: fields.name.trim() || 'Untitled job', goal: fields.goal, projectId: fields.projectId,
    /* §A10 — the kind travels with the id, so a saved draft can never carry
       an empty projectId with a 'project' workspaceKind or the reverse. */
    workspaceKind: fields.projectId ? 'project' : 'standalone',
    settings: { ...job.settings, ...fields.settings }, afterJobId: fields.afterJobId,
    ...(changed && job.tasks.length ? { planStale: true, consentAt: undefined } : {}),
  });
  return true;
}
export function artifactLineageSpend(job: HubJob, taskId?: string): string {
  const task = taskId ? job.tasks.find(t => t.id === taskId) : job.tasks[0];
  if (!task) return 'Unknown $0.0000';
  const root = task.repairRootTaskId ?? task.repairOfTaskId ?? task.id;
  const ids = new Set(job.tasks.filter(t => t.id === root || (t.repairRootTaskId ?? t.repairOfTaskId) === root).map(t => t.id));
  const artifacts = new Set(job.tasks.filter(t => ids.has(t.id)).flatMap(t => t.producedArtifactIds ?? []));
  job.tasks.filter(t => t.verifiedArtifactIds?.some(id => artifacts.has(id))).forEach(t => ids.add(t.id));
  const lineage = job.tasks.filter(t => ids.has(t.id));
  const total = lineage.reduce((sum, t) => sum + t.spendUsd, 0);
  const anyActual = lineage.some(t => t.spendUsd > 0);
  const anyEstimate = lineage.some(t => (t.estimateUsd ?? 0) > 0);
  const quality = anyActual ? 'Derived' : anyEstimate ? 'Estimated' : 'Unknown';
  return `${quality} $${total.toFixed(4)} · production, repairs and linked verification`;
}


/* ── v6.6.6.9 reissue A3/A4 — crash-safe finalization + $0 recovery ─────────── */
export async function outputFilesOf(jobId: string): Promise<ExecutionFile[]> {
  const job = jobs.find(j => j.id === jobId);
  if (!job) return [];
  const project = projectFor(job);
  return job.settings.output === 'project' && project
    ? project.files.map(f => ({ ...f, text: f.text ?? '' }))
    : (await listJobFiles(jobId)).filter(f => f.role !== 'input').map(f => ({ ...f }));
}

/** Record the worker's finished bytes (hashed) + artifact revision, then FLUSH to storage. */
export async function writeOutputCheckpoint(jobId: string, taskId: string, artifactId: string | null): Promise<void> {
  const task = jobs.find(j => j.id === jobId)?.tasks.find(t => t.id === taskId);
  if (!task) return;
  const produced = new Set(task.producedFiles ?? []);
  const files = await Promise.all((await outputFilesOf(jobId)).filter(f => produced.has(f.name)).map(async f => ({ name: f.name, sha256: await sha256Hex(fileBytes(f)) })));
  const rec = artifactId ? jobReviewRecords(jobs.find(j => j.id === jobId)!).find(r => r.id === artifactId) : undefined;
  const inputFingerprint = dependencyInputFingerprint(jobs.find(j => j.id === jobId)!, task);
  patchJob(jobId, j => ({ tasks: j.tasks.map(t => t.id === taskId ? { ...t, outputCheckpoint: { at: Date.now(), files, inputFingerprint, ...(rec ? { artifactId: rec.id, revision: rec.revision } : {}) } } : t) }));
  await flushJobs();
  /* Gate T: on a repository job the work is the candidate's diff, not job files ("0 file(s)" read as nothing written). */
  const change = jobs.find(j => j.id === jobId)?.codeJob?.change;
  emitHubEvent(jobId, 'task.output-checkpoint', { taskId, reason: change ? `candidate ${change.totals?.files ?? change.files.length} file(s) changed${change.diffHash ? ` (diff ${change.diffHash.slice(0, 8)})` : ''} · ${change.id} r${change.revision} · durable` : `${files.length} file(s)${rec ? ` · ${rec.id} r${rec.revision}` : ''} · durable` });
}

/**
 * A task whose worker already finished: its reply is stored and every
 * checkpointed file still hash-matches (and the artifact snapshot exists).
 * Anything missing or changed → null (the worker genuinely must run).
 */
export async function recoverableOutput(jobId: string, taskId: string): Promise<{ text: string; files: number } | null> {
  const task = jobs.find(j => j.id === jobId)?.tasks.find(t => t.id === taskId);
  const cp = task?.outputCheckpoint;
  if (!task || !cp || !String(task.result ?? '').trim() || task.status === 'done') return null;
  /* Recovery replays only the SAME work: if the task's dependency inputs changed
     (an upstream repair, a reopened dependency), the worker genuinely must run. */
  if (cp.inputFingerprint === undefined || cp.inputFingerprint !== dependencyInputFingerprint(jobs.find(j => j.id === jobId)!, task)) return null;
  const now = new Map((await outputFilesOf(jobId)).map(f => [f.name, f]));
  for (const f of cp.files) { const t = now.get(f.name); if (t === undefined || await sha256Hex(fileBytes(t)) !== f.sha256) return null; }
  if (cp.artifactId && cp.revision && !(await loadArtifactSnapshot(cp.artifactId, cp.revision))) return null;
  return { text: String(task.result), files: cp.files.length };
}

/**
 * v6.6.6.9 reissue — NO artifact code executes (owner preview included) for a
 * revision whose producer is still finalizing until that revision's output
 * checkpoint is durable. Settled/legacy artifacts are unaffected. Pure.
 */
export function artifactPreviewAllowed(job: HubJob | undefined, artifactId: string, revision: number): { allowed: boolean; reason?: string } {
  const producer = job?.tasks.find(t => t.producedArtifactIds?.includes(artifactId) && t.status === 'doing');
  if (!producer) return { allowed: true };
  const cp = producer.outputCheckpoint;
  if (cp?.artifactId === artifactId && cp.revision === revision) return { allowed: true };
  return { allowed: false, reason: `Finalizing r${revision}: preview opens once its output checkpoint is durable.` };
}

/** v6.6.6.9 reissue A4 — owner explicitly buys the deferred Lead closing review. */
export async function runDeferredClosingReview(deps: HubEngineDeps, jobId: string): Promise<void> {
  patchJob(jobId, { closingReviewDeferred: undefined, recoveredAt: undefined, closingReview: undefined });
  await runJob(deps, jobId);
}
/** v6.6.6.9 reissue A4 — owner accepts the $0-recovered, deterministically verified output without a Lead review. */
export function acceptWithoutClosingReview(jobId: string): void {
  /* v6.6.6.9 final recovery A5 — a truthful not-run state, never a fake "blocked" review. */
  patchJob(jobId, { closingReviewDeferred: undefined, recoveredAt: undefined, objectiveDisposition: 'accepted', closingReviewState: 'not-run-owner-accepted' });
  settleJobCompletion(jobId);
}


/* ── v6.6.6.9 final recovery A — OWNER DECISION LIFECYCLE ─────────────────────
   verified artifact → owner preview / interaction → owner decision:
     Accept                 success, close, NO Lead call
     Accept + Final Review  success; THEN one explicit Lead review (commentary)
     Reject                 close as failed; attribution recorded separately
     Revise                 neutral; keep everything; reopen a revision
   Only a `model`-attributed rejection is a model-competence signal. */
export type FailureAttribution = NonNullable<HubJob['failureAttribution']>;

/** A4 — artifact state goes to the store that OWNS the artifact (Project vs Standalone job). */
export function setArtifactState(job: HubJob, artifactId: string, patch: { verification?: import('./interactiveArtifact').ArtifactCheckState; acceptance?: import('./interactiveArtifact').ArtifactAcceptance; manifest?: Partial<InteractiveWebManifest> }): void {
  if ((job.artifacts ?? []).some(a => a.id === artifactId)) updateStandaloneArtifactState(job.id, artifactId, patch);
  else updateArtifactState(job.projectId, artifactId, patch);
}

/** Artifact jobs wait for the owner before any optional Lead review. */
export function awaitsOwnerDecision(job: HubJob): boolean {
  if (job.objectiveDisposition) return false;
  if (reviewPolicyOf(job.settings) === 'off') return false;
  return jobReviewRecords(job).some(r => r.kind !== 'code-change' && r.acceptance !== 'accepted' && r.acceptance !== 'rejected');
}
function pendingOwnerRecords(job: HubJob) { return jobReviewRecords(job).filter(r => r.acceptance !== 'accepted' && r.acceptance !== 'rejected'); }
function producerOf(job: HubJob, artifactId: string): HubTask | undefined { return job.tasks.find(t => t.producedArtifactIds?.includes(artifactId) || t.verifiedArtifactIds?.includes(artifactId)); }

function recordOwnerFeedback(job: HubJob, action: NonNullable<HubJob['ownerFeedback']>[number]['action'], note: string, primaryCause?: FailureAttribution, contributors: FailureAttribution[] = []): void {
  const item = { action, provenance: 'owner' as const, note: note.trim(), at: Date.now(), jobId: job.id,
    artifacts: jobReviewRecords(job).map(r => ({ id: r.id, revision: r.revision ?? 0 })),
    ...(primaryCause ? { primaryCause, contributors: [...new Set(contributors)].filter(c => c !== primaryCause) } : {}) };
  patchJob(job.id, { ownerFeedback: [...(job.ownerFeedback ?? []), item] });
}
export function ownerAccept(jobId: string, note = ''): { ok: boolean; reasons: string[] } {
  const job = jobs.find(j => j.id === jobId); if (!job) return { ok: false, reasons: ['Job not found.'] };
  /* ORDER MATTERS: the disposition is written while the job is still under owner review;
     accepting the last artifact then settles it into read-only history. */
  recordOwnerFeedback(job, note.trim() ? 'accept-with-note' : 'accept', note);
  patchJob(jobId, { objectiveDisposition: 'accepted', closingReviewState: 'not-run-owner-accepted', failureAttribution: undefined });
  for (const r of pendingOwnerRecords(job)) { const a = acceptArtifact(jobId, r.id, { despiteWarning: true }); if (!a.ok) return a; }
  patchJob(jobId, { finalReview: undefined, status: 'done', finishedAt: jobs.find(j => j.id === jobId)?.finishedAt ?? Date.now() });
  emitHubEvent(jobId, 'job.owner-accepted', { reason: 'objective achieved · no Lead closing review' });
  logJob(jobId, { kind: 'info', text: 'You accepted the result. Job complete — no Lead closing review was run.' });
  return { ok: true, reasons: [] };
}

/** Accept first, THEN one explicit Lead review (commentary / lessons). */
export async function ownerAcceptWithReview(deps: HubEngineDeps, jobId: string): Promise<{ ok: boolean; reasons: string[] }> {
  const job = jobs.find(j => j.id === jobId); if (!job) return { ok: false, reasons: ['Job not found.'] };
  recordOwnerFeedback(job, 'accept-review', '');
  const pending = pendingOwnerRecords(job);
  /* The job returns to `running` in the SAME write (still writable), so the explicit review can record its result. */
  patchJob(jobId, { objectiveDisposition: 'accepted-with-review', closingReviewState: 'requested', failureAttribution: undefined, finalReview: undefined, closingReview: undefined, status: 'running', finishedAt: undefined });
  for (const r of pending) { const a = acceptArtifact(jobId, r.id, { despiteWarning: true }); if (!a.ok) return a; }
  emitHubEvent(jobId, 'job.owner-accepted', { reason: 'objective achieved · Lead final review requested' });
  await runJob(deps, jobId);
  return { ok: true, reasons: [] };
}

/** The Lead turn Accept + Final Review will cost (shown before dispatch). */
export function finalReviewEstimate(job: HubJob): { usd: number | null; model?: string } {
  const lead = job.roles.find(r => r.kind === 'lead');
  if (!lead?.model) return { usd: null };
  const est = estimateTurn(lead.provider, lead.model, 2000 + job.tasks.length * 1500 + 8000, 800) * seatFactor(lead);
  return { usd: Number.isFinite(est) ? est : null, model: lead.model };
}

export function ownerReject(jobId: string, attribution: FailureAttribution, reason: string, contributors: FailureAttribution[] = []): boolean {
  const job = jobs.find(j => j.id === jobId); if (!job || isJobBusy(jobId)) return false;
  const why = reason.trim() || 'Objective not met.';
  recordOwnerFeedback(job, 'reject', why, attribution, contributors);
  const recs = pendingOwnerRecords(job);
  /* Disposition + attribution first (the job is still under review → writable). */
  patchJob(jobId, { objectiveDisposition: 'rejected', failureAttribution: attribution, status: 'done', finishedAt: Date.now() });
  for (const r of recs) rejectArtifact(jobId, r.id, why);
  /* A2 — only a MODEL-attributed failure is a model-competence signal. */
  if (attribution === 'model') for (const r of recs) { const p = producerOf(job, r.id); if (p) emitTaskOutcome(jobId, p.id, 'failed', { userAccepted: false, failureClass: 'owner-rejected', artifactIds: [r.id] }); }
  patchJob(jobId, { finalReview: undefined });
  emitHubEvent(jobId, 'job.owner-rejected', { reason: `${attribution} · ${why.slice(0, 160)}` });
  logJob(jobId, { kind: 'info', text: `You rejected the result (attributed to ${attribution}): ${why}` });
  return true;
}

/** Neutral: keep spend/evidence/artifacts; reopen for a revision (no competence signal). */
export function ownerRevise(jobId: string, note: string): HubTask | null {
  const job = jobs.find(j => j.id === jobId); if (!job || isJobBusy(jobId)) return null;
  const why = note.trim() || 'Owner requested a revision.';
  const repair = queueClosingReviewRepair(jobId, { note: why });
  if (!repair) return null;
  recordOwnerFeedback(jobs.find(j => j.id === jobId)!, 'revise', why);
  patchJob(jobId, { objectiveDisposition: 'revision-requested', failureAttribution: undefined, finalReview: undefined, status: 'stopped' });
  emitHubEvent(jobId, 'job.revision-requested', { reason: why.slice(0, 160) });
  logJob(jobId, { kind: 'info', text: `You asked for a revision: ${why}. Run to produce the next revision (same artifact).` });
  return repair;
}

/** Owner authority edit; never re-purchases planning or resets its evidence. */
export function updateWorkerAuthority(jobId:string,roleId:string,patch:Partial<Pick<HubRole,'tools'|'canWrite'|'executionEnvironmentId'>>):{ok:boolean;issues:string[];reason?:string} {
  const job=jobs.find(j=>j.id===jobId);
  if(!job||isJobBusy(jobId)||isHistoricalJob(job)||job.consentAt||!['draft','planned'].includes(job.status))return{ok:false,issues:[],reason:'Revise plan before editing worker authority; running/approved/history jobs are read-only.'};
  if(!job.roles.some(r=>r.id===roleId))return{ok:false,issues:[],reason:'Worker not found'};
  patchJob(jobId,j=>({roles:j.roles.map(r=>r.id===roleId?{...r,...patch}:r)}));
  refreshEstimate(jobId);
  const current=jobs.find(j=>j.id===jobId)!;
  return{ok:true,issues:planApprovalBlockers(current).map(b=>b.message)};
}
