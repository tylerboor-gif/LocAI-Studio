// v6.8.8.11 session 2, Gate C mounted: "Test permission" on the Desktop Bridge's cards (Abilities › This Mac). The button is on the
// Finder and browser cards only, only while each is on, never on the clipboard's; a press disables it, says which app is being asked,
// then what each answered; leaving the page ends the question. Real: TaiCapabilitiesView, TaiDesktopPermission, testDesktopBridge,
// the dispatcher. Stand-in: the launcher, whose answer to each app the proof releases. No Mac, no macOS prompt, no network. $0.
import '../support/setup';
import { strict as assert } from 'node:assert';
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { TaiCapabilitiesView } from '../../src/components/TaiCapabilitiesView';
import { DESKTOP_CAPABILITY_IDS } from '../../src/utils/tai/senses/desktopBridge';
import { setNativeTransportForTests } from '../../src/utils/tai/nativeClient';
import { setDispatchInputsForTests, resetDispatcherForTests } from '../../src/utils/tai/capabilities/dispatch';
import type { ResolverInputs } from '../../src/utils/tai/capabilities/resolve';
import { CLOUD_PREF_DEFAULTS } from '../../src/utils/tai/cloudPrefs';
import { loadShortcutPrefs, resetShortcutPrefsForTests, setCapabilitySwitch } from '../../src/utils/tai/shortcutPrefs';
import { provesAsync, finishEvidenceSuite } from '../support/evidence';

const C = { claim: undefined as never, evidence: 'production-mount' as const };
const [FINDER, BROWSER, CLIPBOARD] = DESKTOP_CAPABILITY_IDS as [string, string, string];
const LEDGERS = ['desktop-finder', 'desktop-browser', 'desktop-clipboard'];
const rows = () => LEDGERS.map(id => ({ id, kind: 'standing', armed: true, standing: true, canStand: true, expiresAt: null }));

/* ── the launcher ── */
type Ask = { args: Record<string, unknown>; signal?: AbortSignal | null; answer: (frame: Record<string, unknown>) => void };
let asks: Ask[] = [];
setNativeTransportForTests((async (url: string, init?: RequestInit) => {
  const path = String(url);
  if (path === '/launcher/tai/native/consent') return Response.json({ capabilities: rows(), log: [] });
  if (path === '/launcher/tai/native/invoke') {
    const body = JSON.parse(String(init!.body));
    if (body.module !== 'desktopBridge') return Response.json({}, { status: 404 });
    return new Promise<Response>((resolve, reject) => {
      init!.signal?.addEventListener('abort', () => reject(Object.assign(new Error('aborted'), { name: 'AbortError' })), { once: true });
      asks.push({ args: body.args, signal: init!.signal, answer: frame => resolve(new Response(`${JSON.stringify(frame)}\n`)) });
    });
  }
  return Response.json({}, { status: 404 });
}) as typeof fetch);
setDispatchInputsForTests((): ResolverInputs => ({ asOf: Date.now(),
  native: { apps: { senses: { state: 'ready', modules: [{ id: 'desktopBridge', version: '1', operations: ['finderSelection', 'browserTab', 'clipboard'], readiness: 'ready', readinessReason: '', permission: 'not-required' }] } } } as never,
  consent: { capabilities: rows() as never[] }, shortcuts: loadShortcutPrefs(), cloud: { ...CLOUD_PREF_DEFAULTS }, reserved: {}, navigator: true }));

const host = document.createElement('div'); document.body.appendChild(host);
const settle = async () => { for (let i = 0; i < 4; i++) await act(async () => { await new Promise(r => setTimeout(r, 0)); }); };
const card = (id: string) => host.querySelector(`[data-tai-capability="${id}"]`);
const block = (id: string) => card(id)?.querySelector('[data-tai-permission-test]') as HTMLElement | null;
const button = (id: string) => block(id)?.querySelector('button') as HTMLButtonElement | null;
const asking = (id: string) => block(id)?.querySelector('[data-tai-permission-asking]')?.textContent ?? null;
const results = (id: string) => [...(block(id)?.querySelectorAll('[data-tai-permission-result]') ?? [])].map(e => [e.getAttribute('data-tai-permission-result'), e.getAttribute('role'), e.textContent]);
const press = async (id: string) => { assert.ok(button(id), `${id}: the button is there`); await act(async () => { button(id)!.click(); }); await settle(); };
const answer = async (frame: Record<string, unknown>) => { await act(async () => { asks.at(-1)!.answer(frame); }); await settle(); };
const said = (automation: string) => ({ t: 'result', result: { automation } });

