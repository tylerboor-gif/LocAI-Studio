// v6.8.8.7 session 4, Gate P mounted: "Apple + Paid Cloud". Real components (TestLab with its real TaiAppHost for the brain list,
// TaiConversation for the card's props, TaiPaidCloudSettings, TiaQuotaChip, TaiSessionUsage, PrivateCloudUse) on the real paid
// state; keys are made up and set through setPaidKeysForTests; no model, no provider call, no network. $0.
// Proves: P1 the card sits right after Apple + Private Cloud; choosing it sets the paid choice and the host does not save the
// choice (onSelectMode gets {sessionOnly:true}, the saved next-session card stays) while another card clears it and is saved;
// its settings show only while it is selected and Brains settings no longer carry a paid block; (v6.8.8.11 s5: the pills are the provider's
// three pins, every other model is in "All models": v68811-s5-gate-b-ui.tsx) the card is never blocked (v6.8.8.10
// s5 Z0.2: with Zero-egress on or Paid brain off it is still chosen and carries a note); P4/P7 the settings are the line-up as pills (Hydrogen, then Sonnet 5.6 on switching to Claude), levels and
// output from the record, the record's own tools as toggles, all off, none for computer use; P3 the chip leads with Apple's
// mark and the provider's glyph, never the words "Private cloud:"; P6 turning a source on with Zero-egress on says Zero-egress is
// off now; P9 the usage line and the use page tell what a paid conversation cost.
import '../support/setup';
import { strict as assert } from 'node:assert';
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { TestLab } from '../../src/pages/TestLab';
import { BannerSlot } from '../../src/components/TipsSlot';
import { TaiPaidCloudSettings } from '../../src/components/TaiPaidCloudSettings';
import { CloudMaySee, takePaidSightRequest } from '../../src/components/TaiPaidSight';
import { TiaQuotaChip } from '../../src/components/TiaQuotaChip';
import { TaiSessionUsage } from '../../src/components/TaiSessionUsage';
import { PrivateCloudUse } from '../../src/components/PrivateCloudUse';
import { PROVIDER_GLYPH } from '../../src/providerTints';
import { idbPutStrict } from '../../src/utils/idb';
import { loadTaiTransportPreference, saveTaiTransportPreference } from '../../src/utils/tai/voicePrefs';
import { resetModelConfigForTests } from '../../src/utils/tai/modelConfig';
import { newTaiSession } from '../../src/utils/tai/sessionProtocol';
import { loadCloudPrefs, saveCloudPrefs, CLOUD_PREF_DEFAULTS } from '../../src/utils/tai/cloudPrefs';
import { setPaidBrainAllowed, PAID_CARD_OFF_NOTE, PAID_CARD_ZERO_EGRESS_NOTE } from '../../src/utils/tai/brains/paidBrainPrefs';
import { loadPaidSight, ZERO_EGRESS_OFF_LINE } from '../../src/utils/tai/brains/paidSight';
import { paidChoice, paidModelOf, paidModels, setPaidChoice, setPaidKeysForTests, resetPaidBrainForTests, noteSpend, selectPaidCard, PAID_DEFAULT_MODEL } from '../../src/utils/tai/brains/paidBrain';
import { pinnedModels } from '../../src/utils/tai/brains/paidPins';
import { resetPccAccountForTests, setPccAccountTransportForTests, type PccUse, type UseCounts } from '../../src/utils/tai/brains/pccAccount';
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
  if (path === '/tai/gemini/broker-status') return Response.json({ kind: 'broker', reachable: true });
  return Response.json({ error: 'No launcher and no provider in this test' }, { status: 503 });
}) as typeof fetch;
const KEYS = { gemini: 'made-up-gemini-key', anthropic: 'made-up-claude-key' };
const keys = (have: Partial<Record<'gemini' | 'anthropic', boolean>> = { gemini: true, anthropic: true }) => setPaidKeysForTests(p => (have[p] ? KEYS[p] : ''));
const fresh = () => { resetPaidBrainForTests(); localStorage.clear(); resetPccAccountForTests(); resetModelConfigForTests(); saveCloudPrefs({ ...CLOUD_PREF_DEFAULTS }); setPaidBrainAllowed(true); /* v6.8.8.10 s5 (0.1, rule 19): the card is chosen only while his Paid brain permission is on */ };
const mount = async (el: React.ReactElement, ms = 60) => {
  const host = document.createElement('div'); document.body.append(host); const root = createRoot(host);
  await act(async () => root.render(el)); await settle(ms);
  return { host, rerender: async (e: React.ReactElement) => { await act(async () => root.render(e)); await settle(30); }, unmount: async () => { await act(async () => root.unmount()); host.remove(); } };
};
const q = <T extends Element = HTMLElement>(h: ParentNode, sel: string) => h.querySelector(sel) as T;
const click = async (el: Element | null | undefined, what = 'the control') => { assert.ok(el, `${what} is there`); await act(async () => { (el as HTMLElement).click(); }); await settle(30); };
const switchOf = (el: Element | null) => (el?.getAttribute('role') === 'switch' ? el : el?.querySelector('[role="switch"]') ?? el) as HTMLElement;

