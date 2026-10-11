/**
 * v6.8.3 Gate A — LAYA-MLX GOVERNOR ADAPTER (audition only, no authority).
 *
 *   Canonical snapshot → recorded CandidateEvidenceProjection → THIS adapter → loopback
 *   launcher (/launcher/governor/decide) → supervised Laya worker on this Mac.
 *
 * Deterministic mapping, recorded per judgment:
 *   boolean     → noul   value = P(true) ≥ 0.5 (explicit threshold, recorded in `basis`)
 *   categorical → choice value = the model's chosen label; distribution over offered labels
 *   ordinal     → score  value = argmax of level probabilities when provided, else round(expected)
 *   unsupported → stays unsupported; Laya has no refusal head, so `refused` is never invented
 *
 * Window: the typed-decisions checkpoint reads 1,024 tokens across state + question + options.
 * The estimate below is deliberately conservative (characters / 3). Over-window questions are
 * marked unsupported — never truncated — and the reason is recorded.
 */
import { recordLedger } from "../ledger";
import type { UsageReceipt } from "../requestTrace";
import { LAYA, type CandidateEvidenceProjection, type Choice, type EvidenceSnapshot, type Judgment, type Question, type QuestionSet } from "./protocol";

export const LAYA_TOKEN_WINDOW = 1024;
/** Laya's documentation recommends keeping choice sets below ~20 options. LocAI never shortlists silently. */
export const LAYA_MAX_CHOICES = 20;
export const NOUL_THRESHOLD = 0.5;
export const estimateLayaTokens = (text: string) => Math.ceil(text.length / 3);

/** Natural-language keys: laya-mlx reads a question's meaning from its key. */
const PROMPTS: Record<string, string> = {
  route: "best LocAI destination for this request",
  task_type: "task type of this request",
  model: "best eligible worker model for this request",
  reasoning: "reasoning depth this request warrants",
  collaboration: "independent model perspectives would materially improve the result",
  local_sufficient: "an eligible local model would suffice for this request",
  frontier_escalation: "frontier escalation is warranted for quality or safety",
  owner_review: "level of owner review this decision warrants",
};

export interface LayaWorkerQuestion { name: string; prompt: string; kind: "choice" | "score" | "noul"; instructions: string; options: string[] }
export interface LayaPlan {
  state: string;
  stateTokens: number;
  questions: LayaWorkerQuestion[];
  /** Question ids Laya will not answer, with the recorded reason. */
  unsupported: Record<string, string>;
  /** Per-question conservative estimate of state + prompt + options. */
  estimates: Record<string, number>;
}

/** The exact, deterministic transport payload for one case. Same projection Luna receives; layout differs. */
export function layaPlan(evidence: CandidateEvidenceProjection, set: QuestionSet): LayaPlan {
  const state = JSON.stringify(evidence.payload);
  const stateTokens = estimateLayaTokens(state);
  const questions: LayaWorkerQuestion[] = [], unsupported: Record<string, string> = {}, estimates: Record<string, number> = {};
  for (const q of set.questions) {
    if (q.kind === "unsupported") { unsupported[q.id] = q.reason; continue; }
    const prompt = (PROMPTS[q.id] ?? q.instructions ?? q.id).slice(0, 200);
    const options = q.kind === "categorical" ? q.choices.map(String) : q.kind === "ordinal" ? [...q.levels] : [];
    if (options.length < 2 && q.kind !== "boolean") { unsupported[q.id] = `Only ${options.length} eligible option${options.length === 1 ? "" : "s"}; nothing to decide`; continue; }
    if (q.kind === "categorical" && new Set(options).size !== options.length) { unsupported[q.id] = "Offered choices collapse to duplicate labels"; continue; }
    if (q.kind === "categorical" && options.length > LAYA_MAX_CHOICES) { unsupported[q.id] = `${options.length} options exceed Laya's recommended ${LAYA_MAX_CHOICES}; LocAI does not shortlist silently`; continue; }
    const estimate = stateTokens + estimateLayaTokens(`${prompt} ${q.instructions} ${options.join(" ")}`);
    estimates[q.id] = estimate;
    if (estimate > LAYA_TOKEN_WINDOW) { unsupported[q.id] = `Estimated ${estimate} tokens exceeds the ${LAYA_TOKEN_WINDOW}-token window; nothing was truncated`; continue; }
    questions.push({ name: q.id, prompt, kind: q.kind === "boolean" ? "noul" : q.kind === "categorical" ? "choice" : "score", instructions: q.instructions, options });
  }
  return { state, stateTokens, questions, unsupported, estimates };
}

