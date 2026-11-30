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
  REQUEST_SHAPE_TESTS, CHAT_SURFACES, COMPLETENESS_TEST, type IntegrationGap,
} from '../../src/utils/modelIntegration';
import { INTEGRATION_GRANDFATHER } from '../../src/data/integrationGrandfather';
import { proves, finishEvidenceSuite } from '../support/evidence';

seedIncumbentProfiles(hubIncumbentCatalogs({ gpt: OPENAI_CHAT_FALLBACK, kimi: FALLBACK_KIMI_CHAT, gemini: FALLBACK_CHAT, anthropic: FALLBACK_CLAUDE_CHAT }));
const NOW = Date.parse('2026-11-30T12:00:00Z');
const roster = staticHubRoster();

proves({ claim: 'v6884.gate_d', id: 'v6884.d1.every_model_complete_or_grandfathered', evidence: 'production-behavior', sourceRef: 'modelIntegration.integrationGaps over hubRoster.staticHubRoster, against integrationGrandfather' }, () => {
  assert.ok(roster.length >= 35, `the real roster (${roster.length})`);
  const problems: string[] = [];
  const seen = new Set<string>();
  for (const r of roster) {
    const key = `${r.provider}:${r.model}`; seen.add(key);
    const gaps = integrationGaps(r.provider, r.model, NOW);
    const listed = INTEGRATION_GRANDFATHER[key];
    if (!gaps.length) { if (listed) problems.push(`${key}: has zero gaps now; remove it from the grandfather file (shrink-only)`); continue; }
    if (!listed) { problems.push(`${key}: has gaps (${gaps.join(', ')}) and is not grandfathered; a new model must have zero gaps`); continue; }
    const added = gaps.filter(g => !listed.includes(g));
    const closed = listed.filter(g => !gaps.includes(g));
    if (added.length) problems.push(`${key}: new gap ${added.join(', ')} (not in the grandfather file)`);
    if (closed.length) problems.push(`${key}: ${closed.join(', ')} is closed now; remove it from the grandfather file (shrink-only)`);
  }
  for (const key of Object.keys(INTEGRATION_GRANDFATHER)) if (!seen.has(key)) problems.push(`${key}: grandfathered but not on the roster; remove it from the grandfather file (shrink-only)`);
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
      assert.ok(text.includes(id), `${t.file} names ${id}`);
      assert.equal(provenByTests(t.provider, id), true, `${t.file} is registered, so ${id} is proven by tests`);
      assert.deepEqual(requestShapeTestFor(t.provider, id)?.file, t.file);
    }
  }
  assert.ok(existsSync(COMPLETENESS_TEST) && COMPLETENESS_TEST === 'tests/exact-models/v6884-integration-gaps.ts', 'the completeness test is this file');
  assert.equal(provenByTests('openai', 'gpt-9-unwired'), false, 'an id with no entry is not proven');
});

proves({ claim: 'v6884.gate_d', id: 'v6884.d1.carbon_and_hydrogen_disagree_listed_not_fixed', evidence: 'production-behavior', sourceRef: 'integrationGaps contract-profile-disagree:functionCalling for Carbon and Hydrogen, listed in the grandfather file' }, () => {
  for (const id of ['gemini-4-carbon', 'gemini-4-hydrogen']) {
    const gaps = integrationGaps('gemini', id, NOW);
    assert.ok(gaps.includes('contract-profile-disagree:functionCalling'), `${id}: ${gaps.join(', ')}`);
    assert.ok(INTEGRATION_GRANDFATHER[`gemini:${id}`].includes('contract-profile-disagree:functionCalling'), `${id} is listed, not fixed`);
  }
});

proves({ claim: 'v6884.gate_d', id: 'v6884.d1.bare_neon_names_what_is_missing', evidence: 'production-behavior', sourceRef: 'integrationGaps for a bare gemini-4-neon (Ty\'s Hub job integrates it; never added here)' }, () => {
  const gaps = integrationGaps('gemini', 'gemini-4-neon', NOW);
  for (const g of ['no-exact-contract', 'control-on-fallthrough:temperature', 'price-unresolved', 'not-selectable:compare', 'name-rule-missing:src/utils/gemini.ts', 'no-request-shape-test'] as IntegrationGap[]) assert.ok(gaps.includes(g), `${g} in ${gaps.join(', ')}`);
  assert.ok(!roster.some(r => r.model === 'gemini-4-neon'), 'Neon is on no roster');
  assert.equal(INTEGRATION_GRANDFATHER['gemini:gemini-4-neon'], undefined, 'and is not grandfathered');
  assert.ok(!REQUEST_SHAPE_TESTS.some(t => t.models.includes('gemini-4-neon')), 'and has no test entry');
});

proves({ claim: 'v6884.gate_d', id: 'v6884.d1.the_two_finished_models_have_zero_gaps', evidence: 'production-behavior', sourceRef: 'integrationGaps for claude-fable-5-2 and gpt-6.1-terra' }, () => {
  assert.deepEqual(integrationGaps('anthropic', 'claude-fable-5-2', NOW), []);
  assert.deepEqual(integrationGaps('openai', 'gpt-6.1-terra', NOW), []);
  assert.equal(INTEGRATION_GRANDFATHER['anthropic:claude-fable-5-2'], undefined);
  assert.equal(INTEGRATION_GRANDFATHER['openai:gpt-6.1-terra'], undefined);
});

proves({ claim: 'v6884.gate_d', id: 'v6884.d1.compare_is_a_chat_surface', evidence: 'production-behavior', sourceRef: 'modelIntegration.CHAT_SURFACES' }, () => {
  assert.deepEqual([...CHAT_SURFACES], ['interact', 'projects', 'roundtable', 'hub', 'squad', 'compare']);
});

