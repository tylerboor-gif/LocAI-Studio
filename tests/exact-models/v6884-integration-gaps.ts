// v6.8.8.4 Gate D1 — THE COMPLETENESS TEST: "integrated" means zero gaps, read from the registries.
// Every model on the Hub roster has zero integration gaps (src/utils/modelIntegration.ts) or has exactly the gaps listed for it in the
// shrink-only grandfather file (src/data/integrationGrandfather.ts). Never run against a provider: $0. Dates are fixed (price log in effect).
import '../support/fixtures';
import { strict as assert } from 'node:assert';
import { existsSync, readFileSync } from 'node:fs';
import { staticHubRoster } from '../../src/utils/hubRoster';
import { seedIncumbentProfiles, hubIncumbentCatalogs } from '../../src/utils/incumbentProfiles';
import { OPENAI_CHAT_FALLBACK } from '../../src/utils/openai';
import { FALLBACK_CHAT } from '../../src/utils/gemini';
import { FALLBACK_CLAUDE_CHAT } from '../../src/utils/anthropic';
import { FALLBACK_KIMI_CHAT } from '../../src/utils/kimi';
import {
  integrationGaps, integrationReport, gapSentence, registriesFor, acceptanceLines, provenByTests, requestShapeTestFor,
  completenessProblems, registeredTest, REQUEST_SHAPE_TESTS, CHAT_SURFACES, COMPLETENESS_TEST, type IntegrationGap, type CompletenessWorld,
} from '../../src/utils/modelIntegration';
import { profileFor } from '../../src/utils/modelProfile';
import { geminiExact } from '../../src/data/geminiArgonContract';
import { generativeContractFor } from '../../src/data/generativeModelContracts';
import { XAI_VIDEO_LITE } from '../../src/data/xaiVideoContracts';
import { INTEGRATION_GRANDFATHER } from '../../src/data/integrationGrandfather';
import { proves, finishEvidenceSuite } from '../support/evidence';

seedIncumbentProfiles(hubIncumbentCatalogs({ gpt: OPENAI_CHAT_FALLBACK, kimi: FALLBACK_KIMI_CHAT, gemini: FALLBACK_CHAT, anthropic: FALLBACK_CLAUDE_CHAT }));
const NOW = Date.parse('2026-11-30T12:00:00Z');
const roster = staticHubRoster();
/* v6.8.8.4 Gate E (E2): a permanent unwired example no job will ever integrate. The real gemini-4-neon is Ty's integration job's model:
   when that job is correct, nothing here may turn red. The fixture has the same fourteen gaps bare Neon had. */
const FIXTURE = 'gemini-4-unwired-fixture';
const FIXTURE_GAPS: IntegrationGap[] = ['no-exact-contract', 'control-on-fallthrough:temperature', 'control-on-fallthrough:effort', 'price-unresolved', 'no-price-log-row',
  'not-selectable:interact', 'not-selectable:projects', 'not-selectable:roundtable', 'not-selectable:hub', 'not-selectable:squad',
  'name-rule-missing:src/utils/gemini.ts', 'name-rule-missing:src/utils/modelCapabilities.ts', 'name-rule-missing:src/utils/modelContract.ts', 'no-request-shape-test'];
const REAL_WORLD: CompletenessWorld = { roster, gapsOf: (p, id) => integrationGaps(p, id, NOW), grandfather: INTEGRATION_GRANDFATHER, requestShapeTests: REQUEST_SHAPE_TESTS, registered: registeredTest };

proves({ claim: 'v6884.gate_d', id: 'v6884.d1.every_model_complete_or_grandfathered', evidence: 'production-behavior', sourceRef: 'modelIntegration.completenessProblems over hubRoster.staticHubRoster, real gaps, integrationGrandfather, REQUEST_SHAPE_TESTS and registeredTest' }, () => {
  assert.ok(roster.length >= 35, `the real roster (${roster.length})`);
  const problems = completenessProblems(REAL_WORLD);
  assert.deepEqual(problems, [], problems.join('\n'));
});

