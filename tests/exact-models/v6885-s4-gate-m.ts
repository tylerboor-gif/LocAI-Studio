// v6.8.8.5 session 4, Gate M: one record per model, read by every other place.
// Cause (job_mx7mlc44_6mv6): a new Gemini 4 chat model needed eleven files plus a test; the Anthropic, OpenAI and xAI price tables, rosters and
// price log each held a hand copy of what the model's record (src/data/exactModelContracts.ts, src/data/geminiArgonContract.ts) already said.
// Proves, $0 (no provider, no network, fixed dates):
//   M1 ONE PLACE: a made-up Gemini model and a made-up Anthropic model, each written once as a record in a COPY of src/, show up everywhere:
//      the copy is bundled with esbuild exactly the way scripts/run-bundled-test.mjs bundles a test, and a probe run against it reports the
//      integration gaps (only the test is missing), selectability on every chat surface, the price, the thinking row, the output cap, the
//      reasoning rule, the roster line, the profile, the price log rows, the free-tier notice and the registries a brief would name.
//   M2 PRICES UNCHANGED: every price that moved from a hand table to a record returns the numbers it returned before Gate M (hard-coded from d4f1356b).
//   M3 MARK READY: a model whose wire sends a field that is unknown cannot be marked ready.
//   M4 Q11: the CI repair prompt leaves out failure lines that name only a model that is done, and says how many.
//   M5 THE BRIEF: it names the one record file and says not to edit the derived places by hand; the registries list the record file once.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { spawnSync } from 'node:child_process';
import { canonicalTextRates, exactTextPrice, geminiTextPricing } from '../../src/utils/exactPricing';
import { CLAUDE_PRICING, claudeCost } from '../../src/utils/anthropic';
import { OPENAI_CHAT_PRICING, OPENAI_CACHED_INPUT_PRICING } from '../../src/utils/openai';
import { CHAT_MODELS } from '../../src/types';
import { GEMINI_TEXT_PRICING } from '../../src/data/geminiPricing';
import { registriesToTouch, integrationBrief, readinessMissing, essentialsMissing, intakeStage, stageSentence, markReady, __resetIntakeForTests, factTable } from '../../src/utils/modelIntake';
import { PACKET_FIELDS, learnAndIntegrate, updatePacketFact, __resetDiscoveriesForTests, type PacketField } from '../../src/utils/modelDiscovery';
import { sentFields } from '../../src/utils/wireFields';
import { ciFailureText, type CiFailures, type ModelOutcome } from '../../src/utils/hubCiLane';
import { ciRepairEvidence, type CodeChangeRecord } from '../../src/utils/hubCodeJob';
import { unifiedDiff } from '../../scripts/heal/manifest.mjs';
import { proves, finishEvidenceSuite } from '../support/evidence';

const claim = undefined as never;
const ID = (s: string) => `v6885.s4.gate_m.${s}`;
console.warn = () => {};

/* ── M1 setup: a copy of src/ with ONE made-up record per provider, bundled and run (outside the checks: the checks read only its output) ─── */
const G = 'gemini-4-testium', A = 'claude-testium-1', RECORDLESS = 'gemini-4-recordless';
const MISSING_TEST = 'tests/provider-wire/does-not-exist-testium.ts';
const NOW = Date.parse('2026-12-02T12:00:00Z');

const GEMINI_RECORD = `
/* made-up record (v6885-s4-gate-m): written ONCE; nothing else is edited */
const TESTIUM: GeminiExactContract = { ...GEMINI_HYDROGEN,
  id: '${G}', label: 'Gemini 4 Testium', verifiedOn: '2026-11-20', synchronousOutput: 32_000,
  thinkingLevels: ['low', 'high', 'xhigh'], defaultThinking: 'low', tools: ['functions', 'googleSearch'],
  pricing: { source: 'https://example.invalid/testium-pricing', grounding: { freePromptsPerMonth: 1500, per1kQueriesUsd: 35, sharedAcross: 'Gemini 4' }, periods: [
    { until: '2026-12-31', rates: { input: 1, output: 5, cache: 0.05, storagePerMTokHour: 0 } },
    { from: '2027-01-01', rates: { input: 2, output: 10, cache: 0.10, storagePerMTokHour: 0 } },
  ] },
  positioning: 'Made-up test model', badge: 'TEST', requestShapeTest: '${MISSING_TEST}',
};
`;
const ANTHROPIC_RECORD = `
export const EXACT_MODEL_CONTRACTS: readonly ExactModelContract[] = [...BASE_CONTRACTS, (() => {
  const o = BASE_CONTRACTS.find(c => c.model === 'claude-opus-5-5')!;
  return { ...o, model: '${A}', label: 'Claude Testium 1', released: '2026-11-20', verifiedOn: '2026-11-20', blurb: 'Made-up test model', requestShapeTest: '${MISSING_TEST}',
    pricing: { ...o.pricing, input: 3, output: 15, cachedInput: 0.30, fastMode: { status: 'unsupported' as const, reason: 'none' } } } as ExactModelContract;
})()];
`;