/* ── P1: the brain list, with the real host ── */
await provesAsync({ ...C, id: 'v6887.s4.p1.the_paid_card_follows_apple_private_cloud_choosing_it_is_the_choice_and_the_host_does_not_save_it', sourceRef: 'TaiConversation (paidSelected, onSelectPaid, sessionOnly) → TaiAppHost onSelectMode; TaiModelSettings' }, async () => {
  fresh(); keys(); saveTaiTransportPreference('apple-intelligence');
  await idbPutStrict('test-lab:experiments:v1', JSON.stringify([{ id: 'tai-companion', status: 'experiment', note: '', updatedAt: 0 }]));
  const host = document.createElement('div'), rail = document.createElement('div'), usage = document.createElement('div'); document.body.append(host, rail, usage);
  const root = createRoot(host);
  const cards = () => [...rail.querySelectorAll('[data-tai-model-card]')].map(c => c.getAttribute('data-tai-model-card'));
  const picked = (id: string) => rail.querySelector(`[data-tai-model-card="${id}"] [role="radio"]`)?.getAttribute('aria-checked');
  try {
    await act(async () => root.render(<><BannerSlot /><TestLab active settingsRailEl={rail} usageRailEl={usage} onNavigate={async () => { throw Error('No automatic navigation'); }} /></>)); await settle();
    assert.deepEqual(cards().slice(0, 3), ['qwen-apple', 'paid-apple', 'xai-realtime'], 'directly after Apple + Private Cloud (v6.8.8.9 s2, E2: the Qwen card before it is retired)');
    assert.match(rail.querySelector('[data-tai-model-card="paid-apple"]')!.textContent!, /Apple \+ Paid Cloud/); assert.match(rail.querySelector('[data-tai-model-card="qwen-apple"]')!.textContent!, /Apple \+ Private Cloud/);
    assert.equal(picked('apple-intelligence'), 'true'); assert.equal(picked('paid-apple'), 'false'); assert.equal(paidChoice(), null); assert.equal(rail.querySelector('[data-tai-paid-settings]'), null, 'its settings are not shown until it is selected');
    // choose the paid card: the choice is set, the card is the one chosen, the saved next-session card stays
    await click(rail.querySelector('[data-tai-card-pick="paid-apple"]'), 'the paid card');
    assert.ok(paidChoice(), 'choosing the card is the choice'); assert.equal(paidChoice()!.model, PAID_DEFAULT_MODEL);
    assert.equal(picked('paid-apple'), 'true'); assert.equal(picked('qwen-apple'), 'false', 'the two cards share a mode but only one is chosen');
    // v6.8.8.13 s5 (C2, rule 19): with Apple on its own no longer the picked one, its card waits under More brains
    assert.equal(picked('apple-intelligence'), undefined, 'put away');
    await click(rail.querySelector('[data-tai-more-brains]'), 'More brains'); assert.equal(picked('apple-intelligence'), 'false'); await click(rail.querySelector('[data-tai-more-brains]'), 'More brains again');
    assert.equal(loadTaiTransportPreference(), 'apple-intelligence', 'the host did not save it: after a restart the card before is selected');
    const settings = rail.querySelector('[data-tai-model-settings="paid-apple"]')!; assert.ok(settings, 'its settings show under the list'); assert.ok(settings.querySelector('[data-tai-paid-settings]'));
    assert.equal(settings.getAttribute('data-provider'), 'gemini', 'wearing Gemini\'s accent');
    assert.doesNotMatch(rail.textContent!, /Answers deep turns/);
    // another card clears it, and that one is saved
    await click(rail.querySelector('[data-tai-mode-option="qwen-apple"]'), 'Apple + Private Cloud');
    assert.equal(paidChoice(), null, 'another card clears the choice'); assert.equal(picked('qwen-apple'), 'true'); assert.equal(picked('paid-apple'), 'false'); assert.equal(loadTaiTransportPreference(), 'qwen-apple', 'a card other than the paid one is saved as ever');
    assert.equal(rail.querySelector('[data-tai-paid-settings]'), null, 'its settings are gone');
    // choosing it again, then leaving it for a card that is not a Qwen/Apple one
    await click(rail.querySelector('[data-tai-card-pick="paid-apple"]'), 'the paid card'); assert.ok(paidChoice()); assert.equal(loadTaiTransportPreference(), 'qwen-apple', 'still the earlier saved card');
    await click(rail.querySelector('[data-tai-more-brains]'), 'More brains');   // v6.8.8.11 s5 (Gate B, rule 19): Notes only waits there
    await click(rail.querySelector('[data-tai-mode-option="text"]'), 'Notes only'); assert.equal(paidChoice(), null, 'Notes only clears it too');
  } finally { await act(async () => root.unmount()); host.remove(); rail.remove(); usage.remove(); fresh(); saveTaiTransportPreference('apple-intelligence'); }
});

