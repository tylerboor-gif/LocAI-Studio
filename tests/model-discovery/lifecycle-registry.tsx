// v6.6.6.6 Gate D2–D5 — lifecycle registry, tombstones, non-chat discovery,
// and the "74 new models" migration. $0 — no network.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { act } from 'react';
import TestRenderer from 'react-test-renderer';
import {
  recordRawCatalog, pendingDiscoveries, __reloadDiscoveriesForTests, subscribeDiscoveries, nonChatDiscoveries, discoveries, reconcileRawId, tombstoneModel, tombstones, lifecycleSummary, __resetDiscoveriesForTests,
} from '../../src/utils/modelDiscovery';
import { NewModelsIndicator } from '../../src/components/NewModelsIndicator';
import { NewModelsSpace } from '../../src/components/NewModelsSpace';
import { registerLiveModels, MODEL_CATALOG_SOURCES, modelRoster, type CatalogSource } from '../../src/utils/hubRoster';
import { setLifecycleOverride, clearLifecycleOverride } from '../../src/utils/modelLifecycle';
import { proves, provesAsync, finishEvidenceSuite } from '../support/evidence';

const life = (p: string, id: string) => reconcileRawId(p as never, id).lifecycle;

proves({ claim: 'models.lifecycle_registry', id: 'v6666.d.reconcile_states', evidence: 'production-behavior', sourceRef: 'src/utils/modelDiscovery.ts reconcileRawId ← data/modelLifecycleRegistry.ts' }, () => {
  __resetDiscoveriesForTests();
  assert.equal(life('openai', 'gpt-6-sol'), 'supported');
  assert.equal(life('anthropic', 'claude-opus-5-5'), 'supported');
  assert.equal(life('gemini', 'gemini-2.5-flash-image'), 'deprecated');
  assert.equal(reconcileRawId('gemini', 'gemini-2.5-flash-image').sunsetAt, '2026-10-02');
  assert.equal(life('gemini', 'gemini-flash-latest'), 'alias');
  assert.equal(reconcileRawId('openai', 'gpt-6-sol-2026-09-22').aliasOf, 'gpt-6-sol');
  assert.equal(life('kimi', 'kimi-k2.5'), 'retired');
  assert.equal(life('xai', 'grok-code-fast-1'), 'retired');
  assert.equal(life('openai', 'gpt-4o-mini'), 'ignored');
  assert.equal(life('openai', 'text-embedding-3-large'), 'ignored');
  assert.equal(life('openai', 'gpt-9.9-nova-fixture'), 'new');
});

proves({ claim: 'models.tombstones', id: 'v6666.d.tombstones_never_resurrect', evidence: 'production-behavior', sourceRef: 'modelDiscovery.ts tombstoneModel / reconcileRawId tombstone-first' }, () => {
  __resetDiscoveriesForTests();
  // A seed retirement writes a DURABLE tombstone the first time it is reconciled.
  recordRawCatalog('xai', ['grok-code-fast-1', 'grok-4.7']);
  assert.ok(tombstones().some(t => t.model === 'grok-code-fast-1'));
  // An id retired at runtime (not in any seed) stays dead even though the provider keeps listing it.
  tombstoneModel('openai', 'gpt-9.9-nova-fixture', { source: 'owner: retired after qualification', replacement: 'gpt-6-sol' });
  const fresh = recordRawCatalog('openai', ['gpt-9.9-nova-fixture', 'gpt-9.9-nova-fixture'], { now: 5 });
  assert.deepEqual(fresh, [], 'a retired slug is never New');
  assert.equal(discoveries().find(d => d.model === 'gpt-9.9-nova-fixture')!.lifecycle, 'retired');
  assert.ok(!pendingDiscoveries().some(d => d.model === 'gpt-9.9-nova-fixture' || d.model === 'grok-code-fast-1'), 'no Learn & Integrate for retired ids');
});

