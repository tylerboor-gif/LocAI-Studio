// v6.8.6.6 (owner addition) — "TAI, look at my desk" / "What's on my desk?". A desk look is a camera look of the owner's
// desk with its own visual state: Desk View first, else the owner's chosen desk camera, never a silent substitute. The
// look state, TAI's vision kind, the Qwen instruction and the image receipt all say "desk". Production look path with a
// scripted native seam; no camera, MLX or Mac claim.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { createQwenResponder } from '../../src/utils/tai/qwenResponder';
import type { TaiResponderContext } from '../../src/utils/tai/responder';
import type { TaiLocalGenerationReceipt } from '../../src/utils/tai/sessionProtocol';
import { deskLookRequest, lookInstruction, lookQuestionFor, lookRequest, lookState, lookVision, resetLookForTests, subscribeLook, type LookState } from '../../src/utils/tai/senses/look';
import { __resetDirectLookForTests, setLookPreferredTarget, lookConsentRequest, answerLookConsent, type DirectLookDeps } from '../../src/utils/tai/senses/lookDirect';
import { horizon, horizonFrame, __resetHorizonForTests } from '../../src/components/tai/horizon/horizonBus';
import { provesAsync, proves, finishEvidenceSuite } from '../support/evidence';

const still = readFileSync('scripts/tai-native/fixture-look/camera.jpg'), sha = createHash('sha256').update(still).digest('hex');
const identity = { id: 'mlx-community/Qwen3.5-4B-MLX-4bit', runtime: 'mlx-vlm', runtimeVersion: '0.7.8', contextTokens: 16384, fixture: false, configSha256: 'a'.repeat(64) };
const systems: string[] = [];
const scripted = (async (input: RequestInfo | URL, init?: RequestInit) => {
  const url = String(input), body = init?.body ? JSON.parse(String(init.body)) : undefined;
  if (url.endsWith('/status')) return Response.json({ state: 'ready', configured: { pythonExists: true, modelExists: true }, health: { identity } });
  if (url.endsWith('/generate')) {
    systems.push(String(body.messages?.at(-1)?.content ?? ''));   // v6.8.7.4 D2: the look instruction is in the turn note (final user message)
    return new Response([{ type: 'started', identity }, { type: 'text', text: body.image ? 'A notebook and a mug.' : 'Hi.' }, { type: 'metrics', outputTokens: 2, ...(body.image ? { imageDiscarded: true } : {}) }, { type: 'completed', metrics: {} }].map(p => JSON.stringify({ ...p, requestId: body.requestId })).join('\n'), { headers: { 'Content-Type': 'application/x-ndjson' } });
  }
  return Response.json({ ok: true });
}) as typeof fetch;

const BUILT_IN = { id: 'cam-1', label: 'FaceTime HD Camera', kind: 'built-in' }, USB = { id: 'usb-1', label: 'Logitech C960', kind: 'external' }, DESK = { id: 'desk-1', label: 'Desk View (iPhone)', kind: 'desk-view' };
let cams: Array<{ id: string; label: string; kind: string }> = [], n = 0;
const captures: Array<{ source: string; deviceId?: string }> = [];
const deps: DirectLookDeps = {
  cameras: async () => cams, displays: async () => [{ id: 'display-1', label: 'Display 1' }], namedWindows: async () => [], ready: async () => ({ passed: true }),
  capture: async o => {
    captures.push({ source: o.source, deviceId: o.deviceId });
    return { imageRef: `img-${String(++n).padStart(18, '0')}`, expiresAt: Date.now() + 120_000, sha256: sha, preview: `data:image/jpeg;base64,${still.toString('base64')}`, source: o.source, width: 320, height: 240, bytes: still.length, captureMs: 1, cameraStopped: true, meanLuminance: 100, luminanceSpread: 40, kept: false, fixture: true };
  },
  bind: async () => ({ ok: true, confirmed: true }),
};
const fresh = async (c: typeof cams) => {
  resetLookForTests(); __resetDirectLookForTests(); setLookPreferredTarget('desk', null); captures.length = 0; systems.length = 0; cams = c;
  const q = createQwenResponder({ fetchImpl: scripted, pollMs: 1, lookDeps: deps }); await q.prepare!(new AbortController().signal); return q;
};

