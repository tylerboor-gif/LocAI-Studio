// ── governor/cloudAudition.ts (v6.8.8.12 session 2A, B1) — a Decision Lab audition of a cloud candidate ──
// Ty's policy, the frozen projection and the ledger's routing row, the same for every cloud Decisions model.
import type { BudgetRef } from "../inferenceBroker";
import { endpointUsageCostUsd } from "../exactPricing";
import { sendCloudDecision, type CloudDecisions } from "./cloudDecision";
import type { CandidateEvidenceProjection, EvidenceSnapshot, QuestionSet } from "./protocol";

/** v6.8.1 §30 — only the recorded candidate projection leaves the machine. */
export const projectionText = (evidence: CandidateEvidenceProjection): string => JSON.stringify(evidence.payload);
export function cloudForecast(d: CloudDecisions, input: string, set: QuestionSet) {
  const tokens = Math.ceil(JSON.stringify(d.body(input, set)).length / 4),
    rates = d.rates(tokens),
    usd = rates ? endpointUsageCostUsd(rates, { inputTokens: tokens, outputTokens: 0 }) : null;
  return {
    inputTokens: tokens,
    /* A Decisions endpoint does not bill output tokens; no fictitious output exposure is forecast. */
    outputTokens: 0,
    usd: typeof usd === "number" ? usd : null,
    basis: rates
      ? `Serialized request characters / 4 × ${rates.label} input rate; output, cache read and cache write are not billed by ${rates.endpoint}`
      : "Decisions endpoint price Unknown",
  };
}
export interface CloudAuditionCall {
  apiKey: string;
  snapshot: EvidenceSnapshot;
  evidence: CandidateEvidenceProjection;
  questions: QuestionSet;
  runId: string;
  budget: BudgetRef;
  signal?: AbortSignal;
  retainClassification?: boolean;
  onSpend?: (usd: number) => void;
}
export async function auditionCloud(d: CloudDecisions, opts: CloudAuditionCall) {
  if (!opts.apiKey.trim()) throw new Error(`Connect ${d.providerName} before running an audition`);
  if (opts.snapshot.policy.localOnly) throw new Error("Local-only evidence cannot be sent to a cloud governor");
  if (opts.snapshot.policy.blockedProviders.includes(d.candidate.provider)) throw new Error(`${d.providerName} is blocked by owner policy`);
  if (opts.evidence.snapshotId !== opts.snapshot.id) throw new Error("Candidate evidence does not belong to this snapshot");
  const input = projectionText(opts.evidence), request = opts.snapshot.request;
  return sendCloudDecision(d, {
    apiKey: opts.apiKey, input, questions: opts.questions, runId: opts.runId, budget: opts.budget, signal: opts.signal, onSpend: opts.onSpend,
    forecastUsd: cloudForecast(d, input, opts.questions).usd,
    purpose: { surface: "decision-lab", space: "decision-lab", stage: "governor-audition", operation: "governor-audition", reason: "Owner-approved Decision Lab audition",
      taskClass: request.taskType, contextRef: opts.snapshot.id, note: "Audition only; never execution permission" },
    ledger: (answers) => {
      const route = answers.find((a) => a.questionId === "route");
      return {
        ...(opts.retainClassification ? { requestSummary: request.summary.slice(0, 240), jobTypeLabel: request.taskType } : {}),
        ...(typeof route?.value === "string"
          ? { routing: { source: "governor-lab", origin: request.origin, destination: route.value, candidateId: d.candidate.id, confidence: route.confidence, override: false, at: Date.now() } }
          : {}),
      };
    },
  });
}
