// v6.8.8.6 session 3, Gate C — two cards mounted. (C1) TIA Voice › "Ending your turn": the Smart Turn switch beside the voice
// timing controls, on by default, a toggle beside its label; it reads the launcher's state and a click posts the new state to
// /tai/speech/smart-turn; the status line says what is true (on and ready, off, the model not installed, a read that failed).
// (C6) Brains in the rail: "Deep turns now" names who will answer, as the last availability check found it (data-tai-deep-now).
// Scripted launcher (the launcher's own route is covered on the CI Mac); no model, microphone or Mac claimed.
import '../support/setup';
import { seatedLocalModel } from '../../src/utils/tai/localModels';   // v6.8.8.9 s4 (G3), rule 19: the line names the local model in the seat
import { strict as assert } from 'node:assert';
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { TestLab } from '../../src/pages/TestLab';
import { BannerSlot } from '../../src/components/TipsSlot';
import { TaiBrainSettings } from '../../src/components/TaiModelSettings';
import { idbPutStrict } from '../../src/utils/idb';
import { VOICE_TUNING_DEFAULTS } from '../../src/utils/tai/tuning/voiceTuning';
import { createDeepSeat } from '../../src/utils/tai/brains/deepSeat';
import type { TaiResponder } from '../../src/utils/tai/responder';
import { provesAsync, finishEvidenceSuite } from '../support/evidence';

const calls: Array<{ path: string; method: string; body?: Record<string, unknown> }> = [];
let smart: Record<string, unknown> = { enabled: true, available: true, reason: null, reasonWords: null, loadRssMb: 41, warmMs: 12, counts: { asked: 0, scored: 0, errors: 0 }, completeAt: 0.5, waitMs: 100, holdMs: 1500 };
let smartReadFails = false;
globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
  const url = String(input); assert.ok(url.startsWith('/launcher/'), `no provider endpoint: ${url}`);
  const path = url.replace(/^\/launcher/, '').split('?')[0]!, method = init?.method ?? 'GET';
  const body = init?.body ? JSON.parse(String(init.body)) : undefined;
  calls.push({ path, method, body });
  if (path === '/tai/speech/smart-turn') {
    if (method === 'POST') { smart = { ...smart, enabled: body.enabled }; return Response.json(smart); }
    return smartReadFails ? Response.json({ error: 'The launcher is not answering.' }, { status: 503 }) : Response.json(smart);
  }
  if (path === '/tai/speech/tuning') return Response.json({ path: 'broker', voiceRunning: false, parameters: [], defaults: { ...VOICE_TUNING_DEFAULTS }, active: { ...VOICE_TUNING_DEFAULTS }, activeHash: 'abcd1234', source: 'defaults', previous: null, previousSource: null,
    saved: { source: 'defaults', savedAt: null, hash: null, values: null, note: null }, activeIsSaved: false, activeIsDefault: true, native: null, nativeError: null });
  if (path === '/tai/standing/notify/clicks' || path.endsWith('notify/clicks')) return Response.json({ clicks: [] });
  return Response.json({ state: 'stopped', configured: { pythonExists: true, modelExists: true } });
}) as typeof fetch;
Object.assign(globalThis, { innerWidth: 1440, innerHeight: 900 });
const g = globalThis as { getComputedStyle?: (el: Element) => unknown };
if (typeof g.getComputedStyle !== 'function') g.getComputedStyle = (el: Element) => ({ display: (el as HTMLElement).closest?.('[hidden]') ? 'none' : 'block', visibility: 'visible', getPropertyValue: () => '' });
const settle = async (ms = 60) => { await act(async () => { await new Promise(r => setTimeout(r, ms)); }); };
const C = { claim: undefined as never, evidence: 'production-mount' as const };

