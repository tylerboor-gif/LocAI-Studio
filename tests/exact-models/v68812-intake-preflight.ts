// v6.8.8.12 session 1 (Gate A4): the New Model Intake pre-flight for a new Claude Opus and GPT-6.9 Astra, before Ty
// integrates them with the Hub. Gate Z.0.1 wired Claude Opus 5.6, so the Claude one is a made-up "Claude Opus 9.9" no job will integrate. $0: no provider, no network, fixed dates.
//   W  the walk, on the real tree: both ids are detected from a provider's list, listed on New models, their facts entered
//      or confirmed through the card's own calls, marked ready, and become the Hub job (one each, and both together).
//   R  the records as the Hub would write them, in a COPY of src/ (nothing is added to src/data): gaps, the request body
//      each sender puts on the wire, the paid picker, and the Claude cost tables.
// Opus 9.9's facts are Opus 5.6's as Anthropic states them (1M context, 128K output, $4/$20 per 1M, cache read $0.20, thinking always on, effort
// low to max, default medium, no temperature). Every GPT-6.9 Astra number here is MADE UP fixture data, not OpenAI's.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { spawnSync } from 'node:child_process';
import { recordRawCatalog, pendingDiscoveries, learnAndIntegrate, updatePacketFact, confirmPacketPrices, packetFor, type PacketField } from '../../src/utils/modelDiscovery';
import { intakeStage, parameterRows, readinessMissing, markReady, integrationJob } from '../../src/utils/modelIntake';
import { intakeFromWords } from '../../src/utils/tai/controls/taiIntake';
import { proves, provesAsync, finishEvidenceSuite } from '../support/evidence';

const claim = 'v68812.intake_preflight' as never;
const ID = (s: string) => `v68812.intake_preflight.${s}`;
const OPUS = 'claude-opus-9-9', ASTRA = 'gpt-6.9-astra';
const SEEN = Date.parse('2026-12-20T12:00:00Z'), NEW = Date.parse('2026-12-23T12:00:00Z');
console.warn = () => {};

/* ── W: detection. A first read is the baseline, so each provider's list is read once before the new id appears. ── */
recordRawCatalog('anthropic', [{ id: 'claude-opus-5-5' }], { now: SEEN, endpoint: '/v1/models' });
recordRawCatalog('openai', ['gpt-6.2-astra'], { now: SEEN });
recordRawCatalog('anthropic', [{ id: 'claude-opus-5-5' }, { id: OPUS, displayName: 'Claude Opus 9.9', maxInputTokens: 1_000_000, maxOutputTokens: 128_000 }], { now: NEW, endpoint: '/v1/models' });
recordRawCatalog('openai', ['gpt-6.2-astra', ASTRA], { now: NEW });
const found = (model: string) => pendingDiscoveries().find(d => d.model === model);

proves({ claim, id: ID('w1.both_are_listed_on_new_models_as_spotted'), evidence: 'production-behavior', sourceRef: 'modelDiscovery recordRawCatalog, pendingDiscoveries; modelIntake intakeStage' }, () => {
  for (const id of [OPUS, ASTRA]) {
    assert.ok(found(id), `${id} is listed`);
    assert.equal(intakeStage(found(id)!), 1, `${id} is at Spotted`);
  }
});

