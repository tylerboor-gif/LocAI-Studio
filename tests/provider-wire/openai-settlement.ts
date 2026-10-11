// v6.6.6.9 final recovery E1 — OpenAI (Responses) settlement truth, through the
// production sendChatMessage path with a scripted wire (no network, $0):
//   · complete stream: fresh input + cached input + output, each at its exact rate
//   · interrupted stream (Stop / dropped connection): the billed request is settled
//     as a labelled ESTIMATE — before this it recorded $0 (the Sol undercount vector)
import '../support/setup';
import { strict as assert } from 'node:assert';
import { sendChatMessage } from '../../src/utils/api';
import { getRequestTrace } from '../../src/utils/requestTrace';
import { boundedTextRequestUsd } from '../../src/utils/billingEnvelope';
import { inferenceFetch, UnknownPricingBudgetError, BudgetExceededError, budgetSnapshot, settleInferenceResponse } from '../../src/utils/inferenceBroker';
import { exactTextPrice } from '../../src/utils/exactPricing';
import { provesAsync, finishEvidenceSuite } from '../support/evidence';

const MODEL = 'gpt-5.3-codex';
const enc = new TextEncoder();
/* Pull-based: every event is READ before the failure (error() would discard queued chunks). */
const sse = (events: unknown[], failAfter = false) => { let i = 0; return new ReadableStream<Uint8Array>({
  pull(c) { if (i < events.length) { c.enqueue(enc.encode(`data: ${JSON.stringify(events[i++])}\n\n`)); return; } if (failAfter) c.error(new Error('connection reset')); else c.close(); },
}); };
function wire(events: unknown[], failAfter = false) {
  const orig = globalThis.fetch;
  globalThis.fetch = (async (url: string) => {
    if (!/responses/.test(String(url))) return new Response('{"error":{"message":"no fallback in this test"}}', { status: 400 });
    return new Response(sse(events, failAfter), { status: 200, headers: { 'content-type': 'text/event-stream' } });
  }) as typeof fetch;
  return () => { globalThis.fetch = orig; };
}
const send = async (events: unknown[], failAfter = false, model = MODEL) => {
  const done: Array<{ inputTokens: number; outputTokens: number; cost: number; estimated?: boolean; missing?: boolean }> = [];
  const restore = wire(events, failAfter);
  let error: unknown;
  try { await sendChatMessage('k', [{ role: 'user', content: 'hi' }], { model, apiBase: '/openai', maxTokens: 4000, reasoningEffort: 'medium', appTools: [{ type: 'function', name: 'read_fixture', parameters: { type: 'object', properties: {} } }] } as never, () => {}, () => {}, u => done.push(u)); }
  catch (e) { error = e; } finally { restore(); }
  return { done, error };
};

await provesAsync({ claim: 'spend.openai_settlement', id: 'recovery.e1.complete_all_fields', evidence: 'wire-request', sourceRef: 'api.sendChatViaResponses settlement (fresh + cached + output)' }, async () => {
  const p = exactTextPrice('openai', MODEL)!;
  const { done } = await send([
    { type: 'response.output_text.delta', delta: 'hello' },
    { type: 'response.completed', response: { usage: { input_tokens: 1_000_000, input_tokens_details: { cached_tokens: 400_000 }, output_tokens: 100_000, output_tokens_details: { reasoning_tokens: 60_000 } } } },
  ]);
  assert.equal(done.length, 1);
  const expected = 0.6 * p.input + 0.4 * p.cachedInput! + 0.1 * p.output;
  assert.ok(Math.abs(done[0].cost - expected) < 1e-9, `fresh ${p.input} + cached ${p.cachedInput} + output ${p.output} (reasoning is inside output) = ${expected}, got ${done[0].cost}`);
  assert.equal(done[0].estimated, false);
});

