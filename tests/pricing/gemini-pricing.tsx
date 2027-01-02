// v6.6.6.6 Gate F — Gemini published pricing through the ONE resolver.
// Plan inputs frozen 2026-09-23. Covers: single authority, exact Dec-31/Jan-1
// boundary, every published rate, alias honesty, audio settlement, creative
// billing units, and coverage kept separate from source freshness.
import '../support/setup';
import { BannerSlot } from '../../src/components/TipsSlot';
import { strict as assert } from 'node:assert';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { act } from 'react';
import TestRenderer from 'react-test-renderer';
import * as geminiData from '../../src/data/geminiPricing';
import { exactGeminiTextRates, exactTextPrice, exactCreativePrice, todayIso, geminiLiveTerms } from '../../src/utils/exactPricing';
import { priceFor } from '../../src/utils/pricing';
import { pricingCoverage } from '../../src/utils/pricingProvenance';
import { requestPricingSnapshot, estimateNormalizedUsage } from '../../src/utils/requestUsage';
import { FALLBACK_IMAGE } from '../../src/utils/gemini';
import { HubGlobalLedger } from '../../src/components/HubGlobalLedger';
import { proves, provesAsync, provesStatic, finishEvidenceSuite } from '../support/evidence';
import { PRICE_SOURCES } from '../../src/utils/pricingProvenance';
import { GEMINI_PRICING_VERIFIED } from '../../src/data/geminiPricing';

globalThis.fetch = async () => { throw new Error('no network'); };
const g = (m: string, d: string, t = 0) => { const r = exactGeminiTextRates(m, d, t); assert.ok(r, `${m} on ${d}`); return r!; };
const flat = (r: ReturnType<typeof g>) => [r.input, r.output, r.cache, r.storagePerMTokHour];

proves({ claim: 'pricing.single_authority', id: 'v6666.f.data_not_authority', evidence: 'production-behavior', sourceRef: 'data/geminiPricing.ts (data) → utils/exactPricing.ts (resolver) → pricing.priceFor' }, () => {
  for (const [k, v] of Object.entries(geminiData)) assert.notEqual(typeof v, 'function', `data/geminiPricing.ts exports only data (found function ${k})`);
  for (const tier of ['free', 'paid'] as const) {
    assert.deepEqual(geminiLiveTerms(tier), {privacy: tier === 'free' ? geminiData.GEMINI_LIVE_PRICING.freePrivacy : geminiData.GEMINI_LIVE_PRICING.paidPrivacy, source: geminiData.GEMINI_LIVE_PRICING.source, asOf: geminiData.GEMINI_LIVE_PRICING.asOf}, 'Live disclosure metadata preserves the published tier terms through the resolver');
  }
  for (const m of ['gemini-3.8-flash', 'gemini-3.1-pro-preview', 'gemini-3.1-flash-lite']) {
    const t = exactTextPrice('gemini', m)!;
    assert.deepEqual(priceFor('gemini', m).rate, [t.input, t.output], `${m}: priceFor answers from the resolver`);
    assert.equal(priceFor('gemini', m).how, 'exact');
  }
});

proves({ claim: 'pricing.gemini_intro_boundary', id: 'v6666.f.dec31_jan1', evidence: 'production-behavior', sourceRef: 'exactPricing.exactGeminiTextRates / exactTextPrice / todayIso' }, () => {
  for (const m of ['gemini-3.8-flash', 'gemini-3.7-flash', 'gemini-3.6-flash']) {
    assert.deepEqual(flat(g(m, '2026-12-31')), [0.75, 3.75, 0.075, 0.50], `${m}: Dec 31 2026 is still introductory`);
    assert.deepEqual(flat(g(m, '2027-01-01')), [1.50, 7.50, 0.15, 1.00], `${m}: Jan 1 2027 is the standard rate`);
    assert.equal(g(m, '2026-12-31').period, 'through 2026-12-31');
    assert.deepEqual([exactTextPrice('gemini', m, { date: '2026-12-31' })!.input, exactTextPrice('gemini', m, { date: '2027-01-01' })!.input], [0.75, 1.50]);
  }
  // The date is UTC: the last second of Dec 31 and the first second of Jan 1.
  assert.equal(todayIso(Date.UTC(2026, 11, 31, 23, 59, 59)), '2026-12-31');
  assert.equal(todayIso(Date.UTC(2027, 0, 1, 0, 0, 0)), '2027-01-01');
  assert.match(exactTextPrice('gemini', 'gemini-3.8-flash', { date: '2026-09-23' })!.note!, /\$1\.5\/\$7\.5 from 2027-01-01/, 'the coming rate is disclosed');
  assert.equal(exactTextPrice('gemini', 'gemini-3.8-flash', { date: '2027-01-01' })!.note, undefined, 'no stale "introductory" note after the switch');
});