// v6.8.8.10 s5 (Z0.2, rule 19; was v6887.s4.p6.zero_egress_blocks_the_paid_card_with_its_reason_and_off_frees_it): the card is never blocked.
await provesAsync({ ...C, id: 'v6887.s4.p6.zero_egress_leaves_the_paid_card_clickable_with_its_note_and_off_clears_it', sourceRef: 'TaiAppHost (standing: paidCardStandingNote), TaiConversation (card.standing)' }, async () => {
  fresh(); keys();
  await idbPutStrict('test-lab:experiments:v1', JSON.stringify([{ id: 'tai-companion', status: 'experiment', note: '', updatedAt: 0 }]));
  saveCloudPrefs({ zeroEgress: true });
  const host = document.createElement('div'), rail = document.createElement('div'), usage = document.createElement('div'); document.body.append(host, rail, usage);
  const root = createRoot(host);
  try {
    await act(async () => root.render(<><BannerSlot /><TestLab active settingsRailEl={rail} usageRailEl={usage} onNavigate={async () => { throw Error('No automatic navigation'); }} /></>)); await settle();
    const card = () => rail.querySelector('[data-tai-model-card="paid-apple"]')!;
    assert.ok(!card().hasAttribute('data-blocked'), 'not blocked'); assert.notEqual(card().querySelector('[role="radio"]')!.getAttribute('aria-disabled'), 'true');
    assert.equal(card().querySelector('[data-tai-card-standing]')!.textContent, PAID_CARD_ZERO_EGRESS_NOTE, 'it says why it will not answer');
    await click(rail.querySelector('[data-tai-card-pick="paid-apple"]'), 'the paid card');
    assert.ok(paidChoice(), 'pressing it chooses it'); assert.ok(rail.querySelector('[data-tai-paid-settings]'), 'and its settings open');
    await act(async () => { saveCloudPrefs({ zeroEgress: false }); }); await settle(80);
    await act(async () => root.render(<><BannerSlot /><TestLab active settingsRailEl={rail} usageRailEl={usage} onNavigate={async () => { throw Error('No automatic navigation'); }} /></>)); await settle();
    assert.equal(card().querySelector('[data-tai-card-standing]'), null, 'Zero-egress off with the switch on: no note');
  } finally { await act(async () => root.unmount()); host.remove(); rail.remove(); usage.remove(); fresh(); saveTaiTransportPreference('apple-intelligence'); }
});

