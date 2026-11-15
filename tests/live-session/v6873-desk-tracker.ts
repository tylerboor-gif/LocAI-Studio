// v6.8.7.3 D6 (Gate 4) — the Desk Lab's smooth pipeline, off the Mac: the pure smoothing and picture mapping, the adaptive
// analysis rate (fixture twin, mirrored from AnalysisRate.swift), the one-summary-a-second recorder, camera matching by
// name, the fallback decision, the fallback switch inside a run, and the launcher's preview route against the twin
// (joints only by default; a preview only on request, served as raw bytes, deleted when the run ends). $0, no camera.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { HandSmoother, pictureMap, DeskSummary, FADE_MS } from '../../src/utils/tai/senses/deskTracker';
import { matchPageCamera, normaliseCameraLabel, pictureFailure, reasonForMediaError, PagePicture, type VideoHealth } from '../../src/utils/tai/senses/deskPicture';
import { DeskSession } from '../../src/utils/tai/senses/deskSession';
import { startDeskRun, type DeskFrame, type DeskRun, type DeskRunOptions, type TrackedHand } from '../../src/utils/tai/senses/deskLab';
import { setNativeTransportForTests, nativeInvoke, nativeDeskPreview } from '../../src/utils/tai/nativeClient';
import { AnalysisRate, simulate, IDLE_FPS, HAND_FPS, DOWN_AFTER_MS, TOLERANCE } from '../../scripts/tai-native/analysis-rate.mjs';
import { ttsLauncher, until } from '../support/v6861-tts-launcher';
import { proves, provesAsync, finishEvidenceSuite } from '../support/evidence';

const C = { claim: undefined as never };
const hand = (x: number, chirality: TrackedHand['chirality'] = 'right'): TrackedHand => ({ chirality, confidence: 0.9, joints: { wrist: [x, 0.8, 0.9], middleMCP: [x, 0.6, 0.9], indexTip: [x - 0.03, 0.4, 0.9] } });

proves({ ...C, id: 'v6873.desk.smoothing_glides_between_analysis_frames', evidence: 'production-behavior', sourceRef: 'deskTracker.HandSmoother' }, () => {
  const s = new HandSmoother();
  s.push([hand(0.2)], 0);
  assert.equal(s.step(0)[0].joints.wrist![0], 0.2, 'a new hand is drawn where it is, at once');
  s.push([hand(0.45)], 66);
  const xs: number[] = [];
  for (let t = 66; t <= 130; t += 16) xs.push(s.step(t).at(0)!.joints.wrist![0]);
  assert.ok(xs.every((x, i) => i === 0 || x > xs[i - 1]), `moves steadily toward the new position: ${xs.join(', ')}`);
  assert.ok(xs.every((x, i) => i === 0 || x - xs[i - 1] < 0.25 * 0.5), 'no single drawn frame jumps the whole way');
  assert.ok(xs.at(-1)! > 0.2 + 0.25 * 0.6 && xs.at(-1)! < 0.45, 'most of the way within one analysis interval (15 a second)');
  for (let t = 146; t < 600; t += 16) s.step(t);
  assert.ok(Math.abs(s.step(600)[0].joints.wrist![0] - 0.45) < 0.001, 'settles on the analysed position');
  // Two hands keep their sides; one leaving fades out, then is gone.
  s.push([hand(0.3, 'left'), hand(0.7, 'right')], 700); s.step(700);
  s.push([hand(0.31, 'left')], 766);
  const fading = s.step(766 + FADE_MS / 2);
  assert.equal(fading.length, 2); assert.ok(fading.some(h => h.alpha < 1 && h.alpha > 0), 'the hand that left fades');
  assert.equal(s.step(766 + FADE_MS + 1).length, 1, 'then it is no longer drawn');
  s.clear(900); assert.equal(s.step(900 + FADE_MS + 1).length, 0, 'paused frames clear the skeleton');
});

proves({ ...C, id: 'v6873.desk.picture_mapping_between_frame_shapes', evidence: 'production-behavior', sourceRef: 'deskTracker.pictureMap' }, () => {
  assert.deepEqual(pictureMap(16 / 9, 16 / 9)(0.25, 0.75), [0.25, 0.75]);
  const wideOnSquare = pictureMap(16 / 9, 4 / 3);
  assert.deepEqual(wideOnSquare(0.5, 0.5), [0.5, 0.5]); assert.equal(wideOnSquare(0.1, 0.3)[0], 0.1);
  assert.ok(Math.abs(wideOnSquare(0.5, 0)[1] - 0.125) < 1e-9, 'a 16:9 analysis covers the middle three quarters of a 4:3 picture');
  const squareOnWide = pictureMap(4 / 3, 16 / 9);
  assert.ok(Math.abs(squareOnWide(0, 0.5)[0] - 0.125) < 1e-9 && squareOnWide(0, 0.5)[1] === 0.5);
});