const SRC = 'https://example.invalid/fixture';
type Facts = Partial<Record<PacketField, string | number>>;
const COMMON: Facts = { 'modalities.input': 'text, image', 'modalities.output': 'text', 'limits.maxOutput': 128000, temperature: 'not accepted', 'reasoning.effortLevels': 'low, medium, high, xhigh, max', 'reasoning.defaultEffort': 'medium', 'tools.functionCalling': 'yes', 'tools.structuredOutput': 'yes', 'tools.hosted': 'webSearch', 'transport.restrictions': 'none', 'lifecycle.aliases': 'none', 'lifecycle.deprecation': 'none announced' };
const FACTS: Record<string, { entered: Facts; prices: Facts }> = {
  [OPUS]: { entered: { ...COMMON, 'limits.context': 1000000, thinking: 'always on' }, prices: { 'pricing.input': 4, 'pricing.output': 20, 'pricing.cachedInput': 0.2 } },
  [ASTRA]: { entered: { ...COMMON, 'limits.context': 1050000, thinking: 'reasoning effort' }, prices: { 'pricing.input': 7, 'pricing.output': 33, 'pricing.cachedInput': 0.35 } },
};
const model = (id: string) => { const d = found(id)!; return { provider: d.provider, model: d.model, firstSeenAt: d.firstSeenAt, ...(d.facts ? { facts: d.facts } : {}), label: d.facts?.displayName || d.model }; };
for (const id of [OPUS, ASTRA]) {
  const d = found(id)!;
  const packet = learnAndIntegrate({ provider: d.provider, model: d.model, firstSeenAt: d.firstSeenAt, account: d.account }, NEW);
  /* "Add what you found" (NewModelsSpace saveFact) for every fact but the prices ... */
  for (const [field, value] of Object.entries(FACTS[id].entered)) updatePacketFact(packet.id, field as PacketField, { value: value!, status: 'known', by: 'ty', source: `${SRC}, 23 Dec` });
  updatePacketFact(packet.id, 'pricing.tools', { value: null, status: 'unknown', source: 'looked, not published, 23 Dec' });
  /* ... and the prices as TIA finds them on the provider's page, waiting for Ty's Confirm. */
  const host = d.provider === 'anthropic' ? 'https://platform.claude.com/docs/en/about-claude/pricing' : 'https://developers.openai.com/api/docs/pricing';
  for (const [field, amount] of Object.entries(FACTS[id].prices)) updatePacketFact(packet.id, field as PacketField, { value: null, status: 'unknown', by: 'tia', candidate: { stated: `$${amount} per 1M tokens`, amount: amount as number, sourceUrl: host, sourceTitle: 'Pricing', fetchedAt: NEW } });
  confirmPacketPrices(packet.id, Object.keys(FACTS[id].prices) as PacketField[], NEW);
}

proves({ claim, id: ID('w2.facts_entered_and_confirmed_leave_nothing_missing_and_both_can_be_marked_ready'), evidence: 'production-behavior', sourceRef: 'modelDiscovery updatePacketFact, confirmPacketPrices; modelIntake readinessMissing, markReady, intakeStage' }, () => {
  for (const id of [OPUS, ASTRA]) {
    for (const f of Object.keys(FACTS[id].prices)) assert.equal(packetFor(found(id)!.provider, id)!.facts[f as PacketField].status, 'known', `${id} ${f} is confirmed`);
    assert.deepEqual(readinessMissing(model(id)), [], `${id}: nothing missing`);
    markReady(model(id), NEW);
    assert.equal(intakeStage(model(id)), 3, `${id} is Ready to wire in`);
    assert.ok(parameterRows(model(id)).every(r => r.state !== 'not-yet' || r.group === 'Price modes'), `${id}: every parameter is accounted for`);
  }
});

proves({ claim, id: ID('w3.one_job_each_and_one_for_both_name_each_models_facts_and_test_and_no_neighbour'), evidence: 'production-behavior', sourceRef: 'modelIntake integrationJob, integrationBrief' }, () => {
  const one = integrationJob(model(OPUS)), two = integrationJob(model(ASTRA)), both = integrationJob([model(OPUS), model(ASTRA)]);
  for (const [job, ids] of [[one, [OPUS]], [two, [ASTRA]], [both, [OPUS, ASTRA]]] as const) {
    const text = job.files![0].text, said = `${job.ask}\n${job.acceptance!.join('\n')}\n${text}`;
    assert.deepEqual([job.target, job.review], ['locai', true]);
    assert.deepEqual([job.integrates].flat().map(t => (t as { model: string }).model), [...ids]);
    assert.doesNotMatch(said, /claude-opus-5-5|gpt-6\.2|Opus 5\.5|6\.2 Astra/, 'no neighbour is named');
    assert.match(text, /exactModelContracts\.ts/);
    assert.match(text, /request-shape test|REQUEST_SHAPE_TESTS/i);
  }
  assert.match(one.files![0].text, /1,000,000|1000000/);
  assert.match(one.files![0].text, /Input price: \$4 /);
  assert.match(two.files![0].text, /Input price: \$7 /);
  assert.ok(both.files![0].text.includes('Input price: $4 ') && both.files![0].text.includes('Input price: $7 '));
  assert.ok(both.acceptance!.some(a => a.includes(OPUS)) && both.acceptance!.some(a => a.includes(ASTRA)), 'the completeness line for each');
  assert.ok(both.acceptance!.length <= 12, `the brief holds ${both.acceptance!.length} acceptance lines`);
});

