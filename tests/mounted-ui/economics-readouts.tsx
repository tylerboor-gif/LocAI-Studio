// v6.8.3.2 Gate B4 — compact economics in EXISTING ledger surfaces: one Spend line that is partly-unknown
// rather than $0, negative derived benefit shown plainly, rate-only modes labelled with no dispatch control,
// and the Request Trace waterfall for the same receipt. Mounted through the production components.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { act } from 'react';
import TestRenderer from 'react-test-renderer';
import { HubGlobalLedger } from '../../src/components/HubGlobalLedger';
import { BannerSlot } from '../../src/components/TipsSlot';
import { TraceEconomics, ledgerSavingsSummary } from '../../src/components/EconomicsReadouts';
import { recordLedger, ensureLedgerLoaded, getLedger } from '../../src/utils/ledger';
import { billingReceiptFields } from '../../src/utils/billingReceipt';
import { settlementEconomics, getEconomicsOptimization } from '../../src/utils/executionEconomics';
import { provesAsync, proves, finishEvidenceSuite } from '../support/evidence';
import {idbPutStrict,idbGetStrict} from '../../src/utils/idb';
import {queryLedgerHistory} from '../../src/utils/ledgerHistory';

globalThis.fetch = async () => { throw new Error('no network'); };
type R = TestRenderer.ReactTestRenderer; type N = TestRenderer.ReactTestInstance;
const textOf = (n: N | string): string => typeof n === 'string' ? n : n.children.map(textOf).join('');
const byAttr = (r: R | N, attr: string, v?: string) => ('root' in r ? r.root : r).findAll(n => typeof n.type === 'string' && n.props[attr] !== undefined && (v === undefined || n.props[attr] === v));
const settle = () => act(async () => { await new Promise(res => setTimeout(res, 30)); });

await ensureLedgerLoaded();
const receipt = (usage: Record<string, number>, usd: number, provider = 'anthropic', model = 'claude-sonnet-5-5') => {
  const u = { ...usage, usd, confidence: 'derived' as const };
  return billingReceiptFields({ ...u, economics: settlementEconomics(provider, model, u) });
};
recordLedger({ space: 'hub', provider: 'anthropic', model: 'claude-sonnet-5-5', usd: 0.008, economicRequestId: 'eco-w', ...receipt({ inputTokens: 3000, cacheWriteTokens: 2500, outputTokens: 200 }, 0.008) });
recordLedger({ space: 'hub', provider: 'anthropic', model: 'claude-sonnet-5-5', usd: 0.0035, economicRequestId: 'eco-r', ...receipt({ inputTokens: 3000, cachedInputTokens: 2500, outputTokens: 200 }, 0.0035) });
recordLedger({ space: 'chat', provider: 'kimi', model: 'kimi-k3', usd: 0.01, economicRequestId: 'eco-legacy', spendClassification: 'measured' }); // pre-6.8.3.2-shaped row: no savings record

proves({ claim: ['eco.ux_truth', 'LEDGER-PARITY'], id: 'v6832.b4.summary_unknown_not_zero', evidence: 'production-behavior', sourceRef: 'EconomicsReadouts.ledgerSavingsSummary over durable LedgerRow' }, () => {
  const s = ledgerSavingsSummary(getLedger());
  assert.equal(s.derivedRows, 2); assert.equal(s.unknownRows, 1, 'the historical row is unknown, not backfilled');
  assert.ok(s.cacheWritePremiumUsd > 0 && s.cacheReadUsd > 0);
  const w = ledgerSavingsSummary(getLedger().filter(r => r.economicRequestId === 'eco-w'));
  assert.ok(w.derivedBenefitUsd < 0, 'a write-only request has negative derived benefit');
});

await provesAsync({ claim: ['eco.ux_truth'], id: 'v6832.b4.spend_strip_mounted', evidence: 'production-mount', sourceRef: 'HubGlobalLedger Spend → SavingsStrip' }, async () => {
  // An older persisted-only receipt deliberately stays outside the in-memory
  // subset. Restoring optimization must not promote that subset to all history.
  const historical=JSON.stringify({id:'eco-persisted-only',at:Date.now()-1000,space:'hub',provider:'anthropic',model:'claude-sonnet-5-5',usd:0.5,spendClassification:'measured'});
  await idbPutStrict('ledger:eco-persisted-only',historical);
  let r!: R; await act(async () => { r = TestRenderer.create(<HubGlobalLedger />); }); await settle();
  const strip = byAttr(r, 'data-economics-strip'); assert.equal(strip.length, 1, 'exactly one compact line in Spend');
  assert.equal(byAttr(r,'data-financial-observatory').length,1,'the accepted Observatory remains mounted');
  assert.notEqual(strip[0].props.open,true,'optimization is a collapsed secondary readout');
  assert.equal(textOf(byAttr(strip[0],'data-eco-scope')[0]),'Recent in-memory receipts · 3 rows · partial history');
  assert.match(textOf(byAttr(strip[0],'data-eco-scope-detail')[0]),/not complete persisted history/);
  assert.match(textOf(byAttr(strip[0],'data-eco-scope-detail')[0]),/do not follow Observatory filters/);
  assert.match(textOf(byAttr(strip[0],'data-eco-known')[0]),/recorded in this subset/);
  assert.equal((await queryLedgerHistory({})).summary.count,4,'persisted history has a receipt outside the optimization subset');
  assert.equal(await idbGetStrict('ledger:eco-persisted-only'),historical,'readout does not rewrite historical receipt bytes');
  assert.match(textOf(byAttr(strip[0], 'data-eco-benefit')[0]), /derived comparable benefit/);
  assert.match(textOf(byAttr(strip[0], 'data-eco-partly')[0]), /partly unknown · 1 request without a savings record/);
  assert.ok(textOf(byAttr(strip[0], 'data-eco-cache-write')[0]).startsWith('−'), 'write premium shown as a cost');
  assert.equal(textOf(byAttr(strip[0], 'data-eco-confirmed')[0]), 'none reported', 'derived benefit is never presented as a provider-confirmed discount');
  const buttons = strip[0].findAll(n => n.type === 'button');
  assert.equal(buttons.length, 0, 'no queue/apply button in the savings line');
  const sel = byAttr(strip[0], 'data-eco-optimizer')[0];
  assert.equal(sel.props.value, 'advisory', 'advisory is the default optimizer mode');
  await act(async () => { sel.props.onChange({ target: { value: 'off' } }); });
  assert.equal(getEconomicsOptimization(), 'off');
  await act(async () => { byAttr(strip[0], 'data-eco-optimizer')[0].props.onChange({ target: { value: 'apply' } }); });
  assert.equal(getEconomicsOptimization(),'apply','the existing Apply mode authority remains reachable');
  await act(async () => { byAttr(strip[0], 'data-eco-optimizer')[0].props.onChange({ target: { value: 'advisory' } }); });
  assert.equal(getEconomicsOptimization(),'advisory');
  r.unmount();
});