proves({ claim: 'models.discovery_roster_boundary', id: 'v6666.reissue.stored_backlog_no_selector_cycle', evidence: 'production-behavior', sourceRef: 'modelDiscovery.pendingDiscoveries → supportedCatalogIds (independent of modelRoster)' }, () => {
  __resetDiscoveriesForTests();
  // Emulate an existing catalog display source that reads discovery. Before the
  // fix, knownIds → modelRoster → source.list → pendingDiscoveries recursed.
  localStorage.setItem('locai:model-discovery:v1', JSON.stringify([{
    provider: 'openai', model: 'gpt-99-unqualified', firstSeenAt: 1, lastSeenAt: 1,
    source: 'raw-catalog', state: 'discovered',
  }]));
  __reloadDiscoveriesForTests();
  const sources = MODEL_CATALOG_SOURCES as CatalogSource[];
  sources.push({ id: 'discovery-display-probe', provider: 'openai', kind: 'text', surfaces: ['squad'], status: 'selectable', declaredIn: 'test discovery display', list: () => { pendingDiscoveries(); return []; } });
  try {
    assert.deepEqual(pendingDiscoveries().map(d => d.model), ['gpt-99-unqualified']);
    assert.ok(modelRoster().some(e => e.provider === 'openai'), 'the display roster can still read discovery safely');
  } finally { sources.pop(); __resetDiscoveriesForTests(); }
});

const discoveryKey = 'locai:model-discovery:v1';
const stored = (provider: string, model: string, extra: Record<string, unknown> = {}) => ({
  provider, model, firstSeenAt: 1, lastSeenAt: 1, source: 'raw-catalog', state: 'discovered', ...extra,
});
const loadLegacy = (records: unknown[]) => {
  __resetDiscoveriesForTests();
  localStorage.setItem(discoveryKey, JSON.stringify(records));
  __reloadDiscoveriesForTests();
};

proves({ claim: 'models.lifecycle_transitions', id: 'v6666.reissue.alias_clears_once', evidence: 'production-behavior', sourceRef: 'modelDiscovery.load → reconcileStored → canonicalDiscovery' }, () => {
  loadLegacy([stored('openai', 'gpt-6-sol', { lifecycle: 'alias', modelClass: 'chat', aliasOf: 'gpt-5', lifecycleSource: 'old alias' })]);
  const first = discoveries()[0];
  assert.equal(first.lifecycle, 'supported');
  assert.equal(first.state, 'supported');
  assert.equal(first.aliasOf, undefined);
  assert.equal('aliasOf' in JSON.parse(localStorage.getItem(discoveryKey)!)[0], false, 'stale alias is removed from persisted data');
  assert.equal(JSON.stringify(discoveries()), JSON.stringify([first]), 'second pass converges');
});

proves({ claim: 'models.lifecycle_transitions', id: 'v6666.reissue.retired_fields_clear', evidence: 'production-behavior', sourceRef: 'modelDiscovery.canonicalDiscovery clears all reconciliation-owned optional fields' }, () => {
  loadLegacy([stored('openai', 'gpt-9.9-nova-fixture', { lifecycle: 'retired', modelClass: 'chat', sunsetAt: '2020-01-01', replacement: 'old', lifecycleSource: 'old retirement' })]);
  const d = discoveries()[0];
  assert.equal(d.lifecycle, 'new');
  for (const field of ['sunsetAt', 'replacement', 'lifecycleSource'] as const) {
    assert.equal(d[field], undefined, `${field} cleared in memory`);
    assert.equal(field in JSON.parse(localStorage.getItem(discoveryKey)!)[0], false, `${field} cleared from storage`);
  }
});

proves({ claim: 'models.lifecycle_transitions', id: 'v6666.reissue.reads_do_not_save', evidence: 'production-behavior', sourceRef: 'modelDiscovery.pendingDiscoveries → canonicalDiscovery / save idempotence' }, () => {
  loadLegacy([stored('openai', 'gpt-9.9-nova-fixture', { lifecycle: 'alias', aliasOf: 'old' })]);
  let writes = 0; let notices = 0;
  const original = localStorage.setItem.bind(localStorage);
  localStorage.setItem = (k, v) => { if (k === discoveryKey) writes++; original(k, v); };
  const off = subscribeDiscoveries(() => { notices++; });
  try {
    assert.deepEqual(pendingDiscoveries().map(d => d.model), ['gpt-9.9-nova-fixture']);
    const settledWrites = writes; const settledNotices = notices;
    for (let i = 0; i < 5; i++) pendingDiscoveries();
    assert.equal(writes, settledWrites, 'repeat reads never save');
    assert.equal(notices, settledNotices, 'repeat reads never notify');
  } finally { off(); localStorage.setItem = original; }
});

proves({ claim: 'models.lifecycle_transitions', id: 'v6666.reissue.subscriber_no_recursive_notify', evidence: 'production-behavior', sourceRef: 'modelDiscovery.load migration → save → subscribeDiscoveries(pendingDiscoveries)' }, () => {
  loadLegacy([stored('openai', 'gpt-9.9-nova-fixture', { lifecycle: 'alias', aliasOf: 'old' })]);
  let notices = 0;
  const off = subscribeDiscoveries(() => {
    notices++;
    assert.ok(notices < 3, 'subscriber cannot recursively notify itself');
    assert.deepEqual(pendingDiscoveries().map(d => d.model), ['gpt-9.9-nova-fixture']);
  });
  try { pendingDiscoveries(); assert.equal(notices, 1, 'one migration notification, then convergence'); }
  finally { off(); }
});