proves({ ...C, id: 'v6873.desk.adaptive_analysis_rate_in_the_twin', evidence: 'production-behavior', sourceRef: 'scripts/tai-native/analysis-rate.mjs (mirrors AnalysisRate.swift)' }, () => {
  const per = (rows: Array<{ t: number }>, from: number, to: number) => rows.filter(r => r.t >= from && r.t < to).length / ((to - from) / 1000);
  const idle = simulate({ durationMs: 4000 });
  assert.equal(per(idle, 1000, 4000), IDLE_FPS, '5 a second with no hand (30-a-second camera)');
  assert.ok(idle.every(r => r.fps === IDLE_FPS));
  const busy = simulate({ durationMs: 4000, hands: () => 1 });
  assert.equal(per(busy, 1000, 4000), HAND_FPS, 'a steady 15 a second with a hand, not 10');
  // A hand appears at 1 s: the next analysed frame switches up. It leaves at 2 s: the rate holds for DOWN_AFTER_MS.
  const visit = simulate({ durationMs: 5000, hands: t => t >= 1000 && t < 2000 ? 1 : 0 });
  const firstFast = visit.find(r => r.fps === HAND_FPS)!;
  assert.ok(firstFast.t >= 1000 && firstFast.t <= 1000 + 1000 / IDLE_FPS, 'up within one slow interval of the hand appearing');
  assert.ok(Math.abs(per(visit, 1200, 2000) - HAND_FPS) <= 1.25, 'fast while the hand is in view');
  assert.ok(visit.filter(r => r.t >= 2000 && r.t < 2000 + DOWN_AFTER_MS - 70).every(r => r.fps === HAND_FPS), 'a hand out of view for under a second keeps the fast rate');
  assert.ok(Math.abs(per(visit, 3500, 5000) - IDLE_FPS) <= 0.7 && visit.filter(r => r.t >= 3100).every(r => r.fps === IDLE_FPS), 'then back to 5');
  const blink = simulate({ durationMs: 3000, hands: t => t >= 500 && !(t >= 1500 && t < 1900) ? 1 : 0 });
  assert.ok(blink.filter(r => r.t >= 1500 && r.t < 1900).every(r => r.fps === HAND_FPS), 'a short flicker does not halve the rate');
  assert.equal(new AnalysisRate({ maxFps: 10 }).handFps, 10, 'the caller can ask for less');
  // The Swift module declares the same numbers (the simulation test compares behaviour where Swift exists).
  const swift = readFileSync('scripts/tai-native/Senses/AnalysisRate.swift', 'utf8');
  for (const [name, v] of [['ANALYSIS_IDLE_FPS', IDLE_FPS], ['ANALYSIS_HAND_FPS', HAND_FPS], ['ANALYSIS_DOWN_AFTER_MS', DOWN_AFTER_MS], ['ANALYSIS_TOLERANCE', TOLERANCE]] as const)
    assert.equal(Number(new RegExp(`let ${name} = ([0-9.]+)`).exec(swift)?.[1]), v, name);
  assert.match(readFileSync('scripts/tai-native/Senses/HandPoseModule.swift', 'utf8'), /guard rate\.admit\(now\) else \{ return \}/, 'frames are dropped in the capture delegate before analysis');
});

