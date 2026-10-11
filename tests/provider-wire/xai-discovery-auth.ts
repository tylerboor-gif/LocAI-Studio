// v6.6.6.6 Gate D1 — xAI raw-model discovery must authenticate.
// Provider request-shape: method, URL, bearer auth, accept header — and a
// server that rejects unauthenticated calls proves the header is load-bearing.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { xaiModelsRequest, discoverXaiModels } from '../../src/utils/api';
import { pendingDiscoveries, __resetDiscoveriesForTests } from '../../src/utils/modelDiscovery';
import { proves, provesAsync, finishEvidenceSuite } from '../support/evidence';

proves({ claim: 'models.xai_discovery_auth', id: 'v6666.d.xai_request_shape', evidence: 'wire-request', sourceRef: 'src/utils/api.ts xaiModelsRequest' }, () => {
  const { url, init } = xaiModelsRequest('xai-KEY');
  assert.match(url, /\/v1\/models$/);
  assert.equal(init.method, 'GET');
  const h = init.headers as Record<string, string>;
  assert.equal(h.Authorization, 'Bearer xai-KEY', 'the configured xAI credential is sent as a bearer token');
  assert.equal(h.Accept, 'application/json');
  assert.equal(init.body, undefined);
});

await provesAsync({ claim: 'models.xai_discovery_auth', id: 'v6666.d.xai_auth_required', evidence: 'wire-request', sourceRef: 'src/utils/api.ts discoverXaiModels → fetch(url, init)' }, async () => {
  __resetDiscoveriesForTests();
  const seen: Array<{ url: string; auth?: string }> = [];
  // A server that behaves like xAI: 401 without a bearer credential.
  const server = (async (url: string, init?: RequestInit) => {
    const auth = (init?.headers as Record<string, string> | undefined)?.Authorization;
    seen.push({ url: String(url), auth });
    if (auth !== 'Bearer xai-KEY') return new Response('{"error":"unauthorized"}', { status: 401 });
    return new Response(JSON.stringify({ data: [{ id: 'grok-4.7' }, { id: 'grok-9-unknown' }] }), { status: 200 });
  }) as typeof fetch;
  assert.deepEqual(await discoverXaiModels('', server), [], 'no credential → no ids');
  assert.equal(seen.length, 0, 'no credential → NO request at all (never an unauthenticated call)');
  const ids = await discoverXaiModels('xai-KEY', server);
  assert.deepEqual(ids, ['grok-4.7', 'grok-9-unknown']);
  assert.equal(seen[0].auth, 'Bearer xai-KEY');
  assert.deepEqual(pendingDiscoveries().map(d => d.model), ['grok-9-unknown'], 'the authenticated catalog reaches discovery; supported grok-4.7 is not New');
  // The v6.6.6.5 shape (no Authorization) would have failed against this server:
  assert.equal((await server(xaiModelsRequest('x').url, { method: 'GET' })).status, 401);
});

finishEvidenceSuite('v6.6.6.6 Gate D1 — xAI discovery authentication');
