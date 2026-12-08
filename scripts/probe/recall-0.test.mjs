// v6.8.8.6 session 2 (Gate B6), probe stage recall-0: the recall0 step through runPart with a mocked launcher, then through
// buildReceipt (every metric survives: counts only), and the probe list (the stage names real probes). No network, no Mac.
import test from 'node:test';
import assert from 'node:assert/strict';
import { run as recall0 } from './probes/recall0.mjs';
import { run as memoryLife } from './probes/g0-memory-life.mjs';
import { runPart } from './probes/g0-lib.mjs';
import { recallWeek } from '../tai-store/g0Diagnostics.mjs';
import { buildReceipt } from './receipt.mjs';
import { loadProbeList, probeListProblems, KIT_ROOT } from './kit.mjs';

const identity = { commit: 'c'.repeat(40), tree: 'd'.repeat(40), dirty: false };
const refused = () => Object.assign(new TypeError('fetch failed'), { cause: { code: 'ECONNREFUSED' } });
const NOW = new Date(2026, 10, 27, 12).getTime();
const METRICS = recallWeek({ now: NOW, turns: [
  { at: NOW - 1000, route: { memory: { recalled: 2, basis: 'embedding', ms: 90, gate: 'tagger' } } },
  { at: NOW - 2000, route: { memory: { recalled: 0, basis: 'keyword', ms: 30, fallback: 'embedder-unavailable', reason: 'no content words' } } },
  { at: NOW - 3000, route: { memory: { recalled: 0, basis: 'none', ms: 700, gaveUpAfterMs: 700 } } },
] });
const through = (id, r, stage = 'recall-0') => buildReceipt({ identity, stage, probeListSha256: 'e'.repeat(64), mac: {}, startedAt: 1, finishedAt: 2, results: [{ id, durationMs: 5, ...r }] }).results[0];

test('recall0: not-run off the Mac, not-run without LocAI, fail when the route is not served, pass MEASURED, metrics survive the receipt', async () => {
  assert.deepEqual(await recall0({ platform: 'linux', fetchImpl: async () => assert.fail('no call off the Mac') }), { status: 'not-run', code: 'PLATFORM' });
  assert.deepEqual(await recall0({ platform: 'darwin', fetchImpl: async () => { throw refused(); } }), { status: 'not-run', code: 'LOCAI_NOT_RUNNING' });
  const nf = await recall0({ platform: 'darwin', fetchImpl: async () => Response.json({}, { status: 404 }) });
  assert.equal(nf.status, 'fail'); assert.equal(nf.code, 'DIAGNOSTICS_NOT_SERVED', 'an older launcher without the part says so, never a made-up zero'); assert.equal(nf.metrics.httpStatus, 404);
  assert.equal((await recall0({ platform: 'darwin', fetchImpl: async () => Response.json({ code: 'x' }, { status: 503 }) })).code, 'STORE_UNAVAILABLE');
  assert.equal((await recall0({ platform: 'darwin', fetchImpl: async () => Response.json({}, { status: 500 }) })).code, 'DIAGNOSTICS_FAILED');
  const urls = [];
  const r = await recall0({ platform: 'darwin', fetchImpl: async (url, init) => { urls.push([url, init.method]); return Response.json({ part: 'recall', metrics: METRICS }); } });
  assert.deepEqual(urls, [['http://127.0.0.1:8890/tai/diagnostics/g0?part=recall', 'GET']], 'the part the launcher serves, a GET, one call');
  assert.equal(r.status, 'pass'); assert.equal(r.code, 'MEASURED');
  assert.deepEqual(r.metrics, METRICS, 'every recall metric name passes receiptMetrics: none dropped, none renamed');
  const rec = through('recall0', r);
  assert.equal(rec.status, 'pass'); assert.deepEqual(rec.metrics, METRICS);
  assert.equal(rec.metrics.helperUnloaded, 1); assert.equal(rec.metrics.gaveUp, 1); assert.equal(rec.metrics.wordGateEmpty, 1);
});

test('recall0 is the same part runner as the g0 steps, and the twin counts as the Mac', async () => {
  const r = await runPart('recall', { platform: 'linux', twin: true, fetchImpl: async () => Response.json({ metrics: { recallAsked: 3 } }) });
  assert.equal(r.code, 'MEASURED'); assert.deepEqual(r.metrics, { recallAsked: 3 });
  assert.equal(typeof memoryLife, 'function');
});

test('the probe list is sound and stage recall-0 names the kit self-check, the launcher, then recall0, all of which exist', () => {
  const { list } = loadProbeList(KIT_ROOT);
  assert.deepEqual(probeListProblems(list), [], 'old fault risk: a stage naming a probe that is not in the list');
  assert.deepEqual(list.stages['recall-0'], ['kit-self-check', 'locai-launcher', 'recall0']);
  for (const id of list.stages['recall-0']) assert.ok(list.probes[id], id);
  const p = list.probes.recall0;
  assert.equal(p.kind, 'module'); assert.equal(p.module, 'scripts/probe/probes/recall0.mjs'); assert.equal(p.platform, 'darwin');
  assert.match(p.title, /Counts only/, 'the owner is told it is counts only (house rule 1)');
  assert.ok(p.timeoutSec > 0 && p.timeoutSec <= 900);
});
