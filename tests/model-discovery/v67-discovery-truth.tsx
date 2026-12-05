import '../support/setup';
import { strict as assert } from 'node:assert';
import { act } from 'react';
import TestRenderer from 'react-test-renderer';
import { fetchGeminiCatalog } from '../../src/utils/gemini';
import { fetchClaudeCatalog } from '../../src/utils/anthropic';
import { discoveries } from '../../src/utils/modelDiscovery';
import { betweenToolsDecision, forgetBetweenToolsMemory, resetBetweenToolsLock, ANTHROPIC_KEY_STORAGE } from '../../src/utils/anthropic';
import {
  pricingAuthorityFor, reconcileRawId, recordRawCatalog, __resetDiscoveriesForTests, pendingDiscoveries, freshDiscoveries, backlogDiscoveries,
  acknowledgeDiscoveries, lastDiscoveryAck,
} from '../../src/utils/modelDiscovery';
import { registerProfile } from '../../src/utils/modelProfile';
import { rateOrNull } from '../../src/utils/pricing';
import { exactTextPrice } from '../../src/utils/exactPricing';
import { publishedTextPrices } from '../../src/utils/pricingProvenance';
import * as plan from '../../src/utils/hubPlanContract';
import { ModelSweepPanel } from '../../src/components/ModelSweepPanel';
import { NewModelsIndicator } from '../../src/components/NewModelsIndicator';
import { NewModelsSpace } from '../../src/components/NewModelsSpace';
import { modelSelectable, selectableModels, registerLiveModels, staticHubRoster } from '../../src/utils/hubRoster';
import { proves, provesAsync, finishEvidenceSuite } from '../support/evidence';

const textOf = (n: TestRenderer.ReactTestInstance | string): string => typeof n === 'string' ? n : n.children.map(textOf).join('');
const tick = () => new Promise(r => setTimeout(r, 40));

proves({ claim: ['model.selectability.qualified_only', 'model.selectability.surface_lifecycle', 'pricing.no_neighbor_frontier_fallback'], id: 'v67.closure.admission_is_not_listing', evidence: ['production-callsite', 'production-behavior'], sourceRef: 'hubRoster.modelSelectable → selectableModels / staticHubRoster; pricing.rateOrNull' }, () => {
  __resetDiscoveriesForTests();
  recordRawCatalog('openai', ['gpt-9.9-unlisted-fixture']);
  registerLiveModels('openai-chat', [{ id: 'gpt-9.9-unlisted-fixture' }]);
  assert.ok(pendingDiscoveries().some(d => d.model === 'gpt-9.9-unlisted-fixture'));
  for (const surface of ['interact','projects','roundtable','compare','hub','squad','generate'] as const) assert.equal(modelSelectable('openai', 'gpt-9.9-unlisted-fixture', surface), false);
  assert.ok(!staticHubRoster().some(m => m.model === 'gpt-9.9-unlisted-fixture'));
  registerProfile({ id: 'gpt-9.9-unlisted-fixture', provider: 'openai', label: 'Future fixture only', lifecycle: 'ga', curated: true,
    modalities: { text: true }, output: { text: true }, tools: {}, limits: {}, pricing: { basis: 'not-metered' } } as never);
  assert.equal(selectableModels('openai', [{ id: 'gpt-9.9-unlisted-fixture' }], 'hub').length, 1, 'explicit qualification now admits the fixture');
  registerLiveModels('openai-chat', []);
  for (const id of ['gemini-omni-flash-preview', 'gemini-3-pro-image-preview', 'gemini-3.1-flash-image-preview', 'gemini-2.5-flash-image', 'nano-banana-pro-preview']) assert.equal(modelSelectable('gemini', id, 'generate'), false, id);
  for (const id of ['gemini-3.1-flash-image', 'gemini-3-pro-image', 'gemini-3.1-flash-lite-image', 'veo-3.1-fast-generate-preview']) assert.equal(modelSelectable('gemini', id, 'generate'), true, id);
  assert.equal(modelSelectable('gemini', 'gemini-3.1-pro-preview', 'interact'), true);
  assert.equal(modelSelectable('gemini', 'gemini-omni-1.1-flash', 'interact'), false);
  assert.equal(modelSelectable('gemini', 'gemini-omni-1.1-flash', 'generate'), true);
  for (const [provider,id] of [['anthropic','claude-sonnet-5-5-future'], ['gemini','gemini-3.8-flash-future'], ['gpt','gpt-6.2-sol-future']] as const) assert.equal(rateOrNull(provider,id), null);
});

