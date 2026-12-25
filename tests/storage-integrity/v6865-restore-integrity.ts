// v6.8.6.5 Gate 2 — restore integrity before any migration (Astra B01–B04). Tiny synthetic backups built with LocAI's own
// zip writer, an isolated fake IndexedDB and a recording writer. $0, no network, no owner archive.
//   B01 duplicate/clash decided before the first write, by content identity
//   B02 counts rise only after a committed write; a failed write is named
//   B03 unreadable zip entries are named, never silently dropped; a short directory is a partial read
//   B04 completeness across the set: missing parts named, part-1-only buckets not "missing" from later parts
import '../support/setup';
import { strict as assert } from 'node:assert';
import { createZip } from '../../src/utils/zip';
import { inspectArchivePart, planExport, readZipDetailed, restoreArchiveFiles, type RestoreWriter } from '../../src/utils/archiveExport';
import { idbGet, idbPut } from '../../src/utils/idb';
import { GALLERY_FILING_KEY, HISTORY_KEY, removeGalleryItems } from '../../src/utils/galleryRecords';
import { provesAsync, finishEvidenceSuite } from '../support/evidence';

const enc = new TextEncoder();
const j = (x: unknown) => enc.encode(JSON.stringify(x));
type PartSpec = { setId?: string; mode?: string; part?: number; parts?: number; value?: string; records?: Array<{ id: string; prompt: string }>; state?: boolean };
function backup(p: PartSpec): Blob {
  const part = p.part ?? 1, parts = p.parts ?? 1;
  const files = [
    { name: 'manifest.json', data: j({ format: 'locai-archive', formatVersion: 1, mode: p.mode ?? 'full', ...(p.setId ? { setId: p.setId } : {}), part, parts }) },
    { name: 'records.json', data: j(p.records ?? []) },
  ];
  if ((p.state ?? part === 1)) {
    files.push({ name: 'appstate.json', data: j([{ key: 'v6865-test:shared', value: p.value ?? 'one' }]) });
    files.push({ name: 'settings.json', data: j([]) });
    files.push({ name: 'collections.json', data: j([]) });
    files.push({ name: 'chatprojects.json', data: j([]) });
  }
  return createZip(files);
}
/** A writer that records every key it was asked to write, and can refuse one key (a failed IndexedDB write). */
function recorder(failKey?: string) {
  const writes: string[] = [], local: string[] = [];
  const store = new Map<string, unknown>();
  const writer: RestoreWriter = {
    put: async (key, value) => { writes.push(key); if (key === failKey) throw new Error('QuotaExceededError (fixture)'); store.set(key, value); },
    setLocal: (key) => { local.push(key); },
  };
  return { writer, writes, local, store };
}
/** Patch the compression method of one central-directory entry (8 = deflate over stored bytes: corrupt; 12: unsupported). */
async function patchMethod(blob: Blob, name: string, method: number): Promise<Blob> {
  const b = new Uint8Array(await blob.arrayBuffer()), dv = new DataView(b.buffer), dec = new TextDecoder();
  for (let i = 0; i < b.length - 46; i++) {
    if (dv.getUint32(i, true) !== 0x02014b50) continue;
    const n = dv.getUint16(i + 28, true);
    if (dec.decode(b.subarray(i + 46, i + 46 + n)) === name) { dv.setUint16(i + 10, method, true); return new Blob([b]); }
  }
  throw new Error(`no entry ${name}`);
}

