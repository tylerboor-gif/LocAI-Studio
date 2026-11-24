// v6.8.8.1 Gate A — the desk-scan probe against a stand-in launcher: both scans, the Desktop folder, and every not-run / fail path.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { randomBytes } from 'node:crypto';
import { run, scanMetrics, SCAN_WAYS, SCAN_TEST_FOLDER } from './probes/desk-scan.mjs';

let n = 0;
const sha = () => (++n).toString(16).padStart(40, '0');
let clock = 0;
const deskRow = (event, metrics) => ({ event, runId: 'run-1', at: Date.now() - 5000 + (++clock % 1000), metrics });

function rig(t, { rows = [deskRow('desk-select', { number: 1, byPoint: true, pictureId: 7 })], installed = true, down = false, answer = 'y', scanAnswers = null } = {}) {
  const dir = mkdtempSync(join(tmpdir(), 'desk-scan-test-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const root = join(dir, 'root'), folder = join(dir, 'Desktop', SCAN_TEST_FOLDER);
  mkdirSync(folder, { recursive: true }); writeFileSync(join(folder, 'old.ply'), 'old');
  mkdirSync(root);
  const identity = { commit: sha(), tree: 'b'.repeat(40) };
  const scans = [], asked = [];
  const fetchImpl = async (url, init = {}) => {
    if (down) throw Object.assign(new Error('refused'), { cause: { code: 'ECONNREFUSED' } });
    const path = new URL(url).pathname;
    if (path === '/tai/native/shape/status') return Response.json({ model: { installed }, setupCommand: 'node scripts/sharp-setup.mjs' });
    if (path === '/tai/native/status') return Response.json({ state: 'ready' });
    if (path === '/tai/telemetry/bench') return Response.json({ runs: rows.map((r) => ({ suiteId: 'hands-workspace', source: { ...identity, dirty: false }, runId: r.runId, at: r.at, event: r.event, metrics: r.metrics })) });
    if (path === '/tai/native/consent/grant') return Response.json({ consentRef: 'c1' });
    if (path === '/tai/native/shape/scan') {
      const body = JSON.parse(init.body); scans.push(body);
      const canned = scanAnswers?.[scans.length - 1];
      if (canned) return Response.json(canned);
      const file = `scan-${randomBytes(8).toString('hex')}.ply`;
      mkdirSync(join(root, '.locai', 'tai', 'scans'), { recursive: true });
      writeFileSync(join(root, '.locai', 'tai', 'scans', file), 'ply');
      return Response.json({ ok: true, file, ms: 900, wallMs: 1000, peakFootprintBytes: 4e9, gaussiansBefore: 1179648, gaussiansInMask: 300000, gaussiansAfter: 150000 + scans.length, bytes: 2400000, focalPx: 1000 + scans.length, focalSource: 'default-30mm', cutoutWidth: 400, cutoutHeight: 300, stillWidth: 1920, stillHeight: 1080, compiledNow: false });
    }
    return Response.json({ error: 'unknown' }, { status: 404 });
  };
  const out = []; 
  const ctx = { identity, platform: 'darwin', root, scanFolder: folder, fetchImpl, settleMs: 0, pollMs: 10, ask: async (q) => { asked.push(q); return answer; }, out: { write: (s) => out.push(s) } };
  return { ctx, root, folder, scans, asked, out };
}
const scratch = (root) => { const d = join(root, '.locai', 'tai', 'scans'); return existsSync(d) ? readdirSync(d).filter((x) => x.endsWith('.ply')) : []; };

test('SCANNED_BOTH: two scans in order, files on the Desktop folder, scratch deleted, numbers only', async (t) => {
  const h = rig(t);
  const r = await run(h.ctx);
  assert.deepEqual([r.status, r.code], ['pass', 'SCANNED_BOTH']);
  assert.deepEqual(h.scans.map((s) => s.way), ['cutout', 'context']);
  for (const s of h.scans) assert.deepEqual([s.object, s.decimate, s.consentRef], [7, 0.5, 'c1']);
  assert.deepEqual(readdirSync(h.folder).sort(), SCAN_WAYS.map((w) => w.file).sort());
  assert.deepEqual(scratch(h.root), []);
  const vals = Object.values(r.metrics);
  assert.ok(vals.length <= 64);
  assert.ok(vals.every((v) => typeof v === 'number' || typeof v === 'boolean'));
  assert.equal(r.metrics.aGaussiansAfter, 150001); assert.equal(r.metrics.bFocalPx, 1002); assert.equal(r.metrics.stillWidth, 1920);
});

test('NO_MODEL: not run, and the owner is not asked', async (t) => {
  const h = rig(t, { installed: false });
  const r = await run(h.ctx);
  assert.deepEqual([r.status, r.code], ['not-run', 'NO_MODEL']);
  assert.equal(h.asked.length, 0);
});

test('LOCAI_NOT_RUNNING when the launcher refuses the connection', async (t) => {
  const r = await run(rig(t, { down: true }).ctx);
  assert.deepEqual([r.status, r.code], ['not-run', 'LOCAI_NOT_RUNNING']);
});

test('OWNER_SKIPPED when the owner answers no, and no scan is made', async (t) => {
  const h = rig(t, { answer: 'n' });
  assert.equal((await run(h.ctx)).code, 'OWNER_SKIPPED');
  assert.equal(h.scans.length, 0);
});

test('NO_OBJECT_SELECTED when the Desk Lab recorded no selection', async (t) => {
  const r = await run(rig(t, { rows: [] }).ctx);
  assert.deepEqual([r.status, r.code], ['not-run', 'NO_OBJECT_SELECTED']);
});

test('NO_PICTURE_ID when the selection row carries no picture id', async (t) => {
  const h = rig(t, { rows: [deskRow('desk-select', { number: 1, byPoint: true })] });
  const r = await run(h.ctx);
  assert.deepEqual([r.status, r.code], ['not-run', 'NO_PICTURE_ID']);
  assert.equal(h.scans.length, 0);
});

test('SCAN_B_NO_CONTEXT when the second scan has no context; a is ok, b is not', async (t) => {
  const h = rig(t, { scanAnswers: [null, { ok: false, code: 'no-context', message: 'nothing around the object' }] });
  const r = await run(h.ctx);
  assert.deepEqual([r.status, r.code], ['fail', 'SCAN_B_NO_CONTEXT']);
  assert.equal(r.metrics.aOk, true); assert.equal(r.metrics.bOk, false);
  assert.deepEqual(readdirSync(h.folder), ['a-cutout-on-grey.ply']);
});

test('scanMetrics of no answer: -1 for numbers, false for flags', () => {
  const m = scanMetrics('a', null);
  for (const v of Object.values(m)) assert.ok(v === -1 || v === false, String(v));
  assert.equal(m.aOk, false);
});

test('the stage and the probe are listed', () => {
  const list = JSON.parse(readFileSync(new URL('./probe-list.json', import.meta.url), 'utf8'));
  assert.deepEqual(list.stages['desk-scan-1'], ['kit-self-check', 'locai-launcher', 'native-apps-build', 'desk-scan']);
  assert.equal(list.probes['desk-scan'].module, 'scripts/probe/probes/desk-scan.mjs');
  assert.equal(list.probes['desk-scan'].platform, 'darwin');
});
