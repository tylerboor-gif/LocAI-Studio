// v6.8.8.12 session 2B (A2): what Squad says about one exact model (utils/modelSheet.ts). Figures come from the model's own record
// before the picker profile (Ty 12-23: "Claude Sonnet 5.5 · Window: Unknown"); a skill says how LocAI knows it, and what nobody
// wrote down is "Not verified", never "Unsupported"; "Proven" only from LocAI's own runs; today's models stand in front of older
// ones. Real: modelSheet.ts, the model records, the provider profiles, the roster. $0, no network.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { modelSheet, benchOf, lineOf, skillProofs, tokensShort, SKILL_STATE_WORD, type SkillProof } from '../../src/utils/modelSheet';
import { modelRoster } from '../../src/utils/hubRoster';
import { seedProviderProfiles } from '../../src/utils/providerProfiles';
import { profileFor, unknownProfile } from '../../src/utils/modelProfile';
import { canonicalExecutionIdentity } from '../../src/utils/telemetry';
import { proves, finishEvidenceSuite } from '../support/evidence';

seedProviderProfiles();
const C = { claim: undefined as never, evidence: 'production-behavior' as const };
type P = Parameters<typeof modelSheet>[0];
const sheet = (p: P, m: string, proof: SkillProof = {}) => modelSheet(p, m, profileFor(p, m) ?? unknownProfile(p, m, m), proof);
const states = (p: P, m: string, proof?: SkillProof) => Object.fromEntries(sheet(p, m, proof).skills.map(s => [s.id, s.state]));

proves({ ...C, id: 'v68812.s2b.sheet.figures_come_from_the_models_own_record', sourceRef: 'modelSheet ← exactModelContracts / geminiArgonContract / profile' }, () => {
  const want: Array<[P, string, number | undefined, number | 'unlimited' | undefined, [number, number], { name: string; multiplier: number } | null, string]> = [
    ['anthropic', 'claude-sonnet-5-5', 1_000_000, 128_000, [2, 10], null, 'high'],
    ['openai', 'gpt-6.2-sol', 1_050_000, 128_000, [2, 10], { name: 'Fast', multiplier: 2 }, 'medium'],
    ['xai', 'grok-4.7', 500_000, 'unlimited', [2, 6], { name: 'Priority', multiplier: 2 }, 'high'],
    ['gemini', 'gemini-4-neon', 1_048_576, 65_536, [3, 15], { name: 'Priority', multiplier: 1.8 }, 'high'],
    ['kimi', 'kimi-k3', undefined, undefined, [3, 15], null, 'high'],
  ];
  for (const [p, m, context, maxOutput, [input, output], speed, effort] of want) {
    const s = sheet(p, m);
    assert.equal(s.context, context, `${m} context`); assert.equal(s.maxOutput, maxOutput, `${m} longest reply`);
    assert.deepEqual([s.price?.input, s.price?.output], [input, output], `${m} price`);
    assert.deepEqual(s.speed, speed, `${m} speed`); assert.equal(s.defaultEffort, effort, `${m} default effort`);
    assert.ok(s.efforts.length > 1 && !s.efforts.includes('none'), `${m} efforts: ${s.efforts}`);
  }
  assert.match(sheet('anthropic', 'claude-sonnet-5-5').basis, /^its record \(read \d{4}-\d\d-\d\d\)$/);
  assert.equal(sheet('kimi', 'kimi-k3').basis, 'the provider profile LocAI keeps', 'no record: said so, not borrowed');
  assert.equal(tokensShort(1_000_000), '1M'); assert.equal(tokensShort(1_050_000), '1.05M'); assert.equal(tokensShort(500_000), '500K');
  const none = sheet('deepseek', 'mystery-9');
  assert.equal(none.context, undefined); assert.equal(none.maxOutput, undefined); assert.equal(none.price, undefined);
});

proves({ ...C, id: 'v68812.s2b.sheet.a_skill_says_how_locai_knows_it_and_unknown_is_not_unsupported', sourceRef: 'modelSheet skills' }, () => {
  assert.deepEqual(states('anthropic', 'claude-sonnet-5-5'), { tools: 'documented', structured: 'unknown', web: 'documented', code: 'documented', vision: 'documented', audio: 'unsupported', cache: 'documented' });
  assert.deepEqual(states('openai', 'gpt-6.2-sol'), { tools: 'documented', structured: 'documented', web: 'documented', code: 'documented', vision: 'documented', audio: 'unsupported', cache: 'documented' });
  assert.equal(states('kimi', 'kimi-k3').vision, 'unknown'); assert.equal(states('kimi', 'kimi-k3').code, 'unknown');
  assert.deepEqual([...new Set(Object.values(states('deepseek', 'mystery-9')))], ['unknown'], 'a model nobody wrote about');
  assert.equal(states('openai', 'gpt-audio-1.5').tools, 'unsupported'); assert.equal(states('openai', 'gpt-audio-1.5').web, 'unknown', 'it takes no tools: its provider’s list is not given to it');
  const s = sheet('anthropic', 'claude-sonnet-5-5'), why = (id: string) => s.skills.find(k => k.id === id)!.why;
  assert.match(why('tools'), /^Stated in its record \(read .*\)\. LocAI has no run of its own that shows it\.$/);
  assert.match(why('audio'), /^Not offered, by its record/);
  assert.equal(why('structured'), 'Nobody has written down whether it can.');
  assert.deepEqual(SKILL_STATE_WORD, { proven: 'Proven', documented: 'Documented', unsupported: 'Unsupported', unknown: 'Not verified' });
  for (const k of s.skills) assert.notEqual(k.state, 'proven', 'nothing is proven without a run');
  const proven = sheet('anthropic', 'claude-sonnet-5-5', { tools: { times: 2, lastAt: Date.UTC(2026, 0, 5, 12) }, cache: { times: 1 } });
  const get = (id: string) => proven.skills.find(k => k.id === id)!;
  assert.equal(get('tools').state, 'proven'); assert.match(get('tools').why, /^LocAI has used it on this model 2 times, last on .+\.$/);
  assert.equal(get('cache').why, 'LocAI has used it on this model 1 time.');
  assert.equal(get('web').state, 'documented', 'one proof proves one skill');
});

