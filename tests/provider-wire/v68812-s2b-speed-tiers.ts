// v6.8.8.12 session 2B, Gate 0 A (0.1): the two new speed tiers, on the wire and on the bill. GPT-6.2 Sol and Astra take OpenAI's fast
// tier (Responses only); Grok 4.7 takes xAI's Priority on Chat Completions and Responses, and is billed at 2x only when the reply says
// `priority`. Real sendChatMessage with `fetch` alone stood in by scripted SSE, plus the reservation functions. Made-up keys, no
// network, no model, $0.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { sendChatMessage } from '../../src/utils/api';
import { boundedExecutionWire } from '../../src/utils/executionReservation';
import { boundedTextRequestUsd } from '../../src/utils/billingEnvelope';
import { provesAsync, proves, finishEvidenceSuite } from '../support/evidence';

const C = { claim: undefined as never, evidence: ['wire-request', 'production-callsite'] as ['wire-request', 'production-callsite'] };
const near = (got: number | null | undefined, want: number, what: string) => assert.ok(got != null && Math.abs(got - want) < 1e-9, `${what}: expected ${want}, got ${got}`);
const sse = (events: unknown[]) => new Response(events.map(e => `data: ${JSON.stringify(e)}\n\n`).join(''), { headers: { 'content-type': 'text/event-stream' } });

type Usage = { input: number; cached?: number; output: number; ticks?: number };
type Run = { model: string; base: '/xai' | '/openai'; endpoint?: 'completions' | 'responses'; speed?: 'fast'; tier?: string; usage?: Usage };
async function send(o: Run) {
  const u = o.usage ?? { input: 1000, cached: 200, output: 1000 };
  const ticks = u.ticks === undefined ? {} : { cost_in_usd_ticks: u.ticks };
  const original = globalThis.fetch; const sent: Array<{ url: string; body: any }> = []; const done: any[] = [];
  globalThis.fetch = (async (url: unknown, init?: RequestInit) => {
    sent.push({ url: String(url), body: JSON.parse(String(init?.body)) });
    /* Chat Completions names the tier at the top of a chunk; Responses names it on the response. */
    return sse(String(url).includes('responses')
      ? [{ type: 'response.output_text.delta', delta: 'ok' }, { type: 'response.completed', response: { ...(o.tier ? { service_tier: o.tier } : {}), usage: { input_tokens: u.input, output_tokens: u.output, input_tokens_details: { cached_tokens: u.cached ?? 0 }, ...ticks } } }]
      : [{ choices: [{ delta: { content: 'ok' } }] }, { ...(o.tier ? { service_tier: o.tier } : {}), choices: [{ delta: {}, finish_reason: 'stop' }], usage: { prompt_tokens: u.input, completion_tokens: u.output, prompt_tokens_details: { cached_tokens: u.cached ?? 0 }, ...ticks } }]);
  }) as typeof fetch;
  try {
    await sendChatMessage('made-up-key', [{ role: 'user', content: 'hi' }], { model: o.model, apiBase: o.base, maxTokens: 4000, temperature: 0.7, ...(o.speed ? { speed: o.speed } : {}), ...(o.endpoint === 'responses' && o.base === '/xai' ? { webSearch: true } : {}) } as never, () => {}, () => {}, d => done.push(d));
  } finally { globalThis.fetch = original; }
  assert.equal(sent.length, 1); assert.equal(done.length, 1);
  return { url: sent[0]!.url, body: sent[0]!.body, done: done[0] };
}

await provesAsync({ ...C, id: 'v68812.s2b.gpt62_fast_is_asked_on_responses_and_only_when_asked', sourceRef: 'api.ts sendChatMessage resolver → sendChatViaResponses service_tier ← exactModelContracts fastMode' }, async () => {
  for (const model of ['gpt-6.2-sol', 'gpt-6.2-astra']) {
    const fast = await send({ model, base: '/openai', speed: 'fast' });
    assert.match(fast.url, /responses/, model); assert.equal(fast.body.service_tier, 'fast', model); assert.equal('speed' in fast.body, false, model);
    assert.equal('service_tier' in (await send({ model, base: '/openai' })).body, false, `${model}: never unasked`);
  }
});

await provesAsync({ ...C, id: 'v68812.s2b.gpt62_fast_bill_follows_the_reply_tier', sourceRef: 'api.ts usage.service_tier → frontierBilling' }, async () => {
  // 1000 in (none cached), 1000 out. Sol $2/$10 standard, $4/$20 fast; Astra $8/$40 standard, $16/$80 fast.
  for (const [model, std, fast] of [['gpt-6.2-sol', 0.012, 0.024], ['gpt-6.2-astra', 0.048, 0.096]] as const) {
    for (const [tier, usd] of [['fast', fast], [undefined, fast], ['default', std]] as const) {
      const r = await send({ model, base: '/openai', speed: 'fast', tier, usage: { input: 1000, output: 1000 } });
      near(r.done.receipt.usd, usd, `${model} reply ${tier ?? 'unsaid'}`); near(r.done.cost, usd, `${model} cost ${tier ?? 'unsaid'}`);
    }
    near((await send({ model, base: '/openai', usage: { input: 1000, output: 1000 } })).done.receipt.usd, std, `${model} never asked`);
  }
});

const ENDPOINTS = ['completions', 'responses'] as const;
const URL_OF = { completions: /chat\/completions/, responses: /responses/ } as const;

