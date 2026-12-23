// v6.8.8.9 session 2, Gate E mounted (E2 to E4): the Qwen card is retired and the seat's tint follows the Deep brain. The real
// TaiModelSettings (the card's settings section, its data-provider) and TaiBrainSettings (the Deep brain selector) over the real
// stores; a made-up Shortcuts list through the native transport; no model, no network. $0.
// Proves: the Deep brain selector's three segments read Private cloud, Cloud Pro and "On this Mac: Qwen 3.5 4B" (the profile's
//   name), the third keeps its stored value `qwen` and choosing it saves it; the settings of a stored qwen-local or qwen-text
//   session are the Apple + deep brain card's (data-tai-model-settings qwen-apple, no qwen card); its data-provider is `qwen`
//   while the Deep brain is the model on this Mac and `hybrid` otherwise, and follows a change made while it is open.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { readFileSync } from 'node:fs';
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { TaiModelSettings, TaiBrainSettings } from '../../src/components/TaiModelSettings';
import { saveDeepBrain, loadDeepBrainChoice, LOCAL_OPTION_LABEL } from '../../src/utils/tai/brains/deepSeat';
import { DEFAULT_LOCAL_MODEL, LOCAL_MODEL_PROFILES } from '../../src/utils/tai/localModels';
import { resetCloudProForTests } from '../../src/utils/tai/brains/cloudPro';
import { resetPccAccountForTests } from '../../src/utils/tai/brains/pccAccount';
import { resetPaidChoiceForTests } from '../../src/utils/tai/brains/paidChoice';
import { setNativeTransportForTests } from '../../src/utils/tai/nativeClient';
import { provesAsync, finishEvidenceSuite } from '../support/evidence';

/** v6.8.8.9 s4 (S1): row two lists the models the launcher says are on this Mac; a stand-in status listing every profile of scripts/local-models.json (the file the page reads). */
const LOCAL_FILE = JSON.parse(readFileSync('scripts/local-models.json', 'utf8')) as { profiles: Array<{ key: string; label: string }> };
globalThis.fetch = (async (input: RequestInfo | URL) => String(input).endsWith('/tai/local/status')
  ? new Response(JSON.stringify({ state: 'stopped', configured: { profileKnown: true, pythonExists: true, modelExists: true, profiles: LOCAL_FILE.profiles.map(p => ({ key: p.key, label: p.label, pythonExists: true, modelExists: true })) } }), { status: 200 })
  : new Response('{}', { status: 404 })) as typeof fetch;
const C = { claim: undefined as never, evidence: 'production-mount' as const };
const settle = async (ms = 60) => { await act(async () => { await new Promise(r => setTimeout(r, ms)); }); };
const ndjson = (lines: unknown[]) => new Response(lines.map(l => JSON.stringify(l)).join('\n') + '\n', { status: 200 });
setNativeTransportForTests((async (_u: string, init?: RequestInit) => {
  const b = JSON.parse(String(init?.body ?? '{}'));
  if (b.op === 'list') return ndjson([{ t: 'result', result: { names: ['TAI Cloud'], folderMissing: false, ms: 1 }, receipt: null }]);
  return ndjson([{ t: 'result', result: {}, receipt: null }]);
}) as typeof fetch);
const mount = async (node: React.ReactNode, ms = 80) => {
  const host = document.createElement('div'); document.body.append(host); const root = createRoot(host);
  await act(async () => root.render(node)); await settle(ms);
  return { host, unmount: async () => { await act(async () => root.unmount()); host.remove(); } };
};
const q = (h: HTMLElement, s: string) => h.querySelector(s) as HTMLElement | null;
const reset = () => { resetCloudProForTests(); resetPccAccountForTests(); resetPaidChoiceForTests(); saveDeepBrain('pcc'); };

