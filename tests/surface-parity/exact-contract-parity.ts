// v6.6.6.6 Gate B/E5 — Surface parity / capability matrix (the former "Parity
// audit" Hub preset, now a permanent deterministic Bench suite).
// Every fact an exact contract states must agree with every table and surface
// that restates it: price tables, cache tables, the Hub contract, the roster,
// and the request resolver. A disagreement is a parity defect.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { EXACT_MODEL_CONTRACTS } from '../../src/data/exactModelContracts';
import { rateOrNull } from '../../src/utils/pricing';
import { openaiCachedInputRate } from '../../src/utils/openai';
import { claudeCacheReadMultiplier } from '../../src/utils/anthropic';
import { CHAT_MODELS } from '../../src/types';
import { hubModelContract, resolveHubRequest } from '../../src/utils/hubModelContract';
import { modelRoster } from '../../src/utils/hubRoster';
import { proves, finishEvidenceSuite } from '../support/evidence';

const priceKey = (p: string) => (p === 'openai' ? 'gpt' : p) as never;
const hubKey = (p: string) => p as never;

proves({ claim: 'parity.exact_contracts', id: 'v6666.p.price_tables_agree', evidence: 'production-behavior', sourceRef: 'pricing.rateOrNull / openai.openaiCachedInputRate / anthropic.claudeCacheReadMultiplier / types.CHAT_MODELS vs data/exactModelContracts' }, () => {
  for (const c of EXACT_MODEL_CONTRACTS) {
    assert.deepEqual(rateOrNull(priceKey(c.provider), c.model), [c.pricing.input, c.pricing.output], `${c.model}: price table = contract`);
    if (c.provider === 'openai') assert.equal(openaiCachedInputRate(c.model), c.pricing.cachedInput, `${c.model}: cached-input table = contract`);
    if (c.provider === 'anthropic') assert.ok(Math.abs(claudeCacheReadMultiplier(c.model) * c.pricing.input - (c.pricing.cachedInput ?? NaN)) < 1e-9, `${c.model}: cache-read multiplier = contract`);
    if (c.provider === 'xai') {
      const row = CHAT_MODELS.find(m => m.id === c.model)!;
      assert.deepEqual([row.inputPricePerM, row.outputPricePerM, row.cachedInputPricePerM], [c.pricing.input, c.pricing.output, c.pricing.cachedInput], `${c.model}: xAI CHAT_MODELS = contract`);
    }
  }
});

proves({ claim: 'parity.exact_contracts', id: 'v6666.p.hub_contract_agrees', evidence: 'production-behavior', sourceRef: 'hubModelContract vs data/exactModelContracts' }, () => {
  for (const c of EXACT_MODEL_CONTRACTS) {
    const h = hubModelContract(hubKey(c.provider), c.model);
    assert.ok(h.exact, `${c.model}: the Hub sees the exact contract`);
    assert.equal(h.limits.contextWindow, c.contextWindow, `${c.model}: context`);
    assert.deepEqual(h.limits.outputLimit, c.outputLimit, `${c.model}: output limit (incl. explicit unlimited)`);
    assert.equal(h.exact!.defaultEffort, c.defaultEffort);
    assert.equal(resolveHubRequest(hubKey(c.provider), c.model, undefined).production.effort !== undefined, true, `${c.model}: a default effort is sent`);
    for (const m of c.input) assert.notEqual(h.input[m]?.value, 'unsupported', `${c.model}: input ${m} is not denied on the Hub`);
    if (c.functionCalling === 'supported') assert.notEqual(h.functionCalling.value, 'unsupported', `${c.model}: function calling is not denied`);
    if (c.params.temperature === 'unknown') assert.notEqual(h.controls.temperature.state, 'adjustable', `${c.model}: an undocumented temperature is never offered as adjustable`);
    assert.equal(h.unknowns.includes('pricing.fastMode'), c.pricing.fastMode.status === 'unknown', `${c.model}: Fast Mode Unknown only when the contract says so`);
  }
});

proves({ claim: 'parity.exact_contracts', id: 'v6666.p.roster_surfaces', evidence: 'production-behavior', sourceRef: 'hubRoster.modelRoster' }, () => {
  const roster = modelRoster();
  for (const c of EXACT_MODEL_CONTRACTS) {
    const e = roster.find(r => r.provider === hubKey(c.provider) && r.model === c.model);
    assert.ok(e, `${c.model} is in the roster`);
    assert.ok(e!.surfaces.includes('hub'), `${c.model} is Hub-selectable`);
  }
});

finishEvidenceSuite('v6.6.6.6 — Surface parity: exact contracts agree everywhere they are restated');
