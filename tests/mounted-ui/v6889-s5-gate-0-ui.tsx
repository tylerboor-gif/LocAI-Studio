// v6.8.8.9 s6 (0b.5) rewrite: a failed start's line is under the chosen model's choice only.
// v6.8.8.9 session 5, Gate 0 mounted (0.2 a failed start says why, 0.3 names, 0.5 the folder chooser). The real TaiBrainSettings and
// TaiModelSettings (DeepBrainSetting, QwenToolsSwitch, the hybrid card's facts line) and the real TaiRetrievalApprovals over the real
// stores; a stand-in launcher: /launcher/tai/local/status lists the profiles of scripts/local-models.json (the file the page reads) and
// can carry a failed start per profile, /launcher/tai/docs/choose-folder answers a made-up folder or a cancel. Names are read from the
// file (`name`, `label`); nothing here names which profile is second except "the one that is not the default". No model, no network. $0.
// Proves: 1 with the second profile seated, the hybrid card's heading and facts line, the loading line and the tools switch (label and
//   line) name it and never the default model (the selector still offers both models as choices, so the choice row names both); the
//   default seated reads the default's name; 2 a failed start in the launcher's status shows under that model's choice
//   ([data-tai-local-start]) as "<label> did not start (loading, 4 s in): ..."; 3 the documents folder card has no text input, its
//   "Approve this folder" is off until a folder is chosen, "Choose a folder" posts to /launcher/tai/docs/choose-folder, the chosen
//   path is shown and Approve turns on and settles with that folder; a cancelled choice leaves it off.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { readFileSync } from 'node:fs';
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { TaiBrainSettings, TaiModelSettings } from '../../src/components/TaiModelSettings';
import { TaiRetrievalApprovals } from '../../src/components/TaiRetrievalApprovals';
import { saveDeepBrain, localLoadingLine } from '../../src/utils/tai/brains/deepSeat';
import { localToolsLabel, localToolsLine, toolsKeyOf } from '../../src/utils/tai/brains/localSeat';
import { LOCAL_MODEL_KEY, DEEP_BRAIN_KEY, LOCAL_MODEL_PROFILES, noteLocalStart } from '../../src/utils/tai/localModels';
import { DOCUMENTS_FOLDER_REVIEW_TOOL } from '../../src/utils/tai/documents/inPlay';
import { requestToolApproval } from '../../src/utils/toolApproval';
import { resetCloudProForTests } from '../../src/utils/tai/brains/cloudPro';
import { resetPccAccountForTests } from '../../src/utils/tai/brains/pccAccount';
import { resetPaidChoiceForTests } from '../../src/utils/tai/brains/paidChoice';
import { setNativeTransportForTests } from '../../src/utils/tai/nativeClient';
import { provesAsync, finishEvidenceSuite } from '../support/evidence';

const C = { claim: undefined as never, evidence: 'production-mount' as const };
const FILE = JSON.parse(readFileSync('scripts/local-models.json', 'utf8')) as { default: string; profiles: Array<{ key: string; label: string; name?: string }> };
const A = FILE.profiles.find(p => p.key === FILE.default)!, B = FILE.profiles.find(p => p.key !== FILE.default)!;
const NAME_A = A.name ?? A.label, NAME_B = B.name ?? B.label;
assert.notEqual(NAME_A, NAME_B);

