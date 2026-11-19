// v6.8.7.5 Gate 10 item 3 — claude-sonnet-5 carries its exact published cache rates, so the pre-send estimate is never
// below what a first call that writes the cache settles at. Before: the estimate priced new cached input at 1x ($2/MTok)
// while settlement charged the 5-minute write at 1.25x ($2.50/MTok), up to 25% over on that part.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { canonicalTextRates } from '../../src/utils/exactPricing';
import { exactPriceRecord } from '../../src/utils/pricingRegistry';
import { boundedTextRequestUsd } from '../../src/utils/billingEnvelope';
import { claudeCost, CLAUDE_EXACT_CACHE_RATES } from '../../src/utils/anthropic';
import { anthropicBreakEven } from '../../src/utils/cacheWire';
import { proves, finishEvidenceSuite } from '../support/evidence';

proves({ claim: undefined as never, id: 'v6875.gate10.sonnet5_exact_cache_rates', evidence: 'production-behavior', sourceRef: 'anthropic.ts CLAUDE_EXACT_CACHE_RATES → pricingRegistry → canonicalTextRates → boundedTextRequestUsd' }, () => {
  const src = CLAUDE_EXACT_CACHE_RATES['claude-sonnet-5'];
  assert.equal(src.source, 'https://platform.claude.com/docs/en/about-claude/pricing');
  assert.match(src.asOf, /^\d{4}-\d{2}-\d{2}$/);
  const rec = exactPriceRecord('anthropic', 'claude-sonnet-5', 'text-tokens')!;
  assert.equal(rec.cacheWrite, 2.5); assert.equal(rec.cacheWrite1h, 4); assert.equal(rec.cachedInput, 0.2);
  assert.equal(rec.checkedAt, src.asOf, 'the record carries the date it was read');
  const r = canonicalTextRates('anthropic', 'claude-sonnet-5')!.rates as { input: number; cacheWrite?: number; cachedInput?: number };
  assert.equal(r.input, 2); assert.equal(r.cacheWrite, 2.5); assert.equal(r.cachedInput, 0.2);
  // The cache planner now reads the published rates directly (no settlement multiples needed).
  const be = anthropicBreakEven('claude-sonnet-5')!;
  assert.equal(be.cacheWritePerM, 2.5); assert.equal(be.cacheReadPerM, 0.2);

  // A first call whose whole input is written to the 5-minute cache settles within the estimate.
  const body = { model: 'claude-sonnet-5', max_tokens: 1000, system: 'S'.repeat(40_000), messages: [{ role: 'user', content: 'Go' }] };
  const estimate = boundedTextRequestUsd('anthropic', 'claude-sonnet-5', body)!;
  const inputBound = Math.round((estimate - 1000 * 10 / 1e6) / (4 / 1e6));
  const settled = claudeCost('claude-sonnet-5', inputBound, 1000, { cacheRead: 0, cacheCreation: inputBound }).cost;
  assert.ok(settled <= estimate + 1e-12, `first call settles ${settled} within its estimate ${estimate}`);
  // The old 1x estimate would have been below that settlement.
  const oldEstimate = (inputBound * 2 + 1000 * 10) / 1e6;
  assert.ok(settled > oldEstimate, 'before the fix the estimate was under the settled cost');
});

finishEvidenceSuite('v6875 Gate 10 claude-sonnet-5 cache rates');
