// v6.8.6.3 Stage 2 Gate C — Test Lab's header is TAI's settings home: TAI Companion · TAI Voice · What TIA can do · TAI
// Activity · TAI Diagnostics · Native capabilities. Mounted in the real Test Lab page (scripted launcher). Proves: one
// selected pill and no placeholders; each settings pill opens its area in the same settings slot; the retired "TAI
// Tuning" id and saved navigation map to the new pills; Native capabilities is the ONE shared component, now in Test Lab,
// with Decision Lab handing off to it; Personality stays reachable from the siderail's Conversation style; the pill row
// never wraps and scrolls inside itself. No pixels, Mac display or theme rendering is claimed (owner visual check).
import '../support/setup';
import { strict as assert } from 'node:assert';
import { readFileSync } from 'node:fs';
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { TestLab } from '../../src/pages/TestLab';
import { BannerSlot } from '../../src/components/TipsSlot';
import { idbPutStrict } from '../../src/utils/idb';
import { requestTestLabView, resolveTestLabView, settingsAreaFor, TAI_SETTINGS_VIEWS } from '../../src/utils/tai/hostBridge';
import { provesAsync, provesStatic, finishEvidenceSuite } from '../support/evidence';

globalThis.fetch = (async (input: RequestInfo | URL) => {
  const url = String(input); assert.ok(url.startsWith('/launcher/'), `no provider endpoint: ${url}`);
  const path = url.replace(/^\/launcher/, '').split('?')[0];
  if (path === '/tai/native/consent') return Response.json({ capabilities: [], standing: [] });
  if (path === '/tai/native/status') return Response.json({ mode: 'fixture', apps: {} });
  if (path === '/tai/native/receipts') return Response.json({ receipts: [] });
  return Response.json({ state: 'stopped', configured: { pythonExists: true, modelExists: true } });
}) as typeof fetch;
const g = globalThis as { getComputedStyle?: (el: Element) => unknown };
if (typeof g.getComputedStyle !== 'function') g.getComputedStyle = (el: Element) => ({ display: (el as HTMLElement).closest?.('[hidden]') ? 'none' : 'block', visibility: 'visible', getPropertyValue: () => '' });
const settle = async (ms = 60) => { await act(async () => { await new Promise(r => setTimeout(r, ms)); }); };
const click = async (el: Element | null | undefined) => { assert.ok(el, 'element to click'); await act(async () => { (el as HTMLElement).click(); }); await settle(); };

provesStatic({ claim: ['v6863.c_test_lab_nav'], id: 'v6863.c.retired_ids_and_deep_links_map', sourceRef: 'utils/tai/hostBridge resolveTestLabView / settingsAreaFor / TAI_SETTINGS_VIEWS' }, () => {
  /* v6.8.8 Gate A item 9 (Ty's ruling, 11-22): her spaces read TIA; it replaces Gate T's "places keep TAI". */ 
  assert.deepEqual(TAI_SETTINGS_VIEWS.map(v => v.name), ['Today', 'TIA Voice', 'What TIA can do', 'TIA Activity', 'What TIA may do without asking', 'Native capabilities', 'Desk Lab']);
  assert.equal(resolveTestLabView('tai-diagnostics'), null, 'v6.8.7.2 D9: TAI Diagnostics is retired; its links open Decision Lab › Health (insights/labNav)');
  assert.equal(resolveTestLabView('tai-desk-lab'), 'tai-desk-lab');
  assert.equal(resolveTestLabView('tai-tuning'), 'tai-voice', 'the retired TAI Tuning pill lands on TAI Voice');
  assert.equal(resolveTestLabView('tai-personality'), 'tai-voice'); assert.equal(resolveTestLabView('tai-appearance'), 'tai-voice');
  assert.equal(resolveTestLabView('tai-companion'), 'tai-companion');
  assert.equal(resolveTestLabView('senses-planned'), null, 'an unknown id never 404s: the caller keeps its default');
  assert.equal(settingsAreaFor('tai-native'), 'native'); assert.equal(settingsAreaFor('tai-companion'), null);
});