proves({ claim: 'v6884.gate_d', id: 'v6884.d1.acceptance_lines_are_bounded_and_end_on_the_test', evidence: 'production-behavior', sourceRef: 'modelIntegration.acceptanceLines' }, () => {
  const gaps = integrationGaps('gemini', 'gemini-4-neon', NOW);
  const lines = acceptanceLines(gaps, 'Gemini 4 Neon', 'gemini-4-neon');
  assert.ok(lines.length <= 12, `${lines.length} lines`);
  assert.match(lines.at(-1)!, new RegExp(`${COMPLETENESS_TEST.replace(/[.]/g, '\\.')}.*gemini-4-neon.*zero integration gaps`));
  const surfaceLines = lines.filter(l => /can be chosen in/.test(l));
  assert.equal(surfaceLines.length, 1, 'the surfaces are one line');
  for (const word of ['Interact', 'Projects', 'Roundtable', 'the Hub', 'Squad', 'Compare']) assert.ok(surfaceLines[0].includes(word), `${word} in the surfaces line`);
  assert.equal(lines.filter(l => l.includes(COMPLETENESS_TEST)).length, 1, 'the completeness line is there once');
  // more gaps than the limit: still at most 12, still ends on the test
  const many = Array.from({ length: 30 }, (_, i) => `name-rule-missing:src/f${i}.ts` as IntegrationGap);
  const capped = acceptanceLines(many, 'X', 'x-1');
  assert.equal(capped.length, 12); assert.match(capped.at(-1)!, /completeness test/);
  assert.deepEqual(acceptanceLines([], 'X', 'x-1').length, 1, 'zero gaps: only the completeness line');
});

proves({ claim: 'v6884.gate_d', id: 'v6884.d1.registries_are_derived_from_the_gaps', evidence: 'production-behavior', sourceRef: 'modelIntegration.registriesFor' }, () => {
  assert.deepEqual(registriesFor('openai', []), [], 'no gaps, nothing to touch');
  const gem = registriesFor('gemini', integrationGaps('gemini', 'gemini-4-neon', NOW)).join('\n');
  for (const f of ['src/data/geminiArgonContract.ts', 'src/data/geminiPricing.ts', 'src/utils/modelCapabilities.ts', 'src/utils/gemini.ts', 'src/data/priceChangeLog.ts', 'src/utils/hubRoster.ts', 'tests/provider-wire/', 'src/utils/modelIntegration.ts']) assert.ok(gem.includes(`\`${f}\``), `Gemini: ${f}`);
  assert.ok(!gem.includes('exactModelContracts'), 'Gemini does not point at the other providers\' contract file');
  const oa = registriesFor('openai', ['no-exact-contract', 'price-unresolved']).join('\n');
  assert.ok(oa.includes('src/data/exactModelContracts.ts') && oa.includes('src/utils/pricingRegistry.ts') && !oa.includes('geminiPricing'));
  assert.deepEqual(registriesFor('openai', ['no-price-log-row']), [registriesFor('openai', ['no-price-log-row'])[0]]);
  assert.match(registriesFor('openai', ['no-price-log-row'])[0], /^`src\/data\/priceChangeLog\.ts`/);
  // each file once, and only what the gaps name
  const twice = registriesFor('openai', ['no-price-log-row', 'price-restated-mismatch:input', 'price-restated-mismatch:output']);
  assert.equal(twice.length, 1);
  assert.deepEqual(registriesFor('gemini', ['name-rule-missing:src/utils/gemini.ts']).map(s => s.split('`')[1]), ['src/utils/gemini.ts']);
  assert.ok(registriesFor('openai', ['no-request-shape-test']).some(s => s.includes('src/utils/modelIntegration.ts')));
  const reg = registriesFor('openai', ['test-not-registered']).map(s => s.split('`')[1]);
  assert.deepEqual(reg, ['src/utils/bench/suites.ts', 'src/utils/bench/planIntent.ts', 'docs/TEST_DISPOSITION.md'], 'an unregistered test points at the three places that register it');
});

proves({ claim: 'v6884.gate_d', id: 'v6884.d1.generative_ids_report_unchecked_not_a_contract_gap', evidence: 'production-behavior', sourceRef: 'integrationReport for a non-chat id' }, () => {
  const r = integrationReport('openai', 'gpt-image-9', NOW);
  assert.ok(r.unchecked.length > 0 && r.unchecked.some(u => /contract/.test(u)), `unchecked: ${r.unchecked.join('; ')}`);
  assert.ok(!r.gaps.includes('no-exact-contract'), 'no contract gap for a class with no contract shape yet');
  assert.ok(!r.gaps.some(g => g.startsWith('not-selectable') || g === 'no-request-shape-test'));
  const chat = integrationReport('openai', 'gpt-6.1-terra', NOW);
  assert.deepEqual(chat.unchecked, [], 'a chat model has nothing unchecked');
});

proves({ claim: 'v6884.gate_d', id: 'v6884.d1.gap_sentences_are_plain_words', evidence: 'production-behavior', sourceRef: 'modelIntegration.gapSentence' }, () => {
  for (const g of integrationGaps('gemini', 'gemini-4-neon', NOW)) {
    const s = gapSentence(g, 'Gemini 4 Neon');
    assert.notEqual(s, g, `${g} has a sentence`);
    assert.ok(s.includes('Gemini 4 Neon') || /src\//.test(s), s);
    assert.ok(!/undefined|\[object/.test(s), s);
  }
  assert.match(gapSentence('not-selectable:squad', 'It'), /Squad/);
  assert.match(gapSentence('name-rule-missing:src/utils/gemini.ts', 'It'), /src\/utils\/gemini\.ts names It/);
});

finishEvidenceSuite();
