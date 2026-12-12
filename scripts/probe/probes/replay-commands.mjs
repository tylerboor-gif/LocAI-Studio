// v6.8.8.8 session 3 (Gate R, R3), session 4 (Gate R): stage replay-1, the on-device command read. This step is the
// baseline candidate `plain` (the two questions as session 3 built them); its parts replay-commands-fewer, -tools and
// -gated (session 5) read the same 97 sentences with the other three candidates, and -collapse (session 6, D2) measures the
// first question's arrangements (replay-commands-lib.mjs, which holds the measure).
// On this Mac only; no private-cloud call; made-up sentences.
import { runCandidate } from './replay-commands-lib.mjs';
export { appCode, readingRight, pairRight, rowRight, kindRight, commandPrefix, commandMetrics, commandWinner, toolsAsk, meetsBar, cleanKinds, TOOLS_MAX_TOKENS, WRONG_PER_ACTED, FIRST_MS_UNDER, ACTED_SHARE, SAMPLE_KINDS, NAMES_OF, MASK_BITS, maskOf, idsOfMask, cameOf, traceFileOf, keepTrace, sampleSizes, RUN_SHARE } from './replay-commands-lib.mjs';
export const run = runCandidate('plain');
