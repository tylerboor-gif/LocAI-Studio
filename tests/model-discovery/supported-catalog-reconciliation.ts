import '../support/setup';
import { strict as assert } from 'node:assert';
import { reconcileRawId, recordRawCatalog, pendingDiscoveries, __reloadDiscoveriesForTests, __resetDiscoveriesForTests } from '../../src/utils/modelDiscovery';
import { OPENAI_LIVE_MODEL } from '../../scripts/openai-live-wire.mjs';
import { GEMINI_LIVE_MODELS } from '../../scripts/gemini-live-wire.mjs';
import { XAI_VOICE_MODEL } from '../../src/utils/tai/xaiRealtimeProtocol';
import { proves, finishEvidenceSuite } from '../support/evidence';

proves({ claim: 'discovery.supported_is_not_new', id: 'v6667.md.exact_roster', evidence: 'production-behavior', sourceRef: 'modelDiscovery.reconcileRawId → recordRawCatalog → pendingDiscoveries' }, () => {
  __resetDiscoveriesForTests();
  for (const [provider, model] of [['openai', 'gpt-6-sol'], ['gemini', 'gemini-3.8-flash'], ['anthropic', 'claude-sonnet-5']] as const) {
    const before = reconcileRawId(provider, model);
    assert.notEqual(before.lifecycle, 'new', `${provider}:${model} is already supported`);
    recordRawCatalog(provider, [model]);
    assert.equal(pendingDiscoveries().some(d => d.provider === provider && d.model === model), false);
  }
});

/* v6.8.8.13 s5 (Gate B2): New Models said LocAI "knows nothing about" the voice models TIA's own cards speak with. */
proves({ claim: 'discovery.supported_is_not_new', id: 'v68813.s5.md.a_voice_tia_speaks_with_is_not_new', evidence: 'production-behavior', sourceRef: 'modelDiscovery.reconcileRawId TIA_VOICES → pendingDiscoveries' }, () => {
  const voices = [['openai', OPENAI_LIVE_MODEL], ...GEMINI_LIVE_MODELS.map(m => ['gemini', m] as const), ['xai', XAI_VOICE_MODEL]] as const;
  assert.ok(voices.some(([, m]) => m === 'gpt-live-1.2'));
  __resetDiscoveriesForTests();
  for (const [provider, model] of voices) {
    assert.equal(reconcileRawId(provider, model).lifecycle, 'supported', `${provider}:${model}`);
    recordRawCatalog(provider, [model]);
    assert.equal(pendingDiscoveries().some(d => d.provider === provider && d.model === model), false, `${provider}:${model} has no intake card`);
  }
  // Only at its own provider, and only that id: anything else unknown is still new.
  assert.equal(reconcileRawId('gemini', OPENAI_LIVE_MODEL).lifecycle, 'new');
  assert.equal(reconcileRawId('openai', 'gpt-live-9.9-made-up').lifecycle, 'new');
  // A record an earlier build stored as new corrects itself on the next reading of the list.
  __resetDiscoveriesForTests();
  localStorage.setItem('locai:model-discovery:v1', JSON.stringify([{ provider: 'openai', model: OPENAI_LIVE_MODEL, firstSeenAt: 1, lastSeenAt: 1, source: 'raw-catalog', state: 'discovered', lifecycle: 'new' }]));
  __reloadDiscoveriesForTests();
  recordRawCatalog('openai', [OPENAI_LIVE_MODEL]);
  assert.equal(pendingDiscoveries().some(d => d.model === OPENAI_LIVE_MODEL), false);
  __resetDiscoveriesForTests();
});

finishEvidenceSuite('v6.6.6.7 supported roster discovery');
