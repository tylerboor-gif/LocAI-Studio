// ── pocket/goo.ts (v6.8.8.14 session 2, Gate A1) — the living composer's body ──
//
// Ty's approved prototype (design/tia-ios-companion, goo.js; D36 and D52), in TypeScript. Every piece of the composer is a soft shape: the bar, each control, the
// open panel, the frames on the stage. Shapes of one group melt together where they touch, so a control is not placed beside the composer, it buds out of it.
// Springs move them, and any words riding on a shape follow the same springs.
//   group 0  the void      black inside, a lit edge (LocAI's composer void: src/styles/71-v6852-void.css, src/surface/voidGlsl.ts)
//   group 1  the membrane  a see-through skin on the stage, where pictures grow
//
// Changed from it: words, places and what can be pressed never depend on the drawing. Where WebGL2 is missing, or iOS took the canvas away, each shape is
// drawn flat by its own element (`data-flat`), in the same place. Calm snaps with no overshoot; Reduce Motion puts everything where it belongs at once.
export type RGB = readonly [number, number, number];
interface Rect { x: number; y: number; w: number; h: number; r?: number }
export interface GooSpec extends Rect {
  /** 0 the void, 1 the membrane */ g?: 0 | 1; /** how lit its edge is, 0..1 */ a?: number; tint?: RGB | null; el?: HTMLElement | null;
  /** it buds out of this shape, or this place */ from?: string | Rect | null; /** it starts at the size of `from`, as a cell divides */ split?: boolean; after?: number; stiff?: number; damp?: number; /** how far it reaches down into the body it grows from */ xb?: number; keep?: boolean; now?: boolean;
}
export interface GooShape { id: string; x: number; y: number; w: number; h: number; r: number; T: { x: number; y: number; w: number; h: number; r: number }; el: HTMLElement | null; dying: boolean }
interface Shape extends GooShape { v: { x: number; y: number; w: number; h: number; r: number }; g: 0 | 1; a: number; tint: RGB | null; xb: number; stiff: number; damp: number; hold: number; merging: boolean; keep: boolean; ew: number; eh: number }
const MAX = 34, K = ['x', 'y', 'w', 'h', 'r'] as const;
const VS = '#version 300 es\nin vec2 a;void main(){gl_Position=vec4(a,0.,1.);}';
const FS = `#version 300 es
precision highp float; out vec4 o;
uniform vec2 res; uniform float dpr,t,dark,wob,live; uniform vec2 wc; uniform int n; uniform vec3 acc;
uniform vec4 B[${MAX}]; uniform vec4 C[${MAX}]; uniform vec3 T[${MAX}];
float box(vec2 p,vec4 b,float r){ vec2 q=abs(p-b.xy)-b.zw+r; return length(max(q,0.))+min(max(q.x,q.y),0.)-r; }
float sm(float a,float b,float k){ float h=max(k-abs(a-b),0.)/k; return min(a,b)-h*h*k*.25; }
vec2 field(vec2 p){ float a=1e4,b=1e4; for(int i=0;i<n;i++){ float d=box(p,B[i],C[i].x); if(C[i].y<.5) a=sm(a,d,16.); else b=sm(b,d,20.); } return vec2(a,b); }
vec4 hue(vec2 p){ vec4 s=vec4(0.); float gw=.0001; for(int i=0;i<n;i++){ if(C[i].y>.5) continue; float d=box(p,B[i],C[i].x),w=exp(-max(d,-6.)*.16); s+=vec4(T[i],C[i].z)*w; gw+=w; } return s/gw; }
void main(){
  vec2 p=vec2(gl_FragCoord.x,res.y*dpr-gl_FragCoord.y)/dpr; float g;
  float rl=length(p-wc); vec2 q=p; q.y+=live*(.55*sin(p.x*.021+t*1.15)+.35*sin(p.x*.047-t*.8)); q.x+=live*.4*sin(p.y*.030+t*.9);
  if(wob>.01){ float s=wob*2.6*sin(rl*.085-t*15.)*exp(-rl*.0085); q+=normalize(p-wc+.001)*s; }
  vec2 f=field(q); if(min(f.x,f.y)>46.){ o=vec4(0.); return; } float e=.8; vec2 fx=field(q+vec2(e,0.)), fy=field(q+vec2(0.,e)); vec4 hu=hue(q); g=hu.a; vec3 tc=hu.rgb;
  float px=.75/dpr*1.4; vec4 col=vec4(0.);
  { float d=f.y; if(d<40.){ vec2 nn=normalize(vec2(fx.y-d,fy.y-d)+1e-5); float in1=smoothstep(px,-px,d);
    vec3 c=mix(vec3(.93,.95,1.),mix(vec3(.02,.028,.06),acc*.16,.5),dark); float a1=in1*mix(.55,.62,dark);
    float inner=exp(min(d,0.)*.075)*in1; c=mix(c,acc,inner*.5); a1=max(a1,inner*.34);
    float rim=exp(-pow((d+1.)/1.15,2.)); vec3 rc=mix(acc,vec3(1.),.42*dark+.22*max(0.,-nn.y)); c=mix(c,rc,rim); a1=max(a1,rim*(.62+.30*max(0.,nn.y)));
    float hal=exp(-max(d,0.)*.10)*(1.-in1)*.20; c=mix(c,acc,step(.0001,hal)*(1.-in1)*(1.-rim)); a1=max(a1,hal); col=vec4(c*a1,a1); } }
  { float d=f.x; if(d<46.){ vec2 nn=normalize(vec2(fx.x-d,fy.x-d)+1e-5); float in0=smoothstep(px,-px,d), deep=clamp(-d/46.,0.,1.);
    vec3 c=mix(vec3(.020,.027,.095),vec3(.0,.0,.004),smoothstep(0.,.75,deep)); c+=tc*(.12*exp(min(d,0.)*.11)+.05*g);
    float lit=.50+.50*smoothstep(-.35,.95,nn.y); float warm=smoothstep(.55,1.,abs(nn.x))*smoothstep(-.4,.4,nn.y);
    vec3 rc=mix(vec3(.886,.925,1.),vec3(1.,.776,.706),warm*.7); rc=mix(rc,tc*1.1+.10,.40+.42*g);
    float rim=exp(-pow((d+1.05)/1.05,2.)); c=mix(c,rc,rim*lit); float a0=in0;
    float hal=(1.-in0)*exp(-max(d,0.)*.085)*mix(.5,1.,live); vec3 hc=mix(vec3(.05,.08,.2),tc*.9,dark); float ha=hal*mix(.20,.26+.12*g,dark);
    vec4 v=vec4(c*a0,a0); v+=vec4(hc*ha,ha*mix(1.,.55,dark))*(1.-a0); col=v+col*(1.-v.a); } }
  o=col;
}`;
interface Program { gl: WebGL2RenderingContext; p: WebGLProgram; U: Record<string, WebGLUniformLocation | null> }
function program(canvas: HTMLCanvasElement): Program | null {
  const gl = canvas.getContext('webgl2', { alpha: true, premultipliedAlpha: true, antialias: false }); if (!gl) return null;
  try {
    const p = gl.createProgram(); for (const [k, s] of [[gl.VERTEX_SHADER, VS], [gl.FRAGMENT_SHADER, FS]] as const) { const h = gl.createShader(k)!; gl.shaderSource(h, s); gl.compileShader(h); gl.attachShader(p, h); }
    gl.linkProgram(p); if (!gl.getProgramParameter(p, gl.LINK_STATUS)) return null;
    const U: Program['U'] = {}; for (const k of ['res', 'dpr', 't', 'dark', 'wob', 'live', 'wc', 'n', 'acc', 'B', 'C', 'T']) U[k] = gl.getUniformLocation(p, k);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW); const at = gl.getAttribLocation(p, 'a'); gl.enableVertexAttribArray(at); gl.vertexAttribPointer(at, 2, gl.FLOAT, false, 0, 0);
    return { gl, p, U };
  } catch { return null; }
}
export interface GooOptions { reduced?: () => boolean; raf?: (f: (t: number) => void) => number; caf?: (n: number) => void; flat?: boolean }
export function createGoo(canvas: HTMLCanvasElement, o: GooOptions = {}) {
  const still = globalThis.matchMedia?.('(prefers-reduced-motion: reduce)'), reduced = o.reduced ?? (() => still?.matches === true), raf = o.raf ?? (f => requestAnimationFrame(f)), caf = o.caf ?? (n => cancelAnimationFrame(n));
  let G = o.flat ? null : program(canvas); const S = new Map<string, Shape>(), B = new Float32Array(MAX * 4), C = new Float32Array(MAX * 4), HU = new Float32Array(MAX * 3);
  let W = 1, H = 1, dpr = 1, t = 0, last = 0, frame = 0, running = false, dark = 1, darkT = 1, wob = 0, wc: [number, number] = [0, 0], acc: number[] = [.6, .72, 1], accT: RGB = [.6, .72, 1], blank = false, live = 1, crisp = false, painted = 0;
  const flat = () => { canvas.dataset.flat = G ? 'no' : 'yes'; canvas.parentElement?.toggleAttribute('data-flat', !G); };
  flat();
  const lost = (e: Event) => { e.preventDefault(); G = null; flat(); wake(); }, back = () => { G = program(canvas); flat(); wake(); };
  canvas.addEventListener('webglcontextlost', lost); canvas.addEventListener('webglcontextrestored', back);
  function resize() { const b = canvas.parentElement; W = b?.clientWidth || 1; H = b?.clientHeight || 1; dpr = Math.min(globalThis.devicePixelRatio || 1, 2); canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr); wake(); }
  const snap = (s: Shape) => { for (const k of K) { s[k] = s.T[k]; s.v[k] = 0; } s.hold = 0; };
  const kill = (s: Shape) => { s.el?.remove(); S.delete(s.id); };
  const at = (f: string | Rect | null | undefined): Rect | null => (typeof f === 'string' ? S.get(f) ?? null : f ?? null);
  /** Put a shape somewhere. The first time it buds out of `from`; after that it goes from where it is. */
  function set(id: string, q: GooSpec): GooShape {
    let s = S.get(id);
    if (!s) { const f = at(q.from), small = f && !q.split; s = { id, x: f ? f.x : q.x, y: f ? f.y : q.y, w: f ? (small ? 6 : f.w) : q.w, h: f ? (small ? 6 : f.h) : q.h, r: f ? (small ? 3 : f.r ?? 3) : q.r ?? 0, v: { x: 0, y: 0, w: 0, h: 0, r: 0 }, T: { x: q.x, y: q.y, w: q.w, h: q.h, r: q.r ?? Math.min(q.w, q.h) / 2 }, el: null, dying: false, merging: false, g: 0, a: 0, tint: null, xb: 0, stiff: 190, damp: 17, hold: 0, keep: false, ew: -1, eh: -1 }; S.set(id, s); }
    s.dying = s.merging = false; s.T = { x: q.x, y: q.y, w: q.w, h: q.h, r: q.r ?? Math.min(q.w, q.h) / 2 };
    s.g = q.g ?? 0; s.a = q.a ?? 0; s.tint = q.tint ?? null; s.xb = q.xb ?? 0; s.stiff = (q.stiff ?? 190) * (crisp ? 2 : 1); s.damp = crisp ? 2 * Math.sqrt(s.stiff) : q.damp ?? 17; s.keep = !!q.keep;
    if (q.after) s.hold = Math.max(s.hold, crisp ? Math.min(.12, q.after * .3) : q.after);
    if (q.el !== undefined && q.el !== s.el) { s.el?.remove(); s.el = q.el; s.ew = s.eh = -1; }
    if (s.el) s.el.style.pointerEvents = ''; if (reduced() || q.now) snap(s); wake(); return s;
  }
  /** Pull a shape back into another one, then forget it. */
  function drop(id: string, into?: string | Partial<Rect> | null, after = 0) {
    const s = S.get(id); if (!s || s.dying) return; const f = typeof into === 'string' ? S.get(into) : undefined, to = f ? f.T : into && typeof into === 'object' ? into : null;
    s.dying = true; s.hold = after; s.T = { x: to?.x ?? s.x, y: to?.y ?? s.y, w: 4, h: 4, r: 2 }; s.stiff = 150; s.damp = 21; if (s.el) { s.el.style.pointerEvents = 'none'; s.el.setAttribute('aria-hidden', 'true'); s.el.tabIndex = -1; } if (reduced()) kill(s); wake();
  }
  /** Slide a shape into another at full size, like two cells becoming one. */
  function merge(id: string, into: string) { const s = S.get(id), f = S.get(into); if (!s || !f) return drop(id, into); s.dying = s.merging = true; s.T = { ...f.T }; s.stiff = 170; s.damp = 24; if (s.el) s.el.style.pointerEvents = 'none'; if (reduced()) kill(s); wake(); }
  function rename(a: string, b: string) { const s = S.get(a); if (!s || a === b) return; const old = S.get(b); if (old) kill(old); S.delete(a); s.id = b; S.set(b, s); }
  function poke(x: number, y: number, amount = 1) { if (reduced() || crisp) return; wc = [x, y]; wob = Math.min(1.6, wob + amount); wake(); }
  /** Moves everything by `dt` seconds and says whether anything still moves. */
  function step(dt: number): boolean {
    if (!reduced()) t += dt; live += ((crisp ? 0 : 1) - live) * (1 - Math.exp(-dt * 5)); dark += (darkT - dark) * (1 - Math.exp(-dt * 6)); wob *= Math.exp(-dt * 4.2); if (wob < .004) wob = 0;
    const q = 1 - Math.exp(-dt * 5); let moves = wob > 0 || Math.abs(darkT - dark) > .004; for (let i = 0; i < 3; i++) acc[i]! += (accT[i]! - acc[i]!) * q;
    for (const s of [...S.values()]) {
      if (s.hold > 0) { s.hold -= dt; moves = true; } else { const c = Math.max(1, Math.ceil(dt / .010)), h = dt / c; for (let i = 0; i < c; i++) for (const k of K) { s.v[k] += (s.stiff * (s.T[k] - s[k]) - s.damp * s.v[k]) * h; s[k] += s.v[k] * h; } }
      if (s.dying && s.hold <= 0 && (s.merging ? Math.abs(s.x - s.T.x) < 4 && Math.abs(s.y - s.T.y) < 4 && Math.abs(s.w - s.T.w) < 5 : s.w < 9 && s.h < 9)) { kill(s); moves = true; continue; }
      let off = 0; for (const k of K) off += Math.abs(s.T[k] - s[k]) + Math.abs(s.v[k]) * .05; if (off < .15) { for (const k of K) { s[k] = s.T[k]; s.v[k] = 0; } } else moves = true;
      if (!s.el) continue;
      const w = Math.max(2, s.w), h = Math.max(2, s.h), grown = s.dying ? Math.min(1, (s.w - 20) / 60) * .5 : Math.min(w / (s.T.w || 1), h / (s.T.h || 1)), shown = s.keep ? 1 : s.dying ? Math.max(0, grown) : Math.max(0, Math.min(1, (grown - .72) / .22)), st = s.el.style;
      if (!s.dying) { if (s.ew !== s.T.w) { s.ew = s.T.w; st.width = `${s.T.w}px`; } if (s.eh !== s.T.h) { s.eh = s.T.h; st.height = `${s.T.h}px`; } st.visibility = shown > .02 ? 'visible' : 'hidden'; }
      st.transform = `translate(${s.x - s.ew / 2}px,${s.y - s.eh / 2}px)`; st.opacity = String(shown); if (!G) { st.setProperty('--flat-r', `${s.T.r}px`); st.setProperty('--flat-t', `rgb(${(s.tint ?? acc as unknown as RGB).map(v => Math.round(v * 255)).join(' ')})`); }
    }
    return moves;
  }
  function paint() {
    if (!G) return; const { gl, p, U } = G; let n = 0;
    for (const s of S.values()) {
      if (n >= MAX || (s.hold > 0 && s.w < 8)) continue; const w = Math.max(2, s.w), h = Math.max(2, s.h), r = Math.max(1, Math.min(s.r, w / 2, h / 2)), i = n * 4, xb = s.xb ? s.xb * Math.min(1, s.h / (s.T.h || 1)) : 0, hu = s.tint ?? acc;
      B[i] = s.x; B[i + 1] = s.y + xb / 2; B[i + 2] = w / 2; B[i + 3] = (h + xb) / 2; C[i] = r; C[i + 1] = s.g; C[i + 2] = s.a; C[i + 3] = 1; HU[n * 3] = hu[0]!; HU[n * 3 + 1] = hu[1]!; HU[n * 3 + 2] = hu[2]!; n++;
    }
    gl.viewport(0, 0, canvas.width, canvas.height); gl.disable(gl.SCISSOR_TEST); gl.clearColor(0, 0, 0, 0);
    if (!n) { if (!blank) gl.clear(gl.COLOR_BUFFER_BIT); blank = true; return; } blank = false; gl.clear(gl.COLOR_BUFFER_BIT); painted++;
    // Only the rows the shapes stand in are painted.
    let y0 = 1e5, y1 = -1e5; for (let i = 0; i < n; i++) { y0 = Math.min(y0, B[i * 4 + 1]! - B[i * 4 + 3]!); y1 = Math.max(y1, B[i * 4 + 1]! + B[i * 4 + 3]!); } y0 = Math.max(0, y0 - 50); y1 = Math.min(H, y1 + 50);
    gl.enable(gl.SCISSOR_TEST); gl.scissor(0, Math.max(0, Math.floor((H - y1) * dpr)), canvas.width, Math.max(1, Math.ceil((y1 - y0) * dpr)));
    gl.useProgram(p); gl.uniform2f(U.res!, W, canvas.height / dpr); gl.uniform1f(U.dpr!, dpr); gl.uniform1f(U.t!, t % 1000); gl.uniform1f(U.dark!, dark); gl.uniform1f(U.wob!, wob); gl.uniform1f(U.live!, reduced() ? 0 : live); gl.uniform2f(U.wc!, ...wc); gl.uniform1i(U.n!, n); gl.uniform3fv(U.acc!, acc); gl.uniform4fv(U.B!, B); gl.uniform4fv(U.C!, C); gl.uniform3fv(U.T!, HU); gl.drawArrays(gl.TRIANGLES, 0, 3);
  }
  // Drawn while something moves; afterwards the lit edge still breathes at a third of the rate, or, in Calm and Reduce Motion, nothing is drawn until something changes.
  let quiet = 0, awake = true; const wake = () => { awake = true; quiet = 0; if (running && !frame) { last = globalThis.performance?.now?.() ?? 0; frame = raf(loop); } };
  const loop = (now: number) => {
    frame = 0; if (!running) return; const dt = Math.min(.04, (now - last) / 1000 || .016);
    if (!awake && ++quiet % 3) { frame = raf(loop); return; }
    last = now; const moves = step(dt); if (S.size || !blank) paint(); awake = moves; if (moves || (S.size && !crisp && !reduced() && !!G)) frame = raf(loop);
  };
  resize();
  return {
    set, drop, merge, rename, poke, resize, get: (id: string): GooShape | undefined => S.get(id), has: (id: string) => { const s = S.get(id); return !!s && !s.dying; }, ids: () => [...S.values()].filter(s => !s.dying).map(s => s.id), size: () => ({ W, H }), kind: () => (G ? 'webgl2' as const : 'flat' as const), painted: () => painted,
    accent(c: RGB, now = false) { accT = c; if (now || reduced()) acc = [...c]; wake(); }, day(v: boolean) { darkT = v ? 0 : 1; if (reduced()) dark = darkT; wake(); }, calm(v: boolean) { crisp = v; if (v) wob = 0; wake(); }, clear() { for (const s of [...S.values()]) kill(s); wake(); },
    start() { if (running) return; running = true; wake(); }, stop() { running = false; if (frame) caf(frame); frame = 0; }, /** tests: everything where it belongs */ settle() { for (let i = 0; i < 90; i++) step(.03); paint(); },
    destroy() { running = false; if (frame) caf(frame); frame = 0; canvas.removeEventListener('webglcontextlost', lost); canvas.removeEventListener('webglcontextrestored', back); for (const s of [...S.values()]) kill(s); /* iOS allows a page only a few of these */ G?.gl.getExtension('WEBGL_lose_context')?.loseContext(); G = null; },
  };
}
export type Goo = ReturnType<typeof createGoo>;