const PROBE = `
import './tests/support/setup';
import { seedIncumbentProfiles, hubIncumbentCatalogs } from './src/utils/incumbentProfiles';
import * as OAI from './src/utils/openai';
import * as KIMI from './src/utils/kimi';
import * as GEM from './src/utils/gemini';
import * as ANT from './src/utils/anthropic';
import * as GAC from './src/data/geminiArgonContract';
import * as MI from './src/utils/modelIntegration';
import * as EP from './src/utils/exactPricing';
import * as MCAP from './src/utils/modelCapabilities';
import * as MCON from './src/utils/modelContract';
import * as PC from './src/data/priceChangeLog';
import * as MP from './src/utils/modelProfile';
import * as TC from './src/utils/toolCapabilities';
import * as HR from './src/utils/hubRoster';
import * as TN from './src/utils/geminiTierNotice';
import * as MIN from './src/utils/modelIntake';
import { writeFileSync } from 'node:fs';
const G = '${G}', A = '${A}', R = '${RECORDLESS}', NOW = ${NOW};
seedIncumbentProfiles(hubIncumbentCatalogs({ gpt: OAI.OPENAI_CHAT_FALLBACK, kimi: KIMI.FALLBACK_KIMI_CHAT, gemini: GEM.FALLBACK_CHAT, anthropic: ANT.FALLBACK_CLAUDE_CHAT }));
const price = (d: string) => { const p = EP.exactTextPrice('gemini', G, { date: d }); return p && { input: p.input, output: p.output, cachedInput: p.cachedInput }; };
const canon = EP.canonicalTextRates('anthropic', A) as any;
const gProfile = MP.profileFor('gemini' as never, G) as any;
const files = (rs: string[]) => rs.map(r => /^\\\`([^\\\`]+)\\\`/.exec(r)?.[1] ?? r);
const prompts: string[] = []; let answered = 0;
const un = TN.registerTierConfirmer(async t => { prompts.push(t); answered++; return true; });
await TN.ensureTierNotice(G, 'testium-key-12345678', 'unknown');
await TN.ensureTierNotice('gemini-4-argon', 'argon-key-12345678', 'unknown');
un();
const out = {
  gemini: {
    gaps: MI.integrationReport('gemini' as never, G, NOW).gaps,
    selectable: MI.CHAT_SURFACES.map(s => [s, HR.modelSelectable('gemini' as never, G, s as never)]),
    price: { before: price('2026-12-02'), after: price('2027-01-02') },
    pricingRow: (EP as any).geminiTextPricing(G) ?? null,
    thinking: (MCAP as any).GEMINI_THINKING_MATRIX[G] ?? null,
    cap: MCON.outputCapFor('gemini' as never, G),
    reasoning: MCON.reasoningWithinCap('gemini', G, '/v1beta/interactions'),
    roster: GEM.FALLBACK_CHAT.find(m => m.id === G) ?? null,
    rosterLine: (GAC as any).geminiRosterLine ? (GAC as any).geminiRosterLine(GAC.GEMINI_EXACT_CONTRACTS.find(c => c.id === G)) : null,
    profile: gProfile && { tools: gProfile.tools, curated: gProfile.curated, maxOutput: gProfile.limits?.maxOutput },
    priceRows: PC.PRICE_CHANGES.filter(c => c.provider === 'gemini' && c.model === G).map(c => ({ field: c.field, from: c.from, to: c.to, changedOn: c.changedOn, table: c.table })),
    notice: { prompts, answered },
    registries: files(MIN.registriesToTouch({ provider: 'gemini', model: G } as never)),
    requestShape: MI.REQUEST_SHAPE_TESTS.find(t => t.models.includes(G)) ?? null,
  },
  anthropic: {
    gaps: MI.integrationReport('anthropic' as never, A, NOW).gaps,
    selectable: MI.CHAT_SURFACES.map(s => [s, HR.modelSelectable('anthropic' as never, A, s as never)]),
    canonical: canon && { input: canon.rates.input, output: canon.rates.output, cachedInput: canon.rates.cachedInput },
    exact: (() => { const p = EP.exactTextPrice('anthropic', A, { date: '2026-12-02' }); return p && { input: p.input, output: p.output, cachedInput: p.cachedInput }; })(),
    claudePricing: (ANT as any).CLAUDE_PRICING[A] ?? null,
    roster: ANT.FALLBACK_CLAUDE_CHAT.find(m => m.id === A) ?? null,
    toolSearch: TC.toolAllowedOnModel('anthropic' as never, A, 'toolSearch' as never),
    priceRows: PC.PRICE_CHANGES.filter(c => c.provider === 'anthropic' && c.model === A).map(c => ({ field: c.field, to: c.to, changedOn: c.changedOn, table: c.table })),
    registries: files(MIN.registriesToTouch({ provider: 'anthropic', model: A } as never)),
  },
  recordless: { gaps: MI.integrationReport('gemini' as never, R, NOW).gaps, registries: files(MIN.registriesToTouch({ provider: 'gemini', model: R } as never)) },
};
writeFileSync(process.argv[2], JSON.stringify(out));
`;