await provesAsync({ ...C, id: 'v68810.z0.2.ui.the_paid_card_is_chosen_with_paid_brain_off_and_shows_its_note', sourceRef: 'TaiAppHost (onSelectPaid selects freely), TaiConversation ([data-tai-card-standing])' }, async () => {
  fresh(); keys(); setPaidBrainAllowed(false); saveTaiTransportPreference('apple-intelligence');
  await idbPutStrict('test-lab:experiments:v1', JSON.stringify([{ id: 'tai-companion', status: 'experiment', note: '', updatedAt: 0 }]));
  const host = document.createElement('div'), rail = document.createElement('div'), usage = document.createElement('div'); document.body.append(host, rail, usage);
  const root = createRoot(host);
  try {
    await act(async () => root.render(<><BannerSlot /><TestLab active settingsRailEl={rail} usageRailEl={usage} onNavigate={async () => { throw Error('No automatic navigation'); }} /></>)); await settle();
    const card = () => rail.querySelector('[data-tai-model-card="paid-apple"]')!;
    assert.ok(!card().hasAttribute('data-blocked')); assert.equal(card().querySelector('[data-tai-card-standing]')!.textContent, PAID_CARD_OFF_NOTE);
    assert.ok(card().contains(card().querySelector('[data-tai-card-standing]')), 'the note is inside the card');
    await click(rail.querySelector('[data-tai-card-pick="paid-apple"]'), 'the paid card');
    assert.ok(paidChoice(), 'chosen with the switch off'); assert.equal(card().querySelector('[role="radio"]')!.getAttribute('aria-checked'), 'true');
    assert.ok(rail.querySelector('[data-tai-paid-settings]'), 'its settings open'); assert.equal(card().querySelector('[data-tai-card-standing]')!.textContent, PAID_CARD_OFF_NOTE);
  } finally { await act(async () => root.unmount()); host.remove(); rail.remove(); usage.remove(); fresh(); saveTaiTransportPreference('apple-intelligence'); }
});

