// v6.8.6.5 follow-up — the "what the model saw" record is coupled to the existing usage receipt and Ledger row by a shared
// reference (trace id + economic request id), not a second receipt. Dispatch, provider outcome and settled billing stay
// three separate facts from their own records. Fake provider, synthetic data. $0, no network, no paid call.
import '../support/setup';
import { strict as assert } from 'node:assert';
import TestRenderer, { act } from 'react-test-renderer';
import { inferenceFetch, settleInferenceResponse } from '../../src/utils/inferenceBroker';
import { getRequestTrace, ensureRequestTraceLoaded, type UsageReceipt } from '../../src/utils/requestTrace';
import { combineBillingReceipts } from '../../src/utils/billingReceipt';
import { listModelSaw, modelSawForRequests, receiptRequestIds, useMemoryModelSawForTests, clearModelSaw } from '../../src/utils/knowing/modelSaw';
import { ConversationEvidence } from '../../src/components/ConversationEvidence';
import { LedgerModelContext } from '../../src/components/ModelContextReceipt';
import { provesAsync, proves, finishEvidenceSuite } from '../support/evidence';

const C = { claim: 'v6865.model_saw' };
const text = (n: TestRenderer.ReactTestInstance | string): string => typeof n === 'string' ? n : n.children.map(text).join('');
const settle = (ms = 30) => act(async () => { await new Promise(r => setTimeout(r, ms)); });
useMemoryModelSawForTests(true);
await ensureRequestTraceLoaded();

const realFetch = globalThis.fetch;
globalThis.fetch = (async () => new Response('{}')) as typeof fetch;
const body = JSON.stringify({ model: 'claude-x', messages: [{ role: 'user', content: 'synthetic question' }] });
const send = (actionId: string, extra: Record<string, unknown> = {}) => inferenceFetch({ actionId, surface: 'projects', provider: 'anthropic', model: 'claude-x', endpoint: '/anthropic/v1/messages', ...extra } as never, '/anthropic/v1/messages', { method: 'POST', body });
const first = await send('link-turn-1');
const second = await send('link-turn-1', { kind: 'tool-continuation', parentId: 'link-turn-1' });
await new Promise(r => setTimeout(r, 30));

await provesAsync({ ...C, id: 'v6865.link.record_references_trace_and_economic_request', evidence: 'production-behavior', sourceRef: 'inferenceBroker.inferenceFetch → recordBrokerSaw(trace ref) after beginRequestTrace' }, async () => {
  const rows = (await listModelSaw()).filter(r => r.trace?.actionId === 'link-turn-1').sort((a, b) => a.at - b.at);
  assert.equal(rows.length, 2, 'one record per model call');
  for (const r of rows) {
    const t = getRequestTrace().find(x => x.id === r.trace!.traceId);
    assert.ok(t, 'the reference resolves to the existing trace row');
    assert.equal(t!.economicRequestId, r.trace!.economicRequestId, 'same economic request the receipt and Ledger carry');
    assert.equal((r as unknown as Record<string, unknown>).usage, undefined, 'no copy of the receipt on the record');
  }
  assert.equal(rows[1].trace!.kind, 'tool-continuation'); assert.equal(rows[1].trace!.parentId, 'link-turn-1');
});

proves({ ...C, id: 'v6865.link.aggregated_receipt_keeps_request_ids_without_changing_billing', evidence: 'production-behavior', sourceRef: 'billingReceipt.combineBillingReceipts economicRequestIds' }, () => {
  const a: UsageReceipt = { economicRequestId: 'er-a', inputTokens: 10, outputTokens: 2, usd: 0.001, confidence: 'derived', billing: { knownSubtotalUsd: 0.001, pricingConfidence: 'derived' } };
  const b: UsageReceipt = { economicRequestId: 'er-b', inputTokens: 5, outputTokens: 1, usd: 0.002, confidence: 'derived', billing: { knownSubtotalUsd: 0.002, pricingConfidence: 'derived' } };
  const both = combineBillingReceipts([a, b])!;
  assert.deepEqual(both.economicRequestIds, ['er-a', 'er-b']);
  assert.deepEqual(combineBillingReceipts([both, { ...a, economicRequestId: 'er-c' }])!.economicRequestIds, ['er-a', 'er-b', 'er-c'], 'repeat aggregation keeps every id');
  const { economicRequestIds: _ids, ...money } = both;
  const { economicRequestId: _a, ...a2 } = a, { economicRequestId: _b, ...b2 } = b;
  assert.deepEqual(money, combineBillingReceipts([a2, b2]), 'billing figures are identical with or without the reference');
  assert.deepEqual(receiptRequestIds(both), ['er-a', 'er-b']); assert.deepEqual(receiptRequestIds(a), ['er-a']); assert.deepEqual(receiptRequestIds(undefined), []);
});

