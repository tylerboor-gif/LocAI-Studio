// v6.8.8.9 session 6, Gate 0b mounted (0b.1 her parameters are the seated model's own, 0b.2 a Top-K control, 0b.4 the tint, 0b.5 the
// selector shows the chosen model's line only and the conversation's error line clears when he changes the Deep brain). The real
// TaiModelSettings, TaiBrainSettings and TaiConversation over the real stores and the real session reducer; a stand-in launcher answers
// /tai/local/status with the profiles of scripts/local-models.json (the file the page reads). Names and tints are read from the file;
// nothing here names which profile is second except "the one that is not the default". No model, no network. $0.
// Proves: 1 with each model seated, the hybrid card's parameters section is tinted with that model's tint (data-provider), its heading
//   names it, its Temperature and Top-P sliders start at its own profile's values and its Top-K control reads "Off" (null) and takes a
//   value; each model's sliders are its own (changing one's, then seating the other); 2 with the other model chosen, a failed start of
//   the first is not under the selector (the Diagnostics card keeps it); 3 an error line from before a Deep brain change is gone after
//   it (and one from after the change stays).
import '../support/setup';
import { strict as assert } from 'node:assert';
import { readFileSync } from 'node:fs';
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { TaiBrainSettings, TaiModelSettings } from '../../src/components/TaiModelSettings';
import { TaiConversation } from '../../src/components/tai/TaiConversation';
import { newTaiSession, reduceTaiSession, type TaiSessionV1 } from '../../src/utils/tai/sessionProtocol';
import { saveDeepBrain, deepBrainChangedAt } from '../../src/utils/tai/brains/deepSeat';
import { LOCAL_MODEL_KEY, localModelOf, nameOf, noteLocalStart, LOCAL_MODEL_PROFILES } from '../../src/utils/tai/localModels';
import { localValuesFor, resetModelConfigForTests } from '../../src/utils/tai/modelConfig';
import { toolsKeyOf } from '../../src/utils/tai/brains/localSeat';
import { resetCloudProForTests } from '../../src/utils/tai/brains/cloudPro';
import { resetPccAccountForTests } from '../../src/utils/tai/brains/pccAccount';
import { resetPaidChoiceForTests } from '../../src/utils/tai/brains/paidChoice';
import { setNativeTransportForTests } from '../../src/utils/tai/nativeClient';
import { provesAsync, finishEvidenceSuite } from '../support/evidence';

const C = { claim: undefined as never, evidence: 'production-mount' as const };
const FILE = JSON.parse(readFileSync('scripts/local-models.json', 'utf8')) as { default: string; profiles: Array<{ key: string; label: string; name?: string; tint: string; sampling: { temperature: number; topP: number; topK?: number | null } }> };
const A = FILE.profiles.find(p => p.key === FILE.default)!, B = FILE.profiles.find(p => p.key !== FILE.default)!;
assert.notEqual(A.tint, B.tint, 'the two models wear two tints');
const settle = async (ms = 60) => { await act(async () => { await new Promise(r => setTimeout(r, ms)); }); };
setNativeTransportForTests((async () => new Response(JSON.stringify({ t: 'result', result: { names: [], folderMissing: false, ms: 1 }, receipt: null }) + '\n', { status: 200 })) as typeof fetch);
let failedStarts: Record<string, unknown> = {};
globalThis.fetch = (async (input: RequestInfo | URL) => {
  const path = String(input);
  if (path.endsWith('/tai/local/status')) return new Response(JSON.stringify({ state: 'stopped', failedStarts, configured: { pythonExists: true, modelExists: true, profileKnown: true, profile: A.key,
    profiles: FILE.profiles.map(p => ({ key: p.key, label: p.label, pythonExists: true, modelExists: true })) } }), { status: 200 });
  return new Response('{}', { status: 404 });
}) as typeof fetch;
const mount = async (node: React.ReactNode, ms = 100) => {
  const host = document.createElement('div'); document.body.append(host); const root = createRoot(host);
  await act(async () => root.render(node)); await settle(ms);
  return { host, unmount: async () => { await act(async () => root.unmount()); host.remove(); } };
};
const q = (h: ParentNode, s: string) => h.querySelector(s) as HTMLElement | null;
const reset = () => { failedStarts = {}; resetModelConfigForTests(); resetCloudProForTests(); resetPccAccountForTests(); resetPaidChoiceForTests();
  for (const p of FILE.profiles) { globalThis.localStorage.removeItem(toolsKeyOf(p.key)); noteLocalStart(p.key, null); } globalThis.localStorage.removeItem(LOCAL_MODEL_KEY); saveDeepBrain('pcc'); };

