// v6.8.8.5 session 4, Gate D (D1, D2 baseline): scheduled discovery for DeepSeek, Z.ai and Alibaba; a provider's first list is a baseline.
//   a  DeepSeek    GET /deepseek/v1/models (Bearer) -> every id recorded; the first read is a baseline (not fresh), a later read with one new id makes that id fresh.
//   b  Z.ai        GET /zai/api/paas/v4/models: 200 recorded; 404 is "Z.ai offers no model list at this address" (modelCheck noList), answered not failed,
//                  and the next run comes at the ordinary four-hour interval (timers driven by hand, no wall clock).
//   c  Alibaba     fetchAlibabaCatalog pages /api/v1/models on the active profile's /alibaba-api/<region>/<workspace> base and records; a failed page is not recorded.
//   d  (the mounted App's job map is in tests/mounted-ui/app-root.tsx: the runner compiles App.tsx only for that file)
//   e  baseline per provider: 50 ids of a provider's first read make 0 fresh (and stay on New models); an existing provider with records is not re-baselined.
// Real fetchDeepSeekCatalog / fetchZaiCatalog / fetchAlibabaCatalog, modelCheck, modelDiscovery and the mounted App; fetch is a stand-in. $0, no network.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { fetchDeepSeekCatalog, DEEPSEEK_MODELS_PATH } from '../../src/utils/deepseek';
import { fetchZaiCatalog, ZAI_NO_MODEL_LIST } from '../../src/utils/zai';
import { fetchAlibabaCatalog } from '../../src/utils/alibaba';
import { saveAlibabaProfile, activeAlibabaProfile } from '../../src/utils/providerConnections';
import {
  recordRawCatalog, freshDiscoveries, backlogDiscoveries, pendingDiscoveries, discoveries, __resetDiscoveriesForTests, __reloadDiscoveriesForTests, acknowledgeDiscoveries,
} from '../../src/utils/modelDiscovery';
import {
  startModelChecks, modelCheckState, failedModelChecks, unlistedModelChecks, lastModelCheckAt,
  MODEL_CHECK_INTERVAL_MS, MODEL_CHECK_LAUNCH_DELAY_MS, type ModelCheckJobs,
} from '../../src/utils/modelCheck';
import { proves, provesAsync, finishEvidenceSuite } from '../support/evidence';

const claim = undefined as never;
const ID = (s: string) => `v6885.s4.gated.${s}`;
const flush = () => new Promise(res => setTimeout(res, 0));
const body = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status, headers: { 'content-type': 'application/json' } });
const BASELINE_KEY = 'locai.discovery.baselineRead.v1';
const reset = () => { __resetDiscoveriesForTests(); for (const k of ['locai.modelCheck.v1', 'locai.discovery.ackAt.v1', BASELINE_KEY]) localStorage.removeItem(k); };
const origFetch = globalThis.fetch;
const origNow = Date.now;

/* ── a · DeepSeek ───────────────────────────────────────────────────────────────────────────────────────────────────────── */
await provesAsync({ claim, id: ID('a.deepseek_list_is_recorded_first_read_is_a_baseline_a_later_new_id_is_fresh'), evidence: ['production-behavior', 'wire-request'], sourceRef: 'deepseek.ts fetchDeepSeekCatalog → providerConsole.consoleRequest → modelDiscovery.recordRawCatalog' }, async () => {
  reset();
  const calls: Array<{ url: string; method?: string; auth: string | null }> = [];
  let listed = [{ id: 'deepseek-chat', object: 'model', owned_by: 'deepseek' }, { id: 'deepseek-reasoner', object: 'model', owned_by: 'deepseek' }];
  globalThis.fetch = (async (url: RequestInfo | URL, init?: RequestInit) => { calls.push({ url: String(url), method: init?.method, auth: new Headers(init?.headers).get('Authorization') }); return body({ object: 'list', data: listed }); }) as typeof fetch;
  try {
    assert.equal(DEEPSEEK_MODELS_PATH, '/v1/models');
    assert.deepEqual(await fetchDeepSeekCatalog('ds-fixture'), { ids: ['deepseek-chat', 'deepseek-reasoner'] });
    assert.deepEqual(calls, [{ url: '/deepseek/v1/models', method: 'GET', auth: 'Bearer ds-fixture' }], 'one GET on the mediated DeepSeek base with the key as a Bearer token');
    assert.deepEqual(discoveries().filter(d => d.provider === 'deepseek').map(d => d.model).sort(), ['deepseek-chat', 'deepseek-reasoner'], 'every id the list returned is recorded');
    assert.equal(modelCheckState().providers.deepseek?.ok, true, 'the list read is marked as checked');
    assert.deepEqual(freshDiscoveries(), [], 'the first read of a provider is a baseline: nothing in it is fresh news');
    listed = [...listed, { id: 'deepseek-v9-fixture-new', object: 'model', owned_by: 'deepseek' }];
    assert.equal((await fetchDeepSeekCatalog('ds-fixture')).ids.length, 3);
    assert.deepEqual(freshDiscoveries().map(d => `${d.provider}:${d.model}`), ['deepseek:deepseek-v9-fixture-new'], 'a second read with one new id makes exactly that id fresh');
    // failures: no key reads nothing; an HTTP error is an error string, nothing recorded
    calls.length = 0;
    assert.deepEqual(await fetchDeepSeekCatalog(''), { ids: [], error: 'No API key saved' }); assert.equal(calls.length, 0, 'no key, no request');
    globalThis.fetch = (async () => body({ error: 'bad key' }, 401)) as typeof fetch;
    assert.match((await fetchDeepSeekCatalog('ds-bad')).error!, /^401 /);
  } finally { globalThis.fetch = origFetch; }
});