/**
 * v6.8.3.1 DL-03a — deterministic, candidate-aware readiness on the EXACT frozen projection, evaluated identically
 * by preview and dispatch. It explains size (how much of the state is the eligible-model list), which questions fit,
 * and when no faithful representation fits Laya's window: then the case is UNSUPPORTED for Laya. LocAI never trims
 * models, drops facts or edits the eight-question rubric to make a case fit.
 */
export function layaReadiness(evidence: CandidateEvidenceProjection, set: QuestionSet) {
  const plan = layaPlan(evidence, set);
  const models = Array.isArray((evidence.payload as { eligibleModels?: unknown[] }).eligibleModels) ? (evidence.payload as { eligibleModels: unknown[] }).eligibleModels : [];
  const modelTokens = estimateLayaTokens(JSON.stringify(models));
  const verdict = plan.questions.length === 0 ? "unsupported" : Object.keys(plan.unsupported).length ? "partial" : "compatible";
  const sizeNote = plan.stateTokens > LAYA_TOKEN_WINDOW
    ? `The ${evidence.scope} evidence is about ${plan.stateTokens} tokens (the ${models.length}-model eligible list alone ≈ ${modelTokens}); Laya reads ${LAYA_TOKEN_WINDOW}. ${evidence.scope === "compact" ? "Compact scope is already in use, and" : "Even compact scope keeps the full eligible-model list, so"} no faithful representation fits — this case is UNSUPPORTED for Laya. Nothing was truncated or shortlisted.`
    : null;
  return { verdict: verdict as "compatible" | "partial" | "unsupported", plan, stateTokens: plan.stateTokens, modelTokens, modelCount: models.length, scope: evidence.scope,
    answerable: plan.questions.map((q) => q.name), unsupported: plan.unsupported, note: sizeNote };
}

export function layaPreview(evidence: CandidateEvidenceProjection, set: QuestionSet) {
  const plan = layaPlan(evidence, set);
  return {
    transport: "This Mac only: LocAI → loopback launcher → supervised Laya-MLX worker. No provider request.",
    request: { state: plan.state, questions: plan.questions },
    window: { limit: LAYA_TOKEN_WINDOW, stateEstimate: plan.stateTokens, perQuestion: plan.estimates, method: "characters ÷ 3 (conservative)" },
    unsupported: plan.unsupported,
  };
}

export function layaForecast(_evidence?: CandidateEvidenceProjection, _set?: QuestionSet) {
  return { usd: 0, basis: "Local inference on this Mac — no provider request, so $0 provider charge. Local compute is real but not metered." };
}

const prob = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v) && v >= 0 && v <= 1;

