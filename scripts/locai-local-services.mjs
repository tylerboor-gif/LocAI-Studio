/**
 * LocAI v6.8.3 — LOCAL SERVICES for the loopback launcher (scripts/dev-local.mjs).
 *
 * One narrow module, imported by the launcher, owning:
 *   /governor/{status,launch,stop,decide}   supervised Laya-MLX worker (Gate A)
 *   /tai/...                                Apple speech helper + xAI ephemeral secret broker (Gate B)
 *   /vault/...                              LocAI Vault: his provider keys in the Mac's Keychain (v6.8.8.13 s3, locai-vault-service.mjs)
 *   /tai/home/...                           TIA Home: TIA with no window (v6.8.8.13 s3, scripts/tai-home/service.mjs)
 *
 * Request guard (every route here; the legacy launcher routes are unchanged):
 *   · Host must be a loopback name (defeats DNS rebinding);
 *   · Origin, when present, must be a loopback origin (defeats cross-site requests);
 *   · the custom header `X-LocAI-Client: locai-app` is required, which forces a CORS
 *     preflight that this server never approves for a foreign origin;
 *   · mutating verbs are POST with a size-capped JSON body.
 *
 * Process ownership: LocAI stops only children IT spawned (tracked handle + per-spawn
 * token). A port already answering that LocAI did not start is reported, never killed.
 * Nothing here starts on page render; every launch is an explicit owner action.
 */
import { spawn } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { existsSync } from 'node:fs';
import { homedir } from 'node:os';
import { join, isAbsolute } from 'node:path';
import { createConnection } from 'node:net';
import { createQwenService } from './locai-qwen-service.mjs';
import { createGeminiLiveBroker } from './locai-gemini-live-broker.mjs';
import { createOpenaiLiveBroker } from './locai-openai-live-broker.mjs';   // v6.8.8.13 s5 (Gate B2)
import { createHomeService } from './tai-home/service.mjs';
import { createVaultService } from './locai-vault-service.mjs';
import { ZERO_EGRESS_UNREADABLE } from './zero-egress.mjs';

const LOOPBACK_HOSTS = new Set(['127.0.0.1', 'localhost', '[::1]', '::1']);
const MAX_JSON = 256 * 1024;

export function guardRequest(req, { mutating = false } = {}) {
  const host = String(req.headers.host || '').replace(/:\d+$/, '').toLowerCase();
  if (!LOOPBACK_HOSTS.has(host)) return { ok: false, code: 403, error: 'Local services answer loopback hosts only.' };
  const origin = req.headers.origin;
  if (origin !== undefined) {
    let o;
    try { o = new URL(String(origin)); } catch { return { ok: false, code: 403, error: 'Malformed Origin.' }; }
    if (!LOOPBACK_HOSTS.has(o.hostname.toLowerCase()) && o.hostname !== '[::1]') return { ok: false, code: 403, error: 'Cross-site request refused.' };
  }
  if (req.headers['x-locai-client'] !== 'locai-app') return { ok: false, code: 403, error: 'Missing LocAI client header.' };
  if (mutating && req.method !== 'POST') return { ok: false, code: 405, error: 'POST required.' };
  return { ok: true };
}

