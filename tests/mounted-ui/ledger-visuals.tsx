// v6.6.6.6 Gate G — Ledger/Squad UX: sticky local nav, and chart VIEWS that are
// fed by exactly the rows their tables render (no second analytics authority).
import '../support/setup';
import { BannerSlot } from '../../src/components/TipsSlot';
import { StudioPageHeader } from '../../src/components/StudioRail';
import { strict as assert } from 'node:assert';
import { act } from 'react';
import TestRenderer from 'react-test-renderer';
import { HubGlobalLedger } from '../../src/components/HubGlobalLedger';
import { HubAccountPage } from '../../src/components/HubAccount';
import { PublishedPricingView } from '../../src/components/HubLedgerEvidence';

import { recordExecution, recordOutcome } from '../../src/utils/telemetry';
import { provesAsync, finishEvidenceSuite } from '../support/evidence';
import { LeaderboardScatter, LEADERBOARD_AXES, scatterPositions } from '../../src/components/LedgerCharts';
import { leaderboardRows, sortLeaderboard } from '../../src/utils/recommendations';
import { aggregateLessons } from '../../src/utils/telemetry';

globalThis.fetch = async () => { throw new Error('no network'); };
type R = TestRenderer.ReactTestRenderer; type N = TestRenderer.ReactTestInstance;
const textOf = (n: N | string): string => typeof n === 'string' ? n : n.children.map(textOf).join('');
const byAttr = (r: R | N, attr: string, v?: string) => ('root' in r ? r.root : r).findAll(n => typeof n.type === 'string' && n.props[attr] !== undefined && (v === undefined || n.props[attr] === v));
const settle = () => act(async () => { await new Promise(res => setTimeout(res, 30)); });
function seed(provider: string, model: string, n: number, ok: number, ms = 0) {
  for (let i = 0; i < n; i++) {
    const e = recordExecution({ surface: 'hub', provider, model, usd: 0.02, spendClassification: 'settled', taskClass: 'viz', jobId: 'viz', ...(ms ? { durationMs: ms } : {}) } as never);
    recordOutcome({ executionIds: [e.id], status: i < ok ? 'succeeded' : 'failed', firstPass: i < ok, verifier: i < ok ? 'passed' : 'failed', repairRounds: 0, taskClass: 'viz', jobId: 'viz' } as never);
  }
}
seed('kimi', 'kimi-k3', 12, 10); seed('xai', 'grok-4.7', 3, 3);
recordExecution({ surface: 'hub', provider: 'zai', model: 'glm-5.3', usd: 0.001, spendClassification: 'settled', taskClass: 'viz', jobId: 'traffic' } as never);

async function ledger(tab: string): Promise<R> {
  let r!: R;
  await act(async () => { r = TestRenderer.create(<><BannerSlot /><HubGlobalLedger /></>); }); await settle();
  await act(async () => { r.root.findAll(n => n.type === 'button' && n.props.role === 'tab' && textOf(n) === tab)[0].props.onClick(); }); await settle();
  return r;
}

/* v6.6.6.8 UI-01/02 — replaces the v6.6.6.6/7 "one sticky slab" claims, which
   passed while the owner-visible composition was wrong. Mounts the REAL page
   header (title row + slot) beside the page, as App does. */
async function withHeader(page: string, body: JSX.Element): Promise<R> {
  let r!: R;
  await act(async () => { r = TestRenderer.create(<><StudioPageHeader space="Hub" page={page} />{body}</>); }); await settle();
  return r;
}
const headerRow = (r: R) => r.root.findAll(n => n.type === 'div' && n.props.className === 'studio-pagehead-row')[0];

await provesAsync({ claim: 'ui.page_header_nav', id: 'v6668.ui.ledger_nav_in_header_row', evidence: 'production-mount', sourceRef: 'StudioPageHeader .studio-pagehead-row ← BannerSlot ← LedgerHeaderNav (usePublishBanner)' }, async () => {
  const r = await withHeader('Global Ledger', <HubGlobalLedger active />);
  const row = headerRow(r);
  assert.ok(row, 'the canonical page-header row exists');
  assert.equal(textOf(row.findAll(n => n.type === 'h1')[0]).replace(/\s+$/, '').startsWith('Global Ledger'), true, 'the title is in the header row');
  const nav = row.findAll(n => typeof n.type === 'string' && n.props['data-page-header-nav'] === 'ledger');
  assert.equal(nav.length, 1, 'the local nav is a child of the SAME header row as the title');
  assert.deepEqual(nav[0].findAll(n => n.type === 'button').map(textOf), ['Spend', 'Lessons Learned', 'Leaderboard', 'Published Pricing']);
  assert.equal(r.root.findAll(n => typeof n.type === 'string' && n.props.role === 'tablist').length, 1, 'no duplicate nav row anywhere in the page body');
  assert.equal(r.root.findAll(n => typeof n.type === 'string' && (n.props['data-local-header'] !== undefined || n.props['data-sticky-nav'] !== undefined)).length, 0, 'the v6.6.6.7 body slab is gone');
  for (const [label, view] of [['Leaderboard', 'leaderboard'], ['Published Pricing', 'pricing'], ['Spend', undefined]] as const) {
    await act(async () => { headerRow(r).findAll(n => n.type === 'button' && textOf(n) === label)[0].props.onClick(); }); await settle();
    if (view) assert.equal(r.root.findAll(n => typeof n.type === 'string' && n.props['data-ledger-view'] === view).length, 1, `${label} selects its view`);
    assert.equal(headerRow(r).findAll(n => n.type === 'button' && n.props['aria-selected'] === true).map(textOf)[0], label, 'selected state follows');
  }
  r.unmount();
});

