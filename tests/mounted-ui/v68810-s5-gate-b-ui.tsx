// v6.8.8.10 session 5, Gate B mounted: Gallery's Randomize button and Timeline/Randomize switch, the receding spine, the stored order, a new entry pinned first,
// the view kept across a remount, a grid view / semantic search keeping its own order is not mounted here (not reachable without a provider), the action row's
// class, and each card's hover/focus shootout (opens, Open and Redo, closes on click). Real: GalleryPage, galleryShuffle, GalleryShootout. Stand-ins: fake-indexeddb
// entries, a fixed wall width (linkedom has no layout), the window's timers for the shootout. No provider, no network. $0.
import '../support/setup';
import { strict as assert } from 'node:assert';
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { GalleryPage } from '../../src/pages/Gallery';
import { idbPut, idbDelete } from '../../src/utils/idb';
import { galleryView, resetGalleryViewForTests, reshuffleGallery, shuffleIds } from '../../src/utils/galleryShuffle';
import { provesAsync, finishEvidenceSuite } from '../support/evidence';

globalThis.fetch = (async () => { throw new Error('no provider/network'); }) as typeof fetch;
const domWindow = document.defaultView ?? (globalThis as any);
Object.assign(globalThis, { HTMLElement: domWindow.HTMLElement ?? (globalThis as any).HTMLElement });
const proto = Object.getPrototypeOf(document.createElement('div'));
const sized = (name: string, v: number) => { for (let p = proto; p; p = Object.getPrototypeOf(p)) if (Object.getOwnPropertyDescriptor(p, name)) Object.defineProperty(p, name, { configurable: true, get() { return v; } }); Object.defineProperty(proto, name, { configurable: true, get() { return v; } }); };
sized('clientWidth', 1400);
sized('clientHeight', 20000);
sized('scrollTop', 0);
for (const fn of ['scrollTo', 'scrollIntoView']) if (typeof proto[fn] !== 'function') Object.defineProperty(proto, fn, { configurable: true, value() {} });
(globalThis as any).getComputedStyle ??= () => ({ paddingLeft: '0', paddingRight: '0' });
(globalThis as any).innerHeight = 20000; (globalThis as any).innerWidth = 1600;
const realSetT = globalThis.setTimeout.bind(globalThis);
const settle = (ms = 80) => act(async () => { await new Promise(r => realSetT(r, ms)); });
const uri = 'data:image/svg+xml;base64,PHN2Zy8+';
const DAY = 86400000, T0 = Date.UTC(2026, 9, 14, 12);
const ids = ['b1', 'b2', 'b3', 'b4', 'b5', 'b6'];
const put = async (id: string, t: number, prompt = `prompt ${id}`) => { await idbPut(`meta:${id}`, JSON.stringify({ id, mode: 'text-to-image', prompt, model: 'fixture-model', timestamp: t, settings: '', collections: [], provider: 'xai' })); await idbPut(`out:${id}`, uri); await idbPut(`thumb:${id}`, uri); };
for (const [i, id] of ids.entries()) await put(id, T0 - i * DAY);
const store = (() => { const m = new Map<string, string>(); return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => { m.set(k, v); } }; })();
void store;

const redo: any[] = [];
const props = { onUsePrompt: () => {}, loadFull: async () => uri, focusId: undefined as any, onFocusConsumed: () => {}, onRedo: (s: any) => redo.push(s) } as any;
const mount = async (n = ids.length) => {
  const host = document.createElement('div'); document.body.appendChild(host); const root = createRoot(host);
  await act(async () => { root.render(<GalleryPage {...props} />); }); for (let i = 0; i < 40 && host.querySelectorAll('.gallery-card').length < n; i++) await settle(50); await settle();
  return { host, unmount: async () => { await act(async () => root.unmount()); host.remove(); } };
};
const cardIds = (h: HTMLElement) => Array.from(h.querySelectorAll('.gallery-card[id^="gal-"]')).map(e => e.id.slice(4));
const press = async (el: Element, type: string) => { await act(async () => { const e = document.createEvent('Event'); e.initEvent(type, true, true); el.dispatchEvent(e); }); };
const click = async (el: Element) => { await act(async () => { (el as HTMLElement).click(); }); await settle(40); };
const spine = (h: HTMLElement) => h.querySelector('.gal-spinewrap') as HTMLElement;

