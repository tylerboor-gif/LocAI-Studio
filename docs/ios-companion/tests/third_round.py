"""Every screen and every open panel, at four phone sizes: no words or icons may collide, be cut off or leave the screen.
Then calm mode, quick seats and pinning. Needs Playwright and Chrome."""
import os,sys
from playwright.sync_api import sync_playwright
base='file://'+os.path.abspath(os.path.join(os.path.dirname(__file__),'../prototype/index.html'))
res=[]
def ck(n,ok,info=''): res.append(ok); print(('PASS ' if ok else 'FAIL ')+n,'' if ok else info,flush=True)
LOOK='''window.look=(tag,root)=>{const out=[],vis=e=>{const c=getComputedStyle(e);if(c.visibility==='hidden'||c.display==='none')return false;for(let n=e;n&&n!==document.body;n=n.parentElement)if(+getComputedStyle(n).opacity<.05)return false;return true};
 for(const h of root.querySelectorAll('button,.row,.note,.filebar,.mid,header,.ln')){if(!vis(h)||h.closest('.thumb,.macscr'))continue;const hb=h.getBoundingClientRect();if(!hb.width)continue;const it=[];const tw=document.createTreeWalker(h,NodeFilter.SHOW_TEXT);
  for(let n;n=tw.nextNode();){if(!n.data.trim()||n.parentElement.closest('.thumb')||!vis(n.parentElement))continue;const r=document.createRange();r.selectNodeContents(n);const cb=n.parentElement.getBoundingClientRect(),cut=getComputedStyle(n.parentElement).overflowX==='hidden';for(const q of r.getClientRects())it.push([n.data.trim().slice(0,18),cut?{left:Math.max(q.left,cb.left),right:Math.min(q.right,cb.right),top:q.top,bottom:q.bottom}:q,n.parentElement]);}
  for(const g of h.querySelectorAll('svg'))if(vis(g)&&!g.closest('.thumb'))it.push(['icon',g.getBoundingClientRect(),g]);
  for(let i=0;i<it.length;i++){const [a,p,pe]=it[i];const clip=pe.closest('.mods,.scroll,.rooms,.paper,.chat,.msgs');const ell=getComputedStyle(pe.closest('b,span,small')||pe).textOverflow==='ellipsis';
   if(!clip&&!ell&&(p.left<hb.left-2||p.right>hb.right+2||p.top<hb.top-3||p.bottom>hb.bottom+3))out.push(tag+': "'+a+'" spills out of "'+h.textContent.trim().slice(0,16)+'"');
   for(let j=i+1;j<it.length;j++){const q=it[j][1];const w=Math.min(p.right,q.right)-Math.max(p.left,q.left),v=Math.min(p.bottom,q.bottom)-Math.max(p.top,q.top);if(w>2&&v>5&&!(a===it[j][0]&&a!=='icon'))out.push(tag+': "'+a+'" on top of "'+it[j][0]+'"');}}}
 return out}'''
SWEEP='''async()=>{const bad=[];let n=0;const P=__proto,st=P.studio,g=st.goo,w=ms=>new Promise(r=>setTimeout(r,ms));const see=(t,r)=>{n++;bad.push(...look(t,r))};const skin=document.querySelector('#skin');g.stop();P.tia.stop();window.__nopaint=1;window.paintScene=()=>{};
 for(const v of ['now','talk','thread','yes','today','memory','brain','pair','look','file','hub','desk']){({now:()=>P.rest(),yes:()=>P.play('yes'),thread:()=>P.play('type'),talk:()=>P.play('talk'),memory:()=>P.play('dream'),pair:()=>P.play('pair'),look:()=>P.play('look'),desk:()=>P.play('desk')}[v]||(()=>P.go(v)))();await w(240);see(v,document.querySelector('.view.on'));}
 for(const r of [0,1,2,3,4]){P.play('settings');await w(40);document.querySelector('[data-room="'+r+'"]').click();await w(260);if(r===1){document.querySelector('[data-src]').click();await w(60)}see('abilities '+r,document.querySelector('.view.on'));}
 for(const f of document.querySelectorAll('.view.on'))0;P.go('hub');await w(200);for(const f of ['checks','who']){document.querySelector('[data-fact='+f+']').click();await w(40);see('hub '+f,document.querySelector('.view.on'));}
 for(const world of ['generate','interact']){for(const q of [true,false]){st.reset(world);st.quick(q);P.go('world',world);g.settle(60);see(world+' choose'+(q?' with quick seats':''),skin);}
  for(const prov of st.ORDER[world]){st.reset(world);P.go('world',world);g.settle(6);st.seat(prov);g.settle(50);see(world+' '+prov,skin);see('bar '+prov,document.querySelector('.view.on'));
   const open=async(k,t)=>{st.click(k);if(!st.S.open)return;g.settle(50);see(world+' '+prov+' '+t,skin);st.S.open=null;st.layout();g.settle(20)};
   await open('plus','plus');await open('seat','models');const ms=(()=>{st.click('seat');const r=[...document.querySelectorAll('.panel [data-st^="model:"]')].map(b=>b.dataset.st.slice(6));st.S.open=null;st.layout();g.settle(20);return [...new Set(r)]})();
   for(const m of ms){st.take(m);g.settle(40);see(world+' '+m,skin);for(const id of g.ids().filter(i=>i.startsWith('l:')))await open('ctl:'+id.slice(2),m+' '+id.slice(2));}}}
 return {bad:[...new Set(bad)].slice(0,16),n}}'''
