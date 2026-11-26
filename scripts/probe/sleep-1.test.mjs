// v6.8.8.2 Gate S (S0) — stage sleep-1: the metrics and detail carry numbers and coded words only (never memory or turn
// text), and the stage is not-run when the launcher is not running. No launcher, no Apple, $0.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { flat, sleepMetrics, sleepDetail, run } from './probes/sleep1-dry-run.mjs';

const PLANTED = 'PLANTED-SECRET-TEXT the album Harbour Lights';
const body = () => ({
  memories: { live: 12, retired: 3, liveByTier: { core: 2, known: 6, noticed: 4 }, liveBySource: { owner: 5 } },
  turns: { day: { n: 20, byMode: { 'qwen-apple': 18 } }, week: { n: 90 } },
  friction: { signals: { 'hand-up': 4, 'repeated-own-line': 2 }, seen: { 'repeated-own-line': 2 }, newRecords: 10, oldRecords: 80, newSignals: { 'offer-accepted-not-done': 1 }, oldSignals: { 're-asked': 3 }, signalsNewOnly: ['offer-accepted-not-done', 'lookup-query-off-subject'], known: ['x'] },
  consolidation: { steps: { 'merge-duplicate': 2 } },
  candidates: { byKind: { 'routing-pin': 1 }, skipped: { pinned: 0, taught: 1, dismissed: 0, tried: 2 }, draftable: 3, misses: [{ intent: 'writing', turns: 12, appleShare: 0.5, frictionRate: 0.2, missed: ['rate', 'worse', 'turns', 'extra'], text: PLANTED }] },
  fit: { used: 11, unused: 4, minScore: 0.35, basis: PLANTED, needed: 10 },
  privateCloud: { reachable: true, mayWrite: false, callsLeft: 15, perNight: 15, appleState: 'approaching-limit', why: 'quota-approaching' },
  passes: [{ at: Date.UTC(2026, 10, 25, 2, 0), steps: 9, changes: 2, yields: 0, brains: 'on-device only', candidates: 2, kept: 1, text: PLANTED }],
  windowDays: 7,
  // fields a careless builder might add:
  notes: PLANTED, memoryTexts: [PLANTED], turnText: PLANTED,
});

test('sleepMetrics: numbers and booleans only, flattened; none of the planted text is carried', () => {
  const m = sleepMetrics(body());
  for (const [k, v] of Object.entries(m)) assert.ok(typeof v === 'number' || typeof v === 'boolean', `${k} is ${typeof v}`);
  assert.equal(m['memories.live'], 12); assert.equal(m['memories.liveByTier.known'], 6); assert.equal(m['turns.week.n'], 90);
  assert.equal(m['friction.signals.hand-up'], 4); assert.equal(m['friction.seen.repeated-own-line'], 2); assert.equal(m['candidates.skipped.tried'], 2); assert.equal(m['candidates.draftable'], 3);
  assert.equal(m['fit.minScore'], 0.35); assert.equal(m['privateCloud.mayWrite'], false); assert.equal(m['privateCloud.callsLeft'], 15);
  assert.equal(m.windowDays, 7); assert.equal(m.passes, 1);
  assert.ok(!JSON.stringify(m).includes('PLANTED'));
  assert.equal(sleepMetrics({})['fit.minScore'], -1); assert.equal(sleepMetrics({}).windowDays, -1); assert.equal(sleepMetrics(null).passes, 0);
});

test('sleepDetail: short coded words and numbers; no memory or turn text', () => {
  const d = sleepDetail(body());
  assert.equal(d.appleState, 'approaching-limit'); assert.equal(d.privateCloudWhy, 'quota-approaching'); assert.deepEqual(d.signalsNewOnly, ['offer-accepted-not-done', 'lookup-query-off-subject']);
  assert.deepEqual(d.misses, [{ intent: 'writing', turns: 12, appleShare: 0.5, frictionRate: 0.2, missed: ['rate', 'worse', 'turns'] }]);
  assert.deepEqual(d.passes, [{ at: '2026-11-25T02:00', steps: 9, changes: 2, yields: 0, brains: 'on-device only', candidates: 2, kept: 1 }]);
  assert.ok(!JSON.stringify(d).includes('PLANTED')); assert.ok(!JSON.stringify(d).includes('Harbour'));
  assert.equal(sleepDetail({}).appleState, 'unknown');
});

test('flat: nested numbers and booleans only, keys cleaned, arrays and strings skipped', () => {
  assert.deepEqual(flat('p', { a: 1, b: { c: true, d: 'text' }, e: [1], 'x y': 2 }), { 'p.a': 1, 'p.b.c': true, 'p.x_y': 2 });
});

test('run: not-run when the launcher is not running; not-run off the Mac; fail when sleep is not served; pass with metrics when it answers', async () => {
  const refused = async () => { throw Object.assign(new Error('refused'), { cause: { code: 'ECONNREFUSED' } }); };
  assert.deepEqual(await run({ platform: 'darwin', fetchImpl: refused }), { status: 'not-run', code: 'LOCAI_NOT_RUNNING' });
  assert.deepEqual(await run({ platform: 'linux' }), { status: 'not-run', code: 'PLATFORM' });
  const resp = (status, b) => async () => ({ ok: status < 400, status, json: async () => b });
  const nf = await run({ platform: 'darwin', fetchImpl: resp(404, {}) });
  assert.equal(nf.status, 'fail'); assert.equal(nf.code, 'SLEEP_NOT_RUNNING');
  const ok = await run({ platform: 'darwin', fetchImpl: resp(200, body()) });
  assert.equal(ok.status, 'pass'); assert.equal(ok.code, 'MEASURED'); assert.ok(!JSON.stringify(ok).includes('PLANTED'));
  let seen = null;
  await run({ platform: 'darwin', fetchImpl: async (url, o) => { seen = { url, method: o.method }; return { ok: true, status: 200, json: async () => body() }; } });
  assert.deepEqual(seen, { url: 'http://127.0.0.1:8890/tai/sleep/dry-run', method: 'GET' });
});