const settle = async (ms = 60) => { await act(async () => { await new Promise(r => setTimeout(r, ms)); }); };
const ndjson = (lines: unknown[]) => new Response(lines.map(l => JSON.stringify(l)).join('\n') + '\n', { status: 200 });
setNativeTransportForTests((async (_u: string, init?: RequestInit) => {
  const b = JSON.parse(String(init?.body ?? '{}'));
  if (b.op === 'list') return ndjson([{ t: 'result', result: { names: ['TAI Cloud'], folderMissing: false, ms: 1 }, receipt: null }]);
  return ndjson([{ t: 'result', result: {}, receipt: null }]);
}) as typeof fetch);
let failedStarts: Record<string, unknown> = {};
let chooser: { status: number; body: Record<string, unknown> } = { status: 200, body: { ok: true, path: '/Users/made-up/Docs' } };
const posts: Array<{ url: string; body: unknown }> = [];
globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
  const path = String(input);
  if (path.endsWith('/tai/local/status')) return new Response(JSON.stringify({ state: 'stopped', failedStarts, configured: { pythonExists: true, modelExists: true, profileKnown: true, profile: A.key,
    profiles: FILE.profiles.map(p => ({ key: p.key, label: p.label, pythonExists: true, modelExists: true })) } }), { status: 200 });
  if (path.endsWith('/tai/docs/choose-folder')) { posts.push({ url: path, body: JSON.parse(String(init?.body ?? '{}')) }); return new Response(JSON.stringify(chooser.body), { status: chooser.status }); }
  return new Response('{}', { status: 404 });
}) as typeof fetch;
const mount = async (node: React.ReactNode, ms = 100) => {
  const host = document.createElement('div'); document.body.append(host); const root = createRoot(host);
  await act(async () => root.render(node)); await settle(ms);
  return { host, unmount: async () => { await act(async () => root.unmount()); host.remove(); } };
};
const click = async (el: Element | null | undefined, what: string) => { assert.ok(el, what); await act(async () => { (el as HTMLElement).click(); }); await settle(100); };
const q = (h: ParentNode, s: string) => h.querySelector(s) as HTMLElement | null;
const reset = () => { failedStarts = {}; posts.length = 0; chooser = { status: 200, body: { ok: true, path: '/Users/made-up/Docs' } }; resetCloudProForTests(); resetPccAccountForTests(); resetPaidChoiceForTests();
  for (const p of FILE.profiles) { globalThis.localStorage.removeItem(toolsKeyOf(p.key)); noteLocalStart(p.key, null); } globalThis.localStorage.removeItem(LOCAL_MODEL_KEY); saveDeepBrain('pcc'); };

await provesAsync({ ...C, id: 'v6889.s5.0_3.with_the_second_model_seated_the_hybrid_card_the_loading_line_and_the_tools_switch_name_it_and_not_the_default', sourceRef: 'modelConfig.ts modelCardFor; deepSeat.ts localLoadingLine; TaiModelSettings.tsx QwenToolsSwitch (localToolsLabel, localToolsLine)' }, async () => {
  for (const [seated, mine, other] of [[B, NAME_B, NAME_A], [A, NAME_A, NAME_B]] as const) {
    reset(); saveDeepBrain(seated.key);
    const m = await mount(<div><TaiBrainSettings /><TaiModelSettings mode="qwen-apple" live={false} /></div>);
    try {
      const card = q(m.host, '[data-tai-model-settings]')!; assert.ok(card, 'the hybrid card is there');
      // v6.8.8.11 Gate Z.0 (rule 19): the heading names the seated model's sliders, the section the pair; the facts line opens from "About this pair".
      assert.equal(q(card, 'h4')!.textContent, `${seated.label} · parameters`); assert.ok(card.getAttribute('aria-label')!.startsWith(`${mine} + Apple`), `the card's name: ${card.getAttribute('aria-label')}`);
      await click(q(card, '[data-tai-pair-facts] .ui-detail-pill'), 'About this pair');
      const pair = q(document, '.ui-popover')!; assert.ok(pair, 'it opens');
      const facts = q(pair, '.taui-model-facts')!.textContent!; assert.ok(facts.includes(`${mine} answers the rest`), facts); assert.ok(!facts.includes(other), `${seated.key}: the facts line does not name ${other}: ${facts}`);
      if (seated.key !== FILE.default) { assert.ok(!card.textContent!.includes('Qwen') && !pair.textContent!.includes('Qwen'), `the hybrid card says no Qwen: ${card.textContent} ${pair.textContent}`); const deep = (q(m.host, '[data-tai-brain-settings]') ?? m.host).cloneNode(true) as HTMLElement; deep.querySelectorAll('[data-tai-deep-row]').forEach(r => r.remove()); assert.ok(!deep.textContent!.includes('Qwen'), `the Deep brain setting's words (its choice rows aside, which list every installed model) say no Qwen: ${deep.textContent}`); }
      const sw = q(m.host, '[data-tai-qwen-tools]')!; assert.ok(sw, 'the tools switch is under the local row');
      assert.ok(sw.textContent!.includes(seated.label), sw.textContent!); assert.ok(!sw.textContent!.includes(other) && !sw.textContent!.includes(FILE.profiles.find(p => p.key !== seated.key)!.label), `the switch's text names only the seated model: ${sw.textContent}`);
      assert.equal(q(sw, '[role="switch"]')!.getAttribute('aria-label'), localToolsLabel(LOCAL_MODEL_PROFILES.find(p => p.key === seated.key)!)); assert.ok(sw.textContent!.includes(localToolsLine(LOCAL_MODEL_PROFILES.find(p => p.key === seated.key)!)));
      assert.equal(localLoadingLine(), `Loading ${seated.label}.`, 'the loading line names the seated model');
      assert.ok(!localLoadingLine().includes(FILE.profiles.find(p => p.key !== seated.key)!.label));
      const now = q(m.host, '[data-tai-deep-now]')!.textContent!; assert.ok(!now.includes(other), `the "who answers now" line: ${now}`);
      const locals = [...m.host.querySelectorAll('[data-tai-deep-row="local"] [data-segment]')].map(s => s.getAttribute('data-segment')); assert.deepEqual(locals, FILE.profiles.map(p => p.key), 'the choice row still offers both models');
    } finally { await m.unmount(); document.querySelectorAll('.ui-popover').forEach(p => p.remove()); reset(); }
  }
});

