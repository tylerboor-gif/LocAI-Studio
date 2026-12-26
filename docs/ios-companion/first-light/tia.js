/* TIA's body for the iPhone prototype (WebGL2, no libraries).
 *
 * Ported from LocAI, so she is the same creature on both devices:
 *   graph       buildTaiGraph()        src/components/tai/taiModel.ts:152   (240 nodes, seed 0x7a1, 3 nearest neighbours)
 *   clusters    TAI_CLUSTERS           src/components/tai/taiModel.ts:29
 *   core        two icosahedra         src/components/tai/taiScene.ts:212   (r 40 detail 1, r 22 detail 0)
 *   motion      STATE_PROFILES         src/components/tai/horizon/horizonBus.ts:85
 *   ring        photon ring profile    src/components/tai/horizon/horizonShader.ts:388
 * New for the phone: "altitude". Her centre and radius are springs, so she can sit on the bottom edge like a planet,
 * rise to talk, or set below the composer. In the app this file becomes TIABody.metal + TIABody.swift.
 */
(function () {
'use strict';
const RADIUS = 130, SHELL_TO_RING = 1.22, CAM = 420;
const CLUSTERS = [
  { c: [0.30, 0.95, 0.85], s: [1, 0.3, 0] }, { c: [1, 0.40, 0.72], s: [-0.3, 0.8, 0.5] }, { c: [0.35, 0.62, 1], s: [-0.8, -0.2, 0.6] },
  { c: [0.68, 0.52, 1], s: [0.1, -0.8, -0.6] }, { c: [1, 0.72, 0.12], s: [0.5, 0.1, -0.9] },
];
/* breathMs, beam, ringWidth and osc are LocAI's numbers. `tint` is taiScene.ts:664. away and alone are new (D19). */
const STATES = {
  rest:         { tint: [0.42, 0.62, 1.00], beam: 0.12, rw: 1.00, osc: 0.04, breath: 5600, energy: 0.08 },
  listening:    { tint: [1.00, 0.16, 0.20], beam: 0.20, rw: 0.85, osc: 0.30, breath: 3400, energy: 0.22 },
  processing:   { tint: [0.75, 0.40, 1.00], beam: 1.20, rw: 1.10, osc: 0.20, breath: 1900, energy: 0.70 },
  deliberating: { tint: [0.28, 0.66, 1.00], beam: 0.32, rw: 1.30, osc: 0.08, breath: 4800, energy: 0.60 },
  speaking:     { tint: [1.00, 0.72, 0.20], beam: 0.50, rw: 1.00, osc: 0.06, breath: 2600, energy: 0.45 },
  interrupted:  { tint: [1.00, 0.48, 0.15], beam: 0.35, rw: 1.00, osc: 0.40, breath: 2000, energy: 0.30 },
  needs:        { tint: [1.00, 0.72, 0.20], beam: 0.40, rw: 1.20, osc: 0.05, breath: 4200, energy: 0.16 },
  dreaming:     { tint: [0.58, 0.50, 1.00], beam: 0.06, rw: 1.40, osc: 0.10, breath: 7400, energy: 0.12 },
  looking:      { tint: [0.25, 0.88, 0.62], beam: 0.80, rw: 0.55, osc: 0.02, breath: 5600, energy: 0.10 },
  away:         { tint: [0.80, 0.86, 1.00], beam: 0.08, rw: 0.80, osc: 0.04, breath: 6400, energy: 0.05 },
  alone:        { tint: [0.52, 0.57, 0.68], beam: 0.04, rw: 0.70, osc: 0.03, breath: 7400, energy: 0.02 },
};

function rng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
function graph(n) {
  const rand = rng(0x7a1), P = new Float32Array(n * 3), ph = new Float32Array(n), cl = new Uint8Array(n), adj = [], E = [], seen = new Set();
  const seeds = CLUSTERS.map(k => { const l = Math.hypot(...k.s); return k.s.map(v => v / l); });
  for (let i = 0; i < n; i++) {
    const y = 1 - 2 * (i + 0.5) / n, r = Math.sqrt(1 - y * y), th = i * 2.399963, j = 1 + (rand() - 0.5) * 0.12;
    const x = Math.cos(th) * r * 1.1, yy = y * 0.94, z = Math.sin(th) * r * 1.1, l = Math.hypot(x, yy, z);
    P.set([x * RADIUS * j, yy * RADIUS * j, z * RADIUS * j], i * 3); ph[i] = rand() * 6.283; adj.push([]);
    let b = 0, bd = -2; seeds.forEach((s, c) => { const d = (x * s[0] + yy * s[1] + z * s[2]) / l; if (d > bd) { bd = d; b = c; } }); cl[i] = b;
  }
  for (let i = 0; i < n; i++) {
    const ds = []; for (let j = 0; j < n; j++) if (j !== i) ds.push([(P[i*3]-P[j*3])**2 + (P[i*3+1]-P[j*3+1])**2 + (P[i*3+2]-P[j*3+2])**2, j]);
    ds.sort((a, b) => a[0] - b[0]);
    for (let q = 0; q < 3; q++) { const j = ds[q][1], key = i < j ? i * n + j : j * n + i; if (!seen.has(key)) { seen.add(key); E.push([i, j]); adj[i].push(j); adj[j].push(i); } }
  }
  return { n, P, ph, cl, adj, E };
}
function ico(r, detail) {
  const t = (1 + Math.sqrt(5)) / 2, V = [[-1,t,0],[1,t,0],[-1,-t,0],[1,-t,0],[0,-1,t],[0,1,t],[0,-1,-t],[0,1,-t],[t,0,-1],[t,0,1],[-t,0,-1],[-t,0,1]];
  let F = [[0,11,5],[0,5,1],[0,1,7],[0,7,10],[0,10,11],[1,5,9],[5,11,4],[11,10,2],[10,7,6],[7,1,8],[3,9,4],[3,4,2],[3,2,6],[3,6,8],[3,8,9],[4,9,5],[2,4,11],[6,2,10],[8,6,7],[9,8,1]];
  const mid = {}; const m = (a, b) => { const k = a < b ? a + '_' + b : b + '_' + a; if (mid[k] == null) { mid[k] = V.length; V.push([0,1,2].map(q => (V[a][q] + V[b][q]) / 2)); } return mid[k]; };
  if (detail) { const G = []; for (const [a, b, c] of F) { const x = m(a, b), y = m(b, c), z = m(c, a); G.push([a, x, z], [b, y, x], [c, z, y], [x, y, z]); } F = G; }
  const E = new Set(); for (const [a, b, c] of F) for (const [p, q] of [[a, b], [b, c], [c, a]]) E.add(p < q ? p + '_' + q : q + '_' + p);
  return { V: V.map(v => { const l = Math.hypot(...v); return v.map(k => k / l * r); }), E: [...E].map(s => s.split('_').map(Number)) };
}

const SKY_VS = `#version 300 es
in vec2 a; void main(){ gl_Position=vec4(a,0.,1.); }`;
const SKY_FS = `#version 300 es
precision highp float; out vec4 o;
uniform vec2 res,c; uniform float rimA,body,apt,dpr,R,dark,t,breath,beamA,rw0,energy,level,hot,ap,cam,osc; uniform vec3 tint;
float sq(float x){return x*x;}
void main(){
  vec2 p=vec2(gl_FragCoord.x,res.y*dpr-gl_FragCoord.y)/dpr, v=(p-c)/R; float vr=length(v), px=1./R;
  float ws=min(1.,130./R); float wob=1.+ws*(osc*.004*sin(atan(v.y,v.x)*5.+t*2.1)+level*.0045*sin(atan(v.y,v.x)*16.-t*9.)); float r=vr/wob;
  vec3 skyD=mix(vec3(.018,.026,.058),vec3(0.),smoothstep(.95,2.1,r)); skyD+=tint*.13*exp(-max(r-1.,0.)*3.6)*(.55+.45*breath);
  vec3 skyL=mix(vec3(.905,.925,.972),vec3(.972,.976,.986),smoothstep(1.,2.2,r)); skyL=mix(skyL,mix(vec3(1.),tint,.34),.42*exp(-max(r-1.,0.)*4.2));
  skyD*=body; vec3 col=mix(skyL,skyD,dark); float a=1.;
  float inn=1.-smoothstep(1.-1.5*px,1.+1.5*px,r);
  vec3 disc=mix(vec3(.003,.004,.012),mix(vec3(.030,.036,.078),vec3(.014,.020,.048),dark),smoothstep(.15,1.,r)); disc+=tint*(.020+.045*level)*exp(-r*2.2); disc*=body;
  col=mix(col,disc,inn);
  a=mix(a,mix(.62,0.,inn),cam); col=mix(col,vec3(0.),cam*(1.-inn));
  float w=(.0085+.006*energy+.010*level)*rw0*mix(1.,.6,cam); w=max(w,1.1*px);
  float prof=exp(-sq((r-1.)/w))+.4*exp(-sq((r-1.022)/(w*.6)))+.22*exp(-sq((r-1.)/(w*5.)));
  float ang=atan(v.y,v.x), beam=.55+.45*cos(ang-t*(.25+beamA*1.5)+.6);
  /* First Light: the rim can be drawn round from the top, both ways, with a bright head on each end */
  float top=abs(atan(v.x,-v.y))/3.14159, drawn=rimA>.999?1.:smoothstep(rimA+.004,rimA-.03,top)*step(.001,rimA), head=rimA>.999?0.:step(.001,rimA)*exp(-sq((top-rimA)/.02));
  float ra=clamp(prof*(.88+.12*breath)*(.45+.55*beam)*drawn+prof*head*1.6,0.,1.);
  vec3 rc=mix(vec3(.62,.76,1.),vec3(.90,.93,1.),dark); rc=mix(rc,tint,.52); rc=mix(rc,mix(vec3(.86,.16,.20),vec3(1.,.27,.30),dark),.8*hot);
  if(dark<.5) rc=mix(rc,tint*.86,.45);
  col=mix(col,rc,ra*(1.-.0*cam)); a=max(a,ra);
  float halo=exp(-sq((r-1.05)/.09))*beam*.30*dark*drawn; col+=mix(vec3(.36,.40,.82),tint,.5)*halo; a=max(a,halo*cam);
  float eye=max(cam,apt); if(eye>.01){ float tk=ang/6.28318*60.; float lg=step(abs(mod(floor(tk+.5),5.)),.5); float on=smoothstep(.10,.04,abs(fract(tk+.5)-.5));
    float band=smoothstep(1.035,1.037,r)*(1.-smoothstep(1.055+.02*lg,1.057+.02*lg,r)); float k=on*band*eye*(.45+.55*lg); col=mix(col,vec3(1.),k); a=max(a,k); }
  float hd=length(v-vec2(0.,-1.)); float dotR=mix(.018,.040,smoothstep(320.,120.,R));
  float d12=(1.-smoothstep(dotR,dotR+2.*px,hd))*hot; col=mix(col,vec3(1.,.27,.30),d12); a=max(a,d12);
  float gr=fract(sin(dot(gl_FragCoord.xy,vec2(12.9898,78.233)))*43758.5453); col+=(gr-.5)/255.*1.5;
  o=vec4(col*a,a);
}`;
const LINE_VS = `#version 300 es
in vec2 q; in vec4 ab; in vec4 col; uniform vec2 res; uniform float w; out vec4 vc; out float vy;
void main(){ vec2 a=ab.xy,b=ab.zw,d=b-a; float l=max(length(d),.001); vec2 n=vec2(-d.y,d.x)/l; vec2 p=mix(a,b,q.x)+n*q.y*(w+1.); vc=col; vy=q.y*(w+1.); gl_Position=vec4(p.x/res.x*2.-1.,1.-p.y/res.y*2.,0.,1.); }`;
const LINE_FS = `#version 300 es
precision highp float; in vec4 vc; in float vy; uniform float w; out vec4 o; void main(){ float a=vc.a*(1.-smoothstep(w*.5,w*.5+1.,abs(vy))); o=vec4(vc.rgb*a,0.); }`;
const PT_VS = `#version 300 es
in vec2 q; in vec3 ps; in vec4 col; uniform vec2 res; out vec4 vc; out vec2 u;
void main(){ vec2 p=ps.xy+q*ps.z; u=q; vc=col; gl_Position=vec4(p.x/res.x*2.-1.,1.-p.y/res.y*2.,0.,1.); }`;
const PT_FS = `#version 300 es
precision highp float; in vec4 vc; in vec2 u; out vec4 o; void main(){ float r=length(u); float k=exp(-r*r*18.)*1.15+exp(-r*r*4.)*.26; k*=1.-smoothstep(.8,1.,r); o=vec4(vc.rgb*vc.a*k,0.); }`;

/* First Light Rev 8's own black hole: light bent round a mass, and a thin hot disc. Its shadow is exactly the size of her rim. */
const HOLE_FS = `#version 300 es
precision highp float; out vec4 o; uniform vec2 res,c; uniform float R,t,tilt,roll,pull;
const float ROUT=12.5; float RIN; vec3 N; float sq(float x){return x*x;}
float h3(vec3 p){ p=fract(p*.1031); p+=dot(p,p.zyx+31.32); return fract((p.x+p.y)*p.z); }
float n3(vec3 p){ vec3 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(mix(h3(i),h3(i+vec3(1,0,0)),f.x),mix(h3(i+vec3(0,1,0)),h3(i+vec3(1,1,0)),f.x),f.y),mix(mix(h3(i+vec3(0,0,1)),h3(i+vec3(1,0,1)),f.x),mix(h3(i+vec3(0,1,1)),h3(i+vec3(1,1,1)),f.x),f.y),f.z); }
float rg(vec3 p){ float a=0.,w=.55; for(int i=0;i<3;i++){ a+=w*(1.-abs(n3(p)*2.-1.)); p=p*2.1+vec3(1.7,9.2,3.1); w*=.5; } return a; }
vec2 rt(vec2 q,float a){ float s=sin(a),k=cos(a); return vec2(k*q.x-s*q.y,s*q.x+k*q.y); }
vec3 disk(vec3 hp,float rr,vec3 v){ vec3 e1=normalize(cross(N,vec3(0.,0.,1.))),e2=cross(N,e1); vec2 q=vec2(dot(hp,e1),dot(hp,e2)); float w=2.2*pow(rr,-1.5),ph=t*.42,ta=fract(ph),tb=fract(ph+.5);
  float n1=rg(vec3(rt(q,w*(ta-.5)*22.)*.5,rr*2.1)),n2=rg(vec3(rt(q,w*(tb-.5)*22.)*.5+7.3,rr*2.1)); float nz=n1*(1.-abs(ta-.5)*2.)+n2*(1.-abs(tb-.5)*2.);
  float outer=mix(ROUT,RIN+.6,pull); float band=smoothstep(RIN,RIN+.45,rr)*(1.-smoothstep(outer*.5,outer,rr)); float temp=pow(RIN/rr,.75); vec3 vd=normalize(cross(N,hp)); float be=.30*sqrt(RIN/rr); float dop=1./max(1.-be*dot(vd,-normalize(v)),.5);
  float lanes=.62+.38*sin(rr*7.+nz*9.+n1*4.); float I=band*(.05+1.25*nz*nz*lanes)*temp*temp*dop*dop*dop; vec3 k=mix(vec3(1.,.50,.16),vec3(1.,.90,.74),clamp(temp*dop*.85-.12,0.,1.));
  return k*I*1.15+vec3(1.,.74,.44)*exp(-sq((rr-RIN-.12)/.15))*.7*dop; }
void main(){ RIN=mix(2.6,1.52,smoothstep(.45,1.,pull)); const float D=30.; float s=2.598*sqrt(1.-1./D)/D, f=R/(s/sqrt(1.-s*s)); vec2 p=gl_FragCoord.xy-c; p=rt(p,roll); vec3 v=normalize(vec3(p/f,1.)),q=vec3(0.,0.,-D),acc=vec3(0.); N=normalize(vec3(0.,cos(tilt),-sin(tilt))); float tr=1.;
  float b=dot(q,v),d2=dot(q,q)-b*b; if(d2<17.*17.){ q+=v*max(0.,-b-17.5); vec3 hv=cross(q,v); float h2=dot(hv,hv);
    for(int i=0;i<64;i++){ float r2=dot(q,q),r=sqrt(r2); if(r<1.) break; if(r>18.5&&dot(q,v)>0.) break; float dt=clamp(.13*r,.05,2.2); v+=-1.5*h2*q/(r2*r2*r)*dt; vec3 n=q+v*dt; float s0=dot(q,N),s1=dot(n,N); if(s0*s1<0.){ vec3 hp=mix(q,n,s0/(s0-s1)); float rr=length(hp); if(rr>RIN&&rr<ROUT){ vec3 e=disk(hp,rr,v); acc+=tr*e; tr*=1.-clamp(dot(e,vec3(.3)),0.,.85); } } q=n; } }
  o=vec4(1.-exp(-acc*1.25),1.); }`;
const COPY_FS = `#version 300 es
precision highp float; out vec4 o; uniform sampler2D pic; uniform vec2 res; uniform float gain; void main(){ o=vec4(texture(pic,gl_FragCoord.xy/res).rgb*gain,0.); }`;

window.createTIA = function (canvas) {
  const gl = canvas.getContext('webgl2', { alpha: true, premultipliedAlpha: true, antialias: false });
  if (!gl) return null;
  const prog = (vs, fs) => { const p = gl.createProgram(); for (const [t, s] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]]) { const h = gl.createShader(t); gl.shaderSource(h, s); gl.compileShader(h); if (!gl.getShaderParameter(h, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(h)); gl.attachShader(p, h); } gl.linkProgram(p); const u = {}, n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); for (let i = 0; i < n; i++) { const a = gl.getActiveUniform(p, i); u[a.name] = gl.getUniformLocation(p, a.name); } return { p, u }; };
  const sky = prog(SKY_VS, SKY_FS), line = prog(LINE_VS, LINE_FS), pt = prog(PT_VS, PT_FS);
  const G = graph(240), I1 = ico(40, 1), I2 = ico(22, 0), DUST = 160, MAXP = 60;
  const rand = rng(77), dust = Array.from({ length: DUST }, () => { const a = rand() * 6.283, y = rand() * 2 - 1, r = 175 + rand() * 260, s = Math.sqrt(1 - y * y); return [Math.cos(a) * s * r, y * r * .8, Math.sin(a) * s * r, .5 + rand() * 1.3, .10 + rand() * .22]; });
  const buf = (d, usage) => { const b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, d, usage || gl.STATIC_DRAW); return b; };
  const vaoSky = gl.createVertexArray(); gl.bindVertexArray(vaoSky); buf(new Float32Array([-1, -1, 3, -1, -1, 3])); let L = gl.getAttribLocation(sky.p, 'a'); gl.enableVertexAttribArray(L); gl.vertexAttribPointer(L, 2, gl.FLOAT, false, 0, 0);
  const maxLines = G.E.length + I1.E.length + I2.E.length + 8 * 10 + 700, lineData = new Float32Array(maxLines * 8), maxPts = G.n + MAXP + DUST + 1, ptData = new Float32Array(maxPts * 7);
  const mk = (pr, quad, stride, attrs, data) => { const v = gl.createVertexArray(); gl.bindVertexArray(v); buf(quad); let l = gl.getAttribLocation(pr.p, 'q'); gl.enableVertexAttribArray(l); gl.vertexAttribPointer(l, 2, gl.FLOAT, false, 0, 0); const b = buf(data, gl.DYNAMIC_DRAW); for (const [n, sz, off] of attrs) { l = gl.getAttribLocation(pr.p, n); gl.enableVertexAttribArray(l); gl.vertexAttribPointer(l, sz, gl.FLOAT, false, stride * 4, off * 4); gl.vertexAttribDivisor(l, 1); } return { v, b }; };
  const LV = mk(line, new Float32Array([0, -.5, 1, -.5, 0, .5, 1, .5]), 8, [['ab', 4, 0], ['col', 4, 4]], lineData);
  const PV = mk(pt, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), 7, [['ps', 3, 0], ['col', 4, 3]], ptData);

  const still = matchMedia('(prefers-reduced-motion: reduce)');
  let W = 1, H = 1, dpr = 1, t = 0, last = 0, yaw = .4, pitch = -.18, raf = 0, running = false, beat = 0;
  const S = { x: 0, y: 0, r: 100, vx: 0, vy: 0, vr: 0 }, T = { x: 0, y: 0, r: 100 };
  let F = null, state = 'rest', cur = JSON.parse(JSON.stringify(STATES.rest)), dark = 1, darkT = 1, hot = 0, hotT = 0, level = 0, levelT = 0, cam = 0, camT = 0, net = 1, netT = 1, placed = false, over = null, side = -1, sideA = 0, quiet = false;
  const flash = new Float32Array(G.n), dye = new Float32Array(G.n * 4), pulses = [], ripples = [], arcs = [], X = new Float32Array(G.n * 4);
  const hops = src => { const d = new Int16Array(G.n).fill(-1), q = [src]; d[src] = 0; for (let h = 0; h < q.length; h++) for (const w of G.adj[q[h]]) if (d[w] < 0) { d[w] = d[q[h]] + 1; q.push(w); } return d; };
  const ease = (a, b, k) => a + (b - a) * k;

  function resize() { const b = canvas.parentElement; W = b.clientWidth || 1; H = b.clientHeight || 1; dpr = Math.min(window.devicePixelRatio || 1, 2.5); canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr); }
  function proj(x, y, z, cy, sy, cp, sp, k) { const x1 = x * cy + z * sy, z1 = -x * sy + z * cy, y1 = y * cp - z1 * sp, z2 = y * sp + z1 * cp, f = CAM / (CAM - z2); return [S.x + x1 * f * k, S.y - y1 * f * k, z2, f]; }

  function frame(now) {
    if (!running) return; raf = requestAnimationFrame(frame);
    const dt = Math.min(window.__slow ? .5 : .05, (now - last) / 1000 || .016); last = now; draw(dt);
  }
  function draw(dt) {
    const calm = still.matches; if (!calm) t += dt * (quiet ? .4 : 1);
    // springs: her altitude
    const st = quiet ? 150 : 95, dm = quiet ? 24.5 : 17.5; if (F) { S.x = F.x; S.y = F.y; S.r = F.r; S.vx = S.vy = S.vr = 0; } else for (const k of ['x', 'y', 'r']) { if (calm) { S[k] = T[k]; continue; } const n = Math.max(1, Math.ceil(dt / .012)), h = dt / n; for (let i = 0; i < n; i++) { const v = 'v' + k; S[v] += (st * (T[k] - S[k]) - dm * S[v]) * h; S[k] += S[v] * h; } }
    const q = 1 - Math.exp(-dt * 4.5), tg = STATES[state]; for (const k of ['beam', 'rw', 'osc', 'energy', 'breath']) cur[k] = ease(cur[k], tg[k], q); const ot = over ? (state === 'rest' ? 1 : .5) : 0; cur.tint = cur.tint.map((v, i) => ease(v, ot ? tg.tint[i] * (1 - ot) + over[i] * ot : tg.tint[i], q)); sideA = ease(sideA, side >= 0 ? 1 : 0, 1 - Math.exp(-dt * 4));
    dark = ease(dark, darkT, 1 - Math.exp(-dt * 6)); hot = ease(hot, hotT, 1 - Math.exp(-dt * 8)); level = ease(level, levelT, 1 - Math.exp(-dt * 14)); cam = ease(cam, camT, 1 - Math.exp(-dt * 7)); net = ease(net, netT, 1 - Math.exp(-dt * 6));
    if (F) { Object.assign(cur, F.look); cur.tint = [...F.look.tint]; level = F.level; hot = F.hot; yaw = F.yaw; pitch = F.pitch; }
    const breath = .5 + .5 * Math.cos(t * 6.283 / (cur.breath / 1000)), e = cur.energy + level * .8, tint = cur.tint;
    if (side >= 0) { const sd = CLUSTERS[side].s, want = Math.atan2(-sd[0], sd[2]) + (calm ? 0 : .22 * Math.sin(t * .35)); let g = (want - yaw) % 6.28318; if (g > 3.14159) g -= 6.28318; if (g < -3.14159) g += 6.28318; yaw += calm ? g : g * (1 - Math.exp(-dt * 3.4)); } else if (!calm && !F) yaw += dt * (.10 + .10 * e);
    // events in the net
    if (!calm) {
      beat += F && !F.life ? 0 : dt; const every = .22 / (1 + e * 4); while (beat > every) { beat -= every; if (pulses.length < MAXP) { const a = Math.random() * G.n | 0; pulses.push({ a, b: G.adj[a][Math.random() * G.adj[a].length | 0], t: 0, s: 1 + Math.random() * .9 + e, h: 5 }); } }
      if ((!F || F.life) && Math.random() < dt * (.15 + 5 * Math.max(0, e - .3)) && arcs.length < 8) { let a = Math.random() * G.n | 0, b = a; for (let i = 0; i < 4; i++) b = G.adj[b][Math.random() * G.adj[b].length | 0]; if (a !== b) { arcs.push({ a, b, t: 0, l: .1 + Math.random() * .22, s: Math.random() * 99 }); flash[a] = flash[b] = 1; } }
      for (let i = ripples.length; i--;) { const r = ripples[i]; r.t += dt; const f = r.t * 11; for (let n = 0; n < G.n; n++) { const g = Math.abs(r.d[n] - f); if (g < 1.4) { flash[n] = Math.max(flash[n], (1 - g / 1.4) * (r.c ? 1.25 : .9)); if (r.c) { dye.set(r.c, n * 4); dye[n * 4 + 3] = 1; } } } if (r.t > 1.8) ripples.splice(i, 1); }
      for (let i = 0; i < G.n; i++) { flash[i] *= Math.exp(-dt * 3.2); if (flash[i] < .03) dye[i * 4 + 3] = 0; }
    }
    const k = S.r / SHELL_TO_RING / RADIUS, cy = Math.cos(yaw), sy = Math.sin(yaw), cp = Math.cos(pitch), sp = Math.sin(pitch), big = Math.min(2.1, Math.max(.75, S.r / 150));
    const mixK = F ? F.mix : over ? .55 : state === 'rest' ? .30 : .74; let ln = 0, pn = 0; const vis = net * (1 - cam);
    if (F && F.follow) { const p = proj(G.P[F.root*3], G.P[F.root*3+1], G.P[F.root*3+2], cy, sy, cp, sp, k), dx = (p[0] - S.x) * F.follow, dy = (p[1] - S.y) * F.follow; S.x -= dx; S.y -= dy; }
    const floor = y => F ? 1 - F.floor + F.floor * Math.max(.10, Math.min(1, (H * .955 - y) / (H * .17))) : S.r > 200 ? Math.max(.10, Math.min(1, (H * .955 - y) / (H * .17))) : 1;
    const addL = (a, b, c, al) => { al *= floor((a[1] + b[1]) / 2); if (al < .004 || ln >= maxLines) return; const o = ln++ * 8; lineData[o] = a[0]; lineData[o+1] = a[1]; lineData[o+2] = b[0]; lineData[o+3] = b[1]; lineData[o+4] = c[0]; lineData[o+5] = c[1]; lineData[o+6] = c[2]; lineData[o+7] = al; };
    const addP = (x, y, s, c, al) => { al *= floor(y); if (al < .004 || pn >= maxPts) return; const o = pn++ * 7; ptData[o] = x; ptData[o+1] = y; ptData[o+2] = s; ptData[o+3] = c[0]; ptData[o+4] = c[1]; ptData[o+5] = c[2]; ptData[o+6] = al; };
    if (vis > .01) {
      const wob = 1 + (2 + 14 * Math.min(1.6, e)) * .28, px = []; const spk = 1 + (state === 'speaking' ? .035 * level : 0);
      for (let i = 0; i < G.n; i++) { const w = (Math.sin(2.3 * t + G.ph[i]) * .6 + Math.sin(5.7 * t + 1.9 * G.ph[i]) * .4) * wob / RADIUS, m = (1 + w * .6) * spk; if (F) { const x = G.P[i*3] * m, y = G.P[i*3+1] * m, z = G.P[i*3+2] * m, z1 = -x * sy + z * cy, v = [x * cy + z * sy, y * cp - z1 * sp, y * sp + z1 * cp, 1]; F.node?.(i, v); const f = v[4] || CAM / (CAM - Math.min(v[2], 250)); px.push([S.x + v[0] * f * k, S.y - v[1] * f * k, v[2], f, v[3]]); continue; }
        px.push(proj(G.P[i*3] * m, G.P[i*3+1] * m, G.P[i*3+2] * m, cy, sy, cp, sp, k)); }
      const col = i => { const c = CLUSTERS[G.cl[i]].c; const d = dye[i * 4 + 3] * Math.min(1, flash[i] * 1.4); return [0, 1, 2].map(q => (c[q] * (1 - mixK) + tint[q] * mixK) * (1 - d) + dye[i * 4 + q] * d); };
      const paint = F && F.color ? i => F.color(i, col(i)) : col;
      for (let e = 0; e < G.E.length; e++) { let [a, b] = G.E[e]; let A = px[a], B = px[b], q = 1; if (F) { q = F.edge ? F.edge(e, a, b) : 1; if (q === 0) continue; if (q < 0) { [a, b, A, B] = [b, a, B, A]; q = -q; } if (q < 1) { B = [ease(A[0], B[0], q), ease(A[1], B[1], q), B[2]]; addP(B[0], B[1], 5 * big, [1, 1, 1], vis * .8); } } const z = (px[a][2] + px[b][2]) / 2 / RADIUS, f = Math.max(flash[a], flash[b]); addL(A, B, paint(a), vis * (F ? F.net * (q < 1 ? px[a][4] : Math.min(px[a][4], px[b][4])) : 1) * (.10 + .20 * (z * .5 + .5) + .45 * f)); }
      for (let i = 0; i < G.n; i++) { const z = px[i][2] / RADIUS, c = paint(i), f = flash[i]; addP(px[i][0], px[i][1], (F ? F.size : 1) * (5.2 + 2.4 * (z * .5 + .5) + 8 * f) * big * px[i][3], c.map(v => v + f * .5), vis * (F ? px[i][4] : 1) * (.34 + .58 * Math.max(0, z * .5 + .5) + .5 * f)); }
      for (let i = pulses.length; i--;) { const p = pulses[i]; p.t += dt * p.s * 1.6; if (p.t >= 1) { flash[p.b] = Math.max(flash[p.b], .45); if (--p.h <= 0) { pulses.splice(i, 1); continue; } const nb = G.adj[p.b].filter(n => n !== p.a); const n = nb.length ? nb[Math.random() * nb.length | 0] : p.a; p.a = p.b; p.b = n; p.t = 0; } const A = px[p.a], B = px[p.b]; addP(ease(A[0], B[0], p.t), ease(A[1], B[1], p.t), 5.5 * big, [.9, .95, 1].map((v, i) => v * .5 + tint[i] * .5), vis * .9 * (F ? F.net * Math.min(A[4], B[4]) : 1)); }
      for (let i = arcs.length; i--;) { const r = arcs[i]; r.t += dt; if (r.t > r.l) { arcs.splice(i, 1); continue; } const A = px[r.a], B = px[r.b]; let pv = A; for (let s = 1; s <= 10; s++) { const u = s / 10, j = (s < 10 ? 1 : 0) * 7 * big, cur2 = [ease(A[0], B[0], u) + Math.sin(r.s + s * 12.9 + t * 60) * j, ease(A[1], B[1], u) + Math.cos(r.s * 1.7 + s * 7.3 + t * 53) * j]; addL(pv, cur2, tint.map(v => v * .5 + .5), vis * .85 * (1 - r.t / r.l)); pv = cur2; } }
      const deep = Math.max(0, Math.min(1, (235 - S.r) / 60)) * (F ? F.core : 1); const spin = state === 'speaking' ? 1 + .12 * Math.sin(8 * t) * (.4 + level) : 1 + .04 * Math.sin(1.3 * t);
      for (const [I, a, al] of [[I1, yaw * 1.7, .34], [I2, -yaw * 2.6, .5]]) { const ca = Math.cos(a), sa = Math.sin(a), V = I.V.map(v => proj(v[0] * spin, v[1] * spin, v[2] * spin, ca, sa, Math.cos(.4), Math.sin(.4), k)); for (const [p, r] of I.E) addL(V[p], V[r], [.42, .63, 1].map((v, i) => v * .45 + tint[i] * .55), vis * al * deep); }
      addP(S.x, S.y, 46 * big * (.8 + .5 * e), tint, vis * deep * (.30 + .35 * level + .10 * breath));
    }
    if (dark > .3 && cam < .5) for (const d of dust) { const p = proj(d[0], d[1], d[2], Math.cos(yaw * .35), Math.sin(yaw * .35), cp, sp, k); if (Math.hypot(p[0] - S.x, p[1] - S.y) > S.r * 1.03) addP(p[0], p[1], d[3] * 1.7 * big, [.75, .83, 1], d[4] * dark * (1 - cam) * (F ? F.dust : 1)); }
    F?.extra?.(addP, addL, S, big);

    gl.viewport(0, 0, canvas.width, canvas.height); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT); gl.disable(gl.BLEND);
    gl.useProgram(sky.p); const u = sky.u; gl.uniform2f(u.res, W, H * canvas.height / (H * dpr)); gl.uniform2f(u.c, S.x, S.y); const f = (n, v) => { if (u[n]) gl.uniform1f(u[n], v); };
    f('dpr', dpr); f('R', S.r); f('dark', dark); f('t', t); f('breath', breath); f('beamA', cur.beam); f('rw0', cur.rw); f('energy', e); f('level', level); f('hot', hot); f('rimA', F ? F.rim : 1); f('body', F ? F.body : 1); f('apt', F ? F.eye : 0); f('cam', cam); f('osc', calm ? 0 : cur.osc * (quiet ? .35 : 1)); gl.uniform3fv(u.tint, tint);
    gl.bindVertexArray(vaoSky); gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE);
    if (F && F.hole > .004) drawHole();
    if (ln) { gl.useProgram(line.p); gl.uniform2f(line.u.res, W, H); gl.uniform1f(line.u.w, Math.max(.7, .8 * Math.min(1.35, big)) * (F ? F.wide : 1)); gl.bindVertexArray(LV.v); gl.bindBuffer(gl.ARRAY_BUFFER, LV.b); gl.bufferSubData(gl.ARRAY_BUFFER, 0, lineData, 0, ln * 8); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, ln); }
    if (pn) { gl.useProgram(pt.p); gl.uniform2f(pt.u.res, W, H); gl.bindVertexArray(PV.v); gl.bindBuffer(gl.ARRAY_BUFFER, PV.b); gl.bufferSubData(gl.ARRAY_BUFFER, 0, ptData, 0, pn * 7); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, pn); }
  }
  /* First Light: the black hole, traced at half size and laid under her. Only made if a take asks for it. */
  let hole = null; const HS = .5;
  function drawHole() {
    if (!hole) { const p = prog(SKY_VS, HOLE_FS), q = prog(SKY_VS, COPY_FS), tex = gl.createTexture(), fb = gl.createFramebuffer(); hole = { p, q, tex, fb, w: 0, h: 0 }; }
    const w = Math.max(2, Math.round(canvas.width * HS)), h = Math.max(2, Math.round(canvas.height * HS)); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, hole.tex);
    if (hole.w !== w || hole.h !== h) { gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null); for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v); gl.bindFramebuffer(gl.FRAMEBUFFER, hole.fb); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, hole.tex, 0); hole.w = w; hole.h = h; }
    gl.bindVertexArray(vaoSky); gl.bindFramebuffer(gl.FRAMEBUFFER, hole.fb); gl.viewport(0, 0, w, h); gl.disable(gl.BLEND); gl.useProgram(hole.p.p); const u = hole.p.u;
    gl.uniform2f(u.res, w, h); gl.uniform2f(u.c, S.x / W * w, (1 - S.y / H) * h); gl.uniform1f(u.R, S.r / W * w); gl.uniform1f(u.t, F.clock); gl.uniform1f(u.tilt, F.tilt); gl.uniform1f(u.roll, F.roll); gl.uniform1f(u.pull, F.pull); gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, canvas.width, canvas.height); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE); gl.useProgram(hole.q.p); gl.uniform1i(hole.q.u.pic, 0); gl.uniform2f(hole.q.u.res, canvas.width, canvas.height); gl.uniform1f(hole.q.u.gain, F.hole); gl.drawArrays(gl.TRIANGLES, 0, 3);
  }
  const api = {
    /* First Light takes over her body while it plays, then gives it back exactly where it is */
    G, hops, STATES, CLUSTERS, film(f) { F = f; if (!f) { yaw %= 6.28318; if (yaw > 3.14159) yaw -= 6.28318; } }, yaw: () => yaw,
    clear() { flash.fill(0); dye.fill(0); pulses.length = arcs.length = ripples.length = 0; }, spark(i, v, rgb) { flash[i] = Math.max(flash[i], v); if (rgb) { dye.set(rgb, i * 4); dye[i * 4 + 3] = 1; } }, wave(i, rgb) { ripples.push({ d: hops(i), t: 0, c: rgb }); if (ripples.length > 7) ripples.shift(); },
    size: () => ({ W, H }), resize, draw,
    start() { if (!running) { running = true; last = performance.now(); raf = requestAnimationFrame(frame); } }, stop() { running = false; cancelAnimationFrame(raf); },
    place(x, y, r) { T.x = x; T.y = y; T.r = r; if (!placed) { placed = true; S.x = x; S.y = y; S.r = r; } },
    jump() { S.x = T.x; S.y = T.y; S.r = T.r; S.vx = S.vy = S.vr = 0; },
    state(s) { if (STATES[s]) state = s; }, hot(v) { hotT = v ? 1 : 0; }, level(v) { levelT = v; }, camera(v) { camT = v ? 1 : 0; }, day(v) { darkT = v ? 0 : 1; }, net(v) { netT = v; },
    /* turn a side of her toward the front: 0 Interact, 1 Generate (taiModel.ts TAI_CLUSTERS), and borrow a colour */
    calm(v) { quiet = v; },
    world(cluster, rgb) { side = cluster ?? -1; over = rgb || null; },
    ripple() { ripples.push({ d: hops(Math.random() * G.n | 0), t: 0 }); if (ripples.length > 4) ripples.shift(); },
    /* First Light: spring open from a point, light every node at once, and send a coloured note through the net */
    pop(x, y, r) { placed = true; S.x = x; S.y = y; S.r = 2; S.vx = S.vy = S.vr = 0; T.x = x; T.y = y; T.r = r; ripples.length = arcs.length = 0; flash.fill(1.3); },
    splash(rgb) { ripples.push({ d: hops(Math.random() * G.n | 0), t: 0, c: rgb }); if (ripples.length > 7) ripples.shift(); },
    settle(n) { for (let i = 0; i < n; i++) draw(.033); },
  };
  return api;
};
})();