await provesAsync({ ...C, id: 'v68812.s2b.grok47_priority_is_sent_on_both_endpoints_only_when_asked', sourceRef: 'api.ts sendChatMessage and sendChatViaResponses ← fastMode.fastModeRequest(xai)' }, async () => {
  for (const endpoint of ENDPOINTS) {
    const fast = await send({ model: 'grok-4.7', base: '/xai', endpoint, speed: 'fast' });
    assert.match(fast.url, URL_OF[endpoint]); assert.equal(fast.body.service_tier, 'priority', endpoint); assert.equal('speed' in fast.body, false, endpoint);
    assert.equal('service_tier' in (await send({ model: 'grok-4.7', base: '/xai', endpoint })).body, false, `${endpoint}: never unasked`);
    for (const model of ['grok-4.20', 'grok-4.6']) {
      const other = (await send({ model, base: '/xai', endpoint, speed: 'fast' })).body;
      assert.equal('service_tier' in other, false, `${model} ${endpoint}`); assert.equal('speed' in other, false, `${model} ${endpoint}`);
    }
  }
});

/* 1000 in of which 200 cached, 1000 out. Standard: 800×$2 + 200×$0.50 + 1000×$6 = $0.0077; Priority is exactly twice. */
const STD = 0.0077, PRIORITY = 0.0154;

await provesAsync({ ...C, id: 'v68812.s2b.grok47_is_billed_priority_only_when_the_reply_says_so', sourceRef: 'api.ts tierBilled and xaiTier → frontierUsageCost' }, async () => {
  for (const endpoint of ENDPOINTS) for (const [tier, usd, what] of [['priority', PRIORITY, 'granted'], ['default', STD, 'not granted'], [undefined, STD, 'silent']] as const) {
    const r = await send({ model: 'grok-4.7', base: '/xai', endpoint, speed: 'fast', tier });
    near(r.done.receipt.usd, usd, `${endpoint} ${what}`); near(r.done.cost, usd, `${endpoint} ${what} cost`);
    assert.equal(r.done.receipt.confidence, 'derived', `${endpoint} ${what}`);
    assert.equal(r.done.receipt.serviceTier, tier, `${endpoint} ${what}: the receipt records what xAI said, not what was asked`);
  }
});

await provesAsync({ ...C, id: 'v68812.s2b.grok47_priority_doubles_the_long_context_rate_too', sourceRef: 'exactModelContracts combinations.fastLongContext → exactRates' }, async () => {
  // 300,000 in (100,000 cached), 1000 out, over 200K: 200k×$4 + 100k×$1 + 1000×$12 = $0.912; Priority $1.824.
  const usage = { input: 300_000, cached: 100_000, output: 1000 };
  for (const endpoint of ENDPOINTS) {
    near((await send({ model: 'grok-4.7', base: '/xai', endpoint, speed: 'fast', tier: 'priority', usage })).done.receipt.usd, 1.824, `${endpoint} priority long`);
    near((await send({ model: 'grok-4.7', base: '/xai', endpoint, speed: 'fast', tier: 'default', usage })).done.receipt.usd, 0.912, `${endpoint} standard long`);
  }
});

await provesAsync({ ...C, id: 'v68812.s2b.grok47_the_ticks_xai_billed_win_over_the_tier', sourceRef: 'api.ts cost_in_usd_ticks → receipt.usd actual' }, async () => {
  for (const endpoint of ENDPOINTS) for (const tier of ['priority', 'default', undefined]) {
    const r = await send({ model: 'grok-4.7', base: '/xai', endpoint, speed: 'fast', tier, usage: { input: 1000, cached: 200, output: 1000, ticks: 123_000_000 } });
    near(r.done.receipt.usd, 0.0123, `${endpoint} ${tier ?? 'silent'}`); near(r.done.cost, 0.0123, `${endpoint} cost`);
    assert.equal(r.done.receipt.confidence, 'actual');
  }
});

proves({ claim: undefined as never, evidence: 'production-behavior', id: 'v68812.s2b.a_priority_request_is_reserved_at_the_priority_price', sourceRef: 'executionReservation.boundedExecutionWire; billingEnvelope.boundedTextRequestUsd' }, () => {
  const wire = { max_turns: 2, parallel_tool_calls: false, max_output_tokens: 1000, tools: [{ type: 'code_interpreter' }] };
  const std = boundedExecutionWire('xai', 'grok-4.7', wire), fast = boundedExecutionWire('xai', 'grok-4.7', { ...wire, service_tier: 'priority' });
  // 3 steps × the whole 500K window at the long-context rate, plus the output cap: $4/$12 standard, $8/$24 Priority.
  near(std.modelUsd, 3 * (500_000 * 4 + 1000 * 12) / 1e6, 'standard reservation');
  near(fast.modelUsd, 3 * (500_000 * 8 + 1000 * 24) / 1e6, 'priority reservation');
  assert.ok(fast.reservedUsd! > std.reservedUsd!);
  assert.equal(boundedExecutionWire('xai', 'grok-4.7', { ...wire, service_tier: 'flex' }).reservedUsd, null, 'a tier with no price is still unbounded');
  assert.equal(boundedExecutionWire('xai', 'grok-4.20', { ...wire, service_tier: 'priority' }).reservedUsd, null, 'no Priority price is made up for another Grok');
  const body = { messages: [{ role: 'user', content: 'hello' }], max_tokens: 100_000, max_output_tokens: 100_000 };
  const a = boundedTextRequestUsd('xai', 'grok-4.7', body)!, b = boundedTextRequestUsd('xai', 'grok-4.7', { ...body, service_tier: 'priority' })!;
  // The extra field adds a few input bytes to the bound, so the ratio is 2 to within that.
  assert.ok(a > 0 && Math.abs(b / a - 2) < 0.01, `${b} / ${a}`);
});

finishEvidenceSuite('v6.8.8.12 s2B Gate 0: GPT-6.2 fast and Grok 4.7 Priority on the wire and the bill');