await provesAsync({ ...C, id: 'v6889.s5.0_2.a_failed_start_in_the_launchers_status_shows_under_the_chosen_models_selector_with_its_step_and_seconds', sourceRef: 'TaiModelSettings.tsx DeepBrainSetting (failed ← failedStartOf → localFailureLine; v6.8.8.9 s6 0b.5: the chosen model\'s line only)' }, async () => {
  // v6.8.8.9 s6 (0b.5), rule 19: the line sits under the Deep brain selector for the CHOSEN local model only; another model's last failure stays in the Diagnostics card.
  reset(); saveDeepBrain(B.key);
  failedStarts = { [B.key]: { code: 'exited', step: 'load', message: 'stopped while loading (code 1).', secondsIn: 4 } };
  const m = await mount(<TaiBrainSettings />);
  try {
    const line = q(m.host, `[data-tai-local-start="${B.key}"]`); assert.ok(line, `a line under ${B.label}'s choice when ${B.label} is chosen`);
    assert.ok(line!.textContent!.includes('did not start (loading, 4 s in)'), line!.textContent!); assert.ok(line!.textContent!.startsWith(B.label), 'it names the model by its label'); assert.ok(line!.textContent!.includes('stopped while loading (code 1).'));
    assert.equal(q(m.host, `[data-tai-local-start="${A.key}"]`), null, 'the other model has none');
  } finally { await m.unmount(); reset(); }
  // the other model is chosen (or a cloud brain): B's failure is not under the selector
  for (const chosen of [A.key, 'pcc'] as const) {
    reset(); saveDeepBrain(chosen as never); failedStarts = { [B.key]: { code: 'exited', step: 'load', message: 'stopped while loading (code 1).', secondsIn: 4 } };
    const o = await mount(<TaiBrainSettings />);
    try { assert.equal(q(o.host, '[data-tai-local-start]'), null, `${chosen} chosen: ${B.label}'s failure is not under the selector`); assert.ok(!o.host.textContent!.includes('did not start'), 'nothing of it is shown in the selector'); } finally { await o.unmount(); reset(); }
  }
  reset(); saveDeepBrain(A.key);
  const n = await mount(<TaiBrainSettings />);
  try { assert.equal(q(n.host, '[data-tai-local-start]'), null, 'with no failed start nothing is shown'); } finally { await n.unmount(); reset(); }
  saveDeepBrain(A.key); noteLocalStart(A.key, { line: `${A.label} did not start (checking room in memory): made up.`, failed: true });
  const o = await mount(<TaiBrainSettings />);
  try { assert.ok(q(o.host, `[data-tai-local-start="${A.key}"]`)!.textContent!.includes('checking room in memory'), 'this page\'s own record of a failed start shows too, for the chosen model'); } finally { await o.unmount(); reset(); }
  reset(); saveDeepBrain(B.key); noteLocalStart(A.key, { line: `${A.label} did not start (checking room in memory): made up.`, failed: true });
  const p = await mount(<TaiBrainSettings />);
  try { assert.equal(q(p.host, '[data-tai-local-start]'), null, `${B.label} chosen: ${A.label}'s own recorded failure is not under the selector`); } finally { await p.unmount(); reset(); }
});

