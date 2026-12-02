// v6.8.8.4 Gate A6 (item 10, adm-zip 0.6.1): the ZIP intake refuses an archive whose entry cannot be read, and leaves nothing behind.
// getData() now throws on an entry whose data runs past its size or the archive (MAX_OUTPUT_EXCEEDED, INVALID_LOC) or fails its
// check; before, extractZip let that throw out half-written. Hand-crafted archives (no real source, no network).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import AdmZip from 'adm-zip';
import { existsSync, mkdtempSync, readFileSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { extractZip, inspectZip } from './intake.mjs';

const tmp = () => mkdtempSync(join(tmpdir(), 'intake-'));
function archive() {
  const z = new AdmZip();
  z.addFile('pkg/ok.txt', Buffer.from('fine'));
  z.addFile('pkg/bad.txt', Buffer.from('abcdefghij'.repeat(500)));   // deflated: corrupted below
  return z.toBuffer();
}
/** The same archive with six bytes of bad.txt's compressed data flipped (its local header and directory entry are intact). */
function corrupted() {
  const buf = archive();
  const at = buf.indexOf(Buffer.from('pkg/bad.txt')) + 'pkg/bad.txt'.length;
  const out = Buffer.from(buf);
  for (let i = 0; i < 6; i++) out[at + 4 + i] ^= 0xff;
  return out;
}

test('a well-formed archive still extracts (the top-level folder is stripped)', () => {
  const dir = tmp(), dest = join(dir, 'out');
  try {
    const r = extractZip(archive(), dest);
    assert.equal(r.ok, true); assert.equal(r.written, 2); assert.equal(r.stripped, 'pkg/');
    assert.equal(readFileSync(join(dest, 'ok.txt'), 'utf8'), 'fine'); assert.equal(readFileSync(join(dest, 'bad.txt'), 'utf8').length, 5000);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test('an archive whose entry cannot be read is refused, named, and the destination is removed (before: getData threw out of extractZip)', () => {
  const dir = tmp(), dest = join(dir, 'out');
  try {
    assert.equal(inspectZip(corrupted()).ok, true, 'the directory is fine: only the data is bad, so inspection cannot catch it');
    let r;
    assert.doesNotThrow(() => { r = extractZip(corrupted(), dest); });
    assert.equal(r.ok, false);
    assert.match(r.error, /^Refused: "bad\.txt" could not be read from the archive safely\.$/);
    assert.equal(existsSync(dest), false, 'ok.txt, written before the bad entry, is gone with the destination');
    assert.deepEqual(readdirSync(dir), [], 'nothing left behind');
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test('the refusal replaces a destination that was already there', () => {
  const dir = tmp(), dest = join(dir, 'out');
  try {
    assert.equal(extractZip(archive(), dest).ok, true); assert.equal(existsSync(join(dest, 'ok.txt')), true);
    assert.equal(extractZip(corrupted(), dest).ok, false);
    assert.equal(existsSync(dest), false);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});
