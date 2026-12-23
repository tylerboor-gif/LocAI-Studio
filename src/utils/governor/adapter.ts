import { qwenPreview, qwenForecast, qwenAnswerable, sendQwen } from "./qwen";
import { LUNA, GEMINI_DECISION, LAYA, QWEN, type GovernorCandidate, type EvidenceSnapshot, type QuestionSet, type CandidateEvidenceProjection } from "./protocol";
import { decisionsBody, auditionForecast, sendLuna } from "./luna";
import { geminiAnswerable, geminiDecisionForecast, geminiDecisionPreview, sendGeminiDecision } from "./geminiDecision";
import { layaPreview, layaForecast, layaReadiness, type LayaLocalReceipt } from "./laya";
import type { BudgetRef } from "../inferenceBroker";
import { APPLE, APPLE_MODEL_PREFIX, applePreview, appleForecast, appleAnswerable, sendApple } from "./apple";

/** One decision envelope for every candidate. Local candidates add a local resource receipt. */
export type GovernorDecideResult = Awaited<ReturnType<typeof sendLuna>> & { local?: LayaLocalReceipt };

export interface GovernorAdapter {
  /** v6.8.1 §30 — adapters see only the recorded candidate projection. */
  preview: (evidence: CandidateEvidenceProjection, questions: QuestionSet) => unknown;
  forecast: (
    evidence: CandidateEvidenceProjection,
    questions: QuestionSet,
  ) => {
    usd: number | null;
    basis: string;
  };
  decide: (opts: {
    /** v6.8.3 — credentials are adapter-scoped: cloud adapters require a key; local adapters never receive one. */
    apiKey?: string;
    /** Canonical snapshot: policy enforcement only, never serialized to the provider. */
    snapshot: EvidenceSnapshot;
    evidence: CandidateEvidenceProjection;
    questions: QuestionSet;
    runId: string;
    budget: BudgetRef;
    signal?: AbortSignal;
    retainClassification?: boolean;
    onSpend?: (usd: number) => void;
  }) => Promise<GovernorDecideResult>;
  /** v6.8.3 — whether this adapter needs a cloud credential to run. */
  requiresApiKey: boolean;
  /** v6.8.3.1 DL-02 — which questions THIS candidate will answer on this frozen projection, and why not the rest. */
  answerable: (evidence: CandidateEvidenceProjection, questions: QuestionSet) => { answerable: string[]; unsupported: Record<string, string>; note: string | null };
}
/** Versioned adapter seam only; this grants no model/capability/execution authority. */
export function adapterFor(candidate: GovernorCandidate): GovernorAdapter {
  if (
    candidate.adapter === "openai-decisions" &&
    candidate.adapterVersion === "1" &&
    candidate.model === LUNA.model &&
    candidate.provider === "openai"
  )
    return { preview: decisionsBody, forecast: auditionForecast, decide: (o) => sendLuna({ ...o, apiKey: o.apiKey ?? "" }), requiresApiKey: true,
      answerable: (_e, set) => ({ answerable: set.questions.filter((q) => q.kind !== "unsupported").map((q) => q.id), unsupported: Object.fromEntries(set.questions.filter((q) => q.kind === "unsupported").map((q) => [q.id, (q as { reason: string }).reason])), note: null }) };
  /* v6.8.8.12 s2A (B1) — Google's Gemini Decision 2, beside Luna: the same envelope, evidence and approval. */
  if (candidate.adapter === GEMINI_DECISION.adapter && candidate.adapterVersion === GEMINI_DECISION.adapterVersion
      && candidate.model === GEMINI_DECISION.model && candidate.provider === GEMINI_DECISION.provider)
    return { preview: geminiDecisionPreview, forecast: geminiDecisionForecast, decide: (o) => sendGeminiDecision({ ...o, apiKey: o.apiKey ?? "" }), requiresApiKey: true, answerable: geminiAnswerable };
  if (candidate.adapter === QWEN.adapter && candidate.adapterVersion === QWEN.adapterVersion
      && candidate.model === QWEN.model && candidate.provider === QWEN.provider && candidate.location === "local")
    return { preview: qwenPreview, forecast: qwenForecast, requiresApiKey: false, answerable: qwenAnswerable,
      decide: ({ apiKey: _key, budget: _budget, onSpend: _spend, ...o }) => sendQwen(o) };
  if (
    candidate.adapter === LAYA.adapter &&
    candidate.adapterVersion === "1" &&
    candidate.model === LAYA.model &&
    candidate.provider === LAYA.provider &&
    candidate.location === "local"
  )
    /* The cloud key is deliberately NOT forwarded: a local candidate never receives provider credentials.
       v6.8.3.3 GOV-03 — Laya is RETIRED: preview/forecast/answerable stay for read-only historical views; a NEW
       decision is refused before any loopback request (v6.8.6.6 Gate 5e: the unused send path is removed). */
    return { preview: layaPreview, forecast: layaForecast, decide: () => Promise.reject(new Error(`${candidate.label} is retired (NOT QUALIFIED); historical auditions remain readable, new decisions are not sent.`)), requiresApiKey: false,
      answerable: (e, set) => { const r = layaReadiness(e, set); return { answerable: r.answerable, unsupported: r.unsupported, note: r.note }; } };
  /* v6.8.5 M8 — Apple's on-device model. Its model names the macOS build, so any build matches the prefix; sendApple
     refuses a preview made on another build. Local: never receives a provider key. */
  if (candidate.adapter === APPLE.adapter && candidate.adapterVersion === APPLE.adapterVersion && candidate.provider === APPLE.provider
      && candidate.location === "local" && candidate.model.startsWith(APPLE_MODEL_PREFIX))
    return { preview: applePreview, forecast: appleForecast, requiresApiKey: false, answerable: appleAnswerable,
      decide: ({ apiKey: _key, budget: _budget, onSpend: _spend, ...o }) => sendApple({ ...o, candidate }) };
  throw new Error("This candidate has no installed, version-matched governor adapter");
}
