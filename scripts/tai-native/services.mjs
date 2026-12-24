// ── scripts/tai-native/services.mjs (v6.8.5 M1) — native broker services mounted on the loopback launcher ──
//
//   GET  /tai/native/status          build freshness, supervisor state per app, voice path
//   POST /tai/native/build           build changed bundles (macOS only; {force:true} rebuilds)
//   POST /tai/native/ensure          start one app {app} and wait for its capabilities
//   GET  /tai/native/capabilities    manifests of the running apps (?ensure=1 starts both first; ?fresh=1 asks them again)
//   POST /tai/native/invoke          {app,module,op,args,deadlineMs,consentRef} → NDJSON: stream… then result|error
//                                    (closing the request cancels the call in the app: the end-to-end abort path)
//   GET  /tai/native/receipts        the last 200 receipts (not metered)
//   POST /tai/native/stop            stop one app {app}
//   POST /tai/native/smoke-restart   kill {app} the way a crash would; the supervisor must restart it
//   GET  /tai/native/consent         M6 consent ledger: every governed capability, armed or not, recent decisions
//   POST /tai/native/consent/arm     {capability, minutes?, scopes?}   standing consent (default: until end of today)
//   POST /tai/native/consent/disarm  {capability}
//   POST /tai/native/consent/keep-on {capability}   v6.8.6.3: a read sense on temporarily stays on until the owner turns it off
//   (arm with {standing: true} switches a read sense on until the owner turns it off; kept across restarts, local only)
//   POST /tai/native/consent/grant   {capability, purpose?, bind?}     one call, two minutes, bound to what was approved
//   GET  /tai/native/desk-preview    v6.8.7.3 D6: the Desk Lab's fallback preview, raw JPEG bytes, only while a Desk Lab run
//                                    with `preview: true` is in flight (204 when there is no fresh picture); the one
//                                    overwritten file is deleted when that run ends. Never stored, never sent anywhere.
//   GET  /tai/native/desk-debug      v6.8.7.3 D9 "Seeing what it saw": what is saved in the Desk Lab's debug folder
//                                    (`.locai/tai/desk-debug/`, on this Mac only, never sent anywhere) → {snapshots, clips,
//                                    newestClip, dir}. POST {kind: snapshot, data, png?} saves what desk memory saw (20 at
//                                    most); {kind: clip} moves LocAI Senses' recorded clip out of the exchange directory,
//                                    gzipped (3 at most); {kind: replay} puts the newest clip back for `handPose.replay`;
//                                    {kind: clear} empties the folder.
//   POST /tai/native/exchange        {dataUri} → {path}: a dropped image into the 0700 exchange directory (read once)
//   GET  /tai/native/shape/status    v6.8.8.1 Gate A: SHARP's model installed or not (and the setup command), a scan running
//   POST /tai/native/shape/scan      {object, way: cutout|context, decimate?, consentRef} → one scan of a Desk Lab object
//                                    at rest: LocAI Senses writes its inputs into the exchange directory (scanInputs), LocAI
//                                    Shape turns them into .locai/tai/scans/scan-<id>.ply and exits; the inputs are deleted.
//                                    Only while a Desk Lab run is on, with a per-use desk-lab grant. Closing the request cancels.
//   POST /tai/native/shape/cancel    stops the running scan; it keeps no file
//   GET  /tai/native/shape/file      v6.8.8.1 C5: ?name=scan-<16 hex>.ply → one scratch scan's bytes, while the Desk Lab runs
//   POST /tai/native/smoke-file      writes one file into locai-spotlight-smoke/ for the Spotlight smoke → {dir, name}
//   POST /tai/native/look            v6.8.5.1 {source: camera|screen, deviceId?|target?, consentRef} → one still for
//                                    Qwen: LocAI Senses writes it to the exchange directory, the launcher reads and
//                                    deletes it at once and holds it in the Qwen service's single-use slot. The browser
//                                    gets an opaque reference, the SHA-256 and those exact bytes as the owner's preview
//                                    (Vision Evidence, in memory only); Qwen gets nothing until the owner confirms.
//
// Same guard as every /tai route (loopback Host and Origin, X-LocAI-Client). The browser never reaches native
// code any other way. `policy()` is the single gate later milestones extend (consent ledger, camera policy).
import { guardRequest, readBoundedJson } from '../locai-local-services.mjs';
import { execFile, execFileSync } from 'node:child_process';
import { createNativeSupervisor, NativeError, APP_NAMES, BACKGROUND_APPS } from './supervisor.mjs';
import { REMOTE_OPERATIONS } from './remote-ears.mjs';
import { readFileSync, writeFileSync, readdirSync, statSync, lstatSync, rmSync, mkdirSync, mkdtempSync } from 'node:fs';
import { gzipSync, gunzipSync } from 'node:zlib';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { createHash, randomBytes } from 'node:crypto';
import { createConsentLedger, smokeDirFor } from './consent.mjs';
import { buildNative, freshness, currentPlatformStamp, APPS, outDirFor, bundlePath } from './build.mjs';
import { openPracticeChrome, isPracticeUrl } from './practice-chrome.mjs';
import { createCaptureShield, isScreenCapture } from './capture-shield.mjs';
import { ZERO_EGRESS_CODE } from '../zero-egress.mjs';
import { checkBrowserUrl } from './browser-policy.mjs';
import { createBrowserShow } from './browser-show.mjs';
import { createBrowserWeb, DEFAULT_ENGINE_ORDER, ENGINES } from './browser-web.mjs';
import { createBrowserIdle } from './browser-idle.mjs';
import { createShapeRunner, SHAPE_DEFAULT_DECIMATE } from './shape.mjs';
import { MAX_SHAPE_BYTES, plyHeader, sendShape } from '../tai-store/objects.mjs';

/** A look capture's exchange file name, as LocAI Senses (and its twin) writes it. Nothing else is ever read back. */
export const LOOK_HANDLE = /^look-[0-9a-f]{18}\.jpg$/;
/** v6.8.8.2 Gate F (F3.2): frames a warmed camera capture lets pass, keeping the last (about 0.4 s at LocAI's frame cap). */
export const LOOK_WARM_FRAMES = 5;
/** v6.8.8.1 Gate A: a scan input's exchange file name, as LocAI Senses writes it (scanInputs). Nothing else is handed on. */
export const SCAN_INPUT = /^scan-[0-9a-f]{18}-(in|mask)\.png$/;
/** v6.8.7.3 D6: the one Desk Lab preview file LocAI Senses overwrites in the exchange directory (fallback only). */
export const DESK_PREVIEW_FILE = 'desk-preview.jpg';
/** v6.8.7.3 D7: how many lifted cut-outs the launcher remembers during a Desk Lab run (stage, shelf of three, fronts and backs). */
export const LIFT_KEEP = 8;
/** The most base64 characters one cut-out may arrive as (about 6 MB of PNG). */
export const LIFT_MAX_BASE64 = 8 * 1024 * 1024;
const DESK_PREVIEW_MAX_BYTES = 512 * 1024;
/** v6.8.7.3 D9: the one clip file LocAI Senses records into (and replays from) the exchange directory. */
export const DESK_CLIP_FILE = 'desk-clip.ldc';
/** What the Desk Lab's debug folder keeps: the newest 20 snapshots and 3 clips. */
export const DESK_DEBUG_KEEP = { snapshots: 20, clips: 3 };
/** A snapshot's picture (PNG) is at most this many bytes; the request body allows it as base64 with the grids. */
export const DESK_DEBUG_PNG_MAX = 3 * 1024 * 1024;
const DESK_DEBUG_BODY_MAX = 6 * 1024 * 1024;
const DESK_CLIP_MAX_BYTES = 64 * 1024 * 1024;
export const deskDebugDirFor = (selfRoot) => join(selfRoot, '.locai', 'tai', 'desk-debug');
const PNG_SIGNATURE = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
/** True when the bytes start with the 8-byte PNG signature. */
export const isPng = (bytes) => Buffer.isBuffer(bytes) && bytes.length > 8 && bytes.subarray(0, 8).equals(PNG_SIGNATURE);
/** True when the bytes are a Desk Lab clip ("LDC1", desk-memory.mjs encodeClip). */
export const isDeskClip = (bytes) => Buffer.isBuffer(bytes) && bytes.length >= 8 && bytes.toString('latin1', 0, 4) === 'LDC1';
/** The debug folder's files by kind, oldest first (names carry a sortable timestamp). */
export function deskDebugFiles(dir) {
  let names = [];
  try { names = readdirSync(dir).sort(); } catch { names = []; }
  return { all: names, snapshots: names.filter(n => /^snap-[0-9TZ-]+\.json$/.test(n)), clips: names.filter(n => /^clip-[0-9TZ-]+\.ldc\.gz$/.test(n)) };
}
/** A file-name timestamp: ISO time with ':' and '.' as '-', strictly increasing within this process (sorts by age). */
let lastDeskStamp = 0;
export function deskDebugStamp(t = Date.now()) { lastDeskStamp = Math.max(t, lastDeskStamp + 1); return new Date(lastDeskStamp).toISOString().replace(/[:.]/g, '-'); }
export const LOOK_MAX_BYTES = 6 * 1024 * 1024;

