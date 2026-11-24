// v6.8.8.1 Gate D (D3), mounted: the three tickers of a 3D copy (ShapeTickers) on the real stage state.
//   they are there only for a 3D copy; each is a slider whose reading is the stage's one orientation (a hand's turn moves them
//   as well as a key); the arrow keys step them (Shift: ten degrees) and write through the stage, yaw and pitch stopping at ±45;
//   each registers a pointing zone where it is drawn; a fingertip held on one engages it, slides it and lets go, the value kept;
//   they go with the copy to the shelf and come back showing what they showed. The 3D drawing itself (WebGL) is not mounted.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { createHash } from 'node:crypto';
import { act, useSyncExternalStore } from 'react';
import { createRoot } from 'react-dom/client';
import { ReplicaPanel } from '../../src/components/desklab/ReplicaLayer';
import { ShapeTickers, tickerLayout } from '../../src/components/desklab/ShapeTickers';
import { ReplicaStage, type ReplicaStageDeps } from '../../src/utils/tai/senses/replicaStage';
import { PointZones } from '../../src/utils/tai/senses/pointZones';
import { HOVER_MS } from '../../src/utils/tai/senses/replicaGestures';
import { positionOf } from '../../src/utils/tai/senses/shapeOrientation';
import { fixtureCutoutPng } from '../../scripts/tai-native/fixture-senses.mjs';
import { pngDataUri, type LiftResult } from '../../src/utils/tai/senses/objectLift';
import { provesAsync, finishEvidenceSuite } from '../support/evidence';

const domWindow = document.defaultView!;
Object.assign(globalThis, { HTMLElement: domWindow.HTMLElement, Element: domWindow.Element, Node: domWindow.Node });
const C = { claim: 'v6881.gate_d' as never, evidence: ['production-mount', 'production-behavior'] as Array<'production-mount' | 'production-behavior'> };
const A = 16 / 9, STAGE_W = 1600, STAGE_H = 900;
const settle = (ms = 20) => new Promise(r => setTimeout(r, ms));

// jsdom lays nothing out: the stage is 1600 × 900 and anything else sits where its percent style says.
const proto = domWindow.HTMLElement.prototype as unknown as { getBoundingClientRect: () => unknown };
const realRect = proto.getBoundingClientRect;
proto.getBoundingClientRect = function (this: HTMLElement) {
  const n = (v: string) => parseFloat(v) / 100;
  if (this.hasAttribute('data-desk-overlay')) return { left: 0, top: 0, width: STAGE_W, height: STAGE_H, right: STAGE_W, bottom: STAGE_H, x: 0, y: 0 };
  const left = n(this.style.left) * STAGE_W, top = n(this.style.top) * STAGE_H, width = n(this.style.width) * STAGE_W, height = n(this.style.height) * STAGE_H;
  return { left, top, width, height, right: left + width, bottom: top + height, x: left, y: top };
};

let made = 0, clock = 1_000;
const found = (): LiftResult => { const png = new Uint8Array(fixtureCutoutPng(48, 32, ++made)); return { found: true, png, dataUri: pngDataUri(png), sha256: createHash('sha256').update(png).digest('hex'), width: 48, height: 32, bytes: png.length, box: { x: 0.4, y: 0.4, w: 0.2, h: 0.2 }, analyzeMs: 1, stillWidth: 1920, stillHeight: 1080, hands: 0, stillMs: 0, totalMs: 1, warm: false, camera: 'desk-memory' }; };
const liftable = (n: number) => ({ number: n, pictureId: 100 + n, box: { x: 0.4, y: 0.4, w: 0.2, h: 0.2 }, name: null as string | null });
function newStage() {
  const deps: ReplicaStageDeps = { lift: async () => found(), now: () => clock, momentMs: 2, scanStatus: async () => ({ installed: true, compiled: true, running: false, message: null }),
    scan: async () => ({ ok: true, file: `scan-${String(made).padStart(16, '0')}.ply`, bytes: 1000, gaussians: 50, wallMs: 1, compiledNow: false, scannedAt: 1 }) };
  const stage = new ReplicaStage(deps); stage.runStarted('desk', null); return stage;
}
const orient = (stage: ReplicaStage) => { const sh = stage.state().stage?.shape; return sh?.phase === 'ready' ? sh.orientation : null; };

