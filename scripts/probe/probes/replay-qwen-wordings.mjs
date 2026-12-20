// v6.8.8.9 s2 (B3, B4): stage replay-1, part of `replay-qwen`: `turns-30`, the 30 replay sentences under each wording of
// the local seat's tools, and the best wording by the fixed rule (replay-readers-lib.mjs runQwenWordings). Numbers only.
import { runQwenWordings } from './replay-readers-lib.mjs';
export const run = runQwenWordings;
