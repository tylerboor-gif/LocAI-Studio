// v6.8.8.8 session 3 (Gate R, R3), rewritten in session 7 (Gate A) and 7B (Gate F, then Gate L): stage replay-1, the
// on-device command read as it runs live (form `simple`), on the first set and, apart, on the held set nobody tunes on
// (replay-commands-lib.mjs, which holds the measure). This step is the first set; replay-commands-held is the held set;
// replay-commands-verdict, last, says the live form's clean kinds on both sets. On this Mac only; no private-cloud call;
// made-up sentences.
import { runForm } from './replay-commands-lib.mjs';
export { appCode, readingRight, pairRight, rowRight, labelOnly, actedWrong, formMetrics, passingKinds, passingBoth, cleanRight, chooseForm, toolsAsk, readerMs, kindsOfMask, prefixOf, stepOf, measureSet, TOOLS_MAX_TOKENS, FIRST_MS_UNDER, SAMPLE_KINDS, FORMS, SETS, MASK_BITS, maskOf, idsOfMask, traceFileOf, keepTrace, sampleSizes, installedApp, RUN_SHARE } from './replay-commands-lib.mjs';
export const run = runForm('simple', 'first');
