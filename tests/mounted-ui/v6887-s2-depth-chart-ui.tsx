// v6.8.8.7 session 2, Gate D2 mounted: the standing choice in Abilities › Brains & Hub (DeepFallbackCard: three pills, the default
// selected, saving another changes it, Cloud Pro's state in words) and the pills beside the composer (DeepChoicePills: nothing with
// no offer, both with a retry offer, only Ask Qwen while the private cloud is limited, pressing one sends his question again through
// the registered host). The page's clock is fixed; the launcher and LocAI Senses are scripted; no model, no network. $0.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { DeepFallbackCard, cloudProWords } from '../../src/components/TaiDeepFallback';
import { DeepChoicePills } from '../../src/components/TaiDeepChoice';
import { DEFAULT_DEEP_FALLBACK, DEEP_FALLBACK_KEY, loadDeepFallback, offerDeepChoice, registerDeepChoiceHost, resetDeepChoiceForTests, takeDeepPick } from '../../src/utils/tai/brains/deepChoice';
import { CLOUD_PRO_RECIPE, CLOUD_PRO_SHORTCUT, resetCloudProForTests } from '../../src/utils/tai/brains/cloudPro';
import { setNativeTransportForTests } from '../../src/utils/tai/nativeClient';
import { resetPccAccountForTests } from '../../src/utils/tai/brains/pccAccount';
import { taiPrefSet } from '../../src/utils/tai/prefsStore';
import { proves, provesAsync, finishEvidenceSuite } from '../support/evidence';

const C = { claim: undefined as never, evidence: 'production-mount' as const };
const settle = async (ms = 60) => { await act(async () => { await new Promise(r => setTimeout(r, ms)); }); };
const NOW = new Date(2026, 10, 28, 15, 0).getTime();   // a fixed made-up clock
const clock = (t: number) => new Date(t).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });
Date.now = () => NOW;
globalThis.fetch = (async () => { throw new Error('No launcher in this test'); }) as typeof fetch;   // the account reads as not known

let listing: string[] = [];
const ndjson = (lines: unknown[]) => new Response(lines.map(l => JSON.stringify(l)).join('\n') + '\n', { status: 200 });
setNativeTransportForTests((async (_u: string, init?: RequestInit) => {
  const b = JSON.parse(String(init?.body ?? '{}'));
  if (b.op === 'list') return ndjson([{ t: 'result', result: { names: listing, folderMissing: false, ms: 1 }, receipt: null }]);
  return ndjson([{ t: 'result', result: {}, receipt: null }]);
}) as typeof fetch);

proves({ ...C, evidence: 'production-behavior', id: 'v6887.s2.d2.cloud_pro_words_for_ready_not_set_up_limited', sourceRef: 'TaiDeepFallback.tsx cloudProWords' }, () => {
  assert.match(cloudProWords(null), /^Checking for the “TAI Cloud Pro” shortcut/);
  assert.match(cloudProWords({ ready: true }), /^Cloud Pro is set up/);
  const missing = cloudProWords({ ready: false, why: 'not-set-up', reason: 'x' });
  assert.ok(missing.startsWith('Cloud Pro is not set up, so it is skipped.') && missing.includes(CLOUD_PRO_RECIPE), 'not set up: it says it is skipped and names the recipe');
  assert.ok(cloudProWords({ ready: false, why: 'limited', reason: 'x', until: NOW + 1_200_000 }).includes(`until about ${clock(NOW + 1_200_000)}`));
  assert.equal(cloudProWords({ ready: false, why: 'limited', reason: 'x' }), 'Cloud Pro is at its limit.', 'no time known: none made up');
  assert.equal(cloudProWords({ ready: false, why: 'unavailable', reason: 'LocAI Senses could not list Shortcuts: gone' }), 'LocAI Senses could not list Shortcuts: gone');
});

const segs = (host: HTMLElement) => [...host.querySelectorAll('[data-segment]')] as HTMLElement[];
const mountCard = async () => {
  const host = document.createElement('div'); document.body.append(host); const root = createRoot(host);
  await act(async () => root.render(<DeepFallbackCard />)); await settle(80);
  return { host, unmount: async () => { await act(async () => root.unmount()); host.remove(); } };
};

