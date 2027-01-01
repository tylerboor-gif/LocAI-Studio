// ── pocket/tiaBody.ts (v6.8.8.14 session 1, Gate B1) — her body on the phone: the same planet, seen from closer ──
//
// Her network, its five lobes and her states' motion are LocAI's own, read from the files the desktop draws her from:
//   graph      buildTaiGraph(240)     src/components/tai/taiModel.ts        (seed 0x7a1, three nearest neighbours)
//   core       two icosahedra         src/components/tai/taiScene.ts        (radius 40, subdivided once; radius 22)
//   motion     STATE_PROFILES         src/components/tai/horizon/horizonBus.ts
//   ring       its photon profile     src/components/tai/horizon/horizonShader.ts
// The shape of the drawing (WebGL2, no library) is the approved prototype's (design/tia-ios-companion, tia.js). What is the phone's own is
// altitude: her centre and radius are springs, so she rests on the bottom edge like a planet, rises to talk, and sets behind the words.
//
// She is drawn only while she can be seen, at half the rate while she rests and nothing moves her. With Reduce Motion she stands still
// and takes her place at once; Calm takes the bounce and the shimmer out. Where WebGL2 is missing or was taken away she is drawn flat.
//
// v6.9 s4 (Gate B1): First Light (firstLight.ts) takes her over with `film` while it plays: where she is, how she looks and where each of her points stands come from it, frame by
// frame, and with `film(null)` she goes on by herself from exactly there. Its black hole is a pass of its own, made when it is first needed and given back when it has gone.
// With no film nothing here draws differently.
import { buildTaiGraph, hopDistances, seededRandom, TAI_CLUSTERS } from '../components/tai/taiModel';
import { STATE_PROFILES } from '../components/tai/horizon/horizonBus';

type RGB = readonly [number, number, number];
interface Look { tint: RGB; energy: number; beam: number; width: number; osc: number; breath: number }
const from = (k: keyof typeof STATE_PROFILES, tint: RGB, energy: number): Look => { const p = STATE_PROFILES[k]; return { tint, energy, beam: p.beam, width: p.ringWidth, osc: p.osc, breath: p.breathMs }; };
/** The desktop's states in the desktop's colours, and two of the phone's own: `needs` (she waits for his yes) and `alone` (no line to the Mac). */
export const LOOKS = {
  rest: from('rest', [0.42, 0.62, 1], 0.08), listening: from('listening', [1, 0.16, 0.2], 0.22), processing: from('processing', [0.75, 0.4, 1], 0.7), deliberating: from('deliberating', [0.28, 0.66, 1], 0.6),
  speaking: from('speaking', [1, 0.72, 0.2], 0.45), interrupted: from('interrupted', [1, 0.48, 0.15], 0.3), dreaming: from('dreaming', [0.58, 0.5, 1], 0.12),
  /** v6.9 s7 (B2): something is being done for him, and nothing of it is to be heard yet: her brightest, with lights running round her (`orbit`) */ working: { ...from('processing', [0.66, 0.5, 1], 0.95), width: 2, beam: 1.1 },
  needs: { tint: [1, 0.72, 0.2], energy: 0.16, beam: 0.4, width: 1.2, osc: 0.05, breath: 4200 }, alone: { tint: [0.52, 0.57, 0.68], energy: 0.02, beam: 0.04, width: 0.7, osc: 0.03, breath: 7400 },
} as const satisfies Record<string, Look>;
export type BodyLook = keyof typeof LOOKS;

/** Where she sits on each screen: centre and radius, in points of a screen `w` by `h`. */
export type Altitude = 'now' | 'talk' | 'thread' | 'yes' | 'list' | 'pair' | /** v6.8.8.14 s2: under a composer */ 'world' | /** round what the camera sees */ 'show';
export const ALTITUDE: Record<Altitude, (w: number, h: number) => readonly [number, number, number]> = {
  /* Z.1: an eighth more of her stands over the edge; Generate and Interact sit on her rim (pocket.css .side) */ now: (w, h) => [w / 2, h * 0.94, Math.min(w * 0.76, h * 0.38)], talk: (w, h) => [w / 2, h * 0.305, Math.min(w * 0.335, h * 0.165)], thread: (w, h) => [w / 2, h + w * 1.02 - 76, w * 1.02],
  yes: (w, h) => [w / 2, h * 0.175, Math.min(w * 0.23, h * 0.105)], list: (w, h) => [w / 2, h + w * 0.9 - 74, w * 0.9], pair: (w, h) => [w / 2, h * 0.27, Math.min(w * 0.3, h * 0.14)],
  world: (w, h) => [w / 2, h + w * 1.02 - Math.max(60, Math.min(90, h * 0.092)), w * 1.02], show: (w, h) => [w / 2, h * 0.36, Math.min(w * 0.4, h * 0.21)],
};

const RADIUS = 130, SHELL_TO_RING = 1.22, CAMERA = 420, NODES = 240, DUST = 160, PULSES = 60, ARCS = 8, /** what a film may draw beside her */ FILM_LINES = 720, FILM_POINTS = 240, /** at work: lights round her, each with its tail */ RUNNERS = 3, TAIL = 22;
/** Where one of her points is on the screen, how deep, how much nearer it looks, and (in a film) how much of it is seen. */
type P3 = [number, number, number, number, number?];

