// v6.8.8.11 session 5, Gate B mounted (Ty 12-22, locked): the rail is what matters right now, and the paid models are pinned pills and a sheet.
// (1) On the real TestLab with its real TaiAppHost: no Local brain control and no setup summary; MacGPT and Notes only wait under "More brains" and stay out
// while picked; picking MacGPT works; the quiet pills open the real panels; the links ask for her pages. (2) TaiPaidCloudSettings with TaiPaidModelPicker:
// one provider at a time, the chosen unpinned model beside the pins, filter, pin and unpin, and a row's choice sets every control from that model's own
// record; a made-up new record appears first. Keys are made up (setPaidKeysForTests); no model, no provider, no network. $0.
import '../support/setup';
import { strict as assert } from 'node:assert';
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { TestLab } from '../../src/pages/TestLab';
import { BannerSlot } from '../../src/components/TipsSlot';
import { TaiPaidCloudSettings } from '../../src/components/TaiPaidCloudSettings';
import { idbPutStrict } from '../../src/utils/idb';
import { loadTaiTransportPreference, saveTaiTransportPreference } from '../../src/utils/tai/voicePrefs';
import { taiPrefGet, taiPrefSet } from '../../src/utils/tai/prefsStore';
import { takePendingLabView, labPageFor } from '../../src/utils/tai/insights/labNav';
import { setPaidBrainAllowed } from '../../src/utils/tai/brains/paidBrainPrefs';
import { paidChoice, paidModelOf, paidModels, spokenLevel, paidToolOffers, setPaidKeysForTests, resetPaidBrainForTests, selectPaidCard } from '../../src/utils/tai/brains/paidBrain';
import { modelsOf, PAID_PINS_KEY } from '../../src/utils/tai/brains/paidPins';
import { EXACT_MODEL_CONTRACTS, type ExactModelContract } from '../../src/data/exactModelContracts';
import { provesAsync, finishEvidenceSuite } from '../support/evidence';

const C = { claim: undefined as never, evidence: 'production-mount' as const };
const settle = async (ms = 60) => { await act(async () => { await new Promise(r => setTimeout(r, ms)); }); };
const domWindow = document.defaultView!;
Object.assign(globalThis, { HTMLElement: domWindow.HTMLElement, Element: domWindow.Element, Node: domWindow.Node, innerWidth: 1440, innerHeight: 900 });
const g = globalThis as { getComputedStyle?: (el: Element) => unknown };
if (typeof g.getComputedStyle !== 'function') g.getComputedStyle = (el: Element) => ({ display: (el as HTMLElement).closest?.('[hidden]') ? 'none' : 'block', visibility: 'visible', getPropertyValue: () => '' });
globalThis.fetch = (async (input: RequestInfo | URL) => {
  const path = String(input).replace(/^\/launcher/, '').split('?')[0];
  if (path === '/tai/local/status') return Response.json({ state: 'stopped', configured: { pythonExists: true, modelExists: true }, health: null });
  return Response.json({ error: 'No launcher and no provider in this test' }, { status: 503 });
}) as typeof fetch;
const fresh = () => { resetPaidBrainForTests(); localStorage.clear(); setPaidBrainAllowed(true); setPaidKeysForTests(() => 'made-up-key'); };
const q = <T extends Element = HTMLElement>(h: ParentNode, sel: string) => h.querySelector(sel) as T | null;
const click = async (el: Element | null | undefined, what = 'the control') => { assert.ok(el, `${what} is there`); await act(async () => { (el as HTMLElement).click(); }); await settle(30); };
const has = (h: ParentNode, sel: string) => !!h.querySelector(sel);   // never hand a DOM node to assert: a failure would print the whole document

