// v6.8.8.8 session 9, Track 2, Gate P mounted: what Ty sees of Cloud Pro. The real AskCloudProPill (beside the composer, in
// DeepChoicePills), the real Deep brain selector (TaiBrainSettings), and the real TiaQuotaChip. The stand-ins obey the real
// gates (house rule 22): LocAI Senses' Shortcuts list answers through the native transport (a made-up list); the launcher's
// account is the launcher's own accountOf (scripts/locai-pcc-account.mjs) over rows, and each Cloud Pro call is logged by the
// real cloudPro.ts logCall (its POST to /launcher/tai/pcc/usage turned into a row as the service does). A fixed made-up clock,
// no model, no network. $0.
// Proves: P1 "Ask Cloud Pro" marks his next message and shows it pressed; pressed again it takes the mark back; with the
// shortcut not on this Mac it says how to add it (CLOUD_PRO_RECIPE) and marks nothing. P2 the selector reads Private cloud ·
// Cloud Pro · Qwen; choosing Cloud Pro saves it (the seat stays the private cloud's) and shows its line; with the shortcut not
// on this Mac it says how to add it and saves nothing. P3 the chip shows no Cloud Pro part while it is neither chosen nor
// used; chosen, "0 of about 50" beside Apple's mark; after a Cloud Pro answer logged through the real logCall, it goes up by one.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { DeepChoicePills } from '../../src/components/TaiDeepChoice';
import { TaiBrainSettings } from '../../src/components/TaiModelSettings';
import { TiaQuotaChip } from '../../src/components/TiaQuotaChip';
import { cloudProArmed, resetDeepChoiceForTests } from '../../src/utils/tai/brains/deepChoice';
import { loadDeepBrain, loadDeepBrainChoice, saveDeepBrain, CLOUD_PRO_OPTION_LINE } from '../../src/utils/tai/brains/deepSeat';
import { cloudProGenerate, resetCloudProForTests, CLOUD_PRO_RECIPE, CLOUD_PRO_SHORTCUT } from '../../src/utils/tai/brains/cloudPro';
import { setPccAccountTransportForTests, resetPccAccountForTests } from '../../src/utils/tai/brains/pccAccount';
import { setNativeTransportForTests } from '../../src/utils/tai/nativeClient';
import { PROVIDER_GLYPH } from '../../src/providerTints';
import type { ShortcutRunResult } from '../../src/utils/tai/senses/shortcuts';
import { accountOf } from '../../scripts/locai-pcc-account.mjs';
import { provesAsync, finishEvidenceSuite } from '../support/evidence';

const C = { claim: undefined as never, evidence: 'production-mount' as const };
const settle = async (ms = 60) => { await act(async () => { await new Promise(r => setTimeout(r, ms)); }); };
const NOW = Date.UTC(2031, 2, 3, 15, 0, 0);   // a fixed made-up clock (never today)
Date.now = () => NOW;

/* LocAI Senses' Shortcuts list (a made-up list), through the native transport */
let listing: string[] = [];
const ndjson = (lines: unknown[]) => new Response(lines.map(l => JSON.stringify(l)).join('\n') + '\n', { status: 200 });
setNativeTransportForTests((async (_u: string, init?: RequestInit) => {
  const b = JSON.parse(String(init?.body ?? '{}'));
  if (b.op === 'list') return ndjson([{ t: 'result', result: { names: listing, folderMissing: false, ms: 1 }, receipt: null }]);
  return ndjson([{ t: 'result', result: {}, receipt: null }]);
}) as typeof fetch);

