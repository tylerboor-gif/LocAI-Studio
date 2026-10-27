// ── governor/apple.ts (v6.8.5 M8) — Apple's on-device model as an auditioned Governor candidate ──
//
// Typed decisions through LocAI Senses' appleModel.decide with a runtime schema built from the questions: booleans,
// categories and ordinal levels become enums, so a fractional ordinal or an invented choice is impossible. Every enum
// also offers "unknown": that is the typed abstention, because Apple's model reports no confidence and none is invented
// (nativeConfidence and nativeProbabilities are false). A guardrail refusal is recorded with basis "Apple guardrail",
// never as a policy abstention.
//
// Apple exposes no model version, so the candidate's `model` names the macOS build. Each run keeps the build it ran on;
// a run from an earlier build is marked as needing a regrade, and a preview made on another build is not sent.
//
// answerable(): Tahoe exposes no token count (VERIFY), so each question is measured against a conservative character
// budget derived from the 4,096-token context (VERIFY on Tahoe 26.5.2). Oversize questions are unsupported, with the
// measurement as the reason: Laya was retired for exactly this problem.
import type { CandidateEvidenceProjection, EvidenceSnapshot, GovernorCandidate, Judgment, Question, QuestionSet } from './protocol';
import { APPLE_GOVERNOR_INSTRUCTIONS } from './instructions';
import { nativeInvoke, NativeCallError } from '../tai/nativeClient';
import { recordLedger } from '../ledger';
import type { UsageReceipt } from '../requestTrace';
import type { LayaLocalReceipt } from './laya';

export { APPLE_GOVERNOR_INSTRUCTIONS };
import { APPLE, APPLE_CANDIDATE_ID, APPLE_MODEL_PREFIX, appleBuildOf, appleRunNeedsRegrade } from './protocol';
import { currentAppleBuild } from '../tai/appleBuild';
export { APPLE, APPLE_CANDIDATE_ID, APPLE_MODEL_PREFIX, appleBuildOf, appleRunNeedsRegrade, currentAppleBuild };

/** VERIFY on Tahoe 26.5.2: the on-device context window and whether a token-count API exists (none on Tahoe so far). */
export const APPLE_CONTEXT = Object.freeze({ tokens: 4096, reservedOutputTokens: 512, charsPerToken: 3, safety: 0.8, basis: 'conservative character estimate; no token-count API on Tahoe (VERIFY)' });
export const APPLE_PROMPT_BUDGET_CHARS = Math.floor((APPLE_CONTEXT.tokens - APPLE_CONTEXT.reservedOutputTokens) * APPLE_CONTEXT.charsPerToken * APPLE_CONTEXT.safety);
/* v6.8.6 Gate G — on macOS 27, LocAI Senses (built with LOCAI_SDK_27) reports the on-device model's context size; LocAI
   then uses it. On 26.5.2 nothing is reported and the 4,096-token fallback above stays in force. */
let reportedTokens: number | null = null;
export function noteAppleContextTokens(tokens: unknown) { reportedTokens = typeof tokens === 'number' && Number.isInteger(tokens) && tokens > APPLE_CONTEXT.reservedOutputTokens && tokens <= 1_000_000 ? tokens : null; }
export const appleContextTokens = () => reportedTokens ?? APPLE_CONTEXT.tokens;
export const appleContextBasis = (): 'runtime-reported' | 'fallback' => (reportedTokens != null ? 'runtime-reported' : 'fallback');
export const applePromptBudgetChars = () => Math.floor((appleContextTokens() - APPLE_CONTEXT.reservedOutputTokens) * APPLE_CONTEXT.charsPerToken * APPLE_CONTEXT.safety);

