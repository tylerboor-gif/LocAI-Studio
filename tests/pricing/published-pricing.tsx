// v6.6.6.5 Gates F/G — Published Pricing correctness + Sources UX, mounted.
import '../support/setup';
import { BannerSlot } from '../../src/components/TipsSlot';
import { role } from '../support/fixtures';
import { strict as assert } from 'node:assert';
import { act } from 'react';
import TestRenderer from 'react-test-renderer';
import { HubGlobalLedger } from '../../src/components/HubGlobalLedger';
import { registerLiveModels } from '../../src/utils/hubRoster';
import { audioRateUnknownReason } from '../../src/utils/requestUsage';
import { estimateUnknownReason } from '../../src/components/HubWorkspace';
import { newJob } from '../../src/utils/hub';
import { provesAsync, proves, finishEvidenceSuite } from '../support/evidence';

globalThis.fetch = async () => { throw new Error('no network'); };
/* The rates and freshness asserted here are those of one day (3.8 Flash's rate changes on 2027-01-01): this file's own clock. */
Date.now = () => Date.UTC(2026, 11, 31, 12);
type N = TestRenderer.ReactTestInstance; type R = TestRenderer.ReactTestRenderer;
const textOf = (n: N | string): string => typeof n === 'string' ? n : n.children.map(textOf).join('');
const settle = () => act(async () => { await new Promise(res => setTimeout(res, 30)); });
const rows = (r: R) => r.root.findAll(n => typeof n.type === 'string' && n.props['data-price-row'] !== undefined);
const sel = (r: R, attr: string) => r.root.findAll(n => n.type === 'select' && n.props[attr] !== undefined)[0];
async function pricing(): Promise<R> {
  let r!: R;
  await act(async () => { r = TestRenderer.create(<><BannerSlot /><HubGlobalLedger /></>); }); await settle();
  await act(async () => { r.root.findAll(n => n.type === 'button' && n.props.role === 'tab' && textOf(n) === 'Published Pricing')[0].props.onClick(); }); await settle();
  return r;
}

await provesAsync({ claim: ['published_pricing.lifecycle_truth','gemini.pricing.exact_visible','gemini.pricing.alias_unknown_honest'], id: 'v67.closure.current_prices_and_alias_truth_mounted', evidence: ['production-mount','production-behavior'], sourceRef: 'HubGlobalLedger → PublishedPricingView → exactPricing' }, async () => {
  const r=await pricing();
  try {
    const flash=rows(r).find(n=>n.props['data-price-row']==='gemini:gemini-3.8-flash');
    assert.ok(flash); assert.match(textOf(flash!), /\$0\.750[\s\S]*\$3\.75/);
    const alias=rows(r).find(n=>n.props['data-price-row']==='gemini:gemini-flash-latest');
    assert.ok(alias); assert.equal(alias!.props['data-price-status'],'unknown');
    const units=r.root.findAll(n=>typeof n.type==='string' && n.props['data-unit-row']);
    for (const id of ['gemini-3.1-flash-image','gemini-3-pro-image','gemini-3.1-flash-lite-image']) {
      const unit=units.find(n=>n.props['data-unit-row']===`gemini:${id}`); assert.ok(unit,id); assert.equal(unit!.props['data-unit-status'],'exact');
    }
    assert.ok(!units.some(n=>/image-preview|2\.5-flash-image|nano-banana-pro-preview|omni-flash-preview/.test(n.props['data-unit-row'])));
  } finally {await act(async()=>r.unmount());}
});

await provesAsync({ claim: 'pricing.published_correct', id: 'v6665.f.rows_filters_sort', evidence: 'production-mount', sourceRef: 'src/components/HubLedgerEvidence.tsx PublishedPricingView' }, async () => {
  const r = await pricing();
  const byKey = (k: string) => rows(r).find(n => n.props['data-price-row'] === k);
  for (const [k, price] of [['anthropic:claude-opus-5-5', /\$4\.00[\s\S]*\$20\.00/], ['gpt:gpt-6-sol', /\$2\.00[\s\S]*\$10\.00/], ['gpt:gpt-6-luna', /\$0\.100[\s\S]*\$0\.500/], ['xai:grok-4.7', /\$2\.00[\s\S]*\$6\.00/], ['gpt:gpt-5.3-codex', /\$1\.75/]] as const) {
    const row = byKey(k); assert.ok(row, `${k} renders`); assert.match(textOf(row!), price, `${k} shows its known rate`);
  }
  assert.match(textOf(byKey('anthropic:claude-opus-5-5')!), /exact contract/);
  const total = rows(r).length;
  await act(async () => { sel(r, 'data-price-provider').props.onChange({ target: { value: 'anthropic' } }); }); await settle();
  assert.ok(rows(r).length > 0 && rows(r).length < total && rows(r).every(n => String(n.props['data-price-row']).startsWith('anthropic:')), 'the provider filter works');
  await act(async () => { sel(r, 'data-price-provider').props.onChange({ target: { value: '' } }); sel(r, 'data-price-status-filter').props.onChange({ target: { value: 'unknown' } }); }); await settle();
  assert.ok(rows(r).every(n => n.props['data-price-status'] === 'unknown'), 'the status filter works');
  for (const u of rows(r)) assert.doesNotMatch(textOf(u), /\$0\.00?0?\b/, 'Unknown is never $0');
  await act(async () => { sel(r, 'data-price-status-filter').props.onChange({ target: { value: 'exact' } }); sel(r, 'data-price-sort').props.onChange({ target: { value: 'output' } }); }); await settle();
  const outs = rows(r).map(n => Number((/\$([\d.]+)[^$]*$/.exec(textOf(n.children[4] as N)) ?? [])[1]));
  for (let i = 1; i < outs.length; i++) assert.ok(outs[i - 1] <= outs[i], 'cheapest → most expensive by output');
  r.unmount();
});

