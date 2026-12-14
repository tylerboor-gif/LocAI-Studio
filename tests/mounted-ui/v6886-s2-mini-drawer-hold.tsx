// v6.8.8.6 session 2, Gate H (Ty, 12-05): opening Mini TIA's ideas or changes list made her jump around until it closed.
// Cause: her drawer (role="dialog") matched useTaiDock's PANES, so the dock counted it as a hard obstacle; the drawer is
// placed from her orb every frame, so she moved, it followed, she moved again. The fix: her drawer and node buttons are
// hers (TAI_MINE), never an obstacle; while her Mini drawer is open she holds her spot (taiDockHeld = 'drawer'); the
// drawer takes the side with more room that no hard obstacle blocks (miniDrawer).
// Real useTaiDock and TaiDelivery mounted together; jsdom-less layout is faked from each element's style (the dock, her
// orb, her drawer) and from a fixed rect (the obstacles). $0, no network, no clock dates.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { act, useRef } from 'react';
import { createRoot } from 'react-dom/client';
import { useTaiDock, gatherDockObstacles, drawerHolds, TAI_MINE, __resetTaiDockForTests } from '../../src/components/tai/useTaiDock';
import { TaiDelivery, miniDrawer, DRAWER_W, DRAWER_H, DRAWER_GAP, EDGE } from '../../src/components/TaiDelivery';
import { setMiniConversationOpen, __resetDeliveryBusForTests } from '../../src/components/tai/deliveryBus';
import { setAnalystBackingForTests, writeFinding, loadAnalyst } from '../../src/utils/tai/analyst/store';
import { __resetWaitingForTests } from '../../src/utils/tai/delivery/waiting';
import { setSleepTransportForTests, type SleepChange } from '../../src/utils/tai/sleep/client';
import type { Finding } from '../../src/utils/tai/analyst/finding';
import type { TaiSessionV1 } from '../../src/utils/tai/sessionProtocol';
import { proves, provesAsync, finishEvidenceSuite } from '../support/evidence';

const C = { claim: undefined as never, evidence: ['production-mount', 'production-behavior'] as Array<'production-mount' | 'production-behavior'> };
const settle = async (ms = 40) => { await act(async () => { await new Promise(r => setTimeout(r, ms)); }); };
const box = (left: number, top: number, w = 60, h = 60) => ({ left, top, right: left + w, bottom: top + h, width: w, height: h });
const change = (): SleepChange => ({ id: 'chg-1', at: 1, passId: 'p', stepId: 's', step: 'merge-duplicate', kind: 'memory-retire', memoryId: 'm2', keptId: 'm1', reason: 'The same as another memory, which stays.', text: 'Ty prefers Logic to Ableton for mixing.' });
const idea = (): Finding => ({ id: 'f-1', subject: 'cleanup', kind: 'housekeeping', code: 'stale-branch', title: 'Three old branches can go.', summary: 'They were merged weeks ago.', evidence: [{ kind: 'commit', ref: 'abc' }], createdAt: Date.now(), state: 'open', actions: ['dismiss', 'file-as-ticket'] });
const session = { sessionId: 'sess-1', state: 'listening', mode: 'qwen-apple', activeResponseId: null, turns: [] } as unknown as TaiSessionV1;

