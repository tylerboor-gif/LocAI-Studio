// v6.8.8.11 session 2, Gate B mounted (Ty 12-22): TIA › Voice's "Cloud voice previews" card. Both providers list the voice
// picker's own voices and labels; one Preview press asks once and plays, after which the card and the list say it is saved for $0;
// with Zero-egress on an unsaved line cannot be asked for and a saved one still plays; a clip that arrives after he moved on, or
// after something took the microphone, does not play, and its request is never cut off; the sample text is kept and Reset puts
// the default back; Clear cache; an error is an alert; a launcher that names no clips is fine; in the real TaiAppHost the Stop key
// takes a preview before a listening session, and the card says why it waits. Real: TaiCloudVoicePreviews, the ui
// blocks, voicePreviews.ts, the choices and cloud settings. Stand-ins: the launcher (a fetch that throws on any other address) and
// the audio element. No provider, no network. $0.
import '../support/setup';
import { strict as assert } from 'node:assert';
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { TaiCloudVoicePreviews } from '../../src/components/TaiCloudVoicePreviews';
import { setPreviewAudioForTests, previewPlaying, previewActive, previewWanted, readyPreview, playPreview, loadPreviewChoice, PREVIEW_TEXT_DEFAULT, type PreviewClip } from '../../src/utils/tai/voicePreviews';
import { realtimeVoiceRoster } from '../../src/utils/tai/realtimeVoices';
import { saveCloudPrefs } from '../../src/utils/tai/cloudPrefs';
import { setGeminiKey } from '../../src/utils/gemini';
import type * as THREE from 'three';
import TaiAppHost from '../../src/components/TaiAppHost';
import { TestLab } from '../../src/pages/TestLab';
import { idbPutStrict } from '../../src/utils/idb';
import { setFixtureTransports } from '../../src/utils/tai/voicePrefs';
import { configureScribe, resetScribeForTests, startScribe, noteScribeEvent } from '../../src/utils/tai/scribe/scribeSession';
import { __resetTaiSessionForTests } from '../../src/components/tai/TaiCompanion';
import { __resetTaiDockForTests } from '../../src/components/tai/useTaiDock';
import { provesAsync, finishEvidenceSuite } from '../support/evidence';

const C = { claim: undefined as never, evidence: 'production-mount' as const };
const g = window as unknown as { innerWidth?: number; innerHeight?: number };
if (!Number.isFinite(g.innerWidth)) g.innerWidth = 1280; if (!Number.isFinite(g.innerHeight)) g.innerHeight = 800;
const proto = Object.getPrototypeOf(document.createElement('div'));
proto.getBoundingClientRect ??= () => ({ left: 0, top: 0, right: 200, bottom: 30, width: 200, height: 30 });
proto.focus ??= () => {};

/* ── the launcher ── */
let clips: PreviewClip[] = [], asks: { body: any; signal?: AbortSignal | null }[] = [], deletes = 0, noClipsKey = false;
let hostUp = false, notKept = false;
let hold: Promise<void> | null = null, fail: { status: number; error: string } | null = null;
globalThis.fetch = (async (url: unknown, init?: RequestInit) => {
  const path = String(url), method = init?.method ?? 'GET';
  if (path === '/launcher/tai/voices/previews' && method === 'GET') return Response.json(noClipsKey ? { ok: true } : { ok: true, clips, spend: [] });
  if (path === '/launcher/tai/voices/previews' && method === 'DELETE') { deletes++; const removed = clips.length; clips = []; return Response.json({ ok: true, removed }); }
  if (path === '/launcher/tai/voices/preview' && method === 'POST') {
    const body = JSON.parse(String(init!.body)); asks.push({ body, signal: init!.signal });
    if (hold) await hold;
    if (fail) return Response.json({ error: fail.error, code: 'REFUSED' }, { status: fail.status });
    if (body.cachedOnly && !clips.some(c => c.voiceId === body.voiceId && c.text === body.text)) return Response.json({ error: 'That clip is no longer saved on this Mac. Nothing was sent.', code: 'NOT_SAVED' }, { status: 409 });
    const cached = clips.some(c => c.provider === body.provider && c.voiceId === body.voiceId && c.text === body.text);
    if (!cached && !notKept) clips = [...clips, { key: `k${asks.length}`, provider: body.provider, voiceId: body.voiceId, text: body.text, bytes: 4, createdAt: 1, estimatedUsd: 0.001, model: 'm' }];
    return Response.json({ ok: true, cached, ...(notKept ? { saved: false } : {}), estimatedUsd: cached ? 0 : 0.001, mime: 'audio/wav', audioBase64: 'UklGRg==', model: 'm' });
  }
  if (hostUp && path.startsWith('/launcher/') && !path.startsWith('/launcher/tai/voices/')) return Response.json({ ok: true });
  throw new Error(`no network in this proof: ${method} ${path}`);
}) as typeof fetch;