proves({ claim: 'pricing.gemini_published', id: 'v6666.f.all_rates', evidence: 'production-behavior', sourceRef: 'exactPricing.exactGeminiTextRates ← data/geminiPricing.ts' }, () => {
  const d = '2026-09-23';
  assert.deepEqual(flat(g('gemini-3.5-flash', d)), [1.50, 9.00, 0.15, 1.00]);
  const fl35 = g('gemini-3.5-flash-lite', d); assert.deepEqual([...flat(fl35), fl35.audioInput], [0.30, 2.50, 0.03, 1.00, 0.30]);
  const fl31 = g('gemini-3.1-flash-lite', d); assert.deepEqual([...flat(fl31), fl31.audioInput, fl31.cacheAudio], [0.25, 1.50, 0.025, 1.00, 0.50, 0.05], '3.1 Flash-Lite audio is split out');
  assert.deepEqual([...flat(g('gemini-3.1-pro-preview', d, 200_000)), g('gemini-3.1-pro-preview', d, 200_000).tier], [2, 12, 0.2, 4.5, 'standard'], '≤200K standard');
  const pro = g('gemini-3.1-pro-preview', d, 200_001); assert.deepEqual([pro.input, pro.output, pro.cache, pro.tier], [4, 18, 0.4, 'long-context'], '>200K long-context');
  assert.equal(geminiData.GEMINI_TEXT_PRICING.find(p => p.model === 'gemini-3.8-flash')!.grounding!.per1kQueriesUsd, 14);
});

proves({ claim: 'pricing.gemini_alias', id: 'v6666.f.alias_unresolved', evidence: 'production-behavior', sourceRef: 'pricing.priceFor gemini alias branch' }, () => {
  const p = priceFor('gemini', 'gemini-flash-latest');
  assert.equal(p.rate, null, 'an alias is never priced as a family');
  assert.match(p.note!, /alias/i);
  assert.equal(exactTextPrice('gemini', 'gemini-flash-latest'), null);
});

proves({ claim: 'pricing.gemini_audio', id: 'v6666.f.audio_settles_from_tokens', evidence: 'production-behavior', sourceRef: 'requestUsage.requestPricingSnapshot / estimateNormalizedUsage ← exactTextPrice' }, () => {
  const snap = requestPricingSnapshot({ provider: 'gemini', model: 'gemini-3.1-flash-lite', textRate: priceFor('gemini', 'gemini-3.1-flash-lite').rate });
  assert.equal(snap.audioInputPerMTok, 0.50, 'the published audio token rate is in the snapshot');
  assert.equal(snap.audioInputTokensPerSecond, undefined, 'no seconds→tokens conversion is generalized to this model');
  assert.equal(estimateNormalizedUsage({ textInputTokens: 0, textOutputTokens: 0, audioInputSeconds: 60 }, snap).usd, null, 'PREFLIGHT from seconds alone stays Unknown');
  const settled = estimateNormalizedUsage({ textInputTokens: 0, textOutputTokens: 0, audioInputTokens: 1_000_000 }, snap, 'derived').usd!;
  assert.ok(Math.abs(settled - 0.50) < 1e-9, 'reported audio tokens settle at the published rate');
  /* The snapshot prices at the day it is taken, and 3.7 Flash's rate changes on 2027-01-01: both days are this check's own. */
  const realNow = Date.now;
  try {
    for (const [at, rate] of [[Date.UTC(2026, 8, 23), [0.75, 3.75]], [Date.UTC(2027, 0, 1), [1.50, 7.50]]] as const) {
      Date.now = () => at;
      assert.equal(requestPricingSnapshot({ provider: 'gemini', model: 'gemini-3.7-flash', textRate: [...rate] }).audioInputPerMTok, rate[0], '3.7 Flash audio uses its published input rate');
    }
  } finally { Date.now = realNow; }
});