proves({ claim: 'v6884.gate_d', id: 'v6884.d1.grandfather_lists_real_gaps_only', evidence: 'production-behavior', sourceRef: 'integrationGrandfather entries are gaps integrationGaps can name' }, () => {
  const codes = /^(no-exact-contract|control-on-(family-rule|fallthrough):(temperature|effort|thinking)|price-unresolved|price-restated-mismatch:(input|cached-input|output)|no-price-log-row|contract-profile-disagree:(functionCalling|hostedWebSearch)|not-selectable:\w+|name-rule-missing:.+|no-request-shape-test|test-not-registered)$/;
  for (const [key, gaps] of Object.entries(INTEGRATION_GRANDFATHER)) {
    assert.ok(gaps.length > 0, `${key} has at least one gap (an empty entry is removed)`);
    assert.equal(new Set(gaps).size, gaps.length, `${key}: no repeated gap`);
    for (const g of gaps) assert.match(g, codes, `${key}: ${g}`);
  }
  console.log(`grandfathered models: ${Object.keys(INTEGRATION_GRANDFATHER).length}`);
});

proves({ claim: 'v6884.gate_d', id: 'v6884.d1.request_shape_tests_exist_name_ids_and_are_registered', evidence: 'source-static', sourceRef: 'modelIntegration.REQUEST_SHAPE_TESTS files, ids and registration' }, () => {
  for (const t of REQUEST_SHAPE_TESTS) {
    assert.ok(existsSync(t.file), `${t.file} exists`);
    const text = readFileSync(t.file, 'utf8');
    for (const id of t.models) {
      /* Gate G: Imagine Video Lite's id moved into its record (generativeModelContracts.ts), and its test reads the id from the record's
         derived XAI_VIDEO_LITE.model. The proof is the same two-sided one: the test names the id literally, or it names it by reading the
         record whose model is exactly that id (the record exists, its model is the id, the derived export agrees, the test uses it). */
      const record = generativeContractFor(t.provider, id);
      const namesIt = text.includes(id) || (!!record && record.model === id && XAI_VIDEO_LITE.model === id && /XAI_VIDEO_LITE\.model/.test(text) && /xaiVideoContracts/.test(text));
      assert.ok(namesIt, `${t.file} names ${id}${record ? ' (literally, or through its generative record)' : ''}`);
      assert.equal(provenByTests(t.provider, id), true, `${t.file} is registered, so ${id} is proven by tests`);
      assert.deepEqual(requestShapeTestFor(t.provider, id)?.file, t.file);
    }
  }
  assert.ok(existsSync(COMPLETENESS_TEST) && COMPLETENESS_TEST === 'tests/exact-models/v6884-integration-gaps.ts', 'the completeness test is this file');
  assert.equal(provenByTests('openai', 'gpt-9-unwired'), false, 'an id with no entry is not proven');
});

proves({ claim: 'v6884.gate_d', id: 'v6884.d1.carbon_and_hydrogen_disagree_gap_tracks_the_disagreement', evidence: 'production-behavior', sourceRef: 'integrationGaps contract-profile-disagree:* for Carbon and Hydrogen, present exactly when profileFor and geminiExact disagree' }, () => {
  const say = (t: true | false | 'unknown') => (t === true ? 'supported' : t === false ? 'unsupported' : 'unknown');
  for (const id of ['gemini-4-carbon', 'gemini-4-hydrogen']) {
    const gem = geminiExact(id), profile = profileFor('gemini' as never, id);
    assert.ok(gem && profile, `${id} has a contract and a profile`);
    const gaps = integrationGaps('gemini', id, NOW);
    const fnDisagree = say(profile!.tools.functionCalling) !== (gem!.tools.includes('functions') ? 'supported' : 'unsupported');
    const webDisagree = say(profile!.tools.hostedWebSearch) !== (gem!.tools.includes('googleSearch') ? 'supported' : 'unsupported');
    assert.equal(gaps.includes('contract-profile-disagree:functionCalling'), fnDisagree, `${id} functionCalling gap iff disagreement: ${gaps.join(', ')}`);
    assert.equal(gaps.includes('contract-profile-disagree:hostedWebSearch'), webDisagree, `${id} hostedWebSearch gap iff disagreement: ${gaps.join(', ')}`);
  }
});

