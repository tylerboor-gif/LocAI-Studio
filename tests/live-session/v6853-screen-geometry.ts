// v6.8.5.3 Gate E corrective (Package A) — screen-look geometry. Owner-Mac: a 3440×1440 (1×) display came back as a
// 2048×857 JPEG whose content filled only the upper-left quarter. Root cause: ImageSources.swift asked ScreenCaptureKit
// for a fixed 2× buffer (6880×2880); without scalesToFit the 3440×1440 pixels were drawn unscaled into its corner. The
// fix sizes the buffer from the selected filter's own contentRect × pointPixelScale. No Swift toolchain runs here: the
// sizing arithmetic is mirrored below and the Swift source is checked to use exactly these inputs (source-static), the
// launcher's geometry allowlist and the receipt are production behaviour. Real ScreenCaptureKit framing is owner-Mac.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { readFileSync } from 'node:fs';
import { lookGeometry } from '../../scripts/tai-native/services.mjs';
import { createQwenResponder } from '../../src/utils/tai/qwenResponder';
import { resetLookForTests } from '../../src/utils/tai/senses/look';
import { __resetDirectLookForTests, type DirectLookDeps } from '../../src/utils/tai/senses/lookDirect';
import { proves, provesAsync, finishEvidenceSuite } from '../support/evidence';

const swift = readFileSync('scripts/tai-native/Senses/ImageSources.swift', 'utf8');
const capture = swift.slice(swift.indexOf('func screenCapture(target: String)'), swift.indexOf('final class ScreenSource'));
// Mirror of screenCaptureSize (ImageSources.swift) and encodeLookJPEG's longest-side cap.
const MAX = Number(/let SCREEN_CAPTURE_MAX_SIDE = (\d+)/.exec(swift)![1]), LOOK_MAX = Number(/let LOOK_MAX_SIDE = (\d+)/.exec(swift)![1]);
const size = (wPt: number, hPt: number, scale: number) => {
  const s = Number.isFinite(scale) && scale > 0 ? scale : 1, w = Math.max(1, Math.round(wPt * s)), h = Math.max(1, Math.round(hPt * s)), fit = Math.min(1, MAX / Math.max(w, h));
  return { width: Math.max(1, Math.round(w * fit)), height: Math.max(1, Math.round(h * fit)), reduced: fit < 1 };
};
const encoded = (w: number, h: number) => { const k = Math.min(1, LOOK_MAX / Math.max(w, h)); return [Math.max(32, Math.trunc(w * k)), Math.max(32, Math.trunc(h * k))]; };

