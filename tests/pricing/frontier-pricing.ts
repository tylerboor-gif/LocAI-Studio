// v6.6.6.6 Gate E — exact frontier pricing: tier BOUNDARIES, Fast/Batch modes,
// refused (never inferred) combinations, and the production settlement
// functions that consume them. Values are the owner-frozen plan inputs (2026-09-23).
import '../support/setup';
import { strict as assert } from 'node:assert';
import { exactRates, exactCostUsd, type RateResolution } from '../../src/utils/exactPricing';
import { openaiLongPromptMultiplier } from '../../src/utils/openai';
import { xaiLongPromptMultiplier } from '../../src/utils/costs';
import { calculateChatCost } from '../../src/utils/api';
import { claudeCost } from '../../src/utils/anthropic';
import { exactContractFor } from '../../src/data/exactModelContracts';
import { proves, finishEvidenceSuite } from '../support/evidence';

const R = (r: RateResolution | null) => { assert.ok(r && r.ok, r && !r.ok ? r.reason : 'no contract'); return (r as Extract<RateResolution, { ok: true }>).rates; };
const refused = (r: RateResolution | null, re: RegExp) => { assert.ok(r && !r.ok, 'must be refused'); assert.match((r as { reason: string }).reason, re); };
const near = (a: number, b: number) => assert.ok(Math.abs(a - b) < 1e-9, `${a} ≠ ${b}`);

proves({ claim: 'pricing.grok_4_7', id: 'v6666.e.grok_boundary', evidence: 'production-behavior', sourceRef: 'exactPricing.exactRates / costs.xaiLongPromptMultiplier / api.calculateChatCost' }, () => {
  const at = R(exactRates('xai', 'grok-4.7', 200_000));
  assert.deepEqual([at.input, at.cachedInput, at.output, at.tier], [2, 0.5, 6, 'standard'], 'exactly 200K input tokens is STANDARD');
  const over = R(exactRates('xai', 'grok-4.7', 200_001));
  assert.deepEqual([over.input, over.cachedInput, over.output, over.tier], [4, 1, 12, 'long-context'], '200,001 is long-context for the whole request');
  assert.deepEqual(xaiLongPromptMultiplier('grok-4.7', 200_000), { input: 1, output: 1 });
  assert.deepEqual(xaiLongPromptMultiplier('grok-4.7', 200_001), { input: 2, output: 2 }, 'long-context OUTPUT doubles too ($6 → $12)');
  assert.deepEqual(xaiLongPromptMultiplier('grok-4.6', 200_001), { input: 2, output: 1 }, 'models without an exact contract keep the family rule');
  // Settlement: 1M in (0 cached) + 1M out.
  near(calculateChatCost('grok-4.7', 200_000, 1_000_000), (200_000 * 2 + 1_000_000 * 6) / 1e6);
  near(calculateChatCost('grok-4.7', 300_000, 1_000_000, 100_000), (200_000 * 4 + 100_000 * 1 + 1_000_000 * 12) / 1e6);
  assert.equal(exactContractFor('xai', 'grok-4.7')!.outputLimit.kind, 'unlimited', 'no text output limit, represented explicitly');
  /* v6.8.8.12 s2B: xAI's Priority (2x, long context included); it was refused as unsupported. */
  const prio = R(exactRates('xai', 'grok-4.7', 1000, { fast: true })), prioLong = R(exactRates('xai', 'grok-4.7', 200_001, { fast: true }));
  assert.deepEqual([prio.input, prio.cachedInput, prio.output, prio.mode], [4, 1, 12, 'fast']);
  assert.deepEqual([prioLong.input, prioLong.cachedInput, prioLong.output], [8, 2, 24]);
  /* v6.8.8.5 session 4 Gate P: xAI's page (read 2026-12-04) publishes a 20% Batch discount on input and output (was "Batch is unknown"):
     priced 1.6 / 4.8, cached input not covered by the discount. Fast + Batch is still refused. */
  const grokBatch = R(exactRates('xai', 'grok-4.7', 1000, { batch: true }));
  near(grokBatch.input, 1.6); near(grokBatch.output, 4.8); assert.equal(grokBatch.mode, 'batch');
  refused(exactRates('xai', 'grok-4.7', 1000, { fast: true, batch: true }), /does not infer/);
});

