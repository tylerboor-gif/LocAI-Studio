// v6.8.7.3 D8 — the objects Ty keeps live on the Mac under .locai/tai/objects/. The production store in a temp folder,
// reached through its production route handler (loopback and client-header guard included) by the production page
// client. Keep, list, get, rename, find by name or notes, delete (files removed), clear all (every file removed); non-PNG
// bytes, oversized pictures and path-like ids are refused.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { EventEmitter } from 'node:events';
import { mkdtempSync, readdirSync, existsSync, readFileSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createObjectStore, bestMatch, MAX_IMAGE_BYTES } from '../../scripts/tai-store/objects.mjs';
import { keepObject, listKeptObjects, getKeptObject, updateKeptObject, findKeptObject, deleteKeptObject, clearKeptObjects, setKeptObjectsFetch, KeptObjectsError } from '../../src/utils/tai/objects/keptObjects';
import { provesAsync, proves, finishEvidenceSuite } from '../support/evidence';

const C = { claim: undefined as never, evidence: 'production-behavior' as const };
/** A real PNG header (8-byte signature + IHDR) of the given size, padded to `bytes`. */
function png(width = 4, height = 3, bytes = 64): Buffer {
  const b = Buffer.alloc(Math.max(bytes, 33));
  Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]).copy(b, 0);
  b.writeUInt32BE(13, 8); b.write('IHDR', 12, 'latin1'); b.writeUInt32BE(width, 16); b.writeUInt32BE(height, 20);
  return b;
}
const blob = (b: Buffer) => new Blob([new Uint8Array(b)], { type: 'image/png' });
type Store = ReturnType<typeof createObjectStore>;
/** The page's /launcher/tai/objects/* → the store's own HTTP handler, with the headers the browser would send. */
function launcher(store: Store, headers: Record<string, string> = { host: '127.0.0.1:8890', 'x-locai-client': 'locai-app' }) {
  return (async (url: string, init?: { method?: string; body?: string; headers?: Record<string, string> }) => {
    const u = new URL(String(url).replace('/launcher/', 'http://127.0.0.1:8890/')), method = init?.method ?? 'GET';
    const req = Object.assign(new EventEmitter(), { method, headers });
    let out: { code: number; b: unknown } | undefined;
    const done = store.handle(u, req, (code: number, b: unknown) => { out = { code, b }; });
    if (method === 'POST') { req.emit('data', Buffer.from(init?.body ?? '')); req.emit('end'); }
    await done;
    return new Response(JSON.stringify(out!.b), { status: out!.code });
  }) as unknown as typeof fetch;
}
const rig = () => { let t = Date.parse('2026-11-13T12:00:00Z'); const dir = mkdtempSync(join(tmpdir(), 'locai-objects-')); const store = createObjectStore({ dir, now: () => (t += 1000) }); setKeptObjectsFetch(launcher(store)); return { dir, store }; };