proves({ claim: ['v6866.desk_look'], id: 'v6866.desk.phrases', evidence: 'production-behavior', sourceRef: 'look.ts deskLookRequest / lookRequest / lookQuestionFor' }, () => {
  for (const t of ['TAI look at my desk', 'TAI, look at my desk', "What's on my desk?", 'what is on my desk', 'hey TAI, what’s on the desk', 'can you look at my desk and find my keys', 'check my desk']) {
    assert.equal(lookRequest(t.replace('’', "'")), 'camera', t); assert.equal(deskLookRequest(t.replace('’', "'")), true, t);
  }
  for (const t of ["what's on my desktop", 'look at my screen', 'my phone is on the desk', 'I bought a new desk']) assert.equal(deskLookRequest(t), false, t);
  assert.equal(deskLookRequest('TAI, look at the desk view'), true, 'Desk View shows the desk');
  assert.equal(lookRequest("what's on my desktop"), 'screen', 'the desktop is the screen, not the desk');
  assert.equal(lookQuestionFor('TAI look at my desk', 'camera'), "Describe what's on my desk.");
  assert.equal(lookQuestionFor("What's on my desk?", 'camera'), "Describe what's on my desk.");
  assert.equal(lookQuestionFor('look at my desk, which pen is blue?', 'camera'), 'look at my desk, which pen is blue?', 'a real question keeps the owner\'s words');
});

