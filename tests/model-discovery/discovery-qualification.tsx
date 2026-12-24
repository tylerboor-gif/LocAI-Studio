// v6.6.6.5 Gates C/D/E — raw discovery before curation, the new-model
// indicator, and the portable qualification packet. $0 — fetch is mocked.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { act } from 'react';
import TestRenderer from 'react-test-renderer';
import {
  recordRawCatalog, discoveries, pendingDiscoveries, learnAndIntegrate, routePacket, packetBrief, packetFor, __resetDiscoveriesForTests,
} from '../../src/utils/modelDiscovery';
import { fetchOpenAIModels } from '../../src/utils/openai';
import { fetchClaudeCatalog } from '../../src/utils/anthropic';
import { discoverXaiModels } from '../../src/utils/api';
import { NewModelsIndicator } from '../../src/components/NewModelsIndicator';
import { NewModelsSpace } from '../../src/components/NewModelsSpace';
import { BUILT_IN_JOB_PRESETS } from '../../src/utils/hub';
import { proves, provesAsync, finishEvidenceSuite } from '../support/evidence';

const json = (body: unknown) => new Response(JSON.stringify(body), { status: 200, headers: { 'content-type': 'application/json' } });
/* v6.6.6.6 Gate D — every raw id is now RECORDED; "has" means "alerts as New". */
const has = (p: string, m: string) => pendingDiscoveries().some(d => d.provider === p && d.model === m);

proves({ claim: 'models.raw_discovery', id: 'v6665.c.candidate_rules', evidence: 'production-behavior', sourceRef: 'src/utils/modelDiscovery.ts recordRawCatalog' }, () => {
  __resetDiscoveriesForTests();
  recordRawCatalog('openai', ['gpt-6-sol'], { now: 0 });   // v6.8.8.5 Gate D: a provider's first read is a baseline; this one is the earlier read, so the next is news
  const fresh = recordRawCatalog('openai', ['gpt-6-sol', 'gpt-9.9-nova-fixture', 'text-embedding-3-large', 'gpt-6-sol-2026-09-22', 'tts-1'], { now: 1 });
  assert.deepEqual(fresh.map(d => d.model), ['gpt-9.9-nova-fixture'], 'known ids, dated aliases of known ids and non-chat models are not alerts');
  assert.equal(fresh[0].state, 'discovered');
  assert.deepEqual(recordRawCatalog('openai', ['gpt-9.9-nova-fixture'], { now: 2 }), [], 'a repeat sighting is not a new alert');
  assert.equal(discoveries().find(d => d.model === 'gpt-9.9-nova-fixture')!.lastSeenAt, 2);
});

await provesAsync({ claim: 'models.raw_discovery', id: 'v6665.c.before_curation', evidence: 'production-behavior', sourceRef: 'openai.ts fetchOpenAIModels / anthropic.ts fetchClaudeCatalog / api.ts discoverXaiModels' }, async () => {
  __resetDiscoveriesForTests();
  const orig = globalThis.fetch;
  /* v6.8.8.5 Gate D: each provider's first read is a baseline, so each was read once before the list below (the known ids only). */
  recordRawCatalog('openai', ['gpt-6-sol'], { now: 0 }); recordRawCatalog('anthropic', ['claude-opus-5-5'], { now: 0 }); recordRawCatalog('xai', ['grok-4.7'], { now: 0 });
  globalThis.fetch = (async (url: string) => {
    if (String(url).includes('/openai/v1/models')) return json({ data: [{ id: 'gpt-6-sol' }, { id: 'gpt-9.9-nova-fixture' }] });
    if (String(url).includes('/v1/models?limit')) return json({ data: [{ id: 'claude-opus-5-5' }, { id: 'claude-opus-9-9-fixture' }] });
    if (String(url).endsWith('/v1/models')) return json({ data: [{ id: 'grok-4.7' }, { id: 'grok-9.9-fixture' }] });
    throw new Error(`unexpected ${url}`);
  }) as typeof fetch;
  try {
    const curated = await fetchOpenAIModels('sk-test');
    assert.ok(!curated.chat.some(m => m.id === 'gpt-9.9-nova-fixture'), 'curation hides the unknown id from the picker…');
    assert.ok(has('openai', 'gpt-9.9-nova-fixture'), '…but raw discovery recorded it first');
    await fetchClaudeCatalog('sk-ant-test');
    assert.ok(has('anthropic', 'claude-opus-9-9-fixture') && !has('anthropic', 'claude-opus-5-5'), 'Anthropic live discovery kept, known model not re-alerted');
    const ids = await discoverXaiModels('xai-test-key');
    assert.deepEqual(ids, ['grok-4.7', 'grok-9.9-fixture']);
    assert.ok(has('xai', 'grok-9.9-fixture'), 'xAI now has a real discovery path');
  } finally { globalThis.fetch = orig; }
});