/* ── the settings under the list: P4, P7 ── */
await provesAsync({ ...C, id: 'v6887.s4.p4.settings_show_the_lineup_as_pills_hydrogen_then_sonnet_on_switching_and_the_records_own_tools_all_off', sourceRef: 'TaiPaidCloudSettings.tsx (provider, model pills, levels, output, tools)' }, async () => {
  fresh(); keys(); selectPaidCard(true);
  const m = await mount(<TaiPaidCloudSettings />);
  try {
    const ids = () => [...m.host.querySelectorAll('[data-tai-paid-model]')].map(b => b.getAttribute('data-tai-paid-model'));
    const pillsOn = () => [...m.host.querySelectorAll('[data-tai-paid-model][aria-checked="true"]')].map(b => b.getAttribute('data-tai-paid-model'));
    assert.deepEqual(ids(), ['gemini-4-argon', 'gemini-4-carbon', 'gemini-4-hydrogen'], 'Gemini\'s first three, pinned (v6.8.8.11 s5, rule 19: the rest are in "All models")'); assert.deepEqual(pillsOn(), ['gemini-4-hydrogen']);
    assert.deepEqual([...m.host.querySelectorAll('[data-tai-paid-model]')].map(b => b.textContent), ['Argon', 'Carbon', 'Hydrogen']);
    assert.equal(q(m.host, '[data-tai-paid-settings]').getAttribute('data-provider'), 'gemini');
    assert.deepEqual([...m.host.querySelectorAll('[data-tai-paid-provider] [data-segment]')].map(s => s.textContent), ['Claude', 'Gemini']);
    assert.doesNotMatch(m.host.textContent!, /Answers deep turns|Off: TIA costs nothing/, 'no on/off toggle: the card is the choice');
    // the record's own tools, from the record, all off
    const toolIds = () => [...m.host.querySelectorAll('[data-tai-paid-tool]')].map(b => b.getAttribute('data-tai-paid-tool'));
    assert.deepEqual(toolIds(), ['googleSearch', 'urlContext', 'codeExecution', 'mapsGrounding']); assert.ok([...m.host.querySelectorAll('[data-tai-paid-tool]')].every(t => switchOf(t).getAttribute('aria-checked') === 'false'), 'all off');
    assert.deepEqual(paidChoice()!.tools, []); // v6.8.8.10 s4 (rule 19): computer use is still never one of the provider's own hosted tool toggles (ids above, unchanged); the card carries one line that says Browser computer use is off by default and where to turn it on
    assert.ok(!toolIds().some(id => /computer/i.test(id ?? '')), 'computer use is never one of the hosted tool toggles');
    const browserLine = q(m.host, '[data-tai-paid-browser-use]'); assert.equal(browserLine.getAttribute('data-tai-paid-browser-use'), 'off', 'off with no switch set');
    assert.match(browserLine.textContent!, /Browser computer use: off\. Turn on Browser computer use under Abilities › Overview › Spending money/);
    await click(switchOf(q(m.host, '[data-tai-paid-tool="googleSearch"]')), 'Google Search');
    assert.deepEqual(paidChoice()!.tools, ['googleSearch'], 'the toggle sets the choice\'s tools'); assert.equal(switchOf(q(m.host, '[data-tai-paid-tool="googleSearch"]')).getAttribute('aria-checked'), 'true');
    assert.equal(switchOf(q(m.host, '[data-tai-paid-tool="urlContext"]')).getAttribute('aria-checked'), 'false', 'no other tool moved');
    await click(switchOf(q(m.host, '[data-tai-paid-tool="googleSearch"]'))); assert.deepEqual(paidChoice()!.tools, [], 'off again');
    // Claude: Sonnet 5.6 (v6.8.8.13 s2, Ty's ruling, rule 19; was 5.5), its record's tools
    await click([...m.host.querySelectorAll('[data-tai-paid-provider] [data-segment]')].find(s => s.getAttribute('data-segment') === 'anthropic'), 'the Claude pill');
    assert.equal(paidChoice()!.model, 'claude-sonnet-5-6', 'switching provider to Claude picks Sonnet 5.6');
    assert.deepEqual(ids(), pinnedModels('anthropic').map(x => x.id), 'Claude\'s three pins, and none of Gemini\'s'); assert.equal(ids().length, 3); assert.ok(ids().includes('claude-sonnet-5-6')); assert.deepEqual(pillsOn(), ['claude-sonnet-5-6']);
    assert.equal(q(m.host, '[data-tai-paid-settings]').getAttribute('data-provider'), 'claude'); assert.match(q(m.host, '[data-tai-paid-level]').textContent!, /Effort/);
    assert.deepEqual(toolIds(), ['webSearch', 'urlContext', 'codeInterpreter']); assert.ok([...m.host.querySelectorAll('[data-tai-paid-tool]')].every(t => switchOf(t).getAttribute('aria-checked') === 'false'));
    assert.match(q(m.host, '[data-tai-paid-key]').textContent!, /Claude key from Accounts › Claude/);
    await click(switchOf(q(m.host, '[data-tai-paid-tool="webSearch"]'))); assert.deepEqual(paidChoice()!.tools, ['webSearch']);
    await click(q(m.host, '[data-tai-paid-model="claude-opus-5-6"]'), 'the Opus pill (Gate Z.0.1: the newest Opus is the pinned one)'); assert.equal(paidChoice()!.model, 'claude-opus-5-6'); assert.deepEqual(paidChoice()!.tools, [], 'a new model starts with its tools off');
    assert.ok(paidModelOf(paidChoice()!.model)!.levels.includes(paidChoice()!.level), 'at a level its record allows');
    await click([...m.host.querySelectorAll('[data-tai-paid-provider] [data-segment]')].find(s => s.getAttribute('data-segment') === 'gemini'), 'the Gemini pill'); assert.equal(paidChoice()!.model, 'gemini-4-hydrogen', 'back to Hydrogen');
    assert.equal(paidModels().length, 10);   // Gate Z.0.1: Claude Opus 5.6 and Sonnet 5.6
    // what it may see leads to the one card
    takePaidSightRequest(); await click([...m.host.querySelectorAll('button')].find(b => b.textContent === 'What it may see'), 'the What it may see pill'); assert.equal(takePaidSightRequest(), true);
  } finally { await m.unmount(); fresh(); }
});