/* ── the audio element: what it was told to play ── */
let played: string[] = [], el: any;
const fakeAudio = () => { el = { src: '', onended: null, onerror: null, play: async () => { if (el.src.startsWith('blob:')) played.push(el.src); }, pause() {}, removeAttribute() { el.src = ''; } }; return el; };

const settle = async () => { for (let i = 0; i < 4; i++) await act(async () => { await new Promise(r => setTimeout(r, 0)); }); };
const q = (s: string) => document.querySelector(s) as HTMLElement | null;
const qa = (s: string) => [...document.querySelectorAll(s)] as HTMLElement[];
const props = (e: Element) => (e as unknown as Record<string, any>)[Object.keys(e).find(k => k.startsWith('__reactProps'))!];
const click = async (e: Element | null, what: string) => { assert.ok(e, what); await act(async () => { (e as HTMLElement).click(); }); await settle(); };
const play = () => q('[data-cloud-voice-play]') as HTMLButtonElement | null;
const stop = () => q('[data-cloud-voice-stop]');
const cost = () => q('[data-cloud-voice-cost]')!;
const clearButton = () => q('[data-cloud-voice-clear]') as HTMLButtonElement;
const field = () => q('[data-cloud-voice-text]') as HTMLInputElement;
const type = async (value: string) => { await act(async () => { props(field()).onChange({ target: { value } }); }); await settle(); };
const provider = async (id: 'gemini' | 'xai') => click(q(`[data-segment="${id}"]`), id);
const options = async () => {
  await click(q('.ui-select-button'), 'open the voices');
  const out = qa('[role="option"]').map(o => ({ id: o.getAttribute('data-value')!, label: o.querySelector('span')!.textContent!, hint: o.querySelector('small')?.textContent ?? '' }));
  await click(q('.ui-select-button'), 'close the voices');
  return out;
};
const pick = async (id: string) => { await click(q('.ui-select-button'), 'open'); await click(q(`[role="option"][data-value="${id}"]`), id); };

async function mount(blocked: string | null = null) {
  clips = []; asks = []; played = []; deletes = 0; hold = null; fail = null; noClipsKey = false;
  localStorage.clear(); setGeminiKey('paid-key'); setPreviewAudioForTests(fakeAudio);
  const host = document.createElement('div'); document.body.append(host); const root = createRoot(host);
  const render = async (b: string | null) => { await act(async () => root.render(<TaiCloudVoicePreviews xaiApiKey="xai-key" blocked={b} />)); await settle(); };
  await render(blocked);
  return { render, unmount: async () => { await act(async () => root.unmount()); host.remove(); setPreviewAudioForTests(null); } };
}
const run = async (body: (m: Awaited<ReturnType<typeof mount>>) => Promise<void>) => { const m = await mount(); try { await body(m); } finally { await m.unmount(); } };

