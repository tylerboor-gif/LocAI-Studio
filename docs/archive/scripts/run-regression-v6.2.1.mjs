import { runBundledTest } from './run-bundled-test.mjs';

process.exit(await runBundledTest('tests/regression-v6.2.1.tsx', 'regression-v621'));
