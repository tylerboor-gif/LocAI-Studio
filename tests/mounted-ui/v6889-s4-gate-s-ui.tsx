// v6.8.8.9 session 4, Gate S mounted (S1 to S3): the Deep brain selector in two rows, a segment per installed local model, the model's tint.
// The real TaiBrainSettings and TaiModelSettings (DeepBrainSetting) over the real stores and the real brainAccent.ts; a stand-in
// /launcher/tai/local/status that lists every profile of scripts/local-models.json (the file the page reads; the stand-in holds no list of
// its own) with whether its folder is there; no model, no network. Nothing here names which profile is second. $0.
// Proves: row one ([data-tai-deep-row="cloud"]) shows Private cloud and Cloud Pro; row two ([data-tai-deep-row="local"]) shows one
//   segment per profile the launcher says is installed, each reading exactly the profile's label (no ellipsis; at the side rail's width
//   its text does not overflow where the harness has layout); a profile whose folder is missing, or whose Python is missing, is not
//   shown (and with none installed, row two is not shown); choosing the second profile stores its key, moves the selection to row two,
//   and changes taiBrainAccent('qwen-apple') and the card's data-provider from the first profile's tint to the second's; the tools
//   switch under row two names the seated model and is that profile's own; going back to Private cloud takes the tint back.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { readFileSync } from 'node:fs';
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { TaiBrainSettings, TaiModelSettings } from '../../src/components/TaiModelSettings';
import { saveDeepBrain, loadDeepBrainChoice, DEEP_BRAIN_KEY } from '../../src/utils/tai/brains/deepSeat';
import { qwenToolsOn, localToolsLabel, localToolsLine, toolsKeyOf } from '../../src/utils/tai/brains/localSeat';
import { taiBrainAccent, LOCAL_TINTS } from '../../src/utils/tai/brainAccent';
import { LOCAL_MODEL_KEY, LOCAL_MODEL_PROFILES } from '../../src/utils/tai/localModels';
import { resetCloudProForTests } from '../../src/utils/tai/brains/cloudPro';
import { resetPccAccountForTests } from '../../src/utils/tai/brains/pccAccount';
import { resetPaidChoiceForTests } from '../../src/utils/tai/brains/paidChoice';
import { setNativeTransportForTests } from '../../src/utils/tai/nativeClient';
import { provesAsync, finishEvidenceSuite } from '../support/evidence';

const C = { claim: undefined as never, evidence: 'production-mount' as const };
const FILE = JSON.parse(readFileSync('scripts/local-models.json', 'utf8')) as { profiles: Array<{ key: string; label: string; tint: string }> };
assert.ok(FILE.profiles.length >= 2, 'scripts/local-models.json lists a second profile');
const [A, B] = [FILE.profiles[0]!, FILE.profiles[1]!];
assert.notEqual(A.tint, B.tint, 'the two profiles have their own tints');
const RAIL_WIDTH_PX = 280;   // the side rail's width the selector must fit

const settle = async (ms = 60) => { await act(async () => { await new Promise(r => setTimeout(r, ms)); }); };
const ndjson = (lines: unknown[]) => new Response(lines.map(l => JSON.stringify(l)).join('\n') + '\n', { status: 200 });
setNativeTransportForTests((async (_u: string, init?: RequestInit) => {
  const b = JSON.parse(String(init?.body ?? '{}'));
  if (b.op === 'list') return ndjson([{ t: 'result', result: { names: ['TAI Cloud'], folderMissing: false, ms: 1 }, receipt: null }]);
  return ndjson([{ t: 'result', result: {}, receipt: null }]);
}) as typeof fetch);
/** The stand-in launcher: /launcher/tai/local/status lists the file's profiles; `gone` names those whose folder (or Python) is missing. */
let gone: { model: string[]; python: string[] } = { model: [], python: [] };
const urls: string[] = [];
globalThis.fetch = (async (input: RequestInfo | URL) => {
  const path = String(input); urls.push(path);
  if (path.endsWith('/tai/local/status')) return new Response(JSON.stringify({ state: 'stopped', configured: { pythonExists: true, modelExists: true, profileKnown: true, profile: FILE.profiles[0]!.key,
    profiles: FILE.profiles.map(p => ({ key: p.key, label: p.label, pythonExists: !gone.python.includes(p.key), modelExists: !gone.model.includes(p.key) })) } }), { status: 200 });
  return new Response('{}', { status: 404 });
}) as typeof fetch;
const mount = async (node: React.ReactNode, ms = 100) => {
  const host = document.createElement('div'); document.body.append(host); const root = createRoot(host);
  await act(async () => root.render(node)); await settle(ms);
  return { host, unmount: async () => { await act(async () => root.unmount()); host.remove(); } };
};
const click = async (el: Element | null | undefined, what: string) => { assert.ok(el, what); await act(async () => { (el as HTMLElement).click(); }); await settle(100); };
const q = (h: ParentNode, s: string) => h.querySelector(s) as HTMLElement | null;
const segments = (h: ParentNode, row: 'cloud' | 'local') => [...h.querySelectorAll(`[data-tai-deep-row="${row}"] [data-segment]`)] as HTMLElement[];
const reset = () => { gone = { model: [], python: [] }; resetCloudProForTests(); resetPccAccountForTests(); resetPaidChoiceForTests(); for (const p of FILE.profiles) globalThis.localStorage.removeItem(toolsKeyOf(p.key)); globalThis.localStorage.removeItem(LOCAL_MODEL_KEY); saveDeepBrain('pcc'); };