proves({ claim: 'v6884.gate_d', id: 'v6884.d1.unwired_fixture_names_what_is_missing', evidence: 'production-behavior', sourceRef: 'integrationGaps for the permanent unwired fixture gemini-4-unwired-fixture' }, () => {
  assert.deepEqual(integrationGaps('gemini', FIXTURE, NOW), FIXTURE_GAPS, 'the fixture has the fourteen gaps');
  assert.ok(!roster.some(r => r.model === FIXTURE), 'the fixture is on no roster');
  assert.equal(INTEGRATION_GRANDFATHER[`gemini:${FIXTURE}`], undefined, 'and is not grandfathered');
  assert.ok(!REQUEST_SHAPE_TESTS.some(t => t.models.includes(FIXTURE)), 'and has no test entry');
  assert.equal(requestShapeTestFor('gemini', FIXTURE), undefined);
});

proves({ claim: 'v6884.gate_d', id: 'v6884.e2.completeness_proof_before_after_and_one_wire_left_out', evidence: 'production-behavior', sourceRef: 'modelIntegration.completenessProblems on before, after and after-with-one-wire-left-out worlds' }, () => {
  const entry = { file: 'tests/provider-wire/gemini-argon-contract.ts', provider: 'gemini' as const, models: [FIXTURE] };
  assert.equal(registeredTest(entry.file), true, 'the pointed-at file is registered');
  assert.deepEqual(completenessProblems(REAL_WORLD), [], 'before: the real roster, the fixture not on it');
  const fixtureRow = { provider: 'gemini' as const, model: FIXTURE };
  const after = (left: IntegrationGap[]): CompletenessWorld => ({ ...REAL_WORLD, roster: [...roster, fixtureRow], gapsOf: (p, id) => (id === FIXTURE ? left : REAL_WORLD.gapsOf(p, id)), requestShapeTests: [...REQUEST_SHAPE_TESTS, entry] });
  assert.deepEqual(completenessProblems(after([])), [], 'after: zero gaps, roster entry and request-shape test present');
  for (const left of [['no-request-shape-test'], ['not-selectable:squad']] as IntegrationGap[][]) {
    const problems = completenessProblems(after(left));
    assert.equal(problems.length, 1, problems.join('\n'));
    assert.ok(problems[0].includes(`gemini:${FIXTURE}`) && problems[0].includes(left[0]), problems[0]);
  }
  const unregistered = completenessProblems({ ...after([]), requestShapeTests: [...REQUEST_SHAPE_TESTS, { ...entry, file: 'tests/provider-wire/not-a-registered-file.ts' }] });
  assert.ok(unregistered.some(p => p.includes('not-a-registered-file.ts')), 'an unregistered request-shape test is a problem');
  // real evidence: without Terra's own entry, Terra's only gap is the missing request-shape test
  const withoutTerra = REQUEST_SHAPE_TESTS.filter(t => !(t.provider === 'openai' && t.models.includes('gpt-6.1-terra')));
  assert.ok(withoutTerra.length < REQUEST_SHAPE_TESTS.length, 'Terra has an entry to remove');
  assert.deepEqual(integrationGaps('openai', 'gpt-6.1-terra', NOW, withoutTerra), ['no-request-shape-test']);
});

proves({ claim: 'v6884.gate_d', id: 'v6884.d1.the_two_finished_models_have_zero_gaps', evidence: 'production-behavior', sourceRef: 'integrationGaps for claude-fable-5-2 and gpt-6.1-terra' }, () => {
  assert.deepEqual(integrationGaps('anthropic', 'claude-fable-5-2', NOW), []);
  assert.deepEqual(integrationGaps('openai', 'gpt-6.1-terra', NOW), []);
  assert.equal(INTEGRATION_GRANDFATHER['anthropic:claude-fable-5-2'], undefined);
  assert.equal(INTEGRATION_GRANDFATHER['openai:gpt-6.1-terra'], undefined);
});

