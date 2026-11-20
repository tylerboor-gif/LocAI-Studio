// v6.8.7.3 D6 (Gate 4) — the Desk Lab mounted with the fixture LocAI Senses twin through the real launcher routes: no React
// state per frame (commits stay bounded while 15 frames a second stream in), the numbers refresh twice a second, the
// gesture guide is gone (one static line of help in a Disclosure), the memory-tight line, and the picture: the page's own
// video when it can open the camera (Senses then sends joints only), Senses' preview when it can't, and a switch to the
// preview at run time when the page's video ends. $0, no camera, no network.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { act, Profiler } from 'react';
import { createRoot } from 'react-dom/client';
import { DeskLab, DESK_PRIVACY, GESTURE_HELP, MEMORY_TIGHT_LINE, memoryTightLine } from '../../src/components/DeskLab';
import { setDeskLabCamera } from '../../src/utils/tai/senses/deskLab';
import { setNativeTransportForTests, nativeInvoke } from '../../src/utils/tai/nativeClient';
import { __setCameraListerForTests, refreshCameraList } from '../../src/utils/tai/senses/cameraList';
import { setInsightsTransportForTests } from '../../src/utils/tai/insights/client';
import { ttsLauncher, until } from '../support/v6861-tts-launcher';
import { provesAsync, finishEvidenceSuite } from '../support/evidence';

const C = { claim: undefined as never };
const settle = async (ms = 60) => { await act(async () => { await new Promise(r => setTimeout(r, ms)); }); };
const health = (memoryPressure: string) => (async (url: RequestInfo | URL) => String(url).endsWith('/tai/insights/health')
  ? Response.json({ at: Date.now(), memoryPressure, thermalState: 'nominal', lowPowerMode: false, totalMemBytes: null, freeMemBytes: null, otherBytes: null, processes: {} })
  : Response.json({ error: 'not here' }, { status: 404 })) as typeof fetch;

/** The launcher, with a transport that counts streamed joints messages and records what each run asked Senses for. */
async function launcher() {
  const L = await ttsLauncher('all-downloaded', { LOCAI_TAI_NATIVE_FIXTURE_BEHAVE: 'iphone-continuity' });
  const seen = { streamed: 0, invokes: [] as Array<Record<string, unknown>> };
  const fetcher = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const r = await L.fetcher(input, init);
    if (!String(input).endsWith('/tai/native/invoke') || !r.body) return r;
    const body = JSON.parse(String(init?.body ?? '{}'));
    if (body.module === 'handPose') seen.invokes.push(body.args ?? {});
    const dec = new TextDecoder();
    return new Response(r.body.pipeThrough(new TransformStream<Uint8Array, Uint8Array>({ transform(chunk, c) { seen.streamed += (dec.decode(chunk, { stream: true }).match(/"t":"stream"/g) ?? []).length; c.enqueue(chunk); } })), { status: r.status, headers: r.headers });
  }) as typeof fetch;
  setNativeTransportForTests(fetcher);
  __setCameraListerForTests(async () => (await nativeInvoke<{ cameras: Array<{ id: string; label: string; kind: string }> }>('senses', 'imageSource', 'cameras', {})).result.cameras);
  return { L, seen };
}

