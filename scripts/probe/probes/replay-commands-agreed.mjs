// v6.8.8.8 session 6 (Gate G, G3): stage replay-1, the on-device command read's candidate `agreed` (replay-commands-lib.mjs;
// a part of replay-commands, so `--only replay-commands` runs it, after gated). Two yes-or-no questions framed from either
// side, asked at the same moment on their own prewarmed sessions; only when they agree he asks her to act now, the tools
// session in Apple's required mode. It names, for every candidate of the run, the kinds that pass the bar (G7). On this Mac
// only; no private-cloud call.
import { runCandidate } from './replay-commands-lib.mjs';
export const run = runCandidate('agreed');