await provesAsync({ ...C, id: 'v6889.s4.s1.row_one_is_private_cloud_and_cloud_pro_row_two_has_a_segment_per_installed_profile_with_its_whole_label', sourceRef: 'TaiModelSettings.tsx DeepBrainSetting (CLOUD_OPTIONS, localOptions, installed ← readLocalSeatStatus)' }, async () => {
  reset();
  const m = await mount(<TaiBrainSettings />);
  try {
    const box = q(m.host, '[data-tai-deep-brain]')!; assert.ok(box, 'the Deep brain selector is there');
    assert.ok(urls.some(u => u.endsWith('/launcher/tai/local/status')), 'the page asked the launcher which models are on this Mac');
    assert.deepEqual(segments(m.host, 'cloud').map(s => [s.getAttribute('data-segment'), s.textContent]), [['pcc', 'Private cloud'], ['cloud-pro', 'Cloud Pro']], 'row one');
    const local = segments(m.host, 'local');
    assert.deepEqual(local.map(s => s.getAttribute('data-segment')), FILE.profiles.map(p => p.key), 'row two: one segment per installed profile, keyed by the profile');
    assert.deepEqual(local.map(s => s.textContent), FILE.profiles.map(p => p.label), 'each reads exactly the profile\'s label');
    for (const s of local) { assert.ok(!/[…]|\.\.\./.test(s.textContent!), `no ellipsis in ${s.textContent}`); }
    // where the harness has layout, no segment's text overflows its box at the rail's width
    box.style.width = `${RAIL_WIDTH_PX}px`;
    const laidOut = local.some(s => s.clientWidth > 0);
    if (laidOut) for (const s of local) assert.ok(s.scrollWidth <= s.clientWidth, `${s.textContent}: scrollWidth ${s.scrollWidth} <= clientWidth ${s.clientWidth}`);
    else console.log('  (this harness has no layout: the overflow check is the label equality above)');
    // nothing chosen locally yet: no tools switch, no segment selected in row two
    assert.equal(q(m.host, '[data-tai-qwen-tools]'), null, 'Private cloud chosen: no tools switch');

  } finally { await m.unmount(); reset(); }
});

await provesAsync({ ...C, id: 'v6889.s4.s1.exactly_one_segment_is_selected_across_the_two_rows_the_one_his_setting_names', sourceRef: 'TaiModelSettings.tsx DeepBrainSetting (each row\'s Segmented value; the other row\'s value is empty)' }, async () => {
  for (const choice of ['pcc', 'cloud-pro', A.key, B.key]) {
    reset(); saveDeepBrain(choice);
    const m = await mount(<TaiBrainSettings />);
    try {
      const all = [...segments(m.host, 'cloud'), ...segments(m.host, 'local')], on = all.filter(s => s.getAttribute('aria-checked') === 'true' || s.classList.contains('is-selected'));
      assert.deepEqual(on.map(s => s.getAttribute('data-segment')), [choice], `${choice} chosen: it alone reads selected across both rows (found ${JSON.stringify(on.map(s => s.getAttribute('data-segment')))})`);
    } finally { await m.unmount(); reset(); }
  }
});

await provesAsync({ ...C, id: 'v6889.s4.s1.a_profile_whose_folder_or_python_is_missing_is_not_shown_and_with_none_installed_row_two_is_not_shown', sourceRef: 'TaiModelSettings.tsx DeepBrainSetting (installed filter: pythonExists && modelExists)' }, async () => {
  reset(); gone = { model: [B.key], python: [] };
  const a = await mount(<TaiBrainSettings />);
  try { assert.deepEqual(segments(a.host, 'local').map(s => s.getAttribute('data-segment')), FILE.profiles.filter(p => p.key !== B.key).map(p => p.key), `${B.label} (model folder missing) is not shown`); assert.ok(!(q(a.host, '[data-tai-deep-row="local"]')!.textContent ?? '').includes(B.label)); } finally { await a.unmount(); }
  gone = { model: [], python: [A.key] };
  const b = await mount(<TaiBrainSettings />);
  try { assert.deepEqual(segments(b.host, 'local').map(s => s.getAttribute('data-segment')), FILE.profiles.filter(p => p.key !== A.key).map(p => p.key), `${A.label} (Python missing) is not shown`); } finally { await b.unmount(); }
  gone = { model: FILE.profiles.map(p => p.key), python: [] };
  const c = await mount(<TaiBrainSettings />);
  try { assert.equal(q(c.host, '[data-tai-deep-row="local"]'), null, 'no model installed: no row two'); assert.equal(segments(c.host, 'cloud').length, 2, 'row one stands'); } finally { await c.unmount(); reset(); }
});

