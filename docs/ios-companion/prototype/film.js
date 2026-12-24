/* First Light for the phone: her arrival, about seventeen seconds, and it's honest.
 *
 *    0.0  FIRST STAR   one star, far off: home. The rest switch on around it.      real step: looking for the Mac
 *    3.0  THE THREAD   a line of light leaves it and reaches you; you ride it in.  real step: the Mac answered
 *    6.2  THE HEART    molten, three beats, every star dragged into orbit.         real step: her mind says hello
 *   10.0  THE HORIZON  closes over everything, past you, down to a point. Silence.
 *   12.3  FIRST LIGHT  one flash, and she springs open in her real form (tia.js, not a likeness).
 *   15.0  THE DROP     falls from her, hits her edge, and becomes the two buttons. Then she speaks.
 *
 * If a real step isn't finished, the film waits inside that act: more stars, or another heartbeat. If home can't be
 * reached, she arrives pale and says so. Tap to hurry her. Calm and Reduce Motion get three quiet seconds instead.
 * Everything is drawn and played here in code; no recordings, no pictures. */
(function () {
'use strict';
const T_FOUND = 2.9, T_BEATS = [6.9, 7.9, 8.9], T_WAKE = 9.75, T_CLOSE = 10, T_BLACK = 11.9, T_FLASH = 12.3, T_DROP = 15, T_SAY = 16.2, T_END = 17.5, N = 240, DUST = 760, SPARKS = 150;
const COL = [[.30, .95, .85], [1, .40, .72], [.35, .62, 1], [.68, .52, 1], [1, .72, .12]];
const VS = `#version 300 es
in vec2 a; void main(){ gl_Position=vec4(a,0.,1.); }`;
const FS = `#version 300 es
precision highp float; out vec4 o; uniform vec2 res,c; uniform float dpr,T,t,beat,bt,shut,flash,ft,speed,star,thread,core;
float h2(vec2 p){ return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453); }
float n2(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h2(i),h2(i+vec2(1,0)),f.x),mix(h2(i+vec2(0,1)),h2(i+vec2(1,1)),f.x),f.y); }
float fb(vec2 p){ float a=0.,w=.5; for(int i=0;i<5;i++){ a+=w*n2(p); p=p*2.07+vec2(1.7,9.2); w*=.5; } return a; }
vec3 five(float x){ x=fract(x)*5.; vec3 a=vec3(.30,.95,.85),b=vec3(1.,.40,.72),d=vec3(.35,.62,1.),e=vec3(.68,.52,1.),g=vec3(1.,.72,.12); return x<1.?mix(a,b,x):x<2.?mix(b,d,x-1.):x<3.?mix(d,e,x-2.):x<4.?mix(e,g,x-3.):mix(g,a,x-4.); }
void main(){
  vec2 f=vec2(gl_FragCoord.x,res.y*dpr-gl_FragCoord.y)/dpr; float S=res.x; vec2 p=(f-c)/S; float r=length(p),an=atan(p.y,p.x); vec3 col=vec3(0.);
  float rh=mix(1.55,.0,pow(shut,.66)); float sq=shut>0.?max(.02,rh/1.55):1.;
  if(shut>0.){ float k=1.+.9*exp(-pow((r-rh)/.10,2.)); p*=mix(1.,k,step(r,rh))/mix(1.,sq,.86); r=length(p); }
  // cold gas, far away
  float neb=fb(p*1.6+vec2(3.,t*.01)); col+=(five(neb*1.3+.1)*.10+vec3(.01,.015,.05))*smoothstep(.42,.95,neb)*(.35+.65*star)*(1.-.6*core);
  // the first star
  float d=max(r,1e-4); float tw=.88+.12*sin(t*5.)*sin(t*3.1); float pop=1.25+2.6*exp(-max(T-.45,0.)*3.4); float si=star*(1.-smoothstep(6.0,6.9,T)); float grow=1.+3.6*smoothstep(3.6,6.2,T);
  col+=vec3(.82,.90,1.)*si*tw*pop*grow*(.0000115/(d*d+.0000035)+.0011/(d+.004)*exp(-d*9.));
  col+=vec3(.70,.82,1.)*si*pop*tw*.42*(exp(-abs(p.x)*230./grow)*exp(-abs(p.y)*(11./grow))+exp(-abs(p.y)*230./grow)*exp(-abs(p.x)*(11./grow)));
  // the thread: from home to you
  if(thread>0.){ float y0=0., y1=(res.y-c.y)/S+.06; float s=(p.y-y0)/(y1-y0); if(s>0.&&s<1.){ float front=smoothstep(0.,.05,min(1.05,(T-3.)/.75)-s*s*.98); float x=(.060*sin(s*7.-t*2.2)+.028*sin(s*17.+t*3.7))*s*(1.2-s*.3); float w=.0017+.0125*s*s*s; float q=abs(p.x-x); float pulse=.55+.75*pow(.5+.5*sin(s*s*26.-t*19.),5.);
      vec3 tc=mix(vec3(.86,.93,1.),five(.38+s*.5-t*.12),.62); float fade=front*(1.-smoothstep(5.5,6.3,T)); col*=1.-.75*fade*exp(-q/(w*7.+.012)); col+=tc*fade*(.45+pulse)*(exp(-q/w)*1.9+.34*exp(-q/(w*8.+.005))); } }
  // going fast
  if(speed>.01){ float g=n2(vec2(an*34.,r*1.4-t*9.*speed-T*2.)); float g2=n2(vec2(an*90.+7.,r*.8-t*13.*speed)); col+=five(an/6.283+.2+.1*g)*speed*smoothstep(.08,.95,r)*(pow(g,6.)*.80+pow(g2,8.)*.75); }
  // her heart, before she has a shape
  if(core>0.){ float R=.205*(1.+.10*beat)*core; vec2 q=p/R; float l=length(q); float heat=clamp(.40+.75*beat+shut*.8,0.,1.6);
    float fl=fb(vec2(an*2.4+sin(an)*1.3,l*1.4-t*1.25)); float cr=exp(-max(l-1.,0.)*(2.1-.7*beat))*step(1.,l); vec3 fire=mix(vec3(1.,.30,.05),vec3(1.,.78,.40),clamp(fl*1.5-.3+beat*.3,0.,1.)); col+=fire*cr*(.16+.95*pow(fl,1.8))*(.55+.75*beat)*core; col+=vec3(1.,.36,.10)*.19*exp(-l*.55)*(.5+beat)*core;
    if(l<1.){ float z=sqrt(1.-l*l); vec3 n=vec3(q,z); float ay=t*.34; n.xz=mat2(cos(ay),-sin(ay),sin(ay),cos(ay))*n.xz; vec2 uv=vec2(atan(n.x,n.z)*1.35,n.y*2.1); float w=fb(uv*1.7+fb(uv*2.3+t*.10)*1.5); float ck=pow(1.-abs(w*2.-1.),7.); float ck2=pow(1.-abs(fb(uv*4.6-t*.06)*2.-1.),9.); vec3 crust=mix(vec3(.020,.012,.026),vec3(.13,.040,.045),w)*(.35+.9*z); vec3 lava=mix(vec3(1.,.20,.02),vec3(1.,.86,.55),clamp(ck*(.55+heat)-.1,0.,1.)); vec3 s=crust+lava*(ck*(.75+1.7*heat)+ck2*.65*heat)*(.30+.7*z); s+=vec3(1.,.50,.18)*pow(1.-z,3.)*(.55+.8*beat); s=mix(s,vec3(.75,.55,1.)*(.35+ck*2.),shut*.45); float m=smoothstep(1.,.975,l)*min(1.,core*1.3); col=mix(col,s,m); }
    for(int i=0;i<2;i++){ float b=bt-float(i)*.26; if(b>0.&&b<1.4){ float rr=R*(1.+b*(4.6-float(i)*1.4)); float w=.004+.020*b; col+=mix(vec3(1.,.62,.30),five(.55+an*.05+b),b*.8)*exp(-pow((r-rr)/w,2.))*exp(-b*2.7)*(i==0?.95:.6)*core; } }
  }
  // the horizon closing over everything
  if(shut>0.){ float r0=length(f-c)/S; float w=.0045+.010*(1.-shut); float beam=.55+.45*cos(atan(f.y-c.y,f.x-c.x)-t*3.2); float inside=smoothstep(rh+.004,rh-.004,r0); col*=inside*(1.-smoothstep(.90,1.,shut)*.6); float ring=exp(-pow((r0-rh)/w,2.))+.42*exp(-pow((r0-rh*1.055)/(w*.6),2.))+.20*exp(-pow((r0-rh)/(w*6.),2.)); float seen=smoothstep(1.5,1.2,rh)*(1.-smoothstep(.985,1.,shut)); col+=mix(vec3(.80,.90,1.),five(atan(f.y-c.y,f.x-c.x)/6.283+t*.3),.36)*ring*(.35+.9*beam)*seen; }
  float al=1.; if(T>=${T_BLACK.toFixed(1)}){ float r0=length(f-c)/S; col=vec3(0.); float pt=exp(-r0*r0*90000.)*(1.-smoothstep(${T_BLACK.toFixed(1)},${(T_BLACK + .22).toFixed(2)},T)); col+=vec3(.9,.95,1.)*pt; }
  if(ft>=0.){ float r0=length(f-c)/S; float R=ft*1.9; vec3 fr=vec3(0.); for(int i=0;i<3;i++){ float q=float(i)-1.; float w=.010+.055*ft; fr+=(i==0?vec3(1.,.35,.55):i==1?vec3(.55,1.,.85):vec3(.45,.6,1.))*exp(-pow((r0-R*(1.+q*.035))/w,2.)); } fr*=exp(-ft*2.0)*1.0; vec3 wh=mix(vec3(.60,.72,1.),vec3(1.),flash)*flash*(.86+.4*exp(-r0*2.4)); col=wh+fr; al=clamp(flash*1.02,0.,1.); al=max(al,1.-smoothstep(.0,.05,ft)); }
  float gr=h2(f*dpr+fract(t)*61.); col+=(gr-.5)*.022*step(ft,-.5); if(ft<0.) col=1.-exp(-max(col,0.)*1.35); o=vec4(min(col,1.),al);
}`;
const PV = `#version 300 es
in vec2 q; in vec4 ab; in vec4 col; in float w; uniform vec2 res; out vec4 vc; out vec2 u; out float asp;
void main(){ vec2 a=ab.xy,b=ab.zw,d=b-a; float l=length(d); vec2 e=l>.01?d/l:vec2(1.,0.),n=vec2(-e.y,e.x); vec2 p=mix(a,b,q.x*.5+.5)+e*q.x*w+n*q.y*w; vc=col; u=vec2(q.x*(l*.5+w),q.y*w)/w; asp=l*.5/w; gl_Position=vec4(p.x/res.x*2.-1.,1.-p.y/res.y*2.,0.,1.); }`;
const PF = `#version 300 es
precision highp float; in vec4 vc; in vec2 u; in float asp; out vec4 o; void main(){ vec2 k=vec2(max(abs(u.x)-asp,0.),u.y); float r=length(k); float a=exp(-r*r*16.)*1.2+exp(-r*r*3.6)*.22; a*=1.-smoothstep(.78,1.,r); a*=asp>.2?mix(1.,.35+.65*smoothstep(-asp,asp,u.x),.8):1.; o=vec4(vc.rgb*vc.a*a,0.); }`;
const rng = s => () => { s = (s + 0x6D2B79F5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const sm = (a, b, x) => { x = Math.min(1, Math.max(0, (x - a) / (b - a))); return x * x * (3 - 2 * x); }, mix = (a, b, k) => a + (b - a) * k;

window.createFilm = function (canvas) {
  const gl = canvas.getContext('webgl2', { alpha: true, premultipliedAlpha: true, antialias: false }); if (!gl) return null;
  const prog = (v, f) => { const p = gl.createProgram(); for (const [k, s] of [[gl.VERTEX_SHADER, v], [gl.FRAGMENT_SHADER, f]]) { const h = gl.createShader(k); gl.shaderSource(h, s); gl.compileShader(h); if (!gl.getShaderParameter(h, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(h)); gl.attachShader(p, h); } gl.linkProgram(p); const u = {}; for (let i = 0; i < gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i++) { const a = gl.getActiveUniform(p, i); u[a.name] = gl.getUniformLocation(p, a.name); } return { p, u }; };
  const A = prog(VS, FS), B = prog(PV, PF), va = gl.createVertexArray(); gl.bindVertexArray(va); gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW); let l = gl.getAttribLocation(A.p, 'a'); gl.enableVertexAttribArray(l); gl.vertexAttribPointer(l, 2, gl.FLOAT, false, 0, 0);
  const M = N + DUST + SPARKS, data = new Float32Array(M * 9), vb = gl.createVertexArray(); gl.bindVertexArray(vb); gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW); l = gl.getAttribLocation(B.p, 'q'); gl.enableVertexAttribArray(l); gl.vertexAttribPointer(l, 2, gl.FLOAT, false, 0, 0); const ib = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, ib); gl.bufferData(gl.ARRAY_BUFFER, data, gl.DYNAMIC_DRAW); for (const [n, z, o] of [['ab', 4, 0], ['col', 4, 4], ['w', 1, 8]]) { l = gl.getAttribLocation(B.p, n); gl.enableVertexAttribArray(l); gl.vertexAttribPointer(l, z, gl.FLOAT, false, 36, o * 4); gl.vertexAttribDivisor(l, 1); }
  const R = rng(0x7a1), P = Array.from({ length: N + DUST }, (_, i) => { const a = R() * 6.283, k = Math.sqrt(R()), y = R() * 2 - 1, th = R() * 6.283, s = Math.sqrt(1 - y * y); const z0 = .5 + Math.pow(R(), .8) * 3.45, ux = (R() - .5) * 1.12, uy = -.92 + R() * 2.28; void a; void k; return { x: ux * z0 / .31, y: uy * z0 / .31, z: z0, on: 1.05 + Math.pow(R(), .75) * 1.8, c: COL[R() * 5 | 0], m: i < N ? 1 : .34 + R() * .4, sx: Math.cos(th) * s, sy: y, sz: Math.sin(th) * s, or: 1.22 + Math.pow(R(), 1.5) * (i < N ? 1.35 : 3.1), sp: .7 + R() * 1.5, j: R(), ph: R() * 6.283 }; });
  let W = 1, H = 1, dpr = 1;
  function resize() { const b = canvas.parentElement; W = b.clientWidth || 1; H = b.clientHeight || 1; dpr = Math.min(window.devicePixelRatio || 1, 2); canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr); }
  /* how far we've flown by film time T, and how fast */
  const fast = T => sm(3.1, 4.7, T) * (1 - sm(5.5, 6.5, T)), flown = T => { let s = 0; const n = 40, a = 3.1, b = Math.min(T, 6.5); if (b <= a) return 0; for (let i = 0; i < n; i++) s += fast(a + (b - a) * (i + .5) / n); return s * (b - a) / n * 3.3; };
  const beatAt = (T, b) => { let v = 0, since = -1; for (const x of b) for (const [d, a] of [[0, 1], [.26, .62]]) { const u = T - x - d; if (u >= 0) v = Math.max(v, a * Math.exp(-u * 5.2) * Math.min(1, u * 26)); } for (const x of b) if (T >= x) since = T - x; return [v, since]; };
  /* Draw the film at time T. t is the wall clock, so things keep moving while the film waits. */
  function draw(T, t, o = {}) {
    const beats = o.beats || T_BEATS, [bv, bt] = beatAt(T, beats), core = sm(5.9, 6.9, T) * (T < T_BLACK ? 1 : 0), u = Math.min(1, Math.max(0, (T - T_CLOSE) / (T_BLACK - T_CLOSE))), shut = u * u * (1.6 - .6 * u), v = fast(T), ft = T >= T_FLASH ? T - T_FLASH : -1, flash = ft >= 0 ? Math.exp(-ft * 3.4) : 0;
    const sh = (T < T_BLACK ? bv * .011 * core + u * .010 + v * .0022 : ft >= 0 ? .012 * Math.exp(-ft * 5) : 0) * W * (o.steady ? 0 : 1), cx = W / 2 + Math.sin(t * 61) * sh, cy = H * .40 + Math.cos(t * 53) * sh;
    gl.viewport(0, 0, canvas.width, canvas.height); gl.disable(gl.BLEND); gl.useProgram(A.p); const f = (k, x) => A.u[k] && gl.uniform1f(A.u[k], x); gl.uniform2f(A.u.res, W, canvas.height / dpr); gl.uniform2f(A.u.c, cx, cy); f('dpr', dpr); f('T', T); f('t', t % 600); f('beat', bv); f('bt', bt); f('shut', shut); f('flash', flash); f('ft', ft); f('speed', v); f('star', sm(.35, .6, T)); f('thread', T > 3 && T < 6.4 ? 1 : 0); f('core', core); gl.bindVertexArray(va); gl.drawArrays(gl.TRIANGLES, 0, 3);
    let n = 0; const add = (ax, ay, bx, by, w, c, a) => { if (a < .004 || n >= M) return; const q = n++ * 9; data[q] = ax; data[q + 1] = ay; data[q + 2] = bx; data[q + 3] = by; data[q + 4] = c[0]; data[q + 5] = c[1]; data[q + 6] = c[2]; data[q + 7] = a; data[q + 8] = w; };
    if (T < T_BLACK) { const D = flown(T), foc = W * .5, Re = W * .205, sy = Math.sin(.38), cyy = Math.cos(.38); const orbit = (p, i, back) => { const TT = t - back, spin = TT * (.9 + .9 / p.or) * p.sp * .8 + shut * shut * 9 + p.ph, k = Re * p.or * (1 + bv * .30 * (1.6 - p.j)) * Math.pow(1 - shut, 1.15 + p.j * .7), x = p.sx * Math.cos(spin) + p.sz * Math.sin(spin), z = -p.sx * Math.sin(spin) + p.sz * Math.cos(spin); return [cx + x * k, cy + (p.sy * cyy - z * sy) * k, z]; };
      for (let i = 0; i < P.length; i++) { const p = P[i]; if (T < p.on) continue; const age = T - p.on, lit = Math.min(1, age * 9) * (1 + 2.6 * Math.exp(-age * 6)), tw = .78 + .22 * Math.sin(t * (2 + p.sp * 2) + p.ph); let z = p.z - D; while (z < .12) z += 4; const x = cx + p.x / z * foc * .62, y = cy + p.y / z * foc * .62, len = v * .30, z2 = z + len, x2 = cx + p.x / z2 * foc * .62, y2 = cy + p.y / z2 * foc * .62; const near = Math.min(1, 1.25 / z), fadeFar = Math.min(1, (4 - z) * 1.4 + .15), w = sm(5.35 + p.j * .75, 6.7 + p.j * .75, T); let c = p.c; const hue = .22 + .60 * sm(3, 5, T); c = [0, 1, 2].map(q => mix(.90, p.c[q], hue)); let a = (.26 + .74 * near) * lit * tw * p.m * (1 - .5 * v * (1 - near)) * (D ? fadeFar : 1), r = (1.7 + 2.7 * near) * (p.m > .9 ? 1.25 : .9) * (1 + .5 * Math.exp(-age * 5));
        if (w <= 0) { add(x2, y2, x, y, r, c, a); continue; }
        const q = orbit(p, i, 0), b = orbit(p, i, .045 + .05 * shut), hot = Math.max(0, bv * 1.0 - (p.or - 1.2) * .28), nx = mix(x, q[0], w), ny = mix(y, q[1], w), ox = mix(x2, b[0], w), oy = mix(y2, b[1], w), dz = .55 + .45 * q[2]; const hid = q[2] < 0 && Math.hypot(q[0] - cx, q[1] - cy) < Re * .97 ? 1 - w : 1; c = c.map((k, e) => mix(k, [1, .72, .42][e], hot * .55)); add(ox, oy, nx, ny, mix(r, (1.5 + 2.4 * dz) * (p.m > .9 ? 1.3 : .8), w), c, mix(a, (.30 + .70 * dz) * p.m * (1 + 1.1 * hot + shut * 1.5), w) * hid); } }
    if (ft >= 0 && ft < 2) for (let i = 0; i < SPARKS; i++) { const p = P[N + i], k = 1 - Math.exp(-ft * (1.7 + p.sp)), k2 = 1 - Math.exp(-Math.max(0, ft - .06) * (1.7 + p.sp)), d = W * (.35 + p.or * .42), ang = p.ph + p.j; add(W / 2 + Math.cos(ang) * d * k2, H * .40 + Math.sin(ang) * d * k2, W / 2 + Math.cos(ang) * d * k, H * .40 + Math.sin(ang) * d * k, 2.6, p.c.map(e => mix(e, 1, .35)), Math.exp(-ft * 2.6) * .95); }
    if (n) { gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE); gl.useProgram(B.p); gl.uniform2f(B.u.res, W, H); gl.bindVertexArray(vb); gl.bindBuffer(gl.ARRAY_BUFFER, ib); gl.bufferSubData(gl.ARRAY_BUFFER, 0, data, 0, n * 9); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, n); }
  }
  resize(); return { draw, resize, clear() { gl.viewport(0, 0, canvas.width, canvas.height); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT); } };
};

