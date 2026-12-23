// v6.8.8.3 Gate B (rewrites the v6.8.6.3 Test Lab header test): TIA has her own top-bar tab and sidebar. Proves: the nine pages
// in order and their stable ids; every current and retired view id lands on the right page (`tai-allowed` opens Abilities,
// `tai-diagnostics` opens Check-up, an unknown id opens the Companion); the sidebar lists the nine pages and marks the open
// one. (The saved-page and request redirects through the real App are proved in app-root.tsx).
// No pixels, Mac display or theme rendering is claimed (owner visual check).
import '../support/setup';
import { strict as assert } from 'node:assert';
import { act } from 'react';
import TestRenderer from 'react-test-renderer';
import { StudioSidebar } from '../../src/components/StudioSidebar';
import { destinationFor, GLOBAL_DESTINATIONS } from '../../src/globalNavigation';
import { TIA_NAV, SPACE_NAV } from '../../src/nav';
import { TIA_PAGES, TAI_SETTINGS_VIEWS, isTiaPage, resolveTestLabView, tiaPageForView, viewForTiaPage } from '../../src/utils/tai/hostBridge';
import { provesAsync, provesStatic, finishEvidenceSuite } from '../support/evidence';

globalThis.fetch = (async (input: RequestInfo | URL) => {
  const url = String(input); assert.ok(url.startsWith('/launcher/'), `no provider endpoint: ${url}`);
  const path = url.replace(/^\/launcher/, '').split('?')[0];
  if (path === '/tai/native/consent') return Response.json({ capabilities: [], standing: [] });
  if (path === '/tai/native/status') return Response.json({ mode: 'fixture', apps: {} });
  if (path === '/tai/native/receipts') return Response.json({ receipts: [] });
  return Response.json({ state: 'stopped', configured: { pythonExists: true, modelExists: true } });
}) as typeof fetch;
const settle = async (ms = 60) => { await act(async () => { await new Promise(r => setTimeout(r, ms)); }); };
type Root = TestRenderer.ReactTestRenderer;
const txt = (n: TestRenderer.ReactTestInstance | string): string => (typeof n === 'string' ? n : n.children.map(txt).join(''));
const PAGES = ['tia-companion', 'tia-today', 'tia-activity', 'tia-memory', 'tia-abilities', 'tia-voice', 'tia-mac', 'tia-desk-lab', 'tia-checkup'];

provesStatic({ claim: ['v6863.c_test_lab_nav'], id: 'v6883.b.nine_pages_and_every_old_id_lands_on_one', sourceRef: 'utils/tai/hostBridge TIA_PAGES / tiaPageForView / resolveTestLabView; nav.ts TIA_NAV; globalNavigation' }, () => {
  assert.deepEqual(TIA_PAGES.map(p => p.page), PAGES);
  assert.deepEqual(TIA_PAGES.map(p => p.label), ['Companion', 'Today', 'Activity', 'Memory', 'Abilities', 'Voice', 'System & Remote', 'Desk Lab', 'Check-up']);
  assert.deepEqual(TIA_NAV.flatMap(g => g.items.map(i => i.page)), PAGES, 'the sidebar lists the nine pages in order');
  assert.deepEqual(TIA_NAV.map(g => g.label), ['TIA', 'Settings', 'Labs']);
  assert.equal(GLOBAL_DESTINATIONS[0]!.id, 'tia', 'TIA is first in the top-bar row');
  for (const p of PAGES) { assert.ok(isTiaPage(p)); assert.equal(destinationFor(p, 'hub'), 'tia', p); }
  assert.equal(isTiaPage('hub-bench'), false);
  // each current view id → its page, and the page → its view
  for (const [view, page] of [['tai-companion', 'tia-companion'], ['tai-today', 'tia-today'], ['tai-activity', 'tia-activity'], ['tai-memory', 'tia-memory'], ['tai-capabilities', 'tia-abilities'], ['tai-voice', 'tia-voice'], ['tai-native', 'tia-mac'], ['tai-desk-lab', 'tia-desk-lab']] as const) {
    assert.equal(tiaPageForView(view), page, view); assert.equal(viewForTiaPage(page), view, page);
  }
  assert.equal(viewForTiaPage('tia-checkup'), null, 'Check-up is the models lens, not a Test Lab view');
  assert.equal(viewForTiaPage('hub-bench'), null);
  for (const v of TAI_SETTINGS_VIEWS) assert.ok(PAGES.includes(tiaPageForView(v.id)), `${v.id} has a page`);
  // retired ids
  assert.equal(tiaPageForView('tai-allowed'), 'tia-abilities', 'What TIA may do without asking is part of Abilities');
  assert.equal(resolveTestLabView('tai-allowed'), 'tai-capabilities');
  assert.equal(tiaPageForView('tai-tuning'), 'tia-voice'); assert.equal(tiaPageForView('tai-personality'), 'tia-voice'); assert.equal(tiaPageForView('tai-appearance'), 'tia-voice');
  assert.equal(tiaPageForView('tai-diagnostics'), 'tia-checkup');
  assert.equal(SPACE_NAV.hub.flatMap(g => g.items).some(i => i.page === 'hub-test-lab'), false, 'Test Lab left the Hub');
  assert.deepEqual(SPACE_NAV.hub.find(g => g.label === 'Labs')!.items.map(i => i.page), ['hub-bench', 'hub-decision-lab']);
});

