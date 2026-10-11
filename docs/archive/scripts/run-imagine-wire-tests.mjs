import { mkdtempSync } from 'node:fs';
import { rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { spawnSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';

const outDir = mkdtempSync(join(tmpdir(), 'locai-imagine-wire-'));
try {
  const compiler = resolve('node_modules/.bin/tsc');
  const built = spawnSync(compiler, [
    '--outDir', outDir, '--target', 'ES2020', '--module', 'NodeNext',
    '--moduleResolution', 'NodeNext', '--skipLibCheck',
    'src/utils/xaiImagine.ts', 'tests/imagine-wire.ts',
  ], { stdio: 'inherit' });
  if (built.status !== 0) process.exit(built.status ?? 1);
  await import(pathToFileURL(join(outDir, 'tests/imagine-wire.js')).href);
} finally {
  await rm(outDir, { recursive: true, force: true });
}
