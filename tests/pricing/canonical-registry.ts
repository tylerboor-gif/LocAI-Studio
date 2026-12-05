import {qualificationArtifactPath} from '../support/qualificationArtifactPath';
// v6.6.6.8 PP-01/02/03 — one canonical exact-pricing registry, consumed by
// every surface; no known exact rate reads Unknown; family ≠ exact; coverage
// counts equal resolvable rows; a deterministic missing-price report.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { writeFileSync } from 'node:fs';
import { exactPriceRecords, exactPriceRecord, missingPriceReport,ingestProviderApiPricing,providerApiPrice } from '../../src/utils/pricingRegistry';
import { exactTextPrice, exactCreativePrice } from '../../src/utils/exactPricing';
import { kimiBatchPrice, kimiToolCharge } from '../../src/utils/kimi';
import { estimateImageCost, estimateVideoCost } from '../../src/utils/pricingRegistry';
import { OPENAI_CODE_FALLBACK } from '../../src/utils/openai';
import { seedFor as lifecycleSeed } from '../../src/data/modelLifecycleRegistry';
const lifecycleOf = (p: string, m: string) => lifecycleSeed(p as never, m);
import { publishedTextPrices, pricingCoverage } from '../../src/utils/pricingProvenance';
import { rateOrNull } from '../../src/utils/pricing';
import { estimateCost } from '../../src/utils/costs';
import { profileFor } from '../../src/utils/modelProfile';
import { modelRoster } from '../../src/utils/hubRoster';
import { proves, finishEvidenceSuite } from '../support/evidence';

import {saveAlibabaProfile} from '../../src/utils/providerConnections';
import {setAlibabaPricingScope} from '../../src/data/alibabaContracts';
saveAlibabaProfile({profileId:'price-fixture',label:'Frozen Tokyo',region:'ap-northeast-1',workspaceId:'llm-price-fixture',active:true});setAlibabaPricingScope('ap-northeast-1');

const pk = (p: string) => (p === 'openai' ? 'gpt' : p) as never;
const near = (a: number | undefined, b: number | undefined, what: string) => assert.ok(a !== undefined && b !== undefined && Math.abs(a - b) < 1e-9, `${what}: ${a} ≠ ${b}`);

proves({ claim: 'pricing.canonical_registry', id: 'v6668.pp.representative_rates', evidence: 'production-behavior', sourceRef: 'pricingRegistry ← openai/costs/geminiPricing/modelProfile source tables' }, () => {
  const audio = exactCreativePrice('openai', 'gpt-audio-1.5');
  assert.equal(audio.status, 'exact'); assert.equal(audio.unit, 'audio tokens');
  assert.deepEqual(audio.points.map(p => p.usd), [32, 64], 'OpenAI audio exact rate resolves canonically');
  const img = exactCreativePrice('xai', 'grok-imagine-image-2.0');
  assert.equal(img.unit, 'per image'); assert.deepEqual(img.points.map(p => `${p.label}=${p.usd}`), ['1K low=0.04', '1K medium=0.06', '2K low=0.06', '2K medium=0.08'], 'xAI Imagine image');
  const vid = exactCreativePrice('xai', 'grok-imagine-video-1.5');
  assert.equal(vid.unit, 'per second of video'); assert.deepEqual(vid.points.map(p => p.usd), [0.08, 0.14, 0.25], 'xAI Imagine video per second');
  const gi = exactCreativePrice('openai', 'gpt-image-2');
  assert.equal(gi.unit, 'image tokens'); assert.deepEqual(gi.points.map(p => p.usd), [2.5, 4, 15], 'OpenAI image token rates keep their native unit');
  const g = exactTextPrice('gemini', 'gemini-3.8-flash', { date: '2026-09-24' })!;
  assert.deepEqual([g.input, g.output], [0.75, 3.75], 'Gemini exact text');
  const q = exactTextPrice('alibaba', 'qwen3.8-flash', {date:'2026-10-05'})!;
  assert.deepEqual([q.input, q.output, q.source], [0.113, 0.382, 'registry'], 'Frozen exact Tokyo row, without sibling/family inheritance');
  setAlibabaPricingScope('ap-southeast-1');assert.equal(exactTextPrice('alibaba','qwen3.8-flash',{date:'2026-10-05'}),null);setAlibabaPricingScope('ap-northeast-1');
  assert.equal(exactTextPrice('alibaba','qwen3.8-flash',{date:'2026-10-03'}),null);
});

