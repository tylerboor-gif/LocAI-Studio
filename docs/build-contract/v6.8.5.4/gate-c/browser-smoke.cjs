const {chromium}=require('/workspace/.locai-review-tools/node_modules/playwright');
const fs=require('node:fs'), assert=require('node:assert/strict');
const OUT=process.argv[2] || '/workspace/artifacts/LocAI-v6854/gate-c-browser'; fs.mkdirSync(OUT,{recursive:true});
(async()=>{
 const browser=await chromium.launch({executablePath:'/usr/bin/chromium',args:['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
 const receipts=[];
 try {
 for(const scheme of ['light','dark']) {
  const p=await browser.newPage({viewport:{width:3440,height:1440},colorScheme:scheme,reducedMotion:'reduce',timezoneId:'America/New_York'});
  const errors=[],writes=[]; p.on('pageerror',e=>errors.push(e.message));
  await p.route('**/*',r=>{const u=new URL(r.request().url());if(u.pathname.startsWith('/launcher/')){if(r.request().method()==='POST')writes.push(u.pathname);return r.fulfill({status:200,contentType:'application/json',body:JSON.stringify(u.pathname==='/launcher/tai/local/status'?{state:'stopped',configured:{pythonExists:true,modelExists:true}}:{ok:true})});} if(!['localhost','127.0.0.1'].includes(u.hostname))return r.abort();return r.continue();});
  await p.goto('http://127.0.0.1:5179/',{waitUntil:'networkidle'});
  await p.locator('button[role=tab][title="Multi-model jobs"]').click();
  await p.evaluate(()=>[...document.querySelectorAll('button.nav-item')].find(e=>/Test Lab/.test(e.textContent))?.click());
  await p.waitForSelector('#tl-command'); await p.waitForTimeout(1200);
  const headers=[];
  for(const width of [3440,1440,1100,800]) {
   await p.setViewportSize({width,height:width===3440?1440:1000});await p.waitForTimeout(150);
   const geo=await p.evaluate(()=>{const r=document.querySelector('.studio-pagehead-row').getBoundingClientRect(),g=document.querySelector('[data-test-lab-greeting]').getBoundingClientRect(),nav=document.querySelector('[data-page-header-nav=test-lab]').getBoundingClientRect();return {row:{left:r.left,width:r.width},greeting:{left:g.left,width:g.width,top:g.top},nav:{right:nav.right,bottom:nav.bottom},centreError:Math.abs(g.left+g.width/2-(r.left+r.width/2)),overflow:document.documentElement.scrollWidth>innerWidth,wrap:document.querySelector('.studio-pagehead-row').dataset.testLabHeaderWrap};});
   assert.ok(geo.centreError<1,`whole-row centre ${width}: ${geo.centreError}`); assert.equal(geo.overflow,false);
   headers.push({width,...geo});
   if(width!==800)await p.screenshot({path:`${OUT}/${scheme}-${width}-header.png`,clip:{x:Math.max(0,geo.row.left-10),y:72,width:Math.min(width-geo.row.left+10,geo.row.width+20),height:180}});
  }
  await p.setViewportSize({width:3440,height:1440});
  // Enable the existing deterministic fixture through the real Diagnostics opt-in. No native microphone/provider.
  await p.locator('[data-tl-experiment=tai-tuning]').click();await p.locator('[data-ttune-area=diagnostics]').click();
  assert.equal(await p.locator('[data-tai-rehearsal] button').count(),6);
  await p.getByRole('switch',{name:/^Deterministic fixture sessions:/}).click();
  await p.locator('[data-tl-experiment=tai-companion]').click();
  await p.locator('[data-tai-mode-option=fixture]').click(); await p.locator('[data-composer-action=start]').click();
  const input=p.locator('.tai-void-full #tl-command'); const full=p.locator('.tai-void-full');
  await p.locator('.tai-void-full [data-composer-session=stop]').waitFor();
  assert.equal(await p.locator('[data-composer-destinations]').count(),0);
  const capture=async(name,root)=>{const box=await root.boundingBox();assert.ok(box);await p.screenshot({path:`${OUT}/${scheme}-${name}.png`,clip:{x:Math.max(0,box.x-20),y:Math.max(0,box.y-350),width:Math.min(3440-Math.max(0,box.x-20),box.width+40),height:Math.min(1440-Math.max(0,box.y-350),box.height+375)}});};
  await input.fill('An unsent full draft'); await capture('full-text',full);
  await input.fill('/'); assert.ok(await p.locator('#tl-commands [role=option]').count());await capture('full-slash',full);
  const stop=p.locator('.tai-void-full [data-composer-session=stop]');assert.equal(await stop.isEnabled(),true); await stop.click();
  await p.waitForFunction(()=>!document.querySelector('.tai-void-full [data-composer-session=stop]'));
  assert.equal(await input.inputValue(),'/','Stop preserves draft');
  await input.fill('');await p.keyboard.press('Escape');await p.locator('[data-composer-action=start]').click();await p.locator('.tai-void-full [data-composer-session=stop]').waitFor();
  await p.locator('[data-tai-action=minimize]').first().click();await p.keyboard.press('Control+Shift+Space');
  const mini=p.locator('.tai-void-mini');await mini.waitFor(); await mini.locator('#tl-command').fill('An unsent Mini draft');await capture('mini-text',mini);
  await mini.locator('#tl-command').fill('/');await capture('mini-slash',mini);assert.equal(await mini.locator('[data-composer-session=stop]').isEnabled(),true);
  await mini.locator('[data-composer-session=stop]').click();await p.waitForFunction(()=>!document.querySelector('.tai-void-mini [data-composer-session=stop]'));assert.equal(await mini.locator('#tl-command').inputValue(),'/');
  await mini.locator('#tl-command').fill('/generate-xAI Keep this unsent draft');await mini.locator('[data-composer-action=navigate]').click();
  await p.waitForTimeout(500);
  const draft=await p.evaluate(()=>[...document.querySelectorAll('textarea')].some(e=>e.id!=='tl-command'&&e.value==='Keep this unsent draft'));
  assert.equal(draft,true,'real destination received the unsent draft');
  assert.equal(writes.filter(x=>/speech\/command|native\/invoke|local\/generate|generate$/.test(x)).length,0,'fixture smoke makes no native capture or generation call');
  receipts.push({scheme,headers,fullStop:true,miniStop:true,routeDraft: draft,writes,errors});
  await p.close();
 }
 fs.writeFileSync(`${OUT}/receipts.json`,JSON.stringify(receipts,null,2));
 } finally {await browser.close();}
})().catch(e=>{console.error(e);process.exit(1)});
