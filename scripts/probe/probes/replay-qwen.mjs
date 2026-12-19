// v6.8.8.7 session 1, Gate T (T2); v6.8.8.9 s1 Gate D (D1): stage replay-1, Qwen with her tools (replay-readers-lib.mjs runQwen). Numbers and codes only.
// v6.8.8.9 s10 (Z8): each sentence is asked with the live turn's own request (turn/liveRequest.ts; replay-readers-lib.mjs qwenLiveRead).
import { runQwen } from './replay-readers-lib.mjs';
export const run = runQwen;
