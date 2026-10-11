import { runBundledTest } from './run-bundled-test.mjs';
const category = process.argv[2] || 'all';
process.exit(await runBundledTest('tests/v666-corrective.ts', `v666-corrective-${category}`, [category]));
