// v6.8.8.9 s2 (0.2, A5): stage replay-1, part of `replay`: the newest run's prompt reading (first turns and later turns
// apart) and the stored runs re-judged with this build's judge (replay.mjs runRejudge). Numbers only; no call.
import { runRejudge } from './replay.mjs';
export const run = runRejudge;
