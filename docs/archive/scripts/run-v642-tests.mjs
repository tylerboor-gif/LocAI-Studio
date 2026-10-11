// v6.4.2 targeted $0 contracts. Bundled so production modules can be imported
// exactly as the app imports them (extensionless), with no /tmp toolchain.
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { runBundledTest } from './run-bundled-test.mjs';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
process.exit(await runBundledTest(resolve(root, 'tests/v642-contracts.ts'), 'v642'));
