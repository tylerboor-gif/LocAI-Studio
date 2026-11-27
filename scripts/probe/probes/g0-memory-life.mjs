// v6.8.8.3 Gate 0 (G0.3), stage g0: memory-life (g0-lib.mjs; counts only, a dry read).
import { runPart } from './g0-lib.mjs';
export const run = (ctx) => runPart('memory-life', ctx);
