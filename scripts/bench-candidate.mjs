/**
 * scripts/bench-candidate.mjs (v6.8.7.5 Gate 10 item 6, F11/C3) — the Bench tests the candidate.
 *
 * Before: `bench-run.mjs` identified `--candidate` (hashed it into the run) but ran every lane in `process.cwd()`, the
 * live folder. A broken candidate qualified as long as the live tree was healthy.
 * Now: the lanes run in the candidate's own folder.
 *   - a folder is used as given;
 *   - an archive (.zip) is unpacked once under `<live>/.locai/bench-candidates/<sha12>/` and run there;
 *   - with no `--candidate`, the candidate IS the live folder (unchanged behaviour).
 * A candidate folder without `node_modules` gets a link to the live tree's, so the same installed tools run its code.
 * The link is a dependency, not candidate source: the tree fingerprint already leaves `node_modules` out.
 */
import { existsSync, mkdirSync, readFileSync, statSync, symlinkSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { join, resolve } from 'node:path';

/** Resolve where the lanes run for `candidate`. Returns the folder and how it was obtained. */
export async function candidateFolder(candidate, { liveRoot = process.cwd() } = {}) {
  const live = resolve(liveRoot);
  const given = resolve(candidate || live);
  if (!existsSync(given)) throw new Error(`candidate not found: ${candidate}`);
  let folder = given, kind = given === live ? 'live' : 'folder';
  if (!statSync(given).isDirectory()) {
    if (!/\.zip$/i.test(given)) throw new Error(`candidate must be a folder or a .zip archive: ${candidate}`);
    const sha = createHash('sha256').update(readFileSync(given)).digest('hex');
    folder = join(live, '.locai', 'bench-candidates', sha.slice(0, 12));
    if (!existsSync(join(folder, '.unpacked'))) {
      const AdmZip = (await import('adm-zip')).default;
      mkdirSync(folder, { recursive: true });
      new AdmZip(given).extractAllTo(folder, true);
      writeFileSync(join(folder, '.unpacked'), `${sha}\n`);
    }
    kind = 'archive';
  }
  let linkedDependencies = false;
  if (folder !== live && !existsSync(join(folder, 'node_modules')) && existsSync(join(live, 'node_modules'))) {
    symlinkSync(join(live, 'node_modules'), join(folder, 'node_modules'), 'dir');
    linkedDependencies = true;
  }
  return { folder, kind, linkedDependencies };
}

/** The bench module, esbuild-bundled exactly as the test runner does, so the CLI and the app share one implementation. */
export async function loadBench() {
  const esbuild = await import('esbuild');
  const result = await esbuild.build({
    entryPoints: [new URL('./bench-entry.mjs', import.meta.url).pathname],
    bundle: true, format: 'esm', platform: 'node', write: false,
    external: ['node:*'],
  });
  const code = result.outputFiles[0].text;
  return import(`data:text/javascript;base64,${Buffer.from(code).toString('base64')}`);
}
