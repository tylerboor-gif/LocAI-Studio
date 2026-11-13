// v6.8.6.6 Gate 6 — the Desk Lab. Production DeskLab page, senses/deskLab.ts and the launcher's native routes (consent
// ledger, supervisor) with the fixture LocAI Senses' handPose twin. Covers: gesture detection; start → analyzed frames with
// joints; stop; leaving the page and hiding the tab turn the camera off; the camera disappearing is said and never
// replaced; two sources compared (numbers only); no run without the owner's per-use grant. $0, no camera, no network.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { DeskLab } from '../../src/components/DeskLab';
import { compareSources, DeskMeter, gestures, JOINT_NAMES, setDeskLabCamera, startDeskRun, type DeskFrame, type TrackedHand } from '../../src/utils/tai/senses/deskLab';
import { setNativeTransportForTests, nativeInvoke, NativeCallError } from '../../src/utils/tai/nativeClient';
import { __setCameraListerForTests, refreshCameraList } from '../../src/utils/tai/senses/cameraList';
import { lookPreferredTarget } from '../../src/utils/tai/senses/lookDirect';
import { ttsLauncher, until } from '../support/v6861-tts-launcher';
import { proves, provesAsync, finishEvidenceSuite } from '../support/evidence';

const C = { claim: undefined as never };
const hand = (shape: 'pinch' | 'point' | 'open' | 'fist'): TrackedHand => {
  const j: TrackedHand['joints'] = { wrist: [0.5, 0.9, 0.9] };
  const fingers = ['index', 'middle', 'ring', 'little'] as const;
  fingers.forEach((f, i) => {
    const x = 0.44 + i * 0.04, up = shape === 'open' || (shape === 'point' && f === 'index');
    j[`${f}MCP`] = [x, 0.7, 0.9]; j[`${f}PIP`] = [x, up ? 0.6 : 0.68, 0.9]; j[`${f}DIP`] = [x, up ? 0.52 : 0.72, 0.9]; j[`${f}Tip`] = [x, up ? 0.45 : 0.76, 0.9];
  });
  j.thumbCMC = [0.42, 0.85, 0.9]; j.thumbMP = [0.38, 0.8, 0.9]; j.thumbIP = [0.35, 0.75, 0.9];
  j.thumbTip = shape === 'pinch' ? [0.445, 0.455, 0.9] : [0.3, 0.72, 0.9];
  if (shape === 'pinch') { j.indexTip = [0.44, 0.45, 0.9]; j.indexDIP = [0.44, 0.52, 0.9]; j.indexPIP = [0.44, 0.6, 0.9]; }
  return { chirality: 'right', confidence: 0.9, joints: j };
};

proves({ ...C, id: 'v6866.g6.gestures', evidence: 'production-behavior', sourceRef: 'deskLab.gestures' }, () => {
  assert.deepEqual(gestures(hand('pinch')), { pinch: true, point: false, 'open-palm': false, 'middle-finger': false });
  assert.deepEqual(gestures(hand('point')), { pinch: false, point: true, 'open-palm': false, 'middle-finger': false });
  assert.deepEqual(gestures(hand('open')), { pinch: false, point: false, 'open-palm': true, 'middle-finger': false });
  assert.deepEqual(gestures(hand('fist')), { pinch: false, point: false, 'open-palm': false, 'middle-finger': false });
  assert.deepEqual(gestures({ chirality: 'left', confidence: 0.2, joints: {} }), { pinch: false, point: false, 'open-palm': false, 'middle-finger': false }, 'no hand shape: nothing');
  assert.equal(JOINT_NAMES.length, 21);
});

proves({ ...C, id: 'v6866.g6.meter', evidence: 'production-behavior', sourceRef: 'deskLab.DeskMeter' }, () => {
  const m = new DeskMeter(2000);
  for (let i = 0; i < 11; i++) m.add({ seq: i, frame: '', w: 1, h: 1, sourceWidth: 1, sourceHeight: 1, hands: i % 2 ? [hand('open')] : [], analyzeMs: 10, captureToSendMs: 30, cpuPercent: 20, sentAt: 1000 + i * 100, receivedAt: 1005 + i * 100 } as DeskFrame);
  const s = m.stats();
  assert.equal(s.fps, 10); assert.equal(s.delayMs, 35); assert.equal(s.detectionRate, 0.45); assert.equal(s.meanConfidence, 0.9); assert.equal(s.frames, 11);
});

