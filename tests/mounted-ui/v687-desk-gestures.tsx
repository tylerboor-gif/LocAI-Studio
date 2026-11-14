import '../support/setup';
import { strict as assert } from 'node:assert';
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { DeskLab } from '../../src/components/DeskLab';
import { DeskGestureTracker, type DeskGestureAction } from '../../src/utils/tai/senses/deskGestures';
import { gestures, JOINT_NAMES, setDeskLabCamera, type DeskFrame, type TrackedHand } from '../../src/utils/tai/senses/deskLab';
import { __setCameraListerForTests, refreshCameraList } from '../../src/utils/tai/senses/cameraList';
import { setNativeTransportForTests } from '../../src/utils/tai/nativeClient';
import { proves, provesAsync, finishEvidenceSuite } from '../support/evidence';

type Shape = 'open' | 'cup' | 'square' | 'pointer' | 'middle' | 'fist' | 'two-fingers';
function hand(shape: Shape, x = 0.5, chirality: TrackedHand['chirality'] = 'right'): TrackedHand {
  const joints: TrackedHand['joints'] = { wrist: [x, 0.8, 0.95] };
  for (const [i, f] of (['index', 'middle', 'ring', 'little'] as const).entries()) {
    const px = x - 0.045 + i * 0.03;
    const up = shape === 'open' || shape === 'cup' || shape === 'two-fingers' && i < 2 || (shape === 'pointer' || shape === 'square') && i === 0 || shape === 'middle' && i === 1;
    joints[`${f}MCP`] = [px, 0.65, 0.95]; joints[`${f}PIP`] = [px, up ? 0.56 : 0.64, 0.95];
    joints[`${f}DIP`] = [px, up ? 0.49 : 0.69, 0.95]; joints[`${f}Tip`] = [px, up ? (shape === 'cup' ? 0.57 : 0.43) : 0.72, 0.95];
  }
  joints.thumbCMC = [x - 0.05, 0.75, 0.95]; joints.thumbMP = [x - 0.09, 0.7, 0.95];
  joints.thumbIP = [x - 0.12, 0.66, 0.95]; joints.thumbTip = [x - 0.15, 0.62, 0.95];
  if (shape === 'middle') joints.thumbTip = [...joints.indexTip!]; // natural thumb resting on the folded pointer
  if (shape === 'square') { joints.thumbMP = [x - 0.05, 0.72, 0.95]; joints.thumbIP = [x - 0.11, 0.72, 0.95]; joints.thumbTip = [x - 0.17, 0.72, 0.95]; }
  return { chirality, confidence: 0.95, joints };
}
const frame = (at: number, hands: TrackedHand[], seq = at): DeskFrame => ({ seq, hands, frame: '', w: 640, h: 480, sourceWidth: 640, sourceHeight: 480, analyzeMs: 10, captureToSendMs: 20, cpuPercent: 15, sentAt: at - 5, receivedAt: at });
const options = { armed: true, mirror: false, sensitivity: 0.5 };
function run(rows: Array<[number, TrackedHand[]]>, overrides = {}) {
  const tracker = new DeskGestureTracker(), actions: DeskGestureAction[] = [];
  for (const [at, hands] of rows) { const r = tracker.update(frame(at, hands), { ...options, ...overrides }, at); if (r.action) actions.push(r.action); }
  return actions;
}
function swipe(direction: number, shape: Shape = 'open'): Array<[number, TrackedHand[]]> {
  return Array.from({ length: 9 }, (_, i) => [1000 + i * 100, [hand(shape, 0.5 + direction * Math.max(0, i - 3) * 0.055)]]);
}

