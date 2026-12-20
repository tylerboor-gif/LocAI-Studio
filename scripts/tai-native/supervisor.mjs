// ── scripts/tai-native/supervisor.mjs (v6.8.5 M1) — the launcher side of TAI's native broker ──
//
// Owns the Unix socket both native apps connect to, launches them (LaunchServices on the Mac, the fixture broker
// in tests), checks each launch's one-time token and protocol version, sends a 1-second heartbeat, restarts a
// crashed or silent app with backoff, and turns every call into exactly one result or typed error with a receipt.
//
//   socket   <short 0700 dir under $TMPDIR>/b.sock   (path kept under 104 bytes; /tmp fallback)
//   token    <dir>/<app>-<n>.token, mode 0600, deleted after the handshake
//   frames   newline-delimited JSON, 1 MiB cap each way; an oversize inbound frame closes that connection
//
// Fail closed: a version mismatch or a bad token is refused and never retried silently; an app that keeps
// crashing is marked failed with the reason. Honest limit: any process running as the owner can reach the socket.
import { createServer } from 'node:net';
import { spawn, execFile } from 'node:child_process';
import { randomBytes, timingSafeEqual } from 'node:crypto';
import { mkdtempSync, writeFileSync, rmSync, chmodSync, existsSync, mkdirSync } from 'node:fs';
import { tmpdir, constants as osConstants } from 'node:os';
import { join } from 'node:path';
import { bundlePath, nativeDirFor, APPS } from './build.mjs';
import { crashReportSince, exitRecord, CRASH_REPORT_DIR } from './exit-record.mjs';
import { HEARTBEAT_MS, HEARTBEAT_TIMEOUT_MS, MAIN_STUCK_MS, SILENCE_KILL_MS, mainLagOf, isStuck, tickLateMs } from './heartbeat.mjs';   // v6.8.8.9 s6 (0.1, 0.2), s7 (V1)

export const PROTOCOL = 'locai-broker/1';
export const MAX_FRAME = 1 << 20;
export const MAX_ARGS_BYTES = 256 * 1024;
export const MAX_IN_FLIGHT = 32;
export const DEFAULT_DEADLINE_MS = 15000;
export const MAX_DEADLINE_MS = 120000;
/** v6.8.6 Gate A: a shortcut run may take up to 300 s (its own deadline), plus 10 s for the runner to report. */
export const MODULE_MAX_DEADLINE_MS = Object.freeze({ shortcuts: 310000, handPose: 600000 });   // v6.8.6.6: a Desk Lab run streams for up to 10 minutes
export const DEADLINE_GRACE_MS = 1500;
/* v6.8.8.9 s6 (0.1, 0.2): the heartbeat's bounds live in heartbeat.mjs (the stand-in app reads the same file). */
export { HEARTBEAT_MS, HEARTBEAT_TIMEOUT_MS, MAIN_STUCK_MS, SILENCE_KILL_MS };
export const HELLO_TIMEOUT_MS = 15000;
export const BACKOFF = Object.freeze({ initialMs: 500, maxMs: 30000, resetAfterMs: 60000, maxRestarts: 6, windowMs: 120000 });
export const SOCKET_PATH_LIMIT = 104;
export const APP_NAMES = Object.freeze(['voice', 'senses', 'browser']);
/** v6.8.7.1: the two background helpers. LocAI Browser is a windowed app started only when TAI opens a page. */
export const BACKGROUND_APPS = Object.freeze(['voice', 'senses']);

/** Splits a byte stream into JSON frames; an over-cap frame calls onOverflow and stops. Exported for tests. */
export function createFrameReader(maxBytes, onFrame, onOverflow, onBadJson = () => {}) {
  let pending = Buffer.alloc(0), dead = false;
  return (chunk) => {
    if (dead) return;
    pending = Buffer.concat([pending, chunk]);
    let nl;
    while ((nl = pending.indexOf(0x0a)) !== -1) {
      const line = pending.subarray(0, nl);
      pending = pending.subarray(nl + 1);
      if (line.length > maxBytes) { dead = true; onOverflow(line.length); return; }
      if (!line.length) continue;
      let frame;
      try { frame = JSON.parse(line.toString('utf8')); } catch { onBadJson(); continue; }
      if (frame && typeof frame === 'object' && !Array.isArray(frame)) onFrame(frame);
    }
    if (pending.length > maxBytes) { dead = true; onOverflow(pending.length); }
  };
}

