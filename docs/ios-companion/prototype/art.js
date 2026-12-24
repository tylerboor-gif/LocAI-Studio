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
/* Five more kinds of made-up picture for the Gallery: a boat, a canyon, a city, a forest and the deep. */
const FS2 = FS.slice(0, FS.indexOf('float ridge(')) + `uniform int k;
mat2 rot(float a){ float c=cos(a),q=sin(a); return mat2(c,-q,q,c); }
float tri(vec2 p,vec2 a,vec2 b,vec2 c){ vec2 e0=b-a,e1=c-b,e2=a-c,v0=p-a,v1=p-b,v2=p-c; vec2 q0=v0-e0*clamp(dot(v0,e0)/dot(e0,e0),0.,1.),q1=v1-e1*clamp(dot(v1,e1)/dot(e1,e1),0.,1.),q2=v2-e2*clamp(dot(v2,e2)/dot(e2,e2),0.,1.); float g=sign(e0.x*e2.y-e0.y*e2.x); vec2 d=min(min(vec2(dot(q0,q0),g*(v0.x*e0.y-v0.y*e0.x)),vec2(dot(q1,q1),g*(v1.x*e1.y-v1.y*e1.x))),vec2(dot(q2,q2),g*(v2.x*e2.y-v2.y*e2.x))); return -sqrt(d.x)*sign(d.y); }
vec3 boat(vec2 p,float A){
  float v=h1(1.); vec3 hi=mix(mix(vec3(.10,.16,.34),vec3(.30,.20,.42),step(.4,v)),vec3(.42,.66,.86),max(day,step(.8,v))), lo=mix(mix(vec3(.98,.55,.36),vec3(.98,.68,.62),step(.4,v)),vec3(.92,.90,.86),max(day*.7,step(.8,v)*.8)); float hz=-.06+.1*h1(3.);
  float y=p.y-hz; vec3 c=mix(lo,hi,smoothstep(0.,.55,y)); vec2 sun=vec2((h1(4.)-.5)*A*.7,hz+.05+.10*h1(5.)); float d=length(p-sun); c=mix(c,vec3(1.,.93,.78),smoothstep(.062,.056,d)); c+=lo*.35*exp(-d*5.); c=mix(c,mix(lo,vec3(1.),.35),smoothstep(.52,.9,fb(vec2(p.x*1.7+s,p.y*7.)))*.55*step(0.,y));
  if(y<0.){ float z=-y; float w=n2(vec2(p.x*(7./(z+.10)),z*70.+t*.7))*.6+n2(vec2(p.x*(16./(z+.12)),z*160.-t))*.4; c=mix(lo*.62,hi*.55,smoothstep(0.,.42,z)); c+=(w-.5)*.20*mix(lo,vec3(1.),.4); float gl=exp(-pow((p.x-sun.x)/(.03+z*.32),2.))*smoothstep(.50,.72,w); c+=vec3(1.,.86,.66)*gl*.85; }
  float sz=.62+.7*h1(6.); vec2 b=(p-vec2((h1(7.)-.5)*A*.55,hz-.055*sz+.003*sin(t*1.3)))*rot(.05*sin(t*.8)+.03)/sz; vec3 hull=v>.55?vec3(.74,.13,.12):vec3(.10,.12,.18), sail=mix(vec3(.97,.94,.90),lo,.22); float e=.003/sz;
  float h=max(max(abs(b.x+.006)-(.115+b.y*.55),b.y-.012),-b.y-.030); float s1=tri(b,vec2(.006,.045),vec2(.006,.345),vec2(-.112,.052)), s2=tri(b,vec2(.018,.045),vec2(.018,.315),vec2(.096,.052)), m=max(abs(b.x-.012)-.0028,abs(b.y-.18)-.175);
  vec2 rb=vec2(b.x+.012*sin(b.y*90.+t*3.),-b.y-.055); float rs=min(tri(rb,vec2(.006,.02),vec2(.006,.24),vec2(-.10,.03)),tri(rb,vec2(.018,.02),vec2(.018,.22),vec2(.086,.03))); if(b.y<-.03) c=mix(c,sail*.72,smoothstep(.004,-.004,rs)*.42);
  c=mix(c,vec3(.12,.09,.08),smoothstep(e,-e,m)); c=mix(c,sail*(.86+.5*(b.x+.10)),smoothstep(e,-e,s1)); c=mix(c,sail*.80,smoothstep(e,-e,s2)); c=mix(c,hull*(.8+.5*smoothstep(-.03,.012,b.y)),smoothstep(e,-e,h)); return c; }
float mesa(float x,float q){ float n=n1(x*1.5+q*7.)+.35*n1(x*5.+q*3.); return .55*floor(n*4.)/4.+.45*smoothstep(.0,1.,n)*.8+.02*n1(x*40.); }
vec3 canyon(vec2 p,float A){
  float v=h1(1.); vec3 hi=mix(mix(vec3(.28,.12,.30),vec3(.12,.20,.36),step(.5,v)),vec3(.44,.64,.80),day), lo=mix(mix(vec3(1.,.62,.36),vec3(.98,.72,.56),step(.5,v)),vec3(.98,.90,.78),day); vec3 c=mix(lo,hi,smoothstep(-.12,.52,p.y));
  vec2 s1=vec2((h1(2.)-.5)*A*.8,.20+.12*h1(3.)),s2=s1+vec2(.17,-.07); c=mix(c,vec3(1.,.95,.84),smoothstep(.074,.070,length(p-s1))); c=mix(c,vec3(1.,.84,.64),smoothstep(.034,.031,length(p-s2))); c+=lo*.28*exp(-length(p-s1)*4.5);
  for(int i=0;i<4;i++){ float f=float(i),hh=-.02-.13*f+.30*(mesa(p.x*(1.0+.18*f)+f*5.1,f)-.32)*(1.-.10*f); float m=smoothstep(.0025,-.0025,p.y-hh); float depth=(f+1.)/4.; float band=.5+.5*sin((p.y+.012*n1(p.x*9.+f))*150.+f); vec3 rock=mix(vec3(.74,.36,.24),vec3(.34,.13,.13),depth*.85); rock*=.80+.20*band; float lit=smoothstep(.10,0.,hh-p.y); rock=mix(rock,lo*.95,lit*.38); rock=mix(rock,mix(lo,hi,.25),(1.-depth)*.62); rock=mix(rock,rock*1.25+.06,day*.6); c=mix(c,rock,m); }
  vec2 b=p-vec2(-s1.x*.7,.14+.05*h1(8.)); float w=abs(abs(b.x)-.016)-.016; float wing=abs(b.y-.010*sin(abs(b.x)*110.)*.8)-.0022; c=mix(c,vec3(1.),smoothstep(.0015,-.0015,max(w,wing))*.9); return c; }
vec3 city(vec2 p,float A){
  float v=h1(1.); vec3 n1c=mix(vec3(.10,.86,.92),vec3(1.,.55,.20),step(.55,v)), n2c=mix(vec3(1.,.20,.56),vec3(.46,.36,1.),step(.6,h1(2.))); float hz=-.20; vec2 q=p; float wet=step(p.y,hz); if(wet>.5){ q.y=2.*hz-p.y; q.x+=.010*sin(p.y*130.+n1(p.x*22.)*6.)*(1.+(hz-p.y)*8.); q.y+=.03*n2(vec2(p.x*20.,p.y*60.)); }
  vec3 c=mix(mix(vec3(.05,.05,.13),n2c*.34,.55),vec3(.012,.014,.05),smoothstep(-.2,.6,q.y)); c+=n2c*.16*exp(-abs(q.y-hz)*5.);
  for(int i=0;i<3;i++){ float f=float(i),wd=.125-.022*f+.02*f*f,x=q.x+f*.37+h1(f+3.),ix=floor(x/wd),fx=fract(x/wd); float hh=hz+.14+(.52-.13*f)*h1(ix+f*31.)*(.62+.38*h1(ix*1.7)); float m=smoothstep(.0022,-.0022,q.y-hh)*step(.02,fx)*step(fx,.98); float dk=.030+.035*(2.-f); vec3 bc=vec3(.030,.034,.07)+n2c*dk*smoothstep(-.3,.5,hh-q.y); vec2 g=vec2(fx*wd*62.,q.y*64.),ig=floor(g),fg=fract(g); float on=step(.70-.10*f,h2(ig+ix*7.+f*13.))*step(.22,fg.x)*step(fg.x,.80)*step(.25,fg.y)*step(fg.y,.74); vec3 wc=mix(vec3(1.,.80,.48),mix(n1c,n2c,h1(ix)),step(.72,h2(ig*1.3+ix))); bc+=wc*on*(.42+.45*h2(ig+3.))*(.55+.22*f); float sg=step(.80,h1(ix+f*9.+5.))*smoothstep(.10,.06,abs(fx-.5))*step(abs(q.y-(hh-.13)),.075); bc+=mix(n1c,n2c,step(.5,h1(ix+2.)))*sg*(.8+.2*sin(t*7.+ix)); c=mix(c,bc,m); }
  if(wet>.5){ c*=.62; c+=n1c*.05*smoothstep(.55,.9,n2(vec2(p.x*5.,p.y*60.))); }
  float r=0.; vec2 rp=p*rot(.10); r+=smoothstep(.985,1.,h2(vec2(floor(rp.x*260.),floor(rp.y*7.+t*9.+h1(floor(rp.x*260.))*9.))))*.22; c+=r*vec3(.7,.8,1.); return c; }
float firs(vec2 p,float q,float sc){ float x=p.x*sc+q*3.7,i=floor(x),f=fract(x)-.5; f+=.22*(h1(i+q)-.5); float hh=.55+.65*h1(i*1.3+q*5.); float y=p.y*sc; float lev=fract(y*5.2/hh*.9+h1(i)); float wd=.40*(1.-y/hh)*(.60+.40*lev); return step(0.,hh-y)*smoothstep(.02,-.02,abs(f)-max(wd,.012)); }
vec3 forest(vec2 p,float A){
  float v=h1(1.); vec3 fog=mix(mix(vec3(.62,.72,.74),vec3(.80,.72,.66),step(.45,v)),vec3(.70,.78,.90),step(.75,v)), dark=mix(vec3(.030,.085,.075),vec3(.06,.07,.13),step(.75,v)); vec3 c=mix(fog,fog*.55,smoothstep(-.1,.6,p.y)); vec2 sn=vec2((h1(4.)-.5)*A*.6,.25); c+=vec3(1.,.90,.70)*.32*exp(-length(p-sn)*4.);
  for(int i=0;i<5;i++){ float f=float(i),dp=f/4.; float base=.10-.155*f+.05*sin(p.x*(2.+f)+f*2.+s); vec2 q=p-vec2(.013*f*sin(t*.10),base); float m=max(smoothstep(.004,-.004,q.y),firs(q,f+1.,9.5-1.7*f)); vec3 tc=mix(mix(fog,dark,.24),dark*.65,dp); tc=mix(tc,fog,.42*(1.-dp)*smoothstep(.1,-.05,q.y)); c=mix(c,tc,m); float mist=smoothstep(.38,.85,fb(vec2(p.x*2.2-t*.05*(f+1.),p.y*6.+f*3.)))*exp(-pow((p.y-base-.015)*9.,2.)); c=mix(c,fog,mist*.62*(1.-dp*.55)); }
  float sf=step(.75,v)*step(.991,h2(floor((p+vec2(.02*sin(t),t*.05))*150.))); c=mix(c,vec3(1.),sf*.8); return c; }
vec3 deep(vec2 p,float A){
  float v=h1(1.); vec3 g=mix(mix(vec3(.20,.80,1.),vec3(.95,.40,.86),step(.4,v)),vec3(.36,1.,.72),step(.78,v)); vec3 c=mix(vec3(.004,.020,.065),vec3(.02,.15,.28),smoothstep(-.6,.62,p.y)); for(int i=0;i<4;i++){ float f=float(i); float x=p.x+(p.y-.6)*(.22-.12*f)+.10*f-.15+.02*sin(t*.4+f); c+=vec3(.10,.30,.38)*exp(-pow(x*(9.+3.*f)+n1(f+s)*3.-1.5,2.))*smoothstep(-.45,.6,p.y)*.55; }
  for(int i=0;i<5;i++){ float f=float(i); float sz=(i==0?.155:.035+.055*h1(f+20.)); vec2 o=i==0?vec2((h1(9.)-.5)*A*.35,.07):vec2((h1(f+3.)-.5)*A*.95,(h1(f+8.)-.45)*.85); o.y+=.018*sin(t*.9+f*2.); vec2 q=(p-o)/sz; q*=rot(.35*(h1(f+30.)-.5)); vec3 col=mix(g,vec3(1.),.12*h1(f)); float pu=1.+.06*sin(t*2.+f); float bell=length(vec2(q.x/pu,q.y*1.15))-1.; float top=max(bell,-q.y-.12+.07*sin(q.x*13.)); float rim1=exp(-pow(bell*7.,2.))*step(-.16,q.y); c+=col*(smoothstep(.02,-.5,top)*.20+rim1*.62)*(i==0?1.:.72); c+=col*.10*exp(-max(length(q)-.8,0.)*2.2);
    float dn=-q.y-.05; if(dn>0.&&dn<3.4){ for(int j=0;j<6;j++){ float a=(float(j)-2.5)*.30; float tx=a*(1.-.10*dn)+.10*sin(dn*3.2+t*1.6+float(j)*1.7)*dn*.6; c+=col*exp(-pow((q.x-tx)*(22.-3.*dn),2.))*exp(-dn*.9)*.50; } } }
  float dt=step(.9965,h2(floor((p+vec2(.01*sin(t*.5),t*.012))*170.))); c+=g*dt*.5; return c; }
void main(){ vec2 uv=gl_FragCoord.xy/r,p=(gl_FragCoord.xy-.5*r)/min(r.x,r.y)*(r.y>r.x*1.4?.86:1.); float A=max(1.,r.x/r.y); vec3 c=k==1?boat(p,A):k==2?canyon(p,A):k==3?city(p,A):k==4?forest(p,A):deep(p,A); c*=1.-.30*dot(uv-.5,uv-.5)*1.7; c+=(h2(gl_FragCoord.xy+fract(t))-.5)*.020; o=vec4(pow(max(c,0.),vec3(.94)),1.); }`;
let gl, cv; const progs = [null, null];
function make(src) { const prog = gl.createProgram(); for (const [k, s] of [[gl.VERTEX_SHADER, VS], [gl.FRAGMENT_SHADER, src]]) { const h = gl.createShader(k); gl.shaderSource(h, s); gl.compileShader(h); if (!gl.getShaderParameter(h, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(h)); gl.attachShader(prog, h); } gl.bindAttribLocation(prog, 0, 'a'); gl.linkProgram(prog); const U = {}; for (const k of ['r', 't', 's', 'day', 'k']) U[k] = gl.getUniformLocation(prog, k); return { prog, U }; }
function init() { cv = document.createElement('canvas'); gl = cv.getContext('webgl2', { antialias: false, preserveDrawingBuffer: true }); if (!gl) return false; gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0); return true; }
/* paint(canvas, seed, time, daylight): fills a 2D canvas at the size it already has. The thousands of a seed say what kind of scene. */
window.paintScene = function (canvas, seed, t = 0, day = 0) { try { if (!cv && !init()) return; const k = Math.floor(seed / 1000), i = k ? 1 : 0, { prog, U } = progs[i] ??= make(i ? FS2 : FS), w = canvas.width, h = canvas.height; if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; } gl.useProgram(prog); gl.viewport(0, 0, w, h); gl.uniform2f(U.r, w, h); gl.uniform1f(U.t, t); gl.uniform1f(U.s, seed % 1000); gl.uniform1f(U.day, day); if (i) gl.uniform1i(U.k, k); gl.drawArrays(gl.TRIANGLES, 0, 3); canvas.getContext('2d').drawImage(cv, 0, 0); } catch (e) { console.error(e); } };
})();