await provesAsync({ claim: ['v6863.c_test_lab_nav'], id: 'v6863.c.header_pills_open_their_areas_and_navigation_is_saved', evidence: ['production-mount', 'production-callsite'], sourceRef: 'TestLab TEST_LAB_TABS → TestLabShell → TaiAppHost portal(TaiTuningWorkspace area=facts.settingsArea) · NativeCapabilitiesLab · loadTestLabView/saveTestLabView' }, async () => {
  await idbPutStrict('test-lab:experiments:v1', JSON.stringify([{ id: 'tai-companion', status: 'experiment', note: '', updatedAt: 0 }]));
  localStorage.setItem('test-lab:view:v1', 'tai-tuning');   // saved by an earlier build
  const host = document.createElement('div'), rail = document.createElement('div'), usage = document.createElement('div'); document.body.append(host, rail, usage);
  let root = createRoot(host); let isActive = true;
  const page = () => <><BannerSlot /><TestLab active={isActive} settingsRailEl={rail} usageRailEl={usage} onNavigate={async () => { throw Error('No automatic navigation'); }} /></>;
  try {
    await act(async () => root.render(page())); await settle(150);
    const nav = host.querySelector('.studio-banner [data-page-header-nav="test-lab"]')!;
    /* v6.8.8 Gate A item 9 (Ty's ruling, 11-22): her spaces read TIA; it replaces Gate T's "places keep TAI". */ 
    assert.deepEqual([...nav.querySelectorAll('[data-tl-experiment]')].map(b => b.textContent), ['TIA Companion', 'Today', 'TIA Voice', 'What TIA can do', 'TIA Activity', 'What TIA may do without asking', 'Native capabilities', 'Desk Lab'] /* v6.8.7.4 Gate 6: Today first, and the one page of what TAI may do without asking */);
    assert.equal(nav.querySelector('[aria-selected="true"]')!.getAttribute('data-tl-experiment'), 'tai-voice', 'saved "TAI Tuning" opens TAI Voice');
    assert.equal(nav.querySelectorAll('[aria-selected="true"]').length, 1);
    assert.ok(!/TAI Tuning|Personality|Appearance|planned/i.test(nav.textContent!), 'retired and placeholder pills are gone');
    assert.equal(host.querySelector('[data-ttune-area], .is-planned'), null, 'no second area row, no placeholders');
    assert.equal(host.querySelector('[data-tai-tuning]')!.getAttribute('data-ttune-view'), 'voice');
    assert.ok(host.querySelector('[data-tai-tuning] [data-tai-voice-engines-home]'), 'Voice engines live in TAI Voice');
    assert.equal(document.querySelector('[data-tai-voice-engines-fold]'), null, 'and not also in the siderail');
    for (const [id, area, mark] of [['tai-capabilities', 'capabilities', null], ['tai-activity', 'activity', null], ['tai-native', 'native', '[data-native-capabilities]']] as const) {
      await click(nav.querySelector(`[data-tl-experiment="${id}"]`)); await settle(80);
      const ws = host.querySelector('[data-tai-tuning]')!;
      assert.equal(ws.getAttribute('data-ttune-view'), area, `${id} → ${area}`);
      if (mark) assert.ok(ws.querySelector(mark), `${id} shows its panel`);
      assert.equal(host.querySelectorAll('[data-tai-tuning]').length, 1, 'one settings view at a time');
    }
    assert.equal(host.querySelectorAll('[data-native-capabilities]').length, 1, 'Native capabilities: one component');
    assert.equal(localStorage.getItem('test-lab:view:v1'), 'tai-native', 'navigation is saved');
    await click(nav.querySelector('[data-tl-experiment="tai-desk-lab"]'));
    assert.ok(host.querySelector('[data-desk-lab]'), 'Desk Lab has its own mounted view');
    assert.equal(host.querySelector('[data-tai-tuning]')?.getAttribute('data-ttune-view'), 'desk-lab');
    assert.equal(host.querySelectorAll('[data-tai-tuning]').length, 1, 'one selected settings view');
    assert.equal(nav.querySelectorAll('[aria-selected="true"]').length, 1);
    assert.equal(localStorage.getItem('test-lab:view:v1'), 'tai-desk-lab');
    // The companion: Personality is chosen from the siderail (Conversation style); saved appearance is in the left pane.
    await click(nav.querySelector('[data-tl-experiment="tai-companion"]')); await settle(150);
    assert.equal(host.querySelector('[data-tai-tuning]'), null);
    assert.ok(host.querySelector('[data-tai-behavior-fold]') || rail.querySelector('[data-tai-behavior-fold]'), 'Personality stays one tap away: Conversation style');
    assert.ok(host.querySelector('[data-taui-visual-controls] [data-tai-saved-appearance]'), 'Saved appearance is in the TAI Experiment left pane');
    // A restart (remount) restores the last view; Decision Lab's "Open Native capabilities in Test Lab" request wins.
    await act(async () => root.unmount()); root = createRoot(host);
    requestTestLabView('tai-native');
    await act(async () => root.render(page())); await settle(150);
    assert.equal(host.querySelector('[data-page-header-nav="test-lab"] [aria-selected="true"]')!.getAttribute('data-tl-experiment'), 'tai-native', 'the hand-off from Decision Lab');
    assert.ok(host.querySelector('[data-tai-tuning] [data-native-capabilities]'));
  } finally { isActive = false; await act(async () => root.unmount()); host.remove(); rail.remove(); usage.remove(); localStorage.removeItem('test-lab:view:v1'); }
});

provesStatic({ claim: ['v6863.c_test_lab_nav'], id: 'v6863.c.native_moved_not_copied_and_pills_never_wrap', sourceRef: 'src/pages/DecisionLab.tsx · src/App.tsx · src/styles/76-v6863-stage1.css' }, () => {
  const lab = readFileSync('src/pages/DecisionLab.tsx', 'utf8'), app = readFileSync('src/App.tsx', 'utf8'), css = readFileSync('src/styles/76-v6863-stage1.css', 'utf8');
  assert.doesNotMatch(lab, /<NativeCapabilitiesLab/, 'Decision Lab no longer mounts its own copy');
  const health = readFileSync('src/components/insights/InsightsHealth.tsx', 'utf8');
  assert.match(health, /data-ins-open-senses[\s\S]{0,80}requestTestLabView\('tai-native'\)/, 'Decision Lab keeps a link to the new home (TAI\'s models › Health)');
  assert.match(app, /onOpenTestLabView=\{view => \{ requestTestLabView\(view\); navigate\('hub-test-lab'\); \}\}/);
  const rule = css.slice(css.indexOf('Stage 2 Gate C'));
  assert.match(rule, /\.page-header-nav\[data-page-header-nav="test-lab"\] \{ flex-wrap: nowrap; overflow-x: auto;/, 'one row that scrolls inside itself');
  assert.match(rule, /> button \{ flex: 0 0 auto; \}/);
  assert.doesNotMatch(rule, /transition|animation|scroll-behavior: smooth/, 'nothing that reduced motion would need to stop');
});

finishEvidenceSuite('v6.8.6.3 Stage 2 Gate C — Test Lab navigation consolidation (no pixels, Mac display or theme rendering claimed)');
