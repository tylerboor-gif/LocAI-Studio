// ── router/router.ts (v6.8.5 M5) — typed, recorded routing for the "Qwen + Apple Intelligence" option ──
//
// Order: (1) deterministic rules — explicit owner commands, readiness; (2) one typed Apple-model decision per turn
// (intent, fast_lane_ok, needs_fresh_information, reasoning_depth, needs_frontier), fetched in parallel with the
// current routing rules; (3) when Apple's model is unavailable, the existing keyword rules run as a labelled
// fallback tier. Apple answers only intents in the fast set (default set, adapted by recorded outcomes, overridden
// by owner pins) when the turn is light, fast-lane-ok, needs nothing fresh and no frontier model. Fresh information
// goes to Qwen, whose existing tools ask the owner through approval cards: no new automatic egress.
// Every decision is written as a record (inputs, choice, alternatives, timings, outcome later). Never spoken aloud.
import { nativeInvoke, NativeCallError } from '../nativeClient';
import { DEFAULT_FAST_SET, ROUTER_INSTRUCTIONS, ROUTER_SCHEMA, ROUTER_VERSION, validateTypedRoute, type Intent, type TypedRoute } from './intents';
import { queueDecisionRecord, routingRules, type RoutingRules } from '../telemetry/client';
import type { RouteDecision, TurnRouter } from '../brains/hybridBrain';
import type { TaiResponderContext } from '../responder';
import { calendarReadRequest } from '../senses/calendarRange';

export interface DecideResult { values: Record<string, unknown>; ms: number }
export type Decide = (prompt: string, signal?: AbortSignal) => Promise<DecideResult>;

export const appleDecide: Decide = async (prompt, signal) => {
  const { result } = await nativeInvoke<DecideResult & { schemaValid?: boolean }>('senses', 'appleModel', 'decide', { prompt, instructions: ROUTER_INSTRUCTIONS, schema: ROUTER_SCHEMA, temperature: 0 }, { signal, deadlineMs: 8000, trace: false });
  return result;
};

/** The pre-v6.8.5 keyword rules (qwenConductor), now only the fallback tier. */
export function keywordIntent(text: string): Intent {
  if (/\b(weather|temperature|forecast)\b/i.test(text)) return 'weather';
  if (calendarReadRequest(text)) return 'calendar';   // Gate S R1 (CAL-02)
  if (/\b(which|best|recommend\w*)\b.*\bmodel\b|\bmodel advice\b/i.test(text)) return 'model-advice';
  return 'unknown';
}

/** Default set, minus adaptation demotions and Qwen pins, plus Apple pins. */
export function effectiveFastSet(r: RoutingRules | null): Set<Intent> {
  const set = new Set<Intent>(DEFAULT_FAST_SET);
  for (const rule of r?.rules ?? []) {
    if (rule.pin === 'apple') set.add(rule.intent as Intent);
    else if (rule.pin === 'qwen' || rule.demoted) set.delete(rule.intent as Intent);
  }
  return set;
}

