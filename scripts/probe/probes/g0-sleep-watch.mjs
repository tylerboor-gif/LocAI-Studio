// v6.8.8.3 Gate 0 (G0.3), stage g0: sleep-watch (g0-lib.mjs; counts only, a dry read).
import { runPart } from './g0-lib.mjs';
export const run = (ctx) => runPart('sleep-watch', ctx);