/* The sound of it, made here: glints, a low organ, two-part heartbeats, a breath in, silence, and one chord. */
function score() {
  const ac = window.bloop.ctx?.(); if (!ac || !window.bloop.isOn() || ac.state !== 'running') return null;
  const out = ac.createGain(); out.gain.value = .85; const cp = ac.createDynamicsCompressor(); cp.threshold.value = -14; cp.ratio.value = 4; out.connect(cp).connect(ac.destination); const len = ac.sampleRate * 3.4 | 0, ir = ac.createBuffer(2, len, ac.sampleRate); for (let c = 0; c < 2; c++) { const d = ir.getChannelData(c); for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 2.6); } const room = ac.createConvolver(); room.buffer = ir; const wet = ac.createGain(); wet.gain.value = .38; room.connect(wet).connect(out); const bus = ac.createGain(); bus.connect(out); bus.connect(room);
  const wave = ac.createPeriodicWave(new Float32Array(17), new Float32Array([0, .55, .42, .16, .24, .05, .11, .02, .09, 0, .03, 0, .03, 0, 0, 0, .03])), nb = ac.createBuffer(1, ac.sampleRate * 2, ac.sampleRate), nd = nb.getChannelData(0); for (let i = 0; i < nd.length; i++) nd[i] = Math.random() * 2 - 1;
  const live = new Set(), keep = (n, end) => { live.add(n); n.onended = () => live.delete(n); n.stop(end); };
  const env = (g, T, a, v, d) => { g.gain.setValueAtTime(.0001, T); g.gain.exponentialRampToValueAtTime(v, T + a); g.gain.exponentialRampToValueAtTime(.0001, T + a + d); };
  const noise = (T, dur, type, f0, f1, v, q = 1, a = .3) => { const s = ac.createBufferSource(), b = ac.createBiquadFilter(), g = ac.createGain(); s.buffer = nb; s.loop = true; b.type = type; b.Q.value = q; b.frequency.setValueAtTime(f0, T); b.frequency.exponentialRampToValueAtTime(f1, T + dur); env(g, T, dur * a, v, dur * (1 - a)); s.connect(b).connect(g).connect(bus); s.start(T); keep(s, T + dur + .05); };
  return {
    glint(v = .5) { const T = ac.currentTime + .01, f = [587.33, 698.46, 880, 1046.5, 1174.66, 1318.5, 1760, 2093][Math.random() * 8 | 0], o = ac.createOscillator(), g = ac.createGain(), p = ac.createStereoPanner(); o.frequency.value = f * (1 + (Math.random() - .5) * .004); p.pan.value = Math.random() * 1.6 - .8; env(g, T, .006, .020 + .05 * v, 1.1 + Math.random()); o.connect(g).connect(p).connect(bus); o.start(T); keep(o, T + 2.4); },
    pad(fs, dur, v, a = 1.2, open = 900) { const T = ac.currentTime + .01, b = ac.createBiquadFilter(), g = ac.createGain(); b.type = 'lowpass'; b.frequency.setValueAtTime(180, T); b.frequency.exponentialRampToValueAtTime(open, T + a * 1.4); g.gain.setValueAtTime(.0001, T); g.gain.exponentialRampToValueAtTime(v, T + a); g.gain.setValueAtTime(v, T + Math.max(a, dur * .62)); g.gain.exponentialRampToValueAtTime(.0001, T + dur); b.connect(g).connect(bus); for (const f of fs) for (const d of [-3, 3.5]) { const o = ac.createOscillator(); o.setPeriodicWave(wave); o.frequency.value = f; o.detune.value = d; const k = ac.createGain(); k.gain.value = .5 / fs.length; o.connect(k).connect(b); o.start(T); keep(o, T + dur + .05); } return { stop(x = .05) { const n = ac.currentTime; g.gain.cancelScheduledValues(n); g.gain.setTargetAtTime(.0001, n, x); } }; },
    rush() { const T = ac.currentTime + .01; noise(T, 3.1, 'bandpass', 180, 2600, .30, .8, .62); },
    beat() { const n = ac.currentTime + .01; for (const [d, v] of [[0, 1], [.26, .66]]) { const T = n + d, o = ac.createOscillator(), o2 = ac.createOscillator(), g = ac.createGain(), g2 = ac.createGain(); o.frequency.setValueAtTime(92, T); o.frequency.exponentialRampToValueAtTime(41, T + .16); env(g, T, .008, .95 * v, .42); o2.type = 'triangle'; o2.frequency.setValueAtTime(190, T); o2.frequency.exponentialRampToValueAtTime(84, T + .12); env(g2, T, .005, .26 * v, .20); o.connect(g).connect(bus); o2.connect(g2).connect(bus); o.start(T); o2.start(T); keep(o, T + .6); keep(o2, T + .4); noise(T, .12, 'lowpass', 420, 120, .22 * v, .7, .05); } },
    rise(dur) { const T = ac.currentTime + .01; noise(T, dur, 'bandpass', 300, 5200, .34, 1.2, .97); for (const f of [73.42, 110, 146.83]) { const o = ac.createOscillator(), g = ac.createGain(); o.setPeriodicWave(wave); o.frequency.setValueAtTime(f, T); o.frequency.exponentialRampToValueAtTime(f * 2.12, T + dur); g.gain.setValueAtTime(.0001, T); g.gain.exponentialRampToValueAtTime(.16, T + dur * .96); g.gain.exponentialRampToValueAtTime(.0001, T + dur); o.connect(g).connect(bus); o.start(T); keep(o, T + dur + .05); } },
    light() { const T = ac.currentTime + .005, o = ac.createOscillator(), g = ac.createGain(); o.frequency.setValueAtTime(74, T); o.frequency.exponentialRampToValueAtTime(34, T + .5); env(g, T, .006, 1, 1.5); o.connect(g).connect(bus); o.start(T); keep(o, T + 1.7); noise(T, 1.5, 'lowpass', 5200, 220, .42, .5, .01); this.pad([73.42, 110, 146.83, 220, 293.66], 5.2, .50, .05, 2600); setTimeout(() => this.pad([369.99, 440, 659.25], 4.4, .22, .9, 3200), 520); },
    note(f, v = .16) { const T = ac.currentTime + .005; for (const [m, k, d] of [[1, 1, 2.6], [2, .34, 1.6], [3, .12, .9]]) { const o = ac.createOscillator(), g = ac.createGain(); o.frequency.value = f * m; env(g, T, .006, v * k, d); o.connect(g).connect(bus); o.start(T); keep(o, T + d + .1); } },
    drop() { const T = ac.currentTime + .004, o = ac.createOscillator(), g = ac.createGain(); o.frequency.setValueAtTime(118, T); o.frequency.exponentialRampToValueAtTime(330, T + .10); o.frequency.exponentialRampToValueAtTime(236, T + .30); env(g, T, .014, .46, .42); o.connect(g).connect(bus); o.start(T); keep(o, T + .6); },
    end(x = .06) { out.gain.setTargetAtTime(.0001, ac.currentTime, x); setTimeout(() => { for (const n of live) try { n.stop(); } catch { /* already over */ } cp.disconnect(); }, x * 6000 + 200); },
  };
}
window.FILM = { T_FOUND, T_BEATS, T_WAKE, T_CLOSE, T_BLACK, T_FLASH, T_DROP, T_SAY, T_END, COL, score };
})();
