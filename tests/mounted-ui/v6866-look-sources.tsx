// v6.8.6.6 (after Owner Checkpoint A) — the desk look's camera picker lives in Test Lab → Native capabilities › Where TAI
// looks, built from the shared Select and SettingRow blocks. It lists every camera the Mac offers (webcam and Desk View
// included), shows the current choice and the order in plain words, and choosing captures nothing and grants nothing.
// Production LookSourcesSettings with the native routes faked at fetch.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { deskSeeAllowed, setDeskSeeAllowed } from '../../src/utils/tai/senses/deskSense';
import { LookSourcesSettings, deskOrderWords } from '../../src/components/LookSourcesSettings';
import { lookPreferredTarget, setLookPreferredTarget } from '../../src/utils/tai/senses/lookDirect';
import { __setCameraListerForTests, cameraListState, refreshCameraList } from '../../src/utils/tai/senses/cameraList';
import { proves, provesAsync, finishEvidenceSuite } from '../support/evidence';

const WEBCAM = { id: 'cam-1', label: 'FaceTime HD Camera', kind: 'built-in' }, USB = { id: 'usb-1', label: 'Logitech C960', kind: 'external' }, DESK = { id: 'desk-1', label: 'Desk View (iPhone)', kind: 'desk-view' };
let cams = [WEBCAM, USB, DESK];
const calls: string[] = [];
globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
  const path = new URL(String(input), 'http://127.0.0.1:8890').pathname; calls.push(path);
  const body = init?.body ? JSON.parse(String(init.body)) : {};
  if (path === '/tai/native/invoke' && body.module === 'imageSource' && body.op === 'targets') return Response.json({ t: 'result', result: { targets: [{ id: 'display-1', kind: 'display', label: 'Studio Display' }] }, receipt: {} });
  return Response.json({ t: 'result', result: {}, receipt: {} });
}) as typeof fetch;
__setCameraListerForTests(async () => cams);

const settle = async (ms = 40) => { await act(async () => { await new Promise(r => setTimeout(r, ms)); }); };
const props = (el: Element) => (el as unknown as Record<string, Record<string, (e?: unknown) => void>>)[Object.keys(el).find(k => k.startsWith('__reactProps'))!];

proves({ claim: undefined as never, id: 'v6866.look_sources.order_in_plain_words', evidence: 'production-behavior', sourceRef: 'LookSourcesSettings.deskOrderWords' }, () => {
  assert.match(deskOrderWords(null, [WEBCAM, DESK]), /Desk View \(iPhone\), which is offered now.*never switches to your webcam/);
  assert.match(deskOrderWords(null, [WEBCAM]), /Desk View from your iPhone, when it is offered\. Otherwise TIA tells you and captures nothing/);
  assert.match(deskOrderWords({ id: USB.id, label: USB.label }, [WEBCAM, USB, DESK]), /Desk View \(iPhone\), which is offered now; when it isn't, Logitech C960\. If neither/);
  assert.match(deskOrderWords({ id: USB.id, label: USB.label }, [WEBCAM]), /Logitech C960 \(not connected now\)/);
});

await provesAsync({ claim: undefined as never, id: 'v6866.look_sources.picker_lists_every_camera_and_captures_nothing', evidence: ['production-mount', 'production-behavior'], sourceRef: 'NativeCapabilitiesLab → LookSourcesSettings → cameraList (shared with the Desk Lab)' }, async () => {
  setLookPreferredTarget('desk', null);
  const host = document.createElement('div'); document.body.appendChild(host);
  const root = createRoot(host);
  await act(async () => root.render(<LookSourcesSettings />)); await settle();
  const card = host.querySelector('[data-look-sources]')!;
  assert.ok(card.classList.contains('ui-surface'), 'a shared Surface');
  assert.equal(card.querySelectorAll('.ui-setting-row').length, 4, 'four SettingRows: desk look, other looks, display, and the desk switch (v6.8.8.3 Gate C D8: its one home)');
  // v6.8.8.3 Gate C (D8): the desk switch has one home, here; it is the existing desk setting, never a copy.
  const deskSwitch = () => card.querySelector('[data-look-source-row="desk-see"] [role="switch"]') as HTMLButtonElement;
  setDeskSeeAllowed(true); await act(async () => { await settle(); });
  assert.equal(deskSwitch().getAttribute('aria-checked'), 'true', 'follows the existing setting');
  await act(async () => { deskSwitch().click(); }); await settle();
  assert.equal(deskSeeAllowed(), false, 'saved in the existing desk setting'); assert.equal(deskSwitch().getAttribute('aria-checked'), 'false');
  setDeskSeeAllowed(true);
  assert.match(card.querySelector('[data-look-camera-count]')!.textContent!, /3 cameras connected: FaceTime HD Camera, Logitech C960, Desk View \(iPhone\)/);
  const desk = card.querySelector('[data-look-source-select="desk"]')!;
  assert.equal(desk.querySelector('select, input[type="checkbox"]'), null, 'the shared Select, not a native one');
  assert.match(desk.textContent!, /Desk View only/, 'current choice shown');
  assert.match(card.querySelector('[data-look-desk-order]')!.textContent!, /Desk View \(iPhone\), which is offered now/);
  // Open the menu: every camera is an option, webcam and Desk View included.
  await act(async () => { (desk.querySelector('button') as HTMLElement).click(); }); await settle();
  const options = [...desk.querySelectorAll('[role="option"]')].map(o => o.textContent);
  for (const want of ['Desk View only', 'FaceTime HD Camera', 'Logitech C960', 'Desk View (iPhone)']) assert.ok(options.some(o => o?.includes(want)), `option ${want}: ${options.join(' | ')}`);
  const before = calls.filter(p => p === '/tai/native/look' || p.startsWith('/tai/native/consent')).length;
  await act(async () => { props([...desk.querySelectorAll('[role="option"]')].find(o => o.textContent?.includes('Logitech C960'))!).onClick?.(); }); await settle();
  assert.deepEqual(lookPreferredTarget('desk'), { id: USB.id, label: USB.label });
  assert.match(card.querySelector('[data-look-desk-order]')!.textContent!, /when it isn't, Logitech C960/);
  assert.equal(calls.filter(p => p === '/tai/native/look' || p.startsWith('/tai/native/consent')).length, before, 'choosing captures nothing and grants nothing');
  assert.equal(lookPreferredTarget('camera'), null, "the desk look's choice is its own");
  // The chosen camera is unplugged: said plainly, never silently replaced.
  cams = [WEBCAM, DESK]; await act(async () => { await refreshCameraList(); }); await settle();
  assert.match(card.querySelector('[data-look-desk-order]')!.textContent!, /Logitech C960 \(not connected now\)/);
  assert.deepEqual(lookPreferredTarget('desk'), { id: USB.id, label: USB.label }, 'kept, not replaced');
  assert.equal(cameraListState().cameras?.length, 2);
  await act(async () => root.unmount()); host.remove(); setLookPreferredTarget('desk', null);
});

finishEvidenceSuite();
