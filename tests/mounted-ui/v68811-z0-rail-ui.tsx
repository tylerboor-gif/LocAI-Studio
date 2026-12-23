// v6.8.8.11 Gate Z.0 mounted (Ty 12-22): the side rail is compact and shows only the chosen card's own settings. On the real TestLab
// with its real TaiAppHost: "Apple + Paid Cloud" shares the pair card's session mode and must not show Deep brain; the deep brain's
// sliders stand under it and Apple's open from a pill; the cost line names whose key pays; the long explanation is behind its pill.
// The "waits for a new session" hint is the real TaiModelSettings with what the host hands it for a live session. Keys are made up
// (setPaidKeysForTests); no model, no provider, no network. $0.
import '../support/setup';
import { strict as assert } from 'node:assert';
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { TestLab } from '../../src/pages/TestLab';
import { BannerSlot } from '../../src/components/TipsSlot';
import { TaiModelSettings, deepBrainHelp } from '../../src/components/TaiModelSettings';
import { idbPutStrict } from '../../src/utils/idb';
import { saveTaiTransportPreference } from '../../src/utils/tai/voicePrefs';
import { saveDeepBrain } from '../../src/utils/tai/brains/deepSeat';
import { seatedLocalModel } from '../../src/utils/tai/localModels';
import { setPaidBrainAllowed } from '../../src/utils/tai/brains/paidBrainPrefs';
import { paidChoice, paidModelOf, providerName, setPaidKeysForTests, resetPaidBrainForTests } from '../../src/utils/tai/brains/paidBrain';
import { modelConfigValues, resetModelConfigForTests, saveModelSection, DEFAULT_VALUES } from '../../src/utils/tai/modelConfig';
import { provesAsync, finishEvidenceSuite } from '../support/evidence';

const C = { claim: undefined as never, evidence: 'production-mount' as const };
const domWindow = document.defaultView!;
Object.assign(globalThis, { HTMLElement: domWindow.HTMLElement, Element: domWindow.Element, Node: domWindow.Node, innerWidth: 1440, innerHeight: 900 });
const g = globalThis as { getComputedStyle?: (el: Element) => unknown };
if (typeof g.getComputedStyle !== 'function') g.getComputedStyle = (el: Element) => ({ display: (el as HTMLElement).closest?.('[hidden]') ? 'none' : 'block', visibility: 'visible', getPropertyValue: () => '' });
globalThis.fetch = (async (input: RequestInfo | URL) => {
  const path = String(input).replace(/^\/launcher/, '').split('?')[0];
  if (path === '/tai/local/status') return Response.json({ state: 'stopped', configured: { pythonExists: true, modelExists: true }, health: null });
  return Response.json({ error: 'No launcher and no provider in this test' }, { status: 503 });
}) as typeof fetch;

const tick = async () => { await act(async () => { await new Promise(r => setTimeout(r, 5)); }); };
/** Waits for a condition, not for a length of time. */
const until = async (ok: () => boolean, what: string) => { for (let i = 0; i < 600; i++) { if (ok()) return; await tick(); } assert.fail(`never happened: ${what}`); };
const q = <T extends Element = HTMLElement>(h: ParentNode, sel: string) => h.querySelector(sel) as T | null;
const has = (h: ParentNode, sel: string) => !!h.querySelector(sel);   // never hand a DOM node to assert: a failure would print the whole document
const click = async (el: Element | null | undefined, what: string) => { assert.ok(el, `${what} is there`); await act(async () => { (el as HTMLElement).click(); }); await tick(); };
const fresh = () => { resetPaidBrainForTests(); localStorage.clear(); resetModelConfigForTests(); setPaidBrainAllowed(true); setPaidKeysForTests(() => 'made-up-key'); saveTaiTransportPreference('qwen-apple'); };
const closePopovers = async () => { const c = q(document, '.ui-popover [aria-label*="Close"]'); if (c) await click(c, 'close'); document.querySelectorAll('.ui-popover').forEach(p => p.remove()); };

const companion = async (body: (rail: HTMLElement) => Promise<void>) => {
  await idbPutStrict('test-lab:experiments:v1', JSON.stringify([{ id: 'tai-companion', status: 'experiment', note: '', updatedAt: 0 }]));
  const host = document.createElement('div'), rail = document.createElement('div'), usage = document.createElement('div'); document.body.append(host, rail, usage);
  const root = createRoot(host);
  try {
    await act(async () => root.render(<><BannerSlot /><TestLab view="tai-companion" onView={() => {}} active settingsRailEl={rail} usageRailEl={usage} onNavigate={async () => { throw Error('No automatic navigation'); }} /></>));
    await until(() => has(rail, '[data-tai-card-pick="paid-apple"]'), 'the rail with its cards');
    await body(rail);
  } finally { await act(async () => root.unmount()); host.remove(); rail.remove(); usage.remove(); document.querySelectorAll('.ui-popover').forEach(p => p.remove()); }
};
const pickPaid = (rail: HTMLElement) => click(q(rail, '[data-tai-card-pick="paid-apple"]'), 'Apple + Paid Cloud');
const pickPair = (rail: HTMLElement) => click(q(rail, '[data-tai-mode-option="qwen-apple"]'), 'Apple + Private Cloud');
const settingsOf = (rail: HTMLElement) => q(rail, '[data-tai-model-settings]')!.getAttribute('data-tai-model-settings');

