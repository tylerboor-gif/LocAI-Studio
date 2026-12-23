// ── governor/cloudDecision.ts (v6.8.8.12 session 2A, B1) — one paid Decisions call, whoever makes the judgment ──
// OpenAI's Decisions (GPT-6 Luna) and Google's (Gemini Decision 2) differ in their address, their body and their answer; how the
// call is admitted, metered, settled, written to the Global Ledger and refused does not. That part was Luna's own (luna.ts
// sendLuna) and is here now, so the second provider cannot drift from it. An adapter says the rest (CloudDecisions).
import { inferenceFetch, settleInferenceResponse, type BudgetRef } from "../inferenceBroker";
import { flushBudgetWrites } from "../durableBudget";
import { recordLedger } from "../ledger";
import { getRequestTrace, type UsageReceipt } from "../requestTrace";
import type { EndpointRates } from "../exactPricing";
import { loadCloudPrefs } from "../tai/cloudPrefs";
import type { GovernorCandidate, Judgment, QuestionSet } from "./protocol";

export interface CloudDecisions {
  candidate: GovernorCandidate;
  /** Where its key is connected, as the page says it. */ providerName: string;
  url: string;
  headers: (apiKey: string) => Record<string, string>;
  /** The exact request for this text and these questions. */ body: (input: string, questions: QuestionSet) => Record<string, unknown>;
  /** The answers, checked against the questions asked; throws on anything else. */ parse: (raw: unknown, questions: QuestionSet) => Judgment[];
  usage: (raw: unknown) => UsageReceipt;
  rates: (inputTokens?: number) => EndpointRates | null;
  /** Why a refused request was refused, in the provider's own words when it gave any. */ failure?: (status: number, raw: unknown) => string | null;
}
export const ZERO_EGRESS_REFUSAL = "Zero-egress is on, so nothing is sent to a cloud model. Turn it off under TIA › Abilities first.";
export interface CloudDecisionCall {
  apiKey: string;
  input: string;
  questions: QuestionSet;
  runId: string;
  budget: BudgetRef;
  /** What it is for: how the request trace and the ledger name it. */
  purpose: { surface: string; space: string; stage: string; operation: string; reason: string; taskClass?: string; contextRef?: string; note: string };
  forecastUsd: number | null;
  /** The most this request can cost, when the caller has bounded it: then it is admitted as bounded, not as unknown exposure. */ boundUsd?: number | null;
  /** More for the ledger row, once the answers are in. */ ledger?: (answers: Judgment[]) => Partial<Parameters<typeof recordLedger>[0]>;
  signal?: AbortSignal;
  onSpend?: (usd: number) => void;
}
export async function sendCloudDecision(d: CloudDecisions, opts: CloudDecisionCall) {
  /* Zero-egress is Ty's promise that nothing leaves this Mac: it holds here whoever asks. */
  if (loadCloudPrefs().zeroEgress) throw new Error(ZERO_EGRESS_REFUSAL);
  if (opts.budget.ceilingUsd <= 0 || !Number.isFinite(opts.budget.ceilingUsd))
    throw new Error("An audition requires a finite positive admission ceiling");
  if (opts.forecastUsd != null && opts.forecastUsd > opts.budget.ceilingUsd)
    throw new Error("Forecast exceeds the audition admission ceiling");
  const { candidate } = d, body = d.body(opts.input, opts.questions), wire = JSON.stringify(body);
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
        surface: opts.purpose.surface,
        provider: candidate.provider,
        model: candidate.model,
        kind: "other",
        stage: opts.purpose.stage,
        budget: opts.budget,
        estimatedCostUsd: opts.boundUsd ?? null,
        expectedUsd: opts.forecastUsd ?? undefined,
        /* Bound: one token per serialized character × the Decisions input rate. Output is not billed. */
        knownReserveUsd: (() => { const r = d.rates(wire.length); return r ? (wire.length * r.rates.input) / 1e6 : 0; })(),
        unresolvedDimensions: d.rates() ? [] : ["Decisions endpoint price Unknown"],
        provenance: { operation: opts.purpose.operation, parentOperation: opts.runId, operationReason: opts.purpose.reason },
      },
      d.url,
      { method: "POST", headers: { ...d.headers(opts.apiKey), "Content-Type": "application/json" }, body: wire, signal: opts.signal },
    );
    const raw = await res.json();
    if (!res.ok) { try { usage = d.usage(raw); } catch { /* an error body carries no usage */ } throw new Error(d.failure?.(res.status, raw) ?? `Decisions HTTP ${res.status}`); }
    usage = d.usage(raw);
    answers = d.parse(raw, opts.questions);
  } catch (e) {
    error = e;
  }
  // Admission failures issued no request; provider failures retain unknown cost evidence.
  if (res) {
    settleInferenceResponse(res, usage, { status: error ? "failed" : "ok", note: error ? "Audition failed validation or transport" : opts.purpose.note });
    await flushBudgetWrites();
  }
  const dispatchedTrace = getRequestTrace().find((t) => !priorTraces.has(t.id) && t.actionId === opts.runId && ["unknown", "aborted"].includes(t.status));
  if (!res && dispatchedTrace) {
    usage = { ...dispatchedTrace.usage, economicRequestId: dispatchedTrace.economicRequestId, confidence: "unknown" };
    await flushBudgetWrites();
  }
  if (error && !res && !dispatchedTrace)
    usage = { confidence: "local-zero", usd: 0, source: "Blocked before dispatch; no provider request issued" };
  const latencyMs = Date.now() - start;
  let executionId: string | undefined;
  if (res || dispatchedTrace) {
    const execution = recordLedger({
      economicRequestId: usage.economicRequestId,
      space: opts.purpose.space,
      provider: candidate.provider,
      model: candidate.model,
      usd: usage.usd ?? 0,
      spendClassification: usage.usd === undefined ? "unknown" : "derived",
      inputTokens: usage.inputTokens,
      outputTokens: usage.outputTokens,
      cachedInputTokens: usage.cachedInputTokens,
      cacheWriteTokens: usage.cacheWriteTokens,
      reasoningTokens: usage.reasoningTokens,
      serviceTier: usage.serviceTier,
      runId: opts.runId,
      ...(opts.purpose.taskClass ? { taskClass: opts.purpose.taskClass } : {}),
      operation: opts.purpose.operation,
      parentOperation: opts.runId,
      ...(opts.purpose.contextRef ? { contextManifestRef: opts.purpose.contextRef } : {}),
      wallMs: latencyMs,
      ...opts.ledger?.(answers),
    } as Parameters<typeof recordLedger>[0]);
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
