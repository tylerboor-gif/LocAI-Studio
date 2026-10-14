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
await context.addInitScript(()=>{sessionStorage.setItem('locai-navigation-v1',JSON.stringify({page:'gemini-account',space:'gemini',welcome:false}));localStorage.setItem('locai-rail-pinned','1');localStorage.setItem('locai:gemini:live-free-key:v1','BROWSER-READINESS-FIXTURE-ONLY');});
const page=await context.newPage();const errors=[];page.on('pageerror',e=>errors.push(e.message));
await page.goto('http://127.0.0.1:6840',{waitUntil:'domcontentloaded'});
const panel=page.locator('[data-gemini-live-accounts]');await panel.waitFor({timeout:45000});
await page.locator('[data-live-profile="gemini-live-free"]').screenshot({path:out+'/gemini-live-free-profile.png'});
await page.locator('[data-live-profile="gemini-existing-paid"]').screenshot({path:out+'/gemini-live-paid-profile.png'});
await panel.locator('.gp-card').filter({hasText:'Dedicated Live Free credential intake'}).screenshot({path:out+'/gemini-live-free-intake.png'});
await writeFile(out+'/browser-accounts-detail-receipt.json',JSON.stringify({date:new Date().toISOString(),browser:await browser.version(),ui:'actual running application source; Chromium software WebGL, not Mac/MLX or acoustic acceptance',readiness:'explicit mocked loopback readiness; no Live start or credential validation',events,blocked,errors,source:'7e7d5afa4ee97e3298c4564b7a309930a07bb2c9; clean committed source; account detail capture only'},null,2));
await browser.close();
console.log(JSON.stringify({out,errors,events,blockedCount:blocked.length}));
