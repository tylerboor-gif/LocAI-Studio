// ── modelIntegration.ts (v6.8.8.4 Gate D1) — WHAT A MODEL STILL MISSES BEFORE IT IS "WIRED IN" ──
//
// One function names every gap between a model id and a whole integration (Ty's issue #45: contract, settings, price,
// surfaces, verification). The same list drives the New models page ("Wired in" means zero gaps), the acceptance lines of
// the "Integrate with the Hub" job, and the completeness test (tests read it against the shrink-only grandfather file
// src/data/integrationGrandfather.ts). It composes what exists; it keeps no list of its own except the request-shape
// tests below, which is the one record of which test covers which id.
//
// Gaps, by name:
//   no-exact-contract                      no exact contract (exactContractFor, geminiExact)
//   control-on-family-rule:<control>       temperature / effort / thinking decided by a LocAI family rule, not documented
//   control-on-fallthrough:<control>       no rule matched; the control is a pass-through default, not a fact
//   price-unresolved                       no resolved pricing authority (pricingAuthorityFor)
//   price-restated-mismatch:<field>        the price table and the price log's rate in effect today disagree
//   no-price-log-row                       the price log (src/data/priceChangeLog.ts) has no row for the model
//   contract-profile-disagree:<field>      the curated profile and the exact contract say different things
//   not-selectable:<surface>               a chat surface (Compare included) does not offer it
//   name-rule-missing:<file>               a hand-kept name list that a model of this kind must be on does not name it
//   no-request-shape-test                  no registered test sends this id through its real request builder
//   test-not-registered                    that test exists but is in no release manifest

import type { Provider } from './modelCapabilities';
import { temperatureFor, effortFor, thinkingFor, GEMINI_THINKING_MATRIX } from './modelCapabilities';
import { exactContractFor } from '../data/exactModelContracts';
import { geminiExact } from '../data/geminiArgonContract';
import { pricingAuthorityFor } from './modelDiscovery';
import { modelSelectable, type ModelSurface } from './hubRoster';
import { PRICE_CHANGES, type PriceChange } from '../data/priceChangeLog';
import { publishedTextPrices } from './pricingProvenance';
import { profileFor } from './modelProfile';
import { reasoningWithinCap } from './modelContract';
import { FALLBACK_CHAT } from './gemini';
import { OPENAI_CHAT_FALLBACK } from './openai';
import { FALLBACK_CLAUDE_CHAT } from './anthropic';
import { FALLBACK_KIMI_CHAT } from './kimi';
import { RELEASE_MANIFESTS, ALWAYS_ON_TESTS, MILESTONE_ONLY_TESTS } from './bench/suites';
import { isHubCandidate } from './modelDiscovery';
import { modelClassOf } from '../data/modelLifecycleRegistry';

export type Control = 'temperature' | 'effort' | 'thinking';
export type IntegrationGap =
  | 'no-exact-contract'
  | `control-on-family-rule:${Control}` | `control-on-fallthrough:${Control}`
  | 'price-unresolved' | `price-restated-mismatch:${PriceChange['field']}` | 'no-price-log-row'
  | `contract-profile-disagree:${'functionCalling' | 'hostedWebSearch'}`
  | `not-selectable:${ModelSurface}`
  | `name-rule-missing:${string}`
  | 'no-request-shape-test' | 'test-not-registered';

/** The chat surfaces a chat model must be selectable on: the five New models checked before, and Compare. */
export const CHAT_SURFACES: readonly ModelSurface[] = ['interact', 'projects', 'roundtable', 'hub', 'squad', 'compare'];

/** The one record of which test sends which ids through their real request builders (a request-shape test). The
 *  completeness test checks each file exists, names each id and is registered. An integration adds its id here. */
export const REQUEST_SHAPE_TESTS: ReadonlyArray<{ file: string; provider: Provider; models: readonly string[] }> = [
  { file: 'tests/exact-models/v687-fable52-terra-contracts.ts', provider: 'anthropic', models: ['claude-fable-5-2'] },
  { file: 'tests/exact-models/v687-fable52-terra-contracts.ts', provider: 'openai', models: ['gpt-6.1-terra'] },
  { file: 'tests/provider-wire/v6872-gemini-carbon-hydrogen.ts', provider: 'gemini', models: ['gemini-4-carbon', 'gemini-4-hydrogen'] },
  { file: 'tests/provider-wire/gemini-neon-request.ts', provider: 'gemini', models: ['gemini-4-neon'] },
  { file: 'tests/provider-wire/gemini-argon-contract.ts', provider: 'gemini', models: ['gemini-4-argon'] },
];
export type RequestShapeTests = typeof REQUEST_SHAPE_TESTS;
export const registeredTest = (file: string) => ALWAYS_ON_TESTS.includes(file) || MILESTONE_ONLY_TESTS.includes(file) || RELEASE_MANIFESTS.some(m => m.newRegressions.includes(file));
const registered = registeredTest;
export const requestShapeTestFor = (provider: Provider, id: string, tests: RequestShapeTests = REQUEST_SHAPE_TESTS) => tests.find(t => t.provider === provider && t.models.includes(id));
/** A model with a registered request-shape test: "proven by tests" on the New models page (was the hand-kept PROVEN_BY_TESTS). */
export const provenByTests = (provider: Provider, id: string) => { const t = requestShapeTestFor(provider, id); return !!t && registered(t.file); };

