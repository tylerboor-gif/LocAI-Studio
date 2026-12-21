// v6.8.8.10 session 5, Gate B (pure and module tests): galleryShuffle.ts (seeded, shuffleIds, randomized, the view store), galleryIndex.buildFlatRowModel,
// GalleryShootout.tsx (shootPlace, and useCardShootout's timing, panel and actions through a minimal mount). Real: every module named. Stand-ins: in-memory
// stores, made-up entries, fake timers on the window's setTimeout. No network, no model. $0.
import '../support/setup';
import { strict as assert } from 'node:assert';
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { seeded, shuffleIds, randomized, galleryView, reshuffleGallery, setGalleryView, resetGalleryViewForTests, galleryViewRevision, subscribeGalleryView, GALLERY_VIEW_KEY } from '../../src/utils/galleryShuffle';
import { buildFlatRowModel, type IndexRecord } from '../../src/utils/galleryIndex';
import { shootPlace, useCardShootout, SHOOT_OPEN_MS, SHOOT_CLOSE_MS } from '../../src/components/GalleryShootout';
import { proves, provesAsync, finishEvidenceSuite } from '../support/evidence';

const C = { claim: undefined as never, evidence: 'production-behavior' as const };
const mem = () => { const m = new Map<string, string>(); return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => { m.set(k, v); }, m }; };
const ids = Array.from({ length: 20 }, (_, i) => `e${i}`);
const rec = (id: string, t: number): IndexRecord => ({ id, mode: 'text-to-image', timestamp: t }) as IndexRecord;

proves({ ...C, id: 'v68810.s5.gb.shuffle_is_a_deterministic_permutation', sourceRef: 'galleryShuffle.ts seeded / shuffleIds' }, () => {
  const a = seeded(7), b = seeded(7); assert.deepEqual([a(), a(), a()], [b(), b(), b()]);
  const x = shuffleIds(ids, 42), y = shuffleIds(ids, 42);
  assert.deepEqual(x, y, 'same seed, same order'); assert.deepEqual([...x].sort(), [...ids].sort(), 'a permutation, nothing lost or doubled');
  assert.equal(ids[0], 'e0', 'the input is not changed');
  const others = [1, 2, 3, 4, 5].map(s => shuffleIds(ids, s).join()); assert.ok(others.some(o => o !== x.join()), 'different seeds differ');
  assert.deepEqual(shuffleIds([], 3), []);
});

proves({ ...C, id: 'v68810.s5.gb.randomized_pins_new_first_then_the_stored_order', sourceRef: 'galleryShuffle.ts randomized' }, () => {
  const list = [rec('a', 10), rec('b', 20), rec('n1', 30), rec('c', 5), rec('n2', 40)];
  const r = randomized(list, ['c', 'gone', 'a', 'b']);
  assert.deepEqual(r.list.map(x => x.id), ['n2', 'n1', 'c', 'a', 'b'], 'new first, newest first, then the order; ids not in the list skipped');
  assert.equal(r.pinned, 2);
  const withDisplay = randomized([rec('o', 1), { ...rec('p', 2), displayTimestamp: 2e12 }, rec('q', 3e12 > 0 ? 1.5e12 : 0)], []);
  assert.deepEqual(withDisplay.list.map(x => x.id), ['p', 'q', 'o'], 'newest by the display date');
  assert.equal(randomized(list, list.map(x => x.id)).pinned, 0);
});

