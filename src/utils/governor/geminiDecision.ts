// ── governor/geminiDecision.ts (v6.8.8.12 session 2A, B1) — Google's Gemini Decision 2, the Governor's second cloud judge ──
//
// POST /v1beta/decisions with Ty's own Gemini key, through LocAI's Gemini proxy. What is Google's own here:
//   · `questions` is an object keyed by id, and the model never sees the keys: each question's whole text is its `instructions`.
//   · yes/no is `noul` (0 to 1), one of several is `choice` (its `criteria` are the options), a level is `score` (its `criteria`
//     are the levels, low to high). A score can fall between two levels: the level named is the most probable one.
//   · a choice needs 2 to 255 options. A question outside that is said to be unsupported, before anything is sent.
//   · only input is billed. A safety block refuses the request (HTTP 400, or no answers and `prompt_feedback`).
// Everything about money, the ledger and refusals before dispatch is cloudDecision.ts, the same as GPT-6 Luna's.
import { GEMINI_DECISION_RECORD as RECORD } from "../../data/geminiArgonContract";
import { canonicalEndpointRates, endpointUsageCostUsd } from "../exactPricing";
import { GEMINI_PROXY_PREFIX } from "../geminiTransport";
import type { UsageReceipt } from "../requestTrace";
import type { CloudDecisions } from "./cloudDecision";
import { auditionCloud, cloudForecast, projectionText, type CloudAuditionCall } from "./cloudAudition";
import { GEMINI_DECISION, type CandidateEvidenceProjection, type Choice, type Judgment, type Question, type QuestionSet } from "./protocol";

/** Why Google cannot be asked this question, or null. Its options' names are the answer's own keys. */
export function geminiUnsupported(q: Question): string | null {
  if (q.kind === "unsupported") return q.reason;
  if (!RECORD.questionKey.test(q.id)) return "Gemini Decision 2 takes a question id of letters, digits, - and _, up to 64.";
  const options = q.kind === "categorical" ? q.choices.map(String) : q.kind === "ordinal" ? q.levels : null;
  if (!options) return null;
  if (options.length < RECORD.minOptions) return "Gemini Decision 2 needs at least two options to choose from.";
  if (options.length > RECORD.maxOptions) return `Gemini Decision 2 takes up to ${RECORD.maxOptions} options.`;
  if (new Set(options).size !== options.length) return "Two options have the same name.";
  return q.kind === "categorical" && options.some((o) => !o || o.length > RECORD.maxOptionKeyChars) ? `An option's name is longer than ${RECORD.maxOptionKeyChars} characters.` : null;
}
const asked = (set: QuestionSet) => set.questions.filter((q) => geminiUnsupported(q) === null);
export function geminiAnswerable(_e: CandidateEvidenceProjection, set: QuestionSet) {
  const unsupported = Object.fromEntries(set.questions.flatMap((q) => { const why = geminiUnsupported(q); return why ? [[q.id, why]] : []; }));
  return { answerable: asked(set).map((q) => q.id), unsupported, note: null };
}
export function geminiDecisionBody(input: string, set: QuestionSet) {
  return {
    model: RECORD.id,
    input,
    questions: Object.fromEntries(asked(set).map((q) => [q.id, {
      instructions: q.instructions,
      ...(q.kind === "boolean" ? { type: "noul" }
        : q.kind === "categorical" ? { type: "choice", criteria: Object.fromEntries(q.choices.map((c) => [String(c), ""])) }
          : { type: "score", criteria: (q as { levels: string[] }).levels }),
    }])),
  };
}
const probability = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v) && v >= 0 && v <= 1;
const object = (v: unknown, what: string): Record<string, unknown> => { if (!v || typeof v !== "object" || Array.isArray(v)) throw new Error(`Invalid Gemini Decisions ${what}`); return v as Record<string, unknown>; };

