const { chromium } = require('/workspace/.locai-review-tools/node_modules/playwright');
const fs = require('node:fs');
const out = process.argv[2]; fs.mkdirSync(out, { recursive: true });
(async()=> {
 const browser = await chromium.launch({ executablePath: '/usr/bin/chromium', args: ['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader'] });
 const records=[];
 for (const scheme of ['light','dark']) {
  const p = await browser.newPage({viewport:{width:3440,height:1440}, colorScheme:scheme, reducedMotion:'reduce'});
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
  await p.waitForSelector('#tl-command'); await p.waitForTimeout(1500);
  for (const width of [3440,1440,1100]) {
   await p.setViewportSize({width,height:width===3440?1440:1000});
   for(const view of ['tai-companion','tai-tuning']){
    await p.locator(`[data-tl-experiment="${view}"]`).click(); await p.waitForTimeout(350);
    const metrics=await p.evaluate(()=> {
     const box=s=>{const e=document.querySelector(s);if(!e)return null;const b=e.getBoundingClientRect();return {x:b.x,y:b.y,width:b.width,height:b.height,bottom:b.bottom,right:b.right};};
     return {header:box('.studio-pagehead-row'), nav:box('[data-page-header-nav="test-lab"]'),greeting:box('[data-test-lab-greeting]'),stage:box('.taui-stage'),frame:box('.tai-stage-frame'),composer:box('.tai-void'),canvases:document.querySelectorAll('canvas').length,overflow:document.documentElement.scrollWidth>innerWidth};
    });
    await p.screenshot({path:`${out}/${scheme}-${width}-${view}.png`});
    records.push({scheme,width,view,metrics,errors:[...errors]});
   }
  }
  await p.close();
 }
 fs.writeFileSync(`${out}/metrics.json`,JSON.stringify(records,null,2));
 await browser.close();
})().catch(e=>{console.error(e);process.exit(1)});
