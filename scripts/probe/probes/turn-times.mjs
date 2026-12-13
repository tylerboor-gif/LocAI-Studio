// v6.8.8.8 s8 (Gate V3, V4) probe step, stage `turn-1`, a part of `turn` (turn-lib.mjs turnTimesStep): where each sentence's
// time went (his last word to the close, the close to the first text or the read's command, that to the first piece cut for
// speech, that piece to her first sound), and for a sentence not found what the record nearest it holds. Numbers only.
import { turnTimesStep } from './turn-lib.mjs';
export const run = turnTimesStep;