proves({ claim: 'pricing.creative_units', id: 'v6666.f.billing_units', evidence: 'production-behavior', sourceRef: 'exactPricing.exactCreativePrice' }, () => {
  const nb2 = exactCreativePrice('gemini', 'gemini-3.1-flash-image');
  assert.equal(nb2.unit, 'per image');
  assert.deepEqual(nb2.points, [{ label: '0.5K', usd: 0.045 }, { label: '1K', usd: 0.067 }, { label: '2K', usd: 0.101 }, { label: '4K', usd: 0.151 }]);
  assert.deepEqual(exactCreativePrice('gemini', 'gemini-3-pro-image').points.map(p => p.usd), [0.134, 0.134, 0.24]);
  const lite = exactCreativePrice('gemini', 'gemini-3.1-flash-lite-image'); assert.match(lite.note!, /batch 1K \$0\.0168/);
  const legacy = exactCreativePrice('gemini', 'gemini-2.5-flash-image');
  assert.equal(legacy.lifecycle, 'deprecated'); assert.match(legacy.note!, /2026-10-02/);
  const veo = exactCreativePrice('gemini', 'veo-3.1-generate-preview'), fast = exactCreativePrice('gemini', 'veo-3.1-fast-generate-preview'), vlite = exactCreativePrice('gemini', 'veo-3.1-lite-generate-preview');
  for (const v of [veo, fast, vlite]) assert.equal(v.unit, 'per second of video', 'video is billed per second, never per token');
  assert.deepEqual(veo.points.map(p => p.usd), [0.40, 0.40, 0.60]);
  assert.deepEqual(fast.points.map(p => p.usd), [0.10, 0.12, 0.30]);
  assert.deepEqual(vlite.points.map(p => p.usd), [0.05, 0.08]); assert.deepEqual(vlite.unsupported, ['4K'], 'Lite 4K is unsupported, not $0');
  // The Generate space's per-image prices agree with the published 1K rate.
  for (const m of FALLBACK_IMAGE) {
    const c = exactCreativePrice('gemini', m.id);
    const oneK = c.points.find(p => p.label === '1K' || p.label === 'any');
    assert.equal(m.pricePerImage, oneK?.usd, `${m.id}: Generate price = published`);
  }
  assert.equal(exactCreativePrice('xai', 'grok-imagine').status, 'unknown', 'anything not held stays Unknown');
});

proves({ claim: 'pricing.coverage_vs_freshness', id: 'v6666.f.coverage_separate', evidence: 'production-behavior', sourceRef: 'pricingProvenance.pricingCoverage' }, () => {
  const freshButThin = pricingCoverage([{ model: 'a', status: 'exact' }, { model: 'b', status: 'unknown' }, { model: 'c', status: 'unknown' }], 'X', true);
  assert.match(freshButThin.summary, /source verified/); assert.match(freshButThin.summary, /1 current model contract priced · 2 unpriced/, 'a fresh page does not imply coverage');
  const staleButFull = pricingCoverage([{ model: 'a', status: 'exact' }, { model: 'b', status: 'exact' }], 'X', false);
  assert.match(staleButFull.summary, /not re-verified · 2 current model contracts priced$/, 'full coverage does not imply a fresh check');
  const mixed = pricingCoverage([{ model: 'a', status: 'exact' }, { model: 'gemini-flash-latest', status: 'unknown', note: 'Rolling alias: …' }, { model: 'i', status: 'exact', lifecycle: 'deprecated' }], 'Google', true);
  assert.equal(mixed.summary, 'Google pricing source verified · 1 current model contract priced · 1 alias unresolved · 1 deprecated');
});

await provesAsync({ claim: 'pricing.coverage_vs_freshness', id: 'v6666.f.ledger_mount', evidence: 'production-mount', sourceRef: 'HubLedgerEvidence.PublishedPricingView coverage + units' }, async () => {
  type N = TestRenderer.ReactTestInstance;
  const textOf = (n: N | string): string => typeof n === 'string' ? n : n.children.map(textOf).join('');
  let r!: TestRenderer.ReactTestRenderer;
  await act(async () => { r = TestRenderer.create(<><BannerSlot /><HubGlobalLedger /></>); });
  await act(async () => { r.root.findAll(n => n.type === 'button' && n.props.role === 'tab' && textOf(n) === 'Published Pricing')[0].props.onClick(); });
  const cov = r.root.findAll(n => !!n.props && n.props['data-price-coverage'] === 'gemini')[0];
  assert.ok(cov, 'the Google card shows a coverage line');
  assert.match(textOf(cov), /^\d+ current model contracts? priced/, 'coverage row: counts only');
  const fresh0 = r.root.findAll(n => !!n.props && n.props['data-price-source'] === 'gemini:text-tokens')[0];
  assert.ok(!/verified/.test(textOf(cov)) && /fresh|aging|stale|unverified/i.test(textOf(fresh0.findAll(n => typeof n.props.className === 'string' && n.props.className.startsWith('pp-fresh'))[0])), 'freshness is stated once, in its own chip — not repeated in coverage');
  const fresh = r.root.findAll(n => !!n.props && n.props['data-price-source'] === 'gemini:text-tokens')[0];
  assert.ok(fresh.props['data-freshness'], 'freshness is a separate attribute from coverage');
  const row = r.root.findAll(n => !!n.props && n.props['data-price-row'] === 'gemini:gemini-3.8-flash')[0];
  assert.ok(row && row.props['data-price-status'] === 'exact', 'Gemini 3.8 Flash is exact, not "derived"');
  const img = r.root.findAll(n => !!n.props && n.props['data-unit-row'] === 'gemini:gemini-3.1-flash-image')[0];
  assert.equal(img.props['data-unit-status'], 'exact'); assert.match(textOf(img), /per image[\s\S]*1K \$0\.067/);
  const vid = r.root.findAll(n => !!n.props && n.props['data-unit-row'] === 'gemini:veo-3.1-lite-generate-preview')[0];
  if (vid) { assert.match(textOf(vid), /per second of video/); assert.match(textOf(vid), /4K unsupported/); }
  r.unmount();
});

