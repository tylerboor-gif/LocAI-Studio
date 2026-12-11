// v6.8.8.8 session 4 (Gate R, R2): stage replay-1, the on-device command read's candidate `fewer` (replay-commands-lib.mjs;
// a part of replay-commands, so `--only replay-commands` runs it). On this Mac only; no private-cloud call.
import { runCandidate } from './replay-commands-lib.mjs';
export const run = runCandidate('fewer');
