// v6.8.8.5 session 4, Gate P: prices. A Fast Mode, long-context or batch rate is its own mode, never the model's standard rate; a figure LocAI computed says so.
// Proves, $0 (no provider, no network, fixed dates):
//   P1 the price log: rateAsOf reads standard rows only (Opus 5.5 4/20, grok-4.7 output 6 and cached 0.5 after the mode rows); isStandardRow.
//   P2 the integration report: no price-restated-mismatch for Opus 5.5 or grok-4.7, and the grandfather file no longer lists them.
//   P3 exactRates: Opus 5.5 Fast on a big input is ok, Fast + Batch is refused; grok-4.7 Batch is 1.6 / 4.8 / cached 0.4 (session 5, X6: Ty's screenshot of docs.grok.com, batch toggle on, 2026-12-04).
//   P4 wording: spendTruthLabel, basisWords and jobsSummary say "derived from token counts".
//   P5 the price-change table shows each row's mode.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { act } from 'react';
import TestRenderer from 'react-test-renderer';
import { PRICE_CHANGES, rateAsOf, isStandardRow } from '../../src/data/priceChangeLog';
import { integrationReport } from '../../src/utils/modelIntegration';
import { INTEGRATION_GRANDFATHER } from '../../src/data/integrationGrandfather';
import { exactRates, exactCostUsd } from '../../src/utils/exactPricing';
import { spendTruthLabel, type SpendTruth } from '../../src/utils/hubSpendTruth';
import { basisWords, DERIVED_WORDS, derivedUsd } from '../../src/utils/costBasis';
import { BannerSlot } from '../../src/components/TipsSlot';
import { jobsSummary, HubGlobalLedger } from '../../src/components/HubGlobalLedger';
import { newJob } from '../../src/utils/hub';
import { proves, provesAsync, finishEvidenceSuite } from '../support/evidence';

const claim = undefined as never;
const NOW = Date.parse('2026-12-04T12:00:00Z');
const AT = '2026-10-15';
const rows = (m: string, f: string) => PRICE_CHANGES.filter(c => c.model === m && c.field === f);

proves({ claim, id: 'v6885.p1.rate_as_of_reads_standard_rows_only', evidence: 'production-behavior', sourceRef: 'priceChangeLog.rateAsOf, isStandardRow' }, () => {
  // Fixed `at` dates after the 2026-09-23 mode rows: no row is "later", so the current table rate is returned.
  assert.equal(rateAsOf('anthropic', 'claude-opus-5-5', 'input', 4, AT), 4);
  assert.equal(rateAsOf('anthropic', 'claude-opus-5-5', 'output', 20, AT), 20);
  assert.equal(rateAsOf('xai', 'grok-4.7', 'output', 6, AT), 6, 'not the long-context 12');
  assert.equal(rateAsOf('xai', 'grok-4.7', 'cached-input', 0.5, AT), 0.5, 'not the long-context 1');
  // Before the first standard row the rate was Unknown (null); a mode row's own `from` (6, null) is never substituted for it.
  assert.equal(rateAsOf('xai', 'grok-4.7', 'output', 6, '2026-09-01'), null, 'the first standard row (2026-09-23, from null) answers, not the long-context row (from 6)');
  assert.equal(rateAsOf('xai', 'grok-4.7', 'cached-input', 0.5, '2026-09-24'), 0.5, 'the long-context row (2026-09-23) does not answer for the standard cached rate');
  const modes = (m: string, f: string) => rows(m, f).filter(c => !isStandardRow(c));
  assert.deepEqual(modes('claude-opus-5-5', 'input').map(c => [c.mode, c.to]), [['fast', 8]]);
  assert.deepEqual(modes('claude-opus-5-5', 'output').map(c => [c.mode, c.to]), [['fast', 40]]);
  assert.deepEqual(modes('grok-4.7', 'output').map(c => [c.mode, c.to]), [['long-context', 12]]);
  assert.deepEqual(modes('grok-4.7', 'cached-input').map(c => [c.mode, c.to]), [['long-context', 1]]);
  assert.equal(PRICE_CHANGES.filter(c => !isStandardRow(c)).length, 4, 'exactly the four tagged rows');
  const base = { provider: 'p', model: 'm', field: 'input' as const, from: null, to: 1, changedOn: '2026-01-01', source: 's', table: 't' };
  assert.equal(isStandardRow(base), true, 'untagged');
  assert.equal(isStandardRow({ ...base, mode: 'standard' }), true);
  for (const mode of ['fast', 'long-context', 'batch'] as const) assert.equal(isStandardRow({ ...base, mode }), false, mode);
});