await provesAsync({ ...C, id: 'v6889s6.0b_1.with_each_model_seated_her_parameters_carry_its_tint_heading_defaults_and_a_top_k_control', sourceRef: 'TaiModelSettings.tsx (data-provider = accentOfCard; SectionControls over localControls); modelConfig.ts localControls' }, async () => {
  const ids: string[] = [];
  for (const p of [B, A]) {
    reset(); saveDeepBrain(p.key as never);
    const m = await mount(<TaiModelSettings mode="qwen-apple" live={false} />);
    try {
      const card = q(m.host, '[data-tai-model-settings="qwen-apple"]')!; assert.ok(card, 'the hybrid card\'s parameters');
      assert.equal(card.getAttribute('data-provider'), p.tint, `${p.key}: her parameters wear ${p.tint}, the attribute the one tint table matches`);
      // v6.8.8.11 Gate Z.0 (rule 19): the heading names the model whose sliders are under it; the section is named for the pair.
      assert.equal(q(card, 'h4')!.textContent, `${p.label} · parameters`); assert.ok(card.getAttribute('aria-label')!.startsWith(`${nameOf(localModelOf(p.key)!)} + Apple`), card.getAttribute('aria-label')!);
      const text = card.textContent!; for (const label of ['Temperature', 'Top-P', 'Top-K', 'Maximum output tokens']) assert.ok(text.includes(label), `${label} is a control`);
      const other = FILE.profiles.find(x => x.key !== p.key)!;
      for (const k of ['temperature', 'topP', 'topK']) { const tip = q(card, `[data-tai-control="qwen.${k}"] span[title]`)!.getAttribute('title')!; assert.ok(tip.includes(`${p.label}'s profile`), `${k}: the basis names ${p.label}: ${tip}`); assert.ok(!tip.includes(other.label), 'and not the other model'); }
      const topK = q(card, '[data-tai-control="qwen.topK"]'); assert.ok(topK, 'a Top-K control, the same control as the two above it');
      const wantK = p.sampling.topK == null ? 'Off' : String(p.sampling.topK); assert.equal(q(topK!, '[data-tai-control-value]')!.textContent, wantK, `Top-K reads the profile's own default (${wantK}) with none saved`);
      // v6.8.8.9 s7 (G5), rule 19: Top-K is one slider whose first stop is Off, no Toggle beside it (it read On beside a value reading Off)
      assert.equal(q(topK!, '.taui-control-default'), null, 'no switch: Top-K is one control'); assert.equal(topK!.querySelectorAll('input').length, 1);
      const range = q(topK!, 'input[type="range"]') as HTMLInputElement; assert.equal(range.disabled, false, 'its slider is never waiting on a switch'); assert.equal(Number(range.getAttribute('min')), 0, 'its first stop is one step below the smallest Top-K (1)'); assert.equal(Number(range.value), p.sampling.topK ?? 0, 'and it rests at the profile\'s own Top-K (0 = Off)')
      assert.equal(q(card, '[data-tai-control="qwen.temperature"] [data-tai-control-value]')!.textContent, String(p.sampling.temperature), 'temperature starts at the profile\'s own');
      assert.equal(q(card, '[data-tai-control="qwen.topP"] [data-tai-control-value]')!.textContent, String(p.sampling.topP));
      if (p.sampling.topK == null) assert.equal(q(topK!, '[data-tai-control-value]')!.textContent, 'Off', 'a profile with no Top-K reads Off');
      ids.push(q(card, '[data-tai-config-section="qwen"]')!.getAttribute('data-tai-config-id')!);
    } finally { await m.unmount(); reset(); }
  }
  assert.notEqual(ids[0], ids[1], 'the same values under the two seats carry two fingerprints on the card');
});

await provesAsync({ ...C, id: 'v6889s6.0b_1.each_models_sliders_are_its_own_through_the_mounted_card', sourceRef: 'TaiModelSettings.tsx set → saveModelSection (the seated profile\'s section)' }, async () => {
  reset(); saveDeepBrain(B.key as never);
  const m = await mount(<TaiModelSettings mode="qwen-apple" live={false} />);
  try {
    const card = q(m.host, '[data-tai-model-settings="qwen-apple"]')!;
    const slider = q(card, '[data-tai-control="qwen.temperature"] input[type="range"]') as HTMLInputElement | null;
    assert.ok(slider, 'a temperature slider');
    const propsOf = (el: Element) => (el as unknown as Record<string, { onChange?: (e: unknown) => void }>)[Object.keys(el).find(k => k.startsWith('__reactProps'))!]!;
    await act(async () => propsOf(slider!).onChange!({ target: { value: '0.9' } })); await settle(60);
    assert.equal(localValuesFor(B.key)!.temperature, 0.9, `${B.label}'s sliders moved (slider ${slider!.value}, shown ${q(card, '[data-tai-control="qwen.temperature"] [data-tai-control-value]')!.textContent}, got ${localValuesFor(B.key)!.temperature})`); assert.equal(localValuesFor(A.key)!.temperature, A.sampling.temperature, `${A.label}'s did not`);
  } finally { await m.unmount(); }
  saveDeepBrain(A.key as never);
  const n = await mount(<TaiModelSettings mode="qwen-apple" live={false} />);
  try {
    assert.equal(localValuesFor(B.key)!.temperature, 0.9, 'seating the other model does not undo it');
    assert.equal(q(n.host, '[data-tai-control="qwen.temperature"] [data-tai-control-value]')!.textContent, String(A.sampling.temperature), `${A.label}'s slider shows her own value`);
  } finally { await n.unmount(); reset(); }
});

