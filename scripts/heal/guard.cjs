// ── scripts/heal/guard.cjs (v6.6.3 §23.5) — no-network preload for contained runs ──
// Loaded with NODE_OPTIONS=--require into every Node process a verification
// script starts. Loopback stays reachable (local test servers); everything
// else throws. This is a guard for Node tooling, not a sandbox for arbitrary
// binaries — non-Node executables are refused before a script ever runs.
'use strict';
const net = require('node:net');
const tls = require('node:tls');
const dns = require('node:dns');
const LOCAL = /^(localhost|127\.\d+\.\d+\.\d+|::1|0\.0\.0\.0|\[::1\])$/i;
const deny = (host) => {
  const err = new Error(`LocAI no-network policy: connection to ${host} blocked during contained verification.`);
  err.code = 'LOCAI_NETWORK_BLOCKED';
  return err;
};
const hostOf = (args) => {
  const a = args[0];
  if (a && typeof a === 'object' && !Array.isArray(a)) return a.path ? 'localhost' : (a.host || a.hostname || 'localhost');
  if (typeof a === 'string' && Number.isNaN(Number(a))) return 'localhost'; // IPC path
  return typeof args[1] === 'string' ? args[1] : 'localhost';
};
const origConnect = net.Socket.prototype.connect;
net.Socket.prototype.connect = function patchedConnect(...args) {
  const list = Array.isArray(args[0]) ? args[0] : args;
  const host = String(hostOf(list));
  if (!LOCAL.test(host)) { const e = deny(host); process.nextTick(() => this.destroy(e)); return this; }
  return origConnect.apply(this, args);
};
const origTls = tls.connect;
tls.connect = function patchedTls(...args) {
  const host = String(hostOf(args));
  if (!LOCAL.test(host)) throw deny(host);
  return origTls.apply(this, args);
};
const origLookup = dns.lookup;
dns.lookup = function patchedLookup(host, ...rest) {
  if (!LOCAL.test(String(host))) { const cb = rest.find(x => typeof x === 'function'); const e = deny(host); if (cb) process.nextTick(() => cb(e)); return; }
  return origLookup.call(this, host, ...rest);
};
if (typeof globalThis.fetch === 'function') {
  const origFetch = globalThis.fetch;
  globalThis.fetch = function patchedFetch(input, init) {
    let host = 'localhost';
    try { host = new URL(typeof input === 'string' ? input : input.url).hostname; } catch { /* relative */ }
    if (!LOCAL.test(host)) return Promise.reject(deny(host));
    return origFetch(input, init);
  };
}

