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
import { run as freshAnswer } from './probes/browse-fresh-answer.mjs';

const twin = { root: KIT_ROOT, platform: 'linux', twin: true, event: () => {} };
const json = (b, status = 200) => new Response(JSON.stringify(b), { status, headers: { 'content-type': 'application/json' } });
const ndjson = (frames) => new Response(frames.map(f => JSON.stringify(f)).join('\n') + '\n', { status: 200 });

test('browse-b: the stage is browse-a plus the six new probes, each with failure detail', () => {
  const { list } = loadProbeList(KIT_ROOT);
  assert.deepEqual(list.stages['browse-b'], [...list.stages['browse-a'], 'browse-live-search', 'browse-live-fetch', 'browse-fresh-answer', 'browse-commit-rules', 'browse-stop-telegraph', 'browse-takeover']);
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

test('browse-live-search: per engine results or engine-blocked, through the launcher route; consent off is NOT RUN', async () => {
  const asked = [];
  const fetchImpl = async (url, init) => {
    const b = JSON.parse(init.body); asked.push(b);
    const id = b.engines[0];
    return json(id === 'google' ? { ok: false, code: 'all-engines-blocked', attempts: [{ engine: id, code: 'engine-blocked', ms: 900, count: 0 }] } : { ok: true, engine: id, results: [{}, {}, {}], attempts: [{ engine: id, code: 'ok', ms: 1200, count: 3, method: 'engine' }] });
  };
  const r = await liveSearch({ fetchImpl });
  assert.equal(r.status, 'pass'); assert.equal(r.code, 'SOME_ENGINES_ANSWERED'); assert.equal(r.metrics.enginesWithResults, 3);
  assert.equal(r.metrics.googleBlocked, true); assert.equal(r.metrics.duckduckgoResults, 3); assert.equal(r.detail.googleCode, 'engine-blocked');
  assert.deepEqual(asked.map(b => b.engines[0]), ENGINE_IDS); assert.ok(asked.every(b => b.query === LIVE_QUERY), 'only the fixed query leaves the Mac');
  const off = await liveSearch({ fetchImpl: async () => json({ code: 'consent', error: 'off' }, 403) });
  assert.equal(off.code, 'BROWSER_READ_OFF'); assert.equal(off.status, 'not-run');
  const down = await liveSearch({ fetchImpl: async () => { const e = new TypeError('fetch failed'); e.cause = { code: 'ECONNREFUSED' }; throw e; } });
  assert.equal(down.code, 'LOCAI_NOT_RUNNING');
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
});