proves({ claim: 'pricing.canonical_registry', id: 'v6668.pp.no_known_rate_unknown', evidence: 'production-behavior', sourceRef: 'pricingProvenance.publishedTextPrices / exactCreativePrice ← registry' }, () => {
  const recs = exactPriceRecords();
  assert.ok(recs.length >= 60, `registry covers every stored table (${recs.length} records)`);
  const text = recs.filter(r => r.unit === 'text-tokens' && r.status !== 'retired' && !r.region && !r.accountScope);
  const models = text.map(r => ({ provider: pk(r.provider), model: r.model }));
  // The registry now includes Argon's first-party rates, verified 2026-10-15.
  // Keep the historical pre-evidence date honest, then qualify current exact coverage at the evidence date.
  const argon = { provider: 'gemini' as const, model: 'gemini-4-argon' };
  assert.equal(publishedTextPrices([argon], Date.UTC(2026, 9, 14))[0].status, 'unknown', 'Argon remains Unknown before its evidence date');
  assert.equal(publishedTextPrices([argon], Date.UTC(2026, 9, 15))[0].status, 'exact', 'Argon resolves from its verified first-party rates on the evidence date');
  // Carbon and Hydrogen carry first-party rates verified 2026-11-12: Unknown the day before, exact from that date
  // (Carbon through both of its effective-dated periods).
  const newer = ['gemini-4-carbon', 'gemini-4-hydrogen'];
  for (const model of newer) {
    assert.equal(publishedTextPrices([{ provider: 'gemini', model }], Date.UTC(2026, 10, 11))[0].status, 'unknown', `${model} remains Unknown before its evidence date`);
    for (const at of [Date.UTC(2026, 10, 12), Date.UTC(2026, 11, 1)]) assert.equal(publishedTextPrices([{ provider: 'gemini', model }], at)[0].status, 'exact', `${model} resolves from its verified first-party rates`);
  }
  // Gate N: Neon's price (Vercel, $3 / $15) is dated 2026-12-02: Unknown the day before, exact from that date, and not checked at the 2026-10-15 date below.
  const neon = { provider: 'gemini' as const, model: 'gemini-4-neon' };
  assert.equal(publishedTextPrices([neon], Date.UTC(2026, 11, 1))[0].status, 'unknown', 'Neon remains Unknown before its evidence date');
  assert.equal(publishedTextPrices([neon], Date.UTC(2026, 11, 2))[0].status, 'exact', 'Neon resolves from its record on the evidence date');
  for (const row of publishedTextPrices(models.filter(m => m.provider !== 'gemini' || (m.model !== argon.model && m.model !== neon.model && !newer.includes(m.model))), Date.UTC(2026, 9, 15))) {
    assert.equal(row.status, 'exact', `${row.provider}:${row.model} is stored exactly and must not read Unknown`);
  }
  for (const r of recs.filter(x => x.unit !== 'text-tokens')) assert.equal(exactCreativePrice(r.provider, r.model).status, 'exact', `${r.provider}:${r.model} (${r.unit})`);
});

proves({ claim: 'pricing.canonical_registry', id: 'v6668.pp.family_never_exact', evidence: 'production-behavior', sourceRef: 'pricingRegistry exact ids only; publishedTextPrices' }, () => {
  /* reissue — Highspeed now has its own verified row; the family rule is proven with a genuinely unregistered id. */
  const [hs] = publishedTextPrices([{ provider: 'kimi', model: 'kimi-k2.7-code-preview' }]);
  assert.equal(hs.status, 'unknown', 'a prefix match to kimi-k2.7-code is not another id\'s published rate');
  assert.equal(hs.note, 'Unknown · exact official rate not currently stored in LocAI.');
  assert.equal(rateOrNull('kimi', 'kimi-k2.7-code-preview'), null, 'unregistered IDs cannot inherit a prefix estimate');
  assert.equal(exactPriceRecord('kimi', 'kimi-k2.7-code-preview'), undefined);
  const [alias] = publishedTextPrices([{ provider: 'gemini', model: 'gemini-flash-latest' }]);
  assert.match(alias.note!, /Rolling alias/);
});

