// v6.8.8.7 session 3, Gate L1 mounted: the paid deep brain card (in Abilities' Brains), the pill beside the composer, TIA's
// chip and the session usage line. Real components on the real paidBrain.ts state; keys are made up and set through
// setPaidKeysForTests; no model, no provider call, no network. $0.
// Proves: the card starts off with Hydrogen pre-selected (its default thinking level and 4,096 output); turning it on sets the
// session-only choice and nothing is written to localStorage (not `locai:tai:deep-brain:v1`) and the cloud prefs are unchanged;
// model, level and output pills follow the record (Claude's effort levels, output steps bounded by the record's cap) and set the
// choice; switching provider picks that provider's model; a missing key is said; Deep brain on Qwen says the paid brain is held;
// Accounts' Gemini tier toggle writes only its own key; the composer's pill "Ask <name>" shows only with the offer's `paid` and
// presses through pickDeep; the chip shows " · <name>: $x.xx" only while a model is chosen; a paid reply's usage is its cost on
// his own key, never "zero external inference API charge".
import '../support/setup';
import { strict as assert } from 'node:assert';
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { TaiPaidDeepCard, GeminiKeyTierSetting, outputSteps } from '../../src/components/TaiPaidDeepCard';
import { TaiBrainSettings } from '../../src/components/TaiModelSettings';
import { DeepChoicePills } from '../../src/components/TaiDeepChoice';
import { TiaQuotaChip } from '../../src/components/TiaQuotaChip';
import { TaiSessionUsage } from '../../src/components/TaiSessionUsage';
import { paidModels, paidModelOf, paidChoice, setPaidChoice, setPaidKeysForTests, resetPaidBrainForTests, paidGenerate, GEMINI_KEY_TIER_KEY, PAID_DEFAULT_MODEL, PAID_DEFAULT_OUTPUT } from '../../src/utils/tai/brains/paidBrain';
import { DEEP_BRAIN_KEY, saveDeepBrain } from '../../src/utils/tai/brains/deepSeat';
import { offerDeepChoice, registerDeepChoiceHost, resetDeepChoiceForTests, takeDeepPick } from '../../src/utils/tai/brains/deepChoice';
import { resetPccAccountForTests, setPccAccountTransportForTests } from '../../src/utils/tai/brains/pccAccount';
import { newTaiSession } from '../../src/utils/tai/sessionProtocol';
import { proves, provesAsync, finishEvidenceSuite } from '../support/evidence';

const C = { claim: undefined as never, evidence: 'production-mount' as const };
const settle = async (ms = 60) => { await act(async () => { await new Promise(r => setTimeout(r, ms)); }); };
globalThis.fetch = (async () => { throw new Error('No launcher and no provider in this test'); }) as typeof fetch;
const storageDump = () => JSON.stringify(Object.fromEntries(Array.from({ length: localStorage.length }, (_, i) => [localStorage.key(i)!, localStorage.getItem(localStorage.key(i)!)])));
const KEYS = { gemini: 'made-up-gemini-key', anthropic: 'made-up-claude-key' };
const keys = (have: Partial<Record<'gemini' | 'anthropic', boolean>>) => setPaidKeysForTests(p => (have[p] ? KEYS[p] : ''));
const mount = async (el: React.ReactElement, ms = 60) => {
  const host = document.createElement('div'); document.body.append(host); const root = createRoot(host);
  await act(async () => root.render(el)); await settle(ms);
  return { host, rerender: async (e: React.ReactElement) => { await act(async () => root.render(e)); await settle(30); }, unmount: async () => { await act(async () => root.unmount()); host.remove(); } };
};
const q = <T extends Element = HTMLElement>(h: HTMLElement, sel: string) => h.querySelector(sel) as T;
const click = async (el: Element | null) => { assert.ok(el, 'the control is there'); await act(async () => { (el as HTMLElement).click(); }); await settle(20); };
const pill = (h: HTMLElement, scope: string, text: string) => [...h.querySelectorAll(`${scope} button`)].find(b => b.textContent === text) ?? null;
// The Deep brain setting's first read migrates its value from the cloud consent into `locai:tai:deep-brain:v1` (loadDeepBrain,
// since v6.8.8.2); the card reads that setting, so the key is seeded as it is once the Brains settings have ever been opened.
const seedDeepBrain = () => localStorage.setItem(DEEP_BRAIN_KEY, 'pcc');
const fresh = () => { resetPaidBrainForTests(); localStorage.clear(); resetDeepChoiceForTests(); resetPccAccountForTests(); };
const claude = () => paidModels().find(m => m.provider === 'anthropic')!;