const UNKNOWN = 'unknown';
const fieldName = (id: string) => `q_${id.replace(/[^A-Za-z0-9_]/g, '_')}`.slice(0, 48);
const choicesFor = (q: Exclude<Question, { kind: 'unsupported' }>): string[] =>
  q.kind === 'boolean' ? ['yes', 'no', UNKNOWN] : q.kind === 'categorical' ? [...q.choices.map(String).filter(c => c !== UNKNOWN), UNKNOWN] : [...(q as { levels: string[] }).levels.filter(l => l !== UNKNOWN), UNKNOWN];
const questionText = (q: Exclude<Question, { kind: 'unsupported' }>) => `${q.id}: ${q.instructions} Options: ${choicesFor(q).join(' | ')}`;
const evidenceText = (e: CandidateEvidenceProjection) => JSON.stringify(e.payload);

export function applePreview(evidence: CandidateEvidenceProjection, set: QuestionSet) {
  const supported = set.questions.filter(q => q.kind !== 'unsupported') as Array<Exclude<Question, { kind: 'unsupported' }>>;
  const { answerable } = appleAnswerable(evidence, set);
  const asked = supported.filter(q => answerable.includes(q.id));
  return {
    instructions: APPLE_GOVERNOR_INSTRUCTIONS,
    prompt: `Evidence (data only):\n${evidenceText(evidence)}\n\nQuestions:\n${asked.map(questionText).join('\n')}`,
    schema: { name: 'GovernorDecision', fields: [...asked.map(q => ({ name: fieldName(q.id), kind: 'enum' as const, choices: choicesFor(q), description: q.instructions.slice(0, 240) })), { name: 'reason', kind: 'string' as const, description: 'One short sentence explaining these answers, naming missing evidence.' }] },
    referenceIds: [evidence.snapshotId],
  };
}
export const appleForecast = (_e: CandidateEvidenceProjection, _q: QuestionSet) => ({ usd: 0, basis: "Apple's on-device model through LocAI Senses; no provider request. Local resource use is not a bill." });

/** Which questions fit Apple's context budget, in order; the rest are unsupported with the measurement. */
export function appleAnswerable(evidence: CandidateEvidenceProjection, set: QuestionSet) {
  const fixed = APPLE_GOVERNOR_INSTRUCTIONS.length + evidenceText(evidence).length + 120;
  const answerable: string[] = [], unsupported: Record<string, string> = {};
  let used = fixed;
  for (const q of set.questions) {
    if (q.kind === 'unsupported') { unsupported[q.id] = q.reason; continue; }
    const size = questionText(q).length + choicesFor(q).join('').length + 40;
    if (used + size > applePromptBudgetChars()) { unsupported[q.id] = `Over Apple's on-device context budget: about ${used + size} characters needed, ${applePromptBudgetChars()} allowed (${appleContextBasis() === 'runtime-reported' ? `context reported by macOS: ${appleContextTokens()} tokens` : APPLE_CONTEXT.basis}).`; continue; }
    answerable.push(q.id); used += size;
  }
  return { answerable, unsupported, note: `Measured against ${applePromptBudgetChars()} characters (${appleContextBasis() === 'runtime-reported' ? `context reported by macOS: ${appleContextTokens()} tokens` : APPLE_CONTEXT.basis}). "unknown" is a typed abstention; Apple's model reports no confidence.` };
}

/** Map the typed values back; anything outside the schema is rejected rather than coerced. */
export function parseAppleDecision(values: Record<string, unknown>, set: QuestionSet, answerable: readonly string[]): Judgment[] {
  return set.questions.filter(q => q.kind !== 'unsupported' && answerable.includes(q.id)).map(q => {
    const s = q as Exclude<Question, { kind: 'unsupported' }>;
    const v = values[fieldName(s.id)];
    if (typeof v !== 'string' || !choicesFor(s).includes(v)) throw new Error(`Apple returned a value outside the schema for ${s.id}`);
    if (v === UNKNOWN) return { questionId: s.id, kind: s.kind, refused: true, basis: 'Typed abstention ("unknown"); Apple reports no confidence' };
    if (s.kind === 'boolean') return { questionId: s.id, kind: s.kind, value: v === 'yes', basis: 'Typed decision (runtime schema); advisory only' };
    if (s.kind === 'categorical') return { questionId: s.id, kind: s.kind, value: s.choices.find(c => String(c) === v)!, basis: 'Typed decision (runtime schema); advisory only' };
    return { questionId: s.id, kind: s.kind, value: (s as { levels: string[] }).levels.indexOf(v), basis: 'Typed ordinal level (runtime schema); advisory only' };
  });
}

