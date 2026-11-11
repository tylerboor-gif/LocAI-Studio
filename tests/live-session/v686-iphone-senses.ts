// v6.8.6 Gate F — iPhone-assisted senses. Desk View as a camera, the iPhone Mirroring window as a named, look-only screen
// target, "look at my phone" asking between the iPhone camera and iPhone Mirroring through the existing clarifying
// flow, plain unavailable states and a Continuity conflict reported once without retrying. Production look path with a
// scripted native seam, plus the fixture LocAI Senses lists; no camera, screen, MLX or Mac claim.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { createServer } from 'node:http';
import { createTaiServices } from '../../scripts/locai-tai-services.mjs';
import { createQwenResponder } from '../../src/utils/tai/qwenResponder';
import type { TaiResponderContext } from '../../src/utils/tai/responder';
import { resetLookForTests, lookRequest, iphoneLookHint, lookCameras } from '../../src/utils/tai/senses/look';
import { __resetDirectLookForTests, parseLookTarget, type DirectLookDeps } from '../../src/utils/tai/senses/lookDirect';
import { screenTargets } from '../../src/utils/tai/senses/vision';
import { NativeCallError, setNativeTransportForTests } from '../../src/utils/tai/nativeClient';
import { runScreenGeometrySim } from '../../scripts/tai-native/screen-geometry-sim.mjs';
import { provesAsync, proves, provesRan, finishEvidenceSuite } from '../support/evidence';

const still = readFileSync('scripts/tai-native/fixture-look/camera.jpg'), sha = createHash('sha256').update(still).digest('hex');
const identity = { id: 'mlx-community/Qwen3.5-4B-MLX-4bit', runtime: 'mlx-vlm', runtimeVersion: '0.7.8', contextTokens: 16384, fixture: false, configSha256: 'a'.repeat(64) };
const scripted = (async (input: RequestInfo | URL, init?: RequestInit) => {
  const url = String(input), body = init?.body ? JSON.parse(String(init.body)) : undefined;
  if (url.endsWith('/status')) return Response.json({ state: 'ready', configured: { pythonExists: true, modelExists: true }, health: { identity } });
  if (url.endsWith('/generate')) return new Response([{ type: 'started', identity }, { type: 'text', text: body.image ? 'I see it.' : 'Hi.' }, { type: 'metrics', outputTokens: 2, ...(body.image ? { imageDiscarded: true } : {}) }, { type: 'completed', metrics: {} }].map(p => JSON.stringify({ ...p, requestId: body.requestId })).join('\n'), { headers: { 'Content-Type': 'application/x-ndjson' } });
  return Response.json({ ok: true });
}) as typeof fetch;
const PHONE_CAM = { id: 'cc-1', label: 'Ty’s iPhone Camera', kind: 'continuity' }, DESK = { id: 'desk-1', label: 'Desk View (iPhone)', kind: 'desk-view' }, MIRROR = { id: 'window-77', label: 'iPhone Mirroring', named: 'iphone-mirroring' };
let cams: Array<{ id: string; label: string; kind: string }> = [], windows: Array<typeof MIRROR> = [], conflict = false, n = 0;
const captures: Array<{ source: string; deviceId?: string; target?: string }> = [];
const deps: DirectLookDeps = {
  cameras: async () => cams, displays: async () => [{ id: 'display-1', label: 'Display 1' }], namedWindows: async () => windows, ready: async () => ({ passed: true }),
  capture: async o => {
    captures.push({ source: o.source, deviceId: o.deviceId, target: o.target });
    if (conflict && o.source === 'camera') throw new NativeCallError('unavailable', 'The iPhone camera is unavailable while iPhone Mirroring is in use.');
    return { imageRef: `img-${String(++n).padStart(18, '0')}`, expiresAt: Date.now() + 120_000, sha256: sha, preview: `data:image/jpeg;base64,${still.toString('base64')}`, source: o.source, width: 320, height: 240, bytes: still.length, captureMs: 1, cameraStopped: true, meanLuminance: 100, luminanceSpread: 40, kept: false, fixture: true };
  },
  bind: async () => ({ ok: true, confirmed: true }),
};
const fresh = async (c: typeof cams, w: typeof windows) => { resetLookForTests(); __resetDirectLookForTests(); captures.length = 0; conflict = false; cams = c; windows = w; const q = createQwenResponder({ fetchImpl: scripted, pollMs: 1, lookDeps: deps }); await q.prepare!(new AbortController().signal); return q; };
const ctx = (): TaiResponderContext => ({ turnIndex: 1, origin: 'typed', sessionId: 's' });

