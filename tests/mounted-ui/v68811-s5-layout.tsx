// v6.8.8.11 session 5, rewritten at Gate Z.0 (Ty 12-22; rule 19: Gate C1 kept her pages to a reading width and held such a page as a hard
// obstacle, and both are gone). What is proven now: (1) in headless Chrome her pages take the whole canvas at 1720, 1440 and 1100 px,
// and Memory has as many columns as the page's own width holds; (2) taiDockPlan takes a clear stretch of canvas, else the blank part of
// a surface; (3) after a route change Mini TIA looks once more when the page has gone quiet; (4) on the full stage what opens beside
// her ends before a pinned side rail. Real: the pages and their stylesheet, gatherDockObstacles, taiDockPlan, the useTaiDock hook and
// its Move control, TaiDelivery, the delivery and horizon buses. Stand-ins: rectangles for layout, a fixed stage ring, mocked timers
// for the quiet wait, an in-memory findings store, a sleep transport with one change, a fetch that fails the proof. $0.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { mock } from 'node:test';
import { spawnSync } from 'node:child_process';
import { join } from 'node:path';
import React, { act, useRef } from 'react';
import { createRoot } from 'react-dom/client';
import { gatherDockObstacles, taiDockPlan, softArea, useTaiDock, __resetTaiDockForTests, TAI_DOCK_SIZES, TAI_RING_SCALE, TAI_ROUTE_EVENT, TAI_PAGE_QUIET_MS, TAI_PAGE_FILL_MAX_MS, type TaiDockMover } from '../../src/components/tai/useTaiDock';
import { TaiDelivery } from '../../src/components/TaiDelivery';
import { __resetDeliveryBusForTests } from '../../src/components/tai/deliveryBus';
import { newTaiSession, reduceTaiSession, type TaiSessionEvent } from '../../src/utils/tai/sessionProtocol';
import { horizon, horizonFrame, __resetHorizonForTests, HORIZON_DEFAULTS } from '../../src/components/tai/horizon/horizonBus';
import { setSleepTransportForTests } from '../../src/utils/tai/sleep/client';
import { setAnalystBackingForTests, loadAnalyst } from '../../src/utils/tai/analyst/store';
import { __resetWaitingForTests } from '../../src/utils/tai/delivery/waiting';
import { proves, provesAsync, notRun, finishEvidenceSuite } from '../support/evidence';

type R = { left: number; top: number; right: number; bottom: number };
const domWindow = document.defaultView!;
Object.assign(globalThis, { HTMLElement: domWindow.HTMLElement, Element: domWindow.Element, Node: domWindow.Node, MutationObserver: (domWindow as unknown as { MutationObserver: unknown }).MutationObserver });
Object.assign(globalThis, { getComputedStyle: () => ({ display: 'block', visibility: 'visible' }) });
const asRect = (r: R) => ({ ...r, x: r.left, y: r.top, width: r.right - r.left, height: r.bottom - r.top, toJSON() {} }) as DOMRect;
const boxes = new WeakMap<Element, R>();
const box = (el: Element | null, r: R) => { assert.ok(el); boxes.set(el, r); };
const elementProto = Object.getPrototypeOf(document.createElement('div'));
// An element is where the fixture put it; the dock and her orb are where the hook's own styles put them; anything else is not shown.
elementProto.getBoundingClientRect = function (this: HTMLElement) {
  const set = boxes.get(this); if (set) return asRect(set);
  const dock = this.closest?.('.tai-dock') as HTMLElement | null;
  if (dock) { const left = parseFloat(dock.style.left) || 0, top = parseFloat(dock.style.top) || 0, w = parseFloat(dock.style.width) || 0; return asRect({ left, top, right: left + w, bottom: top + w }); }
  return asRect({ left: 0, top: 0, right: 0, bottom: 0 });
};
Object.defineProperties(elementProto, { offsetHeight: { configurable: true, get: () => 0 }, offsetWidth: { configurable: true, get: () => 0 } });
const windowSize = (w: number, h: number) => Object.assign(globalThis, { innerWidth: w, innerHeight: h });
let foreign = 0;
globalThis.fetch = (async () => { foreign++; throw new Error('no network in this proof'); }) as typeof fetch;