await provesAsync({ claim: undefined as never, evidence: 'production-mount', id: 'v68810.s5.gb.ui.timeline_by_default_with_buttons_prominent_and_view_group', sourceRef: 'Gallery.tsx action row, [data-gal-view]' }, async () => {
  resetGalleryViewForTests(null); localStorage.clear();
  const m = await mount();
  try {
    assert.deepEqual(cardIds(m.host), ids, 'newest first, the timeline');
    assert.ok(m.host.querySelectorAll('.gal-dayhdr').length >= 1, 'day headers in the timeline');
    assert.equal(spine(m.host).getAttribute('data-gal-spine'), 'shown'); assert.ok(!spine(m.host).className.includes('is-random'));
    const group = m.host.querySelector('[data-gal-view]')!; assert.equal(group.getAttribute('data-gal-view'), 'timeline');
    assert.ok(group.querySelector('[data-gal-randomize]')); const sw = group.querySelector('[data-gal-randomize-toggle]')!; assert.equal(sw.getAttribute('role'), 'switch'); assert.equal(sw.getAttribute('aria-label'), 'Randomize view'); assert.equal(sw.getAttribute('aria-checked'), 'false');
    const acts = Array.from(m.host.querySelectorAll('.gal-actbtn')); assert.ok(acts.length >= 4, 'the action row buttons carry gal-actbtn');
    assert.ok(acts.some(b => /Backup/.test(b.textContent!)) && acts.some(b => /Randomize/.test(b.textContent!)));
  } finally { await m.unmount(); }
});

await provesAsync({ claim: undefined as never, evidence: 'production-mount', id: 'v68810.s5.gb.ui.randomize_reshuffles_recedes_spine_and_toggles_back', sourceRef: 'Gallery.tsx pressRandomize / flipView / gal-spinewrap' }, async () => {
  resetGalleryViewForTests(null); localStorage.clear();
  const m = await mount();
  try {
    await click(m.host.querySelector('[data-gal-randomize]')!);
    const v = galleryView(); assert.equal(v.view, 'randomize'); assert.deepEqual([...v.order].sort(), [...ids].sort());
    assert.deepEqual(cardIds(m.host), v.order, 'cards in the stored order');
    assert.equal(spine(m.host).getAttribute('data-gal-spine'), 'receded'); assert.ok(spine(m.host).className.includes('is-random'));
    assert.equal(m.host.querySelectorAll('.gal-dayhdr').length, 0, 'no day headers');
    assert.equal(m.host.querySelector('[data-gal-randomize-toggle]')!.getAttribute('aria-checked'), 'true'); assert.equal(m.host.querySelector('[data-gal-view]')!.getAttribute('data-gal-view'), 'randomize');
    // each press is a new shuffle (a new seed); the cards follow the new order
    const seed1 = v.seed; await click(m.host.querySelector('[data-gal-randomize]')!);
    const v2 = galleryView(); assert.notEqual(v2.seed, seed1, 'a new seed per press'); assert.deepEqual(cardIds(m.host), v2.order);
    // toggle off: the timeline returns, the order is kept
    await click(m.host.querySelector('[data-gal-randomize-toggle]')!);
    assert.equal(galleryView().view, 'timeline'); assert.deepEqual(cardIds(m.host), ids); assert.equal(spine(m.host).getAttribute('data-gal-spine'), 'shown'); assert.ok(m.host.querySelectorAll('.gal-dayhdr').length >= 1);
    // toggle on: the same order as before
    await click(m.host.querySelector('[data-gal-randomize-toggle]')!); assert.deepEqual(cardIds(m.host), v2.order, 'randomize again restores the same order');
  } finally { await m.unmount(); }
});

