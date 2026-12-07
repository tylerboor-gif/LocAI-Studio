// v6.8.7.2 D5 — the check-up's fixed datasets stay the same data the v6.8.5 suites ran (so history carries over), the
// router schema the Evaluations package uses is the router's own, and LocAI's checker scores the keyword fallback rules.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { readFileSync } from 'node:fs';
import { ROUTING_CASES, BENIGN_QUESTIONS, FAST_LANE_QUESTIONS } from '../../src/utils/tai/bench/suiteData';
import { ROUTER_SCHEMA, ROUTER_INSTRUCTIONS, ROUTER_VERSION, NEEDS_FRESH_WORDINGS, LIVE_NEEDS_FRESH, decisionPrompt } from '../../src/utils/tai/router/intents';
import { checkKeywordRouting, keywordRoute } from '../../src/utils/tai/insights/localChecker';
import { proves, finishEvidenceSuite } from '../support/evidence';

const C = { claim: 'v6872.d5_eval_datasets', evidence: 'production-behavior' as const, sourceRef: 'scripts/tai-native/evals/datasets + insights/localChecker.ts' };
const ds = (id: string) => JSON.parse(readFileSync(`scripts/tai-native/evals/datasets/${id}.json`, 'utf8'));

proves({ ...C, id: 'v6872.d5.datasets_match_the_suites' }, () => {
  const r = ds('routing-accuracy');
  // v6.8.8.1 B3: a follow-up case also carries its exchange and the value it is graded on, and the dataset holds the exact
  // decision input the Evaluations package sends (LocAI's decisionPrompt), so both decide on the same text.
  type S = { text: string; intent: string; fastLane: boolean; exchange?: { said: string; reply: string }; fresh?: boolean; input?: string };
  assert.deepEqual(r.samples.map((s: S) => ({ text: s.text, intent: s.intent, fastLane: s.fastLane, ...(s.exchange ? { exchange: s.exchange } : {}), ...(s.fresh !== undefined ? { fresh: s.fresh } : {}) })), ROUTING_CASES.map(c => ({ ...c })));
  for (const s of r.samples as S[]) assert.equal(s.input, s.exchange ? decisionPrompt(s.text, s.exchange) : undefined, `${s.text}: the decision input`);
  assert.ok(ROUTING_CASES.some(c => c.exchange && c.fresh === true && c.text === 'go ahead and do that'), 'the F2 follow-up is carried');
  assert.deepEqual(r.router, { version: ROUTER_VERSION, schema: JSON.parse(JSON.stringify(ROUTER_SCHEMA)), instructions: ROUTER_INSTRUCTIONS }, 'the evaluation decides with the router\'s own schema');
  assert.deepEqual(ds('typed-output').samples.map((s: { prompt: string }) => s.prompt), ROUTING_CASES.slice(0, 25).map(c => c.text));
  // 6B C1/C2: both datasets carry the router's own schema, so the version and the live needs_fresh_information wording (`trained`, 6C K1) are the ones a turn sends
  const own = { version: ROUTER_VERSION, schema: JSON.parse(JSON.stringify(ROUTER_SCHEMA)), instructions: ROUTER_INSTRUCTIONS };
  assert.deepEqual(ds('typed-output').router, own, 'typed-output decides with the router\'s own schema too'); assert.equal(ROUTER_VERSION, 10);
  for (const name of ['routing-accuracy', 'typed-output']) { const f = ds(name).router.schema.fields.find((x: { name: string }) => x.name === 'needs_fresh_information'); assert.equal(f.description, NEEDS_FRESH_WORDINGS[LIVE_NEEDS_FRESH], `${name}: the live needs-fresh wording`); assert.equal(LIVE_NEEDS_FRESH, 'trained'); assert.doesNotMatch(f.description, /search|look up|online/i, `${name}: the explicit-ask sentence is not in it (6C K1)`); }
  assert.deepEqual(ds('fast-lane-quality').samples.map((s: { question: string }) => s.question), [...FAST_LANE_QUESTIONS]);
  assert.deepEqual(ds('guardrail-false-refusals').samples.filter((s: { id: string }) => s.id.startsWith('b')).map((s: { question: string }) => s.question), [...BENIGN_QUESTIONS]);
});

proves({ ...C, id: 'v6872.d5.keyword_rules_scored_by_locai' }, () => {
  const q = checkKeywordRouting('quick'), f = checkKeywordRouting('full');
  assert.equal(q.engine, 'locai-checker'); assert.equal(q.summary.samples, ds('routing-accuracy').samples.filter((x: { id: string; exchange?: unknown }) => !x.exchange && ds('routing-accuracy').quick.includes(x.id)).length); assert.equal(f.summary.samples, ROUTING_CASES.filter(c => !c.exchange).length, 'a follow-up is left out of the keyword rules');
  assert.equal(keywordRoute('what is the weather like'), 'weather'); assert.equal(keywordRoute('good morning'), 'small-talk'); assert.equal(keywordRoute('divide 1000 by 8'), 'math');   // v6.8.7.4 D1.6: the rewritten keyword fallback knows arithmetic
  for (const row of f.samples) assert.equal(row.pass, row.actual === row.expected);
  assert.equal(f.summary.passed + f.summary.graded.wrong, f.summary.samples);
});

finishEvidenceSuite('v6.8.7.2 D5 — evaluation datasets and LocAI\'s checker');