await provesAsync({ ...C, id: 'v68811.s2.gb.ui.the_pickers_voices_and_one_press_asks_once_plays_and_says_saved', sourceRef: 'TaiCloudVoicePreviews: provider, voice list, Preview, cost line' }, () => run(async () => {
  const want = (mode: 'gemini-live-paid' | 'xai-realtime') => realtimeVoiceRoster(mode).map(v => [v.id, v.label]);
  let list = await options();
  assert.equal(list.length, 30); assert.deepEqual(list.map(o => [o.id, o.label]), want('gemini-live-paid'));
  await provider('xai');
  list = await options();
  assert.equal(list.length, 28);   // v6.8.8.11 s3 (rule 19)
  assert.deepEqual(list.map(o => [o.id, o.label]), want('xai-realtime'));
  assert.ok(list.every(o => !o.hint));
  assert.match(cost().textContent!, /First play: about \$0\.0005\. Saved on this Mac/);
  assert.equal(clearButton().disabled, true); assert.match(clearButton().textContent!, /0 clips/);
  assert.equal(asks.length, 0, 'nothing is asked for without a press');

  await click(play(), 'Preview');
  assert.equal(asks.length, 1); assert.deepEqual(asks[0]!.body, { provider: 'xai', voiceId: 'eve', text: PREVIEW_TEXT_DEFAULT, tier: 'paid', apiKey: 'xai-key', zeroEgress: false });
  assert.equal(played.length, 1); assert.ok(stop(), 'Stop while it plays');
  assert.equal(cost().textContent, 'Cached on this Mac · $0'); assert.equal(cost().getAttribute('data-cloud-voice-cost'), 'saved');
  assert.equal((await options()).find(o => o.id === 'eve')!.hint, 'Saved · $0');
  assert.match(clearButton().textContent!, /1 clip\)/);
  await click(stop(), 'Stop'); assert.equal(previewPlaying(), null); assert.ok(play());
  await click(play(), 'Preview again');
  assert.equal(asks.length, 2); assert.equal('apiKey' in asks[1]!.body, false, 'a saved clip is asked for without a key'); assert.equal(asks[1]!.body.cachedOnly, true, 'and never paid for again'); assert.equal(played.length, 2);
  await act(async () => { el.onended(); }); await settle(); assert.ok(play(), 'ended: Preview is back');
}));

await provesAsync({ ...C, id: 'v68811.s2.gb.ui.zero_egress_blocks_an_unsaved_line_and_a_saved_one_still_plays', sourceRef: 'TaiCloudVoicePreviews why / cloudBlockedReason' }, () => run(async () => {
  await click(play(), 'save one'); await click(stop(), 'Stop');
  try {
    await act(async () => { saveCloudPrefs({ zeroEgress: true }); }); await settle();
    assert.equal(play()!.disabled, false, 'the saved one');
    await click(play(), 'play saved'); assert.equal(played.length, 2); assert.equal(asks.at(-1)!.body.zeroEgress, true); assert.equal('apiKey' in asks.at(-1)!.body, false);
    await click(stop(), 'Stop');
    await pick('Puck');
    assert.equal(play()!.disabled, true); assert.match(cost().textContent!, /Zero-egress is on, so nothing leaves this Mac\. Voices already saved here still play\./);
    const before = asks.length; await act(async () => { play()!.click(); }); await settle(); assert.equal(asks.length, before);
  } finally { await act(async () => { saveCloudPrefs({ zeroEgress: false }); }); }
}));

