/* The sample pictures. One small shader paints an original scene (a lighthouse on a cold moon) from a seed, so four
 * pictures are really four pictures, any shape works, and "Make it move" moves the same scene. No provider is called. */
(function () {
'use strict';
const VS = `#version 300 es
in vec2 a; void main(){ gl_Position=vec4(a,0.,1.); }`;
const FS = `#version 300 es
precision highp float; out vec4 o; uniform vec2 r; uniform float t,s,day;
float h1(float n){ return fract(sin(n*127.1+s*3.7)*43758.5453); }
float h2(vec2 p){ return fract(sin(dot(p,vec2(127.1,311.7))+s*1.3)*43758.5453); }
float n1(float x){ float i=floor(x),f=fract(x); f=f*f*(3.-2.*f); return mix(h1(i),h1(i+1.),f); }
float n2(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h2(i),h2(i+vec2(1,0)),f.x),mix(h2(i+vec2(0,1)),h2(i+vec2(1,1)),f.x),f.y); }
float fb(vec2 p){ float a=0.,w=.5; for(int i=0;i<4;i++){ a+=w*n2(p); p*=2.03; w*=.5; } return a; }
float ridge(float x,float k){ return .5*n1(x*1.7+k*9.)+.28*n1(x*4.1+k*3.)+.12*n1(x*11.+k)+.05*n1(x*27.+k); }
void main(){
  vec2 uv=gl_FragCoord.xy/r, p=(gl_FragCoord.xy-.5*r)/min(r.x,r.y); float A=r.x/r.y;
  int v=int(mod(s,4.)); vec3 top,mid,glow,gnd; 
  if(v==0){top=vec3(.018,.030,.085);mid=vec3(.10,.17,.36);glow=vec3(1.,.62,.36);gnd=vec3(.05,.07,.15);}
  else if(v==1){top=vec3(.05,.02,.10);mid=vec3(.34,.13,.34);glow=vec3(1.,.48,.42);gnd=vec3(.09,.04,.13);}
  else if(v==2){top=vec3(.010,.045,.075);mid=vec3(.06,.27,.33);glow=vec3(.80,1.,.86);gnd=vec3(.02,.08,.10);}
  else {top=vec3(.03,.03,.05);mid=vec3(.24,.22,.28);glow=vec3(1.,.86,.66);gnd=vec3(.06,.06,.08);}
  top=mix(top,vec3(.36,.52,.74),day); mid=mix(mid,vec3(.98,.76,.62),day); glow=mix(glow,vec3(1.,.93,.78),day); gnd=mix(gnd,vec3(.30,.27,.38),day);
  float hz=-.13+.05*h1(2.); float y=p.y-hz; vec3 c=mix(mid,top,smoothstep(-.02,.62,y)); 
  c+=glow*.34*exp(-max(y,0.)*7.)*(1.-.35*abs(p.x)); 
  float st=h2(floor(gl_FragCoord.xy/r.y*230.)); c+=step(.9965,st)*(.5+.5*sin(t*2.+st*900.))*smoothstep(.02,.35,y)*(1.-day)*.8;
  // the big world in the sky, half lit, with a thin ring
  vec2 w=vec2((h1(5.)<.5?-1.:1.)*(.17+.10*h1(6.))*min(A,1.3), hz+.40+.08*h1(7.)); float R=.20+.07*h1(8.); vec2 q=p-w; float d=length(q);
  float sh=smoothstep(-.9,.75,dot(normalize(vec3(q,sqrt(max(R*R-d*d,0.)))),normalize(vec3(.55*(h1(9.)<.5?-1.:1.),-.35,.55)))); vec3 pc=mix(mid*1.4,glow,.45)*(.72+.35*fb(q*vec2(5.,17.)+3.)); 
  float pm=smoothstep(.004,-.004,d-R); vec2 rq=mat2(cos(.35),-sin(.35),sin(.35),cos(.35))*q; float rd=length(rq*vec2(1.,3.9)); float ring=smoothstep(.030,.0,abs(rd-R*1.72)-.020)*(.55+.45*sin(rd*170.)); float front=step(rq.y,0.);
  c=mix(c,mix(mid,glow,.6),ring*.55*(1.-pm)); c=mix(c,pc*sh+top*.35,pm*.96); c=mix(c,mix(mid,glow,.75),ring*pm*front*.75); c+=glow*.10*exp(-max(d-R,0.)*9.)*(1.-pm);
  // clouds of cold air drifting along the horizon
  float fog=fb(vec2(p.x*2.2-t*.05,p.y*7.+2.)); c=mix(c,mix(mid,glow,.32),smoothstep(.45,.9,fog)*exp(-pow((y-.04)*8.,2.))*.6);
  // the lamp
  vec2 L=vec2((w.x>0.?-1.:1.)*(.20+.07*h1(11.))*min(A,1.25), hz-.075+.02); float base=L.y; float ly=base+.292; vec2 lp=p-vec2(L.x,ly); float an=atan(lp.y,lp.x), ld=length(lp);
  float sw=t*.55+h1(12.)*6.28; float cs=cos(sw); float bm=0.; for(int k=0;k<2;k++){ float dir=k==0?1.:-1.; float bx=cs*dir; float wd=.035+.10*ld; float along=lp.x*sign(bx); bm+=smoothstep(wd,0.,abs(lp.y-along*.05))*step(0.,along)*smoothstep(.10,.9,abs(bx))*exp(-ld*1.9); }
  // far and near ridges
  float r1=hz-.06+.17*ridge(p.x*1.1,1.), r2=hz-.15+.16*ridge(p.x*1.4+4.,2.);
  vec3 g1=mix(gnd,mid,.55), g2=mix(gnd,mid,.18); c=mix(c,g1+glow*.05,smoothstep(.003,-.003,p.y-r1)); c=mix(c,mix(mid,glow,.25),smoothstep(.40,.75,fb(vec2(p.x*3.+t*.07,p.y*9.)))*exp(-pow((p.y-hz+.02)*13.,2.))*.55);
  c=mix(c,g2,smoothstep(.003,-.003,p.y-r2)); 
  c+=glow*bm*.75*(1.-.5*day);
  // near rock and the tower
  float k1=base-.012+.05*exp(-pow((p.x-L.x)*4.2,2.))-.16*pow(abs(p.x-L.x),1.3)-.018*ridge(p.x*5.,3.)+.012*n1(p.x*46.); vec2 tw=p-vec2(L.x,base); float hw=mix(.034,.021,clamp(tw.y/.27,0.,1.)); float tower=smoothstep(.002,-.002,max(abs(tw.x)-hw,max(-tw.y-.05,tw.y-.262)));
  float side=smoothstep(-hw,hw,tw.x*sign(w.x)); vec3 tc=mix(vec3(.10,.10,.16),mix(vec3(.80,.80,.88),glow,.30),.16+.74*side); float band=step(.5,fract(tw.y*10.5+.2)); tc=mix(tc,mix(vec3(.12,.03,.05),vec3(.72,.20,.18),.15+.8*side),band*.88); tc=mix(tc,tc*vec3(1.05),day); c=mix(c,tc,tower);
  float gal=smoothstep(.002,-.002,max(abs(tw.x)-.032,abs(tw.y-.264)-.005)); c=mix(c,gnd*.6,gal); float room=smoothstep(.002,-.002,max(abs(tw.x)-.018,abs(tw.y-.291)-.024)); c=mix(c,mix(glow,vec3(1.),.6)*1.1,room); float cap=smoothstep(.002,-.002,max(abs(tw.x)-(.030-(tw.y-.315)*.85),max(.315-tw.y,tw.y-.346))); c=mix(c,gnd*.55,cap);
  c+=glow*(.018/(ld+.022))*(.75+.25*abs(cs))*(1.-.45*day);
  vec3 g3=gnd*.42+glow*.10*smoothstep(.12,0.,abs(p.x-L.x))*smoothstep(-.10,0.,p.y-k1); c=mix(c,g3+.012*n2(p*90.),smoothstep(.003,-.003,p.y-k1));
  float win=smoothstep(.004,.001,length((tw-vec2(0.,.12))*vec2(1.,.6))-.0035); c=mix(c,glow,win*(1.-day));
  c*=1.-.32*dot(uv-.5,uv-.5)*1.7; c+=(h2(gl_FragCoord.xy+fract(t))-.5)*.022; c=pow(c,vec3(.93)); o=vec4(c,1.);
}`;
let gl, prog, U, cv;
function init() { cv = document.createElement('canvas'); gl = cv.getContext('webgl2', { antialias: false, preserveDrawingBuffer: true }); if (!gl) return false; prog = gl.createProgram(); for (const [k, s] of [[gl.VERTEX_SHADER, VS], [gl.FRAGMENT_SHADER, FS]]) { const h = gl.createShader(k); gl.shaderSource(h, s); gl.compileShader(h); if (!gl.getShaderParameter(h, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(h)); gl.attachShader(prog, h); } gl.linkProgram(prog); gl.useProgram(prog); U = {}; for (const k of ['r', 't', 's', 'day']) U[k] = gl.getUniformLocation(prog, k); gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW); const L = gl.getAttribLocation(prog, 'a'); gl.enableVertexAttribArray(L); gl.vertexAttribPointer(L, 2, gl.FLOAT, false, 0, 0); return true; }
/* paint(canvas, seed, time, daylight): fills a 2D canvas at the size it already has */
window.paintScene = function (canvas, seed, t = 0, day = 0) { try { if (!cv && !init()) return; const w = canvas.width, h = canvas.height; if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; } gl.viewport(0, 0, w, h); gl.uniform2f(U.r, w, h); gl.uniform1f(U.t, t); gl.uniform1f(U.s, seed); gl.uniform1f(U.day, day); gl.drawArrays(gl.TRIANGLES, 0, 3); canvas.getContext('2d').drawImage(cv, 0, 0); } catch (e) { console.error(e); } };
})();
