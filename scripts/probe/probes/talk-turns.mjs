// v6.8.8.3 corrective G1 probe step, stage `talk-1` (talk-lib.mjs): the talk part's t3 and t4 facts (the talk part's
// own result holds the summary, t1 and t2; one result may carry at most 64 metrics). No question. Numbers and codes only.
import { talkTurnsStep } from './talk-lib.mjs';
export const run = talkTurnsStep;