await provesAsync({ ...C, id: 'v68811.s2.gb.ui.a_clip_that_arrives_after_he_moved_on_does_not_play_and_is_not_aborted', sourceRef: 'TaiCloudVoicePreviews press ref: quiet on voice change, blocked' }, () => run(async m => {
  const moves = [() => click(stop(), 'Stop while it is on its way'), () => pick('Puck'), () => m.render('TIA is taking minutes, so voice previews wait.'), () => provider('xai')];
  for (const [i, move] of moves.entries()) {
    let release!: () => void; hold = new Promise<void>(r => { release = r; });
    await type(`Line ${i}.`); await click(play(), 'Preview');
    assert.equal(stop()!.textContent, '■ Stop · getting the clip…'); assert.equal(play(), null); assert.equal(previewPlaying(), null);
    const request = asks.at(-1)!;
    await move();
    await act(async () => { release(); }); await settle();
    assert.equal(played.length, 0, 'it does not play'); assert.equal(previewPlaying(), null);
    assert.equal(request.signal?.aborted ?? false, false, 'the paid request is not cut off');
    assert.ok(clearButton().textContent!.includes(`(${i + 1} clip`), 'and the clip is counted as saved');
    if (i === 0) assert.equal(cost().textContent, 'Cached on this Mac · $0');
    hold = null; await m.render(null);
  }
}));

await provesAsync({ ...C, id: 'v68811.s2.gb.ui.something_with_the_microphone_stops_a_playing_clip', sourceRef: 'TaiCloudVoicePreviews blocked effect' }, () => run(async m => {
  await click(play(), 'Preview'); assert.ok(previewPlaying());
  await m.render('A voice conversation is open. End it to hear a preview.');
  assert.equal(previewPlaying(), null); assert.equal(play()!.disabled, true, 'even a saved one waits');
  assert.match(document.body.textContent!, /A voice conversation is open/);
}));

await provesAsync({ ...C, id: 'v68811.s2.gb.ui.the_sample_is_kept_reset_clear_cache_and_an_error_is_an_alert', sourceRef: 'TaiCloudVoicePreviews: text field, Reset, Clear cache, alert' }, async () => {
  const reset = () => q('[data-cloud-voice-reset]') as HTMLButtonElement;
  const first = await mount();
  assert.equal(field().value, PREVIEW_TEXT_DEFAULT); assert.equal(reset().disabled, true); assert.equal(props(field()).maxLength, 240);
  await type('Morning, boss.'); assert.equal(loadPreviewChoice().text, 'Morning, boss.');
  await first.unmount();
  const host = document.createElement('div'); document.body.append(host); const root = createRoot(host); setPreviewAudioForTests(fakeAudio);
  try {
    await act(async () => root.render(<TaiCloudVoicePreviews />)); await settle();
    assert.equal(field().value, 'Morning, boss.', 'kept across a visit');
    await click(reset(), 'Reset'); assert.equal(field().value, PREVIEW_TEXT_DEFAULT); assert.equal(loadPreviewChoice().text, PREVIEW_TEXT_DEFAULT);
    await type('   '); assert.equal(play()!.disabled, true); assert.match(cost().textContent!, /Write a sample of 1 to 240 characters/);
    await type('One.');
    await click(play(), 'Preview'); assert.equal(asks.at(-1)!.body.text, 'One.'); await click(stop(), 'Stop');
    await click(clearButton(), 'Clear cache');
    assert.equal(deletes, 1); assert.match(clearButton().textContent!, /0 clips/); assert.equal(clearButton().disabled, true);
    assert.equal(q('[data-cloud-voice-said="ok"]')!.textContent, '1 saved clip removed.'); assert.equal(q('[data-cloud-voice-said="ok"]')!.getAttribute('role'), 'status');
    fail = { status: 429, error: 'Google refused the preview (HTTP 429).' };
    await click(play(), 'Preview'); const alert = q('[role="alert"]');
    assert.equal(alert?.textContent, 'Google refused the preview (HTTP 429).'); assert.equal(previewPlaying(), null); assert.equal(play()!.disabled, false);
  } finally { await act(async () => root.unmount()); host.remove(); setPreviewAudioForTests(null); }
});

await provesAsync({ ...C, id: 'v68811.s2.gb.ui.a_launcher_that_names_no_clips_does_not_break_the_card', sourceRef: 'voicePreviews previewClips' }, async () => {
  clips = []; asks = []; noClipsKey = true; localStorage.clear(); setGeminiKey('paid-key');
  const host = document.createElement('div'); document.body.append(host); const root = createRoot(host);
  try {
    await act(async () => root.render(<TaiCloudVoicePreviews />)); await settle();
    assert.ok(play()); assert.match(clearButton().textContent!, /0 clips/);
  } finally { await act(async () => root.unmount()); host.remove(); }
});