/* ── the rail, on the real host ── */
const companion = async (body: (m: { rail: HTMLElement; usage: HTMLElement; views: string[] }) => Promise<void>) => {
  await idbPutStrict('test-lab:experiments:v1', JSON.stringify([{ id: 'tai-companion', status: 'experiment', note: '', updatedAt: 0 }]));
  const host = document.createElement('div'), rail = document.createElement('div'), usage = document.createElement('div'); document.body.append(host, rail, usage);
  const root = createRoot(host), views: string[] = [];
  try {
    await act(async () => root.render(<><BannerSlot /><TestLab view="tai-companion" onView={id => { views.push(id); }} active settingsRailEl={rail} usageRailEl={usage} onNavigate={async () => { throw Error('No automatic navigation'); }} /></>)); await settle(150);
    await body({ rail, usage, views });
  } finally { await act(async () => root.unmount()); host.remove(); rail.remove(); usage.remove(); document.querySelectorAll('.ui-popover').forEach(p => p.remove()); }
};
const macgpt = '[data-tai-model-card="macgpt"]', notes = '[data-tai-mode-option="text"]', more = '[data-tai-more-brains]';
const pickCard = (rail: HTMLElement, id: string) => click(q(rail, `[data-tai-card-pick="${id}"]`) ?? q(rail, `[data-tai-mode-option="${id}"]`), id);

await provesAsync({ ...C, id: 'v68811.s5.gb.ui.the_rail_holds_no_local_brain_switch_and_no_setup_summary', sourceRef: 'TaiModelSettings TaiBrainSettings; TaiCompanion TaiStage' }, async () => {
  fresh(); saveTaiTransportPreference('qwen-apple'); taiPrefSet('locai:tai:local-brain:v1', 'apple-first');
  await companion(async ({ rail, usage }) => {
    const brains = q(rail, '[data-tai-brain-settings]')!; assert.ok(brains, 'the deep brain section');
    assert.equal(brains.querySelector('h4')!.textContent, 'Deep brain'); assert.ok(has(brains, '[data-tai-deep-brain]'));
    assert.equal(has(rail, '[data-tai-local-brain]'), false); assert.doesNotMatch(rail.textContent! + usage.textContent!, /Local brain|Apple first|Gemma first|Qwen first|How TIA is set up/);
    assert.equal(has(rail, '[data-tai-setup]'), false);
    assert.equal(taiPrefGet('locai:tai:local-brain:v1'), 'apple-first', 'the saved value is left in place');
  });
});

await provesAsync({ ...C, id: 'v68811.s5.gb.ui.macgpt_and_notes_only_wait_under_more_brains_and_stay_out_while_picked', sourceRef: 'TaiConversation cardsPanel (MORE_BRAINS, moreOpen)' }, async () => {
  // v6.8.8.13 s5 (C2, rule 19): Apple on its own waits under More brains too, so another card stands for "the one he uses"
  fresh(); saveTaiTransportPreference('qwen-apple');
  await companion(async ({ rail }) => {
    const pill = () => q<HTMLButtonElement>(rail, more)!;
    assert.equal(pill().getAttribute('aria-expanded'), 'false'); assert.equal(has(rail, macgpt), false); assert.equal(has(rail, notes), false);
    assert.equal(has(rail, '[data-tai-mode-option="fixture"]'), false); assert.equal(has(rail, '[data-tai-model-card="qwen-apple"]'), true, 'the other cards stand as before'); assert.equal(has(rail, '[data-tai-model-card="apple-intelligence"]'), false);
    await click(pill(), 'More brains'); assert.equal(pill().getAttribute('aria-expanded'), 'true'); assert.equal(has(rail, macgpt), true); assert.equal(has(rail, notes), true);
    await click(pill(), 'again'); assert.equal(has(rail, macgpt), false, 'put away');
    await click(pill(), 'open'); await pickCard(rail, 'macgpt');
    assert.equal(q(rail, `${macgpt} [role="radio"]`)!.getAttribute('aria-checked'), 'true', 'MacGPT is picked');
    assert.equal(q(rail, '[data-tai-mode-selector]')!.getAttribute('data-tai-picked'), 'macgpt'); assert.equal(loadTaiTransportPreference(), 'macgpt', 'and saved as ever');
    assert.equal(q(rail, '[data-tai-model-settings]')!.getAttribute('data-tai-model-settings'), 'macgpt');
    assert.equal(pill().disabled, true, 'the picked one is never hidden'); assert.equal(pill().getAttribute('aria-expanded'), 'true');
  });
  for (const saved of ['macgpt', 'text'] as const) {
    saveTaiTransportPreference(saved);
    await companion(async ({ rail }) => {
      assert.equal(has(rail, macgpt), true, `${saved} saved: shown without a press`); assert.equal(has(rail, notes), true); assert.equal(q<HTMLButtonElement>(rail, more)!.disabled, true);
      await pickCard(rail, 'qwen-apple'); assert.equal(q<HTMLButtonElement>(rail, more)!.disabled, false, 'free again once another is picked'); assert.equal(has(rail, macgpt), false);
    });
  }
  saveTaiTransportPreference('apple-intelligence');
});

