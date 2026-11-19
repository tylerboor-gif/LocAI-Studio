// v6.8.7.5 Gate 0 — stage hub-0 (`hub-edge`) against a stand-in launcher serving the Hub page's own rows (src/utils/hubEdge.ts):
// every pass, fail and not-run code, one question, a wait that names what it waits for, numbers and flags only.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { run, classifyEdge, pickEdgeRow, ASK } from './probes/hub-edge.mjs';
import { sanitizeResult } from './receipt.mjs';
import { loadProbeList, KIT_ROOT } from './kit.mjs';

const identity = { commit: 'a'.repeat(40), tree: 'b'.repeat(40) };
const edge = (o = {}) => ({ windowHeight: 900, mountBottom: 900, hubBottom: 900, boardBottom: 815, jobsBottom: 900, hubGap: 0, boardGap: 85, jobsGap: 0, hasBoard: true, reachesEdge: true, ...o });
const SHORT = { mountBottom: 888, hubBottom: 888, jobsBottom: 888, hubGap: 12, jobsGap: 12, reachesEdge: false };

function standIn(rowsByCall, o = {}) {
  let calls = 0;
  const fetchImpl = async (url) => {
    if (o.down) throw Object.assign(new Error('refused'), { cause: { code: 'ECONNREFUSED' } });
    const path = new URL(url).pathname, now = Date.now();
    if (path === '/tai/telemetry/retention') return Response.json({ days: 30 });
    if (path === '/tai/telemetry/bench') {
      const rows = rowsByCall[Math.min(calls++, rowsByCall.length - 1)] ?? [];
      return Response.json({ runs: [
        ...rows.map((m, i) => ({ suiteId: 'hub-edge', source: { ...identity, dirty: false }, runId: 'r', at: now - 1000 + i, event: 'hub-edge', metrics: m })),
        { suiteId: 'hub-edge', source: { commit: 'c'.repeat(40), tree: identity.tree, dirty: false }, runId: 'old', at: now, event: 'hub-edge', metrics: edge(SHORT) },   // another commit never counts
        { suiteId: 'hub-edge', source: { ...identity, dirty: true }, runId: 'dirty', at: now, event: 'hub-edge', metrics: edge(SHORT) },                         // nor uncommitted changes
      ] });
    }
    return Response.json({ error: 'unknown' }, { status: 404 });
  };
  return { fetchImpl, calls: () => calls };
}
const ctx = (fetchImpl, answers = ['y'], extra = {}) => {
  const asked = [], said = [];
  return { asked, said, c: { identity, platform: 'darwin', fetchImpl, sleep: async () => {}, everyMs: 0, waitMs: 0, out: { write: t => said.push(t) },
    ask: async q => { asked.push(q); return answers.shift() ?? ''; }, ...extra } };
};

test('hub-edge passes when the Hub, its page and the jobs column reach the window', async () => {
  const { c, asked, said } = ctx(standIn([[edge()]]).fetchImpl);
  const r = await run(c);
  assert.equal(r.status, 'pass'); assert.equal(r.code, 'REACHES_EDGE');
  assert.equal(r.metrics.hubGap, 0); assert.equal(r.metrics.boardGap, 85); assert.equal(r.metrics.mountGap, 0);
  assert.equal(asked.length, 1, 'one question, one y'); assert.equal(asked[0].startsWith(ASK), true);
  assert.match(asked[0], /Hub › Mission Control/);
  assert.match(said[0], /Expected owner time/);
});

test('hub-edge fails with the gaps when the Hub stops short (the 12px bug)', async () => {
  const r = await run(ctx(standIn([[edge(SHORT)]]).fetchImpl).c);
  assert.equal(r.status, 'fail'); assert.equal(r.code, 'HUB_SHORT_OF_EDGE');
  assert.equal(r.metrics.hubGap, 12); assert.equal(r.metrics.jobsGap, 12); assert.equal(r.metrics.mountGap, 12);
});

test('hub-edge waits for a Board reading and says what it waits for', async () => {
  const s = standIn([[], [edge({ hasBoard: false, boardBottom: -1, boardGap: -1 })], [edge()]]);
  let t = 0;
  const { c, said } = ctx(s.fetchImpl, ['y'], { waitMs: 60_000, sayEveryMs: 0, now: () => (t += 5_000) });
  const r = await run(c);
  assert.equal(r.code, 'REACHES_EDGE'); assert.equal(s.calls(), 3);
  assert.ok(said.some(l => /no reading yet/.test(l)) && said.some(l => /without a Board/.test(l)));
});

test('hub-edge not-run codes', async () => {
  assert.equal((await run(ctx(standIn([[]], { down: true }).fetchImpl).c)).code, 'LOCAI_NOT_RUNNING');
  assert.equal((await run({ ...ctx(standIn([[edge()]]).fetchImpl).c, ask: null })).code, 'OWNER_CHECK_NEEDED');
  assert.equal((await run(ctx(standIn([[edge()]]).fetchImpl, ['s']).c)).code, 'OWNER_SKIPPED');
  assert.equal((await run(ctx(standIn([[]]).fetchImpl).c)).code, 'NO_EDGE_ROW', 'other commits and dirty rows never count');
  assert.equal((await run(ctx(standIn([[edge({ hasBoard: false, boardBottom: -1, boardGap: -1 })]]).fetchImpl).c)).code, 'NO_BOARD_SHOWN');
});

test('the newest Board reading wins; classify is numbers and flags only', () => {
  const rows = [{ event: 'hub-edge', at: 1, metrics: edge(SHORT) }, { event: 'hub-edge', at: 2, metrics: edge() }, { event: 'hub-edge', at: 3, metrics: edge({ hasBoard: false }) }];
  assert.equal(pickEdgeRow(rows).at, 2);
  const out = classifyEdge(pickEdgeRow(rows), 3);
  for (const v of Object.values(out.metrics)) assert.ok(typeof v === 'number' || typeof v === 'boolean');
  const clean = sanitizeResult('hub-edge', { status: out.status, code: out.code, durationMs: 1, metrics: out.metrics });
  assert.deepEqual(clean.metrics, out.metrics);
});

test('stage hub-0 is the kit check, the launcher and hub-edge', () => {
  const { list } = loadProbeList(KIT_ROOT);
  assert.deepEqual(list.stages['hub-0'], ['kit-self-check', 'locai-launcher', 'hub-edge']);
  assert.equal(list.probes['hub-edge'].module, 'scripts/probe/probes/hub-edge.mjs');
});
