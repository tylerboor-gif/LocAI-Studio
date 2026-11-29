// v6.8.8.3 Gate 0 (G0.3), probe stage g0: each step with a mocked launcher, then through buildReceipt (every metric
// survives), the owner steps' asks, hands-0's three runs, and the probe list. No network, no Mac.
import test from 'node:test';
import assert from 'node:assert/strict';
import { run as memoryLife } from './probes/g0-memory-life.mjs';
import { run as sleepLearning } from './probes/g0-sleep-learning.mjs';
import { run as sleepWatch } from './probes/g0-sleep-watch.mjs';
import { run as cutoffs } from './probes/g0-cutoffs.mjs';
import { run as memory1Noticer } from './probes/memory1-noticer.mjs';
import { run as memory1Retired } from './probes/memory1-retired.mjs';
import { run as stuck, ASK, SUITE } from './probes/g0-activity-stuck.mjs';
import { run as hands0, runMetrics, STATES } from './probes/hands-0.mjs';
import { receiptMetrics, runPart } from './probes/g0-lib.mjs';
import { HANDS_FAILURES } from './probes/hands-native-owner.mjs';
import { DUMMY_TITLE } from './probes/rehearsal-window.mjs';
import { buildReceipt } from './receipt.mjs';
import { loadProbeList, probeListProblems, KIT_ROOT } from './kit.mjs';

const identity = { commit: 'c'.repeat(40), tree: 'd'.repeat(40), dirty: false };
const refused = () => Object.assign(new TypeError('fetch failed'), { cause: { code: 'ECONNREFUSED' } });
const PARTS = [['memory-life', memoryLife, 'g0-memory-life'], ['sleep-learning', sleepLearning, 'g0-sleep-learning'], ['sleep-watch', sleepWatch, 'g0-sleep-watch'], ['cutoffs', cutoffs, 'g0-cutoffs']];
const MEMORY1 = [['notice-log', memory1Noticer, 'memory1-noticer'], ['retired', memory1Retired, 'memory1-retired']];
const METRICS = { live: 40, retired: 12, retiredFade: 5, reasonColumn: false, ageMedianDaysFade: 30.5, pcc24hDraft: 15 };
const through = (id, r) => buildReceipt({ identity, stage: 'g0', probeListSha256: 'e'.repeat(64), mac: {}, startedAt: 1, finishedAt: 2, results: [{ id, durationMs: 5, ...r }] }).results[0];

for (const [part, run, id] of PARTS) {
  test(`${id}: not-run off the Mac, not-run without LocAI, fail when the route is not served, pass MEASURED, metrics survive the receipt`, async () => {
    assert.deepEqual(await run({ platform: 'linux', fetchImpl: async () => assert.fail('no call off the Mac') }), { status: 'not-run', code: 'PLATFORM' });
    assert.deepEqual(await run({ platform: 'darwin', fetchImpl: async () => { throw refused(); } }), { status: 'not-run', code: 'LOCAI_NOT_RUNNING' });
    const nf = await run({ platform: 'darwin', fetchImpl: async () => Response.json({}, { status: 404 }) });
    assert.equal(nf.status, 'fail'); assert.equal(nf.code, 'DIAGNOSTICS_NOT_SERVED'); assert.equal(nf.metrics.httpStatus, 404);
    const un = await run({ platform: 'darwin', fetchImpl: async () => Response.json({ code: 'sleep-off' }, { status: 503 }) });
    assert.equal(un.code, 'STORE_UNAVAILABLE');
    assert.equal((await run({ platform: 'darwin', fetchImpl: async () => Response.json({}, { status: 500 }) })).code, 'DIAGNOSTICS_FAILED');
    const urls = [];
    const r = await run({ platform: 'darwin', fetchImpl: async (url, init) => { urls.push([url, init.method]); return Response.json({ part, metrics: METRICS }); } });
    assert.deepEqual(urls, [[`http://127.0.0.1:8890/tai/diagnostics/g0?part=${part}`, 'GET']]);
    assert.equal(r.status, 'pass'); assert.equal(r.code, 'MEASURED'); assert.deepEqual(r.metrics, METRICS);
    const rec = through(id, r);
    assert.equal(rec.status, 'pass'); assert.equal(rec.code, 'MEASURED'); assert.deepEqual(rec.metrics, METRICS);
  });
}