await provesAsync({ claim: 'pricing.sources_hierarchy', id: 'v6666.g4.sources_hierarchy', evidence: 'production-mount', sourceRef: 'HubLedgerEvidence Sources & Freshness card (G4)' }, async () => {
  type N2 = TestRenderer.ReactTestInstance;
  const textOf2 = (n: N2 | string): string => typeof n === 'string' ? n : n.children.map(textOf2).join('');
  let r!: TestRenderer.ReactTestRenderer;
  await act(async () => { r = TestRenderer.create(<><BannerSlot /><HubGlobalLedger /></>); });
  await act(async () => { r.root.findAll(n => n.type === 'button' && n.props.role === 'tab' && textOf2(n) === 'Published Pricing')[0].props.onClick(); });
  const cards = r.root.findAll(n => typeof n.type === 'string' && n.props['data-price-source'] !== undefined);
  assert.ok(cards.length >= 3);
  for (const c of cards) {
    const labels = c.findAll(n => n.type === 'dt').map(textOf2);
    assert.deepEqual(labels.slice(0, 2), ['Source', 'Checked'], 'labelled facts, in one order');
    const btn = c.findAll(n => n.type === 'button' && n.props['data-recheck-open'] !== undefined);
    assert.equal(btn.length, 1, 'exactly one action per card');
    const fresh = c.props['data-freshness'] === 'fresh';
    assert.equal(btn[0].props['data-emphasis'], fresh ? 'quiet' : 'needed');
    assert.equal(/btn-primary/.test(btn[0].props.className), !fresh, fresh ? 'a fresh source never shows a primary button' : 'a source needing a re-check is the primary action');
    assert.equal(c.findAll(n => n.type === 'a' && n.props['data-source-link'] !== undefined).length, 1, 'the official page is a fact (link), not a competing button');
  }
  const primaries = cards.filter(c => c.findAll(n => n.type === 'button' && /btn-primary/.test(String(n.props.className))).length).length;
  assert.equal(primaries, cards.filter(c => c.props['data-freshness'] !== 'fresh').length, 'primaries appear only where attention is needed');
  r.unmount();
});

/* Honest static check, run LAST so its source reads cannot taint behavioural
   claims above: only the resolver imports the Gemini data table. */
provesStatic({ claim: 'pricing.single_authority_static', id: 'v6666.f.only_resolver_imports_table', sourceRef: 'src/**/*.ts import graph' }, () => {
  const walk = (d: string): string[] => readdirSync(d).flatMap(f => statSync(`${d}/${f}`).isDirectory() ? walk(`${d}/${f}`) : [`${d}/${f}`]);
  const readers = walk('src').filter(f => /\.tsx?$/.test(f) && /from '(?:\.\.?\/)+(?:data\/)?geminiPricing'/.test(readFileSync(f, 'utf8')));
  /* v6.6.6.8 PP-02 — the canonical authority is registry (normalization) + resolver; no consumer reads the table. */
  assert.deepEqual(readers.sort(), ['src/utils/exactPricing.ts', 'src/utils/pricingRegistry.ts'], 'only the canonical registry + resolver import the Gemini table');
});

// Corrective reissue: the source card follows the frozen exact rate input.
provesStatic({ claim: 'pricing.provenance_freshness', id: 'v6666.reissue.gemini_source', evidence: 'source-static', sourceRef: 'pricingProvenance.PRICE_SOURCES date matches frozen geminiPricing.GEMINI_PRICING_VERIFIED' }, () => {
  const source = PRICE_SOURCES.find(x => x.provider === 'gemini' && x.unit === 'text-tokens')!;
  assert.equal(source.asOf, GEMINI_PRICING_VERIFIED);
  assert.match(source.table, /geminiPricing\.ts.*exactPricing\.ts/);
  assert.match(source.notes ?? '', /Exact model IDs and date-aware/);
  assert.doesNotMatch(source.notes ?? '', /[Pp]riced by family|not pinned id/);
});

finishEvidenceSuite('v6.6.6.6 Gate F — Gemini published pricing through the canonical resolver');