proves({ ...C, id: 'v6873.desk.one_summary_a_second', evidence: 'production-behavior', sourceRef: 'deskTracker.DeskSummary' }, () => {
  const s = new DeskSummary(0);
  const live = { fps: 0, delayMs: 40, analyzeMs: 12, cpuPercent: 20, meanConfidence: 0.9 };
  const pic = { pageVideoLive: true, previewFallback: false, videoFps: 30, reason: null };
  for (let i = 0; i < 15; i++) { s.frame({ hands: [hand(0.5)], rateFps: 15 }); assert.equal(s.tick(i * 66, live, pic), null, 'nothing per frame'); }
  const one = s.tick(1000, live, pic)!;
  assert.equal(one.frames, 15); assert.equal(one.fps, 15); assert.equal(one.analysisRate, 15); assert.equal(one.videoFps, 30);
  assert.equal(one.pageVideoLive, true); assert.equal(one.sensesTracking, true); assert.equal(one.previewFallback, false); assert.equal(one.summary, true);
  assert.ok(Object.values(one).every(v => typeof v === 'number' || typeof v === 'boolean'), 'numbers and yes/no only');
  assert.equal(s.tick(1500, live, pic), null, 'at most one a second');
  const quiet = s.tick(2000, live, { pageVideoLive: false, previewFallback: true, videoFps: 11, reason: 'busy' })!;
  assert.equal(quiet.sensesTracking, false, 'no frames that second: Senses not tracking'); assert.equal(quiet.reasonBusy, true); assert.equal(quiet.previewFallback, true);
});

proves({ ...C, id: 'v6873.desk.camera_matched_by_name_never_guessed', evidence: 'production-behavior', sourceRef: 'deskPicture.matchPageCamera' }, () => {
  const page = [{ deviceId: 'p-1', label: 'FaceTime HD Camera (Built-in)' }, { deviceId: 'p-2', label: 'Logitech BRIO (046d:085e)' }, { deviceId: 'p-3', label: 'OBS Virtual Camera' }];
  assert.equal(normaliseCameraLabel('Logitech BRIO (046d:085e)'), 'logitech brio');
  assert.deepEqual(matchPageCamera('Logitech BRIO', page), { ...page[1], how: 'name' }, "Chrome's USB id suffix is ignored");
  assert.deepEqual(matchPageCamera('FaceTime HD Camera', page), { ...page[0], how: 'name' });
  assert.deepEqual(matchPageCamera('OBS Virtual Camera', page), { ...page[2], how: 'exact' });
  assert.equal(matchPageCamera('Desk View (iPhone)', page), null, 'no match: said plainly, never another camera');
  assert.equal(matchPageCamera('Camera', [{ deviceId: 'a', label: 'USB Camera A' }, { deviceId: 'b', label: 'USB Camera B' }]), null, 'ambiguous: no guess');
  assert.deepEqual(matchPageCamera('Desk View (iPhone)', page, 'p-3'), { ...page[2], how: 'chosen' }, "Ty's own pick wins");
  assert.deepEqual(matchPageCamera('Logitech BRIO', page, 'gone'), { ...page[1], how: 'name' }, 'a pick that is no longer listed falls back to the name');
  assert.equal(matchPageCamera('Logitech BRIO', [{ deviceId: 'p-2', label: '' }]), null, 'no names yet: no match');
});

proves({ ...C, id: 'v6873.desk.fallback_decision', evidence: 'production-behavior', sourceRef: 'deskPicture.pictureFailure / reasonForMediaError' }, () => {
  const ok: VideoHealth = { error: null, trackEnded: false, darkSamples: 0, framesLast2s: 60, liveForMs: 5000, sensesTracking: true };
  assert.equal(pictureFailure(ok), null);
  assert.equal(pictureFailure({ ...ok, error: 'denied' }), 'denied');
  assert.equal(pictureFailure({ ...ok, trackEnded: true }), 'ended');
  assert.equal(pictureFailure({ ...ok, darkSamples: 3 }), 'black');
  assert.equal(pictureFailure({ ...ok, darkSamples: 3, sensesTracking: false }), null, 'a dark picture is not a failure unless Senses has the camera running');
  assert.equal(pictureFailure({ ...ok, framesLast2s: 0 }), 'stalled');
  assert.equal(pictureFailure({ ...ok, framesLast2s: 0, liveForMs: 1000 }), null, 'a slow start is not a stall');
  assert.equal(pictureFailure({ ...ok, framesLast2s: null }), null, 'not measurable: not assumed');
  assert.equal(reasonForMediaError({ name: 'NotAllowedError' }), 'denied'); assert.equal(reasonForMediaError({ name: 'NotReadableError' }), 'busy'); assert.equal(reasonForMediaError({ name: 'NotFoundError' }), 'not-found');
});

