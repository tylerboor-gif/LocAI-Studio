/**
 * v6.8.5.2 Gate C3 — what kind of "no" a TAI reply is, so a refusal is never blamed on the wrong layer:
 *   guardrail       Apple's on-device safety filter declined (a real framework result, `guardrail-refusal`);
 *   model-declined  the model itself wrote a refusal (HEURISTIC: judged from the reply text, labelled as such);
 *   unsupported     LocAI said the operation is not available here (a host sentence, no model answered);
 *   authority       LocAI's permission or approval said no (an approval was declined or not given);
 *   answered        none of the above.
 * Pure: reads one reply's route receipt and text. It changes nothing and grants nothing.
 */
import type { TaiTurnRoute } from './sessionProtocol';

export type TaiRefusalKind = 'answered' | 'guardrail' | 'model-declined' | 'unsupported' | 'authority';
const MODEL_DECLINE = /^\s*(?:i['’]m sorry|sorry,|i (?:can(?:not|['’]t)|won['’]t|am unable to|am not able to) (?:help|assist|do|provide|comply|continue|engage|write|say)|as an ai\b)/i;
const AUTHORITY = /\b(?:approval (?:was )?(?:declined|denied|not given)|not approved|permission (?:was )?(?:denied|not granted))\b/i;

export function classifyTaiReply(r: { route?: TaiTurnRoute | null; text: string }): { kind: TaiRefusalKind; heuristic: boolean; basis: string } {
  const route = r.route ?? null;
  if (route?.apple?.resultClass === 'guardrail-refusal') return { kind: 'guardrail', heuristic: false, basis: "Apple's guardrails returned guardrail-refusal." };
  if (route?.answeredBy === 'none' && route.tier === 'rules')
    return AUTHORITY.test(`${route.reason ?? ''} ${r.text}`) ? { kind: 'authority', heuristic: false, basis: `LocAI: ${route.reason ?? 'approval not given'}` }
      : { kind: 'unsupported', heuristic: false, basis: `LocAI host sentence: ${route.reason ?? 'not available here'}` };
  if (AUTHORITY.test(route?.reason ?? '')) return { kind: 'authority', heuristic: false, basis: `LocAI: ${route?.reason}` };
  if (MODEL_DECLINE.test(r.text)) return { kind: 'model-declined', heuristic: true, basis: 'The reply text reads as the model declining (text heuristic, not a framework result).' };
  return { kind: 'answered', heuristic: false, basis: 'A model answered.' };
}
