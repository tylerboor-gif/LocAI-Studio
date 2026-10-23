/* ── TAI wormhole — overlay + transition director ──────────────────────────
 *
 * Replaces the blank gap of a route change with TAI carrying the owner there.
 * The overlay canvas exists ONLY while a move runs (zero idle cost), sits above
 * the app, and never takes input. The director owns timing only; TAI, routing
 * and readiness are injected, so the same function serves the topbar, the
 * Test Lab composer and mini TAI's composer.
 *
 *   cinematic  lift TAI to centre stage → TaiScene handoff charge (1 s) →
 *              mouth opens to the viewport during TAI's dive → cruise until the
 *              destination is ready → far end opens on the destination → TAI lands
 *   quick      no lift, no dive: a TAI pulse, mouth opens from wherever TAI is
 *   reduced    a short cross-fade; TAI pulses; nothing moves
 *
 * The page swap happens only while the tunnel fully covers the viewport, and
 * the cruise holds until `ready()` resolves, so a slow destination never shows
 * a blank frame: it shows TAI travelling.
 */
import { WH_FRAG, WH_VERT } from './wormholeShader';

export type RGB = readonly [number, number, number];
export type Tempo = 'cinematic' | 'quick';
/** Eclipse: the horizon's dark grows over the page and closes back into TAI. Tunnel: the hex corridor. */
export type WormholeStyle = 'eclipse' | 'tunnel';

export interface WormholeTai {
  /** Live centre of TAI and his horizon radius, viewport CSS px. */
  geometry(): { x: number; y: number; rh: number };
  /** Bring TAI to the stage at viewport centre (from the dock or the Test Lab stage). */
  liftToStage(): Promise<void>;
  /** Put TAI where the destination keeps him (dock, or the Test Lab stage). */
  land(): Promise<void>;
  /** TaiScene `react({ kind: 'handoff' })` — the charge → shockwave → dive. */
  handoff(): void;
  /** TaiScene `react({ kind: 'pulse' })` toward the destination. */
  pulse(): void;
  /** Raise TAI above the overlay for the duration of the move. */
  raise(on: boolean): void;
}

/** The event horizon (components/tai/horizon) — the warp grows out of it. */
export interface WormholeHorizon {
  boost(b: { bend: number; drag: number; size: number; ring: number } | null): void;
}

export interface WormholeRequest {
  tai: WormholeTai;
  horizon?: WormholeHorizon;
  /** The app chrome + page that gets pulled into the wormhole (not the backdrop). */
  content: HTMLElement;
  src: RGB; dst: RGB;
  /** Swap to the destination. Called only while the tunnel covers the viewport. */
  swap(): void;
  /** Resolves when the destination has painted its first useful frame. */
  ready(): Promise<void>;
  /** Landing ripple (e.g. the Living Surface's IMPULSE_NAV at TAI). */
  landed(x: number, y: number): void;
  tempo: Tempo; reduced: boolean; dark: boolean; lift: boolean;
  /** Horizon darkness 0..1 (the owner's slider): how black the disc around TAI is. */
  darkness?: number;
  /** Default 'eclipse'. */
  style?: WormholeStyle;
  onPhase?(phase: 'lift' | 'charge' | 'open' | 'cruise' | 'waiting' | 'arrive' | 'done'): void;
}

interface Params {
  c: [number, number]; rh: number; mouth: number; exit: number; flow: number; twist: number;
  mix: number; veil: number; ring: number; alpha: number; core: number; darkness: number; tunnel: number;
}