proves({ claim: 'v6884.gate_d', id: 'v6884.d1.gemini_4_neon_has_zero_gaps', evidence: 'production-behavior', sourceRef: 'integrationGaps for gemini-4-neon on and after its price date (Vercel AI Gateway, 2026-12-02)' }, () => {
  const NEON = 'gemini-4-neon', NEON_NOW = Date.parse('2026-12-03T12:00:00Z');
  assert.deepEqual(integrationGaps('gemini', NEON, NEON_NOW), [], 'Neon: zero integration gaps');
  assert.equal(INTEGRATION_GRANDFATHER[`gemini:${NEON}`], undefined, 'Neon is not grandfathered');
  assert.equal(provenByTests('gemini', NEON), true, 'Neon is proven by a registered request-shape test');
  assert.equal(requestShapeTestFor('gemini', NEON)?.file, 'tests/provider-wire/v6886-gemini-neon.ts');
  assert.ok(roster.some(r => r.provider === 'gemini' && r.model === NEON), 'Neon is on the Hub roster');
});

proves({ claim: 'v6884.gate_d', id: 'v6884.d1.the_chat_surfaces_are_the_five_live_ones', evidence: 'production-behavior', sourceRef: 'modelIntegration.CHAT_SURFACES' }, () => {
  assert.deepEqual([...CHAT_SURFACES], ['interact', 'projects', 'roundtable', 'hub', 'squad']);
});

proves({ claim: 'v6884.gate_d', id: 'v6884.d1.acceptance_lines_are_bounded_and_end_on_the_test', evidence: 'production-behavior', sourceRef: 'modelIntegration.acceptanceLines' }, () => {
  const lines = acceptanceLines(FIXTURE_GAPS, 'Gemini 4 Unwired Fixture', FIXTURE);
  assert.ok(lines.length <= 12, `${lines.length} lines`);
  assert.match(lines.at(-1)!, new RegExp(`${COMPLETENESS_TEST.replace(/[.]/g, '\\.')}.*${FIXTURE}.*zero integration gaps`));
  const surfaceLines = lines.filter(l => /can be chosen in/.test(l));
  assert.equal(surfaceLines.length, 1, 'the surfaces are one line');
  for (const word of ['Interact', 'Projects', 'Roundtable', 'the Hub', 'Squad']) assert.ok(surfaceLines[0].includes(word), `${word} in the surfaces line`);
  assert.ok(!surfaceLines[0].includes('Compare'), 'a retired surface is not asked for');
  assert.equal(lines.filter(l => l.includes(COMPLETENESS_TEST)).length, 1, 'the completeness line is there once');
  // more gaps than the limit: still at most 12, still ends on the test
  const many = Array.from({ length: 30 }, (_, i) => `name-rule-missing:src/f${i}.ts` as IntegrationGap);
  const capped = acceptanceLines(many, 'X', 'x-1');
  assert.equal(capped.length, 12); assert.match(capped.at(-1)!, /completeness test/);
  assert.deepEqual(acceptanceLines([], 'X', 'x-1').length, 1, 'zero gaps: only the completeness line');
});

