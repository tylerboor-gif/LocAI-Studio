// v6.8.7.1 browse-b (Owner Checkpoint B) probes, against fixtures on Linux: the LocAI Browser twin (same page scripts) for
// the Commit rules and Stop, and a scripted launcher for the live search, fetch and first-words probes.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { KIT_ROOT, loadProbeList } from './kit.mjs';
import { run as commitRules } from './probes/browse-commit-rules.mjs';
import { run as stopTelegraph } from './probes/browse-stop-telegraph.mjs';
import { run as takeover } from './probes/browse-takeover.mjs';
import { run as liveSearch, ENGINE_IDS, LIVE_QUERY } from './probes/browse-live-search.mjs';
import { run as liveFetch, LIVE_PAGES } from './probes/browse-live-fetch.mjs';
import { run as freshAnswer, pageOutcomes } from './probes/browse-fresh-answer.mjs';
import { run as keychain } from './probes/browse-keychain.mjs';

const twin = { root: KIT_ROOT, platform: 'linux', twin: true, event: () => {} };
const json = (b, status = 200) => new Response(JSON.stringify(b), { status, headers: { 'content-type': 'application/json' } });
const ndjson = (frames) => new Response(frames.map(f => JSON.stringify(f)).join('\n') + '\n', { status: 200 });

test('browse-b: the stage is browse-a plus the seven new probes, each with failure detail', () => {
  const { list } = loadProbeList(KIT_ROOT);
  assert.deepEqual(list.stages['browse-b'], [...list.stages['browse-a'], 'browse-live-search', 'browse-live-fetch', 'browse-fresh-answer', 'browse-commit-rules', 'browse-stop-telegraph', 'browse-takeover', 'browse-keychain']);
  for (const id of list.stages['browse-b'].slice(list.stages['browse-a'].length)) assert.equal(list.probes[id].detail, true, id);
});

test('browse-commit-rules: every Commit rule refuses on its fixture, search stays Interact (twin)', async () => {
  const r = await commitRules(twin);
  assert.equal(r.status, 'pass', JSON.stringify(r)); assert.equal(r.metrics.matched, r.metrics.checked); assert.ok(r.metrics.checked >= 11);
  assert.deepEqual(await commitRules({ ...twin, twin: false }), { status: 'not-run', code: 'PLATFORM' });
});

test('browse-stop-telegraph: Stop at 300 ms of a 1.5 s delay cancels the step; nothing typed (twin)', async () => {
  const r = await stopTelegraph(twin);
  assert.equal(r.status, 'pass', JSON.stringify(r)); assert.equal(r.metrics.cancelled, true); assert.equal(r.metrics.fieldEmpty, true);
  assert.ok(r.metrics.stopToAnswerMs < 1500, 'answered at Stop, not at the end of the delay');
});

test('browse-takeover: needs Ty at the keyboard; NOT RUN without him', async () => {
  assert.deepEqual(await takeover({ ...twin, ask: null }), { status: 'not-run', code: 'OWNER_CHECK_NEEDED' });
});

test('browse-keychain: Ty says whether macOS asked for keychain access; yes fails, no passes, skipped is NOT RUN', async () => {
  assert.deepEqual(await keychain({ ...twin, ask: null }), { status: 'not-run', code: 'OWNER_CHECK_NEEDED' });
  assert.deepEqual(await keychain({ ...twin, ask: async () => 'n' }), { status: 'pass', code: 'NO_KEYCHAIN_PROMPT', metrics: { keychainPrompted: false } });
  assert.deepEqual(await keychain({ ...twin, ask: async () => 'Yes' }), { status: 'fail', code: 'KEYCHAIN_PROMPTED', metrics: { keychainPrompted: true } });
  assert.deepEqual(await keychain({ ...twin, ask: async () => 'maybe' }), { status: 'not-run', code: 'OWNER_ANSWER_UNCLEAR' });
  assert.deepEqual(await keychain({ ...twin, ask: async () => null }), { status: 'not-run', code: 'OWNER_SKIPPED' });
  assert.deepEqual(await keychain({ ...twin, twin: false, ask: async () => 'n' }), { status: 'not-run', code: 'PLATFORM' });
});

test('browse-fresh-answer pageOutcomes: loaded, timed out, stalled, main thread blocked, failed (no page text)', () => {
  const m = pageOutcomes([
    { docId: 'doc-1', text: 'secret page words', fetchMs: 900 },
    { url: 'https://a.example/x', code: 'load-timeout', phase: 'committed', lateMs: 3, fetchMs: 12003 },
    { url: 'https://b.example/y', code: 'load-timeout', phase: 'provisional', lateMs: 8400, fetchMs: 20400 },
  ]);
  assert.deepEqual(m, { page1Loaded: true, page1Ms: 900, page2Loaded: false, page2Ms: 12003, page2LateMs: 3, page2_STALLED_AFTER_PAGE_ARRIVED: true,
    page3Loaded: false, page3Ms: 20400, page3LateMs: 8400, page3_STALLED_MAIN_THREAD_BLOCKED: true, mainThreadBlocked: true });
  const t = pageOutcomes([{ code: 'load-timeout', phase: 'provisional', lateMs: 0 }, { code: 'budget', phase: 'requested' }, { code: 'http-refused', phase: 'provisional' }]);
  assert.equal(t.page1_TIMED_OUT_WAITING_FOR_SITE, true); assert.equal(t.page2_TIMED_OUT_NOT_STARTED, true); assert.equal(t.page3_FAILED_HTTP_REFUSED, true); assert.equal(t.mainThreadBlocked, false);
  assert.ok(!JSON.stringify(m).includes('secret'), 'no page text in the metrics');
});