await provesAsync({ claim: 'v6865.restore_integrity', id: 'v6865.g2.b01_identical_copy_writes_nothing_and_a_different_backup_is_refused', evidence: 'production-behavior', sourceRef: 'archiveExport.restoreArchiveFiles → inspectArchivePart (read only) → admitPart → restoreInspectedPart' }, async () => {
  const a = backup({ setId: 'set-A', value: 'from A' }), b = backup({ setId: 'set-B', value: 'from B' });
  const r = recorder();
  const s = await restoreArchiveFiles([{ name: 'a.zip', blob: a }, { name: 'b.zip', blob: b }, { name: 'c-copy-of-a.zip', blob: a }], [], { writer: r.writer });
  assert.equal(r.store.get('v6865-test:shared'), 'from A', 'the second backup wrote nothing');
  assert.equal(r.writes.filter(k => k === 'v6865-test:shared').length, 1, 'exactly one write of the shared key');
  assert.equal(s.refused.length, 1); assert.match(s.refused[0], /b\.zip is part full 1\/1 of a different backup/);
  assert.equal(s.skipped.length, 1); assert.match(s.skipped[0], /c-copy-of-a\.zip is the same file as a\.zip/);
  assert.equal(s.appStateKeys, 1);
  // Legacy exports (no set id) with the same part tag but different bytes: refused too, never applied.
  const r2 = recorder();
  const s2 = await restoreArchiveFiles([{ name: 'old1.zip', blob: backup({ value: 'old one' }) }, { name: 'old2.zip', blob: backup({ value: 'old two' }) }], [], { writer: r2.writer });
  assert.equal(r2.store.get('v6865-test:shared'), 'old one'); assert.equal(s2.refused.length, 1);
  // Across selections in one session, the completed list carries over.
  const r3 = recorder();
  const s3 = await restoreArchiveFiles([{ name: 'again.zip', blob: a }], s.completed, { writer: r3.writer });
  assert.equal(r3.writes.length, 0, 'zero writes for a part already restored'); assert.equal(s3.skipped.length, 1);
});

await provesAsync({ claim: 'v6865.restore_integrity', id: 'v6865.g2.b02_counts_only_committed_writes_and_failed_part_stays_retryable', evidence: 'production-behavior', sourceRef: 'restoreInspectedPart with a failure-reporting writer (strictRestoreWriter = idbPutStrict)' }, async () => {
  const blob = backup({ setId: 'set-C', records: [{ id: 'r1', prompt: 'red bicycle' }, { id: 'r2', prompt: 'blue ocean' }] });
  const r = recorder('meta:r2');
  const s = await restoreArchiveFiles([{ name: 'c.zip', blob }], [], { writer: r.writer });
  assert.equal(s.entries, 1, 'the failed record is not counted');
  assert.ok(s.failed.some(f => /records/.test(f) && /QuotaExceededError/.test(f)), s.failed.join('|'));
  assert.equal(s.completed.length, 0, 'an attempted part with a failure is not "completed"');
  const again = await restoreArchiveFiles([{ name: 'c.zip', blob }], s.completed, { writer: recorder().writer });
  assert.equal(again.skipped.length, 0, 'retry is allowed'); assert.equal(again.entries, 2);
  // The production writer really writes to IndexedDB and is strict.
  const real = await restoreArchiveFiles([{ name: 'real.zip', blob: backup({ setId: 'set-real', records: [{ id: 'real1', prompt: 'x' }] }) }]);
  assert.equal(real.entries, 1); assert.ok(await idbGet('meta:real1'));
});

await provesAsync({ claim: 'v6865.restore_integrity', id: 'v6865.g2.b03_unreadable_entries_are_named', evidence: 'production-behavior', sourceRef: 'archiveExport.readZipDetailed → inspectArchivePart.entryFailures → failed' }, async () => {
  const base = createZip([{ name: 'manifest.json', data: j({ format: 'locai-archive', mode: 'full', setId: 'set-D', part: 1, parts: 1 }) }, { name: 'records.json', data: j([]) }, { name: 'appstate.json', data: j([{ key: 'v6865-test:d', value: 'x' }]) }, { name: 'media/full/abc.png', data: new Uint8Array([1, 2, 3, 4]) }, { name: 'settings.json', data: j([]) }, { name: 'collections.json', data: j([]) }, { name: 'chatprojects.json', data: j([]) }]);
  const corrupt = await patchMethod(base, 'media/full/abc.png', 8);
  const read = await readZipDetailed(corrupt);
  assert.deepEqual(read.failures, [{ name: 'media/full/abc.png', reason: 'corrupt' }]);
  const s = await restoreArchiveFiles([{ name: 'd.zip', blob: corrupt }], [], { writer: recorder().writer });
  assert.ok(s.failed.some(f => f.includes('media/full/abc.png') && /damaged/.test(f)), s.failed.join('|'));
  assert.equal(s.media, 0); assert.equal(s.appStateKeys, 1, 'the good entries still restore');
  // A damaged state bucket is "could not restore", never "not in this backup".
  const badState = await patchMethod(base, 'appstate.json', 12);
  const s2 = await restoreArchiveFiles([{ name: 'e.zip', blob: badState }], [], { writer: recorder().writer });
  assert.ok(s2.failed.some(f => f.includes('appstate.json') && /compression/.test(f)));
  assert.deepEqual(s2.absent, [], 'unreadable is not absent');
  // A directory that ends early is a partial read.
  const bytes = new Uint8Array(await base.arrayBuffer()), dv = new DataView(bytes.buffer);
  let last = -1; for (let i = 0; i < bytes.length - 4; i++) if (dv.getUint32(i, true) === 0x02014b50) last = i;
  dv.setUint32(last, 0, true);
  const short = await inspectArchivePart(new Blob([bytes]));
  assert.equal(short.partialRead, true);
});