await provesAsync({ ...C, id: 'v6873.d8.keep_list_get_rename_on_the_mac', sourceRef: 'keptObjects.ts → /tai/objects/* → objects.mjs keep/list/get/update' }, async () => {
  const { dir, store } = rig();
  const front = png(120, 80, 2000), back = png(120, 80, 1500);
  const capo = await keepObject({ name: '  Brass   capo ', notes: 'Kyser, quick-change, from the gig bag.', front: blob(front), back: blob(back) });
  assert.match(capo.id, /^obj-[a-f0-9]{16}$/); assert.equal(capo.name, 'Brass capo'); assert.deepEqual(capo.front, { bytes: 2000, width: 120, height: 80 }); assert.equal(capo.back?.bytes, 1500);
  assert.deepEqual(readdirSync(join(dir, capo.id)).sort(), ['back.png', 'front.png', 'meta.json'], 'cut-out, other side and metadata, together in one folder');
  assert.equal(statSync(join(dir, capo.id, 'front.png')).mode & 0o777, 0o600); assert.equal(statSync(dir).mode & 0o777, 0o700);
  const pick = await keepObject({ name: 'Tortoise pick', notes: 'Medium gauge.', front: blob(png()) });
  assert.equal(pick.back, null); assert.ok(!existsSync(join(dir, pick.id, 'back.png')));
  assert.deepEqual((await listKeptObjects()).map(o => o.name), ['Tortoise pick', 'Brass capo'], 'newest first, metadata only');
  assert.ok(!JSON.stringify(await listKeptObjects()).includes(front.toString('base64').slice(0, 40)), 'the list carries no pictures');
  const got = (await getKeptObject(capo.id))!;
  assert.equal(got.front.type, 'image/png'); assert.deepEqual(Buffer.from(await got.front.arrayBuffer()), front, 'the cut-out comes back byte for byte');
  assert.deepEqual(Buffer.from(await got.back!.arrayBuffer()), back);
  assert.equal(await getKeptObject('obj-0000000000000000'), null, 'an object that is not there is null, not an error');
  const renamed = await updateKeptObject(capo.id, { name: 'Gold capo', notes: 'Kyser, gold finish.' });
  assert.equal(renamed.name, 'Gold capo'); assert.ok(renamed.updatedAt > renamed.keptAt); assert.equal(store.list().find((o: { id: string }) => o.id === capo.id).notes, 'Kyser, gold finish.');
  assert.ok(!readdirSync(dir).some(e => e.startsWith('.tmp')), 'no half-written folder is left');
  await assert.rejects(updateKeptObject('obj-0000000000000000', { name: 'x' }), (e: KeptObjectsError) => e.code === 'not-found' && e.status === 404);
  await assert.rejects(updateKeptObject(capo.id, { name: '   ' }), (e: KeptObjectsError) => e.code === 'no-name');
});

await provesAsync({ ...C, id: 'v6873.d8.find_by_name_or_notes', sourceRef: 'objects.mjs bestMatch over /tai/objects/find' }, async () => {
  rig();
  await keepObject({ name: 'Brass capo', notes: 'Kyser quick-change.', front: blob(png()) });
  await keepObject({ name: 'Tortoise pick', notes: 'Medium gauge, from the blue tin.', front: blob(png()) });
  const slide = await keepObject({ name: 'Glass slide', notes: 'For open D tuning.', front: blob(png()) });
  assert.equal((await findKeptObject('my capo'))?.object.name, 'Brass capo', '"my" is ignored');
  assert.equal((await findKeptObject('the CAPO'))?.object.name, 'Brass capo', 'case-insensitive');
  assert.equal((await findKeptObject('capos'))?.object.name, 'Brass capo', 'a plural still finds it');
  const byNotes = await findKeptObject('the blue tin one');
  assert.equal(byNotes?.object.name, 'Tortoise pick'); assert.equal(byNotes?.by, 'notes');
  assert.equal((await findKeptObject('my glass slide I kept'))?.object.id, slide.id);
  assert.equal(await findKeptObject('my harmonica'), null, 'nothing kept matches: none, never a guess');
  assert.equal(await findKeptObject('my'), null);
  // An exact name beats a name that only contains the words; ties go to the newest.
  const objs = [{ id: 'obj-a', name: 'Capo', notes: '', keptAt: 1 }, { id: 'obj-b', name: 'Spare capo', notes: '', keptAt: 2 }, { id: 'obj-c', name: 'Old capo', notes: '', keptAt: 3 }];
  assert.equal(bestMatch('capo', objs)?.object.id, 'obj-a');
  assert.equal(bestMatch('a capo', objs.slice(1))?.object.id, 'obj-c');
});