test('browse-live-search: per engine results or engine-blocked, through the launcher route; consent off is NOT RUN', async () => {
  const asked = [], lifecycle = [];
  const fetchImpl = async (url, init) => {
    const path = new URL(url).pathname, b = JSON.parse(init.body);
    if (path !== '/tai/native/web/search') { lifecycle.push(path); return json(path === '/tai/native/stop' ? { state: 'stopped' } : { ok: true }); }
    asked.push(b);
    const id = b.engines[0];
    return json(id === 'google' ? { ok: false, code: 'all-engines-blocked', attempts: [{ engine: id, code: 'engine-blocked', ms: 900, count: 0 }] } : { ok: true, engine: id, results: [{}, {}, {}], attempts: [{ engine: id, code: 'ok', ms: 1200, count: 3, method: 'engine' }] });
  };
  const r = await liveSearch({ fetchImpl });
  assert.equal(r.status, 'pass'); assert.equal(r.code, 'SOME_ENGINES_ANSWERED'); assert.equal(r.metrics.enginesWithResults, 3);
  assert.equal(r.metrics.googleBlocked, true); assert.equal(r.metrics.duckduckgoResults, 3); assert.equal(r.detail.googleCode, 'engine-blocked');
  assert.deepEqual(asked.map(b => b.engines[0]), ENGINE_IDS); assert.ok(asked.every(b => b.query === LIVE_QUERY), 'only the fixed query leaves the Mac');
  // v6.8.7.1.1: LocAI Browser's cold start is timed (quit, then started), and it quits again at the end of the probe.
  assert.deepEqual(lifecycle, ['/tai/native/stop', '/tai/native/ensure', '/tai/native/stop']); assert.ok(r.metrics.browserColdStartMs >= 0);
  const off = await liveSearch({ fetchImpl: async () => json({ code: 'consent', error: 'off' }, 403) });
  assert.equal(off.code, 'BROWSER_READ_OFF'); assert.equal(off.status, 'not-run');
  const down = await liveSearch({ fetchImpl: async () => { const e = new TypeError('fetch failed'); e.cause = { code: 'ECONNREFUSED' }; throw e; } });
  assert.equal(down.code, 'LOCAI_NOT_RUNNING');
});

test('browse-live-search: an engine with 0 results that is not walled names why (v6.8.7.1.1)', async () => {
  const fetchImpl = async (url, init) => {
    const path = new URL(url).pathname, b = JSON.parse(init.body);
    if (path !== '/tai/native/web/search') return json({ state: 'stopped' });
    const id = b.engines[0];
    if (id === 'google') return json({ ok: false, code: 'no-results', attempts: [{ engine: id, code: 'no-results', ms: 181, count: 0, zeroReason: 'LANDED_ELSEWHERE' }] });
    if (id === 'bing') return json({ ok: false, code: 'no-results', attempts: [{ engine: id, code: 'http-refused', ms: 90, count: 0 }] });
    return json({ ok: true, engine: id, results: [{}], attempts: [{ engine: id, code: 'ok', ms: 1000, count: 1 }] });
  };
  const r = await liveSearch({ fetchImpl });
  assert.equal(r.status, 'pass'); assert.equal(r.metrics.googleBlocked, false);
  assert.equal(r.metrics.googleWhy_LANDED_ELSEWHERE, true, 'the reason survives a passing receipt as a metric');
  assert.equal(r.metrics.bingWhy_CODE_HTTP_REFUSED, true);
  assert.ok(!Object.keys(r.metrics).some(k => k.startsWith('duckduckgoWhy')), 'an engine with results names no reason');
});

test('browse-takeover: the look is taken after Enter; a click during the 2 s delay pauses the step; each layer counted (twin)', async () => {
  const r = await takeover({ ...twin, ask: async () => '', twin: { click: (call) => setTimeout(() => { void call('fixture-owner-input'); }, 2600) } });
  assert.equal(r.status, 'pass', JSON.stringify(r)); assert.equal(r.code, 'TAKEOVER_PAUSED_STEP');
  assert.equal(r.metrics.takeover, true); assert.equal(r.metrics.ownerInputs, 1); assert.equal(r.metrics.monitorEventsSeen, 1); assert.equal(r.metrics.ownerEventsSent, 1);
  assert.equal(r.metrics.launcherReceived, 1, 'the owner-input event reached the supervisor');
  assert.equal(r.metrics.actedBeforeClick, 1, 'one step ran before the click; the next was refused');
  assert.ok(r.metrics.browserColdStartMs >= 0);
  const none = await takeover({ ...twin, ask: async () => '', twin: { click: () => {} } });
  assert.equal(none.status, 'not-run'); assert.equal(none.code, 'NO_OWNER_CLICK'); assert.equal(none.detail.where, 'APP_SAW_NO_EVENT');
});