await provesAsync({ ...C, id: 'v68811.s5.gb.ui.the_quiet_pills_open_the_real_panels_and_the_links_ask_for_her_pages', sourceRef: 'TaiAppHost rail usage slot, TaiRailLinks, DetailPill folds; TaiCompanion Tools fold' }, async () => {
  fresh(); saveTaiTransportPreference('apple-intelligence');
  await companion(async ({ rail, usage, views }) => {
    const open = async (slot: ParentNode, fold: string, panel: string) => {
      assert.equal(has(document, panel), false, `${fold}: its panel is not on the page before the press`);
      await click(q(slot, `[data-tai-rail-fold="${fold}"] .ui-detail-pill`), fold);
      assert.equal(has(document, `.ui-popover ${panel}`), true, `${fold}: ${panel} in a popover`);
      await click(q(document, '.ui-popover [aria-label*="Close"]'), `close ${fold}`); assert.equal(has(document, panel), false);
    };
    await open(rail, 'tools', 'section[data-tai-tools]');
    await open(rail, 'wake', '[data-tai-wake-phrases] [data-tai-ambient-setting]');
    await open(usage, 'shortcuts', '[data-tai-shortcuts]');
    await open(usage, 'readiness', 'section[data-tai-readiness]');
    assert.deepEqual([...usage.querySelectorAll('[data-tai-rail-link]')].map(b => b.textContent), ['Activity', 'Abilities', 'System & Remote', 'Check-up']);
    assert.equal(has(rail, '[data-tai-history-link]'), false, 'one way to Activity, not two'); assert.equal(has(usage, '[data-open-diagnostics]'), false);
    for (const id of ['tai-activity', 'tai-capabilities', 'tai-native']) await click(q(usage, `[data-tai-rail-link="${id}"]`), id);
    assert.deepEqual(views, ['tai-activity', 'tai-capabilities', 'tai-native']);
    takePendingLabView(); await click(q(usage, '[data-tai-rail-link="checkup"]'), 'Check-up');
    const asked = takePendingLabView(); assert.ok(asked, 'a view of Check-up is asked for'); assert.equal(labPageFor(asked), 'tia-checkup');
  });
});

/* ── the paid picker ── */
const mount = async () => {
  const host = document.createElement('div'); document.body.append(host); const root = createRoot(host);
  await act(async () => root.render(<TaiPaidCloudSettings />)); await settle();
  return { host, unmount: async () => { await act(async () => root.unmount()); host.remove(); document.querySelectorAll('.ui-popover').forEach(p => p.remove()); } };
};
const attr = (h: ParentNode, name: string) => [...h.querySelectorAll(`[${name}]`)].map(e => e.getAttribute(name)!);
const sheet = () => q(document, '[data-tai-paid-sheet]');
const openSheet = async (h: ParentNode) => click(q(h, '[data-tai-paid-all]'), 'All models');
const rows = () => attr(sheet()!, 'data-tai-paid-row');
const pillsOf = (h: ParentNode) => attr(h, 'data-tai-paid-model');
const provider = (h: ParentNode, id: string) => click(q(h, `[data-tai-paid-provider] [data-segment="${id}"]`), id);
const reactProps = (el: Element) => (el as unknown as Record<string, any>)[Object.keys(el).find(k => k.startsWith('__reactProps'))!];
const type = async (text: string) => { await act(async () => { reactProps(q(document, '[data-tai-paid-filter] input') ?? q(document, 'input[data-tai-paid-filter]')!).onChange({ target: { value: text } }); }); await settle(20); };
const ofProvider = (ids: string[], p: string) => ids.every(id => paidModelOf(id)!.provider === p);

