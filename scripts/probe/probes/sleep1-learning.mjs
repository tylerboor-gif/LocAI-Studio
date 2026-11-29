// v6.8.8.3 Gate 0 (G0.1), stage sleep-1: the dry run's learning (sleep1-dry-run.mjs, the shared library; counts only, changes nothing).
import { runPart } from './sleep1-dry-run.mjs';
export const run = (ctx) => runPart('learning', ctx);
