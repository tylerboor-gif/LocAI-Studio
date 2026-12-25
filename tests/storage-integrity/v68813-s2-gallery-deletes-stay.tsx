// v6.8.8.13 session 2, Gate C1: what the owner deletes or wipes from the Gallery stays gone after a reload, and the old Recent list
// (`grok_studio_history`) is filed into the Gallery once, whole, even when that filing is interrupted. Real: useHistory (mounted with
// react-dom), galleryRecords, idb. Stand-ins: fake-indexeddb and the memory localStorage of tests/support/setup. A reload is unmount
// plus a new mount over the same two stores. No network, no provider. $0.
import '../support/setup';
import { strict as assert } from 'node:assert';
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { useHistory } from '../../src/hooks/useStorage';
import { idbAtomicUpdate, idbClear, idbGet, idbKeys, idbPut, __forceIdbOpenNullForTests, __resetIdbOpenForTests } from '../../src/utils/idb';
import { GALLERY_FILING_KEY, HISTORY_KEY, removeGalleryItems, subscribeGalleryRemovals, wipeGallery } from '../../src/utils/galleryRecords';
import { provesAsync, finishEvidenceSuite } from '../support/evidence';

globalThis.fetch = ((real => (async (input: any, init?: any) => { if (String(input).startsWith('data:')) return real(input, init); throw new Error('no provider/network'); }))(globalThis.fetch)) as typeof fetch;
console.warn = () => {};   // the refusals this file provokes are asserted, not read

const T0 = Date.UTC(2026, 9, 14, 12);
const entry = (id: string, x: Record<string, unknown> = {}) => ({ id, mode: 'text-to-image', prompt: `prompt ${id}`, inputImageUrl: '', outputUrl: '', timestamp: T0, estimatedCost: 0, ...x }) as any;
const clip = (id: string) => entry(id, { mode: 'text-to-video', outputUrl: 'data:video/mp4;base64,AAAA' });
const PIC = 'data:image/jpeg;base64,AAAA';
const seed = (...l: unknown[]) => localStorage.setItem(HISTORY_KEY, JSON.stringify(l));
const stored = () => JSON.parse(localStorage.getItem(HISTORY_KEY) || '[]') as any[];
const listed = () => stored().map(e => e.id as string);
const metas = async () => (await idbKeys('meta:')).map(k => k.slice(5)).sort();
const keysOf = async (id: string) => (await idbKeys('')).filter(k => k.split(':')[1] === id);
const filingDone = async () => JSON.parse((await idbGet(GALLERY_FILING_KEY) as string) || '{}').legacyFiled === true;

const tick = () => act(async () => { await new Promise(r => setTimeout(r, 0)); });
const until = async (what: string, ok: () => unknown) => { for (let i = 0; i < 500; i++) { if (await ok()) return; await tick(); } assert.fail(`never happened: ${what}`); };
/** Transactions run in the order they were asked for, so once this one has committed, whatever a mount started has too. */
const settled = async () => { await act(async () => { await idbAtomicUpdate(['test-barrier'], () => ({})).catch(() => {}); }); await tick(); };

interface Tab { api: ReturnType<typeof useHistory>; ids: () => string[]; close: () => Promise<void> }
const open: Tab[] = [];
function mountHook() {
  const box = {} as { api: ReturnType<typeof useHistory> };
  function Probe() { box.api = useHistory(); return null; }
  const root = createRoot(document.createElement('div'));
  const tab: Tab = { get api() { return box.api; }, ids: () => box.api.history.map(e => e.id), close: async () => { open.splice(open.indexOf(tab), 1); await act(async () => root.unmount()); } };
  open.push(tab);
  return { tab, render: () => root.render(<Probe />) };
}
const load = async () => { const m = mountHook(); await act(async () => { m.render(); }); await settled(); return m.tab; };
const reload = async (tab: Tab) => { await tab.close(); return load(); };
const fresh = async () => { while (open.length) await open[0].close(); __resetIdbOpenForTests(); localStorage.clear(); await idbClear(); };

/** Everything the page, the saved list and the Gallery say is there, which must be the same items, once each. */
const holds = async (tab: Tab, ids: string[], when: string) => {
  assert.deepEqual(await metas(), [...ids].sort(), `${when}: Gallery records`);
  assert.deepEqual([...listed()].sort(), [...ids].sort(), `${when}: saved Recent list`);
  assert.deepEqual([...tab.ids()].sort(), [...ids].sort(), `${when}: Recent on the page`);
};

/** Makes one Gallery write fail part way through its transaction, as a tab closed or a full disk would. */
const Store = (globalThis as any).IDBObjectStore.prototype;
function interruptAt(key: string) {
  const put = Store.put;
  Store.put = function (value: unknown, k: string) { if (k === key) throw new Error('interrupted (fixture)'); return put.call(this, value, k); };
  return () => { Store.put = put; };
}

