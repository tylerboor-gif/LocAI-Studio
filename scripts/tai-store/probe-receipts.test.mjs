// v6.8.7.2 D4: the Health tab's read-only view of saved probe receipts: newest first, counts and human titles only.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createServer } from 'node:http';
import { readProbeReceipts, createTaiServices } from '../locai-tai-services.mjs';

const entry = (stage, finishedAt, results, extra = {}) => ({ receipt: { stage, finishedAt, validity: 'VALID', commit: 'a'.repeat(40), results, ...extra }, comment: 'SECRET LOG TEXT' });
function root() {
  const r = mkdtempSync(join(tmpdir(), 'locai-receipts-'));
  mkdirSync(join(r, '.locai', 'probe', 'outbox'), { recursive: true }); mkdirSync(join(r, 'scripts', 'probe'), { recursive: true });
  writeFileSync(join(r, 'scripts', 'probe', 'probe-list.json'), JSON.stringify({ probes: { 'native-check': { title: 'Native apps launch, answer and restart' }, 'kit-self-check': { title: 'Probe kit can see the checkout' } } }));
  const put = (n, e) => writeFileSync(join(r, '.locai', 'probe', 'outbox', n), typeof e === 'string' ? e : JSON.stringify(e));
  return { r, put };
}

test('no outbox yet gives an empty list, not an error', () => {
  const r = mkdtempSync(join(tmpdir(), 'locai-receipts-'));
  try { assert.deepEqual(readProbeReceipts({ selfRoot: r }), { receipts: [] }); } finally { rmSync(r, { recursive: true, force: true }); }
});

test('newest first, limited, failing checks by human title, unreadable files skipped, nothing else leaks', () => {
  const { r, put } = root();
  try {
    put('a-one.json', entry('stage-a', '2026-11-10T10:00:00.000Z', [{ id: 'kit-self-check', status: 'pass' }]));
    put('b-two.json', entry('stage-b', '2026-11-12T10:00:00.000Z', [{ id: 'native-check', status: 'fail', code: 'APP_DID_NOT_START', detail: { first: '/Users/ty/secret' } }, { id: 'mystery', status: 'fail' }, { id: 'kit-self-check', status: 'pass' }, { id: 'x', status: 'not-run' }]));
    put('c-bad.json', '{not json'); put('d-odd.json', { receipt: { stage: 'x' } });
    const all = readProbeReceipts({ selfRoot: r, limit: 5 }).receipts;
    assert.deepEqual(all.map(x => x.stage), ['stage-b', 'stage-a']);
    assert.deepEqual([all[0].pass, all[0].fail, all[0].notRun], [1, 2, 1]);
    assert.deepEqual(all[0].failing, [{ id: 'native-check', title: 'Native apps launch, answer and restart', code: 'APP_DID_NOT_START' }, { id: 'mystery', title: 'mystery', code: null }]);
    assert.equal(readProbeReceipts({ selfRoot: r, limit: 1 }).receipts.length, 1);
    const wire = JSON.stringify(all); assert.ok(!/secret|SECRET|aaaa|\/Users/.test(wire));
  } finally { rmSync(r, { recursive: true, force: true }); }
});

test('the route is read only and answers GET', async () => {
  const { r, put } = root();
  put('a.json', entry('stage-a', '2026-11-10T10:00:00.000Z', [{ id: 'kit-self-check', status: 'pass' }]));
  const tai = createTaiServices({ selfRoot: r, envValue: k => (k === 'LOCAI_TAI_NATIVE_FIXTURE' ? '1' : undefined), platform: 'linux' });
  const server = createServer(async (req, res) => { const url = new URL(req.url || '/', 'http://127.0.0.1'); const json = (c, b) => { if (!res.headersSent) res.writeHead(c, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(b)); }; if (!(await tai.handle(url, req, json, res))) json(404, {}); });
  await new Promise(ok => server.listen(0, '127.0.0.1', ok));
  const base = `http://127.0.0.1:${server.address().port}/tai/insights/receipts`;
  try {
    const ok = await fetch(base, { headers: { 'X-LocAI-Client': 'locai-app' } });
    assert.equal(ok.status, 200); assert.equal((await ok.json()).receipts[0].stage, 'stage-a');
    const post = await fetch(base, { method: 'POST', headers: { 'X-LocAI-Client': 'locai-app' } });
    assert.ok(post.status === 405 || post.status === 403);
    assert.equal((await fetch(base)).status >= 400, true, 'the same guard as the other insights routes');
  } finally { server.close(); rmSync(r, { recursive: true, force: true }); }
});
