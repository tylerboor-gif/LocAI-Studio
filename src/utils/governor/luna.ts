import { inferenceFetch, settleInferenceResponse, type BudgetRef } from "../inferenceBroker";
import { flushBudgetWrites } from "../durableBudget";
import { processingMode } from "../frontierBilling";
import { canonicalEndpointRates, endpointUsageCostUsd } from "../exactPricing";
import { recordLedger } from "../ledger";
import { getRequestTrace } from "../requestTrace";
import type { UsageReceipt } from "../requestTrace";
import {
  LUNA,
  type EvidenceSnapshot,
  type CandidateEvidenceProjection,
  type QuestionSet,
  type Judgment,
  type Question,
  type Choice,
} from "./protocol";
export function decisionsBody(evidence: CandidateEvidenceProjection, set: QuestionSet) {
  return {
    model: LUNA.model,
    /* v6.8.1 §30 — only the recorded candidate projection leaves the machine. */
    input: JSON.stringify(evidence.payload),
    questions: set.questions
      .filter((q) => q.kind !== "unsupported")
      .map((q) => ({
        name: q.id,
        instructions: q.instructions,
        ...(q.kind === "boolean"
          ? { type: "predicate" }
          : q.kind === "categorical"
            ? { type: "choice", choices: q.choices.map((value) => ({ value })) }
            : q.kind === "ordinal"
              ? { type: "score", levels: q.levels.map((label) => ({ label })) }
              : {}),
      })),
  };
}
/** v6.8.2 Lane E — the ONE Decisions price authority: the endpoint-specific rate on the exact
 *  Luna contract. Never the generic GPT-6 Luna Responses/Chat rate. */
export function decisionsRates(inputTokens = 0) {
  return canonicalEndpointRates("openai", LUNA.model, "decisions", inputTokens);
}
export function auditionForecast(evidence: CandidateEvidenceProjection, set: QuestionSet) {
  const chars = JSON.stringify(decisionsBody(evidence, set)).length,
    input = Math.ceil(chars / 4),
    rates = decisionsRates(input),
    usd = rates ? endpointUsageCostUsd(rates, { inputTokens: input, outputTokens: 0 }) : null;
  return {
    inputTokens: input,
    /* /v1/decisions does not bill output tokens; no fictitious output exposure is forecast. */
    outputTokens: 0,
    usd: typeof usd === "number" ? usd : null,
    basis: rates
      ? `Serialized request characters / 4 × ${rates.label} input rate; output, cache read and cache write are not billed by ${rates.endpoint}`
      : "Decisions endpoint price Unknown",
  };
}
const probability = (value: unknown): value is number =>
  typeof value === "number" && Number.isFinite(value) && value >= 0 && value <= 1;