/* ── P3: the chip ── */
const served = () => (async () => new Response('{}', { status: 503 })) as unknown as typeof fetch;
await provesAsync({ ...C, id: 'v6887.s4.p3.the_chip_leads_with_apples_mark_and_the_paid_models_providers_glyph_never_the_words_private_cloud', sourceRef: 'TiaQuotaChip.tsx, providerTints.ts PROVIDER_GLYPH' }, async () => {
  fresh(); keys(); setPccAccountTransportForTests(served());
  assert.equal(PROVIDER_GLYPH.apple, '', 'Apple\'s own mark'); assert.equal(PROVIDER_GLYPH.gemini, '✦'); assert.equal(PROVIDER_GLYPH.anthropic, 'C');
  const m = await mount(<TiaQuotaChip />, 120);
  try {
    const chip = () => q(m.host, '[data-tia-quota-chip]');
    assert.ok(chip().textContent!.startsWith(`${PROVIDER_GLYPH.apple} `), 'Apple\'s mark first'); assert.doesNotMatch(chip().textContent!, /Private cloud:/, 'the words are gone from the chip');
    assert.equal(q(m.host, '[data-tia-pcc-count] [aria-label]').getAttribute('aria-label'), 'Apple\'s private cloud', 'the mark still has its name for a screen reader'); assert.equal(q(m.host, '[data-tia-paid-spend]'), null);
    const h = paidModelOf(PAID_DEFAULT_MODEL)!; await act(async () => { setPaidChoice({ model: h.id, level: h.defaultLevel, maxOutput: 2048 }); }); await settle(30);
    assert.equal(q(m.host, '[data-tia-paid-spend]').textContent, ` · ${PROVIDER_GLYPH.gemini} $0.00`, 'Gemini\'s glyph before the paid spend'); assert.equal(q(m.host, '[data-tia-paid-spend] [aria-label]').getAttribute('aria-label'), 'Gemini 4 Hydrogen');
    const s = paidModelOf('claude-sonnet-5-5')!; await act(async () => { setPaidChoice({ model: s.id, level: s.defaultLevel, maxOutput: 2048 }); noteSpend(0.0432, { conversation: 'c', model: s.id, what: 'answer' }); }); await settle(30);
    assert.equal(q(m.host, '[data-tia-paid-spend]').textContent, ` · ${PROVIDER_GLYPH.anthropic} $0.04`, 'a Claude model: Claude\'s glyph'); assert.ok(chip().textContent!.startsWith(PROVIDER_GLYPH.apple), 'the private cloud\'s count still comes first');
    assert.doesNotMatch(chip().textContent!, /Private cloud:|Claude Sonnet/);
  } finally { await m.unmount(); setPccAccountTransportForTests(null); fresh(); }
});