await provesAsync({ ...C, id: 'v6873.desk.no_react_state_per_frame', evidence: ['production-mount', 'production-callsite', 'production-behavior'], sourceRef: 'DeskLab → DeskSession (frames outside React) → DeskReadouts at 2 Hz; handPose twin at 15 a second' }, async () => {
  const { L, seen } = await launcher();
  const host = document.createElement('div'); document.body.appendChild(host);
  const root = createRoot(host), commits: number[] = [];
  setInsightsTransportForTests(health('warning'));
  try {
    setDeskLabCamera({ id: 'fixture-camera-1', label: 'FaceTime HD Camera (fixture)' });
    await act(async () => root.render(<Profiler id="desk" onRender={() => commits.push(Date.now())}><DeskLab /></Profiler>)); await act(async () => { await refreshCameraList(); }); await settle(200);
    // The memory-tight line, from the live health sample.
    assert.equal(host.querySelector('[data-desk-memory-tight]')?.textContent, MEMORY_TIGHT_LINE);
    // v6.8.8 D2 (house rule 4): nothing tells LocAI the sandbox Mac is running, so the line does not name it
    assert.ok(!/sandbox/i.test(MEMORY_TIGHT_LINE) && /other apps or browser tabs/.test(MEMORY_TIGHT_LINE), MEMORY_TIGHT_LINE);
    assert.match(memoryTightLine(true), /sandbox Mac is running/); assert.equal(memoryTightLine(), MEMORY_TIGHT_LINE);
    // The guide and its flipping help are gone; one static line of help sits in a Disclosure.
    assert.equal(host.querySelector('[data-desk-gesture-guide]'), null); assert.equal(host.querySelector('progress'), null);
    assert.ok(![...host.querySelectorAll('button')].some(b => /guide/i.test(b.textContent ?? '')), 'no Previous/Next guide');
    const help = host.querySelector('[data-desk-gesture-help]')!;
    assert.ok(help.classList.contains('ui-disclosure'), 'the shared Disclosure block');
    await act(async () => { (help.querySelector('button') as HTMLElement).click(); });
    assert.equal(help.querySelectorAll('p').length, 1); assert.equal(help.querySelector('p')!.textContent, GESTURE_HELP);
    assert.ok([...host.querySelectorAll('[data-gesture] .ui-readout-hint')].every(h => /^(Pose|Action)$/.test(h.textContent ?? '')), 'no gesture subtext');

    await act(async () => { (host.querySelector('[data-desk-start]') as HTMLElement).click(); });
    await until(() => seen.streamed >= 5, 'joints stream in'); await settle(300);
    // This environment has no browser camera: the page says so and Senses sends the preview.
    assert.equal(host.querySelector('[data-desk-picture]')?.getAttribute('data-desk-picture'), 'preview');
    assert.equal(host.querySelector('[data-desk-picture]')?.getAttribute('data-desk-picture-reason'), 'no-browser-camera');
    assert.equal(seen.invokes.at(-1)!.preview, true);
    // Three seconds of 15 frames a second.
    const from = Date.now(), framesBefore = seen.streamed, commitsBefore = commits.length;
    const readoutTexts: string[] = [];
    while (Date.now() - from < 3000) { await settle(100); readoutTexts.push(host.querySelector('[data-desk-readouts]')!.textContent ?? ''); }
    const frames = seen.streamed - framesBefore, renders = commits.length - commitsBefore, seconds = (Date.now() - from) / 1000;
    assert.ok(frames >= 30, `frames kept arriving (${frames})`);
    assert.ok(renders <= 3 * seconds + 1, `renders stay bounded: ${renders} in ${seconds.toFixed(1)} s for ${frames} frames`);
    assert.ok(renders >= 2 * seconds - 2, `the numbers refresh about twice a second (${renders} in ${seconds.toFixed(1)} s)`);
    const changes = readoutTexts.filter((t, i) => i > 0 && t !== readoutTexts[i - 1]).length;
    assert.ok(changes <= 2 * seconds + 1, `readouts change at most twice a second (${changes})`);
    assert.match(host.querySelector('[data-desk-readouts]')!.textContent!, /Frame rate\s*1\d/, 'about 15 analysed a second');
    assert.match(host.querySelector('[data-desk-readouts]')!.textContent!, /aiming for 15/);
    await act(async () => { (host.querySelector('[data-desk-stop]') as HTMLElement).click(); });
    await until(() => host.querySelector('[data-desk-camera-state]')!.getAttribute('data-desk-camera-state') === 'off', 'camera off');
  } finally { await act(async () => root.unmount()); host.remove(); setDeskLabCamera(null); setInsightsTransportForTests(null); setNativeTransportForTests(null); __setCameraListerForTests(null); await L.close(); }
});

