// ── scripts/tai-home/bundle.mjs (v6.8.8.13 session 3, Gate A2) — TIA's mind as one file Node can run ──
//
// Her mind is TypeScript the page's bundler reads (src/utils/tai/home/homeMind.ts and what it imports: about 450 files, none of them a
// screen). TIA Home is plain Node, so the same sources are packed into one file with esbuild (Vite's own packer, already installed). It
// takes under a second, so it is made fresh at each start, from the sources on disk: there is no older copy to run by mistake.
import { mkdirSync, readdirSync, rmSync, statSync } from 'node:fs';
import { join } from 'node:path';

export const HOME_ENTRY = 'src/utils/tai/home/homeMind.ts';
export const homeDirFor = (selfRoot) => join(selfRoot, '.locai', 'tai', 'home');

/** Packs her mind and returns { file, ms, inputs } (`inputs`: the source files in it, for the tests). */
export async function bundleHome({ selfRoot, outDir = homeDirFor(selfRoot), entry = HOME_ENTRY }) {
  const { build, stop } = await import('esbuild');
  const started = Date.now();
  mkdirSync(outDir, { recursive: true, mode: 0o700 });
  // Files of earlier starts: only this module's own names, and only once nothing can still be reading them.
  for (const f of readdirSync(outDir)) { if (/^mind-\d+-\d+\.mjs$/.test(f)) { try { if (started - statSync(join(outDir, f)).mtimeMs > 60_000) rmSync(join(outDir, f)); } catch { /* another start took it */ } } }
  const file = join(outDir, `mind-${process.pid}-${started}.mjs`);
  const out = await build({
    absWorkingDir: selfRoot, entryPoints: [entry], outfile: file, bundle: true, platform: 'node', format: 'esm', target: 'node22', jsx: 'automatic', metafile: true, logLevel: 'silent',
    loader: { '.svg': 'text', '.png': 'empty', '.css': 'empty', '.wasm': 'empty', '.woff': 'empty', '.woff2': 'empty', '.ttf': 'empty' },
    define: { 'import.meta.env': '{}' },
    // Vite's `?url` and `?worker` imports name files for a page; nothing here loads one.
    plugins: [{ name: 'page-assets', setup(b) { b.onResolve({ filter: /\?(url|raw|worker)$/ }, (a) => ({ path: a.path, namespace: 'page-asset' })); b.onLoad({ filter: /.*/, namespace: 'page-asset' }, () => ({ contents: 'export default "";', loader: 'js' })); } }],
    banner: { js: "import { createRequire as __locaiRequire } from 'node:module'; const require = __locaiRequire(import.meta.url);" },
  });
  void stop?.();   // its helper process is not kept: she is packed once
  return { file, ms: Date.now() - started, inputs: Object.keys(out.metafile.inputs) };
}