const overlaps = (a: R, b: R) => !(a.right <= b.left || a.left >= b.right || a.bottom <= b.top || a.top >= b.bottom);
const footprint = (size: number) => ({ width: size * TAI_RING_SCALE, height: size * TAI_RING_SCALE + 36 });
const spotRect = (p: { left: number; top: number; size: number }): R => ({ left: p.left, top: p.top, right: p.left + footprint(p.size).width, bottom: p.top + footprint(p.size).height });
const within = (outer: R, inner: R) => inner.left >= outer.left && inner.top >= outer.top && inner.right <= outer.right && inner.bottom <= outer.bottom;

/* ── her pages on the whole canvas, in a real browser ── */
type Mem = { columns: number; visible: string[]; toggle: boolean };
type Shot = { width: number; room: number; scrollWidth: number; pages: Record<string, { page: number; body: number; overflow: number }>; memory: Mem; pressed: Mem | null; runCardColumns: number; todayColumns: number };
type Result = { notRun?: string; failed?: string; errors?: string[]; w1720?: Shot; w1440?: Shot; w1100?: Shot; w960?: Shot };
const BROWSER = { claim: undefined as never, evidence: ['production-mount', 'production-behavior'] as Array<'production-mount' | 'production-behavior'>, id: 'v68811.z0.layout.her_pages_take_the_whole_canvas_and_memory_has_the_columns_the_page_holds',
  sourceRef: 'styles/98-v68811-tia-pages.css (container tai-page, .tmem-split, .ins-top); TaiMemoryPanel data-briefing-open; headless Chrome at 1720, 1440, 1100 and 960 px' };
const run = spawnSync(process.execPath, [join(process.cwd(), 'tests/support/tia-pages-layout/run.mjs')], { encoding: 'utf8', timeout: 180_000, maxBuffer: 1 << 24 });
const line = run.stdout.trim().split('\n').filter(l => l.startsWith('{')).at(-1);
let r: Result = {};
try { r = line ? JSON.parse(line) as Result : { failed: `no result: ${run.stderr.slice(0, 300)}` }; } catch { r = { failed: `unreadable result: ${String(line).slice(0, 200)}` }; }
if (r.notRun) notRun(BROWSER, `headless Chrome not available: ${r.notRun}`);
else proves(BROWSER, () => {
  assert.equal(r.failed, undefined, r.failed);
  assert.deepEqual(r.errors, [], 'the page threw nothing');
  // window width → [Memory's columns, run card columns]; the last one is a page under 700 px
  for (const [key, width, cols, top] of [['w1720', 1720, 3, 2], ['w1440', 1440, 2, 2], ['w1100', 1100, 2, 1], ['w960', 960, 1, 1]] as const) {
    const s = r[key]!, at = `${width} px (page ${Math.round(s?.room ?? 0)})`;
    assert.ok(s, `${width}: measured`); assert.equal(s.width, width);
    assert.ok(s.scrollWidth <= width, `${at}: no sideways scroll (${s.scrollWidth})`);
    for (const [name, p] of Object.entries(s.pages)) {
      assert.ok(p.page >= s.room - 1, `${at} ${name}: the page takes the room (${Math.round(p.page)})`);
      assert.ok(p.body >= s.room - 60, `${at} ${name}: and so does what is on it (${Math.round(p.body)})`);
      assert.ok(p.overflow <= 1, `${at} ${name}: nothing sticks out sideways (${p.overflow})`);
    }
    assert.equal(s.memory.columns, cols, `${at}: Memory's columns (${s.memory.visible.join(' ')})`);
    assert.equal(s.runCardColumns, top, `${at}: the run card and the latest results`);
    if (cols === 3) {
      assert.deepEqual(s.memory.visible, ['.tmem-side', '.tmem-pane', '.tmem-brief'], `${at}: the list, the open memory and the Briefing Card`);
      assert.equal(s.memory.toggle, false, `${at}: no button for a card that is already there`); assert.equal(s.pressed, null);
    } else {
      assert.deepEqual(s.memory.visible, ['.tmem-side', '.tmem-pane'], `${at}: the card waits`);
      assert.equal(s.memory.toggle, true, `${at}: its button shows`);
      assert.deepEqual(s.pressed!.visible, ['.tmem-side', '.tmem-brief'], `${at}: pressed, the card takes the open memory's place`); assert.equal(s.pressed!.columns, cols);
    }
  }
  assert.ok(r.w1720!.room > 1180 && r.w960!.room < 700, 'the widths cover both ends');
  for (const p of Object.values(r.w1720!.pages)) assert.ok(p.body > 1096, `past the old 1080 px cap (${Math.round(p.body)})`);
});

