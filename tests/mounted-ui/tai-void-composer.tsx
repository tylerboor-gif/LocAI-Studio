// v6.8.5.2 Gate E1/E3 (#69) — the Void Composer. One composer opening, handed to the existing Surface Field as rounded-
// rectangle geometry (voidField); the field's one WebGL program bends its hex sample coordinates around it. Proven here:
// the geometry contract (bounded band/push, eased emergence, last claimant wins, updates only on real layout change, never
// per keystroke), the shader/renderer wiring inside the one existing program and context, the honest static fallback, and
// in the real Test Lab page: the full composer is the void, the docked TAI summons the SAME composer as the Mini (click or
// Ctrl+Shift+Space, never hover), only one composer is ever mounted, opening it sends/spends nothing and keeps the stage's
// space, and Escape returns focus to the orb. Scripted launcher; no WebGL here (deformation is browser evidence, E1 docs).
import '../support/setup';
import { strict as assert } from 'node:assert';
import { readFileSync } from 'node:fs';
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { TestLab } from '../../src/pages/TestLab';
import { BannerSlot } from '../../src/components/TipsSlot';
import { idbPutStrict } from '../../src/utils/idb';
import { claimVoid, releaseVoid, voidFrame, voidVersion, currentVoid, setVoidRenderMode, voidRenderMode, subscribeVoid, VOID_ENVELOPE, __resetVoidForTests } from '../../src/surface/voidField';
import { SURFACE_LAYOUT_EVENT } from '../../src/surface/useSurfaceVoid';
import { proves, provesAsync, provesStatic, finishEvidenceSuite } from '../support/evidence';

const src = (p: string) => readFileSync(p, 'utf8');

proves({ claim: ['v6852.void_geometry'], id: 'v6852.e1.void_geometry_is_bounded_eased_and_single', evidence: 'production-behavior', sourceRef: 'src/surface/voidField.ts claimVoid / releaseVoid / voidFrame' }, () => {
  __resetVoidForTests();
  const a = Symbol('a'), b = Symbol('b'), geom = { x: 100, y: 600, w: 560, h: 128, r: 22 };
  let heard = 0; const off = subscribeVoid(() => heard++);
  assert.equal(claimVoid(a, geom), true);
  const t0 = performance.now();
  assert.deepEqual(currentVoid(), { geom, band: VOID_ENVELOPE.bandPx, push: VOID_ENVELOPE.pushPx }, 'defaults: ~96 px band, 18 px push');
  assert.deepEqual([VOID_ENVELOPE.bandPx, VOID_ENVELOPE.pushPx], [96, 18]);
  const v = voidVersion();
  assert.equal(claimVoid(a, { ...geom, x: 100.2 }), false, 'sub-pixel jitter is not a change');
  assert.equal(voidVersion(), v, 'an unchanged box (a typed character that does not resize it) never reaches the field');
  const mid = voidFrame(t0 + VOID_ENVELOPE.emergeMs / 2);
  assert.ok(mid.amount > 0.5 && mid.amount < 1 && mid.animating, `eases out of the surface (amount ${mid.amount})`);
  const done = voidFrame(t0 + VOID_ENVELOPE.emergeMs + 5);
  assert.deepEqual([done.amount, done.animating], [1, false]);
  claimVoid(a, geom, { band: 999, push: 999 });
  assert.deepEqual([currentVoid()!.band, currentVoid()!.push], [VOID_ENVELOPE.maxBandPx, VOID_ENVELOPE.maxPushPx], 'tuning cannot exceed the envelope');
  claimVoid(a, { ...geom, r: 500 });
  assert.equal(currentVoid()!.geom.r, 64, 'corner radius never exceeds half the short side: no degenerate shape');
  claimVoid(b, { ...geom, x: 20, w: 430, h: 120, r: 18 });
  assert.equal(currentVoid()!.geom.w, 430, 'the composer the owner is using now is the one void');
  assert.equal(releaseVoid(a), false, 'a stale owner cannot close the active void');
  assert.equal(claimVoid(b, { ...geom, w: 0 }), true, 'a collapsed box releases');
  assert.equal(currentVoid(), null);
  assert.equal(claimVoid(a, { ...geom, x: NaN }), false, 'non-finite geometry is never sent to the shader');
  claimVoid(a, geom); voidFrame(performance.now() + 1000); releaseVoid(a);
  const t1 = performance.now();
  assert.ok(voidFrame(t1 + 10).amount > 0, 'closing eases back');
  const gone = voidFrame(t1 + VOID_ENVELOPE.emergeMs + 5);
  assert.deepEqual([gone.amount, gone.geom], [0, null], 'fully released: the shader block is skipped');
  setVoidRenderMode('live'); assert.equal(voidRenderMode(), 'live'); setVoidRenderMode('static');
  assert.ok(heard > 5); off(); __resetVoidForTests();
});

