// v6.8.3 Gate D — Radial Send To wheel (Test Lab rehearsal only). $0: no provider, no Generate, no Gallery write.
import '../support/setup';
import { strict as assert } from 'node:assert';
import React, { act } from 'react';
import TestRenderer from 'react-test-renderer';
import { proves, provesAsync, finishEvidenceSuite } from '../support/evidence';
import { RadialSendTo, radialDestinations, radialLayout, sourceSlotsFor, destinationHandler, polar, RADIAL_TARGET, type RadialPoint } from '../../src/components/RadialSendTo';
import { IMAGE_MODELS, VIDEO_MODELS } from '../../src/types';
import { governorContext } from '../support/governorFixtures';
import { idbGetAll } from '../../src/utils/idb';

let network = 0;
globalThis.fetch = (async () => { network++; throw new Error('no network'); }) as typeof fetch;
const VEO = ['veo-3.1-generate-preview', 'veo-3.1-fast-generate-preview', 'veo-3.1-lite-generate-preview'];
const g = governorContext as unknown as { catalogs: Record<string, Array<{ id: string }>>; connections: Array<{ id: string }> };
const ctx = (veo = VEO) => ({ catalogs: { ...g.catalogs, xai: [...IMAGE_MODELS, ...VIDEO_MODELS].map((m) => ({ id: m.id })), gemini: veo.map((id) => ({ id })) }, connections: [...g.connections, { ...g.connections[0], id: 'xai' }, { ...g.connections[0], id: 'gemini' }] }) as never;
const SIZES = [[760, 600], [640, 560], [520, 480], [360, 500]] as const;

function targets(L: ReturnType<typeof radialLayout>, providers: number, routes: number, slots: number) {
  const pts: Array<RadialPoint & { kind: string }> = [];
  for (let i = 0; i < providers; i++) pts.push({ ...L.providerPoint(i), kind: `provider${i}` });
  const m = Math.min(routes, L.capacity);
  for (let j = 0; j < m; j++) pts.push({ ...L.routePoint(j, m), kind: `route${j}` });
  if (L.pages > 1) { const a = L.pagerAngles(m); pts.push({ ...polar(a.prev, L.routeRadius), kind: 'prev' }, { ...polar(a.next, L.routeRadius), kind: 'next' }); }
  const level3: Array<RadialPoint & { kind: string }> = [];
  for (let k = 0; k < slots; k++) level3.push({ ...polar(L.slotAngle(k, slots, L.routeAngle(0, m)), L.slotRadius), kind: `slot${k}` });
  return { level2: pts, level3: [...pts.filter((p) => p.kind.startsWith('provider')), { ...L.routePoint(0, m), kind: 'anchor' }, ...level3] };
}
const noOverlap = (pts: Array<RadialPoint & { kind: string }>, label: string) => {
  for (let a = 0; a < pts.length; a++) for (let b = a + 1; b < pts.length; b++) {
    const d = Math.hypot(pts[a].x - pts[b].x, pts[a].y - pts[b].y);
    assert.ok(d >= RADIAL_TARGET - 0.01, `${label}: ${pts[a].kind} and ${pts[b].kind} overlap (${d.toFixed(1)} px)`);
  }
};

proves({ claim: ['v683.radial.responsive_capacity', 'v683.radial.one_radius_per_level', 'v683.radial.no_overlapping_targets', 'v683.radial.dense_level2_paginates'], id: 'v683.d.geometry_fixtures', evidence: 'production-behavior', sourceRef: 'RadialSendTo.radialLayout (3/6/10/22 routes × 4 stage sizes)' }, () => {
  const seen: string[] = [];
  for (const [w, h] of SIZES) for (const routes of [3, 6, 10, 22]) {
    const L = radialLayout({ width: w, height: h, providers: 5, active: 2, routes });
    const tag = `${w}x${h}/${routes}`;
    if (!L.fits) { seen.push(`${tag}:list`); continue; }
    const { level2, level3 } = targets(L, 5, routes, 4);
    noOverlap(level2, `${tag} L2`); noOverlap(level3, `${tag} L3`);
    for (const p of [...level2, ...level3]) assert.ok(Math.hypot(p.x, p.y) + RADIAL_TARGET / 2 <= L.half + 8.01, `${tag}: ${p.kind} leaves the stage`);
    const radii = level2.filter((p) => p.kind.startsWith('route')).map((p) => Math.hypot(p.x, p.y));
    assert.ok(Math.max(...radii) - Math.min(...radii) < 0.01, `${tag}: every route on ONE ring`);
    assert.ok(L.slotRadius > L.routeRadius && L.routeRadius > L.ring1.outer, `${tag}: one radius per semantic level`);
    assert.equal(L.pages, Math.ceil(routes / L.capacity));
    seen.push(`${tag}:${L.pages}p/${L.capacity}`);
  }
  const desk = radialLayout({ width: 760, height: 600, providers: 5, active: 0, routes: 10 });
  assert.equal(desk.pages, 1, 'xAI’s ten routes fit one ring at desktop size');
  assert.ok(radialLayout({ width: 760, height: 600, providers: 5, active: 0, routes: 22 }).pages >= 2, '22 routes paginate within level 2');
  assert.equal(radialLayout({ width: 360, height: 500, providers: 5, active: 0, routes: 10 }).fits, false, 'a phone-width stage uses the list, never undersized targets');
  const smaller = radialLayout({ width: 520, height: 480, providers: 5, active: 0, routes: 22 }), larger = radialLayout({ width: 760, height: 600, providers: 5, active: 0, routes: 22 });
  assert.ok(smaller.capacity < larger.capacity, `capacity follows available space (${smaller.capacity} < ${larger.capacity})`);
  assert.ok(seen.length === 16);
});