/** Validate the worker reply against what was asked and convert to Judgments. Throws on any mismatch. */
export function parseLayaAnswers(raw: unknown, set: QuestionSet, plan: LayaPlan): Judgment[] {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) throw new Error("Invalid Laya worker reply");
  const r = raw as { protocol?: unknown; answers?: unknown };
  if (r.protocol !== "locai-laya-worker/1") throw new Error("Unexpected Laya worker protocol");
  const answers = r.answers as Record<string, Record<string, unknown>> | undefined;
  if (!answers || typeof answers !== "object") throw new Error("Laya worker reply has no answers");
  const asked = new Map(plan.questions.map(q => [q.name, q]));
  if (Object.keys(answers).some(k => !asked.has(k))) throw new Error("Laya answered a question it was not asked");
  return set.questions.map((q: Question): Judgment => {
    if (q.kind === "unsupported") return { questionId: q.id, kind: q.kind, unsupported: q.reason };
    if (plan.unsupported[q.id]) return { questionId: q.id, kind: q.kind, unsupported: plan.unsupported[q.id] };
    const a = answers[q.id];
    if (!a) throw new Error(`Laya omitted ${q.id}`);
    const dist = Array.isArray(a.distribution) ? (a.distribution as Array<{ label: unknown; p: unknown }>) : null;
    if (q.kind === "boolean") {
      if (a.kind !== "noul" || !prob(a.pTrue)) throw new Error(`Invalid noul answer for ${q.id}`);
      const p = a.pTrue;
      return { questionId: q.id, kind: q.kind, value: p >= NOUL_THRESHOLD, confidence: Math.max(p, 1 - p),
        distribution: [{ value: true, probability: p }, { value: false, probability: 1 - p }], basis: `P(true)=${p.toFixed(3)} ${p >= NOUL_THRESHOLD ? "≥" : "<"} ${NOUL_THRESHOLD} threshold` };
    }
    if (q.kind === "categorical") {
      const labels = q.choices.map(String);
      const idx = labels.indexOf(String(a.choice));
      if (a.kind !== "choice" || idx < 0) throw new Error(`Laya chose an ineligible value for ${q.id}`);
      const distribution = dist ? normalizeDist(dist, labels).map((d, i) => ({ value: q.choices[i] as Choice, probability: d })) : undefined;
      return { questionId: q.id, kind: q.kind, value: q.choices[idx], confidence: distribution?.[idx]?.probability, distribution, basis: "model's chosen label" };
    }
    if (a.kind !== "score" || typeof a.expected !== "number" || !Number.isFinite(a.expected)) throw new Error(`Invalid score answer for ${q.id}`);
    const levels = q.levels.length;
    const probs = dist ? normalizeDist(dist, q.levels) : null;
    const value = probs ? probs.indexOf(Math.max(...probs)) : Math.min(levels - 1, Math.max(0, Math.round(a.expected)));
    return { questionId: q.id, kind: q.kind, value, confidence: probs?.[value],
      distribution: probs?.map((p, i) => ({ value: i, probability: p })),
      basis: probs ? `argmax of level probabilities (expected level ${a.expected.toFixed(2)})` : `round(expected level ${a.expected.toFixed(2)}); no level probabilities returned` };
  });
}

/** Map a worker distribution onto the offered labels in order; it must cover them exactly and sum to ~1. */
function normalizeDist(dist: Array<{ label: unknown; p: unknown }>, labels: string[]): number[] {
  const byLabel = new Map(dist.map(d => [String(d.label), d.p]));
  if (byLabel.size !== labels.length || labels.some(l => !prob(byLabel.get(l)))) throw new Error("Laya distribution does not cover the offered labels");
  const out = labels.map(l => byLabel.get(l) as number);
  if (Math.abs(out.reduce((n, p) => n + p, 0) - 1) > 1e-3) throw new Error("Laya distribution does not sum to 1");
  return out;
}

export interface LayaLocalReceipt { inferenceMs: number | null; roundTripMs: number | null; warm: boolean | null; rssPeakMb: number | null; mlx: Record<string, number> | null; model: { id: string; revision: string | null; path: string | null }; runtime: string; schema: string | null }