await provesAsync({ ...C, id: 'v68811.z0.rail.paid_cloud_shows_no_deep_brain_only_its_own_settings_and_the_pair_card_gets_it_back', sourceRef: 'TaiAppHost brainSettings (paidChoice); TaiModelSettings' }, async () => {
  fresh();
  await companion(async rail => {
    assert.equal(has(rail, '[data-tai-brain-settings]'), true, 'the pair card has Deep brain');
    await pickPaid(rail);
    assert.ok(paidChoice(), 'the paid card is chosen');
    assert.equal(has(rail, '[data-tai-brain-settings]'), false, 'no Deep brain: the paid choice never uses it');
    assert.equal(has(rail, '[data-tai-deep-brain]'), false);
    assert.equal(settingsOf(rail), 'paid-apple');
    assert.equal(has(rail, '[data-tai-model-settings="paid-apple"] [data-tai-paid-settings]'), true, 'the paid settings are in the parameters');
    assert.equal(has(rail, '[data-tai-config-section="qwen"]'), false, 'and no local sliders');
    await pickPair(rail);
    assert.equal(paidChoice(), null);
    assert.equal(has(rail, '[data-tai-brain-settings]'), true, 'Deep brain is back');
    assert.equal(has(rail, '[data-tai-paid-settings]'), false, 'and the paid settings are gone');
  });
  fresh();
});

await provesAsync({ ...C, id: 'v68811.z0.rail.the_local_deep_brains_sliders_are_in_the_rail_and_apples_open_from_a_pill_that_saves', sourceRef: 'TaiModelSettings (pair, data-tai-apple-fold)' }, async () => {
  fresh(); saveDeepBrain('qwen');
  await companion(async rail => {
    assert.equal(settingsOf(rail), 'qwen-apple');
    assert.equal(has(rail, '[data-tai-model-settings] [data-tai-config-section="qwen"]'), true, "the local model's own sliders");
    assert.equal(has(rail, '[data-tai-config-section="apple"]'), false, "Apple's are not in the rail");
    assert.ok(q(rail, '.taui-open-head[id="tai-params-qwen-apple"]')!.textContent!.startsWith(seatedLocalModel().label), 'the heading names the model whose sliders these are');
    const fold = () => q(rail, '[data-tai-apple-fold]')!;
    assert.match(fold().textContent!, /Apple on-device/); assert.match(fold().textContent!, /Defaults/);
    assert.equal(has(document, '[data-tai-config-section="apple"]'), false, 'nowhere before the press');
    await click(q(fold(), '.ui-detail-pill'), 'the Apple pill');
    const apple = () => q(document, '.ui-popover [data-tai-config-section="apple"]')!;
    assert.ok(apple(), "Apple's section opens");
    assert.equal(modelConfigValues().apple.temperature, DEFAULT_VALUES.apple.temperature);
    await click(q(apple(), '[data-tai-control="apple.temperature"] [role="switch"]'), 'the temperature default switch');
    assert.equal(typeof modelConfigValues().apple.temperature, 'number', 'the change is saved');
    assert.equal(typeof JSON.parse(JSON.stringify(modelConfigValues())).apple.temperature, 'number');
    await closePopovers();
    assert.match(fold().textContent!, /Yours/); assert.doesNotMatch(fold().textContent!, /Defaults/);
  });
  fresh();
});

await provesAsync({ ...C, id: 'v68811.z0.rail.with_the_private_cloud_there_is_only_the_apple_pill', sourceRef: 'TaiModelSettings (sections without qwen)' }, async () => {
  fresh(); saveDeepBrain('pcc');
  await companion(async rail => {
    assert.equal(settingsOf(rail), 'qwen-apple');
    assert.equal(has(rail, '[data-tai-model-settings] [data-tai-config-section]'), false, 'no sliders in the rail');
    assert.equal(has(rail, '[data-tai-apple-fold]'), true, "Apple's open from the pill");
    await click(q(rail, '[data-tai-apple-fold] .ui-detail-pill'), 'the Apple pill');
    assert.equal(has(document, '.ui-popover [data-tai-config-section="apple"]'), true);
    await closePopovers();
  });
  fresh();
});

