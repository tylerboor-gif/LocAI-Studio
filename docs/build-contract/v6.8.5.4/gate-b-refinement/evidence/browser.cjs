const { chromium } = require('/workspace/.locai-review-tools/node_modules/playwright');
const fs = require('node:fs'), assert=require('node:assert/strict');
const out = process.argv[2]; fs.mkdirSync(out, { recursive: true });
(async()=> {
 const browser = await chromium.launch({ executablePath: '/usr/bin/chromium', args: ['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader'] });
 const records=[];
 try { for (const scheme of ['light','dark']) {
  const p = await browser.newPage({viewport:{width:3440,height:1440}, colorScheme:scheme, reducedMotion:'reduce',timezoneId:'America/New_York'});
  const errors=[]; p.on('pageerror',e=>errors.push(e.message));
  await p.route('**/*', r=> {
   const u=new URL(r.request().url());
   if (u.pathname.startsWith('/launcher/')) return r.fulfill({status:200, contentType:'application/json',body:JSON.stringify(u.pathname==='/launcher/tai/local/status'?{state:'stopped',configured:{pythonExists:true,modelExists:true}}:{ok:true})});
   if(!['127.0.0.1','localhost'].includes(u.hostname))return r.abort();
   return r.continue();
  });
  await p.goto('http://127.0.0.1:5179/',{waitUntil:'networkidle'});
  await p.locator('button[role=tab][title="Multi-model jobs"]').click();
  await p.evaluate(()=>[...document.querySelectorAll('button.nav-item')].find(e=>/Test Lab/.test(e.textContent))?.click());
  await p.waitForSelector('#tl-command');
  await p.getByRole('radio',{name:'Low',exact:true}).click();
  for(let attempt=0;attempt<3;attempt++) {
    await p.waitForFunction(()=>document.documentElement.dataset.taiHorizon==='on' || [...document.querySelectorAll('button')].some(e=>e.textContent==='Retry visualization'),{timeout:12000});
    if(await p.evaluate(()=>document.documentElement.dataset.taiHorizon==='on'))break;
    await p.getByRole('button',{name:'Retry visualization',exact:true}).click();
  }
  await p.waitForFunction(()=>document.documentElement.dataset.taiHorizon==='on',null,{timeout:12000}).catch(async e=>{console.log(await p.locator('.tai-fallback').allTextContents());throw e;});
  await p.clock.setFixedTime(new Date('2026-10-25T08:00:00-04:00'));
  await p.evaluate(()=>document.dispatchEvent(new Event('visibilitychange')));
  for (const width of [3440,1440,1100,800]) {
   await p.setViewportSize({width,height:width===3440?1440:1000});
   for(const view of ['tai-companion','tai-tuning']){
    await p.locator(`[data-tl-experiment="${view}"]`).click(); await p.waitForTimeout(1200);
    const read=()=>p.evaluate(async()=> {
     const box=s=>{const e=document.querySelector(s);if(!e)return null;const b=e.getBoundingClientRect();return {x:b.x,y:b.y,width:b.width,height:b.height,bottom:b.bottom,right:b.right};};
     const bus=await import('/src/components/tai/horizon/horizonBus.ts'); return {anchor:box('[data-tai-stage-anchor]'),liveAnchor:bus.horizon.anchor(),horizonX:getComputedStyle(document.documentElement).getPropertyValue('--tai-hx'),horizonY:getComputedStyle(document.documentElement).getPropertyValue('--tai-hy'),host:box('.tai-stage-frame .tai-host'),header:box('.studio-pagehead-row'), nav:box('[data-page-header-nav="test-lab"]'),greeting:box('[data-test-lab-greeting]'),stage:box('.taui-stage'),frame:box('.tai-stage-frame'),composer:box('.tai-void'),canvases:document.querySelectorAll('canvas').length,overflow:document.documentElement.scrollWidth>innerWidth};
    });
    const metrics=await read();
    if(view==='tai-companion') {
      const baseline=await p.addStyleTag({content:`
        .tai-panel[data-taui] .tai-stage-frame {translate:none!important}
        .test-lab-greeting {flex-direction:row!important;flex-wrap:wrap;gap:6px 16px!important;line-height:inherit!important;margin-top:0!important}
        .studio-pagehead-row:has(.test-lab-greeting) {row-gap:18px!important}
        .studio-banner:has(> .test-lab-greeting) > .page-header-nav {margin-top:0!important}
      `});
      await p.evaluate(async()=>{const m=await import('/src/components/tai/horizon/horizonBus.ts');m.horizon.invalidate();});await p.waitForTimeout(200);const before=await read();
      if(width===3440)await p.screenshot({path:`${out}/${scheme}-${width}-before-stage.png`});
      await baseline.evaluate(el=>el.remove());await p.evaluate(async()=>{const m=await import('/src/components/tai/horizon/horizonBus.ts');m.horizon.invalidate();});await p.waitForTimeout(300);
      const after=await read();
      assert.ok(Math.abs(after.greeting.x+after.greeting.width/2-after.liveAnchor.x)<1,'greeting aligns with real horizon anchor');
      assert.ok(Math.abs(parseFloat(after.horizonX)-after.liveAnchor.x)<1,'painted ring follows center');
      assert.ok(Math.abs(parseFloat(after.horizonY)-after.liveAnchor.y)<1,'painted ring follows raised stage');
      assert.ok(Math.abs(after.composer.y-before.composer.y)<1,'composer stays at same position');
      assert.equal(after.frame.width,before.frame.width);assert.equal(after.frame.height,before.frame.height);
      assert.equal(after.overflow,false);assert.deepEqual(errors,[]);
      records.push({scheme,width,view,before,metrics:after,errors:[...errors]});
    } else records.push({scheme,width,view,metrics,errors:[...errors]});
    fs.writeFileSync(`${out}/metrics.json`,JSON.stringify(records,null,2));
    await p.screenshot({path:`${out}/${scheme}-${width}-${view}.png`});
   }
  }
  await p.setViewportSize({width:3440,height:1440});
  await p.locator('[data-tl-experiment="tai-companion"]').click();
  await p.locator('[data-tai-action="minimize"]').first().click();
  await p.waitForTimeout(1200);
  await p.mouse.move(1,1);
  await p.screenshot({path:`${out}/${scheme}-mini.png`});
  console.log(scheme,'done');
  await p.close();
 }
 fs.writeFileSync(`${out}/metrics.json`,JSON.stringify(records,null,2));
 } finally { await browser.close(); }
})().catch(e=>{console.error(e);process.exit(1)});
