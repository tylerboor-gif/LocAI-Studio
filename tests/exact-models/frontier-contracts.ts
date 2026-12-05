// v6.6.6.5 Gate B — first-class exact contracts for the four frontier models.
import '../support/fixtures';
import { strict as assert } from 'node:assert';
import { staticHubRoster } from '../../src/utils/hubRoster';
import { hubModelContract, resolveHubRequest } from '../../src/utils/hubModelContract';
import { priceFor } from '../../src/utils/pricing';
import { claudeCacheReadMultiplier } from '../../src/utils/anthropic';
import { OPENAI_CACHED_INPUT_PRICING } from '../../src/utils/openai';
import { CHAT_MODELS } from '../../src/types';
import { effortFor, temperatureFor } from '../../src/utils/modelCapabilities';
import { exactRates, exactCostUsd } from '../../src/utils/exactPricing';
import { defaultTextModel } from '../../src/utils/modelDefaults';
import { recordRawCatalog, reconcileRawId } from '../../src/utils/modelDiscovery';
import { modelSelectable } from '../../src/utils/hubRoster';
import { toolAllowedOnModel } from '../../src/utils/toolCapabilities';
import { EXACT_MODEL_CONTRACTS } from '../../src/data/exactModelContracts';
import { PRICE_CHANGES } from '../../src/data/priceChangeLog';
import { proves, finishEvidenceSuite } from '../support/evidence';

const FOUR = [['anthropic', 'claude-opus-5-5'], ['openai', 'gpt-6-sol'], ['openai', 'gpt-6-luna'], ['xai', 'grok-4.7']] as const;

