import { runBundledTest } from './run-bundled-test.mjs';
process.exit(await runBundledTest('tests/v6661-bench-loop.ts', 'v6661-loop'));