proves({ claim: undefined as never, id: 'v6853.ea.swift_sizes_from_content_rect_and_pixel_scale', evidence: 'source-static', sourceRef: 'ImageSources.swift screenCapture/screenCaptureSize/ScreenSource + look op geometry; VisionModule.swift imageContentBounds' }, () => {
  assert.doesNotMatch(capture, /\*\s*2\b/, 'no fixed 2× multiplier');
  // v6.8.6 owner-Mac round 3: the iPhone Mirroring window is captured from its display, cropped (`crop ??`).
  assert.match(capture, /let rect = crop \?\? filter\.contentRect, scale = Double\(filter\.pointPixelScale\)/, "the selected filter's own point rect (or the window's crop) and pixel scale");
  assert.match(capture, /screenCaptureSize\(contentWidthPt: Double\(rect\.width\), contentHeightPt: Double\(rect\.height\), pointPixelScale: scale\)/);
  assert.match(capture, /config\.width = size\.width; config\.height = size\.height/);
  assert.match(capture, /config\.scalesToFit = size\.reduced/); assert.match(capture, /config\.preservesAspectRatio = true/);
  assert.match(swift, /let w = max\(1\.0, \(contentWidthPt \* scale\)\.rounded\(\)\), h = max\(1\.0, \(contentHeightPt \* scale\)\.rounded\(\)\)/, 'the mirrored arithmetic');
  assert.match(swift, /out\["geometry"\] = geometry/); assert.match(readFileSync('scripts/tai-native/Senses/VisionModule.swift', 'utf8'), /func imageContentBounds\(/);
  assert.doesNotMatch(capture, /title|applicationName/, 'geometry carries no window titles or app names');
});

proves({ claim: undefined as never, id: 'v6853.ea.owner_display_cases_fill_the_frame', evidence: 'helper', sourceRef: 'mirror of screenCaptureSize + encodeLookJPEG (Swift not executable on this host)' }, () => {
  // Owner's 1× ultra-wide: before, a 6880×2880 buffer with 3440×1440 content → 50 % × 50 % (the quarter). After: exact.
  const before = { w: 3440 * 2, h: 1440 * 2 }; assert.equal(3440 / before.w, 0.5); assert.equal(1440 / before.h, 0.5);
  assert.deepEqual(size(3440, 1440, 1), { width: 3440, height: 1440, reduced: false });
  assert.deepEqual(encoded(3440, 1440), [2048, 857], 'same 2048×857 JPEG the owner saw, now fully framed');
  assert.deepEqual(size(1512, 982, 2), { width: 3024, height: 1964, reduced: false }, 'Retina laptop: unchanged from before');
  assert.deepEqual(size(3008, 1692, 2), { width: 6016, height: 3384, reduced: false }, '6K Retina');
  assert.deepEqual(size(2560, 1440, 1), { width: 2560, height: 1440, reduced: false }, '1× QHD');
  assert.deepEqual(size(1280, 800, 1.5), { width: 1920, height: 1200, reduced: false }, 'scaled mode');
  assert.deepEqual(size(5120, 2160, 2), { width: 8192, height: 3456, reduced: true }, 'huge content reduced proportionally (aspect kept)');
  assert.deepEqual(size(900, 600, 2), { width: 1800, height: 1200, reduced: false }, 'a window on a Retina display');
  assert.deepEqual(size(900, 600, 1), { width: 900, height: 600, reduced: false }, 'the same window on a 1× display');
  for (const [w, h, s] of [[3440, 1440, 1], [1512, 982, 2], [5120, 2160, 2], [900, 600, 1.5]]) {
    const o = size(w, h, s); assert.ok(Math.abs(o.width / o.height - w / h) < 0.002, 'aspect preserved');
  }
  assert.deepEqual(size(800, 600, 0), { width: 800, height: 600, reduced: false }, 'an invalid scale falls back to 1, never 2');
});

proves({ claim: undefined as never, id: 'v6853.ea.launcher_geometry_allowlist', evidence: 'production-behavior', sourceRef: 'services.mjs lookGeometry' }, () => {
  assert.deepEqual(lookGeometry({ targetKind: 'window', contentWidthPt: 900, pointPixelScale: 2, contentX1: 1000, title: 'Mail — secret', label: 'x', pixels: [1, 2], reduced: false, outputWidth: -5, imageWidth: Infinity }),
    { targetKind: 'window', contentWidthPt: 900, pointPixelScale: 2, contentX1: 1000, reduced: false }, 'only allowlisted finite scalars survive');
  assert.equal(lookGeometry({ targetKind: 'Mail' }), null); assert.equal(lookGeometry('x'), null); assert.equal(lookGeometry(undefined), null);
});

await provesAsync({ claim: undefined as never, id: 'v6853.ea.receipt_records_framing', evidence: 'production-behavior', sourceRef: 'qwenResponder image receipt captureGeometry ← LookCapture.geometry' }, async () => {
  resetLookForTests(); __resetDirectLookForTests();
  const still = readFileSync('scripts/tai-native/fixture-look/camera.jpg'), sha = (await import('node:crypto')).createHash('sha256').update(still).digest('hex');
  const identity = { id: 'mlx-community/Qwen3.5-4B-MLX-4bit', runtime: 'mlx-vlm', runtimeVersion: '0.7.8', contextTokens: 16384, fixture: false, configSha256: 'a'.repeat(64) };
  const geometry = { targetKind: 'display' as const, contentWidthPt: 3440, contentHeightPt: 1440, pointPixelScale: 1, outputWidth: 3440, outputHeight: 1440, imageWidth: 3440, imageHeight: 1440, encodedWidth: 2048, encodedHeight: 857, contentX0: 0, contentY0: 0, contentX1: 1000, contentY1: 1000 };
  const fetchImpl = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input), body = init?.body ? JSON.parse(String(init.body)) : {};
    if (url.endsWith('/status')) return Response.json({ state: 'ready', configured: { pythonExists: true, modelExists: true }, health: { identity } });
    if (url.endsWith('/generate')) return new Response([{ type: 'started', identity }, { type: 'text', text: 'Three buttons.' }, { type: 'metrics', imageDiscarded: true }, { type: 'completed', metrics: {} }].map(p => JSON.stringify({ ...p, requestId: body.requestId })).join('\n'));
    return Response.json({ ok: true });
  }) as typeof fetch;
  const deps: DirectLookDeps = { cameras: async () => [], displays: async () => [{ id: 'display-1', label: 'Display 1' }], ready: async () => ({}), bind: async () => ({ ok: true, confirmed: true }),
    capture: async () => ({ imageRef: 'img-000000000000000001', expiresAt: Date.now() + 60000, sha256: sha, preview: `data:image/jpeg;base64,${still.toString('base64')}`, source: 'screen', width: 2048, height: 857, bytes: still.length, captureMs: 30, meanLuminance: 90, luminanceSpread: 40, kept: false, fixture: true, geometry }) };
  const q = createQwenResponder({ fetchImpl, pollMs: 1, lookDeps: deps }); await q.prepare!(new AbortController().signal);
  let receipt: import('../../src/utils/tai/sessionProtocol').TaiLocalGenerationReceipt | undefined;
  await q.respond('look at my screen and tell me three navigation buttons', { turnIndex: 1, origin: 'typed', onReceipt: r => { receipt = r; } });
  assert.deepEqual(receipt?.image?.captureGeometry, geometry); assert.equal(receipt?.image?.outcome, 'answered');
});

finishEvidenceSuite('v6.8.5.3 Gate E corrective A — screen-look geometry from content rect × pixel scale (source-static Swift + mirrored arithmetic; launcher allowlist and receipt are production; ScreenCaptureKit framing is owner-Mac)');
