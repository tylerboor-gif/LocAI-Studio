import { chromium } from '/opt/codex/cua_node/lib/node_modules/playwright/index.mjs';
import { mkdir,writeFile } from 'node:fs/promises';
import assert from 'node:assert/strict';
const out='/tmp/locai-v6841-evidence/gate-b/browser';await mkdir(out,{recursive:true});
const browser=await chromium.launch({executablePath:'/usr/bin/chromium',headless:true,args:['--no-sandbox','--enable-unsafe-swiftshader']});
const checks=[],requests=[],errors=[];
try{
 for(const [label,port] of [['corrected',6841]]){
  const context=await browser.newContext({viewport:{width:1440,height:1050},colorScheme:'light'});
  await context.route('**/*',async route=>{const u=new URL(route.request().url());if(u.host!==`127.0.0.1:${port}`||/^\/(gemini|xai|openai|anthropic|kimi|deepseek|zai|alibaba|ollama)(\/|$)/.test(u.pathname))return route.abort();if(u.pathname.startsWith('/launcher/')){requests.push({label,path:u.pathname,method:route.request().method()});return route.fulfill({status:route.request().method()==='GET'?200:503,contentType:'application/json',body:JSON.stringify(route.request().method()==='GET'?{state:'stopped',built:true,configured:{modelExists:true,pythonExists:true}}:{error:'Browser fixture: native helper unavailable; no Mac discovery'})});}return route.continue();});
  await context.addInitScript(()=>{sessionStorage.setItem('locai-navigation-v1',JSON.stringify({page:'hub-test-lab',space:'xai',welcome:false}));localStorage.setItem('locai-rail-pinned','1');});
  const page=await context.newPage();page.on('pageerror',e=>errors.push({label,message:e.message}));
  await page.goto(`http://127.0.0.1:${port}`,{waitUntil:'domcontentloaded'});await page.locator('[data-tai-contextual-settings]').waitFor({timeout:60000});await page.locator('[data-tai-liveness="ready"]').waitFor({timeout:60000});
  await page.screenshot({path:`${out}/${label}-full-light.png`,fullPage:true});
  await page.getByText('Visualization & advanced graphics',{exact:true}).click();
  if(label==='corrected'){
   const input=page.getByRole('slider',{name:'Black point'});
   for(const value of [0,50,100]){
    await input.evaluate((e,v)=>{Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(e,String(v));e.dispatchEvent(new Event('input',{bubbles:true}));e.dispatchEvent(new Event('change',{bubbles:true}));},value);
    await page.waitForTimeout(450);assert.equal(await input.getAttribute('aria-valuetext'),`${value} percent`);
    await page.screenshot({path:`${out}/black-point-${value}-light.png`,fullPage:true});
   }
   await page.locator('[data-tai-mode-selector]').selectOption('qwen-local');await page.getByRole('button',{name:/Qwen speech.*voice:/}).click();await page.getByRole('alert').filter({hasText:/Voice discovery failed/}).waitFor();
   await page.screenshot({path:`${out}/voice-discovery-error-retry-light.png`,fullPage:true});await page.keyboard.press('Escape');
   await page.emulateMedia({colorScheme:'dark'});await page.screenshot({path:`${out}/full-dark-voice-near-selector.png`,fullPage:true});
  }
  await page.locator('[data-tai-action="minimize"]:visible').first().click();await page.waitForTimeout(900);await page.locator('[data-tai-dock]').waitFor();
  const first=await page.locator('.tai-host').evaluate(e=>e.querySelector('canvas'));
  const geometry=await page.evaluate(()=>{const r=e=>{const b=e.getBoundingClientRect();return{x:b.x,y:b.y,w:b.width,h:b.height,right:b.right,bottom:b.bottom};};return{dock:r(document.querySelector('[data-tai-dock]')),sidebar:r(document.querySelector('.sidebar')),canvas:r(document.querySelector('.tai-host canvas'))};});checks.push({label,geometry});
  if(label==='corrected')assert.ok(geometry.dock.x>=geometry.sidebar.right+15);
  await page.screenshot({path:`${out}/${label}-mini-pinned.png`,fullPage:true});
  if(label==='corrected'){
   await page.evaluate(()=>{window.__taiCanvas=document.querySelector('.tai-host canvas');});
   for(let i=0;i<8;i++){await page.waitForTimeout(500);assert.ok(await page.evaluate(()=>window.__taiCanvas===document.querySelector('.tai-host canvas')));await page.locator('[data-tai-dock]').screenshot({path:`${out}/mini-idle-${i}.png`});}
   await page.setViewportSize({width:760,height:950});await page.waitForTimeout(500);await page.screenshot({path:`${out}/mini-narrow-dark.png`,fullPage:true});
   const pin=page.getByRole('button',{name:/Unpin.*settings/i});if(await pin.count())await pin.first().click();await page.waitForTimeout(400);await page.screenshot({path:`${out}/mini-unpinned-narrow-dark.png`,fullPage:true});
   await page.locator('[data-tai-dock]').hover();await page.locator('[data-tai-dock] [data-tai-action="restore"]').click();await page.waitForTimeout(700);assert.ok(await page.evaluate(()=>window.__taiCanvas===document.querySelector('.tai-host canvas')));checks.push('Same real WebGL canvas through idle, resize and restore; no native or provider session');
  }
  await context.close();
 }
 assert.equal(errors.length,0,JSON.stringify(errors));
}finally{await writeFile(`${out}/receipt.json`,JSON.stringify({checks,requests,errors,browser:await browser.version(),scope:'Actual baseline and corrected app, SwiftShader software GPU; launcher responses are explicit fixtures, provider calls blocked; Mac visual/voice acceptance pending'},null,2));await browser.close();}
console.log(JSON.stringify(checks));
