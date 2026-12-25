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
//   not-selectable:<surface>               a chat surface does not offer it
//   name-rule-missing:<file>               a hand-kept name list that a model of this kind must be on does not name it
//   no-request-shape-test                  no registered test sends this id through its real request builder
//   test-not-registered                    that test exists but is in no release manifest
//   no-generative-record                   an image or video model has no record in src/data/generativeModelContracts.ts
//
// v6.8.8.5 session 4 (Gate G): an image or video model is checked for what applies to it (its record, its price, its
// request-shape test, the Generate surface); the chat-only checks are said to be not applicable, in words.

import type { Provider } from './modelCapabilities';
import { temperatureFor, effortFor, thinkingFor, GEMINI_THINKING_MATRIX } from './modelCapabilities';
import { exactContractFor, EXACT_MODEL_CONTRACTS } from '../data/exactModelContracts';
import { geminiExact, GEMINI_EXACT_CONTRACTS } from '../data/geminiArgonContract';
import { pricingAuthorityFor } from './modelDiscovery';
import { modelSelectable, type ModelSurface } from './hubRoster';
import { PRICE_CHANGES, isStandardRow, type PriceChange } from '../data/priceChangeLog';
import { publishedTextPrices } from './pricingProvenance';
import { profileFor } from './modelProfile';
import { reasoningWithinCap } from './modelContract';
import { FALLBACK_CHAT } from './gemini';
import { OPENAI_CHAT_FALLBACK } from './openai';
import { FALLBACK_CLAUDE_CHAT } from './anthropic';
import { FALLBACK_KIMI_CHAT } from './kimi';
import { RELEASE_MANIFESTS, ALWAYS_ON_TESTS, MILESTONE_ONLY_TESTS } from './bench/suites';
import { isHubCandidate, modelClassFor } from './modelDiscovery';
import { MODEL_CATALOG_SOURCES } from './hubRoster';
import { GENERATIVE_MODEL_CONTRACTS, generativeContractFor } from '../data/generativeModelContracts';

export type Control = 'temperature' | 'effort' | 'thinking';
export type IntegrationGap =
  | 'no-exact-contract'
  | `control-on-family-rule:${Control}` | `control-on-fallthrough:${Control}`
  | 'price-unresolved' | `price-restated-mismatch:${PriceChange['field']}` | 'no-price-log-row'
  | `contract-profile-disagree:${'functionCalling' | 'hostedWebSearch'}`
  | `not-selectable:${ModelSurface}`
  | `name-rule-missing:${string}`
  | 'no-request-shape-test' | 'test-not-registered'
  | 'no-generative-record';

/** The chat surfaces a chat model must be selectable on. */
export const CHAT_SURFACES: readonly ModelSurface[] = ['interact', 'projects', 'roundtable', 'hub', 'squad'];

/** The one record of which test sends which ids through their real request builders (a request-shape test). The
 *  completeness test checks each file exists, names each id and is registered. An integration adds its id here. */
export const REQUEST_SHAPE_TESTS: ReadonlyArray<{ file: string; provider: Provider; models: readonly string[] }> = [
  { file: 'tests/exact-models/v687-fable52-terra-contracts.ts', provider: 'anthropic', models: ['claude-fable-5-2'] },
  { file: 'tests/exact-models/v687-fable52-terra-contracts.ts', provider: 'openai', models: ['gpt-6.1-terra'] },
  /* v6.8.8.10 s3 (Gate A1): Gemini Live 1 has no chat record (a realtime model: its price is its record, geminiPricing.ts
     GEMINI_LIVE_1_PRICING); its test builds the Live setup through the wire the broker locks into the token, and the
     page's request to the broker. */
  { file: 'tests/provider-wire/v68810-gemini-live-1.ts', provider: 'gemini', models: ['gemini-live-1'] },
  /* v6.8.8.13 s5 (Gate B2): GPT Live is billed by the minute (servicePricing.ts `openai.live.*`), so it has no chat record either. */
  { file: 'tests/provider-wire/v68813-s5-gpt-live.ts', provider: 'openai', models: ['gpt-live-1.2'] },
  /* v6.8.8.5 session 4 (Gate M): a model's record names its request-shape test (`requestShapeTest`). */
  ...EXACT_MODEL_CONTRACTS.flatMap(c => c.requestShapeTest ? [{ file: c.requestShapeTest, provider: c.provider as Provider, models: [c.model] }] : []),
  ...[...new Set(GEMINI_EXACT_CONTRACTS.flatMap(c => c.requestShapeTest ? [c.requestShapeTest] : []))].map(file => ({ file, provider: 'gemini' as Provider, models: GEMINI_EXACT_CONTRACTS.filter(c => c.requestShapeTest === file).map(c => c.id) })),
  /* v6.8.8.5 session 4 (Gate G): an image or video model's record names its request-shape test too. */
  ...GENERATIVE_MODEL_CONTRACTS.flatMap(c => c.requestShapeTest ? [{ file: c.requestShapeTest, provider: c.provider as Provider, models: [c.model] }] : []),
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
  /** In words, the checks that do not apply to (or cannot be made yet for) the model's class. Empty for a chat model. */
  unchecked: string[];
}
/** v6.8.8.5 session 4 (Gate G): the chat-only checks, as an image or video model's report says them. */
export const NOT_APPLICABLE_GENERATIVE: readonly string[] = [
  'Exact chat contract (context window, longest reply, tools): not applicable; an image or video model has its own record instead',
  'Temperature, effort and thinking controls: not applicable to an image or video model',
  'Price log rows: not applicable; its price per image or second is in its record',
  'Interact, Projects, Roundtable, the Hub and Squad: not applicable; it is offered in Generate',
  'Hand-kept chat model lists: not applicable',
];