const RUNNER = `
const [entry, label, jsonPath] = process.argv.slice(1);
const { runBundledTestDetailed } = await import(process.cwd() + '/scripts/run-bundled-test.mjs');
const r = await runBundledTestDetailed(entry, label, [jsonPath], { capture: true });
if (r.buildError || r.exitCode !== 0 || r.timedOut) { console.error('PROBE FAILED', r.buildError ?? '', r.stdout ?? '', r.stderr ?? ''); process.exit(1); }
`;

/** Copy src/ and the test setup into a temp dir, add the two records there, bundle a probe and run it. Returns what the probe saw and how long it took. */
function probeOnCopy(): { out: any; ms: number } {
  const t0 = Date.now();
  const repo = resolve('.');
  const dir = mkdtempSync(join(tmpdir(), 'locai-gate-m-'));
  try {
    cpSync(join(repo, 'src'), join(dir, 'src'), { recursive: true });
    mkdirSync(join(dir, 'tests'), { recursive: true });
    cpSync(join(repo, 'tests/support'), join(dir, 'tests/support'), { recursive: true });
    symlinkSync(join(repo, 'node_modules'), join(dir, 'node_modules'), 'dir');
    symlinkSync(join(repo, 'scripts'), join(dir, 'scripts'), 'dir');   // v6.8.8.10 s3 Gate A: src reaches scripts/gemini-live-wire.mjs (the Live model list), so the copy sees the real scripts
    // ONE record in the Gemini file
    const gf = join(dir, 'src/data/geminiArgonContract.ts');
    let g = readFileSync(gf, 'utf8');
    const anchorDoc = '/** Every Gemini model with an exact contract.';
    const listHead = 'export const GEMINI_EXACT_CONTRACTS';
    const headAt = g.indexOf(listHead), listEnd = headAt < 0 ? -1 : g.indexOf(',\n];', headAt);
    assert.ok(listEnd > headAt && g.includes(anchorDoc), 'the Gemini record list has the expected shape (the test patches a copy of it; it does not pin which models are in it)');
    g = g.slice(0, listEnd) + ',\n  TESTIUM' + g.slice(listEnd);
    g = g.replace(anchorDoc, `${GEMINI_RECORD}${anchorDoc}`);
    writeFileSync(gf, g);
    // ONE record in the Anthropic/OpenAI/xAI file
    const ef = join(dir, 'src/data/exactModelContracts.ts');
    let e = readFileSync(ef, 'utf8');
    const head = 'export const EXACT_MODEL_CONTRACTS: readonly ExactModelContract[] = [';
    const at = e.indexOf(head); assert.ok(at >= 0, 'the contract list head is where the test expects it');
    const close = e.indexOf('\n];\n', at); assert.ok(close > at, 'the contract list has a closing line');
    e = `${e.slice(0, at)}const BASE_CONTRACTS: readonly ExactModelContract[] = [${e.slice(at + head.length, close)}\n];\n${ANTHROPIC_RECORD}${e.slice(close + 4)}`;
    writeFileSync(ef, e);
    writeFileSync(join(dir, 'probe.ts'), PROBE);
    const jsonPath = join(dir, 'probe.json');
    const r = spawnSync(process.execPath, ['--input-type=module', '-e', RUNNER, join(dir, 'probe.ts'), 'gate-m-probe', jsonPath], { cwd: repo, encoding: 'utf8' });
    assert.equal(r.status, 0, `the probe bundled and ran against the copy: ${r.stdout}${r.stderr}`.slice(0, 3000));
    assert.ok(existsSync(jsonPath), 'the probe wrote its answers');
    return { out: JSON.parse(readFileSync(jsonPath, 'utf8')), ms: Date.now() - t0 };
  } finally { rmSync(dir, { recursive: true, force: true }); }
}
const probed = probeOnCopy();
console.log(`M1 probe on a copy of src/: ${probed.ms} ms`);
const P = probed.out;
const TEST_GAPS = ['test-not-registered', 'no-request-shape-test'];

