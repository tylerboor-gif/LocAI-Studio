// v6.8.8.11 session 5: two layout rules. (1) useTaiDock: a reading-width page with a free column to its right that holds her is hard for
// automatic placement, so she lands beside it, never for a spot he chose; without that column, and on the Desk Lab, it is read as before.
// (2) TaiDelivery: on the full stage what opens beside her ends before a pinned side rail; Mini TIA's drawer takes no width from it.
// Real: gatherDockObstacles, taiDockPlan, the useTaiDock hook and its Move control, TaiDelivery, the delivery and horizon buses. Stand-ins:
// rectangles for layout, a fixed stage ring, an in-memory findings store, a sleep transport with one change, a fetch that fails the proof. $0.
import '../support/setup';
import { strict as assert } from 'node:assert';
import React, { act, useRef } from 'react';
import { createRoot } from 'react-dom/client';
import { gatherDockObstacles, taiDockPlan, useTaiDock, __resetTaiDockForTests, TAI_DOCK_SIZES, TAI_RING_SCALE, type TaiDockMover } from '../../src/components/tai/useTaiDock';
import { TaiDelivery } from '../../src/components/TaiDelivery';
import { __resetDeliveryBusForTests } from '../../src/components/tai/deliveryBus';
import { newTaiSession, reduceTaiSession, type TaiSessionEvent } from '../../src/utils/tai/sessionProtocol';
import { horizon, horizonFrame, __resetHorizonForTests, HORIZON_DEFAULTS } from '../../src/components/tai/horizon/horizonBus';
import { setSleepTransportForTests } from '../../src/utils/tai/sleep/client';
import { setAnalystBackingForTests, loadAnalyst } from '../../src/utils/tai/analyst/store';
import { __resetWaitingForTests } from '../../src/utils/tai/delivery/waiting';
import { proves, provesAsync, finishEvidenceSuite } from '../support/evidence';

type R = { left: number; top: number; right: number; bottom: number };
const domWindow = document.defaultView!;
Object.assign(globalThis, { HTMLElement: domWindow.HTMLElement, Element: domWindow.Element, Node: domWindow.Node });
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
const COLUMN = TAI_DOCK_SIZES[0] * TAI_RING_SCALE + 32;

/* ── Rule 1: her reading-width pages ── */
// The page ends above the window's bottom, as a short page does; the column under and beside it is what the rule decides.
const PAGE: R = { left: 0, top: 60, right: 820, bottom: 620 };
const DOWN: R = { ...PAGE, bottom: 900 };
const page = (attrs: string, at: R = PAGE) => {
  const host = document.createElement('div'); document.body.append(host);
  host.innerHTML = `<div ${attrs} data-page><p>Prose.</p></div><div class="tai-dock"></div>`;
  const el = host.querySelector('[data-page]')!;
  box(el, at); box(el.querySelector('p'), { left: at.left + 20, top: at.top + 20, right: at.right - 20, bottom: at.top + 60 });
  return { host, el, seen: () => gatherDockObstacles(document, host.querySelector('.tai-dock')!) };
};
const has = (list: R[], r: R) => list.some(h => h.left === r.left && h.top === r.top && h.right === r.right && h.bottom === r.bottom);
const look = (attrs: string, at: R = PAGE) => { const p = page(attrs, at); try { const { hard, ownerHard, soft } = p.seen(); return { hard, ownerHard, soft }; } finally { p.host.remove(); } };
const PAGES = ['class="tai-workspace" data-tai-workspace="memory"', 'class="ins-lens"'];
const PLAIN = 'class="some-other-page"';

proves({ claim: undefined as never, id: 'v68811.s5.layout.a_page_with_room_beside_it_is_hard_to_the_window_bottom_and_the_spot_is_beside_it', evidence: 'production-behavior', sourceRef: 'useTaiDock.gatherDockObstacles (BOUNDED_PAGE), taiDockPlan' }, () => {
  windowSize(1440, 900);
  for (const attrs of PAGES) {
    const o = look(attrs);
    assert.ok(has(o.hard, DOWN), `${attrs}: the page is hard from its top to the window's bottom`);
    const plan = taiDockPlan({ width: 1440, height: 900, hard: o.hard, soft: o.soft, footprint })!;
    assert.ok(!overlaps(spotRect(plan), DOWN), `${attrs}: the planned spot is off the page`);
    assert.ok(plan.left >= PAGE.right, `${attrs}: and in the free column`);
    // The same geometry without the rule (an element that is not one of her pages): she would stand on it.
    const bare = look(PLAIN), was = taiDockPlan({ width: 1440, height: 900, hard: bare.hard, soft: bare.soft, footprint })!;
    assert.ok(overlaps(spotRect(was), DOWN), 'without the rule the same window puts her on the page');
  }
});

