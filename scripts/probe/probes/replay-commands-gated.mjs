// v6.8.8.8 session 5 (Gate F, F7): stage replay-1, the on-device command read's candidate `gated` (replay-commands-lib.mjs;
// a part of replay-commands, so `--only replay-commands` runs it, last, and names the winner). The yes or no first, then
// on yes the tools session in Apple's required tool-calling mode. On this Mac only; no private-cloud call.
import { runCandidate } from './replay-commands-lib.mjs';
export const run = runCandidate('gated');