/* ── where she goes on a page that fills the canvas ── */
const W = 1440, H = 900;
/** Everything but `holes`, as rectangles (a grid of 20 px cells, so any holes work). */
const allBut = (...holes: R[]): R[] => {
  const out: R[] = [];
  for (let top = 0; top < H; top += 20) for (let left = 0; left < W; left += 20) { const c = { left, top, right: left + 20, bottom: top + 20 }; if (!holes.some(h => within(h, c))) out.push(c); }
  return out;
};
const EVERYTHING: R = { left: 0, top: 0, right: W, bottom: H };
const HOLE: R = { left: 300, top: 200, right: 600, bottom: 500 }, OTHER: R = { left: 900, top: 200, right: 1200, bottom: 500 };

proves({ claim: undefined as never, id: 'v68811.z0.layout.with_every_corner_taken_she_finds_the_clear_stretch_of_canvas', evidence: 'production-behavior', sourceRef: 'useTaiDock.taiDockPlan (the search when no candidate is clean)' }, () => {
  const soft = allBut(HOLE), plan = taiDockPlan({ width: W, height: H, hard: [], soft, footprint })!;
  assert.equal(plan.clean, true, JSON.stringify(plan)); assert.equal(plan.size, TAI_DOCK_SIZES[0], 'at her full size');
  assert.ok(within(HOLE, spotRect(plan)), `in the clear stretch: ${JSON.stringify(plan)}`);
  // of two clear stretches, the one nearer to where she is
  const two = allBut(HOLE, OTHER);
  for (const [last, near] of [[{ left: 100, top: 600, size: 164 }, HOLE], [{ left: 1240, top: 600, size: 164 }, OTHER]] as const) {
    const p = taiDockPlan({ width: W, height: H, hard: [], soft: two, footprint, last })!;
    assert.ok(within(near, spotRect(p)), `nearest to ${last.left}: ${JSON.stringify(p)}`);
  }
  // a hard obstacle on that stretch: never there
  const shut = taiDockPlan({ width: W, height: H, hard: [HOLE], soft, footprint })!;
  assert.ok(!overlaps(spotRect(shut), HOLE)); assert.equal(shut.clean, false);
});

proves({ claim: undefined as never, id: 'v68811.z0.layout.with_no_open_canvas_she_takes_the_blank_part_of_a_surface_before_text', evidence: 'production-behavior', sourceRef: 'useTaiDock.taiDockPlan panes, PANE_WEIGHT' }, () => {
  // one surface over everything, its words everywhere but one blank part
  const panes = [EVERYTHING], soft = allBut(HOLE);
  const plan = taiDockPlan({ width: W, height: H, hard: [], soft, panes, footprint })!;
  assert.ok(within(HOLE, spotRect(plan)), `the blank part: ${JSON.stringify(plan)}`);
  const f = footprint(plan.size); assert.equal(softArea(soft, plan.left, plan.top, f.width, f.height), 0, 'on no word');
  // with open canvas as well (no surface there), the canvas first, even though the blank part is nearer
  const open = taiDockPlan({ width: W, height: H, hard: [], soft: allBut(HOLE, OTHER), panes: [{ left: 0, top: 0, right: 750, bottom: H }], footprint, last: { left: 100, top: 600, size: 164 } })!;
  assert.ok(within(OTHER, spotRect(open)), `open canvas before a blank surface: ${JSON.stringify(open)}`);
});

