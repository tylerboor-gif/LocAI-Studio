/**
 * v6.8.1 §30 — CANDIDATE EVIDENCE PROJECTION.
 *
 *   Canonical LocAI Evidence Snapshot → CandidateEvidenceProjection → Governor Adapter
 *
 * A deterministic, recorded reduction of the canonical snapshot for ONE candidate.
 * It is never an independent source of truth: every value is copied or summarized
 * from the snapshot, and the manifest states exactly what was included, omitted,
 * redacted and summarized. Different candidates may receive different projections
 * (a small-context cloud candidate gets stronger aggregation; a future local governor
 * could get more). The Evidence preview shows THIS payload, byte for byte, before egress.
 */
import type { CandidateEvidenceProjection, EvidenceSnapshot, GovernorCandidate, ModelAggregate } from "./protocol";

export interface ProjectionPreferences {
  scope: "compact" | "standard";
  includeOutcomes: boolean;
  includeCostLatency: boolean;
}

const OUTCOME_FIELDS = ["completionRate", "firstPassRate", "verifierAcceptanceRate", "repairRate"] as const;
const COST_LATENCY_FIELDS = ["medianWallMs", "medianKnownUsd"] as const;

function aggregateFor(a: ModelAggregate, p: ProjectionPreferences): Record<string, unknown> {
  const out: Record<string, unknown> = {
    model: a.modelId,
    sample: a.sampleStrength,
    executions: a.executions,
    outcomes: a.outcomes,
    sameTaskClassOutcomes: a.sameTaskClassOutcomes,
    fallbackRate: a.fallbackRate,
    unresolvedSpendRate: a.unresolvedSpendRate,
    lastObservedAt: a.lastObservedAt == null ? null : new Date(a.lastObservedAt).toISOString(),
  };
  if (p.includeOutcomes) for (const f of OUTCOME_FIELDS) out[f] = a[f];
  if (p.includeCostLatency) for (const f of COST_LATENCY_FIELDS) out[f] = a[f];
  return out;
}

export function projectEvidenceForCandidate(
  s: EvidenceSnapshot,
  candidate: Pick<GovernorCandidate, "id" | "location">,
  p: ProjectionPreferences,
): CandidateEvidenceProjection {
  const included: string[] = [], omitted: string[] = [], redacted: string[] = [], summarized: string[] = [];
  const compact = p.scope === "compact";
  const payload: Record<string, unknown> = {
    request: { summary: s.request.summary, taskType: s.request.taskType, origin: s.request.origin },
    evidence: { quality: s.historical, asOf: new Date(s.evidenceAsOf).toISOString() },
    eligibleDestinations: [...s.eligibleDestinations],
  };
  included.push("request.summary", "request.taskType", "request.origin", "evidence quality and as-of", "eligibleDestinations");

  payload.eligibleModels = s.eligibleModels.map((m) => ({
    id: m.id,
    label: m.label,
    location: m.location,
    ...(m.surfaces?.length ? { surfaces: m.surfaces } : {}),
    ...(m.rates ? { usdPerMillionTokens: { input: m.rates[0], output: m.rates[1] } } : {}),
    ...(m.priceFacts?.points?.length
      ? { price: { unit: m.priceFacts.unit, minUsd: Math.min(...m.priceFacts.points.map((x) => x.usd)), maxUsd: Math.max(...m.priceFacts.points.map((x) => x.usd)) } }
      : {}),
    ...(!m.rates && !m.priceFacts?.points?.length ? { price: "unknown" } : {}),
    ...(m.capabilities ? { capabilities: m.capabilities } : {}),
  }));
  included.push("eligibleModels (id, label, location, surfaces, capabilities)");
  if (s.eligibleModels.some((m) => m.priceFacts?.points?.length)) summarized.push("creative price points → min/max per unit");
  if (s.eligibleModels.some((m) => m.reasons.length)) omitted.push("eligibleModels[].reasons (price-authority prose)");

  if (compact) {
    const byReason = new Map<string, number>();
    for (const e of s.exclusions) byReason.set(e.reason, (byReason.get(e.reason) ?? 0) + 1);
    payload.excluded = [...byReason].map(([reason, count]) => ({ reason, count }));
    summarized.push("exclusions → counts by reason");
  } else {
    payload.excluded = s.exclusions.map((e) => ({ id: e.id, reason: e.reason }));
    included.push("exclusions (id, reason)");
  }

  const policy = s.policy;
  payload.policy = {
    objective: policy.objective,
    frontierEscalationPreference: policy.frontierEscalationPreference ?? "when-needed",
    ownerReviewSensitivity: policy.ownerReviewSensitivity ?? "balanced",
    spendCeilingUsd: policy.spendCeilingUsd,
    allowUnknownPrices: policy.allowUnknownPrices,
    preferLocalWhenClose: policy.preferLocalWhenClose ?? false,
    askBeforeEscalation: policy.askBeforeEscalation ?? true,
    collaborationPreference: policy.collaborationPreference ?? "single",
    ...(policy.preferredProviders?.length ? { preferredProviders: policy.preferredProviders } : {}),
  };
  included.push("policy posture (objective, spend ceiling, unknown-price, local, escalation, collaboration, preferred providers)");
  omitted.push("policy.blockedProviders and localOnly (already enforced by LocAI before projection)");

  const aggregates = s.facts.aggregates ?? [];
  const observed = compact ? aggregates.filter((a) => a.sampleStrength !== "none") : aggregates;
  payload.observed = {
    window: s.facts.window ? { days: s.facts.window.days, maxObservationsPerModel: s.facts.window.maxObservationsPerModel } : undefined,
    perModel: observed.map((a) => aggregateFor(a, p)),
  };
  summarized.push("telemetry → bounded per-model aggregates");
  if (compact && observed.length < aggregates.length) summarized.push("models without observations omitted from observed");
  if (!p.includeOutcomes) omitted.push("outcome rates (owner preference)");
  if (!p.includeCostLatency) omitted.push("cost and latency medians (owner preference)");
  omitted.push("raw telemetry rows", "snapshot id", "sourceRefs");
  if (s.facts.selfExcluded) redacted.push(`this case's own ${s.facts.selfExcluded} execution(s) — the answer is never evidence`);
  if (candidate.location === "cloud") included.push("— sent to a cloud provider; only this payload leaves the machine");

  return {
    version: 1,
    snapshotId: s.id,
    candidateId: candidate.id,
    scope: p.scope,
    payload,
    manifest: { included, omitted, redacted, summarized },
    chars: JSON.stringify(payload).length,
  };
}
