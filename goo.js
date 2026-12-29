/* The living composer's body (WebGL2, no libraries).
 *
 * Every piece of the composer is a soft shape: the bar, each control, the open panel, the frames on the stage. Shapes in
 * the same group melt together where they touch, so a control isn't placed beside the composer, it buds out of it.
 * Springs move them, and any words riding on a shape follow the same springs.
 *
 *   group 0  the void     black inside, lit edge. LocAI's composer void: src/styles/71-v6852-void.css, src/surface/voidGlsl.ts
 *   group 1  the membrane a see-through skin on the stage, where pictures grow
 *
 * In the app this is SwiftUI's GlassEffectContainer + glassEffectID (Apple's own shape merging), or VoidComposer.metal if
 * Apple's glass can't be made black enough (DECISIONS.md D36).
 */
(function () {
'use strict';
const MAX = 30;
const VS = `#version 300 es
in vec2 a; void main(){ gl_Position=vec4(a,0.,1.); }`;
const FS = `#version 300 es
precision highp float; out vec4 o;
uniform vec2 res; uniform float dpr,t,dark,wob,live; uniform vec2 wc; uniform int n; uniform vec3 acc;
uniform vec4 B[${MAX}]; uniform vec4 C[${MAX}]; uniform vec3 T[${MAX}];
float box(vec2 p,vec4 b,float r){ vec2 q=abs(p-b.xy)-b.zw+r; return length(max(q,0.))+min(max(q.x,q.y),0.)-r; }
float sm(float a,float b,float k){ float h=max(k-abs(a-b),0.)/k; return min(a,b)-h*h*k*.25; }
vec2 field(vec2 p){
  float a=1e4,b=1e4; for(int i=0;i<n;i++){ float d=box(p,B[i],C[i].x); if(C[i].y<.5) a=sm(a,d,16.); else b=sm(b,d,20.); } return vec2(a,b);
}
vec4 hue(vec2 p){ vec4 s=vec4(0.); float gw=.0001; for(int i=0;i<n;i++){ if(C[i].y>.5) continue; float d=box(p,B[i],C[i].x),w=exp(-max(d,-6.)*.16); s+=vec4(T[i],C[i].z)*w; gw+=w; } return s/gw; }
void main(){
  vec2 p=vec2(gl_FragCoord.x,res.y*dpr-gl_FragCoord.y)/dpr; float g;
  float rl=length(p-wc); vec2 q=p; q.y+=live*(.55*sin(p.x*.021+t*1.15)+.35*sin(p.x*.047-t*.8)); q.x+=live*.4*sin(p.y*.030+t*.9);
  if(wob>.01){ float s=wob*2.6*sin(rl*.085-t*15.)*exp(-rl*.0085); q+=normalize(p-wc+.001)*s; }
  vec2 f=field(q); if(min(f.x,f.y)>46.){ o=vec4(0.); return; } float e=.8; vec2 fx=field(q+vec2(e,0.)), fy=field(q+vec2(0.,e)); vec4 hu=hue(q); g=hu.a; vec3 tc=hu.rgb;
  float px=.75/dpr*1.4; vec4 col=vec4(0.);
  // the membrane
  { float d=f.y; if(d<40.){ vec2 nn=normalize(vec2(fx.y-d,fy.y-d)+1e-5); float in1=smoothstep(px,-px,d);
    vec3 c=mix(vec3(.93,.95,1.),mix(vec3(.02,.028,.06),acc*.16,.5),dark); float a1=in1*mix(.55,.62,dark);
    float inner=exp(min(d,0.)*.075)*in1; c=mix(c,acc,inner*.5); a1=max(a1,inner*.34);
    float rim=exp(-pow((d+1.)/1.15,2.)); vec3 rc=mix(acc,vec3(1.),.42*dark+.22*max(0.,-nn.y)); c=mix(c,rc,rim); a1=max(a1,rim*(.62+.30*max(0.,nn.y)));
    float hal=exp(-max(d,0.)*.10)*(1.-in1)*.20; c=mix(c,acc,step(.0001,hal)*(1.-in1)*(1.-rim)); a1=max(a1,hal); col=vec4(c*a1,a1); } }
  // the void
  { float d=f.x; if(d<46.){ vec2 nn=normalize(vec2(fx.x-d,fy.x-d)+1e-5); float in0=smoothstep(px,-px,d), deep=clamp(-d/46.,0.,1.);
    vec3 c=mix(vec3(.020,.027,.095),vec3(.0,.0,.004),smoothstep(0.,.75,deep)); c+=tc*(.12*exp(min(d,0.)*.11)+.05*g);
    float lit=.50+.50*smoothstep(-.35,.95,nn.y); float warm=smoothstep(.55,1.,abs(nn.x))*smoothstep(-.4,.4,nn.y);
    vec3 rc=mix(vec3(.886,.925,1.),vec3(1.,.776,.706),warm*.7); rc=mix(rc,tc*1.1+.10,.40+.42*g);
    float rim=exp(-pow((d+1.05)/1.05,2.)); c=mix(c,rc,rim*lit); float a0=in0;
    float hal=(1.-in0)*exp(-max(d,0.)*.085)*mix(.5,1.,live); vec3 hc=mix(vec3(.05,.08,.2),tc*.9,dark); float ha=hal*mix(.20,.26+.12*g,dark);
    vec4 v=vec4(c*a0,a0); v+=vec4(hc*ha,ha*mix(1.,.55,dark))*(1.-a0); col=v+col*(1.-v.a); } }
  o=col;
}`;

window.createGoo = function (canvas) {
  const gl = canvas.getContext('webgl2', { alpha: true, premultipliedAlpha: true, antialias: false }); if (!gl) return null;
  const p = gl.createProgram(); for (const [k, s] of [[gl.VERTEX_SHADER, VS], [gl.FRAGMENT_SHADER, FS]]) { const h = gl.createShader(k); gl.shaderSource(h, s); gl.compileShader(h); if (!gl.getShaderParameter(h, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(h)); gl.attachShader(p, h); }
  gl.linkProgram(p); const U = {}; for (const k of ['res', 'dpr', 't', 'dark', 'wob', 'live', 'wc', 'n', 'acc', 'B', 'C', 'T']) U[k] = gl.getUniformLocation(p, k);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW); const L = gl.getAttribLocation(p, 'a'); gl.enableVertexAttribArray(L); gl.vertexAttribPointer(L, 2, gl.FLOAT, false, 0, 0);
  const still = matchMedia('(prefers-reduced-motion: reduce)'), S = new Map(), B = new Float32Array(MAX * 4), C = new Float32Array(MAX * 4), HU = new Float32Array(MAX * 3);
  let W = 1, H = 1, dpr = 1, t = 0, last = 0, raf = 0, running = false, dark = 1, darkT = 1, wob = 0, wc = [0, 0], acc = [.6, .72, 1], accT = [.6, .72, 1], blank = false, live = 1, crisp = false;
  const K = ['x', 'y', 'w', 'h', 'r'];
  function resize() { const b = canvas.parentElement; W = b.clientWidth || 1; H = b.clientHeight || 1; dpr = Math.min(window.devicePixelRatio || 1, 2); canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr); }
  /* Put a shape somewhere. `from` is where it buds out of; `after` waits; `stiff` and `damp` set how bouncy it is. */
  function set(id, o) {
    let s = S.get(id);
    if (!s) { const f = o.from ? (typeof o.from === 'string' ? S.get(o.from) : o.from) : null; s = { id, x: f ? f.x : o.x, y: f ? f.y : o.y, w: f ? (o.split ? f.w : 6) : o.w, h: f ? (o.split ? f.h : 6) : o.h, r: f ? (o.split ? f.r : 3) : o.r, vx: 0, vy: 0, vw: 0, vh: 0, vr: 0, T: {}, born: t, life: 1, hold: 0 }; S.set(id, s); }
    if (s.dying) s.dying = s.merging = false;
    for (const k of K) if (o[k] != null) s.T[k] = o[k]; s.T.r ??= Math.min(s.T.w, s.T.h) / 2; s.g = o.g || 0; s.a = o.a || 0; s.tint = o.tint || null; s.xb = o.xb || 0;   /* xb: how far it reaches down into the body it grows from */ s.stiff = (o.stiff || 190) * (crisp ? 2 : 1); s.damp = crisp ? 2 * Math.sqrt(s.stiff) : o.damp || 17; if (o.after) s.hold = Math.max(s.hold, crisp ? Math.min(.12, o.after * .3) : o.after); if ('el' in o) { if (s.el && s.el !== o.el) s.el.remove(); s.el = o.el; } s.keep = o.keep; s.show = o.show; if (still.matches || o.now) snap(s); return s;
  }
  const snap = s => { for (const k of K) { s[k] = s.T[k]; s['v' + k] = 0; } s.hold = 0; };
  /* Pull a shape back into another one, then forget it. */
  function drop(id, into, after = 0) { const s = S.get(id); if (!s || s.dying) return; const f = into && (typeof into === 'string' ? S.get(into) : into); s.dying = true; s.hold = after; s.into = f; s.T = { x: f ? (f.T ? f.T.x : f.x) : s.x, y: f ? (f.T ? f.T.y : f.y) : s.y, w: 4, h: 4, r: 2 }; s.stiff = 150; s.damp = 21; if (s.el) s.el.style.pointerEvents = 'none'; if (still.matches) kill(s); }
  /* Slide a shape into another at full size, like two cells becoming one. */
  function merge(id, into) { const s = S.get(id), f = S.get(into); if (!s || !f) return drop(id, into); s.dying = s.merging = true; s.T = { x: f.T.x, y: f.T.y, w: f.T.w, h: f.T.h, r: f.T.r }; s.stiff = 170; s.damp = 24; if (s.el) s.el.style.pointerEvents = 'none'; if (still.matches) kill(s); }
  /* Give a shape another name, so the picture he picked becomes the only one. */
  function rename(a, b) { const s = S.get(a); if (!s || a === b) return; const o = S.get(b); if (o) kill(o); S.delete(a); s.id = b; S.set(b, s); }
  const kill = s => { s.el?.remove(); S.delete(s.id); };
  function poke(x, y, amt = 1) { if (still.matches || crisp) return; wc = [x, y]; wob = Math.min(1.6, wob + amt); }
  function draw(dt) {
    if (!still.matches) t += dt; live += ((crisp ? 0 : 1) - live) * (1 - Math.exp(-dt * 5)); dark += (darkT - dark) * (1 - Math.exp(-dt * 6)); wob *= Math.exp(-dt * 4.2); const q = 1 - Math.exp(-dt * 5); for (let i = 0; i < 3; i++) acc[i] += (accT[i] - acc[i]) * q;
    let n = 0; for (const s of [...S.values()]) {
      if (s.hold > 0) s.hold -= dt; else { const c = Math.max(1, Math.ceil(dt / .010)), h = dt / c; for (let i = 0; i < c; i++) for (const k of K) { const v = 'v' + k; s[v] += (s.stiff * (s.T[k] - s[k]) - s.damp * s[v]) * h; s[k] += s[v] * h; } }
      if (s.dying && s.hold <= 0 && (s.merging ? Math.abs(s.x - s.T.x) < 4 && Math.abs(s.y - s.T.y) < 4 && Math.abs(s.w - s.T.w) < 5 : s.w < 9 && s.h < 9)) { kill(s); continue; }
      const w = Math.max(2, s.w), hh = Math.max(2, s.h), r = Math.max(1, Math.min(s.r, w / 2, hh / 2));
      if (n < MAX && !(s.hold > 0 && s.w < 8)) { const o = n++ * 4; const xb = s.xb ? s.xb * Math.min(1, s.h / (s.T.h || 1)) : 0; B[o] = s.x; B[o + 1] = s.y + xb / 2; B[o + 2] = w / 2; B[o + 3] = (hh + xb) / 2; C[o] = r; C[o + 1] = s.g; C[o + 2] = s.a; C[o + 3] = 1; const hu = s.tint || acc; HU[(n - 1) * 3] = hu[0]; HU[(n - 1) * 3 + 1] = hu[1]; HU[(n - 1) * 3 + 2] = hu[2]; }
      if (s.el) { const grown = s.dying ? Math.min(1, (s.w - 20) / 60) * .5 : Math.min(w / (s.T.w || 1), hh / (s.T.h || 1)), op = s.dying ? Math.max(0, grown) : Math.max(0, Math.min(1, (grown - .72) / .22)); const st = s.el.style; if (!s.dying) { if (s.ew !== s.T.w) { s.ew = s.T.w; st.width = s.T.w + 'px'; } if (s.eh !== s.T.h) { s.eh = s.T.h; st.height = s.T.h + 'px'; } } st.transform = `translate(${s.x - s.ew / 2}px,${s.y - s.eh / 2}px)`; st.opacity = s.keep ? 1 : op; if (!s.dying) st.visibility = op > .02 || s.keep ? 'visible' : 'hidden'; }
    }
    if (window.__nopaint) return;   // tests measure positions without painting
    if (!n) { if (!blank) { gl.viewport(0, 0, canvas.width, canvas.height); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT); blank = true; } return; } blank = false;
    // only paint the rows the shapes occupy
    let y0 = 1e5, y1 = -1e5; for (let i = 0; i < n; i++) { y0 = Math.min(y0, B[i * 4 + 1] - B[i * 4 + 3]); y1 = Math.max(y1, B[i * 4 + 1] + B[i * 4 + 3]); } y0 = Math.max(0, y0 - 50); y1 = Math.min(H, y1 + 50);
    gl.viewport(0, 0, canvas.width, canvas.height); gl.disable(gl.SCISSOR_TEST); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT); gl.enable(gl.SCISSOR_TEST); gl.scissor(0, Math.max(0, Math.floor((H - y1) * dpr)), canvas.width, Math.max(1, Math.ceil((y1 - y0) * dpr)));
    gl.useProgram(p); gl.uniform2f(U.res, W, canvas.height / dpr); gl.uniform1f(U.dpr, dpr); gl.uniform1f(U.t, t % 1000); gl.uniform1f(U.dark, dark); gl.uniform1f(U.wob, wob); gl.uniform1f(U.live, live); gl.uniform2f(U.wc, ...wc); gl.uniform1i(U.n, n); gl.uniform3fv(U.acc, acc); gl.uniform4fv(U.B, B); gl.uniform4fv(U.C, C); gl.uniform3fv(U.T, HU); gl.drawArrays(gl.TRIANGLES, 0, 3);
  }
  const loop = now => { if (!running) return; raf = requestAnimationFrame(loop); const dt = Math.min(window.__slow ? .5 : .04, (now - last) / 1000 || .016); last = now; if (S.size || !blank) { draw(dt); api.after?.(dt); } };
  const api = { set, drop, merge, rename, poke, resize, draw, get: id => S.get(id), has: id => { const s = S.get(id); return !!s && !s.dying; }, ids: () => [...S.values()].filter(s => !s.dying).map(s => s.id), size: () => ({ W, H }), accent(c, now) { accT = c; if (now || still.matches) acc = [...c]; }, day(v) { darkT = v ? 0 : 1; }, calm(v) { crisp = v; if (v) wob = 0; }, clear() { for (const s of [...S.values()]) kill(s); }, start() { if (!running) { running = true; last = performance.now(); raf = requestAnimationFrame(loop); } }, stop() { running = false; cancelAnimationFrame(raf); }, settle(k) { for (let i = 0; i < k; i++) { draw(.03); api.after?.(.03); } } };
  resize(); return api;
};

