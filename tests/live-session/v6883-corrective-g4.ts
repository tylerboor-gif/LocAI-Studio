// v6.8.8.3 corrective G4 (routing, variant d): `request` and `continues_topic` left the routing decision for the turn's
// facts call asked beside it (same model, its own small typed schema); an `unknown` intent falls back to the keyword rules'
// intent, recorded as intentFrom. The real typed router and hybrid brain; the decision and the facts call are stand-ins
// (the model is not claimed). $0, no network.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { ROUTER_SCHEMA, ROUTER_INSTRUCTIONS, ROUTER_VERSION, REQUEST_FIELD, CONTINUES_TOPIC_FIELD, TURN_FACTS_INSTRUCTIONS, DESK_ROUTER_SCHEMA, deskRouterInstructions, hubRouterInstructions, hubRouterSchema } from '../../src/utils/tai/router/intents';
import { createTypedRouter, decisionRequest, turnFactsRequest, keywordIntent, deterministicIntent, type Decide, type Facts } from '../../src/utils/tai/router/router';
import { createHybridBrain } from '../../src/utils/tai/brains/hybridBrain';
import type { TaiResponderContext } from '../../src/utils/tai/responder';
import { proves, provesAsync, finishEvidenceSuite } from '../support/evidence';

const C = { claim: 'v6883.corrective_g4' as never, evidence: 'production-behavior' as const };
const names = (r: { schema: { fields: readonly unknown[] } }) => r.schema.fields.map(f => (f as { name: string }).name);
const HUB = { fact: 'The Hub has 1 job.', jobs: true };
const BASE = { intent: 'small-talk', fast_lane_ok: true, needs_fresh_information: false, reasoning_depth: 'light', needs_frontier: false };
const SMALL = 'How was your weekend, did you get any rest at all';
const EXCHANGE = { said: 'earlier question', reply: 'earlier reply' };
const rules = async () => ({ rules: [] }) as never;

proves({ ...C, id: 'v6883.g4.the_routing_decision_has_no_request_or_continues_topic_and_its_instructions_are_unchanged', sourceRef: 'router.ts decisionRequest, intents.ts ROUTER_SCHEMA / ROUTER_VERSION' }, () => {
  assert.equal(ROUTER_VERSION, 10);   // 8 from this build's G4; 9 from 6B C1 (the fresh field's wording); 10 from 6C K1 (trained again)
  const lessons = 'Example: "x" → intent: web';
  const reqs = [decisionRequest(), decisionRequest(undefined, undefined, null, true), decisionRequest('desk fact'), decisionRequest('desk fact', undefined, null, true), decisionRequest(undefined, HUB), decisionRequest(undefined, HUB, null, true), decisionRequest('desk fact', HUB, lessons, true)];
  for (const r of reqs) { const n = names(r); assert.ok(!n.includes(REQUEST_FIELD.name) && !n.includes(CONTINUES_TOPIC_FIELD.name), `no request or continues_topic in ${n.join(',')}`); }
  assert.deepEqual(names(decisionRequest()), ['intent', 'fast_lane_ok', 'needs_fresh_information', 'reasoning_depth', 'needs_frontier', 'about_ty']);
  assert.deepEqual(decisionRequest(), { instructions: ROUTER_INSTRUCTIONS, schema: ROUTER_SCHEMA });
  assert.deepEqual(decisionRequest(undefined, undefined, null, true), decisionRequest(), 'the exchange changes the prompt only, never the schema or instructions');
  assert.deepEqual(decisionRequest('desk fact', undefined, null, true), { instructions: deskRouterInstructions('desk fact'), schema: DESK_ROUTER_SCHEMA });
  assert.deepEqual(decisionRequest(undefined, HUB, null, true).schema, hubRouterSchema({ desk: false, jobs: true }));
  assert.equal(decisionRequest(undefined, HUB).instructions, hubRouterInstructions(ROUTER_INSTRUCTIONS, HUB.fact));
  assert.equal(decisionRequest(undefined, undefined, lessons, true).instructions, `${ROUTER_INSTRUCTIONS}\n${lessons}`, 'sleep’s lessons still follow the instructions');
});