proves({ claim: 'pricing.canonical_registry', id: 'v6668.pp.coverage_equals_rows', evidence: 'production-behavior', sourceRef: 'pricingProvenance.pricingCoverage over the SAME rows' }, () => {
  const roster = modelRoster().filter(e => e.kinds.some(k => k === 'text' || k === 'code'));
  for (const provider of ['gpt', 'gemini', 'kimi', 'alibaba', 'xai', 'anthropic']) {
    const rows = publishedTextPrices(roster.filter(e => pk(e.provider) === provider).map(e => ({ provider: pk(e.provider), model: e.model })));
    const cov = pricingCoverage(rows.map(r => ({ model: r.model, status: r.status, note: r.note })), provider, true);
    assert.equal(cov.priced, rows.filter(r => r.status === 'exact').length, `${provider}: card count = exact rows`);
  }
});

proves({ claim: 'pricing.cross_surface', id: 'v6668.pp.cross_surface_matrix', evidence: 'production-behavior', sourceRef: 'registry = pricing.rateOrNull (Hub/Roundtable) = costs.estimateCost (Generate) = modelProfile (Squad)' }, () => {
  for (const r of exactPriceRecords().filter(x => x.unit === 'text-tokens' && x.status !== 'retired')) {
    const hub = rateOrNull(pk(r.provider), r.model);
    if (!hub) continue;   // surfaces that do not offer the id
    near(hub[0], r.input, `${r.model} Hub/Roundtable input`); near(hub[1], r.output, `${r.model} Hub/Roundtable output`);
    const prof = profileFor(r.provider as never, r.model)?.pricing;
    if (prof?.basis === 'tokens' && prof.inputPerMTok !== undefined && r.provider !== 'alibaba') near(prof.inputPerMTok, r.input, `${r.model} Squad profile`);
  }
  // Generate preview reads the SAME xAI Imagine source data.
  near(estimateCost('text-to-video', 1, '480p', 1, 'grok-imagine-video-1.5').low, exactCreativePrice('xai', 'grok-imagine-video-1.5').points[0].usd, 'Generate video preview');
  near(estimateCost('text-to-image', undefined, undefined, 1, 'grok-imagine-image').low, exactCreativePrice('xai', 'grok-imagine-image').points[0].usd, 'Generate image preview');
});

proves({ claim: 'pricing.missing_report', id: 'v6668.pp.missing_price_report', evidence: 'artifact', sourceRef: 'pricingRegistry.missingPriceReport → docs/qualification/pricing-coverage.json' }, () => {
  const roster = modelRoster().map(e => ({ provider: e.provider, model: e.model, kinds: e.kinds }));
  const resolves = (provider: string, model: string, kind: string) => kind === 'text'
    ? publishedTextPrices([{ provider: pk(provider), model }])[0].status === 'exact'
    : exactCreativePrice(pk(provider), model).status === 'exact';
  const missing = missingPriceReport(roster, resolves);
  for (const m of missing) assert.equal(exactPriceRecord(m.provider, m.model), undefined, `${m.model} is reported missing only if no exact record exists`);
  console.log(`  genuine gaps: ${missing.filter(m => m.category === 'missing').length} · rolling aliases (Unknown by design): ${missing.filter(m => m.category === 'rolling-alias-by-design').length}`);
  assert.ok(missing.every(m => m.reason.length > 20));
  writeFileSync(qualificationArtifactPath('pricing-coverage.json'), JSON.stringify({ generatedBy: 'tests/pricing/canonical-registry.ts', registryRecords: exactPriceRecords().length, missing }, null, 2) + '\n');
  console.log(`  missing-price report: ${missing.length} ids → docs/qualification/pricing-coverage.json`);
});