await provesAsync({ ...C, id: 'v68811.s2.gb.ui.a_clip_gone_from_the_disk_one_not_kept_and_one_the_browser_cannot_decode_are_said', sourceRef: 'TaiCloudVoicePreviews cachedOnly / saved:false; voicePreviews playPreview' }, () => run(async () => {
  const alert = () => q('[role="alert"]')?.textContent;
  await click(play(), 'Preview'); await click(stop(), 'Stop'); assert.equal(cost().textContent, 'Cached on this Mac · $0');
  clips = [];   // gone from the disk behind the page's back
  await click(play(), 'the saved one');
  assert.equal(asks.at(-1)!.body.cachedOnly, true); assert.equal(alert(), 'That clip is no longer saved on this Mac. Nothing was sent.');
  assert.match(cost().textContent!, /First play: about \$/, 'the list was read again'); assert.equal(previewActive(), null); assert.equal(played.length, 1);
  notKept = true;
  try { await click(play(), 'a clip that cannot be kept'); } finally { notKept = false; }
  assert.equal(alert(), 'This clip could not be kept on this Mac, so playing it again will cost again.'); assert.equal(played.length, 2, 'it still plays');
  await click(stop(), 'Stop');
  // an element that cannot decode fires error, then play() rejects
  const plain = el.play;
  el.play = async () => { if (!el.src.startsWith('blob:')) return; el.onerror(); throw Object.assign(new Error('x'), { name: 'NotSupportedError' }); };
  await click(play(), 'an undecodable clip');
  assert.equal(alert(), 'Your browser would not play the clip.'); assert.equal(previewActive(), null); assert.ok(play());
  // his own Stop, the play() it cuts off rejecting, says nothing
  let cut!: (e: Error) => void;
  el.play = async () => { if (el.src.startsWith('blob:')) await new Promise<void>((_r, rej) => { cut = rej; }); };
  await click(play(), 'Preview'); await click(stop(), 'Stop');
  await act(async () => cut(Object.assign(new Error('x'), { name: 'AbortError' }))); await settle();
  assert.equal(alert(), undefined, 'silent'); el.play = plain;
}));