/** Hand-kept name lists a model of a provider must be on, as [file, ids]. Gemini 4's are the ones named in Gate D's reading. */
function nameLists(provider: Provider, id: string): Array<[string, boolean]> {
  const on = (list: ReadonlyArray<{ id: string }>) => list.some(m => m.id === id);
  if (provider === 'openai') return [['src/utils/openai.ts', on(OPENAI_CHAT_FALLBACK)]];
  if (provider === 'anthropic') return [['src/utils/anthropic.ts', on(FALLBACK_CLAUDE_CHAT)]];
  if (provider === 'kimi') return [['src/utils/kimi.ts', on(FALLBACK_KIMI_CHAT)]];
  if (provider === 'gemini') {
    const lists: Array<[string, boolean]> = [['src/utils/gemini.ts', on(FALLBACK_CHAT)]];
    // A Gemini 4 model takes thinking levels only, and Google's Interactions cap includes thought tokens: two lists name them.
    if (/^gemini-4-/.test(id)) lists.push(['src/utils/modelCapabilities.ts', id in GEMINI_THINKING_MATRIX], ['src/utils/modelContract.ts', reasoningWithinCap('gemini', id, '/v1beta/interactions') === 'documented']);
    return lists;
  }
  return [];
}

const today = (now: number) => new Date(now).toISOString().slice(0, 10);
const LOG_PROVIDER = (p: Provider) => (p === 'openai' ? 'gpt' : p);

export interface IntegrationReport {
  gaps: IntegrationGap[];
  /** What this function cannot check yet for the model's class (a generative model's contract is .5). */
  unchecked: string[];
}

/** Every gap for one model id, in a fixed order. Pure over LocAI's own registries (and `now` for the price log).
 *  `tests` is the request-shape record to read (the real one unless a caller asks what a different record would say). */
export function integrationReport(provider: Provider, id: string, now = Date.now(), tests: RequestShapeTests = REQUEST_SHAPE_TESTS): IntegrationReport {
  const gaps: IntegrationGap[] = [];
  const chat = isHubCandidate({ modelClass: modelClassOf(id) });
  if (!chat) {
    // Not a chat model (generative, audio): only its price is checked; its contract, controls, surfaces and tests are .5.
    if (!pricingAuthorityFor(provider, id).resolved) gaps.push('price-unresolved');
    return { gaps, unchecked: ['contract (this class of model has no contract shape yet; .5)', 'controls', 'surfaces', 'request-shape test'] };
  }
  const exact = exactContractFor(provider, id), gem = provider === 'gemini' ? geminiExact(id) : undefined;
  if (!exact && !gem) gaps.push('no-exact-contract');
  const bases: Array<[Control, string | undefined]> = [['temperature', temperatureFor(provider, id).basis], ['effort', effortFor(provider, id).basis], ['thinking', thinkingFor(provider, id).basis]];
  for (const [control, basis] of bases) if (basis === 'family-rule' || basis === 'fallthrough') gaps.push(`control-on-${basis}:${control}`);
  if (!pricingAuthorityFor(provider, id).resolved) gaps.push('price-unresolved');
  const rows = PRICE_CHANGES.filter(c => c.provider === LOG_PROVIDER(provider) && c.model === id);
  if (!rows.length) gaps.push('no-price-log-row');
  else {
    const table = publishedTextPrices([{ provider: LOG_PROVIDER(provider) as never, model: id }], now)[0];
    const rate: Record<PriceChange['field'], number | undefined> = { input: table?.inputPerM, 'cached-input': table?.cachedInputPerM, output: table?.outputPerM };
    for (const field of ['input', 'cached-input', 'output'] as const) {
      const inEffect = rows.filter(c => c.field === field && c.changedOn <= today(now)).sort((a, b) => a.changedOn.localeCompare(b.changedOn)).at(-1);
      if (inEffect && inEffect.to != null && rate[field] != null && Math.abs(inEffect.to - rate[field]!) > 1e-9) gaps.push(`price-restated-mismatch:${field}`);
    }
  }
  const profile = profileFor(provider as never, id);
  if (profile && (exact || gem)) {
    const fc = exact ? exact.functionCalling : gem!.tools.includes('functions') ? 'supported' : 'unsupported';
    const say = (t: true | false | 'unknown') => (t === true ? 'supported' : t === false ? 'unsupported' : 'unknown');
    if (fc !== 'unknown' && say(profile.tools.functionCalling) !== fc) gaps.push('contract-profile-disagree:functionCalling');
    const web = exact ? (exact.hostedTools === 'unknown' ? 'unknown' : exact.hostedTools.some(t => /search/i.test(t)) ? 'supported' : 'unsupported') : gem!.tools.includes('googleSearch') ? 'supported' : 'unsupported';
    if (web !== 'unknown' && say(profile.tools.hostedWebSearch) !== web) gaps.push('contract-profile-disagree:hostedWebSearch');
  }
  for (const surface of CHAT_SURFACES) if (!modelSelectable(provider, id, surface)) gaps.push(`not-selectable:${surface}`);
  for (const [file, ok] of nameLists(provider, id)) if (!ok) gaps.push(`name-rule-missing:${file}`);
  const test = requestShapeTestFor(provider, id, tests);
  if (!test) gaps.push('no-request-shape-test');
  else if (!registered(test.file)) gaps.push('test-not-registered');
  return { gaps, unchecked: [] };
}
export const integrationGaps = (provider: Provider, id: string, now = Date.now(), tests: RequestShapeTests = REQUEST_SHAPE_TESTS): IntegrationGap[] => integrationReport(provider, id, now, tests).gaps;