proves({ claim: 'pricing.alias_semantics', id: 'v6668.pp.alias_deliberate', evidence: 'production-behavior', sourceRef: 'pricingRegistry.pricingAlias → exactCreativePrice / publishedTextPrices / missingPriceReport' }, () => {
  // FIXED alias (provider documents same engine + price): priced from the canonical target, and says so.
  for (const alias of ['grok-imagine-image-quality-latest', 'grok-imagine-image-quality-20260403']) {
    const a = exactCreativePrice('xai', alias), t = exactCreativePrice('xai', 'grok-imagine-image-quality');
    assert.equal(a.status, 'exact'); assert.deepEqual(a.points, t.points, `${alias} uses the canonical target's price`);
    assert.match(a.note!, /^Alias of grok-imagine-image-quality · uses canonical model pricing/);
  }
  // ROLLING alias (provider repoints to whatever is current): Unknown BY DESIGN — and not a data gap.
  const [latest] = publishedTextPrices([{ provider: 'gemini', model: 'gemini-flash-latest' }]);
  assert.equal(latest.status, 'unknown'); assert.match(latest.note!, /no single pricing contract\. Unknown by design\./);
  const report = missingPriceReport([{ provider: 'gemini', model: 'gemini-flash-latest', kinds: ['text'] }, { provider: 'kimi', model: 'kimi-k2.7-code-highspeed', kinds: ['text'] }], () => false);
  assert.deepEqual(report.map(r => `${r.model}:${r.category}`), ['gemini-flash-latest:rolling-alias-by-design', 'kimi-k2.7-code-highspeed:missing']);
  // A rolling alias is never silently priced from a family.
  assert.equal(exactCreativePrice('gemini', 'gemini-flash-latest').status, 'unknown');
});

proves({ claim: 'pricing.coverage_closure', id: 'v6669.i.official_only_no_false_zero', evidence: 'production-behavior', sourceRef: 'utils/zai.ZAI_MEDIA_PRICING → pricingRegistry → exactCreativePrice; missingPriceReport research reasons' }, () => {
  const img = exactCreativePrice('zai', 'glm-image'), vid = exactCreativePrice('zai', 'cogvideox-3');
  assert.deepEqual([img.status, img.unit, img.points[0].usd], ['exact', 'per image', 0.015], 'GLM-Image: official $0.015 per image');
  assert.deepEqual([vid.status, vid.unit, vid.points[0].usd], ['exact', 'per video', 0.2], 'CogVideoX-3: official $0.2 per VIDEO (never forced into per-second)');
  assert.match(img.note!, /official · checked 2026-09-26 · source: utils\/zai\.ts ZAI_MEDIA_PRICING \(https:\/\/docs\.z\.ai\/guides\/overview\/pricing\)/);
  const unknown = exactCreativePrice('zai', 'glm-image-9-unreleased');
  assert.equal(unknown.status, 'unknown'); assert.deepEqual(unknown.points, [], 'an unpriced id is Unknown — never a $0 point');
});

