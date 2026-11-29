// v6.8.8.4 Gate A (P4) — a host action waits for a settled turn. The responder's context carries `turnSettled` (true when LocAI Voice
// settled the turn; false when the page's guard answered it). In the hybrid brain, a decision that reads `waiting` or `save` on a turn
// with turnSettled === false is not acted on (no drawer opened, no host line, no save flow): the turn is treated as a hold (answeredBy
// none, route request hold, no answer). `deeper` and `qwen` are ignored on an unsettled turn (no routeRequest). turnSettled true, or
// absent (a typed turn), is as before. Real hybrid brain; the decision and the models are stand-ins (the model is not claimed). $0.
import '../support/setup';
import { strict as assert } from 'node:assert';
import type { TurnRouter } from '../../src/utils/tai/router/router';
import { createHybridBrain, type RouteDecision } from '../../src/utils/tai/brains/hybridBrain';
import { waitingLine, setWaitingLabel, registerWaitingOpener, __resetWaitingForTests } from '../../src/utils/tai/delivery/waiting';
import type { TaiResponder, TaiResponderContext } from '../../src/utils/tai/responder';
import type { TaiTurnRoute } from '../../src/utils/tai/sessionProtocol';
import { provesAsync, finishEvidenceSuite } from '../support/evidence';

const C = { claim: undefined as never, evidence: 'production-behavior' as const };
const appleSeen: TaiResponderContext[] = [];
const apple = (say = 'Apple answered.') => ({ prepare: async () => {}, prewarm: async () => {}, close: async () => {}, offeredToolNames: () => [] as string[], summarize: async () => ({ summary: '', ms: 0 }), lastReplyRef: () => null, discardReply: () => {},
  respond: async (_t: string, c: TaiResponderContext) => { appleSeen.push(c); c.onText?.(say); return say; } });
const deepSeat = (seen: TaiResponderContext[]) => ({ source: 'qwen-local', label: 'q', streaming: true, model: { requested: 'q', resolved: 'q' }, prepare: async () => {},
  respond: async (_t: string, c: TaiResponderContext) => { seen.push(c); c.onText?.('Deep answer.'); return 'Deep answer.'; } });
const hybridWith = (route: TurnRouter, seen: TaiResponderContext[], save?: ((...a: never[]) => Promise<string>) | null) => createHybridBrain({ qwen: deepSeat(seen) as never, apple: apple() as never, route, hub: null,
  localBrain: (() => ({ preference: 'automatic', windowBasis: 'runtime-reported' })) as never, qwenHeadStart: () => false, assists: false, ...(save !== undefined ? { save: save as never } : {}) });
const decision = (extra: Partial<RouteDecision>): RouteDecision => ({ decisionId: 'd1', answer: 'apple', tier: 'apple-model', reason: 'test', intent: 'small-talk', ...extra } as RouteDecision);
async function ask(brain: TaiResponder, text: string, extra: Record<string, unknown> = {}) {
  appleSeen.length = 0;
  await brain.prepare!(new AbortController().signal);
  const routes: TaiTurnRoute[] = [], texts: string[] = [];
  const out = await brain.respond(text, { turnIndex: 1, history: [], currentTurnId: 'u1', sessionId: 's', onRoute: (r: TaiTurnRoute) => routes.push(r), onText: (t: string) => texts.push(t), ...extra } as never);
  return { out, texts, route: Object.assign({}, ...routes) as Record<string, unknown> };
}

