// v6.8.8.1 Gate A — the launcher's LocAI Shape runner against a fake Shape (a small Node script that behaves per the job's computeUnits word).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { chmodSync, existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createShapeRunner } from './shape.mjs';
import { SHARP_MODEL } from './sharp-model.mjs';

const FAKE = `#!/usr/bin/env node
const fs = require('node:fs'), path = require('node:path');
const job = JSON.parse(fs.readFileSync(process.argv[process.argv.indexOf('--job') + 1], 'utf8'));
const here = path.dirname(process.argv[1]);
fs.writeFileSync(path.join(here, 'ran.marker'), '1');
fs.writeFileSync(path.join(here, 'job-copy.json'), JSON.stringify(job));
const say = (o) => process.stdout.write(JSON.stringify(o) + '\\n');
const b = job.computeUnits;
if (b === 'die') process.kill(process.pid, 'SIGKILL');
else if (b === 'fail') { say({ ok: false, code: 'bad-picture', message: 'x' }); process.exit(1); }
else if (b === 'nofile') say({ ok: true, wallMs: 1 });
else if (b === 'sleep') { fs.writeFileSync(job.out + '.partial', 'half'); setTimeout(() => {}, 30000); }
else { fs.writeFileSync(job.out, 'ply-bytes-0123456789'); say({ ok: true, wallMs: 4321, gaussiansAfter: 589824, focalPx: 1234.5 }); }
`;

function rig(t, { installed = true, timeoutMs } = {}) {
  const root = mkdtempSync(join(tmpdir(), 'shape-test-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const exe = join(root, 'fake-shape.cjs'), exchange = join(root, 'exchange');
  writeFileSync(exe, FAKE); chmodSync(exe, 0o755);
  return { root, exe, exchange };
}
async function make(t, o = {}) {
  const r = rig(t, o);
  const { mkdirSync } = await import('node:fs');
  mkdirSync(r.exchange);
  const runner = createShapeRunner({
    selfRoot: r.root, exchangeDir: async () => r.exchange, exePath: () => r.exe, timeoutMs: o.timeoutMs,
    modelState: () => o.installed === false ? { installed: false, reason: 'not-installed' } : { installed: true, reason: '' },
  });
  const scans = join(r.root, '.locai', 'tai', 'scans');
  return { ...r, runner, scans, marker: join(r.root, 'ran.marker'), jobCopy: join(r.root, 'job-copy.json') };
}
const waitFor = async (fn, ms = 5000) => { const end = Date.now() + ms; while (!fn()) { if (Date.now() > end) throw new Error('timed out waiting'); await new Promise((r) => setTimeout(r, 10)); } };
const leftovers = (dir) => existsSync(dir) ? readdirSync(dir).filter((n) => n.endsWith('.ply') || n.endsWith('.partial')) : [];

test('no model: no-model and the runner is never started', async (t) => {
  const h = await make(t, { installed: false });
  const r = await h.runner.scan({ picture: '/p.png', computeUnits: 'ok' });
  assert.equal(r.ok, false); assert.equal(r.code, 'no-model');
  assert.equal(existsSync(h.marker), false);
});

test('ok: the file, the facts, the job it was given, and cleanup', async (t) => {
  const h = await make(t);
  const r = await h.runner.scan({ picture: '/p.png', computeUnits: 'ok' });
  assert.equal(r.ok, true);
  assert.match(r.file, /^scan-[0-9a-f]{16}\.ply$/);
  const path = join(h.scans, r.file);
  assert.ok(existsSync(path));
  assert.equal(r.bytes, statSync(path).size);
  assert.equal(r.gaussiansAfter, 589824); assert.equal(r.focalPx, 1234.5);
  assert.equal(r.runnerWallMs, 4321); assert.equal(typeof r.wallMs, 'number');
  assert.deepEqual(readdirSync(h.exchange), [], 'the job file is gone');
  assert.equal(statSync(h.scans).mode & 0o777, 0o700);
  const job = JSON.parse(readFileSync(h.jobCopy, 'utf8'));
  assert.ok(job.model.endsWith('.locai/models/sharp/sharp.mlpackage'));
  assert.ok(job.cache.endsWith('.locai/models/sharp/compiled'));
  assert.equal(job.modelKey, SHARP_MODEL.revision.slice(0, 12));
  assert.equal(job.decimate, 0.5);
  assert.equal(job.out, path);
  assert.equal(job.lock, join(h.scans, '.lock'));
  assert.equal(h.runner.isRunning(), false);
});

test('busy: a second scan while one runs is refused', async (t) => {
  const h = await make(t);
  const first = h.runner.scan({ picture: '/p.png', computeUnits: 'sleep' });
  await waitFor(() => existsSync(h.marker));
  const second = await h.runner.scan({ picture: '/p.png', computeUnits: 'ok' });
  assert.equal(second.code, 'busy');
  h.runner.cancel(); await first;
});

test('cancel: kills the scan and keeps no file; with nothing running it does nothing', async (t) => {
  const h = await make(t);
  assert.deepEqual(h.runner.cancel(), { cancelled: false });
  const p = h.runner.scan({ picture: '/p.png', computeUnits: 'sleep' });
  await waitFor(() => existsSync(h.marker) && readdirSync(h.scans).some((n) => n.endsWith('.partial')));
  assert.deepEqual(h.runner.cancel(), { cancelled: true });
  const r = await p;
  assert.equal(r.code, 'cancelled');
  assert.deepEqual(leftovers(h.scans), []);
});

test('a runner killed before it speaks is reported as stopped', async (t) => {
  const h = await make(t);
  assert.equal((await h.runner.scan({ picture: '/p.png', computeUnits: 'die' })).code, 'stopped');
});

test('a runner that says it failed passes its code through', async (t) => {
  const h = await make(t);
  const r = await h.runner.scan({ picture: '/p.png', computeUnits: 'fail' });
  assert.equal(r.ok, false); assert.equal(r.code, 'bad-picture');
});

test('a runner that says ok but wrote no file is runner-failed', async (t) => {
  const h = await make(t);
  assert.equal((await h.runner.scan({ picture: '/p.png', computeUnits: 'nofile' })).code, 'runner-failed');
});

test('a scan that runs too long is stopped and leaves nothing', async (t) => {
  const h = await make(t, { timeoutMs: 300 });
  const r = await h.runner.scan({ picture: '/p.png', computeUnits: 'sleep' });
  assert.equal(r.code, 'timed-out');
  assert.deepEqual(leftovers(h.scans), []);
});
