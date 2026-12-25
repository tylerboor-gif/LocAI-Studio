// ── scripts/tai-native/vault-client.mjs (v6.8.8.13 session 1, A1) — the launcher's end of LocAI Vault ──
//
// Starts LocAI Vault.app's own program as a child and talks to it over the three pipes made for that child, in the frames of
// Shared/BrokerCore.swift (`runPiped`): no socket and no port, so no other process can join. The launch token goes down the pipe
// as the first frame and must come back in the app's hello; it is never on a command line, in the environment or in a file.
//
// A key passes through here once, on its way in (`set`), and never comes back: the app answers with `configured` and the last four
// characters only. Nothing here logs an argument, and no error carries one. The rules are checked here first (vault-rules.mjs),
// so a wrong address never reaches the app, and again in the app, which does not trust this file.
//
// Session 3 of v6.8.8.13 (TIA Home) moves the keys here. Until then nothing in LocAI calls this but its tests and the Mac check.
import { spawn } from 'node:child_process';
import { randomBytes, timingSafeEqual } from 'node:crypto';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { APPS, bundlePath, nativeDirFor } from './build.mjs';
import { NativeError, PROTOCOL } from './supervisor.mjs';
import { HEARTBEAT_MS, SILENCE_KILL_MS } from './heartbeat.mjs';
import { nativeOperationProblem } from './native-operations.mjs';
import { VAULT_MAX_FRAME, VAULT_PROBLEMS, VAULT_PROVIDERS, vaultKeyProblem, vaultProxyRequest } from './vault-rules.mjs';

export const VAULT_HELLO_TIMEOUT_MS = 15_000;
/** status, set and delete answer from this Mac; a provider may think for minutes. */
export const VAULT_LOCAL_DEADLINE_MS = 15_000;
export const VAULT_PROXY_DEADLINE_MS = 600_000;
const GRACE_MS = 1_500;

/** Splits bytes into frames, one JSON object a line, in time that grows with the bytes only (a frame may be 48 MB). `onFrame` gets each
 *  object; a line longer than `max`, or one that is not JSON, ends it with `onBad`. */
export function vaultFrameReader(max, onFrame, onBad) {
  let parts = [], size = 0, dead = false;
  const bad = (why) => { dead = true; parts = []; onBad(why); };
  return (chunk) => {
    let at = 0;
    while (!dead && at < chunk.length) {
      const nl = chunk.indexOf(0x0a, at), end = nl === -1 ? chunk.length : nl;
      size += end - at;
      if (size > max) { bad('frame-too-large'); return; }
      if (end > at) parts.push(chunk.subarray(at, end));
      if (nl === -1) return;
      const line = Buffer.concat(parts); parts = []; size = 0; at = nl + 1;
      if (!line.length) continue;
      let frame;
      try { frame = JSON.parse(line.toString('utf8')); } catch { bad('bad-frame'); return; }
      if (frame && typeof frame === 'object' && !Array.isArray(frame)) onFrame(frame);
    }
  };
}

const refusal = (code) => new NativeError(code, VAULT_PROBLEMS[code] ?? 'LocAI Vault refused that.');

/**
 * `mode`: 'native' (LocAI Vault.app) or 'fixture' (fixture-vault.mjs, the same protocol and rules with keys in memory).
 * `launch`: starts the child instead (tests: a simulated build). `fixtureArgs`: the stand-in's own.
 */
