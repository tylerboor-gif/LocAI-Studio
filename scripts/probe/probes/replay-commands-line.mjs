// v6.8.8.9 session 8 (0.4): stage replay-1, a part of replay-commands (so `--only replay-commands` runs it): the on-device
// read's yes or no on both sets, asked as it is live and once more with a made-up line of what LocAI last did on this Mac
// (router/commandRead.ts LAST_DID_SAMPLE), counted only. The line goes live only when no sentence that must not act is
// answered yes with it and no without (`LineNewYesStay` 0 on both sets). On this Mac only; no private-cloud call.
import { runLine } from './replay-commands-lib.mjs';
export const run = runLine;
