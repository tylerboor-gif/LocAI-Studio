import { runBundledTest } from './run-bundled-test.mjs';
process.exit(await runBundledTest('tests/v660-contracts.ts', 'v660'));