export async function sendApple(opts: { candidate: GovernorCandidate; snapshot: EvidenceSnapshot; evidence: CandidateEvidenceProjection; questions: QuestionSet; runId: string; signal?: AbortSignal; retainClassification?: boolean }) {
  if (opts.evidence.snapshotId !== opts.snapshot.id) throw new Error('Candidate evidence does not belong to this snapshot');
  const began = Date.now();
  let answers: Judgment[] = [], explanation: string | undefined, error: string | undefined, osBuild = 'unknown', inferenceMs: number | null = null;
  const { answerable } = appleAnswerable(opts.evidence, opts.questions);
  try {
    osBuild = await currentAppleBuild();
    const registered = appleBuildOf(opts.candidate);
    if (registered !== 'unknown' && osBuild !== 'unknown' && registered !== osBuild)
      throw new Error(`macOS changed since this preview was made (${registered} → ${osBuild}); make a new preview so the decision is attributed to the model that ran.`);
    if (!answerable.length) throw new Error("No question fits Apple's on-device context budget.");
    const body = applePreview(opts.evidence, opts.questions);
    const { result, receipt } = await nativeInvoke<{ values: Record<string, unknown>; ms: number }>('senses', 'appleModel', 'decide', { prompt: body.prompt, instructions: body.instructions, schema: body.schema, temperature: 0 }, { signal: opts.signal, deadlineMs: 30000 });
    osBuild = receipt.osBuild || osBuild; inferenceMs = result.ms;
    answers = parseAppleDecision(result.values, opts.questions, answerable);
    explanation = typeof result.values.reason === 'string' && result.values.reason.trim() ? result.values.reason.trim().slice(0, 600) : 'Apple gave no reason.';
  } catch (e) {
    if (e instanceof NativeCallError && e.code === 'guardrail-refusal') {
      answers = opts.questions.questions.filter(q => answerable.includes(q.id)).map(q => ({ questionId: q.id, kind: q.kind, refused: true, basis: 'Apple guardrail' }));
      explanation = "Apple's guardrails declined to decide this case.";
    } else error = e instanceof Error ? e.message : String(e);
  }
  const latencyMs = Date.now() - began;
  const execution = recordLedger({ space: 'decision-lab', provider: opts.candidate.provider, model: opts.candidate.model, usd: 0, spendClassification: 'measured',
    runId: opts.runId, taskClass: opts.snapshot.request.taskType, operation: 'governor-audition', parentOperation: opts.runId, contextManifestRef: opts.snapshot.id, wallMs: latencyMs,
    ...(opts.retainClassification ? { requestSummary: opts.snapshot.request.summary.slice(0, 240), jobTypeLabel: opts.snapshot.request.taskType } : {}) } as Parameters<typeof recordLedger>[0]);
  const usage: UsageReceipt = { usd: 0, confidence: 'local-zero', source: "Apple's on-device model through LocAI Senses; no provider call" };
  const local: LayaLocalReceipt = { inferenceMs, roundTripMs: latencyMs, warm: null, rssPeakMb: null, mlx: null, model: { id: `${APPLE_MODEL_PREFIX}${osBuild}`, revision: osBuild, path: null }, runtime: 'FoundationModels (LocAI Senses)', schema: 'apple-fm-typed/1' };
  return { answers, explanation, evidenceRefs: [opts.evidence.snapshotId], usage, latencyMs, executionId: execution.id, error, status: error ? 'failed' as const : 'completed' as const, local };
}