await provesAsync({ claim, id: ID('w4.tia_finds_each_by_the_name_ty_says'), evidence: 'production-behavior', sourceRef: 'controls/taiIntake intakeFromWords' }, async () => {
  for (const [words, id] of [['Ask the Hub to wire in Claude Opus 9.9', OPUS], ['Ask the Hub to wire in GPT-6.9 Astra', ASTRA], ['Ask the Hub to wire in Opus 9.9', OPUS]] as const) {
    const ask = await intakeFromWords(words);
    assert.equal(ask?.kind, 'brief', `"${words}" is the intake of ${id}; got ${JSON.stringify(ask)?.slice(0, 200)}`);
    assert.equal(([(ask as { brief: { integrates?: unknown } }).brief.integrates].flat()[0] as { model: string }).model, id);
  }
});

/* ── R: the records, written ONCE into a copy of src/ (as tests/exact-models/v6885-s4-gate-m.ts does) ── */
const TEST_PATH = 'tests/provider-wire/not-written-yet-v68812.ts';
const RECORDS = `
export const EXACT_MODEL_CONTRACTS: readonly ExactModelContract[] = [...BASE_CONTRACTS,
  { provider: 'anthropic', model: '${OPUS}', label: 'Claude Opus 9.9', released: '2026-12-22', lifecycle: 'active',
    contextWindow: 1_000_000, maxOutput: 128_000, outputLimit: { kind: 'tokens', value: 128_000 }, input: ['text', 'image'], output: ['text'],
    thinking: 'adaptive-always-on', efforts: ['low', 'medium', 'high', 'xhigh', 'max'], defaultEffort: 'medium',
    params: { temperature: 'unsupported' }, functionCalling: 'supported', structuredOutput: 'unknown', hostedTools: ['webSearch', 'urlContext', 'codeInterpreter', 'toolSearch'],
    pricing: { input: 4, output: 20, cachedInput: 0.20, cacheWrite: 5, cacheWrite1h: 8, batch: { status: 'unknown', reason: 'fixture' }, fastMode: { status: 'unknown', reason: 'fixture' }, combinations: { fastBatch: 'not-documented', fastLongContext: 'not-documented' } },
    restrictions: ['Thinking is always on.'], sources: ['https://platform.claude.com/docs/en/about-claude/pricing'], verifiedOn: '2026-12-23', unknowns: [], requestShapeTest: '${TEST_PATH}' },
  /* MADE-UP numbers: this is a fixture, not OpenAI's page. */
  { provider: 'openai', model: '${ASTRA}', label: 'GPT-6.9 Astra', released: '2026-12-22', lifecycle: 'active',
    contextWindow: 1_050_000, maxOutput: 128_000, outputLimit: { kind: 'tokens', value: 128_000 }, input: ['text', 'image'], output: ['text'],
    thinking: 'reasoning-effort', efforts: ['low', 'medium', 'high', 'xhigh', 'max'], defaultEffort: 'medium',
    params: { temperature: 'unsupported' }, functionCalling: 'supported', structuredOutput: 'unknown', hostedTools: ['webSearch'],
    pricing: { input: 7, output: 33, cachedInput: 0.35, batch: { status: 'unknown', reason: 'fixture' }, fastMode: { status: 'unknown', reason: 'fixture' }, combinations: { fastBatch: 'not-documented', fastLongContext: 'not-documented' } },
    restrictions: ['No temperature.'], sources: ['https://developers.openai.com/api/docs/pricing'], verifiedOn: '2026-12-23', unknowns: [], requestShapeTest: '${TEST_PATH}' },
  /* Also made up: a 6.3 record with a \`none\` rung (as GPT-6.1 Terra has), for the rule that names versions. */
  { provider: 'openai', model: 'gpt-6.3-fixture-none', label: 'Fixture', released: '2026-12-22', lifecycle: 'active',
    contextWindow: 1_050_000, maxOutput: 128_000, outputLimit: { kind: 'tokens', value: 128_000 }, input: ['text'], output: ['text'],
    thinking: 'reasoning-effort', efforts: ['none', 'low', 'medium', 'high'], defaultEffort: 'medium',
    params: { temperature: 'unsupported' }, functionCalling: 'supported', structuredOutput: 'unknown', hostedTools: [],
    pricing: { input: 1, output: 2, cachedInput: 0.1, batch: { status: 'unknown', reason: 'fixture' }, fastMode: { status: 'unknown', reason: 'fixture' }, combinations: { fastBatch: 'not-documented', fastLongContext: 'not-documented' } },
    restrictions: [], sources: ['https://example.invalid'], verifiedOn: '2026-12-23', unknowns: [] },
];
`;