const object = (value: unknown): Record<string, unknown> => {
  if (!value || typeof value !== "object" || Array.isArray(value))
    throw new Error("Invalid Decisions object");
  return value as Record<string, unknown>;
};
function validValue(q: Question, v: unknown): v is Choice | number {
  return q.kind === "boolean"
    ? typeof v === "boolean"
    : q.kind === "categorical"
      ? q.choices.includes(v as Choice)
      : q.kind === "ordinal"
        ? /* v6.8.1 §6.2 — a level is an integer index; 1.5 is not a level. */
          typeof v === "number" && Number.isInteger(v) && v >= 0 && v < q.levels.length
        : false;
}
/** Validate names, kinds and offered values. Refusals remain question-local evidence. */
export function parseDecisions(raw: unknown, set: QuestionSet): Judgment[] {
  const data = object(raw);
  if (!Array.isArray(data.answers)) throw new Error("Decisions response has no answers");
  const supported = set.questions.filter((q) => q.kind !== "unsupported"),
    seen = new Set<string>(),
    answers = new Map<string, Judgment>();
  if (data.answers.length !== supported.length) throw new Error("Decision answer count mismatch");
  for (const item of data.answers) {
    const a = object(item),
      q = supported.find((q) => q.id === a.name);
    if (!q || seen.has(q.id)) throw new Error("Unknown or duplicate question identity");
    seen.add(q.id);
    if (a.type === "refusal") {
      answers.set(q.id, { questionId: q.id, kind: q.kind, refused: true });
      continue;
    }
    const expected =
      q.kind === "boolean" ? "predicate" : q.kind === "categorical" ? "choice" : "score";
    if (a.type !== expected) throw new Error("Decision answer kind mismatch");
    let value: Choice | number,
      confidence: number | undefined,
      distribution: Judgment["distribution"];
    if (q.kind === "boolean") {
      if (!probability(a.probability)) throw new Error("Invalid predicate probability");
      value = a.probability >= 0.5;
      confidence = Math.max(a.probability, 1 - a.probability);
      distribution = [
        { value: true, probability: a.probability },
        { value: false, probability: 1 - a.probability },
      ];
    } else {
      const v = q.kind === "categorical" ? a.choice : a.score;
      if (!validValue(q, v)) throw new Error("Decision selected an ineligible value");
      value = v;
      if (a.confidence !== undefined && !probability(a.confidence))
        throw new Error("Invalid confidence");
      confidence = a.confidence as number | undefined;
      const entries = a.distribution ?? a.probabilities;
      if (entries !== undefined) {
        if (!Array.isArray(entries)) throw new Error("Invalid distribution");
        const values = new Set<Choice | number>();
        distribution = entries.map((item) => {
          const d = object(item),
            v = d.value ?? d.choice ?? d.score;
          if (!validValue(q, v) || values.has(v) || !probability(d.probability))
            throw new Error("Invalid distribution entry");
          values.add(v);
          return { value: v, probability: d.probability };
        });
        const count =
          q.kind === "categorical" ? q.choices.length : q.kind === "ordinal" ? q.levels.length : 0;
        if (
          values.size !== count ||
          Math.abs(distribution.reduce((n, d) => n + d.probability, 0) - 1) > 1e-5
        )
          throw new Error("Incomplete probability distribution");
      }
    }
    answers.set(q.id, { questionId: q.id, kind: q.kind, value, confidence, distribution });
  }
  return set.questions.map((q) =>
    q.kind === "unsupported"
      ? { questionId: q.id, kind: q.kind, unsupported: q.reason }
      : answers.get(q.id)!,
  );
}
export function decisionsUsage(raw: unknown): UsageReceipt {
  const data = object(raw),
    u = data.usage && typeof data.usage === "object" ? object(data.usage) : {};
  const number = (x: unknown) =>
    typeof x === "number" && Number.isFinite(x) && x >= 0 ? x : undefined;
  const i =
      u.input_tokens_details && typeof u.input_tokens_details === "object"
        ? object(u.input_tokens_details)
        : {},
    o =
      u.output_tokens_details && typeof u.output_tokens_details === "object"
        ? object(u.output_tokens_details)
        : {};
  const receipt: UsageReceipt = {
    inputTokens: number(u.input_tokens),
    outputTokens: number(u.output_tokens),
    cachedInputTokens: number(i.cached_tokens),
    cacheWriteTokens: number(i.cache_write_tokens),
    reasoningTokens: number(o.reasoning_tokens),
    serviceTier:
      typeof data.service_tier === "string"
        ? data.service_tier
        : typeof u.service_tier === "string"
          ? u.service_tier
          : undefined,
    serviceUnits: {
      ...(number(u.compute_units) !== undefined ? { compute_units: number(u.compute_units)! } : {}),
      ...(number(u.total_tokens) !== undefined ? { total_tokens: number(u.total_tokens)! } : {}),
    },
    confidence: "unknown",
    source: "OpenAI Decisions usage; unpriced (input tokens not reported or endpoint price Unknown)",
  };
  /* v6.8.2 Lane E — Decisions bills input only: a receipt is priceable once valid input usage is
     known. Output may be 0 or absent; it is preserved on the receipt but never required. */
  const rates = receipt.inputTokens !== undefined ? decisionsRates(receipt.inputTokens) : null;
  if (rates && processingMode(receipt.serviceTier) && !processingMode(receipt.serviceTier)!.fast && !processingMode(receipt.serviceTier)!.batch && !processingMode(receipt.serviceTier)!.flex) {
    const usd = endpointUsageCostUsd(rates, receipt);
    if (typeof usd === "number") {
      receipt.usd = usd;
      receipt.confidence = "derived";
      receipt.source = `OpenAI Decisions usage × ${rates.label} endpoint price (${rates.asOf})${rates.longContextInputMultiplier !== 1 ? ` · long-context input ×${rates.longContextInputMultiplier}` : ""}`;
    }
  }
  return receipt;
}
export async function sendLuna(opts: {
  apiKey: string;
  snapshot: EvidenceSnapshot;
  evidence: CandidateEvidenceProjection;
  questions: QuestionSet;
  runId: string;
  budget: BudgetRef;
  signal?: AbortSignal;
  retainClassification?: boolean;
  onSpend?: (usd: number) => void;
}) {
  if (!opts.apiKey.trim()) throw new Error("Connect OpenAI before running an audition");
  if (opts.snapshot.policy.localOnly)
    throw new Error("Local-only evidence cannot be sent to a cloud governor");
  if (opts.snapshot.policy.blockedProviders.includes("openai"))
    throw new Error("OpenAI is blocked by owner policy");
  if (opts.budget.ceilingUsd <= 0 || !Number.isFinite(opts.budget.ceilingUsd))
    throw new Error("An audition requires a finite positive admission ceiling");
  if (opts.evidence.snapshotId !== opts.snapshot.id)
    throw new Error("Candidate evidence does not belong to this snapshot");
  const body = decisionsBody(opts.evidence, opts.questions),
    forecast = auditionForecast(opts.evidence, opts.questions);
  if (forecast.usd != null && forecast.usd > opts.budget.ceilingUsd)
    throw new Error("Forecast exceeds the audition admission ceiling");
  const start = Date.now(),
    priorTraces = new Set(getRequestTrace().map((r) => r.id));
  let res: Response | undefined,
    usage: UsageReceipt = { confidence: "unknown", source: "No provider usage receipt" },
    answers: Judgment[] = [],
    error: unknown;
  try {
    res = await inferenceFetch(
      {
        actionId: opts.runId,
        surface: "decision-lab",
        provider: "openai",
        model: LUNA.model,
        kind: "other",
        stage: "governor-audition",
        budget: opts.budget,
        estimatedCostUsd: null,
        expectedUsd: forecast.usd ?? undefined,
        /* Bound: one token per serialized character × the Decisions input rate. Output is not billed. */
        knownReserveUsd: (() => { const r = decisionsRates(JSON.stringify(body).length); return r ? (JSON.stringify(body).length * r.rates.input) / 1e6 : 0; })(),
        unresolvedDimensions: decisionsRates() ? [] : ["Decisions endpoint price Unknown"],
        provenance: {
          operation: "governor-audition",
          parentOperation: opts.runId,
          operationReason: "Owner-approved Decision Lab audition",
        },
      },
      "/openai/v1/decisions",
      {
        method: "POST",
        headers: { Authorization: `Bearer ${opts.apiKey}`, "Content-Type": "application/json" },
        body: JSON.stringify(body),
        signal: opts.signal,
      },
    );
    const raw = await res.json();
    usage = decisionsUsage(raw);
    if (!res.ok) throw new Error(`Decisions HTTP ${res.status}`);
    answers = parseDecisions(raw, opts.questions);
  } catch (e) {
    error = e;
  }
  // Admission failures issued no request; provider failures retain unknown cost evidence.
  if (res) {
    settleInferenceResponse(res, usage, {
      status: error ? "failed" : "ok",
      note: error
        ? "Audition failed validation or transport"
        : "Audition only; never execution permission",
    });
    await flushBudgetWrites();
  }
  const dispatchedTrace = getRequestTrace().find(
    (t) =>
      !priorTraces.has(t.id) &&
      t.actionId === opts.runId &&
      ["unknown", "aborted"].includes(t.status),
  );
  if (!res && dispatchedTrace) {
    usage = {
      ...dispatchedTrace.usage,
      economicRequestId: dispatchedTrace.economicRequestId,
      confidence: "unknown",
    };
    await flushBudgetWrites();
  }
  if (error && !res && !dispatchedTrace)
    usage = {
      confidence: "local-zero",
      usd: 0,
      source: "Blocked before dispatch; no provider request issued",
    };
  const latencyMs = Date.now() - start;
  let executionId: string | undefined;
  if (res || dispatchedTrace) {
    const route = answers.find((a) => a.questionId === "route");
    const execution = recordLedger({
      economicRequestId: usage.economicRequestId,
      space: "decision-lab",
      provider: "openai",
      model: LUNA.model,
      usd: usage.usd ?? 0,
      spendClassification: usage.usd === undefined ? "unknown" : "derived",
      inputTokens: usage.inputTokens,
      outputTokens: usage.outputTokens,
      cachedInputTokens: usage.cachedInputTokens,
      cacheWriteTokens: usage.cacheWriteTokens,
      reasoningTokens: usage.reasoningTokens,
      serviceTier: usage.serviceTier,
      runId: opts.runId,
      taskClass: opts.snapshot.request.taskType,
      operation: "governor-audition",
      parentOperation: opts.runId,
      contextManifestRef: opts.snapshot.id,
      wallMs: latencyMs,
      ...(opts.retainClassification
        ? {
            requestSummary: opts.snapshot.request.summary.slice(0, 240),
            jobTypeLabel: opts.snapshot.request.taskType,
          }
        : {}),
      ...(typeof route?.value === "string"
        ? {
            routing: {
              source: "governor-lab",
              origin: opts.snapshot.request.origin,
              destination: route.value,
              candidateId: LUNA.id,
              confidence: route.confidence,
              override: false,
              at: Date.now(),
            },
          }
        : {}),
    });
    executionId = execution.id;
    if (usage.usd !== undefined) opts.onSpend?.(usage.usd);
  }
  return {
    answers,
    usage,
    latencyMs,
    executionId,
    error: error instanceof Error ? error.message : error ? String(error) : undefined,
    status: error
      ? ((res || dispatchedTrace ? "failed" : "blocked") as "failed" | "blocked")
      : ("completed" as const),
  };
}
