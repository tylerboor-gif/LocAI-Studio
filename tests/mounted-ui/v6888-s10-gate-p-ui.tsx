// v6.8.8.8 session 10, Track 2, Gate P mounted: the Ask Cloud Pro pill is gone from beside the composer. The real DeepChoicePills
// (the one mount both composers share) and the real Deep brain selector (TaiBrainSettings). A fixed made-up clock, no model, no
// network. $0.
// Proves: with no offer DeepChoicePills renders nothing (no pill, no choice buttons); with an offer its pills are unchanged ("Try
// again", "Ask Qwen") and none reads Ask Cloud Pro; Cloud Pro is still in the Deep brain selector, Private cloud · Cloud Pro · Qwen.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { DeepChoicePills } from '../../src/components/TaiDeepChoice';
import { TaiBrainSettings } from '../../src/components/TaiModelSettings';
import { offerDeepChoice, resetDeepChoiceForTests } from '../../src/utils/tai/brains/deepChoice';
import { saveDeepBrain } from '../../src/utils/tai/brains/deepSeat';
import { resetCloudProForTests } from '../../src/utils/tai/brains/cloudPro';
import { resetPccAccountForTests } from '../../src/utils/tai/brains/pccAccount';
import { provesAsync, finishEvidenceSuite } from '../support/evidence';

const C = { claim: undefined as never, evidence: 'production-mount' as const };
const settle = async (ms = 40) => { await act(async () => { await new Promise(r => setTimeout(r, ms)); }); };
const NOW = Date.UTC(2031, 2, 3, 15, 0, 0);   // a fixed made-up clock (never today)
const mount = async (node: React.ReactNode, ms = 60) => {
  const host = document.createElement('div'); document.body.append(host); const root = createRoot(host);
  await act(async () => root.render(node)); await settle(ms);
  return { host, unmount: async () => { await act(async () => root.unmount()); host.remove(); } };
};

await provesAsync({ ...C, id: 'v6888.s10.p1.no_offer_means_no_pill_beside_the_composer_and_an_offer_shows_its_own_pills_only', sourceRef: 'TaiDeepChoice.tsx DeepChoicePills (AskCloudProPill removed)' }, async () => {
  resetDeepChoiceForTests();
  const m = await mount(<DeepChoicePills />);
  try {
    assert.equal(m.host.textContent, '', 'no offer: nothing rendered'); assert.equal(m.host.querySelector('[data-tai-ask-cloud-pro]'), null); assert.equal(m.host.querySelector('[data-tai-deep-choice]'), null);
    await act(async () => { offerDeepChoice({ text: 'Why is my mix muddy?', retry: true, until: null }, NOW); }); await settle();
    const pills = [...m.host.querySelectorAll('[data-tai-deep-choice]')].map(b => b.textContent);
    assert.deepEqual(pills, ['Try again', 'Ask Qwen']); assert.ok(!pills.some(t => /Ask Cloud Pro/.test(String(t))), 'none reads Ask Cloud Pro'); assert.equal(m.host.querySelector('[data-tai-ask-cloud-pro]'), null);
  } finally { await m.unmount(); resetDeepChoiceForTests(); }
});

await provesAsync({ ...C, id: 'v6888.s10.p1.cloud_pro_is_still_in_the_deep_brain_selector', sourceRef: 'TaiModelSettings.tsx DeepBrainSetting; deepSeat.ts DEEP_BRAIN_OPTIONS' }, async () => {
  resetCloudProForTests(); resetPccAccountForTests(); saveDeepBrain('pcc');
  const m = await mount(<TaiBrainSettings />);
  try {
    const box = m.host.querySelector('[data-tai-deep-brain]')!; assert.ok(box, 'the Deep brain selector is there');
    assert.deepEqual([...box.querySelectorAll('[data-tai-deep-row="cloud"] [data-segment]')].map(s => s.textContent), ['Private cloud', 'Cloud Pro'], 'v6.8.8.9 s4 (S1): row one is Apple\'s cloud; the models on this Mac are row two (v6889-s4-gate-s-ui.tsx)');
  } finally { await m.unmount(); saveDeepBrain('pcc'); }
});

finishEvidenceSuite('v6.8.8.8 s10 Gate P mounted: no Ask Cloud Pro pill; the offer\'s pills and the Deep brain selector unchanged');