/* ── First Light's hold on her (firstLight.ts) ── */
export interface FilmLook { tint: RGB; energy: number; beam: number; width: number; osc: number; breath: number }
/** One frame of a film. The numbers are hers as she is drawn; the four functions put her points, her web, their colours and what else is on the screen somewhere else. */
export interface FilmFrame {
  x: number; y: number; r: number; yaw: number; pitch: number; look: FilmLook; level: number; hot: number; /** her own pulses and sparks go on */ life: boolean;
  /** how much of her tint is in her points' own colours */ mix: number; /** she fades into the bottom edge, as on Now: 0 to 1 */ floor: number;
  net: number; wide: number; size: number; core: number; /** her ring, drawn round from the top */ rim: number; /** her ground and her glow */ body: number; /** the marks of a lens round her ring */ eye: number; dust: number;
  /** night, also on a phone in daylight: 1 is all night, 0 is the hour he has */ night: number;
  /** the black hole: how much of it, its own time, how it leans, how far its disc has fallen in */ hole: number; clock: number; tilt: number; roll: number; pull: number;
  /** v: x, y, z, how much of it is seen, and how much nearer it looks (0: by its depth) */ node: ((i: number, v: number[]) => void) | null;
  /** how much of a link is drawn, from its first point; below 0, from its other one */ edge: ((e: number, a: number, b: number) => number) | null; color: ((i: number, c: number[]) => number[]) | null;
  extra: ((dot: (x: number, y: number, size: number, c: ArrayLike<number>, al: number) => void, line: (from: ArrayLike<number>, to: ArrayLike<number>, c: ArrayLike<number>, al: number) => void, at: { x: number; y: number; r: number }, big: number) => void) | null;
}
export function icosahedron(r: number, subdivide: boolean): { v: number[][]; e: Array<[number, number]> } {
  const t = (1 + Math.sqrt(5)) / 2, v: number[][] = [[-1, t, 0], [1, t, 0], [-1, -t, 0], [1, -t, 0], [0, -1, t], [0, 1, t], [0, -1, -t], [0, 1, -t], [t, 0, -1], [t, 0, 1], [-t, 0, -1], [-t, 0, 1]];
  let f = [[0, 11, 5], [0, 5, 1], [0, 1, 7], [0, 7, 10], [0, 10, 11], [1, 5, 9], [5, 11, 4], [11, 10, 2], [10, 7, 6], [7, 1, 8], [3, 9, 4], [3, 4, 2], [3, 2, 6], [3, 6, 8], [3, 8, 9], [4, 9, 5], [2, 4, 11], [6, 2, 10], [8, 6, 7], [9, 8, 1]];
  const middle = new Map<string, number>(), mid = (a: number, b: number) => { const k = a < b ? `${a}_${b}` : `${b}_${a}`; let m = middle.get(k); if (m === undefined) { m = v.length; middle.set(k, m); v.push([0, 1, 2].map(q => (v[a]![q]! + v[b]![q]!) / 2)); } return m; };
  if (subdivide) f = f.flatMap(([a, b, c]) => { const x = mid(a!, b!), y = mid(b!, c!), z = mid(c!, a!); return [[a!, x, z], [b!, y, x], [c!, z, y], [x, y, z]]; });
  const e = new Set<string>(); for (const [a, b, c] of f) for (const [p, q] of [[a!, b!], [b!, c!], [c!, a!]]) e.add(p! < q! ? `${p}_${q}` : `${q}_${p}`);
  return { v: v.map(p => { const l = Math.hypot(...p); return p.map(k => k / l * r); }), e: [...e].map(k => k.split('_').map(Number) as [number, number]) };
}

/** One frame, ready to draw: lines (x0 y0 x1 y1 r g b a), points (x y size r g b a), and her disc and ring. */
interface Frame { w: number; h: number; dpr: number; lines: Float32Array; ln: number; points: Float32Array; pn: number; lineWidth: number; x: number; y: number; r: number; dark: number; t: number; breath: number; tint: RGB; beam: number; width: number; osc: number; energy: number; level: number; hot: number;
  rim: number; body: number; eye: number; hole: Pick<FilmFrame, 'hole' | 'clock' | 'tilt' | 'roll' | 'pull'> | null }
interface Painter { draw(f: Frame): void; lost(): boolean }