/** decide(): same envelope as sendLuna so audition storage, grading and outcome links are unchanged. */
export async function sendLaya(opts: {
  apiKey?: string;
  snapshot: EvidenceSnapshot;
  evidence: CandidateEvidenceProjection;
  questions: QuestionSet;
  runId: string;
  signal?: AbortSignal;
  retainClassification?: boolean;
  fetchImpl?: typeof fetch;
}) {
  if (opts.evidence.snapshotId !== opts.snapshot.id) throw new Error("Candidate evidence does not belong to this snapshot");
  const plan = layaPlan(opts.evidence, opts.questions);
  const start = Date.now();
  const localUsage: UsageReceipt = { usd: 0, confidence: "local-zero", source: "Local Laya-MLX inference on this Mac; no provider request was made" };
  if (!plan.questions.length) {
    const readiness = layaReadiness(opts.evidence, opts.questions);
    const reason = readiness.note ?? `No question in this case is answerable by Laya: ${Object.entries(plan.unsupported).map(([q, why]) => `${q} — ${why}`).join("; ")}`;
    return { answers: [] as Judgment[], usage: localUsage, latencyMs: 0, executionId: undefined as string | undefined, error: reason, status: "blocked" as const, local: undefined as LayaLocalReceipt | undefined };
  }
  let error: string | undefined, answers: Judgment[] = [], local: LayaLocalReceipt | undefined;
  try {
    const res = await (opts.fetchImpl ?? fetch)("/launcher/governor/decide", {
      method: "POST", signal: opts.signal,
      headers: { "Content-Type": "application/json", "X-LocAI-Client": "locai-app" },
      body: JSON.stringify({ state: plan.state, questions: plan.questions }),
    });
    const raw = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error((raw as { error?: string }).error ?? `Local Governor HTTP ${res.status}`);
    answers = parseLayaAnswers(raw, opts.questions, plan);
    const r = raw as Record<string, unknown>;
    local = { inferenceMs: typeof r.inferenceMs === "number" ? r.inferenceMs : null, roundTripMs: typeof r.roundTripMs === "number" ? r.roundTripMs : null, warm: typeof r.warm === "boolean" ? r.warm : null,
      rssPeakMb: typeof r.rssPeakMb === "number" ? r.rssPeakMb : null, mlx: (r.mlx as Record<string, number>) ?? null,
      model: { id: String((r.model as { id?: string })?.id ?? LAYA.model), revision: (r.model as { revision?: string })?.revision ?? null, path: (r.model as { path?: string })?.path ?? null },
      runtime: String(r.runtime ?? "unknown"), schema: typeof r.schema === "string" ? r.schema : null };
  } catch (e) {
    error = e instanceof Error ? e.message : String(e);
  }
  const latencyMs = Date.now() - start;
  /* A local decision is a real EXECUTION with $0 provider charge: telemetry yes, money no. */
  const execution = recordLedger({
    space: "decision-lab", provider: LAYA.provider, model: LAYA.model, usd: 0, spendClassification: "measured",
    runId: opts.runId, taskClass: opts.snapshot.request.taskType, operation: "governor-audition", parentOperation: opts.runId,
    contextManifestRef: opts.snapshot.id, wallMs: latencyMs,
    ...(opts.retainClassification ? { requestSummary: opts.snapshot.request.summary.slice(0, 240), jobTypeLabel: opts.snapshot.request.taskType } : {}),
    ...(typeof answers.find(a => a.questionId === "route")?.value === "string" ? { routing: { source: "governor-lab", origin: opts.snapshot.request.origin, destination: answers.find(a => a.questionId === "route")!.value as string, candidateId: LAYA.id, confidence: answers.find(a => a.questionId === "route")!.confidence, override: false, at: Date.now() } } : {}),
  } as Parameters<typeof recordLedger>[0]);
  return { answers, usage: { ...localUsage, serviceUnits: (local?.inferenceMs != null ? { local_inference_ms: local.inferenceMs } : {}) as Record<string, number> }, latencyMs, executionId: execution.id, error, status: error ? ("failed" as const) : ("completed" as const), local };
}

