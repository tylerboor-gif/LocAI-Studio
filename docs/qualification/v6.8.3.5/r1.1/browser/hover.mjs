import {chromium} from '/workspace/.locai-review-tools/node_modules/playwright/index.mjs';
import {writeFileSync} from 'node:fs';import assert from 'node:assert/strict';
const out='/tmp/locai-v635-r11/browser';
const browser=await chromium.launch({executablePath:'/usr/bin/chromium',args:['--enable-unsafe-swiftshader','--use-angle=swiftshader']});
const page=await browser.newPage({viewport:{width:1440,height:1080},colorScheme:'dark'});
let posts=0;const errors=[];page.on('pageerror',e=>errors.push(String(e)));
await page.route('**/*',r=>{const u=new URL(r.request().url());if(u.hostname!=='127.0.0.1')return r.abort();if(u.pathname==='/openai/v1/models')return r.fulfill({json:{data:[{id:'gpt-6.1-sol'},{id:'gpt-image-2'}]}});if(/^\/(openai|anthropic|tai|xai|v1|api|launcher|mgmt|kimi)/.test(u.pathname)){if(r.request().method()!=='GET')posts++;return r.abort();}return r.continue();});
await page.route('**/v635-fixture',r=>r.fulfill({contentType:'text/html',body:'<!doctype html><html><head><meta charset="utf-8"><link rel="stylesheet" href="/src/index.css"></head><body><div id="root"></div></body></html>'}));
await page.addInitScript(()=>{localStorage.setItem('grok-studio-openai-key','fixture-only');if(!sessionStorage.getItem('locai-navigation-v1'))sessionStorage.setItem('locai-navigation-v1',JSON.stringify({page:'hub-test-lab',space:'hub',welcome:false}));});
async function boot(){await page.goto('http://127.0.0.1:8103/');}
await boot();await page.waitForSelector('[data-tai-liveness="ready"]',{timeout:45000});await page.waitForFunction(()=>document.documentElement.dataset.taiHorizon==='on');await page.waitForTimeout(1800);
await page.screenshot({path:`${out}/full-rest-dark.png`});
// Browser-local fixture pixels produce genuine PNG/JPEG/WebP files; source decoding is production code.
const images=await page.evaluate(()=>{const c=document.createElement('canvas');c.width=720;c.height=480;const x=c.getContext('2d');const g=x.createLinearGradient(0,0,720,480);g.addColorStop(0,'#092e53');g.addColorStop(.5,'#28b7ae');g.addColorStop(1,'#e9bc65');x.fillStyle=g;x.fillRect(0,0,720,480);x.fillStyle='#fff';x.font='34px sans-serif';x.fillText('LOCAL IMAGE · UNSENT DRAFT',60,235);return Object.fromEntries(['png','jpeg','webp'].map(type=>[type,c.toDataURL(`image/${type}`)]));});
const input=()=>page.locator('input[aria-label="Choose an image for TAI Send To"]');
await input().setInputFiles({name:'local.png',mimeType:'image/png',buffer:Buffer.from(images.png.split(',')[1],'base64')});await page.waitForSelector('[data-tai-image-routes] .radial-wheel');
await page.locator('[data-tai-image-routes] [data-radial-provider="1"]').hover();await page.waitForSelector('[data-tai-image-routes] .radial-fan');await page.screenshot({path:`${out}/radial-provider-hover.png`});
assert.equal(await page.locator('.app-shell').getAttribute('data-page'),'hub-test-lab','hover never routes');await page.locator('[data-tai-image-routes] .radial-fan [data-route="chat:openai"]').click();await page.waitForSelector('.app-shell[data-page="gpt-chat"]');await page.waitForFunction(uri=>Array.from(document.querySelectorAll('img')).some(i=>i.src===uri),images.png);assert.equal(posts,0);assert.deepEqual(errors,[]);writeFileSync(`${out}/desktop-hover.json`,JSON.stringify({hoverOnly:true,desktopUnsentSource:true,posts,errors},null,2));await browser.close();