test('the twin counts as the Mac for the launcher steps', async () => {
  const r = await runPart('cutoffs', { platform: 'linux', twin: true, fetchImpl: async () => Response.json({ metrics: { a: 1 } }) });
  assert.equal(r.code, 'MEASURED');
});

test('receiptMetrics keeps numbers and booleans with receipt-shaped names, and at most 64', () => {
  assert.deepEqual(receiptMetrics({ ok: 1, flag: true, text: 'memory words', Bad: 1, nan: NaN, nested: { a: 1 }, 'has space': 2, _x: 3 }), { ok: 1, flag: true });
  assert.deepEqual(receiptMetrics(null), {});
  const many = Object.fromEntries(Array.from({ length: 70 }, (_, i) => [`k${i}`, i]));
  const m = receiptMetrics(many);
  assert.equal(Object.keys(m).length, 64); assert.equal(m.metricsDropped, 7); assert.ok(!('k63' in m));
  assert.equal(Object.keys(receiptMetrics(Object.fromEntries(Array.from({ length: 64 }, (_, i) => [`k${i}`, i])))).length, 64);
});

/* ── g0-activity-stuck ─────────────────────────────────────────────────────────────────────────────────────────────── */
function stuckWorld({ rows = [], answers = ['y'], running = true } = {}) {
  const now = Date.now(), out = [], asks = [], urls = [], sleeps = [];
  const ctx = { platform: 'darwin', silent: true, identity, now: () => now, out: { write: (s) => out.push(s) }, sleep: async (ms) => sleeps.push(ms),
    ...(answers ? { ask: async (q) => { asks.push(q); return answers.shift() ?? 'y'; } } : {}),
    fetchImpl: async (url) => {
      if (!running) throw refused();
      urls.push(url);
      if (url.endsWith('/tai/telemetry/retention')) return Response.json({});
      return Response.json({ runs: rows(now) });
    } };
  return { ctx, out, asks, urls, sleeps, now };
}
const prow = (now, ageS, metrics, source = {}) => ({ suiteId: SUITE, at: now - ageS * 1000, runId: 'p', event: 'sample', metrics, source: { ...identity, ...source } });

test('g0-activity-stuck: not-run off the Mac and without LocAI', async () => {
  assert.equal((await stuck({ platform: 'linux', fetchImpl: async () => assert.fail('no call') })).code, 'PLATFORM');
  assert.equal((await stuck(stuckWorld({ rows: () => [], running: false }).ctx)).code, 'LOCAI_NOT_RUNNING');
});

test('g0-activity-stuck with ctx.ask: prints the waiting banner, asks once, reads the newest row of this commit and tree, never a dirty or other tree\'s', async () => {
  const w = stuckWorld({ rows: (now) => [
    prow(now, 3000, { shown: 9, unrecorded: 9 }),                      // older than the question: ignored
    prow(now, 4, { shown: 2, unrecorded: 2, attempts: 3, codeHttp500: 1, codeTimeout: 1 }),
    prow(now, 2, { shown: 7 }, { dirty: true }),                       // a dirty tree
    prow(now, 1, { shown: 8 }, { tree: 'f'.repeat(40) }),              // another tree
    prow(now, 1, { shown: 6 }, { commit: 'b'.repeat(40) }),            // another commit
    { ...prow(now, 1, null), event: 'x' },                             // no metrics
  ] });
  const r = await stuck(w.ctx);
  assert.equal(w.asks.length, 1); assert.equal(w.asks[0], ASK);
  assert.ok(w.out.join('').includes('THIS STEP IS WAITING FOR YOU'));
  assert.equal(r.status, 'pass'); assert.equal(r.code, 'STUCK_COUNTED');
  assert.equal(r.metrics.shown, 2); assert.equal(r.metrics.attempts, 3); assert.equal(r.metrics.codeHttp500, 1);
  assert.equal(r.metrics.afterOpening, true); assert.equal(r.metrics.ageOfRowS, 4);
  assert.ok(w.urls.some((u) => u.includes(`suite=${SUITE}`)));
  const rec = through('g0-activity-stuck', r);
  assert.deepEqual(rec.metrics, r.metrics);
});

