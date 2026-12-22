// v6.8.7.5 Gate 8 — on screen: the Hub's switch in "What TAI can do" (off by default; turning it on is the owner's), the
// two dollar limits beside it in "What TAI may do without asking" (unset until set; a bad amount keeps the last good one),
// and a Hub job TAI started as a row on Today's jobs with its result card, "Open in the Hub" and the Hub's own Stop.
// Real components and stores; fake launcher transports. $0, no model, no network.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { createRoot } from 'react-dom/client';
import { act } from 'react';
import { TaiCapabilitiesView } from '../../src/components/TaiCapabilitiesView';
import { TaiAllowed } from '../../src/components/TaiAllowed';
import { TaiJobs } from '../../src/components/TaiJobs';
import { setStandingTransportForTests } from '../../src/utils/tai/standing/client';
import { setNativeTransportForTests } from '../../src/utils/tai/nativeClient';
import { setDispatchInputsForTests, resetDispatcherForTests, currentCapabilitySnapshot } from '../../src/utils/tai/capabilities/dispatch';
import type { ResolverInputs } from '../../src/utils/tai/capabilities/resolve';
import { HUB_CAPABILITY_ID } from '../../src/utils/tai/capabilities/declared';
import { CLOUD_PREF_DEFAULTS } from '../../src/utils/tai/cloudPrefs';
import { loadShortcutPrefs, resetShortcutPrefsForTests } from '../../src/utils/tai/shortcutPrefs';
import { loadHubLimits, saveHubLimits, missingLimit } from '../../src/utils/tai/controls/limits';
import { setHubRowActions } from '../../src/utils/tai/controls/seam';
import { createJobQueue } from '../../src/utils/tai/jobs/queue';
import { provesAsync, finishEvidenceSuite } from '../support/evidence';

const domWindow = document.defaultView!;
Object.assign(globalThis, { HTMLElement: domWindow.HTMLElement, Element: domWindow.Element, Node: domWindow.Node });
const C = { claim: 'v6875.gate8.on_screen', evidence: 'production-mount' as const };
const settle = (ms = 50) => new Promise(r => setTimeout(r, ms));
const ok = (b: unknown, status = 200) => ({ ok: status < 400, status, json: async () => b }) as Response;
setStandingTransportForTests((async (url: string) => (String(url).endsWith('prefs') ? ok({ seeApps: true, speakUp: 'important', quietHours: null, idleWork: true }) : ok({}, 404))) as typeof fetch);
setNativeTransportForTests((async () => ok({ capabilities: [] })) as typeof fetch);
globalThis.fetch = (async () => ok({}, 404)) as typeof fetch;

async function mount(node: React.ReactNode) {
  const host = document.createElement('div'); document.body.append(host); const root = createRoot(host);
  await act(async () => { root.render(node); await settle(90); });
  return { host, q: (sel: string) => host.querySelector(sel) as HTMLElement | null, unmount: async () => { await act(async () => root.unmount()); host.remove(); } };
}
const props = (el: Element) => (el as unknown as Record<string, { onChange: (e: unknown) => unknown }>)[Object.keys(el).find(k => k.startsWith('__reactProps'))!]!;
const type = async (el: Element | null, value: string) => { assert.ok(el, 'field present'); await act(async () => { props(el).onChange({ target: { value } }); await settle(); }); };
const flip = async (el: Element | null, checked: boolean) => { assert.ok(el, 'switch present'); assert.notEqual(el!.getAttribute('aria-checked'), String(checked), 'the switch is not already there'); await act(async () => { (el as HTMLButtonElement).click(); await settle(); }); };
const hubCap = () => currentCapabilitySnapshot().entries.find(e => e.id === HUB_CAPABILITY_ID)!;

resetDispatcherForTests(); resetShortcutPrefsForTests(); saveHubLimits({ perJobUsd: null, perDayUsd: null });
setDispatchInputsForTests((): ResolverInputs => ({ asOf: Date.now(), native: null, consent: null, shortcuts: loadShortcutPrefs(), cloud: { ...CLOUD_PREF_DEFAULTS }, reserved: {}, navigator: true, hub: true }));