await provesAsync({ claim: 'spend.openai_settlement', id: 'recovery.e1.interrupted_is_settled', evidence: 'wire-request', sourceRef: 'api.sendChatViaResponses catch → settleInferenceResponse + onDone (estimated)' }, async () => {
  const { done, error } = await send([{ type: 'response.output_text.delta', delta: 'x'.repeat(4000) }], true);
  assert.ok(error, 'the interruption still surfaces as an error');
  const settled = done.find(d => d.estimated);
  assert.ok(settled, 'the interrupted request is SETTLED (it used to record nothing)');
  assert.equal(settled!.missing, true, 'labelled: provider usage never arrived');
  assert.equal(settled!.outputTokens, 1000, 'streamed output counted (4000 chars ≈ 1000 tokens)');
  assert.ok(settled!.cost > 0, 'an estimate, never a silent $0');
});

await provesAsync({ claim: 'spend.openai_settlement', id: 'recovery.e1.interrupted_after_usage_uses_usage', evidence: 'wire-request', sourceRef: 'api.sendChatViaResponses catch (usage already reported)' }, async () => {
  const p = exactTextPrice('openai', MODEL)!;
  const { done } = await send([
    { type: 'response.output_text.delta', delta: 'partial' },
    { type: 'response.in_progress', response: { usage: { input_tokens: 20_000, output_tokens: 500 } } },
  ], true);
  const settled = done.find(d => d.estimated)!;
  assert.deepEqual([settled.inputTokens, settled.outputTokens, settled.missing], [20_000, 500, false], 'the provider-reported usage is used when it arrived');
  assert.ok(Math.abs(settled.cost - (0.02 * p.input + 0.0005 * p.output)) < 1e-9);
});

await provesAsync({ claim: 'spend.openai_settlement', id: 'v671.billing.cache_write_is_separate', evidence: ['wire-request', 'production-behavior'], sourceRef: 'sendChatMessage → Responses usage → exactCostUsd / trace' }, async () => {
  for (const shape of [{ cache_write_tokens: 2000 }, { input_tokens_details: { cached_tokens: 3000, cache_write_tokens: 2000 } }]) {
    const { done, error } = await send([{ type: 'response.completed', response: { service_tier: 'default', usage: { input_tokens: 10000, input_tokens_details: { cached_tokens: 3000 }, output_tokens: 1000, ...shape } } }], false, 'gpt-6-sol');
    assert.equal(error, undefined);
    assert.ok(Math.abs(done[0].cost - (5000 * 2 + 3000 * .2 + 2000 * 2.5 + 1000 * 10) / 1e6) < 1e-9);
    const u = getRequestTrace().at(-1)!.usage!;
    assert.deepEqual([u.cachedInputTokens, u.cacheWriteTokens, u.freshInputTokens, u.serviceTier, u.confidence], [3000, 2000, 5000, 'default', 'derived']);
    assert.equal(u.cacheHitPercent, 30);
  }
  const { done } = await send([{ type: 'response.completed', response: { usage: { input_tokens: 100, output_tokens: 20, service_tier: 'unpriced-tier' } } }], false, 'gpt-6-sol');
  assert.equal(done[0].missing, true);
  assert.equal(getRequestTrace().at(-1)!.usage!.confidence, 'unknown');
});