await provesAsync({ ...C, id: 'v6884.a.p4_waiting_on_an_unsettled_turn_is_a_hold', sourceRef: 'hybridBrain.ts request waiting + context.turnSettled === false → settle(none, "") with route request hold' }, async () => {
  __resetWaitingForTests();
  let opens = 0; setWaitingLabel('2 things'); const off = registerWaitingOpener(() => { opens++; return true; });
  const seen: TaiResponderContext[] = [];
  const brain = () => hybridWith(async () => decision({ request: 'waiting' }), seen);
  const unsettled = await ask(brain(), "What's waiting for me?", { turnSettled: false });
  assert.equal(opens, 0, 'the waiting opener is not called on an unsettled turn');
  assert.equal(unsettled.out, '', 'the reply is empty'); assert.deepEqual(unsettled.texts, [], 'no host line is said');
  assert.equal(unsettled.route.answeredBy, 'none'); assert.equal(unsettled.route.request, 'hold', 'the route says it is a hold');
  assert.equal(seen.length, 0, 'the deep model was not asked'); // Apple's speculative answer starts alongside the decision and is dropped, as before: assert only that no model text reached the reply
  assert.equal(unsettled.out, ''); assert.deepEqual(unsettled.texts, [], 'no model text reached the reply');
  // Settled by LocAI Voice: the waiting line is said as before.
  const settled = await ask(brain(), "What's waiting for me?", { turnSettled: true });
  assert.equal(opens, 1, 'the popover opened once for the settled turn');
  assert.equal(settled.out, waitingLine('2 things', true)); assert.equal(settled.route.answeredBy, 'none'); assert.deepEqual(settled.route.host, { kind: 'status', whole: true });
  // No turnSettled at all (a typed turn, an older caller): as before.
  const typed = await ask(brain(), "What's waiting for me?");
  assert.equal(opens, 2); assert.equal(typed.out, waitingLine('2 things', true));
  off(); __resetWaitingForTests();
});

await provesAsync({ ...C, id: 'v6884.a.p4_save_on_an_unsettled_turn_is_a_hold', sourceRef: 'hybridBrain.ts request save + context.turnSettled === false → no save flow, a hold' }, async () => {
  const calls: string[] = [];
  const stub = async (text: string) => { calls.push(text); return 'Saved “Plan.md” in your TIA project.'; };
  const brain = () => hybridWith(async () => decision({ request: 'save' }), [], stub as never);
  const unsettled = await ask(brain(), 'Save this to my notes project.', { turnSettled: false });
  assert.deepEqual(calls, [], 'the save flow did not run');
  assert.equal(unsettled.out, ''); assert.equal(unsettled.route.answeredBy, 'none'); assert.equal(unsettled.route.request, 'hold');
  const settled = await ask(brain(), 'Save this to my notes project.', { turnSettled: true });
  assert.deepEqual(calls, ['Save this to my notes project.']); assert.equal(settled.out, 'Saved “Plan.md” in your TIA project.');
});

await provesAsync({ ...C, id: 'v6884.a.p4_deeper_and_qwen_are_ignored_on_an_unsettled_turn', sourceRef: 'hybridBrain.ts request deeper | qwen + context.turnSettled === false → no routeRequest' }, async () => {
  for (const request of ['deeper', 'qwen'] as const) {
    const seen: TaiResponderContext[] = [];
    const run = async (extra: Record<string, unknown>) => { seen.length = 0; const r = await ask(hybridWith(async () => decision({ request, answer: 'qwen' }), seen), 'How was your weekend, did you get any rest at all', extra); return { r, all: [...seen, ...appleSeen] }; };
    const unsettled = await run({ turnSettled: false });
    assert.ok(unsettled.all.length >= 1, `${request}: the turn is still answered`);
    for (const c of unsettled.all) assert.equal(c.routeRequest, undefined, `${request}: routeRequest is not set on an unsettled turn`);
    const settled = await run({ turnSettled: true });
    assert.ok(settled.all.some(c => c.routeRequest === request), `${request}: a settled turn carries routeRequest as before`);
  }
});

await provesAsync({ ...C, id: 'v6884.a.p3_a_resumed_hold_is_recorded_on_the_route', sourceRef: 'hybridBrain.ts context.resumedHold → onRoute resumedHold true' }, async () => {
  const seen: TaiResponderContext[] = [];
  const brain = () => hybridWith(async () => decision({}), seen);
  const resumed = await ask(brain(), 'Could you add milk to the shopping list for tomorrow', { turnSettled: true, resumedHold: true });
  assert.equal(resumed.route.resumedHold, true, 'the route says these words resumed a hold');
  const plain = await ask(brain(), 'Could you add milk to the shopping list for tomorrow', { turnSettled: true });
  assert.equal(plain.route.resumedHold, undefined, 'an ordinary turn does not');
});

finishEvidenceSuite('v6.8.8.4 Gate A (hybrid brain) — a host action waits for a settled turn');