proves({ ...C, id: 'v68810.s5.gb.view_store_reshuffle_toggle_and_persistence', sourceRef: 'galleryShuffle.ts galleryView / reshuffleGallery / setGalleryView / resetGalleryViewForTests' }, () => {
  const store = mem();
  resetGalleryViewForTests(store); assert.equal(galleryView().view, 'timeline'); assert.deepEqual(galleryView().order, []);
  const seen: number[] = []; const off = subscribeGalleryView(() => seen.push(galleryViewRevision()));
  const first = reshuffleGallery(ids, { seed: 11, store });
  assert.equal(first.view, 'randomize'); assert.deepEqual(first.order, shuffleIds(ids, 11)); assert.equal(seen.length, 1);
  const more = [...ids, 'fresh'];
  const second = reshuffleGallery(more, { seed: 12, store }); assert.ok(second.order.includes('fresh'), 'a new entry folds in on a reshuffle'); assert.equal(second.seed, 12);
  const back = setGalleryView('timeline', more, { store }); assert.equal(back.view, 'timeline'); assert.deepEqual(back.order, second.order, 'the order is kept going to timeline');
  const again = setGalleryView('randomize', more, { store }); assert.equal(again.view, 'randomize'); assert.deepEqual(again.order, second.order, 'randomize again restores the same order');
  off(); const n = seen.length; reshuffleGallery(ids, { seed: 1, store }); assert.equal(seen.length, n, 'unsubscribed');
  // a fresh module read
  const last = reshuffleGallery(more, { seed: 99, store });
  resetGalleryViewForTests(store); assert.deepEqual(galleryView(), last, 'the view and order survive a restart');
  // randomize with no order yet shuffles
  const empty = mem(); resetGalleryViewForTests(empty); const first2 = setGalleryView('randomize', ids, { seed: 5, store: empty });
  assert.deepEqual(first2.order, shuffleIds(ids, 5));
  // damaged storage reads as the timeline
  for (const bad of ['{not json', '"x"', 'null', '{"view":"randomize","order":7}']) { const s = mem(); s.setItem(GALLERY_VIEW_KEY, bad); resetGalleryViewForTests(s); const v = galleryView(); assert.ok(v.view === 'timeline' || (v.view === 'randomize' && Array.isArray(v.order)), bad); assert.ok(Array.isArray(v.order)); }
  const s2 = mem(); s2.setItem(GALLERY_VIEW_KEY, '{not json'); resetGalleryViewForTests(s2); assert.equal(galleryView().view, 'timeline');
  resetGalleryViewForTests(null);
});

proves({ ...C, id: 'v68810.s5.gb.flat_row_model_headers_only_for_pinned', sourceRef: 'galleryIndex.ts buildFlatRowModel' }, () => {
  const list = Array.from({ length: 11 }, (_, i) => rec(`r${i}`, i + 1));
  const o = { width: 640, cell: 200 };
  const none = buildFlatRowModel(list, o, 0);
  assert.ok(none.rows.length > 0 && none.rows.every(r => r.type === 'cells')); assert.deepEqual(none.days, []);
  const cells = none.rows.filter(r => r.type === 'cells') as Array<{ from: number; to: number; h: number }>;
  assert.equal(cells[0].from, 0); assert.equal(cells.at(-1)!.to, 11); assert.equal(none.height, cells.reduce((s, r) => s + r.h, 0), 'height is the sum');
  for (let i = 0; i < list.length; i++) { assert.equal(none.indexById.get(list[i].id), i); const row = none.rows[none.rowOfIndex[i]] as { from: number; to: number }; assert.ok(i >= row.from && i < row.to); }
  const some = buildFlatRowModel(list, o, 3);
  const heads = some.rows.filter(r => r.type === 'header') as Array<{ label: string; count: number }>;
  assert.deepEqual(heads.map(h => h.label), ['New since your shuffle', 'Shuffled']); assert.equal(heads[0].count, 3); assert.equal(heads[1].count, 8);
  assert.equal(some.rows[0].type, 'header'); assert.equal(some.rows[1].type, 'cells'); assert.equal((some.rows[1] as { from: number }).from, 0);
  assert.equal(some.rows.filter(r => r.type === 'cells').flatMap(r => { const c = r as { from: number; to: number }; return Array.from({ length: c.to - c.from }, (_, k) => c.from + k); }).length, 11, 'every entry is in a row once');
  for (let i = 0; i < list.length; i++) { const row = some.rows[some.rowOfIndex[i]] as { type: string; from: number; to: number }; assert.equal(row.type, 'cells'); assert.ok(i >= row.from && i < row.to); }
  const last = some.rows.at(-1)!; assert.equal(some.height, last.y + last.h);
  const all = buildFlatRowModel(list, o, 11); assert.deepEqual((all.rows.filter(r => r.type === 'header') as Array<{ label: string }>).map(h => h.label), ['New since your shuffle']);
});

proves({ ...C, id: 'v68810.s5.gb.shoot_place_side_and_clamp', sourceRef: 'GalleryShootout.tsx shootPlace' }, () => {
  const box = (left: number, top: number, w = 200, h = 200) => ({ left, top, right: left + w, bottom: top + h, width: w, height: h });
  const view = { width: 1200, height: 800 };
  const r = shootPlace(box(100, 300), view); assert.equal(r.side, 'right'); assert.equal(r.x, 300 + 26);
  const l = shootPlace(box(900, 300), view); assert.equal(l.side, 'left'); assert.equal(l.x, 900 - 26 - 296);
  const tight = shootPlace(box(5, 300, 1180), view); assert.equal(tight.side, 'left'); assert.equal(tight.x, 12, 'never off the left edge');
  assert.equal(shootPlace(box(100, -500), view).y, 12); assert.equal(shootPlace(box(100, 5000), view).y, 800 - 12 - 250);
  assert.equal(shootPlace(box(100, 300), { width: 100 + 200 + 26 + 296 + 12, height: 800 }).side, 'left', 'exactly no room is left');
});