proves({ claim: undefined as never, id: 'v68811.z0.layout.without_surfaces_the_plan_is_what_it_was', evidence: 'production-behavior', sourceRef: 'useTaiDock.taiDockPlan panes default' }, () => {
  const rail: R = { left: 1160, top: 0, right: W, bottom: H };
  const layouts: Array<{ hard: R[]; soft: R[] }> = [{ hard: [], soft: [] }, { hard: [rail], soft: [HOLE] }, { hard: [], soft: [EVERYTHING] }, { hard: [rail], soft: allBut(HOLE) }];
  for (const [i, l] of layouts.entries()) {
    const bare = taiDockPlan({ width: W, height: H, ...l, footprint }), empty = taiDockPlan({ width: W, height: H, ...l, panes: [], footprint });
    assert.deepEqual(bare, empty, `layout ${i}`);
  }
  const corner = taiDockPlan({ width: W, height: H, hard: [], soft: [], footprint })!;
  assert.deepEqual([corner.left, corner.clean, corner.size], [16, true, TAI_DOCK_SIZES[0]], 'an empty page: a corner, as ever');
  const full = taiDockPlan({ width: W, height: H, hard: [], soft: [EVERYTHING], footprint })!;
  assert.deepEqual([full.clean, full.size], [false, TAI_DOCK_SIZES[TAI_DOCK_SIZES.length - 1]], 'no room anywhere: her smallest size, as ever');
  const f = footprint(full.size); assert.ok(Math.abs(full.soft - f.width * f.height) < 1e-6, 'and nothing is added for surfaces that were not given');
});

proves({ claim: undefined as never, id: 'v68811.z0.layout.surfaces_and_source_rows_are_gathered_as_content', evidence: 'production-behavior', sourceRef: 'useTaiDock.gatherDockObstacles (panes; SOFT .tai-source, .ui-list-row, dt, dd)' }, () => {
  windowSize(W, H);
  const host = document.createElement('div'); document.body.append(host);
  host.innerHTML = '<section class="ui-surface"><div class="tai-source"></div><ul><li class="ui-list-row"></li></ul><dl><dt></dt><dd></dd></dl></section><div class="tai-dock"></div>';
  const rows = ['.tai-source', '.ui-list-row', 'dt', 'dd'].map((s, i) => { const at = { left: 100, top: 100 + i * 50, right: 500, bottom: 140 + i * 50 }; box(host.querySelector(s), at); return at; });
  const surface = { left: 80, top: 80, right: 700, bottom: 600 }; box(host.querySelector('.ui-surface'), surface);
  try {
    const o = gatherDockObstacles(document, host.querySelector('.tai-dock')!);
    assert.deepEqual(o.panes, [surface]);
    for (const at of rows) assert.ok(o.soft.some(r => r.left === at.left && r.top === at.top), `row at ${at.top} is content`);
    assert.ok(!o.hard.some(r => overlaps(r, surface)), 'none of it is hard');
  } finally { host.remove(); }
});