/** Every gap for one model id, in a fixed order. Pure over LocAI's own registries (and `now` for the price log).
 *  `tests` is the request-shape record to read (the real one unless a caller asks what a different record would say). */
export function integrationReport(provider: Provider, id: string, now = Date.now(), tests: RequestShapeTests = REQUEST_SHAPE_TESTS): IntegrationReport {
  const gaps: IntegrationGap[] = [];
  /* Gate G: the class LocAI knows (its record, the provider's facts, then the name), not the name alone. */
  const cls = modelClassFor(provider, id);
  if (cls === 'image' || cls === 'video') {
    if (!generativeContractFor(provider, id)) gaps.push('no-generative-record');
    if (!pricingAuthorityFor(provider, id).resolved) gaps.push('price-unresolved');
    if (!modelSelectable(provider, id, 'generate')) gaps.push('not-selectable:generate');
    const test = requestShapeTestFor(provider, id, tests);
    if (!test) gaps.push('no-request-shape-test');
    else if (!registered(test.file)) gaps.push('test-not-registered');
    return { gaps, unchecked: [...NOT_APPLICABLE_GENERATIVE] };
  }
  if (!isHubCandidate({ modelClass: cls })) {
    // Audio and other kinds: only the price is checked; LocAI has no record shape for them yet.
    if (!pricingAuthorityFor(provider, id).resolved) gaps.push('price-unresolved');
    return { gaps, unchecked: ['its contract (LocAI has no record shape for this kind of model yet)', 'controls', 'surfaces', 'request-shape test'] };
  }
  const exact = exactContractFor(provider, id), gem = provider === 'gemini' ? geminiExact(id) : undefined;
  if (!exact && !gem) gaps.push('no-exact-contract');
  const bases: Array<[Control, string | undefined]> = [['temperature', temperatureFor(provider, id).basis], ['effort', effortFor(provider, id).basis], ['thinking', thinkingFor(provider, id).basis]];
  for (const [control, basis] of bases) if (basis === 'family-rule' || basis === 'fallthrough') gaps.push(`control-on-${basis}:${control}`);
  if (!pricingAuthorityFor(provider, id).resolved) gaps.push('price-unresolved');
  /* v6.8.8.5 session 4 (Gate P): the table's rate is compared with the log's STANDARD rows; a Fast, long-context or batch row is
     its own mode, not a restatement of the standard rate. */
  const rows = PRICE_CHANGES.filter(c => isStandardRow(c) && c.provider === LOG_PROVIDER(provider) && c.model === id);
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
    case 'no-generative-record': return `${label} has one record in ${GENERATIVE_RECORD_FILE}: its price per image or second with its source and date, the fields its request sends, its limits and its request-shape test.`;
    default: return gap;
  }
}

/** The registries and files a model's gaps point at, per provider: the brief's "Registries to touch", derived, never kept by
 *  hand (Gate D1). In the order the gaps are found; each file once. */
/** v6.8.8.5 session 4 (Gate M): where each gap is closed. A provider with model records (Gemini: geminiArgonContract.ts;
 *  Anthropic, OpenAI, xAI: exactModelContracts.ts) closes every fact gap in the ONE record: its price, price log rows,
 *  controls, profile, roster line and request-shape test name are read from it. Then the test itself and its registration.
 *  Before, the Neon job (job_mx7mlc44_6mv6) had to write eleven files. Other providers keep their per-file list. */