await provesAsync({ claim: ['model.discovery.single_lifecycle_sweep', 'gemini.ui.new_models_wrap'], id: 'v67.closure.sweep_and_indicator_share_raw_truth', evidence: ['production-mount','production-behavior'], sourceRef: 'ModelSweepPanel → free fetch → modelDiscovery; NewModelsIndicator' }, async () => {
  __resetDiscoveriesForTests();
  recordRawCatalog('openai', ['sora-2'], { now: 1 });   // v6.8.8.5 Gate D: OpenAI's first read is a baseline; the sweep below is a later read, so what it adds is news
  const old = globalThis.fetch;
  globalThis.fetch = (async () => new Response(JSON.stringify({data:[{id:'gpt-6.1-future'},{id:'sora-2'}]}))) as typeof fetch;
  let r!: TestRenderer.ReactTestRenderer;
  try {
    await act(async () => { r = TestRenderer.create(<ModelSweepPanel openaiKey="fixture" />); });
    await act(async () => { await r.root.findAllByType('button')[0].props.onClick(); await tick(); });
    assert.match(textOf(r.root), /gpt-6.1-future/); assert.match(textOf(r.root), /1 retired/);
    assert.doesNotMatch(textOf(r.root), /all known|already appear in the pickers/);
    await act(async () => r.unmount());
    await act(async () => { r = TestRenderer.create(<NewModelsIndicator onOpen={() => {}} />); });
    await act(async () => r.root.findAllByType('button')[0].props.onClick());
    assert.match(textOf(r.root), /gpt-6.1-future/); assert.doesNotMatch(textOf(r.root), /sora-2/);
    await act(async () => r.unmount());
    await act(async () => { r = TestRenderer.create(<NewModelsSpace />); });
    assert.match(textOf(r.root), /gpt-6.1-future/, 'the space lists the same raw truth');
    assert.equal(r.root.findAll(n => n.type === 'article' && n.props['data-discovery'] === 'openai:sora-2').length, 0, 'a model LocAI already knows is not listed as new');
    assert.equal(r.root.findAll(n => n.type === 'article' && n.props['data-discovery'] === 'openai:gpt-6.1-future')[0].props['data-stage'], 1, 'listed by the provider is only Spotted');
  } finally { await act(async () => r?.unmount()); globalThis.fetch = old; __resetDiscoveriesForTests(); }
});

proves({ claim: 'anthropic.sonnet_5_5.effort_lock', id: 'v67.g3.effort_lock_survives_reload', evidence: 'production-behavior', sourceRef: 'anthropic.betweenToolsDecision (persisted lock)' }, () => {
  resetBetweenToolsLock();
  assert.equal(betweenToolsDecision('conv-durable', 'low').mode, 'between_tools');
  forgetBetweenToolsMemory();                                   // a page reload: memory gone, storage remains
  const same = betweenToolsDecision('conv-durable', 'low');
  assert.equal(same.mode, 'between_tools', 'the same effort continues after a reload');
  forgetBetweenToolsMemory();
  const changed = betweenToolsDecision('conv-durable', 'high');
  assert.equal(changed.mode, 'adaptive', 'reload cannot make LocAI forget the lock and send a differing effort (a 400)');
  assert.match(changed.notice ?? '', /low → high/);
  forgetBetweenToolsMemory();
  const after = betweenToolsDecision('conv-durable', 'high');
  assert.equal(after.mode, 'adaptive'); assert.equal(after.notice, undefined, 'the transition is durable too, and told once');
  assert.equal(betweenToolsDecision('other-conv', 'high').mode, 'between_tools', 'other conversations are independent');
  assert.equal(betweenToolsDecision(undefined, 'high').mode, 'between_tools', 'a one-shot surface has no key and needs no lock');
});

