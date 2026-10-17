// ── brains/hybridBrain.ts (v6.8.5 M3/M5) — "Qwen + Apple Intelligence", the default local option ──
// Router-driven: the router (M5) decides each turn who answers. Apple's model answers fast-lane turns directly;
// everything else goes to Qwen. If Apple declines (guardrail) or becomes unavailable, the turn escalates to Qwen
// and that escalation is recorded, never silent. Qwen is kept warm while this option is selected.
import type { Brain } from '../contracts';
import type { TaiResponder, TaiResponderContext } from '../responder';
import { BRAIN_MANIFESTS } from './manifests';
import { AppleGuardrailRefusal, AppleUnavailable, type AppleBrain } from './appleBrain';

export type AnsweredBy = 'apple' | 'qwen' | 'apple-then-qwen' | 'cloud' | 'none';
export type RouteTier = 'rules' | 'apple-model' | 'keyword-fallback';
export interface RouteDecision {
  decisionId: string;
  answer: 'apple' | 'qwen';
  tier: RouteTier;
  reason: string;
  intent?: string;
  routeMs?: number;
  fastLaneOk?: boolean;
  needsFreshInformation?: boolean;
  reasoningDepth?: 'light' | 'moderate' | 'deep';
  needsFrontier?: boolean;
  schemaValid?: boolean;
  refusal?: boolean;
}
export type TurnRouter = (text: string, context: TaiResponderContext, state: { appleReady: boolean }) => Promise<RouteDecision>;
export type HybridEvent =
  | { type: 'routed'; decision: RouteDecision }
  | { type: 'answered'; decisionId: string; by: AnsweredBy; escalationReason?: string }
  | { type: 'apple-unavailable'; reason: string };

/** M3 baseline router: every turn goes to Qwen (the typed router replaces this in M5). */
export const qwenOnlyRouter: TurnRouter = async () => ({ decisionId: `r-${Date.now().toString(36)}`, answer: 'qwen', tier: 'rules', reason: 'Typed routing not enabled; Qwen answers.' });

export interface HybridBrain extends Brain {
  readonly appleReady: boolean;
  prewarm(): Promise<void>;
  onEvent?: (e: HybridEvent) => void;
}

export function createHybridBrain(opts: { qwen: TaiResponder; apple: AppleBrain; route?: TurnRouter }): HybridBrain {
  const { qwen, apple } = opts;
  let appleReady = false;
  const route = opts.route ?? qwenOnlyRouter;
  const brain: HybridBrain = {
    manifest: BRAIN_MANIFESTS['qwen-apple-hybrid'],
    source: 'qwen-apple', label: 'Qwen + Apple Intelligence', streaming: true,
    get model() { return qwen.model; },
    get appleReady() { return appleReady; },
    async availability() { return qwen.availability ? qwen.availability() : { available: true }; },
    async prepare(signal: AbortSignal) {
      await qwen.prepare?.(signal);           // Qwen warm: it answers everything Apple does not.
      try { await apple.prepare!(signal); appleReady = true; }
      catch (e) { appleReady = false; brain.onEvent?.({ type: 'apple-unavailable', reason: String((e as Error).message ?? e) }); }
    },
    async prewarm() { if (appleReady) await apple.prewarm(); },
    async close() { await Promise.allSettled([qwen.close?.(), apple.close?.()]); appleReady = false; },
    async respond(text: string, context: TaiResponderContext) {
      const decision = await route(text, context, { appleReady });
      brain.onEvent?.({ type: 'routed', decision });
      const { answer: _answer, ...facts } = decision;
      context.onRoute?.({ ...facts, answeredBy: decision.answer });
      let escalationReason: string | undefined;
      if (decision.answer === 'apple' && appleReady) {
        try {
          const out = await apple.respond(text, context);
          brain.onEvent?.({ type: 'answered', decisionId: decision.decisionId, by: 'apple' });
          return out;
        } catch (e) {
          if (context.signal?.aborted) throw e;
          if (e instanceof AppleGuardrailRefusal) escalationReason = 'Apple guardrail declined; Qwen answered.';
          else if (e instanceof AppleUnavailable) { appleReady = false; escalationReason = `Apple became unavailable (${e.message}); Qwen answered.`; }
          else escalationReason = `Apple failed (${String((e as Error).message ?? e).slice(0, 160)}); Qwen answered.`;
        }
      }
      const out = await qwen.respond(text, context);
      const by = escalationReason ? 'apple-then-qwen' : 'qwen';
      context.onRoute?.({ answeredBy: by, ...(escalationReason ? { escalationReason } : {}) });
      brain.onEvent?.({ type: 'answered', decisionId: decision.decisionId, by, ...(escalationReason ? { escalationReason } : {}) });
      return out;
    },
  };
  return brain;
}