await provesAsync({ claim: ['v6866.desk_look'], id: 'v6866.desk.desk_view_first_distinct_state_and_instruction', evidence: ['production-behavior'], sourceRef: 'qwenResponder → directLook(desk) → requestLook(subject desk) → lookVision → lookInstruction' }, async () => {
  const q = await fresh([BUILT_IN, USB, DESK]);
  const kinds: string[] = [];
  const unsub = subscribeLook((s: LookState) => { const v = lookVision(s); if (v.kind && kinds.at(-1) !== `${v.kind}:${v.stage}`) kinds.push(`${v.kind}:${v.stage}`); });
  let receipt: TaiLocalGenerationReceipt | undefined;
  const ctx: TaiResponderContext = { turnIndex: 1, origin: 'active-speech', sessionId: 's', onReceipt: r => { receipt = r; } };
  assert.equal(await q.respond('TAI look at my desk', ctx), 'A notebook and a mug.');
  unsub();
  assert.deepEqual(captures, [{ source: 'camera', deviceId: 'desk-1' }], 'Desk View, not the built-in camera');
  assert.ok(kinds.length > 2 && kinds.every(k => k.startsWith('desk:')), `every visual stage is the desk kind: ${kinds.join(', ')}`);
  for (const stage of ['requested', 'capturing', 'sending', 'done']) assert.ok(kinds.includes(`desk:${stage}`), `desk stage ${stage}`);
  assert.equal(lookState().subject, 'desk');
  assert.match(systems.at(-1)!, /one still of the owner's desk from "Desk View \(iPhone\)"/); assert.match(systems.at(-1)!, /For a desk:/);
  assert.equal(receipt?.image?.subject, 'desk'); assert.equal(receipt?.image?.source, 'camera'); assert.equal(receipt?.image?.consent, 'camera-look');
  // An ordinary camera look is unchanged: camera kind, camera instruction, no subject.
  const kinds2: string[] = [];
  const q2 = await fresh([BUILT_IN]);
  const unsub2 = subscribeLook((s: LookState) => { const v = lookVision(s); if (v.kind) kinds2.push(v.kind); });
  await q2.respond('TAI, what am I holding?', { turnIndex: 2, origin: 'typed', sessionId: 's' }); unsub2();
  assert.ok(kinds2.length && kinds2.every(k => k === 'camera')); assert.equal(lookState().subject, null); assert.doesNotMatch(systems.at(-1)!, /For a desk:/);
});

await provesAsync({ claim: ['v6866.desk_look'], id: 'v6866.desk.desk_camera_fallback_never_silent', evidence: ['production-behavior'], sourceRef: 'lookDirect.directLook desk branch + lookPreferredTarget(desk)' }, async () => {
  // No Desk View, no desk camera chosen: TAI says so and captures nothing (never the webcam behind the owner's back).
  let q = await fresh([BUILT_IN, USB]);
  assert.match(await q.respond("What's on my desk?", { turnIndex: 1, origin: 'typed', sessionId: 's' }), /Desk View isn't offered right now.*choose a desk camera/);
  assert.deepEqual(captures, []); assert.equal(lookVision(lookState()).kind, 'desk'); assert.equal(lookState().phase, 'refused');
  // The owner chose the USB webcam as the desk camera: it is used, still as a desk look.
  q = await fresh([BUILT_IN, USB]); setLookPreferredTarget('desk', { id: USB.id, label: USB.label });
  assert.equal(await q.respond("What's on my desk?", { turnIndex: 2, origin: 'typed', sessionId: 's' }), 'A notebook and a mug.');
  assert.deepEqual(captures, [{ source: 'camera', deviceId: 'usb-1' }]); assert.match(systems.at(-1)!, /owner's desk from "Logitech C960"/);
  // Desk View, when offered, still wins over the chosen desk camera.
  q = await fresh([USB, DESK]); setLookPreferredTarget('desk', { id: USB.id, label: USB.label });
  await q.respond('look at my desk', { turnIndex: 3, origin: 'typed', sessionId: 's' });
  assert.deepEqual(captures, [{ source: 'camera', deviceId: 'desk-1' }]);
  // The chosen desk camera is disconnected and Desk View is not offered: TAI says so; nothing captured, nothing switched.
  q = await fresh([BUILT_IN]); setLookPreferredTarget('desk', { id: USB.id, label: USB.label });
  assert.match(await q.respond('look at my desk', { turnIndex: 4, origin: 'typed', sessionId: 's' }), /Logitech C960, isn't connected, so I didn't switch/);
  assert.deepEqual(captures, []);
  setLookPreferredTarget('desk', null);
});

await provesAsync({ claim: ['v6866.desk_look'], id: 'v6866.desk.ambient_confirmation_names_the_desk', evidence: ['production-behavior'], sourceRef: 'lookDirect.confirmAmbientLook(desk)' }, async () => {
  const q = await fresh([DESK]);
  const reply = q.respond("what's on my desk", { turnIndex: 1, origin: 'ambient-wake', sessionId: 's' });
  for (let i = 0; i < 50 && !lookConsentRequest(); i++) await new Promise(r => setTimeout(r, 2));
  const req = lookConsentRequest(); assert.ok(req); assert.equal(req!.desk, true); assert.equal(req!.source, 'camera');
  answerLookConsent(req!.id, false);
  assert.match(await reply, /I didn't look at your desk\. Nothing was captured\./); assert.deepEqual(captures, []);
});

proves({ claim: ['v6866.desk_look'], id: 'v6866.desk.horizon_draws_a_distinct_desk_state', evidence: 'production-behavior', sourceRef: 'horizonBus.horizonFrame desk kind → scan + sight.w = 3' }, () => {
  Object.assign(globalThis, { innerWidth: 800, innerHeight: 600 });
  const frameFor = (kind: 'screen' | 'desk') => {
    __resetHorizonForTests();
    const detach = horizon.attach({ anchor: () => ({ x: 400, y: 300, radius: 100 }), stage: () => ({ x: 0, y: 0, w: 800, h: 600 }) });
    horizon.publish({ mode: 'full', state: 'processing', visionKind: kind, visionStage: 'examining' });
    let f = horizonFrame(0);
    for (let i = 1; i < 180; i++) f = horizonFrame(i * 16);
    detach(); return f.u;
  };
  const screen = frameFor('screen'), desk = frameFor('desk');
  assert.equal(screen.sight[3], 2); assert.equal(desk.sight[3], 3, 'the shader is told this is the desk');
  assert.ok(desk.scan[0] > 0.5 && desk.scan[2] > 0, 'the desk frame and its scanner bar are drawn while Qwen examines');
  assert.equal(desk.aperture[0], 0, 'a desk look is not drawn as the camera lens');
});

finishEvidenceSuite();
