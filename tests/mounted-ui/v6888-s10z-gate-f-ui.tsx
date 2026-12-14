// v6.8.8.8 session 10Z, Gate F3 mounted: the weather card is gone. TaiRetrievalApprovals, the real component and the real approvals
// broker, shows no latitude or longitude input and no "Eligible non-commercial use" switch for a request named tai_weather_current
// (it is now the generic read-only scope card), and the Spotlight card still renders its "Name to look for" field. Made-up text.
// No launcher, no Mac, no network. $0.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { TaiRetrievalApprovals } from '../../src/components/TaiRetrievalApprovals';
import { requestToolApproval, getPendingApprovals, settleApproval } from '../../src/utils/toolApproval';
import { SPOTLIGHT_TOOL_ID } from '../../src/utils/tai/senses/spotlight';
import { provesAsync, finishEvidenceSuite } from '../support/evidence';
const domWindow = document.defaultView!;
Object.assign(globalThis, { HTMLElement: domWindow.HTMLElement, Element: domWindow.Element, Node: domWindow.Node });
globalThis.fetch = (async () => { throw new Error('No launcher in this test'); }) as typeof fetch;
const C = { claim: undefined as never, evidence: 'production-mount' as const };
const settle = (ms = 30) => new Promise(r => setTimeout(r, ms));
const mount = async (node: React.ReactNode) => {
  const host = document.createElement('div'); document.body.append(host); const root = createRoot(host);
  await act(async () => { root.render(node); await settle(60); });
  return { host, unmount: async () => { await act(async () => root.unmount()); host.remove(); } };
};
const ask = async (name: string, args: Record<string, unknown>) => { await act(async () => { void requestToolApproval({ name, args, provider: 'tai-local', providerLabel: 'TIA · on this Mac' }); await settle(); }); };
const clearAll = async () => { await act(async () => { for (const r of getPendingApprovals()) settleApproval(r.id, { approved: false, args: r.args }); }); };

await provesAsync({ ...C, id: 'v6888.s10z.f3.a_weather_request_shows_no_coordinates_and_no_non_commercial_switch', sourceRef: 'TaiRetrievalApprovals.tsx (the weather branch removed; tai_weather_current renders as the generic read-only scope card)' }, async () => {
  const m = await mount(<TaiRetrievalApprovals />);
  try {
    for (const args of [{ latitude: 12.5, longitude: -34.5, nonCommercial: true }, { latitude: '', longitude: '', nonCommercial: false }, {}]) {
      await ask('tai_weather_current', args);
      const card = document.querySelector('[data-tai-tool-approval="tai_weather_current"]') as HTMLElement | null;
      assert.ok(card, 'the request still shows as a card');
      assert.equal(card!.querySelectorAll('input').length, 0, 'no input at all: no latitude, no longitude');
      assert.equal(card!.querySelector('input[aria-label="latitude"], input[aria-label="longitude"], input[type="number"]'), null);
      assert.equal(card!.querySelector('[role="switch"], input[type="checkbox"]'), null, 'no switch');
      assert.doesNotMatch(card!.textContent ?? '', /Eligible non-commercial use|non-commercial|Open-Meteo/i);
      assert.ok(card!.querySelector('.tai-approval-scope pre'), 'the generic read-only scope card');
      const approve = card!.querySelector('.toolcard-btn.primary') as HTMLButtonElement; assert.equal(approve.disabled, false, 'no weather-only disabled rule');
      await clearAll();
    }
    // Every other pending request in the popover is free of them too.
    await ask('tai_weather_current', { latitude: 1, longitude: 2, nonCommercial: true }); await ask('tai_governor_advice', { scope: 'x' });
    assert.equal(document.querySelectorAll('input[aria-label="latitude"], input[aria-label="longitude"]').length, 0);
    assert.doesNotMatch(document.body.textContent ?? '', /Eligible non-commercial use/);
  } finally { await clearAll(); await m.unmount(); }
});

await provesAsync({ ...C, id: 'v6888.s10z.f3.the_spotlight_card_still_renders_its_query_field', sourceRef: 'TaiRetrievalApprovals.tsx (spotlight branch unchanged: "Name to look for", folders read-only, approve disabled under two characters)' }, async () => {
  const m = await mount(<TaiRetrievalApprovals />);
  try {
    await ask(SPOTLIGHT_TOOL_ID, { query: 'nashville', folders: ['/Made/Up'], limit: 20 });
    const card = document.querySelector(`[data-tai-tool-approval="${SPOTLIGHT_TOOL_ID}"]`) as HTMLElement | null; assert.ok(card, 'the Spotlight card is up');
    const input = card!.querySelector('input[aria-label="Name to look for"]') as HTMLInputElement | null; assert.ok(input, 'its query field');
    assert.equal(input!.value, 'nashville'); assert.match(card!.textContent ?? '', /\/Made\/Up/);
    assert.equal(card!.querySelectorAll('input').length, 1, 'only the name is editable');
    assert.equal((card!.querySelector('.toolcard-btn.primary') as HTMLButtonElement).disabled, false);
  } finally { await clearAll(); await m.unmount(); }
});

finishEvidenceSuite('v6.8.8.8 session 10Z Gate F3 — no weather card (coordinates, non-commercial switch); the Spotlight card keeps its query field (mounted; made-up text; $0)');
