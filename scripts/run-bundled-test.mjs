// Project-local TS/TSX test runner. The output directory is disposable; every
// compiler and runtime dependency comes from this project's devDependencies.
import { build } from 'esbuild';
import { readFileSync } from 'node:fs';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { basename, join, resolve } from 'node:path';
import { spawnSync } from 'node:child_process';

export async function runBundledTest(entry, label, args = []) {
  const work = await mkdtemp(join(tmpdir(), `locai-${label}-`));
  const output = join(work, `${basename(entry).replace(/\.[^.]+$/, '')}.mjs`);
  try {
    await build({
      entryPoints: [resolve(entry)], outfile: output, bundle: true,
      platform: 'node', format: 'esm', jsx: 'automatic',
      ...(['app-root.tsx','source-iterative-authority.tsx','workspace-recovery.tsx','account-balances.tsx'].includes(basename(entry)) ? { external: ['@huggingface/transformers', 'onnxruntime-node'] } : {}),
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
    });
    const run = spawnSync(process.execPath, [output, ...args], {
      cwd: resolve('.'), stdio: 'inherit', env: { ...process.env, NO_COLOR: '1' },
    });
    /* v6.8.3.1 — a test killed by a signal (OOM, crash) is reported as such, never as a silent generic failure. */
    if (run.status === null) console.error(`[bench] ${entry} was terminated by signal ${run.signal ?? 'unknown'} (no assertion reported)`);
    return run.status ?? 1;
  } finally {
    await rm(work, { recursive: true, force: true });
  }
}