proves({ claim: ['v683.radial.slot_truth_from_handlers', 'v683.radial.non_xai_positional_route'], id: 'v683.d.slot_truth', evidence: 'production-behavior', sourceRef: 'radialDestinations eligibility (validateVeo) + sourceSlotsFor + destinationHandler' }, () => {
  const gem = radialDestinations(ctx()).find((p) => p.id === 'gemini')!;
  const veo = gem.items.find((i) => i.page === 'gemini-video')!;
  assert.equal(veo.prefill, true, 'Gemini Veo is a real source destination (GeminiVideo frame slots), no longer hidden');
  assert.deepEqual(veo.slots.map((s) => s.id), ['first', 'last', 'subject']);
  const liteOnly = radialDestinations(ctx(['veo-3.1-lite-generate-preview'])).find((p) => p.id === 'gemini')!.items.find((i) => i.page === 'gemini-video')!;
  assert.deepEqual(liteOnly.slots.map((s) => s.id), ['first', 'last'], 'Veo Lite cannot take asset references, so that slot is not offered');
  const xai = radialDestinations(ctx()).find((p) => p.id === 'xai')!;
  for (const i of xai.items) if (!['multi-image-edit', 'reference-to-video', 'video-composer'].includes(i.page)) assert.equal(i.slots.length, 0, `${i.page} takes one image with no position`);
  assert.equal(sourceSlotsFor('gpt-edit').length, 0); assert.equal(sourceSlotsFor('alibaba-video').length, 0);
  assert.equal(destinationHandler('gemini-video', 'last'), "onSendToVeo(image, 'last')");
  assert.equal(destinationHandler('multi-image-edit', '1'), 'onSendToMulti(image, 1)');
  assert.equal(destinationHandler('gpt-edit'), 'injectedImageUri (single source, no position)');
  assert.ok(xai.items.every((i) => i.icon && i.icon !== '◆'), 'glyph-first routes; no meaningless diamonds');
});

let r!: TestRenderer.ReactTestRenderer;
const realReader = globalThis.FileReader;
class Reader { result = 'data:image/png;base64,iVBORw0KGgo='; onload?: () => void; readAsDataURL() { this.onload?.(); } }
const drop = async () => { const host = r.root.findByProps({ 'aria-label': 'Radial Send To' }); await act(async () => host.props.onDrop({ preventDefault() {}, dataTransfer: { files: [{ name: 'source.png', type: 'image/png', size: 9 }] } })); };
const rx = (n: TestRenderer.ReactTestInstance) => { const st = n.props.style as Record<string, string>; return Math.hypot(parseFloat(st['--rx']), parseFloat(st['--ry'])); };