proves({ claim: ['v686.iphone_senses'], id: 'v686.f.phrases', evidence: 'production-behavior', sourceRef: 'look.ts iphoneLookHint / lookRequest' }, () => {
  assert.equal(iphoneLookHint('look at my desk'), 'desk'); assert.equal(lookRequest('look at my desk'), 'camera');
  assert.equal(iphoneLookHint('TAI, look at the desk view'), 'desk');
  assert.equal(iphoneLookHint('look at my phone screen'), 'mirroring'); assert.equal(lookRequest('look at my phone screen'), 'screen');
  assert.equal(iphoneLookHint('look at iPhone Mirroring'), 'mirroring');
  assert.equal(iphoneLookHint('look at my phone'), 'phone'); assert.equal(lookRequest('look at my phone'), 'camera');
  assert.equal(iphoneLookHint('my phone is on the desk'), null, 'no look verb, no look'); assert.equal(lookRequest('call my phone'), null);
  assert.equal(lookRequest('look at my screen'), 'screen', 'unchanged');
  const opts = [{ id: 'camera:cc-1', label: 'Ty’s iPhone Camera' }, { id: 'screen:window-77', label: 'iPhone Mirroring' }];
  assert.equal(parseLookTarget('the screen', opts), 1); assert.equal(parseLookTarget('the camera', opts), 0); assert.equal(parseLookTarget('mirroring', opts), 1); assert.equal(parseLookTarget('second', opts), 1);
});

await provesAsync({ claim: ['v686.iphone_senses'], id: 'v686.f.desk_view_and_mirroring_targets', evidence: ['production-behavior'], sourceRef: 'qwenResponder → directLook(hint) → capture' }, async () => {
  let q = await fresh([{ id: 'usb-1', label: 'USB Camera', kind: 'external' }, PHONE_CAM, DESK], [MIRROR]);
  assert.equal(await q.respond('look at my desk, which pen is that?', ctx()), 'I see it.'); assert.deepEqual(captures, [{ source: 'camera', deviceId: 'desk-1', target: undefined }]);
  q = await fresh([PHONE_CAM], [MIRROR]);
  assert.equal(await q.respond('look at my phone screen. What app is open?', ctx()), 'I see it.'); assert.deepEqual(captures, [{ source: 'screen', deviceId: undefined, target: 'window-77' }], 'the iPhone Mirroring window, look-only');
  q = await fresh([PHONE_CAM], []);
  assert.equal(await q.respond('look at my screen', ctx()), 'I see it.'); assert.deepEqual(captures, [{ source: 'screen', deviceId: undefined, target: 'display-1' }], 'ordinary screen looks are unchanged');
});