/* ── she looks once more when the page she came to has filled ── */
let mover: { current: TaiDockMover | null } = { current: null };
function Dock() {
  const orb = useRef<HTMLDivElement>(null), m = useRef<TaiDockMover | null>(null); mover = m;
  useTaiDock(true, true, orb, m);
  return <div className="tai-dock"><div className="tai-dock-orb" ref={orb} /></div>;
}
type Page = {
  dock: HTMLElement; spot: () => R; placements: () => number;
  /** real content arrives on the page, where the fixture says it is */ add: (at: R) => Promise<void>;
  /** the app commits a route, and she re-measures on the empty page */ route: () => Promise<void>;
  /** the clock goes on, and whatever that wakes runs */ pass: (ms: number) => Promise<void>;
};
const mounted = async (body: (p: Page) => Promise<void>) => {
  windowSize(W, H); __resetTaiDockForTests(); __resetHorizonForTests();
  const bar = document.createElement('div'); bar.setAttribute('role', 'toolbar'); document.body.append(bar); box(bar, { left: 0, top: 0, right: W, bottom: 52 });
  const content = document.createElement('div'); document.body.append(content);
  const host = document.createElement('div'); document.body.append(host); const root = createRoot(host);
  mock.timers.enable({ apis: ['setTimeout'] });
  const pass = async (ms: number) => { await act(async () => { mock.timers.tick(ms); await Promise.resolve(); }); await act(async () => { mock.timers.tick(0); await Promise.resolve(); mock.timers.tick(0); }); };
  try {
    await act(async () => root.render(<Dock />)); await pass(0);
    const dock = host.querySelector('.tai-dock') as HTMLElement;
    await body({
      dock, pass,
      spot: () => { const size = parseFloat(dock.style.width), grow = size * (TAI_RING_SCALE - 1) / 2; return spotRect({ left: parseFloat(dock.style.left) - grow, top: parseFloat(dock.style.top) - grow, size }); },
      placements: () => Number(dock.dataset.taiDockPlacements),
      add: async at => { const p = document.createElement('p'); box(p, at); await act(async () => { content.append(p); await Promise.resolve(); }); },
      route: async () => { await act(async () => { dispatchEvent(new Event(TAI_ROUTE_EVENT)); }); await pass(0); },
    });
  } finally { await act(async () => root.unmount()); mock.timers.reset(); host.remove(); bar.remove(); content.remove(); __resetTaiDockForTests(); __resetHorizonForTests(); }
};
const around = (r: R): R => ({ left: r.left - 30, top: r.top - 30, right: r.right + 30, bottom: r.bottom + 30 });

await provesAsync({ claim: undefined as never, id: 'v68811.z0.layout.after_a_route_she_looks_again_when_the_page_is_quiet_and_moves_at_most_once', evidence: 'production-mount', sourceRef: 'useTaiDock routed, whenQuiet, lookAgain (TAI_PAGE_QUIET_MS)' }, async () => {
  await mounted(async p => {
    await p.route();
    const first = p.spot(), before = p.placements();
    await p.add(around(first)); await p.pass(TAI_PAGE_QUIET_MS - 1);
    assert.equal(p.placements(), before, 'not while the page may still be filling');
    // more arrives: the quiet wait starts over
    await p.add({ left: 700, top: 100, right: 800, bottom: 140 }); await p.pass(TAI_PAGE_QUIET_MS - 1);
    assert.equal(p.placements(), before); assert.deepEqual(p.spot(), first);
    await p.pass(1);
    assert.equal(p.placements(), before + 1, 'one look when it is quiet'); assert.ok(!overlaps(p.spot(), around(first)), `off what arrived: ${JSON.stringify(p.spot())}`);
    const second = p.spot();
    await p.add(around(second)); await p.pass(TAI_PAGE_FILL_MAX_MS * 2);
    assert.equal(p.placements(), before + 1, 'no second move'); assert.deepEqual(p.spot(), second);
  });
});

