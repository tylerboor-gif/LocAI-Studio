// ── compareGemini.ts (v6.7 · plan §8.5) — COMPARE'S GEMINI PARTICIPANT ─────────────────────────────
// Compare is not redesigned. Gemini stays a participant in the comparison and reaches Google through the same sender/resolver as every other
// surface (`geminiTurn`). The parameter assembly lives here — as the production function the Compare page calls — so it can be exercised
// deterministically without mounting the page. Compare's comparison contract is unchanged: one prompt in, one reply + usage + cost out; a
// one-shot, so nothing is recorded for continuation; an unknown price stays unknown (the caller shows the tokens and leaves the dollars blank).
import { geminiTurn, type GeminiTurnResult } from './geminiTurn';
import { resolveTemperature } from './modelCapabilities';
import { resolveProductionRequest } from './modelContract';
import type { RequestKind } from './requestTrace';

export interface CompareGeminiArgs {
  key: string; model: string; prompt: string; systemPrompt?: string; xaiTemp: number;
  tools: { webSearch?: boolean; codeInterpreter?: boolean; urlContext?: boolean };
  functionDeclarations?: Array<{ name: string; description: string; parameters: unknown }>;
  onFunctionCall?: (name: string, args: Record<string, unknown>) => Promise<string>;
  maxToolRounds?: number;
  trace?: { actionId?: string; surface?: string; kind?: RequestKind };
  signal?: AbortSignal;
}

export function runCompareGemini(a: CompareGeminiArgs): Promise<GeminiTurnResult> {
  return geminiTurn({
    key: a.key, model: a.model,
    identity: { singleShot: true },
    contents: [{ role: 'user', parts: [{ text: a.prompt }] }],
    systemInstruction: a.systemPrompt?.trim() || undefined,
    temperature: resolveTemperature('gemini', a.model, a.xaiTemp),
    maxOutputTokens: resolveProductionRequest('gemini', a.model, { temperature: a.xaiTemp }, 'compare').maxTokens,
    // the registry calls Gemini's grounding tool `webSearch` (wire name google_search)
    googleSearch: !!a.tools.webSearch, codeExecution: !!a.tools.codeInterpreter, urlContext: !!a.tools.urlContext,
    functionDeclarations: a.functionDeclarations, onFunctionCall: a.onFunctionCall, maxToolRounds: a.maxToolRounds,
    trace: a.trace, signal: a.signal,
  });
}
