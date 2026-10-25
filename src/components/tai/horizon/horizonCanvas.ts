/* ── TAI event horizon V4 — dedicated canvas ────────────────────────────────
 *
 * One WebGL2 context for TAI's lifetime (v6.8.5.3: app-wide, owned by the
 * persistent TAI host; it sleeps while nothing is drawn). It does not touch the Living Surface's code, its
 * frame loop or its watchdog. It reads the backdrop's tokens and tier only to
 * match its lattice at the handoff edge, and it asks for a soft hole in the
 * backdrop through a CSS attribute + four custom properties that TAI's own
 * stylesheet consumes (60-v6835-horizon.css). Remove the attribute and LocAI
 * looks exactly as it does today.
 *
 * Paint order: the canvas is fixed, z-index -1, appended to <body> — after the
 * app shell — so it paints above `.surface-field` and below every pane.
 *
 * Its own budget: V2's scissored redraw (only the window around TAI), 30 fps at
 * rest, display rate when anything moves, and a quality guard that lowers its
 * own render scale under sustained slow frames. Never persisted, never reported
 * to the Living Surface watchdog.
 */
import { horizonStatusTop } from './statusGeometry';
import { HZ_VERT, HZ_FRAG } from './horizonShader';
import { horizon, horizonFrame, subscribeHorizon, type HorizonFrame } from './horizonBus';
import { createProbe, readPalette, type FieldPalette } from '../../../surface/palette';
import { getTier, subscribeTier } from '../../../surface/tier';
import { orbVoidFrame, subscribeVoid, voidFrame } from '../../../surface/voidField';
import { voidUniforms } from '../../../surface/voidLattice';

const UNIFORMS = ['u_res', 'u_dpr', 'u_view', 'u_c', 'u_rh', 'u_win', 'u_on', 'u_lens', 'u_depth', 'u_blackPoint', 'u_restExterior', 'u_ring', 'u_ringW', 'u_drag',
  'u_oscPhase', 'u_beamPhase', 'u_inflow', 'u_time', 'u_energy', 'u_dark', 'u_opacity', 'u_stretch', 'u_dir', 'u_rip', 'u_ripGain',
  'u_breath', 'u_breathV', 'u_ringTint', 'u_cell', 'u_offY', 'u_crisp', 'u_edgeA', 'u_ink', 'u_t1', 'u_t2', 'u_t3', 'u_stage', 'u_aperture', 'u_hot', 'u_scan', 'u_sight', 'u_scanDetail', 'u_void', 'u_voidShape', 'u_void2', 'u_voidShape2', 'u_tunnel', 'u_tunnelB', 'u_win0'] as const;

/** Render-scale steps the quality guard walks down (CSS px → device px). */
const SCALES = [1.5, 1.25, 1.0, 0.85];

export interface HorizonCanvasStats {
  fps: number; drawsPerSec: number; scale: number; shadedMpx: number; p95: number; lost: boolean; tier: string; hole: boolean;
}

export interface HorizonCanvas { dispose(): void; stats(): HorizonCanvasStats; simulateLoss(): void }

