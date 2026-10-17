import {assertLocalExecutionAllowed,beginLocalExecution} from './heal/remote-lane.mjs';
// ── scripts/job-workspace.mjs (v6.4.3 §24/§25/§26) ───────────────────────────
//
// AN ISOLATED WORKING AREA PER HUB JOB.
//
// The `/repo/*` bridge can write to the canonical repository — that is what it
// is for, behind an explicit human approval per write. Hub workers must NOT
// inherit that reach merely because the underlying machinery has it. A job
// works in its own directory; the canonical source is untouched until some
// future explicit apply/export step that this release does not build.
//
// ⚠️ THE AUTHORITY ROOT IS THE WORKSPACE'S REALPATH.
//
// `path.resolve` is purely LEXICAL — it collapses `..` textually and does not
// follow symlinks. (The comment beside `repoRel` in dev-local.mjs says resolve()
// "has already followed" a symlink; it has not. Left alone here rather than
// changed mid-release, but this module must not repeat the assumption.)
//
// So containment is checked against `fs.realpathSync` of BOTH the root and the
// target. A symlink inside the workspace pointing at `/etc` resolves to `/etc`
// and is refused. For a file being created, the deepest existing ancestor is
// realpath'd instead, because a path that does not exist yet cannot be resolved.

import { spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import {
  existsSync, mkdirSync, readFileSync, writeFileSync, readdirSync, statSync, lstatSync,
  realpathSync, rmSync, renameSync,
} from 'node:fs';
import { join, resolve, relative, sep, dirname } from 'node:path';

/** Package scripts a job may run. Everything else is refused. */
export const RUNNABLE_SCRIPTS = ['typecheck', 'build', 'lint', 'test', 'test:v631', 'test:v64', 'test:v642', 'test:v643', 'test:v6431', 'test:regression'];

/* Daemons never exit, so running one from a task would hang the job and leave a
   server bound to a port after it. Named explicitly rather than pattern-matched:
   a new daemon script should have to be considered, not silently admitted. */
export const DAEMON_SCRIPTS = ['dev', 'dev:ui', 'dev:local', 'dev:win', 'dev:sandbox', 'preview', 'start', 'serve', 'watch'];

export const RUN_TIMEOUT_MS = 10 * 60_000;
/** Bounded so a runaway build cannot exhaust memory through captured output. */
export const MAX_OUTPUT_CHARS = 200_000;

/**
 * Contain `rel` within `rootPath`, following symlinks.
 *
 * Returns `{ ok, abs, rel }` or `{ ok: false, error }`. `allowMissing` is for
 * creation: the deepest existing ancestor is checked instead of the leaf.
 */
export function containedPath(rootPath, rel, { allowMissing = false } = {}) {
  const raw = String(rel ?? '').replace(/^\/+/, '');
  if (!raw) return { ok: false, error: 'A path is required.' };
  if (raw.split(/[\\/]/).some(seg => seg === '..')) {
    return { ok: false, error: 'Path traversal is not permitted.' };
  }
  let rootReal;
  try { rootReal = realpathSync(rootPath); } catch { return { ok: false, error: 'The workspace does not exist.' }; }

  const abs = resolve(rootReal, raw);
  // Realpath the target, or its deepest existing ancestor when creating.
  let probe = abs;
  if (allowMissing) {
    while (!existsSync(probe) && probe !== dirname(probe)) probe = dirname(probe);
  }
  let targetReal;
  try { targetReal = realpathSync(probe); } catch { return { ok: false, error: 'That path does not exist.' }; }

  const within = targetReal === rootReal || targetReal.startsWith(rootReal + sep);
  if (!within) {
    // This is the symlink-escape case: lexically inside, really outside.
    return { ok: false, error: 'That path resolves outside the job workspace.' };
  }
  return { ok: true, abs, rel: relative(rootReal, abs).split(sep).join('/'), rootReal };
}

export function ensureWorkspace(baseDir, jobId) {
  if (!/^[A-Za-z0-9._-]{1,120}$/.test(String(jobId ?? ''))) return null;
  const dir = join(baseDir, jobId);
  mkdirSync(dir, { recursive: true });
  return dir;
}

export function listWorkspace(rootPath, rel = '.') {
  const c = containedPath(rootPath, rel === '.' ? './' : rel);
  if (!c.ok) return c;
  const out = [];
  const walk = (dir, prefix, depth) => {
    if (depth > 6) return;
    for (const name of readdirSync(dir)) {
      if (name === '.git' || name === 'node_modules') continue;
      const abs = join(dir, name);
      const relPath = prefix ? `${prefix}/${name}` : name;
      // Never follow a directory or file symlink while enumerating. Direct
      // operations still use containedPath()/realpath as their authority, but
      // a listing must not disclose names below a link that leaves the root.
      const st = lstatSync(abs);
      if (st.isSymbolicLink()) continue;
      if (st.isDirectory()) walk(abs, relPath, depth + 1);
      else out.push({ path: relPath, bytes: st.size });
    }
  };
  walk(c.abs, c.rel === '' ? '' : c.rel, 0);
  return { ok: true, files: out };
}

/**
 * v6.4.3.2 (§2.10) — existence via metadata, not by reading the bytes.
 *
 * The artifact check asked "does this exist?" by calling `read`, which pulls the
 * whole file into memory and back across the bridge. For a build output that is
 * a large binary, that is an expensive way to learn a boolean — and it fails for
 * a file that exists but cannot be decoded as UTF-8, reporting "missing" when
 * the artifact is sitting right there.
 *
 * Same containment authority; `lstat` so a symlink is not followed.
 */
export function statWorkspaceFile(rootPath, rel) {
  const c = containedPath(rootPath, rel);
  if (!c.ok) return { ...c, exists: false };
  try {
    const st = lstatSync(c.abs);
    if (st.isSymbolicLink()) return { ok: true, exists: false, path: c.rel, reason: 'symlink' };
    return {
      ok: true,
      exists: true,
      path: c.rel,
      bytes: st.size,
      kind: st.isDirectory() ? 'directory' : st.isFile() ? 'file' : 'other',
      modifiedAt: st.mtimeMs,
    };
  } catch {
    return { ok: true, exists: false, path: c.rel };
  }
}

export function readWorkspaceFile(rootPath, rel) {
  const c = containedPath(rootPath, rel);
  if (!c.ok) return c;
  if (!existsSync(c.abs) || statSync(c.abs).isDirectory()) return { ok: false, error: 'Not a file.' };
  return { ok: true, path: c.rel, content: readFileSync(c.abs, 'utf8') };
}

export function writeWorkspaceFile(rootPath, rel, content) {
  const c = containedPath(rootPath, rel, { allowMissing: true });
  if (!c.ok) return c;
  mkdirSync(dirname(c.abs), { recursive: true });
  writeFileSync(c.abs, String(content ?? ''), 'utf8');
  return { ok: true, path: c.rel, bytes: Buffer.byteLength(String(content ?? '')) };
}

/** Write owner-supplied binary bytes through the generic job-workspace guard. */
export function writeWorkspaceBinaryFile(rootPath, rel, bytes) {
  const c = containedPath(rootPath, rel, { allowMissing: true });
  if (!c.ok) return c;
  const payload = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes ?? []);
  mkdirSync(dirname(c.abs), { recursive: true });
  writeFileSync(c.abs, payload);
  return {
    ok: true,
    path: c.rel,
    bytes: payload.byteLength,
    sha256: createHash('sha256').update(payload).digest('hex'),
  };
}

