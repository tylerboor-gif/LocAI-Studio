// v6.8.8.9 session 2, Gate A (A4): the replay-qwen-cache step (probes/replay-qwen-cache.mjs, replay-readers-lib.mjs runQwenCache): her prefix
// cache's checkpoint interval measured at 512, 256 and 128 over eight made-up turns, Qwen restarted for each through the launcher's measure
// launch. A stand-in launcher at http://127.0.0.1:8890 (as locai-qwen-service.mjs answers), the real app bundle; $0, no Mac, no model,
// no network. Made-up numbers; no clock of today.
// Proves: cacheMetrics (medians of fresh tokens and prompt-reading ms, the first turn's, the peaks, under the ceiling, turns that ran);
// cacheChoice (a smaller interval only when it reads faster AND stays under the ceiling AND all eight turns ran, else 512); runQwenCache
// against the stand-in: MEASURED with metrics for i512, i256 and i128, the launches carried 512, 256, 128 in order, every prime carried
// tools, she is stopped at the end when she was not loaded (and launched again as configured when she was), QWEN_INTERVAL_NOT_HELD when
// health reports another interval, no URL ever holds /tai/pcc/; the probe-list entry.
import { test, before } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';
import { runQwenCache, cacheMetrics, cacheChoice, cacheSystem, cacheTurnText, CACHE_INTERVALS, CACHE_TURNS, appCode } from './probes/replay-readers-lib.mjs';
import * as step from './probes/replay-qwen-cache.mjs';

const root = fileURLToPath(new URL('../..', import.meta.url));
const list = JSON.parse(readFileSync(join(root, 'scripts', 'probe', 'probe-list.json'), 'utf8'));
let app;
before(async () => { app = await appCode(root); });

