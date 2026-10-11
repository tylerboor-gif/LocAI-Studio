// v6.6.6.4 reissue — Global Ledger visual containment, on the mounted Ledger.
import '../support/setup';
import { BannerSlot } from '../../src/components/TipsSlot';
import { strict as assert } from 'node:assert';
import { act } from 'react';
import TestRenderer from 'react-test-renderer';
import { HubGlobalLedger } from '../../src/components/HubGlobalLedger';
import { recordExecution, recordOutcome } from '../../src/utils/telemetry';
import { modelRoster } from '../../src/utils/hubRoster';
import { PRICE_SOURCES } from '../../src/utils/pricingProvenance';
import { provesAsync, finishEvidenceSuite } from '../support/evidence';

globalThis.fetch = async () => { throw new Error('no network'); };
for (let i = 0; i < 3; i++) { const e = recordExecution({ surface: 'hub', provider: 'kimi', model: 'kimi-k3', usd: 0.01, spendClassification: 'settled', taskClass: 'docs' } as never); recordOutcome({ executionIds: [e.id], status: 'succeeded', firstPass: true, taskClass: 'docs' } as never); }
type N = TestRenderer.ReactTestInstance;
const textOf = (n: N | string): string => typeof n === 'string' ? n : n.children.map(textOf).join('');
const settle = () => act(async () => { await new Promise(res => setTimeout(res, 30)); });
async function open(tab: string) {
  let r!: TestRenderer.ReactTestRenderer;
  await act(async () => { r = TestRenderer.create(<><BannerSlot /><HubGlobalLedger /></>); }); await settle();
  await act(async () => { r.root.findAll(n => n.type === 'button' && n.props.role === 'tab' && textOf(n) === tab)[0].props.onClick(); }); await settle();
  return r;
}
/** Every direct child of the view root is the tab bar, a panel, or a contained table — never loose text. */
function assertContained(root: N, label: string) {
  for (const c of root.children) {
    if (typeof c === 'string') { assert.equal(c.trim(), '', `${label}: loose text on the backdrop`); continue; }
    const cls = String(c.props.className ?? '');
    if (typeof c.type === 'function' && (c.type as { name: string }).name === 'LedgerTabs') continue;   // the tab bar component
    assert.ok(/\bmr-tabs\b|\bledger-panel\b|\bll-table-wrap\b/.test(cls), `${label}: "${cls}" is not an intentional surface`);
  }
}

await provesAsync({ claim: 'ledger.containment', id: 'v6664r.w.pricing_contained', evidence: 'production-mount', sourceRef: 'src/components/HubLedgerEvidence.tsx PublishedPricingView' }, async () => {
  const r = await open('Published Pricing');
  const root = r.root.findAll(n => n.props?.['data-ledger-view'] === 'pricing' && typeof n.type === 'string')[0];
  assertContained(root, 'pricing');
  const services=r.root.findAll(n=>n.type==='details'&&n.props.className==='pp-service-group');assert.equal(services.length,7,'service disclosures are distinct from clamped provider notes');assert.ok(services.every(n=>n.findAllByType('summary').length===1),'service headings remain available when expanded');
  const cards = r.root.findAll(n => typeof n.type === 'string' && n.props['data-price-source'] !== undefined);
  assert.ok(cards.every(c => c.parent?.props.className === 'pp-sources'), 'source cards live in the contained grid');
  const longNotes = PRICE_SOURCES.filter(s => (s.notes ?? '').length > 140).length;
  assert.equal(r.root.findAll(n => n.type === 'details' && n.props.className === 'pp-note-more').length, longNotes, 'every long note is clamped with the full text one click away');
  const creative = modelRoster().filter(e => e.status === 'selectable' && e.kinds.every(k => k === 'image' || k === 'video' || k === 'audio'));
  const unitRows = r.root.findAll(n => typeof n.type === 'string' && n.props['data-unit-row'] !== undefined);
  assert.equal(unitRows.length, creative.length, 'image/video/audio services are table rows, not a loose list');
  assert.ok(unitRows.every(u => /per second|per image|per video|audio tokens|image tokens/.test(textOf(u))), 'each shows its own billing unit (v6.6.6.8: OpenAI image tokens; v6.6.6.9: Z.ai CogVideoX-3 per video)');
  assert.equal(r.root.findAll(n => n.type === 'ul' && String(n.parent?.props.className ?? '').includes('pp-units')).length, 0, 'the loose bullet list is gone');
  r.unmount();
});

await provesAsync({ claim: 'ledger.containment', id: 'v6664r.w.leaderboard_contained', evidence: 'production-mount', sourceRef: 'src/components/HubLedgerEvidence.tsx LeaderboardView' }, async () => {
  const r = await open('Leaderboard');
  const root = r.root.findAll(n => n.props?.['data-ledger-view'] === 'leaderboard' && typeof n.type === 'string')[0];
  assertContained(root, 'leaderboard');
  const need = r.root.findAll(n => n.type === 'select' && n.props['data-lb-need'] !== undefined)[0];
  await act(async () => { need.props.onChange({ target: { value: 'write' } }); }); await settle();
  assertContained(r.root.findAll(n => n.props?.['data-ledger-view'] === 'leaderboard' && typeof n.type === 'string')[0], 'leaderboard with gate note');
  r.unmount();
});

finishEvidenceSuite('v6.6.6.4 reissue — Global Ledger containment');