proves({ ...C, evidence: 'production-behavior', id: 'v6887.s3.l1.output_steps_stop_at_the_records_cap', sourceRef: 'TaiPaidDeepCard.tsx outputSteps' }, () => {
  assert.deepEqual(outputSteps(1024), [1024]); assert.deepEqual(outputSteps(4096), [1024, 2048, 4096]); assert.deepEqual(outputSteps(65_536), [1024, 2048, 4096, 8192, 16384]);
  assert.deepEqual(outputSteps(512), [], 'a cap under the smallest step offers none');
});

await provesAsync({ ...C, id: 'v6887.s3.l1.the_card_starts_off_with_hydrogen_selected_and_turning_it_on_chooses_for_this_run_only', sourceRef: 'TaiPaidDeepCard → setPaidChoice' }, async () => {
  fresh(); seedDeepBrain(); keys({ gemini: true }); const before = storageDump(), h = paidModelOf(PAID_DEFAULT_MODEL)!;
  const m = await mount(<TaiPaidDeepCard />);
  try {
    const card = q(m.host, '[data-tai-paid-card]');
    assert.equal(card.getAttribute('data-tai-paid-card'), 'off'); assert.equal(paidChoice(), null, 'nothing is chosen until he turns it on');
    assert.match(m.host.textContent!, /Off: TIA costs nothing/);
    const on = (id: string) => q(m.host, `[data-tai-paid-model="${id}"]`).getAttribute('aria-checked');
    assert.equal(on(h.id), 'true', 'Hydrogen is pre-selected'); assert.match(q(m.host, '[data-tai-paid-models]').textContent!, /Gemini 4 Hydrogen/);
    assert.equal(q(m.host, '[data-tai-paid-level] .on').textContent!.toLowerCase(), h.defaultLevel === 'xhigh' ? 'extra high' : h.defaultLevel, 'its default thinking level');
    assert.match(q(m.host, '[data-tai-paid-level]').textContent!, /Thinking.*\(its default\)/);
    assert.match(q(m.host, '[data-tai-paid-output] strong').textContent!, new RegExp(`^${PAID_DEFAULT_OUTPUT.toLocaleString('en-US')} tokens$`));
    assert.equal(q(m.host, '[data-tai-paid-key]').getAttribute('data-tai-paid-key'), 'not-chosen'); assert.match(q(m.host, '[data-tai-paid-key]').textContent!, /Gemini key from Accounts › Gemini/);
    assert.equal(q(m.host, '[data-tai-paid-spend]'), null, 'no spend line while off');
    assert.equal(storageDump(), before, 'looking at the card wrote nothing');
    await click(q(m.host, '[data-tai-paid-on]') ?? [...m.host.querySelectorAll('input[type=checkbox],[role=switch]')][0]!);
    assert.equal(card.getAttribute('data-tai-paid-card'), 'on'); assert.equal(q(m.host, '[data-tai-paid-key]').getAttribute('data-tai-paid-key'), 'ready', 'chosen with a key: ready');
    assert.deepEqual(paidChoice(), { model: h.id, level: h.defaultLevel, maxOutput: PAID_DEFAULT_OUTPUT }, 'the session choice is Hydrogen at its default');
    assert.match(m.host.textContent!, /Gemini 4 Hydrogen answers the questions that need thought, on your own Gemini key, for this run of LocAI only/);
    assert.match(q(m.host, '[data-tai-paid-spend]').textContent!, /Spent: \$0\.00 this session/);
    assert.equal(storageDump(), before, 'turning it on wrote nothing: no localStorage key changed');
    assert.equal(localStorage.getItem('locai:tai:deep-brain:v1'), 'pcc', 'the Deep brain setting is untouched');
    await click(q(m.host, '[data-tai-paid-on]')); assert.equal(paidChoice(), null, 'off again clears it'); assert.equal(card.getAttribute('data-tai-paid-card'), 'off'); assert.equal(storageDump(), before);
  } finally { await m.unmount(); fresh(); }
});

