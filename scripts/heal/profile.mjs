// ── scripts/heal/profile.mjs (v6.6.3 §23) — Verification Profile ─────────────
// A reusable primitive (the future Test Bench consumes it): discover scripts,
// classify each under the no-network policy, propose a required profile, and
// validate an owner-approved one. Models only ever name scripts IN the profile.

export const DAEMON_SCRIPTS = new Set(['dev', 'dev:ui', 'dev:local', 'dev:win', 'dev:sandbox', 'preview', 'start', 'serve', 'watch']);

/** Executables a contained run may start (first word of each command segment). */
export const KNOWN_EXEC = new Set([
  'node', 'npm', 'npx', 'tsc', 'vite', 'vitest', 'jest', 'mocha', 'ava', 'tap', 'uvu', 'c8', 'nyc',
  'eslint', 'prettier', 'stylelint', 'tsx', 'ts-node', 'esbuild', 'rollup', 'webpack', 'parcel', 'babel',
  'rimraf', 'cross-env', 'run-s', 'run-p', 'npm-run-all', 'concurrently', 'echo', 'true', 'exit', 'test',
  'svelte-check', 'vue-tsc', 'astro', 'next', 'nuxt', 'tsup', 'unbuild', 'swc', 'biome', 'oxlint', 'depcheck',
  'cp', 'mkdir', 'rm', 'mv', 'cat', 'shx', 'copyfiles', 'del-cli', 'env',
]);
/** Obvious network / install / download commands. */
const NETWORK = [
  [/\b(?:npm|pnpm|yarn|bun)\s+(?:i|install|add|update|upgrade|up|ci|dlx|create|link|publish|login|audit)\b/, 'installs or fetches packages'],
  [/(?:^|[\s;&|(])(?:curl|wget|aria2c|httpie|iwr|irm|Invoke-WebRequest|Invoke-RestMethod)(?=[\s;&|)]|$)/, 'downloads over the network'],
  [/\bgit\s+(?:clone|fetch|pull|push|submodule|remote|ls-remote)\b/, 'talks to a git remote'],
  [/\b(?:pip3?|pipx|poetry|uv)\s+(?:install|add|sync)\b|\bgo\s+(?:get|install|mod\s+download)\b|\bcargo\s+(?:install|fetch|update)\b|\bgem\s+install\b|\bbrew\s|\bapt(?:-get)?\s|\bdocker\s+(?:pull|push|run|build)\b/, 'installs from a package registry'],
  [/\b(?:ssh|scp|rsync|sftp|ftp|telnet|nc|ncat|socat)\b/, 'opens a network connection'],
  [/https?:\/\/(?!localhost|127\.0\.0\.1)/i, 'references a remote URL'],
  [/\bnpx\s+(?:-y|--yes)\b|\bnpm\s+exec\b|\bpnpm\s+dlx\b|\byarn\s+dlx\b/, 'may download a package on demand'],
];
/* ── v6.6.4 §4 — STRUCTURAL COMMAND CLASSIFICATION ──────────────────────────
   Offline Mode decides which executable ATOMS a script may run. A command is
   available only when every segment's executable resolves to an approved local
   toolchain name. Anything LocAI cannot prove — command substitution, a shell
   -c payload, an executable built from a variable, a quoted path to an
   unapproved binary — is refused, not pattern-matched away. */