proves({ claim: 'models.lifecycle_registry', id: 'v6666.reissue.legacy_migration_pure_selector', evidence: 'production-behavior', sourceRef: 'modelDiscovery.reconcileRawId pure; load migration persists seed tombstones' }, () => {
  __resetDiscoveriesForTests();
  assert.equal(reconcileRawId('xai', 'grok-code-fast-1').lifecycle, 'retired');
  assert.equal(tombstones().length, 0, 'reconciliation alone does not write a tombstone');
  loadLegacy([
    stored('xai', 'grok-code-fast-1'),
    stored('openai', 'gpt-9.9-nova-fixture', { lifecycle: 'deprecated', sunsetAt: '2020-01-01', lifecycleSource: 'old' }),
    stored('openai', 'gpt-6-sol-2026-09-22', { lifecycle: 'supported', state: 'supported', replacement: 'old' }),
  ]);
  assert.deepEqual(pendingDiscoveries().map(d => d.model), ['gpt-9.9-nova-fixture']);
  assert.ok(tombstones().some(t => t.model === 'grok-code-fast-1'), 'stored retired seed is durably migrated');
  const migrated = JSON.parse(localStorage.getItem(discoveryKey)!);
  assert.equal(migrated.find((d: { model: string }) => d.model === 'gpt-9.9-nova-fixture').sunsetAt, undefined);
  assert.equal(migrated.find((d: { model: string }) => d.model === 'gpt-6-sol-2026-09-22').replacement, undefined);
  assert.deepEqual(pendingDiscoveries().map(d => d.model), ['gpt-9.9-nova-fixture'], 'second read is stable');
});

proves({ claim: 'models.non_chat_discovery', id: 'v6666.d.non_chat_alerts', evidence: 'production-behavior', sourceRef: 'modelDiscovery.ts recordRawCatalog + pendingDiscoveries ← ALERTING_CLASSES' }, () => {
  __resetDiscoveriesForTests();
  recordRawCatalog('gemini', ['gemini-embedding-9'], { now: 0 });   // v6.8.8.5 Gate D: the provider's first read is a baseline, so one id was seen earlier; the read below is the later one that brings the new ids
  const fresh = recordRawCatalog('gemini', ['veo-9.0-generate', 'gemini-9-flash-image', 'gemini-9-native-audio-live', 'gemini-9-tts', 'gemini-9-pro', 'gemini-embedding-9', 'gemini-9-computer-use']);
  assert.deepEqual(fresh.map(d => `${d.model}:${d.modelClass}`).sort(), [
    'gemini-9-flash-image:image', 'gemini-9-native-audio-live:realtime', 'gemini-9-pro:chat', 'gemini-9-tts:audio', 'veo-9.0-generate:video',
  ], 'genuinely new chat, image, video, audio and realtime ids all alert');
  assert.equal(pendingDiscoveries().length, 5, 'they all count toward the pill');
  assert.deepEqual(nonChatDiscoveries().map(d => d.model).sort(), ['gemini-9-flash-image', 'gemini-9-native-audio-live', 'gemini-9-tts', 'veo-9.0-generate'], 'non-chat alerts are flagged as not Hub candidates');
  for (const id of ['gemini-embedding-9', 'gemini-9-computer-use']) {
    const d = discoveries().find(x => x.model === id)!;
    assert.ok(d, `${id} is RECORDED (provider offers it)`);
    assert.equal(d.lifecycle, 'ignored', `${id} does not alert`);
  }
  recordRawCatalog('openai', ['omni-moderation-2026', 'tts-1-hd']);
  assert.ok(!pendingDiscoveries().some(d => /moderation|tts-1/.test(d.model)), 'moderation and legacy media ids stay recorded/ignored');
  const s = lifecycleSummary('gemini');
  assert.equal(s.offered, 7); assert.equal(s.new, 5); assert.equal(s.ignored, 2, 'offered / known / new are distinct facts');
});

