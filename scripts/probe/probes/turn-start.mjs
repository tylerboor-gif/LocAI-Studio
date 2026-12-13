// v6.8.8.8 s8 (Gate V4, V1, V5) probe step, stage `turn-1`, a part of `turn` (turn-lib.mjs turnStartStep): the start of the
// run's first conversation (ask to first audio and to "listening", each stage, restarts, macOS's configuration changes),
// the expected words given to the recognizer per source, and the voice-log counts the `turn` row loses past its 64th
// number. Numbers, booleans and codes only.
import { turnStartStep } from './turn-lib.mjs';
export const run = turnStartStep;