const PROBE = `
import './tests/support/setup';
import { seedIncumbentProfiles, hubIncumbentCatalogs } from './src/utils/incumbentProfiles';
import { OPENAI_CHAT_FALLBACK, openaiCachedInputRate } from './src/utils/openai';
import { FALLBACK_KIMI_CHAT } from './src/utils/kimi';
import { FALLBACK_CHAT } from './src/utils/gemini';
import { FALLBACK_CLAUDE_CHAT, sendClaudeMessage, claudeCacheReadMultiplier, claudeCost } from './src/utils/anthropic';
import { sendChatMessage } from './src/utils/api';
import { integrationGaps } from './src/utils/modelIntegration';
import { paidModels, PAID_LINEUP } from './src/utils/tai/brains/paidChoice';
import { pinnedModels } from './src/utils/tai/brains/paidPins';
import { writeFileSync } from 'node:fs';
const NOW = ${NEW};
seedIncumbentProfiles(hubIncumbentCatalogs({ gpt: OPENAI_CHAT_FALLBACK, kimi: FALLBACK_KIMI_CHAT, gemini: FALLBACK_CHAT, anthropic: FALLBACK_CLAUDE_CHAT }));
let body: any;
globalThis.fetch = (async (_u: unknown, init: RequestInit) => { body = JSON.parse(String(init.body)); return new Response('{"error":{"message":"captured"}}', { status: 400 }); }) as typeof fetch;
const capture = async (send: () => Promise<unknown>) => { body = undefined; try { await send(); } catch { /* the stand-in refuses once it has the body */ } return body; };
const claude = (effort?: string, thinkingMode?: string) => capture(() => sendClaudeMessage('k', [{ role: 'user', content: 'hi' }], { model: '${OPUS}', systemPrompt: 's', maxTokens: 4000, temperature: 0.7, ...(effort ? { effort } : {}), ...(thinkingMode ? { thinkingMode } : {}) } as never, () => {}, () => {}, () => {}, new AbortController().signal));
const gpt = (reasoningEffort?: string, tools?: boolean, model = '${ASTRA}') => capture(() => sendChatMessage('k', [{ role: 'user', content: 'hi' }], { model, apiBase: '/openai', maxTokens: 4000, temperature: 0.7, reasoningEffort, ...(tools ? { appTools: [{ type: 'function', name: 'read_fixture', parameters: { type: 'object', properties: {} } }] } : {}) } as never, () => {}, () => {}, () => {}));
writeFileSync(process.argv[2], JSON.stringify({
  gaps: { opus: integrationGaps('anthropic', '${OPUS}', NOW), astra: integrationGaps('openai', '${ASTRA}', NOW) },
  claude: { none: await claude(), medium: await claude('medium'), high: await claude('high'), off: await claude('high', 'off'), budget: await claude('low', 'budget') },
  gpt: { none: await gpt(), high: await gpt('high'), toolsNone: await gpt(undefined, true), toolsHigh: await gpt('high', true) },
  noneRung: await gpt('none', true, 'gpt-6.3-fixture-none'),
  paid: paidModels().map(m => ({ provider: m.provider, id: m.id, label: m.label })), pinned: pinnedModels('anthropic').map(m => m.id), lineup: PAID_LINEUP,
  cache: { multiplier: claudeCacheReadMultiplier('${OPUS}'), costOfMillionCached: claudeCost('${OPUS}', 1_000_000, 0, { cacheRead: 1_000_000 }).cost, gptCached: openaiCachedInputRate('${ASTRA}') },
}));
process.exit(0);
`;
const RUNNER = `
const [entry, jsonPath] = process.argv.slice(1);
const { runBundledTestDetailed } = await import(process.cwd() + '/scripts/run-bundled-test.mjs');
const r = await runBundledTestDetailed(entry, 'v68812-preflight-probe', [jsonPath], { capture: true });
if (r.buildError || r.exitCode !== 0 || r.timedOut) { console.error('PROBE FAILED', r.buildError ?? '', r.stdout ?? '', r.stderr ?? ''); process.exit(1); }
`;

