// v6.8.8.6 session 4 (Gate M), probe stage night-1: the night1 step through runPart with a mocked launcher, then through
// buildReceipt (every metric survives: counts and codes only), and the probe list (the stage names real probes). No network, no Mac.
import test from 'node:test';
import assert from 'node:assert/strict';
import { run as night1 } from './probes/night1.mjs';
import { run as night1Learn } from './probes/night1-learn.mjs';
import { runPart } from './probes/g0-lib.mjs';
import { nightReport, nightMetrics, nightLearnMetrics } from '../tai-store/nightReport.mjs';
import { buildReceipt } from './receipt.mjs';
import { loadProbeList, probeListProblems, KIT_ROOT } from './kit.mjs';

const identity = { commit: 'c'.repeat(40), tree: 'd'.repeat(40), dirty: false };
const refused = () => Object.assign(new TypeError('fetch failed'), { cause: { code: 'ECONNREFUSED' } });
const NOW = new Date(2026, 10, 27, 12).getTime();
const HOUR = 3_600_000;
const REPORT = nightReport({ now: NOW, scripted: { noticer: 2, tai: 0 },
  passes: [{ startedAt: NOW - 2 * HOUR, finished: true, quiet: false, steps: 6, yields: 1, privateCloud: { calls: 3 }, changes: [{ kind: 'decision-lesson' }, { kind: 'memory-retire', undoneAt: NOW - HOUR }],
    heavy: { asked: false, stop: 'kept' }, verdicts: [{ kept: false, why: 'replay' }] }, { startedAt: NOW - 9 * HOUR, finished: true, quiet: true, steps: 3, privateCloud: { calls: 0 }, changes: [] }],
  memories: [{ createdAt: NOW - HOUR, source: 'tai-noticed', kind: 'fact' }], noticeRows: [{ at: NOW - HOUR, kept: 1 }, { at: NOW - 2 * HOUR, skipped: 'mode' }] });
const METRICS = nightMetrics(REPORT);
const through = (id, r, stage = 'night-1') => buildReceipt({ identity, stage, probeListSha256: 'e'.repeat(64), mac: {}, startedAt: 1, finishedAt: 2, results: [{ id, durationMs: 5, ...r }] }).results[0];

test('night1: not-run off the Mac, not-run without LocAI, fail when the route is not served, pass MEASURED, metrics survive the receipt', async () => {
  assert.deepEqual(await night1({ platform: 'linux', fetchImpl: async () => assert.fail('no call off the Mac') }), { status: 'not-run', code: 'PLATFORM' });
  assert.deepEqual(await night1({ platform: 'darwin', fetchImpl: async () => { throw refused(); } }), { status: 'not-run', code: 'LOCAI_NOT_RUNNING' });
  const nf = await night1({ platform: 'darwin', fetchImpl: async () => Response.json({}, { status: 404 }) });
  assert.equal(nf.status, 'fail'); assert.equal(nf.code, 'DIAGNOSTICS_NOT_SERVED', 'an older launcher without the part says so, never a made-up zero'); assert.equal(nf.metrics.httpStatus, 404);
  assert.equal((await night1({ platform: 'darwin', fetchImpl: async () => Response.json({ code: 'x' }, { status: 503 }) })).code, 'STORE_UNAVAILABLE');
  assert.equal((await night1({ platform: 'darwin', fetchImpl: async () => Response.json({}, { status: 500 }) })).code, 'DIAGNOSTICS_FAILED');
  assert.equal((await night1({ platform: 'darwin', fetchImpl: async () => Response.json({ part: 'night' }) })).code, 'DIAGNOSTICS_FAILED', 'a reply with no metrics is not a measurement');
  const urls = [];
  const r = await night1({ platform: 'darwin', fetchImpl: async (url, init) => { urls.push([url, init.method]); return Response.json({ part: 'night', metrics: METRICS, report: REPORT }); } });
  assert.deepEqual(urls, [['http://127.0.0.1:8890/tai/diagnostics/g0?part=night', 'GET']], 'the part the launcher serves, a GET, one call');
  assert.equal(r.status, 'pass'); assert.equal(r.code, 'MEASURED');
  assert.deepEqual(r.metrics, METRICS, 'every night metric name passes receiptMetrics: none dropped, none renamed');
  assert.ok(!('report' in r), 'only the metrics are carried, never the report body');
  const rec = through('night1', r);
  assert.equal(rec.status, 'pass'); assert.deepEqual(rec.metrics, METRICS);
  assert.equal(rec.metrics.passesN, 2); assert.equal(rec.metrics.passesHeavy, 1); assert.equal(rec.metrics.p1HeavyStopKept, true); assert.equal(rec.metrics.noticerSkippedScripted, 2);
});

