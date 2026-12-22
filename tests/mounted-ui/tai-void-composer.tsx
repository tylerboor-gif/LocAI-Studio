// v6.8.5.2 Gate E1/E3 (#69) — the Void Composer. One composer opening, handed to the existing Surface Field as rounded-
// rectangle geometry (voidField); the field's one WebGL program bends its hex sample coordinates around it. Proven here:
// the geometry contract (bounded band/push, eased emergence, last claimant wins, updates only on real layout change, never
// per keystroke), the shader/renderer wiring inside the one existing program and context, the honest static fallback, and
// in the real Test Lab page: the full composer is the void, the docked TAI summons the SAME composer as the Mini (click or
// Ctrl+Shift+Space, never hover), only one composer is ever mounted, opening it sends/spends nothing and keeps the stage's
// space, and Escape returns focus to the orb. Scripted launcher; no WebGL here (deformation is browser evidence, E1 docs).
import '../support/setup';
import { deskPresence } from '../../src/utils/tai/senses/deskPresence';
import { prohibitedLauncherCalls } from '../support/launcherRoutes';   // v6.8.6.6 Gate 5c: route-aware, not a total count
import { strict as assert } from 'node:assert';
import { readFileSync } from 'node:fs';
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { TestLab } from '../../src/pages/TestLab';
import { VoicePill } from '../../src/components/tai/TaiConversation';
import { BannerSlot } from '../../src/components/TipsSlot';
import { idbPutStrict } from '../../src/utils/idb';
import { claimVoid, releaseVoid, voidFrame, voidVersion, currentVoid, setVoidRenderMode, voidRenderMode, subscribeVoid, VOID_ENVELOPE, __resetVoidForTests } from '../../src/surface/voidField';
import { SURFACE_LAYOUT_EVENT } from '../../src/surface/useSurfaceVoid';
import { buildVoidLattice, displaceLatticePoint, voidDistance, voidLineIntensity, cellRelativeVoid, VOID_CELLS } from '../../src/surface/voidLattice';
import { VOID_GLSL } from '../../src/surface/voidGlsl';
import { createCanvasRenderer } from '../../src/surface/renderer.canvas';
import { pointer } from '../../src/surface/pointerBus';
import { loadVoicePrefs } from '../../src/utils/tai/voicePrefs';
import { proves, provesAsync, provesStatic, finishEvidenceSuite } from '../support/evidence';

const src = (p: string) => readFileSync(p, 'utf8');

