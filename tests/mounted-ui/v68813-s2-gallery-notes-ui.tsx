// v6.8.8.13 session 2, Gate C1 mounted: a saved note's View full, Download and Copy read its whole text (not the excerpt on the record),
// an entry with nothing stored says so, and Delete and Wipe in the Gallery stay after the Recent list is read again. Real: GalleryPage,
// useHistory, galleryRecords, chatArchive. Stand-ins: fake-indexeddb, a fixed wall size (linkedom has no layout), the clipboard, and the
// download anchor of tests/support/setup. No provider, no network. $0.
import '../support/setup';
import { strict as assert } from 'node:assert';
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { GalleryPage } from '../../src/pages/Gallery';
import { useHistory } from '../../src/hooks/useStorage';
import { idbAtomicUpdate, idbClear, idbGet, idbKeys, idbPut, __forceIdbOpenNullForTests, __resetIdbOpenForTests } from '../../src/utils/idb';
import { HISTORY_KEY } from '../../src/utils/galleryRecords';
import { saveDocument } from '../../src/utils/chatArchive';
import { provesAsync, finishEvidenceSuite } from '../support/evidence';

globalThis.fetch = (async () => { throw new Error('no provider/network'); }) as typeof fetch;
console.warn = () => {};
const say = console.error.bind(console);   // IndexedDB answers land between act() calls; the waits below are for what they change
console.error = (...a: unknown[]) => { if (!/not wrapped in act/.test(String(a[0]))) say(...a); };
const domWindow = document.defaultView ?? (globalThis as any);
Object.assign(globalThis, { HTMLElement: domWindow.HTMLElement ?? (globalThis as any).HTMLElement });
const proto = Object.getPrototypeOf(document.createElement('div'));
const sized = (name: string, v: number) => { for (let p = proto; p; p = Object.getPrototypeOf(p)) if (Object.getOwnPropertyDescriptor(p, name)) Object.defineProperty(p, name, { configurable: true, get() { return v; } }); Object.defineProperty(proto, name, { configurable: true, get() { return v; } }); };
sized('clientWidth', 1400); sized('clientHeight', 20000); sized('scrollTop', 0);
for (const fn of ['scrollTo', 'scrollIntoView', 'focus']) if (typeof proto[fn] !== 'function') Object.defineProperty(proto, fn, { configurable: true, value() {} });
(globalThis as any).getComputedStyle ??= () => ({ paddingLeft: '0', paddingRight: '0' });
(globalThis as any).innerHeight = 20000; (globalThis as any).innerWidth = 1600;
const copied: string[] = [];
Object.defineProperty(globalThis.navigator, 'clipboard', { configurable: true, value: { writeText: async (t: string) => { copied.push(t); } } });
const blobs: Blob[] = [];
const realObjectUrl = URL.createObjectURL.bind(URL);
URL.createObjectURL = (b: Blob) => { blobs.push(b); return realObjectUrl(b); };
const downloads = (globalThis as any).__v64downloads as string[];

const tick = () => act(async () => { await new Promise(r => setTimeout(r, 0)); });
const until = async (what: string, ok: () => unknown) => { for (let i = 0; i < 2000; i++) { if (await ok()) return; await tick(); } assert.fail(`never happened: ${what}`); };
const metas = async () => (await idbKeys('meta:')).map(k => k.slice(5)).sort();

const T0 = Date.UTC(2026, 9, 14, 12);
const LONG = '# Title\n\n' + 'word '.repeat(400) + 'THE END';
const SHORT = 'a short saved answer';
const record = (id: string, mode: string, prompt: string, at: number, settings = '') => ({ id, mode, prompt, timestamp: at, settings, collections: [], provider: 'xai' });