proves({ ...C, id: 'v6883.g4.the_facts_call_asks_request_and_with_an_exchange_continues_topic_with_lessons_only_then', sourceRef: 'router.ts turnFactsRequest, intents.ts turnFactsSchema / TURN_FACTS_INSTRUCTIONS' }, () => {
  const L = 'LESSONS: continues_topic examples';
  const alone = turnFactsRequest(false), joined = turnFactsRequest(true, L);
  assert.deepEqual(names(alone), ['request']); assert.equal(alone.schema.name, 'TaiTurnFacts');   // 5B R5: the facts call has no act_for_me field; "act" is a choice of request only under an arrangement
  assert.deepEqual(names(joined), ['request', 'continues_topic']);
  assert.deepEqual(alone.schema.fields, [REQUEST_FIELD]); assert.deepEqual(joined.schema.fields, [REQUEST_FIELD, CONTINUES_TOPIC_FIELD]);
  assert.equal(alone.instructions, TURN_FACTS_INSTRUCTIONS);
  assert.equal(joined.instructions, `${TURN_FACTS_INSTRUCTIONS}\n${L}`, 'with an exchange the lessons are carried');
  assert.ok(joined.instructions.includes(L));
  assert.equal(turnFactsRequest(false, L).instructions, TURN_FACTS_INSTRUCTIONS, 'without an exchange no lessons are carried');
  assert.equal(turnFactsRequest(true).instructions, TURN_FACTS_INSTRUCTIONS, 'no lessons given: none carried');
  assert.deepEqual(names(turnFactsRequest(false, L)), ['request']);
});

const router = (decideValues: Record<string, unknown>, factsValues: Record<string, unknown> | Error, record: (d: Record<string, unknown>) => void = () => {}) =>
  createTypedRouter({ decide: (async () => ({ values: { ...BASE, ...decideValues }, ms: 3 })) as Decide, facts: (async () => { if (factsValues instanceof Error) throw factsValues; return { values: { ...factsValues }, ms: 2 }; }) as Facts, rules, record });
const ctx = { turnIndex: 1 } as TaiResponderContext;

await provesAsync({ ...C, id: 'v6883.g4.facts_request_deeper_or_qwen_sends_the_turn_to_the_deep_seat', sourceRef: 'router.ts createTypedRouter (facts request → t.request → deep)' }, async () => {
  const st = { appleReady: true };
  const none = await router({}, { request: 'none' })(SMALL, ctx, st);
  assert.equal(none.answer, 'apple'); assert.equal(none.request, 'none');
  const deeper = await router({}, { request: 'deeper' })(SMALL, ctx, st);
  assert.equal(deeper.answer, 'qwen'); assert.equal(deeper.request, 'deeper'); assert.equal(deeper.tier, 'apple-model');
  assert.match(deeper.reason, /think harder|deeper|ask(ed)?/i, `the reason names the request: ${deeper.reason}`);
  const qwen = await router({}, { request: 'qwen' })(SMALL, ctx, st);
  assert.equal(qwen.answer, 'qwen'); assert.equal(qwen.request, 'qwen');
  assert.notEqual(qwen.reason, none.reason);
  // A request left in the decision's own values is ignored: only the facts call carries it now.
  assert.equal((await router({ request: 'deeper' }, { request: 'none' })(SMALL, ctx, st)).answer, 'apple', 'the decision’s values no longer carry request');
});

/* Hybrid brain on the real typed router: a hold reaches the hold path (no answer, the deep seat not asked). */
const apple = { prepare: async () => {}, prewarm: async () => {}, close: async () => {}, offeredToolNames: () => [] as string[], summarize: async () => ({ summary: '', ms: 0 }), lastReplyRef: () => null, discardReply: () => {},
  respond: async (_t: string, c: TaiResponderContext) => { c.onText?.('Apple answered.'); return 'Apple answered.'; } };
