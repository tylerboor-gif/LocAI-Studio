// v6.8.7.2 D10 — exact token counts on the Apple route. The packer asks LocAI Senses once for every text it will count
// and packs with those counts (manifest `exact`); anything it could not count keeps the labelled estimate. The real
// `countTokens` op is exercised against the fixture broker in tests that start the twin; here the call is injected.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { packContextExact, appleExactCounts, textsToCount, countDeadlineMs, COUNT_DEADLINE_MS } from '../../src/utils/tai/context/appleCounts';
import { packPassages, MAX_PASSAGES, type WebPassage } from '../../src/utils/tai/browser/webLookup';
import { setNativeTransportForTests } from '../../src/utils/tai/nativeClient';
import { webCountDeadlineMs } from '../../scripts/probe/probes/pickup-web-count.mjs';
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

// v6.8.7.3 Gate 0: the web answer counted 8 texts with a fixed 1 s wait; LocAI Senses counts about 0.2 s a text on Ty's
// Mac, so the web pack fell back to the estimate. The web path now waits in proportion to its texts.
await provesAsync({ ...C, id: 'v6873.g0.web_answer_counts_exact' }, async () => {
  const seen: Array<{ texts: number; deadlineMs: number }> = [];
  // A stand-in LocAI Senses that counts at Ty's measured ~220 ms a text: it answers only when the wait allows that.
  setNativeTransportForTests((async (_url: string, init: RequestInit) => {
    const b = JSON.parse(String(init.body)) as { op: string; args: { texts: string[] }; deadlineMs: number };
    assert.equal(b.op, 'countTokens');
    seen.push({ texts: b.args.texts.length, deadlineMs: b.deadlineMs });
    const frame = b.deadlineMs >= 220 * b.args.texts.length ? { t: 'result', result: { counts: b.args.texts.map(t => Math.ceil(t.length / 4)), basis: 'native' }, receipt: {} } : { t: 'error', code: 'deadline', message: 'Deadline passed.' };
    return new Response(`${JSON.stringify(frame)}\n`, { status: 200 });
  }) as typeof fetch);
  try {
    const doc = { docId: 'd1', url: 'https://example.test/a', title: 'A page', fetchedAt: Date.now(), textSha256: 'x', truncated: false };
    const passages: WebPassage[] = Array.from({ length: MAX_PASSAGES }, (_, i) => ({ label: `W${i + 1}`, doc, text: `Passage ${i + 1}. ${'Some page text about the news today. '.repeat(30)}`, start: 0, end: 10, score: 1 }));
    const { kept, manifest } = await packPassages('What is in the news today?', passages);
    assert.equal(manifest.counting, 'exact', 'the web answer\'s pack is exact (contextCountingExact true)');
    assert.equal(seen.length, 1); assert.equal(seen[0].texts, 8, 'instruction, question and six passages in one call');
    assert.equal(seen[0].deadlineMs, countDeadlineMs(8)); assert.ok(kept.length > 0);
    // The same eight texts with the old fixed wait fall back to the estimate: the cause, shown.
    const old = await packContextExact({ route: 'apple', instructions: 'i', message: 'q', passages: passages.map((p, i) => ({ id: p.label, rank: i, text: p.text })) });
    assert.equal(old.manifest.counting, 'estimate'); assert.equal(seen[1].deadlineMs, COUNT_DEADLINE_MS);
  } finally { setNativeTransportForTests(null); }
  assert.equal(countDeadlineMs(8), 2800); assert.equal(countDeadlineMs(64), 3000, 'never more than 3 s'); assert.equal(countDeadlineMs(0), 700);
  assert.equal(webCountDeadlineMs(8), countDeadlineMs(8), 'the probe sizes its wait the same way as the app');
});

finishEvidenceSuite('v6.8.7.2 D10 — exact token counts on the Apple route');
