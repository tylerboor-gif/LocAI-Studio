/* ── WebGL2 field renderer (v5.0) ─────────────────────────────────────────────
 *
 * Tier A. One context, one program, one triangle, one draw call per frame.
 *
 * THE WHOLE APP SPENDS EXACTLY ONE WEBGL CONTEXT (C14). Safari has a hard
 * ceiling on live contexts — historically around sixteen — and reclaims them by
 * killing the oldest when something else needs one. A per-pane field would have
 * burned that budget and then started losing panes at random. One full-bleed
 * surface is not only cheaper, it is the only version that cannot be starved.
 *
 * CONTEXT LOSS IS EXPECTED HERE, NOT EXCEPTIONAL. This machine may hold twelve
 * gigabytes of model weights on the same GPU, and Safari drops contexts under
 * memory pressure and on tab backgrounding. `webglcontextlost` is therefore a
 * normal event with a designed response — demote to Canvas2D and carry on — not
 * an error path. It must never throw: every page in this app is keep-alive, and
 * one throw in a render path is a white screen for the whole application.
 */

import { VERT, FRAG } from './field.glsl';
import { MAX_IMPULSES, IMPULSE_STRIDE, packImpulses, hasLiveImpulses } from './impulses';
import { pointer, dwellSeconds } from './pointerBus';
import { createProbe, readPalette, mixPalette, type FieldPalette } from './palette';
import { type FieldRenderer, normaliseSpeed, normaliseDwell } from './renderer';
import { voidFrame, voidVersion } from './voidField';
import { cellRelativeVoid } from './voidLattice';

type Uniforms = Record<string, WebGLUniformLocation | null>;

const UNIFORM_NAMES = [
  'u_res', 'u_time', 'u_pointer', 'u_pointerActive', 'u_speed', 'u_dwell',
  'u_impulses', 'u_impulseCount', 'u_ink', 'u_tint1', 'u_tint2', 'u_tint3',
  'u_strength', 'u_cell', 'u_reveal', 'u_dpr', 'u_ambient', 'u_void', 'u_voidShape',
] as const;

function compile(gl: WebGL2RenderingContext, type: number, src: string): WebGLShader | null {
  const sh = gl.createShader(type);
  if (!sh) return null;
  gl.shaderSource(sh, src);
  gl.compileShader(sh);
  if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
    // Loud in the console, silent to the user, and non-fatal: the caller
    // demotes to Canvas2D. A shader that will not compile on one browser is a
    // reason to draw differently, never a reason to break the app.
    console.warn(
      '[surface] shader compile failed; falling back to Canvas2D\n',
      gl.getShaderInfoLog(sh),
    );
    gl.deleteShader(sh);
    return null;
  }
  return sh;
}

/**
 * Build the renderer, or return null if this browser cannot run it.
 *
 * Null is a real answer, not a failure: `SurfaceField` reads it as "this tier is
 * not available here" and takes the Canvas2D path. Nothing throws.
 */