test('g0-activity-stuck without ctx.ask: reads the newest row of the last six hours, says nothing stuck when shown is 0', async () => {
  const w = stuckWorld({ answers: null, rows: (now) => [prow(now, 5000, { shown: 0, unrecorded: 0 }), prow(now, 90000, { shown: 5 })] });
  const r = await stuck(w.ctx);
  assert.equal(w.out.length, 0);
  assert.equal(r.code, 'NONE_STUCK'); assert.equal(r.metrics.shown, 0); assert.equal(r.metrics.afterOpening, false);
});

test('g0-activity-stuck: no row is not-run, with the code that says what to do; a skip is OWNER_SKIPPED', async () => {
  let w = stuckWorld({ answers: null, rows: () => [] });
  assert.equal((await stuck(w.ctx)).code, 'NO_ROW_FOR_THIS_COMMIT'); assert.equal(w.sleeps.length, 5);
  w = stuckWorld({ rows: () => [] });
  assert.equal((await stuck(w.ctx)).code, 'NO_ROW_AFTER_OPENING');
  w = stuckWorld({ answers: ['s'], rows: () => assert.fail('not read') });
  assert.equal((await stuck(w.ctx)).code, 'OWNER_SKIPPED');
});

/* ── hands-0 ───────────────────────────────────────────────────────────────────────────────────────────────────────── */
const PAUSE = HANDS_FAILURES.indexOf('OWNER_INPUT_PAUSE') + 1, MISMATCH = HANDS_FAILURES.indexOf('VERIFY_MISMATCH') + 1;
const hr = (event, metrics, runId, at) => ({ event, metrics, runId, at });
const done = (runId, base, extra = []) => [hr('started', {}, runId, base), ...[0, 1, 2, 3, 4].map((i) => hr('receipt', { step: i, persisted: true, verified: true }, runId, base + 2 + i)), ...extra, hr('result', { confirmed: true, verifiedSteps: 5 }, runId, base + 20)];

test('hands-0 runMetrics: a completed run, an owner-input pause, a denied run with its failure code, no run', () => {
  assert.deepEqual(runMetrics(done('a', 100)), { ran: true, completed: true, steps: 5, ms: 20, ownerPauses: 0, failure: 0 });
  const paused = runMetrics(done('a', 100, [hr('paused', { failure: PAUSE }, 'a', 104)]));
  assert.equal(paused.completed, true); assert.equal(paused.ownerPauses, 1);
  const denied = runMetrics([hr('started', {}, 'b', 10), hr('receipt', { step: 0, persisted: true, verified: true }, 'b', 12), hr('denied', { failure: MISMATCH }, 'b', 14)]);
  assert.deepEqual(denied, { ran: true, completed: false, steps: 1, ms: 4, ownerPauses: 0, failure: MISMATCH });
  const handoff = runMetrics([hr('started', {}, 'c', 10), hr('denied', { failure: PAUSE }, 'c', 15)]);
  assert.equal(handoff.ownerPauses, 1); assert.equal(handoff.failure, PAUSE);
  assert.deepEqual(runMetrics([]), { ran: false, completed: false, steps: 0, ms: -1, ownerPauses: 0, failure: 0 });
  // the newest run that started wins when two are present
  assert.equal(runMetrics([...done('old', 10), hr('started', {}, 'new', 100), hr('denied', { failure: MISMATCH }, 'new', 105)]).completed, false);
});