export function deleteWorkspaceFile(rootPath, rel) {
  const c = containedPath(rootPath, rel);
  if (!c.ok) return c;
  rmSync(c.abs, { recursive: true, force: true });
  return { ok: true, path: c.rel, deleted: true };
}

export function moveWorkspaceFile(rootPath, from, to) {
  const a = containedPath(rootPath, from);
  if (!a.ok) return a;
  const b = containedPath(rootPath, to, { allowMissing: true });
  if (!b.ok) return b;
  mkdirSync(dirname(b.abs), { recursive: true });
  renameSync(a.abs, b.abs);
  return { ok: true, from: a.rel, to: b.rel };
}

/** Why a script may not be run, or null when it may. */
export function scriptRefusal(name, availableScripts = null) {
  const script = String(name ?? '').trim();
  if (!script) return 'A package script name is required.';
  if (DAEMON_SCRIPTS.includes(script)) {
    return `"${script}" starts a long-running server and never exits, so a job may not run it.`;
  }
  if (!RUNNABLE_SCRIPTS.includes(script)) {
    return `"${script}" is not in the runnable script allowlist.`;
  }
  if (availableScripts && !availableScripts.includes(script)) {
    return `Package script "${script}" is unavailable in this workspace.`;
  }
  return null;
}

/**
 * Run one allowlisted package script in a job workspace.
 *
 * Structured by NAME, never a shell string: there is no way to express an
 * arbitrary command. The child runs detached so the whole process tree can be
 * killed on timeout — killing only the npm wrapper would leave the compiler it
 * spawned running.
 */