await provesAsync({ claim: 'pricing.published_correct', id: 'v6665.f.live_rows_appear', evidence: 'production-mount', sourceRef: 'src/utils/hubRoster.ts subscribeRoster → PublishedPricingView' }, async () => {
  const r = await pricing();
  assert.ok(!rows(r).some(n => n.props['data-price-row'] === 'gpt:gpt-live-late'));
  await act(async () => { registerLiveModels('openai-chat', [{ id: 'gpt-live-late' }]); }); await settle();
  const late = rows(r).find(n => n.props['data-price-row'] === 'gpt:gpt-live-late');
  assert.equal(late, undefined, 'raw-only unqualified IDs cannot enter the current selectable pricing roster');
  registerLiveModels('openai-chat', []);
  r.unmount();
});

await provesAsync({ claim: 'pricing.sources_ux', id: 'v6665.g.primary_secondary', evidence: 'production-mount', sourceRef: 'src/components/HubLedgerEvidence.tsx source cards' }, async () => {
  const r = await pricing();
  const card = r.root.findAll(n => typeof n.type === 'string' && n.props['data-price-source'] === 'kimi:text-tokens')[0];
  assert.equal(card.findAll(n => n.type === 'input').length, 0, 'no dense input row by default');
  assert.equal(card.findAll(n => n.type === 'a' && /Official page/.test(textOf(n))).length, 1, 'secondary: official page link');
  const open = card.findAll(n => n.type === 'button' && n.props['data-recheck-open'] !== undefined)[0];
  assert.equal(textOf(open), 'Mark re-checked', 'one concise action (v6.6.6.6 G4: emphasis follows freshness)');
  await act(async () => { open.props.onClick(); }); await settle();
  const confirm = r.root.findAll(n => typeof n.type === 'string' && n.props['data-recheck-confirm'] === 'kimi:text-tokens')[0];
  assert.ok(confirm.findAll(n => n.type === 'input').length === 1, 'the optional note appears only when confirming');
  await act(async () => { confirm.findAll(n => n.type === 'button' && n.props['data-record-verification'] !== undefined)[0].props.onClick(); }); await settle();
  assert.equal(r.root.findAll(n => typeof n.type === 'string' && n.props['data-price-source'] === 'kimi:text-tokens')[0].props['data-freshness'], 'fresh');
  r.unmount();
});

proves({ claim: 'pricing.published_correct', id: 'v6665.f.gemini_audio_reason', evidence: 'production-behavior', sourceRef: 'src/components/HubWorkspace.tsx estimateUnknownReason ← requestUsage.audioRateUnknownReason' }, () => {
  assert.equal(audioRateUnknownReason('gpt'), null, 'OpenAI audio has a verified rate');
  const j = newJob('Tab', '', 'x', { output: 'job' } as never);
  j.roles = [role('gem', 'gemini', 'gemini-3.8-flash')];
  j.tasks = [{ id: 'L', title: 'Listen', detail: 'x', roleId: 'gem', status: 'todo', dependsOn: [], createdBy: 'lead', order: 0, spendUsd: 0, requiresAudio: true, estimateUsd: Number.NaN }];
  const why = estimateUnknownReason(j)!;
  /* v6.6.6.6 Gate F4 — the token rate IS known; only the preflight seconds→tokens conversion is unproven. */
  assert.match(why, /published token rate \(\$0\.75\/MTok\)/);
  assert.match(why, /PREFLIGHT estimate is incomplete/);
  assert.doesNotMatch(why, /not published per model/, 'the v6.6.6.5 "whole model unpriced" message is gone');
  assert.equal(estimateUnknownReason({ ...j, tasks: [{ ...j.tasks[0], estimateUsd: 0.01 }] }), undefined, 'a known estimate needs no reason');
});

finishEvidenceSuite('v6.6.6.5 Gates F/G — pricing correctness + sources UX');