proves({ claim: 'pricing.coverage_closure', id: 'reissue.k.tokyo_kimi_codex', evidence: 'production-behavior', sourceRef: 'alibaba.ALIBABA_TOKYO_MEDIA_PRICING / kimi.KIMI_HIGHSPEED_PRICING / openai.OPENAI_RETIRED_CODEX_PRICING → pricingRegistry' }, () => {
  const qi = exactCreativePrice('alibaba', 'qwen-image-3.0-pro');
  assert.deepEqual(qi.points.map(p => `${p.label}=${p.usd}`), ['input 1K=0.00275', 'input 2K=0.00275', 'output 1K=0.03438', 'output 2K=0.068761'], 'separate input/output image charges');
  assert.match(qi.note!, /Japan \(Tokyo\) \/ ap-northeast-1 · input \(reference\/edit\) and output images billed separately · checked 2026-09-27/, 'region provenance');
  assert.equal(estimateImageCost('alibaba', 'qwen-image-3.0-pro', { size: '2K', inputImages: 2, outputImages: 1 }), 0.00275 * 2 + 0.068761, 'editing workflow counts the input images too');
  assert.equal(estimateImageCost('alibaba', 'qwen-image-3.0-pro', { size: '4K', inputImages: 0, outputImages: 1 }), null, 'an unpublished size is unknown, never $0');
  const wan = exactCreativePrice('alibaba', 'wan3.0-video-prime');
  assert.equal(wan.unit, 'per second of video'); assert.deepEqual(wan.points.map(p => p.usd), [0.0636, 0.127199, 0.254399]);
  assert.ok(Math.abs(estimateVideoCost('alibaba', 'wan3.0-video', { resolution: '720p', inputSeconds: 4, outputSeconds: 6 })! - 0.082513 * 10) < 1e-12, 'Wan bills input + output duration');
  const hs = exactTextPrice('kimi', 'kimi-k2.7-code-highspeed')!;
  assert.deepEqual([hs.input, hs.output, hs.cachedInput], [1.9, 8, 0.38]);
  assert.match(exactPriceRecord('kimi', 'kimi-k2.7-code-highspeed')!.note!, /official USD row — owner-verified in the Moonshot API console 2026-09-28/, 'verification basis is recorded (final recovery: owner console)');
  for (const id of ['gpt-5.1-codex-max', 'gpt-5.1-codex-mini', 'gpt-5.2-codex']) {
    assert.equal(exactTextPrice('openai', id), null, `${id}: never an ACTIVE rate`);
    const rec = exactPriceRecord('openai', id)!;
    assert.deepEqual([rec.status, rec.retiredAt], ['retired', '2026-07-23'], `${id}: historical price kept, marked retired`);
    assert.equal(lifecycleOf('openai', id)?.state, 'retired', `${id}: tombstoned (discovery cannot resurrect it)`);
    assert.ok(!OPENAI_CODE_FALLBACK.some(m => m.id === id), `${id}: not an active selection`);
  }
  assert.deepEqual([exactPriceRecord('openai', 'gpt-5.1-codex-max')!.input, exactPriceRecord('openai', 'gpt-5.2-codex')!.output], [1.25, 14]);
});

proves({ claim: 'pricing.kimi_truth', id: 'recovery.e3e5.kimi_exact_batch_tools', evidence: 'production-behavior', sourceRef: 'kimi.KIMI_HIGHSPEED_PRICING / KIMI_BATCH_PRICING / kimiToolCharge → registry + every consumer' }, () => {
  const hs = exactTextPrice('kimi', 'kimi-k2.7-code-highspeed')!;
  assert.deepEqual([hs.cachedInput, hs.input, hs.output], [0.38, 1.9, 8], 'canonical $0.38 cached / $1.90 uncached / $8.00 output per 1M');
  assert.deepEqual(rateOrNull('kimi', 'kimi-k2.7-code-highspeed'), [1.9, 8], 'Hub/Roundtable agree (no family-prefix fallback)');
  assert.match(exactPriceRecord('kimi', 'kimi-k2.7-code-highspeed')!.note!, /owner-verified in the Moonshot API console 2026-09-28/);
  const std = exactTextPrice('kimi', 'kimi-k2.7-code')!; assert.deepEqual([std.cachedInput, std.input, std.output], [0.19, 0.95, 4]);
  assert.deepEqual(kimiBatchPrice('kimi-k2.7-code'), { input: 0.57, cachedInput: 0.114, output: 2.4 });
  assert.deepEqual(kimiBatchPrice('kimi-k2.6'), { input: 0.57, cachedInput: 0.1, output: 2.4 });
  assert.equal(kimiBatchPrice('kimi-k2.7-code-highspeed'), null, 'Batch support is never inferred for Highspeed');
  assert.deepEqual(kimiToolCharge('web-search-basic', { httpStatus: 200, searchResults: [{ url: 'u' }] }).usd, 0.002);
  assert.deepEqual(kimiToolCharge('web-search-pro', { httpStatus: 200, searchResults: [{}] }).usd, 0.003);
  assert.equal(kimiToolCharge('web-search-basic', { httpStatus: 200, searchResults: [] }).usd, 0, 'empty search_results are free');
  assert.equal(kimiToolCharge('web-search-pro', { httpStatus: 500, searchResults: [{}] }).usd, 0, 'failed calls are free');
  assert.equal(kimiToolCharge('url-fetch', { httpStatus: 200, markdown: 'body' }).usd, 0.002);
  assert.equal(kimiToolCharge('url-fetch', { httpStatus: 200, markdown: '   ' }).usd, 0, 'blank markdown is free');
  const u = kimiToolCharge('web-search-basic', { httpStatus: 200, searchResults: 'unobservable' });
  assert.deepEqual([u.usd, u.billed], [null, 'unverified'], 'unobservable content stays unresolved, never charged as an actual');
});

