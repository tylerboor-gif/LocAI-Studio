// v6.6.6.4 Gate M2 — Global Ledger Leaderboard + Published Pricing, mounted.
import '../support/setup';
import { BannerSlot } from '../../src/components/TipsSlot';
import { strict as assert } from 'node:assert';
import { act } from 'react';
import TestRenderer from 'react-test-renderer';
import { HubGlobalLedger } from '../../src/components/HubGlobalLedger';
import { recordExecution, recordOutcome } from '../../src/utils/telemetry';
import { provesAsync, finishEvidenceSuite } from '../support/evidence';

globalThis.fetch = async () => { throw new Error('no network'); };
for (let i = 0; i < 12; i++) { const e = recordExecution({ surface: 'hub', provider: 'kimi', model: 'kimi-k3', usd: 0.01, spendClassification: 'settled', taskClass: 'tablature', roleId: 'pen' } as never); recordOutcome({ executionIds: [e.id], status: i < 10 ? 'succeeded' : 'failed', firstPass: i < 10, taskClass: 'tablature' } as never); }
for (let i = 0; i < 2; i++) { const e = recordExecution({ surface: 'hub', provider: 'gpt', model: 'gpt-audio-1.5', usd: 0.02, spendClassification: 'settled', taskClass: 'tablature', roleId: 'ear' } as never); recordOutcome({ executionIds: [e.id], status: 'succeeded', firstPass: true, taskClass: 'tablature' } as never); }
type N = TestRenderer.ReactTestInstance;
const textOf = (n: N | string): string => typeof n === 'string' ? n : n.children.map(textOf).join('');
const tabs = (r: TestRenderer.ReactTestRenderer) => r.root.findAll(n => n.type === 'button' && n.props.role === 'tab');
const settle = () => act(async () => { await new Promise(res => setTimeout(res, 30)); });

await provesAsync({ claim: 'decisioning.evidence_weighted', id: 'v6664.m2.leaderboard_mount', evidence: 'production-mount', sourceRef: 'src/components/HubLedgerEvidence.tsx LeaderboardView' }, async () => {
  let r!: TestRenderer.ReactTestRenderer;
  await act(async () => { r = TestRenderer.create(<><BannerSlot /><HubGlobalLedger /></>); }); await settle();
  assert.deepEqual(tabs(r).map(textOf), ['Spend', 'Lessons Learned', 'Leaderboard', 'Published Pricing']);
  await act(async () => { tabs(r).find(t => textOf(t) === 'Leaderboard')!.props.onClick(); }); await settle();
  const rows = () => r.root.findAll(n => typeof n.type === 'string' && n.props['data-lb-row'] !== undefined);
  assert.ok(rows().length >= 2);
  const kimi = rows().find(n => n.props['data-lb-row'] === 'kimi::kimi-k3')!;
  assert.match(textOf(kimi), /settled/); assert.match(textOf(kimi), /× 1\.00 =/, 'the composite shows its factors');
  const audio = rows().find(n => n.props['data-lb-row'] === 'openai::gpt-audio-1.5')!;
  assert.match(textOf(audio), /provisional/, '2 tasks are provisional');
  // Hard need: a separate gate column; evidence cannot make GPT-Audio a file writer.
  const needSel = r.root.findAll(n => n.type === 'select' && n.props['data-lb-need'] !== undefined)[0];
  await act(async () => { needSel.props.onChange({ target: { value: 'write' } }); }); await settle();
  const gate = (key: string) => rows().find(n => n.props['data-lb-row'] === key)!.findAll(n => typeof n.type === 'string' && n.props['data-lb-eligible'] !== undefined)[0].props['data-lb-eligible'];
  assert.equal(gate('openai::gpt-audio-1.5'), 'false');
  assert.equal(gate('kimi::kimi-k3'), 'true');
  r.unmount();
});

await provesAsync({ claim: 'pricing.provenance_freshness', id: 'v6664.m2.pricing_mount', evidence: 'production-mount', sourceRef: 'src/components/HubLedgerEvidence.tsx PublishedPricingView' }, async () => {
  let r!: TestRenderer.ReactTestRenderer;
  await act(async () => { r = TestRenderer.create(<><BannerSlot /><HubGlobalLedger /></>); }); await settle();
  await act(async () => { tabs(r).find(t => textOf(t) === 'Published Pricing')!.props.onClick(); }); await settle();
  const sources = r.root.findAll(n => typeof n.type === 'string' && n.props['data-price-source'] !== undefined);
  assert.ok(sources.length >= 8, 'every provider table shows its source');
  assert.ok(sources.every(s => s.findAll(n => n.type === 'a' && /^https:\/\//.test(String(n.props.href))).length === 1), 'each links its official page');
  const rows = r.root.findAll(n => typeof n.type === 'string' && n.props['data-price-row'] !== undefined);
  assert.ok(rows.length >= 30, 'every selectable text/code model has a price row');
  const unknown = rows.filter(n => n.props['data-price-status'] === 'unknown');
  for (const u of unknown) assert.doesNotMatch(textOf(u), /\$0\.000/, 'Unknown is never shown as $0');
  const firstUnknown = rows.findIndex(n => n.props['data-price-status'] === 'unknown');
  if (firstUnknown >= 0) assert.ok(rows.slice(firstUnknown).every(n => n.props['data-price-status'] === 'unknown'), 'unknown sorts last');
  // Record a re-check: freshness updates, the rate row is unchanged.
  const xai = sources.find(s => s.props['data-price-source'] === 'deepseek:text-tokens')!;
  assert.equal(xai.props['data-freshness'], 'unverified');
  await act(async () => { xai.findAll(n => n.type === 'button' && n.props['data-recheck-open'] !== undefined)[0].props.onClick(); }); await settle();
  await act(async () => { r.root.findAll(n => n.type === 'button' && n.props['data-record-verification'] === 'deepseek:text-tokens')[0].props.onClick(); }); await settle();
  const after = r.root.findAll(n => typeof n.type === 'string' && n.props['data-price-source'] === 'deepseek:text-tokens')[0];
  assert.equal(after.props['data-freshness'], 'fresh', 'an audited re-check refreshes provenance');
  assert.ok(r.root.findAll(n => typeof n.type === 'string' && n.props['data-price-changes'] !== undefined).length === 1, 'the change record is visible');
  r.unmount();
});

finishEvidenceSuite('v6.6.6.4 Gate M2 — Global Ledger screens');