async function launcher(behave: string) {
  const L = await ttsLauncher('all-downloaded', { LOCAI_TAI_NATIVE_FIXTURE_BEHAVE: behave });
  setNativeTransportForTests(L.fetcher);
  __setCameraListerForTests(async () => (await nativeInvoke<{ cameras: Array<{ id: string; label: string; kind: string }> }>('senses', 'imageSource', 'cameras', {})).result.cameras);
  return L;
}

await provesAsync({ ...C, id: 'v6866.g6.start_stop_and_no_run_without_grant', evidence: ['production-callsite', 'production-behavior'], sourceRef: 'deskLab.startDeskRun → consent grant desk-lab → supervisor → handPose twin' }, async () => {
  const L = await launcher('iphone-continuity');
  try {
    await assert.rejects(nativeInvoke('senses', 'handPose', 'track', { deviceId: 'fixture-camera-1', purpose: 'desk-lab' }), (e: unknown) => e instanceof NativeCallError && e.code === 'consent', 'no run without the owner’s grant (a caller cannot claim the purpose)');
    const frames: DeskFrame[] = [];
    const run = startDeskRun({ deviceId: 'fixture-camera-1', fps: 15, onFrame: f => frames.push(f) });
    await until(() => frames.length >= 3, 'frames arrive');
    assert.equal(Object.keys(frames[0].hands[0].joints).length, 21, '21 joints');
    // v6.8.7.3 D6: joints only. The picture is the page's own video (or Senses' preview, never in this stream).
    assert.equal(frames[0].frame, undefined, 'no picture rides along with the joints'); assert.equal(frames[0].preview, false, 'joints only by default');
    assert.ok(frames[0].sourceWidth > 0 && frames[0].sourceHeight > 0 && (frames[0].rateFps ?? 0) > 0, 'the analysed frame size and rate come with the joints');
    run.stop();
    const end = await run.done;
    assert.equal(end.ended, 'stopped');
    const n = frames.length; await new Promise(r => setTimeout(r, 200));
    assert.equal(frames.length, n, 'nothing after Stop');
    // A second run needs a new grant (per use) and works: the first one really ended.
    const again = startDeskRun({ deviceId: 'fixture-camera-1', onFrame: () => {} });
    again.stop(); assert.equal((await again.done).ended, 'stopped');
  } finally { setNativeTransportForTests(null); await L.close(); }
});