function handsWorld(perState, { answers } = {}) {
  const base = Date.now() - 100_000, asks = [], out = [], opened = [];
  let asked = 0;
  const ctx = { platform: 'darwin', silent: true, identity, now: () => base, out: { write: (s) => out.push(s) }, delayImpl: async () => {},
    processArgs: async () => 'chrome --user-data-dir=/u/.locai/hands/chrome-profile', openPractice: async (u) => { opened.push(u); return { ok: true }; },
    ask: async (q) => { asks.push(q); const a = answers?.[asked] ?? 'y'; asked++; return a; },
    fetchImpl: async (url, init) => {
      if (url.endsWith('/tai/native/invoke')) return new Response(JSON.stringify({ t: 'result', result: { targets: [{ id: 'w1', kind: 'window', title: DUMMY_TITLE, applicationBundleId: 'com.google.Chrome', pid: 10 }] } }) + '\n');
      const evs = perState[Math.max(0, asked - 1)] ?? [];
      return Response.json({ runs: evs.map((e, i) => ({ suiteId: 'hands-native', source: { ...identity }, ...e, at: base + 1000 + (e.at ?? i) })) });
    } };
  return { ctx, asks, out, opened };
}
const stopped = (id) => [hr('started', {}, id, 0), hr('denied', { failure: MISMATCH }, id, 5)];

test('hands-0 asks three times, once per window state, and RUNS_UNATTENDED when minimised and covered runs complete', async () => {
  const w = handsWorld([done('v', 0), done('m', 0), done('b', 0)]);
  const r = await hands0(w.ctx);
  assert.equal(w.asks.length, 3); assert.equal(STATES.length, 3);
  STATES.forEach(([s], i) => assert.ok(w.asks[i].includes(s), s));
  assert.equal(r.status, 'pass'); assert.equal(r.code, 'RUNS_UNATTENDED');
  assert.equal(r.metrics.visibleCompleted, true); assert.equal(r.metrics.minimisedCompleted, true); assert.equal(r.metrics.behindCompleted, true);
  assert.equal(r.metrics.visibleSteps, 5); assert.equal(r.metrics.behindMs, 20); assert.equal(r.metrics.nativeFlowOnly, true); assert.equal(r.metrics.scenariosInNativeFixture, 1);
  assert.deepEqual(through('hands-0', r).metrics, r.metrics);
});

test('hands-0 codes: NEEDS_A_VISIBLE_WINDOW, DID_NOT_COMPLETE, A_RUN_LEFT_NO_ROWS', async () => {
  const a = await hands0(handsWorld([done('v', 0), stopped('m'), done('b', 0)]).ctx);
  assert.equal(a.code, 'NEEDS_A_VISIBLE_WINDOW'); assert.equal(a.status, 'pass'); assert.equal(a.metrics.minimisedFailure, MISMATCH);
  const b = await hands0(handsWorld([stopped('v'), stopped('m'), stopped('b')]).ctx);
  assert.equal(b.code, 'DID_NOT_COMPLETE'); assert.equal(b.status, 'pass');
  const c = await hands0(handsWorld([done('v', 0), [], done('b', 0)]).ctx);
  assert.equal(c.code, 'A_RUN_LEFT_NO_ROWS'); assert.equal(c.status, 'fail'); assert.equal(c.metrics.minimisedRan, false);
});

