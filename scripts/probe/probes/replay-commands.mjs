// v6.8.8.8 session 3 (Gate R, R3), rewritten in session 7 (Gate A, A3; Gate V, V2): stage replay-1, the on-device command
// read, as the four forms the app can run (simple, simpleRequired, strict, strictRequired), on the first set and, apart, on
// the held set nobody tunes on (replay-commands-lib.mjs, which holds the measure). This step is simple on the first set; it
// runs the first set's measurement, which its parts -simple-required, -strict and -strict-required read. The held set's
// steps are -held and its three parts; -slips, last, holds A4's arms and names the form by the rule set before the run.
// On this Mac only; no private-cloud call; made-up sentences.
import { runForm } from './replay-commands-lib.mjs';
export { appCode, readingRight, pairRight, rowRight, labelOnly, pairPartial, actedWrong, formMetrics, passingKinds, passingBoth, chooseForm, toolsAsk, toolsAtD896, kindsOfMask, prefixOf, measureSet, TOOLS_MAX_TOKENS, FIRST_MS_UNDER, SAMPLE_KINDS, FORMS, SETS, MASK_BITS, maskOf, idsOfMask, traceFileOf, keepTrace, sampleSizes, installedApp, RUN_SHARE } from './replay-commands-lib.mjs';
export const run = runForm('simple', 'first');
