import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { runBundledTest } from './run-bundled-test.mjs';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
process.exit(await runBundledTest(resolve(root, 'tests/v6441-contracts.ts'), 'v6441'));
