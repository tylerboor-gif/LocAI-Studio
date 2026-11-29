// v6.8.8.3 Gate E1, stage memory-1: retired memories by the reason kept on the row from this build on, and what is live
// now by tier and kind (g0-lib.mjs; counts only, a dry read).
import { runPart } from './g0-lib.mjs';
export const run = (ctx) => runPart('retired', ctx);
