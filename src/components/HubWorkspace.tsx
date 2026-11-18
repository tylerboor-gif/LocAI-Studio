import {hubFirstUsefulFrame} from '../utils/hubStartupMetrics';
import type { ChatProject } from '../utils/projectChat';
import { HubBatchWork } from './HubBatchWork';
import { newDefaultPosture, DEFAULT_HUB_TARGET_USD } from '../utils/spendPosture';
import { workerFitness } from '../utils/hub';
import {capabilityState} from '../utils/modelProfile';
import {jobSpendTruth,spendTruthLabel,rowSpendEvidence,attemptSpendTruth} from '../utils/hubSpendTruth';
import {HubAttemptEvidence} from './HubAttemptEvidence';
import {HubSpendStatus} from './HubSpendStatus';
import {WorkerInspector} from './HubWorkerInspector';
import { HubThreadView, WaitingMark } from './HubThreadView';
import { waitingOnOwner } from '../utils/hubThread';
import {executionEnvironments} from '../utils/executionEnvironment';
import {retryCompletedImport} from '../utils/providerExecution';
import { ProviderStoreTool } from './ProviderStoreTool';
import { planFailureRetryable, type PlanAttemptFailure } from '../utils/hubPlanContract';
import { jobArtifactPackage } from '../utils/artifactPackage';
import { fileBytes, type ExecutionFile } from '../utils/executionFiles';
import { CapabilitySwitch } from './ChatConfigPanel';
import { ExecutionControl } from './ExecutionControl';
import { setPreviewScope } from '../utils/preview';
import { roleSelectionBasis } from '../utils/roleProvenance';
import { clearPendingHubSeed } from '../utils/hubSeed';
import { defaultTextModel } from '../utils/modelDefaults';
/* ── HubWorkspace (v6.1) — Hub Rev. 2 ────────────────────────────────────────
   The loop is visible: Start → Team → Plan → Approve → Run → Review, as a stage
   strip that advances with the job. The cost is a strip under the header, not
   a corner. Every paid control says what it costs before it is pressed.
   Composer for new jobs (goal, project, presets, scope, settings). Team tools
   come from the registry per model. Board: swim lanes × status with drag from
   a handle, the WBS, a timeline, the log, the review gate and queued repo
   writes. The rail (portal) carries job settings, memory, and the guide as the
   Tips tray like every other space. Engine: utils/hub.ts. */
import { useEffect, useMemo, useRef, useState, useSyncExternalStore, useCallback, type ReactNode, type HTMLAttributes } from 'react';
import { TASK_LIVE_CLASS, useJobActivity, useTaskLiveState } from '../utils/useHubActivity';
import { RoleModelControls } from './HubRoleControls';
import { audioRateUnknownReason } from '../utils/requestUsage';
import { ContextChip, ContextChipGroup, MissionStateChip, MissionActionButton, ReviewRequiredPanel, missionState } from './MissionHeader';
import { createPortal } from 'react-dom';
import {
  effectiveFailover, useJobs, ensureJobsLoaded, setJobs, patchJob, newJob, newJobForProject, roleFromPreset, usePresets, ensurePresetsLoaded,
  saveJobPreset, planJob, runJob, stopJob, logJob, returnJobToDraft, returnJobToPlan, revisePlanWithIntent, isJobBusy, recoveryCoverageFor, recoveryOwnerState, taskRecoveryPresentation, stopJobByOwner, reopenStoppedJob, updateJobSpendCeiling, updateJobUnknownSpend, planningBlockers, planApprovalBlockers, type PlanApprovalBlocker, claimCoverageFor, buildCrewOf, setBuildCrewPreference,
  markBuildFromPlanQualifying, recordBuildFromPlanQualification, completeBuildFromPlan, sealLegacyArtifactSnapshots, isJobRunning, isJobPlanning, acceptTask, acceptArtifact, acceptArtifactWithExceptions, requestArtifactRevision, canContinueJob, rejectTask, acceptDespiteWarning, approvePlanRevision, acknowledgeAcceptanceJudgment, refreshEstimate, applyRepoWrite, rejectRepoWrite,
  approveMemoryRequest, rejectMemoryRequest, settleApprovalAttention, settleTaskAttention,
  repoStatus, repoCurrent, chainedGoal, assignmentCapabilityNotes, clearDraft, draftClearBlockers, jobArtifactRecords, canPlanDirectly, planRange, deriveJobPhase, preflightHubJob, jobAttentionActive,
  readJobOutputFile, outputAuthorityFor, subscribeActiveAttempts, jobActivity, type JobActivity,
  executionRoleForTask, saveDraftFields, artifactLineageSpend, resetScratchJobToDraft, removeRepositoryFromJob, jobHasExecuted,
  composerScopeFromState, defaultProjectScope, scopeForSelectedFiles, projectFileInventory,
  bindJobToProject, isStandaloneJob, STANDALONE_OPTION_LABEL, emitHubEvent, runDeferredClosingReview, acceptWithoutClosingReview,
  artifactPreviewAllowed, ownerAccept, ownerAcceptWithReview, ownerReject, ownerRevise, finalReviewEstimate, type FailureAttribution, JOB_CALL_LABEL,
  type HubJob, type HubRole, type HubTask, type TaskStatus, type HubEngineDeps, type JobPreset, type JobSettings, type JobPhase,
} from '../utils/hub';
import { listJobFiles, putJobFile, appendJobMemory } from '../utils/jobFiles';
import { fmtUsd, rateFor } from '../utils/hubCost';
import { resolveRoster, rosterLabel, providerSelectable } from '../utils/rosters';
import type { ProviderConnection } from '../utils/providerConnections';
import { providerIdForSpeaker, registryKeyFor } from '../utils/providerNames';
import { useSharedProjects, ensureProjectsLoaded } from '../utils/projectStore';
import { subscribeLedger, getLedger, ensureLedgerLoaded, type LedgerRow } from '../utils/ledger';
import { listMemory } from '../utils/memoryTool';
import { hubToolTruth } from '../utils/hubToolPolicy';
import type { ProviderKey } from '../types';
import { SPEAKER_META, type Speaker, type SpeakerTools } from '../utils/roundtable';
import { openPreview } from '../utils/preview';
import { unifiedDiff, fmtStat } from '../utils/diffText';
import { MessageContent } from './MessageContent';
import { FileCard } from './FileCard';
import { usePublishTips, usePublishBanner } from './TipsSlot';
import { benchmarkForJob } from '../data/benchmarks';
import { ensureTelemetryLoaded, getTelemetrySnapshot, subscribeTelemetry } from '../utils/telemetry';
import { requestScopedRepair } from '../utils/hubRepair';
import { ArtifactViewer, ArtifactResultCard } from './ArtifactViewer';
import { projectInteractiveArtifacts, isInteractiveRef, filesForManifest, manifestFromNote } from '../utils/interactiveArtifact';
import {
  REVIEW_POLICY_LABEL, REVIEW_POLICY_HINT, reviewPolicyOf, withReviewPolicy, artifactReviewReadiness,
  artifactStageLabel, taskOutcomeLabel, effectiveChecks, explicitReviewPolicy, isCodeChangeProducer, jobProducedFileNames, type ReviewPolicy,
  exceptionEligibilityDiagnostic, ownerExceptionFinalization,
} from '../utils/hubLifecycle';
import { acceptanceApprovalProblems } from '../utils/artifactAcceptance';
import { diagnoseHubState } from '../utils/hubDiagnostics';
import { normalizeTaskExecutionIntent } from '../utils/executionEnvironment';
import {
  NEW_JOB_SELECTION, hydrationSelection, groupJobsForRail, archiveJob, unarchiveJob,
  canArchiveJob, savePlanEdits, planProblems, followUpsOf, isHistoricalJob, type MissionControlSelection,
} from '../utils/hubMissionControl';
import {
  DiagnosticsSheet, FollowUpSheet, RegenerateSheet, ArtifactInspector, PlanFlow, CapabilityChips, HubSheet, type InspectorTab,
} from './HubMissionControlUI';
import { vvLabel, spendLine, usePinnedArtifactFiles } from '../utils/hubUiHelpers';
import { CodeWorkspacePanel, CodeChangeCard, RoundtableSourcePicker, type PickedSourceFile } from './HubCodeJobUI';
import { SourceIntakeCard } from './SourceIntakeCard';
import type { SourceSnapshot } from '../utils/sourceIntake';
import { BuildCrewPanel, RecoveryCoveragePanel, WorkerBadge } from './HubBuildCrew';
import { jobReviewRecords, reviewNextAction, verifySavedOutput, armFullSend, disarmFullSend, fullSendState } from '../utils/hub';
import { SpendingPosture } from './SpendingPosture';
import { peekLedger } from '../utils/buildLedger';
import { linkTicketToJob } from '../utils/tickets';
import type { SourceCapture } from '../utils/sourceCapture';
import { publishAppContext } from '../utils/appContext';
import { AudioClipSource } from './AudioClipSource';
import { audioCapabilityOf } from '../utils/audioWorker';
import { freezeBuildPlanText, stageBuildPlan } from '../utils/bench/buildPlanIntake';
import { IntegrationBatchCards, useIntegrationBatchRunner } from './IntegrationBatchCard';
import { describeCoverage } from '../utils/hubClaimCoverage';
import { jobActions, jobBlockers, runnableTasks } from '../utils/hubJobActions';
import { watchHubEdge } from '../utils/hubEdge';
import { healDiscard, healExport, healPackage, healStageFromPath, healStageRoot, healDownloadUrl } from '../utils/healClient';
import { buildFromPlanIncompleteReason } from '../utils/candidatePackage';

/* v6.6.1 — review policy selector shared by composer, rail and presets. */
export function ReviewPolicySelect({ value, onChange }: { value: ReviewPolicy; onChange: (p: ReviewPolicy) => void }) {
  return (
    <select value={value} onChange={e => onChange(e.target.value as ReviewPolicy)} title={REVIEW_POLICY_HINT[value]}>
      {(['final-output', 'every-task', 'off'] as const).map(p => <option key={p} value={p}>{REVIEW_POLICY_LABEL[p]}</option>)}
    </select>
  );
}

/* Accept a task review and resume the approved plan without a second Run. */
function acceptAndContinue(engine: HubEngineDeps, jobId: string, taskId: string): void {
  if (acceptTask(jobId, taskId) && canContinueJob(jobId)) window.setTimeout(() => void runJob(engine, jobId), 0);
}


// ── Small shared bits ────────────────────────────────────────────────────────
export function Tip({ text, children }: { text: string; children?: ReactNode }) {
  const [anchor, setAnchor] = useState<{ left: number; top: number } | null>(null);
  return (
    <span onMouseEnter={e => { const r = e.currentTarget.getBoundingClientRect(); setAnchor({ left: Math.min(r.left, window.innerWidth - 300), top: r.bottom + 8 }); }} onMouseLeave={() => setAnchor(null)} onFocus={e => { const r = e.currentTarget.getBoundingClientRect(); setAnchor({ left: Math.min(r.left, window.innerWidth - 300), top: r.bottom + 8 }); }} onBlur={() => setAnchor(null)} className="hub-tip" title={text} tabIndex={0} aria-label={text}>
      {children ?? <span className="hub-tip-glyph" aria-hidden>ⓘ</span>}
      {anchor && createPortal(<span role="tooltip" style={{ position: 'fixed', ...anchor, zIndex: 10000, width: 280, padding: 10, background: '#20232b', color: '#fff', borderRadius: 8, pointerEvents: 'none' }}>{text}</span>, document.body)}
    </span>
  );
}
/* Speaker identity and tint come from the collaboration registry. */
const SPEAKERS: Array<{ id: Speaker; label: string; tint: string; key: ProviderKey }> = [
  ...(Object.keys(SPEAKER_META) as Speaker[]).map(id => ({
    id, label: SPEAKER_META[id].label, tint: SPEAKER_META[id].tint, key: registryKeyFor(id),
  })),
];
const speakerInfo = (s: Speaker) => SPEAKERS.find(x => x.id === s);
const tintOf = (s: Speaker) => speakerInfo(s)?.tint ?? 'var(--accent)';
const labelOf = (s: Speaker) => speakerInfo(s)?.label ?? s;
const keyOf = (s: Speaker) => speakerInfo(s)?.key ?? registryKeyFor(s);
/* v6.6.3 §2.3 — every owner EDIT of a job goes through here. Completed or
   archived history is read-only: future change happens through Create
   revision / Chain a job, never by rewriting what ran. */
function editJob(id: string, fn: (j: HubJob) => Partial<HubJob>): void {
  patchJob(id, j => (isHistoricalJob(j) ? {} : fn(j)));
}
function staleAfterEdit(job: HubJob): Pick<HubJob, 'planStale' | 'consentAt' | 'status'> | Record<string, never> {
  return job.tasks.length ? { planStale: true, consentAt: undefined, status: 'draft' } : {};
}

/** Rebuild the Draft source card from durable repository/code-job identity. */
export function repositorySnapshotForDraft(job?: HubJob | null): SourceSnapshot | null {
  if (!job?.codeJob) return null;
  const source = job.settings.containedSource;
  const staged = job.codeJob.staged;
  return {
    kind: source?.kind ?? (job.codeJob.source?.kind === 'zip' ? 'zip' : 'prepared'),
    rootId: source?.rootId ?? (job.codeJob.source?.kind === 'root' ? job.codeJob.source.rootId : undefined),
    label: staged?.label ?? source?.label ?? (job.codeJob.source?.kind === 'root' ? job.codeJob.source.rootId : job.codeJob.source?.name) ?? 'Repository source',
    fileCount: staged?.files ?? source?.files ?? 0,
    totalBytes: source?.bytes ?? 0,
    fingerprint: staged?.baseFingerprint ?? source?.fingerprint,
    capturedAt: staged?.at ?? job.createdAt,
    preview: [],
    contained: !!staged,
  };
}
const COLUMNS: Array<{ id: TaskStatus; label: string; tip: string }> = [
  { id: 'todo', label: 'To do', tip: 'Planned, waiting for its dependencies or a free slot.' },
  { id: 'doing', label: 'Doing', tip: 'A role is on it right now.' },
  { id: 'review', label: 'Review', tip: 'A worker result waiting for a decision: task review (Review = Every task) or a failed/inconclusive check.' },
  { id: 'done', label: 'Settled', tip: 'Finished and settled: its dependants may run. Settled is not owner acceptance — the final artifact is accepted separately.' },
  { id: 'blocked', label: 'Blocked', tip: 'Stopped by a ceiling, a missing model, or an error. The note says which. Fix it and drag back to To do.' },
];
export function historicalRecoveryContext(job:HubJob):boolean{return !!job.objectiveDisposition?.includes('rejected')||job.tasks.some(t=>!!t.holdpoint||['failed','rejected','blocked'].includes(t.finalOutcome??'')||['blocked','failed'].includes(t.status))||!!job.recoveryLog?.some(e=>e.kind==='recovery');}
type Stage = 'draft' | 'team' | 'plan' | 'approve' | 'run' | 'review' | 'complete';
export function shouldResumeHubDraft(job: HubJob): boolean {
  return job.status==='draft' && !job.tasks.length && !job.archivedAt && !job.ownerStoppedAt && !jobHasExecuted(job) && deriveJobPhase(job,{running:isJobRunning(job.id),planning:isJobPlanning(job.id)})==='draft';
}

export function stageForPhase(phase: JobPhase): Stage {
  if (phase === 'draft') return 'draft';
  if (phase === 'team') return 'team';
  if (phase === 'planning') return 'plan';
  if (phase === 'awaiting-approval') return 'approve';
  if (['running','recovering','waiting-authority','waiting-owner','waiting-provider-setup','waiting-spend','paused-safely','blocked-product-defect'].includes(phase)) return 'run';
  if (phase === 'complete') return 'complete';
  return 'review';
}

/** v6.6.1–v6.6.3 — what another surface can hand the Hub composer. */
export interface HubWorkspaceSeed {
  name: string; goal: string; projectId: string;
  files?: string[] | Array<{ name: string; text: string; provenance?: SourceCapture }>;
  presetId?: string; standalone?: boolean;
  /** v6.6.3 — Work Queue tickets this job resolves (references). */
  ticketIds?: string[];
  /** Work Queue packet; survives Hub job persistence and reload. */
  workContext?: import('../utils/workHandoff').WorkContextPacket;
  /** v6.6.6.9 WS-E3 — structured Roundtable handoff (outcome / evidence / dissent). */
  roundtableHandoff?: import('../utils/handoffEnvelope').RoundtableHandoff;
  /** v6.6.3 — registered repository root to stage as a FIXED COPY (read-only source). */
  repoRootId?: string;
  releaseBucket?: string;
  /**
   * ── v6.6.6.1 recovery §1.1 — THE STRUCTURED REPAIR PAYLOAD ───────────────
   * `Send to Hub for Fix` used to pass only a prose `goal`, so the evidence the
   * bench had already established was discarded at the handoff and the model
   * had to rediscover it at cost. These three fields carry the failure, the
   * plan it was graded against, and the candidate's own contained lineage.
   */
  repairPacket?: import('../utils/benchHandoff').RepairPacket;
  buildPlan?: import('../utils/bench/receipts').FrozenPlanReceipt;
  candidateWorkspaceId?: string;
  /** §1.3 — where the failed candidate that Test Bench qualified actually lives. */
  candidateSourcePath?: string;
}

export interface HubWorkspaceProps {
  engine: HubEngineDeps;
  catalogs: Record<Speaker, Array<{ id: string; label: string }>>;
  connections: ProviderConnection[];
  active?: boolean;
  settingsRailEl?: HTMLElement | null;
  /** A job seeded from elsewhere (Roundtable / Projects "Send to Hub"). Consumed once. */
  /** v6.1.2 — a caller may also name the files and a preset to start from. */
  seed?: HubWorkspaceSeed | null;
  onSeedConsumed?: () => void;
  /** §2.6 — explicit app navigation. Replaces the DOM text search. */
  onNavigate?: (page: string) => void;
}

export function HubSpendApproval({value,onChange}:{value:boolean;onChange:(value:boolean)=>void}) {return <CapabilitySwitch glyph="!" label="Allow Hub run with Unknown spend" blurb="Owner approval; known ceilings still apply" hint="Unknown stays unpriced. Execution environment approval is separate." on={value} onToggle={onChange}/>;}

