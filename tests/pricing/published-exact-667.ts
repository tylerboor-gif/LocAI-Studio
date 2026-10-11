import '../support/setup';
import { strict as assert } from 'node:assert';
import { publishedTextPrices } from '../../src/utils/pricingProvenance';
import { exactTextPrice } from '../../src/utils/exactPricing';
import { proves, finishEvidenceSuite } from '../support/evidence';

proves({ claim: 'pricing.canonical_rows', id: 'v6667.led.canonical_price', evidence: 'production-behavior', sourceRef: 'pricingProvenance.publishedTextPrices → exactPricing.exactTextPrice' }, () => {
  const models = [{ provider: 'anthropic' as const, model: 'claude-opus-5-5' }, { provider: 'gpt' as const, model: 'gpt-6-sol' }, { provider: 'gemini' as const, model: 'gemini-3.6-flash' }];
  for (const when of [Date.UTC(2026, 11, 31), Date.UTC(2027, 0, 1)]) {
    const rows = publishedTextPrices(models, when);
    for (const row of rows) {
      const exact = exactTextPrice(row.provider, row.model, { date: new Date(when).toISOString().slice(0, 10) });
      assert.ok(exact);
      assert.equal(row.status, 'exact');
      assert.equal(row.inputPerM, exact.input);
      assert.equal(row.outputPerM, exact.output);
      assert.equal(row.cachedInputPerM, exact.cachedInput);
    }
  }
});

proves({ claim: 'pricing.canonical_rows', id: 'v6667.reissue.no_family_as_published', evidence: 'production-behavior', sourceRef: 'pricingProvenance.publishedTextPrices exact-id gate' }, () => {
  const [known, suffix, unknown] = publishedTextPrices([
    { provider: 'gpt', model: 'gpt-5.3-codex' },
    { provider: 'gpt', model: 'gpt-5.3-codex-future-unverified' },
    { provider: 'gemini', model: 'gemini-unknown-flash' },
  ]);
  assert.equal(known.status, 'exact', 'published exact-id tables remain usable');
  for (const row of [suffix, unknown]) {
    assert.equal(row.status, 'unknown');
    assert.equal(row.inputPerM, undefined);
    assert.equal(row.cachedInputPerM, undefined);
    assert.match(row.note ?? '', /published exact rate|not in|no published|not currently stored/i);
  }
});

finishEvidenceSuite('v6.6.6.7 published canonical exact pricing');