/* the launcher: its account is accountOf over the rows; the usage POST of cloudPro.ts logCall becomes a row as the service writes it */
const rows: Array<Record<string, unknown>> = [];
for (let i = 0; i < 12; i++) rows.push({ at: NOW - 3_600_000 + i * 60_000, ok: true, via: 'fm-serve', purpose: 'turn', route: 'pcc', limit: false, override: false });
setPccAccountTransportForTests((async (url: string) => String(url).endsWith('/tai/pcc/account') ? new Response(JSON.stringify(accountOf(rows, NOW))) : new Response('{}', { status: 404 })) as unknown as typeof fetch);
globalThis.fetch = (async (url: string, init?: RequestInit) => {
  if (String(url).endsWith('/launcher/tai/pcc/usage')) {
    const b = JSON.parse(String(init?.body ?? '{}'));
    rows.push({ at: NOW, ok: b.ok, httpStatus: null, via: 'shortcut', purpose: 'turn', route: b.route === 'cloud-pro' ? 'cloud-pro' : 'pcc', limit: b.ok === false && b.limit === true, ...(typeof b.code === 'string' ? { code: b.code } : {}), override: false, conversation: b.conversation });
    return new Response(JSON.stringify({ ok: true }), { status: 200 });
  }
  throw new Error('No other launcher route in this test');
}) as typeof fetch;

const mount = async (node: React.ReactNode, ms = 80) => {
  const host = document.createElement('div'); document.body.append(host); const root = createRoot(host);
  await act(async () => root.render(node)); await settle(ms);
  return { host, unmount: async () => { await act(async () => root.unmount()); host.remove(); } };
};
const click = async (el: Element | null | undefined, what: string) => { assert.ok(el, what); await act(async () => { (el as HTMLElement).click(); }); await settle(80); };
const q = (h: HTMLElement, s: string) => h.querySelector(s) as HTMLElement | null;

await provesAsync({ ...C, id: 'v6888.s9.p1.ask_cloud_pro_marks_his_next_message_and_says_how_to_add_it_when_the_shortcut_is_missing', sourceRef: 'TaiDeepChoice.tsx AskCloudProPill → cloudProReadiness (fresh) → deepChoice.ts armCloudPro' }, async () => {
  resetDeepChoiceForTests(); resetCloudProForTests(); resetPccAccountForTests();
  listing = ['TAI Cloud'];
  const m = await mount(<DeepChoicePills />);
  try {
    const pill = () => q(m.host, '[data-tai-ask-cloud-pro]');
    assert.equal(pill()?.textContent, 'Ask Cloud Pro'); assert.equal(pill()?.getAttribute('aria-pressed'), 'false');
    await click(pill(), 'the Ask Cloud Pro pill');
    assert.equal(cloudProArmed(), false, 'not set up: nothing is marked'); assert.ok(q(m.host, '[data-tai-cloud-pro-recipe]')?.textContent?.includes(CLOUD_PRO_RECIPE), 'it says how to add it');
    listing = ['TAI Cloud', CLOUD_PRO_SHORTCUT];
    await click(pill(), 'the Ask Cloud Pro pill again');
    assert.equal(cloudProArmed(), true, 'set up: his next message is marked'); assert.equal(pill()?.textContent, 'Cloud Pro · your next message'); assert.equal(pill()?.getAttribute('aria-pressed'), 'true');
    assert.equal(q(m.host, '[data-tai-cloud-pro-recipe]'), null, 'the note is gone');
    await click(pill(), 'the pressed pill'); assert.equal(cloudProArmed(), false, 'pressed again, the mark is taken back'); assert.equal(pill()?.textContent, 'Ask Cloud Pro');
  } finally { await m.unmount(); resetDeepChoiceForTests(); }
});