async function mounted(body: () => Promise<void>) {
  resetDispatcherForTests(); resetShortcutPrefsForTests(); localStorage.clear(); asks = [];
  for (const id of DESKTOP_CAPABILITY_IDS) setCapabilitySwitch(id, true);
  const root = createRoot(host);
  await act(async () => root.render(<TaiCapabilitiesView />)); await settle();
  try { await body(); } finally { await act(async () => root.unmount()); }
}

await provesAsync({ ...C, id: 'v68811.s2.gc.ui.the_button_is_on_the_finder_and_browser_cards_only_and_only_while_on', sourceRef: 'TaiCapabilitiesView row; DesktopPermissionTest' }, () => mounted(async () => {
  for (const id of DESKTOP_CAPABILITY_IDS) assert.ok(card(id), id);
  assert.equal(button(FINDER)?.textContent, 'Test permission'); assert.equal(button(BROWSER)?.textContent, 'Test permission');
  assert.equal(block(CLIPBOARD), null, 'the clipboard needs no such permission');
  assert.equal(host.querySelectorAll('[data-tai-permission-test]').length, 2, 'no other card has it');
  assert.equal(asks.length, 0, 'nothing is asked without a press');
  await act(async () => { setCapabilitySwitch(FINDER, false); }); await settle();
  assert.equal(block(FINDER), null); assert.ok(block(BROWSER));
  await act(async () => { setCapabilitySwitch(BROWSER, false); }); await settle();
  assert.equal(host.querySelectorAll('[data-tai-permission-test]').length, 0);
}));

await provesAsync({ ...C, id: 'v68811.s2.gc.ui.a_press_says_which_app_is_asked_then_what_each_answered', sourceRef: 'DesktopPermissionTest press' }, () => mounted(async () => {
  await press(BROWSER);
  assert.equal(button(BROWSER)!.disabled, true); assert.equal(asking(BROWSER), 'Asking Google Chrome. If macOS asks, choose Allow.');
  assert.deepEqual(results(BROWSER), []); assert.equal(button(FINDER)!.disabled, false);
  await answer(said('answered'));
  assert.equal(asking(BROWSER), 'Asking Safari. If macOS asks, choose Allow.'); assert.equal(button(BROWSER)!.disabled, true);
  await answer(said('not-running'));
  assert.equal(asking(BROWSER), null); assert.equal(button(BROWSER)!.disabled, false);
  assert.deepEqual(results(BROWSER), [['allowed', 'status', 'Google Chrome: allowed.'], ['not-asked', 'status', 'Safari is not open, so it was not asked.']]);
  await press(FINDER);
  await answer({ t: 'error', code: 'AUTOMATION_DENIED', message: 'macOS has not let LocAI Senses read Finder. Allow it in System Settings › Privacy & Security › Automation.' });
  assert.deepEqual(results(FINDER), [['refused', 'alert', 'macOS has not let LocAI Senses read Finder. Allow it in System Settings › Privacy & Security › Automation.']]);
  await press(FINDER); assert.deepEqual(results(FINDER), [], 'the last answer goes while it asks again');
  await answer(said('answered')); assert.deepEqual(results(FINDER), [['allowed', 'status', 'Finder: allowed.']]);
}));

await provesAsync({ ...C, id: 'v68811.s2.gc.ui.leaving_the_page_ends_the_question_and_asks_no_further_app', sourceRef: 'DesktopPermissionTest unmount abort' }, async () => {
  await mounted(async () => { await press(BROWSER); assert.equal(asks.length, 1); assert.equal(asks[0]!.signal?.aborted, false); });
  await settle();
  assert.equal(asks[0]!.signal!.aborted, true); assert.equal(asks.length, 1, 'Safari is not asked');
});

setNativeTransportForTests(null); setDispatchInputsForTests(null); resetDispatcherForTests(); resetShortcutPrefsForTests();
finishEvidenceSuite('v6.8.8.11 s2 Gate C mounted — Test permission on the Finder and browser cards');