await provesAsync({ claim: ['model.discovery.error_honesty', 'models.discovery.sweep_honesty'], id: 'v67.g3.failed_claude_list_is_not_all_clear', evidence: ['production-mount', 'production-behavior'], sourceRef: 'components/ModelSweepPanel ← anthropic.fetchClaudeCatalog' }, async () => {
  const old = globalThis.fetch;
  globalThis.fetch = (async () => new Response('{"error":{"message":"invalid x-api-key"}}', { status: 401 })) as typeof fetch;
  try { localStorage.setItem(ANTHROPIC_KEY_STORAGE, 'k'); } catch { /* */ }
  try {
    let r!: TestRenderer.ReactTestRenderer;
    await act(async () => { r = TestRenderer.create(<ModelSweepPanel />); });
    await act(async () => { r.root.findAll(n => n.type === 'button')[0].props.onClick(); await tick(); });
    const text = textOf(r.root);
    assert.match(text, /Claude — Could not read the model list \(401/, 'the failure is shown');
    assert.doesNotMatch(text, /Claude — \d+ on the key, all known/, 'and is NOT reported as an all-clear');
    await act(async () => r.unmount());
  } finally { globalThis.fetch = old; try { localStorage.removeItem(ANTHROPIC_KEY_STORAGE); } catch { /* */ } }
});

proves({ claim: 'pricing.supported_requires_price', id: 'v67.g3.pricing_authority_resolved_not_merely_nonnull', evidence: ['production-behavior', 'production-callsite'], sourceRef: 'modelDiscovery.pricingAuthorityFor / reconcileRawId' }, () => {
  assert.deepEqual([pricingAuthorityFor('gemini', 'gemini-3.8-flash').resolved, pricingAuthorityFor('gemini', 'gemini-3.8-flash').kind], [true, 'exact-rate']);
  assert.equal(pricingAuthorityFor('gemini', 'gemini-omni-1.1-flash').kind, 'creative-rate', 'an exact non-text rate resolves the authority too');
  assert.equal(pricingAuthorityFor('anthropic', 'claude-sonnet-5-5').resolved, true);
  for (const id of ['gemini-flash-latest', 'nano-banana-pro-preview', 'gemini-9-ultra']) assert.equal(pricingAuthorityFor('gemini', id).resolved, false, `${id}: a remote metered/unknown model has NO resolved authority`);
  // a remote metered id LocAI "knows" but cannot price is never Supported…
  const r = reconcileRawId('gemini', 'gemini-9-ultra', new Set(['gemini-9-ultra']));
  assert.equal(r.lifecycle, 'known-unsupported'); assert.match(r.lifecycleSource ?? '', /no resolved pricing authority/);
  // …while an EXPLICITLY not-metered (free / local / self-hosted) model stays supportable with no invented dollar rate
  registerProfile({
    id: 'self-hosted-free-1', provider: 'gemini', label: 'Self-hosted free model', lifecycle: 'ga', curated: true,
    modalities: { text: true, image: 'unknown', video: 'unknown', audio: 'unknown', file: 'unknown' }, output: { text: true, image: false, video: false, audio: false, file: false },
    tools: { functionCalling: 'unknown', structuredOutput: 'unknown', streaming: 'unknown', contextCache: 'unknown', hostedWebSearch: 'unknown' }, limits: {},
    pricing: { basis: 'not-metered', note: 'Explicitly free / local — no per-use charge.' },
  } as never);
  assert.deepEqual([pricingAuthorityFor('gemini', 'self-hosted-free-1').resolved, pricingAuthorityFor('gemini', 'self-hosted-free-1').kind], [true, 'not-metered']);
  assert.equal(reconcileRawId('gemini', 'self-hosted-free-1', new Set(['self-hosted-free-1'])).lifecycle, 'supported', 'free/local remains representable as supported');
});

proves({ claim: ['pricing.every_consumer_shared_authority', 'gemini.pricing.current_authority'], id: 'v67.g3.every_price_consumer_agrees', evidence: ['production-callsite', 'production-behavior'], sourceRef: 'pricing.rateOrNull / exactPricing / pricingProvenance' }, () => {
  for (const [p, m, key] of [['anthropic', 'claude-sonnet-5-5', 'anthropic'], ['gemini', 'gemini-3.8-flash', 'gemini']] as const) {
    const x = exactTextPrice(p, m)!; const r = rateOrNull(key as never, m)!; const pub = publishedTextPrices([{ provider: key as never, model: m }])[0];
    assert.deepEqual([r[0], r[1]], [x.input, x.output], `${m}: legacy lookup = exact resolver`);
    assert.equal(pub.status, 'exact', `${m}: the ledger agrees`);
  }
  for (const [p, m] of [['gemini', 'gemini-flash-latest'], ['anthropic', 'claude-sonnet-9-9']] as const) {
    assert.equal(rateOrNull(p as never, m), null); assert.equal(publishedTextPrices([{ provider: p as never, model: m }])[0].status, 'unknown');
  }
});

proves({ claim: ['model.discovery.frontier_transition', 'models.discovery.notification_state'], id: 'v67.g3.fresh_vs_backlog_from_persisted_watermark', evidence: 'production-behavior', sourceRef: 'modelDiscovery.freshDiscoveries / backlogDiscoveries / acknowledgeDiscoveries' }, () => {
  const realNow = Date.now; let T = 1_000_000; Date.now = () => T;
  try {
    __resetDiscoveriesForTests();
    recordRawCatalog('gemini', ['gemini-flash-latest']); T += 5;   // v6.8.8.5 Gate D: the provider's first read is a baseline; gemini-9-ultra is seen in a later one
    recordRawCatalog('gemini', ['gemini-flash-latest', 'gemini-9-ultra']);
    assert.deepEqual(freshDiscoveries().map(d => d.model), ['gemini-9-ultra']); assert.equal(backlogDiscoveries().length, 0);
    acknowledgeDiscoveries(T + 10);
    assert.equal(localStorage.getItem('locai.discovery.ackAt.v1'), String(T + 10), 'persisted, not an in-memory session flag');
    assert.equal(lastDiscoveryAck(), T + 10);
    assert.deepEqual(freshDiscoveries(), []); assert.deepEqual(backlogDiscoveries().map(d => d.model), ['gemini-9-ultra']);
    assert.deepEqual(pendingDiscoveries().map(d => d.model), ['gemini-9-ultra'], 'lifecycle is untouched: still New/unqualified — the SAME canonical record');
    T += 20; recordRawCatalog('gemini', ['gemini-flash-latest', 'gemini-9-ultra', 'gemini-9-mini']);
    assert.deepEqual(freshDiscoveries().map(d => d.model), ['gemini-9-mini'], 'only what appeared after the acknowledgment is fresh');
    assert.deepEqual(backlogDiscoveries().map(d => d.model), ['gemini-9-ultra']);
  } finally { Date.now = realNow; __resetDiscoveriesForTests(); }
});

await provesAsync({ claim: ['model.integration.rules_in_learn_and_integrate', 'model.discovery.frontier_transition'], id: 'v67.g4.popover_sections_rules_and_ack', evidence: ['production-mount', 'production-behavior'], sourceRef: 'components/NewModelsIndicator (fresh only, acknowledged on look) + NewModelsSpace (rules in plain words)' }, async () => {
  const realNow = Date.now; let T = 2_000_000; Date.now = () => T;
  try {
    __resetDiscoveriesForTests();
    recordRawCatalog('gemini', ['gemini-9-ultra']); acknowledgeDiscoveries(T + 10); T += 20; recordRawCatalog('gemini', ['gemini-9-ultra', 'gemini-9-mini']);
    let r!: TestRenderer.ReactTestRenderer;
    await act(async () => { r = TestRenderer.create(<NewModelsIndicator onOpen={() => {}} />); });
    const pill = () => r.root.findByProps({ className: 'ticket-pill nm-pill' });
    assert.match(String(pill().props.title), /^1 new model /, 'the pill alerts on what is FRESH only');
    await act(async () => { pill().props.onClick(); });
    assert.deepEqual(r.root.findAll(n => n.props['data-discovery']).map(n => n.props['data-discovery']), ['gemini:gemini-9-mini'], 'the popover lists only what is new; the older one waits in New models');
    await act(async () => { pill().props.onClick(); });        // closing the popover = the owner has looked
    assert.equal(freshDiscoveries().length, 0, 'acknowledged: nothing is "brand new" any more');
    /* v6.8.7.5 Gate 10 item 2 — the pill stays, quiet: it does not count the backlog. */
    assert.equal(r.root.findAll(n => n.props['data-nm-quiet'] === true).length, 1, 'and the pill goes quiet: it does not count the backlog');
    assert.equal(r.root.findAll(n => n.props.className === 'nm-count').length, 0);
    assert.deepEqual(backlogDiscoveries().map(d => d.model).sort(), ['gemini-9-mini', 'gemini-9-ultra'], 'both remain as the qualification backlog');
    await act(async () => r.unmount());
    await act(async () => { r = TestRenderer.create(<NewModelsSpace />); });
    assert.deepEqual(r.root.findAll(n => n.type === 'article' && n.props['data-discovery'] && !/fable|terra|carbon|hydrogen/.test(n.props['data-discovery'])).map(n => n.props['data-discovery']).sort(), ['gemini:gemini-9-mini', 'gemini:gemini-9-ultra'], 'both come from the same canonical records');
    const rules = textOf(r.root.findByProps({ 'data-nm-rules': true }));
    assert.match(rules, /exact price/); assert.match(rules, /No price, no support/); assert.match(rules, /Interact, Projects, Roundtable, the Hub and Squad/); assert.match(rules, /A model never borrows a neighbour/);
    await act(async () => r.unmount());
  } finally { Date.now = realNow; __resetDiscoveriesForTests(); }
});

await provesAsync({ claim: 'model.discovery.provider_metadata', id: 'v67.g3.provider_facts_are_recorded_and_unknowns_stay_unknown', evidence: ['production-callsite', 'production-behavior'], sourceRef: 'anthropic.fetchClaudeCatalog / gemini.fetchGeminiCatalog → modelDiscovery.recordRawCatalog (RawModelFacts)' }, async () => {
  __resetDiscoveriesForTests();
  const old = globalThis.fetch;
  try {
    globalThis.fetch = (async () => new Response(JSON.stringify({ data: [
      { id: 'claude-zeta-9', display_name: 'Claude Zeta 9', created_at: '2026-09-30T00:00:00Z', max_input_tokens: 1_000_000, max_tokens: 128_000, type: 'model', capabilities: { thinking: { supported: true }, image_input: { supported: false }, batch: true } },
      { id: 'claude-bare-1' },
    ] }), { status: 200 })) as typeof fetch;
    await fetchClaudeCatalog('k');
    const z = discoveries().find(d => d.model === 'claude-zeta-9')!;
    assert.deepEqual([z.facts!.displayName, z.facts!.releasedAt, z.facts!.maxInputTokens, z.facts!.maxOutputTokens], ['Claude Zeta 9', '2026-09-30T00:00:00Z', 1_000_000, 128_000]);
    assert.deepEqual(z.facts!.capabilities, ['thinking', 'batch'], 'the provider’s own capability names — only those it reported as supported');
    assert.equal(z.facts!.sourceEndpoint, '/v1/models'); assert.equal(z.facts!.observedAvailability, 'listed'); assert.ok(z.facts!.fetchedAt > 0);
    assert.equal(z.facts!.raw!.type, 'model');
    // absent stays UNKNOWN — never filled in from the sibling that happens to carry the numbers
    const bare = discoveries().find(d => d.model === 'claude-bare-1')!;
    assert.equal(bare.facts!.maxInputTokens, undefined); assert.equal(bare.facts!.maxOutputTokens, undefined); assert.equal(bare.facts!.displayName, undefined); assert.equal(bare.facts!.capabilities, undefined);
    assert.equal(z.lifecycle, 'new', 'facts are recorded, NOT promoted to a support claim');

    globalThis.fetch = (async () => new Response(JSON.stringify({ models: [
      { name: 'models/gemini-9-x', displayName: 'Gemini 9 X', description: 'A new model', version: '9', supportedGenerationMethods: ['generateContent', 'countTokens'], inputTokenLimit: 2_000_000, outputTokenLimit: 65_536 },
    ] }), { status: 200 })) as typeof fetch;
    await fetchGeminiCatalog('k');
    const g = discoveries().find(d => d.model === 'gemini-9-x')!;
    assert.deepEqual([g.facts!.displayName, g.facts!.maxInputTokens, g.facts!.maxOutputTokens, g.facts!.capabilities], ['Gemini 9 X', 2_000_000, 65_536, ['generateContent', 'countTokens']]);
    assert.equal(g.facts!.sourceEndpoint, '/v1beta/models'); assert.equal(g.facts!.raw!.version, '9');
    // a later ids-only sighting refreshes lastSeen but never erases the facts recorded earlier; and it is persisted
    recordRawCatalog('gemini', ['gemini-9-x']);
    const again = discoveries().find(d => d.model === 'gemini-9-x')!;
    assert.equal(again.facts!.maxInputTokens, 2_000_000); assert.ok(again.lastSeenAt >= g.lastSeenAt);
    assert.match(String(localStorage.getItem([...Array(localStorage.length).keys()].map(i => localStorage.key(i)!).find(k => /discover/i.test(k)) ?? '')), /Gemini 9 X/, 'the facts are in the persisted record');
  } finally { globalThis.fetch = old; __resetDiscoveriesForTests(); }
});

proves({ claim: 'planning.native_json_wire', id: 'v67.g5.gemini_38_stays_prompt_fallback_until_proven', evidence: 'production-callsite', sourceRef: 'utils/hubPlanContract' }, () => {
  const fn = Object.entries(plan).find(([k, v]) => /native.*json/i.test(k) && typeof v === 'function')?.[1] as (p: string, m: string) => boolean;
  assert.ok(fn, 'the exact-model native-JSON gate exists');
  // A profile fact (structured output) is not owner-proven native JSON planning. An unverified new pinned model stays on the prompt fallback.
  assert.equal(fn('gemini', 'gemini-3.8-flash'), false, 'unverified until OWNER_SMOKE proves it');
  assert.equal(fn('gemini', 'gemini-flash-latest'), false, 'a dynamic alias is never assumed to');
  assert.equal(fn('gemini', 'gemini-3.5-flash'), true, 'the already-proven planner is unchanged');
});

finishEvidenceSuite('v6.7 Phase G — durable lock, discovery truth, pricing authority, fresh/backlog, rules');