proves({ claim, id: ID('m1.a_gemini_model_written_once_appears_on_every_surface'), evidence: 'production-behavior', sourceRef: 'geminiArgonContract record → integrationReport, modelSelectable, exactTextPrice, GEMINI_THINKING_MATRIX, outputCapFor, reasoningWithinCap, FALLBACK_CHAT, geminiProfiles, PRICE_CHANGES, ensureTierNotice, registriesToTouch (bundled copy)' }, () => {
  const g = P.gemini;
  assert.deepEqual(g.gaps.filter((x: string) => !TEST_GAPS.includes(x)), [], `only the test is missing: ${g.gaps}`);
  assert.deepEqual(g.gaps, ['test-not-registered'], 'its record names a request-shape test that is not registered');
  assert.ok(g.selectable.length === 5 && g.selectable.every(([, ok]: [string, boolean]) => ok), `selectable on every chat surface: ${JSON.stringify(g.selectable)}`);
  assert.deepEqual(g.price.before, { input: 1, output: 5, cachedInput: 0.05 }, 'the price in force on 2026-12-02 is the record\'s first period');
  assert.deepEqual(g.price.after, { input: 2, output: 10, cachedInput: 0.10 }, 'and its second period from 2027-01-01');
  assert.deepEqual(g.pricingRow.grounding, { freePromptsPerMonth: 1500, per1kQueriesUsd: 35, sharedAcross: 'Gemini 4' }, 'the table row carries the record\'s grounding');
  assert.deepEqual(g.thinking, { levels: ['low', 'high', 'xhigh'], defaultLevel: 'low' }, 'its thinking row is the record\'s ladder and default');
  assert.equal(g.cap.max, 32_000, 'the output cap is the record\'s synchronous output');
  assert.equal(g.reasoning, 'documented', 'Google\'s Interactions rule (thought tokens count against the cap) applies to a record');
  assert.ok(g.roster && g.rosterLine && g.roster.role === g.rosterLine, `the roster line is built from the record: ${g.roster?.role}`);
  assert.match(g.roster.role, /^Made-up test model · free and paid API tiers .*Low\/High\/XHigh thinking \(Low default\) · output ≤32,000 · functions and Google tools$/);
  assert.equal(g.roster.badge, 'TEST');
  assert.equal(g.profile.tools.functionCalling, true, 'the profile says function calling because the record lists functions');
  assert.equal(g.profile.tools.hostedWebSearch, true, 'and search because the record lists googleSearch');
  assert.equal(g.profile.maxOutput, 32_000);
  assert.deepEqual(g.priceRows.map((r: any) => [r.field, r.from, r.to, r.changedOn]).sort(), [
    ['cached-input', 0.05, 0.10, '2027-01-01'], ['cached-input', null, 0.05, '2026-11-20'], ['input', 1, 2, '2027-01-01'], ['input', null, 1, '2026-11-20'], ['output', 5, 10, '2027-01-01'], ['output', null, 5, '2026-11-20'],
  ].sort(), 'the price log gets a row per rate and period, from the record');
  assert.equal(g.notice.answered, 1, 'the free-tier notice is asked once, for the free-and-paid record only (Argon is paid only)');
  assert.match(g.notice.prompts[0], /^This message uses your Gemini API key ending …5678.*Gemini 4 Testium has a free API tier\./s);
  assert.deepEqual(g.requestShape, { file: MISSING_TEST, provider: 'gemini', models: [G] }, 'REQUEST_SHAPE_TESTS lists the record\'s test');
  assert.deepEqual(g.registries, ['src/utils/bench/suites.ts', 'src/utils/bench/planIntent.ts', 'docs/TEST_DISPOSITION.md'], 'the brief points at test entries only, no src file');
});

proves({ claim, id: ID('m1.an_anthropic_model_written_once_appears_on_every_surface'), evidence: 'production-behavior', sourceRef: 'exactModelContracts record → integrationReport, modelSelectable, canonicalTextRates, exactTextPrice, CLAUDE_PRICING, FALLBACK_CLAUDE_CHAT, toolAllowedOnModel, PRICE_CHANGES, registriesToTouch (bundled copy)' }, () => {
  const a = P.anthropic;
  assert.deepEqual(a.gaps, ['test-not-registered'], `only the test is missing: ${a.gaps}`);
  assert.ok(a.selectable.length === 5 && a.selectable.every(([, ok]: [string, boolean]) => ok), `selectable on every chat surface: ${JSON.stringify(a.selectable)}`);
  assert.deepEqual(a.canonical, { input: 3, output: 15, cachedInput: 0.30 }, 'canonicalTextRates is the record\'s');
  assert.deepEqual(a.exact, { input: 3, output: 15, cachedInput: 0.30 }, 'so is exactTextPrice');
  assert.deepEqual(a.claudePricing, [3, 15], 'the Claude price table has the record\'s row (was a hand mirror)');
  assert.ok(a.roster && a.roster.label === 'Claude Testium 1' && a.roster.blurb === 'Made-up test model' && a.roster.context === 1_000_000, `the roster lists the record: ${JSON.stringify(a.roster)}`);
  assert.equal(a.toolSearch, true, 'tool search is allowed because the record lists it (the hand list is gone)');
  assert.deepEqual(a.priceRows.map((r: any) => [r.field, r.to, r.changedOn]).sort(), [['cached-input', 0.3, '2026-11-20'], ['input', 3, '2026-11-20'], ['output', 15, '2026-11-20']], 'the price log has a row per record rate');
  assert.deepEqual(a.registries, ['src/utils/bench/suites.ts', 'src/utils/bench/planIntent.ts', 'docs/TEST_DISPOSITION.md']);
});