proves({ claim: 'models.lifecycle_registry', id: 'v6666.d.backlog_migration', evidence: 'production-behavior', sourceRef: 'modelDiscovery.ts load() re-reconciles stored records' }, () => {
  // v6.6.6.5 stored discoveries with no lifecycle — the "74 new models" backlog shape.
  const legacy = ['gpt-6-sol-2026-09-22', 'kimi-k2.5', 'gemini-2.5-flash-image', 'gemini-flash-latest', 'gpt-4o-audio-preview', 'gpt-9.9-nova-fixture']
    .map((model, i) => ({ provider: model.startsWith('gpt') ? 'openai' : model.startsWith('kimi') ? 'kimi' : 'gemini', model, firstSeenAt: i, lastSeenAt: i, source: 'raw-catalog', state: 'discovered' }));
  __resetDiscoveriesForTests();
  localStorage.setItem('locai:model-discovery:v1', JSON.stringify(legacy));
  __reloadDiscoveriesForTests();
  const byModel = Object.fromEntries(discoveries().map(d => [d.model, d.lifecycle]));
  assert.deepEqual(byModel, {
    'gpt-6-sol-2026-09-22': 'alias', 'kimi-k2.5': 'retired', 'gemini-2.5-flash-image': 'deprecated',
    'gemini-flash-latest': 'alias', 'gpt-4o-audio-preview': 'ignored', 'gpt-9.9-nova-fixture': 'new',
  });
  assert.deepEqual(pendingDiscoveries().map(d => d.model), ['gpt-9.9-nova-fixture'], 'six stored "new" records collapse to the one genuinely new model');
});

await provesAsync({ claim: 'models.new_model_indicator', id: 'v6666.d.indicator_new_only', evidence: 'production-mount', sourceRef: 'src/components/NewModelsIndicator.tsx + NewModelsSpace.tsx ← pendingDiscoveries / nonChatDiscoveries' }, async () => {
  __resetDiscoveriesForTests();
  recordRawCatalog('gemini', ['gemini-flash-latest'], { now: 0 });   // v6.8.8.5 Gate D: the earlier (baseline) read, so the models below are seen after it
  recordRawCatalog('gemini', ['gemini-2.5-flash-image', 'gemini-flash-latest', 'gemini-3.8-flash', 'veo-9.0-generate', 'gemini-9-pro', 'gemini-embedding-9']);
  recordRawCatalog('kimi', ['kimi-k2.5', 'moonshot-v1-8k']);
  let r!: TestRenderer.ReactTestRenderer;
  await act(async () => { r = TestRenderer.create(<NewModelsIndicator onOpen={() => {}} />); });
  const pill = r.root.findAll(n => n.type === 'button' && n.props['aria-haspopup'] === 'dialog')[0];
  assert.match(String(pill.props.title), /^2 new models /, 'the new chat model AND the new video model light the pill; embedding does not');
  r.unmount();
  await act(async () => { r = TestRenderer.create(<NewModelsSpace />); });
  /* v6.8.8.12 s2B (0.3): a closed "other models" fold draws nothing until opened. */
  await act(async () => { r.root.findAll(n => typeof n.type === 'string' && n.props['data-nm-nonchat'] !== undefined)[0]?.findAll(n => n.type === 'button' && n.props.className === 'ui-disclosure-button')[0]?.props.onClick(); });
  const cards = () => r.root.findAll(n => n.type === 'article' && n.props['data-discovery'] && !/fable|terra|carbon|hydrogen/.test(n.props['data-discovery'])).map(n => n.props['data-discovery']).sort();
  assert.deepEqual(cards(), ['gemini:gemini-9-pro', 'gemini:veo-9.0-generate'], 'only New / Unqualified models get a card — never deprecated, alias, retired, supported or embedding');
  /* v6.8.8.5 Gate B (B1, B4): the Hub preset route is gone; a model goes to the Hub as one "Integrate N with the Hub" job, and only a picked CHAT
     model counts, and only once it is ready (step 3). A non-chat model is never a crew candidate. */
  r.unmount();
  let sent = 0;
  await act(async () => { r = TestRenderer.create(<NewModelsSpace onIntegrate={() => { sent++; }} />); });
  await act(async () => { r.root.findAll(n => typeof n.type === 'string' && n.props['data-nm-nonchat'] !== undefined)[0]?.findAll(n => n.type === 'button' && n.props.className === 'ui-disclosure-button')[0]?.props.onClick(); });
  const pick = async (key: string) => { await act(async () => { r.root.findAll(n => typeof n.type === 'string' && n.props['data-nm-select'] === key)[0].props.onClick(); }); };
  assert.equal(r.root.findAll(n => n.props['data-route'] === 'hub' || n.props['data-route'] === 'hub-alt').length, 0, 'no Hub preset route on any card');
  await pick('gemini:veo-9.0-generate');
  const go = () => r.root.findAll(n => n.type === 'button' && n.props['data-integrate-picked'] !== undefined)[0];
  assert.equal(go().props.disabled, true, 'a non-chat model alone cannot be integrated');
  await pick('gemini:gemini-9-pro');
  assert.equal(go().props.disabled, true, 'a chat model that is not ready (only listed) cannot be integrated yet');
  assert.match(r.root.findAll(n => n.type === 'span' && n.props['data-integrate-not-ready'] !== undefined)[0].children.join(''), /gemini-9-pro/, 'the chat model that is not ready is named, the video model is not');
  assert.equal(sent, 0, 'nothing was sent');
  r.unmount();
});

