// v6.8.8.12 session 2A, Gate A2: what fast mode costs. Every offered model's fast rates (cache multiples and long context
// included), that no other id is offered or priced fast, how a reply's service tier maps to a price, and that a fast request
// is reserved at the fast price. Production pricing functions only; Gemini's standard rates are dated, so they are read from
// the resolver rather than written here. No network, $0.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { canonicalTextRates, exactTextPrice } from '../../src/utils/exactPricing';
import { processingMode } from '../../src/utils/frontierBilling';
import { boundedTextRequestUsd } from '../../src/utils/billingEnvelope';
import { claudeCost } from '../../src/utils/anthropic';
import { fastModeOf, admittedSpeed, fastModeRequest } from '../../src/utils/fastMode';
import { proves, finishEvidenceSuite } from '../support/evidence';

const C = { claim: undefined as never, evidence: 'production-behavior' as const };
const near = (got: number | null | undefined, want: number, what: string) => assert.ok(got != null && Math.abs(got - want) < 1e-9, `${what}: expected ${want}, got ${got}`);
const rates = (p: string, m: string, mode: { fast?: boolean; batch?: boolean }, tokens = 1000) => canonicalTextRates(p, m, tokens, mode)?.rates as Record<string, number> | undefined;
const check = (p: string, m: string, want: Record<string, number>, tokens = 1000) => { const r = rates(p, m, { fast: true }, tokens); assert.ok(r, `${m} has a fast rate`); for (const [k, v] of Object.entries(want)) near(r[k], v, `${m} ${k} at ${tokens}`); };

proves({ ...C, id: 'v68812.s2a.anthropic_fast_rates_with_cache_multiples', sourceRef: 'exactPricing.canonicalTextRates; data/fastModeRecords; fastMode.fastModeOf' }, () => {
  for (const [m, input, output, cachedInput, cacheWrite, cacheWrite1h] of [
    ['claude-fable-5-2', 16, 80, 0.4, 20, 32], ['claude-opus-5-5', 8, 40, 0.4, 10, 16],
  ] as const) for (const tokens of [1000, 900_000]) check('anthropic', m, { input, output, cachedInput, cacheWrite, cacheWrite1h }, tokens);   // one price across the whole window
  check('anthropic', 'claude-mythos-5-2', { input: 16, output: 80, cacheWrite: 20, cacheWrite1h: 32 });
  check('anthropic', 'claude-opus-5', { input: 10, output: 50, cacheWrite: 12.5, cacheWrite1h: 20 });
  // Opus 5 has no full record: its cached read is settled at the multiple the transport already uses (0.1), on the fast price.
  near(claudeCost('claude-opus-5', 1_000_000, 0, { cacheRead: 1_000_000, cacheCreation: 0, speed: 'fast' }).cost, 1, 'Opus 5 fast cache read');
  near(claudeCost('claude-opus-5', 1_000_000, 0, { cacheRead: 0, cacheCreation: 0 }).cost, 5, 'Opus 5 standard');
  for (const [m, input, output] of [['claude-fable-5-2', 16, 80], ['claude-mythos-5-2', 16, 80], ['claude-opus-5-5', 8, 40], ['claude-opus-5', 10, 50]] as const) {
    const a = fastModeOf('anthropic', m); assert.ok(a.offered, m);
    assert.deepEqual([a.offer.name, a.offer.multiplier, a.offer.input, a.offer.output], ['Fast mode', 2, input, output], m);
  }
});

proves({ ...C, id: 'v68812.s2a.openai_fast_is_twice_the_applicable_rate', sourceRef: 'exactModelContracts pricing.fastMode → exactRates' }, () => {
  for (const [m, i, o, c, w] of [['gpt-6.1-sol', 2, 10, .1, 2.5], ['gpt-6-sol', 2, 10, .2, 2.5], ['gpt-6-luna', .1, .5, .01, .125]] as const) {
    check('openai', m, { input: 2 * i, output: 2 * o, cachedInput: 2 * c, cacheWrite: 2 * w }, 272_000);
    check('openai', m, { input: 4 * i, output: 3 * o, cachedInput: 4 * c, cacheWrite: 4 * w }, 272_001);   // long context is 2x in / 1.5x out, then doubled
    const a = fastModeOf('gpt', m); assert.ok(a.offered); assert.equal(a.offer.multiplier, 2); assert.deepEqual(a.offer.request.body, { service_tier: 'fast' });
  }
});