export function createTypedRouter(deps: { decide?: Decide; rules?: () => Promise<RoutingRules>; record?: (d: Record<string, unknown>) => void; now?: () => number } = {}): TurnRouter {
  const decide = deps.decide ?? appleDecide, getRules = deps.rules ?? routingRules, record = deps.record ?? queueDecisionRecord, now = deps.now ?? (() => Date.now());
  let seq = 0;
  return async (text: string, context: TaiResponderContext, state: { appleReady: boolean }): Promise<RouteDecision> => {
    const t0 = now(), decisionId = `route-${t0.toString(36)}-${++seq}`;
    const finish = (d: Omit<RouteDecision, 'decisionId' | 'routeMs'>, extra: Record<string, unknown> = {}): RouteDecision => {
      const out: RouteDecision = { decisionId, routeMs: now() - t0, ...d };
      record({ id: decisionId, kind: 'route', at: t0, turnId: context.currentTurnId ?? null, routerVersion: ROUTER_VERSION,
        inputs: { text, chars: text.length, appleReady: state.appleReady }, choice: out.answer, alternatives: ['apple', 'qwen'], tier: out.tier, reason: out.reason,
        typed: { intent: out.intent ?? null, fastLaneOk: out.fastLaneOk ?? null, needsFreshInformation: out.needsFreshInformation ?? null, reasoningDepth: out.reasoningDepth ?? null, needsFrontier: out.needsFrontier ?? null },
        schemaValid: out.schemaValid ?? null, refusal: out.refusal ?? false, timings: { routeMs: out.routeMs, ...extra }, outcome: null });
      return out;
    };
    // (1) Deterministic rules: explicit owner commands, then readiness.
    if (/^\s*(ask|use)\s+qwen\b/i.test(text)) return finish({ answer: 'qwen', tier: 'rules', reason: 'The owner asked for Qwen.' });
    if (/^\s*(ask|use)\s+apple\b/i.test(text) && state.appleReady) return finish({ answer: 'apple', tier: 'rules', reason: 'The owner asked for Apple Intelligence.' });
    if (!state.appleReady) return finish({ answer: 'qwen', tier: 'keyword-fallback', intent: keywordIntent(text), reason: "Apple Intelligence is unavailable, so LocAI's keyword rules route this turn (fallback tier)." });
    // (2) One typed Apple decision, overlapped with reading the current rules.
    const [d, r] = await Promise.allSettled([decide(text, context.signal), getRules()]);
    const rules = r.status === 'fulfilled' ? r.value : null;
    if (d.status === 'rejected') {
      const e = d.reason as NativeCallError;
      if (e?.code === 'cancelled') throw e;
      if (e?.code === 'guardrail-refusal') return finish({ answer: 'qwen', tier: 'apple-model', intent: 'unknown', refusal: true, reason: "Apple's guardrails declined to classify this turn; Qwen answers." });
      return finish({ answer: 'qwen', tier: 'keyword-fallback', intent: keywordIntent(text), reason: `Apple's decision failed (${String(e?.message ?? e).slice(0, 120)}); keyword rules route this turn.` });
    }
    const v = validateTypedRoute(d.value.values);
    if (!v.ok) return finish({ answer: 'qwen', tier: 'apple-model', intent: 'unknown', schemaValid: false, reason: `Apple's decision did not match the schema (${v.problems[0]}); Qwen answers.` }, { decideMs: d.value.ms });
    const t: TypedRoute = v.value;
    const pin = rules?.rules.find(x => x.intent === t.intent)?.pin ?? null;
    const fast = effectiveFastSet(rules);
    const light = t.fast_lane_ok && !t.needs_fresh_information && !t.needs_frontier && t.reasoning_depth === 'light';
    const answer: 'apple' | 'qwen' = pin === 'qwen' ? 'qwen' : pin === 'apple' ? 'apple' : fast.has(t.intent) && light ? 'apple' : 'qwen';
    const reason = pin ? `Owner pinned ${t.intent} to ${pin}.`
      : answer === 'apple' ? `${t.intent} is in the fast lane and this turn is light.`
      : t.needs_fresh_information ? 'Needs fresh information: Qwen answers through its approved tools.'
      : !fast.has(t.intent) ? `${t.intent} is not in the fast lane${rules?.rules.find(x => x.intent === t.intent)?.demoted ? ' (demoted by recorded outcomes)' : ''}.`
      : 'The turn needs more than a short answer.';
    return finish({ answer, tier: 'apple-model', intent: t.intent, fastLaneOk: t.fast_lane_ok, needsFreshInformation: t.needs_fresh_information, reasoningDepth: t.reasoning_depth, needsFrontier: t.needs_frontier, schemaValid: true, reason }, { decideMs: d.value.ms });
  };
}