// ── Lifecycle TRANSITIONS without rediscovery (owner amendment) ─────────────
proves({ claim: ['model.discovery.live_not_support', 'gemini.catalog.discovery_support_split', 'models.lifecycle_transitions'], id: 'v6666.d.new_to_supported', evidence: ['production-behavior', 'production-callsite'], sourceRef: 'modelDiscovery.discoveries → reconcileStored ← hubRoster.registerLiveModels' }, () => {
  __resetDiscoveriesForTests();
  recordRawCatalog('gemini', ['gemini-9-ultra']);
  assert.deepEqual(pendingDiscoveries().map(d => d.model), ['gemini-9-ultra'], 'starts New');
  let notified = 0;
  const off = subscribeDiscoveries(() => { notified++; });
  // v6.7 — being LISTED by the provider (live registration) is NOT being qualified. No contract, no curated profile, no price ⇒ still New.
  registerLiveModels('gemini-chat', [{ id: 'gemini-9-ultra', label: 'offered in the picker' }]);
  assert.ok(notified > 0, 'readers are still told to re-read when the roster changes');
  const d = discoveries().find(x => x.model === 'gemini-9-ultra')!;
  assert.equal(d.lifecycle, 'new', 'a merely-listed id does not read as supported');
  assert.deepEqual(pendingDiscoveries().map(x => x.model), ['gemini-9-ultra'], 'and keeps alerting until LocAI has qualified it');
  // …while an id LocAI HAS qualified (exact contract) is supported the moment it is live, without any rediscovery.
  recordRawCatalog('anthropic', ['claude-sonnet-5-5']);
  registerLiveModels('anthropic-chat', [{ id: 'claude-sonnet-5-5', label: 'Claude Sonnet 5.5' }]);
  const q = discoveries().find(x => x.model === 'claude-sonnet-5-5')!;
  assert.equal(q.lifecycle, 'supported'); assert.equal(q.state, 'supported');
  off();
});

proves({ claim: 'models.lifecycle_transitions', id: 'v6666.d.supported_to_retired', evidence: 'production-behavior', sourceRef: 'modelDiscovery.tombstoneModel / reconcileRawId ← modelLifecycle.setLifecycleOverride' }, () => {
  __resetDiscoveriesForTests();
  recordRawCatalog('openai', ['gpt-6-luna', 'gpt-6-sol']);
  assert.equal(discoveries().find(x => x.model === 'gpt-6-luna')!.lifecycle, 'supported');
  let notified = 0;
  const off = subscribeDiscoveries(() => { notified++; });
  // Retired by an explicit tombstone — no catalog fetch.
  tombstoneModel('openai', 'gpt-6-luna', { source: 'owner: retired', replacement: 'gpt-6-sol' });
  off();
  assert.ok(notified > 0, 'a new tombstone notifies readers');
  const luna = discoveries().find(x => x.model === 'gpt-6-luna')!;
  assert.equal(luna.lifecycle, 'retired'); assert.notEqual(luna.state, 'supported');
  // A profile override is visible without rediscovery; explicit retirement persists it.
  setLifecycleOverride('openai', 'gpt-6-sol', 'retired');
  assert.equal(discoveries().find(x => x.model === 'gpt-6-sol')!.lifecycle, 'retired');
  tombstoneModel('openai', 'gpt-6-sol', { source: 'LocAI model profile lifecycle' });
  clearLifecycleOverride('openai', 'gpt-6-sol');
  assert.equal(discoveries().find(x => x.model === 'gpt-6-sol')!.lifecycle, 'retired', 'the tombstone outlives the override');
  assert.deepEqual(recordRawCatalog('openai', ['gpt-6-luna', 'gpt-6-sol']), [], 'a provider still listing them cannot resurrect them as New');
  assert.deepEqual(pendingDiscoveries(), []);
});

finishEvidenceSuite('v6.6.6.6 Gate D — lifecycle registry, tombstones, non-chat discovery');
