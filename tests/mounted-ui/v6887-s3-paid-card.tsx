// v6.8.8.7 session 3, Gate L1 mounted; session 4 (Gate P) removed the "Answers deep turns" card from Brains and replaced it with
// the "Apple + Paid Cloud" card (its tests are tests/mounted-ui/v6887-s4-paid-card.tsx). What stays here: Gemini's tier toggle,
// outputSteps, the pill beside the composer, TIA's chip (now the provider's glyph and the dollars) and the session usage line. Real components on the real paidBrain.ts state; keys are made up and set through
// setPaidKeysForTests; no model, no provider call, no network. $0.
// Proves: Brains settings no longer carry the card; Gemini's tier toggle writes only its own key; the composer's pill "Ask <name>"
// shows only with the offer's `paid` and presses through pickDeep; the chip shows " · <glyph> $x.xx" only while a model is
// chosen; a paid reply's usage is its cost on his own key, never "zero external inference API charge".
import '../support/setup';
import { strict as assert } from 'node:assert';
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { GeminiKeyTierSetting, outputSteps } from '../../src/components/TaiPaidCloudSettings';
import { TaiBrainSettings } from '../../src/components/TaiModelSettings';
import { DeepChoicePills } from '../../src/components/TaiDeepChoice';
import { TiaQuotaChip } from '../../src/components/TiaQuotaChip';
import { TaiSessionUsage } from '../../src/components/TaiSessionUsage';
import { paidModels, paidModelOf, paidChoice, setPaidChoice as choosePaidModel, setPaidKeysForTests, resetPaidBrainForTests, paidGenerate, GEMINI_KEY_TIER_KEY, PAID_DEFAULT_MODEL, PAID_DEFAULT_OUTPUT } from '../../src/utils/tai/brains/paidBrain';
import { DEEP_BRAIN_KEY, saveDeepBrain } from '../../src/utils/tai/brains/deepSeat';
import { offerDeepChoice, registerDeepChoiceHost, resetDeepChoiceForTests, takeDeepPick } from '../../src/utils/tai/brains/deepChoice';
import { resetPccAccountForTests, setPccAccountTransportForTests } from '../../src/utils/tai/brains/pccAccount';
import { PROVIDER_GLYPH } from '../../src/providerTints';
import { newTaiSession } from '../../src/utils/tai/sessionProtocol';
import { proves, provesAsync, finishEvidenceSuite } from '../support/evidence';
// v6.8.8.10 s5 (Z0.2, rule 19): the paid brain answers only while his Paid brain permission is on, so every choice here is made with it on.
import { setPaidBrainAllowed } from '../../src/utils/tai/brains/paidBrainPrefs';
const setPaidChoice: typeof choosePaidModel = c => { setPaidBrainAllowed(true); choosePaidModel(c); };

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

proves({ ...C, evidence: 'production-behavior', id: 'v6887.s3.l1.output_steps_stop_at_the_records_cap', sourceRef: 'TaiPaidCloudSettings.tsx outputSteps' }, () => {
  assert.deepEqual(outputSteps(1024), [1024]); assert.deepEqual(outputSteps(4096), [1024, 2048, 4096]); assert.deepEqual(outputSteps(65_536), [1024, 2048, 4096, 8192, 16384]);
  assert.deepEqual(outputSteps(512), [], 'a cap under the smallest step offers none');
});

await provesAsync({ ...C, id: 'v6887.s3.l1.the_brains_settings_no_longer_show_the_paid_card_and_the_tier_toggle_is_in_accounts', sourceRef: 'TaiModelSettings.tsx TaiBrainSettings (P1: the old block is gone), GeminiAccount GeminiKeyTierSetting' }, async () => {
  fresh(); keys({ gemini: true });
  const m = await mount(<TaiBrainSettings />);
  try { assert.equal(q(m.host, '[data-tai-paid-card]'), null, 'Brains no longer has a paid block of its own'); assert.doesNotMatch(m.host.textContent!, /Answers deep turns|Paid deep brain/, 'no "Answers deep turns" toggle'); }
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
    assert.equal(q(m.host, '[data-tia-paid-spend]').textContent, ` · ${PROVIDER_GLYPH.gemini} $0.00`, 'chosen, nothing spent yet: the provider\'s glyph, then the dollars (P3)');
    assert.ok(!/Gemini 4 Hydrogen/.test(q(m.host, '[data-tia-paid-spend]').textContent!), 'the model\'s name is in the title, not the chip');
    assert.match(q(m.host, '[data-tia-quota-chip]').getAttribute('title')!, /Gemini 4 Hydrogen: \$0\.00 this session, on your own key/);
    const engine = (async (a: { onChunk: (t: string) => void }) => { a.onChunk('Hello there.'); return { text: 'Hello there.', streamed: true, usage: { inputTokens: 10, outputTokens: 5 }, costUsd: 0.0432 }; }) as never;
    await act(async () => { await (await paidGenerate({ requestId: 'r', messages: [{ role: 'user', content: 'Hi' }] }, undefined, { gemini: engine })).text(); }); await settle(30);
    assert.equal(q(m.host, '[data-tia-paid-spend]').textContent, ` · ${PROVIDER_GLYPH.gemini} $0.04`, 'the stand-in call\'s cost shows');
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
    await m.rerender(<TaiSessionUsage session={sessionWith({ answeredBy: 'qwen', deepBrain: 'paid', paidModel: 'Claude Sonnet 5.6' }, { paid: { ...rec, cachedTokens: 900 } })} />);
    assert.match(m.host.textContent!, /1200 tokens in \(900 read from the cache\), 340 out for the last reply\./, 'v6.8.8.13 s4: what was read from the cache is said');
    await m.rerender(<TaiSessionUsage session={sessionWith({ answeredBy: 'qwen', deepBrain: 'paid', paidModel: 'Gemini 4 Hydrogen' }, { paid: { ...rec, costUsd: null } })} />);
    assert.equal(q(m.host, '[data-tai-usage-paid]').textContent, 'Gemini 4 Hydrogen · on your own key · Unknown', 'no price from the provider: Unknown, never $0');
    await m.rerender(<TaiSessionUsage session={sessionWith({ answeredBy: 'qwen', deepBrain: 'paid', paidModel: 'Gemini 4 Hydrogen' })} />);
    assert.match(q(m.host, '[data-tai-usage-paid]').textContent!, /Unknown$/, 'no receipt at all: Unknown');
    await m.rerender(<TaiSessionUsage session={sessionWith({ answeredBy: 'qwen', deepBrain: 'pcc' })} />);
    assert.equal(q(m.host, '[data-tai-usage-paid]'), null); assert.match(m.host.textContent!, /Apple’s private cloud · \$0 to LocAI/, 'the private cloud\'s line is as it was');
  } finally { await m.unmount(); fresh(); }
});

finishEvidenceSuite('v6.8.8.7 s3 Gate L1 mounted: the paid deep brain card, the Ask pill, the chip and the usage line');
