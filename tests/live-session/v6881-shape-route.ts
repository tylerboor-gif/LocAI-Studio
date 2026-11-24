// v6.8.8.1 Gate A — the launcher's LocAI Shape routes (/tai/native/shape/*) in fixture mode: the fixture Senses twin
// writes a scan's inputs (picture, and for the context way a mask) into the exchange directory; a fake LocAI Shape
// (a node script that stands in for SHARP's runner) reads the job, notes whether those files existed, and writes the
// result; the launcher returns only the file's name and deletes the inputs on every path. $0, no camera, no model.
import '../support/setup';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { chmodSync, existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { createNativeServices } from '../../scripts/tai-native/services.mjs';
import { FIX_CORNERS } from '../../scripts/tai-native/desk-fixtures.mjs';
import { setNativeTransportForTests, nativeInvoke, nativeConsentGrant } from '../../src/utils/tai/nativeClient';
import type { DeskObjectInfo } from '../../src/utils/tai/senses/deskProtocol';
import { provesAsync, finishEvidenceSuite } from '../support/evidence';

const C = { claim: undefined as never, evidence: 'production-behavior' as const };
const realFetch = globalThis.fetch;
const until = async (f: () => boolean | Promise<boolean>, label: string, ms = 8000) => { const end = Date.now() + ms; while (!(await f())) { if (Date.now() > end) throw new Error(`Timed out: ${label}`); await new Promise(r => setTimeout(r, 15)); } };
const CLIENT = { 'X-LocAI-Client': 'locai-app' };

type Seen = { job: { picture: string; mask: string | null; out: string; decimate: number }; pictureExisted: boolean; maskExisted: boolean | null; pictureBytes: number };

/** A launcher over the Senses twin with a fake LocAI Shape. `state.installed` is read at every call. */
async function launcher() {
  const root = mkdtempSync(join(tmpdir(), 'locai-shape-route-'));
  const record = join(root, 'seen.jsonl'), exe = join(root, 'fake-shape.mjs');
  writeFileSync(exe, `#!/usr/bin/env node
import { appendFileSync, existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
const job = JSON.parse(readFileSync(process.argv[process.argv.indexOf('--job') + 1], 'utf8'));
appendFileSync(${JSON.stringify(record)}, JSON.stringify({ job, pictureExisted: existsSync(job.picture), maskExisted: job.mask ? existsSync(job.mask) : null, pictureBytes: existsSync(job.picture) ? statSync(job.picture).size : 0 }) + '\\n');
mkdirSync(dirname(job.out), { recursive: true });
writeFileSync(job.out, 'ply\\n');
console.log(JSON.stringify({ ok: true, gaussians: 1234, wallMs: 5 }));
`, { mode: 0o755 });
  chmodSync(exe, 0o755);
  const state = { installed: true };
  const services = createNativeServices({ selfRoot: process.cwd(), envValue: (k: string) => (k === 'LOCAI_TAI_NATIVE_FIXTURE' ? '1' : ''), platform: 'linux',
    supervisorOptions: { fixtureArgs: ['--behave', 'desk-fast'], shape: { selfRoot: root, exePath: () => exe, ensureBuilt: async () => {}, modelState: () => ({ installed: state.installed, reason: state.installed ? '' : 'not set up' }) } } });
  const server = createServer(async (req, res) => { const json = (code: number, body: unknown) => { res.statusCode = code; res.setHeader('Content-Type', 'application/json'); res.end(JSON.stringify(body)); }; if (!await services.handle(new URL(req.url ?? '/', 'http://127.0.0.1'), req, json, res)) json(404, {}); });
  await new Promise<void>(r => server.listen(0, '127.0.0.1', r));
  const base = `http://127.0.0.1:${(server.address() as { port: number }).port}`;
  setNativeTransportForTests(((input: RequestInfo | URL, init?: RequestInit) => realFetch(String(input).replace(/^\/launcher/, base), init)) as typeof fetch);
  const call = async (path: string, body?: Record<string, unknown>) => {
    const r = await realFetch(`${base}${path}`, body ? { method: 'POST', headers: { ...CLIENT, 'Content-Type': 'application/json' }, body: JSON.stringify(body) } : { headers: CLIENT });
    return { status: r.status, body: await r.json() as Record<string, any> };
  };
  const seen = (): Seen[] => (existsSync(record) ? readFileSync(record, 'utf8').split('\n').filter(Boolean).map(l => JSON.parse(l)) : []);
  const exchange = async () => resolve(await services.supervisor.exchangeDir());
  const inputsLeft = async () => readdirSync(await exchange()).filter(n => /^scan-.*\.png$/.test(n));
  const scansDir = join(root, '.locai', 'tai', 'scans');
  return { services, call, seen, exchange, inputsLeft, state, root, scansDir, async close() { setNativeTransportForTests(null); await services.shutdown(); await new Promise<void>(r => server.close(() => r())); rmSync(root, { recursive: true, force: true }); } };
}
const grant = async () => (await nativeConsentGrant('desk-lab', { purpose: 'desk-lab' })).consentRef;
/** A Desk Lab run on the fixture webcam with the fixture work area: its objects as they are reported. */
function track() {
  const ac = new AbortController(), objects: DeskObjectInfo[] = [], frames: unknown[] = [];
  const done = (async () => {
    const consentRef = await grant();
    return nativeInvoke('senses', 'handPose', 'track', { deviceId: 'fixture-camera-1', fps: 30, desk: { corners: FIX_CORNERS } }, { consentRef, deadlineMs: 120_000, signal: ac.signal, trace: false,
      onChunk: (c: any) => { if (c.deskObject) objects.push(c.deskObject); else frames.push(c); } }).catch((e: unknown) => e);
  })();
  return { objects, async stop() { ac.abort(); await done; }, ready: () => until(() => frames.length > 0, 'the Desk Lab run streams') };
}

await provesAsync({ ...C, id: 'v6881.shape.status_and_the_routes_without_a_desk_lab_run', sourceRef: 'GET /tai/native/shape/status; POST scan without a run; POST cancel with nothing running; objectLift.scanInputs through /invoke → services.mjs' }, async () => {
  const L = await launcher();
  try {
    const s = await L.call('/tai/native/shape/status');
    assert.equal(s.status, 200);
    assert.equal(s.body.running, false); assert.equal(s.body.model.installed, true); assert.equal(s.body.setupCommand, 'node scripts/sharp-setup.mjs');
    assert.ok(!('message' in s.body), 'nothing to say when the model is there');
    // no Desk Lab run: no scan, whatever else is true
    const scan = await L.call('/tai/native/shape/scan', { object: 1, way: 'cutout', consentRef: await grant() });
    assert.deepEqual([scan.status, scan.body.code], [403, 'desk-lab-off']);
    assert.deepEqual((await L.call('/tai/native/shape/cancel', {})).body, { cancelled: false });
    assert.equal(L.seen().length, 0, 'the scanner was never started');
    // the inputs leave LocAI Senses only through the scan route
    const inv = await L.call('/tai/native/invoke', { app: 'senses', module: 'objectLift', op: 'scanInputs', args: { object: 1, way: 'cutout', purpose: 'desk-lab' }, consentRef: await grant() });
    assert.deepEqual([inv.status, inv.body.code], [403, 'policy']);
    assert.deepEqual(await L.inputsLeft(), []);
  } finally { await L.close(); }
});

await provesAsync({ ...C, id: 'v6881.shape.scan_hands_the_inputs_to_the_runner_returns_a_file_name_and_deletes_the_inputs', sourceRef: 'POST /tai/native/shape/scan → objectLift.scanInputs (exchange files) → shape.mjs scan (job, fake runner, scans dir) → inputs removed' }, async () => {
  const L = await launcher();
  const run = track();
  try {
    await until(() => run.objects.some(o => o.picture && typeof o.id === 'number'), 'an object with a picture');
    const obj = run.objects.find(o => o.picture)!, ex = await L.exchange();
    // the model is missing: said so, nothing started
    L.state.installed = false;
    const st = await L.call('/tai/native/shape/status');
    assert.deepEqual([st.body.model.installed, typeof st.body.message], [false, 'string']); assert.ok(st.body.message.length > 0);
    const no = await L.call('/tai/native/shape/scan', { object: obj.id, way: 'cutout', consentRef: await grant() });
    assert.deepEqual([no.status, no.body.code], [409, 'no-model']);
    assert.equal(L.seen().length, 0); assert.deepEqual(await L.inputsLeft(), []);
    L.state.installed = true;

    // the context way: a picture and a mask, both there while the runner ran, both gone after
    const ctx = await L.call('/tai/native/shape/scan', { object: obj.id, way: 'context', consentRef: await grant() });
    assert.equal(ctx.status, 200, JSON.stringify(ctx.body));
    assert.equal(ctx.body.ok, true); assert.match(ctx.body.file, /^scan-[0-9a-f]{16}\.ply$/); assert.equal(ctx.body.way, 'context');
    assert.ok(ctx.body.cutoutWidth > 0 && ctx.body.cutoutHeight > 0, `the cut-out's size is reported: ${ctx.body.cutoutWidth} x ${ctx.body.cutoutHeight}`);
    assert.ok(existsSync(join(L.scansDir, ctx.body.file)), 'the file is under .locai/tai/scans/');
    assert.ok(!('picture' in ctx.body) && !JSON.stringify(ctx.body).includes(ex), 'no path in the answer');
    let seen = L.seen();
    assert.equal(seen.length, 1);
    const a = seen[0]!;
    assert.deepEqual([dirname(resolve(a.job.picture)), a.job.mask ? dirname(resolve(a.job.mask)) : null], [ex, ex], 'both inputs lay in the exchange directory');
    assert.deepEqual([a.pictureExisted, a.maskExisted], [true, true], 'and existed while the runner ran');
    assert.ok(a.pictureBytes > 0);
    assert.equal(a.job.out, join(L.scansDir, ctx.body.file));
    assert.deepEqual(await L.inputsLeft(), [], 'after the answer both input files are gone');

    // the cut-out way: no mask
    const cut = await L.call('/tai/native/shape/scan', { object: obj.id, way: 'cutout', consentRef: await grant() });
    assert.deepEqual([cut.status, cut.body.ok, cut.body.way], [200, true, 'cutout']);
    assert.notEqual(cut.body.file, ctx.body.file);
    seen = L.seen();
    assert.equal(seen.length, 2);
    assert.deepEqual([seen[1]!.job.mask, seen[1]!.maskExisted, seen[1]!.pictureExisted], [null, null, true], 'the cut-out way sends no mask');
    assert.deepEqual(await L.inputsLeft(), []);
    assert.equal(readdirSync(L.scansDir).filter(n => n.endsWith('.ply')).length, 2);

    // nothing running: nothing to cancel
    assert.deepEqual((await L.call('/tai/native/shape/cancel', {})).body, { cancelled: false });
  } finally { await run.stop(); await L.close(); }
});

await provesAsync({ ...C, id: 'v6881.shape.scan_needs_a_grant_and_an_object_with_a_picture', sourceRef: 'POST /tai/native/shape/scan: consent.authorize(objectLift, scanInputs); scanInputs found:false → no-picture, no files left' }, async () => {
  const L = await launcher();
  const run = track();
  try {
    await until(() => run.objects.some(o => o.picture), 'an object with a picture');
    const obj = run.objects.find(o => o.picture)!;
    const none = await L.call('/tai/native/shape/scan', { object: obj.id, way: 'context' });
    assert.equal(none.status, 403, JSON.stringify(none.body)); assert.equal(none.body.ok, false);
    assert.equal(L.seen().length, 0, 'no grant, no scan');
    assert.deepEqual(await L.inputsLeft(), [], 'and the picture was never handed over');
    const unknown = await L.call('/tai/native/shape/scan', { object: 987654, way: 'context', consentRef: await grant() });
    assert.deepEqual([unknown.status, unknown.body.ok, unknown.body.code], [200, false, 'no-picture']);
    assert.equal(typeof unknown.body.message, 'string');
    assert.equal(L.seen().length, 0, 'the runner never started'); assert.deepEqual(await L.inputsLeft(), []);
    const bad = await L.call('/tai/native/shape/scan', { object: 'x', consentRef: await grant() });
    assert.deepEqual([bad.status, bad.body.code], [400, 'invalid']);
  } finally { await run.stop(); await L.close(); }
});

finishEvidenceSuite('v6.8.8.1 LocAI Shape — the launcher routes, fixture Senses and a fake runner');
