// ── outcomeBridge.ts (v6.6.6 §34–§39) — ONE OUTCOME VOCABULARY ──────────────
//
// Build Crew already emits real outcome telemetry. Interact, Projects and
// Roundtable do the same kind of work and emit nothing, so Squad quality
// evidence only sees the surface that happened to be instrumented first.
//
// ⚠️ THIS IS A NORMALIZER, NOT A DATASTORE.
// `utils/telemetry.ts` v2 already defines `ModelExecution` and
// `ExecutionOutcome`, persists them, and rings them at 4000. This file maps
// conversational work onto those existing shapes and calls the existing
// recorders. There is no `TelemetryV3` here, no second ring buffer and no
// parallel schema — the value is consistent EMISSION and honest confidence,
// not a new place to put rows.
//
// §36 — CONFIDENCE IS NOT FLATTENED. A verifier that passed and a user who did
// not object are both "no complaint" and are not the same evidence. Interact
// outcomes are marked so they can never masquerade as verified Build Crew work.
//
// §38 — SPEND AND QUALITY STAY DISTINCT. A model that is expensive is not a
// model that is wrong. Cost lives on `ModelExecution`; judgement lives on
// `ExecutionOutcome`; this file never mixes them.

import { recordOutcome, type ExecutionOutcome } from './telemetry';

/** The surfaces that can now report an outcome. */
export type OutcomeSurface = 'interact' | 'projects' | 'roundtable' | 'hub';

/**
 * §36 — how much weight an outcome may carry.
 *
 *   verified    a verifier or deterministic check actually ran
 *   reviewed    a person explicitly accepted or rejected it
 *   observed    the work completed and nobody objected — the weakest signal,
 *               and the one most easily mistaken for success
 */
export type EvidenceConfidence = 'verified' | 'reviewed' | 'observed';

export interface ConversationalOutcome {
  surface: OutcomeSurface;
  /** Executions that made up this task. References only, never payloads. */
  executionIds: string[];
  status: 'succeeded' | 'failed' | 'abandoned';
  /** Set only when the owner actually said so. Absent ≠ approval. */
  userAccepted?: boolean;
  /** Present when something really ran a check. */
  verifier?: 'passed' | 'failed' | 'skipped';
  repairRounds?: number;
  failureClass?: string;
  /** Correlation ids the existing schema already carries. */
  conversationId?: string;
  projectId?: string;
  taskId?: string;
}

/**
 * §36 — derive confidence from what actually happened, not from the surface.
 * A Roundtable outcome a person accepted is `reviewed`; a Build Crew outcome
 * nobody checked is `observed`. The surface is not the evidence.
 */
export function confidenceOf(o: ConversationalOutcome): EvidenceConfidence {
  if (o.verifier === 'passed' || o.verifier === 'failed') return 'verified';
  if (typeof o.userAccepted === 'boolean') return 'reviewed';
  return 'observed';
}

/**
 * §37 — may this outcome drive a Squad ranking?
 *
 * `observed` outcomes are factual history and are recorded in full. They must
 * not move a ranking on their own: "the user did not complain" is exactly the
 * signal that, aggregated, invents a quality score out of silence.
 */
export function mayRankOn(confidence: EvidenceConfidence): boolean {
  return confidence !== 'observed';
}

/** The marker that keeps weak evidence identifiable forever. */
export const OBSERVED_CLASS = 'observed-v666';

/**
 * Normalize a conversational outcome onto the EXISTING v2 shape and record it
 * through the existing recorder.
 */
export function bridgeOutcome(o: ConversationalOutcome): ExecutionOutcome {
  const confidence = confidenceOf(o);
  return recordOutcome({
    executionIds: o.executionIds,
    status: o.status,
    ...(o.verifier ? { verifier: o.verifier } : {}),
    ...(typeof o.userAccepted === 'boolean' ? { userAccepted: o.userAccepted } : {}),
    ...(typeof o.repairRounds === 'number' ? { repairRounds: o.repairRounds } : {}),
    ...(o.failureClass ? { failureClass: o.failureClass } : {}),
    ...(o.conversationId ? { conversationId: o.conversationId } : {}),
    ...(o.projectId ? { projectId: o.projectId } : {}),
    ...(o.taskId ? { taskId: o.taskId } : {}),
    /* §36 — an outcome nobody verified is tagged so a later aggregation cannot
       mistake it for a verified one. The existing field is reused rather than
       a new one invented. */
    ...(confidence === 'observed' ? { evidenceClass: 'legacy-unverified' as const } : {}),
    ...(confidence === 'observed' ? { derivedFields: ['status'] } : {}),
  } as Omit<ExecutionOutcome, 'id' | 'at'>);
}

/**
 * §38 — a Squad quality view, built ONLY from evidence allowed to rank.
 *
 * Returns counts rather than a score: a single number invites treating three
 * observed successes as a verdict. Spend is deliberately absent — an expensive
 * model is not a wrong model, and joining the two here is how cost quietly
 * becomes a quality signal.
 */
export interface QualityEvidence {
  rankable: number;
  observedOnly: number;
  succeeded: number;
  failed: number;
  /** True when there is not enough rankable evidence to say anything. */
  insufficient: boolean;
  note: string;
}

export function summarizeQuality(outcomes: ConversationalOutcome[], minimum = 3): QualityEvidence {
  const rankable = outcomes.filter(o => mayRankOn(confidenceOf(o)));
  const observedOnly = outcomes.length - rankable.length;
  const succeeded = rankable.filter(o => o.status === 'succeeded').length;
  const failed = rankable.filter(o => o.status === 'failed').length;
  const insufficient = rankable.length < minimum;
  return {
    rankable: rankable.length, observedOnly, succeeded, failed, insufficient,
    note: insufficient
      ? `Not enough verified or reviewed outcomes to judge quality (${rankable.length} of ${minimum}). `
        + `${observedOnly} further outcome${observedOnly === 1 ? '' : 's'} completed without anyone checking, which is history rather than evidence.`
      : `${succeeded} succeeded and ${failed} failed across ${rankable.length} checked outcomes.`,
  };
}

/**
 * §39 — a failed generation still consumed tokens. Recording the execution and
 * recording the outcome are separate acts: the spend is real and belongs on the
 * ledger, while the outcome is a failure. Conflating them either hides cost or
 * invents a success.
 */
export function failedGenerationAccounting(o: ConversationalOutcome): {
  outcomeStatus: 'failed';
  spendStillCounts: true;
  note: string;
} {
  return {
    outcomeStatus: 'failed',
    spendStillCounts: true,
    note: `This ${o.surface} task failed, and the tokens it used are still counted on the ledger. `
      + 'A failure that quietly costs nothing teaches the wrong lesson about what a retry is worth.',
  };
}