proves({ claim, id: ID('m1.a_model_with_no_record_is_pointed_at_the_one_record_file'), evidence: 'production-behavior', sourceRef: 'modelIntegration.registriesFor (bundled copy: an id with no record)' }, () => {
  const r = P.recordless;
  assert.ok(r.gaps.length > 5 && r.gaps.includes('no-exact-contract') && r.gaps.includes('price-unresolved'), `a bare id has fact gaps: ${r.gaps}`);
  const srcFiles = r.registries.filter((f: string) => f.startsWith('src/') && !['src/utils/bench/suites.ts', 'src/utils/bench/planIntent.ts'].includes(f));
  assert.deepEqual(srcFiles, ['src/data/geminiArgonContract.ts'], `every fact gap points at the one record file: ${r.registries}`);
  assert.ok(r.registries.every((f: string) => f === 'src/data/geminiArgonContract.ts' || f.startsWith('tests/')), `plus test entries only: ${r.registries}`);
});

/* ── M2 · prices unchanged (hard-coded from d4f1356b, before Gate M) ──────────────────────────────────────────────────────────────── */
proves({ claim, id: ID('m2.every_price_that_moved_to_a_record_returns_the_same_numbers'), evidence: 'production-behavior', sourceRef: 'anthropic.CLAUDE_PRICING, openai.OPENAI_CHAT_PRICING / OPENAI_CACHED_INPUT_PRICING, types.CHAT_MODELS, exactPricing.canonicalTextRates / exactTextPrice' }, () => {
  /* [id, input, output] per 1M, as the removed hand mirrors held them */
  for (const [id, i, o] of [['claude-opus-5-5', 4, 20], ['claude-sonnet-5-5', 2, 10], ['claude-fable-5-2', 8, 40]] as const) {
    assert.deepEqual(CLAUDE_PRICING[id], [i, o], `CLAUDE_PRICING ${id}`);
    const c = canonicalTextRates('anthropic', id)!.rates; assert.deepEqual([c.input, c.output], [i, o], `canonicalTextRates ${id}`);
    for (const date of ['2026-11-30', '2026-12-01']) { const p = exactTextPrice('anthropic', id, { date })!; assert.deepEqual([p.input, p.output], [i, o], `exactTextPrice ${id} ${date}`); }
  }
  for (const [id, i, o, cached] of [['gpt-6.1-sol', 2, 10, 0.10], ['gpt-6.1-terra', 1, 5, 0.05], ['gpt-6-sol', 2, 10, 0.20], ['gpt-6-luna', 0.1, 0.5, 0.01]] as const) {
    assert.deepEqual(OPENAI_CHAT_PRICING[id], [i, o], `OPENAI_CHAT_PRICING ${id}`);
    assert.equal(OPENAI_CACHED_INPUT_PRICING[id], cached, `OPENAI_CACHED_INPUT_PRICING ${id}`);
    const c = canonicalTextRates('openai', id)!.rates; assert.deepEqual([c.input, c.output], [i, o], `canonicalTextRates ${id}`);
    for (const date of ['2026-11-30', '2026-12-01']) { const p = exactTextPrice('openai', id, { date })!; assert.deepEqual([p.input, p.output], [i, o], `exactTextPrice ${id} ${date}`); }
  }
  const grok = CHAT_MODELS.find(m => m.id === 'grok-4.7')!;
  assert.deepEqual([grok.inputPricePerM, grok.outputPricePerM, grok.cachedInputPricePerM], [2, 6, 0.50], 'grok-4.7 in the xAI picker');
  const gx = canonicalTextRates('xai', 'grok-4.7')!.rates; assert.deepEqual([gx.input, gx.output], [2, 6], 'canonicalTextRates grok-4.7');
  /* what a settled turn costs through the Claude table: 1M in, 1M out */
  assert.equal(claudeCost('claude-opus-5-5', 1_000_000, 1_000_000).cost, 24);
  assert.equal(claudeCost('claude-fable-5-2', 1_000_000, 1_000_000).cost, 48);
  /* Haiku 5.5 now has a row in the table; it prices from the same contract as before ($0.10 / $0.50, cache read $0.01) */
  const h = claudeCost('claude-haiku-5-5', 50_000, 10_000, { cacheRead: 20_000, cacheCreation: 10_000 });
  assert.equal(h.unknown, undefined, 'Haiku 5.5 is priced');
  assert.ok(Math.abs(h.cost - ((20_000 * 0.10 + 20_000 * 0.01 + 10_000 * 0.125 + 10_000 * 0.50) / 1_000_000)) < 1e-12, `Haiku 5.5 cost (under its 100K long-context line): ${h.cost}`);
  /* Gemini 4: the rows, dated steps and Argon's grounding, as geminiPricing.ts held them */
  const rate = (input: number, output: number, cache: number) => ({ input, output, cache, storagePerMTokHour: 0 });
  const steps = [{ until: '2026-11-30', rates: rate(2, 10, 0.10) }, { from: '2026-12-01', rates: rate(4, 20, 0.20) }];
  assert.deepEqual(GEMINI_TEXT_PRICING.find(r => r.model === 'gemini-4-argon'), { model: 'gemini-4-argon', label: 'Gemini 4 Argon', lifecycle: 'active', verifiedOn: '2026-10-15', cacheMode: 'implicit-only', grounding: { freePromptsPerMonth: 5000, per1kQueriesUsd: 14, sharedAcross: 'Gemini 3 and newer' }, periods: steps });
  assert.deepEqual(GEMINI_TEXT_PRICING.find(r => r.model === 'gemini-4-carbon'), { model: 'gemini-4-carbon', label: 'Gemini 4 Carbon', lifecycle: 'active', verifiedOn: '2026-11-12', cacheMode: 'implicit-only', periods: steps });
  assert.deepEqual(GEMINI_TEXT_PRICING.find(r => r.model === 'gemini-4-hydrogen'), { model: 'gemini-4-hydrogen', label: 'Gemini 4 Hydrogen', lifecycle: 'active', verifiedOn: '2026-11-12', cacheMode: 'implicit-only', periods: [{ rates: rate(1.50, 7.50, 0.075) }] });
  assert.equal(geminiTextPricing('gemini-4-carbon')!.grounding, undefined, 'Carbon has no grounding price: a grounded estimate stays Unknown');
  for (const [id, before, after] of [['gemini-4-argon', [2, 10, 0.10], [4, 20, 0.20]], ['gemini-4-carbon', [2, 10, 0.10], [4, 20, 0.20]], ['gemini-4-hydrogen', [1.5, 7.5, 0.075], [1.5, 7.5, 0.075]]] as const) {
    for (const [date, want] of [['2026-11-30', before], ['2026-12-01', after]] as const) {
      const p = exactTextPrice('gemini', id, { date })!; assert.deepEqual([p.input, p.output, p.cachedInput], want, `exactTextPrice ${id} on ${date}`);
    }
  }
  const hy = canonicalTextRates('gemini', 'gemini-4-hydrogen')!.rates; assert.deepEqual([hy.input, hy.output], [1.5, 7.5], 'canonicalTextRates gemini-4-hydrogen (a flat price: no date)');
});