await provesAsync({ claim: ['v686.iphone_senses'], id: 'v686.f.phone_asks_which', evidence: ['production-behavior'], sourceRef: 'directLook phone hint → ask (existing choice flow) → resolveLookChoice → directLook(prefixed target)' }, async () => {
  let q = await fresh([PHONE_CAM], [MIRROR]);
  const asked = await q.respond('look at my phone, what do you see?', ctx());
  assert.match(asked, /Your iPhone's camera or its screen\? first: Ty’s iPhone Camera; second: iPhone Mirroring\./); assert.deepEqual(captures, [], 'nothing captured while asking');
  assert.equal(await q.respond('the screen', ctx()), 'I see it.'); assert.deepEqual(captures, [{ source: 'screen', deviceId: undefined, target: 'window-77' }]);
  q = await fresh([PHONE_CAM, DESK], [MIRROR]);
  assert.match(await q.respond('look at my phone', ctx()), /first: Ty’s iPhone Camera; second: Desk View \(iPhone\); third: iPhone Mirroring/);
  assert.equal(await q.respond('the first one', ctx()), 'I see it.'); assert.deepEqual(captures, [{ source: 'camera', deviceId: 'cc-1', target: undefined }]);
  q = await fresh([PHONE_CAM], []);
  assert.equal(await q.respond('look at my phone', ctx()), 'I see it.'); assert.deepEqual(captures, [{ source: 'camera', deviceId: 'cc-1', target: undefined }], 'only one iPhone source: no question');
});

await provesAsync({ claim: ['v686.iphone_senses'], id: 'v686.f.unavailable_and_conflict', evidence: ['production-behavior'], sourceRef: 'directLook plain refusals; capture failure reported once' }, async () => {
  let q = await fresh([PHONE_CAM], []);
  assert.match(await q.respond('look at my desk', ctx()), /Desk View isn't offered right now/); assert.deepEqual(captures, []);
  assert.match(await q.respond('look at iPhone Mirroring', ctx()), /iPhone Mirroring isn't open/); assert.deepEqual(captures, []);
  q = await fresh([{ id: 'usb-1', label: 'USB Camera', kind: 'external' }], []);
  assert.match(await q.respond('look at my phone', ctx()), /don't see your iPhone's camera or iPhone Mirroring/); assert.deepEqual(captures, []);
  q = await fresh([PHONE_CAM, DESK], [MIRROR]); conflict = true;
  const r = await q.respond('look at my desk', ctx());
  assert.match(r, /iPhone camera is unavailable while iPhone Mirroring is in use/, 'says which one is in use'); assert.match(r, /Nothing was shown to me/);
  assert.equal(captures.length, 1, 'no retry loop');
});

await provesAsync({ claim: ['v686.iphone_senses'], id: 'v686.f.fixture_senses_lists', evidence: ['production-callsite', 'production-behavior'], sourceRef: 'lookCameras / screenTargets → launcher → fixture imageSource twin (iphone-continuity)' }, async () => {
  const tai = createTaiServices({ selfRoot: process.cwd(), envValue: (k: string) => ({ LOCAI_TAI_NATIVE_FIXTURE: '1', LOCAI_TAI_NATIVE_FIXTURE_BEHAVE: 'iphone-continuity' } as Record<string, string>)[k], platform: 'linux' });
  const server = createServer(async (req, res) => { const url = new URL(req.url || '/', 'http://127.0.0.1'); const json = (c: number, b: unknown) => { if (!res.headersSent) res.writeHead(c, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(b)); }; if (!(await tai.handle(url, req, json, res))) json(404, {}); });
  await new Promise<void>(r => server.listen(0, '127.0.0.1', () => r()));
  const port = (server.address() as { port: number }).port;
  setNativeTransportForTests(((input: string, init?: RequestInit) => fetch(String(input).replace(/^\/launcher/, `http://127.0.0.1:${port}`), init)) as typeof fetch);
  try {
    const c = await lookCameras();
    assert.deepEqual(c.map(x => [x.label, x.kind]), [['FaceTime HD Camera (fixture)', 'built-in'], ['Ty’s iPhone Camera (fixture)', 'continuity'], ['Desk View (iPhone)', 'desk-view']]);
    const t = (await screenTargets()).targets;
    assert.deepEqual(t.find(x => x.named === 'iphone-mirroring'), { kind: 'window', id: 'window-77', label: 'iPhone Mirroring', named: 'iphone-mirroring' }, 'labelled without the window title');
  } finally { setNativeTransportForTests(null); await tai.native.shutdown(); await new Promise<void>(r => server.close(() => r())); }
});

/* Owner-Mac round 3: capturing the iPhone Mirroring window aborted LocAI Senses inside SkyLight's SLSGetDisplaysWithRect,
   called by SCContentFilter(desktopIndependentWindow:). The geometry is now LocAI's own (Linux-simulated), the
   Mirroring window never goes through that initializer, and a window on no display is refused instead. */
const geo = runScreenGeometrySim();
provesRan({ claim: ['v686.iphone_mirroring'], id: 'v686.f.screen_geometry_sim', evidence: 'artifact', sourceRef: `screen-geometry-sim (${geo.compiler}): Senses/ScreenGeometry.swift unchanged + tests/support/screen-geometry/scenarios.swift`, detail: 'Linux simulation of the decisions; ScreenCaptureKit is owner-Mac smoke' }, geo.ran, geo.reason, () => {
  assert.equal(geo.rows.length, 5); for (const r of geo.rows as Array<{ scenario: string; correct: boolean }>) assert.equal(r.correct, true, r.scenario);
});
proves({ claim: ['v686.iphone_mirroring'], id: 'v686.f.mirroring_avoids_window_filter', evidence: 'source-static', sourceRef: 'Senses/ImageSources.swift screenCapture / screenTargets' }, () => {
  const src = readFileSync('scripts/tai-native/Senses/ImageSources.swift', 'utf8');
  const cap = src.slice(src.indexOf('func screenCapture(target: String)'), src.indexOf('final class ScreenSource'));
  /* v6.8.7 R3 rewrite (owner crash LocAISenses-2026-11-11-100536.ips): the same SkyLight abort hit an ordinary Chrome window,
     so NO window uses SCContentFilter(desktopIndependentWindow:) now. Stronger than before: display first, display filter for every window. */
  assert.doesNotMatch(cap, /SCContentFilter\(desktopIndependentWindow/, 'no window goes through the initializer that aborted LocAI Senses');
  assert.ok(cap.indexOf('displayIndexHolding(window: w.frame') >= 0 && cap.indexOf('displayIndexHolding(window: w.frame') < cap.indexOf('SCContentFilter(display: d, including: [w])'), 'the display is found (or the window refused) before any window filter');
  assert.match(cap, /SCContentFilter\(display: d, including: \[w\]\); crop = c/, 'the iPhone Mirroring window (and every window) uses its display, only that window, cropped');
  assert.match(cap, /if let crop \{ config\.sourceRect = crop \}/);
  assert.match(src, /preferredWindowIndex\(frames: mirrors\.map/, 'one Mirroring window is offered: the largest on a display');
});

finishEvidenceSuite('v6.8.6 Gate F iPhone-assisted senses — production look path, scripted native seam and fixture lists; Continuity on the Mac is Gate S');
