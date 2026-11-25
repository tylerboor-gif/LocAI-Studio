/** v6.8.8.2 Gate A — Apple's Private Cloud Compute through macOS 27's own `fm serve`, supervised by the launcher.
 *
 * `fm` is part of macOS 27 (`/usr/bin/fm`). Nothing is installed or downloaded for it (house rule 5). On a Mac without it
 * the service says so (state `missing`) and TIA keeps the "TAI Cloud" shortcut lane exactly as before.
 *
 *   A1  the supervisor: `fm serve` as a child process (the Qwen worker's pattern: locai-qwen-service.mjs), loopback only,
 *       on a port LocAI owns when `fm serve --help` offers `--port` (else the default 1976, and a clash is reported, never
 *       killed: LocAI stops only the child it started). A health check (`GET /health`) after start and every 30 s; a lost
 *       or unhealthy server restarts with backoff (1 s, 2 s, 5 s, 15 s, 30 s, then every 60 s); stopped on quit.
 *   A2  the client: OpenAI Chat Completions, `stream: true`, model `pcc` (or `system`, on device, for comparison), with
 *       abort and one receipt per call: time to first text, total time, prompt and output characters, HTTP status, and on
 *       failure the error body's first 200 characters. A receipt never holds prompt or reply text.
 *   A3  the quota log: every PCC call (this client, or the "TAI Cloud" shortcut reported by the page) appends
 *       {at, ok, httpStatus, appleState, resetAt, via} to `.locai/tai/pcc/usage.jsonl`, Apple's state read just after the
 *       call; 60 days are kept. From it: "Private cloud today" and how many calls fit before Apple says "approaching" and
 *       "reached" ("learned from N days").
 *
 * Routes (the launcher's guard: loopback Host and Origin, X-LocAI-Client):
 *   GET  /tai/pcc/status     supervisor state, the last receipts, today and what was learned
 *   POST /tai/pcc/chat       {requestId, messages, model?, maxTokens?, temperature?, tools?, purpose?} → NDJSON:
 *                            {type:'text',text} … {type:'tool-call',name} … {type:'done',receipt} | {type:'error',code,message,receipt}
 *   POST /tai/pcc/cancel     {requestId}
 *   POST /tai/pcc/usage      {ok, via:'shortcut', httpStatus?}   a shortcut-lane call, logged with Apple's state read now
 *   GET  /tai/pcc/quota      Apple's quota state, read now (the probe's before and after)
 *   POST /tai/pcc/restart    the owner's restart (Native capabilities)
 */
import { spawn as nodeSpawn } from 'node:child_process';
import { appendFileSync, existsSync, mkdirSync, readFileSync, writeFileSync, renameSync } from 'node:fs';
import { join } from 'node:path';
import { createInterface } from 'node:readline';
import { guardRequest, readBoundedJson, portAnswers } from './locai-local-services.mjs';

export const FM_PATHS = Object.freeze(['/usr/bin/fm', '/usr/local/bin/fm', '/opt/homebrew/bin/fm']);
/** `fm serve`'s own default (Ty's Terminal, 11-24) and the port LocAI owns for it when `--port` is offered. */
export const FM_DEFAULT_PORT = 1976;
export const LOCAI_FM_PORT = 8896;
export const PCC_MODELS = Object.freeze(['pcc', 'system']);
export const RESTART_BACKOFF_MS = Object.freeze([1000, 2000, 5000, 15_000, 30_000, 60_000]);
export const HEALTH_EVERY_MS = 30_000;
export const READY_TIMEOUT_MS = 20_000;
export const USAGE_KEEP_DAYS = 60;
export const RECEIPTS_KEPT = 50;
/** At most this many PCC calls at once (a live turn and a check-up step); more are refused as busy, never queued. */
export const MAX_IN_FLIGHT = 2;
const REQUEST_ID = /^[a-zA-Z0-9_:.-]{1,100}$/;
const ROLES = new Set(['system', 'user', 'assistant', 'tool']);
const APPLE_STATES = new Set(['below-limit', 'approaching-limit', 'limit-reached']);
/** Purposes a call may name (they label receipts and the usage log; nothing else). */
const PURPOSES = new Set(['turn', 'escalation', 'probe', 'checkup', 'sleep', 'test']);