export function createWebglRenderer(
  canvas: HTMLCanvasElement,
  shell: HTMLElement,
  onContextLost: () => void,
): FieldRenderer | null {
  const gl = canvas.getContext('webgl2', {
    alpha: true,
    antialias: false,       // the lattice antialiases itself analytically via fwidth
    depth: false,
    stencil: false,
    desynchronized: true,   // let the compositor run ahead; this is decoration
    powerPreference: 'low-power',
    preserveDrawingBuffer: false,
  }) as WebGL2RenderingContext | null;
  if (!gl) return null;

  const vs = compile(gl, gl.VERTEX_SHADER, VERT);
  const fs = vs ? compile(gl, gl.FRAGMENT_SHADER, FRAG) : null;
  if (!vs || !fs) {
    if (vs) gl.deleteShader(vs);
    if (fs) gl.deleteShader(fs);
    return null;
  }

  const program = gl.createProgram();
  if (!program) return null;
  gl.attachShader(program, vs);
  gl.attachShader(program, fs);
  gl.linkProgram(program);
  // Shaders are deleted immediately after linking: the program holds its own
  // reference, so these objects are dead weight from here on.
  gl.deleteShader(vs);
  gl.deleteShader(fs);

  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    console.warn('[surface] program link failed\n', gl.getProgramInfoLog(program));
    gl.deleteProgram(program);
    return null;
  }

  const u: Uniforms = {};
  for (const name of UNIFORM_NAMES) u[name] = gl.getUniformLocation(program, name);

  // WebGL2 requires a bound vertex array object even when the shader uses no
  // attributes. The default VAO exists but binding an explicit one keeps this
  // renderer from depending on whatever global state anything else left behind.
  const vao = gl.createVertexArray();
  gl.bindVertexArray(vao);

  gl.useProgram(program);
  gl.disable(gl.DEPTH_TEST);
  gl.enable(gl.BLEND);
  // Premultiplied source, matching the shader's `vec4(col * a, a)`.
  gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
  gl.clearColor(0, 0, 0, 0);

  const probe = createProbe(shell);
  let palette: FieldPalette = readPalette(shell, probe);
  /** v5.2.7 — cross-fade state. See `repalette`. */
  let fadeFrom: FieldPalette | null = null;
  let fadeTo: FieldPalette | null = null;
  let fadeStart = 0;
  /** Long enough to read as a change of light rather than a cut; short enough
   *  that moving along a row of doors does not lag behind the cursor. */
  const FADE_MS = 420;

  const impulseBuf = new Float32Array(MAX_IMPULSES * IMPULSE_STRIDE);
  let cssW = 0, cssH = 0, dprNow = 1;
  const startedAt = performance.now();
  let reveal = 0;
  let lastDrawnAt = 0;
  let lastVoidVersion = -1;
  let destroyed = false;

  const onLost = (e: Event) => {
    // Preventing the default is what makes restoration possible at all —
    // without it the context is gone permanently. We do not attempt to restore
    // in place: demoting to Canvas2D is deterministic, whereas waiting for a
    // restore that may never arrive leaves a blank layer and no explanation.
    e.preventDefault();
    if (!destroyed) onContextLost();
  };
  canvas.addEventListener('webglcontextlost', onLost as EventListener, false);

  return {
    kind: 'webgl' as const,
    resize(w, h, dpr) {
      cssW = w; cssH = h; dprNow = dpr;
      const bw = Math.max(1, Math.round(w * dpr));
      const bh = Math.max(1, Math.round(h * dpr));
      if (canvas.width !== bw || canvas.height !== bh) {
        canvas.width = bw;
        canvas.height = bh;
      }
      gl.viewport(0, 0, bw, bh);
    },

    /* v5.2.7 — start a cross-fade rather than swapping. `readPalette` still
       happens exactly once per change; what changed is that the value it
       returns becomes a TARGET the frame loop eases toward, using numbers it
       already has in hand. No new style reads, no new work per frame beyond one
       lerp of five colours. */
    repalette() {
      fadeFrom = palette;
      fadeTo = readPalette(shell, probe);
      fadeStart = performance.now();
    },

    frame(now) {
      if (destroyed || gl.isContextLost()) return 0;

      if (fadeTo && fadeFrom) {
        const t = (now - fadeStart) / FADE_MS;
        // Cosine ease: no discontinuity at either end, which is the whole point
        // — a linear fade still lands with a visible stop.
        const eased = t >= 1 ? 1 : 0.5 - Math.cos(Math.PI * Math.max(0, t)) / 2;
        palette = mixPalette(fadeFrom, fadeTo, eased);
        if (t >= 1) { palette = fadeTo; fadeFrom = null; fadeTo = null; }
      }

      const active = pointer.inside && !pointer.reduced;
      const live = hasLiveImpulses(now);
      // v6.8.5.2: the composer void. Its geometry or emergence changing is a reason to draw, like an impulse.
      const vd = voidFrame(now), vv = voidVersion(), voidChanged = vv !== lastVoidVersion || vd.animating;
      lastVoidVersion = vv;

      /* STILL BY DEFAULT, ALIVE ON PROXIMITY.
       *
       * With the pointer away from the window and nothing decaying, there is
       * nothing to animate — so we draw nothing and burn no GPU at all. This is
       * not only a battery decision: an app that animates in the background is
       * an app competing with a local generation for the same silicon.
       *
       * The last frame stays on screen because `preserveDrawingBuffer` is
       * false but the compositor keeps the surface until it is redrawn. One
       * keepalive redraw every ~2s guards against a compositor that discards
       * it, at a cost of half a frame per second. */
      // `palette.ambient` is the Welcome exception: a surface that moves on
      // its own cannot be allowed to idle, or it stutters to a halt the moment
      // the pointer leaves the window. Everywhere else ambient is 0 and this
      // guard still means a still app costs nothing.
      if (!active && !live && !voidChanged && palette.ambient <= 0 && reveal >= 1 && now - lastDrawnAt < 2000) return 0;

      const t0 = performance.now();

      // Read the interval BEFORE `lastDrawnAt` is overwritten below. Measuring
      // it afterwards yields zero, every time, and a watchdog that always
      // measures zero is worse than no watchdog — it reports health it never
      // checked.
      const gap = lastDrawnAt === 0 ? 0 : now - lastDrawnAt;

      // ~340ms fade in, so a slow first shader compile reads as the surface
      // arriving rather than as a flash of empty canvas.
      reveal = Math.min(1, (now - startedAt) / 340);

      const count = packImpulses(now, impulseBuf);

      gl.useProgram(program);
      gl.bindVertexArray(vao);

      gl.uniform2f(u.u_res, cssW, cssH);
      gl.uniform1f(u.u_time, (now - startedAt) / 1000);
      gl.uniform2f(u.u_pointer, pointer.x, pointer.y);
      gl.uniform1f(u.u_pointerActive, active ? 1 : 0);
      gl.uniform1f(u.u_speed, normaliseSpeed(pointer.speed));
      gl.uniform1f(u.u_dwell, normaliseDwell(dwellSeconds(now)));
      gl.uniform4fv(u.u_impulses, impulseBuf);
      gl.uniform1i(u.u_impulseCount, count);
      gl.uniform3fv(u.u_ink, palette.ink);
      gl.uniform3fv(u.u_tint1, palette.t1);
      gl.uniform3fv(u.u_tint2, palette.t2);
      gl.uniform3fv(u.u_tint3, palette.t3);
      gl.uniform1f(u.u_strength, palette.strength);
      gl.uniform1f(u.u_cell, palette.cell);
      gl.uniform1f(u.u_reveal, reveal);
      gl.uniform1f(u.u_dpr, dprNow);
      gl.uniform1f(u.u_ambient, palette.ambient);
      if (vd.geom && vd.amount > 0) {
        gl.uniform4f(u.u_void, vd.geom.x + vd.geom.w / 2, vd.geom.y + vd.geom.h / 2, vd.geom.w / 2, vd.geom.h / 2);
        const local = cellRelativeVoid({ geom: vd.geom, band: vd.band, push: vd.push }, palette.cell);
        gl.uniform4f(u.u_voidShape, vd.geom.r, local.band, local.push, vd.amount);
      } else gl.uniform4f(u.u_voidShape, 0, 0, 0, 0);

      gl.clear(gl.COLOR_BUFFER_BIT);
      gl.drawArrays(gl.TRIANGLES, 0, 3);

      lastDrawnAt = now;

      /* WHAT THIS NUMBER IS, AND WHAT IT IS NOT.
       *
       * This is our CPU cost: uniform uploads plus issuing the draw. It is NOT
       * GPU time — `drawArrays` returns immediately and the work happens later,
       * and the only honest way to read GPU time is
       * `EXT_disjoint_timer_query_webgl2`, which Safari does not expose.
       *
       * So the watchdog is fed a deliberately conservative composite: our own
       * measurable cost, plus a penalty when the frame interval itself blows
       * out badly enough that something is genuinely stalling. A single long
       * frame during a route change is normal and must not cost anybody their
       * animation, which is why the threshold is two missed frames rather than
       * one, and why `tier.ts` takes a p95 rather than a maximum. */
      const cpu = performance.now() - t0;
      const stall = gap > 34 ? Math.min(gap - 16.7, 40) : 0;
      return cpu + stall;
    },

    destroy() {
      if (destroyed) return;
      destroyed = true;
      canvas.removeEventListener('webglcontextlost', onLost as EventListener);
      probe.remove();
      if (!gl.isContextLost()) {
        gl.deleteProgram(program);
        gl.deleteVertexArray(vao);
      }
      // Hand the context back deterministically rather than leaving it for the
      // collector — see the Safari context ceiling above.
      gl.getExtension('WEBGL_lose_context')?.loseContext();
    },
  };
}