/* ── b · Z.ai ───────────────────────────────────────────────────────────────────────────────────────────────────────────── */
await provesAsync({ claim, id: ID('b.zai_list_is_recorded_a_404_is_no_list_answered_not_failed_next_run_at_the_normal_interval'), evidence: ['production-behavior', 'wire-request'], sourceRef: 'zai.ts fetchZaiCatalog → modelCheck runModelCheck/startModelChecks ({ noList } result, timers by hand)' }, async () => {
  reset();
  const calls: string[] = []; let status = 200;
  globalThis.fetch = (async (url: RequestInfo | URL) => { calls.push(String(url)); return status === 200 ? body({ data: [{ id: 'glm-fixture-1' }, { id: 'glm-fixture-2' }] }) : body({ error: 'nope' }, status); }) as typeof fetch;
  try {
    // 200 → recorded
    assert.deepEqual(await fetchZaiCatalog('zai-fixture'), { ids: ['glm-fixture-1', 'glm-fixture-2'] });
    assert.deepEqual(calls, ['/zai/api/paas/v4/models']);
    assert.deepEqual(discoveries().filter(d => d.provider === 'zai').map(d => d.model).sort(), ['glm-fixture-1', 'glm-fixture-2']);
    // 404 / 405 / 501 → noList (the sentence, not an error); other statuses are errors
    for (const s of [404, 405, 501]) { status = s; const r = await fetchZaiCatalog('zai-fixture'); assert.equal(r.error, undefined); assert.equal(r.noList, `${ZAI_NO_MODEL_LIST} (HTTP ${s})`); assert.deepEqual(r.ids, []); }
    assert.equal(ZAI_NO_MODEL_LIST, 'Z.ai offers no model list at this address');
    status = 500; assert.match((await fetchZaiCatalog('zai-fixture')).error!, /^500 /);
    assert.equal((await fetchZaiCatalog('')).error, 'No API key saved');

    // the scheduled check, timers driven by hand: a 404 is an answer, not a failure, and the next run is at the ordinary interval
    reset(); calls.length = 0; status = 404;
    const timeouts: Array<{ fn: () => void; ms: number }> = [], intervals: Array<{ fn: () => void; ms: number }> = [];
    const timers = { setTimeout: ((fn: () => void, ms: number) => { timeouts.push({ fn, ms }); return 1; }) as unknown as typeof setTimeout, clearTimeout: (() => {}) as typeof clearTimeout,
      setInterval: ((fn: () => void, ms: number) => { intervals.push({ fn, ms }); return 2; }) as unknown as typeof setInterval, clearInterval: (() => {}) as typeof clearInterval };
    const jobs: ModelCheckJobs = { zai: async () => { const r = await fetchZaiCatalog('zai-fixture'); return r.noList ? { noList: r.noList } : r.error; } };   // the same job App.tsx builds
    const stop = startModelChecks(() => jobs, { timers });
    assert.equal(timeouts[0].ms, MODEL_CHECK_LAUNCH_DELAY_MS); assert.equal(intervals[0].ms, MODEL_CHECK_INTERVAL_MS, 'the next run is the ordinary four-hour interval');
    timeouts[0].fn(); await flush(); await flush();
    assert.equal(calls.length, 1);
    assert.deepEqual(modelCheckState().providers.zai && { ok: modelCheckState().providers.zai!.ok, noList: modelCheckState().providers.zai!.noList, error: modelCheckState().providers.zai!.error }, { ok: true, noList: 'Z.ai offers no model list at this address (HTTP 404)', error: undefined });
    assert.deepEqual(failedModelChecks(), [], 'not counted as failed');
    assert.deepEqual(unlistedModelChecks().map(u => [u.provider, u.reason]), [['zai', 'Z.ai offers no model list at this address (HTTP 404)']], 'said plainly as "no list"');
    assert.equal(lastModelCheckAt(), null, 'and not counted as a list that was read');
    intervals[0].fn(); await flush(); await flush();
    assert.equal(calls.length, 1, 'answered: it is not asked again right away like a failure would be');
    Date.now = () => origNow() + MODEL_CHECK_INTERVAL_MS;
    try { intervals[0].fn(); await flush(); await flush(); } finally { Date.now = origNow; }
    assert.equal(calls.length, 2, 'it is asked again at the next four-hour run');
    // a 500 on the other hand is a failure, listed with its reason
    reset(); status = 500; timeouts[0].fn(); await flush(); await flush();
    assert.deepEqual(failedModelChecks().map(f => f.provider), ['zai']); assert.deepEqual(unlistedModelChecks(), []);
    stop();
  } finally { globalThis.fetch = origFetch; Date.now = origNow; }
});