/* ── miniDrawer, pure ── */
proves({ ...C, id: 'v6886.s2.h.the_drawer_keeps_its_old_side_with_nothing_in_the_way', evidence: 'production-behavior', sourceRef: 'components/TaiDelivery.tsx miniDrawer (no hard obstacles = the old rule)' }, () => {
  const orb = box(400, 100), vw = 1000;
  const none = miniDrawer(orb, { vw }), empty = miniDrawer(orb, { vw, hard: [] }), far = miniDrawer(orb, { vw, hard: [box(0, 700, 100, 100)] });
  assert.deepEqual(none, { x: orb.right + DRAWER_GAP, y: orb.top + orb.height * 0.12, side: 'right' }, 'more room on the right: right beside the orb');
  assert.deepEqual(empty, none, 'an empty list is the same as none'); assert.deepEqual(far, none, 'an obstacle that is nowhere near the drawer changes nothing');
  const l = miniDrawer(box(800, 100), { vw }); assert.equal(l.side, 'left'); assert.equal(l.x, 800 - DRAWER_GAP - DRAWER_W, 'more room on the left: left beside the orb');
});
proves({ ...C, id: 'v6886.s2.h.the_drawer_flips_when_a_hard_obstacle_blocks_its_side', evidence: 'production-behavior', sourceRef: 'components/TaiDelivery.tsx miniDrawer (hard)' }, () => {
  const orb = box(400, 100), vw = 1000, y = orb.top + orb.height * 0.12;
  const blockRight = { left: 520, top: y, right: 640, bottom: y + 60 };
  const d = miniDrawer(orb, { vw, hard: [blockRight] });
  assert.equal(d.side, 'left', 'the roomy right side is blocked and the left fits: she flips'); assert.equal(d.x, orb.left - DRAWER_GAP - DRAWER_W); assert.equal(d.y, y);
  const l = miniDrawer(box(500, 100), { vw: 1000, hard: [{ left: 100, top: y, right: 200, bottom: y + 50 }] });
  assert.equal(l.side, 'right', 'the roomy side is the left here and it is blocked: she flips to the right');
  assert.equal(miniDrawer(orb, { vw, hard: [{ left: 520, top: y + DRAWER_H + 5, right: 640, bottom: y + DRAWER_H + 50 }] }).side, 'right', 'an obstacle below the drawer\'s height does not block it');
  assert.equal(miniDrawer(orb, { vw, drawerH: 20, hard: [{ left: 520, top: y + 40, right: 640, bottom: y + 90 }] }).side, 'right', 'drawerH is honoured');
});
proves({ ...C, id: 'v6886.s2.h.neither_side_fits_the_roomy_side_is_clamped_as_before', evidence: 'production-behavior', sourceRef: 'components/TaiDelivery.tsx miniDrawer (no room)' }, () => {
  const tight = box(100, 100), hard = [{ left: 0, top: 0, right: 400, bottom: 800 }];
  const old = miniDrawer(tight, { vw: 400 });
  assert.equal(old.side, 'right'); assert.equal(old.x, 400 - EDGE - DRAWER_W, 'clamped inside the screen (the old behaviour)');
  assert.deepEqual(miniDrawer(tight, { vw: 400, hard }), old, 'neither side fits: the obstacles change nothing, the roomy side is clamped');
  const orb = box(400, 100), y = orb.top + orb.height * 0.12, both = [{ left: 470, top: y, right: 600, bottom: y + 50 }, { left: 40, top: y, right: 390, bottom: y + 50 }];
  const b = miniDrawer(orb, { vw: 1000, hard: both }); assert.equal(b.side, 'right', 'both sides fit but both are blocked: she keeps the roomy side'); assert.equal(b.x, orb.right + DRAWER_GAP);
});

/* ── gatherDockObstacles and drawerHolds ── */
type R = { left: number; top: number; right: number; bottom: number };
const g = globalThis as unknown as { getComputedStyle?: unknown; innerWidth: number; innerHeight: number };
const rectOfBox = (r: R) => ({ ...r, x: r.left, y: r.top, width: r.right - r.left, height: r.bottom - r.top, toJSON() {} }) as DOMRect;
const fix = (el: Element, r: R) => { (el as HTMLElement).getBoundingClientRect = () => rectOfBox(r); };
proves({ ...C, id: 'v6886.s2.h.her_drawer_and_nodes_are_not_obstacles', evidence: 'production-behavior', sourceRef: 'useTaiDock.gatherDockObstacles mine / TAI_MINE / drawerHolds' }, () => {
  const old = g.getComputedStyle; g.getComputedStyle = () => ({ display: 'block', visibility: 'visible' }); g.innerWidth = 1440; g.innerHeight = 900;
  const root = document.createElement('div'); document.body.append(root);
  try {
    root.innerHTML = '<div class="tai-dock"></div><div data-tai-avoid id="bar"></div><div class="tai-drawer" data-tai-drawer data-anchor="mini" role="dialog"></div><button data-tai-open-node="ideas" role="toolbar" id="node"></button><div role="dialog" id="other"></div>';
    const dock = root.querySelector('.tai-dock')!; fix(dock, { left: 1000, top: 600, right: 1164, bottom: 800 });
    fix(root.querySelector('#bar')!, { left: 200, top: 800, right: 900, bottom: 880 }); fix(root.querySelector('[data-tai-drawer]')!, { left: 1000, top: 500, right: 1340, bottom: 900 });
    fix(root.querySelector('#node')!, { left: 1100, top: 100, right: 1140, bottom: 140 }); fix(root.querySelector('#other')!, { left: 20, top: 300, right: 300, bottom: 500 });
    const o = gatherDockObstacles(document, dock), has = (r: R) => o.hard.some(h => h.left <= r.left && h.top <= r.top && h.right >= r.right && h.bottom >= r.bottom);
    assert.ok(has({ left: 200, top: 800, right: 900, bottom: 880 }), 'a [data-tai-avoid] composer is still hard');
    assert.ok(has({ left: 20, top: 300, right: 300, bottom: 500 }), 'any other role="dialog" is still hard');
    assert.ok(!has({ left: 1000, top: 500, right: 1340, bottom: 900 }), 'her own drawer is not hard (before Gate H it matched [role="dialog"] and was: she moved, it followed, she moved again)');
    assert.ok(!has({ left: 1100, top: 100, right: 1140, bottom: 140 }), 'her [data-tai-open-node] buttons are not hard (the fixture gives the node role=toolbar, which is hard on its own; before Gate H the dock counted it)');
    assert.ok(TAI_MINE.includes('[data-tai-open-node]') && TAI_MINE.includes('.tai-drawer'), 'TAI_MINE names the drawer and the nodes');
    assert.equal(drawerHolds(document), true, 'her Mini drawer is open');
    root.querySelector('[data-tai-drawer]')!.setAttribute('data-anchor', 'ring'); assert.equal(drawerHolds(document), false, 'the stage popover does not hold the Mini dock');
    root.querySelector('[data-tai-drawer]')!.remove(); assert.equal(drawerHolds(document), false, 'closed: not holding');
  } finally { root.remove(); g.getComputedStyle = old; }
});