// ── the hook: a minimal mount with timers we drive ──
const timers: Array<{ id: number; at: number; f: () => void }> = []; let clock = 0, nextId = 1;
const realSet = window.setTimeout, realClear = window.clearTimeout;
(window as any).setTimeout = (f: () => void, ms = 0) => { const id = nextId++; timers.push({ id, at: clock + ms, f }); return id; };
(window as any).clearTimeout = (id: number) => { const i = timers.findIndex(t => t.id === id); if (i >= 0) timers.splice(i, 1); };
const advance = async (ms: number) => { clock += ms; for (;;) { const due = timers.filter(t => t.at <= clock).sort((a, b) => a.at - b.at)[0]; if (!due) break; timers.splice(timers.indexOf(due), 1); await act(async () => { due.f(); }); } };

const opened: string[] = [], redone: string[] = []; let api!: ReturnType<typeof useCardShootout>;
function Probe() {
  api = useCardShootout({ onOpen: id => opened.push(id), onRedo: id => redone.push(id) });
  return <div><div id="card" tabIndex={0} {...api.bind({ id: 'g1', prompt: 'a red fox', model: 'm-1', mode: 'text-to-image', space: 'xai', created: Date.UTC(2026, 5, 1, 12) })}>card</div>{api.node}</div>;
}
await provesAsync({ ...C, evidence: 'production-mount', id: 'v68810.s5.gb.shootout_hook_intent_grace_panel_and_actions', sourceRef: 'GalleryShootout.tsx useCardShootout' }, async () => {
  const host = document.createElement('div'); document.body.appendChild(host); const root = createRoot(host);
  try {
    await act(async () => { root.render(<Probe />); });
    const card = host.querySelector('#card') as HTMLElement; const panel = () => document.body.querySelector('[data-gal-shootout="g1"]') as HTMLElement | null;
    const fire = async (el: Element, type: string) => { await act(async () => { const e = document.createEvent('Event'); e.initEvent(type, true, true); el.dispatchEvent(e); }); };
    // React listens for mouseover/mouseout to synthesize mouseenter/leave
    const enter = (el: Element) => fire(el, 'mouseover'), leave = (el: Element) => fire(el, 'mouseout');
    await enter(card); await advance(SHOOT_OPEN_MS - 1); assert.equal(panel(), null, 'not before 140 ms'); assert.equal(api.openId, null);
    await advance(1); assert.ok(panel(), 'at 140 ms'); assert.equal(api.openId, 'g1');
    assert.equal(panel()!.parentElement, document.body, 'portalled to the body');
    const text = panel()!.textContent!; for (const w of ['a red fox', 'm-1', 'text to image', 'xai', 'Prompt', 'Model', 'Mode', 'Space', 'Created']) assert.ok(text.includes(w), w);
    await leave(card); await advance(SHOOT_CLOSE_MS - 1); assert.ok(panel(), 'the grace holds for 200 ms'); await advance(1); assert.equal(panel(), null, 'closed after 200 ms');
    // entering the panel keeps it
    await enter(card); await advance(SHOOT_OPEN_MS); assert.ok(panel());
    await leave(card); await enter(panel()!.querySelector('.wl-ex-panel')!); await advance(SHOOT_CLOSE_MS * 3); assert.ok(panel(), 'the panel entered keeps it open');
    await leave(panel()!.querySelector('.wl-ex-panel')!); await advance(SHOOT_CLOSE_MS); assert.equal(panel(), null);
    // a quick pass never opens it
    await enter(card); await advance(50); await leave(card); await advance(1000); assert.equal(panel(), null);
    // focus opens at once
    await fire(card, 'focusin'); assert.ok(panel(), 'focus opens at once');
    // actions
    await act(async () => { (panel()!.querySelector('[data-gal-shoot-open]') as HTMLElement).click(); });
    assert.deepEqual(opened, ['g1']); assert.equal(panel(), null, 'Open closes it');
    await fire(card, 'focusin'); await act(async () => { (panel()!.querySelector('[data-gal-shoot-redo]') as HTMLElement).click(); });
    assert.deepEqual(redone, ['g1']); assert.equal(panel(), null);
    await fire(card, 'focusin'); assert.ok(panel()); await act(async () => { api.close(); }); assert.equal(panel(), null, 'close() closes it');
  } finally { await act(async () => root.unmount()); host.remove(); (window as any).setTimeout = realSet; (window as any).clearTimeout = realClear; }
});
finishEvidenceSuite('v6.8.8.10 s5 Gate B: Gallery Timeline / Randomize and the hover shootout (pure and hook) · $0');