const SKY_VS = '#version 300 es\nin vec2 a;void main(){gl_Position=vec4(a,0.,1.);}';
const SKY_FS = `#version 300 es
precision highp float;out vec4 o;uniform vec2 res,c;uniform float dpr,R,dark,t,breath,beamA,rw0,energy,level,hot,osc,rimA,body,apt;uniform vec3 tint;
float sq(float x){return x*x;}
void main(){
 vec2 p=vec2(gl_FragCoord.x,res.y*dpr-gl_FragCoord.y)/dpr,v=(p-c)/R;float vr=length(v),px=1./R;
 float ws=min(1.,130./R),wob=1.+ws*(osc*.004*sin(atan(v.y,v.x)*5.+t*2.1)+level*.0045*sin(atan(v.y,v.x)*16.-t*9.)),r=vr/wob;
 vec3 skyD=mix(vec3(.018,.026,.058),vec3(0.),smoothstep(.95,2.1,r));skyD+=tint*.13*exp(-max(r-1.,0.)*3.6)*(.55+.45*breath);
 vec3 skyL=mix(vec3(.905,.925,.972),vec3(.972,.976,.986),smoothstep(1.,2.2,r));skyL=mix(skyL,mix(vec3(1.),tint,.34),.42*exp(-max(r-1.,0.)*4.2));
 skyD*=body;vec3 col=mix(skyL,skyD,dark);float inn=1.-smoothstep(1.-1.5*px,1.+1.5*px,r);
 vec3 disc=mix(vec3(.003,.004,.012),mix(vec3(.030,.036,.078),vec3(.014,.020,.048),dark),smoothstep(.15,1.,r));disc+=tint*(.020+.045*level)*exp(-r*2.2);disc*=body;
 col=mix(col,disc,inn);
 float w=max((.0085+.006*energy+.010*level)*rw0,1.1*px),prof=exp(-sq((r-1.)/w))+.4*exp(-sq((r-1.022)/(w*.6)))+.22*exp(-sq((r-1.)/(w*5.)));
 float ang=atan(v.y,v.x),beam=.55+.45*cos(ang-t*(.25+beamA*1.5)+.6),top=abs(atan(v.x,-v.y))/3.14159;
 float drawn=rimA>.999?1.:smoothstep(rimA+.004,rimA-.03,top)*step(.001,rimA),head=rimA>.999?0.:step(.001,rimA)*exp(-sq((top-rimA)/.02));
 float ra=clamp(prof*(.88+.12*breath)*(.45+.55*beam)*drawn+prof*head*1.6,0.,1.);
 vec3 rc=mix(vec3(.62,.76,1.),vec3(.90,.93,1.),dark);rc=mix(rc,tint,.52);rc=mix(rc,mix(vec3(.86,.16,.20),vec3(1.,.27,.30),dark),.8*hot);if(dark<.5)rc=mix(rc,tint*.86,.45);
 col=mix(col,rc,ra);col+=mix(vec3(.36,.40,.82),tint,.5)*exp(-sq((r-1.05)/.09))*beam*.30*dark*drawn;
 if(apt>.01){float tk=ang/6.28318*60.,lg=step(abs(mod(floor(tk+.5),5.)),.5),on=smoothstep(.10,.04,abs(fract(tk+.5)-.5)),bd=smoothstep(1.035,1.037,r)*(1.-smoothstep(1.055+.02*lg,1.057+.02*lg,r));col=mix(col,vec3(1.),on*bd*apt*(.45+.55*lg));}
 float dotR=mix(.018,.040,smoothstep(320.,120.,R)),d12=(1.-smoothstep(dotR,dotR+2.*px,length(v-vec2(0.,-1.))))*hot;col=mix(col,vec3(1.,.27,.30),d12);
 col+=(fract(sin(dot(gl_FragCoord.xy,vec2(12.9898,78.233)))*43758.5453)-.5)/255.*1.5;o=vec4(col,1.);
}`;
const LINE_VS = '#version 300 es\nin vec2 q;in vec4 ab;in vec4 col;uniform vec2 res;uniform float w;out vec4 vc;out float vy;void main(){vec2 a=ab.xy,b=ab.zw,d=b-a;float l=max(length(d),.001);vec2 n=vec2(-d.y,d.x)/l,p=mix(a,b,q.x)+n*q.y*(w+1.);vc=col;vy=q.y*(w+1.);gl_Position=vec4(p.x/res.x*2.-1.,1.-p.y/res.y*2.,0.,1.);}';
const LINE_FS = '#version 300 es\nprecision highp float;in vec4 vc;in float vy;uniform float w;out vec4 o;void main(){float a=vc.a*(1.-smoothstep(w*.5,w*.5+1.,abs(vy)));o=vec4(vc.rgb*a,0.);}';
const POINT_VS = '#version 300 es\nin vec2 q;in vec3 ps;in vec4 col;uniform vec2 res;out vec4 vc;out vec2 u;void main(){vec2 p=ps.xy+q*ps.z;u=q;vc=col;gl_Position=vec4(p.x/res.x*2.-1.,1.-p.y/res.y*2.,0.,1.);}';
const POINT_FS = '#version 300 es\nprecision highp float;in vec4 vc;in vec2 u;out vec4 o;void main(){float r=length(u),k=exp(-r*r*18.)*1.15+exp(-r*r*4.)*.26;k*=1.-smoothstep(.8,1.,r);o=vec4(vc.rgb*vc.a*k,0.);}';

/** First Light Rev 8's own black hole: light bent round a mass, and a thin hot disc. Its shadow is exactly the size of her ring. Traced at half the size, and laid under her. */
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
const HOLE_SCALE = .5;

