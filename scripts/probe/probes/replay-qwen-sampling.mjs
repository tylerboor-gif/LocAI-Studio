// v6.8.8.9 s3 (0.3): stage replay-1, part of `replay-qwen`: `sampling-30`, the 30 replay sentences under W1 at temperature
// 0.6, 0.3, 0 and 0.6 again (replay-readers-lib.mjs runQwenSampling). A measure; no setting changes. Numbers only.
import { runQwenSampling } from './replay-readers-lib.mjs';
export const run = runQwenSampling;