proves({ id: 'v687.gestures.finger_identity_and_confidence', claim: undefined as never, evidence: 'production-behavior', sourceRef: 'gestures → named index/middle joints, per-finger confidence and curl geometry' }, () => {
  for (const chirality of ['left', 'right', 'unknown'] as const) for (const sensitivity of [0, 0.5, 1]) {
    assert.equal(gestures(hand('middle', 0.5, chirality), sensitivity)['middle-finger'], true);
    assert.equal(gestures(hand('middle', 0.5, chirality), sensitivity).point, false);
    assert.equal(gestures(hand('middle', 0.5, chirality), sensitivity).pinch, false, 'folded thumb/index contact is not a pinch');
    assert.equal(gestures(hand('pointer', 0.5, chirality), sensitivity).point, true);
    assert.equal(gestures(hand('pointer', 0.5, chirality), sensitivity)['middle-finger'], false);
    assert.equal(gestures(hand('two-fingers', 0.5, chirality), sensitivity)['middle-finger'], false);
  }
  const thumbOpen = hand('middle'); thumbOpen.joints.thumbTip = [0.35, 0.62, 0.95];
  assert.equal(gestures(thumbOpen)['middle-finger'], true, 'middle finger also works with thumb away from pointer');
  const pinchWithMiddle = hand('middle');
  pinchWithMiddle.joints.indexTip = [0.455, 0.58, 0.95]; pinchWithMiddle.joints.thumbTip = [0.455, 0.58, 0.95];
  assert.equal(gestures(pinchWithMiddle, 1)['middle-finger'], false, 'a forward curled pointer/pinch is not a fully folded pointer, even at Loose');
  assert.equal(gestures(pinchWithMiddle, 1).pinch, true);
  for (const name of ['wrist', 'middleMCP', 'indexMCP', 'indexPIP', 'indexTip', 'middlePIP', 'middleTip', 'ringMCP', 'ringPIP', 'ringTip', 'littleMCP', 'littlePIP', 'littleTip'] as const) {
    const missing = hand('middle'); delete missing.joints[name];
    assert.equal(gestures(missing)['middle-finger'], false, `Stop needs ${name}`);
    const uncertain = hand('middle'); uncertain.joints[name]![2] = 0.1;
    assert.equal(gestures(uncertain)['middle-finger'], false, `Stop refuses uncertain ${name}`);
  }
  const occludedThumb = hand('middle');
  for (const name of JOINT_NAMES.filter(n => n.startsWith('thumb') || n.endsWith('DIP'))) delete occludedThumb.joints[name];
  assert.equal(gestures(occludedThumb)['middle-finger'], true, 'folded thumb / DIP occlusion must not reject an otherwise proven middle finger');
  for (const name of ['indexTip', 'middleTip'] as const) { const ambiguous = hand('middle'); ambiguous.joints[name]![2] = 0.4; assert.equal(gestures(ambiguous)['middle-finger'], false); }
  for (const bad of [NaN, Infinity, -1, 2]) {
    const invalid = hand('middle'); invalid.joints.middleTip![0] = bad;
    assert.equal(gestures(invalid)['middle-finger'], false);
  }
});

proves({ id: 'v687.gestures.swipes_follow_display_and_require_deliberate_motion', claim: undefined as never, evidence: 'production-behavior', sourceRef: 'DeskGestureTracker swipe state machine' }, () => {
  assert.deepEqual(run(swipe(1)), ['swipe-right']); assert.deepEqual(run(swipe(-1)), ['swipe-left']);
  assert.deepEqual(run(swipe(1), { mirror: true }), ['swipe-left']);
  assert.deepEqual(run(swipe(-1), { mirror: true }), ['swipe-right']);
  assert.deepEqual(run(swipe(1), { armed: false }), []);
  assert.deepEqual(run(swipe(0)), []);
  assert.deepEqual(run(swipe(1, 'pointer')), []);
  assert.deepEqual(run(swipe(1, 'fist')), []);
  const noHold: Array<[number, TrackedHand[]]> = Array.from({ length: 9 }, (_, i) => [1000 + i * 100, [hand('open', 0.3 + i * 0.05)]]);
  assert.deepEqual(run(noHold), ['swipe-right'], 'an armed natural open-hand swipe needs no artificial stationary prelude');
  const diagonal = swipe(1).map(([at, hands], i): [number, TrackedHand[]] => {
    for (const p of Object.values(hands[0].joints)) p[1] += Math.max(0, i - 3) * 0.04;
    return [at, hands];
  });
  assert.deepEqual(run(diagonal), []);
});