const C = (id: string) => ({ claim: 'v68813.s2.gallery_deletes_stay', id: `v68813.s2.gd.${id}`, evidence: 'production-behavior' as const, sourceRef: 'useStorage.useHistory, utils/galleryRecords' });

await provesAsync(C('the_old_list_is_filed_once'), async () => {
  await fresh(); seed(entry('a', { thumbnailUrl: PIC }), entry('b'), entry('c'));
  let tab = await load();
  await holds(tab, ['a', 'b', 'c'], 'first start');
  assert.equal(await idbGet('thumb:a'), PIC, 'the picture stored inside the old list is filed too');
  assert.equal(await filingDone(), true);
  await idbAtomicUpdate(['meta:c'], () => ({ 'meta:c': null }));   // a record gone by any other road
  tab = await reload(tab);
  assert.deepEqual(await metas(), ['a', 'b'], 'a later start does not file the old list again');
});

await provesAsync(C('one_delete_several_and_wipe_each_survive_a_reload'), async () => {
  await fresh(); seed(entry('a'), entry('b'), entry('c'), entry('d'), entry('e'));
  let tab = await load();
  for (const k of ['thumb:b', 'prev:b', 'prev-in:b', 'prev-in:b:7', 'out:b', 'in:b', 'in:b:7', 'audio:b', 'emb:b', 'star:b', 'doc:b', 'thumb:a']) await idbPut(k, 'x');
  await act(async () => { await removeGalleryItems(['b']); });
  await holds(tab, ['a', 'c', 'd', 'e'], 'after one delete');
  assert.deepEqual(await keysOf('b'), [], 'nothing stored for the item is left');
  assert.equal(await idbGet('thumb:a'), 'x', 'the neighbour keeps its files');
  tab = await reload(tab); await holds(tab, ['a', 'c', 'd', 'e'], 'reload after one delete');
  await act(async () => { await removeGalleryItems(['c', 'd']); });
  tab = await reload(tab); await holds(tab, ['a', 'e'], 'reload after deleting several');
  // A tab that had not heard of the delete writes its whole list back.
  await tab.close(); seed(entry('a'), entry('b'), entry('c'), entry('e')); tab = await load();
  await holds(tab, ['a', 'e'], 'a stale list brings nothing back');
  await act(async () => { await wipeGallery(); });
  await holds(tab, [], 'after wipe');
  tab = await reload(tab); await holds(tab, [], 'reload after wipe');
  await tab.close(); seed(entry('a'), entry('e'), entry('never-filed')); tab = await load();
  assert.deepEqual(await metas(), [], 'a list written back after a wipe files nothing');
});

await provesAsync(C('a_new_item_after_a_wipe_is_filed_and_a_cut_short_save_is_finished'), async () => {
  await fresh(); seed(entry('old'));
  let tab = await load();
  await act(async () => { await wipeGallery(); });
  await act(async () => { tab.api.addEntry(entry('n1', { mode: 'note' })); });
  await until('the new note is filed', async () => (await metas()).includes('n1') && !stored()[0]?.archivePending);
  tab = await reload(tab); await holds(tab, ['n1'], 'reload');
  await tab.close(); seed(entry('cut', { archivePending: true }), entry('gone'), ...stored()); tab = await load();
  assert.deepEqual(await metas(), ['cut', 'n1'], 'only the entry whose save was cut short is filed');
  assert.ok(!stored().some(e => e.archivePending), 'and it is no longer marked as owed');
});

await provesAsync(C('an_interrupted_filing_finishes_on_the_next_start'), async () => {
  await fresh(); seed(entry('a', { thumbnailUrl: PIC }), entry('b'), entry('c'));
  const restore = interruptAt('meta:b');
  let tab: Tab;
  try { tab = await load(); } finally { restore(); }
  assert.deepEqual(await metas(), [], 'all or nothing');
  assert.equal(await filingDone(), false, 'not marked as filed');
  assert.deepEqual(listed(), ['a', 'b', 'c'], 'the list is untouched');
  assert.equal(stored()[0].thumbnailUrl, PIC, 'and still holds its picture');
  tab = await reload(tab);
  await holds(tab, ['a', 'b', 'c'], 'next start'); assert.equal(await idbGet('thumb:a'), PIC); assert.equal(await filingDone(), true);
});