export function runWorkspaceScript(rootPath, name, { timeoutMs = RUN_TIMEOUT_MS, signal } = {}) {
  try{assertLocalExecutionAllowed(rootPath);}catch(e){return Promise.resolve({ok:false,refused:true,code:e.code,error:e.message,usd:0});}
  const refusal = scriptRefusal(name);
  if (refusal) return Promise.resolve({ ok: false, error: refusal });
  let rootReal;
  try { rootReal = realpathSync(rootPath); } catch { return Promise.resolve({ ok: false, error: 'The workspace does not exist.' }); }
  const packagePath = join(rootReal, 'package.json');
  if (!existsSync(packagePath)) {
    return Promise.resolve({ ok: false, error: 'This workspace has no package.json, so it has no scripts to run.' });
  }
  let availableScripts;
  try {
    const pkg = JSON.parse(readFileSync(packagePath, 'utf8'));
    availableScripts = Object.keys(pkg?.scripts ?? {});
  } catch {
    return Promise.resolve({ ok: false, error: 'This workspace has an unreadable package.json.' });
  }
  const unavailable = scriptRefusal(name, availableScripts);
  if (unavailable) return Promise.resolve({ ok: false, error: unavailable });
  if (signal?.aborted) {
    return Promise.resolve({ ok: false, cancelled: true, error: 'Verification cancelled.', usd: 0 });
  }

  return new Promise((resolveRun) => {
    const started = Date.now();
    let out = '';
    let truncated = false;
    const append = (chunk) => {
      if (out.length >= MAX_OUTPUT_CHARS) { truncated = true; return; }
      out += String(chunk).slice(0, MAX_OUTPUT_CHARS - out.length);
    };
    const release=beginLocalExecution();
    const child = spawn('npm', ['run', '--silent', name], {
      cwd: rootReal,
      detached: true,
      stdio: ['ignore', 'pipe', 'pipe'],
      env: { ...process.env, NO_COLOR: '1', CI: '1' },
    });
    child.stdout?.on('data', append);
    child.stderr?.on('data', append);

    let timedOut = false;
    let cancelled = false;
    let settled = false;
    const killTree = () => {
      try { process.kill(-child.pid, 'SIGKILL'); } catch { try { child.kill('SIGKILL'); } catch { /* already gone */ } }
    };
    const timer = setTimeout(() => {
      timedOut = true;
      // Negative pid kills the process GROUP, not just the npm wrapper.
      killTree();
    }, timeoutMs);
    const onAbort = () => { cancelled = true; killTree(); };
    signal?.addEventListener('abort', onAbort, { once: true });

    const settle = (code) => {
      if (settled) return;
      settled = true;
      killTree();release();
      clearTimeout(timer);
      signal?.removeEventListener('abort', onAbort);
      resolveRun({
        ok: !timedOut && !cancelled && code === 0,
        script: name,
        workspace: rootReal,
        exitCode: timedOut || cancelled ? null : code,
        timedOut,
        cancelled,
        ms: Date.now() - started,
        output: out + (truncated ? `\n[output truncated at ${MAX_OUTPUT_CHARS} characters]` : ''),
        // Always $0: this runs locally and calls no provider.
        usd: 0,
      });
    };
    child.on('close', settle);
    child.on('error', (err) => {
      if (settled) return;
      settled = true;
      killTree();release();
      clearTimeout(timer);
      signal?.removeEventListener('abort', onAbort);
      resolveRun({ ok: false, error: err?.message ?? 'Could not start npm.', usd: 0 });
    });
  });
}