function Harness({ stage, zones, pinned = false }: { stage: ReplicaStage; zones: PointZones; pinned?: boolean }) {
  const s = useSyncExternalStore(stage.subscribe, stage.state, stage.state);
  return <div data-desk-overlay style={{ position: 'relative' }}>{s.stage && <ShapeTickers stage={stage} rep={s.stage} expanded={s.expanded} zones={zones} aspect={A} pinned={pinned} />}</div>;
}
async function mount(stage: ReplicaStage, zones = new PointZones(), pinned = false) {
  const host = document.createElement('div'); document.body.append(host); const root = createRoot(host);
  await act(async () => { root.render(<Harness stage={stage} zones={zones} pinned={pinned} />); await settle(); });
  const el = (k: 'yaw' | 'pitch' | 'roll') => host.querySelector(`[data-shape-ticker="${k}"]`) as HTMLElement | null;
  const value = (k: 'yaw' | 'pitch' | 'roll') => Number(el(k)!.getAttribute('data-shape-ticker-value'));
  const key = async (k: 'yaw' | 'pitch' | 'roll', name: string, shift = false) => { await act(async () => { const e = document.createEvent('Event') as Event & { key: string; shiftKey: boolean }; e.initEvent('keydown', true, true); Object.defineProperty(e, 'key', { value: name }); Object.defineProperty(e, 'shiftKey', { value: shift }); el(k)!.dispatchEvent(e); await settle(2); }); };
  const act2 = async (fn: () => void | Promise<void>) => { await act(async () => { await fn(); await settle(5); }); };
  return { host, el, value, key, act2, zones, unmount: async () => { await act(async () => root.unmount()); host.remove(); } };
}
async function threeD(stage: ReplicaStage) { assert.equal(await stage.liftObject(liftable(1), 'button', { mirror: false }), 'lifted'); assert.equal(await stage.scan(), 'ready'); return stage.state().stage!; }

await provesAsync({ ...C, id: 'v6881.d3.the_three_tickers_are_there_only_for_a_3d_copy_and_read_its_orientation', sourceRef: 'ShapeTickers: null unless rep.shape.phase ready; three role=slider with data-shape-ticker, -value, -engaged' }, async () => {
  const stage = newStage(), M = await mount(stage);
  assert.equal(M.host.querySelectorAll('[data-shape-ticker]').length, 0, 'nothing on an empty stage');
  await M.act2(async () => { await stage.liftObject(liftable(1), 'button', { mirror: false }); });
  assert.ok(stage.state().stage && !stage.state().stage!.shape);
  assert.equal(M.host.querySelectorAll('[data-shape-ticker]').length, 0, 'a photo copy has no tickers'); assert.equal(M.host.querySelector('[data-shape-tickers]'), null);
  await M.act2(async () => { assert.equal(await stage.scan(), 'ready'); });
  const sliders = [...M.host.querySelectorAll('[role="slider"]')]; assert.equal(sliders.length, 3);
  assert.deepEqual(sliders.map(s => s.getAttribute('data-shape-ticker')).sort(), ['pitch', 'roll', 'yaw']);
  for (const k of ['yaw', 'pitch', 'roll'] as const) { assert.equal(M.value(k), 0); assert.equal(M.el(k)!.getAttribute('data-shape-ticker-engaged'), 'no'); assert.ok(M.el(k)!.getAttribute('aria-label')); assert.equal(M.el(k)!.getAttribute('tabindex'), '0'); }
  assert.equal(M.el('yaw')!.getAttribute('aria-valuemin'), '-45'); assert.equal(M.el('yaw')!.getAttribute('aria-valuemax'), '45'); assert.equal(M.el('roll')!.getAttribute('aria-valuemin'), '-180');
  // what the stage says is what they say
  await M.act2(() => { stage.setOrientation(stage.state().stage!.id, { yaw: -12, pitch: 7, roll: 150 }); });
  assert.deepEqual([M.value('yaw'), M.value('pitch'), M.value('roll')], [-12, 7, 150]);
  assert.equal(M.el('yaw')!.getAttribute('aria-valuetext'), '−12°'); assert.equal(M.el('roll')!.getAttribute('aria-valuetext'), '150°');
  assert.match(M.el('pitch')!.textContent ?? '', /7°/, 'the reading is drawn in degrees');
  // the copy letting go takes them away
  await M.act2(() => { stage.dismiss(stage.state().stage!.id); });
  assert.equal(M.host.querySelectorAll('[data-shape-ticker]').length, 0);
  await M.unmount();
});

