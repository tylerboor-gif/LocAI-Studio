/* ── v6.8.2.1 Lane C — FULL SEND: ONE JOB-SCOPED SPENDING AUTHORIZATION ───────────────────────────────────
   Armed by the owner in Draft (two steps), bound to the plan revision the owner then approves, never inherited by
   another job, disarmable at any time for FUTURE calls. It changes SPENDING authority only:
     generalUnknownApproved   — Unknown model/tool pricing may be admitted (recorded as unresolved, never as $0)
     executionUnknownApproved — Unknown execution/runtime cost may be admitted
     knownCeilingMode         — 'hard' (default; the job stops at its known ceiling) or, only for the explicitly
                                confirmed UNCAPPED variant, 'advisory' (the ceiling becomes an alert, not a stop)
   It grants NO file, network, credential, tool, scope, crew or recovery-loop authority: those stay exactly as approved.
   Provider invoices are never capped by LocAI; Unknown charges are never described as capped. */
import type { HubJob } from './hub';
import { isSpendPosture } from './spendPosture';

export interface FullSendAuthorization {
  armedAt: number;
  /** Owner explicitly chose to remove the job's HARD known-dollar stop (two-step, exact disclosure). */
  uncapped: boolean;
  uncappedConfirmedAt?: number;
  /** Bound at plan approval: the exact approved plan revision this authorization covers. */
  boundPlanFingerprint?: string;
  confirmedAt?: number;
  disarmedAt?: number;
}
type JobLike = Pick<HubJob, 'settings' | 'approvedPlanFingerprint' | 'planStale'> & { status?: HubJob['status'] } & { settings: HubJob['settings'] & { fullSend?: FullSendAuthorization } };

export const FULL_SEND_UNCAPPED_DISCLOSURE = "Full Send removes this job's hard spending stop, and hosted/runtime charges may be unknown or exceed any target. Approved role wallets and execution allowances remain hard limits. Provider invoices are not capped by LocAI. This applies only to this approved job and is not permission to change files, expose data, enable network, use credentials or run unapproved tools.";

export type FullSendState = 'inactive' | 'armed' | 'active' | 'disarmed' | 'ended';
export function fullSendState(job: JobLike): FullSendState {
  const fs = job.settings.fullSend;
  if (!fs) return 'inactive';
  if (fs.disarmedAt) return 'disarmed';
  /* A settled job makes no further calls: its Full Send has ended (history keeps what it authorized). */
  if (job.status === 'done') return 'ended';
  if (fs.confirmedAt && fs.boundPlanFingerprint && fs.boundPlanFingerprint === job.approvedPlanFingerprint && !job.planStale) return 'active';
  return 'armed';
}
export const fullSendActive = (job: JobLike): boolean => fullSendState(job) === 'active';
/** The typed dimensions every enforcement site reads. Stored owner switches are preserved, never collapsed. */
export function spendingAuthority(job: JobLike) {
  const active = fullSendActive(job), fs = job.settings.fullSend;
  /* v6.8.2.2 Lane A3 — owner-policy amendment to the guided-Draft default: a job's TOTAL ceiling is an Advisory alert
     when its settings carry an explicit Advisory posture (new Drafts default to it), with NO Full Send required. A job
     with no posture — every job created before v6.8.2.2, including every approved job — stays exactly as approved
     (hard). Approved role wallets and execution allowances are separate refs and remain HARD in every posture; Unknown
     price/runtime consent remains Full Send's (or the job's explicit Unknown approval), never implied by Advisory. */
  const posture = job.settings.spendPosture && isSpendPosture(job.settings.spendPosture) ? job.settings.spendPosture : undefined;
  const postureAdvisory = posture?.mode === 'advisory';
  const fullSendUncapped = active && !!fs?.uncapped && !!fs.uncappedConfirmedAt && posture?.mode !== 'hard';
  const advisory = postureAdvisory || fullSendUncapped;
  return {
    advisorySource: (fullSendUncapped ? 'full-send' : postureAdvisory ? 'posture' : undefined) as 'full-send' | 'posture' | undefined,
    fullSend: fullSendState(job),
    generalUnknownApproved: !!job.settings.allowUnknownSpend || active,
    executionUnknownApproved: !!job.settings.execution?.allowUnknownCost || active,
    knownCeilingMode: (advisory ? 'advisory' : 'hard') as 'hard' | 'advisory',
    /** The ceiling the broker ENFORCES. Advisory mode enforces none; the target stays visible as an alert threshold. */
    enforcedJobCeilingUsd: advisory ? 0 : job.settings.jobCeilingUsd,
    targetUsd: job.settings.jobCeilingUsd,
  };
}