proves({ claim: undefined as never, id: 'v68811.s5.layout.a_page_with_no_column_for_her_is_read_as_before', evidence: 'production-behavior', sourceRef: 'useTaiDock.gatherDockObstacles (BOUNDED_PAGE width test)' }, () => {
  for (const attrs of PAGES) {
    for (const free of [0, 156, Math.floor(COLUMN) - 1]) {
      windowSize(PAGE.right + free, 900);
      assert.deepEqual(look(attrs), look(PLAIN), `${attrs}, ${free} px free: the same hard, owner-hard and soft as any page`);
    }
    windowSize(PAGE.right + Math.ceil(COLUMN), 900);
    assert.ok(has(look(attrs).hard, DOWN), `${attrs}, ${Math.ceil(COLUMN)} px free: hard`);
  }
});

proves({ claim: undefined as never, id: 'v68811.s5.layout.the_page_is_never_in_owner_hard', evidence: 'production-behavior', sourceRef: 'useTaiDock.gatherDockObstacles ownerHard' }, () => {
  windowSize(1440, 900);
  for (const attrs of PAGES) {
    const o = look(attrs);
    assert.ok(has(o.hard, DOWN));
    assert.ok(!o.ownerHard.some(r => overlaps(r, PAGE)), `${attrs}: nothing owner-hard lies over the page`);
  }
});

proves({ claim: undefined as never, id: 'v68811.s5.layout.the_desk_lab_workspace_is_never_a_reading_page', evidence: 'production-behavior', sourceRef: 'useTaiDock.BOUNDED_PAGE :not([data-tai-workspace="desk-lab"])' }, () => {
  windowSize(1440, 900);
  const lab = look('class="tai-workspace" data-tai-workspace="desk-lab"');
  assert.deepEqual(lab, look(PLAIN), 'read like any page');
  assert.ok(!lab.hard.some(r => overlaps(r, PAGE)));
  assert.ok(has(look(PAGES[0]!).hard, DOWN), 'the same window with another workspace: hard');
});

/* The hook itself: where she lands, and his own Move onto the page. */
let mover: { current: TaiDockMover | null } = { current: null };
function Dock() {
  const orb = useRef<HTMLDivElement>(null), m = useRef<TaiDockMover | null>(null); mover = m;
  useTaiDock(true, true, orb, m);
  return <div className="tai-dock"><div className="tai-dock-orb" ref={orb} /></div>;
}
const mounted = async (attrs: string, body: (dock: HTMLElement, spot: () => R) => Promise<void> | void) => {
  windowSize(1440, 900); __resetTaiDockForTests(); __resetHorizonForTests();
  const p = page(attrs); p.host.querySelector('.tai-dock')!.remove();
  const bar = document.createElement('div'); bar.setAttribute('role', 'toolbar'); document.body.append(bar); box(bar, { left: 0, top: 0, right: 1440, bottom: 52 });
  const host = document.createElement('div'); document.body.append(host); const root = createRoot(host);
  try {
    await act(async () => root.render(<Dock />));
    const dock = host.querySelector('.tai-dock') as HTMLElement;
    await body(dock, () => { const size = parseFloat(dock.style.width), grow = size * (TAI_RING_SCALE - 1) / 2; return spotRect({ left: parseFloat(dock.style.left) - grow, top: parseFloat(dock.style.top) - grow, size }); });
  } finally { await act(async () => root.unmount()); host.remove(); bar.remove(); p.host.remove(); __resetTaiDockForTests(); __resetHorizonForTests(); }
};

await provesAsync({ claim: undefined as never, id: 'v68811.s5.layout.the_mounted_dock_lands_beside_the_page_and_his_own_spot_on_it_is_kept', evidence: 'production-mount', sourceRef: 'useTaiDock place(), TaiDockMover.placeAt (lastHard = ownerHard)' }, async () => {
  await mounted(PLAIN, (_, spot) => assert.ok(overlaps(spot(), DOWN), 'without the rule she lands on the page'));
  await mounted(PAGES[0]!, async (dock, spot) => {
    assert.ok(!overlaps(spot(), DOWN) && spot().left >= PAGE.right, `she lands beside it: ${JSON.stringify(spot())}`);
    assert.equal(mover.current!.canPlace(400, 20), false, 'a spot on the toolbar is refused');
    assert.equal(mover.current!.canPlace(400, 400), true, 'a spot on the page is not');
    await act(async () => { assert.equal(mover.current!.placeAt(400, 400), true); });
    assert.equal(dock.dataset.taiDockPlacement, 'owner'); assert.ok(overlaps(spot(), PAGE), 'and she stands there');
  });
});

/* ── Rule 2: the pinned rail ── */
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
finishEvidenceSuite('v6.8.8.11 s5 layout: her reading-width pages and the pinned rail');