proves({ claim: 'v6852.void_geometry', id: 'v6852.e1.lit_paths_have_bounded_continuous_displacement', evidence: 'production-behavior', sourceRef: 'voidLattice.ts buildVoidLattice / displaceLatticePoint (actual Canvas2D geometry)' }, () => {
  const v = { geom: { x: 200, y: 500, w: 640, h: 160, r: 22 }, band: 96, push: 18 };
  const lattice = buildVoidLattice(v, 34, 1440, 900)!;
  assert.deepEqual(lattice.bounds, { x: 104, y: 404, w: 832, h: 352 });
  assert.ok(lattice.hexagons.length > 20 && lattice.hexagons.length < 4096);
  for (let x = 0; x < 1200; x += 7) for (let y = 300; y < 850; y += 7) {
    const p = displaceLatticePoint(x, y, v);
    assert.ok(p.every(Number.isFinite));
    assert.ok(Math.hypot(p[0] - x, p[1] - y) <= v.push * 1.16 + 1e-8, 'bounded by the push envelope (pull peaks at 1.157 × push)');
    if (voidDistance(x, y, v.geom) >= v.band) assert.deepEqual(p, [x, y], 'outside the band is the untouched lattice');
  }
  assert.deepEqual(displaceLatticePoint(520, 404, v), [520, 404]);
  const edge = displaceLatticePoint(520, 404.01, v);
  assert.ok(Math.hypot(edge[0] - 520, edge[1] - 404.01) < 1e-5, 'zero displacement and slope meet the tiled perimeter (second-order contact)');
  // v6.8.5.3 Gate P sign-off (owner): the hexes FALL INWARD — the shader samples outward, so drawn lattice moves toward
  // and over the lip into the opening.
  assert.deepEqual(displaceLatticePoint(520, 500, v), [520, 518], 'the lattice at the lip has fallen into the opening');
  assert.ok(displaceLatticePoint(520, 470, v)[1] > 470, 'cells just outside the lip are drawn toward the hole');
  assert.equal(buildVoidLattice({ ...v, push: 0 }, 34, 1440, 900), null, 'disabled uses the original tile only');
  for (const cell of [16, 24, 34, 48]) {
    const scaled=cellRelativeVoid({...v,band:VOID_ENVELOPE.bandPx,push:VOID_ENVELOPE.pushPx},cell);
    assert.ok(scaled.band<=VOID_ENVELOPE.bandPx && scaled.band<=cell*VOID_CELLS.band+1e-9, 'about 2.5 cells of bend (2–3 rows), never past the envelope');
    assert.ok(scaled.push<=VOID_ENVELOPE.pushPx && scaled.push<=cell*VOID_CELLS.push+1e-9 && scaled.push<=scaled.band*0.2);
    for (const d of [scaled.band,scaled.band+1,scaled.band+cell]) assert.deepEqual(displaceLatticePoint(520,500-d,scaled),[520,500-d]);
    // The shader's s(d) = d + push·pull(d/band): compression at the lip (s′ > 1), a mild outer slope (s′ ≥ 0.66), never a fold.
    const pull=(d:number)=>{const t=Math.min(1,Math.max(0,d/scaled.band));return (1-t)**2*(1+4*t);};
    const s=(d:number)=>d+scaled.push*pull(d);
    assert.ok(s(0.5)-s(0)>0.5,'cells compress against the lip');
    for (let d=0; d<scaled.band; d+=0.5) assert.ok((s(d+0.5)-s(d))/0.5>=0.65,'no stretched rectangles, never a fold');
  }
  assert.equal(buildVoidLattice(v, 0, 1440, 900), null, 'invalid lattice size fails quiet');
  assert.equal(buildVoidLattice({ ...v, geom: { ...v.geom, w: 100000, h: 100000 } }, 12, 100000, 100000), null, 'path allocation is bounded');
  assert.equal(voidLineIntensity(0,22),0,'cells disappear behind the lip');
  assert.ok(voidLineIntensity(1,22)<voidLineIntensity(5,22),'entry fades towards the black opening');
  assert.ok(voidLineIntensity(5,22)>0.7,'the immediately adjacent lattice catches visible light');
  assert.equal(voidLineIntensity(22,22),0.34,'ordinary lighting beyond the bounded local shoulder');
  assert.equal(voidLineIntensity(100,22),0.34);
});