await provesAsync({ ...C, id: 'v68811.z0.rail.the_apple_pill_says_defaults_yours_or_that_a_change_waits_for_a_new_session', sourceRef: 'TaiModelSettings appleHint / appleWaits' }, async () => {
  fresh(); saveDeepBrain('pcc');
  const host = document.createElement('div'); document.body.append(host); const root = createRoot(host);
  const fold = () => q(host, '[data-tai-apple-fold]')!;
  const started = JSON.parse(JSON.stringify(modelConfigValues()));
  const show = async (live: boolean) => { await act(async () => root.render(<TaiModelSettings mode="qwen-apple" live={live} startedWith={live ? started : null} />)); await tick(); };
  try {
    await show(true);
    assert.match(fold().textContent!, /Defaults/); assert.equal(fold().getAttribute('data-tai-apple-fold'), 'yes');
    // a setting that applies from the next turn does not wait
    await act(async () => { saveModelSection('apple', { ...modelConfigValues().apple, temperature: 0.5 }); }); await tick();
    assert.match(fold().textContent!, /Yours/); assert.equal(fold().getAttribute('data-tai-apple-fold'), 'yes');
    // one chosen when a session starts does, while the live session started with another
    await act(async () => { saveModelSection('apple', { ...modelConfigValues().apple, guardrails: 'permissive-content-transformations' }); }); await tick();
    assert.match(fold().textContent!, /A change waits for a new session/); assert.equal(fold().getAttribute('data-tai-apple-fold'), 'waits');
    await show(false);
    assert.match(fold().textContent!, /Yours/); assert.doesNotMatch(fold().textContent!, /waits/, 'with no session running nothing waits');
  } finally { await act(async () => root.unmount()); host.remove(); fresh(); }
});

await provesAsync({ ...C, id: 'v68811.z0.rail.with_a_paid_brain_the_cost_line_names_whose_key_pays_and_without_it_says_no_cost', sourceRef: 'TaiAppHost transports (costWord, billing, privacy); TaiConversation disclosure' }, async () => {
  fresh();
  await companion(async rail => {
    const line = () => q(rail, '[data-tai-disclosure="qwen-apple"]')!;
    await until(() => !!line(), 'the cost line');
    const head = () => line().querySelector('p strong')!.textContent;
    assert.equal(head(), 'No cost.');
    await pickPaid(rail);
    const key = providerName(paidModelOf(paidChoice()!.model)!.provider);
    assert.notEqual(head(), 'No cost.'); assert.equal(head(), 'On your key.');
    assert.ok(line().textContent!.includes(`billed to your ${key} key`), line().textContent!);
    assert.ok(line().textContent!.includes(`A deep question goes to ${key}`), 'and where a deep question goes');
    assert.doesNotMatch(line().textContent!, /No paid provider request/);
    await pickPair(rail);
    assert.equal(head(), 'No cost.'); assert.doesNotMatch(line().textContent!, /billed to your/);
  });
  fresh();
});

await provesAsync({ ...C, id: 'v68811.z0.rail.the_long_explanation_is_behind_its_pill_and_the_tools_switch_is_no_trial', sourceRef: 'TaiModelSettings DeepBrainSetting (data-tai-deep-help), QwenToolsSwitch; localSeat.localToolsLabel' }, async () => {
  fresh(); saveDeepBrain('qwen');
  await companion(async rail => {
    const brains = q(rail, '[data-tai-brain-settings]')!, help = deepBrainHelp();
    assert.equal(brains.textContent!.includes(help), false, 'not on the rail');
    await click(q(brains, '[data-tai-deep-help] .ui-detail-pill'), 'What goes where');
    const pop = q(document, '.ui-popover')!;
    assert.ok(pop.textContent!.includes(help), 'all of it, in the popover');
    for (const part of [/Private Cloud Compute/, /Mail, Calendar, Contacts, Reminders, Notes and what TIA sees/, /Cloud Pro/, /everything stays on this Mac/, /Zero egress/]) assert.match(pop.textContent!, part);
    await closePopovers();
    const tools = q(rail, '[data-tai-qwen-tools]')!;
    assert.ok(tools.textContent!.includes(`${seatedLocalModel().label} uses her tools`));
    assert.equal(q(tools, '[role="switch"]')!.getAttribute('aria-label') ?? '', `${seatedLocalModel().label} uses her tools`);
    assert.doesNotMatch(rail.textContent!, /\(trial\)/);
  });
  fresh();
});

finishEvidenceSuite('v6.8.8.11 Gate Z.0 mounted: the compact side rail');