await provesAsync({ ...C, id: 'v6873.d8.delete_and_clear_remove_the_files', sourceRef: 'objects.mjs remove / clear over /tai/objects/delete, /clear' }, async () => {
  const { dir } = rig();
  const a = await keepObject({ name: 'Brass capo', front: blob(png()), back: blob(png()) });
  const b = await keepObject({ name: 'Tortoise pick', front: blob(png()) });
  const c = await keepObject({ name: 'Glass slide', front: blob(png()) });
  assert.deepEqual(await deleteKeptObject(a.id), { removed: true, filesLeft: 0 });
  assert.ok(!existsSync(join(dir, a.id)), 'the folder and every file in it are gone');
  assert.deepEqual((await listKeptObjects()).map(o => o.id).sort(), [b.id, c.id].sort());
  assert.deepEqual(await deleteKeptObject(a.id), { removed: false, filesLeft: 0 }, 'deleting it again says so honestly');
  assert.deepEqual(await clearKeptObjects(), { removed: 2, filesLeft: 0 });
  assert.deepEqual(readdirSync(dir), [], 'clear all removed every file');
  assert.deepEqual(await listKeptObjects(), []);
});

await provesAsync({ ...C, id: 'v6873.d8.bad_bytes_sizes_and_ids_refused', sourceRef: 'objects.mjs pngSize, MAX_IMAGE_BYTES, isObjectId, guardRequest' }, async () => {
  const { dir, store } = rig();
  const jpeg = Buffer.from([0xff, 0xd8, 0xff, 0xe0, ...Buffer.alloc(60)]);
  await assert.rejects(keepObject({ name: 'Photo', front: blob(jpeg) }), (e: KeptObjectsError) => e.code === 'not-png' && e.status === 422);
  await assert.rejects(keepObject({ name: 'Photo', front: blob(png()), back: blob(Buffer.from('not a picture at all, just words')) }), (e: KeptObjectsError) => e.code === 'not-png');
  assert.throws(() => store.keep({ name: 'Huge', front: png(10, 10, MAX_IMAGE_BYTES + 1).toString('base64') }), (e: { code: string }) => e.code === 'too-large');
  assert.throws(() => store.keep({ name: 'No picture', front: '' }), (e: { code: string }) => e.code === 'no-image');
  assert.equal(store.keep({ name: 'At the limit', front: png(10, 10, MAX_IMAGE_BYTES).toString('base64') }).object.front.bytes, MAX_IMAGE_BYTES);
  for (const id of ['../../etc', '..', 'obj-../../x', '/etc/passwd', 'obj-0000000000000000/../..', 'OBJ-0000000000000000', '']) {
    await assert.rejects(getKeptObject(id), (e: KeptObjectsError) => e.code === 'bad-id' && e.status === 422, id);
    await assert.rejects(deleteKeptObject(id), (e: KeptObjectsError) => e.code === 'bad-id', id);
    await assert.rejects(updateKeptObject(id, { name: 'x' }), (e: KeptObjectsError) => e.code === 'bad-id', id);
  }
  assert.equal(readdirSync(dir).length, 1, 'only the one valid object was written');
  assert.ok(JSON.parse(readFileSync(join(dir, readdirSync(dir)[0]!, 'meta.json'), 'utf8')).name === 'At the limit');
  // The route guard: a foreign host, a missing client header, or a GET that changes something is refused.
  for (const headers of [{ host: 'evil.example', 'x-locai-client': 'locai-app' }, { host: '127.0.0.1:8890' }, { host: '127.0.0.1:8890', 'x-locai-client': 'locai-app', origin: 'https://evil.example' }]) {
    setKeptObjectsFetch(launcher(store, headers as Record<string, string>));
    await assert.rejects(listKeptObjects(), (e: KeptObjectsError) => e.status === 403);
  }
  setKeptObjectsFetch(launcher(store));
  const r = await launcher(store)('/launcher/tai/objects/clear', { method: 'POST', body: '{}' });
  assert.equal(r.status, 422, 'clear all needs { all: true }'); assert.equal(store.list().length, 1);
  // No launcher: an honest error, never an empty list.
  setKeptObjectsFetch((async () => { throw new TypeError('Failed to fetch'); }) as unknown as typeof fetch);
  await assert.rejects(listKeptObjects(), (e: KeptObjectsError) => e.code === 'unreachable' && /not answering/.test(e.message));
  setKeptObjectsFetch(null);
});