/** v6.8.5.3 Gate E corrective — capture geometry from LocAI Senses: an allowlist of finite scalars (no titles, no pixels). */
const LOOK_GEOMETRY_NUMBERS = ['contentWidthPt', 'contentHeightPt', 'pointPixelScale', 'outputWidth', 'outputHeight', 'imageWidth', 'imageHeight', 'encodedWidth', 'encodedHeight', 'contentX0', 'contentY0', 'contentX1', 'contentY1'];
export function lookGeometry(g) {
  if (!g || typeof g !== 'object') return null;
  const out = {};
  for (const k of LOOK_GEOMETRY_NUMBERS) if (typeof g[k] === 'number' && Number.isFinite(g[k]) && g[k] >= 0 && g[k] <= 100000) out[k] = g[k];
  if (g.targetKind === 'display' || g.targetKind === 'window') out.targetKind = g.targetKind;
  if (typeof g.reduced === 'boolean') out.reduced = g.reduced;
  return Object.keys(out).length ? out : null;
}

/** v6.8.8.2 R1 (Ty, 11-25): a look is gated on the brain that will receive the picture, never on Qwen alone. Since B7
 *  Qwen is usually not loaded, so gating every look on his vision check refused every camera and screen look ("Start Qwen
 *  first; nothing was captured") although the private cloud or Apple on device would look. `apple`: LocAI Senses' own
 *  on-device model looks (the route readies Senses before capture). `pcc`: fm serve is ready and pcc1-image said the
 *  private cloud takes pictures. `qwen` (and a page that names none): Qwen's own vision check, as before. The capture,
 *  its preview, the consent and the hash binding are the same for all three. */
/* v6.8.8.10 s3 (Gate C): `cloud`: a cloud brain he chose receives the frame (Gemini Live 1 with his "Camera snapshots in
   Gemini Live" switch; the paid brain with "pictures and looks" on). Its readiness is the page's (his switch, the live
   session, the paid brain's key); the capture, its preview, the consent and the hash binding are the same as for the others,
   and the page discards the slot once the frame is sent. */
export const LOOK_BRAINS = Object.freeze(['qwen', 'pcc', 'apple', 'cloud']);
export const lookBrainOf = (v) => (LOOK_BRAINS.includes(v) ? v : 'qwen');
export async function lookReadyFor(brain, { qwenReady, pccStatus } = {}) {
  if (brain === 'apple' || brain === 'cloud') return { ready: true, brain };
  if (brain === 'pcc') {
    const s = typeof pccStatus === 'function' ? pccStatus() : null;
    if (!s) return { ready: false, brain, reason: "Apple's private cloud is not set up on this launcher; nothing was captured." };
    if (s.state !== 'ready') return { ready: false, brain, reason: `Apple's private cloud is not ready (fm serve is ${s.state ?? 'stopped'}); nothing was captured.` };
    if (s.image !== 'taken') return { ready: false, brain, reason: "Apple's private cloud has not shown it takes pictures here (pcc1-image); nothing was captured." };
    return { ready: true, brain };
  }
  if (typeof qwenReady !== 'function') return { ready: false, brain: 'qwen', reason: 'This launcher has no local vision model; nothing was captured.' };
  return { ...(await qwenReady()), brain: 'qwen' };
}

/** v6.8.8.13 s1 (Gate 0.3): whether a native call sends something off this Mac, for Zero-egress: a page loaded or worked in LocAI
 *  Browser, an address opened in his own browser, something he named looked up by Music or Spotify. A page this Mac serves
 *  itself (the practice pages) does not. Pure. */
export function sendsOut(module, op, args) {
  const elsewhere = (u) => { try { return !/^(?:localhost|127(?:\.\d{1,3}){3}|\[::1\])$/i.test(new URL(String(u ?? '')).hostname); } catch { return true; } };
  if (module === 'browser') return op === 'open' || op === 'navigate' ? elsewhere(args?.url) : op === 'fetchPages' ? !Array.isArray(args?.urls) || args.urls.some(elsewhere) : op === 'act' || op === 'back';
  if (module === 'apps') return op === 'openURL' && elsewhere(args?.url);
  return module === 'media' && op === 'play' && !(args?.app === 'music' && args?.search === false);   // his Music library only: nothing is looked up
}