await provesAsync({ ...C, id: 'v6881.d3.arrow_keys_step_the_tickers_through_the_stage_shift_ten_and_yaw_and_pitch_stop_at_45', sourceRef: 'ShapeTickers Bar/Wheel onKeyDown → stage.setOrientation(by ticker): yaw Left/Right, pitch Up/Down, roll Left/Right or Up/Down; clampOrientation' }, async () => {
  const stage = newStage(); await threeD(stage); const M = await mount(stage);
  for (let i = 0; i < 3; i++) await M.key('yaw', 'ArrowRight'); assert.equal(M.value('yaw'), 3); assert.equal(orient(stage)!.yaw, 3, 'written through the stage');
  await M.key('yaw', 'ArrowLeft'); assert.equal(M.value('yaw'), 2);
  await M.key('yaw', 'ArrowRight', true); assert.equal(M.value('yaw'), 12, 'Shift: ten');
  await M.key('yaw', 'ArrowUp'); await M.key('yaw', 'ArrowDown'); assert.equal(M.value('yaw'), 12, 'up and down are not yaw');
  for (let i = 0; i < 6; i++) await M.key('yaw', 'ArrowRight', true); assert.equal(M.value('yaw'), 45, 'stopped at +45'); assert.equal(orient(stage)!.yaw, 45);
  await M.key('yaw', 'ArrowRight'); assert.equal(M.value('yaw'), 45, 'no wrap');
  for (let i = 0; i < 10; i++) await M.key('yaw', 'ArrowLeft', true); assert.equal(M.value('yaw'), -45, 'and −45');
  await M.key('pitch', 'ArrowUp'); await M.key('pitch', 'ArrowUp'); assert.equal(M.value('pitch'), 2); await M.key('pitch', 'ArrowDown', true); assert.equal(M.value('pitch'), -8);
  await M.key('pitch', 'ArrowLeft'); await M.key('pitch', 'ArrowRight'); assert.equal(M.value('pitch'), -8, 'left and right are not pitch');
  for (let i = 0; i < 6; i++) await M.key('pitch', 'ArrowUp', true); assert.equal(M.value('pitch'), 45); for (let i = 0; i < 12; i++) await M.key('pitch', 'ArrowDown', true); assert.equal(M.value('pitch'), -45);
  assert.deepEqual([orient(stage)!.yaw, orient(stage)!.pitch], [-45, -45]);
  await M.key('roll', 'ArrowRight'); await M.key('roll', 'ArrowUp'); assert.equal(M.value('roll'), 2); await M.key('roll', 'ArrowLeft'); await M.key('roll', 'ArrowDown', true); assert.equal(M.value('roll'), -9);
  await M.act2(() => { stage.setOrientation(stage.state().stage!.id, { roll: 175 }); }); await M.key('roll', 'ArrowRight', true); assert.equal(M.value('roll'), -175, 'roll is free: past 180 it comes round');
  await M.key('roll', 'ArrowLeft', true); assert.equal(M.value('roll'), 175);
  await M.key('yaw', 'Enter'); await M.key('yaw', 'a'); assert.equal(M.value('yaw'), -45, 'other keys do nothing');
  assert.equal(stage.state().stage!.rotation, 0, 'the picture was never turned in its plane');
  await M.unmount();
});

