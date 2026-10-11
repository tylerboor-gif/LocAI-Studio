// v6.6.6.8 NM-01 / LB-01 — New Models cards keep every region bounded;
// the Leaderboard evidence map is owner-sizable without touching its data.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { act } from 'react';
import TestRenderer from 'react-test-renderer';
import { NewModelsIndicator } from '../../src/components/NewModelsIndicator';
import { recordRawCatalog, __resetDiscoveriesForTests } from '../../src/utils/modelDiscovery';
import { HubGlobalLedger } from '../../src/components/HubGlobalLedger';
import { BannerSlot } from '../../src/components/TipsSlot';
import { recordExecution, recordOutcome } from '../../src/utils/telemetry';
import { provesAsync, finishEvidenceSuite } from '../support/evidence';

globalThis.fetch = async () => { throw new Error('no network'); };
type R = TestRenderer.ReactTestRenderer; type N = TestRenderer.ReactTestInstance;
const textOf = (n: N | string): string => typeof n === 'string' ? n : n.children.map(textOf).join('');
const byAttr = (r: R | N, attr: string, v?: string) => ('root' in r ? r.root : r).findAll(n => typeof n.type === 'string' && !!n.props && n.props[attr] !== undefined && (v === undefined || n.props[attr] === v));
const settle = () => act(async () => { await new Promise(res => setTimeout(res, 30)); });

await provesAsync({ claim: 'ui.new_models_containment', id: 'v6668.nm.card_regions_bounded', evidence: 'production-mount', sourceRef: 'NewModelsIndicator nm-card regions (id → meta → chips → facts → actions)' }, async () => {
  __resetDiscoveriesForTests();
  const ugly = 'gemini-9.9-ultra-experimental-preview-long-context-multimodal-native-audio-thinking-2026-12-31-rc2';
  assert.ok(ugly.length > 80);
  recordRawCatalog('gemini', [ugly, 'veo-9.9-generate-preview-extremely-long-video-model-identifier-for-layout-testing']);
  let r!: R;
  await act(async () => { r = TestRenderer.create(<NewModelsIndicator onRoute={() => {}} />); });
  await act(async () => { r.root.findAll(n => n.type === 'button' && n.props['aria-haspopup'] === 'dialog')[0].props.onClick(); });
  const cards = byAttr(r, 'data-discovery');
  assert.equal(cards.length, 2);
  for (const c of cards) {
    const regions = c.children.filter((x): x is N => typeof x !== 'string').map(x => x.props['data-nm-region']);
    assert.deepEqual(regions, ['id', 'meta', 'chips', 'facts', 'actions'], 'intentional regions, in order, and nothing else at card level');
    assert.ok(c.children.every(x => typeof x !== 'string'), 'no loose text flows at card level');
    const id = byAttr(c, 'data-nm-region', 'id')[0];
    assert.equal(id.props.title, textOf(id), 'the full exact id is available as a title');
    const facts = byAttr(c, 'data-nm-region', 'facts')[0];
    assert.equal(facts.props.title, textOf(facts), 'long facts keep their full text accessible');
    const actions = byAttr(c, 'data-nm-region', 'actions')[0];
    assert.deepEqual(actions.findAll(n => n.type === 'button').map(textOf), ['Dismiss', 'Learn & Integrate'], 'both actions stay in their own region');
  }
  assert.match(String(cards[0].props.className), /nm-card/);
  /* v6.6.6.9 WS-H — every truncatable region carries its full text. */
  for (const c of cards) { const meta = byAttr(c, 'data-nm-region', 'meta')[0]; assert.match(String(meta.props.title), /first seen/, 'metadata exposes its full text'); }
  r.unmount();
});

function seed(provider: string, model: string, n: number, ok: number) {
  for (let i = 0; i < n; i++) {
    const e = recordExecution({ surface: 'hub', provider, model, usd: 0.02, spendClassification: 'settled', taskClass: 'lb', jobId: 'lb' } as never);
    recordOutcome({ executionIds: [e.id], status: i < ok ? 'succeeded' : 'failed', firstPass: i < ok, verifier: i < ok ? 'passed' : 'failed', repairRounds: 0, taskClass: 'lb', jobId: 'lb' } as never);
  }
}
seed('kimi', 'kimi-k3', 9, 7); seed('xai', 'grok-4.7', 4, 4); seed('anthropic', 'claude-sonnet-5', 6, 5);

await provesAsync({ claim: 'ui.leaderboard_size', id: 'v6668.lb.size_changes_bounds_not_data', evidence: 'production-mount', sourceRef: 'HubLedgerEvidence Leaderboard Size ← LEADERBOARD_SIZES (localStorage preference)' }, async () => {
  localStorage.removeItem('locai:ui:leaderboard-size');
  let r!: R;
  await act(async () => { r = TestRenderer.create(<><BannerSlot /><HubGlobalLedger /></>); }); await settle();
  await act(async () => { r.root.findAll(n => n.type === 'button' && textOf(n) === 'Leaderboard')[0].props.onClick(); }); await settle();
  const snapshot = () => ({
    size: byAttr(r, 'data-chart-size')[0].props['data-chart-size'],
    viewBox: byAttr(r, 'data-chart-size')[0].props.viewBox,
    points: byAttr(r, 'data-chart-point').map(n => n.props['data-chart-point']).sort(),
    rows: byAttr(r, 'data-lb-row').map(n => n.props['data-lb-row']),
  });
  const std = snapshot();
  assert.equal(std.size, 'standard', 'Standard by default');
  const heights: number[] = [];
  for (const size of ['compact', 'expanded', 'standard']) {
    await act(async () => { byAttr(r, 'data-lb-size')[0].props.onChange({ target: { value: size } }); }); await settle();
    const s = snapshot();
    assert.equal(s.size, size);
    heights.push(Number(s.viewBox.split(' ')[3]));
    assert.deepEqual(s.points, std.points, `${size}: same plotted models`);
    assert.deepEqual(s.rows, std.rows, `${size}: same table rows, same order`);
  }
  assert.ok(heights[0] < heights[2] && heights[2] < heights[1], 'compact < standard < expanded');
  assert.ok(heights[0] >= 220 && heights[0] <= 260 && heights[1] >= 480 && heights[1] <= 560 && heights[2] >= 320 && heights[2] <= 380, 'within the planned bounds');
  await act(async () => { byAttr(r, 'data-lb-size')[0].props.onChange({ target: { value: 'expanded' } }); });
  assert.equal(localStorage.getItem('locai:ui:leaderboard-size'), 'expanded', 'persisted locally as a UI preference');
  r.unmount();
  await act(async () => { r = TestRenderer.create(<><BannerSlot /><HubGlobalLedger /></>); }); await settle();
  await act(async () => { r.root.findAll(n => n.type === 'button' && textOf(n) === 'Leaderboard')[0].props.onClick(); }); await settle();
  assert.equal(byAttr(r, 'data-chart-size')[0].props['data-chart-size'], 'expanded', 'the preference survives a remount');
  r.unmount();
});

finishEvidenceSuite('v6.6.6.8 NM-01 / LB-01 — card containment + evidence-map size');
