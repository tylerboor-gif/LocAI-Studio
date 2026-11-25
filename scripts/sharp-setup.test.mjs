// v6.8.8.1 Gate A — SHARP's model setup against a tiny fake model and a fake fetch (no network).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { setupSharp, packageMismatch, sharpFileUrl } from './sharp-setup.mjs';
import { sharpModelState, sharpModelDirFor, sharpPackageFor, sharpRecordFor } from './tai-native/sharp-model.mjs';

const BUFS = { 'Manifest.json': Buffer.from('{"manifest":true}'), 'Data/w.bin': Buffer.from('weights-weights-weights') };
const sha = (b) => createHash('sha256').update(b).digest('hex');
const MODEL = Object.freeze({
  repo: 'test/model', revision: 'a1b2c3d4e5'.repeat(4), package: 'sharp.mlpackage', licence: 'test licence line',
  files: Object.entries(BUFS).map(([path, b]) => ({ path, bytes: b.length, sha256: sha(b) })),
});
const urlFor = Object.fromEntries(Object.keys(BUFS).map((p) => [sharpFileUrl(MODEL, p), p]));

function rig(t, { bufs = BUFS, status = 200 } = {}) {
  const dir = mkdtempSync(join(tmpdir(), 'sharp-setup-test-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const root = join(dir, 'root'), home = join(dir, 'home'), lines = [], asked = [];
  mkdirSync(root); mkdirSync(home);
  const fetchImpl = async (url) => {
    asked.push(url);
    if (status !== 200) return new Response('no', { status });
    return new Response(bufs[urlFor[url]]);
  };
  const go = () => setupSharp({ selfRoot: root, home, fetchImpl, log: (l) => lines.push(l), model: MODEL });
  return { root, home, lines, asked, go };
}
const place = (pkg, bufs) => { for (const [p, b] of Object.entries(bufs)) { mkdirSync(dirname(join(pkg, p)), { recursive: true }); writeFileSync(join(pkg, p), b); } };
const staging = (root) => readdirSync(sharpModelDirFor(root)).filter((n) => n.startsWith('.staging-'));

test('sharpFileUrl names the pinned revision and file', () => {
  assert.equal(sharpFileUrl(MODEL, 'Data/w.bin'), `https://huggingface.co/test/model/resolve/${MODEL.revision}/sharp.mlpackage/Data/w.bin`);
});

test('download installs every file, records the revision and prints the licence', async (t) => {
  const h = rig(t);
  const r = await h.go();
  assert.deepEqual([r.ok, r.source], [true, 'downloaded']);
  for (const [p, b] of Object.entries(BUFS)) assert.deepEqual(readFileSync(join(sharpPackageFor(h.root, MODEL), p)), b);
  assert.equal(JSON.parse(readFileSync(sharpRecordFor(h.root), 'utf8')).revision, MODEL.revision);
  assert.equal(sharpModelState(h.root, MODEL).installed, true);
  assert.deepEqual(h.asked, MODEL.files.map((f) => sharpFileUrl(MODEL, f.path)));
  assert.deepEqual(staging(h.root), []);
  assert.ok(h.lines.includes(MODEL.licence));
});

test('a wrong byte in a download installs nothing', async (t) => {
  const bad = { ...BUFS, 'Data/w.bin': Buffer.from('weights-weights-weighTs') };
  const h = rig(t, { bufs: bad });
  const r = await h.go();
  assert.deepEqual([r.ok, r.code], [false, 'hash-mismatch']);
  assert.equal(existsSync(sharpPackageFor(h.root, MODEL)), false);
  assert.deepEqual(staging(h.root), []);
  assert.equal(sharpModelState(h.root, MODEL).installed, false);
});

test('a matching ~/sharp-test copy is used without downloading', async (t) => {
  const h = rig(t);
  place(join(h.home, 'sharp-test', 'sharp.mlpackage'), BUFS);
  const r = await h.go();
  assert.deepEqual([r.ok, r.source], [true, 'copied']);
  assert.equal(h.asked.length, 0);
  assert.equal(sharpModelState(h.root, MODEL).installed, true);
});

test('a non-matching ~/sharp-test copy is not used; it downloads', async (t) => {
  const h = rig(t);
  place(join(h.home, 'sharp-test', 'sharp.mlpackage'), { ...BUFS, 'Data/w.bin': Buffer.from('something else entirely') });
  const r = await h.go();
  assert.deepEqual([r.ok, r.source], [true, 'downloaded']);
  assert.equal(h.asked.length, 2);
});

test('running twice: the second finds it installed and fetches nothing', async (t) => {
  const h = rig(t);
  await h.go();
  const before = h.asked.length;
  const r = await h.go();
  assert.equal(r.source, 'already-installed');
  assert.equal(h.asked.length, before);
});

test('a 404 is download-failed and installs nothing', async (t) => {
  const h = rig(t, { status: 404 });
  const r = await h.go();
  assert.deepEqual([r.ok, r.code], [false, 'download-failed']);
  assert.equal(sharpModelState(h.root, MODEL).installed, false);
  assert.deepEqual(staging(h.root), []);
});

test('packageMismatch names the first missing or changed file', async (t) => {
  const h = rig(t);
  const pkg = join(h.root, 'pkg');
  assert.deepEqual(await packageMismatch(pkg, MODEL), { path: 'Manifest.json', why: 'missing' });
  place(pkg, BUFS);
  assert.equal(await packageMismatch(pkg, MODEL), null);
  writeFileSync(join(pkg, 'Data/w.bin'), 'changed');
  assert.deepEqual(await packageMismatch(pkg, MODEL), { path: 'Data/w.bin', why: 'sha256' });
});

test('sharpModelState says why it is not installed', async (t) => {
  const h = rig(t);
  assert.equal(sharpModelState(h.root, MODEL).reason, 'not-installed');
  await h.go();
  assert.equal(sharpModelState(h.root, MODEL).installed, true);
  writeFileSync(join(sharpPackageFor(h.root, MODEL), 'Data/w.bin'), 'short');
  assert.equal(sharpModelState(h.root, MODEL).reason, 'files-changed');
  writeFileSync(join(sharpPackageFor(h.root, MODEL), 'Data/w.bin'), BUFS['Data/w.bin']);
  assert.equal(sharpModelState(h.root, MODEL).installed, true);
  assert.equal(sharpModelState(h.root, { ...MODEL, revision: 'f'.repeat(40) }).reason, 'other-revision');
});