/* ── M3 · what holds "Mark ready" back ─────────────────────────────────────────────────────────────────────────────────────────── */
/* v6.8.8.12 s3 (A2, rule 19): a chat model is marked ready once what it cannot be wired without is known. A field its wire sends that
   nobody published (structured output) no longer holds it back; it stays on the card as optional and the brief asks the builder. */
proves({ claim, id: ID('m3.only_what_wiring_needs_holds_mark_ready_back'), evidence: 'production-behavior', sourceRef: 'modelIntake.readinessMissing / markReady / intakeStage / stageSentence / factTable ← updatePacketFact' }, () => {
  __resetDiscoveriesForTests(); __resetIntakeForTests();
  const m = { provider: 'gemini', model: 'gemini-4-madeup-ready' } as const;
  const packet = learnAndIntegrate({ provider: 'gemini', model: m.model, firstSeenAt: 1 } as never);
  assert.ok(sentFields('gemini').some(x => x.field === ('tools.structuredOutput' as never)), 'the Gemini Interactions wire sends response_format, so structured output is a sent field');
  const NUMBERS: Partial<Record<string, number>> = { 'pricing.input': 1, 'pricing.output': 5, 'pricing.cachedInput': 0.1, 'limits.context': 1_000_000, 'limits.maxOutput': 64_000 };
  const set = (f: PacketField) => updatePacketFact(packet.id, f, { value: NUMBERS[f] ?? true, status: 'known', by: 'ty', source: 'ai.google.dev, 3 Dec' } as never);
  for (const f of PACKET_FIELDS) if (f !== 'tools.structuredOutput' && f !== 'limits.context') set(f);
  assert.deepEqual(readinessMissing(m), ['Context window'], 'an essential is named');
  markReady(m);
  assert.notEqual(intakeStage(m), 3, 'marked ready, but not Ready to wire in while an essential is unknown');
  assert.match(stageSentence(m), /Still needed before Mark ready: context window\./);
  set('limits.context');
  assert.deepEqual(essentialsMissing(m), []); assert.deepEqual(readinessMissing(m), [], 'the unpublished sent field holds nothing back');
  assert.equal(intakeStage(m), 3, 'known and marked: Ready to wire in');
  const row = factTable(m).flatMap(g => g.rows).find(r => r.field === 'tools.structuredOutput')!;
  assert.equal(row.state, 'optional', 'still on the card to fill in');
  assert.match(integrationBrief(m), /- Structured output: NOT KNOWN YET · sent as response_format/, 'and the builder is asked for it');
  __resetIntakeForTests(); assert.notEqual(intakeStage(m), 3, 'known but not marked ready: not stage 3');
  __resetDiscoveriesForTests(); __resetIntakeForTests();
});

