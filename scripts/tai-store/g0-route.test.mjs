// v6.8.8.3 Gate 0 (G0.3): GET /tai/diagnostics/g0?part=… on a real services instance (fixture mode, temp stores). Read only,
// guarded like the other insight routes, numbers and flags only.
import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createServer } from 'node:http';
import { createTaiServices } from '../locai-tai-services.mjs';

const H = { 'X-LocAI-Client': 'locai-app' };
async function serve({ sleep = true } = {}) {
  const r = mkdtempSync(join(tmpdir(), 'locai-g0-'));
  const env = { LOCAI_TAI_NATIVE_FIXTURE: '1', LOCAI_TAI_MEMORY_DIR: join(r, 'mem'), LOCAI_TAI_TELEMETRY_DIR: join(r, 'tel'), ...(sleep ? { LOCAI_TAI_SLEEP_DIR: join(r, 'sleep') } : {}) };
  const tai = createTaiServices({ selfRoot: r, envValue: (k) => env[k], platform: 'linux' });
  const server = createServer(async (req, res) => { const url = new URL(req.url || '/', 'http://127.0.0.1'); const json = (c, b) => { if (!res.headersSent) res.writeHead(c, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(b)); }; if (!(await tai.handle(url, req, json, res))) json(404, {}); });
  await new Promise((ok) => server.listen(0, '127.0.0.1', ok));
  const base = `http://127.0.0.1:${server.address().port}/tai/diagnostics/g0`;
  return { base, done: () => { server.close(); tai.shutdown?.(); rmSync(r, { recursive: true, force: true }); } };
}

test('each part answers 200 { part, metrics } with numbers and flags only', async () => {
  const s = await serve();
  try {
    for (const part of ['memory-life', 'sleep-learning', 'sleep-watch', 'cutoffs']) {
      const res = await fetch(`${s.base}?part=${part}`, { headers: H });
      assert.equal(res.status, 200, part);
      const b = await res.json();
      assert.equal(b.part, part);
      assert.ok(Object.keys(b.metrics).length > 0, part);
      for (const [k, v] of Object.entries(b.metrics)) assert.ok(typeof v === 'number' || typeof v === 'boolean', `${part}.${k}`);
    }
  } finally { s.done(); }
});

test('POST is 405, an unknown or missing part is 404, no header is refused', async () => {
  const s = await serve();
  try {
    assert.equal((await fetch(`${s.base}?part=cutoffs`, { method: 'POST', headers: H })).status, 405);
    assert.equal((await fetch(`${s.base}?part=nope`, { headers: H })).status, 404);
    assert.equal((await fetch(s.base, { headers: H })).status, 404);
    assert.ok((await fetch(`${s.base}?part=cutoffs`)).status >= 400, 'the same guard as the other routes');
  } finally { s.done(); }
});

test('the sleep parts answer 503 when the sleep pass does not run; the others still answer', async () => {
  const s = await serve({ sleep: false });
  try {
    assert.equal((await fetch(`${s.base}?part=sleep-learning`, { headers: H })).status, 503);
    assert.equal((await fetch(`${s.base}?part=sleep-watch`, { headers: H })).status, 503);
    assert.equal((await fetch(`${s.base}?part=memory-life`, { headers: H })).status, 200);
  } finally { s.done(); }
});

test('v6.8.8.3 Gate E1: part=notice-log and part=retired answer 200 { part, metrics } with numbers and flags only, in fixture mode too', async () => {
  const s = await serve({ sleep: false });
  try {
    for (const part of ['notice-log', 'retired']) {
      const res = await fetch(`${s.base}?part=${part}`, { headers: H });
      assert.equal(res.status, 200, part);
      const b = await res.json();
      assert.equal(b.part, part); assert.ok(Object.keys(b.metrics).length > 0, part);
      for (const [k, v] of Object.entries(b.metrics)) assert.ok(typeof v === 'number' || typeof v === 'boolean', `${part}.${k}`);
      assert.equal((await fetch(`${s.base}?part=${part}`, { method: 'POST', headers: H })).status, 405, `${part}: POST refused`);
      assert.ok((await fetch(`${s.base}?part=${part}`)).status >= 400, `${part}: the same guard as the other routes`);
    }
    const nl = (await (await fetch(`${s.base}?part=notice-log`, { headers: H })).json()).metrics;
    assert.equal(nl.sessionsStored, 0); assert.equal(nl.hoursSinceLastSession, -1);
    const rt = (await (await fetch(`${s.base}?part=retired`, { headers: H })).json()).metrics;
    assert.equal(rt.liveTotal, 0); assert.equal(rt.retiredNotRecorded, 0);
  } finally { s.done(); }
});