proves({ claim: 'models.qualification_packet', id: 'v6665.e.packet_portable', evidence: 'production-behavior', sourceRef: 'src/utils/modelDiscovery.ts learnAndIntegrate / routePacket / packetBrief' }, () => {
  const d = discoveries().find(x => x.model === 'gpt-9.9-nova-fixture')!;
  const p = learnAndIntegrate(d);
  assert.equal(p.state, 'unqualified');
  assert.ok(Object.values(p.facts).every(f => f.status === 'unknown'), 'a brand-new id has only Unknowns — nothing inherited from its family');
  assert.equal(learnAndIntegrate(d).id, p.id, 'one packet per model, reused');
  routePacket(p.id, 'interact'); routePacket(p.id, 'roundtable');
  const again = packetFor('openai', 'gpt-9.9-nova-fixture')!;
  assert.deepEqual(again.routedTo.map(r => r.surface), ['interact', 'roundtable'], 'handoffs are recorded, state survives');
  const brief = packetBrief(again);
  assert.match(brief, /Previously routed to: interact → roundtable/);
  assert.match(brief, /RESEARCH ONLY THESE UNKNOWNS/);
  assert.match(brief, /never infer from the model family/);
  const known = learnAndIntegrate({ provider: 'openai', model: 'gpt-6-sol', firstSeenAt: 1 });
  assert.equal(known.facts['pricing.input'].status, 'known', 'facts LocAI already holds exactly are carried, not re-researched');
  assert.match(packetBrief(known), /ALREADY KNOWN \(do not re-research\)/);
  const preset = BUILT_IN_JOB_PRESETS.find(x => x.id === 'model-integration')!;
  assert.ok(preset && /Never infer from the model family/.test(preset.goal) && /exact-contract\.json/.test(preset.goal));
});

/* v6.8.8.12 s3 (A3, rule 19): the research routes mount when "More ways to do this" is opened. */
const openMore = (card: TestRenderer.ReactTestInstance) => act(async () => { card.findAll(n => typeof n.type === 'string' && n.props['data-nm-more'] !== undefined)[0].findAll(n => n.type === 'button' && n.props['aria-expanded'] === false)[0].props.onClick(); });

await provesAsync({ claim: 'models.new_model_indicator', id: 'v6665.d.indicator_mount', evidence: 'production-mount', sourceRef: 'src/components/NewModelsIndicator.tsx → Hub › Squad › New models (NewModelsSpace)' }, async () => {
  let opened = 0;
  let r!: TestRenderer.ReactTestRenderer;
  await act(async () => { r = TestRenderer.create(<NewModelsIndicator onOpen={() => { opened++; }} />); });
  const pill = r.root.findAll(n => n.type === 'button' && n.props['aria-haspopup'] === 'dialog')[0];
  assert.match(String(pill.props.title), new RegExp(`${pendingDiscoveries().length} new model`));
  await act(async () => { pill.props.onClick(); });
  const key = 'xai:grok-9.9-fixture';
  assert.ok(r.root.findAll(n => n.type === 'li' && n.props['data-discovery'] === key)[0], 'each new model is listed with provider and time');
  await act(async () => { r.root.findAll(n => n.type === 'button' && n.props['data-open-new-models'] !== undefined)[0].props.onClick(); });
  assert.equal(opened, 1, 'the popover opens New models');
  r.unmount();
  /* the research handoff lives on the model's card in the space: Gather facts → a packet → the surface */
  const routed: Array<[string, string]> = [];
  await act(async () => { r = TestRenderer.create(<NewModelsSpace onRoute={(s, p) => routed.push([s, p.model])} />); });
  const card = r.root.findAll(n => n.type === 'article' && n.props['data-discovery'] === key)[0];
  await openMore(card);
  await act(async () => { card.findAll(n => n.type === 'button' && n.props['data-route'] === 'interact')[0].props.onClick(); });
  assert.deepEqual(routed, [['interact', 'grok-9.9-fixture']]);
  assert.ok(packetFor('xai', 'grok-9.9-fixture'), 'a packet was created for the routed model');
  r.unmount();
});

await provesAsync({ claim: 'models.new_model_indicator', id: 'v6667.reissue.popover_actions_in_card', evidence: 'production-mount', sourceRef: 'NewModelsSpace model card; 78-ui-blocks.css nm-entry' }, async () => {
  __resetDiscoveriesForTests();
  const model = `grok-${'extremely-long-id-'.repeat(6)}preview`;
  recordRawCatalog('xai', [model], { now: Date.now() });
  let r!: TestRenderer.ReactTestRenderer;
  await act(async () => { r = TestRenderer.create(<NewModelsSpace />); });
  const item = r.root.findAll(n => n.type === 'article' && n.props['data-discovery'] === `xai:${model}`)[0];
  assert.ok(item, 'long exact model id is retained and visible');
  assert.equal(item.findAll(n => n.type === 'h4')[0].children.join(''), model, 'the full id is the card\'s name');
  assert.ok(item.findAll(n => n.type === 'button' && n.props['data-primary'] === 'gather').length, 'the one primary action stays on the card');
  await openMore(item);
  assert.ok(item.findAll(n => n.type === 'button' && n.props['data-route'] === 'interact').length, 'destination actions remain inside this card');
  r.unmount();
});

finishEvidenceSuite('v6.6.6.5 Gates C/D/E — discovery, indicator, qualification packet');