/** Every model-specific control is that model's own record's. */
const controlsAreOf = (h: HTMLElement, id: string) => {
  const m = paidModelOf(id)!, word = (l: string) => (l === 'xhigh' ? 'Extra high' : `${l[0]!.toUpperCase()}${l.slice(1)}`);
  assert.equal(paidChoice()!.model, id); assert.equal(paidChoice()!.level, spokenLevel(m));
  const level = q(h, '[data-tai-paid-level]')!; assert.equal(level.querySelector('.taui-control-head span')!.textContent, m.levelName);
  assert.equal(level.querySelector('[role="radiogroup"]')!.getAttribute('aria-label'), m.levelName);
  assert.deepEqual([...level.querySelectorAll('[role="radio"]')].map(b => b.textContent), m.levels.map(word), `${id}: its levels`);
  assert.deepEqual([...q(h, '[data-tai-paid-output]')!.querySelectorAll('[role="radio"]')].map(b => b.textContent), [1024, 2048, 4096, 8192, 16384].filter(n => n <= m.maxOutput).map(n => `${n / 1024}K`), `${id}: its output steps`);
  assert.deepEqual(attr(h, 'data-tai-paid-tool'), paidToolOffers(m).map(t => t.id), `${id}: its tools`);
  assert.match(q(h, '[data-tai-paid-key]')!.textContent!, m.provider === 'gemini' ? /Gemini key from Accounts › Gemini/ : /Claude key from Accounts › Claude/);
  assert.equal(q(h, '[data-tai-paid-models] .taui-control-head strong')!.textContent, m.label);
  assert.equal(has(h, 'select'), false); assert.equal(has(document, 'select'), false, 'no native dropdown');
};

await provesAsync({ ...C, id: 'v68811.s5.gb.ui.pills_and_sheet_hold_one_provider_and_the_chosen_unpinned_model_stands_beside_the_pins', sourceRef: 'TaiPaidModelPicker.tsx; TaiPaidCloudSettings provider order' }, async () => {
  fresh(); selectPaidCard(true);
  const m = await mount();
  try {
    assert.deepEqual([...m.host.querySelectorAll('[data-tai-paid-provider] [data-segment]')].map(s => s.textContent), ['Claude', 'Gemini']);
    for (const p of ['gemini', 'anthropic'] as const) {
      await provider(m.host, p);
      const pinned = modelsOf(p).slice(0, 3).map(x => x.id), current = paidChoice()!.model;
      assert.deepEqual(pillsOf(m.host), pinned.includes(current) ? pinned : [...pinned, current], `${p}: the pins, and the chosen one when it is not among them`);
      assert.ok(ofProvider(pillsOf(m.host), p));
      assert.equal(q(m.host, `[data-tai-paid-model="${current}"]`)!.getAttribute('aria-checked'), 'true');
      await openSheet(m.host);
      assert.equal(sheet()!.getAttribute('data-tai-paid-sheet'), p); assert.deepEqual([...rows()].sort(), modelsOf(p).map(x => x.id).sort(), `${p}: every model of this provider, once`);
      assert.deepEqual(attr(sheet()!, 'data-tai-paid-group'), ['pinned', 'all']);
      await click(q(sheet()!.closest('.ui-popover') ?? document, '[aria-label*="Close"]'), 'close'); assert.equal(sheet(), null);
    }
    // an unpinned one, chosen from the sheet, is the selected pill beside the pins
    const other = modelsOf('anthropic').slice(3).find(x => x.id !== paidChoice()!.model)!.id;
    await openSheet(m.host); await click(q(document, `[data-tai-paid-row="${other}"] .tai-pick-model`), other);
    assert.deepEqual(pillsOf(m.host), [...modelsOf('anthropic').slice(0, 3).map(x => x.id), other]); assert.equal(q(m.host, `[data-tai-paid-model="${other}"]`)!.getAttribute('aria-checked'), 'true');
  } finally { await m.unmount(); fresh(); }
});

