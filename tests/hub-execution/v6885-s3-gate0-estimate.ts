// v6.8.8.5 session 3, Gate 0.4: a tool-reading task re-sends its turn every round, and the provider reads the re-sent part from its
// prompt cache. The estimate priced all of it as fresh input: on Ty's Mac (12-03, job_mx7mlc44_6mv6) the writer tasks were estimated at
// $3.94 and $4.79 and cost $0.47 and $0.49 (80 to 97% cached). The re-sent part is now priced by the provider's cache rule
// (hubCost.cacheInputRates), with `freshChars` from taskInputChars saying how much is new. A model with no published cached rate gets
// no discount. $0: pure functions, no provider, no network.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { estimateTaskTyped, cacheInputRates, tokensOf } from '../../src/utils/hubCost';
import { taskInputChars } from '../../src/utils/hubJobLimits';
import { exactTextPrice } from '../../src/utils/exactPricing';
import { proves, finishEvidenceSuite } from '../support/evidence';

/** A tool-reading writer task as the Hub's estimate builds it: 31 calls, 8 a turn, 13.9k characters a result, a 7.5k-character prompt. */
const plan = taskInputChars({ promptChars: 7_500, calls: 31, perTurn: 8 });
const base = { promptChars: 1_500, fileChars: 0, rounds: 3, thinkFactor: 1, inputChars: plan.inputChars, requests: plan.requests, turns: plan.turns };
const usd = (e: ReturnType<typeof estimateTaskTyped>) => { assert.equal(e.kind, 'exact-estimate', JSON.stringify(e)); return (e as { estimatedUsd: number }).estimatedUsd; };

proves({ claim: undefined as never, id: 'v6885.s3.g0.fresh_chars_are_what_is_new_to_the_provider_each_turn', evidence: 'production-behavior', sourceRef: 'hubJobLimits.taskInputChars freshChars' }, () => {
  assert.ok(plan.turns >= 3 && plan.requests > 30, `a long job: ${JSON.stringify(plan)}`);
  assert.ok(plan.freshChars > 0 && plan.freshChars < plan.inputChars / 3, `most of the input is re-sent: fresh ${plan.freshChars} of ${plan.inputChars}`);
  /* one turn of c calls: the turn's last context, once (prompt + c results); the reply request carries c results */
  const one = taskInputChars({ promptChars: 1_000, calls: 4, perTurn: 8, resultChars: 100 });
  assert.equal(one.turns, 1); assert.equal(one.freshChars, 1_000 + 4 * 100, 'one turn: its last context, once');
  assert.equal(one.inputChars, [0, 1, 2, 3, 4].reduce((s, i) => s + 1_000 + i * 100, 0), 'and the whole input is every round re-sent');
});

proves({ claim: undefined as never, id: 'v6885.s3.g0.a_tool_reading_opus_task_is_priced_by_anthropics_cache_rules_not_as_all_fresh', evidence: 'production-behavior', sourceRef: 'hubCost.estimateTaskTyped freshInputChars → cacheInputRates (Anthropic: new input at cache-write, re-sent at cache-read)' }, () => {
  const model = 'claude-opus-5-5';
  const noCache = usd(estimateTaskTyped({ provider: 'anthropic', model, ...base }));
  const cached = usd(estimateTaskTyped({ provider: 'anthropic', model, ...base, freshInputChars: plan.freshChars }));
  /* The rule, written out from the published record (not from cacheInputRates): fresh at the write rate, the rest at the read rate, output at the output rate. */
  const p = exactTextPrice('anthropic', model)!;
  const write = p.cacheWrite ?? p.input * 1.25, read = p.cachedInput ?? p.input * 0.1;
  const inTok = tokensOf(plan.inputChars), freshTok = Math.min(inTok, tokensOf(plan.inputChars) - tokensOf(plan.inputChars - plan.freshChars));
  const outTok = Math.round(1500 * plan.turns + 400 * Math.max(0, plan.requests - plan.turns));
  const byRule = (freshTok * write + (inTok - freshTok) * read + outTok * p.output) / 1e6;
  assert.ok(noCache > 2 * cached, `the cached estimate is far below the all-fresh one: $${cached.toFixed(3)} against $${noCache.toFixed(3)}`);
  assert.ok(Math.abs(cached - byRule) / byRule < 0.03, `close to the Anthropic cache rule: $${cached.toFixed(4)} against $${byRule.toFixed(4)} by the rule (write $${write}, read $${read}, out $${p.output} per M)`);
  assert.ok(cached > outTok * p.output / 1e6, 'it still pays for the output and the fresh input');
  const e = estimateTaskTyped({ provider: 'anthropic', model, ...base, freshInputChars: plan.freshChars });
  assert.ok((e as { provenance: string[] }).provenance.some(x => /Anthropic prompt cache/.test(x)), 'the estimate says which cache rule it used');
});

proves({ claim: undefined as never, id: 'v6885.s3.g0.a_task_without_fresh_chars_or_a_model_without_a_cached_rate_gets_no_discount', evidence: 'production-behavior', sourceRef: 'hubCost.cacheInputRates "no published cached-input rate: no cache discount assumed"; estimateTaskTyped without freshInputChars' }, () => {
  /* gpt-audio-1.5 has a published text rate and no published cached-input rate. */
  const none = cacheInputRates('gpt', 'gpt-audio-1.5', 2.5);
  assert.deepEqual([none.fresh, none.cached], [2.5, 2.5]); assert.match(none.rule, /no published cached-input rate: no cache discount assumed/);
  const a = usd(estimateTaskTyped({ provider: 'gpt', model: 'gpt-audio-1.5', ...base })), b = usd(estimateTaskTyped({ provider: 'gpt', model: 'gpt-audio-1.5', ...base, freshInputChars: plan.freshChars }));
  assert.ok(Math.abs(a - b) < 1e-9, `no cached rate, no discount: $${b} equals $${a}`);
  /* a provider that publishes one is discounted, and the discount is its own rate (gpt-6.1-sol: $2 in, $0.10 cached) */
  const sol = { noCache: usd(estimateTaskTyped({ provider: 'gpt', model: 'gpt-6.1-sol', ...base })), cached: usd(estimateTaskTyped({ provider: 'gpt', model: 'gpt-6.1-sol', ...base, freshInputChars: plan.freshChars })) };
  assert.ok(sol.cached < sol.noCache * 0.6, `a published cached rate is used: $${sol.cached.toFixed(3)} against $${sol.noCache.toFixed(3)}`);
  /* a task whose fresh part is its whole input (one request, nothing re-sent) is not discounted either */
  const single = taskInputChars({ promptChars: 5_000, calls: 0, perTurn: 8 });
  assert.equal(single.freshChars, single.inputChars);
  const s1 = usd(estimateTaskTyped({ provider: 'anthropic', model: 'claude-opus-5-5', ...base, inputChars: single.inputChars, requests: single.requests, turns: single.turns }));
  const s2 = usd(estimateTaskTyped({ provider: 'anthropic', model: 'claude-opus-5-5', ...base, inputChars: single.inputChars, freshInputChars: single.freshChars, requests: single.requests, turns: single.turns }));
  assert.equal(s1, s2, 'nothing was re-sent, so nothing is read from the cache');
});

finishEvidenceSuite('v6885-s3-gate0-estimate');
