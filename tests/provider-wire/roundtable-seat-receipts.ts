// v6.8.5.1 #62/#45 — a DeepSeek Roundtable seat carries the same per-seat receipt the other providers do. Every DeepSeek
// provider round already settled through the canonical inference broker; the sender's terminal callback simply never
// handed the settled receipt back, so the seat's receipts list stayed empty and the transcript showed tokens without the
// expandable receipt. The fix returns the broker-settled receipt objects themselves (one round: that receipt; several:
// the existing combineBillingReceipts aggregate) — no second price engine, no re-billing. DeepSeek network edge
// replayed; $0.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { makeRunRoundtableSpeaker } from '../../src/utils/senders';
import { combineBillingReceipts } from '../../src/utils/billingReceipt';
import { deepSeekSettlementUsd, deepSeekSettlementPrice } from '../../src/utils/exactPricing';
import { budgetSnapshot } from '../../src/utils/inferenceBroker';
import { getRequestTrace, type UsageReceipt } from '../../src/utils/requestTrace';
import { provesAsync, finishEvidenceSuite } from '../support/evidence';

const usageOf = (input: number, output: number, cached: number) => ({ input_tokens: input, output_tokens: output, input_tokens_details: { cached_tokens: cached } });
const answer = (text: string, usage?: unknown) => ({ id: 'ds-' + Math.random().toString(36).slice(2), output: [{ type: 'message', role: 'assistant', content: [{ type: 'output_text', text }] }], ...(usage ? { usage } : {}) });
const toolCall = (n: number) => ({ id: 'ds-tool-' + n, output: [{ type: 'function_call', call_id: 'c-' + n, name: 'read_file', arguments: '{"name":"brief.md"}' }], usage: usageOf(1000, 50, 600) });
let script: Array<(body: Record<string, unknown>) => unknown> = [];
const wires: Array<Record<string, unknown>> = [];
globalThis.fetch = (async (url: string, init?: RequestInit) => {
  assert.match(String(url), /\/deepseek\/v1\/responses$/, 'only the DeepSeek network edge is replayed');
  const body = JSON.parse(String(init?.body ?? '{}')); wires.push(body);
  const next = script.shift(); assert.ok(next, 'no unscripted provider call');
  return new Response(JSON.stringify(next!(body)), { headers: { 'content-type': 'application/json' } });
}) as typeof fetch;
const speaker = makeRunRoundtableSpeaker({ apiKey: 'fixture', deepseekKey: 'fixture', zaiKey: 'fixture', alibabaKey: 'fixture', alibabaApiBase: '/alibaba', claudeKey: 'fixture', geminiKey: 'fixture', kimiKey: 'fixture', openaiKey: 'fixture', mcpServers: [], pendingToolCalls: { current: [] }, xaiPriceFor: () => null } as never);
async function seat(budgetId: string, tools = false) {
  const costs: Array<{ usd: number; receipt?: UsageReceipt }> = []; let text = '';
  const budget = { id: budgetId, ceilingUsd: 1, allowUnknownPricing: true };
  const traceStart = getRequestTrace().length;
  await speaker({
    speaker: 'deepseek', model: 'deepseek-flash', system: 'You are one Roundtable seat.', messages: [{ role: 'user', content: 'Design sprint for Hub #3' }],
    onChunk: d => { text += d; }, onCost: (usd, receipt) => costs.push({ usd, receipt }), signal: new AbortController().signal,
    trace: { actionId: `rt-${budgetId}`, surface: 'roundtable', budget },
    ...(tools ? { fileTools: [{ name: 'read_file', description: 'Read a project file', parameters: { type: 'object', properties: {} } }], onFileTool: async () => 'brief contents', maxToolRounds: 2 } : {}),
  } as never);
  return { costs, text, rows: getRequestTrace().slice(traceStart).filter(r => r.provider === 'deepseek'), wallet: budgetSnapshot(budget) };
}