await provesAsync({ claim: 'ui.page_header_nav', id: 'v6668.ui.squad_nav_in_header_row', evidence: 'production-mount', sourceRef: 'StudioPageHeader ← HubAccountPage LocalSurfaceHeader (publisher)' }, async () => {
  const r = await withHeader('Squad', <HubAccountPage active connections={[]} catalogs={{}} />);
  const nav = headerRow(r).findAll(n => typeof n.type === 'string' && n.props['data-page-header-nav'] === 'squad');
  assert.equal(nav.length, 1, 'Squad nav is in the header row');
  const tabs = nav[0].findAll(n => n.type === 'button');
  assert.deepEqual(tabs.map(textOf), ['Models & Roles', 'Presets & Repository', 'Capabilities', 'New models']);
  assert.equal(r.root.findAll(n => typeof n.type === 'string' && n.props.role === 'tablist').length, 1, 'no body nav');
  await act(async () => { tabs[1].props.onClick(); }); await settle();
  assert.deepEqual(headerRow(r).findAll(n => n.type === 'button' && n.props['aria-selected'] === true).map(textOf), ['Presets & Repository']);
  r.unmount();
  // An inactive (hidden KeepAlive) page publishes nothing.
  const hidden = await withHeader('Mission Control', <HubAccountPage active={false} connections={[]} catalogs={{}} />);
  assert.equal(headerRow(hidden).findAll(n => typeof n.type === 'string' && n.props['data-page-header-nav'] !== undefined).length, 0, 'a hidden page never claims the header row');
  hidden.unmount();
});

await provesAsync({ claim: 'ledger.leaderboard_visual', id: 'v6666.g.scatter_same_rows', evidence: 'production-mount', sourceRef: 'LedgerCharts.LeaderboardScatter ← the page leaderboardRows' }, async () => {
  const separated = scatterPositions(Array.from({ length: 4 }, () => ({ x: 200, y: 120, radius: 7 })), 520, 220, 30);
  for (let i = 0; i < separated.length; i++) for (let j = i + 1; j < separated.length; j++) assert.ok(Math.hypot(separated[i].x - separated[j].x, separated[i].y - separated[j].y) >= 16, 'coincident bubbles separate');
  const rows = sortLeaderboard(leaderboardRows(aggregateLessons('model', { taskClass: 'viz' })), 'evidence');
  for (const axes of Object.keys(LEADERBOARD_AXES) as Array<keyof typeof LEADERBOARD_AXES>) {
    let r!: R;
    await act(async () => { r = TestRenderer.create(<LeaderboardScatter rows={rows} axes={axes} onSelect={() => {}} />); });
    const drawn = byAttr(r, 'data-chart-point').map(n => n.props['data-chart-point']);
    assert.equal(r.root.findAll(n => n.props.className === 'lc-selected-label').length, 0, 'default view has no overlapping SVG model labels');
    assert.equal(r.root.findAll(n => n.type === 'button' && String(n.parent?.props.className) === 'lc-legend').length, drawn.length, 'every plotted model has a compact reachable legend action');
    const missing = byAttr(r, 'data-chart-missing').map(textOf).join('');
    for (const row of rows) {
      const [x, y] = LEADERBOARD_AXES[axes].pick(row);
      if (x == null || y == null) assert.ok(missing.includes(row.model), `${axes}: ${row.model} listed as Unknown, not drawn at 0`);
      else assert.ok(drawn.includes(row.key), `${axes}: ${row.model} plotted`);
    }
    assert.equal(drawn.length + (missing ? missing.split(', ').length : 0), rows.length, `${axes}: every table row is accounted for, no extra`);
    r.unmount();
  }
});

await provesAsync({ claim: 'ledger.leaderboard_visual', id: 'v6666.g.selection_syncs_table', evidence: 'production-mount', sourceRef: 'HubLedgerEvidence Leaderboard (picked shared by chart + table)' }, async () => {
  const r = await ledger('Leaderboard');
  assert.equal(byAttr(r, 'data-ledger-panel', 'leaderboard-visual').length, 1, 'the visual sits beside the exact table');
  const points = byAttr(r, 'data-chart-point');
  const rows = byAttr(r, 'data-lb-row');
  assert.ok(points.length >= 1 && rows.length >= points.length);
  const key = points[0].props['data-chart-point'];
  await act(async () => { points[0].props.onClick(); });
  assert.equal(byAttr(r, 'data-lb-row', key)[0].props['data-lb-selected'], 'yes', 'selecting a point highlights its table row');
  await act(async () => { byAttr(r, 'data-lb-row', key)[0].props.onClick(); });
  assert.ok(!String(byAttr(r, 'data-chart-point', key)[0].props.className).includes('is-selected'), 'and the table deselects the point');
  r.unmount();
});