await provesAsync({ ...C, id: 'v6889.s2.e3.the_deep_brain_selectors_third_segment_is_named_for_the_model_on_this_mac_and_saves_qwen', sourceRef: 'TaiModelSettings.tsx DeepBrainSetting (DEEP_BRAIN_OPTIONS, LOCAL_OPTION_LABEL)' }, async () => {
  reset();
  const m = await mount(<TaiBrainSettings />);
  try {
    const box = q(m.host, '[data-tai-deep-brain]')!; assert.ok(box, 'the Deep brain selector is there');
    assert.deepEqual([...box.querySelectorAll('[data-segment]')].map(s => [s.getAttribute('data-segment'), s.textContent]), [['pcc', 'Private cloud'], ['cloud-pro', 'Cloud Pro'], ...LOCAL_MODEL_PROFILES.map(p => [p.key, p.label])], 'v6.8.8.9 s4 (S1): row one, then a segment per model on this Mac by its profile\'s key and label');
    assert.equal(LOCAL_OPTION_LABEL, `On this Mac: ${DEFAULT_LOCAL_MODEL.label}`);
    await act(async () => { (box.querySelector(`[data-segment="${DEFAULT_LOCAL_MODEL.key}"]`) as HTMLElement).click(); }); await settle(80);
    assert.equal(loadDeepBrainChoice(), DEFAULT_LOCAL_MODEL.key, 'choosing it saves its profile\'s key'); assert.equal(globalThis.localStorage.getItem('locai:tai:deep-brain:v1'), DEFAULT_LOCAL_MODEL.key);
  } finally { await m.unmount(); await act(async () => { reset(); }); }
});

await provesAsync({ ...C, id: 'v6889.s2.e2.e4.a_stored_qwen_session_shows_the_hybrid_cards_settings_in_the_seats_tint_and_follows_a_change', sourceRef: 'TaiModelSettings.tsx (cardForMode, data-provider ← accentOfCard)' }, async () => {
  reset();
  for (const mode of ['qwen-local', 'qwen-text', 'qwen-apple'] as const) {
    await act(async () => { saveDeepBrain('qwen'); });
    const m = await mount(<TaiModelSettings mode={mode} live={false} />);
    try {
      const card = q(m.host, '[data-tai-model-settings]')!; assert.ok(card, mode);
      assert.equal(card.getAttribute('data-tai-model-settings'), 'qwen-apple', `${mode}: the Apple + deep brain card's settings, never a qwen card`);
      assert.equal(card.getAttribute('data-provider'), 'qwen', `${mode}: Deep brain on this Mac: Qwen's tint`);
      // v6.8.8.11 Gate Z.0 (rule 19): the heading names the model whose sliders are under it; the section is still named for the pair.
      assert.equal(card.querySelector('h4')!.textContent, `${DEFAULT_LOCAL_MODEL.label} · parameters`); assert.equal(card.getAttribute('aria-label'), 'Qwen + Apple settings', 'named for the seat');
      await act(async () => { saveDeepBrain('pcc'); }); await settle(60);
      assert.equal(q(m.host, '[data-tai-model-settings]')!.getAttribute('data-provider'), 'hybrid', `${mode}: back on the private cloud the tint follows, with the card open`);
      assert.match(q(m.host, '[data-tai-model-settings]')!.textContent ?? '', /Apple \+ Private Cloud · parameters/);
    } finally { await m.unmount(); await act(async () => { saveDeepBrain('pcc'); }); }
  }
  const apple = await mount(<TaiModelSettings mode="apple-intelligence" live={false} />);
  try { await act(async () => { saveDeepBrain('qwen'); }); await settle(60); assert.equal(q(apple.host, '[data-tai-model-settings]')!.getAttribute('data-provider'), 'apple', 'another card does not follow the Deep brain'); } finally { await apple.unmount(); await act(async () => { reset(); }); }
});

setNativeTransportForTests(null);
finishEvidenceSuite('v6.8.8.9 s2 Gate E mounted: the selector\'s third label, the retired card\'s settings on the hybrid card in the seat\'s tint');