await provesAsync({ ...C, id: 'v6888.s9.p2.the_selector_offers_cloud_pro_between_private_cloud_and_qwen_and_says_how_to_add_it_when_missing', sourceRef: 'TaiModelSettings.tsx DeepBrainSetting → cloudProReadiness (fresh) → deepSeat.ts saveDeepBrain' }, async () => {
  resetCloudProForTests(); resetPccAccountForTests(); saveDeepBrain('pcc');
  listing = ['TAI Cloud'];
  const m = await mount(<TaiBrainSettings />);
  try {
    const box = q(m.host, '[data-tai-deep-brain]')!;
    assert.deepEqual([...box.querySelectorAll('[data-segment]')].map(s => s.textContent), ['Private cloud', 'Cloud Pro', 'Qwen']);
    const seg = (id: string) => box.querySelector(`[data-segment="${id}"]`);
    await click(seg('cloud-pro'), 'the Cloud Pro segment');
    assert.equal(loadDeepBrainChoice(), 'pcc', 'not set up: nothing saved'); assert.ok(q(box, '[data-tai-cloud-pro-recipe]')?.textContent?.includes(CLOUD_PRO_RECIPE), 'it says how to add it');
    listing = ['TAI Cloud', CLOUD_PRO_SHORTCUT];
    await click(seg('cloud-pro'), 'the Cloud Pro segment again');
    assert.equal(loadDeepBrainChoice(), 'cloud-pro', 'saved'); assert.equal(loadDeepBrain(), 'pcc', 'the seat stays the private cloud\'s');
    assert.equal(seg('cloud-pro')?.getAttribute('aria-checked'), 'true'); assert.equal(q(box, '[data-tai-cloud-pro-line]')?.textContent, CLOUD_PRO_OPTION_LINE, 'its line says what it is and is not');
    assert.equal(q(box, '[data-tai-cloud-pro-recipe]'), null);
    await click(seg('pcc'), 'the Private cloud segment'); assert.equal(loadDeepBrainChoice(), 'pcc'); assert.equal(q(box, '[data-tai-cloud-pro-line]'), null);
  } finally { await m.unmount(); saveDeepBrain('pcc'); }
});

await provesAsync({ ...C, id: 'v6888.s9.p3.the_chip_shows_cloud_pros_answered_calls_beside_the_private_clouds_when_chosen_or_used', sourceRef: 'TiaQuotaChip.tsx → cloudPro.ts cloudProOnChip, cloudProChipWords → the account (accountOf) ← cloudProGenerate logCall' }, async () => {
  resetPccAccountForTests(); saveDeepBrain('pcc');
  const m = await mount(<TiaQuotaChip />, 120);
  try {
    const chip = () => q(m.host, '[data-tia-quota-chip]')!;
    assert.equal(chip().textContent, `${PROVIDER_GLYPH.apple} 12 of about 140`, 'neither chosen nor used: the private cloud alone');
    await act(async () => { saveDeepBrain('cloud-pro'); }); await settle(80);
    assert.equal(q(m.host, '[data-tia-cloud-pro-count]')?.textContent, ` · ${PROVIDER_GLYPH.apple} Cloud Pro 0 of about 50`, 'chosen: beside the private cloud\'s, with Apple\'s mark');
    assert.equal(q(m.host, '[data-tia-cloud-pro-count] [aria-label]')?.getAttribute('aria-label'), 'Cloud Pro');
    // one answer through the real cloudProGenerate and its real usage log
    const ok: ShortcutRunResult = { name: CLOUD_PRO_SHORTCUT, outcome: 'ok', text: 'A made-up whole reply.', exitCode: 0, ms: 5, outputBytes: 22, outputKind: 'text', stderr: '', heartbeats: 0, killed: false, receipt: null };
    const r = await cloudProGenerate({ requestId: 'r-1', messages: [{ role: 'system', content: 'You are TIA.' }, { role: 'user', content: 'A made-up question.' }] }, undefined, { run: (async () => ok) as never });
    assert.equal(r.status, 200); await settle(120);
    assert.equal(q(m.host, '[data-tia-cloud-pro-count]')?.textContent, ` · ${PROVIDER_GLYPH.apple} Cloud Pro 1 of about 50`, 'the count went up by one');
    assert.match(chip().getAttribute('title')!, /Cloud Pro: 1 answered in the last 24 hours, of about 50/);
    await act(async () => { saveDeepBrain('pcc'); }); await settle(80);
    assert.ok(q(m.host, '[data-tia-cloud-pro-count]'), 'used today: it stays on the chip when no longer chosen');
    assert.ok(chip().textContent!.startsWith(`${PROVIDER_GLYPH.apple} 12 of about 140`), 'the private cloud\'s count still comes first');
  } finally { await m.unmount(); setPccAccountTransportForTests(null); resetPccAccountForTests(); saveDeepBrain('pcc'); }
});

finishEvidenceSuite('v6.8.8.8 s9 Gate P mounted: Ask Cloud Pro, the Deep brain selector and the chip');