proves({ id: 'v687.gestures.two_hand_square_and_sphere_expansion', claim: undefined as never, evidence: 'production-behavior', sourceRef: 'DeskGestureTracker paired outward movement' }, () => {
  for (const shape of ['open', 'cup', 'square'] as const) {
    const rows: Array<[number, TrackedHand[]]> = Array.from({ length: 8 }, (_, i) => [1000 + i * 100, [hand(shape, 0.37 - i * 0.02, 'left'), hand(shape, 0.63 + i * 0.02)]]);
    assert.deepEqual(run(rows), ['expand'], shape);
    assert.deepEqual(run(rows, { mirror: true }), ['expand']);
    const sameDirection: Array<[number, TrackedHand[]]> = rows.map(([at], i) => [at, [hand(shape, 0.30 + i * 0.025, 'left'), hand(shape, 0.60 + i * 0.025)]]);
    assert.deepEqual(run(sameDirection), [], 'two hands reaching together');
  }
  assert.deepEqual(run(swipe(1).map(([at, hs]) => [at, [hs[0], hand('pointer', 0.7, 'left')]])), []);
});

proves({ id: 'v687.gestures.stop_dwell_release_replay_and_loss', claim: undefined as never, evidence: 'production-behavior', sourceRef: 'DeskGestureTracker freshness, confidence, release and cooldown' }, () => {
  const held = (shape: Shape, start = 1000, n = 16): Array<[number, TrackedHand[]]> => Array.from({ length: n }, (_, i) => [start + i * 100, [hand(shape)]]);
  assert.deepEqual(run(held('middle')), ['stop-camera'], 'one event for a held middle finger');
  assert.deepEqual(run(held('middle', 1000, 6)), [], 'short flash');
  assert.deepEqual(run([...swipe(1), ...held('middle', 1900, 9)]), ['swipe-right', 'stop-camera'], 'deliberate Stop has priority over a prior swipe cooldown');
  assert.deepEqual(run(held('pointer')), []); assert.deepEqual(run(held('two-fingers')), []);
  const curled = held('middle').map(([at, hands]): [number, TrackedHand[]] => {
    hands[0].joints.indexTip = [0.455, 0.58, 0.95]; hands[0].joints.thumbTip = [0.455, 0.58, 0.95]; return [at, hands];
  });
  assert.deepEqual(run(curled, { sensitivity: 1 }), [], 'pinch plus raised middle cannot stop a camera');
  assert.deepEqual(run([...held('middle'), ...held('fist', 2600, 5), ...held('middle', 3100)]), ['stop-camera', 'stop-camera']);
  const interrupted = held('middle', 1000, 12); interrupted[5][1][0].joints.indexTip![2] = 0.1;
  assert.deepEqual(run(interrupted), [], 'confidence loss resets dwell');
  const tracker = new DeskGestureTracker();
  for (let i = 0; i < 20; i++) assert.equal(tracker.update(frame(1000, [hand('middle')]), options, 1000 + i * 100).action, null, 'replayed frame cannot accumulate hold');
  const delayed = new DeskGestureTracker();
  for (let i = 0; i < 12; i++) assert.equal(delayed.update(frame(1000 + i * 100, [hand('middle')]), options, 1700 + i * 100).action, null);
  const missing = [...held('middle', 1000, 5), [1500, []] as [number, TrackedHand[]], ...held('middle', 1600, 6)];
  assert.deepEqual(run(missing), [], 'camera/hand loss resets dwell');
});

proves({ id: 'v687.gestures.realistic_cadence_and_partial_landmarks', claim: undefined as never, evidence: 'production-behavior', sourceRef: 'DeskGestureTracker irregular frames and per-gesture confidence' }, () => {
  for (const interval of [120, 200, 300, 500]) {
    const rows: Array<[number, TrackedHand[]]> = Array.from({ length: 5 }, (_, i) => {
      const h = hand('open', 0.3 + i * (interval === 500 ? 0.07 : 0.055)); h.confidence = 0.6;
      for (const n of JOINT_NAMES) if (h.joints[n]) h.joints[n]![2] = 0.58;
      delete h.joints.thumbCMC; delete h.joints.thumbMP; h.joints.littleTip![2] = 0.2;
      return [1000 + i * interval, [h]];
    });
    assert.deepEqual(run(rows), ['swipe-right'], `natural swipe at ${interval} ms cadence`);
  }
  const held: Array<[number, TrackedHand[]]> = Array.from({ length: 5 }, (_, i) => {
    const h = hand('middle'); delete h.joints.thumbCMC; h.confidence = 0.6;
    return [1000 + i * 300, [h]];
  });
  assert.deepEqual(run(held), ['stop-camera'], 'three-fps camera can complete the deliberate middle-finger hold');
  assert.deepEqual(run(held, { armed: false }), [], 'tracking-only still dispatches nothing');
});