proves({claim:['owner.06.01','owner.06.02','owner.06.03','owner.06.04'],id:'accounts.canonical_api_price_provenance',evidence:'production-behavior',sourceRef:'ingestProviderApiPricing → same pricingRegistry/exactPricing → PublishedPricing + shared cost resolver; no roster mutation'},()=>{
 const key='locai:pricing:provider-api:v1',prior=localStorage.getItem(key),before=modelRoster().map(m=>`${m.provider}:${m.model}:${m.status}`);const at=Date.UTC(2026,9,4,12);
 try{
  assert.equal(ingestProviderApiPricing('gemini','/v1beta/models',{models:[{id:'gemini-missing',prompt_text_token_price:1,completion_text_token_price:2}]},at),0);
  assert.equal(ingestProviderApiPricing('xai','/v1/models',{data:[{id:'grok-missing',prompt_text_token_price:1,completion_text_token_price:2}]},at),0);
  const data={models:[{id:'grok-4.7',prompt_text_token_price:21000,completion_text_token_price:123000,cached_prompt_text_token_price:4000},{id:'grok-new-priced-unqualified',prompt_text_token_price:9000,completion_text_token_price:30000},{id:'grok-missing-price'},{id:'grok-region-only',prompt_text_token_price:10000,completion_text_token_price:20000,region:'tokyo',account_scope:'specific-account'},{id:'grok-tier-only',prompt_text_token_price:10000,completion_text_token_price:20000,price_tiers:[{}]}]};
  assert.equal(ingestProviderApiPricing('xai','/v1/language-models',data,at),4);
  assert.deepEqual(rateOrNull('xai','grok-4.7'),[2.1,12.3]);assert.equal(exactTextPrice('xai','grok-4.7')!.cachedInput,.4);
  const [row]=publishedTextPrices([{provider:'xai',model:'grok-4.7'}],at);assert.equal(row.source.asOfBasis,'provider-api');assert.equal(row.source.sourceEndpoint,'/v1/language-models');assert.equal(row.source.fetchedAt,new Date(at).toISOString());assert.equal(row.freshness,'fresh');assert.equal(row.outputPerM,12.3);
  assert.equal(exactTextPrice('xai','grok-region-only'),null);assert.equal(exactTextPrice('xai','grok-tier-only'),null);assert.ok(exactPriceRecords().some(r=>r.model==='grok-region-only'&&r.accountScope==='specific-account'&&r.region==='tokyo'));assert.equal(providerApiPrice('xai','grok-region-only'),undefined);
  for(const id of ['grok-missing-price','grok-new-priced-unqualified-suffix']){const [unknown]=publishedTextPrices([{provider:'xai',model:id}],at);assert.equal(unknown.status,'unknown');assert.equal(unknown.inputPerM,undefined);assert.equal(unknown.outputPerM,undefined);}
  assert.notEqual(exactTextPrice('xai','grok-4.7',{date:'2026-10-03'})!.input,2.1,'new API authority cannot rewrite earlier dates');assert.deepEqual(modelRoster().map(m=>`${m.provider}:${m.model}:${m.status}`),before,'pricing discovery cannot add/select/qualify a model');
 }finally{if(prior===null)localStorage.removeItem(key);else localStorage.setItem(key,prior);}
});

finishEvidenceSuite('v6.6.6.8 PP-01/02/03 — canonical exact-pricing registry');