function mountOverlay(src: RGB, dst: RGB, dark: boolean) {
  const canvas = document.createElement('canvas');
  canvas.className = 'tai-wormhole';
  canvas.setAttribute('aria-hidden', 'true');
  Object.assign(canvas.style, { position: 'fixed', inset: '0', width: '100%', height: '100%', zIndex: '900', pointerEvents: 'none' });
  document.body.append(canvas);
  const gl = canvas.getContext('webgl2', { alpha: true, premultipliedAlpha: true, antialias: false, depth: false });
  if (!gl) { canvas.remove(); return null; }
  const sh = (t: number, s: string) => { const o = gl.createShader(t)!; gl.shaderSource(o, s); gl.compileShader(o); if (!gl.getShaderParameter(o, gl.COMPILE_STATUS)) { console.warn(gl.getShaderInfoLog(o)); return null; } return o; };
  const vs = sh(gl.VERTEX_SHADER, WH_VERT), fs = sh(gl.FRAGMENT_SHADER, WH_FRAG);
  if (!vs || !fs) { canvas.remove(); return null; }
  const prog = gl.createProgram()!; gl.attachShader(prog, vs); gl.attachShader(prog, fs); gl.linkProgram(prog);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) { canvas.remove(); return null; }
  gl.useProgram(prog); gl.bindVertexArray(gl.createVertexArray());
  const U = (n: string) => gl.getUniformLocation(prog, n);
  const loc = Object.fromEntries(['u_res', 'u_dpr', 'u_c', 'u_mouth', 'u_exit', 'u_t', 'u_flow', 'u_twist', 'u_src', 'u_dst', 'u_mix', 'u_veil', 'u_ring', 'u_dark', 'u_alpha', 'u_rh', 'u_core', 'u_darkness', 'u_tunnel'].map(n => [n, U(n)]));
  const t0 = performance.now();
  return {
    draw(p: Params) {
      const dpr = Math.min(window.devicePixelRatio || 1, 1.25);
      const W = Math.round(innerWidth * dpr), H = Math.round(innerHeight * dpr);
      if (canvas.width !== W || canvas.height !== H) { canvas.width = W; canvas.height = H; }
      gl.viewport(0, 0, W, H);
      gl.uniform2f(loc.u_res, W, H); gl.uniform1f(loc.u_dpr, W / innerWidth);
      gl.uniform2f(loc.u_c, p.c[0], p.c[1]); gl.uniform1f(loc.u_mouth, p.mouth); gl.uniform1f(loc.u_exit, p.exit);
      gl.uniform1f(loc.u_t, (performance.now() - t0) / 1000); gl.uniform1f(loc.u_flow, p.flow); gl.uniform1f(loc.u_twist, p.twist);
      gl.uniform3f(loc.u_src, src[0], src[1], src[2]); gl.uniform3f(loc.u_dst, dst[0], dst[1], dst[2]);
      gl.uniform1f(loc.u_mix, p.mix); gl.uniform1f(loc.u_veil, p.veil); gl.uniform1f(loc.u_ring, p.ring);
      gl.uniform1f(loc.u_dark, dark ? 1 : 0); gl.uniform1f(loc.u_alpha, p.alpha); gl.uniform1f(loc.u_rh, p.rh); gl.uniform1f(loc.u_core, p.core); gl.uniform1f(loc.u_darkness, p.darkness); gl.uniform1f(loc.u_tunnel, p.tunnel);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    },
    dispose() { gl.getExtension('WEBGL_lose_context')?.loseContext(); canvas.remove(); },
  };
}

const easeIn = (k: number) => k * k * k;
const easeOut = (k: number) => 1 - Math.pow(1 - k, 3);
const easeInOut = (k: number) => (k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2);
const lerp = (a: number, b: number, k: number) => a + (b - a) * k;
const delay = (ms: number) => new Promise<void>(r => setTimeout(r, ms));

let running = false;
export const wormholeBusy = () => running;