export const pccDirFor = (selfRoot) => join(selfRoot, '.locai', 'tai', 'pcc');

/** What `fm serve --help` offers, from its text. Pure. */
export function serveFlags(helpText) {
  const t = String(helpText ?? '');
  return { port: /(^|\s)--port\b/m.test(t), host: /(^|\s)--(host|hostname|bind)\b/m.test(t), hostFlag: (/(^|\s)(--(?:host|hostname|bind))\b/m.exec(t) ?? [])[2] ?? null };
}
/** `fm serve`'s banner lines: the URL it serves and whether it says loopback. Pure. */
export function readBanner(lines) {
  let url = null, loopback = null;
  for (const raw of lines) {
    const l = String(raw).slice(0, 300);
    const u = /https?:\/\/([^\s/:]+|\[[^\]]+\]):(\d{2,5})/i.exec(l);
    if (u && !url) url = { host: u[1].replace(/^\[|\]$/g, '').toLowerCase(), port: Number(u[2]) };
    if (/loopback/i.test(l)) loopback = true;
    else if (/\b(all interfaces|0\.0\.0\.0|lan|network-wide)\b/i.test(l) && /access|listen|bind/i.test(l)) loopback = false;
  }
  if (url && !['127.0.0.1', 'localhost', '::1'].includes(url.host)) loopback = false;
  return { url, loopback };
}
export const backoffFor = (attempt) => RESTART_BACKOFF_MS[Math.min(Math.max(0, attempt), RESTART_BACKOFF_MS.length - 1)];