export function mountHorizonCanvas(onFault: (reason: string | null) => void = () => {}): HorizonCanvas | null {
  const canvas = document.createElement('canvas');
  canvas.className = 'tai-horizon-canvas';
  canvas.setAttribute('aria-hidden', 'true');
  document.body.append(canvas);
  let gl: WebGL2RenderingContext;
  try {
    const context = canvas.getContext('webgl2', { alpha: true, premultipliedAlpha: true, antialias: false, depth: false, stencil: false,
      preserveDrawingBuffer: true, powerPreference: 'high-performance' });
    if (!context) throw new Error('WebGL2 unavailable');
    gl = context;
  } catch { canvas.remove(); onFault('Horizon unavailable; original backdrop preserved.'); return null; }

  let prog: WebGLProgram | null = null;
  let loc: Record<string, WebGLUniformLocation | null> = {};
  let vao: WebGLVertexArrayObject | null = null;
  let lost = false;
  const releaseObjects = () => { if (vao) gl.deleteVertexArray(vao); if (prog) gl.deleteProgram(prog); vao = null; prog = null; };
  const build = (): boolean => {
    releaseObjects();
    const shaders: WebGLShader[] = []; let program: WebGLProgram | null = null;
    try {
      for (const [type, src] of [[gl.VERTEX_SHADER, HZ_VERT], [gl.FRAGMENT_SHADER, HZ_FRAG]] as const) {
        const shader = gl.createShader(type); if (!shader) throw new Error('Shader allocation failed');
        shaders.push(shader); gl.shaderSource(shader, src); gl.compileShader(shader);
        if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(shader) ?? 'Shader compile failed');
      }
      program = gl.createProgram(); if (!program) throw new Error('Program allocation failed');
      shaders.forEach(shader => gl.attachShader(program!, shader)); gl.linkProgram(program);
      if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(program) ?? 'Shader link failed');
      prog = program; vao = gl.createVertexArray(); if (!vao) throw new Error('Vertex array allocation failed');
      gl.bindVertexArray(vao); gl.useProgram(program);
      loc = {}; for (const n of UNIFORMS) loc[n] = gl.getUniformLocation(program, n);
      gl.disable(gl.BLEND); gl.clearColor(0, 0, 0, 0); prevBox = null;
      return true;
    } catch { if (program && program !== prog) gl.deleteProgram(program); releaseObjects(); return false; }
    finally { shaders.forEach(shader => gl.deleteShader(shader)); }
  };
  let prevBox: [number, number, number, number] | null = null;
  if (!build()) { gl.getExtension('WEBGL_lose_context')?.loseContext(); canvas.remove(); onFault('Horizon shader unavailable; original backdrop preserved.'); return null; }

  // ── backdrop palette + tier (read-only) ──
  const shell = (document.querySelector('.app-shell') as HTMLElement | null) ?? document.body;
  let probe: HTMLElement | null = null;
  let pal: FieldPalette;
  try { probe = createProbe(shell); pal = readPalette(shell, probe); }
  catch { probe?.remove(); releaseObjects(); canvas.remove(); onFault('Horizon palette unavailable; original backdrop preserved.'); return null; }
  const repalette = () => { pal = readPalette(shell, probe!); };
  const mq = window.matchMedia?.('(prefers-color-scheme: dark)');
  mq?.addEventListener('change', repalette);
  const mo = typeof MutationObserver === 'undefined' ? null : new MutationObserver(repalette);
  mo?.observe(shell, { attributes: true, attributeFilter: ['data-space', 'data-welcome'] });
  const unTier = subscribeTier(repalette);
  const edge = () => {
    const field = document.querySelector('.surface-field[data-ready]');
    const tier = getTier(), s = pal.strength;
    if (!field) return { offY: 0, crisp: 0, a: 0, tier: 'none' };                // no backdrop lattice (e.g. reduced motion)
    if (tier === 'living') return { offY: 0, crisp: 0, a: 0.055 * s, tier };
    return { offY: 0.28867513, crisp: 1, a: 0.34 * s * Math.min(1, s * 0.85), tier };   // Canvas2D tile (renderer.canvas.ts)
  };

  // ── CSS hole in the backdrop (TAI's stylesheet consumes these) ──
  const root = document.documentElement;
  let holeKey = '';
  // v6.8.5.3 Gate D2 — the workspace reveal during a tunnel: a bounded radial mask on the existing workspace (no copy, no
  // screenshot, no GL). The workspace dims where the passage is open (between TAI's disc / the emerging destination and
  // the mouth) and re-forms from TAI outward as the destination emerges. Pointer input, focus and scroll are untouched.
  let passageEl: HTMLElement | null = null, passageKey = '';
  const setPassage = (p: HorizonFrame['passage']) => {
    const el = p ? document.querySelector<HTMLElement>('.main-content') : null;
    if (passageEl && passageEl !== el) { passageEl.style.removeProperty('mask-image'); passageEl.style.removeProperty('-webkit-mask-image'); delete passageEl.dataset.taiPassage; passageEl = null; passageKey = ''; }
    if (!p || !el || p.mouth <= p.inner + 2) { if (passageEl) { passageEl.style.removeProperty('mask-image'); passageEl.style.removeProperty('-webkit-mask-image'); delete passageEl.dataset.taiPassage; passageEl = null; passageKey = ''; } return; }
    const r = el.getBoundingClientRect(), x = p.x - r.left, y = p.y - r.top;
    const inner = p.inner, soft = Math.min(inner + 80, p.mouth), mouth = Math.max(p.mouth, soft);
    const mask = `radial-gradient(circle at ${x.toFixed(1)}px ${y.toFixed(1)}px, #000 ${inner.toFixed(1)}px, rgba(0,0,0,.14) ${soft.toFixed(1)}px, rgba(0,0,0,.14) ${mouth.toFixed(1)}px, #000 ${(mouth + 40).toFixed(1)}px)`;
    if (mask === passageKey) return;
    passageKey = mask; passageEl = el; el.dataset.taiPassage = 'on';
    el.style.setProperty('-webkit-mask-image', mask); el.style.setProperty('mask-image', mask);
  };
  let statusSampleAt = -Infinity;
  let statusNode: HTMLElement | null = null;
  const placeStatus = (f: HorizonFrame | null) => {
    if (!f || horizon.state.mode !== 'full') {
      statusNode?.style.removeProperty('top'); statusNode = null; return;
    }
    if (performance.now() - statusSampleAt < 120) return;
    statusSampleAt = performance.now();
    const node = document.querySelector<HTMLElement>('.tai-panel[data-tai-mode="full"]:not([hidden]) .taui-status');
    if (!node) return;
    statusNode = node;
    const rect = node.getBoundingClientRect();
    const header = document.querySelector('.studio-pagehead')?.getBoundingClientRect();
    const previous = parseFloat(node.style.top) || 0;
    const top = horizonStatusTop(f.u.c[1], f.u.rh, rect.height, header?.bottom ?? 0);
    const offset = top - (rect.top - previous);
    if (Math.abs(offset - previous) > 2) node.style.top = `${offset}px`;
  };
  const setHole = (f: HorizonFrame | null) => {
    setPassage(f && f.lattice && !lost && !document.hidden ? f.passage : null);
    if (!f || !f.lattice || lost || document.hidden || f.u.on * f.u.opacity <= 0.002) {
      if (holeKey) { delete root.dataset.taiHorizon; for (const key of ['--tai-hx','--tai-hy','--tai-hrx','--tai-hry','--tai-horizon-alpha']) root.style.removeProperty(key); holeKey = ''; }
      return;
    }
    const k = [f.u.c[0], f.u.c[1], f.u.win[0], f.u.win[1], f.u.on * f.u.opacity * 100].map(n => n.toFixed(1)).join(',');
    if (k === holeKey) return;
    holeKey = k;
    root.dataset.taiHorizon = 'on';
    root.style.setProperty('--tai-horizon-alpha', String(f.u.on * f.u.opacity));
    root.style.setProperty('--tai-hx', `${f.u.c[0]}px`);
    root.style.setProperty('--tai-hy', `${f.u.c[1]}px`);
    root.style.setProperty('--tai-hrx', `${f.u.win[0]}px`);
    root.style.setProperty('--tai-hry', `${f.u.win[1]}px`);
  };

  // ── quality guard (own, never persisted) ──
  let scaleIdx = 0, fpsCap = 60;
  const intervals: number[] = []; let goodRuns = 0, guardT = 0;
  let p95 = 0;

  // ── loop ──
  let raf = 0, last = performance.now(), lastDraw = -1e9, wasActive = false, disposed = false, sleeping = false, needsDraw = true;
  let fpsN = 0, fpsT = 0, drawN = 0, fps = 0, dps = 0, shaded = 0;
  const frame = (now: number) => {
    if (disposed || document.hidden || lost) { raf = 0; setHole(null); return; }
    raf = requestAnimationFrame(frame);
    const raw = now - last; last = now;
    const f = horizonFrame(now);
    fpsN++; fpsT += raw;
    if (fpsT >= 1000) { fps = (fpsN * 1000) / fpsT; dps = (drawN * 1000) / fpsT; fpsN = drawN = 0; fpsT = 0; }
    if (lost) { setHole(null); return; }
    if (!f.active) {
      placeStatus(null); setHole(null); if (wasActive) { gl.disable(gl.SCISSOR_TEST); gl.clear(gl.COLOR_BUFFER_BIT); wasActive = false; prevBox = null; }
      // v6.8.5.3 Gate A: the canvas lives app-wide; with nothing to draw it sleeps until the bus changes (mode, state,
      // a FLIP/dock move, theme, settings), instead of sampling the bus every frame on every route.
      if (f.settled && !horizon.transitioning) { sleeping = true; cancelAnimationFrame(raf); raf = 0; }
      return;
    }
    const voidMoving = voidFrame(now).animating || orbVoidFrame(now).animating;
    const target = Math.min(voidMoving ? 60 : f.targetFps, fpsCap);
    if (target === 0 && wasActive && f.settled && !needsDraw) return;      // reduced motion, nothing changed
    if (target > 0 && now - lastDraw < 1000 / target - 3 && wasActive) return;
    if (wasActive && raw < 250) {                            // a pause is not load
      intervals.push(now - lastDraw); if (intervals.length > 120) intervals.shift();
    }
    lastDraw = now; drawN++;
    try { const painted = draw(f); const error = gl.getError(); if (error !== gl.NO_ERROR) throw new Error(`GL ${error}`); setHole(painted ? f : null); placeStatus(painted ? f : null); needsDraw = false; }
    catch (error) { canvas.style.visibility = 'hidden'; lost = true; horizon.setDrawable(false); cancelAnimationFrame(raf); raf = 0; setHole(null); onFault(`Horizon drawing stopped (${error instanceof Error ? error.message : 'graphics fault'}); original backdrop preserved.`); return; }
    wasActive = true;
    // Guard: sustained p95 between OUR frames above 1.6× the target interval → step down.
    guardT += raw;
    if (guardT > 2000 && intervals.length >= 30) {
      guardT = 0;
      const s = [...intervals].sort((a, b) => a - b); p95 = s[Math.floor(s.length * 0.95)];
      const budget = (1000 / Math.max(target, 30)) * 1.6;
      if (p95 > budget) { if (scaleIdx < SCALES.length - 1) scaleIdx++; else fpsCap = Math.max(20, fpsCap - 10); goodRuns = 0; intervals.length = 0; }
      else if (++goodRuns >= 5 && (scaleIdx > 0 || fpsCap < 60)) { if (fpsCap < 60) fpsCap += 10; else scaleIdx--; goodRuns = 0; }
    }
  };

  const draw = (f: HorizonFrame) => {
    const dpr = Math.min(window.devicePixelRatio || 1, SCALES[scaleIdx]);
    const vw = innerWidth, vh = innerHeight;
    const W = Math.max(1, Math.round(vw * dpr)), H = Math.max(1, Math.round(vh * dpr));
    if (canvas.width !== W || canvas.height !== H) { canvas.width = W; canvas.height = H; prevBox = null; }
    const sx = W / vw;
    gl.viewport(0, 0, W, H);
    const b = f.bounds;
    const cur: [number, number, number, number] = [b.x, b.y, b.x + b.w, b.y + b.h];
    const u = prevBox ? [Math.min(cur[0], prevBox[0]), Math.min(cur[1], prevBox[1]), Math.max(cur[2], prevBox[2]), Math.max(cur[3], prevBox[3])] : [0, 0, vw, vh];
    prevBox = cur;
    const x0 = Math.max(0, Math.floor(u[0] * sx)), x1 = Math.min(W, Math.ceil(u[2] * sx));
    const y0 = Math.max(0, Math.floor(u[1] * sx)), y1 = Math.min(H, Math.ceil(u[3] * sx));
    if (x1 <= x0 || y1 <= y0) return false;
    gl.enable(gl.SCISSOR_TEST); gl.scissor(x0, H - y1, x1 - x0, y1 - y0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.useProgram(prog); gl.bindVertexArray(vao);
    const U = f.u, ed = edge();
    gl.uniform2f(loc.u_res, W, H); gl.uniform1f(loc.u_dpr, sx); gl.uniform2f(loc.u_view, vw, vh);
    gl.uniform2f(loc.u_c, U.c[0], U.c[1]); gl.uniform1f(loc.u_rh, U.rh); gl.uniform2f(loc.u_win, U.win[0], U.win[1]);
    for (const k of ['on', 'lens', 'depth', 'blackPoint', 'restExterior', 'ring', 'ringW', 'drag', 'oscPhase', 'beamPhase', 'inflow', 'time', 'energy', 'dark', 'opacity', 'stretch', 'breath', 'breathV', 'hot'] as const)
      gl.uniform1f(loc[`u_${k}`], U[k]);
    gl.uniform2f(loc.u_dir, U.dir[0], U.dir[1]);
    gl.uniform4fv(loc.u_rip, U.rip); gl.uniform2f(loc.u_ripGain, U.ripGain[0], U.ripGain[1]);
    gl.uniform3fv(loc.u_ringTint, U.ringTint);
    gl.uniform3f(loc.u_stage, U.stage[0], U.stage[1], U.stage[2]);
    gl.uniform3f(loc.u_aperture, U.aperture[0], U.aperture[1], U.aperture[2]); gl.uniform3f(loc.u_scan, U.scan[0], U.scan[1], U.scan[2]);
    gl.uniform4fv(loc.u_sight, U.sight); gl.uniform4fv(loc.u_scanDetail, U.scanDetail); gl.uniform4fv(loc.u_tunnel, U.tunnel); gl.uniform4fv(loc.u_tunnelB, U.tunnelB); gl.uniform2f(loc.u_win0, U.win0[0], U.win0[1]);
    gl.uniform1f(loc.u_cell, pal.cell); gl.uniform1f(loc.u_offY, ed.offY); gl.uniform1f(loc.u_crisp, ed.crisp); gl.uniform1f(loc.u_edgeA, ed.a);
    // Gate P: the composer void (and, D2, the Mini orb's) with the Surface Field's own envelope: both lattices bend identically.
    for (const [g, V, S] of [[voidFrame(), loc.u_void, loc.u_voidShape], [orbVoidFrame(), loc.u_void2, loc.u_voidShape2]] as const) {
      const w = voidUniforms(g, pal.cell); gl.uniform4fv(V, w.V); gl.uniform4fv(S, w.S);
    }
    gl.uniform3fv(loc.u_ink, pal.ink); gl.uniform3fv(loc.u_t1, pal.t1); gl.uniform3fv(loc.u_t2, pal.t2); gl.uniform3fv(loc.u_t3, pal.t3);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.disable(gl.SCISSOR_TEST);
    shaded = (x1 - x0) * (y1 - y0);
    return true;
  };

  let restores = 0, restoreTimer = 0;
  const onLost = (e: Event) => { e.preventDefault(); canvas.style.visibility = 'hidden'; prog = null; vao = null; loc = {}; lost = true; horizon.setDrawable(false); cancelAnimationFrame(raf); raf = 0; setHole(null); onFault('Horizon context lost; original backdrop preserved.'); };
  const onRestored = () => { if (disposed) return; lost = ++restores > 2 || !build(); wasActive = false; horizon.setDrawable(!lost); if (lost) { setHole(null); onFault('Horizon restore failed; original backdrop preserved. Toggle horizon to retry.'); } else { canvas.style.visibility = ''; onFault(null); sleeping = false; last = performance.now(); if (!document.hidden) raf = requestAnimationFrame(frame); } };
  const visibility = () => { cancelAnimationFrame(raf); raf = 0; sleeping = false; setHole(null); wasActive = false; if (document.hidden) { if (!lost) { gl.disable(gl.SCISSOR_TEST); gl.clear(gl.COLOR_BUFFER_BIT); } } else if (!disposed && !lost) { last = performance.now(); raf = requestAnimationFrame(frame); } };
  const wake = () => { needsDraw = true; if (!sleeping || disposed || lost || document.hidden || raf) return; sleeping = false; last = performance.now(); raf = requestAnimationFrame(frame); };
  const unWake = subscribeHorizon(wake), unVoid = subscribeVoid(() => { lastDraw = -1e9; wake(); });
  document.addEventListener('visibilitychange', visibility);
  canvas.addEventListener('webglcontextlost', onLost);
  canvas.addEventListener('webglcontextrestored', onRestored);
  raf = requestAnimationFrame(frame);
  horizon.setDrawable(true);

  return {
    stats: () => ({ fps, drawsPerSec: dps, scale: Math.min(window.devicePixelRatio || 1, SCALES[scaleIdx]), shadedMpx: shaded / 1e6,
      p95, lost, tier: edge().tier, hole: !!root.dataset.taiHorizon }),
    simulateLoss: () => { const ext = gl.getExtension('WEBGL_lose_context'); if (ext) { ext.loseContext(); restoreTimer = window.setTimeout(() => { if (!disposed) ext.restoreContext(); }, 1500); } },
    dispose: () => {
      disposed = true; placeStatus(null); horizon.setDrawable(false); cancelAnimationFrame(raf); unWake(); unVoid(); window.clearTimeout(restoreTimer); setHole(null); document.removeEventListener('visibilitychange', visibility);
      mq?.removeEventListener('change', repalette); mo?.disconnect(); unTier(); probe?.remove();
      canvas.removeEventListener('webglcontextlost', onLost); canvas.removeEventListener('webglcontextrestored', onRestored);
      releaseObjects(); gl.getExtension('WEBGL_lose_context')?.loseContext();
      canvas.remove();
    },
  };
}