/** Every option's probability, exactly the options asked, adding up to one. */
function distributionOf(raw: unknown, keys: readonly string[]): Map<string, number> {
  const p = object(raw, "probabilities"), out = new Map<string, number>();
  for (const [k, v] of Object.entries(p)) { if (!keys.includes(k) || !probability(v)) throw new Error("Invalid Gemini Decisions probability"); out.set(k, v); }
  if (out.size !== keys.length || Math.abs([...out.values()].reduce((n, x) => n + x, 0) - 1) > 0.02) throw new Error("Incomplete Gemini Decisions probabilities");
  return out;
}
export function parseGeminiDecisions(raw: unknown, set: QuestionSet): Judgment[] {
  const data = object(raw, "reply"), blocked = blockReason(raw), answers = data.answers && typeof data.answers === "object" ? object(data.answers, "answers") : {};
  const wanted = asked(set);
  if (!blocked) {
    if (Object.keys(answers).some((k) => !wanted.some((q) => q.id === k))) throw new Error("Gemini Decisions answered a question that was not asked");
    if (wanted.some((q) => !(q.id in answers))) throw new Error("Gemini Decisions left a question unanswered");
  }
  return set.questions.map((q): Judgment => {
    const why = geminiUnsupported(q);
    if (why) return { questionId: q.id, kind: q.kind, unsupported: why };
    if (blocked) return { questionId: q.id, kind: q.kind, refused: true, basis: `Google blocked the request (${blocked})` };
    const a = object(answers[q.id], "answer"), confidence = a.confidence;
    if (a.type !== (q.kind === "boolean" ? "noul" : q.kind === "categorical" ? "choice" : "score")) throw new Error("Gemini Decisions answer kind mismatch");
    if (confidence !== undefined && !probability(confidence)) throw new Error("Invalid Gemini Decisions confidence");
    if (q.kind === "boolean") {
      if (!probability(a.noul)) throw new Error("Invalid Gemini Decisions noul");
      return { questionId: q.id, kind: q.kind, value: a.noul >= 0.5, confidence: Math.max(a.noul, 1 - a.noul), distribution: [{ value: true, probability: a.noul }, { value: false, probability: 1 - a.noul }] };
    }
    if (q.kind === "categorical") {
      const names = new Map<string, Choice>(q.choices.map((c) => [String(c), c])), d = distributionOf(a.probabilities, [...names.keys()]);
      if (typeof a.choice !== "string" || !names.has(a.choice)) throw new Error("Gemini Decisions chose an option that was not offered");
      return { questionId: q.id, kind: q.kind, value: names.get(a.choice)!, confidence: confidence as number | undefined, distribution: [...d].map(([k, p]) => ({ value: names.get(k)!, probability: p })) };
    }
    const levels = (q as { levels: string[] }).levels, d = distributionOf(a.probabilities, levels.map((_, i) => String(i)));
    if (typeof a.score !== "number" || !Number.isFinite(a.score) || a.score < 0 || a.score > levels.length - 1) throw new Error("Invalid Gemini Decisions score");
    /* A level is a whole step; Google's score is their average (2.99 of 0 to 3). The level is the most probable one. */
    const [top] = [...d].sort((x, y) => y[1] - x[1])[0]!;
    return { questionId: q.id, kind: q.kind, value: Number(top), confidence: confidence as number | undefined, distribution: [...d].map(([k, p]) => ({ value: Number(k), probability: p })), basis: `score ${a.score} of 0 to ${levels.length - 1}; the most probable level` };
  });
}
/** Google's reason when it would not judge: in a 200 with no answers, or in a 400's error code. */
function blockReason(raw: unknown): string | null {
  const f = (raw as { prompt_feedback?: { block_reason?: unknown } } | null)?.prompt_feedback?.block_reason;
  return typeof f === "string" && f ? f : null;
}
const BLOCKS = new Set(["safety", "prohibited_content", "blocklist", "image_safety", "content_blocked"]);
export function geminiDecisionFailure(status: number, raw: unknown): string {
  const e = (raw as { error?: { code?: unknown; message?: unknown } } | null)?.error, code = typeof e?.code === "string" ? e.code : "", said = typeof e?.message === "string" ? e.message.replace(/\s+/g, " ").slice(0, 200) : "";
  return BLOCKS.has(code.toLowerCase()) ? `Google would not judge this (${code}).` : `Gemini Decisions HTTP ${status}${said ? `: ${said}` : ""}`;
}
export const geminiDecisionRates = (inputTokens = 0) => canonicalEndpointRates("gemini", RECORD.id, "decisions", inputTokens);
export function geminiDecisionUsage(raw: unknown): UsageReceipt {
  const u = (raw as { usage?: Record<string, unknown> } | null)?.usage ?? {}, count = (x: unknown) => (typeof x === "number" && Number.isInteger(x) && x >= 0 ? x : undefined);
  const receipt: UsageReceipt = { inputTokens: count(u.total_input_tokens), outputTokens: count(u.total_output_tokens), confidence: "unknown", source: "Gemini Decisions usage; unpriced (input tokens not reported)" };
  const rates = receipt.inputTokens !== undefined ? geminiDecisionRates(receipt.inputTokens) : null, usd = rates ? endpointUsageCostUsd(rates, receipt) : null;
  return typeof usd === "number" ? { ...receipt, usd, confidence: "derived", source: `Gemini Decisions usage × ${rates!.label} price (${rates!.asOf})` } : receipt;
}
export const GEMINI_DECISIONS: CloudDecisions = {
  candidate: GEMINI_DECISION, providerName: "Gemini", url: `${GEMINI_PROXY_PREFIX}${RECORD.decisions.endpoint}`,
  headers: (key) => ({ "x-goog-api-key": key }),
  body: geminiDecisionBody, parse: parseGeminiDecisions, usage: geminiDecisionUsage, rates: geminiDecisionRates, failure: geminiDecisionFailure,
};
export const geminiDecisionPreview = (evidence: CandidateEvidenceProjection, set: QuestionSet) => geminiDecisionBody(projectionText(evidence), set);
export const geminiDecisionForecast = (evidence: CandidateEvidenceProjection, set: QuestionSet) => cloudForecast(GEMINI_DECISIONS, projectionText(evidence), set);
export const sendGeminiDecision = (opts: CloudAuditionCall) => auditionCloud(GEMINI_DECISIONS, opts);