export async function runWormhole(req: WormholeRequest): Promise<void> {
  if (running) return;
  running = true;
  const { tai, content } = req;
  const blocker = document.createElement('div');   // no clicks land mid-flight
  Object.assign(blocker.style, { position: 'fixed', inset: '0', zIndex: '980', cursor: 'progress' });
  document.body.append(blocker);
  const overlay = mountOverlay(req.src, req.dst, req.dark);
  const P: Params = { c: [innerWidth / 2, innerHeight / 2], mouth: 0, exit: 0, flow: 0, twist: 0, mix: 0, veil: 0, ring: 0, alpha: 1, rh: 40, core: 0, darkness: req.darkness ?? 0.75, tunnel: req.style === 'tunnel' ? 1 : 0 };
  const hz = (b: { bend: number; drag: number; size: number; ring: number } | null) => req.horizon?.boost(b);
  const cover = () => Math.hypot(Math.max(P.c[0], innerWidth - P.c[0]), Math.max(P.c[1], innerHeight - P.c[1])) * 1.06;
  let speed = 0, follow = true, raf = 0, last = performance.now();
  const loop = (now: number) => {
    const dt = Math.min(0.05, (now - last) / 1000); last = now;
    if (follow) { const g = tai.geometry(); P.c = [g.x, g.y]; P.rh = g.rh; }
    P.flow += speed * dt;
    overlay?.draw(P);
    raf = requestAnimationFrame(loop);
  };
  raf = requestAnimationFrame(loop);
  const tween = (ms: number, fn: (k: number) => void) => new Promise<void>(res => {
    const s = performance.now();
    const step = (now: number) => { const k = Math.min(1, (now - s) / ms); fn(k); if (k < 1) requestAnimationFrame(step); else res(); };
    requestAnimationFrame(step);
  });
  const warp = (scale: number, rot: number, op: number) => {
    content.style.transform = `scale(${scale}) rotate(${rot}deg)`;
    content.style.opacity = String(op);
  };
  const origin = () => {
    const r = content.getBoundingClientRect();
    content.style.transformOrigin = `${P.c[0] - r.left}px ${P.c[1] - r.top}px`;
  };

  try {
    tai.raise(true);
    if (req.reduced || !overlay) {
      // Reduced motion: a plain veil cross-fade, TAI pulses, nothing travels.
      tai.pulse();
      P.mouth = 0; P.core = 0; P.ring = 0; P.mix = 1;
      await tween(180, k => { P.veil = 0.9 * k; });
      req.swap(); await req.ready();
      if (req.lift) await tai.land();
      await tween(220, k => { P.veil = 0.9 * (1 - k); });
    } else if (req.style !== 'tunnel') {
      /* ── Eclipse ── one gesture: TAI's dark grows over the page, holds, and closes back into him.
         No rotation, no streaks, no colour wash. Accelerates in like a fall, settles out like a landing. */
      const cine = req.tempo === 'cinematic';
      if (cine && req.lift) {
        req.onPhase?.('lift');
        const lifted = tai.liftToStage();
        await tween(520, k => { const e = easeInOut(k); P.core = e; P.ring = 0.9 * e; P.mouth = P.rh; hz({ bend: lerp(1, 1.2, e), drag: 0, size: 1, ring: 1 }); });
        await lifted;
      }
      P.core = 1; P.ring = 0.9;
      origin();
      if (cine) {
        req.onPhase?.('charge');
        tai.handoff();
        await tween(700, k => {
          const e = easeInOut(k);
          hz({ bend: lerp(1.2, 1.6, e), drag: lerp(0, 0.6, e), size: lerp(1, 1.06, e), ring: 0 });
          P.mouth = P.rh; P.veil = 0.12 * e;
          warp(lerp(1, 0.99, e), 0, 1);
        });
      } else tai.pulse();
      req.onPhase?.('open');
      await tween(cine ? 520 : 300, k => {
        const e = easeIn(k);
        P.mouth = lerp(P.rh, cover(), e); P.veil = lerp(cine ? 0.12 : 0, 0.3, e);
        hz({ bend: cine ? 1.6 : lerp(1, 1.4, e), drag: cine ? 0.6 : 0.3 * e, size: 1.06, ring: 0 });
        warp(lerp(cine ? 0.99 : 1, 0.96, e), 0, 1 - 0.6 * e);
      });
      req.onPhase?.('cruise');
      req.swap();
      content.style.opacity = '0';
      let waited = false;
      const slow = setTimeout(() => { waited = true; req.onPhase?.('waiting'); }, 1500);
      await Promise.all([req.ready(), delay(cine ? 200 : 80)]);
      clearTimeout(slow);
      if (waited) await delay(120);
      req.onPhase?.('arrive');
      hz(null);
      origin();
      let landed = false;
      const from = P.mouth;
      await tween(cine ? 620 : 360, k => {
        const e = easeOut(k);
        P.mouth = lerp(from, P.rh, e); P.veil = lerp(0.3, 0, e);
        warp(lerp(1.02, 1, e), 0, Math.min(1, 0.25 + e));
        if (!landed && k > 0.55) { landed = true; void tai.land(); }
        P.core = k < 0.75 ? 1 : 1 - (k - 0.75) / 0.25; P.ring = 0.9 * P.core;
      });
    } else {
      if (req.tempo === 'cinematic') {
        // 1 · lift: TAI rises to centre stage; his black hole forms around him and stays for the whole move.
        if (req.lift) {
          req.onPhase?.('lift');
          const lifted = tai.liftToStage();
          await tween(560, k => { const e = easeInOut(k); P.core = e; P.ring = e; P.mouth = P.rh; P.veil = 0.08 * e; hz({ bend: lerp(1, 1.3, e), drag: 0, size: 1, ring: 1 }); });
          await lifted;
        }
        P.core = 1; P.ring = Math.max(P.ring, 1);
        // 2 · charge: TaiScene's handoff charge. The event horizon winds the Living Surface hexes into a spiral.
        req.onPhase?.('charge');
        tai.handoff(); origin();
        await tween(1000, k => {
          const e = easeInOut(k);
          hz({ bend: lerp(1.3, 2.3, e), drag: lerp(0, 2.6, e), size: lerp(1, 1.12, e), ring: 0 });
          P.mouth = P.rh; P.ring = lerp(1, 1.5, e); P.veil = lerp(0.08, 0.2, e); P.mix = 0.3 * e;
          speed = 0.6 * e; warp(lerp(1, 0.975, e), lerp(0, -1.2, e), lerp(1, 0.8, e));
        });
        // 3 · open: space opens OUTWARD from the ring; TAI and his horizon stay exactly where they are.
        req.onPhase?.('open');
        await tween(600, k => {
          const e = easeIn(k);
          P.mouth = lerp(P.rh, cover(), e); P.twist = 0.6 * e; P.mix = lerp(0.3, 0.7, e); P.veil = lerp(0.2, 0.45, e);
          hz({ bend: 2.3, drag: lerp(2.6, 4, e), size: 1.12, ring: 0 });
          speed = lerp(0.6, 4.5, e); warp(lerp(0.975, 0.8, e), lerp(-1.2, -7, e), lerp(0.8, 0, e));
        });
      } else {
        // Quick (the hop): TAI pulses where he is; his black hole appears and space opens out of its ring.
        tai.pulse(); origin();
        await tween(440, k => {
          const e = easeIn(k);
          P.core = Math.min(1, k * 4); P.ring = 1.2 * Math.min(1, k * 4);
          P.mouth = lerp(P.rh, cover(), e); P.twist = 0.5 * e; P.mix = 0.6 * e; P.veil = lerp(0.1, 0.45, e);
          hz({ bend: lerp(1.2, 2.2, e), drag: lerp(0.5, 3, e), size: 1.1, ring: 0 });
          speed = lerp(1.5, 4, e); warp(lerp(1, 0.88, e), lerp(0, -4, e), 1 - e);
        });
      }

      // Cruise: the page swaps under full cover and the tunnel holds until the destination is ready.
      req.onPhase?.('cruise');
      req.swap();
      content.style.opacity = '0';
      const minCruise = req.tempo === 'cinematic' ? 380 : 140;
      let waited = false;
      const slow = setTimeout(() => { waited = true; req.onPhase?.('waiting'); }, 1500);
      await Promise.all([req.ready(), delay(minCruise)]);
      clearTimeout(slow);
      if (waited) await delay(150);

      // Arrive: the destination opens outward from the ring, around TAI; TAI then carries his horizon home.
      req.onPhase?.('arrive');
      hz(null);
      origin();
      const arrive = req.tempo === 'cinematic' ? 780 : 480;
      let landed = false;
      const end = cover();
      await tween(arrive, k => {
        const e = easeOut(k);
        P.exit = lerp(P.rh, end * 1.02, e); P.mix = lerp(0.7, 1, e); P.veil = lerp(0.45, 0, e);
        speed = lerp(4.5, 0.5, e); warp(lerp(1.2, 1, e), lerp(5, 0, e), Math.min(1, e * 1.6));
        if (!landed && k > 0.3) { landed = true; void tai.land(); }
        // the disc rides with TAI to his landing spot, then hands over to the real horizon / dock ring
        P.core = k < 0.7 ? 1 : 1 - (k - 0.7) / 0.3; P.ring = 1.4 * P.core;
      });
    }
    const g = tai.geometry();
    req.landed(g.x, g.y);
  } finally {
    cancelAnimationFrame(raf);
    hz(null);
    overlay?.dispose();
    blocker.remove();
    content.style.transform = ''; content.style.opacity = ''; content.style.transformOrigin = '';
    tai.raise(false);
    req.onPhase?.('done');
    running = false;
  }
}