/** v6.8.8.4 Gate E (E2): what "complete" means, once, over any roster. Every model offered has zero gaps or exactly its
 *  grandfathered ones; the grandfather list only shrinks (a closed gap, or a model no longer offered, must be removed);
 *  every request-shape test is registered. The completeness test runs it on the real roster; the same function judges a
 *  roster before and after an integration, so wiring a model in can never turn it red unless that model has a gap. */
export interface CompletenessWorld {
  roster: ReadonlyArray<{ provider: Provider; model: string }>;
  gapsOf: (provider: Provider, id: string) => readonly IntegrationGap[];
  grandfather: Readonly<Record<string, readonly string[]>>;
  requestShapeTests: RequestShapeTests;
  registered: (file: string) => boolean;
}
export function completenessProblems(w: CompletenessWorld): string[] {
  const problems: string[] = [];
  const seen = new Set<string>();
  for (const r of w.roster) {
    const key = `${r.provider}:${r.model}`; seen.add(key);
    const gaps = w.gapsOf(r.provider, r.model);
    const listed = w.grandfather[key];
    if (!gaps.length) { if (listed) problems.push(`${key}: has zero gaps now; remove it from the grandfather file (shrink-only)`); continue; }
    if (!listed) { problems.push(`${key}: has gaps (${gaps.join(', ')}) and is not grandfathered; a new model must have zero gaps`); continue; }
    const added = gaps.filter(g => !listed.includes(g)), closed = listed.filter(g => !gaps.includes(g as IntegrationGap));
    if (added.length) problems.push(`${key}: new gap ${added.join(', ')} (not in the grandfather file)`);
    if (closed.length) problems.push(`${key}: ${closed.join(', ')} is closed now; remove it from the grandfather file (shrink-only)`);
  }
  for (const key of Object.keys(w.grandfather)) if (!seen.has(key)) problems.push(`${key}: grandfathered but not on the roster; remove it from the grandfather file (shrink-only)`);
  for (const t of w.requestShapeTests) if (!w.registered(t.file)) problems.push(`${t.file}: a request-shape test that is not registered`);
  return problems;
}