/* ── P6, rewritten for v6.8.8.11 s5 (Gate C2, rule 19): each source's own row says Zero-egress is off now ── */
await provesAsync({ ...C, id: 'v6887.s4.p6.turning_a_source_on_with_zero_egress_on_turns_it_off_and_the_row_says_so', sourceRef: 'CloudMaySee (ZERO_EGRESS_OFF_LINE), paidSight.ts setPaidMaySee' }, async () => {
  fresh(); saveCloudPrefs({ zeroEgress: true });
  const m = await mount(<><CloudMaySee source="calendar" /><CloudMaySee source={'notes' as never} /></>);
  try {
    const sw = (s: string) => q(m.host, `[data-tai-cloud-may-see="${s}"]`);
    assert.equal(q(m.host, '[data-tai-paid-sight-zero]'), null, 'nothing said before he does anything');
    await click(sw('calendar'), 'the calendar switch');
    assert.deepEqual(loadPaidSight(), { calendar: true }); assert.equal(loadCloudPrefs().zeroEgress, false, 'Zero-egress is off now');
    assert.equal(q(m.host, '[data-tai-paid-sight-zero]').textContent, ZERO_EGRESS_OFF_LINE);
    await click(sw('notes'), 'the notes switch');
    assert.equal(m.host.querySelectorAll('[data-tai-paid-sight-zero]').length, 1, 'a later change that turned nothing off says nothing');
    saveCloudPrefs({ zeroEgress: true });
    await click(sw('notes'), 'notes off'); await click(sw('notes'), 'and on'); assert.equal(loadCloudPrefs().zeroEgress, false);
  } finally { await m.unmount(); fresh(); }
});

/* ── P9: what a paid conversation cost, said ── */
const sessionOf = (id: string, route: Record<string, unknown>) => ({ ...newTaiSession({ sessionId: id, mode: 'qwen-apple', at: 1 }), state: 'listening',
  turns: [{ id: 'a', role: 'assistant', responseId: 'r', source: 'qwen-local', generatedText: 'Sure.', route, startedAt: 1, updatedAt: 2 }] }) as never;
await provesAsync({ ...C, id: 'v6887.s4.p9.the_usage_line_tells_what_this_conversation_cost_on_his_own_key_whoever_answered_last', sourceRef: 'TaiSessionUsage.tsx (data-tai-usage-conversation-paid, paidSpendOfConversation)' }, async () => {
  fresh();
  const at = 1_760_000_000_000; noteSpend(0.02, { conversation: 'conv-paid', model: 'gemini-4-hydrogen', what: 'answer', at }); noteSpend(0.01, { conversation: 'conv-paid', model: 'gemini-4-hydrogen', what: 'query', at: at + 1 }); noteSpend(null, { conversation: 'conv-paid', model: 'gemini-4-hydrogen', what: 'answer', at: at + 2 });
  const m = await mount(<TaiSessionUsage session={sessionOf('conv-paid', { answeredBy: 'qwen', deepBrain: 'pcc' })} />);
  try {
    assert.equal(q(m.host, '[data-tai-usage-conversation-paid]').textContent, 'This conversation: $0.03 on your own key for the paid deep brain (3 calls, 1 without a price).', 'told even though the private cloud answered last');
    assert.match(m.host.textContent!, /Apple’s private cloud · \$0 to LocAI/, 'her own last turn is still as it was');
    await m.rerender(<TaiSessionUsage session={sessionOf('conv-none', { answeredBy: 'qwen', deepBrain: 'pcc' })} />);
    assert.equal(q(m.host, '[data-tai-usage-conversation-paid]'), null, 'a conversation no paid model answered in says nothing');
  } finally { await m.unmount(); fresh(); }
});

const kinds = (o: Partial<Record<string, [number, number]>> = {}) => Object.fromEntries(['conversation', 'sleep', 'checks', 'overrides', 'proving'].map(k => [k, { answered: o[k]?.[0] ?? 0, refused: o[k]?.[1] ?? 0 }])) as UseCounts['byKind'];
const counts = (answered: number, refused: number, o: Partial<Record<string, [number, number]>> = {}): UseCounts => ({ answered, refused, notReached: 0, byKind: kinds(o) });
const none = counts(0, 0);
const USE: PccUse = { at: new Date(2026, 10, 28, 15).getTime(), days: 30, today: '2026-11-28',
  dayRows: [{ day: '2026-11-28', calls: 8, routes: { pcc: counts(8, 0, { conversation: [8, 0] }), 'cloud-pro': none } }, { day: '2026-11-26', calls: 2, routes: { pcc: counts(2, 0, { conversation: [2, 0] }), 'cloud-pro': none } }],
  conversations: [{ id: 'sess-aaa', named: true, first: new Date(2026, 10, 28, 14).getTime(), last: new Date(2026, 10, 28, 15).getTime(), calls: 8, routes: { pcc: counts(8, 0, { conversation: [8, 0] }), 'cloud-pro': none } }] };