await provesAsync({ ...C, id: 'v6873.desk.page_picture_opens_by_name_and_reports_failure', evidence: 'production-behavior', sourceRef: 'deskPicture.PagePicture with a stand-in mediaDevices' }, async () => {
  const nav = globalThis.navigator as Navigator & { mediaDevices?: unknown };
  const before = Object.getOwnPropertyDescriptor(nav, 'mediaDevices');
  const track = new EventTarget() as EventTarget & { stop(): void; stopped?: boolean }; track.stop = () => { track.stopped = true; };
  const asked: unknown[] = [];
  let deny = false;
  Object.defineProperty(nav, 'mediaDevices', { configurable: true, value: {
    enumerateDevices: async () => [{ kind: 'videoinput', deviceId: 'page-brio', label: 'Logitech BRIO (046d:085e)' }, { kind: 'audioinput', deviceId: 'mic', label: 'Mic' }],
    getUserMedia: async (c: unknown) => { asked.push(c); if (deny) throw Object.assign(new Error('no'), { name: 'NotAllowedError' }); return { getVideoTracks: () => [track], getTracks: () => [track] }; },
  } });
  try {
    const failures: string[] = [];
    const p = new PagePicture({ onFailure: r => failures.push(r) });
    assert.equal(await p.open({ id: 'senses-brio', label: 'Logitech BRIO' }, null), true);
    assert.deepEqual((asked[0] as { video: { deviceId: unknown } }).video.deviceId, { exact: 'page-brio' }, 'the matched camera, exactly');
    assert.equal(p.status.pageVideoLive, true);
    track.dispatchEvent(new Event('ended'));
    assert.deepEqual(failures, ['ended'], 'the video ending is noticed at run time'); assert.equal(track.stopped, true); assert.equal(p.status.pageVideoLive, false);
    const q = new PagePicture({ onFailure: () => {} });
    assert.equal(await q.open({ id: 'x', label: 'Desk View (iPhone)' }, null), false); assert.equal(q.status.reason, 'unmatched');
    deny = true;
    const d = new PagePicture({ onFailure: () => {} });
    assert.equal(await d.open({ id: 'senses-brio', label: 'Logitech BRIO' }, null), false); assert.equal(d.status.reason, 'denied');
  } finally { if (before) Object.defineProperty(nav, 'mediaDevices', before); else delete (nav as { mediaDevices?: unknown }).mediaDevices; }
});

await provesAsync({ ...C, id: 'v6873.desk.session_falls_back_to_the_preview_at_run_time', evidence: 'production-behavior', sourceRef: 'deskSession.DeskSession fallBack → startDeskRun preview:true' }, async () => {
  const runs: Array<{ o: DeskRunOptions; stop: () => void }> = [], events: Array<{ event: string; metrics?: Record<string, unknown> }> = [];
  let failNow: ((r: 'stalled') => void) | null = null, previewStarted = 0;
  const startRun = (o: DeskRunOptions): DeskRun => {
    let end!: (v: { ended: 'stopped'; frames: number }) => void;
    const done = new Promise<{ ended: 'stopped'; frames: number }>(r => { end = r; });
    const timer = setInterval(() => o.onFrame({ seq: Date.now(), w: 640, h: 360, sourceWidth: 640, sourceHeight: 360, hands: [hand(0.5)], analyzeMs: 10, captureToSendMs: 20, cpuPercent: 15, sentAt: Date.now() - 2, receivedAt: Date.now(), rateFps: 15, preview: o.preview } as DeskFrame), 30);
    const stop = () => { clearInterval(timer); end({ ended: 'stopped', frames: 1 }); };
    runs.push({ o, stop }); return { stop, done };
  };
  const status = { pageVideoLive: true, previewFallback: false, videoFps: 30 as number | null, reason: null as null | 'stalled' };
  const picture = (onFailure: (r: 'stalled') => void) => {
    failNow = r => { status.pageVideoLive = false; status.reason = r; onFailure(r); };
    return { status, open: async () => true, startPreview: () => { previewStarted++; status.previewFallback = true; }, sample: () => {}, attachVideo: () => {}, source: () => ({ video: null, bitmap: null, aspect: null }), close: () => {} } as unknown as PagePicture;
  };
  const session = new DeskSession({ startRun, picture: picture as never, emit: (async (event: string, _run: string, metrics?: Record<string, unknown>) => { events.push({ event, metrics }); return null; }) as never, readoutMs: 100 });
  await session.start({ id: 'cam', label: 'Desk webcam' });
  await until(() => runs.length === 1 && session.readings().stats !== null, 'first run with frames');
  assert.equal(runs[0].o.preview, false, 'joints only while the page shows its own video');
  await until(() => events.some(e => e.event === 'gesture-sample'), 'a summary while both share the camera');
  failNow!('stalled');
  await until(() => runs.length === 2, 'Senses restarted with the preview');
  assert.equal(runs[1].o.preview, true); assert.equal(previewStarted, 1); assert.equal(session.state().running, true, 'the run carries on');
  assert.equal(session.state().picture.previewFallback, true); assert.equal(session.state().picture.reason, 'stalled');
  await until(() => events.some(e => e.event === 'gesture-sample' && e.metrics?.previewFallback === true), 'the summary says so');
  const summaries = events.filter(e => e.event === 'gesture-sample');
  assert.ok(summaries.some(e => e.metrics?.pageVideoLive === true && e.metrics?.sensesTracking === true), 'before the failure: both had the camera');
  session.stop();
  await until(() => !session.state().running, 'stopped');
  assert.equal(events.filter(e => e.event === 'camera-off').length, 1, 'one camera-off for the whole run');
});