await provesAsync({ ...C, id: 'v6881.d3.a_hands_turn_moves_the_yaw_and_roll_tickers', sourceRef: 'ReplicaStage.apply(rotate by gesture, with and without twoHands) → setOrientation → ShapeTickers re-read' }, async () => {
  const stage = newStage(); await threeD(stage); const M = await mount(stage);
  await M.act2(() => { stage.apply({ type: 'rotate', degrees: 15 }, 'gesture'); stage.apply({ type: 'rotate', degrees: 10 }, 'gesture'); }); assert.equal(M.value('yaw'), 25, 'a one-hand twist moves the yaw ticker'); assert.equal(M.value('roll'), 0);
  await M.act2(() => { stage.apply({ type: 'rotate', degrees: 40, twoHands: true }, 'gesture'); }); assert.equal(M.value('roll'), 40, 'a two-hand turn moves the roll ticker'); assert.equal(M.value('yaw'), 25);
  await M.act2(() => { stage.apply({ type: 'rotate', degrees: 100 }, 'gesture'); }); assert.equal(M.value('yaw'), 45, 'a hand turn stops at the limit, and so does the ticker');
  assert.equal(M.value('pitch'), 0, 'no hand turn touches pitch');
  await M.unmount();
});

await provesAsync({ ...C, id: 'v6881.d3.each_ticker_is_a_pointing_zone_where_it_is_drawn_engages_after_the_hold_slides_clamps_and_releases', sourceRef: 'usePointZone ids ticker-yaw / ticker-pitch / ticker-roll, slide, holdMs HOVER_MS; the zone’s rect is the drawn bar; data-shape-ticker-engaged' }, async () => {
  const stage = newStage(), rep = await threeD(stage), zones = new PointZones(), M = await mount(stage, zones), L = tickerLayout(rep, false, A);
  for (const k of ['yaw', 'pitch', 'roll']) assert.equal(zones.has(`ticker-${k}`), true, `${k}: a zone is registered`);
  const mid = (r: { x: number; y: number; w: number; h: number }) => ({ x: r.x + r.w / 2, y: r.y + r.h / 2 });
  let now = 0; const tick = async (tips: Array<{ x: number; y: number } | null>, dt = 50) => { now += dt; await M.act2(() => { zones.frame(tips, now); }); };
  // a finger in empty space claims nothing; on the yaw bar it engages only after the hold
  await tick([{ x: 0.99, y: 0.5 }]); assert.equal(zones.state().active, null);
  const yawAt = (t: number) => ({ x: L.yaw.x + L.yaw.w * t, y: L.yaw.y + L.yaw.h / 2 });
  await tick([yawAt(0.5)]); await tick([yawAt(0.5)], HOVER_MS - 100); assert.equal(M.el('yaw')!.getAttribute('data-shape-ticker-engaged'), 'no', 'resting on it for less than the hold');
  await tick([yawAt(0.5)], 120); assert.equal(M.el('yaw')!.getAttribute('data-shape-ticker-engaged'), 'yes', 'engaged after the hold'); assert.equal(M.el('pitch')!.getAttribute('data-shape-ticker-engaged'), 'no');
  assert.ok(M.el('yaw')!.className.includes('is-engaged'));
  // the tip's place along the bar is the angle: the bar is ±180°, the live range ±45°
  await tick([yawAt(positionOf(30))]); assert.ok(Math.abs(M.value('yaw') - 30) <= 1, `slid to 30° (${M.value('yaw')})`); assert.ok(Math.abs(orient(stage)!.yaw - 30) <= 1);
  await tick([yawAt(positionOf(-25))]); assert.ok(Math.abs(M.value('yaw') + 25) <= 1);
  await tick([yawAt(1)]); assert.equal(M.value('yaw'), 45, 'past the live range: the limit'); await tick([yawAt(0)]); assert.equal(M.value('yaw'), -45);
  // let go: it is no longer engaged and the value stays
  await tick([{ x: 0.5, y: 0.01 }]); assert.equal(M.el('yaw')!.getAttribute('data-shape-ticker-engaged'), 'no'); assert.equal(M.value('yaw'), -45); assert.equal(orient(stage)!.yaw, -45);
  await tick([], 600); assert.equal(M.value('yaw'), -45, 'kept');
  // pitch (the top of its bar is up) and roll (the wheel's angle) the same way
  const pAt = (t: number) => ({ x: L.pitch.x + L.pitch.w / 2, y: L.pitch.y + L.pitch.h * t });
  await tick([pAt(0.5)]); await tick([pAt(0.5)], HOVER_MS + 20); assert.equal(M.el('pitch')!.getAttribute('data-shape-ticker-engaged'), 'yes');
  await tick([pAt(1 - positionOf(20))]); assert.ok(Math.abs(M.value('pitch') - 20) <= 1, `pitch ${M.value('pitch')}`); await tick([pAt(0)]); assert.equal(M.value('pitch'), 45); await tick([pAt(1)]); assert.equal(M.value('pitch'), -45);
  await tick([], 50); assert.equal(M.el('pitch')!.getAttribute('data-shape-ticker-engaged'), 'no'); assert.equal(M.value('pitch'), -45); assert.equal(M.value('yaw'), -45, 'yaw as it was left');
  const c = mid(L.roll); await tick([c]); await tick([c], HOVER_MS + 20); assert.equal(M.el('roll')!.getAttribute('data-shape-ticker-engaged'), 'yes');
  await tick([{ x: L.roll.x + L.roll.w * 0.95, y: c.y }]); assert.equal(M.value('roll'), 90, 'the wheel’s right is 90°'); await tick([{ x: c.x, y: L.roll.y + L.roll.h * 0.95 }]); assert.equal(Math.abs(M.value('roll')), 180, 'and its bottom is half way round');
  await tick([], 50); assert.equal(M.el('roll')!.getAttribute('data-shape-ticker-engaged'), 'no');
  await M.unmount();
  for (const k of ['yaw', 'pitch', 'roll']) assert.equal(zones.has(`ticker-${k}`), false, `${k}: its zone goes when it goes`);
});