provesStatic({ claim: ['v6863.c_test_lab_nav'], id: 'v6883.b.an_unknown_or_empty_id_opens_the_companion', sourceRef: 'utils/tai/hostBridge tiaPageForView' }, () => {
  for (const unknown of ['senses-planned', '', null, undefined, 'nonsense']) assert.equal(tiaPageForView(unknown as never), 'tia-companion', 'an unknown id never 404s');
});

const mountSide = async (page: string, nav: string[]): Promise<Root> => {
  let r!: Root;
  await act(async () => { r = TestRenderer.create(<StudioSidebar space="hub" page={page} compareMode="t2i" destination="tia" onNavigate={p => { nav.push(p); }} />); });
  return r;
};
await provesAsync({ claim: ['v6863.c_test_lab_nav'], id: 'v6883.b.sidebar_lists_her_nine_pages_and_opens_them', evidence: ['production-mount', 'production-callsite'], sourceRef: 'StudioSidebar destination=tia → TIA_NAV → onNavigate(tia-…)' }, async () => {
  const nav: string[] = [];
  const r = await mountSide('tia-today', nav);
  try {
    const items = r.root.findAll(n => typeof n.type === 'string' && String(n.props.className ?? '').split(' ').includes('nav-item'));
    assert.deepEqual(items.map(i => txt(i).replace(/^[^A-Za-z]+/, '').trim()), ['Companion', 'Today', 'Activity', 'Memory', 'Abilities', 'Voice', 'System & Remote', 'Desk Lab', 'Check-up']);
    assert.deepEqual(items.filter(i => i.props['aria-current'] === 'page').map(i => txt(i).replace(/^[^A-Za-z]+/, '').trim()), ['Today'], 'the open page is marked, and only it');
    assert.deepEqual(r.root.findAll(n => typeof n.type === 'string' && String(n.props.className ?? '').split(' ').includes('sidebar-label')).map(txt), ['TIA', 'Settings', 'Labs']);
    for (const it of items) await act(async () => it.props.onClick({ currentTarget: { getBoundingClientRect: () => ({ left: 0, top: 0, width: 1, height: 1 }) }, clientX: 0, clientY: 0 }));
    assert.deepEqual(nav, PAGES, 'each row opens its own page id');
  } finally { await act(async () => r.unmount()); }
});

finishEvidenceSuite('v6.8.8.3 Gate B — TIA\'s own tab: navigation (no pixels, Mac display or theme rendering claimed)');
