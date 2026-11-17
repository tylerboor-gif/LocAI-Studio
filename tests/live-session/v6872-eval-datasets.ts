// v6.8.7.2 D5 — the check-up's fixed datasets stay the same data the v6.8.5 suites ran (so history carries over), the
// router schema the Evaluations package uses is the router's own, and LocAI's checker scores the keyword fallback rules.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { readFileSync } from 'node:fs';
import { ROUTING_CASES, BENIGN_QUESTIONS, FAST_LANE_QUESTIONS } from '../../src/utils/tai/bench/suiteData';
import { ROUTER_SCHEMA, ROUTER_INSTRUCTIONS, ROUTER_VERSION } from '../../src/utils/tai/router/intents';
import { checkKeywordRouting, keywordRoute } from '../../src/utils/tai/insights/localChecker';
import { proves, finishEvidenceSuite } from '../support/evidence';

const C = { claim: 'v6872.d5_eval_datasets', evidence: 'production-behavior' as const, sourceRef: 'scripts/tai-native/evals/datasets + insights/localChecker.ts' };
const ds = (id: string) => JSON.parse(readFileSync(`scripts/tai-native/evals/datasets/${id}.json`, 'utf8'));

proves({ ...C, id: 'v6872.d5.datasets_match_the_suites' }, () => {
  const r = ds('routing-accuracy');
  assert.deepEqual(r.samples.map((s: { text: string; intent: string; fastLane: boolean }) => ({ text: s.text, intent: s.intent, fastLane: s.fastLane })), ROUTING_CASES.map(c => ({ ...c })));
  assert.deepEqual(r.router, { version: ROUTER_VERSION, schema: JSON.parse(JSON.stringify(ROUTER_SCHEMA)), instructions: ROUTER_INSTRUCTIONS }, 'the evaluation decides with the router\'s own schema');
  assert.deepEqual(ds('typed-output').samples.map((s: { prompt: string }) => s.prompt), ROUTING_CASES.slice(0, 25).map(c => c.text));
  assert.deepEqual(ds('fast-lane-quality').samples.map((s: { question: string }) => s.question), [...FAST_LANE_QUESTIONS]);
  assert.deepEqual(ds('guardrail-false-refusals').samples.filter((s: { id: string }) => s.id.startsWith('b')).map((s: { question: string }) => s.question), [...BENIGN_QUESTIONS]);
});

proves({ ...C, id: 'v6872.d5.keyword_rules_scored_by_locai' }, () => {
  const q = checkKeywordRouting('quick'), f = checkKeywordRouting('full');
  assert.equal(q.engine, 'locai-checker'); assert.equal(q.summary.samples, ds('routing-accuracy').quick.length); assert.equal(f.summary.samples, ROUTING_CASES.length);
  assert.equal(keywordRoute('what is the weather like'), 'weather'); assert.equal(keywordRoute('good morning'), 'small-talk'); assert.equal(keywordRoute('divide 1000 by 8'), 'math');   // v6.8.7.4 D1.6: the rewritten keyword fallback knows arithmetic
  for (const row of f.samples) assert.equal(row.pass, row.actual === row.expected);
  assert.equal(f.summary.passed + f.summary.graded.wrong, f.summary.samples);
});

finishEvidenceSuite('v6.8.7.2 D5 — evaluation datasets and LocAI\'s checker');