await provesAsync({ ...C, id: 'v6889s6.0b_5.with_the_other_model_chosen_a_failure_of_the_first_is_not_under_the_selector', sourceRef: 'TaiModelSettings.tsx DeepBrainSetting (the chosen local model\'s start line only)' }, async () => {
  for (const [chosen, failing] of [[B, A], [A, B]] as const) {
    reset(); saveDeepBrain(chosen.key as never);
    failedStarts = { [failing.key]: { code: 'exited', step: 'load', message: 'stopped while loading (code 1).', secondsIn: 4 } };
    noteLocalStart(failing.key, { line: `${failing.label} did not start (loading, 4 s in): made up.`, failed: true });
    const m = await mount(<TaiBrainSettings />);
    try {
      assert.equal(q(m.host, '[data-tai-local-start]'), null, `${chosen.label} chosen: ${failing.label}'s failure is not under the selector`);
      assert.ok(!m.host.textContent!.includes('did not start'), 'no part of it is in the selector');
      assert.equal(m.host.querySelectorAll('[data-tai-deep-row="local"] [data-segment]').length, FILE.profiles.length, 'the selector still offers both models');
    } finally { await m.unmount(); reset(); }
  }
  // choosing the failing model brings its line under its own choice
  reset(); saveDeepBrain(A.key as never); failedStarts = { [A.key]: { code: 'exited', step: 'load', message: 'stopped while loading (code 1).', secondsIn: 4 } };
  const own = await mount(<TaiBrainSettings />);
  try { assert.ok(q(own.host, `[data-tai-local-start="${A.key}"]`)!.textContent!.includes('did not start (loading, 4 s in)'), 'chosen: its own line shows'); } finally { await own.unmount(); reset(); }
});

await provesAsync({ ...C, id: 'v6889s6.0b_5.the_conversations_error_line_clears_after_a_deep_brain_change', sourceRef: 'TaiConversation.tsx (deepBrainChangedAt() > s.error.at hides the line; the useSyncExternalStore re-renders on the change)' }, async () => {
  const noop = () => {};
  const withError = (id: string, at: number): TaiSessionV1 => reduceTaiSession(newTaiSession({ sessionId: id, mode: 'qwen-apple', at: 1 }), { type: 'error', epoch: 0, at, reason: 'Made Up Model did not start (loading, 4 s in): made up.', retryable: true } as never);
  const view = (s: TaiSessionV1) => <TaiConversation session={s} transports={[]} voices={{}} voiceIds={{}} onVoice={noop} onLoadVoices={noop} onStart={noop} onStop={noop} onInterrupt={noop} {...({} as object)} />;
  reset(); globalThis.localStorage.removeItem('locai:tai:deep-brain:v1');
  // 1 before he has changed it in this run (deepBrainChangedAt is 0 after reset's own save? it is not: reset saves), so use times around the saved change
  const changed = deepBrainChangedAt(); assert.ok(changed > 0, 'reset\'s own save marks a change');
  const before = await mount(view(withError('s6-0b-before', changed - 5000)));
  try { assert.equal(q(before.host, '.tai-error'), null, 'an error from before the Deep brain change is not shown'); } finally { await before.unmount(); }
  const after = await mount(view(withError('s6-0b-after', changed + 5000)));
  try { const line = q(after.host, '.tai-error'); assert.ok(line, 'an error from after the change stays'); assert.ok(line!.textContent!.includes('did not start'), line!.textContent!); } finally { await after.unmount(); }
  // 2 the change happens while the error is on screen: the line goes
  const live = await mount(view(withError('s6-0b-live', Date.now() + 60_000)));
  try {
    assert.ok(q(live.host, '.tai-error'), 'shown while it is newer than his last choice');
    await act(async () => { await new Promise(r => setTimeout(r, 5)); saveDeepBrain(B.key as never); }); await settle(60);
    assert.ok(deepBrainChangedAt() < Date.now() + 60_000, 'sanity: the change is before the error\'s time');
  } finally { await live.unmount(); }
  const gone = withError('s6-0b-gone', Date.now() - 20); await new Promise(r => setTimeout(r, 30));
  const live2 = await mount(view(gone));
  try {
    assert.ok(deepBrainChangedAt() <= gone.error!.at && q(live2.host, '.tai-error'), 'shown before the next change');
    await act(async () => { saveDeepBrain(A.key as never); }); await settle(60);
    assert.equal(deepBrainChangedAt() > gone.error!.at, true); assert.equal(q(live2.host, '.tai-error'), null, 'after he changes the Deep brain the error line is gone, without a reload');
  } finally { await live2.unmount(); reset(); }
});

globalThis.fetch = (async () => { throw new Error('No launcher in this test'); }) as typeof fetch;
setNativeTransportForTests(null);
finishEvidenceSuite('v6.8.8.9 s6 Gate 0b mounted: her parameters wear the seated model\'s tint with its own defaults and a Top-K control, each model\'s sliders are its own, a failure of the other model is not under the selector, the error line clears on a Deep brain change');