export const RECORD_FILE: Partial<Record<Provider, string>> = { gemini: 'src/data/geminiArgonContract.ts', anthropic: 'src/data/exactModelContracts.ts', openai: 'src/data/exactModelContracts.ts', xai: 'src/data/exactModelContracts.ts' };
/** v6.8.8.5 session 4 (Gate G): an image or video model, from any provider, is written once in this record file. */
export const GENERATIVE_RECORD_FILE = 'src/data/generativeModelContracts.ts';
/** The record file a model is written in: the generative record for an image or video model, else its provider's chat record. */
export const recordFileFor = (provider: Provider, generative: boolean): string | undefined => (generative ? GENERATIVE_RECORD_FILE : RECORD_FILE[provider]);
/** Where a provider's Generate list of that kind is declared (hubRoster MODEL_CATALOG_SOURCES), for a not-selectable gap. */
const generateListsFor = (provider: Provider, kind: 'image' | 'video'): string[] =>
  [...new Set(MODEL_CATALOG_SOURCES.filter(s => s.provider === provider && s.kind === kind && s.status === 'selectable' && s.surfaces.includes('generate')).map(s => repoPathOf(s.declaredIn)))];
/** A catalog source's "file LIST" as a repository path a writer can open ("types.ts VIDEO_MODELS" -> "src/types.ts VIDEO_MODELS"). */
const repoPathOf = (declaredIn: string): string => {
  const [file, ...rest] = declaredIn.split(' ');
  const dir = file === 'types.ts' ? 'src' : file === 'geminiProfiles.ts' ? 'src/data' : 'src/utils';
  return [`${dir}/${file}`, ...rest].join(' ');
};
export function registriesFor(provider: Provider, gaps: readonly IntegrationGap[], kind?: 'image' | 'video'): string[] {
  const record = recordFileFor(provider, !!kind);
  const out: string[] = [];
  const add = (file: string, why: string) => { if (!out.some(o => o.startsWith(`\`${file}\``))) out.push(`\`${file}\` (${why})`); };
  for (const gap of gaps) {
    const [code, arg] = gap.split(':');
    /* Gate G: an image or video model's gaps close in its one generative record, except the surface (its provider's
       Generate list) and the test itself. Before, its price gap was sent to the chat record file. */
    if (kind && code === 'not-selectable') {
      const lists = generateListsFor(provider, kind);
      if (!lists.length) add('src/utils/hubRoster.ts', `a ${kind} model list for this provider that Generate offers (MODEL_CATALOG_SOURCES)`);
      const why = lists.length > 1 ? `one of the ${kind} model lists Generate offers` : `the ${kind} model list Generate offers`;
      for (const list of lists) add(list, why);
      continue;
    }
    if (record && code !== 'no-request-shape-test' && code !== 'test-not-registered') { add(record, 'the model\'s one record: every fact, its price with source and date, and its request-shape test\'s path; nothing else is written by hand'); continue; }
    if (code === 'no-exact-contract') add('src/data/exactModelContracts.ts', 'the exact contract');
    else if (code === 'control-on-family-rule' || code === 'control-on-fallthrough') add('src/utils/modelCapabilities.ts', `the ${arg} control this exact id allows`);
    else if (code === 'price-unresolved') add('src/utils/pricingRegistry.ts', 'the exact price, never a neighbour\'s');
    else if (code === 'price-restated-mismatch' || code === 'no-price-log-row') add('src/data/priceChangeLog.ts', 'a row per rate, with its source and date');
    else if (code === 'contract-profile-disagree') add('src/utils/providerProfiles.ts', `the profile's ${arg}, as the contract says`);
    else if (code === 'not-selectable') { add('src/data/modelLifecycleRegistry.ts', 'lifecycle supported'); add('src/utils/hubRoster.ts', 'selectable on every chat surface'); }
    else if (code === 'name-rule-missing') add(gap.slice(code.length + 1), 'a hand-kept list that must name it');
    else if (code === 'no-request-shape-test') { add('tests/provider-wire/', 'a request-shape test for this id'); add(record ?? 'src/utils/modelIntegration.ts', record ? 'its record names the test (`requestShapeTest`)' : 'its REQUEST_SHAPE_TESTS entry'); }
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