proves({ claim, id: 'v6885.p2.no_restated_mismatch_and_grandfather_shrunk', evidence: 'production-behavior', sourceRef: 'modelIntegration.integrationReport, integrationGrandfather' }, () => {
  for (const [provider, id, key] of [['anthropic', 'claude-opus-5-5', 'anthropic:claude-opus-5-5'], ['xai', 'grok-4.7', 'xai:grok-4.7']] as const) {
    const gaps = integrationReport(provider, id, NOW).gaps;
    assert.ok(!gaps.some(g => g.startsWith('price-restated-mismatch')), `${key}: ${gaps.join(', ')}`);
    assert.ok(!gaps.includes('no-price-log-row'), `${key} still has standard log rows`);
    const listed = INTEGRATION_GRANDFATHER[key] ?? [];
    assert.ok(!listed.some(g => g.startsWith('price-restated-mismatch')), `${key} grandfather: ${listed.join(', ')}`);
  }
});

proves({ claim, id: 'v6885.p3.exact_rates_modes', evidence: 'production-behavior', sourceRef: 'exactPricing.exactRates over the Opus 5.5 and grok-4.7 contracts' }, () => {
  const fastBig = exactRates('anthropic', 'claude-opus-5-5', 500_000, { fast: true });
  assert.ok(fastBig?.ok, 'Fast on a 500K input is priced (no long-context tier; fastLongContext supported)');
  if (fastBig?.ok) { assert.equal(fastBig.rates.mode, 'fast'); assert.equal(fastBig.rates.input, 8); assert.equal(fastBig.rates.output, 40); }
  assert.equal(fastBig?.contract.pricing.combinations.fastLongContext, 'supported');
  const fb = exactRates('anthropic', 'claude-opus-5-5', 1000, { fast: true, batch: true });
  assert.equal(fb?.ok, false, 'Fast + Batch is refused');
  if (fb && !fb.ok) assert.match(fb.reason, /unsupported/);
  const std = exactRates('anthropic', 'claude-opus-5-5', 1000);
  assert.ok(std?.ok && std.rates.input === 4 && std.rates.output === 20);
  const b = exactRates('xai', 'grok-4.7', 1000, { batch: true });
  assert.ok(b?.ok, 'Batch is priced');
  if (b?.ok) {
    assert.equal(b.rates.mode, 'batch');
    assert.ok(Math.abs(b.rates.input - 1.6) < 1e-9, `input ${b.rates.input}`);
    assert.ok(Math.abs(b.rates.output - 4.8) < 1e-9, `output ${b.rates.output}`);
    // Session 5 (X6): Ty's screenshot of docs.grok.com/docs/models/grok-4.7 with "Show batch API pricing" on (2026-12-04) shows batch cached input at $0.40 per 1M.
    assert.ok(b.rates.cachedInput !== undefined && Math.abs(b.rates.cachedInput - 0.4) < 1e-9, `the batch rate covers cached input at 0.4, was ${b.rates.cachedInput}`);
    const cachedCost = exactCostUsd(b.rates, { inputTokens: 1_000_000, cachedInputTokens: 1_000_000, outputTokens: 0 });
    assert.ok(Math.abs(cachedCost - 0.4) < 1e-9, `a million cached tokens in a batch cost $0.40, was $${cachedCost}`);
  }
  assert.deepEqual(b?.contract.pricing.batch, { status: 'priced', multiplier: 0.8, appliesTo: ['input', 'output', 'cachedInput'] });
  assert.equal(b?.contract.verifiedOn, '2026-12-04');
  assert.ok(!(b?.contract.unknowns ?? []).some(u => /Batch rate/.test(u)), 'the "Batch rate (not published)" unknown is gone');
  const std2 = exactRates('xai', 'grok-4.7', 1000);
  assert.ok(std2?.ok && std2.rates.cachedInput === 0.5 && std2.rates.input === 2 && std2.rates.output === 6, 'standard cached input stays 0.5');
});