async function seed() {
  __resetIdbOpenForTests(); localStorage.clear(); await idbClear(); blobs.length = 0; downloads.length = 0; copied.length = 0;
  const all = [record('long', 'note', LONG.slice(0, 700), T0, 'Saved from Roundtable'), record('short', 'note', SHORT, T0 - 1000), record('pic', 'text-to-image', 'a picture with nothing stored', T0 - 2000)];
  for (const r of all) await idbPut(`meta:${r.id}`, JSON.stringify(r));
  await saveDocument('long', LONG);
  localStorage.setItem(HISTORY_KEY, JSON.stringify(all.map(r => ({ ...r, inputImageUrl: '', outputUrl: '' }))));
}
async function mount(focusId: string) {
  const host = document.createElement('div'); document.body.appendChild(host); const root = createRoot(host);
  const props = { onUsePrompt() {}, loadFull: async () => '', focusId, onFocusConsumed() {} } as any;
  await act(async () => { root.render(<GalleryPage {...props} />); });
  const button = (label: RegExp) => [...document.querySelectorAll('button')].find(b => label.test(b.textContent ?? '')) as HTMLButtonElement | undefined;
  await until('the focused entry opens', () => button(/View full/));
  return {
    host, button,
    press: async (label: RegExp) => { const b = button(label); assert.ok(b, `a ${label} button`); await act(async () => { b.click(); }); },
    unmount: async () => { await act(async () => root.unmount()); host.remove(); },
  };
}
const cards = (h: HTMLElement) => h.querySelectorAll('.gallery-card[id^="gal-"]').length;
const reader = () => document.querySelector('[data-gallery-reader]');
const notice = () => document.querySelector('.gal-notice')?.textContent ?? '';
/** Reads the Recent list as the next start of LocAI would, and waits for its filing to finish. */
async function restart(): Promise<string[]> {
  let ids: string[] = [];
  function Probe() { ids = useHistory().history.map(e => e.id); return null; }
  const root = createRoot(document.createElement('div'));
  await act(async () => { root.render(<Probe />); });
  await act(async () => { await idbAtomicUpdate(['test-barrier'], () => ({})); }); await tick();
  await act(async () => root.unmount());
  return ids;
}

const C = (id: string) => ({ claim: 'v68813.s2.gallery_notes', id: `v68813.s2.gn.${id}`, evidence: 'production-mount' as const, sourceRef: 'pages/Gallery.tsx entry actions, note reader' });

await provesAsync(C('view_full_download_and_copy_give_the_whole_saved_text'), async () => {
  await seed();
  const m = await mount('long');
  try {
    await m.press(/View full/); await until('the reader opens', reader);
    assert.match(reader()!.textContent!, /THE END/, 'the whole text, past the excerpt');
    assert.equal(reader()!.getAttribute('aria-label'), 'Saved roundtable');
    await act(async () => { (reader()!.querySelector('button[aria-label="Close"]') as HTMLElement).click(); });
    assert.equal(reader(), null); assert.ok(m.button(/View full/), 'back on the entry');
    await m.press(/Download/); await until('a file is saved', () => downloads.length);
    assert.equal(downloads.length, 1); assert.match(downloads[0], /^locai-note-.*\.md$/);
    assert.match(blobs.at(-1)!.type, /^text\/markdown/); assert.equal(await blobs.at(-1)!.text(), LONG);
    await m.press(/Copy prompt/); await until('copied', () => copied.length);
    assert.equal(copied[0], LONG);
  } finally { await m.unmount(); }
});

await provesAsync(C('a_note_stored_as_its_excerpt_only_still_reads_and_downloads'), async () => {
  await seed();
  const m = await mount('short');
  try {
    await m.press(/View full/); await until('the reader opens', reader);
    assert.match(reader()!.textContent!, /a short saved answer/);
    await act(async () => { (reader()!.querySelector('button[aria-label="Close"]') as HTMLElement).click(); });
    await m.press(/Download/); await until('a file is saved', () => downloads.length);
    assert.equal(await blobs.at(-1)!.text(), SHORT);
  } finally { await m.unmount(); }
});

await provesAsync(C('an_entry_with_nothing_stored_says_so'), async () => {
  await seed();
  let m = await mount('pic');
  try {
    await m.press(/Download/); await until('Download answers', () => /No copy/.test(notice()));
    assert.equal(downloads.length, 0);
    await m.unmount(); m = await mount('pic');
    await m.press(/View full/); await until('View full answers', () => /No copy/.test(notice()));
  } finally { await m.unmount(); }
});

await provesAsync(C('delete_and_wipe_in_the_gallery_stay_after_a_restart'), async () => {
  await seed();
  const m = await mount('long');
  try {
    __forceIdbOpenNullForTests();
    await m.press(/Delete/); await until('the refusal is said', () => notice());
    __resetIdbOpenForTests();
    assert.match(notice(), /could not be deleted/); assert.ok((await metas()).includes('long'));
    await m.press(/Delete/); await until('the card goes', () => cards(m.host) === 2);
    assert.deepEqual(await metas(), ['pic', 'short']); assert.equal(await idbGet('doc:long'), '');
    assert.deepEqual(await restart(), ['short', 'pic']); assert.deepEqual(await metas(), ['pic', 'short'], 'not filed back from the Recent list');
    await m.press(/Wipe archive/); await m.press(/Confirm wipe/); await until('the wall empties', () => cards(m.host) === 0);
    assert.deepEqual(await restart(), []); assert.deepEqual(await metas(), []);
  } finally { __resetIdbOpenForTests(); await m.unmount(); }
});

finishEvidenceSuite('v6.8.8.13 session 2 — saved notes and deletes in the Gallery');
process.exit(0);   // the Gallery page keeps its own timers