function probeOnCopy(): any {
  const repo = resolve('.'), dir = mkdtempSync(join(tmpdir(), 'locai-preflight-'));
  try {
    cpSync(join(repo, 'src'), join(dir, 'src'), { recursive: true });
    mkdirSync(join(dir, 'tests'), { recursive: true });
    cpSync(join(repo, 'tests/support'), join(dir, 'tests/support'), { recursive: true });
    symlinkSync(join(repo, 'node_modules'), join(dir, 'node_modules'), 'dir');
    symlinkSync(join(repo, 'scripts'), join(dir, 'scripts'), 'dir');
    const file = join(dir, 'src/data/exactModelContracts.ts');
    const text = readFileSync(file, 'utf8');
    const head = 'export const EXACT_MODEL_CONTRACTS: readonly ExactModelContract[] = [';
    const at = text.indexOf(head), close = text.indexOf('\n];\n', at);
    assert.ok(at >= 0 && close > at, 'the contract list has the expected shape');
    writeFileSync(file, `${text.slice(0, at)}const BASE_CONTRACTS: readonly ExactModelContract[] = [${text.slice(at + head.length, close)}\n];\n${RECORDS}${text.slice(close + 4)}`);
    writeFileSync(join(dir, 'probe.ts'), PROBE);
    const out = join(dir, 'probe.json');
    const r = spawnSync(process.execPath, ['--input-type=module', '-e', RUNNER, join(dir, 'probe.ts'), out], { cwd: repo, encoding: 'utf8' });
    assert.equal(r.status, 0, `the probe ran against the copy: ${r.stdout}${r.stderr}`.slice(0, 3000));
    return JSON.parse(readFileSync(out, 'utf8'));
  } finally { rmSync(dir, { recursive: true, force: true }); }
}
const P = probeOnCopy();
const TEST_GAPS = ['test-not-registered', 'no-request-shape-test'];
const C = { claim, evidence: 'production-behavior' as const };
const W = { claim, evidence: ['wire-request' as const, 'production-behavior' as const] };