test('browse-live-fetch: three fixed pages, time and characters each', async () => {
  const fetchImpl = async (url, init) => { const b = JSON.parse(init.body); return json(b.url === LIVE_PAGES.govuk ? { code: 'load-timeout', error: 'slow' } : { doc: { chars: 9000, fetchMs: 800, loadMs: 600, truncated: false, method: 'main' } }, b.url === LIVE_PAGES.govuk ? 502 : 200); };
  const r = await liveFetch({ fetchImpl });
  assert.equal(r.status, 'fail'); assert.equal(r.code, 'SOME_PAGES_FAILED'); assert.equal(r.metrics.appleChars, 9000); assert.equal(r.detail.govukCode, 'load-timeout');
});

test('browse-fresh-answer: search, fetch, then first words on Apple and on Qwen; counts reported as estimated', async () => {
  const fetchImpl = async (url, init) => {
    const path = new URL(url).pathname, b = init?.body ? JSON.parse(init.body) : {};
    if (path === '/tai/native/web/search') return json({ ok: true, results: [{ url: 'https://a.example/' }, { url: 'https://b.example/' }], attempts: [] });
    if (path === '/tai/native/web/fetch') return json({ docs: [{ docId: 'd1', text: 'News text.', chars: 10 }, { url: 'https://b.example/', code: 'load-failed' }] });
    if (path === '/tai/native/invoke' && b.op === 'open') return ndjson([{ t: 'result', result: {} }]);
    if (path === '/tai/native/invoke' && b.op === 'respond') { assert.match(b.args.prompt, /\[W1\] <<<\nNews text\.\n>>>/); return ndjson([{ t: 'stream', chunk: { delta: 'Today' } }, { t: 'result', result: { text: 'Today…' } }]); }
    if (path === '/tai/native/invoke') return ndjson([{ t: 'result', result: {} }]);
    if (path === '/tai/local/status') return json({ state: 'ready' });
    if (path === '/tai/local/generate') return ndjson([{ type: 'text', text: 'Today' }, { type: 'completed' }]);
    return json({});
  };
  const r = await freshAnswer({ fetchImpl });
  assert.equal(r.status, 'pass'); assert.equal(r.code, 'BOTH_ANSWERED'); assert.equal(r.metrics.pages, 1); assert.equal(r.metrics.contextCountingExact, false);
  assert.ok(r.metrics.appleFirstWordsMs >= 0 && r.metrics.qwenFirstWordsMs >= 0);
  // v6.8.7.3 Gate 0: measured, not a constant: native counts for every text make it exact.
  const exact = await freshAnswer({ fetchImpl: async (url, init) => { const b = init?.body ? JSON.parse(init.body) : {}; if (new URL(url).pathname === '/tai/native/invoke' && b.op === 'countTokens') return ndjson([{ t: 'result', result: { counts: b.args.texts.map(() => 5), basis: 'native' } }]); return fetchImpl(url, init); } });
  assert.equal(exact.metrics.contextCountingExact, true); assert.ok(exact.metrics.countMs >= 0);
});

// v6.8.7.2 Gate 0 (Ty's browse-b on 5ccacf9a: WRONG_CODE, "stale-observation: … (unknown-observation)"): his clicks
// landed while the look left the three-slot cache. Owner input during the pause must still end as a takeover.
test('browse-takeover: owner input wins even when the look was dropped during the pause (twin)', async () => {
  const click = (call) => setTimeout(async () => { await call('fixture-owner-input'); for (let i = 0; i < 4; i++) await call('observe'); }, 2600);
  const r = await takeover({ ...twin, ask: async () => '', twin: { click } });
  assert.equal(r.status, 'pass', JSON.stringify(r)); assert.equal(r.code, 'TAKEOVER_PAUSED_STEP');
  assert.equal(r.metrics.takeover, true);
});

test('browse-fresh-answer pageOutcomes: names the route that ended each read and the page readiness (v6.8.7.2)', () => {
  const m = pageOutcomes([{ docId: 'a', readOn: 'ready-complete', readyState: 'complete', fetchMs: 900 }, { docId: 'b', partial: true, readOn: 'deadline', readyState: 'interactive', fetchMs: 12000 }]);
  assert.equal(m.page1ReadOn_READY_COMPLETE, true); assert.equal(m.page1ReadyState_COMPLETE, true);
  assert.equal(m.page2ReadOn_DEADLINE, true); assert.equal(m.page2Partial, true); assert.equal(m.page2ReadyState_INTERACTIVE, true);
});