proves({ claim: ['v6852.void_geometry'], id: 'v6852.e1.void_geometry_is_bounded_eased_and_single', evidence: 'production-behavior', sourceRef: 'src/surface/voidField.ts claimVoid / releaseVoid / voidFrame' }, () => {
  __resetVoidForTests();
  const a = Symbol('a'), b = Symbol('b'), geom = { x: 100, y: 600, w: 560, h: 128, r: 22 };
  let heard = 0; const off = subscribeVoid(() => heard++);
  assert.equal(claimVoid(a, geom), true);
  const t0 = performance.now();
  assert.deepEqual(currentVoid(), { geom, band: VOID_ENVELOPE.bandPx, push: VOID_ENVELOPE.pushPx }, 'local perimeter defaults');
  // v6.8.5.3 Gate P: deliberately raised from 22/16 (max 24/18) to about 2.5 cells / 1 cell at the 34 px default.
  assert.deepEqual([VOID_ENVELOPE.bandPx, VOID_ENVELOPE.pushPx, VOID_ENVELOPE.maxBandPx, VOID_ENVELOPE.maxPushPx], [85, 14, 96, 18]);
  for(const d of [85,86,96,120]) assert.deepEqual(displaceLatticePoint(380,600-d,currentVoid()!),[380,600-d], 'ordinary geometry beyond the band');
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
  // v6.8.5.3 Gate P: ONE void function spliced into both lattice shaders (Surface Field and TAI horizon).
  assert.match(glsl, /\$\{VOID_GLSL\}/); assert.match(src('src/components/tai/horizon/horizonShader.ts'), /\$\{VOID_GLSL\}/);
  // v6.8.5.3 D2: the same shared function samples both openings (the composer's and the Mini orb's).
  assert.ok(glsl.indexOf('q += voidSample2(p, u_void, u_voidShape') > 0 && glsl.indexOf('q += voidSample2(') < glsl.indexOf('if (u_pointerActive'), 'the void warps the sample before the pointer warp');
  const block = VOID_GLSL;
  assert.match(block, /S\.w <= 0\.001 \|\| any\(greaterThanEqual\(abs\(dp\), V\.zw \+ S\.y\)\)/, 'only fragments within the band do any work');
  assert.match(block, /float pull = \(1\.0 - t\) \* \(1\.0 - t\) \* \(1\.0 \+ 4\.0 \* t\);\s*return n \* \(S\.z \* pull \* S\.w\);/, 'the hex SAMPLE coordinate is displaced outward: the lattice falls into the opening');
  assert.match(block, /float fall = \(1\.0 - t\) \* \(1\.0 - t\) \* \(1\.0 - t\);/, 'cubic falloff: strongest compression at the lip (Gate P review)');
  // The falloff as written: full push at the edge, zero value and zero slope at the band's outer edge (no seam).
  const fall = (d: number, band: number) => { const t = Math.min(1, Math.max(0, d / band)); return (1 - t) ** 3; };
  assert.equal(fall(0, 96), 1); assert.equal(fall(96, 96), 0); assert.equal(fall(140, 96), 0);
  assert.ok(Math.abs(fall(95.99, 96) - fall(96, 96)) < 1e-8, 'zero slope at the perimeter');
  assert.ok(fall(0, 96) - fall(4, 96) > fall(40, 96) - fall(44, 96), 'compression is strongest at the lip');
  for (let d = 0; d < 96; d += 4) assert.ok(fall(d, 96) >= fall(d + 4, 96), 'monotone: no ring or overshoot');
  assert.ok(VOID_ENVELOPE.pushPx * fall(0, 96) <= VOID_ENVELOPE.pushPx, 'max displacement is the push');
  assert.equal((gl.match(/getContext\(/g) ?? []).length, 1, 'still one WebGL context');
  assert.equal((gl.match(/createProgram\(/g) ?? []).length, 1, 'still one program, no second pass');
  // v6.8.5.3 D2: both openings go through voidLattice.voidUniforms, which packs amount 0 when nothing claims the void.
  assert.match(gl, /voidUniforms\(g, palette\.cell\)/); assert.match(src('src/surface/voidLattice.ts'), /if \(!vd\.geom \|\| vd\.amount <= 0\) return \{ V: \[0, 0, 0, 0\], S: \[0, 0, 0, 0\] \};/, 'no composer → amount 0 → the block is skipped');
  for (const s of [hook, vf]) {
    assert.doesNotMatch(s, /getContext|createElement\(['"]canvas|getImageData|<canvas/, 'no new canvas, context or per-pixel JS');
    assert.doesNotMatch(s, /\b(keydown|input|onChange|pointermove|mousemove)\b/, 'geometry is never driven by typing or the pointer');
  }
  assert.match(src('src/components/tai/TaiCompanion.tsx'), /if \(whisperPos\) window\.dispatchEvent\(new Event\('locai:surface-layout'\)\)/, 'the dock announces each placement of the Mini');
  assert.match(hook, /ResizeObserver/); assert.match(hook, /requestAnimationFrame\(measure\)/, 'layout changes are batched per frame');
  assert.match(field, /setVoidRenderMode\(tier === 'living' && renderer\.kind === 'webgl' \? 'live' : tier !== 'calm' \? 'geometry' : 'static'\)/, 'Living uses shader warp, Lit cached geometry, Calm the static opening');
  assert.match(field, /removeAttribute\('data-ready'\);\s*setVoidRenderMode\('static'\)/, 'reduced motion: no field, static opening');
  assert.match(field, /key=\{tier === 'living' \? 'webgl' : 'canvas2d'\}/, 'a fresh canvas per renderer kind: Canvas2D from the first (pre-init) tier can no longer block WebGL');
  assert.match(gl, /BUDGET|feedFrameCost|voidChanged/, 'the void only forces a draw while it changes; the 12 ms watchdog is untouched');
  assert.match(src('src/surface/tier.ts'), /const BUDGET_MS = 12;/);
});

provesStatic({ claim: ['v6852.void_composer'], id: 'v6852.e1.void_is_black_in_both_themes_never_provider_coloured', sourceRef: 'src/styles/71-v6852-void.css' }, () => {
  const css = src('src/styles/71-v6852-void.css');
  assert.match(src('src/index.css'), /71-v6852-void\.css/);
  assert.match(css, /\.tai-void\s*\{[^}]*background(-color)?:\s*#000(000)?\b/s, 'the void is black (its depth gradient starts and ends near black)');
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

proves({ claim: 'v6852.void_geometry', id: 'v6852.e1.lit_cache_replaces_original_lines_and_stops_when_idle', evidence: 'production-behavior', sourceRef: 'renderer.canvas.ts frame/rebuildVoid: local bitmap + evenodd clip; real geometry, mocked drawing primitives' }, () => {
  __resetVoidForTests();
  const create = document.createElement.bind(document), savedCreate = document.createElement, savedStyle = g.getComputedStyle;
  const savedPointer = { ...pointer }; let allocations = 0, strokes = 0, draws = 0;
  const clips: string[] = [];
  const context = () => ({ scale() {}, translate() {}, setTransform() {}, clearRect() {}, fillRect() {}, save() {}, restore() {}, beginPath() {}, rect() {}, roundRect() {}, moveTo() {}, lineTo() {}, closePath() {},
    createPattern: () => ({}), createRadialGradient: () => ({ addColorStop() {} }), stroke: () => { strokes++; }, clip: (rule?: string) => clips.push(rule??'nonzero'), drawImage: () => { draws++; } });
  document.createElement = ((tag: string) => { const el = create(tag); if (tag === 'canvas') { allocations++; const ctx = context(); Object.defineProperty(el, 'getContext', { value: () => ctx }); } return el; }) as typeof document.createElement;
  g.getComputedStyle = () => ({ color: 'rgb(128, 128, 128)', getPropertyValue: () => '' });
  const shell = create('div'); document.body.append(shell);
  let renderer: ReturnType<typeof createCanvasRenderer> = null;
  try {
    Object.assign(pointer, { inside: false, reduced: false });
    const owner = Symbol('lit-test'); claimVoid(owner, { x: 200, y: 500, w: 640, h: 160, r: 22 });
    renderer = createCanvasRenderer(document.createElement('canvas'), shell, { animated: true })!;
    renderer.resize(1440, 900, 1); renderer.frame(performance.now());
    const cached = { allocations, strokes };
    assert.ok(strokes > 20 && draws === 1, 'real displaced paths are stroked into one bounded local cache');
    assert.deepEqual(clips, ['evenodd','nonzero'], 'original pattern is cut out before its deformed replacement is drawn');
    assert.equal(voidRenderMode(), 'geometry');
    assert.equal(renderer.frame(performance.now()), 0, 'an idle Lit void schedules no paint');
    Object.assign(pointer, { inside: true, x: 700, y: 450 }); renderer.frame(performance.now());
    assert.deepEqual({ allocations, strokes }, cached, 'pointer lighting reuses the cache: no new geometry or paths');
    assert.equal(draws, 2);
    releaseVoid(owner); renderer.frame(performance.now());
    assert.equal(draws, 2, 'dismissed opening leaves the ordinary lattice only');
  } finally {
    renderer?.destroy(); shell.remove(); document.createElement = savedCreate; g.getComputedStyle = savedStyle; Object.assign(pointer, savedPointer); __resetVoidForTests();
  }
});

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

    const beforeControls = prohibitedLauncherCalls(calls).length;
    await click(document.querySelector('[data-tai-mode-option="xai-realtime"]'));
    const bar = full.querySelector('.taui-composer-bar')!;
    assert.doesNotMatch(bar.textContent!, /Refresh names/);
    await click(bar.querySelector('[data-taui-voice="xai-realtime"] button'));
    const options = document.querySelectorAll('[data-tai-voice-popup] button[role="option"]');
    assert.ok(options.length > 3, 'the composer uses the existing qualified roster, not a second list');
    await click(options[2]);
    assert.ok(loadVoicePrefs()['xai-realtime'], 'composer selection uses the persisted host preference');
    assert.equal(document.querySelectorAll('[data-taui-voice="xai-realtime"] button').length, 1, 'the composer owns the single voice action');
    assert.equal(rail.querySelector('[data-taui-voice]'), null, 'no duplicate sidebar voice selection');
    assert.equal(rail.querySelector('[data-tai-probe]'), null, 'no duplicate sidebar readiness action');
    // v6.8.8.9 s9 Gate C (C1, rule 19) [Ty, 12-13, 12-18]: "Check Readiness" and "Start an errand" have left the composer.
    assert.equal(bar.querySelector('[data-composer-readiness]'), null, 'no Check Readiness in the composer'); assert.equal(bar.querySelector('[data-tai-errand-pill]'), null, 'no Start an errand in the composer');
    assert.doesNotMatch(bar.textContent!, /Check Readiness|Start an errand/);
    const feedback=full.querySelector('.taui-composer-status')!;
    assert.ok(feedback && feedback.parentElement===bar, 'buttons and passive status are direct children of one footer');
    assert.equal(feedback.querySelector('details,summary'),null,'no empty disclosure or misleading caret');
    assert.equal(full.querySelectorAll('.taui-composer-status').length,1);
    assert.equal(feedback.getAttribute('role'),'status');
    assert.equal(document.querySelector('[data-composer-readiness-popup]'),null,'no passive overlay covers TAI');
    assert.notEqual(feedback.querySelector('[data-composer-readiness-state]')!.getAttribute('data-composer-readiness-state'), 'checking');
    assert.equal(document.querySelector('[data-tai-session="stop"]'), null, 'menus/readiness never start a session');
    assert.equal(prohibitedLauncherCalls(calls).length, beforeControls, 'menus/readiness send no provider or consent mutation');
    await click(document.querySelector('[data-tai-more-brains]'));   // v6.8.8.11 s5 (Gate B, rule 19): Notes only waits under "More brains"
    await click(document.querySelector('[data-tai-mode-option="text"]'));

    // Typing changes the draft, never the field geometry.
    const v0 = voidVersion(), textarea = full.querySelector('textarea')!;
    for (const value of ['w', 'wh', 'what is on the moon']) { await act(async () => props(textarea).onChange!({ target: { value }, currentTarget: { value } })); await settle(10); }
    assert.equal(voidVersion(), v0, 'ordinary typing does not touch the void or the Event Horizon');
    await act(async () => props(textarea).onChange!({ target: { value: '' }, currentTarget: { value: '' } })); await settle();
    assert.equal(bar.querySelector('.taui-composer-primary-slot'),null,'no phantom action slot');
    const retained='A canonical draft\nkept while moving between Full and Mini.';
    await act(async()=>props(textarea).onChange!({target:{value:retained}}));await settle();

    // Minimise: the TAI docks; the composer stays on the stage until summoned.
    // v6.8.8.10 s5 (Gate A, Ty 12-21): the stage has no Minimize button. The one way left to dock her with the stage still up is a Desk Lab run
    // (deskPresence: full → minimized, and back on stop); that is what docks her here.
    assert.equal(document.querySelector('[data-tai-action="minimize"]'), null, 'no Minimize button on the stage');
    await act(async () => { deskPresence.start({ stage: () => null, record: () => {} }); }); await settle(120);
    const summon = document.querySelector('[data-tai-summon]') as HTMLButtonElement;
    assert.ok(summon, 'the docked orb can summon the composer');
    assert.equal(summon.getAttribute('aria-expanded'), 'false');
    const handlers = Object.keys(props(summon)).filter(k => /^on[A-Z]/.test(k));
    assert.ok(!handlers.some(k=>/Hover|Enter|Over|Focus/.test(k)), 'hover and focus never summon the composer');
    assert.ok(summon.contains(document.querySelector('.tai-dock-orb .tai-host')), 'the native summon button CONTAINS the real scene host; no sibling overlay intercepts it');
    assert.equal(document.querySelector('.tai-dock-orb .tai-host')?.getAttribute('tabindex'),'-1','Mini has one keyboard target');
    // The original pointer stream reaches taiScene first. React only guards summon after a real drag/cancel.
    await act(async()=>{
      props(summon).onPointerDownCapture!({clientX:100,clientY:100});
      props(summon).onPointerMoveCapture!({clientX:106,clientY:100});
      props(summon).onPointerMoveCapture!({clientX:100,clientY:100});
      props(summon).onClick!({detail:1});
    });await settle();
    assert.equal(document.querySelector('[data-tai-whisper]'),null,'even a drag that returns to its start cannot summon');
    await act(async()=>{props(summon).onPointerDownCapture!({clientX:100,clientY:100});props(summon).onPointerCancelCapture!();props(summon).onClick!({detail:1});});await settle();
    assert.equal(document.querySelector('[data-tai-whisper]'),null,'cancelled pointer cannot summon');
    assert.equal(document.querySelector('[data-tai-whisper]'), null);

    const before = prohibitedLauncherCalls(calls).length;
    await click(summon, 'summon');
    const whisper = document.querySelector('[data-tai-whisper]')!;
    assert.ok(whisper, 'click opens the Mini beside the orb');
    assert.equal(whisper.getAttribute('role'), 'dialog'); assert.equal(summon.getAttribute('aria-expanded'), 'true');
    assert.equal(composers().length, 1, 'still ONE composer: the stage gives it up while the Mini holds it');
    const mini = composers()[0];
    assert.ok(whisper.contains(mini), 'the Mini holds it');
    assert.ok(mini.querySelector('.taui-composer-bar')?.contains(mini.querySelector('.taui-composer-status')), 'Mini uses the same unified footer');
    assert.equal(mini.querySelector('.taui-composer-status summary'),null); assert.equal(mini.getAttribute('data-void-presentation'), 'mini');
    focused(mini.querySelector('textarea'), 'focus lands in the Mini composer');
    assert.equal((mini.querySelector('textarea') as HTMLTextAreaElement).value,retained,'the exact canonical multiline draft moves with the one composer');
    const miniInput=mini.querySelector('textarea')!;
    // The existing slash list is the route chooser in Mini; it uses the same draft and keyboard handler.
    await act(async()=>props(miniInput).onChange!({target:{value:'/gallery'}})); await settle();
    assert.ok(mini.querySelector('#tl-commands'),'the canonical route suggestions are available in Mini');
    await act(async()=>{
      const e={key:'Escape',target:miniInput,currentTarget:whisper,preventDefault(){},stopPropagation(){}};
      props(whisper).onKeyDownCapture!(e);props(miniInput).onKeyDown!(e);
    }); await settle();
    assert.ok(document.querySelector('[data-tai-whisper]'),'Escape closes suggestions before the Mini');
    assert.equal(mini.querySelector('#tl-commands'),null);
    const slot = document.querySelector('.tai-panel[data-taui] .taui-composer, .taui-composer[data-taui-composer-held]')!;
    assert.ok(slot.hasAttribute('data-taui-composer-held'), 'the stage keeps the composer space');
    // v6.8.8 A2-5 (Ty's decision 6: what she shows reads TIA): the copy changed from "the docked TAI"; same promise.
    assert.match(slot.textContent!, /The composer is open beside the docked TIA/);
    assert.deepEqual(currentVoid()?.geom, { x: 106, y: 730, w: 434, h: 122, r: 18 }, 'the Mini is now the one void');
    boxes.set('mini', { left: 90, top: 700, width: 434, height: 122 });   // the dock re-places it: same size, new position
    await act(async () => { window.dispatchEvent(new Event(SURFACE_LAYOUT_EVENT)); }); await settle();
    assert.deepEqual(currentVoid()?.geom, { x: 90, y: 700, w: 434, h: 122, r: 18 }, 'a move without a resize still reaches the field');
    assert.equal(SURFACE_LAYOUT_EVENT, 'locai:surface-layout');
    assert.equal(prohibitedLauncherCalls(calls).length, before, 'opening the Mini sends, spends and starts nothing');

    let prevented = false;
    await act(async () => props(whisper).onKeyDownCapture!({ key: 'Escape', currentTarget: whisper, preventDefault: () => { prevented = true; }, stopPropagation() {} })); await settle();
    assert.ok(prevented, 'Escape is consumed by the Mini (it does not also close or leave the page behind it)');
    assert.equal(document.querySelector('[data-tai-whisper]'), null, 'Escape closes the Mini');
    await settle(40);
    focused(summon, 'focus returns to the orb');
    assert.equal(composers().length, 1); assert.equal(composers()[0].getAttribute('data-void-presentation'), 'full', 'the composer is back on the stage');
    const restored=composers()[0].querySelector('textarea') as HTMLTextAreaElement;
    // linkedom exposes a remounted React textarea's initial text through defaultValue; its .value stays empty until
    // a subsequent update. Assert both the canonical React value and initial DOM text. Browser proof checks .inputValue().
    assert.equal(props(restored).value,'/gallery','dismiss preserves the newly edited canonical draft');
    assert.equal(restored.defaultValue,'/gallery','the remounted input receives that exact edited draft');

    await key(window, { key: ' ', code: 'Space', ctrlKey: true, shiftKey: true });
    assert.ok(document.querySelector('[data-tai-whisper]'), 'Ctrl+Shift+Space summons it');
    await key(window, { key: ' ', code: 'Space', ctrlKey: true, shiftKey: true });
    assert.equal(document.querySelector('[data-tai-whisper]'), null, 'and dismisses it');
    assert.equal(prohibitedLauncherCalls(calls).length, before, 'nothing was sent at any point');

    await act(async () => { deskPresence.stop(); }); await settle(120);   // the run ends: she goes back to the stage
    await key(window, { key: ' ', code: 'Space', ctrlKey: true, shiftKey: true });
    assert.equal(document.querySelector('[data-tai-whisper]'), null, 'the Mini exists only while TAI is docked');
  } finally {
    await act(async () => root.unmount()); host.remove(); rail.remove(); usage.remove();
  }
  assert.equal(currentVoid(), null, 'unmounting the composer releases the void');
  __resetVoidForTests();
});

await provesAsync({claim:'v6852.void_composer',id:'v6852.e1.compact_voice_discovery_is_human_readable',evidence:'production-mount',sourceRef:'TaiConversation VoicePill used by TestLab composer; scripted discovery states'},async()=>{
  const host=document.createElement('div');document.body.append(host);const root=createRoot(host);
  const id='com.apple.voice.enhanced.en-US.Lee.very-long-technical-identifier';let opened=0,picked='';
  const base={compact:true,label:'Voice',mode:'qwen-local' as const,value:id,onOpen:()=>{opened++;},onRefresh:()=>{},onPick:(id:string)=>{picked=id;}};
  try{
    await act(async()=>root.render(<VoicePill {...base} discovery={{state:'loading'}}/>));
    const pill=()=>host.querySelector('button')!;
    assert.match(pill().textContent!,/^Voice · Loading…/);assert.ok(!pill().textContent!.includes(id));assert.ok(pill().title.includes(id),'technical identity remains in details');
    await act(async()=>root.render(<VoicePill {...base} voices={[{id,label:'Lee',locale:'en-US'}]} discovery={{state:'ready'}}/>));
    assert.match(pill().textContent!,/^Voice · Lee/);await click(pill());assert.equal(opened,1);
    await click(document.querySelector('[data-tai-voice-popup] [aria-selected="true"]'));assert.equal(picked,id,'the label does not replace the real persisted identity');
    await act(async()=>root.render(<VoicePill {...base} discovery={{state:'error',reason:'Fixture helper offline'}}/>));
    assert.match(pill().textContent!,/^Voice unavailable/);assert.ok(!pill().textContent!.includes(id));
  }finally{await act(async()=>root.unmount());host.remove();}
});

finishEvidenceSuite('v6.8.5.2 Gate E1 — Void Composer geometry, shader wiring and Mini, mounted (no WebGL here; deformation is browser evidence)');