await provesAsync({ claim: ['v683.radial.mounted_wheel', 'v683.radial.third_level_radial', 'v683.radial.non_xai_positional_route', 'v683.radial.rehearsal_only'], id: 'v683.d.mounted_wheel', evidence: ['production-mount', 'production-behavior'], sourceRef: 'RadialSendTo drop → donut → route ring → slot sectors → rehearsal receipt' }, async () => {
  globalThis.FileReader = Reader as never;
  const before = JSON.stringify(await idbGetAll('meta:'));
  try {
    await act(async () => { r = TestRenderer.create(<RadialSendTo context={ctx()} />); });
    await drop();
    assert.equal(r.root.findByProps({ 'aria-label': 'Radial Send To' }).props['data-layout'], 'radial');
    assert.equal(r.root.findAll((n) => n.props.className?.toString().startsWith('radial-ring-sector')).length, 5, 'providers are real donut sectors');
    const inv = radialDestinations(ctx()), xai = inv.findIndex((p) => p.id === 'xai'), gem = inv.findIndex((p) => p.id === 'gemini');
    await act(async () => r.root.findByProps({ 'data-radial-provider': xai }).props.onClick());
    const routes = r.root.findAll((n) => n.type === 'button' && n.props['data-route']);
    assert.equal(routes.length, 10);
    const radii = routes.map(rx); assert.ok(Math.max(...radii) - Math.min(...radii) < 0.2, 'ten xAI routes on ONE ring, not a fake outer level');
    assert.ok(routes.every((b) => b.props['aria-label'].includes(' — ')), 'accessible names survive glyph-first presentation');
    assert.equal(r.root.findAll((n) => n.props['data-radial-pager']).length, 0, 'no pagination when the ring has room');
    const multi = routes.find((b) => b.props['data-route'] === 'multi-image-edit')!;
    const routeR = rx(multi);
    await act(async () => multi.props.onClick());
    const slots = r.root.findAll((n) => n.type === 'button' && n.props['data-slot-id']);
    assert.ok(slots.length >= 3 && slots.every((b) => rx(b) > routeR + RADIAL_TARGET - 1), 'third level sits outside the route ring');
    assert.equal(r.root.findAll((n) => n.type === 'button' && n.props['data-route']).length, 0, 'the chosen route stays as a non-interactive anchor');
    await act(async () => r.root.findByProps({ 'data-slot-id': '1' }).props.onClick());
    const receipt = r.root.findByProps({ 'data-rehearsal-receipt': true });
    assert.match(JSON.stringify(receipt.findAll((n) => n.type === 'code').map((n) => n.children)), /onSendToMulti\(image, 1\)/);
    // Non-xAI positional route: Gemini Veo last frame.
    const menu = r.root.findByProps({ 'aria-label': 'Send to' });
    await act(async () => menu.props.onKeyDown({ key: 'Escape', preventDefault() {} }));
    await act(async () => menu.props.onKeyDown({ key: 'Escape', preventDefault() {} }));
    await act(async () => r.root.findByProps({ 'data-radial-provider': gem }).props.onClick());
    await act(async () => r.root.findAll((n) => n.type === 'button' && n.props['data-route'] === 'gemini-video')[0].props.onClick());
    assert.deepEqual(r.root.findAll((n) => n.type === 'button' && n.props['data-slot-id']).map((b) => b.props['data-slot-id']), ['first', 'last', 'subject']);
    await act(async () => r.root.findByProps({ 'data-slot-id': 'last' }).props.onClick());
    assert.match(JSON.stringify(r.root.findByProps({ 'data-rehearsal-receipt': true }).findAll((n) => n.type === 'code').map((n) => n.children)), /onSendToVeo\(image, 'last'\)/);
    // Keyboard parity: Escape walks back level by level.
    await act(async () => menu.props.onKeyDown({ key: 'Escape', preventDefault() {} }));
    assert.equal(r.root.findAllByProps({ 'data-visible-slot-level': true }).length, 0);
    assert.equal(JSON.stringify(await idbGetAll('meta:')), before, 'no Gallery write'); assert.equal(network, 0, 'nothing generated or sent');
  } finally { await act(async () => r.unmount()); globalThis.FileReader = realReader; }
});

await provesAsync({ claim: ['v683.radial.narrow_list_fallback', 'v683.radial.list_parity'], id: 'v683.d.narrow_list', evidence: ['production-mount'], sourceRef: 'RadialSendTo ResizeObserver(section) → radialLayout.fits=false → linear list' }, async () => {
  const RO = globalThis.ResizeObserver;
  globalThis.FileReader = Reader as never;
  globalThis.ResizeObserver = class { constructor(private cb: (e: Array<{ contentRect: { width: number } }>) => void) {} observe() { this.cb([{ contentRect: { width: 360 } }]); } disconnect() {} unobserve() {} } as never;
  try {
    await act(async () => { r = TestRenderer.create(<RadialSendTo context={ctx()} />, { createNodeMock: () => ({ focus() {}, querySelector: () => null }) }); });
    await drop();
    assert.equal(r.root.findByProps({ 'aria-label': 'Radial Send To' }).props['data-layout'], 'list', 'phone width → equivalent list, not cramped targets');
    const xai = radialDestinations(ctx()).findIndex((p) => p.id === 'xai');
    await act(async () => r.root.findByProps({ 'data-radial-provider': xai }).props.onClick());
    assert.equal(r.root.findAll((n) => n.type === 'button' && n.props['data-route']).length, 10, 'the list offers every route the wheel does');
  } finally { await act(async () => r.unmount()); globalThis.ResizeObserver = RO; globalThis.FileReader = realReader; }
});

finishEvidenceSuite('v6.8.3 Gate D — Radial wheel (Test Lab rehearsal; owner visual approval pending; no Gallery promotion)');
