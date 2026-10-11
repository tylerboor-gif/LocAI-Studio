import { runBundledTest } from './run-bundled-test.mjs';
process.exit(await runBundledTest('tests/v663-contracts.ts', 'v663'));
