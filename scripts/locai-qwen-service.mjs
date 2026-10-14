/** v6.8.4 — one owned Qwen process inside the established local-services launcher.
 * Uses its loopback guard, bounded bodies and path resolver; exposes no shell/tools.
 * The OS chooses an unused port by default. Only this service's child can be stopped.
 */
import { spawn } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { createInterface } from 'node:readline';
import { guardRequest, readBoundedJson, resolvePath, portAnswers } from './locai-local-services.mjs';

export const QWEN_PROTOCOL = 'locai-qwen-text/1';
export const QWEN_MODEL = 'mlx-community/Qwen3.5-4B-MLX-4bit';

export function createQwenService({ selfRoot, envValue, spawnImpl = spawn, fetchImpl = fetch, now = () => Date.now(), loadTimeoutMs = 120_000, cancelGraceMs = 2000 }) {
  const python = resolvePath(envValue('LOCAI_QWEN_PYTHON') || '~/locai-qwen/.venv/bin/python', selfRoot);
  const modelPath = resolvePath(envValue('LOCAI_QWEN_MODEL_PATH') || '~/locai-qwen/model', selfRoot);
  const configuredPort = Number(envValue('LOCAI_QWEN_PORT') || 0);
  let child = null, token = '', port = null, launchedAt = null, readyObservedAt = null, lastError = null, launchPending = null, stopping = null, readinessTimer = null;
  const streams = new Set();
  const cancelledRequests = new Set();
  let activeRequest = null;

  const workerCall = async (path, body, signal, timeoutMs = 4000) => {
    if (!child || !port) throw new Error('Qwen worker is not listening.');
    return fetchImpl(`http://127.0.0.1:${port}${path}`, {
      method: body === undefined ? 'GET' : 'POST', headers: { 'X-LocAI-Worker-Token': token, 'Content-Type': 'application/json' },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }), signal: signal ?? AbortSignal.timeout(timeoutMs),
    });
  };
  async function status() {
    let health = null;
    if (child && port) {
      try { const r = await workerCall('/health'); if (r.ok) health = await r.json(); } catch { /* explicit starting/unreachable below */ }
      if (health?.protocol !== QWEN_PROTOCOL) health = null;
    }
    if (health?.state === 'ready' || health?.state === 'failed') { clearTimeout(readinessTimer); readinessTimer = null; }
    if (health?.state === 'ready' && readyObservedAt === null) readyObservedAt = now();
    if (activeRequest && cancelledRequests.has(activeRequest) && health && health.activeRequestId !== activeRequest) {
      cancelledRequests.delete(activeRequest); activeRequest = null;
    }
    return { state: child ? health?.state ?? 'starting' : lastError ? 'failed' : 'stopped', owned: !!child, pid: child?.pid ?? null,
      configured: { python, pythonExists: existsSync(python), modelPath, modelExists: existsSync(join(modelPath, 'config.json')), modelId: QWEN_MODEL,
        contextTokens: 16384, runtime: 'mlx-vlm', runtimeVersion: '0.7.8', configuredPort },
      port, launchedAt, readyObservedAt, coldStartMs: readyObservedAt !== null ? readyObservedAt - launchedAt : null, health,
      lastError: health?.error ?? lastError };
  }
  async function launchOnce() {
    if (child) return { code: 202, body: { ok: true, already: true } };
    if (!Number.isInteger(configuredPort) || (configuredPort !== 0 && (configuredPort < 1024 || configuredPort > 65535)))
      return { code: 422, body: { error: 'LOCAI_QWEN_PORT must be 0 (automatic) or an unprivileged port.' } };
    if (!existsSync(python) || !existsSync(join(modelPath, 'config.json')))
      return { code: 424, body: { error: 'The configured Qwen interpreter/model is missing. Set LOCAI_QWEN_PYTHON and LOCAI_QWEN_MODEL_PATH; nothing was installed or downloaded.' } };
    if (configuredPort && await portAnswers(configuredPort))
      return { code: 409, body: { error: 'The configured port is occupied. The unrelated process was left alone; use port 0 for automatic selection.' } };
    token = randomBytes(24).toString('hex'); port = null; lastError = null; launchedAt = now(); readyObservedAt = null;
    try {
      child = spawnImpl(python, [join(selfRoot, 'scripts/locai-qwen-worker.py')], { cwd: selfRoot, stdio: ['ignore', 'pipe', 'pipe'], detached: false,
        env: { PATH: process.env.PATH, HOME: process.env.HOME, LOCAI_WORKER_TOKEN: token, LOCAI_WORKER_PORT: String(configuredPort), LOCAI_QWEN_MODEL_PATH: modelPath,
          HF_HUB_OFFLINE: '1', TRANSFORMERS_OFFLINE: '1', HF_HUB_DISABLE_TELEMETRY: '1', PYTHONUNBUFFERED: '1' } });
    } catch { child = null; return { code: 500, body: { error: 'Qwen interpreter could not be started.' } }; }
    const mine = child;
    mine.on('error', (e) => { if (child === mine) { child = null; port = null; lastError = { code: 'spawn', message: `Qwen process failed (${e.code ?? 'error'}).` }; } });
    mine.stdout?.on('error', () => {}); mine.stderr?.on('error', () => {});
    // Library warnings can include local paths/content: keep no stdout/stderr tail in receipts.
    mine.stderr?.resume();
    const lines = createInterface({ input: mine.stdout });
    lines.on('line', line => {
      if (child !== mine || line.length > 2048) return;
      try { const j = JSON.parse(line); if (j.protocol === QWEN_PROTOCOL && Number.isInteger(j.port) && j.port > 1023 && j.port <= 65535) port = j.port; } catch { /* non-protocol library output */ }
    });
    mine.on('exit', (code, signal) => {
      lines.close();
      if (child !== mine) return;
      child = null; port = null; clearTimeout(readinessTimer); readinessTimer = null;
      if (code !== 0 && signal !== 'SIGTERM') lastError = { code: 'crash', message: `Qwen process exited (${signal ?? code}); restart explicitly. No fallback occurred.` };
      for (const ctl of streams) ctl.abort();
    });
    readinessTimer = setTimeout(() => { if (child === mine) { lastError = { code: 'readiness-timeout', message: 'Qwen did not establish readiness within the loading deadline.' }; void stop('readiness-timeout', true); } }, loadTimeoutMs);
    readinessTimer.unref?.();
    return { code: 202, body: { ok: true, starting: true } };
  }
  function launch() {
    if (stopping) return stopping.then(() => launch());
    if (launchPending) return launchPending;
    launchPending = launchOnce().finally(() => { launchPending = null; });
    return launchPending;
  }
  async function stop(reason = 'owner-stop', retainError = false) {
    if (stopping) return stopping;
    stopping = (async () => {
      if (launchPending) await launchPending;
      const mine = child;
      clearTimeout(readinessTimer); readinessTimer = null;
      for (const ctl of streams) ctl.abort();
      if (!mine) return { code: 200, body: { ok: true, stopped: false } };
      try { await workerCall('/shutdown', {}, undefined, 1000); } catch { /* owned signal fallback */ }
      if (mine.exitCode === null && mine.signalCode === null) {
        const done = await new Promise(resolve => { const t = setTimeout(() => resolve(false), 1500); mine.once('exit', () => { clearTimeout(t); resolve(true); }); });
        if (!done) {
          try { mine.kill('SIGTERM'); } catch { /* already exited */ }
          const t = setTimeout(() => { if (mine.exitCode === null && mine.signalCode === null) { try { mine.kill('SIGKILL'); } catch { /* gone */ } } }, 1000);
          t.unref?.();
        }
      }
      if (child === mine) { child = null; port = null; }
      activeRequest = null; cancelledRequests.clear();
      if (!retainError) lastError = null;
      return { code: 200, body: { ok: true, stopped: true, reason } };
    })().finally(() => { stopping = null; });
    return stopping;
  }
  async function cancel(requestId) {
    if (typeof requestId !== 'string' || requestId !== activeRequest) return { code: 200, body: { ok: true, matched: false } };
    cancelledRequests.add(requestId);
    let matched = false;
    try { const r = await workerCall('/cancel', { requestId }); matched = r.ok; } catch { /* grace period below */ }
    const mine = child;
    const timer = setTimeout(async () => {
      if (child !== mine || activeRequest !== requestId) return;
      const s = await status();
      if (s.health?.activeRequestId === requestId || !s.health) {
        lastError = { code: 'cancel-timeout', message: 'Generation did not stop within the cancellation grace period; the owned worker was stopped. Restart locally; no fallback.' };
        void stop('cancel-timeout', true);
      }
    }, cancelGraceMs); timer.unref?.();
    return { code: 200, body: { ok: true, matched } };
  }

  async function handle(url, req, json, res) {
    if (!url.pathname.startsWith('/tai/local/')) return false;
    const get = url.pathname === '/tai/local/status';
    const g = guardRequest(req, { mutating: !get });
    if (!g.ok) { json(g.code, { error: g.error }); return true; }
    if (get) { json(200, await status()); return true; }
    const { body, error } = await readBoundedJson(req);
    if (error) { json(error === 'too-large' ? 413 : 400, { error: 'Invalid or oversized local intelligence request.' }); return true; }
    if (url.pathname === '/tai/local/launch') { const r = await launch(); json(r.code, r.body); return true; }
    if (url.pathname === '/tai/local/stop') { const r = await stop(); json(r.code, r.body); return true; }
    if (url.pathname === '/tai/local/cancel') { const r = await cancel(body?.requestId); json(r.code, r.body); return true; }
    if (url.pathname !== '/tai/local/generate') { json(404, { error: 'Unknown local intelligence route.' }); return true; }
    if (!res || !child || !port) { json(503, { error: 'Qwen is not ready; explicitly start the local session.' }); return true; }
    if (activeRequest) { json(409, { error: 'One Qwen request at a time; no unbounded queue.' }); return true; }
    if (typeof body?.requestId !== 'string' || !/^[a-zA-Z0-9_:-]{1,100}$/.test(body.requestId)) { json(422, { error: 'A bounded request identity is required.' }); return true; }
    const requestId = body.requestId;
    activeRequest = requestId;
    const ctl = new AbortController(); streams.add(ctl);
    const deadline = setTimeout(() => { void cancel(requestId); ctl.abort(); }, 90_000);
    const disconnected = () => { if (!res.writableEnded) { void cancel(requestId); ctl.abort(); } };
    res.on('close', disconnected);
    const socketError = () => { void cancel(requestId); ctl.abort(); };
    res.on('error', socketError);
    try {
      const r = await workerCall('/generate', body, ctl.signal);
      if (!r.ok || !r.body) { json(r.status, await r.json().catch(() => ({ error: 'Local worker refused the request.' }))); return true; }
      res.writeHead(200, { 'Content-Type': 'application/x-ndjson', 'Cache-Control': 'no-store', 'X-Accel-Buffering': 'no' }); res.flushHeaders?.();
      const reader = r.body.getReader();
      try {
        for (;;) {
          const { done, value } = await reader.read();
          if (done) break;
          // Still drain a cancellation receipt, but the browser independently rejects late text.
          if (res.destroyed || res.writableEnded) break;
          if (!res.write(Buffer.from(value))) await new Promise((resolve, reject) => {
            const close = () => { cleanup(); reject(new Error('stream closed')); };
            const drain = () => { cleanup(); resolve(); };
            const cleanup = () => { res.off('close', close); res.off('drain', drain); };
            res.once('close', close); res.once('drain', drain);
          });
        }
      } finally { await reader.cancel().catch(() => {}); }
      if (!res.destroyed && !res.writableEnded) res.end();
    } catch {
      if (!res.headersSent) json(503, { error: 'The owned local worker disconnected. Nothing fell back to a provider.' });
      else if (!res.destroyed && !res.writableEnded) res.end(JSON.stringify({ type: 'error', requestId, code: 'transport', message: 'Local worker stream interrupted; no fallback.' }) + '\n');
    } finally {
      clearTimeout(deadline); streams.delete(ctl); res.off('close', disconnected); res.off('error', socketError);
      // A cancelled prefill can still be running after the client goes away. Its grace timer owns cleanup.
      if (!cancelledRequests.has(requestId)) activeRequest = null;
      else {
        const s = await status();
        if (s.health?.activeRequestId !== requestId) { activeRequest = null; cancelledRequests.delete(requestId); }
      }
    }
    return true;
  }
  return { handle, status, launch, stop, cancel, shutdown() {
    clearTimeout(readinessTimer);
    for (const ctl of streams) ctl.abort();
    if (child) { const mine = child;
      // Launcher signal handlers exit synchronously: an unref'ed delayed kill would
      // disappear with the parent. Hard-stop this exact owned read-only worker now.
      try { mine.kill('SIGKILL'); } catch { /* gone */ }
      child = null; port = null;
    }
  } };
}
