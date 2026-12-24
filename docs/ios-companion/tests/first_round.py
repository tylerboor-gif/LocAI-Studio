import asyncio
from playwright.async_api import async_playwright
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist','--allow-file-access-from-files'])
        errs=[]; pg = await b.new_page(viewport={'width':1240,'height':900})
        pg.on('console', lambda m: errs.append(m.text) if m.type=='error' else None); pg.on('pageerror', lambda e: errs.append(str(e)))
        await pg.goto('file:///home/claude/locai-studio/docs/ios-companion/prototype/index.html'); await pg.wait_for_timeout(700); await pg.evaluate('window.__slow=1;document.querySelectorAll("#moments details").forEach(d=>d.open=true)')
        T=lambda s: pg.inner_text(s)
        async def view(): return await pg.evaluate("document.querySelector('#phone').dataset.view")
        async def hold(sel,ms):
            bb=await pg.locator(sel).bounding_box(); await pg.mouse.move(bb['x']+bb['width']/2,bb['y']+bb['height']/2); await pg.mouse.down(); await pg.wait_for_timeout(ms); await pg.mouse.up()
        ok=[]
        # yes: short hold must NOT approve; long hold does; price change voids; second approves
        await pg.click('#moments [data-play=yes]'); await pg.wait_for_timeout(500); await hold('#hold',250); await pg.wait_for_timeout(900); ok.append(('short hold does nothing','$92.00' in await T('#sheet') and 'Checking' not in await T('#sheet')))
        await hold('#hold',2600); await pg.wait_for_selector('text=The price went up',timeout=15000); ok.append(('price change voids yes','$104.00' in await T('#sheet'))); await pg.wait_for_timeout(700); await hold('#hold',2600); await pg.wait_for_selector('text=Booked, boss',timeout=15000); await pg.click('.yes [data-go=now]'); await pg.wait_for_timeout(300); ok.append(('home says booked','booked' in (await T('#hello')))); 
        # pocket -> yes
        await pg.click('#moments [data-play=pocket]'); await pg.wait_for_selector('#ping',timeout=9000); await pg.wait_for_timeout(600); await pg.click('#ping'); await pg.wait_for_selector('#hold',timeout=9000); ok.append(('lock screen opens the terms',await view()=='yes'))
        # pair through to talk
        await pg.click('#moments [data-play=pair]')
        for i in range(3): await pg.wait_for_selector('#nx',timeout=9000); await pg.wait_for_timeout(350); await pg.click('#nx'); await pg.wait_for_timeout(1700 if i==1 else 300)
        await pg.wait_for_timeout(500); ok.append(('pairing ends in talking',await view()=='talk'))
        # talk, face id button, done
        await pg.wait_for_selector('#cap .act',timeout=40000); await pg.click('#cap .act'); await pg.wait_for_selector('text=five.',timeout=15000); ok.append(('talk completes',True)); await pg.wait_for_timeout(600)
        await pg.click('.talk [data-go=now][aria-label^=End]'); await pg.wait_for_timeout(300); ok.append(('end returns',await view()=='now'))
        # hold to talk
        await hold('#her',900); await pg.wait_for_timeout(200); ok.append(('hold to talk',await view()=='talk')); await pg.wait_for_selector('text=let go.',timeout=15000)
        # look
        await pg.click('#moments [data-play=look]'); await pg.wait_for_timeout(400); await pg.click('#shutter'); await pg.wait_for_selector('text=bottom left.',timeout=20000); ok.append(('look completes',True))
        # away to the end
        await pg.click('#moments [data-play=away]'); await pg.wait_for_selector('text=Milk’s on the list',timeout=30000); ok.append(('away and home again',True))
        await pg.click('#moments [data-play=alone]'); await pg.wait_for_selector('text=without a signal',timeout=20000); ok.append(('alone',True))
        await pg.click('#moments [data-play=both]'); await pg.wait_for_timeout(1500); await pg.click('#bring'); await pg.wait_for_selector('text=miss dinner.',timeout=20000); ok.append(('bring it here',await view()=='talk'))
        await pg.click('#moments [data-play=dream]'); await pg.wait_for_timeout(300); await pg.click('[data-undo=a]'); await pg.wait_for_timeout(200); ok.append(('undo','Undone' in await T('.memory')))
        await pg.click('#moments [data-play=brain]'); await pg.wait_for_timeout(300); await pg.click('[data-brain^="Apple + Paid"]'); await pg.wait_for_timeout(200); ok.append(('pick a brain','Holds the key' in await T('#lanes'))); await pg.click('.brain [data-go=now]'); await pg.wait_for_timeout(200); ok.append(('brain shows on home','Paid Cloud' in await T('.now .bar')))
        # type
        await pg.click('.now [data-go=thread]'); await pg.wait_for_timeout(300); await pg.fill('#saybox','hello <b>x</b>'); await pg.press('#saybox','Enter'); await pg.wait_for_selector('text=drawing of myself',timeout=15000); ok.append(('typing, escaped','<b>x</b>' in await T('#msgs')))
        # swipe
        await pg.click('.thread [data-go=now]'); await pg.wait_for_timeout(500); bb=await pg.locator('#hello').bounding_box(); await pg.mouse.move(bb['x']+50,bb['y']+10); await pg.mouse.down(); await pg.mouse.move(bb['x']+55,bb['y']+190,steps=5); await pg.mouse.up(); await pg.wait_for_timeout(400); ok.append(('swipe down opens Today',await view()=='today'))
        # cut a script off half way: nothing may write into the new screen
        await pg.click('#moments [data-play=talk]'); await pg.wait_for_timeout(2500); await pg.click('#moments [data-play=brain]'); await pg.wait_for_timeout(2500); ok.append(('cut-off scripts stay cut',await view()=='brain'))
        for w,h in [(320,568),(375,667),(402,874),(440,956)]:
            q=await b.new_page(viewport={'width':w,'height':h}); await q.goto('file:///home/claude/locai-studio/docs/ios-companion/prototype/index.html'); await q.wait_for_timeout(500)
            bad=await q.evaluate("""async()=>{window.__slow=1;const out=[],w=ms=>new Promise(r=>setTimeout(r,ms)),P=__proto;for(const v of ['now','talk','thread','yes','today','memory','brain','abil','pair','look','file','hub','desk']){({now:()=>P.rest(),talk:()=>P.play('talk'),thread:()=>P.play('type'),yes:()=>P.play('yes'),today:()=>P.go('today'),memory:()=>P.play('dream'),brain:()=>P.play('brain'),abil:()=>P.play('settings'),pair:()=>P.play('pair'),look:()=>P.play('look'),file:()=>P.go('file'),hub:()=>P.go('hub'),desk:()=>P.play('desk')})[v]();await w(260);const V=document.querySelector('.view.on');for(const e of V.querySelectorAll('button,p,h2,b,small,span,input')){const r=e.getBoundingClientRect();if(!r.width||e.closest('.rooms,.macscr,.thumb,.liveapp'))continue;if(r.left<-1||r.right>innerWidth+1)out.push(v+': '+(e.textContent||e.id).slice(0,24)+' '+Math.round(r.left)+'..'+Math.round(r.right));}const A=V.querySelector('.act,.hact,.filebar');if(A){const r=A.getBoundingClientRect();if(r.bottom>innerHeight+1)out.push(v+' button off the bottom '+Math.round(r.bottom));}}return out.slice(0,8)}""")
            ok.append((f'{w}x{h} fits',bad or True)); await q.close()
        for k,v in ok: print('PASS' if v is True else 'FAIL',k,'' if v is True else v,flush=True)
        print('errors',errs); await b.close()
asyncio.run(main())
