const {chromium}=await import(process.env.LOCAI_PLAYWRIGHT_MODULE || '/workspace/.locai-review-tools/node_modules/playwright/index.mjs');
import {writeFileSync} from 'node:fs';import assert from 'node:assert/strict';
const out='docs/qualification/v6.8.3.3/final-visual';
const browser=await chromium.launch({executablePath:process.env.LOCAI_CHROMIUM_EXECUTABLE || '/usr/bin/chromium',args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
const ctx=await browser.newContext({viewport:{width:1440,height:1000},colorScheme:'light'});await ctx.addInitScript(()=>{
 sessionStorage.setItem('locai-navigation-v1',JSON.stringify({page:'hub-test-lab',space:'hub',welcome:false}));
 // Capture-only accommodation for first-frame shader compilation on software Chromium.
 const timeout=window.setTimeout;window.setTimeout=(fn,ms,...args)=>timeout(fn,ms===4000?40000:ms,...args);
});
const pg=await ctx.newPage();let calls=0;const blockedAssets=[];await pg.route('**/*',r=>{const u=new URL(r.request().url());if(u.hostname!=='127.0.0.1'||/^\/(openai|v1|anthropic|kimi|zai|alibaba|imgen|mgmt)/.test(u.pathname)){if(/^\/(openai|v1|anthropic|kimi|zai|alibaba|imgen|mgmt)/.test(u.pathname)||/api\.|maas\.aliyuncs/.test(u.hostname))calls++;else blockedAssets.push(u.hostname+u.pathname);return r.abort();}return r.continue();});
await pg.goto('http://127.0.0.1:5174/');await pg.waitForSelector('.tai-host');
await pg.evaluate(()=>[...document.querySelectorAll('.tai-seg')].find(e=>e.textContent==='Balanced')?.click());
await pg.waitForSelector('[data-tai-liveness="ready"]',{timeout:60000});
await pg.evaluate(()=>window.retainedCanvas=document.querySelector('.tai-host canvas'));
await pg.getByText('Radial Send To',{exact:true}).first().click();await pg.waitForSelector('.tai-dock-orb canvas');await pg.waitForTimeout(600);
assert.equal(await pg.evaluate(()=>document.querySelector('.tai-dock-orb canvas')===window.retainedCanvas),true);
await pg.screenshot({path:`${out}/mini-test-lab.png`,clip:{x:1090,y:650,width:350,height:350}});
await pg.locator('.tai-dock').hover();await pg.locator('.tai-dock [data-tai-action="restore"]').click();await pg.waitForSelector('.tai-overlay-frame canvas');
assert.equal(await pg.evaluate(()=>document.querySelector('.tai-overlay-frame canvas')===window.retainedCanvas),true);
await pg.screenshot({path:`${out}/tai-restored-full-size.png`});
await pg.locator('.tai-overlay-bar [data-tai-action="collapse"]').click();await pg.waitForSelector('.tai-dock-orb canvas');assert.equal(await pg.evaluate(()=>document.querySelector('.tai-dock-orb canvas')===window.retainedCanvas),true);assert.equal(calls,0);
const lifecycle={sameCanvas:true,restoredFullSize:true,returnedToMini:true,providerCalls:calls,softwareFirstFrameCaptureTimeoutMs:40000,blockedExternalAssets:blockedAssets};
await browser.close();
const reducedBrowser=await chromium.launch({executablePath:process.env.LOCAI_CHROMIUM_EXECUTABLE || '/usr/bin/chromium',args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']}),reducedPage=await reducedBrowser.newPage({viewport:{width:960,height:540},colorScheme:'light',reducedMotion:'reduce'});
await reducedPage.route('**/mini-reduced',r=>r.fulfill({contentType:'text/html',body:'<html><head><link rel="stylesheet" href="/src/index.css"></head><body style="background:#f1dce7"><div class="tai-dock"><div class="tai-dock-orb"><div class="tai-host"></div></div></div></body></html>'}));
await reducedPage.goto('http://127.0.0.1:5174/mini-reduced');await reducedPage.evaluate(async()=>{const {TaiScene}=await import('/src/components/tai/taiScene.ts');window.reducedScene=new TaiScene(document.querySelector('.tai-host'),{quality:'balanced',adaptive:false,compact:true,reducedMotion:true,volatility:0.55});window.reducedScene.setActive(true);});await reducedPage.waitForFunction(()=>window.reducedScene.stats().frames>0);const before=await reducedPage.evaluate(()=>window.reducedScene.stats());await reducedPage.waitForTimeout(500);const after=await reducedPage.evaluate(()=>window.reducedScene.stats());assert.equal(after.frames,before.frames,'reduced motion rests without continuing animation');await reducedPage.screenshot({path:`${out}/mini-reduced-motion.png`,clip:{x:660,y:240,width:300,height:300}});await reducedBrowser.close();writeFileSync(`${out}/mini-lifecycle.json`,JSON.stringify({lifecycle,reducedMotion:{before,after}},null,2));console.log(JSON.stringify({lifecycle,reducedMotion:{before,after}}));
