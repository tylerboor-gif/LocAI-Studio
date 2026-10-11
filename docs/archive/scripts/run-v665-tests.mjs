import { runBundledTest } from './run-bundled-test.mjs';
const caps = await runBundledTest('tests/v665-capabilities.ts', 'v665-caps');
const interact = await runBundledTest('tests/v665-interact.ts', 'v665-interact');
const cp3 = await runBundledTest('tests/v665-cp3.ts', 'v665-cp3');
process.exit(caps || interact || cp3);