function deepSeat(seen: TaiResponderContext[]) {
  return { source: 'qwen-local', label: 'q', streaming: true, model: { requested: 'q', resolved: 'q' }, prepare: async () => {},
    respond: async (_t: string, c: TaiResponderContext) => { seen.push(c); c.onText?.('Deep answer.'); return 'Deep answer.'; } };
}
async function turn(factsValues: Record<string, unknown>, text: string) {
  const seen: TaiResponderContext[] = [];
  const brain = createHybridBrain({ qwen: deepSeat(seen) as never, apple: apple as never, route: router({}, factsValues), hub: null, localBrain: (() => ({ preference: 'automatic', windowBasis: 'runtime-reported' })) as never, qwenHeadStart: () => false, assists: false, decisionHoldMs: 0, lateDecisionCapMs: 0 });
  await brain.prepare!(new AbortController().signal);
  const routes: Array<Record<string, unknown>> = [];
  const out = await brain.respond(text, { turnIndex: 1, history: [], currentTurnId: 'u1', sessionId: 's', onRoute: (r: never) => { routes.push(r); }, onText: () => {} } as never);
  return { out, seen, route: Object.assign({}, ...routes) as Record<string, unknown> };
}
await provesAsync({ ...C, id: 'v6883.g4.facts_hold_reaches_hybridbrains_hold_path_and_deeper_reaches_the_deep_seat_end_to_end', sourceRef: 'hybridBrain.ts decision.request (hold, deeper) ← createTypedRouter facts' }, async () => {
  assert.equal(deterministicIntent('Give me a second.'), null, 'the rules do not take this turn: the decision and facts do');
  const held = await turn({ request: 'hold' }, 'Give me a second.');
  assert.equal(held.out, ''); assert.equal(held.route.answeredBy, 'none'); assert.equal(held.seen.length, 0, 'the deep seat was not asked');
  const normal = await turn({ request: 'none' }, 'Give me a second.');
  assert.equal(normal.out, 'Apple answered.');
  const deeper = await turn({ request: 'deeper' }, SMALL);
  assert.equal(deeper.out, 'Deep answer.'); assert.equal(deeper.seen.length, 1, 'the deep seat answered "think harder"');
});

await provesAsync({ ...C, id: 'v6883.g4.continues_topic_comes_from_the_facts_call_and_only_with_an_exchange', sourceRef: 'router.ts continuesTopicOf(factValues) only when state.exchange' }, async () => {
  const st = { appleReady: true }, withEx = { appleReady: true, exchange: EXCHANGE };
  const r = router({}, { request: 'none', continues_topic: true });
  assert.equal((await r(SMALL, ctx, withEx)).continuesTopic, true);
  assert.equal((await r(SMALL, ctx, st)).continuesTopic, undefined, 'without an exchange it is undefined even when facts says true');
  assert.equal((await router({}, { request: 'none', continues_topic: false })(SMALL, ctx, withEx)).continuesTopic, false);
  assert.equal((await router({}, { request: 'none' })(SMALL, ctx, withEx)).continuesTopic, undefined, 'not answered: not recorded');
  assert.equal((await router({ continues_topic: true }, { request: 'none' })(SMALL, ctx, withEx)).continuesTopic, undefined, 'the decision’s own values no longer carry it');
  const recs: Array<Record<string, any>> = [];
  await router({}, { request: 'none', continues_topic: true }, d => recs.push(d))(SMALL, ctx, withEx);
  assert.equal(recs.at(-1)!.typed.continuesTopic, true, 'the decision record carries it');
});

await provesAsync({ ...C, id: 'v6883.g4.a_failed_facts_call_leaves_request_none_and_the_route_still_decides', sourceRef: 'router.ts createTypedRouter factsFailed' }, async () => {
  const recs: Array<Record<string, any>> = [];
  const d = await router({}, new Error('facts down'), x => recs.push(x))(SMALL, ctx, { appleReady: true, exchange: EXCHANGE });
  assert.equal(d.answer, 'apple', 'the route still decides'); assert.equal(d.tier, 'apple-model'); assert.equal(d.schemaValid, true);
  assert.equal(d.request, 'none'); assert.equal(d.continuesTopic, undefined);
  assert.equal(recs.at(-1)!.timings.factsFailed, true); assert.equal(recs.at(-1)!.timings.factsMs, undefined);
  const ok = recs.length;
  await router({}, { request: 'none' }, x => recs.push(x))(SMALL, ctx, { appleReady: true });
  assert.equal(recs[ok]!.timings.factsFailed, undefined, 'not set when the call worked'); assert.equal(recs[ok]!.timings.factsMs, 2);
});