await provesAsync({ ...C, id: 'v6887.s3.l1.model_level_and_output_pills_follow_the_record_and_set_the_choice', sourceRef: 'TaiPaidDeepCard (pickModel, levels, outputSteps)' }, async () => {
  fresh(); seedDeepBrain(); keys({ gemini: true, anthropic: true }); const before = storageDump(), cl = claude(), h = paidModelOf(PAID_DEFAULT_MODEL)!;
  const m = await mount(<TaiPaidDeepCard />);
  try {
    await click(q(m.host, '[data-tai-paid-on]'));
    const geminiIds = paidModels().filter(x => x.provider === 'gemini').map(x => x.id);
    assert.deepEqual([...m.host.querySelectorAll('[data-tai-paid-model]')].map(b => b.getAttribute('data-tai-paid-model')), geminiIds, 'every Gemini record is a pill');
    // a level the record allows
    const otherLevel = h.levels.find(l => l !== h.defaultLevel)!;
    const word = (l: string) => (l === 'xhigh' ? 'Extra high' : `${l[0]!.toUpperCase()}${l.slice(1)}`);
    await click(pill(m.host, '[data-tai-paid-level]', word(otherLevel))); assert.equal(paidChoice()!.level, otherLevel);
    assert.ok(!/\(its default\)/.test(q(m.host, '[data-tai-paid-level]').textContent!), 'not the default now');
    // output within the cap
    await click(pill(m.host, '[data-tai-paid-output]', '2K')); assert.equal(paidChoice()!.maxOutput, 2048);
    assert.deepEqual([...m.host.querySelectorAll('[data-tai-paid-output] button')].map(b => b.textContent), outputSteps(h.maxOutput).map(n => `${n / 1024}K`));
    // another provider: its first model, its own levels (Effort), the key line for Claude
    const segs = [...m.host.querySelectorAll('[data-tai-paid-provider] [data-segment]')];
    assert.deepEqual(segs.map(s => s.textContent), ['Gemini', 'Claude']);
    await click(segs.find(s => s.getAttribute('data-segment') === 'anthropic')!);
    assert.equal(paidModelOf(paidChoice()!.model)!.provider, 'anthropic', 'the choice moved to a Claude model');
    assert.equal(q(m.host, '[data-provider]').getAttribute('data-provider'), 'claude'); assert.match(q(m.host, '[data-tai-paid-level]').textContent!, /Effort/);
    assert.deepEqual([...m.host.querySelectorAll('[data-tai-paid-level] button')].map(b => b.textContent!.toLowerCase().replace('extra high', 'xhigh')).sort(), [...paidModelOf(paidChoice()!.model)!.levels].sort(), 'its record\'s effort levels, no others');
    assert.match(q(m.host, '[data-tai-paid-key]').textContent!, /Claude key from Accounts › Claude/);
    const second = paidModels().filter(x => x.provider === 'anthropic')[1];
    if (second) { await click(q(m.host, `[data-tai-paid-model="${second.id}"]`)); assert.equal(paidChoice()!.model, second.id); assert.ok(paidModelOf(second.id)!.levels.includes(paidChoice()!.level), 'its default level, valid for it'); assert.ok(paidChoice()!.maxOutput <= second.maxOutput); }
    assert.equal(cl.provider, 'anthropic');
    assert.equal(storageDump(), before, 'no pill wrote anything');
  } finally { await m.unmount(); fresh(); }
});

await provesAsync({ ...C, id: 'v6887.s3.l1.a_missing_key_is_said_and_deep_brain_on_qwen_holds_the_paid_brain', sourceRef: 'TaiPaidDeepCard (keyLine, data-tai-paid-held)' }, async () => {
  fresh(); keys({}); saveDeepBrain('pcc');
  const m = await mount(<TaiPaidDeepCard />);
  try {
    assert.equal(q(m.host, '[data-tai-paid-held]'), null);
    await click(q(m.host, '[data-tai-paid-on]'));
    assert.equal(q(m.host, '[data-tai-paid-key]').getAttribute('data-tai-paid-key'), 'no-key'); assert.match(q(m.host, '[data-tai-paid-key]').textContent!, /needs a Gemini key in Accounts › Gemini/);
    assert.ok(paidChoice(), 'the choice stands; it simply cannot answer yet');
    await act(async () => { saveDeepBrain('qwen'); }); await settle(30);
    assert.match(q(m.host, '[data-tai-paid-held]').textContent!, /Deep brain is set to Qwen, so everything stays on this Mac and the paid brain does not answer/);
    await act(async () => { saveDeepBrain('pcc'); }); await settle(30); assert.equal(q(m.host, '[data-tai-paid-held]'), null, 'back on the private cloud: no hold');
  } finally { await m.unmount(); localStorage.clear(); fresh(); }
});