await provesAsync({ ...C, id: 'v6886.s3c.c1_the_smart_turn_switch_is_a_toggle_beside_its_label_that_posts_and_says_what_is_true', sourceRef: 'TaiTuningWorkspace.tsx SmartTurnCard, nativeClient.smartTurnState / smartTurnSet' }, async () => {
  await idbPutStrict('test-lab:experiments:v1', JSON.stringify([{ id: 'tai-companion', status: 'experiment', note: '', updatedAt: 0 }]));
  const host = document.createElement('div'), rail = document.createElement('div'), usage = document.createElement('div'); document.body.append(host, rail, usage);
  const root = createRoot(host);
  try {
    await act(async () => root.render(<><BannerSlot /><TestLab view="tai-voice" active settingsRailEl={rail} usageRailEl={usage} onNavigate={async () => { throw Error('No automatic navigation'); }} /></>)); await settle(300);
    const card = () => host.querySelector('[data-ttune-smart-turn]') as HTMLElement | null;
    assert.ok(card(), 'the card is in TIA Voice'); assert.equal(card()!.getAttribute('data-ttune-smart-turn'), 'on', 'on by default');
    assert.match(card()!.textContent!, /Wait if I sound unfinished/);
    const toggle = () => card()!.querySelector('[role="switch"], input[type="checkbox"], button[aria-checked]') as HTMLElement;
    assert.ok(toggle(), 'a Toggle (the shared block), beside its label'); assert.equal(card()!.querySelectorAll('select').length, 0, 'no native dropdown');
    const status = () => card()!.querySelector('[data-ttune-smart-turn-status]')!.textContent!;
    assert.match(status(), /^On: when you sound unfinished, TIA waits up to 1\.5 s more or until you speak again\. Scoring adds at most 100 ms\.$/);
    assert.ok(calls.some(c => c.path === '/tai/speech/smart-turn' && c.method === 'GET'), 'it read the launcher');
    assert.equal(calls.filter(c => c.method === 'POST' && c.path === '/tai/speech/smart-turn').length, 0, 'opening the page changes nothing');
    await act(async () => { toggle().click(); }); await settle();
    const posts = calls.filter(c => c.method === 'POST' && c.path === '/tai/speech/smart-turn');
    assert.deepEqual(posts.map(p => p.body), [{ enabled: false }], 'the click posts the new state, once');
    assert.equal(card()!.getAttribute('data-ttune-smart-turn'), 'off'); assert.match(status(), /^Off: a turn closes after your pause, as before\.$/);
    await act(async () => { toggle().click(); }); await settle();
    assert.deepEqual(calls.filter(c => c.method === 'POST' && c.path === '/tai/speech/smart-turn').map(p => p.body), [{ enabled: false }, { enabled: true }]);
    assert.equal(card()!.getAttribute('data-ttune-smart-turn'), 'on');
  } finally { await act(async () => root.unmount()); host.remove(); rail.remove(); usage.remove(); }
});
await provesAsync({ ...C, id: 'v6886.s3c.c1_the_card_says_why_when_the_model_is_missing_and_when_the_read_fails', sourceRef: 'TaiTuningWorkspace.tsx SmartTurnCard status line' }, async () => {
  const host = document.createElement('div'), rail = document.createElement('div'), usage = document.createElement('div'); document.body.append(host, rail, usage);
  const mount = async () => { const root = createRoot(host); await act(async () => root.render(<TestLab view="tai-voice" active settingsRailEl={rail} usageRailEl={usage} onNavigate={async () => { throw Error('No automatic navigation'); }} />)); await settle(300); return root; };
  const text = () => (host.querySelector('[data-ttune-smart-turn-status]')?.textContent ?? '');
  smart = { ...smart, enabled: true, available: false, reason: 'not-installed', reasonWords: 'The Smart Turn model is not installed. Run npm run turn:setup, then start a new conversation.' };
  let root = await mount(); assert.equal(text(), 'The Smart Turn model is not installed. Run npm run turn:setup, then start a new conversation.'); await act(async () => root.unmount());
  smart = { ...smart, available: false, reason: 'not-loaded', reasonWords: null };
  root = await mount(); assert.match(text(), /^On: the model loads when you next start a conversation; until then turns close as before\.$/); await act(async () => root.unmount());
  smartReadFails = true;
  root = await mount(); assert.match(text(), /^LocAI could not read this setting: /); await act(async () => root.unmount());
  host.remove(); rail.remove(); usage.remove(); smartReadFails = false;
});
await provesAsync({ ...C, id: 'v6886.s3c.c6_the_brains_card_names_who_answers_deep_turns_now', sourceRef: 'TaiModelSettings.tsx DeepNowLine ← deepSeat lastDeepNow / subscribeDeepNow' }, async () => {
  const host = document.createElement('div'); document.body.append(host);
  const root = createRoot(host);
  const r = (name: string, avail: { available: boolean; reason?: string }): TaiResponder => ({ source: 'qwen-local', label: name, streaming: true, async availability() { return { ...avail, state: avail.available ? 'ready' : 'unavailable' } as never; }, async respond() { return ''; } });
  const line = () => host.querySelector('[data-tai-deep-now]') as HTMLElement;
  try {
    await act(async () => root.render(<TaiBrainSettings />)); await settle();
    assert.equal(line().getAttribute('data-tai-deep-now'), 'unchecked'); assert.match(line().textContent!, /checked when TIA starts/);
    // v6.8.8.7 s2 (Gate D): Apple on device no longer takes deep turns; the card names the private cloud, Cloud Pro (the chart's first fallback), Qwen, or that she asks.
    const seat = (pcc: boolean, pro: boolean, fallback: 'ask' | 'cloud-pro-ask' | 'cloud-pro-qwen' = 'cloud-pro-ask', qwen = true) => createDeepSeat({ pcc: r('pcc', { available: pcc, reason: 'The private cloud is not reachable.' }), qwen: r('qwen', { available: qwen }), cloudPro: r('pro', { available: pro, reason: 'Cloud Pro is not set up.' }), setting: () => 'pcc', fallback: () => fallback });
    await act(async () => { await seat(true, true).availability!(); }); await settle();
    assert.equal(line().getAttribute('data-tai-deep-now'), 'pcc'); assert.equal(line().textContent, "Deep turns now: Apple's private cloud.");
    await act(async () => { await seat(false, true).availability!(); }); await settle();
    assert.equal(line().getAttribute('data-tai-deep-now'), 'cloud-pro'); assert.equal(line().textContent, 'Deep turns now: Cloud Pro. The private cloud is not reachable.');
    await act(async () => { await seat(false, false, 'cloud-pro-qwen').availability!(); }); await settle();
    assert.equal(line().getAttribute('data-tai-deep-now'), 'qwen'); assert.equal(line().textContent, `Deep turns now: ${seatedLocalModel().label}. The private cloud is not reachable.`);
    await act(async () => { await seat(false, true, 'ask').availability!(); }); await settle();
    assert.equal(line().getAttribute('data-tai-deep-now'), 'none', '"Ask me": nobody is named, she asks'); assert.match(line().textContent!, /^The private cloud is not reachable\. She will ask you who answers/);
    assert.ok(!/Apple Intelligence/.test(line().textContent!), 'Apple on device is not a deep brain');
  } finally { await act(async () => root.unmount()); host.remove(); }
});
finishEvidenceSuite('v6.8.8.6 session 3 Gate C — the Smart Turn switch and who answers deep turns, mounted');