await provesAsync({ ...C, id: 'v6887.s2.d2.the_card_shows_three_pills_the_default_selected_and_saving_another_changes_it', sourceRef: 'TaiDeepFallback.tsx DeepFallbackCard → saveDeepFallback' }, async () => {
  resetDeepChoiceForTests(); resetCloudProForTests(); resetPccAccountForTests(); taiPrefSet(DEEP_FALLBACK_KEY, ''); listing = ['TAI Cloud', CLOUD_PRO_SHORTCUT];
  const m = await mountCard();
  try {
    assert.deepEqual(segs(m.host).map(b => b.textContent), ['Ask me', 'Cloud Pro, then ask', 'Cloud Pro, then Qwen'], 'three pills');
    const checked = () => segs(m.host).filter(b => b.getAttribute('aria-checked') === 'true').map(b => b.getAttribute('data-segment'));
    assert.deepEqual(checked(), [DEFAULT_DEEP_FALLBACK], 'the default is selected'); assert.equal(DEFAULT_DEEP_FALLBACK, 'cloud-pro-ask');
    assert.match(m.host.textContent!, /Cloud Pro answers\. If it cannot either, she tells you/, 'the card says what the choice does');
    assert.match(m.host.textContent!, /Cloud Pro is set up/, 'ready: said in words'); assert.match(m.host.textContent!, /Cloud Pro ready/);
    await act(async () => { segs(m.host).find(b => b.getAttribute('data-segment') === 'cloud-pro-qwen')!.click(); }); await settle(30);
    assert.equal(loadDeepFallback(), 'cloud-pro-qwen', 'saved'); assert.deepEqual(checked(), ['cloud-pro-qwen'], 'and shown'); assert.match(m.host.textContent!, /Qwen answers on this Mac/);
    await act(async () => { segs(m.host).find(b => b.getAttribute('data-segment') === 'ask')!.click(); }); await settle(30);
    assert.equal(loadDeepFallback(), 'ask'); assert.deepEqual(checked(), ['ask']);
  } finally { await m.unmount(); taiPrefSet(DEEP_FALLBACK_KEY, ''); }
  // not set up: the card says so and names how to add it
  resetCloudProForTests(); listing = ['TAI Cloud'];
  const n = await mountCard();
  try {
    assert.match(n.host.textContent!, /Cloud Pro is not set up, so it is skipped\./); assert.ok(n.host.textContent!.includes(CLOUD_PRO_RECIPE)); assert.match(n.host.textContent!, /Cloud Pro not ready/);
    assert.equal(segs(n.host).length, 3, 'the three pills are there either way');
  } finally { await n.unmount(); resetCloudProForTests(); }
});

const take = async () => { let v: ReturnType<typeof takeDeepPick> = null; await act(async () => { v = takeDeepPick(NOW); }); return v; };   // taking a pick tells the pills
const pills = (host: HTMLElement) => [...host.querySelectorAll('[data-tai-deep-choice]')] as HTMLElement[];
const mountPills = async () => {
  const host = document.createElement('div'); document.body.append(host); const root = createRoot(host);
  await act(async () => root.render(<DeepChoicePills />)); await settle(30);
  return { host, root, unmount: async () => { await act(async () => root.unmount()); host.remove(); } };
};

await provesAsync({ ...C, id: 'v6887.s2.d2.the_pills_show_what_is_real_and_pressing_one_sends_his_question_again', sourceRef: 'TaiDeepChoice.tsx DeepChoicePills → pickDeep → registered host' }, async () => {
  resetDeepChoiceForTests();
  const sent: string[] = []; registerDeepChoiceHost({ resend: t => { sent.push(t); } });
  const m = await mountPills();
  try {
    // v6.8.8.8 s9 (P1, rule 19): "Ask Cloud Pro" stands beside the composer at any time; the offer's pills do not.
    assert.equal(pills(m.host).length, 0); assert.equal(m.host.textContent, 'Ask Cloud Pro', 'no offer: none of its pills, only Ask Cloud Pro');
    // a limited private cloud: only Ask Qwen (Try again would send nothing)
    await act(async () => { offerDeepChoice({ text: 'Why is my mix muddy?', retry: false, until: NOW + 4 * 60_000 }, NOW); }); await settle(30);
    assert.deepEqual(pills(m.host).map(b => b.getAttribute('data-tai-deep-choice')), ['qwen']); assert.equal(pills(m.host)[0]!.textContent, 'Ask Qwen');
    // an error: both pills
    await act(async () => { offerDeepChoice({ text: 'Why is my mix muddy?', retry: true, until: null }, NOW); }); await settle(30);
    assert.deepEqual(pills(m.host).map(b => b.textContent), ['Try again', 'Ask Qwen']);
    // pressing Ask Qwen sends his question again through the host, with his pick set once, and the pills go away
    await act(async () => { pills(m.host).find(b => b.getAttribute('data-tai-deep-choice') === 'qwen')!.click(); }); await settle(30);
    assert.deepEqual(sent, ['Why is my mix muddy?'], 'the registered host resent his question'); assert.equal(pills(m.host).length, 0, 'the pills are gone once he picks');
    assert.equal(await take(), 'qwen'); assert.equal(await take(), null);
    // Try again does the same with its own pick
    await act(async () => { offerDeepChoice({ text: 'And the lows?', retry: true, until: null }, NOW); }); await settle(30);
    await act(async () => { pills(m.host).find(b => b.getAttribute('data-tai-deep-choice') === 'retry')!.click(); }); await settle(30);
    assert.deepEqual(sent, ['Why is my mix muddy?', 'And the lows?']); assert.equal(await take(), 'retry');
    // an offer older than ten minutes is not shown
    await act(async () => { offerDeepChoice({ text: 'Old', retry: true }, NOW - 11 * 60_000); }); await settle(30);
    assert.equal(pills(m.host).length, 0, 'an offer past ten minutes shows nothing');
  } finally { await m.unmount(); registerDeepChoiceHost(null); resetDeepChoiceForTests(); }
});

setNativeTransportForTests(null);
finishEvidenceSuite('v6.8.8.7 s2 Gate D2 mounted: the standing choice in Abilities and the pills beside the composer');