const truth = (kind: SpendTruth['kind'], extra: Partial<SpendTruth> = {}): SpendTruth => ({ knownUsd: 1.5, unresolved: false, kind, receipts: 1, ...extra });
proves({ claim, id: 'v6885.p4.derived_wording', evidence: 'production-behavior', sourceRef: 'costBasis, hubSpendTruth.spendTruthLabel, HubGlobalLedger.jobsSummary' }, () => {
  const d = spendTruthLabel(truth('derived'));
  assert.ok(d.includes('derived from token counts'), d);
  assert.ok(!d.includes('settled · derived'), d);
  assert.ok(spendTruthLabel(truth('provider-actual')).includes('actual'));
  assert.ok(!spendTruthLabel(truth('provider-actual')).includes(DERIVED_WORDS));
  assert.ok(spendTruthLabel(truth('derived', { unresolved: true })).startsWith('≥'), 'an unresolved total keeps its own wording');
  assert.equal(derivedUsd('$0.01'), '$0.01 · derived from token counts');
  assert.equal(basisWords(['derived', 'derived']), DERIVED_WORDS);
  assert.equal(basisWords(['provider-actual', 'provider-actual']), 'actual (provider-reported)');
  assert.equal(basisWords(['provider-actual', 'derived']), `partly actual, partly ${DERIVED_WORDS}`);
  const job = (usd: number, evidence: { receipts: number; actual: number; derived: number }) => {
    const j = newJob('Basis', '', 'x', { output: 'job' } as never);
    j.totalUsd = usd; j.spendEvidence = { job: { receipts: evidence.receipts, unresolved: 0, actual: evidence.actual, derived: evidence.derived }, tasks: {}, roles: {} } as never;
    return j;
  };
  const derived = job(0.5, { receipts: 2, actual: 0, derived: 2 }), actual = job(0.5, { receipts: 2, actual: 2, derived: 0 });
  assert.match(jobsSummary([derived]), /^1 job, \$0\.50 · derived from token counts$/);
  assert.match(jobsSummary([actual]), /actual \(provider-reported\)/);
  assert.match(jobsSummary([derived, actual]), /partly actual, partly derived from token counts/);
  assert.ok(!/derived|actual/.test(jobsSummary([job(0, { receipts: 0, actual: 0, derived: 0 })])), 'no spend, no basis');
});

type N = TestRenderer.ReactTestInstance;
const textOf = (n: N | string): string => typeof n === 'string' ? n : n.children.map(textOf).join('');
const settle = () => act(async () => { await new Promise(res => setTimeout(res, 30)); });
await provesAsync({ claim, id: 'v6885.p5.price_change_table_shows_mode', evidence: 'production-mount', sourceRef: 'HubLedgerEvidence.PublishedPricingView price-change table' }, async () => {
  globalThis.fetch = async () => { throw new Error('no network'); };
  let r!: TestRenderer.ReactTestRenderer;
  await act(async () => { r = TestRenderer.create(<><BannerSlot /><HubGlobalLedger /></>); }); await settle();
  try {
    await act(async () => { r.root.findAll(n => n.type === 'button' && n.props.role === 'tab' && textOf(n) === 'Published Pricing')[0].props.onClick(); }); await settle();
    const cells = r.root.findAll(n => typeof n.type === 'string' && n.props['data-price-mode'] !== undefined);
    assert.equal(cells.length, PRICE_CHANGES.length, 'one mode cell per logged change');
    const rowOf = (c: N) => { let p: N | null = c.parent; while (p && p.type !== 'tr') p = p.parent; return textOf(p!); };
    const fast = cells.filter(c => c.props['data-price-mode'] === 'fast');
    assert.equal(fast.length, 2); for (const c of fast) { assert.equal(textOf(c), 'Fast Mode'); assert.match(rowOf(c), /claude-opus-5-5/); }
    const lc = cells.filter(c => c.props['data-price-mode'] === 'long-context');
    assert.equal(lc.length, 2); for (const c of lc) { assert.equal(textOf(c), 'long context'); assert.match(rowOf(c), /grok-4\.7/); }
    const std = cells.filter(c => c.props['data-price-mode'] === 'standard');
    assert.equal(std.length, PRICE_CHANGES.length - 4); assert.ok(std.every(c => textOf(c) === 'standard'));
  } finally { await act(async () => r.unmount()); }
});

finishEvidenceSuite();