/* ── M4 · Q11: a done model's failure lines are not sent to the repair ───────────────────────────────────────────────────────────── */
const DONE = 'gemini-4-done', OPEN = 'gemini-4-open';
const F_DONE = 'tests/provider-wire/done.ts', F_OPEN = 'tests/provider-wire/open.ts', F_SHARED = 'src/data/shared.ts', F_ONLY_DROPPED = 'src/data/onlydropped.ts', F_ALL_DROPPED = 'tests/provider-wire/alldropped.ts';
const L_DONE = `${F_DONE}: expected ${DONE} body to equal x`, L_OPEN = `${F_OPEN}: ${OPEN} body is wrong`, L_NONE = `${F_SHARED}(1,1): error TS2322: Type 'string' is not assignable to type 'number'.`;
const L_ONLY_DROPPED = `${F_ONLY_DROPPED}(2,2): error TS2304: ${DONE} is not defined`, L_BOTH = `${F_OPEN}: ${OPEN} and ${DONE} disagree on the cap`, L_ALL_DROPPED = `${F_ALL_DROPPED}: ${DONE} cached rate wrong`;
const changeOf = (paths: string[]): CodeChangeRecord => ({ files: paths.map(p => `+ ${p}`), diffText: paths.map(p => unifiedDiff(p, '', `export const touched = '${p}';\n`)).join('\n'), repairs: 1, revision: 1 } as unknown as CodeChangeRecord);
const outcomes: ModelOutcome[] = [{ provider: 'gemini', model: DONE, state: 'wired', why: 'x' }, { provider: 'gemini', model: OPEN, state: 'open', why: 'its request-shape test failed on CI' }];
const failures: CiFailures = { sha: 'a1b2c3d4e5f60718293a4b5c6d7e8f9012345678', failed: [
  { id: 'ci-model-integration', code: 'MODEL_TEST_FAILED', lines: [L_DONE, L_OPEN, L_NONE, L_ONLY_DROPPED, L_BOTH], files: [F_DONE, F_OPEN, F_SHARED, F_ONLY_DROPPED] },
  { id: 'ci-quick-lane', code: 'TESTS_FAILED', lines: [L_ALL_DROPPED], files: [F_ALL_DROPPED] },
], stopped: [] };
const touched = [F_DONE, F_OPEN, F_SHARED, F_ONLY_DROPPED, F_ALL_DROPPED];