await provesAsync({ id: 'v687.gestures.mounted_actions_stop_and_new_run_explicitly_armed', claim: undefined as never, evidence: ['production-mount', 'production-callsite', 'production-behavior'], sourceRef: 'DeskLab → production startDeskRun/native transport with synthetic streamed landmarks' }, async () => {
  const host = document.createElement('div'); document.body.append(host); const root = createRoot(host);
  let stream: ReadableStreamDefaultController<Uint8Array> | null = null, aborted = false, seq = 0;
  const encoder = new TextEncoder(); let clock = Date.now(); const realNow = Date.now;
  const click = async (selector: string) => { await act(async () => { (document.querySelector(selector) as HTMLElement).click(); await new Promise(r => setTimeout(r, 0)); }); };
  __setCameraListerForTests(async () => [{ id: 'gesture-fixture', label: 'Synthetic camera', kind: 'built-in' }]);
  setDeskLabCamera({ id: 'gesture-fixture', label: 'Synthetic camera' });
  setNativeTransportForTests((async (url, init) => {
    if (String(url).endsWith('/consent/grant')) return Response.json({ consentRef: 'fixture-per-use' });
    assert.ok(String(url).endsWith('/invoke'));
    // v6.8.7.3 D7: Expand first asks LocAI Senses for the object framed between the hands. There is none, so Expand does
    // what it always did.
    if (JSON.parse(String(init?.body ?? '{}')).module === 'objectLift') return new Response(JSON.stringify({ t: 'result', result: { found: false, reason: 'no-hand', hands: 2, stillWidth: 640, stillHeight: 480, stillMs: 5, totalMs: 9, warm: false, camera: 'built-in' }, receipt: {} }) + '\n');
    return new Response(new ReadableStream<Uint8Array>({ start(c) {
      stream = c; aborted = false;
      init?.signal?.addEventListener('abort', () => { aborted = true; c.enqueue(encoder.encode(JSON.stringify({ t: 'result', result: { stopped: 'stopped' } }) + '\n')); c.close(); }, { once: true });
    } }));
  }) as typeof fetch);
  const send = async (shape: Shape, x = 0.5, second?: TrackedHand) => {
    clock += 100; Date.now = () => clock;
    await act(async () => { stream!.enqueue(encoder.encode(JSON.stringify({ t: 'stream', chunk: frame(clock, [hand(shape, x), ...(second ? [second] : [])], ++seq) }) + '\n')); await new Promise(r => setTimeout(r, 0)); });
  };
  try {
    await refreshCameraList(); await act(async () => root.render(<DeskLab />));
    await click('[data-desk-start]'); assert.equal(host.querySelector('[aria-label="Gesture actions"]')!.getAttribute('aria-checked'), 'true', 'Start visibly arms the local controls');
    // Mirrored by default: raw decreasing x is right on the displayed image.
    for (let i = 0; i < 9; i++) await send('open', 0.5 - Math.max(0, i - 3) * 0.055);
    assert.equal(host.querySelector('[data-desk-step="swipe-right"]')?.getAttribute('data-desk-step-state'), 'complete', 'the right swipe is accepted at once');
    for (let i = 0; i < 14; i++) await send('fist');
    for (let i = 0; i < 9; i++) await send('open', 0.5 + Math.max(0, i - 3) * 0.055);
    assert.equal(host.querySelector('[data-desk-step="swipe-left"]')!.getAttribute('data-desk-step-state'), 'complete', 'the left swipe is accepted as its own gesture');
    for (let i = 0; i < 14; i++) await send('fist');
    for (let i = 0; i < 8; i++) await send('cup', 0.37 - i * 0.02, hand('cup', 0.63 + i * 0.02, 'left'));
    await act(async () => { await new Promise(r => setTimeout(r, 30)); });
    assert.ok(document.querySelector('[data-desk-expanded]'), 'expand opens the doubled view');
    assert.match(host.querySelector('[data-replica-line]')?.textContent ?? '', /I couldn’t pick out one object between your hands/, 'and says no object was framed to lift');
    assert.equal(host.querySelectorAll('[data-gesture]').length, 8, 'every pose and action has a test card');
    for (let i = 0; i < 10; i++) await send('cup', 0.23 + i * 0.015, hand('cup', 0.77 - i * 0.015, 'left'));
    assert.equal(document.querySelector('[data-desk-expanded]'), null, 'slow inward movement closes only the expanded preview');
    assert.equal(aborted, false, 'Collapse leaves camera running');
    for (let i = 0; i < 14; i++) await send('fist');
    for (let i = 0; i < 10; i++) await send('pointer');
    assert.equal(aborted, false, 'pointer never stops camera');
    for (let i = 0; i < 8; i++) await send('middle');
    assert.equal(aborted, true, 'middle finger calls the real run abort');
    assert.equal(host.querySelector('[data-desk-guide-complete]')!.getAttribute('data-desk-guide-complete'), 'true');
    assert.equal(host.querySelector('[data-desk-accepted]')!.textContent, '5', 'each gesture dispatches once and completes its step');
    assert.match(host.querySelector('[data-desk-camera-state]')!.textContent!, /Stopped by your middle finger/);
    assert.equal(host.querySelector('[data-desk-camera-state]')!.getAttribute('data-desk-camera-state'), 'off');
    await click('[data-desk-start]');
    assert.equal(host.querySelector('[aria-label="Gesture actions"]')!.getAttribute('aria-checked'), 'true', 'a new explicit Start arms a fresh run');
    await click('[data-desk-stop]');
  } finally { Date.now = realNow; await act(async () => root.unmount()); host.remove(); setNativeTransportForTests(null); setDeskLabCamera(null); __setCameraListerForTests(null); }
});
proves({ id: 'v687.gestures.curl_geometry_and_natural_motion_negatives', claim: undefined as never, evidence: 'production-behavior', sourceRef: 'middle-finger curl geometry and swipe trajectory guards' }, () => {
  const curled = hand('middle');
  curled.joints.indexPIP = [0.455, 0.58, 0.95]; curled.joints.indexTip = [0.455, 0.61, 0.95];
  for (const angle of [0, Math.PI / 3, -Math.PI / 3, Math.PI]) {
    const rotated = structuredClone(curled);
    for (const p of Object.values(rotated.joints)) { const x = p[0] - 0.5, y = p[1] - 0.8; p[0] = 0.5 + 0.8 * (x * Math.cos(angle) - y * Math.sin(angle)); p[1] = 0.5 + 0.8 * (x * Math.sin(angle) + y * Math.cos(angle)); }
    assert.equal(gestures(rotated)['middle-finger'], true, 'a curled pointer tip above its knuckle is still folded');
  }
  const slowReach: Array<[number, TrackedHand[]]> = Array.from({length:12},(_,i)=>[1000+i*200,[hand('open',0.3+i*0.014)]]);
  assert.deepEqual(run(slowReach), [], 'slow ordinary reaching is not a swipe');
  const approaching = swipe(1).map(([at, hs], i): [number, TrackedHand[]] => { for (const p of Object.values(hs[0].joints)) { p[0] = hs[0].joints.wrist![0] + (p[0] - hs[0].joints.wrist![0]) * (1 + i * 0.05); p[1] = 0.8 + (p[1] - 0.8) * (1 + i * 0.05); } return [at,hs]; });
  assert.deepEqual(run(approaching), [], 'an open hand reaching toward the camera does not swipe');
});
proves({ id: 'v687.gestures.collapse_requires_expanded_view_and_slow_paired_motion', claim: undefined as never, evidence: 'production-behavior', sourceRef: 'DeskGestureTracker inward motion with expanded target' }, () => {
  const rows: Array<[number, TrackedHand[]]> = Array.from({length:10},(_,i)=>[1000+i*150,[hand('cup',0.25+i*0.015,'left'),hand('cup',0.75-i*0.015)]]);
  assert.deepEqual(run(rows), [], 'no collapse action while the preview is already closed');
  assert.deepEqual(run(rows,{expanded:true}), ['collapse']);
  assert.deepEqual(run(rows,{expanded:true,mirror:true}), ['collapse']);
  assert.deepEqual(run(rows.map(([at, hs],i)=>[1000+i*40,hs]),{expanded:true}), [], 'a fast clap is not a deliberate Collapse');
  const translation: Array<[number, TrackedHand[]]> = rows.map(([at],i)=>[at,[hand('cup',0.25+i*0.015,'left'),hand('cup',0.75+i*0.015)]]);
  assert.deepEqual(run(translation,{expanded:true}), [], 'moving both hands together does not collapse');
});
finishEvidenceSuite();