proves({ ...C, id: 'v68812.s2b.sheet.proven_only_from_a_finished_run_that_used_it', sourceRef: 'modelSheet.skillProofs' }, () => {
  const a = (over: object) => ({ provider: 'gpt', model: 'gpt-6.2-sol', outcome: 'completed', toolActions: 2, startedAt: 10, ...over });
  const c = (over: object) => ({ provider: 'anthropic', model: 'claude-sonnet-5-5', at: 50, usage: { cachedInputTokens: 100 }, ...over });
  const got = skillProofs(
    [a({}), a({ endedAt: 40 }), a({ outcome: 'failed', model: 'failed-one' }), a({ toolActions: 0, model: 'no-tools' }), a({ outcome: 'running', model: 'still-running' }), a({ model: undefined })],
    [c({}), c({ usage: { cachedInputTokens: 0 }, model: 'cold' }), c({ usage: undefined, model: 'no-usage' })],
    canonicalExecutionIdentity);
  assert.deepEqual([...got.keys()].sort(), ['anthropic::claude-sonnet-5-5', 'openai::gpt-6.2-sol']);
  assert.deepEqual(got.get('openai::gpt-6.2-sol'), { tools: { times: 2, lastAt: 40 } });
  assert.deepEqual(got.get('anthropic::claude-sonnet-5-5'), { cache: { times: 1, lastAt: 50 } });
});

proves({ ...C, id: 'v68812.s2b.bench.todays_models_in_front_older_ones_behind', sourceRef: 'modelSheet.benchOf / lineOf over hubRoster.modelRoster' }, () => {
  const roster = (modelRoster() as unknown as Array<{ provider: string; model: string; label: string; surfaces: string[]; lifecycle?: string }>).filter(m => m.surfaces.includes('hub'));
  const rows = roster.map(m => ({ key: `${m.provider}::${m.model}`, provider: m.provider, model: m.model, label: m.label, lifecycle: m.lifecycle }));
  const { front, legacy } = benchOf(rows), f = new Set(front.map(r => r.model)), l = new Set(legacy.map(r => r.model));
  assert.equal(front.length + legacy.length, rows.length, 'nobody is dropped');
  /* Gate Z.0.1: Claude Opus 5.6 and Sonnet 5.6 lead their lines, so the 5.5s are older now. v6.8.8.13 s5: GPT-6.3 Astra leads its line. */
  for (const m of ['claude-sonnet-5-6', 'claude-opus-5-6', 'gpt-6.2-sol', 'gpt-6.3-astra', 'grok-4.7', 'gemini-4-neon', 'kimi-k3', 'gpt-6-luna']) assert.ok(f.has(m), `${m} is in front`);
  for (const m of ['claude-sonnet-5-5', 'claude-opus-5-5', 'gpt-6.2-astra', 'grok-4.20', 'grok-4.6', 'gpt-6-sol', 'gpt-6.1-sol', 'gpt-5.5', 'claude-sonnet-5', 'gemini-3.8-flash', 'kimi-k2.6', 'gemini-flash-latest', 'gemini-flash-lite-latest']) assert.ok(l.has(m), `${m} is older`);
  const kept = benchOf(rows, new Set(rows.filter(r => r.model === 'gpt-6-sol' || r.model === 'gemini-flash-latest').map(r => r.key)));
  assert.ok(kept.front.some(r => r.model === 'gpt-6-sol') && kept.front.some(r => r.model === 'gemini-flash-latest'), 'a preferred model is never put away');
  const made = (model: string, lifecycle?: string) => ({ key: model, provider: 'x', model, label: model, ...(lifecycle ? { lifecycle } : {}) });
  assert.deepEqual(benchOf([made('grok-4.20'), made('grok-4.7')]).legacy.map(r => r.model), ['grok-4.20'], '4.20 is older than 4.7');
  assert.deepEqual(benchOf([made('m-9', 'deprecated'), made('m-8')]).front.map(r => r.model), ['m-8'], 'a retired model does not set the generation');
  assert.deepEqual(lineOf('claude-opus-5-5'), { line: 'claude-opus', version: 5.5 });
  assert.equal(lineOf('claude-haiku-4-5-20251001').version, 4.5, 'a date is no version');
});

finishEvidenceSuite('v6.8.8.12 s2B A2: a model’s sheet and the bench · $0');