proves({ claim, id: ID('m4.q11_a_line_naming_only_a_done_model_is_left_out_and_counted'), evidence: 'production-behavior', sourceRef: 'hubCodeJob.ciRepairEvidence (models)' }, () => {
  const prompt = ciRepairEvidence(changeOf(touched), failures, [], ciFailureText, outcomes);
  assert.ok(!prompt.includes(L_DONE) && !prompt.includes(L_ONLY_DROPPED) && !prompt.includes(L_ALL_DROPPED), 'lines that name only the done model are not in the prompt');
  assert.ok(prompt.includes(L_OPEN), 'a line naming the open model stays');
  assert.ok(prompt.includes(L_NONE), 'a line naming no model stays');
  assert.ok(prompt.includes(L_BOTH), 'a line naming the open model and the done one stays');
  assert.ok(prompt.includes('Not shown: 3 failure lines about models that are done.'), `the dropped lines are counted: ${prompt}`);
  assert.ok(!prompt.includes('ci-quick-lane'), 'a check left with no line is not listed');
  assert.ok(prompt.includes('ci-model-integration'), 'a check with lines left is');
  const shown = /```diff\n([\s\S]*?)\n```/.exec(prompt)?.[1] ?? assert.fail('the prompt has a diff section');
  for (const f of [F_OPEN, F_SHARED]) assert.ok(shown.includes(`+++ b/${f}`), `the diff shows ${f}`);
  for (const f of [F_DONE, F_ONLY_DROPPED, F_ALL_DROPPED]) assert.ok(!shown.includes(`+++ b/${f}`), `a file only a dropped line named is not shown: ${f}`);
  assert.ok(prompt.includes(`Other files this change touches (not named by a failing check; read one only if the fix needs it): ${F_DONE}, ${F_ONLY_DROPPED}, ${F_ALL_DROPPED}.`), 'those files are named by path only');
  /* one dropped line is "line", not "lines"; nothing dropped, nothing said */
  const one = ciRepairEvidence(changeOf(touched), { ...failures, failed: [{ ...failures.failed[0], lines: [L_DONE, L_OPEN], files: [F_DONE, F_OPEN] }] }, [], ciFailureText, outcomes);
  assert.ok(one.includes('Not shown: 1 failure line about models that are done.'));
  const none = ciRepairEvidence(changeOf(touched), { ...failures, failed: [{ ...failures.failed[0], lines: [L_OPEN, L_NONE], files: [F_OPEN, F_SHARED] }] }, [], ciFailureText, outcomes);
  assert.ok(!none.includes('Not shown:'), 'no done model\'s line, nothing dropped');
  /* nothing is done: every line stays */
  const open2: ModelOutcome[] = outcomes.map(o => ({ ...o, state: 'open' as const }));
  const all = ciRepairEvidence(changeOf(touched), failures, [], ciFailureText, open2);
  assert.ok([L_DONE, L_OPEN, L_NONE, L_ONLY_DROPPED, L_BOTH, L_ALL_DROPPED].every(l => all.includes(l)) && !all.includes('Not shown:'), 'with no model done every line is sent');
});

/* ── M5 · the brief and the registries ───────────────────────────────────────────────────────────────────────────────────────────────── */
proves({ claim, id: ID('m5.the_brief_names_the_one_record_file_and_says_not_to_edit_the_rest_by_hand'), evidence: 'production-behavior', sourceRef: 'modelIntake.integrationBrief / registriesToTouch ← modelIntegration.registriesFor' }, () => {
  const bare = { provider: 'gemini', model: 'gemini-4-unwired-fixture', label: 'Gemini 4 Unwired' } as const;
  const brief = integrationBrief(bare);
  assert.ok(brief.includes('Write the model ONCE, as one record in `src/data/geminiArgonContract.ts`'), 'the brief names the Gemini record file');
  assert.match(brief, /do not edit them by hand/, 'and says the places that read it are not edited by hand');
  assert.ok(!/`src\/data\/geminiPricing\.ts`|`src\/utils\/modelCapabilities\.ts`|`src\/data\/geminiProfiles\.ts`/.test(brief.split('## Registries to touch')[1].split('## Squad')[0]), 'the registries section no longer lists the derived files');
  const anthropic = integrationBrief({ provider: 'anthropic', model: 'claude-unwired-fixture', label: 'Claude Unwired' });
  assert.ok(anthropic.includes('as one record in `src/data/exactModelContracts.ts`'), 'an Anthropic model is pointed at its record file');
  const files = (m: { provider: 'gemini' | 'anthropic'; model: string }) => registriesToTouch(m).map(r => /^`([^`]+)`/.exec(r)![1]);
  const g = files(bare);
  assert.equal(g.filter(f => f === 'src/data/geminiArgonContract.ts').length, 1, `the record file is listed once: ${g}`);
  assert.deepEqual(g.filter(f => f.startsWith('src/') && !f.startsWith('src/utils/bench/')), ['src/data/geminiArgonContract.ts'], 'it is the only source file');
  assert.ok(g.includes('tests/provider-wire/'), 'the test is still written');
  const a = files({ provider: 'anthropic', model: 'claude-unwired-fixture' });
  assert.equal(a.filter(f => f === 'src/data/exactModelContracts.ts').length, 1);
  assert.deepEqual(a.filter(f => f.startsWith('src/') && !f.startsWith('src/utils/bench/')), ['src/data/exactModelContracts.ts']);
  /* a provider with no records keeps its own list */
  const kimi = integrationBrief({ provider: 'kimi', model: 'kimi-unwired-fixture', label: 'Kimi Unwired' });
  assert.ok(!kimi.includes('Write the model ONCE'), 'a provider with no records is not told to write one');
});

finishEvidenceSuite();