export function readBoundedJson(req, limit = MAX_JSON) {
  return new Promise((resolve) => {
    const chunks = []; let size = 0; let over = false;
    req.on('data', (c) => { size += c.length; if (size > limit) { over = true; return; } chunks.push(c); });
    req.on('end', () => {
      if (over) return resolve({ error: 'too-large' });
      try { resolve({ body: JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}') }); } catch { resolve({ error: 'invalid-json' }); }
    });
    req.on('error', () => resolve({ error: 'read-failed' }));
  });
}

export function portAnswers(port, host = '127.0.0.1', timeoutMs = 400) {
  return new Promise((resolve) => {
    const s = createConnection({ port, host });
    const done = (v) => { s.destroy(); resolve(v); };
    s.setTimeout(timeoutMs, () => done(false));
    s.once('connect', () => done(true));
    s.once('error', () => done(false));
  });
}

/** Resolve `~` and relative paths without hard-coding any user's home directory. */
export function resolvePath(p, root) {
  if (!p) return p;
  if (p === '~' || p.startsWith('~/')) return join(homedir(), p.slice(2));
  return isAbsolute(p) ? p : join(root, p);
}

/* ── Local Governor worker supervision (model-agnostic; Laya retired in v6.8.3.3) ── */
export function createGovernorService({ selfRoot, envValue, log = () => {}, spawnImpl = spawn, fetchImpl = fetch, now = () => Date.now() }) {
  const port = Number(envValue('LOCAI_GOVERNOR_PORT') || 8893);
  /* v6.8.3.3 GOV-03 (#14) — no default model. Laya is retired (NOT QUALIFIED); the supervisor, token/port ownership and
     typed envelope stay for a future qualified candidate, which must be configured explicitly (LOCAI_GOVERNOR_MODEL). */
  const modelId = envValue('LOCAI_GOVERNOR_MODEL') || '';
  const python = resolvePath(envValue('LOCAI_GOVERNOR_PYTHON') || '~/locai-governor/.venv/bin/python', selfRoot);
  const worker = join(selfRoot, 'scripts', 'locai-governor-worker.py');
  const fake = envValue('LOCAI_WORKER_FAKE') === '1';
  let child = null, token = '', launchedAt = null, readyAt = null, lastError = '', crashes = 0, retryAfter = 0, starting = null;
  const stderrTail = [];

  const workerFetch = async (path, init = {}, timeoutMs = 4000) => {
    const ctl = new AbortController(); const t = setTimeout(() => ctl.abort(), timeoutMs);
    try {
      const r = await fetchImpl(`http://127.0.0.1:${port}${path}`, { ...init, signal: ctl.signal, headers: { 'X-LocAI-Worker-Token': token, 'Content-Type': 'application/json', ...(init.headers || {}) } });
      return { status: r.status, body: await r.json().catch(() => ({})) };
    } finally { clearTimeout(t); }
  };

  async function status() {
    const configured = { python, pythonExists: existsSync(python) || fake, model: modelId || null, candidate: modelId || fake ? 'configured' : 'none', port, worker: existsSync(worker), runtime: fake ? 'fixture' : 'laya-mlx' };
    if (!child) {
      const occupied = await portAnswers(port);
      return { state: occupied ? 'port-in-use' : lastError ? 'failed' : 'stopped', owned: false, configured, lastError: occupied ? `Port ${port} is answering but LocAI did not start it; it was left alone.` : lastError || null, crashes, retryAfterMs: Math.max(0, retryAfter - now()), stderrTail: stderrTail.slice(-6) };
    }
    let health = null;
    try { const h = await workerFetch('/health'); if (h.status === 200) health = h.body; } catch { /* still booting */ }
    return { state: health?.state === 'ready' ? 'ready' : health?.state === 'missing' ? 'missing' : health?.state === 'failed' ? 'failed' : 'starting', owned: true, pid: child.pid, launchedAt, readyAt, coldStartMs: readyAt && launchedAt ? readyAt - launchedAt : null, configured, health, lastError: health?.error ?? (lastError || null), crashes, stderrTail: stderrTail.slice(-6) };
  }

  async function launch() {
    if (child) return { code: 202, body: { ok: true, already: true, state: 'starting-or-ready' } };
    if (now() < retryAfter) return { code: 429, body: { error: `Worker crashed recently; relaunch allowed in ${Math.ceil((retryAfter - now()) / 1000)} s.` } };
    if (await portAnswers(port)) return { code: 409, body: { error: `Port ${port} is already in use by a process LocAI did not start. Nothing was stopped.` } };
    if (!fake && !existsSync(python)) return { code: 424, body: { error: `Governor interpreter not found at ${python}. Set LOCAI_GOVERNOR_PYTHON in .env; nothing was installed.` } };
    if (!fake && !modelId) return { code: 424, body: { error: 'No local Governor candidate is configured (Laya is retired, NOT QUALIFIED). Nothing was started; a replacement is qualified separately.' } };
    token = randomBytes(24).toString('hex');
    lastError = ''; launchedAt = now(); readyAt = null; stderrTail.length = 0;
    const env = { PATH: process.env.PATH, HOME: process.env.HOME, LOCAI_WORKER_TOKEN: token, LOCAI_WORKER_PORT: String(port), LOCAI_GOVERNOR_MODEL: modelId, HF_HUB_OFFLINE: '1', TRANSFORMERS_OFFLINE: '1', PYTHONUNBUFFERED: '1', ...(fake ? { LOCAI_WORKER_FAKE: '1' } : {}) };
    const exe = fake ? (envValue('LOCAI_WORKER_FAKE_PYTHON') || 'python3') : python;
    try { child = spawnImpl(exe, [worker], { cwd: selfRoot, env, stdio: ['ignore', 'ignore', 'pipe'], detached: false }); }
    catch (e) { lastError = String(e?.message || e); child = null; return { code: 500, body: { error: lastError } }; }
    const mine = child;
    /* v6.8.3.1 INFRA-01 — a spawn failure (ENOENT/EACCES) or a broken stderr pipe is owned here, never left unhandled. */
    mine.on('error', (e) => { if (child === mine) { child = null; lastError = `Governor worker failed to run (${e?.code ?? 'error'})`; } });
    mine.stderr?.on('error', () => { /* worker stderr closed with the process; exit handler records the outcome */ });
    mine.stderr?.on('data', (d) => { for (const line of String(d).split('\n').filter(Boolean)) { stderrTail.push(line.slice(0, 300)); if (stderrTail.length > 40) stderrTail.shift(); } });
    mine.on('exit', (code, signal) => {
      if (child !== mine) return;
      child = null;
      if (code !== 0 && signal !== 'SIGTERM') { crashes++; lastError = `Worker exited (${signal ?? code})`; retryAfter = now() + Math.min(60_000, 2000 * 2 ** Math.min(crashes, 5)); }
    });
    log(`[governor] started Governor worker pid ${mine.pid} (${fake ? 'fixture runtime' : modelId})`);
    starting = (async () => {
      for (let i = 0; i < 240 && child === mine; i++) {
        await new Promise((r) => setTimeout(r, 500));
        try { const h = await workerFetch('/health', {}, 1500); if (h.status === 200 && ['ready', 'missing', 'failed'].includes(h.body.state)) { if (h.body.state === 'ready') readyAt = now(); else lastError = h.body.error || h.body.state; return; } } catch { /* booting */ }
      }
      if (child === mine && !readyAt) lastError = 'Worker did not become ready within 120 s.';
    })();
    return { code: 202, body: { ok: true, starting: true, pid: mine.pid } };
  }

  async function stop() {
    const mine = child;
    if (!mine) return { code: 200, body: { ok: true, stopped: false, note: 'No LocAI-started Governor worker is running; nothing else was touched.' } };
    try { await workerFetch('/shutdown', { method: 'POST', body: '{}' }, 1500); } catch { /* fall through to signal */ }
    const exited = await new Promise((r) => { if (mine.exitCode !== null) return r(true); const t = setTimeout(() => r(false), 3000); mine.once('exit', () => { clearTimeout(t); r(true); }); });
    if (!exited) { try { mine.kill('SIGTERM'); } catch { /* gone */ } }
    if (child === mine) child = null;
    readyAt = null;
    return { code: 200, body: { ok: true, stopped: true, note: 'Stopped the Governor worker this LocAI session started. Model memory is released with the process.' } };
  }

  async function decide(body) {
    if (!child || !readyAt) return { code: 503, body: { error: 'The local Governor is not ready. Start it from Decision Lab.' } };
    const started = now();
    try {
      const r = await workerFetch('/decide', { method: 'POST', body: JSON.stringify(body) }, 20_000);
      return { code: r.status, body: { ...r.body, roundTripMs: now() - started } };
    } catch (e) {
      return { code: 504, body: { error: e?.name === 'AbortError' ? 'Local Governor timed out after 20 s.' : `Local Governor unreachable: ${e?.message || e}` } };
    }
  }

  return { status, launch, stop, decide, shutdown: () => { if (child) { try { child.kill('SIGTERM'); } catch { /* gone */ } child = null; } }, get starting() { return starting; } };
}

/** Route table entry point used by dev-local.mjs. Returns true when it handled the request. */
export function createLocalServices(opts) {
  const governor = createGovernorService(opts);
  const qwen = createQwenService(opts);
  // v6.8.8.13 s1 (Gate 0.3): his setting is TIA's store's (locai-tai-services.mjs egressWhy); until that is loaded, nothing leaves.
  const egress = async () => { const t = tai ?? await taiReady.catch(() => null); return t ? t.egressWhy() : ZERO_EGRESS_UNREADABLE; };
  /* v6.8.8.13 s3 (Gate B1): LocAI Vault, and the launcher's own provider calls through it when the page has only its mark for a key. */
  const vault = createVaultService({ ...opts, egress, guardRequest, readBoundedJson, ...(opts.vault ?? {}) });
  const viaVault = { ...opts, fetchImpl: vault.wrap(opts.fetchImpl ?? ((...a) => fetch(...a))) };
  const geminiLive = createGeminiLiveBroker({ ...viaVault, egress });
  const openaiLive = createOpenaiLiveBroker({ ...viaVault, egress });   // v6.8.8.13 s5 (Gate B2)
  const extra = [];
  /* v6.8.3 Gate B — TAI speech helper + xAI secret broker (lazy import keeps Gate A tests independent). */
  let tai = null;
  const taiReady = import('./locai-tai-services.mjs').then((m) => { tai = m.createTaiServices({ ...viaVault, qwen }); extra.push(tai.handle); tai.onPrefChange((key, value) => home.prefChanged(key, value)); return tai; });
  /* v6.8.8.13 s3 (Gate A2): his switch and his settings are TIA's store's, as Zero-egress is; the launcher's own address is what she is given. */
  const home = createHomeService({ ...opts, guardRequest, readBoundedJson, launcherUrl: () => `http://127.0.0.1:${opts.port ?? 8890}`, prefs: async () => (tai ?? await taiReady).prefs(), setPref: async (key, value) => { (tai ?? await taiReady).setPref(key, value); }, ...(opts.home ?? {}) });
  return {
    governor,
    qwen,
    taiReady,
    home,
    vault,
    /** v6.8.8.13 s4: why nothing may leave this Mac now, or null; until his settings are read, nothing does. */
    egressWhy: () => (tai ? tai.egressWhy() : ZERO_EGRESS_UNREADABLE),
    /** Gate B mounts TAI routes here without touching the launcher again. */
    use(handler) { extra.push(handler); },
    async handle(url, req, json, res) {
      if (await vault.handle(url, req, json, res)) return true;
      if (await geminiLive.handle(url, req, json)) return true;
      if (await openaiLive.handle(url, req, json)) return true;
      if (await qwen.handle(url, req, json, res)) return true;
      if (url.pathname.startsWith('/governor/')) {
        const mutating = url.pathname !== '/governor/status';
        const g = guardRequest(req, { mutating });
        if (!g.ok) { json(g.code, { error: g.error }); return true; }
        if (url.pathname === '/governor/status') { json(200, await governor.status()); return true; }
        if (url.pathname === '/governor/launch') { const r = await governor.launch(); json(r.code, r.body); return true; }
        if (url.pathname === '/governor/stop') { const r = await governor.stop(); json(r.code, r.body); return true; }
        if (url.pathname === '/governor/decide') {
          const { body, error } = await readBoundedJson(req);
          if (error) { json(error === 'too-large' ? 413 : 400, { error: error === 'too-large' ? 'Decision request exceeds 256 KB.' : 'Invalid JSON.' }); return true; }
          const r = await governor.decide(body); json(r.code, r.body); return true;
        }
        json(404, { error: 'unknown governor route' }); return true;
      }
      if (await home.handle(url, req, json)) return true;
      if (url.pathname.startsWith('/tai/')) await taiReady;
      for (const h of extra) if (await h(url, req, json, res)) return true;
      return false;
    },
    get tai() { return tai; },
    shutdown() { home.shutdown(); vault.shutdown(); governor.shutdown(); tai?.shutdown(); qwen.shutdown(); },
  };
}