/* ── c · Alibaba ────────────────────────────────────────────────────────────────────────────────────────────────────────── */
await provesAsync({ claim, id: ID('c.alibaba_pages_the_active_profile_catalog_and_records_it'), evidence: ['production-behavior', 'wire-request'], sourceRef: 'alibaba.ts fetchAlibabaCatalog (moved out of AlibabaProfileManager) → consoleRequest pagination → recordRawCatalog / recordAlibabaProfileSweep' }, async () => {
  reset();
  const profile = saveAlibabaProfile({ profileId: 'gate-d-fixture', label: 'Gate D fixture', region: 'ap-northeast-1', workspaceId: 'fixture-workspace', active: true }, 'ali-fixture-key');
  assert.equal(activeAlibabaProfile()?.profileId, 'gate-d-fixture');
  const calls: Array<{ url: string; auth: string | null; method?: string }> = [];
  globalThis.fetch = (async (url: RequestInfo | URL, init?: RequestInit) => {
    calls.push({ url: String(url), auth: new Headers(init?.headers).get('Authorization'), method: init?.method });
    return calls.length === 1 ? body({ data: [{ id: 'qwen-gated-one', capabilities: ['text'] }], next_page_token: 'p2' }) : body({ data: [{ model_id: 'wan-gated-two' }], has_more: false });
  }) as typeof fetch;
  try {
    const read = await fetchAlibabaCatalog(profile, { sweep: true, now: 1_800_000_000_000 });
    const base = '/alibaba-api/ap-northeast-1/fixture-workspace';
    assert.deepEqual(calls.map(c => c.url), [`${base}/api/v1/models`, `${base}/api/v1/models?page_token=p2`], 'pages through /api/v1/models on the profile\'s own base');
    assert.ok(calls.every(c => c.method === 'GET' && c.auth === 'Bearer ali-fixture-key'), 'the profile\'s own key, GET only');
    assert.equal(read.ok, true); assert.equal(read.status, 200); assert.deepEqual(read.rows.map(r => r.id), ['qwen-gated-one', 'wan-gated-two']); assert.equal(read.error, undefined);
    const rec = discoveries().filter(d => d.provider === 'alibaba');
    assert.deepEqual(rec.map(d => d.model).sort(), ['qwen-gated-one', 'wan-gated-two'], 'both pages recorded');
    assert.match(rec[0].account!, /gate-d-fixture · ap-northeast-1 · fixture-workspace/); assert.equal(rec[0].facts?.sourceEndpoint?.endsWith('/api/v1/models'), true);
    assert.deepEqual(freshDiscoveries(), [], 'its first read is a baseline too');
    // a rejected page: not ok, an error sentence, nothing new recorded
    calls.length = 0; const before = discoveries().length;
    globalThis.fetch = (async () => body({ message: 'no' }, 403)) as typeof fetch;
    const bad = await fetchAlibabaCatalog(profile, { sweep: true });
    assert.equal(bad.ok, false); assert.equal(bad.error, 'Alibaba rejected the catalog read · HTTP 403'); assert.equal(discoveries().length, before);
    // a profile with no valid region/workspace is an error, not a request
    let reached = 0; globalThis.fetch = (async () => { reached++; return body({}); }) as typeof fetch;
    const broken = await fetchAlibabaCatalog({ ...profile, workspaceId: 'bad workspace!' }, { sweep: true });
    assert.equal(broken.ok, false); assert.match(broken.error!, /no valid region and workspace/); assert.equal(reached, 0);
  } finally { globalThis.fetch = origFetch; }
});