await provesAsync({ claim: ['eco.ux_truth', 'PRICE-TRUTH'], id: 'v6832.b4.published_mode_labels', evidence: 'production-mount', sourceRef: 'HubGlobalLedger → Published Pricing tab → expanded exact row → ModeEligibilityLabels (real roster/registry)' }, async () => {
  /* Reached exactly as the owner reaches it: the ledger's own tab navigation (portalled into BannerSlot) and the
     real selectable roster. Published Pricing keys GPT rows by the `gpt` speaker id — no synthetic model entries. */
  let r!: R; await act(async () => { r = TestRenderer.create(<><BannerSlot /><HubGlobalLedger /></>); }); await settle();
  const tab = r.root.findAll(n => n.type === 'button' && n.props.role === 'tab').find(t => textOf(t) === 'Published Pricing');
  assert.ok(tab, 'Published Pricing tab exists'); await act(async () => { tab!.props.onClick(); }); await settle();
  for (const [key, batchStatus, batchText] of [['gpt:gpt-6-sol', 'IMPLEMENTED_DETERMINISTIC', /Batch · implemented · live pending · \$1\/\$5 per MTok/], ['anthropic:claude-sonnet-5-5', 'IMPLEMENTED_DETERMINISTIC', /Batch · implemented · live pending · \$1\/\$5 per MTok/], ['xai:grok-4.7', 'UNSUPPORTED', /^Batch · unsupported · \$1\.6\/\$4\.8/]] as const) {
    const row = byAttr(r, 'data-price-row', key)[0]; assert.ok(row, `${key} is a real Published Pricing row`);
    await act(async () => { row.props.onClick(); });
    const labels = byAttr(r, 'data-mode-eligibility', key)[0]; assert.ok(labels, `${key}: mode labels inside the expanded detail`);
    const batch = byAttr(labels, 'data-mode', 'batch')[0];
    assert.equal(batch.props['data-mode-status'], batchStatus);
    assert.match(textOf(batch), batchText);
    assert.equal(labels.findAll(n => n.type === 'button' || n.type === 'a').length, 0, `${key}: labels only — rate-only is never a dispatch control`);
    assert.match(String(batch.props.title), /rate|unsupported|Batch/i, 'the reason is inspectable');
    assert.match(textOf(byAttr(labels, 'data-mode-legend')[0]), /Rate only = a published rate LocAI does not dispatch/);
    if (key === 'gpt:gpt-6-sol') {
      const cache = byAttr(labels, 'data-mode', 'implicit-cache')[0];
      assert.equal(cache.props['data-mode-status'], 'SUPPORTED', 'provider-automatic cache is eligible (observed usage only)');
      assert.match(textOf(cache), /Cache \(automatic\) · eligible/);
      assert.equal(byAttr(labels, 'data-mode', 'flex')[0].props['data-mode-status'], 'RATE_ONLY', 'Flex: a rate, not a lane');
    }
  }
  assert.equal(byAttr(r, 'data-mode-eligibility').length, 1, 'one expanded detail at a time (existing behavior)');
  r.unmount();
});

await provesAsync({ claim: ['eco.ux_truth'], id: 'v6832.b4.trace_waterfall', evidence: 'production-mount', sourceRef: 'RequestTracePanel → TraceEconomics' }, async () => {
  const e = settlementEconomics('openai', 'gpt-6-sol', { inputTokens: 10_000, cachedInputTokens: 8000, outputTokens: 500, confidence: 'derived' }, { endpoint: '/openai/v1/responses' });
  let r!: R; await act(async () => { r = TestRenderer.create(<TraceEconomics e={e} />); });
  const t = textOf(r.root);
  assert.match(t, /openai\.responses · requested standard · confirmed not reported/);
  assert.match(t, /cache reads −\$/); assert.match(t, /derived/);
  assert.match(t, /provider-confirmed discount: none reported/, 'derived ≠ provider-confirmed in the trace');
});

finishEvidenceSuite('v6.8.3.2 Gate B4 — economics readouts in existing ledger surfaces · $0');