await provesAsync({ ...C, id: 'v6883.g4.unknown_intent_falls_back_to_the_keyword_intent_recorded_as_intentFrom', sourceRef: 'router.ts createTypedRouter keywordIntent fallback, intentFrom' }, async () => {
  const WEATHER = 'what is the weather like in Paris today';
  assert.notEqual(keywordIntent(WEATHER), 'unknown'); assert.equal(deterministicIntent(WEATHER), null, 'it reaches the model, not the fast path');
  const NOVEL = 'Zorp the glimmer of lumen bridges';
  assert.equal(keywordIntent(NOVEL), 'unknown');
  const st = { appleReady: true }, recs: Array<Record<string, any>> = [];
  const fb = await router({ intent: 'unknown', fast_lane_ok: false }, { request: 'none' }, d => recs.push(d))(WEATHER, ctx, st);
  assert.equal(fb.intent, keywordIntent(WEATHER)); assert.equal(fb.intentFrom, 'fallback');
  assert.equal(recs.at(-1)!.typed.intent, keywordIntent(WEATHER)); assert.equal(recs.at(-1)!.typed.intentFrom, 'fallback');
  const still = await router({ intent: 'unknown', fast_lane_ok: false }, { request: 'none' }, d => recs.push(d))(NOVEL, ctx, st);
  assert.equal(still.intent, 'unknown'); assert.equal(still.intentFrom, 'model'); assert.equal(recs.at(-1)!.typed.intentFrom, 'model');
  const kept = await router({ intent: 'advice', fast_lane_ok: false }, { request: 'none' }, d => recs.push(d))(WEATHER, ctx, st);
  assert.equal(kept.intent, 'advice', 'a known model intent is never replaced'); assert.equal(kept.intentFrom, 'model');
});

await provesAsync({ ...C, id: 'v6883.g4.the_facts_call_and_the_decision_run_in_parallel', sourceRef: 'router.ts createTypedRouter Promise.allSettled([decide, bounded, facts])' }, async () => {
  const started: string[] = []; let release: () => void = () => {};
  const gate = new Promise<void>(res => { release = res; });
  const decide: Decide = async () => { started.push('decide'); await gate; return { values: { ...BASE }, ms: 1 } as never; };
  const facts: Facts = async () => { started.push('facts'); await gate; return { values: { request: 'none' }, ms: 1 }; };
  const run = createTypedRouter({ decide, facts, rules, record: () => {} })(SMALL, ctx, { appleReady: true });
  await new Promise(r => setTimeout(r, 20));
  assert.deepEqual([...started].sort(), ['decide', 'facts'], 'both were started before either resolved');
  release();
  assert.equal((await run).answer, 'apple');
});

await provesAsync({ ...C, id: 'v6884.b7.the_facts_calls_own_time_reaches_the_decision_and_the_turns_route', sourceRef: 'router.ts createTypedRouter finish (factsMs) → RouteDecision → hybridBrain onRoute (TaiTurnRoute.factsMs)' }, async () => {
  // v6.8.8.4 B7: factsMs was only in the decision record's timings; it is on the decision and the turn's route now.
  const st = { appleReady: true };
  const d = await router({}, { request: 'none' })(SMALL, ctx, st);
  assert.deepEqual([d.decideMs, d.factsMs], [3, 2], 'the decision carries both models\' own times');
  const recs: Array<Record<string, any>> = [];
  await router({}, { request: 'none' }, x => recs.push(x))(SMALL, ctx, st);
  assert.equal(recs.at(-1)!.timings.factsMs, 2, 'the decision record still has it');
  const failed = await router({}, new Error('facts down'))(SMALL, ctx, { appleReady: true, exchange: EXCHANGE });
  assert.equal(failed.factsMs, undefined, 'a failed facts call has no time: none is made up'); assert.equal(failed.decideMs, 3);
  const t = await turn({ request: 'none' }, 'How was your weekend, did you get any rest at all');
  assert.equal(t.route.factsMs, 2, 'the turn\'s route carries it'); assert.equal(t.route.decideMs, 3);
});

finishEvidenceSuite('v6.8.8.3 corrective G4: request and continues_topic leave the routing decision for the facts call; the unknown-intent fallback; router version 8, now 9');
