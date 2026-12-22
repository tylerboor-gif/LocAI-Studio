// Project-local TS/TSX test runner. The output directory is disposable; every
// compiler and runtime dependency comes from this project's devDependencies.
//
// v6.8.3.2 Gate A — instrumented: compile/run/total time, exit signal, timeout,
// child CPU/RSS, esbuild metafile dependency analysis and an optional compiled
// bundle cache keyed by the transitive input fingerprint (never by filename).
// Every test still runs in its own fresh Node process from a fresh temp dir.
import { build, version as esbuildVersion } from 'esbuild';
import { copyFileSync, existsSync, mkdirSync, readFileSync } from 'node:fs';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { basename, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import { analyzeMetafile, cacheRoot, compileKey, environmentKey } from './test-impact.mjs';

/* The measurement hook lives next to this module; absent (e.g. a bundled copy), tests simply run unmeasured. */
const RUSAGE_HOOK = (() => { try { const p = fileURLToPath(new URL('./test-rusage-hook.mjs', import.meta.url)); return existsSync(p) ? p : null; } catch { return null; } })();
const EXTERNAL_ML = ['app-root.tsx', 'source-iterative-authority.tsx', 'workspace-recovery.tsx', 'account-balances.tsx'];
/* The full contained-profile fixture stages and builds the complete 6.8.3.2
   source tree. One qualification run hit Node's default ~2 GiB old-space
   ceiling despite an 8 GiB cgroup and a later isolated pass below 0.5 GiB RSS.
   Give only this resource-heavy integration fixture bounded extra headroom;
   the 3 GiB cap remains below the container limit and does not affect prod. */
const TEST_HEAP_LIMIT_MB = new Map([['tests/hub-execution/v6821-contained-profile.ts', 3072]]);
const runtimeHeapLimitMb = entry => TEST_HEAP_LIMIT_MB.get(String(entry).replace(/\\/g, '/')) ?? null;

function buildOptions(entry, output, { metafile = true } = {}) {
  return {
    entryPoints: [resolve(entry)], outfile: output, bundle: true,
    platform: 'node', format: 'esm', jsx: 'automatic', metafile,
    ...(EXTERNAL_ML.includes(basename(entry)) ? { external: ['@huggingface/transformers', 'onnxruntime-node'] } : {}),
    loader: { '.css': 'empty', '.woff': 'empty', '.woff2': 'empty', '.ttf': 'empty' },
    plugins: [{
      name: 'vite-url-assets',
      setup(ctx) {
        if (basename(entry) === 'app-root.tsx') ctx.onLoad({ filter: /\/src\/App\.tsx$/ }, args => ({
          contents: readFileSync(args.path, 'utf8').replace("import.meta.glob('../docs/qualification/runs/*.json', { eager: true })", '{}'), loader: 'tsx',
        }));
        /* Production Vite turns `?url` imports into emitted asset URLs. The
           Node contract runner never loads those browser assets, but it must
           compile modules that declare them. Keep that behavior explicit
           instead of dropping the production-safe PDF worker import. */
        ctx.onResolve({ filter: /\?url$/ }, args => ({ path: args.path, namespace: 'vite-url-asset' }));
        ctx.onLoad({ filter: /.*/, namespace: 'vite-url-asset' }, () => ({ contents: 'export default "about:blank";', loader: 'js' }));
      },
    }],
    define: { 'import.meta.env': '{}' }, logLevel: 'warning',
    // v6.6.3 — lets bundled CommonJS dependencies (adm-zip, react-dom/server) require Node built-ins.
    banner: { js: "import { createRequire as __locaiCreateRequire } from 'node:module'; const require = __locaiCreateRequire(import.meta.url);" },
  };
}
/** Everything about the compile that is not an input file. */
export const optionsKeyFor = (entry) => `v1|ext=${EXTERNAL_ML.includes(basename(entry)) ? 'ml' : '-'}|approot=${basename(entry) === 'app-root.tsx'}|heap=${runtimeHeapLimitMb(entry) ?? 'default'}`;

/**
 * Detailed run. Options: `{ compileCache, previous, timeoutMs, capture }`.
 *   compileCache — reuse a compiled bundle whose input fingerprint is identical
 *   previous     — the index record (inputs) used to look the bundle up
 *   capture      — pipe child output and return it (for on-disk logs) instead of inheriting
 *   analyzeOnly  — compile + record the dependency graph; never spawn the test
 *   analyze      — false skips the dependency graph and the compile key (the quick lane plans from its own import graph and
 *                  keeps no bundles, and the two are about a quarter of a small test's compile time; v6.8.8.11)
 */
export async function runBundledTestDetailed(entry, label, args = [], opts = {}) {
  const t0 = Date.now();
  const work = await mkdtemp(join(tmpdir(), `locai-${label}-`));
  const output = join(work, `${basename(entry).replace(/\.[^.]+$/, '')}.mjs`);
  const env = environmentKey(process.env, esbuildVersion);
  const optionsKey = optionsKeyFor(entry);
  const heapLimitMb = runtimeHeapLimitMb(entry);
  const analyze = opts.analyze !== false || !!opts.compileCache || !!opts.analyzeOnly;   // the cache and the graph both need it
  const result = { entry, heapLimitMb, compileMs: 0, runMs: 0, totalMs: 0, compileCache: 'off', exitCode: null, signal: null, timedOut: false, analysis: null, compile: null, rusage: null, stdout: '', stderr: '', buildError: null };
  try {
    let built = false;
    if (opts.compileCache && opts.previous?.inputs?.length) {
      const key = compileKey(opts.previous.inputs, entry, optionsKey, env);
      const cached = join(cacheRoot(), 'bundles', `${key}.mjs`);
      if (existsSync(cached)) {
        copyFileSync(cached, output);
        result.compileCache = 'hit'; result.compile = key;
        result.analysis = { inputs: opts.previous.inputs, scope: opts.previous.scope, scopeReasons: opts.previous.scopeReasons, literalTokens: opts.previous.literalTokens, declaredDeps: opts.previous.declaredDeps ?? [], repoWalk: opts.previous.repoWalk };
        built = true;
      }
    }
    if (!built) {
      const c0 = Date.now();
      try {
        const r = await build(buildOptions(entry, output, { metafile: analyze }));
        if (analyze) {
          result.analysis = analyzeMetafile(r.metafile);
          result.compile = compileKey(result.analysis.inputs, entry, optionsKey, env);
        }
        if (opts.compileCache) {
          mkdirSync(join(cacheRoot(), 'bundles'), { recursive: true });
          copyFileSync(output, join(cacheRoot(), 'bundles', `${result.compile}.mjs`));
          result.compileCache = 'miss';
        }
      } catch (e) {
        result.buildError = String(e?.message ?? e).slice(0, 4000);
        result.compileMs = Date.now() - c0; result.totalMs = Date.now() - t0;
        return result;
      }
      result.compileMs = Date.now() - c0;
    }
    if (opts.analyzeOnly) { result.totalMs = Date.now() - t0; return result; }
    const rusageFile = join(work, 'rusage.json');
    const r0 = Date.now();
    const run = spawnSync(process.execPath, [...(heapLimitMb ? [`--max-old-space-size=${heapLimitMb}`] : []), ...(RUSAGE_HOOK ? ['--import', RUSAGE_HOOK] : []), output, ...args], {
      cwd: resolve('.'), stdio: opts.capture ? 'pipe' : 'inherit', encoding: 'utf8', maxBuffer: 256 * 1024 * 1024,
      env: { ...process.env, NO_COLOR: '1', LOCAI_TEST_RUSAGE_FILE: rusageFile },
      ...(opts.timeoutMs ? { timeout: opts.timeoutMs, killSignal: 'SIGKILL' } : {}),
    });
    result.runMs = Date.now() - r0;
    result.exitCode = run.status;
    result.signal = run.signal ?? null;
    result.timedOut = run.error?.code === 'ETIMEDOUT';
    if (opts.capture) { result.stdout = run.stdout ?? ''; result.stderr = run.stderr ?? ''; }
    try { result.rusage = JSON.parse(readFileSync(rusageFile, 'utf8')); } catch { result.rusage = null; }
    /* v6.8.3.1 — a test killed by a signal (OOM, crash) is reported as such, never as a silent generic failure. */
    if (run.status === null) {
      const msg = `[bench] ${entry} was terminated by signal ${run.signal ?? 'unknown'}${result.timedOut ? ` (timeout ${opts.timeoutMs} ms)` : ''} (no assertion reported)`;
      if (opts.capture) result.stderr += `\n${msg}\n`; else console.error(msg);
    }
    result.totalMs = Date.now() - t0;
    return result;
  } finally {
    await rm(work, { recursive: true, force: true });
  }
}

/** The original contract (exit code only) — kept for every existing caller. */
export async function runBundledTest(entry, label, args = []) {
  const r = await runBundledTestDetailed(entry, label, args);
  if (r.buildError) throw new Error(r.buildError);
  return r.exitCode ?? 1;
}