/* ───────────────────────── 0.5: the documents folder card ───────────────────────── */
const raise = async (args: Record<string, unknown>) => {
  let outcome: unknown = null;
  await act(async () => { void requestToolApproval({ name: DOCUMENTS_FOLDER_REVIEW_TOOL, args, provider: 'tai-local', providerLabel: 'TAI · documents' } as never).then(o => { outcome = o; }); await new Promise(r => setTimeout(r, 0)); });
  return () => outcome;
};
await provesAsync({ ...C, id: 'v6889.s5.0_5.the_documents_folder_card_has_no_typed_path_approve_waits_for_a_chosen_folder_and_a_cancel_leaves_it_off', sourceRef: 'TaiRetrievalApprovals.tsx (DOCUMENTS_FOLDER_REVIEW_TOOL, chooseFolder)' }, async () => {
  reset();
  const m = await mount(<TaiRetrievalApprovals />);
  try {
    const outcome = await raise({ file: 'Resume made-up.docx' });
    const card = q(m.host, '[data-tai-documents-folder]')!; assert.ok(card, 'the card shows');
    assert.equal(card.querySelectorAll('input, textarea').length, 0, 'there is no text input: the folder is chosen, not typed');
    const approve = () => q(card, '[data-tai-documents-approve]') as HTMLButtonElement;
    assert.ok(approve().textContent!.includes('Approve this folder')); assert.equal(approve().disabled, true, 'no folder known: Approve is off');
    assert.equal(q(card, '.ncl-facts dd')!.textContent, 'None chosen yet'); assert.equal(q(card, '[data-tai-documents-folder-path]'), null, 'no path yet');
    // a cancelled choice leaves it off
    chooser = { status: 200, body: { ok: true, cancelled: true } };
    await click(q(card, '[data-tai-documents-choose]'), 'Choose a folder');
    assert.equal(posts.length, 1); assert.ok(posts[0]!.url.endsWith('/launcher/tai/docs/choose-folder'), 'it asks the launcher\'s folder chooser'); assert.equal(approve().disabled, true, 'cancelled: still off');
    assert.equal(q(card, '.ncl-facts dd')!.textContent, 'None chosen yet'); assert.equal(q(card, '[data-tai-documents-folder-path]'), null);
    // a chosen folder is shown and Approve turns on
    chooser = { status: 200, body: { ok: true, path: '/Users/made-up/Docs' } };
    await click(q(card, '[data-tai-documents-choose]'), 'Choose a folder again');
    assert.equal(posts.length, 2); assert.equal(q(card, '[data-tai-documents-folder-path]')!.textContent, '/Users/made-up/Docs', 'the path is shown before he approves');
    assert.equal(approve().disabled, false); assert.ok(q(card, '[data-tai-documents-choose]')!.textContent!.includes('Choose another folder'));
    assert.equal(outcome(), null, 'nothing is settled yet');
    await act(async () => { approve().click(); await new Promise(r => setTimeout(r, 0)); });
    assert.deepEqual(outcome(), { approved: true, args: { file: 'Resume made-up.docx', folder: '/Users/made-up/Docs' } }, 'his yes carries the chosen folder');
  } finally { await m.unmount(); reset(); }
  // a launcher that cannot open the chooser says why and leaves Approve off; a folder already known is shown with no chooser
  const n = await mount(<TaiRetrievalApprovals />);
  try {
    chooser = { status: 424, body: { ok: false, code: 'NOT_A_MAC', error: 'The folder chooser opens on a Mac only.' } };
    await raise({}); const card = q(n.host, '[data-tai-documents-folder]')!;
    await click(q(card, '[data-tai-documents-choose]'), 'Choose a folder');
    assert.equal(q(card, '[data-tai-documents-choose-error]')!.textContent, 'The folder chooser opens on a Mac only.'); assert.equal((q(card, '[data-tai-documents-approve]') as HTMLButtonElement).disabled, true);
    await click(q(card, '[data-tai-documents-decline]'), 'Decline');
  } finally { await n.unmount(); reset(); }
  const k = await mount(<TaiRetrievalApprovals />);
  try {
    const outcome = await raise({ folder: '/Users/made-up/Shelf', file: 'Letter made-up.docx' }); const card = q(k.host, '[data-tai-documents-folder]')!;
    assert.equal(q(card, '[data-tai-documents-folder-path]')!.textContent, '/Users/made-up/Shelf'); assert.equal(q(card, '[data-tai-documents-choose]'), null, 'a known folder needs no chooser'); assert.equal((q(card, '[data-tai-documents-approve]') as HTMLButtonElement).disabled, false);
    await click(q(card, '[data-tai-documents-decline]'), 'Decline'); assert.deepEqual((outcome() as { approved: boolean }).approved, false); assert.equal(posts.length, 0, 'the chooser was never opened');
  } finally { await k.unmount(); reset(); }
});

globalThis.localStorage.removeItem(DEEP_BRAIN_KEY);
globalThis.fetch = (async () => { throw new Error('No launcher in this test'); }) as typeof fetch;
setNativeTransportForTests(null);
finishEvidenceSuite('v6.8.8.9 s5 Gate 0 mounted: the seated model\'s name on the card, loading line and tools switch; a failed start under its choice; the documents folder card chooses a folder');