function glPainter(canvas: HTMLCanvasElement, maxLines: number, maxPoints: number): Painter | null {
  const gl = canvas.getContext('webgl2', { alpha: false, antialias: false, powerPreference: 'low-power' });
  if (!gl) return null;
  const program = (vs: string, fs: string) => {
    const p = gl.createProgram(); for (const [t, s] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]] as const) { const h = gl.createShader(t)!; gl.shaderSource(h, s); gl.compileShader(h); gl.attachShader(p, h); }
    gl.linkProgram(p); if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p) ?? 'the shader did not link');
    const at = new Map<string, WebGLUniformLocation | null>(); return { p, u: (n: string) => { if (!at.has(n)) at.set(n, gl.getUniformLocation(p, n)); return at.get(n)!; } };
  };
  try {
    const sky = program(SKY_VS, SKY_FS), line = program(LINE_VS, LINE_FS), point = program(POINT_VS, POINT_FS);
    const buffer = (d: Float32Array | number, use: number) => { const b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b); if (typeof d === 'number') gl.bufferData(gl.ARRAY_BUFFER, d, use); else gl.bufferData(gl.ARRAY_BUFFER, d, use); return b; };
    const attribute = (p: WebGLProgram, n: string, size: number, stride: number, offset: number, each: number) => { const l = gl.getAttribLocation(p, n); gl.enableVertexAttribArray(l); gl.vertexAttribPointer(l, size, gl.FLOAT, false, stride * 4, offset * 4); if (each) gl.vertexAttribDivisor(l, each); };
    const skyV = gl.createVertexArray(); gl.bindVertexArray(skyV); buffer(new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW); attribute(sky.p, 'a', 2, 0, 0, 0);
    const many = (p: WebGLProgram, quad: number[], stride: number, max: number, parts: Array<[string, number, number]>) => { const v = gl.createVertexArray(); gl.bindVertexArray(v); buffer(new Float32Array(quad), gl.STATIC_DRAW); attribute(p, 'q', 2, 0, 0, 0); const b = buffer(max * stride * 4, gl.DYNAMIC_DRAW); for (const [n, size, off] of parts) attribute(p, n, size, stride, off, 1); return { v, b }; };
    const L = many(line.p, [0, -.5, 1, -.5, 0, .5, 1, .5], 8, maxLines, [['ab', 4, 0], ['col', 4, 4]]), P = many(point.p, [-1, -1, 1, -1, -1, 1, 1, 1], 7, maxPoints, [['ps', 3, 0], ['col', 4, 3]]);
    /* The black hole. A phone that will not take its shader shows the film without it. */
    let hole: { trace: ReturnType<typeof program>; copy: ReturnType<typeof program>; tex: WebGLTexture; to: WebGLFramebuffer; w: number; h: number } | null = null, noHole = false;
    const dropHole = () => { if (!hole) return; gl.deleteTexture(hole.tex); gl.deleteFramebuffer(hole.to); gl.deleteProgram(hole.trace.p); gl.deleteProgram(hole.copy.p); hole = null; };
    const drawHole = (f: Frame, k: NonNullable<Frame['hole']>) => {
      if (!hole) { try { hole = { trace: program(SKY_VS, HOLE_FS), copy: program(SKY_VS, COPY_FS), tex: gl.createTexture()!, to: gl.createFramebuffer()!, w: 0, h: 0 }; } catch { noHole = true; return; } }
      const w = Math.max(2, Math.round(canvas.width * HOLE_SCALE)), h = Math.max(2, Math.round(canvas.height * HOLE_SCALE)); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, hole.tex); gl.bindFramebuffer(gl.FRAMEBUFFER, hole.to);
      if (hole.w !== w || hole.h !== h) { gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null); for (const [n, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]] as const) gl.texParameteri(gl.TEXTURE_2D, n, v); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, hole.tex, 0); hole.w = w; hole.h = h; }
      const t = hole.trace, c = hole.copy; gl.bindVertexArray(skyV); gl.viewport(0, 0, w, h); gl.disable(gl.BLEND); gl.useProgram(t.p);
      gl.uniform2f(t.u('res'), w, h); gl.uniform2f(t.u('c'), f.x / f.w * w, (1 - f.y / f.h) * h); for (const [n, v] of [['R', f.r / f.w * w], ['t', k.clock], ['tilt', k.tilt], ['roll', k.roll], ['pull', k.pull]] as const) gl.uniform1f(t.u(n), v); gl.drawArrays(gl.TRIANGLES, 0, 3);
      gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, canvas.width, canvas.height); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE); gl.useProgram(c.p); gl.uniform1i(c.u('pic'), 0); gl.uniform2f(c.u('res'), canvas.width, canvas.height); gl.uniform1f(c.u('gain'), k.hole); gl.drawArrays(gl.TRIANGLES, 0, 3);
    };
    return {
      lost: () => gl.isContextLost(),
      draw(f) {
        gl.viewport(0, 0, canvas.width, canvas.height); gl.disable(gl.BLEND); gl.useProgram(sky.p);
        gl.uniform2f(sky.u('res'), f.w, canvas.height / f.dpr); gl.uniform2f(sky.u('c'), f.x, f.y); gl.uniform3fv(sky.u('tint'), f.tint as unknown as number[]);
        for (const [n, v] of [['dpr', f.dpr], ['R', f.r], ['dark', f.dark], ['t', f.t], ['breath', f.breath], ['beamA', f.beam], ['rw0', f.width], ['energy', f.energy], ['level', f.level], ['hot', f.hot], ['osc', f.osc], ['rimA', f.rim], ['body', f.body], ['apt', f.eye]] as const) gl.uniform1f(sky.u(n), v);
        gl.bindVertexArray(skyV); gl.drawArrays(gl.TRIANGLES, 0, 3); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE);
        if (f.hole && !noHole) drawHole(f, f.hole); else dropHole();
        if (f.ln) { gl.useProgram(line.p); gl.uniform2f(line.u('res'), f.w, f.h); gl.uniform1f(line.u('w'), f.lineWidth); gl.bindVertexArray(L.v); gl.bindBuffer(gl.ARRAY_BUFFER, L.b); gl.bufferSubData(gl.ARRAY_BUFFER, 0, f.lines, 0, f.ln * 8); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, f.ln); }
        if (f.pn) { gl.useProgram(point.p); gl.uniform2f(point.u('res'), f.w, f.h); gl.bindVertexArray(P.v); gl.bindBuffer(gl.ARRAY_BUFFER, P.b); gl.bufferSubData(gl.ARRAY_BUFFER, 0, f.points, 0, f.pn * 7); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, f.pn); }
      },
    };
  } catch { return null; }   // a shader this phone will not take: she is drawn flat
}
/** The same frame with a 2D canvas. */
export function flatPainter(canvas: HTMLCanvasElement): Painter | null {
  const c = canvas.getContext('2d', { alpha: false }); if (!c) return null;
  const css = (v: ArrayLike<number>, a: number, at = 0) => `rgba(${[0, 1, 2].map(i => Math.round(Math.max(0, Math.min(1, v[at + i]!)) * 255)).join(',')},${Math.max(0, Math.min(1, a)).toFixed(3)})`;
  return {
    lost: () => false,
    draw(f) {
      c.setTransform(f.dpr, 0, 0, f.dpr, 0, 0); c.globalCompositeOperation = 'source-over';
      const night = f.dark > 0.5, g = f.body, sky = c.createRadialGradient(f.x, f.y, f.r, f.x, f.y, f.r * 2.1); sky.addColorStop(0, night ? css([(0.018 + f.tint[0] * 0.1) * g, (0.026 + f.tint[1] * 0.1) * g, (0.058 + f.tint[2] * 0.1) * g], 1) : '#e7ecf8'); sky.addColorStop(1, night ? '#000' : '#f8f9fb');
      c.fillStyle = sky; c.fillRect(0, 0, f.w, f.h);
      const disc = c.createRadialGradient(f.x, f.y, f.r * 0.1, f.x, f.y, f.r); disc.addColorStop(0, '#01010a'); disc.addColorStop(1, night ? '#04050c' : '#080a14');
      c.fillStyle = disc; c.beginPath(); c.arc(f.x, f.y, f.r, 0, 7); c.fill();
      c.globalCompositeOperation = 'lighter'; c.lineWidth = f.lineWidth;
      for (let i = 0; i < f.ln; i++) { const o = i * 8; c.strokeStyle = css(f.lines, f.lines[o + 7]!, o + 4); c.beginPath(); c.moveTo(f.lines[o]!, f.lines[o + 1]!); c.lineTo(f.lines[o + 2]!, f.lines[o + 3]!); c.stroke(); }
      for (let i = 0; i < f.pn; i++) { const o = i * 7, r = Math.max(0.6, f.points[o + 2]! * 0.3); c.fillStyle = css(f.points, Math.min(0.9, f.points[o + 6]!), o + 3); c.beginPath(); c.arc(f.points[o]!, f.points[o + 1]!, r, 0, 7); c.fill(); }
      c.globalCompositeOperation = 'source-over'; const w = Math.max(1.6, f.r * 0.014 * f.width); c.lineWidth = w; c.strokeStyle = css(f.hot > 0.5 ? [1, 0.27, 0.3] : [0.5 + f.tint[0] * 0.5, 0.5 + f.tint[1] * 0.5, 0.5 + f.tint[2] * 0.5], 0.7 + 0.25 * f.breath); c.beginPath(); c.arc(f.x, f.y, f.r, 0, 7); c.stroke();
    },
  };
}

