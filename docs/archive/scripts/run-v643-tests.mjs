// v6.4.3 targeted $0 contracts. Bundled so production modules import as the app does.
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { runBundledTest } from './run-bundled-test.mjs';
const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
process.exit(await runBundledTest(resolve(root, 'tests/v643-contracts.ts'), 'v643'));
