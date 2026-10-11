// Preserved v6.4 Projects contracts plus the v6.4.1 touched-path contracts.
// Every dependency is declared by this project; no preinstalled /tmp QA tree.
import { spawnSync } from 'node:child_process';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { runBundledTest } from './run-bundled-test.mjs';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const preserved = await runBundledTest(resolve(root, 'tests/v64-contracts.tsx'), 'v64');
if (preserved !== 0) process.exit(preserved);

const touched = spawnSync(process.execPath, ['--experimental-strip-types', resolve(root, 'tests/v641-contracts.ts')], {
  cwd: root, stdio: 'inherit', env: { ...process.env, NO_COLOR: '1' },
});
process.exit(touched.status ?? 1);
