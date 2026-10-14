import {chromium} from '/opt/codex/cua_node/lib/node_modules/playwright/index.mjs';
import {mkdir,writeFile} from 'node:fs/promises';
const out='/workspace/artifacts/LocAI-v6.8.4-engineering-visuals';await mkdir(out,{recursive:true});
const browser=await chromium.launch({executablePath:'/usr/bin/chromium',headless:true,args:['--no-sandbox','--enable-unsafe-swiftshader']});
const context=await browser.newContext({viewport:{width:1440,height:1000},acceptDownloads:true});
const events=[],blocked=[];
await context.route('**/*',async route=>{const u=new URL(route.request().url());
 if(u.host!=='127.0.0.1:6840'){blocked.push(u.origin);return route.abort();}
 if(/^\/(gemini|xai|openai|anthropic|kimi|deepseek|zai|alibaba|ollama)(\/|$)/.test(u.pathname)){blocked.push(u.pathname);return route.abort();}
 if(u.pathname.startsWith('/launcher/')){events.push({method:route.request().method(),path:u.pathname});
   if(route.request().method()!=='GET')throw Error('No launcher mutation allowed in this visual check');
   return route.fulfill({status:200,contentType:'application/json',body:JSON.stringify(u.pathname.endsWith('broker-status')?{kind:'broker',reachable:true}:u.pathname.includes('/tai/local/')?{state:'stopped',configured:{pythonExists:true,modelExists:true}}:{state:'stopped'})});
 }
 return route.continue();
});
await context.addInitScript(()=>{if(!sessionStorage.getItem('locai-navigation-v1'))sessionStorage.setItem('locai-navigation-v1',JSON.stringify({page:'hub-test-lab',space:'xai',welcome:false}));localStorage.setItem('locai-rail-pinned','1');localStorage.setItem('locai:gemini:live-free-key:v1','BROWSER-READINESS-FIXTURE-ONLY');});
const page=await context.newPage();const errors=[];page.on('pageerror',e=>errors.push(e.message));
await page.goto('http://127.0.0.1:6840',{waitUntil:'domcontentloaded'});await page.locator('[data-tai-contextual-settings]').waitFor({timeout:45000});
await page.waitForTimeout(1200);
await page.screenshot({path:out+'/tai-contextual-desktop.png',fullPage:true});
await page.locator('[data-tai-transport="gemini-live-free"]').click();
await page.locator('[data-tai-disclosure="gemini-live-free"]').waitFor();
await page.screenshot({path:out+'/gemini-free-consent-desktop.png',fullPage:true});
await page.locator('[data-tai-transport="qwen-text"]').click();await page.locator('[data-tai-disclosure="qwen-text"]').waitFor();
await page.screenshot({path:out+'/qwen-text-no-microphone.png',fullPage:true});
await page.locator('#tl-command').fill('Browser check: keep this local typed note.');await page.locator('#tl-command').press('Enter');
await page.locator('[data-tai-history-fold] > summary').click();
await page.getByRole('button',{name:'Browser check: keep this local typed note.'}).waitFor({timeout:10000});
const downloadPromise=page.waitForEvent('download');await page.getByRole('button',{name:'Export current JSON',exact:true}).click();const download=await downloadPromise;await download.saveAs(out+'/local-notes-export.json');
await page.screenshot({path:out+'/local-transcript-history.png',fullPage:true});
await page.setViewportSize({width:1000,height:900});await page.screenshot({path:out+'/tai-contextual-1000px.png',fullPage:true});
await page.setViewportSize({width:760,height:900});await page.getByRole('button',{name:'Unpin',exact:true}).click();await page.waitForTimeout(300);await page.screenshot({path:out+'/tai-contextual-760px-unpinned.png',fullPage:true});
await page.evaluate(()=>sessionStorage.setItem('locai-navigation-v1',JSON.stringify({page:'gemini-account',space:'gemini',welcome:false})));await page.reload({waitUntil:'domcontentloaded'});
await page.locator('[data-gemini-live-accounts]').waitFor({timeout:45000});await page.setViewportSize({width:1440,height:1000});await page.screenshot({path:out+'/gemini-accounts-profiles.png',fullPage:true});
await writeFile(out+'/browser-receipt.json',JSON.stringify({date:new Date().toISOString(),browser:await browser.version(),ui:'actual running application source; Chromium software WebGL, not Mac/MLX or acoustic acceptance',readiness:'explicit mocked loopback readiness; no Live start or credential validation',events,blocked,errors,source:'Gate E working source from Gate D checkpoint; final source identity recorded separately'},null,2));
await browser.close();
console.log(JSON.stringify({out,errors,events,blockedCount:blocked.length}));