await provesAsync({ claim: undefined as never, evidence: 'production-mount', id: 'v68810.s5.gb.ui.new_entry_pinned_first_until_reshuffle_and_view_kept_across_remount', sourceRef: 'Gallery.tsx randomized / buildFlatRowModel / galleryShuffle persistence' }, async () => {
  resetGalleryViewForTests(null); localStorage.clear();
  reshuffleGallery(ids, { seed: 3 }); const order = shuffleIds(ids, 3);
  let m = await mount();
  try {
    assert.deepEqual(cardIds(m.host), order, 'the stored shuffle is shown on a fresh mount');
    await m.unmount();
    // leave and come back: the same view and order
    m = await mount(); assert.deepEqual(cardIds(m.host), order, 'kept across a remount'); assert.equal(spine(m.host).getAttribute('data-gal-spine'), 'receded');
    // a new entry after the shuffle
    await put('fresh1', T0 + DAY); await m.unmount(); m = await mount(7);
    assert.equal(cardIds(m.host)[0], 'fresh1', 'new entries first'); assert.deepEqual(cardIds(m.host).slice(1), order);
    const heads = Array.from(m.host.querySelectorAll('.gal-dayhdr')).map(h => h.textContent!); assert.ok(heads.some(t => /New since your shuffle/.test(t)) && heads.some(t => /Shuffled/.test(t)), heads.join('|'));
    // pressing Randomize folds it in, and the headers go
    await click(m.host.querySelector('[data-gal-randomize]')!);
    assert.ok(galleryView().order.includes('fresh1')); assert.equal(m.host.querySelectorAll('.gal-dayhdr').length, 0); assert.equal(cardIds(m.host).length, 7);
    assert.deepEqual(cardIds(m.host), galleryView().order);
  } finally { await m.unmount(); await idbDelete('meta:fresh1'); await idbDelete('out:fresh1'); await idbDelete('thumb:fresh1'); }
});

// the shootout: the window's timers are driven by hand
const timers: Array<{ id: number; at: number; f: () => void }> = []; let clock = 0, nextId = 1e6;
const realSet = window.setTimeout, realClear = window.clearTimeout;
await provesAsync({ claim: undefined as never, evidence: 'production-mount', id: 'v68810.s5.gb.ui.card_shootout_opens_on_hover_focus_and_closes_on_click_open_and_redo', sourceRef: 'Gallery.tsx cards bound to useCardShootout' }, async () => {
  resetGalleryViewForTests(null); localStorage.clear();
  const m = await mount();
  (window as any).setTimeout = (f: () => void, ms = 0, ...a: any[]) => { if (ms !== 140 && ms !== 200) return realSet(f, ms, ...a); const id = nextId++; timers.push({ id, at: clock + ms, f }); return id; };
  (window as any).clearTimeout = (id: number) => { const i = timers.findIndex(t => t.id === id); if (i >= 0) timers.splice(i, 1); else realClear(id); };
  const advance = async (ms: number) => { clock += ms; for (;;) { const due = timers.filter(t => t.at <= clock).sort((a, b) => a.at - b.at)[0]; if (!due) break; timers.splice(timers.indexOf(due), 1); await act(async () => { due.f(); }); } };
  const panel = () => document.body.querySelector('[data-gal-shootout]') as HTMLElement | null;
  try {
    const card = m.host.querySelector('#gal-b2') as HTMLElement; assert.equal(card.getAttribute('tabindex'), '0', 'focusable');
    await press(card, 'mouseover'); await advance(139); assert.equal(panel(), null); await advance(1);
    assert.equal(panel()?.getAttribute('data-gal-shootout'), 'b2'); assert.ok(panel()!.textContent!.includes('prompt b2')); assert.ok(panel()!.textContent!.includes('fixture-model'));
    await click(card); assert.equal(panel(), null, 'a click closes it');
    await press(card, 'focusin'); assert.ok(panel(), 'focus opens at once');
    await act(async () => { (panel()!.querySelector('[data-gal-shoot-redo]') as HTMLElement).click(); }); await advance(0);
    assert.equal(redo.length, 1, 'Redo reaches onRedo'); assert.equal(panel(), null);
    await press(card, 'focusin'); await act(async () => { (panel()!.querySelector('[data-gal-shoot-open]') as HTMLElement).click(); }); await advance(0);
    assert.equal(panel(), null); assert.ok(/prompt b2/.test(m.host.textContent!), 'the detail opened on that entry');
    assert.equal(document.body.querySelectorAll('[data-gal-shootout]').length, 0);
  } finally { (window as any).setTimeout = realSet; (window as any).clearTimeout = realClear; await m.unmount(); }
});

for (const id of ids) { await idbDelete(`meta:${id}`); await idbDelete(`out:${id}`); await idbDelete(`thumb:${id}`); }
finishEvidenceSuite('v6.8.8.10 s5 Gate B mounted: Gallery Randomize / Timeline, receded spine, pinned new entries, hover shootout · $0');
