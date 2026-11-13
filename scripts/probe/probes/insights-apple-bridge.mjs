// v6.8.7.2 insights-a: the carried apple-bridge test (v683.b.apple_end_to_end) on its own, on this Mac, using its fixture
// helper. A timeout reports the last session state and events the test printed (its wait line).
import { runTestFiles } from './test-files.mjs';
export const FILES = ['tests/live-session/apple-bridge.ts'];
export const run = (ctx, opts) => runTestFiles(ctx, FILES, opts);