await provesAsync({ ...C, id: 'v6866.g6.camera_gone_is_said_never_switched', evidence: ['production-callsite', 'production-behavior'], sourceRef: 'handPose twin hand-camera-gone; startDeskRun camera-gone' }, async () => {
  const L = await launcher('hand-camera-gone');
  try {
    const frames: DeskFrame[] = [];
    const end = await startDeskRun({ deviceId: 'fixture-camera-1', fps: 15, onFrame: f => frames.push(f) }).done;
    assert.equal(end.ended, 'camera-gone'); assert.match(end.message ?? '', /didn't switch to another camera/);
    assert.equal(frames.length, 3);
    const missing = await startDeskRun({ deviceId: 'not-a-camera', onFrame: () => {} }).done;
    assert.equal(missing.ended, 'camera-gone', 'a chosen camera that is not connected is never replaced');
  } finally { setNativeTransportForTests(null); await L.close(); }
});

await provesAsync({ ...C, id: 'v6866.g6.compare_two_sources', evidence: ['production-callsite', 'production-behavior'], sourceRef: 'deskLab.compareSources' }, async () => {
  const L = await launcher('iphone-continuity');
  try {
    const rows = await compareSources([{ id: 'fixture-camera-1', label: 'FaceTime HD Camera' }, { id: 'fixture-desk-view', label: 'Desk View (iPhone)' }], { seconds: 0.5 });
    assert.equal(rows.length, 2);
    for (const r of rows) { assert.equal(r.ended, 'stopped'); assert.ok(r.frames > 0 && r.fps > 0, JSON.stringify(r)); assert.equal(typeof r.delayMs, 'number'); }
    assert.deepEqual(Object.keys(rows[0]).sort(), ['delayMs', 'detectionRate', 'deviceId', 'ended', 'fps', 'frames', 'label', 'meanConfidence'], 'numbers only');
  } finally { setNativeTransportForTests(null); await L.close(); }
});

await provesAsync({ ...C, id: 'v6866.g6.page_lifecycle', evidence: ['production-mount', 'production-callsite', 'production-behavior'], sourceRef: 'DeskLab: Start, live readouts, Stop; hidden tab; unmount' }, async () => {
  const L = await launcher('iphone-continuity');
  const host = document.createElement('div'); document.body.appendChild(host);
  const root = createRoot(host);
  const settle = async (ms = 60) => { await act(async () => { await new Promise(r => setTimeout(r, ms)); }); };
  try {
    setDeskLabCamera({ id: 'fixture-desk-view', label: 'Desk View (iPhone)' });
    await act(async () => root.render(<DeskLab />)); await settle(); await act(async () => { await refreshCameraList(); }); await settle();
    const state = () => host.querySelector('[data-desk-camera-state]')!;
    assert.equal(state().getAttribute('data-desk-camera-state'), 'off', 'the camera is off until Start');
    assert.equal(host.querySelector('select, input[type="checkbox"]'), null, 'shared blocks only');
    assert.ok(host.querySelector('[data-desk-lab].ui-page-columns'), 'one layout top to bottom');
    await act(async () => { (host.querySelector('[data-desk-start]') as HTMLElement).click(); });
    await until(() => state().getAttribute('data-desk-camera-state') === 'on', 'camera on'); await settle(400);
    assert.match(state().textContent!, /Camera on · tracking Desk View/);
    assert.notEqual(host.querySelector('[data-desk-readouts]')!.textContent, '', 'live numbers');
    assert.match(host.querySelector('[data-desk-readouts]')!.textContent!, /Frame rate\s*\d/);
    assert.ok(host.querySelector('[data-gesture="pinch"]'));
    await act(async () => { (host.querySelector('[data-desk-stop]') as HTMLElement).click(); });
    await until(() => state().getAttribute('data-desk-camera-state') === 'off', 'camera off'); assert.match(state().textContent!, /Stopped\. The camera is off/);
    // Hiding the tab turns it off.
    await act(async () => { (host.querySelector('[data-desk-start]') as HTMLElement).click(); });
    await until(() => state().getAttribute('data-desk-camera-state') === 'on', 'camera on again');
    Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'hidden' });
    await act(async () => { const ev = document.createEvent('Event'); ev.initEvent('visibilitychange', false, false); document.dispatchEvent(ev); });
    await until(() => state().getAttribute('data-desk-camera-state') === 'off', 'hidden: camera off');
    assert.match(state().textContent!, /this tab was hidden/);
    Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'visible' });
    // Leaving the page turns it off: a run started then unmounted leaves the camera free for the next run.
    await act(async () => { (host.querySelector('[data-desk-start]') as HTMLElement).click(); });
    await until(() => state().getAttribute('data-desk-camera-state') === 'on', 'camera on a third time');
    await act(async () => root.unmount()); await settle(200);
    const next = startDeskRun({ deviceId: 'fixture-desk-view', onFrame: () => {} }); next.stop();
    assert.equal((await next.done).ended, 'stopped', 'not busy: leaving the page ended the run');
    assert.equal(lookPreferredTarget('desk'), null, "the Desk Lab's camera is its own choice, not the desk look's");
  } finally { host.remove(); setDeskLabCamera(null); setNativeTransportForTests(null); await L.close(); }
});

finishEvidenceSuite();