const noon = (d: number) => new Date(2026, 10, d, 12).getTime();
const PAID_ROWS = [
  { at: noon(28), run: 'r', conversation: 'sess-aaa', model: 'gemini-4-hydrogen', usd: 0.02, what: 'answer' as const }, { at: noon(28) + 1, run: 'r', conversation: 'sess-aaa', model: 'gemini-4-hydrogen', usd: 0.01, what: 'query' as const },
  { at: noon(28) + 2, run: 'r', conversation: 'sess-only', model: 'gemini-4-hydrogen', usd: null, what: 'answer' as const }, { at: noon(26), run: 'r', conversation: 'sess-old', model: 'claude-sonnet-5-5', usd: 0.5, what: 'answer' as const },
];
await provesAsync({ ...C, id: 'v6887.s4.p9.the_use_page_shows_paid_brain_dollars_on_the_day_and_the_conversation_rows', sourceRef: 'PrivateCloudUse.tsx (paidRows → paidUseWords)' }, async () => {
  fresh();
  const m = await mount(<PrivateCloudUse read={async () => USE} paidRows={() => PAID_ROWS} />, 120);
  try {
    assert.match(q(m.host, '[data-use-today-paid]').textContent!, /\$0\.03/, 'a stat for today\'s paid dollars'); assert.match(q(m.host, '[data-use-today-paid]').textContent!, /3 calls on your own key/);
    assert.match(q(m.host, '[data-use-day]').textContent!, /Paid brain: \$0\.03 \(Gemini 4 Hydrogen, 3 calls, 1 without a price\)/, 'today\'s row');
    await click(q(m.host, '[data-use-days] .ui-detail-pill'));
    assert.match(q(document, '[data-use-day-row="2026-11-26"]')!.textContent ?? '', /Paid brain: \$0\.50 \(Claude Sonnet 5\.5, 1 call\)/, 'an earlier day\'s row');
    await click(document.querySelector('.ui-popover [aria-label*="Close"], .ui-popover button') as HTMLElement | null);
    await click(q(m.host, '[data-use-conversations] .ui-detail-pill'));
    const convs = [...document.querySelectorAll('[data-use-conversation]')]; assert.deepEqual(convs.map(c => c.getAttribute('data-use-conversation')), ['sess-aaa', 'sess-only'], 'a conversation only a paid model answered in has its row too');
    assert.match(convs[0]!.textContent ?? '', /Paid brain: \$0\.03 \(Gemini 4 Hydrogen, 2 calls\)/); assert.match(convs[1]!.textContent ?? '', /Paid brain: \$0\.00 \(Gemini 4 Hydrogen, 1 call, 1 without a price\)/);
    assert.doesNotMatch(convs.map(c => c.textContent).join(' '), /sess-only|sess-aaa/, 'an id is never shown as words');
  } finally { await m.unmount(); document.querySelectorAll('.ui-popover').forEach(p => p.remove()); fresh(); }
  const none = await mount(<PrivateCloudUse read={async () => USE} paidRows={() => []} />, 120);
  try { assert.equal(q(none.host, '[data-use-today-paid]'), null); const detail = none.host.cloneNode(true) as HTMLElement; detail.querySelector('[data-brain-use]')?.remove(); assert.doesNotMatch(detail.textContent!, /Paid brain/, 'no paid row, no word of it in the private cloud\'s own days and conversations (v6.8.8.9 s2, F3: the every-brain list above names the paid brain as not read)'); } finally { await none.unmount(); }
});

finishEvidenceSuite('v6.8.8.7 s4 Gate P mounted: Apple + Paid Cloud (the card, its settings, the chip, Zero-egress, the cost lines)');
