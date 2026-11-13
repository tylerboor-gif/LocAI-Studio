// v6.8.7.2 insights-a (D11): the four new cloud models' request shapes, contracts and prices on this Mac — Claude Fable
// 5.2, GPT-6.1 Terra (272,000 / 272,001 input tokens), Gemini 4 Carbon (2026-11-30 / 2026-12-01) and Hydrogen. Scripted
// providers only: no network call, no key used.
import { runTestFiles } from './test-files.mjs';
export const FILES = ['tests/exact-models/v687-fable52-terra-contracts.ts', 'tests/provider-wire/v687-fable52-terra.ts', 'tests/provider-wire/v6872-gemini-carbon-hydrogen.ts'];
export const run = (ctx, opts) => runTestFiles(ctx, FILES, opts);