provesStatic({ claim: ['v6852.void_geometry', 'v6852.void_composer'], id: 'v6852.e1.one_field_one_program_real_sample_warp', sourceRef: 'src/surface/field.glsl.ts warpAndPulse; renderer.webgl.ts; SurfaceField.tsx; useSurfaceVoid.ts' }, () => {
  const glsl = src('src/surface/field.glsl.ts'), gl = src('src/surface/renderer.webgl.ts'), field = src('src/surface/SurfaceField.tsx');
  const hook = src('src/surface/useSurfaceVoid.ts'), vf = src('src/surface/voidField.ts');
  assert.match(glsl, /uniform vec4\s+u_void;/); assert.match(glsl, /uniform vec4\s+u_voidShape;/);
  const block = glsl.slice(glsl.indexOf('if (u_voidShape.w > 0.001 && all(lessThan(abs(dp), u_void.zw + u_voidShape.y)))'), glsl.indexOf('if (u_pointerActive'));
  assert.ok(glsl.indexOf('if (u_voidShape.w > 0.001 && all(') > 0 && block.length > 100, 'the void block lives in warpAndPulse, before the pointer warp, and only runs within the band');
  assert.match(block, /q \+= n \* \(u_voidShape\.z \* fall \* u_voidShape\.w\)/, 'the hex SAMPLE coordinate is displaced: the lattice itself bends');
  assert.match(block, /float fall = 1\.0 - t \* t \* \(3\.0 - 2\.0 \* t\);\s*fall \*= fall;/, 'squared smoothstep falloff');
  // The falloff as written: full push at the edge, zero value and zero slope at the band's outer edge (no seam).
  const fall = (d: number, band: number) => { const t = Math.min(1, Math.max(0, d / band)); const s = 1 - t * t * (3 - 2 * t); return s * s; };
  assert.equal(fall(0, 96), 1); assert.equal(fall(96, 96), 0); assert.equal(fall(140, 96), 0);
  assert.ok(Math.abs(fall(95.99, 96) - fall(96, 96)) < 1e-8, 'zero slope at the perimeter');
  for (let d = 0; d < 96; d += 4) assert.ok(fall(d, 96) >= fall(d + 4, 96), 'monotone: no ring or overshoot');
  assert.ok(18 * fall(0, 96) <= VOID_ENVELOPE.pushPx, 'max displacement is the push');
  assert.equal((gl.match(/getContext\(/g) ?? []).length, 1, 'still one WebGL context');
  assert.equal((gl.match(/createProgram\(/g) ?? []).length, 1, 'still one program, no second pass');
  assert.match(gl, /gl\.uniform4f\(u\.u_voidShape, 0, 0, 0, 0\)/, 'no composer → amount 0 → the block is skipped');
  for (const s of [hook, vf]) {
    assert.doesNotMatch(s, /getContext|createElement\(['"]canvas|getImageData|<canvas/, 'no new canvas, context or per-pixel JS');
    assert.doesNotMatch(s, /\b(keydown|input|onChange|pointermove|mousemove)\b/, 'geometry is never driven by typing or the pointer');
  }
  assert.match(src('src/components/tai/TaiCompanion.tsx'), /if \(whisperPos\) window\.dispatchEvent\(new Event\('locai:surface-layout'\)\)/, 'the dock announces each placement of the Mini');
  assert.match(hook, /ResizeObserver/); assert.match(hook, /requestAnimationFrame\(measure\)/, 'layout changes are batched per frame');
  assert.match(field, /setVoidRenderMode\(tier === 'living' && renderer\.kind === 'webgl' \? 'live' : 'static'\)/, 'only the WebGL living tier claims deformation');
  assert.match(field, /removeAttribute\('data-ready'\);\s*setVoidRenderMode\('static'\)/, 'reduced motion: no field, static opening');
  assert.match(field, /key=\{tier === 'living' \? 'webgl' : 'canvas2d'\}/, 'a fresh canvas per renderer kind: Canvas2D from the first (pre-init) tier can no longer block WebGL');
  assert.match(gl, /BUDGET|feedFrameCost|voidChanged/, 'the void only forces a draw while it changes; the 12 ms watchdog is untouched');
  assert.match(src('src/surface/tier.ts'), /const BUDGET_MS = 12;/);
});

provesStatic({ claim: ['v6852.void_composer'], id: 'v6852.e1.void_is_black_in_both_themes_never_provider_coloured', sourceRef: 'src/styles/71-v6852-void.css' }, () => {
  const css = src('src/styles/71-v6852-void.css');
  assert.match(src('src/index.css'), /71-v6852-void\.css/);
  assert.match(css, /\.tai-void\s*\{[^}]*background:\s*#000(000)?\b/s, 'the void is pure black');
  assert.doesNotMatch(css, /--provider|--accent|data-space|backdrop-filter:\s*blur/, 'no provider colour, no glass on the void');
  assert.doesNotMatch(css, /prefers-color-scheme:\s*light[^}]*\.tai-void[^}]*background:\s*(#fff|white|rgba\(255)/s, 'never white in light theme');
  assert.match(css, /\[data-void-deform="static"\]/, 'the static fallback is its own carved look');
  assert.match(css, /prefers-reduced-motion: reduce/);
  assert.doesNotMatch(css, /:hover[^{]*\.tai-whisper|\.tai-dock[^{]*:hover[^{]*\{[^}]*display:\s*(block|flex)/, 'hover never opens the Mini');
});

// ── Mounted: the real Test Lab page ────────────────────────────────────────────────────────────────────────────────────
const calls: Array<{ path: string; method: string }> = [];
globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
  const url = String(input); assert.ok(url.startsWith('/launcher/'), `no provider endpoint: ${url}`);
  const path = url.replace(/^\/launcher/, '').split('?')[0]; calls.push({ path, method: init?.method ?? 'GET' });
  if (path === '/tai/local/status') return Response.json({ state: 'stopped', configured: { pythonExists: true, modelExists: true } });
  if (path.startsWith('/tai/memory/')) return Response.json({ error: 'not in this test' }, { status: 503 });
  return Response.json({ ok: true });
}) as typeof fetch;
Object.assign(globalThis, { innerWidth: 1440, innerHeight: 900 });
const boxes = new Map<string, { left: number; top: number; width: number; height: number }>([
  ['full', { left: 540, top: 731, width: 576, height: 129 }], ['mini', { left: 106, top: 730, width: 434, height: 122 }],
]);
const proto = Object.getPrototypeOf(Object.getPrototypeOf(document.createElement('div'))) as Record<string, unknown>;   // HTMLElement.prototype
const baseRect = proto.getBoundingClientRect as ((this: Element) => DOMRect) | undefined;
proto.getBoundingClientRect = function (this: Element) {
  const b = boxes.get(this.getAttribute?.('data-void-presentation') ?? '') ?? (this.classList?.contains('tai-dock') ? { left: 1300, top: 740, width: 132, height: 132 } : null);
  if (b) return { ...b, x: b.left, y: b.top, right: b.left + b.width, bottom: b.top + b.height, toJSON() {} } as DOMRect;
  return baseRect ? baseRect.call(this) : ({ left: 0, top: 0, width: 0, height: 0, x: 0, y: 0, right: 0, bottom: 0, toJSON() {} } as DOMRect);
};
const g = globalThis as { getComputedStyle?: (el: Element) => unknown };
const baseStyle = g.getComputedStyle;
g.getComputedStyle = (el: Element) => ({ ...(baseStyle ? (baseStyle as (e: Element) => object)(el) : {}), display: 'block', visibility: 'visible', borderTopLeftRadius: el.getAttribute?.('data-void-presentation') === 'mini' ? '18px' : '22px', getPropertyValue: () => '' });
// The test DOM has no focus model: record focus() calls (as export-button-portal does). Never hand a DOM node to
// assert.equal: printing a linkedom node on failure never finishes.
let focusedNode: Element | null = null;
Object.defineProperty(proto, 'focus', { configurable: true, value(this: Element) { focusedNode = this; } });
Object.defineProperty(document, 'activeElement', { configurable: true, get: () => focusedNode });
const focused = (el: Element | null, why: string) => assert.ok(!!el && document.activeElement === el, `${why} (focused: ${document.activeElement?.tagName})`);
const settle = async (ms = 60) => { await act(async () => { await new Promise(r => setTimeout(r, ms)); }); };
const props = (el: Element) => (el as unknown as Record<string, Record<string, (e?: unknown) => void>>)[Object.keys(el).find(k => k.startsWith('__reactProps'))!];
const click = async (el: Element | null | undefined, what = 'element') => { assert.ok(el, what); await act(async () => { (el as HTMLElement).click(); }); await settle(); };
const key = async (target: EventTarget, init: Record<string, unknown>) => { await act(async () => { target.dispatchEvent(Object.assign(new Event('keydown', { cancelable: true }), init)); }); await settle(); };

await provesAsync({ claim: ['v6852.void_composer', 'v6852.mini_composer'], id: 'v6852.e1.one_composer_full_void_and_summoned_mini', evidence: ['production-mount', 'production-callsite'], sourceRef: 'TestLab → TaiCompanion TaiStage renderComposer(full) / dock summon → .tai-whisper renderComposer(mini) → LabComposer presentation + useSurfaceVoid' }, async () => {
  __resetVoidForTests(); localStorage.clear();
  await idbPutStrict('test-lab:experiments:v1', JSON.stringify([{ id: 'tai-companion', status: 'experiment', note: '', updatedAt: 0 }]));
  const host = document.createElement('div'), rail = document.createElement('div'), usage = document.createElement('div'); document.body.append(host, rail, usage);
  const root = createRoot(host);
  try {
    await act(async () => root.render(<><BannerSlot /><TestLab active settingsRailEl={rail} usageRailEl={usage} onNavigate={async () => { throw Error('No automatic navigation'); }} /></>)); await settle(120);
    const composers = () => [...document.querySelectorAll('[data-tai-composer]')];
    assert.equal(composers().length, 1, 'one composer');
    const full = composers()[0];
    assert.equal(full.getAttribute('data-void-presentation'), 'full');
    assert.match(full.className, /tai-void tai-void-full/);
    assert.equal(full.getAttribute('data-void-deform'), 'static', 'no WebGL field here, so the composer says static and claims no deformation');
    assert.deepEqual(currentVoid()?.geom, { x: 540, y: 731, w: 576, h: 129, r: 22 }, 'the composer box is the void');

    // Typing changes the draft, never the field geometry.
    const v0 = voidVersion(), textarea = full.querySelector('textarea')!;
    for (const value of ['w', 'wh', 'what is on the moon']) { await act(async () => props(textarea).onChange!({ target: { value }, currentTarget: { value } })); await settle(10); }
    assert.equal(voidVersion(), v0, 'ordinary typing does not touch the void or the Event Horizon');
    await act(async () => props(textarea).onChange!({ target: { value: '' }, currentTarget: { value: '' } })); await settle();

    // Minimise: the TAI docks; the composer stays on the stage until summoned.
    await click(document.querySelector('[data-tai-action="minimize"]'), 'minimize');
    const summon = document.querySelector('[data-tai-summon]') as HTMLButtonElement;
    assert.ok(summon, 'the docked orb can summon the composer');
    assert.equal(summon.getAttribute('aria-expanded'), 'false');
    const handlers = Object.keys(props(summon)).filter(k => /^on[A-Z]/.test(k));
    assert.deepEqual(handlers, ['onClick'], 'the orb opens the Mini on click (or Enter/Space, which click a button) only: no hover, pointer-enter or focus handler');
    assert.equal(document.querySelector('[data-tai-whisper]'), null);

    const before = calls.filter(c => c.method !== 'GET').length;
    await click(summon, 'summon');
    const whisper = document.querySelector('[data-tai-whisper]')!;
    assert.ok(whisper, 'click opens the Mini beside the orb');
    assert.equal(whisper.getAttribute('role'), 'dialog'); assert.equal(summon.getAttribute('aria-expanded'), 'true');
    assert.equal(composers().length, 1, 'still ONE composer: the stage gives it up while the Mini holds it');
    const mini = composers()[0];
    assert.ok(whisper.contains(mini), 'the Mini holds it'); assert.equal(mini.getAttribute('data-void-presentation'), 'mini');
    focused(mini.querySelector('textarea'), 'focus lands in the Mini composer');
    const slot = document.querySelector('.tai-panel[data-taui] .taui-composer, .taui-composer[data-taui-composer-held]')!;
    assert.ok(slot.hasAttribute('data-taui-composer-held'), 'the stage keeps the composer space');
    assert.match(slot.textContent!, /The composer is open beside the docked TAI/);
    assert.deepEqual(currentVoid()?.geom, { x: 106, y: 730, w: 434, h: 122, r: 18 }, 'the Mini is now the one void');
    boxes.set('mini', { left: 90, top: 700, width: 434, height: 122 });   // the dock re-places it: same size, new position
    await act(async () => { window.dispatchEvent(new Event(SURFACE_LAYOUT_EVENT)); }); await settle();
    assert.deepEqual(currentVoid()?.geom, { x: 90, y: 700, w: 434, h: 122, r: 18 }, 'a move without a resize still reaches the field');
    assert.equal(SURFACE_LAYOUT_EVENT, 'locai:surface-layout');
    assert.equal(calls.filter(c => c.method !== 'GET').length, before, 'opening the Mini sends, spends and starts nothing');

    let prevented = false;
    await act(async () => props(whisper).onKeyDownCapture!({ key: 'Escape', currentTarget: whisper, preventDefault: () => { prevented = true; }, stopPropagation() {} })); await settle();
    assert.ok(prevented, 'Escape is consumed by the Mini (it does not also close or leave the page behind it)');
    assert.equal(document.querySelector('[data-tai-whisper]'), null, 'Escape closes the Mini');
    await settle(40);
    focused(summon, 'focus returns to the orb');
    assert.equal(composers().length, 1); assert.equal(composers()[0].getAttribute('data-void-presentation'), 'full', 'the composer is back on the stage');

    await key(window, { key: ' ', code: 'Space', ctrlKey: true, shiftKey: true });
    assert.ok(document.querySelector('[data-tai-whisper]'), 'Ctrl+Shift+Space summons it');
    await key(window, { key: ' ', code: 'Space', ctrlKey: true, shiftKey: true });
    assert.equal(document.querySelector('[data-tai-whisper]'), null, 'and dismisses it');
    assert.equal(calls.filter(c => c.method !== 'GET').length, before, 'nothing was sent at any point');

    await click(document.querySelector('[data-tai-action="restore"]'), 'restore');
    await key(window, { key: ' ', code: 'Space', ctrlKey: true, shiftKey: true });
    assert.equal(document.querySelector('[data-tai-whisper]'), null, 'the Mini exists only while TAI is docked');
  } finally {
    await act(async () => root.unmount()); host.remove(); rail.remove(); usage.remove();
  }
  assert.equal(currentVoid(), null, 'unmounting the composer releases the void');
  __resetVoidForTests();
});

finishEvidenceSuite('v6.8.5.2 Gate E1 — Void Composer geometry, shader wiring and Mini, mounted (no WebGL here; deformation is browser evidence)');