await provesAsync({ claim: ['v6851.seat_receipts'], id: 'v6851.e.deepseek_seat_carries_the_broker_settled_receipt', evidence: ['production-callsite', 'wire-request', 'production-behavior'], sourceRef: 'makeRunRoundtableSpeaker (deepseek-responses) → makeDeepSeekSender → inferenceFetch → settleInferenceResponse → onDone.receipt → onCost(usd, receipt)' }, async () => {
  script = [() => answer('Plan B', usageOf(1000, 200, 400))];
  const { costs, text, rows, wallet } = await seat('rt-deepseek-one');
  assert.equal(text, 'Plan B');
  assert.equal(costs.length, 1);
  const r = costs[0].receipt;
  assert.ok(r, 'the seat receives a receipt (before v6.8.5.1 it received none, so the transcript had no expandable receipt)');
  assert.equal(rows.length, 1, 'one broker trace row: the receipt is not a second request or a second settlement');
  assert.equal(r!.economicRequestId, rows[0].economicRequestId, 'it is the broker-settled receipt for that request');
  assert.equal(r!.inputTokens, 1000); assert.equal(r!.cachedInputTokens, 400); assert.equal(r!.freshInputTokens, 600); assert.equal(r!.outputTokens, 200);
  assert.equal(r!.confidence, 'derived');
  const expected = deepSeekSettlementUsd('deepseek-flash', { inputTokens: 1000, outputTokens: 200, cachedInputTokens: 400 });
  assert.ok(Math.abs(r!.usd! - expected) < 1e-12 && Math.abs(costs[0].usd - expected) < 1e-12, 'priced once, by the canonical time-tier settlement rate');
  assert.ok(Math.abs(wallet.settledKnownUsd - expected) < 1e-12, 'the wallet holds exactly that settlement');
  assert.match(r!.source ?? '', new RegExp(`${deepSeekSettlementPrice('deepseek-flash')!.tier} tier`)); assert.equal(r!.pricingAsOf, deepSeekSettlementPrice('deepseek-flash')!.pricingAsOf);
  assert.ok(combineBillingReceipts([r!]), 'the Roundtable message receipt (combineBillingReceipts of the seat receipts) is no longer undefined');
});

await provesAsync({ claim: ['v6851.seat_receipts'], id: 'v6851.e.deepseek_continuations_aggregate_without_rebilling', evidence: ['wire-request', 'production-behavior'], sourceRef: 'makeDeepSeekSender tool loop (initial + continuation + forced terminal) → three broker settlements → one combineBillingReceipts aggregate on the seat' }, async () => {
  script = [() => toolCall(1), () => toolCall(2), b => { assert.equal(b.tools, undefined, 'terminal answer withholds tools'); return answer('Plan B after reading', usageOf(1100, 300, 900)); }];
  const { costs, rows, wallet } = await seat('rt-deepseek-tools', true);
  assert.equal(rows.length, 3, 'initial, continuation and forced terminal answer each went through the broker once');
  assert.equal(costs.length, 1); const r = costs[0].receipt!;
  assert.ok(r, 'one aggregated receipt for the seat');
  assert.equal(r.inputTokens, 3100); assert.equal(r.cachedInputTokens, 2100); assert.equal(r.freshInputTokens, 1000); assert.equal(r.outputTokens, 400);
  assert.equal(r.confidence, 'derived');
  assert.ok(Math.abs(r.usd! - wallet.settledKnownUsd) < 1e-12 && Math.abs(costs[0].usd - wallet.settledKnownUsd) < 1e-12, 'the seat shows exactly what the broker settled — summed once, not re-priced');
  assert.match(r.source ?? '', /3 settled DeepSeek requests \(2 continuations\)/);
});

await provesAsync({ claim: ['v6851.seat_receipts'], id: 'v6851.e.deepseek_missing_usage_is_unknown_not_free', evidence: ['production-behavior'], sourceRef: 'makeDeepSeekSender: a round with no usage settles as unknown (unresolved exposure); the aggregate stays unknown with no dollar figure' }, async () => {
  script = [() => toolCall(3), () => answer('Plan B without usage')];
  const { costs, wallet } = await seat('rt-deepseek-unknown', true);
  const r = costs[0].receipt!;
  assert.equal(r.confidence, 'unknown'); assert.equal(r.usd, undefined, 'unknown is not $0');
  assert.ok(wallet.unresolvedCount >= 1, 'the broker kept the unpriced round as unresolved exposure');
});

finishEvidenceSuite('v6.8.5.1 #62/#45 — Roundtable DeepSeek seat receipts (DeepSeek network edge replayed; $0)');