export const encodeFrame = (obj) => {
  const line = JSON.stringify(obj);
  if (Buffer.byteLength(line) >= MAX_FRAME) throw Object.assign(new Error('Frame exceeds the 1 MiB cap.'), { code: 'frame-too-large' });
  return line + '\n';
};

export class NativeError extends Error {
  constructor(code, message, receipt = null) { super(message); this.code = code; this.receipt = receipt; }
}

/** Short private directory for the socket and token files. */
export function makeSocketDir(root = tmpdir()) {
  let dir = mkdtempSync(join(root, 'lb-'));
  if (join(dir, 'b.sock').length >= SOCKET_PATH_LIMIT) { rmSync(dir, { recursive: true, force: true }); dir = mkdtempSync('/tmp/lb-'); }
  chmodSync(dir, 0o700);
  return dir;
}

export function createNativeSupervisor({
  selfRoot, mode = 'native', log = () => {}, now = () => Date.now(), tmpRoot = tmpdir(),
  launchImpl = null, fixtureArgs = [], heartbeatMs = HEARTBEAT_MS, heartbeatTimeoutMs = HEARTBEAT_TIMEOUT_MS, mainStuckMs = MAIN_STUCK_MS,
  /* v6.8.8.9 s7 (V1, V2): `heartbeatTimeoutMs` is now the silence worth recording; `silenceKillMs` the one silence that ends an
     app (heartbeat.mjs SILENCE_KILL_MS, 30 s). */
  silenceKillMs = SILENCE_KILL_MS,
  helloTimeoutMs = HELLO_TIMEOUT_MS, backoff = BACKOFF, platform = process.platform, crashReportDir = CRASH_REPORT_DIR,
  browserLoopback = false,
  /* v6.8.8.6 session 6B (E5): LocAI Browser honours a step the host calls `commit` only when its own launcher started it for
     the booking service (`--commit-presses 1`). The launch argument is set by the process that starts the app; nothing a
     caller sends over the socket can set it. The launcher's main supervisor (the app's ordinary route: search this site,
     open a page, interact) never passes it. */
  browserCommit = false,
} = {}) {
  let dir = null, server = null, listening = null, seq = 0, launchSeq = 0;
  const apps = new Map();          // name → state
  const calls = new Map();         // id → pending call
  const receipts = [];             // ring of the last 200 receipts
  const eventListeners = new Set(), receiptListeners = new Set(), stateListeners = new Set(), silenceListeners = new Set();

  const appState = (name) => {
    if (!APP_NAMES.includes(name)) throw new NativeError('unknown-app', `No native app named ${name}.`);
    if (!apps.has(name)) apps.set(name, { name, state: 'stopped', pid: null, conn: null, manifest: null, hello: null, restarts: [], backoffMs: backoff.initialMs, lastError: null, lastPongAt: null, lastPingAt: null, readySince: null, token: null, tokenFile: null, waiters: [], intentional: false, launchingPid: null, restartTimer: null, heartbeat: null, launchedAt: null, rttMs: null, exits: [], heartbeatKilled: false, childExit: null, mainLagMs: null, maxMainLagMs: null, stuckKilled: null, silences: [], quietFrom: null, silenceLoopLagMs: 0, loopLagMs: null, maxLoopLagMs: null });
    return apps.get(name);
  };
  const notify = (s) => { for (const fn of [...stateListeners]) { try { fn(publicState(s)); } catch { /* listener */ } } };
  const setState = (s, state, lastError) => { s.state = state; if (lastError !== undefined) s.lastError = lastError; notify(s); };
  const settle = (s, err = null) => { for (const w of s.waiters.splice(0)) err ? w.reject(err) : w.resolve(); };
  const waitReady = (s) => new Promise((resolve, reject) => s.waiters.push({ resolve, reject }));

  function record(receipt) {
    receipts.push(receipt); if (receipts.length > 200) receipts.shift();
    for (const fn of [...receiptListeners]) { try { fn(receipt); } catch { /* listener */ } }
  }
  /** Receipt the launcher writes itself when the app never answered (timeout, crash, refusal). */
  const launcherReceipt = (call, resultClass, extra = {}) => ({
    callId: call.id, module: call.module, op: call.op, startedAt: call.startedAt, endedAt: now(), ms: now() - call.startedAt,
    osBuild: apps.get(call.app)?.hello?.os?.build ?? 'Unknown', resultClass, app: call.app, consentRef: call.consentRef ?? null,
    metering: 'not-metered', writtenBy: 'launcher', ...extra,
  });

  async function ensureServer() {
    if (listening) return listening;
    dir = makeSocketDir(tmpRoot);
    mkdirSync(join(dir, 'x'), { mode: 0o700 }); chmodSync(join(dir, 'x'), 0o700);   // v6.8.5 M6: exchange directory for large inputs
    const socketPath = join(dir, 'b.sock');
    server = createServer((sock) => accept(sock));
    listening = new Promise((resolve, reject) => { server.once('error', reject); server.listen(socketPath, () => { chmodSync(socketPath, 0o600); resolve(socketPath); }); });
    return listening;
  }

  function accept(sock) {
    let owner = null;
    const helloTimer = setTimeout(() => { if (!owner) sock.destroy(); }, 5000);
    const send = (obj) => { try { if (!sock.destroyed) sock.write(encodeFrame(obj)); } catch (e) { log(`[tai-native] send refused: ${e.message}`); } };
    const reader = createFrameReader(MAX_FRAME, (f) => {
      if (!owner) {
        if (f.t !== 'hello') { sock.destroy(); return; }
        if (f.protocol !== PROTOCOL) {
          send({ t: 'error', code: 'version-mismatch', message: `Launcher speaks ${PROTOCOL}; app sent ${String(f.protocol).slice(0, 40)}.` });
          const s = APP_NAMES.includes(f.app) ? appState(f.app) : null;
          if (s) { s.intentional = true; setState(s, 'failed', `Protocol version mismatch: the app sent ${String(f.protocol).slice(0, 40)}, LocAI needs ${PROTOCOL}. Rebuild the native apps.`); settle(s, new NativeError('version-mismatch', s.lastError)); }
          sock.end(); return;
        }
        const s = APP_NAMES.includes(f.app) ? appState(f.app) : null;
        const given = Buffer.from(String(f.token ?? '')), want = Buffer.from(s?.token ?? '');
        if (!s || !s.token || given.length !== want.length || !timingSafeEqual(given, want)) { send({ t: 'error', code: 'unauthorized', message: 'Unknown launch token.' }); sock.end(); return; }
        clearTimeout(helloTimer);
        owner = s;
        if (s.conn && s.conn !== sock) s.conn.destroy();
        s.conn = sock; s.token = null; s.pid = Number.isInteger(f.pid) ? f.pid : null; s.launchingPid = null;
        s.hello = { build: f.build ?? null, os: f.os ?? null };
        try { if (s.tokenFile) rmSync(s.tokenFile, { force: true }); } catch { /* gone */ }
        s.lastPongAt = now();
        send({ t: 'welcome', protocol: PROTOCOL });
        return;
      }
      onFrame(owner, f);
    }, (size) => {
      log(`[tai-native] ${owner?.name ?? 'unknown'} sent a frame over 1 MiB (${size} bytes); closing that connection`);
      if (owner) owner.lastError = `Protocol violation: inbound frame of ${size} bytes exceeds the 1 MiB cap.`;
      sock.destroy();
    });
    sock.on('data', reader);
    sock.on('error', () => { /* close follows */ });
    sock.on('close', () => { clearTimeout(helloTimer); if (owner && owner.conn === sock) onClosed(owner); });
  }

  function onFrame(s, f) {
    switch (f.t) {
      case 'capabilities':
        s.manifest = Array.isArray(f.modules) ? f.modules : [];
        if (s.state !== 'ready') { s.readySince = now(); setState(s, 'ready', null); startHeartbeat(s); }
        settle(s); notify(s);
        return;
      case 'pong': {
        const gap = s.lastPongAt != null ? now() - s.lastPongAt : 0;
        s.lastPongAt = now(); s.quietFrom = s.lastPongAt; if (s.lastPingAt) s.rttMs = now() - s.lastPingAt;
        /* 0.1: how long since the app's main thread last ran (answered off the main thread, so a busy one still answers). */
        const lag = mainLagOf(f);
        if (lag != null) { s.mainLagMs = lag; s.maxMainLagMs = Math.max(s.maxMainLagMs ?? 0, lag); }
        /* v6.8.8.9 s7 (V2): a silence longer than `heartbeatTimeoutMs` that ended without a kill is kept, with what says which
           side stalled: the app's main-thread lag at its pong and the launcher's own loop lateness during it. Numbers only. */
        if (gap > heartbeatTimeoutMs) noteSilence(s, { at: s.lastPongAt, ms: Math.round(gap), mainLagMs: lag, loopLagMs: s.silenceLoopLagMs || 0 });
        s.silenceLoopLagMs = 0;
        return;
      }
      case 'event':
        for (const fn of [...eventListeners]) { try { fn({ app: s.name, module: String(f.module ?? ''), event: f.event ?? {} }); } catch { /* listener */ } }
        return;
      case 'stream': {
        const c = calls.get(f.id); if (!c || c.app !== s.name) return;
        try { c.onChunk?.(f.chunk, f.seq); } catch { /* consumer */ }
        return;
      }
      case 'result': {
        const c = calls.get(f.id); if (!c || c.app !== s.name) return;
        finish(c, null, { result: f.result ?? {}, receipt: { ...(f.receipt ?? launcherReceipt(c, 'ok')), roundTripMs: now() - c.startedAt } });
        return;
      }
      case 'error': {
        const c = f.id ? calls.get(f.id) : null;
        if (!c) { if (f.code) log(`[tai-native] ${s.name}: ${f.code} ${String(f.message ?? '').slice(0, 200)}`); return; }
        const receipt = { ...(f.receipt ?? launcherReceipt(c, 'error')), roundTripMs: now() - c.startedAt };
        finish(c, new NativeError(String(f.code ?? 'error'), String(f.message ?? 'Native call failed.'), receipt));
        return;
      }
      default: return;
    }
  }

  function finish(c, err, value) {
    if (!calls.has(c.id)) return;
    calls.delete(c.id); clearTimeout(c.timer); c.signal?.removeEventListener?.('abort', c.onAbort);
    if (c.keep !== false) record(err ? err.receipt : value.receipt);
    if (err) c.reject(err); else c.resolve(value);
  }

  /** V2: one silence that ended without a kill (the last 10 per app); listeners may add the memory reading to it. */
  function noteSilence(s, silence) {
    s.silences.push(silence); if (s.silences.length > 10) s.silences.shift();
    for (const fn of [...silenceListeners]) { try { fn({ app: s.name, silence }); } catch { /* listener */ } }
  }

  function startHeartbeat(s) {
    clearInterval(s.heartbeat);
    let n = 0, lastTickAt = now();
    s.quietFrom = s.lastPongAt ?? now(); s.silenceLoopLagMs = 0;
    s.heartbeat = setInterval(() => {
      /* v6.8.8.9 s7 (V1): a tick that itself fired late (the launcher's own loop stalled) does not count the time before it as
         the app's silence: the app could not be pinged, nor its pong read, while the launcher stood still. Its lateness is
         kept (`loopLagMs`). */
      const tickAt = now(), late = tickLateMs(tickAt - lastTickAt, heartbeatMs); lastTickAt = tickAt;
      if (late > 0) { s.loopLagMs = late; s.maxLoopLagMs = Math.max(s.maxLoopLagMs ?? 0, late); s.silenceLoopLagMs = Math.max(s.silenceLoopLagMs, late); s.quietFrom = Math.max(s.quietFrom ?? 0, tickAt); }
      if (!s.conn || s.conn.destroyed) return;
      /* 0.2: "stopped" and "stuck" are two things. Pongs that keep coming with a main thread that has not run for
         MAIN_STUCK_MS: the app is stuck, and it is ended with cause `stuck` and the lag on its exit record. */
      if (isStuck(s.mainLagMs, mainStuckMs)) {
        log(`[tai-native] ${s.name}'s main thread has not run for ${s.mainLagMs} ms; ending it`);
        s.lastError = `Its main thread did not run for ${Math.round(s.mainLagMs / 1000)} s.`;
        s.stuckKilled = { mainLagMs: s.mainLagMs };
        if (s.pid) { try { process.kill(s.pid, 'SIGKILL'); } catch { /* gone */ } }
        s.conn.destroy(); return;
      }
      /* V1: silence under `silenceKillMs` (30 s) is never a kill; a process that exits or a socket that closes is still ended
         and restarted at once (onClosed). */
      if (now() - (s.quietFrom ?? s.lastPongAt ?? 0) > silenceKillMs) {
        log(`[tai-native] ${s.name} missed heartbeats for ${now() - s.lastPongAt} ms; restarting it`);
        s.lastError = `No heartbeat for ${now() - s.lastPongAt} ms.`;
        s.heartbeatKilled = true;   // v6.8.7 R3: recorded on the exit
        if (s.pid) { try { process.kill(s.pid, 'SIGKILL'); } catch { /* gone */ } }
        s.conn.destroy(); return;
      }
      s.lastPingAt = now();
      try { s.conn.write(encodeFrame({ t: 'ping', seq: ++n })); } catch { /* close follows */ }
      if (s.readySince && now() - s.readySince > backoff.resetAfterMs) s.backoffMs = backoff.initialMs;
    }, heartbeatMs);
  }

  function onClosed(s) {
    // v6.8.7 R3: why it exited (numbers only). A fixture child reports its own code/signal; LaunchServices apps cannot.
    s.exits.push(exitRecord({ at: now(), launchedAt: s.launchedAt, byHeartbeat: s.heartbeatKilled, byLocAI: s.intentional, exitCode: s.childExit?.code, signal: s.childExit?.signal,
      byStuck: !!s.stuckKilled, mainLagMs: s.stuckKilled?.mainLagMs ?? s.mainLagMs, maxMainLagMs: s.maxMainLagMs }));
    if (s.exits.length > 10) s.exits.shift();
    s.heartbeatKilled = false; s.childExit = null; s.stuckKilled = null; s.mainLagMs = null;
    clearInterval(s.heartbeat); s.heartbeat = null; s.conn = null; s.pid = null;
    for (const c of [...calls.values()]) if (c.app === s.name) finish(c, new NativeError('broker-exited', `LocAI ${s.name} stopped before answering.`, launcherReceipt(c, 'error')));
    if (s.intentional || s.state === 'failed') { if (s.state !== 'failed') setState(s, 'stopped'); s.intentional = false; return; }
    scheduleRestart(s, s.lastError ?? 'The app exited.');
  }

  function scheduleRestart(s, reason) {
    const t = now();
    s.restarts = s.restarts.filter(x => t - x < backoff.windowMs);
    if (s.restarts.length >= backoff.maxRestarts) {
      setState(s, 'failed', `Stopped restarting after ${s.restarts.length} restarts in ${Math.round(backoff.windowMs / 1000)} s. Last reason: ${reason}`);
      settle(s, new NativeError('restart-limit', s.lastError)); return;
    }
    s.restarts.push(t);
    const delay = s.backoffMs; s.backoffMs = Math.min(backoff.maxMs, s.backoffMs * 2);
    setState(s, 'restarting', reason);
    log(`[tai-native] restarting ${s.name} in ${delay} ms (${reason})`);
    clearTimeout(s.restartTimer);
    s.restartTimer = setTimeout(() => { launch(s).catch((e) => { log(`[tai-native] relaunch of ${s.name} failed: ${e.message}`); }); }, delay);
  }

  function defaultLaunch(app, { socket, tokenFile }) {
    // v6.8.7.1: LocAI Browser may load loopback http only when started for the fixture pages (browser-sim, tests).
    const args = ['--socket', socket, '--token-file', tokenFile, '--app', app, ...(app === 'browser' && browserLoopback ? ['--allow-loopback', '1'] : []), ...(app === 'browser' && browserCommit ? ['--commit-presses', '1'] : [])];
    if (mode === 'fixture') {
      const child = spawn(process.execPath, [join(nativeDirFor(selfRoot), 'fixture-broker.mjs'), ...args, ...fixtureArgs], { stdio: ['ignore', 'ignore', 'pipe'], env: { PATH: process.env.PATH, HOME: process.env.HOME } });
      child.stderr.on('data', (d) => log(`[tai-native:fixture] ${String(d).trim().slice(0, 300)}`));
      child.on('error', (e) => log(`[tai-native:fixture] ${e.message}`));
      child.on('exit', (code, signal) => { appState(app).childExit = { code, signal: signal ? osConstants.signals[signal] ?? null : null }; });
      return Promise.resolve({ kind: 'fixture', childPid: child.pid });
    }
    if (platform !== 'darwin') return Promise.reject(new NativeError('unsupported-platform', 'LocAI Voice, LocAI Senses and LocAI Browser run only on macOS.'));
    const bundle = bundlePath(selfRoot, app);
    if (!existsSync(bundle)) return Promise.reject(new NativeError('not-built', `${bundle.split('/').pop()} has not been built yet.`));
    // LaunchServices, so macOS treats the bundle as its own app (its own permission identity), hidden and in the background.
    // LocAI Browser is a normal windowed app: in the background (-g, never brought forward) but not hidden (no -j).
    const openFlags = app === 'browser' ? ['-g', '-n'] : ['-g', '-j', '-n'];
    return new Promise((resolve, reject) => execFile('open', [...openFlags, '-a', bundle, '--args', ...args], { timeout: 15000 }, (err, _o, stderr) => err ? reject(new NativeError('launch-failed', `open failed: ${String(stderr || err.message).slice(0, 300)}`)) : resolve({ kind: 'launchservices' })));
  }

  async function launch(s) {
    const socket = await ensureServer();
    s.token = randomBytes(32).toString('hex');
    s.tokenFile = join(dir, `${s.name}-${++launchSeq}.token`);
    writeFileSync(s.tokenFile, s.token, { mode: 0o600 });
    chmodSync(s.tokenFile, 0o600);
    s.launchedAt = now(); s.intentional = false; s.mainLagMs = null; s.maxMainLagMs = null;   // 0.2: the largest lag since this start
    setState(s, 'launching');
    const ready = waitReady(s);
    const attempt = launchSeq;
    const helloTimer = setTimeout(() => {
      if (s.state !== 'launching' || launchSeq !== attempt) return;
      const reason = `LocAI ${s.name} did not connect within ${Math.round(helloTimeoutMs / 1000)} s.`;
      settle(s, new NativeError('launch-timeout', reason)); scheduleRestart(s, reason);
    }, helloTimeoutMs);
    ready.then(() => clearTimeout(helloTimer), () => clearTimeout(helloTimer));
    try { const launched = await (launchImpl ?? defaultLaunch)(s.name, { socket, tokenFile: s.tokenFile }); if (launchSeq === attempt) s.launchingPid = launched?.childPid ?? null; }
    catch (e) {
      clearTimeout(helloTimer);
      const err = e instanceof NativeError ? e : new NativeError('launch-failed', e.message);
      setState(s, 'failed', err.message); settle(s, err); throw err;
    }
    return ready;
  }

  /** Start an app if needed and wait until it has sent its capabilities. */
  /** v6.8.5 M6: ask a running app for its manifests again (permissions change while it runs). Resolves within 2 s either way. */
  function refreshCapabilities(name) {
    const s = appState(name);
    if (s.state !== 'ready' || !s.conn) return Promise.resolve(publicState(s));
    return new Promise((resolve) => {
      const t = setTimeout(() => resolve(publicState(s)), 2000);
      s.waiters.push({ resolve: () => { clearTimeout(t); resolve(publicState(s)); }, reject: () => { clearTimeout(t); resolve(publicState(s)); } });
      try { s.conn.write(encodeFrame({ t: 'capabilities' })); } catch { clearTimeout(t); resolve(publicState(s)); }
    });
  }

  async function ensure(name) {
    const s = appState(name);
    if (s.state === 'ready') return publicState(s);
    if (s.state === 'launching' || s.state === 'restarting') { await waitReady(s); return publicState(s); }
    if (s.state === 'failed') { s.restarts = []; s.backoffMs = backoff.initialMs; }
    await launch(s);
    return publicState(s);
  }

  /**
   * One native call. Resolves { result, receipt }; rejects NativeError(code) with a receipt. Bounded: in-flight
   * cap, argument size cap, deadline (default 15 s, max 120 s; shortcuts 310 s) and an abort path that cancels in the app.
   */
  /* v6.8.5 voice closure: `launch: false` never starts a stopped app (TAI Tuning's reads must not open LocAI Voice);
     `record: false` keeps a read-only meter poll out of the 200-receipt ring so it cannot push real receipts out. */
  async function invoke(app, module, op, args = {}, { deadlineMs = DEFAULT_DEADLINE_MS, onChunk = null, signal = null, consentRef = null, launch = true, record: keep = true } = {}) {
    if (typeof module !== 'string' || !/^[a-z][a-zA-Z0-9-]{0,40}$/.test(module) || typeof op !== 'string' || !/^[a-zA-Z][a-zA-Z0-9-]{0,40}$/.test(op)) throw new NativeError('invalid', 'module and op must be short identifiers.');
    const body = JSON.stringify(args ?? {});
    if (Buffer.byteLength(body) > MAX_ARGS_BYTES) throw new NativeError('args-too-large', 'Arguments exceed 256 KiB; large data goes through the exchange directory.');
    if (signal?.aborted) throw new NativeError('cancelled', 'Cancelled before it started.');
    const s = appState(app);
    if (s.state !== 'ready' && !launch) throw new NativeError('not-running', `LocAI ${app} is not running.`);
    if (s.state !== 'ready') await ensure(app);
    if ([...calls.values()].filter(c => c.app === app).length >= MAX_IN_FLIGHT) throw new NativeError('busy', `LocAI ${app} already has ${MAX_IN_FLIGHT} calls in flight.`);
    const budget = Math.max(1, Math.min(MODULE_MAX_DEADLINE_MS[module] ?? MAX_DEADLINE_MS, Number(deadlineMs) || DEFAULT_DEADLINE_MS));
    const id = `n${++seq}-${randomBytes(4).toString('hex')}`;
    const startedAt = now();
    return new Promise((resolve, reject) => {
      const c = { id, app, module, op, startedAt, consentRef, onChunk, signal, resolve, reject, timer: null, onAbort: null, keep };
      calls.set(id, c);
      c.timer = setTimeout(() => {
        try { s.conn?.write(encodeFrame({ t: 'cancel', id, reason: 'deadline' })); } catch { /* closed */ }
        finish(c, new NativeError('deadline', `No answer within ${budget} ms.`, launcherReceipt(c, 'deadline')));
      }, budget + DEADLINE_GRACE_MS);
      c.onAbort = () => {
        const sentAt = now();
        try { s.conn?.write(encodeFrame({ t: 'cancel', id, reason: 'cancel' })); } catch { /* closed */ }
        finish(c, new NativeError('cancelled', 'Cancelled.', launcherReceipt(c, 'cancelled', { cancelSentAt: sentAt })));
      };
      signal?.addEventListener?.('abort', c.onAbort, { once: true });
      try { s.conn.write(encodeFrame({ t: 'invoke', id, module, op, args: { ...(args ?? {}), ...(consentRef ? { consentRef } : {}) }, deadline: startedAt + budget })); }
      catch (e) { finish(c, new NativeError('send-failed', e.message, launcherReceipt(c, 'error'))); }
    });
  }

  function cancel(id) { const c = calls.get(id); if (c) c.onAbort(); return !!c; }

  async function stop(name) {
    const s = appState(name);
    clearTimeout(s.restartTimer);
    /* v6.8.8.5 session 3 (Gate U). Cause (the flaky tests/mounted-ui/v6862-capability-surfaces.tsx, about 1 run in 8):
       an app stopped while it was still starting has no connection yet, so stop() only marked it stopped; its process
       lived on, connected a moment later with a valid token, and the launcher's shutdown then waited for that connection
       for ever. Now a stop while starting ends the start: the launch token is withdrawn (a later hello is refused), the
       process LocAI started is ended, and anyone waiting for the app is told it was stopped. */
    if (!s.conn) {
      if (s.state === 'launching' || s.state === 'restarting') {
        s.intentional = true; s.token = null;
        try { if (s.tokenFile) rmSync(s.tokenFile, { force: true }); } catch { /* gone */ }
        if (s.launchingPid) { try { process.kill(s.launchingPid, 'SIGTERM'); } catch { /* gone */ } }
        settle(s, new NativeError('stopped', `LocAI ${s.name} was stopped while it was starting.`));
      }
      s.launchingPid = null; setState(s, 'stopped'); return publicState(s);
    }
    s.intentional = true;
    const conn = s.conn;
    const closed = new Promise((r) => { const t = setTimeout(() => r(false), 3000); conn.once('close', () => { clearTimeout(t); r(true); }); });
    try { conn.write(encodeFrame({ t: 'shutdown' })); } catch { /* closing */ }
    if (!(await closed)) { if (s.pid) { try { process.kill(s.pid, 'SIGKILL'); } catch { /* gone */ } } conn.destroy(); }
    return publicState(s);
  }

  /** Test and smoke hook: kill the app the way a crash would (the supervisor must notice and restart it). */
  function killForTest(name) { const s = appState(name); if (s.pid) { try { process.kill(s.pid, 'SIGKILL'); return true; } catch { return false; } } return false; }

  async function shutdown() {
    for (const name of [...apps.keys()]) await stop(name).catch(() => {});
    await new Promise((r) => (server ? server.close(() => r()) : r()));
    if (dir) rmSync(dir, { recursive: true, force: true });
    server = null; listening = null; dir = null;
  }

  function publicState(s) {
    return { app: s.name, state: s.state, pid: s.pid, lastError: s.lastError, restarts: s.restarts.length, nextBackoffMs: s.backoffMs,
      heartbeatAgeMs: s.lastPongAt ? now() - s.lastPongAt : null, rttMs: s.rttMs, hello: s.hello, manifest: s.manifest,
      /* 0.2: its main thread's lag at the last pong and the largest since it started (null: an app that sends none). */
      mainLagMs: s.mainLagMs, maxMainLagMs: s.maxMainLagMs,
      /* v6.8.8.9 s7 (V1, V2): the launcher's own loop lateness (last and largest), and the silences that ended without a kill. */
      loopLagMs: s.loopLagMs, maxLoopLagMs: s.maxLoopLagMs, silences: s.silences.map(x => ({ ...x })),
      // v6.8.7 R3: exits since this launcher started, and the last one with any crash report newer than its launch.
      exitCount: s.exits.length, lastExit: s.exits.length ? { ...s.exits.at(-1), ...(platform === 'darwin' && APPS[s.name] ? crashReportSince(APPS[s.name].exe, s.exits.at(-1).launchedAt, crashReportDir) : { crashReportNewer: false, crashSignal: 0 }) } : null,
      inFlight: [...calls.values()].filter(c => c.app === s.name).length };
  }
  function status() { return { mode, protocol: PROTOCOL, socketReady: !!server, apps: Object.fromEntries(APP_NAMES.map(n => [n, publicState(appState(n))])), receipts: receipts.length }; }

  return {
    ensure, invoke, cancel, stop, shutdown, status, killForTest, refreshCapabilities,
    receipts: () => receipts.slice(),
    onEvent: (fn) => { eventListeners.add(fn); return () => eventListeners.delete(fn); },
    onReceipt: (fn) => { receiptListeners.add(fn); return () => receiptListeners.delete(fn); },
    onState: (fn) => { stateListeners.add(fn); return () => stateListeners.delete(fn); },
    /** v6.8.8.9 s7 (V2): `{ app, silence }` for each silence over `heartbeatTimeoutMs` that ended without a kill. */
    onSilence: (fn) => { silenceListeners.add(fn); return () => silenceListeners.delete(fn); },
    socketDir: () => dir,
    /** `<socket dir>/x` (0700): large inputs such as a dropped image, read once and deleted by the app. */
    exchangeDir: async () => { await ensureServer(); return join(dir, 'x'); },
  };
}