await provesAsync({ ...C, id: 'v6881.d3.each_tickers_registered_zone_is_its_drawn_rect_and_the_whole_roll_square_is_the_roll_hit_zone', sourceRef: 'usePointZone measures the drawn element against data-desk-overlay: ticker-yaw / -pitch / -roll zone rect = the element’s rect; a fingertip at any corner of the roll square engages it' }, async () => {
  const stage = newStage(); await threeD(stage);
  const zones = new PointZones(), seen = new Map<string, { x: number; y: number; w: number; h: number }>(), setZone = zones.setZone.bind(zones);
  zones.setZone = (id, z) => { if (z) seen.set(id, z.rect); else seen.delete(id); setZone(id, z); };
  const M = await mount(stage, zones);
  const drawn = (k: 'yaw' | 'pitch' | 'roll') => { const r = M.el(k)!.getBoundingClientRect() as { left: number; top: number; width: number; height: number }; return { x: r.left / STAGE_W, y: r.top / STAGE_H, w: r.width / STAGE_W, h: r.height / STAGE_H }; };
  for (const k of ['yaw', 'pitch', 'roll'] as const) { const z = seen.get(`ticker-${k}`)!, d = drawn(k); assert.ok(z, `${k}: registered`); for (const f of ['x', 'y', 'w', 'h'] as const) assert.ok(Math.abs(z[f] - d[f]) < 1e-9, `${k}.${f}: zone ${z[f]} vs drawn ${d[f]}`); }
  const roll = drawn('roll'); assert.ok(Math.abs(roll.w * STAGE_W - roll.h * STAGE_H) < 1, 'the roll wheel is drawn square');
  // the whole square works: a fingertip near each corner (not just the round part) engages it
  let now = 0; const tick = async (tips: Array<{ x: number; y: number } | null>, dt = 50) => { now += dt; await M.act2(() => { zones.frame(tips, now); }); };
  const e = 0.03;
  for (const [fx, fy] of [[e, e], [1 - e, e], [e, 1 - e], [1 - e, 1 - e]] as const) {
    const tip = { x: roll.x + roll.w * fx, y: roll.y + roll.h * fy };
    await tick([tip]); await tick([tip], HOVER_MS + 20);
    assert.equal(M.el('roll')!.getAttribute('data-shape-ticker-engaged'), 'yes', `engaged from the corner (${fx}, ${fy}) of the square`);
    await tick([], 50); assert.equal(M.el('roll')!.getAttribute('data-shape-ticker-engaged'), 'no');
  }
  // just outside the square it does not
  const out = { x: roll.x - 0.01, y: roll.y + roll.h / 2 }; await tick([out]); await tick([out], HOVER_MS + 20);
  assert.equal(M.el('roll')!.getAttribute('data-shape-ticker-engaged'), 'no', 'a fingertip outside the square engages nothing');
  await M.unmount();
});