const SUBSTITUTION = /\$\(|`|<\(|\$\{[^}]*\}\s*[^\s]*\s*$/;
const SHELL_NAMES = new Set(['sh', 'bash', 'dash', 'zsh', 'ksh', 'csh', 'fish', 'cmd', 'cmd.exe', 'powershell', 'pwsh', 'eval', 'source', 'xargs', 'env-shell']);

/** Split a command line into segments of ATOMS, keeping quoted atoms whole. */
export function tokenizeCommand(line) {
  const segments = [];
  let atoms = [];
  let buf = '';
  let quote = null;
  let quoted = false;
  const pushAtom = () => { if (buf !== '' || quoted) atoms.push({ text: buf, quoted }); buf = ''; quoted = false; };
  const pushSeg = () => { pushAtom(); if (atoms.length) segments.push(atoms); atoms = []; };
  const src = String(line ?? '');
  for (let i = 0; i < src.length; i++) {
    const c = src[i];
    if (quote) { if (c === quote) { quote = null; } else buf += c; continue; }
    if (c === '"' || c === "'") { quote = c; quoted = true; continue; }
    if (c === '\\' && i + 1 < src.length) { buf += src[++i]; continue; }
    if (c === '&' || c === '|' || c === ';' || c === '\n') {
      if ((c === '&' && src[i + 1] === '&') || (c === '|' && src[i + 1] === '|')) i++;
      pushSeg();
      continue;
    }
    if (/\s/.test(c)) { pushAtom(); continue; }
    buf += c;
  }
  pushSeg();
  return segments;
}

const baseName = (t) => String(t).split(/[\\/]/).pop().replace(/\.(exe|cmd|bat)$/i, '');

/**
 * The executable a segment starts (skipping env assignments and `env`/`cross-env`
 * wrappers), or null when the segment runs nothing.
 * Returns { name, atom } or { refuse: reason }.
 */
export function segmentExecutable(atoms) {
  let i = 0;
  while (i < atoms.length && /^[A-Za-z_][A-Za-z0-9_]*=/.test(atoms[i].text) && !atoms[i].quoted) i++;
  if (i >= atoms.length) return { name: null };
  let atom = atoms[i];
  if (/^(env|cross-env)$/.test(baseName(atom.text))) {
    i++;
    while (i < atoms.length && /^[A-Za-z_][A-Za-z0-9_]*=/.test(atoms[i].text)) i++;
    if (i >= atoms.length) return { refuse: 'runs nothing after env assignments' };
    atom = atoms[i];
  }
  const text = atom.text;
  if (!text) return { name: null };
  if (/^\$/.test(text)) return { refuse: `executable comes from a variable (${text})` };
  return { name: baseName(text), atom, rest: atoms.slice(i + 1) };
}

/** Structural verdict for one command line. `null` = available. */
export function refuseCommand(line, allowed = KNOWN_EXEC) {
  const raw = String(line ?? '');
  if (SUBSTITUTION.test(raw)) return 'uses command substitution ($( ), backticks or process substitution)';
  for (const atoms of tokenizeCommand(raw)) {
    const exec = segmentExecutable(atoms);
    if (exec.refuse) return exec.refuse;
    if (!exec.name) continue;
    if (SHELL_NAMES.has(exec.name.toLowerCase())) return `runs a shell (${exec.name}); Offline Mode cannot prove what a shell payload executes`;
    if (!allowed.has(exec.name)) return `"${exec.name}" is not part of the approved local toolchain`;
  }
  return null;
}

const DAEMON_HINT = /(?:^|\s)(?:--watch\b|-w\b|serve\b|vite(?:\s+(?:dev|serve|preview))?\s*$|next\s+(?:dev|start)\b|nodemon\b)/;

/**
 * Classify ONE script (recursing through `npm run x` references).
 * → { name, command, status: 'available'|'unavailable', reason?, kind }
 */
export function classifyScript(name, scripts, seen = new Set()) {
  const command = String(scripts[name] ?? '');
  const out = { name, command, kind: kindOf(name) };
  if (!command) return { ...out, status: 'unavailable', reason: 'No such script.' };
  if (seen.has(name)) return { ...out, status: 'unavailable', reason: 'Scripts reference each other in a loop.' };
  seen.add(name);
  if (DAEMON_SCRIPTS.has(name) || DAEMON_HINT.test(command)) return { ...out, status: 'unavailable', reason: 'Starts a long-running server or watcher and never exits.' };
  for (const [re, why] of NETWORK) if (re.test(command)) return { ...out, status: 'unavailable', reason: `Refused by the no-network policy: it ${why}.` };
  // Pre/post hooks run implicitly with `npm run`; they must pass too.
  for (const hook of [`pre${name}`, `post${name}`]) {
    if (scripts[hook] !== undefined) {
      const h = classifyScript(hook, scripts, new Set(seen));
      if (h.status !== 'available') return { ...out, status: 'unavailable', reason: `Its ${hook} hook: ${h.reason}` };
    }
  }
  /* v6.6.4 §4 — structural: every segment's executable atom must resolve to an
     approved local toolchain name; anything unprovable is unavailable. */
  const structural = refuseCommand(command);
  if (structural) return { ...out, status: 'unavailable', reason: `Refused by Offline Mode: it ${structural}.` };
  for (const atoms of tokenizeCommand(command)) {
    const exec = segmentExecutable(atoms);
    if (!exec.name) continue;
    const rest = (exec.rest ?? []).map(a => a.text);
    if (/^(?:npm|pnpm|yarn|bun)$/.test(exec.name)) {
      if (/^(?:run|run-script)$/.test(rest[0] ?? '')) {
        const target = rest.slice(1).find(w => !w.startsWith('-'));
        if (!target) return { ...out, status: 'unavailable', reason: 'Runs a script it does not name.' };
        const inner = classifyScript(target, scripts, new Set(seen));
        if (inner.status !== 'available') return { ...out, status: 'unavailable', reason: `It runs "${target}": ${inner.reason}` };
        continue;
      }
      if (/^(?:test|t)$/.test(rest[0] ?? '')) {
        const inner = classifyScript('test', scripts, new Set(seen));
        if (inner.status !== 'available') return { ...out, status: 'unavailable', reason: `It runs "test": ${inner.reason}` };
        continue;
      }
      return { ...out, status: 'unavailable', reason: `"${exec.name} ${rest[0] ?? ''}" is a package-manager command LocAI cannot classify as offline.` };
    }
  }
  return { ...out, status: 'available' };
}

function kindOf(name) {
  if (/^(?:typecheck|type-check|tsc|check:types)$/.test(name)) return 'typecheck';
  if (/^lint(?::|$)/.test(name)) return 'lint';
  if (/^build(?::|$)/.test(name)) return 'build';
  if (/^test(?::|$)/.test(name)) return 'test';
  return 'other';
}

/** All scripts, classified, plus the default proposal (typecheck → test → build; lint advisory). */
export function discoverScripts(pkg) {
  const scripts = pkg && typeof pkg.scripts === 'object' && pkg.scripts ? pkg.scripts : {};
  const list = Object.keys(scripts).filter(n => !/^(?:pre|post)/.test(n) || !scripts[n.replace(/^(?:pre|post)/, '')])
    .map(n => classifyScript(n, scripts));
  const ok = (n) => list.find(s => s.name === n && s.status === 'available');
  const required = ['typecheck', 'test', 'build'].filter(ok);
  const advisory = ['lint'].filter(ok);
  return { scripts: list, proposal: { required, advisory } };
}

/**
 * Validate an owner-approved profile against the CURRENT package.json.
 * Order is preserved (it is the run order).
 */
export function validateProfile(pkg, profile) {
  const { scripts } = discoverScripts(pkg);
  const problems = [];
  const clean = (names) => [...new Set((Array.isArray(names) ? names : []).map(String))];
  const required = clean(profile?.required);
  const advisory = clean(profile?.advisory).filter(n => !required.includes(n));
  for (const n of [...required, ...advisory]) {
    const s = scripts.find(x => x.name === n);
    if (!s) problems.push(`"${n}" is not a script in package.json.`);
    else if (s.status !== 'available') problems.push(`"${n}" is unavailable: ${s.reason}`);
  }
  if (!required.length) problems.push('A verification profile needs at least one required script.');
  /* v6.6.3.1 — the reusable profile carries its network policy. Only
     'offline' exists today; Controlled Dependency Access is future work. */
  const networkPolicy = profile?.networkPolicy ?? 'offline';
  if (networkPolicy !== 'offline') problems.push(`Network policy "${networkPolicy}" is not available; contained verification runs offline.`);
  return problems.length ? { ok: false, problems } : { ok: true, profile: { required, advisory, networkPolicy: 'offline', approvedAt: Date.now() } };
}

/** v6.6.3.1 — the executable family an approved profile may start at runtime. */
export function profileExecutables(pkg, profile) {
  const scripts = pkg && typeof pkg.scripts === 'object' && pkg.scripts ? pkg.scripts : {};
  const names = new Set();
  const visit = (name, seen = new Set()) => {
    if (seen.has(name) || scripts[name] === undefined) return;
    seen.add(name);
    for (const n of [`pre${name}`, name, `post${name}`]) {
      const cmd = String(scripts[n] ?? '');
      for (const atoms of tokenizeCommand(cmd)) {
        const exec = segmentExecutable(atoms);
        if (!exec.name) continue;
        const rest = (exec.rest ?? []).map(a => a.text);
        if (KNOWN_EXEC.has(exec.name)) names.add(exec.name);
        // LocAI's explicit app-env wrapper launches its literal next argument.
        // Derive that tool from the approved script, never from arbitrary Node source.
        if (exec.name === 'node' && /^(?:\.\/)?scripts\/with-app-env\.mjs$/.test(rest[0] ?? '') && KNOWN_EXEC.has(rest[1])) names.add(rest[1]);
        if (/^(?:npm|pnpm|yarn)$/.test(exec.name) && /^(?:run|run-script)$/.test(rest[0] ?? '')) visit(rest.slice(1).find(w => !w.startsWith('-')) ?? '', seen);
        if (/^(?:npm|pnpm|yarn)$/.test(exec.name) && /^(?:test|t)$/.test(rest[0] ?? '')) visit('test', seen);
      }
    }
  };
  for (const n of [...(profile?.required ?? []), ...(profile?.advisory ?? [])]) visit(n);
  return [...names];
}

/** The exact script command lines npm itself may hand to a shell (`sh -c <text>`). */
export function approvedCommandLines(pkg, profile) {
  const scripts = pkg?.scripts ?? {};
  const out = new Set();
  const visit = (name, seen = new Set()) => {
    if (seen.has(name) || scripts[name] === undefined) return;
    seen.add(name);
    for (const n of [`pre${name}`, name, `post${name}`]) {
      const cmd = scripts[n];
      if (typeof cmd !== 'string') continue;
      out.add(cmd.trim().replace(/\s+/g, ' '));
      for (const atoms of tokenizeCommand(cmd)) {
        const exec = segmentExecutable(atoms);
        const rest = (exec.rest ?? []).map(a => a.text);
        if (exec.name && /^(?:npm|pnpm|yarn)$/.test(exec.name)) {
          if (/^(?:run|run-script)$/.test(rest[0] ?? '')) visit(rest.slice(1).find(w => !w.startsWith('-')) ?? '', seen);
          if (/^(?:test|t)$/.test(rest[0] ?? '')) visit('test', seen);
        }
      }
    }
  };
  for (const n of [...(profile?.required ?? []), ...(profile?.advisory ?? [])]) visit(n);
  return [...out];
}