await provesAsync({ ...C, id: 'v6887.s3.l1.the_card_is_mounted_in_the_brains_settings_and_the_tier_toggle_is_in_accounts', sourceRef: 'TaiModelSettings.tsx TaiBrainSettings, GeminiAccount GeminiKeyTierSetting' }, async () => {
  fresh(); keys({ gemini: true });
  const m = await mount(<TaiBrainSettings />);
  try { assert.ok(q(m.host, '[data-tai-paid-card]'), 'Brains shows the card beside Deep brain'); assert.equal(q(m.host, '[data-tai-paid-card]').getAttribute('data-tai-paid-card'), 'off'); }
  finally { await m.unmount(); }
  const t = await mount(<GeminiKeyTierSetting />);
  try {
    const before = storageDump(); assert.equal(q(t.host, '[data-gemini-key-tier]').getAttribute('data-gemini-key-tier'), 'unknown');
    await click(q(t.host, 'input[type=checkbox],[role=switch]'));
    assert.equal(q(t.host, '[data-gemini-key-tier]').getAttribute('data-gemini-key-tier'), 'paid'); assert.equal(localStorage.getItem(GEMINI_KEY_TIER_KEY), 'paid');
    const after = JSON.parse(storageDump()), was = JSON.parse(before); assert.deepEqual(Object.keys(after).filter(k => after[k] !== was[k]), [GEMINI_KEY_TIER_KEY], 'only the tier key changed');
    assert.equal(paidChoice(), null, 'saying the tier chooses nothing');
    await click(q(t.host, 'input[type=checkbox],[role=switch]')); assert.equal(localStorage.getItem(GEMINI_KEY_TIER_KEY), null);
  } finally { await t.unmount(); fresh(); }
});

await provesAsync({ ...C, id: 'v6887.s3.l1.the_pill_beside_the_composer_names_the_paid_model_only_when_the_offer_carries_it', sourceRef: 'TaiDeepChoice.tsx DeepChoicePills, deepChoice.ts pickDeep' }, async () => {
  fresh(); const sent: string[] = []; registerDeepChoiceHost({ resend: t => { sent.push(t); } });
  const m = await mount(<DeepChoicePills />);
  try {
    assert.equal(m.host.querySelectorAll('[data-tai-deep-choice]').length, 0, 'no offer, no pills');
    await act(async () => { offerDeepChoice({ text: 'Why is my mix muddy?', retry: true }); }); await settle(20);
    assert.deepEqual([...m.host.querySelectorAll('[data-tai-deep-choice]')].map(b => b.getAttribute('data-tai-deep-choice')), ['retry', 'qwen'], 'no paid pill without a paid model in the offer');
    await act(async () => { offerDeepChoice({ text: 'Why is my mix muddy?', retry: true, paid: 'Gemini 4 Hydrogen' }); }); await settle(20);
    assert.deepEqual([...m.host.querySelectorAll('[data-tai-deep-choice]')].map(b => b.getAttribute('data-tai-deep-choice')), ['retry', 'qwen', 'paid']);
    const p = q(m.host, '[data-tai-deep-choice="paid"]'); assert.equal(p.textContent, 'Ask Gemini 4 Hydrogen'); assert.match(p.getAttribute('title')!, /on your own key \(it costs money\)/);
    await click(p); await settle(20);
    assert.deepEqual(sent, ['Why is my mix muddy?'], 'his question goes again'); assert.equal(takeDeepPick(), 'paid', 'marked with his pick'); assert.equal(m.host.querySelectorAll('[data-tai-deep-choice]').length, 0, 'the offer is spent');
  } finally { await m.unmount(); fresh(); }
});