await provesAsync({ ...C, id: 'v6875.gate8.the_hub_switch_in_what_tai_can_do_is_off_until_turned_on', sourceRef: 'TaiCapabilitiesView → resolver snapshot (hub.escalate, defaultOff) → shortcutPrefs.setCapabilitySwitch' }, async () => {
  const m = await mount(<TaiCapabilitiesView />);
  try {
    const row = () => m.q(`[data-tai-capability="${HUB_CAPABILITY_ID}"]`)!;
    assert.ok(row(), 'the Hub is a row in What TAI can do');
    assert.equal(m.q('[data-tai-ability-group="brains"] h3')?.textContent, 'Brains and the Hub', 'its group is no longer "Later builds"');
    assert.match(row().textContent ?? '', /The Hub/); assert.doesNotMatch(row().textContent ?? '', /later build/i);
    assert.equal(row().getAttribute('data-enabled'), 'off', 'off by default');
    // v6.8.8 U1 (item 5): the row's switch is the shared Toggle (a button with role="switch"), not a raw checkbox.
    const input = () => row().querySelector('.tai-capability-switch') as HTMLButtonElement;
    assert.ok(input(), 'it has a real switch, not "Always on"'); assert.equal(input().getAttribute('role'), 'switch'); assert.equal(input().getAttribute('aria-checked'), 'false');
    assert.match(row().textContent ?? '', /spends only inside your two limits[\s\S]*Billed/, 'what it does and what it costs are shown');
    await flip(input(), true);
    assert.equal(row().getAttribute('data-enabled'), 'on'); assert.equal(hubCap().enabled, true, 'the switch is the capability\'s own');
    assert.deepEqual(loadShortcutPrefs().capabilitiesOn, [HUB_CAPABILITY_ID], 'stored with TAI\'s other capability switches');
    // v6.8.8 K2 (item 9f, Ty 2026-11-20): "Cannot run" is kept for macOS refusing access; a refusal of LocAI's own says
    // what it needs ("Needs setting up") and the row still says what is missing.
    assert.match(row().textContent ?? '', /set a per-job and a per-day limit in Abilities › Automations & Retention first/, 'on, with no limits set: it still cannot run, and the row says what is missing');
    assert.doesNotMatch(row().textContent ?? '', /Cannot run/);
    await flip(input(), false);
    assert.equal(row().getAttribute('data-enabled'), 'off'); assert.equal(hubCap().enabled, false);
  } finally { await m.unmount(); }
});

await provesAsync({ ...C, id: 'v6875.gate8.the_two_limits_in_what_tai_may_do_without_asking', sourceRef: 'TaiAllowed (SettingRow, Field) → controls/limits.ts' }, async () => {
  const m = await mount(<TaiAllowed />);
  try {
    const field = (k: string) => m.q(`[data-tai-allowed-hub-limit="${k}"]`) as HTMLInputElement;
    // v6.8.8.3 corrective G2: the two limits are one card ("Hub job limits"); its foot says each one's state.
    const card = () => m.q('[data-tai-allowed-row="hub-limits"]')?.textContent ?? '';
    const rowText = (k: string) => card();
    assert.match(card(), /Hub job limits/); assert.match(m.q('[data-tai-allowed-row="hub-per-job"]')?.textContent ?? '', /Per job \$/); assert.match(m.q('[data-tai-allowed-row="hub-per-day"]')?.textContent ?? '', /Per day \$/);
    for (const k of ['per-job', 'per-day']) {
      assert.equal(field(k).tagName, 'INPUT', 'a shared Field, not a dropdown'); assert.equal(field(k).value, '', 'unset until Ty sets it'); assert.equal(field(k).getAttribute('data-set'), 'false');
    }
    assert.match(card(), /can’t start a Hub job until both are set[\s\S]*Not set per job\. Not set per day\./);
    assert.equal(m.host.querySelectorAll('select').length, 0, 'no native dropdown on the page');
    assert.match(missingLimit() ?? '', /per-job and per-day limits are not set/);
    await type(field('per-job'), '1');
    assert.deepEqual(loadHubLimits(), { perJobUsd: 1, perDayUsd: null }); assert.match(card(), /\$1\.00 per job\./);
    assert.match(missingLimit() ?? '', /the per-day limit is not set/, 'one set is not enough, and the missing one is named');
    await type(field('per-day'), '$3');
    assert.deepEqual(loadHubLimits(), { perJobUsd: 1, perDayUsd: 3 }); assert.equal(missingLimit(), null);
    assert.equal(field('per-day').getAttribute('data-set'), 'true');
    await type(field('per-job'), 'lots');
    assert.equal(loadHubLimits().perJobUsd, 1, 'a bad amount keeps the last good one'); assert.ok(m.q('[data-tai-allowed-hub-limit-bad]'), 'and says how to write one');
    await type(field('per-job'), '');
    assert.equal(loadHubLimits().perJobUsd, null, 'clearing the box unsets the limit'); assert.match(card(), /Not set per job/);
    assert.doesNotMatch(`${rowText('per-job')} ${rowText('per-day')}`, /\b(he|him|his)\b/i, 'no pronoun for the assistant in the new rows');
  } finally { await m.unmount(); saveHubLimits({ perJobUsd: null, perDayUsd: null }); }
});