test('hands-0 skips: a skipped state is marked and not read; all skipped is OWNER_SKIPPED; no ask is OWNER_CHECK_NEEDED; off the Mac is PLATFORM', async () => {
  const some = await hands0(handsWorld([done('v', 0), [], done('b', 0)], { answers: ['y', 's', 'y'] }).ctx);
  assert.equal(some.metrics.minimisedSkipped, true); assert.ok(!('minimisedRan' in some.metrics)); assert.notEqual(some.code, 'A_RUN_LEFT_NO_ROWS');
  const all = await hands0(handsWorld([], { answers: ['s', 'n', 's'] }).ctx);
  assert.equal(all.status, 'not-run'); assert.equal(all.code, 'OWNER_SKIPPED');
  const { ask, ...noAsk } = handsWorld([]).ctx;
  assert.deepEqual(await hands0(noAsk), { status: 'not-run', code: 'OWNER_CHECK_NEEDED' });
  assert.deepEqual(await hands0({ platform: 'linux' }), { status: 'not-run', code: 'PLATFORM' });
});

/* ── the probe list ────────────────────────────────────────────────────────────────────────────────────────────────── */
test('the probe list is sound and stage g0 names the six steps after the kit self-check and launcher', () => {
  const { list } = loadProbeList(KIT_ROOT);
  assert.deepEqual(probeListProblems(list), []);
  assert.deepEqual(list.stages.g0, ['kit-self-check', 'locai-launcher', 'g0-memory-life', 'g0-sleep-learning', 'g0-sleep-watch', 'g0-cutoffs', 'g0-activity-stuck', 'hands-0']);
  for (const id of list.stages.g0) assert.ok(list.probes[id], id);
});

// v6.8.8.3 Gate E1, stage memory-1: the same dry reads of two more parts of the g0 route.
for (const [part, run, id] of MEMORY1) {
  test(`${id}: not-run off the Mac, not-run without LocAI, fail when the route is not served, pass MEASURED, metrics survive the receipt`, async () => {
    assert.deepEqual(await run({ platform: 'linux', fetchImpl: async () => assert.fail('no call off the Mac') }), { status: 'not-run', code: 'PLATFORM' });
    assert.deepEqual(await run({ platform: 'darwin', fetchImpl: async () => { throw refused(); } }), { status: 'not-run', code: 'LOCAI_NOT_RUNNING' });
    assert.equal((await run({ platform: 'darwin', fetchImpl: async () => Response.json({}, { status: 404 }) })).code, 'DIAGNOSTICS_NOT_SERVED');
    const urls = [];
    const m = { sessionsStored: 6, userTurns: 40, candidates: 12, droppedRestricted: 3, droppedAfterRestricted: 9, refusedInventedSpecific: 1, liveFacts: 2, retiredFade: 4, retiredNotRecorded: 7 };
    const r = await run({ platform: 'darwin', fetchImpl: async (url, init) => { urls.push([url, init.method]); return Response.json({ part, metrics: m }); } });
    assert.deepEqual(urls, [[`http://127.0.0.1:8890/tai/diagnostics/g0?part=${part}`, 'GET']]);
    assert.equal(r.code, 'MEASURED'); assert.deepEqual(r.metrics, m);
    const rec = buildReceipt({ identity, stage: 'memory-1', probeListSha256: 'e'.repeat(64), mac: {}, startedAt: 1, finishedAt: 2, results: [{ id, durationMs: 5, ...r }] }).results[0];
    assert.deepEqual([rec.status, rec.code, rec.metrics], ['pass', 'MEASURED', m], 'every metric survives the receipt');
  });
}

test('the probe list names stage memory-1: the kit self-check, the launcher, then the noticer and the retired reasons', () => {
  const { list } = loadProbeList(KIT_ROOT);
  assert.deepEqual(probeListProblems(list), []);
  assert.deepEqual(list.stages['memory-1'], ['kit-self-check', 'locai-launcher', 'memory1-noticer', 'memory1-retired']);
  for (const id of list.stages['memory-1']) assert.ok(list.probes[id], id);
  for (const id of ['memory1-noticer', 'memory1-retired']) assert.deepEqual([list.probes[id].kind, list.probes[id].platform], ['module', 'darwin']);
});