/* ── the dock and the drawer, mounted together ── */
function Dock() {
  const ref = useRef<HTMLDivElement | null>(null);
  useTaiDock(true, true, ref);
  return <div className="tai-dock" data-tai-dock style={{ position: 'fixed' }}><div className="tai-dock-orb" ref={ref} /><div className="tai-dock-actions" /></div>;
}
const spot = (dock: HTMLElement) => `${dock.style.left}|${dock.style.top}|${dock.style.width}|${dock.dataset.taiDockPlacement}|${dock.dataset.taiDockPlacements}|${dock.dataset.taiDockMoved}|${dock.dataset.taiDockSize}`;
const geometry = (dock: HTMLElement) => `${dock.style.left}|${dock.style.top}|${dock.style.width}`;
await provesAsync({ ...C, id: 'v6886.s2.h.she_holds_her_spot_while_her_drawer_is_open_and_places_again_when_it_closes', sourceRef: 'useTaiDock.place (drawerHolds) + TaiDelivery drawer; the dock held attribute' }, async () => {
  let saved: string | null = null;
  setAnalystBackingForTests({ load: async () => saved, save: async t => { saved = t; } });
  await loadAnalyst(); await writeFinding(idea());
  setSleepTransportForTests(async (url) => String(url).includes('/changes') ? new Response(JSON.stringify({ changes: [change()] })) : new Response(JSON.stringify({ ok: true })));
  __resetTaiDockForTests(); __resetDeliveryBusForTests(); setMiniConversationOpen(false); __resetWaitingForTests();
  const oldCss = g.getComputedStyle; g.getComputedStyle = () => ({ display: 'block', visibility: 'visible', opacity: '1', getPropertyValue: () => '' }); g.innerWidth = 1440; g.innerHeight = 900;
  // Layout is faked: the dock and her orb sit where the dock's style says; her drawer where its style says; the rest are fixed.
  const px = (v: string, d = 0) => parseFloat(v) || d;
  const proto = Object.getPrototypeOf(document.createElement('div')) as { getBoundingClientRect: () => DOMRect }, protoHad = Object.getOwnPropertyDescriptor(proto, 'getBoundingClientRect');
  const drawerBox = (el: HTMLElement) => ({ left: px(el.style.left), top: px(el.style.top), right: px(el.style.left) + DRAWER_W, bottom: px(el.style.top) + DRAWER_H });
  const dockBox = (): R => { const d = document.querySelector<HTMLElement>('.tai-dock')!, w = px(d.style.width, 164); return { left: px(d.style.left, 1100), top: px(d.style.top, 520), right: px(d.style.left, 1100) + w, bottom: px(d.style.top, 520) + w }; };
  const sizes = ['offsetHeight', 'offsetWidth'] as const, sizeHad = sizes.map(k => Object.getOwnPropertyDescriptor(proto, k));
  Object.defineProperties(proto, { offsetHeight: { configurable: true, get: () => 120 }, offsetWidth: { configurable: true, get: () => 200 } });
  Object.defineProperty(proto, 'getBoundingClientRect', { configurable: true, writable: true, value: function (this: HTMLElement) {
    const cls = this.className ?? '';
    if (typeof cls === 'string' && (cls.includes('tai-dock-orb') || cls.split(' ').includes('tai-dock'))) return rectOfBox(dockBox());
    if (typeof cls === 'string' && cls.includes('tai-drawer')) return rectOfBox(drawerBox(this));
    return rectOfBox({ left: 0, top: 0, right: 0, bottom: 0 });
  } });
  const host = document.createElement('div'); host.className = 'main-content'; document.body.append(host);
  // A hard obstacle beside her: a composer along the bottom (it forces her place), tagged the way every space's composer is.
  const bar = document.createElement('div'); bar.setAttribute('data-tai-avoid', ''); fix(bar, { left: 200, top: 800, right: 1000, bottom: 880 }); document.body.append(bar);
  const root = createRoot(host);
  const win = window as unknown as { dispatchEvent(e: Event): boolean }, ev = (t: string) => new Event(t);
  const passes = async () => { for (let i = 0; i < 4; i++) { await act(async () => { win.dispatchEvent(ev('resize')); }); await settle(30); } };
  try {
    await act(async () => root.render(<><Dock /><TaiDelivery session={session} firstReadMs={0} /></>)); await settle(120);
    const dock = document.querySelector<HTMLElement>('.tai-dock')!;
    assert.ok(dock.dataset.taiDockPlacements, 'she placed herself when she first appeared'); assert.equal(dock.dataset.taiDockHeld, undefined, 'not holding with no drawer');
    await passes(); const before = geometry(dock), beforeAll = spot(dock);
    assert.ok(parseFloat(dock.style.left) >= 0 && parseFloat(dock.style.top) >= 0, `she has a spot (${before})`);
    for (const kind of ['ideas', 'changes'] as const) {
      const node = document.querySelector<HTMLButtonElement>(`[data-tai-open-node="${kind}"]`);
      assert.ok(node, `the ${kind} node is there`);
      await act(async () => node!.click()); await settle(60);
      const drawer = document.querySelector<HTMLElement>('[data-tai-drawer]')!;
      assert.ok(drawer && drawer.dataset.anchor === 'mini' && drawer.dataset.taiDrawerList === kind, `the ${kind} drawer is open beside Mini TIA`);
      // The drawer overlaps her footprint (the fault's setup: her ring + actions are wider than the orb, the drawer is 10 px from it).
      const db = drawerBox(drawer), dk = dockBox(), fp = { left: dk.left - 20, right: dk.right + 20, top: dk.top, bottom: dk.bottom + 60 };
      assert.ok(db.left < fp.right && db.right > fp.left && db.top < fp.bottom && db.bottom > fp.top, `the open ${kind} drawer overlaps her footprint, which is what made old code treat it as an obstacle and move her`);
      for (let i = 0; i < 4; i++) {
        await act(async () => { win.dispatchEvent(ev('resize')); }); await settle(30);
        assert.equal(geometry(dock), before, `${kind}: her spot (left|top|width) is unchanged on placement pass ${i + 1} while the drawer is open (old code: the drawer was a hard obstacle, so she moved and it followed)`);
      }
      assert.equal(dock.dataset.taiDockHeld, 'drawer', `${kind}: taiDockHeld is 'drawer' while it is open`);
      const held = spot(dock);
      await passes(); assert.equal(spot(dock), held, `${kind}: no placement ran or moved her across more passes`);
      // Closing: the node again (as Ty does), then placement resumes.
      await act(async () => node!.click()); await settle(60);
      assert.equal(document.querySelector('[data-tai-drawer]'), null, `${kind}: closed`);
      await act(async () => { win.dispatchEvent(ev('resize')); }); await settle(60);
      assert.equal(dock.dataset.taiDockHeld, undefined, `${kind}: after closing, she is no longer holding`);
      assert.equal(geometry(dock), before, `${kind}: nothing claimed her spot, so she is where she was`);
      assert.ok(Number(dock.dataset.taiDockPlacements) > Number(beforeAll.split('|')[4]), `${kind}: placement ran again after the drawer closed`);
    }
  } finally {
    await act(async () => root.unmount()); host.remove(); bar.remove();
    if (protoHad) Object.defineProperty(proto, 'getBoundingClientRect', protoHad); else delete (proto as Partial<typeof proto>).getBoundingClientRect;
    sizes.forEach((k, i) => { const d = sizeHad[i]; if (d) Object.defineProperty(proto, k, d); else delete (proto as unknown as Record<string, unknown>)[k]; });
    g.getComputedStyle = oldCss; setSleepTransportForTests(null); setAnalystBackingForTests(null); __resetWaitingForTests(); __resetDeliveryBusForTests(); __resetTaiDockForTests();
  }
});

finishEvidenceSuite('v6.8.8.6 session 2 Gate H — Mini TIA holds her spot while her drawer is open; the drawer picks a clear side');