await provesAsync({ ...C, id: 'v6875.gate8.a_hub_job_on_today_with_its_result_card_and_a_link', sourceRef: 'TaiJobs ← jobs/queue.ts mirror; controls/seam.ts HubRowActions' }, async () => {
  const queue = createJobQueue(), opened: string[] = [], stopped: string[] = [];
  const off = setHubRowActions({ open: id => { opened.push(id); }, stop: id => { stopped.push(id); return { ok: true, text: 'stopped' }; } });
  queue.mirror({ id: 'hub-j1', kind: 'hub', title: 'Hub job: Countdown page', state: 'waiting-on-you', progress: 'Waiting on you: Writer asks: “Which colour?”', createdAt: Date.now(), hub: { jobId: 'j1' } });
  const m = await mount(<TaiJobs queue={queue} />);
  try {
    const row = () => m.q('[data-tai-job="hub-j1"]')!;
    assert.equal(row().getAttribute('data-state'), 'waiting-on-you'); assert.match(row().textContent ?? '', /Hub job: Countdown page/);
    assert.match(row().textContent ?? '', /Waiting on you.*Hub job: Countdown page.*Waiting on you: Writer asks: “Which colour\?” · You asked · Started/);
    assert.equal(row().querySelector('[data-tai-job-rerun]'), null, 'never offered as "Run it again"'); assert.equal(row().querySelector('[data-tai-job-dismiss]'), null); assert.equal(row().querySelector('[data-tai-job-cancel]'), null);
    await act(async () => { (row().querySelector('[data-tai-job-open-hub]') as HTMLButtonElement).click(); await settle(); });
    assert.deepEqual(opened, ['j1'], 'the link opens that job in the Hub');
    await act(async () => { (row().querySelector('[data-tai-job-stop-hub]') as HTMLButtonElement).click(); await settle(); });
    assert.deepEqual(stopped, ['j1'], 'Stop goes to the Hub\'s own Stop');
    await act(async () => { queue.mirror({ id: 'hub-j1', kind: 'hub', title: 'Hub job: Countdown page', state: 'waiting-on-you', progress: 'Waiting on you: the crew has a result for you to accept or send back.', result: 'A countdown page, saved as index.html.', createdAt: Date.now(), hub: { jobId: 'j1' } }); await settle(); });
    assert.match(row().querySelector('[data-tai-job-hub-result]')?.textContent ?? row().textContent ?? '', /The result \(waiting for your decision\)/, 'the result card, and it is not called done');
    await act(async () => { queue.mirror({ id: 'hub-j1', kind: 'hub', title: 'Hub job: Countdown page', state: 'done', progress: 'Accepted by you.', result: 'A countdown page, saved as index.html.', createdAt: Date.now(), hub: { jobId: 'j1' } }); await settle(); });
    /* v6.8.8 U1 (item 2, Ty's decision): once Ty accepts it, the job leaves Today's "What TAI is working on" at once. It
       stays on the board, and Activity history (TaiJobs history) still lists it with its result card. */
    assert.equal(row(), null, 'accepted: gone from Today at once'); assert.equal(queue.get('hub-j1')?.state, 'done', 'still on the board');
    const h = await mount(<TaiJobs queue={queue} history />);
    try {
      const hrow = h.q('[data-tai-job="hub-j1"]')!;
      assert.equal(hrow.getAttribute('data-state'), 'done'); assert.match(hrow.textContent ?? '', /The result \(accepted\)/);
      assert.equal(hrow.querySelector('[data-tai-job-stop-hub]'), null, 'nothing to stop once it is accepted'); assert.ok(hrow.querySelector('[data-tai-job-open-hub]'));
    } finally { await h.unmount(); }
  } finally { await m.unmount(); off(); }
});

finishEvidenceSuite('v6.8.7.5 Gate 8 · the Hub switch, the two limits and the Hub job row, on screen · $0');