const served = () => (async () => new Response('{}', { status: 503 })) as unknown as typeof fetch;
await provesAsync({ ...C, id: 'v6887.s3.l1.the_chip_shows_the_sessions_spend_only_while_a_paid_model_is_chosen', sourceRef: 'TiaQuotaChip.tsx (data-tia-paid-spend)' }, async () => {
  fresh(); keys({ gemini: true }); setPccAccountTransportForTests(served());
  const m = await mount(<TiaQuotaChip />, 120);
  try {
    assert.equal(q(m.host, '[data-tia-paid-spend]'), null, 'nothing chosen: no paid figure');
    const h = paidModelOf(PAID_DEFAULT_MODEL)!;
    await act(async () => { setPaidChoice({ model: h.id, level: h.defaultLevel, maxOutput: 2048 }); }); await settle(30);
    assert.match(q(m.host, '[data-tia-paid-spend]').textContent!, /^ · Gemini 4 Hydrogen: \$0\.00$/, 'chosen, nothing spent yet');
    assert.match(q(m.host, '[data-tia-quota-chip]').getAttribute('title')!, /Gemini 4 Hydrogen: \$0\.00 this session, on your own key/);
    const engine = (async (a: { onChunk: (t: string) => void }) => { a.onChunk('Hello there.'); return { text: 'Hello there.', streamed: true, usage: { inputTokens: 10, outputTokens: 5 }, costUsd: 0.0432 }; }) as never;
    await act(async () => { await (await paidGenerate({ requestId: 'r', messages: [{ role: 'user', content: 'Hi' }] }, undefined, { gemini: engine })).text(); }); await settle(30);
    assert.match(q(m.host, '[data-tia-paid-spend]').textContent!, /^ · Gemini 4 Hydrogen: \$0\.04$/, 'the stand-in call\'s cost shows');
    await act(async () => { setPaidChoice(null); }); await settle(30); assert.equal(q(m.host, '[data-tia-paid-spend]'), null, 'cleared: the figure goes');
  } finally { await m.unmount(); setPccAccountTransportForTests(null); fresh(); }
});

const sessionWith = (route: Record<string, unknown>, receipt?: Record<string, unknown>) => ({ ...newTaiSession({ sessionId: 'paid-usage', mode: 'qwen-apple', at: 1 }), state: 'listening',
  turns: [{ id: 'a', role: 'assistant', responseId: 'r', source: 'qwen-local', generatedText: 'Sure.', route, startedAt: 1, updatedAt: 2, ...(receipt ? { generationReceipt: receipt } : {}) }] }) as never;
await provesAsync({ ...C, id: 'v6887.s3.l1.a_paid_reply_shows_its_cost_on_his_own_key_never_zero_charge', sourceRef: 'TaiSessionUsage.tsx (data-tai-usage-paid)' }, async () => {
  fresh();
  const rec = { provider: 'gemini', model: PAID_DEFAULT_MODEL, inputTokens: 1200, outputTokens: 340, costUsd: 0.0432 };
  const m = await mount(<TaiSessionUsage session={sessionWith({ answeredBy: 'qwen', deepBrain: 'paid', deepWhy: 'paid-chosen', paidModel: 'Gemini 4 Hydrogen' }, { paid: rec })} />);
  try {
    const t = m.host.textContent!;
    assert.match(q(m.host, '[data-tai-usage-brain]').textContent!, /Last answered by Gemini 4 Hydrogen/);
    assert.equal(q(m.host, '[data-tai-usage-paid]').textContent, 'Gemini 4 Hydrogen · on your own key · $0.04');
    assert.match(t, /1200 tokens in, 340 out for the last reply\. Paid deep brain: \$0\.00 this session\./, 'the receipt, and the session total (nothing noted in this test)');
    assert.doesNotMatch(t, /zero external inference API charge|\$0 to LocAI/, 'a paid reply is never called free');
    await m.rerender(<TaiSessionUsage session={sessionWith({ answeredBy: 'qwen', deepBrain: 'paid', paidModel: 'Gemini 4 Hydrogen' }, { paid: { ...rec, costUsd: null } })} />);
    assert.equal(q(m.host, '[data-tai-usage-paid]').textContent, 'Gemini 4 Hydrogen · on your own key · Unknown', 'no price from the provider: Unknown, never $0');
    await m.rerender(<TaiSessionUsage session={sessionWith({ answeredBy: 'qwen', deepBrain: 'paid', paidModel: 'Gemini 4 Hydrogen' })} />);
    assert.match(q(m.host, '[data-tai-usage-paid]').textContent!, /Unknown$/, 'no receipt at all: Unknown');
    await m.rerender(<TaiSessionUsage session={sessionWith({ answeredBy: 'qwen', deepBrain: 'pcc' })} />);
    assert.equal(q(m.host, '[data-tai-usage-paid]'), null); assert.match(m.host.textContent!, /Apple’s private cloud · \$0 to LocAI/, 'the private cloud\'s line is as it was');
  } finally { await m.unmount(); fresh(); }
});

finishEvidenceSuite('v6.8.8.7 s3 Gate L1 mounted: the paid deep brain card, the Ask pill, the chip and the usage line');