with sync_playwright() as p:
    go=lambda: p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist','--autoplay-policy=no-user-gesture-required']); b=go(); errs=[]
    def page(w,h):
        c=b.new_context(viewport={'width':w,'height':h},device_scale_factor=1); g=c.new_page(); g.on('pageerror',lambda e:errs.append(str(e)[:300])); g.goto(base); g.wait_for_timeout(500); g.evaluate("window.__slow=1;window.w=ms=>new Promise(r=>setTimeout(r,ms));window.P=__proto;window.s=()=>P.studio;"); g.evaluate('()=>{'+LOOK+'}'); return g
    if len(sys.argv)<2 or sys.argv[1]!='quick':
        for (w,h) in ([(440,956)] if 'one' in sys.argv else [(440,956),(402,874),(375,667),(320,568)]):
            g=page(w,h); r=g.evaluate(SWEEP); ck(f'nothing collides or gets cut off at {w}x{h} ({r["n"]} screens and panels)',not r['bad'],'\n   '+'\n   '.join(r['bad'])); b.close(); b=go()
    g=page(440,956)
    r=g.evaluate('''async()=>{P.play('make');await w(900);s().click('q:0');await w(900);return [s().S.prov,s().val('count'),s().val('ratio'),s().goo.ids().filter(i=>/^c/.test(i)).length,s().cost()]}'''); ck('one tap on a quick seat brings back the model and its settings',r==['xai',4,'9:16',4,'$0.24'],r)
    r=g.evaluate('''async()=>{s().click('swap');await w(500);s().seat('zai');await w(500);s().set('quality','standard');s().click('seat');await w(500);s().click('pin');const p=document.querySelector('[data-st=pin]').textContent;s().S.text='x';s().S.open=null;s().click('send');await w(500);s().click('stop');await w(300);s().click('swap');await w(900);const a=[...document.querySelectorAll('.qs')].map(e=>e.textContent);return [p,...a]}'''); ck('pinning and last time are remembered',r==['Pinned','Last timeGLM-Imagestandard','Before thatImagine Image 2.09:16, 4 images'],r)
    r=g.evaluate('''async()=>{const c=document.querySelector('#calmbox');c.click();const a=[P.APP.isCalm,document.querySelector('#soundbox').checked,bloop.isOn()];s().reset('generate');P.play('make');await w(400);s().seat('gemini');const g=s().goo;g.stop();let over=0;for(let i=0;i<90;i++){g.draw(.016);for(const id of g.ids()){const x=g.get(id);if(x.w>x.T.w*1.012)over++;}}g.start();c.click();return [...a,over,P.APP.isCalm,document.querySelector('#soundbox').checked]}'''); ck('calm takes out the bounce and the sound, and gives them back',r==[True,False,False,0,False,True],r)
    r=g.evaluate('''async()=>{s().reset('generate');P.play('make');await w(400);s().seat('gemini');const g=s().goo;g.stop();let over=0;for(let i=0;i<90;i++){g.draw(.016);for(const id of g.ids()){const x=g.get(id);if(x.w>x.T.w*1.012)over++;}}g.start();return over}'''); ck('lively still bounces',r>0,r)
    r=g.evaluate('''async()=>{P.play('settings');await w(200);document.querySelector('[data-room="4"]').click();await w(100);document.querySelector('[data-calm]').click();await w(60);const a=[P.APP.isCalm,document.querySelector('#calmbox').checked,document.querySelector('[data-calm] .sw').classList.contains('on')];document.querySelector('[data-calm]').click();return [...a,P.APP.isCalm]}'''); ck('the same switch lives in her settings',r==[True,True,True,False],r)
    r=g.evaluate('''async()=>{s().reset('generate');P.play('make');await w(400);s().seat('gemini');await w(300);s().S.text='2016 Nissan Maxima Platinum';s().click('send');for(let i=0;i<70&&s().S.busy!==null;i++)await w(300);const t=document.querySelector('.cell .smp');return [t.textContent,t.hidden]}'''); ck('your own words get an honest sample label',r==['Sample picture',False],r)
    r=g.evaluate("document.querySelectorAll('#moments button').length"); ck('twenty moments',r==20,r)
    ck('no page errors',not errs,errs[:4]); b.close()
print(sum(res),'of',len(res))
