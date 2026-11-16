// v6.8.7.4 onit-a — Gate 2: the speed check's Qwen turns read from the prefix cache (first turn warm from the prime; later turns' cached share and reading time against 1.5 s; the checkpoint settings that ran). Numbers and codes only (onit-a-qwen-lib.mjs).
import { qwenCacheStep } from './onit-a-qwen-lib.mjs';
export const run = qwenCacheStep;