proves({ claim: 'models.frontier_exact', id: 'v6665.b.roster_and_provenance', evidence: 'production-behavior', sourceRef: 'src/utils/hubModelContract.ts ← exactModelContracts' }, () => {
  const roster = staticHubRoster();
  for (const [p, m] of FOUR) {
    assert.ok(roster.some(r => r.provider === p && r.model === m), `${m} is Hub-selectable`);
    const c = hubModelContract(p, m);
    assert.ok(c.exact, `${m} has an exact contract`);
    assert.match(c.exact!.sources[0], /^https:\/\/(platform\.claude\.com|developers\.openai\.com|docs\.x\.ai)\//, 'first-party source');
    assert.equal(c.lifecycle, 'active'); assert.equal(c.input.text.value, 'supported'); assert.equal(c.output.text.value, 'supported');
    assert.equal(c.input.audio.value, 'unsupported', 'exact modalities, not family guesses');
    assert.ok(c.limits.contextWindow, 'context is exact');
  }
  // Preserve the six incumbents; v6.8.3.4 explicitly adds the independently reviewed Haiku 5.5 exact contract.
  // v6.8.8.6 Gate 0 item 3: no record-count pin (every new record broke it); the by-name requirements below are the pin.
  for (const [p, m] of FOUR) assert.ok(EXACT_MODEL_CONTRACTS.some(c=>c.provider===p&&c.model===m), `${m} has its own exact contract record`);
  assert.ok(EXACT_MODEL_CONTRACTS.some(c=>c.provider==='anthropic'&&c.model==='claude-haiku-5-5'));
  for (const m of ['gpt-6.2-sol', 'gpt-6.2-astra']) assert.ok(EXACT_MODEL_CONTRACTS.some(c=>c.provider==='openai'&&c.model===m), `${m} has its own exact contract`);
});

proves({ claim: 'models.frontier_exact', id: 'v6665.b.opus_5_5', evidence: 'production-behavior', sourceRef: 'src/utils/modelCapabilities.ts opus-5-5 + anthropic.ts' }, () => {
  const c = hubModelContract('anthropic', 'claude-opus-5-5');
  assert.equal(c.controls.thinking.state, 'always-on', 'adaptive thinking cannot be disabled');
  assert.equal(c.controls.effort.fallback, 'medium', 'native default effort is medium');
  assert.equal(c.controls.effort.basis, 'documented');
  assert.equal(c.controls.temperature.state, 'rejected');
  assert.deepEqual([c.limits.contextWindow, c.limits.maxOutput], [1_000_000, 128_000]);
  assert.deepEqual(priceFor('anthropic', 'claude-opus-5-5').rate, [4, 20]);
  assert.equal(priceFor('anthropic', 'claude-opus-5-5').how, 'exact');
  assert.equal(claudeCacheReadMultiplier('claude-opus-5-5'), 0.05, 'cache read $0.20 = 0.05×');
  /* v6.6.6.6 Gate E3 — the frozen plan input prices Fast Mode ($8/$40); it is no longer Unknown. */
  assert.ok(!c.unknowns.includes('pricing.fastMode'), 'Fast Mode is priced, not Unknown');
  assert.ok(c.exact!.restrictions.some(r => /forced tool use/i.test(r)));
  // Request shape: thinking off is dropped; default sends effort medium.
  const r = resolveHubRequest('anthropic', 'claude-opus-5-5', { thinkingMode: 'off' });
  assert.ok(r.dropped.some(d => d.field === 'thinkingMode'));
  assert.equal(resolveHubRequest('anthropic', 'claude-opus-5-5', undefined).production.effort, 'medium');
});

proves({ claim: 'models.frontier_exact', id: 'v6665.b.gpt6_sol_luna', evidence: 'production-behavior', sourceRef: 'src/utils/modelCapabilities.ts gpt-6-(sol|luna) + openai.ts' }, () => {
  for (const [m, rate, cached] of [['gpt-6-sol', [2, 10], 0.20], ['gpt-6-luna', [0.1, 0.5], 0.01]] as const) {
    const c = hubModelContract('openai', m);
    assert.deepEqual(c.controls.effort.levels, ['none', 'low', 'medium', 'high', 'extra', 'max']);
    assert.equal(c.controls.effort.fallback, 'medium');
    assert.deepEqual(priceFor('gpt', m).rate, rate);
    assert.equal(OPENAI_CACHED_INPUT_PRICING[m], cached);
    assert.deepEqual([c.limits.contextWindow, c.limits.maxOutput], [1_050_000, 128_000]);
    assert.equal(c.input.image.value, 'supported'); assert.equal(c.input.file.value, 'supported');
    assert.equal(resolveHubRequest('openai', m, { effort: 'none' }).production.effort, 'none', 'effort none is legal');
  }
  assert.deepEqual(hubModelContract('openai', 'gpt-6-astra').controls.effort.levels, ['low', 'medium', 'high', 'extra', 'max'], 'Astra keeps its own ladder');
});

proves({ claim: 'models.frontier_exact', id: 'v6665.b.grok_4_7', evidence: 'production-behavior', sourceRef: 'src/utils/modelCapabilities.ts grok-4.7 + types.ts' }, () => {
  const c = hubModelContract('xai', 'grok-4.7');
  assert.deepEqual(c.controls.effort.levels, ['low', 'medium', 'high', 'extra']);
  assert.equal(c.controls.effort.fallback, 'high');
  assert.equal(c.controls.temperature.state, 'unknown', 'no family guess: temperature is undocumented for 4.7');
  /* v6.6.6.6 Gate E4 — "no text output limit" is a documented fact, not Unknown and not a number. */
  assert.equal(c.limits.maxOutput, undefined); assert.equal(c.limits.outputLimit?.kind, 'unlimited'); assert.ok(!c.unknowns.includes('limits.maxOutput'));
  const g = CHAT_MODELS.find(x => x.id === 'grok-4.7')!;
  assert.deepEqual([g.inputPricePerM, g.outputPricePerM, g.cachedInputPricePerM], [2, 6, 0.5]);
  assert.ok(resolveHubRequest('xai', 'grok-4.7', { temperature: 0.4 }).dropped.some(d => d.field === 'temperature' && /unknown/.test(d.reason)));
  assert.equal(hubModelContract('xai', 'grok-4.6').controls.temperature.state, 'adjustable', '4.6 keeps its recorded rule');
});

proves({ claim: 'models.frontier_exact', id: 'v6665.b.change_record', evidence: 'production-behavior', sourceRef: 'src/data/priceChangeLog.ts' }, () => {
  for (const [, m] of FOUR) assert.ok(PRICE_CHANGES.some(x => x.model === m && x.from === null && x.changedOn === '2026-09-23'), `${m}: Unknown → published is recorded`);
});

proves({ claim: 'models.frontier_exact', id: 'v671.sol61.exact_contract_and_admission', evidence: ['production-behavior', 'production-callsite'], sourceRef: 'exactModelContracts → capabilities, pricing, discovery, Hub and default selection' }, () => {
  const model = 'gpt-6.1-sol';
  const c = EXACT_MODEL_CONTRACTS.find(c => c.model === model)!;
  assert.deepEqual(c.efforts, ['low', 'medium', 'high', 'xhigh', 'max']);
  assert.deepEqual(effortFor('openai', model).levels, ['low', 'medium', 'high', 'extra', 'max']);
  assert.equal(temperatureFor('openai', model).supported, false);
  assert.equal(c.contextWindow, 1050000); assert.equal(c.maxOutput, 128000);
  assert.deepEqual(c.input, ['text', 'image']); assert.deepEqual(c.output, ['text']);
  for (const surface of ['interact', 'projects', 'roundtable', 'compare', 'hub', 'squad'] as const) assert.equal(modelSelectable('openai', model, surface), true, surface);
  recordRawCatalog('openai', [model]); assert.equal(reconcileRawId('openai', model).lifecycle, 'supported');
  assert.equal(reconcileRawId('openai', 'gpt-6.1-sol-next').lifecycle, 'new');
  assert.equal(modelSelectable('openai', 'gpt-6.1-sol-next', 'hub'), false);
  assert.equal(defaultTextModel('gpt', [{ id: 'gpt-6-sol' }, { id: model }]), model);
  assert.deepEqual(effortFor('openai', 'gpt-6-sol').levels, ['none', 'low', 'medium', 'high', 'extra', 'max'], 'old stored selection retains its own contract');
  for (const tool of ['webSearch', 'fileSearch', 'imageGeneration', 'codeInterpreter', 'hostedShell', 'applyPatch', 'skills', 'computerUse', 'toolSearch'] as const) assert.equal(toolAllowedOnModel('openai', model, tool), true, tool);
  const short = exactRates('openai', model, 272000)!; const long = exactRates('openai', model, 272001)!;
  assert.ok(short.ok && long.ok);
  if (!short.ok || !long.ok) return;
  assert.deepEqual([short.rates.input, short.rates.cachedInput, short.rates.cacheWrite, short.rates.output], [2, .1, 2.5, 10]);
  assert.deepEqual([long.rates.input, long.rates.cachedInput, long.rates.cacheWrite, long.rates.output], [4, .2, 5, 15]);
  assert.equal(exactCostUsd(short.rates, { inputTokens: 10000, cachedInputTokens: 3000, cacheWriteTokens: 2000, outputTokens: 1000 }), .0253);
  for (const mode of [{ fast: true }, { batch: true }, { flex: true }]) {
    const r = exactRates('openai', model, 272001, mode)!; assert.ok(r.ok);
    if (r.ok) assert.equal(r.rates.input, mode.fast ? 8 : 2);
  }
});

finishEvidenceSuite('v6.6.6.5 Gate B — frontier exact contracts');