/* ── the sound of it: a drop of water, made here, no recording ── */
let ac: AudioContext | null = null, sound = true;
/** iPhones allow sound only from a tap, and his music is never stopped (`ambient`). While she speaks or listens the page's sound is that of the talk, and is left alone. */
export function unlockBloops(): void {
  if (!sound) return;
  try { const s = (navigator as { audioSession?: { type: string } }).audioSession; if (s && s.type !== 'play-and-record') s.type = 'ambient'; ac ??= new AudioContext(); if (ac.state === 'suspended') void ac.resume(); } catch { /* no sound, then */ }
}
export const bloops = { enable(v: boolean) { sound = v; }, on: () => sound };
/** `v`, 0 to 1, raises the pitch; `in`: something went back. */
export function bloop(v = .3, kind: 'out' | 'in' = 'out'): void {
  if (!sound || !ac || ac.state !== 'running') return;
  try {
    const at = ac.currentTime + .004, os = ac.createOscillator(), g = ac.createGain(), f = 210 + v * 420; os.type = 'sine';
    if (kind === 'out') { os.frequency.setValueAtTime(f * .62, at); os.frequency.exponentialRampToValueAtTime(f * 1.55, at + .075); os.frequency.exponentialRampToValueAtTime(f * 1.2, at + .17); } else { os.frequency.setValueAtTime(f * 1.3, at); os.frequency.exponentialRampToValueAtTime(f * .5, at + .12); }
    g.gain.setValueAtTime(.0001, at); g.gain.exponentialRampToValueAtTime(kind === 'out' ? .13 : .08, at + .012); g.gain.exponentialRampToValueAtTime(.0001, at + .2); os.connect(g).connect(ac.destination); os.start(at); os.stop(at + .22);
  } catch { /* sound is a nicety */ }
}