export function HubWorkspace({ engine, catalogs, connections, active = true, settingsRailEl, seed, onSeedConsumed, onNavigate }: HubWorkspaceProps) {
  const [jobs, jobsReady] = useJobs();
  const presets = usePresets();
  /* v6.8.6.2 Gate I — approved Model Integration batches run here, where the engine lives. */
  useIntegrationBatchRunner(engine, jobs, jobsReady, presets.roles, catalogs);
  const [projects, , projectsReady] = useSharedProjects();
  const ledger = useSyncExternalStore(subscribeLedger, getLedger, getLedger);
  /* v6.8.7.5 Gate 0 (F1) — the bottom-edge row the hub-0 probe reads (numbers and flags only). */
  useEffect(()=>active?watchHubEdge():undefined,[active]);
  useEffect(()=>{if(!active||!jobsReady||typeof requestAnimationFrame==='undefined')return;let second:number|undefined;const frame=requestAnimationFrame(()=>{second=requestAnimationFrame(hubFirstUsefulFrame);});return()=>{cancelAnimationFrame(frame);if(second!==undefined)cancelAnimationFrame(second);};},[active,jobsReady]);
  const [activeId, setActiveId] = useState('');
  /* v6.8.7.5 Gate 2 — the Job tab (the whole conversation) is first and default. Team stays reachable until Gate 4 makes it a sheet. */
  const [view, setView] = useState<'job' | 'team' | 'board' | 'crew' | 'ledger'>('job');
  const [composing, setComposing] = useState(false);
  const [newJobMode, setNewJobMode] = useState(false);
  const [draftId, setDraftId] = useState<string | null>(null);
  /* v6.6.6.6 Gate I1 — bumping this remounts a clean composer after Discard draft. */
  const [composerNonce, setComposerNonce] = useState(0);
  const [preRunStage, setPreRunStage] = useState<Stage | null>(null);
  const [requestedTaskId, setRequestedTaskId] = useState<string | null>(null);
  const [contextArtifactId, setContextArtifactId] = useState<string | null>(null);
  const [openArtifactId, setOpenArtifactId] = useState<string | null>(null);
  /* v6.6.2 — shared surfaces: one sheet slot, one inspector drawer. */
  const [sheet, setSheet] = useState<null | { kind: 'approval-resolver'; blocker: PlanApprovalBlocker } | { kind: 'verification-exceptions'; artifactId:string } | { kind: 'draft-history' } | { kind: 'diagnostics' } | { kind: 'regenerate' } | { kind: 'revise-intent'; reconcile?: string[] } | { kind: 'spend' } | { kind: 'follow-up'; mode: 'chain' | 'revision'; artifactId?: string }>(null);
  const [inspector, setInspector] = useState<null | { artifactId: string; tab: InspectorTab }>(null);
  const [crewFocus,setCrewFocus]=useState<string|null>(null);
  const [claimFocus,setClaimFocus]=useState<string|null>(null);
  const [stageTab, setStageTab] = useState<'artifact' | 'wbs' | 'timeline' | 'log'>('artifact');
  const [planNotice, setPlanNotice] = useState<string[]>([]);
  const [showArchive, setShowArchive] = useState(false);
  useEffect(() => {setPreRunStage(null);setView('job');},[activeId]);
  useEffect(() => {
    const selected=jobs.find(j=>j.id===activeId);
    if(active && !newJobMode && selected && shouldResumeHubDraft(selected)){setDraftId(selected.id);setComposing(true);}
    // Re-entry and selection restore the draft; ordinary edits do not override deliberate stage navigation.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeId,active]);
  useEffect(() => { const claim = () => { if (active) setPreviewScope(composing ? 'hub:new' : `hub:${activeId}`); }; claim(); window.addEventListener('locai-preview-rescope', claim); return () => window.removeEventListener('locai-preview-rescope', claim); }, [active, activeId, composing]);

  useEffect(() => { void ensureJobsLoaded(); void ensureProjectsLoaded(); void ensureLedgerLoaded(); void ensurePresetsLoaded(); }, []);
  /* v6.6.2 — hydration may pick the most recent active job, but never after an
     explicit New Job (e.g. the active draft was just deleted). */
  useEffect(() => {
    if (!jobsReady) return;
    const pick = hydrationSelection(jobs, { ...NEW_JOB_SELECTION, activeId, composing, newJobMode, draftId });
    if (pick) setActiveId(pick);
  }, [jobsReady, jobs, activeId, composing, newJobMode, draftId]);
  useEffect(() => { if (seed && projectsReady) { setDraftId(null); setNewJobMode(true); setComposing(true); setComposerNonce(n=>n+1); } }, [seed, projectsReady]);

  /* Fresh New job is Standalone. Only an explicit Project selection binds sources. */
  const beginDraft = useCallback(() => {
    /* v6.6.6.4 Gate K — an explicit ＋ New job is a request for a FRESH job. An
       unsubmitted handoff (Self-Heal bundle, repository / Self-Build intent) is
       discarded here, so it cannot leak into the next unrelated job. */
    if (seed) onSeedConsumed?.();
    /* ⚠️ v6.6.6.2 §2.1 RCA — `projects` hydrates asynchronously. A draft born
       before that resolved took `projects[0] ?? null` === null and was
       therefore STANDALONE by accident, not by choice. The owner then saw a
       Project appear under them as hydration completed, or an explicit
       Standalone choice compete with a binding nobody made. A draft is not
       created until projects are known, so every binding is deliberate. */
    /* `projectsReady` is HYDRATION STATE, not "there is at least one Project":
       `isProjectsLoaded()` flips after the store's load resolves, including its
       failure path, whatever the count. An account with zero Projects therefore
       still creates a draft here — a genuinely Standalone one, because
       `projects[0]` is legitimately undefined rather than not-yet-known. */
    if (!projectsReady) return;
    const draft = newJobForProject('Untitled job', null, '', { maxParallel: 1, reviewPolicy: 'final-output', jobCeilingUsd: DEFAULT_HUB_TARGET_USD, spendPosture: newDefaultPosture(DEFAULT_HUB_TARGET_USD) });
    setJobs(prev => [...prev, draft]);
    setNewJobMode(false); setOpenArtifactId(null); setInspector(null); setRequestedTaskId(null);
    setActiveId(draft.id); setDraftId(draft.id); setComposing(true);
  }, [projects, projectsReady, seed, onSeedConsumed]);

  const job = jobs.find(j => j.id === activeId) ?? null;
  const project = job ? projects.find(p => p.id === job.projectId) ?? null : null;
  const running = job ? isJobRunning(job.id) : false;
  const activity = useJobActivity(job?.id);
  const planning = job ? isJobPlanning(job.id) : false;
  const phase = deriveJobPhase(job, { running, planning });
  /* §4.1 — one action-state authority; the header and the blocked panel both
     render from it instead of re-deriving their own enabled conditions. */
  const actions = jobActions(job, { running, planning, liveRequests: activity.live.length });
  const neverRun = !!job && !running && !planning && !jobHasExecuted(job);
  const policy = job ? reviewPolicyOf(job.settings) : 'final-output';
  /* v6.6.3.1 Gate H — seal provable legacy artifact revisions once per project per session. */
  const sealedProjects = useRef(new Set<string>());
  useEffect(() => {
    if (!active) return;
    for (const p of projects) {
      if (sealedProjects.current.has(p.id) || !(p.artifacts ?? []).some(a => isInteractiveRef(a.ref))) continue;
      sealedProjects.current.add(p.id);
      void sealLegacyArtifactSnapshots(p.id);
    }
  }, [active, projects]);
  useEffect(() => { if (active) publishAppContext({ hubJobId: job?.id, repoRootId: job?.codeJob?.source?.kind === 'root' ? job.codeJob.source.rootId : undefined }); }, [active, job?.id, job?.codeJob?.source]);
  useEffect(() => {
    if (!active || phase !== 'awaiting-approval') return;
    const t = window.setTimeout(() => document.getElementById('hub-plan-ready')?.scrollIntoView({ behavior: 'smooth', block: 'nearest' }), 60);
    return () => window.clearTimeout(t);
  }, [active, phase, activeId]);
  const stage = (neverRun && preRunStage) ? preRunStage : stageForPhase(phase);
  const noJobs = jobsReady && jobs.length === 0;
  const blockedTasks = job?.tasks.filter(t => t.status === 'blocked') ?? [];
  /* v6.8.3.3 #6 — status pills derive from ONE place so a fact is shown once (presentation only; semantics unchanged). */
  const showBlockedChip = !running && blockedTasks.length > 0;
  const reviewLocked = !!job && phase === 'blocked' && !ownerReviewControlsAvailable(phase) && job.tasks.some(t => t.status === 'blocked' && (t.checkResults ?? []).some(r => !r.passed));
  const attentionTasks = (job?.tasks ?? []).filter(t => (t.status === 'review' || (t.status === 'blocked' && !showBlockedChip) || (t.pendingWrites ?? []).some(w => w.status === 'pending') || (t.pendingMemory ?? []).some(m => m.status === 'pending')));
  const applySelection = (next: MissionControlSelection) => {
    setActiveId(next.activeId); setDraftId(next.draftId); setComposing(next.composing); setNewJobMode(next.newJobMode);
    setPreRunStage(next.preRunStage as Stage | null); setRequestedTaskId(next.requestedTaskId); setOpenArtifactId(next.openArtifactId);
    setInspector(null); setSheet(null); setPlanNotice([]); setStageTab('artifact'); setView('job');
  };
  const selectJob = (id: string) => {
    const selected=jobs.find(j=>j.id===id),resume=!!selected&&shouldResumeHubDraft(selected);
    setNewJobMode(false); setComposing(resume);setDraftId(resume?id:null); setActiveId(id);
    setOpenArtifactId(null); setInspector(null); setRequestedTaskId(null); setPlanNotice([]);
  };
  const resolveApproval = (blocker:PlanApprovalBlocker) => {
    if(!blocker.ownerResolvable)return;
    setOpenArtifactId(null); setComposing(false); setPreRunStage('approve');
    if(blocker.resolver==='claims'){setView('board');setClaimFocus(blocker.claimId??null);return;}
    if(blocker.resolver==='crew'){setView('team');setCrewFocus(blocker.roleId??null);return;}
    setSheet({kind:'approval-resolver',blocker});
  };
  const openStage = (artifactId: string) => { setOpenArtifactId(artifactId); setStageTab('artifact'); };
  const selectStage = (s: Stage) => {
    if (!job || noJobs) return;
    if (neverRun && (s === 'draft' || s === 'team' || s === 'plan' || s === 'approve')) {
      setPreRunStage(s);
      if (s === 'draft') { setDraftId(job.id); setComposing(true); return; }
      setComposing(false); setDraftId(null);
      setView(s === 'team' ? 'team' : 'board');
      return;
    }
    if(s==='draft'){setSheet({kind:'draft-history'});return;}
    if (s === 'team') setView('team');
    else if (s === 'review') setView(job.summary ? 'board' : 'ledger');
    else setView('board');
  };

  // Tips tray — same slot every space publishes into.
  /* v6.1.2 — tips per TAB, not one panel for the whole space. The Hub is the
     most complicated surface in the app and it had a single paragraph; each
     view now explains the thing in front of you, and the composer explains what
     a job even is. */
  const tips = useMemo(() => {
    const which = composing || noJobs ? 'new' : view;
    if (which === 'new') {
      return (
        <div className="hub-tips">
          <div className="hub-tips-h">Starting a job</div>
          <p>A <strong>job</strong> is one goal, one project, and a crew of roles. Creating it costs nothing — the first paid click is <strong>Plan</strong>, and it tells you its price before you press it.</p>
          <ul>
            <li><strong>Preset</strong> fills the goal, the crew and the settings. The two <em>Smoke test</em> presets exist to prove the whole loop for pennies.</li>
            <li><strong>Files in scope</strong> starts empty on purpose. What you tick is sent on the first turn and is what the crew is billed to read; anything else it can ask for by name.</li>
            <li><strong>Output</strong> decides where writes land: the project&rsquo;s files (revisions, no card) or the repository (queued, approved one at a time, typechecked, rolled back if it fails).</li>
            <li><strong>After job</strong> chains: the previous job&rsquo;s review and results become context for this one.</li>
          </ul>
        </div>
      );
    }
    if (which === 'team') {
      return (
        <div className="hub-tips">
          <div className="hub-tips-h">The crew</div>
          <p>Each role binds one model, one dollar ceiling, one permission and the hosted tools its provider offers <em>for that model</em> — read from the registry, not a list somebody typed.</p>
          <ul>
            <li><strong>You choose who spends.</strong> The Lead plans and reviews; it never picks models or escalates to a bigger one.</li>
            <li>A role at its <strong>ceiling stops</strong>. It does not switch model and it does not borrow from another role.</li>
            <li><strong>May write</strong> is per role. Read-only roles are refused by name if they try, and told to report instead.</li>
            <li><strong>Contained code work</strong> uses LocAI&rsquo;s own workspace/file tools. It does not require Claude Computer. Computer and Browser remain human-in-the-loop and unavailable to unattended crews; Build Crew resilience changes recovery, not tool permission.</li>
            <li>Drag the <strong>⋮⋮ handle</strong> to reorder; press <strong>◆ Lead</strong> to move the lead role. One role and no Lead is fine — the goal becomes its task and no planning turn is bought.</li>
          </ul>
        </div>
      );
    }
    if (which === 'board') {
      return (
        <div className="hub-tips">
          <div className="hub-tips-h">The work</div>
          <p>Rows are roles, columns are status. Drag a card across rows to reassign it, across columns to change its state. Every card shows its estimate until the real number replaces it.</p>
          <ul>
            <li><strong>Review</strong> means a worker finished. With the review gate on, nothing that depends on it moves until you accept.</li>
            <li><strong>Blocked</strong> always carries a reason — a ceiling, a missing model, an error. Fix it and drag back to To&nbsp;do.</li>
            <li>A card in <strong>Doing</strong> names what is happening right now: thinking, the tool it called, or writing.</li>
            <li>Repository writes queue at the top of this tab. Read the <strong>◧ diff</strong> before Apply; a patch that fails <code>tsc</code> is restored and handed back to the crew.</li>
          </ul>
        </div>
      );
    }
    if (which === 'crew') {
      return (
        <div className="hub-tips">
          <div className="hub-tips-h">The room</div>
          <p>Everything each member was told and everything they are saying, live. Nobody here talks to anybody else: the Lead writes the tasks, and the app assembles each turn from the role&rsquo;s brief, the goal, the files in scope and the results it depends on.</p>
          <ul>
            <li><strong>What they were told</strong> opens that assembled prompt, verbatim.</li>
            <li>Tool calls appear inline as they happen, with their arguments.</li>
            <li><strong>waiting on…</strong> is the delegation: that task cannot start until those finish, and their results are pasted into its prompt when it does.</li>
          </ul>
        </div>
      );
    }
    return (
      <div className="hub-tips">
        <div className="hub-tips-h">The money</div>
        <p>Estimates are list-price arithmetic (never a model&rsquo;s guess) and are labelled <em>est.</em> Actuals come from the usage each provider returns.</p>
        <ul>
          <li>The filled bar is what a task cost; the dashed outline is what the estimate said. Past the outline is an overrun.</li>
          <li>Estimates assume reasoning tokens, which most current models spend and bill as output — that is why a plan quotes a range.</li>
          <li>The <strong>Global Ledger</strong> in the sidebar compares this against every other job, and shows cost per task class per model.</li>
        </ul>
      </div>
    );
  }, [composing, noJobs, view]);
  usePublishTips(`hub:${composing || noJobs ? 'new' : view}`, tips, active);
  /* v6.1.2 — the scoreboard rides the title row beside "Hub" and the tips pill.
     Published, not rendered here, because that row belongs to StudioRail. */
  /* v6.6.6.4 Gate B — THE MISSION CONTROL COMPOSITION. Identity + one state
     chip + compact stages on the row beside the "Mission Control" heading, the
     accepted scoreboard unchanged beneath. Replaces the sticky title row, the
     spend/metadata line and the full-width stage row. */
  usePublishBanner('hub', job && !composing && !noJobs ? (
    <div className="mc-compose" data-mission-compose>
      <div className="mc-identity" data-job-title-status>
        <input className="mc-job-title" value={job.name} aria-label="Job name" title="Rename the job" onChange={e => patchJob(job.id, { name: e.target.value })} />
        <span className="mc-where" title={job.consentAt ? `You approved this plan at ${new Date(job.consentAt).toLocaleString()}.` : undefined}>
          {project?.name ?? (job.projectId ? '(project missing)' : 'Standalone')}
          {(job.approvedRevision || job.planRevision) ? ` · plan r${job.approvedRevision ?? job.planRevision}` : ''}
          {job.ticketIds?.length ? ` · ${job.ticketIds.length} ticket${job.ticketIds.length === 1 ? '' : 's'}` : ''}
          {job.settings.output === 'repo' ? ' · → repository' : ''}
        </span>
        {benchmarkForJob(job) && <span className="hub-status hub-benchmark-chip" data-benchmark={benchmarkForJob(job)!.id} title={`Benchmark: ${benchmarkForJob(job)!.topology.shape}. Crew ${benchmarkForJob(job)!.crewSelection.replace('-', ' ')}.`}>Benchmark</span>}
        {/* v6.6.6.4 reissue — order: Job title → Standalone/Project → current state. */}
        <div className="mc-status-cluster"><MissionStateChip state={missionState(job, phase, planning, activity)} /></div>
        <div className="mc-stages" data-job-progress><StageStrip compact stage={stage} composing={false} reversible={neverRun} onSelect={selectStage} /></div>
      </div>
      <Scoreboard job={job} running={running} />
    </div>
  ) : (composing || noJobs || !job) ? (
    /* v6.6.6.5 Gate H — drafts and New Job use the SAME compact header-row lifecycle as existing jobs. */
    <div className="mc-compose" data-mission-compose data-draft-compose>
      <div className="mc-identity mc-draft-zones" data-job-title-status>
        {/* v6.6.6.9 final recovery F2 — three deliberate zones: identity · centered progress · actions on glass. */}
        <div className="mc-zone mc-zone--identity" data-zone="identity">
          <span className="mc-job-title mc-job-title--static">{(composing && job?.name) || 'New job'}</span>
          <span className="mc-where">Draft</span>
          <MissionStateChip state={{ kind: 'draft', label: 'Draft', detail: 'Not planned yet.' }} />
        </div>
        <div className="mc-stages mc-zone mc-zone--progress" data-zone="progress" data-job-progress><StageStrip compact stage={stage} composing={noJobs || newJobMode || !job} reversible={neverRun} onSelect={selectStage} /></div>
        {/* v6.6.6.6 Gate I1 — Discard draft from the INITIAL composer onward: a
            saved never-run draft is deleted (rail, workspace, pending handoff);
            an unsaved composer is reset and its pending handoff dropped. */}
        <div className="mc-zone mc-zone--actions" data-zone="actions">
        <DraftHeaderActions discardScope={draftId ? 'saved-draft' : 'composer'} onDiscard={() => {
          if (!window.confirm('Discard draft? Nothing has run. The draft and any pending handoff are deleted.')) return;
          const finish = () => { clearPendingHubSeed(); onSeedConsumed?.(); setComposerNonce(n => n + 1); applySelection({ ...NEW_JOB_SELECTION }); };
          if (draftId) void clearDraft(draftId).then(r => { if (r.ok) finish(); else window.alert(r.reason); });
          else finish();
        }} />
        </div>
      </div>
    </div>
  ) : null, active);

  const createFromComposer = useCallback((c: { name: string; goal: string; projectId: string; preset: JobPreset | null; crew: string[]; settings: Partial<JobSettings>; afterJobId?: string; replaceTeam?: boolean; sourceFiles?: PickedSourceFile[]; workspaceId?: string }) => {
    const j = { ...(draftId ? (jobs.find(x => x.id === draftId) ?? newJob(c.name, c.projectId, c.goal, c.settings)) : newJob(c.name, c.projectId, c.goal, c.settings)) };
    const existing = draftId ? jobs.find(x => x.id === draftId) : undefined;
    if (existing && existing.roles.length && !c.preset && !c.replaceTeam) {
      saveDraftFields(existing.id, c);
      setDraftId(null); setComposing(false); onSeedConsumed?.(); return;
    }
    let pendingRepairStage: { jobId: string; path: string; label: string } | null = null;
    let pendingRootStage: { jobId: string; rootId: string } | null = null;
    j.name = c.name.trim() || 'Untitled job'; j.projectId = c.projectId; j.goal = c.goal;
    j.settings = { ...j.settings, ...c.settings, ...withReviewPolicy(explicitReviewPolicy(c.settings) ?? reviewPolicyOf(j.settings)),
      /* v6.8.2.1 — Full Send armed in THIS Draft applies to THIS new job only (fresh timestamp; never carried by presets). */
      fullSend: c.settings.fullSend && !c.settings.fullSend.disarmedAt ? { ...c.settings.fullSend, armedAt: Date.now(), boundPlanFingerprint: undefined, confirmedAt: undefined } : undefined };
    if (!draftId && c.settings.containedSource && c.workspaceId) j.id = c.workspaceId;
    j.presetName = c.preset?.name; j.benchmarkId = c.preset?.benchmark; j.afterJobId = c.afterJobId;
    /* §A10 — creation goes through the same transition as the selector, so a
       job cannot be created standalone by one rule and edited by another. */
    {
      const binding = bindJobToProject(j.settings, c.projectId ? (projects.find(p => p.id === c.projectId) ?? null) : null);
      j.projectId = binding.projectId; j.workspaceKind = binding.workspaceKind;
      j.settings = { ...j.settings, ...binding.settings };
    }
    j.roles = c.crew.map(name => presets.roles.find(r => r.name === name)).filter((r): r is NonNullable<typeof r> => !!r)
      .map(p => roleFromPreset(p, defaultTextModel(p.provider, catalogs[p.provider])));
    /* v6.6.3 — routed tickets, contained code jobs, audit presets and
       Roundtable-sourced design files. */
    if (seed?.ticketIds?.length) j.ticketIds = [...new Set(seed.ticketIds)];
    if (seed?.workContext) j.workContext = seed.workContext;
    /* v6.6.6.9 WS-E3 — the Roundtable's owner-selected handoff survives into the job (and its planner). */
    if (seed?.roundtableHandoff) j.roundtableHandoff = seed.roundtableHandoff;
    /* ── §1.2/§1.3/§1.4 (recovery) — A REPAIR JOB IS BORN BOUND ────────────
       The structured packet, the frozen plan the failed run was graded
       against, and the CONTAINED WORKSPACE holding the exact failed candidate
       all land on the job at creation. Nothing here asks the owner to reattach
       a plan or re-stage a candidate, and nothing reconstructs either from
       prose. */
    if (seed?.repairPacket) {
      j.repairContext = seed.repairPacket;
      if (seed.buildPlan) j.settings = { ...j.settings, buildPlan: seed.buildPlan };
      /* ── §1 (recovery) — LINEAGE WITHOUT COLLIDING IDENTITY ──────────────
         An earlier version did `j.id = seed.candidateWorkspaceId`, which gave
         the repair job the SAME id as the job it repairs: two Hub jobs, one
         identity, one contained workspace they would both write. Lineage is
         carried by STAGING FROM the failed candidate, never by impersonating
         it. The repair job keeps its own id and its own workspace, and its
         base snapshot is a copy of exactly what failed.

         Both cases resolve to the same mechanism: a contained Build From Plan
         workspace stages from that workspace's repo; an externally staged
         candidate stages from the file the run recorded. */
      const lineagePath = seed.candidateWorkspaceId
        ? `.locai/code-workspaces/${seed.candidateWorkspaceId}/repo`
        : seed.candidateSourcePath;
      if (lineagePath) {
        j.codeJob = { mode: 'fix', source: { kind: 'zip', name: seed.repairPacket.candidate.label } };
        j.settings = { ...j.settings, output: 'job', maxRepairs: j.settings.maxRepairs || 2 };
        pendingRepairStage = { jobId: j.id, path: lineagePath, label: seed.repairPacket.candidate.label };
      }
    }
    if (seed?.repoRootId || c.preset?.repoAudit) {
      const rootId = seed?.repoRootId ?? 'self';
      j.codeJob = { mode: c.preset?.repoAudit ? 'audit' : 'fix', source: { kind: 'root', rootId }, targetVersion: seed?.releaseBucket, staging: { startedAt: Date.now() } };
      j.settings = { ...j.settings, output: 'job', maxRepairs: j.settings.maxRepairs || 2 };
      pendingRootStage = { jobId: j.id, rootId };
    }
    if (c.settings.containedSource) {
      const source = c.settings.containedSource;
      j.codeJob = {
        mode: 'fix',
        source: source.kind === 'prepared'
          /* §3 — the real root id, never the display label. */
          ? { kind: 'root', rootId: source.rootId ?? source.label }
          : { kind: 'zip', name: source.label },
        staged: source.fingerprint
          ? { at: Date.now(), baseFingerprint: source.fingerprint, files: source.files, label: source.label }
          : undefined,
      };
      j.settings = { ...j.settings, maxRepairs: j.settings.maxRepairs || 2 };
    }
    const seedCaptured = Array.isArray(seed?.files) ? (seed!.files as Array<string | { name: string; text: string; provenance?: SourceCapture }>).filter((f): f is { name: string; text: string; provenance: SourceCapture } => typeof f !== 'string' && !!f.provenance) : [];
    const captured = [...(c.sourceFiles ?? []), ...seedCaptured];
    if (captured.length) {
      /* Gate G — exact provenance: ids, bytes, sha256, capture time. The job
         keeps its own immutable copy (job input files) and workers read it
         with read_file; the goal carries only a bounded preview. */
      j.sourceProvenance = captured.map(f => ({ ...f.provenance }));
    }
    if (c.sourceFiles?.length) {
      const budget = 12_000;
      let used = 0;
      const blocks = c.sourceFiles.map(f => {
        const text = f.text.slice(0, Math.max(0, budget - used));
        used += text.length;
        return `### ${f.name} (Roundtable, sha256 ${f.provenance.sha256.slice(0, 12)}, ${f.provenance.bytes} bytes)\n${text}${text.length < f.text.length ? '\n[preview truncated — read the full file with read_file]' : ''}`;
      });
      j.goal = `${j.goal}\n\nSUPPLIED DESIGN FILES (immutable copies captured at job creation; read them in full with read_file):\n\n${blocks.join('\n\n')}`;
      for (const f of c.sourceFiles) void putJobFile(j.id, { name: f.name, text: f.text, role: 'input' });
    }
    setJobs(prev => draftId ? prev.map(x => x.id === draftId ? j : x) : [...prev, j]);
    if (!draftId) emitHubEvent(j.id, 'job.created', { reason: c.preset?.name ? `from ${c.preset.name}` : 'composer' });
    /* §1.3 — the fixed copy is built from the exact failed candidate. This
       crosses the launcher, so it runs after the job exists; the job records
       the outcome either way rather than pretending it is staged. */
    if (pendingRepairStage) {
      const stage = pendingRepairStage;
      void healStageFromPath(stage.jobId, stage.path, stage.label).then(r => {
        const ok = (r as { ok?: boolean }).ok === true;
        patchJob(stage.jobId, prev => ok
          ? { codeJob: { ...prev.codeJob!, staged: { at: Date.now(), baseFingerprint: String((r as { baseFingerprint?: string }).baseFingerprint ?? ''), files: Number((r as { files?: number }).files ?? 0), label: stage.label } } }
          : {});
        logJob(stage.jobId, {
          kind: ok ? 'info' : 'error',
          text: ok
            ? `Staged the failed candidate ${stage.label} from ${stage.path} as this repair job's contained copy.`
            : `The failed candidate could not be staged from ${stage.path}: ${String((r as { error?: string }).error ?? 'unknown error')}. Attach it as a Repository source to repair this run.`,
        });
      });
    }
    if (pendingRootStage) {
      const stage = pendingRootStage;
      void healStageRoot(stage.jobId, stage.rootId, true).then(r => {
        const ok = (r as { ok?: boolean }).ok !== false;
        patchJob(stage.jobId, prev => ({
          codeJob: {
            ...prev.codeJob!,
            staging: ok ? undefined : { startedAt: prev.codeJob?.staging?.startedAt ?? Date.now(), error: String((r as { error?: string }).error ?? 'Staging failed.') },
            staged: ok ? { at: Date.now(), baseFingerprint: String((r as { baseFingerprint?: string; fingerprint?: string }).baseFingerprint ?? (r as { fingerprint?: string }).fingerprint ?? ''), files: Number((r as { files?: number }).files ?? 0), label: stage.rootId } : prev.codeJob?.staged,
          },
        }));
        logJob(stage.jobId, { kind: ok ? 'info' : 'error', text: ok ? `Staged repository “${stage.rootId}” into this job's contained workspace. The original was not modified.` : `Contained staging failed: ${String((r as { error?: string }).error ?? 'unknown error')}. Restage from the Code workspace panel before planning.` });
      }).catch(error => {
        patchJob(stage.jobId, prev => ({ codeJob: { ...prev.codeJob!, staging: { startedAt: prev.codeJob?.staging?.startedAt ?? Date.now(), error: error instanceof Error ? error.message : String(error) } } }));
      });
    }
    for (const id of j.ticketIds ?? []) linkTicketToJob(id, j.id);
    refreshEstimate(j.id);
    if (seed && Array.isArray(seed.files)) {
      for (const f of seed.files) {
        if (typeof f === 'string') continue;
        void putJobFile(j.id, { name: f.name, text: f.text, role: 'input' });
      }
      if (seed.files.length) void appendJobMemory(j.id, 'Seeded files from handoff.');
    }
    setNewJobMode(false); setActiveId(j.id); setDraftId(null); setComposing(false); setView('team');
    onSeedConsumed?.();
  }, [presets.roles, catalogs, onSeedConsumed, draftId, jobs, seed]);

  const renderArtifactResult = (r: ReturnType<typeof jobArtifactRecords>[number], actionsOnly = false) => {
    if (!job) return null;
    const readiness = artifactReviewReadiness(job, r, { running: running || planning });
    const owner = readiness.producer;
    const settledRun = !running && !planning;
    const canRevise = settledRun && !!owner && r.acceptance !== 'accepted' && owner.status !== 'todo' && owner.status !== 'doing';
    const vvTask = readiness.verifiers[readiness.verifiers.length - 1];
    const vvLine = r.vv ? ` · V&V ${r.vv.toUpperCase()}${r.vvModel ? ` (${r.vvModel})` : ''}` : vvTask ? ` · ${vvLabel(vvTask)}` : '';
    const accepted = r.acceptance === 'accepted';
    const detChecks = owner?.checkResults?.length ? `LocAI checks ${owner.checkResults.filter(c => c.passed).length}/${owner.checkResults.length}` : undefined;
    return (
      <div key={r.id}>
        <ArtifactResultCard actionsOnly={actionsOnly} hideActions={!actionsOnly}
          title={r.title}
          revision={r.revision}
          builder={r.model}
          verifier={detChecks ? `${detChecks}${vvLine}` : vvLine ? vvLine.slice(3) : undefined}
          spend={spendLine(job, owner?.id) ?? artifactLineageSpend(job, owner?.id)}
          state={r.acceptance === 'accepted' && job.ownerVerificationExceptions?.some(e=>e.artifactId===r.id&&e.revision===r.revision) ? 'Owner accepted · verification exceptions' : r.acceptance === 'accepted' ? `Accepted${r.acceptedDespiteWarning ? ' despite warnings' : ''}` : artifactStageLabel(readiness, policy)}
          runnable
          onOpen={undefined}
          onInspect={() => setInspector({ artifactId: r.id, tab: 'files' })}
          onVerify={() => setInspector({ artifactId: r.id, tab: 'verification' })}
          onLineage={() => setInspector({ artifactId: r.id, tab: 'lineage' })}
          onAccept={!accepted && readiness.ready && settledRun ? () => { acceptArtifact(job.id, r.id); } : undefined}
          extra={<>{actionsOnly && !openArtifactId && <HubArtifactOpen job={job} project={project} record={r} onOpen={() => openStage(r.id)} />}{settledRun ? <>
            {!accepted && (readiness.canAcceptWithExceptions || ownerExceptionFinalization(job,r).eligible) && <button className="btn btn-ghost" onClick={()=>setSheet({kind:"verification-exceptions",artifactId:r.id})}>Accept with verification exceptions</button>}
            {(accepted || isHistoricalJob(job)) && <>
            <MissionActionButton className="btn btn-ghost" onClick={() => setSheet({ kind: 'follow-up', mode: 'revision', artifactId: r.id })} title={`New linked job that produces r${r.revision + 1}. r${r.revision} stays accepted.`}>Create revision</MissionActionButton>

          </>}</> : undefined}</>}
          onRevise={canRevise && !accepted && !isHistoricalJob(job) ? () => {
            const vv = readiness.verifiers.filter(v => v.modelVerdict && v.modelVerdict !== 'pass').map(v => `V&V (${v.title}) said:\n${(v.result ?? '').slice(-1500)}`).join('\n\n');
            const failed = (owner?.checkResults ?? []).filter(c => !c.passed).map(c => `- ${c.detail}`).join('\n');
            const seed = [failed ? `Failed checks:\n${failed}` : '', vv].filter(Boolean).join('\n\n');
            const feedback = window.prompt(`What should change in ${r.title}?\n\nLocAI will re-run ${owner!.title} and every task after it under your standing consent (paid).`, seed);
            if (feedback === null) return;
            if (requestArtifactRevision(job.id, r.id, feedback) && canContinueJob(job.id)) window.setTimeout(() => void runJob(engine, job.id), 0);
          } : undefined}
        />
        {!actionsOnly && r.acceptance !== 'accepted' && readiness.reasons.length > 0 && (
          <div className="hub-fine" role="status" style={{ margin: '2px 0 6px 4px' }}>
            {/* v6.8.3.3 #6 — the first reason stays visible; the rest are one click away (every reason kept). */}
            {readiness.reasons[0]}
            {readiness.reasons.length > 1 && <details className="hub-reasons-more" data-readiness-more><summary>{readiness.reasons.length - 1} more reason{readiness.reasons.length === 2 ? '' : 's'}</summary>{readiness.reasons.slice(1).join(' ')}</details>}
            {!readiness.canAcceptWithExceptions && !ownerExceptionFinalization(job,r).eligible && settledRun && <ExceptionEligibilityWhy job={job} artifact={r} />}
            {readiness.canAcceptDespiteWarning && settledRun && (
              <button className="btn btn-ghost" style={{ marginLeft: 8 }} onClick={() => {
                if (window.confirm(`Accept ${r.title} despite: ${readiness.reasons.join(' ')}\n\nThe warning stays on the record.`)) acceptArtifact(job.id, r.id, { despiteWarning: true });
              }}>Accept despite warning</button>
            )}
          </div>
        )}
        {accepted && followUpsOf(job.id).length > 0 && <div className="hub-fine" style={{ margin: '2px 0 6px 4px' }}>Follow-ups: {followUpsOf(job.id).map(f => <button key={f.id} className="btn btn-ghost hub-link" onClick={() => selectJob(f.id)}>{f.name}</button>)}</div>}
        {r.acceptance !== 'accepted' && readiness.ready && policy !== 'off' && <div className="hub-fine" style={{ margin: '2px 0 6px 4px' }}>Deterministic checks passed{r.vv ? `, V&V ${r.vv}` : ''}. Open the artifact, then Accept or Request revision.</div>}
      </div>
    );

  };

  return (
    <div className={`hub ${active ? '' : 'hub-inactive'}`} data-workspace-root="hub">
      <aside className="hub-jobs">
        <button className="btn btn-primary" style={{ width: '100%', marginBottom: 8 }} onClick={beginDraft} title="Create a persistent draft, then configure its goal, Project, crew and settings.">＋ New job</button>
        <div className="hub-kicker">Jobs <Tip text="A job is one goal, one project, one crew. Never-run drafts can be deleted; executed jobs are archived, never deleted, so their artifacts, spend and evidence stay inspectable." /></div>
        {(() => {
          const groups = groupJobsForRail(jobs);
          const row = (j: HubJob) => {
            const ph = deriveJobPhase(j, { running: isJobRunning(j.id), planning: isJobPlanning(j.id) });
            const executed = jobHasExecuted(j);
            return (
              <div key={j.id} className={`hub-job ${j.id === activeId && !newJobMode ? 'active' : ''} ${j.archivedAt ? 'archived' : ''}`} onClick={() => selectJob(j.id)} title={`${j.goal.slice(0, 160)}${j.goal.length > 160 ? '…' : ''}`}>
                <span className={`hub-dot s-${ph}`} aria-hidden />
                <span className="hub-job-name">{j.name}</span>
                {waitingOnOwner(j).any && <WaitingMark className="in-list" />}
                {draftClearBlockers(j).length === 0 && (
                  <button className="hub-job-x" data-discard-draft-rail title="Discard draft — this never-run draft is deleted and does not come back" onClick={e => {
                    e.stopPropagation();
                    if (!window.confirm(`Discard draft “${j.name}”? It has never run. The draft, its workspace and any pending handoff are deleted.`)) return;
                    const wasActive = j.id === activeId;
                    void clearDraft(j.id).then(r => { if (r.ok && wasActive) applySelection({ ...NEW_JOB_SELECTION }); });
                  }}>✕</button>
                )}
                {executed && canArchiveJob(j) && (
                  <button className="hub-job-x" title="Archive — keeps artifacts, spend, verification, outcomes and telemetry" onClick={e => { e.stopPropagation(); archiveJob(j.id); }}>⌫</button>
                )}
                <span className="hub-job-meta">{j.objectiveDisposition === 'rejected' ? 'Rejected' : ph.replace(/-/g, ' ')} · {spendTruthLabel(jobSpendTruth(j))}{j.estimate.job > 0 && j.status !== 'done' ? ` · ${jobEstShort(j)}` : ''}</span>
              </div>
            );
          };
          return (
            <>
              <div className="hub-kicker hub-rail-group">Active <span className="hub-count">{groups.active.length}</span></div>
              {groups.active.map(row)}
              {!groups.active.length && jobs.length > 0 && <div className="hub-empty small">Nothing in flight.</div>}
              {groups.recent.length > 0 && <>
                <div className="hub-kicker hub-rail-group">Recent <span className="hub-count">{groups.recent.length}</span></div>
                {groups.recent.map(row)}
              </>}
              {groups.archive.length > 0 && <>
                <button className="hub-kicker hub-rail-group hub-rail-toggle" aria-expanded={showArchive} onClick={() => setShowArchive(v => !v)}>
                  {showArchive ? '▾' : '▸'} Archive <span className="hub-count">{groups.archive.length}</span>
                </button>
                {showArchive && groups.archive.map(row)}
              </>}
            </>
          );
        })()}
        {noJobs && <div className="hub-empty small">No jobs yet.</div>}
      </aside>

      <section className="hub-main" data-workspace-scroll>
        {/* v6.6.6.5 Gate H — the legacy full-width draft strip is gone; drafts use the compact header-row lifecycle (banner). */}
        <IntegrationBatchCards jobs={jobs} onOpenJob={selectJob} rolePresets={presets.roles} catalogs={catalogs} />
        {(composing || noJobs || !job) ? (
          <Composer key={`${draftId ?? `seed:${seed?.name ?? "new"}`}:${composerNonce}`} projects={projects} presets={presets.jobs} rolePresets={presets.roles} catalogs={catalogs} connections={connections} jobs={jobs} seed={seed ?? null}
            draft={draftId ? jobs.find(j => j.id === draftId) ?? null : null}
            onCreate={createFromComposer} onCancel={jobs.length ? () => {
              setDraftId(null); setComposing(false); onSeedConsumed?.();
            } : undefined} onEditTeam={() => { setDraftId(null); setComposing(false); setView('team'); setPreRunStage('team'); }} onNavigate={onNavigate} />
        ) : (
          <>
            {job.workContext?.repairBundle && !job.codeJob?.staged && (
              <div className="hub-preflight" role="status" data-repair-staging>
                <strong>{job.codeJob?.staging?.error ? 'Contained staging blocked' : 'Staging Repair Bundle repository…'}</strong>
                <span>{job.codeJob?.staging?.error ?? 'Plan stays disabled until the fixed copy is ready. The original repository is never written.'}</span>
                <small>{job.workContext.repairBundle.selectedTicketIds.length} ticket{job.workContext.repairBundle.selectedTicketIds.length === 1 ? '' : 's'} · repository {job.workContext.repairBundle.repoRootId}</small>
              </div>
            )}
            {preflightHubJob(job, project).length > 0 && (
              <details className="hub-preflight is-disclosure">
                <summary>Local preflight · {preflightHubJob(job, project).length} requirement{preflightHubJob(job, project).length===1?'':'s'} · provider calls blocked</summary>
                {preflightHubJob(job, project).map(issue => <span key={issue.code}>{issue.message}</span>)}
                <small>No provider call will run until these are resolved.</small>
              </details>
            )}
            <div className="hub-job-sticky hub-actions-bar" data-job-sticky-header>
            <header className="hub-head" data-job-actions>
              {/* v6.6.6.4 Gate B — the former full-width bands, as compact chips.
                  Each popover holds the SAME content and actions the band had. */}
              <nav className="hub-tabs" role="tablist" aria-label="Mission navigation" data-mission-navigation>
                {(['job', 'board', 'crew', 'ledger'] as const).map(v => (
                  <button key={v} role="tab" aria-selected={view === v} className={`hub-tab ${view === v && !openArtifactId ? 'active' : ''}`} onClick={() => { setOpenArtifactId(null); setView(v); }}
                    title={v === 'job' ? 'The whole conversation, in order: the brief, the plan, every turn, every check and everything you said'
                      : v === 'board' ? 'The work: tasks by role and status, dependencies, timeline, log'
                        : v === 'crew' ? 'The room: exactly what each member was told and what they are saying, as it happens'
                          : 'The money: every charge, per role and per task, against the estimate'}>
                    {v === 'job' ? 'Job' : v === 'board' ? 'Board' : v === 'crew' ? 'Crew' : 'Ledger'}
                    {v === 'crew' && waitingOnOwner(job).any && <WaitingMark count={waitingOnOwner(job).questions.length} className="in-tab" />}
                    {v === 'crew' && job.tasks.some(t => t.status === 'doing') && <span className="hub-tab-live" aria-hidden />}
                  </button>
                ))}
              {/* Team stays a tab, last and quieter, until Gate 4 turns it into a sheet. */}<button type="button" role="tab" aria-selected={view === 'team'} className={`hub-tab hub-tab-team ${view === 'team' && !openArtifactId ? 'active' : ''}`} data-open-team onClick={() => { setOpenArtifactId(null); setView('team'); }} title="Roles: who does what, on which model, with what ceiling and tools">Team</button>
              </nav>
              <div className="hub-head-r" data-mission-actions>
                {/* v6.6.6.4 Gate C — only a never-run draft; the reason it is
                    absent otherwise lives in jobActions().clearDraft. */}
                {actions.clearDraft.available && (
                  <MissionActionButton className="btn btn-ghost" data-discard-draft disabled={!actions.clearDraft.enabled}
                    title="Discard this never-run draft and return to a clean New Job. Other jobs, Project files, spend and telemetry are untouched."
                    onClick={() => { if (!window.confirm(`Discard draft “${job.name}”? It has never run. The draft, its workspace and any pending handoff are deleted.`)) return; void clearDraft(job.id).then(r => { if (r.ok) applySelection({ ...NEW_JOB_SELECTION }); else window.alert(r.reason); }); }}>
                    Discard draft
                  </MissionActionButton>
                )}
                {neverRun && job.tasks.length > 0 && (
                  <MissionActionButton className="btn btn-ghost" data-start-over title="Nothing has executed yet. Start over clears the plan and approval; it keeps Project, audio and repository inputs, which Draft shows so you can remove them explicitly."
                    onClick={() => { resetScratchJobToDraft(job.id); setPreRunStage('draft'); setDraftId(job.id); setComposing(true); }}>Start over</MissionActionButton>
                )}
                {(() => {
                  const records = jobArtifactRecords(job);
                  const record = records.find(r => r.id === (openArtifactId ?? contextArtifactId)) ?? records[0];
                  return record ? <div className="hub-artifact-context" data-contextual-artifact-actions={record.id}>
                    {records.length > 1 && <label className="hub-artifact-select">Artifact <select aria-label="Artifact action target" value={record.id} disabled={!!openArtifactId} onChange={e => setContextArtifactId(e.target.value)}>{records.map(r => <option key={r.id} value={r.id}>{r.title} · r{r.revision}</option>)}</select></label>}
                    {renderArtifactResult(record, true)}
                  </div> : null;
                })()}
                {!running && !planning && (job.status === 'done' || isHistoricalJob(job) || jobArtifactRecords(job).some(r => r.acceptance === 'accepted')) && <MissionActionButton className="btn btn-ghost" onClick={() => setSheet({ kind: 'follow-up', mode: 'chain' })} title="Create a new linked job. This job, revisions and spend stay unchanged.">Chain a job</MissionActionButton>}
                <MissionActionButton className="btn btn-ghost" onClick={() => setSheet({ kind: 'diagnostics' })} title="Export a local diagnostics bundle (safe or full). You can dismiss without exporting.">⇩ Diagnostics</MissionActionButton>
                {job.archivedAt
                  ? <MissionActionButton className="btn btn-ghost" onClick={() => unarchiveJob(job.id)} title="Return this job to the Recent rail.">Unarchive</MissionActionButton>
                  : canArchiveJob(job) && job.status !== 'running' && <MissionActionButton className="btn btn-ghost" onClick={() => archiveJob(job.id)} title="Move to Archive. Artifacts, spend, verification, outcomes, diagnostics and telemetry are all kept.">Archive</MissionActionButton>}
            {!running&&!planning&&job.status!=='done'&&job.tasks.length>0&&<span className="hub-revise-actions" role="group" aria-label="Revise job"><MissionActionButton className="btn btn-ghost" data-return-to-draft disabled={!!job.ownerStoppedAt} title={job.ownerStoppedAt?'Reopen before revising this job':'Clears approval; paid spend, receipts and history are retained. Nothing reruns.'} onClick={()=>{const r=returnJobToDraft(job.id);if(!r.ok){window.alert(r.reason);return;}setDraftId(job.id);setComposing(true);setPreRunStage('draft');}}>Revise setup</MissionActionButton><MissionActionButton className="btn btn-ghost" data-return-to-plan disabled={!!job.ownerStoppedAt} title={job.ownerStoppedAt?'Reopen before revising this job':'Clears approval; paid spend, receipts and history are retained. Nothing reruns.'} onClick={()=>{const r=returnJobToPlan(job.id);if(!r.ok){window.alert(r.reason);return;}setComposing(false);setView('board');setPreRunStage('plan');;setSheet({kind:'revise-intent'})}}>Revise plan</MissionActionButton></span>}
                {/* v6.6.6.6 Gate H1 — approved work is scheduled but nothing is live yet:
                    Stop sits BESIDE Run (it never replaces it). */}
                {!running && !planning && actions.stop.available && (
                  <MissionActionButton className="btn btn-ghost" data-stop-job data-stop-scheduled
                    title="Stop the approved work before it starts. Tasks, evidence and artifacts are kept; Reopen to continue."
                    onClick={() => { const r = stopJobByOwner(job.id); if (!r.ok) window.alert(r.reason); }}>■ Stop job</MissionActionButton>
                )}
                {running || planning
                  ? <MissionActionButton className="btn btn-danger" data-stop-job onClick={() => { if (planning) { stopJob(job.id); return; } const r = stopJobByOwner(job.id); if (!r.ok) window.alert(r.reason); }}
                      title={planning ? 'Cancel the Lead\'s planning turn.' : 'Abort every in-flight turn now and stop the job. Tokens already spent are spent; tasks, evidence and artifacts are kept.'}>■ {planning ? 'Cancel planning' : 'Stop job'}</MissionActionButton>
                  : actions.reopen.available
                    ? (
                      <MissionActionButton className="btn btn-primary" data-reopen-job
                        title="Return this stopped job to a plan you can approve. Nothing runs until you approve it."
                        onClick={() => { const r = reopenStoppedJob(job.id); if (!r.ok) window.alert(r.reason); else { setView('board'); setPreRunStage('plan'); } }}>
                        ↻ Reopen job
                      </MissionActionButton>
                    )
                  : job.planStale && job.tasks.length > 0
                    ? <>
                        <MissionActionButton className="btn btn-ghost" onClick={() => setSheet({ kind: 'regenerate' })} title="A paid Lead turn that may rewrite every task, including your edits.">↻ Regenerate with Lead</MissionActionButton>
                        <MissionActionButton className="btn btn-primary" onClick={() => {
                          const res = savePlanEdits(job.id);
                          setPlanNotice(res.ok ? [] : res.problems.map(p => p.message));
                          if (res.needsReconcile) setSheet({ kind: 'revise-intent', reconcile: res.needsReconcile.reasons });
                          setOpenArtifactId(null); setView('board');
                        }} title="Keep exactly what you edited. No Lead call, no cost. Approval is required again.">✓ Save Plan</MissionActionButton>
                      </>
                  : job.planStale
                    ? <MissionActionButton className="btn btn-primary" onClick={() => { setView('board'); void planJob(engine, job.id); }} title="Plan from the edited goal, crew and settings. No work runs until you approve it.">◆ Plan with Lead</MissionActionButton>
                  : phase === 'awaiting-approval'
                    ? (() => {
                      /* §6.3 — Approve Plan is UNAVAILABLE while required release
                         claims remain unmapped. The button says which claim is
                         missing rather than going grey without a reason. */
                      const blockers = planApprovalBlockers(job);
                      return (
                        <><MissionActionButton className="btn btn-primary" data-approve-plan disabled={blockers.length > 0}
                          onClick={() => { if(approvePlanRevision(job.id)) void runJob(engine, job.id); }}
                          title={blockers.length
                            ? `Approval blocked: ${blockers.map(b=>b.message).join(' ')}`
                            : `Approve this plan and run it under standing consent. ${job.estimate.detail?.label ?? `Estimated ${fmtUsd(job.estimate.job)}`} at list price.`}>
                          {blockers.length
                            ? `Approve & run · ${blockers.length} blocker${blockers.length===1?'':'s'}`
                            : `✓ Approve & run · ${jobEstShort(job)}${job.settings.fullSend && !job.settings.fullSend.disarmedAt ? (job.settings.fullSend.uncapped ? ' · 🤘 Full Send (no hard stop)' : ' · 🤘 Full Send') : ''}`}
                        </MissionActionButton></>
                      );
                    })()
                    : job.consentAt && job.status !== 'done' && job.tasks.some(t => t.status === 'todo')
                      ? (() => {
                        /* ⚠️ §2.4/§4.4 — `todo` IS NOT RUNNABLE.
                           This summed EVERY todo task and offered to run them.
                           In the tablature smoke task 1 blocked and tasks 2–3
                           sat behind it, so the header advertised
                           `Run · est $0.21` for work that could not start.
                           The estimate and the offer now come from the same
                           dependency rules the scheduler uses. */
                        const runnable = runnableTasks(job);
                        const totalEstimate = runnable.reduce((sum, t) => sum + (t.estimateUsd ?? Number.NaN), 0);
                        const est = Number.isFinite(totalEstimate) && totalEstimate > 0 ? fmtUsd(totalEstimate) : 'Estimate pending';
                        if (!actions.run.available) {
                          return (
                            <MissionActionButton className="btn btn-ghost" data-run-blocked disabled title={actions.run.reason}>
                              {actions.blockers.length
                                ? `Resolve ${actions.blockers.length} blocked task${actions.blockers.length === 1 ? '' : 's'}`
                                : 'Nothing to run'}
                            </MissionActionButton>
                          );
                        }
                        return (
                          <MissionActionButton className="btn btn-primary" data-run-job onClick={() => void runJob(engine, job.id)}
                            title={`Continue under the existing consent: ${runnable.length} runnable task${runnable.length === 1 ? '' : 's'}, est ${est}.`}>
                            {job.status === 'stopped' && !job.ownerStoppedAt ? '▶ Resume' : '▶ Run'} {runnable.length} task{runnable.length === 1 ? '' : 's'} · est {est}
                          </MissionActionButton>
                        );
                      })()
                      : job.status !== 'done' && reviewNextAction(job)
                        ? (() => {
                          /* v6.8.2.1 Lane B §no_replan_review_actions — in Review the primary action is the ACTUAL next step.
                             The generic paid "◆ Plan" fallthrough below is unreachable while any task awaits review. */
                          const next = reviewNextAction(job)!;
                          const task = job.tasks.find(t => t.id === next.taskId)!;
                          return <>
                            <MissionActionButton className="btn btn-primary" data-review-action={next.kind} title={next.title}
                              onClick={() => { if (next.kind === 'accept') { acceptTask(job.id, next.taskId); } else { setView('board'); setRequestedTaskId(next.taskId); } }}>
                              {next.label}
                            </MissionActionButton>
                            {next.kind === 'review-verification' && effectiveChecks(job, task).length > 0 && (
                              <MissionActionButton className="btn btn-ghost" data-verify-saved title="Re-run deterministic checks on the saved output. No model is called; criteria that need a reviewer stay unresolved."
                                onClick={() => void verifySavedOutput(job.id, next.taskId)}>Verify saved output · $0</MissionActionButton>
                            )}
                          </>;
                        })()
                      : job.status === 'done'
                        ? null
                        : (() => {
                      /* v6.1.2 — one role means no planning turn at all, and the
                         button says so instead of quoting a price for nothing. */
                      const direct = canPlanDirectly(job);
                      const noLead = !direct && !job.roles.some(r => r.kind === 'lead');
                      const range = planRange(job);
                      return (
                        <MissionActionButton className="btn btn-primary" disabled={noLead || preflightHubJob(job, project).length > 0}
                          onClick={() => { setView('board'); void planJob(engine, job.id); }}
                          title={noLead
                            ? 'More than one role and no Lead: press ◆ Lead on the role that should assign the work.'
                            : direct
                              ? 'The sole role plans the work and success criteria. Behavioral criteria buy a separate source-blind verifier turn.'
                              : `Plan and independent verifier scripts. Estimated ${fmtUsd(range.low)}–${fmtUsd(range.high)} at list price: the spread is whether the Lead reads the files it is shown, and how much it thinks. Tasks land on the board and nothing else runs until you approve.`}>
                          {noLead ? '◆ Plan · needs a Lead' : `◆ Plan · est ${fmtUsd(range.low)}–${fmtUsd(range.high)}`}
                        </MissionActionButton>
                      );
                    })()}
              </div>
              {/* v6.8.3.3 #5 — ONE toolbar row: navigation · context pills · commands. The pills sit between the tabs and
                  the commands (flex order puts commands last) and the row wraps gracefully when narrow. */}
              <div className="hub-head-l mc-chips" data-context-chips>
                {/* v6.6.6.9 final recovery A3 — "Needs review" is ACTIONABLE: the owner decides before any Lead review. */}
                {phase === 'needs-review' && job.finalReview && (
                  <ContextChip id="owner-decision" size="form" tone="review" label="Needs your review" defaultOpen>
                    <OwnerDecisionPanel hideOpenAction job={job} engine={engine} artifactOpen={!!openArtifactId} onOpenArtifact={id => setOpenArtifactId(id)} />
                  </ContextChip>
                )}
                {/* v6.8.3.3 #6 — the locked-review explanation lives in the Blocked pill (same panel, same facts) instead of a
                    second, default-open pill over the result card. It keeps its own pill only when Blocked is not shown. */}
                {reviewLocked && !showBlockedChip && (
                  <ContextChip id="review-locked" tone="review" label="Owner review locked until verification passes">
                    <OwnerReviewLockedPanel job={job} />
                  </ContextChip>
                )}
                {phase === 'review-required' && job.closingReviewDeferred && (
                  <ContextChip id="review-deferred" tone="review" label="Closing review not run" defaultOpen>
                    <div className="mc-pop-body" data-review-deferred>
                      <p className="hub-fine">{job.closingReviewDeferred.reason}</p>
                      <div className="wq-actions">
                        <button type="button" className="btn btn-primary btn-sm" data-run-deferred-review onClick={() => void runDeferredClosingReview(engine, job.id)} title="One paid Lead turn reviewing the recovered output.">Run closing review</button>
                        <button type="button" className="btn btn-ghost btn-sm" data-accept-without-review onClick={() => acceptWithoutClosingReview(job.id)}>Accept without review</button>
                      </div>
                    </div>
                  </ContextChip>
                )}
                {phase === 'review-required' && job.closingReview && (
                  <ContextChip id="review-required" size="form" tone="review" label="Review required" count={job.closingReview.defects.length} defaultOpen>
                    <ReviewRequiredPanel job={job} onReturnToPlan={() => { const r = returnJobToPlan(job.id); if (!r.ok) { window.alert(r.reason); return; } setComposing(false); setView('board'); setPreRunStage('plan'); }} />
                  </ContextChip>
                )}
                {phase === 'awaiting-approval' && !job.planStale && (
                  <HubPlanActionRow job={job} catalogs={catalogs as unknown as Record<string,Array<{id:string}>>} connections={connections} summary={
                  <ContextChip id="approval" tone="info" label={`${job.tasks.length} task${job.tasks.length === 1 ? '' : 's'} · ${jobEstShort(job)} · ${REVIEW_POLICY_LABEL[policy]}`}>
                    <div className="mc-pop-body" id="hub-plan-ready" data-approval-summary data-estimate-unknown-reason={estimateUnknownReason(job)}>
                      <strong>{planApprovalBlockers(job).length ? 'Approval blocked' : 'Ready for approval'}</strong>
                      <ApprovalBlockerList blockers={planApprovalBlockers(job)} onResolve={resolveApproval}/>
                      <div className="hub-plan-economics"><span>{jobEstShort(job)}</span></div>
                      <ul className="mc-list">{job.roles.filter(r => job.tasks.some(t => t.roleId === r.id)).map(r => {
                        const est = job.tasks.filter(t => t.roleId === r.id).reduce((a, t) => a + (t.estimateUsd ?? Number.NaN), 0);
                        return <li key={r.id}>{r.name} · {job.tasks.filter(t => t.roleId === r.id).length} task{job.tasks.filter(t => t.roleId === r.id).length === 1 ? '' : 's'} · est {fmtUsd(est)}</li>;
                      })}</ul>
                      <span className="hub-fine">Review: {REVIEW_POLICY_LABEL[policy]}.{estimateUnknownReason(job) ? ` Estimate: ${estimateUnknownReason(job)}` : ''}</span>
                      <div className="mc-pop-actions"><button type="button" className="btn btn-ghost" onClick={() => {
                        setOpenArtifactId(null); setView('board');
                        window.setTimeout(() => { const el = document.getElementById('hub-plan-flow'); el?.scrollIntoView({ behavior: 'smooth', block: 'start' }); el?.focus({ preventScroll: true }); }, 40);
                      }}>Review plan</button></div>
                    </div>
                  </ContextChip>}/>
                )}
                {showBlockedChip && (
                  <ContextChip id="blocked" tone="danger" label={`${blockedTasks.length} blocked${reviewLocked ? ' · review locked' : ''}`}>
                  {reviewLocked && <OwnerReviewLockedPanel job={job} />}
                  {(() => {
              /* ── §2.5/§4.6 — ACTIONS BY BLOCKER CLASS ────────────────────
                 The old control reset EVERY blocked task to `todo` and ran
                 immediately. That is only valid for a transient interruption.
                 A spend refusal, a missing capability, an unstaged source or a
                 failed verification are not fixed by trying again, and doing so
                 spends money to reach the same wall. Each blocker now offers
                 the action that actually resolves it. */
              const infos = jobBlockers(job);
              const retryable = infos.filter(b => b.retryable);
              const label: Record<string, string> = {
                'spend-policy': 'Spend ceiling', 'source-staging': 'Source not staged',
                'missing-capability': 'No eligible worker', 'verification': 'Verification failed',
                'plan-stale': 'Plan not approved', 'owner-stopped': 'Stopped by you', 'worker-interrupted': 'Worker interrupted',
                unknown: 'Blocked',
              };
              return (
                <div className="mc-pop-body" data-blocked-actions>
                  <strong>{blockedTasks.length} blocked task{blockedTasks.length === 1 ? '' : 's'}.</strong>
                  <ul className="claim-coverage-list">
                    {infos.map(b => (
                      <li key={b.taskId} data-blocker={b.blockerClass}>
                        <strong>{label[b.blockerClass]}</strong> — {b.taskTitle}
                        <span className="hub-fine"> {b.reason}</span>
                      </li>
                    ))}
                  </ul>
                  <div className="hub-plan-failure-actions">
                    {retryable.length > 0 && (
                      <button className="btn btn-primary" data-retry-blocked
                        title={`Retry only the ${retryable.length} transient interruption${retryable.length === 1 ? '' : 's'}. Other blockers need the action beside them.`}
                        onClick={() => {
                          const ids = new Set(retryable.map(b => b.taskId));
                          patchJob(job.id, j => ({ tasks: j.tasks.map(t => ids.has(t.id) ? { ...t, status: 'todo' as const } : t) }));
                          settleTaskAttention();
                          window.setTimeout(() => void runJob(engine, job.id), 0);
                        }}>↻ Retry {retryable.length} interrupted</button>
                    )}
                    {infos.some(b => b.resolution === 'budget') && (
                      <button className="btn btn-ghost" data-blocker-action="budget" title="No provider request was sent. Raise the ceiling or reduce scope, then approve again."
                        onClick={() => setSheet({ kind: 'spend' })}>Review spend ceiling</button>
                    )}
                    {infos.some(b => b.resolution === 'team') && (
                      <button className="btn btn-ghost" data-blocker-action="team" onClick={() => { setComposing(false); setView('team'); }}>Fix the crew</button>
                    )}
                    {infos.some(b => b.resolution === 'source') && (
                      <button className="btn btn-ghost" data-blocker-action="source" onClick={() => { setComposing(true); setDraftId(job.id); }}>Stage the source</button>
                    )}
                    <button className="btn btn-ghost" onClick={() => { setView('board'); setRequestedTaskId(blockedTasks[0]?.id ?? null); }}>Edit task</button>
                    {(() => {
                      const rtp = actions.returnToPlan;
                      return (
                        <button className="btn btn-ghost" data-return-to-plan disabled={!rtp.enabled} title={rtp.reason ?? 'Clear approval and revise the plan. Nothing runs until you approve again.'}
                          onClick={() => {
                            const r = returnJobToPlan(job.id);
                            if (!r.ok) { window.alert(r.reason); return; }
                            setComposing(false); setView('board'); setPreRunStage('plan');
                          }}>Revise plan</button>
                      );
                    })()}
                  </div>
                </div>
              );
            })()}
                  </ContextChip>
                )}
                {job.planStale && job.tasks.length > 0 && !running && !planning && (
                  <ContextChip id="plan-edited" tone="warn" label="Plan edited · not approved">
                  {(() => {
              const live = planProblems(job).map(p => p.message);
              const shown = live.length ? live : planNotice;
              return (
                <div className="mc-pop-body" role="status" data-plan-edited>
                  <strong>{shown.length ? 'Plan edits cannot be saved yet' : 'Plan edited — not approved'}</strong>
                  {shown.length ? shown.map((m, i) => <span key={i} className="hub-fine">{m}</span>)
                    : <span className="hub-fine">Save Plan keeps exactly your edits at no cost. Regenerate with Lead is a separate, paid rewrite.</span>}
                </div>
              );
            })()}
                  </ContextChip>
                )}
                {((job.planWarnings ?? []).length + (job.planRepairs ?? []).length + (job.planNormalizations ?? []).length + (!job.consentAt ? assignmentCapabilityNotes(job).length : 0)) > 0 && (
                  <ContextChip id="plan-corrections" tone="info" label="Plan corrections" count={(job.planWarnings ?? []).length + (job.planRepairs ?? []).length + (job.planNormalizations ?? []).length + (!job.consentAt ? assignmentCapabilityNotes(job).length : 0)}>
            {/* v6.6.6.4 Gate F — structured reassignments + non-blocking notes. */}
            {((job.planNormalizations ?? []).length > 0 || (!job.consentAt && assignmentCapabilityNotes(job).length > 0)) && (
              <div className="mc-pop-section hub-normalizations" data-plan-normalizations>
                {(job.planNormalizations ?? []).length > 0 && <>
                  <strong>Reassigned before approval</strong>
                  <ul>{job.planNormalizations!.map(n => (
                    <li key={n.taskId} data-normalization={n.taskId}>
                      <span className="hub-norm-task">{n.taskTitle}</span>
                      <span className="hub-norm-move">{job.roles.find(r => r.id === n.requestedRoleId)?.name ?? n.requestedRoleId} <em>{n.requestedModel}</em> → {job.roles.find(r => r.id === n.substitutedRoleId)?.name ?? n.substitutedRoleId} <em>{n.substitutedModel}</em></span>
                      <span className="hub-fine">{n.reason}</span>
                    </li>
                  ))}</ul>
                </>}
                {!job.consentAt && assignmentCapabilityNotes(job).length > 0 && <>
                  <strong>Before you approve</strong>
                  <ul>{assignmentCapabilityNotes(job).map(n => <li key={n} className="hub-fine">{n}</li>)}</ul>
                </>}
              </div>
            )}
            {(job.planWarnings ?? []).length > 0 && (
              <div className="mc-pop-section hub-plan-warnings" data-plan-warnings>
                <strong>LocAI corrected {job.planWarnings!.length} thing{job.planWarnings!.length === 1 ? '' : 's'} in this plan.</strong>
                <ul>{job.planWarnings!.map(w => <li key={w}>{w}</li>)}</ul>
                <span className="hub-fine">The board below is the corrected plan. Review it before approving.</span>
              </div>
            )}
            {(job.planRepairs ?? []).length > 0 && (
              <div className="mc-pop-section hub-plan-repairs">
                <strong>
                  LocAI corrected {job.planRepairs!.length} dependenc{job.planRepairs!.length === 1 ? 'y' : 'ies'} in this plan.
                </strong>
                <ul>
                  {job.planRepairs!.map(r => (
                    <li key={`${r.taskId}:${r.removedDependencyId}`}>
                      “{r.taskTitle}” no longer waits for “{r.removedDependencyTitle}”.
                      <span className="hub-fine"> {r.reason}</span>
                    </li>
                  ))}
                </ul>
                <span className="hub-fine">
                  The plan below is the corrected one. Move anything you disagree with before approving.
                </span>
              </div>
            )}
                  </ContextChip>
                )}
                {(!running && !planning && diagnoseHubState(job).some(f => f.severity === 'error')) && (
                  <ContextChip id="state-check" tone="danger" label="State check">
            {(() => {
              const findings = !running && !planning ? diagnoseHubState(job).filter(f => f.severity === 'error') : [];
              return findings.length ? (
                <div className="mc-pop-body" role="status" data-state-check>
                  <strong>State check: {findings.length} contradiction{findings.length === 1 ? '' : 's'}</strong>
                  {findings.slice(0, 3).map(f => <span key={f.code + (f.taskId ?? '') + (f.artifactId ?? '')} className="hub-fine">{f.message}</span>)}
                  <button className="btn btn-ghost" onClick={() => setSheet({ kind: 'diagnostics' })}>Export diagnostics</button>
                </div>
              ) : null;
            })()}
                  </ContextChip>
                )}
                {/* v6.8.3.3 #6 — one representation per fact: blocked tasks are already the Blocked pill's content, so this pill
                    lists only what Blocked does not (results ready for review, pending write/memory approvals). */}
                {jobAttentionActive(job) && attentionTasks.length > 0 && (
                  <ContextChip id="attention" tone="warn" label="Needs your attention" count={attentionTasks.length > 1 ? attentionTasks.length : undefined}>
            {<div className="mc-pop-body hub-attention-list" role="status">
              <strong>Needs your attention</strong>
              {attentionTasks.map(t => <span key={t.id} style={{ display: 'inline-flex', gap: 4 }}><button className="btn btn-ghost" onClick={() => { setView('board'); setRequestedTaskId(t.id); }}>{job.roles.find(r => r.id === t.roleId)?.name ?? 'Worker'}: {t.title} · {t.verification === 'failed' ? 'verification failed' : t.verification === 'skipped' ? 'verification inconclusive' : t.status === 'review' ? 'result ready' : t.status === 'blocked' ? 'blocked' : 'approval decision'}</button>{t.status === 'review' && t.verification !== 'failed' && t.verification !== 'skipped' && <button className="btn btn-primary" onClick={() => acceptAndContinue(engine, job.id, t.id)}>Accept &amp; continue</button>}</span>)}
            </div>}
                  </ContextChip>
                )}
              </div>
            </header>
            </div>
            {/* v6.4.2 (§10) — THE APPROVAL TRAY. Sticky, inside the job
                workspace, beneath the header and above whichever view is open,
                so a queued request is visible from Team/Board/Crew/Ledger alike
                rather than only from the Board tab where repo writes used to
                live. Clearing the queue clears the top-bar attention state. */}
            <ApprovalTray job={job} engine={engine} />
            {/* v6.8 §4.9 — the plain "N tasks · est · ceiling · Unknown execution" line was removed: the status/pill row above carries the same facts and their popovers. */}

            {/* ── §27 — A REPAIRED PLAN SAYS SO, BEFORE YOU APPROVE IT ────────
                A dependency cycle makes a plan permanently unrunnable, so LocAI
                breaks one edge rather than discarding a turn you paid for. That
                is a change to what the Lead proposed, so it is stated here — on
                the board, above the approval control — rather than only in the
                log. What you approve is the corrected graph. */}
            {/* ── §6.4 — CLAIM COVERAGE, COMPACT, IN PLAN REVIEW ──────────────
                Not another management page. One line of truth, the unmapped
                claims named rather than counted, and two-way selection: pick a
                claim to see the tasks responsible, pick a task to see what it
                promises. */}
            {/* ── §11/§12 — THE PRODUCT BOUNDARY ────────────────────────────
                A Build From Plan job is not Complete because its tasks settled.
                Qualification and packaging are explicit steps here. */}
            {/* §1.5 (recovery) — the job says what it is repairing. */}
            {job.repairContext && (() => {
              const blocked = planningBlockers(job);
              return blocked.length ? (
                <p className="bench-stage-error" role="alert" data-planning-blocked>{blocked.join(' ')}</p>
              ) : null;
            })()}
            {job.repairContext && (
              <div className="hub-recovery repair-context" data-repair-context>
                <strong>Repair of Test Bench run <code>{job.repairContext.failedRunId}</code></strong>
                <span className="hub-fine">
                  Candidate {job.repairContext.candidate.label} ({job.repairContext.candidate.sha256.slice(0, 12)}) ·
                  {' '}plan {job.repairContext.buildPlan.label} ({job.repairContext.buildPlan.sha256.slice(0, 12)}) ·
                  {' '}claim manifest {job.repairContext.buildPlan.claimManifestSha256.slice(0, 12)}
                </span>
                <ul className="claim-coverage-list">
                  {job.repairContext.claims.map(c => (
                    <li key={c.id} data-repair-claim={c.id}>
                      <code>{c.id}</code>
                      <span className="hub-fine"> — {c.verdict} · {c.regression.replace(/-/g, ' ')} · needs {c.requiredEvidence.join(', ') || '—'}</span>
                    </li>
                  ))}
                </ul>
                {job.repairContext.failingAssertions.length > 0 && (
                  <details><summary>Failing assertions ({job.repairContext.failingAssertions.length})</summary>
                    <ul>{job.repairContext.failingAssertions.map(a => (
                      <li key={a.assertionId}><code>{a.assertionId}</code>{a.sourceRef ? ` — ${a.sourceRef}` : ''}{a.detail ? `: ${a.detail}` : ''}</li>
                    ))}</ul>
                  </details>
                )}
              </div>
            )}
            <BuildFromPlanBoundary job={job} />
            <ClaimCoveragePanel job={job} focusClaim={claimFocus}/>
            {/* v6.7.9.2 §3.14 — Acceptance and Recovery live in the compact readiness row (progressive disclosure), not as always-open board sections. */}
            {/* ── §5.4 — A PAID PLANNING TURN THAT FAILED IS NOT A BLANK SCREEN ──
                The reply was bought. It is shown in full, with the exact reason
                it could not be used, the receipt for what it cost, and one
                explicit priced control to buy another. Nothing retried on its
                own to produce this state and nothing will. */}
            {job.planFailure && <PlanFailurePanel job={job} failure={job.planFailure} busy={planning || running}
              onRetry={async () => {
                const f = job.planFailure!;
                setView('board'); setPlanNotice([]);
                /* v6.8 §4.8 — the SAME job, crew, settings and sources. A failed intent revision retries
                   that exact revision (its instruction was preserved); anything else buys a fresh planning
                   attempt on this job. Neither path creates a new draft. */
                if (f.revisionInstruction) {
                  const r = await revisePlanWithIntent(engine, job.id, f.revisionInstruction);
                  setPlanNotice(r.ok ? [] : [r.reason ?? 'Plan revision was not applied.']);
                } else await planJob(engine, job.id);
              }} />}
            {/* §4.3 — Stop is a JOB-level action, not something buried in a
                task inspector. It is offered wherever stopping has meaning:
                approved-and-waiting, blocked, or needing review — not only
                while a turn is in flight. */}
            {(() => {
              const recs = jobArtifactRecords(job).filter(r => r.id !== openArtifactId);
              /* (code-change candidates render separately below — they live on the job, not the Project) */
              /* v6.6.1 — a card exists only once the DESIGNATED producer minted
                 a lineage. Its state and actions come from one authority. */
              if (!recs.length) return null;
              return (
                <div className="hub-result-cards">
                  {recs.map(r => renderArtifactResult(r))}
                </div>
              );
            })()}
            {job.codeJob?.change && <CodeChangeCard job={job} engine={engine} running={running || planning} />}
            {openArtifactId && (project || outputAuthorityFor(job) === 'job') ? (
              <section className="hub-stage" aria-label="Result stage">
                {/* v6.6.6.6 Gate H6 — a proper artifact-workspace header row:
                    WHICH artifact + revision, then its views, then Close. */}
                <header className="hub-stage-head" data-artifact-workspace-nav>
                  {(() => { const rec = jobArtifactRecords(job).find(r => r.id === openArtifactId); return (
                    <span className="hub-kicker" data-artifact-identity={openArtifactId} aria-label={`${rec?.title ?? 'Artifact'} · r${rec?.revision ?? '?'}`}>Result views</span>
                  ); })()}
                <nav className="hub-tabs hub-stage-tabs" role="tablist" aria-label="Result stage view">
                  {(['artifact', 'wbs', 'timeline', 'log'] as const).map(t => (
                    <button key={t} role="tab" aria-selected={stageTab === t} className={`hub-tab ${stageTab === t ? 'active' : ''}`} onClick={() => setStageTab(t)}>
                      {t === 'artifact' ? 'Artifact' : t === 'wbs' ? 'WBS' : t === 'timeline' ? 'Timeline' : 'Log'}
                    </button>
                  ))}
                </nav>
                  <button className="btn btn-ghost hub-stage-close" onClick={() => setOpenArtifactId(null)} title="Close the artifact and return to the board (Esc)">✕ Close artifact</button>
                </header>
                {/* v6.6.6.9 final recovery C4 — the artifact stays MOUNTED (hidden) while WBS / Timeline / Log
                    are shown, so its iframe and Runtime-II session are not recreated. */}
                <div className="hub-stage-artifact" hidden={stageTab !== 'artifact'} data-stage-artifact-mounted>
                  <ArtifactViewer headerSummary={(() => { const rec=jobArtifactRecords(job).find(r=>r.id===openArtifactId); return rec ? renderArtifactResult(rec) : undefined; })()} hideClose showPackageExport project={project} job={project ? undefined : job} artifactId={openArtifactId} spendLabel={spendTruthLabel(jobSpendTruth(job))} onClose={() => setOpenArtifactId(null)} />
                </div>
                {stageTab !== 'artifact' && <JobSideViews job={job} side={stageTab} onOpenTask={id => { setOpenArtifactId(null); setView('board'); setRequestedTaskId(id); }} />}
              </section>
            ) : <>
            {view === 'job' && <HubThreadView job={job} engine={engine} size="job" title="Conversation" onOpenPrompt={id => openTaskPrompt(job, id)} />}
            {view === 'team' && <Team job={job} catalogs={catalogs} presets={presets.roles} connections={connections} focusRole={crewFocus} />}
            {view === 'board' && <Board catalogs={catalogs} connections={connections} job={job} engine={engine} project={project} running={running || planning} requestedTaskId={requestedTaskId} onTaskOpened={() => setRequestedTaskId(null)} onOpenArtifact={openStage} artifactInspectorOpen={!!inspector} onTaskInspectorOpen={()=>setInspector(null)} />}
            </>}
            {/* v6.8.3.1 HU-15 — standalone jobs inspect too (the old `&& project` made these actions dead). */}
            {inspector && (
              <ArtifactInspector job={job} project={project ?? undefined} artifactId={inspector.artifactId} tab={inspector.tab}
                onTab={tab => setInspector({ ...inspector, tab })} onClose={() => setInspector(null)} onOpenJob={id => selectJob(id)} />
            )}
            {sheet?.kind === 'verification-exceptions' && <OwnerExceptionSheet job={job} artifactId={sheet.artifactId} onClose={()=>setSheet(null)}/>}
            {sheet?.kind === 'approval-resolver' && <ApprovalResolverSheet job={job} blocker={sheet.blocker} onReconcile={reasons=>setSheet({kind:'revise-intent',reconcile:reasons})} onClose={()=>setSheet(null)}/>}
            {sheet?.kind === 'draft-history' && <HubSheet title="Retained setup" subtitle="Read-only setup and approved authority. Run history and spend remain intact." onClose={()=>setSheet(null)}><p>{job.goal}</p><dl className="connection-resolved"><div><dt>Output</dt><dd>{job.settings.output}</dd></div><div><dt>Crew</dt><dd>{(job.authorityEnvelope?.crew??job.roles).map(r=>`${r.name} · ${r.model}`).join('; ')}</dd></div><div><dt>Sources</dt><dd>{job.settings.containedSource?.label??job.settings.sourcePolicy??'Goal and authorized job files'}</dd></div><div><dt>Authority</dt><dd>{job.authorityEnvelope?`Approved ${new Date(job.authorityEnvelope.approvedAt).toLocaleString()}`:'Historical consent retained'}</dd></div></dl><p className="hub-fine">Use Revise setup to change this job explicitly.</p></HubSheet>}
          {sheet?.kind === 'diagnostics' && <DiagnosticsSheet job={job} onClose={() => setSheet(null)} />}
            {sheet?.kind === 'spend' && <SpendCeilingSheet job={job} engine={engine} onClose={() => setSheet(null)} />}
            {sheet?.kind === 'regenerate' && (
              <RegenerateSheet estimate={`est ${fmtUsd(planRange(job).low)}–${fmtUsd(planRange(job).high)}`} onClose={() => setSheet(null)}
                onConfirm={() => { setOpenArtifactId(null); setView('board'); setPlanNotice([]); void planJob(engine, job.id); }} />
            )}
            {sheet?.kind === 'revise-intent' && (
              <ReviseIntentSheet job={job} reconcile={sheet.reconcile} estimate={`est ${fmtUsd(planRange(job).low)}–${fmtUsd(planRange(job).high)}`} onClose={() => setSheet(null)}
                onRevise={async text => { setOpenArtifactId(null); setView('board'); setPlanNotice([]); const r = await revisePlanWithIntent(engine, job.id, text); setPlanNotice(r.ok ? [] : [r.reason ?? 'Plan revision was not applied.']); return r; }} />
            )}
            {sheet?.kind === 'follow-up' && (
              <FollowUpSheet job={job} kind={sheet.mode}
                artifact={sheet.artifactId && project ? projectInteractiveArtifacts(project).find(a => a.id === sheet.artifactId) : undefined}
                onClose={() => setSheet(null)}
                onCreated={id => { setSheet(null); selectJob(id); setView('team'); }} />
            )}
            {view === 'crew' && <CrewRoom job={job} engine={engine} />}
            {view === 'ledger' && <Ledger job={job} ledger={ledger} />}
          </>
        )}
      </section>
      {/* v6.8.3.2 reissue — ONE portal into the existing settings rail, in a fixed order: the selected job's settings
          (unchanged), then the compact Independent Batch work section (collapsed by default, present in every state). */}
      {settingsRailEl && active && createPortal(<>
        {!(composing || noJobs || !job) && <RailPanel job={job} project={project} allProjects={projects} engine={engine} catalogs={catalogs} connections={connections} />}
        <HubBatchWork models={[...(catalogs.gpt ?? []).map(m => ({...m,provider: 'openai' as const})), ...(catalogs.anthropic ?? []).map(m => ({...m,provider: 'anthropic' as const}))]} />
      </>, settingsRailEl)}
    </div>
  );
}

export function ApprovalBlockerList({blockers,onResolve}:{blockers:PlanApprovalBlocker[];onResolve:(b:PlanApprovalBlocker)=>void}) {
  if(!blockers.length)return null;
  return <ul className="hub-approval-blockers" aria-label="Approval blockers">{blockers.map(b=><li key={b.id} data-approval-blocker={b.kind}>
    <strong>{b.message}</strong>{b.ownerResolvable?<MissionActionButton className="btn btn-ghost" data-approval-resolver={b.resolver} onClick={()=>onResolve(b)}>{b.resolverLabel}</MissionActionButton>:<span className="hub-fine">No owner action can resolve this contract; revise the plan or report the defect.</span>}
  </li>)}</ul>;
}

/** v6.7.9.2 §3.6 — Revise with intent (default) / Save & reconcile. One plain-English request → one
 *  coherent revised bundle, or the previous plan unchanged. Manual editing stays available. */
/**
 * v6.8.3.3 #2 C-01 — READ-ONLY: which named guard keeps the owner verification-exception offer closed for this exact
 * revision. It never relaxes a guard and offers no new action; recorded FAIL/UNVERIFIED results are shown unchanged.
 */
export function ExceptionEligibilityWhy({ job, artifact }: { job: HubJob; artifact: Parameters<typeof exceptionEligibilityDiagnostic>[1] }) {
  const d = exceptionEligibilityDiagnostic(job, artifact, { running: false });
  if (!d || d.eligible || !d.failing.length) return null;
  /* Approved scripts that today's validation would refuse (quoted counts, inlined-asset tags) are a HOST contract
     defect recorded under older validation. Shown for context only; the stored results stay exactly as recorded. */
  const contract = job.acceptanceContract ? acceptanceApprovalProblems(job.acceptanceContract).filter(p => /count expects|inlined in the assembled preview/.test(p)) : [];
  return (
    <details className="hub-exception-why" data-exception-eligibility={d.failing.map(t => t.id).join(' ')}>
      <summary>Why there is no owner-exception path · {d.failing.length} guard{d.failing.length === 1 ? '' : 's'}</summary>
      <ul>{d.failing.map(t => <li key={t.id} data-exception-term={t.id}><code>{t.id}</code> {t.label}</li>)}</ul>
      {contract.length > 0 && <>
        <p className="hub-fine">Approved scripts that current validation would refuse. This is a host contract issue, not an artifact verdict; the recorded results are unchanged:</p>
        <ul>{contract.map(p => <li key={p}>{p}</li>)}</ul>
      </>}
      <p className="hub-fine">Read-only. Nothing here changes the job, the evidence or the guards.</p>
    </details>
  );
}

export function OwnerExceptionSheet({job,artifactId,onClose}:{job:HubJob;artifactId:string;onClose:()=>void}) {
  const r=jobArtifactRecords(job).find(r=>r.id===artifactId);
  const finalization = r ? ownerExceptionFinalization(job,r) : {tasks:[]};
  const [finalize,setFinalize]=useState(false);
  const [behaviors,setBehaviors]=useState(''),[rationale,setRationale]=useState(''),[busy,setBusy]=useState(false),[error,setError]=useState('');
  return <HubSheet title="Accept with verification exceptions" subtitle="Qualified owner acceptance; automated evidence stays unchanged." onClose={()=>{if(!busy)onClose();}}>
    <div className="mc-pop-body" data-owner-exception-review>
      <p>{r?.title} · r{r?.revision} · hash <code>{r?.contentHash}</code></p>
      <ul>{job.acceptanceContract?.criteria.filter(c=>c.required).map(c=>{const e=[...(job.acceptanceEvidence??[])].reverse().find(e=>e.criterionId===c.id&&e.artifactRevisions?.some(a=>a.id===artifactId&&a.revision===r?.revision&&a.contentHash===r?.contentHash));return <li key={c.id}>{c.id}: {e?.status??'NOT EXERCISED'} — {c.statement}<p className="hub-fine">{e?.detail}</p></li>;})}</ul>
      {finalization.tasks.length > 0 && <label className="hub-field"><input type="checkbox" checked={finalize} disabled={busy} onChange={e=>setFinalize(e.target.checked)}/> Conclude idle repair and verification work made unnecessary by my acceptance<ul>{finalization.tasks.map(t=><li key={t.id}>{t.title} · {t.status} (recorded evidence preserved; not a verifier PASS)</li>)}</ul></label>}
      <label className="hub-field">Behaviors you manually checked<textarea value={behaviors} disabled={busy} onChange={e=>setBehaviors(e.target.value)} placeholder="Describe what you actually observed in this revision."/></label>
      <label className="hub-field">Rationale (optional)<textarea value={rationale} disabled={busy} onChange={e=>setRationale(e.target.value)}/></label>
      <p className="hub-fine">Missing files, invalid JavaScript, runtime authority and required code checks cannot be waived. No model call or repair is authorized by this action.</p>
      {error&&<p role="alert">{error}</p>}
      <button className="btn btn-ghost" disabled={busy} onClick={onClose}>Cancel</button><button className="btn btn-primary" disabled={busy||!behaviors.trim()||(finalization.tasks.length>0&&!finalize)} onClick={async()=>{setBusy(true);try{const a=await acceptArtifactWithExceptions(job.id,artifactId,behaviors,rationale,finalize);if(a.ok)onClose();else setError(a.reasons.join(' '));}catch(e){setError(String(e));}finally{setBusy(false);}}}>{busy?'Checking pinned revision…':'Accept with verification exceptions'}</button>
    </div>
  </HubSheet>;
}

function ReviseIntentSheet({job,reconcile,estimate,onClose,onRevise}:{job:HubJob;reconcile?:string[];estimate:string;onClose:()=>void;onRevise:(text:string)=>Promise<{ok:boolean;reason?:string}>}) {
  const [text,setText]=useState(reconcile?`Update the plan and its checks to match these edits: ${reconcile.join(' ')}`:'');const [busy,setBusy]=useState(false);const [error,setError]=useState('');
  return <HubSheet title={reconcile?'Save & reconcile':'Revise plan'} subtitle={reconcile?'These edits change what the plan means. LocAI updates tasks, success criteria and their checks together.':'What should change?'} onClose={()=>{if(!busy)onClose();}}>
    <div className="hub-revise-intent" data-revise-intent>
      {reconcile&&<ul className="hub-fine" data-reconcile-reasons>{reconcile.map(r=><li key={r}>{r}</li>)}</ul>}
      <textarea aria-label="What should change?" rows={4} value={text} onChange={e=>setText(e.target.value)} placeholder="For example: the UI design task is authoring-only; keep offline isolation on final verification."/>
      <p className="hub-fine" data-revision-cost>Estimated planning cost ({estimate}), including the source-blind verification turn when needed. Tasks, execution needs, success criteria and their checks are revised together — or the current plan stays exactly as it is.</p>
      {error&&<p role="alert">{error}</p>}
      <div className="mc-pop-actions"><button type="button" className="btn btn-ghost" disabled={busy} onClick={onClose} data-edit-manually>{reconcile?'Keep editing':'Edit manually'}</button><button type="button" className="btn btn-primary" data-submit-revision disabled={busy||!text.trim()||isJobBusy(job.id)} onClick={async()=>{setBusy(true);setError('');const r=await onRevise(text);setBusy(false);if(r.ok)onClose();else setError(r.reason??'Plan revision was not applied.');}}>{reconcile?'Save & reconcile':'Revise plan'}</button></div>
    </div>
  </HubSheet>;
}

export function ApprovalResolverSheet({job,blocker,onClose,onReconcile}:{job:HubJob;blocker:PlanApprovalBlocker;onClose:()=>void;onReconcile?:(reasons:string[])=>void}) {
  const [fixError,setFixError]=useState('');
  const task=job.tasks.find(t=>t.id===blocker.taskId);
  const role=job.roles.find(r=>r.id===blocker.roleId);
  const editTask=(patch:Partial<HubTask>)=>{if(task)editJob(job.id,j=>({tasks:j.tasks.map(t=>t.id===task.id?{...t,...patch}:t)}));refreshEstimate(job.id);};
  return <HubSheet title={blocker.resolverLabel} subtitle={blocker.message} onClose={onClose}>
    {fixError&&<p role="alert">{fixError}</p>}
    <fieldset disabled={!!job.consentAt||isHistoricalJob(job)} className="hub-approval-editor">
    {blocker.resolver==='execution'&&task&&(()=>{
      /* v6.7.9.2 §3.9 — owner-level resolution first: the same canonical semantic authority the planner
         path uses explains the intent-level issue in plain language; the low-level editor is Advanced. */
      const intent=task.executionRequirements?normalizeTaskExecutionIntent({title:task.title,requiredTools:task.requiredTools,executionRequirements:task.executionRequirements}):undefined;
      const build=intent?.intent==='hosted-build';
      return <div className="hub-owner-resolution" data-owner-resolution>
        <strong>{task.title}</strong>
        {intent?.correction
          ? <><p data-owner-explanation>{intent.intent==='native-authoring'?'This task is authoring work and does not need a hosted runtime. LocAI can remove the unnecessary runtime requirement while keeping offline verification on the finished artifact.':'This build installs packages, so it needs bounded dependency retrieval rather than offline isolation. LocAI can switch it to the package allowlist and keep offline isolation on verification.'}</p>
            <button type="button" className="btn btn-primary" data-fix-plan onClick={()=>{const r=savePlanEdits(job.id,{executionCorrectionTaskId:task.id});if(r.ok)onClose();else if(r.needsReconcile&&onReconcile)onReconcile(r.needsReconcile.reasons);else setFixError(r.problems.map(p=>p.message).join(' '));}}>Fix plan</button></>
          : <p data-owner-explanation>{build?'This build needs a hosted Node environment and temporary access to the package registry. Approving the plan allows it for this task.':'This task needs a hosted runtime that no approved worker can currently provide. Revise the plan or choose a different worker.'}</p>}
        <details className="hub-advanced-execution" data-advanced-execution><summary>Advanced…</summary>
      <p className="hub-fine">Task requirements select a capable worker environment. Offline verification is isolated from dependency retrieval.</p>
      <ExecutionControl surface="hub" value={job.settings.execution} onChange={execution=>{editJob(job.id,()=>({settings:{...job.settings,execution}}));refreshEstimate(job.id);}}/>
      {role&&<label>Worker environment<select aria-label="Worker environment" value={role.executionEnvironmentId??'auto'} onChange={e=>{editJob(job.id,j=>({roles:j.roles.map(r=>r.id===role.id?{...r,executionEnvironmentId:e.target.value}:r)}));refreshEstimate(job.id);}}><option value="auto">Automatic for this worker</option>{executionEnvironments(keyOf(role.provider),role.model,'hub').map(env=><option key={env.id} value={env.id}>{env.label}</option>)}</select></label>}
      {(['shell','python','node','filesystemRead','filesystemWrite','packageInstall','artifactExport','mcp'] as const).map(key=><label key={key}><input type="checkbox" checked={!!task.executionRequirements?.[key]} onChange={e=>editTask({executionRequirements:{...task.executionRequirements,[key]:e.target.checked}})}/>{key.replace(/([A-Z])/g,' $1')}</label>)}
      <label>Task network<select aria-label="Task network" value={task.executionRequirements?.network??''} onChange={e=>editTask({executionRequirements:{...task.executionRequirements,network:(e.target.value||undefined) as 'none'|'allowlist'|'provider-managed-ok'|undefined}})}><option value="">Within approved execution envelope</option><option value="none">Enforceably offline</option><option value="allowlist">Approved destinations</option><option value="provider-managed-ok">Provider managed, within owner authority</option></select></label>
        </details>
      </div>;})()}
    {blocker.resolver==='verification'&&task&&<><strong>{task.title}</strong><p>Output authority: {outputAuthorityFor(job)}. These are the declared checks:</p><pre>{JSON.stringify(task.checks,null,2)}</pre><MissionActionButton className="btn btn-primary" onClick={()=>editTask({checks:(task.checks??[]).map(c=>c.kind==='artifact'||c.kind==='project-file'?{...c,kind:outputAuthorityFor(job)==='project'?'project-file':'artifact'}:c)})}>Align checks to output authority</MissionActionButton></>}
    {blocker.resolver==='repair'&&<><strong>{blocker.ticketId}</strong><p>Map this selected ticket to the work that will resolve it.</p>{job.tasks.map(t=><label key={t.id}><input type="checkbox" checked={t.ticketIds?.includes(blocker.ticketId!)??false} onChange={e=>editJob(job.id,j=>({tasks:j.tasks.map(x=>x.id===t.id?{...x,ticketIds:e.target.checked?[...new Set([...(x.ticketIds??[]),blocker.ticketId!])]:(x.ticketIds??[]).filter(id=>id!==blocker.ticketId)}:x)}))}/>{t.title}</label>)}</>}
    </fieldset>
    <p className="hub-fine" role="status">{planApprovalBlockers(job).find(b=>b.id===blocker.id)?.message}</p>
    {!planApprovalBlockers(job).some(b=>b.id===blocker.id)&&<p role="status">This blocker is resolved. Close to review and approve the plan.</p>}
  </HubSheet>;
}

// ── Review outputs ───────────────────────────────────────────────────────────
/** v6.7.9.1 reissue §4 — [task/estimate/review summary] [Spend details] are sibling peer actions:
 *  Spend details is visible without opening the summary and each toggles only itself. */
export function HubPlanActionRow({ job, summary, catalogs, connections }: { job: HubJob; summary: React.ReactNode; catalogs?: Record<string,Array<{id:string}>>; connections?: Array<{id:string;credentialPresent?:boolean;configComplete?:boolean;connected?:boolean}> }) {
  /* v6.7.9.2 §3.14 — one compact readiness row: static (non-interactive) settled/headroom status first,
     then [plan summary] [Acceptance · N] [Recovery · state] [Spend details] peer actions. Full criteria,
     fixed interaction JSON and seat-by-seat diagnostics are progressively disclosed inside. */
  const criteria=job.acceptanceContract?.criteria??[];
  const coverage=catalogs&&connections?recoveryCoverageFor(job,{catalogs,connections}):[];
  const states=coverage.map(c=>({c,o:recoveryOwnerState(c),current:taskRecoveryPresentation(job.tasks.find(t=>t.id===c.taskId)!)}));const issues=states.filter(x=>x.o.state==='no-compatible'||x.o.state==='needs-approval');
  const recoveryLabel=!states.length?'':states.every(x=>x.current&&['complete','owner-decision','verification','delivery'].includes(x.current.state))?'Review · produced output':issues.length?`Recovery · ${issues.length} issue${issues.length===1?'':'s'}`:states.every(x=>x.o.state==='ready')?'Recovery · Ready':'Recovery · Single-seat';
  return <ContextChipGroup><div className="hub-plan-action-row" data-plan-action-row>
    <span className="hub-static-economics" data-static-economics aria-label="Spend status"><HubSpendStatus job={job} part="status"/></span>
    {summary}
    {criteria.length>0&&<ContextChip independent id={`acceptance-${job.id}`} tone="info" label={`Acceptance · ${criteria.length}`}><div className="mc-pop-body" data-acceptance-summary>
      <strong>Success criteria</strong><ol className="mc-list">{criteria.map(c=><li key={c.id} data-acceptance-plain={c.id}>{c.statement}{!c.required&&<span className="hub-fine"> · optional</span>}</li>)}</ol>
      <details data-advanced-verification><summary>Advanced verification details</summary><AcceptanceContractPanel job={job}/></details></div></ContextChip>}
    {recoveryLabel&&<ContextChip independent size="form" id={`recovery-${job.id}`} tone={issues.length?'warn':'info'} label={recoveryLabel}><div className="mc-pop-body" data-recovery-summary>
      <strong>Recovery</strong><ul className="mc-list">{states.map(({c,o,current})=><li key={c.taskId} data-recovery-state={current?.state??o.state}><b>{job.tasks.find(t=>t.id===c.taskId)?.title??c.taskId}</b> · {current?.label??o.label} — {current?.reason??o.reason}</li>)}</ul>
      <details data-advanced-recovery><summary>Advanced recovery details</summary><RecoveryCoveragePanel job={job} catalogs={catalogs!} connections={connections!}/></details></div></ContextChip>}
    <HubSpendStatus job={job} part="details"/>
  </div></ContextChipGroup>;
}

export function JobOutputs({ job, onOpenPreview }: { job: HubJob; onOpenPreview?: (artifactId: string) => void }) {
  const declared = [...new Set([...jobProducedFileNames(job),...job.tasks.flatMap(t=>[t.artifactFile?.path,t.expectedArtifact?.kind==='file'?t.expectedArtifact.path:undefined].filter((n):n is string=>!!n)),...jobArtifactRecords(job).flatMap(r=>r.files)])];
  const [workspaceNames,setWorkspaceNames]=useState<string[]>([]);
  const names=[...new Set([...declared,...workspaceNames])];
  const [files, setFiles] = useState<ExecutionFile[]>([]);
  const [revisionInspector,setRevisionInspector]=useState(false);
  useEffect(() => {
    let current = true;
    setWorkspaceNames([]);
    void (async()=>{const workspace=outputAuthorityFor(job)==='job'?await listJobFiles(job.id):[];if(current)setWorkspaceNames(workspace.filter(f=>f.role!=='input').map(f=>f.name));return Promise.all([...new Set([...declared,...workspace.filter(f=>f.role!=='input').map(f=>f.name)])].map(async name => {
      const resolved = await readJobOutputFile(job, name);
      return resolved.ok ? resolved.file ?? { name, text: resolved.content } : null;
    }));})().then(found => { if (current) setFiles(found.filter((f): f is ExecutionFile => !!f)); });
    return () => { current = false; };
  }, [job.id, job.projectId, job.settings.output, job.codeJob, job.updatedAt, declared.join('\u0000')]);
  if (!names.length) return null;
  const authority = outputAuthorityFor(job);
  const label = authority === 'project' ? 'Project files' : authority === 'code' ? 'Contained code workspace' : 'Job files';
  const resolve = (name: string) => {
    const file = files.find(f => f.name === name);
    return file ?? null;
  };
  return (
    <section className="hub-writes hub-outputs" data-job-outputs data-output-authority={authority} aria-label={`${label} outputs`}>
      <div><strong>{label} / Outputs</strong><span className="hub-fine"> Same durable authority used by execution and verification.</span></div>
      {/* v6.6.6.4 Gate N — a Standalone website opens in the SAME sandboxed
          viewer, at its exact pinned revision. No deployment is offered. */}
      {outputAuthorityFor(job) === 'job' && jobArtifactRecords(job).map(r => (
        <div key={r.id} className="hub-preview-row" data-website-artifact={r.id}>
          <span><strong>{r.title}</strong> <span className="hub-fine">interactive · revision {r.revision} · {r.files.length} file{r.files.length === 1 ? '' : 's'}</span></span>
          <button type="button" className="btn btn-primary" data-open-preview={r.id} disabled={!onOpenPreview} onClick={() => onOpenPreview?.(r.id)}
            title="Open this exact revision in LocAI's sandbox (scripts only, no network, no same-origin). Local state is kept per revision.">▶ Open preview</button>
        </div>
      ))}
      <button className="btn btn-ghost" data-job-package onClick={()=>void jobArtifactPackage(job.id,files,jobArtifactRecords(job),job.artifacts??[]).then(blob=>{const url=URL.createObjectURL(blob);const a=document.createElement('a');a.href=url;a.download=`${job.name.replace(/[^a-zA-Z0-9_-]+/g,'-')}-outputs.zip`;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);}).catch(error=>window.alert(String(error)))}>Download job package ZIP</button>
      <button className="btn btn-ghost" onClick={()=>setRevisionInspector(true)}>Artifact revision history</button>
      {revisionInspector&&<ArtifactInspector job={job} artifactId="execution-revisions" executionFiles={files} tab="lineage" onTab={()=>{}} onClose={()=>setRevisionInspector(false)}/>}
      <div className="hub-output-files">
        {names.map(name => {
          const file = files.find(f => f.name === name);
          return file ? <div key={name} data-job-file={name}><span className="hub-fine">{jobArtifactRecords(job).some(r=>r.files.includes(name))?'Artifact member':jobProducedFileNames(job).includes(name)?'Produced / working file':'Unbound / intermediate file'}</span><FileCard file={{ name, bytes: fileBytes(file).length, version: file.artifactRevision ?? 0, by: 'write_file', projectId: job.projectId, created: true }} resolve={resolve} /></div> : <div key={name} data-declared-output={name} className="hub-fine">{name} · declared, not produced</div>;
        })}
      </div>
    </section>
  );
}

// ── Stage strip ──────────────────────────────────────────────────────────────
export function StageStrip({ stage, composing, reversible, onSelect, compact }: { stage: Stage; composing: boolean; reversible?: boolean; onSelect?: (stage: Stage) => void; compact?: boolean }) {
  const steps: Array<{ id: Stage; label: string; tip: string }> = [
    { id: 'draft', label: 'Draft', tip: 'Persistent job record: name, goal and Project.' },
    { id: 'team', label: 'Team', tip: 'Models, ceilings, tools per role.' },
    { id: 'plan', label: 'Plan', tip: 'One Lead turn. Tasks land on the board.' },
    { id: 'approve', label: 'Approve', tip: 'Review the plan; one approval is the standing consent.' },
    { id: 'run', label: 'Run', tip: 'Parallel by role, under ceilings, with Stop.' },
    { id: 'review', label: 'Review', tip: "The Lead's review, files, ledger." },
    { id: 'complete', label: 'Complete', tip: 'Final accepted or verified outcome.' },
  ];
  const cur = composing ? 'draft' : stage;
  const idx = steps.findIndex(s => s.id === cur);
  return (
    <ol className={`hub-stages${compact ? ' is-compact' : ''}`} aria-label="Job stage views — navigation does not roll back lifecycle">
      {steps.map((s, i) => <li key={s.id} className={i < idx ? 'past' : i === idx ? 'now' : 'future'} title={`View ${s.label} · ${s.tip} · navigation only`}><button type="button" disabled={(i > idx && !reversible) || composing || (i > idx && !['draft','team','plan','approve'].includes(s.id))} onClick={() => onSelect?.(s.id)}><span className="hub-stage-n">{i + 1}</span>{s.label}</button></li>)}
    </ol>
  );
}

/* ── v6.1.2 — THE SCOREBOARD IS THE BANNER ───────────────────────────────────
   It sat under the job header at strip size. Ty wants it on the title row with
   the "Hub" identifier and the tips pill, bigger, and never truncated — the
   money is the headline of this space, not a footnote to it. It publishes into
   BannerSlot (components/TipsSlot) and the row wraps on a narrow window. */
function SpendCeilingSheet({ job, engine, onClose }: { job: HubJob; engine: HubEngineDeps; onClose: () => void }) {
  const blocked = job.tasks.find(t => t.spendPolicy?.kind === 'ceiling-exceeded');
  const suggested = Math.max(job.settings.jobCeilingUsd, job.totalUsd + (blocked?.spendPolicy?.estimatedUsd ?? blocked?.estimateUsd ?? 0));
  const [value, setValue] = useState(Number(suggested.toFixed(2)));
  const apply = (resume: boolean) => {
    const result = updateJobSpendCeiling(job.id, value);
    if (!result.ok) return window.alert(result.error);
    onClose();
    if (resume && result.clearedTaskIds.length) window.setTimeout(() => void runJob(engine, job.id), 0);
  };
  return (
    <HubSheet title="Review spend ceiling" subtitle="Execution policy for this existing job" onClose={onClose}
      footer={<><button className="btn btn-ghost" onClick={() => apply(false)}>Increase ceiling only</button><button className="btn btn-primary" onClick={() => apply(true)}>Increase ceiling &amp; resume</button></>}>
      <div className="hub-vv"><strong>Current job</strong><div className="hub-fine">Spent {spendTruthLabel(jobSpendTruth(job))} · ceiling {job.settings.jobCeilingUsd ? fmtUsd(job.settings.jobCeilingUsd) : 'none'} · known headroom {job.settings.jobCeilingUsd ? fmtUsd(Math.max(0, job.settings.jobCeilingUsd - job.totalUsd)) : 'unbounded'}</div></div>
      {blocked && <div className="hub-vv"><strong>{blocked.title}</strong><div className="hub-fine">Blocked request estimate {fmtUsd(blocked.spendPolicy?.estimatedUsd ?? blocked.estimateUsd ?? Number.NaN)} · no provider request was sent</div></div>}
      <label className="hub-field"><span>New job ceiling $</span><input type="number" min={0} step={0.25} value={value} onChange={e => setValue(Math.max(0, Number(e.target.value) || 0))} /></label>
      <p className="hub-fine">This changes only the execution ceiling. Project, workspace, plan approval, task graph, evidence and repair lineage stay unchanged.</p>
    </HubSheet>
  );
}

/* v6.6.6.4 Gate A — a swimlane card subscribes to its own attempt: three
   parallel tasks lift three cards, a queued recovery reads as queued, and a
   blocked task can never look like it is running. */
function LaneTaskCard({ jobId, task, className, children, ...rest }: { jobId: string; task: HubJob['tasks'][number]; className: string; children: ReactNode } & Omit<HTMLAttributes<HTMLDivElement>, 'className' | 'children'> & { draggable?: boolean }) {
  const live = useTaskLiveState(jobId, task);
  return <div className={`${className} ${TASK_LIVE_CLASS[live]}`} data-task-live={live} {...rest}>{children}</div>;
}

/** One line naming what is live for a job — every attempt, not the last one written. */
export function activitySummary(activity: JobActivity, job: HubJob): string {
  /* D1 — a job-level call (closing review / planning) is named, never shown as idle. */
  const title = (id: string) => /^__(closing-review|planning)__$/.test(id) ? JOB_CALL_LABEL[id.slice(2, -2) as 'closing-review' | 'planning'] : job.tasks.find(t => t.id === id)?.title ?? id;
  if (activity.live.length > 1) return `${activity.live.length} requests live · ${activity.live.map(a => `${a.model} → ${title(a.taskId)}`).join(' · ')}`;
  const a = activity.headline;
  if (!a) return 'idle · no provider request · $0.00/min live';
  if (a.state === 'queued') return `queued · ${a.provider}/${a.model} · ${title(a.taskId)} · no request yet`;
  if (a.kind && a.kind !== 'task') return `${a.model} · ${JOB_CALL_LABEL[a.kind]} · live`;
  return `${a.state} · ${a.provider}/${a.model} · ${title(a.taskId)}`;
}

/** v6.6.6.5 Gate F — WHY a job/task estimate is Unknown (shown as a tooltip, never a silent zero). */
/* v6.6.6.8 EST-01/02 — short estimate wording. A partial job/task shows its
   KNOWN subtotal as a floor ("≥ $x"), never a fake exact total and never
   "rate unknown" merely because a usage conversion is unresolved. */
export function jobEstShort(job: HubJob): string {
  const d = job.estimate.detail;
  if (!d || d.kind === 'exact') return `est ${fmtUsd(job.estimate.job)}`;
  if (d.kind === 'unknown') return 'published rate unknown';
  return `est ≥ ${fmtUsd(d.knownUsd)} (incomplete)`;
}
export function taskEstShort(t: HubJob['tasks'][number]): string {
  if (t.estimateKind === 'rate-unknown') return 'published rate unknown';
  if (t.estimateKind === 'partial-estimate') return `~≥${fmtUsd(t.estimateUsd ?? 0)}`;
  return t.estimateUsd ? `~${fmtUsd(t.estimateUsd)}` : '';
}

export function estimateUnknownReason(job: HubJob, task?: HubJob['tasks'][number]): string | undefined {
  const tasks = task ? [task] : job.tasks;
  for (const t of tasks) {
    if (t.requiresAudio !== true || (t.estimateKind ? t.estimateKind === 'exact-estimate' : (t.estimateUsd !== undefined && Number.isFinite(t.estimateUsd)))) continue;
    const role = job.roles.find(r => r.id === t.roleId);
    const why = role ? audioRateUnknownReason(role.provider, role.model) : null;
    if (why) return `“${t.title}”: ${why}`;
  }
  return undefined;
}

const IDLE_ACTIVITY: JobActivity = { state: 'idle', live: [], running: [], queued: [], headline: null };
/* ── v6.6.6.4 Gate A — LIVE BURN FROM REQUEST TRUTH ─────────────────────────
   Idle means no dispatching/running attempt for this job: $0.00/min, and it
   says so. While ANY request is live the cell stays live until the LAST one
   ends. The number is what actually settled for this job in the trailing five
   minutes — a measured rate, not a guess — and when nothing has settled yet it
   says "in flight" rather than printing a zero that looks like "free". */
export function liveBurn(activity: JobActivity, executions: Array<{ jobId?: string; at: number; usd: number | null; spendClassification?: string; billing?: import('../utils/servicePricing').BillingBreakdown }>, jobId: string, now: number): { kind: 'idle' | 'queued' | 'live'; value: string; label: string; tip: string } {
  if (!activity.live.length) {
    return activity.queued.length
      ? { kind: 'queued', value: '$0.00/min', label: `live burn · ${activity.queued.length} queued`, tip: 'A recovery worker is selected but no provider request has started. Nothing is being spent.' }
      : { kind: 'idle', value: '$0.00/min', label: 'live burn · idle', tip: 'No provider request is live for this job.' };
  }
  const windowMs = 5 * 60_000;
  const settled = executions.filter(e => e.jobId === jobId && (e.usd != null || e.billing?.knownSubtotalUsd != null) && now - e.at <= windowMs).reduce((s, e) => s + (e.usd ?? e.billing?.knownSubtotalUsd ?? 0), 0);
  const unresolved=executions.some(e=>e.jobId===jobId && now-e.at<=windowMs && (e.usd==null || e.spendClassification==='unknown' || e.billing?.pricingConfidence==='unknown'));
  const n = activity.live.length;
  return settled > 0
    ? { kind: 'live', value: `${unresolved?'≥ ':''}${fmtUsd(settled / 5)}/min${unresolved?' known':''}`, label: `live burn · ${n} request${n === 1 ? '' : 's'}`, tip: `Recorded subtotal for this job over the last 5 minutes, while ${n} provider request${n === 1 ? ' is' : 's are'} live. In-flight requests settle when they finish.` }
    : { kind: 'live', value: 'in flight', label: `live burn · ${n} request${n === 1 ? '' : 's'}`, tip: `${n} provider request${n === 1 ? ' is' : 's are'} live. Nothing has settled in the last 5 minutes yet, so no rate is shown — this is not $0.` };
}

function Scoreboard({ job, running }: { job: HubJob; running: boolean }) {
  const telemetry = useSyncExternalStore(subscribeTelemetry, getTelemetrySnapshot, getTelemetrySnapshot);
  const activity = useSyncExternalStore(subscribeActiveAttempts, () => jobActivity(job.id), () => IDLE_ACTIVITY);
  useEffect(() => { void ensureTelemetryLoaded(); }, []);
  const [now, setNow] = useState(Date.now());
  const ticking = running || activity.live.length > 0;
  useEffect(() => { if (!ticking) return; const t = window.setInterval(() => setNow(Date.now()), 1000); return () => window.clearInterval(t); }, [ticking]);
  const elapsedMin = job.startedAt ? Math.max(0.01, ((job.finishedAt ?? now) - job.startedAt) / 60000) : 0;
  const rate = elapsedMin ? job.totalUsd / elapsedMin : 0;
  const est = job.estimate.job;
  const truth=jobSpendTruth(job);
  const ratio = est > 0 && !truth.unresolved ? job.totalUsd / est : null;
  const headroom = job.settings.jobCeilingUsd > 0 ? Math.max(0, job.settings.jobCeilingUsd - job.totalUsd) : null;
  const unpriced = telemetry.executions.filter(ex => ex.jobId === job.id && (ex.usd === null || ex.spendClassification === 'unknown')).length;
  const burn = liveBurn(activity, telemetry.executions, job.id, now);
  const max = Math.max(0.0001, ...job.roles.map(r => Math.max(job.spendByRole[r.id] ?? 0, r.ceilingUsd)));
  return (
    <div className="hub-scorestrip hub-scorestrip--hero" data-live-requests={activity.live.length} title="Spent so far, plan estimate, provider-request activity, historical average rate, and every role against its own ceiling. Only an active request is labeled live.">
      <div className="hub-score-main">
        <div><span className="hub-score-total">{spendTruthLabel(jobSpendTruth(job))}</span><span className="hub-score-lbl">{truth.unresolved?'total unresolved':truth.kind==='provider-actual'?'provider actual':'settled subtotal'}</span></div>
        <div><span className="hub-score-est" title={job.estimate.detail?.label}>{est ? (job.estimate.detail?.kind === 'partial' ? `≥ ${fmtUsd(est)}` : fmtUsd(est)) : '—'}</span><span className="hub-score-lbl">est. plan</span></div>
        <div><span className="hub-score-est">{ratio == null ? '—' : `${Math.round(ratio * 100)}%`}</span><span className="hub-score-lbl">settled / est.</span></div>
        <div data-live-burn={burn.kind} title={burn.tip}><span className={`hub-score-est ${burn.kind !== 'idle' ? 'is-live' : ''}`}>{burn.value}</span><span className="hub-score-lbl">{burn.label}</span></div>
        <div><span className="hub-score-est">{elapsedMin ? `${truth.unresolved?'≥ ':''}${fmtUsd(rate)}/min${truth.unresolved?' known':''}` : '—'}</span><span className="hub-score-lbl">avg rate</span></div>
        {activity.headline && (
          <div data-active-workers title={activity.live.concat(activity.queued).map(a => `${a.state} · ${a.provider}/${a.model} · ${job.tasks.find(t => t.id === a.taskId)?.title ?? a.taskId}`).join('\n')}>
            <span className="hub-score-est">{activity.live.length > 1 ? `${activity.live.length} workers` : activity.headline.model}</span>
            <span className="hub-score-lbl hub-score-lbl--bounded">{activity.live.length > 1
              ? activity.live.map(a => a.kind && a.kind !== 'task' ? JOB_CALL_LABEL[a.kind] : job.tasks.find(t => t.id === a.taskId)?.title ?? a.taskId).join(' · ')
              : `${activity.headline.state} · ${activity.headline.kind && activity.headline.kind !== 'task' ? JOB_CALL_LABEL[activity.headline.kind] : job.tasks.find(t => t.id === activity.headline!.taskId)?.title ?? activity.headline.taskId}`}</span>
          </div>
        )}
        {job.settings.jobCeilingUsd > 0 && <div><span className="hub-score-est">{fmtUsd(headroom ?? 0)}</span><span className="hub-score-lbl">{truth.unresolved?'known headroom · exposure unresolved':'job headroom'}</span></div>}
        {unpriced > 0 && <div><span className="hub-score-est">{unpriced}</span><span className="hub-score-lbl">unpriced</span></div>}
      </div>
      <div className="hub-score-roles">
        {job.roles.map(r => {
          const spent = job.spendByRole[r.id] ?? 0;
          return (
            <div key={r.id} className="hub-score-role" title={`${r.name} (${(r.resource === 'ollama' ? 'Retired local' : labelOf(r.provider))} ${r.model || 'no model'}): ${spendTruthLabel(jobSpendTruth(job,{roleId:r.id}))}${r.ceilingUsd ? ` of ${fmtUsd(r.ceilingUsd)} ceiling` : ''}`}>
              <span style={{ color: tintOf(r.provider) }}>{r.icon} {r.name}</span>
              <div className="hub-bar"><div className="hub-bar-fill" style={{ width: `${(spent / max) * 100}%`, background: tintOf(r.provider) }} />{r.ceilingUsd > 0 && <div className="hub-bar-ceiling" style={{ left: `${(r.ceilingUsd / max) * 100}%` }} />}</div>
              <span className="hub-bar-val">{spendTruthLabel(jobSpendTruth(job,{roleId:r.id}))}</span>
            </div>
          );
        })}
      </div>
    </div>
  );
}

// ── Composer ─────────────────────────────────────────────────────────────────
/* ── v6.6.6.9 reissue (owner) — DRAFT-STAGE HEADER ACTIONS ─────────────────────
   Save as preset / Create job live in the composer (it owns the form state);
   the draft-stage header pill shows them beside Discard draft. The composer
   PUBLISHES its ready actions here from an effect (never during render); only
   the header pill subscribes, so publishing cannot loop the composer. */
export interface ComposerActions { canCreate: boolean; summary: string; save: () => void; create: () => void }
let composerActions: ComposerActions | null = null;
const composerActionListeners = new Set<() => void>();
export function publishComposerActions(a: ComposerActions | null): void { composerActions = a; composerActionListeners.forEach(f => f()); }
export function currentComposerActions(): ComposerActions | null { return composerActions; }
function subscribeComposerActions(fn: () => void): () => void { composerActionListeners.add(fn); return () => { composerActionListeners.delete(fn); }; }

/** The compact draft-stage action array inside the header pill (Discard + Save + Create). */
export function DraftHeaderActions({ onDiscard, discardScope }: { onDiscard: () => void; discardScope: 'saved-draft' | 'composer' }) {
  const a = useSyncExternalStore(subscribeComposerActions, currentComposerActions, currentComposerActions);
  return (
    <div className="mc-draft-actions" role="group" aria-label="Draft actions" data-draft-actions>
      {a && <span className={`mc-draft-ready ${a.canCreate ? 'is-ready' : 'is-blocked'}`} data-draft-ready={a.canCreate ? 'ready' : 'blocked'} title={a.summary}>{a.canCreate ? 'Ready to create' : 'Not ready'}</span>}
      <MissionActionButton type="button" className="btn btn-ghost btn-sm mc-discard" data-discard-draft data-discard-scope={discardScope}
        title="Discard draft — nothing has run. Returns to a clean New Job; the draft does not come back." onClick={onDiscard}>Discard draft</MissionActionButton>
      {a && <MissionActionButton type="button" className="btn btn-ghost btn-sm" data-draft-action="save-preset" disabled={!a.canCreate} onClick={a.save}
        title="Save this goal, crew and settings as a job preset (yours, editable on the Squad page).">Save as preset</MissionActionButton>}
      {a && <MissionActionButton type="button" className="btn btn-primary btn-sm" data-draft-action="create" disabled={!a.canCreate} onClick={a.create}
        title={a.canCreate ? a.summary : 'Add a goal and a crew (and meet the preset requirements) first.'}>Create job →</MissionActionButton>}
    </div>
  );
}

export function Composer({ projects, presets, rolePresets, catalogs, connections = [], jobs, seed, draft, onCreate, onCancel, onEditTeam, onNavigate }: {
  projects: ReturnType<typeof useSharedProjects>[0]; presets: JobPreset[]; rolePresets: ReturnType<typeof usePresets>['roles'];
  catalogs: HubWorkspaceProps['catalogs']; connections?: ProviderConnection[]; jobs: HubJob[]; seed: HubWorkspaceProps['seed'];
  onCreate: (c: { name: string; goal: string; projectId: string; preset: JobPreset | null; crew: string[]; settings: Partial<JobSettings>; afterJobId?: string; replaceTeam?: boolean; sourceFiles?: PickedSourceFile[]; workspaceId?: string }) => void;
  draft?: HubJob | null;
  onCancel?: () => void;
  onEditTeam?: () => void;
  onNavigate?: (page: string) => void;
}) {
  /* v6.1.2 — a caller can open this composer already filled in (Memory's
     "hand these to a crew", Projects, the Roundtable). Nothing is created and
     nothing is charged: the user still reads it and presses Create. */
  const seeded = seed?.presetId ? presets.find(p2 => p2.id === seed.presetId) ?? null : null;
  const restoredPreset = draft?.presetName ? presets.find(p2 => p2.name === draft.presetName) ?? null : null;
  const [name, setName] = useState(seed?.name ?? draft?.name ?? '');
  const [goal, setGoal] = useState(seed?.goal ?? draft?.goal ?? seeded?.goal ?? '');
  /* §A10 — the durable draft is the authority on rehydration. A draft that
     SAYS it is standalone stays standalone through remount; the Project #1
     default applies only to a draft that has never been bound either way. The
     intentional default of a fresh New Job to Project #1 is unchanged. */
  const [seedProjectId, setSeedProjectId] = useState(
    seed?.projectId ?? (seed?.standalone ? '' : projects[0]?.id ?? ''),
  );
  /* ⚠️ AUDIT §4 — THE DURABLE DRAFT IS THE ONLY READER OF THIS FACT.
     Selecting "Standalone — job files only" used to set component-local state
     AND patch the draft: two copies of one truth, and the local copy won on any
     path that re-derived it, so an explicit Standalone selection could fall
     back to Project #1 across a rerender or remount. While a draft exists,
     `projectId` is DERIVED from it and cannot drift. Local state exists only
     before a draft does (a seeded composer). The intentional Project #1 default
     for a fresh New Job is unchanged — it lives in `beginDraft`. */
  const projectId = draft ? (isStandaloneJob(draft) ? '' : draft.projectId) : seedProjectId;
  const setProjectId = useCallback((id: string) => { if (!draft) setSeedProjectId(id); }, [draft]);
  const [preset, setPreset] = useState<JobPreset | null>(seeded ?? restoredPreset);
  const existingTeam = !!(draft?.roles.length);
  const [replaceTeam, setReplaceTeam] = useState(false);
  const connectedPreset = (r: (typeof rolePresets)[number]) => {const c=connections.find(c=>c.id===providerIdForSpeaker(r.provider));const model=r.model || defaultTextModel(r.provider,catalogs[r.provider]);return !!c?.credentialPresent && c.configComplete!==false && !!model && !!catalogs[r.provider]?.some(m=>m.id===model) && workerFitness(roleFromPreset(r,model),{audio:false,textOnly:true,write:r.canWrite,tools:[],structuredOutput:r.kind==='lead'}).fit==='proven';};
  const suggestedCrew = [rolePresets.find(r=>r.kind==='lead'&&connectedPreset(r)),rolePresets.find(r=>r.kind!=='lead'&&r.canWrite&&connectedPreset(r))].filter((r):r is (typeof rolePresets)[number]=>!!r).map(r=>r.name);
  const [crew, setCrew] = useState<string[]>(draft?.roles.length ? draft.roles.map(r => r.name) : seeded?.crew ?? (suggestedCrew.length===2?suggestedCrew:['Lead','Implementer']));
  /* v6.6.4.2 — bind to the selected Project's durable files (all, unless a
     seed/draft already named a subset or explicit none). */
  const seedFileNames = Array.isArray(seed?.files) ? seed!.files.map(f => typeof f === 'string' ? f : f.name) : [];
  const [rtFiles, setRtFiles] = useState<PickedSourceFile[]>([]);
  /* §4 — the draft answers for itself here too; a standalone draft must not
     resolve to Project #1 when the composer builds its initial scope. */
  const initialProject = draft
    ? (isStandaloneJob(draft) ? undefined : projects.find(p => p.id === draft.projectId))
    : projects.find(p => p.id === (seed?.projectId ?? (seed?.standalone ? '' : projects[0]?.id ?? '')));
  const [localSettings, setLocalSettings] = useState<Partial<JobSettings>>(() => {
    /* v6.8.6.2 Gate I — a seeded frozen plan (the integration batch's combined plan) arrives attached,
       exactly as if the owner had attached the same bytes. A repair seed keeps its own binding below. */
    const base = { ...(draft?.settings ?? seeded?.settings ?? {}), ...(!draft && seed?.buildPlan && !seed.repairPacket ? { buildPlan: seed.buildPlan } : {}) };
    return { maxParallel:1, reviewPolicy:'final-output' as const, jobCeilingUsd:DEFAULT_HUB_TARGET_USD, /* v6.8.2.2 A3 — a NEW composer is Advisory unless its draft already carries a posture */ ...(draft ? {} : { spendPosture: newDefaultPosture(Number(base.jobCeilingUsd ?? DEFAULT_HUB_TARGET_USD)) }), ...base, ...composerScopeFromState(initialProject, draft ? draft.settings : base, seedFileNames) };
  });
  /* ⚠️ v6.6.6.2 §2.1 / §5.2 RCA — THE SECOND AUTHORITY.
     `projectId` was made a derived read of the durable draft in v6.6.6.1, but
     `localSettings` stayed a component-local COPY initialised once from
     `draft.settings`. The Project binding therefore lived in two places: the
     draft (authoritative, patched by the select) and this copy (stale). Any
     path that rebuilt scope from the local copy — preset application, source
     tabs, a late re-render — could reintroduce Project-derived source policy
     after an explicit Standalone choice, which is exactly the fall-back the
     owner kept seeing.

     The binding-bearing fields now follow the draft on every render. Everything
     else in the composer (goal text, ceilings, crew options) stays local, so
     typing is not fighting a store. */
  const settings = useMemo(() => {
    if (!draft) return localSettings;
    return {
      ...localSettings,
      sourcePolicy: draft.settings.sourcePolicy,
      /* Under a dynamic policy the local resolution is the live answer; the
         draft deliberately stores no list to resurrect. */
      ...(draft.settings.sourcePolicy === 'all-project-sources'
        ? {}
        : { filesInScope: draft.settings.filesInScope, namedSources: draft.settings.namedSources }),
      output: draft.settings.output,
    };
  }, [localSettings, draft]);
  /* §2 (owner constraint) — ONE WRITE PATH FOR BINDING-BEARING SETTINGS.
     `settings` now READS those fields from the durable draft, so a setter that
     only touched the local copy would be a write nobody could see: the next
     render would overwrite it from the draft. Rather than audit twenty
     callsites, the setter itself is durable — any update that touches a
     binding-bearing field is patched onto the draft as well. Everything else
     (goal, ceilings, crew preferences) stays local, so typing is not fighting
     the store. */
  const BINDING_KEYS = ['sourcePolicy', 'filesInScope', 'namedSources', 'output'] as const;
  const setSettings = (update: Partial<JobSettings> | ((s: Partial<JobSettings>) => Partial<JobSettings>)) => {
    /* Gate D exercised this setter while staging and exposed a React boundary
       violation in the Gate-B implementation: `patchJob` ran FROM INSIDE the
       `setLocalSettings` updater, updating HubWorkspace while React was still
       evaluating Composer's state transition. Compute once from the current
       authority and perform the two writes sequentially instead. */
    const current = settingsRef.current;
    const next = typeof update === 'function' ? update(current) : { ...current, ...update };
    if (draft) {
      /* ⚠️ A DYNAMIC PROJECT SCOPE IS NOT A FILE LIST (v6.6.4.2 P0).
         `all-project-sources` means "whatever this Project holds, now" — so
         persisting the resolved names would freeze a snapshot into the draft
         and a file added later would silently fall out of scope. The policy
         and the output are always durable; the resolved names are durable
         only when they ARE the owner's answer (an explicit selection). */
      const dynamic = next.sourcePolicy === 'all-project-sources';
      const keys = dynamic ? (['sourcePolicy', 'output'] as const) : BINDING_KEYS;
      const touched = keys.filter(k => next[k] !== current[k]);
      if (touched.length) {
        const patch: Partial<JobSettings> = {};
        for (const k of touched) (patch as Record<string, unknown>)[k] = next[k];
        patchJob(draft.id, j => ({ settings: { ...j.settings, ...patch } }));
      }
    }
    /* Keep same-tick callers from reading the previous presentation state. */
    settingsRef.current = next;
    setLocalSettings(next);
  };
  /* The derived view, for the durable comparison above. */
  const settingsRef = useRef(settings);
  settingsRef.current = settings;
  const [afterJobId, setAfterJobId] = useState(draft?.afterJobId ?? '');
  const [sourceMode, setSourceMode] = useState<'project' | 'roundtable' | 'repository' | 'audio' | 'previous' | 'external'>(draft?.codeJob || seeded?.requirements?.requiresRepository ? 'repository' : 'project');
  /* v6.6.6 §4 — the contained source staged for THIS draft. The workspace id is
     the draft's own id, exactly as Interact Coding keys a workspace by the
     conversation id, so two drafts never share a contained copy. */
  const [sourceSnapshot, setSourceSnapshot] = useState<SourceSnapshot | null>(() => repositorySnapshotForDraft(draft));
  const [sourceWorkspaceId] = useState(() => draft?.id ?? `job_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`);
  /* ── §7.1 — BUILD FROM PLAN: ATTACHING THE CONTRACT ──────────────────────
     The plan is read, hashed and PARSED here, in the browser, using the same
     `planClaims` parser the Test Bench CLI uses. If the appendix does not parse
     the attachment is refused with the parser's own message and line number:
     a job that carries a plan LocAI cannot read would promise to build claims
     nobody could enumerate. Freezing the receipt at attach time is what makes
     `Plan stale — replan required` meaningful later. */
  const [buildPlanError, setBuildPlanError] = useState('');
  const attachBuildPlan = async (file: File) => {
    setBuildPlanError('');
    try {
      const text = await file.text();
      /* v6.8.6.2 Gate I — the same parse/freeze/stage path, shared with text plans (buildPlanIntake). */
      const receipt = await stageBuildPlan(await freezeBuildPlanText(file.name, text), file.name, text);
      setSettings(s => ({ ...s, buildPlan: receipt }));
    } catch (error) {
      setBuildPlanError(error instanceof Error ? error.message : String(error));
    }
  };

  const attachAudio = async (file: File) => {
    const dataUrl = await new Promise<string>((resolve, reject) => { const reader = new FileReader(); reader.onload = () => resolve(String(reader.result)); reader.onerror = () => reject(reader.error); reader.readAsDataURL(file); });
    const durationSeconds = await new Promise<number>((resolve, reject) => { const audio = document.createElement('audio'); audio.preload = 'metadata'; audio.onloadedmetadata = () => { const d = Number.isFinite(audio.duration) ? audio.duration : 0; URL.revokeObjectURL(audio.src); resolve(d); }; audio.onerror = () => reject(new Error('This audio file could not be read.')); audio.src = URL.createObjectURL(file); });
    const originalBase64 = dataUrl.split(',')[1] ?? '';
    const format = (file.name.split('.').pop() || file.type.split('/').pop() || '').toLowerCase().replace('x-wav', 'wav');
    setSettings(s => ({ ...s, audioSource: { name: file.name, mimeType: file.type || `audio/${format}`, format, durationSeconds, originalBytes: file.size, originalBase64, payloadBase64: originalBase64, startSeconds: 0, endSeconds: durationSeconds, /* §7 (recovery) — the whole file IS the payload; there is no derivative and
       therefore no contained file. Claiming `/inputs/audio/<name>` here was a
       path that never existed. `materialized` means "what will be sent is
       decided", which for a whole-file scope is true from the moment it is
       attached; `path` stays empty until bytes are actually written. */
      materialized: true, path: '', sourceAssetId: `audio_${Date.now().toString(36)}` } }));
  };
  useEffect(() => {
    /* A draft that is explicitly standalone must not be re-bound to Project #1
       by this fallback; only an unbound, draft-less composer takes the default. */
    if (!draft && !projectId && !seed?.standalone && projects[0]) setProjectId(projects[0].id);
  }, [projects, projectId, draft, seed, setProjectId]);
  useEffect(() => {
    const p = projectId ? projects.find(x => x.id === projectId) ?? null : null;
    if (!p) return;
    /* Durable: this rebuilds Project scope, which is binding-bearing. */
    setSettings(s => {
      const next = composerScopeFromState(p, s);
      if (next.sourcePolicy === s.sourcePolicy
        && (next.filesInScope ?? []).join('\0') === (s.filesInScope ?? []).join('\0')
        && (next.namedSources ?? []).join('\0') === (s.namedSources ?? []).join('\0')) return s;
      return { ...s, ...next };
    });
  }, [projectId, projects]);
  const applyPreset = (p: JobPreset | null) => {
    setPreset(p);
    if (p) {
      setGoal(p.goal); setCrew(p.crew); setReplaceTeam(true);
      setSettings(s2 => ({ ...s2, ...(p.settings ?? {}), ...composerScopeFromState(projects.find(x => x.id === projectId), p.settings) }));
      if (p.requirements?.requiresRepository) setSourceMode('repository');
    }
  };
  const selectedPresets = crew.map(name => rolePresets.find(r => r.name === name)).filter((r): r is NonNullable<typeof r> => !!r);
  const displayedRoles = existingTeam && !replaceTeam ? draft!.roles : selectedPresets.map(p=>roleFromPreset(p,defaultTextModel(p.provider,catalogs[p.provider])));
  const lead=displayedRoles.find(r=>r.kind==='lead')??displayedRoles[0];
  const leadModel=lead?.model??'';
  const planningPriceKnown=!!lead&&!!leadModel&&!rateFor(lead.provider,leadModel).assumed;
  const setupIssues = displayedRoles.flatMap(r=>{const c=connections.find(c=>c.id===providerIdForSpeaker(r.provider));return !r.model||!catalogs[r.provider]?.some(m=>m.id===r.model)?[`${r.name}: choose a supported model on Team.`]:!c?.credentialPresent||c.configComplete===false?[`${r.name}: connect ${labelOf(r.provider)} in Accounts → Connections before planning.`]:[];});
  const projectionBase = draft ?? newJob('Draft projection', projectId, goal, settings);
  const planEst = planRange({ ...projectionBase, goal, projectId, roles: displayedRoles, settings: { ...projectionBase.settings, ...settings } });
  const project = projects.find(p => p.id === projectId);
  const inventory = projectFileInventory(project);
  const requirementProblems = [
    preset?.requirements?.requiresTicketBundle && !seed?.ticketIds?.length ? 'Start this workflow from Work Queue with selected tickets.' : '',
    preset?.requirements?.requiresRepository && !sourceSnapshot && !seed?.repoRootId ? (preset.sourceIntent === 'self' ? 'LocAI (This Repo) is unavailable or has not finished staging.' : 'Choose and stage a repository.') : '',
    preset?.requirements?.requiresBuildPlan && !settings.buildPlan ? 'Attach the external Build Plan.' : '',
    preset?.requirements?.requiresAudio && !settings.audioSource ? 'Attach an audio clip.' : '',
  ].filter(Boolean);
  const canCreate = goal.trim().length > 0 && (existingTeam || crew.length > 0) && requirementProblems.length === 0;

  /* §13 — two different questions, kept apart on purpose.
     `buildCrew` is the CONFIGURATION the owner set; the master never rewrites
     it. `effectiveFailover` is what the scheduler will actually do, which is
     the configuration AND the master together. Reading one for the other is
     exactly how the old card made turning the parent off look like the
     children had changed. */
  const buildCrew = buildCrewOf(settings);
  /* ⚠️ §2.6 — THIS USED TO SEARCH THE DOM FOR TEXT.
     It scanned every button/anchor for one whose text was exactly "Squad" and
     clicked it. That is not navigation; it is a side effect that silently does
     nothing the moment copy or structure changes. Navigation now comes from
     the app, as an explicit callback. */
  const openSquad = () => {
    if (onNavigate) onNavigate('hub-account');
  };
  /* v6.6.6.9 reissue (owner) — publish the draft's ready actions to the header pill (effect, not render). */
  const draftSummary = `Crew: ${existingTeam && !replaceTeam ? draft!.roles.length : selectedPresets.length} roles · Files: ${(settings.filesInScope ?? []).length + rtFiles.length} · Planning projection: ${planningPriceKnown ? `${fmtUsd(planEst.low)} – ${fmtUsd(planEst.high)}` : 'Unknown'} · Build Crew: ${buildCrew.enabled ? 'On' : 'Off'}${buildCrew.enabled ? ` · ${effectiveFailover(settings)}` : ''}`;
  useEffect(() => {
    publishComposerActions({ canCreate, summary: draftSummary, save: () => saveJobPreset({ name: name || 'Untitled preset', hint: goal.slice(0, 80), goal, crew, settings }), create: () => onCreate({ name, goal: afterJobId ? chainedGoal(jobs.find(j => j.id === afterJobId)!, goal) : goal, projectId, preset, crew, settings, afterJobId: afterJobId || undefined, replaceTeam, sourceFiles: rtFiles, workspaceId: sourceSnapshot ? sourceWorkspaceId : undefined }) });
  });
  useEffect(() => () => publishComposerActions(null), []);
  return (
    <div className="hub-composer nj-composer" data-tai-avoid>
      {onCancel && <button type="button" className="btn btn-ghost nj-close" onClick={onCancel} title="Back to the current job">×</button>}
      <section className="nj-card" data-section="identity">
        <div className="nj-card-head">
          <div className="nj-card-icon" aria-hidden>◉</div>
          <div>
            <h2 className="nj-title">Job identity & goal</h2>
            <p className="nj-sub">Tell the crew what we&rsquo;re building.</p>
          </div>
        </div>
        <div className="hub-composer-grid hub-composer-identity">
          <label className="hub-field" title="The shared project this crew works in. Files, memory and chats are the ones every space already sees."><span>Project</span>
            <select value={projectId} data-project-binding onChange={e => {
              const id = e.target.value;
              const next = projects.find(p => p.id === id) ?? null;
              /* §A10 — ONE transition, and it lands on the DURABLE draft at
                 once. The pre-v6.6.6.1 handler changed local state to '' and
                 left the persisted draft on Project #1 until something else
                 happened to persist it. */
              /* §5.2 — ONE write. When a draft exists it is the authority and
                 the only thing written; the derived `settings`/`projectId`
                 reads above re-render the controlled select from it. With no
                 draft (a seeded composer) the local copy is the authority. */
              if (draft) {
                patchJob(draft.id, j => {
                  const b = bindJobToProject(j.settings, next, isStandaloneJob(j) ? 'standalone' : 'project');
                  return { projectId: b.projectId, workspaceKind: b.workspaceKind, settings: { ...j.settings, ...b.settings } };
                });
                /* Keep the local copy's non-binding fields consistent so a
                   later local write cannot resurrect the old scope. */
                setLocalSettings(s2 => ({ ...s2, ...bindJobToProject(s2, next, projectId ? 'project' : 'standalone').settings }));
              } else {
                const binding = bindJobToProject(settings, next, projectId ? 'project' : 'standalone');
                setProjectId(binding.projectId);
                setSettings(s2 => ({ ...s2, ...bindJobToProject(s2, next, projectId ? 'project' : 'standalone').settings }));
              }
            }}>
              {projects.map(p => <option key={p.id} value={p.id}>{p.name}{p.origin ? ` · ${labelOf(p.origin === 'claude' ? 'anthropic' : p.origin as Speaker)}` : ''}</option>)}
              <option value="">{STANDALONE_OPTION_LABEL}</option>
            </select></label>
          <label className="hub-field" title="Short, for the list."><span>Job name</span><input value={name} onChange={e => setName(e.target.value)} placeholder="Untitled job" /></label>
          <label className="hub-field" title="A saved job: goal, crew and settings. Built-ins are protected; your own are editable on the Squad tab."><span>Preset</span>
            <select value={preset?.id ?? ''} onChange={e => applyPreset(presets.find(p => p.id === e.target.value) ?? null)}>
              <option value="">— none —</option>
              {/* v6.6.6.6 Gate C — Benchmarks are a first-class, labelled kind. */}
              <optgroup label="Workflows">
                {presets.filter(p => !p.benchmark).map(p => <option key={p.id} value={p.id} title={p.hint}>{p.name}{p.builtIn ? '' : ' (yours)'}</option>)}
              </optgroup>
              {presets.some(p => p.benchmark) && (
                <optgroup label="Benchmarks">
                  {presets.filter(p => p.benchmark).map(p => <option key={p.id} value={p.id} title={p.hint} data-benchmark={p.benchmark}>Benchmark · {p.name}{p.builtIn ? '' : ' (yours)'}</option>)}
                </optgroup>
              )}
            </select></label>
          <label className="hub-field" title="Continue intentionally from prior outputs. It includes prior context; it does not rerun the previous job."><span>Previous job context</span>
            <select value={afterJobId} onChange={e => setAfterJobId(e.target.value)}>
              <option value="">— none —</option>
              {jobs.filter(j => j.status === 'done').map(j => <option key={j.id} value={j.id}>{j.name}</option>)}
            </select></label>
        </div>
        <label className="hub-field hub-brief nj-goal" title="The Lead reads this and plans tasks from it. Say what done looks like; name files if you know them."><span>Goal</span>
          <textarea rows={4} value={goal} onChange={e => setGoal(e.target.value)} placeholder="What done looks like. Name files if you know them." maxLength={4000} />
          <span className="nj-count">{goal.length} / 4000</span>
        </label>
      </section>

      <section className="nj-card" data-section="crew">
        <div className="nj-card-head">
          <div className="nj-card-icon" aria-hidden>⬡</div>
          <div>
            <h2 className="nj-title">Crew</h2>
            <p className="nj-sub">Who will work on this?</p>
          </div>
          <button type="button" className="hub-linkbtn nj-manage" onClick={openSquad} title="Open Squad to edit role presets. Models and ceilings for this job stay on Team.">Manage presets →</button>
        </div>
        <details data-guided-setup aria-label="Crew recommendations"><summary>Why this crew?</summary><ul>{displayedRoles.map(r=><li key={r.id} data-recommended-role={r.name}>{r.name} · {r.model||'model needed'} — {r.canWrite?'writes in the approved workspace':'read-only'} · {r.ceilingUsd>0?`role hard stop $${r.ceilingUsd.toFixed(2)}`:'no role wallet ceiling'}</li>)}</ul></details>
        {!!setupIssues.length&&<div role="status" data-setup-issues>{setupIssues.map(x=><p key={x}>{x}</p>)}{suggestedCrew.length===2&&!existingTeam&&<button type="button" className="btn btn-ghost" onClick={()=>setCrew(suggestedCrew)}>Use connected crew</button>}</div>}
        {!!requirementProblems.length&&<div role="status">{requirementProblems.join(' ')}</div>}
        {existingTeam && !replaceTeam ? (
          <div>
            <div className="hub-fine">Current Team is preserved: {draft!.roles.map(r => r.name + ' (' + (r.model || r.provider) + ')').join(', ')}</div>
            <button type="button" className="btn btn-ghost" onClick={() => onEditTeam?.()}>Edit on Team</button>
            <button type="button" className="btn btn-ghost" onClick={() => setReplaceTeam(true)}>Replace Team from presets</button>
          </div>
        ) : (
          <>
            <div className="nj-crew-grid">
              {selectedPresets.map(r => {
                const model = r.model || defaultTextModel(r.provider, catalogs[r.provider]);
                return (
                  <div key={r.id} className="nj-role-card" style={{ ['--tint' as string]: tintOf(r.provider) }} title={`${r.brief}\n\nDefault provider: ${labelOf(r.provider)}${r.canWrite ? ' · may write' : ' · read-only'}`}>
                    <span className="nj-role-icon">{r.icon}</span>
                    <div className="nj-role-meta">
                      <strong>{r.name}</strong>
                      <span className="hub-fine">{labelOf(r.provider)} · {model || 'default'}</span>
                    </div>
                    <button type="button" className="nj-role-x" aria-label={`Remove ${r.name}`} onClick={() => setCrew(crew.filter(c => c !== r.name))}>×</button>
                  </div>
                );
              })}
            </div>
            <div className="nj-add-row">
              <select aria-label="Add role" value="" onChange={e => { const n = e.target.value; if (n && !crew.includes(n)) setCrew([...crew, n]); }}>
                <option value="">+ Add role</option>
                {rolePresets.filter(r => !crew.includes(r.name)).map(r => <option key={r.id} value={r.name}>{r.icon} {r.name}</option>)}
              </select>
            </div>
          </>
        )}
      </section>

      <div className="nj-split hub-composer-main" data-independent-draft-columns>
        <div className="nj-column" data-draft-column="sources"><section className="nj-card hub-sources-card" data-section="sources"><p className="hub-fine" data-recommended-boundary>{sourceSnapshot?'Contained copy; original source stays unchanged.':project?`${inventory.length} available Project files; only selected scope is read.`:'Standalone job workspace; no Project sources included.'}</p>
          <div className="nj-card-head">
            <div className="nj-card-icon" aria-hidden>▤</div>
            <div>
              <h2 className="nj-title">Sources &amp; context</h2>
              <p className="nj-sub">What are they working from?</p>
            </div>
          </div>
          <div className="nj-source-tabs" role="tablist">
            {([
              ['project', project ? 'Project files' : 'Project files · none'],
              ['roundtable', 'Roundtable'],
              ['repository', 'Repository'],
              ['audio', 'Audio clip'],
              ['previous', 'Previous job'],
              ['external', 'External input'],
            ] as const).map(([id, label]) => (
              <button key={id} type="button" role="tab" aria-selected={sourceMode === id} className={`nj-source-tab ${sourceMode === id ? 'on' : ''} ${id === 'project' && !project ? 'is-empty' : ''}`} data-source-tab={id} title={id === 'project' && !project ? 'Standalone — there is no Project, so no Project files are in scope.' : undefined} onClick={() => {
                setSourceMode(id);
              }}>{label}</button>
            ))}
          </div>
          {sourceMode === 'project' && (
            <div className="nj-source-body">
              {project && inventory.length > 0 ? (
                <>
                  <div className="nj-scope-line">
                    <strong>{(settings.filesInScope ?? []).length} file{(settings.filesInScope ?? []).length === 1 ? '' : 's'} in scope</strong>
                    <span hidden>{project.files.length} project file{project.files.length === 1 ? '' : 's'} in scope</span>
                    <span className="hub-fine">{project.name}</span>
                    <span style={{ flex: 1 }} />
                    <button type="button" className="hub-linkbtn" title="Every file this Project holds, now and later — a dynamic scope."
                      onClick={() => setSettings(s2 => ({ ...s2, ...defaultProjectScope(project) }))}>all</button>
                    <button type="button" className="hub-linkbtn" onClick={() => setSettings(s2 => ({ ...s2, filesInScope: [], namedSources: [], sourcePolicy: 'none' }))}>none</button>
                  </div>
                  {/* v6.6.5.1 §8 — selectable source chips in the shared chip
                      language. Each chip carries its CANONICAL file id, so the
                      visible selection, the `N files in scope` line and the
                      created job's source scope are the same set rather than
                      three lists that happen to agree today. Selection is by
                      name because that is what `scopeForSelectedFiles` and
                      `effectiveSourceNames` resolve against; the id is on the
                      element so a test can prove the chip is the record. */}
                  <div className="src-chips" data-inventory="project-files">
                    {inventory.map(f => {
                      const chosen = settings.filesInScope ?? [];
                      const on = chosen.includes(f.name);
                      return (
                        <button key={f.id} type="button" className={`src-chip ${on ? 'on' : ''}`}
                          data-file-id={f.id} data-file-name={f.name} aria-pressed={on}
                          onClick={() => setSettings(s2 => ({ ...s2, ...scopeForSelectedFiles(project, on ? (s2.filesInScope ?? []).filter(n => n !== f.name) : [...(s2.filesInScope ?? []), f.name]) }))}
                          title={`${f.bytes.toLocaleString()} chars${on ? ' · in scope' : ' · not in scope'}`}>
                          {on && <span className="src-chip-mark" aria-hidden>✓</span>}
                          <span className="src-chip-name">{f.name}</span>
                        </button>
                      );
                    })}
                  </div>
                </>
              ) : project
                ? <div className="hub-fine">This project has no files yet. The crew works from the goal alone.</div>
                /* v6.6.6.6 Gate I2 — Standalone: there is NO Project, so nothing here
                   may look selected. The job's own workspace is its file authority. */
                : <div className="nj-no-project" data-no-project>
                    <strong>Standalone — no Project</strong>
                    <span className="hub-fine">No Project files are in scope. This job reads and writes only its own job files; add sources from the other tabs or choose a Project above.</span>
                  </div>}
            </div>
          )}
          {sourceMode === 'roundtable' && <div className="nj-source-body"><RoundtableSourcePicker value={rtFiles} onChange={setRtFiles} /></div>}
          {sourceMode === 'repository' && (
            /* ── v6.6.6 §4 — INPUT MEANS INPUT ──────────────────────────────
               This tab used to show an **Output** selector, so `Repository`
               named two opposite things: the code we work FROM here, and where
               writes LAND in Run Setup. Output already exists in Run Setup and
               is unchanged; the duplicate is gone. What was missing entirely
               was any owner-facing way to bring code IN — which is precisely
               what blocked the first live self-heal smoke, with a hardened ZIP
               intake sitting one call away in scripts/heal/intake.mjs. */
            <div className="nj-source-body">
              <SourceIntakeCard
                workspaceId={sourceWorkspaceId}
                snapshot={sourceSnapshot}
                preferredRootId={preset?.sourceIntent === 'self' ? 'self' : undefined}
                clearLabel="Remove Repository"
                onClear={async () => {
                  if (draft && jobHasExecuted(draft)) return { ok: false, error: 'This repository can no longer be removed because work has executed.' };
                  const discarded = await healDiscard(sourceWorkspaceId);
                  if (!discarded.ok) return { ok: false, error: discarded.error ?? 'The contained repository could not be discarded.' };
                  if (draft && !removeRepositoryFromJob(draft.id)) return { ok: false, error: 'This repository can no longer be removed because work has executed.' };
                  setSettings(s => ({ ...s, containedSource: undefined, repoRoot: undefined }));
                  return { ok: true };
                }}
                onSnapshot={next => {
                  setSourceSnapshot(next);
                  /* The job's source scope IS the contained copy once one
                     exists, so the count and the execution scope stay one set. */
                  setSettings(s => ({
                    ...s,
                    containedSource: next
                      ? { kind: next.kind, label: next.label, files: next.fileCount, bytes: next.totalBytes, fingerprint: next.fingerprint, rootId: next.rootId }
                      : undefined,
                  }));
                }}
              />
            </div>
          )}
          {sourceMode === 'audio' && (
            <div className="nj-source-body audio-source-card" data-audio-source>
              {!settings.audioSource ? (
                <label className="audio-source-drop"><strong>Attach audio</strong><span>Local bytes stay canonical; nothing is sent until Run.</span>
                  <input type="file" accept="audio/*,.wav" onChange={e => { const f = e.target.files?.[0]; if (f) void attachAudio(f); }} />
                </label>
              ) : (
                /* §14/§15 — the canonical Audio Clip Source. Waveform, playback,
                   scrub, handles, direct times, Play Selection, and a
                   materialization that writes REAL bytes into the contained
                   workspace with clip and source hashes. The tablature policy
                   applies when the goal is a tablature task, and is enforced
                   again in preflight before any fetch (§16). */
                <AudioClipSource
                  source={settings.audioSource}
                  jobId={sourceSnapshot ? sourceWorkspaceId : draft?.id}
                  tablature={/tablature|guitar tab/i.test(goal)}
                  onChange={next => setSettings(s => ({ ...s, audioSource: next }))}
                  onRemove={() => setSettings(s => ({ ...s, audioSource: undefined }))}
                />
              )}
            </div>
          )}
          {sourceMode === 'previous' && (
            <div className="nj-source-body">
              <label className="hub-field"><span>Previous Job Context</span>
                <select value={afterJobId} onChange={e => setAfterJobId(e.target.value)}>
                  <option value="">— none —</option>
                  {jobs.filter(j => j.status === 'done').map(j => <option key={j.id} value={j.id}>{j.name}</option>)}
                </select>
              </label>
              <div className="hub-fine">Includes prior outputs as context. It does not rerun the previous job.</div>
            </div>
          )}
          {sourceMode === 'external' && (
            <div className="nj-source-body">
              <div className="nj-drop">Drag & drop is available on Ticket attachments. For job sources, pick Project files or Roundtable files above — exact bytes are captured at create.</div>
            </div>
          )}
        </section><section className="nj-card" data-section="build-from-plan" data-build-from-plan>
            <div className="nj-card-head">
              <div className="nj-card-icon" aria-hidden>◇</div>
              <div>
                <h2 className="nj-title">Build From Plan</h2>
                <p className="nj-sub">Build a release against a frozen build plan and its release claims.</p>
              </div>
            </div>
            {!settings.buildPlan ? (
              <label className="bfp-drop">
                <strong>Attach a build plan</strong>
                <span>Markdown with a machine-readable claim appendix. It is hashed and parsed here; nothing is sent.</span>
                <input type="file" accept=".md,text/markdown,text/plain"
                  onChange={e => { const f = e.target.files?.[0]; if (f) void attachBuildPlan(f); }} />
              </label>
            ) : (
              <div className="bfp-summary">
                <strong>{settings.buildPlan.label}</strong>
                <span className="hub-fine">
                  release {settings.buildPlan.release} · {settings.buildPlan.claims.length} claims ·
                  {' '}{settings.buildPlan.claims.filter(c => c.required && !c.deferredBy).length} required ·
                  {' '}plan SHA <code>{settings.buildPlan.sha256.slice(0, 12)}</code> ·
                  {' '}claim manifest <code>{settings.buildPlan.claimManifestSha256.slice(0, 12)}</code>
                </span>
                <span className="hub-fine">
                  The Lead receives the plan path, this SHA and the exact claim ids. Every required claim must be
                  mapped to a task before the plan can be approved.
                </span>
                <button type="button" className="hub-linkbtn" onClick={() => setSettings(s => ({ ...s, buildPlan: undefined }))}>Remove</button>
              </div>
            )}
            {buildPlanError && <p className="bench-stage-error" role="alert">This plan was not accepted: {buildPlanError}</p>}
          </section></div>
        <div className="nj-column" data-draft-column="run"><section className="nj-card" data-section="run">
            <div className="nj-card-head">
              <div className="nj-card-icon" aria-hidden>⚙</div>
              <div>
                <h2 className="nj-title">Run setup</h2>
                <p className="nj-sub">How should it run?</p>
              </div>
            </div>
            <p className="hub-fine" data-run-recommendation>Known planning projection: {planningPriceKnown?`${fmtUsd(planEst.low)}–${fmtUsd(planEst.high)}`:'Unknown'}. Choose Output and Review for the result you need. Parallel workers share the job target; role wallets remain hard stops. Native artifact checks need no hosted execution.</p><div data-normal-run-setup className="nj-run-grid">
              <label className="hub-field" title="Where writes go.">Output
                <select value={settings.output ?? 'project'} onChange={e => setSettings(s => ({ ...s, output: e.target.value as JobSettings['output'] }))}>
                  <option value="project">Project files</option><option value="job">job workspace (standalone)</option><option value="repo">repository (dev launcher)</option>
                </select>
              </label>
              <label className="hub-field" title="Roles running at once."><span>Parallel workers</span>
                <select value={settings.maxParallel ?? 3} onChange={e => setSettings(s => ({ ...s, maxParallel: Math.max(1, Math.min(5, Number(e.target.value) || 3)) }))}>
                  {[1, 2, 3, 4, 5].map(n => <option key={n} value={n}>{n}</option>)}
                </select>
              </label>
              <label className="hub-field"><span>Review policy</span>
                <ReviewPolicySelect value={reviewPolicyOf(settings.reviewPolicy || settings.reviewGate !== undefined ? settings : { reviewPolicy: 'final-output' })} onChange={p => setSettings(s => ({ ...s, ...withReviewPolicy(p) }))} />
              </label>
              <label className="hub-field" title="Stop the whole job at this spend. 0 = none."><span>Job ceiling $</span>
                <input type="number" min={0} step={0.5} value={settings.jobCeilingUsd ?? 0} onChange={e => setSettings(s => ({ ...s, jobCeilingUsd: Math.max(0, Number(e.target.value) || 0) }))} />
              </label>
            </div>
            {/* v6.8.2.1 Lane C — one Spending posture replaces the two owner-facing Unknown switches. */}
            <SpendingPosture fullSend={settings.fullSend} state={settings.fullSend ? (settings.fullSend.disarmedAt ? 'disarmed' : 'armed') : 'inactive'} ceilingUsd={settings.jobCeilingUsd ?? 0} legacyUnknownApproved={!!settings.allowUnknownSpend}
              posture={settings.spendPosture} onPosture={spendPosture => setSettings(s => ({ ...s, spendPosture }))}
              onRevokeLegacy={() => setSettings(s => ({ ...s, allowUnknownSpend: false }))}
              onArm={o => setSettings(s => ({ ...s, fullSend: { armedAt: Date.now(), uncapped: o.uncapped, ...(o.uncapped && o.uncappedConfirmed ? { uncappedConfirmedAt: Date.now() } : {}) } }))}
              onDisarm={() => setSettings(s => ({ ...s, fullSend: undefined }))} />
            <ExecutionControl value={settings.execution} surface="hub" hideUnknownCost onChange={execution=>setSettings(s=>({...s,execution}))}/>
          </section><section className="nj-card" data-section="resilience" data-build-crew>
            <div className="nj-card-head">
              <div className="nj-card-icon" aria-hidden>♻</div>
              <div>
                <h2 className="nj-title">Resilience / Build Crew</h2>
                <p className="nj-sub">Keep this job going, even if a model stops.</p>
              </div>
              <label className="nj-toggle" title="Master switch. It turns recovery behaviour on and off. It does not change what the options below are set to.">
                <span>{buildCrew.enabled ? 'On' : 'Off'}</span>
                <input type="checkbox" data-build-crew-master checked={buildCrew.enabled}
                  onChange={e => setSettings(s => ({ ...s, buildCrew: setBuildCrewPreference(s, 'enabled', e.target.checked) }))} />
              </label>
            </div>
            {/* ⚠️ NOT aria-disabled. The children stay editable while the master
                is off — that is the point of retaining configuration — so
                telling assistive technology they are disabled would be a lie
                about operability. Inactivity is conveyed by the visible state
                (`On · inactive`, dimming, the explanatory line below) and by
                `data-crew-active`, never by a semantics claim the control does
                not honour. */}
            <label className="hub-rail-row"><span>If a worker stops</span><select value={buildCrew.recoveryPolicy ?? (buildCrew.autoFailover ? 'cost-aware' : 'ask')} onChange={e=>setSettings(s=>({...s,buildCrew:{...buildCrewOf(s),recoveryPolicy:e.target.value as 'ask'|'resume-same'|'cost-aware'}}))}><option value="ask">Ask me</option><option value="resume-same">Resume same worker</option><option value="cost-aware">Cost-aware failover</option></select></label>
            <div className={`nj-res-rows ${buildCrew.enabled ? '' : 'crew-inactive'}`} data-build-crew-children data-crew-active={buildCrew.enabled ? 'true' : 'false'}>
              {([
                ['durableCheckpoints', 'Durable checkpoints', 'A Build Ledger checkpoint is stored before every provider call, so a replacement worker gets receipts rather than a replay.'],
                ['resumeSameWorkspace', 'Resume same workspace', 'A replacement worker continues the same contained copy. Drift blocks resume rather than fabricating continuity.'],
              ] as const).map(([key, label, help]) => (
                <label className="nj-res-row" key={key} title={help}>
                  <span>{label}</span>
                  <input type="checkbox" data-build-crew-child={key} checked={buildCrew[key]}
                    onChange={e => setSettings(s => ({ ...s, buildCrew: setBuildCrewPreference(s, key, e.target.checked) }))} />
                  {/* §23.7 — the state carries a word and a tone, not a tick alone.
                      A child that is ON while the master is OFF says so: its
                      configuration is intact and simply not running. */}
                  <span className={`nj-pill ${buildCrew[key] ? (buildCrew.enabled ? 'on' : 'held') : ''}`}>
                    {buildCrew[key] ? (buildCrew.enabled ? 'On' : 'On · inactive') : 'Off'}
                  </span>
                </label>
              ))}
            </div>
            {!buildCrew.enabled && (
              <p className="hub-fine">
                Build Crew is off, so none of this runs. Your settings above are kept exactly as they are and come
                back unchanged when you turn it on.
              </p>
            )}
          </section></div>
      </div>

      {seed?.ticketIds?.length ? <div className="hub-fine" data-repair-bundle-summary>Repair Bundle: {seed.ticketIds.length} selected ticket{seed.ticketIds.length === 1 ? '' : 's'}{seed.repoRootId ? ` · contained code job on repository “${seed.repoRootId}” (fixed copy)` : ''}{seed.releaseBucket ? ` · target ${seed.releaseBucket}` : ''} · structured context retained</div> : null}
      {requirementProblems.length > 0 && <div className="hub-attention" role="status" data-preset-requirements><span className="hub-fine">{requirementProblems.join(' ')}</span>{preset?.requirements?.requiresTicketBundle && !seed?.ticketIds?.length && <button type="button" className="btn btn-ghost btn-sm" onClick={() => onNavigate?.('hub-queue')}>Open Work Queue</button>}</div>}

      {/* v6.6.6.9 reissue (owner) — Save as preset / Create job moved into the draft-stage header pill. */}
    </div>
  );
}

// ── Team ─────────────────────────────────────────────────────────────────────
/* ── v6.4.2 (§10) — HUB APPROVAL TRAY ───────────────────────────────────────
   One queue for everything waiting on the user in this job: repository writes
   (which already had a queue, but only on the Board tab) and the memory acts a
   role may request but not grant — Core promotion, deletion outside its own run
   tier, and any claim to Accepted Fact or Decision.

   Each card states requester, action, target scope, reason and incremental cost
   where there is one, because "approve?" with no subject is how consent fatigue
   starts. Nothing here spends: approving a memory request runs a local command,
   and the repo path keeps its own backup/typecheck/rollback flow. */
function ApprovalTray({ job, engine }: { job: HubJob; engine: HubEngineDeps }) {
  void engine;
  const [busy, setBusy] = useState<string | null>(null);
  const memory = job.tasks.flatMap(t => (t.pendingMemory ?? []).filter(m => m.status === 'pending').map(m => ({ task: t, m })));
  const repo = job.tasks.flatMap(t => (t.pendingWrites ?? []).filter(w => w.status === 'pending').map(w => ({ task: t, w })));
  const total = memory.length + repo.length;

  /* The attention state is derived from the queue, so emptying it here also
     clears the top-bar dot rather than leaving a permanent badge. */
  useEffect(() => { if (total === 0) settleApprovalAttention(job.id); }, [total, job.id]);
  if (total === 0) return null;

  const WHAT: Record<string, string> = {
    promote: 'Promote to Core memory',
    delete: 'Delete a memory entry',
    authority: 'Mark as approved truth',
  };
  return (
    <div className="hub-approvals" role="region" aria-label="Waiting for your approval">
      <div className="hub-approvals-head">
        Waiting for you
        <span className="hub-approvals-count">{total}</span>
      </div>

      {memory.map(({ task, m }) => (
        <div key={m.id} className="hub-approval">
          <div>
            <div className="hub-approval-what">
              {WHAT[m.kind] ?? m.kind}{m.authority ? ` — ${m.authority}` : ''}
            </div>
            <div className="hub-approval-scope">{m.path}</div>
            <div className="hub-approval-meta">
              {m.roleName} · {task.title} · {m.why}
              <br />
              {m.kind === 'promote'
                ? 'Every model in every space will be able to read this once promoted.'
                : m.kind === 'delete'
                  ? 'This is outside the run\'s own memory tier.'
                  : 'The role recorded this as a proposal; approving marks it user-approved truth.'}
              {' '}<span className="hub-approval-cost">no additional cost</span>
            </div>
          </div>
          <div className="hub-approval-actions">
            <button className="approve" disabled={busy === m.id}
              onClick={() => { setBusy(m.id); void approveMemoryRequest(job.id, task.id, m.id).then(() => setBusy(null)); }}
              title="Grant this authority. The entry records that you approved it.">
              {busy === m.id ? 'Working…' : '✓ Approve'}
            </button>
            <button className="deny" onClick={() => rejectMemoryRequest(job.id, task.id, m.id)}
              title="Decline. The entry stays as the role wrote it — an observation or proposal.">✕ Decline</button>
          </div>
        </div>
      ))}

      {repo.map(({ task, w }) => (
        <div key={w.id} className="hub-approval">
          <div>
            <div className="hub-approval-what">Repository write</div>
            <div className="hub-approval-scope">{w.path}</div>
            <div className="hub-approval-meta">
              {task.title} · {w.why}
              <br />
              Backed up, written, then typechecked — a failing <code>tsc -b</code> restores the file exactly as it was.
              {' '}<span className="hub-approval-cost">no additional cost</span>
            </div>
          </div>
          <div className="hub-approval-actions">
            <button title="Open the Board tab to read the diff before applying." onClick={() => document.querySelector<HTMLButtonElement>('.hub-tab:nth-child(2)')?.click()}>◧ Review on Board</button>
          </div>
        </div>
      ))}
    </div>
  );
}

function Team({ job, catalogs, presets, connections, focusRole }: { job: HubJob; catalogs: HubWorkspaceProps['catalogs']; presets: ReturnType<typeof usePresets>['roles']; connections: ProviderConnection[]; focusRole?:string|null }) {
  /* ── v6.4.2 (§29/§30) — ELIGIBILITY COMES FROM ONE PLACE ────────────────────
     `connectionFor` maps a Speaker to its connection record, and `roleRoster`
     resolves that provider's catalogue through `resolveRoster`. Both are thin
     on purpose: the rules live in utils/rosters.ts, and this component's job is
     to render them, not to restate them. */
  useEffect(()=>{if(focusRole){const el=document.getElementById(`hub-role-${focusRole}`);el?.scrollIntoView?.({block:'nearest'});el?.focus?.();}},[focusRole]);
  const connectionFor = useCallback(
    (speaker: Speaker) => connections.find(c => c.id === providerIdForSpeaker(speaker)),
    [connections],
  );
  const roleRoster = useCallback(
    (speaker: Speaker, current: string) => {
      const candidates = catalogs[speaker] ?? [];
      // Keep whatever the role already holds in the list even if it is no
      // longer offered, so an existing job renders its own configuration
      // rather than appearing to have no model at all.
      const withCurrent = current && !candidates.some(m => m.id === current)
        ? [...candidates, { id: current, label: current }]
        : candidates;
      // §22 — a Hub role is crew work. A creative service offered here would be
      // a wrong answer wearing the shape of a choice.
      return resolveRoster(providerIdForSpeaker(speaker), withCurrent, connectionFor(speaker), { modelClass: 'crew' });
    },
    [catalogs, connectionFor],
  );
  const [drag, setDrag] = useState<string | null>(null);
  const patchRole = (id: string, patch: Partial<HubRole>) => { editJob(job.id, j => ({ roles: j.roles.map(r => r.id === id ? { ...r, ...patch } : r), ...staleAfterEdit(j) })); refreshEstimate(job.id); };
  const reorder = (from: string, to: string) => editJob(job.id, j => {
    const roles = [...j.roles]; const i = roles.findIndex(r => r.id === from); const k = roles.findIndex(r => r.id === to);
    if (i < 0 || k < 0) return {}; const [m] = roles.splice(i, 1); roles.splice(k, 0, m); return { roles, ...staleAfterEdit(j) };
  });
  return (
    <div className="hub-teams">
      {isHistoricalJob(job) && <div className="hub-attention" role="status"><strong>Read-only history</strong><span className="hub-fine">This job ran and is kept as evidence. Use Create revision or Chain a job to change the crew.</span></div>}
      <CodeWorkspacePanel job={job} readOnly={isHistoricalJob(job)} />
      <fieldset className="hub-readonly-scope" disabled={isHistoricalJob(job)}>
      <div className="hub-kicker">The crew <Tip text="Each role binds one model, one dollar ceiling, one permission (may it write?) and the hosted tools its provider has for that model. Drag the ⋮⋮ handle to reorder. Exactly one role is the Lead." /></div>
      <div className="hub-roles">
        {job.roles.map(r => {
          const capabilityRows = r.resource === 'ollama' ? [] : hubToolTruth(keyOf(r.provider), r.model || undefined);
          const audioCapability = r.resource === 'ollama'
            ? 'unknown'
            : audioCapabilityOf({ provider: r.provider, model: r.model });
          const audioCapabilityLabel = audioCapability === 'audio-input'
            ? 'Audio input ✓'
            : audioCapability === 'unknown' ? 'Audio input Unknown' : 'Audio input unavailable';

          const { assumed } = r.resource === 'ollama' ? { assumed: false } : r.model ? rateFor(r.provider, r.model) : { assumed: true };
          return (
            <div key={r.id} id={`hub-role-${r.id}`} tabIndex={-1} data-crew-role={r.id} className={`hub-role ${drag === r.id ? 'dragging' : ''} ${r.kind === 'lead' ? 'is-lead' : ''} ${r.kind === 'lead' && isJobPlanning(job.id) ? 'is-planning' : ''}`}
              onDragOver={e => e.preventDefault()} onDrop={() => { if (drag && drag !== r.id) reorder(drag, r.id); setDrag(null); }}
              style={{ borderTop: `3px solid ${tintOf(r.provider)}` }}>
              <div className="hub-role-head">
                <span className="hub-handle" draggable onDragStart={() => setDrag(r.id)} onDragEnd={() => setDrag(null)} title="Drag to reorder">⋮⋮</span>
                <span className="hub-role-icon">{r.icon}</span>
                {r.kind === 'lead' && isJobPlanning(job.id) && <span className="hub-role-planning" data-lead-planning><span className="mc-state-dot is-pulsing" aria-hidden />Planning</span>}
                <input className="hub-role-name" value={r.name} onChange={e => patchRole(r.id, { name: e.target.value })} title="Role name — the Lead assigns tasks by it." />
                <button type="button" disabled={r.resource === 'ollama'} className={`hub-lead-btn ${r.kind === 'lead' ? 'on' : ''}`} onClick={() => patchJob(job.id, j => ({ roles: j.roles.map(x => ({ ...x, kind: x.id === r.id ? 'lead' : 'worker' })), ...staleAfterEdit(j) }))} title={r.kind === 'lead' ? 'This role plans and reviews.' : 'Make this role the Lead (the current Lead becomes a worker).'}>◆ Lead</button>
                <button className="btn btn-ghost" onClick={() => editJob(job.id, j => ({ roles: j.roles.filter(x => x.id !== r.id), ...staleAfterEdit(j) }))} title="Remove this role">✕</button>
              </div>
              {(() => { const pv = roleSelectionBasis(r); return (
                <div className={`hub-role-basis is-${pv.basis}`} data-role-basis={pv.basis} title={`${pv.detail}${pv.inferred ? ' (inferred for a role saved before v6.6.6.6)' : ''}`}>
                  {pv.label}{pv.inferred ? ' · inferred' : ''}
                </div>
              ); })()}
              {r.resource === 'ollama' ? <>
                <div className="hub-fine">Local Scribe is retired. This seat is kept for the record and will not run. Remove it or assign a cloud worker.</div>
              </> : <>
              <label className="hub-field" title="Which provider answers for this role."><span>Provider</span>
                <select value={r.provider} onChange={e => { const p = e.target.value as Speaker; patchRole(r.id, { provider: p, model: defaultTextModel(p, catalogs[p]), tools: {}, requestedModelConfig: undefined, selectionBasis: 'owner-selection', selectionDetail: 'You changed the provider; its default model filled the seat.' }); }}>
                  {/* v6.4.2 (§29/§30) — a provider with no usable connection is
                      shown DISABLED with its reason, not omitted. A short list is
                      how a user concludes a provider does not exist (C5.6). */}
                  {SPEAKERS.map(s => {
                    const sel = providerSelectable(connectionFor(s.id));
                    return (
                      <option key={s.id} value={s.id} disabled={!sel.ok && s.id !== r.provider} title={sel.detail}>
                        {s.label}{sel.ok ? '' : ' — not connected'}
                      </option>
                    );
                  })}
                </select>
                {(() => { const sel = providerSelectable(connectionFor(r.provider)); return sel.ok ? null : <span className="hub-fine">{sel.detail}</span>; })()}
                </label>
              <label className="hub-field" title={`The exact model this role spends on, from your live catalog.${assumed ? ' Rate for the estimate is assumed (not in the pricing table).' : ''}`}><span>Model</span>
                <select value={r.model} onChange={e => patchRole(r.id, { model: e.target.value, requestedModelConfig: undefined, selectionBasis: 'owner-selection', selectionDetail: undefined })}>
                  {!r.model && <option value="">pick a model</option>}
                  {/* THE SINGLE ELIGIBILITY SEAM. This picker asks
                      `resolveRoster` rather than re-deriving connection or
                      region rules locally — those rules already disagreed once
                      across five provider vocabularies, and a second copy here
                      would be the sixth. */}
                  {roleRoster(r.provider, r.model).map(m => (
                    <option key={m.id} value={m.id} disabled={!m.eligible && m.id !== r.model} title={m.detail}>
                      {rosterLabel(m)}{m.eligible ? '' : ` — ${m.reason === 'region-unavailable' ? 'not in this region' : 'unavailable'}`}
                    </option>
                  ))}
                </select>
                {(() => {
                  const picked = roleRoster(r.provider, r.model).find(m => m.id === r.model);
                  return picked && !picked.eligible ? <span className="hub-fine hub-warn">{picked.detail}</span> : null;
                })()}
                </label>
              <div className="hub-capability-facts" aria-label="Model capabilities" data-capability-facts={r.id}>
                <span>{audioCapabilityLabel}</span><span>Files: {capabilityRows.some(row=>row.spec.requiresConfig)?'provider store available':'workspace context'}</span>
                <span>Structured output: {String(capabilityState(providerIdForSpeaker(r.provider),r.model,'structuredOutput').state).replace('unknown','Unknown')}</span>
                <span className="hub-worker-environments" data-team-environments={r.id}>{executionEnvironments(keyOf(r.provider),r.model,'hub').map(e=>e.label).join(' / ')||'Model context'}</span>
              </div>
              <label className="hub-field" title="Dollar ceiling for this role in this job. At the ceiling this role stops. Opt-in cost-aware recovery may use a separate replacement wallet within the remaining job ceiling. 0 = none."><span>Ceiling $</span>
                <input type="number" min={0} step={0.25} value={r.ceilingUsd} onChange={e => patchRole(r.id, { ceilingUsd: Math.max(0, Number(e.target.value) || 0) })} /></label>
              <label className="hub-field hub-check" title="May this role write? Project files land as revisions; repository writes queue for your approval."><input type="checkbox" checked={r.canWrite} onChange={e => patchRole(r.id, { canWrite: e.target.checked })} /> <span>May write</span></label>
              <div className="hub-field hub-brief" title="Hosted tools this provider offers for this model — from the registry, not a list somebody typed. Computer/browser use is left out: it is HITL and not for an unattended crew.">
                <span>Tools &amp; access</span>
                {capabilityRows.filter(row=>row.spec.requiresConfig).map(row=><ProviderStoreTool key={row.spec.id} provider={registryKeyFor(r.provider)} field={row.spec.requiresConfig!} value={String(r.tools[row.spec.requiresConfig as keyof SpeakerTools]??'')} enabled={!!r.tools[row.spec.id as keyof SpeakerTools]} label={row.spec.id==='attachmentSearch'?'Attachments':'Files'} disabledReason={!row.hubEnabled?row.reason:undefined} onChange={(v,next)=>patchRole(r.id,{tools:{...r.tools,[row.spec.requiresConfig!]:v,[row.spec.id]:next}})}/>)}
                <CapabilityChips rows={capabilityRows.filter(row=>!row.spec.requiresConfig)} enabled={id=>!!r.tools[id as keyof SpeakerTools]} onToggle={id=>patchRole(r.id,{tools:{...r.tools,[id]:!r.tools[id as keyof SpeakerTools]}})}/>
              </div>
              <RoleModelControls jobId={job.id} role={r} readOnly={isHistoricalJob(job)} />
              {/* v6.6.6.4 reissue — the read-only Capabilities / controls disclosure is gone: RoleModelControls above now shows the same facts as working controls. */}
              </>}
              <label className="hub-field hub-brief" title="The role's standing instruction. It rides on every turn this role takes."><span>Brief</span><textarea rows={4} value={r.brief} onChange={e => patchRole(r.id, { brief: e.target.value })} /></label>
              <div className="hub-role-spend" title="Spent by this role in this job so far.">spent {spendTruthLabel(jobSpendTruth(job,{roleId:r.id}))}{r.ceilingUsd ? ` / ${fmtUsd(r.ceilingUsd)}` : ''}</div>
            </div>
          );
        })}
        <div className="hub-role hub-role-add">
          <div className="hub-kicker">Add a role <Tip text="From your role presets. Edit or add presets on the Squad tab." /></div>
          {presets.map(p => (
            <button key={p.id} className="btn btn-ghost" style={{ ['--tint' as string]: tintOf(p.provider) }} onClick={() => { const r = roleFromPreset(p, defaultTextModel(p.provider, catalogs[p.provider])); if (r.kind === 'lead' && job.roles.some(x => x.kind === 'lead')) r.kind = 'worker'; patchJob(job.id, j => ({ roles: [...j.roles, r], ...staleAfterEdit(j) })); refreshEstimate(job.id); }} title={p.brief}>{p.icon} {p.name}{p.builtIn ? '' : ' (yours)'}</button>
          ))}
        </div>
      </div>
      </fieldset>
    </div>
  );
}

// ── Crew room (v6.1.2) ───────────────────────────────────────────────────────
/* Ty: "the user should have visibility into everything every team member is
   saying. prompts they're giving other models, delegation, etc, and the user
   needs to be able to tell more plainly when a job is working."

   One clarification this room makes concrete: no model prompts another model.
   The Lead writes task titles and details; the APP assembles each worker's turn
   from its brief, the goal, the files index, the task, and the results of the
   tasks it depends on. So "what they said to each other" is the assembled
   prompt plus the reply, and both are now kept on the task (hub.ts roleTurn).
   Nothing here is new information the app did not already have — it was being
   thrown away. */
/** The exact turn LocAI assembled for a task, opened from a thread entry. */
function openTaskPrompt(job: HubJob, taskId: string): void {
  const t = job.tasks.find(x => x.id === taskId);
  if (t?.prompt) openPreview({ kind: 'file', title: `What ${job.roles.find(r => r.id === executionRoleForTask(job, t))?.name ?? 'the member'} was told · ${t.title}`, name: `${t.title} prompt.md`, text: t.prompt, source: 'assembled by LocAI' });
}

function CrewRoom({ job, engine }: { job: HubJob; engine: HubEngineDeps }) {
  const [openPrompt, setOpenPrompt] = useState<string | null>(null);
  /* v6.8.7.5 Gate 2 — the Room: "Everyone" plus one row per member on the left, the selected thread on the right. */
  const [thread, setThread] = useState<string>('everyone');
  useEffect(() => setThread('everyone'), [job.id]);
  const member = job.roles.find(r => r.id === thread);
  const waitingRoles = waitingOnOwner(job).roleIds;
  const [, tick] = useState(0);
  const anyRunning = job.tasks.some(t => t.status === 'doing');
  useEffect(() => {
    if (!anyRunning) return;
    const t = window.setInterval(() => tick(n => n + 1), 1000);
    return () => window.clearInterval(t);
  }, [anyRunning]);

  if (!job.roles.length) return <div className="hub-empty">No roles yet — build the crew on Team.</div>;

  return (
    <div className="hub-crew" data-crew-room>
      <div className="hub-room">
        <nav className="hub-room-members" aria-label="Crew conversations">
          <button type="button" className={`hub-room-member ${!member ? 'active' : ''}`} aria-pressed={!member} data-room-thread="everyone" onClick={() => setThread('everyone')}><span className="hub-room-name">Everyone</span>{waitingRoles.length > 0 && <WaitingMark />}</button>
          {job.roles.map(r => (
            <button key={r.id} type="button" className={`hub-room-member ${member?.id === r.id ? 'active' : ''}`} aria-pressed={member?.id === r.id} data-room-thread={r.id} style={{ ['--tint' as string]: tintOf(r.provider) }} onClick={() => setThread(r.id)}>
              <span className="hub-role-icon">{r.icon}</span><span className="hub-room-name">{r.name}</span>
              {waitingRoles.includes(r.id) ? <WaitingMark /> : job.tasks.some(t => t.status === 'doing' && executionRoleForTask(job, t) === r.id) && <span className="hub-pulse" aria-label="working" />}
            </button>
          ))}
        </nav>
        <HubThreadView job={job} engine={engine} size="room" scope={member ? { roleId: member.id } : {}} title={member ? `${member.icon} ${member.name}` : 'Everyone'} onOpenPrompt={id => openTaskPrompt(job, id)} />
      </div>
      <div className="hub-kicker">
        The room
        <Tip text="Every member's turn, as it happens: exactly what the app told them, what they are saying, and every tool call they made. Nobody here talks to anybody else directly — the Lead writes the tasks and the app assembles each turn from them." />
      </div>
      <div className="hub-crew-cols">
        {job.roles.filter(r => !member || r.id === member.id).map(r => {
          const mine = job.tasks.filter(t => executionRoleForTask(job,t) === r.id).sort((a, b) => a.order - b.order);
          const active = mine.find(t => t.status === 'doing');
          return (
            <section key={r.id} className={`hub-crew-col ${active ? 'is-live' : ''}`} style={{ ['--tint' as string]: tintOf(r.provider) }}>
              <header className="hub-crew-head">
                <span className="hub-role-icon">{r.icon}</span>
                <div style={{ minWidth: 0, flex: 1 }}>
                  <div className="hub-crew-name">{r.name}{r.kind === 'lead' && <span className="hub-status" style={{ marginLeft: 6 }}>Lead</span>}</div>
                  <div className="hub-crew-model">{(r.resource === 'ollama' ? 'Retired local' : labelOf(r.provider))} · {r.model || 'no model'} · {spendTruthLabel(jobSpendTruth(job,{roleId:r.id}))}{r.ceilingUsd ? ` of ${fmtUsd(r.ceilingUsd)}` : ''}</div>
                </div>
                {active
                  ? <span className="hub-crew-state live" title={`Working on "${active.title}" — ${active.activity === 'writing' ? 'writing its reply' : active.activity && active.activity !== 'thinking' ? `calling ${active.activity}` : 'thinking'}`}>
                    <span className="hub-pulse" aria-hidden />
                    {active.activity === 'writing' ? 'writing' : active.activity && active.activity !== 'thinking' ? active.activity : 'thinking'}
                    {active.startedAt ? ` · ${Math.round((Date.now() - active.startedAt) / 1000)}s` : ''}
                  </span>
                  : <span className="hub-crew-state" title="Nothing in flight for this role right now.">idle</span>}
              </header>

              {!mine.length && <div className="hub-empty small">No tasks assigned yet.</div>}

              {mine.map(t => {
                const waiting = t.dependsOn
                  .map(d => job.tasks.find(x => x.id === d))
                  .filter((x): x is typeof job.tasks[number] => !!x && x.status !== 'done' && x.status !== 'review');
                return (
                  <article key={t.id} className={`hub-crew-turn s-${t.status}`}>
                    <div className="hub-crew-turn-head">
                      <span className="hub-ell" title={t.detail}>{t.title}</span>
                      <span className={`hub-status s-${t.status}`}>{t.status}</span>
                      <span className="hub-fine" title={t.estimateLabel}>{t.spendUsd > 0 || jobSpendTruth(job,{taskId:t.id}).unresolved ? spendTruthLabel(jobSpendTruth(job,{taskId:t.id})) : taskEstShort(t)}</span>
                    </div>

                    {/* Delegation, in words: who this is waiting on and why. */}
                    {waiting.length > 0 && (
                      <div className="hub-crew-wait" title="This task cannot start until these finish; their results are pasted into its prompt when it does.">
                        waiting on {waiting.map(w => `${job.roles.find(r2 => r2.id === w.roleId)?.name ?? '?'}: ${w.title}`).join(' · ')}
                      </div>
                    )}

                    {t.prompt && (
                      <button type="button" className="hub-linkbtn" onClick={() => setOpenPrompt(openPrompt === t.id ? null : t.id)}
                        title="The exact system and task text this member was sent. Nothing is paraphrased.">
                        {openPrompt === t.id ? 'hide what they were told' : 'what they were told'}
                      </button>
                    )}
                    {openPrompt === t.id && t.prompt && (
                      <pre className="hub-crew-prompt">{t.prompt}</pre>
                    )}

                    {(t.toolLog ?? []).length > 0 && (
                      <div className="hub-crew-tools">
                        {(t.toolLog ?? []).map((x, i) => (
                          <div key={i} className={`hub-crew-tool ${x.ok ? '' : 'bad'}`} title={`${new Date(x.at).toLocaleTimeString()} — ${x.detail || 'no arguments'}`}>
                            <span className="hub-crew-tool-name">{x.name}</span>
                            <span className="hub-ell hub-fine">{x.detail}</span>
                          </div>
                        ))}
                      </div>
                    )}

                    {(t.status === 'doing' ? (t.live || '') : (t.result || t.live || '')) && (
                      <div className="hub-crew-say">
                        <MessageContent text={(t.status === 'doing' ? t.live : (t.result ?? t.live)) ?? ''} />
                        {t.status === 'doing' && <span className="hub-caret" aria-hidden />}
                      </div>
                    )}
                    {t.status === 'doing' && !t.live && (
                      <div className="hub-fine">No words yet — it is thinking, or working through a tool.</div>
                    )}
                    {t.note && <div className="hub-note-line">⚠ {t.note}</div>}
                    {t.result && (
                      <button type="button" className="hub-linkbtn"
                        onClick={() => openPreview({ kind: 'file', title: t.title, name: `${t.title}.md`, text: t.result ?? '', source: `${r.name} · ${labelOf(r.provider)}` })}>
                        open the full reply
                      </button>
                    )}
                  </article>
                );
              })}
            </section>
          );
        })}
      </div>
      {job.summary && (
        <div className="hub-summary hub-summary-ref">
          <div className="hub-kicker">Lead Review written</div>
          <span className="hub-fine">{new Date(job.updatedAt).toLocaleString()}</span>
        </div>
      )}
    </div>
  );
}

// ── Board ────────────────────────────────────────────────────────────────────
export function Board({ job, engine, project, running, requestedTaskId, onTaskOpened, onOpenArtifact, artifactInspectorOpen=false, onTaskInspectorOpen, catalogs={}, connections=[] }: { artifactInspectorOpen?:boolean; onTaskInspectorOpen?:()=>void; catalogs?:Record<string,Array<{id:string}>>;connections?:ProviderConnection[];job: HubJob; engine: HubEngineDeps; project: ReturnType<typeof useSharedProjects>[0][number] | null; running: boolean; requestedTaskId?: string | null; onTaskOpened?: () => void; onOpenArtifact?: (id: string) => void }) {
  const [openWorker,setOpenWorker]=useState<string|null>(null);
  /* v6.8.7.5 Gate 2 — a pinned conversation takes the Board's right column; the Task Inspector opens on its conversation. */
  const [dock,setDock]=useState<{roleId?:string;taskId?:string}|null>(null);
  const [taskFace,setTaskFace]=useState<'thread'|'settings'>('thread');
  useEffect(()=>setDock(null),[job.id]);
  const waitingOn=waitingOnOwner(job);
  const [goalExpanded,setGoalExpanded]=useState(false);
  useEffect(()=>setGoalExpanded(false),[job.id]);
  const [drag, setDrag] = useState<string | null>(null);
  /* v6.1.2 — one second tick while a task is in flight, so the elapsed counters
     on the cards move. Stopped when nothing runs: an idle board must not
     re-render forever (v5.4.1's idle crash was exactly that shape). */
  const [, tickBoard] = useState(0);
  const anyDoing = job.tasks.some(t => t.status === 'doing');
  useEffect(() => {
    if (!anyDoing) return;
    const h = window.setInterval(() => tickBoard(n => n + 1), 1000);
    return () => window.clearInterval(h);
  }, [anyDoing]);
  const [openTask, setOpenTask] = useState<string | null>(null);
  useEffect(()=>setTaskFace('thread'),[openTask]);
  useEffect(()=>{if(artifactInspectorOpen)setOpenTask(null);},[artifactInspectorOpen]);
  /* v6.8.2.1 — Escape closes the Task Inspector (only the inspector). */
  /* v6.8.3.1 HU-16 — the inspector is a viewport-contained drawer (never anchored to the board's bottom): focus moves
     into it when a task opens and returns to whatever opened it when it closes. */
  const taskInspectorRef = useRef<HTMLElement>(null), taskOpener = useRef<HTMLElement | null>(null);
  const openTaskInspector=(id:string|null)=>{
    if(id){const active=typeof document!=='undefined'?document.activeElement as HTMLElement|null:null;if(active&&typeof active.focus==='function'&&!active.closest?.('.hub-task-inspector'))taskOpener.current=active;onTaskInspectorOpen?.();}
    setOpenTask(id);
  };
  useEffect(() => {
    if (!openTask) { const back = taskOpener.current; taskOpener.current = null; if (!artifactInspectorOpen && back?.isConnected !== false && typeof back?.focus === 'function') back.focus({ preventScroll: true }); return; }
    if(artifactInspectorOpen)return; // Handoff must not refocus the drawer being superseded.
    const active = (typeof document !== 'undefined' ? document.activeElement : null) as HTMLElement | null;
    if (!taskOpener.current && active && typeof active.focus === 'function') taskOpener.current = active;
    if (typeof taskInspectorRef.current?.focus === 'function') taskInspectorRef.current.focus({ preventScroll: true });
  }, [openTask,artifactInspectorOpen]);
  useEffect(() => { if (!openTask) return; const k = (e: KeyboardEvent) => { if (e.key === "Escape" && !e.defaultPrevented) setOpenTask(null); }; window.addEventListener("keydown", k); return () => window.removeEventListener("keydown", k); }, [openTask]);
  useEffect(() => { if (requestedTaskId) { openTaskInspector(requestedTaskId); onTaskOpened?.(); } }, [requestedTaskId, onTaskOpened]);
  const [side, setSide] = useState<'wbs' | 'timeline' | 'log'>(()=>historicalRecoveryContext(job)?'timeline':'wbs');
  useEffect(()=>setSide(historicalRecoveryContext(job)?'timeline':'wbs'),[job.id]);
  const [verifying, setVerifying] = useState<string | null>(null);
  const move = (taskId: string, roleId: string, status: TaskStatus) => {
    editJob(job.id, j => ({ tasks: j.tasks.map(t => t.id === taskId ? { ...t, roleId, status, note: status === 'blocked' ? t.note : undefined } : t), ...staleAfterEdit(j) }));
    settleTaskAttention();
    refreshEstimate(job.id);
  };
  const addTask = (roleId: string) => {
    if (isHistoricalJob(job)) return;
    const title = window.prompt('Task title'); if (!title) return;
    editJob(job.id, j => ({ tasks: [...j.tasks, { id: `t_${Date.now().toString(36)}`, title, detail: '', roleId, status: 'todo', dependsOn: [], createdBy: 'you', order: j.tasks.length, spendUsd: 0 }], ...staleAfterEdit(j) }));
    refreshEstimate(job.id);
  };
  const t = job.tasks.find(x => x.id === openTask) ?? null;
  const pendingRepo = job.tasks.flatMap(x => (x.pendingWrites ?? []).filter(w => w.status === 'pending').map(w => ({ task: x, w })));
  const columns = job.tasks.some(x => x.status === 'blocked') ? COLUMNS : COLUMNS.filter(c => c.id !== 'blocked');

  return (
    <div className={`hub-board ${openWorker?'has-worker-inspector':''}`} onKeyDown={e=>{if(e.key==='Escape')setOpenWorker(null);}}>
      {/* v6.8.3.3 #6 — once work has executed, the goal is context, not a full-width slab: one summary line, and the
          SAME editable field one click away. Before execution it stays open, because planning reads it. */}
      {jobHasExecuted(job) ? (
        <details className="hub-goal is-compact" data-goal-compact open={goalExpanded} onToggle={e=>setGoalExpanded(e.currentTarget.open)}>
          <summary><span className="hub-kicker">Goal</span>{!goalExpanded&&<span className="hub-goal-line">{job.goal.trim() || 'No goal text'}</span>}</summary>
          {goalExpanded && (isHistoricalJob(job) ? <p className="hub-goal-text" data-goal-readonly>{job.goal}</p> : <textarea value={job.goal} rows={3} aria-label="Goal" onChange={e => { editJob(job.id, j => ({ goal: e.target.value, ...staleAfterEdit(j) })); refreshEstimate(job.id); }} disabled={running} />)}
        </details>
      ) : (
      <div className="hub-goal">
        <div className="hub-kicker">Goal <Tip text="What the Lead plans from. Edit before Plan; after approval, changing it does not re-plan." /></div>
        <textarea value={job.goal} rows={2} onChange={e => { editJob(job.id, j => ({ goal: e.target.value, ...staleAfterEdit(j) })); refreshEstimate(job.id); }} disabled={running || isHistoricalJob(job)} />
      </div>
      )}
      {pendingRepo.length > 0 && (
        <div className="hub-pending">
          <div className="hub-kicker">Repository writes waiting for you <Tip text="A role proposed a change to the live source. Nothing touches disk until you press Apply; then the launcher backs the file up, writes, and runs tsc -b — and if that fails it puts the file back exactly as it was and hands the error to the crew. Read the diff first. Writes inside this app's own source will hot-reload the app; writes to any other root will not." /></div>
          {pendingRepo.map(({ task, w }) => (
            <div key={w.id} className="hub-pending-row">
              <span className="hub-ell"><strong>{w.path}</strong> — {w.why} <span className="hub-fine">({task.title})</span></span>
              <button className="btn btn-ghost" onClick={() => void repoCurrent(w.path, job.settings.repoRoot ?? 'self').then(cur => {
                const d = unifiedDiff(cur ?? '', w.content, w.path);
                openPreview({ kind: 'diff', title: `${w.path} · ${fmtStat(d.stat)}`, diff: cur === null ? `(${w.path} does not exist yet — this write creates it)\n\n${w.content.slice(0, 20000)}` : d.text, source: 'proposed repository write' });
              })} title="See exactly what changes: the file on disk against what the crew proposes">◧ diff</button>
              <button className="btn btn-primary" disabled={verifying === w.id} onClick={() => { setVerifying(w.id); void applyRepoWrite(job.id, task.id, w.id).then(() => setVerifying(null)); }} title="Back up, write, and typecheck. If tsc -b fails the file is restored to how it was and the error goes back to the crew. Note: writing inside the app's own source hot-reloads the app.">{verifying === w.id ? 'Verifying…' : '✓ Apply & verify'}</button>
              <button className="btn btn-ghost" onClick={() => rejectRepoWrite(job.id, task.id, w.id)} title="Discard this proposal">✕</button>
            </div>
          ))}
        </div>
      )}
      <PlanFlow job={job} onOpenTask={openTaskInspector} tint={role => role ? (role.resource === 'ollama' ? 'var(--text-dim)' : tintOf(role.provider)) : 'var(--text-dim)'} />
      <div className="hub-board-body">
        {openWorker&&job.roles.find(r=>r.id===openWorker)&&<WorkerInspector catalogs={catalogs} connections={connections} job={job} role={job.roles.find(r=>r.id===openWorker)!} selectedTask={t??undefined} engine={engine} onPin={()=>{setDock({roleId:openWorker});setOpenWorker(null);}} onClose={()=>setOpenWorker(null)}/>}
        <div className="hub-lanes">
          <div className="hub-lane-head" style={{ gridTemplateColumns: `170px repeat(${columns.length}, minmax(150px, 1fr))` }}>
            <div className="hub-lane-role hub-kicker">Role ⇩ / status ⇨ <Tip text="Rows are roles, columns are status. Drag a card across rows to reassign it, across columns to change its status. Each card shows its estimate until it runs." /></div>
            {columns.map(c => <div key={c.id} className="hub-col-head" title={c.tip}>{c.label} <span className="hub-count">{job.tasks.filter(x => x.status === c.id).length}</span></div>)}
          </div>
          {job.roles.map(r => (
            <div key={r.id} className={`hub-lane ${r.kind === 'lead' && isJobPlanning(job.id) ? 'is-planning' : ''}`} data-lead-lane-planning={r.kind === 'lead' && isJobPlanning(job.id) ? 'true' : undefined} style={{ ['--tint' as string]: tintOf(r.provider), gridTemplateColumns: `170px repeat(${columns.length}, minmax(150px, 1fr))` }}>
              <div className="hub-lane-role" title={`${r.name} — ${(r.resource === 'ollama' ? 'Retired local' : labelOf(r.provider))} ${r.model || '(no model)'}`}>
                <button type="button" className="hub-worker-trigger" data-worker-card={r.id} aria-expanded={openWorker===r.id} onClick={()=>setOpenWorker(x=>x===r.id?null:r.id)}><span className="hub-role-icon">{r.icon}</span><span><span className="hub-lane-name">{r.name}</span>{waitingOn.roleIds.includes(r.id)&&<WaitingMark className="in-lane"/>}<span className="hub-lane-model">{(r.resource==='ollama'?'Ollama':labelOf(r.provider))} · {r.model||'no model'}</span><span className="hub-worker-environments" title={executionEnvironments(registryKeyFor(r.provider),r.model,'hub').map(e=>e.label).join(' / ')||'No execution environment'}>{executionEnvironments(registryKeyFor(r.provider),r.model,'hub').length?'◈ Execution available':'Model context'}</span></span></button>
                <button className="btn btn-ghost hub-add" onClick={() => addTask(r.id)} title="Add a task to this role by hand">＋</button>
              </div>
              {columns.map(c => (
                <div key={c.id} className={`hub-cell ${drag ? 'droppable' : ''}`} onDragOver={e => e.preventDefault()} onDrop={() => { if (drag) move(drag, r.id, c.id); setDrag(null); }}>
                  {job.tasks.filter(x => executionRoleForTask(job,x) === r.id && x.status === c.id).sort((a, b) => a.order - b.order).map(x => (
                    <LaneTaskCard key={x.id} jobId={job.id} task={x} className={`hub-task s-${x.status} ${drag === x.id ? 'dragging' : ''}`} draggable onDragStart={() => setDrag(x.id)} onDragEnd={() => setDrag(null)} onClick={() => openTaskInspector(x.id)} role="button" tabIndex={0} onKeyDown={e=>{if(e.target===e.currentTarget&&(e.key==='Enter'||e.key===' ')){e.preventDefault();openTaskInspector(x.id);}}} title={x.detail || x.title}>
                      <div className="hub-task-title">{x.title}</div>
                      {waitingOn.taskIds.includes(x.id)&&<WaitingMark className="in-task"/>}
                      <div className="hub-task-meta">
                        {x.workerOverride && <span className="hub-status" data-recovery-worker title={`Logical owner stays ${job.roles.find(o=>o.id===x.roleId)?.name??x.roleId}; this execution attempt uses ${x.workerOverride.provider}/${x.workerOverride.model}.`}>recovery: {x.workerOverride.model}</span>}
                        {x.dependsOn.length > 0 && <span title={`Waits for: ${x.dependsOn.map(d => job.tasks.find(y => y.id === d)?.title ?? '?').join(', ')}`}>⇠{x.dependsOn.length}</span>}
                        <span title={x.spendUsd > 0 ? spendTruthLabel(jobSpendTruth(job,{taskId:x.id})) : estimateUnknownReason(job, x) ?? 'estimate'}>{x.spendUsd > 0 || jobSpendTruth(job,{taskId:x.id}).unresolved ? spendTruthLabel(jobSpendTruth(job,{taskId:x.id})) : x.estimateUsd ? `~${fmtUsd(x.estimateUsd)}` : ''}</span>
                        {/* v6.1.2 — say WHAT is happening, not merely that something
                            is. A pulse and a spinner look identical to a stall. */}
                        {x.status === 'doing' && (
                          <span className="hub-task-act" title={`${x.activity === 'writing' ? 'Writing its reply' : x.activity && x.activity !== 'thinking' ? `Calling ${x.activity}` : 'Thinking'}${x.startedAt ? ` · started ${new Date(x.startedAt).toLocaleTimeString()}` : ''}`}>
                            <span className="hub-pulse" aria-hidden />
                            {x.activity === 'writing' ? 'writing' : x.activity && x.activity !== 'thinking' ? x.activity : 'thinking'}
                            {x.startedAt ? ` ${Math.round((Date.now() - x.startedAt) / 1000)}s` : ''}
                          </span>
                        )}
                        {x.note && <span className="hub-note" title={x.note}>!</span>}
                        {(x.pendingWrites ?? []).some(w => w.status === 'pending') && <span className="hub-note" title="A repository write is waiting for you">⇡</span>}
                      </div>
                    </LaneTaskCard>
                  ))}
                </div>
              ))}
            </div>
          ))}
          {!job.roles.length && <div className="hub-empty">No roles yet — build the crew on Team.</div>}
        </div>

        <aside className={`hub-side ${dock?'has-dock':''}`}>
          {dock ? <HubThreadView job={job} engine={engine} size="dock" scope={dock} title={dock.taskId?(job.tasks.find(x=>x.id===dock.taskId)?.title??'Task'):(job.roles.find(r=>r.id===dock.roleId)?.name??'Member')} onUnpin={()=>setDock(null)} onOpenPrompt={id=>openTaskPrompt(job,id)} /> : <>
          <JobOutputs job={job} onOpenPreview={onOpenArtifact} />
          <nav className="hub-tabs small">
            <button className={`hub-tab ${side === 'wbs' ? 'active' : ''}`} onClick={() => setSide('wbs')} title="Work breakdown: tasks under roles, with what each waits for.">WBS</button>
            <button className={`hub-tab ${side === 'timeline' ? 'active' : ''}`} onClick={() => setSide('timeline')} title="When each task ran, and every state transition.">Timeline</button>
            <button className={`hub-tab ${side === 'log' ? 'active' : ''}`} onClick={() => setSide('log')} title="Everything that happened, newest first.">Log</button>
          </nav>
          <JobSideViews job={job} side={side} onOpenTask={openTaskInspector} />
          {job.summary && (<div className="hub-summary hub-summary-ref"><div className="hub-kicker">Lead Review written</div><span className="hub-fine">{new Date(job.updatedAt).toLocaleString()}</span></div>)}
          </>}
        </aside>
      </div>

      {t && (
        <aside className="hub-task-inspector" role="dialog" aria-label={`Task Inspector: ${t.title}`} ref={taskInspectorRef} tabIndex={-1} data-task-inspector-placement="viewport">
          <div className="hub-task-inspector-head">
            {/* v6.8.2.1 — ONE close for the Task Inspector: small, red, upper-left, sticky; closes the inspector only. */}
            <button type="button" className="hub-inspector-close" aria-label="Close task inspector" title="Close task inspector (Esc)" onClick={() => setOpenTask(null)}>✕</button>
            <span className="hub-kicker">Task Inspector</span>
            <input value={t.title} disabled={isHistoricalJob(job)} onChange={e => editJob(job.id, j => ({ tasks: j.tasks.map(x => x.id === t.id ? { ...x, title: e.target.value } : x), ...staleAfterEdit(j) }))} />
            <span className={`hub-status s-${t.status}`}>{t.status}</span>
            <span className="hub-task-inspector-spend" title={`recorded subtotal · estimate${t.estimateLabel ? ` — ${t.estimateLabel}` : ''}`} data-task-estimate-kind={t.estimateKind}>{spendTruthLabel(jobSpendTruth(job,{taskId:t.id}))}{taskEstShort(t) ? ` · ${taskEstShort(t)}` : ''}</span>
            {/* v6.6.6.9 reissue A4 — the worker already produced these bytes: verify them at $0 instead of paying again. */}
            {t.outputCheckpoint && t.status !== 'done' && t.status !== 'doing' && String(t.result ?? '').trim() && (
              <button type="button" className="btn btn-primary btn-sm" data-recover-output={t.id} disabled={running}
                title={`The worker finished before the app stopped. ${t.outputCheckpoint.files.length} file(s)${t.outputCheckpoint.artifactId ? ` and artifact ${t.outputCheckpoint.artifactId} r${t.outputCheckpoint.revision}` : ''} are stored durably. This re-runs only verification, review and settlement against those exact bytes — no model call. If the bytes are missing or changed, the worker runs normally.`}
                onClick={() => void (t.status === 'review' ? verifySavedOutput(job.id, t.id) : runJob(engine, job.id))}>{t.status === 'review' ? 'Verify existing output · $0' : 'Recover saved output'}</button>
            )}
          </div>
          {/* v6.8.7.5 Gate 2 — the inspector opens on the task's conversation; its settings sit behind one button. */}
          <div className="hub-face-switch" data-task-face={taskFace}>
            <button type="button" className="btn btn-ghost btn-sm" data-face-toggle aria-pressed={taskFace==='settings'} onClick={()=>setTaskFace(f=>f==='thread'?'settings':'thread')}>{taskFace==='thread'?'Settings':'Conversation'}</button>
          </div>
          {taskFace==='thread' && <HubThreadView job={job} engine={engine} size="peek" scope={{taskId:t.id}} onPin={()=>{setDock({taskId:t.id});setOpenTask(null);}} onOpenPrompt={id=>openTaskPrompt(job,id)} />}
          {taskFace==='settings' && <>
          {/* v6.6.6.4 Gate E — the last attempt's parameter receipt: what was
              asked, what the resolver actually sent, and what was dropped. */}
          {/* v6.7.9.2 §3.14 — the default inspector is owner-relevant (what, who, waits for, expected result,
              status); attempt/scheduler identities, request parameters and execution internals are Diagnostics. */}
          <details className="hub-inspector-diagnostics" data-inspector-diagnostics><summary>Diagnostics</summary>
          {t.executionRequirements&&<div className="hub-fine" data-inspector-execution>Execution needs: {Object.entries(t.executionRequirements).filter(([,v])=>v).map(([k,v])=>k==='network'?`network ${v}`:k).join(', ')}</div>}
          {t.outputRequirement&&<div className="hub-fine" data-inspector-output-allowance>Output allowance: {t.outputRequirement.minimumTokens} tokens · {t.outputRequirement.basis}</div>}
          <HubAttemptEvidence job={job} task={t}/>
          {t.requestConfig && (
            <div className="hub-fine hub-request-receipt" data-request-receipt>
              <strong>Request · {t.requestConfig.provider}/{t.requestConfig.model}</strong>{' '}
              sent {[
                t.requestConfig.sent.effort && `effort ${t.requestConfig.sent.effort}`,
                t.requestConfig.sent.thinkingMode && `thinking ${t.requestConfig.sent.thinkingMode}${t.requestConfig.sent.thinkingBudget ? ` ${t.requestConfig.sent.thinkingBudget} tok` : ''}`,
                t.requestConfig.sent.temperature !== undefined && `temperature ${t.requestConfig.sent.temperature}`,
                t.requestConfig.sent.maxTokens && `max ${t.requestConfig.sent.maxTokens} tok`,
              ].filter(Boolean).join(' · ') || 'provider defaults'}
              {t.requestConfig.dropped.length > 0 && <> · <span className="hub-warn">not sent: {t.requestConfig.dropped.map(d => `${d.field} (${d.reason})`).join('; ')}</span></>}
            </div>
          )}
          </details>
          <label className="hub-field" title="What the role is asked to do. Editable until it runs."><span>Detail</span>
            {t.deliveryWarning&&<div role="status" className="hub-fine">{t.deliveryWarning}<button className="btn btn-ghost" onClick={()=>void retryCompletedImport(t.id).then(()=>patchJob(job.id,j=>({tasks:j.tasks.map(x=>x.id===t.id?{...x,deliveryWarning:undefined}:x)}))).catch(e=>window.alert(String(e)))}>Retry completed output import</button></div>}
            <textarea rows={3} value={t.detail} disabled={isHistoricalJob(job)} onChange={e => { editJob(job.id, j => ({ tasks: j.tasks.map(x => x.id === t.id ? { ...x, detail: e.target.value } : x), ...staleAfterEdit(j) })); refreshEstimate(job.id); }} /></label>
          <fieldset className="hub-task-dependencies" disabled={running || !!t.startedAt || isHistoricalJob(job)}>
            <legend>Depends on</legend>
            {job.tasks.filter(candidate => candidate.id !== t.id).map(candidate => (
              <label key={candidate.id}>
                <input type="checkbox" checked={t.dependsOn.includes(candidate.id)} onChange={e => {
                  editJob(job.id, j => ({
                    tasks: j.tasks.map(x => x.id === t.id
                      ? { ...x, dependsOn: e.target.checked ? [...new Set([...x.dependsOn, candidate.id])] : x.dependsOn.filter(id => id !== candidate.id) }
                      : x),
                    ...staleAfterEdit(j),
                  }));
                  refreshEstimate(job.id);
                }} />
                <span>{candidate.title}</span>
              </label>
            ))}
            {job.tasks.length < 2 && <span className="hub-fine">No predecessor tasks.</span>}
          </fieldset>
          {t.note && <div className="hub-note-line">⚠ {t.note}</div>}
          {(t.pendingWrites ?? []).length > 0 && (
            <div>
              <div className="hub-kicker">Repository writes</div>
              {(t.pendingWrites ?? []).map(w => (
                <div key={w.id} className="hub-pending-row small">
                  <span className="hub-ell"><span className={`hub-status s-${w.status === 'applied' ? 'done' : w.status === 'pending' ? 'review' : 'blocked'}`}>{w.status}</span> {w.path}</span>
                  {w.verify && <button className="btn btn-ghost" onClick={() => openPreview({ kind: 'file', title: `verify · ${w.path}`, name: 'verify.txt', text: w.verify ?? '', source: 'tsc -b' })} title="Show the verify output">tsc</button>}
                </div>
              ))}
            </div>
          )}
          {t.result && (<>
            <div className="hub-kicker">Worker report <button className="btn btn-ghost" style={{ fontSize: 10 }} onClick={() => openPreview({ kind: 'file', title: t.title, name: `${t.title}.md`, text: t.result ?? '', source: 'worker report — not verification' })}>open large</button></div>
            <WorkerReportBody text={t.result} onOpenLarge={() => openPreview({ kind: 'file', title: t.title, name: `${t.title}.md`, text: t.result ?? '', source: 'worker report — not verification' })} />
          </>)}
          <div><div className="hub-kicker">Observed work</div>
            {(t.observedWork ?? []).length ? <ul className="hub-observed">{t.observedWork!.map((row, i) => <li key={i}>{row}</li>)}</ul> : <div className="hub-fine">No tool side effect has been observed for this task.</div>}
          </div>
          <div><div className="hub-kicker">Verification</div>
            {(t.checkResults ?? []).length ? t.checkResults!.map((r, i) => <div key={i} className={`hub-check ${r.passed ? 'ok' : 'bad'}`}>{r.passed ? '✓' : '✕'} {r.detail}</div>)
              : effectiveChecks(job, t).length ? <div className="hub-fine"><strong>{effectiveChecks(job, t).length} deterministic check{effectiveChecks(job, t).length === 1 ? '' : 's'} {t.status === 'doing' ? (t.activity === 'verifying' ? 'running' : 'queued') : 'queued'}</strong>{effectiveChecks(job, t).map((c, i) => <div key={i}>· {c.kind === 'interactive-web' ? `interactive-web contract (entry ${c.entry ?? 'index.html'})${c.benchmark ? ` + ${c.benchmark} benchmark` : ''}` : c.kind === 'script' ? `script ${c.script}` : c.kind === 'code-profile' ? `verification profile: ${(job.codeJob?.profile?.required ?? []).join(' → ') || 'not approved yet'}` : c.kind === 'acceptance' ? 'approved success criteria · independent behavioral/content checks' : c.kind === 'specialist-evidence' ? 'substantive specialist evidence (not a preamble)' : `${c.kind === 'artifact' ? 'workspace' : 'Project'} file ${c.path}${c.contains !== undefined ? ` contains ${JSON.stringify(c.contains)}` : ''}`}</div>)}</div>
              : <div className="hub-fine">No deterministic checks declared for this task.</div>}
            {t.modelVerdict && <div className={`hub-check ${t.modelVerdict === 'pass' ? 'ok' : 'bad'}`}>Model V&amp;V verdict: {t.modelVerdict.toUpperCase()} (a model report, not a LocAI check)</div>}
          </div>
          {!!(t.producedArtifactIds?.length || t.verifiedArtifactIds?.length) && <div>
            <div className="hub-kicker">Produced artifacts · {t.finalOutcome === 'accepted' ? 'accepted' : 'candidate'}</div>
            {[...new Set([...(t.producedArtifactIds ?? []), ...(t.verifiedArtifactIds ?? [])])].map(id => {
              const artifact = (project?.artifacts ?? job.artifacts)?.find(item => item.id === id);
              if (!artifact) return <div key={id} className="hub-fine">{id}</div>;
              const file = artifact.ref.startsWith(`project-file:${project?.id}/`) ? project?.files.find(item => item.name === artifact.title) : undefined;
              return <button key={id} className="btn btn-ghost" onClick={() => file && openPreview({ kind: 'file', title: artifact.title, name: file.name, text: file.text, fileId: file.id, mime: file.mime, processingWarning: file.processingWarning, source: `Hub Job ${job.name} · task ${t.title}` })} disabled={!file} title={file ? 'Open the produced Project artifact in shared Preview' : artifact.ref}>{artifact.title} · {t.finalOutcome === 'accepted' ? 'accepted' : 'candidate'} · {t.verifiedArtifactIds?.includes(id) ? 'verification passed' : 'verification unknown'}</button>;
            })}
          </div>}
          <div className="hub-final-outcome"><strong>Outcome:</strong> {taskOutcomeLabel(job, t)}{t.artifactExpectation === 'interactive-web' ? ' · designated artifact producer' : ''}</div>
          {t.revisionRequest && t.status !== 'done' && <div className="hub-note-line">Owner revision request: {t.revisionRequest}</div>}
          {(job.recoveryLog ?? []).filter(e => !e.taskId || e.taskId === t.id).length > 0 && (
            <div>
              <div className="hub-kicker">Recovery log</div>
              <ul className="hub-observed">
                {(job.recoveryLog ?? []).filter(e => !e.taskId || e.taskId === t.id).slice(-12).map((e, i) => (
                  <li key={i}>{new Date(e.at).toLocaleTimeString()} · {e.kind}{e.failureClass ? ` · ${e.failureClass}` : ''} — {e.text}</li>
                ))}
              </ul>
            </div>
          )}
          <div className="hub-task-actions">
            {t.status === 'review' && t.verification !== 'failed' && t.verification !== 'skipped' && <button className="btn btn-primary" onClick={() => acceptAndContinue(engine, job.id, t.id)} title="Accept this task result and continue the approved plan. This is task review, not final artifact acceptance.">✓ Accept &amp; continue</button>}
            {t.status === 'review' && (t.verification === 'failed' || t.verification === 'skipped') && !isCodeChangeProducer(job, t) && <button className="btn btn-ghost" onClick={() => { acceptDespiteWarning(job.id, t.id); if (canContinueJob(job.id)) window.setTimeout(() => void runJob(engine, job.id), 0); }} title="Let dependants continue anyway. The failed check stays on the record; the final artifact still needs your decision.">Continue despite warning</button>}
            {t.status === 'review' && (t.verification === 'failed' || t.verification === 'skipped') && <button className="btn btn-primary" onClick={() => { if (requestScopedRepair(job.id, t.id) && canContinueJob(job.id)) window.setTimeout(() => void runJob(engine, job.id), 0); }} title="Queue a scoped repair task for the failing checks and run it under the approved plan.">Request repair</button>}
            {t.status === 'review' && <button className="btn btn-ghost" onClick={() => rejectTask(job.id, t.id)} title="Reject this result and return the task to To do.">↻ Revise</button>}
            {!!project?.files.some(f => (t.producedFiles ?? []).includes(f.name) && /\.html?$/i.test(f.name)) && !t.producedArtifactIds?.length && <span className="hub-fine">Project preview of these files is static and safe; the runnable app appears as the artifact card once the designated producer finishes.</span>}
            {!!(t.producedArtifactIds?.length) && t.producedArtifactIds!.some(id => isInteractiveRef(project?.artifacts?.find(a => a.id === id)?.ref ?? '')) && <button className="btn btn-ghost" onClick={() => {
              const id = t.producedArtifactIds!.find(item => isInteractiveRef(project?.artifacts?.find(a => a.id === item)?.ref ?? ''));
              if (id) onOpenArtifact?.(id);
            }}>Open artifact</button>}
            <button className="btn btn-ghost" disabled={isHistoricalJob(job)} onClick={() => { editJob(job.id, j => ({ tasks: j.tasks.filter(x => x.id !== t.id), ...staleAfterEdit(j) })); refreshEstimate(job.id); setOpenTask(null); }} title="Remove this task from the plan">Delete task</button>
          </div>
          </>}
        </aside>
      )}
    </div>
  );
}

/* v6.6.2 — WBS / Timeline / Log are views over canonical job state and events,
   shared by the Board side panel and the artifact result stage. */
function JobSideViews({ job, side, onOpenTask }: { job: HubJob; side: 'wbs' | 'timeline' | 'log'; onOpenTask: (id: string) => void }) {
  if (side === 'timeline') return <Timeline job={job} />;
  if (side === 'log') {
    return (
      <div className="hub-log">
        {[...job.log].reverse().map((l, i) => <div key={i} className={`hub-log-row k-${l.kind}`}><span className="hub-log-at">{new Date(l.at).toLocaleTimeString()}</span><span>{l.text}</span></div>)}
        {!job.log.length && <div className="hub-empty small">Nothing yet.</div>}
      </div>
    );
  }
  return (
    <div className="hub-wbs">
      {job.roles.map(r => (
        <details key={r.id} open>
          <summary style={{ color: tintOf(r.provider) }}>{r.icon} {r.name} <span className="hub-count">{job.tasks.filter(x => x.roleId === r.id).length}</span></summary>
          <ul>
            {job.tasks.filter(x => x.roleId === r.id).sort((a, b) => a.order - b.order).map(x => (
              <li key={x.id} className={`s-${x.status}`} onClick={() => onOpenTask(x.id)} title={x.detail}>
                <span className="hub-dot" /> {x.title} <WorkerBadge ledger={peekLedger(job.id)} taskId={x.id} />
                {x.artifactExpectation === 'interactive-web' && <span className="hub-flow-mark m-producer">◆ producer</span>}
                {x.repairOfTaskId && <span className="hub-flow-mark m-repair">↻ repair</span>}
                <span className="hub-wbs-state"> · {taskOutcomeLabel(job, x)}</span>
                {x.dependsOn.length > 0 && <div className="hub-wbs-dep">after {x.dependsOn.map(d => job.tasks.find(y => y.id === d)?.title ?? '?').join(', ')}</div>}
              </li>
            ))}
          </ul>
        </details>
      ))}
      {!job.tasks.length && <div className="hub-empty small">No tasks yet. Press Plan.</div>}
    </div>
  );
}

/* v6.6.6.6 Gate H4 — the timeline BEGINS AT LEAD PLANNING. A planning call is
   a provider call: "Nothing has run yet" may never show while one is in
   flight, and the state-transition log is shown even before any task runs. */
export function timelineEmptyMessage(job: HubJob, planning: boolean): string | null {
  if (job.tasks.some(t => t.startedAt)) return null;
  if (planning) return 'The Lead is planning — a provider call is in flight. No crew task has started yet.';
  if ((job.events ?? []).some(e => e.type.startsWith('plan.') || e.type.startsWith('review.'))) return 'No crew task has started yet. Planning activity is below.';
  return 'Nothing has run yet.';
}

export function Timeline({ job }: { job: HubJob }) {
  const rows=Object.values(peekLedger(job.id)?.tasks??{}).flatMap(t=>t.attempts.map(a=>({...a,title:t.title,status:a.outcome==='completed'?'done':a.outcome==='running'?'doing':'blocked',finishedAt:a.endedAt})));
  const started=rows.length?rows:job.tasks.filter(t=>t.startedAt).map(t=>({...t,startedAt:t.startedAt!,roleId:executionRoleForTask(job,t)}));
  const planning = isJobPlanning(job.id);
  if (!started.length) {
    return (
      <div className="hub-timeline" data-timeline-empty>
        <div className="hub-empty small">{timelineEmptyMessage(job, planning)}</div>
        {(job.events ?? []).length > 0 && (
          <ol className="hub-tl-events" aria-label="State transitions">
            {(job.events ?? []).slice(-120).map((e, i) => (
              <li key={i} className={`ev-${e.type.split('.')[0]}`} data-event={e.type}>
                <span className="hub-log-at">{new Date(e.at).toLocaleTimeString()}</span> <b>{e.type}</b>{e.reason ? ` — ${e.reason}` : ''}
              </li>
            ))}
          </ol>
        )}
      </div>
    );
  }
  const t0 = Math.min(...started.map(t => t.startedAt!)); const t1 = Math.max(...started.map(t => t.finishedAt ?? Date.now()));
  const span = Math.max(1000, t1 - t0);
  return (
    <div className="hub-timeline" title="Each bar is one execution attempt, with its actual worker, runtime and spend. Logical task ownership is retained.">
      {job.roles.map(r => (
        <div key={r.id} className="hub-tl-lane">
          <div className="hub-tl-name" style={{ color: tintOf(r.provider) }}>{r.icon} {r.name}</div>
          <div className="hub-tl-track">
            {started.filter(t => t.roleId === r.id).map(t => {
              const l = ((t.startedAt! - t0) / span) * 100; const w = Math.max(1.5, (((t.finishedAt ?? Date.now()) - t.startedAt!) / span) * 100);
              const attempt=rows.find(a=>a.id===t.id);const spend=attempt?attemptSpendTruth(job.id,attempt):jobSpendTruth(job,{taskId:t.id});
              return <div key={t.id} data-timeline-attempt={t.id} data-execution-role={t.roleId} className={`hub-tl-bar s-${t.status}`} style={{ left: `${l}%`, width: `${w}%`, background: tintOf(r.provider) }} title={`${t.title} — ${Math.round(((t.finishedAt ?? Date.now()) - t.startedAt!) / 1000)}s · ${spendTruthLabel(spend)}`} />;
            })}
          </div>
        </div>
      ))}
      <div className="hub-tl-axis"><span>{new Date(t0).toLocaleTimeString()}</span><span>{Math.round(span / 1000)}s</span></div>
      {(job.events ?? []).length > 0 && (
        <ol className="hub-tl-events" aria-label="State transitions">
          {(job.events ?? []).slice(-120).map((e, i) => (
            <li key={i} className={`ev-${e.type.split('.')[0]}`}>
              <span className="hub-log-at">{new Date(e.at).toLocaleTimeString()}</span>
              <span>{e.type.replace('.', ' · ')}{e.taskId ? ` — ${job.tasks.find(t => t.id === e.taskId)?.title ?? e.taskId}` : ''}{e.revision ? ` r${e.revision}` : ''}{e.reason ? ` (${e.reason})` : ''}</span>
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}

// ── Ledger (per job) ─────────────────────────────────────────────────────────
function Ledger({ job, ledger }: { job: HubJob; ledger: LedgerRow[] }) {
  const rows = useMemo(() => ledger.filter(r => r.jobId === job.id).sort((a, b) => b.at - a.at), [ledger, job.id]);
  const byTask = job.tasks.map(t => ({ t, usd: t.spendUsd, est: t.estimateUsd ?? 0 })).sort((a, b) => b.usd - a.usd);
  const maxT = Math.max(0.0001, ...byTask.map(x => Math.max(x.usd, x.est)));
  return (
    <div className="hub-ledger">
      <div className="hub-ledger-cols">
        <div>
          <div className="hub-kicker">Per task — recorded vs estimate <Tip text="The filled bar is what it cost; the outline is what the estimate said. A bar past its outline is an overrun; the Global Ledger totals these across jobs." /></div>
          {byTask.map(({ t, usd, est }) => (
            <div key={t.id} className="hub-bar-row" title={`${t.title}: ${spendTruthLabel(jobSpendTruth(job,{taskId:t.id}))} · ~${fmtUsd(est)} estimate`}>
              <span className="hub-ell">{t.title}</span>
              <div className="hub-bar"><div className="hub-bar-est" style={{ width: `${(est / maxT) * 100}%` }} /><div className="hub-bar-fill" style={{ width: `${(usd / maxT) * 100}%` }} /></div>
              <span className="hub-bar-val">{spendTruthLabel(jobSpendTruth(job,{taskId:t.id}))}</span>
            </div>
          ))}
          {!byTask.length && <div className="hub-empty small">No tasks yet.</div>}
          <div className="hub-fine" style={{ marginTop: 8 }}>Job total {spendTruthLabel(jobSpendTruth(job))} against an estimate of {fmtUsd(job.estimate.job)}{job.estimate.job && !jobSpendTruth(job).unresolved ? ` (${Math.round((job.totalUsd / job.estimate.job) * 100)}%)` : ''}.</div>
        </div>
        <div>
          <div className="hub-kicker">Every charge <Tip text="Append-only. Each row is one provider response: who, which model, which task, how much." /></div>
          <table className="hub-table">
            <thead><tr><th>when</th><th>role</th><th>model</th><th>task</th><th>usd</th></tr></thead>
            <tbody>
              {rows.slice(0, 200).map(r => { const role = job.roles.find(x => x.id === r.roleId); return <tr key={r.id}><td>{new Date(r.at).toLocaleTimeString()}</td><td style={{ color: role ? tintOf(role.provider) : undefined }}>{role?.name ?? r.provider}</td><td>{r.model}</td><td className="hub-ell">{r.note}</td><td>{rowSpendEvidence(r).unresolved ? (r.usd>0?`≥ ${fmtUsd(r.usd)} known`:"Unknown") : `${fmtUsd(r.usd)} ${r.billing?.pricingConfidence==='actual'?'actual':'derived'}`}</td></tr>; })}
              {!rows.length && <tr><td colSpan={5} className="hub-empty small">No charges yet.</td></tr>}
            </tbody>
          </table>
          <div className="hub-fine">Estimates are list-price arithmetic (hubCost.ts), labelled est. everywhere. Actuals come from provider usage. Reconcile against the vendor console.</div>
        </div>
      </div>
    </div>
  );
}

// ── Rail panel (portaled into the settings rail) ─────────────────────────────
function OutcomeCard({ job }: { job: HubJob }) {
  const [open, setOpen] = useState(false);
  const phase = deriveJobPhase(job, { running: isJobRunning(job.id), planning: isJobPlanning(job.id) });
  if (!job.summary && phase !== 'complete' && phase !== 'needs-review') return null;
  const records = jobReviewRecords(job);
  const accepted = records.filter(r => r.acceptance === 'accepted').length;
  const verified = records.filter(r => r.verification === 'pass').length;
  return (
    <div className="outcome-card">
      <div className="hub-kicker">Outcome</div>
      <div className="hub-fine">
        {job.objectiveDisposition === 'rejected' ? 'Rejected' : phase === 'complete' ? 'Complete' : 'Waiting for your decision'}
        {records.length ? ` · ${verified}/${records.length} verified · ${accepted} accepted` : ''}
        {job.totalUsd || jobSpendTruth(job).unresolved ? ` · ${spendTruthLabel(jobSpendTruth(job))}` : ''}
      </div>
      {(job.ownerFeedback ?? []).map((f, i) => <div className="hub-fine" key={i} data-owner-feedback><strong>Owner · {f.action}</strong>{f.primaryCause ? ` · ${f.primaryCause}` : ''}{f.contributors?.length ? ` · also ${f.contributors.join(', ')}` : ''}{f.note ? `: ${f.note}` : ''}</div>)}
      {job.summary
        ? <>
            <div className="outcome-excerpt">{job.summary.slice(0, 220)}</div>
            <div className="wq-actions"><button className="btn btn-ghost btn-sm" onClick={() => setOpen(true)}>Open review</button></div>
          </>
        : <span className="hub-fine">The Lead has not written a closing review for this job.</span>}
      {open && job.summary && (
        <HubSheet title="Lead review" subtitle={job.name} onClose={() => setOpen(false)}>
          <div className="hub-review-body">{job.summary}</div>
        </HubSheet>
      )}
    </div>
  );
}

export function standaloneSourcePolicyDescription(containedLabel?: string): string {
  return containedLabel
    ? `Standalone — no Project. Repository source: contained copy of ${containedLabel}; original untouched. Project source policy does not govern this copy.`
    : `Standalone — no Project. No repository staged; only this job's own files are in scope.`;
}

function RailPanel({ job, project, allProjects, engine, catalogs, connections }: {
  job: HubJob;
  engine: HubEngineDeps;
  catalogs: HubWorkspaceProps['catalogs'];
  connections: ProviderConnection[];
  project: ReturnType<typeof useSharedProjects>[0][number] | null;
  allProjects: ReturnType<typeof useSharedProjects>[0];
}) {
  const [mem, setMem] = useState<Array<{ path: string; chars: number }>>([]);
  const [rootList, setRootList] = useState<Array<{ id: string; label: string }> | null>(null);
  useEffect(() => { if (job.settings.output === 'repo') void repoStatus().then(r => setRootList(r.roots ?? null)); }, [job.settings.output]);
  useEffect(() => {
    let live = true;
    void listMemory(false).then(all => { if (live) setMem(all.filter(f => f.path.startsWith(`/memories/run/${job.id}/`) || f.path.startsWith(`/memories/scope/proj:${job.projectId}/`)).map(f => ({ path: f.path, chars: f.chars }))); });
    return () => { live = false; };
  }, [job.id, job.projectId, job.updatedAt]);
  const set = (patch: Partial<JobSettings>) => { editJob(job.id, j => ({ settings: { ...j.settings, ...patch }, ...staleAfterEdit(j) })); refreshEstimate(job.id); };
  const s = job.settings;
  return (
    <div className="hub-rail">
      {/* v6.6.4 §25 — a completed job's outcome and Lead Review sit high in the
          siderail; the canonical review stays in the log/timeline. */}
      <OutcomeCard job={job} />
      {/* v6.6.4 §19 — Build Crew lives in the existing siderail. */}
      <BuildCrewPanel job={job} engine={engine} catalogs={catalogs as unknown as Record<string, Array<{ id: string }>>} connections={connections} />
      <fieldset className="hub-readonly-scope" disabled={isHistoricalJob(job)}>
      <div className="field-label" style={{ marginBottom: 6 }}>Job settings</div>
      {/* v6.1.2 — the project (and therefore the file store) is changeable after
          a job exists. It was fixed at creation, so a job pointed at the wrong
          project had to be deleted and rebuilt. Changing it clears the scope,
          because file names from another store mean nothing here. */}
      {/* §A10 — the existing-job rail renders the SAME states the composer can
          create, through the same transition. Before v6.6.6.1 it had no
          Standalone option and no `job` output, so a standalone job could not
          be shown truthfully here at all. */}
      <label className="hub-rail-row" title="Which project this crew works in. Its files, memory and chats are the ones every space already sees. Standalone keeps the job's own files only."><span>Project</span>
        <select value={isStandaloneJob(job) ? '' : job.projectId} data-rail-project-binding onChange={e => {
          const next = allProjects.find(p2 => p2.id === e.target.value) ?? null;
          editJob(job.id, j => {
            const binding = bindJobToProject(j.settings, next, isStandaloneJob(j) ? 'standalone' : 'project');
            return { projectId: binding.projectId, workspaceKind: binding.workspaceKind, settings: { ...j.settings, ...binding.settings }, ...staleAfterEdit(j) };
          });
          refreshEstimate(job.id);
        }}>
          {allProjects.map(p2 => <option key={p2.id} value={p2.id}>{p2.name}</option>)}
          <option value="">{STANDALONE_OPTION_LABEL}</option>
        </select></label>
      <label className="hub-rail-row" title="Where writes go. Project files: revisions in the shared project, under standing consent. Job workspace: the job's own contained files. Repository: real files through the dev launcher — each write waits for your approval, is backed up, typechecked, and rolled back if it fails."><span>Output</span>
        <select value={s.output} data-rail-output onChange={e => set({ output: e.target.value as JobSettings['output'] })}>
          {!isStandaloneJob(job) && <option value="project">project files</option>}
          <option value="job">job workspace (standalone)</option>
          <option value="repo">repository</option>
        </select></label>
      {s.output === 'repo' && (
        <label className="hub-rail-row" title="Which folder. The app's own source is watched by Vite — an applied write reloads the app. Folders you added are not watched and cannot."><span>Root</span>
          <select value={s.repoRoot ?? 'self'} onChange={e => set({ repoRoot: e.target.value })}>
            {(rootList ?? [{ id: 'self', label: 'LocAI (this app)' }]).map(r => <option key={r.id} value={r.id}>{r.label}</option>)}
          </select></label>
      )}
      <label className="hub-rail-row" title="Roles running at once."><span>Parallel</span><input type="number" min={1} max={5} value={s.maxParallel} onChange={e => set({ maxParallel: Math.max(1, Math.min(5, Number(e.target.value) || 3)) })} /></label>
      <label className="hub-rail-row" title={REVIEW_POLICY_HINT[reviewPolicyOf(s)]}><span>Review</span><ReviewPolicySelect value={reviewPolicyOf(s)} onChange={p => set(withReviewPolicy(p))} /></label>
      <SpendingPosture fullSend={s.fullSend} state={fullSendState(job)} ceilingUsd={s.jobCeilingUsd} legacyUnknownApproved={!!s.allowUnknownSpend}
        locked={!!job.consentAt && !job.planStale && !!job.approvedPlanFingerprint}
        posture={s.spendPosture} onPosture={spendPosture => patchJob(job.id, j => ({ settings: { ...j.settings, spendPosture } }))}
        onRevokeLegacy={() => updateJobUnknownSpend(job.id, false)}
        onArm={o => { const r = armFullSend(job.id, o); if (!r.ok) window.alert(r.reason); }} onDisarm={() => { disarmFullSend(job.id); }} />
      <ExecutionControl value={s.execution} surface="hub" hideUnknownCost onChange={execution=>patchJob(job.id,j=>({settings:{...j.settings,execution}}))}/>
      <label className="hub-rail-row" title="Execution policy only: changing this ceiling preserves the approved plan, workspace and evidence. 0 = no job ceiling."><span>Job ceiling $</span><input type="number" min={0} step={0.5} value={s.jobCeilingUsd} onChange={e => { updateJobSpendCeiling(job.id, Math.max(0, Number(e.target.value) || 0)); refreshEstimate(job.id); }} /></label>
      {/* v6.1.2 — Ty raised each role's ceiling and expected the job ceiling to
          follow. They are different bounds and neither implies the other, so
          say the arithmetic out loud and offer the button that does it. */}
      <div className="hub-fine" style={{ margin: '2px 0 8px' }}>
        The roles add up to {fmtUsd(job.roles.reduce((n, r) => n + r.ceilingUsd, 0))}.
        {' '}A role ceiling stops that seat; this one stops everything.
        {job.roles.some(r => r.ceilingUsd > 0) && (
          <button type="button" className="hub-linkbtn"
            onClick={() => updateJobSpendCeiling(job.id, Number(job.roles.reduce((n, r) => n + r.ceilingUsd, 0).toFixed(2)))}>
            match the roles
          </button>
        )}
      </div>
      <label className="hub-rail-row" title="At the end, fold the run-tier notes into one file in the project's memory and archive the run files."><span>Fold notes at end</span><input type="checkbox" checked={s.compactAtEnd} onChange={e => set({ compactAtEnd: e.target.checked })} /></label>

      <div className="field-label" style={{ margin: '14px 0 6px' }}>Run memory <Tip text="Semantic notes for this job. Model performance comes from telemetry, the ledger and Lessons Learned — not these notes." /></div>
      <label className="hub-rail-row" title="On: roles read every tier — this job's run notes, the project's memory, and Core. Off: this job's notes only (job-private)."><span>Roles read</span>
        <select value={s.readAll ? 'all' : 'job'} onChange={e => set({ readAll: e.target.value === 'all' })}><option value="all">run → project → core</option><option value="job">this job only</option></select></label>
      <div className="hub-fine">Roles write to <code>/memories/run/{job.id.slice(0, 10)}…</code>. At job end those notes fold into the project's memory as one file{job.compactedTo ? ` (done: ${job.compactedTo.split('/').pop()})` : ''}.</div>
      {mem.length > 0 && (
        <div className="hub-rail-mem">
          {mem.map(f => <div key={f.path} className="hub-ell" title={f.path}>{f.path.startsWith('/memories/run/') ? '⟳ ' : '▤ '}{f.path.split('/').pop()} <span className="hub-fine">{f.chars.toLocaleString()} ch</span></div>)}
        </div>
      )}

      <div className="field-label" style={{ margin: '14px 0 6px' }}>Scope</div>
      <label className="hub-rail-row" title="Project source policy is separate from a staged contained repository."><span>Project source policy{project ? '' : ' · Standalone'}</span>
        {/* v6.6.6.6 Gate I2 — with no Project there is no Project policy to choose. */}
        <select value={project ? (s.sourcePolicy ?? 'selected') : 'none'} disabled={!project} data-source-policy={project ? (s.sourcePolicy ?? 'selected') : 'standalone'} onChange={e => {
          const sourcePolicy = e.target.value as NonNullable<JobSettings['sourcePolicy']>;
          set({ sourcePolicy, ...(sourcePolicy === 'none' ? { filesInScope: [], namedSources: [] } : sourcePolicy === 'all-project-sources' ? { filesInScope: project?.files.map(f => f.name) ?? [], namedSources: [] } : {}) });
        }}>
          <option value="none">{project ? 'none' : 'none · no Project'}</option><option value="selected">Project selection</option><option value="all-project-sources">all Project sources</option><option value="named-sources">named sources</option>
        </select>
      </label>
      <div className="hub-fine" data-source-policy-explanation>{project ? `${project.files.length} project file${project.files.length === 1 ? '' : 's'}; ${s.filesInScope ? `${s.filesInScope.length} in scope for this job` : 'the project\'s ticks decide'}.` : standaloneSourcePolicyDescription(s.containedSource?.label)}</div>
      {project && project.files.length > 0 && (
        <div className="hub-chips" style={{ marginTop: 6 }}>
          {project.files.map(f => {
            const on = s.filesInScope === undefined || s.filesInScope.includes(f.name);
            return (
              <button key={f.name} type="button" className={`hub-chip ${on ? 'on' : ''}`}
                onClick={() => {
                  const filesInScope = on
                    ? (s.filesInScope ?? project.files.map(x => x.name)).filter(n => n !== f.name)
                    : [...(s.filesInScope ?? []), f.name];
                  set({ filesInScope, namedSources: filesInScope, sourcePolicy: filesInScope.length ? 'named-sources' : 'none' });
                }}
                title={`${f.bytes.toLocaleString()} chars`}>{f.name}</button>
            );
          })}
        </div>
      )}
      </fieldset>
    </div>
  );
}


/**
 * §6.4 — claim ↔ task coverage for a Build From Plan job.
 *
 * Renders nothing at all for an ordinary job: a surface that appears empty on
 * every job it does not apply to is worse than no surface.
 */
export function ClaimCoveragePanel({ job,focusClaim }: { job: HubJob;focusClaim?:string|null }) {
  const [openClaim, setOpenClaim] = useState<string | null>(null);
  const [openTask, setOpenTask] = useState<string | null>(null);
  const coverage = useMemo(() => claimCoverageFor(job), [job]);
  useEffect(()=>{if(focusClaim){setOpenClaim(focusClaim);document.querySelector('[data-claim-coverage]')?.scrollIntoView?.({block:'nearest'});}},[focusClaim]);
  if (!coverage || !job.tasks.length) return null;

  const unmapped = coverage.rows.filter(r => r.state === 'unmapped');
  const claimsOfTask = openTask ? (coverage.byTask.get(openTask) ?? []) : [];

  return (
    <div className={`hub-recovery claim-coverage ${unmapped.length ? 'blocked' : 'ok'}`} data-claim-coverage>
      <strong>{describeCoverage(coverage)}</strong>{unmapped.length>0&&<button className="btn btn-ghost" data-unmapped-claims onClick={()=>{setOpenClaim(unmapped[0].claim.id);document.querySelector(`[data-claim-id="${unmapped[0].claim.id}"]`)?.scrollIntoView?.({block:'nearest'});}}>Review {unmapped.length} unmapped required claims</button>}
      {unmapped.length > 0 && (
        <div className="claim-coverage-unmapped">
          <span>Approve Plan is unavailable while these required claims have no task:</span>
          <ul>
            {unmapped.map(r => (
              <li key={r.claim.id} data-claim-id={r.claim.id} className={openClaim===r.claim.id?'is-active':''}>
                <code>{r.claim.id}</code>
                <span className="hub-fine"> plan line {r.claim.line} — {r.note}</span>
              </li>
            ))}
          </ul>
        </div>
      )}
      {coverage.unknownClaimIds.length > 0 && (
        <p className="hub-fine">
          {coverage.unknownClaimIds.length} claim id{coverage.unknownClaimIds.length === 1 ? '' : 's'} named by a task
          {' '}(<code>{coverage.unknownClaimIds.join('</code>, <code>')}</code>) {coverage.unknownClaimIds.length === 1 ? 'is' : 'are'} not in the frozen plan.
        </p>
      )}
      <div className="claim-coverage-grid">
        <div>
          <span className="hub-fine">Claims — select one to see who is responsible</span>
          <ul className="claim-coverage-list">
            {coverage.rows.map(r => (
              <li key={r.claim.id} data-claim-id={r.claim.id} className={openClaim===r.claim.id?'is-active':''}>
                <button type="button" className={`claim-chip ${r.state}`}
                  aria-expanded={openClaim === r.claim.id}
                  onClick={() => setOpenClaim(openClaim === r.claim.id ? null : r.claim.id)}>
                  <code>{r.claim.id}</code>
                  <span className="claim-chip-state">{r.state === 'mapped' ? `${r.tasks.length} task${r.tasks.length === 1 ? '' : 's'}` : r.state}</span>
                </button>
                {openClaim === r.claim.id && (
                  <div className="claim-chip-detail">
                    {r.tasks.length
                      ? <ul>{r.tasks.map(t => (
                        <li key={t.taskId}>
                          {t.taskTitle}
                          <span className="hub-fine"> · {job.roles.find(x => x.id === t.roleId)?.name ?? t.roleId}</span>
                          {t.requestedRoleId && (
                            <span className="hub-fine"> · LocAI substituted the Lead; the Lead asked for “{t.requestedRoleId}”</span>
                          )}
                        </li>
                      ))}</ul>
                      : <span className="hub-fine">{r.note ?? 'No task is responsible for this claim.'}</span>}
                    <fieldset disabled={!!job.consentAt || isHistoricalJob(job)} aria-label={`Map ${r.claim.id} to tasks`}>
                      {job.tasks.map(task=><label key={task.id}><input type="checkbox" checked={task.claimIds?.includes(r.claim.id)??false} onChange={e=>editJob(job.id,j=>({tasks:j.tasks.map(t=>t.id===task.id?{...t,claimIds:e.target.checked?[...new Set([...(t.claimIds??[]),r.claim.id])]:(t.claimIds??[]).filter(id=>id!==r.claim.id)}:t)}))}/>{task.title}</label>)}
                    </fieldset>
                  </div>
                )}
              </li>
            ))}
          </ul>
        </div>
        <div>
          <span className="hub-fine">Tasks — select one to see what it promises</span>
          <ul className="claim-coverage-list">
            {job.tasks.map(t => {
              const ids = coverage.byTask.get(t.id) ?? [];
              return (
                <li key={t.id}>
                  <button type="button" className={`claim-chip ${ids.length ? 'mapped' : 'optional'}`}
                    aria-expanded={openTask === t.id}
                    onClick={() => setOpenTask(openTask === t.id ? null : t.id)}>
                    <span>{t.title}</span>
                    <span className="claim-chip-state">{ids.length ? `${ids.length} claim${ids.length === 1 ? '' : 's'}` : 'no claim'}</span>
                  </button>
                  {openTask === t.id && (
                    <div className="claim-chip-detail">
                      {claimsOfTask.length
                        ? <ul>{claimsOfTask.map(id => <li key={id}><code>{id}</code></li>)}</ul>
                        : <span className="hub-fine">This task declares no release claim. That is allowed — not every task is a promise.</span>}
                      {t.roleSubstituted && (
                        <span className="hub-fine">
                          Assigned to {job.roles.find(x => x.id === t.roleId)?.name ?? t.roleId}. The Lead asked for
                          {' '}“{t.requestedRoleId}”, which is not on this crew, so LocAI substituted the Lead.
                        </span>
                      )}
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        </div>
      </div>
    </div>
  );
}


/**
 * §11/§12 — where a Build From Plan job is on its product boundary, and the
 * two actions that move it: qualify, then package. Renders nothing for an
 * ordinary job.
 */
export function BuildFromPlanBoundary({ job }: { job: HubJob }) {
  const [busy, setBusy] = useState<'' | 'qualifying' | 'packaging'>('');
  const [error, setError] = useState('');
  const frozen = job.settings.buildPlan;
  if (!frozen) return null;
  const stage = job.buildFromPlanStage;
  if (!stage || stage === 'implementing') return null;
  const ws = `.locai/code-workspaces/${job.id}`;

  /* §12 — deterministic checks + required Bench lanes, through the SAME
     launcher controller and grader every Test Bench run uses. The candidate is
     the job's exported workspace; the baseline is its staged base snapshot; the
     plan is the staged frozen file. No paid canary is armed. */
  const qualify = async () => {
    setError(''); setBusy('qualifying');
    try {
      if (!frozen.stagedPath) throw new Error('The build plan was attached without the dev launcher running, so it has no staged path. Re-attach it with npm run dev.');
      const exported = await healExport(job.id, job.codeJob?.targetVersion);
      if (!exported.ok || !exported.name) throw new Error(exported.error || 'The candidate workspace could not be exported.');
      markBuildFromPlanQualifying(job.id);
      const start = await fetch('/launcher/bench/run', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({
        profile: 'full-release', lanes: ['core', 'hub', 'interact', 'wire', 'plan', 'ui', 'artifact'],
        baseline: `${ws}/base`, plan: frozen.stagedPath, candidate: `${ws}/artifacts/${exported.name}`,
      }) });
      const started = await start.json() as { token?: string; error?: string };
      if (!start.ok || !started.token) throw new Error(started.error || 'The Test Bench run could not be started.');
      markBuildFromPlanQualifying(job.id, started.token);
      for (;;) {
        await new Promise(r => setTimeout(r, 2000));
        const res = await fetch(`/launcher/bench/status?token=${encodeURIComponent(started.token)}`);
        const st = await res.json() as { state: string; runId?: string; manifest?: { qualificationLevel: 'checkpoint' | 'release'; planCoverage: { accounted: number; total: number; unaccounted: string[] } } | null; output?: string };
        if (st.state === 'running') continue;
        if (st.state !== 'done' || !st.manifest || !st.runId) throw new Error('The qualification run produced no immutable manifest.');
        const { evaluateReleaseGate } = await import('../utils/bench/report');
        const gate = evaluateReleaseGate(st.manifest as never);
        recordBuildFromPlanQualification(job.id, {
          runId: st.runId, token: started.token, level: st.manifest.qualificationLevel, gate: gate.ok ? 'PASS' : 'FAIL',
          accounted: st.manifest.planCoverage.accounted, total: st.manifest.planCoverage.total,
          unaccounted: st.manifest.planCoverage.unaccounted.length, at: Date.now(),
        });
        break;
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
      patchJob(job.id, { buildFromPlanStage: 'implemented' });
    } finally { setBusy(''); }
  };

  /* §11 — the package, over the existing export/diff primitives. */
  const writePackage = async () => {
    setError(''); setBusy('packaging');
    try {
      const run = job.qualificationRun;
      if (!run || !job.buildInputReceipt) throw new Error('A passed qualification run and a Build Input Receipt are required.');
      const r = await healPackage(job.id, {
        version: job.codeJob?.targetVersion,
        buildInputReceipt: job.buildInputReceipt,
        claimManifest: { sha256: frozen.claimManifestSha256, release: frozen.release, parserVersion: frozen.parserVersion, claims: frozen.claims.length },
        qualification: { runId: run.runId, level: run.level, gate: run.gate, accounted: run.accounted, total: run.total, unaccounted: run.unaccounted },
        changeArtifactId: job.codeJob?.change ? `cc_${job.id}` : undefined,
      });
      if (!r.ok || !r.record) throw new Error(r.error || 'The candidate package could not be written.');
      const done = completeBuildFromPlan(job.id, r.record);
      if (!done.ok) throw new Error(done.reason);
    } catch (e) { setError(e instanceof Error ? e.message : String(e)); }
    finally { setBusy(''); }
  };

  return (
    <div className={`hub-recovery bfp-boundary stage-${stage}`} data-bfp-boundary data-bfp-stage={stage}>
      <strong>Build From Plan · {stage.replace('-', ' ')}</strong>
      <span className="hub-fine">{buildFromPlanIncompleteReason(stage, job.candidatePackage)}</span>
      {job.qualificationRun?.runId && (
        <span className="hub-fine">
          Qualification <code>{job.qualificationRun.runId}</code> · {job.qualificationRun.gate} · {job.qualificationRun.level} ·
          {' '}{job.qualificationRun.accounted}/{job.qualificationRun.total} claims accounted
        </span>
      )}
      <div className="hub-plan-failure-actions">
        {(stage === 'implemented' || stage === 'qualified-red') && (
          <button type="button" className="btn btn-primary" data-bfp-qualify disabled={!!busy} onClick={() => void qualify()}>
            {busy === 'qualifying' ? 'Qualifying…' : stage === 'qualified-red' ? '↻ Re-qualify candidate' : '▶ Qualify candidate · $0'}
          </button>
        )}
        {stage === 'qualified-green' && (
          <button type="button" className="btn btn-primary" data-bfp-package disabled={!!busy} onClick={() => void writePackage()}>
            {busy === 'packaging' ? 'Packaging…' : '◆ Write candidate package'}
          </button>
        )}
        {stage === 'packaged' && job.candidatePackage && (<>
          {/* v6.6.6.9 final recovery (owner) — download the EXACT recorded candidate through the existing route. */}
          <a className="btn btn-primary" data-bfp-download href={healDownloadUrl(job.id, job.candidatePackage.zip.name)} download={job.candidatePackage.zip.name}
            title={`${job.candidatePackage.zip.name} · SHA ${job.candidatePackage.zip.sha256} · qualification ${job.candidatePackage.qualification.runId} (${job.candidatePackage.qualification.gate}, ${job.candidatePackage.qualification.level})`}>
            ⬇ Download candidate ZIP
          </a>
          <span className="hub-fine">Package <code>{job.candidatePackage.zip.name}</code> · SHA {job.candidatePackage.zip.sha256.slice(0, 12)} · v{job.candidatePackage.version} · qualification <code>{job.candidatePackage.qualification.runId}</code></span>
        </>)}
      </div>
      {error && <p className="bench-stage-error" role="alert">{error}</p>}
    </div>
  );
}

/* v6.6.6.9 final recovery A1/A3 — the owner's four decisions, in one place. */
/** v6.7 §15.5 — the named owner-review controls (Accept · Accept + Final Review · Reject · Revise) exist ONLY in this phase. Anywhere else they are absent,
 *  and the job must say why (OwnerReviewLockedPanel) rather than leave the owner wondering whether the controls are missing. */
export function ownerReviewControlsAvailable(phase: JobPhase): boolean { return phase === 'needs-review'; }

/** Shown for a BLOCKED job: final owner review unlocks only after deterministic verification succeeds, and here is what failed. */
export function OwnerReviewLockedPanel({ job }: { job: Pick<HubJob, 'tasks'> }) {
  const failing = job.tasks.filter(t => t.status === 'blocked' && (t.checkResults ?? []).some(r => !r.passed));
  return (
    <div className="mc-pop-body" data-review-locked>
      <p className="hub-fine"><strong>Why there is no Accept / Accept + Final Review / Reject / Revise yet.</strong> Standard acceptance requires verification. After automatic work stops, an eligible native artifact may offer Accept with verification exceptions on its result card; safety and required code gates still need resolution.
        {' '}{failing.length} task{failing.length === 1 ? '' : 's'} failed verification; a bounded repair may already be queued.</p>
      <ul className="mc-list">
        {failing.map(t => (
          <li key={t.id}><b>{t.title}</b>
            {(t.checkResults ?? []).filter(r => !r.passed).slice(0, 3).map((r, i) => <div key={i} className="hub-check bad">✕ {r.detail}</div>)}
          </li>
        ))}
      </ul>
    </div>
  );
}

/** The Worker report field. The report is kept IN FULL; the inline field scrolls, so it says so — and offers the large view — instead of looking cut off. */
export const WORKER_REPORT_INLINE_CHARS = 900;
export function WorkerReportBody({ text, onOpenLarge }: { text: string; onOpenLarge: () => void }) {
  const long = text.length > WORKER_REPORT_INLINE_CHARS;
  return (
    <>
      <div className="hub-result" data-worker-report><MessageContent text={text} /></div>
      {long && (
        <div className="hub-fine" data-report-clamp>
          The full report is here ({text.length.toLocaleString()} characters) — this field scrolls.{' '}
          <button type="button" className="btn btn-ghost" style={{ fontSize: 10 }} data-open-large onClick={onOpenLarge}>Open large</button>
        </div>
      )}
    </>
  );
}

export function OwnerDecisionPanel({ job, engine, onOpenArtifact, artifactOpen = false, hideOpenAction = false }: { hideOpenAction?: boolean; job: HubJob; engine: HubEngineDeps; onOpenArtifact: (id: string) => void; artifactOpen?: boolean }) {
  const [mode, setMode] = useState<'idle' | 'reject' | 'revise' | 'accept-note'>('idle');
  const [text, setText] = useState('');
  const [acceptMenu, setAcceptMenu] = useState(false);
  const [contributors, setContributors] = useState<FailureAttribution[]>([]);
  const [attr, setAttr] = useState<FailureAttribution>('model');
  const est = finalReviewEstimate(job);
  const first = job.finalReview?.artifactIds[0];
  return (
    <div className="mc-pop-body owner-decision" data-owner-decision>
      <p className="hub-fine">Open the artifact, try it, then decide. LocAI spends nothing on a Lead review unless you ask for one.</p>
      <div className="wq-actions">
        {first && !artifactOpen && !hideOpenAction && <button type="button" className="btn btn-ghost btn-sm" data-owner-action="open" onClick={() => onOpenArtifact(first)}>Preview</button>}
        <button type="button" className="btn btn-primary btn-sm" data-owner-action="accept-menu" aria-expanded={acceptMenu} onClick={() => setAcceptMenu(v => !v)}>Accept ▾</button>
        {acceptMenu && <div className="owner-accept-menu" role="group" aria-label="Accept options">
          <button type="button" className="btn btn-ghost btn-sm" data-owner-action="accept" onClick={() => ownerAccept(job.id)}>Accept</button>
          <button type="button" className="btn btn-ghost btn-sm" data-owner-action="accept-note" onClick={() => { setMode('accept-note'); setAcceptMenu(false); }}>Accept with owner note</button>
          <button type="button" className="btn btn-ghost btn-sm" data-owner-action="accept-review" onClick={() => void ownerAcceptWithReview(engine, job.id)} title="One optional paid Lead review">Accept + Lead Review{est.usd != null ? ` · ~${fmtUsd(est.usd)}` : ' · estimate unknown'}</button>
        </div>}
        <button type="button" className="btn btn-ghost btn-sm" data-owner-action="reject" onClick={() => setMode('reject')}>Reject</button>
        <button type="button" className="btn btn-ghost btn-sm" data-owner-action="revise" onClick={() => setMode('revise')} title="Neither pass nor fail: keep everything and produce another revision.">Revise</button>
      </div>
      {mode !== 'idle' && (
        <div className="owner-decision-form">
          {mode === 'reject' && (
            <label className="hub-field"><span>Primary cause (only "the model" affects model rankings)</span>
              <select value={attr} onChange={e => setAttr(e.target.value as FailureAttribution)} data-owner-attribution>
                <option value="model">The model</option><option value="planning">Planning</option><option value="locai-platform">LocAI itself (platform)</option>
                <option value="source-input">The source / input</option><option value="user-abandoned">I abandoned it</option><option value="unknown">Unknown</option>
              </select></label>
          )}
          {mode === 'reject' && <fieldset className="owner-contributors"><legend>Contributing factors (optional)</legend>{(['model', 'planning', 'locai-platform', 'source-input', 'user-abandoned', 'unknown'] as FailureAttribution[]).filter(c => c !== attr).map(c => <label key={c}><input type="checkbox" checked={contributors.includes(c)} onChange={e => setContributors(prev => e.target.checked ? [...prev, c] : prev.filter(x => x !== c))} /> {c}</label>)}</fieldset>}
          <label className="hub-field"><span>{mode === 'reject' ? 'Reason' : mode === 'accept-note' ? 'Owner note' : 'What should change?'}</span><textarea rows={2} value={text} onChange={e => setText(e.target.value)} data-owner-note /></label>
          <div className="wq-actions">
            <button type="button" className="btn btn-primary btn-sm" data-owner-confirm={mode} onClick={() => { if (mode === 'reject') ownerReject(job.id, attr, text, contributors); else if (mode === 'accept-note') ownerAccept(job.id, text); else ownerRevise(job.id, text); setMode('idle'); setText(''); }}>{mode === 'reject' ? 'Reject result' : mode === 'accept-note' ? 'Accept with note' : 'Request revision'}</button>
            <button type="button" className="hub-linkbtn" onClick={() => setMode('idle')}>Cancel</button>
          </div>
        </div>
      )}
    </div>
  );
}

function AcceptanceContractPanel({job}:{job:HubJob}) {
 const contract=job.acceptanceContract;
 if(!contract)return null;
 return <section className="crew-panel" data-acceptance-contract aria-label="Success criteria">
  <h3>Success criteria · {contract.approvedAt?'approved and fixed':'review before approval'}</h3>
  <p className="hub-fine">Required criteria must pass against the current output. Behavioral checks use independent interactions fixed before artifact code. Content and quality checks use a budgeted reviewer.</p>
  {contract.criteria.map(c=>{const latest=[...(job.acceptanceEvidence??[])].reverse().find(r=>r.criterionId===c.id);return <div key={c.id} className="hub-check" data-acceptance-criterion={c.id}>
   <strong>{c.id} · {c.statement}</strong><div className="hub-fine">{c.required?'Required':'Optional'} · {c.evidenceKind} · {c.mechanism} · {c.verification}</div>
   {c.script&&<details><summary>Fixed interactions ({c.script.length})</summary><pre>{JSON.stringify(c.script,null,2)}</pre></details>}
   {(c.mechanism==='owner'||c.machineUnavailable)&&<label><input type="checkbox" checked={!!c.ownerAcknowledged} disabled={!!job.consentAt||isJobRunning(job.id)||isJobPlanning(job.id)} onChange={e=>acknowledgeAcceptanceJudgment(job.id,c.id,e.target.checked)}/> {c.machineUnavailable??c.ownerDisclosure} This criterion remains NOT EXERCISED by automation and requires my judgment.</label>}
   {latest&&<div>{latest.status}: {latest.detail}<span className="hub-fine"> · {latest.boundary} · output {latest.artifactFingerprint.slice(0,12)}</span></div>}
  </div>;})}
 </section>;
}

/* ── v6.8 §4.7/§4.8 — A FAILED PAID PLANNING ATTEMPT IS NOT A BLANK SCREEN ──
   The replies were bought. They are shown with the exact reason, which protocol
   stage rejected them, whether the one bounded repair ran, the receipt, and
   ONE explicit priced control to buy another attempt — or, when no retry is
   possible, the reason instead of a button that would not work. */
export function PlanFailurePanel({ job, failure, busy, onRetry }: { job: HubJob; failure: PlanAttemptFailure; busy: boolean; onRetry: () => void | Promise<void> }) {
  const retryable = planFailureRetryable(failure);
  const headline: Record<PlanAttemptFailure['stage'], string> = {
    'no-json': 'The Lead\'s planning reply contained no usable plan JSON.',
    'schema-invalid': 'The Lead returned JSON that does not match the plan schema.',
    'acceptance-invalid': 'The Lead\'s success criteria do not match the Acceptance Contract schema.',
    'verifier-invalid': 'The source-blind verifier\'s scripts could not be bound to the host-script criteria.',
    'turn-failed': 'A planning turn did not complete.',
  };
  const attempts = (job.protocolAttempts ?? []).filter(a => a.at >= failure.at - 30 * 60_000).slice(-4);
  return (
    <div className="hub-recovery hub-plan-failure" data-plan-failure data-plan-failure-stage={failure.stage} role="status">
      <strong>{failure.revisionInstruction ? `Plan revision not applied. ${headline[failure.stage]}` : headline[failure.stage]}</strong>
      <ul className="hub-plan-failure-problems">
        {failure.problems.map(p => <li key={p}>{p}</li>)}
      </ul>
      <span className="hub-fine">
        {failure.provider} {failure.model} · this attempt cost {fmtUsd(failure.usd)}
        {failure.repair?.attempted ? ` · one bounded repair turn ${failure.repair.result === 'accepted' ? 'accepted' : 'also rejected'}` : ''}
        {' '}· {failure.strategy === 'native-schema' ? 'provider schema' : 'strict JSON + shared normalization'}
        {failure.recoveryMethod ? ` · plan recovered as ${failure.recoveryMethod}` : ''}
        {failure.revisionInstruction ? ' · the previous plan is unchanged' : ''}
      </span>
      {attempts.length > 0 && (
        <ul className="hub-plan-failure-attempts" aria-label="Paid protocol turns in this attempt">
          {attempts.map(a => (
            <li key={a.id} data-protocol-attempt={`${a.stage}:${a.attempt}`}>
              <span className="hub-fine">{a.stage === 'verifier' ? 'Verifier' : a.stage === 'revision' ? 'Revision' : 'Planner'}{a.attempt === 'repair' ? ' repair' : ''} · {a.outcome === 'accepted' ? 'accepted' : `rejected at ${a.phase}`} · {fmtUsd(a.usd)}</span>
            </li>
          ))}
        </ul>
      )}
      <details className="hub-plan-failure-raw">
        <summary>Plan text — the exact Lead reply you paid for ({failure.rawChars.toLocaleString()} characters)</summary>
        <pre>{failure.rawResponse || job.planText || '(no reply arrived)'}</pre>
      </details>
      {failure.verifierResponse !== undefined && (
        <details className="hub-plan-failure-raw" data-verifier-response>
          <summary>Verifier reply — the source-blind turn that failed</summary>
          <pre>{failure.verifierResponse || '(empty reply)'}</pre>
        </details>
      )}
      <div className="hub-plan-failure-actions">
        {retryable ? (
          <>
            <button
              type="button"
              className="btn btn-primary btn-sm"
              data-retry-planning={failure.revisionInstruction ? 'revision' : 'plan'}
              disabled={busy}
              onClick={() => { void onRetry(); }}
              title="Buys ONE more planning attempt on this same job, crew and settings, at your explicit instruction. LocAI never does this by itself."
            >
              ↻ {failure.revisionInstruction ? 'Retry revision' : 'Retry planning'} · est {fmtUsd(failure.retryEstimate.low)}–{fmtUsd(failure.retryEstimate.high)}
            </button>
            <span className="hub-fine">
              {failure.revisionInstruction ? 'Retries your same revision request.' : 'Or edit the goal and crew first — a clearer objective is cheaper than another attempt.'}
            </span>
          </>
        ) : (
          <span className="hub-fine" data-retry-unavailable>Retry is not available: {failure.nonRetryableReason ?? 'this failure cannot be retried as-is.'}</span>
        )}
      </div>
    </div>
  );
}

/** One contextual open affordance: standalone revisions require their exact pinned bytes.
 * Legacy Project fallback and preview permission use the viewer's existing contracts. */
function HubArtifactOpen({job, project, record, onOpen}: {job: HubJob; project: ChatProject | null; record: ReturnType<typeof jobArtifactRecords>[number]; onOpen: () => void}) {
  const artifact = (project?.artifacts ?? job.artifacts ?? []).find(a => a.id === record.id);
  const manifest = artifact ? manifestFromNote(artifact.note) : null;
  const pinned = usePinnedArtifactFiles(record.id, record.revision, () => manifest && project ? filesForManifest(project, manifest) : []);
  const viewable = manifest && !pinned.loading && (pinned.pinned || !!project) && pinned.files.some(f => f.name === manifest.entry) && artifactPreviewAllowed(job, record.id, record.revision).allowed;
  return viewable ? <MissionActionButton className="btn btn-primary" onClick={onOpen}>Open artifact</MissionActionButton> : <span className="hub-fine" role="status">{pinned.loading ? 'Checking revision bytes…' : 'Preview unavailable · revision bytes or permission missing'}</span>;
}