await provesAsync({ claim: undefined as never, id: 'v68811.z0.layout.a_clear_spot_is_never_left_and_without_a_route_nothing_looks_again', evidence: 'production-mount', sourceRef: 'useTaiDock lookAgain (softArea > 0), fillUntil' }, async () => {
  await mounted(async p => {
    // no route: content lands on her and she stays
    const first = p.spot(), start = p.placements();
    await p.add(around(first)); await p.pass(TAI_PAGE_FILL_MAX_MS);
    assert.equal(p.placements(), start); assert.deepEqual(p.spot(), first);
  });
  await mounted(async p => {
    await p.route();
    const first = p.spot(), before = p.placements();
    await p.add({ left: 700, top: 100, right: 900, bottom: 200 }); assert.ok(!overlaps(first, { left: 700, top: 100, right: 900, bottom: 200 }));
    await p.pass(TAI_PAGE_FILL_MAX_MS);
    assert.equal(p.placements(), before, 'she stands on nothing: not even a second look'); assert.deepEqual(p.spot(), first);
  });
});

await provesAsync({ claim: undefined as never, id: 'v68811.z0.layout.his_own_spot_is_kept_whatever_the_page_brings', evidence: 'production-mount', sourceRef: 'useTaiDock TaiDockMover.placeAt; lookAgain (ownerSpot)' }, async () => {
  await mounted(async p => {
    assert.equal(mover.current!.canPlace(400, 20), false, 'a spot on the toolbar is refused');
    assert.equal(mover.current!.canPlace(400, 400), true);
    await act(async () => { assert.equal(mover.current!.placeAt(400, 400), true); });
    assert.equal(p.dock.dataset.taiDockPlacement, 'owner');
    const own = p.spot();
    await p.route(); await p.add(around(own)); await p.pass(TAI_PAGE_QUIET_MS); await p.pass(TAI_PAGE_FILL_MAX_MS);
    assert.deepEqual(p.spot(), own, 'where he put her'); assert.equal(p.dock.dataset.taiDockPlacement, 'owner');
  });
});

/* ── the pinned rail and the popover (session 5, unchanged) ── */
const settle = async (ms = 80) => { await act(async () => { await new Promise(r => setTimeout(r, ms)); }); };
const q = (s: string) => document.querySelector(s) as HTMLElement | null;
const click = async (s: string) => { const el = q(s); assert.ok(el, s); await act(async () => { el.click(); }); await settle(); };
const VW = 1280, VH = 800, RAIL: R = { left: 960, top: 52, right: VW, bottom: VH };
const session = reduceTaiSession(newTaiSession({ sessionId: 'a-rail', mode: 'xai-realtime', at: 1 }), { epoch: newTaiSession({ sessionId: 'a-rail', mode: 'xai-realtime', at: 1 }).epoch, at: 2, type: 'session.connected' } as TaiSessionEvent);
const thought = { active: true, model: 'Qwen', text: 'Weighing.', turnId: 'r1' };

/** One opening of what stands beside her, with the rail at `rail` (null: none); returns its left and right edges. */
const opened = async (o: { rail: R | null; mini?: R; terms?: boolean }): Promise<{ left: number; right: number; where: string }> => {
  windowSize(VW, VH);
  let saved: string | null = null; setAnalystBackingForTests({ load: async () => saved, save: async t => { saved = t; } }); await loadAnalyst();
  setSleepTransportForTests(async () => new Response(JSON.stringify({ changes: o.mini ? [{ id: 'c1', at: 1, passId: 'p', stepId: 's', step: 'tidy', kind: 'memory-retire', reason: 'Said twice', text: 'A fact.' }] : [] })));
  __resetDeliveryBusForTests(); __resetWaitingForTests(); __resetHorizonForTests();
  const detach = horizon.attach({ anchor: () => ({ x: 1000, y: 420, radius: 120 }), stage: () => ({ x: 0, y: 0, w: VW, h: VH }) });
  horizon.publish({ mode: 'full', reduced: true, settings: { ...HORIZON_DEFAULTS, enabled: true } }); horizon.setDrawable(true);
  for (let i = 0, t = 1e6; i < 240; i++) horizonFrame(t += 16.7);
  const fixture = document.createElement('div'); document.body.append(fixture);
  if (o.rail) { fixture.innerHTML = '<div class="srail-zone pinned"><aside class="srail"></aside></div>'; box(fixture.querySelector('.srail'), o.rail); }
  if (o.mini) { const d = document.createElement('div'); d.setAttribute('data-tai-dock', ''); d.innerHTML = '<div class="tai-dock-orb"></div>'; fixture.append(d); box(d.querySelector('.tai-dock-orb'), o.mini); }
  const host = document.createElement('div'); document.body.append(host); const root = createRoot(host);
  try {
    await act(async () => root.render(<TaiDelivery session={session} firstReadMs={0} thought={o.mini || o.terms ? null : thought} termsCard={o.terms ? <p>Terms</p> : null} />));
    await settle(120);
    if (!o.terms) await click(o.mini ? '[data-tai-open-node="changes"]' : '[data-tai-open-node="thought"]');
    const el = q(o.terms ? '[data-tai-terms-popover]' : '[data-tai-drawer]')!; assert.ok(el, 'it is open');
    const left = parseFloat(el.style.left); assert.ok(Number.isFinite(left));
    return { left, right: left + (o.terms ? 380 : 340), where: el.dataset.anchor! };   // 78-ui-blocks.css: .tai-terms-popover 380 px, .tai-drawer 340 px
  } finally { await act(async () => root.unmount()); host.remove(); fixture.remove(); detach(); __resetDeliveryBusForTests(); __resetWaitingForTests(); __resetHorizonForTests(); setSleepTransportForTests(null); setAnalystBackingForTests(null); }
};