proves({ ...C, id: 'v6873.d8.clear_all_removes_every_file', sourceRef: 'objects.mjs clear' }, () => {
  const dir = mkdtempSync(join(tmpdir(), 'locai-objects-')), store = createObjectStore({ dir });
  for (const name of ['One', 'Two', 'Three']) store.keep({ name, front: png().toString('base64'), back: png().toString('base64') });
  assert.equal(readdirSync(dir).length, 3);
  assert.deepEqual(store.clear(), { removed: 3, filesLeft: 0 });
  assert.deepEqual(readdirSync(dir), []); assert.deepEqual(store.status(), { count: 0, bytes: 0, path: dir });
});

// v6.8.8 D1: a kept object keeps its turntable (views beyond the front, in capture order, each in the round or the
// turned-over set), within 11 views and 12 MB for all its pictures; deleting it removes them.
await provesAsync({ ...C, id: 'v688.d1.a_kept_object_keeps_its_turntable_on_the_mac', sourceRef: 'keptObjects.ts keepObject({views}) / getKeptObject → objects.mjs keep/get/remove (view-NN.png, meta.views; MAX_VIEWS, MAX_OBJECT_BYTES)' }, async () => {
  const { dir, store } = rig();
  const views = [{ png: blob(png(5, 6, 100)), over: false }, { png: blob(png(7, 8, 120)), over: false }, { png: blob(png(9, 10, 140)), over: true }];
  const kept = await keepObject({ name: 'capo', front: blob(png(4, 3, 64)), views });
  assert.deepEqual(kept.views, [{ bytes: 100, width: 5, height: 6, over: false }, { bytes: 120, width: 7, height: 8, over: false }, { bytes: 140, width: 9, height: 10, over: true }]);
  assert.deepEqual(readdirSync(join(dir, kept.id)).sort(), ['front.png', 'meta.json', 'view-01.png', 'view-02.png', 'view-03.png']);
  const got = (await getKeptObject(kept.id))!;
  assert.deepEqual(got.views.map(v => [v.png.size, v.over]), [[100, false], [120, false], [140, true]], 'the same views, in capture order, each in its set');
  assert.equal(store.status().bytes, 64 + 100 + 120 + 140 + statSync(join(dir, kept.id, 'meta.json')).size);
  // an object kept before the turntable still comes back, with no views
  const plain = await keepObject({ name: 'mug', front: blob(png()), back: blob(png(4, 3, 80)) });
  assert.equal(plain.views, undefined); assert.deepEqual((await getKeptObject(plain.id))!.views, []); assert.ok((await getKeptObject(plain.id))!.back);
  // the caps: at most 11 views; at most 12 MB of pictures for one object
  const refused = async (input: Parameters<typeof keepObject>[0]) => { try { await keepObject(input); return 'kept'; } catch (e) { return (e as KeptObjectsError).code; } };
  assert.equal(await refused({ name: 'x', front: blob(png()), views: Array.from({ length: 12 }, () => ({ png: blob(png()), over: false })) }), 'too-many-views');
  const MB = 1024 * 1024;
  assert.equal(await refused({ name: 'x', front: blob(png(4, 3, 5 * MB)), views: [{ png: blob(png(4, 3, 4 * MB)), over: false }, { png: blob(png(4, 3, 4 * MB)), over: true }] }), 'too-large', '13 MB together');
  assert.equal(await refused({ name: 'x', front: blob(png(4, 3, 5 * MB)), views: [{ png: blob(png(4, 3, 4 * MB)), over: false }] }), 'kept', '9 MB together');
  assert.equal(await refused({ name: 'x', front: blob(png()), views: [{ png: new Blob([new Uint8Array(40)]), over: false }] }), 'not-png', 'a view that is not a PNG');
  // deleting removes the views with it
  assert.deepEqual(await deleteKeptObject(kept.id), { removed: true, filesLeft: 0 }); assert.equal(existsSync(join(dir, kept.id)), false);
});

finishEvidenceSuite('v6.8.7.3 D8 — kept objects on the Mac: keep, list, get, rename, find by name or notes, delete and clear remove the files, bad bytes and path-like ids refused');
