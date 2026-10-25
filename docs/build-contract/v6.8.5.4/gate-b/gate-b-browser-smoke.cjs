const {chromium}=require('/workspace/.locai-review-tools/node_modules/playwright');
const fs=require('node:fs');
const OUT='/workspace/artifacts/LocAI-v6854/gate-b-browser-smoke'; fs.mkdirSync(OUT,{recursive:true});
(async()=>{
 const b=await chromium.launch({executablePath:'/usr/bin/chromium',args:['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
 const receipts=[];
 for(const scheme of ['light','dark']){
  const p=await b.newPage({viewport:{width:3440,height:1440},colorScheme:scheme,reducedMotion:'reduce',timezoneId:'America/New_York'});
  const writes=[],errors=[];
  p.on('pageerror',e=>errors.push(e.message));
  await p.route('**/*',r=>{
   const u=new URL(r.request().url());
   if(u.pathname.startsWith('/launcher/')){
    if(r.request().method()==='POST')writes.push(u.pathname);
    return r.fulfill({status:200,contentType:'application/json',body:JSON.stringify(u.pathname==='/launcher/tai/local/status'?{state:'stopped',configured:{pythonExists:true,modelExists:true}}:{ok:true})});
   }
   if(!['localhost','127.0.0.1'].includes(u.hostname))return r.abort();return r.continue();
  });
  await p.goto('http://127.0.0.1:5179/',{waitUntil:'networkidle'});
  await p.locator('button[role=tab][title="Multi-model jobs"]').click();
  await p.evaluate(()=>[...document.querySelectorAll('button.nav-item')].find(e=>/Test Lab/.test(e.textContent))?.click());
  await p.waitForSelector('#tl-command');
  await p.locator('.test-lab-hello').waitFor();
  await p.evaluate(()=>{window.__gateBCompanion=document.querySelector('[data-taui]');window.__gateBScene=document.querySelector('.tai-stage-frame canvas');window.__gateBCanvases=[...document.querySelectorAll('canvas')];});
  await p.bringToFront();
  const first=await p.locator('.test-lab-hello').innerText();
  await p.screenshot({path:`${OUT}/${scheme}-3440-header-full.png`});
  await p.waitForFunction(()=>['Everything runs where you tell it to','Your engines, one workspace','Local first — nothing leaves unless you send it','Your archive stays on this machine'].includes(document.querySelector('.test-lab-hello')?.textContent),{},{timeout:45000});
  await p.screenshot({path:`${OUT}/${scheme}-3440-header-rotated.png`});
  const tabs=p.locator('[data-page-header-nav="test-lab"] [role=tab]');
  await tabs.nth(1).focus();await p.keyboard.press('Enter');
  const tuning=await p.locator('[data-tai-tuning]').count();
  await p.screenshot({path:`${OUT}/${scheme}-3440-tuning-header.png`});
  await tabs.nth(0).click();
  await p.locator('button').filter({hasText:/^Minimize$/}).first().click();
  await p.keyboard.press('Control+Shift+Space');
  await p.waitForTimeout(300);
  await p.screenshot({path:`${OUT}/${scheme}-3440-mini.png`});
  const mini=await p.locator('.tai-whisper').count();
  await p.locator('[data-tai-dock] [data-tai-action=restore]').click();
  await p.waitForTimeout(300);
  const continuity=await p.evaluate(()=>({companion:window.__gateBCompanion===document.querySelector('[data-taui]'),canvases:window.__gateBCanvases.every(e=>e.isConnected),greetings:document.querySelectorAll('.studio-pagehead-row [data-test-lab-greeting]').length}));
  await p.emulateMedia({reducedMotion:'no-preference'});
  await p.waitForTimeout(250);
  await p.screenshot({path:`${OUT}/${scheme}-3440-restored-motion.png`});
  receipts.push({scheme,timezone:'America/New_York',first,tuning,mini,continuity,writes,errors});
  await p.close();
 }
 fs.writeFileSync(`${OUT}/receipt.json`,JSON.stringify(receipts,null,2));await b.close();
})().catch(e=>{console.error(e);process.exit(1)});