await provesAsync({ ...C, id: 'v6865.link.inline_context_beside_receipt_keeps_dispatch_outcome_billing_apart', evidence: ['production-mount', 'production-behavior'], sourceRef: 'ConversationEvidence → ModelContextReceipt (receipt economicRequestIds → records → trace status/usage)' }, async () => {
  const ids = (await listModelSaw()).filter(r => r.trace?.actionId === 'link-turn-1').map(r => r.trace!.economicRequestId!);
  const receipt: UsageReceipt = { economicRequestIds: ids, inputTokens: 15, outputTokens: 3, confidence: 'unknown', billing: { pricingConfidence: 'unknown' } };
  let r!: TestRenderer.ReactTestRenderer;
  await act(async () => { r = TestRenderer.create(<ConversationEvidence message={{ receipt }} />); });
  await settle();
  const ctx = () => r.root.findAll(n => n.props['data-model-context-receipt'] !== undefined && typeof n.type === 'string')[0];
  assert.ok(ctx(), 'the context record renders beside the usage receipt');
  assert.ok(r.root.findAll(n => n.props['data-usage-receipt'] !== undefined && typeof n.type === 'string').length === 1, 'the existing receipt is unchanged and still there');
  assert.match(text(ctx()), /^Context · 2 model calls · \d+ supplied · \d+ left out · left this Mac · by kind/);
  assert.match(text(ctx()), /Provider outcome.*Waiting for the provider/);
  assert.match(text(ctx()), /Billing.*Not settled yet/, 'sent is not settled');
  await act(async () => { settleInferenceResponse(first, { inputTokens: 10, outputTokens: 2, usd: 0.001, confidence: 'derived' }); settleInferenceResponse(second, { confidence: 'unknown' }, { status: 'ok' }); });
  await settle();
  const calls = r.root.findAll(n => n.type === 'dl' && n.props['data-model-context-call']).map(text);
  assert.match(calls[0], /Provider answered.*Settled · derived/);
  assert.match(calls[1], /Provider answered.*Not settled · unknown, never shown as \$0/, 'provider success is not settled billing');
  const link = r.root.findAll(n => n.type === 'button' && /Show the usage receipt/.test(text(n)))[0];
  assert.ok(link, 'a path from the context record to its receipt');
  await act(async () => { r.unmount(); });
});

await provesAsync({ ...C, id: 'v6865.link.ledger_detail_shows_linked_context_or_says_none', evidence: ['production-mount', 'production-behavior'], sourceRef: 'FinancialObservatory record detail → LedgerModelContext(economicRequestId)' }, async () => {
  const [rec] = await modelSawForRequests([(await listModelSaw()).find(x => x.trace?.actionId === 'link-turn-1')!.trace!.economicRequestId!]);
  let r!: TestRenderer.ReactTestRenderer;
  await act(async () => { r = TestRenderer.create(<LedgerModelContext requestId={rec.trace!.economicRequestId} />); });
  await settle();
  assert.match(text(r.root), /What the model saw.*Model.*anthropic · claude-x.*Request identity/);
  await act(async () => { r.update(<LedgerModelContext requestId="er-no-such-request" />); }); await settle();
  assert.match(text(r.root), /No context record for this request/, 'never invents a record');
  await act(async () => { r.update(<LedgerModelContext />); }); await settle();
  assert.match(text(r.root), /no economic request identity/);
  await act(async () => { r.update(<LedgerModelContext requestId={rec.trace!.economicRequestId} />); }); await settle();
  await act(async () => { await clearModelSaw(); }); await settle();
  assert.match(text(r.root), /No context record for this request/, 'a clear is reflected; nothing is reconstructed');
  await act(async () => { r.unmount(); });
});

globalThis.fetch = realFetch;
finishEvidenceSuite('v6.8.6.5 follow-up — model context linked to receipts and the Ledger (fixtures, mounted)');