/** The local calendar day of a time, as YYYY-MM-DD. */
export const dayOf = (t) => { const d = new Date(t); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
const median = (a) => { if (!a.length) return null; const s = [...a].sort((x, y) => x - y), m = s.length >> 1; return s.length % 2 ? s[m] : Math.round((s[m - 1] + s[m]) / 2); };

/** "Private cloud today" from the log's rows: calls today, Apple's last state and when it last changed. Pure. */
export function todayOf(rows, now) {
  const today = dayOf(now), mine = rows.filter(r => dayOf(r.at) === today);
  const withState = rows.filter(r => APPLE_STATES.has(r.appleState));
  const last = withState.at(-1) ?? null;
  let changedAt = null;
  for (let i = withState.length - 1; i > 0; i--) if (withState[i].appleState !== withState[i - 1].appleState) { changedAt = withState[i].at; break; }
  return { calls: mine.length, answered: mine.filter(r => r.ok).length, viaServe: mine.filter(r => r.via === 'serve').length, viaShortcut: mine.filter(r => r.via === 'shortcut').length,
    appleState: last?.appleState ?? null, appleStateAt: last?.at ?? null, lastChangedAt: changedAt, resetAt: last?.resetAt ?? null };
}
/** How many calls fit before Apple said "approaching" and "reached", learned per quota period. A period is the span up to
 *  Apple's reset time when Apple gave one, otherwise a calendar day. A period counts only when its first logged call was
 *  "below the limit" (so the count started from a fresh allowance as far as LocAI can see). LocAI counts its own calls
 *  only; Ty's other uses of the private cloud are invisible to it, so these are upper bounds. Pure. */
export function learnThresholds(rows) {
  const periods = new Map();
  for (const r of rows) {
    const key = Number.isFinite(r.resetAt) ? `reset:${r.resetAt}` : `day:${dayOf(r.at)}`;
    if (!periods.has(key)) periods.set(key, []);
    periods.get(key).push(r);
  }
  const approaching = [], reached = [];
  let learnedFrom = 0;
  for (const list of periods.values()) {
    list.sort((a, b) => a.at - b.at);
    if (list[0]?.appleState !== 'below-limit') continue;
    const a = list.findIndex(r => r.appleState === 'approaching-limit' || r.appleState === 'limit-reached');
    const z = list.findIndex(r => r.appleState === 'limit-reached');
    if (a > 0) approaching.push(a + 1);
    if (z > 0) reached.push(z + 1);
    if (a > 0 || z > 0) learnedFrom++;
  }
  return { learnedFrom, periods: periods.size, beforeApproaching: median(approaching), beforeReached: median(reached), approachingSamples: approaching.length, reachedSamples: reached.length };
}

/** The usage log (A3): one JSON line per PCC call, 60 days kept. Rows hold no text. */
export function createPccUsageLog({ dir, now = () => Date.now() }) {
  const file = join(dir, 'usage.jsonl');
  let pruneDay = null;
  const read = () => {
    if (!existsSync(file)) return [];
    const out = [];
    for (const line of readFileSync(file, 'utf8').split('\n')) { if (!line.trim()) continue; try { const r = JSON.parse(line); if (Number.isFinite(r?.at)) out.push(r); } catch { /* a damaged line is skipped */ } }
    return out;
  };
  const prune = () => {
    const today = dayOf(now());
    if (pruneDay === today) return;
    pruneDay = today;
    const cut = now() - USAGE_KEEP_DAYS * 86_400_000, rows = read(), keep = rows.filter(r => r.at >= cut);
    if (keep.length === rows.length) return;
    const tmp = `${file}.tmp`;
    writeFileSync(tmp, keep.map(r => JSON.stringify(r)).join('\n') + (keep.length ? '\n' : ''), { mode: 0o600 });
    renameSync(tmp, file);
  };
  return {
    file,
    append(row) {
      mkdirSync(dir, { recursive: true });
      const clean = { at: Number.isFinite(row.at) ? row.at : now(), ok: row.ok === true, httpStatus: Number.isInteger(row.httpStatus) ? row.httpStatus : null,
        appleState: APPLE_STATES.has(row.appleState) ? row.appleState : null, resetAt: Number.isFinite(row.resetAt) ? row.resetAt : null,
        via: row.via === 'shortcut' ? 'shortcut' : 'serve', ...(PURPOSES.has(row.purpose) ? { purpose: row.purpose } : {}) };
      appendFileSync(file, JSON.stringify(clean) + '\n', { mode: 0o600 });
      try { prune(); } catch { /* pruning is best effort */ }
      return clean;
    },
    rows: read,
    summary() { const rows = read(); return { today: todayOf(rows, now()), learned: learnThresholds(rows), keptDays: USAGE_KEEP_DAYS }; },
  };
}

/** Reads one Server-Sent-Events stream of chat.completion.chunk objects. Calls onText for each content delta and onTool
 *  for each tool call's name; resolves {finishReason, chunks, toolCalls}. */
export async function readChatStream(body, { onText = () => {}, onTool = () => {}, signal } = {}) {
  const reader = body.getReader(), dec = new TextDecoder();
  let buf = '', finishReason = null, chunks = 0, toolCalls = 0, done = false;
  const handle = (line) => {
    if (!line.startsWith('data:')) return;
    const data = line.slice(5).trim();
    if (data === '[DONE]') { done = true; return; }
    let j; try { j = JSON.parse(data); } catch { return; }
    chunks++;
    const c = j?.choices?.[0];
    if (!c) return;
    const text = c.delta?.content;
    if (typeof text === 'string' && text) onText(text);
    for (const t of Array.isArray(c.delta?.tool_calls) ? c.delta.tool_calls : []) { if (t?.function?.name) { toolCalls++; onTool(String(t.function.name).slice(0, 64)); } }
    if (c.finish_reason) finishReason = String(c.finish_reason).slice(0, 32);
  };
  try {
    while (!done) {
      if (signal?.aborted) throw Object.assign(new Error('aborted'), { name: 'AbortError' });
      const { value, done: end } = await reader.read();
      if (end) break;
      buf += dec.decode(value, { stream: true });
      let i;
      while ((i = buf.indexOf('\n')) >= 0) { const line = buf.slice(0, i).replace(/\r$/, ''); buf = buf.slice(i + 1); handle(line); if (done) break; }
    }
    if (!done && buf.trim()) handle(buf.trim());
  } finally { await reader.cancel().catch(() => {}); }
  return { finishReason, chunks, toolCalls, sawDone: done };
}

/** Validates a chat request's messages: an array of {role, content}, total text bounded. */
export function cleanMessages(messages, maxChars = 200_000) {
  if (!Array.isArray(messages) || !messages.length || messages.length > 80) return null;
  let total = 0;
  const out = [];
  for (const m of messages) {
    if (!m || typeof m !== 'object' || !ROLES.has(m.role) || typeof m.content !== 'string') return null;
    total += m.content.length;
    if (total > maxChars) return null;
    out.push({ role: m.role, content: m.content });
  }
  return { messages: out, chars: total };
}

export function createPccService({ selfRoot, envValue = () => '', platform = process.platform, spawnImpl = nodeSpawn, fetchImpl = fetch, now = () => Date.now(),
  exists = existsSync, readQuota = null, dir = null, log = () => {}, setTimer = setTimeout, clearTimer = clearTimeout } = {}) {
  const usage = createPccUsageLog({ dir: dir ?? pccDirFor(selfRoot), now });
  const configuredPort = Number(envValue('LOCAI_PCC_PORT') || LOCAI_FM_PORT);
  let quotaReader = readQuota;
  let state = 'stopped', reason = null, fmPath = null, flags = null, port = null, child = null, banner = { url: null, loopback: null };
  let startedAt = null, readyAt = null, lastExit = null, restartTimer = null, healthTimer = null, attempt = 0, restarts = 0, healthFails = 0, wanted = false, lastHealthAt = null, lastHealthOk = null;
  const receipts = [];
  const inFlight = new Map();

  const findFm = () => FM_PATHS.find(p => exists(p)) ?? null;
  const helpOf = (fm) => new Promise((resolve) => {
    let out = '', done = false;
    let p;
    try { p = spawnImpl(fm, ['serve', '--help'], { stdio: ['ignore', 'pipe', 'pipe'] }); } catch { resolve(''); return; }
    const finish = () => { if (done) return; done = true; clearTimer(t); resolve(out.slice(0, 8000)); };
    const t = setTimer(() => { try { p.kill('SIGKILL'); } catch { /* gone */ } finish(); }, 5000);
    p.stdout?.on('data', (c) => { out += c; }); p.stderr?.on('data', (c) => { out += c; });
    p.on('error', finish); p.on('exit', finish);
  });

  const health = async () => {
    if (!port) return false;
    try { const r = await fetchImpl(`http://127.0.0.1:${port}/health`, { signal: AbortSignal.timeout(3000) }); lastHealthAt = now(); lastHealthOk = r.ok; return r.ok; }
    catch { lastHealthAt = now(); lastHealthOk = false; return false; }
  };
  const clearTimers = () => { if (restartTimer) { clearTimer(restartTimer); restartTimer = null; } if (healthTimer) { clearTimer(healthTimer); healthTimer = null; } };
  const scheduleHealth = () => {
    if (healthTimer) clearTimer(healthTimer);
    healthTimer = setTimer(async () => {
      healthTimer = null;
      if (!wanted || state !== 'ready') return;
      if (await health()) { healthFails = 0; attempt = 0; }
      else if (++healthFails >= 2) { log('fm serve stopped answering its health check; restarting it.'); kill(); scheduleRestart('unhealthy'); return; }
      scheduleHealth();
    }, HEALTH_EVERY_MS);
    healthTimer.unref?.();
  };
  const scheduleRestart = (why) => {
    if (!wanted || restartTimer) return;
    const wait = backoffFor(attempt++);
    state = 'restarting'; reason = `fm serve ${why}; restarting in ${Math.round(wait / 1000)} s.`;
    restartTimer = setTimer(() => { restartTimer = null; restarts++; void launch(); }, wait);
    restartTimer.unref?.();
  };
  const kill = () => {
    const mine = child; child = null;
    if (!mine) return;
    try { mine.kill('SIGTERM'); } catch { /* gone */ }
    const t = setTimer(() => { if (mine.exitCode === null && mine.signalCode === null) { try { mine.kill('SIGKILL'); } catch { /* gone */ } } }, 1500);
    t.unref?.();
  };

  async function launch() {
    if (!wanted) return status();
    if (platform !== 'darwin') { state = 'unsupported'; reason = 'Private Cloud Compute through fm serve needs macOS 27; this is not a Mac.'; return status(); }
    fmPath = findFm();
    if (!fmPath) { state = 'missing'; reason = "macOS's fm tool is not on this Mac (it comes with macOS 27). The private cloud keeps using the “TAI Cloud” shortcut."; return status(); }
    if (!flags) flags = serveFlags(await helpOf(fmPath));
    port = flags.port ? configuredPort : FM_DEFAULT_PORT;
    if (!Number.isInteger(port) || port < 1024 || port > 65535) { state = 'failed'; reason = 'LOCAI_PCC_PORT must be an unprivileged port.'; return status(); }
    if (await portAnswers(port)) {
      state = 'port-clash'; reason = `Port ${port} is already in use by something LocAI did not start${flags.port ? '' : " (fm serve's own default; this fm offers no --port)"}. LocAI left it alone and is not using it.`;
      child = null; if (wanted) { const t = setTimer(() => { if (state === 'port-clash') void launch(); }, 60_000); t.unref?.(); }
      return status();
    }
    const args = ['serve', ...(flags.port ? ['--port', String(port)] : []), ...(flags.hostFlag ? [flags.hostFlag, '127.0.0.1'] : [])];
    state = 'starting'; reason = null; startedAt = now(); readyAt = null; banner = { url: null, loopback: null };
    let mine;
    try { mine = spawnImpl(fmPath, args, { stdio: ['ignore', 'pipe', 'pipe'], detached: false, env: { PATH: process.env.PATH, HOME: process.env.HOME } }); }
    catch { state = 'failed'; reason = 'fm serve could not be started.'; scheduleRestart('could not start'); return status(); }
    child = mine;
    const seen = [];
    const take = (line) => {
      if (child !== mine || seen.length >= 40) return;
      seen.push(String(line).slice(0, 300));
      banner = readBanner(seen);
      if (banner.loopback === false) { state = 'refused'; reason = 'fm serve said it is reachable beyond this Mac; LocAI stopped it (loopback only).'; wanted = false; kill(); }
    };
    const out = createInterface({ input: mine.stdout }), err = createInterface({ input: mine.stderr });
    out.on('line', take); err.on('line', take);
    mine.stdout?.on('error', () => {}); mine.stderr?.on('error', () => {});
    mine.on('error', (e) => { if (child === mine) { child = null; lastExit = { at: now(), code: e?.code ?? 'error', signal: null }; state = 'failed'; reason = `fm serve failed (${e?.code ?? 'error'}).`; scheduleRestart('failed to start'); } });
    mine.on('exit', (code, signal) => {
      out.close(); err.close();
      lastExit = { at: now(), code, signal };
      if (child !== mine) return;
      child = null; readyAt = null;
      if (wanted) scheduleRestart(`exited (${signal ?? code})`); else if (state !== 'refused') state = 'stopped';
    });
    const until = now() + READY_TIMEOUT_MS;
    while (child === mine && now() < until) {
      if (await health()) {
        if (child !== mine) break;
        if (banner.url && banner.url.port !== port) { state = 'failed'; reason = `fm serve is serving on port ${banner.url.port}, not ${port}.`; port = banner.url.port; }
        state = 'ready'; reason = null; readyAt = now(); healthFails = 0; scheduleHealth();
        log(`fm serve ready on 127.0.0.1:${port}.`);
        return status();
      }
      await new Promise(r => { const t = setTimer(r, 500); t.unref?.(); });
    }
    if (child === mine) { kill(); scheduleRestart('did not answer its health check in time'); }
    return status();
  }

  function status() {
    return { state, reason, fm: fmPath, flags, port, pid: child?.pid ?? null, owned: !!child, startedAt, readyAt, upMs: readyAt ? now() - readyAt : null,
      restarts, lastExit, lastHealthAt, lastHealthOk, banner, inFlight: inFlight.size, receipts: receipts.slice(-12), usage: (() => { try { return usage.summary(); } catch { return null; } })() };
  }
  async function readAppleQuota() {
    if (!quotaReader) return { appleState: null, resetAt: null, problem: 'not-readable' };
    try {
      const r = await quotaReader();
      const appleState = r?.limitReached === true ? 'limit-reached' : APPLE_STATES.has(r?.state) ? r.state : null;
      return { appleState, resetAt: Number.isFinite(r?.resetAtMs) ? r.resetAtMs : null, ...(appleState ? {} : { problem: String(r?.state ?? 'none').slice(0, 40) }) };
    } catch (e) { return { appleState: null, resetAt: null, problem: String(e?.message ?? e).slice(0, 80) }; }
  }
  async function logUsage(row) {
    const q = await readAppleQuota();
    try { return usage.append({ ...row, appleState: q.appleState, resetAt: q.resetAt }); } catch { return null; }
  }

  /** One call (A2). Resolves {text, receipt}; never throws. `onText` receives each piece of text as it arrives. */
  async function chat({ messages, model = 'pcc', maxTokens, temperature, tools, signal, onText = () => {}, onTool = () => {}, purpose = 'turn', requestId = null }) {
    const at = now(), id = requestId ?? `pcc-${at.toString(36)}`;
    const receipt = { id: String(id).slice(0, 100), at, model, purpose: PURPOSES.has(purpose) ? purpose : 'turn', ok: false, httpStatus: null, firstTextMs: null, totalMs: null, promptChars: 0, outputChars: 0, finishReason: null, toolCalls: 0, error: null };
    const finish = (extra = {}) => { Object.assign(receipt, extra, { totalMs: now() - at }); receipts.push(receipt); if (receipts.length > RECEIPTS_KEPT) receipts.shift(); return receipt; };
    const clean = cleanMessages(messages);
    if (!clean) return { text: '', receipt: finish({ error: { code: 'bad-request', body: 'messages must be 1–80 {role, content} with at most 200,000 characters' } }) };
    receipt.promptChars = clean.chars;
    if (!PCC_MODELS.includes(model)) return { text: '', receipt: finish({ error: { code: 'bad-request', body: 'model must be pcc or system' } }) };
    if (state !== 'ready' || !port) return { text: '', receipt: finish({ error: { code: 'not-running', body: reason ?? `fm serve is ${state}` } }) };
    if (inFlight.size >= MAX_IN_FLIGHT) return { text: '', receipt: finish({ error: { code: 'busy', body: `At most ${MAX_IN_FLIGHT} private-cloud calls at once.` } }) };
    const ctl = new AbortController();
    const onAbort = () => ctl.abort();
    if (signal) { if (signal.aborted) ctl.abort(); else signal.addEventListener('abort', onAbort, { once: true }); }
    inFlight.set(receipt.id, ctl);
    let text = '';
    try {
      const body = { model, messages: clean.messages, stream: true, ...(Number.isInteger(maxTokens) && maxTokens > 0 ? { max_tokens: Math.min(maxTokens, 8192) } : {}),
        ...(typeof temperature === 'number' && temperature >= 0 && temperature <= 2 ? { temperature } : {}), ...(Array.isArray(tools) && tools.length ? { tools } : {}) };
      const r = await fetchImpl(`http://127.0.0.1:${port}/v1/chat/completions`, { method: 'POST', headers: { 'content-type': 'application/json', accept: 'text/event-stream' }, body: JSON.stringify(body), signal: ctl.signal });
      receipt.httpStatus = r.status;
      if (!r.ok || !r.body) {
        const err = (await r.text().catch(() => '')).slice(0, 200);
        return { text: '', receipt: finish({ error: { code: `http-${r.status}`, body: err } }) };
      }
      const s = await readChatStream(r.body, { signal: ctl.signal, onText: (t) => { if (receipt.firstTextMs === null) receipt.firstTextMs = now() - at; text += t; onText(t); }, onTool: (n) => onTool(n) });
      return { text, receipt: finish({ ok: s.sawDone || !!s.finishReason, finishReason: s.finishReason, toolCalls: s.toolCalls, outputChars: text.length, ...(s.sawDone || s.finishReason ? {} : { error: { code: 'stream-ended-early', body: '' } }) }) };
    } catch (e) {
      const aborted = e?.name === 'AbortError' || ctl.signal.aborted;
      return { text, receipt: finish({ outputChars: text.length, error: { code: aborted ? 'aborted' : 'transport', body: aborted ? '' : String(e?.message ?? e).slice(0, 200) } }) };
    } finally {
      inFlight.delete(receipt.id);
      signal?.removeEventListener?.('abort', onAbort);
      if (model === 'pcc') void logUsage({ at, ok: receipt.ok, httpStatus: receipt.httpStatus, via: 'serve', purpose: receipt.purpose });
    }
  }

  async function handle(url, req, json, res) {
    if (!url.pathname.startsWith('/tai/pcc/')) return false;
    const get = url.pathname === '/tai/pcc/status' || url.pathname === '/tai/pcc/quota';
    const g = guardRequest(req, { mutating: !get });
    if (!g.ok) { json(g.code, { error: g.error }); return true; }
    if (url.pathname === '/tai/pcc/status') { json(200, status()); return true; }
    if (url.pathname === '/tai/pcc/quota') { json(200, await readAppleQuota()); return true; }
    const { body, error } = await readBoundedJson(req, 512 * 1024);
    if (error) { json(error === 'too-large' ? 413 : 400, { error: error === 'too-large' ? 'The request is over 512 KB.' : 'Invalid JSON.' }); return true; }
    if (url.pathname === '/tai/pcc/restart') { await stop(); json(202, await start()); return true; }
    if (url.pathname === '/tai/pcc/cancel') { const c = inFlight.get(String(body?.requestId ?? '')); c?.abort(); json(200, { ok: true, matched: !!c }); return true; }
    if (url.pathname === '/tai/pcc/usage') {
      if (body?.via !== 'shortcut' || typeof body?.ok !== 'boolean') { json(422, { error: 'A shortcut-lane call names via "shortcut" and ok true or false.' }); return true; }
      json(200, { ok: true, row: await logUsage({ at: now(), ok: body.ok, httpStatus: Number.isInteger(body.httpStatus) ? body.httpStatus : null, via: 'shortcut', purpose: PURPOSES.has(body.purpose) ? body.purpose : 'turn' }) });
      return true;
    }
    if (url.pathname !== '/tai/pcc/chat') { json(404, { error: 'Unknown private-cloud route.' }); return true; }
    if (typeof body?.requestId !== 'string' || !REQUEST_ID.test(body.requestId)) { json(422, { error: 'A bounded request identity is required.' }); return true; }
    if (inFlight.has(body.requestId)) { json(409, { error: 'That request is already running.', code: 'duplicate' }); return true; }
    const tools = Array.isArray(body.tools) && body.tools.length <= 4 && JSON.stringify(body.tools).length <= 4096 ? body.tools : undefined;
    const ctl = new AbortController();
    const gone = () => { if (!res.writableEnded) ctl.abort(); };
    res.on('close', gone);
    res.writeHead(200, { 'Content-Type': 'application/x-ndjson', 'Cache-Control': 'no-store', 'X-Accel-Buffering': 'no' }); res.flushHeaders?.();
    const send = (o) => { if (!res.destroyed && !res.writableEnded) res.write(JSON.stringify(o) + '\n'); };
    const { receipt } = await chat({ messages: body.messages, model: PCC_MODELS.includes(body.model) ? body.model : 'pcc', maxTokens: body.maxTokens, temperature: body.temperature, tools, signal: ctl.signal,
      purpose: body.purpose, requestId: body.requestId, onText: (text) => send({ type: 'text', text }), onTool: (name) => send({ type: 'tool-call', name }) });
    res.off('close', gone);
    send(receipt.ok ? { type: 'done', receipt } : { type: 'error', code: receipt.error?.code ?? 'error', message: receipt.error?.body ?? '', receipt });
    if (!res.destroyed && !res.writableEnded) res.end();
    return true;
  }

  async function start() { wanted = true; attempt = 0; clearTimers(); if (child) return status(); return launch(); }
  async function stop() { wanted = false; clearTimers(); for (const c of inFlight.values()) c.abort(); kill(); if (!['missing', 'unsupported', 'refused'].includes(state)) state = 'stopped'; return status(); }
  return { handle, start, stop, status, chat, readAppleQuota, usage, setQuotaReader(f) { quotaReader = f; }, shutdown() { wanted = false; clearTimers(); for (const c of inFlight.values()) c.abort(); const mine = child; child = null; if (mine) { try { mine.kill('SIGKILL'); } catch { /* gone */ } } } };
}