await provesAsync({ claim: 'ledger.pricing_visual', id: 'v6666.g.pricing_views_honest_units', evidence: 'production-mount', sourceRef: 'LedgerCharts.PriceCompareChart / CreativeUnitCharts ← PublishedPricingView rows' }, async () => {
  const r = await ledger('Published Pricing');
  const tableRows = byAttr(r, 'data-price-row').map(n => n.props['data-price-row']);
  for (const basis of ['input', 'output', 'cached']) {
    await act(async () => { byAttr(r, 'data-pp-basis')[0].props.onChange({ target: { value: basis } }); });
    const bars = byAttr(byAttr(r, 'data-ledger-chart', 'pricing')[0], 'data-chart-bar').map(n => n.props['data-chart-bar']);
    assert.ok(bars.every(b => tableRows.includes(b)), `${basis}: every bar is a row of the table (same filtered data)`);
    const missing = byAttr(byAttr(r, 'data-ledger-chart', 'pricing')[0], 'data-chart-missing').map(textOf).join('');
    assert.equal(bars.length + (missing ? missing.split(', ').length : 0), tableRows.length, `${basis}: Unknown rates are listed, never drawn as $0`);
  }
  const textBars = byAttr(byAttr(r, 'data-ledger-chart', 'pricing')[0], 'data-chart-bar').map(n => String(n.props['data-chart-bar']));
  assert.ok(!textBars.some(b => /image|veo|imagen/.test(b)), 'no creative model on a text-token axis');
  const units = byAttr(r, 'data-creative-unit').map(n => n.props['data-creative-unit']);
  assert.ok(units.includes('per image'), 'image models charted per image');
  if (units.includes('per second of video')) assert.ok(byAttr(byAttr(r, 'data-creative-unit', 'per second of video')[0], 'data-chart-bar').every(n => /veo|video|^wan2\.7-(?:t2v|i2v|r2v|videoedit):/.test(n.props['data-chart-bar'])), 'only video models are charted per second (v6.6.6.8: xAI Imagine video now priced), separately');
  r.unmount();
});

await provesAsync({ claim: 'ledger.owner_evidence_detail', id: 'v6667.led.labeled_and_detail', evidence: 'production-mount', sourceRef: 'HubLedgerEvidence.LeaderboardView → LedgerCharts.LeaderboardScatter' }, async () => {
  const r = await ledger('Leaderboard');
  const plot = byAttr(r, 'data-ledger-chart', 'leaderboard')[0];
  const labels = plot.findAll(n => n.type === 'button' && n.parent?.props.className === 'lc-legend').map(textOf);
  assert.ok(labels.some(label => label.includes('kimi-k3')), 'compact selectable legend identifies every model without default label collisions');
  const point = byAttr(r, 'data-chart-point')[0];
  await act(async () => { point.props.onKeyDown({ key: 'Enter', preventDefault: () => {} }); });
  assert.equal(plot.findAll(n => n.props.className === 'lc-selected-label').length, 1, 'only the selected mark gets a direct SVG label');
  assert.equal(byAttr(r, 'data-lb-detail').length, 1);
  assert.match(textOf(byAttr(r, 'data-lb-detail')[0]), /observed tasks/);
  r.unmount();
});

await provesAsync({ claim: 'pricing.owner_detail', id: 'v6667.led.price_filter_detail', evidence: 'production-mount', sourceRef: 'HubLedgerEvidence.PublishedPricingView → pricingProvenance.publishedTextPrices' }, async () => {
  const r = await ledger('Published Pricing');
  await act(async () => { byAttr(r, 'data-price-search')[0].props.onChange({ target: { value: 'gpt-6-sol' } }); });
  const row = byAttr(r, 'data-price-row')[0];
  assert.ok(String(row.props['data-price-row']).includes('gpt-6-sol'));
  await act(async () => { row.props.onKeyDown({ key: 'Enter', preventDefault: () => {} }); });
  assert.equal(byAttr(r, 'data-price-detail').length, 1);
  assert.match(textOf(byAttr(r, 'data-price-detail')[0]), /Official source/);
  r.unmount();
});

await provesAsync({claim:'ui.corrective_controls',id:'v673.pricing.runtime_after_model_tables',evidence:'production-mount',sourceRef:'PublishedPricingView rendered panel sequence'},async()=>{
 let root!:TestRenderer.ReactTestRenderer;await act(async()=>{root=TestRenderer.create(<PublishedPricingView onView={()=>{}}/>);});const sections=root.root.findAll(n=>n.type==='section').map(n=>n.props['aria-label']);const runtime=sections.indexOf('Hosted runtime and tool pricing'),changes=sections.indexOf('Recorded price changes');assert.ok(runtime>0);assert.equal(changes,runtime+1);assert.ok(root.root.findAll(n=>n.type==='tr'&&n.props['data-price-row']).length>0);await act(async()=>root.unmount());
});
finishEvidenceSuite('Ledger evidence and published pricing');
