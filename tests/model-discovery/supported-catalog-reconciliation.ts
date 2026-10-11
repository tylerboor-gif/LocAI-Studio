import '../support/setup';
import { strict as assert } from 'node:assert';
import { reconcileRawId, recordRawCatalog, pendingDiscoveries, __resetDiscoveriesForTests } from '../../src/utils/modelDiscovery';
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

finishEvidenceSuite('v6.6.6.7 supported roster discovery');
