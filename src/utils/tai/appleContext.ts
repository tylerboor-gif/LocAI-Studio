// ── appleContext.ts (v6.8.6 F1 corrective) — Apple's on-device context budget, shared by TAI and Governor ──
// The one copy of the context-window state. TAI's Apple brain reports what macOS says (`noteAppleContextTokens`); the
// Governor's Apple adapter reads the same state to budget its questions. This module decides nothing and holds no
// Governor authority, so production TAI execution can use it without importing the Governor decision adapter.

/** VERIFY on Tahoe 26.5.2: the on-device context window and whether a token-count API exists (none on Tahoe so far). */
export const APPLE_CONTEXT = Object.freeze({ tokens: 4096, reservedOutputTokens: 512, charsPerToken: 3, safety: 0.8, basis: 'conservative character estimate; no token-count API on Tahoe (VERIFY)' });
export const APPLE_PROMPT_BUDGET_CHARS = Math.floor((APPLE_CONTEXT.tokens - APPLE_CONTEXT.reservedOutputTokens) * APPLE_CONTEXT.charsPerToken * APPLE_CONTEXT.safety);
/* v6.8.6 Gate G — on macOS 27, LocAI Senses (built with LOCAI_SDK_27, off by default in v6.8.6.6) reports the on-device model's context size; LocAI
   then uses it. On 26.5.2 nothing is reported and the 4,096-token fallback above stays in force. */
let reportedTokens: number | null = null;
export function noteAppleContextTokens(tokens: unknown) { reportedTokens = typeof tokens === 'number' && Number.isInteger(tokens) && tokens > APPLE_CONTEXT.reservedOutputTokens && tokens <= 1_000_000 ? tokens : null; }
export const appleContextTokens = () => reportedTokens ?? APPLE_CONTEXT.tokens;
export const appleContextBasis = (): 'runtime-reported' | 'fallback' => (reportedTokens != null ? 'runtime-reported' : 'fallback');
export const applePromptBudgetChars = () => Math.floor((appleContextTokens() - APPLE_CONTEXT.reservedOutputTokens) * APPLE_CONTEXT.charsPerToken * APPLE_CONTEXT.safety);

/** Current request only. Retained native transcript and exact tokenizer usage remain unknown. */
export function estimateAppleRequest(input: { prompt: string; instructions: string; tools: unknown; outputTokens?: number }) {
  const chars = input.prompt.length + input.instructions.length + JSON.stringify(input.tools ?? []).length;
  const inputTokens = Math.ceil(chars / APPLE_CONTEXT.charsPerToken);
  const reservedOutputTokens = input.outputTokens ?? APPLE_CONTEXT.reservedOutputTokens;
  return { chars, inputTokens, reservedOutputTokens, contextTokens: appleContextTokens(),
    basis: 'estimated' as const, retainedTranscriptTokens: null, imageTokens: null,
    currentRequestOverBudget: inputTokens + reservedOutputTokens > Math.floor(appleContextTokens() * APPLE_CONTEXT.safety) };
}