proves({ ...C, id: 'v68812.s2b.gpt62_and_grok47_fast_rates', sourceRef: 'exactModelContracts pricing.fastMode (Ty, 2026-12-23; xAI pricing page) → exactRates and fastModeOf' }, () => {
  for (const [m, input, output, cachedInput] of [['gpt-6.2-sol', 4, 20, 0.2], ['gpt-6.2-astra', 16, 80, 0.8]] as const) {
    check('openai', m, { input, output, cachedInput });
    const a = fastModeOf('openai', m); assert.ok(a.offered, m);
    assert.deepEqual([a.offer.name, a.offer.multiplier, a.offer.input, a.offer.output, a.offer.request.body], ['Fast mode', 2, input, output, { service_tier: 'fast' }], m);
  }
  check('xai', 'grok-4.7', { input: 4, output: 12, cachedInput: 1 }, 200_000);
  check('xai', 'grok-4.7', { input: 8, output: 24, cachedInput: 2 }, 200_001);   // twice the long-context rates
  const g = fastModeOf('xai', 'grok-4.7'); assert.ok(g.offered);
  assert.deepEqual([g.offer.name, g.offer.multiplier, g.offer.input, g.offer.output, g.offer.request.body], ['Priority', 2, 4, 12, { service_tier: 'priority' }]);
  assert.match(g.line, /When xAI is busy it runs as standard and is billed as standard/);
  assert.equal(canonicalTextRates('xai', 'grok-4.7', 1000, { fast: true, batch: true }), null, 'Priority is never a Batch price');
});

proves({ ...C, id: 'v68812.s2a.gemini_priority_is_1_8x_the_dated_rate', sourceRef: 'geminiArgonContract priority → canonicalTextRates and fastModeOf' }, () => {
  for (const m of ['gemini-4-carbon', 'gemini-4-neon', 'gemini-4-hydrogen']) {
    const std = exactTextPrice('gemini', m, { inputTokens: 1000 })!;
    check('gemini', m, { input: std.input * 1.8, output: std.output * 1.8, cachedInput: std.cachedInput! * 1.8 });
    const a = fastModeOf('gemini', m); assert.ok(a.offered, m);
    assert.deepEqual([a.offer.name, a.offer.multiplier, a.offer.preview], ['Priority', 1.8, true]);
    near(a.offer.input, std.input * 1.8, `${m} offered input`); near(a.offer.output, std.output * 1.8, `${m} offered output`);
  }
});

proves({ ...C, id: 'v68812.s2a.unsupported_ids_are_not_offered_and_have_no_fast_rate', sourceRef: 'fastMode.fastModeOf, admittedSpeed, fastModeRequest; canonicalTextRates' }, () => {
  for (const [p, m] of [['anthropic', 'claude-opus-5-6'], ['anthropic', 'claude-haiku-5-5'], ['anthropic', 'claude-sonnet-5-5'], ['openai', 'gpt-6.1-terra'], ['openai', 'gpt-6.3-astra'],
    ['gemini', 'gemini-4-argon'], ['xai', 'grok-4.20'], ['kimi', 'kimi-k3'], ['deepseek', 'deepseek-v4-pro'], ['zai', 'glm-5.3'], ['alibaba', 'qwen3.8-flash']] as const) {
    const a = fastModeOf(p, m); assert.equal(a.offered, false, m); assert.ok(!a.offered && a.reason.length > 0, `${m} says why`);
    assert.equal(admittedSpeed(p, m, 'fast'), undefined, m); assert.equal(fastModeRequest(p, m, 'fast'), null, m);
    assert.equal(canonicalTextRates(p, m, 1000, { fast: true }), null, `${m}: no fast rate is made up`);
  }
  // Fast with Batch is not a price anyone publishes.
  for (const [p, m] of [['anthropic', 'claude-opus-5'], ['openai', 'gpt-6-sol'], ['gemini', 'gemini-4-neon']] as const) assert.equal(canonicalTextRates(p, m, 1000, { fast: true, batch: true }), null, m);
});

proves({ ...C, id: 'v68812.s2a.a_reply_tier_maps_to_a_price_mode', sourceRef: 'frontierBilling.processingMode' }, () => {
  assert.deepEqual(processingMode('priority'), { fast: true });
  assert.deepEqual(processingMode('fast'), { fast: true });
  for (const t of [undefined, 'default', 'standard']) assert.deepEqual(processingMode(t), {});
  assert.equal(processingMode('something-new'), null);
});

proves({ ...C, id: 'v68812.s2a.a_fast_request_is_reserved_at_the_fast_price', sourceRef: 'billingEnvelope.boundedTextRequestUsd' }, () => {
  const body = { messages: [{ role: 'user', content: 'hello' }], max_tokens: 100_000, max_output_tokens: 100_000 };
  for (const [p, m, field, factor] of [['openai', 'gpt-6-sol', { service_tier: 'fast' }, 2], ['anthropic', 'claude-opus-5-5', { speed: 'fast' }, 2], ['gemini', 'gemini-4-neon', { service_tier: 'priority' }, 1.8]] as const) {
    const std = boundedTextRequestUsd(p, m, body)!, fast = boundedTextRequestUsd(p, m, { ...body, ...field })!;
    assert.ok(std > 0, m);
    // The extra field adds a few input bytes to the bound, so the ratio is the multiple to within that.
    assert.ok(Math.abs(fast / std - factor) < 0.01, `${m}: ${fast} / ${std}`);
  }
});

finishEvidenceSuite('v6.8.8.12 s2A Gate A2: fast mode pricing');