await provesAsync(C('a_delete_or_wipe_before_filing_finished_holds'), async () => {
  // After an interrupted filing, before the next start.
  await fresh(); seed(entry('a'), entry('b'), entry('c'));
  let restore = interruptAt('meta:b');
  let tab: Tab;
  try { tab = await load(); } finally { restore(); }
  await act(async () => { await removeGalleryItems(['b']); });
  tab = await reload(tab); await holds(tab, ['a', 'c'], 'deleted while unfiled');
  // A wipe in the same state.
  await fresh(); seed(entry('a'), entry('b'));
  restore = interruptAt('meta:b');
  try { tab = await load(); } finally { restore(); }
  await act(async () => { await wipeGallery(); });
  tab = await reload(tab); await holds(tab, [], 'wiped while unfiled');
  // Asked for before the first start has filed anything.
  await fresh(); seed(entry('r1'), entry('r2'));
  const deleting = removeGalleryItems(['r1']);
  const m = mountHook();
  await act(async () => { m.render(); await deleting; }); await settled();
  await holds(m.tab, ['r2'], 'delete and first start together');
});

await provesAsync(C('a_delete_while_a_new_item_is_saving_takes_back_its_files'), async () => {
  await fresh();
  let tab = await load();
  let heard = 0; const stop = subscribeGalleryRemovals(r => { if ('ids' in r && r.ids.includes('s')) heard++; });
  try {
    await act(async () => { tab.api.addEntry(clip('s')); await removeGalleryItems(['s']); });
    await until('the save takes its own files back', () => heard >= 2);
  } finally { stop(); }
  await settled();
  assert.deepEqual(await keysOf('s'), []);
  await holds(tab, [], 'deleted mid-save');
  await act(async () => { tab.api.addEntry(clip('s')); });
  await until('the same id built again is filed', async () => (await metas()).includes('s'));
  assert.ok((await idbGet('out:s')) instanceof Blob);
});

await provesAsync(C('storage_unavailable_loses_nothing_and_brings_nothing_back'), async () => {
  await fresh(); seed(...Array.from({ length: 50 }, (_, i) => entry(`x${i}`, i === 49 ? { thumbnailUrl: PIC } : {})));
  __forceIdbOpenNullForTests();
  let tab = await load();
  await act(async () => { tab.api.addEntry(clip('new')); });
  for (let i = 0; i < 20; i++) await tick();
  assert.equal(listed().length, 51, 'an unfiled entry is not cut at the cap');
  assert.equal(stored()[50].thumbnailUrl, PIC, 'the old picture is not stripped while the list is its only copy');
  assert.ok(tab.api.history[0].outputUrl, 'the new clip stays in memory');
  await assert.rejects(() => removeGalleryItems(['x1'])); await assert.rejects(() => wipeGallery());
  assert.equal(listed().length, 51, 'a refused delete or wipe changes nothing');
  await act(async () => { tab.api.removeEntry('x3'); }); await tick();
  await tab.close(); __resetIdbOpenForTests(); tab = await load();
  const have = await metas();
  assert.equal(have.length, 50); assert.ok(!have.includes('x3'), 'removed while the store was down'); assert.ok(have.includes('new') && have.includes('x49'));
  assert.equal(await idbGet('thumb:x49'), PIC);
});

await provesAsync(C('a_list_that_will_not_read_is_left_alone'), async () => {
  await fresh(); localStorage.setItem(HISTORY_KEY, '{bad');
  await load();
  assert.equal(localStorage.getItem(HISTORY_KEY), '{bad'); assert.equal(await filingDone(), false);
});

await provesAsync(C('other_tabs_hear_a_delete_and_a_wipe'), async () => {
  await fresh(); seed(entry('a'), entry('b'), entry('c'));
  const tab = await load();
  const signal = async (value: unknown) => act(async () => { window.dispatchEvent(Object.assign(new Event('storage'), { key: 'locai-gallery-removed', newValue: JSON.stringify(value) })); });
  await signal({ ids: ['b'] }); assert.deepEqual(tab.ids(), ['a', 'c']); assert.deepEqual(listed(), ['a', 'c']);
  await signal({ all: true }); assert.deepEqual(tab.ids(), []); assert.deepEqual(listed(), []);
});

await provesAsync(C('an_import_brings_a_deleted_entry_back'), async () => {
  await fresh(); seed(entry('a'), entry('p'));
  let tab = await load();
  await act(async () => { await removeGalleryItems(['p']); await tab.api.ensureArchived([entry('p')]); });
  assert.deepEqual(await metas(), ['a', 'p']);
  tab = await reload(tab); assert.deepEqual(await metas(), ['a', 'p']);
});

await provesAsync(C('two_tabs_starting_together_file_each_entry_once'), async () => {
  await fresh(); seed(entry('a'), entry('b'));
  const written: string[] = [], put = Store.put;
  Store.put = function (value: unknown, k: string) { written.push(k); return put.call(this, value, k); };
  try {
    const one = mountHook(), two = mountHook();
    await act(async () => { one.render(); two.render(); }); await settled();
  } finally { Store.put = put; }
  assert.deepEqual(written.filter(k => k.startsWith('meta:')).sort(), ['meta:a', 'meta:b']);
});

await fresh();
finishEvidenceSuite('v6.8.8.13 session 2 — Gallery deletes stay deleted');