export function createVaultClient({ selfRoot, mode = 'native', platform = process.platform, log = () => {}, now = () => Date.now(), launch = null, fixtureArgs = [],
  heartbeatMs = HEARTBEAT_MS, silenceKillMs = SILENCE_KILL_MS, helloTimeoutMs = VAULT_HELLO_TIMEOUT_MS } = {}) {
  let live = null, seq = 0, stopped = false;

  function startChild() {
    const stdio = ['pipe', 'pipe', 'pipe'];
    // Its own small environment: the launcher's may hold a provider's key.
    const env = Object.fromEntries(['PATH', 'HOME', 'TMPDIR', 'USER', 'LANG'].filter(k => process.env[k]).map(k => [k, process.env[k]]));
    if (launch) return launch({ stdio, env });
    if (mode === 'fixture') return spawn(process.execPath, [join(nativeDirFor(selfRoot), 'fixture-vault.mjs'), '--stdio', ...fixtureArgs], { stdio, env });
    if (platform !== 'darwin') throw new NativeError('unsupported-platform', 'LocAI Vault runs only on macOS.');
    const exe = join(bundlePath(selfRoot, 'vault'), 'Contents', 'MacOS', APPS.vault.exe);
    if (!existsSync(exe)) throw new NativeError('not-built', `${APPS.vault.bundle} has not been built yet.`);
    return spawn(exe, ['--stdio'], { stdio, env });
  }

  function connect() {
    if (stopped) return Promise.reject(new NativeError('stopped', 'LocAI Vault was stopped.'));
    if (live) return live.ready;
    const token = randomBytes(32).toString('hex');
    const me = { child: null, calls: new Map(), manifest: null, hello: null, lastPongAt: now(), beat: null, ready: null, gone: false };
    live = me;
    me.ready = new Promise((resolve, reject) => {
      const helloTimer = setTimeout(() => end('launch-timeout', 'LocAI Vault did not answer in time.'), helloTimeoutMs);
      /** Once, whatever ended it: everyone waiting is told, and the next call starts a new one. */
      function end(code, message) {
        if (me.gone) return;
        me.gone = true; if (live === me) live = null;
        clearTimeout(helloTimer); clearInterval(me.beat);
        const err = new NativeError(code, message);
        for (const c of [...me.calls.values()]) c.settle(err);
        reject(err);
        try { me.child?.stdin.end(); me.child?.kill('SIGKILL'); } catch { /* gone */ }
      }
      me.end = end;
      try { me.child = startChild(); } catch (e) { end(e?.code ?? 'launch-failed', e instanceof NativeError ? e.message : 'LocAI Vault could not be started.'); return; }
      const child = me.child;
      child.on('error', () => end('launch-failed', 'LocAI Vault could not be started.'));
      child.on('exit', () => (me.manifest ? end('broker-exited', 'LocAI Vault stopped before answering.') : end('launch-failed', 'LocAI Vault stopped as it started.')));   // before it is up nothing was asked of it, so nothing was sent
      child.stdin.on('error', () => { /* the exit follows */ });
      child.stderr.on('data', (d) => log(`[locai-vault] ${String(d).trim().slice(0, 300)}`));
      me.send = (frame) => { if (!me.gone) child.stdin.write(`${JSON.stringify(frame)}\n`); };
      child.stdout.on('data', vaultFrameReader(VAULT_MAX_FRAME, (f) => {
        if (!me.hello) {
          const given = Buffer.from(String(f.token ?? '')), want = Buffer.from(token);
          if (f.t !== 'hello' || f.app !== 'vault' || f.protocol !== PROTOCOL || given.length !== want.length || !timingSafeEqual(given, want)) { end('unauthorized', 'What answered is not LocAI Vault as it was started.'); return; }
          me.hello = { build: f.build ?? null, os: f.os ?? null, pid: Number.isInteger(f.pid) ? f.pid : null };
          me.send({ t: 'welcome', protocol: PROTOCOL });
          return;
        }
        if (f.t === 'capabilities') {
          me.manifest = Array.isArray(f.modules) ? f.modules : [];
          clearTimeout(helloTimer);
          if (!me.beat) { let n = 0; me.lastPongAt = now(); me.beat = setInterval(() => { if (now() - me.lastPongAt > silenceKillMs) end('silent', 'LocAI Vault stopped answering.'); else me.send({ t: 'ping', seq: ++n }); }, heartbeatMs); me.beat.unref?.(); }
          resolve(me); return;
        }
        if (f.t === 'pong') { me.lastPongAt = now(); return; }
        const c = me.calls.get(f.id);
        if (!c) return;
        if (f.t === 'stream') { try { c.onChunk?.(f.chunk ?? {}, f.seq); } catch { /* the reader's own */ } return; }
        if (f.t === 'result') c.settle(null, { result: f.result ?? {}, receipt: f.receipt ?? null });
        if (f.t === 'error') c.settle(new NativeError(String(f.code ?? 'error'), String(f.message ?? 'LocAI Vault refused that.'), f.receipt ?? null));
      }, (why) => end(why, 'LocAI Vault sent something LocAI could not read.')));
      me.send({ t: 'auth', token });
    });
    me.ready.catch(() => { /* each caller hears it */ });
    return me.ready;
  }

  async function invoke(op, args, { deadlineMs = VAULT_LOCAL_DEADLINE_MS, signal = null, onChunk = null } = {}) {
    const missing = nativeOperationProblem('vault', op);
    if (missing) throw new NativeError('unknown-op', missing);
    if (signal?.aborted) throw new NativeError('cancelled-unsent', 'Cancelled before it started.');
    const me = await connect(), id = `v${++seq}`;
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => { me.send({ t: 'cancel', id, reason: 'deadline' }); call.settle(new NativeError('deadline', `No answer within ${Math.round(deadlineMs / 1000)} s.`)); }, deadlineMs + GRACE_MS);
      const abort = () => { me.send({ t: 'cancel', id, reason: 'cancel' }); call.settle(new NativeError('cancelled', 'Cancelled.')); };
      const call = { onChunk, settle(err, value) { if (!me.calls.delete(id)) return; clearTimeout(timer); signal?.removeEventListener('abort', abort); if (err) reject(err); else resolve(value); } };
      me.calls.set(id, call);
      signal?.addEventListener('abort', abort, { once: true });
      if (me.gone) { call.settle(new NativeError('broker-exited', 'LocAI Vault stopped before answering.')); return; }
      me.send({ t: 'invoke', id, module: 'vault', op, args, deadline: now() + deadlineMs });
    });
  }
  const named = (provider) => { if (typeof provider !== 'string' || !Object.hasOwn(VAULT_PROVIDERS, provider)) throw refusal('unknown-provider'); return provider; };

  return {
    /** { signingMode, providers: { <id>: { configured, last4 } } }. Never a key. */
    status: async () => (await invoke('status', {})).result,
    /** Save a key, or save over one. */
    set: async (provider, key) => { named(provider); if (vaultKeyProblem(key)) throw refusal('invalid-key'); return (await invoke('set', { provider, key })).result; },
    remove: async (provider) => (await invoke('delete', { provider: named(provider) })).result,
    /**
     * One call to a provider, its key added by LocAI Vault. `body`: a string or bytes. Whole: { status, headers, body, receipt }. With
     * `onHead` or `onData` it is streamed: `onHead({ status, headers })`, then `onData(bytes)` for each piece, and the promise ends
     * with { status, headers, body: null, receipt }.
     */
    async proxy({ provider, method = 'GET', url, headers = {}, body = null }, { signal = null, deadlineMs = VAULT_PROXY_DEADLINE_MS, onHead = null, onData = null } = {}) {
      const stream = !!(onHead || onData);
      const args = { provider, method, url, headers, ...(body === null || body === undefined ? {} : { bodyBase64: Buffer.from(body).toString('base64') }), ...(stream ? { stream: true } : {}) };
      const checked = vaultProxyRequest(args);
      if (!checked.ok) throw refusal(checked.code);
      const { result, receipt } = await invoke('proxy', args, { signal, deadlineMs, onChunk: stream ? (c) => { if (typeof c.status === 'number') onHead?.({ status: c.status, headers: c.headers ?? {} }); else if (typeof c.bodyBase64 === 'string') onData?.(Buffer.from(c.bodyBase64, 'base64')); } : null });
      return { status: result.status, headers: result.headers ?? {}, body: stream ? null : Buffer.from(result.bodyBase64 ?? '', 'base64'), receipt };
    },
    /** What the running app said of itself, or null when it is not running. No key, and it never starts the app. */
    running: () => (live?.manifest ? { hello: live.hello, manifest: live.manifest } : null),
    start: async () => { const me = await connect(); return { hello: me.hello, manifest: me.manifest }; },
    async stop() {
      stopped = true;
      const me = live;
      if (!me || me.gone) return;
      const left = new Promise((r) => { me.child?.once('exit', r); setTimeout(r, 2000).unref?.(); });
      if (me.manifest) { me.send({ t: 'shutdown' }); await left; }
      me.end('stopped', 'LocAI Vault was stopped.');
    },
  };
}
