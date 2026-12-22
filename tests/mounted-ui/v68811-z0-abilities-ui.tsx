// v6.8.8.11 Gate Z.0, mounted on the real TestLab with its real TaiAppHost: "Where TIA looks" is in Abilities › Permissions &
// Sources, once, handed in by the host, and no longer among System & Remote's senses; Automations & Retention has the automations
// on one side, what she does on her own, the Hub jobs, the approved Shortcuts and what is kept on the other, and Advanced below.
// Two made-up cameras; no launcher, no model, no network. (How the columns stand at each width is measured in a browser:
// v688-k2-capability-rows-layout.ts.) $0.
import '../support/setup';
import { strict as assert } from 'node:assert';
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { TestLab } from '../../src/pages/TestLab';
import TaiAppHost from '../../src/components/TaiAppHost';
import { BannerSlot } from '../../src/components/TipsSlot';
import { NativeCapabilitiesLab } from '../../src/components/NativeCapabilitiesLab';
import { TaiCapabilitiesWorkspace } from '../../src/components/TaiCapabilitiesWorkspace';
import { createServer } from 'node:http';
import { createTaiServices } from '../../scripts/locai-tai-services.mjs';
import { setNativeTransportForTests, nativeEnsure } from '../../src/utils/tai/nativeClient';
import { idbPutStrict } from '../../src/utils/idb';
import { __setCameraListerForTests } from '../../src/utils/tai/senses/cameraList';
import { provesAsync, finishEvidenceSuite } from '../support/evidence';

const C = { claim: undefined as never, evidence: 'production-mount' as const };
const domWindow = document.defaultView!;
Object.assign(globalThis, { HTMLElement: domWindow.HTMLElement, Element: domWindow.Element, Node: domWindow.Node, innerWidth: 1440, innerHeight: 900 });
const g = globalThis as { getComputedStyle?: (el: Element) => unknown };
if (typeof g.getComputedStyle !== 'function') g.getComputedStyle = (el: Element) => ({ display: (el as HTMLElement).closest?.('[hidden]') ? 'none' : 'block', visibility: 'visible', getPropertyValue: () => '' });
const realFetch = globalThis.fetch;
globalThis.fetch = (async () => Response.json({ error: 'No launcher in this test' }, { status: 503 })) as typeof fetch;
__setCameraListerForTests(async () => [{ id: 'cam-1', label: 'Made-up Webcam', kind: 'built-in' }, { id: 'desk-1', label: 'Made-up Desk View', kind: 'desk-view' }]);

const settle = async (ms = 30) => { await act(async () => { await new Promise(r => setTimeout(r, ms)); }); };
const until = async (f: () => boolean, label: string) => { for (let i = 0; i < 300 && !f(); i++) await settle(20); assert.ok(f(), label); };
const q = (sel: string, w: ParentNode = document) => w.querySelector(sel) as HTMLElement | null, qa = (sel: string, w: ParentNode = document) => [...w.querySelectorAll(sel)] as HTMLElement[];
const has = (sel: string, w: ParentNode = document) => !!w.querySelector(sel);
const room = async (h: ParentNode, label: string) => {
  const tab = qa('.tai-ability-tabs [role="tab"]', h).find(t => t.textContent === label);
  assert.ok(tab, `the tab ${label}`); await act(async () => { tab.click(); }); await settle();
};
const mount = async (node: React.ReactElement) => {
  const host = document.createElement('div'); document.body.append(host); const root = createRoot(host);
  await act(async () => root.render(node)); await settle(100);
  return { host, unmount: async () => { await act(async () => root.unmount()); host.remove(); qa('.ui-popover-layer').forEach(e => e.remove()); } };
};
/** Abilities as the app gives it: the Test Lab page and the app's real TaiAppHost, with everything the host hands in. */
const abilities = async (body: (host: HTMLElement) => Promise<void>) => {
  await idbPutStrict('test-lab:experiments:v1', JSON.stringify([{ id: 'tai-companion', status: 'experiment', note: '', updatedAt: 0 }]));
  const rail = document.createElement('div'), usage = document.createElement('div'); document.body.append(rail, usage);
  const m = await mount(<><BannerSlot /><TestLab view="tai-capabilities" onView={() => {}} active settingsRailEl={rail} usageRailEl={usage} onNavigate={async () => { throw Error('No automatic navigation'); }} hostedTai /><TaiAppHost route="hub-test-lab" onNavigate={async () => { throw Error('No automatic navigation'); }} /></>);
  try { await until(() => has('.tai-ability-tabs [role="tab"]', m.host), 'Abilities is on the page'); await body(m.host); }
  finally { await m.unmount(); rail.remove(); usage.remove(); }
};

