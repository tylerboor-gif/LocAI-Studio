// v6.8.7.4 onit-0: the speed check's thinking turns (run by the step before; see onit-turns.mjs). Numbers and codes only.
import { kindResult, loadScript } from './onit-lib.mjs';
export const run = (ctx) => kindResult(ctx, 'thinking', (ctx.script ?? loadScript(ctx.root)).filter((t) => t.kind === 'thinking').length);
