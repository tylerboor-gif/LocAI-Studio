// v6.8.2.1 corrective-2 AUDIT — the "no silent retry after an ambiguous response" guard must refuse an identical re-send but
// must NOT refuse a seat's own continuation (a different request carrying tool results). Real broker + durable budget. $0.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { inferenceFetch, settleInferenceResponse, UnknownPricingBudgetError, budgetSnapshot } from '../../src/utils/inferenceBroker';
import { provesAsync, finishEvidenceSuite } from '../support/evidence';
console.warn = () => {};
globalThis.fetch = (async () => new Response('{}', { status: 200, headers: { 'content-type': 'application/json' } })) as typeof fetch;
await provesAsync({ claim: 'v6821.roundtable.unknown_spend_separation', id: 'v6821c2.retry_guard_is_request_scoped', evidence: ['production-behavior', 'wire-request'], sourceRef: 'inferenceFetch reserve(): sameRequestAmbiguous keyed on the transmitted-body fingerprint' }, async () => {
  const budget = { id: 'c2-turn', ceilingUsd: 1, allowUnknownPricing: false, allowUnresolvedHostedTools: false };
  const meta = { actionId: 'c2-turn', surface: 'roundtable', provider: 'kimi', model: 'kimi-k3', kind: 'chat', budget, estimatedCostUsd: null } as never;
  const hop1 = JSON.stringify({ model: 'kimi-k3', messages: [{ role: 'user', content: 'question' }], max_tokens: 8192 });
  const r1 = await inferenceFetch(meta, '/kimi/v1/chat/completions', { method: 'POST', body: hop1 });
  settleInferenceResponse(r1, { confidence: 'unknown', source: 'provider usage missing' } as never);
  const snap = budgetSnapshot(budget as never);
  assert.equal(snap.blockingUnresolvedCount, 0, 'documented-cap Kimi request: unreported usage is BOUNDED, not blocking');
  assert.ok(snap.boundedExposureUsd > 0 && snap.boundedExposureUsd < 0.2);
  // A continuation (different body: tool result appended) is admitted.
  const hop2 = JSON.stringify({ model: 'kimi-k3', messages: [{ role: 'user', content: 'question' }, { role: 'assistant', content: '', tool_calls: [{ id: 't1', type: 'function', function: { name: 'locai_source_search', arguments: '{}' } }] }, { role: 'tool', tool_call_id: 't1', content: 'result' }], max_tokens: 8192 });
  await inferenceFetch(meta, '/kimi/v1/chat/completions', { method: 'POST', body: hop2 });
  // An identical automatic re-send of hop 1 is still refused.
  await assert.rejects(() => inferenceFetch(meta, '/kimi/v1/chat/completions', { method: 'POST', body: hop1 }), (e: unknown) => e instanceof UnknownPricingBudgetError && /same model has unreported billing/.test((e as Error).message));
});
finishEvidenceSuite('v6.8.2.1 corrective-2 audit · retry guard is request-scoped · $0');