const quiet = () => ({ write() {} });
const json = (body, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
const ndjson = (lines) => new Response(`${lines.map((l) => JSON.stringify(l)).join('\n')}\n`);
const base = (over = {}) => ({ platform: 'darwin', out: quiet(), app, pollMs: 1, ...over });

/** A launcher stand-in that records every request. A launch makes her ready at once, holding the interval it was asked for. */
function stub({ ready = false, held = (i) => i, readMs = (i) => ({ 512: 400, 256: 300, 128: 200 })[i], cachePeakGb = (i) => ({ 512: 0.2, 256: 0.4, 128: 0.7 })[i], failAt = null, configured = { profileKnown: true, pythonExists: true, modelExists: true } } = {}) {
  const log = { urls: [], launches: [], primes: [], generate: [], stop: 0 };
  let state = ready ? 'ready' : 'stopped', interval = ready ? 512 : null, configuredInterval = null;
  const fetchImpl = async (url, init = {}) => {
    const path = String(url).replace('http://127.0.0.1:8890', ''); log.urls.push(path);
    const body = init.body ? JSON.parse(init.body) : null;
    if (path === '/tai/local/status') {
      return json({ state, configured: { ...configured, ...(configuredInterval ? { measureInterval: configuredInterval } : {}) },
        health: state === 'ready' ? { cacheSettings: { checkpointIntervalTokens: held(interval) }, features: { prefixCache: { enabled: true }, tools: { enabled: true, parser: 'qwen3_coder' } }, prefixCacheMemory: { residentGb: 0.1, peakGb: cachePeakGb(interval), maxGb: 1 } } : {} });
    }
    if (path === '/tai/local/launch') { log.launches.push(body ?? {}); state = 'ready'; interval = body?.checkpointInterval ?? 512; configuredInterval = body?.checkpointInterval ?? null; return json({ ok: true }); }
    if (path === '/tai/local/stop') { log.stop++; state = 'stopped'; interval = null; configuredInterval = null; return json({ ok: true }); }
    if (path === '/tai/local/prime') { log.primes.push(body); return json({ remembered: true, ms: 1 }); }
    if (path === '/tai/local/generate') {
      log.generate.push({ interval, body });
      if (failAt != null && log.generate.length === failAt) return ndjson([{ type: 'error', code: 'worker-failed' }]);
      const n = log.generate.length;
      return ndjson([{ type: 'started' }, { type: 'text', text: 'Sounds good.' }, { type: 'metrics', promptTokens: 3000 + n, cachedPromptTokens: 2800, promptProcessingMs: readMs(interval) + (n % 2), mlxPeakMemoryGb: 5 + n / 100 }, { type: 'completed', metrics: {} }]);
    }
    return json({}, 404);
  };
  return { fetchImpl, log };
}

/* ───────────────────────── cacheMetrics ───────────────────────── */
test('cacheMetrics: medians over the turns that ran, the first turn, the peaks and the ceiling', () => {
  const rows = [
    { ok: true, promptTokens: 3000, cached: 2800, readMs: 210, peakGb: 5.1 }, { ok: true, promptTokens: 3100, cached: 2900, readMs: 190, peakGb: 5.4 },
    { ok: true, promptTokens: 3300, cached: 2900, readMs: 400, peakGb: 5.2 }, { ok: false, code: 'worker-failed' }];
  const m = cacheMetrics(256, rows, { residentGb: 0.2, peakGb: 0.4567, maxGb: 1 });
  assert.deepEqual(m, { i256Turns: 3, i256FreshMedian: 200, i256FirstFresh: 200, i256ReadMsMedian: 210, i256MlxPeakGb: 5.4, i256CachePeakGb: 0.457, i256UnderCeiling: 1 });
  assert.deepEqual(Object.keys(m).every((k) => k.startsWith('i256')), true); for (const v of Object.values(m)) assert.equal(typeof v, 'number', 'numbers only');
  assert.equal(cacheMetrics(128, rows, { peakGb: 1.2, maxGb: 1 }).i128UnderCeiling, 0, 'over the ceiling');
  assert.equal(cacheMetrics(128, rows, { peakGb: 1, maxGb: 1 }).i128UnderCeiling, 1, 'at the ceiling is under it');
  assert.equal(cacheMetrics(128, rows, { peakGb: 0.5 }).i128UnderCeiling, 1, 'a ceiling of 1 GB when the worker names none');
  const none = cacheMetrics(512, rows, null); assert.equal(none.i512UnderCeiling, -1, 'not read against'); assert.equal(none.i512CachePeakGb, -1);
  const empty = cacheMetrics(512, [{ ok: false, code: 'x' }], null);
  assert.deepEqual([empty.i512Turns, empty.i512FreshMedian, empty.i512FirstFresh, empty.i512ReadMsMedian, empty.i512MlxPeakGb], [0, -1, -1, -1, -1], '-1 for what was not measured');
});

/* ───────────────────────── cacheChoice ───────────────────────── */
const M = (o) => ({ i512ReadMsMedian: 400, i512Turns: 8, i512UnderCeiling: 1, i256ReadMsMedian: 400, i256Turns: 8, i256UnderCeiling: 1, i128ReadMsMedian: 400, i128Turns: 8, i128UnderCeiling: 1, ...o });
test('cacheChoice: a smaller interval only when it reads faster, stays under the ceiling and all eight turns ran; else 512', () => {
  assert.equal(CACHE_TURNS.length, 8); assert.deepEqual([...CACHE_INTERVALS], [512, 256, 128]);
  assert.equal(cacheChoice(M({})), 512, 'no faster: no change');
  assert.equal(cacheChoice(M({ i256ReadMsMedian: 300 })), 256, 'faster and under the ceiling');
  assert.equal(cacheChoice(M({ i256ReadMsMedian: 400 })), 512, 'the same speed is not faster');
  assert.equal(cacheChoice(M({ i256ReadMsMedian: 300, i256UnderCeiling: 0 })), 512, 'faster but over the ceiling');
  assert.equal(cacheChoice(M({ i256ReadMsMedian: 300, i256UnderCeiling: -1 })), 512, 'faster but never read against the ceiling');
  assert.equal(cacheChoice(M({ i256ReadMsMedian: 300, i256Turns: 7 })), 512, 'faster but only seven turns ran');
  assert.equal(cacheChoice(M({ i128ReadMsMedian: 250 })), 128);
  assert.equal(cacheChoice(M({ i256ReadMsMedian: 300, i128ReadMsMedian: 200 })), 128, 'both qualify: the faster reading');
  assert.equal(cacheChoice(M({ i256ReadMsMedian: 300, i128ReadMsMedian: 200, i128UnderCeiling: 0 })), 256, 'the faster one is over the ceiling: the other');
  assert.equal(cacheChoice(M({ i256ReadMsMedian: 300, i128ReadMsMedian: 200, i128Turns: 5, i256Turns: 5 })), 512);
  assert.equal(cacheChoice(M({ i256ReadMsMedian: -1 })), 512, 'a reading that was not made');
  assert.equal(cacheChoice(M({ i512ReadMsMedian: -1, i256ReadMsMedian: 300 })), 512, 'no reading for today\'s interval to beat');
});

/* ───────────────────────── runQwenCache ───────────────────────── */
test('MEASURED: the launches carry 512, 256, 128 in order, every prime carries tools, metrics per interval, she is stopped at the end, no /tai/pcc/ route', async () => {
  const s = stub(); const r = await runQwenCache(base({ fetchImpl: s.fetchImpl }));
  assert.equal(r.status, 'pass'); assert.equal(r.code, 'MEASURED');
  assert.deepEqual(s.log.launches, [{ checkpointInterval: 512 }, { checkpointInterval: 256 }, { checkpointInterval: 128 }], 'a measure launch for each interval, in order');
  assert.equal(s.log.generate.length, 3 * 8, 'eight turns at each interval'); assert.deepEqual([...new Set(s.log.generate.map((g) => g.interval))], [512, 256, 128]);
  assert.ok(s.log.primes.length >= 3 * 8, 'a warm read at the start and after each reply'); assert.ok(s.log.primes.every((p) => Array.isArray(p.tools) && p.tools.length > 0), 'every prime carried tools');
  assert.deepEqual(s.log.primes[0].tools, app.spineTools(), 'the one list');   // v6.9.1 s1 (rule 19) assert.equal(s.log.primes[0].messages[0].role, 'system');
  for (const g of s.log.generate) { assert.deepEqual(g.body.tools, app.spineTools()); assert.equal(g.body.temperature, 0); }
  const m = r.metrics;
  for (const i of CACHE_INTERVALS) {
    assert.equal(m[`i${i}Turns`], 8); assert.equal(m[`i${i}UnderCeiling`], 1, `i${i} under its ceiling`);
    assert.ok(m[`i${i}FreshMedian`] > 0 && m[`i${i}ReadMsMedian`] > 0 && m[`i${i}MlxPeakGb`] > 0, `i${i} has its numbers`); assert.equal(m[`i${i}FirstFresh`] > 0, true);
  }
  assert.equal(m.i512CachePeakGb, 0.2); assert.equal(m.i256CachePeakGb, 0.4); assert.equal(m.i128CachePeakGb, 0.7);
  assert.ok(m.i128ReadMsMedian < m.i256ReadMsMedian && m.i256ReadMsMedian < m.i512ReadMsMedian); assert.equal(m.cacheChoice, 128, 'the faster reading under the ceiling');
  for (const v of Object.values(m)) assert.equal(typeof v, 'number', 'numbers only');
  assert.equal(s.log.urls.at(-1), '/tai/local/stop', 'she was not loaded: stopped at the end'); assert.equal(s.log.launches.length, 3, 'and not launched again');
  assert.deepEqual(s.log.urls.filter((u) => u.includes('/tai/pcc/')), [], 'no private-cloud route, ever');
  assert.deepEqual([...new Set(s.log.urls)].sort(), ['/tai/local/generate', '/tai/local/launch', '/tai/local/prime', '/tai/local/status', '/tai/local/stop'], 'only her own worker');
});

test('the system message is the same on every turn and each turn carries its own note; the history grows by his words and her reply', async () => {
  const s = stub(); await runQwenCache(base({ fetchImpl: s.fetchImpl }));
  const first = s.log.generate.slice(0, 8).map((g) => g.body.messages);
  assert.ok(first.every((m) => m[0].content === first[0][0].content), 'the start never changes between turns'); assert.equal(first[0][0].content, cacheSystem(app));
  first.forEach((m, i) => { assert.equal(m.length, 2 + 2 * i); assert.equal(m.at(-1).content, cacheTurnText(i, CACHE_TURNS[i])); });
  for (const i of [0, 3, 7]) assert.ok(CACHE_TURNS[i] && !CACHE_TURNS[i].includes('timer'), 'plain talk');
});

test('kept loaded: she is stopped and launched again as configured (no measure interval) at the end', async () => {
  const s = stub({ ready: true }); const r = await runQwenCache(base({ fetchImpl: s.fetchImpl }));
  assert.equal(r.code, 'MEASURED'); assert.deepEqual(s.log.launches.slice(0, 3), [{ checkpointInterval: 512 }, { checkpointInterval: 256 }, { checkpointInterval: 128 }]);
  assert.equal(s.log.launches.length, 4); assert.deepEqual(s.log.launches[3], {}, 'the last launch asks for no interval: she is back as configured'); assert.equal(s.log.urls.at(-1), '/tai/local/launch');
});

test('QWEN_INTERVAL_NOT_HELD when health reports another interval: nothing is asked and she is stopped', async () => {
  const s = stub({ held: () => 512 }); const r = await runQwenCache(base({ fetchImpl: s.fetchImpl }));
  assert.deepEqual([r.status, r.code], ['fail', 'QWEN_INTERVAL_NOT_HELD']); assert.deepEqual(r.metrics, { i512Turns: 8, i512FreshMedian: r.metrics.i512FreshMedian, i512FirstFresh: r.metrics.i512FirstFresh, i512ReadMsMedian: r.metrics.i512ReadMsMedian, i512MlxPeakGb: r.metrics.i512MlxPeakGb, i512CachePeakGb: 0.2, i512UnderCeiling: 1, interval: 256, heldInterval: 512 });
  assert.equal(s.log.launches.length, 2, 'stopped asking at the interval that was not held'); assert.equal(s.log.generate.length, 8, 'only the first interval was measured'); assert.equal(s.log.urls.at(-1), '/tai/local/stop');
  assert.deepEqual(s.log.urls.filter((u) => u.includes('/tai/pcc/')), []);
});

test('not installed, not a Mac, not running: nothing is launched', async () => {
  for (const configured of [{ modelExists: false }, { pythonExists: false }, { profileKnown: false }]) {
    const s = stub({ configured: { profileKnown: true, pythonExists: true, modelExists: true, ...configured } }); const r = await runQwenCache(base({ fetchImpl: s.fetchImpl }));
    assert.deepEqual([r.status, r.code], ['not-run', 'QWEN_NOT_INSTALLED'], JSON.stringify(configured)); assert.equal(s.log.launches.length, 0); assert.equal(s.log.generate.length, 0);
  }
  const l = await runQwenCache(base({ platform: 'linux', fetchImpl: stub().fetchImpl })); assert.deepEqual([l.status, l.code], ['not-run', 'PLATFORM']);
  const dead = await runQwenCache(base({ fetchImpl: async () => { throw Object.assign(new TypeError('fetch failed'), { cause: { code: 'ECONNREFUSED' } }); } })); assert.equal(dead.code, 'LOCAI_NOT_RUNNING');
});

test('a first turn that fails is not run, with the worker\'s code, and she is stopped', async () => {
  const s = stub({ failAt: 1 }); const r = await runQwenCache(base({ fetchImpl: s.fetchImpl }));
  assert.equal(r.status, 'not-run'); assert.match(r.code, /^QWEN_/); assert.equal(s.log.generate.length, 1, 'no further turn after the first failed'); assert.equal(s.log.urls.at(-1), '/tai/local/stop');
});

test('the list: replay-qwen-cache is a part of replay-qwen, needs no --with-calls, and is in stage replay-1 after replay-qwen', () => {
  const e = list.probes['replay-qwen-cache'];
  assert.ok(e, 'the entry exists'); assert.equal(e.partOf, 'replay-qwen'); assert.equal(e.withCalls, false); assert.equal(e.platform, 'darwin'); assert.equal(e.kind, 'module'); assert.equal(e.module, 'scripts/probe/probes/replay-qwen-cache.mjs');
  assert.equal(step.run, runQwenCache);
  const stage = list.stages['replay-1']; assert.ok(stage.includes('replay-qwen-cache'), 'in stage replay-1'); assert.ok(stage.indexOf('replay-qwen-cache') > stage.indexOf('replay-qwen'), 'after replay-qwen');
});
