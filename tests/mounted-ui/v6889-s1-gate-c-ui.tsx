// v6.8.8.9 session 1, Gate C mounted (C2): "Qwen uses her tools" under the Deep brain selector. The real Deep brain selector
// (TaiBrainSettings > DeepBrainSetting) and the real brains/localSeat.ts switch. A made-up Shortcuts list through the native transport,
// no model, no network. $0.
// Proves: the switch shows only while Qwen is chosen (not under Private cloud, not under Cloud Pro, back when Qwen is chosen again);
// it is off by default (nothing stored, data-tai-qwen-tools off, aria-checked false); it carries the label and its one line; pressing
// it saves 'on' under locai:tai:qwen-tools:v1 and the page shows it on; pressing again clears it (off, nothing stored); a change made
// elsewhere (setQwenTools) is shown without a remount; the selector's three segments are unchanged.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { readFileSync } from 'node:fs';
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { TaiBrainSettings } from '../../src/components/TaiModelSettings';
import { saveDeepBrain } from '../../src/utils/tai/brains/deepSeat';
import { QWEN_TOOLS_KEY, localToolsLabel, localToolsLine, qwenToolsOn, setQwenTools } from '../../src/utils/tai/brains/localSeat';
import { seatedLocalModel, DEFAULT_LOCAL_MODEL, LOCAL_MODEL_PROFILES } from '../../src/utils/tai/localModels';
import { resetCloudProForTests } from '../../src/utils/tai/brains/cloudPro';
import { resetPccAccountForTests } from '../../src/utils/tai/brains/pccAccount';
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
const click = async (el: Element | null | undefined, what: string) => { assert.ok(el, what); await act(async () => { (el as HTMLElement).click(); }); await settle(80); };
const q = (h: HTMLElement, s: string) => h.querySelector(s) as HTMLElement | null;
const stored = () => globalThis.localStorage.getItem(QWEN_TOOLS_KEY);
const reset = () => { resetCloudProForTests(); resetPccAccountForTests(); globalThis.localStorage.removeItem(QWEN_TOOLS_KEY); };

await provesAsync({ ...C, id: 'v6889.s1.c2.the_qwen_tools_switch_shows_only_while_qwen_is_chosen', sourceRef: 'TaiModelSettings.tsx DeepBrainSetting (value === qwen && QwenToolsSwitch)' }, async () => {
  reset(); saveDeepBrain('pcc');
  const m = await mount(<TaiBrainSettings />);
  try {
    const box = q(m.host, '[data-tai-deep-brain]')!; assert.ok(box, 'the Deep brain selector is there');
    assert.deepEqual([...box.querySelectorAll('[data-segment]')].map(s => s.textContent), ['Private cloud', 'Cloud Pro', ...LOCAL_MODEL_PROFILES.map(p => p.label)], 'row one, then a segment per model on this Mac, each by its profile\'s label (v6.8.8.9 s4, S1)');
    assert.equal(q(m.host, '[data-tai-qwen-tools]'), null, 'Private cloud chosen: no switch');
    await click(box.querySelector('[data-segment="cloud-pro"]'), 'the Cloud Pro segment'); assert.equal(q(m.host, '[data-tai-qwen-tools]'), null, 'Cloud Pro (or its recipe) shown: no switch');
    await click(box.querySelector('[data-segment="pcc"]'), 'the Private cloud segment');
    await click(box.querySelector(`[data-segment="${DEFAULT_LOCAL_MODEL.key}"]`), 'the Qwen segment');
    assert.ok(q(m.host, '[data-tai-qwen-tools]'), 'Qwen chosen: the switch is there');
    await click(box.querySelector('[data-segment="pcc"]'), 'the Private cloud segment again'); assert.equal(q(m.host, '[data-tai-qwen-tools]'), null, 'and gone again');
  } finally { await m.unmount(); saveDeepBrain('pcc'); }
});

await provesAsync({ ...C, id: 'v6889.s1.c2.the_switch_is_off_by_default_with_its_label_and_line_and_toggling_saves_on_under_the_key', sourceRef: 'TaiModelSettings.tsx QwenToolsSwitch → brains/localSeat.ts setQwenTools, QWEN_TOOLS_KEY' }, async () => {
  reset(); saveDeepBrain('qwen');
  assert.equal(localToolsLabel(), `${seatedLocalModel().label} uses her tools`, 'the label names the seated model (v6.8.8.9 s4, S2; v6.8.8.11 Gate Z.0: no longer a trial)'); assert.equal(QWEN_TOOLS_KEY, 'locai:tai:qwen-tools:v1');
  const m = await mount(<TaiBrainSettings />);
  try {
    const box = q(m.host, '[data-tai-qwen-tools]')!; assert.ok(box);
    const sw = () => q(m.host, '[data-tai-qwen-tools] [role="switch"]')!;
    assert.equal(box.getAttribute('data-tai-qwen-tools'), 'off', 'off by default'); assert.equal(sw().getAttribute('aria-checked'), 'false'); assert.equal(stored(), null, 'nothing stored'); assert.equal(qwenToolsOn(), false);
    assert.equal(sw().getAttribute('aria-label'), localToolsLabel()); assert.ok(box.textContent!.includes(localToolsLabel()), 'the label is shown');
    assert.ok(box.textContent!.includes(localToolsLine()), 'and its one line'); assert.match(localToolsLine(), /LocAI checks and runs each call\.$/);   // v6.8.8.11 Gate Z.0 (rule 19): the line is shorter
    await click(sw(), 'the switch');
    assert.equal(stored(), 'on', "pressing it saves 'on' under the key"); assert.equal(qwenToolsOn(), true);
    assert.equal(q(m.host, '[data-tai-qwen-tools]')!.getAttribute('data-tai-qwen-tools'), 'on'); assert.equal(sw().getAttribute('aria-checked'), 'true');
    await click(sw(), 'the switch again');
    assert.equal(stored(), null, 'pressing again clears it'); assert.equal(qwenToolsOn(), false); assert.equal(q(m.host, '[data-tai-qwen-tools]')!.getAttribute('data-tai-qwen-tools'), 'off');
    // a change made elsewhere shows without a remount
    await act(async () => { setQwenTools(true); }); await settle(); assert.equal(sw().getAttribute('aria-checked'), 'true', 'set elsewhere: shown on');
    await act(async () => { setQwenTools(false); }); await settle(); assert.equal(sw().getAttribute('aria-checked'), 'false');
  } finally { await m.unmount(); reset(); saveDeepBrain('pcc'); }
});

setNativeTransportForTests(null);
finishEvidenceSuite('v6.8.8.9 s1 Gate C mounted: the Qwen tools switch under the Deep brain selector');
