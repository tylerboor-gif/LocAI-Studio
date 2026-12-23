// v6.6.6.8 NM-01 / LB-01 — New Models cards keep every region bounded;
// the Leaderboard evidence map is owner-sizable without touching its data.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { act } from 'react';
import TestRenderer from 'react-test-renderer';
import { NewModelsSpace } from '../../src/components/NewModelsSpace';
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

await provesAsync({ claim: 'ui.new_models_containment', id: 'v6668.nm.card_regions_bounded', evidence: 'production-mount', sourceRef: 'NewModelsSpace model card regions (head → steps → actions → sentence → facts)' }, async () => {
  __resetDiscoveriesForTests();
  const ugly = 'gemini-9.9-ultra-experimental-preview-long-context-multimodal-native-audio-thinking-2026-12-31-rc2';
  assert.ok(ugly.length > 80);
  recordRawCatalog('gemini', [ugly, 'veo-9.9-generate-preview-extremely-long-video-model-identifier-for-layout-testing']);
  let r!: R;
  await act(async () => { r = TestRenderer.create(<NewModelsSpace />); });
  /* v6.8.8.12 s2B (0.3): a closed "other models" fold draws nothing until opened. */
  await act(async () => { byAttr(r, 'data-nm-nonchat').filter(n => typeof n.type === 'string')[0]?.findAll(n => n.type === 'button' && n.props.className === 'ui-disclosure-button')[0]?.props.onClick(); });
  const cards = byAttr(r, 'data-discovery').filter(n => n.type === 'article' && /ultra|veo/.test(String(n.props['data-discovery'])));
  assert.equal(cards.length, 2);
  for (const c of cards) {
    assert.ok(c.children.every(x => typeof x !== 'string'), 'no loose text flows at card level');
    const name = c.findAll(n => n.type === 'h4')[0];
    assert.match(textOf(name), /^(gemini-9\.9-ultra|veo-9\.9)/, 'the full exact id is the card name, wrapped rather than cut');
    assert.equal(name.props.className, 'nm-entry-name');
    assert.equal(c.findAll(n => n.type === 'ol' && n.props.className === 'nm-steps').length, 1, 'one stepper');
    assert.equal(c.findAll(n => typeof n.type === 'string' && n.props['data-nm-facts'] !== undefined).length, 1, 'one facts table');
    assert.equal(c.findAll(n => n.type === 'button' && /ui-button--primary/.test(String(n.props.className))).length, 1, 'one primary action stays in its own row');
  }
  assert.match(String(cards[0].props.className), /ui-surface/);
  await act(async () => { r.unmount(); });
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