await provesAsync({ claim: 'spend.openai_settlement', id: 'v671.billing.bound_before_dispatch', evidence: ['production-callsite', 'production-behavior'], sourceRef: 'billingEnvelope → inferenceFetch atomic reservation' }, async () => {
  /* v6.8.2.1 Lane A: the input bound is UTF-8 bytes (≤ 1 token/byte), not 4 × chars, so the long-tier case now needs
     >272K bytes of sent text to be exercised (was 70K chars assumed to be 280K tokens). */
  const body = { model: 'gpt-6-sol', input: 'x'.repeat(300000), max_output_tokens: 1000 };
  const bound = boundedTextRequestUsd('openai', body.model, body)!;
  assert.ok(bound >= (300000 * 5 + 1000 * 15) / 1e6, 'worst cache write and whole-request long tier, never a presumed hit');
  const budget = { id: 'v671-unbounded', ceilingUsd: 1 };
  const meta = { actionId: 'v671', surface: 'hub', provider: 'openai', model: body.model, budget, estimatedCostUsd: .001 };
  let calls = 0; const old = globalThis.fetch;
  globalThis.fetch = (async () => { calls++; return new Response('{}'); }) as typeof fetch;
  try {
    /* v6.8.1 corrective §15 — the v6.7.1 form expected UnknownPricingBudgetError because a hosted tool was present. The
       request is still refused BEFORE dispatch, now for the true reason: its KNOWN base bound alone exceeds the ceiling.
       The hosted tool no longer changes the verdict (wire-neutral admission). */
    await assert.rejects(inferenceFetch(meta, '/openai/v1/responses', { body: JSON.stringify({ ...body, tools: [{ type: 'image_generation' }] }) }), BudgetExceededError);
    await assert.rejects(inferenceFetch({ ...meta, budget: { ...budget, id: 'v671-unbounded-no-tool' } }, '/openai/v1/responses', { body: JSON.stringify(body) }), BudgetExceededError);
    assert.equal(calls, 0);
    const res = await inferenceFetch({ ...meta, budget: { ...budget, id: 'v671-incomplete', ceilingUsd: 5 } }, '/openai/v1/responses', { body: JSON.stringify(body) });
    settleInferenceResponse(res, { confidence: 'unknown', estimatedUsd: .001 });
    const incomplete=budgetSnapshot({ ...budget, id: 'v671-incomplete', ceilingUsd: 5 });assert.equal(incomplete.settledKnownUsd,0,'an estimate is not an actual charge');assert.equal(incomplete.activeReservationUsd,0);assert.equal(incomplete.unresolvedCount,1,'unreported billing remains visible as exposure');
  } finally { globalThis.fetch = old; }
});

await provesAsync({ claim: 'spend.openai_settlement', id: 'v671.cache.stable_tools_and_identity', evidence: ['wire-request', 'production-behavior'], sourceRef: 'api → promptCache / exact model configuration' }, async () => {
  const old = globalThis.fetch; const bodies: any[] = [];
  globalThis.fetch = (async (_url: string, init: RequestInit) => {
    bodies.push(JSON.parse(String(init.body)));
    return new Response(sse([{ type: 'response.completed', response: { usage: { input_tokens: 1024, output_tokens: 10 } } }]));
  }) as typeof fetch;
  try {
    const tools = [{ type: 'function', name: 'z', parameters: { type: 'object', properties: { b: { type: 'string' }, a: { type: 'string' } } } }, { type: 'function', name: 'a', parameters: { type: 'object', properties: {} } }];
    for (const appTools of [tools, [...tools].reverse()]) await sendChatMessage('k', [{ role: 'user', content: 'hi' }], { model: 'gpt-6.1-sol', apiBase: '/openai', maxTokens: 100, systemPrompt: 'stable '.repeat(700), cacheIdentity: 'conversation-1', appTools: appTools as never, reasoningEffort: 'none' }, () => {}, () => {}, () => {});
    assert.deepEqual(bodies[0].tools, bodies[1].tools);
    assert.equal(bodies[0].prompt_cache_key, bodies[1].prompt_cache_key);
    assert.match(bodies[0].prompt_cache_key, /^locai-[0-9a-f]+$/);
    assert.deepEqual(bodies[0].prompt_cache_options, { ttl: '30m' });
    assert.deepEqual(bodies[0].reasoning, { effort: 'medium' }, 'stale Off resolves through the exact contract, never sent');
    assert.equal(bodies[0].temperature, undefined);
    assert.equal(bodies[0].top_p, undefined);
    assert.equal(bodies[0].service_tier, undefined, 'no automatic processing-mode change');
    await sendChatMessage('k', [{ role: 'user', content: 'tiny' }], { model: 'gpt-6.1-sol', apiBase: '/openai', maxTokens: 100, cacheIdentity: 'conversation-1', appTools: tools as never }, () => {}, () => {}, () => {});
    assert.equal(bodies[2].prompt_cache_options, undefined, 'tiny reusable prefixes do not request explicit caching');
  } finally { globalThis.fetch = old; }
});

finishEvidenceSuite('v6.6.6.9 final recovery — OpenAI settlement truth');