proves({ claim: 'pricing.gpt_6', id: 'v6666.e.gpt6_boundary_modes', evidence: 'production-behavior', sourceRef: 'exactPricing.exactRates / openai.openaiLongPromptMultiplier' }, () => {
  const sol = R(exactRates('openai', 'gpt-6-sol', 272_000));
  assert.deepEqual([sol.input, sol.cachedInput, sol.cacheWrite, sol.output], [2, 0.2, 2.5, 10], '≤272K standard');
  const solL = R(exactRates('openai', 'gpt-6-sol', 272_001));
  assert.deepEqual([solL.input, solL.cachedInput, solL.cacheWrite, solL.output], [4, 0.4, 5, 15], '>272K long-context');
  const luna = R(exactRates('openai', 'gpt-6-luna', 272_000)), lunaL = R(exactRates('openai', 'gpt-6-luna', 272_001));
  assert.deepEqual([luna.input, luna.cachedInput, luna.cacheWrite, luna.output], [0.10, 0.01, 0.125, 0.50]);
  assert.deepEqual([lunaL.input, lunaL.cachedInput, lunaL.cacheWrite, lunaL.output], [0.20, 0.02, 0.25, 0.75]);
  assert.deepEqual(openaiLongPromptMultiplier('gpt-6-sol', 272_000), { input: 1, output: 1 });
  assert.deepEqual(openaiLongPromptMultiplier('gpt-6-sol', 272_001), { input: 2, output: 1.5 });
  const fast = R(exactRates('openai', 'gpt-6-sol', 1000, { fast: true })), fastL = R(exactRates('openai', 'gpt-6-sol', 272_001, { fast: true }));
  assert.deepEqual([fast.input, fast.output], [4, 20], 'Fast = 2× standard');
  assert.deepEqual([fastL.input, fastL.output], [8, 30], 'Fast = 2× the APPLICABLE (long-context) rate');
  const batch = R(exactRates('openai', 'gpt-6-sol', 1000, { batch: true }));
  assert.deepEqual([batch.input, batch.cachedInput, batch.cacheWrite, batch.output], [1, 0.1, 1.25, 5], 'Batch/Flex = 50%');
  refused(exactRates('openai', 'gpt-6-sol', 1000, { fast: true, batch: true }), /Fast Mode \+ Batch is not documented[\s\S]*does not infer/);
  const sonnetLike = exactRates('openai', 'gpt-6-astra', 1000);
  assert.equal(sonnetLike, null, 'no exact contract → no exact rate (family rules stay separate)');
});

proves({ claim: 'pricing.opus_5_5', id: 'v6666.e.opus_modes', evidence: 'production-behavior', sourceRef: 'exactPricing.exactRates + anthropic.claudeCost(speed)' }, () => {
  const std = R(exactRates('anthropic', 'claude-opus-5-5', 900_000));
  assert.deepEqual([std.input, std.output, std.cachedInput, std.cacheWrite, std.cacheWrite1h, std.tier], [4, 20, 0.2, 5, 8, 'standard'], 'no long-context tier is invented');
  const fast = R(exactRates('anthropic', 'claude-opus-5-5', 1000, { fast: true }));
  assert.deepEqual([fast.input, fast.output], [8, 40], 'Fast Mode $8 / $40');
  assert.deepEqual([fast.cachedInput, fast.cacheWrite, fast.cacheWrite1h], [0.4, 10, 16], 'prompt-cache modifiers STACK on the fast input rate');
  const batch = R(exactRates('anthropic', 'claude-opus-5-5', 1000, { batch: true }));
  assert.deepEqual([batch.input, batch.output, batch.cachedInput, batch.cacheWrite], [2, 10, undefined, undefined], 'Batch halves input/output; batch cache rates are not published, so Unknown');
  refused(exactRates('anthropic', 'claude-opus-5-5', 1000, { fast: true, batch: true }), /Fast Mode \+ Batch is unsupported/); // Gate P: Anthropic's fast-mode page says Fast Mode is not available with Batch (was not documented)
  near(claudeCost('claude-opus-5-5', 1_000_000, 1_000_000).cost, 24);
  near(claudeCost('claude-opus-5-5', 1_000_000, 1_000_000, { speed: 'fast' }).cost, 48);
  near(claudeCost('claude-opus-5-5', 1_000_000, 0, { cacheRead: 500_000, cacheCreation: 100_000, speed: 'fast' }).cost, (400_000 * 8 + 500_000 * 0.4 + 100_000 * 10) / 1e6);
  near(claudeCost('claude-sonnet-5', 1_000_000, 1_000_000, { speed: 'fast' }).cost, claudeCost('claude-sonnet-5', 1_000_000, 1_000_000).cost);
  near(exactCostUsd(std, { inputTokens: 100, outputTokens: 0 }), 100 * 4 / 1e6);
});

finishEvidenceSuite('v6.6.6.6 Gate E — exact frontier pricing boundaries and modes');