await provesAsync({ ...C, id: 'v6873.desk.page_video_then_runtime_fallback', evidence: ['production-mount', 'production-callsite', 'production-behavior'], sourceRef: 'DeskLab → PagePicture (getUserMedia by name) → track ended → DeskSession restarts Senses with preview:true' }, async () => {
  const { L, seen } = await launcher();
  const nav = globalThis.navigator as Navigator & { mediaDevices?: unknown };
  const before = Object.getOwnPropertyDescriptor(nav, 'mediaDevices');
  const track = new EventTarget() as EventTarget & { stop(): void }; track.stop = () => {};
  const asked: unknown[] = [];
  Object.defineProperty(nav, 'mediaDevices', { configurable: true, value: {
    enumerateDevices: async () => [{ kind: 'videoinput', deviceId: 'page-facetime', label: 'FaceTime HD Camera (fixture)' }],
    getUserMedia: async (c: unknown) => { asked.push(c); return { getVideoTracks: () => [track], getTracks: () => [track] }; },
  } });
  const host = document.createElement('div'); document.body.appendChild(host);
  const root = createRoot(host);
  setInsightsTransportForTests(health('normal'));
  try {
    setDeskLabCamera({ id: 'fixture-camera-1', label: 'FaceTime HD Camera (fixture)' });
    await act(async () => root.render(<DeskLab />)); await act(async () => { await refreshCameraList(); }); await settle(200);
    assert.equal(host.querySelector('[data-desk-memory-tight]'), null, 'normal pressure: no line');
    assert.ok(host.querySelector('[data-desk-page-camera]'), 'Ty can pick the browser camera with the shared Select');
    await act(async () => { (host.querySelector('[data-desk-start]') as HTMLElement).click(); });
    await until(() => seen.streamed >= 3, 'joints stream in'); await settle(100);
    assert.deepEqual((asked[0] as { video: { deviceId: unknown } }).video.deviceId, { exact: 'page-facetime' }, 'the same camera, matched by name');
    assert.equal(host.querySelector('[data-desk-picture]')?.getAttribute('data-desk-picture'), 'live', 'the page says it shows its own video');
    assert.equal(seen.invokes.length, 1); assert.equal(seen.invokes[0].preview, false, 'joints only while the page shows its own video');
    assert.equal(seen.invokes[0].fps, 30, 'Senses is asked for up to 30 analyses a second (D8)');
    assert.equal((host.querySelector('[data-desk-video]') as HTMLVideoElement & { srcObject?: unknown }).srcObject !== null, true, 'the stream is on the page video');
    // The page's video ends while Senses holds the camera: noticed at run time, Senses restarted with the preview.
    await act(async () => { track.dispatchEvent(new Event('ended')); });
    await until(() => seen.invokes.length === 2, 'Senses restarted with the preview');
    assert.equal(seen.invokes[1].preview, true);
    await until(() => host.querySelector('[data-desk-picture]')?.getAttribute('data-desk-picture') === 'preview', 'the page says so');
    assert.equal(host.querySelector('[data-desk-picture]')!.getAttribute('data-desk-picture-reason'), 'ended');
    assert.match(host.querySelector('[data-desk-picture]')!.textContent!, /LocAI Senses is sending the picture/);
    assert.equal(host.querySelector('[data-desk-camera-state]')!.getAttribute('data-desk-camera-state'), 'on', 'tracking carries on');
    const n = seen.streamed; await until(() => seen.streamed > n + 3, 'frames keep coming after the switch');
    assert.equal(host.querySelector('[data-desk-privacy]')!.textContent, DESK_PRIVACY, 'the privacy line stays on the page through the switch');
    await act(async () => { (host.querySelector('[data-desk-stop]') as HTMLElement).click(); });
    await until(() => host.querySelector('[data-desk-camera-state]')!.getAttribute('data-desk-camera-state') === 'off', 'camera off');
  } finally {
    await act(async () => root.unmount()); host.remove(); setDeskLabCamera(null); setInsightsTransportForTests(null); setNativeTransportForTests(null); __setCameraListerForTests(null); await L.close();
    if (before) Object.defineProperty(nav, 'mediaDevices', before); else delete (nav as { mediaDevices?: unknown }).mediaDevices;
  }
});

finishEvidenceSuite();