export function createNativeServices({ selfRoot, envValue = () => '', log = () => {}, platform = process.platform, supervisorOptions = {}, lookSink = null, egress = () => null } = {}) {
  const fixture = envValue('LOCAI_TAI_NATIVE_FIXTURE') === '1' || envValue('LOCAI_TAI_SPEECH_FIXTURE') === '1';
  const mode = fixture ? 'fixture' : 'native';
  const supervisor = createNativeSupervisor({ selfRoot, mode, log, platform, browserLoopback: envValue('LOCAI_BROWSER_FIXTURES') === '1', ...supervisorOptions });
  const consent = createConsentLedger({ selfRoot, write: !fixture });
  // v6.8.7.1 D6: the Gallery is locked before any screen or window capture for TAI (capture-shield.mjs).
  const shield = createCaptureShield({ ...(supervisorOptions.shieldWaitMs ? { waitMs: supervisorOptions.shieldWaitMs } : {}), onEvent: (name, data) => log(`[tai-native] ${name} ${JSON.stringify(data)}`) });
  const startedAt = Date.now();
  // v6.8.7.1 D4: live frames (memory only) and LocAI-captured evidence frames for LocAI Browser.
  const show = createBrowserShow({ supervisor, selfRoot, log, ...(supervisorOptions.evidenceDir ? { evidenceDir: supervisorOptions.evidenceDir } : fixture ? { evidenceDir: mkdtempSync(join(tmpdir(), 'locai-evidence-')) } : {}) });
  // v6.8.7.1 D3: search and fetch through LocAI Browser; fetched documents in memory only (browser-web.mjs).
  const browserFixtures = envValue('LOCAI_BROWSER_FIXTURES') === '1';
  const fixtureEngines = browserFixtures ? String(envValue('LOCAI_WEB_FIXTURE_ENGINES') ?? '') : '';
  const web = createBrowserWeb({
    allowLoopback: browserFixtures,
    invoke: async (op, args, opts = {}) => { await ready('browser'); return supervisor.invoke('browser', 'browser', op, args, opts); },
    ...(fixtureEngines ? { engineUrl: (id, q) => `${fixtureEngines}/engine-${id}.html?q=${encodeURIComponent(q)}` } : {}),
  });
  let building = null, lastBuild = null, browserTask = '';
  let deskPreviewRuns = 0;   // v6.8.7.3 D6: Desk Lab runs in flight that asked for the fallback preview
  // v6.8.7.3 D7 (the replicator): a lift and the close-up camera's standby work only while a Desk Lab run is on. The
  // cut-outs LocAI Senses returned during the run are remembered here by their SHA-256 (memory only, at most LIFT_KEEP),
  // so that the one a look sends to the local model is one Senses itself made. When the last run ends they are zeroed
  // and the close-up camera is released.
  let deskRuns = 0;
  const lifts = new Map();
  // v6.8.7.3 D9: the Desk Lab's debug folder (env LOCAI_DESK_DEBUG_DIR for tests; a temp folder in fixture mode).
  let deskDebugRoot = null;
  const deskDebugDir = () => {
    if (!deskDebugRoot) deskDebugRoot = envValue('LOCAI_DESK_DEBUG_DIR') || (fixture ? mkdtempSync(join(tmpdir(), 'locai-desk-debug-')) : deskDebugDirFor(selfRoot));
    mkdirSync(deskDebugRoot, { recursive: true, mode: 0o700 });
    return deskDebugRoot;
  };
  const dropLifts = () => { for (const l of lifts.values()) l.bytes.fill(0); lifts.clear(); };
  // v6.8.8.1 Gate A: SHARP's one-shot runner. Built on first use like the other apps; never started in fixture mode
  // (tests pass their own runner through supervisorOptions.shape).
  const shape = createShapeRunner({
    selfRoot, exchangeDir: () => supervisor.exchangeDir(),
    exePath: () => join(bundlePath(selfRoot, 'shape'), 'Contents', 'MacOS', APPS.shape.exe),
    ensureBuilt: async () => {
      if (fixture || platform !== 'darwin') throw new NativeError('unsupported-platform', 'LocAI Shape runs only on macOS.');
      if (appFreshness('shape') !== 'fresh') {
        const r = await build({ apps: ['shape'] });
        if (!r.ok || appFreshness('shape') !== 'fresh') throw new NativeError('build-failed', `${APPS.shape.bundle} did not build. ${r.reason ?? r.apps?.shape?.error ?? ''}`.trim());
      }
    },
    ...(supervisorOptions.shape ?? {}),
  });
  // v6.8.7.1.1: LocAI Browser quits after 60 s unused (no task call, no frame watched, no owner input) and starts again
  // on demand. The live frames stop with it.
  const browserIdle = createBrowserIdle({ supervisor, log, onQuit: () => show.stop(), ...(supervisorOptions.browserIdleMs ? { idleMs: supervisorOptions.browserIdleMs } : {}) });
  /** TAI's camera policy as LocAI Senses reports it (TAI_CAMERA_USE); unknown until Senses has answered. */
  const taiCameraUse = () => supervisor.status().apps.senses?.manifest?.find(m => m.id === 'imageSource')?.taiCameraUse;

  const appFreshness = (app) => (fixture ? 'fresh' : freshness(selfRoot, app));
  function build({ force = false, apps = Object.keys(APPS) } = {}) {
    if (fixture) return Promise.resolve({ ok: true, fixture: true, apps: {} });
    if (building) return building;
    log(`[tai-native] building ${apps.join(' and ')}${force ? ' (forced)' : ''}…`);
    building = buildNative({ selfRoot, force, apps, platform })
      .then((r) => { lastBuild = r; currentPlatformStamp(platform, true); log(`[tai-native] build ${r.ok ? 'finished' : 'FAILED'}`); return r; })   // s8 (0.6): a build reads the platform afresh
      .catch((e) => { lastBuild = { ok: false, reason: String(e?.message ?? e) }; return lastBuild; })
      .finally(() => { building = null; });
    return building;
  }
  /** Build if needed, then start. Rejects with a NativeError naming the exact reason. */
  async function ready(app) {
    if (!fixture) {
      if (platform !== 'darwin') throw new NativeError('unsupported-platform', 'LocAI Voice and LocAI Senses run only on macOS.');
      if (appFreshness(app) !== 'fresh') {
        const r = await build({ apps: [app] });
        if (!r.ok || appFreshness(app) !== 'fresh') throw new NativeError('build-failed', `${APPS[app].bundle} did not build. ${r.reason ?? r.apps?.[app]?.error ?? ''}`.trim());
      }
    }
    return supervisor.ensure(app);
  }

  /** Single gate for browser-originated calls. M1: known apps and modules from the live manifest only. */
  function policy(app, module, op) {
    if (!APP_NAMES.includes(app)) return 'Unknown native app.';
    // v6.8.8.13 s1 (A5, D56): what comes in by these is heard as him, so a page may never ask for them. No phone is paired before v6.8.8.14.
    if (module === 'voice' && REMOTE_OPERATIONS.includes(op)) return 'Only a paired phone may take her ears, through the launcher.';
    const manifest = supervisor.status().apps[app]?.manifest;
    if (manifest && !manifest.some(m => m.id === module)) return `${app} has no module ${module}.`;
    return null;
  }

  /** The last build is whichever process ran it: this launcher, or `npm run tai:native-check` (recorded in report.json). */
  function buildRecord() {
    let saved = null;
    try { saved = JSON.parse(readFileSync(join(outDirFor(selfRoot), 'report.json'), 'utf8')).build ?? null; } catch { saved = null; }
    if (lastBuild && (!saved?.at || String(lastBuild.at) >= String(saved.at))) return lastBuild;
    return saved;
  }
  /** v6.8.6 — the commit this LocAI runs from (git, cached 30 s); Unknown outside a git checkout. */
  /* v6.8.8.9 s8 (0.6): read once synchronously (the first status), then refreshed off the launcher's loop (execFile) at most
     every 30 s, the last value returned meanwhile: three `git` commands (one a `git status` of the whole checkout) ran
     synchronously on the loop at a speak request. */
  let sourceCache = null, sourceRefreshing = false;
  const gitAsync = (args) => new Promise(r => { try { execFile('git', args, { cwd: selfRoot, encoding: 'utf8', timeout: 3000 }, (e, out) => r(e ? null : String(out).trim())); } catch { r(null); } });
  function sourceIdentity() {
    if (sourceCache && Date.now() - sourceCache.at < 30000) return sourceCache.value;
    if (sourceCache) {
      if (!sourceRefreshing) { sourceRefreshing = true;
        void Promise.all([gitAsync(['rev-parse', 'HEAD']), gitAsync(['rev-parse', '--abbrev-ref', 'HEAD']), gitAsync(['status', '--porcelain', '--untracked-files=no'])])
          .then(([commit, branch, st]) => { sourceCache = { at: Date.now(), value: { commit: commit ?? 'Unknown', branch: branch ?? 'Unknown', dirty: (st ?? '') !== '' } }; })
          .finally(() => { sourceRefreshing = false; }); }
      return sourceCache.value;
    }
    const git = (args) => { try { return execFileSync('git', args, { cwd: selfRoot, encoding: 'utf8', timeout: 3000, stdio: ['ignore', 'pipe', 'ignore'] }).trim(); } catch { return null; } };
    const value = { commit: git(['rev-parse', 'HEAD']) ?? 'Unknown', branch: git(['rev-parse', '--abbrev-ref', 'HEAD']) ?? 'Unknown', dirty: (git(['status', '--porcelain', '--untracked-files=no']) ?? '') !== '' };
    sourceCache = { at: Date.now(), value };
    return value;
  }
  function status() {
    const sup = supervisor.status();
    const built = fixture ? lastBuild : buildRecord();
    return {
      mode, platform, building: !!building, startedAt,   // v6.8.6.3: when this launcher started (smoke B.1: a consent from before it)
      build: Object.fromEntries(Object.keys(APPS).map(a => [a, { freshness: appFreshness(a), bundle: APPS[a].bundle, bundleId: APPS[a].id }])),
      lastBuild: built ? { ok: built.ok, at: built.at, reason: built.reason ?? null, signing: built.toolchain?.signing ?? null, toolchain: built.toolchain ? { swiftVersion: built.toolchain.swiftVersion, sdkVersion: built.toolchain.sdkVersion } : null, apps: Object.fromEntries(Object.entries(built.apps ?? {}).map(([a, r]) => [a, { built: r.built, skipped: !!r.skipped, error: r.error ?? null, ms: r.ms ?? null,
        // v6.8.6: a failed compile's own output (already home-scrubbed by build.mjs), so the owner sees it verbatim.
        ...(r.error && r.compilerOutput ? { compilerOutput: String(r.compilerOutput).slice(-6000) } : {}), ...(r.rebuildReason ? { rebuildReason: r.rebuildReason } : {}) }])), warnings: built.warnings ?? [] } : null,
      source: sourceIdentity(),
      apps: sup.apps, protocol: sup.protocol, receipts: sup.receipts,
      hint: fixture ? 'Fixture broker (tests): no audio, camera or model.' : platform !== 'darwin' ? 'Native apps run only on macOS.' : null,
    };
  }

  async function handle(url, req, json, res) {
    if (!url.pathname.startsWith('/tai/native/')) return false;
    const isGet = url.pathname === '/tai/native/status' || url.pathname === '/tai/native/capabilities' || url.pathname === '/tai/native/receipts' || (url.pathname === '/tai/native/consent' && req.method === 'GET') || url.pathname === '/tai/native/gallery-shield/poll' || url.pathname === '/tai/native/browser/frame' || (url.pathname === '/tai/native/browser/evidence' && req.method === 'GET') || url.pathname === '/tai/native/desk-preview' || (url.pathname === '/tai/native/desk-debug' && req.method === 'GET') || url.pathname === '/tai/native/shape/status' || url.pathname === '/tai/native/shape/file';
    const g = guardRequest(req, { mutating: !isGet });
    if (!g.ok) { json(g.code, { error: g.error }); return true; }
    const fail = (e) => json(e instanceof NativeError ? (e.code === 'unsupported-platform' ? 424 : e.code === 'busy' ? 429 : 503) : 500, { error: String(e?.message ?? e), code: e?.code ?? 'error' });
    if (url.pathname === '/tai/native/status') { json(200, { ...status(), browserIdle: browserIdle.status() }); return true; }
    if (url.pathname === '/tai/native/shape/status') { json(200, shape.status()); return true; }
    if (url.pathname === '/tai/native/shape/file') {
      // v6.8.8.1 C5: the stage draws a scratch scan from here; only while a Desk Lab run is on, by name, size and header checked
      const p = deskRuns ? shape.scratchPath?.(url.searchParams.get('name')) : null;
      let ok = false;
      try { ok = !!p && statSync(p).size <= MAX_SHAPE_BYTES && !!plyHeader(p); } catch { ok = false; }
      if (!ok || !res) { json(404, { error: 'That scan is not here.', code: 'no-shape' }); return true; }
      sendShape(res, p); return true;
    }
    if (url.pathname === '/tai/native/browser/frame') { if (supervisor.status().apps.browser?.state === 'ready') browserIdle.touch(); const f = show.frame(); json(200, { frame: f }); return true; }
    if (url.pathname === '/tai/native/browser/evidence' && req.method === 'GET') {
      const e = show.readEvidence(url.searchParams.get('task'), url.searchParams.get('frame'));
      if (!e) { json(404, { error: 'No such evidence frame on this Mac.' }); return true; }
      res.writeHead(200, { 'Content-Type': 'image/png', 'Cache-Control': 'no-store', 'X-LocAI-Sha256': e.sha256 }); res.end(e.bytes); return true;
    }
    if (url.pathname === '/tai/native/desk-preview') {
      // Served only while a preview run is in flight; a stale picture (over 2 s old) is never shown as live.
      if (!deskPreviewRuns) { res.writeHead(204, { 'Cache-Control': 'no-store' }); res.end(); return true; }
      try {
        const path = join(await supervisor.exchangeDir(), DESK_PREVIEW_FILE), st = lstatSync(path);
        if (!st.isFile() || st.size < 1 || st.size > DESK_PREVIEW_MAX_BYTES || Date.now() - st.mtimeMs > 2000) throw new Error('stale');
        const bytes = readFileSync(path);
        res.writeHead(200, { 'Content-Type': 'image/jpeg', 'Cache-Control': 'no-store', 'Content-Length': bytes.length }); res.end(bytes);
      } catch { res.writeHead(204, { 'Cache-Control': 'no-store' }); res.end(); }
      return true;
    }
    if (url.pathname === '/tai/native/desk-debug') {
      // v6.8.7.3 D9 "Seeing what it saw": files on this Mac only, never sent anywhere. Read before the general body limit:
      // a snapshot's picture is larger than other requests.
      try {
        const dir = deskDebugDir();
        if (req.method === 'GET') { const f = deskDebugFiles(dir); json(200, { snapshots: f.snapshots.length, clips: f.clips.length, newestClip: f.clips.at(-1) ?? null, dir }); return true; }
        const { body: dbg, error: dbgErr } = await readBoundedJson(req, DESK_DEBUG_BODY_MAX);
        if (dbgErr) { json(dbgErr === 'too-large' ? 413 : 400, { error: dbgErr === 'too-large' ? 'That is too large to save.' : 'Bad request.', code: dbgErr }); return true; }
        const kind = String(dbg?.kind ?? '');
        if (kind === 'snapshot') {
          if (!dbg.data || typeof dbg.data !== 'object' || Array.isArray(dbg.data)) { json(422, { error: 'A snapshot needs its data.', code: 'invalid' }); return true; }
          let png = null;
          if (dbg.png != null) {
            if (typeof dbg.png !== 'string' || !/^[A-Za-z0-9+/=]+$/.test(dbg.png)) { json(422, { error: 'The picture must be a PNG.', code: 'not-png' }); return true; }
            png = Buffer.from(dbg.png, 'base64');
            if (!isPng(png)) { json(422, { error: 'The picture must be a PNG.', code: 'not-png' }); return true; }
            if (png.length > DESK_DEBUG_PNG_MAX) { json(413, { error: 'That picture is too large to save.', code: 'too-large' }); return true; }
          }
          const name = `snap-${deskDebugStamp()}`;
          writeFileSync(join(dir, `${name}.json`), JSON.stringify(dbg.data, null, 2), { mode: 0o600 });
          if (png) writeFileSync(join(dir, `${name}.png`), png, { mode: 0o600 });
          const snaps = deskDebugFiles(dir).snapshots;
          for (const old of snaps.slice(0, Math.max(0, snaps.length - DESK_DEBUG_KEEP.snapshots))) for (const f of [old, old.replace(/\.json$/, '.png')]) rmSync(join(dir, f), { force: true });
          json(200, { saved: true, name: `${name}.json`, snapshots: deskDebugFiles(dir).snapshots.length }); return true;
        }
        if (kind === 'clip') {
          const from = join(await supervisor.exchangeDir(), DESK_CLIP_FILE);
          let st = null;
          try { st = lstatSync(from); } catch { st = null; }
          if (!st || !st.isFile() || st.size < 8) { json(404, { error: 'No recorded clip is waiting.', code: 'no-clip' }); return true; }
          if (st.size > DESK_CLIP_MAX_BYTES) { rmSync(from, { force: true }); json(413, { error: 'That clip is too large to keep.', code: 'too-large' }); return true; }
          const bytes = readFileSync(from);
          rmSync(from, { force: true });
          if (!isDeskClip(bytes)) { json(422, { error: 'That is not a Desk Lab clip.', code: 'not-a-clip' }); return true; }
          const name = `clip-${deskDebugStamp()}.ldc.gz`, packed = gzipSync(bytes);
          writeFileSync(join(dir, name), packed, { mode: 0o600 });
          const clips = deskDebugFiles(dir).clips;
          for (const old of clips.slice(0, Math.max(0, clips.length - DESK_DEBUG_KEEP.clips))) rmSync(join(dir, old), { force: true });
          json(200, { saved: true, name, bytes: bytes.length, stored: packed.length, clips: deskDebugFiles(dir).clips.length }); return true;
        }
        if (kind === 'replay') {
          const name = deskDebugFiles(dir).clips.at(-1);
          if (!name) { json(404, { error: 'No saved clip to replay.', code: 'no-clip' }); return true; }
          const bytes = gunzipSync(readFileSync(join(dir, name)));
          if (!isDeskClip(bytes)) { json(422, { error: 'That saved clip is not a Desk Lab clip.', code: 'not-a-clip' }); return true; }
          writeFileSync(join(await supervisor.exchangeDir(), DESK_CLIP_FILE), bytes, { mode: 0o600 });
          json(200, { ready: true, name, file: DESK_CLIP_FILE }); return true;
        }
        if (kind === 'clear') {
          const names = deskDebugFiles(dir).all;
          for (const n of names) rmSync(join(dir, n), { force: true, recursive: true });
          json(200, { cleared: names.length }); return true;
        }
        json(422, { error: 'kind must be snapshot, clip, replay or clear.', code: 'invalid' }); return true;
      } catch (e) { json(500, { error: String(e?.message ?? e), code: 'desk-debug-failed' }); return true; }
    }
    if (url.pathname === '/tai/native/gallery-shield/poll') {
      const ac = new AbortController(); res?.on?.('close', () => ac.abort());
      const w = url.searchParams.get('wait');   // R4: `wait=0` asks without holding the connection
      json(200, await shield.poll(ac.signal, w === null ? undefined : Math.max(0, Number(w) || 0))); return true;
    }
    if (url.pathname === '/tai/native/consent' && req.method === 'GET') { json(200, { capabilities: consent.state(), log: consent.log(), ...(consent.standingError() ? { standingError: consent.standingError() } : {}) }); return true; }
    if (url.pathname === '/tai/native/exchange') {
      const { body: up, error: upErr } = await readBoundedJson(req, 46 * 1024 * 1024);
      if (upErr) { json(413, { error: 'The image is too large (32 MB at most).' }); return true; }
      const m = /^data:image\/(png|jpeg|webp);base64,([A-Za-z0-9+/=]+)$/.exec(String(up?.dataUri ?? ''));
      if (!m) { json(422, { error: 'Only PNG, JPEG or WebP images.' }); return true; }
      const bytes = Buffer.from(m[2], 'base64');
      if (bytes.length > 32 * 1024 * 1024) { json(413, { error: 'The image is too large (32 MB at most).' }); return true; }
      const dir = await supervisor.exchangeDir();
      for (const f of readdirSync(dir)) { try { if (Date.now() - statSync(join(dir, f)).mtimeMs > 120000) rmSync(join(dir, f), { force: true }); } catch { /* gone */ } }
      const path = join(dir, `${randomBytes(9).toString('hex')}.${m[1] === 'jpeg' ? 'jpg' : m[1]}`);
      writeFileSync(path, bytes, { mode: 0o600 });
      json(200, { path, bytes: bytes.length }); return true;
    }
    if (url.pathname === '/tai/native/give-image') {
      // v6.8.8.2 R2 (Ty, 11-25): "Ask TIA" about a picture he dropped or chose. Nothing is captured: the page sends the
      // picture it shows him (JPEG or PNG), and it takes the same single-use slot, hash binding and expiry as a look, gated
      // on the brain that will receive it (lookReadyFor) and on his per-use go-ahead (consent `given-image`, his click).
      const { body, error: bodyErr } = await readBoundedJson(req, 9 * 1024 * 1024);   // read before the general 300 KB limit
      if (bodyErr) { json(413, { error: 'That picture is too large to show TIA.', code: 'too-large' }); return true; }
      if (body?.app !== 'senses') { json(422, { error: 'Pictures for TIA come through LocAI Senses.' }); return true; }
      if (!lookSink) { json(424, { error: 'This launcher has no picture slot; nothing was shown to TIA.', code: 'unsupported-model' }); return true; }
      const m = /^data:image\/(jpeg|png);base64,([A-Za-z0-9+/=]+)$/.exec(String(body?.dataUri ?? ''));
      if (!m) { json(422, { error: 'Only a JPEG or PNG picture can be shown to TIA.', code: 'invalid' }); return true; }
      const bytes = Buffer.from(m[2], 'base64');
      if (!bytes.length || bytes.length > LOOK_MAX_BYTES) { bytes.fill(0); json(413, { error: 'That picture is too large to show TIA.', code: 'too-large' }); return true; }
      // Nothing is captured, so no brain gates the hold unless the page names one; the turn that takes it picks the brain.
      const vision = body?.for === undefined ? { ready: true, brain: null } : await lookSink.ready(lookBrainOf(body.for));
      if (!vision.ready) { bytes.fill(0); json(409, { error: String(vision.reason ?? '').replace('nothing was captured', 'nothing was shown to TIA'), code: 'vision-not-ready' }); return true; }
      const consentRef = typeof body?.consentRef === 'string' ? body.consentRef.slice(0, 120) : null;
      const allowed = consent.authorize('imageSource', 'give', {}, consentRef);
      if (!allowed.ok) { bytes.fill(0); json(403, { error: allowed.error, code: allowed.code }); return true; }
      allowed.consume();
      const dim = (v) => (Number.isInteger(v) && v > 0 && v <= 20000 ? v : null);
      try {
        const held = lookSink.holdImage({ bytes, format: m[1], source: 'given', meta: { width: dim(body?.width), height: dim(body?.height) } });
        json(200, { ...held, source: 'given', width: dim(body?.width), height: dim(body?.height), bytes: bytes.length, captureMs: null, meanLuminance: null, luminanceSpread: null, kept: false, fixture: vision.fixture === true, ...(vision.brain ? { for: vision.brain } : {}) });
      } catch (e) { bytes.fill(0); json(422, { error: String(e?.message ?? e), code: 'invalid' }); }
      return true;
    }
    if (url.pathname === '/tai/native/save-markdown') {
      // v6.8.8.2 E3: TIA saves one Markdown file into the folder Ty approved (standing consent `save-folder`, scoped to it).
      // Only `.md`, only directly in that folder, never over an existing file (a free name is chosen: "Name (2).md").
      const { body, error: bodyErr } = await readBoundedJson(req, 2 * 1024 * 1024);
      if (bodyErr) { json(413, { error: 'That document is too large to save.', code: 'too-large' }); return true; }
      const allowed = consent.authorize('files', 'saveMarkdown', {}, null);
      if (!allowed.ok) { json(403, { error: allowed.error, code: allowed.code }); return true; }
      const folder = allowed.args?.scopes?.[0];
      const text = typeof body?.text === 'string' ? body.text : '';
      const base = String(body?.name ?? '').replace(/[\/:*?"<>|\u0000-\u001f]+/g, ' ').replace(/\s+/g, ' ').trim().replace(/\.md$/i, '').slice(0, 100) || 'TIA';
      if (!folder || !text.trim()) { json(422, { error: 'Nothing to save, or no folder chosen.', code: 'invalid' }); return true; }
      try {
        if (!statSync(folder).isDirectory()) throw Object.assign(new Error('The folder you chose is not there any more.'), { code: 'missing' });
        let name = `${base}.md`, n = 1, path = join(folder, name);
        for (;;) {
          try { writeFileSync(path, text, { flag: 'wx', mode: 0o644 }); break; }
          catch (e) { if (e?.code !== 'EEXIST' || ++n > 50) throw e; name = `${base} (${n}).md`; path = join(folder, name); }
        }
        allowed.consume();
        json(200, { ok: true, path, name, folder, bytes: Buffer.byteLength(text) });
      } catch (e) { json(e?.code === 'missing' || e?.code === 'ENOENT' ? 404 : 500, { error: String(e?.message ?? e).slice(0, 200), code: String(e?.code ?? 'error') }); }
      return true;
    }
    if (url.pathname === '/tai/native/receipts') { json(200, { receipts: supervisor.receipts() }); return true; }
    if (url.pathname === '/tai/native/capabilities') {
      if (url.searchParams.get('ensure') === '1') { for (const a of BACKGROUND_APPS) { try { await ready(a); } catch { /* reported per app below */ } } }
      if (url.searchParams.get('fresh') === '1') await Promise.all(APP_NAMES.filter(a => BACKGROUND_APPS.includes(a) || supervisor.status().apps[a]?.state === 'ready').map(a => supervisor.refreshCapabilities(a)));
      const apps = supervisor.status().apps;
      json(200, { apps: Object.fromEntries(Object.entries(apps).map(([a, s]) => [a, { state: s.state, lastError: s.lastError, modules: s.manifest ?? [] }])) });
      return true;
    }
    const { body, error } = await readBoundedJson(req, 300 * 1024);
    if (error) { json(400, { error: 'Bad or oversized request.' }); return true; }
    if (url.pathname === '/tai/native/shape/cancel') { json(200, shape.cancel()); return true; }
    if (url.pathname === '/tai/native/shape/scan') {
      if (!deskRuns) { json(403, { ok: false, error: 'Scanning works only while the Desk Lab is running.', code: 'desk-lab-off' }); return true; }
      const object = Number(body?.object), way = body?.way === 'context' ? 'context' : 'cutout';
      if (!Number.isInteger(object) || object < 0) { json(400, { ok: false, error: 'Say which object to scan.', code: 'invalid' }); return true; }
      const st = shape.status();
      if (!st.model.installed) { json(409, { ok: false, code: 'no-model', error: st.message, message: st.message }); return true; }
      if (st.running) { json(429, { ok: false, code: 'busy', error: 'Another scan is running.' }); return true; }
      const consentRef = typeof body?.consentRef === 'string' ? body.consentRef.slice(0, 120) : null;
      const allowed = consent.authorize('objectLift', 'scanInputs', { object, way }, consentRef, { taiCameraUse: taiCameraUse() });
      if (!allowed.ok) { json(403, { ok: false, error: allowed.error, code: allowed.code }); return true; }
      allowed.consume();
      try { await ready('senses'); } catch (e) { fail(e); return true; }
      let inputs = null, dir = null;
      try { dir = resolve(await supervisor.exchangeDir()); inputs = (await supervisor.invoke('senses', 'objectLift', 'scanInputs', allowed.args, { deadlineMs: 15000, consentRef })).result; } catch (e) { fail(e); return true; }
      const files = [inputs?.file, inputs?.mask].filter(n => typeof n === 'string' && SCAN_INPUT.test(n));
      try {
        if (inputs?.found !== true) { json(200, { ok: false, code: String(inputs?.reason ?? 'no-picture'), message: 'Desk memory has no picture of that object at rest.' }); return true; }
        if (!SCAN_INPUT.test(String(inputs.file)) || (inputs.mask != null && !SCAN_INPUT.test(String(inputs.mask)))) { json(502, { ok: false, code: 'bad-input', error: 'LocAI Senses handed over an unexpected file.' }); return true; }
        res.on('close', () => { if (!res.writableFinished) shape.cancel(); });   // the caller went away: stop, keep nothing
        const d = Number(body?.decimate), decimate = Number.isFinite(d) && d > 0 && d <= 1 ? d : SHAPE_DEFAULT_DECIMATE;
        let r = await shape.scan({ picture: join(dir, inputs.file), mask: inputs.mask ? join(dir, inputs.mask) : null, decimate });
        // v6.8.8.1 C5: the stage takes at most MAX_SHAPE_BYTES; a larger scan is deleted here and said plainly.
        if (r.ok && typeof r.file === 'string' && r.bytes > MAX_SHAPE_BYTES) { rmSync(shape.scratchPath?.(r.file) ?? join(dir, '.none'), { force: true }); r = { ok: false, code: 'too-large', message: `The scan was over ${MAX_SHAPE_BYTES / 1024 / 1024} MB, so it was not kept.`, bytes: r.bytes, wallMs: r.wallMs }; }
        json(200, { ...r, way, cutoutWidth: Number(inputs.width) || 0, cutoutHeight: Number(inputs.height) || 0, cutoutBytes: Number(inputs.bytes) || 0, stillWidth: Number(inputs.stillWidth) || 0, stillHeight: Number(inputs.stillHeight) || 0 });
      } finally { for (const n of files) rmSync(join(dir, n), { force: true }); }
      return true;
    }
    if (url.pathname === '/tai/native/smoke-file') {
      const dir = smokeDirFor(selfRoot);
      mkdirSync(dir, { recursive: true });
      for (const f of readdirSync(dir)) { try { if (Date.now() - statSync(join(dir, f)).mtimeMs > 3600000) rmSync(join(dir, f), { force: true }); } catch { /* gone */ } }
      const name = `locai-spotlight-smoke-${randomBytes(4).toString('hex')}.txt`;
      writeFileSync(join(dir, name), 'LocAI Spotlight smoke file. Safe to delete.\n');
      json(200, { dir, name }); return true;
    }
    if (url.pathname.startsWith('/tai/native/consent/')) {
      const cap = String(body?.capability ?? '');
      const r = url.pathname.endsWith('/arm') ? consent.arm(cap, { minutes: Number(body?.minutes), scopes: body?.scopes, accounts: body?.accounts, exclude: body?.exclude, standing: body?.standing === true })
        : url.pathname.endsWith('/keep-on') ? consent.keepOn(cap)
        : url.pathname.endsWith('/disarm') ? consent.disarm(cap)
        : url.pathname.endsWith('/grant') ? consent.grant(cap, { purpose: typeof body?.purpose === 'string' ? body.purpose : null, bind: body?.bind && typeof body.bind === 'object' ? body.bind : null })
        : { error: 'unknown consent route' };
      json(r.error ? 422 : 200, r); return true;
    }
    // v6.8.7 R3: the practice page opens in LocAI's separate practice Chrome (fixture mode only reports what it would do).
    if (url.pathname === '/tai/native/gallery-shield/state') { json(200, shield.report(body ?? {})); return true; }
    // browse-a probe: run the shield exactly as before a capture, capture nothing.
    if (url.pathname === '/tai/native/gallery-shield/check') { const before = shield.state(), t0 = Date.now(); const r = await shield.beforeCapture({ purpose: 'probe' }); shield.afterCapture(r.id); json(r.ok ? 200 : 423, { ...r, before: { open: before.open, unlocked: before.unlocked }, ms: Date.now() - t0 }); return true; }
    if (url.pathname === '/tai/native/browser/evidence') {
      try { json(200, await show.capture({ taskId: body?.taskId, purpose: ['before', 'after', 'outcome'].includes(body?.purpose) ? body.purpose : 'outcome', step: Number.isInteger(body?.step) ? body.step : 0 })); }
      catch (e) { json(e?.code === 'invalid' ? 422 : 503, { error: String(e?.message ?? e), code: e?.code ?? 'error' }); }
      return true;
    }
    // v6.8.7.1 D3: web search and fetch (Read tier, consent browser-read). The query and the addresses leave this Mac;
    // the text stays in the launcher's memory (30 minutes, 50 documents) and is handed back only to LocAI.
    if (url.pathname === '/tai/native/web/search' || url.pathname === '/tai/native/web/fetch' || url.pathname === '/tai/native/web/doc') {
      browserIdle.touch();
      if (url.pathname === '/tai/native/web/doc') { const d = web.getDoc(body?.docId); json(d ? 200 : 404, d ? { doc: d } : { error: 'That page is no longer in memory (30 minutes).', code: 'doc-expired' }); return true; }
      const stays = egress(); if (stays) { json(403, { error: stays, code: ZERO_EGRESS_CODE }); return true; }   // v6.8.8.13 s1 (Gate 0.3)
      const allowed = consent.authorize('browser', 'open', {}, null);
      if (!allowed.ok) { json(403, { error: allowed.error, code: allowed.code }); return true; }
      allowed.consume();
      const taskId = String(body?.taskId ?? '').slice(0, 100) || `web-${Date.now()}`;
      const ac = new AbortController(); res.on('close', () => { if (!res.writableFinished) ac.abort(); });
      show.start();
      try {
        if (url.pathname === '/tai/native/web/search') {
          const engines = Array.isArray(body?.engines) ? body.engines.filter(e => ENGINES[e]).slice(0, 4) : DEFAULT_ENGINE_ORDER;
          json(200, await web.search({ query: body?.query, taskId, engines, signal: ac.signal }));
        } else if (Array.isArray(body?.urls)) json(200, await web.fetchMany({ urls: body.urls.map(String), taskId, signal: ac.signal }));
        else json(200, { doc: await web.fetchPage({ url: String(body?.url ?? ''), taskId, signal: ac.signal }) });
      } catch (e) { json(e?.code && /refused|invalid|credentials/.test(e.code) ? 422 : 502, { error: String(e?.message ?? e), code: e?.code ?? 'error' }); }
      return true;
    }
    // v6.8.7.1 Gate 5: the host ended a browser task (done, stopped, taken over and abandoned): its approval ends now.
    if (url.pathname === '/tai/native/browser/end-task') { const n = consent.endTask(String(body?.taskId ?? '')); if (String(body?.taskId ?? '') === browserTask) browserTask = ''; json(200, { ended: n }); return true; }
    if (url.pathname === '/tai/native/browser/show') {
      try { const out = await supervisor.invoke('browser', 'browser', 'show', {}, { deadlineMs: 3000, launch: false }); json(200, out.result); }
      catch (e) { fail(e); }
      return true;
    }
    if (url.pathname === '/tai/native/practice-page') {
      if (fixture) { json(isPracticeUrl(body?.url) ? 200 : 422, isPracticeUrl(body?.url) ? { ok: true, opened: false, fixture: true } : { error: 'Only the local practice page can be opened here.' }); return true; }
      const r = await openPracticeChrome({ selfRoot, url: body?.url, platform });
      json(r.status, r.ok ? { ok: true, opened: true } : { error: r.error }); return true;
    }
    const app = String(body?.app ?? '');
    if (url.pathname === '/tai/native/build') { if (platform !== 'darwin' && !fixture) { json(424, { error: 'Native apps build only on macOS.' }); return true; } void build({ force: body?.force === true }); json(202, { ok: true, building: true }); return true; }
    if (!APP_NAMES.includes(app)) { json(422, { error: 'app must be voice, senses or browser.' }); return true; }
    if (url.pathname === '/tai/native/ensure') { try { json(200, await ready(app)); } catch (e) { fail(e); } return true; }
    if (url.pathname === '/tai/native/stop') { json(200, await supervisor.stop(app)); return true; }
    if (url.pathname === '/tai/native/smoke-restart') {
      const before = supervisor.status().apps[app];
      if (before.state !== 'ready') { json(409, { error: `${app} is not running.` }); return true; }
      const killedAt = Date.now();
      supervisor.killForTest(app);
      const deadline = killedAt + 35000;
      while (Date.now() < deadline) {
        await new Promise(r => setTimeout(r, 100));
        const s = supervisor.status().apps[app];
        if (s.state === 'ready' && s.pid && s.pid !== before.pid) { json(200, { ok: true, restartedInMs: Date.now() - killedAt, oldPid: before.pid, newPid: s.pid, restarts: s.restarts }); return true; }
        if (s.state === 'failed') break;
      }
      json(503, { ok: false, error: supervisor.status().apps[app].lastError ?? 'No restart within 35 s.' }); return true;
    }
    if (url.pathname === '/tai/native/invoke') {
      const module = String(body?.module ?? ''), op = String(body?.op ?? '');
      // v6.8.8 P0: a picture handed to Apple through the exchange directory (appleModel.respondImage `image.path`) is
      // deleted when this request closes, on every path (refused, failed or answered). LocAI Senses deletes it on read.
      if (app === 'senses' && module === 'appleModel' && op === 'respondImage' && typeof body?.args?.image?.path === 'string') {
        const pic = resolve(body.args.image.path);
        res.on('close', () => { void supervisor.exchangeDir().then(dir => { if (dirname(pic) === resolve(dir)) rmSync(pic, { force: true }); }).catch(() => undefined); });
      }
      if (app === 'browser') browserIdle.touch();
      const refused = policy(app, module, op);
      if (refused) { json(403, { error: refused, code: 'policy' }); return true; }
      // A look capture leaves LocAI Senses only through /tai/native/look, which hands it straight to Qwen.
      if (module === 'imageSource' && op === 'look') { json(403, { error: 'A look is taken only through Test Lab → Look.', code: 'policy' }); return true; }
      // v6.8.8.1 Gate A: a scan's inputs leave LocAI Senses only through /tai/native/shape/scan, which deletes them.
      if (module === 'objectLift' && op === 'scanInputs') { json(403, { error: 'A scan is started only through the scan route.', code: 'policy' }); return true; }
      const stays = sendsOut(module, op, body?.args) ? egress() : null;   // v6.8.8.13 s1 (Gate 0.3)
      if (stays) { json(403, { error: stays, code: ZERO_EGRESS_CODE }); return true; }
      // v6.8.7.1 D2: LocAI Browser's address rules, checked here first so a refused address never reaches the app.
      if (app === 'browser' && (op === 'open' || op === 'navigate')) {
        const c = checkBrowserUrl(body?.args?.url, { allowLoopback: envValue('LOCAI_BROWSER_FIXTURES') === '1' });
        if (!c.ok) { json(422, { error: c.reason, code: c.code }); return true; }
        // v6.8.7.1 Gate 5: a new browser task ends the previous task's Interact approval.
        if (op === 'open') { const t = String(body?.args?.taskId ?? ''); if (browserTask && t !== browserTask) consent.endTask(browserTask); browserTask = t; }
        show.start();   // the live view follows the page from its first load
      }
      if (app === 'browser' && op === 'close' && browserTask) { consent.endTask(browserTask); browserTask = ''; }
      try { await ready(app); } catch (e) { fail(e); return true; }
      const consentRef = typeof body?.consentRef === 'string' ? body.consentRef.slice(0, 120) : null;
      if (module === 'objectLift' && (op === 'lift' || op === 'standby') && !deskRuns) { json(403, { error: 'Lifting an object works only while the Desk Lab is running.', code: 'desk-lab-off' }); return true; }
      if (module === 'handPose' && op === 'desk' && !deskRuns) { json(403, { error: "The Desk Lab isn't running.", code: 'desk-lab-off' }); return true; }
      const allowed = consent.authorize(module, op, body?.args ?? {}, consentRef, { taiCameraUse: taiCameraUse() });
      if (!allowed.ok) { json(403, { error: allowed.error, code: allowed.code }); return true; }
      let shieldId = null;
      if (isScreenCapture(module, op, allowed.args)) { const sh = await shield.beforeCapture({ purpose: `${module}.${op}` }); if (!sh.ok) { shield.afterCapture(sh.id); json(423, { error: sh.error, code: sh.code }); return true; } shieldId = sh.id; }
      allowed.consume();
      const ac = new AbortController();
      res.on('close', () => { if (!res.writableFinished) ac.abort(); });
      const deskPreview = module === 'handPose' && op === 'track' && allowed.args?.preview === true;
      if (deskPreview) deskPreviewRuns++;
      // v6.8.7.3 D9: a replayed clip is a Desk Lab run like the camera's (lifts work during it and are dropped after).
      const deskReplay = module === 'handPose' && op === 'replay', deskRun = module === 'handPose' && (op === 'track' || deskReplay);
      if (deskRun) deskRuns++;
      res.writeHead(200, { 'Content-Type': 'application/x-ndjson', 'Cache-Control': 'no-store', 'X-Accel-Buffering': 'no' });
      res.flushHeaders?.();
      const line = (o) => { if (!res.writableEnded) res.write(JSON.stringify(o) + '\n'); };
      try {
        // v6.8.7.3 D7: a lifted cut-out is larger than one broker frame, so LocAI Senses sends it ahead in pieces. They are
        // joined here (memory only, bounded) and never forwarded as a stream.
        const lifting = module === 'objectLift' && op === 'lift', pieces = []; let pieceChars = 0;
        const onChunk = lifting
          ? (chunk) => { if (typeof chunk?.cutout === 'string' && (pieceChars += chunk.cutout.length) <= LIFT_MAX_BASE64) pieces.push(chunk.cutout); }
          : (chunk, seq) => line({ t: 'stream', seq, chunk });
        const out = await supervisor.invoke(app, module, op, allowed.args, { deadlineMs: body?.deadlineMs, consentRef, signal: ac.signal, onChunk });
        // `boxOnly` (the Desk Lab's border around what it found): no picture is made, so there is nothing to join or remember.
        if (lifting && out.result?.found === true && typeof out.result.cutout !== 'string' && allowed.args?.boxOnly !== true) {
          if (pieceChars > LIFT_MAX_BASE64 || pieces.length !== Number(out.result.cutoutPieces)) throw Object.assign(new Error('The cut-out did not arrive whole.'), { code: 'lift-incomplete' });
          out.result.cutout = pieces.join('');
        }
        if ((module === 'calendar' || module === 'reminders') && op === 'requestAccess') await supervisor.refreshCapabilities(app);   // the permission just changed
        if (module === 'objectLift' && op === 'lift' && out.result?.found === true && typeof out.result.cutout === 'string' && deskRuns) {
          const bytes = Buffer.from(out.result.cutout, 'base64'), sha256 = createHash('sha256').update(bytes).digest('hex');
          lifts.delete(sha256); lifts.set(sha256, { bytes, width: Number(out.result.width) || null, height: Number(out.result.height) || null });
          while (lifts.size > LIFT_KEEP) { const [oldest, l] = lifts.entries().next().value; l.bytes.fill(0); lifts.delete(oldest); }
          out.result.sha256 = sha256;
        }
        line({ t: 'result', result: out.result, receipt: out.receipt });
      } catch (e) { line({ t: 'error', code: e?.code ?? 'error', message: String(e?.message ?? e), receipt: e?.receipt ?? null }); }
      finally {
        if (deskRun && --deskRuns === 0) { dropLifts(); void supervisor.invoke(app, 'objectLift', 'release', {}, { deadlineMs: 4000 }).catch(() => undefined); shape.clearScratch?.(); }   // the close-up camera never outlives the run; v6.8.8.1 C5: nor do scans that were not kept
        shield.afterCapture(shieldId);   // the capture is over: a Gallery hidden with no PIN comes back
        if (deskReplay && !deskRuns) { try { rmSync(join(await supervisor.exchangeDir(), DESK_CLIP_FILE), { force: true }); } catch { /* gone */ } }   // the replay's copy goes with it
        if (deskPreview && --deskPreviewRuns === 0) { try { const dir = await supervisor.exchangeDir(); for (const f of [DESK_PREVIEW_FILE, 'desk-preview.tmp']) rmSync(join(dir, f), { force: true }); } catch { /* gone */ } }
      }
      res.end();
      return true;
    }
    if (url.pathname === '/tai/native/lift-look') {
      // v6.8.7.3 D7: the owner enlarged a replica. The cut-out LocAI Senses made for that lift (named by its SHA-256) goes
      // into the local model's single-use slot, exactly as a look's still does; the page then confirms the hash of what it
      // shows before the model can receive it. Nothing is captured here, and bytes the page supplies are never accepted.
      if (app !== 'senses') { json(422, { error: 'Looks come from LocAI Senses.' }); return true; }
      if (!lookSink) { json(424, { error: 'This launcher has no local vision model; nothing was shown to TIA.', code: 'unsupported-model' }); return true; }
      const sha256 = String(body?.sha256 ?? ''), lift = /^[0-9a-f]{64}$/.test(sha256) ? lifts.get(sha256) : null;
      if (!deskRuns || !lift) { json(410, { error: 'That object is no longer on the stage; nothing was shown to TIA.', code: 'lift-gone' }); return true; }
      if (lift.bytes.length > LOOK_MAX_BYTES) { json(413, { error: 'That cut-out is too large to show TIA.', code: 'too-large' }); return true; }
      const vision = await lookSink.ready(lookBrainOf(body?.for));   // v6.8.8.2 R1: the brain that will receive it
      if (!vision.ready) { json(409, { error: vision.reason, code: 'vision-not-ready' }); return true; }
      const consentRef = typeof body?.consentRef === 'string' ? body.consentRef.slice(0, 120) : null;
      const allowed = consent.authorize('objectLift', 'look', {}, consentRef, { taiCameraUse: taiCameraUse() });
      if (!allowed.ok) { json(403, { error: allowed.error, code: allowed.code }); return true; }
      allowed.consume();
      try {
        const held = lookSink.holdImage({ bytes: Buffer.from(lift.bytes), format: 'png', source: 'camera', meta: { width: lift.width, height: lift.height } });
        json(200, { ...held, source: 'camera', width: lift.width, height: lift.height, bytes: lift.bytes.length, kept: false, fixture: vision.fixture === true, for: vision.brain ?? 'qwen' });
      } catch (e) { json(422, { error: String(e?.message ?? e), code: 'invalid' }); }
      return true;
    }
    if (url.pathname === '/tai/native/look') {
      const ac = new AbortController();
      res.on('close', () => { if (!res.writableFinished) ac.abort(); });
      if (app !== 'senses') { json(422, { error: 'Looks come from LocAI Senses.' }); return true; }
      if (!lookSink) { json(424, { error: 'This launcher has no local vision model; nothing was captured.', code: 'unsupported-model' }); return true; }
      const source = String(body?.source ?? '');
      if (source !== 'camera' && source !== 'screen') { json(422, { error: 'Choose the camera or a screen capture.' }); return true; }
      const vision = await lookSink.ready(lookBrainOf(body?.for));   // v6.8.8.2 R1: the brain that will receive it
      if (ac.signal.aborted) return true;
      if (!vision.ready) { json(409, { error: vision.reason, code: 'vision-not-ready' }); return true; }
      const args = source === 'camera'
        // v6.8.8.2 Gate F (F3.2): `warm` (a second capture after an empty frame) lets the camera deliver LOOK_WARM_FRAMES frames
        // and keeps the last; the first frames after a camera opens are often dark.
        ? { source, ...(typeof body?.deviceId === 'string' && body.deviceId.length <= 200 ? { deviceId: body.deviceId } : {}), ...(body?.warm === true ? { warmFrames: LOOK_WARM_FRAMES } : {}) }
        : { source, target: String(body?.target ?? '').slice(0, 40) };
      const consentRef = typeof body?.consentRef === 'string' ? body.consentRef.slice(0, 120) : null;
      // As /invoke does: start LocAI Senses first, so its camera policy is known before the ledger decides.
      try { await ready(app); } catch (e) { fail(e); return true; }
      if (ac.signal.aborted) return true;
      const allowed = consent.authorize('imageSource', 'look', args, consentRef, { taiCameraUse: taiCameraUse() });
      if (!allowed.ok) { json(403, { error: allowed.error, code: allowed.code }); return true; }
      let shieldId = null;
      if (isScreenCapture('imageSource', 'look', args)) { const sh = await shield.beforeCapture({ purpose: 'imageSource.look' }); if (!sh.ok) { shield.afterCapture(sh.id); json(423, { error: sh.error, code: sh.code }); return true; } shieldId = sh.id; }
      allowed.consume();
      let out, path = null;
      try {
        out = await supervisor.invoke(app, 'imageSource', 'look', allowed.args, { deadlineMs: 20000, consentRef, signal: ac.signal });
        const handle = String(out.result?.handle ?? '');
        if (!LOOK_HANDLE.test(handle)) throw Object.assign(new Error('LocAI Senses returned no usable capture.'), { code: 'invalid' });
        path = join(await supervisor.exchangeDir(), handle);
        const st = lstatSync(path);
        if (!st.isFile() || st.size < 1 || st.size > LOOK_MAX_BYTES) throw Object.assign(new Error('The capture was not a bounded image file.'), { code: 'invalid' });
        const bytes = readFileSync(path);
        rmSync(path, { force: true }); path = null;
        if (ac.signal.aborted) { bytes.fill(0); return true; }
        const held = lookSink.holdImage({ bytes, format: 'jpeg', source, meta: { width: out.result.width, height: out.result.height } });
        const r = out.result;
        json(200, { ...held, preview: `data:image/jpeg;base64,${bytes.toString('base64')}`, source, width: r.width, height: r.height, bytes: bytes.length, captureMs: r.captureMs ?? null,
          ...(source === 'camera' ? { cameraStopped: r.cameraStopped === true } : { target: args.target }),
          meanLuminance: r.meanLuminance ?? null, luminanceSpread: r.luminanceSpread ?? null, ...(lookGeometry(r.geometry) ? { geometry: lookGeometry(r.geometry) } : {}), kept: false, fixture: vision.fixture === true, for: vision.brain ?? 'qwen', receipt: out.receipt });
      } catch (e) {
        // App refusals and denials (permission off, policy) are 403; a bad capture 422; everything else is unavailable.
        const code = String(e?.code ?? 'error');
        json(code === 'refused' || code === 'permission' || code === 'denied' ? 403 : code === 'invalid' ? 422 : 503, { error: String(e?.message ?? e), code, receipt: e?.receipt ?? null });
      } finally { if (path) rmSync(path, { force: true }); shield.afterCapture(shieldId); }
      return true;
    }
    json(404, { error: 'unknown native route' }); return true;
  }

  return { handle, status, build, ready, supervisor, policy, consent, mode, shield, show, web, shape, shutdown: () => { consent.disarmAll(); show.stop(); browserIdle.dispose(); shape.cancel(); return supervisor.shutdown(); } };
}