await provesAsync({ ...C, id: 'v6881.d3.the_tickers_and_their_values_go_to_the_shelf_with_the_copy_and_come_back_unchanged_and_follow_it_when_enlarged', sourceRef: 'ShapeTickers with ReplicaStage dock / undock / expand / collapse: zones removed while docked; rects follow the copy' }, async () => {
  const stage = newStage(), rep = await threeD(stage), zones = new PointZones(), M = await mount(stage, zones);
  await M.act2(() => { stage.setOrientation(rep.id, { yaw: 31, pitch: -12, roll: -100 }); });
  await M.act2(() => { stage.dock(); }); assert.equal(M.host.querySelectorAll('[data-shape-ticker]').length, 0, 'no tickers for a copy on the shelf'); assert.equal(zones.has('ticker-yaw'), false);
  await M.act2(() => { stage.undock(rep.id); });
  assert.deepEqual([M.value('yaw'), M.value('pitch'), M.value('roll')], [31, -12, -100], 'back as it was'); assert.equal(zones.has('ticker-roll'), true);
  const before = M.el('yaw')!.style.top;
  await M.act2(() => { stage.apply({ type: 'move', dx: 0, dy: -0.2 }); }); assert.notEqual(M.el('yaw')!.style.top, before, 'the bar follows the copy');
  await M.act2(() => { stage.expand(); }); assert.equal(stage.state().expanded, true); assert.deepEqual([M.value('yaw'), M.value('pitch'), M.value('roll')], [31, -12, -100], 'enlarged: the same values');
  const L = tickerLayout(stage.state().stage!, true, A); assert.equal(M.el('yaw')!.style.left, `${Math.round(L.yaw.x * 10000) / 100}%`, 'drawn where the layout puts it for an enlarged copy');
  await M.act2(() => { stage.collapse(); stage.resetSize(); }); assert.deepEqual([M.value('yaw'), M.value('pitch'), M.value('roll')], [31, -12, -100], 'shrunk and Normal size: the same values');
  await M.unmount();
});

