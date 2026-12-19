// v6.8.8.9 s8 (0.6): the launcher's build freshness check is cheap. sourceHash is kept by each source file's size and modified time
// (a stat) and hashes again when either changes; currentPlatformStamp reads the three commands once per process and again only when
// asked fresh. A copy of the real tree in a temp folder; made-up edits; no network, no model.
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, statSync, utimesSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { APPS, currentPlatformStamp, nativeDirFor, sourceHash } from './build.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const tmps = [];
after(() => { for (const d of tmps) rmSync(d, { recursive: true, force: true }); });
function fakeRoot() {
  const root = mkdtempSync(join(tmpdir(), 'locai-native-memo-')); tmps.push(root);
  mkdirSync(join(root, 'scripts'), { recursive: true });
  cpSync(join(ROOT, 'scripts', 'tai-native'), join(root, 'scripts', 'tai-native'), { recursive: true });
  return root;
}
const FIRST = (root, app) => join(nativeDirFor(root), APPS[app].sources(nativeDirFor(root)).find(f => f.startsWith('Voice/') || f.startsWith('Senses/')));

test('sourceHash: the same tree gives the same hash twice', () => {
  const root = fakeRoot();
  const a = sourceHash(root, 'voice'), b = sourceHash(root, 'voice');
  assert.match(a, /^[0-9a-f]{64}$/); assert.equal(a, b);
});

test('sourceHash: a change of size gives a new hash, and only for the app that holds the file', () => {
  const root = fakeRoot(), f = FIRST(root, 'voice');
  const voice = sourceHash(root, 'voice'), senses = sourceHash(root, 'senses');
  writeFileSync(f, readFileSync(f, 'utf8') + '\n// made-up edit\n');
  assert.notEqual(sourceHash(root, 'voice'), voice);
  assert.equal(sourceHash(root, 'senses'), senses);
});

test('sourceHash: the same size with a later modified time hashes again; the same size and time is the kept value (a stat, not a read)', () => {
  const root = fakeRoot(), f = FIRST(root, 'voice');
  const body = readFileSync(f, 'utf8'), t0 = new Date(1_700_000_000_000);   // a whole-second time, so it can be set back exactly
  utimesSync(f, t0, t0);
  const before = sourceHash(root, 'voice');
  const swapped = body.slice(0, -1) + (body.endsWith('x') ? 'y' : 'x');   // one character changed: same size
  writeFileSync(f, swapped); utimesSync(f, t0, t0);
  assert.equal(statSync(f).size, Buffer.byteLength(body));
  assert.equal(sourceHash(root, 'voice'), before, 'size and time as before: the kept hash, no read');
  const later = new Date(t0.getTime() + 5000); utimesSync(f, later, later);
  assert.notEqual(sourceHash(root, 'voice'), before, 'the time changed: hashed again');
  writeFileSync(f, body); utimesSync(f, new Date(later.getTime() + 5000), new Date(later.getTime() + 5000));
  assert.equal(sourceHash(root, 'voice'), before, 'the original content gives the original hash');
});

test('currentPlatformStamp: null off macOS', () => {
  assert.equal(currentPlatformStamp('linux'), null);
  assert.equal(currentPlatformStamp('win32', true), null);
});

test('currentPlatformStamp: read once per process, again only when asked fresh', () => {
  // On Linux the three commands fail to "Unknown"; the memo is what is proved.
  const a = currentPlatformStamp('darwin'), b = currentPlatformStamp('darwin');
  assert.ok(a && typeof a.macOSBuild === 'string' && typeof a.sdkVersion === 'string' && typeof a.swiftVersion === 'string');
  assert.equal(b, a, 'the second read is the very same object');
  const c = currentPlatformStamp('darwin', true);
  assert.notEqual(c, a, 'fresh reads again');
  assert.deepEqual(c, a);
  assert.equal(currentPlatformStamp('darwin'), c, 'and the fresh read is the kept one');
});