/* The sound of it: a drop of water, made here, no recording. `v` from 0 to 1 raises the pitch. */
let ac = null, on = true;
/* iPhones only allow sound that began with a tap, and we never want to stop his music. */
const unlock = () => { if (!on) return; try { if (navigator.audioSession) navigator.audioSession.type = 'ambient'; ac ??= new (window.AudioContext || window.webkitAudioContext)(); if (ac.state === 'suspended') ac.resume(); } catch { /* no sound, then */ } };
for (const n of ['touchend', 'click', 'keydown']) addEventListener(n, unlock, { capture: true, passive: true });
window.bloop = Object.assign((v = .3, kind = 'out') => {
  if (!on || !ac || ac.state !== 'running') return; try { const T = ac.currentTime + .004, os = ac.createOscillator(), g = ac.createGain(), f = 210 + v * 420; os.type = 'sine';
    if (kind === 'out') { os.frequency.setValueAtTime(f * .62, T); os.frequency.exponentialRampToValueAtTime(f * 1.55, T + .075); os.frequency.exponentialRampToValueAtTime(f * 1.2, T + .17); } else { os.frequency.setValueAtTime(f * 1.3, T); os.frequency.exponentialRampToValueAtTime(f * .5, T + .12); }
    g.gain.setValueAtTime(.0001, T); g.gain.exponentialRampToValueAtTime(kind === 'out' ? .13 : .08, T + .012); g.gain.exponentialRampToValueAtTime(.0001, T + .2); os.connect(g).connect(ac.destination); os.start(T); os.stop(T + .22); } catch { /* sound is a nicety */ }
}, { enable(v) { on = v; }, isOn: () => on, ctx: () => ac });
})();