proves({ ...C, id: ID('r1.with_one_record_opus_9_9_lacks_only_its_test'), sourceRef: 'modelIntegration.integrationGaps (bundled copy)' }, () => {
  assert.deepEqual(P.gaps.opus.filter((g: string) => !TEST_GAPS.includes(g)), [], P.gaps.opus.join(', '));
});
proves({ ...C, id: ID('r1.with_one_record_gpt_6_3_astra_lacks_only_its_test'), sourceRef: 'modelIntegration.integrationGaps (bundled copy)' }, () => {
  assert.deepEqual(P.gaps.astra.filter((g: string) => !TEST_GAPS.includes(g)), [], P.gaps.astra.join(', '));
});
proves({ ...W, id: ID('r2.opus_9_9_is_asked_for_adaptive_summarized_thinking_and_no_temperature'), sourceRef: 'anthropic.sendClaudeMessage body (bundled copy)' }, () => {
  for (const [name, b] of Object.entries<any>(P.claude)) {
    assert.ok(b, `${name}: a body was sent`);
    assert.equal(b.model, OPUS);
    assert.deepEqual(b.thinking, { type: 'adaptive', display: 'summarized' }, `${name}: ${JSON.stringify(b.thinking)}`);
    assert.equal('temperature' in b, false, `${name}: no temperature`);
  }
  assert.equal(P.claude.high.output_config?.effort, 'high');
  assert.equal(P.claude.medium.output_config, undefined, 'medium is its default: left out');
  assert.equal(P.claude.none.output_config, undefined);
});
proves({ ...W, id: ID('r3.gpt_6_3_astra_is_sent_no_temperature_and_its_effort'), sourceRef: 'api.sendChatMessage body, with and without tools (bundled copy)' }, () => {
  for (const [name, b] of Object.entries<any>(P.gpt)) {
    assert.ok(b, `${name}: a body was sent`);
    assert.equal(b.model, ASTRA);
    assert.equal('temperature' in b, false, `${name}: no temperature`);
    assert.equal(b.reasoning?.effort ?? b.reasoning_effort, /High|high/.test(name) ? 'high' : 'medium', `${name}: effort`);
  }
});
proves({ ...W, id: ID('r3b.a_6_3_record_with_a_none_rung_is_sent_none_and_no_temperature'), sourceRef: 'api.ts sendChatViaResponses exact-record rule (bundled copy)' }, () => {
  assert.deepEqual(P.noneRung.reasoning, { effort: 'none' }, 'none is stated');
  assert.equal('temperature' in P.noneRung, false, `no temperature; sent ${P.noneRung.temperature}`);
});
proves({ ...C, id: ID('r4.the_paid_picker_offers_opus_9_9_by_itself_and_no_gpt_model'), sourceRef: 'brains/paidChoice paidModels, PAID_LINEUP; paidPins pinnedModels (bundled copy)' }, () => {
  assert.ok(!P.lineup.includes(OPUS), 'the line-up was not edited');
  const claudeRows = P.paid.filter((m: any) => m.provider === 'anthropic');
  assert.equal(claudeRows[0]?.id, OPUS, 'first of Claude\'s');
  assert.equal(P.pinned[0], OPUS, 'and pinned until he pins his own');
  assert.ok(!P.paid.some((m: any) => /gpt/.test(m.id)), 'no GPT model there');
});
proves({ ...C, id: ID('r5.opus_9_9_cache_reads_are_priced_at_its_records_rate'), sourceRef: 'anthropic.claudeCacheReadMultiplier, claudeCost (bundled copy); tests/surface-parity/exact-contract-parity.ts asks the same' }, () => {
  assert.ok(Math.abs(P.cache.multiplier * 4 - 0.20) < 1e-9, `multiplier ${P.cache.multiplier}: $${P.cache.multiplier * 4} per 1M, the record says $0.20`);
  assert.ok(Math.abs(P.cache.costOfMillionCached - 0.20) < 1e-9, `1M cached tokens cost $${P.cache.costOfMillionCached}`);
  assert.equal(P.cache.gptCached, 0.35);
});

finishEvidenceSuite('v6.8.8.12 s1 — New Model Intake pre-flight (Opus 9.9, GPT-6.9 Astra)');