await provesAsync({ claim: undefined as never, id: 'v68811.s5.layout.on_the_stage_what_opens_beside_her_ends_before_a_pinned_rail', evidence: 'production-mount', sourceRef: 'TaiDelivery.tsx railBox / right, stagePopover' }, async () => {
  for (const terms of [false, true]) {
    const free = await opened({ rail: null, terms }), railed = await opened({ rail: RAIL, terms });
    assert.equal(free.where, 'ring');
    assert.ok(free.right > RAIL.left, `without a rail it goes past ${RAIL.left}: ${free.right}`);
    assert.ok(free.right <= VW, 'inside the window');
    assert.ok(railed.right < RAIL.left, `with the rail its right edge stays left of it: ${railed.right} < ${RAIL.left}`);
  }
});

await provesAsync({ claim: undefined as never, id: 'v68811.s5.layout.a_rail_that_is_off_screen_or_empty_or_on_the_left_takes_no_width', evidence: 'production-mount', sourceRef: 'TaiDelivery.tsx railBox conditions (width > 0, left > vw / 2, left < vw)' }, async () => {
  const free = await opened({ rail: null });
  assert.deepEqual(await opened({ rail: { ...RAIL, left: VW, right: VW + 320 } }), free, 'slid off the screen');
  assert.deepEqual(await opened({ rail: { ...RAIL, right: RAIL.left } }), free, 'no width');
  assert.deepEqual(await opened({ rail: { ...RAIL, left: 100, right: 420 } }), free, 'in the left half');
});

await provesAsync({ claim: undefined as never, id: 'v68811.s5.layout.mini_tia_takes_no_width_from_the_rail', evidence: 'production-mount', sourceRef: 'TaiDelivery.tsx anchor.mini (miniDrawer with the window width)' }, async () => {
  // Her orb leaves no room on the left, so the drawer opens to the right and reaches past where the rail begins.
  const mini: R = { left: 290, top: 300, right: 400, bottom: 410 }, rail: R = { ...RAIL, left: 660 };
  const free = await opened({ rail: null, mini }), railed = await opened({ rail, mini });
  assert.equal(free.where, 'mini'); assert.ok(free.right > rail.left, `it reaches past ${rail.left}: ${free.right}`);
  assert.deepEqual(railed, free, 'the same place with the rail there');
});

assert.equal(foreign, 0, 'nothing left this process');
finishEvidenceSuite('v6.8.8.11 s5 and Gate Z.0 layout: her pages on the whole canvas, where Mini TIA stands, and the pinned rail');
