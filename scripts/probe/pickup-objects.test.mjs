// v6.8.7.3 Gate 6 — the pickup-objects probe against a stand-in launcher made of the PRODUCTION object store and its
// PRODUCTION route handler, in a temp folder. The owner's kept object is never touched. No Mac, no network.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { mkdtempSync, readdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createObjectStore } from '../tai-store/objects.mjs';
import { run as pickupObjects, FIXTURE_PNG, isProbeObject } from './probes/pickup-objects.mjs';
import { sanitizeResult } from './receipt.mjs';
import { loadProbeList, KIT_ROOT } from './kit.mjs';

const H = { host: '127.0.0.1:8890', 'x-locai-client': 'locai-app' };
function standIn({ breakDelete = false } = {}) {
  const dir = mkdtempSync(join(tmpdir(), 'locai-probe-objects-')), store = createObjectStore({ dir });
  const calls = [];
  const fetchImpl = async (url, init = {}) => {
    const u = new URL(String(url)), method = init.method ?? 'GET';
    calls.push(u.pathname);
    if (breakDelete && u.pathname === '/tai/objects/delete') return new Response(JSON.stringify({ removed: false, filesLeft: 0 }), { status: 200 });
    const req = Object.assign(new EventEmitter(), { method, headers: H });
    let out;
    const done = store.handle(u, req, (code, b) => { out = { code, b }; });
    if (method === 'POST') { req.emit('data', Buffer.from(init.body)); req.emit('end'); }
    await done;
    return new Response(JSON.stringify(out.b), { status: out.code });
  };
  return { dir, store, calls, fetchImpl };
}
const ownersObject = (s) => s.store.keep({ name: 'Brass capo', notes: 'The owner’s own; the probe must never touch it.', front: FIXTURE_PNG }).object;

test('pickup-objects: kept, non-PNG refused, listed, recalled by name, same bytes, deleted with its files; the owner’s object untouched', async () => {
  const s = standIn(), owner = ownersObject(s);
  const r = await pickupObjects({ platform: 'darwin', fetchImpl: s.fetchImpl, nonce: 'abc123' });
  assert.equal(r.status, 'pass', JSON.stringify(r)); assert.equal(r.code, 'OBJECT_KEPT_RECALLED_DELETED');
  for (const k of ['kept', 'nonPngRefused', 'listed', 'recalled', 'sameBytes', 'deleted', 'filesGone', 'filesCheckedOnDisk', 'ownerCountUnchanged']) assert.equal(r.metrics[k], true, k);
  assert.equal(r.metrics.leftBehind, 0);
  assert.deepEqual(s.store.list().map(o => o.id), [owner.id], 'only the owner’s object is left');
  assert.equal(s.store.get(owner.id).object.notes, owner.notes);
  assert.deepEqual(readdirSync(s.dir), [owner.id], 'no probe files on disk');
  const clean = sanitizeResult('pickup-objects', r, { allowDetail: true });
  assert.deepEqual(Object.keys(clean.metrics).sort(), Object.keys(r.metrics).sort(), 'every metric survives sanitizing');
  assert.ok(!/capo|probe fixture|iVBOR/i.test(JSON.stringify(clean)), 'no name, note or picture in the receipt');
});

test('pickup-objects: a leftover from an earlier run goes first; a broken delete names itself; no launcher is NOT RUN', async () => {
  const s = standIn();
  s.store.keep({ name: 'locai-probe-object-old brass capo', front: FIXTURE_PNG });
  const r = await pickupObjects({ fetchImpl: s.fetchImpl, nonce: 'n2' });
  assert.equal(r.status, 'pass'); assert.equal(r.metrics.leftoverAtStart, 1); assert.equal(s.store.list().filter(isProbeObject).length, 0);

  const b = standIn({ breakDelete: true });
  const f = await pickupObjects({ fetchImpl: b.fetchImpl, nonce: 'n3' });
  assert.equal(f.status, 'fail'); assert.equal(f.code, 'NOT_DELETED'); assert.equal(f.metrics.leftBehind, 1, 'what it could not delete is counted, not hidden');

  const down = await pickupObjects({ fetchImpl: async () => { throw Object.assign(new Error('x'), { cause: { code: 'ECONNREFUSED' } }); } });
  assert.deepEqual(down, { status: 'not-run', code: 'LOCAI_NOT_RUNNING' });
  const missing = await pickupObjects({ fetchImpl: async () => new Response('{}', { status: 404 }) });
  assert.equal(missing.code, 'OBJECTS_ROUTE_MISSING');
});

test('pickup-objects is a pickup-b step after the Desk Lab steps, and not in pickup-a', () => {
  const { list } = loadProbeList(KIT_ROOT), b = list.stages['pickup-b'];
  assert.ok(b.indexOf('pickup-objects') > b.indexOf('pickup-desk-performance'));
  assert.ok(!(list.stages['pickup-a'] ?? []).includes('pickup-objects'));
  assert.equal(list.probes['pickup-objects'].module, 'scripts/probe/probes/pickup-objects.mjs');
});
