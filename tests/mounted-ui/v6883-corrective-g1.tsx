// v6.8.8.3 corrective G1, mounted: on every page of TIA's stage the Companion's settings are portaled into the app's right
// rail (the node App hands down as `settingsRailEl`: `.project-settings-rail-host`), never into an in-stage
// `aside.taui-rail-session`, which, with no portal target, pushed the orb and the composer over the transcript. The real stage
// page (TestLab hosted as App hosts it). The App side (the rail host exists on every one of these pages) is in app-root.tsx.
// jsdom has no layout and the repo has no browser layout harness for the app, so the overlap at 1,440 px and 1,100 px is checked
// by its structural cause: the stage holds no settings column at either window width. $0, no network.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { TestLab } from '../../src/pages/TestLab';
import TaiAppHost from '../../src/components/TaiAppHost';
import { idbPutStrict } from '../../src/utils/idb';
import { TIA_PAGES, isTiaPage, viewForTiaPage } from '../../src/utils/tai/hostBridge';
import { provesAsync, finishEvidenceSuite } from '../support/evidence';

globalThis.fetch = (async (input: RequestInfo | URL) => {
  const u = String(input);
  if (/^\/launcher\/tai\/remote\/(inbox|stop)\b/.test(u)) return Response.json({ enabled: false, item: null, seq: 0 });
  if (/^\/launcher\/tai\/(activity|triggers)/.test(u)) return Response.json(/triggers/.test(u) ? { triggers: [], runs: [], pending: [], loadError: null, now: 0 } : { entries: [], retention: '1-year' });
  assert.ok(u.startsWith('/launcher/'), 'no provider endpoint');
  return Response.json({ state: 'stopped', configured: { pythonExists: true, modelExists: true } });
}) as typeof fetch;
const settle = async (ms = 600) => { await act(async () => { await new Promise(r => setTimeout(r, ms)); }); };
const STAGE_PAGES = TIA_PAGES.filter(t => isTiaPage(t.page) && t.page !== 'tia-checkup').map(t => t.page as string);

async function mountStage(page: string, view: string, withRail: boolean) {
  const host = document.createElement('div'), rail = document.createElement('div'), usage = document.createElement('div');
  rail.className = 'project-settings-rail-host'; document.body.append(host, rail, usage);
  const root = createRoot(host);
  // As App mounts them: the stage page publishes where it is (hostedTai), and the one app-shell TaiAppHost draws into it.
  const nav = async () => { throw Error('No automatic navigation'); };
  await act(async () => root.render(<>
    <TestLab active settingsRailEl={withRail ? rail : null} usageRailEl={usage} view={view} onView={() => {}} onNavigate={nav} hostedTai />
    <TaiAppHost route={page as never} space={'hub' as never} onNavigate={nav} />
  </>));
  await settle();
  return { host, rail, close: async () => { await act(async () => root.unmount()); host.remove(); rail.remove(); usage.remove(); } };
}
const setWidth = async (w: number) => { (window as unknown as { innerWidth: number }).innerWidth = w; await act(async () => { window.dispatchEvent(new Event('resize')); }); await settle(40); };

await provesAsync({ claim: undefined as never, id: 'v6883.g1.every_tia_stage_page_puts_her_settings_in_the_right_rail_and_none_in_the_stage', evidence: ['production-mount'], sourceRef: 'TestLab (hostedTai) → TaiCompanion renderSettings into settingsRailEl; no aside.taui-rail-session when the rail node is given' }, async () => {
  assert.ok(STAGE_PAGES.length >= 8, `the stage pages: ${STAGE_PAGES.join(', ')}`);
  await idbPutStrict('test-lab:experiments:v1', JSON.stringify([{ id: 'tai-companion', status: 'experiment', note: '', updatedAt: 0 }]));
  const priorWidth = window.innerWidth;
  try {
    for (const page of STAGE_PAGES) {
      const view = viewForTiaPage(page)!;
      assert.ok(view, `${page} has a view`);
      for (const width of [1440, 1100]) {
        await setWidth(width);
        const m = await mountStage(page, view, true);
        try {
          assert.equal(m.host.querySelectorAll('aside.taui-rail-session').length, 0, `${page} @ ${width}: no settings column inside the stage`);
          assert.equal(m.host.querySelectorAll('[data-tai-contextual-settings]').length, 0, `${page} @ ${width}: her settings are not drawn in the stage`);
          if (page === 'tia-companion') {
            assert.ok(m.rail.querySelector('[data-tai-contextual-settings]'), `${page} @ ${width}: the Companion's settings are in the right rail host`);
            assert.ok(m.host.querySelector('[data-taui-settings="contextual"]'), 'the stage keeps its own contextual controls');
          }
        } finally { await m.close(); }
      }
    }
    // The cause, kept honest: with no rail node (what App handed down before this fix) the same page draws the column in the stage.
    await setWidth(1100);
    const bare = await mountStage('tia-companion', 'tai-companion', false);
    try { assert.ok(bare.host.querySelector('aside.taui-rail-session'), 'without a rail node the Companion falls back to an in-stage settings column'); }
    finally { await bare.close(); }
  } finally { await setWidth(priorWidth); }
});

await finishEvidenceSuite();