/* ── e · baseline per provider ──────────────────────────────────────────────────────────────────────────────────────────── */
proves({ claim, id: ID('e.a_providers_first_read_is_a_baseline_an_existing_provider_stays_as_before'), evidence: 'production-behavior', sourceRef: 'modelDiscovery.recordRawCatalog (baselineReads / noteBaselineRead), freshDiscoveries / backlogDiscoveries' }, () => {
  reset();
  const ids50 = Array.from({ length: 50 }, (_, i) => `deepseek-fixture-model-${i}`);
  assert.deepEqual(recordRawCatalog('deepseek', ids50, { now: 10 }), [], 'recordRawCatalog returns nothing for a provider\'s first read');
  assert.equal(freshDiscoveries().length, 0, '50 ids of a new provider\'s first read: 0 fresh');
  assert.equal(pendingDiscoveries().filter(d => d.provider === 'deepseek').length, 50, 'they are all still on New models (pending), as backlog');
  assert.equal(backlogDiscoveries().filter(d => d.provider === 'deepseek').length, 50);
  assert.ok(discoveries().filter(d => d.provider === 'deepseek').every(d => d.baseline === true));
  assert.ok(JSON.parse(localStorage.getItem(BASELINE_KEY)!).deepseek, 'the baseline read is remembered per provider');
  // never re-baselined: the next read's new id is fresh, whatever the time
  const later = recordRawCatalog('deepseek', [...ids50, 'deepseek-fixture-model-new'], { now: 20 });
  assert.deepEqual(later.map(d => d.model), ['deepseek-fixture-model-new']); assert.deepEqual(freshDiscoveries().map(d => d.model), ['deepseek-fixture-model-new']);
  assert.equal(discoveries().find(d => d.model === 'deepseek-fixture-model-new')!.baseline, undefined);
  // a second provider added later has its own baseline; the first provider still reports fresh news
  assert.deepEqual(recordRawCatalog('zai', Array.from({ length: 50 }, (_, i) => `glm-fixture-${i}`), { now: 30 }), []);
  assert.deepEqual(freshDiscoveries().map(d => d.model), ['deepseek-fixture-model-new'], 'still only the one real newcomer');
  assert.deepEqual(recordRawCatalog('zai', ['glm-fixture-0', 'glm-fixture-new'], { now: 40 }).map(d => d.model), ['glm-fixture-new']);
});

proves({ claim, id: ID('e.an_existing_provider_with_stored_records_is_not_baselined'), evidence: 'production-behavior', sourceRef: 'modelDiscovery.recordRawCatalog baseline rule: no records for the provider and no baseline mark' }, () => {
  reset();
  localStorage.setItem('locai:model-discovery:v1', JSON.stringify([{ provider: 'gemini', model: 'gemini-9-old-fixture', firstSeenAt: 1, lastSeenAt: 1, source: 'raw-catalog', state: 'discovered' }]));
  __reloadDiscoveriesForTests(); acknowledgeDiscoveries(5);   // Ty has looked at what was stored before
  const fresh = recordRawCatalog('gemini', ['gemini-9-old-fixture', 'gemini-9-after-upgrade'], { now: 50 });
  assert.deepEqual(fresh.map(d => d.model), ['gemini-9-after-upgrade'], 'a provider that already has records is never baselined: its first read after the upgrade still announces a new id');
  assert.deepEqual(freshDiscoveries().map(d => d.model), ['gemini-9-after-upgrade']);
  assert.equal(discoveries().find(d => d.model === 'gemini-9-old-fixture')!.baseline, undefined);
  reset();
});

finishEvidenceSuite('v6.8.8.5 session 4 Gate D — scheduled discovery for DeepSeek, Z.ai, Alibaba; a provider\'s first list is a baseline');