proves({ claim: 'v6884.gate_d', id: 'v6884.d1.registries_are_derived_from_the_gaps', evidence: 'production-behavior', sourceRef: 'modelIntegration.registriesFor' }, () => {
  assert.deepEqual(registriesFor('openai', []), [], 'no gaps, nothing to touch');
  /* v6.8.8.5 session 4 (Gate M): a provider with model records (Gemini: geminiArgonContract.ts; Anthropic, OpenAI, xAI: exactModelContracts.ts)
     closes every fact gap in the ONE record file, and the test's own path stays. The derived-per-gap mapping below is kept for a provider with no records (kimi). */
  const files = (provider: Parameters<typeof registriesFor>[0], gaps: IntegrationGap[]) => registriesFor(provider, gaps).map(s => s.split('`')[1]);
  assert.deepEqual(files('gemini', FIXTURE_GAPS), ['src/data/geminiArgonContract.ts', 'tests/provider-wire/'], 'Gemini: the record file once, then the test path (no pricing, capability, roster, profile, log or registry file by hand)');
  assert.deepEqual(files('openai', ['no-exact-contract', 'price-unresolved', 'no-price-log-row', 'price-restated-mismatch:input']), ['src/data/exactModelContracts.ts'], 'OpenAI: its record file once');
  assert.deepEqual(files('anthropic', ['no-exact-contract', 'name-rule-missing:src/utils/anthropic.ts', 'no-request-shape-test']), ['src/data/exactModelContracts.ts', 'tests/provider-wire/']);
  assert.deepEqual(files('gemini', ['name-rule-missing:src/utils/gemini.ts']), ['src/data/geminiArgonContract.ts'], 'a roster gap is closed in the record: gemini.ts is not edited by hand');
  assert.ok(!registriesFor('gemini', FIXTURE_GAPS).join('\n').includes('exactModelContracts'), 'Gemini does not point at the other providers\' contract file');
  /* a provider with no records keeps its per-gap files, each once */
  const kimi = registriesFor('kimi', ['no-exact-contract', 'price-unresolved']).join('\n');
  assert.ok(kimi.includes('src/data/exactModelContracts.ts') && kimi.includes('src/utils/pricingRegistry.ts') && !kimi.includes('geminiPricing'));
  assert.match(registriesFor('kimi', ['no-price-log-row'])[0], /^`src\/data\/priceChangeLog\.ts`/);
  const twice = registriesFor('kimi', ['no-price-log-row', 'price-restated-mismatch:input', 'price-restated-mismatch:output']);
  assert.equal(twice.length, 1);
  assert.deepEqual(registriesFor('kimi', ['name-rule-missing:src/utils/kimi.ts']).map(s => s.split('`')[1]), ['src/utils/kimi.ts']);
  assert.ok(registriesFor('kimi', ['no-request-shape-test']).some(s => s.includes('src/utils/modelIntegration.ts')));
  const reg = registriesFor('openai', ['test-not-registered']).map(s => s.split('`')[1]);
  assert.deepEqual(reg, ['src/utils/bench/suites.ts', 'src/utils/bench/planIntent.ts', 'docs/TEST_DISPOSITION.md'], 'an unregistered test points at the three places that register it');
});

proves({ claim: 'v6884.gate_d', id: 'v6884.d1.generative_ids_report_generative_gaps_and_unchecked_chat_checks', evidence: 'production-behavior', sourceRef: 'integrationReport for an image id (v6.8.8.5 Gate G: image and video models have their own checks)' }, () => {
  /* Gate G (rule 19): an image or video id is no longer "unchecked, no gaps". It has its own gaps (record, price, Generate, request-shape test)
     and says in words which chat checks do not apply. */
  const r = integrationReport('openai', 'gpt-image-9', NOW);
  assert.deepEqual(r.gaps, ['no-generative-record', 'price-unresolved', 'not-selectable:generate', 'no-request-shape-test'], 'a made-up image id: the four generative gaps, in order');
  assert.ok(r.unchecked.length > 0 && r.unchecked.some(u => /Exact chat contract/.test(u) && /not applicable/.test(u)), `unchecked: ${r.unchecked.join('; ')}`);
  assert.ok(!r.gaps.includes('no-exact-contract'), 'never a chat-contract gap for an image model');
  assert.ok(!r.gaps.some(g => /^(control-on|name-rule-missing|contract-profile|no-price-log-row)/.test(g) || (g.startsWith('not-selectable') && g !== 'not-selectable:generate')), 'no chat gap of any kind');
  const chat = integrationReport('openai', 'gpt-6.1-terra', NOW);
  assert.deepEqual(chat.unchecked, [], 'a chat model has nothing unchecked');
  /* the one real generative model has zero gaps */
  assert.deepEqual(integrationReport('xai', 'grok-imagine-video-1.5-lite', NOW).gaps, [], 'Imagine Video 1.5 Lite: zero gaps');
});

proves({ claim: 'v6884.gate_d', id: 'v6884.d1.gap_sentences_are_plain_words', evidence: 'production-behavior', sourceRef: 'modelIntegration.gapSentence' }, () => {
  for (const g of FIXTURE_GAPS) {
    const s = gapSentence(g, 'Gemini 4 Neon');
    assert.notEqual(s, g, `${g} has a sentence`);
    assert.ok(s.includes('Gemini 4 Neon') || /src\//.test(s), s);
    assert.ok(!/undefined|\[object/.test(s), s);
  }
  assert.match(gapSentence('not-selectable:squad', 'It'), /Squad/);
  assert.match(gapSentence('name-rule-missing:src/utils/gemini.ts', 'It'), /src\/utils\/gemini\.ts names It/);
});

finishEvidenceSuite();