/* ── the real host: its Stop key and why a preview waits ── */
await provesAsync({ ...C, id: 'v68811.s2.gb.ui.the_hosts_stop_key_takes_the_preview_first_and_the_card_says_why_it_waits', sourceRef: 'TaiAppHost emergencyStop (previewActive) and previewBlocked, over TestLab' }, async () => {
  hostUp = true; clips = []; asks = []; hold = null; fail = null; noClipsKey = false; localStorage.clear(); setGeminiKey('paid-key'); setPreviewAudioForTests(fakeAudio);
  const createElement = document.createElement.bind(document);
  document.createElement = ((tag: string, o?: ElementCreationOptions) => { const e = createElement(tag, o); if (tag === 'canvas') (e as HTMLCanvasElement).getContext = (() => null) as HTMLCanvasElement['getContext']; return e; }) as typeof document.createElement;
  const w = globalThis as unknown as { getComputedStyle?: unknown; innerWidth: number; innerHeight: number };
  w.getComputedStyle ??= () => ({ display: 'block', visibility: 'visible', opacity: '1', getPropertyValue: () => '' });
  w.innerWidth = 1440; w.innerHeight = 900;
  Object.defineProperties(proto, { clientWidth: { configurable: true, get: () => 640 }, clientHeight: { configurable: true, get: () => 400 }, offsetHeight: { configurable: true, get: () => 120 }, offsetWidth: { configurable: true, get: () => 200 } });
  proto.getBoundingClientRect = () => ({ x: 0, y: 0, left: 0, top: 0, right: 640, bottom: 400, width: 640, height: 400, toJSON() {} });
  const make = (canvas: HTMLCanvasElement) => ({ domElement: canvas, setClearColor() {}, setPixelRatio() {}, setSize() {}, render() {}, dispose() {}, forceContextLoss() {} }) as unknown as THREE.WebGLRenderer;
  const wait = async (ms: number) => { await act(async () => { await new Promise(r => setTimeout(r, ms)); }); };
  const until = async (ok: () => boolean, what: string) => { for (let i = 0; i < 1000; i++) { if (ok()) return; await wait(2); } assert.fail(`never happened: ${what}`); };
  const go = async (s: string) => { await until(() => !!q(s), s); await act(async () => q(s)!.click()); await wait(40); };
  const stopKey = async () => { const e = Object.assign(new Event('keydown', { cancelable: true }), { ctrlKey: true, altKey: true, metaKey: false, repeat: false, code: 'Period', key: '.' }); await act(async () => { window.dispatchEvent(e); }); await wait(20); return e.defaultPrevented; };
  __resetTaiSessionForTests(); __resetTaiDockForTests(); resetScribeForTests();
  await idbPutStrict('test-lab:experiments:v1', JSON.stringify([{ id: 'tai-companion', status: 'experiment', note: '', updatedAt: 0 }]));
  const host = document.createElement('div'); document.body.append(host); const root = createRoot(host);
  let view: string | undefined;
  const page = () => <><TestLab view={view} active hostedTai onNavigate={async () => {}} /><TaiAppHost route="hub-test-lab" onNavigate={async () => {}} companion={{ webgl: true, createRenderer: make }} /></>;
  try {
    await act(async () => root.render(page())); await wait(120);
    await act(async () => setFixtureTransports(true)); await wait(20);
    await go('[data-tai-mode-option="fixture"]'); await go('[data-tai-session="start"]'); await until(() => !!q('[data-tai-session="stop"]'), 'a listening session');
    // on its way, then playing: Stop takes the preview, and the session under it stays
    for (const playing of [false, true]) {
      let ticket = 0; await act(async () => { ticket = readyPreview('x'); if (playing) await playPreview('x', { mime: 'audio/wav', audioBase64: 'UklGRg==' }); });
      assert.equal(previewActive(), 'x'); assert.equal(await stopKey(), true);
      assert.equal(previewActive(), null); assert.equal(previewWanted(ticket), false); assert.ok(q('[data-tai-session="stop"]'), 'the session is still on');
    }
    view = 'tai-voice'; await act(async () => root.render(page())); await until(() => !!q('[data-cloud-voice-previews]'), 'the card in TIA › Voice');
    assert.equal(cost().textContent, 'A voice conversation is open. End it to hear a preview.'); assert.equal(play()!.disabled, true);
    assert.equal(await stopKey(), true, 'with no preview, Stop ends the session');
    await until(() => !play()!.disabled, 'the preview is free again');
    configureScribe({ bridge: () => ({ async get() { return { ok: true, status: 200, body: { owned: true, state: 'running' } }; }, async post() { return { ok: true, status: 202, body: { ok: true } }; }, events: (_on: unknown, signal: AbortSignal) => new Promise<void>(r => signal.addEventListener('abort', () => r(), { once: true })) }), brains: () => ({}), cloudAvailable: () => false });
    await act(async () => { await startScribe({ origin: 'tap' }); noteScribeEvent({ type: 'scribeStarted', wallStart: 1, capSec: 600 }); }); await wait(20);
    assert.equal(cost().textContent, 'TIA is taking minutes, so voice previews wait.'); assert.equal(play()!.disabled, true);
    assert.equal(asks.length, 0);
  } finally { await act(async () => { resetScribeForTests(); }); await act(async () => root.unmount()); host.remove(); setPreviewAudioForTests(null); hostUp = false; }
});

finishEvidenceSuite('v6.8.8.11 session 2 Gate B (cloud voice previews, mounted)');