/** One gap in plain words: an acceptance line for the integration job and a line on the New models card. */
export function gapSentence(gap: IntegrationGap, label = 'the model'): string {
  const [code, arg] = gap.split(':') as [string, string | undefined];
  const rest = gap.slice(code.length + 1), of = label === 'it' ? 'its' : `${label}'s`;
  switch (code) {
    case 'no-exact-contract': return `${label} has an exact contract (its id, limits, settings, tools and sources with dates).`;
    case 'control-on-family-rule': return `${of} ${arg} control comes from its own documented rule, not a family rule.`;
    case 'control-on-fallthrough': return `${of} ${arg} control is stated for this model, not a pass-through default.`;
    case 'price-unresolved': return `${label} has an exact price with its source and date.`;
    case 'price-restated-mismatch': return `The price table and the price log agree on ${of} ${arg} rate.`;
    case 'no-price-log-row': return `The price log has a row for each of ${of} rates, with its source.`;
    case 'contract-profile-disagree': return `${of} profile and its contract agree on ${arg}.`;
    case 'not-selectable': if (!arg) return gap; return `${label} can be chosen in ${arg === 'squad' ? 'Squad' : arg === 'hub' ? 'the Hub' : arg[0].toUpperCase() + arg.slice(1)}.`;
    case 'name-rule-missing': return `${rest} names ${label}.`;
    case 'no-request-shape-test': return `A test sends ${label} through its real request builder and checks the body, and is listed in REQUEST_SHAPE_TESTS (src/utils/modelIntegration.ts).`;
    case 'test-not-registered': return `${of} request-shape test is registered (a release manifest, its claims and TEST_DISPOSITION.md).`;
    default: return gap;
  }
}

/** The registries and files a model's gaps point at, per provider: the brief's "Registries to touch", derived, never kept by
 *  hand (Gate D1). In the order the gaps are found; each file once. */
export function registriesFor(provider: Provider, gaps: readonly IntegrationGap[]): string[] {
  const g = provider === 'gemini';
  const out: string[] = [];
  const add = (file: string, why: string) => { if (!out.some(o => o.startsWith(`\`${file}\``))) out.push(`\`${file}\` (${why})`); };
  for (const gap of gaps) {
    const [code, arg] = gap.split(':');
    if (code === 'no-exact-contract') add(g ? 'src/data/geminiArgonContract.ts' : 'src/data/exactModelContracts.ts', 'the exact contract');
    else if (code === 'control-on-family-rule' || code === 'control-on-fallthrough') add('src/utils/modelCapabilities.ts', `the ${arg} control this exact id allows`);
    else if (code === 'price-unresolved') add(g ? 'src/data/geminiPricing.ts' : 'src/utils/pricingRegistry.ts', 'the exact price, never a neighbour\'s');
    else if (code === 'price-restated-mismatch' || code === 'no-price-log-row') add('src/data/priceChangeLog.ts', 'a row per rate, with its source and date');
    else if (code === 'contract-profile-disagree') add(g ? 'src/data/geminiProfiles.ts' : 'src/utils/providerProfiles.ts', `the profile's ${arg}, as the contract says`);
    else if (code === 'not-selectable') { add('src/data/modelLifecycleRegistry.ts', 'lifecycle supported'); add('src/utils/hubRoster.ts', 'selectable on every chat surface, Compare included'); }
    else if (code === 'name-rule-missing') add(gap.slice(code.length + 1), 'a hand-kept list that must name it');
    else if (code === 'no-request-shape-test') { add('tests/provider-wire/', 'a request-shape test for this id'); add('src/utils/modelIntegration.ts', 'its REQUEST_SHAPE_TESTS entry'); }
    else if (code === 'test-not-registered') { add('src/utils/bench/suites.ts', 'the test in a release manifest'); add('src/utils/bench/planIntent.ts', 'its claims'); add('docs/TEST_DISPOSITION.md', 'its row'); }
  }
  return out;
}

/** The completeness test: every model offered with zero gaps or as grandfathered (src/data/integrationGrandfather.ts). */
export const COMPLETENESS_TEST = 'tests/exact-models/v6884-integration-gaps.ts';
/** Acceptance lines for an integration job, at most `max` (the brief's limit): one per gap, the chat surfaces as one line,
 *  and last, always, that the completeness test passes for this model. */
export function acceptanceLines(gaps: readonly IntegrationGap[], label: string, id: string, max = 12): string[] {
  const off = gaps.filter(g => g.startsWith('not-selectable:')).map(g => g.slice('not-selectable:'.length));
  const words = (s: string) => (s === 'hub' ? 'the Hub' : s === 'squad' ? 'Squad' : s[0].toUpperCase() + s.slice(1));
  const lines = gaps.filter(g => !g.startsWith('not-selectable:')).map(g => gapSentence(g, label));
  if (off.length) lines.splice(0, 0, `${label} can be chosen in ${off.map(words).join(', ').replace(/, ([^,]*)$/, ' and $1')}.`);
  const last = `The completeness test (${COMPLETENESS_TEST}) passes for ${id}: it has zero integration gaps.`;
  return [...lines.slice(0, max - 1), last];
}
