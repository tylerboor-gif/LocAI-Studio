// v6.8.7.2 D10 — exact token counts on the Apple route. The packer asks LocAI Senses once for every text it will count
// and packs with those counts (manifest `exact`); anything it could not count keeps the labelled estimate. The real
// `countTokens` op is exercised against the fixture broker in tests that start the twin; here the call is injected.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { packContextExact, appleExactCounts, textsToCount } from '../../src/utils/tai/context/appleCounts';
import { countTokens } from '../../src/utils/tai/context/budget';
import { provesAsync, finishEvidenceSuite } from '../support/evidence';

const C = { claim: 'v6872.d10_exact_counts', evidence: 'production-behavior' as const, sourceRef: 'context/appleCounts.ts packContextExact / appleExactCounts' };
type Call = { app: string; module: string; op: string; args: Record<string, unknown> };
const fake = (answer: (texts: string[]) => unknown, calls: Call[] = []) => (async (app: string, module: string, op: string, args: Record<string, unknown> = {}) => {
  calls.push({ app, module, op, args });
  const r = answer(args.texts as string[]);
  if (r instanceof Error) throw r;
  return { result: r, receipt: {} };
}) as never;

await provesAsync({ ...C, id: 'v6872.d10.apple_pack_is_exact_with_native_counts' }, async () => {
  const calls: Call[] = [];
  const input = { route: 'apple' as const, instructions: 'Be brief.', message: 'What is new?', passages: [{ id: 'W1', text: 'alpha beta gamma', rank: 0 }] };
  const packed = await packContextExact(input, fake(texts => ({ counts: texts.map(t => t.length) }), calls));
  assert.equal(calls.length, 1, 'one call for every text'); assert.equal(calls[0].op, 'countTokens'); assert.equal(calls[0].module, 'appleModel');
  assert.ok(!(calls[0].args.texts as string[]).includes(''), 'empty texts are never sent');
  assert.equal(packed.manifest.counting, 'exact');
  assert.equal(packed.manifest.slices.message.tokens, 'What is new?'.length, 'the native count is used, not characters ÷ 3');
  assert.equal(countTokens('x'.repeat(9), 'apple').exact, false, 'the counter is removed after the pack');
});

await provesAsync({ ...C, id: 'v6872.d10.no_native_count_stays_an_estimate' }, async () => {
  const input = { route: 'apple' as const, instructions: 'i', message: 'm' };
  for (const answer of [() => new Error('unsupported'), () => ({ counts: [1] }), () => ({ counts: ['x', 'y'] }), () => ({})]) {
    assert.equal((await packContextExact(input, fake(answer))).manifest.counting, 'estimate', 'an unsupported SDK, a short list or bad numbers fall back to the estimate');
  }
  const calls: Call[] = [];
  assert.equal((await packContextExact({ ...input, route: 'qwen' }, fake(() => ({ counts: [] }), calls))).manifest.route, 'qwen');
  assert.equal(calls.length, 0, 'Qwen keeps its own counting; LocAI Senses is not asked');
  assert.equal(await appleExactCounts(['x'.repeat(200_001)], fake(() => ({ counts: [1] }))), null, 'too much text is not sent');
  assert.deepEqual(textsToCount({ route: 'apple', instructions: 'a', message: 'a', task: '' }), ['a', ''], 'de-duplicated, empty task kept for the packer');
});

finishEvidenceSuite('v6.8.7.2 D10 — exact token counts on the Apple route');