await provesAsync({ claim: 'v6865.restore_integrity', id: 'v6865.g2.b04_completeness_across_the_set', evidence: 'production-behavior', sourceRef: 'restoreArchiveFiles: expected vs restored parts; absent judged from part 1 only' }, async () => {
  const p1 = backup({ setId: 'set-E', part: 1, parts: 2 }), p2 = backup({ setId: 'set-E', part: 2, parts: 2 });
  const both = await restoreArchiveFiles([{ name: 'e-part1.zip', blob: p1 }, { name: 'e-part2.zip', blob: p2 }], [], { writer: recorder().writer });
  assert.deepEqual(both.absent, [], 'no false "not in this backup" for buckets that live in part 1');
  assert.deepEqual(both.missingParts, []); assert.equal(both.part1Missing, false);
  const only1 = await restoreArchiveFiles([{ name: 'e-part1.zip', blob: p1 }], [], { writer: recorder().writer });
  assert.deepEqual(only1.missingParts, ['part 2 of 2 (full)']);
  const only2 = await restoreArchiveFiles([{ name: 'e-part2.zip', blob: p2 }], [], { writer: recorder().writer });
  assert.deepEqual(only2.missingParts, ['part 1 of 2 (full)']); assert.equal(only2.part1Missing, true);
  assert.deepEqual(only2.absent, [], 'a missing part 1 is not blamed on an older build');
  // An older single-part export really lacking a bucket is still reported.
  const old = createZip([{ name: 'manifest.json', data: j({ format: 'locai-archive', mode: 'full', part: 1, parts: 1 }) }, { name: 'records.json', data: j([]) }]);
  const s = await restoreArchiveFiles([{ name: 'old.zip', blob: old }], [], { writer: recorder().writer });
  assert.equal(s.absent.length, 4);
});

/* v6.8.8.13 Gate C1: a delete stays deleted, except when the owner restores a backup that holds the item. */
await provesAsync({ claim: 'v6865.restore_integrity', id: 'v6865.g2.a_restore_brings_a_deleted_item_back_and_reopens_the_old_list', evidence: 'production-behavior', sourceRef: 'restoreInspectedPart settings and records; planExport appState' }, async () => {
  const rec = { id: 'undo1', prompt: 'deleted then restored' };
  await idbPut(`meta:${rec.id}`, JSON.stringify(rec));
  await removeGalleryItems([rec.id]);
  assert.ok(!await idbGet(`meta:${rec.id}`));
  await idbPut(GALLERY_FILING_KEY, JSON.stringify({ legacyFiled: true, removed: [rec.id] }));
  const list = JSON.stringify([rec]);
  const zip = createZip([
    { name: 'manifest.json', data: j({ format: 'locai-archive', formatVersion: 1, mode: 'full', setId: 'set-undo', part: 1, parts: 1 }) },
    { name: 'records.json', data: j([rec]) }, { name: 'appstate.json', data: j([]) }, { name: 'settings.json', data: j([{ key: HISTORY_KEY, value: list }]) },
    { name: 'collections.json', data: j([]) }, { name: 'chatprojects.json', data: j([]) },
  ]);
  const s = await restoreArchiveFiles([{ name: 'undo.zip', blob: zip }]);
  assert.deepEqual(s.failed, []);
  assert.ok(await idbGet(`meta:${rec.id}`), 'the backup holds it, so it is back');
  assert.equal(localStorage.getItem(HISTORY_KEY), list);
  assert.deepEqual(JSON.parse(await idbGet(GALLERY_FILING_KEY) as string), { legacyFiled: false, removed: [rec.id] }, 'the restored list is filed at the next start, without what was deleted here');
  const plan = await planExport();
  assert.ok(!plan.appState.some(r => r.key === GALLERY_FILING_KEY), 'what one browser deleted never travels in a backup');
});

finishEvidenceSuite('v6.8.6.5 Gate 2 — restore integrity B01–B04 (synthetic backups)');