async function launcher(behave: string) {
  const L = await ttsLauncher('all-downloaded', { LOCAI_TAI_NATIVE_FIXTURE_BEHAVE: behave });
  setNativeTransportForTests(L.fetcher);
  return L;
}

await provesAsync({ ...C, id: 'v6873.desk.twin_joints_only_and_preview_route', evidence: ['production-callsite', 'production-behavior'], sourceRef: 'startDeskRun → launcher /tai/native/invoke (handPose twin) and /tai/native/desk-preview' }, async () => {
  const L = await launcher('iphone-continuity');
  try {
    const dir = await (L.services.tai as unknown as { native: { supervisor: { exchangeDir(): Promise<string> } } }).native.supervisor.exchangeDir();
    assert.equal(await nativeDeskPreview(), null, 'no run: no picture');
    const frames: DeskFrame[] = [];
    const plain = startDeskRun({ deviceId: 'fixture-camera-1', onFrame: f => frames.push(f) });
    await until(() => frames.length >= 4, 'joints arrive');
    assert.equal(existsSync(join(dir, 'desk-preview.jpg')), false, 'joints only: Senses writes no picture');
    assert.equal(await nativeDeskPreview(), null);
    assert.ok(frames.every(f => f.frame === undefined && f.preview === false));
    assert.equal(frames.at(-1)!.rateFps, 15, 'a hand in view: 15 a second');
    plain.stop(); await plain.done;
    const shown: DeskFrame[] = [];
    const withPreview = startDeskRun({ deviceId: 'fixture-camera-1', preview: true, onFrame: f => shown.push(f) });
    await until(() => shown.length >= 3 && existsSync(join(dir, 'desk-preview.jpg')), 'the preview file is written');
    const blob = await nativeDeskPreview();
    assert.ok(blob && blob.size > 50, 'raw JPEG bytes, not base64 JSON');
    assert.deepEqual([...new Uint8Array(await blob!.arrayBuffer()).slice(0, 2)], [0xff, 0xd8]);
    assert.equal(shown[0].preview, true);
    withPreview.stop(); await withPreview.done;
    await until(() => !existsSync(join(dir, 'desk-preview.jpg')) && !existsSync(join(dir, 'desk-preview.tmp')), 'deleted when the run ends');
    assert.equal(await nativeDeskPreview(), null, 'and no longer served');
  } finally { setNativeTransportForTests(null); await L.close(); }
});

await provesAsync({ ...C, id: 'v6873.desk.twin_slows_down_with_no_hand', evidence: ['production-callsite', 'production-behavior'], sourceRef: 'handPose twin behave hand-absent → AnalysisRate idle' }, async () => {
  const L = await launcher('hand-absent');
  try {
    const frames: DeskFrame[] = [];
    const run = startDeskRun({ deviceId: 'fixture-camera-1', onFrame: f => frames.push(f) });
    await until(() => frames.length >= 6, 'frames arrive');
    run.stop(); await run.done;
    assert.ok(frames.every(f => f.hands.length === 0 && f.rateFps === 5), 'no hand: 5 a second');
    const span = (frames.at(-1)!.receivedAt - frames[1].receivedAt) / (frames.length - 2);
    assert.ok(span > 150 && span < 260, `about 200 ms apart (${Math.round(span)})`);
    const direct = await nativeInvoke<{ stopped: string }>('senses', 'handPose', 'track', { deviceId: 'fixture-camera-1', purpose: 'desk-lab' }).catch(e => e);
    assert.equal((direct as { code?: string }).code, 'consent', 'still no run without the per-use grant');
  } finally { setNativeTransportForTests(null); await L.close(); }
});

finishEvidenceSuite();
