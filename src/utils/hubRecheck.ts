// v6.8.7.5 Gate 6a — "Run the checks again".
//
// When a result is BLOCKED for reasons that are not the artifact's fault (a refused host call, a reviewer cut off before
// its verdict), repairing the artifact is the wrong answer and accepting it hides an unjudged criterion. This offers a paid
// re-run of the task's checks on the saved output: the same driver, the reviewer and the live calls allowed. Criteria that
// already PASSED or FAILED on this exact revision are reused, not re-bought (verifyArtifactAcceptance), so only the
// unjudged ones are run again.
//
// "Not the artifact's fault" is read from the record, never from wording: BLOCKED is the driver's word for "the artifact
// was not judged"; a FAIL is the artifact's. A "not proven" line during which no live call was refused (the owner chose to
// go without live proof, or the model is not on the accounts) is excluded: running it again would change nothing.
import type { HubJob } from './hub';
import type { AcceptanceResult } from './artifactAcceptance';
import { estimateTurn, formatUsd } from './hubCost';
import { reviewerMaxOutputTokens } from './hubReviewer';
import { LIVE_PROOF_MAX_USD } from './hubProof';
import { PLAN_MANIFEST_LIMITS } from './hubCapabilitySheet';

/** The reviewer's content envelope (runTaskChecks refuses more), used as the "at most" input size. */
export const REVIEW_CONTENT_MAX_CHARS = 128_000;

export interface RecheckOffer { taskId: string; criteria: string[]; usd: number; estimate: string; enabled: boolean; reason?: string }

type Receipt = NonNullable<AcceptanceResult['runtimeReceipts']>[number];
const refusedLive = (r: Receipt) => (r.capability === 'model.invoke' || r.capability === 'tool.invoke') && !!r.error && r.error.code !== 'cancelled' && !r.states.some(s => s.state === 'completed');

/** The latest result per criterion. */
function latest(job: Pick<HubJob, 'acceptanceEvidence'>): AcceptanceResult[] {
  const m = new Map<string, AcceptanceResult>();
  for (const r of job.acceptanceEvidence ?? []) { const prev = m.get(r.criterionId); if (!prev || r.at >= prev.at) m.set(r.criterionId, r); }
  return [...m.values()];
}

/** Criteria whose latest result was not the artifact's fault and could change if run again. */
export function rerunnable(job: Pick<HubJob, 'acceptanceEvidence'>): AcceptanceResult[] {
  return latest(job).filter(r => r.status === 'BLOCKED' && !r.ownerJudgment
    && !(r.proof === 'not-proven' && !(r.runtimeReceipts ?? []).some(refusedLive)));
}

const running = new Map<string, AbortController>();
export const isRechecking = (jobId: string): boolean => running.has(jobId);

/** The offer for the task waiting on a decision, or null when nothing is blocked for a reason outside the artifact. */
export function recheckOffer(job: HubJob, taskId: string, opts: { busy?: boolean } = {}): RecheckOffer | null {
  const blocked = rerunnable(job);
  if (!blocked.length) return null;
  const contract = job.acceptanceContract;
  const byId = new Map((contract?.criteria ?? []).map(c => [c.id, c]));
  const reviewers = blocked.filter(r => byId.get(r.criterionId)?.mechanism === 'reviewer').length;
  const scripts = blocked.filter(r => byId.get(r.criterionId)?.mechanism === 'host-script').length;
  const lead = job.roles.find(r => r.kind === 'lead') ?? job.roles.find(r => r.resource !== 'ollama');
  const reviewUsd = reviewers && lead ? estimateTurn(lead.provider, lead.model, REVIEW_CONTENT_MAX_CHARS, reviewerMaxOutputTokens(reviewers)) : 0;
  /* Live calls: a crew model is bounded per check by the page's own manifest; a model outside the crew by its one live-proof wallet. */
  const crew = new Set(job.roles.map(r => r.model));
  const models = job.hostAbilities?.models ?? [];
  const liveUsd = scripts ? models.reduce((n, m) => n + (crew.has(m) ? scripts * PLAN_MANIFEST_LIMITS.maxSpendUsd : LIVE_PROOF_MAX_USD), 0) : 0;
  const usd = reviewUsd + liveUsd;
  const reason = opts.busy || isRechecking(job.id) ? 'The job is still working.' : undefined;
  return {
    taskId, criteria: blocked.map(r => r.criterionId), usd,
    estimate: Number.isFinite(usd) ? `at most ${formatUsd(usd)}` : 'estimate pending',
    enabled: !reason, ...(reason ? { reason } : {}),
  };
}

/** Run the checks again (paid). Resolves when they settle. One at a time per job; `stopRecheck` aborts it. */
export async function runRecheck(jobId: string, run: (signal: AbortSignal) => Promise<unknown>): Promise<void> {
  if (running.has(jobId)) return;
  const ctrl = new AbortController();
  running.set(jobId, ctrl);
  try { await run(ctrl.signal); } finally { running.delete(jobId); }
}
export function stopRecheck(jobId: string): boolean {
  const c = running.get(jobId); if (!c) return false;
  c.abort(new Error('Stopped by the owner.'));
  return true;
}
