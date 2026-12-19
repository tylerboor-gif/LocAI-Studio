// v6.8.8.9 s9 (0.11): stage close-9, part C, what she says through the live turn's builder (close9-lib.mjs runSays). Numbers and codes only.
// s10 (Z4): one step per setting (its own receipt row); this one is Gemma at 0.3 / 0.95 / no top-k. Its parts: close9-says-g06, -q03, -q06.
import { runSays } from './close9-lib.mjs';
export const run = (ctx) => runSays(ctx, 'g03');
