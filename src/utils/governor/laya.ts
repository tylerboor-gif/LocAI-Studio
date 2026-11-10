/**
 * v6.8.3 Gate A — LAYA-MLX GOVERNOR ADAPTER (audition only, no authority).
 *
 *   Canonical snapshot → recorded CandidateEvidenceProjection → THIS adapter (read-only history since GOV-03).
 *
 * v6.8.6.6 Gate 5e: Laya is retired (v6.8.3.3 GOV-03). The unused decide path (sendLaya, the worker reply parser) and the
 * Decision Lab Start/Stop card for its worker are removed; preview, forecast and readiness stay for historical auditions.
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
import type { CandidateEvidenceProjection, QuestionSet } from "./protocol";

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

export interface LayaLocalReceipt { inferenceMs: number | null; roundTripMs: number | null; warm: boolean | null; rssPeakMb: number | null; mlx: Record<string, number> | null; model: { id: string; revision: string | null; path: string | null }; runtime: string; schema: string | null }
