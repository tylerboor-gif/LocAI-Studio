import { runBundledTest } from './run-bundled-test.mjs';
/* v6.6.4.2 — the New Job regression runs in its own process: it needs the
   linkedom DOM harness (tests/v64-setup.ts), and the engine contracts need a
   bare Node global. One suite, two honest environments. */
const newJob = await runBundledTest('tests/v6642-newjob.tsx', 'v6642-newjob');
const contracts = await runBundledTest('tests/v6642-contracts.ts', 'v6642');
process.exit(newJob || contracts);