// ── Child processes inherit the guard, and network binaries are refused ─────
// A script could spawn a child with a scrubbed environment, or call curl
// directly from JavaScript. Every spawn path re-injects the guard/proxy
// environment and refuses known network executables. This remains a guard for
// Node tooling, not an OS sandbox; LocAI says so in the docs.
const cp = require('node:child_process');
const path = require('node:path');
const GUARD_PATH = __filename;
const NET_BIN = /^(curl|wget|aria2c|git|ssh|scp|sftp|ftp|rsync|nc|ncat|netcat|socat|telnet|http|https|httpie|pip3?|brew|apt|apt-get|docker|powershell|pwsh)(\.exe)?$/i;
const netBinIn = (cmd) => {
  const words = String(cmd).split(/[\s;&|()`$]+/).filter(Boolean);
  return words.find(w => NET_BIN.test(path.basename(w)) && !(path.basename(w).toLowerCase() === 'git' && !/\b(clone|fetch|pull|push|submodule|remote|ls-remote)\b/.test(cmd)));
};
const guardedEnv = (env) => {
  const base = { ...(env || process.env) };
  const want = `--require ${JSON.stringify(GUARD_PATH)}`;
  if (!String(base.NODE_OPTIONS || '').includes(GUARD_PATH)) base.NODE_OPTIONS = [base.NODE_OPTIONS, want].filter(Boolean).join(' ');
  for (const k of ['HTTP_PROXY', 'HTTPS_PROXY', 'http_proxy', 'https_proxy']) base[k] = 'http://127.0.0.1:9';
  base.NO_PROXY = base.no_proxy = 'localhost,127.0.0.1,::1';
  base.npm_config_offline = 'true';
  return base;
};
const refuse = (what) => deny(`${what} (network executable)`);
const wrap = (name, pickCmd, optsIndex) => {
  const orig = cp[name];
  if (typeof orig !== 'function') return;
  cp[name] = function guardedSpawn(...args) {
    const cmd = pickCmd(args);
    const bad = netBinIn(cmd);
    if (bad) {
      const err = refuse(bad);
      if (/Sync$/.test(name)) throw err;
      const cb = args.find(a => typeof a === 'function');
      if (cb) { process.nextTick(() => cb(err, '', '')); return undefined; }
      throw err;
    }
    // Locate or create the options object and force the guarded environment.
    let i = args.findIndex((a, k) => k >= optsIndex && a && typeof a === 'object' && !Array.isArray(a));
    if (i < 0) {
      i = args.findIndex(a => typeof a === 'function');
      if (i < 0) i = args.length;
      args.splice(i, 0, {});
      if (optsIndex === 2 && !Array.isArray(args[1])) args.splice(1, 0, []);
    }
    args[i] = { ...args[i], env: guardedEnv(args[i].env) };
    return orig.apply(this, args);
  };
};
wrap('spawn', a => [a[0], ...(Array.isArray(a[1]) ? a[1] : [])].join(' '), 1);
wrap('spawnSync', a => [a[0], ...(Array.isArray(a[1]) ? a[1] : [])].join(' '), 1);
wrap('execFile', a => [a[0], ...(Array.isArray(a[1]) ? a[1] : [])].join(' '), 1);
wrap('execFileSync', a => [a[0], ...(Array.isArray(a[1]) ? a[1] : [])].join(' '), 1);
wrap('exec', a => a[0], 1);
wrap('execSync', a => a[0], 1);
wrap('fork', a => `node ${a[0]}`, 1);

// ── v6.6.4 §4 — runtime child-executable policy (fail closed) ───────────────
// Only approved executable IDENTITIES may run: Node itself, the package
// manager, the toolchain family derived from the approved profile
// (LOCAI_ALLOWED_EXEC), and — for shells — ONLY the exact script texts npm
// itself was approved to run (LOCAI_APPROVED_CMDS). Command substitution,
// arbitrary `sh -c`, `shell: true` text and executables built from variables
// fail closed. Offline Mode is LocAI's contained execution/toolchain guard,
// not an operating-system sandbox.
const BASE_EXEC = ['node', 'nodejs', 'npm', 'npx', 'esbuild', 'biome', 'oxlint', 'tsc', 'true', 'false', 'echo'];
const SHELLS = new Set(['sh', 'bash', 'dash', 'zsh', 'ksh', 'cmd', 'cmd.exe', 'powershell', 'pwsh']);
const allowedExec = new Set([...BASE_EXEC, ...String(process.env.LOCAI_ALLOWED_EXEC || '').split(',').map(s => s.trim()).filter(Boolean)]);
let approvedCmds = [];
try { approvedCmds = JSON.parse(process.env.LOCAI_APPROVED_CMDS || '[]').map(c => String(c).trim().replace(/\s+/g, ' ')); } catch { approvedCmds = []; }
const execName = (p) => path.basename(String(p || '')).replace(/\.(exe|cmd|bat)$/i, '').toLowerCase();
const SUBSTITUTION = /\$\(|`|<\(/;

/** A shell payload is accepted only when it IS an approved script text. */
function approvedShellPayload(line) {
  const norm = String(line || '').trim().replace(/\s+/g, ' ');
  return !!norm && approvedCmds.includes(norm);
}
function execAllowed(file, args) {
  if (String(file) === process.execPath) return true;
  const name = execName(file);
  if (SHELLS.has(name)) {
    const i = args.findIndex(a => a === '-c' || a === '/c' || a === '/C');
    if (i < 0) return false;                       // an interactive/unknown shell: refused
    const payload = args.slice(i + 1).join(' ');
    return approvedShellPayload(payload);          // npm running an approved script text
  }
  if (!allowedExec.has(name)) return false;
  return !args.some(a => SUBSTITUTION.test(String(a)));
}
const execDeny = (what) => {
  const err = new Error(`LocAI Offline Mode: "${String(what).slice(0, 120)}" is not an approved contained-toolchain invocation and was not started.`);
  err.code = 'LOCAI_EXEC_BLOCKED';
  return err;
};
const wrapExec = (name, isShellText) => {
  const orig = cp[name];
  if (typeof orig !== 'function') return;
  cp[name] = function execPolicy(...args) {
    const file = args[0];
    const argv = Array.isArray(args[1]) ? args[1].map(String) : [];
    const opts = args.find((a, k) => k > 0 && a && typeof a === 'object' && !Array.isArray(a)) || {};
    // Network executables stay with the network guard (inner wrapper, own code).
    if (netBinIn([file, ...argv].join(' '))) return orig.apply(this, args);
    // exec/execSync and `shell: true` are shell TEXT: accepted only when the
    // exact invocation was structurally approved.
    const shellText = isShellText || opts.shell === true || typeof opts.shell === 'string';
    const ok = shellText ? approvedShellPayload([file, ...argv].join(' ')) : execAllowed(file, argv);
    if (!ok) {
      const err = execDeny(shellText ? [file, ...argv].join(' ') : execName(file));
      if (/Sync$/.test(name)) throw err;
      const cb = args.find(a => typeof a === 'function');
      if (cb) { process.nextTick(() => cb(err, '', '')); return undefined; }
      throw err;
    }
    return orig.apply(this, args);
  };
};
wrapExec('spawn', false);
wrapExec('spawnSync', false);
wrapExec('execFile', false);
wrapExec('execFileSync', false);
wrapExec('exec', true);
wrapExec('execSync', true);