test('night1 is the same part runner as the other g0 steps, and the twin counts as the Mac', async () => {
  const r = await runPart('night', { platform: 'linux', twin: true, fetchImpl: async () => Response.json({ metrics: { passesN: 1 } }) });
  assert.equal(r.code, 'MEASURED'); assert.deepEqual(r.metrics, { passesN: 1 });
});

test('the probe list is sound and stage night-1 names the kit self-check, the launcher, then night1 and night1-learn, all of which exist', () => {
  const { list } = loadProbeList(KIT_ROOT);
  assert.deepEqual(probeListProblems(list), [], 'old fault risk: a stage naming a probe that is not in the list');
  assert.deepEqual(list.stages['night-1'], ['kit-self-check', 'locai-launcher', 'night1', 'night1-learn']);
  for (const id of list.stages['night-1']) assert.ok(list.probes[id], id);
  const p = list.probes.night1;
  assert.equal(p.kind, 'module'); assert.equal(p.module, 'scripts/probe/probes/night1.mjs'); assert.equal(p.platform, 'darwin');
  assert.match(p.title, /Counts and codes only/, 'the owner is told it is counts and codes only (house rule 1)');
  assert.ok(p.timeoutSec > 0 && p.timeoutSec <= 900);
});

/* ── v6.8.8.8 session 9 (Y7, Y8): night1-learn ── */
const LEARN_REPORT = nightReport({ now: NOW,
  passes: [{ startedAt: NOW - 2 * HOUR, finished: true, steps: 6, privateCloud: { calls: 3 }, changes: [],
    readScore: { scored: 0, failed: 0, labelled: 0, waiting: 0, testRun: 4, scriptedSpoken: 0, code: 'no-labels' },
    teacher: { qualified: 0, free: 0, diffs: {}, candidates: 0, kept: 0, why: 'no-paid-turns', lessonWaiting: false } }] });
const LEARN = nightLearnMetrics(LEARN_REPORT);
test('night1-learn: runPart(night-learn), one GET of the launcher\'s part, only the metrics carried, every name survives the receipt', async () => {
  assert.deepEqual(await night1Learn({ platform: 'linux', fetchImpl: async () => assert.fail('no call off the Mac') }), { status: 'not-run', code: 'PLATFORM' });
  assert.deepEqual(await night1Learn({ platform: 'darwin', fetchImpl: async () => { throw refused(); } }), { status: 'not-run', code: 'LOCAI_NOT_RUNNING' });
  assert.equal((await night1Learn({ platform: 'darwin', fetchImpl: async () => Response.json({}, { status: 404 }) })).code, 'DIAGNOSTICS_NOT_SERVED');
  assert.equal((await night1Learn({ platform: 'darwin', fetchImpl: async () => Response.json({ part: 'night-learn' }) })).code, 'DIAGNOSTICS_FAILED');
  const urls = [];
  const r = await night1Learn({ platform: 'darwin', fetchImpl: async (url, init) => { urls.push([url, init.method]); return Response.json({ part: 'night-learn', metrics: LEARN, report: LEARN_REPORT }); } });
  assert.deepEqual(urls, [['http://127.0.0.1:8890/tai/diagnostics/g0?part=night-learn', 'GET']]);
  assert.equal(r.status, 'pass'); assert.equal(r.code, 'MEASURED'); assert.deepEqual(r.metrics, LEARN); assert.ok(!('report' in r));
  const rec = through('night1-learn', r);
  assert.deepEqual(rec.metrics, LEARN);
  assert.equal(rec.metrics.p1ReadWhyNoLabels, true); assert.equal(rec.metrics.p1ReadTestRun, 4); assert.equal(rec.metrics.p1TeachWhyNoPaidTurns, true); assert.equal(rec.metrics.lessonWaiting, false);
});
test('the probe list: night1-learn is a darwin module in stage night-1, after night1, saying counts and codes only', () => {
  const { list } = loadProbeList(KIT_ROOT);
  const p = list.probes['night1-learn'];
  assert.ok(p, 'night1-learn is in the list'); assert.equal(p.kind, 'module'); assert.equal(p.module, 'scripts/probe/probes/night1-learn.mjs'); assert.equal(p.platform, 'darwin');
  assert.match(p.title, /Counts and codes only/); assert.ok(p.timeoutSec > 0 && p.timeoutSec <= 900);
  const ids = list.stages['night-1']; assert.ok(ids.indexOf('night1-learn') > ids.indexOf('night1'));
  assert.deepEqual(Object.entries(list.stages).filter(([, v]) => v.includes('night1-learn')).map(([k]) => k), ['night-1'], 'in no other stage');
});