await provesAsync({ ...C, id: 'v6889.s4.s3.choosing_the_second_profile_stores_its_key_and_changes_the_accent_from_the_first_profiles_tint_to_the_seconds', sourceRef: 'TaiModelSettings.tsx DeepBrainSetting choose → saveDeepBrain(key); brainAccent.ts localAccent, accentOfCard; QwenToolsSwitch' }, async () => {
  assert.ok((LOCAL_TINTS as readonly string[]).includes(A.tint) && (LOCAL_TINTS as readonly string[]).includes(B.tint), 'both tints are ones brainAccent.ts has a colour for');
  reset(); const tint = (p: { tint: string }) => p.tint;
  const m = await mount(<div><TaiBrainSettings /><TaiModelSettings mode="qwen-apple" live={false} /></div>);
  try {
    const card = () => q(m.host, '[data-tai-model-settings]')!;
    assert.equal(taiBrainAccent('qwen-apple'), 'hybrid', 'Private cloud: the hybrid accent'); assert.equal(card().getAttribute('data-provider'), 'hybrid');
    await click(segments(m.host, 'local').find(s => s.getAttribute('data-segment') === A.key), `${A.label}'s segment`);
    assert.equal(globalThis.localStorage.getItem(DEEP_BRAIN_KEY), A.key, 'its key is stored'); assert.equal(loadDeepBrainChoice(), A.key);
    assert.equal(taiBrainAccent('qwen-apple'), tint(A), `${A.label}: its tint`); assert.equal(card().getAttribute('data-provider'), tint(A));

    // the tools switch under row two names the seated model; it is that profile's own
    const sw = () => q(m.host, '[data-tai-qwen-tools] [role="switch"]')!;
    assert.ok(sw(), 'the tools switch is under row two'); assert.equal(sw().getAttribute('aria-label'), localToolsLabel(LOCAL_MODEL_PROFILES.find(p => p.key === A.key)!)); assert.ok(q(m.host, '[data-tai-qwen-tools]')!.textContent!.includes(localToolsLine(LOCAL_MODEL_PROFILES.find(p => p.key === A.key)!)));
    assert.ok(q(m.host, '[data-tai-qwen-tools]')!.textContent!.includes(A.label));
    await click(sw(), 'the switch'); assert.equal(qwenToolsOn(A.key), true); assert.equal(qwenToolsOn(B.key), false, 'it is the first profile\'s switch alone');
    // the second profile
    await click(segments(m.host, 'local').find(s => s.getAttribute('data-segment') === B.key), `${B.label}'s segment`);
    assert.equal(globalThis.localStorage.getItem(DEEP_BRAIN_KEY), B.key, 'the second profile\'s key is stored'); assert.equal(loadDeepBrainChoice(), B.key); assert.equal(globalThis.localStorage.getItem(LOCAL_MODEL_KEY), B.key);
    assert.equal(taiBrainAccent('qwen-apple'), tint(B), `${B.label}: its tint, no longer ${A.label}'s`); assert.equal(card().getAttribute('data-provider'), tint(B));
    assert.notEqual(taiBrainAccent('qwen-apple'), tint(A));
    assert.equal(sw().getAttribute('aria-label'), localToolsLabel(LOCAL_MODEL_PROFILES.find(p => p.key === B.key)!), 'the switch now names the second model'); assert.equal(sw().getAttribute('aria-checked'), 'false', 'and is its own, off');
    assert.equal(qwenToolsOn(A.key), true, 'the first profile\'s stays on');
    // back to Apple's cloud: the seat's tint goes, the choice is remembered
    await click(segments(m.host, 'cloud').find(s => s.getAttribute('data-segment') === 'pcc'), 'the Private cloud segment');
    assert.equal(taiBrainAccent('qwen-apple'), 'hybrid'); assert.equal(card().getAttribute('data-provider'), 'hybrid'); assert.equal(q(m.host, '[data-tai-qwen-tools]'), null, 'no tools switch under the cloud row');
    assert.equal(globalThis.localStorage.getItem(DEEP_BRAIN_KEY), 'pcc'); assert.equal(globalThis.localStorage.getItem(LOCAL_MODEL_KEY), B.key, 'his last local choice is remembered');
  } finally { await m.unmount(); reset(); }
});

globalThis.fetch = (async () => { throw new Error('No launcher in this test'); }) as typeof fetch;
setNativeTransportForTests(null);
finishEvidenceSuite('v6.8.8.9 s4 Gate S mounted: two rows, a segment per installed local model, the model\'s tint');