await provesAsync({ ...C, id: 'v68811.z0.abil.where_tia_looks_is_in_permissions_and_sources_once_from_the_real_host', sourceRef: 'TaiAppHost vision → TaiCapabilitiesWorkspace → TaiCapabilitiesView [data-tai-ability-group=vision] → LookSourcesSettings' }, async () => {
  await abilities(async host => {
    assert.equal(qa('[data-look-sources]', host).length, 0, 'not on Overview');
    await room(host, 'Permissions & Sources');
    await until(() => has('[data-look-sources] [data-look-source-select="desk"]', host), 'the pickers, with the cameras listed');
    assert.equal(qa('[data-look-sources]').length, 1, 'once');
    assert.ok(has('[data-tai-permission-groups] > [data-tai-ability-group="vision"] > [data-look-sources]', host), 'a source group among the others');
    assert.match(q('[data-look-sources]', host)!.textContent!, /Where TIA looks/);
    assert.match(q('[data-look-camera-count]', host)!.textContent!, /Made-up Webcam, Made-up Desk View/);
    for (const other of ['Hands & Guardrails', 'Automations & Retention', 'Overview']) { await room(host, other); assert.equal(qa('[data-look-sources]').length, 0, `not in ${other}`); }
  });
});

await provesAsync({ ...C, id: 'v68811.z0.abil.a_workspace_given_no_vision_shows_none_and_system_and_remote_no_longer_holds_it', sourceRef: 'TaiCapabilitiesView vision; NativeCapabilitiesLab' }, async () => {
  const w = await mount(<TaiCapabilitiesWorkspace first="permissions" />);
  try { await until(() => has('[data-tai-permission-groups]', w.host), 'the room'); assert.equal(has('[data-tai-ability-group="vision"]', w.host), false); }
  finally { await w.unmount(); }
  // the senses page over the real launcher routes and the fixture twins
  const tai = createTaiServices({ selfRoot: process.cwd(), envValue: (k: string) => (k === 'LOCAI_TAI_NATIVE_FIXTURE' ? '1' : undefined), platform: 'linux' });
  const server = createServer(async (req, res) => { const url = new URL(req.url || '/', 'http://127.0.0.1'); const json = (c: number, b: unknown) => { if (!res.headersSent) res.writeHead(c, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(b)); }; if (!(await tai.handle(url, req, json, res))) json(404, {}); });
  await new Promise<void>(r => server.listen(0, '127.0.0.1', () => r()));
  const port = (server.address() as { port: number }).port;
  setNativeTransportForTests(((input: string, init?: RequestInit) => realFetch(String(input).replace(/^\/launcher/, `http://127.0.0.1:${port}`), init)) as typeof fetch);
  await act(async () => { await nativeEnsure('senses'); });
  const lab = await mount(<NativeCapabilitiesLab />);
  try {
    await until(() => has('[data-capability="camera"]', lab.host), 'the senses, camera among them');
    assert.equal(has('[data-look-sources]', lab.host), false, 'the picker left this page'); assert.doesNotMatch(lab.host.textContent!, /Desk look camera/);
  } finally { await lab.unmount(); setNativeTransportForTests(null); await tai.native.shutdown(); tai.shutdown(); await new Promise<void>(r => server.close(() => r())); }
});

await provesAsync({ ...C, id: 'v68811.z0.abil.automations_stand_on_one_side_the_rest_on_the_other_and_advanced_below', sourceRef: 'TaiCapabilitiesView [data-tai-auto-split] .tai-auto-side, advanced; TaiAppHost allowed and keep' }, async () => {
  await abilities(async host => {
    await room(host, 'Automations & Retention');
    await until(() => has('[data-tai-ability-group="own"]', host) && has('[data-tai-ability-group="keep"]', host), 'the room');
    const split = q('[data-tai-auto-split]', host)!;
    assert.deepEqual([...split.children].map(c => (c as HTMLElement).dataset.taiAbilityGroup ?? c.className), ['automations', 'tai-auto-side'], 'two sides');
    assert.deepEqual([...q(':scope > .tai-auto-side', split)!.children].map(c => (c as HTMLElement).dataset.taiAbilityGroup), ['own', 'hub', 'shortcuts', 'keep'], 'On her own, Hub jobs, approved Shortcuts, what is kept');
    const advanced = q('[data-tai-ability-group="advanced"]', host)!;
    assert.equal(split.contains(advanced), false, 'Advanced is not in a column');
    const after = [...split.parentElement!.children];
    assert.ok(advanced.parentElement === split.parentElement && after.indexOf(advanced) > after.indexOf(split), 'and stands below both');
    for (const g2 of ['automations', 'own', 'hub', 'shortcuts', 'keep', 'advanced']) assert.equal(qa(`[data-tai-ability-group="${g2}"]`, host).length, 1, `${g2}, once`);
  });
});
finishEvidenceSuite('v6.8.8.11 Gate Z.0, mounted: Where TIA looks in Permissions & Sources; Automations & Retention in two sides');