export interface BodyOptions { /* tests */ flat?: boolean; reduced?: () => boolean; hidden?: () => boolean; raf?: (f: (t: number) => void) => number; caf?: (n: number) => void }
/** Her, on a canvas of her own that fills `host`. */
export function createTiaBody(host: HTMLElement, o: BodyOptions = {}) {
  const make = () => { const c = document.createElement('canvas'); c.setAttribute('aria-hidden', 'true'); return c; };
  let canvas = make(); host.append(canvas);
  const still = globalThis.matchMedia?.('(prefers-reduced-motion: reduce)'), reduced = o.reduced ?? (() => still?.matches === true), hidden = o.hidden ?? (() => document.visibilityState === 'hidden');
  const raf = o.raf ?? (f => requestAnimationFrame(f)), caf = o.caf ?? (n => cancelAnimationFrame(n));
  const G = buildTaiGraph(NODES, RADIUS), pairs: Array<[number, number]> = []; for (let i = 0; i < G.edges.length; i += 2) pairs.push([G.edges[i]!, G.edges[i + 1]!]);
  const outer = icosahedron(40, true), inner = icosahedron(22, false), maxLines = pairs.length + outer.e.length + inner.e.length + ARCS * 10 + FILM_LINES, maxPoints = NODES + PULSES + DUST + 1 + FILM_POINTS + RUNNERS * TAIL;
  const dustRand = seededRandom(77), dust = Array.from({ length: DUST }, () => { const a = dustRand() * 6.283, y = dustRand() * 2 - 1, r = 175 + dustRand() * 260, s = Math.sqrt(1 - y * y); return [Math.cos(a) * s * r, y * r * .8, Math.sin(a) * s * r, .5 + dustRand() * 1.3, .10 + dustRand() * .22] as const; });
  let painter: Painter | null = null, kind: 'webgl2' | 'flat' | 'none' = 'none';
  const pickPainter = () => {
    const gl = o.flat ? null : glPainter(canvas, maxLines, maxPoints); if (gl) { painter = gl; kind = 'webgl2'; return; }
    painter = flatPainter(canvas);
    if (!painter) { const c = make(); c.width = canvas.width; c.height = canvas.height; canvas.replaceWith(c); canvas = c; painter = flatPainter(canvas); }   // a canvas that once was WebGL's gives no other context
    kind = painter ? 'flat' : 'none';
  };
  pickPainter();
  const lines = new Float32Array(maxLines * 8), points = new Float32Array(maxPoints * 7), flash = new Float32Array(NODES), /** a colour a wave of the film leaves in a point while it is lit */ dye = new Float32Array(NODES * 4);
  const pulses: Array<{ a: number; b: number; t: number; s: number; hops: number }> = [], ripples: Array<{ d: Int16Array; t: number; c?: RGB }> = [], arcs: Array<{ a: number; b: number; t: number; l: number; s: number }> = [];
  const at = { x: 0, y: 0, r: 100 }, speed = { x: 0, y: 0, r: 0 }, to = { x: 0, y: 0, r: 100 };
  let W = 1, H = 1, dpr = 1, t = 0, last = 0, yaw = .4, running = 0, on = false, beat = 0, frames = 0, drawn = 0, placed = false, calm = false, day = 0, dayTo = 0, hot = 0, hotTo = 0, level = 0, levelTo = 0, atWork = 0, orbit = 0, look: BodyLook = 'alone', where: Altitude = 'pair', F: FilmFrame | null = null;
  const cur = { tint: [...LOOKS.rest.tint] as [number, number, number], energy: LOOKS.rest.energy as number, beam: LOOKS.rest.beam as number, width: LOOKS.rest.width as number, osc: LOOKS.rest.osc as number, breath: LOOKS.rest.breath as number };
  const ownMix = (l: BodyLook) => (l === 'rest' ? .30 : .74), nearer = (z: number) => CAMERA / (CAMERA - Math.min(z, 250));
  const ease = (a: number, b: number, k: number) => a + (b - a) * k, pick = (n: number) => Math.random() * n | 0;
  const sit = () => { [to.x, to.y, to.r] = ALTITUDE[where](W, H); if (!placed || reduced()) { placed = true; Object.assign(at, to); speed.x = speed.y = speed.r = 0; } };
  const moving = () => Math.abs(speed.x) + Math.abs(speed.y) + Math.abs(speed.r) > 1 || Math.abs(to.r - at.r) + Math.abs(to.y - at.y) > .5;

  function step(dt: number): Frame {
    const quietly = reduced() && !F; if (!quietly) t += dt * (calm ? .4 : 1);
    const pull = calm ? 150 : 95, drag = calm ? 24.5 : 17.5;
    if (F) { at.x = F.x; at.y = F.y; at.r = F.r; speed.x = speed.y = speed.r = 0; }
    else for (const k of ['x', 'y', 'r'] as const) { if (quietly) { at[k] = to[k]; speed[k] = 0; continue; } const n = Math.max(1, Math.ceil(dt / .012)), h = dt / n; for (let i = 0; i < n; i++) { speed[k] += (pull * (to[k] - at[k]) - drag * speed[k]) * h; at[k] += speed[k] * h; } }
    const q = quietly ? 1 : 1 - Math.exp(-dt * 4.5), L = LOOKS[look];
    for (const k of ['energy', 'beam', 'width', 'osc', 'breath'] as const) cur[k] = ease(cur[k], L[k], q); cur.tint = cur.tint.map((v, i) => ease(v, L.tint[i]!, q)) as [number, number, number];
    day = quietly ? dayTo : ease(day, dayTo, 1 - Math.exp(-dt * 6)); hot = quietly ? hotTo : ease(hot, hotTo, 1 - Math.exp(-dt * 8)); level = quietly ? 0 : ease(level, levelTo, 1 - Math.exp(-dt * 14));
    atWork = F ? 0 : quietly ? 0 : ease(atWork, look === 'working' ? 1 : 0, 1 - Math.exp(-dt * 5));
    if (F) { Object.assign(cur, F.look); cur.tint = [...F.look.tint]; level = F.level; hot = F.hot; yaw = F.yaw; }
    const breath = .5 + .5 * Math.cos(t * 6.283 / (cur.breath / 1000)), e = cur.energy + level * .8, tint = cur.tint;
    if (!quietly) {
      const alive = !F || F.life; if (!F) yaw += dt * (.10 + .10 * e + (calm ? .06 : .34) * atWork); orbit += dt * (calm ? .5 : 1.9 + .9 * Math.sin(t * 1.3)) * atWork; if (alive) beat += dt; const every = .22 / (1 + e * 4);
      while (beat > every) { beat -= every; if (pulses.length < PULSES) { const a = pick(NODES), n = G.adj[a]!; if (n.length) pulses.push({ a, b: n[pick(n.length)]!, t: 0, s: 1 + Math.random() * .9 + e, hops: 5 }); } }
      if (alive && !calm && Math.random() < dt * (.15 + 5 * Math.max(0, e - .3)) && arcs.length < ARCS) { const a = pick(NODES); let b = a; for (let i = 0; i < 4; i++) { const n = G.adj[b]!; if (n.length) b = n[pick(n.length)]!; } if (a !== b) { arcs.push({ a, b, t: 0, l: .1 + Math.random() * .22, s: Math.random() * 99 }); flash[a] = flash[b] = 1; } }
      for (let i = ripples.length; i--;) { const r = ripples[i]!; r.t += dt; const f = r.t * 11; for (let n = 0; n < NODES; n++) { const g = Math.abs(r.d[n]! - f); if (r.d[n]! >= 0 && g < 1.4) { flash[n] = Math.max(flash[n]!, (1 - g / 1.4) * (r.c ? 1.25 : .9)); if (r.c) { dye.set(r.c as unknown as number[], n * 4); dye[n * 4 + 3] = 1; } } } if (r.t > 1.8) ripples.splice(i, 1); }
      for (let i = 0; i < NODES; i++) { flash[i]! *= Math.exp(-dt * 3.2); if (flash[i]! < .03) dye[i * 4 + 3] = 0; }
    }
    const scale = at.r / SHELL_TO_RING / RADIUS, cp = Math.cos(F?.pitch ?? -.18), sp = Math.sin(F?.pitch ?? -.18), big = Math.min(2.1, Math.max(.75, at.r / 150)), mix = F ? F.mix : ownMix(look);
    const project = (x: number, y: number, z: number, c: number, s: number, cq = cp, sq = sp): P3 => { const x1 = x * c + z * s, z1 = -x * s + z * c, y1 = y * cq - z1 * sq, z2 = y * sq + z1 * cq, f = CAMERA / (CAMERA - z2); return [at.x + x1 * f * scale, at.y - y1 * f * scale, z2, f]; };
    let ln = 0, pn = 0;
    // On the edge of the screen she fades into it, so what is under his thumb can be read.
    const fade = F ? F.floor : at.r > 200 ? 1 : 0, floor = (y: number) => (fade ? 1 - fade + fade * Math.max(.10, Math.min(1, (H * .955 - y) / (H * .17))) : 1);
    const line = (a: ArrayLike<number | undefined>, b: ArrayLike<number | undefined>, c: ArrayLike<number>, al: number) => { al *= floor((a[1]! + b[1]!) / 2); if (al < .004 || ln >= maxLines) return; lines.set([a[0]!, a[1]!, b[0]!, b[1]!, c[0]!, c[1]!, c[2]!, al], ln++ * 8); };
    const dot = (x: number, y: number, s: number, c: ArrayLike<number>, al: number) => { al *= floor(y); if (al < .004 || pn >= maxPoints) return; points.set([x, y, s, c[0]!, c[1]!, c[2]!, al], pn++ * 7); };
    const cy = Math.cos(yaw), sy = Math.sin(yaw), wobble = 1 + (2 + 14 * Math.min(1.6, e)) * .28, swell = 1 + (look === 'speaking' ? .035 * level : 0), px: P3[] = [];
    for (let i = 0; i < NODES; i++) { const ph = G.phase[i]!, m = (1 + (quietly ? 0 : (Math.sin(2.3 * t + ph) * .6 + Math.sin(5.7 * t + 1.9 * ph) * .4) * wobble / RADIUS * .6)) * swell; const X = G.pos[i * 3]! * m, Y = G.pos[i * 3 + 1]! * m, Z = G.pos[i * 3 + 2]! * m; if (!F?.node) { px.push(project(X, Y, Z, cy, sy)); continue; }
      const z1 = -X * sy + Z * cy, v = [X * cy + Z * sy, Y * cp - z1 * sp, Y * sp + z1 * cp, 1, 0]; F.node(i, v); const f = v[4] || nearer(v[2]!); px.push([at.x + v[0]! * f * scale, at.y - v[1]! * f * scale, v[2]!, f, v[3]!]); }
    const seen = (i: number) => px[i]![4] ?? 1, own = (i: number) => { const c = TAI_CLUSTERS[G.cluster[i]!]!.color, d = dye[i * 4 + 3]! * Math.min(1, flash[i]! * 1.4); return [0, 1, 2].map(k => { const v = c[k]! * (1 - mix) + tint[k]! * mix; return d ? v * (1 - d) + dye[i * 4 + k]! * d : v; }); };
    const colour = F?.color ? (i: number) => F!.color!(i, own(i)) : own, net = F ? F.net : 1, size = F ? F.size : 1;
    for (let e = 0; e < pairs.length; e++) {
      const [a, b] = pairs[e]!; let A: ArrayLike<number | undefined> = px[a]!, B: ArrayLike<number | undefined> = px[b]!, lit = net, first = a;
      if (F) {
        let q = F.edge ? F.edge(e, a, b) : 1; if (!q) continue; if (q < 0) { q = -q; first = b; [A, B] = [B, A]; }
        if (q < 1) { B = [ease(A[0]!, B[0]!, q), ease(A[1]!, B[1]!, q)]; dot(B[0]!, B[1]!, 5 * big, [1, 1, 1], .8); }
        lit *= q < 1 ? seen(first) : Math.min(seen(a), seen(b));
      }
      line(A, B, colour(first), lit * (.10 + .20 * ((px[a]![2] + px[b]![2]) / 4 / RADIUS + .5) + .45 * Math.max(flash[a]!, flash[b]!)));
    }
    for (let i = 0; i < NODES; i++) { const z = px[i]![2] / RADIUS * .5 + .5, f = flash[i]!; dot(px[i]![0], px[i]![1], size * (5.2 + 2.4 * z + 8 * f) * big * px[i]![3], colour(i).map(v => v + f * .5), seen(i) * (.34 + .58 * (F ? Math.max(0, z) : z) + .5 * f)); }
    for (let i = pulses.length; i--;) {
      const p = pulses[i]!; if (!quietly) p.t += dt * p.s * 1.6;
      if (p.t >= 1) { flash[p.b] = Math.max(flash[p.b]!, .45); if (--p.hops <= 0) { pulses.splice(i, 1); continue; } const n = G.adj[p.b]!.filter(k => k !== p.a), next = n.length ? n[pick(n.length)]! : p.a; p.a = p.b; p.b = next; p.t = 0; }
      const a = px[p.a]!, b = px[p.b]!; dot(ease(a[0], b[0], p.t), ease(a[1], b[1], p.t), 5.5 * big, [.45 + tint[0] * .5, .475 + tint[1] * .5, .5 + tint[2] * .5], F ? .9 * net * Math.min(seen(p.a), seen(p.b)) : .9);
    }
    for (let i = arcs.length; i--;) { const r = arcs[i]!; r.t += dt; if (r.t > r.l) { arcs.splice(i, 1); continue; } const a = px[r.a]!, b = px[r.b]!; let was: number[] = [a[0], a[1]]; for (let s = 1; s <= 10; s++) { const u = s / 10, j = (s < 10 ? 1 : 0) * 7 * big, now = [ease(a[0], b[0], u) + Math.sin(r.s + s * 12.9 + t * 60) * j, ease(a[1], b[1], u) + Math.cos(r.s * 1.7 + s * 7.3 + t * 53) * j]; line(was, now, tint.map(v => v * .5 + .5), .85 * (1 - r.t / r.l)); was = now; } }
    const deep = Math.max(0, Math.min(1, (235 - at.r) / 60)) * (F ? F.core : 1), spin = quietly ? 1 : look === 'speaking' ? 1 + .12 * Math.sin(8 * t) * (.4 + level) : 1 + .04 * Math.sin(1.3 * t);
    if (deep > 0) for (const [I, a, al] of [[outer, yaw * 1.7, .34], [inner, -yaw * 2.6, .5]] as const) { const c = Math.cos(a), s = Math.sin(a), v = I.v.map(p => project(p[0]! * spin, p[1]! * spin, p[2]! * spin, c, s, Math.cos(.4), Math.sin(.4))); for (const [p, r] of I.e) line(v[p]!, v[r]!, [.189 + tint[0] * .55, .2835 + tint[1] * .55, .45 + tint[2] * .55], al * deep); }
    dot(at.x, at.y, 46 * big * (.8 + .5 * e), tint, deep * (.30 + .35 * level + .10 * breath));
    const dark = F ? Math.max(1 - day, F.night) : 1 - day; if (dark > .3) for (const d of dust) { const p = project(d[0], d[1], d[2], Math.cos(yaw * .35), Math.sin(yaw * .35)); if (Math.hypot(p[0] - at.x, p[1] - at.y) > at.r * 1.03) dot(p[0], p[1], d[3] * 1.7 * big, [.75, .83, 1], d[4] * dark * (F ? F.dust : 1)); }
    /* v6.9 session 7 (B2). At work: lights run round her just outside her ring, quickening and easing as they go. Where she is a planet under the screen's edge they cross the rim he sees. With Reduce
       Motion there are none, only her ring at its brightest; Calm has one, slowly. */
    if (atWork > .01) { const under = at.r > 200, span = at.r > W * .9 ? 1.5 : 2.8, n = calm ? 1 : RUNNERS, reach = (under ? .010 : .05) * (calm ? .6 : 1);
      for (let s = 0; s < n; s++) for (let j = 0; j < TAIL; j++) { const turn = orbit * (1 + s * .11) + s * 6.283 / n - j * reach * 1.4, u = ((turn / 6.283) % 1 + 1) % 1, a = under ? -1.5708 + (u - .5) * span : turn, R = at.r * (1.03 + (under ? .004 : .018) * Math.sin(orbit * 1.7 + s * 2)), f = 1 - j / TAIL;
        dot(at.x + Math.cos(a) * R, at.y + Math.sin(a) * R, (4 + 8 * f) * Math.min(1.7, big), tint.map(v => v * (1 - f * .55) + f * .55), atWork * f ** 1.7 * (under ? 1 - Math.abs(u - .5) * 1.6 : 1)); } }
    F?.extra?.(dot, line, at, big);
    return { w: W, h: H, dpr, lines, ln, points, pn, lineWidth: Math.max(.7, .8 * Math.min(1.35, big)) * (F ? F.wide : 1), x: at.x, y: at.y, r: at.r, dark, t, breath, tint, beam: cur.beam, width: cur.width, osc: quietly ? 0 : cur.osc * (calm ? .35 : 1), energy: e, level, hot, rim: F ? F.rim : 1, body: F ? F.body : 1, eye: F ? F.eye : 0, hole: F && F.hole > .004 ? F : null };
  }
  function draw(dt: number) { if (!painter || painter.lost()) return; painter.draw(step(dt)); drawn++; }
  function frame(now: number) {
    if (!running) return; running = raf(frame); if (F) { last = now; return; } frames++;   // a film draws her itself
    // At rest, with nothing moving her, every second frame is enough; still, one a second (a new minute's tint, a lost canvas).
    if (reduced() ? frames % 60 !== 1 && !moving() : (look === 'rest' || look === 'needs' || look === 'alone') && !moving() && frames % 2) return;
    const dt = Math.min(.05, (now - last) / 1000 || .016); last = now; draw(dt);
  }
  const go = () => { const want = on && !hidden() && kind !== 'none'; if (want && !running) { last = globalThis.performance?.now?.() ?? 0; running = raf(frame); } else if (!want && running) { caf(running); running = 0; } };
  const lost = (e: Event) => { e.preventDefault(); }, back = () => { pickPainter(); draw(.016); };   // iOS takes the canvas's memory from an app in the background, and gives it back
  function resize() {
    const w = host.clientWidth || 1, h = host.clientHeight || 1, d = Math.min(globalThis.devicePixelRatio || 1, 2.5);
    if (w === W && h === H && d === dpr) return;
    W = w; H = h; dpr = d; canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr); sit(); draw(.016);
  }
  canvas.addEventListener('webglcontextlost', lost); canvas.addEventListener('webglcontextrestored', back); globalThis.document?.addEventListener?.('visibilitychange', go);
  return {
    /** how she is drawn: `webgl2`, `flat` (a 2D canvas) or `none` */ kind: () => kind, frames: () => drawn, running: () => running !== 0, place: () => ({ ...at, look, where }),
    start() { on = true; resize(); go(); }, stop() { on = false; go(); }, resize,
    sit(a: Altitude) { if (a !== where) { where = a; sit(); if (reduced()) draw(.016); } },
    look(l: BodyLook) { if (LOOKS[l] && l !== look) { look = l; if (reduced()) draw(.016); } },
    /** The microphone is open on this phone: the red mark at twelve o'clock. */ hot(v: boolean) { hotTo = v ? 1 : 0; if (reduced()) draw(.016); },
    level(v: number) { levelTo = v; }, day(v: boolean) { dayTo = v ? 1 : 0; if (reduced()) draw(.016); }, calm(v: boolean) { calm = v; },
    /** Something reached her: it runs through her network once. */ ripple() { if (reduced()) return; ripples.push({ d: hopDistances(G, pick(NODES)), t: 0 }); if (ripples.length > 4) ripples.shift(); },
    /* ── v6.9 s4 (Gate B1): First Light ── */
    /** A film has her: this is how she stands now, and `dt` seconds of it are drawn at once. Null: she is her own again, from exactly there. */
    film(f: FilmFrame | null, dt = 0) { F = f; if (f) { if (dt) draw(dt); } else last = globalThis.performance?.now?.() ?? 0; }, filming: () => F !== null,
    /** How she would look and where she would stand by herself now: what a film hands her back to. */ own: () => ({ look: LOOKS[look] as FilmLook, mix: ownMix(look), at: ALTITUDE[where](W, H), now: ALTITUDE.now(W, H) }),
    graph: G, size: () => ({ W, H }),
    /** One of her points is lit, in a colour if one is given. */ spark(i: number, v: number, rgb?: RGB) { flash[i] = Math.max(flash[i]!, v); if (rgb) { dye.set(rgb as unknown as number[], i * 4); dye[i * 4 + 3] = 1; } },
    /** Light runs through her web from one point. */ wave(i: number, rgb?: RGB) { ripples.push({ d: hopDistances(G, i), t: 0, ...(rgb ? { c: rgb } : {}) }); if (ripples.length > 7) ripples.shift(); },
    clear() { flash.fill(0); dye.fill(0); pulses.length = arcs.length = ripples.length = 0; },
    destroy() { on = false; go(); canvas.removeEventListener('webglcontextlost', lost); canvas.removeEventListener('webglcontextrestored', back); globalThis.document?.removeEventListener?.('visibilitychange', go); canvas.remove(); },
  };
}
export type TiaBody = ReturnType<typeof createTiaBody>;