await provesAsync({ ...C, id: 'v6881.d2.the_panel_of_a_3d_copy_has_no_flip_and_a_photo_copys_still_has_one', sourceRef: 'ReplicaPanel: data-replica-flip only when rep.shape.phase is not ready' }, async () => {
  const stage = newStage(); await stage.liftObject(liftable(1), 'button', { mirror: false });
  const host = document.createElement('div'); document.body.append(host); const root = createRoot(host);
  await act(async () => { root.render(<ReplicaPanel stage={stage} onSelectAnother={() => undefined} />); await settle(); });
  assert.ok(host.querySelector('[data-replica-flip]'), 'a photo copy can be flipped'); assert.ok(host.querySelector('[data-replica-scan]'));
  await act(async () => { assert.equal(await stage.scan(), 'ready'); await settle(); });
  assert.equal(host.querySelector('[data-replica-flip]'), null, 'a 3D copy has no Flip'); assert.equal(host.querySelector('[data-replica-turn-over]'), null, 'and no Turn over');
  assert.ok(host.querySelector('[data-replica-dock]') && host.querySelector('[data-replica-enlarge]'), 'the rest of the panel is there');
  await act(async () => { root.unmount(); }); host.remove();
});

await provesAsync({ ...C, id: 'v6881.recheck.pinned_tickers_stay_put_when_the_copy_moves_and_are_placed_again_when_enlarged', sourceRef: 'ShapeTickers pinned → pinnedLayout holds the layout for `${rep.id}:stage|enlarged`; data-shape-tickers-pinned; ReplicaStage.apply(move), expand' }, async () => {
  const stage = newStage(); await threeD(stage); const M = await mount(stage, new PointZones(), true);
  const rects = () => (['yaw', 'pitch', 'roll'] as const).map(k => { const st = M.el(k)!.style; return `${st.left},${st.top}`; });
  const wrap = () => M.host.querySelector('[data-shape-tickers]')!.getAttribute('data-shape-tickers-pinned');
  assert.equal(wrap(), 'yes'); const placed = rects(), placed2 = [M.el('roll')!.style.width, M.el('roll')!.style.height];
  const copyAt = stage.state().stage!.y; await M.act2(() => { stage.apply({ type: 'move', dx: 0, dy: -0.2 }); }); assert.notEqual(stage.state().stage!.y, copyAt, 'the copy moved');
  assert.deepEqual(rects(), placed, 'pinned: the three tickers did not follow the copy'); assert.equal(wrap(), 'yes');
  assert.deepEqual(rects()[2], placed[2], 'the roll wheel is held too'); assert.deepEqual([M.el('roll')!.style.width, M.el('roll')!.style.height], [placed2[0], placed2[1]], 'and keeps its size');
  await M.act2(() => { stage.apply({ type: 'move', dx: 0.15, dy: 0.1 }); }); assert.deepEqual(rects(), placed, 'and not on a second move'); assert.equal(rects()[2], placed[2], 'the roll wheel did not follow it either');
  await M.act2(() => { stage.expand(); }); assert.equal(stage.state().expanded, true);
  const enlarged = rects(); assert.notDeepEqual(enlarged, placed, 'enlarged: placed again');
  await M.act2(() => { stage.collapse(); }); assert.equal(stage.state().expanded, false);
  assert.notDeepEqual(rects(), enlarged, 'shrunk: placed again for the stage');
  await M.unmount();
});

await provesAsync({ ...C, id: 'v6881.recheck.unpinned_tickers_follow_the_copy', sourceRef: 'ShapeTickers pinned=false: a fresh tickerLayout each draw; data-shape-tickers-pinned="no"' }, async () => {
  const stage = newStage(); await threeD(stage); const M = await mount(stage, new PointZones(), false);
  const rects = () => (['yaw', 'pitch', 'roll'] as const).map(k => { const st = M.el(k)!.style; return `${st.left},${st.top}`; });
  assert.equal(M.host.querySelector('[data-shape-tickers]')!.getAttribute('data-shape-tickers-pinned'), 'no');
  const placed = rects();
  await M.act2(() => { stage.apply({ type: 'move', dx: 0, dy: -0.2 }); });
  const after = rects(); assert.notEqual(after[0], placed[0], 'yaw followed'); assert.notEqual(after[1], placed[1], 'pitch followed');
  await M.unmount();
});

proto.getBoundingClientRect = realRect as never;
finishEvidenceSuite('v6.8.8.1 Gate D: tickers');