await provesAsync({ ...C, id: 'v68811.s5.gb.ui.the_sheet_filters_pins_and_unpins_and_a_fourth_is_refused_with_why', sourceRef: 'TaiPaidModelPicker.tsx row, groups, togglePaidPin' }, async () => {
  fresh(); selectPaidCard(true);
  const m = await mount();
  try {
    await provider(m.host, 'anthropic'); await openSheet(m.host);
    const all = modelsOf('anthropic'), [a, , , d] = all.map(x => x.id);
    await type(all[3]!.label.toUpperCase()); assert.deepEqual(rows(), [d], 'by name, any case');
    await type('zzz-nothing'); assert.deepEqual(rows(), []); assert.match(q(document, '[data-tai-paid-none]')!.textContent!, /No Claude model matches/);
    await type(''); assert.equal(rows().length, all.length);
    const pin = (id: string) => q<HTMLButtonElement>(document, `[data-tai-paid-pin="${id}"]`)!, status = () => q(sheet()!.closest('.ui-popover') ?? document, '[role="status"]')!.textContent!;
    assert.equal(pin(d!).getAttribute('aria-pressed'), 'false'); await click(pin(d!), 'a fourth pin');
    assert.equal(status(), '3 are pinned already. Unpin one first.'); assert.equal(pin(d!).getAttribute('aria-pressed'), 'false'); assert.equal(taiPrefGet(PAID_PINS_KEY), null);
    await click(pin(a!), 'unpin the first'); assert.equal(pin(a!).getAttribute('aria-pressed'), 'false');
    await click(pin(d!), 'pin the fourth'); assert.equal(pin(d!).getAttribute('aria-pressed'), 'true');
    assert.ok(sheet(), 'pinning leaves the sheet open');
    const pills = pillsOf(m.host); assert.ok(pills.includes(d!)); assert.equal(pills.includes(a!), paidChoice()!.model === a, 'an unpinned model stays only while chosen');
    assert.equal(q(document, '[data-tai-paid-group="pinned"]')!.querySelectorAll('[data-tai-paid-row]').length, 3);
  } finally { await m.unmount(); fresh(); }
});

await provesAsync({ ...C, id: 'v68811.s5.gb.ui.a_row_closes_the_sheet_and_every_control_follows_that_models_own_record', sourceRef: 'TaiPaidCloudSettings pickModel; paidChoice records' }, async () => {
  fresh(); selectPaidCard(true);
  const m = await mount();
  try {
    for (const p of ['anthropic', 'gemini'] as const) {
      await provider(m.host, p);
      for (const x of modelsOf(p)) {
        await openSheet(m.host); await click(q(document, `[data-tai-paid-row="${x.id}"] .tai-pick-model`), x.id);
        assert.equal(sheet(), null, 'the sheet closes'); controlsAreOf(m.host, x.id);
      }
    }
    assert.equal(paidModels().length, modelsOf('anthropic').length + modelsOf('gemini').length);
  } finally { await m.unmount(); fresh(); }
});

await provesAsync({ ...C, id: 'v68811.s5.gb.ui.a_newly_added_record_appears_first_as_a_pill_and_in_the_sheet', sourceRef: 'paidChoice.ts paidModels; paidPins.ts defaults' }, async () => {
  fresh(); selectPaidCard(true);
  const claude = EXACT_MODEL_CONTRACTS as ExactModelContract[], had = claude.length, sonnet = claude.find(c => c.model === 'claude-sonnet-5-5')!;
  claude.push({ ...sonnet, model: 'claude-made-up-9', label: 'Claude Made Up 9', released: '2099-01-01', efforts: ['medium', 'max'], defaultEffort: 'max', maxOutput: 4444, hostedTools: ['webSearch'] });
  const m = await mount();
  try {
    await provider(m.host, 'anthropic');
    assert.equal(pillsOf(m.host)[0], 'claude-made-up-9'); assert.equal(q(m.host, '[data-tai-paid-model="claude-made-up-9"]')!.textContent, 'Made Up 9');
    await openSheet(m.host); assert.equal(rows()[0], 'claude-made-up-9');
    await click(q(document, '[data-tai-paid-row="claude-made-up-9"] .tai-pick-model'), 'the new one'); controlsAreOf(m.host, 'claude-made-up-9');
  } finally { await m.unmount(); claude.splice(had); fresh(); }
});

finishEvidenceSuite('v6.8.8.11 s5 Gate B mounted: the streamlined rail and the paid model picker');
